# PatternForge — Claude Code Implementation Guide

A phased task plan with ready-to-paste prompts for implementing the Personal AI Music Studio (spec v0.2) using Claude Code. Each task is sized to be one Claude Code session (or one `/plan` → implement cycle). Run tasks in order within a phase; phases M1/M2 can partially overlap.

---

## 0. Repo bootstrap & working agreements

### 0.1 Recommended stack (decide once, put in CLAUDE.md)

- **Monorepo:** pnpm workspaces
  - `apps/studio` — frontend (React + TypeScript + Vite), later wrapped in Tauri
  - `packages/score-model` — TS library: the canonical musical data model
  - `packages/engine-strudel`, `packages/engine-glicol` — engine adapters
  - `packages/agent-tools` — MCP server exposing studio tools
  - `services/ml` — Python (FastAPI + uv): Demucs, Basic Pitch, analysis
  - `content/` — lessons, arrangement tricks (markdown + JSON)
- **State:** Zustand (UI) over an event-sourced score store; git (via isomorphic-git or shelling out) for history.
- **Audio:** Strudel packages from npm (`@strudel/core`, `@strudel/webaudio`, etc.); `glicol` WASM package.
- **Notation:** OpenSheetMusicDisplay (renders MusicXML). Piano roll: custom canvas component.
- **Testing:** Vitest (TS), pytest (Python). Every package gets round-trip property tests where applicable.

### 0.2 CLAUDE.md seed (paste into repo root)

```markdown
# PatternForge — project instructions for Claude Code

## What this is
A local-first personal music studio: live-coding composition (Strudel/Glicol),
audio→stems→MIDI transcription, and an AI co-arranger/teacher. Spec: docs/spec.md.

## Golden rules
1. The Score Model (packages/score-model) is the single source of truth.
   Engines, piano roll, notation, and MIDI are all projections of it.
   Never store musical truth in engine code strings.
2. All AI-generated musical content must carry provenance metadata and
   arrive as a Diff that the user reviews. Never mutate the score silently.
3. Engine adapters implement EngineAdapter (packages/score-model/src/engine.ts).
   No engine-specific types may leak into the core.
4. Generated pattern code must pass the engine's parser before being applied.
5. Plain-file durability: projects serialize to JSON + .mid + pattern files
   in the user's project folder; every accepted change = one git commit.

## Commands
- pnpm dev            # studio app
- pnpm test           # all TS tests
- cd services/ml && uv run pytest
- pnpm typecheck

## Style
- TypeScript strict; no `any` in packages/*.
- Python: ruff + mypy; FastAPI endpoints typed with pydantic models.
- Prefer small pure functions on the score model; UI is thin.
```

### 0.3 Bootstrap prompt

> Create a pnpm monorepo named `patternforge` with the workspace layout described in CLAUDE.md (apps/studio React+TS+Vite, packages/score-model, packages/engine-strudel, packages/engine-glicol, packages/agent-tools, services/ml with FastAPI+uv). Add Vitest and a passing placeholder test in each TS package, pytest with one passing test in services/ml, a root `pnpm test` script that runs everything, GitHub Actions CI running typecheck+tests, and copy docs/spec.md and CLAUDE.md into place. Do not implement any features yet. Verify everything runs.

---

## Phase M0 — Spike: LLM patches a running Strudel loop (validate the magic)

### Task M0.1 — Embed Strudel REPL
> In apps/studio, embed the Strudel engine using the official npm packages (@strudel/core, @strudel/mini, @strudel/webaudio, @strudel/transpiler). Build a minimal page: a CodeMirror editor, Play/Stop buttons, and live re-evaluation on Ctrl+Enter that swaps the pattern at the next cycle boundary without stopping audio. Preload the default sample map. Acceptance: I can type `s("bd sd hh*2 sd")` , hear it, edit it while playing, and hear the change seamlessly.

