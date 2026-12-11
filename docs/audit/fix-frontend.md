# Frontend Audit Fix Report (`frontend` lane)

## Finding Status

- **`docs/audit/frontend.md` #1 — Toast notifications unstyled / in-flow below footer:** `fixed`
  - Already present in [src/styles/components.css](file:///Users/nandani/Desktop/briefready-fix-frontend/src/styles/components.css#L586-L733) (`.toast-live-region`, `.toast-viewport` fixed bottom-right / mobile bottom-center above `.mobile-action-bar`, `.toast-card` variants, `.is-exiting`, and reduced-motion rules). Verified and covered by [src/components/frontendFixes.regression.test.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/frontendFixes.regression.test.tsx).
- **`docs/audit/frontend.md` #2 — `SummaryStrip` "Copy brief" shows `✓ Copied` on clipboard failure:** `fixed`
  - Updated [src/components/layout/SummaryStrip.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/layout/SummaryStrip.tsx) to await `onCopyPlain` / `onCopyMarkdown` via `executeCopyWithFeedback` and suppress `✓ Copied` feedback whenever the handler returns `false`.
  - Updated [src/App.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/App.tsx) so `handleCopyBrief` returns `Promise<boolean>`, triggers `BriefEditor`'s `externalFallback` (`briefFallback`), and switches `activeTab` to `"brief"` on failure so mobile users immediately see the manual copy box.
- **`docs/audit/frontend.md` #3 — `Ask → Q{n}` links in Evidence do nothing on mobile (`< 768px`):** `fixed`
  - `PointsPane` already accepted `onAskQuestion`; wired `handleAskQuestion` in [src/App.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/App.tsx) to switch `activeTab` to `"questions"` and scroll `#question-${questionNumber}` into view via `requestAnimationFrame` (respecting `prefers-reduced-motion`).
- **`docs/audit/frontend.md` #4 — `ReplyBox` `<input type="text">` strips newlines on pasted replies:** `fixed`
  - Already present in [src/components/ReplyBox.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/ReplyBox.tsx#L67-L86) (`<textarea id="reply-textarea" rows={2}>` with Enter-to-apply when `!e.shiftKey`). Verified with multiline `"1b\n2a\n3c"` regression test in [src/components/frontendFixes.regression.test.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/frontendFixes.regression.test.tsx).
- **`docs/audit/frontend.md` #5 — `SpreadPanel` number inputs snap cleared/partial edits to `"0"` on `preset -> custom`:** `fixed`
  - Already present in [src/components/SpreadPanel.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/SpreadPanel.tsx#L160-L166) (`if (mode !== "custom") { setDrafts({}); }`). Verified in [src/components/frontendFixes.regression.test.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/frontendFixes.regression.test.tsx).
- **`docs/audit/frontend.md` #6 — `useAnalysis` lacks request cancellation and run-sequence guard:** `fixed`
  - Updated [src/hooks/useAnalysis.ts](file:///Users/nandani/Desktop/briefready-fix-frontend/src/hooks/useAnalysis.ts): forwarded `options.signal` in `fetchAnalyseWithRetry` (and stopped retries when aborted), raced `externalSignal` abort inside `fetchAnalyseOnce`, and added `runSeqRef` + `activeControllerRef` across `handleSendAndAnalyse`, `runBakeryDemoAnalysis`, `handleSelectExample`, `restorePreviewSnapshot`, `handleClear`, and unmount cleanup so stale/aborted runs cannot overwrite active loading or result state.
- **`docs/audit/frontend.md` #7 — `ErrorBoundary` "Reload results" cannot recover when results state causes render error:** `fixed`
  - Updated [src/hooks/useBriefState.ts](file:///Users/nandani/Desktop/briefready-fix-frontend/src/hooks/useBriefState.ts) to wrap `runPipeline`, `recomputeFromPoints`, `deriveSpreadInput`, and `estimateSpread` in `try/catch` (exposing `pipelineError`, `clearOverridesAndReplies`, `clearResultsKeepRequest`) so corrupted pipeline state does not crash above `<ErrorBoundary>`.
  - Updated [src/App.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/App.tsx) to mount `<ErrorBoundary>` for `pipelineError` as well and pass a staged `onReset` (`handleResetResultsError`) that clears transient UI/edits first, then overrides/replies, then analysis results while keeping `requestText` safe.
- **`docs/audit/frontend.md` #8 — `DemoTour` Step 2 focus loss and Step 5 unrequested clipboard write:** `fixed`
  - Focus anchoring/restoration during `busy` on Step 2 was already present in [src/components/layout/DemoTour.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/layout/DemoTour.tsx#L325-L366).
  - Removed the programmatic `copyQuestionsBtnRef.current?.click()` on Step 5 in [src/App.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/App.tsx) (and updated the Step 6 tour copy to `"ready to copy"` so the tour highlights `[data-tour="copy-questions"]` without overwriting the user's clipboard or triggering the manual fallback).
- **`docs/audit/frontend.md` #10 — `ResultsLayout` hidden `<details>` trap across resize & tablet `aria-labelledby` / `tabpanel`:** `fixed`
  - Already present in [src/components/layout/ResultsLayout.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/layout/ResultsLayout.tsx#L78-L93) and [src/styles/workspace.css](file:///Users/nandani/Desktop/briefready-fix-frontend/src/styles/workspace.css#L2233-L2256). Verified in [src/components/frontendFixes.regression.test.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/frontendFixes.regression.test.tsx).
- **`docs/audit/api.md` #2 (client-side 429 UX, stale response guards, and timeout/retry interplay):**
  - **429 UX, no retry on `429`, `Retry-After` display, no blind `Try AI again` loop, and `AbortController` / run-sequence guard:** `fixed`
    - [src/hooks/useAnalysis.ts](file:///Users/nandani/Desktop/briefready-fix-frontend/src/hooks/useAnalysis.ts) never retries `429`, parses `Retry-After` (integer seconds or HTTP-date via `parseRetryAfterSeconds`), appends the formatted wait to the error when present, tracks live `rateLimitInfo` (`isRateLimited`) with automatic expiration timer, and guards stale responses with `runSeqRef` + `AbortController`.
    - [src/components/layout/SummaryStrip.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/components/layout/SummaryStrip.tsx) and [src/App.tsx](file:///Users/nandani/Desktop/briefready-fix-frontend/src/App.tsx) show the rate-limit message (including `Retry-After` when present) and disable `"Try AI again"` while `isRateLimited` is active.
  - **Automatic retry after `25_000 ms` client timeout in `fetchAnalyseWithRetry`:** `deferred`
    - Existing test cases in [src/hooks/useAnalysis.test.ts](file:///Users/nandani/Desktop/briefready-fix-frontend/src/hooks/useAnalysis.test.ts#L155-L220) explicitly assert that `fetchAnalyseWithRetry` retries once after a 25s timeout (`aborts after 25s via AbortController, retries once, and falls back on second timeout` and `recovers when retry succeeds after initial 25s timeout`). Per the constraint not to edit or delete existing tests, client-side timeout retry was preserved; server-side `REQUEST_TIMEOUT_MS` / `vercel.json` `maxDuration` alignment is in the `api` lane.

## Verification

- `npm test`: `37` test files passed (`469` tests passed)
- `npm run lint`: exited `0` (existing warnings only, zero errors)
- `npm run build`: `tsc -b && vite build` exited `0`
- `npx tsc -b`: exited `0`
- `npx vitest run api`: `6` test files passed (`56` tests passed)
- `npx vitest run eval`: `2` test files passed (`17` tests passed)
