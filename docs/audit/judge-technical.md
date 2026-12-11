# Hackathon Judge Review — Technical Depth & Reliability

**Project:** BriefReady (TryHackingMe Round 2 — The Build)  
**Reviewer Lens:** Technical Depth & Reliability (verification logic, evals, honesty of numbers, failure handling, adversarial edge cases: injection, PII, Hinglish, huge input)  
**Live Session Reviewed:** `docs/audit/_judge/adversarial.json` (`https://briefready-flame.vercel.app/`, `build 635a55c - 2026-12-11`; no `*.png` screenshots were present in `docs/audit/_judge/`)  
**Local Checks Run:** `npm test` (`45` test files passed, `531` tests passed, `0` failed); `npx tsc -b` (exited `0`)

---

## First Impression

Opening the live site cold gives a strong initial signal: the landing copy clearly frames the core guarantee (*"AI proposes · code verifies"*), local masking visibly intercepts emails, phone numbers, names, and addresses in `What will be sent` before any network call (`adversarial/pii`), and the recorded pages report `overflowX: false`, `errors: []`, and `axe: []`. However, that confidence cracks on the very first real analysis (`adversarial/pii-after`) and during adversarial probing: the live model extracted `[phone] [email]` as a `Confirmed` requirement under `Other`, `SummaryStrip` reports `Confirmed 2 · Unclear 1` directly above `Evidence` showing 4 `Confirmed` cards and 0 `Unclear` cards, and the `adversarial` session failed to complete the `empty`, `hinglish`, `injection`, and `huge` steps in the browser because of disabled/hidden action buttons.

---

## Rubric Scores

| Rubric Criterion | Score | Max | One-Sentence Justification |
| --- | ---: | ---: | --- |
| **Technical depth and reliability** | **19** | 25 | Strong deterministic verifier, local PII masking, delimiter isolation, and `531`-test suite, docked for live placeholder-as-requirement extraction, `VALUE_FILLER_WORDS` semantic loopholes, circular `inventedConfirmed` + inflated `9.00/9` framing, two-pass merge label loss, excluded `api/`/`eval/` typechecking, and incomplete live adversarial runs. |
| **Usability** | **7** | 10 | Clean 3-pane workspace with interactive masking chips and zero layout/axe errors in recorded steps, held back by contradictory checklist vs. card counts, collapsed `Edit request` flow blocking rapid re-runs, unasked `maintenance`/`payment_terms` questions (`0/60`), and non-removable `[pan]`/`[phone]` badges. |
| **Progress against the plan** | **15** | 20 | Delivered the full 6-output pipeline, Scope Spread, Indian ID/name masking, Vercel deployment, and honest `CHANGES.md` deviation log, offset by `2.53/9` actual extraction recall, `66.7%` live stability, `0/60` question gaps, stale `eval/results.md` & screenshots, and deferred `tsconfig` coverage. |
| **Total (scored lines)** | **41** | **55** | — |

---

## Concrete Problems a Real Judge Would Hit

### 1. Live AI confirms masked PII placeholders (`[phone] [email]`) as a project requirement
- **Severity:** High
- **Evidence:** `docs/audit/_judge/adversarial.json:35` (`pii-after`), `src/core/verifier.ts:712-845`, `src/core/brief.ts:95-100`, `api/_lib/prompt.ts:15-28`
- **What happens:** On `"Hi, I'm [name], [address]. Call [phone] or [email]. Need a bakery site by 20 Dec, budget 25k, no blog."`, the live model extracted `Other` -> `Confirmed` -> `value: "[phone] [email]"`, `quote: "Call [phone] or [email]."`. Because `verify()` confirms any grounded point and `buildBrief()` copies all non-excluded `confirmed` points other than `deliverable`/`deadline` into **Confirmed requirements**, the generated brief lists `[phone] [email]` as a confirmed requirement.
- **Minimal fix:** Instruct `SYSTEM_PROMPT` (`api/_lib/prompt.ts`) to ignore masked placeholders (`[phone]`, `[email]`, `[name]`, `[address]`, `[private]`, `[upi]`, etc.) and reject/drop placeholder-only `value`s in `src/core/verifier.ts` (or exclude placeholder-only `other` points from `Confirmed requirements`).

