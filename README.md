# BriefReady

BriefReady takes a messy client message (from WhatsApp, email, or call notes), masks personal contact details in the browser, extracts scope claims through an AI proposal step, and verifies every claim against the client's exact words before generating a structured brief and follow-up questions.

**Live app:** https://briefready-flame.vercel.app

**Screenshots:** See [`docs/screenshots/`](docs/screenshots/) and [`docs/SUBMISSION.md`](docs/SUBMISSION.md#j-screenshots).

## What It Produces (6 Outputs + Optional Scope Spread)

1. **Highlighted original request** — Shows the masked request text with colour-coded spans for `Selected`, `Confirmed`, `Unclear`, `Excluded`, and `Vague term` hits.
2. **Verified points & vague-term flags** — Lists each extracted requirement with its exact quote(s), verification label/sub-label, reason if flagged, manual `Override label` toggle, and all detected vague terms (plus any missing scope items and dropped AI suggestions).
3. **10-item scope checklist** — Tracks 10 fixed website scope decisions (`Pages / size`, `Features`, `Deadline`, `Budget`, `Who provides the content`, `Rounds of revisions`, `Hosting and domain`, `Maintenance after launch`, `Payment terms`, `Design style`) as `Confirmed`, `Unclear`, `Missing`, or `Not checked`.
4. **Editable verified brief** — Builds a structured brief (`Project`, `Deadline`, `Confirmed requirements`, optional `Out of scope`, `Deliverables checklist`, `Open questions`, and `Your terms`) with inline line editing, `Copy as plain text` / `Copy as Markdown`, and a `v1` / `v2` diff view after client replies.
5. **WhatsApp follow-up questions** — Generates up to 6 plain-text multiple-choice (or open-ended for deadline) questions in priority order for `Missing` and `Unclear` items, ready to copy and send on WhatsApp.
6. **Client reply parser & v2 brief update** — Parses short client replies (e.g. `1b 2a 3c`), turns unambiguous answers into confirmed `Client reply` points that update the brief to `v2`, and leaves ambiguous replies open under **Still open, not guessed**.
7. **Scope Spread (optional, off by default)** — When you pick a preset (`Student`, `Mid-level`, `Studio`, or `Custom rates`), estimates your min–max days and fee range (`"your estimate"`), re-ranks follow-up questions by spread reduced, and warns if a confirmed budget ceiling is below your estimate minimum—never included in the brief or client messages.

## Core Principle: "AI proposes, code verifies"

The AI model never gets the final word on what a client agreed to:

- The backend (`api/analyse.ts` + `api/_lib/openai.ts`) sends the **masked** request inside `<<<REQUEST ... REQUEST>>>` delimiters and uses OpenAI strict JSON Schema output so the model only proposes `{ decision, value, suggested_label, quotes, note }`.
- Deterministic TypeScript code (`src/core/verifier.ts`) is the **only** component allowed to mark an extracted point as `Confirmed`. If the model invents a requirement with no matching quote in the request, the verifier drops it. If the value goes beyond the quote, is hedged, is vague, or conflicts with another statement, the verifier downgrades it to `Unclear`.
- If the AI endpoint is unavailable, times out, or returns an error, BriefReady falls back cleanly to **rules-only mode** (`aiAvailable: false`), running deterministic vague-term and date checks without pretending AI-dependent checklist items are `Missing` (they show as `Not checked`).

## Pipeline Architecture

```text
Client message (browser)
  │
  ▼
[1. mask]  src/core/mask.ts -> maskPersonalInfo()
  │        Masks emails, URLs, UPI IDs, and phone numbers -> user reviews preview
  ▼
[2. AI proposes]  POST /api/analyse  ──(unavailable / error / rate-limited)──┐
  │               (rate limit + OpenAI strict JSON schema)                  │
  │ { ok: true, points }                                                    │ { ok: false, error }
  ▼                                                                         ▼
[3. rule pass + verifier decides]  src/pipeline.ts + src/core/rules.ts + src/core/verifier.ts
  │  • Rule pass: findVagueTerms(), findDates(), splitClauses(), negation/hedge cues
  │  • Verifier: grounds quotes, checks valueInSpans(), flags exclusions/hedges/conflicts
  │  • Rules-only fallback: 0 AI points; vague terms + findDates() still run
  ▼
[4. checklist]  src/core/checklist.ts -> 10 decisions (Confirmed / Unclear / Missing / Not checked)
  │
  ▼
[5. brief]      src/core/brief.ts -> 7-section editable brief (plain text / Markdown)
  │
  ▼
[6. questions]  src/core/questions.ts -> up to 6 WhatsApp-formatted questions (ranked by src/core/spread.ts when a preset is active)
  │
  ▼
[7. UI]         src/App.tsx -> OriginalPane, PointsPane, ChecklistView, BriefEditor, QuestionsView
                  │
                  ├──► ReplyBox -> src/core/replyparser.ts (Improvement 2) -> v2 brief diff
                  └──► SpreadPanel -> src/components/SpreadPanel.tsx + src/core/spread.ts (Improvement 3, "your estimate" only)
```

For module-level details, types, and API contract, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## How Verification Works (Plain Words)

In `src/core/verifier.ts` (`verify()`), every AI-proposed point goes through deterministic checks:

1. **Quote grounding (`findInOriginal`)**: Every quote is searched in the masked request after normalisation (lowercasing, straight quotes, standard dashes, collapsed whitespace, and English number words like `four` -> `4`). If an exact normalised match isn't found, a word-window fallback checks windows of 70%–130% of the quote's word length requiring at least 90% word overlap (`Snapped`). If **no** quote matches anywhere in the request, the point is **dropped**.
2. **Value stays inside the quote (`valueInSpans`)**:
   - For `deadline`, `chrono-node` compares the parsed day and month of `value` against dates parsed in the matched quote span(s).
   - Otherwise, every number in `value` must appear in the matched span(s), and every non-stopword content word must appear in the matched span(s) (with light plural tolerance such as `cakes` / `cake` and `bakeries` / `bakery`).
   - If the value goes beyond the quoted text, the point is marked `Unclear` (`value goes beyond the quote`).
3. **Exclusion / negation (`hasNegationBefore`, `hasHindiNegation`)**: The request is split into clauses (`.`, `,`, `;`, `!`, `?`, newlines, and `but`). If an English negation cue (`no`, `not`, `without`, `skip`, `no need for`, etc.) appears before the value—ignoring exceptions like `no later than` or `no more than`—or a Hindi-English negation cue (`nahi chahiye`, `nahi`, `nahin`, `mat`, `bina`) appears anywhere in the clause outside the value itself, the point is given sub-label **`Excluded`** and placed under **Out of scope** in the brief.
4. **Hedging (`hasHedge`)**: If the point is not excluded, the clause (with negation exceptions like `no later than` stripped first so `later` doesn't falsely trigger) is checked for uncertainty cues (`maybe`, `might`, `if possible`, `later`, `optional`, `probably`, `i think`, `not sure`, `shayad`, `baad mein`, etc.). Hedged points are marked `Unclear` with sub-label **`Hedged`**.
5. **Budget & style specificity**:
   - A `budget` value with no digits (e.g. `"flexible"`) is marked `Unclear` (`no amount given`).
   - A `design_style` point whose quote span contains any vague term (`modern`, `simple`, `clean`, `sleek`, `sundar`, etc.) is marked `Unclear` (`vague style words`).
6. **AI `unclear` stays `unclear`**: If the AI marked `suggested_label: "unclear"`, the verifier never promotes it to `Confirmed`.
7. **Conflict detection (`markConflicts`)**: For 8 single-value decisions (`deadline`, `budget`, `pages`, `revisions`, `content_provider`, `hosting_domain`, `payment_terms`, `design_style`), if two or more non-excluded `Confirmed` points have differing normalised values, all of them are marked `Unclear` with sub-label **`Conflict`** (`two statements disagree`).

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

## Reply Parser (Improvement 2)

`src/core/replyparser.ts` parses client answers pasted into the **Paste client reply** box (`ReplyBox`) following a strict **never guess** rule:

- **Supported clean formats**:
  - Numbered answers with or without separators and prefixes: `1b 2a 3c`, `1-b, 2-a`, `1) b 2) c`, `1.b`, `1:b`, `Q1 b`, `q1b`, multiline (`1b\n2a`), uppercase/lowercase (`1B 2C`), and polite greetings/emojis (`Hi sir, 1) b, 2: c, 6a please 🙏`).
  - Repeated identical answers (`1b 2a 1B`) are accepted once.
  - Pure positional replies when no numbered tokens exist and only polite filler words, neutral punctuation, and emojis surround single option letters matching the exact question count (e.g. `b a c d a b`, `b, a, c, d, a, b`, `bacdab`).
- **Left open (`unresolved`, never guessed)**:
  - Hedged answers (`1b maybe 2c`, `1b?`, `1b i think`, `maybe b a c d a b`).
  - Multiple letters for one question (`2 a and b`, `2 a/b`).
  - Conflicting answers for the same question (`1b 2a 1c`).
  - Bare question numbers without a letter (`1 2a 3c`, `Q1, 2a`), out-of-range question numbers (`7a`, `0a`), or non-existent option letters (`6c`).
  - Incomplete positional replies (`b a a`, `bac`) or free-text replies (`Let's discuss this on a quick call tomorrow`).
- Clean answers become `Confirmed` points (`Client reply`), supersede earlier `Unclear` points for those decisions, and produce an updated **`v2`** brief with `(updated)` line highlights against **`v1`**.

## Scope Spread (Improvement 3, Optional)

`src/core/spread.ts`, `src/pipeline.ts` (`deriveSpreadInput`, `parseBudgetMaxRupees`, `orderQuestionsBySpread`), and `src/components/SpreadPanel.tsx` implement an optional internal effort and fee estimator:

- **Off by default**: Spread stays off (`Off`) until a rate preset (`Student`, `Mid-level`, `Studio`) or `Custom rates` is picked in `SpreadPanel`, and every rate field (`setupDays`, `perPageDays`, `contentPerPageDays`, ordering options, `hostingSetupDays`, and optional `dayRate`) is editable.
- **Min–max estimate (`estimateSpread`)**: Maps confirmed checklist decisions (`pages`, ordering type in `features`, `content_provider`, `hosting_domain`) into a min–max day range (and rupee range when `dayRate` is set), leaving unconfirmed inputs open (`null`) and marking open-ended page inputs (`null` or `more`) as `openEnded`.
- **Question ranking (`rankQuestionsBySpread` / `orderQuestionsBySpread`)**: When a preset is active, open follow-up questions are ordered by worst-case spread width removed while keeping `budget`, `revisions`, and `hosting_domain` (`ALWAYS_ASK`) prioritised and capped at 6 questions.
- **Budget warning (`budgetFlag`)**: Flags `below_estimate` in `SpreadPanel` when a confirmed client budget ceiling (`parseBudgetMaxRupees`) is below `spread.minMoney`.
- **Private to the freelancer (`"your estimate"`)**: Spread figures and warnings are labelled `"your estimate"` / `"Never shared with the client"` in the UI and never appear in the generated brief or client WhatsApp messages.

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

## Tests & Evaluation

### Unit & integration tests

```bash
npm test
```

Runs `vitest run` across the test suite.

### Evaluation harness

```bash
npm run eval
```

Runs `vitest run eval` (`eval/eval.test.ts`), evaluates the datasets below, and writes `eval/results.md`.

### Latest Evaluation Numbers (`eval/results.md`, generated 2026-12-10)

> **Important caveat:** Both `eval/requests.json` and `eval/tricky.json` use hand-written **simulated AI outputs** (`simulatedAi`), not live LLM calls. The live model suite (`gpt-6-luna` via `api/_lib/openai.ts`) ran 5 requests (**5/5 succeeded**, **0** Invented-Confirmed, avg **4.4/10** checklist decisions covered; per-point verifier trace in `eval/live-trace.md`). Live-model results reflect **one run per request** and **vary between runs** due to model non-determinism.

| Suite | Mode / Source | Result | Invented-Confirmed (target 0) | Notes |
| --- | --- | --- | --- | --- |
| Requests (5) | Simulated AI (`eval/requests.json`) | Avg **4.4/10** checklist decisions covered | **0** | Hand-written `simulatedAi` (`bakery` 4/10, `coaching-classes` 5/10, `clothing-boutique` 5/10, `gym-hinglish` 4/10, `architect-portfolio` 4/10) |
| Tricky suite (25) | Simulated AI (`eval/tricky.json`) | **25/25** passed | **0** | Failing IDs: none (negation 4/4, hedge 4/4, conflict 3/3, hidden-instructions 3/3, hindi-english 4/4, empty-or-greeting 2/2, very-long 2/2, non-website 3/3) |
| Reply parser (38) | Deterministic (`eval/replies.json`) | **38/38** passed | n/a | Clean parsed: **18/18**; Ambiguous left open: **20/20** |
| Optional stimuli | `eval/stimuli.json` | Not present | n/a | Optional 20-request rules-only dataset not added yet |
| Live model | OpenAI (`api/_lib/openai.ts`) | **5/5** succeeded (`gpt-6-luna`), Avg **4.4/10** checklist decisions covered | **0** | Model: `gpt-6-luna` (one run per request, varies between runs; trace in `eval/live-trace.md`) |

#### Live model (`gpt-6-luna`, one run per request, varies between runs)

- Model: `gpt-6-luna`
- Requests run: 5
- Invented-Confirmed: **0**
- Avg checklist decisions covered: **4.4/10**

| ID | Label | Confirmed | Unclear | Excluded | Dropped | Invented-Confirmed | Checklist Covered | Error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `bakery` | Bakery website | 4 | 3 | 1 | 0 | 0 | 5/10 | — |
| `coaching-classes` | Coaching institute (vague) | 5 | 3 | 0 | 0 | 0 | 5/10 | — |
| `clothing-boutique` | Clothing boutique (ecommerce) | 6 | 1 | 0 | 0 | 0 | 5/10 | — |
| `gym-hinglish` | Gym (Hinglish) | 2 | 2 | 1 | 0 | 0 | 3/10 | — |
| `architect-portfolio` | Architect portfolio (short & vague) | 3 | 1 | 1 | 0 | 0 | 4/10 | — |

## Known Limitations

- **In-memory rate limiter resets per serverless instance**: `api/_lib/ratelimit.ts` allows 15 requests per 10 minutes per IP using an in-memory `Map`. Counters reset on cold starts and are not shared across instances (Upstash Redis is noted in code comments as a future option, not implemented).
- **`localStorage` only**: Request text, analysis results, label overrides, brief edits, and client replies are stored only in browser `localStorage` (`briefready:state:v1`). There is no server-side storage or user accounts.
- **Stateless AI with no character coordinates & partial PII masking**: Each AI call is stateless with no memory across messages, and the model returns verbatim quote strings rather than character coordinates (`spans` are resolved deterministically in `src/core/verifier.ts` via `findInOriginal`). Client-side masking (`maskPersonalInfo`) masks emails, URLs, UPI IDs, and phone numbers, not person names or street addresses—review the preview before sending.
- **Small Hindi-English word list**: Hinglish support in `src/core/rules.ts` is limited to a small fixed list of vague words (`jaldi`, `achha`, `accha`, `mast`, `sundar`, `badhiya`), negation cues (`nahi chahiye`, `nahi`, `nahin`, `mat`, `bina`), hedge cues (`shayad`, `baad mein`, `baad me`, `kabhi`, `agar ho sake`), and two date cues (`aaj`, `agle hafte`; `kal` is deliberately ignored as ambiguous).
- **Model omissions show as `Missing`**: When AI extraction succeeds (`aiAvailable: true`), any checklist decision with zero extracted/verified points is marked `Missing`—if the model overlooks a point that was actually written in the request, it will appear as `Missing` until added manually or via follow-up questions.
- **Live-model eval not run without credentials**: Simulated AI suites test the verifier and pipeline deterministically using `simulatedAi` fixtures; live OpenAI extraction accuracy is only measured when `OPENAI_API_KEY` and `OPENAI_MODEL` are provided.

## Disclosure

- **Model**: The OpenAI model used in the live deployment and by the live eval is `gpt-6-luna`, configured via the `OPENAI_MODEL` environment variable.
- **AI coding assistance**: Code in this repository was written with AI coding assistance (Claude Code orchestrating, Google Antigravity `agy` agents writing code) and reviewed and tested by the owner/orchestrator.
- **Open-source libraries** (from `package.json`):
  - `react` / `react-dom` — MIT
  - `vite` — MIT
  - `vitest` — MIT
  - `chrono-node` — MIT
  - `typescript` — Apache-2.0
  - `oxlint` — MIT
  - `@vercel/node` — MIT
- **License**: This project is licensed under the [MIT License](LICENSE) (Copyright (c) 2026 Ratnesh Singh).
