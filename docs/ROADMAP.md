# PatternForge Roadmap

## Multitrack Transcription

PatternForge v0.1.0 uses Spotify Basic Pitch as a composite pitch transcription path for piano and solo-instrument material. The multitrack path is gated on two separate capabilities:

- Stem separation: add a verified Demucs-class separator only when install size, runtime behavior, and source-leakage evaluation are acceptable.
- Multi-instrument AMT: evaluate MT3-class transcription for instrument-conditioned or multitrack output rather than presenting composite pitch events as recognized instruments.

Evaluation gates include per-instrument precision/recall, instrument leakage between stems/tracks, timing drift, memory/runtime limits on CPU and GPU, and clear UI language when confidence is low.

## Notation

- Improve ties across measures and tuplets.
- Add configurable hand split and clef strategy per project.
- Add MusicXML round-trip import tests against OSMD-rendered fixtures.

## Collaboration

- Stabilize project history exchange through the bridge.
- Add review queues for accepted and rejected transcription edits.
- Add release screenshots and sample project bundles once supervisor QA is complete.
