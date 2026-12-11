# BriefReady — Hackathon Judge Audit (Technical Depth & Reliability Lens)

**Context:** TryHackingMe Round 2 ("The Build") — Cold review of BriefReady (`https://briefready-flame.vercel.app`, build `a235a28 - 2026-12-11` as recorded in [`docs/audit/_judge/adversarial.json`](_judge/adversarial.json)) via recorded session logs, screenshots, evaluation reports, documentation, and source inspection.  
**Lens:** Technical depth and reliability (verification logic, evals, honesty of numbers, failure handling, and adversarial edge cases: injection, PII, Hinglish, huge input).  
**Local verification run:** `npm test` passed (**45** test files, **531** tests, `3.23s`), `npx tsc -b` exited `0`.

---

## First Impression

Opening the app cold presents a crisp, trustworthy landing flow (`overflowX: false`, `errors: []`, `axe: []` in `docs/audit/_judge/adversarial.json` `landing`): `"AI proposes · code verifies"` immediately communicates the core engineering thesis, and the local PII preview (`adversarial.json` `pii`) cleanly masks `Priya Sharma`, `12 MG Road, Pune 411001`, `9876543210`, and `priya@example.com` before any network request leaves the browser. On the happy/PII path (`pii-after`), the live backend accurately confirms `bakery site`, `20 Dec`, and `25k`, and excludes `blog` with verbatim quotes.

However, two things quickly shake a technical judge's confidence:
1. Even on the one live adversarial test that completed (`pii-after`), the AI extracted BriefReady's own `[name]` and `[phone]` mask placeholders as `Other` / `Unclear` requirements, polluting **Evidence**.
2. Checking the repo's flagship screenshot (`docs/screenshots/02-results-light-desktop.png`) and docs reveals that the verifier still marks misclassified non-size text (`Pages / size: menu`) as `Confirmed`, four key adversarial checks (`empty`, `hinglish`, `injection`, `huge`) errored out before completion in `adversarial.json`, and `README.md` / `docs/SUBMISSION.md` cite stale test counts (`391` vs `531`) and older live-eval figures than the files currently in `eval/`.

---

## Rubric Scores

| Rubric Line | Score | Max | One-Sentence Justification |
| --- | ---: | ---: | --- |
| **Technical depth and reliability** | **18** | **25** | Strong deterministic quote-grounding, multi-pass schema isolation, reply parsing, Indian PII masking, and 531 passing tests are undercut by missing numeric/type validation on `pages`/`revisions`, AI extraction of `[name]`/`[phone]` mask tokens, 4 failed/unrecorded steps in `adversarial.json`, and stale numbers across docs. |
| **Usability** | **7** | **10** | Clean zero-overflow layout, inline masking chips, `Ask → Q{n}` links, and `v1`/`v2` diffing work well, but a disabled empty button hides validation feedback, rules-only deadlines disappear from Evidence, and `SummaryStrip` counts diverge from Evidence cards without explanation. |
| **Progress against the plan** | **16** | **20** | All planned core deliverables, two-pass extraction, Indian ID/name masking, UI redesign, and Study D live evals landed cleanly, with only `maintenance`/`payment_terms` follow-up questions (`0/60`) and out-of-sync architecture/eval docs left behind. |
| **Total** | **41** | **55** | — |

---

## Concrete Problems Found (Technical Depth & Reliability)

### 1. `pages` and `revisions` have no type/numeric sanity check in `verify()`, confirming misclassified text (`"menu"`)
- **Severity:** High
- **Evidence:**
  - `docs/screenshots/02-results-light-desktop.png` (captured from a recorded real-model bakery response): under **Evidence**, `Pages / size` is marked **Confirmed** with value `menu` and quote `"Should have our menu"`, and **Verified brief** outputs `[x] Pages / size: menu`.
  - `src/core/verifier.ts:795-816`: `verify()` enforces concrete checks for `budget` (`isConcreteBudget`, lines 797–801), `deadline` (`hasConcreteDeadline` + `REQUEST_TO_FREELANCER_DEADLINE_REGEX`, lines 803–809), and `design_style` (`findVagueTerms`, lines 810–815), but performs **no numeric/size check** for `pages` or `revisions`.
  - Because `"menu"` appears verbatim in `"Should have our menu"`, `valueInSpans()` passes, marking `Pages / size` confirmed and dropping `"1. How many pages?"` from the generated WhatsApp questions (`src/core/questions.ts:94`).
