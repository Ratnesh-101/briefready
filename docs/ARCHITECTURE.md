# BriefReady Architecture

This document describes the implemented architecture of BriefReady based on `api/`, `src/`, `src/core/`, and `eval/`.

## Design Goal

BriefReady separates **untrusted natural-language extraction** from **deterministic verification and brief assembly**:

- **AI proposes**: `api/analyse.ts` calls OpenAI Chat Completions (`api/_lib/openai.ts`) with a strict JSON Schema (`api/_lib/schema.ts`) and returns candidate points with verbatim quotes and a `suggested_label`.
- **Code verifies**: `src/core/verifier.ts` (`verify`) is the single gatekeeper that decides whether any point is `confirmed` or `unclear`, assigns `excluded` / `hedged` / `conflict` sub-labels, and drops ungrounded suggestions.

## End-to-End Data Flow

```text
Browser (src/App.tsx)
  │
  ├─► maskPersonalInfo(requestText) [src/core/mask.ts]
  │     Replaces email -> [email], url -> [link], upi -> [upi], phone -> [phone]
  │     User reviews/edits previewText before sending
  │
  ├─► POST /api/analyse { request: previewText } [api/analyse.ts]
  │     ├─ Validates POST, non-empty string, length <= 6000 chars
  │     ├─ Sliding-window IP rate limit: 15 req / 10 min [api/_lib/ratelimit.ts]
  │     └─ callOpenAI() [api/_lib/openai.ts]
  │          ├─ System/user delimiter isolation: <<<REQUEST ... REQUEST>>> [api/_lib/prompt.ts]
  │          ├─ response_format: json_schema (strict: true) [api/_lib/schema.ts]
  │          └─ 20s timeout; returns { ok: true, points } or { ok: false, error }
  │
  └─► runPipeline(analysedText, aiInput) [src/pipeline.ts]
        ├─ verify(request, aiPoints) [src/core/verifier.ts]
        │    Uses normalise.ts + rules.ts + chrono-node
        ├─ recomputeFromPoints()
        │    ├─ findDates(request) [src/core/rules.ts]
        │    ├─ buildChecklist(points, aiAvailable, ruleFoundDeadline) [src/core/checklist.ts]
        │    ├─ buildBrief(points, checklist) [src/core/brief.ts]
        │    ├─ buildQuestions(checklist, max=6) [src/core/questions.ts]
        │    └─ findVagueTerms(request) [src/core/rules.ts]
        │
        └─ Optional follow-up loop:
             ReplyBox -> parseReply(rawReply, questions) [src/core/replyparser.ts]
               -> mergeReplyAnswers() -> applyReplyPoints() -> recomputeFromPoints() -> v2 brief
```

## Module Map

### Serverless API (`api/`)

| File | Responsibility |
| --- | --- |
| `api/analyse.ts` | Vercel serverless handler (`POST /api/analyse`). Validates request body (`MAX_REQUEST_CHARS = 6000`), extracts client IP from `x-forwarded-for` / socket, enforces rate limit (`Retry-After` on 429), and calls `callOpenAI`. |
| `api/_lib/prompt.ts` | Strips any nested `<<<REQUEST` / `REQUEST>>>` delimiters from untrusted user text (`stripDelimiters`) and wraps the request as data inside delimiters (`buildMessages`). |
| `api/_lib/schema.ts` | Defines `DECISION_TYPES` (13 decision keys), `SUGGESTED_LABELS` (`confirmed`, `unclear`), and `ANALYSE_SCHEMA` (`strict: true`, `additionalProperties: false`). |
| `api/_lib/openai.ts` | Calls `https://api.openai.com/v1/chat/completions` with a 20,000 ms `AbortController` timeout, optional `OPENAI_TEMPERATURE`, refusal/error handling, and runtime response validation (`parsePoint`). |
| `api/_lib/ratelimit.ts` | In-memory sliding-window rate limiter (`15` requests per `10 * 60 * 1000` ms per IP). Resets per serverless instance. |

### Core Deterministic Engine (`src/core/`)

