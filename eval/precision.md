# Offline Confirmed precision and recall (Study D, B7)

**Gold set provenance: drafted and reviewed by Claude (AI); not yet reviewed by a human.**
No person has checked these labels. Treat every number below as "agreement with one AI annotator", not as accuracy.

## What was measured

- **Gold:** [`gold.json`](gold.json). 20 Study D requests x 9 decisions = 180 cells, each `confirmed` / `unclear` / `missing` with a verbatim supporting quote (empty for missing). Labelled from the request text and the decision definitions in `api/_lib/prompt.ts` only, before looking at verifier output or gate code, then re-checked cell by cell in a second pass. Gold has 32 confirmed, 9 unclear and 139 missing cells; 12 cells are marked `borderline` (another status is defensible).
- **System:** the stored `rawAiPoints` in [`study-d-raw.json`](study-d-raw.json) (60 runs = 20 requests x 3 runs, `gpt-6-luna`, generated 2026-12-11) re-run offline through `runPipeline` (verifier + rules). No API calls. The checklist status per decision is compared with gold.
- **Unit:** one cell = (request, decision, run). The 3 runs are **pooled**, not majority-voted: 540 cells in total, each run counts once.
  - precision = cells the pipeline marks Confirmed that gold marks confirmed / all cells the pipeline marks Confirmed (n = the denominator).
  - recall = cells the pipeline marks Confirmed that gold marks confirmed / all gold-confirmed cells (96 = 32 x 3).
  - Status only: a Confirmed cell counts as correct if gold is confirmed for that decision, even if the pipeline cited a different quote.
- **Before** = `src/` at git commit `3d7a70e`. **After** = current code. Percentages are truncated, never rounded up.

Reproduce: `$env:PRECISION_REPORT="<file>"; npx vitest run eval/precision.test.ts` (writes this table and the error list to `<file>`).

## Results

| Decision | Before precision | Before recall | After precision | After recall |
|---|---|---|---|---|
| pages | 100.0% (8/8) | 66.6% (8/12) | 100.0% (2/2) | 16.6% (2/12) |
| features | 86.8% (33/38) | 64.7% (33/51) | 82.6% (19/23) | 37.2% (19/51) |
| deadline | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) |
| budget | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) |
| content_provider | 38.0% (8/21) | 88.8% (8/9) | 66.6% (2/3) | 22.2% (2/9) |
| revisions | 0.0% (0/3) | n/a (0/0) | n/a (0/0) | n/a (0/0) |
| hosting_domain | 100.0% (14/14) | 93.3% (14/15) | 100.0% (14/14) | 93.3% (14/15) |
| maintenance | n/a (0/0) | n/a (0/0) | n/a (0/0) | n/a (0/0) |
| payment_terms | 0.0% (0/1) | n/a (0/0) | n/a (0/0) | n/a (0/0) |
| **All (pooled)** | **76.5% (72/94)** | **75.0% (72/96)** | **90.1% (46/51)** | **47.9% (46/96)** |
| All, borderline gold cells excluded | 83.1% (64/77) | 82.0% (64/78) | 97.6% (41/42) | 52.5% (41/78) |

"After" in this table includes one extra verifier fix made during this measurement (below). **Before that fix, HEAD `2142775` measured 88.4% precision (46/52)**, recall 47.9% (46/96).

The "before" Confirmed count (94) matches the 94 Confirmed slots reported live in `study-d-results.md`, which is a sanity check that the offline re-run reproduces the stored pipeline.

## Fix made on this set (makes the figure in-sample)

HEAD `2142775` was at 88.4%, below the 0.9 CI floor. Error analysis of its 6 false positives:

| Cells | Pipeline Confirmed point | Verdict |
|---|---|---|
| R10 features, runs 1-3 | "responsive and accessible build", "testing", "launch", "handover" | Gold calls these qualities and project phases, not features. Not changed: the quality part depends on the gold rule, so a gate for it would be fitting to the labels. |
| R18 features, run 2 | "promote my new business" (a goal) | Not changed: no general rule found that would not also hit real features. |
| R03 content_provider, run 2 | "I have the domain, brand colours and ..." | Borderline gold cell. Not changed. |
| R20 features, run 2 | "CSS, HTML5, JS, jQuery, Illustrator, Dreamweaver" | **Genuine defect**: a list of only technologies or tools is platform under the prompt's own definitions. Fixed generally (`isTechOnly` gate in `src/core/verifier.ts`, regression tests in `src/core/verifier.gates.test.ts`), giving 90.1% (46/51). |

Because this fix was chosen after looking at errors on this same set, **90.1% is an in-sample figure, not a held-out measure.** It clears the 0.9 floor by one cell: one more false positive (46/52) would fail it.

## CI test

`eval/precision.test.ts` runs as part of `npm test` and fails if pooled Confirmed precision drops below 0.9 (`CONFIRMED_PRECISION_FLOOR`). It also checks that every gold quote is a verbatim substring and that the provenance line is unchanged. Gold must not be edited to make it pass.

## What the numbers say

- The gates added since `3d7a70e` raised precision (76.5% to 90.1%) mainly by cutting false Confirmed `content_provider`, `revisions` and `payment_terms`, and cut recall sharply (75.0% to 47.9%): `pages` needs two named pages or a count (gold accepts one named page), and a decision with any vague or hedged point shows as Unclear even when another point is clearly confirmed (e.g. `features` with "basic SEO").
- `maintenance` has no gold-confirmed cell and no predicted Confirmed cell, so it says nothing here; `revisions` and `payment_terms` have no gold-confirmed cell.

## Limits

- One AI annotator, no human review, no inter-annotator agreement. 12 of 180 gold cells are borderline; the row "borderline excluded" shows how much they move the figure.
- Small n: 51 predicted Confirmed cells, from only 20 distinct requests; the 3 runs of one request are strongly correlated, so the effective sample is much smaller than 51.
- In-sample: the gold set was used to choose the fix above.
- Status-level only; quote correctness is not scored, and `unclear` vs `missing` is not scored.
- The 9 Study D decisions only; `design_style`, `platform`, `deliverable` and `other` are not scored. A quote listed under two decisions (R17 "builds trust" under both `features` and `other`) is not caught: dedupe is same-decision only.
- The AI points are fixed (recorded 2026-12-11); a new prompt or model can change both numbers.

## Secondary: self-consistency check

"0 invented Confirmed in 60 runs" remains a **self-consistency check**: it reuses the verifier's own grounding functions to confirm each Confirmed quote is in the request. It is not a precision measure.