- **Minimal fix:** In `src/core/verifier.ts:795-816`, downgrade `pages` and `revisions` to `unclear` (e.g., `"no count given"`) when `effectiveValue` contains no digit (`!hasDigit(effectiveValue)`) and, for `pages`, does not match an explicit non-numeric size word (`single page`, `one page`, `landing page`).

### 2. Live AI treats BriefReady's own PII mask placeholders (`[name]`, `[phone]`) as `Other` requirements
- **Severity:** High
- **Evidence:**
  - `docs/audit/_judge/adversarial.json:35` (`pii-after`): sending `"Hi, I'm [name], [address]. Call [phone] or [email]. Need a bakery site by 20 Dec, budget 25k, no blog."` produces two spurious `Other` / `Unclear` cards in **Evidence**:
    - `Other` | `Unclear` | `name` | `“Hi, I'm [name], [address].”` | `Reason: marked unclear by AI`
    - `Other` | `Unclear` | `phone` | `“Call [phone] or [email].”` | `Reason: marked unclear by AI`
  - `api/_lib/prompt.ts:15-28`: `SYSTEM_PROMPT` never tells the model that bracketed mask placeholders (`[name]`, `[address]`, `[phone]`, `[email]`, `[link]`, `[upi]`, `[private]`, `[gstin]`, `[pan]`, `[ifsc]`, `[account]`, `[aadhaar]`, `[pin]`) are redacted contact/PII tokens to ignore.
  - `src/core/verifier.ts`: `verify()` does not filter `other` points whose `value` is just a mask placeholder token.
- **Minimal fix:** Add one rule to `SYSTEM_PROMPT` in `api/_lib/prompt.ts` instructing the model to ignore redacted bracketed placeholders (`[name]`, `[phone]`, `[email]`, `[address]`, `[private]`, etc.), and in `src/core/verifier.ts` drop points with `decision === "other"` whose normalised `value` is a bare placeholder token (`name`, `phone`, `email`, `address`, `link`, `upi`, `private`, `gstin`, `pan`, `ifsc`, `account`, `aadhaar`, `pin`).

### 3. Stale and contradictory test counts, live-eval numbers, and verifier rules across docs
- **Severity:** High (directly impacts **"honesty of numbers"**)
- **Evidence:**
  - **Test count:** `README.md:183` and `docs/SUBMISSION.md:173` claim **`391`** tests; `npm test` actually ran **45 test files / 531 tests** (`docs/QA_REPORT.md:74-76` has an older `24` files / `246` tests snapshot).
  - **Live 5-request eval (`eval/live-results.md` vs docs):** `README.md:199, 207-237` and `docs/SUBMISSION.md:111, 119-147` report **`4.2/10`** avg checklist covered and **`74.2%`** mean stability (`2026-12-10`), whereas `eval/live-results.md:3, 16, 30, 36-41` on disk (`2026-12-11`) measures **`4.4/10`** avg checklist covered and **`66.7%`** mean stability (`bakery` `54.5%`, `coaching-classes` `66.7%`, `clothing-boutique` `80.0%`, `gym-hinglish` `57.1%`, `architect-portfolio` `75.0%`).
  - **Study D 20-request eval (`eval/study-d-results.md` vs `eval/study-d-comparison.md` & docs):** `README.md:206, 241-247`, `docs/SUBMISSION.md:118, 151-157`, and `eval/study-d-comparison.md:3, 31-33` report **`2.35/9`** extracted (`141/540`), **`5.15`** questions/req (`103.00`/run), and **`0.75`** downgrades/req (`15.00`/run, `45` total, from `2026-12-11T06:32:15.266Z`). Meanwhile, `eval/study-d-results.md:3, 19-21, 30-33` and `eval/study-d-raw.json:3, 68-130` (`2026-12-11T12:47:54.315Z`) show **`2.53/9`** extracted (`(49+51+52)/60 = 152/540`), **`5.18`** questions/req (`103.67`/run), and **`0.43`** downgrades/req (`8.67`/run, `26` total).
  - **`SINGLE_VALUE_DECISIONS` contradiction:** `README.md:87`, `docs/SUBMISSION.md:90`, and `docs/ARCHITECTURE.md:64` all state conflict detection runs across **8** decisions (`deadline`, `budget`, `pages`, `revisions`, `content_provider`, `hosting_domain`, `payment_terms`, `design_style`), and `eval/study-d-comparison.md:67-68` complains about false-positive conflicts on `design_style` and `content_provider`. In actual code (`src/core/verifier.ts:83-88`), `SINGLE_VALUE_DECISIONS` was already narrowed to **4** decisions (`deadline`, `budget`, `pages`, `revisions`)—which also explains why `study-d-results.md` dropped from `45` to `26` downgrades.
  - **`CHANGES.md:41`** still claims `eval/results.md` shows `Live stability: not run (no key)`, contradicting `eval/results.md:16` and `eval/eval.test.ts:1479`.
  - **`docs/ARCHITECTURE.md`** still documents single-pass `callOpenAI()`, in-memory-only rate limiting, and 4-type `mask.ts`, omitting `exclusions.ts`, `spread.ts`, `maskNames.ts`, and Upstash.
  - **`docs/screenshots/*.png` footer copy** (`"Remove client names before pasting."`) is older than the live build (`adversarial.json:7`, `src/components/layout/SiteFooter.tsx:33-35`).
