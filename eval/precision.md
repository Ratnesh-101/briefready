# Offline Confirmed precision and recall (Study D, B7/B8)

**Gold set provenance: drafted and reviewed by AI; not yet reviewed by a human.**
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
| pages | 100.0% (8/8) | 66.6% (8/12) | 100.0% (5/5) | 41.6% (5/12) |
| features | 86.8% (33/38) | 64.7% (33/51) | 88.5% (31/35) | 60.7% (31/51) |
| deadline | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) |
| budget | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) | 100.0% (3/3) |
| content_provider | 38.0% (8/21) | 88.8% (8/9) | 88.8% (8/9) | 88.8% (8/9) |
| revisions | 0.0% (0/3) | n/a (0/0) | n/a (0/0) | n/a (0/0) |
| hosting_domain | 100.0% (14/14) | 93.3% (14/15) | 100.0% (14/14) | 93.3% (14/15) |
| maintenance | n/a (0/0) | n/a (0/0) | n/a (0/0) | n/a (0/0) |
| payment_terms | 0.0% (0/1) | n/a (0/0) | n/a (0/0) | n/a (0/0) |
| **All (pooled)** | **76.5% (72/94)** | **75.0% (72/96)** | **93.0% (67/72)** | **69.7% (67/96)** |
| All, borderline gold cells excluded | 83.1% (64/77) | 82.0% (64/78) | 98.3% (59/60) | 75.6% (59/78) |

History of "after" on this same set:

| Code | Precision | Recall |
|---|---|---|
| `2142775` (category gates B2/B3) | 88.4% (46/52) | 47.9% (46/96) |
| + tech-only gate (B7) | 90.1% (46/51) | 47.9% (46/96) |
| + recall fixes (B8, current) | 93.0% (67/72) | 69.7% (67/96) |

## Fixes made on this set (all in-sample)

**B7, precision.** HEAD `2142775` was at 88.4%, below the 0.9 CI floor. Of its 6 false positives, one was a genuine defect: R20 features "CSS, HTML5, JS, jQuery, Illustrator, Dreamweaver", a list of only technologies or tools, which is platform under the prompt's own definitions. Fixed generally (`isTechOnly` gate), giving 90.1% (46/51). The tech-name list is a general list of languages, frameworks and tools, but entries such as "illustrator" and "dreamweaver" were most likely added after seeing R20; they are kept because they are real web tools, and removing them would reopen that error. The other false positives (R10 phases and qualities, R18 a goal, R03 borderline) were not changed: no rule was found that would not be fitting to the labels.

**B8, recall.** The gates had cut recall from 75.0% to 47.9%. Error analysis of the false negatives found these general causes, each fixed with a regression test (`src/core/verifier.gates.test.ts`, `src/core/checklist.test.ts`):

| Cause | Fix | Cells it explains |
|---|---|---|
| A `features` decision showed Unclear when one item had vague wording ("easy CMS", "basic SEO") even if other items were clearly confirmed | `features` (a list of independent items) is Confirmed when a confirmed item exists and every open item is capped only for vague wording. The vague items stay unclear points and stay in Open questions. Hedged items, items the AI marked open, and conflicts still keep it Unclear | R01 r2, R02, R04, R08 r2 features |
| A whole comma-listed value was capped because one item in it was vague | A comma-listed `features` value with a vague word is split into one point per item | R02 r1 |
| A quote ending its sentence ("I'll provide the branding and copy.") was judged together with the next sentence ("Please share your ... sites you've built") and treated as a request to the freelancer | The sentence check no longer extends past a quote's own full stop | R01 content_provider |
| "Pages: Home, About, Services, ..." was not recognised as a page list | A labelled list of two or more names counts; so does an explicit single-page site | R09 pages |
| "we can add our own content" named no supplier verb | "our/my own content/text/copy/photos" names the client as supplier | R05 content_provider |

Kept on purpose (specified behaviour): vague values stay capped at Unclear at point level (R01 "fast, modern UI" stays FN), and "About page" alone is not a page count or list (R08 pages stays FN, 3 cells).

Judged but with no effect on this set: "balance on launch" was Unclear only because the payment gate had no event cue; payments tied to a project event and deposits now count (regression expectation changed, logged in `CHANGES.md`). The "native X speaker" rule caught audience descriptions; it now needs a cue that it describes who does the work. A quote and value repeated under `other` and a specific decision (R17 "builds trust") is now dropped from `other`.

**Not changed, needs a product decision:** hedged items ("maybe a blog later") still keep `features` Unclear. Also relaxing that measured 93.6% (74/79) precision and 77.0% (74/96) recall on this set, but in the bakery demo it would remove the ordering question ("Maybe a blog later" next to "order cakes"), so it was not done.

