### 72-Hour Execution Plan (Feature Freeze: 19 Dec, 14:00 IST)

**Current time:** 15 Dec 01:25 IST · **Budget:** 25 units (**56 hours** of 1–3h tasks inside a 72h build window, leaving ~16h buffer before the **19 Dec 14:00 IST** freeze).

#### Key Findings from Checking the Three Plans Against Current Code
1. **`"branding"` vs `"design_branding"` (`T-01`, `T-02`):** projectKind.ts currently checks `WEBSITE_WORDS` before `KIND_WORDS`, misclassifying `R07` in stimuli.json as `"website"`, and uses `"branding"`. questions.test.ts asserts `"branding"` directly and must be updated alongside the rename.
2. **Hardcoded website assumptions in `pipeline.ts` & `useBriefState.ts` (`T-03`, `T-05`):**
   - recomputeFromPoints ignores any override and calls `projectKindOf(request)`.
   - orderQuestionsBySpread merges website `QUESTION_PRIORITY` and `rankQuestionsBySpread` (`pages`, `features`, `hosting_domain`) even for non-website kinds, and buildQuestions does not explicitly guard `item.notApplicable`.
   - useBriefState.ts calls `projectKindOf(requestText)` while App.tsx calls `projectKindOf(brief.analysedText ?? brief.requestText)`.
3. **Sync approval vs async AI reply parsing (`R-06`, `S-02`):** handleApplyReply is currently synchronous and runs on unmasked `rawReply`. Plan 5 makes it async (`/api/parse-reply` after `maskAllPersonalInfo`), while Plan 6 routes `APPROVE BR-xxxx` through it (even when `openQuestionCount === 0`, where ReplyBox.tsx and App.tsx currently disable input). `parseApprovalCommand` **must** run synchronously before any `/api/parse-reply` network call.
4. **Backend sharing (`R-02`, `R-03`):** analyse.ts keeps `getClientIp`, `hasAllowedContentType`, and `parseBody` private, and prompt.ts does not export `stripDelimiters`. ratelimit.ts uses `rl:${normalizedIp}:${windowIndex}` so calling `checkRateAsync(ip)` shares the 15 req / 10 min IP budget automatically.
5. **Template-aware Scope Pack assumptions (`S-01`):** For non-website templates, `hosting_domain` (and `maintenance` on `design_branding`) have `notApplicable: true` in checklist.ts, and `spread.minMoney` will be `undefined` (`T-04`). `buildScopePack` must omit hosting assumptions when `hosting_domain` is `notApplicable` and omit `feeText` when money fields are absent.

---

### Ordered Task Sequence

> **Parallelism note:** Units `R-01`, `R-02`, and `R-03` have no dependency on Phase 1 (`T-*`) and can be run by a second agent alongside `T-01`–`T-04`.

---

#### Phase 1: Project-Type Templates (`4-plan-templates.md`) — 14h total

##### `T-01` · 2h · Classifier & `design_branding` Normalizer
- **Depends on:** None
- **Files touched:**
  - src/core/projectKind.ts
  - `src/core/projectKind.test.ts` (new)
  - src/core/questions.test.ts (update `"branding"` literals to `"design_branding"`)
- **Acceptance test:** `npx vitest run src/core/projectKind.test.ts` asserts `>= 18/20` exact matches against eval/stimuli.json (mapping `"design"` -> `"design_branding"`), specifically passing `R07` (`web_app`), `R11`/`R19` (`website`), `R12`–`R14` (`mobile_app`), `R15`/`R16`/`R20` (`design_branding`), plus `normalizeProjectKind("branding") === "design_branding"`.
- **Brief:** In `src/core/projectKind.ts`, change `ProjectKind` from `"branding"` to `"design_branding"`. Export `PROJECT_KIND_LABELS` and `normalizeProjectKind(raw: unknown): ProjectKind | null` mapping `"branding"` and `"design"` to `"design_branding"`. Update `KIND_WORDS` so `design_branding` matches UI/UX, wireframes, app screenshots, and logos, and update `projectKindOf(text)` so strong `web_app` backend/architecture signals (APIs, auth, database, SaaS, CRM, admin panel) override generic `"website"` (`R07`) while e-commerce storefront signals (`e-commerce`, `online store`, `checkout`, `cart`, `razorpay`, `sarees`) keep `website` (`R11`, `R19`). Keep existing call sites passing `"branding"` in `src/core/questions.test.ts` updated to `"design_branding"`.

##### `T-02` · 2.5h · Central `projectTemplates.ts` Registry + Checklist/Questions/Brief Wiring
- **Depends on:** `T-01`
- **Files touched:**
  - `src/core/projectTemplates.ts` (new)
  - src/core/checklist.ts
  - src/core/questions.ts
  - src/core/brief.ts
