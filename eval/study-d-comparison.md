# Study D Comparison: Round 1 Chatbot vs. BriefReady

Generated on 2026-12-11 from [`eval/study-d-results.md`](study-d-results.md) and [`eval/study-d-raw.json`](study-d-raw.json) (`2026-12-11T13:31:54.914Z`).

Study D is the set of 20 client requests from the Round 1 study, adapted from public freelance listings (`eval/stimuli.json`), each run 3 times on BriefReady.

This document separates the **Chatbot (Round 1 study, as reported)** from **BriefReady (measured, this repo)**. The two systems use different architectures and different evaluation definitions, so these numbers are presented side by side for transparency rather than as an apples-to-apples equivalence test.

## Side-by-Side Comparison

### Chatbot (Round 1 study, as reported)

Source: Round 1 study PDF (same 20 client requests adapted from public listings).

| Setting / Metric | Reported Value | Notes |
| --- | --- | --- |
| **Plain prompt** — briefs with invented details | **20/20** | Every generated brief added unrequested details |
| **Plain prompt** — invented details per brief | **5.7** | Mean fabricated details per brief |
| **Careful prompt** — decisions covered (of 9) | **4.6–5.7** (mean range) | Decisions spontaneously addressed/covered across runs |
| **Careful prompt** — `revisions` asked | **4/60** | Across 60 runs (20 requests × 3 runs) |
| **Careful prompt** — `payment_terms` asked | **2/60** | Across 60 runs (20 requests × 3 runs) |
| **Careful prompt** — `maintenance` asked | **9/60** | Across 60 runs (20 requests × 3 runs) |

### BriefReady (measured, this repo)

Source: Live run in [`eval/study-d-results.md`](study-d-results.md) and [`eval/study-d-raw.json`](study-d-raw.json) (`gpt-6-luna`, `OPENAI_PASSES=2`, `STUDY_D_RUNS=3`, `20` stimuli in [`eval/stimuli.json`](stimuli.json), `60` total runs).

