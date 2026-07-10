from __future__ import annotations

import hashlib
import json
import os
import shutil
import time
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from .jobs import Artifact, ArtifactStore, ALLOWED_EXTENSIONS, ensure_under_root, sanitize_filename

DEFAULT_CHUNK_SIZE = 512 * 1024
MIN_CHUNK_SIZE = 64 * 1024
MAX_CHUNK_SIZE = 1024 * 1024
SESSION_TTL_SECONDS = 24 * 60 * 60
ALLOWED_CONTENT_TYPES = {
    "application/octet-stream",
    "audio/mp3",
    "audio/mpeg",
    "audio/mp4",
    "audio/wav",
    "audio/wave",
    "audio/x-wav",
    "audio/flac",
    "audio/ogg",
}


@dataclass
class ChunkUploadSession:
    id: str
    filename: str
    original_filename: str
    extension: str
    content_type: str
    total_size: int
    chunk_size: int
    total_chunks: int
    sha256: str | None
    received: dict[str, int] = field(default_factory=dict)
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    status: str = "active"

    @property
    def received_size(self) -> int:
        return sum(self.received.values())

    def public(self) -> dict[str, Any]:
        payload = asdict(self)
        payload["received_chunks"] = sorted(int(index) for index in self.received)
        payload["received_size"] = self.received_size
        payload.pop("received", None)
        return payload


