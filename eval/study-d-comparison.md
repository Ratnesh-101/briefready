# Study D Comparison: Round 1 Chatbot vs. BriefReady

Generated on 2026-12-11 from [`eval/study-d-results.md`](study-d-results.md) and [`eval/study-d-raw.json`](study-d-raw.json) (`2026-12-11T06:32:15.266Z`).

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
| **Invented `Confirmed` points** | **0** total (`0.00` per run / `0.00` per request) | `0` per run; `0` per item | Target `0`; measured by verifier grounding (`inventedConfirmed`) |
| **Decisions covered (of 9)** | **9.00/9** mean (`180.00/180` per run; `540/540` total) | `9/9` (`180/180`) in all 3 runs; `9/9` per item | Counts `confirmed`, `unclear`, or `missing` on the fixed checklist (`not_checked` = `0`); see caveat below |
| **Decisions actually extracted (`C + U` of 9)** | **2.35/9** mean (`141/540` total; `47.00/180` per run) | Run totals `44–49` of `180`; per-item `1–4` of `9` | Breakdown across 60 runs: `97` `Confirmed`, `44` `Unclear`, `399` `Missing` (`6.65/9` mean) |
| **Questions per request** | **5.15** mean (`103.00` per run; `309` total) | Run means `4.95–5.30` (`99–106` per run); per-item `3–6` | Capped at 6 questions (`buildQuestions(..., max = 6)`) |
| **Verifier downgrades (`Confirmed → Unclear`)** | **0.75** per request (`15.00` per run; `45` total) | Run means `0.60–1.00` (`12–20` per run); per-item `0–8` | `Verifier Dropped` = **0** across all 60 runs (`0.00` mean) |
| **Follow-up questions asked for `maintenance` / `payment_terms`** | **0/60** (`maintenance`), **0/60** (`payment_terms`) | `0` in all runs | Not in `OPTIONS` / `QUESTION_PRIORITY` (`src/core/questions.ts`); surfaced only as `Missing` on checklist/brief |

### Combined Summary Table

| Dimension | Chatbot (Round 1 study, as reported) | BriefReady (measured, this repo) |
| --- | --- | --- |
| **Tool & pipeline** | General-purpose chatbot (plain / careful prompt) | `gpt-6-luna` (`OPENAI_PASSES=2`) proposal + deterministic verifier (`src/core/verifier.ts`) + fixed checklist/question builder |
| **Stimuli** | 20 requests adapted from public listings | Same 20 requests ([`eval/stimuli.json`](stimuli.json)), 3 runs each (`60` runs) |
| **Invented claims / details** | Plain prompt: **20/20** briefs invented details (**5.7**/brief); careful prompt total not reported in summary | **0** `inventedConfirmed` across **60/60** runs (`0.00` mean) — *different metric; see Method Differences* |
| **Decisions covered (of 9)** | Careful prompt: mean **4.6–5.7** of 9 | **9.00/9** mean (range **9/9** across all 3 runs) via fixed checklist; **2.35/9** mean extracted as `Confirmed`/`Unclear` (**6.65/9** flagged `Missing`) |
| **Questions per request** | Not reported as a per-request mean in summary | **5.15** mean (run means **4.95–5.30**, per-item **3–6**, total **309** across 60 runs) |
| **`revisions` / `payment_terms` / `maintenance` asked** | Careful prompt: `revisions` **4/60**, `payment_terms` **2/60**, `maintenance` **9/60** | `payment_terms` **0/60**, `maintenance` **0/60** (neither has a question in `src/core/questions.ts`); `revisions` is in `QUESTION_PRIORITY` |
| **Verifier downgrades** | n/a (no deterministic verifier) | **0.75** per request (**15.00** per run, range **12–20**; **45** total; **0** dropped) |
| **Failed runs** | Not reported in summary | **0/60** (**0.00/20** per run) |

## Method Differences (Honest Reading)

1. **Different tools and workflows:** The Round 1 baseline measured a general-purpose chatbot generating prose briefs and follow-up questions directly from prompts. BriefReady separates AI extraction (`api/_lib/openai.ts`, `gpt-6-luna`, 2 parallel passes) from deterministic verification (`src/core/verifier.ts`), a fixed 10-decision checklist (`src/core/checklist.ts`), and a rule-based question generator (`src/core/questions.ts`).
2. **Same 20 requests, different inputs/outputs:** Both evaluations used the same 20 client messages adapted from public listings (`R01`–`R20` / `J01`–`J20` in [`eval/stimuli.json`](stimuli.json)). However, BriefReady outputs a structured brief plus checklist rows and up to 6 multiple-choice WhatsApp questions, whereas the Round 1 chatbot produced unconstrained chat responses.
3. **`inventedConfirmed` is not the same metric as chatbot "invented details":**
   - In BriefReady, `inventedConfirmed` checks whether any point marked `Confirmed` lacks a grounded quote in the client message or fails `valueInSpans()` / specificity checks (`0/60`).
   - In the Round 1 study, "invented details" (`20/20` briefs, `5.7`/brief on the plain prompt) measured unrequested project assumptions invented in free-form chatbot prose. Achieving `0` `inventedConfirmed` shows the deterministic quote-grounding gate works as designed, not that BriefReady's metric is identical to the Round 1 human/prose audit.
