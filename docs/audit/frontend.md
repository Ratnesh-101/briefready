# Frontend & UX Audit (`src/`)

**Scope:** Read-only audit of `src/` components, hooks, state, persistence, `DemoTour`, `ErrorBoundary`, toasts, `SpreadDrawer`/`SpreadPanel`, theme, styles, keyboard/ARIA accessibility, and mobile/responsive behavior.
**Checks run:** `npm test` (`35` test files, `454` passed), `npx tsc -b` (exit `0`).
**Note on rubric impact:** Findings are ranked by impact on a hackathon judge opening the live site cold (Usability `10`, Technical Depth & Reliability `25`, Progress Against Plan `20`).

---

## Findings (Ranked by Judge Impact)

### 1. [HIGH] Toast notifications are completely unstyled and render in-flow below the footer
- **Where:** `src/components/Toast.tsx:236-267`, `src/main.tsx:3-8`, `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/components.css`, `src/styles/landing.css`, `src/styles/workspace.css`
- **Evidence / Reproduction:**
  - `src/main.tsx:3-8` imports only five stylesheets (`tokens.css`, `base.css`, `components.css`, `landing.css`, `workspace.css`). None of those five files define rules for `.toast-live-region`, `.toast-viewport`, `.toast-card`, `.toast-card--success`, `.toast-card--warning`, `.toast-card--info`, `.toast-icon`, `.toast-message`, `.toast-dismiss`, or `.is-exiting`.
  - When a judge clicks **Copy brief** (`src/App.tsx:410` -> `toast("Copied", { kind: "success" })`) or **Apply reply** (`src/App.tsx:82` -> `toast("Reply applied: ...")`), no floating toast appears in the viewport. Instead, `.toast-live-region` (missing `.sr-only` positioning) and `.toast-viewport` (missing `position: fixed`) render as raw unstyled HTML elements in normal document flow *below* `<footer>` off-screen.
- **Minimal fix:** Add CSS rules in `src/styles/components.css` styling `.toast-live-region` as visually hidden (`sr-only`), `.toast-viewport` as `position: fixed; right: var(--space-4); bottom: var(--space-4); z-index: 80` (with mobile bottom-center offset above `.mobile-action-bar`), and `.toast-card` / `--success` / `--warning` / `.is-exiting` using existing surface, border, shadow, and reduced-motion tokens.

---

### 2. [HIGH] `SummaryStrip` "Copy brief" shows `✓ Copied` even when clipboard permission is denied/unavailable
- **Where:** `src/components/layout/SummaryStrip.tsx:294-297`, `src/components/layout/SummaryStrip.tsx:333-338`, `src/App.tsx:401-414`
- **Evidence / Reproduction:**
  - In `SummaryStrip.tsx:294-297`, clicking the primary **Copy brief** button runs `primaryCopyAction(); triggerCopiedFeedback();` synchronously; the split menu items (`Plain text` / `Markdown`) at `333-338` do the same.
  - Meanwhile, `handleCopyBrief` (`src/App.tsx:401-414`) is `async` and catches `navigator.clipboard.writeText` rejection, setting `statusMessage` to `"Clipboard unavailable — use Copy as plain text in the Verified brief section."` without throwing or returning a boolean.
  - **Reproduction:** Block clipboard permission in the browser, analyse any message, and click **Copy brief** in `SummaryStrip`. The button flips to **`✓ Copied`** for 1.5s while the status banner right above it says **`Clipboard unavailable...`** and nothing was copied. On mobile (`< 768px`) when on `Message`, `Review`, or `Questions`, the directed **Verified brief** fallback button is hidden inside the inactive `Brief` tab (`display: none`).
- **Minimal fix:** Have `onCopyPlain` / `onCopyMarkdown` return `Promise<boolean>` (returning `false` on catch), `await` it in `SummaryStrip` before calling `triggerCopiedFeedback()`, and on mobile either switch `activeTab` to `"brief"` or expose a shared fallback box when clipboard fails.

---

