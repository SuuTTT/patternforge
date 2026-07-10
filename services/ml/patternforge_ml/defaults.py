from __future__ import annotations

import hashlib
import json
import os
import shutil
from dataclasses import asdict
from pathlib import Path
from typing import Any

from .jobs import Artifact, MlJobQueue, ensure_under_root, sanitize_filename

DEFAULT_MANIFEST_RELATIVE_PATH = "apps/studio/public/audio/defaults/manifest.json"


class DefaultStartupTrackRegistrar:
    def __init__(
        self,
        queue: MlJobQueue,
        manifest_path: str | Path | None = None,
    ) -> None:
        self.queue = queue
        self.project_root = Path(__file__).resolve().parents[3]
        configured = manifest_path or os.getenv(
            "PATTERNFORGE_DEFAULT_STARTUP_MANIFEST",
            str(self.project_root / DEFAULT_MANIFEST_RELATIVE_PATH),
        )
        self.manifest_path = Path(configured).resolve()
        self.manifest = self._load_manifest()
        audio = self._audio_manifest()
        audio_path = Path(str(audio["path"]))
        audio_path_text = str(audio["path"])
        if audio_path_text.startswith("/audio/"):
            self.asset_path = (self.project_root / "apps/studio/public" / audio_path_text.lstrip("/")).resolve()
        elif audio_path.is_absolute():
            self.asset_path = audio_path.resolve()
        else:
            self.asset_path = (self.project_root / audio_path).resolve()
        if not self.asset_path.exists() and not audio_path.is_absolute():
            self.asset_path = (self.project_root / "apps/studio/public" / str(audio_path).lstrip("/")).resolve()
        self.expected_size = int(audio["size_bytes"])
        self.expected_sha256 = str(audio["sha256"]).lower()
        self.filename = sanitize_filename(str(audio["filename"]))
        self.extension = str(audio.get("extension") or Path(self.filename).suffix).lower()
        self.content_type = str(audio.get("content_type") or "audio/mpeg")
        self.artifact_id = f"default-startup-{self.expected_sha256[:24]}"

    def register(self) -> Artifact:
        self._validate_source()
        existing = self._existing_artifact()
        if existing is not None:
            return existing
        artifact_dir = (self.queue.store.root / "defaults" / self.artifact_id).resolve()
        ensure_under_root(artifact_dir, self.queue.store.root)
        artifact_dir.mkdir(parents=True, exist_ok=True)
        target = (artifact_dir / self.filename).resolve()
        ensure_under_root(target, self.queue.store.root)
        tmp_path = target.with_suffix(target.suffix + ".part")
        with self.asset_path.open("rb") as source, tmp_path.open("wb") as output:
            shutil.copyfileobj(source, output, length=1024 * 1024)
        actual_size = tmp_path.stat().st_size
        actual_hash = sha256_file(tmp_path)
        if actual_size != self.expected_size or actual_hash != self.expected_sha256:
            tmp_path.unlink(missing_ok=True)
            raise ValueError("default_asset_copy_validation_failed")
        os.replace(tmp_path, target)
        artifact = Artifact(
            id=self.artifact_id,
            filename=self.filename,
            extension=self.extension,
            content_type=self.content_type,
            size_bytes=actual_size,
            path=str(target),
        )
        self.queue.record_artifact_idempotent(artifact)
        return artifact

    def public(self) -> dict[str, object]:
        payload = asdict(self.register())
        payload["title"] = self.manifest.get("title")
        payload["profile"] = self.manifest.get("profile")
        payload["provenance"] = self.manifest.get("provenance")
        payload["duration_seconds"] = self.manifest.get("duration_seconds")
        payload["sha256"] = self.expected_sha256
        return payload

    def _load_manifest(self) -> dict[str, Any]:
        if not self.manifest_path.exists():
            raise ValueError("default_manifest_not_found")
        try:
            payload = json.loads(self.manifest_path.read_text(encoding="utf-8"))
        except Exception as exc:
            raise ValueError("default_manifest_unreadable") from exc
        if not isinstance(payload, dict) or not isinstance(payload.get("audio"), dict):
            raise ValueError("default_manifest_invalid")
        return payload

    def _audio_manifest(self) -> dict[str, Any]:
        audio = self.manifest.get("audio")
        if not isinstance(audio, dict):
            raise ValueError("default_manifest_invalid")
        return audio

    def _existing_artifact(self) -> Artifact | None:
        try:
            artifact = self.queue.get_artifact(self.artifact_id)
        except ValueError:
            return None
        if artifact is None or artifact.size_bytes != self.expected_size:
            return None
        path = Path(artifact.path).resolve()
        ensure_under_root(path, self.queue.store.root)
        if path.suffix.lower() != self.extension:
            return None
        if sha256_file(path) != self.expected_sha256:
            return None
        return artifact

    def _validate_source(self) -> None:
        if self.extension not in {".mp3", ".wav", ".m4a", ".flac", ".ogg"}:
            raise ValueError("default_asset_bad_extension")
        if not self.asset_path.exists():
            raise ValueError("default_asset_not_found")
        if not self.asset_path.is_file():
            raise ValueError("default_asset_not_file")
        if self.asset_path.suffix.lower() != self.extension:
            raise ValueError("default_asset_bad_extension")
        size = self.asset_path.stat().st_size
        if size != self.expected_size:
            raise ValueError("default_asset_size_mismatch")
        digest = sha256_file(self.asset_path)
        if digest != self.expected_sha256:
            raise ValueError("default_asset_sha256_mismatch")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()
