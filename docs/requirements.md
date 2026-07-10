# Requirements Specification — Personal AI Music Studio (working name: "PatternForge")

**Version:** 0.2
**Date:** 2026-07-07
**Changes from 0.1:** added FR-4 Editability & Control layer for AI-generated music; expanded coaching into FR-5 Education & Critique; multi-backend pattern engines (Strudel + Glicol, pluggable); transcription phased (single-track first, multi-instrument later); M3 benchmarks LLM-codegen *and* symbolic-model generation; real-time audio-in analysis deferred to v2.

---

## 1. Vision & Scope

A personal, code-first music workstation for a musician-programmer (piano, trumpet, flute) that unifies four loops:

1. **Compose & perform** — write music as live-codeable patterns (Strudel, Glicol, extensible to more languages), hear changes instantly.
2. **Ingest & understand** — take any audio, separate it into stems, transcribe into symbolic form (MIDI / MusicXML / pattern code).
3. **AI co-arranger with full user control** — an agent that generates chords, melodies, basslines, arrangements *in the symbolic domain*, where every generated element is inspectable, parameterized, and editable at multiple granularities.
4. **Teacher & critic** — the agent teaches music theory (harmony, chords, voice leading, arrangement techniques) in context, and reviews the user's own compositions with actionable feedback.

**Design principles:**
- **P1 — Nothing opaque:** every AI output lands as human-readable, editable artifacts (pattern code, MIDI, notation). No audio-only generations.
- **P2 — Control over convenience:** prefer exposing musical parameters and structure to one-shot "magic" generation.
- **P3 — Engine-agnostic core:** the musical model (notes, chords, sections, layers) is independent of any pattern language; Strudel/Glicol are render targets.
- **P4 — Learning is a first-class output:** the system should make the user a better composer, not just produce music.

**Out of scope (v1):** vocal synthesis, mixing/mastering, social/sharing, mobile, real-time collaborative editing, real-time audio-in analysis (v2 — see §8).

---

## 2. Users & Use Cases

Single primary user, four hats: **Composer**, **Performer/learner**, **Student of theory**, **Researcher** (model experimentation).

### Key end-to-end scenarios

- **S1 — Hum to arrangement:** record a melody → transcribe to MIDI → convert to pattern → "arrange as a jazz trio" → AI writes drum/bass/comping layers → user edits at code, piano-roll, or parameter level → export MIDI + audio.
- **S2 — Reverse-engineer a song:** import MP3 → separate stems → transcribe (v1: one chosen stem; v1.5+: all stems) → per-track notation + chord analysis → extract progression as reusable pattern code.
- **S3 — Controlled generation:** "give me 3 reharmonization options for bars 5–8, keep the melody fixed, no chord extensions beyond 9ths" → agent returns labeled variants → user auditions each in-loop, accepts one, tweaks a single chord by hand.
- **S4 — Theory lesson in context:** "why does this ii–V–I work, and show me two substitutions I could use here" → agent explains with the user's actual bars, renders each substitution as a playable variant.
- **S5 — Composition review:** user submits their own piece → agent produces a structured critique (harmony, melody contour, rhythm, arrangement, form) with concrete, playable suggested edits — each individually acceptable/rejectable.
- **S6 — Practice coach:** isolate a transcribed part → transposed for B♭ trumpet, tempo-scaled, click track, section looping.

---

## 3. Functional Requirements