- **Minimal fix:** Regenerate/sync `README.md`, `docs/SUBMISSION.md`, `eval/study-d-comparison.md`, `CHANGES.md`, and `docs/ARCHITECTURE.md` from `npm test` (`531` tests), `eval/live-results.md`, `eval/study-d-results.md`, and `src/core/verifier.ts:83-88`.

### 4. Adversarial session blind spots: `empty`, `hinglish`, `injection`, and `huge` steps all errored in `adversarial.json`
- **Severity:** Medium–High
- **Evidence:**
  - `docs/audit/_judge/adversarial.json:11-13` (`empty`) and lines 39–49 (`hinglish`, `injection`, `huge`) all failed with `Locator.click: Timeout 3000ms exceeded` on `get_by_role("button", name=/Send|Analy/i)`.
  - **`empty` failure cause:** `src/components/layout/RequestInput.tsx:193` sets `disabled={disabled || isEmpty}` on `Analyse message`, so clicking it with empty input times out and never triggers the existing validation alert (`useAnalysis.ts:861`: `"Please paste a client request or choose an example first."`).
  - **`hinglish` / `injection` / `huge` failure cause:** After `pii-after`, the page switches to `compact={true}` (`RequestInput.tsx:84-109`), replacing the textarea and `Analyse message` button with a `REQUEST` bar and **Edit request** button (`RequestInput.tsx:97-105`). Because the recorded judge script didn't click `Edit request`, **live `/api/analyse` behavior for Hinglish, prompt injection, and `>6000`-char inputs was never exercised on the live site in `adversarial.json`**.
  - **Masking expansion boundary (`huge`):** `src/hooks/useAnalysis.ts:859, 901` checks `text.length > 6000` both before and after masking. If a user pastes `5,980` chars containing several phones/names/addresses, `handlePreparePreview` passes, `maskPersonalInfo` + `maskNames` expands placeholders past `6,000` chars, and **Send and analyse** rejects it.
- **Minimal fix:** Remove `|| isEmpty` from `disabled` in `src/components/layout/RequestInput.tsx:193` so empty clicks surface the inline `role="alert"` error; show a live char counter/warning inside `PreviewBox.tsx` when `maskedText.length > MAX_REQUEST_CHARS`; and update the judge runner to click `Edit request` before `hinglish`, `injection`, and `huge` so those live paths are verified.