- **Acceptance test:** `npx vitest run src/core/checklist.test.ts src/core/questions.test.ts src/core/brief.test.ts` passes; each of the 4 kinds yields distinct template checklist titles and priority order, and `buildQuestions` produces 0 `pages`, `hosting_domain`, or website `features` (ordering/payment) questions for `web_app`, `mobile_app`, and `design_branding`.
- **Brief:** Create `src/core/projectTemplates.ts` exporting `PROJECT_TEMPLATES: Record<ProjectKind, ProjectTemplate>` and `getProjectTemplate(kind)`. Define per-type `checklistDecisions`, `questionPriority`, `questions` (question text, options, `briefLabel`, `briefValues`), and `estimateModel` metadata (`hasRates: kind === "website"`). Refactor `buildChecklist` in `src/core/checklist.ts` to source rows from `getProjectTemplate(kind)` (keeping `CHECKLIST_DECISIONS` exported for website compatibility) and mark out-of-template decisions `notApplicable: true`. Refactor `src/core/questions.ts` (`buildQuestions`, `replyAnswerWording`) to read from `projectTemplates.ts` and skip any item with `notApplicable === true`. Update `buildBrief` in `src/core/brief.ts` to take optional `kind: ProjectKind = "website"` (or use `ChecklistItem.title` / template titles) while preserving `decision:pointId` and `checklist:decision` line keys.

##### `T-03` · 2h · Thread `kindOverride` Through `pipeline.ts`
- **Depends on:** `T-02`
- **Files touched:**
  - src/pipeline.ts
  - src/pipeline.test.ts
- **Acceptance test:** `npx vitest run src/pipeline.test.ts` confirms `runPipeline`, `recomputeFromPoints`, `applyClientReply`, `displayQuestionList`, and `orderQuestionsBySpread` respect `kindOverride` and emit 0 website-only questions for non-website kinds even when `aiAvailable` and a `RatePreset` are active.
- **Brief:** In `src/pipeline.ts`, add optional `kindOverride?: ProjectKind` to `runPipeline`, `recomputeFromPoints`, `applyClientReply` (defaulting to `projectKindOf(request)` when omitted), and pass resolved `kind` into `buildChecklist`, `buildBrief`, `buildQuestions`, and `getDecisionLabel`. Fix `orderQuestionsBySpread`: use `getProjectTemplate(kind).questionPriority` instead of website-only `QUESTION_PRIORITY`, and only apply `rankQuestionsBySpread` when `getProjectTemplate(kind).estimateModel.hasRates` is true so non-website kinds never receive `pages`/`features`/`hosting_domain` questions. Also update `mergeReplyAnswers` / `answerToPoint` signature readiness if needed.

##### `T-04` · 2.5h · Type-Aware Spread Model (No ₹ Without Rates)
- **Depends on:** `T-02`
- **Files touched:**
  - src/core/spread.ts
  - src/pipeline.ts (`deriveSpreadInput`)
  - src/core/spread.test.ts
  - qa/spread.test.ts
- **Acceptance test:** `npx vitest run src/core/spread.test.ts qa/spread.test.ts` passes all existing website monotonic invariants and asserts that for `web_app`, `mobile_app`, and `design_branding` (`hasRates === false`), `estimateSpread` returns `minMoney === undefined`, `maxMoney === undefined`, populated `items?: Array<{ label, minDays, maxDays }>`, and `budgetFlag(...) === null`.
- **Brief:** Extend `Spread` in `src/core/spread.ts` with optional `items?: Array<{ label: string; minDays: number; maxDays: number }>`. Parameterize `estimateSpread` (or add `estimateSpreadForKind(kind, checklist, request, preset)`) using `EstimateItemSpec` definitions in `projectTemplates.ts`: `website` preserves existing `pages`/`orders`/`contentBy`/`hosting` math + `dayRate` rupees + item breakdown; `web_app`, `mobile_app`, and `design_branding` compute days-only min/max + per-type `items` from their own checklist decisions (`scope`, `platform`, `revisions`, etc.) and return `minMoney`/`maxMoney` as `undefined` when `!template.estimateModel.hasRates`. Keep `estimateSpread(input, preset)` signature backwards-compatible for existing tests.

##### `T-05` · 2h · Persistence, Chat History & `useBriefState` Override
- **Depends on:** `T-03`, `T-04`
- **Files touched:**
  - src/state/persistence.ts
  - src/state/chatHistory.ts
  - src/hooks/useBriefState.ts
  - src/state/persistence.test.ts
  - src/state/chatHistory.test.ts
- **Acceptance test:** `npx vitest run src/state/persistence.test.ts src/state/chatHistory.test.ts` passes loading legacy drafts lacking `projectKind` and drafts with `"branding"` (normalized to `"design_branding"`), keeping old `frozenQuestions` intact when `hasReplyV2` is true.
- **Brief:** Add `projectKind?: ProjectKind | null` to `PersistedState` (`null`/absent = auto-detect). Update `loadPersistedState` in `persistence.ts` to normalize `"branding"`/`"design"` via `normalizeProjectKind` without dropping existing fields. In `useBriefState.ts`, store `projectKindOverride`, expose `detectedProjectKind` (from `analysedText ?? requestText`), `effectiveProjectKind`, and `setProjectKindOverride(next: ProjectKind | null)`. Recompute `basePipeline`/`v1State`/`computedState`/`spreadState`/`liveQuestions` purely via `useMemo` with zero network calls; clear/re-seed `frozenQuestions` on chip switch only when `!hasReplyV2` (and reset `projectKindOverride` in `applyAnalysisResult`, `resetBriefState`, `loadDemoRequest`, `clearAnalysisForDemo`, `clearResultsKeepRequest`).

