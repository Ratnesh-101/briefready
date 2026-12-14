# Visible-row Confirmed precision and recall

## Gold set and method

[`gold.json`](gold.json) covers 20 Study D requests by 9 scored decisions (180 request/decision cells). Across the 20 requests it labels 32 cells confirmed, 9 unclear, and 139 missing; 12 cells are marked borderline. Provenance: **drafted and reviewed by AI; not yet reviewed by a human**. The requested corrections for R07, R08, R02, R03, and R13 are recorded and asserted in `eval/precision.test.ts`.

The stored and later live files each contain three runs of the same 20 requests. Each `(request, decision, run)` is one observation. Only visible checklist rows are scored; `notApplicable` rows are excluded. Precision is true Confirmed / all predicted Confirmed. Recall is true Confirmed / all gold Confirmed. This is status-level agreement; it does not score quote accuracy or the distinction between unclear and missing. Percentages below are truncated to one decimal place.

**Before** is the pipeline at [`cc323b9`](../), re-run offline on the same raw AI points and the corrected gold set. **After** is the final A-stage pipeline in the working tree, also offline. The fixes were selected after examining the stored run, so the stored result is in-sample. The later live run was collected before these verifier changes; it is an offline replay of prior model outputs, not a new live run of the changed prompt.

## Results

Each run file has 486 visible decision rows across its 60 analyses.

| Run file | Before precision | Before recall | After precision | After recall |
|---|---:|---:|---:|---:|
| Stored (`study-d-raw.json`) | 92.5% (62/67) | 86.1% (62/72) | **100.0% (69/69)** | **95.8% (69/72)** |
| Later live (`study-d-live-raw.json`) | 90.0% (54/60) | 75.0% (54/72) | **97.2% (72/74)** | **100.0% (72/72)** |

| Decision | Stored after precision | Stored after recall | Later live after precision | Later live after recall |
|---|---:|---:|---:|---:|
| Pages | 100.0% (5/5) | 83.3% (5/6) | 100.0% (6/6) | 100.0% (6/6) |
| Features | 100.0% (33/33) | 100.0% (33/33) | 94.2% (33/35) | 100.0% (33/33) |
| Deadline | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) |
| Budget | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) |
| Content provider | 100.0% (8/8) | 88.8% (8/9) | 100.0% (9/9) | 100.0% (9/9) |
| Revisions | n/a | n/a | n/a | n/a |
| Hosting/domain | 100.0% (14/14) | 93.3% (14/15) | 100.0% (15/15) | 100.0% (15/15) |
| Maintenance | n/a | n/a | n/a | n/a |
| Payment terms | n/a | n/a | n/a | n/a |

After excluding borderline gold cells, stored precision/recall are 100.0% (59/59) / 98.3% (59/60); later live precision/recall are 96.7% (60/62) / 100.0% (60/60).

| Current-code cross-run flips | Any status, 9 gold decisions | Confirmed vs not, 9 decisions | Any status, 10 checklist decisions |
|---|---:|---:|---:|
| Stored run | 10/162 | 3/162 | 11/182 |
| Later live run | 3/162 | 1/162 | 3/182 |

## CI and reproduction

`eval/precision.test.ts` gates both files at precision ≥ 0.90 and recall ≥ the measured A-stage result minus five percentage points: stored recall ≥ 0.908, later-live recall ≥ 0.95. It also compares every visible cell to [`status-snapshot.json`](status-snapshot.json) so status changes are reviewable.

Reproduce the tables with:

```powershell
$env:PRECISION_REPORT = "eval/precision-report.tmp.md"
npx vitest run eval/precision.test.ts -t "writes the before"
```

## Limits

- Gold is not human-reviewed; one AI annotator labelled it. The numbers measure agreement with this gold set, not independently established accuracy.
- Only 20 distinct requests are represented; the three repeats per request are correlated.
- The stored raw AI points were used while choosing the fixes. The later live raw points predate the fixes, so this replay is useful comparison evidence but not a new held-out end-to-end run.
- The scored labels cover 9 decisions only; other checklist fields and quote correctness are not scored.
- The verifier’s separate `inventedConfirmed` check is an internal grounding self-check, not a substitute for this precision measure.
