# Visible-row Confirmed precision and recall

> **Internal regression baseline only; not an independent accuracy estimate.** The figures below score status agreement on a small, partly in-sample set. They do not measure whether the extracted quote supports the assigned decision.

## Gold set and method

[`gold.json`](gold.json) covers 20 Study D requests by 9 scored decisions (180 request/decision cells). Across the 20 requests it labels 30 cells confirmed, 10 unclear, and 140 missing; 17 cells are marked borderline (3 of them, R07 features, R08 pages and R13 content_provider, after two AI second opinions disagreed with the owner's 14 Dec adjudication; R08 pages matches the system's output in all 6 runs). Provenance: **AI-drafted; reviewed and accepted by Ratnesh Singh on 2026-12-18**. The requested corrections for R07, R08, R02, R03, and R13 are recorded and asserted in `eval/precision.test.ts`.

The stored and later live files each contain three runs of the same 20 requests. Each `(request, decision, run)` is one observation. Only visible checklist rows are scored; `notApplicable` rows are excluded. Precision is true Confirmed / all predicted Confirmed. Recall is true Confirmed / all gold Confirmed. This is status-level agreement; it does not score quote accuracy or the distinction between unclear and missing. Percentages below are truncated to one decimal place.

**Before** is the pipeline at [`cc323b9`](../), re-run offline on the same raw AI points and the corrected gold set. **After** is the current pipeline, also offline. The fixes were selected after examining the stored run, so the stored result is in-sample. The later live run was collected after the accuracy changes and is scored against the same owner-reviewed gold set; neither run is a held-out evaluation. The live data captures 60 analyses on 20 distinct prompts, not 60 independent client scenarios.

## Results

Each file contains 60 analyses (20 requests × 3 repeats) and 540 possible `(request, decision, repeat)` rows (20 × 9 decisions × 3). The current project-type templates mark 93 rows `notApplicable`, leaving **447 visible rows**; `status-snapshot.json` contains those 447 rows. This count is aggregate across the 60 analyses, not 447 rows in one run. The separate extraction-coverage figure of 110/540 extracted and 430/540 with no extracted point comes from the pre-template live Study D run, where the full 9-decision denominator was used. That 430/540 is not the precision denominator: precision excludes the 93 not-applicable rows. The website app checklist has 10 decisions; the Study D precision mapping scores 9 and excludes `design_style`.

| Run file | Before precision | Before recall | After precision | After recall |
|---|---:|---:|---:|---:|
| Stored (`study-d-raw.json`) | 92.5% (62/67) | 86.1% (62/72) | **100.0% (62/62)** | **89.8% (62/69)** |
| Latest live (`study-d-live-raw.json`, 2026-12-14 15:17 UTC) | 88.8% (56/63) | 77.7% (56/72) | **100.0% (66/66)** | **95.6% (66/69)** |

Under the alternative AI-second-opinion reading (R07 features and R08 pages Confirmed, R13 content_provider Unclear), recall is **86.1% (62/72)** stored and **91.6% (66/72)** live, with precision unchanged at **100.0% (62/62)** stored and **100.0% (66/66)** live. At the current code only R08 pages moves the result (and R08 agreed with the system's output in all 6 runs), because R07 features and R13 content_provider are not shown for those project types.

| Decision | Stored after precision | Stored after recall | Latest live after precision | Latest live after recall |
|---|---:|---:|---:|---:|
| Pages | 100.0% (5/5) | 83.3% (5/6) | 100.0% (6/6) | 100.0% (6/6) |
| Features | 100.0% (28/28) | 84.8% (28/33) | 100.0% (30/30) | 90.9% (30/33) |
| Deadline | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) |
| Budget | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) |
| Content provider | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) |
| Revisions | n/a | n/a | n/a | n/a |
| Hosting/domain | 100.0% (14/14) | 93.3% (14/15) | 100.0% (15/15) | 100.0% (15/15) |
| Maintenance | n/a | n/a | n/a | n/a |
| Payment terms | n/a | n/a | n/a | n/a |

