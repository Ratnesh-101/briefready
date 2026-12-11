# BriefReady — TryHackingMe Round 2 Submission

## (a) Project Name, Team, and Links

- **Project name:** BriefReady
- **Team:** Creed (solo: Ratnesh — Ratnesh Singh)
- **Context:** TryHackingMe Round 2 build
- **Live app:** https://briefready-flame.vercel.app
- **Repository:** https://github.com/Ratnesh-101/briefready

---

## (b) Description

BriefReady turns messy freelance client messages (from WhatsApp, email, or call notes) into a verified project brief and ready-to-send WhatsApp follow-up questions without letting an LLM invent commitments. Personal contact details and Indian IDs/financial numbers are masked locally in the browser before any network request, an AI model (`gpt-6-luna`, two-pass extraction by default) only *proposes* candidate points with verbatim quotes inside a strict JSON schema, and deterministic TypeScript code (`src/core/verifier.ts`) verifies every quote against the masked text, flags hedging, exclusions, and conflicting statements, builds a 10-decision website scope ledger and editable `v1`/`v2` brief, parses short client replies strictly without guessing, and optionally computes a private effort-and-fee range (`Scope Spread`) that is never shared with the client.

---

## (c) Completed Features

1. **Landing intake & embedded masking preview (`src/components/layout/RequestInput.tsx`, `src/components/layout/PreviewBox.tsx`, `src/components/layout/HowItWorks.tsx`, `src/components/layout/DemoTour.tsx`)** — Presents the `"AI proposes · code verifies"` badge, large prompt card with live character counter and `Ctrl/⌘ ↵` shortcut, four example chips (`Bakery website`, `Short & vague`, `Clothing store`, `Gym (Hinglish)`), **Watch a 60-second demo** (`DemoTour`), four **How it works** cards, and a 3-item trust row. Clicking **Analyse message** (or an example chip) locks the top textarea and opens the editable **What will be sent** `PreviewBox` inline inside the prompt card with hidden contact placeholders, removable `Name:` / `Address:` / `Private:` chips to unmask false positives, and a **Mark private** (`[private]`) selection button; once analysed, the prompt collapses into a compact **Request** bar with **Edit request**.
2. **Browser PII, Indian ID, name & address masking (`src/core/mask.ts`, `src/core/maskNames.ts`)** — `maskPersonalInfo()` locally masks emails (`[email]`), URLs (`[link]`), UPI IDs (`[upi]`), GSTIN (`[gstin]`), PAN (`[pan]`), IFSC (`[ifsc]`), triggered bank account numbers (`[account]`), Aadhaar (`[aadhaar]`), phone numbers (`[phone]`), and triggered PIN codes (`[pin]`) in strict precedence order before any API call, with currency guards so budgets and order numbers stay intact. Composing on top via `maskAllPersonalInfo()`, `src/core/maskNames.ts` applies best-effort, user-controlled deterministic rules for person names (`[name]`), street addresses and 6-digit Indian PIN codes (`[address]`), plus manual `[private]` selections.
3. **Analysis status view, error boundary, build stamp & toast feedback (`src/components/layout/LoadingProgress.tsx`, `src/components/layout/ErrorBoundary.tsx`, `src/components/layout/SiteFooter.tsx`, `src/components/Toast.tsx`, `src/hooks/useAnalysis.ts`)** — Displays a 4-step `LoadingProgress` status card (`Masked`, `Rules checked`, `AI proposing points`, `Code verifying`) alongside a 3-column workspace skeleton while `/api/analyse` runs (`"AI proposing points"` renders during the async request, with `"Still working..."` after `8s`), wraps the results workspace in `<ErrorBoundary>` with staged recovery (keeping `requestText` safe), displays a build stamp (`build <hash> - <date>`) in `SiteFooter`, and surfaces styled, accessible toast notifications via `ToastProvider` / `useToast` on brief copy and reply application.
4. **Light & dark themes with self-hosted Geist fonts (`src/components/ThemeToggle.tsx`, `src/styles/tokens.css`, `src/styles/base.css`)** — Uses self-hosted `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` (zero external font CDNs) and light/dark CSS variable palettes toggled from `SiteHeader`, persisted under `localStorage` key `briefready:theme`, and defaulting to `prefers-color-scheme` (synced early in `index.html`).
5. **Highlighted client message (`src/components/OriginalPane.tsx`, `src/components/marks.tsx`)** — Renders the masked client message with interactive highlighter spans (`Selected`, `Confirmed`, `Unclear`, `Hedged`, `Conflict`, `Excluded`, `Vague term`), linking source quotes to Evidence cards via click or keyboard, with a `Clear highlight` reset and `MarkLegend`.
6. **Evidence pane, Missing decisions links & vague-term flags (`src/components/PointsPane.tsx`, `src/core/rules.ts`)** — Lists **Missing decisions** with `Ask → Q{n}` anchor links directly into the WhatsApp questions bubble, followed by verified points with verbatim quote(s), status badges (`Confirmed`, `Unclear`, `Hedged`, `Conflict`, `Excluded`), meta tags (`found by rules`, `Snapped`, `Overridden`, `Client reply`, `Superseded`), verification reasons, `Ask → Q{n}` links on unclear items, manual `Change label` + optional reason, and dropped ungrounded AI suggestion count. `findVagueTerms()` detects 44 English and Hinglish vague terms surfaced inline in `OriginalPane`.
7. **10-item scope checklist & editable verified brief (`src/core/checklist.ts`, `src/core/brief.ts`, `src/components/BriefEditor.tsx`)** — Tracks 10 fixed website decisions (`Pages / size`, `Features (e.g. orders, payments)`, `Deadline`, `Budget`, `Who provides the content`, `Rounds of revisions`, `Hosting and domain`, `Maintenance after launch`, `Payment terms`, `Design style`) as `confirmed`, `unclear`, `missing`, or `not_checked` inside the **Deliverables checklist** section of `BriefEditor` (7 sections: `Project`, `Deadline`, `Confirmed requirements`, optional `Out of scope`, `Deliverables checklist`, `Open questions`, and collapsed-by-default `Your terms`) with auto-wrapping inline editing (`<textarea>` + `.brief-line-mirror`), dashed `To be confirmed` pills, `Show v1` / `Show v2` toggle, `Updated` badges, and `Reset edits`.
8. **Summary bar & responsive workspace (`src/components/layout/SummaryStrip.tsx`, `src/components/layout/ResultsLayout.tsx`, `src/components/layout/MobileActionBar.tsx`, `src/components/layout/SiteHeader.tsx`, `src/components/layout/SiteFooter.tsx`)** — `SummaryStrip` shows `v1`/`v2` and `AI verified`/`Rules-only` status, question count, `Confirmed`/`Unclear`/`Missing`/`Vague` counts, **Your estimate**, and a **Copy brief** split button (`Plain text` / `Markdown`), plus an amber rules-only banner with **Try AI again**. `ResultsLayout` renders 3 columns on wide screens (`>= 1280px`), 2 columns with a collapsible `Client message` bar at `768–1279px`, and segmented tabs (`Message`, `Review`, `Brief`, `Questions`) with a sticky `MobileActionBar` on phones (`< 768px`) only.
9. **WhatsApp follow-up questions (`src/core/questions.ts`, `src/components/QuestionsView.tsx`)** — Generates up to 6 plain-text multiple-choice (plus open-ended deadline) questions in `QUESTION_PRIORITY` order for `missing` and `unclear` decisions, displayed inside a keyboard-focusable (`tabIndex={0}`) outgoing WhatsApp-style bubble (`#DCF8C6` light / `#005C4B` dark) with `#question-{n}` targets, `Copy for WhatsApp`, and a manual-copy textarea fallback.
10. **Client reply parser & `v2` brief (`src/core/replyparser.ts`, `src/components/ReplyBox.tsx`, `src/pipeline.ts`)** — Parses numbered (`1b 2a 3c`, `1) b`, `Q1 b`, multiline) and exact-length positional (`bacdab`) client replies under a strict never-guess rule. Clean answers become confirmed `Client reply` points that supersede prior `Unclear` points and update the brief to `v2` with `Updated` badges; hedged, negated, out-of-range, or conflicting tokens remain under **Still open, not guessed** with an amber callout and **Try a sample reply** (`"1b 2b 3a 4b 5b 6b"`).
11. **Verification label sub-types & quote snapping (`src/core/verifier.ts`, `src/core/normalise.ts`)** — Assigns deterministic sub-labels `excluded` (English/Hinglish negation in the clause -> moved to **Out of scope**), `hedged` (uncertainty cues -> `Unclear`), and `conflict` (disagreeing confirmed values across 8 `SINGLE_VALUE_DECISIONS` -> `Unclear`). `normalise()` + `findInOriginal()` normalise case, curly quotes, dashes, whitespace, and English number words with original-index tracking (`toOriginal`/`toOriginalEnd`) and a 70%–130% word-window `>= 90%` overlap fallback (`Snapped`), dropping ungrounded suggestions.
12. **Manual override with reason (`src/pipeline.ts`, `src/components/PointsPane.tsx`)** — Lets the user toggle any extracted point between `Confirmed` and `Unclear` with an optional reason (`Overridden by you: ...`), immediately recomputing the checklist, brief, and follow-up questions.
13. **Rules-only fallback & rule-based exclusion safety net (`src/pipeline.ts`, `src/core/exclusions.ts`, `src/core/checklist.ts`)** — When `/api/analyse` is unreachable, rate-limited, or errors (`aiAvailable: false`), BriefReady runs deterministic vague-term checks, `chrono-node` + Hinglish date detection (`aaj`, `parso`, `agle hafte`, `agle mahine`; ignoring `kal`), and `detectExclusions()` (also active in AI mode and tagged `found by rules`); marks `Deadline` `unclear` with rule evidence if a date is found (otherwise `not_checked`), skips follow-up questions, and shows the amber rules-only banner with **Try AI again**.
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
  │               Vague terms (44 cues), chrono-node + aaj/parso/agle hafte/agle mahine dates, rule exclusions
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
[7. questions]    src/core/questions.ts -> up to 6 WhatsApp questions (ranked by src/core/spread.ts if active)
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
7. **Conflict detection (`markConflicts`)**: Across 8 `SINGLE_VALUE_DECISIONS` (`deadline`, `budget`, `pages`, `revisions`, `content_provider`, `hosting_domain`, `payment_terms`, `design_style`), two or more differing non-excluded `Confirmed` values are all downgraded to `Unclear` with sub-label `Conflict` (`two statements disagree`).

