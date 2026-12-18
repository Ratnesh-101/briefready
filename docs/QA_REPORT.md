# BriefReady QA Report

> **Status Update (2026-12-18):** The findings table and `246`-test counts below preserve the **2026-12-10 pre-fix baseline audit**; their reproduction descriptions are historical and are not claims about current behavior. All 8 findings (`QA-01`–`QA-08`) were resolved, and the current 18 Dec candidate is recorded in [`SUBMISSION.md`](SUBMISSION.md#qa-report--current-test-suite). In particular, QA-05 now has a regression asserting that a detected rule date appears as an Unclear point with evidence while the standard questions remain available (`qa/pipeline-e2e.test.ts`, "rules-only mode marks Deadline 'unclear' with date evidence and still asks the standard questions when findDates detects a date").
>
> **Historical Verification Snapshot (2026-12-11; not current):**
> - `npm test` (`vitest run`): **45 test files passed, 531 tests passed, 0 failed**
> - `npm run lint` (`oxlint`): **exited 0** (0 errors; pre-existing warnings only)

> Current verification is recorded in [`SUBMISSION.md`](SUBMISSION.md#qa-report--current-test-suite) and reflects the final 2026-12-14 build.

**Baseline Audit Date:** 2026-12-10  
**Scope:** End-to-end, adversarial, property-style, and security QA across `src/` and `api/` (without modifying product code or `eval/`).

---

## Findings Table

| ID | Severity | Area | File:Line | What happens | How to reproduce (test name) | Suggested fix |
| --- | --- | --- | --- | --- | --- | --- |
| QA-01 | high | Masking | `src/core/mask.ts:23-24` | `PHONE_REGEX` requires domestic numbers without `+` to start with `[6-9]` and have no leading or trailing digits. Indian 11-digit numbers with leading `0` (`09876543210`), 12-digit country-code numbers without `+` (`919876543210`), and 10-digit non-`[6-9]` numbers (`5551234567`) are not masked and leak unmasked 10+ digit runs to the AI prompt. | `qa/mask.test.ts` → `BUG: Indian leading-zero 11-digit mobile (09876543210) leaks 10+ digit run unmasked`, `BUG: Indian country-code 12-digit mobile without '+' (919876543210) leaks 10+ digit run unmasked`, `BUG: 10-digit non-[6-9] phone number without '+' (5551234567) leaks 10-digit run unmasked` | Extend `PHONE_REGEX` (with currency-prefix guard `(?<![₹$€£])` and reasonable bounds) to cover `0[6-9]\d{9}`, `91[6-9]\d{9}`, and spaced/parenthesized 10-digit phone numbers like `(555) 234-5678`. |
| QA-02 | medium | Verifier / Normaliser | `src/core/normalise.ts:86-101`, `src/core/normalise.ts:167-176` | When `normalise()` expands one source token/character into multiple output characters (e.g. `"twenty"` -> `"20"`, or `"\u0130"` -> `"i\u0307"`), every expanded character pushes the same original index to `toOriginal`. Matching a prefix of that expansion (e.g. `findInOriginal("twenty pages", "2")` or `findInOriginal("İstanbul bakery", "i")`) yields `{ start: 0, end: 0 }`, slicing `""` instead of a non-empty substring. | `qa/verifier-props.test.ts` → `BUG: findInOriginal returns empty zero-length span {start:0, end:0} when matching first digit of expanded number word ('2' in 'twenty')`, `BUG: findInOriginal returns empty zero-length span {start:0, end:0} when matching expanded Unicode lowercase char ('i' in 'İstanbul')` | In `mapNormRangeToOriginal`, ensure `end` advances to the end of the original token/grapheme (e.g. `origEnd` table alongside `toOriginal`, or skip partial-token exact matches). |
| QA-03 | medium | Reply parser | `src/core/replyparser.ts:248-271`, `src/core/replyparser.ts:446-450` | `isAdjacentToHedge()` checks `HEDGE_CUES` and `EXTRA_REPLY_HEDGES`, but does not check negation cues (`NEGATION_CUES` / `HINDI_NEGATION_CUES`). Replies like `"not 1b, 2a"` or `"1b nahi, 2a"` confirm `1b` as selected instead of leaving it open (`unresolved`), violating the never-guess rule. | `qa/replyparser.test.ts` → `BUG: negated answer ('not 1b') is wrongly accepted as confirmed Q1=b instead of left unresolved`, `BUG: Hinglish negated answer ('1b nahi') is wrongly accepted as confirmed Q1=b` | Check `hasNegationBefore` / `hasHindiNegation` (or reply-clause negation cues) in `isAdjacentToHedge` / token validation and mark negated answer tokens as `unresolved`. |
| QA-04 | medium | Reply parser | `src/core/replyparser.ts:83-84` | `NUMBERED_ANSWER_REGEX` uses lookbehind `(?<![a-zA-Z0-9])`, which allows `-` right before digits. Tokens like `"-1b"` or `"1-2 b"` match `1b` / `2 b` and confirm Q1=b / Q2=b. | `qa/replyparser.test.ts` → `BUG: negative number token ('-1b') is wrongly parsed as positive Q1=b`, `BUG: range before option ('1-2 b') is wrongly parsed as Q2=b` | Reject a preceding `-` (except when preceded by `Q` or separator patterns where `-` isn't a numeric minus/range) in `NUMBERED_ANSWER_REGEX` lookbehind, e.g. `(?<![a-zA-Z0-9-])` on the standalone-number branch. |
| QA-05 | medium | Rules-only checklist & questions | `src/core/checklist.ts:46-52`, `src/pipeline.ts:258-264`, `src/App.tsx:48` | In rules-only mode (`ai.ok === false`), when `findDates(request)` detects a date (`ruleFoundDeadline === true`), `resolveStatus("deadline", [], false, true)` skips `"not_checked"` and falls through to `decisionPoints.length === 0`, returning `"missing"`. That marks `Deadline` as `Missing` and causes `buildQuestions` to emit `"1. What date do you need it by?"` even though a date was detected and `App.tsx` states follow-up questions are skipped. | `qa/pipeline-e2e.test.ts` → `BUG: rules-only mode marks Deadline 'missing' and emits a follow-up question even when findDates detects a date` | Either synthesize an `unclear` rule-based `deadline` point from `findDates` in rules-only mode (so `Deadline` shows `Unclear` with the matched date span, not `Missing`), or return `not_checked` / skip `buildQuestions` when `!aiAvailable`. |
| QA-06 | medium | Masking (UPI / TLD / bare URL) | `src/core/mask.ts:11-18`, `src/core/mask.ts:51-57` | (1) `UPI_REGEX` only allows `[a-zA-Z0-9]{2,}` after `@`, so `shop@ok-axis` is masked partially as `[upi]-axis` (leaking `-axis`). (2) `a@b.c` (1-char TLD) and `r@x` (1-char handle) leave `@` unmasked. (3) `"http://."` triggers the `cleaned = "http://"` guard and returns `"http://."` unchanged. | `qa/mask.test.ts` → `BUG: hyphenated UPI handle (shop@ok-axis) is only partially masked, leaving '-axis' behind`, `BUG: short 1-char TLD or short UPI handle (a@b.c) leaks '@' unmasked`, `BUG: bare 'http://' with trailing punctuation ('http://.') leaves 'http' unmasked` | Allow hyphens inside `UPI_REGEX` bank handles (`[a-zA-Z0-9-]+`), allow 1-char domain/handle parts if masking all `@` tokens is required, and mask/strip degenerate `http://` tokens if zero `http` leakage is desired. |
| QA-07 | low | Scope spread | `src/core/spread.ts:84-109` | `resolvePagesRange(null)` caps `maxPages` at `MAX_PAGES_CAP = 8`, while `resolvePagesRange(N)` uses exact `N`. For numeric `pages > 8` (e.g. `30`) with `contentBy: null`, `maxDays - minDays` (`10.5d` under `student`) exceeds `pages: null` (`9.8d`), making spread non-monotonic above 8 pages. | `qa/spread.test.ts` → `BUG: confirmed numeric pages > 8 with open contentBy produces larger spread width than pages=null (non-monotonic above 8-page cap)` | Document that `pages: null` models typical 1–8 page sites (`openEnded: true`) or dynamically scale `MAX_PAGES_CAP` / clamp numeric page counts for comparison. |
| QA-08 | low | Eval import casing | `eval/eval.test.ts:8` | `eval/eval.test.ts` imports `../src/core/replyParser` (camelCase `P`), while the file is `src/core/replyparser.ts` (lowercase `p`). Passes on case-insensitive macOS APFS, but would fail module resolution on case-sensitive Linux filesystems. | Static inspection of `eval/eval.test.ts:8` vs `src/core/replyparser.ts` (outside `npm test` scope; `npm run eval` not run per command restrictions). | Change `eval/eval.test.ts:8` import to `../src/core/replyparser`. |

---

## Coverage Summary

### What Was Tested (`qa/*.test.ts`)

1. **Pipeline end-to-end (`qa/pipeline-e2e.test.ts` — 11 tests: 10 passed, 1 expected fail)**
   - Ran `runPipeline` across all 4 examples in `src/examples.ts` (`bakery`, `vague`, `ecommerce`, `hinglish`) with both plausible hand-written AI points and `ai.ok = false` rules-only fallback.
   - Verified 10 checklist decisions, `<= 6` questions, all required brief sections, `"To be confirmed"` placeholders, `briefToPlainText` / `briefToMarkdown`, `applyClientReply` v1→v2 diffing, and `applyLabelOverrides`.
   - Found 1 bug (`QA-05` in rules-only `Deadline` status when `findDates` matches).

2. **API handler `api/analyse.ts` (`qa/api.test.ts` — 7 tests: 7 passed, 0 failed)**
   - Tested with mocked `globalThis.fetch`: 405 (`Allow: POST`) on `GET`/`PUT`/`DELETE`/`PATCH`/`OPTIONS`, 400 on empty/whitespace/malformed/oversized (`> 6000`), 200 on exact `6000`-char boundary, 429 (`Retry-After`) after 15 requests per IP with IP isolation, `ok: false` never returning 5xx across 12 failure modes, `OPENAI_API_KEY` never appearing in any response body, zero request text or key leakage to `console.*`, and `callOpenAI` strict JSON schema payload.
   - **No issues found by these tests.**

3. **Verifier & normaliser property-style tests (`qa/verifier-props.test.ts` — 6 tests: 4 passed, 2 expected fail)**
   - Seeded Mulberry32 PRNG over 200+ randomized trials: confirmed points always have `spans.length > 0`, valid bounds, and `valueInSpans === true`; zero `Confirmed` points without grounded spans; no throws on random garbage, emoji/ZWJ, `>20,000`-char strings, RTL + bidi controls, or zero-width chars.
   - Found 1 root-cause bug (`QA-02` zero-length spans from `findInOriginal` on prefix matches of multi-char normalisations such as `"2"` in `"twenty"` or `"i"` in `"İstanbul"`).

4. **PII masking & round-trip (`qa/mask.test.ts` — 10 tests: 4 passed, 6 expected fail)**
   - Tested Indian/international phones, emails, `http`/`https`/`www` URLs, UPI IDs, punctuation-adjacent tokens, and full round-trip (`maskPersonalInfo` → `api/analyse` → `runPipeline(masked)` → brief/questions) verifying zero raw PII reaches OpenAI or outputs.
   - Found 2 groups of regex gaps (`QA-01` for `09876543210`, `919876543210`, `5551234567`; `QA-06` for `shop@ok-axis`, `a@b.c`, `http://.`).

5. **Reply parser (`qa/replyparser.test.ts` — 45 tests: 41 passed, 4 expected fail)**
   - Tested 40 extra tricky replies beyond `eval/replies.json`: emojis, keycap emojis, uppercase, `"1)b"`, `"q2: c"`, CRLF, WhatsApp markdown, Hindi/Hinglish (`"pehla b dusra a"`, `"१b २a"`, `"shayad"`, `"baad mein"`), out-of-range/invalid options, empty/zero-width strings, numbers-only, and duplicate/conflicting tokens.
   - Found 2 bugs (`QA-03` negated replies `"not 1b"` / `"1b nahi"` accepted as confirmed; `QA-04` `"-1b"` / `"1-2 b"` parsed as positive question answers).

6. **Scope spread (`qa/spread.test.ts` — 5 tests: 4 passed, 1 expected fail)**
   - Verified `minDays <= maxDays` and `minMoney <= maxMoney` across all presets and input combinations, monotonicity across standard bands/options, `spreadRemovedByQuestion >= 0`, `ALWAYS_ASK` preservation, and zero spread/estimate leakage into brief or WhatsApp question text (even when `budgetFlag === "below_estimate"`).
   - Found 1 edge-case non-monotonicity (`QA-07` for confirmed numeric `pages > 8` with `contentBy: null`).

7. **XSS & prompt injection (`qa/security-xss-injection.test.ts` — 3 tests: 3 passed, 0 failed)**
   - Verified `<script>`, `<img onerror>`, `javascript:` links, and Markdown remain plain text in pure brief/question outputs.
   - Tested 10 prompt-injection strings through `buildMessages` (strict 2-message structure and delimiter stripping) and `verify` with adversarial AI points (zero `Confirmed` points without grounded evidence).
   - **No issues found by these tests.**

8. **`localStorage`-less / `window`-less environment (`qa/no-window.test.ts` — 1 test: 1 passed, 0 failed)**
   - Verified `window` and `localStorage` are `undefined` in Node and installed throwing getters on `globalThis.window` and `globalThis.localStorage` while invoking every pure function across `src/core/*`, `src/pipeline.ts`, and `api/*`.
   - **No issues found by these tests.**

### What Could NOT Be Tested Without a Browser

- Visual layout, typography, color contrast, and responsive mobile/desktop CSS (`src/index.css`).
- Interactive browser DOM behavior in `src/App.tsx` and `src/components/*`: mobile tab switching (`ArrowLeft`/`ArrowRight`/`Home`/`End` focus management), highlight selection toggling in `OriginalPane`, inline brief line editing (`BriefEditor`), override reason form interactions (`PointsPane`), and `SpreadPanel` number draft inputs.
- Browser `navigator.clipboard.writeText` success and manual-copy fallback UI in `BriefEditor` and `QuestionsView`.
- Real browser `window.localStorage` persistence, reload restoration, and quota/corrupt-JSON recovery in `src/App.tsx`.
- Live OpenAI API extraction accuracy and latency against real `OPENAI_API_KEY` / `OPENAI_MODEL` credentials (`npm run eval` live-model suite).

---

## Test Counts & Verification Results

### Current Verification (2026-12-11, post-fix & post-audit hardening)

- **Command run:** `npm test` (Vitest v4.1.12)
  - **Total test files:** 45 passed (45)
  - **Total tests:** 531 passed (531), 0 failed, 0 expected-fail (`QA-01`–`QA-08` resolved)
- **Command run:** `npm run lint` (`oxlint`)
  - Exited with code `0` (0 errors; pre-existing warnings only).

### Historical Pre-Fix Baseline (2026-12-10, archived)

- **Command run:** `npm test` (Vitest v4.1.12)
  - **Total test files:** 24 passed (`16` existing + `8` new in `qa/`)
  - **Total tests:** 246 (`232` passed, `14` expected fail via `it.fails` for documented product bugs, `0` unexpected failures)
  - **QA suite (`qa/*.test.ts`) breakdown:** 88 tests total (`74` passed, `14` expected fail)
- **Command run:** `npx tsc -b`
  - Exited with code `0` (no TypeScript errors).
