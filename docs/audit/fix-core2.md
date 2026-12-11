# BriefReady Audit Fix Report — `core2` Lane

**Lane:** `core2`  
**Scope:** `src/core/spread.ts`, `src/core/spread.regression.test.ts`, `api/_lib/openai.ts`, `api/_lib/schema.ts`, `api/_lib/openai.regression.test.ts`, `src/core/rules.ts`, `src/core/rules.regression.test.ts`, `docs/audit/fix-core2.md`.  
**Checks run after final edit:**
- `npm test`: **44 test files passed, 523 tests passed** (515 existing + 8 new regression tests across 3 new regression test files).
- `npx tsc -b`: **exited 0**.
- Note: `npm run lint`, `npm run build`, `npx vitest run api`, and `npx vitest run eval` were not invoked directly because top-level `RULES` restricted shell commands to `npm test` or `npx tsc -b` (`npm test` executes `vitest run` across all suites including `api/` and `eval/`).

---

## Findings Status

### 1. `docs/audit/verifier.md #9` [MED] — `deriveSpreadInput()` & `parseBudgetMaxRupees()` misread non-INR currencies, `lakh`/`hazaar`, excluded ordering, and `"payment terms"` — **partial (`budgetFlag` / `resolvePagesRange` hardened in `src/core/spread.ts`) / deferred (`src/pipeline.ts` out of scope; `MAX_PAGES_CAP = 8` preserved)**

- **Fixed inside scope (`src/core/spread.ts:94-103, 355-369`):**
  - Hardened `budgetFlag()` (`src/core/spread.ts:355-369`) so `null`, non-finite (`NaN`, `Infinity`, `-Infinity`), or non-positive (`<= 0`) `clientBudgetMaxRupees` values—as well as non-finite `spread.minMoney`—return `null` instead of emitting a false `"below_estimate"` warning.
  - Hardened `resolvePagesRange()` (`src/core/spread.ts:94-103`) so invalid numeric `pages` (`!Number.isFinite(pages) || pages < 1`) fall back safely to the open `1..8` range (`openEnded: true`) instead of producing `0`/negative/`NaN` days.
  - Regression tests added in `src/core/spread.regression.test.ts`.
- **Deferred (outside write scope / constrained by existing tests):**
  - `deriveSpreadInput()`, `ORDERING_REQUEST_REGEX`, `mentionsOrdering()`, `parseContentValue()`, `parseHostingValue()`, and `parseBudgetMaxRupees()` are defined in `src/pipeline.ts:648-851` and imported from `../pipeline` by `src/hooks/useBriefState.ts:17,20`, `src/pipeline.test.ts:16,23`, and `qa/spread.test.ts:14,16`. `src/pipeline.ts` is outside `core2` write scope (`Edit only files named in the task`), so non-INR currency rejection (`$`, `€`, `£`, `USD`, `EUR`), `lakh`/`hazaar` scaling, `"to"` range parsing, `"payment terms"` / negated ordering exclusion, and `"don't have hosting"` fixes remain deferred to a `pipeline`-scoped lane.
  - `MAX_PAGES_CAP = 8` clamping in `src/core/spread.ts:84-116` is preserved because existing tests `src/core/spread.test.ts:129-144` and `qa/spread.test.ts:121-141` explicitly assert that `pages: 30` clamps to the 8-page cap with `openEnded: true`.

---

### 2. `docs/audit/api.md #7` [MED] (deferred parts) — Validate LLM `decision` values, reject points with empty quotes, clamp `OPENAI_TEMPERATURE`, keep strict JSON schema compatible — **fixed (`decision` validation, blank-quote rejection, `-0` temperature normalization, strict schema preserved) / deferred (`quotes: []` array rejection & clamping out-of-range temperature to `[0, 2]` blocked by existing tests)**

- **Already fixed prior to `core2` / verified (`api/_lib/openai.ts:11-12, 36-38, 65-69`, `api/_lib/schema.ts:34-70`):**
  - `parsePoint()` (`api/_lib/openai.ts:36-38`) validates `decision` against `DECISION_TYPES` via `VALID_DECISION_SET.has(decision)` and caps `note` to `MAX_NOTE_CHARS = 200` (`api/_lib/openai.ts:65-68`).
  - `ANALYSE_SCHEMA` (`api/_lib/schema.ts:34-70`) was verified unchanged and compatible with OpenAI `strict: true` structured outputs (`additionalProperties: false`, all properties `required`, `decision.enum` matching `DECISION_TYPES`, `suggested_label.enum` matching `SUGGESTED_LABELS`).
- **Added in `core2` (`api/_lib/openai.ts:48-53, 72-81`):**
  - `parsePoint()` now filters out whitespace-only quote strings (`nonEmptyQuotes`) and rejects points when `quotes.length > 0 && nonEmptyQuotes.length === 0` (e.g. `quotes: [""]` or `["   "]`).
  - `parseOptionalTemperature()` (`api/_lib/openai.ts:72-81`) rejects values outside `[0, 2]` or non-finite values by returning `null` (omitting `temperature` so OpenAI never receives an HTTP `400`-inducing value) and normalizes `"-0"` to `0`.
  - Regression tests added in `api/_lib/openai.regression.test.ts`.
