# BriefReady — TryHackingMe Submission (Round 3 final)

## Summary for a judge

BriefReady turns a vague WhatsApp or email request into a brief grounded in the client’s words (exact match, or marked **Snapped** to a close source passage). Deterministic code checks AI-extracted request points; reply-confirmed points carry a **Client reply** label, and user changes are marked **Overridden by you**. These checks do not guarantee correct decision assignment or complete extraction. In the latest live Study D run, the model extracted 1.83/9 decisions per request, and the separate five-request stability check measured 57.0% mean extraction stability. Missing means the client has not supplied that detail in the request; the product asks follow-up questions and keeps unanswered decisions open. All three Round 3 improvements are built. Their results are internal development baselines, not independent accuracy estimates: project-type detection scored 10/12 on its original first run and 12/12 only after diagnosing examples from the same synthetic set; 14-request and 16-request holdouts are 11/14 and 16/16 after same-set tuning; Study D type labels are 20/20 on the existing set. Free-text and Hinglish replies scored 87.0% (114/131) on the first AI-drafted run, with later in-sample fixes; the scope-pack test matches 20/20 Study D cases after fixes informed by failures on that set. These figures use small AI-drafted datasets; the Study D labels were reviewed by the owner, while auxiliary labels remain unreviewed. First-run figures are reported before later in-sample ones. Current source candidate: `68e2084`; its local checks and deployment status are recorded below.

**What we did not measure:** we do not have an independent human-labelled holdout set for extraction or replies; the Study D score checks status agreement, not correct decision assignment or semantic quote support. The live extraction stability run covers five prompts, not a representative sample. The scope-pack 20/20 parity result is an automated test on the same Study D set, not a manual review of 20 exports. Playwright emulation is not a substitute for broad physical-device testing, and the browser-local approval mark is not a signed agreement.

## Submission index

