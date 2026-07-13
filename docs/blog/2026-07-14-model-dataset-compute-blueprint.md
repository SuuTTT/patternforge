# PatternForge Model, Dataset, and Compute Blueprint

Date: 2026-07-14

## Decision Summary

A cheap Blackwell RTX 5060 or 5060 Ti is useful for a compatibility smoke, not for proving research quality. It can answer whether CUDA loads, model checkpoints deserialize, fixture pipelines run, tiny backward passes update the intended trainable parameters, checkpoints resume, and artifact manifests are complete. It cannot answer whether PatternForge has a publishable multi-instrument transcription model, a strong prompt-steered separator, or a robust agent-repair system.

The recommended path is to spend an ESTIMATE 2-4 hours on a small 5060 smoke using deterministic generated audio, a MIDI-only slice of MAESTRO, and the already verified 1.7GB BabySlakh workspace. Do not download full Slakh for the smoke. After that, run paper experiments in order: first PatternForge-AgentRepair, then PromptStem adapter training, then uncertainty and structural-entropy calibration. Multi-instrument AMT reproduction and foundation audio generation are later and more expensive.

Every timing and VRAM number below is marked REPORTED, MEASURED, or ESTIMATE. ESTIMATE values should be treated as planning ranges with likely 2-3x variance until a 1k-step calibration run is measured on the rented machine.

## Three Levels of Evidence

Compatibility smoke is an environment and plumbing test. It uses tiny fixtures and short runs to verify that code, checkpoints, kernels, data readers, logging, metrics, checkpointing, and resume paths work on the target host. Smoke success is not a quality result. A passing smoke does not validate accuracy, generalization, musical usefulness, or paper claims.

Pilot or ablation is a constrained learning experiment. It uses a real split, a fixed hypothesis, a metric, and enough training to observe whether a method moves in the right direction. A pilot can reject an idea, calibrate throughput and memory, and choose between ablations. It usually cannot support final claims unless the task is deliberately small and the evaluation is complete.

Full reproduction or paper run is the run whose results can appear in a paper. It uses audited licenses, source-referenced datasets, frozen splits, deterministic manifests, validated metrics, held-out evaluation, resumed checkpoints, and enough compute to train the intended model. For PatternForge, a paper run also needs artifact manifests that let another researcher inspect which data, code commit, checkpoint, metric script, and random seeds produced each result.

## Exact 5060 Smoke Manifest

Target host: one cheap Blackwell RTX 5060 or RTX 5060 Ti. Prefer 16GB VRAM. An 8GB card is allowed only with tiny batches, short chunks, gradient accumulation where needed, and no expectation of useful training throughput. Host RAM should be 32GB. Disk should be 80-100GB. Wall time is ESTIMATE 2-4 hours. Do not download full Slakh2100-redux. Use generated deterministic 10-30s audio, a MAESTRO v3 MIDI-only subset, and the already verified 1.7GB BabySlakh workspace.

