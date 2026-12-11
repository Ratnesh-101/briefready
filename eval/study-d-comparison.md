# Study D Comparison: Round 1 Chatbot vs. BriefReady

Generated on 2026-12-11 from [`eval/study-d-results.md`](study-d-results.md) and [`eval/study-d-raw.json`](study-d-raw.json) (`2026-12-11T12:47:54.315Z`).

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
| **Decisions actually extracted (`C + U` of 9)** | **2.53/9** mean (`152/540` total; `50.67/180` per run) | Run totals `49–52` of `180`; per-item `1–4` of `9` | Breakdown across 60 runs: `101` `Confirmed`, `51` `Unclear`, `388` `Missing` (`6.47/9` mean) |
| **Questions per request** | **5.18** mean (`103.67` per run; `311` total) | Run means `5.10–5.25` (`102–105` per run); per-item `3–6` | Capped at 6 questions (`buildQuestions(..., max = 6)`) |
| **Verifier downgrades (`Confirmed → Unclear`)** | **0.43** per request (`8.67` per run; `26` total) | Run means `0.40–0.45` (`8–9` per run); per-item `0–2` | `Verifier Dropped` = **0** across all 60 runs (`0.00` mean) |
| **Follow-up questions asked for `maintenance` / `payment_terms`** | **0/60** (`maintenance`), **0/60** (`payment_terms`) | `0` in all runs | Not in `OPTIONS` / `QUESTION_PRIORITY` (`src/core/questions.ts`); surfaced only as `Missing` on checklist/brief |

### Combined Summary Table

| Dimension | Chatbot (Round 1 study, as reported) | BriefReady (measured, this repo) |
| --- | --- | --- |
| **Tool & pipeline** | General-purpose chatbot (plain / careful prompt) | `gpt-6-luna` (`OPENAI_PASSES=2`) proposal + deterministic verifier (`src/core/verifier.ts`) + fixed checklist/question builder |
| **Stimuli** | 20 requests adapted from public listings | Same 20 requests ([`eval/stimuli.json`](stimuli.json)), 3 runs each (`60` runs) |
| **Invented claims / details** | Plain prompt: **20/20** briefs invented details (**5.7**/brief); careful prompt total not reported in summary | **0** `inventedConfirmed` across **60/60** runs (`0.00` mean) — *different metric; see Method Differences* |
| **Decisions covered (of 9)** | Careful prompt: mean **4.6–5.7** of 9 | **9.00/9** mean (range **9/9** across all 3 runs) via fixed checklist; **2.53/9** mean extracted as `Confirmed`/`Unclear` (**6.47/9** flagged `Missing`) |
| **Questions per request** | Not reported as a per-request mean in summary | **5.18** mean (run means **5.10–5.25**, per-item **3–6**, total **311** across 60 runs) |
| **`revisions` / `payment_terms` / `maintenance` asked** | Careful prompt: `revisions` **4/60**, `payment_terms` **2/60**, `maintenance` **9/60** | `payment_terms` **0/60**, `maintenance` **0/60** (neither has a question in `src/core/questions.ts`); `revisions` is in `QUESTION_PRIORITY` |
| **Verifier downgrades** | n/a (no deterministic verifier) | **0.43** per request (**8.67** per run, range **8–9**; **26** total; **0** dropped) |
| **Failed runs** | Not reported in summary | **0/60** (**0.00/20** per run) |

## Method Differences (Honest Reading)

1. **Different tools and workflows:** The Round 1 baseline measured a general-purpose chatbot generating prose briefs and follow-up questions directly from prompts. BriefReady separates AI extraction (`api/_lib/openai.ts`, `gpt-6-luna`, 2 parallel passes) from deterministic verification (`src/core/verifier.ts`), a fixed 10-decision checklist (`src/core/checklist.ts`), and a rule-based question generator (`src/core/questions.ts`).
2. **Same 20 requests, different inputs/outputs:** Both evaluations used the same 20 client messages adapted from public listings (`R01`–`R20` / `J01`–`J20` in [`eval/stimuli.json`](stimuli.json)). However, BriefReady outputs a structured brief plus checklist rows and up to 6 multiple-choice WhatsApp questions, whereas the Round 1 chatbot produced unconstrained chat responses.
3. **`inventedConfirmed` is not the same metric as chatbot "invented details":**
   - In BriefReady, `inventedConfirmed` checks whether any point marked `Confirmed` lacks a grounded quote in the client message or fails `valueInSpans()` / specificity checks (`0/60`).
   - In the Round 1 study, "invented details" (`20/20` briefs, `5.7`/brief on the plain prompt) measured unrequested project assumptions invented in free-form chatbot prose. Achieving `0` `inventedConfirmed` shows the deterministic quote-grounding gate works as designed, not that BriefReady's metric is identical to the Round 1 human/prose audit.