class ChunkUploadManager:
    def __init__(self, store: ArtifactStore, session_dirname: str = ".upload-sessions") -> None:
        self.store = store
        self.root = (store.root / session_dirname).resolve()
        ensure_under_root(self.root, store.root)
        self.root.mkdir(parents=True, exist_ok=True)

    def init(self, filename: str, content_type: str, total_size: int, chunk_size: int | None = None, sha256: str | None = None) -> ChunkUploadSession:
        clean = sanitize_filename(filename)
        extension = Path(clean).suffix.lower()
        if extension not in ALLOWED_EXTENSIONS:
            raise ValueError(f"unsupported_audio_extension:{extension or 'none'}")
        stored_type = validate_content_type(content_type)
        if total_size <= 0:
            raise ValueError("empty_upload")
        if total_size > self.store.max_bytes:
            raise ValueError("upload_too_large")
        if sha256 is not None and not is_hex_sha256(sha256):
            raise ValueError("invalid_sha256")
        safe_chunk_size = int(chunk_size or DEFAULT_CHUNK_SIZE)
        if safe_chunk_size < MIN_CHUNK_SIZE or safe_chunk_size > MAX_CHUNK_SIZE:
            raise ValueError("invalid_chunk_size")
        session_id = uuid.uuid4().hex
        total_chunks = (total_size + safe_chunk_size - 1) // safe_chunk_size
        session = ChunkUploadSession(
            id=session_id,
            filename=clean,
            original_filename=filename or clean,
            extension=extension,
            content_type=stored_type,
            total_size=total_size,
            chunk_size=safe_chunk_size,
            total_chunks=total_chunks,
            sha256=sha256.lower() if sha256 else None,
        )
        session_path = self.session_path(session_id)
        session_path.mkdir(parents=False, exist_ok=False)
        (session_path / "chunks").mkdir()
        self._write_state(session)
        return session

    def status(self, session_id: str) -> ChunkUploadSession:
        return self._read_state(session_id)

    def receive_chunk(self, session_id: str, index: int, data: bytes, chunk_sha256: str | None = None) -> ChunkUploadSession:
        session = self._read_state(session_id)
        if session.status != "active":
            raise ValueError("upload_session_not_active")
        if index < 0 or index >= session.total_chunks:
            raise ValueError("invalid_chunk_index")
        expected = self.expected_chunk_size(session, index)
        if len(data) != expected:
            raise ValueError("invalid_chunk_size")
        digest = hashlib.sha256(data).hexdigest()
        if chunk_sha256 and digest != chunk_sha256.lower():
            raise ValueError("chunk_hash_mismatch")
        chunk_path = self.chunk_path(session.id, index)
        if chunk_path.exists():
            existing_size = chunk_path.stat().st_size
            if existing_size == len(data) and hashlib.sha256(chunk_path.read_bytes()).hexdigest() == digest:
                return session
            raise ValueError("chunk_conflict")
        tmp_path = chunk_path.with_suffix(".part")
        tmp_path.write_bytes(data)
        os.replace(tmp_path, chunk_path)
        session.received[str(index)] = len(data)
        session.updated_at = time.time()
        self._write_state(session)
        return session

    def complete(self, session_id: str, sha256: str | None = None) -> Artifact:
        session = self._read_state(session_id)
        if session.status != "active":
            raise ValueError("upload_session_not_active")
        missing = [index for index in range(session.total_chunks) if str(index) not in session.received]
        if missing:
            raise ValueError("upload_incomplete")
        expected_hash = sha256 or session.sha256
        if expected_hash is not None and not is_hex_sha256(expected_hash):
            raise ValueError("invalid_sha256")
        artifact_id, clean, extension, stored_type, artifact_dir, path = self.store.prepare(session.filename, session.content_type)
        try:
            tmp_path = path.with_suffix(path.suffix + ".part")
            digest = hashlib.sha256()
            written = 0
            with tmp_path.open("wb") as output:
                for index in range(session.total_chunks):
                    chunk_path = self.chunk_path(session.id, index)
                    data = chunk_path.read_bytes()
                    if len(data) != self.expected_chunk_size(session, index):
                        raise ValueError("invalid_chunk_size")
                    digest.update(data)
                    written += len(data)
                    output.write(data)
            if written != session.total_size:
                raise ValueError("assembled_size_mismatch")
            actual_hash = digest.hexdigest()
            if expected_hash is not None and actual_hash != expected_hash.lower():
                raise ValueError("sha256_mismatch")
            os.replace(tmp_path, path)
            artifact = self.store.artifact_from_path(artifact_id, clean, extension, stored_type, written, path)
            shutil.rmtree(self.session_path(session.id), ignore_errors=True)
            return artifact
        except Exception:
            shutil.rmtree(artifact_dir, ignore_errors=True)
            raise

    def abort(self, session_id: str) -> dict[str, str]:
        session = self._read_state(session_id)
        shutil.rmtree(self.session_path(session.id), ignore_errors=True)
        return {"id": session.id, "status": "aborted"}

    def cleanup_expired(self, ttl_seconds: int = SESSION_TTL_SECONDS) -> int:
        now = time.time()
        removed = 0
        for path in self.root.iterdir():
            if not path.is_dir():
                continue
            try:
                session = self._read_state(path.name)
            except Exception:
                shutil.rmtree(path, ignore_errors=True)
                removed += 1
                continue
            if now - session.updated_at > ttl_seconds:
                shutil.rmtree(path, ignore_errors=True)
                removed += 1
        return removed

    def expected_chunk_size(self, session: ChunkUploadSession, index: int) -> int:
        if index < 0 or index >= session.total_chunks:
            raise ValueError("invalid_chunk_index")
        if index == session.total_chunks - 1:
            return session.total_size - session.chunk_size * (session.total_chunks - 1)
        return session.chunk_size

    def session_path(self, session_id: str) -> Path:
        if not is_session_id(session_id):
            raise ValueError("invalid_upload_session")
        path = (self.root / session_id).resolve()
        ensure_under_root(path, self.root)
        return path

    def chunk_path(self, session_id: str, index: int) -> Path:
        path = (self.session_path(session_id) / "chunks" / f"{index:08d}.chunk").resolve()
        ensure_under_root(path, self.root)
        return path

    def _state_path(self, session_id: str) -> Path:
        path = (self.session_path(session_id) / "session.json").resolve()
        ensure_under_root(path, self.root)
        return path

    def _read_state(self, session_id: str) -> ChunkUploadSession:
        state_path = self._state_path(session_id)
        if not state_path.exists():
            raise ValueError("upload_session_not_found")
        payload = json.loads(state_path.read_text(encoding="utf-8"))
        return ChunkUploadSession(**payload)

    def _write_state(self, session: ChunkUploadSession) -> None:
        state_path = self._state_path(session.id)
        tmp_path = state_path.with_suffix(".json.part")
        tmp_path.write_text(json.dumps(asdict(session), ensure_ascii=False, sort_keys=True), encoding="utf-8")
        os.replace(tmp_path, state_path)


def validate_content_type(content_type: str | None) -> str:
    value = (content_type or "application/octet-stream").split(";", 1)[0].strip().lower()
    if value.startswith("audio/") or value in ALLOWED_CONTENT_TYPES:
        return value
    raise ValueError(f"unsupported_content_type:{value or 'none'}")


def is_hex_sha256(value: str) -> bool:
    return len(value) == 64 and all(char in "0123456789abcdefABCDEF" for char in value)


def is_session_id(value: str) -> bool:
    return len(value) == 32 and all(char in "0123456789abcdef" for char in value)