| Smoke track | Model/checkpoint | Trainable portion | Fixture | Action | Output | Metric | Expected VRAM | Expected time | Pass criterion |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CPU AMT baseline | Basic Pitch 0.4.0 package/model | None | 10-30s generated piano or guitar audio | Run selected-stem or solo fixture transcription on CPU | MIDI, note JSON, log | Notes parsed, nonempty artifact, runtime log | CPU only, below 1GB GPU | ESTIMATE 5-10 min | Completes without GPU, writes parseable MIDI and manifest |
| Separation baseline | Demucs htdemucs, or one reviewed RoFormer checkpoint if already approved | None | 10-30s generated mixture, optional BabySlakh song chunk | Run chunked inference | Four stems or model-native stems | Stem files exist, duration matches input, no NaN | ESTIMATE 4-8GB with chunking | ESTIMATE 10-25 min | Completes on 8GB or 16GB with chunking and logs exact checkpoint |
| AudioSep inference | AudioSep audiosep_base_4M_steps.ckpt if checkpoint is already available | None | 10-30s mixture plus text prompt | Run prompt-conditioned inference, chunked if needed | Prompt stem WAV, mask/logit cache if available | Duration match, finite waveform, prompt logged | ESTIMATE 8-16GB, 16GB preferred | ESTIMATE 10-30 min | Checkpoint loads, CLAP query path runs, output is finite |
| PromptStem adapter tiny backward | Frozen AudioSep-style backbone plus PatternForge history encoder and delta-mask adapter | History encoder and adapter only | BabySlakh 16k one-song chunk | Run 100-200 tiny steps, save and resume | Adapter checkpoint, loss curve, resume proof | Loss finite, grad norms finite, resume step exact | ESTIMATE 8-16GB | ESTIMATE 20-45 min | Only adapter parameters change; no NaN or OOM |
| Multi-instrument AMT load | YMT3 or smaller YourMT3-family checkpoint if already present | Optional final projection or none | MAESTRO MIDI-only event sample and synthetic audio stub | Tokenize events, run tiny forward, optional 1-5 backward steps | Token batch, logits shape, memory log | Shape check, finite loss | ESTIMATE 12-16GB for tiny backward, 8GB may be inference only | ESTIMATE 20-40 min | T5-style event path runs and memory is recorded |
| Agent repair episode | Codex/GPT-5.5 as external tool-using agent, no local LLM training | None | Deterministic corrupted MAESTRO MIDI episode | Run one fixed repair episode with local tools | Patch trace, repaired MIDI/JSON, timing | Edit distance, final note F1, tool calls | No training GPU | ESTIMATE 15-45 min, API latency dependent | Episode is reproducible and scored |
| Calibration/entropy head | 1-5M calibration or ranking head | Small head only | Cached AMT logits or synthetic logits plus labels | Train 100 steps | Tiny checkpoint, ECE/AURC script output | ECE, AURC, review efficiency sanity | ESTIMATE 2-6GB | ESTIMATE 10-20 min | Cache loader, metrics, and checkpoint resume work |
| Symbolic generator smoke | 40-120M event Transformer configuration, reduced width for smoke if needed | Full symbolic model | MAESTRO MIDI-only subset | Run tokenizer and under-30-min training smoke | Checkpoint, sample tokens, validation loss | Valid token rate, finite loss | ESTIMATE 6-12GB | ESTIMATE under 30 min | Produces parseable symbolic samples and a resumable checkpoint |

The smoke manifest is intentionally biased toward file, metric, and checkpoint integrity. If any track fails, fix the environment or pipeline before renting a larger GPU. If all tracks pass, the only conclusion is that the repository is ready for a calibrated pilot.

## Real Training Plan by Research Task

### A. Product Baselines

PatternForge should keep two product baselines separate from trainable research models. Basic Pitch 0.4.0 is the CPU selected-stem AMT baseline. It is a useful product baseline because it is small, practical, and already aligned with piano-first or selected-source workflows. It is not the multi-instrument model we train from scratch.

For separation, use Demucs htdemucs as the archived baseline, or use a reviewed RoFormer checkpoint if it has a clear license, source, and metric record. Do not call Demucs SOTA. It is a strong historical baseline and a practical stem extractor, not a research claim by itself. Baseline runs should write exact package versions, checkpoint names, chunk sizes, and source selection rules.

### B. Multi-instrument AMT

The serious AMT direction is YourMT3+/YPTF.MoE+Multi or a YMT3 baseline. The relevant architecture is a T5-small-style encoder-decoder over event tokens, with short audio inputs around 2.048s and a token decoder that emits notes, instruments, velocities, and timing events. The YourMT3+ paper reports published training at 300k steps on 2x A100 with BF16.

PatternForge should not begin with a full reproduction. The first real experiment should adapt or fine-tune a smaller YMT3 or YourMT3 checkpoint on Slakh, using duplicate-safe redux splits for AMT. The hypothesis should be narrow: for example, whether Slakh fine-tuning improves instrument-aware note F1 on held-out Slakh without degrading MAESTRO piano performance. That pilot needs real validation metrics and leakage checks before any larger reproduction is considered.