4. **"Decisions covered of 9" measures different things:**
   - BriefReady scores `9.00/9` (`180/180` in all 3 runs) because its fixed checklist tracks all 9 Study D decisions whenever AI runs (`aiAvailable: true`), and `confirmed`, `unclear`, and `missing` all count as covered (only `not_checked` is excluded). That guarantees explicit visibility of gaps (`388/540` `Missing` slots across the 60 runs), whereas the Round 1 chatbot's `4.6–5.7` of `9` measured how many of the 9 topics the chatbot spontaneously brought up.
5. **No equivalence claims and no rounding in our favour:** All BriefReady figures are reported to two decimal places directly from [`eval/study-d-raw.json`](study-d-raw.json) (`5.18` questions/request, `0.43` downgrades/request, `8.67` downgrades/run, `103.67` questions/run, `2.53` extracted decisions/request, `6.47` missing decisions/request).

## Weaknesses Shown by the Data

1. **Follow-up questions never ask about `maintenance` or `payment_terms` (0/60):**
   - Although `maintenance` and `payment_terms` appear on BriefReady's checklist and brief (`Missing` / `Open questions`), `OPTIONS` and `QUESTION_PRIORITY` in [`src/core/questions.ts`](../src/core/questions.ts) only cover 7 decisions (`pages`, `features`, `content_provider`, `budget`, `revisions`, `hosting_domain`, `deadline`) and `buildQuestions()` caps output at `max = 6`. As a result, BriefReady **never** asks the client about `maintenance` (`0/60`) or `payment_terms` (`0/60`) in its generated WhatsApp follow-up message—even on requests that emitted only 3–5 questions (`R01`–`R05`, `R08`, `R14`, `R15`, `R19`), trailing the Round 1 careful-prompt chatbot (`9/60` and `2/60`) on those two decisions—and `deadline` (priority #7) is omitted whenever all 6 higher-priority items are `missing` or `unclear`.
2. **Run-to-run variability ("flaky" extractions, downgrades, and question counts):**
   - On identical inputs across the 3 runs, total `Confirmed` decisions varied (`31` / `36` / `34`), `Unclear` varied (`18` / `15` / `18`), `Missing` varied (`131` / `129` / `128`), total questions varied (`105` / `102` / `104`, mean `5.25` / `5.10` / `5.20`), and verifier downgrades varied (`9` in Run #1, `8` in Run #2, `9` in Run #3).
   - At the per-request level, extracted decision counts (`C + U`) varied across runs on **8/20** requests (`R01`, `R06`, `R07`, `R10`, `R11`, `R13`, `R14`, `R20`), question counts varied on **4/20** requests (`R06`: `5–6`, `R09`: `5–6`, `R14`: `4–5`, `R20`: `4–6`), and downgrade counts varied on **2/20** requests (`R01`: `1–2`, `R03`: `0–2`).
3. **Low initial extraction recall on sparse or non-website requests (`388/540` `Missing`):**
   - Across the 60 runs, only `2.53/9` (`152/540`) Study D decisions were extracted as `Confirmed` or `Unclear` (`1.00/9` on `R12`, `R16`, `R17`; `1.33/9` on `R10`, `R13`), leaving `6.47/9` (`388/540`) flagged as `Missing`.
   - Meanwhile, the verifier issued `26` downgrades across the 60 runs (`14` `design_style` `"vague style words"` across `R01`, `R04`, `R09`, `R14`, `R15`; `8` `deadline` `"no concrete date given"` across `R01`, `R02`, `R03`; `3` `budget` `"no amount given"` for `"fixed quote"` on `R15`; `1` `features` `"hedged wording"` on `R03`).
   - *Note on fixes verified in this run:* Post-audit verifier fixes in [`src/core/verifier.ts`](../src/core/verifier.ts) eliminated the earlier false-positive `Conflict` (`"two statements disagree"`) downgrades (**0/60** in this run) and now catch request-to-freelancer `"timeline"` / `"milestone timeline"` proposals (`R01` #2/#3, `R02` #1–#3, `R03` #1/#3), downgrading them to `Unclear` (`no concrete date given`) instead of confirming them.
4. **Website-only checklist and INR question catalogue on non-website requests:**
   - Seven of the 20 stimuli in [`eval/stimuli.json`](stimuli.json) are not website builds (`R07` `web_app`; `R12`, `R13`, `R14` `mobile_app`; `R15`, `R16`, `R20` `design`), and some are international (e.g., `R18`), yet BriefReady applies website-specific checklist decisions (`"Pages / size"`, `"Hosting and domain"`) and questions (`"How many pages?"`, `"How should people order or pay?"`, INR `₹` budget tiers) across all 20.
5. **Literal grounding vs. semantic intent outside explicit specificity rules:**
   - Although concrete-date / request-to-freelancer checks (`deadline`), concrete-amount checks (`budget`), and vague-word checks (`design_style`) enforce specificity on those decisions, `valueInSpans()` still checks word/number containment rather than full semantic intent for decisions without dedicated specificity rules.
