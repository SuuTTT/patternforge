import hashlib
import math
import os
import subprocess
import struct
import tempfile
import time
import unittest
import wave
from unittest.mock import patch
from pathlib import Path

from patternforge_ml.jobs import ArtifactStore, MlJobQueue, analyze_wav, basic_pitch_events_to_notes


def tiny_wav_bytes(freq=440.0, seconds=0.6, sample_rate=8000):
    frames = bytearray()
    for index in range(int(seconds * sample_rate)):
        value = int(18000 * math.sin(2 * math.pi * freq * index / sample_rate))
        frames.extend(struct.pack("<h", value))
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        path = Path(tmp.name)
    try:
        with wave.open(str(path), "wb") as handle:
            handle.setnchannels(1)
            handle.setsampwidth(2)
            handle.setframerate(sample_rate)
            handle.writeframes(bytes(frames))
        return path.read_bytes()
    finally:
        path.unlink(missing_ok=True)


def write_default_manifest(tmp, asset, data, title="Fixture Prelude"):
    digest = hashlib.sha256(data).hexdigest()
    manifest = Path(tmp) / "manifest.json"
    manifest.write_text(__import__("json").dumps({
        "id": "fixture-default",
        "title": title,
        "profile": "piano",
        "provenance": "test-authored fixture",
        "duration_seconds": 1.0,
        "audio": {
            "path": str(asset),
            "filename": asset.name,
            "content_type": "audio/mpeg",
            "extension": ".mp3",
            "size_bytes": len(data),
            "sha256": digest,
        },
        "artifacts": []
    }), encoding="utf-8")
    return manifest, digest