### Task M0.2 — Minimal MCP tool server
> In packages/agent-tools, implement an MCP server (stdio) with three tools: `get_pattern()` returns current editor code; `propose_patch(newCode, rationale)` stores a pending proposal; `transport(action: "play"|"stop")`. The studio app connects via WebSocket to a small bridge so tool calls affect the running page. Show pending proposals in the UI as a side-by-side diff with Accept/Reject buttons; Accept applies with live re-evaluation. Acceptance: driving the tools from the MCP inspector modifies music live, and no proposal is ever applied without my click.

### Task M0.3 — Wire an LLM
> Add a chat panel in apps/studio that talks to Claude (Anthropic SDK, key from env) with the MCP tools from M0.2 registered. System prompt: docs/prompts/arranger-system.md (create it: an expert Strudel live-coder that always uses propose_patch, never breaks a running loop, keeps changes minimal and explains them in one sentence). Acceptance: I say "add a hi-hat pattern with some swing" → diff appears → accept → I hear it.

**Gate:** if M0 feels compelling, continue. Everything after this replaces the "code string" heart with a proper score model.

---

## Phase M1 — Composer core

### Task M1.1 — Score Model
> Implement packages/score-model per docs/spec.md FR-1.1 and FR-4.8/4.9/4.11. Types: Project, Layer (instrument, role, engineId), Section (name, barRange), NoteEvent (pitch, start, duration in rational beats, velocity, articulation), ChordTrack (per-beat chord symbols), TempoMap, MeterMap, Provenance ({source: human|ai, model?, promptId?, edited?}) on every event/region, Lock (note|bar|layer|section scope). Event-sourced store: all mutations are commands producing immutable snapshots; undo tree with branching; serialize/deserialize to JSON. Property tests: command→undo→redo round-trips; serialization round-trips.

### Task M1.2 — EngineAdapter interface + Strudel compiler
> Define EngineAdapter in score-model: `compile(project, layerIds): string`, `parse(code): PartialScore | ParseError` (best-effort), `evaluate(code)`, `stop()`, `capabilities`. Implement engine-strudel: compile NoteEvents/chords to Strudel mini-notation with correct rational durations, rests, octaves, scale usage where a layer declares one, per-layer `stack()` composition, and `.velocity`/`gain` mapping. Include a mini-notation parser for round-trip on quantized material. Property test: score→compile→parse→score identity for quantized 16th-grid content across random projects.

### Task M1.3 — Layered project UI
> Rebuild the studio around the score model: a track list (mute/solo/lock per layer), per-layer code panes (compiled from the model, editable — edits parse back into the model or mark the layer "code-authoritative" with a warning), transport, and section markers on a timeline. Git persistence: each accepted change commits to the project folder repo with a structured message. Acceptance: 3-layer project (drums/bass/chords), edit any layer live, git log shows my history, reload restores exactly.

### Task M1.4 — MIDI/OSC I/O + export
> Add WebMIDI output (route layers to MIDI channels/devices) and OSC output via a small node bridge; MIDI input recording into a selected layer (unquantized, with a quantize command). Export: per-layer .mid (use midi-file or tonejs/midi), project-wide MusicXML (via a score-model→MusicXML serializer, validated by opening in MuseScore), and offline WAV render of the built-in synth. Tests for MIDI round-trip.

### Task M1.5 — Glicol adapter stub
> Implement engine-glicol using the glicol WASM npm package: compile a percussion/synth layer of the score model to a Glicol graph, evaluate/stop, and declare capabilities (no parse support initially — mark parse as unsupported in capabilities). One demo project where drums run on Glicol and chords on Strudel simultaneously. This proves FR-1.1's engine abstraction; full parity is M5.

---

## Phase M2 — Ears (separation + single-track transcription)

### Task M2.1 — ML service skeleton + Demucs
> In services/ml, FastAPI with a job queue (in-process, SQLite-backed state): POST /separate accepts an audio file, runs Demucs htdemucs locally (torch; auto-detect CUDA/MPS/CPU), streams progress via SSE, returns stem file paths. Endpoint tests with a tiny fixture clip. Add a studio UI: import audio → progress → stem list with per-stem playback.