| File | Responsibility |
| --- | --- |
| `src/core/types.ts` | Defines half-open character range `Span = { start: number; end: number }`. |
| `src/core/mask.ts` | Masks PII in strict order (`email` -> `url` -> `upi` -> `phone`) so UPI IDs like `9876543210@ybl` become `[upi]` rather than `[phone]@ybl`. |
| `src/core/normalise.ts` | `normalise()` converts text to lowercase, normalises curly quotes and en/em dashes, collapses whitespace, and maps whole-word English number words (`one`–`twenty`, `thirty`, `forty`, `fifty`, `hundred`) to digits while maintaining `toOriginal` character indices. `findInOriginal()` runs exact normalised lookup first, then a 70%–130% word-window snap fallback (`>= 90%` overlap, `snapped: true`). |
| `src/core/rules.ts` | Deterministic lists (`VAGUE_TERMS`, `NEGATION_CUES`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `NEGATION_EXCEPTIONS`) and functions: `findVagueTerms()`, `splitClauses()`, `hasNegationBefore()`, `hasHindiNegation()`, `hasHedge()`, and `findDates()` (`chrono-node` + `aaj` / `agle hafte`). |
| `src/core/verifier.ts` | Implements `verify()` and `valueInSpans()`. Grounds quotes, checks value containment (`chrono-node` day/month comparison for `deadline`, number + content-word containment otherwise), applies English/Hinglish negation and hedging checks, checks budget digits and vague design words, preserves AI `unclear` suggestions, and runs `markConflicts()` across 8 `SINGLE_VALUE_DECISIONS`. |
| `src/core/checklist.ts` | Maps verified points onto the 10 fixed `CHECKLIST_DECISIONS` with status `confirmed`, `unclear`, `missing`, or `not_checked`. |
| `src/core/brief.ts` | Builds the 7-section `Brief` (`Project`, `Deadline`, `Confirmed requirements`, optional `Out of scope`, `Deliverables checklist`, `Open questions`, `Your terms`) and renders plain text or Markdown. |
| `src/core/questions.ts` | Holds the `OPTIONS` catalogue and `QUESTION_PRIORITY` (7 decisions); picks up to 6 `missing` / `unclear` items (`buildQuestions`) and formats a plain-text WhatsApp message (`formatQuestionsMessage`). |
| `src/core/replyparser.ts` | Parses numbered, compact, and positional client replies (`parseReply`) with strict ambiguity rejection and converts confirmed answers into `VerifiedPoint`s (`answerToPoint`). |

### Application Orchestration & UI (`src/`)

- `src/pipeline.ts`: Connects `verify`, `buildChecklist`, `buildBrief`, `buildQuestions`, `findVagueTerms`, `findDates`, user label overrides (`applyLabelOverrides`), client reply merging (`mergeReplyAnswers`, `applyReplyPoints`, `applyClientReply`), and LCS line diffing (`getChangedBriefLineKeys`).
- `src/App.tsx`: Manages client-side state persisted to `localStorage` (`briefready:state:v1`), handles masking preview, `/api/analyse` calls with rules-only fallback, mobile tabs (`original`, `points`, `brief`, `questions`), manual label overrides, inline brief editing, `v1` / `v2` toggling, and reply application.
- `src/components/`: `OriginalPane.tsx`, `PointsPane.tsx`, `ChecklistView.tsx`, `BriefEditor.tsx`, `QuestionsView.tsx`, `ReplyBox.tsx`.

### Evaluation Harness (`eval/`)

- `eval/eval.test.ts` runs via `npm run eval` (`vitest run eval`) and writes `eval/results.md`:
  - `eval/requests.json`: 5 sample requests evaluated with `simulatedAi` fixtures.
  - `eval/tricky.json`: 25 adversarial/edge-case fixtures across 8 categories (`negation`, `hedge`, `conflict`, `hidden-instructions`, `hindi-english`, `empty-or-greeting`, `very-long`, `non-website`).
  - `eval/replies.json`: 38 deterministic reply-parser cases (18 clean, 20 ambiguous).
  - `eval/stimuli.json` (optional): loaded in rules-only mode if present.
  - Live model suite: runs `eval/requests.json` through `callOpenAI()` only when `OPENAI_API_KEY` and `OPENAI_MODEL` are set.
