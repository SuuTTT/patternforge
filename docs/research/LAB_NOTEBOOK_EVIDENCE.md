# Lab Notebook Evidence Ledger

Date: 2026-07-13

This ledger records the quantitative claims used in `docs/blog/2026-07-13-patternforge-research-tracks.md`. Public blog values are rounded for readability; exact values remain here. PatternForge paths are relative to the PatternForge repo. PromptStem paths are relative to the PromptStem research repo.

## Source Ledger

| Claim in post | Source file | Value in file |
|---|---|---|
| One-shift Demucs overall scored rows | PromptStem `results/demucs_babyslakh_eval.json` | `aggregate.overall.si_sdr_improvement_db.count = 15` |
| One-shift Demucs overall SI-SDR improvement mean, shown as `4.6695` dB | PromptStem `results/demucs_babyslakh_eval.json` | `aggregate.overall.si_sdr_improvement_db.mean = 4.669528410946277` |
| One-shift Demucs overall estimate SI-SDR mean, shown as `-2.4913` dB | PromptStem `results/demucs_babyslakh_eval.json` | `aggregate.overall.estimate_si_sdr_db.mean = -2.491343635326205` |
| One-shift Demucs mixture baseline SI-SDR mean, shown as `-7.1609` dB | PromptStem `results/demucs_babyslakh_eval.json` | `aggregate.overall.mixture_si_sdr_db.mean = -7.160872046272482` |
| One-shift drums SI-SDR improvement mean, shown as `15.8478` dB | PromptStem `results/demucs_babyslakh_eval.json` | `aggregate.by_class.drums.si_sdr_improvement_db.mean = 15.847768744985435` |
| One-shift bass SI-SDR improvement mean, shown as `7.2165` dB | PromptStem `results/demucs_babyslakh_eval.json` | `aggregate.by_class.bass.si_sdr_improvement_db.mean = 7.216507472257244` |
| One-shift piano SI-SDR improvement mean, shown as `3.6630` dB | PromptStem `results/demucs_babyslakh_eval.json` | `aggregate.by_class.piano.si_sdr_improvement_db.mean = 3.6629623322525893` |
| One-shift guitar SI-SDR improvement mean, shown as `-2.9352` dB | PromptStem `results/demucs_babyslakh_eval.json` | `aggregate.by_class.guitar.si_sdr_improvement_db.mean = -2.935226154641613` |
| One-shift other SI-SDR improvement mean, shown as `-0.4444` dB | PromptStem `results/demucs_babyslakh_eval.json` | `aggregate.by_class.other.si_sdr_improvement_db.mean = -0.4443703401222711` |
| Five-shift Demucs overall SI-SDR improvement mean, shown as `4.8736` dB | PromptStem `results/demucs_babyslakh_eval_shifts5.json` | `aggregate.overall.si_sdr_improvement_db.mean = 4.8735913959906805` |
| Five-shift versus one-shift gain, shown as `0.2041` dB | Computed from the two Demucs result JSON files above | `4.8735913959906805 - 4.669528410946277 = 0.2040629850444035` |
| BabySlakh archive size | PromptStem `data/babyslakh_audit/summary.json` | `archive_size_bytes = 882818115` |
| BabySlakh archive MD5 | PromptStem `data/babyslakh_audit/summary.json` | `archive_md5 = 311096dc2bde7d61c97e930edbfc7f78` |
| BabySlakh audited tracks | PromptStem `data/babyslakh_audit/summary.json` | `track_count = 20` |
| BabySlakh audited stems | PromptStem `data/babyslakh_audit/summary.json` | `total_stems = 209` |
| BabySlakh audited MIDI files | PromptStem `data/babyslakh_audit/summary.json` | `total_midi = 213` |
| BabySlakh train split | PromptStem `data/babyslakh_audit/summary.json` | `splits.train = 14` |
| BabySlakh validation split | PromptStem `data/babyslakh_audit/summary.json` | `splits.validation = 3` |
| BabySlakh test split | PromptStem `data/babyslakh_audit/summary.json` | `splits.test = 3` |
| BabySlakh leakage-safe split flag | PromptStem `data/babyslakh_audit/summary.json` | `split_leakage_safe_by_track_id = true` |
| Tracks with metadata/file mismatches | PromptStem `data/babyslakh_audit/summary.json` | `metadata_file_mismatches` has 12 track keys |
| AudioSep vendored commit | PromptStem `vendor/AUDIOSEP_PIN.json` | `commit = 944583f18b84589dc965de3ad77525c945334252` |
| AudioSep pipeline import failure | PromptStem `results/audiosep_check.json` | `cheap_imports.pipeline = failed:ModuleNotFoundError:No module named 'lightning'` |
| AudioSep predict import failure | PromptStem `results/audiosep_check.json` | `cheap_imports.predict = failed:ModuleNotFoundError:No module named 'cog'` |
| AudioSep checkpoint inference status | PromptStem `results/audiosep_check.json` | `checkpoint_inference = not_run_no_local_checkpoint_and_no_cheap_official_checkpoint_path_confirmed` |
| Phase 0 smoke steps | PromptStem `results/benchmark_smoke.json` | `steps = 200` |
| Phase 0 smoke steps per second | PromptStem `results/benchmark_smoke.json` | `steps_per_second = 6.037309132876955` |
| Phase 0 projected 5000-step hours | PromptStem `results/benchmark_smoke.json` | `projected_5000_step_hours = 0.2300509810447693` |
| Phase 0 projected 5000-step cost | PromptStem `results/benchmark_smoke.json` | `projected_5000_step_cost_usd_at_0.262_hr = 0.060273357033729554` |
| One-song smoke steps | PromptStem `results/overfit_one_song_smoke.json` | `steps = 20` |
| One-song smoke steps per second | PromptStem `results/overfit_one_song_smoke.json` | `steps_per_second = 4.738214277947748` |
| One-song smoke track | PromptStem `results/overfit_one_song_smoke.json` | `one_track = Track00001` |

