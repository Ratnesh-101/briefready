# Changes from the Round 1 plan

Running log: what changed and why.

## Independent judge fixes (19 Dec 2026)

- Reject approval commands ending in `?`; a question asking whether to approve is not approval. Updated the deliberate expectation in `src/core/approvalVariants.round3.test.ts` and added the parser regression in `src/core/scopePack.test.ts`.
- Add separate design/branding follow-ups for initial concept count and usage rights/source files; update the priority list test from seven to nine question slots.
- Tighten pass merging to match normalized values or whole-token containment, retain evidence from both matching passes, and preserve positive/negative distinctions. Update the existing expected merge tests in `api/mergePasses.test.ts` and `qa/api.test.ts`; add number-boundary and apostrophe-negation regressions.
- Add the `gpt-6-luna` temperature/reasoning guard to reply parsing, enforce body-size limits on Vercel pre-parsed JSON objects, and add direct regressions.
- Improve browser-portal project-kind detection while keeping negation scoped to the negated `app` mention in the Hinglish example; add regressions for the five judge examples.
- Keep user-added reply notes under `other` verbatim instead of applying a project-template label such as "Usage rights & source files". Regression: `src/core/replyUnused.regression.test.ts`.
- Correct the product summary's stale code hash, adversarial scores and design question-slot count; clarify the first-run reply score and report axe results as 0 serious / 0 critical, with incomplete checks disclosed. Scope-pack copy label no longer wraps its icon onto a second line, and its approval prompt says it records in this browser only.
- Separate branding concept count and usage-rights decisions from the generic deliverable and other keys, so identifying a logo or another extra point cannot silently answer those questions. Add both keys to the structured-output schema and prompt. Keep follow-up questions visible for any still-open decision even when one facet is confirmed. Regressions are in `src/core/questions.test.ts` and `api/_lib/prompt.test.ts`; replay coverage is in `eval/question-coverage.test.ts`.
- The deliberate schema test count changed from 13 to 15 decision keys to cover the two new branding decisions.
- Increase the seeded verifier garbage-input regression timeout from 20s to 60s; it exceeded 21s under the full Windows test run while passing the targeted checks, so the larger deterministic fuzz case was being cut off by the test runner.
- Increase the offline Study D precision-report assertion timeout from 30s to 90s after it took about 39s under the full Windows suite; the expected precision/recall assertions passed when run separately.

## Independent judge follow-up (18 Dec 2026)

- Fixed two project-type false positives found in the current 12-request synthetic set: a WordPress site mentioning aggregator apps no longer becomes a mobile app, and a homestay site mentioning booking portals no longer becomes a web app. Added direct classifier regressions. The same set is now 12/12 after diagnosis; this is explicitly documented as in-sample, not an independent result.
- Extended the verifier's masked-placeholder guard to `[gstin]`, `[ifsc]`, `[account]` and `[pin]`; retained Excluded status when an AI-expanded value fails quote containment; downgrade an AI-added negation to Unclear unless the source quote contains that exclusion; require a Confirmed value to be supported by one quote span (not unrelated quote spans or surrounding sentence text); and detect conflicts between a numeric page count and a list of named pages. Added focused regressions for each finding. Updated the existing seeded property assertion in `qa/verifier-props.test.ts` to pin the stricter per-span guarantee; its old concatenated-span assertion encoded the behavior this fix removes.
- Confirmed that reply merging already preserves prior Confirmed points, and both chronology constants already use 2024. Added a regression for preserving a Confirmed point to document the behavior.
- Added a persistent notice beside local scope-pack approval: the log is browser-local, is not a signature or proof of client approval, and the four-character code can collide.
- Reconciled the current documentation: distinguished 447 applicable rows across each 60-analysis file from a single run, clarified 180 distinct cells vs 540 repeated observations, updated the maintenance split and project-type results/limitations, and marked evaluation percentages as internal regression baselines rather than independent accuracy estimates. Kept original first-run measurements as historical results.
- Added regression coverage for all code changes. No gold labels or evaluation outputs were changed.
- Rechecked documentation after independent judging: corrected this log's stale vague-term count (52 in `src/core/rules.ts`, not 48), and anchored the final verification table to code commit `4092d1f` with the exact test totals, successful Vercel status, and deployed Playwright observations. Regenerated the submission PDF from the corrected Markdown.
- Clarified that the first 87% reply result is a pre-diagnosis baseline, not a still-held-out result; dated the latest recorded Study D question counts (14 Dec 2026); and stated that documentation-only commits followed the verified implementation while leaving app source unchanged.

## Owner-reported iPhone 15 check (latest documentation update)

- Updated README, submission notes, and product summary to record the owner's report that the live site seemed fine when opened on an iPhone 15 in Safari.
- Described this as a limited smoke check: steps, iOS/Safari versions, and a recording were not provided. It does not replace the Playwright measurements, automated axe checks, or a feature-by-feature physical-device test. The scope-pack flow is not claimed as specifically tested on that phone.
- Rephrased earlier "skipped" statements as historical records of the dated QA pass rather than current testing status.
- Recounted the documented 52 vague-term entries against `src/core/rules.ts`, clarified that the live deployment stamp `4ce12a7` was a docs/screenshots commit while captured app source is `5e5c34c`, and regenerated `docs/BriefReady-Round3-Product.pdf` from the updated Markdown.
- Added `qa:webkit-mobile`, a repeatable Playwright WebKit/iPhone-profile check for landing, masked preview, and guided tour. It blocks analysis API requests; the recorded run had no horizontal overflow or uncaught page errors. Updated this testing evidence in the README and submission PDF source.
- Ran the user-approved 30-call GPT-6 Luna exploratory stability comparison at temperature 0. Stability was 76.2% vs 57.0% in the stored default-sampling run, while mean checklist coverage fell from 4.8/10 to 4.2/10. Added the mixed result and limitations to `eval/stability-temperature.md`; the deployed/default setting was not changed.

## Submission provenance and event handoff (2026-12-18)

- README now records the requested Fetch.ai CLI implementation-labor disclosure and orchestration chain (Fetch.ai CLI → Antigravity → Claude), the event rubric/deadline, and the no-login judge path. Start with the built-in Bakery example; saved chats are browser-local.
- Reconciled current evaluation claims: the Study D gold was AI-drafted, then reviewed and accepted by Ratnesh Singh on 18 Dec 2026; auxiliary Round 3 evaluation data remains AI-drafted/AI-labelled and unreviewed. Updated README, submission, product summary, precision report and provenance assertions.
- Marked physical iPhone/Safari testing as skipped at the owner's direction throughout the active submission narrative. Historical notes remain dated and are phrased as history.
- Independently checked the deployed landing path in the in-app browser: after the package push, live build stamp `307a407`; no-login home, example list, and Bakery masked-preview flow. Stopped before submitting text to the paid analysis service. Refreshed the 11 Playwright screenshots from a local production build of source `5e5c34c`; one console-error assertion reported the expected static-preview API 404, so the images are explicitly described as fixture/layout evidence rather than a clean API run.

## Verifier and non-website question gaps (2026-12-18)

- A strict review found documentation mixing checklist row counts with follow-up question slots. README, submission and PDF source now distinguish per-type question priority slots (10 / 8 / 8 / 7) from checklist rows (10 / 8 / 8 / 9), and state that only six open questions are in the main list.
- Extended the existing all-project-kinds question test to pin both count sequences, so later template edits cannot silently stale those documentation figures.
- Confirmed values now become Unclear whenever the value itself contains a detected vague term, even when removing the vague word leaves concrete words such as "SEO" or "CMS". This brings the verifier in line with the all-decisions vague-term gate; the `R3-BUG-verifier-1` regression now passes.
- Extended the existing vague-term regression with a mixed value (`"solid backend with role-based access"`) to document that any detected vague modifier keeps the entire point Unclear even when it also names concrete scope.
- Web-app and mobile-app templates now ask the existing maintenance decision as an optional question after the six main questions. The older combined `R3-BUG-verifier-9` expectation was updated: `content_provider` is intentionally not in the mobile-app template, while support is now asked. Added an explicit optional-maintenance regression in `src/core/questions.test.ts`.
- The `R3-BUG-verifier-9` feature-question checks now cover both cases: a hedged feature remains in Open questions and the Features question stays available until a reply answers the decision; an explicit "core features aren't fixed" point also generates the Features question. After a reply confirms the decision, the hedged point does not reopen it.
- The website-only question regression now treats maintenance as a shared post-launch decision for web apps and mobile apps; it appears after the six main questions. `design_branding` keeps its type-specific scope and does not receive the maintenance question.