### FR-1 Composition & Playback Engine (multi-backend)
- FR-1.1 **Engine abstraction:** a common internal score model (layers → sections → events with pitch/time/velocity/articulation + chord track + tempo/meter map). Pattern engines are pluggable **render/execution backends** implementing a small interface: `compile(scoreFragment) -> code`, `parse(code) -> scoreFragment (best effort)`, `evaluate(code)`, `stop()`, capability flags.
- FR-1.2 **Backend #1: Strudel** (JS/WebAudio; mini-notation, scales, Euclidean rhythms, effects). **Backend #2: Glicol** (Rust/WASM; graph-based synthesis, sample-accurate). More backends (TidalCycles via OSC, Sonic Pi) addable without core changes.
- FR-1.3 Live re-evaluation: code changes apply at the next cycle boundary without stopping audio; per-layer evaluate/mute/solo.
- FR-1.4 Multi-track project model persisted as versioned plain-text files (git-friendly); a project may mix backends per layer where routing allows.
- FR-1.5 Output routing: built-in synth for sketching; MIDI-out and OSC-out to external synths/DAW. MIDI-in for playing and recording patterns.
- FR-1.6 Export: WAV/stems render, per-track MIDI, MusicXML.

### FR-2 Audio Ingestion: Separation & Transcription (phased)
- FR-2.1 Import WAV/MP3/M4A and microphone recordings.
- FR-2.2 Stem separation via local Demucs (htdemucs), 4-stem minimum, 6-stem optional; pluggable cloud adapters.
- FR-2.3 **Transcription Phase A (v1):** single-track transcription — user picks one stem (or uploads a solo recording); Basic Pitch as default local model; target ≥90% note F1 on clean solo piano/wind recordings. Output: MIDI + confidence per note.
- FR-2.4 **Transcription Phase B (v1.5+):** multi-instrument mode — transcribe all stems in one job into a multi-track score; adapter interface ready from day one so MT3-class models or Klangio/Songscription APIs slot in without pipeline changes.
- FR-2.5 Musical analysis: tempo/beat grid, key, per-beat chord recognition, song-section segmentation.
- FR-2.6 MIDI → pattern-code converter per backend (quantized grid selectable or unquantized); round-trip lossless for quantized material.
- FR-2.7 Notation view (MusicXML via Verovio/OSMD) + piano-roll; edits propagate back to score model → patterns.
- FR-2.8 Transposing-instrument support (B♭ trumpet): concert vs written pitch toggle everywhere.

### FR-3 AI Co-Arranger (generation)
- FR-3.1 Chat agent with MCP-style tools over the whole system: read/patch patterns, transport control, run separation/transcription, query analysis, import/export.
- FR-3.2 Generation tasks (symbolic output only): chord progressions & reharmonization; melody & counter-melody; bassline, drums, arpeggio/comping; full N-part arrangement with form (intro/A/B/bridge/outro).
- FR-3.3 Constraints honored: key/scale, tempo, instrument ranges (piano, B♭ trumpet, C flute), voice-leading rules toggle, frozen regions ("keep bars 1–4 and the melody layer fixed").
- FR-3.4 **Dual generation paths, both in M3:** (a) LLM writing pattern code / MIDI directly; (b) dedicated symbolic-music models (Magenta-class / MIDI-LMs) behind the same generator interface. Built-in A/B benchmark harness: same brief → both paths → user rates → logged (FR-6.2).
- FR-3.5 Validity guarantee: generated code linted/parsed against backend grammar before applying; auto-repair or reject — never break the running loop. Generated MIDI validated against constraints (range, key) with violations reported.

### FR-4 Editability & Control of AI-Generated Music  ← new, core
The problem with AI music tools is take-it-or-leave-it output. Every generation in this system must be controllable **before**, **during**, and **after** generation:

**Before (specification controls):**
- FR-4.1 Structured generation briefs, not just free text: form pickers for key, mode, tempo, style tags, energy curve per section, density, syncopation level, harmonic complexity (triads → extended → modal), instrumentation — compiled into the prompt/model conditioning. Free-text field supplements, never replaces, the structured brief.
- FR-4.2 Region scoping: every generation targets an explicit scope (layer × bar range × section); "frozen" regions are hard constraints.
- FR-4.3 Variant count: request N alternatives per brief (default 3), each auditionable in-loop with one keystroke.

