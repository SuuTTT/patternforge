# PatternForge ML Sidecar

Local-first FastAPI contract for audio separation, transcription, and analysis.

```bash
PYTHONPATH=services/ml python3 -m unittest discover -s services/ml/tests
PYTHONPATH=services/ml uvicorn patternforge_ml.app:app --host 127.0.0.1 --port 18092
```

The current adapters are deterministic local contracts. They persist job state in SQLite, emit SSE-style progress events, and return stem/note/analysis manifests without reading real secrets or touching shared GPU experiments. Future Demucs and Basic Pitch runners can replace the adapter internals without changing the API.