Full reproduction means acquiring the multi-dataset suite, auditing licenses, matching preprocessing, matching event vocabulary, and accepting that wall time is not reported in the paper. A 4-10 day budget on 2x A100 is only a provisional ESTIMATE for planning and must not be treated as a quote.

### C. Iterative Prompt-steered Separation

PromptStem is the strongest PatternForge-specific separation idea: keep a frozen AudioSep backbone and train only a PatternForge history encoder plus delta-mask or refinement adapter. AudioSep uses a CLAP query encoder and a ResUNet30 separator. The full setup is a 32kHz, 5s audio pipeline, and the published checkpoint name used by the project is audiosep_base_4M_steps.ckpt.

The important Phase-0 result is already modest and useful. On BabySlakh 16k, a 200-step tiny delta-mask CUDA smoke ran at 6.0373 steps/s on an RTX 3090. Projected 5000 steps were 0.2301 h. A 20-step one-song overfit ran at 4.7382 steps/s. Those are MEASURED Phase-0 smoke values, not evidence of real separation quality.

Full original-style AudioSep training is out of scope. The paper-scale run used 4M steps and 8 V100s, and recreating its source corpora would be limited by licensing, availability, and YouTube decay. PatternForge's real run should freeze the backbone and train only the adapter. The first pilot should measure whether iterative correction improves SI-SDR or prompt success over a single-pass frozen AudioSep output on BabySlakh and then Slakh validation shards.

### D. Editable Transcription and Agent Repair

The primary agent-repair experiment should use Codex/GPT-5.5 as a tool-using external agent. No local LLM training is required. Build deterministic corrupted-score episodes from MAESTRO MIDI and Slakh labels, expose a constrained editable interface, and measure whether the agent repairs the score faster and more accurately than raw MIDI or JSON tools.

This is the best first paper because it avoids musician recruitment initially, keeps GPU needs low, and directly tests PatternForge's core interface claim. The model is fixed. The variables are tool affordances, corruption type, observation format, and repair budget. Optional distillation is phase 2 only: QLoRA on a 3B-4B open instruction model, with model selection pending a benchmark. Do not choose the open model until the external-agent benchmark shows which trajectories are worth distilling.

### E. Uncertainty, Active Review, and Structural Entropy

Uncertainty work should start from frozen AMT logits and cached predictions, not raw audio every epoch. Train a small 1-5M calibration or ranking head, then combine note-level uncertainty with graph and structural-entropy features. The aim is to rank which bars, instruments, or edits deserve human or agent review.

The pilot should compare expected calibration error, area under the risk-coverage curve, and review efficiency. A useful result would show that structural features identify musically consequential errors better than raw confidence alone. The compute is small enough that the expensive part is designing faithful corrupted-score and held-out review tasks.

### F. RL for Repair and Transcription

RL should begin with a 10-30M policy over structured note-edit actions inside a deterministic environment. Start with offline imitation from deterministic repair scripts or agent trajectories, then use PPO or bandit refinement against edit cost, final note F1, and validity rewards. Keep actions interpretable: insert note, delete note, move onset, adjust duration, change pitch, change instrument, split, merge, and accept.

A later sequence-level AMT policy-gradient run is high risk and should not be the first experiment. Directly optimizing transcription through long audio-to-token sequences can be expensive, unstable, and difficult to debug. The structured edit environment gives better observability and cheaper failure modes.

### G. Music Generation and Composition

The first composition model should be symbolic: a 40-120M event Transformer trained on Lakh MIDI and/or MAESTRO MIDI. The agent supplies goals and tools, while the model proposes symbolic material that can be inspected, edited, and rendered. This is a reasonable first music-generation run because MIDI scale is manageable and evaluation can check validity, structure, diversity, and controllability before audio quality is considered.

