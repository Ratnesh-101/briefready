# BriefReady — Hackathon Judge Audit (Usability Lens)

**Event:** TryHackingMe Round 2 — The Build  
**Target:** BriefReady (`https://briefready-flame.vercel.app`, live build `a235a28 - 2026-12-11`)  
**Scope & Verification:** Read-only audit of recorded live judge sessions (`docs/audit/_judge/desktop-light.json`, `phone-dark.json`, `safari-iphone.json`, `adversarial.json`), screenshots (`docs/screenshots/01`–`08`), docs (`README.md`, `docs/SUBMISSION.md`, `CHANGES.md`, `docs/ARCHITECTURE.md`, `docs/QA_REPORT.md`, `eval/*.md`), and source (`src/`, `index.html`). Local checks run on HEAD: `npm test` (**45** files, **531** tests passed) and `npx tsc -b` (exit `0`).

---

## First Impression

Opening BriefReady cold feels refreshing compared to typical "AI wrapper" hackathon entries: the landing hero is crisp, fast to scan, free of horizontal overflow (`overflowX: false` across all desktop, phone, dark, and Safari-iPhone captures), and communicates a genuinely clever core idea—*"AI proposes · code verifies"*—within five seconds. On desktop, the 3-column workspace (`Client message` | `Evidence` + `Verified brief` | `Message to the client` + `Client reply`) makes the verification loop immediately tangible.

