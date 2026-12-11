# Privacy Lane Fix Report

**Lane:** `privacy`
**Allowed scope:** `src/core/mask.ts`, `src/core/maskNames.ts`, `src/components/layout/{PreviewBox,RequestInput}.tsx`, `src/state/persistence.ts`, landing/footer privacy copy, and their tests.

---

## Findings Summary

| Finding ID | Status | Summary / Reason |
| --- | --- | --- |
| `docs/audit/privacy.md#1` | **fixed** | Stopped `[name]` / `[address]` false positives on scope/question/UI words, company names, UI blocks, generic societies, project phrases, and budget expressions in `src/core/maskNames.ts`. |
| `docs/audit/privacy.md#2` | **fixed** | Verified Unicode email/UPI, bare-domain URL, extended phone, and NBSP/en-dash Aadhaar rules already present in `src/core/mask.ts`; fixed comma-separated labeled bank account leak in `src/core/mask.ts` and Unicode/lowercase/initial/Myself name and lowercase/extended street/spaced-PIN leaks in `src/core/maskNames.ts`. |
| `docs/audit/privacy.md#3` | **fixed** | Persisted masked `requestText` in `src/state/persistence.ts` (preserving `briefready:state:v1` key and `PersistedState` shape), updated landing/footer storage copy in `src/components/layout/HowItWorks.tsx` and `src/components/layout/SiteFooter.tsx`, and masked compact header summary in `src/components/layout/RequestInput.tsx`. |
| `docs/audit/privacy.md#4` | **deferred** | Re-verified in `src/hooks/useAnalysis.ts` (`replaceNthPlaceholder`, `removePreviewChipFromState`, `addManualPrivateRangeToState`, `setPreviewText`). Root cause is in `src/hooks/useAnalysis.ts`, which is outside the `privacy` lane's allowed file scope. |
| `docs/audit/privacy.md#5` | **deferred** (part 1 **fixed**, part 2 **deferred**) | Fixed top-textarea editability while `PreviewBox` is open by disabling `<textarea>` when `children` is present in `src/components/layout/RequestInput.tsx`. Deferred `retryText` fix in `src/App.tsx:97-98` because `src/App.tsx` is outside allowed scope. |
| `docs/audit/frontend.md#9` | **deferred** | Re-verified at `src/App.tsx:97-98` (`retryText` prefers non-empty `analysis.previewText` over `analysedText`) and `src/hooks/useAnalysis.ts:562-579`. Both files are outside the `privacy` lane's allowed file scope. |

---

## Details by Finding

### `docs/audit/privacy.md#1` — **fixed**
- **Code changes (`src/core/maskNames.ts`):**
  - Expanded `NAME_STOPLIST` with question words (`how`, `what`, `where`, `when`, `which`, `why`, `who`, `whom`, `whose`), scope/UI/project nouns (`menu`, `blog`, `gallery`, `booking`, `payment`, `payments`, `hosting`, `domain`, `revisions`, `maintenance`, `section`, `button`, `modal`, `banner`, `home`, `about`, `services`, `catalog`, `cart`, `checkout`, `portal`, `real`, `estate`, `urban`, `threads`, etc.), and common openers/adjectives (`just`, `quick`, `hope`, `calling`, `writing`, `reaching`, etc.).
  - Added `BUSINESS_OR_PROJECT_NOUNS` and checks in `trimCandidateName` and `detectNames` so company/project phrases (e.g. `"This is Sunrise Bakery"`, `"Client: Real Estate portal"`) are not partially masked as `[name]`.
  - Restricted name cue separators to horizontal whitespace (`HS = "[ \\t\\u00A0]"`) where unpunctuated and removed the global `"i"` flag from `NAME_CUE_REGEXES` (requiring sentence/line start or capitalized cue words on sign-offs/labels so `"the best, Apple-style"` and `"Thanks\nPayment terms"` do not match).
  - Guarded `BLOCK_REGEX` against UI layout prefixes (`UI_BLOCK_PREFIX_REGEX`) and restricted bare `[A-Z] Block` unless preceded by a unit/address cue or followed by `,` + locality/sector/PIN.
  - Guarded `NAMED_STREET_REGEX` against generic `<word> Society` (`GENERIC_SOCIETY_PREFIX_REGEX`), trailing non-address nouns (`NON_ADDRESS_TRAILING_STREET_CONTEXT_REGEX` for `"Indian Street food"`), and project-subject prefixes (`NON_ADDRESS_PROJECT_PREFIX_REGEX` for `"website for Sunrise Apartments"`).
  - Extended `PIN_LEADING_DISQUALIFIER_REGEX`, `PIN_RANGE_DISQUALIFIER_REGEX`, and `PIN_TRAILING_DISQUALIFIER_REGEX` for `~`/`≈`, `can/will/could/may/might/should/would be`, `or`/`/`, trailing `+`, and `people`/`hits`/`monthly`.
