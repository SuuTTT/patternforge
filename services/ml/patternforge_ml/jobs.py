from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
import sqlite3
import threading
import uuid
import unicodedata
import wave
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Callable, Literal


JobKind = Literal["separation", "transcription", "analysis"]
JobStatus = Literal["queued", "running", "completed", "failed"]

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".m4a", ".flac", ".ogg"}


@dataclass(frozen=True)
class Artifact:
    id: str
    filename: str
    extension: str
    content_type: str
    size_bytes: int
    path: str


@dataclass(frozen=True)
class MlJob:
    id: str
    kind: JobKind
    adapter: str
    status: JobStatus
    input_path: str
    progress_pct: int
    privacy: str
    outputs: dict[str, object]


@dataclass(frozen=True)
class ProgressEvent:
    job_id: str
    progress_pct: int
    message: str


class ArtifactStore:
    def __init__(self, root: str | Path = "runtime/uploads", max_bytes: int | None = None) -> None:
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.max_bytes = max_bytes if max_bytes is not None else int(os.getenv("PATTERNFORGE_UPLOAD_MAX_BYTES", "52428800"))

    def prepare(self, filename: str, content_type: str) -> tuple[str, str, str, str, Path, Path]:
        clean = sanitize_filename(filename)
        extension = Path(clean).suffix.lower()
        if extension not in ALLOWED_EXTENSIONS:
            raise ValueError(f"unsupported_audio_extension:{extension or 'none'}")
        artifact_id = uuid.uuid4().hex
        artifact_dir = (self.root / artifact_id).resolve()
        ensure_under_root(artifact_dir, self.root)
        artifact_dir.mkdir(parents=False, exist_ok=False)
        path = (artifact_dir / clean).resolve()
        ensure_under_root(path, self.root)
        return artifact_id, clean, extension, content_type or "application/octet-stream", artifact_dir, path

    def save(self, filename: str, content_type: str, data: bytes) -> Artifact:
        if len(data) <= 0:
            raise ValueError("empty_upload")
        if len(data) > self.max_bytes:
            raise ValueError("upload_too_large")
        artifact_id, clean, extension, stored_type, artifact_dir, path = self.prepare(filename, content_type)
        try:
            path.write_bytes(data)
            return Artifact(artifact_id, clean, extension, stored_type, len(data), str(path))
        except Exception:
            shutil.rmtree(artifact_dir, ignore_errors=True)
            raise

    def artifact_from_path(self, artifact_id: str, filename: str, extension: str, content_type: str, size_bytes: int, path: Path) -> Artifact:
        resolved = path.resolve()
        ensure_under_root(resolved, self.root)
        if size_bytes <= 0:
            raise ValueError("empty_upload")
        if size_bytes > self.max_bytes:
            raise ValueError("upload_too_large")
        return Artifact(artifact_id, filename, extension, content_type or "application/octet-stream", size_bytes, str(resolved))

    def resolve_input_path(self, input_path: str) -> Path:
        path = Path(input_path).expanduser().resolve()
        ensure_under_root(path, self.root)
        if not path.exists():
            raise ValueError("input_not_found")
        return path


class SeparationAdapter:
    name = "separator-unavailable-cpu"

    def readiness(self) -> dict[str, object]:
        return {"name": self.name, "ready": False, "reason": "no CPU separator dependency configured"}

    def run(self, input_path: Path, output_dir: Path, stem_count: int, progress: Callable[[int, str], None]) -> dict[str, object]:
        progress(5, "checked CPU separator availability")
        raise RuntimeError("Stem separation is unavailable: no verified CPU separator is installed.")