Audio diffusion foundation-model training is future work. It is not a near-term PatternForge training plan. Adapter fine-tuning on licensed data may be plausible later, and Stable Audio tools are a relevant implementation reference, but a foundation run would require a separate data, license, compute, and safety proposal.

## Dataset Plan

| Dataset | Official or measured facts | Download size | Working size | Use | License warning | Smoke | Pilot | Full |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Generated deterministic fixtures | Project-created 10-30s audio/MIDI/score fixtures | Under 100MB | Under 100MB | Environment, parser, and metric tests | Keep generator seed and script | Yes | Yes | Only for unit tests |
| BabySlakh | 20-song Slakh debugging subset; current verified PatternForge workspace is 1.7GB | Already present for smoke | 1.7GB measured workspace | CUDA smoke, overfit, debug | Not evidence of real-world quality | Yes | Limited | No |
| Slakh2100-redux | 2100 tracks, 145h, 187 patches, 34 classes; duplicate-safe redux split required for AMT | Official 104.3GB FLAC archive | Almost 500GB after extraction/conversion to WAV | Multi-instrument AMT, separation, PromptStem pilots | CC BY 4.0 on Zenodo, but derived MIDI/audio provenance still needs citation discipline | No | Yes | Yes |
| MAESTRO v3 | 1276 performances, 198.7h; aligned piano MIDI/audio | 101GB full audio compressed; MIDI-only 56MB | 120GB full audio uncompressed; MIDI-only 81MB | Piano AMT, repair episodes, symbolic modeling | CC BY-NC-SA 4.0 restricts commercial reuse and share-alike obligations apply | MIDI-only smoke | Yes | Yes |
| MUSDB18-HQ | 150 songs, 100 train and 50 test, four sources | 22.7GB zip | About same plus extracted WAV storage | Separation baseline evaluation | Non-commercial and educational restrictions | No | Yes | Maybe |
| Lakh MIDI v0.1 | 176,581 unique MIDI files, 45,129 matched to Million Song Dataset entries | Acquisition estimate about 1-3GB compressed, VERIFY BEFORE RENTAL because official page does not state archive bytes | Depends on filtering and token caches | Symbolic generation and pretraining | Dataset page is CC BY 4.0, but individual attribution and copyright caveats must be audited | No | Yes | Yes |
| YourMT3 multi-dataset suite | MusicNet-EM, GuitarSet, MIR-ST500, ENST-Drums, Slakh, EGMD, MAESTRO, CMedia, URMP, SMT-Bass | Do not assign one aggregate byte count | Phase by ablation | AMT reproduction and ablations | License and acquisition audit first | No | Select subsets | Yes |
| AudioSep source corpora | AudioSet, VGGSound, AudioCaps, Clotho, WavCaps/open-domain mixtures | Not planned | Not planned | Reference only for original-scale recreation | Availability, licensing, and YouTube decay make recreation unsuitable as a default plan | No | No | Separate proposal only |

The practical rule is simple: smoke data must already exist or be tiny. Pilot data should be phased by hypothesis. Full data should be downloaded directly to Vast only after the user explicitly approves the rental and lifecycle plan.

## Model and Checkpoint Footprints