### 2. Adversarial session failed to run `empty`, `hinglish`, `injection`, and `huge` live in the browser
- **Severity:** High
- **Evidence:** `docs/audit/_judge/adversarial.json:10-13, 38-49`, `src/components/layout/RequestInput.tsx:84-110, 193`, `src/App.tsx:107-109`
- **What happens:**
  - `adversarial/empty` timed out (`Locator.click: Timeout 3000ms exceeded`) because `RequestInput.tsx:193` disables `Analyse message` (`disabled={disabled || isEmpty}`), rather than showing the friendly `emptyMessage` defined in `validateRequestInput` (`src/hooks/useAnalysis.ts:430-435`).
  - `adversarial/hinglish`, `injection`, and `huge` all timed out waiting for `Send|Analy` because after `pii-after`, `RequestInput` collapsed into `compact` mode (`RequestInput.tsx:84-110`), removing `Analyse message` until `Edit request` is clicked. As a result, **no live browser evidence exists in `docs/audit/_judge/adversarial.json` for Hinglish, prompt injection, or huge inputs**; those paths can only be assessed from source code and `eval/`.
- **Minimal fix:** Re-record the `adversarial` judge session clicking `Edit request` (or `Clear`) between submissions so `hinglish`, `injection`, and `huge` are verified live; optionally allow clicking `Analyse message` when empty to surface the inline validation prompt (or make the disabled reason explicit).

### 3. Circular `inventedConfirmed === 0` metric & misleading `9.00/9` Study D headline
- **Severity:** High
- **Evidence:** `eval/eval.test.ts:329-384`, `eval/studyd.test.ts:346-400`, `eval/study-d-results.md:19, 63`, `eval/study-d-comparison.md:30-31, 53-58, 67-68`, `README.md:207, 246`, `docs/SUBMISSION.md:120, 157`
- **What happens:**
  1. `README.md` and `docs/SUBMISSION.md` headline **`9.00/9` Study D decisions covered** (`180/180` in all 3 runs). Per `eval/study-d-results.md:63` and `eval/study-d-comparison.md:57`, a decision counts as "covered" even when its status is **`missing`** (only `not_checked` is excluded). Actual AI extraction across the 60 runs was only **`2.53/9` (`152/540`)** (`101` `Confirmed` + `51` `Unclear`), with **`6.47/9` (`388/540`)** marked `Missing`—dropping to `1.00/9` on `R12`, `R16`, and `R17`—versus `4.6–5.7/9` spontaneously addressed by the Round 1 careful-prompt chatbot.
  2. `countInventedConfirmed` (`eval/eval.test.ts:329-384`) and `countInventedConfirmedAgainstText` (`eval/studyd.test.ts:346-400`) both audit `VerifiedPoint`s by calling the **exact same `findInOriginal()` and `valueInSpans()` functions** used inside `verify()` itself. That checks internal consistency rather than ground-truth semantic precision, so semantic false-confirmations that slip past `valueInSpans()` (such as `content_provider: "menu"` from `"our menu"` in `eval/live-trace.md:20`) still score `0` `inventedConfirmed`.
- **Minimal fix:** Report **`2.53/9` extracted (`9/9` tracked on checklist)** in the `README.md` and `docs/SUBMISSION.md` summary tables rather than `9.00/9` alone, and add a small gold-labeled semantic precision/recall check in `eval/` independent of `valueInSpans()`.

### 4. `eval/results.md` on disk contradicts `README.md` and `docs/SUBMISSION.md`
- **Severity:** Medium
- **Evidence:** `eval/results.md:3, 14` vs. `README.md:197, 206` and `docs/SUBMISSION.md:110, 119`
- **What happens:** `README.md:197, 206` and `docs/SUBMISSION.md:110, 119` state that `eval/results.md` was generated `2026-12-11` and contains `Optional stimuli (20)` (`R19–R20 1/10`, `R01–R18 0/10`, `R14` has `1` unclear point). On disk, `eval/results.md:3, 14` actually says `Generated by npm run eval on 2026-12-10` and `Optional stimuli | eval/stimuli.json | not present`. (Separately, `docs/SUBMISSION.md:250-256` accurately notes all 8 `docs/screenshots/*.png` are stale from an earlier UI build.)
- **Minimal fix:** Re-run `WRITE_EVAL_RESULTS=1 npm run eval` to regenerate `eval/results.md` cleanly for `2026-12-11` with `eval/stimuli.json` present.

