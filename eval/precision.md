# Visible-row Confirmed precision and recall

## Gold set and method

[`gold.json`](gold.json) covers 20 Study D requests by 9 scored decisions (180 request/decision cells). Across the 20 requests it labels 30 cells confirmed, 10 unclear, and 140 missing; 17 cells are marked borderline (3 of them, R07 features, R08 pages and R13 content_provider, after two AI second opinions disagreed with the owner's 14 Dec adjudication; R08 pages matches the system's output in all 6 runs). Provenance: **drafted and reviewed by AI; not yet reviewed by a human**. The requested corrections for R07, R08, R02, R03, and R13 are recorded and asserted in `eval/precision.test.ts`.

The stored and later live files each contain three runs of the same 20 requests. Each `(request, decision, run)` is one observation. Only visible checklist rows are scored; `notApplicable` rows are excluded. Precision is true Confirmed / all predicted Confirmed. Recall is true Confirmed / all gold Confirmed. This is status-level agreement; it does not score quote accuracy or the distinction between unclear and missing. Percentages below are truncated to one decimal place.

**Before** is the pipeline at [`cc323b9`](../), re-run offline on the same raw AI points and the corrected gold set. **After** is the current pipeline, also offline. The fixes were selected after examining the stored run, so the stored result is in-sample. The later live run was collected after the accuracy changes and is still scored against the same AI-drafted gold set; it is not a human-reviewed or held-out evaluation. The live data captures 60 analyses on 20 distinct prompts, not 60 independent client scenarios.

## Results

Each run file has 447 visible decision rows across its 60 analyses; rows not applicable to a project type are excluded (since `24c31b1`, 30 more rows are hidden on non-website requests).

| Run file | Before precision | Before recall | After precision | After recall |
|---|---:|---:|---:|---:|
| Stored (`study-d-raw.json`) | 92.5% (62/67) | 86.1% (62/72) | **100.0% (67/67)** | **97.1% (67/69)** |
| Latest live (`study-d-live-raw.json`, 2026-12-14 15:17 UTC) | 88.8% (56/63) | 77.7% (56/72) | **100.0% (69/69)** | **100.0% (69/69)** |

Under the alternative AI-second-opinion reading (R07 features and R08 pages Confirmed, R13 content_provider Unclear), recall is **93.0% (67/72)** stored and **95.8% (69/72)** live, with precision unchanged at **100.0% (67/67)** stored and **100.0% (69/69)** live; at the current code only R08 pages moves the result (and R08 agreed with the system's output in all 6 runs), because R07 features and R13 content_provider are not shown for those project types.

| Decision | Stored after precision | Stored after recall | Latest live after precision | Latest live after recall |
|---|---:|---:|---:|---:|
| Pages | 100.0% (5/5) | 83.3% (5/6) | 100.0% (6/6) | 100.0% (6/6) |
| Features | 100.0% (33/33) | 100.0% (33/33) | 100.0% (33/33) | 100.0% (33/33) |
| Deadline | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) |
| Budget | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) |
| Content provider | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) |
| Revisions | n/a | n/a | n/a | n/a |
| Hosting/domain | 100.0% (14/14) | 93.3% (14/15) | 100.0% (15/15) | 100.0% (15/15) |
| Maintenance | n/a | n/a | n/a | n/a |
| Payment terms | n/a | n/a | n/a | n/a |

After excluding the 17 borderline gold cells, stored and latest live precision/recall are both 100.0% (57/57) / 100.0% (57/57). Under the alternative reading of R07 features, R08 pages (Confirmed) and R13 content_provider (Unclear), precision is unchanged and recall is 93.0% (67/72) stored and 95.8% (69/72) live; at the current code only R08 moves the result, because R07 features and R13 content_provider are not shown for those project types.

| Current-code cross-run flips | Any status, 9 gold decisions | Confirmed vs not, 9 decisions | Any status, 10 checklist decisions |
|---|---:|---:|---:|
| Stored run | 8/149 | 2/149 | 11/179 |
| Latest live run | 1/149 | 0/149 | 1/179 |

## CI and reproduction

`eval/precision.test.ts` gates both files at precision ≥ 0.90 and recall ≥ the measured A-stage result minus five percentage points: stored recall ≥ 0.908, live recall ≥ 0.95. It also compares every visible cell to [`status-snapshot.json`](status-snapshot.json) so status changes are reviewable.

Reproduce the tables with:

```powershell
$env:PRECISION_REPORT = "eval/precision-report.tmp.md"
npx vitest run eval/precision.test.ts -t "writes the before"
```

## Limits

- Gold is not human-reviewed; one AI annotator labelled it. The numbers measure agreement with this gold set, not independently established accuracy. One adjudicated cell (R08 pages) matches the system's output in all 6 runs and is disputed by two AI reviewers; see the sensitivity figures above.
- Only 20 distinct requests are represented; the three repeats per request are correlated.
- The stored raw AI points were used while choosing the fixes. The latest live run was collected after the accuracy changes, but the gold set is not human-reviewed and is not a held-out evaluation.
- The scored labels cover 9 decisions only; other checklist fields and quote correctness are not scored.
- The verifier’s separate `inventedConfirmed` check is an internal grounding self-check, not a substitute for this precision measure.

## Fresh baseline and holdout (Round 3)

Both checks below were run on synthetic requests; as with the gold set above, none of the data has been reviewed by a human.

**Fresh baseline.** Confirmed precision 85.7% (24/28) and recall 80.0% (24/30) on 12 synthetic requests. These numbers were measured on pre-Round 3 code and were not re-measured on the Round 3 code.

**Project-type holdout.** `eval/holdout-types.json` contains 14 synthetic requests. Provenance: **AI-drafted requests, AI-assigned labels; not human-reviewed**. The first run, on the classifier as it stood before the Round 3 changes, scored 7/14 (50%). After the keyword fallback the score was still 7/14. After the `web_app` rule the score is 10/14; that number is in-sample, because the rule's examples were paraphrased from three holdout misses (H04–H06). The cases still wrong are H07, H09, and H10 (mobile app vs website/design) and H13 (design vs mobile app).

For context: the 20 Study D labels were 20/20 where the classifier author saw the labels, and the 12 fresh requests scored 10/12 (83%) before this round; the keyword fallback then fixed F09 and F12, so that set is in-sample now.

A real out-of-sample, human-labelled evaluation would need requests drafted and project-type labels assigned by people who did not build or tune the classifier, with the labels fixed before the classifier is run on those requests.

**Second holdout** (`eval/holdout-types-2.json`, 16 AI-drafted requests, AI-assigned labels, not human-reviewed): first run 14/16 (87.5%) before any change; after the classifier change 16/16 and 11/14 on the first holdout, both in-sample because their misses guided the change.