class BasicPitchAdapter:
    name = "basic-pitch-local"
    capabilities = {"monophonic": True, "polyphonic": True, "multi_instrument": False}

    def __init__(self) -> None:
        project_root = Path(__file__).resolve().parents[3]
        self.worker_python = Path(os.getenv("PATTERNFORGE_BASIC_PITCH_PYTHON", str(project_root / "services/ml/.venv-basic-pitch/bin/python")))
        self.worker_script = Path(os.getenv("PATTERNFORGE_BASIC_PITCH_WORKER", str(project_root / "services/ml/basic_pitch_worker.py"))).resolve()

    def readiness(self) -> dict[str, object]:
        if not self.worker_python.exists():
            return {"name": self.name, "ready": False, "reason": f"Basic Pitch Python 3.10 env missing: {self.worker_python}"}
        if not self.worker_script.exists():
            return {"name": self.name, "ready": False, "reason": f"Basic Pitch worker missing: {self.worker_script}"}
        try:
            result = subprocess.run(
                [str(self.worker_python), str(self.worker_script), "--check"],
                env={**os.environ, "CUDA_VISIBLE_DEVICES": ""},
                text=True,
                capture_output=True,
                timeout=20,
                check=False,
            )
        except Exception as exc:
            return {"name": self.name, "ready": False, "reason": f"Basic Pitch worker check failed: {exc}"}
        if result.returncode != 0:
            reason = (result.stderr or result.stdout or "worker check failed").strip().splitlines()[-1]
            return {"name": self.name, "ready": False, "reason": reason}
        return {"name": self.name, "ready": True, "device": "cpu", "backend": "tflite-runtime"}

    def run(self, input_path: Path, output_dir: Path, instrument_hint: str, progress: Callable[[int, str], None]) -> dict[str, object]:
        ready = self.readiness()
        if not ready["ready"]:
            raise RuntimeError(str(ready["reason"]))
        output_dir.mkdir(parents=True, exist_ok=True)
        decoded = decode_audio_to_wav(input_path, output_dir)
        tempo_bpm = float(analyze_wav(decoded)["tempo_bpm"])
        progress(20, "decoded audio for Basic Pitch")
        notes_path = output_dir / f"{input_path.stem}.notes.json"
        midi_path = output_dir / f"{input_path.stem}.mid"
        result = subprocess.run(
            [
                str(self.worker_python),
                str(self.worker_script),
                "--input", str(decoded),
                "--midi", str(midi_path),
                "--notes", str(notes_path),
                "--tempo", str(tempo_bpm),
            ],
            env={**os.environ, "CUDA_VISIBLE_DEVICES": ""},
            text=True,
            capture_output=True,
            timeout=int(os.getenv("PATTERNFORGE_BASIC_PITCH_TIMEOUT", "180")),
            check=False,
        )
        if result.returncode != 0:
            detail = (result.stderr or result.stdout or "Basic Pitch worker failed").strip()
            raise RuntimeError(f"Basic Pitch worker failed: {detail[-800:]}")
        progress(85, "converted Basic Pitch note events")
        try:
            payload = json.loads(notes_path.read_text(encoding="utf-8"))
        except Exception as exc:
            raise RuntimeError(f"Basic Pitch notes JSON unreadable: {exc}") from exc
        notes = payload.get("notes", []) if isinstance(payload, dict) else []
        progress(100, "transcription complete")
        return {
            "instrument_hint": instrument_hint,
            "midi_path": str(midi_path),
            "notes_path": str(notes_path),
            "decoded_wav_path": str(decoded),
            "notes": notes,
            "adapter_capabilities": self.capabilities,
            "model_ready": True,
            "runner": "basic-pitch-cpu-subprocess",
            "tempo_bpm": tempo_bpm,
            "confidence_note": "Basic Pitch note_events expose amplitude/velocity, not calibrated note confidence; confidence is a clipped amplitude proxy.",
        }


class AnalysisAdapter:
    name = "local-audio-analysis"

    def readiness(self) -> dict[str, object]:
        try:
            import numpy  # noqa: F401
        except Exception as exc:
            return {"name": self.name, "ready": False, "reason": f"numpy import failed: {exc}"}
        ffmpeg_ok = Path(os.getenv("PATTERNFORGE_FFMPEG", "/usr/bin/ffmpeg")).exists()
        return {"name": self.name, "ready": ffmpeg_ok, "formats": sorted(ALLOWED_EXTENSIONS), "decoder": "ffmpeg-cpu"}

    def run(self, input_path: Path, output_dir: Path, progress: Callable[[int, str], None]) -> dict[str, object]:
        decoded = decode_audio_to_wav(input_path, output_dir)
        progress(25, "decoded audio samples")
        outputs = analyze_wav(decoded)
        progress(100, "analysis complete")
        return {**outputs, "runner": "numpy-wav-analysis", "decoder": "ffmpeg-cpu", "decoded_wav_path": str(decoded), "model_ready": True}