**During (interactive steering):**
- FR-4.4 Streaming preview: hear the leading variant while others render; abort/regenerate cheaply.
- FR-4.5 Conversational refinement operators with musical semantics: "darker", "more space", "walk the bass", "invert the voicing", "shift accent to the and-of-2" — each maps to a documented transformation on the score model where possible (deterministic), falling back to LLM edit otherwise, and the applied transformation is named in the changelog.

**After (multi-granularity editing):**
- FR-4.6 Three synchronized edit surfaces over the same score model: **code** (pattern language), **piano roll** (drag notes, velocities), **notation** (engraved score). An edit in any surface updates the others.
- FR-4.7 **Diff-based acceptance:** agent changes arrive as reviewable diffs per layer; accept / reject / partially accept (per bar or per note-group). Nothing is applied silently.
- FR-4.8 **Provenance tracking:** every note/region tagged {human | AI(model, prompt-id) | AI-then-edited}; filterable view ("show me everything AI wrote that I haven't reviewed").
- FR-4.9 Full undo tree (not linear undo): branch from any earlier state; snapshots on every accepted generation; entire history is git commits under the hood.
- FR-4.10 Parameter re-touch: for deterministic transformations (quantize strength, swing %, velocity curve, humanization, octave, voicing spread), expose sliders that re-run the transform live rather than requiring regeneration.
- FR-4.11 Lock hierarchy: lock a note, a bar, a layer, or a section against both manual and AI modification.

### FR-5 Education, Coaching & Critique  ← expanded
- FR-5.1 **Contextual theory teaching:** agent explains harmony/rhythm/form concepts *using the user's current project material* — Roman-numeral analysis of the user's progression, naming cadences/tensions, rendering examples as playable variants. Explanations at selectable depth (beginner/intermediate/advanced).
- FR-5.2 **Curriculum mode:** a structured, adaptive lesson track (intervals → triads → seventh chords → functional harmony → voice leading → reharmonization → arrangement/orchestration → counterpoint basics), each lesson pairing a short explanation with an interactive exercise executed in the pattern engine, and the agent checking the user's answer.
- FR-5.3 **Arrangement tricks library:** a curated, searchable knowledge base (call-and-response, pedal points, countermelody placement, drop voicings, tension curves, drum fills at section boundaries, register separation...). Each trick has an explanation + a one-click "apply to my selection" demonstration.
- FR-5.4 **Composition critique mode:** on request, agent reviews the user's piece and returns a structured report: form & pacing, harmonic analysis, melodic contour & phrase structure, rhythmic interest, arrangement balance/register usage — each observation linked to specific bars, with severity (observation / suggestion / issue) and, where applicable, a playable suggested edit conforming to FR-4.7 diff acceptance.
- FR-5.5 Critique is opt-in per dimension ("only comment on harmony") and calibrated to be honest, specific, and constructive — no generic praise.
- FR-5.6 Practice coaching: practice plans, click tracks, loop-hard-bars, transposed parts. (Performance scoring against target MIDI: v1.5.)

### FR-6 Project & Knowledge Management
- FR-6.1 Library of songs, stems, transcriptions, patterns, and lessons progress; tags + search.
- FR-6.2 Experiment log: every generation records path (LLM vs symbolic model), model, prompt/brief, parameters, output, user verdict, edit distance between generated and finally-accepted version (a great research metric).
- FR-6.3 Snippet library: named reusable progressions, grooves, voicings.

---

## 4. Non-Functional Requirements

- **NFR-1 Latency:** code-change → audible ≤ 1 cycle; UI ≤ 100 ms; agent patches glitch-free.
- **NFR-2 Local-first:** core loop offline (compose, play, separate, transcribe with default models); cloud APIs opt-in per job.
- **NFR-3 Privacy:** recordings never leave the machine unless a cloud plugin is explicitly enabled.
- **NFR-4 Extensibility:** engines, separators, transcribers, generators all behind stable adapter interfaces; agent tools exposed via MCP.
- **NFR-5 Durability:** all artifacts are plain files (code, MIDI, MusicXML, WAV, JSON score model) in a user-visible git repo.
- **NFR-6 Legality:** transcription/separation of copyrighted recordings for personal study only; no distribution features.

