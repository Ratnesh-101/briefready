# BriefReady Documentation & Claims Consistency Audit

**Scope:** Read-only verification of `README.md`, `docs/SUBMISSION.md`, `CHANGES.md`, `docs/ARCHITECTURE.md`, `docs/QA_REPORT.md`, `docs/EXCLUSIONS_AUDIT.md`, `docs/screenshots/*`, and `eval/*.md` / `eval/study-d-raw.json` against the actual codebase (`src/`, `api/`, `qa/`, `eval/`) and test/typecheck runs.  
**Commands executed:** `npm test` (`35` test files passed, `454` tests passed), `npx tsc -b` (exit code `0`).

---

## Findings (Ranked by Impact on a Judge)

### 1. [HIGH] Study D evaluation figures in `README.md`, `docs/SUBMISSION.md`, and `eval/study-d-comparison.md` contradict `eval/study-d-results.md` and `eval/study-d-raw.json` on disk

- **Locations:**
  - `README.md:206, 245-247`
  - `docs/SUBMISSION.md:118, 155-157`
  - `eval/study-d-comparison.md:3, 31-33, 43-46, 58, 65-68`
  - Ground truth on disk: `eval/study-d-results.md:3, 19-34, 41, 43, 47, 56, 87-91` and `eval/study-d-raw.json:3, 68-235`