##### `T-06` · 2h · Project-Type Chip Selector & Rate-Free `SpreadPanel` UI
- **Depends on:** `T-05`
- **Files touched:**
  - src/components/layout/SummaryStrip.tsx
  - src/components/SpreadPanel.tsx
  - src/App.tsx
  - src/styles/workspace.css
- **Acceptance test:** Component render test verifies `SummaryStrip` renders accessible project-type chips (`aria-pressed`, auto-detected indicator, reset-to-detected) and `SpreadPanel` renders per-type breakdown items in days with zero `₹` strings, zero `dayRate` input, and zero website rate fields when `hasRates === false`.
- **Brief:** Add a project-type chip selector in `SummaryStrip.tsx` showing the 4 `PROJECT_KIND_LABELS`, marking `detectedProjectKind` and allowing override or reset to detected (show a small inline warning/confirm if questions were already frozen/replied). In `SpreadPanel.tsx`, read `getProjectTemplate(projectKind).estimateModel.hasRates`: render `spread.items` breakdown; when `hasRates` is false, hide website presets/rate inputs, `dayRate`, `Fee (your estimate)` `₹` block, and `budgetFlag` warnings, showing days-only effort + a neutral note that rate tables are website-only. Wire `effectiveProjectKind` and `setProjectKindOverride` in `App.tsx`.

##### `T-07` · 1h · Template Component & Chip-Recompute Tests
- **Depends on:** `T-06`
- **Files touched:**
  - src/pipeline.test.ts
- **Acceptance test:** `npx vitest run` passes all unit tests; zero `fetch` calls occur when switching `projectKindOverride`, and `reconcileBriefEdits` cleanly handles removed lines if a brief line disappears on chip switch.
- **Brief:** Add integration tests verifying `R07` switching between `website` and `web_app` updates checklist items (out-of-template `pages` points hidden via `notApplicable`), questions, brief, and days-only spread with zero network calls, and `SummaryStrip` / `SpreadPanel` static markup contains no `₹` for non-website kinds.

---

#### Phase 2: Verified Free-Text & Hinglish Client Replies (`5-plan-replies.md`) — 19h total

##### `R-01` · 2.5h · Held-Out 40-Reply Dataset (`eval/replies-freetext.json`)
- **Depends on:** None (can run in parallel with `T-01`–`T-04`)
- **Files touched:**
  - `eval/replies-freetext.json` (new)
- **Acceptance test:** Valid JSON array of 40 cases covering mixed prose, Hinglish, typos, multi-answer clauses, hedges (`shayad`, `dekhte hain`, `baad mein`, `pata nahi`, `kal`), negations (`nahi`, `nahin`, `mat`, `bina`, `nahi chahiye`), unmatched add-ons, and PII (phones/emails/UPI/names/addresses), each with expected `(questionNumber, option)` pairs and expected `New from client` segments. Dataset hash is recorded before `R-03`/`R-04` tuning.
- **Brief:** Author `eval/replies-freetext.json` with 40 realistic Indian freelancer-client WhatsApp replies anchored to representative `Question[]` snapshots (covering both `website` and non-website templates). Include cases that test: (a) negation traps (`"online payment nahi chahiye"`), (b) Hinglish hedges (`"shayad 3-5 pages, baad mein dekhte hain"`, `"kal tak"` vs standalone `"kal"`), (c) wrong-option traps (`"payment delivery pe hi"` -> `100% on delivery`, not `50% advance`), (d) multi-sentence replies with extra client requests (`"also need GST invoice"`), and (e) embedded PII alongside numbers (`"call 9876543210, budget 15000"`).

##### `R-02` · 2h · Backend HTTP/Schema/Prompt Scaffolding for `/api/parse-reply`
- **Depends on:** None (can run in parallel with Phase 1)
- **Files touched:**
  - `api/_lib/http.ts` (new, extracted from `analyse.ts` or shared helpers)
  - api/analyse.ts
  - api/_lib/prompt.ts (export `stripDelimiters`)
  - `api/_lib/replySchema.ts` (new)
  - `api/_lib/replyPrompt.ts` (new)
- **Acceptance test:** Schema unit check confirms `strict: true`, `additionalProperties: false`, required proposal fields `{ questionNumber, option, value, quote }`, and `stripDelimiters` strips nested delimiter injections from masked reply text.
- **Brief:** Export `stripDelimiters` in `api/_lib/prompt.ts`. Extract `getClientIp`, `hasAllowedContentType`, `parseBody`, and `isPlainObject` from `api/analyse.ts` into `api/_lib/http.ts` (no behavior change to `/api/analyse`). Create `api/_lib/replySchema.ts` defining the strict JSON schema `{ proposals: Array<{ questionNumber: number, option: string, value: string, quote: string }> }`. Create `api/_lib/replyPrompt.ts` building delimiter-isolated system/user messages containing the numbered `activeQuestions` (with option letters/labels) and masked reply, with explicit Hinglish disambiguation instructions (e.g., `"payment delivery pe hi"` -> `"100% on delivery"`, never `"50% advance"`; never guess hedged/negated clauses; `quote` must be an exact substring of the masked reply; `option` is `""` for open-ended `deadline`).