### Task M2.2 — Single-track transcription (Phase A)
> Add POST /transcribe: input one audio file (a stem or solo recording) + instrument hint; run Spotify Basic Pitch locally; return MIDI plus per-note confidence. Design the endpoint around a Transcriber adapter interface (name, capabilities: monophonic/polyphonic/multi-instrument) so MT3-class or cloud transcribers can be added later without API changes (spec FR-2.4). Studio flow: pick stem → transcribe → result lands in a new layer as unquantized events with confidence-colored notes.

### Task M2.3 — Piano roll with correction UX
> Build a canvas piano-roll component over the score model: drag to move/resize notes, velocity lane, box-select, quantize-selection with strength slider, low-confidence notes visually flagged, A/B toggle "hear original audio vs. hear transcription" synced to the beat grid. Every edit updates provenance to ai-then-edited. Acceptance: I can clean a Basic Pitch transcription of a 30s piano recording to satisfaction in under 5 minutes.

### Task M2.4 — Analysis endpoints
> Add /analyze: tempo + beat grid and downbeats (madmom or librosa), key estimation, per-beat chord recognition (start with a template-based chroma method; adapter interface for model-based recognizers), and section segmentation (novelty-based). Results attach to the project (ChordTrack, TempoMap, section markers). UI: chord lattice above the timeline; "extract progression as snippet" button.

### Task M2.5 — Notation view
> Integrate OpenSheetMusicDisplay rendering the score-model→MusicXML serializer output, per-layer or full score, with a concert/written pitch toggle implementing B♭ trumpet transposition (spec FR-2.8). Clicking a note in notation selects it in the piano roll. (Editing in notation itself is M5 polish; selection-sync only for now.)

---

## Phase M3 — Co-arranger with full control (the differentiator)

### Task M3.1 — Generation brief system
> Implement the structured brief (spec FR-4.1–4.3): a BriefBuilder UI with key/mode, tempo, style tags, per-section energy curve, density, syncopation, harmonic complexity level, instrumentation, target scope (layers × bars), frozen regions honoring Locks, and variant count N. The brief compiles to (a) a canonical JSON object stored with the generation, and (b) a prompt segment. Free-text notes append to it.

### Task M3.2 — LLM generation path
> Extend agent-tools: `generate(brief) -> Variant[]` where the LLM produces score-model JSON fragments (not raw pattern code) for the target scope, N variants. Pipeline: LLM output → schema validation → constraint checker (instrument ranges for piano/Bb-trumpet/C-flute from a ranges table, key membership, frozen-region untouched) → auto-repair loop (send violations back, max 2 retries) → compile to engine code → engine parse check. Variants appear in a picker; keyboard 1..N auditions each in-loop; accept applies as a Diff (M0.2 machinery, now per-layer/per-bar partial acceptance per spec FR-4.7).

