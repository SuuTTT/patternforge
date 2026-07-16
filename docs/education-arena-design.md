# PatternForge Arena and ComposeQuest

Status: design proposal, not implemented

Date: 2026-07-16

Product priority: thin Audiotool competition slice after the Backblaze vertical slice; full platform after the reward deadlines

Tracking:

- Product MVP: https://github.com/SuuTTT/patternforge/issues/8
- Agent/learning research: https://github.com/SuuTTT/patternforge/issues/9

## Executive Decision

Yes, PatternForge can support an algorithm-competition-style platform for music, but the judged object should initially be a **score and action trace**, not arbitrary source code.

The platform has two connected surfaces:

- **ComposeQuest** is a Turing Complete-style campaign. The learner begins with an empty score and unlocks musical primitives by solving progressively harder composition puzzles.
- **PatternForge Arena** is an AcWing/Codeforces-style challenge system. It organizes courses, practice sets, timed contests, submissions, verdicts, standings, editorials, and discussions.

Humans and agents use the same canonical score state, action schemas, constraints, and judge. Humans act through the piano roll and notation UI. LLM agents call typed tools. RL policies call the environment API directly. This makes the product simultaneously an education system, a game, and a reproducible agent benchmark.

## What We Borrow From the References

### AcWing and Codeforces pattern

The useful product pattern is the separation of:

- persistent courses and practice activities;
- scheduled contests with frozen rules;
- problem pages, submissions, verdicts, rankings, editorials, and discussion;
- deterministic evaluation and transparent penalty rules.

AcWing's public activity page shows long-running course/practice tracks, while its competition pages expose participant counts, timing, ACM-style scoring, penalties, standings, and discussion. PatternForge should borrow this organizational grammar, not clone visual design or copyrighted content.

### Turing Complete pattern

Turing Complete builds a curriculum by letting players discover concepts through constrained puzzles, then composes unlocked primitives into larger systems. Its public materials describe progression from logic gates to components, architecture, and assembly. Its FAQ also explains why optimization scoring is hidden early: novice players can become stuck trying to match expert scores before understanding the concept.

The musical translation is:

- unlock note and rhythm operations before chords;
- unlock chords before voice leading and arrangement;
- let earlier solutions become reusable musical components;
- show correctness and musical feedback first;
- reveal optimization metrics after concept mastery;
- culminate in an open sandbox and from-scratch composition capstone.

## Product Thesis

Conventional music-learning apps often ask users to recognize a correct answer. PatternForge should ask users to **construct a valid musical object**. The result is inspectable, playable, editable, and exportable.

A good level has four properties:

1. It teaches one named idea.
2. It permits more than one valid musical solution when the concept allows it.
3. It explains failure using local, actionable evidence.
4. It can be replayed and judged identically for a human or an agent.

## Problem Families

### Exact transformation

There is a known target transformation and deterministic equivalence rule.

Examples:

- transpose a melody by a major second;
- repair three timing corruptions;
- reduce parallel octaves without changing soprano notes;
- convert concert pitch to written B-flat trumpet pitch.

Verdict: `Accepted` or `Wrong Answer`, with bounded diagnostics.

### Constraint satisfaction

Many solutions are valid if all hard predicates pass.

Examples:

- write a four-bar melody using only stepwise motion and one climax;
- complete a ii-V-I using chord tones on strong beats;
- add a bass line within an instrument range while preserving locked melody bars.

Verdict: `Accepted` when all hidden and public predicates pass. Secondary metrics rank accepted solutions only after the concept is unlocked.

### Optimization

All hard constraints must pass, then a metric vector ranks solutions.

Examples:

- minimize voice-leading motion;
- minimize edit actions while repairing a transcription;
- preserve a motif while maximizing rhythmic diversity;
- arrange four layers while minimizing register collisions.

Verdict: `Accepted`, followed by frozen optimization scores.

### Creative challenge

The task intentionally permits broad aesthetic variation.

Examples:

- compose a contrasting B section;
- arrange a melody for piano, trumpet, and flute;
- remix two public-domain motives into a coherent miniature.

Verdict: hard constraints and provenance can be deterministic. Aesthetic ranking is experimental and must report objective, model-based, and blinded-human components separately. An LLM critic alone cannot determine the official winner.

