# BriefReady Architecture

This document describes the implemented architecture of BriefReady based on `api/`, `src/`, `src/core/`, `src/hooks/`, `src/state/`, `src/components/`, and `eval/`.

## Design Goal

BriefReady separates **untrusted natural-language extraction** from **deterministic verification and brief assembly**:

- **AI proposes**: `api/analyse.ts` calls OpenAI Chat Completions via `callOpenAIMultiPass()` (`api/_lib/openai.ts`) with a strict JSON Schema (`api/_lib/schema.ts`) and returns candidate points with verbatim quotes and a `suggested_label`.
- **Code verifies**: `src/core/verifier.ts` (`verify()`) is the gatekeeper for AI-extracted request points: it decides whether a proposal is `confirmed` or `unclear`, assigns `excluded` / `hedged` / `conflict` sub-labels, and drops ungrounded suggestions. Client-reply points are confirmed by the deterministic reply parser/verifier, and unmatched text is added only after the user chooses **Add to brief**.

## End-to-End Data Flow

```text
Browser (src/App.tsx, src/hooks/useAnalysis.ts, src/hooks/useBriefState.ts)
  │
  ├─► 1. Local Masking & Preview [src/core/mask.ts + src/core/maskNames.ts]
  │     ├─ maskPersonalInfo(): email -> [email], url -> [link], upi -> [upi],
  │     │    gstin -> [gstin], pan -> [pan], ifsc -> [ifsc],
  │     │    triggered account -> [account], aadhaar -> [aadhaar],
  │     │    phone -> [phone], triggered pin -> [pin]
  │     ├─ createPreviewMaskState(): detectNamesAndAddresses() + applyNameAndAddressMasksDetailed()
  │     │    masks likely names ([name]), street addresses & 6-digit PINs ([address]),
  │     │    plus manual selections ([private]) with removable unmask chips in PreviewBox
  │     └─ User reviews/edits previewText before sending
  │
  ├─► 2. POST /api/analyse { request: previewText }
  │     ├─ Client [src/hooks/useAnalysis.ts]:
  │     │    Validates 15..6000 chars; AbortController + runSeqRef cancellation;
  │     │    25,000 ms timeout + 1 retry on network/timeout/5xx (never 4xx/429);
  │     │    parses Retry-After on 429; 8,000 ms "Still working..." notice
  │     └─ Server [api/analyse.ts + vercel.json (maxDuration: 30)]:
  │          ├─ Cache-Control: no-store; requires POST (405 otherwise)
  │          ├─ Resolves IP (x-real-ip -> x-vercel-forwarded-for -> rightmost x-forwarded-for -> socket)
  │          ├─ checkRateAsync(ip): 15 req / 10 min via Upstash REST (2s timeout) or bounded Map
  │          ├─ Requires Content-Type: application/json (415) & raw body <= 16,384 chars (413)
  │          ├─ Validates non-empty string <= 6,000 chars (400)
  │          └─ callOpenAIMultiPass(): 1..3 passes (default 2), 20s timeout/pass,
  │               delimiter isolation (<<<REQUEST ... REQUEST>>>), strict JSON Schema
  │               Returns { ok: true, points } or { ok: false, error: "AI service is temporarily unavailable." }
  │
  ├─► 3. Deterministic Pipeline [src/pipeline.ts] (or rules-only fallback if !ai.ok)
  │     ├─ detectExclusions(request) [src/core/exclusions.ts] + filterUncoveredRuleExclusions()
  │     ├─ verify(request, combinedPoints) [src/core/verifier.ts]
  │     │    Uses normalise.ts + rules.ts + chrono-node
  │     └─ recomputeFromPoints()
  │          ├─ findDates(request) [src/core/rules.ts] (chrono-node + aaj/parso/agle hafte/agle mahine)
  │          ├─ project type: projectKindOf(request) [src/core/projectKind.ts], or the user's chip override (kindOverride)
  │          ├─ buildChecklist(...) [src/core/checklist.ts] using the type's rows from src/core/projectTemplates.ts
  │          ├─ buildBrief(points, checklist, kind) + applyOverrideReasonsToBrief() [src/core/brief.ts]
  │          ├─ buildQuestions(checklist, kind) [src/core/questions.ts]: all open items in the type's
  │          │    questionPriority order; the first CORE_QUESTION_COUNT = 6 form the main list,
  │          │    the rest go under "More questions (optional)"
  │          └─ findVagueTerms(request) [src/core/rules.ts] (52 VAGUE_TERMS entries)
  │
  └─► 4. Interactive Loops & Persistence [src/App.tsx]
        ├─ Label overrides: applyLabelOverrides() -> recomputeFromPoints()
        ├─ Reply loop: ReplyBox -> masked reply
        │    -> "APPROVE BR-xxxx"? parseApprovalCommand() [src/core/scopePack.ts], no network call
        │    -> parseReply() [src/core/replyparser.ts] (no AI call)
        │    -> only if nothing parsed or clauses left open: POST /api/parse-reply [api/parse-reply.ts]
        │         -> verifyReplyProposals() [src/core/replyVerifier.ts]; code-only result kept on any failure
        │    -> mergeReplyAnswers() -> applyReplyPoints() -> recomputeFromPoints() -> v2 brief + LCS diff
        ├─ Scope pack: ScopePackModal -> buildScopePack() [src/core/scopePack.ts] from the displayed brief
        ├─ Private estimator: SpreadDrawer / SpreadPanel -> deriveSpreadInput()
        │    -> estimateSpread() + orderQuestionsBySpread() + budgetFlag() [src/core/spread.ts]
        ├─ Guided walkthrough: DemoTour -> executeBakeryDemoAnalysis() (~8s live timeout + recorded fallback)
        └─ Persistence: localStorage briefready:state:v1 (masked requestText) & briefready:theme
```