### 5. `valueInSpans()` + `VALUE_FILLER_WORDS` + first-occurrence grounding allow false confirmations
- **Severity:** High
- **Evidence:** `src/core/verifier.ts:92-103, 338-347, 435-455, 497-504`, `src/core/normalise.ts:403`, `eval/live-trace.md:20`
- **What happens:**
  - `VALUE_FILLER_WORDS` (`"client"`, `"customer"`, `"provides"`, `"provide"`, `"need"`, `"want"`, etc.) are skipped across all decisions whenever at least one other content word matches. Thus `{ decision: "content_provider", value: "client provides photos", quotes: ["Need photos on menu"] }` confirms `"client provides photos"` even though `"client"` and `"provides"` never appear in the quote; in `eval/live-trace.md:20`, `gpt-6-luna` extracted `content_provider: "menu"` from `"our menu"` and `verify()` confirmed it.
  - On `deadline` (`verifier.ts:435-444`), `DEADLINE_PREPOSITIONS` (`before`, `after`, `by`, `on`, `until`, `till`, `around`, `in`) are stripped from `extraWords`, so `"after 15 Jan"` confirms against `"before 15 Jan"`.
  - `findInOriginal()` (`src/core/normalise.ts:403`) uses `normReq.text.indexOf(target)`, always grounding to the **first** occurrence in the request. In `"We want a blog. Actually, skip the blog."`, a short quote `"blog"` anchors to the first sentence and misses the exclusion in the second.
- **Minimal fix:** Restrict `VALUE_FILLER_WORDS` so `"client"`/`"customer"`/`"provides"` are not ignored for `content_provider`, keep directional prepositions (`before`/`after`) checked for `deadline`, and prefer/check all matching quote spans when short quotes repeat across clauses.

### 6. Two-pass merge drops dissenting `unclear` labels, and rule exclusions are suppressed on partial overlap
- **Severity:** Medium
- **Evidence:** `api/_lib/openai.ts:114-156`, `src/pipeline.ts:392-402`
- **What happens:**
  - In `mergePassPoints()` (`api/_lib/openai.ts:114-156`), if Pass 1 returns `{ decision: "features", value: "blog", suggested_label: "confirmed", quotes: ["blog"] }` and Pass 2 returns `{ decision: "features", value: "blog", suggested_label: "unclear", quotes: ["Maybe a blog later"] }`, `isDuplicatePoint()` returns `true` (`normValue === kept.normValue`) and **discards Pass 2's `"unclear"` suggestion and hedged quote**, keeping Pass 1's `"confirmed"` label.
  - In `filterUncoveredRuleExclusions()` (`src/pipeline.ts:392-402`), a rule-detected compound exclusion (e.g., `"mobile app or live chat"`) is suppressed if *any single* stemmed word (`ruleWords.some(...)`) matches an AI point in the same clause, silently dropping `"mobile app"`.
- **Minimal fix:** In `mergePassPoints`, merge quotes and downgrade `suggested_label` to `"unclear"` if any duplicate pass marked it `"unclear"`; in `filterUncoveredRuleExclusions`, require `.every(...)` on `ruleWords` (or per-token filtering) before suppressing a rule exclusion.

### 7. Contradictory `SummaryStrip` vs. `Evidence` counts on live results
- **Severity:** Medium
- **Evidence:** `docs/audit/_judge/adversarial.json:35` (`pii-after`), `src/hooks/useBriefState.ts:248-270`, `src/core/checklist.ts:65-72`
- **What happens:** In `pii-after`, `SummaryStrip` shows `Confirmed 2 · Unclear 1 · Missing 7 · Vague 0`, while `Evidence` (`5 point(s)`) directly below displays **4** `Confirmed` badges (`Project / deliverable`, `Deadline`, `Budget`, `Other`), **1** `Excluded` badge (`Features`), and **0** `Unclear` badges. `summaryCounts` counts the 10-item `CHECKLIST_DECISIONS` (omitting `deliverable` and `other`, and counting `Excluded`-only `features` as `Unclear 1`).
- **Minimal fix:** Clarify the `SummaryStrip` labels as checklist coverage (e.g., `"Checklist: 2 confirmed · 1 excluded/unclear · 7 missing"`) or track `Excluded` separately from `Unclear`.