- **Evidence:**
  `eval/study-d-results.md:3` and `eval/study-d-raw.json:3` were generated at `2026-12-11T06:38:04.762Z`, whereas `eval/study-d-comparison.md:3` still cites an earlier run timestamp (`2026-12-11T06:32:15.266Z`), and `README.md` + `docs/SUBMISSION.md` repeat that earlier run's numbers:
  - **Extracted (`C + U`) / Missing:** Docs report **`2.35/9`** (`141/540`; `97` Confirmed, `44` Unclear, `399` Missing = `6.65/9`, run totals `44–49`). Files on disk record **`2.37/9`** (`142/540`; **`90`** Confirmed, **`52`** Unclear, **`398`** Missing = `6.63/9`, run totals `46–48`: Run #1 `30/18/132`, Run #2 `31/17/132`, Run #3 `29/17/134`).
  - **Questions per request:** Docs report **`5.15`** mean (`103.00`/run, range `99–106`, run means `4.95–5.30`, total `309`). Files on disk record **`5.32`** mean (**`106.33`** /run, range **`106–107`**, run means **`5.30–5.35`**, total **`319`**).
  - **Verifier downgrades (`Confirmed → Unclear`):** Docs report **`0.75`** /req (`15.00`/run, range `12–20`, total `45`, per-item `0–8`). Files on disk record **`0.80`** /req (**`16.00`** /run, range **`13–19`**, total **`48`**, per-item **`0–6`**).
  - **Contradicted per-run/per-item examples in `eval/study-d-comparison.md:65-68`:** Claims `Confirmed` varied `30 / 36 / 31`, `Unclear` `14 / 13 / 17`, questions `104 / 99 / 106` (`5.20 / 4.95 / 5.30`), downgrades `20 / 12 / 13`, `R04` had `8` downgrades in Run #1 (`1–8`), `R02` questions `4–5`, `R08` questions `3–4`, `R17` downgrades `0–1`, and `R03` (#2, #3) `content_provider` downgrades (`"brand colours"` vs. `"product/service idea"`). In `eval/study-d-results.md` on disk, `Confirmed` is `30 / 31 / 29`, `Unclear` is `18 / 17 / 17`, questions are `106 / 106 / 107`, downgrades are `19 / 13 / 16`, `R04` downgrades are `[6, 1, 3]` (range `1–6`), `R02` questions `[5, 5, 5]`, `R08` questions `[5, 5, 5]`, `R17` downgrades `[0, 0, 0]`, and `R03` has no `content_provider` downgrades (`eval/study-d-results.md:87-88`).
- **Minimal suggested fix:** Regenerate `eval/study-d-comparison.md` from `eval/study-d-results.md` / `eval/study-d-raw.json` (`2026-12-11T06:38:04.762Z`) and update the matching summary numbers in `README.md:206, 245-247` and `docs/SUBMISSION.md:118, 155-157`.

---

### 2. [HIGH] Live-model evaluation tables and stability percentages in `README.md`, `docs/SUBMISSION.md`, and `CHANGES.md` contradict `eval/live-results.md` on disk

- **Locations:**
  - `README.md:199, 207-208, 210-237`
  - `docs/SUBMISSION.md:109, 111, 119-147, 200`
  - `CHANGES.md:41`
  - Ground truth on disk: `eval/live-results.md:1-41`, `eval/live-trace.md:1-172`, `eval/results.md:16`
- **Evidence:**
  - `README.md:199, 210-237` and `docs/SUBMISSION.md:111, 122-147` present tables titled as `eval/live-results.md` (`2026-12-10`) with **`LIVE_RUNS=3`**, **`0/15` failed runs**, **`4.2/10`** avg checklist decisions covered, **`74.2%`** mean stability, and per-request counts (`clothing-boutique`: `7C/1U/0E`, `87.5%`; `gym-hinglish`: `4C/2U/1E`, `3/10` covered, `50.0%`; `architect-portfolio`: `4C/1U/1E`, `100.0%`; `bakery`: `46.2%`; `coaching-classes`: `87.5%`).
  - However, `eval/live-results.md` on disk (dated **`2026-12-11`**) records a **`LIVE_RUNS: 1`** run with **`0/5` failed runs**, **`4.4/10`** avg checklist decisions covered, **`100.0%`** mean stability, `clothing-boutique` **`6C/1U/0E`**, `gym-hinglish` **`3C/4U/1E`** (**`4/10`** covered), and `architect-portfolio` **`4C/1U/2E`** (matching `eval/live-trace.md:81-172`).
  - `CHANGES.md:41` states: *"Note: `eval/results.md` currently on disk shows `Live stability: not run (no key)`, so the measured 3-run stability figures from the live session are not present in `eval/results.md` on disk."* This note is doubly stale: `eval/results.md:16` now points to `eval/live-results.md` (`not run (no key)` was removed), and `eval/live-results.md` on disk was overwritten by a `LIVE_RUNS=1` run.
- **Minimal suggested fix:** Either run `LIVE_RUNS=3 npm run eval` once with live credentials so `eval/live-results.md` on disk reflects a 3-run session (and avoid overwriting it with `LIVE_RUNS=1`), or update `README.md`, `docs/SUBMISSION.md`, and `CHANGES.md` to cite the committed `2026-12-11` (`LIVE_RUNS=1`, `4.4/10`) snapshot accurately.

---

### 3. [HIGH] Claimed test count (`391`) is stale against `npm test` (`454` tests / `35` files), and `docs/QA_REPORT.md` still shows pre-fix failing tests

- **Locations:**
  - `README.md:183`
  - `docs/SUBMISSION.md:173`
  - `docs/QA_REPORT.md:1-78`
- **Evidence:**
  - `README.md:183` and `docs/SUBMISSION.md:173` report **`391`** unit, property, and QA tests.
  - Running `npm test` in this audit executes **`35` test files** and **`454` tests** (`454 passed`, `0 failed`).
  - `docs/QA_REPORT.md:8-19, 73-76` still reports the 2026-12-10 pre-fix snapshot (`24` test files, `246` tests: `232` passed, `14` expected fail via `it.fails` across `QA-01`–`QA-08`), with stale line references (`src/core/mask.ts:23-24`, `src/core/normalise.ts:86-101`, `src/App.tsx:48`, `eval/eval.test.ts:8`) and a reference to removed `src/index.css` (`docs/QA_REPORT.md:63`). Inspection of `qa/mask.test.ts`, `qa/pipeline-e2e.test.ts`, `qa/verifier-props.test.ts`, `qa/replyparser.test.ts`, `qa/spread.test.ts`, and `eval/eval.test.ts:15` confirms all `QA-01`–`QA-08` fixes landed and zero `it.fails` remain. (While `docs/SUBMISSION.md:171` labels the QA snapshot as `"prior to fixes & redesign"`, `docs/QA_REPORT.md` itself has no resolution note.)
- **Minimal suggested fix:** Update `391` to `454` (`35` test files) in `README.md:183` and `docs/SUBMISSION.md:173`, and add a short status note at the top of `docs/QA_REPORT.md` stating `QA-01`–`QA-08` are all resolved (`454/454` passing).

---

### 4. [MED] `docs/ARCHITECTURE.md` (linked from `README.md:70`) is severely out of date and contradicts `README.md`, `docs/SUBMISSION.md`, and the code

- **Locations:**
  - `README.md:70`
  - `docs/ARCHITECTURE.md:15-83`
- **Evidence:**
  - **Masking (`docs/ARCHITECTURE.md:17-18, 61`):** Claims `maskPersonalInfo` only replaces `email -> [email], url -> [link], upi -> [upi], phone -> [phone]`, omitting Indian IDs/financial numbers (`gstin`, `pan`, `ifsc`, `account`, `aadhaar`, `pin` in `src/core/mask.ts`) and omitting `src/core/maskNames.ts` (`[name]`, `[address]`, `[private]`).
  - **Rate limiter & health (`docs/ARCHITECTURE.md:23, 54`):** States `api/_lib/ratelimit.ts` is an *"In-memory sliding-window rate limiter... Resets per serverless instance"*, omitting `checkRateAsync()` + Upstash Redis REST (`api/_lib/ratelimit.ts:52-136`) and omitting `api/health.ts` / `api/_lib/health.ts` (contradicting `README.md:169-173, 256`).
  - **OpenAI & pipeline (`docs/ARCHITECTURE.md:24-37, 50-53, 63`):** States `api/analyse.ts` calls `callOpenAI()` (now `callOpenAIMultiPass()` in `api/analyse.ts:71`), omits `src/core/exclusions.ts` (`detectExclusions`), omits `src/core/spread.ts` (`orderQuestionsBySpread`), and claims `findDates()` only supports `chrono-node + aaj / agle hafte` (omitting `parso` and `agle mahine` in `src/core/rules.ts:400, 406`).
  - **UI & eval (`docs/ARCHITECTURE.md:73-74, 78-83`):** Attributes all state to `src/App.tsx` (now modularized into `src/state/persistence.ts`, `src/hooks/useBriefState.ts`, `src/hooks/useAnalysis.ts`), lists unused `ChecklistView.tsx` while omitting `SpreadDrawer.tsx`, `SpreadPanel.tsx`, `Toast.tsx`, and `layout/*`, and omits `eval/live-results.md`, `eval/live-trace.md`, `LIVE_RUNS`, and `eval/studyd.test.ts` / `eval/study-d-results.md`.
- **Minimal suggested fix:** Bring `docs/ARCHITECTURE.md` in sync with `README.md` and current `api/`, `src/`, and `eval/` modules.

---

### 5. [MED] `docs/screenshots/` captures are from an earlier UI build and visibly contradict the live landing and footer copy

- **Locations:**
  - `README.md:7`
  - `docs/SUBMISSION.md:232-241`
  - `docs/screenshots/01-landing-light-desktop.png`, `05-estimate-drawer-desktop.png`, `06-rules-only-fallback-desktop.png`, `07-results-light-phone.png`, `08-landing-dark-phone.png`
  - Current UI code: `src/components/layout/RequestInput.tsx:174, 223-235`, `src/components/layout/SiteFooter.tsx:32-34`
- **Evidence:**
  - `01-landing-light-desktop.png` and `08-landing-dark-phone.png` show `"Contacts are masked before sending"` and lack the `"Watch a 60-second demo"` button (`RequestInput.tsx:174, 232` now show `"Contacts, names, and addresses are masked before sending"` and `"Watch a 60-second demo"`).
  - `01`, `06`, `07`, and `08` show footer text `"Remove client names before pasting."` instead of current `SiteFooter.tsx:32-34` (`"Contacts, IDs, names, and addresses are masked in the browser by rules (best effort, user-controlled in the preview)."`). A judge opening the live site cold after viewing the screenshots sees contradictory privacy claims on the landing page.
  - Additionally, `05-estimate-drawer-desktop.png` captures `SpreadDrawer` with `Off` selected, showing an empty white drawer body rather than the active preset range bar and rate fields.
- **Minimal suggested fix:** Re-capture `docs/screenshots/01`–`08` against the current production build (selecting a rate preset such as `Mid-level` in `05-estimate-drawer-desktop.png`).

---

### 6. [MED] `eval/results.md` on disk is stale (`eval/stimuli.json` listed as `not present`), and `hasExplicitNegationCue()` skips Hinglish negation

- **Locations:**
  - `eval/results.md:3, 14`
  - `eval/stimuli.json:1-142`
  - `eval/eval.test.ts:202-207`
  - `eval/live-results.md:39` vs. `eval/live-trace.md:121`
- **Evidence:**
  - `eval/results.md:14` (dated `2026-12-10`) says `| Optional stimuli | eval/stimuli.json | not present | n/a | Add 20 real requests later |`, even though `eval/stimuli.json` (20 Study D requests) is committed in the repo. Running `npm run eval` today overwrites that row with `20 requests (rules-only)` and appends section `1b`.
  - In `eval/eval.test.ts:202-207`, `hasExplicitNegationCue()` checks `hasNegationBefore()` (English cues) but not `hasHindiNegation()`. Consequently, `eval/live-results.md:39` reports `Negation Exclusion: n/a` for `gym-hinglish` even though `eval/live-trace.md:121` records `budget` with `SubLabel: excluded` under Hinglish negation (`"Budget zyada nahi hai"`).
- **Minimal suggested fix:** Run `npm run eval` offline to refresh `eval/results.md`, and either include `hasHindiNegation` in `hasExplicitNegationCue()` or label the column specifically as English negation tracking.

---

### 7. [LOW] `LoadingProgress` claims 4 live progressive stages, but `useAnalysis.ts` batches stages synchronously so only `"AI proposing points"` renders

- **Locations:**
  - `README.md:21`
  - `docs/SUBMISSION.md:23`
  - `CHANGES.md:18`
  - `src/hooks/useAnalysis.ts:621-653, 697-730`
- **Evidence:**
  - `docs/SUBMISSION.md:23` and `CHANGES.md:18` claim `LoadingProgress` *"displays four live stages (`Masked` -> `Rules checked` -> `AI proposing points` -> `Code verifying`) tied to `useAnalysis`"*.
  - In `src/hooks/useAnalysis.ts:622-624`, `setProgressStage("masked")`, `setProgressStage("rules")`, and `setProgressStage("ai")` execute synchronously back-to-back before React renders, and at `639-652` `setProgressStage("verifying")` is immediately followed synchronously by `setIsLoading(false)` and `setProgressStage("idle")`. React batches both sets of updates, so only stage 3 (`"ai"`) is ever rendered while loading.
- **Minimal suggested fix:** Update the docs to describe it as a 4-step status view shown during analysis (`Masked` and `Rules checked` marked done while `AI proposing points` runs), rather than 4 live stage transitions.

---

### 8. [LOW] Minor editorial / dead-reference inconsistencies across docs

- **Locations:**
  - `README.md:108, 124` — Section headings `Reply Parser (Improvement 2)` and `Scope Spread (Improvement 3, Optional)` leave `Improvement 1` unexplained to a cold reader.
  - `CHANGES.md:5` — Leftover placeholder bullet `- (none yet)` appears at the top of a 42-line change log.
  - `docs/SUBMISSION.md:189` and `CHANGES.md:24` — Claim `"proven pixel-identical by screenshot comparison (20/23 identical, 3 within 1 pixel)"`, which has no supporting script or output artifact in the repository for a judge to verify.
  - `index.html:8` — Page `<title>` is lowercase `briefready` while all UI headers and docs use `BriefReady`.
  - `src/components/ChecklistView.tsx:1-39` — Unused legacy component still exists in `src/components/` and is still cited in `docs/ARCHITECTURE.md:74`.
- **Minimal suggested fix:** Remove `- (none yet)` in `CHANGES.md:5`, drop internal `Improvement 2`/`3` labels in `README.md`, remove or note `ChecklistView.tsx`, and remove or substantiate the `20/23` pixel-comparison figure.

---

## Verification of Specific Audit Checks

1. **Three Round 3 Proposals (`docs/SUBMISSION.md:222-226`):** Verified **none** of the three proposals are already implemented in code:
   - *Proposal 1 (Editable point & quote correction with live `verify()` re-check):* `PointsPane.tsx` only allows toggling `Confirmed`/`Unclear` with an override reason; `OriginalPane.tsx` only selects highlights; `BriefEditor.tsx` only edits plain string lines without re-running `verify()`.
   - *Proposal 2 (Multi-project templates & broader regional languages):* `CHECKLIST_DECISIONS` (`src/core/checklist.ts:8-19`), `OPTIONS` (`src/core/questions.ts:8-44`), and `spread.ts` (`src/core/spread.ts`) are hardcoded to website builds in INR, and `rules.ts` only covers English and Hinglish.
   - *Proposal 3 (Client-approval export):* Only plain text / Markdown copy (`brief.ts`) and `localStorage` (`persistence.ts`) exist; no PDF export, shareable link, or approval state exists.
2. **Plan-vs-Delivery Honesty (`CHANGES.md`, `docs/SUBMISSION.md` §(f)):** Verified accurate for Vite 6 pinning (`package.json:27, 30`), rule fixes (`src/core/rules.ts`), Scope Spread `1.75d` / `3.75–5.25d` worked example (`src/core/spread.ts`), `detectExclusions()` routed through `verify()` (`src/pipeline.ts:416-425`), Vercel-only `/api/analyse` (`api/analyse.ts`), two-pass extraction (`api/_lib/openai.ts`), Indian ID/financial masking (`src/core/mask.ts`), name/address masking (`src/core/maskNames.ts`), `EXCLUSIONS_AUDIT.md` (`59/59` + `7/7` Hinglish), and `api/health.ts`.
3. **Simulated Eval & Core Constants:** `eval/results.md` simulated AI numbers (`Requests (5)` avg `4.4/10`, `Tricky (25)` `25/25`, `Reply parser (38)` `38/38`, `0` Invented-Confirmed), `VAGUE_TERMS` (`44` cues in `src/core/rules.ts:8-54`), `CHECKLIST_DECISIONS` (`10`), `OPTIONS` (`7` items, max `6`), `MAX_REQUEST_CHARS` (`6000`), rate limit (`15` req / `10` min), package versions/licenses (`package.json`, `LICENSE`), and relative links in `README.md` / `docs/SUBMISSION.md` all match the code.

---

## Top 5 Findings by Judge Impact

1. **[HIGH]** Study D metrics in `README.md:206, 245-247`, `docs/SUBMISSION.md:118, 155-157`, and `eval/study-d-comparison.md:3, 31-33, 43-46, 58, 65-68` (`2.35/9`, `5.15` questions, `0.75` downgrades, `R04` `1–8`, etc.) contradict the committed `eval/study-d-results.md` and `eval/study-d-raw.json` (`2.37/9`, `5.32` questions, `0.80` downgrades, `R04` `1–6`) because they cite an older `06:32:15Z` run.
2. **[HIGH]** Live-model results and stability numbers in `README.md:199, 207-237` and `docs/SUBMISSION.md:111, 119-147` (`LIVE_RUNS=3`, `4.2/10`, `74.2%` mean stability) contradict `eval/live-results.md` on disk (`LIVE_RUNS=1`, `4.4/10`, `100.0%` stability), and `CHANGES.md:41` contains a stale note claiming `eval/results.md` says `not run (no key)`.
3. **[HIGH]** `README.md:183` and `docs/SUBMISSION.md:173` report **`391`** tests while `npm test` actually passes **`454` tests across `35` files**, and `docs/QA_REPORT.md` still shows the pre-fix `246`-test (`14` failing) snapshot with obsolete line numbers and `src/index.css`.
4. **[MED]** `docs/ARCHITECTURE.md` (linked from `README.md:70`) omits `maskNames.ts`, Indian ID masking, `callOpenAIMultiPass()`, Upstash Redis rate limiting (`checkRateAsync()`), `api/health.ts`, `exclusions.ts`, `spread.ts`, and `eval/study-d-*`, directly contradicting `README.md` and `docs/SUBMISSION.md`.
5. **[MED]** `docs/screenshots/01`, `06`, `07`, and `08` show pre-hardening UI copy (`"Contacts are masked before sending"`, `"Remove client names before pasting."`, no `"Watch a 60-second demo"` button) that contradicts the live app (`RequestInput.tsx:174, 232`, `SiteFooter.tsx:32-34`), and `05` shows an unpopulated `Off` estimate drawer.