## Module Map

### Serverless API & Deployment Config (`api/`, `vercel.json`)

| File | Responsibility |
| --- | --- |
| `vercel.json` | Sets `maxDuration = 30` for `api/analyse.ts` and `api/parse-reply.ts`, global security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`), and `Cache-Control: no-store` on `/api/analyse`. |
| `api/analyse.ts` | Vercel serverless handler (`POST /api/analyse`). Sets `Cache-Control: no-store`, enforces `POST`, resolves/validates client IP (`isIP()`, max `45` chars), runs `checkRateAsync(ip)` before body parsing, checks `Content-Type: application/json` (`415`) and `MAX_RAW_BODY_CHARS = 16_384` (`413`), validates `request` (`1..6000` chars), calls `callOpenAIMultiPass()`, and returns a generic error message (`"AI service is temporarily unavailable."`) on config/upstream errors. |
| `api/parse-reply.ts` | Round 3. Vercel serverless handler (`POST /api/parse-reply`) for free-text client replies: same rate limiter and `415` / `413` / `400` checks as `/api/analyse`, reply up to `MAX_REPLY_CHARS = 4_000`, at most `MAX_QUESTIONS = 20` questions, strict JSON schema (`api/_lib/replySchema.ts`), prompt with delimiter isolation (`api/_lib/replyPrompt.ts`), `18_000 ms` timeout, at most `30` proposals, generic error messages. Returns proposals only; the browser verifies them. |
| `api/health.ts` | Vercel serverless handler (`GET /api/health`). Sets `Cache-Control: no-store`, enforces `GET`, and returns `checkHealthCached()`. |
| `api/_lib/health.ts` | `checkHealth()` probes Upstash Redis REST (`["PING"]`, `2,000 ms` timeout) and reports `{ ok: true, limiter: "upstash" \| "memory", upstash: ... }` without exposing credentials; `checkHealthCached()` caches results for `HEALTH_CACHE_TTL_MS = 30_000` ms and coalesces concurrent in-flight probes. |
| `api/_lib/ratelimit.ts` | Rate limiter enforcing `15` requests per `10` minutes (`WINDOW_MS`) per normalized IP (`normalizeIpKey`). `checkRateAsync()` uses Upstash Redis REST (`INCR` + `EXPIRE` pipeline, `2,000 ms` timeout) with an in-memory `blockedWindows` short-circuit and fails open to `checkRate()` (in-memory sliding-window `Map`). Both maps are bounded to `MAX_RATE_LIMIT_MAP_ENTRIES = 1_000`. |
| `api/_lib/prompt.ts` | Loops to strip nested `<<<REQUEST` / `REQUEST>>>` delimiters (`stripDelimiters`), wraps masked text inside delimiters (`buildMessages`), and appends recall instructions (`PASS_2_RECALL_PROMPT`, `PASS_3_RECALL_PROMPT`) for multi-pass extraction. |
| `api/_lib/schema.ts` | Defines the 15 decision values accepted from the AI, `SUGGESTED_LABELS` (`confirmed`, `unclear`), and `ANALYSE_SCHEMA` (`strict: true`, `additionalProperties: false`). The frontend `Decision` union has 16 values because `scope` is a UI/template decision and is not accepted in the model response schema. |
| `api/_lib/openai.ts` | `callOpenAIMultiPass()` executes `OPENAI_PASSES` parallel Chat Completions calls (default `2`, clamped `1–3`), each with a `20,000 ms` `AbortController` timeout and optional `OPENAI_TEMPERATURE` validated to `[0, 2]`. `parsePoint()` validates `decision` against `DECISION_TYPES` and caps `note` at `MAX_NOTE_CHARS = 200`; `mergePassPoints()` deduplicates and caps merged points at `MAX_MERGED_POINTS = 40`. |

### Core Deterministic Engine (`src/core/`)

| File | Responsibility |
| --- | --- |
| `src/core/types.ts` | Defines `Span = { start: number; end: number }` and `MAX_REQUEST_CHARS = 6000`. |
| `src/core/mask.ts` | `maskPersonalInfo()` masks PII/IDs in strict precedence (`email` -> `url` -> `upi` -> `gstin` -> `pan` -> `ifsc` -> triggered `account` -> grouped/triggered `aadhaar` -> `phone` -> triggered `pin`) with currency guards. Also exports `maskAllPersonalInfo()` composing `maskPersonalInfo()` with `detectNamesAndAddresses()` + `applyNameAndAddressMasks()`. |
| `src/core/maskNames.ts` | Best-effort deterministic rule engine (`detectNamesAndAddresses`, `applyNameAndAddressMasks`, `applyNameAndAddressMasksDetailed`) masking person names (`[name]`), street addresses and 6-digit Indian PIN codes (`[address]`), and manual `[private]` spans while guarding scope/UI/project nouns via stoplists and disqualifiers. |
| `src/core/normalise.ts` | `normalise()` converts text to lowercase, normalises curly quotes and dashes, collapses whitespace, and maps English number words and Hinglish range phrases (`do-teen`) to digits while maintaining `toOriginal` / `toOriginalEnd` indices. `findInOriginal()` runs exact normalised lookup first, then a 70%–130% word-window snap fallback (`>= 90%` overlap, `snapped: true`). |
| `src/core/rules.ts` | Deterministic vocabularies (`52` `VAGUE_TERMS`, `NEGATION_CUES`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `NEGATION_EXCEPTIONS`, `NON_EXCLUSION_NEGATION_PHRASES`, copula/subclause guards) and functions: `findVagueTerms()`, `splitClauses()`, `hasNegationBefore()`, `hasTrailingNegation()`, `hasHindiNegation()`, `hasHedge()`, and `findDates()` (`chrono-node` + `aaj`, `parso`, `agle hafte`, `agle mahine`; ignoring `kal`). |
| `src/core/exclusions.ts` | Rule-based exclusion detector (`detectExclusions()`) scanning English and Hinglish clauses so explicit client exclusions (e.g. `"no blog needed"`, `"online payment nahi chahiye"`) are caught even if missed by the LLM or running in rules-only mode, then routed through `verify()`. |
| `src/core/verifier.ts` | Implements `verify()` and `valueInSpans()`. Grounds quotes, checks value containment (date/year/remainder checks for `deadline`, currency + range-bound + decimal/content-word containment otherwise), inspects all matched spans/clauses for exclusions and hedging, checks category gates and detected vague terms on every would-be Confirmed value (design-style uses a specialized reason), sanitises AI notes (`sanitiseAiNote`), preserves AI `unclear`, and runs `markConflicts()` (`valuesCompatible()` across `SINGLE_VALUE_DECISIONS`: `deadline`, `budget`, `pages`, `revisions`). |
| `src/core/projectKind.ts` | Round 3. `ProjectKind` (`website`, `web_app`, `mobile_app`, `design_branding`), `projectKindOf()` keyword classifier ignoring negated or already-owned mentions, and `normalizeProjectKind()` for old saved values (`branding`). |
| `src/core/projectTemplates.ts` | Round 3. `PROJECT_TEMPLATES`: per type, checklist rows and possible question slots (website 10, web app 8, mobile app 8, design / branding 9). Branding uses distinct `concept_count` and `usage_rights` decisions rather than overloading `deliverable` or `other`. At most six open questions are in the main list; remaining open questions are optional. Also defines question options, brief wording, and the estimate model (`hasRates` true only for website; other types have day-range items). |
| `src/core/checklist.ts` | Maps points that passed verification onto the project type's checklist rows (`confirmed`, `unclear`, `missing`, `not_checked`); website-only rows are marked not applicable on other types; rule-detected dates show on the deadline row as `unclear` in rules-only mode. |
| `src/core/brief.ts` | Builds the `Brief` with up to 8 sections (`Project`, `Timeline`, `Confirmed requirements`, `Budget and revisions` when present, `Out of scope` when present, `Deliverables checklist`, `Open questions`, `Your terms` when present) and renders plain text (`briefToPlainText`) or Markdown (`briefToMarkdown`), both without `Your terms`. Derived lines are written in the third person (Round 3). |
| `src/core/questions.ts` | `buildQuestions(checklist, kind)` emits every open decision in the type's `questionPriority` order; `CORE_QUESTION_COUNT = 6` sets the main list and the rest are listed under "More questions (optional)". `freezeQuestionList()` keeps numbers stable after the first build; `formatQuestionsMessage()` renders plain-text WhatsApp questions. |
| `src/core/replyVerifier.ts` | Round 3. `verifyReplyProposals()` applies an AI-proposed reply answer only if its quote is found in the masked reply (placeholders rejected), it is not negated or hedged (English and Hinglish cues), and it does not conflict with another answer; every uncovered clause stays in `unused`. |
| `src/core/scopePack.ts` | Round 3. `buildScopePack()` from the displayed brief (Project, Timeline, Scope, Budget, Out of scope, Assumptions, Revisions, Payment milestones, Deliverables checklist, Open questions, and Estimate only on opt-in); version code `BR-` + 4 hex digits from a 32-bit FNV-1a hash; `parseApprovalCommand()` (`APPROVE BR-xxxx`; wrong or stale code rejected); WhatsApp approval text; `findPerspectiveLeaks()` first/second-person check (English and Hinglish, quoted client text excluded). The approval is a mark kept in the browser, not a signature. |
| `src/core/replyparser.ts` | Parses numbered, compact, positional, and open-ended `deadline` replies (`parseReply`) with strict clause-level hedge/negation/dictionary-word rejection and converts confirmed answers into `VerifiedPoint`s (`answerToPoint`). |
| `src/core/spread.ts` | Private internal effort & fee estimator (`PRESETS` for `Student`, `Mid-level`, `Studio`, `estimateSpread`, `rankQuestionsBySpread` preserving `ALWAYS_ASK`, `budgetFlag`). Types without rates get a days-only estimate from their template items. Never included in copied briefs or WhatsApp messages; included in the scope pack only on opt-in. |

### Application Orchestration, Hooks, Persistence & UI (`src/`)

- `src/pipeline.ts`: Connects `detectExclusions`, `verify`, `buildChecklist`, `buildBrief`, `buildQuestions`, `findVagueTerms`, `findDates`, `parseAnalyseResponse`, `applyLabelOverrides`, `applyClientReply` (`mergeReplyAnswers`, `applyReplyPoints`), `getChangedBriefLineKeys` (LCS diff), `deriveSpreadInput`, `parseBudgetMaxRupees`, `orderQuestionsBySpread`, `summarizeMaskedItems`, and `getNextTabOnKey`.
- `src/state/persistence.ts`: Manages `localStorage` persistence under `STORAGE_KEY = "briefready:state:v1"`, masking `requestText` via `maskAllPersonalInfo()` on both `loadPersistedState()` and `savePersistedState()`. Round 3 adds optional `projectKind`, `includeEstimateInPack` and `packApproval` (validated `BR-XXXX` code and timestamp); older drafts still load.
- `src/hooks/useBriefState.ts`: Owns brief/reply/override/spread state, wraps `runPipeline`, `recomputeFromPoints`, `deriveSpreadInput`, and `estimateSpread` in `try/catch` (`pipelineError`), and syncs with `persistence.ts` (pausing writes while `DemoTour` is active).
- `src/hooks/useAnalysis.ts`: Manages masking preview state (`PreviewMaskState`, unmask chips, `[private]` selection), `validateRequestInput()` (`15..6000` chars), `fetchAnalyseWithRetry()` (`25_000 ms` `AbortController` timeout + 1 retry on network/timeout/5xx, never 4xx/429), `429` `Retry-After` cooldown state, `8_000 ms` `"Still working..."` indicator, `runSeqRef` + `AbortController` cancellation, and `executeBakeryDemoAnalysis()` (`8_000 ms` `DEMO_LIVE_TIMEOUT_MS` + recorded fallback from `src/demo/bakeryRecorded.ts`).
- `src/App.tsx`: Top-level coordinator mounting `SiteHeader`, `RequestInput` + `PreviewBox`, `StatusRegion`, `LoadingProgress`, `HowItWorks`, `<ErrorBoundary>` (with staged `handleResetResultsError`), `SummaryStrip`, `ResultsLayout`, `SpreadDrawer` + `SpreadPanel`, `SiteFooter` (displaying `__APP_BUILD_HASH__` and `__APP_BUILD_DATE__` from `vite.config.ts`), `MobileActionBar`, and `DemoTour`.
- `src/components/`:
  - Workspace & core views: `OriginalPane.tsx`, `marks.tsx`, `PointsPane.tsx`, `BriefEditor.tsx`, `QuestionsView.tsx`, `ReplyBox.tsx`, `ScopePackModal.tsx` (Round 3), `SpreadDrawer.tsx`, `SpreadPanel.tsx`, `ThemeToggle.tsx`, `Toast.tsx`, `icons.tsx`. (Legacy `ChecklistView.tsx` remains in `src/components/` but is unused by `App.tsx`.)
  - Layout & guided tour (`src/components/layout/`): `SiteHeader.tsx`, `SiteFooter.tsx`, `RequestInput.tsx`, `PreviewBox.tsx`, `HowItWorks.tsx`, `LoadingProgress.tsx`, `StatusRegion.tsx`, `SummaryStrip.tsx`, `ResultsLayout.tsx`, `MobileActionBar.tsx`, `ErrorBoundary.tsx`, `DemoTour.tsx`.
- `src/styles/`: Six stylesheets imported in `src/main.tsx` (`tokens.css`, `base.css`, `components.css`, `landing.css`, `workspace.css`, and the Round 3 `print.css` for the scope pack: A4, light colours, controls hidden) with `@fontsource-variable/geist`, `@fontsource-variable/geist-mono`, and light/dark tokens (`briefready:theme`).

### Evaluation Harness (`eval/`)

- `eval/eval.test.ts` (`npm run eval`):
  - `eval/requests.json`: `5` sample requests evaluated with `simulatedAi` fixtures.
  - `eval/tricky.json`: `25` adversarial/edge-case fixtures across `8` categories.
  - `eval/replies.json`: `38` deterministic reply-parser cases (`18` clean, `20` ambiguous).
  - `eval/stimuli.json`: `20` Study D requests evaluated in rules-only mode.
  - Live model & stability suite: runs `eval/requests.json` through `callOpenAIMultiPass()` (`LIVE_RUNS`, default `1`, max `5`) only when `LIVE=1` or `RUN_LIVE_EVAL=1` and `OPENAI_API_KEY` + `OPENAI_MODEL` are set. Writes `eval/results.md`, `eval/live-results.md`, and `eval/live-trace.md` only when `LIVE=1`, `RUN_LIVE_EVAL=1`, or `WRITE_EVAL_RESULTS=1`.
- `eval/r3-replies.test.ts` (Round 3): scores free-text and Hinglish replies from `eval/r3/replies-freetext.json` (40 AI-drafted replies, not human-reviewed) in offline code-only mode, and with `LIVE=1` plus OpenAI credentials through the model and `verifyReplyProposals()`; skips when the data file is absent. Results: `r3/EVAL-NOTES.md`.
- `qa/scopePack.test.ts` (Round 3): scope pack parity, person-word, opt-in estimate, code stability and print line budget checks on all 20 Study D requests.
- `eval/studyd.test.ts` (`npm run eval:study-d`):
  - Offline schema/metric tests plus the live 20-stimulus Study D benchmark (`STUDY_D_RUNS`, `OPENAI_PASSES`, `STUDY_D_CONCURRENCY = 2`) gated on `LIVE=1` or `RUN_LIVE_EVAL=1` and OpenAI credentials, writing `eval/study-d-results.md` and `eval/study-d-raw.json`.