### 3. [HIGH] `Ask → Q{n}` links in Evidence do nothing on mobile (`< 768px`)
- **Where:** `src/components/PointsPane.tsx:131-135`, `src/components/PointsPane.tsx:303-310`, `src/components/layout/ResultsLayout.tsx:139-145`, `src/styles/workspace.css:2312-2314`
- **Evidence / Reproduction:**
  - `PointsPane.tsx:132` and `305` render plain fragment links `<a href={`#question-${qNum}`} className="ask-question-link">Ask → Q{qNum}</a>` with no `onClick` handler.
  - At `< 768px`, `ResultsLayout.tsx:142` sets `data-panel-hidden={activeTab !== "questions" ? "true" : "false"}` on `#panel-questions`, and `workspace.css:2312-2314` sets `.results-panel[data-panel-hidden="true"] { display: none; }`.
  - **Reproduction:** Open results on a phone viewport (`< 768px`), open the **Review** tab, and tap **`Ask → Q1`** under **Missing decisions** or an unclear point. The URL hash updates to `#question-1`, but `#panel-questions` stays `display: none` and the user stays on the **Review** tab with no visible jump or question shown.
- **Minimal fix:** Pass an `onAskQuestion?: (questionNumber: number) => void` callback from `App.tsx` -> `PointsPane` that switches `activeTab` to `"questions"` and, after render (e.g. `requestAnimationFrame`), scrolls `#question-${questionNumber}` into view.

---

### 4. [HIGH] `ReplyBox` uses `<input type="text">`, stripping newlines from pasted multiline WhatsApp replies
- **Where:** `src/components/ReplyBox.tsx:67-85`, `src/core/replyparser.ts:92-93`
- **Evidence / Reproduction:**
  - `README.md:113` and `docs/SUBMISSION.md:30` explicitly list multiline replies (`1b\n2a`) as supported.
  - However, `ReplyBox.tsx:67-70` renders `<input id="reply-textarea" type="text" ... />`. Per HTML value sanitization for `<input type="text">`, pasting multiline text strips `\r` and `\n`.
  - **Reproduction:** Copy a multiline WhatsApp reply `"1b\n2a\n3c"` and paste it into the **Client reply** input. The browser strips newlines into `"1b2a3c"`. Clicking **Apply reply** passes `"1b2a3c"` to `parseReply()`, where `NUMBERED_ANSWER_REGEX` (`src/core/replyparser.ts:93`) requires non-alphanumeric boundaries (`(?<![a-zA-Z0-9...])` / `(?![a-zA-Z0-9])`). It matches 0 answers and outputs **`Applied 0 answers, 1 still open`** (`"1b2a3c" — no answer found`).
- **Minimal fix:** Replace `<input id="reply-textarea" type="text">` with `<textarea id="reply-textarea" rows={2}>`, preserving Enter-to-apply when `!e.shiftKey` (or `Ctrl/Cmd+Enter`) while allowing pasted newlines.

---

### 5. [HIGH] `SpreadPanel` number inputs snap cleared/partial edits to `"0"` when switching from a preset
- **Where:** `src/components/SpreadPanel.tsx:62-71`, `src/components/SpreadPanel.tsx:161-163`, `src/components/SpreadPanel.tsx:199-202`, `src/hooks/useBriefState.ts:377-380`
- **Evidence / Reproduction:**
  - `SpreadPanel` keeps raw string drafts in `drafts` while editing so empty/partial numbers aren't overwritten until blur (`SpreadPanel.tsx:378-379`).
  - However, `SpreadPanel.tsx:161-163` clears `drafts` whenever `mode` changes (`useEffect(() => { setDrafts({}); }, [mode]);`), and editing any rate calls `onChangeRates` -> `handleChangeSpreadRates` (`useBriefState.ts:377-380`), which changes `mode` from `"student"` / `"mid"` / `"studio"` to `"custom"`.
  - **Reproduction:** Open **Your estimate**, select **Mid-level**, select the value in **Setup (days)** (`0.75`), and press Backspace to clear it (e.g. before typing `2`). `withUpdatedField(..., "")` sets `setupDays: 0`, `mode` changes from `"mid"` to `"custom"`, `useEffect` wipes `drafts` to `{}`, and the input immediately snaps to `"0"` mid-typing (next keystroke `2` produces `"02"` or `"20"`). Typing `"."` before `".5"` likewise snaps to `"0"`.
- **Minimal fix:** Only clear `drafts` when the user explicitly selects a preset (`"off" | "student" | "mid" | "studio"`), not on the automatic transition into `"custom"`.

---

