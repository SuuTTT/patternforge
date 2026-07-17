# RTX 5070 Ti Smoke And BabySlakh Quality Report

Date: 2026-07-14.

This report is the PatternForge-facing public summary of the July 2026 smoke and bounded-quality campaign. Complete compact manifests, checksums, generated tables, and paper-facing evidence are intended to live in the separate reproducibility repository: <https://github.com/SuuTTT/promptbench-lass-reproducibility>.

PatternForge evidence in this repository is contextual rather than complete. The relevant local planning and scope documents are `docs/blog/2026-07-14-model-dataset-compute-blueprint.md`, `docs/research/RESEARCH_PLAN.md`, `docs/requirements.md`, and `docs/ROADMAP.md`. This file records the public campaign summary and points readers to the dedicated reproducibility repo for full manifests.

## Headline Results

Canonical public summary:

| Item | Result |
| --- | --- |
| Worker | NVIDIA RTX 5070 Ti, not a literal RTX 5060 |
| Full smoke suite | T0-T9 all passed |
| Final BabySlakh quality run | PASS |
| Demucs bass SI-SDR improvement | `+14.886 dB` |
| AudioSep prompted bass extraction | `-1.747 dB` |
| YourMT3 transcription mean F1 | `0.659` |
| Final runtime | `189.16` seconds |
| Final run cost | `$0.01156` |
| Local tests | `35 passed, 2 skipped` |
| Strict validators | zero errors on worker and controller |

The T0-T9 pass is integration and smoke evidence. It shows that the harness could exercise environment, transcription, separation, training-smoke, repair, uncertainty, symbolic, and PatternForge contract gates on the worker. It is not paper-grade model quality evidence and should not be used as a claim that any separator, transcriber, or PatternForge workflow is production quality.

## Smoke Scope

The smoke campaign was designed to answer a narrow engineering question: can the research harness execute the end-to-end dependency and artifact contracts on a Blackwell RTX 5070 Ti worker without copying large datasets, checkpoints, WAVs, or model caches into a public application repository?

The final T0-T9 pass should be interpreted as:

- the GPU environment was usable for CUDA/PyTorch-level checks;
- Basic Pitch, Demucs, AudioSep, YourMT3, and local contract harnesses could produce expected artifact types;
- validators accepted the final compact artifacts with zero strict errors on both worker and controller;
- PatternForge was represented by a contract fixture, not by a full PatternForge product-quality runtime evaluation.

It should not be interpreted as:

- proof of real-world separation quality;
- proof of broad transcription quality;
- proof of long-run training stability;
- proof that BabySlakh debugging results transfer to production audio;
- evidence that PatternForge itself should expose a model claim before deeper experiments.

## Chronology And Failure Tax

The campaign progressed from full smoke to bounded BabySlakh quality measurement.

1. The full T0-T9 smoke suite was made to pass on an RTX 5070 Ti worker.
2. AudioSep and YourMT3 integration failures were repaired before the accepted final smoke. The durable lesson is to pin model/checkpoint compatibility, validate import-time assumptions, and keep upstream dependency evidence compact.
3. The final BabySlakh quality run passed on three 12-second BabySlakh bass fixtures, using Demucs, AudioSep prompt variants, and YourMT3 transcription scoring.
4. Earlier BabySlakh attempts exposed ordinary but important reproducibility failures: interrupted direct download, resumed download accounting, archive extraction path mismatch, insufficient manifest coverage, and MIDI tempo-map parsing gaps.
5. The final accepted BabySlakh run hardened validator coverage and parser behavior before reporting quality numbers.

Failure taxonomy:

| Class | Evidence status | Prevention |
| --- | --- | --- |
| Worker dependency mismatch | Recorded in the campaign summary; full manifests belong in the reproducibility repo | Pin exact versions, capture compact dependency snapshots, preflight imports before expensive inference |
| Checkpoint/load compatibility | Recorded in smoke recovery evidence outside PatternForge | Hash trusted checkpoints, scope compatibility patches narrowly, restore global state after imports |
| Direct download interruption | Recorded in campaign chronology | Use resumable worker-local downloads, log byte offsets, keep datasets off codex-os |
| Dataset path mismatch | Recorded in BabySlakh recovery evidence | Validate extracted root paths before running separators |
| Validator undercoverage | Recorded in BabySlakh recovery evidence | Make validators enforce command coverage, return codes, metric cardinality, and prompt controls |
| MIDI timing/parser mismatch | Recorded in BabySlakh recovery evidence | Test format-1 MIDI tempo maps and tolerance definitions before scoring |

PatternForge should retain this taxonomy because these are exactly the issues that can otherwise turn a successful demo into non-reproducible evidence.