## Level Contract

Every published level is immutable by version. A new rule or hidden test creates a new version.

```json
{
  "schema_version": "patternforge.level.v1",
  "level_id": "harmony-04-cadence",
  "version": 1,
  "title": "Bring the Phrase Home",
  "objective": "Complete an authentic cadence in C major.",
  "initial_project": "fixtures/harmony-04.score.json",
  "allowed_actions": ["set_chord", "add_note", "move_note", "audition", "submit"],
  "public_constraints": [
    "do_not_edit_locked_melody",
    "final_chords_form_dominant_to_tonic",
    "all_notes_within_piano_range"
  ],
  "hidden_seed_set": "harmony-04-hidden-v1",
  "action_budget": 30,
  "hint_policy": "three_progressive_hints",
  "ranking_rule": "hard_gates_then_voice_leading_then_actions",
  "unlocks": ["first-inversion-chords", "optimization-view"],
  "rights": {
    "composition": "project-original",
    "recording": "project-generated"
  }
}
```

## Judge Contract

The judge consumes:

- immutable level version;
- initial score hash;
- public and hidden seed identifiers;
- final score or complete typed action trace;
- player class and declared runtime metadata.

The judge returns:

```json
{
  "verdict": "ACCEPTED",
  "hard_gates": {"passed": 8, "total": 8},
  "scores": {
    "task_correctness": 1.0,
    "musical_structure": 0.82,
    "constraint_adherence": 1.0,
    "action_efficiency": 0.74
  },
  "actions": 17,
  "invalid_actions": 0,
  "replay_hash": "sha256:...",
  "feedback": ["Cadence is valid.", "The alto can move by a smaller interval."]
}
```

### Ranking policy

Use lexicographic ranking where possible:

1. pass every hard validity and rights gate;
2. maximize task-specific correctness;
3. maximize frozen structural metrics;
4. minimize actions, time, and compute cost.

Do not collapse the whole result into a mysterious aesthetic scalar. The full score vector remains visible and downloadable.

### Anti-reward-hacking tests

The hidden suite must reject:

- silent notes or near-zero velocity used to satisfy symbolic predicates;
- duplicate overlapping events used to inflate motif counts;
- extreme tempo changes used to evade timing constraints;
- empty or inaudible renders;
- edits outside the visible target range;
- modifying frozen layers through malformed IDs;
- NaN, infinite, negative-duration, or out-of-range events;
- copied hidden targets or judge metadata in the submission;
- a correct final score produced by a non-replayable trace when trace mode is required.

## ComposeQuest Campaign

The first release should have six worlds and 24 small levels. The Audiotool competition slice can ship one polished level from Worlds 2-4 plus agent replay.

### World 1: Pulse and Pitch

1. Place four quarter-note pulses on the grid.
2. Build an ascending five-note scale fragment.
3. Correct one pitch and one onset error.
4. Compose a two-bar question-and-answer melody.

Unlocked primitives: add, move, resize, delete, audition, submit.

### World 2: Motif and Rhythm

1. Repeat a motif exactly.
2. Create a rhythmic variation while preserving pitch contour.
3. Add one syncopation without changing phrase length.
4. Build an eight-bar melody with repetition and contrast.

Unlocked primitives: duplicate, transform, quantize, velocity, motif view.

### World 3: Harmony and Voice Leading

1. Construct major and minor triads.
2. Harmonize strong melody beats with chord tones.
3. Complete a dominant-tonic cadence.
4. Minimize voice-leading motion across a four-chord progression.

Unlocked primitives: chord track, inversion, voicing spread, Roman numeral analysis.

### World 4: Counterpoint and Arrangement

1. Add a contrary-motion counterline.
2. Avoid parallel fifths and octaves in a bounded exercise.
3. Write a bass line that supports the harmony without colliding with melody register.
4. Arrange a phrase for piano, B-flat trumpet, and flute within playable ranges.

Unlocked primitives: layers, instruments, mute/solo, register analysis.

### World 5: Repair, Transcription, and Remix