## Inventory Notes

- PatternForge plans/status reviewed: `README.md`, `STATUS.md`, `docs/research/RESEARCH_PLAN.md`, `docs/research_idea_list.md`, `docs/blog/2026-07-10-patternforge-v0.1.0.md`.
- PromptStem plans/status reviewed: `README.md`, `RESEARCH_PLAN.md`, `STATUS.md`, `GO_NO_GO.md`.
- PromptStem result artifacts reviewed: `results/audiosep_check.json`, `results/benchmark_smoke.json`, `results/overfit_one_song_smoke.json`, `results/demucs_babyslakh_eval.json`, `results/demucs_babyslakh_eval_shifts5.json`, `data/babyslakh_audit/summary.json`, and Demucs log tails.
- Recent PatternForge commits reviewed: `2ac2922`, `2df8efc`, `e8e114e`, `9e266a5`, `aa16f57`, `d776a24`, `c132612`, `1bece6c`.
- Recent PromptStem commits reviewed: `36bd9c8`, `12fdf74`, `b32a240`, `caa4aa6`.
- Running jobs/processes reviewed with `ps` and `results/*.pid`. Demucs PID files were not running. A dataset download process was active at review time; its command details are intentionally not copied here because they included network location details not needed for the public post.

## Negative Results and Absences

- Guitar and other SI-SDR improvements were negative in the one-shift Demucs evaluation.
- Five-shift Demucs improved the overall mean by only `0.2040629850444035` dB over one shift in the current synthetic held-out evaluation.
- BabySlakh is synthetic rendered MIDI, so these metrics are not real-world separation evidence.
- The BabySlakh audit found missing WAV metadata and file mismatches.
- AudioSep checkpoint inference has not run.
- No real-world separation/transcription result artifact was found.
- No controlled user-study evidence was found.

## Checklist

- [x] Traceability: every quantitative claim in the post is listed in the source ledger or is a section/date/count imposed by the requested document structure.
- [x] Coverage: plans, statuses, result directories, recent commits, PID files, process list, and existing blog convention were inventoried.
- [x] Goals categorized: every track's **Feeds** line names paper, platform, other, or competition plus a concrete consumer; benchmark use is written as other - benchmark.
- [x] Future tracks: planned or next-step time estimates are included in every track.
- [x] First principles: terms such as source separation, transcription, leakage-safe split, active learning, and RL are explained inline.
- [x] Honesty: negative results and missing evidence are stated in the TL;DR and body.
- [x] Dependency map: all ten tracks appear in the numbered dependency map.
- [x] No secrets / anonymity leaks: no sensitive network identifiers or access material are included.
- [x] Repo convention: the post follows the existing `docs/blog` convention with a Markdown title and `Date:` line rather than Jekyll front matter.