### Task M3.3 — Symbolic-model generation path + A/B harness
> Add a second Generator adapter in services/ml wrapping an open symbolic music model (evaluate candidates: Magenta's MusicVAE/PerformanceRNN successors, or a modern MIDI-LM checkpoint that runs locally; pick the best available and document why). Same brief in, score fragments out, same validator pipeline. Build the A/B harness: one brief → both generators → blind-labeled variants → my rating (1–5 + free comment) → logged to the experiment DB with edit-distance-to-accepted computed later (spec FR-6.2). Include a CLI report: win-rate per task type.

### Task M3.4 — Refinement operators
> Implement spec FR-4.5: a refinement command bar. Deterministic transforms first, as pure functions on the score model with tests: transpose, octave shift, invert voicing, voicing spread, swing %, humanize (timing/velocity jitter with seed), quantize strength, density thin/thicken, accent shift, rhythmic displacement. Then LLM-backed semantic refinements ("darker", "more space") that must declare which region they touched. Every applied refinement is named in the git commit and the provenance log. Parameter transforms get live sliders (FR-4.10) that re-run without regeneration.

### Task M3.5 — Provenance & review UI
> Implement the provenance filter view (spec FR-4.8): color-code notes by source (human / AI-unreviewed / AI-accepted / AI-edited), a review queue listing all unreviewed AI regions, and bulk accept/reject. Undo tree visualization (simple DAG list) with checkout-to-branch. Acceptance: after a messy session I can answer "what did the AI write that I never listened to?" in one click.

---

## Phase M4 — Teacher, coach, critic

### Task M4.1 — Contextual theory tutor
> Add a tutor mode to the agent: tools `analyze_harmony(scope)` (Roman numerals via the chord track + key), `render_example(scoreFragment)` (plays through the engine), and a system prompt (docs/prompts/tutor-system.md) requiring: explanations grounded in the user's actual bars, depth selectable (beginner/intermediate/advanced), every claim about the user's music verified against analyze_harmony output, and every alternative offered as a playable variant through the standard diff flow. Acceptance: S4 scenario from the spec works end-to-end.

### Task M4.2 — Curriculum engine
> Build content/curriculum: lesson files (markdown + a JSON exercise spec: prompt, starting score fragment, success predicate expressed as checks on the score model — e.g., "resolve the leading tone", "no parallel fifths between bass and soprano"). A lesson runner UI: explanation pane, exercise loaded into a scratch project, Check button runs predicates and the agent gives feedback on failures. Author the first 6 lessons: intervals, triads, seventh chords, functional harmony (ii–V–I), voice leading basics, simple reharmonization. Predicates implemented as tested pure functions (music-theory checks library in score-model).

### Task M4.3 — Arrangement tricks library
> content/tricks: ~20 entries (call-and-response, pedal point, countermelody, drop-2 voicings, register separation, tension curve, fills at boundaries, ostinato, question-answer phrasing, thinning for verses...). Each: markdown explanation + an `apply` recipe (deterministic transform where possible, else a templated generation brief). UI: searchable panel; "demonstrate on my selection" runs the recipe as a normal reviewable diff.

### Task M4.4 — Composition critique mode
> Implement spec FR-5.4/5.5: `critique(project, dimensions[])` agent task producing a structured report (JSON schema: findings[{dimension, barRange, severity: observation|suggestion|issue, text, optional suggestedEdit as score fragment}]) rendered as a review panel; clicking a finding highlights the bars and offers audition/accept of the suggested edit. System prompt requires specificity (must cite bars), honesty calibration (no empty praise; lead with the piece's strongest element, then issues ordered by impact), and respect for locked regions. Log critiques to the experiment DB.

---

## Phase M5 — Depth (backlog, pick by appetite)

- Glicol full parity: parse support, effects mapping, per-layer engine choice UI.
- Multi-instrument transcription (Phase B): integrate an MT3-class multi-track transcriber behind the Transcriber adapter; all-stems one-click job; evaluate against Phase A + manual-correction baseline using the edit-distance data.
- Notation editing (edit in OSMD view → score model).
- Performance scoring: record MIDI/audio of the user playing a part, align to target, pitch/timing report.
- Tauri packaging, single-binary ML service, model download manager.
- v2: real-time audio-in analysis (live jam listening) — keep the ML service's streaming input slot reserved.

---

## Working tips for the Claude Code sessions

1. **One task per session**; start each with: "Read CLAUDE.md and docs/spec.md §<relevant>. We're doing task <id> from docs/implementation-guide.md. Plan first, then implement."
2. **Demand the acceptance check**: every task above has one — make Claude Code demonstrate it (run the test, or give you exact manual steps) before you commit.
3. **Keep audio manual-verified**: automated tests can't hear; maintain a `docs/manual-checks.md` checklist Claude Code appends to whenever a change affects sound.
4. **Guard the invariants**: if a diff stores musical data in code strings instead of the score model, or applies AI output without the diff flow, reject it and point at CLAUDE.md golden rules 1–2.
5. **Licenses**: Strudel is AGPL — fine locally; keep engine adapters isolated so a future distribution build can ship Glicol-only.