- **Existing tests encoding preserved behaviour (left untouched per rules):**
  - **`quotes: []` (empty array):** Existing test `api/_lib/openai.test.ts:407-461` (`"does not dedupe points with different decisions or empty quotes"`) explicitly sends `quotes: []` and asserts `expect(result.points).toHaveLength(4)`. Rejecting `quotes: []` inside `parsePoint()` would break that existing test, so `quotes: []` remains accepted in `api/_lib/openai.ts` (note: `src/core/verifier.ts:733-736` drops `quotes: []` points downstream as `"no evidence in the request"`).
  - **Out-of-range `OPENAI_TEMPERATURE` omission vs clamping:** Existing test `api/_lib/openai.test.ts:637-683` (`"drops unknown decision keys, caps note length to 200 chars, and ignores out-of-range temperature"`) explicitly stubs `OPENAI_TEMPERATURE = "5"` and asserts `expect(sentBody).not.toHaveProperty("temperature")`. Clamping `"5"` to `2` instead of returning `null` would break that existing test, so out-of-range temperatures continue to be omitted (which prevents OpenAI HTTP `400` errors).

---

### 3. `docs/audit/verifier.md #11` [LOW] — Hedge/negation cues without apostrophes (`dont`, `cant`, `wont`, `isnt`) and missing English/Hinglish hedge cues in `src/core/rules.ts` — **fixed (cues in `src/core/rules.ts`) / partial (`findDates()` Hinglish additions & `exclusions.ts` `GENERAL_NEGATORS` deferred)**

- **Fixed in `src/core/rules.ts:59-103, 131-209, 224-278, 399-440`:**
  - Added multi-word non-apostrophe / modal negation cues to `NEGATION_CUES` (`src/core/rules.ts:59-89`): `"dont need"`, `"won't need"`, `"wont need"`, `"won't add"`, `"wont add"`, `"isn't needed"`, `"isnt needed"`, `"isn't required"`, `"isnt required"`.
  - Added bare non-apostrophe and modal negation cues (`"dont"`, `"cant"`, `"can't"`, `"cannot"`, `"wont"`, `"won't"`, `"isnt"`, `"isn't"`) to `EXTRA_VERIFIER_NEGATION_CUES` checked by `hasNegationBefore()` (`src/core/rules.ts:94-103, 407-411`). Kept separate from exported `NEGATION_CUES` because `src/core/exclusions.ts:20, 530-549` (outside `core2` scope) only guards `GENERAL_NEGATORS = new Set(["not", "don't", "never"])` against `NON_EXCLUSION_START_WORDS`—adding bare `"can't"` to `NEGATION_CUES` directly breaks `qa/exclusions-audit.test.ts:196-199` (`[extra-25:extra-08]`: `"can't wait to see the design!"`).
  - Updated `hasTrailingNegation()` (`src/core/rules.ts:432-440`) to recognize contracted trailing negations (`"blog isnt needed"`, `"blog isn't required"`, etc.).
  - Added epistemic/idiomatic non-exclusion phrases (`"can't wait"`, `"cant wait"`, `"don't remember"`, `"dont remember"`, `"can't say"`, `"cant say"`, `"can't tell"`, `"cant tell"`, `"can't decide"`, `"cant decide"`, `"can't confirm"`, `"cant confirm"`, `"won't know"`, `"wont know"`, `"isn't sure"`, `"isnt sure"`, `"isn't clear"`, `"isnt clear"`, `"isn't decided"`, `"isnt decided"`, `"isn't fixed"`, `"isnt fixed"`, `"isn't final"`, `"isnt final"`, `"isn't finalised"`, `"isnt finalised"`, `"isn't finalized"`, `"isnt finalized"`, `"isn't confirmed"`, `"isnt confirmed"`) to `NON_EXCLUSION_NEGATION_PHRASES` (`src/core/rules.ts:224-275`) so `hasNegationBefore()` does not mark uncertainty as `excluded`.
  - Added missing English/Hinglish approximate & non-apostrophe hedge cues to `HEDGE_CUES` (`src/core/rules.ts:131-209`): `"around"`, `"approx"`, `"approximately"`, `"roughly"`, `"tentative"`, `"well see"`, `"lagbhag"`, `"kareeb"`, `"confirm nahi"`, `"confirm nahin"`, `"fix nahi"`, `"fix nahin"`, `"decide nahi"`, `"decide nahin"`, `"final nahi"`, `"final nahin"`, plus the `dont`/`cant`/`wont`/`isnt` epistemic phrases above.
  - Regression tests added in `src/core/rules.regression.test.ts`.
- **Deferred (outside task scope / `core2` narrow item):**
  - Updating `GENERAL_NEGATORS` and `findExceptionSpans()` in `src/core/exclusions.ts` is outside `core2` scope; `detectExclusions()` catches `"We dont need a blog"` and `"wont add live chat"` via `NEGATION_CUES`, while bare `"cant"`/`"wont"`/`"isnt"`/`"dont"` remain scoped to `hasNegationBefore()` / `verify()`.
  - `findDates()` Hinglish extensions (`agla hafta`, `agla mahina`, `is hafte`, `is mahine`) were deferred because item (3) in the `core2` task specifically scoped `src/core/rules.ts` to hedge/negation cues (`findDates()` integration in `verifier.ts` was already implemented in `core`).
