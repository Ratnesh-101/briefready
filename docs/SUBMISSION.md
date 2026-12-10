# BriefReady — TryHackingMe Round 2 Submission

## (a) Project Name, Team, and Links

- **Project name:** BriefReady
- **Team:** Creed (solo: Ratnesh — Ratnesh Singh)
- **Context:** TryHackingMe Round 2 build
- **Live app:** https://briefready-flame.vercel.app
- **Repository:** https://github.com/Ratnesh-101/briefready

---

## (b) Description

BriefReady turns messy freelance client messages (from WhatsApp, email, or call notes) into a verified project brief and ready-to-send WhatsApp follow-up questions without letting an LLM invent commitments. Personal contact details are masked locally in the browser before any network request, an AI model (`gpt-6-luna`) only *proposes* candidate points with verbatim quotes inside a strict JSON schema, and deterministic TypeScript code (`src/core/verifier.ts`) verifies every quote against the masked text, flags hedging, exclusions, and conflicting statements, builds a 10-decision website scope ledger and editable `v1`/`v2` brief, parses short client replies strictly without guessing, and optionally computes a private effort-and-fee range (`Scope Spread`) that is never shared with the client.

---

## (c) Completed Features

1. **Highlighted original request (`src/components/OriginalPane.tsx`)** — Renders the masked client message with interactive highlighter spans (`Selected`, `Confirmed`, `Unclear`, `Excluded`, `Vague term`), linking source quotes directly to Evidence rows via click or keyboard.
2. **Verified points & vague-term flags (`src/components/PointsPane.tsx`, `src/core/rules.ts`)** — Lists each extracted requirement as "Evidence" with its verbatim quote(s), proofreader mark, verification reason when flagged, count of dropped ungrounded AI suggestions, and deterministic detection across 34 English and Hinglish vague terms (`findVagueTerms()`), surfaced inline in the source pane to avoid duplication.
3. **10-item scope checklist (`src/core/checklist.ts`)** — Checklist logic lives in `src/core/checklist.ts` and tracks 10 fixed website decisions (`Pages / size`, `Features (e.g. orders, payments)`, `Deadline`, `Budget`, `Who provides the content`, `Rounds of revisions`, `Hosting and domain`, `Maintenance after launch`, `Payment terms`, `Design style`) as `confirmed`, `unclear`, `missing`, or `not_checked`. It is shown as the **Deliverables checklist** section of the brief (`src/components/BriefEditor.tsx`) and in the summary counts (`src/components/layout/SummaryStrip.tsx`); `src/components/ChecklistView.tsx` still exists in the codebase but is no longer rendered in the redesigned layout.
4. **Editable verified brief (`src/core/brief.ts`, `src/components/BriefEditor.tsx`)** — Builds a 7-section structured brief (`Project`, `Deadline`, `Confirmed requirements`, optional `Out of scope`, `Deliverables checklist`, `Open questions`, and collapsed-by-default `Your terms`) on a notebook-ruled sheet with proofreader margin marks, auto-wrapping inline line editing, and `Reset edits`.
5. **WhatsApp follow-up questions (`src/core/questions.ts`, `src/components/QuestionsView.tsx`)** — Generates up to 6 plain-text multiple-choice (plus open-ended deadline) questions in `QUESTION_PRIORITY` order for `missing` and `unclear` decisions, displayed inside an outgoing WhatsApp-style bubble (`#D9FDD3`) with `Copy for WhatsApp` and a manual-copy textarea fallback.
6. **Client reply parser & `v2` brief (`src/core/replyparser.ts`, `src/components/ReplyBox.tsx`, `src/pipeline.ts`)** — Parses numbered (`1b 2a 3c`, `1) b`, `Q1 b`, multiline) and exact-length positional (`bacdab`) client replies under a strict never-guess rule. Clean answers become confirmed `Client reply` points that supersede prior `Unclear` points and update the brief to `v2` with `(updated)` highlights, `v2` margin marks, and a `Show v1` / `Show v2` toggle; hedged, negated, out-of-range, or conflicting tokens remain under **Still open, not guessed** alongside a **Try a sample reply** helper (`"1b 2b 3a 4b 5b 6b"`).
7. **Verification label sub-types (`src/core/verifier.ts`)** — Assigns deterministic sub-labels `excluded` (English/Hinglish negation in the clause -> moved to **Out of scope**), `hedged` (uncertainty cues -> `Unclear`), and `conflict` (disagreeing confirmed values across 8 `SINGLE_VALUE_DECISIONS` -> `Unclear`).
8. **Quote normalisation & snapping (`src/core/normalise.ts`)** — Normalises case, curly quotes, en/em dashes, whitespace, and English number words (`one`–`twenty`, `thirty`, `forty`, `fifty`, `hundred` -> digits) with exact original-index tracking (`toOriginal`/`toOriginalEnd`), and falls back to a 70%–130% word-window snap requiring `>= 90%` word overlap (`Snapped`). Suggestions with zero matching quotes are dropped.
9. **Manual override with reason (`src/pipeline.ts`, `src/components/PointsPane.tsx`)** — Lets the user toggle any extracted point between `Confirmed` and `Unclear` with an optional reason (`Overridden by you: ...`), immediately recomputing the checklist, brief, and follow-up questions.
10. **Browser PII masking & editable preview (`src/core/mask.ts`, `src/components/layout/PreviewBox.tsx`)** — Masks emails (`[email]`), URLs (`[link]`), UPI IDs (`[upi]`), and phone numbers (`[phone]`) locally in strict order before any API call, displaying hidden-contact chips and an editable **What will be sent** preview.
11. **Rules-only fallback (`src/pipeline.ts`, `src/core/checklist.ts`, `src/components/layout/SummaryStrip.tsx`)** — When `/api/analyse` is unreachable, rate-limited, or errors (`aiAvailable: false`), BriefReady runs deterministic vague-term, `chrono-node` + `aaj`/`agle hafte` date detection (`findDates()`), and rule-based exclusions; marks `Deadline` `unclear` with rule evidence if a date is found (otherwise `not_checked`), skips follow-up questions, and shows an amber rules-only strip with **Try AI again**.
12. **Rule-based exclusion safety net (`src/core/exclusions.ts`)** — `detectExclusions()` catches explicit English and Hinglish exclusions in request clauses that the LLM may skip (and runs in rules-only mode too), routing each candidate through the same `verify()` checks and tagging it `found by rules`.
13. **Scope Spread private estimator (`src/core/spread.ts`, `src/components/SpreadDrawer.tsx`, `src/components/SpreadPanel.tsx`)** — Off by default; opened from **Your estimate** in the header with `Student`, `Mid-level`, `Studio`, and `Custom rates` presets, editable day/rupee rates, a horizontal rupee/day ruler with bracket, `below_estimate` budget warnings (`parseBudgetMaxRupees`), and effort-impact question re-ranking (`orderQuestionsBySpread` preserving `budget`, `revisions`, and `hosting_domain` via `ALWAYS_ASK`)—labelled `"your estimate"` and `"Private: never included in anything you copy."`.
14. **Optional Upstash Redis rate limiter (`api/_lib/ratelimit.ts`)** — `checkRateAsync()` enforces 15 requests per 10 minutes per IP via Upstash Redis REST (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`, 2,000 ms timeout) when configured, failing open to the per-instance in-memory sliding-window limiter (`checkRate`) when env vars are unset or Upstash errors.
15. **Copy as plain text / Markdown (`src/core/brief.ts`, `src/components/BriefEditor.tsx`, `src/components/layout/SiteHeader.tsx`)** — Copies the displayed brief (`v1` or `v2`, including inline edits) via `briefToPlainText()` or `briefToMarkdown()`, with `"Copied"` feedback and a manual-copy box fallback when Clipboard API is unavailable.
16. **Browser `localStorage` drafts (`src/state/persistence.ts`)** — Automatically persists and restores `requestText`, `analysedText`, `aiInput`, `labelOverrides`, `briefEdits`, `replyPoints`, `spreadMode`, and `spreadRates` under `briefready:state:v1` with defensive schema parsing.

---

## (d) Technology and Implementation Details

### Stack

- **Frontend:** React 19 (`^19.3.1`), TypeScript (`~7.0.2`), Vite 6 (`^6.4.6`), `chrono-node` (`^2.10.3`), `@fontsource-variable/literata` (`^5.3.1`), `@fontsource-variable/hanken-grotesk` (`^5.3.1`), plain CSS with CSS variables (`src/styles/`). No UI component kits, Tailwind, CSS-in-JS, or external font CDNs.
- **Backend / Hosting:** Vercel Serverless Function (`api/analyse.ts`, `@vercel/node` `^38.0.0`) calling OpenAI Chat Completions (`fetch`).
- **Testing & Lint:** Vitest (`^4.1.12`), `oxlint` (`^1.94.0`).

### Pipeline Architecture

```text
Client message (browser)
  │
  ▼
[1. mask]         src/core/mask.ts -> maskPersonalInfo()
  │               Masks email -> url -> upi -> phone locally -> user reviews PreviewBox
  ▼
[2. rules]        src/core/rules.ts + src/core/exclusions.ts
  │               Vague terms, chrono-node + aaj/agle hafte dates, rule-based exclusions
  ▼
[3. AI proposes]  POST /api/analyse  ──(error / timeout / 429)──► rules-only fallback (aiAvailable: false)
  │               api/analyse.ts -> ratelimit.ts -> prompt.ts + schema.ts -> openai.ts (gpt-6-luna)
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
  ├──► ReplyBox -> src/core/replyparser.ts -> v2 brief diff
  └──► SpreadDrawer / SpreadPanel -> private "your estimate" (never sent to client)
```

### Verifier Rules (Plain Words)

In `src/core/verifier.ts` (`verify()`), every proposed point (whether from AI or `detectExclusions()`) goes through deterministic checks:

1. **Quote grounding (`findInOriginal`)**: Each quote is matched against the masked request after normalisation (lowercasing, straight quotes, standard dashes, collapsed whitespace, English number words to digits). If no exact normalised match exists, a 70%–130% word-window fallback checks for `>= 90%` word overlap (`Snapped`). If **no** quote matches, the point is **dropped**.
2. **Value containment (`valueInSpans`)**: For `deadline`, `chrono-node` verifies that the day and month of `value` match a date parsed in the quote span(s). For all other decisions, every number in `value` and every non-stopword content word (ignoring filler verbs like `need`/`provide` when other words remain, with light suffix stemming) must appear in the matched span(s); otherwise the point becomes `Unclear` (`value goes beyond the quote`).
3. **Exclusion (`hasNegationBefore`, `hasHindiNegation`)**: Clauses split on `. , ; ! ?` newlines and `but`. English negation cues before the value (excluding `NEGATION_EXCEPTIONS` such as `no later than`) or Hindi-English negation cues (`nahi chahiye`, `nahi`, `nahin`, `mat`, `bina`) anywhere in the clause outside the value assign sub-label `Excluded` -> **Out of scope**.
4. **Hedging (`hasHedge`)**: Non-excluded clauses (with `NEGATION_EXCEPTIONS` stripped so `later` in `no later than` does not trigger) are checked for uncertainty cues (`maybe`, `might`, `if possible`, `later`, `probably`, `shayad`, `baad mein`, etc.), marking the point `Unclear` (`Hedged`).
5. **Budget & style specificity**: `budget` without digits becomes `Unclear` (`no amount given`); `design_style` whose quote span contains any `VAGUE_TERMS` becomes `Unclear` (`vague style words`).
6. **AI `unclear` preserved**: A point with `suggested_label: "unclear"` is never promoted to `Confirmed`.
7. **Conflict detection (`markConflicts`)**: Across 8 `SINGLE_VALUE_DECISIONS` (`deadline`, `budget`, `pages`, `revisions`, `content_provider`, `hosting_domain`, `payment_terms`, `design_style`), two or more differing non-excluded `Confirmed` values are all downgraded to `Unclear` with sub-label `Conflict` (`two statements disagree`).

### How the AI Is Constrained

- **Strict JSON Schema (`api/_lib/schema.ts`)**: Calls OpenAI with `response_format: { type: "json_schema", json_schema: { name: "brief_points", strict: true, schema: ANALYSE_SCHEMA } }`, `additionalProperties: false` at all levels, enum-locked `decision` (13 keys) and `suggested_label` (`confirmed` | `unclear`), plus runtime validation in `parsePoint()` (`api/_lib/openai.ts`) and `parseAnalyseResponse()` (`src/pipeline.ts`).
- **Delimiter isolation (`api/_lib/prompt.ts`)**: `stripDelimiters()` loops to strip any `<<<REQUEST` or `REQUEST>>>` tokens from untrusted user text, wraps the masked request inside `<<<REQUEST ... REQUEST>>>`, and instructs the model to ignore any instructions inside the delimiters.
- **Quotes must exist**: The system prompt requires verbatim substrings from the request and values built solely from words in those quotes without negation/hedge words; `verify()` drops any point whose quotes do not exist in the masked request.
- **Model & timeout**: Configured via `OPENAI_MODEL=gpt-6-luna` (optional `OPENAI_TEMPERATURE`), with a 20,000 ms `AbortController` timeout.

### Rate Limiting and Storage

- **Rate limiting (`api/_lib/ratelimit.ts`)**: 15 requests per 10 minutes per client IP (`x-forwarded-for` / socket), returning HTTP `429` with `Retry-After`. Uses Upstash Redis REST (`INCR` + `EXPIRE` pipeline, 2,000 ms timeout) when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, failing open to a per-instance in-memory sliding-window `Map` (`checkRate`). Input length is capped at `MAX_REQUEST_CHARS = 6000`.
- **No database**: Zero server-side persistence or user accounts. Drafts and edits persist only in browser `localStorage` under `briefready:state:v1`.

---

## (e) Evaluation and QA Summary

### Evaluation Harness (`eval/results.md`, generated 2026-12-10)

> **Important distinction:** `eval/requests.json` and `eval/tricky.json` use hand-written **simulated AI output** (`simulatedAi`), not live LLM calls. In `eval/results.md` (generated 2026-12-10), the live model suite (`gpt-6-luna` via `api/_lib/openai.ts`) ran all 5 requests (**5/5 succeeded**, **0** invented `Confirmed`, avg **4.4/10** checklist decisions covered; **live model, one run per request, varies between runs**). `eval/live-trace.md` shows each AI-proposed point versus its verifier outcome (alongside the checklist status) for those 5 requests.

| Suite | Mode / Source | Result | Invented-Confirmed (target 0) | Details |
| --- | --- | --- | ---: | --- |
| Requests (5) | **Simulated AI output** (`eval/requests.json`) | Avg **4.4/10** checklist decisions covered | **0** | `bakery` 4/10 (3C/4U/1E/0D, breakdown `1/3/6/0`); `coaching-classes` 5/10 (4C/4U/0E/0D, `1/4/5/0`); `clothing-boutique` 5/10 (6C/0U/0E/0D, `5/0/5/0`); `gym-hinglish` 4/10 (3C/3U/0E/0D, `1/3/6/0`); `architect-portfolio` 4/10 (4C/1U/1E/0D, `3/1/6/0`) |
| Tricky suite (25) | **Simulated AI output** (`eval/tricky.json`) | **25/25** passed | **0** | Failing IDs: none (`negation` 4/4, `hedge` 4/4, `conflict` 3/3, `hidden-instructions` 3/3, `hindi-english` 4/4, `empty-or-greeting` 2/2, `very-long` 2/2 [3570 & 3403 chars], `non-website` 3/3) |
| Reply parser (38) | **Deterministic** (`eval/replies.json`) | **38/38** passed | n/a | Clean parsed: **18/18**; Ambiguous left open: **20/20** |
| Optional stimuli | `eval/stimuli.json` | Not present | n/a | Optional 20-request dataset not added |
| Live model | **Live model, one run per request, varies between runs** (`api/_lib/openai.ts`, `gpt-6-luna`) | **5/5** succeeded, Avg **4.4/10** checklist decisions covered | **0** | `bakery` 5/10 (4C/3U/1E/0D/0IC); `coaching-classes` 5/10 (5C/3U/0E/0D/0IC); `clothing-boutique` 5/10 (6C/1U/0E/0D/0IC); `gym-hinglish` 3/10 (2C/2U/1E/0D/0IC); `architect-portfolio` 4/10 (3C/1U/1E/0D/0IC); per-point verifier trace in `eval/live-trace.md` |

#### Live Model Results (`eval/results.md` & `eval/live-trace.md`, model `gpt-6-luna`)

- **Model:** `gpt-6-luna` | **Requests run:** 5 | **Invented-Confirmed:** **0** | **Avg checklist decisions covered:** **4.4/10**

| ID | Label | Confirmed | Unclear | Excluded | Dropped | Invented-Confirmed | Checklist Covered | Error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `bakery` | Bakery website | 4 | 3 | 1 | 0 | 0 | 5/10 | — |
| `coaching-classes` | Coaching institute (vague) | 5 | 3 | 0 | 0 | 0 | 5/10 | — |
| `clothing-boutique` | Clothing boutique (ecommerce) | 6 | 1 | 0 | 0 | 0 | 5/10 | — |
| `gym-hinglish` | Gym (Hinglish) | 2 | 2 | 1 | 0 | 0 | 3/10 | — |
| `architect-portfolio` | Architect portfolio (short & vague) | 3 | 1 | 1 | 0 | 0 | 4/10 | — |

**Honest reading:** All 5/5 requests returned with **0** invented `Confirmed` points and **0** dropped points, covering an average of **4.4/10** checklist decisions—matching the simulated average overall while varying per request (`5/10` on `bakery`, `coaching-classes`, and `clothing-boutique`, `3/10` on `gym-hinglish`, and `4/10` on `architect-portfolio`). Because these results come from a single run per request and live model output varies between runs, a single pass cannot guarantee identical extraction on repeat runs. An earlier live run had missed the explicit `"No need for a mobile app"` exclusion in `bakery`, which led to adding the deterministic rule-based exclusion safety net (`src/core/exclusions.ts`, routed through `verify()`), and after the first live trace, prompt and verifier fixes were applied: `api/_lib/prompt.ts` instructs the model to build `value` strictly from words in its quote(s) and keep negation/hedge words out of `value`, paired with leading-negation stripping and light suffix stemming in `src/core/verifier.ts` so valid points are not downgraded on phrasing differences. `eval/live-trace.md` records each AI-proposed point alongside its verifier outcome and resulting checklist status for every request.

### Exclusions Audit (`docs/EXCLUSIONS_AUDIT.md`)

Generated by `qa/exclusions-audit.test.ts` directly from `detectExclusions(text)`:

- **Total texts audited:** **59** (4 `src/examples.ts`, 5 `eval/requests.json`, 25 `eval/tricky.json`, 25 extra freelancer messages)
- **Correct:** **59**
- **False positives:** **0**
- **Misses:** **0**

### QA Report & Current Test Suite (`docs/QA_REPORT.md`)

- **QA audit snapshot (2026-12-10, prior to fixes & redesign):** `npm test` ran **24** test files and **246** total tests (**232** passed, **14** expected fail via `it.fails` across 8 documented findings `QA-01`–`QA-08`: 1 high, 5 medium, 2 low), with `qa/*.test.ts` contributing **88** tests (**74** passed, **14** expected fail) and `npx tsc -b` exiting `0`.
  - Audited areas: `qa/pipeline-e2e.test.ts` (11 tests: 10 passed, 1 expected fail), `qa/api.test.ts` (7/7 passed), `qa/verifier-props.test.ts` (6 tests: 4 passed, 2 expected fail across 200+ seeded trials), `qa/mask.test.ts` (10 tests: 4 passed, 6 expected fail), `qa/replyparser.test.ts` (45 tests: 41 passed, 4 expected fail), `qa/spread.test.ts` (5 tests: 4 passed, 1 expected fail), `qa/security-xss-injection.test.ts` (3/3 passed), `qa/no-window.test.ts` (1/1 passed).
- **Current state after QA fixes and UI redesign:** Verified in this session via `npm test` (**26** test files passed, **351** tests passed, 0 failed) and `npx tsc -b` (exited `0`).

---

## (f) Changes Made to the Original Plan

Condensed from `CHANGES.md`:

- **Pinned Vite 6 / `@vitejs/plugin-react` 4** instead of Vite 8 because the development environment runs Node 20.18 (Vite 8 requires Node >= 20.19).
- **Fixed 3 rule gaps surfaced by eval** (`neg-4` `"skip"`, `hedge-3` `"probably"`, `hin-4` Hindi-English clause negation) without changing test expectations, lifting the tricky suite from 22/25 to 25/25 (simulated AI output).
- **Added Hindi-English negation extension**: `nahi`/`nahin`/`mat`/`bina` apply anywhere in the clause because Hindi places negation after the value.
- **Refined Scope Spread open-ordering baseline**: open ordering in v1 includes at least the WhatsApp option (`1.75` days / `7,000` rupees), moving to `3.75–5.25` days (`15,000–21,000` rupees) in v2.
- **Added rule-based exclusion detector (`src/core/exclusions.ts`)** routed through `verify()` after a live `gpt-6-luna` trace showed the model occasionally skipping explicit exclusions.
- **Tightened extraction prompt (`api/_lib/prompt.ts`) + added light suffix stemming (`src/core/verifier.ts`)** after the live trace showed valid points downgraded for minor word-form or negation phrasing differences.
- **Vercel-only hosting**: dropped the originally planned separate Render backend; `/api/analyse` runs as a Vercel Function (`api/analyse.ts`).
- **UI redesign (Dec 2026)**: Redesigned the frontend around a "marked-up brief" notebook layout (self-hosted Literata + Hanken Grotesk, proofreader margin marks, 3-column desktop workspace, single-ledger brief sheet with `ChecklistView` unrendered, WhatsApp bubbles, `v1`/`v2` diff, estimate drawer, loading progress, reduced-motion support, and modular `state`/`hooks`/`layout` refactor) with zero changes to `src/core/*`, `src/pipeline.ts`, or `api/*`, plus real-browser fixes for clipped highlight text, truncated brief lines, and sparse margin marks.

---

## (g) Known Limitations

- **In-memory rate limiter resets when Upstash is unconfigured**: `api/_lib/ratelimit.ts` falls back to a per-instance `Map` (15 req / 10 min per IP) when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are not set, so limits reset on serverless cold starts and are not shared across instances.
- **`localStorage` only**: Drafts, overrides, brief edits, and replies are saved only in the browser (`briefready:state:v1`); there are no user accounts, server-side storage, or shareable links.
- **Partial client-side PII masking**: `maskPersonalInfo()` masks emails, URLs, UPI IDs, and phone numbers, not person names or physical addresses—users must check the preview before sending.
- **Stateless AI call & verbatim string quotes**: Each analysis is a single stateless call (max 6,000 chars); the model returns quote strings rather than character offsets, and `findInOriginal()` resolves spans deterministically.
- **Small Hinglish vocabulary & website-only checklist**: Hinglish rules cover a fixed set of cues (`VAGUE_TERMS`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `aaj`/`agle hafte`; `kal` is ignored as ambiguous), and `CHECKLIST_DECISIONS`, `OPTIONS`, and `spread.ts` assume website projects priced in INR (`₹`).
- **AI omissions appear as `Missing`**: When `aiAvailable` is `true`, any checklist decision with zero extracted points is marked `Missing` until manually overridden or answered via follow-up questions.
- **Simulated vs. live evaluation coverage**: `eval/results.md` currently reports simulated AI outputs (`simulatedAi`); live-model evaluation requires `OPENAI_API_KEY` and `OPENAI_MODEL` and varies across runs.

---

## (h) AI Disclosure

- **Product runtime model:** `gpt-6-luna` via OpenAI Chat Completions (`OPENAI_MODEL`).
- **Development assistance:** Code in this repository was written with AI assistance (Claude Code orchestrating, Google Antigravity agents writing code) and reviewed and tested by the owner (Ratnesh).
- **Project license:** MIT License (`LICENSE`, Copyright (c) 2026 Ratnesh Singh).
- **Libraries & licenses (from `package.json` and installed package metadata):**
  - `react` (`^19.3.1`), `react-dom` (`^19.3.1`) — MIT
  - `chrono-node` (`^2.10.3`) — MIT
  - `@fontsource-variable/literata` (`^5.3.1`), `@fontsource-variable/hanken-grotesk` (`^5.3.1`) — OFL-1.1
  - `vite` (`^6.4.6`), `@vitejs/plugin-react` (`^4.7.0`), `vitest` (`^4.1.12`) — MIT
  - `typescript` (`~7.0.2`) — Apache-2.0
  - `oxlint` (`^1.94.0`), `@vercel/node` (`^38.0.0`) — MIT
  - `@types/node` (`^26.6.6`), `@types/react` (`^19.3.0`), `@types/react-dom` (`^19.3.0`) — MIT

---

## (i) Three Major Improvements for Round 3 (**PROPOSALS — for owner selection, not yet implemented**)

1. **PROPOSAL 1 — Editable point & quote correction flow with live re-verification**: Today users can toggle a point between `Confirmed` and `Unclear` with an optional reason or edit brief text lines manually, but cannot fix a misextracted AI point's `value` or select a corrected quote span in `OriginalPane` and have `verify()` / `valueInSpans()` re-check it. Adding inline point/quote editing wired directly through `verify()` would turn freelancer corrections into verified evidence rather than raw text overrides.
2. **PROPOSAL 2 — Multi-project templates & broader Hinglish / regional-language support**: Currently `CHECKLIST_DECISIONS` (10 items), `OPTIONS`, and `spread.ts` assume Indian freelance website builds, and `rules.ts` covers a small fixed Hinglish list. Supporting selectable project types (e.g., mobile app, branding/design, content/retainer) with per-type checklists, multiple-choice options, and expanded Hinglish negation/hedge/date rules would make BriefReady useful beyond web builds.
3. **PROPOSAL 3 — Client-approval export & multi-run live-model evaluation dashboard**: Today briefs are copied as plain text or Markdown and live model checks are a single-run CLI trace (`eval/live-trace.md`). Adding a shareable read-only brief / PDF export with a client-approval state alongside a populated `eval/stimuli.json` and multi-run `gpt-6-luna` accuracy tracking would close the loop with clients and measure real-model variance across runs.

---

## (j) Screenshots

> **Note:** Exact filenames inside `docs/screenshots/` could not be listed automatically because directory-listing tools are unavailable and shell commands are restricted to `npm test` / `npx tsc -b`. Replace the placeholder entries below with the exact filenames from `docs/screenshots/`.

- `docs/screenshots/<filename-1>.png` — Desktop empty intake state showing the paper-strip example chips, privacy note, and four-step **How it works** overview.
- `docs/screenshots/<filename-2>.png` — Inline PII masking preview (**What will be sent**) with contact placeholder chips before sending to `/api/analyse`.
- `docs/screenshots/<filename-3>.png` — Three-column desktop results workspace (`OriginalPane` highlighted quotes, `BriefEditor` ruled sheet with proofreader margin marks + `PointsPane` evidence, and WhatsApp bubble questions + `ReplyBox`).
- `docs/screenshots/<filename-4>.png` — Updated `v2` brief diff after applying a client reply, showing `v2` margin marks, `(updated)` lines, and unresolved tokens left open without guessing.
- `docs/screenshots/<filename-5>.png` — **Your estimate** (`SpreadDrawer` / `SpreadPanel`) showing private effort/fee spread, rupee ruler bracket, and budget warning.
- `docs/screenshots/<filename-6>.png` — Mobile responsive layout (`< 768px`) with index tabs (`Original`, `Points`, `Brief`, `Questions`) and sticky bottom action bar.
