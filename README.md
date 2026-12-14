# BriefReady

BriefReady takes a messy client message (from WhatsApp, email, or call notes), masks personal contact details in the browser, extracts scope claims through an AI proposal step, and checks each claim against the client's exact words in code before generating a structured brief and follow-up questions. A point extracted from the message is marked **Confirmed** only when it is backed by a verbatim quote from the message and passes the code checks (answers to follow-up questions are a separate path, described under Reply Parser). That still does not rule out a point filed under the wrong decision; measured precision is in [`eval/precision.md`](eval/precision.md).

**Live app:** https://briefready-flame.vercel.app

**Screenshots:** 11 desktop and phone captures in [`docs/screenshots/`](docs/screenshots/) (`01-landing-light-desktop.png` through `11-reply-applied-v2-phone.png`), refreshed on 2026-12-14 against deployed build `2216d73`; see [`docs/SUBMISSION.md`](docs/SUBMISSION.md#j-screenshots).

## What It Produces (6 Outputs + Optional Scope Spread)

1. **Highlighted client message (`OriginalPane`)** — Shows the masked request text with interactive spans for `Selected`, `Confirmed`, `Unclear`, `Hedged`, `Conflict`, `Excluded`, and `Vague term` hits.
2. **Evidence & Missing decisions (`PointsPane`)** — Lists **Missing decisions** with `Ask → Q{n}` links directly into the follow-up questions bubble, followed by points that passed the code checks, each with verbatim quote(s), status badges, meta tags (`found by rules`, `Snapped`, `Overridden`, `Client reply`, `Superseded`), verification reasons, manual `Change label` + optional reason, and dropped AI suggestion count.
3. **10-item scope checklist** — Tracks 10 fixed website scope decisions (`Pages / size`, `Features (e.g. orders, payments)`, `Deadline`, `Budget`, `Who provides the content`, `Rounds of revisions`, `Hosting and domain`, `Maintenance after launch`, `Payment terms`, `Design style`) as `Confirmed`, `Unclear`, `Missing`, or `Not checked`, surfaced in `SummaryStrip`, `PointsPane`, and the **Deliverables checklist** section of `BriefEditor`.
4. **Editable brief (`BriefEditor` + `SummaryStrip`)** — The section heading reads **Verified brief** (UI text; it means the points passed the code checks, not that the brief is proven). Builds a 7-section structured brief (`Project`, `Timeline`, `Confirmed requirements`, optional `Out of scope`, `Deliverables checklist`, `Open questions`, and collapsed-by-default `Your terms`) with auto-wrapping inline editing, dashed `To be confirmed` pills, a **Copy brief** split button (`Plain text` / `Markdown`), `Show v1` / `Show v2` toggle with `Updated` badges, and `Reset edits`.
5. **WhatsApp follow-up questions (`QuestionsView`)** — Generates plain-text multiple-choice (or open-ended deadline) questions in priority order (the first 6 are the main list and the rest follow under "More questions (optional)"; after a reply, answered questions are left out and the rest keep their numbers) inside a keyboard-focusable outgoing WhatsApp-style bubble (`#DCF8C6` light / `#005C4B` dark) with `#question-{n}` targets and `Copy for WhatsApp`.
6. **Client reply parser & v2 brief update (`ReplyBox` + `Toast`)** — Parses short client replies (e.g. `1b 2a 3c`), turns unambiguous answers into confirmed `Client reply` points that update the brief to `v2`, leaves ambiguous tokens open under **Still open, not guessed** alongside **Try a sample reply**, and shows toast feedback (`ToastProvider`). The sample reply is generated from the current numbered list.
7. **Scope Spread (`SpreadDrawer` + `SpreadPanel`, optional, off by default)** — Opened via **Your estimate** in `SummaryStrip`; lets you pick `Student`, `Mid-level`, `Studio`, or `Custom rates`, estimates min–max days and fee range (`"your estimate"`), re-ranks follow-up questions by spread reduced, warns if a confirmed budget ceiling is below your estimate minimum, and is marked `"Private: never included in anything you copy."`.

### UI, Themes & Masking Preview

- **Modern light & dark UI**: Self-hosted `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` fonts, light/dark themes toggled via `ThemeToggle` in `SiteHeader` (stored in `localStorage` under `briefready:theme`, defaulting to `prefers-color-scheme`), hero landing with `"AI proposes · code verifies"` badge, example chips, **How it works** cards, trust row, a 4-step `LoadingProgress` status card (`Masked`, `Rules checked`, `AI proposing points`, `Code verifying`) alongside a 3-column workspace skeleton (`"AI proposing points"` renders while awaiting `/api/analyse`, with `"Still working..."` after `8s`), `ErrorBoundary` staged recovery around the results workspace, and a `SiteFooter` build stamp (`build <hash> - <date>`).
- **Local masking preview**: `maskPersonalInfo()` (`src/core/mask.ts`) masks emails, URLs, UPI IDs, GSTIN, PAN, IFSC, triggered bank accounts, Aadhaar, phones, and triggered PIN codes locally, and `src/core/maskNames.ts` composes with it to mask likely person names (`[name]`), street addresses, and 6-digit Indian PIN codes (`[address]`) by deterministic rules (best effort, user-controlled) before opening the editable **What will be sent** `PreviewBox` inside the prompt card with removable unmask chips and a **Mark private** (`[private]`) selection action.
- **Responsive workspace (`ResultsLayout`)**: 3 columns on wide screens (`>= 1280px`), 2 columns + collapsible `Client message` bar at `768–1279px`, and segmented tabs (`Brief`, `Message`, `Review`, `Questions`) with a sticky `MobileActionBar` on phones (`< 768px`). Results open on `Brief`.
- **Guided 60-second demo (`DemoTour`)**: Click **Take a 60-second guided tour** on the landing page to step through the full 8-step bakery workflow (trying `/api/analyse` with an `8s` timeout and falling back to a recorded real-model bakery response if unavailable or slow).

## Core Principle: "AI proposes, code verifies"

The AI model's output never becomes a Confirmed point on its own:

- The backend (`api/analyse.ts` + `api/_lib/openai.ts`, `maxDuration: 30` in `vercel.json`) receives the **masked** request inside `<<<REQUEST ... REQUEST>>>` delimiters and uses OpenAI strict JSON Schema output across parallel passes (`OPENAI_PASSES`, default `2`, clamped `1–3`, `20s` timeout per pass) so the model (`gpt-6-luna`) only proposes `{ decision, value, suggested_label, quotes, note }`.
- Deterministic TypeScript code (`src/core/verifier.ts`) is the **only** component allowed to mark an extracted point as `Confirmed`. If the model invents a requirement with no matching quote in the request, the verifier drops it. If the value goes beyond the quote, is hedged, is vague, or conflicts with another statement, the verifier downgrades it to `Unclear`.
- **What the code checks guarantee:** every Confirmed point from the message has a quote that appears in the masked message (after normalisation) and passes the value, negation, hedge and conflict checks described below. **What it does not guarantee:** that the quote supports the decision the point is filed under, or that every point was extracted. Against the AI-drafted, not human-reviewed gold set, current-code visible-row precision/recall are 100.0% (69/69) / 95.8% (69/72) on the stored run and 100.0% (72/72) / 100.0% (72/72) on the latest live run. The fixes were selected on these same requests; this is in-sample evidence. See [`eval/precision.md`](eval/precision.md) for the method and limits.
- On the client (`src/hooks/useAnalysis.ts`), `/api/analyse` requests use an `AbortController` (`25s` timeout) with one automatic retry on network errors, timeouts, or `5xx` (never on `4xx`/`429`), `Retry-After` cooldown handling on `429`, and run-sequence cancellation. If the AI endpoint is unavailable, times out, or returns an error, BriefReady falls back cleanly to **rules-only mode** (`aiAvailable: false`), running deterministic vague-term, date, and exclusion checks without pretending AI-dependent checklist items are `Missing` (they show as `Not checked`), and shows an amber rules-only banner with **Try AI again** (disabled during active `429` cooldowns).

## Pipeline Architecture

```text
Client message (browser)
  │
  ▼
[1. mask]  src/core/mask.ts + src/core/maskNames.ts -> maskPersonalInfo() + detectNamesAndAddresses() / applyNameAndAddressMasks()
  │        Masks email, url, upi, gstin, pan, ifsc, account, aadhaar, phone, pin, plus rule-based name/address & manual [private]
  │        -> user reviews, unmasks false-positive chips, marks text private, or edits embedded PreviewBox inside the prompt card
  ▼
[2. AI proposes]  POST /api/analyse  ──(unavailable / error / rate-limited)──┐
  │               (Upstash/in-memory rate limit + callOpenAIMultiPass,       │
  │                OPENAI_PASSES=2, strict JSON schema, gpt-6-luna)          │
  │ { ok: true, points }                                                     │ { ok: false, error }
  ▼                                                                          ▼
[3. rule pass + verifier decides]  src/pipeline.ts + src/core/rules.ts + src/core/exclusions.ts + src/core/verifier.ts
  │  • Rule pass: findVagueTerms() (48 cues), findDates() (chrono-node + aaj/parso/agle hafte/agle mahine),
  │    splitClauses(), negation/hedge cues, detectExclusions()
  │  • Verifier: grounds quotes, checks valueInSpans(), flags exclusions/hedges/conflicts
  │  • Rules-only fallback: 0 AI points; vague terms + findDates() + detectExclusions() still run
  ▼
[4. checklist]  src/core/checklist.ts -> 10 decisions (Confirmed / Unclear / Missing / Not checked)
  │
  ▼
[5. brief]      src/core/brief.ts -> 7-section editable brief (plain text / Markdown)
  │
  ▼
[6. questions]  src/core/questions.ts -> WhatsApp-formatted questions (6 main + optional) (ranked by src/core/spread.ts if active)
  │
  ▼
[7. UI]         src/App.tsx -> SummaryStrip, ResultsLayout (OriginalPane, PointsPane, BriefEditor, QuestionsView, ReplyBox, MobileActionBar)
                  │            (5 consolidated stylesheets in src/styles/: tokens.css, base.css, components.css, landing.css, workspace.css)
                  ├──► ReplyBox -> src/core/replyparser.ts -> v2 brief diff + Toast feedback
                  └──► SpreadDrawer / SpreadPanel -> src/core/spread.ts ("your estimate" only)
```

For module-level details, types, and API contract, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## How Verification Works (Plain Words)

In `src/core/verifier.ts` (`verify()`), every AI-proposed point goes through deterministic checks:

1. **Quote grounding (`findInOriginal`)**: Every quote is searched in the masked request after normalisation (lowercasing, straight quotes, standard dashes, collapsed whitespace, and English number words like `four` -> `4`). If an exact normalised match isn't found, a word-window fallback checks windows of 70%–130% of the quote's word length requiring at least 90% word overlap (`Snapped`). If **no** quote matches anywhere in the request, the point is **dropped**.
2. **Value stays inside the quote (`valueInSpans`)**:
   - For `deadline`, `chrono-node` compares the parsed day and month of `value` against dates parsed in the matched quote span(s).
   - Otherwise, every number in `value` must appear in the matched span(s), and every non-stopword content word must appear in the matched span(s) (with light plural tolerance such as `cakes` / `cake` and `bakeries` / `bakery`).
   - If the value goes beyond the quoted text, the point is marked `Unclear` (`value goes beyond the quote`).
3. **Exclusion / negation (`hasNegationBefore`, `hasHindiNegation`)**: The request is split into clauses (`.`, `,`, `;`, `!`, `?`, newlines, and `but`). If an English negation cue (`no`, `not`, `without`, `skip`, `no need for`, etc.) appears before the value—ignoring exceptions like `no later than` or `no more than`—or a Hindi-English negation cue (`nahi chahiye`, `zaroorat nahi`, `mat banao`, `chhod do`, `nahi`, `nahin`, `mat`, `bina`, etc.) appears anywhere in the clause outside the value itself, the point is given sub-label **`Excluded`** and placed under **Out of scope** in the brief.
4. **Hedging (`hasHedge`)**: If the point is not excluded, the clause (with negation exceptions like `no later than` stripped first so `later` doesn't falsely trigger) is checked for uncertainty cues (`maybe`, `might`, `if possible`, `later`, `optional`, `probably`, `i think`, `not sure`, `shayad`, `ho sakta hai`, `dekhte hain`, `baad mein`, `abhi nahi`, `pata nahi`, etc.). Hedged points are marked `Unclear` with sub-label **`Hedged`**.
5. **Budget & style specificity**:
   - A `budget` value with no digits (e.g. `"flexible"`) is marked `Unclear` (`no amount given`).
   - A `design_style` point whose quote span contains any vague term (`modern`, `simple`, `clean`, `sleek`, `sundar`, etc.) is marked `Unclear` (`vague style words`).
6. **AI `unclear` stays `unclear`**: If the AI marked `suggested_label: "unclear"`, the verifier never promotes it to `Confirmed`.
7. **Conflict detection (`markConflicts`)**: For 4 single-value decisions (`deadline`, `budget`, `pages`, `revisions`; `SINGLE_VALUE_DECISIONS` in `src/core/verifier.ts`), if two or more non-excluded `Confirmed` points have differing normalised values, all of them are marked `Unclear` with sub-label **`Conflict`** (`two statements disagree`).

### Missed-exclusion safety net

Because live LLM extraction can occasionally skip an explicit client exclusion, `src/core/exclusions.ts` (`detectExclusions`, wired into `src/pipeline.ts`) runs a deterministic rule-based pass over the request clauses to catch explicit English and Hindi-English exclusions. Any exclusion not already covered by an AI point in the same clause is passed through the exact same `verify()` checks in `src/core/verifier.ts` (never bypassing quote grounding or verification)—including in rules-only fallback mode when AI is unavailable—and is tagged with a **`found by rules`** badge in the UI.

## Labels & Statuses

- **Point labels**:
  - `Confirmed`: Grounded in an exact/snapped quote, value supported by the quote, not hedged, not conflicting, and passed specificity checks.
  - `Unclear`: Failed one of the verifier checks or flagged `unclear` by the AI.
- **Point sub-labels**:
  - `Excluded`: Client explicitly asked *not* to include this item; listed under **Out of scope** in the brief.
  - `Hedged`: Stated tentatively or conditionally (e.g., `"maybe later"`); point label is `Unclear`.
  - `Conflict`: Multiple differing confirmed statements exist for the same single-value decision; points are downgraded to `Unclear`.
- **Checklist statuses**:
  - `Confirmed`: At least one non-excluded `Confirmed` point and no `Unclear` points for that decision.
  - `Unclear`: At least one `Unclear` point (or only `Excluded` points) for that decision.
  - `Missing`: AI extraction ran (`aiAvailable: true`), and zero points exist for that decision.
  - `Not checked`: AI extraction was unavailable (`aiAvailable: false`) and rules-only mode could not verify the decision (in rules-only mode, only `Deadline` can still be marked if `findDates()` detects a date).

## Reply Parser

`src/core/replyparser.ts` parses client answers pasted into the **Client reply** box (`ReplyBox`) following a strict **never guess** rule:

- **Supported clean formats**:
  - Numbered answers with or without separators and prefixes: `1b 2a 3c`, `1-b, 2-a, 4-c`, `1) b 2) c 5) a`, `1.b`, `1:b`, `Q1 b`, `q1b`, multiline (`1b\n2a`), uppercase/lowercase (`1B 2C`), and polite greetings/emojis (`Hi sir, 1) b, 2: c, 6a please 🙏`).
  - Repeated identical answers (`1b 2a 1B`) are accepted once.
  - Pure positional replies when no numbered tokens exist and only polite filler words, neutral punctuation, and emojis surround single option letters matching the number of main-list questions that have options (e.g. `b a c d a b`, `b, a, c, d, a, b`, `bacdab`).
- **Left open (`unresolved`, never guessed)**:
  - Hedged answers (`1b maybe 2c`, `1b?`, `1b i think`, `maybe b a c d a b`).
  - Multiple letters for one question (`2 a and b`, `2 a/b`).
  - Conflicting answers for the same question (`1b 2a 1c`).
  - Bare question numbers without a letter (`1 2a 3c`, `Q1, 2a`), out-of-range question numbers (`7a`, `0a`), or non-existent option letters (`6c`).
  - Positional replies whose letter count is not the number of main-list questions that have options (`b a a`, and `bac` for a 6-question list), or free-text replies (`Let's discuss this on a quick call tomorrow`).
- Clean answers become `Confirmed` points (`Client reply`), supersede earlier `Unclear` points for those decisions, and produce an updated **`v2`** brief with `Updated` line highlights against **`v1`**.
- Reply text that matches no question is listed under **From the client, not matched to a question**, with **Add to brief** and **Ignore** for each part, so it is not dropped silently.

**Measured vs not measured (keep these separate):**

- *Measured:* the hand-written reply set in [`eval/replies.json`](eval/replies.json) (38 cases: 18 clean, 20 ambiguous) run through `parseReply`: **38/38** passed (clean 18/18, ambiguous left open 20/20). The set has one free-text case (`rep-35`) and no Hinglish free-text reply, so it is not a measure of free-text handling.
- *Not measured:* free-text and Hinglish reply handling, including the **From the client, not matched to a question** list. No accuracy figure exists for it. It is covered by regression tests (`src/core/replyUnused.regression.test.ts`, `src/components/replyUnused.regression.test.tsx`). Quote-checked free-text matching is planned, not built (see [`docs/SUBMISSION.md`](docs/SUBMISSION.md), section (i)).

## Scope Spread (Optional)

`src/core/spread.ts`, `src/pipeline.ts` (`deriveSpreadInput`, `parseBudgetMaxRupees`, `orderQuestionsBySpread`), `src/components/SpreadDrawer.tsx`, and `src/components/SpreadPanel.tsx` implement an optional internal effort and fee estimator:

- **Off by default**: Spread stays off (`Off`) until a rate preset (`Student`, `Mid-level`, `Studio`) or `Custom rates` is picked in **Your estimate** (`SpreadDrawer`), and every rate field (`setupDays`, `perPageDays`, `contentPerPageDays`, ordering options, `hostingSetupDays`, and optional `dayRate`) is editable.
- **Min–max estimate (`estimateSpread`)**: Maps confirmed checklist decisions (`pages`, ordering type in `features`, `content_provider`, `hosting_domain`) into a min–max day range (and rupee range when `dayRate` is set), leaving unconfirmed inputs open (`null`) and marking open-ended page inputs (`null` or `more`) as `openEnded`.
- **Question ranking (`rankQuestionsBySpread` / `orderQuestionsBySpread`)**: When a preset is active, open follow-up questions are ordered by worst-case spread width removed while keeping `budget`, `revisions`, and `hosting_domain` (`ALWAYS_ASK`) prioritised. No question is dropped: the first 6 form the main list and the rest are listed as optional.
- **Budget warning (`budgetFlag`)**: Flags `below_estimate` in `SpreadPanel` when a confirmed client budget ceiling (`parseBudgetMaxRupees`) is below `spread.minMoney`.
- **Private to the freelancer (`"your estimate"`)**: Spread figures and warnings are labelled `"your estimate"` / `"Private: never included in anything you copy."` in the UI and never appear in the generated brief or client WhatsApp messages.

## Running Locally

### Frontend only (rules-only fallback when `/api/analyse` is not running)

```bash
npm install
npm run dev
```

### Full stack (frontend + `/api/analyse` serverless function)

Create `.env.local` in the project root with your OpenAI configuration (never commit `.env*` files):

```bash
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-6-luna
# Optional:
# OPENAI_TEMPERATURE=0
# OPENAI_PASSES=2
```

Then start the Vercel dev server:

```bash
npx vercel dev
```

### Environment Variables

| Variable | Required | Where Used | Notes |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | Yes (for AI mode & live eval) | `api/analyse.ts`, `api/_lib/openai.ts`, `eval/eval.test.ts` | OpenAI API key. Without it, `/api/analyse` returns an error and the UI falls back to rules-only mode. |
| `OPENAI_MODEL` | Yes (for AI mode & live eval) | `api/analyse.ts`, `api/_lib/openai.ts`, `eval/eval.test.ts` | OpenAI model ID used in Chat Completions (set to `gpt-6-luna` via `OPENAI_MODEL` in the live deployment and live eval). |
| `OPENAI_TEMPERATURE` | No | `api/analyse.ts`, `api/_lib/openai.ts` | Optional numeric temperature; omitted from the API payload if unset or non-numeric. |
| `OPENAI_PASSES` | No | `api/analyse.ts`, `api/_lib/openai.ts` | Number of parallel extraction passes (default `2`, min `1`, max `3`; invalid falls back to `2`). Cost note: each pass is one model call. |
| `UPSTASH_REDIS_REST_URL` | No | `api/_lib/ratelimit.ts` | Optional Upstash Redis REST endpoint for distributed rate limiting; falls back to in-memory `Map` if unset or unreachable. |
| `UPSTASH_REDIS_REST_TOKEN` | No | `api/_lib/ratelimit.ts` | Optional Upstash Redis REST bearer token paired with `UPSTASH_REDIS_REST_URL`. |
| `LIVE_RUNS` | No (eval only) | `eval/eval.test.ts` | Number of repeated live runs per request during `npm run eval` to compute cross-run stability (default `1`, min `1`, max `5`). |

`GET /api/health` (`api/health.ts` + `api/_lib/health.ts`) returns a 30-second cached health check (`checkHealthCached`) reporting the active rate limiter (`"upstash"` or `"memory"`) and Upstash Redis reachability without exposing credentials.

## Tests & Evaluation

### Unit & integration tests

```bash
npm test
```

Runs `vitest run` across the test suite (`775` tests passed and `1` skipped across `69` test files on `2026-12-14`, commit `2216d73`).

### Evaluation harness

```bash
npm run eval
```

Runs `vitest run eval` (`eval/eval.test.ts`) and splits its output by mode:

- Plain `npm test` / `npm run eval` runs offline suites without mutating tracked files; writing [`eval/results.md`](eval/results.md) requires `WRITE_EVAL_RESULTS=1` (or `LIVE=1` / `RUN_LIVE_EVAL=1`).
- Live files ([`eval/live-results.md`](eval/live-results.md) and [`eval/live-trace.md`](eval/live-trace.md)) are **only** written when `LIVE=1` (or `RUN_LIVE_EVAL=1`) and both `OPENAI_API_KEY` and `OPENAI_MODEL` are set.
- `LIVE_RUNS` (default `1`, max `5`) sets how many repeated live runs per request `eval/eval.test.ts` runs to measure cross-run stability.

### Latest Evaluation Numbers (`eval/results.md`, `eval/live-results.md`, `eval/study-d-live-results.md`, generated 2026-12-14)

Study D is the set of 20 client requests from the Round 1 study, adapted from public freelance listings (`eval/stimuli.json`). Each was run 3 times on `gpt-6-luna`.

> **Important caveat:** Both `eval/requests.json` and `eval/tricky.json` in [`eval/results.md`](eval/results.md) use hand-written **simulated AI outputs** (`simulatedAi`), not live LLM calls. Live model accuracy and cross-run stability are recorded separately in [`eval/live-results.md`](eval/live-results.md) (with the first-run trace in [`eval/live-trace.md`](eval/live-trace.md)) using `gpt-6-luna` with two-pass default (`OPENAI_PASSES=2`) and `LIVE_RUNS=3`: **5/5** requests succeeded, **0/15** runs failed, **0** `Invented-Confirmed` across all runs, avg **4.8/10** checklist decisions covered, and **57.0%** mean stability (earlier sessions measured 74.2% and 66.7%; see the note under the live tables).

| Suite | Mode / Source | Result | Invented-Confirmed (target 0) | Notes |
| --- | --- | --- | --- | --- |
| Requests (5) | Simulated AI (`eval/requests.json`, in `eval/results.md`) | Avg **4.4/10** checklist decisions covered | **0** | Hand-written `simulatedAi` (`bakery` 4/10, `coaching-classes` 5/10, `clothing-boutique` 5/10, `gym-hinglish` 4/10, `architect-portfolio` 4/10) |
| Tricky suite (25) | Simulated AI (`eval/tricky.json`, in `eval/results.md`) | **25/25** passed | **0** | Failing IDs: none (negation 4/4, hedge 4/4, conflict 3/3, hidden-instructions 3/3, hindi-english 4/4, empty-or-greeting 2/2, very-long 2/2, non-website 3/3) |
| Reply parser (38) | Deterministic (`eval/replies.json`, in `eval/results.md`) | **38/38** passed | n/a | Clean parsed: **18/18**; Ambiguous left open: **20/20** |
| Optional stimuli (20) | Rules-only (`eval/stimuli.json`, in `eval/results.md`) | **20** requests (rules-only) | **0** | `R19`–`R20` `1/10` (`0/1/0/9`); `R01`–`R18` `0/10` (`R14` has `1` unclear point) |
| Study D stimuli (20) | Live model (`eval/stimuli.json`; latest run `eval/study-d-live-raw.json`, 2026-12-14T15:17Z; prior run archived beside it; earlier stored `eval/study-d-raw.json`, 2026-12-11) | **1.83/9** extracted in the latest live run (Confirmed + Unclear; 110/540 slots: 85 Confirmed, 25 Unclear, 430 Missing), unchanged from the prior Dec 14 live run. The Dec 11 stored run extracted **2.42/9** (145/540). Both Dec 14 live runs had 0/60 failures. The checklist reports missing decisions explicitly. | **0**: internal-consistency check using the verifier's own grounding functions, not a semantic accuracy test | `gpt-6-luna`, `OPENAI_PASSES=2`, `STUDY_D_RUNS=3` (60 runs); **6.93** questions/request (416/60); **2.00** downgrades/request (120/60) and **0.37** dropped/request (22/60) |
| Live model (`eval/live-results.md`) | OpenAI (`api/_lib/openai.ts`, `gpt-6-luna`, 2 passes; trace in `eval/live-trace.md`) | **5/5** succeeded, Avg **4.8/10** checklist decisions covered | **0** | `bakery` 6/10 (4C/5U/1E/0D), `coaching-classes` 5/10 (3C/4U/0E/0D), `clothing-boutique` 6/10 (7C/1U/0E/0D), `gym-hinglish` 3/10 (3C/3U/0E/0D), `architect-portfolio` 4/10 (4C/1U/1E/0D) |
| Live model stability (`eval/live-results.md`) | `LIVE_RUNS=3` (`eval/eval.test.ts`, `gpt-6-luna`, 2 passes) | **57.0%** mean stability (**0/15** failed runs) | **0** | `bakery` **50.0%** (`exclusion kept in 3/3 runs`), `coaching-classes` **75.0%**, `clothing-boutique` **60.0%**, `gym-hinglish` **37.5%**, `architect-portfolio` **62.5%** (`exclusion kept in 3/3 runs`) |

#### Live Model Results (`eval/live-results.md`, `gpt-6-luna`, two passes, `LIVE_RUNS=3`, 2026-12-11)

- Model: `gpt-6-luna`
- `LIVE_RUNS`: `3`
- Requests succeeded: **5/5**
- Runs that failed: **0/15**
- Invented-Confirmed total: **0**
- Avg checklist decisions covered: **4.8/10**
- Mean stability: **57.0%** (per request: `bakery` 50.0%, `coaching-classes` 75.0%, `clothing-boutique` 60.0%, `gym-hinglish` 37.5%, `architect-portfolio` 62.5%)

| ID | Label | Confirmed | Unclear | Excluded | Dropped | Invented-Confirmed | Checklist Covered | Error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `bakery` | Bakery website | 4 | 5 | 1 | 0 | 0 | 6/10 | — |
| `coaching-classes` | Coaching institute (vague) | 3 | 4 | 0 | 0 | 0 | 5/10 | — |
| `clothing-boutique` | Clothing boutique (ecommerce) | 7 | 1 | 0 | 0 | 0 | 6/10 | — |
| `gym-hinglish` | Gym (Hinglish) | 3 | 3 | 0 | 0 | 0 | 3/10 | — |
| `architect-portfolio` | Architect portfolio (short & vague) | 4 | 1 | 1 | 0 | 0 | 4/10 | — |

| ID | Label | Stable | Flaky | Distinct | Stability % | Per-run (C / U / E) | Negation Exclusion | Failed Runs | Invented-Confirmed |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- | ---: | ---: |
| `bakery` | Bakery website | 7 | 7 | 14 | 50.0% | `#1: 4/5/1; #2: 5/3/2; #3: 5/4/1` | exclusion kept in 3/3 runs | 0/3 | 0 |
| `coaching-classes` | Coaching institute (vague) | 6 | 2 | 8 | 75.0% | `#1: 3/4/0; #2: 3/4/0; #3: 3/4/0` | n/a | 0/3 | 0 |
| `clothing-boutique` | Clothing boutique (ecommerce) | 6 | 4 | 10 | 60.0% | `#1: 7/1/0; #2: 7/1/0; #3: 7/1/0` | n/a | 0/3 | 0 |
| `gym-hinglish` | Gym (Hinglish) | 3 | 5 | 8 | 37.5% | `#1: 3/3/0; #2: 3/2/0; #3: 2/3/0` | n/a | 0/3 | 0 |
| `architect-portfolio` | Architect portfolio (short & vague) | 5 | 3 | 8 | 62.5% | `#1: 4/1/1; #2: 4/1/2; #3: 4/1/2` | exclusion kept in 3/3 runs | 0/3 | 0 |
| **Total / Mean** | All requests (5) | — | — | — | **57.0%** | — | — | **0/15** | **0** |

Stability is the number of points present in all three runs divided by the number of distinct points across the runs.

Earlier sessions measured **74.2%** and **66.7%** mean stability. The verifier was tightened in between (`docs/audit/fix-core3.md`: placeholder-only values, deadline direction, filler words, repeated quotes, page counts). Tighter grounding can change which points survive from run to run, so the 57.0% figure is not directly comparable to those earlier sessions. The likely cause of the downward trend is that tighter verifier rules remove points that earlier runs kept, plus normal run-to-run variance in the model. This is a hypothesis that has not been tested in isolation, and it is not fixed.

The verifier kept `Invented-Confirmed` at **0** in all 15 runs (`0/15` failed). Both English-exclusion requests (`bakery`, `architect-portfolio`) kept their exclusion in 3/3 runs. `gym-hinglish` shows `n/a` because `hasExplicitNegationCue()` in `eval/eval.test.ts` checks English cues only. `gym-hinglish` (37.5%) and `bakery` (50.0%) are the least stable requests.

### Evaluation on the 20 Study D requests

Latest live run: `gpt-6-luna`, two passes, three repeats of each of 20 requests (60 analyses), generated 2026-12-14 15:17 UTC. It had 0 failed runs and 110/540 extracted decisions (85 Confirmed, 25 Unclear): **1.83/9 per request**, with 430 Missing. The 13:37 UTC live run also extracted 110/540; the 2026-12-11 stored run extracted 145/540 (2.42/9). At matching request/run indices, 45 stored-run extracted cells were absent in the latest live run, 41 of those gold-labelled Missing. Between the two Dec 14 live runs, two previously extracted cells were missing in the newer run, one gold-labelled Missing. These are descriptive comparisons and do not establish why model output changed.

- Current-code visible-row Confirmed precision/recall against the gold set: **100.0% (69/69) / 95.8% (69/72)** on the stored run and **100.0% (72/72) / 100.0% (72/72)** on the latest live run. In-sample; gold is not human-reviewed. See [`eval/precision.md`](eval/precision.md).
- Internal grounding self-check: 0 `inventedConfirmed` across 60 runs. This is not a semantic accuracy measure.
- 416 questions total (6.93/request), 120 verifier downgrades (2.00/request) and 22 dropped points (0.37/request). Payment terms appeared in 60/60 runs, always in the main six; maintenance in 42/60 (12 main list, 30 optional).
- Round 1 chatbot coverage was reported as 4.6–5.7 of 9 decisions. BriefReady's latest 1.83 extracted decisions per request is lower under the current extraction measure; the workflows and scoring are not fully equivalent.
- A keyword guard selects website, mobile app, web app or branding questions. Per-type templates and rates are not implemented; estimates remain website-priced in INR. Physical iPhone/Safari testing is pending.

Full data and comparison: latest [`eval/study-d-live-results.md`](eval/study-d-live-results.md), raw outputs [`eval/study-d-live-raw.json`](eval/study-d-live-raw.json), earlier raw run [`eval/study-d-raw.json`](eval/study-d-raw.json), and [`eval/study-d-comparison.md`](eval/study-d-comparison.md).
## Hardening after audit and independent review

Audit reports and fix logs are in [`docs/audit/`](docs/audit/). The internal audit came first. An independent technical review ([`docs/audit/judge-technical.md`](docs/audit/judge-technical.md)) was then answered in two further fix sets:

- **API, rate limiter & eval harness ([`fix-api.md`](docs/audit/fix-api.md))**: Trusted edge IP resolution (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`) with `isIP()` + 45-char bounds; bounded in-memory rate-limit maps (`1,000` entries) and blocked-window short-circuiting; `Content-Type: application/json` (`415`) and `16,384`-char raw body (`413`) enforcement after pre-parse rate limiting; `vercel.json` (`maxDuration: 30`, `Cache-Control: no-store`, security headers); 30s cached `/api/health`; sanitized AI error responses and `decision`/`note`/`temperature` validation; and strict `LIVE=1`/`WRITE_EVAL_RESULTS=1` gating plus pass assertions in `eval/*.test.ts`.
- **Verifier & reply parser ([`fix-core.md`](docs/audit/fix-core.md))**: Concrete deadline / request-to-freelancer checks (downgrading `"timeline"` to `Unclear`); Hinglish copula negation guard (`"Budget zyada nahi hai"`) and trailing English exclusions (`"not needed"`); multi-quote negation/hedge inspection across all spans; scalar conflict canonicalisation (`deadline`, `budget`, `pages`, `revisions`) eliminating false-positive `Conflict` downgrades on multi-facet decisions; budget currency/decimal/range checks; and open-ended `deadline` reply parsing with clause-level hedge/negation propagation and dictionary-word guards.
- **Privacy & local masking ([`fix-privacy.md`](docs/audit/fix-privacy.md))**: Reduced `[name]` / `[address]` false positives on scope/UI/project nouns, expanded Unicode/lowercase-cued/initial/street/spaced-PIN and labeled bank account masking, persisted masked `requestText` in `localStorage` (`maskAllPersonalInfo()`), and disabled editing the underlying textarea while `PreviewBox` is open.
- **Frontend & UX ([`fix-frontend.md`](docs/audit/fix-frontend.md))**: Added toast viewport CSS, async clipboard verification before `✓ Copied`, mobile `Ask → Q{n}` tab switching and scroll, multiline `<textarea>` in `ReplyBox`, draft preservation in `SpreadPanel`, `AbortController` + sequence-ID request cancellation in `useAnalysis`, `ErrorBoundary` staged recovery + pipeline `try/catch`, `429` `Retry-After` cooldown UX, and `DemoTour` focus/clipboard fixes.
- **Independent review, verifier ([`fix-core3.md`](docs/audit/fix-core3.md))**: Placeholder-only values such as `[phone] [email]` are dropped before grounding; `before`, `after`, `by`, `until`, and `till` are no longer ignored on deadlines; the `content_provider` filler-word skip is narrowed; a short quote that repeats (e.g. `blog`) is checked at every whole-word occurrence; and a `pages` value with no count or page word becomes `Unclear`.
- **Independent review, UI ([`fix-ui3.md`](docs/audit/fix-ui3.md))**: Light-theme text contrast tokens, a visible validation message on empty submit, a **New request** action, a clearer mobile reply label, and corrected demo-tour copy.

**Still open after this pass**

- Two-pass merge can retain a Confirmed label when the second extraction pass disagrees; the full live results use two passes, so the merge policy remains a reliability risk.
- Summary counts combine point totals with decision totals; the labels distinguish Confirmed/Unclear points from Missing decisions, but they are not one shared denominator.
- `api/` and `eval/` are outside `tsc -b`; vitest covers the verifier and evaluation harness separately.
- Name and address masking is best-effort and still needs review in the preview.
- Round 3 items in [`docs/SUBMISSION.md`](docs/SUBMISSION.md) are proposals only.
## Known Limitations

- **In-memory rate limiter resets when Upstash is unconfigured**: `api/_lib/ratelimit.ts` allows 15 requests per 10 minutes per IP, using Upstash Redis REST when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured and failing open to a per-instance in-memory `Map` otherwise (so counters reset on cold starts and are not shared across instances when Upstash is unconfigured).
- **`localStorage` only**: Request text (stored masked via `maskAllPersonalInfo()`), analysis results, label overrides, brief edits, client replies, saved chat history, and theme preference are stored only in browser `localStorage` (`briefready:state:v1`, `briefready:chats:v1`, `briefready:theme`). The app opens on its home screen; click the BriefReady logo to return to the saved-chat list. There is no server-side storage or user accounts.
- **Stateless AI with no character coordinates & best-effort name/address masking**: Each AI call is stateless with no memory across messages, and the model returns verbatim quote strings rather than character coordinates (`spans` are resolved deterministically in `src/core/verifier.ts` via `findInOriginal`). Client-side masking (`maskPersonalInfo` in `src/core/mask.ts`) masks emails, URLs, UPI IDs, phone numbers, GSTIN, PAN, IFSC, triggered bank account numbers, Aadhaar, and triggered PIN codes, while `src/core/maskNames.ts` masks likely person names (`[name]`), street addresses, and unmasked 6-digit PIN codes (`[address]`) by deterministic rules (best effort, user-controlled: click any removable chip in `PreviewBox` to unmask a false positive, or select any text and click **Mark private** for `[private]`). Unusual names without cues or unmarked place nouns may still pass through—review the preview before sending.
- **Fixed Hindi-English word list & website pricing**: Hinglish support in `src/core/rules.ts` uses a fixed deterministic vocabulary of vague words, negation cues, hedge cues, and date cues (`aaj`, `kal tak`, `parso tak`, `agle hafte`, `agle mahine`); standalone `kal` remains ambiguous. `CHECKLIST_DECISIONS`, `OPTIONS`, and `spread.ts` assume website projects priced in INR (`₹`); the keyword guard in `src/core/projectKind.ts` changes questions and checklist rows for non-website kinds.
- **Model output varies & omissions show as `Missing`**: `gpt-6-luna` output varies across runs (**57.0%** mean stability across 3 runs in `eval/live-results.md`; earlier sessions measured 74.2% and 66.7%); even with two-pass extraction (`OPENAI_PASSES=2`), any checklist decision with zero points that passed verification is marked `Missing` until added manually or via follow-up questions.
- **Live-model eval requires credentials**: Simulated AI suites test the verifier and pipeline deterministically using `simulatedAi` fixtures; live OpenAI extraction accuracy and `LIVE_RUNS` stability are only measured when `LIVE=1` (or `RUN_LIVE_EVAL=1`), `OPENAI_API_KEY`, and `OPENAI_MODEL` are provided.
- **Maintenance and payment terms**: the `0/60` figure was measured before these questions were added to `src/core/questions.ts`. In the live run (`eval/study-d-live-raw.json`), `payment_terms` was asked in 60/60 runs, always in the main 6, and `maintenance` in 42/60 runs, but only 9 times in the main 6; the other 33 times it was under "More questions (optional)".
- **No human audit of Confirmed points**: Confirmed precision is measured only against a gold set drafted and reviewed by AI, not yet reviewed by a human ([`eval/precision.md`](eval/precision.md)). The 0 invented-Confirmed figure only checks that quotes are grounded in the client's words.
- **Automated accessibility scan**: the deployed site had 0 axe violations across 8 desktop/phone, light/dark, landing/saved-results combinations; keyboard smoke checks also passed for the estimate preset, stale-edit choices and **File under** selector ([scan details and limitations](docs/audit/accessibility-live-2026-12-14.md)). Incomplete axe checks still need manual review. Phone checks ran in Chromium and WebKit emulation, not on a physical iPhone. Auto-growing brief lines fall back to the mirror-sized layout where `field-sizing` is unsupported.

## Disclosure

- **Model**: The OpenAI model used in the live deployment and by the live eval is `gpt-6-luna`, configured via the `OPENAI_MODEL` environment variable.
- **AI coding assistance**: Code in this repository was written with AI coding assistance and reviewed and tested by the owner/orchestrator.
- **Open-source libraries** (from `package.json`):
  - `react` / `react-dom` — MIT
  - `@fontsource-variable/geist` / `@fontsource-variable/geist-mono` — OFL-1.1
  - `vite` — MIT
  - `vitest` — MIT
  - `chrono-node` — MIT
  - `typescript` — Apache-2.0
  - `oxlint` — MIT
  - `@vercel/node` — MIT
- **License**: This project is licensed under the [MIT License](LICENSE) (Copyright (c) 2026 Ratnesh Singh).