1. Repair a corrupted transcription under an action budget.
2. Choose which uncertain bar to inspect first.
3. Preserve a motif while transforming tempo and instrumentation.
4. Combine two public-domain motives with a valid transition.

Unlocked primitives: confidence, provenance, compare, partial accept, remix roles.

### World 6: Form and Autonomous Composition

1. Add a contrasting B section to an A theme.
2. Compose an AABA miniature with a frozen opening motif.
3. Refine an AI proposal through reviewable diffs.
4. From an empty score, satisfy a full brief and export a replayable composition.

Unlocked primitives: full brief builder, agent collaboration, sandbox, optimization leaderboards.

## Human Experience

Each level screen contains:

- compact objective and currently available musical primitives;
- the actual piano roll/notation workspace, not a toy mockup;
- transport and local audition;
- public constraints with live pass/fail indicators;
- progressive hints that cost score only in contest mode;
- submit button with structured verdict;
- replay and compare after acceptance;
- concept explanation and alternative valid solutions after completion.

Global optimization rankings remain hidden until the relevant world is completed. Personal progress, correctness, and helpful feedback remain visible from the beginning.

## Competition Model

### Practice and courses

- permanent level packs;
- topic filters and prerequisites;
- solved/attempted progress;
- editorials and solution replays after acceptance;
- personal bests without global pressure in learning mode.

### Timed contests

- three to five frozen tasks;
- exact start/end time and allowed resources;
- separate divisions for beginners, advanced humans, tool agents, and policy agents;
- hidden seed sets and submission limits;
- standings frozen during final review when creative metrics or anti-cheat checks require audit.

### Scoring

Exact tasks can use ACM-style solved count plus time/failed-attempt penalty. Optimization tasks use normalized frozen score vectors. Creative tasks should be exhibitions until the perceptual protocol is calibrated.

### Why separate standings

An unrestricted LLM with paid tools and an offline 10M policy solve different research and product questions. Combining them into one board rewards budget rather than capability. Every agent standing therefore displays model, version, tools, context, token/API spend, wall time, hardware class, actions, and invalid operations.

## Shared Agent Environment

### Observation

```ts
type ArenaObservation = {
  levelId: string;
  levelVersion: number;
  score: ScoreProject;
  visibleConstraints: ConstraintStatus[];
  selectedRegion?: { layerIds: string[]; beatRange: [number, number] };
  analysis?: MusicalAnalysis;
  remainingActions: number;
  history: ActionReceipt[];
};
```

### Action

```ts
type ArenaAction =
  | { type: "add_note"; layerId: string; pitch: string; startBeat: number; durationBeats: number; velocity: number }
  | { type: "delete_note"; layerId: string; eventId: string }
  | { type: "move_note"; layerId: string; eventId: string; pitch: string; startBeat: number }
  | { type: "resize_note"; layerId: string; eventId: string; durationBeats: number }
  | { type: "set_chord"; layerId: string; startBeat: number; symbol: string; durationBeats: number }
  | { type: "apply_transform"; transform: string; scope: string; parameters: Record<string, number | string> }
  | { type: "request_analysis"; scope: string }
  | { type: "audition"; scope: string }
  | { type: "submit" };
```

### Transition result

```ts
type ArenaStep = {
  observation: ArenaObservation;
  rewardVector: Record<string, number>;
  actionAccepted: boolean;
  violations: string[];
  terminated: boolean;
  truncated: boolean;
};
```

The browser UI and agent server both call this same reducer. Browser automation is not part of the RL environment.

## Baselines

Every research release should include:

1. random valid action policy;
2. deterministic heuristic solver for levels with explicit rules;
3. zero-shot LLM producing a final score artifact;
4. tool-using LLM operating under a fixed action budget;
5. behavior-cloned policy trained on deterministic or consenting trajectories;
6. offline RL or ranking policy;
7. online RL only after reward-hacking and replay tests pass.

## Research Questions

### RQ1: Tool affordance

Does a fixed LLM solve music-edit and composition tasks more accurately or cheaply with PatternForge typed tools than with raw MIDI/JSON generation?

### RQ2: Curriculum transfer

Do agents trained on early ComposeQuest worlds generalize to unseen keys, meters, instruments, and longer forms?