## Live-site judge follow-up (2026-12-18)

- A read-only review found that the landing page's privacy copy did not explain that analysis sends the preview text. The preview and footer now state that the text shown is sent to the analysis service, masking is best-effort, and unmasked content is included; the trust row no longer implies that analysis never sends data to a server. Regression assertions are in `src/components/layout/PreviewBox.test.tsx` and `PrivacyComponents.test.tsx`.
- The follow-up live review found the How it works card still stated local masking without a qualification; it now also says best-effort.
- Updated the affected non-website question-order expectations in `src/pipeline.test.ts` and `src/core/questions.test.ts` to reflect maintenance as an optional item; the core six and all website-only exclusions remain asserted.
- The stricter vague-value rule changes stored Study D recall from 97.1% (67/69) to 89.8% (62/69), while confirmed precision rises from 93.0% (67/72) to 100.0% (62/62); latest live recall is 95.6% (66/69) with 100.0% precision (66/66). This is the specified precision-over-recall gate, not a gold-label edit. `eval/precision.test.ts` retains the 0.90 precision gate, updates the stored recall floor to 0.89 for this deliberate B3 change, keeps live recall at 0.95, and snapshots the changed cells.

## Gold borderline & current-code precision update (2026-12-17)

- Gold: R07 features, R08 pages and R13 content_provider marked `borderline: true` after two AI second opinions disagreed with the 14 Dec adjudications; labels unchanged (R08 pages agreed with the system's output in all 6 runs). `eval/precision.md` and the docs now report current-code figures (447 visible rows: stored 100.0% (67/67) / 97.1% (67/69), live 100.0% (69/69) / 100.0% (69/69)) and sensitivity recall under the AI-second-opinion labels (93.0% (67/72) stored, 95.8% (69/72) live; precision unchanged at 100.0%), with `eval/precision.test.ts` pinning the sensitivity counts.

## Saved chat home (2026-12-14)

- The BriefReady logo now returns to a home screen with the request composer and locally saved analyses. Opening the site starts on this home screen, and selecting a saved chat restores its brief, labels, edits, replies, and question numbering. Chats remain in this browser only.
- Saved chat snapshots and titles mask personal information before they are written to browser storage.
- Added `src/state/chatHistory.test.ts` for multiple chats, updates, PII masking, and malformed history. The browser walkthrough now checks that a saved profile opens on the home screen and can resume a saved analysis.
- Updated the Playwright axe, keyboard, and walkthrough checks to enter saved analyses through the home chat list. Verified locally: walkthrough assertions all pass, 0 axe violations in 8 states, and all 3 keyboard checks pass.

## Final QA gap fixes (2026-12-14)

- The phone action now consistently opens the v2 brief once a reply has created v2, even when questions remain open. Regression coverage is in src/components/uiAccessibility.regression.test.tsx.
- The private maintenance quote reminder is omitted when maintenance is not applicable to branding projects. Regression coverage is in src/core/brief.test.ts.
- Old saved briefs with positional line keys can still show **Keep mine** / **Use reply** when a client reply replaces an edited line. Coverage is in src/core/briefEdits.regression.test.ts and the keyboard smoke check.
- Rules-only analysis now has an end-to-end regression for the Hinglish low-budget cue ("budget zyada nahi") in src/pipeline.test.ts.
- Added repeatable axe and keyboard scans under qa/accessibility/, with a generic saved-results fixture and raw reports. The scans cover eight axe states and keyboard use of the estimate preset, stale-edit choices, and **File under**.
- Retook the 10 submission screenshots on deployed build 2216d73 and added a phone v2 screenshot. The deployed browser walkthrough assertions are recorded in qa/accessibility/screenshot-results.txt.

## Live accessibility check (2026-12-14)

- Recorded the deployed app's axe scan across desktop and phone widths, both themes, and landing/saved-results states. Zero automated violations were found; incomplete checks and untested states are called out in `docs/audit/accessibility-live-2026-12-14.md`.
- Removed a duplicated physical-iPhone caveat from README and linked the measured scan rather than repeating an unsupported broad accessibility claim.
- Added a GitHub Actions workflow so the precision floor and the standard build checks run on pushes and pull requests to `main`.
- Gave the seeded Unicode/property robustness test a 20-second timeout; its 5-second default expired on the GitHub Linux runner before the full test body completed. Assertions and generated inputs are unchanged.
- Separated fresh live Study D outputs from the stored baseline files; the live run had incorrectly shared the baseline writer. Added a regression check for distinct output paths.

## Accuracy pass (A1–A11)

- Tightened checklist row status, page-count conflicts, sentence/clause-scoped supplier and freelancer checks, and conditional hedging. Vague modifiers are removed from values when concrete content remains; goal-only and quality-only feature claims are not treated as deliverables. The prompt now asks for an Unclear point when a decision is raised but left open.
- Corrected the Study D gold labels specified by the project owner and kept the provenance explicit: AI-drafted, not human-reviewed.
- Accuracy scoring now excludes not-applicable rows, gates both stored and later-live raw runs, checks a per-cell snapshot, and reports before/after precision and recall in `eval/precision.md`.
- `src/core/verifier.gates.test.ts`: updated the existing standalone `testing` expectation from Confirmed to Unclear because an isolated work stage is not a client-facing feature. Added regression cases for the A-stage gate and value cleanup changes.
- `api/_lib/openai.test.ts`: added retry coverage for one transient 429/5xx response; a second transient response is returned without another retry.
- Updated existing partial-pass fixtures to use HTTP 401 rather than 500/502, so they continue testing independent pass failures without now triggering the requested transient retry.

- Pinned Vite 6 / plugin-react 4 instead of the Vite 8 default: the dev machine runs Node 20.18, and Vite 8 (rolldown) needs Node >= 20.19.
- Eval found 3 real rule gaps (neg-4 "skip", hedge-3 "probably", hin-4 Hindi-English). Fixed in code, expectations untouched: tricky suite 22/25 -> 25/25 (simulated AI output).
- Added a Hindi-English extension: "nahi/nahin/mat/bina" count as negation anywhere in the clause (the English rule needs the cue before the value), because Hindi puts negation after the value.
- Scope Spread: open ordering in v1 costs at least the WhatsApp option, so the worked example gives 1.75 days (7,000 rupees) as in the plan; v2 gives 3.75-5.25 days (15,000-21,000 rupees); both asserted in tests.
- Live run showed the model sometimes skips explicit exclusions, so a rule-based exclusion detector (`src/core/exclusions.ts`) was added and routed through `verify()`.
- Prompt (`api/_lib/prompt.ts`) now requires values without negation/hedge words and built strictly from quote words, paired with light suffix stemming in `src/core/verifier.ts`, after the live trace showed good points downgraded.
- Hosted on Vercel only: the plan's Render/other separate backend is not used; the `/api/analyse` endpoint runs as a Vercel Function (`api/analyse.ts`).

## UI redesign (Dec 2026): modern product look

- **Modern product UI & theme system**: Replaced an earlier paper/marked-up draft with a clean modern product UI built around self-hosted `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` (imported in `src/styles/base.css`, zero external font CDN calls) and full light/dark themes (`#FFFFFF`/`#FAFAFA` light, `#09090B`/`#111114` dark, indigo `#4F46E5`/`#818CF8` brand tokens in `src/styles/tokens.css`). `ThemeToggle` (`src/components/ThemeToggle.tsx`) switches themes in the header, persists under `localStorage` key `briefready:theme`, and defaults to `prefers-color-scheme` (synced early in `index.html`).
- **Landing intake & embedded masking preview**: Built `RequestInput` (`src/components/layout/RequestInput.tsx`) with an `"AI proposes · code verifies"` badge, large prompt card with character count and `Ctrl/⌘ ↵` shortcut, example chips, four **How it works** cards (`src/components/layout/HowItWorks.tsx`), and a 3-item trust row. The masked-text `PreviewBox` (`src/components/layout/PreviewBox.tsx`) now opens inline inside the prompt card (`.prompt-card-slot`) showing hidden contact placeholders before sending.
- **Analysis status view, error boundary, build stamp & toast feedback**: `LoadingProgress` (`src/components/layout/LoadingProgress.tsx`) renders a 4-step status card (`Masked`, `Rules checked`, `AI proposing points`, `Code verifying`) alongside a 3-column workspace skeleton while `useAnalysis` runs `/api/analyse` (`"AI proposing points"` renders while waiting on the async call, with `"Still working..."` after `8s`). Added `<ErrorBoundary>` (`src/components/layout/ErrorBoundary.tsx`) with staged recovery around the workspace, a `SiteFooter` build stamp (`build <hash> - <date>` via `vite.config.ts`), `DemoTour` (`Watch a 60-second demo` with `8s` live `/api/analyse` + recorded bakery fallback), and accessible toast notifications (`ToastProvider` / `useToast` in `src/components/Toast.tsx`) for copy and reply feedback.
- **Three-column workspace, summary bar & phone tabs**:
  - `SummaryStrip` (`src/components/layout/SummaryStrip.tsx`) displays status counts (`Confirmed`, `Unclear`, `Missing`, `Vague`), `v1`/`v2` and `AI verified`/`Rules-only` status, a **Copy brief** split button (`Plain text` / `Markdown`), **Your estimate**, live reply status, and—when `aiAvailable` is `false`—an amber rules-only banner with **Try AI again**; the collapsed request bar provides **Edit request**.
  - `ResultsLayout` (`src/components/layout/ResultsLayout.tsx`) keeps all four panels mounted in a single DOM: 3 columns on wide screens (`>= 1280px`: sticky `Client message` | `Evidence` + `Verified brief` | sticky `Message to the client` + `Client reply`), 2 columns with a collapsible `Client message` `<details>` bar at `768–1279px`, and segmented tabs (`Message`, `Review`, `Brief`, `Questions`) plus sticky `MobileActionBar` (`src/components/layout/MobileActionBar.tsx`) on phones (`< 768px`) only.
- **De-duplicated brief ledger, Missing decisions links & WhatsApp bubble**: `BriefEditor` (`src/components/BriefEditor.tsx`) serves as the single editable brief ledger (with dashed `To be confirmed` pills, inline wrapping edits, `Show v1` / `Show v2` toggle, `Updated` badges, and collapsible `Your terms`); `PointsPane` (`src/components/PointsPane.tsx`) renders `Evidence` with a **Missing decisions** group and `Ask → Q{n}` anchor links directly to `#question-{n}` inside `QuestionsView`'s outgoing WhatsApp-style bubble (`--bubble-out`: `#DCF8C6` light / `#005C4B` dark); `ReplyBox` (`src/components/ReplyBox.tsx`) sits beneath with a monospace input, **Try a sample reply** (`"1b 2b 3a 4b 5b 6b"`), amber unresolved callout, and **Still open, not guessed** list.
- **Estimate drawer**: Moved `SpreadPanel` into a right-side accessible modal `SpreadDrawer` (`src/components/SpreadDrawer.tsx`, bottom sheet `< 720px`) opened from **Your estimate**, with segmented presets (`Off`, `Student`, `Mid-level`, `Studio`, `Custom rates`), range bar, budget warning, and `"Private: never included in anything you copy."` footer.
- **Consolidated CSS & modular state refactor**: Consolidated fragmented stylesheets into 5 CSS files (`tokens.css`, `base.css`, `components.css`, `landing.css`, `workspace.css`) imported via `src/main.tsx`, and extracted `src/state/persistence.ts`, `src/hooks/useBriefState.ts`, `src/hooks/useAnalysis.ts`, and `src/components/layout/`. Left `src/core/*`, `src/pipeline.ts`, `src/examples.ts`, and `api/*` untouched during the UI redesign, with all tests staying green.
- **Bugs found by real-browser review across rounds and fixed**:
  - *Clipped highlight text*: Fixed source highlight styling so multi-line quote highlights remain unclipped and readable at every frame.
  - *Truncated brief lines*: Replaced single-line input clipping in `BriefEditor` with an auto-growing wrapped `<textarea>` (`field-sizing: content`) paired with a hidden `.brief-line-mirror` twin in the same CSS grid cell.
  - *Clipped reply rail*: Adjusted right-rail grid sizing and sticky scroll rules so `QuestionsView` and `ReplyBox` are not clipped.
  - *Useless tablet tabs*: Replaced tab switching at `768–1279px` with the 2-column layout + collapsible `Client message` summary so segmented tabs render on phones (`< 768px`) only.
  - *Duplicate button*: Removed duplicate header action buttons when `SummaryStrip` renders workspace actions (`SiteHeader` receives `resultsVisible={false}` in `src/App.tsx`).
  - *Mobile header wrap*: Added `<= 559px` header rules (`flex-wrap: nowrap`, icon-only GitHub link) so the landing header stays on one row on narrow phones.
  - *Non-focusable scroll region*: Added `tabIndex={0}` to the scrollable `.wa-bubble-outgoing` region in `src/components/QuestionsView.tsx` for keyboard scrolling.

## Post-redesign hardening & evaluation additions (Dec 2026)

- **Two-pass AI extraction with merge (`api/_lib/openai.ts`, `api/_lib/prompt.ts`, `api/analyse.ts`)**: Added `callOpenAIMultiPass()` running `OPENAI_PASSES` parallel OpenAI calls (default `2`, clamped `1–3`; invalid values fall back to `2`), appending recall-oriented instructions (`PASS_2_RECALL_PROMPT`, `PASS_3_RECALL_PROMPT`) on passes 2 and 3, and union-merging + deduplicating points (by `decision` + normalised `value` or overlapping normalised `quotes`, capped at `40` points) before `verify()` decides final labels.
- **Hinglish vocabulary expansion (`src/core/rules.ts`, `src/core/exclusions.ts`)**: Expanded `VAGUE_TERMS` (`jaldi-se`, `jaldi se`, `badiya`, `thoda`, `ekdum`, `ekdam`, `kuch aisa`, `simple sa`, `professional wala`, `fatafat`), `HINDI_NEGATION_CUES` (`zaroorat nahi/nahin`, `zarurat nahi/nahin`, `mat banao`, `nahi/nahin karna`, `chhod do`), `HEDGE_CUES` (`ho sakta hai`, `dekhte hain/hai`, `abhi nahi`, `agar budget ho`, `pata nahi`, `nahi pata`), and `findDates()` (`parso` +2 days, `agle mahine` +1 month alongside `aaj` and `agle hafte`, still ignoring ambiguous `kal`). Updated `extractHindiExclusion()` for `bina ke`, `ki zaroorat nahi`, `ko chhod do`, `ke liye`/`aur` boundaries, and non-exclusion phrases (`pata nahi`, `abhi nahi`, `zyada nahi hai`), audited across 59 texts + 7 Hinglish cases in `docs/EXCLUSIONS_AUDIT.md` (`0` false positives, `0` misses).
- **Indian ID & financial masking (`src/core/mask.ts`)**: Extended `maskPersonalInfo()` to mask GSTIN (`[gstin]`, before PAN), PAN (`[pan]`), IFSC (`[ifsc]`), triggered bank account numbers (`[account]`, 9–18 digits near `account`/`a/c`/`acct`), Aadhaar (`[aadhaar]`, 4-4-4 grouped or 12-digit not starting with `0`/`1`, with currency guards), and triggered 6-digit PIN codes (`[pin]`), recorded in `sensitiveItems` alongside `items` (`email`, `url`, `upi`, `phone`). (Superseded below by `src/core/maskNames.ts` and `PreviewBox` chips so person names, street addresses, and 6-digit PIN codes are now masked by rules on a best-effort, user-controlled basis.)
- **Rule-based name & address masking (`src/core/maskNames.ts`, `PreviewBox.tsx`, `useAnalysis.ts`)**: Added a pure deterministic module composing with `maskPersonalInfo()` (best effort, user-controlled) to mask likely names (`[name]`), street addresses and 6-digit PIN codes (`[address]`), and user-selected `[private]` spans, with removable unmask chips (`Name:` / `Address:` / `Private:`) and **Mark private** in `PreviewBox`.
- **Safari-engine (WebKit) browser verification**: Verified interactive UI flows and responsive layout in WebKit (Safari-engine emulation) in addition to Chromium/Vitest, noting emulation rather than a physical iPhone.
- **Repeat live runs & Study D eval (`eval/eval.test.ts`, `eval/studyd.test.ts`, `LIVE_RUNS`)**: Added `LIVE_RUNS` (default `1`, min `1`, max `5`) and `computeRunStability()` in `eval/eval.test.ts` plus the 20-request Study D benchmark (`eval/studyd.test.ts`). On disk (`2026-12-11`), `eval/results.md` covers the offline suites (and points to `eval/live-results.md`), `eval/live-results.md` records `LIVE_RUNS=3` (`4.8/10` avg covered, `57.0%` mean stability, `0/15` failed runs, `0` `Invented-Confirmed`; earlier sessions measured `74.2%` and `66.7%`), and `eval/study-d-results.md` + `eval/study-d-raw.json` record `STUDY_D_RUNS=3` (`9.00/9` covered, with `2.42/9` extracted, `5.23` questions/req, `0.62` downgrades/req, `0/60` failed).
- **Eval output split (`eval/eval.test.ts`, `eval/studyd.test.ts`)**: Eval split into offline `eval/results.md` and live `eval/live-results.md` / `eval/live-trace.md` / `eval/study-d-*`, with writes and live API calls gated on `LIVE=1` / `RUN_LIVE_EVAL=1` / `WRITE_EVAL_RESULTS=1` so plain `npm test` never overwrites tracked eval files.
- **Health endpoint & client timeout/retry (`api/health.ts`, `api/_lib/health.ts`, `src/hooks/useAnalysis.ts`)**: Added `GET /api/health` (`checkHealthCached`, 30s TTL) reporting active limiter (`"upstash"` or `"memory"`) and Upstash reachability without exposing credentials, plus client-side `25_000 ms` `AbortController` timeout with one retry on network/timeout/5xx (never on 4xx/429).

## Hardening after audit

Following an internal multi-lane audit (see [`docs/audit/`](docs/audit/)), the codebase was hardened across four lanes (`560` tests passing across `48` test files on `2026-12-11`, `npm run lint` exiting `0`):

- **API, limiter & eval harness ([`fix-api.md`](docs/audit/fix-api.md))**: Edge IP resolution (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`, `isIP()`, 45-char cap); bounded in-memory rate-limit maps (`1,000` entries) and blocked-window short-circuiting; `Content-Type: application/json` (`415`) and `16,384`-char body (`413`) checks after rate limiting; `vercel.json` (`maxDuration: 30`, `Cache-Control: no-store`, security headers); 30s cached `/api/health`; sanitized AI error messages and `decision`/`note`/`temperature` validation; and strict `LIVE=1`/`WRITE_EVAL_RESULTS=1` write gates plus pass assertions in `eval/*.test.ts`.
- **Verifier & reply parser ([`fix-core.md`](docs/audit/fix-core.md))**: Concrete deadline / request-to-freelancer checks (downgrading `"timeline"` to `Unclear`); Hinglish copula negation guard (`"Budget zyada nahi hai"`) and trailing English exclusions (`"not needed"`); multi-quote negation/hedge inspection across all spans; scalar conflict canonicalisation (`deadline`, `budget`, `pages`, `revisions`) eliminating false-positive `Conflict` downgrades; budget currency/decimal/range checks; and open-ended `deadline` reply parsing with clause-level hedge/negation propagation and dictionary-word guards.
- **Privacy & masking ([`fix-privacy.md`](docs/audit/fix-privacy.md))**: Reduced `[name]` / `[address]` false positives on scope/UI/project nouns, expanded Unicode/lowercase-cued/initial/street/spaced-PIN and labeled bank account masking, persisted masked `requestText` in `localStorage` (`maskAllPersonalInfo()`), and disabled editing the underlying textarea while `PreviewBox` is open.
- **Frontend & UX ([`fix-frontend.md`](docs/audit/fix-frontend.md))**: Styled toast viewport, async clipboard verification before `✓ Copied`, mobile `Ask → Q{n}` tab switching and scroll, multiline `<textarea>` in `ReplyBox`, draft preservation in `SpreadPanel`, `AbortController` + sequence-ID request cancellation in `useAnalysis`, `ErrorBoundary` staged recovery + pipeline `try/catch`, `429` `Retry-After` cooldown UX, and `DemoTour` focus/clipboard fixes.

## Hardening after judge review

The judge review ([`docs/audit/judge-technical.md`](docs/audit/judge-technical.md)) was answered in [`fix-core3.md`](docs/audit/fix-core3.md) (verifier) and [`fix-ui3.md`](docs/audit/fix-ui3.md) (UI). Open items and known limits are listed in the README under "Hardening after audit and independent review".

## Documentation pass after the independent review (Dec 2026)

- Read `docs/audit/judge-plan.md` and `docs/audit/judge-technical.md`, and fixed the documentation items they flag in `README.md`, `docs/SUBMISSION.md` and `eval/study-d-comparison.md`. No code, tests, eval outputs or screenshots were changed.
- Headline Study D figures now lead with the extracted figure (2.42/9), and the checklist coverage (all 9 decisions tracked, gaps shown as Missing) comes second. The 0 invented-Confirmed line now says it is an internal-consistency check.
- Added the Round 1 plan section, which lists only the plan items the existing docs name, and a changes-from-plan table that refers to it. Defined Study D at first use. Removed internal labels such as "judge #N" and "lane" from the judge-facing docs.
- Restated the three Round 3 proposals with baseline, measurement and order. Proposal 2 now describes the Hinglish rule vocabulary as it is in the code.
- Test count on disk at this pass: `npm test` 50 files and 574 tests passed (the earlier entry above records 560 tests on the committed build). `npm run lint` exits 0.
- Recorded the stability drop as a labelled hypothesis, and added two known limits: maintenance and payment terms are not asked, and no hand audit of Confirmed points has been done.
- Re-captured all screenshots against the final UI and added the name-masking preview and demo tour (10 total).

## Fixes: question numbers and reply scope (A1, A2)

- **Question numbers freeze once shown or copied.** The numbered list is frozen the first time it is displayed for an analysis (persisted as optional `frozenQuestions`), and replies are parsed only against it. Effort ordering can only reorder before that point and is hinted as "Suggested order by effort". Re-analysing or a new request creates a new frozen list. Before, opening "Your estimate" and picking Mid-level renumbered the copied questions, so "4b" confirmed Hosting instead of Budget.
- **A reply only closes the item it answers.** Only unclear, non-hedged points are linked to their decision's question (`linkedQuestionId`), and only those are superseded. Hedged points such as "Maybe a blog later" have no question of their own, so they stay in Open questions and show no "Ask" link.
- **Test expectations changed by A2** (`src/pipeline.test.ts`, "confirms bakery decisions for reply..."): the hedged "blog" point is no longer expected in `superseded`, and the Open questions section now also lists it. Reason: the old test pinned the bug where answering Q2 closed the blog.
- **Checklist status after a reply** (`src/core/checklist.ts`): a hedged point left open does not reopen a decision that a reply has answered. Without this, answering Q2 would leave Features unclear and ask it again. Status before any reply is unchanged.

## Fixes: follow-up questions (0)

- **Decisions that open after freezing get a question.** freezeQuestionList (src/core/questions.ts) now appends a question for any decision not yet in the frozen list, at the end. Frozen questions are never renumbered, reordered or removed. Before, a decision that became open after a label change never got a question. Test: src/core/questionFreeze.regression.test.ts, the appended-decision test.


## Fixes: brief edits survive replies and label changes (A3)

- **Edits are keyed by stable line id.** Each brief line has a key `decision:pointId` (`checklist:decision` for checklist lines, see `buildBrief` in `src/core/brief.ts`). Edits in `briefEdits` are keyed by it instead of by position, so they follow their line through a reply or label change. The logic is in `src/core/briefEdits.ts`.
- **Edits are re-applied after every recompute.** Applying a reply or toggling a label no longer clears them (`setBriefEdits({})` removed from those handlers). An edit is dropped only when its line no longer exists. The brief then shows "N edit(s) removed because the line changed" with an Undo that reverts the reply or label change and restores the edit. Old positional keys (`"0:0"`) are moved to the line now at that position.
- **Edits show in v1 too**, so an edit made before a reply is still visible in "Show v1".
- **New request and Clear ask first** (`window.confirm`) when edits or a reply exist (`src/App.tsx`). The guided demo calls the brief state directly and is not affected.
- Persisted key `briefready:state:v1` is unchanged. Old drafts still load, including positional `briefEdits` (test: `loads an old-shape draft...` in `src/core/briefEdits.regression.test.ts`).
- Test expectations changed: none. New tests are in `src/core/briefEdits.regression.test.ts`.

## Fixes: no reply text is dropped silently (A4)

- **Unused parts are shown.** `parseReply` returns `unused`: every part of the reply that no question code accounts for (`src/core/replyparser.ts`, `findUnusedParts`). The reply box lists them under "From the client, not matched to a question", each with **Add to brief** and **Ignore**. Before, "50% advance" in "Also need payment 50% advance" vanished silently after its number was skipped as prose.
- **Add to brief** adds a Confirmed "other" line that quotes the reply (`addReplyNote` in `src/pipeline.ts`). It is stored as a reply point, so it persists. **Ignore** only hides the part until the next reply.
- **Hedged answers are reported as hedged.** `1b maybe 2c` now shows "Understood but hedged: 1b (maybe), 2c (maybe), left open" instead of "Not understood". Hedge scope is unchanged: it still covers the whole clause, so 2c is also hedged.
- **Bare numbers** ("5", "2" in "2 rounds") are still reported as unresolved. A bare number also covers the prose word after it, so "rounds" is not shown as a separate unused part.
- Test expectations changed: none. Existing parser tests are unchanged and pass. New tests: `src/core/replyUnused.regression.test.ts` and `src/components/replyUnused.regression.test.tsx`.

## UI polish round (D1-D8)

- **D5, demo tour step 7:** the sample reply is kept in a ref in `App.tsx` (set when the reply is applied), so step 7 no longer reads `sample reply ""` after the questions are answered. Landing button renamed to **Take a 60-second guided tour**. `DemoTour.test.ts` expectation changed to match (deliberate copy change).
- **D2, one primary button:** while the masked preview is open, `RequestInput` no longer renders the **Analyse message** button (or its Ctrl/Cmd hint); **Send and analyse** in the preview is the only primary action. Test added in `ui3Fixes.regression.test.tsx`; the existing "Analyse message stays enabled when empty" test is unchanged.
- **D1, brief first:** on desktop and tablet the Verified brief panel now renders above Evidence (DOM and visual order match; the summary bar was already above both). Test added in `ui3Fixes.regression.test.tsx`. Each brief line shows a pencil icon on hover or keyboard focus, and a one-line "Tip: every line is editable" hint shows until the first edit (not persisted across visits, so it can show again after a reset).
- **D3, one status message per event:** the summary bar no longer repeats the reply result (`replySummary` is no longer rendered; the toast and the reply card line remain). Copy success shows only the button label plus an aria-live announcement (no banner, no toast). QuestionsView's empty state now lists the open decisions that have no question ("2 decisions still open with no question yet: Budget, Deadline. Add a question for them.") instead of "...so there is nothing to send". Test expectation: `fixUi4.regression.test.tsx` still passes unchanged (its "2 decisions still open" substring is kept). New tests in `ui3Fixes.regression.test.tsx`.
- **D4, estimate drawer opens on Mid-level:** **Your estimate** selects the Mid-level preset when the mode is still Off (`App.tsx`, `onOpenEstimate`), so the drawer shows an estimate. Questions are not renumbered: the list is frozen once shown (`freezeQuestionList`, pinned by `questionFreeze.regression.test.ts`). Test expectations changed: none. Not unit-tested (App wiring); checked by reading the freeze path only.
- **D6, accessibility:** `.btn:focus-visible` and `.segmented-item:focus-visible` (and `.toast-dismiss`) now draw `outline: 2px solid var(--brand); outline-offset: 2px` instead of `outline: none`, so example chips (`.btn.example-chip`) keep the ring too (`components.css`). The PointsPane "Change label" button's aria-label is now "Change label to Unclear" (or Confirmed), so it contains the visible text (`PointsPane.tsx`). The dark-mode "Updated" badge text uses `--brand-hover` (`#A5B4FC` in dark) instead of `--brand` (`#818CF8`) for contrast (`workspace.css`). The estimate drawer's `<header>`/`<footer>` are `<div>`s (`SpreadDrawer.tsx`). The toast viewport is wrapped in `<section aria-label="Notifications">` (`Toast.tsx`). New tests in `ui3Fixes.regression.test.tsx`; none changed.
- **D8, field-sizing:** `field-sizing: content` on the brief lines now sits inside `@supports (field-sizing: content)`, so browsers without it keep the hidden `.brief-line-mirror` sizing (`workspace.css`). README Known Limitations notes that a real iPhone test is still pending. New test in `ui3Fixes.regression.test.tsx`; none changed.
- **D7, request bar and rates:** the compact preview cuts by code point (`Array.from`), so an emoji is never split. The counter reads `n / 6000` (`MAX_REQUEST_CHARS`) and turns amber from 90% of the limit. Custom rates show `aria-invalid` plus a message when typed out of range (days 0-365, day rate 0-100000) and clamp to the nearest limit on blur (`SpreadPanel.tsx`, `clampDraft`/`isOutOfRange`). A Deadline line that says today, same day or tonight gets a "very tight deadline: confirm" chip in the brief (`BriefEditor.tsx`, `isSameDayDeadline`). The chip is in the brief only, not in Evidence. New tests in `ui3Fixes.regression.test.tsx`; none changed.

## Fixes: land at the top of the results (A6)

- **Results heading is the focus target.** After a successful "Send and analyse", and after the demo tour's Done, the page scrolls the results heading to the top and focuses it (`src/components/layout/resultsFocus.ts`, wired in `src/App.tsx`). Before, the page stayed scrolled down and focus fell to the body.
- **The heading is `<h1 tabIndex={-1}>`** (`src/components/layout/ResultsHeading.tsx`), visually hidden with `sr-only`, so the layout does not change. It renders only in compact mode, where the hero title is not rendered, so the page keeps exactly one h1. This also fixes axe `page-has-heading-one` on the results view.
- Test expectations changed: none. New test: `src/components/layout/resultsLanding.regression.test.tsx`. Scroll and focus are not verified in a real browser yet.

## Fixes: judge-review round (B1-B4)

- **B4, dedupe by value, not by quote** (`api/_lib/openai.ts`, `isDuplicatePoint`): two points are duplicates only when their normalised values match or one value contains the other. Before, one quote containing another dropped "maintainable code" and "easy content updates" behind "fast, modern UI" (R01). New test: `does not dedupe distinct values when one quote contains the other (R01...)` in `api/_lib/openai.test.ts`. Test expectations changed: none.

- **B2, category gates in the verifier** (`src/core/verifier.ts`, `verify`): a Confirmed point that fails its gate becomes Unclear with a reason, using the same if/else chain as the budget and deadline gates.
  - `content_provider`: the quote must name a supplier (I / we / you / client / our team + provide, send, write, give, have, share, plus Hinglish "dunga", "denge", "bhejunga"...), or "provided by us". Reason: "who provides the content is not stated".
  - `revisions`: a round count, digits or number words. Reason: "no number of revision rounds given".
  - `pages`: a page count, or two or more named pages (`About page and Contact page`, `home, about and contact pages`). A single named page is no longer enough. Reason unchanged: "no page count or page list given".
  - `payment_terms`: advance, %, percent, milestone, instalment/installment, upfront, on delivery, 50-50. Reason: "no payment schedule given".
  - `hosting_domain`: domain, hosting or server. Reason: "no domain or hosting detail given".
  - **Requests to the freelancer** (any decision): `REQUEST_TO_FREELANCER_DEADLINE_REGEX` is generalised to `REQUEST_TO_FREELANCER_REGEX`. It checks the whole sentence, because `splitClauses` splits on commas and "Please share your approach, stack, timeline" would otherwise lose its verb. It adds "is your choice", "aap suggest karo" and "native X speaker". The point becomes Unclear, decision `other`, reason "asked of you, not a requirement". "send order confirmation emails" and "share button on each post" are not caught (tests in `src/core/verifier.gates.test.ts`).
  - **Conditional wording** ("if", "unless", "depends on", "agar") in the point's own clause makes it Unclear + hedged. It uses the existing clause scope, so an unrelated "if" in another clause does not downgrade it.
  - Tests: `src/core/verifier.gates.test.ts` (new, 24 tests, one pass and one fail per gate, plus the judge examples).
  - **Test expectations changed** (deliberate, because B2 changes this behaviour):
    - `src/core/verifier.regression.test.ts`, "downgrades non-date deadline requests like 'share your timeline'" and "downgrades request-to-freelancer timeline phrasing even with a duration": the reason is now "asked of you, not a requirement" and the decision is now `other` (was "no concrete date given" and `deadline`). The request is now judged for every decision, not only deadlines.
    - `src/core/verifier.regression.test.ts`, "does not flag complementary multi-facet points...": the test asserted every point stays confirmed. Its inputs "text" and "photos" (content_provider, with no supplier named) and "balance on launch" (no listed payment-term cue) are now Unclear, as the gates require. The no-conflict assertion is unchanged.
  - Bakery impact: the recorded AI output still yields 5 Confirmed points before and after B2 (none lost, none gained).

- **B3, vague words cap any confirmed value** (`src/core/verifier.ts`, `verify`; `src/core/rules.ts`, `VAGUE_TERMS`): `findVagueTerms` now runs on every point's value, not only `design_style`. A Confirmed value that contains a vague term becomes Unclear with reason "vague wording" (design_style keeps "vague style words"). Added the words "appealing", "basic", "solid" and "trustworthy" ("clean", "nice", "premium", "attractive", "achha" and "badhiya" were already listed). Matching is whole-word, so "cleaning service" is not matched (test in `src/core/verifier.gates.test.ts`). Side effect: "basic" and "solid" are now also highlighted as vague in the request text, because the same list feeds the request highlighting.
- **B3, dedupe:** no code change. The same decision with matching values and overlapping quotes is already merged by `mergePassPoints` (B4's value rule). Guard test: `keeps one point when both passes report the same decision and value with overlapping quotes (R17 'builds trust')` in `api/_lib/openai.test.ts`. R17's remaining duplicates ("builds trust", "communicates our brand") differ in decision (features vs other), so the same-decision rule does not cover them. Not changed, see the report.
- Test expectations changed: none. Bakery impact: still 5 Confirmed points, none lost or gained.

- **B1, decision definitions in the prompt** (`api/_lib/prompt.ts`, `DECISION_GUIDE`): the system prompt now defines each of the 13 decisions in one line, with one "Not:" counter-example that names where the point belongs instead (for example, payment_terms is how and when the client pays; the payment gateway such as Razorpay is features). Test: `defines every decision with a one-line meaning and one 'Not:' counter-example (B1)` in `api/_lib/prompt.test.ts`. The decision enum in `schema.ts` is unchanged. Test expectations changed: none. The live model's output is not verified here (no LIVE run); the recorded bakery payload is unchanged.

## Brief wording after client replies (A5)

- Reply answers now read as labelled brief lines from the freelancer's point of view ("Pages: 3-5", "Ordering: order request form", "Content: client provides text and photos", "Hosting and domain: freelancer sets them up", "Revisions: 2 rounds"); wording table in src/core/questions.ts (replyAnswerWording).
- Budget and revisions lines move to a "Budget and revisions" section; the deadline is shown under "Timeline" (renamed from "Deadline") and is no longer a checklist line.
- Features checklist line lists confirmed values and adds "To be confirmed" for open items; Project wording turns "my bakery" into "a bakery".
- Tests changed deliberately: brief/pipeline/qa tests pinning the Deadline heading, the [x] Deadline checklist line, the old reply wording and my bakery project text. Added a plain-text snapshot of the v2 bakery brief.

## Payment and support questions (C1)

- Added two questions: "How would you like to pay?" (50% advance/50% on delivery, 100% on delivery, milestones, other) and "Support after launch?" (not needed, 1 month included, monthly plan). Payment terms rank above hosting.
- The main list is still 6 questions (CORE_QUESTION_COUNT). Later questions are numbered as before and listed under "More questions (optional):", so replies to them still parse.
- buildQuestions and orderQuestionsBySpread no longer cap the list; the max argument is gone. Frozen lists from before this change still load and the new questions are appended after them.
- Tests changed deliberately: question lists for the bakery example (now 8 with payment and support), the sample reply's sixth answer is now payment terms (hosting is 7th; the spread test uses 7b), out-of-range token 7a became 9a, and max-based assertions now check the optional section. Added tests for the new questions, optional section, parsing and old frozen lists.

## Rules-only fallback is useful (C3)

- With AI unavailable, facts the rules find (dates via findDates, rupee or k amounts, page counts) become Unclear cards with the note "found by rules, confirm" and highlights (ruleFactPoints in src/pipeline.ts).
- Decisions the rules did not find are listed under Missing decisions in rules-only mode (missingDecisionItems in src/core/checklist.ts), and their status stays not_checked in the brief.
- The standard questions are always produced in rules-only mode (askableChecklist), so Build a modern website quickly gets vague terms, missing decisions and at least 5 questions.
- Tests changed deliberately: rules-only tests that expected zero questions now expect the standard set; the rules-only point checks allow the new **found by rules, confirm** facts; the Study D fallback run now has questions and the rule-found facts; the bakery fallback has the deadline fact as a second point. Added tests for the vague example and for rule-found cards.

## Non-website projects get non-website questions (C2)

- src/core/projectKind.ts (projectKindOf) detects mobile app, branding (logo, brand, print pieces) or web app from the request. A request that names a website stays a website, even if it mentions a logo or an admin panel. Otherwise the earliest kind word wins, so "logo for my mobile app" is branding.
- For those kinds, pages, ordering (features) and hosting questions are not asked. The questions are scope and platform or file formats (new scope decision, text per kind), then budget, revisions, payment terms and deadline. Website-only checklist rows are kept in the checklist for status (so the Study D precision measure is unchanged) but are marked 
otApplicable: they are left out of the brief, the Missing decisions list and the summary count.
- Tests added for the R14 mobile app and R15 logo texts from eval/stimuli.json, and for a website that mentions a logo or admin panel. No existing test expectations changed for this item.
- The kind is detected from the request text, not from the deliverable point, which is a limitation.

## Partial AI analysis and empty results (B5)

- When one of the two AI passes fails, callOpenAIMultiPass returns passesOk and passesTotal (only in that partial case, so a full result keeps its shape). parseAnalyseResponse keeps them, and SummaryStrip shows Partial analysis (1 of 2 passes). Retry.
- aiNoticeFor (src/pipeline.ts): zero points for a message over 200 characters shows a warning above the brief instead of a silent all-Missing brief. The brief still renders below it.
- Tests changed deliberately: three mocked-fetch tests in api/analyse.test.ts and qa/api.test.ts now expect the partial pass counts, because their single mocked Response body is read once, so the second pass fails. Added tests for the partial shape, the notice rules and the summary text.

## Model parameters and comma-listed items (B6)

- The OpenAI request (api/_lib/openai.ts) sends model, messages and the strict json_schema response_format. It sends temperature only when OPENAI_TEMPERATURE is set, and no seed.
- No temperature or seed was added: I could not verify offline which configured models accept those parameters, and a rejected parameter would break the live site. Unverified, so this needs a check against the model docs before any change.
- The system prompt now asks for one point per comma-listed (or and-listed) item, each with its own quote. Test added in api/_lib/prompt.test.ts. No existing expectation changed.

## Recall after the category gates (B8)

Offline on `eval/gold.json` (AI-reviewed, not human-reviewed; in-sample): Confirmed precision 90.1% (46/51) -> 93.0% (67/72), recall 47.9% (46/96) -> 69.7% (67/96). Details in `eval/precision.md`.

- `features` status (`src/core/checklist.ts`): a confirmed item confirms the decision when the only open items are capped for vague wording ("easy CMS"). The vague items stay unclear points (the point-level cap is unchanged) and stay in Open questions. Hedged items, AI-marked open items and conflicts still keep the decision unclear; single-answer decisions are unchanged.
- A comma-listed `features` value with a vague word is split into one point per item, so "discovery, a secure back end, an easy CMS, testing" caps only "an easy CMS".
- `pages` gate: a labelled list ("Pages: Home, About, Services") and an explicit single-page site now count. "About page" alone still does not.
- `content_provider` gate: "our own content/photos/copy" names the client as the supplier.
- `payment_terms` gate: deposits and payments tied to a project event ("balance on launch", "rest after handover") count as a schedule.
- Requests to the freelancer: a quote that ends its sentence ("I'll provide the branding and copy.") is no longer judged together with the next sentence ("Please share your ... sites you've built"). "native X speaker" now needs a cue that it describes who does the work ("from/by/need/hire a native English speaker"), so an audience ("for native Spanish speakers") is not caught.
- An "other" point with the same quote and value as a point under a specific decision is dropped as a duplicate (R17 "builds trust").
- Test expectations changed deliberately:
  - `src/core/verifier.regression.test.ts` (Verifier #4): "balance on launch" was expected unclear only because the payment gate had no event cue. It is a payment schedule, so it is now expected confirmed.
- Not changed: hedged items still keep `features` unclear. Relaxing that too measured 93.6% (74/79) precision and 77.0% (74/96) recall, but it removes the ordering question in the bakery demo ("Maybe a blog later" next to "order cakes"), so it needs a product decision. The tech-name list behind the tech-only gate is kept: it is a general list, but "illustrator" and "dreamweaver" were most likely added after seeing R20.

## Scope Spread ordering and positional replies

- `orderQuestionsBySpread()` (`src/pipeline.ts`) keeps every open question for mobile app, web app and branding requests. `scope` and `platform` were dropped because only website decisions were ranked. Regression test added in `src/pipeline.test.ts`.
- Positional replies (`src/core/replyparser.ts`) map letters, in order, to the main-list questions (the first `CORE_QUESTION_COUNT`) that have options. The free-text deadline is skipped; optional questions past the main list are answered by number. The letter count must equal that number, so short strings such as `b a a` and `bac` stay unresolved. This is a behaviour change: the old rule required one letter per question in the whole list. No existing expectation was changed; the new cases are in `src/core/replyparser.test.ts`.

## Final browser pass (Edge, 1440 and 390, light and dark)

Checked on the live site with Playwright driving installed Edge. One live analysis was used; the rest replayed the recorded state from `briefready:state:v1`, and the demo tour and fail mode ran with `/api/analyse` blocked.

- **Landing hid the summary bar under the header.** After "Send and analyse" or the tour's Done, the results h1 was scrolled to the very top, so the sticky header (57px) covered the summary bar. The h1 now has `scroll-margin-top: 5rem` (`.results-heading` in `workspace.css`). Focus still goes to the h1.
- **Out of scope listed "mobile app" twice** for the bakery request (the model reported it under Platform and under Project). `buildBrief` now keeps one line per excluded value (`src/core/brief.ts`). Evidence still shows both points.
- **Rules-only mode showed no questions.** The pipeline builds the standard questions in rules-only mode (C3), but the UI dropped them (`useBriefState`). They are now shown (`displayQuestionList` in `src/pipeline.ts`; effort ordering is not applied in rules-only mode). The banner now reads "Rules-only mode: vague terms, dates and missing decisions were checked; AI extraction was skipped."
- **Ask -> Q7 pointed at the "More questions (optional)" header,** and Q8 at Q7: anchors were numbered by message block. They now use the question's own number (`QuestionsView.tsx`).
- **Answered questions are left out of the message** after a reply or label change. The rest keep their numbers and their main/optional place, so codes still match (`formatQuestionsMessage(questions, answered)`). The frozen list used for parsing is unchanged. The summary count is the number still open.
- **"Suggested order by effort" shows only when the order really differs** from the default (`isReorderedFrom`); before, it showed whenever a preset was on, even when the list had frozen in the default order.
- Test expectation changed: `src/components/frontendFixes.regression.test.tsx` expected the old banner text ("...AI extraction and questions were skipped."), which was no longer true. New tests: `src/components/layout/finalPass.regression.test.tsx`.

## Results open on the brief; non-website and conditional tests (Dec 2026)

- **Changed expectation: results open on the Brief tab.** After an analysis (and after results reset), the phone tab is `Brief` (`RESULTS_DEFAULT_TAB` in `src/components/layout/ResultsLayout.tsx`), not `Message`. The tab order is now `Brief`, `Message`, `Review`, `Questions`. Arrow, Home and End keys and the links that switch tabs (`Ask` to a question, copy fallback to the brief, the mobile action) are unchanged. The guided tour still selects `Message` explicitly for its first steps. No existing test asserted the old default; the new one is `src/components/layout/resultsTabs.regression.test.tsx`.
- **New tests:** `src/core/questions.test.ts` asserts that mobile app, web app and branding questions contain no pages, ordering (`features`) or hosting question. `src/core/verifier.gates.test.ts` adds an `unless` clause case (the `if` case already existed).
- **Not added:** the plain-text snapshot of the v2 bakery brief. `src/pipeline.test.ts` already asserts it in full (`briefToPlainText(v2.brief)`), so no second copy was added.
## Docs audit corrections (Dec 2026)

- **Study D headline now shows the live run first:** extracted decisions **1.80/9** (108 of 540, `eval/study-d-live-raw.json`, 2026-12-14), down from **2.42/9** (145 of 540, `eval/study-d-raw.json`, 2026-12-11). Downgrades are shown as 2.02 per request in the live run (earlier 0.62). The old figure is kept beside the new one, labelled, in `README.md` and `docs/SUBMISSION.md`. Changed expectation: none in tests; the documented number changed.
- **Counts corrected to the code (follow-up correction):** `findVagueTerms()` currently uses 52 `VAGUE_TERMS` (the prior sentence in this log incorrectly said 48; that count is corrected here). Conflict detection covers the 4 `SINGLE_VALUE_DECISIONS` in `src/core/verifier.ts` (`deadline`, `budget`, `pages`, `revisions`), not 8.
- **Non-website kinds:** the docs said the checklist and questions are website-only and that no type detector exists. The code has a keyword guard (`src/core/projectKind.ts`) that changes questions and checklist rows for mobile app, web app and branding. In the live run, 6 of 7 non-website-labelled requests got no pages, ordering or hosting question. R07 still did, because its text names a business website (its stimulus label is `web_app`). The estimate is still priced for websites in INR. Per-type templates stay planned (section (i)).
- **Test totals:** `npm test` is `691` passed, `1` skipped, `61` files (was `574` in the README and `685` in `SUBMISSION.md`).

## Final accuracy pass: checklist and evidence gates (A1-A3)

- **Features status:** one confirmed feature now confirms the Features row even if a separate item is open. The row stays Unclear when an open point explicitly describes the whole feature set as undecided. Individual open features remain listed and questioned.
- **The open list item still gets asked:** question generation now keeps the Features question when an individual feature is unclear, even though the checklist row is Confirmed. This preserves the bakery ordering question and its existing number.
- **Changed expectations:** `src/core/checklist.test.ts` and `src/core/brief.test.ts` previously expected an individual unclear feature to make the entire row Unclear. The row now reflects whether any feature is confirmed; the individual point remains open and asked.
- **Changed expectations:** `src/pipeline.test.ts` now expects the bakery Features row to be Confirmed because `menu` is confirmed, while the open bakery feature keeps Q2. After Q2 is answered, the hedged blog remains in Open questions but does not create a second ordering question (`src/core/replyLinks.regression.test.ts`).
- **Pages conflicts:** a conflict is raised only when two confirmed points state different numeric page counts. A named page list no longer conflicts with its count.
- **Category gates:** the pages and content supplier checks inspect the complete sentence containing the grounded quote, so a short AI quote does not discard relevant context.
- Regression coverage: `src/core/checklist.test.ts`, `src/core/verifier.regression.test.ts`, and `src/core/verifier.gates.test.ts`.

## Accuracy evaluation now scores visible rows

- The offline evaluator now excludes checklist rows marked `notApplicable`, evaluates both the stored and live Study D runs, and captures a per-cell status snapshot in `eval/status-snapshot.json`.
- Baseline is commit `cc323b9` (the judge-tested code named in this prompt). Current-code results are regenerated with `PRECISION_REPORT` after the remaining accuracy changes and gold-label corrections.
- Intermediate A1-A3 measurement (before the remaining A fixes): stored run 90.5% precision / 85.8% recall (67/74, 67/78); live run 88.4% / 88.4% (69/78, 69/78). These are not the final A figures.

## Final accuracy pass: scope and value handling (A4-A7)

- Freelancer requests are clause-scoped. A request for the freelancer's timeline no longer downgrades a budget in the preceding clause. Freelancer roles and work requirements such as seasoned developers, UI/UX designers and Remote are filed under other as unclear.
- Conditional hedge scope: "if" in a purpose phrase ("so that if customers have questions") no longer hedges the preceding feature. An actual conditional still does.
- An ungrounded sibling value no longer makes its checklist row Unclear if another point for that decision is Confirmed.
- Vague modifiers are removed from a value when concrete content remains (basic SEO becomes SEO); distinctive, memorable and clear are now vague terms. Goal statements and quality-only feature values move to other with a reason.
- Changed expectation in src/core/verifier.gates.test.ts: the former B3 test expected basic SEO and easy content updates to be Unclear. The behavior now strips the vague modifier and confirms the grounded remainder. New regression cases cover goal and quality wording, clause scope, freelancer roles, and the checklist sibling rule.
- Changed expectation in src/core/verifier.gates.test.ts: a goal phrase previously remained under Features because the duplicate "other" copy was dropped. Goal-only values now consistently appear once under other with the "Goal, not a deliverable" reason.
- Follow-up regression: stripping all-vague Hinglish values now removes the leftover connector aur before checking for meaningful content, so sundar aur mast stays Unclear instead of becoming a confirmed connector.
- Quality-only features, standalone delivery steps (testing, launch, handover) and business-promotion goals now move to other, so process activities do not satisfy the product Features row.

## Final accuracy pass: prompt, gold corrections, and metric floors (A8-A10)

- The extraction prompt now asks for an Unclear point when a decision is explicitly raised but left open (A8).
- Gold corrections requested in the final review are recorded in eval/gold.json: R07 features and R08 pages are Unclear; R02/R03 hosting_domain are borderline; R13 data import is not treated as a content supplier. Provenance remains AI-drafted and not fully human-reviewed.
- Precision evaluation scores visible checklist rows only for both stored and live Study D files. eval/status-snapshot.json pins every current per-cell status. CI gates both files at >= 90% Confirmed precision and at least the measured post-A recall minus five percentage points (stored >= 90.8%, live >= 95.0%). These floors are tied to the A-complete measurements and are not recomputed upward from each future run.
- The previous B3 test and the bakery status expectations were updated only for the deliberate changes described above; their reasons are recorded in the preceding entries.

## Strict judge re-audit corrections (2026-12-14)

- Corrected the precision report's gold-set totals to match all 180 labels in `eval/gold.json` (30 Confirmed, 10 Unclear, 140 Missing, 14 borderline) and added assertions in `eval/precision.test.ts`; no gold labels or scores were changed.
- Removed the fixed-schema “Decisions Covered” metric from the Study D report generator and refreshed `eval/study-d-live-results.md`; its raw data still retains the per-decision statuses. Added a renderer assertion so that the 9/9-by-definition figure cannot return as a score.
- Corrected stale submission details: phone tab order, generated sample reply behavior, persisted Ignore behavior, nearest-answer hedge behavior, current evaluation dates, and duplicate heading. QA_REPORT's 2026-12-11 figures are now explicitly labelled historical.
- Tightened Round 3 evaluation denominators: free-text accuracy is measured per answerable question-answer pair; project-type labels must be adjudicated and frozen before implementation, including the R07 metadata/text discrepancy.
- Repaired control-character corruption in the older C1/C3/B5/B6 history entries.
- **C1–C3:** Landing intake exposes the persisted estimate preset before analysis; Off remains the default, and New request/demo loading retains the selected mode and rates. The estimate panel labels non-website rates as website-specific. Positional reply expected-count logic is exported from `src/core/replyparser.ts` for the UI hint. Rules recognize explicit `kal tak`/`parso tak` dates and non-numeric Hinglish budget cues, which become Unclear facts in rules-only mode. `src/core/spread.test.ts`'s ₹/day figures are labelled test-only; the v2 example places payment terms at Q6 and hosting at Q7.
- **D and QA addendum UI fixes:** Toasts replace the current notice, remain for four seconds, sit below the sticky header, and hide while the estimate drawer is open. The phone action opens v2 after a reply and shows “View v2 brief” when no questions remain. Added the question overflow cue, request strip stickiness, mobile scroll padding, progress scroll/Cancel, one reply live announcement, item-specific Add/Ignore labels and focus return, clipboard-denial wording, and the answered Pages missing-label fix. `src/components/uiAccessibility.regression.test.tsx` and `src/components/fixUi4.regression.test.tsx` cover shared behavior and layout rules.
- **QA addendum #1–#4:** Unmatched reply notes are kept across later coded answers and receive ids from the highest existing suffix. Re-analysis and Start over now confirm when edits, labels or replies would be discarded. Reply summaries use the number of still-open questions and report unparsed items separately; hedged-only replies are named as understood but left open. Drafts with no valid frozen question list rebuild numbering from the pre-reply questions when available.
- **QA addendum #5–#8 and feasibility flags:** Small-screen scroll padding accounts for the sticky header, bottom action bar and safe area. Add/Ignore focus moves to a remaining action or reply field; progress offers Cancel; answer completion moves the phone action to the v2 brief. Tight deadlines under three days and large feature sets paired with short time/small budgets show amber review cues rather than project facts.
- **Changed existing expectations:** rules-only end-to-end tests now accept the Hinglish low-budget cue as an Unclear budget fact; reply UI copy now says “Some parts were not understood. See below.” to match the addendum's count separation.
- The reply-parser expectation for `1b maybe 2c` now applies the unhedged `1b` and leaves only `2c` hedged, per QA finding #6; the hedge scope is the nearest following answer.
- `eval/replies.json`'s `rep-19` expected result changed for the explicitly requested `1b maybe 2c` behavior; the broader clause-level hedge tests remain unchanged. Rules-only Hinglish E2E expectations now allow the explicit budget cue to appear as Unclear.
- Unmatched reply fragments marked Ignore are persisted for the request and filtered from subsequent replies; old saved drafts default to an empty ignore list.
- `src/components/layout/DemoTour.test.ts`'s persisted-draft expectation now includes the defaulted `ignoredReplyParts: []` field. `src/core/verifier.gates.test.ts` adds a regression showing that `wireframes/mock-ups` is a design-process item, not a confirmed website feature; this prevents R10's remaining false-positive feature slot.

## Privacy masking fixes (15 Dec 2026, made between rounds)

Six inputs sent personal data to the server unmasked: "PIN code is" / "postal code" / "zip code" numbers, a bank account number after another masked ID, the end of a name written with double spaces, a name after "Hi!" or "Hello!", a PIN written as "City-400001", and t.me / x.com links and bare-domain query strings. Tests: `src/core/mask.privacy.regression.test.ts`. These are pattern rules, so other formats can still slip through.

## Round 3 (Dec 2026)

Details: `r3/WORKLOG.md` (step by step), `r3/EVAL-NOTES.md` (measurements), `docs/SUBMISSION.md` section (i). For when this work was done, see `docs/SUBMISSION.md` section "Work prepared before the window".

- **Project-type templates:** website, web app, mobile app and design / branding, detected and shown as a chip the user can change; per-type checklist rows, questions and brief wording (`src/core/projectTemplates.ts`); days-only estimate with no rupee figure for types without rates; recompute without a new AI call.
- **Verified free-text and Hinglish replies:** `/api/parse-reply` proposes answers with quotes; `src/core/replyVerifier.ts` applies only those whose quote is in the masked reply and that are not negated, hedged or conflicting; code-only fallback on any failure; coded replies never call the AI. "From the client, not matched to a question" is now "New from client".
- **Client scope pack:** print / PDF pack from the displayed brief, `BR-XXXX` version code, `APPROVE BR-xxxx` parsed before any other parsing; estimate only on opt-in. The approval is a browser-side mark, not a signature.
- **Bug fixes** from `r3/bug-table.md` (5 tests still expected-fail), derived brief lines in the third person, and a two-column results layout for screens 1024px and wider.
- **Deliberately changed test expectations** are listed per unit in `r3/WORKLOG.md`.
# Judge follow-up: grounding and missing-state clarity

- Value grounding now checks the combined text of all matched quote spans, so a value whose words are supported across multiple supplied quotes is not incorrectly downgraded. Added a regression for a compound value across two quotes.
- Rule-detected exclusions are no longer suppressed by an AI point that merely shares one word in the same clause. Suppression now requires coverage of every rule exclusion content word. Added a regression for a `mobile users` point beside an explicit `mobile app` exclusion.
- The Evidence pane explains that Missing means the client has not stated the item and advises asking via the question link or leaving it open. Added a markup regression.
- Clarified the README screenshot count (11 replay captures plus 2 live captures) and the unperformed manual review in the scope-pack plan row.
- Follow-up judge review: unmatched reply fragments now preserve Unicode letters and numbers; AI response parsing rejects empty/oversized quote payloads and caps accepted points at 40; the budget gate now treats a number attached to a non-monetary unit in the matched text as non-budget evidence. Regressions cover Devanagari reply text, malformed response shapes, and a page count near a vague budget statement.
- Corrected the architecture description to distinguish request-point verification from deterministic reply confirmation, and removed a duplicated summary sentence while adding the current extraction/stability caveat.
- Fixed the Node 20 test harness by providing its missing global `navigator` before dynamically importing `react-dom/client`; this unblocks the CI test step without changing app behavior. The full suite passes on Node 20 after the fix.