##### `R-03` · 2.5h · `/api/parse-reply` Endpoint, Rate Limiting & Vercel Config
- **Depends on:** `R-02`
- **Files touched:**
  - `api/parse-reply.ts` (new)
  - api/_lib/ratelimit.ts (verify shared bucket/prefix if needed)
  - vercel.json
  - `api/parse-reply.test.ts` (new)
- **Acceptance test:** `npx vitest run api/parse-reply.test.ts` passes `405` (non-POST), `415` (bad Content-Type), `413` (`> MAX_RAW_BODY_CHARS`), `400` (empty/oversized reply or invalid questions array), `429` + `Retry-After` from `checkRateAsync`, `15–20s` timeout fallback, and sanitized error responses (`ok: false`).
- **Brief:** Implement `api/parse-reply.ts` mirroring `api/analyse.ts` security guards (`Cache-Control: no-store`, `POST`, `checkRateAsync(ip)` before body parsing, content-type, raw body limit, validated `{ reply, questions }` bounds). Call OpenAI Chat Completions single-pass with `replySchema` and an `18s` `AbortController` timeout using `OPENAI_API_KEY` / `OPENAI_MODEL`, returning `{ ok: true, proposals }` or sanitized `{ ok: false, error }`. Update `vercel.json` to add `api/parse-reply.ts` with `maxDuration: 30` and `Cache-Control: no-store` header on `/api/parse-reply`.

##### `R-04` · 3h · Deterministic `replyVerifier.ts` & Hinglish Cue Expansion
- **Depends on:** `R-01`
- **Files touched:**
  - `src/core/replyVerifier.ts` (new)
  - src/core/rules.ts
  - src/core/normalise.ts (reuse `findInOriginal`; add helper only if needed)
  - `src/core/replyVerifier.test.ts` (new)
- **Acceptance test:** `npx vitest run src/core/replyVerifier.test.ts` passes: ungrounded quotes rejected (`0` ungrounded applies), placeholder-only quotes (`[name]`, `[phone]`) rejected, Hinglish negations & hedges (including `sochna padega`, `pakka nahi`, standalone `kal`) routed to `unresolved`, conflicting options for same `questionNumber` routed to `unresolved`, and `0` non-filler sentences dropped from **New from client**.
- **Brief:** Create `src/core/replyVerifier.ts`. Expand `HEDGE_CUES` / `HINDI_NEGATION_CUES` in `src/core/rules.ts` as needed (keeping existing `eval/tricky.json` tests green; add reply-specific standalone `"kal"` check in `replyVerifier.ts` so `findDates` behavior is untouched). Implement `verifyReplyProposals(maskedReply, activeQuestions, deterministicResult, proposals)`:
  1. Validate `questionNumber` is in `1..activeQuestions.length` and unanswered; MC `option` matches an existing option letter; `deadline` passes concrete date/duration check (`chrono-node` + `findDates` + Hinglish durations).
  2. Ground `proposal.quote` via `findInOriginal(maskedReply, proposal.quote)` and reject placeholder-only quotes (`/^\[[a-z]+\]$/i`).
  3. Inspect the grounded span + enclosing clause (`splitClauses`) for `hasNegationBefore`, `hasTrailingNegation`, `hasHindiNegation` -> `unresolved` (`"negated answer"`), and `hasHedge` / `?` / standalone `"kal"` -> `unresolved` (`"hedged answer"`).
  4. Reject conflicts across deterministic answers and AI proposals on the same `questionNumber`.
  5. Track character offsets of deterministic matches + accepted AI quote spans over `maskedReply` and emit every remaining non-filler sentence/newline segment as **New from client** (`unused`).

##### `R-05` · 2h · Export `isConcreteFreeTextAnswer`, Preserve Quotes in `replyparser.ts` & `pipeline.ts`
- **Depends on:** `R-04`
- **Files touched:**
  - src/core/replyparser.ts
  - src/pipeline.ts
- **Acceptance test:** `npx vitest run src/core/replyparser.test.ts src/pipeline.test.ts` passes; `answerToPoint` and `mergeReplyAnswers` preserve grounded free-text reply quotes in `VerifiedPoint.quotes` and `reason` while keeping coded `1b` behavior identical.
- **Brief:** Export `isConcreteFreeTextAnswer` and `findUnusedParts` (or span-coverage helpers) from `src/core/replyparser.ts` so `replyVerifier.ts` reuses them without duplicating regexes. Add optional `quote?: string` on `ParsedAnswer` and update `answerToPoint(a, replyText)` to populate `quotes: [a.quote ?? a.token]` (recording both quote and option in `reason` when `a.quote` is present). Add `mergeVerifiedReplyProposals` or helper in `src/pipeline.ts` to combine `parseReply` fast-path + verified AI proposals cleanly.