- **Tests added:** `src/core/maskNames.test.ts` (`Privacy audit regressions`).

### `docs/audit/privacy.md#2` — **fixed**
- **Verified already fixed in baseline `src/core/mask.ts`:** Unicode `EMAIL_REGEX`/`UPI_REGEX`, bare-domain `URL_REGEX` (`mybakery.in`), `00`/area-code/dot/NBSP/en-dash `PHONE_REGEX`, NBSP/en-dash/single-digit-preceded `AADHAAR_GROUPED_REGEX`, and spaced `ACCOUNT_NUMBER_REGEX`.
- **Code changes:**
  - `src/core/mask.ts`: added `hasAccountTrigger` / `ACCOUNT_LABELED_TRIGGER_REGEX` / `NON_ACCOUNT_LEADING_REGEX` so `"Account holder: Priya, 12345678901"` is masked while `"Account created, order 123456789."` is preserved.
  - `src/core/maskNames.ts`: added Unicode letter support (`\p{Lu}`, `\p{Lo}`, `\p{L}`, `\p{M}`, `/u`), `Myself` cue, lowercase name support after strong intro/punctuated sign-off cues, non-`A`/`I` single-letter initials without period (`"R Sharma"`), expanded street keywords (`Avenue`, `Cross`, `Main`, `Layout`, `Tower`, `Floor`, `Plaza`, `Enclave`, `Vihar`, etc.) + `KNOWN_CITIES_AND_LOCALITY_WORDS`, lowercase street keywords after house/unit numbers, lowercase known locality extension in `extendAddressRight`, and spaced 3-3 PIN support (`560 001`).
- **Tests added:** `src/core/mask.test.ts` and `src/core/maskNames.test.ts`.

### `docs/audit/privacy.md#3` — **fixed**
- **Code changes:**
  - `src/core/mask.ts`: added shared `maskAllPersonalInfo` helper composing `maskPersonalInfo` + `detectNamesAndAddresses` + `applyNameAndAddressMasks`.
  - `src/state/persistence.ts`: sanitized `requestText` with `maskAllPersonalInfo` in both `savePersistedState` and `loadPersistedState` without altering `STORAGE_KEY` (`"briefready:state:v1"`) or `PersistedState` shape.
  - `src/components/layout/HowItWorks.tsx`: changed `"Nothing stored"` to `"Nothing stored on a server (masked draft in browser)"`.
  - `src/components/layout/SiteFooter.tsx`: updated server-storage sentence to `"Nothing is stored on a server; masked drafts stay in your browser."`.
  - `src/components/layout/RequestInput.tsx`: masked `value` with `maskAllPersonalInfo(value)` when rendering the `compact` summary preview.
- **Tests added:** `src/state/persistence.test.ts` and `src/components/layout/PrivacyComponents.test.tsx`.

### `docs/audit/privacy.md#4` — **deferred**
- **Reason:** Re-verified in `src/hooks/useAnalysis.ts` (`replaceNthPlaceholder` at lines 88-108, `removePreviewChipFromState` at lines 114-184, `addManualPrivateRangeToState` at lines 189-256, `setPreviewText` at lines 546-551). Chip ordering and occurrence index tracking live in `src/hooks/useAnalysis.ts`, which is outside the `privacy` lane's allowed file scope.

### `docs/audit/privacy.md#5` — **deferred** (part 1 **fixed**, part 2 **deferred**)
- **Part 1 fixed (`src/components/layout/RequestInput.tsx`):** `<textarea>` now uses `disabled={disabled || Boolean(children)}` so the top request textarea cannot be edited while `PreviewBox` is open inside `RequestInput`. Tested in `src/components/layout/PrivacyComponents.test.tsx`.
- **Part 2 deferred (`src/App.tsx:97-98`, `493`):** `retryText` still prefers `analysis.previewText` over `analysedText` because `src/App.tsx` is outside the `privacy` lane's allowed file scope.

### `docs/audit/frontend.md#9` — **deferred**
- **Reason:** Re-verified at `src/App.tsx:97-98` and `src/hooks/useAnalysis.ts:562-579`. `retryText` sends `analysis.previewText` instead of `analysedText` when `PreviewBox` was opened and closed via `Edit`. Both `src/App.tsx` and `src/hooks/useAnalysis.ts` are outside the `privacy` lane's allowed file scope.

---

## Verification

Per the top-level command restriction (`run only the exact commands npm test or npx tsc -b`), only those two commands were executed:
- `npm test`: **37 test files passed, 468 tests passed** (454 existing unmodified tests + 14 new regression tests).
- `npx tsc -b`: **exited 0**.
- Not run due to the top-level command restriction: `npm run lint`, `npm run build`, `npx vitest run api`, `npx vitest run eval`.