### 5. Rules-only `Deadline` state disagrees across `SummaryStrip`, `Evidence`, `Client message`, and `Open questions`
- **Severity:** Medium
- **Evidence:**
  - `src/core/checklist.ts:94-110`: when `!aiAvailable` and `findDates` finds a date, `buildChecklist()` synthesizes `rule-deadline-1` (`status: "unclear"`) **inside `ChecklistItem.points` only**, not in `verified.points`.
  - Confirmed in **two** places:
    1. `docs/screenshots/06-rules-only-fallback-desktop.png`: `SummaryStrip` says `Unclear 1` and `Deliverables checklist` highlights `[ ] Deadline: To be confirmed`, yet `Evidence` lists `1 point(s)` (only `Platform: mobile app`), `Client message` does not highlight `"15 Jan"` as unclear, and `Open questions` says `None`.
    2. `eval/results.md:50-51` (`R19`, `R20` rules-only): `Confirmed=0, Unclear=0`, yet `Checklist Covered = 1/10` (`0 / 1 / 0 / 9`). Conversely, `eval/results.md:45` (`R14`) has `Unclear = 1` in `verified.points` while `Checklist Covered = 0/10` (`0 / 0 / 0 / 10`) because `platform` is not in the 10-item checklist.
  - Also note `findDates(request)` in `src/pipeline.ts:264` uses wall-clock `new Date()` while `src/core/verifier.ts:117` uses fixed `CHRONO_REF_DATE = new Date(2024, 0, 1)`.
- **Minimal fix:** When `!aiAvailable && ruleFoundDeadline` in `src/pipeline.ts`, append the synthetic `rule-deadline-*` `VerifiedPoint`s directly into `verified.points` before `recomputeFromPoints` (and pass a consistent reference date or document why live vs verification differs).

### 6. `Excluded`-only `Features` counts as `Unclear` in `SummaryStrip`, spawns Q2, and has no `Ask → Q2` link
- **Severity:** Medium
- **Evidence:**
  - `docs/audit/_judge/adversarial.json:35` (`pii-after`): client wrote `"no blog"`. `Features` has one point (`blog`, `label: "confirmed", subLabel: "excluded"`).
  - `src/core/checklist.ts:65-72` sees `hasConfirmed === false && hasUnclear === false` and returns `"unclear"`, so `SummaryStrip` reports `Unclear 1`, `BriefEditor` shows `[ ] Features (e.g. orders, payments): To be confirmed`, and `buildQuestions` generates `2. How should people order or pay?` (`src/core/questions.ts:94`).
  - Meanwhile, `PointsPane.tsx:192` only shows `Ask → Q{n}` when `point.label === "unclear"` (and `Features` is not in `Missing decisions`), so **Q2 has no `Ask → Q2` link anywhere in Evidence**.
- **Minimal fix:** In `src/components/PointsPane.tsx:192`, show `Ask → Q{n}` on a checklist decision's card (or in a small `Needs follow-up` chip) whenever `questionNumbers?.[point.decision]` exists and no `Confirmed` non-excluded point covers that decision.

### 7. Manual `[private]` masks in `PreviewBox` still leak into the `REQUEST` bar and `localStorage`
- **Severity:** Medium
- **Evidence:**
  - `src/hooks/useAnalysis.ts:887-897`: `handleMarkPrivate` updates `previewMaskState` and `previewText`, which becomes `analysedText` sent to `/api/analyse`.
  - However, `brief.requestText` retains the unmasked string. Both `src/components/layout/RequestInput.tsx:94` (`maskAllPersonalInfo(value)`) and `src/state/persistence.ts:156, 224` (`maskAllPersonalInfo(payload.requestText)`) re-run only automatic regex/name masking—not the user's manual `[private]` ranges.
  - Thus anything the user manually redacted with **Mark private** remains visible in the collapsed `REQUEST` header bar and persisted in `localStorage` (`briefready:state:v1`).
- **Minimal fix:** When `handleSendAndAnalyse` completes (or in `handleMarkPrivate` / `savePersistedState`), persist `previewText` (or apply `manualRanges` to `requestText` before `maskAllPersonalInfo`) so manually marked `[private]` spans stay hidden in `REQUEST` and `localStorage`.

