# PatternForge Audio Ingestion Review

Date: 2026-07-10

## Decision

PatternForge will use Ableton Live 12 as its primary workflow and information-
architecture reference. The product should follow the familiar Browser +
Session/Arrangement + Detail View + Inspector shape without copying Ableton's
branding, visual assets, or source code. FL Studio is a secondary reference for
piano-roll editing details only.

This decision is based on workflow fit, not an unverified market-share claim.
Live 12 already presents stem separation as an operation on audio clips and
audio-to-MIDI conversion as a clip workflow, which closely matches
PatternForge's ingest, analyze, transcribe, correct, and arrange loop.

## Code Review Findings

### P0 - The visible import feature is not implemented

- The studio has no file picker and never sends audio bytes to the ML service.
- `/separate`, `/transcribe`, and `/analyze` accept server-side path strings.
- The studio displays a plan for `imports/demo.mp3` and hard-coded notes.
- Transcription output is never inserted into the canonical project as an
  editable layer.

### P0 - The ML adapters return canned output

- The separation adapter fabricates stem paths and reports `model_ready: false`.
- The transcription adapter returns three fixed notes.
- The analysis adapter always returns 108 BPM, A minor, and fixed chords.
- Existing tests verify the deterministic contract, not inference from audio.

### P1 - The service boundary is unsafe for real inference

- Raw server paths are accepted without confinement to a managed upload root.
- There are no file-size, MIME, extension, or codec checks.
- The browser is configured for `127.0.0.1:18092`, which points at the viewer's
  machine when the studio is served remotely.
- No explicit CORS or deploy-time sidecar URL policy exists.

### P1 - The job queue is synchronous

- Submission runs an adapter in the request thread and stores a completed job.
- The SSE endpoint replays stored messages; it does not stream live progress.
- Length-based job IDs and a shared SQLite connection are unsafe under
  concurrent submissions.

### P1 - The default ingestion plan selects the wrong stem

The plan asks the transcriber to process stem index 1, which is `drums.wav`,
while passing the instrument hint `bass`.

### P2 - Confidence and provenance are incomplete

- Low model confidence is mapped to `ai-edited`, even before a user edit.
- Confidence is discarded when notes enter the canonical layer, preventing a
  durable confidence display and correction audit.
- Re-running analysis can append duplicate chord events with colliding IDs.

### Corrected audit note

The current authoritative workspace does contain direct piano-roll selection,
draw, delete, drag, resize, duplicate, quantize, velocity, loop, and undo/redo
handlers. An older local revision did not. The editor is real; the audio-to-note
path feeding it is not.

## Industry Reference

### Primary: Ableton Live 12

Adopt these workflow conventions:

1. Import creates an audio clip immediately.
2. Clip actions expose Separate Stems, Transcribe, and Analyze.
3. Separation creates grouped audio tracks: Vocals, Drums, Bass, and Other.
4. The lower Detail View switches between Audio, Notes, Analysis, Code, and
   Notation for the selected clip.
5. Model progress and errors remain attached to the clip/job, not a detached
   dashboard card.
6. Returned notes create a new editable MIDI/score layer with confidence intact.

References:

- https://www.ableton.com/en/live-manual/12/stem-separation/
- https://www.ableton.com/en/live-manual/11/converting-audio-to-midi/
- https://www.ableton.com/en/live-manual/12/

### Secondary: FL Studio piano roll

Use its mature note-drawing, selection, slicing, snapping, velocity, and scale
interaction patterns to evaluate the existing PatternForge editor.

Reference: https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/pianoroll.htm

## Model Stack

### Phase A - Practical local pipeline

- Separation: pluggable separator with a fast Demucs-compatible baseline and a
  high-quality Mel-Band RoFormer or BS-RoFormer option after checkpoint and
  license review. Demucs is archived and must not be called the SOTA default.
- Selected-stem transcription: Spotify Basic Pitch as the lightweight CPU
  baseline. Preserve onset, offset, pitch, velocity, and confidence.
- Beat/downbeat: Beat This.
- Tempo/sections: All-In-One, with beat results reconciled through an analysis
  adapter.
- Chords: a deterministic chroma/template baseline first; ChordFormer remains
  an optional research adapter until code, checkpoints, and reproducibility are
  verified.

### Phase B - Multi-instrument evaluation

Evaluate YourMT3+ and current AMT Challenge systems behind the existing
transcriber interface. Do not promote a research model to default based only on
paper headline metrics; compare it on the PatternForge audit set and correction
time.

Research references:

- Basic Pitch: https://github.com/spotify/basic-pitch
- MT3: https://research.google/pubs/mt3-multi-task-multitrack-music-transcription/
- YourMT3+: https://arxiv.org/abs/2407.04822
- 2025 AMT Challenge: https://openreview.net/pdf?id=NG187AZ71W
- Demucs: https://github.com/facebookresearch/demucs
- Mel-Band RoFormer: https://arxiv.org/abs/2310.01809
- Beat This: https://github.com/CPJKU/beat_this
- All-In-One: https://github.com/mir-aidj/all-in-one
- ChordFormer: https://arxiv.org/abs/2502.11840

## Acceptance Gate

Use a versioned 10-30 clip audit set covering clean solo piano, trumpet, flute,
selected separated stems, and full mixes. Report:

- note onset F1 and note-with-offset F1;
- separation SDR by stem;
- beat and downbeat F-measure;
- weighted chord-symbol recall;
- median user correction time and edit distance;
- failure rate by codec and duration.

The existing universal `>=90% note F1` requirement is not a valid standalone
release gate. It must name the dataset, tolerance, instrument class, and metric.
Correction time is the primary product metric because the output is intended to
be edited.

## Implementation Order

1. Managed upload artifacts with validation and path confinement.
2. Real asynchronous jobs and honest adapter readiness reporting.
3. Basic Pitch selected-track transcription on CPU.
4. Analysis adapters and confidence-preserving score conversion.
5. Ableton-like studio shell and clip-attached actions.
6. Separation model activation after isolated CPU validation; no active GPU
   experiment may be touched.
7. Benchmark harness and model promotion gate.