4. **"Decisions covered of 9" measures different things:**
   - BriefReady scores `9.00/9` (`180/180` in all 3 runs) because its fixed checklist tracks all 9 Study D decisions whenever AI runs (`aiAvailable: true`), and `confirmed`, `unclear`, and `missing` all count as covered (only `not_checked` is excluded). That guarantees explicit visibility of gaps (`399/540` `Missing` slots across the 60 runs), whereas the Round 1 chatbot's `4.6–5.7` of `9` measured how many of the 9 topics the chatbot spontaneously brought up.
5. **No equivalence claims and no rounding in our favour:** All BriefReady figures are reported to two decimal places directly from [`eval/study-d-raw.json`](study-d-raw.json) (`5.15` questions/request, `0.75` downgrades/request, `15.00` downgrades/run, `103.00` questions/run).

## Weaknesses Shown by the Data

1. **Follow-up questions never ask about `maintenance` or `payment_terms` (0/60):**
   - Although `maintenance` and `payment_terms` appear on BriefReady's checklist and brief (`Missing` / `Open questions`), `OPTIONS` and `QUESTION_PRIORITY` in [`src/core/questions.ts`](../src/core/questions.ts) only cover 7 decisions (`pages`, `features`, `content_provider`, `budget`, `revisions`, `hosting_domain`, `deadline`) and `buildQuestions()` caps output at `max = 6`. As a result, BriefReady **never** asks the client about `maintenance` (`0/60`) or `payment_terms` (`0/60`) in its generated WhatsApp follow-up message—even trailing the Round 1 careful-prompt chatbot (`9/60` and `2/60`) on those two decisions—and `deadline` (priority #7) is omitted whenever all 6 higher-priority items are `missing` or `unclear`.
2. **Run-to-run variability ("flaky" extractions, downgrades, and question counts):**
   - On identical inputs across the 3 runs, total `Confirmed` decisions varied (`30` / `36` / `31`), `Unclear` varied (`14` / `13` / `17`), total questions varied (`104` / `99` / `106`, mean `5.20` / `4.95` / `5.30`), and verifier downgrades varied (`20` in Run #1, `12` in Run #2, `13` in Run #3).
   - At the per-request level, extracted decision counts (`C + U`) varied across runs on 11/20 requests (`R01`, `R02`, `R03`, `R08`, `R09`, `R10`, `R11`, `R13`, `R14`, `R15`, `R18`), question counts varied on 7/20 requests (`R02`: `4–5`, `R03`: `4–5`, `R04`: `3–4`, `R08`: `3–4`, `R09`: `5–6`, `R14`: `4–5`, `R15`: `4–5`), and downgrade counts varied on 6/20 requests (`R03`: `2–3`, `R04`: `1–8`, `R09`: `1–2`, `R15`: `2–5`, `R16`: `0–1`, `R17`: `0–1`).
3. **False-positive `Conflict` downgrades from split/overlapping extractions:**
   - Because `gpt-6-luna` (with 2-pass union merge) sometimes proposes multiple overlapping snippets for a single-value decision, `markConflicts()` downgrades non-contradictory statements as `"two statements disagree"`: e.g., `R03` (#1) `design_style` (`"brand colours"` vs. `"mobile-first"`), `R03` (#2, #3) `content_provider` (`"brand colours"` vs. `"product/service idea"`), `R04` (#1, #3) `content_provider` (`"300+ words"`, `"business information"`, `"services"`, `"scope"`, `"benefits"`, etc.—producing `8` downgrades in `R04` Run #1), and `R15` (#1, #2) `design_style` (`"colour and mono"` vs. `"blue"`).
4. **Literal grounding does not prevent semantic mis-mapping:**
   - Grounding verifies that `value` words appear in the quote, not that the client is making a commitment rather than asking a question. For example, in `R01` Run #1 ([`eval/study-d-raw.json`](study-d-raw.json)), `"Please share your approach, stack, timeline and 2-3 sites you've built."` produced `deadline: "timeline"` marked `Confirmed` because `"timeline"` appeared verbatim in the quote.
5. **Website-only checklist and INR question catalogue on non-website requests:**
   - Seven of the 20 stimuli in [`eval/stimuli.json`](stimuli.json) are not website builds (`R07` `web_app`; `R12`, `R13`, `R14` `mobile_app`; `R15`, `R16`, `R20` `design`), and some are international (e.g., `R18`), yet BriefReady applies website-specific questions (`"How many pages?"`, `"How should people order or pay?"`, INR `₹` budget tiers) across all 20.
