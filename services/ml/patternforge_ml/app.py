import os
import shutil
from dataclasses import asdict
from pathlib import Path
from urllib.parse import quote

from .chunk_uploads import ChunkUploadManager, validate_content_type
from .defaults import DefaultStartupTrackRegistrar
from .jobs import MlJobQueue, create_default_queue


queue = create_default_queue()
UPLOAD_CHUNK_BYTES = 1024 * 1024


def create_app(runtime_queue: MlJobQueue | None = None):
    try:
        from fastapi import FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile
        from fastapi.middleware.cors import CORSMiddleware
        from fastapi.responses import FileResponse, PlainTextResponse
    except ModuleNotFoundError as exc:
        raise RuntimeError("Install services/ml/requirements.txt to run the PatternForge ML sidecar.") from exc

    active_queue = runtime_queue or queue
    app = FastAPI(title="PatternForge ML Sidecar", version="0.1.0")
    origins = [item.strip() for item in os.getenv("PATTERNFORGE_CORS_ORIGINS", "http://127.0.0.1:18090,http://localhost:18090,http://127.0.0.1:18111,http://localhost:18111").split(",") if item.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.get("/health")
    def health():
        return {
            "mode": "local-first",
            "privacy": "recordings stay local unless a cloud adapter is explicitly enabled",
            "jobs": len(active_queue.list_jobs()),
            "upload_max_bytes": active_queue.store.max_bytes,
            "upload_root": str(active_queue.store.root),
            "cors_origins": origins,
            "adapters": active_queue.adapters(),
        }

    chunk_uploads = ChunkUploadManager(active_queue.store)

    @app.get("/defaults/startup-track")
    def default_startup_track():
        try:
            return DefaultStartupTrackRegistrar(active_queue).public()
        except ValueError as exc:
            status = 404 if str(exc) in {"default_asset_not_found", "default_manifest_not_found"} else 400
            raise HTTPException(status_code=status, detail={"error": str(exc)}) from exc

    @app.post("/uploads")
    async def upload(file: UploadFile = File(...)):
        artifact_dir: Path | None = None
        try:
            artifact_id, clean, extension, content_type, artifact_dir, path = active_queue.store.prepare(
                file.filename or "audio.wav",
                validate_content_type(file.content_type),
            )
            size = 0
            with path.open("wb") as handle:
                while True:
                    chunk = await file.read(UPLOAD_CHUNK_BYTES)
                    if not chunk:
                        break
                    size += len(chunk)
                    if size > active_queue.store.max_bytes:
                        raise ValueError("upload_too_large")
                    handle.write(chunk)
            artifact = active_queue.store.artifact_from_path(artifact_id, clean, extension, content_type, size, path)
            return asdict(active_queue.record_artifact(artifact))
        except ValueError as exc:
            if artifact_dir is not None:
                shutil.rmtree(artifact_dir, ignore_errors=True)
            raise HTTPException(status_code=400, detail={"error": str(exc)}) from exc
        except Exception as exc:
            if artifact_dir is not None:
                shutil.rmtree(artifact_dir, ignore_errors=True)
            raise HTTPException(status_code=500, detail={"error": f"upload_failed: {exc}"}) from exc
        finally:
            await file.close()


    @app.post("/uploads/chunked/init")
    async def chunk_upload_init(request: Request):
        try:
            payload = await request.json()
            session = chunk_uploads.init(
                str(payload.get("filename") or "audio.wav"),
                str(payload.get("content_type") or "application/octet-stream"),
                int(payload.get("total_size") or 0),
                int(payload["chunk_size"]) if payload.get("chunk_size") is not None else None,
                str(payload["sha256"]) if payload.get("sha256") else None,
            )
            return session.public()
        except ValueError as exc:
            raise HTTPException(status_code=400, detail={"error": str(exc)}) from exc

    @app.get("/uploads/chunked/{session_id}/status")
    def chunk_upload_status(session_id: str):
        try:
            return chunk_uploads.status(session_id).public()
        except ValueError as exc:
            status = 404 if str(exc) == "upload_session_not_found" else 400
            raise HTTPException(status_code=status, detail={"error": str(exc)}) from exc

    @app.put("/uploads/chunked/{session_id}/chunks/{index}")
    async def chunk_upload_chunk(session_id: str, index: int, request: Request, x_chunk_sha256: str | None = Header(None)):
        try:
            session = chunk_uploads.receive_chunk(session_id, index, await request.body(), x_chunk_sha256)
            return session.public()
        except ValueError as exc:
            status = 409 if str(exc) == "chunk_conflict" else 400
            if str(exc) == "upload_session_not_found":
                status = 404
            raise HTTPException(status_code=status, detail={"error": str(exc)}) from exc

    @app.post("/uploads/chunked/{session_id}/complete")
    async def chunk_upload_complete(session_id: str, request: Request):
        try:
            body = await request.body()
            payload = {} if not body else __import__("json").loads(body.decode("utf-8"))
            artifact = chunk_uploads.complete(session_id, str(payload["sha256"]) if payload.get("sha256") else None)
            return asdict(active_queue.record_artifact(artifact))
        except ValueError as exc:
            status = 404 if str(exc) == "upload_session_not_found" else 400
            raise HTTPException(status_code=status, detail={"error": str(exc)}) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail={"error": f"upload_complete_failed: {exc}"}) from exc

    @app.delete("/uploads/chunked/{session_id}")
    def chunk_upload_abort(session_id: str):
        try:
            return chunk_uploads.abort(session_id)
        except ValueError as exc:
            status = 404 if str(exc) == "upload_session_not_found" else 400
            raise HTTPException(status_code=status, detail={"error": str(exc)}) from exc

    @app.get("/artifacts/{artifact_id}/content")
    def artifact_content(artifact_id: str, disposition: str = Query("inline", pattern="^(inline|attachment)$")):
        try:
            artifact = active_queue.get_artifact(artifact_id)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail={"error": str(exc)}) from exc
        if artifact is None:
            raise HTTPException(status_code=404, detail={"error": "artifact_not_found"})
        ascii_name = artifact.filename.encode("ascii", "ignore").decode("ascii").replace('"', "") or f"audio{artifact.extension}"
        utf8_name = quote(artifact.filename)
        disposition_value = f'{disposition}; filename="{ascii_name}"; filename*=UTF-8\'\'{utf8_name}'
        headers = {"Content-Disposition": disposition_value}
        return FileResponse(artifact.path, media_type=artifact.content_type, headers=headers)

    @app.post("/separate")
    def separate(artifact_id: str | None = Form(None), input_path: str | None = Form(None), stem_count: int = Form(4)):
        try:
            return asdict(active_queue.submit_separation(artifact_id, input_path, stem_count))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail={"error": str(exc)}) from exc

    @app.post("/transcribe")
    def transcribe(artifact_id: str | None = Form(None), input_path: str | None = Form(None), instrument_hint: str = Form("piano")):
        try:
            return asdict(active_queue.submit_transcription(artifact_id, input_path, instrument_hint))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail={"error": str(exc)}) from exc

    @app.post("/analyze")
    def analyze(artifact_id: str | None = Form(None), input_path: str | None = Form(None)):
        try:
            return asdict(active_queue.submit_analysis(artifact_id, input_path))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail={"error": str(exc)}) from exc

    @app.get("/jobs")
    def jobs():
        return [asdict(job) for job in active_queue.list_jobs()]

    @app.get("/jobs/{job_id}")
    def job(job_id: str):
        current = active_queue.get(job_id)
        if current is None:
            raise HTTPException(status_code=404, detail={"error": "job_not_found"})
        return asdict(current)

    @app.get("/jobs/{job_id}/events", response_class=PlainTextResponse)
    def job_events(job_id: str):
        if active_queue.get(job_id) is None:
            raise HTTPException(status_code=404, detail={"error": "job_not_found"})
        return active_queue.sse(job_id)

    return app


app = create_app()
