# BriefReady — TryHackingMe Round 2 Submission

## Summary for a judge

- **1.80/9 extracted** (Confirmed + Unclear of 9) on Study D in the live run of 2026-12-14 (`eval/study-d-live-raw.json`, 108 of 540 slots): the 20 client requests from the Round 1 study, adapted from public freelance listings, each run 3 times (60 runs, 0 failed). This **dropped** from **2.42/9** (145 of 540) in the earlier run of 2026-12-11 (`eval/study-d-raw.json`). The checklist tracks all 9 decisions (gaps shown as `Missing`).
- **Confirmed precision 93.0% (67/72) and recall 69.7% (67/96), offline and in-sample, against a gold set drafted and reviewed by AI, not by a human.** Live run ([`eval/study-d-live-raw.json`](../eval/study-d-live-raw.json), re-scored offline): precision 91.0% (61/67), recall 63.5% (61/96). See [`eval/precision.md`](../eval/precision.md).
- Secondary, self-consistency check only: **0 invented Confirmed points** in all 60 runs (the verifier's own grounding functions; not a test of accuracy).
- **Known weak spots:** live stability is 57.0% across 3 runs (explained in section (e)); maintenance and payment terms were not asked in the earlier 0/60 measurement (they are asked in the live run, see the Study D section); the estimate is priced in INR for websites, and the checklist and questions use a keyword guard for non-website kinds (see section (i)).
- **Screenshots:** 10 captures in `docs/screenshots/`, refreshed on 2026-12-14 against the final UI.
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
7. **10-item scope checklist & editable brief (`src/core/checklist.ts`, `src/core/brief.ts`, `src/components/BriefEditor.tsx`; the section heading reads "Verified brief", which is UI text and means the points passed the code checks)** — Tracks 10 fixed website decisions (`Pages / size`, `Features (e.g. orders, payments)`, `Deadline`, `Budget`, `Who provides the content`, `Rounds of revisions`, `Hosting and domain`, `Maintenance after launch`, `Payment terms`, `Design style`) as `confirmed`, `unclear`, `missing`, or `not_checked` inside the **Deliverables checklist** section of `BriefEditor` (7 sections: `Project`, `Deadline`, `Confirmed requirements`, optional `Out of scope`, `Deliverables checklist`, `Open questions`, and collapsed-by-default `Your terms`) with auto-wrapping inline editing (`<textarea>` + `.brief-line-mirror`), dashed `To be confirmed` pills, `Show v1` / `Show v2` toggle, `Updated` badges, and `Reset edits`. The checklist has 10 decisions; the Study D score uses 9 of them (`design_style` is excluded).
8. **Summary bar & responsive workspace (`src/components/layout/SummaryStrip.tsx`, `src/components/layout/ResultsLayout.tsx`, `src/components/layout/MobileActionBar.tsx`, `src/components/layout/SiteHeader.tsx`, `src/components/layout/SiteFooter.tsx`)** — `SummaryStrip` shows `v1`/`v2` and `AI verified`/`Rules-only` status, question count, `Confirmed`/`Unclear`/`Missing`/`Vague` counts, **Your estimate**, and a **Copy brief** split button (`Plain text` / `Markdown`), plus an amber rules-only banner with **Try AI again**. `ResultsLayout` renders 3 columns on wide screens (`>= 1280px`), 2 columns with a collapsible `Client message` bar at `768–1279px`, and segmented tabs (`Message`, `Review`, `Brief`, `Questions`) with a sticky `MobileActionBar` on phones (`< 768px`) only.
9. **WhatsApp follow-up questions (`src/core/questions.ts`, `src/components/QuestionsView.tsx`)** — Generates plain-text multiple-choice (plus open-ended deadline) questions in `QUESTION_PRIORITY` order (the first 6 are the main list and the rest follow under "More questions (optional)"; after a reply, answered questions are left out and the rest keep their numbers) for `missing` and `unclear` decisions, displayed inside a keyboard-focusable (`tabIndex={0}`) outgoing WhatsApp-style bubble (`#DCF8C6` light / `#005C4B` dark) with `#question-{n}` targets, `Copy for WhatsApp`, and a manual-copy textarea fallback.
10. **Client reply parser & `v2` brief (`src/core/replyparser.ts`, `src/components/ReplyBox.tsx`, `src/pipeline.ts`)** — Parses numbered (`1b 2a 3c`, `1) b`, `Q1 b`, multiline) and exact-length positional (`bacdab`) client replies under a strict never-guess rule. Clean answers become confirmed `Client reply` points that supersede prior `Unclear` points and update the brief to `v2` with `Updated` badges; hedged, negated, out-of-range, or conflicting tokens remain under **Still open, not guessed** with an amber callout and **Try a sample reply** (`"1b 2b 3a 4b 5b 6b"`). Reply text that matches no question is listed under **From the client, not matched to a question** with **Add to brief** / **Ignore**. Its accuracy is not measured; it is covered by regression tests.
11. **Verification label sub-types & quote snapping (`src/core/verifier.ts`, `src/core/normalise.ts`)** — Assigns deterministic sub-labels `excluded` (English/Hinglish negation in the clause -> moved to **Out of scope**), `hedged` (uncertainty cues -> `Unclear`), and `conflict` (disagreeing confirmed values across the 4 `SINGLE_VALUE_DECISIONS` in `src/core/verifier.ts` -> `Unclear`). `normalise()` + `findInOriginal()` normalise case, curly quotes, dashes, whitespace, and English number words with original-index tracking (`toOriginal`/`toOriginalEnd`) and a 70%–130% word-window `>= 90%` overlap fallback (`Snapped`), dropping ungrounded suggestions.
12. **Manual override with reason (`src/pipeline.ts`, `src/components/PointsPane.tsx`)** — Lets the user toggle any extracted point between `Confirmed` and `Unclear` with an optional reason (`Overridden by you: ...`), immediately recomputing the checklist, brief, and follow-up questions.
13. **Rules-only fallback & rule-based exclusion safety net (`src/pipeline.ts`, `src/core/exclusions.ts`, `src/core/checklist.ts`)** — When `/api/analyse` is unreachable, rate-limited, or errors (`aiAvailable: false`), BriefReady runs deterministic vague-term checks, `chrono-node` + Hinglish date detection (`aaj`, `parso`, `agle hafte`, `agle mahine`; ignoring `kal`), and `detectExclusions()` (also active in AI mode and tagged `found by rules`); marks `Deadline` `unclear` with rule evidence if a date is found (otherwise `not_checked`), still shows the standard follow-up questions, and shows the amber rules-only banner with **Try AI again**.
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
| Study D stimuli (20) | **Live model, 2 passes** (`eval/stimuli.json`, `eval/study-d-results.md`) | **1.80/9** extracted in the live run of 2026-12-14 (Confirmed + Unclear of 9; 108/540 decision slots). This **dropped** from **2.42/9** (145/540) in the earlier run of 2026-12-11. The checklist tracks all 9 decisions (gaps shown as `Missing`). **0/60** failed runs in both | **0**: internal-consistency check using the verifier's own grounding functions, not a semantic accuracy test | `gpt-6-luna`, `OPENAI_PASSES=2`, `STUDY_D_RUNS=3` (**60** runs each); **7.13** questions/req in the live run (428/60) vs 5.23 in the earlier run (314/60, before the payment and support questions); **2.02** (121/60) downgrades/req in the live run vs **0.62** (37/60) in the earlier run |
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

Two live runs on the 20 Study D requests in [`../eval/stimuli.json`](../eval/stimuli.json) (`gpt-6-luna`, `OPENAI_PASSES=2`, `STUDY_D_RUNS=3`, **60 total runs** each). The newer run comes first: live run 2026-12-14 (`eval/study-d-live-raw.json`, generated `2026-12-14T03:43:08.766Z`), then the earlier run 2026-12-11 (`eval/study-d-raw.json`, generated `2026-12-11T13:31:54.914Z`). Headline figures dropped from the earlier run to the live run: extracted fell from 2.42/9 to 1.80/9, and downgrades rose from 0.62 to 2.02 per request.

- **Decisions extracted (Confirmed + Unclear, of 9), live run 2026-12-14: 1.80/9** (108 of 540 decision slots, which is 108/60 = 1.80 per request: 51 Confirmed and 57 Unclear; per-run totals 37, 35 and 36 of 180). The checklist tracks all 9 decisions (gaps shown as `Missing`), so the other 432 of 540 slots (7.20/9) show as `Missing`. **This dropped from 2.42/9 in the earlier run of 2026-12-11** (145 of 540: 94 Confirmed and 51 Unclear; per-run totals 47, 51 and 47 of 180). Most of the drop is in Confirmed points (94 to 51).
- **Confirmed precision 93.0% (67/72) and recall 69.7% (67/96), offline and in-sample, against a gold set drafted and reviewed by AI, not by a human.** Cells are request x decision x run, 3 runs pooled. Live run ([`eval/study-d-live-raw.json`](../eval/study-d-live-raw.json), re-scored offline): precision 91.0% (61/67), recall 63.5% (61/96). At commit `3d7a70e`, before the category gates, it was 76.5% (72/94). Details and limits: [`eval/precision.md`](../eval/precision.md).
- **Self-consistency check (not a precision measure), invented Confirmed points: 0** across all 60 runs (target 0). This is an internal-consistency check that reuses the verifier's own grounding functions (`findInOriginal`, `valueInSpans`). It does not test semantic accuracy: `content_provider: "menu"` from "our menu" passes (deferred in `docs/audit/fix-core3.md`).
- **Failed runs:** 0/60.
- **Questions per request:** 7.13 mean in the live run ([`eval/study-d-live-raw.json`](../eval/study-d-live-raw.json), 428 questions in 60 runs, 0 failed). `payment_terms` was asked in 60/60 runs, always in the main 6; `maintenance` was asked in 42/60 runs, 9 of them in the main 6 and 33 under "More questions (optional)". The earlier 5.23 mean (314 questions) and the `0/60` figure for these two decisions were measured before the payment and support questions were added to `src/core/questions.ts`.
- **Verifier downgrades (Confirmed to Unclear), live run 2026-12-14:** 2.02 per request (121/60; 35 to 43 per run), with 2 points dropped. **Earlier run 2026-12-11:** 0.62 per request (37/60 = 0.617; 10, 16 and 11 per run), 0 dropped, including two `two statements disagree` downgrades on `pages` (R04, run 2).
- **Stability:** the live 3-run stability is 57.0%, down from earlier sessions. The reason is explained under the live tables above.
- **Denominators differ:** the offline and live suites score against the 10-item checklist (for example 4/10); Study D scores 9 decisions, because `design_style` is excluded.
- **Known limit, non-website kinds:** a small keyword guard (`src/core/projectKind.ts`) labels a request as a website, mobile app, web app or branding. Mobile app, web app and branding requests get scope and platform questions instead of pages, ordering or hosting questions, and the checklist marks website-only rows not applicable. Per-type templates are not built (planned, see section (i)). The estimate is still priced for websites in INR. In the live run, 6 of the 7 non-website-labelled requests (R12–R16 and R20) got no pages, ordering or hosting question. R07 still got them in all 3 runs: it is labelled `web_app` in `eval/stimuli.json`, but its text names a "business website", so the guard keeps it a website.

See [`eval/study-d-results.md`](../eval/study-d-results.md), [`eval/study-d-raw.json`](../eval/study-d-raw.json), and [`eval/study-d-comparison.md`](../eval/study-d-comparison.md) for the full tables, method differences against the Round 1 chatbot baseline, and current weaknesses (`maintenance` asked in 42/60 live runs, run-to-run variability, low initial recall on sparse/non-website requests, and INR website pricing on non-website stimuli, since the questions are kind-aware but the estimate is not).

### Exclusions Audit (`docs/EXCLUSIONS_AUDIT.md`)

Generated by `qa/exclusions-audit.test.ts` directly from `detectExclusions(text)`:

- **Total texts audited:** **59** (4 `src/examples.ts`, 5 `eval/requests.json`, 25 `eval/tricky.json`, 25 extra freelancer messages)
- **Correct:** **59** | **False positives:** **0** | **Misses:** **0**
- **Hinglish expansion cases audited:** **7** (**7** correct, **0** false positives, **0** misses)

### QA Report & Current Test Suite (`docs/QA_REPORT.md`)

- **QA audit baseline (2026-12-10, pre-fix archive in `docs/QA_REPORT.md`):** `npm test` originally ran **24** test files and **246** total tests (**232** passed, **14** expected fail via `it.fails` across `QA-01`–`QA-08`), with `qa/*.test.ts` contributing **88** tests (**74** passed, **14** expected fail). All eight QA findings (QA-01 to QA-08 in the QA report) have since been resolved, and no expected-failure tests remain.
- **Current test & lint status (`2026-12-14`):**
  - `npm test` (`vitest run`): **`61` test files passed, `691` tests passed, `1` skipped, `0` failed** (`2026-12-14`)
  - `npm run lint` (`oxlint`): **exited `0`** (`0` errors; pre-existing warnings only)

---

## (f) The Round 1 plan and changes from it

### The plan we set in Round 1

The plan text below is supplied by the author from the Round 1 plan PDF (`Creed_BriefReady_Round1.pdf`, section 6, "Planned features and our three named improvements"). The original PDF is not in this repository. [`round1-plan-excerpt.pdf`](round1-plan-excerpt.pdf) is a copy of that section's text as the author supplied it, prepared after the build; it is not the submitted document. Each clause was checked against the code and tests on this branch; every difference found is listed in the last column.

#### Round 1 plan -> delivered

| Improvement | Plan text (author's Round 1 PDF, section 6) | What was built | Evidence | Gaps or changes |
| --- | --- | --- | --- | --- |
| 1. "Verified, gaps flagged" | Value-level verification: a point is Confirmed only if its quote exists in the request AND its value appears inside that quote (numbers compared as digits, "four" = 4; dates by day and month; text by content words). Quotes the AI slightly paraphrased are snapped to the real text and marked "snapped". Adds the sub-labels Excluded, Hedged and Conflict. Planned measure: invented Confirmed points on the test set (target 0). | `verify()` in `src/core/verifier.ts` drops a point when none of its quotes is found in the masked request (`findInOriginal`), and makes it `Unclear` ("value goes beyond the quote") when `valueInSpans()` fails. `valueInSpans()` compares numbers after `normalise()` turns number words into digits, compares deadlines by day and month with `chrono-node`, and checks other values by content words with light stemming. A quote with no exact match is accepted if a 70%–130% word window has at least 90% word overlap; the point is marked `snapped` and shown with a `Snapped` tag. Sub-labels `excluded`, `hedged` and `conflict` are assigned in code (`markConflicts()` for 8 single-value decisions). | `src/core/verifier.test.ts` (test 2 snaps a paraphrase; test 4 value beyond the quote; test 5 "four pages" = 4; test 10 conflict), `src/core/normalise.test.ts` ("four" vs "4", snapping), `src/core/verifier.regression.test.ts`, `src/core/verifier.gates.test.ts`; `docs/screenshots/02-results-light-desktop.png`. Measure: `eval/study-d-results.md` (0 invented Confirmed in 60 runs), `eval/live-results.md` (0 in 15 runs). | (1) Stricter than planned: after the quote and value checks, category gates can still make a point `Unclear` (budget with no amount, deadline with no concrete date, pages with no count, revisions with no number, payment terms with no schedule, hosting with no detail, vague wording, a request addressed to the freelancer), and an AI `unclear` is never promoted. (2) A point needs only one of its quotes to be found; quotes that are not found are removed from the point without a notice. (3) "Snapped to the real text" is partial: the highlight in the client message and the value check use the real text, but the Evidence card and the brief's Open questions line still show the AI's paraphrased wording, with the `Snapped` tag. (4) Excluded points keep the label Confirmed with sub-label `excluded` and are moved to Out of scope; Hedged and Conflict points become `Unclear`. (5) Measure: the 0 invented-Confirmed figure is a self-consistency check that reuses the verifier's own grounding functions (`findInOriginal`, `valueInSpans`); it does not test whether a point is correct. Precision against a gold set is reported separately in [`eval/precision.md`](../eval/precision.md). |
| 2. "One-tap client answers" | Short replies like "1b 2a", "1-b, 2-a" or "b a a" are parsed by code (not AI) into Confirmed points whose evidence is the reply token plus the option text. Anything it can't map stays open and is shown, never guessed. The brief updates to v2 with changes highlighted. | `parseReply()` in `src/core/replyparser.ts` (no AI call) parses numbered (`1b 2a`, `1-b, 2-a`, `1) b`, `Q1 b`, multiline) and positional (`b a a`, `bac`) replies. `answerToPoint()` makes a Confirmed point whose quote is the reply token and whose reason is `Client reply "<token>" = <option text>`. Hedged, negated, out-of-range, conflicting and miscounted tokens are listed under **Still open, not guessed**. Applying a reply builds `v2` with `Updated` badges and a `Show v1` / `Show v2` toggle (`src/pipeline.ts`, `src/components/ReplyBox.tsx`, `src/components/BriefEditor.tsx`). | `eval/replies.json` (38/38 in `eval/results.md`, including `1-b, 2-a, 4-c` as rep-02), `src/core/replyparser.test.ts` (`1-b, 2-a`; `b a a` left open on a count mismatch), `src/core/replyparser.regression.test.ts`, `qa/replyparser.test.ts`; `docs/screenshots/04-reply-applied-v2-desktop.png`. | (1) Added later, not in the plan: reply text that matches no question is shown under **From the client, not matched to a question** with **Add to brief** / **Ignore**; **Add to brief** adds it as a Confirmed point (decision `other`) by the user's choice, not by parsing (`src/core/replyUnused.regression.test.ts`, `src/components/replyUnused.regression.test.tsx`). Its accuracy is not measured. (2) Positional replies such as `b a a` are applied only when the number of letters equals the number of questions in the list, counting the optional questions after the first 6 and the open-ended deadline question. A deadline question has no letter options, so when it is in the list a positional reply cannot be applied in full (the deadline letter stays open as "no such option"), and a reply that skips it is rejected as "letter count does not match". Numbered replies are not affected. (3) Open-ended deadline replies are also parsed (not in the plan). (4) The 38-case set is hand-written; no real client replies were measured. |
| 3. "Scope Spread" | Off until the user picks a rate preset (student / mid-level / studio) or enters their own rates. Shows the min–max effort and an optional ₹ range from their day rate. Re-ranks the questions by how much spread each answer removes; budget, revisions and hosting are always asked. Labelled "your estimate" and never put into client messages. | `src/core/spread.ts`, `src/components/SpreadDrawer.tsx`, `src/components/SpreadPanel.tsx`. Off by default (`spreadMode` "off"); presets Student, Mid-level, Studio and Custom rates; min–max days and a ₹ range when a day rate is set; `budgetFlag()` warns when the client's budget ceiling is below the minimum estimate (not in the plan). `orderQuestionsBySpread()` (`src/pipeline.ts`) ranks open questions by spread removed, with `ALWAYS_ASK` = budget, revisions, hosting. Opened from **Your estimate**; the panel says "Private: never included in anything you copy." | `src/core/spread.test.ts` (v1 1.75 days / ₹7,000), `qa/spread.test.ts` (brief text, Markdown and WhatsApp message contain no estimate figures, preset name or "your estimate"), `src/pipeline.test.ts` (re-ranking keeps `ALWAYS_ASK`), `src/core/questionFreeze.regression.test.ts`; `docs/screenshots/05-estimate-drawer-desktop.png`. | (1) Changed later: question numbers freeze once the list is first built after an analysis (`freezeQuestionList()` in `src/core/questions.ts`, used in `src/hooks/useBriefState.ts`), so a reply always maps to the numbers the client saw. Re-ranking therefore only applies before that, which in practice means a preset must already be active when **Analyse** is pressed; picking one afterwards does not reorder the list, and the "Suggested order by effort" note appears only when the list really differs from the default order. (2) "Always asked" holds only for decisions that are still open, and only while a preset is active: the 6 spread decisions (pages, features, content, budget, revisions, hosting) rank first, so open budget, revisions and hosting stay inside the first 6 questions. With Scope Spread off, the default order is pages, features, content, budget, revisions, payment terms, hosting, support after launch, deadline, so hosting is 7th and falls under "More questions (optional)" when the six before it are all open. (3) For non-website requests hosting is not asked at all, and an earlier bug where a preset dropped the `scope` and `platform` questions is fixed (see "Still open" below). (4) Estimates are website-only and in INR; the preset rates are editable defaults, not calibrated against real projects, and no accuracy of the estimates is measured. |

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
- **`localStorage` only**: Drafts, overrides, brief edits, and replies are saved only in the browser (`briefready:state:v1`, with `requestText` masked via `maskAllPersonalInfo()`, plus `briefready:theme`); there are no user accounts, server-side storage, or shareable links.
- **Best-effort rule-based name & address masking**: `maskPersonalInfo()` (`src/core/mask.ts`) masks emails, URLs, UPI IDs, phones, GSTIN, PAN, IFSC, triggered bank account numbers, Aadhaar, and triggered PIN codes, and `src/core/maskNames.ts` adds best-effort, user-controlled rule-based masking for person names (`[name]`), street addresses, and 6-digit Indian PIN codes (`[address]`). Users can click removable chips in `PreviewBox` to unmask false positives or select text to click **Mark private** (`[private]`), and should still review the preview for uncommon names without cues or unmarked place nouns.
- **Website-first checklist & INR estimator**: `CHECKLIST_DECISIONS`, `OPTIONS`, and `spread.ts` assume freelance website builds priced in INR (`₹`). A keyword guard (`src/core/projectKind.ts`) gives mobile app, web app and branding requests their own scope and platform questions and checklist rows, without the website-only ones.
- **Fixed Hinglish vocabulary**: Although expanded, Hinglish support (`VAGUE_TERMS`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `aaj`/`parso`/`agle hafte`/`agle mahine`) remains a fixed deterministic vocabulary (`kal` is deliberately ignored as ambiguous).
- **Model output varies between runs**: `gpt-6-luna` output is non-deterministic across runs (**57.0%** mean stability across 3 runs in `eval/live-results.md`; earlier sessions measured 74.2% and 66.7%); even with two-pass extraction (`OPENAI_PASSES=2`), any checklist decision omitted by the model appears as `Missing` until overridden or answered via follow-up questions.
- **Stateless AI call & verbatim string quotes**: Each analysis is stateless (max 6,000 chars); the model returns quote strings rather than character offsets, and `findInOriginal()` resolves spans deterministically.
- **Reply parser results are split**: the 38-case hand-written reply set (`eval/replies.json`, 38/38) measures numbered and positional replies. Free-text handling (the **From the client, not matched to a question** list) has no measured accuracy; its tests are regression tests (`src/core/replyUnused.regression.test.ts`, `src/components/replyUnused.regression.test.tsx`).
- **Safari tested via WebKit emulation**: Cross-browser testing covered Safari-engine behavior via WebKit emulation and Edge at 390px rather than a physical iPhone. A real iPhone test is still pending.
- **Maintenance and payment terms**: the `0/60` figure was measured before these questions were added to `src/core/questions.ts`. In the live run (`eval/study-d-live-raw.json`), `payment_terms` was asked in 60/60 runs, always in the main 6, and `maintenance` in 42/60 runs, but only 9 times in the main 6; the other 33 times it was under "More questions (optional)".
- **Question order freezes when the list is first built**: a rate preset reorders the questions only if it is active before **Analyse** is pressed; picking one later keeps the numbers the client may already have. The "Suggested order by effort" note shows only when the order really differs.
- **Undo after a removed edit reverts the whole step**: when a reply or label change removes a line the user had edited, **Undo** reverts that reply or label change too, not only the edit. This is deliberate, because the edited line only exists in the earlier state.
- **Hedge scope is the whole clause**: in `1b maybe 2c`, both answers are reported as hedged and left open, not only the one next to "maybe". Safer than guessing, but the client may need to repeat 1b.
- **Ignore is not saved**: **Ignore** on unmatched reply text hides it only until the next reply or a reload. **Add to brief** is saved.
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
  - (a) Offline re-run of Study D's 7 non-website-labelled requests: **target 0 website-only questions** on those 7. Live-run baseline: 1 of 7 (R07).
  - (b) Type detection on the 20 Study D requests against a type label per request written before the change: **target at least 18 of 20 correct**.
- **Order:** 1. Size M to L, because each type needs its own checklist, questions and tests.

### 2. Verified free-text and Hinglish replies

- **What it adds:** for replies that are not in the numbered or positional format, the AI proposes (question number, answer, quote from the reply). Code accepts a proposal only if the quote exists in the reply, using the same normalisation as the quote check for the client message. Any sentence that no accepted proposal covers becomes a **New from client** line; no sentence is dropped.
- **Baseline today:** the hand-written reply set (`eval/replies.json`, 38 cases: 18 clean, 20 ambiguous) has one free-text case (`rep-35`, no option tokens) and no Hinglish free-text reply, so it does not measure this. Free-text replies are not turned into answers; unused reply text is listed under **From the client, not matched to a question** with **Add to brief** / **Ignore** (`src/components/ReplyBox.tsx`). No accuracy figure exists for free-text or Hinglish replies.
- **How it will be measured, on 40 held-out replies** (mixed, prose and Hinglish; written and frozen before the change):
  - (a) **at least 80%** of answerable items applied correctly, with the answerable items labelled in advance;
  - (b) **0** applied answers without a quote that exists in the reply (checked by code and by a test);
  - (c) **0** sentences silently dropped: every sentence of every reply is either inside an applied answer's quote or shown as a New from client line.
- **Order:** 2. Size M.

### 3. Client-ready scope and quote pack

- **What it adds:** a 1–2 page print / PDF export of the v2 brief with scope, out of scope, assumptions, revisions and payment milestones. Estimate figures are included only if the user opts in. Also a short version code (for example `BR-7F3A`) and a WhatsApp approval message ("Reply APPROVE BR-7F3A").
- **Baseline today:** the brief is copied as plain text or Markdown (`src/core/brief.ts`). There is no export, no version code, no approval message and no payment-milestone section (the brief's sections are Project, Deadline, Confirmed requirements, Out of scope, Deliverables checklist, Open questions and Your terms). Payment terms were not asked in the earlier 0/60 Study D measurement (taken before the change); the live run asks them in 60/60 runs.
- **How it will be measured:**
  - (a) Export matches the on-screen brief for **20 of 20** Study D requests (text comparison).
  - (b) No first- or second-person leaks: **0** in the text the app generates (the client's quoted words are excluded from the count).
  - (c) With the opt-in off, **0** estimate figures in any export (checked by test).
  - (d) Export and message layout checked at **390px** width: **20 of 20** requests without horizontal scrolling.
- **Scope note:** no server-side approval state is proposed here; the app stores nothing server-side today, and this item does not change that.
- **Order:** 3. Size M.

---

## (j) Screenshots

> **Capture note:** All 10 captures in `docs/screenshots/` were refreshed on 2026-12-14 in installed Edge (Playwright) from the local production build of the final commit. The bakery results come from a real-model analysis recorded on the live site (`https://briefready-flame.vercel.app`) and replayed from `localStorage`; the rules-only and tour captures ran with `/api/analyse` blocked. Every layout, colour and label is the real UI.


- `docs/screenshots/01-landing-light-desktop.png` — Light-theme desktop landing page showing the `"AI proposes · code verifies"` badge, prompt card, example chips, four **How it works** cards, and trust row.
- `docs/screenshots/02-results-light-desktop.png` — Light-theme three-column desktop results workspace (`Client message` highlights, `Evidence` with `Missing decisions` links + `Verified brief`, and WhatsApp bubble + `Client reply`) beneath the compact request bar and `SummaryStrip`.
- `docs/screenshots/03-results-dark-desktop.png` — Dark-theme three-column desktop results workspace displaying the bakery analysis under `[data-theme="dark"]`.
- `docs/screenshots/04-reply-applied-v2-desktop.png` — Reply-applied state (`v2`) after `1b 2b 3a 4b 5b 6a. Also please add a gallery page. We love pink.`: `Updated` lines in the brief (including a user edit, "menu with prices (edited)"), the message to the client with the six answered questions left out and Q7/Q8 keeping their numbers, and the two unmatched parts under **From the client, not matched to a question** with **Add to brief** / **Ignore**.
- `docs/screenshots/05-estimate-drawer-desktop.png` — **Your estimate** (`SpreadDrawer` / `SpreadPanel`) open on the right on the Mid-level preset, over a blurred backdrop, with `"Private: never included in anything you copy."`.
- `docs/screenshots/06-rules-only-fallback-desktop.png` — Rules-only fallback for "Build a modern website quickly" (`v1 · Rules-only`, `/api/analyse` blocked): the amber banner with **Try AI again**, the vague words highlighted, `Not checked` checklist rows, and the standard questions in the message to the client.
- `docs/screenshots/07-results-light-phone.png` — Light-theme phone viewport (`< 768px`) with segmented tabs (captured before results opened on `Brief`, so the tab order and open tab in the image are the old ones: `Message`, `Review`, `Brief`, `Questions`), `Client message` highlights, and sticky bottom **Send questions** action bar.
- `docs/screenshots/08-landing-dark-phone.png` — Dark-theme phone landing view showing the compact header with theme toggle, prompt card, stacked example chips, **How it works** cards, and trust row.
- `docs/screenshots/09-name-masking-preview-desktop.png` — Preview step: names and addresses detected by rules and shown as removable chips (`Name: Priya Sharma`, `Address: ...`), with `[email]`/`[phone]` masked and the masked text editable before sending.
- `docs/screenshots/10-demo-tour-desktop.png` — The 60-second guided demo (step 3 of 8) anchored over the results workspace.