### 8. `api/` and `eval/` are excluded from `npx tsc -b`, and `api/analyse.ts` lacks strict `Content-Type` / HTTP status semantics
- **Severity:** Medium
- **Evidence:** `tsconfig.json:1-7`, `api/analyse.ts:56-66, 146-149`, `src/hooks/useAnalysis.ts:382, 563, 666-696`, `api/_lib/health.ts:33-100`
- **What happens:**
  - `npx tsc -b` exits `0` while skipping all serverless functions (`api/**`) and evaluation scripts (`eval/**`) because `tsconfig.json` only references `tsconfig.app.json` and `tsconfig.node.json`.
  - `api/analyse.ts:56-66` returns `true` from `hasAllowedContentType()` when `Content-Type` is omitted (a leftover concession for `qa/api.test.ts` noted in `docs/audit/fix-api.md:47`), and `api/analyse.ts:146-149` returns **HTTP `200`** `{ ok: false, error }` when OpenAI fails or is unconfigured—which breaks standard HTTP error monitoring and prevents `fetchAnalyseOnce` (`src/hooks/useAnalysis.ts:563`) from treating transient upstream `502`/`503` responses as retryable.
  - Meanwhile, if OpenAI stalls or Vercel hits `maxDuration: 30`, `fetchAnalyseWithRetry` (`useAnalysis.ts:382, 666-696`) retries once after `25_000 ms`, stalling the user up to **50 seconds** and firing **4 OpenAI calls** (`2 passes × 2 attempts`) for one click.
  - Public `GET /api/health` (`api/_lib/health.ts:33-100`) still discloses `limiter: "memory" | "upstash"` and Upstash failure metadata (`missing`, `httpStatus`, `error`) without authentication.
- **Minimal fix:** Add a `tsconfig.api.json` (`noEmit: true`) covering `api/` and `eval/` to `tsconfig.json`; avoid retrying after a full `25s` timeout; return HTTP `503` (preserving `{ ok: false, error }`) on upstream OpenAI outage; and trim public `/api/health` output to `{ ok: true }`.

### 9. Huge-input masking expansion & non-removable `[pan]`/`[phone]` false positives in `PreviewBox`
- **Severity:** Medium
- **Evidence:** `src/hooks/useAnalysis.ts:857-874, 901-908`, `src/core/mask.ts:53`, `src/components/layout/PreviewBox.tsx:163-171`, `src/components/layout/RequestInput.tsx:177`
- **What happens:**
  - `handlePreparePreview` validates `MAX_REQUEST_CHARS` (`6000`) *before* masking, whereas `handleSendAndAnalyse` validates `previewText` *after* masking (`useAnalysis.ts:859, 901`). Short 2–5 char names/URLs/PINs expand into `[name]`/`[address]`/`[link]`, so a valid `5995`-char input can pass **Analyse message** and then fail **Send and analyse** (`Message is too long`).
  - `PAN_REGEX` (`src/core/mask.ts:53`) is case-insensitive (`[a-zA-Z]{5}[0-9]{4}[a-zA-Z]`), so lowercase words like `"batch2026a"` mask to `[pan]`, and `PreviewBox.tsx:163-171` renders `maskedItems` as non-clickable badges showing only `[pan]` (`title="pan"`), with no click-to-unmask or original-value tooltip.
  - Un-cued names (e.g., `"Priya needs..."`) pass through unmasked (documented in `README.md:268`, though `RequestInput.tsx:177` still states unconditionally `"Contacts, names, and addresses are masked before sending"`).
- **Minimal fix:** Require uppercase on `PAN_REGEX` unless preceded by a `pan` cue, expose `maskedItems` as removable/inspectable chips in `PreviewBox`, validate `MAX_REQUEST_CHARS` consistently (with a masking headroom or post-mask check), and soften `RequestInput.tsx:177` to `"Contacts, likely names, and addresses..."`.

