# Core Lane Fix Report

**Lane:** `core`  
**Scope:** `src/core/{verifier,rules,exclusions,normalise,checklist,questions,replyparser,spread}.ts`, new regression tests (`src/core/verifier.regression.test.ts`, `src/core/replyparser.regression.test.ts`), and `docs/audit/fix-core.md`.  
**Checks run after final code/test edit:**
- `npm test` (`vitest run`): **37 test files passed, 472 tests passed** (454 existing + 18 new regression tests).
- `npx tsc -b`: **exited 0**.
- Note: `npm run lint`, `npm run build`, `npx vitest run api`, and `npx vitest run eval` were not invoked directly because top-level `RULES` restricted shell commands to `npm test` or `npx tsc -b` (`npm test` executes `vitest run` across all suites including `api/` and `eval/`).

---

## Findings Status

### From `docs/audit/verifier.md`

- **verifier-1 [HIGH] — Questions/requests to the freelancer (`"share your timeline"`) become `Confirmed` deadlines**: **fixed**  
  - Updated `src/core/verifier.ts` (`hasConcreteDeadline`, `REQUEST_TO_FREELANCER_DEADLINE_REGEX`) so `deadline` values without a `chrono.parse` date, `findDates()` cue, digit-backed duration, or explicit relative period (`end of month/week/year`), as well as clauses asking the freelancer for a timeline/schedule/estimate, are downgraded to `unclear` (`reason: "no concrete date given"`).  
  - Regression tests: `src/core/verifier.regression.test.ts`.

- **verifier-2 [HIGH] — Hinglish copula negation (`"Budget zyada nahi hai."`) & `"aur ... nahi chahiye"` clauses wrongly marked `Excluded`**: **fixed**  
  - Verified that `src/core/rules.ts` already includes `HINDI_COPULA_OR_KNOW_REGEX`, `HINDI_BEFORE_UNDECIDED_REGEX`, `HINDI_SUBCLAUSE_BOUNDARY_REGEX`, and `lekin`/`magar` clause splitting.  
  - Extended `HINDI_COPULA_OR_KNOW_REGEX` in `src/core/rules.ts` with `hua|hui|hue` (e.g. `"Budget decide nahi hua"`), and updated `findTargetInClause` in `src/core/verifier.ts` to pass snapped value spans (not only exact spans) to `hasHindiNegation` so sub-clause boundaries (`aur` / `ke liye`) still apply when values snap.  
  - Note: `splitClauses` intentionally does not split on `"par"` because `"par"` is also a common Hindi postposition (`"homepage par"`).  
  - Regression tests: `src/core/verifier.regression.test.ts`.

- **verifier-3 [HIGH] — Rule-detected trailing exclusions (`"blog not needed"`) flip to `Confirmed` included features, while `"Not sure about budget"` is marked `Excluded`**: **fixed**  
  - Imported and wired `hasTrailingNegation` in `src/core/verifier.ts` so trailing `"not needed"` / `"not required"` (expanded in `src/core/rules.ts` for optional punctuation and `"really"`) marks items `subLabel: "excluded"`.  
  - Updated `stripLeadingNegation` in `src/core/verifier.ts` to exempt `NON_EXCLUSION_NEGATION_PHRASES` (such as `"not sure"`, `"no problem"`, `"no rush"`) alongside `NEGATION_EXCEPTIONS`.  
  - Regression tests: `src/core/verifier.regression.test.ts`.

- **verifier-4 [HIGH] — False-positive `Conflict` (`two statements disagree`) on multi-facet decisions & differently formatted scalar values**: **fixed**  
  - Removed multi-facet decisions (`content_provider`, `design_style`, `hosting_domain`, `payment_terms`) from `SINGLE_VALUE_DECISIONS` in `src/core/verifier.ts`, keeping scalar `deadline`, `budget`, `pages`, and `revisions`.  
  - Replaced raw string equality in `markConflicts` with `valuesCompatible`, canonicalising `deadline` via `chrono.parse`, `budget` via currency + `k`/`hazaar`/`lakh` scaling, `pages`/`revisions` via numeric equality, and fallback content-word subsumption.  
  - Regression tests: `src/core/verifier.regression.test.ts`.

- **verifier-5 [HIGH] — `maintenance` and `payment_terms` never asked as follow-up questions; `deadline` dropped at index 7 behind max=6**: **deferred**  
  - Reason: Existing tests `src/core/questions.test.ts:13-21, 42-63` and `src/pipeline.test.ts:276-283, 447-450` explicitly assert the exact 7-item `QUESTION_PRIORITY` list (`pages`, `features`, `content_provider`, `budget`, `revisions`, `hosting_domain`, `deadline`) and `buildQuestions(checklist, 10)` returning 7 questions; existing tests may not be edited.

- **verifier-6 [MED] — Website-only checklist & question wording on non-website / non-ecommerce requests**: **deferred**  
  - Reason: Task instructions explicitly exclude Round 3 multi-project templates and specify leaving website-only checklist wording as a documented limit; `src/core/questions.test.ts:38-49, 82-110` also asserts unconditional `features` question emission.

