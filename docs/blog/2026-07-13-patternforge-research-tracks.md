# PatternForge Research Tracks: A Lab Notebook From First Principles

Date: 2026-07-13

> **TL;DR.** PatternForge now has ten research tracks serving paper, platform, and other goals. The uncomfortable headline is that the strongest verified evidence is still infrastructure and synthetic-data separation: Demucs improves held-out BabySlakh stems overall, but guitar and other regress, the five-shift setting buys only a small quality gain for more runtime, AudioSep has not run checkpoint inference, and there is no real-world or user-study evidence yet. Public numbers below are rounded to four decimals for readability; exact artifact values are retained in the evidence ledger.

## Minimal Shared Context

PatternForge is a local-first music workbench for turning audio into editable musical structure: playable stems, notes, piano-roll edits, and notation. The current product is intentionally conservative: [Basic Pitch](https://github.com/spotify/basic-pitch) is treated as composite pitch transcription for piano or solo-instrument material, while mixed-instrument recognition is still a research problem. The companion PromptStem workspace is a debug-first research area for source separation, which means splitting a recording into instrument-like audio streams before any transcription model tries to name notes.

The verified baseline so far is narrow. On held-out BabySlakh tracks, Demucs `htdemucs_6s` produced an overall SI-SDR improvement mean of `4.6695` dB across `15` class-track rows, but BabySlakh is synthetic rendered MIDI and does not prove real-music quality. With five shifts, the same evaluator reports `4.8736` dB, a gain of about `0.2041` dB over the one-shift run; that is useful for checking quality/runtime tradeoffs, not a reason to default to slower inference.

The user's original four tracks were: current separation/transcription baseline experiments; agent-assisted transcription/editing whose final goal is composition; iterative prompt-steered transcription and stem separation; and exploring RL. They expand into ten tracks this way:

1. Original track 1 -> tracks 1, 2, and 9: verified baselines, reproducibility backbone, and synthetic-to-real checks.
2. Original track 2 -> tracks 3, 5, 6, 7, and 10: editable correction, symbolic composition, agent autonomy, uncertainty-aware review, and controlled human evaluation.
3. Original track 3 -> track 4, with dependencies on tracks 1, 2, and 3.
4. Original track 4 -> track 8, with logs and safety constraints supplied by tracks 3, 5, 6, and 7.

Primary anchors for the baseline family are [Demucs](https://github.com/facebookresearch/demucs), [Basic Pitch](https://github.com/spotify/basic-pitch), and [MT3](https://research.google/pubs/mt3-multi-task-multitrack-music-transcription/). Prompt steering is anchored by [AudioSep](https://github.com/Audio-AGI/AudioSep) and earlier [interactive source-separation refinement](https://proceedings.mlr.press/v28/bryan13.html). Agent and human-evaluation framing is anchored by [MMM-C](https://arxiv.org/abs/2504.14071). RL and preference-alignment framing is anchored by [MusicRL](https://arxiv.org/abs/2402.04229).

---

## 1. Verified Separation and Transcription Baselines

**What it is.** This track establishes the first honest baselines for splitting audio into stems and converting audio into notes. A source separator such as Demucs estimates instrument-like audio files; a transcription model such as Basic Pitch or an MT3-class automatic music transcription model estimates note events from audio.

**Why it exists.** PatternForge cannot claim mixed-instrument transcription until separation and transcription are separately measured. The current negative result matters: the held-out synthetic BabySlakh test improves overall, but the guitar class regresses by `-2.9352` dB mean SI-SDR improvement and the other class regresses by `-0.4444` dB mean SI-SDR improvement.

**Status.** In flight. The platform mechanism for separation/transcription orchestration exists, while the research evaluation is still in flight. The verified one-shift Demucs evaluation reports `15` scored class-track rows, overall estimate SI-SDR mean `-2.4913` dB, mixture baseline mean `-7.1609` dB, and improvement mean `4.6695` dB. Class means are drums `15.8478` dB, bass `7.2165` dB, piano `3.6630` dB, guitar `-2.9352` dB, and other `-0.4444` dB. Planned time estimate: one focused day to add a matched Basic Pitch-after-stems transcription baseline once the separation artifact set is frozen.

**Feeds.** Paper and platform — the baseline table for a separation-plus-transcription paper, and the product rule that mixed arrangements stay labeled as experimental until the baseline is good enough.

## 2. Dataset, Benchmark, and Reproducibility Backbone

**What it is.** This track makes the research repeatable: fixed datasets, fixed splits, result files, and scoring scripts. A leakage-safe split means no song appears in more than one train/validation/test partition.

**Why it exists.** Without a reproducible backbone, a later model or interface improvement could be accidental. The BabySlakh audit also exposed missing WAV metadata, so the benchmark must record what was skipped instead of silently scoring a different target set.

**Status.** In flight. The research backbone is in flight and already has artifact-backed audit outputs. The audit artifact records an archive size of `882818115` bytes, MD5 `311096dc2bde7d61c97e930edbfc7f78`, `20` tracks, `209` stems, `213` MIDI files, and a deterministic split of `14` train, `3` validation, and `3` test tracks. It also records metadata/file mismatches for `12` tracks, including missing WAV stems. Planned time estimate: two days to turn the current scripts into a documented benchmark command that recreates the audit and evaluator outputs from a clean checkout.

**Feeds.** Paper, platform, and other - benchmark — every model claim, every public artifact, and every CI-grade regression test depends on this track.

## 3. Editable Transcription and Human Correction

**What it is.** This track studies the part of transcription that users actually touch: correcting wrong notes, timing, instruments, and notation. The core object is an editable score, not just a model output.

**Why it exists.** A transcription can be musically useful even if it is not perfect, but only if people can correct it quickly and trust what changed. PatternForge already separates audio-only stem work from symbolic transcription in the product, but there is no controlled evidence yet that the editing workflow reduces correction time or error rate.

**Status.** Planned. The platform mechanism for editable note correction has shipped in product form, but research evaluation is planned: no controlled correction study, timing table, or final-score accuracy comparison has been found in artifacts. Planned time estimate: three to five days to instrument edit logs and build a small within-subject pilot protocol after the benchmark fixtures are stable.

**Feeds.** Paper and platform — the human-in-the-loop correction paper, the review UI, and the rule that product claims should be based on correction outcomes rather than model confidence alone.

## 4. Iterative Prompt-Steered Separation and Transcription

**What it is.** This track asks whether a musician can refine separation or transcription over multiple turns with instructions such as "make the guitar less percussive" or "recover the left-hand piano." Prompt-steered means the user supplies language; iterative means the system keeps history and produces a new version instead of overwriting the old one.

**Why it exists.** Text-conditioned audio separation already exists, so a one-shot "separate what I describe" demo is not enough. The research opportunity is versioned correction: prompts, audio previews, downstream transcription, and edit-effort metrics tied together.

**Status.** Launching. The platform has stem versioning and review concepts, but prompt-steered research evaluation is launching. AudioSep is vendored at commit `944583f18b84589dc965de3ad77525c945334252`, but checkpoint inference is not run; cheap imports fail on missing `lightning` and `cog`, and the result file marks checkpoint inference as `not_run_no_local_checkpoint_and_no_cheap_official_checkpoint_path_confirmed`. Planned time estimate: two days for dependency isolation and one more day for a first bounded checkpoint inference, after explicit bandwidth and runtime budget approval.

**Feeds.** Paper and platform — the prompt-conditioned correction paper and the Stem Lab versioning model.

## 5. Symbolic Composition Engine

**What it is.** This track treats music as editable symbolic data: notes, durations, measures, instruments, and transformations. A symbolic engine can generate or modify score-like material without directly manipulating waveform samples.

**Why it exists.** PatternForge needs symbolic operations for repair, arrangement, and export, even when the original source is audio. It also gives agent and RL experiments a safer action space than raw audio generation because edits can be inspected, reversed, and constrained.

**Status.** Planned. The platform has score-model and export mechanisms, but research evaluation of symbolic composition quality and edit usefulness is planned. Planned time estimate: one week to define a small action grammar, add deterministic fixtures, and score outputs with structural checks before using any learned policy.

**Feeds.** Platform, paper, and other — the composition workspace, agent tools, RL action space, and future demos.

## 6. Music Agent and Autonomy Ladder From Assisted to Autonomous YOLO Mode

**What it is.** This track evaluates a music agent that can use PatternForge tools at different autonomy levels. Assisted mode proposes edits for the user to accept; autonomous YOLO mode runs a complete creative workflow with minimal interruption.

**Why it exists.** The question is not whether an agent can produce something from a prompt, because prior systems already pursue that. The question is how autonomy changes quality, failure rate, reversibility, review burden, and user trust when the same tools are held constant.

**Status.** Planned. Product workflows give candidate tools, but the research evaluation is planned: no artifact-backed autonomy benchmark, failure telemetry, or user preference table exists yet. Planned time estimate: one week to define autonomy levels, tool permissions, provenance logs, and a small task suite; another week for a pilot once tracks 3 and 5 are instrumented.

**Feeds.** Paper, platform, and other — the agent-assistance study, safe product automation, and demo workflows.

## 7. Uncertainty-Aware Review and Active Learning

**What it is.** This track uses uncertainty to decide what a human should review first. Active learning means the system asks for labels or corrections where they are expected to improve the model or the final score most.

**Why it exists.** A long transcription can fail in small but important places. Review queues, confidence displays, and disagreement between models can help users focus, but they can also create over-trust if the confidence is not calibrated.

**Status.** Planned. The product exposes confidence-like note metadata in places, but the research evaluation is planned: no calibration artifact, reliability diagram, or active-learning run exists yet. Planned time estimate: three days to log confidence/error pairs on benchmark fixtures, then one week for the first review-queue comparison.

**Feeds.** Paper and platform — uncertainty sections of the human-correction paper and the review UI.

## 8. RL for Sequential Creative Decisions

**What it is.** Reinforcement learning, or RL, studies decisions made over time where each action changes the next state. Here the state should be a compact project snapshot: current notes, stems, user constraints, uncertainty summaries, edit history, available compute budget, and whether irreversible operations are locked.

**Why it exists.** Creative work is sequential. The system may need to choose whether to separate first, transcribe first, ask the user, quantize timing, rerun a model, or propose a symbolic edit.

**Status.** Planned. This should not begin as end-to-end waveform RL. The first experiment should be a contextual bandit that chooses among safe next actions from a fixed context; then offline RL can learn from logged correction sessions; then preference optimization can rank alternatives from human choices; hierarchical RL can be considered only after lower-level tools are reliable. Actions should include ask-user, do-nothing, separate, transcribe selected stem, quantize, relabel, propose symbolic edit, and revert. Rewards should combine accepted edits, lower correction effort, lower final error, user preference, latency cost, and violation penalties. Safety constraints are mandatory: locked source artifacts, reversible edits, bounded latency, explicit ask-the-user actions for ambiguous or destructive steps, and no autonomous overwrite of user-approved work. Planned time estimate: two days to define the logged schema and offline simulator, then one week for a contextual-bandit prototype after tracks 3, 5, and 7 produce logs.

**Feeds.** Paper, platform, and other — safe automation policy, autonomy ladder, and future agent benchmarks.

## 9. Synthetic-to-Real Generalization

**What it is.** This track measures whether results from synthetic rendered datasets transfer to real recordings. Synthetic-to-real generalization is the gap between performance on generated or MIDI-rendered audio and performance on human-recorded, mixed, noisy, or mastered music.

**Why it exists.** BabySlakh is useful for debugging because it has aligned stems and metadata, but it is a synthetic limitation, not a real-world proof. The negative result is explicit: current Demucs numbers validate plumbing and a rough sanity check only.

**Status.** Planned. No real-world separation or transcription evidence exists in result artifacts. Planned time estimate: two to three days to curate a license-clean real-audio pilot set and write an evaluation manifest, then one week to run matched separation/transcription metrics and compare against BabySlakh.

**Feeds.** Paper and other - benchmark — the external-validity section and the decision about which claims can be made publicly.

## 10. Controlled Human Evaluation and Publication

**What it is.** This track turns the engineering and model work into publishable evidence. Controlled human evaluation means participants perform predefined tasks under comparable conditions, with logged outcomes and an analysis plan written before interpreting results.

**Why it exists.** PatternForge's likely novelty is not a single model wrapper. It is the system question: whether editable, uncertainty-aware, stem-aware workflows help people reach better musical artifacts with less wasted effort.

**Status.** Planned. No user-study evidence, participant logs, correction-time table, or publication-ready analysis exists yet. Planned time estimate: one week for preregistered protocol and materials after tracks 2, 3, and 7 are stable; two weeks for a small pilot and analysis.

**Feeds.** Paper and platform — the main HCI/music-technology submission and the product claims allowed in release notes.

---

## The Dependency Map

1. **Baseline integrity -> paper and platform:** track 1 supplies separation/transcription baselines; track 2 supplies the reproducible benchmark under other - benchmark; track 9 decides whether synthetic results can generalize. Nothing about mixed-instrument recognition should be claimed publicly until this chain has real-audio evidence.

2. **Human correction -> paper and platform:** track 3 instruments correction, track 7 prioritizes review, and track 10 turns both into controlled evidence. This chain is the main route to a human-in-the-loop publication.

3. **Prompt refinement -> paper and product research:** track 4 depends on track 1 for separators and track 2 for repeatable scoring, then feeds track 3 by asking whether better stems reduce correction effort.

4. **Creative autonomy -> platform and future papers:** track 5 creates a reversible symbolic action space, track 6 defines assisted-to-autonomous operation, and track 8 learns safe sequential choices from logs rather than starting with waveform-level RL.

5. **Publication gate:** track 10 consumes tracks 1 through 9 and decides which claims are evidence-backed. The through-line is simple: PatternForge should make music AI outputs inspectable, correctable, and honestly evaluated before it makes stronger autonomy claims.