##### `R-06` · 3h · Async PII-Masked Flow in `useBriefState.ts` & `ReplyBox.tsx` UI
- **Depends on:** `R-03`, `R-05`, `T-06`
- **Files touched:**
  - src/hooks/useBriefState.ts
  - src/components/ReplyBox.tsx
  - src/App.tsx
- **Acceptance test:** Component/hook tests verify: (a) coded replies (`"1b 2a"`) skip `/api/parse-reply` (`0` fetches); (b) free-text replies run `maskAllPersonalInfo()` before `fetch("/api/parse-reply")`; (c) `500`/`429`/timeout/abort falls back immediately to deterministic `parseReply()` with fallback notice; (d) `ReplyBox` shows loading state, fallback banner, and **New from client** heading with template-filtered `File under` options.
- **Brief:** In `useBriefState.ts`, make `handleApplyReply` async: run `maskAllPersonalInfo(rawReply)` first, then synchronous `parseReply(maskedReply, activeQuestions)`. Only call `/api/parse-reply` if `parseReply` found `0` answers or left non-filler `unused` clauses while `openQuestionCount > 0`. Manage `isParsingReply`, `replyCooldownUntil` (from `429` `Retry-After`), and an `AbortController` + request-ID ref (abort on unmount, reset, new analysis, or newer reply). On failure/timeout/429, fall back to deterministic `ParseResult` and set a fallback notice in `ReplyFeedback`. In `ReplyBox.tsx`, add loading/disabled state during parse, fallback banner, and rename `"From the client, not matched to a question"` to `"New from client"`.

##### `R-07` · 2h · Offline 40-Reply Verifier Suite in `eval/eval.test.ts`
- **Depends on:** `R-01`, `R-05`
- **Files touched:**
  - eval/eval.test.ts
- **Acceptance test:** `npm run eval` runs the 40-reply offline suite (with simulated/adversarial proposals including ungrounded, negated, hedged, and conflicting proposals) and passes `0` ungrounded applies and `0` dropped non-filler sentences across all 40 cases.
- **Brief:** Extend `eval/eval.test.ts` to load `eval/replies-freetext.json`, verify PII masking preserves numeric budgets/pages/dates on all 40 inputs, run `parseReply` + `verifyReplyProposals` against gold and adversarial proposal fixtures, and assert `0` ungrounded applies, `0` dropped sentences, and rejection of all negated/hedged/conflicting traps.

##### `R-08` · 2h · `LIVE=1` 40-Reply Eval Run & Prompt/Cue Calibration
- **Depends on:** `R-03`, `R-07`
- **Files touched:**
  - `api/_lib/replyPrompt.ts` (prompt refinements only; dataset frozen)
  - src/core/rules.ts (cue refinements if gaps found)
  - eval/eval.test.ts
- **Acceptance test:** `LIVE=1 npm run eval` hits `/api/parse-reply` (or OpenAI helper) on all 40 frozen replies and reports exact counts: `>= 80%` (`>= 32/40` or equivalent pair ratio) answerable `(questionNumber, option)` pairs applied, `<= 1` wrong option applied, `0` ungrounded applies, `0` dropped sentences.
- **Brief:** Add the `LIVE=1` 40-reply evaluation block in `eval/eval.test.ts` printing exact `correct / answerable`, `wrongApplied`, `ungrounded`, and `droppedSentences` counts. Run against the frozen `eval/replies-freetext.json` and tune `replyPrompt.ts` / `HEDGE_CUES` only until all 4 thresholds pass.

---

#### Phase 3: Client-Ready Scope & Quote Pack (`6-plan-scope-pack.md`) — 16h total

##### `S-01` · 3h · `scopePack.ts` Core Builder, `BR-XXXX` Hash, Approval Parser & Leak Checker
- **Depends on:** `T-04`
- **Files touched:**
  - `src/core/scopePack.ts` (new)
  - `src/core/scopePack.test.ts` (new)
- **Acceptance test:** `npx vitest run src/core/scopePack.test.ts` passes: 100% parity with `displayedBrief`; opt-in `false` omits all spread figures; opt-in `true` emits neutral `Estimated effort` + optional `Estimated fee` (omitted when `minMoney === undefined`); `BR-XXXX` deterministic FNV-1a code changes on edit/reply/opt-in toggle; `parseApprovalCommand` matches `APPROVE BR-XXXX` and rejects wrong/stale codes; `findPerspectiveLeaks` returns `0` hits across generated pack + WhatsApp text (with quoted client spans stripped).
- **Brief:** Create `src/core/scopePack.ts` exporting `ScopePack`, `PackApproval`, `ApprovalParseResult`, `buildScopePack`, `formatWhatsAppApprovalMessage`, `parseApprovalCommand`, and `findPerspectiveLeaks`. Map `Scope`, `Out of scope`, `Assumptions` (filtering hosting assumption when `hosting_domain` is `notApplicable`), `Revisions`, and `Payment milestones` strictly from `displayedBrief` and `displayedResult.checklist`, excluding `"Your terms"`, `"your estimate"`, preset names, and `budgetFlag`. Compute 32-bit FNV-1a over canonicalized pack JSON formatted as `BR-` + 4 uppercase hex digits. Implement `findPerspectiveLeaks` with the full English + Hinglish word list after stripping `"..."` client quotes.

