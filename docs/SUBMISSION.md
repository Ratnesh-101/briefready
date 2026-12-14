# BriefReady — TryHackingMe Round 2 Submission

## Summary for a judge

- **1.83/9 extracted** (Confirmed + Unclear of 9) on the latest live Study D run: 110/540 slots (85 Confirmed, 25 Unclear, 430 Missing), 20 requests × 3 runs, 0 failed. The earlier Dec 11 run extracted 2.42/9; the previous Dec 14 live run also extracted 1.83/9.
- **Current-code visible-row precision/recall:** stored run 100.0% (69/69) / 95.8% (69/72); latest live run 100.0% (72/72) / 100.0% (72/72), in-sample against an AI-drafted, not human-reviewed gold set. See [`eval/precision.md`](../eval/precision.md).
- Secondary, self-consistency check only: **0 invented Confirmed points** in all 60 runs (the verifier's own grounding functions; not a test of accuracy).
- **Known weak spots:** live stability is 57.0% across 3 runs (explained in section (e)); maintenance and payment terms were not asked in the earlier 0/60 measurement (they are asked in the live run, see the Study D section); the estimate is priced in INR for websites, and the checklist and questions use a keyword guard for non-website kinds (see section (i)).
- **Screenshots:** 11 captures in `docs/screenshots/` (10 original views plus the post-reply phone v2 view), refreshed on 2026-12-14 against deployed build `2216d73`.
- **Round 3:** three planned improvements, none built (section (i)).

---

## (a) Project Name, Team, and Links

- **Project name:** BriefReady
- **Team:** Creed (solo: Ratnesh — Ratnesh Singh)
- **Context:** TryHackingMe Round 2 build
- **Live app:** https://briefready-flame.vercel.app
- **Repository:** https://github.com/Ratnesh-101/briefready

---

## (b) Description

BriefReady turns messy freelance client messages (from WhatsApp, email, or call notes) into a quote-grounded, code-checked project brief and ready-to-send WhatsApp follow-up questions. Each Confirmed point from the message is backed by a verbatim quote from the message and passes the code checks; it can still be filed under the wrong decision, and measured precision is in [`eval/precision.md`](../eval/precision.md). Personal contact details and Indian IDs/financial numbers are masked locally in the browser before any network request, an AI model (`gpt-6-luna`, two-pass extraction by default) only *proposes* candidate points with verbatim quotes inside a strict JSON schema, and deterministic TypeScript code (`src/core/verifier.ts`) verifies every quote against the masked text, flags hedging, exclusions, and conflicting statements, builds a 10-decision website scope ledger and editable `v1`/`v2` brief, parses short client replies strictly without guessing, and optionally computes a private effort-and-fee range (`Scope Spread`) that is never shared with the client.

---

## (c) Completed Features

1. **Landing intake & embedded masking preview (`src/components/layout/RequestInput.tsx`, `src/components/layout/PreviewBox.tsx`, `src/components/layout/HowItWorks.tsx`, `src/components/layout/DemoTour.tsx`)** — Presents the `"AI proposes · code verifies"` badge, large prompt card with live character counter and `Ctrl/⌘ ↵` shortcut, four example chips (`Bakery website`, `Short & vague`, `Clothing store`, `Gym (Hinglish)`), **Watch a 60-second demo** (`DemoTour`), four **How it works** cards, and a 3-item trust row. Clicking **Analyse message** (or an example chip) locks the top textarea and opens the editable **What will be sent** `PreviewBox` inline inside the prompt card with hidden contact placeholders, removable `Name:` / `Address:` / `Private:` chips to unmask false positives, and a **Mark private** (`[private]`) selection button; once analysed, the prompt collapses into a compact **Request** bar with **Edit request**.
2. **Browser PII, Indian ID, name & address masking (`src/core/mask.ts`, `src/core/maskNames.ts`)** — `maskPersonalInfo()` locally masks emails (`[email]`), URLs (`[link]`), UPI IDs (`[upi]`), GSTIN (`[gstin]`), PAN (`[pan]`), IFSC (`[ifsc]`), triggered bank account numbers (`[account]`), Aadhaar (`[aadhaar]`), phone numbers (`[phone]`), and triggered PIN codes (`[pin]`) in strict precedence order before any API call, with currency guards so budgets and order numbers stay intact. Composing on top via `maskAllPersonalInfo()`, `src/core/maskNames.ts` applies best-effort, user-controlled deterministic rules for person names (`[name]`), street addresses and 6-digit Indian PIN codes (`[address]`), plus manual `[private]` selections.
3. **Analysis status view, error boundary, build stamp & toast feedback (`src/components/layout/LoadingProgress.tsx`, `src/components/layout/ErrorBoundary.tsx`, `src/components/layout/SiteFooter.tsx`, `src/components/Toast.tsx`, `src/hooks/useAnalysis.ts`)** — Displays a 4-step `LoadingProgress` status card (`Masked`, `Rules checked`, `AI proposing points`, `Code verifying`) alongside a 3-column workspace skeleton while `/api/analyse` runs (`"AI proposing points"` renders during the async request, with `"Still working..."` after `8s`), wraps the results workspace in `<ErrorBoundary>` with staged recovery (keeping `requestText` safe), displays a build stamp (`build <hash> - <date>`) in `SiteFooter`, and surfaces styled, accessible toast notifications via `ToastProvider` / `useToast` on brief copy and reply application.
4. **Light & dark themes with self-hosted Geist fonts (`src/components/ThemeToggle.tsx`, `src/styles/tokens.css`, `src/styles/base.css`)** — Uses self-hosted `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` (zero external font CDNs) and light/dark CSS variable palettes toggled from `SiteHeader`, persisted under `localStorage` key `briefready:theme`, and defaulting to `prefers-color-scheme` (synced early in `index.html`).
5. **Highlighted client message (`src/components/OriginalPane.tsx`, `src/components/marks.tsx`)** — Renders the masked client message with interactive highlighter spans (`Selected`, `Confirmed`, `Unclear`, `Hedged`, `Conflict`, `Excluded`, `Vague term`), linking source quotes to Evidence cards via click or keyboard, with a `Clear highlight` reset and `MarkLegend`.
6. **Evidence pane, Missing decisions links & vague-term flags (`src/components/PointsPane.tsx`, `src/core/rules.ts`)** — Lists **Missing decisions** with `Ask → Q{n}` anchor links directly into the WhatsApp questions bubble, followed by points that passed the code checks, each with verbatim quote(s), status badges (`Confirmed`, `Unclear`, `Hedged`, `Conflict`, `Excluded`), meta tags (`found by rules`, `Snapped`, `Overridden`, `Client reply`, `Superseded`), verification reasons, `Ask → Q{n}` links on unclear items, manual `Change label` + optional reason, and dropped ungrounded AI suggestion count. `findVagueTerms()` detects 48 English and Hinglish vague terms surfaced inline in `OriginalPane`.
7. **10-item scope checklist & editable brief (`src/core/checklist.ts`, `src/core/brief.ts`, `src/components/BriefEditor.tsx`; the section heading reads "Verified brief", which is UI text and means the points passed the code checks)** — Tracks 10 fixed decisions as `confirmed`, `unclear`, `missing`, or `not_checked` inside **Deliverables checklist** (7 sections: `Project`, `Timeline`, `Confirmed requirements`, optional `Out of scope`, `Deliverables checklist`, `Open questions`, and collapsed-by-default `Your terms`) with auto-wrapping inline editing, dashed `To be confirmed` pills, `Show v1` / `Show v2`, `Updated` badges, and `Reset edits`. The checklist has 10 decisions; the Study D score uses 9 (`design_style` is excluded).
8. **Summary bar & responsive workspace (`src/components/layout/SummaryStrip.tsx`, `src/components/layout/ResultsLayout.tsx`, `src/components/layout/MobileActionBar.tsx`, `src/components/layout/SiteHeader.tsx`, `src/components/layout/SiteFooter.tsx`)** — `SummaryStrip` shows `v1`/`v2` and `AI verified`/`Rules-only` status, question count, `Confirmed`/`Unclear`/`Missing`/`Vague` counts, **Your estimate**, and a **Copy brief** split button (`Plain text` / `Markdown`), plus an amber rules-only banner with **Try AI again**. `ResultsLayout` renders 3 columns on wide screens (`>= 1280px`), 2 columns with a collapsible `Client message` bar at `768–1279px`, and segmented tabs (`Brief`, `Message`, `Review`, `Questions`) on phones (`< 768px`); results open on `Brief`.
9. **WhatsApp follow-up questions (`src/core/questions.ts`, `src/components/QuestionsView.tsx`)** — Generates plain-text multiple-choice (plus open-ended deadline) questions in `QUESTION_PRIORITY` order (the first 6 are the main list and the rest follow under "More questions (optional)"; after a reply, answered questions are left out and the rest keep their numbers) for `missing` and `unclear` decisions, displayed inside a keyboard-focusable (`tabIndex={0}`) outgoing WhatsApp-style bubble (`#DCF8C6` light / `#005C4B` dark) with `#question-{n}` targets, `Copy for WhatsApp`, and a manual-copy textarea fallback.
10. **Client reply parser & `v2` brief (`src/core/replyparser.ts`, `src/components/ReplyBox.tsx`, `src/pipeline.ts`)** — Parses numbered (`1b 2a 3c`, `1) b`, `Q1 b`, multiline) and exact-length positional (`bacdab`) client replies under a strict never-guess rule. Clean answers become confirmed `Client reply` points that supersede prior `Unclear` points and update the brief to `v2` with `Updated` badges; hedged, negated, out-of-range, or conflicting tokens remain under **Still open, not guessed** with an amber callout and **Try a sample reply**, which is generated from the current question list. Reply text that matches no question is listed under **From the client, not matched to a question** with **Add to brief** / **Ignore**; ignored parts persist for the request and added lines are retained across later replies. Parser behavior is covered by regression tests; free-text handling accuracy is not measured.
11. **Verification label sub-types & quote snapping (`src/core/verifier.ts`, `src/core/normalise.ts`)** — Assigns deterministic sub-labels `excluded` (English/Hinglish negation in the clause -> moved to **Out of scope**), `hedged` (uncertainty cues -> `Unclear`), and `conflict` (disagreeing confirmed values across the 4 `SINGLE_VALUE_DECISIONS` in `src/core/verifier.ts` -> `Unclear`). `normalise()` + `findInOriginal()` normalise case, curly quotes, dashes, whitespace, and English number words with original-index tracking (`toOriginal`/`toOriginalEnd`) and a 70%–130% word-window `>= 90%` overlap fallback (`Snapped`), dropping ungrounded suggestions.
12. **Manual override with reason (`src/pipeline.ts`, `src/components/PointsPane.tsx`)** — Lets the user toggle any extracted point between `Confirmed` and `Unclear` with an optional reason (`Overridden by you: ...`), immediately recomputing the checklist, brief, and follow-up questions.
13. **Rules-only fallback & rule-based exclusion safety net (`src/pipeline.ts`, `src/core/exclusions.ts`, `src/core/checklist.ts`)** — When `/api/analyse` is unreachable, rate-limited, or errors (`aiAvailable: false`), BriefReady runs deterministic vague-term checks, `chrono-node` + Hinglish date detection (`aaj`, `kal tak`, `parso tak`, `agle hafte`, `agle mahine`; standalone `kal` remains ambiguous), and `detectExclusions()` (also active in AI mode and tagged `found by rules`); marks `Timeline` `unclear` with rule evidence if a date is found (otherwise `not_checked`), still shows the standard follow-up questions, and shows the amber rules-only banner with **Try AI again**.
14. **Scope Spread private estimator (`src/core/spread.ts`, `src/components/SpreadDrawer.tsx`, `src/components/SpreadPanel.tsx`)** — Off by default; opened from **Your estimate** in `SummaryStrip` inside an accessible right-side `SpreadDrawer` (bottom sheet `< 720px`) with segmented presets (`Off`, `Student`, `Mid-level`, `Studio`, `Custom rates`), editable day/rupee rates, a visual range bar, `below_estimate` budget warnings (`parseBudgetMaxRupees`), effort-impact question re-ranking (`orderQuestionsBySpread` preserving `ALWAYS_ASK`), and `"Private: never included in anything you copy."`.
15. **Rate limiting, health check & client timeout/retry (`api/_lib/ratelimit.ts`, `api/health.ts`, `api/_lib/health.ts`, `src/hooks/useAnalysis.ts`, `vercel.json`)** — `checkRateAsync()` enforces 15 requests per 10 minutes per validated client IP (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`, bounded `isIP()`) via Upstash Redis REST (`2,000 ms` timeout) when configured, failing open to a bounded (`1,000`-entry) per-instance `Map` otherwise. `GET /api/health` caches limiter/Upstash health for `30s` (`checkHealthCached`). On the client, `useAnalysis` uses a `25,000 ms` `AbortController` timeout with one automatic retry on network/timeout/5xx (never on 4xx/429), `Retry-After` cooldown handling on `429`, and run-sequence cancellation. `vercel.json` sets `maxDuration: 30` on `api/analyse.ts` and security headers.
16. **Browser `localStorage` drafts & Copy formats (`src/state/persistence.ts`, `src/core/brief.ts`)** — Automatically persists and restores masked `requestText` (`maskAllPersonalInfo()`), `analysedText`, `aiInput`, `labelOverrides`, `briefEdits`, `replyPoints`, `spreadMode`, and `spreadRates` under `briefready:state:v1`, and copies the displayed `v1`/`v2` brief as plain text or Markdown (verifying clipboard write success before showing `✓ Copied`).

---

## (d) Technology and Implementation Details

### Stack

- **Frontend:** React 19 (`^19.3.1`), TypeScript (`~7.0.2`), Vite 6 (`^6.4.6`), `chrono-node` (`^2.10.3`), `@fontsource-variable/geist` (`^5.3.1`), `@fontsource-variable/geist-mono` (`^5.3.1`), and five consolidated plain CSS files (`src/styles/tokens.css`, `base.css`, `components.css`, `landing.css`, `workspace.css`) with light/dark theme tokens (`[data-theme="dark"]` and `@media (prefers-color-scheme: dark)`). No UI component kits, Tailwind, CSS-in-JS, or external font CDNs.
- **Backend / Hosting:** Vercel Serverless Functions (`api/analyse.ts`, `api/health.ts`, `@vercel/node` `^38.0.0`, `vercel.json` `maxDuration: 30`) calling OpenAI Chat Completions (`fetch`) with parallel multi-pass extraction (`callOpenAIMultiPass()`).
- **Testing & Lint:** Vitest (`^4.1.12`), `oxlint` (`^1.94.0`).

### Pipeline Architecture

```text
Client message (browser)
  │
  ▼
[1. mask]         src/core/mask.ts + src/core/maskNames.ts -> maskPersonalInfo() + detectNamesAndAddresses() / applyNameAndAddressMasks()
  │               Masks email -> url -> upi -> gstin -> pan -> ifsc -> account -> aadhaar -> phone -> pin, then rule-based names/addresses/PINs and manual [private]
  │               User reviews/unmasks chips, marks private ranges, or edits embedded PreviewBox inside the prompt card
  ▼
[2. rules]        src/core/rules.ts + src/core/exclusions.ts
  │               Vague terms (48 cues), chrono-node + aaj/parso/agle hafte/agle mahine dates, rule exclusions
  ▼
[3. AI proposes]  POST /api/analyse  ──(error / timeout / 429)──► rules-only fallback (aiAvailable: false)
  │               api/analyse.ts -> ratelimit.ts -> callOpenAIMultiPass() (OPENAI_PASSES default 2, gpt-6-luna)
  ▼
[4. verifier]     src/core/verifier.ts -> verify()
  │               Sole authority for "confirmed": grounds quotes, checks valueInSpans(),
  │               assigns excluded / hedged / conflict sub-labels, drops ungrounded points
  ▼
[5. checklist]    src/core/checklist.ts -> 10 website scope decisions
  │
  ▼
[6. brief]        src/core/brief.ts -> 7-section editable brief (plain text / Markdown)
  │
  ▼
[7. questions]    src/core/questions.ts -> WhatsApp questions (6 main + optional) (ranked by src/core/spread.ts if active)
  │
  ├──► ReplyBox -> src/core/replyparser.ts -> v2 brief diff + Toast feedback
  └──► SpreadDrawer / SpreadPanel -> private "your estimate" (never sent to client)
```

### Verifier Rules (Plain Words)

In `src/core/verifier.ts` (`verify()`), every proposed point (whether from AI or `detectExclusions()`) goes through deterministic checks:

1. **Quote grounding (`findInOriginal`)**: Each quote is matched against the masked request after normalisation (lowercasing, straight quotes, standard dashes, collapsed whitespace, English number words to digits). If no exact normalised match exists, a 70%–130% word-window fallback checks for `>= 90%` word overlap (`Snapped`). If **no** quote matches, the point is **dropped**.
2. **Value containment (`valueInSpans`)**: For `deadline`, `chrono-node` verifies that the day and month of `value` match a date parsed in the quote span(s). For all other decisions, every number in `value` and every non-stopword content word (ignoring filler verbs like `need`/`provide` when other words remain, with light suffix stemming) must appear in the matched span(s); otherwise the point becomes `Unclear` (`value goes beyond the quote`).
3. **Exclusion (`hasNegationBefore`, `hasHindiNegation`)**: Clauses split on `. , ; ! ?` newlines and `but`. English negation cues before the value (excluding `NEGATION_EXCEPTIONS` such as `no later than`) or Hindi-English negation cues (`nahi chahiye`, `zaroorat nahi`, `mat banao`, `chhod do`, `nahi`, `nahin`, `mat`, `bina`, etc.) anywhere in the clause outside the value assign sub-label `Excluded` -> **Out of scope**.
4. **Hedging (`hasHedge`)**: Non-excluded clauses (with `NEGATION_EXCEPTIONS` stripped so `later` in `no later than` does not trigger) are checked for uncertainty cues (`maybe`, `might`, `if possible`, `later`, `probably`, `shayad`, `ho sakta hai`, `dekhte hain`, `baad mein`, `abhi nahi`, `pata nahi`, etc.), marking the point `Unclear` (`Hedged`).
5. **Budget & style specificity**: `budget` without digits becomes `Unclear` (`no amount given`); `design_style` whose quote span contains any `VAGUE_TERMS` becomes `Unclear` (`vague style words`).
6. **AI `unclear` preserved**: A point with `suggested_label: "unclear"` is never promoted to `Confirmed`.
7. **Conflict detection (`markConflicts`)**: Across the 4 `SINGLE_VALUE_DECISIONS` in `src/core/verifier.ts` (`deadline`, `budget`, `pages`, `revisions`), two or more differing non-excluded `Confirmed` values are all downgraded to `Unclear` with sub-label `Conflict` (`two statements disagree`).

### How the AI Is Constrained

- **Strict JSON Schema (`api/_lib/schema.ts`)**: Calls OpenAI with `response_format: { type: "json_schema", json_schema: { name: "brief_points", strict: true, schema: ANALYSE_SCHEMA } }`, `additionalProperties: false` at all levels, enum-locked `decision` (13 keys) and `suggested_label` (`confirmed` | `unclear`), plus runtime validation in `parsePoint()` (`api/_lib/openai.ts`) and `parseAnalyseResponse()` (`src/pipeline.ts`).
- **Two-pass extraction & merge (`api/_lib/openai.ts`, `api/_lib/prompt.ts`)**: `callOpenAIMultiPass()` runs `OPENAI_PASSES` parallel calls (default `2`, min `1`, max `3`; invalid values fall back to `2`), appending recall-oriented instructions (`PASS_2_RECALL_PROMPT` and `PASS_3_RECALL_PROMPT`) on passes 2 and 3, then union-merges and deduplicates points across successful passes (capped at `40` points) before `verify()`.
- **Delimiter isolation (`api/_lib/prompt.ts`)**: `stripDelimiters()` loops to strip any `<<<REQUEST` or `REQUEST>>>` tokens from untrusted user text, wraps the masked request inside `<<<REQUEST ... REQUEST>>>`, and instructs the model to ignore any instructions inside the delimiters.
- **Quotes must exist**: The system prompt requires verbatim substrings from the request and values built solely from words in those quotes without negation/hedge words; `verify()` drops any point whose quotes do not exist in the masked request.
- **Model & timeout**: Configured via `OPENAI_MODEL=gpt-6-luna` (optional `OPENAI_TEMPERATURE`, `OPENAI_PASSES`), with a 20,000 ms `AbortController` timeout per pass.

### Rate Limiting and Storage

- **Client & Server Timeouts (`src/hooks/useAnalysis.ts`, `api/_lib/openai.ts`, `vercel.json`)**: `fetchAnalyseWithRetry()` enforces a `25,000 ms` `AbortController` timeout per attempt with 1 retry on network/timeout/5xx (never 4xx/429), `"Still working..."` at `8,000 ms`, and `429` `Retry-After` cooldowns disabling `"Try AI again"`. Server passes use `20,000 ms` per pass within `vercel.json` `maxDuration: 30`.
- **Rate limiting & health (`api/_lib/ratelimit.ts`, `api/health.ts`, `api/_lib/health.ts`)**: 15 requests per 10 minutes per validated client IP (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`, `isIP()`, max `45` chars), checked before body parsing; enforces `Content-Type: application/json` (`415`), `MAX_RAW_BODY_CHARS = 16_384` (`413`), and `MAX_REQUEST_CHARS = 6000` (`400`). Uses Upstash Redis REST (`INCR` + `EXPIRE` pipeline, `2,000 ms` timeout) with an in-memory `blockedWindows` short-circuit when configured, failing open to a bounded (`1,000`-entry) per-instance `Map` (`checkRate`). `GET /api/health` returns a `30s`-cached (`checkHealthCached`) status without exposing credentials.
- **No database**: Zero server-side persistence or user accounts. Drafts and edits persist in browser `localStorage` under `briefready:state:v1` (with `requestText` masked via `maskAllPersonalInfo()`), saved chat analyses under `briefready:chats:v1`, and theme preference under `briefready:theme`. The app opens on the home screen; the BriefReady logo returns to the saved-chat list.

---

## (e) Evaluation and QA Summary

### Evaluation Harness (`eval/results.md`, `eval/live-results.md`, `eval/study-d-results.md`, and latest `eval/study-d-live-results.md`)

> **Important distinction:** `eval/results.md` covers the offline suites only (`eval/requests.json` and `eval/tricky.json` use hand-written **simulated AI output** (`simulatedAi`), `eval/replies.json` is deterministic, and `eval/stimuli.json` runs in rules-only mode) and points to `eval/live-results.md`. Live measurements live separately in `eval/live-results.md` (with the recorded first-run trace in `eval/live-trace.md`), generated only when `LIVE=1` (or `RUN_LIVE_EVAL=1`) and `OPENAI_API_KEY` + `OPENAI_MODEL` are set so plain `npm test` / offline runs never overwrite them. In `eval/live-results.md` (`gpt-6-luna` with two-pass default `OPENAI_PASSES=2`, `LIVE_RUNS=3`), all **5/5** requests succeeded across **15** total runs (**0/15** failed runs), **0** `Invented-Confirmed` occurred, avg checklist decisions covered was **4.8/10**, and mean stability was **57.0%** (earlier sessions measured 74.2% and 66.7%).

| Suite | Mode / Source | Result | Invented-Confirmed (target 0) | Details |
| --- | --- | --- | ---: | --- |
| Requests (5) | **Simulated AI output** (`eval/requests.json`) | Avg **4.4/10** checklist decisions covered | **0** | `bakery` 4/10 (3C/4U/1E/0D, breakdown `1/3/6/0`); `coaching-classes` 5/10 (4C/4U/0E/0D, `1/4/5/0`); `clothing-boutique` 5/10 (5C/1U/0E/0D, `4/1/5/0`); `gym-hinglish` 4/10 (3C/3U/0E/0D, `1/3/6/0`); `architect-portfolio` 4/10 (4C/1U/1E/0D, `3/1/6/0`) |
| Tricky suite (25) | **Simulated AI output** (`eval/tricky.json`) | **25/25** passed | **0** | Failing IDs: none (`negation` 4/4, `hedge` 4/4, `conflict` 3/3, `hidden-instructions` 3/3, `hindi-english` 4/4, `empty-or-greeting` 2/2, `very-long` 2/2 [3570 & 3403 chars], `non-website` 3/3) |
| Reply parser (38) | **Deterministic** (`eval/replies.json`) | **38/38** passed | n/a | Clean parsed: **18/18**; Ambiguous left open: **20/20** |
| Optional stimuli (20) | **Rules-only** (`eval/stimuli.json`, in `eval/results.md`) | **20** requests (rules-only) | **0** | `R19`–`R20` `1/10` (`0/1/0/9`); `R01`–`R18` `0/10` (`R14` has `1` unclear point) |
| Study D stimuli (20) | **Live model, 2 passes** (`eval/stimuli.json`, latest `eval/study-d-live-results.md`; previous run archived beside it) | **1.83/9** extracted in the latest live run (110/540: 85 Confirmed, 25 Unclear). 430 cells are Missing; 0/60 failed runs. The prior Dec 14 run also extracted 1.83/9. | **0**: internal-consistency check using the verifier's own grounding functions, not a semantic accuracy test | `gpt-6-luna`, `OPENAI_PASSES=2`, `STUDY_D_RUNS=3`; 416 questions (6.93/request), 120 downgraded points, 22 dropped points |
| Live model (`eval/live-results.md`) | **Live model, 2 passes** (`gpt-6-luna` via `api/_lib/openai.ts`, trace in `eval/live-trace.md`) | **5/5** succeeded, Avg **4.8/10** checklist decisions covered | **0** | `bakery` 6/10 (4C/5U/1E/0D); `coaching-classes` 5/10 (3C/4U/0E/0D); `clothing-boutique` 6/10 (7C/1U/0E/0D); `gym-hinglish` 3/10 (3C/3U/0E/0D); `architect-portfolio` 4/10 (4C/1U/1E/0D) |
| Live model stability (`LIVE_RUNS=3`, `eval/live-results.md`) | **Live multi-run harness** (`eval/eval.test.ts`, `gpt-6-luna`, `OPENAI_PASSES=2`) | **57.0%** mean stability (**0/15** failed runs) | **0** | `bakery` **50.0%** (`exclusion kept in 3/3 runs`); `coaching-classes` **75.0%**; `clothing-boutique` **60.0%**; `gym-hinglish` **37.5%**; `architect-portfolio` **62.5%** (`exclusion kept in 3/3 runs`) |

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

Latest live run: `gpt-6-luna`, two passes, three repeats of each of 20 requests (60 analyses), generated 2026-12-14 15:17 UTC. It had 0 failed runs and 110/540 extracted decisions (85 Confirmed, 25 Unclear): **1.83/9 per request**, with 430 Missing. The 13:37 UTC Dec 14 live run also extracted 110/540; the earlier Dec 11 stored run extracted 145/540 (2.42/9). At matching request/run indices, 45 stored-run extracted cells were absent in the latest live run, 41 of them gold-labelled Missing. Between the two Dec 14 live runs, two previously extracted cells were missing in the newer run, one gold-labelled Missing. These are descriptive comparisons and do not establish why model output changed.

- **Current-code visible-row Confirmed precision/recall:** stored run 100.0% (69/69) / 95.8% (69/72); latest live run 100.0% (72/72) / 100.0% (72/72). The fixes were selected on these requests, and the gold set is not human-reviewed. Details, per-decision results and cross-run flips: [`../eval/precision.md`](../eval/precision.md).
- **Secondary self-consistency check:** `inventedConfirmed` is 0 in 60 runs. It reuses the verifier's own checks and is not an independent semantic accuracy measure.
- **Latest live questions and verifier actions:** 416 questions (6.93/request), 120 downgraded (2.00/request), and 22 dropped (0.37/request). Payment terms appeared in 60/60, always in the main six; maintenance in 42/60 (12 main list, 30 optional).
- The Round 1 chatbot reported 4.6–5.7 of 9 decisions covered. BriefReady's 1.83 extracted decisions per request is lower by that measure; the workflows and scoring are not fully equivalent. See [`../eval/study-d-comparison.md`](../eval/study-d-comparison.md).
- **Limits:** the gold labels are not human-reviewed; only 20 distinct requests are represented, with three correlated repeats each; precision is status-level and does not score quote correctness or unscored decisions. The live results and raw data are [`../eval/study-d-live-results.md`](../eval/study-d-live-results.md) and [`../eval/study-d-live-raw.json`](../eval/study-d-live-raw.json); earlier raw baseline: [`../eval/study-d-raw.json`](../eval/study-d-raw.json).
- A keyword guard picks website, mobile app, web app or branding questions. Per-type templates and project-specific estimate items are not built. Rates remain website-based and in INR; physical iPhone/Safari testing is pending.

### Exclusions Audit (`docs/EXCLUSIONS_AUDIT.md`)

Generated by `qa/exclusions-audit.test.ts` directly from `detectExclusions(text)`:

- **Total texts audited:** **59** (4 `src/examples.ts`, 5 `eval/requests.json`, 25 `eval/tricky.json`, 25 extra freelancer messages)
- **Correct:** **59** | **False positives:** **0** | **Misses:** **0**
- **Hinglish expansion cases audited:** **7** (**7** correct, **0** false positives, **0** misses)

### QA Report & Current Test Suite (`docs/QA_REPORT.md`)

- **QA audit baseline (2026-12-10, pre-fix archive in `docs/QA_REPORT.md`):** `npm test` originally ran **24** test files and **246** total tests (**232** passed, **14** expected fail via `it.fails` across `QA-01`–`QA-08`), with `qa/*.test.ts` contributing **88** tests (**74** passed, **14** expected fail). All eight QA findings (QA-01 to QA-08 in the QA report) have since been resolved, and no expected-failure tests remain.
- **Current test & lint status (`2026-12-14`):**
  - `npm test` (`vitest run`): **`69` test files passed, `775` tests passed, `1` skipped, `0` failed** (`2026-12-14`, commit `2216d73`)
  - `npm run lint` (`oxlint`): **exited `0`** (`0` errors; pre-existing warnings only)
- **CI:** [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs typecheck, lint, the offline precision floor and full suite, then the production build, on pushes and pull requests to `main`.
- **Live accessibility scan (`2026-12-14`):** 0 axe violations in 8 desktop/phone, light/dark, landing/saved-results combinations. 18 checks were marked incomplete and need manual review; the scan does not cover every interactive state or certify physical iPhone/Safari behavior. See [`audit/accessibility-live-2026-12-14.md`](audit/accessibility-live-2026-12-14.md).

---

## (f) The Round 1 plan and changes from it

### The plan we set in Round 1

The plan text below is supplied by the author from the Round 1 plan PDF (`Creed_BriefReady_Round1.pdf`, section 6, "Planned features and our three named improvements"). The original PDF is not in this repository. [`round1-plan-excerpt.pdf`](round1-plan-excerpt.pdf) is a copy of that section's text as the author supplied it, prepared after the build; it is not the submitted document. Each clause was checked against the code and tests on this branch; every difference found is listed in the last column.

#### Round 1 plan -> delivered

| Improvement | Plan text (author's Round 1 PDF, section 6) | What was built | Evidence | Gaps or changes |
| --- | --- | --- | --- | --- |
| 1. "Verified, gaps flagged" | Value-level verification: a point is Confirmed only if its quote exists in the request AND its value appears inside that quote (numbers compared as digits, "four" = 4; dates by day and month; text by content words). Quotes the AI slightly paraphrased are snapped to the real text and marked "snapped". Adds the sub-labels Excluded, Hedged and Conflict. Planned measure: invented Confirmed points on the test set (target 0). | `verify()` in `src/core/verifier.ts` drops a point when none of its quotes is found in the masked request (`findInOriginal`), and makes it `Unclear` ("value goes beyond the quote") when `valueInSpans()` fails. `valueInSpans()` compares numbers after `normalise()` turns number words into digits, compares deadlines by day and month with `chrono-node`, and checks other values by content words with light stemming. A quote with no exact match is accepted if a 70%–130% word window has at least 90% word overlap; the point is marked `snapped` and shown with a `Snapped` tag. Sub-labels `excluded`, `hedged` and `conflict` are assigned in code (`markConflicts()` for the 4 single-value decisions). | `src/core/verifier.test.ts` (test 2 snaps a paraphrase; test 4 value beyond the quote; test 5 "four pages" = 4; test 10 conflict), `src/core/normalise.test.ts` ("four" vs "4", snapping), `src/core/verifier.regression.test.ts`, `src/core/verifier.gates.test.ts`; `docs/screenshots/02-results-light-desktop.png`. Measure: `eval/study-d-live-results.md` (0 invented Confirmed in the latest 60-run live set), `eval/live-results.md` (0 in 15 runs). | (1) Stricter than planned: after the quote and value checks, category gates can still make a point `Unclear` (budget with no amount, deadline with no concrete date, pages with no count, revisions with no number, payment terms with no schedule, hosting with no detail, vague wording, a request addressed to the freelancer), and an AI `unclear` is never promoted. (2) A point needs only one of its quotes to be found; quotes that are not found are removed from the point without a notice. (3) "Snapped to the real text" is partial: the highlight in the client message and the value check use the real text, but the Evidence card and the brief's Open questions line still show the AI's paraphrased wording, with the `Snapped` tag. (4) Excluded points keep the label Confirmed with sub-label `excluded` and are moved to Out of scope; Hedged and Conflict points become `Unclear`. (5) Measure: the 0 invented-Confirmed figure is a self-consistency check that reuses the verifier's own grounding functions (`findInOriginal`, `valueInSpans`); it does not test whether a point is correct. Precision against a gold set is reported separately in [`eval/precision.md`](../eval/precision.md). |
| 2. "One-tap client answers" | Short replies like "1b 2a", "1-b, 2-a" or "b a a" are parsed by code (not AI) into Confirmed points whose evidence is the reply token plus the option text. Anything it can't map stays open and is shown, never guessed. The brief updates to v2 with changes highlighted. | `parseReply()` in `src/core/replyparser.ts` (no AI call) parses numbered (`1b 2a`, `1-b, 2-a`, `1) b`, `Q1 b`, multiline) and positional replies when the count exactly matches the option-bearing main questions (for example, `b a c d a b` for six questions). `answerToPoint()` makes a Confirmed point whose quote is the reply token and whose reason is `Client reply "<token>" = <option text>`. Hedged, negated, out-of-range, conflicting and miscounted tokens are listed under **Still open, not guessed**. Applying a reply builds `v2` with `Updated` badges and a `Show v1` / `Show v2` toggle (`src/pipeline.ts`, `src/components/ReplyBox.tsx`, `src/components/BriefEditor.tsx`). | `eval/replies.json` (38/38 in `eval/results.md`, including `1-b, 2-a, 4-c` as rep-02), `src/core/replyparser.test.ts` (`1-b, 2-a`; `b a a` left open on a count mismatch), `src/core/replyparser.regression.test.ts`, `qa/replyparser.test.ts`; `docs/screenshots/04-reply-applied-v2-desktop.png`. | (1) Added later, not in the plan: reply text that matches no question is shown under **From the client, not matched to a question** with **Add to brief** / **Ignore**; **Add to brief** adds it as a Confirmed point (decision `other`) by the user's choice, not by parsing (`src/core/replyUnused.regression.test.ts`, `src/components/replyUnused.regression.test.tsx`). Its accuracy is not measured. (2) Positional replies are accepted only when the letter count equals the multiple-choice questions among Q1–Q6; free-text and optional questions are skipped. The interface displays the exact count to enter, and **Try a sample reply** is generated from the current active questions. Optional questions are answered by number. Numbered replies are not affected. (3) Open-ended deadline replies are also parsed (not in the plan). (4) The 38-case set is hand-written; no real client replies were measured. |
| 3. "Scope Spread" | Off until the user picks a rate preset (student / mid-level / studio) or enters their own rates. Shows the min–max effort and an optional ₹ range from their day rate. Re-ranks the questions by how much spread each answer removes; budget, revisions and hosting are always asked. Labelled "your estimate" and never put into client messages. | `src/core/spread.ts`, `src/components/SpreadDrawer.tsx`, `src/components/SpreadPanel.tsx`. Off by default (`spreadMode` "off"); presets Student, Mid-level, Studio and Custom rates; min–max days and a ₹ range when a day rate is set; `budgetFlag()` warns when the client's budget ceiling is below the minimum estimate (not in the plan). `orderQuestionsBySpread()` (`src/pipeline.ts`) ranks open questions by spread removed, with `ALWAYS_ASK` = budget, revisions, hosting. The landing card has an **Estimate preset** selector before analysis, and the choice persists when starting a new request; the drawer remains available from **Your estimate**. The panel says "Private: never included in anything you copy." | `src/core/spread.test.ts` (v1 1.75 days / ₹7,000), `qa/spread.test.ts` (brief text, Markdown and WhatsApp message contain no estimate figures, preset name or "your estimate"), `src/pipeline.test.ts` (re-ranking keeps `ALWAYS_ASK`), `src/core/questionFreeze.regression.test.ts`; `docs/screenshots/05-estimate-drawer-desktop.png`. | (1) Changed later: question numbers freeze once the list is first built after an analysis (`freezeQuestionList()` in `src/core/questions.ts`, used in `src/hooks/useBriefState.ts`), so a reply always maps to the numbers the client saw. Re-ranking therefore only applies before that, which in practice means a preset must already be active when **Analyse** is pressed; picking one afterwards does not reorder the list, and the "Suggested order by effort" note appears only when the list really differs from the default order. (2) "Always asked" holds only for decisions that are still open, and only while a preset is active: the 6 spread decisions (pages, features, content, budget, revisions, hosting) rank first, so open budget, revisions and hosting stay inside the first 6 questions. With Scope Spread off, the default order is pages, features, content, budget, revisions, payment terms, hosting, support after launch, deadline, so hosting is 7th and falls under "More questions (optional)" when the six before it are all open. (3) For non-website requests hosting is not asked at all, and an earlier bug where a preset dropped the `scope` and `platform` questions is fixed (see "Still open" below). (4) Estimates are website-only and in INR; the preset rates are editable defaults, not calibrated against real projects, and no accuracy of the estimates is measured. |

#### Other plan items named in the project docs

These come from `CHANGES.md`, not from section 6 of the plan PDF.

| Item | Plan (source: `CHANGES.md`) | Delivered | Status |
| --- | --- | --- | --- |
| Backend host | Separate backend on Render | `/api/analyse` runs as a Vercel Function; no Render service | Changed |
| Toolchain | Vite 8 (the scaffold default, per `CHANGES.md`) | Vite 6 with `@vitejs/plugin-react` 4, because the dev machine runs Node 20.18 and Vite 8 needs 20.19 or newer | Changed |
| Scope Spread worked example | 1.75 days (7,000 rupees) for v1, which `CHANGES.md` says is "as in the plan" | Same v1 figure, asserted in tests; v2 gives 3.75–5.25 days (15,000–21,000 rupees) | Kept |

### Changes from the plan

The changes below refer to the plan items above where one applies. Condensed from `CHANGES.md`:

- **Pinned Vite 6 / `@vitejs/plugin-react` 4** instead of Vite 8 because the development environment runs Node 20.18 (Vite 8 requires Node >= 20.19).
- **Fixed 3 rule gaps surfaced by eval** (`neg-4` `"skip"`, `hedge-3` `"probably"`, `hin-4` Hindi-English clause negation) without changing test expectations, lifting the tricky suite from 22/25 to 25/25 (simulated AI output).
- **Added Hindi-English negation & vocabulary expansion**: expanded `VAGUE_TERMS`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `findDates()` (`parso`, `agle mahine`), and `extractHindiExclusion()` (audited across 59 texts + 7 Hinglish cases with `0` misses and `0` false positives).
- **Refined Scope Spread open-ordering baseline**: open ordering in v1 includes at least the WhatsApp option (`1.75` days / `7,000` rupees), moving to `3.75–5.25` days (`15,000–21,000` rupees) in v2.
- **Added rule-based exclusion detector (`src/core/exclusions.ts`)** routed through `verify()`, tightened extraction prompt (`api/_lib/prompt.ts`), and added light suffix stemming (`src/core/verifier.ts`).
- **Two-pass AI extraction (`api/_lib/openai.ts`)**: `callOpenAIMultiPass()` defaults to `OPENAI_PASSES=2` (clamped `1–3`) with recall prompts on passes 2–3 and deduplicating union-merge.
- **Indian ID & financial masking (`src/core/mask.ts`)**: added GSTIN, PAN, IFSC, triggered bank account, Aadhaar, and triggered PIN code masking alongside contact masking.
- **Vercel-only hosting**: dropped the originally planned separate Render backend; `/api/analyse` runs as a Vercel Function (`api/analyse.ts`).
- **UI redesign (Dec 2026) — modern product look**: rebuilt the frontend with self-hosted Geist & Geist Mono fonts, light/dark themes (`briefready:theme`), hero prompt card with embedded `PreviewBox`, 4-step `LoadingProgress`, toast notifications, `SummaryStrip`, 3-column/2-column/phone-tab `ResultsLayout`, `Missing decisions` links into the WhatsApp bubble, `SpreadDrawer`, 5 consolidated CSS files, real-browser bug fixes across Chromium and Safari-engine (WebKit) testing, `DemoTour`, `ErrorBoundary`, `SiteFooter` build stamp, `/api/health`, and `LIVE_RUNS` cross-run eval support.
- **Final browser pass (2026-12-14)**: the bakery flow, the guided tour and the rules-only fallback were driven in installed Edge (Playwright, 1440 and 390 px, light and dark), with one live analysis and the rest from the recorded state or with `/api/analyse` blocked. Fixed: results landed with the summary bar under the sticky header; Out of scope listed "mobile app" twice; rules-only mode showed no questions although the pipeline builds them; **Ask → Q7/Q8** pointed one block off because of the "More questions (optional)" header; answered questions stayed in the copied message (now left out, numbers kept); "Suggested order by effort" showed even when nothing was reordered. Details and the one changed test expectation are in `CHANGES.md`. A real iPhone test is still pending.

### Hardening after audit and independent review

Following an internal audit (see [`docs/audit/`](audit/)), the codebase was hardened in four areas:

- **API, limiter & eval harness ([`fix-api.md`](audit/fix-api.md))**: Validated edge IP resolution (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`, `isIP()`, 45-char cap); bounded in-memory rate-limit maps (`1,000` entries) and blocked-window short-circuiting; `Content-Type: application/json` (`415`) and `16,384`-char body cap (`413`) checked after rate limiting; `vercel.json` (`maxDuration: 30`, `Cache-Control: no-store`, security headers); 30s cached `/api/health`; sanitized AI error messages and `decision`/`note`/`temperature` validation; and strict `LIVE=1`/`WRITE_EVAL_RESULTS=1` write gates plus pass assertions in `eval/*.test.ts`.
- **Verifier & reply parser ([`fix-core.md`](audit/fix-core.md))**: Concrete deadline / request-to-freelancer checks (downgrading `"timeline"` to `Unclear`); Hinglish copula negation guard (`"Budget zyada nahi hai"`) and trailing English exclusions (`"not needed"`); multi-quote negation/hedge inspection across all spans; scalar conflict canonicalisation (`deadline`, `budget`, `pages`, `revisions`) eliminating false-positive `Conflict` downgrades; budget currency/decimal/range checks; and open-ended `deadline` reply parsing with clause-level hedge/negation propagation and dictionary-word guards.
- **Privacy & masking ([`fix-privacy.md`](audit/fix-privacy.md))**: Reduced `[name]` / `[address]` false positives on scope/UI/project nouns, expanded Unicode/lowercase-cued/initial/street/spaced-PIN and labeled bank account masking, persisted masked `requestText` in `localStorage` (`maskAllPersonalInfo()`), and disabled editing the underlying textarea while `PreviewBox` is open.
- **Frontend & UX ([`fix-frontend.md`](audit/fix-frontend.md))**: Styled toast viewport, async clipboard verification before `✓ Copied`, mobile `Ask → Q{n}` tab switching and scroll, multiline `<textarea>` in `ReplyBox`, draft preservation in `SpreadPanel`, `AbortController` + sequence-ID request cancellation in `useAnalysis`, `ErrorBoundary` staged recovery + pipeline `try/catch`, `429` `Retry-After` cooldown UX, and `DemoTour` focus/clipboard fixes.
- **Independent review, verifier ([`fix-core3.md`](audit/fix-core3.md))**: Placeholder-only values such as `[phone] [email]` are dropped before grounding; `before`, `after`, `by`, `until`, and `till` are no longer ignored on deadlines; the `content_provider` filler-word skip is narrowed; a short quote that repeats (e.g. `blog`) is checked at every whole-word occurrence; and a `pages` value with no count or page word becomes `Unclear`.
- **Independent review, UI ([`fix-ui3.md`](audit/fix-ui3.md))**: Light-theme text contrast tokens, a visible validation message on empty submit, a **New request** action, a clearer mobile reply label, and corrected demo-tour copy.

**Still open** (from `docs/audit/judge-technical.md`; no fix log records a fix):

- `maintenance` and `payment_terms` were not asked in the earlier `0/60` measurement; the live run asks `payment_terms` in 60/60 runs (always in the main 6) and `maintenance` in 42/60 (9 in the main 6, 33 as optional). `deadline` drops out when six higher-priority items are open.
- The two-pass merge can keep a `confirmed` label when the other pass said `unclear`.
- `api/` and `eval/` are outside `tsc -b`.
- Fixed (was open): with a Scope Spread preset active, `orderQuestionsBySpread()` (`src/pipeline.ts`) no longer drops the `scope` and `platform` questions for mobile app, web app and branding requests; every open question is kept (regression test in `src/pipeline.test.ts`).
- Fixed (was open): positional replies map letters, in order, to the main-list questions that have options. The free-text deadline has no letter, and optional questions past the main list are answered by number. A letter count that does not equal that number stays unresolved, so `b a a` is not applied to a 6-question list. Numbered replies are unchanged (tests in `src/core/replyparser.test.ts`).
- Name and address masking is best-effort; the `[pan]` / `[phone]` badges are explained in the UI but cannot be removed.
- Round 3 items in section (i) above are planned only and are not implemented.

---

## (g) Known Limitations

- **In-memory rate limiter resets when Upstash is unconfigured**: `api/_lib/ratelimit.ts` falls back to a per-instance `Map` (15 req / 10 min per IP) when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are not set, so limits reset on serverless cold starts and are not shared across instances.
- **`localStorage` only**: Drafts, overrides, brief edits, replies, and saved chat history are saved only in the browser (`briefready:state:v1`, `briefready:chats:v1`, with `requestText` masked via `maskAllPersonalInfo()`, plus `briefready:theme`); there are no user accounts, server-side storage, or shareable links.
- **Best-effort rule-based name & address masking**: `maskPersonalInfo()` (`src/core/mask.ts`) masks emails, URLs, UPI IDs, phones, GSTIN, PAN, IFSC, triggered bank account numbers, Aadhaar, and triggered PIN codes, and `src/core/maskNames.ts` adds best-effort, user-controlled rule-based masking for person names (`[name]`), street addresses, and 6-digit Indian PIN codes (`[address]`). Users can click removable chips in `PreviewBox` to unmask false positives or select text to click **Mark private** (`[private]`), and should still review the preview for uncommon names without cues or unmarked place nouns.
- **Website-first checklist & INR estimator**: `CHECKLIST_DECISIONS`, `OPTIONS`, and `spread.ts` assume freelance website builds priced in INR (`₹`). A keyword guard (`src/core/projectKind.ts`) gives mobile app, web app and branding requests their own scope and platform questions and checklist rows, without the website-only ones.
- **Fixed Hinglish vocabulary**: Hinglish support (`VAGUE_TERMS`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `aaj`/`kal tak`/`parso tak`/`agle hafte`/`agle mahine`) remains a fixed deterministic vocabulary; standalone `kal` is ambiguous and not treated as a date.
- **Model output varies between runs**: `gpt-6-luna` output is non-deterministic across runs (**57.0%** mean stability across 3 runs in `eval/live-results.md`; earlier sessions measured 74.2% and 66.7%); even with two-pass extraction (`OPENAI_PASSES=2`), any checklist decision omitted by the model appears as `Missing` until overridden or answered via follow-up questions.
- **Stateless AI call & verbatim string quotes**: Each analysis is stateless (max 6,000 chars); the model returns quote strings rather than character offsets, and `findInOriginal()` resolves spans deterministically.
- **Reply parser results are split**: the 38-case hand-written reply set (`eval/replies.json`, 38/38) measures numbered and positional replies. Free-text handling (the **From the client, not matched to a question** list) has no measured accuracy; its tests are regression tests (`src/core/replyUnused.regression.test.ts`, `src/components/replyUnused.regression.test.tsx`).
- **Safari tested via WebKit emulation**: Cross-browser testing covered Safari-engine behavior via WebKit emulation and Edge at 390px rather than a physical iPhone. A real iPhone test is still pending.
- **Maintenance and payment terms**: the `0/60` figure was measured before these questions were added to `src/core/questions.ts`. In the live run (`eval/study-d-live-raw.json`), `payment_terms` was asked in 60/60 runs, always in the main 6, and `maintenance` in 42/60 runs, but only 9 times in the main 6; the other 33 times it was under "More questions (optional)".
- **Question order freezes when the list is first built**: a rate preset reorders the questions only if it is active before **Analyse** is pressed; picking one later keeps the numbers the client may already have. The "Suggested order by effort" note shows only when the order really differs.
- **Undo after a removed edit reverts the whole step**: when a reply or label change removes a line the user had edited, **Undo** reverts that reply or label change too, not only the edit. This is deliberate, because the edited line only exists in the earlier state.
- **Reply hedge handling is local**: in `1b maybe 2c`, the unhedged `1b` is applied and only `2c` is left open; this exact case is in `eval/replies.json` (`rep-19`) and `src/core/replyparser.test.ts`.
- **Ignored unmatched text persists per request**: **Ignore** hides the selected fragment on later replies and after reload; this is stored in `ignoredReplyParts` with a default for old drafts (`src/state/persistence.ts`).
- **Rules-only summary counts**: in rules-only mode the decisions the rules could not check show as `Not checked`, so the summary's Missing count can read 0 while the standard questions are still listed.
- **Lint warnings left on purpose**: `react(set-state-in-effect)` warnings in `src/hooks/useBriefState.ts` come from the effects that freeze the question list and reconcile brief edits after a recompute. Both write state derived from other state and are guarded against loops; moving them into event handlers was judged riskier than the warning. `npm run lint` exits 0.
- **No human audit of Confirmed points**: Confirmed precision is measured only against a gold set drafted and reviewed by AI, with no human review, and the fix that reached the reported figure was chosen on the same set (in-sample) ([`eval/precision.md`](../eval/precision.md)). The 0 invented-Confirmed figure only checks that quotes are grounded in the client's words.

---

## (h) AI Disclosure

- **Product runtime model:** `gpt-6-luna` via OpenAI Chat Completions (`OPENAI_MODEL`).
- **Development assistance:** Code in this repository was written with AI assistance and reviewed and tested by the owner (Ratnesh).
- **Project license:** MIT License (`LICENSE`, Copyright (c) 2026 Ratnesh Singh).
- **Libraries & licenses (from `package.json` and installed package metadata):**
  - `react` (`^19.3.1`), `react-dom` (`^19.3.1`) — MIT
  - `chrono-node` (`^2.10.3`) — MIT
  - `@fontsource-variable/geist` (`^5.3.1`), `@fontsource-variable/geist-mono` (`^5.3.1`) — OFL-1.1
  - `vite` (`^6.4.6`), `@vitejs/plugin-react` (`^4.7.0`), `vitest` (`^4.1.12`) — MIT
  - `typescript` (`~7.0.2`) — Apache-2.0
  - `oxlint` (`^1.94.0`), `@vercel/node` (`^38.0.0`) — MIT
  - `@types/node` (`^26.6.6`), `@types/react` (`^19.3.0`), `@types/react-dom` (`^19.3.0`) — MIT

---

## (i) Round 3 improvements (planned, NOT built)

This is the only Round 3 list. It replaces the earlier three proposals: the old Proposal 2 (templates and Hinglish cues) is now items 1 and 2, the old Proposal 3 (approval export) is item 3, and the old Proposal 1 (editing a point's value or quote with re-verification) is not carried forward. Nothing in this section is built. Sizes (S, M, L) are rough estimates. **Order: 1, 2, 3.**

### 1. Project-type templates

- **What it adds:** the project type is detected from the client message as **website**, **web app**, **mobile app**, or **design / branding**, and shown as a chip the user can change. Each type has its own 8–10 decisions, question options and estimate items.
- **Baseline today:** one website checklist of 10 decisions, one question set and INR pricing, plus a keyword guard (`src/core/projectKind.ts`) that gives mobile app, web app and branding requests their own scope and platform questions and checklist rows, with no pages, ordering or hosting. The guard detects four kinds by keyword; it is not the per-type template set. In the earlier Study D run (2026-12-11, before the guard), all 7 non-website-labelled requests (R07, R12–R16, R20) received website questions such as "How many pages?": 39 questions per run across those 7 (sum of the per-request means in `eval/study-d-raw.json`, `questionsCount`). In the live run (2026-12-14), 6 of those 7 got no website-only questions; R07 still did, because its text names a business website.
- **How it will be measured:**
  - (a) Before implementation, freeze adjudicated project-type labels for all 20 Study D messages and document the R07 label/text conflict. On the requests adjudicated as non-website, offline re-run target: **0 website-only questions**. Report the exact denominator and each reclassification; do not count a website message as a non-website miss solely because its metadata label differs.
  - (b) Type detection on the 20 Study D requests against a dated, frozen type-label file written before implementation: **target at least 18 of 20 correct**. Commit its SHA-256 before changing detector code; label ambiguous cases in advance and report each type separately.
- **Order:** 1. Size M to L, because each type needs its own checklist, questions and tests.

### 2. Verified free-text and Hinglish replies

- **What it adds:** for replies that are not in the numbered or positional format, the AI proposes (question number, answer, quote from the reply). Code accepts a proposal only if the quote exists in the reply, using the same normalisation as the quote check for the client message. Any sentence that no accepted proposal covers becomes a **New from client** line; no sentence is dropped.
- **Baseline today:** the hand-written reply set (`eval/replies.json`, 38 cases: 18 clean, 20 ambiguous) has one free-text case (`rep-35`, no option tokens) and no Hinglish free-text reply, so it does not measure this. Free-text replies are not turned into answers; unused reply text is listed under **From the client, not matched to a question** with **Add to brief** / **Ignore** (`src/components/ReplyBox.tsx`). No accuracy figure exists for free-text or Hinglish replies.
- **How it will be measured, on 40 held-out replies** (mixed, prose and Hinglish; written and frozen before the change):
  - (a) **at least 80%** of pre-labelled answerable question-answer pairs applied correctly. The denominator is the count of answerable pairs in the reply gold set, not the number of replies; report exact correct/answerable counts and per-reply results separately.
  - (b) **0** applied answers without a quote that exists in the reply (checked by code and by a test);
  - (c) **0** sentences silently dropped: every sentence of every reply is either inside an applied answer's quote or shown as a New from client line. Freeze the 40 reply texts and their SHA-256 before parser implementation; include Hinglish, misspellings, multiple answers, hedges, negations and unmatched statements. If proposal generation is unavailable, leave all content visible for manual handling; never guess.
- **Design change:** this proposal adds an AI suggestion step to the current code-only numbered/positional parser. Code remains the authority: it checks that the quoted evidence occurs in the client's reply before applying an answer.
- **Order:** 2. Size M.

### 3. Client-ready scope and quote pack

- **What it adds:** a 1–2 page print / PDF export of the v2 brief with scope, out of scope, assumptions, revisions and payment milestones. Estimate figures are included only if the user opts in. Also a short version code (for example `BR-7F3A`) and a WhatsApp approval message ("Reply APPROVE BR-7F3A").
- **Baseline today:** the brief is copied as plain text or Markdown (`src/core/brief.ts`). There is no export, no version code, no approval message and no payment-milestone section (the current sections are Project, Timeline, Confirmed requirements, Out of scope, Deliverables checklist, Open questions and Your terms). Payment terms were not asked in the earlier 0/60 Study D measurement (taken before the change); the live run asks them in 60/60 runs.
- **How it will be measured:**
  - (a) Export matches the on-screen brief for **20 of 20** Study D requests (text comparison).
  - (b) No first- or second-person leaks: **0** in app-generated narrative (client quotations excluded), checked against a reviewed English/Hinglish pronoun and possessive list and by manual review of all 20 exports.
  - (c) With estimate opt-in off, **0** estimate figures in any export (checked by test); with opt-in on, figures match the selected estimate exactly.
  - (d) Export and approval-message layout checked at **390px** width: **20 of 20** requests without horizontal scrolling. Accept only the exact `APPROVE <code>` reply; reject stale/incorrect codes and issue a new code whenever scope changes. Verify with tests and a manual 390px browser pass.
- **Approval state:** store the approved version code in this browser's existing `localStorage`; display which version is approved. A wrong or stale code leaves approval unchanged, and any scope edit creates a new code and clears the prior approval. This is local to the current browser/device; no server-side approval record is proposed.
- **Scope note:** the app stores nothing server-side today, and this item does not change that.
- **Order:** 3. Size M.

---

## (j) Screenshots

> **Capture note:** All 10 original captures in `docs/screenshots/` were retaken and an 11th phone v2 state was added on 2026-12-14 in Edge 159.0.4402.55 (Playwright 1.66.0) against deployed build `2216d73`. The bakery results were replayed from the checked-in saved browser fixture; rules-only and tour captures ran with `/api/analyse` blocked. The script verifies focus, reply/edit persistence, mobile tabs and layout, fallback questions, tour completion, and the post-reply phone action; it made no model calls. Reproduce with `npm run qa:screenshots -- <site-url> <output-directory>`.


- `docs/screenshots/01-landing-light-desktop.png` — Light-theme desktop landing page showing the `"AI proposes · code verifies"` badge, prompt card, example chips, four **How it works** cards, and trust row.
- `docs/screenshots/02-results-light-desktop.png` — Light-theme three-column desktop results workspace (`Client message` highlights, `Evidence` with `Missing decisions` links + `Verified brief`, and WhatsApp bubble + `Client reply`) beneath the compact request bar and `SummaryStrip`.
- `docs/screenshots/03-results-dark-desktop.png` — Dark-theme three-column desktop results workspace displaying the bakery analysis under `[data-theme="dark"]`.
- `docs/screenshots/04-reply-applied-v2-desktop.png` — Reply-applied state (`v2`) after `1b 2b 3a 4b 5b 6a. Also please add a gallery page. We love pink.`: `Updated` lines in the brief (including a user edit, "menu with prices (edited)"), the message to the client with the six answered questions left out and Q7/Q8 keeping their numbers, and the two unmatched parts under **From the client, not matched to a question** with **Add to brief** / **Ignore**.
- `docs/screenshots/05-estimate-drawer-desktop.png` — **Your estimate** (`SpreadDrawer` / `SpreadPanel`) open on the right on the Mid-level preset, over a blurred backdrop, with `"Private: never included in anything you copy."`.
- `docs/screenshots/06-rules-only-fallback-desktop.png` — Rules-only fallback for "Build a modern website quickly" (`v1 · Rules-only`, `/api/analyse` blocked): the amber banner with **Try AI again**, the vague words highlighted, `Not checked` checklist rows, and the standard questions in the message to the client.
- `docs/screenshots/07-results-light-phone.png` — Light-theme phone viewport (`< 768px`) with segmented tabs (current tab order is `Brief`, `Message`, `Review`, `Questions`; the phone opens on `Brief`), `Client message` highlights, and sticky bottom action bar.
- `docs/screenshots/08-landing-dark-phone.png` — Dark-theme phone landing view showing the compact header with theme toggle, prompt card, stacked example chips, **How it works** cards, and trust row.
- `docs/screenshots/09-name-masking-preview-desktop.png` — Preview step: names and addresses detected by rules and shown as removable chips (`Name: Priya Sharma`, `Address: ...`), with `[email]`/`[phone]` masked and the masked text editable before sending.
- `docs/screenshots/10-demo-tour-desktop.png` — The 60-second guided demo (step 3 of 8) anchored over the results workspace.
- `docs/screenshots/11-reply-applied-v2-phone.png` — Phone after applying a client reply: Brief tab selected and the sticky action reads **View v2 brief** while other questions remain open.