- **verifier-7 [MED] — `valueInSpans()` & `normalise()` gaps on dates, currency/decimals/ranges, `VALUE_FILLER_WORDS`, and Hinglish `"do"`**: **fixed** (with tested constraint on `VALUE_FILLER_WORDS`)  
  - Updated `src/core/verifier.ts`: `valueInSpans` checks explicit deadline years and non-date remainder words, checks `findDates()`, preserves decimals (`\d+(?:\.\d+)?`) in `extractNumbers` and `extractContentWords`, enforces matching currency symbols/codes for `budget`, rejects single-endpoint extraction from hyphen/`to` ranges (`hasDroppedRangeBound`), and requires currency/budget context (`isConcreteBudget`) so `"2 bakeries"` and `"500 products"` are marked `unclear` (`"no amount given"`).  
  - Verified that `src/core/normalise.ts` already guards English verb `"do"` (`ENGLISH_DO_PREV_WORDS`), converts `"do-teen pages"` (`HINGLISH_RANGE_SECOND_NUMBERS`), includes `"sixty"`..`"ninety"`, and strips thousands commas inside `extractWords` snap fallback.  
  - Constraint: `VALUE_FILLER_WORDS` (`"client"`, `"provides"`) is preserved because existing test `src/core/verifier.test.ts:610-621` explicitly asserts `{ decision: "content_provider", value: "client provides text and photos" }` confirms against `"Text and photos I will send"`.  
  - Regression tests: `src/core/verifier.regression.test.ts`.

- **verifier-8 [MED] — `replyparser.ts` cannot parse open-ended `deadline`, leaks prose integers, and mis-confirms `"1 a week"`, `"1/2 b"`, `"bad"`, `"1b 2a maybe"`**: **fixed**  
  - Updated `src/core/replyparser.ts`: added `scanFreeTextAnswers` for open-ended (`options.length === 0`) questions with concrete date/duration validation; added `isArticleABeforeProse` guard for `"1 a week"`; blocked leading `.`/`/` in `NUMBERED_ANSWER_REGEX` and captured `"1/2 b"` / `"1.2 b"` in `RANGE_BEFORE_LETTER_REGEX` as `range before option`; added `POSITIONAL_WORD_BLOCKLIST` for dictionary words like `"bad"` and `"cab"`; propagated clause-level hedges/negations across tokens in the same clause (preserving per-token trailing `?` handling required by `qa/replyparser.test.ts:126` `qa-40`); and skipped standalone prose integers above `questions.length` (`"1b 2a budget 15000"`).  
  - Verified `"1b no problem"` already confirms cleanly via `NON_EXCLUSION_NEGATION_PHRASES`.  
  - Regression tests: `src/core/replyparser.regression.test.ts`.

- **verifier-9 [MED] — `deriveSpreadInput()` & `parseBudgetMaxRupees()` & `spread.ts` `MAX_PAGES_CAP`**: **deferred**  
  - Reason: `src/pipeline.ts` is outside `core` lane write scope, and `src/core/spread.ts` `MAX_PAGES_CAP = 8` clamping is explicitly asserted in `src/core/spread.test.ts:129-144`.

- **verifier-10 [LOW] — Multi-quote & first-occurrence blind spots, `filterUncoveredRuleExclusions()`, `applyReplyPoints()`**: **deferred** (except multi-quote `verify()` check fixed under `api-3`)  
  - Reason: LOW priority; `src/pipeline.ts` is outside `core` lane write scope.

- **verifier-11 [LOW] — Missing Hinglish/English hedge & non-apostrophe negation cues in `rules.ts`**: **deferred**  
  - Reason: LOW priority (`findDates()` support in `valueInSpans()` was added under `verifier-7`).

---

### From `docs/audit/api.md`

- **api-3 [HIGH] — Multi-quote verifier bypass allows prompt injection to confirm negated or hedged claims**: **fixed**  
  - Updated `src/core/verifier.ts` (`findContainingClauses`, `findTargetInClause`, `verify`) to inspect every span in `spans` and every overlapping clause, locating content words inside each quote span so multi-quote claims like `{ value: "website mobile app", quotes: ["Need a bakery website", "No need for a mobile app"] }` are marked `excluded` (or `hedged` when any span is hedged).  
  - Regression tests: `src/core/verifier.regression.test.ts`.

- **api-7 [MED] — Unvalidated LLM `note`, `decision`, `quotes: []`, and `OPENAI_TEMPERATURE`**: **fixed (note handling in `src/core/verifier.ts`) / deferred (`api/_lib/openai.ts`, `api/_lib/schema.ts`)**  
  - Added `sanitiseAiNote` in `src/core/verifier.ts` to normalise whitespace, reject URLs, `@` handles/UPI IDs, HTML angle brackets, long digit sequences, and prompt-injection keywords (falling back to `"marked unclear by AI"`), and cap length at 200 characters while preserving existing valid short notes tested in `src/core/verifier.test.ts:334`.  
  - `api/_lib/openai.ts` and `api/_lib/schema.ts` validation (`DECISION_TYPES`, `quotes.length > 0`, `temperature` range) is **deferred** because `api/_lib/*` is outside `core` lane write scope.