##### `S-02` · 2.5h · Approval State, Persistence & Sync `APPROVE BR-xxxx` Hook Wiring
- **Depends on:** `S-01`, `R-06`
- **Files touched:**
  - src/state/persistence.ts
  - src/state/chatHistory.ts
  - src/hooks/useBriefState.ts
- **Acceptance test:** `npx vitest run src/state/persistence.test.ts src/state/chatHistory.test.ts` confirms `includeEstimateInPack` (default `false`) and validated `packApproval` round-trip in `briefready:state:v1` and `briefready:chats:v1`, clear on all reset/new-analysis paths, and `handleApplyReply("APPROVE BR-XXXX")` approves synchronously without calling `/api/parse-reply`.
- **Brief:** Add `includeEstimateInPack?: boolean` and `packApproval?: PackApproval | null` to `PersistedState` in `persistence.ts` with strict runtime validation (`BR-[0-9A-F]{4}` + finite timestamp). In `useBriefState.ts`, compute `scopePack` via `useMemo` from `displayedBrief`, `displayedResult.checklist`, `effectiveBriefVersion`, `includeEstimateInPack`, `spread`, and `packApproval` (marking `approvalStatus: "stale"` if `packApproval.code !== currentCode`). In `handleApplyReply`, run `parseApprovalCommand(rawReply, currentCode)` **synchronously first** before `parseReply` / `/api/parse-reply`: record `packApproval` on exact match, set rejection feedback (`wrong_code`/`stale_code`) without altering prior approval on mismatch, and expose `handleApprovePackToken`. Clear `packApproval` and `includeEstimateInPack` in all 6 reset/clear/new-analysis helpers (`applyAnalysisResult`, `resetBriefState`, `loadDemoRequest`, `clearAnalysisForDemo`, `clearOverridesAndReplies`, `clearResultsKeepRequest`).

##### `S-03` · 3h · `ScopePackModal.tsx` & Dedicated `print.css` (1–2 Page A4)
- **Depends on:** `S-01`
- **Files touched:**
  - `src/components/ScopePackModal.tsx` (new)
  - `src/styles/print.css` (new)
  - src/main.tsx
  - src/styles/workspace.css
- **Acceptance test:** Modal renders cleanly in static markup with focus-trap/Escape behavior (matching SpreadDrawer.tsx), opt-in estimate toggle (off by default), WhatsApp copy button, approval badge, and `Print / Save PDF` (`window.print()`); `print.css` hides `.site-header`, `.request-card`, `.summary-strip`, `.results-layout`, `.mobile-action-bar`, `.drawer-backdrop`, `.toast-viewport`, `.site-footer` and forces light A4 tokens.
- **Brief:** Build `ScopePackModal.tsx` using the focus-management/Escape pattern from `SpreadDrawer.tsx`, rendering a 390px-safe sheet (`max-width: 100vw`, `min-height: 44px` buttons, `overflow-wrap: anywhere`), opt-in estimate toggle, WhatsApp approval message copy + manual fallback, local approval log badge, and `Print / Save PDF` button. Render `.scope-pack-print-root` from the exact same `ScopePack` object. Create `src/styles/print.css` (imported last in `src/main.tsx`) with `@page { size: A4; margin: 12mm; }`, explicit `#ffffff`/`#111111` light overrides regardless of `[data-theme="dark"]`, `10.5pt` Geist Sans, and `break-inside: avoid` on `.scope-pack-section`.

##### `S-04` · 2.5h · Wire `SummaryStrip`, `BriefEditor`, Unlocked `ReplyBox` & `App.tsx`
- **Depends on:** `S-02`, `S-03`
- **Files touched:**
  - src/components/layout/SummaryStrip.tsx
  - src/components/BriefEditor.tsx
  - src/components/ReplyBox.tsx
  - src/components/layout/mobileActionLabel.ts
  - src/App.tsx
- **Acceptance test:** Component test verifies: `SummaryStrip` and `BriefEditor` show **Scope pack** button and status pill (`Approved BR-xxxx` / `Pending approval` / `Approval stale`); `ReplyBox` textarea and `Apply reply` stay enabled when `openQuestionCount === 0` if a brief exists (`hasBrief`), accepting `APPROVE BR-xxxx` with success/warning feedback while keeping `Try a sample reply` disabled when no MC options exist.
- **Brief:** Add `onOpenScopePack` and `packApprovalStatus` props to `SummaryStrip.tsx` and `BriefEditor.tsx`, keeping action rows wrapping cleanly at 390px. In `ReplyBox.tsx`, add `hasBrief?: boolean` and `approvalFeedback?: ApprovalParseResult | null`: unlock `#reply-textarea` and `Apply reply` whenever `hasBrief || !noOpenQuestions`, update hint text when `noOpenQuestions && hasBrief` (`"All questions answered — you can still paste APPROVE BR-XXXX or extra notes."`), and render approval/rejection callouts. Update `App.tsx` (`MobileActionBar` disabled state + `ScopePackModal` + toast on approval) and `getMobileActionLabel` if needed.