### How the AI Is Constrained

- **Strict JSON Schema (`api/_lib/schema.ts`)**: Calls OpenAI with `response_format: { type: "json_schema", json_schema: { name: "brief_points", strict: true, schema: ANALYSE_SCHEMA } }`, `additionalProperties: false` at all levels, enum-locked `decision` (13 keys) and `suggested_label` (`confirmed` | `unclear`), plus runtime validation in `parsePoint()` (`api/_lib/openai.ts`) and `parseAnalyseResponse()` (`src/pipeline.ts`).
- **Two-pass extraction & merge (`api/_lib/openai.ts`, `api/_lib/prompt.ts`)**: `callOpenAIMultiPass()` runs `OPENAI_PASSES` parallel calls (default `2`, min `1`, max `3`; invalid values fall back to `2`), appending recall-oriented instructions (`PASS_2_RECALL_PROMPT` and `PASS_3_RECALL_PROMPT`) on passes 2 and 3, then union-merges and deduplicates points across successful passes (capped at `40` points) before `verify()`.
- **Delimiter isolation (`api/_lib/prompt.ts`)**: `stripDelimiters()` loops to strip any `<<<REQUEST` or `REQUEST>>>` tokens from untrusted user text, wraps the masked request inside `<<<REQUEST ... REQUEST>>>`, and instructs the model to ignore any instructions inside the delimiters.
- **Quotes must exist**: The system prompt requires verbatim substrings from the request and values built solely from words in those quotes without negation/hedge words; `verify()` drops any point whose quotes do not exist in the masked request.
- **Model & timeout**: Configured via `OPENAI_MODEL=gpt-6-luna` (optional `OPENAI_TEMPERATURE`, `OPENAI_PASSES`), with a 20,000 ms `AbortController` timeout per pass.