---

## 5. Architecture

```
┌──────────────────────────── UI (local web app) ────────────────────────────┐
│ Code editor │ Piano roll │ Notation │ Brief builder │ Diff review │ Chat   │
└──────┬───────────┬────────────┬───────────┬──────────────┬─────────┬──────┘
       └───────────┴─────┬──────┴───────────┴──────────────┴─────────┘
                   Score Model (single source of truth: layers, sections,
                   events, chords, provenance, locks) — JSON + git history
                         │
        ┌────────────────┼─────────────────────┐
   Engine adapters   ML service (Python)   Agent runtime (LLM + MCP tools)
   ├─ Strudel (JS)   ├─ Demucs             ├─ generation briefs → code/MIDI
   ├─ Glicol (WASM)  ├─ Basic Pitch/MT3    ├─ deterministic transforms
   └─ (OSC out)      ├─ beat/key/chords    ├─ theory tutor + critique
                     └─ symbolic gen models└─ validators & auto-repair
```

Frontend: Tauri (or Electron) wrapping the web UI, or pure browser + Python sidecar. Prior art to reuse: strudel-mcp-server, strudel-llm-docs, StrudelLM, glicol WASM packages, Verovio/OSMD, librosa/madmom, Basic Pitch.

---

## 6. Build vs. Reuse

| Capability | Reuse | Build |
|---|---|---|
| Pattern engines | Strudel (AGPL), Glicol (MIT) | engine adapter interface, score↔code compilers |
| Separation | Demucs/UVR | job runner + UI |
| Transcription | Basic Pitch; later MT3/Klangio adapters | stem pipeline, confidence UI, correction flow |
| Analysis | librosa/madmom/essentia, chord models | section view |
| Notation | Verovio / OSMD | edit-sync with score model |
| Agent | MCP SDKs; strudel-mcp-server reference | brief compiler, diff protocol, provenance, validators, transforms |
| Symbolic generation | Magenta-class / MIDI-LM checkpoints | generator interface + A/B harness |
| Education content | public-domain theory references | lesson engine, tricks library, critique rubric |

---

## 7. Milestones

- **M0 — Spike (1–2 wks):** Strudel embedded + LLM patching a running pattern via MCP with diff review. Validates the core magic.
- **M1 — Composer core (4 wks):** score model + git history; Strudel adapter; layered projects; MIDI/OSC out; export; snippet library. Glicol adapter stub proving the abstraction.
- **M2 — Ears (4 wks):** import → Demucs → single-track Basic Pitch transcription → piano roll + notation → MIDI-to-pattern; chord/key/tempo analysis; correction UI.
- **M3 — Co-arranger + control (5 wks):** brief builder, variant generation, diff acceptance, provenance, locks, refinement operators, parameter re-touch; **both generation paths (LLM codegen + symbolic model) with A/B harness**.
- **M4 — Teacher (4 wks):** contextual theory explanations, curriculum mode v1, arrangement tricks library, composition critique mode.
- **M5 — Depth (ongoing):** Glicol full parity, multi-instrument transcription (Phase B), performance scoring, notation editing polish.
- **v2 candidates:** real-time audio-in analysis (live jam listening), DAW project export, more engines.

## 8. Deferred / Open

1. Real-time audio-in analysis: explicitly deferred to v2 (architecture keeps an input-stream slot open in the ML service).
2. Strudel AGPL: fine for personal use; revisit if ever distributed. Glicol (MIT) is the clean-license path.
3. Transcription research direction: after Phase A ships, decide whether Phase B uses off-the-shelf MT3-class models or becomes an original research effort (edit-distance data from FR-6.2 would make a nice evaluation set).