## Time And Cost Accounting

Measured final BabySlakh runtime was `189.16` seconds. At the recorded run cost of `$0.01156`, the implied rate is approximately `$0.220/hr`.

The accounting model is:

```text
runtime_cost_usd = runtime_s / 3600 * hourly_usd
```

For the final quality run:

```text
189.16 / 3600 * 0.220 = 0.01156 USD
```

This is measured runtime cost only. It excludes setup, dependency installation, idle rental time, direct dataset download wall clock, debugging attempts, human/controller time, storage, and any cloud lifecycle overhead. Future reports should keep those categories separate rather than hiding them inside one number.

## Future-Agent Estimation Worksheet

Use this worksheet before any new GPU campaign:

```text
Run name:
Question / claim type:
Smoke, exploratory, or confirmatory:
Dataset(s):
Dataset bytes and hashes:
Model/checkpoint(s):
Checkpoint bytes and hashes:
Units:
Prompts per unit:
Expected separator outputs:
Expected transcription outputs:
Expected scoring rows:
Hourly worker rate:

Setup_s:
Download_s:
Inference_s_per_output:
Scoring_s_per_unit:
Validation_s:
Idle_buffer_s:
One_retry_runtime_s:

Optimistic_s = setup_s + download_s*0.5 + outputs*inference_s_per_output*0.75 + validation_s
Base_s = setup_s + download_s + outputs*inference_s_per_output + scoring_s + validation_s + idle_buffer_s
Pessimistic_s = Base_s*1.8 + one_retry_runtime_s

Base_cost_usd = Base_s / 3600 * hourly_rate
Pessimistic_cost_usd = Pessimistic_s / 3600 * hourly_rate

Preflight gates:
First-batch stop gates:
Spend stop gate:
Scientific go/no-go gate:
Compact artifacts to copy back:
Large artifacts to leave off-repo:
```

Minimum gates:

- verify dataset and checkpoint hashes before inference;
- assert sample rate, duration, channel count, and nonzero RMS before scoring;
- stop after the first small batch if prompt keys, output counts, or metric cardinality are wrong;
- run strict validators on both worker and controller;
- copy back only manifests, summaries, hashes, tables, and short logs.

## Scientific Boundaries

The BabySlakh result is a bounded harness quality result, not a broad paper result.

Supported:

- Demucs strongly separated bass on the tiny BabySlakh fixture slice, with mean SI-SDR improvement `+14.886 dB`.
- AudioSep prompted bass extraction was weak on the same slice, with canonical prompted bass SI-SDR improvement `-1.747 dB`.
- YourMT3 produced a bounded transcription mean F1 of `0.659` under the campaign's note-matching rules.
- The final run passed the campaign validator and local tests as reported.

Not supported:

- no claim about general source-separation quality;
- no claim that AudioSep is poor in general;
- no claim that Demucs solves PatternForge multitrack editing;
- no claim that YourMT3 is production-ready for PatternForge;
- no claim that BabySlakh debugging results transfer to arbitrary user uploads;
- no claim that T0-T9 smoke evidence is paper-grade model evidence.

The right conclusion is that the harness can now produce auditable measurements and failure evidence. The next work is deeper experiments and papers, not marketing claims.

## Lessons For PatternForge

PatternForge should treat ML integrations as measured services with explicit contracts:

- every model output needs artifact validity checks before it reaches UI claims;
- every quality claim needs dataset, split, metric, tolerance, and failure accounting;
- smoke tests should remain separate from quality benchmarks;
- large datasets and checkpoints should stay out of the application repo;
- public docs should link to a dedicated reproducibility repo rather than embedding large artifacts or worker-local paths.

This aligns with the existing PatternForge direction in `docs/research/RESEARCH_PLAN.md`: use reproducible fixtures and controlled experiments before promoting model features into user-facing commitments.

## Next Plan

Near-term experiments:

- expand beyond three BabySlakh fixtures and beyond bass-only scoring;
- evaluate multiple target classes with prompt-faithfulness controls;
- add held-out DCASE-style validation where licensing and manifests are clean;
- compare AudioSep-family checkpoints against at least one architecture-diverse separator before method claims;
- keep Demucs as a strong fixed-label baseline rather than a language-query baseline.

Paper plan:

- PromptBench-LASS measurement paper: focus on prompt fragility, oracle gaps, selector instability, and checkpoint dependence;
- PatternForge repair/evaluation paper: focus on editing workflows, transcription repair, provenance, and human/agent correction loops;
- future PromptStem adapter paper: only after a controlled adapter-training pilot proves measurable improvement over frozen baselines.

Do not overclaim submission readiness. The present evidence supports a rigorous next experimental cycle, not a final model-quality claim.