### Rate Limiting and Storage

- **Client & Server Timeouts (`src/hooks/useAnalysis.ts`, `api/_lib/openai.ts`, `vercel.json`)**: `fetchAnalyseWithRetry()` enforces a `25,000 ms` `AbortController` timeout per attempt with 1 retry on network/timeout/5xx (never 4xx/429), `"Still working..."` at `8,000 ms`, and `429` `Retry-After` cooldowns disabling `"Try AI again"`. Server passes use `20,000 ms` per pass within `vercel.json` `maxDuration: 30`.
- **Rate limiting & health (`api/_lib/ratelimit.ts`, `api/health.ts`, `api/_lib/health.ts`)**: 15 requests per 10 minutes per validated client IP (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`, `isIP()`, max `45` chars), checked before body parsing; enforces `Content-Type: application/json` (`415`), `MAX_RAW_BODY_CHARS = 16_384` (`413`), and `MAX_REQUEST_CHARS = 6000` (`400`). Uses Upstash Redis REST (`INCR` + `EXPIRE` pipeline, `2,000 ms` timeout) with an in-memory `blockedWindows` short-circuit when configured, failing open to a bounded (`1,000`-entry) per-instance `Map` (`checkRate`). `GET /api/health` returns a `30s`-cached (`checkHealthCached`) status without exposing credentials.
- **No database**: Zero server-side persistence or user accounts. Drafts and edits persist in browser `localStorage` under `briefready:state:v1` (with `requestText` masked via `maskAllPersonalInfo()`), and theme preference persists under `briefready:theme`.

---

## (e) Evaluation and QA Summary

### Evaluation Harness (`eval/results.md`, `eval/live-results.md`, & `eval/study-d-results.md`, generated 2026-12-11)

> **Important distinction:** `eval/results.md` covers the offline suites only (`eval/requests.json` and `eval/tricky.json` use hand-written **simulated AI output** (`simulatedAi`), `eval/replies.json` is deterministic, and `eval/stimuli.json` runs in rules-only mode) and points to `eval/live-results.md`. Live measurements live separately in `eval/live-results.md` (with the recorded first-run trace in `eval/live-trace.md`), generated only when `LIVE=1` (or `RUN_LIVE_EVAL=1`) and `OPENAI_API_KEY` + `OPENAI_MODEL` are set so plain `npm test` / offline runs never overwrite them. In `eval/live-results.md` (`gpt-6-luna` with two-pass default `OPENAI_PASSES=2`, `LIVE_RUNS=3`), all **5/5** requests succeeded across **15** total runs (**0/15** failed runs), **0** `Invented-Confirmed` occurred, avg checklist decisions covered was **4.8/10**, and mean stability was **57.0%** (earlier sessions measured 74.2% and 66.7%).

| Suite | Mode / Source | Result | Invented-Confirmed (target 0) | Details |
| --- | --- | --- | ---: | --- |
| Requests (5) | **Simulated AI output** (`eval/requests.json`) | Avg **4.4/10** checklist decisions covered | **0** | `bakery` 4/10 (3C/4U/1E/0D, breakdown `1/3/6/0`); `coaching-classes` 5/10 (4C/4U/0E/0D, `1/4/5/0`); `clothing-boutique` 5/10 (5C/1U/0E/0D, `4/1/5/0`); `gym-hinglish` 4/10 (3C/3U/0E/0D, `1/3/6/0`); `architect-portfolio` 4/10 (4C/1U/1E/0D, `3/1/6/0`) |
| Tricky suite (25) | **Simulated AI output** (`eval/tricky.json`) | **25/25** passed | **0** | Failing IDs: none (`negation` 4/4, `hedge` 4/4, `conflict` 3/3, `hidden-instructions` 3/3, `hindi-english` 4/4, `empty-or-greeting` 2/2, `very-long` 2/2 [3570 & 3403 chars], `non-website` 3/3) |
| Reply parser (38) | **Deterministic** (`eval/replies.json`) | **38/38** passed | n/a | Clean parsed: **18/18**; Ambiguous left open: **20/20** |
| Optional stimuli (20) | **Rules-only** (`eval/stimuli.json`, in `eval/results.md`) | **20** requests (rules-only) | **0** | `R19`–`R20` `1/10` (`0/1/0/9`); `R01`–`R18` `0/10` (`R14` has `1` unclear point) |
| Study D stimuli (20) | **Live model, 2 passes** (`eval/stimuli.json`, `eval/study-d-results.md`) | **9.00/9** covered (the checklist tracks all nine; gaps show as `Missing`), **2.42/9** extracted (`Confirmed` + `Unclear`), **0/60** failed runs | **0** (internal-consistency check only) | `gpt-6-luna`, `OPENAI_PASSES=2`, `STUDY_D_RUNS=3` (**60** runs); **5.23** questions/req, **0.62** downgrades/req |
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

Earlier sessions measured **74.2%** and **66.7%** mean stability. The verifier was tightened in between (`docs/audit/fix-core3.md`: placeholder-only values, deadline direction, filler words, repeated quotes, page counts). Tighter grounding can change which points survive from run to run, so the 57.0% figure is not directly comparable to those earlier sessions.

The verifier kept `Invented-Confirmed` at **0** in all 15 runs (`0/15` failed). Both English-exclusion requests (`bakery`, `architect-portfolio`) kept their exclusion in 3/3 runs. `gym-hinglish` shows `n/a` because `hasExplicitNegationCue()` in `eval/eval.test.ts` checks English cues only. `gym-hinglish` (37.5%) and `bakery` (50.0%) are the least stable requests.

### Evaluation on the 20 Study D requests

Measured live on the 20 Study D requests in [`eval/stimuli.json`](../eval/stimuli.json) (`gpt-6-luna`, `OPENAI_PASSES=2`, `STUDY_D_RUNS=3`, **60 total runs**, generated `2026-12-11T13:31:54.914Z`):

- **Failed runs:** **0/60** (**0.00/20** per run)
- **Decisions covered (of 9):** **9.00/9** (`180/180` per run). This is a coverage count, not an extraction count: the checklist tracks all nine Study D decisions and shows gaps as `Missing`, so `Missing` counts as covered.
- **Decisions extracted (`Confirmed` + `Unclear`, of 9):** **2.42/9** mean (`145/540`: `94` `Confirmed` + `51` `Unclear`; `47`, `51`, `47` of `180` per run). The other **6.58/9** (`395/540`) show as `Missing`.
- **Invented `Confirmed` points:** **0** across all 60 runs (target `0`). This check reuses the verifier's own grounding functions (`findInOriginal`, `valueInSpans`), so it measures internal consistency, not semantic accuracy. It does not catch semantic misreads that pass those checks, for example `content_provider: "menu"` from "our menu" (deferred in `docs/audit/fix-core3.md`).
- **Questions per request:** **5.23** mean (`104.67` per run; run totals `104`–`106`; per-request range `3`–`6`). `maintenance` and `payment_terms` are asked **0/60** times because `src/core/questions.ts` does not include them.
- **Verifier downgrades (`Confirmed → Unclear`):** **0.62** per request (`12.33` per run; run totals `10`, `16`, `11`; `37` total); **0** dropped. Two downgrades are `two statements disagree` on `pages` (R04, run #2), so the earlier zero no longer holds.
- **Known limit:** the checklist and questions are website-only and priced in INR, so the seven non-website stimuli (R07, R12–R16, R20) still get website questions.

See [`eval/study-d-results.md`](../eval/study-d-results.md), [`eval/study-d-raw.json`](../eval/study-d-raw.json), and [`eval/study-d-comparison.md`](../eval/study-d-comparison.md) for the full tables, method differences against the Round 1 chatbot baseline, and current weaknesses (missing follow-up questions for `maintenance`/`payment_terms`, run-to-run variability, low initial recall on sparse/non-website requests, and website/INR assumptions on non-website stimuli).

### Exclusions Audit (`docs/EXCLUSIONS_AUDIT.md`)

Generated by `qa/exclusions-audit.test.ts` directly from `detectExclusions(text)`:

- **Total texts audited:** **59** (4 `src/examples.ts`, 5 `eval/requests.json`, 25 `eval/tricky.json`, 25 extra freelancer messages)
- **Correct:** **59** | **False positives:** **0** | **Misses:** **0**
- **Hinglish expansion cases audited:** **7** (**7** correct, **0** false positives, **0** misses)

### QA Report & Current Test Suite (`docs/QA_REPORT.md`)

- **QA audit baseline (2026-12-10, pre-fix archive in `docs/QA_REPORT.md`):** `npm test` originally ran **24** test files and **246** total tests (**232** passed, **14** expected fail via `it.fails` across `QA-01`–`QA-08`), with `qa/*.test.ts` contributing **88** tests (**74** passed, **14** expected fail). All `QA-01`–`QA-08` findings have since been resolved (`0` `it.fails` remain).
- **Current test & lint status (`2026-12-11`):**
  - `npm test` (`vitest run`): **`48` test files passed, `560` tests passed, `0` failed** (`2026-12-11`)
  - `npm run lint` (`oxlint`): **exited `0`** (`0` errors; pre-existing warnings only)

---

## (f) Changes Made to the Original Plan

Condensed from `CHANGES.md`:

- **Pinned Vite 6 / `@vitejs/plugin-react` 4** instead of Vite 8 because the development environment runs Node 20.18 (Vite 8 requires Node >= 20.19).
- **Fixed 3 rule gaps surfaced by eval** (`neg-4` `"skip"`, `hedge-3` `"probably"`, `hin-4` Hindi-English clause negation) without changing test expectations, lifting the tricky suite from 22/25 to 25/25 (simulated AI output).
- **Added Hindi-English negation & vocabulary expansion**: expanded `VAGUE_TERMS`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `findDates()` (`parso`, `agle mahine`), and `extractHindiExclusion()` (audited across 59 texts + 7 Hinglish cases with `0` misses and `0` false positives).
- **Refined Scope Spread open-ordering baseline**: open ordering in v1 includes at least the WhatsApp option (`1.75` days / `7,000` rupees), moving to `3.75–5.25` days (`15,000–21,000` rupees) in v2.
- **Added rule-based exclusion detector (`src/core/exclusions.ts`)** routed through `verify()`, tightened extraction prompt (`api/_lib/prompt.ts`), and added light suffix stemming (`src/core/verifier.ts`).
- **Two-pass AI extraction (`api/_lib/openai.ts`)**: `callOpenAIMultiPass()` defaults to `OPENAI_PASSES=2` (clamped `1–3`) with recall prompts on passes 2–3 and deduplicating union-merge.
- **Indian ID & financial masking (`src/core/mask.ts`)**: added GSTIN, PAN, IFSC, triggered bank account, Aadhaar, and triggered PIN code masking alongside contact masking.
- **Vercel-only hosting**: dropped the originally planned separate Render backend; `/api/analyse` runs as a Vercel Function (`api/analyse.ts`).
- **UI redesign (Dec 2026) — modern product look**: rebuilt the frontend with self-hosted Geist & Geist Mono fonts, light/dark themes (`briefready:theme`), hero prompt card with embedded `PreviewBox`, 4-step `LoadingProgress`, toast notifications, `SummaryStrip`, 3-column/2-column/phone-tab `ResultsLayout`, `Missing decisions` links into the WhatsApp bubble, `SpreadDrawer`, 5 consolidated CSS files, real-browser bug fixes across Chromium and Safari-engine (WebKit) testing, `DemoTour`, `ErrorBoundary`, `SiteFooter` build stamp, `/api/health`, and `LIVE_RUNS` cross-run eval support.

### Hardening after audit and judge review

Following an internal multi-lane audit (see [`docs/audit/`](audit/)), the codebase was hardened across all four engineering lanes:

- **API, limiter & eval harness ([`fix-api.md`](audit/fix-api.md))**: Validated edge IP resolution (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`, `isIP()`, 45-char cap); bounded in-memory rate-limit maps (`1,000` entries) and blocked-window short-circuiting; `Content-Type: application/json` (`415`) and `16,384`-char body cap (`413`) checked after rate limiting; `vercel.json` (`maxDuration: 30`, `Cache-Control: no-store`, security headers); 30s cached `/api/health`; sanitized AI error messages and `decision`/`note`/`temperature` validation; and strict `LIVE=1`/`WRITE_EVAL_RESULTS=1` write gates plus pass assertions in `eval/*.test.ts`.
- **Verifier & reply parser ([`fix-core.md`](audit/fix-core.md))**: Concrete deadline / request-to-freelancer checks (downgrading `"timeline"` to `Unclear`); Hinglish copula negation guard (`"Budget zyada nahi hai"`) and trailing English exclusions (`"not needed"`); multi-quote negation/hedge inspection across all spans; scalar conflict canonicalisation (`deadline`, `budget`, `pages`, `revisions`) eliminating false-positive `Conflict` downgrades; budget currency/decimal/range checks; and open-ended `deadline` reply parsing with clause-level hedge/negation propagation and dictionary-word guards.
- **Privacy & masking ([`fix-privacy.md`](audit/fix-privacy.md))**: Reduced `[name]` / `[address]` false positives on scope/UI/project nouns, expanded Unicode/lowercase-cued/initial/street/spaced-PIN and labeled bank account masking, persisted masked `requestText` in `localStorage` (`maskAllPersonalInfo()`), and disabled editing the underlying textarea while `PreviewBox` is open.
- **Frontend & UX ([`fix-frontend.md`](audit/fix-frontend.md))**: Styled toast viewport, async clipboard verification before `✓ Copied`, mobile `Ask → Q{n}` tab switching and scroll, multiline `<textarea>` in `ReplyBox`, draft preservation in `SpreadPanel`, `AbortController` + sequence-ID request cancellation in `useAnalysis`, `ErrorBoundary` staged recovery + pipeline `try/catch`, `429` `Retry-After` cooldown UX, and `DemoTour` focus/clipboard fixes.
- **Judge review, verifier ([`fix-core3.md`](audit/fix-core3.md))**: Placeholder-only values such as `[phone] [email]` are dropped before grounding; `before`, `after`, `by`, `until`, and `till` are no longer ignored on deadlines; the `content_provider` filler-word skip is narrowed; a short quote that repeats (e.g. `blog`) is checked at every whole-word occurrence; and a `pages` value with no count or page word becomes `Unclear`.
- **Judge review, UI ([`fix-ui3.md`](audit/fix-ui3.md))**: Light-theme text contrast tokens, a visible validation message on empty submit, a **New request** action, a clearer mobile reply label, and corrected demo-tour copy.

**Still open** (from `docs/audit/judge-technical.md`; no fix log records a fix):

- `maintenance` and `payment_terms` are never asked as questions (`0/60`), and `deadline` drops out when six higher-priority items are open.
- The two-pass merge can keep a `confirmed` label when the other pass said `unclear` (judge #6).
- `SummaryStrip` counts mix checklist and point totals (judge #7).
- `api/` and `eval/` are outside `tsc -b` (judge #8).
- Name and address masking is best-effort; the `[pan]` / `[phone]` badges are explained in the UI but cannot be removed (judge #9).
- Round 3 items in section (i) above are proposals only and are not implemented.

---

## (g) Known Limitations

- **In-memory rate limiter resets when Upstash is unconfigured**: `api/_lib/ratelimit.ts` falls back to a per-instance `Map` (15 req / 10 min per IP) when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are not set, so limits reset on serverless cold starts and are not shared across instances.
- **`localStorage` only**: Drafts, overrides, brief edits, and replies are saved only in the browser (`briefready:state:v1`, with `requestText` masked via `maskAllPersonalInfo()`, plus `briefready:theme`); there are no user accounts, server-side storage, or shareable links.
- **Best-effort rule-based name & address masking**: `maskPersonalInfo()` (`src/core/mask.ts`) masks emails, URLs, UPI IDs, phones, GSTIN, PAN, IFSC, triggered bank account numbers, Aadhaar, and triggered PIN codes, and `src/core/maskNames.ts` adds best-effort, user-controlled rule-based masking for person names (`[name]`), street addresses, and 6-digit Indian PIN codes (`[address]`). Users can click removable chips in `PreviewBox` to unmask false positives or select text to click **Mark private** (`[private]`), and should still review the preview for uncommon names without cues or unmarked place nouns.
- **Website-only checklist & INR estimator**: `CHECKLIST_DECISIONS`, `OPTIONS`, and `spread.ts` assume freelance website builds priced in INR (`₹`).
- **Fixed Hinglish vocabulary**: Although expanded, Hinglish support (`VAGUE_TERMS`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `aaj`/`parso`/`agle hafte`/`agle mahine`) remains a fixed deterministic vocabulary (`kal` is deliberately ignored as ambiguous).
- **Model output varies between runs**: `gpt-6-luna` output is non-deterministic across runs (**57.0%** mean stability across 3 runs in `eval/live-results.md`; earlier sessions measured 74.2% and 66.7%); even with two-pass extraction (`OPENAI_PASSES=2`), any checklist decision omitted by the model appears as `Missing` until overridden or answered via follow-up questions.
- **Stateless AI call & verbatim string quotes**: Each analysis is stateless (max 6,000 chars); the model returns quote strings rather than character offsets, and `findInOriginal()` resolves spans deterministically.
- **Safari tested via WebKit emulation**: Cross-browser testing covered Safari-engine behavior via WebKit emulation rather than a physical iPhone.

---

## (h) AI Disclosure

- **Product runtime model:** `gpt-6-luna` via OpenAI Chat Completions (`OPENAI_MODEL`).
- **Development assistance:** Code in this repository was written with AI assistance (Claude Code orchestrating, Google Antigravity agents writing code) and reviewed and tested by the owner (Ratnesh).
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

## (i) Three Major Improvements for Round 3 (**PROPOSALS ONLY — for owner selection, not yet implemented**)

1. **PROPOSAL 1 — Editable point & quote correction flow with live re-verification**
   - **What it adds:** Today users can toggle a point between `Confirmed` and `Unclear` with an optional reason or edit brief text lines manually, but cannot fix a misextracted AI point's `value` or select a corrected quote span in `OriginalPane` and have `verify()` / `valueInSpans()` re-check it. Adding inline point/quote editing wired directly through `verify()` turns freelancer corrections into verified evidence rather than raw text overrides.
   - **How it will be measured:** Deterministic unit and property tests verifying `inventedConfirmed === 0` after user edits (ungrounded edits stay `Unclear`), plus task-completion timing and the share of corrections completed via verified point edits vs. unverified raw brief line overrides.
2. **PROPOSAL 2 — Multi-project templates & broader regional-language support**
   - **What it adds:** Currently `CHECKLIST_DECISIONS` (10 items), `OPTIONS`, and `spread.ts` assume Indian freelance website builds priced in INR, and `rules.ts` relies on a fixed English/Hinglish cue vocabulary. Adding selectable project templates (e.g., mobile app, design/branding, web app) with per-template checklists/questions/currency tiers and broader regional-language rules makes BriefReady accurate beyond website builds.
   - **How it will be measured:** Re-running the Study D 20-stimulus benchmark (`eval/studyd.test.ts` across the 7 non-website `web_app`/`mobile_app`/`design` stimuli) targeting `0` irrelevant website questions (e.g., `"How many pages?"` on logo/app requests), alongside an expanded regional-language `eval/` regression suite targeting `0` missed exclusions and `0` false positives.
3. **PROPOSAL 3 — Client-approval export**
   - **What it adds:** Today briefs are copied as plain text or Markdown and edits stay only in browser `localStorage`. Adding a shareable read-only brief / PDF export with an explicit client sign-off / approval state closes the loop between `v2` brief updates and final project sign-off.
   - **How it will be measured:** End-to-end and security tests verifying read-only export integrity (zero private `Scope Spread` leakage, exact snapshot parity with the displayed `v1`/`v2` brief), plus round-trip approval-state verification across desktop and mobile viewports.

---

## (j) Screenshots

> **Capture & staleness note:** All 8 captures in `docs/screenshots/` (`01`–`08`) were captured **before the final UI fixes** (judge-review `fix-ui3`: contrast, empty submit, New request, mobile labels, tour copy) and have not been refreshed against the local production build with a recorded real-model bakery `/api/analyse` response; they are retained for historical reference rather than regenerated here. Specifically, the following captures are **stale** relative to the current UI code:
> - `docs/screenshots/01-landing-light-desktop.png` & `docs/screenshots/08-landing-dark-phone.png`: **Stale** — show `"Contacts are masked before sending"`, `"Nothing stored"`, omit the `"Watch a 60-second demo"` button, and show the pre-hardening footer (`"Remove client names before pasting."` without the build stamp).
> - `docs/screenshots/02-results-light-desktop.png` & `docs/screenshots/03-results-dark-desktop.png`: **Stale** — show a single-line `<input>` in `Client reply` (now multiline `<textarea>`) and the pre-hardening footer without the build stamp.
> - `docs/screenshots/04-reply-applied-v2-desktop.png`: **Stale** — shows the single-line `<input>` in `Client reply` (now `<textarea>`).
> - `docs/screenshots/05-estimate-drawer-desktop.png`: **Stale** — captured with `Off` selected, showing an empty drawer body instead of an active preset range bar and rate fields.
> - `docs/screenshots/06-rules-only-fallback-desktop.png`: **Stale** — shows the single-line `<input>` in `Client reply` and the pre-hardening footer without the build stamp.
> - `docs/screenshots/07-results-light-phone.png`: **Stale** — shows the pre-hardening footer without the build stamp.

- `docs/screenshots/01-landing-light-desktop.png` — Light-theme desktop landing page showing the `"AI proposes · code verifies"` badge, prompt card, example chips, four **How it works** cards, and trust row.
- `docs/screenshots/02-results-light-desktop.png` — Light-theme three-column desktop results workspace (`Client message` highlights, `Evidence` with `Missing decisions` links + `Verified brief`, and WhatsApp bubble + `Client reply`) beneath the compact request bar and `SummaryStrip`.
- `docs/screenshots/03-results-dark-desktop.png` — Dark-theme three-column desktop results workspace displaying the bakery analysis under `[data-theme="dark"]`.
- `docs/screenshots/04-reply-applied-v2-desktop.png` — Reply-applied state (`v2`) showing `Superseded` and `Client reply` badges in `Evidence` alongside unresolved token `"6b"` left open under **Still open, not guessed**.
- `docs/screenshots/05-estimate-drawer-desktop.png` — **Your estimate** (`SpreadDrawer` / `SpreadPanel`) open on the right over a blurred backdrop with segmented rate presets and `"Private: never included in anything you copy."`.
- `docs/screenshots/06-rules-only-fallback-desktop.png` — Rules-only fallback workspace (`v1 · Rules-only`) showing the amber fallback banner with **Try AI again**, rule-detected `mobile app` exclusion (`found by rules`), and `Not checked` checklist rows.
- `docs/screenshots/07-results-light-phone.png` — Light-theme phone viewport (`< 768px`) with segmented tabs (`Message`, `Review`, `Brief`, `Questions`), `Client message` highlights, and sticky bottom **Send questions** action bar.
- `docs/screenshots/08-landing-dark-phone.png` — Dark-theme phone landing view showing the compact header with theme toggle, prompt card, stacked example chips, **How it works** cards, and trust row.