| Item | Where it is (file or section, linked) | How to check it |
|---|---|---|
| Working link | [Live site](https://briefready-flame.vercel.app); [section (a), name and links](#a-project-name-team-and-links) | Open the site. The footer build stamp is the short git hash, so compare it with the build being reviewed. |
| Source repo | [GitHub repository](https://github.com/Ratnesh-101/briefready), [MIT](../LICENSE) | Open the repository and inspect the source (`LICENSE` is MIT). |
| Product PDF | [docs/BriefReady-Round3-Product.pdf](BriefReady-Round3-Product.pdf), product summary first, then this full document | Open the PDF. To rebuild it, install the stated dependency with `pip install markdown`, then run `python qa/pdf/build-product-pdf.py`. |
| Complete feature list | [section (c), completed features](#c-completed-features) | Read section (c). Distinguish completed features from the [Roadmap](#roadmap) and [Known limitations](#known-limitations) below. |
| Technical architecture and implementation summary | [docs/ARCHITECTURE.md](ARCHITECTURE.md); [section (d), technology and implementation](#d-technology-and-implementation-details) | Read both documents and compare the implementation summary with the repository source. |
| Improvements after Round 2, including the three named improvements | [section (i), Round 3 improvements](#i-round-3-improvements-delivered); [r3/WORKLOG.md](../r3/WORKLOG.md) | Check that section (i) covers all three named Round 3 improvements (1. Project-type templates, 2. Verified free-text and Hinglish replies, 3. Client scope pack and approval code) and describes the changes, then use the worklog to trace the work. |
| Testing details | [sections (e), evaluation and QA](#e-evaluation-and-qa-summary), and [(k), testing notes](#k-testing-notes); [current candidate verification](#current-candidate-verification-68e2084); [eval/r3/README.md](../eval/r3/README.md) | The package requires node >=20.18. `npm test` runs all unit, integration and qa suites. `node qa/proof/journey.mjs <url>` needs Playwright and prints page heights, axe counts, tab reachability and the approval result at 390x844 and 1280x800. The R3 README records frozen test sets with SHA-256 hashes. |
| Roadmap | [Roadmap](#roadmap) | Read the Roadmap section and compare planned work with completed features in section (c) and [Known limitations](#known-limitations). |

## Earlier verification record (18 Dec, commit `9ead5d7`)

Verification point: commit `9ead5d7ca3cd63955646488bc6c5b4dcee475bc3` on `main`, checked locally after the commit. Typecheck, lint, and build were run against this revision. The `1207` test count below was measured later on `dba4446` plus its working-tree documentation/UI changes; the `9ead5d7` snapshot had `1197` passing and `4` skipped.

| Check | Result exactly as recorded |
|---|---|
| `npx tsc -b` | Exit 0 on `9ead5d7`. |
| `npm run lint` | Exit 0 on `9ead5d7`; warnings, no errors. |
| `npm test` | 114 test files; 1197 passed, 4 skipped (1201 total) on `9ead5d7`. |
| `npm run build` | Passed on `9ead5d7`; one chunk-size warning. |
| Vercel deployment | GitHub commit status for `9ead5d7` was `success`. |
| Deployed-page Playwright smoke | HTTP 200; title `briefready`; heading `Turn vague client messages into briefs you can quote on.`; visible footer stamp `build 9ead5d7 - 2026-12-18`; 0 uncaught page errors. Read-only page load; no analysis submitted. |

The lint and build results should not be described as warning-free.

The [live site](https://briefready-flame.vercel.app) uses a short git hash as its footer build stamp. The original 11 PNG files in `docs/screenshots` were captured on 18 Dec from a local production build of app source `5e5c34c`, using the stored bakery fixture and rules-only flows. They are historical layout/fixture references. Four screenshots show the earlier live Playwright journey on `00fa1ed`; six newer captures document the live `68e2084` journey at 390px and 1280px.

**Earlier live check on 18 Dec 2026:** the deployed page returned HTTP 200 and Playwright observed the title, landing heading, footer build stamp `9ead5d7`, and no uncaught page errors. GitHub reported Vercel deployment success for the same commit. No text was sent for analysis. The follow-up deployment is recorded in the final verification table below.

## Current candidate verification (`68e2084`)

| Check | Result |
|---|---|
| `npx tsc -b` | Passed on committed candidate `68e2084`. |
| `npm run lint` | Exit 0; existing warnings remain. |
| `npm test` | 116 files passed; 1,226 passed, 4 skipped (1,230 total). |
| `npm run build` | Passed; existing chunk-size warning. |
| GitHub / Vercel | Push and deployment succeeded for app candidate `68e2084`; the public page footer showed `build 68e2084 - 2026-12-19`. |
| Playwright, deployed site | Journey passed at 390×844 and 1280×800 on `68e2084`; all 41/41 and 43/43 visible controls were tab-reachable, axe found 0 serious / 0 critical violations at both sizes, sample reply applied, and scope pack `BR-C478` approved in-browser. Results page heights: 2280px / 1888px. This does not certify physical iPhone/Safari behavior. |
| Question coverage | `eval/question-coverage.test.ts`: all 60 stored analyses passed applicable Missing/Unclear question-key coverage; rules-only mode covered all template priority questions. This is fixture-level question mapping evidence, not semantic adequacy or live accuracy. |
| Screenshots | Six captures from the deployed `68e2084` journey are listed in section (j), at both 390×844 and 1280×800. |

## Earlier release verification (`00fa1ed`)

The earlier app implementation at `00fa1ed` passed the live Playwright journey. GitHub reported Vercel success for that commit, and the journey observed the matching footer stamp, exercised the analysis/reply/scope-pack flow, and completed at phone and desktop viewports. These results are historical; current-candidate measurements appear above.

| Check | Result |
|---|---|
| `npx tsc -b` | Passed (exit 0). |
| `npm run lint` | Passed (exit 0); existing warnings remain. |
| `npm test` | 116 test files passed; 1226 passed, 4 skipped (1230 total) on candidate `68e2084`. |
| `npm run build` | Passed; existing chunk-size warning. |
| GitHub/Vercel (deployed) | Vercel status for `00fa1ed`: `success` (`Vercel – briefready:success`). |
| Playwright, deployed site (`00fa1ed`) | Fresh analysis journey passed at 390×844 and 1280×800; footer showed `build 00fa1ed - 2026-12-19`. All 41/41 and 43/43 visible controls were tab-reachable; axe found 0 serious and 0 critical violations at each size. Reply applied; scope pack `BR-C478` approved in-browser at both sizes. Results page heights: 2280px and 1888px. This journey did not certify physical iPhone/Safari behavior. |
| Screenshots from the final journey | [`2026-12-19-live-results-390.png`](screenshots/2026-12-19-live-results-390.png), [`2026-12-19-live-scope-pack-390.png`](screenshots/2026-12-19-live-scope-pack-390.png), and the corresponding `-1280` captures. All four were taken from deployed commit `00fa1ed`. |
| Latest code fix (`00fa1ed`) | `npx tsc -b`, `npm run lint`, `npm test`, and `npm run build` passed locally; tests: 114 files, 1214 passed, 4 skipped. `npm run eval` also passed (37 passed, 2 skipped). Lint had existing warnings and build had the existing chunk-size warning. The live root page returned HTTP 200. |

**Key recent commits by purpose:**

| Commit | Purpose |
|---|---|
| `5e5c34c` | Docs: qualify local masking as best-effort (and app source for the 11 refreshed screenshots) |
| `7316494` | UI fixes: sticky column bounds, wrapping type chips, deduplicated notes, single open count, copied message reset |
| `9ead5d7` | Docs: record iPhone check and exploratory QA results |
| `4092d1f` | Code fix: close judge-found verifier and project-type gaps (earlier deployed revision) |
| `dba4446` | Docs: clarify evaluation baselines and timestamps |
| `2b58e8e` | UI/docs: code-checked labels, browser-only approval notice, evaluation caveats and reconciliation |
| `3d73c0e` | Parser safeguards: reject malformed pass counts and preserve meaningful unmatched reply text; final live journey and screenshots |
| `6b17377` | Fix multi-quote grounding, exclusion suppression, and Missing-state guidance |
| `00fa1ed` | Preserve Unicode reply fragments, cap malformed AI payloads, and tighten the budget gate |

The app implementation `68e2084` has the current Playwright journey recorded above. The owner’s iPhone 15 Safari check remains a separately reported smoke check, not a repeatable physical-device suite.

The follow-up code fixes `6b17377`, `00fa1ed`, and `68e2084` additionally correct multi-quote value grounding within a single sentence, prevent a partial AI-value overlap from suppressing a rule-found exclusion, clarify Missing decisions in the Evidence panel, preserve Unicode reply fragments, cap malformed AI response payloads, separate branding concept-count and usage-rights decisions, keep questions for still-open facets, and stop bare page counts from passing the budget gate. The latest code was covered by a fresh full Playwright journey on `68e2084`.

## How to verify the headline numbers

These are the supplied verification paths and recorded figures. A stored or offline result is not a fresh live run, and an in-sample result is not a fresh-set result.

| Claim | Command or file | What you should see |
|---|---|---|
| Study D precision and recall | `npx vitest run eval/precision.test.ts` | The command runs offline from stored runs. Under the owner labels, stored results are 100.0% (62/62) precision and 89.8% (62/69) recall; latest live results are 100.0% (66/66) and 95.6% (66/69). With the three disputed R07, R08 and R13 cells counted at the AI-second-opinion labels, recall is 86.1% (62/72) stored and 91.6% (66/72) latest live (precision remains 100.0%). The stricter vague-value gate trades recall for stricter Confirmed labels. |
| Project-type accuracy | [`r3/EVAL-NOTES.md`](../r3/EVAL-NOTES.md) and current recheck against `eval/r3/fresh-requests.json` | Original first run was 10/12. Current code gets 12/12 after diagnosing F03/F05 from the same file, so the recheck is tuned/in-sample. Existing synthetic holdouts currently score 11/14 and 16/16 (both tuned/in-sample; first runs were 7/14 and 14/16); none are human-reviewed. |
| Two holdout-type report sets | `npx vitest run eval/holdout-types.test.ts eval/holdout-types-2.test.ts`; writes `eval/holdout-types.md` and `eval/holdout-types-2.md` | First runs: 7/14 and 14/16. Current results, now in-sample: 11/14 and 16/16. |
| ASI adversarial results | `npx vitest run eval/asi-adversarial.test.ts`; writes `eval/asi-adversarial.md` | 160 ASI1-drafted cases. Latest run after the judge fixes: approval 32/40, replies 37/40, masking 40/40 and project type 40/40. These are tuned, in-sample results, not independent validation. |
| Reply scoring on 40 AI-drafted replies | `npx vitest run eval/r3-replies.test.ts`; supporting set information is in [`eval/r3/README.md`](../eval/r3/README.md) | Plain parser: 25.2% (33/131). The first AI-assisted run scored 87.0% (114/131), with 0 wrong option letters and 4 unexpected answers; the same cases were later used for fixes, so this is not an independent holdout score. The final in-sample run has 0 wrong options, 0 unexpected answers, 0 ungrounded answers, and 0 dropped text under the revised metric. The replies are AI-drafted and unreviewed by a person. |
| Scope pack agrees with the visible brief | `qa/scopePack.test.ts`, included in the suites run by `npm test` | Automated test-set parity on all 20 Study D requests; failures on this same set informed fixes, so this is in-sample, not independent validation. |
| Live extraction stability | [`eval/live-results.md`](../eval/live-results.md); `LIVE=1 LIVE_RUNS=3 npx vitest run eval/eval.test.ts` (requires API key and `OPENAI_MODEL`) | The latest five-request run measured 57.0% mean stability; earlier sessions measured 74.2% and 66.7%. The cause of the decline has not been isolated. |

Running the eval tests rewrites tracked report files, including files such as `eval/asi-adversarial.md`; `git checkout` restores them. Check the working tree before treating a rewritten report as the original stored evidence.

The AI-drafted Study D gold labels were reviewed and accepted by Ratnesh Singh on 18 Dec 2026. Auxiliary AI-drafted reply/type sets remain unreviewed. Study D measurements remain in-sample on 20 distinct requests. Every model measurement used `gpt-6-luna`; other models are untested.

## Known limitations

Consolidated summary of limitations (detailed sections remain in [section (g)](#g-known-limitations) and [section (l)](#l-what-does-not-work-yet)):

- **Project-type detection can miss requests.** Keyword-based detection still misses some requests. A user should check the detected project type and use the chip to correct it. Tracked in [section (d)](#d-technology-and-implementation-details), [section (i), item 1](#1-project-type-templates), and [section (l)](#l-what-does-not-work-yet).
- **Some content is over-masked.** A user may see more content masked than necessary. Tracked in [section (g)](#g-known-limitations) and [section (k)](#k-testing-notes).
- **The fallback rate limiter can be bypassed.** Without the optional Upstash variables, rate limiting falls back to in-memory, and rotating IPs can bypass that limiter. A deployment should not treat the fallback as shared, robust abuse protection across IP addresses. Tracked in [section (d)](#d-technology-and-implementation-details) and [section (g)](#g-known-limitations).
- **The Upstash limiter uses a fixed window.** Its window is fixed, not sliding. Users and operators should not expect sliding-window rate-limit behavior. Tracked in [section (d)](#d-technology-and-implementation-details) and [section (k)](#k-testing-notes).
- **A client reply can appear as two fragments.** A reply that mixes an answer with extra words can appear as two fragments under "New from client". A user may need to read those fragments together to understand the reply. Tracked in [section (k)](#k-testing-notes) and the reply evaluation material in [`eval/r3/README.md`](../eval/r3/README.md).
- **R08 has a limited independence caveat.** The owner-adjudicated R08 gold cell agrees with the system's own output. This limits that cell's value as an independent check of the output and matters when choosing between the reported precision and recall readings. Tracked in [`eval/precision.md`](../eval/precision.md).
- **Auxiliary evaluation evidence remains AI-drafted and unreviewed.** The Study D gold labels were reviewed and accepted by the owner; the 40 replies, fresh type requests, and holdout/adversarial labels were not. Study D numbers are still in-sample and are not a held-out accuracy estimate. Tracked in [section (e)](#e-evaluation-and-qa-summary) and the evaluation reports under `eval/`.
- **Several strong results are in-sample or first-run results.** The current 11/14 and 16/16 type results and the ASI adversarial results are in-sample. Fresh-set type accuracy was 10/12 on its first run, and the reply result of 0 wrong options was also on the first run. Users should not read these as guaranteed fresh-set or repeat-run performance. Tracked in [`eval/holdout-types.md`](../eval/holdout-types.md), [`eval/holdout-types-2.md`](../eval/holdout-types-2.md), [`eval/asi-adversarial.md`](../eval/asi-adversarial.md) and [`eval/r3/README.md`](../eval/r3/README.md).
- **Live extraction is not stable on every run.** Reported live extraction stability is 57% across runs. A user can receive different extraction results across runs and should not rely on identical output. Tracked in [section (e)](#e-evaluation-and-qa-summary), [section (g)](#g-known-limitations), and [`eval/live-results.md`](../eval/live-results.md).
- **Only one model has measurement support.** Every measurement used `gpt-6-luna`; other models are untested. A user selecting another `OPENAI_MODEL` should not expect the reported measurements to apply. Tracked in [section (d)](#d-technology-and-implementation-details) and [section (e)](#e-evaluation-and-qa-summary).
- **AI mode requires local configuration.** Without an API key, the app runs in rules-only mode and shows the "Rules-only mode" banner with a Try AI again button. AI mode needs `OPENAI_API_KEY` and `OPENAI_MODEL` in `.env.local` and `npx vercel dev`. `OPENAI_TEMPERATURE` and `OPENAI_PASSES` are optional, with `OPENAI_PASSES` defaulting to 2. A user without this configuration is not using AI mode. Tracked in [section (d)](#d-technology-and-implementation-details) and this section.
- **Reply evaluation reproducibility:** the 40-reply fixture `eval/r3/replies-freetext.json` is tracked in this repository, so the offline harness is reproducible from this checkout. Reproducing the live model run also requires OpenAI credentials and the recorded model configuration. The replies remain AI-drafted and not human-reviewed.
- **Approval is not a signature.** Approval is a browser-side mark, not a signature, and its 4-hex-digit code can collide. A user should not treat the mark as a signature or the code as guaranteed unique. Tracked in [section (e)](#e-evaluation-and-qa-summary) and [section (l)](#l-what-does-not-work-yet).
- **Physical-device and browser coverage is narrow.** The owner reports opening the live site on an iPhone 15 in Safari and that it seemed fine; the steps, OS/browser versions, and a recording were not logged. This was a smoke check, not feature-by-feature Safari QA. An earlier hand check on a OnePlus Nord CE 6 in Brave on 17 Dec 2026 also reported no problems, with steps not itemised. Playwright emulation was used for the repeatable measurements. Tracked in [section (k), testing notes](#k-testing-notes), with the automated journey check in `qa/proof/journey.mjs`.
- **The screenshots use replayed data.** The 11 historical PNG files are from a local production build of app source `5e5c34c`, not a live model run. They are historical layout references; later follow-up commits changed source code and the scope-pack UI. A separate Playwright page load at the earlier verification point confirmed the then-deployed stamp and landing page without submitting a fresh analysis. Tracked in [section (j)](#j-screenshots) and `docs/screenshots`.

- **Product PDF:** `docs/BriefReady-Round3-Product.pdf` (generated from this document by `qa/pdf/build-product-pdf.py`) and includes the owner's contribution account (section (m)).

- **1.83/9 extracted** (Confirmed + Unclear of 9) on the latest live Study D run: 110/540 slots (85 Confirmed, 25 Unclear, 430 Missing), 20 requests × 3 runs, 0 failed. The earlier Dec 11 run extracted 2.42/9; the previous Dec 14 live run also extracted 1.83/9.
- **Internal regression baseline, not independent accuracy:** status-only Confirmed precision/recall against the AI-drafted, owner-reviewed Study D set are, under the owner's labels, stored **100.0% (62/62) / 89.8% (62/69)** and latest live **100.0% (66/66) / 95.6% (66/69)**. Each raw file covers 60 analyses of 20 requests; 447 of 540 possible request/decision/repeat rows are applicable after excluding project-type `notApplicable` rows. This does not score quote correctness or decision assignment. With R07/R08/R13 at the AI-second-opinion labels, recall is **86.1% (62/72)** stored and **91.6% (66/72)** live. See [`eval/precision.md`](../eval/precision.md).
- Secondary, self-consistency check only: **0 invented Confirmed points** in all 60 runs (the verifier's own grounding functions; not a test of accuracy).
- **Known weak spots:** live stability is 57.0% across 3 runs (explained in section (e)); maintenance and payment terms were not asked in the earlier 0/60 measurement (they are asked in the live run, see the Study D section); the INR estimate exists only for websites (other project types get a days-only estimate); the full list is in section (l) "What does not work yet".
- **Screenshots:** 11 captures in `docs/screenshots/` (10 original views plus the post-reply phone v2 view), refreshed on 2026-12-18 from a local production build of app source `5e5c34c` (Playwright, Chromium emulation). The results use the checked-in saved-state fixture; the local preview has no analysis API, so these images are not evidence of a fresh model run. The UI changed in `7316494` within that interval, so that earlier no-UI-change claim was incorrect. These historical captures do not show every later UI state.
- **Round 3:** the three planned improvements are built: project-type templates, verified free-text and Hinglish replies, and a client scope pack with an approval code (section (i): plan, what was built, evidence, gaps). Baselines, with caveats: project type correct on **10/12** first run of a synthetic set (AI-written and AI-labelled); free-text replies **114/131 (87.0%)** answers correct with **0** wrong options on the first run, before the cases were later used to diagnose and fix issues (AI-drafted replies, not human-reviewed); scope pack matches the on-screen brief on **20/20** Study D requests (`qa/scopePack.test.ts`).
- **When the work was done:** see the section "Work prepared before the window" in this document.

---

## (a) Project Name, Team, and Links

- **Project name:** BriefReady
- **Team:** Creed (solo: Ratnesh — Ratnesh Singh)
- **Context:** TryHackingMe Round 3 final (built on the Round 2 product)
- **Live app:** https://briefready-flame.vercel.app
- **Repository:** https://github.com/Ratnesh-101/briefready

---

## (b) Description

BriefReady turns messy freelance client messages (from WhatsApp, email, or call notes) into a quote-grounded, code-checked project brief and ready-to-send WhatsApp follow-up questions. Message points are grounded in the client's words by an exact match or marked **Snapped** when a close passage is aligned to the source; reply-confirmed points carry a **Client reply** label, and user label changes are marked **Overridden by you**. These checks do not guarantee correct decision assignment or complete extraction; measured status agreement is in [`eval/precision.md`](../eval/precision.md). Personal contact details and Indian IDs/financial numbers are masked locally in the browser before any network request, an AI model (`gpt-6-luna`, two-pass extraction by default) only *proposes* candidate points with source passages inside a strict JSON schema, and deterministic TypeScript code (`src/core/verifier.ts`) checks the match, flags hedging, exclusions, and conflicting statements, detects the project type (website, web app, mobile app, design / branding; the user can change it) and builds that type's scope checklist and editable `v1`/`v2` brief, parses short coded client replies strictly without guessing, applies free-text and Hinglish replies only when the AI's proposed answer quotes the reply and passes code checks, exports a client scope pack with a `BR-XXXX` version code for WhatsApp approval, and optionally computes a private effort range (`Scope Spread`; rupees for websites only) that is never shared with the client unless the user opts in for the pack.

---

## (c) Completed Features

1. **Landing intake & embedded masking preview (`src/components/layout/RequestInput.tsx`, `src/components/layout/PreviewBox.tsx`, `src/components/layout/HowItWorks.tsx`, `src/components/layout/DemoTour.tsx`)** — Presents the `"AI proposes · code verifies"` badge, large prompt card with live character counter and `Ctrl/⌘ ↵` shortcut, four example chips (`Bakery website`, `Short & vague`, `Clothing store`, `Gym (Hinglish)`), **Take a 60-second guided tour** (`DemoTour`), four **How it works** cards, and a 3-item trust row. Clicking **Analyse message** (or an example chip) locks the top textarea and opens the editable **What will be sent** `PreviewBox` inline inside the prompt card with hidden contact placeholders, removable `Name:` / `Address:` / `Private:` chips to unmask false positives, and a **Mark private** (`[private]`) selection button; once analysed, the prompt collapses into a compact **Request** bar with **Edit request**.
2. **Browser PII, Indian ID, name & address masking (`src/core/mask.ts`, `src/core/maskNames.ts`)** — `maskPersonalInfo()` locally masks emails (`[email]`), URLs (`[link]`), UPI IDs (`[upi]`), GSTIN (`[gstin]`), PAN (`[pan]`), IFSC (`[ifsc]`), triggered bank account numbers (`[account]`), Aadhaar (`[aadhaar]`), phone numbers (`[phone]`), and triggered PIN codes (`[pin]`) in strict precedence order before any API call, with currency guards so budgets and order numbers stay intact. Composing on top via `maskAllPersonalInfo()`, `src/core/maskNames.ts` applies best-effort, user-controlled deterministic rules for person names (`[name]`), street addresses and 6-digit Indian PIN codes (`[address]`), plus manual `[private]` selections.
3. **Analysis status view, error boundary, build stamp & toast feedback (`src/components/layout/LoadingProgress.tsx`, `src/components/layout/ErrorBoundary.tsx`, `src/components/layout/SiteFooter.tsx`, `src/components/Toast.tsx`, `src/hooks/useAnalysis.ts`)** — Displays a 4-step `LoadingProgress` status card (`Masked`, `Rules checked`, `AI proposing points`, `Code verifying`) alongside a 3-column workspace skeleton while `/api/analyse` runs (`"AI proposing points"` renders during the async request, with `"Still working..."` after `8s`), wraps the results workspace in `<ErrorBoundary>` with staged recovery (keeping `requestText` safe), displays a build stamp (`build <hash> - <date>`) in `SiteFooter`, and surfaces styled, accessible toast notifications via `ToastProvider` / `useToast` on brief copy and reply application.
4. **Light & dark themes with self-hosted Geist fonts (`src/components/ThemeToggle.tsx`, `src/styles/tokens.css`, `src/styles/base.css`)** — Uses self-hosted `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` (zero external font CDNs) and light/dark CSS variable palettes toggled from `SiteHeader`, persisted under `localStorage` key `briefready:theme`, and defaulting to `prefers-color-scheme` (synced early in `index.html`).
5. **Highlighted client message (`src/components/OriginalPane.tsx`, `src/components/marks.tsx`)** — Renders the masked client message with interactive highlighter spans (`Selected`, `Confirmed`, `Unclear`, `Hedged`, `Conflict`, `Excluded`, `Vague term`), linking source quotes to Evidence cards via click or keyboard, with a `Clear highlight` reset and `MarkLegend`.
6. **Evidence pane, Missing decisions links & vague-term flags (`src/components/PointsPane.tsx`, `src/core/rules.ts`)** — Lists **Missing decisions** with `Ask → Q{n}` anchor links directly into the WhatsApp questions bubble, followed by points that passed the code checks, each grounded in the client’s words (exact match, or marked Snapped), status badges (`Confirmed`, `Unclear`, `Hedged`, `Conflict`, `Excluded`), meta tags (`found by rules`, `Snapped`, `Overridden`, `Client reply`, `Superseded`), verification reasons, `Ask → Q{n}` links on unclear items, manual `Change label` + optional reason, and dropped ungrounded AI suggestion count. `findVagueTerms()` detects the 52 English and Hinglish entries of `VAGUE_TERMS` (`src/core/rules.ts`) surfaced inline in `OriginalPane`.
7. **Per-type scope checklist & editable brief (`src/core/projectTemplates.ts`, `src/core/checklist.ts`, `src/core/brief.ts`, `src/components/BriefEditor.tsx`; the section heading reads "Code-checked brief", which is UI text and means the points passed the code checks)** — Tracks the project type's decisions (website 10, web app 8, mobile app 8, design / branding 9, from `PROJECT_TEMPLATES`) as `confirmed`, `unclear`, `missing`, or `not_checked` inside **Deliverables checklist**. The brief has up to 8 sections: `Project`, `Timeline`, `Confirmed requirements`, `Budget and revisions` (when there is a budget or revisions line), `Out of scope` (when something is excluded), `Deliverables checklist`, `Open questions`, and `Your terms` (when it has lines; never copied). It has auto-wrapping inline editing, dashed `To be confirmed` pills, `Show v1` / `Show v2`, `Updated` badges, and `Reset edits`. The Study D score uses 9 decisions (`design_style` is excluded).
8. **Summary bar & responsive workspace (`src/components/layout/SummaryStrip.tsx`, `src/components/layout/ResultsLayout.tsx`, `src/components/layout/MobileActionBar.tsx`, `src/components/layout/SiteHeader.tsx`, `src/components/layout/SiteFooter.tsx`)** — `SummaryStrip` shows `v1`/`v2` and `Code-checked`/`Rules-only` status, the **Project type** chip, question count, `Confirmed`/`Unclear`/`Missing`/`Vague` counts, **Your estimate**, **Scope pack** with its approval status, and a **Copy brief** split button (`Plain text` / `Markdown`), plus an amber rules-only banner with **Try AI again**. `ResultsLayout` (Round 3) renders 2 columns at `>= 1024px` (brief on the left; questions, **Copy for WhatsApp** and the reply box sticky on the right; the right column is narrower below 1280px), with the client message and the review merged into one **Evidence** area that is closed by default; 1 column at `768–1023px`; and segmented tabs (`Brief`, `Message`, `Review`, `Questions`) on phones (`< 768px`); results open on `Brief`.
 9. **WhatsApp follow-up questions (`src/core/questions.ts`, `src/components/QuestionsView.tsx`)** — Generates plain-text multiple-choice (plus open-ended deadline) questions from the project type's `questionPriority` (`src/core/projectTemplates.ts`: website 10, web app 8, mobile app 8, design / branding 9 possible slots). At most 6 open questions appear in the main list; additional open questions follow under "More questions (optional)". Any still-open decision with a configured question is included even if another facet is confirmed. After a reply, answered questions are left out and the rest keep their numbers. Questions appear inside a keyboard-focusable (`tabIndex={0}`) outgoing WhatsApp-style bubble (`#DCF8C6` light / `#005C4B` dark) with `#question-{n}` targets, `Copy for WhatsApp`, and a manual-copy textarea fallback.
10. **Client reply parser & `v2` brief (`src/core/replyparser.ts`, `src/components/ReplyBox.tsx`, `src/pipeline.ts`)** — Parses numbered (`1b 2a 3c`, `1) b`, `Q1 b`, multiline) and exact-length positional (`bacdab`) client replies under a strict never-guess rule. Clean answers become confirmed `Client reply` points that supersede prior `Unclear` points and update the brief to `v2` with `Updated` badges; hedged, negated, out-of-range, or conflicting tokens remain under **Still open, not guessed** with an amber callout and **Try a sample reply**, which is generated from the current question list. Reply text that matches no question is listed under **New from client** (renamed in Round 3 from "From the client, not matched to a question") with **Add to brief** / **Ignore**; ignored parts persist for the request and added lines are retained across later replies. Free-text and Hinglish replies (Round 3) go through a separate AI-proposal path checked by code; see section (i), item 2.
11. **Verification label sub-types & quote snapping (`src/core/verifier.ts`, `src/core/normalise.ts`)** — Assigns deterministic sub-labels `excluded` (English/Hinglish negation in the clause -> moved to **Out of scope**), `hedged` (uncertainty cues -> `Unclear`), and `conflict` (disagreeing confirmed values across the 5 `SINGLE_VALUE_DECISIONS`—deadline, budget, pages, revisions, and concept_count—in `src/core/verifier.ts` -> `Unclear`). `normalise()` + `findInOriginal()` normalise case, curly quotes, dashes, whitespace, and English number words with original-index tracking (`toOriginal`/`toOriginalEnd`) and a 70%–130% word-window `>= 90%` overlap fallback (`Snapped`), dropping ungrounded suggestions.
12. **Manual override with reason (`src/pipeline.ts`, `src/components/PointsPane.tsx`)** — Lets the user toggle any extracted point between `Confirmed` and `Unclear` with an optional reason (`Overridden by you: ...`), immediately recomputing the checklist, brief, and follow-up questions.
13. **Rules-only fallback & rule-based exclusion safety net (`src/pipeline.ts`, `src/core/exclusions.ts`, `src/core/checklist.ts`)** — When `/api/analyse` is unreachable, rate-limited, or errors (`aiAvailable: false`), BriefReady runs deterministic vague-term checks, `chrono-node` + Hinglish date detection (`aaj`, `kal tak`, `parso tak`, `agle hafte`, `agle mahine`; standalone `kal` remains ambiguous), and `detectExclusions()` (also active in AI mode and tagged `found by rules`); marks `Timeline` `unclear` with rule evidence if a date is found (otherwise `not_checked`), still shows the standard follow-up questions, and shows the amber rules-only banner with **Try AI again**.
14. **Scope Spread private estimator (`src/core/spread.ts`, `src/components/SpreadDrawer.tsx`, `src/components/SpreadPanel.tsx`)** — Off by default; opened from **Your estimate** in `SummaryStrip` inside an accessible right-side `SpreadDrawer` (bottom sheet `< 720px`) with segmented presets (`Off`, `Student`, `Mid-level`, `Studio`, `Custom rates`), editable day/rupee rates, a visual range bar, `below_estimate` budget warnings (`parseBudgetMaxRupees`), effort-impact question re-ranking (`orderQuestionsBySpread` preserving `ALWAYS_ASK`), and `"Private: never included in anything you copy."`. Rupee rates and the budget warning apply to websites only; web app, mobile app and design / branding get a days-only range from their template's estimate items and no rupee figure (`src/core/spread.ts`, `SpreadPanel.tsx`). The estimate goes into the scope pack only if the user switches it on there.
15. **Rate limiting, health check & client timeout/retry (`api/_lib/ratelimit.ts`, `api/health.ts`, `api/_lib/health.ts`, `src/hooks/useAnalysis.ts`, `vercel.json`)** — `checkRateAsync()` enforces 15 requests per 10 minutes per validated client IP (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`, bounded `isIP()`) via Upstash Redis REST (`2,000 ms` timeout) when configured, failing open to a bounded (`1,000`-entry) per-instance `Map` otherwise. `GET /api/health` caches limiter/Upstash health for `30s` (`checkHealthCached`). On the client, `useAnalysis` uses a `25,000 ms` `AbortController` timeout with one automatic retry on network/timeout/5xx (never on 4xx/429), `Retry-After` cooldown handling on `429`, and run-sequence cancellation. `vercel.json` sets `maxDuration: 30` on `api/analyse.ts` and security headers.
16. **Browser `localStorage` drafts & Copy formats (`src/state/persistence.ts`, `src/core/brief.ts`)** — Automatically persists and restores masked `requestText` (`maskAllPersonalInfo()`), `analysedText`, `aiInput`, `labelOverrides`, `briefEdits`, `replyPoints`, `spreadMode`, `spreadRates`, and (Round 3) `projectKind`, `includeEstimateInPack` and `packApproval` under `briefready:state:v1` (older drafts still load), and copies the displayed `v1`/`v2` brief as plain text or Markdown (verifying clipboard write success before showing `✓ Copied`).
17. **Project-type templates (Round 3; `src/core/projectKind.ts`, `src/core/projectTemplates.ts`, `SummaryStrip.tsx`)** — See section (i), item 1.
18. **Verified free-text and Hinglish replies (Round 3; `api/parse-reply.ts`, `src/core/replyVerifier.ts`, `src/hooks/useBriefState.ts`, `ReplyBox.tsx`)** — See section (i), item 2.
19. **Client scope pack and approval code (Round 3; `src/core/scopePack.ts`, `src/components/ScopePackModal.tsx`, `src/styles/print.css`)** — See section (i), item 3.

---

## (d) Technology and Implementation Details

### Stack

- **Frontend:** React 19 (`^19.3.1`), TypeScript (`~7.0.2`), Vite 6 (`^6.4.6`), `chrono-node` (`^2.10.3`), `@fontsource-variable/geist` (`^5.3.1`), `@fontsource-variable/geist-mono` (`^5.3.1`), and six plain CSS files (`src/styles/tokens.css`, `base.css`, `components.css`, `landing.css`, `workspace.css`, and the Round 3 `print.css` for the scope pack) with light/dark theme tokens (`[data-theme="dark"]` and `@media (prefers-color-scheme: dark)`). No UI component kits, Tailwind, CSS-in-JS, or external font CDNs.
- **Backend / Hosting:** Vercel Serverless Functions (`api/analyse.ts`, `api/parse-reply.ts` (Round 3), `api/health.ts`, `@vercel/node` `^38.0.0`, `vercel.json` `maxDuration: 30`) calling OpenAI Chat Completions (`fetch`) with parallel multi-pass extraction (`callOpenAIMultiPass()`).
- **Testing & Lint:** Vitest (`^4.1.12`), `oxlint` (`^1.94.0`).

### Pipeline Architecture

```text
Client message (browser)
  │
  ▼
[1. mask]         src/core/mask.ts + src/core/maskNames.ts -> maskPersonalInfo() + detectNamesAndAddresses() / applyNameAndAddressMasks()
  │               Masks email -> url -> upi -> gstin -> pan -> ifsc -> account -> aadhaar -> phone -> pin, then rule-based names/addresses/PINs and manual [private]
  │               User reviews/unmasks chips, marks private ranges, or edits embedded PreviewBox inside the prompt card
  ▼
[2. rules]        src/core/rules.ts + src/core/exclusions.ts
  │               Vague terms (52 VAGUE_TERMS entries), chrono-node + aaj/parso/agle hafte/agle mahine dates, rule exclusions
  │               Project type: projectKindOf() in src/core/projectKind.ts (user can override with the chip)
  ▼
[3. AI proposes]  POST /api/analyse  ──(error / timeout / 429)──► rules-only fallback (aiAvailable: false)
  │               api/analyse.ts -> ratelimit.ts -> callOpenAIMultiPass() (OPENAI_PASSES default 2, gpt-6-luna)
  ▼
[4. verifier]     src/core/verifier.ts -> verify()
  │               Sole authority for "confirmed": grounds quotes, checks valueInSpans(),
  │               assigns excluded / hedged / conflict sub-labels, drops ungrounded points
  ▼
[5. checklist]    src/core/checklist.ts + src/core/projectTemplates.ts -> the project type's decisions (10 / 8 / 8 / 9)
  │
  ▼
[6. brief]        src/core/brief.ts -> editable brief, up to 8 sections (plain text / Markdown)
  │
  ▼
[7. questions]    src/core/questions.ts -> WhatsApp questions (first 6 = main list, rest under "More questions (optional)")
  │               (ranked by src/core/spread.ts if a preset is active)
  │
  ├──► ReplyBox: "APPROVE BR-xxxx" -> src/core/scopePack.ts (checked first, no network call)
  │             coded reply -> src/core/replyparser.ts (no AI call)
  │             free text left open -> POST /api/parse-reply -> src/core/replyVerifier.ts -> v2 brief diff
  ├──► ScopePackModal -> src/core/scopePack.ts (pack from the displayed brief, BR-XXXX code, print.css)
  └──► SpreadDrawer / SpreadPanel -> private "your estimate" (only in the pack if the user opts in)
```

### Verifier Rules (Plain Words)

In `src/core/verifier.ts` (`verify()`), every proposed point (whether from AI or `detectExclusions()`) goes through deterministic checks:

1. **Quote grounding (`findInOriginal`)**: Each quote is matched against the masked request after normalisation (lowercasing, straight quotes, standard dashes, collapsed whitespace, English number words to digits). If no exact normalised match exists, a 70%–130% word-window fallback checks for `>= 90%` word overlap (`Snapped`). If **no** quote matches, the point is **dropped**.
2. **Value containment (`valueInSpans`)**: For `deadline`, `chrono-node` verifies that the day and month of `value` match a date parsed in the quote span(s). For all other decisions, every number in `value` and every non-stopword content word (ignoring filler verbs like `need`/`provide` when other words remain, with light suffix stemming) must appear in the matched span(s); otherwise the point becomes `Unclear` (`value goes beyond the quote`).
3. **Exclusion (`hasNegationBefore`, `hasHindiNegation`)**: Clauses split on `. , ; ! ?` newlines and `but`. English negation cues before the value (excluding `NEGATION_EXCEPTIONS` such as `no later than`) or Hindi-English negation cues (`nahi chahiye`, `zaroorat nahi`, `mat banao`, `chhod do`, `nahi`, `nahin`, `mat`, `bina`, etc.) anywhere in the clause outside the value assign sub-label `Excluded` -> **Out of scope**.
4. **Hedging (`hasHedge`)**: Non-excluded clauses (with `NEGATION_EXCEPTIONS` stripped so `later` in `no later than` does not trigger) are checked for uncertainty cues (`maybe`, `might`, `if possible`, `later`, `probably`, `shayad`, `ho sakta hai`, `dekhte hain`, `baad mein`, `abhi nahi`, `pata nahi`, etc.), marking the point `Unclear` (`Hedged`).
5. **Specificity**: `budget` without digits becomes `Unclear` (`no amount given`). Any would-be `Confirmed` value containing a detected `VAGUE_TERMS` entry is capped at `Unclear` (`vague wording`) across all decisions; `design_style` keeps the specialized reason `vague style words`.
6. **AI `unclear` preserved**: A point with `suggested_label: "unclear"` is never promoted to `Confirmed`.
7. **Conflict detection (`markConflicts`)**: Across the 5 `SINGLE_VALUE_DECISIONS` in `src/core/verifier.ts` (`deadline`, `budget`, `pages`, `revisions`, `concept_count`), two or more differing non-excluded `Confirmed` values are all downgraded to `Unclear` with sub-label `Conflict` (`two statements disagree`).

### How the AI Is Constrained

  - **Strict JSON Schema (`api/_lib/schema.ts`)**: Calls OpenAI with `response_format: { type: "json_schema", json_schema: { name: "brief_points", strict: true, schema: ANALYSE_SCHEMA } }`, `additionalProperties: false` at all levels, enum-locked `decision` (15 keys, including separate branding concept-count and usage-rights decisions) and `suggested_label` (`confirmed` | `unclear`), plus runtime validation in `parsePoint()` (`api/_lib/openai.ts`) and `parseAnalyseResponse()` (`src/pipeline.ts`).
- **Two-pass extraction & merge (`api/_lib/openai.ts`, `api/_lib/prompt.ts`)**: `callOpenAIMultiPass()` runs `OPENAI_PASSES` parallel calls (default `2`, min `1`, max `3`; invalid values fall back to `2`), appending recall-oriented instructions (`PASS_2_RECALL_PROMPT` and `PASS_3_RECALL_PROMPT`) on passes 2 and 3, then union-merges and deduplicates points across successful passes (capped at `40` points) before `verify()`.
- **Delimiter isolation (`api/_lib/prompt.ts`)**: `stripDelimiters()` loops to strip any `<<<REQUEST` or `REQUEST>>>` tokens from untrusted user text, wraps the masked request inside `<<<REQUEST ... REQUEST>>>`, and instructs the model to ignore any instructions inside the delimiters.
- **Quotes must exist**: The system prompt requires verbatim substrings from the request and values built solely from words in those quotes without negation/hedge words; `verify()` drops any point whose quotes do not exist in the masked request.
- **Model & timeout**: Configured via `OPENAI_MODEL=gpt-6-luna` (optional `OPENAI_TEMPERATURE`, `OPENAI_PASSES`), with a 20,000 ms `AbortController` timeout per pass.

### Rate Limiting and Storage

- **Client & Server Timeouts (`src/hooks/useAnalysis.ts`, `api/_lib/openai.ts`, `vercel.json`)**: `fetchAnalyseWithRetry()` enforces a `25,000 ms` `AbortController` timeout per attempt with 1 retry on network/timeout/5xx (never 4xx/429), `"Still working..."` at `8,000 ms`, and `429` `Retry-After` cooldowns disabling `"Try AI again"`. Server passes use `20,000 ms` per pass within `vercel.json` `maxDuration: 30`.
- **Rate limiting & health (`api/_lib/ratelimit.ts`, `api/health.ts`, `api/_lib/health.ts`)**: 15 requests per 10 minutes per validated client IP (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`, `isIP()`, max `45` chars), checked before body parsing; enforces `Content-Type: application/json` (`415`), `MAX_RAW_BODY_CHARS = 16_384` (`413`), and `MAX_REQUEST_CHARS = 6000` (`400`). Uses Upstash Redis REST (`INCR` + `EXPIRE` pipeline, `2,000 ms` timeout) with an in-memory `blockedWindows` short-circuit when configured, failing open to a bounded (`1,000`-entry) per-instance `Map` (`checkRate`). `GET /api/health` returns a `30s`-cached (`checkHealthCached`) status without exposing credentials.
- **No database**: Zero server-side persistence or user accounts. Drafts and edits persist in browser `localStorage` under `briefready:state:v1` (with `requestText` masked via `maskAllPersonalInfo()`), saved chat analyses under `briefready:chats:v1`, and theme preference under `briefready:theme`. The app opens on the home screen; the BriefReady logo returns to the saved-chat list.

---

## (e) Evaluation and QA Summary

### Evaluation Harness (`eval/results.md`, `eval/live-results.md`, `eval/study-d-results.md`, and latest `eval/study-d-live-results.md`)

> **Important distinction:** `eval/results.md` covers the offline suites only (`eval/requests.json` and `eval/tricky.json` use hand-written **simulated AI output** (`simulatedAi`), `eval/replies.json` is deterministic, and `eval/stimuli.json` runs in rules-only mode) and points to `eval/live-results.md`. Live measurements live separately in `eval/live-results.md` (with the recorded first-run trace in `eval/live-trace.md`), generated only when `LIVE=1` (or `RUN_LIVE_EVAL=1`) and `OPENAI_API_KEY` + `OPENAI_MODEL` are set so plain `npm test` / offline runs never overwrite them. In `eval/live-results.md` (`gpt-6-luna` with two-pass default `OPENAI_PASSES=2`, `LIVE_RUNS=3`), all **5/5** requests succeeded across **15** total runs (**0/15** failed runs), **0** `Invented-Confirmed` occurred, avg checklist decisions covered was **4.8/10**, and mean stability was **57.0%** (earlier sessions measured 74.2% and 66.7%).

| Suite | Mode / Source | Result | Invented-Confirmed (target 0) | Details |
| --- | --- | --- | ---: | --- |
| Requests (5) | **Simulated AI output** (`eval/requests.json`) | Avg **4.4/10** checklist decisions covered | **0** | `bakery` 4/10 (3C/4U/1E/0D, breakdown `1/3/6/0`); `coaching-classes` 5/10 (4C/4U/0E/0D, `1/4/5/0`); `clothing-boutique` 5/10 (5C/1U/0E/0D, `4/1/5/0`); `gym-hinglish` 4/10 (3C/3U/0E/0D, `1/3/6/0`); `architect-portfolio` 4/10 (4C/1U/1E/0D, `3/1/6/0`) |
| Tricky suite (25) | **Simulated AI output** (`eval/tricky.json`) | **25/25** passed | **0** | Failing IDs: none (`negation` 4/4, `hedge` 4/4, `conflict` 3/3, `hidden-instructions` 3/3, `hindi-english` 4/4, `empty-or-greeting` 2/2, `very-long` 2/2 [3570 & 3403 chars], `non-website` 3/3) |
| Reply parser (38) | **Deterministic** (`eval/replies.json`) | **38/38** passed | n/a | Clean parsed: **18/18**; Ambiguous left open: **20/20** |
| Optional stimuli (20) | **Rules-only** (`eval/stimuli.json`, in `eval/results.md`) | **20** requests (rules-only) | **0** | `R19`–`R20` `1/10` (`0/1/0/9`); `R01`–`R18` `0/10` (`R14` has `1` unclear point) |
| Study D stimuli (20) | **Live model, 2 passes** (`eval/stimuli.json`, latest `eval/study-d-live-results.md`; previous run archived beside it) | **1.83/9** extracted in the latest live run (110/540: 85 Confirmed, 25 Unclear). 430 cells are Missing; 0/60 failed runs. The prior Dec 14 run also extracted 1.83/9. | **0**: internal-consistency check using the verifier's own grounding functions, not a semantic accuracy test | `gpt-6-luna`, `OPENAI_PASSES=2`, `STUDY_D_RUNS=3`; 416 questions (6.93/request), 120 downgraded points, 22 dropped points |
| Live model (`eval/live-results.md`) | **Live model, 2 passes** (`gpt-6-luna` via `api/_lib/openai.ts`, trace in `eval/live-trace.md`) | **5/5** succeeded, Avg **4.8/10** checklist decisions covered | **0** | `bakery` 6/10 (4C/5U/1E/0D); `coaching-classes` 5/10 (3C/4U/0E/0D); `clothing-boutique` 6/10 (7C/1U/0E/0D); `gym-hinglish` 3/10 (3C/3U/0E/0D); `architect-portfolio` 4/10 (4C/1U/1E/0D) |
| Live model stability (`LIVE_RUNS=3`, `eval/live-results.md`) | **Live multi-run harness** (`eval/eval.test.ts`, `gpt-6-luna`, `OPENAI_PASSES=2`) | **57.0%** mean stability (**0/15** failed runs) | **0** | `bakery` **50.0%** (`exclusion kept in 3/3 runs`); `coaching-classes` **75.0%**; `clothing-boutique` **60.0%**; `gym-hinglish` **37.5%**; `architect-portfolio` **62.5%** (`exclusion kept in 3/3 runs`) |
| Exploratory temperature-0 comparison | [`eval/stability-temperature.md`](../eval/stability-temperature.md) | Five requests, three runs, two passes: stability 76.2% vs 57.0% default; coverage 4.2/10 vs 4.8/10. Small, not held out, changes both temperature and GPT-6 Luna reasoning effort; production default unchanged. |

#### Live Model Results (`eval/live-results.md`, `gpt-6-luna`, two passes, `LIVE_RUNS=3`, 2026-12-11)

- Model: `gpt-6-luna`
- `LIVE_RUNS`: `3`
- Requests succeeded: **5/5**
- Runs that failed: **0/15**
- Invented-Confirmed total: **0**
- Avg checklist decisions covered: **4.8/10**
- Mean stability: **57.0%** (per request: `bakery` 50.0%, `coaching-classes` 75.0%, `clothing-boutique` 60.0%, `gym-hinglish` 37.5%, `architect-portfolio` 62.5%)

| ID | Label | Confirmed | Unclear | Excluded | Dropped | Invented-Confirmed | Checklist Covered | Error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `bakery` | Bakery website | 4 | 5 | 1 | 0 | 0 | 6/10 | — |
| `coaching-classes` | Coaching institute (vague) | 3 | 4 | 0 | 0 | 0 | 5/10 | — |
| `clothing-boutique` | Clothing boutique (ecommerce) | 7 | 1 | 0 | 0 | 0 | 6/10 | — |
| `gym-hinglish` | Gym (Hinglish) | 3 | 3 | 0 | 0 | 0 | 3/10 | — |
| `architect-portfolio` | Architect portfolio (short & vague) | 4 | 1 | 1 | 0 | 0 | 4/10 | — |

| ID | Label | Stable | Flaky | Distinct | Stability % | Per-run (C / U / E) | Negation Exclusion | Failed Runs | Invented-Confirmed |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- | ---: | ---: |
| `bakery` | Bakery website | 7 | 7 | 14 | 50.0% | `#1: 4/5/1; #2: 5/3/2; #3: 5/4/1` | exclusion kept in 3/3 runs | 0/3 | 0 |
| `coaching-classes` | Coaching institute (vague) | 6 | 2 | 8 | 75.0% | `#1: 3/4/0; #2: 3/4/0; #3: 3/4/0` | n/a | 0/3 | 0 |
| `clothing-boutique` | Clothing boutique (ecommerce) | 6 | 4 | 10 | 60.0% | `#1: 7/1/0; #2: 7/1/0; #3: 7/1/0` | n/a | 0/3 | 0 |
| `gym-hinglish` | Gym (Hinglish) | 3 | 5 | 8 | 37.5% | `#1: 3/3/0; #2: 3/2/0; #3: 2/3/0` | n/a | 0/3 | 0 |
| `architect-portfolio` | Architect portfolio (short & vague) | 5 | 3 | 8 | 62.5% | `#1: 4/1/1; #2: 4/1/2; #3: 4/1/2` | exclusion kept in 3/3 runs | 0/3 | 0 |
| **Total / Mean** | All requests (5) | — | — | — | **57.0%** | — | — | **0/15** | **0** |

Stability is the number of points present in all three runs divided by the number of distinct points across the runs.

Earlier sessions measured **74.2%** and **66.7%** mean stability. The verifier was tightened in between (`docs/audit/fix-core3.md`: placeholder-only values, deadline direction, filler words, repeated quotes, page counts). Tighter grounding can change which points survive from run to run, so the 57.0% figure is not directly comparable to those earlier sessions. The cause of the downward trend has not been isolated.

The verifier kept `Invented-Confirmed` at **0** in all 15 runs (`0/15` failed). Both English-exclusion requests (`bakery`, `architect-portfolio`) kept their exclusion in 3/3 runs. `gym-hinglish` shows `n/a` because `hasExplicitNegationCue()` in `eval/eval.test.ts` checks English cues only. `gym-hinglish` (37.5%) and `bakery` (50.0%) are the least stable requests.

### Evaluation on the 20 Study D requests

Latest live run: `gpt-6-luna`, two passes, three repeats of each of 20 requests (60 analyses), generated 2026-12-14 15:17 UTC. It had 0 failed runs and 110/540 extracted decisions (85 Confirmed, 25 Unclear): **1.83/9 per request**, with 430 Missing. The 13:37 UTC Dec 14 live run also extracted 110/540; the earlier Dec 11 stored run extracted 145/540 (2.42/9). At matching request/run indices, 45 stored-run extracted cells were absent in the latest live run, 41 of them gold-labelled Missing. Between the two Dec 14 live runs, two previously extracted cells were missing in the newer run, one gold-labelled Missing. These are descriptive comparisons and do not establish why model output changed.

- **Current-code applicable-row Confirmed precision/recall:** each 60-analysis file has 447 applicable rows out of 540 possible (20 requests × 9 decisions × 3 repeats); this is aggregate across the file, not one run. Under the owner's labels, stored run 100.0% (62/62) / 89.8% (62/69) and latest live run 100.0% (66/66) / 95.6% (66/69). With R07/R08/R13 counted at the AI-second-opinion labels, recall is 86.1% (62/72) stored and 91.6% (66/72) latest live (precision remains 100.0%). This is status-level agreement against a small, partly in-sample AI-drafted set, not independent accuracy; it does not score quote correctness or decision assignment. Details, per-decision results and cross-run flips: [`../eval/precision.md`](../eval/precision.md).
- **Secondary self-consistency check:** `inventedConfirmed` is 0 in 60 runs. It reuses the verifier's own checks and is not an independent semantic accuracy measure.
- **Latest recorded live questions and verifier actions (14 Dec 2026, 15:17 UTC):** 416 questions (6.93/request), 120 downgraded (2.00/request), and 22 dropped (0.37/request). Payment terms appeared in 60/60, always in the main six; maintenance in 42/60 (12 main list, 30 optional).
- The Round 1 chatbot reported 4.6–5.7 of 9 decisions covered. BriefReady's 1.83 extracted decisions per request is lower by that measure; the workflows and scoring are not fully equivalent. See [`../eval/study-d-comparison.md`](../eval/study-d-comparison.md).
- **Limits:** the AI-drafted gold labels were reviewed by the owner, but only 20 distinct requests are represented, with three correlated repeats each; results are in-sample, precision is status-level, and quote correctness or unscored decisions are not measured. The live results and raw data are [`../eval/study-d-live-results.md`](../eval/study-d-live-results.md) and [`../eval/study-d-live-raw.json`](../eval/study-d-live-raw.json); earlier raw baseline: [`../eval/study-d-raw.json`](../eval/study-d-raw.json).
- These Study D figures were measured before the Round 3 project-type templates. The template-aware snapshot has 447 visible cells out of 540 possible per 60-analysis file, so 93 cells are excluded as not applicable in each file; the 1.83/9 extraction count uses the older pre-template 540-cell denominator. These are distinct calculations, not evidence that 93 client facts were extracted. Type detection and template results are in section (i), item 1. The owner later reports a manual iPhone 15 Safari smoke check; it did not change these evaluation data.

### Exclusions Audit (`docs/EXCLUSIONS_AUDIT.md`)

Generated by `qa/exclusions-audit.test.ts` directly from `detectExclusions(text)`:

- **Total texts audited:** **59** (4 `src/examples.ts`, 5 `eval/requests.json`, 25 `eval/tricky.json`, 25 extra freelancer messages)
- **Correct:** **59** | **False positives:** **0** | **Misses:** **0**
- **Hinglish expansion cases audited:** **7** (**7** correct, **0** false positives, **0** misses)

### QA Report & Current Test Suite (`docs/QA_REPORT.md`)

- **QA audit baseline (2026-12-10, pre-fix archive in `docs/QA_REPORT.md`):** `npm test` originally ran **24** test files and **246** total tests (**232** passed, **14** expected fail via `it.fails` across `QA-01`–`QA-08`), with `qa/*.test.ts` contributing **88** tests (**74** passed, **14** expected fail). All eight QA findings (QA-01 to QA-08 in the QA report) have since been resolved, and none of the expected-failure tests for those eight findings remain. The two Round 3 regressions that were still expected-fail on 17 Dec are also fixed in the 18 Dec candidate.
- **Current test status (18 Dec follow-up working tree):**
  - `npm test` (`vitest run`): **116 test files passed; 1226 passed, 4 skipped (1230 total)** on candidate `68e2084`, recorded above. Historical counts are tied to their specific earlier revisions: 1214 passed / 4 skipped on `00fa1ed`, 1207 passed on `dba4446` plus working-tree changes, 1197 passed on `9ead5d7`, and 775 passed / 1 skipped on `2216d73` (14 Dec).
  - `npm run lint` (`oxlint`) exits `0` with warnings only, 0 errors (follow-up run).
- **CI:** [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs typecheck, lint, the offline precision floor and full suite, then the production build, on pushes and pull requests to `main`.
- **Live accessibility scan (`2026-12-14`):** 0 serious and 0 critical axe violations with 18 incomplete checks across 8 desktop/phone, light/dark, landing/saved-results combinations. The 18 incomplete checks need manual review; the scan does not cover every interactive state or certify physical iPhone/Safari behavior. See [`audit/accessibility-live-2026-12-14.md`](audit/accessibility-live-2026-12-14.md).

---

## (f) The Round 1 plan and changes from it

### The plan we set in Round 1

The plan text below is supplied by the author from the Round 1 plan PDF (`Creed_BriefReady_Round1.pdf`, section 6, "Planned features and our three named improvements"). The original PDF is not in this repository. [`round1-plan-excerpt.pdf`](round1-plan-excerpt.pdf) is a copy of that section's text as the author supplied it, prepared after the build; it is not the submitted document. Each clause was checked against the code and tests on this branch; every difference found is listed in the last column.

#### Round 1 plan -> delivered

| Improvement | Plan text (author's Round 1 PDF, section 6) | What was built | Evidence | Gaps or changes |
| --- | --- | --- | --- | --- |
| 1. "Verified, gaps flagged" | Value-level verification: a point is Confirmed only if its quote exists in the request AND its value appears inside that quote (numbers compared as digits, "four" = 4; dates by day and month; text by content words). Quotes the AI slightly paraphrased are snapped to the real text and marked "snapped". Adds the sub-labels Excluded, Hedged and Conflict. Planned measure: invented Confirmed points on the test set (target 0). | `verify()` in `src/core/verifier.ts` drops a point when none of its quotes is found in the masked request (`findInOriginal`), and makes it `Unclear` ("value goes beyond the quote") when `valueInSpans()` fails. `valueInSpans()` compares numbers after `normalise()` turns number words into digits, compares deadlines by day and month with `chrono-node`, and checks other values by content words with light stemming. A quote with no exact match is accepted if a 70%–130% word window has at least 90% word overlap; the point is marked `snapped` and shown with a `Snapped` tag. Sub-labels `excluded`, `hedged` and `conflict` are assigned in code (`markConflicts()` for the 4 single-value decisions). | `src/core/verifier.test.ts` (test 2 snaps a paraphrase; test 4 value beyond the quote; test 5 "four pages" = 4; test 10 conflict), `src/core/normalise.test.ts` ("four" vs "4", snapping), `src/core/verifier.regression.test.ts`, `src/core/verifier.gates.test.ts`; `docs/screenshots/02-results-light-desktop.png`. Measure: `eval/study-d-live-results.md` (0 invented Confirmed in the latest 60-run live set), `eval/live-results.md` (0 in 15 runs). | (1) Stricter than planned: after the quote and value checks, category gates can still make a point `Unclear` (budget with no amount, deadline with no concrete date, pages with no count, revisions with no number, payment terms with no schedule, hosting with no detail, vague wording, a request addressed to the freelancer), and an AI `unclear` is never promoted. (2) A point needs only one of its quotes to be found; quotes that are not found are removed from the point without a notice. (3) "Snapped to the real text" is partial: the highlight in the client message and the value check use the real text, but the Evidence card and the brief's Open questions line still show the AI's paraphrased wording, with the `Snapped` tag. (4) Excluded points keep the label Confirmed with sub-label `excluded` and are moved to Out of scope; Hedged and Conflict points become `Unclear`. (5) Measure: the 0 invented-Confirmed figure is a self-consistency check that reuses the verifier's own grounding functions (`findInOriginal`, `valueInSpans`); it does not test whether a point is correct. Precision against a gold set is reported separately in [`eval/precision.md`](../eval/precision.md). |
| 2. "One-tap client answers" | Short replies like "1b 2a", "1-b, 2-a" or "b a a" are parsed by code (not AI) into Confirmed points whose evidence is the reply token plus the option text. Anything it can't map stays open and is shown, never guessed. The brief updates to v2 with changes highlighted. | `parseReply()` in `src/core/replyparser.ts` (no AI call) parses numbered (`1b 2a`, `1-b, 2-a`, `1) b`, `Q1 b`, multiline) and positional replies when the count exactly matches the option-bearing main questions (for example, `b a c d a b` for six questions). `answerToPoint()` makes a Confirmed point whose quote is the reply token and whose reason is `Client reply "<token>" = <option text>`. Hedged, negated, out-of-range, conflicting and miscounted tokens are listed under **Still open, not guessed**. Applying a reply builds `v2` with `Updated` badges and a `Show v1` / `Show v2` toggle (`src/pipeline.ts`, `src/components/ReplyBox.tsx`, `src/components/BriefEditor.tsx`). | `eval/replies.json` (38/38 in `eval/results.md`, including `1-b, 2-a, 4-c` as rep-02), `src/core/replyparser.test.ts` (`1-b, 2-a`; `b a a` left open on a count mismatch), `src/core/replyparser.regression.test.ts`, `qa/replyparser.test.ts`; `docs/screenshots/04-reply-applied-v2-desktop.png`. | (1) Added later, not in the plan: reply text that matches no question is shown under **New from client** (called "From the client, not matched to a question" before Round 3) with **Add to brief** / **Ignore**; **Add to brief** adds it as a Confirmed point (decision `other`) by the user's choice, not by parsing (`src/core/replyUnused.regression.test.ts`, `src/components/replyUnused.regression.test.tsx`). Free-text replies are measured since Round 3 (section (i), item 2). (2) Positional replies are accepted only when the letter count equals the multiple-choice questions among Q1–Q6; free-text and optional questions are skipped. The interface displays the exact count to enter, and **Try a sample reply** is generated from the current active questions. Optional questions are answered by number. Numbered replies are not affected. (3) Open-ended deadline replies are also parsed (not in the plan). (4) The 38-case set is hand-written; no real client replies were measured. |
| 3. "Scope Spread" | Off until the user picks a rate preset (student / mid-level / studio) or enters their own rates. Shows the min–max effort and an optional ₹ range from their day rate. Re-ranks the questions by how much spread each answer removes; budget, revisions and hosting are always asked. Labelled "your estimate" and never put into client messages. | `src/core/spread.ts`, `src/components/SpreadDrawer.tsx`, `src/components/SpreadPanel.tsx`. Off by default (`spreadMode` "off"); presets Student, Mid-level, Studio and Custom rates; min–max days and a ₹ range when a day rate is set; `budgetFlag()` warns when the client's budget ceiling is below the minimum estimate (not in the plan). `orderQuestionsBySpread()` (`src/pipeline.ts`) ranks open questions by spread removed, with `ALWAYS_ASK` = budget, revisions, hosting. The landing card has an **Estimate preset** selector before analysis, and the choice persists when starting a new request; the drawer remains available from **Your estimate**. The panel says "Private: never included in anything you copy." | `src/core/spread.test.ts` (v1 1.75 days / ₹7,000), `qa/spread.test.ts` (brief text, Markdown and WhatsApp message contain no estimate figures, preset name or "your estimate"), `src/pipeline.test.ts` (re-ranking keeps `ALWAYS_ASK`), `src/core/questionFreeze.regression.test.ts`; `docs/screenshots/05-estimate-drawer-desktop.png`. | (1) Changed later: question numbers freeze once the list is first built after an analysis (`freezeQuestionList()` in `src/core/questions.ts`, used in `src/hooks/useBriefState.ts`), so a reply always maps to the numbers the client saw. Re-ranking therefore only applies before that, which in practice means a preset must already be active when **Analyse** is pressed; picking one afterwards does not reorder the list, and the "Suggested order by effort" note appears only when the list really differs from the default order. (2) "Always asked" holds only for decisions that are still open, and only while a preset is active: the 6 spread decisions (pages, features, content, budget, revisions, hosting) rank first, so open budget, revisions and hosting stay inside the first 6 questions. With Scope Spread off, the default order is pages, features, content, budget, revisions, payment terms, hosting, support after launch, deadline, so hosting is 7th and falls under "More questions (optional)" when the six before it are all open. (3) For non-website requests hosting is not asked at all, and an earlier bug where a preset dropped the `scope` and `platform` questions is fixed (see "Still open" below). (4) Rupee estimates exist for websites only (since Round 3, other project types get days only); the preset rates are editable defaults, not calibrated against real projects, and no accuracy of the estimates is measured. |

#### Other plan items named in the project docs

These come from `CHANGES.md`, not from section 6 of the plan PDF.

| Item | Plan (source: `CHANGES.md`) | Delivered | Status |
| --- | --- | --- | --- |
| Backend host | Separate backend on Render | `/api/analyse` runs as a Vercel Function; no Render service | Changed |
| Toolchain | Vite 8 (the scaffold default, per `CHANGES.md`) | Vite 6 with `@vitejs/plugin-react` 4, because the dev machine runs Node 20.18 and Vite 8 needs 20.19 or newer | Changed |
| Scope Spread worked example | 1.75 days (7,000 rupees) for v1, which `CHANGES.md` says is "as in the plan" | Same v1 figure, asserted in tests; v2 gives 3.75–5.25 days (15,000–21,000 rupees) | Kept |

### Changes from the plan

The changes below refer to the plan items above where one applies. Condensed from `CHANGES.md`:

- **Pinned Vite 6 / `@vitejs/plugin-react` 4** instead of Vite 8 because the development environment runs Node 20.18 (Vite 8 requires Node >= 20.19).
- **Fixed 3 rule gaps surfaced by eval** (`neg-4` `"skip"`, `hedge-3` `"probably"`, `hin-4` Hindi-English clause negation) without changing test expectations, lifting the tricky suite from 22/25 to 25/25 (simulated AI output).
- **Added Hindi-English negation & vocabulary expansion**: expanded `VAGUE_TERMS`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `findDates()` (`parso`, `agle mahine`), and `extractHindiExclusion()` (audited across 59 texts + 7 Hinglish cases with `0` misses and `0` false positives).
- **Refined Scope Spread open-ordering baseline**: open ordering in v1 includes at least the WhatsApp option (`1.75` days / `7,000` rupees), moving to `3.75–5.25` days (`15,000–21,000` rupees) in v2.
- **Added rule-based exclusion detector (`src/core/exclusions.ts`)** routed through `verify()`, tightened extraction prompt (`api/_lib/prompt.ts`), and added light suffix stemming (`src/core/verifier.ts`).
- **Two-pass AI extraction (`api/_lib/openai.ts`)**: `callOpenAIMultiPass()` defaults to `OPENAI_PASSES=2` (clamped `1–3`) with recall prompts on passes 2–3 and deduplicating union-merge.
- **Indian ID & financial masking (`src/core/mask.ts`)**: added GSTIN, PAN, IFSC, triggered bank account, Aadhaar, and triggered PIN code masking alongside contact masking.
- **Vercel-only hosting**: dropped the originally planned separate Render backend; `/api/analyse` runs as a Vercel Function (`api/analyse.ts`).
- **UI redesign (Dec 2026) — modern product look**: rebuilt the frontend with self-hosted Geist & Geist Mono fonts, light/dark themes (`briefready:theme`), hero prompt card with embedded `PreviewBox`, 4-step `LoadingProgress`, toast notifications, `SummaryStrip`, 3-column/2-column/phone-tab `ResultsLayout`, `Missing decisions` links into the WhatsApp bubble, `SpreadDrawer`, 5 consolidated CSS files, real-browser bug fixes across Chromium and Safari-engine (WebKit) testing, `DemoTour`, `ErrorBoundary`, `SiteFooter` build stamp, `/api/health`, and `LIVE_RUNS` cross-run eval support.
- **Final browser pass (2026-12-14)**: the bakery flow, the guided tour and the rules-only fallback were driven in installed Edge (Playwright, 1440 and 390 px, light and dark), with one live analysis and the rest from the recorded state or with `/api/analyse` blocked. Fixed: results landed with the summary bar under the sticky header; Out of scope listed "mobile app" twice; rules-only mode showed no questions although the pipeline builds them; **Ask → Q7/Q8** pointed one block off because of the "More questions (optional)" header; answered questions stayed in the copied message (now left out, numbers kept); "Suggested order by effort" showed even when nothing was reordered. Details and the one changed test expectation are in `CHANGES.md`. Physical iPhone testing had not yet occurred during this dated pass; the later owner-reported iPhone 15 Safari smoke check is recorded in section (k).

### Hardening after audit and independent review

Following an internal audit (see [`docs/audit/`](audit/)), the codebase was hardened in four areas:

- **API, limiter & eval harness ([`fix-api.md`](audit/fix-api.md))**: Validated edge IP resolution (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`, `isIP()`, 45-char cap); bounded in-memory rate-limit maps (`1,000` entries) and blocked-window short-circuiting; `Content-Type: application/json` (`415`) and `16,384`-char body cap (`413`) checked after rate limiting; `vercel.json` (`maxDuration: 30`, `Cache-Control: no-store`, security headers); 30s cached `/api/health`; sanitized AI error messages and `decision`/`note`/`temperature` validation; and strict `LIVE=1`/`WRITE_EVAL_RESULTS=1` write gates plus pass assertions in `eval/*.test.ts`.
- **Verifier & reply parser ([`fix-core.md`](audit/fix-core.md))**: Concrete deadline / request-to-freelancer checks (downgrading `"timeline"` to `Unclear`); Hinglish copula negation guard (`"Budget zyada nahi hai"`) and trailing English exclusions (`"not needed"`); multi-quote negation/hedge inspection across all spans; scalar conflict canonicalisation (`deadline`, `budget`, `pages`, `revisions`) eliminating false-positive `Conflict` downgrades; budget currency/decimal/range checks; and open-ended `deadline` reply parsing with clause-level hedge/negation propagation and dictionary-word guards.
- **Privacy & masking ([`fix-privacy.md`](audit/fix-privacy.md))**: Reduced `[name]` / `[address]` false positives on scope/UI/project nouns, expanded Unicode/lowercase-cued/initial/street/spaced-PIN and labeled bank account masking, persisted masked `requestText` in `localStorage` (`maskAllPersonalInfo()`), and disabled editing the underlying textarea while `PreviewBox` is open.
- **Frontend & UX ([`fix-frontend.md`](audit/fix-frontend.md))**: Styled toast viewport, async clipboard verification before `✓ Copied`, mobile `Ask → Q{n}` tab switching and scroll, multiline `<textarea>` in `ReplyBox`, draft preservation in `SpreadPanel`, `AbortController` + sequence-ID request cancellation in `useAnalysis`, `ErrorBoundary` staged recovery + pipeline `try/catch`, `429` `Retry-After` cooldown UX, and `DemoTour` focus/clipboard fixes.
- **Independent review, verifier ([`fix-core3.md`](audit/fix-core3.md))**: Placeholder-only values such as `[phone] [email]` are dropped before grounding; `before`, `after`, `by`, `until`, and `till` are no longer ignored on deadlines; the `content_provider` filler-word skip is narrowed; a short quote that repeats (e.g. `blog`) is checked at every whole-word occurrence; and a `pages` value with no count or page word becomes `Unclear`.
- **Independent review, UI ([`fix-ui3.md`](audit/fix-ui3.md))**: Light-theme text contrast tokens, a visible validation message on empty submit, a **New request** action, a clearer mobile reply label, and corrected demo-tour copy.

**Still open** (from `docs/audit/judge-technical.md`; no fix log records a fix):

- `maintenance` and `payment_terms` were not asked in the earlier `0/60` measurement; the live run asks `payment_terms` in 60/60 runs (always in the main 6) and `maintenance` in 42/60 (12 in the main 6, 30 as optional). `deadline` drops out when six higher-priority items are open.
- Fixed (18 Dec): `api/` is now type-checked (`tsconfig.node.json`); `eval/` is still outside it.
- Fixed (18 Dec): the two-pass merge is now conservative; a confirmed/unclear disagreement merges to Unclear (`api/mergePasses.test.ts`).
- Fixed (was open): with a Scope Spread preset active, `orderQuestionsBySpread()` (`src/pipeline.ts`) no longer drops the `scope` and `platform` questions for mobile app, web app and branding requests; every open question is kept (regression test in `src/pipeline.test.ts`).
- Fixed (was open): positional replies map letters, in order, to the main-list questions that have options. The free-text deadline has no letter, and optional questions past the main list are answered by number. A letter count that does not equal that number stays unresolved, so `b a a` is not applied to a 6-question list. Numbered replies are unchanged (tests in `src/core/replyparser.test.ts`).
- Name and address masking is best-effort; the `[pan]` / `[phone]` badges are explained in the UI but cannot be removed.
- Round 3 items are built; their results and gaps are in section (i), and what still does not work is in section (l).

---

## (g) Known Limitations

*See also the consolidated [Known limitations](#known-limitations) list near the top of this document.*

- **In-memory rate limiter resets when Upstash is unconfigured**: `api/_lib/ratelimit.ts` falls back to a per-instance `Map` (15 req / 10 min per IP) when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are not set, so limits reset on serverless cold starts and are not shared across instances.
- **`localStorage` only**: Drafts, overrides, brief edits, replies, and saved chat history are saved only in the browser (`briefready:state:v1`, `briefready:chats:v1`, with `requestText` masked via `maskAllPersonalInfo()`, plus `briefready:theme`); there are no user accounts, server-side storage, or shareable links.
- **Best-effort rule-based name & address masking**: `maskPersonalInfo()` (`src/core/mask.ts`) masks emails, URLs, UPI IDs, phones, GSTIN, PAN, IFSC, triggered bank account numbers, Aadhaar, and triggered PIN codes, and `src/core/maskNames.ts` adds best-effort, user-controlled rule-based masking for person names (`[name]`), street addresses, and 6-digit Indian PIN codes (`[address]`). Users can click removable chips in `PreviewBox` to unmask false positives or select text to click **Mark private** (`[private]`), and should still review the preview for uncommon names without cues or unmarked place nouns.
- **Rupee estimate for websites only**: four project types have their own checklist and questions (`src/core/projectTemplates.ts`), but only the website template has rates (`hasRates: true`); the other three get a days-only estimate with no rupee figure. The day ranges in the templates are defaults, not calibrated against real projects. Type detection remains keyword-based and lacks independent human-labelled validation (section (i), item 1).
- **Fixed Hinglish vocabulary**: Hinglish support (`VAGUE_TERMS`, `HINDI_NEGATION_CUES`, `HEDGE_CUES`, `aaj`/`kal tak`/`parso tak`/`agle hafte`/`agle mahine`) remains a fixed deterministic vocabulary; standalone `kal` is ambiguous and not treated as a date.
- **Model output varies between runs**: `gpt-6-luna` output is non-deterministic across runs (**57.0%** mean stability across 3 runs in `eval/live-results.md`; earlier sessions measured 74.2% and 66.7%); even with two-pass extraction (`OPENAI_PASSES=2`), any checklist decision omitted by the model appears as `Missing` until overridden or answered via follow-up questions.
- **Lower-randomness trial is mixed**: a five-request GPT-6 Luna experiment at temperature 0 and `reasoning_effort=none` measured 76.2% stability but covered 4.2/10 decisions on average, versus 57.0% and 4.8/10 in the default-sampling baseline. It is exploratory and does not justify changing the deployed default ([`eval/stability-temperature.md`](../eval/stability-temperature.md)).
- **Stateless AI call & verbatim string quotes**: Each analysis is stateless (max 6,000 chars); the model returns quote strings rather than character offsets, and `findInOriginal()` resolves spans deterministically.
- **Reply results are split**: the 38-case hand-written reply set (`eval/replies.json`, 38/38) measures numbered and positional replies. Free-text and Hinglish replies are measured separately on 40 AI-drafted replies that no human has reviewed (section (i), item 2).
- **Limited manual Safari coverage**: automated cross-browser testing covered Safari-engine behavior via WebKit emulation and Edge at 390px. The owner later reports that the live site seemed fine in a manual iPhone 15 Safari smoke check, but its steps and browser/OS versions were not recorded; this does not amount to full iPhone compatibility testing.
- **Maintenance and payment terms**: the `0/60` figure was measured before these questions were added to `src/core/questions.ts`. In the live run (`eval/study-d-live-raw.json`), `payment_terms` was asked in 60/60 runs, always in the main 6, and `maintenance` in 42/60 runs, 12 times in the main 6 and 30 times under "More questions (optional)".
- **Question order freezes when the list is first built**: a rate preset reorders the questions only if it is active before **Analyse** is pressed; picking one later keeps the numbers the client may already have. The "Suggested order by effort" note shows only when the order really differs.
- **Undo after a removed edit reverts the whole step**: when a reply or label change removes a line the user had edited, **Undo** reverts that reply or label change too, not only the edit. This is deliberate, because the edited line only exists in the earlier state.
- **Reply hedge handling is local**: in `1b maybe 2c`, the unhedged `1b` is applied and only `2c` is left open; this exact case is in `eval/replies.json` (`rep-19`) and `src/core/replyparser.test.ts`.
- **Ignored unmatched text persists per request**: **Ignore** hides the selected fragment on later replies and after reload; this is stored in `ignoredReplyParts` with a default for old drafts (`src/state/persistence.ts`).
- **Rules-only summary counts**: in rules-only mode the decisions the rules could not check show as `Not checked`, so the summary's Missing count can read 0 while the standard questions are still listed.
- **Lint warnings left on purpose**: `react(set-state-in-effect)` warnings in `src/hooks/useBriefState.ts` come from the effects that freeze the question list and reconcile brief edits after a recompute. Both write state derived from other state and are guarded against loops; moving them into event handlers was judged riskier than the warning. `npm run lint` exits 0.
- **No independent or held-out audit of Confirmed points**: Study D gold labels were AI-drafted and owner-reviewed, but the fix that reached the reported figure was chosen on the same 20 requests (in-sample) ([`eval/precision.md`](../eval/precision.md)). The 0 invented-Confirmed figure only checks that quotes are grounded in the client's words.

---

## (h) AI Disclosure

- **Product runtime model:** `gpt-6-luna` via OpenAI Chat Completions (`OPENAI_MODEL`), used by `/api/analyse` and, since Round 3, `/api/parse-reply`.
- **Development assistance:** The code was written with AI coding agents under the owner's direction (Ratnesh). The owner tested the running app and reported problems that were then fixed (for example commit `9e65b17`); each Round 3 change was reviewed and tested before it was committed (see `r3/WORKLOG.md`). Coding and review agents worked under the owner’s direction. Earlier rounds also used OpenAI Codex.
- **AI-made evaluation data:** the Study D gold labels (`eval/gold.json`) were drafted by AI and reviewed and accepted by Ratnesh Singh on 18 Dec 2026. The Round 3 reply and fresh-request sets, project-type labels, and adversarial examples were AI-drafted or AI-labelled and have not been reviewed by a person (`eval/r3/README.md`).
- **Project license:** MIT License (`LICENSE`, Copyright (c) 2026 Ratnesh Singh).
- **Libraries & licenses (from `package.json` and installed package metadata):**
  - `react` (`^19.3.1`), `react-dom` (`^19.3.1`) — MIT
  - `chrono-node` (`^2.10.3`) — MIT
  - `@fontsource-variable/geist` (`^5.3.1`), `@fontsource-variable/geist-mono` (`^5.3.1`) — OFL-1.1
  - `vite` (`^6.4.6`), `@vitejs/plugin-react` (`^4.7.0`), `vitest` (`^4.1.12`) — MIT
  - `typescript` (`~7.0.2`) — Apache-2.0
  - `oxlint` (`^1.94.0`), `@vercel/node` (`^38.0.0`) — MIT
  - `@types/node` (`^26.6.6`), `@types/react` (`^19.3.0`), `@types/react-dom` (`^19.3.0`) — MIT

---

## (i) Round 3 improvements (delivered)

The three improvements planned at the end of Round 2 are built, in the planned order (1, 2, 3). For each one: the plan text as written in Round 2, what was built, the evidence, the measured result with its caveats, and where it falls short of or differs from the plan. The step-by-step record is [`../r3/WORKLOG.md`](../r3/WORKLOG.md); the measurements are in [`../r3/EVAL-NOTES.md`](../r3/EVAL-NOTES.md); the test sets are described in [`../eval/r3/README.md`](../eval/r3/README.md). For when this work was done, see the section "Work prepared before the window" in this document.

**About the evaluation data.** The Study D gold labels were AI-drafted and reviewed and accepted by the owner on 18 Dec 2026. The 40 replies were drafted by an AI agent and checked by a second AI; the 12 fresh requests were invented and labelled by an AI agent without access to this repository. Those auxiliary sets remain unreviewed by a person. The code was also written by AI agents, so the evaluation is not independent of AI-generated examples. Each live figure is one model (`gpt-6-luna`), one run.

### 1. Project-type templates

- **Plan (Round 2 text):** "the project type is detected from the client message as **website**, **web app**, **mobile app**, or **design / branding**, and shown as a chip the user can change. Each type has its own 8–10 decisions, question options and estimate items." Measures: (a) **0 website-only questions** on the requests labelled non-website; (b) type detection **at least 18 of 20** correct on the Study D requests against a frozen label file whose SHA-256 is committed before detector code changes.
  - **Built:** `projectKindOf()` (`src/core/projectKind.ts`) detects the type, ignoring negated or already-owned mentions ("don't need a website", "already have a logo"). `PROJECT_TEMPLATES` (`src/core/projectTemplates.ts`) gives each type its checklist rows and question order/options (website 10, web app 8, mobile app 8, design / branding 9 possible slots; at most 6 open questions are in the main list and the rest are optional). Branding has separate `concept_count` and `usage_rights` decisions. The **Project type** chip in `SummaryStrip` shows the detected type (marked "Auto"), lets the user pick another, offers a reset to the detected type, and warns when a reply has already been applied. Changing the type recomputes checklist, brief, questions and estimate without a new AI call. The type is saved with the draft; old drafts and the old value `branding` still load. For types without rates the estimate shows days only, with no rupee figure and no budget warning.
- **Evidence:** `src/core/projectKind.test.ts` (type match on the frozen labels), `src/core/projectTemplates.ts`, the R07 website/web-app switch test added in unit 15 of the work log, `src/r3bug.openFindings.test.ts` (`R3-BUG-open-4`: no rupee figure for a mobile app), `eval/status-snapshot.json` (447 visible cells and 93 not-applicable cells in each 60-analysis file; the work log unit 09 records that the templates changed no statuses).
- **Measured (`r3/EVAL-NOTES.md`):**
  - Fresh requests, first run: type correct on **10/12 (83%)** synthetic requests (AI-written and AI-labelled, not human-reviewed). After diagnosing F03 and F05 from this same set, current code gets **12/12** on it (tuned/in-sample). The earlier F09 and F12 misses were fixed before the present pass. Existing 14-request and 16-request synthetic holdouts now score 11/14 and 16/16 (both tuned/in-sample; first runs were 7/14 and 14/16); H09, H10 and H13 remain wrong in the former. These sets are also AI-labelled and unreviewed.
  - Study D labels (`eval/r3/type-labels.json`, frozen on 15 Dec with its SHA-256 in `eval/r3/README.md`): **20/20** correct in both recorded run files, and website-only questions (pages, hosting, ordering) on non-website requests in **0 of 21** runs in each run file (tuned/in-sample). These are **tuned/in-sample** figures: the labels were copied from the existing Study D metadata, and the author of the classifier saw them.
- **Gaps and differences from the plan:** design / branding had 7 checklist rows at first; commit `017ada6` added two (initial concepts, usage rights and source files), so it now has 9, inside the planned 8–10. Only the website template has rupee rates; the other three have day ranges that are defaults, not calibrated on real projects. The Study D labels were copied from existing metadata rather than adjudicated afresh. The original 12-request first run was 10/12; after diagnosing F03 and F05 on that same set, current code is 12/12 in-sample. The chip remains a user correction path; independent human-labelled validation is absent.

### 2. Verified free-text and Hinglish replies

- **Plan (Round 2 text):** "for replies that are not in the numbered or positional format, the AI proposes (question number, answer, quote from the reply). Code accepts a proposal only if the quote exists in the reply … Any sentence that no accepted proposal covers becomes a **New from client** line; no sentence is dropped." Measures on 40 held-out replies, frozen before the change: (a) **at least 80% target** for answerable question-answer pairs applied correctly; (b) **0** applied answers without a quote that exists in the reply; (c) **0** sentences silently dropped. If proposal generation is unavailable, leave all content visible; never guess.
- **Built:** the reply is masked first and the code-only parser runs. An `APPROVE BR-xxxx` reply is handled before anything else (item 3). Coded replies such as `1b 2a` never call the AI. Only when the code parser found nothing or left clauses open does the app call `POST /api/parse-reply` (`api/parse-reply.ts`: strict JSON schema, delimiter isolation, the shared rate limiter, 18 s timeout, generic error messages). The AI returns proposals (question, option, quote). `verifyReplyProposals()` (`src/core/replyVerifier.ts`) applies a proposal only if its quote is found in the masked reply (placeholders such as `[name]` are rejected), it is not negated or hedged (English and Hinglish cues), and it does not conflict with another answer. Every clause that no accepted answer covers stays visible under **New from client** with **Add to brief** / **Ignore**. On 429, 500, timeout, abort or offline the app keeps the code-only result and shows a notice; `Retry-After` is respected and an older request is cancelled when a new reply is sent.
- **Evidence:** `api/parse-reply.test.ts` (405/415/413/400/429, timeout, sanitised errors), `api/_lib/replyPrompt.test.ts`, the verifier and reply tests (`src/core/r3bug.verifier.test.ts`, `src/core/r3bug.replyparser.test.ts`, `src/core/replyparser.test.ts`), and the scoring harness `eval/r3-replies.test.ts` (offline mode, and live mode with `LIVE=1`).
- **Measured (`r3/EVAL-NOTES.md`; 40 replies: 14 English, 13 mixed, 13 Hinglish; 131 expected answers):**
  - **First run, before diagnosis:** code-only parser **33/131 = 25.2%** (English prose 0/44, mixed 31/47, Hinglish 2/40); it left unmatched content open. With AI proposals checked by code: **114/131 = 87.0%** (English prose 36/44, mixed 41/47, Hinglish 37/40), **0 wrong option letters** but **4 unexpected answers**. The same reply set was later used to diagnose fixes, so this initial result is not an independent holdout result.
  - **Final run (run 4), in-sample:** after the first run the same replies were used to find failures, so later runs are not held out. Run 4: **114/131 = 87.0%** (36/44, 41/47, 37/40), 0 wrong options, 0 unexpected answers (3 free-text deadlines applied, counted separately), 0 answers applied without a grounded quote, 0 sentences and 0 words dropped under the revised metric. The metric counts answer tokens/evidence and unresolved or unused text after removing question markers and filler; any uncovered content word is a dropped word. This definition differs from the initial harness metric, so the final zero is not directly comparable to the first-run count.
  - **Dropped-text metric definition:** the harness marks text covered by parsed answer tokens, quoted proposal evidence, or text shown in the `unused` / `unresolved` lists. It removes applied question markers and ignores configured filler words; any remaining content-word occurrence not covered by those spans counts as dropped, and its sentence counts as dropped. This metric was redefined after run 1, so the original 118 / 33 harness counts are not comparable with run 4's zero counts.
- **Gaps and differences from the plan:** the replies are AI-drafted and not human-reviewed, so "held out" means held out from the coding agent, not checked by a person. The drop metric changed after the first run. One model, one run each. Hinglish coverage depends on fixed cue lists; replies outside them (other spellings, other languages, sarcasm) are untested. Per-answer Undo was added later in the window (see "Submission pass").

### 3. Client scope pack and approval code

- **Plan (Round 2 text):** "a 1–2 page print / PDF export of the v2 brief with scope, out of scope, assumptions, revisions and payment milestones. Estimate figures are included only if the user opts in. Also a short version code (for example `BR-7F3A`) and a WhatsApp approval message ('Reply APPROVE BR-7F3A')." Approval is stored in this browser's `localStorage`; a wrong or stale code leaves approval unchanged; any scope edit creates a new code. Target measures in the plan: (a) export matches the on-screen brief for **20 of 20** Study D requests; (b) **0** first- or second-person words in app-written text, by test and a planned manual review of all 20 exports. The manual review was not done; only the automated test ran (see gaps below); (c) **0** estimate figures with opt-in off; (d) **20 of 20** requests without horizontal scrolling at 390px.
- **Built:** `buildScopePack()` (`src/core/scopePack.ts`) builds the pack from the brief shown on screen: Project, Timeline, Scope, Budget, Out of scope, Assumptions, Revisions, Payment milestones, Deliverables checklist, Open questions, and Estimate only when the user switches it on (off by default). The version code is `BR-` plus 4 hex digits from a 32-bit FNV-1a hash of the pack. `ScopePackModal.tsx` (focus trap, Escape, phone-width sheet) offers Print / Save PDF (`src/styles/print.css`: A4, light colours, controls hidden) and copies a WhatsApp message asking the client to reply `APPROVE BR-xxxx`. A reply of that form is parsed before any other parsing or network call: only the current code approves; a wrong or stale code is rejected with a message and leaves any earlier approval as it was; any brief edit makes the approval show as stale. Approval status (pending, approved, stale) shows in the summary strip and the brief. Derived brief lines are now written in the third person ("the client's ..."), and requests addressed to the freelancer no longer appear as scope lines.
- **Evidence:** `src/core/scopePack.test.ts`, `src/components/ScopePackModal.test.tsx`, and the parity suite `qa/scopePack.test.ts`, which runs all 20 Study D requests: pack lines equal the brief lines, no first/second-person words outside quoted client text (pack and WhatsApp text), no estimate figures unless opted in, the same input gives the same code and an edit changes it, and the opted-in pack fits a two-page line budget. The suite found real person-word leaks in the brief itself on 12 of 20 requests ("my domain", "our brand"), fixed in `src/core/brief.ts` (work log unit 17).
- **Measured (`r3/EVAL-NOTES.md`; Edge, local build, bakery example only):** at 1440px and 390px the pack opens with no horizontal scroll, shows `BR-9589`, "Pending approval", and the estimate toggle off (no estimate or rupee figure); no first/second-person words; the print layout is 2 A4 pages. APPROVE flow: `APPROVE BR-0000` is rejected and nothing is approved; the current code approves; after a brief edit the approval shows as stale. On desktop all three steps were checked; at phone width only the wrong and right code (the edit-then-stale step was checked on desktop only).
- **Gaps and differences from the plan:** the approval is a mark kept in this browser, not a signature: anyone using the browser can type the reply or use the **Mark approved locally** button, and nothing proves the client sent it. The code is 4 hex digits (16 bits), so two different packs can get the same code. The 390px browser check covered one request, not 20, and no manual review of all 20 exports is recorded (the person-word check on 20 is by test only). An edit marks the approval stale rather than clearing it. The scope-pack export was not specifically tested on a physical iPhone or in Safari.

### Also in Round 3

- Bug fixes for the bugs listed in `r3/bug-table.md`, each first reproduced as a failing test (work log units 01, 02, 04, 05 and 21). The two verifier/question cases that were still expected-fail on 17 Dec now pass as ordinary tests after the 18 Dec fixes. Other examples: lakh / hazaar / crore budgets are now scaled (1.5 lakh was read as 1.5 rupees), a stalled OpenAI response body times out, a saved chat is not reported as saved when storage is full, and finishing or skipping the guided tour does not overwrite a saved chat.
- Two-column results layout (work log unit 22, measured in Edge): results page height at 1440px went from **3585px to 1965px** (v1) and 4517px to 2366px (v2); at 1024px from 3866px to 1972px. This is not a phone improvement: see section (l).

---

## (j) Screenshots

> **Capture note:** The 11 historical captures in `docs/screenshots/` were refreshed on 2026-12-18 from a local production build compiled from app source `5e5c34c`, using `qa/accessibility/capture-screenshots.cjs` (Playwright, Chromium emulation, not a real device). Results replay the checked-in saved-state fixture; rules-only pages were served by the static preview without API routes. One console-error assertion therefore reports a local-preview 404; these screenshots are for layout and interaction reference, not a full clean API run or fresh model analysis. At the earlier verification point, no UI source files changed between the capture source and `9ead5d7`; later verifier and scope-pack UI changes are not reflected. Playwright then confirmed the deployed footer stamp `9ead5d7`. Captions below that say three columns describe the Round 2 layout; the Round 3 desktop results screen has two columns.


- `docs/screenshots/01-landing-light-desktop.png` — Light-theme desktop landing page showing the `"AI proposes · code verifies"` badge, prompt card, example chips, four **How it works** cards, and trust row.
- `docs/screenshots/02-results-light-desktop.png` — Light-theme two-column desktop results workspace (`Client message` highlights, `Evidence` with `Missing decisions` links + `Verified brief`, and WhatsApp bubble + `Client reply`) beneath the compact request bar and `SummaryStrip`.
- `docs/screenshots/03-results-dark-desktop.png` — Dark-theme two-column desktop results workspace displaying the bakery analysis under `[data-theme="dark"]`.
- `docs/screenshots/04-reply-applied-v2-desktop.png` — Reply-applied state (`v2`) after `1b 2b 3a 4b 5b 6a. Also please add a gallery page. We love pink.`: `Updated` lines in the brief (including a user edit, "menu with prices (edited)"), the message to the client with the six answered questions left out and Q7/Q8 keeping their numbers, and the two unmatched parts under **From the client, not matched to a question** with **Add to brief** / **Ignore**.
- `docs/screenshots/05-estimate-drawer-desktop.png` — **Your estimate** (`SpreadDrawer` / `SpreadPanel`) open on the right on the Mid-level preset, over a blurred backdrop, with `"Private: never included in anything you copy."`.
- `docs/screenshots/06-rules-only-fallback-desktop.png` — Rules-only fallback for "Build a modern website quickly" (`v1 · Rules-only`, `/api/analyse` blocked): the amber banner with **Try AI again**, the vague words highlighted, `Not checked` checklist rows, and the standard questions in the message to the client.
- `docs/screenshots/07-results-light-phone.png` — Light-theme phone viewport (`< 768px`) with segmented tabs (current tab order is `Brief`, `Message`, `Review`, `Questions`; the phone opens on `Brief`), `Client message` highlights, and sticky bottom action bar.
- `docs/screenshots/08-landing-dark-phone.png` — Dark-theme phone landing view showing the compact header with theme toggle, prompt card, stacked example chips, **How it works** cards, and trust row.
- `docs/screenshots/09-name-masking-preview-desktop.png` — Preview step: names and addresses detected by rules and shown as removable chips (`Name: Priya Sharma`, `Address: ...`), with `[email]`/`[phone]` masked and the masked text editable before sending.
- `docs/screenshots/10-demo-tour-desktop.png` — The 60-second guided demo (step 3 of 8) anchored over the results workspace.
- `docs/screenshots/11-reply-applied-v2-phone.png` — Phone after applying a client reply: Brief tab selected and the sticky action reads **View v2 brief** while other questions remain open.
- `docs/screenshots/2026-12-19-live-results-390.png` and `docs/screenshots/2026-12-19-live-results-1280.png` — Results from the fresh live analysis on deployed app build `00fa1ed` (Playwright Chromium, 390×844 and 1280×800).
- `docs/screenshots/2026-12-19-live-scope-pack-390.png` and `docs/screenshots/2026-12-19-live-scope-pack-1280.png` — Scope pack from that same journey, showing the browser-local approval wording at both viewports.
- `docs/screenshots/2026-12-19-scope-pack-candidate-390.png` and `docs/screenshots/2026-12-19-scope-pack-candidate-1280.png` — Scope-pack dialog captured from the local production build at 390×844 and 1280×800; uses the saved bakery fixture and makes no live analysis request. Included as direct visual evidence for the approval notice and responsive copy/print controls.
- `docs/screenshots/2026-12-19-candidate-68e2084-results-390.png` and `...-results-1280.png` — Results from the deployed candidate.
- `docs/screenshots/2026-12-19-candidate-68e2084-reply-390.png` and `...-reply-1280.png` — Applied sample reply with the v2 brief.
- `docs/screenshots/2026-12-19-candidate-68e2084-scope-pack-390.png` and `...-scope-pack-1280.png` — Scope-pack approval flow on the deployed candidate.

---

## (k) Testing notes

- **Earlier unit and integration run:** `npm test` on commit `9ead5d7` reported 114 test files, 1197 passed and 4 skipped (1201 total). The current follow-up run is listed in the final verification record above. The original app-candidate run recorded 1196 passed, 4 skipped. The two Round 3 verifier/question regressions that had been marked expected-fail are now ordinary passing tests.
- **Free-text reply scoring harness:** `eval/r3-replies.test.ts`. Without a key it runs the code-only (offline) mode; with `LIVE=1`, `OPENAI_API_KEY` and `OPENAI_MODEL` set it also calls the model through the same verifier as the app. It skips when the reply file `eval/r3/replies-freetext.json` is absent. Example: `LIVE=1 npx vitest run eval/r3-replies.test.ts`. Each live run costs one model call per reply.
- **Other evaluation:** `npm run eval` (offline suites; live suites only with `LIVE=1` and credentials), `npm run eval:study-d` (Study D benchmark, live only with `LIVE=1`). A pre-Round 3 baseline on the 12 fresh requests is in [`../eval/r3/baseline.md`](../eval/r3/baseline.md) (unchanged product code, one live run: Confirmed precision 85.7% (24/28), recall 80.0% (24/30)); it has not been re-measured on the Round 3 code.
- **QA scripts:** `qa/*.test.ts` run inside `npm test` (including the 20-request scope pack parity suite `qa/scopePack.test.ts`). Browser scripts: `npm run qa:accessibility`, `npm run qa:keyboard`, `npm run qa:screenshots -- <site-url> <output-directory>`; the original 11 submission screenshots use replayed data (capture details in section (j)). `qa/proof/journey.mjs` (full journey with axe and a Tab-only pass) was run on deployed app build `00fa1ed` (fresh final run recorded above); the separate accessibility and keyboard scripts were last run on the local build during Round 3 (axe reported 0 serious and 0 critical violations in 8 states; incomplete checks are not counted as violations). A read-only Playwright smoke on deployed commit `9ead5d7` confirmed its landing heading and footer stamp, but did not run a new analysis.

### Round 3 execution pass (17 Dec)

**New tests added this round:**

- `src/core/replyForms.round3.test.ts` — free-text reply forms: spacing variants (`1b 2a`, `1 b 2-a`), Hinglish forms (`pehla wala`, `dusra option`, `haan 3 chahiye`), negation (`4 nahi`), mixed input, and the no-match case: unmatched text stays unused and nothing becomes an answer.
- `src/core/approvalVariants.round3.test.ts` — approval phrases: `APPROVE BR 1A2B` and `br1a2b` are now treated as approvals; spaced, stale and wrong codes are rejected; trailing words after a code are not an approval.
- `src/core/projectKind.webapp.round3.test.ts` — covers the `web_app` rule in the project-type classifier (the rule measured on the holdout set below).

**Holdout project types (`eval/holdout-types.json`).** 14 AI-drafted synthetic requests with AI-assigned labels, not human-reviewed. Historical checkpoints were 7/14 before keyword fallback, 7/14 after it, and 10/14 after the `web_app` rule (which fixed H04–H06, leaving H07, H09, H10, H13 wrong); those rules were informed by misses and are in-sample. The later classifier change fixed H07 to reach 11/14 (in-sample); H09, H10 and H13 remain wrong. The separate 16-request synthetic set currently scores 16/16 (in-sample, tuned on its misses; first run 14/16). Neither set has human-reviewed labels or represents independent real-client validation. The original 12-request set improved from 10/12 to 12/12 only after F03/F05 diagnosis on the same examples (tuned/in-sample).

**Browser checks.** These are Playwright emulation, not a real device, run on a local build with `qa/proof/journey.mjs` and `qa/proof/rules-only.mjs`; screenshots are in `briefready-r3/proof`, not in the repo. Results page height: 2130 px at 390x844 and 1908 px at 1280x800. axe: 0 serious and 0 critical at both sizes. The reply box is reachable at 390. Scope pack `BR-716B` was approved at both sizes. The 3 phone tab buttons (`Message`, `Review`, `Questions`) were not reached by Tab (arrow-key tabs); fixed later in `017ada6`, every results tab is now reachable with Tab. During a 429 cooldown, the rules-only banner was visible and `Try AI again` was disabled at both sizes.

### Submission pass (17 Dec, later)

- **Per-answer Undo** (`R3-BUG-open-3`) is built: each applied answer has an "Undo answer to question N" button that reopens that question and keeps the other answers and notes. The test is now a normal passing test.
- **"To confirm" block** lists each open item once (no ticked rows, no lines already shown as open questions).
- **Second project-type holdout** `eval/holdout-types-2.json` (16 AI-drafted requests, labels AI-assigned, not human-reviewed): **first run 14/16 (87.5%)**, before any change. Misses: G06 (podcast cover art called a website), G07 (Hinglish "mobile app chahiye" with a side website called a website).
- **Classifier change** (rule: the first deliverable named is the main one; Hinglish app phrases; cover art, templates, signage as design): holdout 1 now 11/14, holdout 2 16/16. Both holdouts were used to find these misses, so **both numbers are in-sample**; the only clean figures are the first runs (7/14 and 14/16). Still wrong on holdout 1: H09 and H10 (app with a logo mentioned, called design) and H13 (app screens in Figma, called mobile app).
- **Live check of the deployed build `7316494`** (Playwright emulation, `qa/proof/journey.mjs`, a real analysis, so scope pack codes differ between runs): results page height 2117 px at 390x844 and 1958 px at 1280x800; axe 0 serious / 0 critical at both; reply box reachable at 390; scope pack approved at both (BR-FBAC, BR-C3D1); the 3 phone tab buttons were still not reached by Tab (arrow keys); fixed in `017ada6`. Not a real device.

### ASI adversarial run (17 Dec)

ASI1 drafted 160 tricky cases (`eval/asi-adversarial/*.json`: 40 project-type requests, 40 approval messages, 40 replies, 40 privacy-masking messages) with its own expected answers; `eval/asi-adversarial.test.ts` runs them against the real code and writes every mismatch to `eval/asi-adversarial.md` (it asserts no score). The expectations are AI-written and not human-reviewed; several are arguable.

- First run: project type 25/40, approval 22/40, replies 33/40, masking 30/40. After the first fix pass: approval 31/40, replies 37/40, masking 40/40, project type 35/40. After the latest targeted fixes: approval 32/40, replies 37/40, masking 40/40, project type 40/40. The added rules were derived from these mismatches, so latest results are tuned/in-sample; the generated mismatch list is [`eval/asi-adversarial.md`](../eval/asi-adversarial.md).
- Real defects found and fixed: Hinglish ordinals before a letter ("pehla b, dusra a") are now read as answers; spelled-out and dotted phone numbers are masked; "approve kar diya BR-..." approves; "anything but 2d" was read as the answer 2d; Instagram handles and "name [at] host [dot] com" emails were not masked; a clear approval with an emoji, "!!", "thanks", "ok," or full-width letters was ignored.
- Still open: positional replies for 8 questions ("a c b a c a b c") are not accepted by design; "not 4a, 4c instead" is left open as a conflict. The original four project-type mismatches in this ASI set were corrected; the current 40/40 is tuned on these same examples. Separate synthetic holdouts still include project-type misses (see section (i)). Approval mismatches remain strict by design (a command with other words around it, or a bare APPROVE with no code, is not an approval).

### Final judging pass and last fixes (18 Dec)

Three internal AI judge agents scored that iteration 85, 84 and 77 out of 100; the last saw only a short dossier. These are model-generated opinions, not event judge scores. All three put the ceiling without the owner's own input at about 89, because the remaining points need human-reviewed data, an itemised real-device test, or a server-side signed approval. What the team could still fix was fixed:

- The two-pass merge in `api/_lib/openai.ts` is now conservative: when one pass says a point is confirmed and the other says unclear, the merged point is unclear and keeps both passes' quotes (7 tests in `api/mergePasses.test.ts`; two fail against the old merge). This was drafted by Nebius and applied by `agy`.
- `api/` is now part of the TypeScript project check (`tsconfig.node.json`), so `npm run build` type-checks the serverless code; there were 0 type errors.
- The documentation gained a submission index, a final verification record, a how-to-verify table with commands and a single consolidated limitations list (drafted by Nebius and ASI1, corrected and checked by `agy` and by hand), and the README states the Node version and which model every measurement used.
- At the time of this judging pass, the remaining concerns were live-extraction stability (57%), AI-drafted evaluation data, browser-only approval and no physical iPhone/Safari test. The Study D gold labels were subsequently reviewed and accepted by Ratnesh Singh on 18 Dec; auxiliary evaluation sets remain unreviewed. A later owner-reported iPhone 15 Safari smoke check is recorded in section (k), but it does not resolve the broader coverage concern. The two expected-fail tests in the 17 Dec snapshot were fixed on 18 Dec.

### ASI1 read-only review and devil's-advocate judge (18 Dec)

Five ASI1 runs reviewed the code read-only (privacy masking, scope pack and approval, the API and rate limiter, saved-chat storage) and one `asi1-ultra` run argued the case against the project from the documents. Every claimed bug was reproduced before it was fixed; several were not bugs (the client already validates proposal numbers and options; oversized raw bodies are already rejected in `parseBody`; empty Payment milestones when payment is already shown under Scope is deliberate).

- Fixed, each with a test that fails without the fix: an account number written as "account, 123456789012" was not masked; "john (at) gmail.com" left "john" visible; a full stop after an @handle was swallowed; the parse-reply timeout stopped as soon as headers arrived, so a stalled body could hang; one unreadable saved chat made the whole saved-chat list come back empty; "APPROVE BR-1A2B," (trailing comma) was rejected as a wrong code and "APPROVE: BR-1A2B" was ignored; a hedged "maybe a login" flipped the project type to web app; a decision confirmed under Scope was repeated under Assumptions.
- Not fixed, known: some over-masking (short numbers after "a/c" become [account]); a long grouped reference number can be partly masked as a phone number; the rate limiter's in-memory fallback can be bypassed by rotating IPs; the Upstash window is fixed, not sliding.
- The devil's-advocate points that stand: live extraction stability is 57% across runs; auxiliary evaluation data is AI-drafted and unreviewed, and several numbers are in-sample; approval is a browser-side mark. The Study D gold was later owner-reviewed. These limits are stated in section (l).

### Fixes after the judging rehearsal (17 Dec)

Three independent AI judges scored the project 71, 70 and 70 out of 100 against the Round 3 rubric; one also used the live site. Their findings and what was done:

- **Saved-chat card** listed a platform the client had ruled out ("Platform: mobile app" after "no need for a mobile app"): fixed, with a test that fails without the fix.
- **Refresh** dropped the user on the start page: the app now reopens the active saved chat; "New request" still shows the start page.
- **Phone reply box** was only under the "Questions" tab: the tab is now "Questions & reply".
- **Approval wording** read like a client sign-off: the button and badge now say "in this browser only".
- **Brief and scope pack** (20/20 test-set parity, tuned/in-sample): a decision already confirmed is no longer also listed as an open question, repeated lines and hedged quotes are shown once, and a lone greeting such as "Bhai" is not listed as a requirement. Three tests, each failing without the fix.
- **Documentation:** contradictions that reviewers found in this document were corrected (title, Undo, expected-fail count, window disclosure, screenshot dates); the product PDF `docs/BriefReady-Round3-Product.pdf` was added. A later review found a few more stale lines, which were fixed on 17 Dec.
- **Second judging pass** (78, 72 and 81 out of 100; all three put the ceiling near 88–94 without the owner’s own input) led to more fixes: the scope pack no longer repeats a line in Scope and again in Assumptions or Payment milestones; greeting-only segments ("Bhai", "Hi bhai, thanks") are no longer offered as client requirements; the "still open" count includes every unresolved decision; the brief version now counts up (v2, v3, ...) after each applied reply batch; the reply status message is cleared by the next action; the phone summary row wraps and the sticky bar has a Reply button; text over the length limit is flagged as soon as it is typed. Each has a test that fails without it.
- **Third judging pass** (87, 84 and 80 out of 100) led to: an empty "Budget:" line is no longer shown next to a valued one; a reply note or "New from client" item is not added twice when the same reply is applied again; the "questions ready" count includes open "To confirm" items; the copied-questions message clears on the next action and approval shows one message; the sticky questions column ends before the Evidence section; the project-type chips wrap at 390 px. Tried and reverted because it broke existing tests: a new splitter for leftover reply text (it risked the "nothing silently dropped" rule) and a rule that kept only one point per single-value decision (it hid a reply note filed under Timeline). Known and left as is: a reply that mixes an answer with extra words can be shown as two fragments under "New from client".
- Not changed at that point: the judges' concern about AI-drafted, partly in-sample evaluation; the Study D gold was subsequently reviewed by the owner on 18 Dec, while auxiliary sets remain unreviewed. The contribution section (m) is the owner's own account, supplied on 17 Dec 2026; it records one by-hand phone check (OnePlus Nord CE 6, Brave, 17 Dec 2026; owner reports no problems, steps not itemised). The later owner-reported iPhone 15 Safari smoke check is recorded separately in section (k).

## (l) What does not work yet

*See also the consolidated [Known limitations](#known-limitations) list near the top of this document.*

- **Approval is not a signature.** `APPROVE BR-xxxx` and the **Mark approved in this browser only** button only set a mark in this browser's `localStorage`. Nothing proves the client sent the reply, and the mark is not shared with any other device.
- **The version code can collide.** `BR-` plus 4 hex digits is 16 bits (folded from a 32-bit FNV-1a hash), so two different packs can get the same code.
- **Limited iPhone/Safari check.** The owner reports opening the live site on an iPhone 15 in Safari and that it seemed fine. The steps, device OS/Safari versions, and recording were not itemised, so this is a smoke check rather than a reproducible compatibility test. On 17 Dec 2026 the owner also reported no problems during a hand check on a OnePlus Nord CE 6 in Brave; those steps were not itemised. Other documented phone checks used Edge at 390px and WebKit emulation.
- **Repeatable WebKit mobile smoke (`npm run qa:webkit-mobile`).** Playwright WebKit 27.2 with the iPhone 13 profile at 390×664 completed the landing, Bakery masked-preview, and all 8 guided-tour steps to results. Document/body widths matched the 390px viewport at all checks; 0 uncaught page errors. The recorded run is [`qa/accessibility/webkit-mobile-results.json`](../qa/accessibility/webkit-mobile-results.json). The script intercepted and aborted one `/api/analyse` request, so no model analysis was run. `field-sizing: content` was supported in this WebKit build, so the older-WebKit mirror fallback was not exercised. This is engine emulation, not an iPhone test.
- **Phone layout.** The two-column layout helps wide screens only; at 390px the results page got taller (2363px to 2705px, `r3/WORKLOG.md` unit 22, measured before the phone pass). The phone layout was reworked afterwards (2134 px at 390 px for v1, `r3/WORKLOG.md` unit 23).
- **Hinglish limits.** Negation and hedge handling depends on fixed English and Hinglish cue lists. The 40-reply set is AI-drafted, not human-reviewed; real client replies have not been measured.
- **Project-type detection is not independently validated.** Its original 12-request run was 10/12; the current 12/12 is a same-set diagnostic recheck after F03/F05 fixes (tuned/in-sample). The AI-labelled 14-request holdout is 11/14 (tuned/in-sample; H09, H10, H13 still wrong); the second 16-request set is 16/16 (tuned/in-sample; first run 14/16). The chip lets users correct a wrong guess, but these synthetic results do not establish real-client performance.
- **Estimates for non-website types** are days only, from uncalibrated default ranges; there are no rupee rates for them.
- **Auxiliary accuracy figures rest on AI-made labels.** The Study D gold labels were reviewed by the owner; the 40 replies and 12 fresh requests were not. All Study D comparisons are in-sample.

## Roadmap

Open items grouped near / next / later, with a rough effort and who does it. Dates are targets after the Round 3 deadline (19 Dec 2026), not promises.

| When | Item | Why | Effort | Who |
|---|---|---|---|---|
| Near | Review the AI-drafted 40 replies and 12 fresh requests, then re-run figures that depend on those sets | Study D gold labels are reviewed; auxiliary evaluation sets remain AI-drafted and unreviewed | 3-4 hours | Owner |
| Next (Jan 2027) | Project-type detection: fix the remaining holdout misses (H09, H10, H13) with examples not taken from the holdouts, and score on a fresh human-labelled set | Detection is keyword-based and still misses some requests; the chip is the fallback | 1-2 days | Team + owner (labels) |
| Next | Stabilise extraction (57% live stability): tighten how the two AI passes are merged when they disagree | A flaky live run is the largest reliability risk | 2 days | Team |
| Next | Calibrate the day rates for non-website estimates | Estimates for non-website types are days only and uncalibrated | 1 day + calibration data | Team + owner (rates) |
| Later (Feb 2027 onward) | Verifiable approval: a server-side signed approval and a shareable client link | Today `APPROVE BR-xxxx` only sets a mark in this browser (4 hex digits, so codes can collide) | 3-4 days (needs a small backend) | Team |

## (m) Contributions

*The owner's account, supplied by the owner (Ratnesh Singh) on 17 Dec 2026, and revised the same day after an independent check of each claim against the repository record: statements the record does not support (that the owner reviewed every diff and the eval data; the "testing" example) were removed, and concrete evidence (commits and files) was added.*

### 1. What was the original idea, and what made you pick this problem?

The original idea behind BriefReady was to help freelancers convert messy client messages into clear, structured project requirements.

Clients usually communicate through WhatsApp, emails or informal conversations. They might say something like, "I need a modern website, something simple, with online ordering." But that doesn't tell the freelancer everything they need to know before starting work.

Important details such as the number of pages, budget, deadlines, revisions, hosting and deliverables are often missing.

I chose this problem because unclear requirements can lead to misunderstandings, scope creep, incorrect quotations and disagreements between freelancers and clients.

I wanted to build something that helps freelancers clarify expectations before committing to a project.

### 2. Which product decisions were yours?

- **Rules-only fallback:** The application shouldn't become useless when the AI API is unavailable. It should still perform deterministic checks and generate follow-up questions.
- **Privacy masking:** Personal information should be masked locally in the browser before the request is sent to the backend. Users should also be able to review and control what gets masked.
- **WhatsApp copy format:** Follow-up questions should be formatted as simple, numbered, copyable messages because that's how many freelancers communicate with clients.
- **Scope Pack:** I wanted a professional document that freelancers could share with clients, containing the agreed requirements and an approval code.
- **Approval code:** The client can respond using a code such as `APPROVE BR-XXXX`, making approval easier to associate with a particular version of the scope.
- **Never guess:** If the client's response is ambiguous, BriefReady should leave the requirement unresolved instead of inventing an answer.

The underlying philosophy was that AI could propose information, but deterministic code should verify it before treating it as confirmed.

### 3. What directions did you give the AI tools that changed the outcome?

The product rule came from my Round 1 plan: the AI proposes a point, and code confirms it only if its quote and value are found in the client's message; anything that cannot be mapped stays open, "never guessed" (`docs/round1-plan-excerpt.pdf`, `src/core/verifier.ts`). I also asked for Hindi-English (Hinglish) client messages to be handled, because many Indian freelancers receive them.

For Round 3 I gave the agents working rules, and they changed what we can claim:

- **No keys, no held-out data.** Coding agents worked in copies without `.env.local` and without the 40 test replies or the 12 fresh requests (`eval/r3/README.md`, `r3/WORKLOG.md`). That is why 10/12 on the fresh set and the first reply run (87.0%, 0 wrong options) are figures the agents did not tune on.
- **Never round in our favour.** Every number in the docs must point to a file that measures it, first runs are reported before fixes, and in-sample results are labelled (holdouts 7/14 and 14/16 first, SUBMISSION (k)).
- **No "human-reviewed" unless it was reviewed by a person.** The docs say exactly what was and was not reviewed (SUBMISSION (l)).
- **Round 3 work built before the window is committed only after it opens, and the dates are disclosed** (SUBMISSION "Work prepared before the window"; `r3/WORKLOG.md`).
- **No force-push or history rewrite**; older commit messages are preserved in git history.
- **Who does what:** coding agents implement changes, review agents examine diffs and propose fixes, and the owner runs verification and controls commits (WORKLOG units 04, 18, 20).

### 4. What did you review before it was merged?

I did not read every diff before it was committed, and I won't claim that. For Round 3, an orchestrating coding agent reviewed each change and ran typecheck, lint, the full test suite and the build after every one of the 32 patches. A patch that failed on its own was committed only together with the patch that fixed it (01+02 and 09+10; SUBMISSION "How the commits were made"). The commits were then made in one sequence after the window opened.

My own review was of the running product:

- I used the app and sent back three problems that the tests had not caught. They are fixed in `9e65b17` (see answer 5).
- I had three AI judges score the project against the Round 3 rubric, twice (71/70/70, then 78/72/81). Every finding we acted on was fixed with a test that fails without the fix (SUBMISSION (k); commits `5185cfc`, `7d88378`, `f8d3dd1`, `47ea0e0`).

What I did not review line by line: the code diffs and the AI-drafted evaluation data in `eval/`. The docs say so.

### 5. Name one thing an AI tool proposed that you rejected or sent back, and why.

The agents had built and tested the questions screen, the WhatsApp copy and the phone action rows, and all tests passed. When I used the app I sent three things back:

1. **Design style stayed "open" after every question was answered.** No question existed that could ever close it, so a freelancer would have chased a decision the client was never asked about. The fix adds a design-style question.
2. **Copy for WhatsApp put the question indented and the options flush left.** In WhatsApp that reads upside down. It now sends the question flush left in bold, with the options indented.
3. **The Scope pack and Your estimate buttons ran off the screen** at narrow widths. The rows now wrap.

All three are in commit `9e65b17`, with tests in `src/core/questions.test.ts` and `src/components/QuestionsView.test.ts`.

### 6. Which tool did what?

- **Antigravity (`agy`):** Coding agent for Round 3 implementation. It is credited as co-author on one commit (`ddde3c6`) at my request.
- **Coding and review agents:** Implementation, diff review, test repair, documentation and independent judging. The owner remains responsible for the submitted work.
- **ASI1:** Drafting code, tests, documentation text and evaluation and test data.
- **Study D gold:** Initially AI-drafted in Round 2 (`c425539`, whose original commit note predates the human review); Ratnesh Singh reviewed and accepted the labels on 18 Dec 2026. See `eval/gold.json` provenance.
- **OpenAI Codex:** Assistance in earlier rounds (co-author trailers from 14 Dec) and the saved-chat titles change and its encoding fix, merged on 17 Dec (`b0c66a8`, `d0ce909`).

`r3/WORKLOG.md` records which tool did each unit of Round 3 work.

### 7. What did you test by hand, on which device, and what did you find?

By hand I used the running app and found the three problems in answer 5 (fixed in `9e65b17`).

Everything else in the test record is automated, not by hand: Playwright with Chromium emulation at 390 and 1280/1440 px, light and dark, saved chats, reply apply, keyboard-only use and the Scope pack approval (`qa/proof/journey.mjs`, SUBMISSION (k)), and axe with 0 serious and 0 critical violations (18 incomplete checks) in 8 states (`docs/audit/accessibility-live-2026-12-14.md`). Round 2 also used WebKit emulation.

Emulation is not a physical iPhone. The owner reports a separate manual check of the live site on an iPhone 15 in Safari; it seemed fine, but the steps and OS/browser versions were not itemised. On 17 Dec 2026 the owner also tested the live site on a OnePlus Nord CE 6 in Brave and reported no problems, without itemising the steps.

### 8. What went wrong during the project, and what did you do about it?

One significant issue was that the AI sometimes missed explicit exclusions in client messages. For example, a client could explicitly say that a particular feature wasn't required, but the extraction process might fail to recognise that exclusion. We addressed this by introducing a deterministic, rule-based exclusion detector and integrating it into the verification pipeline.

Another issue involved the evaluation identifying three rule gaps:

- Negation handling for "skip".
- Hedging detection for "probably".
- Hindi-English mixed-language negation.

The tricky evaluation suite improved from 22/25 to 25/25 in the recorded simulated-AI evaluation after the fixes.

We also encountered browser-layout and mobile-interaction issues, which resulted in additional regression tests and UI corrections.

### 9. Which gold labels or evaluation corrections did you specify yourself?

`eval/gold.json` ("method" field), `CHANGES.md` and `eval/precision.md` record five Study D adjudications that I made on 14 Dec (diff in commit `9b3de8f`):

- R07 features: Confirmed → Unclear ("A contact channel is the minimum" sets a floor, not a feature list).
- R08 pages: Confirmed → Unclear.
- R02 and R03 hosting: marked borderline, because owning a domain says nothing about hosting.
- R13: "Not sure yet about bringing in existing data" is not a content supplier, so it became Missing.

Two honest limits:

- The R08 change moved the label to what the system already output: it says Unclear in all 6 recorded runs (`eval/status-snapshot.json`). That cell is therefore not independent evidence of accuracy.
- At the time of the 14 Dec adjudication, I changed five cells after looking at the recorded results; the remaining labels were AI-drafted and AI-reviewed only (`c425539`). On 18 Dec I reviewed and accepted the full Study D gold set, including those cells; that later review does not make the in-sample results independent.
- Two later AI second opinions read R07 and R08 as Confirmed, and one reads R13 as Unclear. These three cells are now marked borderline, and `eval/precision.md` reports recall under both readings (the gap is entirely R08, which agreed with the system's output in all 6 runs).

### 10. What did you write or edit by hand, if anything?

I did not hand-write the product code; AI agents wrote it (answer 6). What I wrote myself:

- **The Round 1 plan text** for the three named improvements (`docs/round1-plan-excerpt.pdf`). It fixed the core rules: value-level verification, "never guessed", and the estimate "never put into client messages".
- **This contributions account** (commit `3282daa`; two statements were corrected to match the record, as noted at the top).
- **The working rules for the agents** (answer 3) and **the bug reports in answer 5**.

### 11. What would you not claim?

- I wouldn't claim that I personally hand-wrote every line of code.
- I wouldn't claim that the evaluation dataset was entirely human-reviewed.
- I wouldn't claim that zero invented Confirmed points proves 100% accuracy.
- I wouldn't claim that automated browser emulation is equivalent to physical-device testing.
- I wouldn't claim I read every diff before it was committed.
- I wouldn't claim that BriefReady eliminates all scope misunderstandings.

I would rather explain exactly what was implemented, what was measured and what limitations remain. I would not present the Study D precision as accuracy: it is in-sample, the gold set is AI-drafted, and one of the owner-adjudicated cells (R08) matches what the system already said. We also removed the "Decisions Covered 9/9" metric because it was always 9/9 (`bc8590c`).

### 12. If you had one more week, what would you do first, and why?

My first priority would be improving extraction accuracy and reliability. The evaluation results show that BriefReady can track requirements and expose missing information, but extracting the correct information consistently remains challenging.

1. **Improve extraction accuracy:** Expand evaluation coverage for ambiguous, conditional and multilingual client messages.
2. **Improve the evaluation dataset:** Have independent humans review the gold labels instead of relying entirely on AI-drafted labels.
3. **Improve privacy:** Test masking against more real-world Indian names, addresses, financial identifiers and unusual message formats.
4. **Strengthen the client approval workflow:** Test version changes, outdated approval codes and modifications after approval.
5. **Improve real-world testing:** Test the entire freelancer-to-client journey on actual desktop and mobile devices.

My goal would be to make BriefReady dependable enough that a freelancer could use it in a real client engagement, rather than just demonstrate it successfully during a hackathon.

## Work prepared before the window

**What this section is.** Round 3 opened on 16 Dec 2026 at 23:59 IST. Most of the Round 3 work was built **before** that moment, in an uncommitted working tree, and was committed afterwards. This follows the organiser's written ruling of 15 Dec 2026 (as given to the team leader): finalists may work on Round 3 before the window but must not commit until it opens. None of the Round 3 product work was committed, pushed, merged or deployed before the window opened. The only commits made before it, after Round 2 judging, are the two between-rounds commits listed below (`97da52f`, `754b1eb`). The Round 3 commits below were created on 17 Dec 2026 between 00:06 and 00:12 IST. Their dates therefore show when they were committed, not when the work was written; each commit message says so, and the work log with the real timeline is [`r3/WORKLOG.md`](../r3/WORKLOG.md).

**Between-rounds commits (before the window, after Round 2 judging, not hidden):** `97da52f` (frozen Round 3 test sets, 15 Dec 00:18 IST: 20 type labels, 40 replies, 12 fresh requests, with SHA-256 hashes in `eval/r3/README.md`) and `754b1eb` (six masking leaks that sent personal data to the server unmasked, 15 Dec 01:07 IST). Earlier commits of 13 and 14 Dec are in the history with their dates.

**How the work was done (AI disclosure).** Under the owner’s direction, coding agents worked in separate copies and review agents examined selected changes and evaluation findings. The owner reviewed the result and is responsible for it. The product uses the model configured by the operator at run time.

**How the commits were made.** The work was saved as 32 patches, each tested on its own on a clean copy. Two patches fail the test suite when applied alone (the first switches six bug tests back from "expected to fail" only in the second; the other leaves an old type name that the next patch renames), so they were committed as pairs: patches 01+02 and 09+10. That gives 30 patch commits, plus the merge of the preparation branch, the preparation-branch commit and a work-log commit.

The full commit history is available in git; the earlier round's selected commit notes are in the linked work log.
**Honest limits (details and sources in [`r3/EVAL-NOTES.md`](../r3/EVAL-NOTES.md)).**
- The Round 3 auxiliary data in `eval/r3` is AI-drafted or AI-labelled and **not human-reviewed**: the 40 replies, 12 fresh requests, type labels and adversarial examples. The separate Study D gold labels in `eval/gold.json` were reviewed and accepted by Ratnesh Singh on 18 Dec 2026.
- "Held out": the 40 replies were kept away from the coding agent, but after the first live run they were used to diagnose failures. The first run (87.0% of answers correct, 0 wrong options, before any fix) is the cleaner figure; the later run (87.0%, 0 wrong, 0 ungrounded, 0 dropped words) is in-sample. The drop metric was redefined after the first run.
- Project types: 20/20 on Study D is tuned (the classifier author saw the labels); the 12-request synthetic set was 10/12 on its first run and is now 12/12 after same-set diagnosis, so the latter is in-sample. Current auxiliary holdouts are 11/14 and 16/16, both synthetic and AI-labelled.
- Scope pack: the approval is a mark kept in the browser, not a signature; the version code is 4 hex digits, so collisions are possible; it was checked in a real browser at 390 px and 1440 px, not on a real iPhone or Safari.
- The phone page is shorter than before the Round 3 phone fix, and was checked in Chromium (Edge), in Playwright emulation, and once by hand on an Android phone (OnePlus Nord CE 6, Brave). The owner later reported a separate iPhone 15 Safari smoke check; it is not part of these automated measurements. The brief's "To confirm" block no longer repeats ticked rows. A step bar and a "Brief ready" card were not built. The two expected-fail regressions noted in the 17 Dec snapshot were fixed on 18 Dec.

## Study D metric removed (17 Dec)

The "Decisions Covered (of 9)" metric was always 9/9 and so said nothing. It is no longer computed in `eval/studyd.test.ts`, and it was removed from the archived outputs `eval/study-d-raw.json`, `eval/study-d-live-raw.json`, `eval/study-d-live-raw-2026-12-14-prior.json` and `eval/study-d-results.md` (no other number changed; `R3-BUG-open-6` is now a normal passing test). The earlier archived files therefore differ from what was committed on 14 Dec; the git history has the originals.