After excluding the 17 borderline gold cells, stored precision/recall are 100.0% (52/52) / 91.2% (52/57); latest live precision/recall are 100.0% (54/54) / 94.7% (54/57). The stricter B3 gate lowers recall on some feature cells whose extracted values include vague modifiers; it does not change the gold labels.

| Current-code cross-run flips | Any status, 9 gold decisions | Confirmed vs not, 9 decisions | Any status, 10 checklist decisions |
|---|---:|---:|---:|
| Stored run | 9/149 | 3/149 | 10/169 |
| Latest live run | 1/149 | 0/149 | 1/169 |

## CI and reproduction

`eval/precision.test.ts` gates both files at Confirmed precision ≥ 0.90, stored recall ≥ 0.89 after the strict vague-value change, and live recall ≥ 0.95. It also compares every visible cell to [`status-snapshot.json`](status-snapshot.json) so status changes are reviewable.

Reproduce the tables with:

```powershell
$env:PRECISION_REPORT = "eval/precision-report.tmp.md"
npx vitest run eval/precision.test.ts -t "writes the before"
```

## Limits

- The gold labels were drafted by AI and reviewed/accepted by the owner, not independently adjudicated by multiple people. The numbers measure agreement with this set, not independently established accuracy. One adjudicated cell (R08 pages) matches the system's output in all 6 runs and is disputed by two AI reviewers; see the sensitivity figures above.
- Only 20 distinct requests are represented; the three repeats per request are correlated.
- The stored raw AI points were used while choosing the fixes. The gold set was reviewed by the owner, but the data remains in-sample and only covers 20 distinct requests.
- The scored labels cover 9 decisions only; other checklist fields and quote correctness are not scored.
- The verifier’s separate `inventedConfirmed` check is an internal grounding self-check, not a substitute for this precision measure.

## Fresh baseline and holdout (Round 3)

Both checks below were run on synthetic requests; as with the gold set above, none of the data has been reviewed by a human.

**Fresh baseline.** Confirmed precision 85.7% (24/28) and recall 80.0% (24/30) on 12 synthetic requests. These numbers were measured on pre-Round 3 code and were not re-measured on the Round 3 code.

**Project-type holdout.** `eval/holdout-types.json` contains 14 synthetic requests. Provenance: **AI-drafted requests, AI-assigned labels; not human-reviewed**. The first run, on the classifier as it stood before the Round 3 changes, scored 7/14 (50%). After the keyword fallback the score was still 7/14. After the `web_app` rule (examples paraphrased from H04–H06, fixing those three) the score was 10/14 (in-sample), with H07, H09, H10, and H13 still wrong. The later classifier change (first deliverable rule, Hinglish app phrases, design items) fixed H07 to reach **11/14** (in-sample), leaving H09 and H10 (mobile app vs website/design) and H13 (design vs mobile app) wrong.

For context: the 20 Study D labels were 20/20 where the classifier author saw the labels. The 12 fresh requests initially scored 10/12; after later diagnosis of F03 and F05, current code scores 12/12 on that same set. This follow-up is in-sample, not an independent result. The original F09/F12 issues were addressed earlier; current holdout misses are H09, H10 and H13 on the 14-request set, and none on the 16-request set. All auxiliary labels remain AI-authored and unreviewed by a person.

A real out-of-sample, human-labelled evaluation would need requests drafted and project-type labels assigned by people who did not build or tune the classifier, with the labels fixed before the classifier is run on those requests.

**Second holdout** (`eval/holdout-types-2.json`, 16 AI-drafted requests, AI-assigned labels, not human-reviewed): first run 14/16 (87.5%) before any change; after the classifier change 16/16 and 11/14 on the first holdout, both in-sample because their misses guided the change.
