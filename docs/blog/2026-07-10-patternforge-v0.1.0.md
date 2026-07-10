# PatternForge v0.1.0: Piano-First Transcription You Can Inspect

Date: 2026-07-10

## Problem

PatternForge started as a local music workbench, but the pre-release default asset and UI language implied more than the system could honestly do. A mixed arrangement was being collapsed into one layer, the piano roll compressed long transcriptions into a short percentage grid, and the notation path could produce many anchors while rendering almost no visible music.

## What Works

PatternForge v0.1.0 is intentionally piano-first. It ships an original generated piano demo, `PatternForge Prelude No. 1`, with a deterministic script, manifest, MP3, MIDI, and score JSON. Users can upload audio, play it locally, run CPU analysis, run Basic Pitch for piano or solo-instrument composite pitch transcription, edit notes in a scrollable piano roll, and render concert-pitch piano MusicXML in windows.

## Architecture

The React studio talks to a local FastAPI sidecar. The sidecar manages uploads and verified default artifacts, decodes audio with ffmpeg, runs local analysis, and invokes Basic Pitch through a CPU subprocess when available. Score logic lives in `packages/score-model`, including timeline geometry, MIDI export, and MusicXML generation.

## Evidence

Release-candidate verification on 2026-07-10 used CUDA disabled for tests and jobs. `npm run typecheck` passed, `npm test` passed with 18 test files and 92 tests, `npm run build` passed with only the expected large OSMD chunk warning, and Python sidecar unittest discovery passed 15 tests. `ffprobe` reported the generated MP3 as mp3, 17.031837 seconds, and 272,971 bytes. The default endpoint registered `default-startup-4965944d05886b7d2f84fa9d`; local analysis completed at 17.0 seconds and 120.0 BPM; Basic Pitch transcription completed with 42 notes. Local studio and the existing Cloudflare tunnel both returned HTTP 200.

## Honest Limits

Spotify Basic Pitch describes itself as instrument-agnostic and polyphonic, and its README says it works best on one instrument at a time: https://github.com/spotify/basic-pitch. PatternForge therefore labels Basic Pitch output as composite pitch transcription, not instrument-separated recognition. Mixed arrangements remain playable and analyzable, but v0.1.0 does not claim true mixed-instrument transcription.

## Research Rationale

The roadmap separates two problems. Demucs-class systems address source separation: https://github.com/facebookresearch/demucs. MT3-class systems address multi-task, multitrack music transcription: https://research.google/pubs/mt3-multi-task-multitrack-music-transcription/. PatternForge needs both evaluation gates before presenting separated instruments as recognized tracks. MusicXML rendering uses OpenSheetMusicDisplay, which renders browser sheet music from MusicXML: https://github.com/opensheetmusicdisplay/opensheetmusicdisplay.

## Roadmap

Next milestones are stem-separation evaluation, MT3-class AMT experiments with instrument leakage tests, stronger notation ties/tuplets, and collaboration review flows.

## How To Run

```bash
npm install
PYTHONPATH=services/ml services/ml/.venv/bin/uvicorn patternforge_ml.app:app --host 127.0.0.1 --port 18110
VITE_ML_SIDECAR_URL=http://127.0.0.1:18110 npm run dev -- --host 127.0.0.1 --port 18111
```