| Metric | Measured Value | Range Across Runs / Items | Notes |
| --- | --- | --- | --- |
| **Failed runs** | **0/60** (`0.00/20` per run) | `0/20` per run | Zero API, timeout, or JSON parse failures |
| **Invented `Confirmed` points** | **0** total (`0.00` per run / `0.00` per request) | `0` per run; `0` per item | Target `0`; measured by the verifier's own grounding functions (`inventedConfirmed`), so this is an internal-consistency check |
| **Decisions covered (of 9)** | **9.00/9** mean (`180.00/180` per run; `540/540` total) | `9/9` (`180/180`) in all 3 runs; `9/9` per item | Counts `confirmed`, `unclear`, or `missing` on the fixed checklist (`not_checked` = `0`). The checklist tracks all nine and shows gaps as `Missing`; see the extracted figure below |
| **Decisions actually extracted (`C + U` of 9)** | **2.42/9** mean (`145/540` total; `48.33/180` per run) | Run totals `47`, `51`, `47` of `180`; per-item `1–4` of `9` | Breakdown across 60 runs: `94` `Confirmed`, `51` `Unclear`, `395` `Missing` (`6.58/9` mean) |
| **Questions per request** | **5.23** mean (`104.67` per run; `314` total) | Run means `5.20–5.30` (`104–106` per run); per-item `3–6` | Capped at 6 questions (`buildQuestions(..., max = 6)`) |
| **Verifier downgrades (`Confirmed → Unclear`)** | **0.62** per request (`12.33` per run; `37` total) | Run totals `10`, `16`, `11`; per-request run counts `0–9` | `Verifier Dropped` = **0** across all 60 runs (`0.00` mean). `two statements disagree` fired twice (both `pages`, R04, run #2) |
| **Follow-up questions asked for `maintenance` / `payment_terms`** | **0/60** (`maintenance`), **0/60** (`payment_terms`) | `0` in all runs | Not in `OPTIONS` / `QUESTION_PRIORITY` (`src/core/questions.ts`); surfaced only as `Missing` on checklist/brief |

### Combined Summary Table

| Dimension | Chatbot (Round 1 study, as reported) | BriefReady (measured, this repo) |
| --- | --- | --- |
| **Tool & pipeline** | General-purpose chatbot (plain / careful prompt) | `gpt-6-luna` (`OPENAI_PASSES=2`) proposal + deterministic verifier (`src/core/verifier.ts`) + fixed checklist/question builder |
| **Stimuli** | 20 requests adapted from public listings | Same 20 requests ([`eval/stimuli.json`](stimuli.json)), 3 runs each (`60` runs) |
| **Invented claims / details** | Plain prompt: **20/20** briefs invented details (**5.7**/brief); careful prompt total not reported in summary | **0** `inventedConfirmed` across **60/60** runs (`0.00` mean): an internal-consistency check using the verifier's own grounding functions (`findInOriginal`, `valueInSpans`). It is a different metric from the Round 1 count (see Method Differences) |
| **Decisions (of 9)** | Careful prompt: mean **4.6–5.7** of 9 (spontaneously covered) | **2.42/9** extracted as `Confirmed` or `Unclear` (145/540 slots; 6.58/9 flagged `Missing`). The checklist tracks all 9 decisions (gaps shown as `Missing`), so its coverage reads 9.00/9 |
| **Questions per request** | Not reported as a per-request mean in summary | **5.23** mean (run means **5.20–5.30**, per-item **3–6**, total **314** across 60 runs) |
| **`revisions` / `payment_terms` / `maintenance` asked** | Careful prompt: `revisions` **4/60**, `payment_terms` **2/60**, `maintenance` **9/60** | `payment_terms` **0/60**, `maintenance` **0/60** (neither has a question in `src/core/questions.ts`); `revisions` is in `QUESTION_PRIORITY` |
| **Verifier downgrades** | n/a (no deterministic verifier) | **0.62** per request (**12.33** per run, run totals **10–16**; **37** total; **0** dropped) |
| **Failed runs** | Not reported in summary | **0/60** (**0.00/20** per run) |

## Method Differences (Honest Reading)

1. **Different tools and workflows:** The Round 1 baseline measured a general-purpose chatbot generating prose briefs and follow-up questions directly from prompts. BriefReady separates AI extraction (`api/_lib/openai.ts`, `gpt-6-luna`, 2 parallel passes) from deterministic verification (`src/core/verifier.ts`), a fixed 10-decision checklist (`src/core/checklist.ts`), and a rule-based question generator (`src/core/questions.ts`).
2. **Same 20 requests, different inputs/outputs:** Both evaluations used the same 20 client messages adapted from public listings (`R01`–`R20` / `J01`–`J20` in [`eval/stimuli.json`](stimuli.json)). However, BriefReady outputs a structured brief plus checklist rows and up to 6 multiple-choice WhatsApp questions, whereas the Round 1 chatbot produced unconstrained chat responses.
3. **`inventedConfirmed` is not the same metric as chatbot "invented details":**
   - In BriefReady, `inventedConfirmed` checks whether any point marked `Confirmed` lacks a grounded quote in the client message or fails `valueInSpans()` / specificity checks (`0/60`). It reuses the verifier's own grounding functions (`findInOriginal()`, `valueInSpans()`), so it measures internal consistency. It does not catch semantic misreads that pass those checks, for example `content_provider: "menu"` from "our menu".
   - In the Round 1 study, "invented details" (`20/20` briefs, `5.7`/brief on the plain prompt) measured unrequested project assumptions invented in free-form chatbot prose. Achieving `0` `inventedConfirmed` shows the deterministic quote-grounding gate works as designed, not that BriefReady's metric is identical to the Round 1 human/prose audit.
4. **"Decisions covered of 9" measures different things:**
   - The extracted figure, `2.42/9` (145/540 slots), is the one to compare with the Round 1 chatbot's `4.6–5.7` of `9`, which measured how many of the 9 topics the chatbot spontaneously brought up. The checklist tracks all 9 Study D decisions whenever AI runs (`aiAvailable: true`), so its coverage figure is `9.00/9` (`180/180` per run), because `confirmed`, `unclear` and `missing` all count as covered (only `not_checked` is excluded). The 395/540 `Missing` slots are gaps that the checklist shows, not coverage.
5. **No equivalence claims and no rounding in our favour:** All BriefReady figures are reported to two decimal places directly from [`eval/study-d-raw.json`](study-d-raw.json) (`5.23` questions/request, `0.62` downgrades/request, `12.33` downgrades/run, `104.67` questions/run, `2.42` extracted decisions/request, `6.58` missing decisions/request). Exact values: 2.42 = 145/60 = 2.417; 0.62 = 37/60 = 0.617.

## Weaknesses Shown by the Data

1. **Follow-up questions never ask about `maintenance` or `payment_terms` (0/60):**
   - Although `maintenance` and `payment_terms` appear on BriefReady's checklist and brief (`Missing` / `Open questions`), `OPTIONS` and `QUESTION_PRIORITY` in [`src/core/questions.ts`](../src/core/questions.ts) only cover 7 decisions (`pages`, `features`, `content_provider`, `budget`, `revisions`, `hosting_domain`, `deadline`) and `buildQuestions()` caps output at `max = 6`. As a result, BriefReady **never** asks the client about `maintenance` (`0/60`) or `payment_terms` (`0/60`) in its generated WhatsApp follow-up message. This holds even on requests that emitted only 3–5 questions (`R01`, `R02`, `R04`, `R05`, `R08`, `R14`, `R15`, `R19`), which trail the Round 1 careful-prompt chatbot (`9/60` and `2/60`) on those two decisions. `deadline` (priority #7) is omitted whenever all 6 higher-priority items are `missing` or `unclear`.
2. **Run-to-run variability ("flaky" extractions, downgrades, and question counts):**
   - On identical inputs across the 3 runs, total `Confirmed` decisions varied (`31` / `32` / `31`), `Unclear` varied (`16` / `19` / `16`), `Missing` varied (`133` / `129` / `133`), total questions varied (`106` / `104` / `104`, mean `5.30` / `5.20` / `5.20`), and verifier downgrades varied (`10` in Run #1, `16` in Run #2, `11` in Run #3).
   - At the per-request level, extracted decision counts (`C + U`) varied across runs on **11/20** requests (`R01`, `R02`, `R03`, `R08`, `R10`, `R11`, `R13`, `R15`, `R18`, `R19`, `R20`), question counts varied on **6/20** requests (`R03`: `5–6`, `R04`: `3–4`, `R09`: `5–6`, `R14`: `4–5`, `R15`: `4–5`, `R18`: `5–6`), and downgrade counts varied on **5/20** requests (`R04`: `1–9`, `R02`, `R08`, `R13`, `R16`: `0–1`).
3. **Low initial extraction recall on sparse or non-website requests (`395/540` `Missing`):**
   - Across the 60 runs, only `2.42/9` (`145/540`) Study D decisions were extracted as `Confirmed` or `Unclear` (`1.00/9` on `R06`, `R12`, `R16`, `R17`; `1.33/9` on `R10`, `R13`, `R20`), leaving `6.58/9` (`395/540`) flagged as `Missing`.
   - Meanwhile, the verifier issued `37` downgrades across the 60 runs: `15` `design_style` `"vague style words"`; `8` `deadline` `"no concrete date given"`; `7` `pages` `"no page count or page list given"`; `3` `budget` `"no amount given"`; `2` `pages` `"two statements disagree"` (both on `R04`, run #2); `1` `features` `"hedged wording"`; and `1` `content_provider` `"value goes beyond the quote"`.
   - Post-audit verifier fixes in [`src/core/verifier.ts`](../src/core/verifier.ts) now catch request-to-freelancer `"timeline"` / `"milestone timeline"` proposals (`R01` #2/#3, `R02` #1–#3, `R03` #1/#3), downgrading them to `Unclear` (`no concrete date given`) instead of confirming them. The `two statements disagree` downgrades are new in this run: the earlier zero (`0/60`) no longer holds, and they are a known false-positive risk to review.
4. **Website-only checklist and INR question catalogue on non-website requests:**
   - Seven of the 20 stimuli in [`eval/stimuli.json`](stimuli.json) are not website builds (`R07` `web_app`; `R12`, `R13`, `R14` `mobile_app`; `R15`, `R16`, `R20` `design`), and some are international (e.g., `R18`), yet BriefReady applies website-specific checklist decisions (`"Pages / size"`, `"Hosting and domain"`) and questions (`"How many pages?"`, `"How should people order or pay?"`, INR `₹` budget tiers) across all 20.
5. **Literal grounding vs. semantic intent outside explicit specificity rules:**
   - Although concrete-date / request-to-freelancer checks (`deadline`), concrete-amount checks (`budget`), and vague-word checks (`design_style`) enforce specificity on those decisions, `valueInSpans()` still checks word/number containment rather than full semantic intent for decisions without dedicated specificity rules. A value such as `content_provider: "menu"` from "our menu" is grounded and passes this check.
