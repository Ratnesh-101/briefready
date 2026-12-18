# Study D Comparison: Round 1 Chatbot vs BriefReady

Study D uses the same 20 freelance-project requests adapted from public listings (`eval/stimuli.json`), each run three times. The systems and scoring are different, so these are descriptive comparisons, not an equivalence test.

## Round 1 chatbot baseline (as reported)

| Measure | Reported result |
|---|---:|
| Plain prompt briefs with invented details | 20/20 |
| Mean invented details per plain-prompt brief | 5.7 |
| Careful-prompt decisions spontaneously covered | 4.6–5.7 of 9 |
| Revisions asked | 4/60 |
| Payment terms asked | 2/60 |
| Maintenance asked | 9/60 |

## Latest BriefReady live run

Source: [`study-d-live-results.md`](study-d-live-results.md) and [`study-d-live-raw.json`](study-d-live-raw.json), generated 2026-12-14 15:17 UTC. Model `gpt-6-luna`, two extraction passes, 60 analyses, no failed runs. The prior Dec 14 live run is archived as [`study-d-live-raw-2026-12-14-prior.json`](study-d-live-raw-2026-12-14-prior.json) and [`study-d-live-results-2026-12-14-prior.md`](study-d-live-results-2026-12-14-prior.md).

| Measure | Result | Notes |
|---|---:|---|
| Decisions extracted (Confirmed + Unclear) | 110/540 = **1.83 per request** | 85 Confirmed, 25 Unclear, 430 Missing; 540 request × decision × run cells |
| Questions generated | 416 = **6.93 per request** | 20 requests × 3 runs |
| Payment terms asked | 60/60 | Main question list |
| Maintenance asked | 42/60 | 12 main list; 30 optional |
| Verifier downgrades | 120 = 2.00 per request | Confirmed → Unclear |
| Verifier drops | 22 = 0.37 per request | AI points excluded by verification |
| `inventedConfirmed` self-check | 0/60 | Reuses the verifier's own grounding checks; not an independent accuracy measure |

The latest 1.83 extracted decisions per request is below the Round 1 careful-prompt range of 4.6–5.7. BriefReady shows unanswered decisions as Missing and asks follow-up questions; the Round 1 number records topics the chatbot spontaneously covered. Their denominators and outputs differ.

## Confirmed precision against the gold set

The gold set covers 20 requests × 9 decisions, repeated across three runs. “Before” replays the stored raw AI points with the verifier at `cc323b9`; “current” replays them with the final current verifier (447 visible rows across the 60-analysis file after excluding `notApplicable` rows, not 447 rows in one run). Only visible rows are scored. Full method and per-decision tables: [`precision.md`](precision.md).

| Raw run | Before precision / recall | Current precision / recall |
|---|---:|---:|
| Stored (`study-d-raw.json`, 2026-12-11) | 92.5% (62/67) / 86.1% (62/72) | **100.0% (67/67) / 97.1% (67/69)** |
| Latest live (`study-d-live-raw.json`, 2026-12-14 15:17 UTC) | 88.8% (56/63) / 77.7% (56/72) | **100.0% (69/69) / 100.0% (69/69)** |

Under the alternative AI-second-opinion labels for the three disputed cells (R07 features and R08 pages Confirmed, R13 content_provider Unclear), recall is **93.0% (67/72)** stored and **95.8% (69/72)** live, with precision unchanged at **100.0%**; the gap is entirely R08 pages, where the owner's 14 Dec label agreed with the system's output in all 6 runs. The gold labels were drafted by AI and have not been reviewed by a human. The accuracy changes were selected using these requests, so results are in-sample. Status agreement does not score quote correctness or decisions outside the nine-item Study D mapping.

## Earlier extraction decrease

The 2026-12-11 stored run extracted 145/540 decisions (2.42/request). The prior and latest Dec 14 live runs each extracted 110/540 (1.83/request). Comparing the stored and latest live outputs at matching request and run indices, 45 cells extracted in the stored run are Missing in the latest run; 41 are labelled Missing in the AI-drafted gold set. Comparing the two Dec 14 live runs, two previously extracted cells became Missing; one is labelled Missing in the gold set. These counts describe observed model output and do not establish why it changed.

## Run-to-run variation

Current-code cross-run flips are computed from the three repetitions for each request. Among visible cells, the stored run has 10/159 any-status flips and the latest live run 1/159; Confirmed-versus-not flips are 3/159 and 0/159 respectively. For all 10 checklist decisions, including the additional `design_style` row where applicable, flips are 11/179 stored and 1/179 live. Precision and recall floors are gated in CI; the flip counts are reported, not gated.

## Limits

- Only 20 distinct requests are represented; three runs of one request are correlated.
- Gold is not human-reviewed. Its reported precision is agreement with these labels, not independent truth.
- The keyword project-kind guard changes questions and checklist rows, but per-type templates and project-specific estimate items are not implemented. Rates remain website-based in INR.
- The 0 `inventedConfirmed` result is a self-consistency check, not semantic accuracy.
- Physical iPhone/Safari testing remains pending.