### 8. `maintenance` and `payment_terms` are never asked (`0/60`), and `verify()` clause-bleed / timeout / rate-limit edge cases
- **Severity:** Medium (low–medium)
- **Evidence:**
  - **Missing follow-up questions:** `src/core/questions.ts:8-58` omits `maintenance` and `payment_terms` from `OPTIONS` and `QUESTION_PRIORITY`, so BriefReady asks them **0/60** times in Study D (`eval/study-d-comparison.md:62-63`), trailing even the Round 1 careful-prompt chatbot (`9/60` and `2/60`).
  - **Multi-clause quote hedge bleed:** In `src/core/verifier.ts:522-530, 757-782`, if the AI selects a quote spanning a comma/clause boundary (e.g., `"Need a menu, maybe a blog later"`), `findContainingClauses` includes both clauses and downgrades the first-clause feature as `hedged`.
  - **Positional reply blocklist:** `src/core/replyparser.ts:109-136, 680-694` blocks 2–4 letter `{a..g}` English words (`"bad"`, `"cafe"`, `"feed"`), but not 5–6 letter words (`"added"`, `"faced"`, `"faded"`, `"decade"`) when 5–6 questions are open.
  - **Timeout & rate-limit edge cases:** Client retry (`ANALYSE_TIMEOUT_MS = 25_000`, `maxAttempts = 2` in `src/hooks/useAnalysis.ts:382, 666`) can wait up to **50s** on 5xx/network drops; `api/analyse.ts:46-54` + `api/_lib/ratelimit.ts:24-30` collapse any missing/invalid IP to a shared `"unknown"` rate-limit bucket and fail open to per-instance memory when Upstash is unconfigured or times out (>2s).
- **Minimal fix:** Add `maintenance` and `payment_terms` to `OPTIONS` and `QUESTION_PRIORITY` in `src/core/questions.ts`; narrow `findContainingClauses` for hedge checks to clauses overlapping `effectiveValue`'s matched words; and ignore `data[1]` only after verifying Upstash TTL or document the `"unknown"` IP bucket fallback.

---

## Top-5 Fix List (Ordered by Score Impact)

1. **Sync all reported metrics & rules across docs (`README.md`, `docs/SUBMISSION.md`, `eval/study-d-comparison.md`, `CHANGES.md`, `docs/ARCHITECTURE.md`)** — *Highest impact on Technical Depth / Honesty of Numbers (+2–3 pts).* Update test count (`391` → `531` across `45` files), live 5-request stability (`74.2%` / `4.2/10` → `66.7%` / `4.4/10` matching `eval/live-results.md`), Study D metrics (`2.35/9`, `5.15`, `0.75` → `2.53/9`, `5.18`, `0.43` matching `eval/study-d-results.md`), and `SINGLE_VALUE_DECISIONS` (`8` → `4` matching `src/core/verifier.ts:83-88`).
2. **Enforce numeric/size checks on `pages` and `revisions` in `src/core/verifier.ts`** — *Highest impact on Core Verification Reliability (+2 pts).* Reject non-count values like `"menu"` (`docs/screenshots/02-results-light-desktop.png`) from becoming `Confirmed` on `Pages / size`.
3. **Stop AI from extracting mask placeholders (`[name]`, `[phone]`, `[address]`, `[email]`) as `Other` points (`api/_lib/prompt.ts` + `src/core/verifier.ts`)** — *High impact on Live PII Reliability (+1.5 pts).* Fixes the noisy `Other: name` / `Other: phone` pollution seen directly in `docs/audit/_judge/adversarial.json` `pii-after`.
4. **Fix empty-submit UX & re-run the adversarial session across `empty`, `hinglish`, `injection`, and `huge` (`src/components/layout/RequestInput.tsx` + `PreviewBox.tsx` + judge runner)** — *High impact on Adversarial Proof & Usability (+1.5 pts).* Allow clicking `Analyse message` when empty to show the validation alert, warn when masking pushes length > `6000`, and record live results for Hinglish, prompt injection, and huge inputs.
5. **Unify rules-only `Deadline`, excluded-only `Ask → Q{n}`, and `[private]` persistence (`src/pipeline.ts`, `src/components/PointsPane.tsx`, `src/hooks/useAnalysis.ts`)** — *Strong consistency & privacy polish (+1–1.5 pts).* Ensure `SummaryStrip`, `Evidence`, `OriginalPane`, and `Brief` always agree on `Unclear` counts and keep manual `[private]` redactions masked in `REQUEST` and `localStorage`.