### 6. [MED] `useAnalysis` has no request cancellation or run-sequence guard across retries, clears, and aborted demo runs
- **Where:** `src/hooks/useAnalysis.ts:449-475`, `src/hooks/useAnalysis.ts:604-654`, `src/hooks/useAnalysis.ts:711-716`, `src/hooks/useAnalysis.ts:763-773`
- **Evidence / Reproduction:**
  - `fetchAnalyseWithRetry` (`useAnalysis.ts:449-475`) accepts `options: FetchAnalyseOptions` (which defines `signal?: AbortSignal` at line 289), but line 463 calls `fetchAnalyseOnce(requestText, fetchImpl, timeoutMs)` without passing `options.signal`.
  - `handleSendAndAnalyse` (`604-654`) has neither a synchronous `inFlightRef` guard against rapid double-triggering before state commits, nor an `AbortController` / monotonic `requestIdRef`.
  - `handleClear` (`763-773`) does not abort any active `/api/analyse` request or invalidate pending promises.
  - `runBakeryDemoAnalysis` (`711-716`), when aborted, unconditionally executes `setIsLoading(false); setStillWorking(false); setProgressStage("idle");` without checking whether a newer analysis has already started.
  - **Reproduction:** Start the 60s demo tour to Step 2 while `/api/analyse` is slow, press `Escape` (Skip), and immediately start a normal analysis before the aborted promise settles (or double-trigger `handleSendAndAnalyse` within the same frame): the settling aborted run resets `isLoading` to `false` and `progressStage` to `"idle"` mid-flight, or two concurrent `/api/analyse` runs race and apply stale results.
- **Minimal fix:** Maintain `activeControllerRef` + `runSeqRef` in `useAnalysis`: forward `options.signal` in `fetchAnalyseWithRetry`, abort prior runs on `handleClear` / `handleStartDemo` / new `handleSendAndAnalyse`, and gate all state updates (`setIsLoading`, `onApplyAnalysis`, `setProgressStage`) on `seq === runSeqRef.current`.

---

### 7. [MED] `ErrorBoundary` "Reload results" cannot recover when results state causes the render error
- **Where:** `src/App.tsx:57`, `src/App.tsx:486`, `src/components/layout/ErrorBoundary.tsx:34-60`
- **Evidence / Reproduction:**
  - `src/App.tsx:486` mounts `<ErrorBoundary key={analysedText}>` with **no `onReset` prop**.
  - Inside `ErrorBoundary.tsx:34-37`, clicking **Reload results** calls `this.setState({ hasError: false }); this.props.onReset?.();`. Without `onReset`, React immediately re-renders the exact same children with the exact same `computedResult`, `briefEdits`, `labelOverrides`, `replyPoints`, and `activeTab`, throwing the same error again in a loop.
  - Furthermore, `useBriefState` runs `runPipeline`, `recomputeFromPoints`, `deriveSpreadInput`, and `estimateSpread` at `src/App.tsx:57` *above* `<ErrorBoundary>`, so any exception from corrupted persisted data or pipeline state crashes the entire page instead of hitting `ErrorBoundary`.
- **Minimal fix:** Pass an `onReset` handler to `<ErrorBoundary>` that clears transient UI/edit state (`brief.handleResetBriefEdits()`, `setActiveTab("original")`, `setDrawerOpen(false)`, or resets the workspace via `analysis.handleClear()` if it still fails) so **Reload results** actually restores a working view.

---

### 8. [MED] `DemoTour` loses keyboard focus during Step 2 (`Analysing…`) and silently triggers clipboard write on Step 5
- **Where:** `src/components/layout/DemoTour.tsx:459-472`, `src/App.tsx:293-295`, `src/components/QuestionsView.tsx:41-58`
- **Evidence / Reproduction:**
  - **Focus loss on Step 2:** Using keyboard-only navigation, press `Enter` on **Next** at Step 1 to enter Step 2. While `/api/analyse` runs, `busy` is `true` (`App.tsx:589`), disabling both **Back** (`DemoTour.tsx:459`) and the focused **Next** button (`DemoTour.tsx:468`). Disabling the active button drops `document.activeElement` to `document.body`, and focus is never restored back to **Next** (or the dialog) when `busy` returns to `false`.
  - **Unrequested clipboard write on Step 5:** Advancing from Step 4 to Step 5 runs `copyQuestionsBtnRef.current?.click()` (`App.tsx:294`). On browsers/contexts where `navigator.clipboard.writeText` rejects without direct permission or user gesture on that button, `QuestionsView` opens the **Copy manually** fallback textarea and announces `"Clipboard unavailable..."` during the guided tour; when it succeeds, it overwrites the user's clipboard without asking.
