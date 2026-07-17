# PatternForge

PatternForge is a local-first music sketching and transcription workbench. v0.1.0 is piano-first: it supports an original piano demo, audio upload/playback, local analysis, Basic Pitch composite pitch transcription for piano or solo-instrument recordings, piano-roll editing, MIDI-like export, and MusicXML notation preview.

## Quick Start

```bash
npm install
PYTHONPATH=services/ml services/ml/.venv/bin/uvicorn patternforge_ml.app:app --host 127.0.0.1 --port 18110
VITE_ML_SIDECAR_URL=http://127.0.0.1:18110 npm run dev -- --host 127.0.0.1 --port 18111
```

Generate the checked-in default demo again:

```bash
CUDA_VISIBLE_DEVICES= python3 scripts/generate_default_demo.py
```

## Default Demo

The public default is `PatternForge Prelude No. 1`, an original deterministic pure-piano demo generated in this repository. Its manifest is at `apps/studio/public/audio/defaults/manifest.json`. No third-party recording is distributed as the default asset.

## Architecture

- `apps/studio`: Vite/React UI for audio import, transport, piano roll, notation, and review flows.
- `packages/score-model`: project model, editing, generation helpers, MIDI/MusicXML export, and roll geometry.
- `services/ml`: FastAPI sidecar for local uploads, default artifact registration, analysis, separation availability reporting, and Basic Pitch transcription.

## Privacy

Uploads and generated job artifacts stay in the local runtime store unless an operator explicitly wires a cloud adapter. v0.1.0 does not require GPU allocation for tests or default operation.

## Supported Audio

The sidecar accepts `.wav`, `.mp3`, `.m4a`, `.flac`, and `.ogg`, decoding through CPU ffmpeg for analysis and Basic Pitch input preparation.

## v0.1 Limitations

- Basic Pitch is instrument-agnostic and polyphonic, but works best on one instrument at a time; PatternForge labels its output as composite pitch transcription.
- Mixed arrangements are not presented as instrument-recognized multitrack transcription. That requires future stem separation plus MT3-class AMT evaluation.
- Notation export uses a conservative piano grand-staff projection and measure windows; advanced ties/tuplets remain roadmap work.

## Screenshots

Release screenshots will be added under `docs/screenshots/` after supervisor QA.

## Documentation

- [Release notes](RELEASE_NOTES.md)
- [Changelog](CHANGELOG.md)
- [Roadmap](docs/ROADMAP.md)
- [PatternForge Arena and ComposeQuest design](docs/education-arena-design.md)
- [v0.1.0 blog](docs/blog/2026-07-10-patternforge-v0.1.0.md)
- [RTX 5070 Ti smoke and BabySlakh quality report](docs/blog/2026-07-14-rtx-5070-ti-smoke-and-babyslakh-report.md)
