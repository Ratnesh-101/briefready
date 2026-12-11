# UI2 Lane Fix Report (`ui2` lane)

**Lane:** `ui2`
**Scope:** `src/App.tsx`, `src/hooks/**`, `src/components/**`, `src/state/**`, their tests, `docs/audit/fix-ui2.md`

---

## Finding Status

| Finding ID | Status | Summary / Reason |
| --- | --- | --- |
| `docs/audit/frontend.md#9` | **fixed** | Updated `src/App.tsx` (`getRetryAnalysisText`) so `retryText` returns `analysedText ?? ""` directly and never falls back to unsubmitted `analysis.previewText`. Added `cancelPreview()` in `src/hooks/useAnalysis.ts` wired to `PreviewBox` `onEditOriginal` (`src/App.tsx`) and closed `showPreview` when `handleSendAndAnalyse` receives `overrideText` or `RequestInput` `onChange` fires. |
| `docs/audit/privacy.md#5` (part 2) | **fixed** | Same root cause as `docs/audit/frontend.md#9`: `"Try AI again"` now always sends `analysedText`, never stale `previewText` left after opening/cancelling Preview; `onEditOriginal` also clears unsubmitted preview state via `cancelPreview()`. (Part 1 was already fixed in `src/components/layout/RequestInput.tsx` by the `privacy` lane.) |
| `docs/audit/privacy.md#4` | **fixed** | Replaced index-based `replaceNthPlaceholder` in `src/hooks/useAnalysis.ts` with stable `chipSpans` range tracking (`PreviewChipSpan[]`) on `PreviewMaskState`. Out-of-order `[private]` additions/removals and chip removals now replace exact `[start, end)` spans keyed by chip `id`, and manual textarea edits (`updatePreviewTextInState` via `setPreviewText`) re-align surviving spans and drop any chip whose placeholder was deleted or modified by hand. Overlapping `Mark private` selections expand cleanly across placeholder boundaries (`addManualPrivateRangeToState`) and `PreviewBox` clears stale textarea selection state on chip click. |
| Remaining HIGH/MED items in `docs/audit/frontend.md` and `docs/audit/privacy.md` | **already fixed / deferred (test conflict only)** | Audited `docs/audit/fix-frontend.md` and `docs/audit/fix-privacy.md`: all other HIGH/MED items in `frontend.md` (#1–#8, #10) and `privacy.md` (#1–#3, #5 part 1) were already fixed in their lanes. The only deferred item in `fix-frontend.md` is `docs/audit/api.md#2` client-side `25_000 ms` timeout retry, which remains **deferred** due to existing test conflict in `src/hooks/useAnalysis.test.ts` (and is outside `frontend.md`/`privacy.md`). |

---

## Details of Changes

1. **`src/App.tsx` (`docs/audit/frontend.md#9`, `docs/audit/privacy.md#5` part 2):**
   - Added exported `getRetryAnalysisText(analysedText: string | null): string` returning `analysedText ?? ""` and replaced the `analysis.previewText` preference in `retryText`.
   - Wired `PreviewBox` `onEditOriginal` to `analysis.cancelPreview()` so cancelling Preview clears unsubmitted preview text and mask state.
   - Guarded `RequestInput` `onChange` to close `showPreview` if active before updating `requestText`.

2. **`src/hooks/useAnalysis.ts` (`docs/audit/privacy.md#4`, `docs/audit/frontend.md#9`):**
   - Added `PreviewChipSpan` and `chipSpans: PreviewChipSpan[]` on `PreviewMaskState`, initialized from `applyNameAndAddressMasksDetailed(...).segments` in `createPreviewMaskState`.
   - Exported `updatePreviewTextInState(state, nextText)` and wired `setPreviewText` through it: computes maximal prefix/suffix alignment maximizing preserved spans, shifts surviving spans by length delta, and drops chips whose placeholders were deleted or altered by hand (syncing `enabledIds` and `manualRanges`).
   - Updated `removePreviewChipFromState` to replace the exact `[target.start, target.end)` slice by `chipId` and shift subsequent `chipSpans` rather than scanning for the Nth placeholder.
   - Updated `addManualPrivateRangeToState` to expand partial placeholder overlaps cleanly, reconstruct unmasked `originalSlice` across covered chips, replace `[effectiveStart, effectiveEnd)` with `[private]`, and keep `chipSpans` sorted by text offset.
   - Updated `getRemovablePreviewChips` to derive chips from `chipSpans` in text order (detections before manual `[private]` chips, preserving existing order contract).
   - Added `cancelPreview()` and closed `showPreview` immediately when `handleSendAndAnalyse` is invoked with `overrideText`.

3. **`src/components/layout/PreviewBox.tsx`:**
   - Cleared `selection` when clicking a removable chip (`onRemoveChip`) so stale textarea selection offsets do not persist after unmasking changes text length.

4. **Regression Tests (`src/components/ui2Fixes.regression.test.tsx`):**
   - Added 8 regression tests covering `getRetryAnalysisText` / `"Try AI again"` with cancelled Preview draft, out-of-order `[private]` creation and removal after manual edits, manual deletion/corruption of placeholders, literal `[name]`/`[` typing before existing placeholders, overlapping `Mark private` expansion, and `PreviewBox` markup rendering.
   - Existing test files were left untouched.

---

## Verification

Per the top-level command restriction (`run only the exact commands npm test or npx tsc -b`), only those two commands were executed after the final edits:
- `npm test`: **42 test files passed, 523 tests passed** (41 existing test files / 515 existing tests + 1 new regression file / 8 new tests).
- `npx tsc -b`: **exited 0**.
- Not run due to the top-level command restriction: `npm run lint`, `npm run build`, `npx vitest run api`, `npx vitest run eval`.