### RQ3: LLM versus RL experience

Can offline trajectories or RL policies learn reusable edit strategies that reduce invalid actions and inference cost relative to repeated LLM planning?

### RQ4: Reward reliability

Which deterministic music metrics predict blinded human preference, and where do agents exploit them?

### RQ5: Human-agent comparison

Where do human learners, tool agents, and policies make different error types, request different hints, or discover different valid solutions?

## Research Metrics

- level success rate and normalized score;
- held-out key/meter/instrument generalization;
- actions and invalid actions per accepted solution;
- hint or analysis requests;
- wall time, tokens, API cost, and GPU/CPU cost;
- constraint violations by type;
- final score edit distance where a target exists;
- note/event F1 for repair tasks;
- structural and voice-leading metrics;
- exact replay success;
- calibrated blinded preference for creative tasks;
- reward-model versus human disagreement and exploit rate.

## Security Boundary

The v1 submission format is canonical score JSON or a typed action trace. This avoids executing untrusted code and keeps the first milestone focused on music and learning.

A future algorithm-submission adapter may accept Python, JavaScript, C++, or Rust only in isolated, ephemeral workers with:

- no network;
- no cloud credentials;
- read-only judge fixtures;
- no host or shared-research mounts;
- strict CPU, RAM, disk, process, and wall-time limits;
- output-size limits;
- syscall and filesystem restrictions;
- per-submission teardown and audit logs.

Do not build this runner until the score/action judge has real users and tasks that require custom algorithms.

## Data and Privacy

- Level fixtures carry composition, recording, symbolic-score, and generation rights metadata.
- Private user compositions are never training data by default.
- Trajectory collection is opt-in and redacts account identifiers, local paths, prompts marked private, and uploaded asset names.
- Public benchmark releases include frozen level versions, permitted fixtures, baseline code, and manifests without hidden competition tests.
- Hidden tests rotate only by publishing a new benchmark version; old results remain reproducible.

## Delivery Plan

### Phase 0: judge kernel, estimated 5-7 engineering days

- level and action schemas;
- deterministic reducer and replay hash;
- hard constraints and structured verdicts;
- eight exact/constraint fixtures;
- unit and property tests.

### Phase 1: ComposeQuest MVP, estimated 10-15 engineering days

- 12 polished levels across the first four worlds;
- progress, prerequisites, hints, unlocks, and post-solve explanations;
- delayed optimization view;
- local submission history and replay.

### Phase 2: Arena MVP, estimated 7-10 engineering days

- level packs and contest definitions;
- public/hidden seeds;
- local or authenticated standings service;
- submissions, verdict history, editorial release, and audit logs.

### Phase 3: agent benchmark, estimated 7-12 engineering days

- environment API and trajectory manifest;
- fixed-budget random, heuristic, and tool-using LLM baselines;
- separate agent standings;
- generalization and reward-hacking report.

### Phase 4: RL study, estimated 3-6 research weeks

- offline dataset and behavior cloning;
- reward and exploit audit;
- offline RL or preference optimization;
- online RL only after preregistered gates pass.

## Competition Fit

The thin ComposeQuest experience is a strong candidate for Audiotool Let's Build because it combines Composition, Music Games, and potentially Connect through Nexus. It should be implemented only after the Backblaze submission's core vertical slice is stable.

For Backblaze, the arena should remain a supporting demonstration at most. Expanding into a full leaderboard before August 3 would endanger the narrower auditable remix-agent story.

## Acceptance Gates Before Implementation

- Product owner approves the first 12 level objectives.
- Every level has at least two valid solutions or a justified exact target.
- The judge specification distinguishes hard correctness from aesthetic preference.
- The action space is sufficient for human UI and agent API without private shortcuts.
- Rights metadata is complete for every fixture.
- Backblaze P0 work is not displaced before its vertical slice is stable.

## References

- AcWing activities: https://www.acwing.com/activity/
- AcWing online competitions: https://www.acwing.com/activity/1/competition/
- Turing Complete official site: https://turingcomplete.game/
- Turing Complete FAQ: https://turingcomplete.game/FAQ
- Turing Complete Steam page: https://store.steampowered.com/app/1444480/_/