##### `S-05` · 2.5h · Study D Parity & Zero-Leak Suite (`qa/scopePack.test.ts`)
- **Depends on:** `S-01`, `S-04`
- **Files touched:**
  - `qa/scopePack.test.ts` (new)
  - qa/spread.test.ts (verify compatibility / add opt-in isolation assertion if needed)
- **Acceptance test:** `npx vitest run qa/scopePack.test.ts` passes 20/20 entries from eval/stimuli.json for exact screen-to-pack parity, `0` perspective leaks (`findPerspectiveLeaks`), opt-in `false` leak-free isolation, and `ReplyBox` `APPROVE BR-xxxx` acceptance at `openQuestionCount === 0`.
- **Brief:** Write `qa/scopePack.test.ts` running `runPipeline(..., { ok: false })` and simulated AI points across all 20 stimuli in `eval/stimuli.json`, building `ScopePack` + WhatsApp message for each, and asserting 20/20 section parity with `buildBrief`, 0 occurrences of internal `"Your terms"`/`"your estimate"`/preset names, 0 `findPerspectiveLeaks` hits, and full `ReplyBox` markup/handler tests at 0 open questions.

##### `S-06` · 2.5h · Playwright 390px Mobile & `@media print` Verification
- **Depends on:** `S-03`, `S-04`
- **Files touched:**
  - `qa/accessibility/` or `qa/scopePack.playwright.mjs` (or extend existing QA scripts)
  - src/styles/print.css / src/styles/workspace.css (fixes from check)
- **Acceptance test:** Playwright check at `390x844` passes `document.documentElement.scrollWidth <= window.innerWidth` across `SummaryStrip` (with project-type chips + Scope pack button), `ScopePackModal`, and `ReplyBox`; `page.emulateMedia({ media: "print" })` shows only `.scope-pack-print-root` in light colors and fits within 1–2 A4 pages (`<= 2` page heights).
- **Brief:** Add a Playwright verification script (reusing existing `playwright` devDependency in `package.json`) that opens a results view at `390px` width, toggles project-type chips, opens `ScopePackModal` in both light and dark themes, checks zero horizontal overflow, and switches to `emulateMedia({ media: "print" })` to verify chrome hiding, light print colors, and 1–2 page height budget. Fix any CSS overflow or print page-break issues found.

---

#### Phase 4: Cross-Plan Integration & Freeze Gate — 7h total

##### `Q-01` · 3h · Cross-Feature E2E Flow & Edge-Case Hardening
- **Depends on:** `T-07`, `R-08`, `S-06`
- **Files touched:**
  - src/pipeline.test.ts / src/hooks/useBriefState.ts
- **Acceptance test:** Automated test exercises full flow: `R07` auto/chip switch to `web_app` -> Hinglish free-text reply -> `New from client` filed under `scope` -> `ScopePack` generated (days-only opt-in estimate, no `₹`) -> `APPROVE BR-XXXX` accepted -> brief line edit marks approval `"stale"`.
- **Brief:** Write an end-to-end state/pipeline integration test covering all three features together and fix any edge cases discovered at boundaries (e.g., `staleBriefEdits` vs `packApproval`, switching project-type chip after a reply or after approval invalidating `packApproval` via new `BR-XXXX`).

##### `Q-02` · 2h · Accessibility, Keyboard & Lint/Typecheck Gate
- **Depends on:** `Q-01`
- **Files touched:** Any UI components flagged by `npm run lint`, `npm run build`, `npm run qa:accessibility`, `npm run qa:keyboard`.
- **Acceptance test:** `npm run lint`, `npm run build` (`tsc -b && vite build`), `npm run qa:accessibility`, and `npm run qa:keyboard` all exit 0 with zero axe violations on `SummaryStrip` chips, `ScopePackModal`, and `ReplyBox` `New from client` controls.
- **Brief:** Run typecheck, build, oxlint, and existing `qa/accessibility` Playwright scan + keyboard navigation scripts; fix any missing `aria-label`, focus-order, or contrast issues on new chips, modal, and reply controls.

##### `Q-03` · 2h · Final Pre-Freeze Regression & Live Eval Sign-Off (Before 19 Dec 14:00 IST)
- **Depends on:** `Q-02`
- **Files touched:** None (or targeted bugfixes only)
- **Acceptance test:** `npm test`, `npm run eval`, `npm run eval:study-d`, `LIVE=1 npm run eval`, and `npx vitest run qa/scopePack.test.ts` all pass cleanly on the freeze candidate commit before **19 Dec 14:00 IST**.
- **Brief:** Run the complete offline + live test suites against the final freeze candidate, verify `eval/replies-freetext.json` SHA-256 matches the pre-tuning commit, and confirm zero skipped or relaxed assertions.

---

### Risk List