class MlJobQueue:
    def __init__(self, db_path: str | Path = ":memory:", upload_root: str | Path = "runtime/uploads") -> None:
        self.db_path = str(db_path)
        self.store = ArtifactStore(upload_root)
        self.connection = sqlite3.connect(self.db_path, check_same_thread=False)
        self.connection.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self.executor = ThreadPoolExecutor(max_workers=int(os.getenv("PATTERNFORGE_ML_WORKERS", "2")), thread_name_prefix="pf-ml")
        self._init_schema()

    def adapters(self) -> dict[str, dict[str, object]]:
        return {
            "separation": SeparationAdapter().readiness(),
            "transcription": BasicPitchAdapter().readiness(),
            "analysis": AnalysisAdapter().readiness(),
            "future": {
                "beat_this": {"ready": False, "reason": "adapter slot reserved; dependency not installed"},
                "all_in_one": {"ready": False, "reason": "adapter slot reserved; dependency not installed"},
                "yourmt3_plus": {"ready": False, "reason": "adapter slot reserved; dependency not installed"},
                "roformer": {"ready": False, "reason": "GPU separator disabled for this milestone"},
            },
        }

    def upload(self, filename: str, content_type: str, data: bytes) -> Artifact:
        artifact = self.store.save(filename, content_type, data)
        return self.record_artifact(artifact)

    def record_artifact(self, artifact: Artifact) -> Artifact:
        path = Path(artifact.path).resolve()
        ensure_under_root(path, self.store.root)
        if not path.exists():
            raise ValueError("input_not_found")
        with self.lock:
            self.connection.execute(
                "insert into artifacts (id, filename, extension, content_type, size_bytes, path) values (?, ?, ?, ?, ?, ?)",
                (artifact.id, artifact.filename, artifact.extension, artifact.content_type, artifact.size_bytes, artifact.path),
            )
            self.connection.commit()
        return artifact

    def record_artifact_idempotent(self, artifact: Artifact) -> Artifact:
        path = Path(artifact.path).resolve()
        ensure_under_root(path, self.store.root)
        if not path.exists():
            raise ValueError("input_not_found")
        with self.lock:
            self.connection.execute(
                """
                insert into artifacts (id, filename, extension, content_type, size_bytes, path)
                values (?, ?, ?, ?, ?, ?)
                on conflict(id) do update set
                  filename = excluded.filename,
                  extension = excluded.extension,
                  content_type = excluded.content_type,
                  size_bytes = excluded.size_bytes,
                  path = excluded.path
                """,
                (artifact.id, artifact.filename, artifact.extension, artifact.content_type, artifact.size_bytes, artifact.path),
            )
            self.connection.commit()
        return artifact

    def get_artifact(self, artifact_id: str) -> Artifact | None:
        with self.lock:
            row = self.connection.execute("select * from artifacts where id = ?", (artifact_id,)).fetchone()
        if not row:
            return None
        artifact = Artifact(str(row["id"]), str(row["filename"]), str(row["extension"]), str(row["content_type"]), int(row["size_bytes"]), str(row["path"]))
        path = Path(artifact.path).resolve()
        ensure_under_root(path, self.store.root)
        if not path.exists():
            raise ValueError("input_not_found")
        return artifact

    def _resolve_input(self, artifact_id: str | None = None, input_path: str | None = None) -> Path:
        if artifact_id:
            artifact = self.get_artifact(artifact_id)
            if artifact is None:
                raise ValueError("artifact_not_found")
            return Path(artifact.path).resolve()
        if input_path:
            return self.store.resolve_input_path(input_path)
        raise ValueError("missing_artifact_id")

    def submit_separation(self, artifact_id: str | None = None, input_path: str | None = None, stem_count: int = 4) -> MlJob:
        path = self._resolve_input(artifact_id, input_path)
        job = self._create_job("separation", SeparationAdapter().name, path)
        self.executor.submit(self._run_job, job.id, lambda progress: SeparationAdapter().run(path, self._job_output_dir(job.id), stem_count, progress))
        return job

    def submit_transcription(self, artifact_id: str | None = None, input_path: str | None = None, instrument_hint: str = "piano") -> MlJob:
        path = self._resolve_input(artifact_id, input_path)
        job = self._create_job("transcription", BasicPitchAdapter().name, path)
        self.executor.submit(self._run_job, job.id, lambda progress: BasicPitchAdapter().run(path, self._job_output_dir(job.id), instrument_hint, progress))
        return job

    def submit_analysis(self, artifact_id: str | None = None, input_path: str | None = None) -> MlJob:
        path = self._resolve_input(artifact_id, input_path)
        job = self._create_job("analysis", AnalysisAdapter().name, path)
        self.executor.submit(self._run_job, job.id, lambda progress: AnalysisAdapter().run(path, self._job_output_dir(job.id), progress))
        return job

    def get(self, job_id: str) -> MlJob | None:
        with self.lock:
            row = self.connection.execute("select * from jobs where id = ?", (job_id,)).fetchone()
        return _row_to_job(row) if row else None

    def list_jobs(self) -> list[MlJob]:
        with self.lock:
            rows = self.connection.execute("select * from jobs order by created_order").fetchall()
        return [_row_to_job(row) for row in rows]

    def events(self, job_id: str) -> list[ProgressEvent]:
        with self.lock:
            rows = self.connection.execute(
                "select job_id, progress_pct, message from events where job_id = ? order by seq",
                (job_id,),
            ).fetchall()
        return [ProgressEvent(row["job_id"], int(row["progress_pct"]), str(row["message"])) for row in rows]

    def sse(self, job_id: str) -> str:
        return "".join(
            f"event: progress\ndata: {json.dumps(asdict(event), sort_keys=True)}\n\n"
            for event in self.events(job_id)
        )

    def _init_schema(self) -> None:
        with self.lock:
            self.connection.executescript(
                """
                create table if not exists artifacts (
                  id text primary key,
                  filename text not null,
                  extension text not null,
                  content_type text not null,
                  size_bytes integer not null,
                  path text not null
                );
                create table if not exists jobs (
                  created_order integer primary key autoincrement,
                  id text unique not null,
                  kind text not null,
                  adapter text not null,
                  status text not null,
                  input_path text not null,
                  progress_pct integer not null,
                  privacy text not null,
                  outputs_json text not null
                );
                create table if not exists events (
                  seq integer primary key autoincrement,
                  job_id text not null,
                  progress_pct integer not null,
                  message text not null
                );
                """
            )
            self.connection.commit()

    def _create_job(self, kind: JobKind, adapter: str, path: Path) -> MlJob:
        job = MlJob(str(uuid.uuid4()), kind, adapter, "queued", str(path), 0, "local-only", {})
        with self.lock:
            self.connection.execute(
                """
                insert into jobs (id, kind, adapter, status, input_path, progress_pct, privacy, outputs_json)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (job.id, job.kind, job.adapter, job.status, job.input_path, job.progress_pct, job.privacy, "{}"),
            )
            self.connection.execute("insert into events (job_id, progress_pct, message) values (?, ?, ?)", (job.id, 0, "queued"))
            self.connection.commit()
        return job

    def _run_job(self, job_id: str, runner: Callable[[Callable[[int, str], None]], dict[str, object]]) -> None:
        self._update_job(job_id, "running", 1, {})
        self._event(job_id, 1, "running")

        def progress(pct: int, message: str) -> None:
            self._update_job(job_id, "running", pct, None)
            self._event(job_id, pct, message)

        try:
            outputs = runner(progress)
        except Exception as exc:
            self._update_job(job_id, "failed", 100, {"error": str(exc)})
            self._event(job_id, 100, f"failed: {exc}")
            return
        self._update_job(job_id, "completed", 100, outputs)
        self._event(job_id, 100, "completed")

    def _update_job(self, job_id: str, status: JobStatus, progress_pct: int, outputs: dict[str, object] | None) -> None:
        with self.lock:
            if outputs is None:
                self.connection.execute("update jobs set status = ?, progress_pct = ? where id = ?", (status, progress_pct, job_id))
            else:
                self.connection.execute(
                    "update jobs set status = ?, progress_pct = ?, outputs_json = ? where id = ?",
                    (status, progress_pct, json.dumps(outputs, sort_keys=True), job_id),
                )
            self.connection.commit()

    def _event(self, job_id: str, progress_pct: int, message: str) -> None:
        with self.lock:
            self.connection.execute("insert into events (job_id, progress_pct, message) values (?, ?, ?)", (job_id, progress_pct, message))
            self.connection.commit()

    def _job_output_dir(self, job_id: str) -> Path:
        path = (self.store.root / "outputs" / job_id).resolve()
        ensure_under_root(path, self.store.root)
        return path


def create_default_queue(db_path: str | Path = "runtime/ml/jobs.sqlite3") -> MlJobQueue:
    path = Path(db_path)
    if path != Path(":memory:"):
        path.parent.mkdir(parents=True, exist_ok=True)
    upload_root = os.getenv("PATTERNFORGE_UPLOAD_ROOT", "runtime/uploads")
    return MlJobQueue(path, upload_root)



def decode_audio_to_wav(input_path: Path, output_dir: Path) -> Path:
    output_dir.mkdir(parents=True, exist_ok=True)
    decoded = (output_dir / f"{input_path.stem}.decoded.wav").resolve()
    ensure_under_root(decoded, output_dir.resolve())
    ffmpeg = os.getenv("PATTERNFORGE_FFMPEG", "/usr/bin/ffmpeg")
    command = [
        ffmpeg,
        "-hide_banner",
        "-loglevel", "error",
        "-y",
        "-i", str(input_path),
        "-ac", "1",
        "-ar", "22050",
        "-f", "wav",
        str(decoded),
    ]
    try:
        result = subprocess.run(command, text=True, capture_output=True, timeout=int(os.getenv("PATTERNFORGE_FFMPEG_TIMEOUT", "45")), check=False)
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("ffmpeg_decode_timeout") from exc
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "ffmpeg decode failed").strip()
        raise RuntimeError(f"ffmpeg_decode_failed: {detail[-500:]}")
    if not decoded.exists() or decoded.stat().st_size == 0:
        raise RuntimeError("ffmpeg_decode_empty_output")
    return decoded

def analyze_wav(input_path: Path) -> dict[str, object]:
    import numpy as np

    with wave.open(str(input_path), "rb") as handle:
        channels = handle.getnchannels()
        sample_rate = handle.getframerate()
        frames = handle.getnframes()
        sample_width = handle.getsampwidth()
        raw = handle.readframes(frames)
    if sample_width == 1:
        data = (np.frombuffer(raw, dtype=np.uint8).astype(np.float32) - 128) / 128
    elif sample_width == 2:
        data = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768
    elif sample_width == 4:
        data = np.frombuffer(raw, dtype="<i4").astype(np.float32) / 2147483648
    else:
        raise RuntimeError(f"unsupported WAV sample width: {sample_width}")
    if channels > 1:
        data = data.reshape(-1, channels).mean(axis=1)
    duration = frames / sample_rate if sample_rate else 0
    peaks = window_peaks(data, 64)
    tempo = estimate_tempo(data, sample_rate)
    beat_grid = [round(i * 60 / tempo, 4) for i in range(max(1, int(duration * tempo / 60) + 1))]
    key, chords = estimate_key_and_chords(data, sample_rate, tempo, duration)
    return {
        "duration_seconds": round(duration, 4),
        "sample_rate": sample_rate,
        "channels": channels,
        "waveform_peaks": peaks,
        "tempo_bpm": round(tempo, 2),
        "key": key,
        "beat_grid_seconds": beat_grid,
        "beat_grid": list(range(len(beat_grid))),
        "sections": [{"id": "analysis-a", "name": "A", "startBeat": 0, "endBeat": max(1, len(beat_grid) - 1)}],
        "chords": chords,
    }


def window_peaks(data, count: int) -> list[float]:
    import numpy as np

    if data.size == 0:
        return []
    windows = np.array_split(np.abs(data), count)
    return [round(float(window.max() if window.size else 0), 4) for window in windows]


def estimate_tempo(data, sample_rate: int) -> float:
    import numpy as np

    if data.size < sample_rate // 2:
        return 120.0
    hop = max(1, sample_rate // 100)
    envelope = np.array([float(np.sqrt(np.mean(data[i : i + hop] ** 2))) for i in range(0, len(data), hop)])
    envelope = np.diff(envelope, prepend=envelope[0])
    envelope = np.maximum(envelope, 0)
    if float(envelope.max(initial=0)) <= 1e-6:
        return 120.0
    min_lag = int((60 / 180) * 100)
    max_lag = int((60 / 60) * 100)
    best_lag = min_lag
    best_score = -1.0
    for lag in range(min_lag, min(max_lag, len(envelope) - 1)):
        score = float(np.dot(envelope[:-lag], envelope[lag:]))
        if score > best_score:
            best_score = score
            best_lag = lag
    return float(60 * 100 / best_lag) if best_lag else 120.0


def estimate_key_and_chords(data, sample_rate: int, tempo: float, duration: float) -> tuple[str, list[dict[str, object]]]:
    import numpy as np

    names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
    chroma = chroma_vector(data, sample_rate)
    major = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
    minor = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
    scores = []
    for root in range(12):
        scores.append((float(np.dot(chroma, np.roll(major, root))), f"{names[root]} major"))
        scores.append((float(np.dot(chroma, np.roll(minor, root))), f"{names[root]} minor"))
    key = max(scores, key=lambda item: item[0])[1]
    beat_count = max(1, int(duration * tempo / 60) + 1)
    chord = chord_from_chroma(chroma, names)
    return key, [{"beat": beat, "symbol": chord, "confidence": round(float(chroma.max(initial=0)), 3)} for beat in range(0, beat_count, 4)]


def chroma_vector(data, sample_rate: int):
    import numpy as np

    if data.size == 0:
        return np.ones(12, dtype=np.float32) / 12
    segment = data[: min(len(data), sample_rate * 8)]
    window = np.hanning(len(segment))
    spectrum = np.abs(np.fft.rfft(segment * window))
    freqs = np.fft.rfftfreq(len(segment), 1 / sample_rate)
    chroma = np.zeros(12, dtype=np.float64)
    for freq, mag in zip(freqs, spectrum):
        if 40 <= freq <= 5000 and mag > 0:
            midi = int(round(69 + 12 * math.log2(freq / 440)))
            chroma[midi % 12] += float(mag)
    total = float(chroma.sum())
    return chroma / total if total else np.ones(12, dtype=np.float32) / 12


def chord_from_chroma(chroma, names: list[str]) -> str:
    import numpy as np

    templates = {"": [0, 4, 7], "m": [0, 3, 7], "7": [0, 4, 7, 10], "m7": [0, 3, 7, 10]}
    best = (-1.0, "C")
    for root in range(12):
        for suffix, intervals in templates.items():
            template = np.zeros(12)
            for interval in intervals:
                template[(root + interval) % 12] = 1
            score = float(np.dot(chroma, template / template.sum()))
            if score > best[0]:
                best = (score, f"{names[root]}{suffix}")
    return best[1]


def basic_pitch_events_to_notes(note_events: object, tempo_bpm: float) -> list[dict[str, object]]:
    notes = []
    seconds_to_beats = tempo_bpm / 60
    for index, event in enumerate(note_events or []):
        values = list(event) if isinstance(event, (list, tuple)) else []
        if len(values) < 4:
            continue
        start_s, end_s, midi = float(values[0]), float(values[1]), int(values[2])
        amplitude = float(values[3])
        # Basic Pitch 0.4.0 returns (start, end, midi_pitch, amplitude, pitch_bends).
        # It does not return calibrated note confidence; use clipped amplitude as an honest proxy.
        confidence = max(0.0, min(1.0, amplitude))
        notes.append({
            "id": f"bp-{index + 1}",
            "pitch": midi_to_pitch(midi),
            "startBeat": round(start_s * seconds_to_beats, 4),
            "durationBeats": round(max(0.01, end_s - start_s) * seconds_to_beats, 4),
            "velocity": round(confidence, 4),
            "confidence": round(confidence, 4),
        })
    return notes


def midi_to_pitch(midi: int) -> str:
    names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
    return f"{names[midi % 12]}{midi // 12 - 1}"


def _row_to_job(row: sqlite3.Row) -> MlJob:
    return MlJob(
        id=str(row["id"]),
        kind=row["kind"],
        adapter=str(row["adapter"]),
        status=row["status"],
        input_path=str(row["input_path"]),
        progress_pct=int(row["progress_pct"]),
        privacy=str(row["privacy"]),
        outputs=json.loads(str(row["outputs_json"])),
    )


def sanitize_filename(value: str) -> str:
    name = Path(value or "audio.wav").name
    normalized = unicodedata.normalize("NFC", name)
    suffix = Path(normalized).suffix.lower()
    stem = re.sub(r"[^\w._-]+", "-", Path(normalized).stem, flags=re.UNICODE).strip(".-_") or "audio"
    return f"{stem[:80]}{suffix}"


def ensure_under_root(path: Path, root: Path) -> None:
    try:
        path.resolve().relative_to(root.resolve())
    except ValueError as exc:
        raise ValueError("path_outside_upload_root") from exc
