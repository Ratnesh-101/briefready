# Fix lane core3: verifier and prompt findings

Source: `docs/audit/judge-technical.md` (findings 1, 5 and the verifier parts of 3 and 4).
Branch `fix-core3`, uncommitted. Regression tests: `src/core/fix-core3.regression.test.ts` (15 tests, all failing before the fix, all passing after).

## Findings

### (1) Masked placeholders become requirement points — FIXED
- `api/_lib/prompt.ts`: system prompt now says placeholders (`[name] [phone] [email] [address] [private] [upi] [pan] [aadhaar] [link]`) are redacted data, never a point or a requirement.
- `src/core/verifier.ts`: `verify()` drops any point whose value is only placeholders (plus connectors such as "or"/"and") before grounding, with reason `masked placeholder, not a requirement`. This also covers `suggested_label: "unclear"`, so placeholders do not appear under Open questions either.
- Brief: no change needed; placeholder points no longer reach `buildBrief`.
- Remaining gap (deferred): a bare word such as `phone` quoted from `Call [phone]` is not a placeholder by the bracket rule and is still checked by normal grounding.

### (2) Deadline direction ("after 15 Jan" vs "before 15 Jan") — FIXED
- `DEADLINE_PREPOSITIONS` no longer ignores `before`, `after`, `by`, `until`, `till`. Only `on`, `around`, `in` are still ignored. A value that adds a direction the quote lacks now goes to unclear.
- Tests: both directions unclear; matching `by 15 Jan` and bare `15 Jan` still confirm.

### (3) `VALUE_FILLER_WORDS` lets "client provides photos" confirm from "Need photos on menu" — FIXED (narrowed)
- For `content_provider` only, subject/verb filler words (`client`, `customer`, `provides`, ...) are checked like any other word unless the quote has a provider cue (`I`, `we`, `my`, `our`, `us`, `send`, `provide`, `supply`, `share`, `bring`).
- Narrowing was needed: existing tests `verifier.test.ts` "19." and `qa/api.test.ts` ("client provides text and photos" from "Text and photos I will send") require that value to stay confirmed. The cue keeps them passing, and no existing test was edited.
- Deferred: `content_provider: "menu"` from `"our menu"` (judge example). The value is grounded; the provider is inferred from "our", which needs semantics, not a word check.

### (4) Short repeated quotes only grounded to the first occurrence — FIXED
- `src/core/normalise.ts`: new `findAllExactInOriginal()` returns every whole-word exact occurrence (no match inside a longer word such as "blogs").
- `verify()` uses all occurrences as spans, so a later exclusion ("skip the blog") marks the point excluded. The snap fallback and `findInOriginal()` are unchanged for other callers.
- Test: "We want a blog. Actually, skip the blog." → excluded; "Need a blogs section. No blog." grounds only to the standalone `blog`.

### (5) `pages` confirmed from a non-count value ("menu") — FIXED
- `verify()` marks a confirmed `pages` value unclear (`no page count or page list given`) unless the value or span has a digit or the word "page(s)".
- Approximation: a page list with no "page" word (e.g. "home, about, contact" with no "pages") now goes to unclear. This is the safe direction; the judge's "page-list" check is not fully implemented.

## Verification

- `npm test`: 46 files, 546 tests passing (531 before, plus 15 new). `eval/results.md` restored with `git checkout`.
- `npx vitest run api`: 7 files, 73 tests passing. `npx vitest run eval`: 2 files, 17 tests passing.
- `npm run lint`: exit 0, warnings only; none in changed lines (the `verifier.ts:229` warning predates this change).
- `npx tsc -b`: exit 0. `npm run build`: succeeds.

## Files changed

- `src/core/verifier.ts`
- `src/core/normalise.ts`
- `api/_lib/prompt.ts`
- `src/core/fix-core3.regression.test.ts` (new)
- `docs/audit/fix-core3.md` (new)