### 10. `maintenance`/`payment_terms` never asked (`0/60`), live stability is `66.7%`, and Scope Spread misreads non-INR/non-ordering inputs
- **Severity:** Medium
- **Evidence:** `src/core/questions.ts:8-58, 76`, `eval/study-d-comparison.md:34, 62-63`, `eval/live-results.md:30-41`, `src/pipeline.ts:691-851`, `eval/live-trace.md:58, 92`
- **What happens:**
  - `OPTIONS` and `QUESTION_PRIORITY` (`src/core/questions.ts:8-58`) omit `maintenance` and `payment_terms` (`0/60` asked across all Study D runs, even when total questions were only 3–4), and `deadline` at #7 is dropped whenever the top 6 items are open.
  - Live `gpt-6-luna` stability across 3 runs (`eval/live-results.md:30-41`) is **`66.7%`** (`54.5%` on `bakery`, `57.1%` on `gym-hinglish`).
  - In `src/pipeline.ts:691-851`, `parseBudgetMaxRupees()` treats `"$500"` as `₹500` and `"1.5 lakh"` as `1.5` (triggering false `below_estimate` warnings in `SpreadPanel`), `mentionsOrdering()` scans raw `request` text for `"payment"` (matching `"payment terms"` or negated `"No online payment needed"`), and `parseContentValue`/`parseHostingValue` return `null` on real live outputs like `"Text and photos"` and `"domain"` (`eval/live-trace.md:58, 92`).
- **Minimal fix:** Add `maintenance` and `payment_terms` to `OPTIONS` and `QUESTION_PRIORITY` (`src/core/questions.ts`), return `null` for non-INR currencies and scale `lakh`/`hazaar` in `parseBudgetMaxRupees()`, and ignore negated clauses / `"payment terms"` in `mentionsOrdering()`.

*(Minor note also observed: `src/hooks/useAnalysis.ts:923-925` calls `setProgressStage("masked")`, `setProgressStage("rules")`, `setProgressStage("ai")` synchronously in one frame so React batches out the first two stages, and `src/App.tsx:521` passes `resultsVisible={false}` unconditionally to `SiteHeader`, leaving `.header-steps-nav` unreachable dead code.)*

---

## Top-5 Fix List (Ordered by Score Impact)

1. **Stop confirming masked PII placeholders (`[phone] [email]`) and tighten `VALUE_FILLER_WORDS` / `deadline` preposition checks** (`api/_lib/prompt.ts:15-28`, `src/core/verifier.ts:92-103, 442-444, 749-839`, `src/core/brief.ts:95-100`) — fixes the live `pii-after` defect where masked contact tokens appear under **Confirmed requirements**, and closes semantic confirmation loopholes like `"menu"` -> `content_provider`.
2. **Make `eval/` metrics honest & consistent on disk** (`eval/results.md`, `README.md:197, 206-207`, `docs/SUBMISSION.md:110, 119-120`, `eval/eval.test.ts:329-384`, `eval/studyd.test.ts:346-400`) — replace the `9.00/9` headline with `2.53/9` extracted (`9/9` tracked), regenerate stale `eval/results.md` (`2026-12-10` -> `2026-12-11` with `stimuli.json`), add an independent gold-labeled check alongside circular `inventedConfirmed`, and re-run `adversarial` (`hinglish`, `injection`, `huge`) via `Edit request`.
3. **Preserve dissenting `"unclear"` labels in multi-pass merge & fix `filterUncoveredRuleExclusions` + `SummaryStrip` counts** (`api/_lib/openai.ts:114-156`, `src/pipeline.ts:392-402`, `src/hooks/useBriefState.ts:248-270`) — stops Pass 1 from silencing Pass 2 hedges, keeps compound rule exclusions intact, and eliminates the `Confirmed 2` vs. 4-card contradiction in `SummaryStrip`.
4. **Typecheck `api/` + `eval/` and harden timeout/status/budget handling** (`tsconfig.json`, `api/analyse.ts:146-149`, `src/hooks/useAnalysis.ts:382, 666-696`, `api/_lib/health.ts:33-100`, `src/pipeline.ts:691-851`) — catches serverless/eval TypeScript drift, prevents `50s` double-timeouts and `200` on AI errors, redacts public `/api/health`, and fixes `$500`/`lakh`/`payment terms` Scope Spread bugs.
5. **Close `maintenance`/`payment_terms` question gaps (`0/60`) and `PreviewBox` / `6000`-char edge cases** (`src/core/questions.ts:8-58`, `src/core/mask.ts:53`, `src/components/layout/PreviewBox.tsx:163-171`, `src/hooks/useAnalysis.ts:857-908`) — completes the 10-item follow-up loop, prevents lowercase `[pan]` false positives, and avoids pre-/post-mask `6000`-char length rejections.