- **Minimal fix:** Move focus to `dialogRef.current` (or `skipButtonRef`) when `busy` disables `nextButtonRef` and restore focus to `nextButtonRef` when `busy` clears; in Step 5, either highlight `[data-tour="copy-questions"]` without auto-clicking or pass a tour-only visual feedback flag rather than calling `navigator.clipboard.writeText` programmatically.

---

### 9. [MED] `Try AI again` sends unsubmitted `previewText` instead of `analysedText` after opening and cancelling Preview
- **Where:** `src/App.tsx:97-98`, `src/hooks/useAnalysis.ts:562-579`
- **Evidence / Reproduction:**
  - `App.tsx:97-98` computes:
    `const retryText = analysedText && analysis.previewText.trim().length > 0 ? analysis.previewText : (analysedText ?? "");`
  - **Reproduction:** Analyse Request A in rules-only mode (`aiAvailable === false`). Click **Edit request**, paste Request B (or click an example chip), click **Analyse message** (which sets `analysis.previewText` to masked Request B), then click **Edit** in `PreviewBox` (`setShowPreview(false)` — note `previewText` is NOT cleared). Now click **Try AI again** in `SummaryStrip`. Because `analysis.previewText` is non-empty, `retryText` sends **Request B** instead of retrying **Request A**.
- **Minimal fix:** Use `analysedText ?? ""` for `retryText` (since `analysedText` already holds the exact masked text that was previously analysed per `useAnalysis.ts:647-648`), or clear `previewText` when cancelling preview.

---

### 10. [MED] `ResultsLayout` can trap `Client message` hidden across viewport resize and breaks `aria-labelledby` on tablets
- **Where:** `src/components/layout/ResultsLayout.tsx:95-146`, `src/styles/workspace.css:2135-2137`, `src/styles/workspace.css:2238-2240`
- **Evidence / Reproduction:**
  - **Collapsed `<details>` trap (`768–1279px` -> `>= 1280px`):** At `768–1279px`, `<details className="results-source-details">` renders a clickable `<summary>Client message</summary>`. If a user collapses it (`sourceOpen === false`) and then widens/rotates the window to `>= 1280px`, `.results-source-summary` becomes `display: none` (`workspace.css:2135-2137`) while `<details>` keeps `open={false}` — hiding the entire **Client message** column with no control to reopen it.
  - **Broken `aria-labelledby` (`768–1279px`):** `workspace.css:2238-2240` hides `.original-pane .pane-header:not(:has(.original-clear-btn))` with `display: none`, hiding `<h2 id="original-heading">` while `<section className="card pane original-pane" aria-labelledby="original-heading">` (`OriginalPane.tsx:134`) still references it.
  - **Dangling `role="tabpanel"` (`>= 768px`):** `ResultsLayout.tsx:107, 119, 129, 140` always sets `role="tabpanel"` and `aria-labelledby="tab-..."` even at `>= 768px` where `.results-tabs` (`role="tablist"`) is `display: none`.
- **Minimal fix:** Force `.results-source-details:not([open]) > #panel-original { display: block; }` at `@media (min-width: 1280px)` (or keep `sourceOpen` open above `1279px` via `matchMedia`), visually hide `#original-heading` with `.sr-only`-equivalent rules instead of `display: none`, and only apply `role="tabpanel"` / `aria-labelledby` when mobile tabs are active.

---

### 11. [LOW] Focus drops to `document.body` after unmasking a `PreviewBox` chip or submitting an override reason
- **Where:** `src/components/layout/PreviewBox.tsx:176-188`, `src/components/PointsPane.tsx:313-342`
- **Evidence / Reproduction:**
  - Clicking a removable chip (`PreviewBox.tsx:182-187`) removes that `<button>` from DOM immediately via `onRemoveChip(chip.id)` without transferring focus to the next chip or `#textarea`.
  - Submitting the **Why?** override reason form (`PointsPane.tsx:316-319`, **Done** button) sets `editingReasonId` to `null` and unmounts the form while the **Done** button holds focus, dropping focus to `document.body`.
- **Minimal fix:** Move focus cleanly to the next chip / preview textarea after removing a chip, and to the card's **Edit reason** / **Change label** button on form submit.

---