| Model family | Planning footprint | VRAM expectation | Notes |
| --- | --- | --- | --- |
| Basic Pitch package/model | Small CPU baseline; budget below 1GB disk including runtime; VERIFY exact wheel and model bytes during preflight | CPU baseline | Use for product selected-stem AMT, not train-from-scratch claims |
| Demucs htdemucs | ESTIMATE 1-3GB for checkpoint/runtime including torch cache | Inference fits with chunking on 8GB | Archived baseline, not SOTA language |
| AudioSep | ESTIMATE 2-5GB for code, checkpoint, and caches | 8GB may require chunked inference; 16GB preferred | Exact current checkpoint bytes must be measured before rental |
| YourMT3-family | ESTIMATE 2-5GB checkpoint/cache | 16GB for inference or tiny backward; 24-48GB for useful fine-tuning; published full training used 2x A100 | Do not assume production stability; pin commit and preprocessing |
| Agent repair QLoRA optional | 3B-4B model, about 2-4GB quantized weights | ESTIMATE 12-24GB practical training VRAM depending on context and batch | Phase 2 only after external-agent benchmark |
| Calibration head | 1-5M parameters; FP16 weights about 2-10MB before optimizer state | ESTIMATE 2-6GB with caches | Optimizer states and cached logits dominate checkpoint planning |
| RL structured policy | 10-30M parameters; FP16 weights about 20-60MB before optimizer state | ESTIMATE 8-24GB depending on rollout batching | Checkpoint size grows with optimizer, replay, and trajectories |
| Symbolic generator | 40-120M parameters; FP16 weights about 80-240MB before optimizer state | ESTIMATE 16-24GB for useful training | Optimizer states can be 4-8x raw FP16 weights depending on optimizer and sharding |

These are planning estimates, not procurement facts. Preflight should measure actual wheel caches, model downloads, checkpoint bytes, and activation memory before a long run.

## GPU and Time Matrix

| Run | Hardware | Time | Label | Comment |
| --- | --- | --- | --- | --- |
| 5060 smoke | 1x RTX 5060 or 5060 Ti, 8-16GB VRAM | 2-4h total | ESTIMATE | Environment and checkpoint proof only; likely 2-3x variance |
| PromptStem adapter pilot | 1x 24-32GB RTX 4090/5090 | 12-36h after 1k-step calibration | ESTIMATE | Freeze AudioSep backbone; train adapter only |
| YourMT3 fine-tune | 1x 32-48GB GPU | Roughly 2-7 days | ESTIMATE | Adapt smaller YMT3/YourMT3 checkpoint on Slakh before reproduction |
| YourMT3+ full 300k reproduction | 2x A100 40/80GB, BF16 | Wall time not reported; 4-10 days provisional planning only | REPORTED hardware, ESTIMATE time | Do not start without license audit and reproduction plan |
| Agent-repair API evaluation | No training GPU; CPU/browser workers | 4-12h experiment execution | ESTIMATE | Depends on API latency, tool budget, and episode count |
| Optional 3B-4B QLoRA | 1x 24GB GPU | 6-24h for small trajectory corpus | ESTIMATE | Phase 2 only |
| Calibration/entropy head | 1x 8-16GB GPU | 2-12h | ESTIMATE | Train on prediction caches |
| RL structured policy | 1x 16-24GB GPU | 12-48h | ESTIMATE | Offline imitation then PPO or bandit refinement |
| 40-120M symbolic generator | 1x 24GB GPU | 1-4 days; 5060 smoke under 30 min | ESTIMATE | MIDI-only training, not audio diffusion |
| Full AudioSep recreation | 8x V100 and 4M steps | Wall clock not reported | REPORTED hardware/steps | Do not budget or start without a separate proposal |

Every ESTIMATE row needs a 1k-step or equivalent calibration before it can become a run budget. If the calibration shows a 2-3x miss, update the manifest instead of pretending the first estimate was authoritative.

## Storage Plan

The smoke host needs 80-100GB: repository, environment caches, generated fixtures, MAESTRO MIDI-only, the existing 1.7GB BabySlakh workspace, checkpoints already required for the smoke, and logs. This is enough for compatibility work and nothing more.

The near-term pilot host should have 250GB. That covers code, checkpoints, MAESTRO MIDI/full selected audio if needed, MUSDB18-HQ, selected Slakh shards, caches, and artifacts. A Slakh-only research workspace should reserve about 350GB if retaining the compressed archive plus processed shards. Use 650GB only if retaining FLAC plus broad WAV conversion plus checkpoints. Avoid keeping redundant 500GB WAV trees when shard conversion can be regenerated.

Datasets should download directly to Vast. Code, manifests, metrics, and compact result artifacts should back up to codex-os and GitHub. Lifecycle changes, including renting, stopping, destroying, or resizing instances, require explicit permission.

## Metrics by Track