def wait_for(queue, job_id, statuses=("completed", "failed"), timeout=5.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        job = queue.get(job_id)
        if job and job.status in statuses:
            return job
        time.sleep(0.03)
    raise AssertionError(f"job {job_id} did not finish")


class PatternForgeMlSidecarTest(unittest.TestCase):
    def test_upload_validation_sanitizes_and_confines_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            artifact = queue.upload("../Bad Name.WAV", "audio/wav", tiny_wav_bytes())
            self.assertEqual(artifact.filename, "Bad-Name.wav")
            self.assertTrue(Path(artifact.path).resolve().is_relative_to((Path(tmp) / "uploads").resolve()))
            with self.assertRaisesRegex(ValueError, "unsupported_audio_extension"):
                queue.upload("score.txt", "text/plain", b"not audio")
            with self.assertRaisesRegex(ValueError, "unsupported_audio_extension:none"):
                queue.upload("score", "application/octet-stream", b"not audio")
            with self.assertRaises(ValueError):
                queue.store.resolve_input_path("/etc/passwd")

    def test_unique_async_jobs_and_content_dependent_analysis(self):
        with tempfile.TemporaryDirectory() as tmp:
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            a440 = queue.upload("a.wav", "audio/wav", tiny_wav_bytes(440))
            a660 = queue.upload("b.wav", "audio/wav", tiny_wav_bytes(660))
            first = queue.submit_analysis(artifact_id=a440.id)
            second = queue.submit_analysis(artifact_id=a660.id)
            self.assertNotEqual(first.id, second.id)
            done_first = wait_for(queue, first.id)
            done_second = wait_for(queue, second.id)
            self.assertEqual(done_first.status, "completed")
            self.assertEqual(done_second.status, "completed")
            self.assertGreater(done_first.outputs["duration_seconds"], 0.5)
            self.assertNotEqual(done_first.outputs["key"], "A minor")
            self.assertEqual(len(done_first.outputs["waveform_peaks"]), 64)
            self.assertNotEqual(done_first.outputs["chords"][0]["symbol"], done_second.outputs["chords"][0]["symbol"])
            self.assertIn("event: progress", queue.sse(first.id))

    def test_transcription_failure_is_persisted_when_basic_pitch_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            artifact = queue.upload("solo.wav", "audio/wav", tiny_wav_bytes())
            job = queue.submit_transcription(artifact_id=artifact.id, instrument_hint="piano")
            finished = wait_for(queue, job.id)
            if queue.adapters()["transcription"]["ready"]:
                self.assertIn(finished.status, {"completed", "failed"})
            else:
                self.assertEqual(finished.status, "failed")
                self.assertIn("basic_pitch", finished.outputs["error"])

    def test_separation_reports_unavailable_without_gpu_execution(self):
        with tempfile.TemporaryDirectory() as tmp:
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            artifact = queue.upload("mix.wav", "audio/wav", tiny_wav_bytes())
            job = queue.submit_separation(artifact_id=artifact.id, stem_count=4)
            finished = wait_for(queue, job.id)
            self.assertEqual(finished.status, "failed")
            self.assertIn("unavailable", finished.outputs["error"])

    def test_fastapi_upload_and_job_contracts_when_dependency_available(self):
        try:
            from fastapi.testclient import TestClient
            from patternforge_ml.app import create_app
        except Exception as exc:  # pragma: no cover
            self.skipTest(f"FastAPI runtime unavailable: {exc}")
        with tempfile.TemporaryDirectory() as tmp:
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            client = TestClient(create_app(queue))
            health = client.get("/health")
            uploaded = client.post("/uploads", files={"file": ("fixture.wav", tiny_wav_bytes(), "audio/wav")})
            artifact_id = uploaded.json()["id"]
            content = client.get(f"/artifacts/{artifact_id}/content")
            submitted = client.post("/analyze", data={"artifact_id": artifact_id})
            job_id = submitted.json()["id"]
            finished = wait_for(queue, job_id)
            events = client.get(f"/jobs/{job_id}/events")
            self.assertEqual(health.status_code, 200)
            self.assertIn("analysis", health.json()["adapters"])
            self.assertEqual(uploaded.status_code, 200)
            self.assertEqual(submitted.status_code, 200)
            self.assertEqual(content.status_code, 200)
            self.assertEqual(content.headers["content-type"].split(";")[0], "audio/wav")
            self.assertIn("inline", content.headers["content-disposition"])
            self.assertEqual(finished.status, "completed")
            self.assertIn("event: progress", events.text)

    def test_mp3_upload_analyzes_after_ffmpeg_decode(self):
        try:
            from fastapi.testclient import TestClient
            from patternforge_ml.app import create_app
        except Exception as exc:  # pragma: no cover
            self.skipTest(f"FastAPI runtime unavailable: {exc}")
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "fixture.wav"
            mp3 = Path(tmp) / "fixture.mp3"
            wav.write_bytes(tiny_wav_bytes(seconds=0.35))
            subprocess.run(["/usr/bin/ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), str(mp3)], check=True)
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            client = TestClient(create_app(queue))
            uploaded = client.post("/uploads", files={"file": ("fixture.mp3", mp3.read_bytes(), "audio/mpeg")})
            self.assertEqual(uploaded.status_code, 200)
            submitted = client.post("/analyze", data={"artifact_id": uploaded.json()["id"]})
            finished = wait_for(queue, submitted.json()["id"], timeout=10)
            self.assertEqual(finished.status, "completed")
            self.assertEqual(finished.outputs["decoder"], "ffmpeg-cpu")
            self.assertGreater(finished.outputs["duration_seconds"], 0.2)


    def test_chunk_upload_success_unicode_name_idempotent_retry_and_resume(self):
        try:
            from fastapi.testclient import TestClient
            from patternforge_ml.app import create_app
        except Exception as exc:  # pragma: no cover
            self.skipTest(f"FastAPI runtime unavailable: {exc}")
        with tempfile.TemporaryDirectory() as tmp:
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            client = TestClient(create_app(queue))
            data = tiny_wav_bytes(seconds=0.3) + b"pad" * 30000
            digest = hashlib.sha256(data).hexdigest()
            init = client.post("/uploads/chunked/init", json={
                "filename": "../DNF游戏配乐-痛苦之村列瑟芬_爱给网_aigei_com.wav",
                "content_type": "audio/wav",
                "total_size": len(data),
                "chunk_size": 65536,
                "sha256": digest,
            })
            self.assertEqual(init.status_code, 200)
            session = init.json()
            self.assertIn("DNF游戏配乐", session["filename"])
            session_id = session["id"]
            chunks = [data[index:index + session["chunk_size"]] for index in range(0, len(data), session["chunk_size"])]
            first = client.put(f"/uploads/chunked/{session_id}/chunks/0", content=chunks[0])
            retry = client.put(f"/uploads/chunked/{session_id}/chunks/0", content=chunks[0])
            self.assertEqual(first.status_code, 200)
            self.assertEqual(retry.status_code, 200)
            status = client.get(f"/uploads/chunked/{session_id}/status")
            self.assertEqual(status.json()["received_chunks"], [0])
            queue_after_restart = MlJobQueue(":memory:", Path(tmp) / "uploads")
            resumed = TestClient(create_app(queue_after_restart))
            self.assertEqual(resumed.get(f"/uploads/chunked/{session_id}/status").json()["received_chunks"], [0])
            for index, chunk in enumerate(chunks[1:], start=1):
                response = resumed.put(f"/uploads/chunked/{session_id}/chunks/{index}", content=chunk)
                self.assertEqual(response.status_code, 200)
            complete = resumed.post(f"/uploads/chunked/{session_id}/complete", json={"sha256": digest})
            self.assertEqual(complete.status_code, 200)
            artifact = complete.json()
            self.assertEqual(artifact["size_bytes"], len(data))
            self.assertEqual(Path(artifact["path"]).read_bytes(), data)
            self.assertIsNotNone(queue_after_restart.get_artifact(artifact["id"]))
            self.assertFalse((Path(tmp) / "uploads" / ".upload-sessions" / session_id).exists())

    def test_chunk_upload_rejects_incomplete_completion_wrong_hash_and_conflict(self):
        try:
            from fastapi.testclient import TestClient
            from patternforge_ml.app import create_app
        except Exception as exc:  # pragma: no cover
            self.skipTest(f"FastAPI runtime unavailable: {exc}")
        with tempfile.TemporaryDirectory() as tmp:
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            client = TestClient(create_app(queue))
            data = b"a" * 70000
            init = client.post("/uploads/chunked/init", json={"filename": "clip.mp3", "content_type": "audio/mpeg", "total_size": len(data), "chunk_size": 65536})
            self.assertEqual(init.status_code, 200)
            session_id = init.json()["id"]
            self.assertEqual(client.post(f"/uploads/chunked/{session_id}/complete", json={}).status_code, 400)
            self.assertEqual(client.put(f"/uploads/chunked/{session_id}/chunks/0", content=data[:65536]).status_code, 200)
            self.assertEqual(client.put(f"/uploads/chunked/{session_id}/chunks/0", content=b"b" * 65536).status_code, 409)
            self.assertEqual(client.put(f"/uploads/chunked/{session_id}/chunks/1", content=data[65536:]).status_code, 200)
            wrong = "0" * 64
            complete = client.post(f"/uploads/chunked/{session_id}/complete", json={"sha256": wrong})
            self.assertEqual(complete.status_code, 400)
            self.assertEqual(complete.json()["detail"]["error"], "sha256_mismatch")
            self.assertTrue((Path(tmp) / "uploads" / ".upload-sessions" / session_id).exists())

    def test_chunk_upload_size_limit_abort_cleanup_and_validation(self):
        try:
            from fastapi.testclient import TestClient
            from patternforge_ml.app import create_app
        except Exception as exc:  # pragma: no cover
            self.skipTest(f"FastAPI runtime unavailable: {exc}")
        with tempfile.TemporaryDirectory() as tmp:
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            queue.store.max_bytes = 100
            client = TestClient(create_app(queue))
            too_large = client.post("/uploads/chunked/init", json={"filename": "clip.mp3", "content_type": "audio/mpeg", "total_size": 101, "chunk_size": 65536})
            self.assertEqual(too_large.status_code, 400)
            self.assertEqual(too_large.json()["detail"]["error"], "upload_too_large")
            bad_type = client.post("/uploads/chunked/init", json={"filename": "clip.mp3", "content_type": "text/plain", "total_size": 10, "chunk_size": 65536})
            self.assertEqual(bad_type.status_code, 400)
            bad_ext = client.post("/uploads/chunked/init", json={"filename": "clip.txt", "content_type": "audio/mpeg", "total_size": 10, "chunk_size": 65536})
            self.assertEqual(bad_ext.status_code, 400)
            queue.store.max_bytes = 1000
            init = client.post("/uploads/chunked/init", json={"filename": "clip.mp3", "content_type": "audio/mpeg", "total_size": 80, "chunk_size": 65536})
            session_id = init.json()["id"]
            self.assertTrue((Path(tmp) / "uploads" / ".upload-sessions" / session_id).exists())
            abort = client.delete(f"/uploads/chunked/{session_id}")
            self.assertEqual(abort.status_code, 200)
            self.assertFalse((Path(tmp) / "uploads" / ".upload-sessions" / session_id).exists())
            self.assertEqual(client.get(f"/uploads/chunked/{session_id}/status").status_code, 404)


    def test_default_startup_track_registers_verified_artifact_and_serves_content(self):
        try:
            from fastapi.testclient import TestClient
            from patternforge_ml.app import create_app
        except Exception as exc:  # pragma: no cover
            self.skipTest(f"FastAPI runtime unavailable: {exc}")
        with tempfile.TemporaryDirectory() as tmp:
            asset = Path(tmp) / "dnf-pain-village-leshifen.mp3"
            data = b"ID3" + b"verified" * 1000
            asset.write_bytes(data)
            manifest, digest = write_default_manifest(tmp, asset, data)
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            env = {"PATTERNFORGE_DEFAULT_STARTUP_MANIFEST": str(manifest)}
            with patch.dict(os.environ, env, clear=False):
                client = TestClient(create_app(queue))
                response = client.get("/defaults/startup-track")
            self.assertEqual(response.status_code, 200)
            artifact = response.json()
            self.assertEqual(artifact["id"], f"default-startup-{digest[:24]}")
            self.assertEqual(artifact["filename"], "dnf-pain-village-leshifen.mp3")
            self.assertEqual(artifact["title"], "Fixture Prelude")
            self.assertEqual(artifact["profile"], "piano")
            self.assertEqual(artifact["content_type"], "audio/mpeg")
            self.assertEqual(artifact["size_bytes"], len(data))
            self.assertTrue(Path(artifact["path"]).resolve().is_relative_to((Path(tmp) / "uploads").resolve()))
            self.assertEqual(Path(artifact["path"]).read_bytes(), data)
            content = client.get(f"/artifacts/{artifact['id']}/content")
            self.assertEqual(content.status_code, 200)
            self.assertEqual(content.content, data)

    def test_default_startup_track_is_idempotent_across_repeated_requests_and_restart(self):
        try:
            from fastapi.testclient import TestClient
            from patternforge_ml.app import create_app
        except Exception as exc:  # pragma: no cover
            self.skipTest(f"FastAPI runtime unavailable: {exc}")
        with tempfile.TemporaryDirectory() as tmp:
            asset = Path(tmp) / "default.mp3"
            data = b"ID3" + b"restart" * 1000
            asset.write_bytes(data)
            manifest, digest = write_default_manifest(tmp, asset, data)
            db_path = Path(tmp) / "jobs.sqlite3"
            upload_root = Path(tmp) / "uploads"
            env = {"PATTERNFORGE_DEFAULT_STARTUP_MANIFEST": str(manifest)}
            with patch.dict(os.environ, env, clear=False):
                first_queue = MlJobQueue(db_path, upload_root)
                first_client = TestClient(create_app(first_queue))
                first = first_client.get("/defaults/startup-track").json()
                again = first_client.get("/defaults/startup-track").json()
                second_queue = MlJobQueue(db_path, upload_root)
                second = TestClient(create_app(second_queue)).get("/defaults/startup-track").json()
            self.assertEqual(first["id"], again["id"])
            self.assertEqual(first["id"], second["id"])
            self.assertEqual(first["path"], again["path"])
            self.assertEqual(first["path"], second["path"])
            self.assertEqual(len(list((upload_root / "defaults" / first["id"]).glob("*.mp3"))), 1)

    def test_default_startup_track_rejects_missing_asset_and_wrong_hash(self):
        try:
            from fastapi.testclient import TestClient
            from patternforge_ml.app import create_app
        except Exception as exc:  # pragma: no cover
            self.skipTest(f"FastAPI runtime unavailable: {exc}")
        with tempfile.TemporaryDirectory() as tmp:
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            missing_env = {"PATTERNFORGE_DEFAULT_STARTUP_MANIFEST": str(Path(tmp) / "missing-manifest.json")}
            with patch.dict(os.environ, missing_env, clear=False):
                missing = TestClient(create_app(queue)).get("/defaults/startup-track")
            self.assertEqual(missing.status_code, 404)
            asset = Path(tmp) / "wrong.mp3"
            asset.write_bytes(b"ID3bad")
            wrong_manifest, _ = write_default_manifest(tmp, asset, asset.read_bytes())
            payload = __import__("json").loads(wrong_manifest.read_text(encoding="utf-8"))
            payload["audio"]["sha256"] = "0" * 64
            wrong_manifest.write_text(__import__("json").dumps(payload), encoding="utf-8")
            wrong_env = {"PATTERNFORGE_DEFAULT_STARTUP_MANIFEST": str(wrong_manifest)}
            with patch.dict(os.environ, wrong_env, clear=False):
                wrong = TestClient(create_app(queue)).get("/defaults/startup-track")
            self.assertEqual(wrong.status_code, 400)
            self.assertEqual(wrong.json()["detail"]["error"], "default_asset_sha256_mismatch")

    def test_default_startup_track_ignores_client_path_and_confines_runtime_copy(self):
        try:
            from fastapi.testclient import TestClient
            from patternforge_ml.app import create_app
        except Exception as exc:  # pragma: no cover
            self.skipTest(f"FastAPI runtime unavailable: {exc}")
        with tempfile.TemporaryDirectory() as tmp:
            asset = Path(tmp) / "real.mp3"
            data = b"ID3" + b"immutable" * 1000
            asset.write_bytes(data)
            manifest, digest = write_default_manifest(tmp, asset, data)
            queue = MlJobQueue(":memory:", Path(tmp) / "uploads")
            env = {"PATTERNFORGE_DEFAULT_STARTUP_MANIFEST": str(manifest)}
            with patch.dict(os.environ, env, clear=False):
                artifact = TestClient(create_app(queue)).get("/defaults/startup-track?path=/etc/passwd").json()
            copied = Path(artifact["path"]).resolve()
            self.assertTrue(copied.is_relative_to((Path(tmp) / "uploads").resolve()))
            self.assertNotEqual(copied, asset.resolve())
            self.assertEqual(copied.read_bytes(), data)

    def test_basic_pitch_note_parser_uses_amplitude_not_pitch_bends_for_confidence(self):
        notes = basic_pitch_events_to_notes([(0.0, 0.5, 60, 0.42, [3, 4, 5])], 120.0)
        self.assertEqual(notes[0]["pitch"], "C4")
        self.assertEqual(notes[0]["confidence"], 0.42)
        self.assertEqual(notes[0]["velocity"], 0.42)

    def test_analyze_wav_reflects_fixture_duration(self):
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            path = Path(tmp.name)
        try:
            path.write_bytes(tiny_wav_bytes(seconds=0.25))
            result = analyze_wav(path)
            self.assertAlmostEqual(result["duration_seconds"], 0.25, places=2)
            self.assertEqual(result["sample_rate"], 8000)
        finally:
            path.unlink(missing_ok=True)


if __name__ == "__main__":
    unittest.main()