### 12. [LOW] `BriefEditor` manual-copy fallback text goes stale on edits or `v1`/`v2` switches
- **Where:** `src/components/BriefEditor.tsx:95-124`, `src/components/BriefEditor.tsx:150-165`, `src/components/BriefEditor.tsx:222-235`
- **Evidence / Reproduction:**
  - When clipboard copy fails in `BriefEditor`, `setFallbackText(content)` stores a static string snapshot in state (`BriefEditor.tsx:119`). Unlike `QuestionsView` (which binds `<textarea value={message} />` directly), `BriefEditor` never updates or clears `fallbackText` when the user edits a brief line (`onEditLine`) or toggles **Show v1** / **Show v2** (`onChangeBriefVersion`), leaving stale brief text in `#brief-copy-fallback`.
- **Minimal fix:** Store a boolean (`showFallback: "plain" | "markdown" | null`) instead of a static string snapshot and derive the textarea `value` from `displayedBrief`.

---

### 13. [LOW] Minor UX, state, and edge-case rough edges
- **`SummaryStrip` menu keyboard/focus behavior (`src/components/layout/SummaryStrip.tsx:310, 331`):** Opening the **Copy brief options** menu by mouse click leaves focus on the toggle button while `menuOpen` is `true`, and `menuitem` buttons have `tabIndex={-1}`, so pressing `Tab` skips the menu and leaves it open until the next `mousedown`.
- **`useAnalysis` progress stage batching (`src/hooks/useAnalysis.ts:622-624, 698-700`):** `setProgressStage("masked")`, `setProgressStage("rules")`, and `setProgressStage("ai")` run synchronously in one call, so React batches them and `LoadingProgress` never renders the `Masked` or `Rules checked` active stages.
- **`PreviewBox` short-name expansion over `6000` chars (`src/hooks/useAnalysis.ts:280, 573, 606`):** A valid `5995`-char message containing two 2-char names (e.g. `Li` -> `[name]`) grows past `MAX_REQUEST_CHARS` (`6000`), causing `Send and analyse` to reject an input that just passed `Analyse message`.
- **`PreviewBox` manual-edit chip index drift (`src/hooks/useAnalysis.ts:148-183`):** After manually deleting one `[name]`/`[private]` placeholder inside the `PreviewBox` textarea, clicking an unmask chip uses the pre-edit occurrence index (`occIdx`) and can fail to restore text or restore the wrong occurrence while removing the chip.
- **`localStorage` write errors silently ignored (`src/state/persistence.ts:217-223`):** `savePersistedState` swallows `QuotaExceededError` / restricted-storage exceptions without surfacing a subtle non-blocking notice that drafts won't survive refresh.
- **Selecting `Client reply` point shows `Clear highlight` with no highlight (`src/components/PointsPane.tsx:211-216`, `src/components/OriginalPane.tsx:140-149`):** Clicking a `Client reply` point (`spans: []`) marks it selected and reveals `Clear highlight` + `Selected` legend item even though zero spans exist in `OriginalPane`.
- **Dead workflow stepper / unused props (`src/App.tsx:92, 434, 498`, `src/components/layout/SiteHeader.tsx:102-129`, `src/components/layout/SummaryStrip.tsx:37`):** `SiteHeader` receives `resultsVisible={false}` unconditionally (rendering `.header-steps-nav` unreachable dead code), and `onEditRequest` passed to `SummaryStrip` is unused.

---

## Top 5 Priorities to Fix Before Judging

1. **Add missing Toast CSS (`src/styles/components.css`)** — Currently `toast-live-region` and `toast-viewport` render unstyled below the footer (`#1`).
2. **Fix `SummaryStrip` false `✓ Copied` feedback on clipboard failure (`SummaryStrip.tsx`, `App.tsx`)** — Await copy success before flipping the button to `Copied` and handle mobile fallback cleanly (`#2`).
3. **Wire `Ask → Q{n}` links to switch tabs on `< 768px` mobile (`PointsPane.tsx`, `App.tsx`)** — Tapping `Ask → Q1` on a phone currently fails silently (`#3`).
4. **Replace `ReplyBox`'s `<input type="text">` with `<textarea>` (`ReplyBox.tsx`)** — Prevents browsers from stripping `\n` on pasted multiline WhatsApp replies like `1b\n2a\n3c` (`#4`).
5. **Prevent `SpreadPanel` draft wipe on `preset -> custom` transition + add `AbortController`/run-ID guard to `useAnalysis` + `onReset` to `ErrorBoundary` (`SpreadPanel.tsx`, `useAnalysis.ts`, `App.tsx`)** — Fixes mid-typing `"0"` snap in custom rate inputs (`#5`), async race conditions (`#6`), and unrecoverable error-boundary loops (`#7`).