Transcription metrics should include onset F1, offset F1, instrument-aware F1, velocity or timing error where available, and calibration. Multi-instrument AMT must report leakage and duplicate-safe split discipline, not just aggregate note counts.

Separation metrics should include SI-SDR, SDR improvement, prompt success, and iterative correction gain. PromptStem must compare a frozen single-pass baseline against one or more correction rounds under the same mixture, query, and metric script.

Repair metrics should include edit distance to target, tool calls, wall time, final accuracy, invalid operation count, and whether the agent found a smaller correct patch than raw MIDI or JSON tooling. Episode manifests should preserve the corruption seed and exact repair budget.

Entropy and review metrics should include expected calibration error, area under the risk-coverage curve, and review efficiency: how many real errors are found per bar, per tool call, or per minute of review.

RL metrics should include environment return, final note F1, edit cost, invalid action rate, and generalization to held-out corruptions. Generation metrics should begin with validity, structure, diversity, and controllability. Blinded preference is later, after the system can produce musically valid candidates without cherry-picking.

## Execution Gates and Stop Criteria

Environment gate: CUDA, drivers, Python, ffmpeg, package imports, and checkpoint downloads must be logged before any training loop starts.

100-step gate: run a tiny training loop, write loss, grad norms, memory, checkpoint, resume proof, and artifact manifest. Stop immediately on NaN, OOM, missing artifact, or unexpected trainable parameters.

1k-step throughput and cost calibration: measure real steps/s, VRAM, disk growth, and checkpoint time on the actual machine. Convert estimates into budgets only after this gate.

One-song overfit: for trainable audio models, prove the model can overfit one tiny example before launching broad training. Failure here usually means the objective, labels, masking, or trainable parameter list is wrong.

Validation improvement: continue only if the held-out metric moves in the hypothesized direction. Do not keep a GPU busy with meaningless work.

Checkpoint resume: every queued experiment must resume from an interrupted checkpoint and produce the same step count and metric script path.

Artifact manifest: every experiment needs a hypothesis, metric, input data manifest, code commit, checkpoint path, stopping rule, and result directory. Queued experiments without those fields should not run.

## Recommended Order and First Paper

The first concrete paper should be PatternForge-AgentRepair: measure whether an editable tool interface lets a fixed Codex/GPT-5.5 agent repair deterministic AMT corruptions faster and more accurately than raw MIDI or JSON tools. The datasets are MAESTRO MIDI and Slakh labels. The outputs are repaired scores, traces, metrics, and reproducible corrupted episodes. This avoids musician recruitment initially and keeps GPU cost low.

After that, run PromptStem adapter pilots on BabySlakh and Slakh shards. The hypothesis is that a frozen AudioSep backbone plus a trainable history/refinement adapter improves prompt success and iterative correction gain without paying for original AudioSep-scale training.

Then run uncertainty and structural-entropy studies on cached AMT predictions. That line is cheap, auditable, and directly useful to PatternForge review workflows. Multi-instrument AMT fine-tuning and symbolic generation follow once dataset licensing, storage, and baseline manifests are clean.

## Sources

- Slakh2100 Zenodo: https://zenodo.org/records/4599666
- MAESTRO official dataset page: https://magenta.tensorflow.org/datasets/maestro
- MUSDB18-HQ Zenodo: https://zenodo.org/records/3338373
- Lakh MIDI official page: https://colinraffel.com/projects/lmd/
- YourMT3+ paper: https://arxiv.org/abs/2407.04822
- YourMT3 repository: https://github.com/mimbres/YourMT3
- MT3 repository: https://github.com/magenta/mt3
- AudioSep repository: https://github.com/Audio-AGI/AudioSep
- AudioSep paper: https://arxiv.org/abs/2308.05037
- Basic Pitch repository: https://github.com/spotify/basic-pitch
- Demucs repository: https://github.com/facebookresearch/demucs
- Stable Audio tools repository: https://github.com/Stability-AI/stable-audio-tools