Because these fixes were chosen after looking at errors on this same set, **93.0% and 69.7% are in-sample figures, not held-out measures.**

Remaining false negatives (29): R16 (7 cells: 6 with no AI point, 1 "value goes beyond the quote"), R08 pages (3, lone "About page", specified), R07/R12/R11 r2/R13 r2 features (8, a point the AI itself marked open, e.g. "Core features aren't fixed yet"), R03/R09 r1/R13 r1/R14 r1/R14 r3 features (7, a hedged item; R14 r3 has only the hedged point), R01 features (2, all items vague), R03 r2 hosting_domain (1, filed under content_provider), R04 r2 pages (1, borderline). Remaining false positives (5): R10 features x3 (borderline), R18 r2 features, R03 r2 content_provider (borderline).

## Live run on the current pipeline (out-of-sample for the verifier fixes)

[`study-d-live-raw.json`](study-d-live-raw.json) holds a second, later live run of the same 20 requests x 3 runs (`gpt-6-luna`, 2 passes, current prompt; see [`study-d-live-results.md`](study-d-live-results.md)). Its stored `rawAiPoints` were re-run offline through the final B8 verifier, scored against the same gold with the same pooled rules. No API calls. **These outputs were not looked at or used when choosing the B7/B8 fixes**, so for the verifier they are out-of-sample; the gold set is the same, still AI-reviewed only, and the prompt changed between the two runs, so this is not a clean held-out test of the whole system.

| Decision | Live precision | Live recall |
|---|---|---|
| pages | 100.0% (3/3) | 25.0% (3/12) |
| features | 86.1% (31/36) | 60.7% (31/51) |
| deadline | 100.0% (6/6) | 100.0% (6/6) |
| budget | 100.0% (3/3) | 100.0% (3/3) |
| content_provider | 75.0% (3/4) | 33.3% (3/9) |
| revisions | n/a (0/0) | n/a (0/0) |
| hosting_domain | 100.0% (15/15) | 100.0% (15/15) |
| maintenance | n/a (0/0) | n/a (0/0) |
| payment_terms | n/a (0/0) | n/a (0/0) |
| **All (pooled)** | **91.0% (61/67)** | **63.5% (61/96)** |
| All, borderline gold cells excluded | 94.2% (49/52) | 62.8% (49/78) |

Live is lower than the in-sample figures (93.0% / 69.7%), as expected for fixes chosen on the original run. Its 6 false positives are R10 features x2 (borderline), R18 features x3 (gold missing) and R03 content_provider x1 (borderline).

**Cross-run flips.** Unit: one (request, decision) cell, all 3 runs of that request re-run offline through the current code. A cell flips when its 3 runs do not all get the same checklist status (`confirmed` / `unclear` / `missing`). Gold is not used for this count.

| Runs (current code) | Any status flip, 9 gold decisions | Confirmed vs not Confirmed flip, 9 gold decisions | Any status flip, 10 checklist decisions (9 + `design_style`) |
|---|---|---|---|
| original run (`study-d-raw.json`) | 18/180 | 10/180 | 19/200 |
| live run (`study-d-live-raw.json`) | 9/180 | 8/180 | 9/200 |

The last column is the 20 x 10 count; on the original run it gives 19/200, the figure reported for that run. The "Confirmed vs not" column counts only flips that can move precision or recall.

Reproduce: the same `PRECISION_REPORT` command writes the live tables and the live error list.

## CI test

`eval/precision.test.ts` runs as part of `npm test` and fails if pooled Confirmed precision drops below 0.9 (`CONFIRMED_PRECISION_FLOOR`). It also checks that every gold quote is a verbatim substring and that the provenance line is unchanged. Gold must not be edited to make it pass.

## Limits

- One AI annotator, no human review, no inter-annotator agreement. 12 of 180 gold cells are borderline; the row "borderline excluded" shows how much they move the figure.
- Small n: 72 predicted Confirmed cells, from only 20 distinct requests; the 3 runs of one request are strongly correlated, so the effective sample is much smaller than 72.
- In-sample: the gold set was used to choose the fixes above.
- Status-level only; quote correctness is not scored, and `unclear` vs `missing` is not scored.
- The 9 Study D decisions only; `design_style`, `platform`, `deliverable` and `other` are not scored.
- The AI points are fixed (recorded 2026-12-11); a new prompt or model can change both numbers.

## Secondary: self-consistency check

"0 invented Confirmed in 60 runs" remains a **self-consistency check**: it reuses the verifier's own grounding functions to confirm each Confirmed quote is in the request. It is not a precision measure.