| Severity | Risk | Why It Matters in Current Code | Mitigation |
| :--- | :--- | :--- | :--- |
| **High** | **Cross-plan collision in `handleApplyReply`** | useBriefState.ts becomes async for `/api/parse-reply` (Plan 5) while also handling `APPROVE BR-xxxx` (Plan 6) and unlocking `ReplyBox` at 0 open questions. | Run `parseApprovalCommand` synchronously before `parseReply` and `/api/parse-reply`; never send approval tokens over the network; guard async completion with `AbortController` + sequence counter. |
| **High** | **Live 40-reply eval `< 80%` or `> 1` wrong option** | Hinglish phrases (`"payment delivery pe hi"`, `"kal"`, `"baad mein"`) can map to wrong MC options or leak through if `HEDGE_CUES` / `replyPrompt.ts` miss phrasing. | Freeze `eval/replies-freetext.json` (`R-01`) first; test edge cases offline in `replyVerifier.test.ts` (`R-04`); reserve `R-08` (2h) + buffer specifically for `replyPrompt.ts` / `rules.ts` calibration. |
| **High** | **PII masking corrupting numbers in short replies** | `maskAllPersonalInfo` (mask.ts + maskNames.ts) runs before `/api/parse-reply`; aggressive name/phone regexes on short Hinglish replies could redact `"15000"`, `"5 pages"`, or Hinglish words. | Assert all 40 replies in `R-07` retain budget/page/date tokens after `maskAllPersonalInfo()`. |
| **Medium** | **Chip switch breaking `frozenQuestions` / `briefEdits` / `packApproval`** | Switching `projectKindOverride` after questions are copied would renumber client-facing Q1–Q6; removed checklist rows trigger `reconcileBriefEdits` and change `BR-XXXX`. | Only re-seed `frozenQuestions` when `!hasReplyV2`; keep `reconcileBriefEdits` Undo intact; `BR-XXXX` hash includes pack sections so any earlier `packApproval` safely flips to `"stale"`. |
| **Medium** | **Non-website `orderQuestionsBySpread` / `SpreadPanel` leakage** | orderQuestionsBySpread currently pulls website `QUESTION_PRIORITY` + `rankQuestionsBySpread`, and SpreadPanel.tsx renders ₹ fee and website rate inputs for all kinds. | Gate `rankQuestionsBySpread` and `SpreadPanel` fee/rate UI strictly on `getProjectTemplate(kind).estimateModel.hasRates`. |
| **Medium** | **`SummaryStrip` 390px crowding & >2-page print overflow** | `SummaryStrip` will hold status pill, 5 badges, project-type chips, `Your estimate`, `Scope pack`, and `Copy brief`. Long user edits can push A4 print to 3 pages. | Wrap chip/action rows cleanly in `workspace.css` (`S-06`), force light tokens in `print.css`, and test both `390px` and `emulateMedia({ media: "print" })` in Playwright. |
| **Low** | **Rate-limit exhaustion on shared `/api/analyse` + `/api/parse-reply` bucket** | ratelimit.ts caps at `15 req / 10 min` per IP. | Deterministic `parseReply()` fast path skips `/api/parse-reply` for coded/positional replies, and `useBriefState` surfaces `Retry-After` cooldown with instant deterministic fallback. |

---

### Cut Line (If Time Runs Short Before 19 Dec 14:00 IST)

Execute **Must-Have Core** first; if schedule slips, drop from the bottom up in this exact order:

1. **Cut 1 (First to drop — saves ~2.5h):** Per-type multi-driver `items` breakdown in `T-04`/`T-06` for non-website `SpreadPanel` — keep `hasRates === false` hiding all `₹` / `dayRate` / website rate inputs and show simple total days range (or `"Estimate rates available for websites"`), skipping per-driver itemization.
2. **Cut 2 (Saves ~2.5h):** Non-critical Scope Pack convenience UI in `S-04` — keep **Scope pack** in `SummaryStrip` + `ScopePackModal` + `print.css` + WhatsApp copy + `APPROVE BR-xxxx` in `ReplyBox`, and drop duplicate status pill/button in `BriefEditor` and `MobileActionBar` custom label tweaks.
3. **Cut 3 (Saves ~3–4h):** Open-ended free-text `deadline` extraction inside AI `/api/parse-reply` (`R-03`/`R-04`) — keep deterministic `parseReply()` handling `Q6 15 Jan` and let `/api/parse-reply` target only multiple-choice questions while routing unparsed deadline prose to **New from client** (`0` dropped sentences).
4. **Cut 4 (Emergency freeze fallback — saves ~5h if <12h left before freeze):** Hold `R-03`/`R-06` live `/api/parse-reply` fetch behind a flag or ship deterministic fast-path + **New from client** UI + full Templates (`T-01`–`T-07`) + full Scope Pack (`S-01`–`S-05`).
   - **Never cut (Minimum Shippable Freeze Bar):** `T-01`–`T-06` (zero website questions + zero `₹` on non-website types + chip override), deterministic `parseReply()` + `New from client` (`0` dropped sentences), `S-01`–`S-04` (Scope Pack parity, `0` perspective leaks, opt-in estimate `false` default, `APPROVE BR-XXXX`, A4 print CSS), and `Q-02`/`Q-03` build/lint/test gate.