However, the moment you step off the desktop happy path—onto a phone, into an empty submit, into a second request, or through the guided demo tour—the polish cracks in ways a real judge will immediately notice: mobile users hit a dead end trying to paste a client reply, automated accessibility flags **15 `color-contrast` violations** on desktop light mode, the live AI call takes **7.3–9.4 seconds** (tripping the demo tour's 8-second fallback), and the 60-second tour's final sample-reply claim directly contradicts what the app actually prints.

---

## Rubric Scorecard

| Rubric Criterion | Score | Max | One-Sentence Justification |
| --- | ---: | ---: | --- |
| **Technical depth and reliability** | **21** | **25** | Deterministic quote grounding, exclusion/hedge/conflict checks, strict reply parsing, `531/531` passing tests, and `0` `Invented-Confirmed` across 60 Study D and 15 live runs are genuinely strong, tempered by 7.3–9.4s latency, `66.7%` live cross-run stability (`eval/live-results.md`), and `7` of `20` non-website Study D stimuli hitting website/INR assumptions. |
| **Usability** | **6** | **10** | Clean visual hierarchy and zero horizontal overflow are undercut by `15` light-mode `color-contrast` axe violations, a phone tab layout that hides `Client reply` out of reach during mobile flows, a dead disabled primary CTA on empty input, sub-16px iOS form inputs, and a factual mismatch in the demo tour's sample reply. |
| **Progress against the plan** | **17** | **20** | All core features and Round 2 improvements (PII + Indian ID/name/address masking, rules-only fallback, Hinglish exclusions, reply parser v2, private Scope Spread drawer, 60s demo tour, and extensive evals) are implemented and verified, though minor doc/screenshot drift and unupdated live-eval figures remain. |
| **Total** | **44** | **55** | — |

---

## Concrete Problems a Judge Would Hit

### 1. Mobile & Safari-iPhone users cannot find or reach `Client reply` from the initial Results screen
- **Evidence:** `docs/audit/_judge/phone-dark.json:34-37` (`step: "reply"`) and `docs/audit/_judge/safari-iphone.json:34-37` (`step: "reply"`) both failed with `Locator.fill: Timeout 30000ms exceeded` waiting for `get_by_role("textbox", name=/repl/i)`. Look at `src/App.tsx:67`, `src/components/layout/ResultsLayout.tsx:155-189`, and `src/styles/workspace.css:2323-2325`: below `768px`, the default active tab is `Message` (`"original"`), and `Review`, `Brief`, and `Questions` (where `ReplyBox` lives) are hidden with `display: none` (`data-panel-hidden="true"`). Meanwhile, `MobileActionBar` (`src/App.tsx:693-698`) only shows `"Send questions"` (which switches to `Questions`) and never exposes a `"Paste reply"` cue until you are already on the `Questions` tab.
- **Severity:** **High** (core workflow step breaks on phone personas)
- **Minimal fix:** Rename the 4th mobile tab from `"Questions"` to `"Ask & Reply"` (or add a quick `"Paste client reply"` button in `SummaryStrip` / `PointsPane` that switches `activeTab` to `"questions"` and focuses `#reply-textarea`), and avoid starting mobile judges on the raw `Message` tab when `Review` (`"points"`) shows the actual analysis immediately.

### 2. Desktop light mode triggers 15 `color-contrast` accessibility violations
- **Evidence:** `docs/audit/_judge/desktop-light.json:45-50` reports `"axe": [["color-contrast", 15]]`. In CSS, several text-bearing states reduce opacity or use low-contrast token pairings: `.btn:disabled { opacity: 0.5 }` (`src/styles/components.css:43-48`), `.point-card-superseded { opacity: 0.68 }` (`src/styles/workspace.css:1756-1759`), `.reply-sample-link:disabled { color: var(--text-subtle); opacity: 0.6 }` (`src/styles/workspace.css:2861-2866`), and `--text-subtle: #71717A` (`src/styles/tokens.css:12`) used on `--bg-subtle: #FAFAFA` / `--surface: #FFFFFF` for helper copy, placeholders, `.site-footer`, and `.request-compact-label` (`src/styles/landing.css:985,1102,1573`). (Note: `phone-dark.json` and `safari-iphone.json` reported `axe: []`, though both aborted at `step: "reply"`.)
- **Severity:** **High** (automated a11y failure on the primary desktop light experience)
- **Minimal fix:** Remove `opacity` dimming on `.point-card-superseded`, `.reply-sample-link:disabled`, and text-heavy disabled buttons in favor of solid accessible token colors; darken `--text-subtle` in `:root` from `#71717A` to `#595962` (and verify `--brand` on `--brand-soft` and badge text/bg pairs pass WCAG AA 4.5:1 via axe in CI).

### 3. Empty submit is a silent dead end, and running a second request hits a confusing compact-mode wall
- **Evidence:** `docs/audit/_judge/adversarial.json:10-13` (`step: "empty"`) timed out waiting to click `Analyse message` because `src/components/layout/RequestInput.tsx:193` sets `disabled={disabled || isEmpty}`. That makes the explicit empty error message in `src/hooks/useAnalysis.ts:861` (`"Please paste a client request or choose an example first."`) unreachable from the button. In addition, steps `hinglish`, `injection`, and `huge` in `adversarial.json:38-50` all timed out after `pii-after` collapsed the input into `.request-compact` (`RequestInput.tsx:84-109`), where only `Edit request` is shown and no `"New request"` / `"Clear"` button exists without first expanding the form.
- **Severity:** **High** (confusing empty state and multi-message workflow friction)
- **Minimal fix:** Allow clicking `Analyse message` when empty (only pass `disabled={disabled}`) so `validateRequestInput` shows the inline `role="alert"` prompt, and add a secondary `"New request"` button next to `"Edit request"` in `.request-compact` (`RequestInput.tsx:90-106`).

### 4. Two-step Preview inside the prompt card stacks duplicate primary buttons and disabled textareas
- **Evidence:** Selecting an example (`desktop-light.json:11-15`, `phone-dark.json:11-15`, `safari-iphone.json:11-15`) or clicking `Analyse message` does not analyse—it embeds `PreviewBox` inside `.prompt-card-slot` (`src/App.tsx:546-563`, `RequestInput.tsx:201`). When open, the original `request-textarea` stays mounted above it disabled (`RequestInput.tsx:149`), its `Analyse message` primary button stays enabled right above `Send and analyse` (`RequestInput.tsx:190-197`), and `PreviewBox.tsx:228-233` renders `"Click a chip to unmask a false positive, or select text above and click Mark private."` even when `"No personal info found"` (`activeChips.length === 0`).
- **Severity:** **Medium-High** (first-60-seconds cognitive friction)
- **Minimal fix:** When `showPreview` is `true`, hide (or replace) the upper `Analyse message` button so `Send and analyse` is the sole primary CTA, label the initial button `"Preview & mask"` (or auto-label `"Review masked text"`), and hide `"Click a chip to unmask a false positive"` when `activeChips.length === 0`.

### 5. Demo Tour Step 7 contradicts actual output, and Step 3 routinely hits the 8s fallback timeout
- **Evidence:**
  1. In `src/App.tsx:43,198`, the 60-second tour defines `DEMO_SAMPLE_REPLY = "1b 2b 3a 4b 5b 6b"` and tells the judge: *"Applying the sample reply '1b 2b 3a 4b 5b 6b' parses all 6 clean answers strictly without guessing."* Yet on the live Bakery analysis (`desktop-light.json:25,37` and `docs/screenshots/04-reply-applied-v2-desktop.png`), `Deadline` (`15 Jan`) is already confirmed, so only **5** questions exist—meaning `"6b"` is rejected (`"6b" question number out of range`, `"Applied 5 answers, 1 still open"`).
  2. Furthermore, `handleDemoNext` (`src/App.tsx:315-320`) calls `setReplyText` and `handleApplyReply` simultaneously, which immediately clears `replyText` (`useBriefState.ts:409`), so the user never sees `"1b 2b 3a 4b 5b 6b"` inside the reply box during Step 7.
  3. `DEMO_LIVE_TIMEOUT_MS` is `8_000` ms (`src/demo/bakeryRecorded.ts:4`), while live `/api/analyse` calls measured **7.3s** (`safari-iphone.json:41`), **8.4s** (`desktop-light.json:43`), and **9.4s** (`phone-dark.json:41`). Two of the three live runs exceed 8s, causing Step 3 to abort the live call and display `"Recorded response - used because the live call was slow"`.
  4. Once any results exist, the `"Watch a 60-second demo"` button disappears (`src/App.tsx:542`: `!resultsVisible`), so a judge who clicks an example chip first cannot launch the tour without clearing or reloading.
- **Severity:** **High** (broken claim inside the guided tour itself)
- **Minimal fix:** Generate Step 7's description dynamically from `brief.replyFeedback` (e.g., `${appliedCount} answered, ${unresolved.length} open`) or slice `DEMO_SAMPLE_REPLY` to match `brief.activeQuestions.length`; pre-fill `replyText` in Step 6/7 before applying on `Next`; bump `DEMO_LIVE_TIMEOUT_MS` to `12_000` ms (or clearly pre-note that live AI takes ~8–10s).

### 6. Live PII leak in compact request bar + `[name]`/`[phone]` placeholders pollute `Evidence`
- **Evidence:**
  1. In `docs/audit/_judge/adversarial.json:35` (`step: "pii-after"` on live build `a235a28`), the collapsed top bar reads verbatim: `REQUEST Hi, I'm Priya Sharma, 12 MG Road, Pune 411001. Call 9876543210 or priya@example.com. Need a bak…` — exposing full unmasked PII at the top of the workspace! (In HEAD, `src/components/layout/RequestInput.tsx:94` now wraps this in `maskAllPersonalInfo(value)`, meaning the live Vercel deployment is behind HEAD.)
  2. Even with masking active (`adversarial.json:35`), the AI extracted two placeholder sentences as points in `Evidence`: `Other / Unclear: name — "Hi, I'm [name], [address]."` and `Other / Unclear: phone — "Call [phone] or [email]."` (`Reason: marked unclear by AI`), which then pollute `Open questions` in the `Verified brief`.
- **Severity:** **Medium-High** (privacy regression on live build + noisy UX)
- **Minimal fix:** Redeploy HEAD so `maskAllPersonalInfo(value)` masks the compact `REQUEST` bar (and avoid storing raw unmasked PII in `localStorage` under `briefready:state:v1` once analysed, or add a clear `"Clear saved draft"` control); instruct `api/_lib/prompt.ts` (and filter in `verifier.ts`) to ignore `other` points whose `value` is merely a mask token (`name`, `phone`, `email`, `address`).

### 7. Confusing count/status mismatches between `SummaryStrip`, `Evidence`, `Brief`, and `Questions`
- **Evidence:**
  - In `desktop-light.json:25`, `SummaryStrip` reports `Confirmed 2 | Unclear 3 | Missing 5 | Vague 3` (10 checklist buckets), while `Evidence` directly beneath it says `9 point(s)` containing **4** green `Confirmed` cards (`website`, `menu`, `order cakes`, `15 Jan`, plus `menu` extracted twice under both `Who provides the content` and `Features`). Meanwhile `Verified brief` (`docs/screenshots/02-results-light-desktop.png`) lists `order cakes` under **Confirmed requirements**, yet marks `[ ] Features (e.g. orders, payments): To be confirmed` in **Deliverables checklist** because `blog` (`Hedged`) dragged `Features` to `Unclear`.
  - Also in `desktop-light.json:25`, the excluded item reads `Features (e.g. orders, payments) / Excluded / mobile app / "No need for a mobile app." / Reason: marked unclear by AI / Ask → Q2`, pairing an explicit exclusion with an `"Ask → Q2"` link and `"marked unclear by AI"` fallback wording (`PointsPane.tsx:177-184`).
  - `BriefEditor` (`src/core/brief.ts:124-127`) includes `Your terms` lines `"Payment terms: add to your quote"` and `"Maintenance: add to your quote"`, which are copied verbatim into the client brief if the user clicks `Copy brief` without expanding `Your terms`.
  - `ReplyBox` (`src/components/ReplyBox.tsx:17`) hardcodes `SAMPLE_REPLY = "1b 2b 3a 4b 5b 6b"`, which triggers an unresolved error whenever there are 5 questions (`desktop-light.json:37`).
- **Severity:** **Medium** (judge confusion when reading the numbers)
- **Minimal fix:** Add a micro-caption on `SummaryStrip` (`"10-item checklist"` vs `"Extracted quotes"` in `Evidence`); suppress `Ask → Q{n}` and `"marked unclear by AI"` on `subLabel === "excluded"` points (`PointsPane.tsx:178,192`); generate `SAMPLE_REPLY` dynamically from `questions.length`; and exclude `Your terms` reminder lines from `briefToPlainText`/`briefToMarkdown` unless edited.

### 8. Safari-iPhone & Phone CSS: sub-16px inputs trigger iOS auto-zoom, sticky header clips scrolled bar, and duplicate copy feedback
- **Evidence:**
  - `src/styles/base.css:215`, `src/styles/landing.css:36,58,244,329,915,1281`, and `src/styles/workspace.css:304,1086,2597,2651,2827` set `13px–15px` font size on `<input>` and `<textarea>` elements, which causes iOS Safari (`safari-iphone`) to auto-zoom the viewport on focus.
  - `docs/screenshots/07-results-light-phone.png` shows the translucent sticky `.site-header` partially overlapping the `.request-compact` card on scroll.
  - `safari-iphone.json:31` and `phone-dark.json:31` (`step: "copy"`) show **three** simultaneous copy signals (`StatusRegion` banner pushing layout down above `SummaryStrip`, button text `"Copied"`, and `Toast` `"Copied"`), and `MobileActionBar` (`src/App.tsx:508-513,695-696`) stays enabled on `Questions` saying `"Apply reply"` even when `replyText` is empty and `ReplyBox`'s own `"Apply reply"` button is `disabled`.
  - In `PreviewBox.tsx:221-223`, `syncSelection` listens to `onSelect`, `onKeyUp`, and `onMouseUp`, missing `onTouchEnd` on touch devices.
- **Severity:** **Medium**
- **Minimal fix:** Set `font-size: 16px` on form inputs/textareas below `768px` (at least on `.request-textarea`, `.preview-textarea`, `.reply-input`, `.spread-rate-input`, `.override-reason-input`); remove the redundant `StatusRegion` copy message when `toast()` already fires; disable `MobileActionBar` when `activeTab === "questions" && replyText.trim().length === 0` (or label it `"Paste reply"` when empty); and add `onTouchEnd={syncSelection}` to `PreviewBox`.

### 9. Keyboard & Accessibility polish gaps (`PointsPane`, `OriginalPane`, `QuestionsView`, `LoadingProgress`, `index.html`)
- **Evidence:**
  - `src/components/PointsPane.tsx:291-302`: `"Change label"` has visible text `"Change label"` but `aria-label="Mark as Unclear"` / `"Mark as Confirmed"` (mismatch for speech-recognition users); the `Why?` inline form (`PointsPane.tsx:330-359`) lacks Escape-to-close.
  - `src/components/marks.tsx:139-150` & `src/components/OriginalPane.tsx:171-186`: Interactive `<mark role="button" tabIndex={0}>` spans lack `aria-pressed` and create multiple consecutive tab stops when a quote overlaps a vague term.
  - `src/components/QuestionsView.tsx:108`: `.wa-bubble-outgoing` keeps `tabIndex={0}` even below `1280px` where it is not a scrollable container (`src/styles/workspace.css:2789`).
  - `src/hooks/useAnalysis.ts:923-925`: `setProgressStage("masked"); setProgressStage("rules"); setProgressStage("ai");` executes synchronously in one batch, skipping the first two progress states visually and offering no `"Cancel"` button during the 7–9.4s AI wait.
  - `index.html:8`: `<title>briefready</title>` is lowercase.
- **Severity:** **Low-Medium**
- **Minimal fix:** Keep accessible name aligned with visible text (e.g. `title="Mark as Unclear"` without overriding `"Change label"`), add `aria-pressed` on `<mark>`, omit `tabIndex={0}` on `.wa-bubble-outgoing` when not overflowing, add a `Cancel` button in `LoadingProgress`, and capitalize `<title>BriefReady</title>`.

### 10. Documentation, Screenshot & Repo-vs-Live Contradictions
- **Evidence:**
  - **Test count mismatch:** `README.md:183` and `docs/SUBMISSION.md:173` state **391** tests; `npm test` actually passes **531** tests across **45** files.
  - **Live stability & Study D figure drift:** `README.md:208-237` and `docs/SUBMISSION.md:111,134-147` cite **74.2%** mean stability (`4.2/10` checklist covered), whereas `eval/live-results.md:16,30` (`2026-12-11`) records **66.7%** mean stability (`4.4/10` checklist covered). Similarly, `eval/study-d-results.md:20-21` (`2026-12-11T12:47:54Z`) shows `5.18` questions/req and `0.43` downgrades/req, while `README.md:246-247` and `eval/study-d-comparison.md:31-33` quote `5.15` and `0.75` from an earlier `06:32:15Z` run. `CHANGES.md:41` also claims `eval/results.md` says `Live stability: not run (no key)`, which no longer exists in `eval/results.md`.
  - **Live trust copy & screenshots:** Live build `a235a28` (`desktop-light.json:7`) says `"Nothing stored"` in the trust row (contradicting `localStorage` persistence of drafts/results), while `docs/SUBMISSION.md` / `README.md` screenshots (`01`, `08`) predate name/address masking and `"Watch a 60-second demo"`.
- **Severity:** **Low-Medium** (credibility hit with detail-oriented judges)
- **Minimal fix:** Redeploy HEAD to Vercel, refresh `docs/screenshots/`, and sync `README.md`, `docs/SUBMISSION.md`, `CHANGES.md`, and `eval/study-d-comparison.md` to the exact `531` test count and latest `eval/live-results.md` / `eval/study-d-results.md` numbers.

---

## Top-5 Fix List (Ordered by Score Impact)

1. **Fix mobile `Questions / Reply` discoverability & navigation (`ResultsLayout.tsx`, `MobileActionBar.tsx`, `App.tsx`)**  
   *Impact (+Usability, +Reliability):* Fixes the hard `30s` failure on both `phone-dark` and `safari-iphone` `reply` steps. Default mobile results to `Review` (or add a direct `"Ask & Reply"` tab label + `"Paste reply"` jump action), and sync `MobileActionBar` disabled/action state with `ReplyBox`.

2. **Fix all 15 `color-contrast` axe violations in light mode (`tokens.css`, `components.css`, `workspace.css`)**  
   *Impact (+Usability, +Technical/A11y):* Eliminates the only automated axe failures (`15` violations in `desktop-light.json`) by replacing opacity-based dimming (`.btn:disabled`, `.point-card-superseded`, `.reply-sample-link:disabled`) with solid accessible contrast tokens and darkening `--text-subtle` (`#71717A` -> `#595962`).

3. **Unblock empty submit error feedback, streamline the two-step Preview card, and add `"New request"` (`RequestInput.tsx`, `PreviewBox.tsx`, `useAnalysis.ts`)**  
   *Impact (+Usability):* Stops empty submit from being a silent disabled button (`adversarial.json`), prevents stacked duplicate primary buttons (`Analyse message` + `Send and analyse`) when preview is open, hides irrelevant chip hints when 0 chips exist, and lets judges test a second message in one click from the compact bar.

4. **Fix Demo Tour Step 7 contradiction & 8s latency timeout (`App.tsx`, `bakeryRecorded.ts`, `ReplyBox.tsx`)**  
   *Impact (+Usability, +Trust):* Make `SAMPLE_REPLY` and Step 7's description match the actual question count (`5` vs `6` on Bakery), show the sample reply in the box before applying, raise `DEMO_LIVE_TIMEOUT_MS` above the observed 7.3–9.4s live window (e.g. `12_000` ms), and allow re-launching the demo after results load.

5. **Deploy HEAD to fix live PII compact-bar leak, suppress `[name]`/`[phone]` ghost points, and sync docs/evals (`api/_lib/prompt.ts`, `verifier.ts`, `README.md`, `SUBMISSION.md`)**  
   *Impact (+Technical Depth & Reliability, +Progress Against Plan):* Ensures the live site has `maskAllPersonalInfo` on the compact bar (`adversarial.json:35`), prevents masked placeholders from appearing as `Other / Unclear` points in `Evidence`, sets `16px` mobile inputs for iOS Safari, and aligns `README.md`/`SUBMISSION.md`/`eval` metrics with `531` tests and the `2026-12-11` eval files.
