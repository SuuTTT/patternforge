# PatternForge Roadmap

## Reward-First Education Slice

The full education competition platform is a multi-week product, but a thin ComposeQuest slice can strengthen the Audiotool Let's Build submission after the Backblaze deadline. The competition-critical slice is one polished level pack, deterministic feedback, agent replay, and live Audiotool score integration. It must not expand the current Backblaze vertical slice before that entry is stable.

## ComposeQuest and PatternForge Arena

Phase A is a local deterministic judge over score JSON and typed edit actions. It includes 12 progressive levels, public predicates, targeted hints, exact replay, and local progress. It does not execute arbitrary user code.

Phase B adds AcWing/Codeforces-style course and contest organization: level packs, scheduled problem sets, frozen rules, submission history, separate human/agent standings, hidden seeds, editorials, and discussion.

Phase C adds the research environment: `reset`, `observe`, `act`, `render`, and `submit`; fixed tool and compute budgets; trajectory manifests; random, heuristic, tool-using LLM, imitation, and RL baselines.

Promotion gates:

- Judge replay is bit-for-bit deterministic for score state and verdict.
- Every level has a known valid solution and adversarial reward-hacking tests.
- Hidden tests never enter browser or agent observations.
- Human learning mode hides optimization leaderboards until concept completion.
- Agent standings report model, tools, tokens/API cost, actions, runtime, and invalid operations.
- Creative/aesthetic scores are never the sole acceptance criterion without human calibration.

Detailed design: [PatternForge Arena and ComposeQuest](education-arena-design.md).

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
