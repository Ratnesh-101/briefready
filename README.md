# BriefReady

**Development tools (owner-reported):** Fetch.ai CLI, including its Ultra model, was used for labour and judge passes; Antigravity orchestrated those CLI tasks under Claude's orchestration. This describes the reported development workflow, not product runtime dependencies.

BriefReady takes a messy client message (from WhatsApp, email, or call notes), masks personal contact details in the browser, extracts scope claims through an AI proposal step, and checks each claim against the client's words before generating a structured brief and follow-up questions. Message points are marked **Confirmed** when grounded in the client's wording by an exact match or marked **Snapped** when code aligns a close quote to the source text. Reply-confirmed points are shown as **Client reply**; user label changes are marked **Overridden by you**. These checks do not guarantee that a point is filed under the correct decision; measured precision is in [`eval/precision.md`](eval/precision.md).

**Evaluation caveat:** internal regression baselines only, not independent accuracy estimates. On the 20 Study D requests (AI-drafted prompts with owner-reviewed AI-drafted gold labels), in-sample status-level Confirmed precision/recall are 100.0% (62/62) / 89.8% (62/69) stored and 100.0% (66/66) / 95.6% (66/69) in the latest live run (86.1% / 91.6% recall under AI second opinions; [`eval/precision.md`](eval/precision.md)). Latest live Study D extraction covered **1.83/9** decisions per request (**110/540 extracted; 430/540 had no extracted point**) across 20 requests × 9 decisions × 3 repeats, from the pre-template run ([`eval/study-d-comparison.md`](eval/study-d-comparison.md)). This 9-decision coverage count is distinct from the template-aware precision denominator, which excludes not-applicable rows. Mean live extraction stability across the five-request run was **57.0%**, after earlier sessions measured 74.2% and 66.7%; the cause of the decline has not been isolated ([`eval/live-results.md`](eval/live-results.md)). Reply and project-type sets are AI-authored and not human-reviewed.

## Submission index

| Item | Where it is (file or section, linked) | How to check it |
|---|---|---|
| Working link | [Live site](https://briefready-flame.vercel.app); [docs/SUBMISSION.md, section (a), name and links](docs/SUBMISSION.md#a-project-name-team-and-links) | Open the site. The footer build stamp is the short git hash, so compare it with the build being reviewed. |
| Source repo | [GitHub repository](https://github.com/Ratnesh-101/briefready), [MIT](LICENSE) | Open the repository and inspect the source (`LICENSE` is MIT). |
| Product PDF | [docs/BriefReady-Round3-Product.pdf](docs/BriefReady-Round3-Product.pdf), product summary first, then the full submission | Open the PDF. To rebuild it, install the stated dependency with `pip install markdown`, then run `python qa/pdf/build-product-pdf.py`. |
| Demo access | No account needed | The site opens to its main intake page with built-in examples; there is no sign-in wall or demo credential. Saved chats appear on that page when the browser already has saved drafts. |
| Complete feature list | [docs/SUBMISSION.md, section (c), completed features](docs/SUBMISSION.md#c-completed-features) | Read section (c). Distinguish completed features from the [Roadmap](docs/SUBMISSION.md#roadmap) and [Known limitations](docs/SUBMISSION.md#known-limitations). |
| Technical architecture and implementation summary | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); [docs/SUBMISSION.md, section (d), technology and implementation](docs/SUBMISSION.md#d-technology-and-implementation-details) | Read both documents and compare the implementation summary with the repository source. |
| Improvements after Round 2, including the three named improvements | [docs/SUBMISSION.md, section (i), Round 3 improvements](docs/SUBMISSION.md#i-round-3-improvements-delivered); [r3/WORKLOG.md](r3/WORKLOG.md) | Check that section (i) covers all three named Round 3 improvements (1. Project-type templates, 2. Verified free-text and Hinglish replies, 3. Client scope pack and approval code) and describes the changes, then use the worklog to trace the work. |
| Testing details | [docs/SUBMISSION.md, sections (e), evaluation and QA, and (k), testing notes](docs/SUBMISSION.md#e-evaluation-and-qa-summary); [Final verification record](docs/SUBMISSION.md#final-verification-record); [eval/r3/README.md](eval/r3/README.md) | The package requires node >=20.18. `npm test` runs all unit, integration and qa suites. `node qa/proof/journey.mjs <url>` needs Playwright and prints page heights, axe counts, tab reachability and the approval result at 390x844 and 1280x800. The R3 README records frozen test sets with SHA-256 hashes. |
| Roadmap | [docs/SUBMISSION.md, Roadmap](docs/SUBMISSION.md#roadmap) | Read the Roadmap section and compare planned work with completed features in section (c) and [Known limitations](docs/SUBMISSION.md#known-limitations). |

## Event submission checklist

The event rubric weights product completeness (25), the three named improvements (20), reliability under normal use (20), usability and real-world fit (20), and documentation/roadmap (15). The submission maps these to [completed features](docs/SUBMISSION.md#c-completed-features), [Round 3 improvements](docs/SUBMISSION.md#i-round-3-improvements-delivered), [evaluation and QA](docs/SUBMISSION.md#e-evaluation-and-qa-summary), and the [roadmap](docs/SUBMISSION.md#roadmap). Event instructions require no social-media post, LinkedIn/Instagram post, or video demo. Deadline supplied for this submission: **19 Dec 2026, 23:59 IST**.

No demo account is required: the site has no sign-in wall or user accounts. Start with the **Bakery** example on the home screen, then try **Short & vague** to see how unanswered details stay open. Saved chats are stored locally in that browser.

**Live app:** https://briefready-flame.vercel.app

**Product PDF:** [`docs/BriefReady-Round3-Product.pdf`](docs/BriefReady-Round3-Product.pdf), generated from `docs/PRODUCT-SUMMARY.md` and `docs/SUBMISSION.md` with `python qa/pdf/build-product-pdf.py` (needs `pip install markdown`); regenerate it after changing either source document.

**Screenshots:** 15 desktop and phone captures in [`docs/screenshots/`](docs/screenshots/): 11 replay captures (`01-landing-light-desktop.png` through `11-reply-applied-v2-phone.png`) from 2026-12-18 show the older local build `5e5c34c`; they are historical layout/fixture references. Four live captures from the deployed `00fa1ed` build show results and the scope pack at 390px and 1280px (`2026-12-19-live-results-390.png`, `2026-12-19-live-scope-pack-390.png`, and the corresponding `-1280` images). The full Playwright analysis journey and axe results for `00fa1ed` are recorded in [`docs/SUBMISSION.md`](docs/SUBMISSION.md#final-verification-record).

**Round 3:** project-type templates, verified free-text and Hinglish replies, and a client scope pack with an approval code are built. See [Round 3 improvements (delivered)](#round-3-improvements-delivered) below and [`docs/SUBMISSION.md`](docs/SUBMISSION.md), section (i). For when this work was done, see [`docs/SUBMISSION.md`](docs/SUBMISSION.md) section "Work prepared before the window".

## What It Produces

1. **Highlighted client message (`OriginalPane`)** — Shows the masked request text with interactive spans for `Selected`, `Confirmed`, `Unclear`, `Hedged`, `Conflict`, `Excluded`, and `Vague term` hits.
2. **Evidence & Missing decisions (`PointsPane`)** — Lists **Missing decisions** with `Ask → Q{n}` links directly into the follow-up questions bubble, followed by points that passed the code checks, each with source quote(s) (exact match or marked Snapped), status badges, meta tags (`found by rules`, `Snapped`, `Overridden`, `Client reply`, `Superseded`), verification reasons, manual `Change label` + optional reason, and dropped AI suggestion count.
3. **Per-type scope checklist** — The project type (website, web app, mobile app, design / branding) is detected and shown as a **Project type** chip the user can change. Each type has its own decisions (`src/core/projectTemplates.ts`: website 10, web app 8, mobile app 8, design / branding 9; the website list is `Pages / size`, `Features (e.g. orders, payments)`, `Deadline`, `Budget`, `Who provides the content`, `Rounds of revisions`, `Hosting and domain`, `Maintenance after launch`, `Payment terms`, `Design style`), tracked as `Confirmed`, `Unclear`, `Missing`, or `Not checked` and surfaced in `SummaryStrip`, `PointsPane`, and the **Deliverables checklist** section of `BriefEditor`.
4. **Editable brief (`BriefEditor` + `SummaryStrip`)** — The section heading reads **Code-checked brief** (UI text; it means the points passed the code checks, not that the brief is proven). Builds a structured brief of up to 8 sections (`Project`, `Timeline`, `Confirmed requirements`, `Budget and revisions` when there is a budget or revisions line, `Out of scope` when something is excluded, `Deliverables checklist`, `Open questions`, and `Your terms` when it has lines; `Your terms` is never copied) with auto-wrapping inline editing, dashed `To be confirmed` pills, a **Copy brief** split button (`Plain text` / `Markdown`), `Show v1` / `Show v2` toggle with `Updated` badges, and `Reset edits`.
5. **WhatsApp follow-up questions (`QuestionsView`)** — Generates plain-text multiple-choice (or open-ended deadline) questions from the project's priority list (website 10, web app 8, mobile app 8, design / branding 9 possible slots). At most 6 open questions appear in the main list; additional open questions follow under "More questions (optional)". A decision stays askable if any part remains open, even when another facet is confirmed. After a reply, answered questions are left out and the rest keep their numbers. The questions appear inside a keyboard-focusable outgoing WhatsApp-style bubble (`#DCF8C6` light / `#005C4B` dark) with `#question-{n}` targets and `Copy for WhatsApp`.
6. **Client reply parser & v2 brief update (`ReplyBox` + `Toast`)** — Parses short coded client replies (e.g. `1b 2a 3c`) in code with no AI call; for free-text and Hinglish replies the AI proposes answers and code applies only those whose quote is found in the reply (Round 3, see [Reply Parser](#reply-parser)). It turns unambiguous answers into confirmed `Client reply` points that update the brief to `v2`, leaves ambiguous tokens open under **Still open, not guessed** alongside **Try a sample reply**, and shows toast feedback (`ToastProvider`). The sample reply is generated from the current numbered list.
7. **Scope Spread (`SpreadDrawer` + `SpreadPanel`, optional, off by default)** — Opened via **Your estimate** in `SummaryStrip`; lets you pick `Student`, `Mid-level`, `Studio`, or `Custom rates`, estimates min–max days and fee range (`"your estimate"`), re-ranks follow-up questions by spread reduced, warns if a confirmed budget ceiling is below your estimate minimum, and is marked `"Private: never included in anything you copy."`. Rupee figures are for websites only; the other project types get a days-only range.
8. **Client scope pack (`ScopePackModal`, Round 3)** — Opened via **Scope pack**; a print / PDF pack built from the brief on screen, with a `BR-XXXX` version code and a WhatsApp message asking the client to reply `APPROVE BR-XXXX`. The estimate is included only if the user switches it on.

### UI, Themes & Masking Preview

- **Modern light & dark UI**: Self-hosted `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` fonts, light/dark themes toggled via `ThemeToggle` in `SiteHeader` (stored in `localStorage` under `briefready:theme`, defaulting to `prefers-color-scheme`), hero landing with `"AI proposes · code verifies"` badge, example chips, **How it works** cards, trust row, a 4-step `LoadingProgress` status card (`Masked`, `Rules checked`, `AI proposing points`, `Code verifying`) alongside a 3-column workspace skeleton (`"AI proposing points"` renders while awaiting `/api/analyse`, with `"Still working..."` after `8s`), `ErrorBoundary` staged recovery around the results workspace, and a `SiteFooter` build stamp (`build <hash> - <date>`).
- **Local masking preview**: `maskPersonalInfo()` (`src/core/mask.ts`) masks emails, URLs, UPI IDs, GSTIN, PAN, IFSC, triggered bank accounts, Aadhaar, phones, and triggered PIN codes locally, and `src/core/maskNames.ts` composes with it to mask likely person names (`[name]`), street addresses, and 6-digit Indian PIN codes (`[address]`) by deterministic rules (best effort, user-controlled) before opening the editable **What will be sent** `PreviewBox` inside the prompt card with removable unmask chips and a **Mark private** (`[private]`) selection action.
- **Responsive workspace (`ResultsLayout`)**: since Round 3, 2 columns at `>= 1024px` (brief on the left; questions, **Copy for WhatsApp** and the reply box sticky on the right; narrower right column below 1280px) with the client message and review merged into one **Evidence** area closed by default, 1 column at `768–1023px`, and segmented tabs (`Brief`, `Message`, `Review`, `Questions`) with a sticky `MobileActionBar` on phones (`< 768px`). Results open on `Brief`.
- **Guided 60-second demo (`DemoTour`)**: Click **Take a 60-second guided tour** on the landing page to step through the full 8-step bakery workflow (trying `/api/analyse` with an `8s` timeout and falling back to a recorded real-model bakery response if unavailable or slow).

## Core Principle: "AI proposes, code checks"

The AI model's output never becomes a Confirmed point on its own:

- The backend (`api/analyse.ts` + `api/_lib/openai.ts`, `maxDuration: 30` in `vercel.json`) receives the **masked** request inside `<<<REQUEST ... REQUEST>>>` delimiters and uses OpenAI strict JSON Schema output across parallel passes (`OPENAI_PASSES`, default `2`, clamped `1–3`, `20s` timeout per pass) so the model (`gpt-6-luna`) only proposes `{ decision, value, suggested_label, quotes, note }`.
- Deterministic TypeScript code (`src/core/verifier.ts`) is the **only** component allowed to mark an extracted point as `Confirmed`. If the model invents a requirement with no matching quote in the request, the verifier drops it. If the value goes beyond the quote, is hedged, is vague, or conflicts with another statement, the verifier downgrades it to `Unclear`.
- **What the code checks guarantee:** each pipeline-confirmed point is grounded in the client’s words (exact match, or marked Snapped) and passes value, negation, hedge, vague-term and conflict checks described below. Reply-confirmed points carry a `Client reply` label; user changes carry `Overridden by you`. **What it does not guarantee:** that the quote supports the decision the point is filed under, or that every point was extracted. Internal regression baseline only—not independent accuracy: against the AI-drafted, owner-reviewed gold set, status-level precision/recall are 100.0% (62/62) / 89.8% (62/69) on the stored file and 100.0% (66/66) / 95.6% (66/69) on the latest live file. Each file contains 60 analyses of the same 20 requests; 447 of 540 possible request/decision/repeat rows are applicable after excluding project-type `notApplicable` rows. With R07/R08/R13 at the AI-second-opinion labels, recall is 86.1% (62/72) stored and 91.6% (66/72) live (precision remains 100.0%). This scores status only, not quote correctness or correct decision assignment; see [`eval/precision.md`](eval/precision.md).
- On the client (`src/hooks/useAnalysis.ts`), `/api/analyse` requests use an `AbortController` (`25s` timeout) with one automatic retry on network errors, timeouts, or `5xx` (never on `4xx`/`429`), `Retry-After` cooldown handling on `429`, and run-sequence cancellation. If the AI endpoint is unavailable, times out, or returns an error, BriefReady falls back cleanly to **rules-only mode** (`aiAvailable: false`), running deterministic vague-term, date, and exclusion checks without pretending AI-dependent checklist items are `Missing` (they show as `Not checked`), and shows an amber rules-only banner with **Try AI again** (disabled during active `429` cooldowns).

## Pipeline Architecture

```text
Client message (browser)
  │
  ▼
[1. mask]  src/core/mask.ts + src/core/maskNames.ts -> maskPersonalInfo() + detectNamesAndAddresses() / applyNameAndAddressMasks()
  │        Masks email, url, upi, gstin, pan, ifsc, account, aadhaar, phone, pin, plus rule-based name/address & manual [private]
  │        -> user reviews, unmasks false-positive chips, marks text private, or edits embedded PreviewBox inside the prompt card
  ▼
[2. AI proposes]  POST /api/analyse  ──(unavailable / error / rate-limited)──┐
  │               (Upstash/in-memory rate limit + callOpenAIMultiPass,       │
  │                OPENAI_PASSES=2, strict JSON schema, gpt-6-luna)          │
  │ { ok: true, points }                                                     │ { ok: false, error }
  ▼                                                                          ▼
[3. rule pass + verifier decides]  src/pipeline.ts + src/core/rules.ts + src/core/exclusions.ts + src/core/verifier.ts
  │  • Rule pass: findVagueTerms() (52 VAGUE_TERMS entries), projectKindOf() (project type), findDates() (chrono-node + aaj/parso/agle hafte/agle mahine),
  │    splitClauses(), negation/hedge cues, detectExclusions()
  │  • Verifier: grounds quotes, checks valueInSpans(), flags exclusions/hedges/conflicts
  │  • Rules-only fallback: 0 AI points; vague terms + findDates() + detectExclusions() still run
  ▼
[4. checklist]  src/core/checklist.ts + src/core/projectTemplates.ts -> the type's decisions, 10 / 8 / 8 / 9 (Confirmed / Unclear / Missing / Not checked)
  │
  ▼
[5. brief]      src/core/brief.ts -> editable brief, up to 8 sections (plain text / Markdown)
  │
  ▼
[6. questions]  src/core/questions.ts -> WhatsApp-formatted questions (6 main + optional) (ranked by src/core/spread.ts if active)
  │
  ▼
[7. UI]         src/App.tsx -> SummaryStrip, ResultsLayout (OriginalPane, PointsPane, BriefEditor, QuestionsView, ReplyBox, MobileActionBar)
                  │            (6 stylesheets in src/styles/: tokens.css, base.css, components.css, landing.css, workspace.css, print.css)
                  ├──► ReplyBox -> "APPROVE BR-xxxx" checked first (src/core/scopePack.ts, no network call)
                  │             -> coded reply: src/core/replyparser.ts (no AI call)
                  │             -> free text left open: POST /api/parse-reply -> src/core/replyVerifier.ts
                  │             -> v2 brief diff + Toast feedback
                  ├──► ScopePackModal -> src/core/scopePack.ts (BR-XXXX code, print.css)
                  └──► SpreadDrawer / SpreadPanel -> src/core/spread.ts ("your estimate" only)
```

For module-level details, types, and API contract, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## How Verification Works (Plain Words)

In `src/core/verifier.ts` (`verify()`), every AI-proposed point goes through deterministic checks:

1. **Quote grounding (`findInOriginal`)**: Every quote is searched in the masked request after normalisation (lowercasing, straight quotes, standard dashes, collapsed whitespace, and English number words like `four` -> `4`). If an exact normalised match isn't found, a word-window fallback checks windows of 70%–130% of the quote's word length requiring at least 90% word overlap (`Snapped`). If **no** quote matches anywhere in the request, the point is **dropped**.
2. **Value stays inside the quote (`valueInSpans`)**:
   - For `deadline`, `chrono-node` compares the parsed day and month of `value` against dates parsed in the matched quote span(s).
   - Otherwise, every number in `value` must appear in the matched span(s), and every non-stopword content word must appear in the matched span(s) (with light plural tolerance such as `cakes` / `cake` and `bakeries` / `bakery`).
   - If the value goes beyond the quoted text, the point is marked `Unclear` (`value goes beyond the quote`).
3. **Exclusion / negation (`hasNegationBefore`, `hasHindiNegation`)**: The request is split into clauses (`.`, `,`, `;`, `!`, `?`, newlines, and `but`). If an English negation cue (`no`, `not`, `without`, `skip`, `no need for`, etc.) appears before the value—ignoring exceptions like `no later than` or `no more than`—or a Hindi-English negation cue (`nahi chahiye`, `zaroorat nahi`, `mat banao`, `chhod do`, `nahi`, `nahin`, `mat`, `bina`, etc.) appears anywhere in the clause outside the value itself, the point is given sub-label **`Excluded`** and placed under **Out of scope** in the brief.
4. **Hedging (`hasHedge`)**: If the point is not excluded, the clause (with negation exceptions like `no later than` stripped first so `later` doesn't falsely trigger) is checked for uncertainty cues (`maybe`, `might`, `if possible`, `later`, `optional`, `probably`, `i think`, `not sure`, `shayad`, `ho sakta hai`, `dekhte hain`, `baad mein`, `abhi nahi`, `pata nahi`, etc.). Hedged points are marked `Unclear` with sub-label **`Hedged`**.
5. **Budget & style specificity**:
   - A `budget` value with no digits (e.g. `"flexible"`) is marked `Unclear` (`no amount given`).
   - Any would-be `Confirmed` value that contains a detected vague term is capped at `Unclear` (`vague wording`), across all decisions. `design_style` keeps its more specific `vague style words` reason.
6. **AI `unclear` stays `unclear`**: If the AI marked `suggested_label: "unclear"`, the verifier never promotes it to `Confirmed`.
7. **Conflict detection (`markConflicts`)**: For 5 single-value decisions (`deadline`, `budget`, `pages`, `revisions`, `concept_count`; `SINGLE_VALUE_DECISIONS` in `src/core/verifier.ts`), if two or more non-excluded `Confirmed` points have differing normalised values, all of them are marked `Unclear` with sub-label **`Conflict`** (`two statements disagree`).

### Missed-exclusion safety net

Because live LLM extraction can occasionally skip an explicit client exclusion, `src/core/exclusions.ts` (`detectExclusions`, wired into `src/pipeline.ts`) runs a deterministic rule-based pass over the request clauses to catch explicit English and Hindi-English exclusions. Any exclusion not already covered by an AI point in the same clause is passed through the exact same `verify()` checks in `src/core/verifier.ts` (never bypassing quote grounding or verification)—including in rules-only fallback mode when AI is unavailable—and is tagged with a **`found by rules`** badge in the UI.

## Labels & Statuses

- **Point labels**:
  - `Confirmed`: Grounded in an exact/snapped quote, value supported by the quote, not hedged, not conflicting, and passed specificity checks.
  - `Unclear`: Failed one of the verifier checks or flagged `unclear` by the AI.
- **Point sub-labels**:
  - `Excluded`: Client explicitly asked *not* to include this item; listed under **Out of scope** in the brief.
  - `Hedged`: Stated tentatively or conditionally (e.g., `"maybe later"`); point label is `Unclear`.
  - `Conflict`: Multiple differing confirmed statements exist for the same single-value decision; points are downgraded to `Unclear`.
- **Checklist statuses**:
  - `Confirmed`: At least one non-excluded `Confirmed` point and no `Unclear` points for that decision.
  - `Unclear`: At least one `Unclear` point (or only `Excluded` points) for that decision.
  - `Missing`: AI extraction ran (`aiAvailable: true`), and zero points exist for that decision.
  - `Not checked`: AI extraction was unavailable (`aiAvailable: false`) and the rules could not find a fact for that checklist decision. Rules-only mode can add Unclear cards marked `found by rules, confirm` for detected dates, rupee/k amounts, and page counts; it also flags vague wording and exclusions. AI-dependent decisions without a rule-found fact remain `Not checked`.

## Reply Parser

`src/core/replyparser.ts` parses client answers pasted into the **Client reply** box (`ReplyBox`) following a strict **never guess** rule:

- **Supported clean formats**:
  - Numbered answers with or without separators and prefixes: `1b 2a 3c`, `1-b, 2-a, 4-c`, `1) b 2) c 5) a`, `1.b`, `1:b`, `Q1 b`, `q1b`, multiline (`1b\n2a`), uppercase/lowercase (`1B 2C`), and polite greetings/emojis (`Hi sir, 1) b, 2: c, 6a please 🙏`).
  - Repeated identical answers (`1b 2a 1B`) are accepted once.
  - Pure positional replies when no numbered tokens exist and only polite filler words, neutral punctuation, and emojis surround single option letters matching the number of main-list questions that have options (e.g. `b a c d a b`, `b, a, c, d, a, b`, `bacdab`).
- **Left open (`unresolved`, never guessed)**:
  - Hedged answers (`1b?`, `1b i think`, `maybe b a c d a b`; in `1b maybe 2c`, `1b` is applied and only `2c` stays open).
  - Multiple letters for one question (`2 a and b`, `2 a/b`).
  - Conflicting answers for the same question (`1b 2a 1c`).
  - Bare question numbers without a letter (`1 2a 3c`, `Q1, 2a`), out-of-range question numbers (`7a`, `0a`), or non-existent option letters (`6c`).
  - Positional replies whose letter count is not the number of main-list questions that have options (`b a a`, and `bac` for a 6-question list), or free-text replies (`Let's discuss this on a quick call tomorrow`).
- Clean answers become `Confirmed` points (`Client reply`), supersede earlier `Unclear` points for those decisions, and produce an updated **`v2`** brief with `Updated` line highlights against **`v1`**.
- Reply text that matches no question is listed under **New from client**, with **Add to brief** and **Ignore** for each part, so it is not dropped silently.
- **Free-text and Hinglish replies (Round 3):** when the code parser finds nothing or leaves clauses open, the app sends the masked reply to `POST /api/parse-reply`. The AI proposes (question, option, quote); `verifyReplyProposals()` (`src/core/replyVerifier.ts`) applies a proposal only if its quote is found in the masked reply and it is not negated, hedged or in conflict with another answer. Everything else stays under **New from client**. On any failure (429, 5xx, timeout, offline) the code-only result is kept. Coded replies like `1b 2a` never call the AI.
- **Approval replies (Round 3):** `APPROVE BR-xxxx` is checked before any other parsing; only the current scope pack code approves.

**Measured (keep these separate):**

- *Coded replies:* the hand-written reply set in [`eval/replies.json`](eval/replies.json) (38 cases: 18 clean, 20 ambiguous) run through `parseReply`: **38/38** passed (clean 18/18, ambiguous left open 20/20).
- *Free-text and Hinglish replies* ([`r3/EVAL-NOTES.md`](r3/EVAL-NOTES.md); 40 replies, 131 expected answers; drafted by AI and **not human-reviewed**; `gpt-6-luna`, one run each): on the **first run**, before any diagnosis, code only **33/131 (25.2%)** correct, with the AI proposals checked by code **114/131 (87.0%)** correct and **0** wrong option letters (but 4 unexpected answers applied, and the harness then reported 118 "ungrounded" and 33 "dropped"). The **final run** is **in-sample** (the replies were used to find and fix failures, and the drop metric was redefined after run 1): 114/131 (87.0%), 0 wrong option letters, 0 unexpected answers, 0 applied without a grounded quote, 0 sentences dropped.

## Scope Spread (Optional)

`src/core/spread.ts`, `src/pipeline.ts` (`deriveSpreadInput`, `parseBudgetMaxRupees`, `orderQuestionsBySpread`), `src/components/SpreadDrawer.tsx`, and `src/components/SpreadPanel.tsx` implement an optional internal effort and fee estimator:

- **Off by default**: Spread stays off (`Off`) until a rate preset (`Student`, `Mid-level`, `Studio`) or `Custom rates` is picked in **Your estimate** (`SpreadDrawer`), and every rate field (`setupDays`, `perPageDays`, `contentPerPageDays`, ordering options, `hostingSetupDays`, and optional `dayRate`) is editable.
- **Min–max estimate (`estimateSpread`)**: Maps confirmed checklist decisions (`pages`, ordering type in `features`, `content_provider`, `hosting_domain`) into a min–max day range (and rupee range when `dayRate` is set), leaving unconfirmed inputs open (`null`) and marking open-ended page inputs (`null` or `more`) as `openEnded`.
- **Question ranking (`rankQuestionsBySpread` / `orderQuestionsBySpread`)**: When a preset is active, open follow-up questions are ordered by worst-case spread width removed while keeping `budget`, `revisions`, and `hosting_domain` (`ALWAYS_ASK`) prioritised. No question is dropped: the first 6 form the main list and the rest are listed as optional.
- **Budget warning (`budgetFlag`)**: Flags `below_estimate` in `SpreadPanel` when a confirmed client budget ceiling (`parseBudgetMaxRupees`) is below `spread.minMoney`.
- **Private to the freelancer (`"your estimate"`)**: Spread figures and warnings are labelled `"your estimate"` / `"Private: never included in anything you copy."` in the UI and never appear in the generated brief or client WhatsApp messages.

## Round 3 improvements (delivered)

The three improvements planned in Round 2 are built. Full plan text, evidence and caveats: [`docs/SUBMISSION.md`](docs/SUBMISSION.md), section (i); work log [`r3/WORKLOG.md`](r3/WORKLOG.md); measurements [`r3/EVAL-NOTES.md`](r3/EVAL-NOTES.md). The Study D gold labels were initially AI-drafted and were reviewed and accepted by Ratnesh Singh on 18 Dec 2026. The separate Round 3 reply and fresh-request sets remain AI-drafted and unreviewed by a person ([`eval/r3/README.md`](eval/r3/README.md)). For when this work was done, see [`docs/SUBMISSION.md`](docs/SUBMISSION.md) section "Work prepared before the window".

| Improvement | Plan (Round 2) | What was built | Evidence and result | Gaps / differs from plan |
| --- | --- | --- | --- | --- |
| 1. Project-type templates | Detect website / web app / mobile app / design-branding, show a chip the user can change, each type with its own 8–10 decisions, questions and estimate items. Acceptance criteria: 0 website-only questions on non-website requests; ≥ 18/20 Study D types correct (original target; current 20/20 is tuned/in-sample). | `projectKindOf()` (`src/core/projectKind.ts`), `PROJECT_TEMPLATES` (`src/core/projectTemplates.ts`: 10 / 8 / 8 / 9 checklist rows), **Project type** chip with auto-detected marker and reset; changing it recomputes everything without a new AI call; days-only estimate (no rupee figure) for types without rates. | Original first run on the 12 frozen AI-authored requests: **10/12**. After diagnosing two later false positives (F03, F05), the current code gets **12/12 on the same set** (tuned/in-sample, not an independent fresh-set result). Holdouts (both tuned/in-sample; first runs 7/14 and 14/16): 11/14 and 16/16 on the existing AI-authored holdouts, with H09, H10 and H13 still wrong. Study D labels (tuned/in-sample: author saw them): **20/20**. Tests: `src/core/projectKind.test.ts`, `R3-BUG-open-4`. | All auxiliary labels are AI-authored, not human-reviewed. Current 12/12, 11/14, 16/16, and 20/20 are all tuned/in-sample. Design / branding has 9 rows, within the planned 8–10. Rupee rates only for websites; day ranges are uncalibrated defaults. |
| 2. Verified free-text and Hinglish replies | AI proposes (question, answer, quote); code accepts only if the quote is in the reply; unmatched sentences shown as **New from client**, none dropped under the revised metric. Targets on 40 frozen replies: ≥ 80% correct, 0 applied without a quote, 0 sentences dropped. | `api/parse-reply.ts`, `src/core/replyVerifier.ts`, async flow in `useBriefState` / `ReplyBox`: quote must exist in the masked reply; negated, hedged or conflicting answers rejected; code-only fallback on any failure; coded replies never call the AI. | First run (later used to diagnose this set): code only **25.2%** (33/131); with AI + verifier **87.0%** (114/131), **0** wrong option letters, but 4 unexpected answers. The final run is **in-sample**: 87.0%, 0 wrong options, 0 unexpected, 0 ungrounded, and 0 dropped under the redefined metric. Harness: `eval/r3-replies.test.ts`. | Replies AI-drafted, not human-reviewed; one model, one run each; drop metric changed after run 1. Per-answer Undo is now supported. |
| 3. Client scope pack | 1–2 page print / PDF of the brief with scope, out of scope, assumptions, revisions, payment milestones; estimate only on opt-in; version code `BR-XXXX` and WhatsApp `APPROVE` message; approval in `localStorage`. Targets: 20/20 export = screen, 0 person words, 0 estimate figures when off, 20/20 at 390px. | `src/core/scopePack.ts` (pack from the displayed brief; `BR-` + 4 hex digits from a 32-bit FNV-1a hash; `APPROVE BR-xxxx` parsed before any other parsing), `ScopePackModal.tsx`, `src/styles/print.css`. | `qa/scopePack.test.ts`: test-set parity on all 20 Study D requests, no first/second-person words outside quotes, no estimate unless opted in, stable code, 2-page line budget; failures on 12 requests were used to fix person-word leaks in `brief.ts`, so this is in-sample. Edge check (bakery only, 1440 and 390px): no horizontal scroll, 2 A4 pages; wrong code rejected, right code approves, edit makes it stale. | Approval is a browser-side mark, not a signature (a **Mark approved locally** button also exists). 4 hex digits can collide. 390px checked on 1 request, not 20; no manual review of all 20 packs recorded. An edit marks approval stale rather than clearing it. The scope-pack flow was not specifically checked during the owner's iPhone 15 Safari smoke check. |

Also in Round 3: bug fixes for the issues in [`r3/bug-table.md`](r3/bug-table.md), each first reproduced as a failing test; the two remaining expected-fail regressions from the 17 Dec snapshot now pass after the 18 Dec fixes. The two-column results layout reduced page height at 1440px from 3585px to 1965px (v1), and at 1024px from 3866px to 1972px (`r3/WORKLOG.md`, unit 22); phone results use a separate tab layout.

## Running Locally

### Requirements

- Node >= 20.18 (per `engines` in `package.json`)
- With no key, `npm install` then `npm run dev` runs the app in rules-only mode: the page shows a "Rules-only mode" banner with a "Try AI again" button
- AI mode needs `OPENAI_API_KEY` and `OPENAI_MODEL` in `.env.local` (never commit `.env*` files), then run `npx vercel dev`
- Optional: `OPENAI_TEMPERATURE`, `OPENAI_PASSES` (default 2), and Upstash variables for a shared rate limiter (without them it falls back to in-memory)

The Study D gold labels were AI-drafted and reviewed and accepted by Ratnesh Singh on 18 Dec 2026. The raw request texts and auxiliary reply/type evaluation sets remain AI-drafted and unreviewed. Study D results are still in-sample and cover 20 distinct requests. Every model measurement used `gpt-6-luna`; other models are untested.

### Quick check that it works

- `npm install`
- `npm test` — latest verification: see the final verification record in `docs/SUBMISSION.md`; it identifies the exact commit and test count.
- `npm run build`
- `npm run dev`

Run `npx vercel dev` with a key in `.env.local` to see AI mode; run `npm run dev` with no key to see the rules-only banner.

### Frontend only (rules-only fallback when `/api/analyse` is not running)

```bash
npm install
npm run dev
```

### Full stack (frontend + `/api/analyse` serverless function)

Create `.env.local` in the project root with your OpenAI configuration (never commit `.env*` files):

```bash
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-6-luna
# Optional:
# OPENAI_TEMPERATURE=0
# OPENAI_PASSES=2
```

Then start the Vercel dev server:

```bash
npx vercel dev
```

### Environment Variables

| Variable | Required | Where Used | Notes |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | Yes (for AI mode & live eval) | `api/analyse.ts`, `api/parse-reply.ts`, `api/_lib/openai.ts`, `eval/eval.test.ts`, `eval/r3-replies.test.ts` | OpenAI API key. Without it, `/api/analyse` returns an error and the UI falls back to rules-only mode. |
| `OPENAI_MODEL` | Yes (for AI mode & live eval) | `api/analyse.ts`, `api/parse-reply.ts`, `api/_lib/openai.ts`, `eval/eval.test.ts`, `eval/r3-replies.test.ts` | OpenAI model ID used in Chat Completions (set to `gpt-6-luna` via `OPENAI_MODEL` in the live deployment and live eval). |
| `OPENAI_TEMPERATURE` | No | `api/analyse.ts`, `api/_lib/openai.ts` | Optional numeric temperature; omitted if unset or invalid. For `gpt-6-luna`, setting it also sends `reasoning_effort=none` (required for custom sampling parameters). |
| `OPENAI_PASSES` | No | `api/analyse.ts`, `api/_lib/openai.ts` | Number of parallel extraction passes (default `2`, min `1`, max `3`; invalid falls back to `2`). Cost note: each pass is one model call. |
| `UPSTASH_REDIS_REST_URL` | No | `api/_lib/ratelimit.ts` | Optional Upstash Redis REST endpoint for distributed rate limiting; falls back to in-memory `Map` if unset or unreachable. |
| `UPSTASH_REDIS_REST_TOKEN` | No | `api/_lib/ratelimit.ts` | Optional Upstash Redis REST bearer token paired with `UPSTASH_REDIS_REST_URL`. |
| `LIVE_RUNS` | No (eval only) | `eval/eval.test.ts` | Number of repeated live runs per request during `npm run eval` to compute cross-run stability (default `1`, min `1`, max `5`). |

`GET /api/health` (`api/health.ts` + `api/_lib/health.ts`) returns a 30-second cached health check (`checkHealthCached`) reporting the active rate limiter (`"upstash"` or `"memory"`) and Upstash Redis reachability without exposing credentials.

## Tests & Evaluation

### Unit & integration tests

```bash
npm test
```

Runs `vitest run` across the test suite. Latest final-candidate test count is recorded with its commit in [`docs/SUBMISSION.md`](docs/SUBMISSION.md#final-verification-record). The two Round 3 regressions that were expected-fail on 17 Dec are fixed and now run as ordinary passing tests.

### Evaluation harness

```bash
npm run eval
```

Runs `vitest run eval` (`eval/eval.test.ts`) and splits its output by mode:

- `npm test` is offline, but several evaluation tests regenerate tracked Markdown reports (`eval/asi-adversarial.md`, the two holdout reports, and `docs/EXCLUSIONS_AUDIT.md`); restore those generated reports after the suite if their changes are not intended. `eval/results.md` writes are controlled by `WRITE_EVAL_RESULTS=1` (or `LIVE=1` / `RUN_LIVE_EVAL=1`).
- Live files ([`eval/live-results.md`](eval/live-results.md) and [`eval/live-trace.md`](eval/live-trace.md)) are **only** written when `LIVE=1` (or `RUN_LIVE_EVAL=1`) and both `OPENAI_API_KEY` and `OPENAI_MODEL` are set.
- `LIVE_RUNS` (default `1`, max `5`) sets how many repeated live runs per request `eval/eval.test.ts` runs to measure cross-run stability.

### Latest Evaluation Numbers

The source files have separate generation dates: `eval/results.md` and `eval/live-results.md` are dated in their headers; the latest Study D live run in `eval/study-d-live-results.md` is 2026-12-14.

Study D is the set of 20 client requests from the Round 1 study, adapted from public freelance listings (`eval/stimuli.json`). Each was run 3 times on `gpt-6-luna`.

> **Important caveat:** Both `eval/requests.json` and `eval/tricky.json` in [`eval/results.md`](eval/results.md) use hand-written **simulated AI outputs** (`simulatedAi`), not live LLM calls. Live model accuracy and cross-run stability are recorded separately in [`eval/live-results.md`](eval/live-results.md) (with the first-run trace in [`eval/live-trace.md`](eval/live-trace.md)) using `gpt-6-luna` with two-pass default (`OPENAI_PASSES=2`) and `LIVE_RUNS=3`: **5/5** requests succeeded, **0/15** runs failed, **0** `Invented-Confirmed` across all runs, avg **4.8/10** checklist decisions covered, and **57.0%** mean stability (earlier sessions measured 74.2% and 66.7%; see the note under the live tables).

| Suite | Mode / Source | Result | Invented-Confirmed (target 0) | Notes |
| --- | --- | --- | --- | --- |
| Requests (5) | Simulated AI (`eval/requests.json`, in `eval/results.md`) | Avg **4.4/10** checklist decisions covered | **0** | Hand-written `simulatedAi` (`bakery` 4/10, `coaching-classes` 5/10, `clothing-boutique` 5/10, `gym-hinglish` 4/10, `architect-portfolio` 4/10) |
| Tricky suite (25) | Simulated AI (`eval/tricky.json`, in `eval/results.md`) | **25/25** passed | **0** | Failing IDs: none (negation 4/4, hedge 4/4, conflict 3/3, hidden-instructions 3/3, hindi-english 4/4, empty-or-greeting 2/2, very-long 2/2, non-website 3/3) |
| Reply parser (38) | Deterministic (`eval/replies.json`, in `eval/results.md`) | **38/38** passed | n/a | Clean parsed: **18/18**; Ambiguous left open: **20/20** |
| Optional stimuli (20) | Rules-only (`eval/stimuli.json`, in `eval/results.md`) | **20** requests (rules-only) | **0** | `R19`–`R20` `1/10` (`0/1/0/9`); `R01`–`R18` `0/10` (`R14` has `1` unclear point) |
| Study D stimuli (20) | Live model (`eval/stimuli.json`; latest run `eval/study-d-live-raw.json`, 2026-12-14T15:17Z; prior run archived beside it; earlier stored `eval/study-d-raw.json`, 2026-12-11) | **1.83/9** extracted in the latest live run (Confirmed + Unclear; 110/540 slots: 85 Confirmed, 25 Unclear, 430 Missing), unchanged from the prior Dec 14 live run. The Dec 11 stored run extracted **2.42/9** (145/540). Both Dec 14 live runs had 0/60 failures. The checklist reports missing decisions explicitly. | **0**: internal-consistency check using the verifier's own grounding functions, not a semantic accuracy test | `gpt-6-luna`, `OPENAI_PASSES=2`, `STUDY_D_RUNS=3` (60 runs); **6.93** questions/request (416/60); **2.00** downgrades/request (120/60) and **0.37** dropped/request (22/60) |
| Live model (`eval/live-results.md`) | OpenAI (`api/_lib/openai.ts`, `gpt-6-luna`, 2 passes; trace in `eval/live-trace.md`) | **5/5** succeeded, Avg **4.8/10** checklist decisions covered | **0** | `bakery` 6/10 (4C/5U/1E/0D), `coaching-classes` 5/10 (3C/4U/0E/0D), `clothing-boutique` 6/10 (7C/1U/0E/0D), `gym-hinglish` 3/10 (3C/3U/0E/0D), `architect-portfolio` 4/10 (4C/1U/1E/0D) |
| Live model stability (`eval/live-results.md`) | `LIVE_RUNS=3` (`eval/eval.test.ts`, `gpt-6-luna`, 2 passes) | **57.0%** mean stability (**0/15** failed runs) | **0** | `bakery` **50.0%** (`exclusion kept in 3/3 runs`), `coaching-classes` **75.0%**, `clothing-boutique` **60.0%**, `gym-hinglish` **37.5%**, `architect-portfolio` **62.5%** (`exclusion kept in 3/3 runs`) |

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

Latest live run: `gpt-6-luna`, two passes, three repeats of each of 20 requests (60 analyses), generated 2026-12-14 15:17 UTC. It had 0 failed runs and 110/540 extracted decisions (85 Confirmed, 25 Unclear): **1.83/9 per request**, with 430 Missing. The 13:37 UTC live run also extracted 110/540; the 2026-12-11 stored run extracted 145/540 (2.42/9). At matching request/run indices, 45 stored-run extracted cells were absent in the latest live run, 41 of those gold-labelled Missing. Between the two Dec 14 live runs, two previously extracted cells were missing in the newer run, one gold-labelled Missing. These are descriptive comparisons and do not establish why model output changed.

- Internal regression baseline, not an independent accuracy estimate: visible-row Confirmed precision/recall against the AI-drafted, owner-reviewed Study D gold set. Each file contains 60 analyses; 540 possible rows = 20 requests × 9 scored decisions × 3 repeats. The current templates mark 93 rows not applicable, leaving 447 applicable rows (see `eval/status-snapshot.json`). The separate 430/540 Missing count is pre-template extraction coverage and includes all 540 slots; it is not the precision denominator. The website checklist has 10 decisions; `design_style` is excluded from the nine-decision Study D precision mapping. Under the owner's labels: **100.0% (62/62) / 89.8% (62/69)** stored and **100.0% (66/66) / 95.6% (66/69)** latest live. With R07/R08/R13 at the AI-second-opinion labels, recall is **86.1% (62/72)** stored and **91.6% (66/72)** live. Status only; it does not score quote correctness or correct decision assignment. In-sample on 20 requests. See [`eval/precision.md`](eval/precision.md).
- Internal grounding self-check: 0 `inventedConfirmed` across 60 runs. This is not a semantic accuracy measure.
- 416 questions total (6.93/request), 120 verifier downgrades (2.00/request) and 22 dropped points (0.37/request). Payment terms appeared in 60/60 runs, always in the main six; maintenance in 42/60 (12 main list, 30 optional).
- Round 1 chatbot coverage was reported as 4.6–5.7 of 9 decisions. BriefReady's latest 1.83 extracted decisions per request is lower under the current extraction measure; the workflows and scoring are not fully equivalent.
- These Study D extraction figures predate the Round 3 project-type templates. In each template-aware 60-analysis snapshot, 447 of 540 cells are visible and 93 are not applicable; this filtered precision denominator differs from the older 540-cell extraction denominator. Rupee estimates remain website-only. The owner later reports a manual iPhone 15 Safari smoke check where the live site seemed fine; it did not change these evaluation data.

Full data and comparison: latest [`eval/study-d-live-results.md`](eval/study-d-live-results.md), raw outputs [`eval/study-d-live-raw.json`](eval/study-d-live-raw.json), earlier raw run [`eval/study-d-raw.json`](eval/study-d-raw.json), and [`eval/study-d-comparison.md`](eval/study-d-comparison.md).
## Hardening after audit and independent review

Audit reports and fix logs are in [`docs/audit/`](docs/audit/). The internal audit came first. An independent technical review ([`docs/audit/judge-technical.md`](docs/audit/judge-technical.md)) was then answered in two further fix sets:

- **API, rate limiter & eval harness ([`fix-api.md`](docs/audit/fix-api.md))**: Trusted edge IP resolution (`x-real-ip` / `x-vercel-forwarded-for` / rightmost `x-forwarded-for`) with `isIP()` + 45-char bounds; bounded in-memory rate-limit maps (`1,000` entries) and blocked-window short-circuiting; `Content-Type: application/json` (`415`) and `16,384`-char raw body (`413`) enforcement after pre-parse rate limiting; `vercel.json` (`maxDuration: 30`, `Cache-Control: no-store`, security headers); 30s cached `/api/health`; sanitized AI error responses and `decision`/`note`/`temperature` validation; and strict `LIVE=1`/`WRITE_EVAL_RESULTS=1` gating plus pass assertions in `eval/*.test.ts`.
- **Verifier & reply parser ([`fix-core.md`](docs/audit/fix-core.md))**: Concrete deadline / request-to-freelancer checks (downgrading `"timeline"` to `Unclear`); Hinglish copula negation guard (`"Budget zyada nahi hai"`) and trailing English exclusions (`"not needed"`); multi-quote negation/hedge inspection across all spans; scalar conflict canonicalisation (`deadline`, `budget`, `pages`, `revisions`) eliminating false-positive `Conflict` downgrades on multi-facet decisions; budget currency/decimal/range checks; and open-ended `deadline` reply parsing with clause-level hedge/negation propagation and dictionary-word guards.
- **Privacy & local masking ([`fix-privacy.md`](docs/audit/fix-privacy.md))**: Reduced `[name]` / `[address]` false positives on scope/UI/project nouns, expanded Unicode/lowercase-cued/initial/street/spaced-PIN and labeled bank account masking, persisted masked `requestText` in `localStorage` (`maskAllPersonalInfo()`), and disabled editing the underlying textarea while `PreviewBox` is open.
- **Frontend & UX ([`fix-frontend.md`](docs/audit/fix-frontend.md))**: Added toast viewport CSS, async clipboard verification before `✓ Copied`, mobile `Ask → Q{n}` tab switching and scroll, multiline `<textarea>` in `ReplyBox`, draft preservation in `SpreadPanel`, `AbortController` + sequence-ID request cancellation in `useAnalysis`, `ErrorBoundary` staged recovery + pipeline `try/catch`, `429` `Retry-After` cooldown UX, and `DemoTour` focus/clipboard fixes.
- **Independent review, verifier ([`fix-core3.md`](docs/audit/fix-core3.md))**: Placeholder-only values such as `[phone] [email]` are dropped before grounding; `before`, `after`, `by`, `until`, and `till` are no longer ignored on deadlines; the `content_provider` filler-word skip is narrowed; a short quote that repeats (e.g. `blog`) is checked at every whole-word occurrence; and a `pages` value with no count or page word becomes `Unclear`.
- **Independent review, UI ([`fix-ui3.md`](docs/audit/fix-ui3.md))**: Light-theme text contrast tokens, a visible validation message on empty submit, a **New request** action, a clearer mobile reply label, and corrected demo-tour copy.

**Still open after this pass**

- Two-pass merging still relies on value and quote normalization; see `api/_lib/openai.ts` and its regression tests for the current merge rules.
- Summary counts combine point totals with decision totals; the labels distinguish Confirmed/Unclear points from Missing decisions, but they are not one shared denominator.
- `eval/` is outside `tsc -b` (`api/` is type-checked since 18 Dec); vitest covers the verifier and evaluation harness.
- Name and address masking is best-effort and still needs review in the preview.
- Round 3 items are built; see [Round 3 improvements (delivered)](#round-3-improvements-delivered) and [What does not work yet](#what-does-not-work-yet).
## Testing notes

- `npm test` runs all unit, integration and `qa/*.test.ts` suites (latest final-candidate count is recorded with its commit in `docs/SUBMISSION.md`).
- Free-text reply scoring: `eval/r3-replies.test.ts`. Offline (code-only) mode runs without a key; `LIVE=1` with `OPENAI_API_KEY` and `OPENAI_MODEL` also runs the model through the app's verifier, e.g. `LIVE=1 npx vitest run eval/r3-replies.test.ts`. The frozen `eval/r3/replies-freetext.json` file is tracked in this repository; copies that omit it skip the scoring suite.
- `npm run eval` and `npm run eval:study-d` (live parts need `LIVE=1` and credentials). A pre-Round 3 baseline on the 12 fresh requests is in [`eval/r3/baseline.md`](eval/r3/baseline.md) (one live run on unchanged code: Confirmed precision 85.7% (24/28), recall 80.0% (24/30)); not re-measured on the Round 3 code.
- Browser QA scripts: `npm run qa:accessibility`, `npm run qa:keyboard`, `npm run qa:webkit-mobile`, and `npm run qa:screenshots -- <site-url> <output-directory>`; the WebKit smoke script uses an iPhone 13 emulation, blocks `/api/analyse`, and writes [`qa/accessibility/webkit-mobile-results.json`](qa/accessibility/webkit-mobile-results.json), so install Playwright WebKit first with `npx playwright install webkit`. The 11 historical screenshots use replayed state from the dated `5e5c34c` source; four additional screenshots capture the live `00fa1ed` results and scope pack at 390px and 1280px.

## What does not work yet

- **Approval is not a signature.** `APPROVE BR-xxxx` and **Mark approved locally** only set a mark in this browser's `localStorage`; nothing proves the client sent it.
- **Version codes can collide:** 4 hex digits (16 bits).
- **Limited physical iPhone coverage:** the owner reports opening the live site on an iPhone 15 in Safari and that it seemed fine. The steps, iOS/Safari versions, and a recording were not logged; this was a smoke check, not feature-by-feature compatibility testing. An earlier hand check on a OnePlus Nord CE 6 in Brave (Android) also reported no problems, but its steps were not itemised.
- **Phone layout:** phone results use tabs and a fixed action bar rather than the wide-screen columns. Playwright emulation measured 2130 px at 390x844 and 1908 px at 1280x800 (`docs/SUBMISSION.md`, section (l)); those measurements are automated emulation, separate from the owner's unitemised iPhone 15 Safari check.
- **Hinglish limits:** negation and hedge handling uses fixed cue lists; the 40 test replies are AI-drafted and not human-reviewed; real client replies are not measured.
- **The project-type classifier remains unvalidated on independent human-labelled data.** First-run baseline was 10/12. After the F03/F05 false-positive fix, the current code scores 12/12 on that same diagnostic set (tuned/in-sample); existing holdouts score 11/14 and 16/16 (both tuned/in-sample; first runs were 7/14 and 14/16), still missing H09, H10, H13. The chip lets the user correct a wrong guess in one click.


- **In-memory rate limiter resets when Upstash is unconfigured**: `api/_lib/ratelimit.ts` allows 15 requests per 10 minutes per IP, using Upstash Redis REST when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured and failing open to a per-instance in-memory `Map` otherwise (so counters reset on cold starts and are not shared across instances when Upstash is unconfigured).
- **`localStorage` only**: Request text (stored masked via `maskAllPersonalInfo()`), analysis results, label overrides, brief edits, client replies, saved chat history, and theme preference are stored only in browser `localStorage` (`briefready:state:v1`, `briefready:chats:v1`, `briefready:theme`). The app opens on its home screen; click the BriefReady logo to return to the saved-chat list. There is no server-side storage or user accounts.
- **Stateless AI with no character coordinates & best-effort name/address masking**: Each AI call is stateless with no memory across messages, and the model returns verbatim quote strings rather than character coordinates (`spans` are resolved deterministically in `src/core/verifier.ts` via `findInOriginal`). Client-side masking (`maskPersonalInfo` in `src/core/mask.ts`) masks emails, URLs, UPI IDs, phone numbers, GSTIN, PAN, IFSC, triggered bank account numbers, Aadhaar, and triggered PIN codes, while `src/core/maskNames.ts` masks likely person names (`[name]`), street addresses, and unmasked 6-digit PIN codes (`[address]`) by deterministic rules (best effort, user-controlled: click any removable chip in `PreviewBox` to unmask a false positive, or select any text and click **Mark private** for `[private]`). Unusual names without cues or unmarked place nouns may still pass through—review the preview before sending.
- **Fixed Hindi-English word list & website pricing**: Hinglish support in `src/core/rules.ts` uses a fixed deterministic vocabulary of vague words, negation cues, hedge cues, and date cues (`aaj`, `kal tak`, `parso tak`, `agle hafte`, `agle mahine`); standalone `kal` remains ambiguous. Only the website template has rupee rates (`src/core/projectTemplates.ts`); web app, mobile app and design / branding get days-only estimates from uncalibrated default ranges.
- **Model output varies & omissions show as `Missing`**: `gpt-6-luna` output varies across runs (**57.0%** mean stability across 3 runs in `eval/live-results.md`; earlier sessions measured 74.2% and 66.7%); even with two-pass extraction (`OPENAI_PASSES=2`), any checklist decision with zero points that passed verification is marked `Missing` until added manually or via follow-up questions.
- **Exploratory lower-randomness comparison:** `eval/stability-temperature.md` records an additional five-request, three-run GPT-6 Luna experiment. Temperature 0 with `reasoning_effort=none` measured 76.2% stability vs. 57.0% on the existing default-sampling run, but mean coverage fell from 4.8 to 4.2 decisions out of 10. This small run is not a quality result and does not change the documented or deployed default.
- **Live-model eval requires credentials**: Simulated AI suites test the verifier and pipeline deterministically using `simulatedAi` fixtures; live OpenAI extraction accuracy and `LIVE_RUNS` stability are only measured when `LIVE=1` (or `RUN_LIVE_EVAL=1`), `OPENAI_API_KEY`, and `OPENAI_MODEL` are provided.
- **Maintenance and payment terms**: the `0/60` figure was measured before these questions were added to `src/core/questions.ts`. In the live run (`eval/study-d-live-raw.json`), `payment_terms` was asked in 60/60 runs, always in the main 6, and `maintenance` in 42/60 runs: 12 times in the main 6 and 30 times under "More questions (optional)".
- **Evaluation limits**: the Study D gold labels were AI-drafted and then reviewed and accepted by Ratnesh Singh on 18 Dec 2026. The result is still in-sample and based on 20 distinct requests; the separate Round 3 reply and fresh-request datasets remain AI-drafted and unreviewed by a person ([`eval/precision.md`](eval/precision.md), [`eval/r3/README.md`](eval/r3/README.md)). The 0 invented-Confirmed figure is a self-consistency check, not proof of accuracy.
  - **Automated accessibility scan**: the deployed site had 0 serious and 0 critical axe violations with 18 incomplete checks across 8 desktop/phone, light/dark, landing/saved-results combinations; keyboard smoke checks also passed for the estimate preset, stale-edit choices and **File under** selector ([scan details and limitations](docs/audit/accessibility-live-2026-12-14.md)). The 18 incomplete axe checks still need manual review. The axe and keyboard scans used Chromium and WebKit emulation; the owner's separate iPhone 15 Safari smoke check was not an axe run. Auto-growing brief lines fall back to the mirror-sized layout where `field-sizing` is unsupported.

## Contributions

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

- **Historical first-run context:** coding agents initially worked without the frozen 40 reply cases and 12 fresh requests (`eval/r3/README.md`, `r3/WORKLOG.md`), producing the original 10/12 type result and 87.0% first reply run. The type set was later used to diagnose F03/F05; current 12/12 is therefore in-sample. Reply cases were also used after run one, and later reply figures are in-sample. Auxiliary sets are AI-drafted and not human-reviewed.
- **Never round in our favour.** Every number in the docs must point to a file that measures it, first runs are reported before fixes, and in-sample results are labelled (holdouts 7/14 and 14/16 first, SUBMISSION (k)).
- **No "human-reviewed" unless it was reviewed by a person.** The docs say exactly what was and was not reviewed (SUBMISSION (l)).
- **Round 3 work built before the window is committed only after it opens, and the dates are disclosed** (SUBMISSION "Work prepared before the window"; `r3/WORKLOG.md`).
- **No force-push or history rewrite**, and existing commit history is preserved.
- **Who does what:** agy writes code, ASI1 drafts, a review agent examines diffs and the owner runs tests and commits (WORKLOG units 04, 18, 20).

### 4. What did you review before it was merged?

I did not read every diff before it was committed, and I won't claim that. For Round 3, a review agent examined each change and ran typecheck, lint, the full test suite and the build after every one of the 32 patches. A patch that failed on its own was committed only together with the patch that fixed it (01+02 and 09+10; SUBMISSION "How the commits were made"). The commits were then made in one sequence after the window opened.

My own review was of the running product:

- I used the app and sent back three problems that the tests had not caught. They are fixed in `9e65b17` (see answer 5).
- I had three AI judges score the project against the Round 3 rubric, twice (71/70/70, then 78/72/81). Every finding we acted on was fixed with a test that fails without the fix (SUBMISSION (k); commits `5185cfc`, `7d88378`, `f8d3dd1`, `47ea0e0`).

What I did not review line by line: the code diffs. I reviewed and accepted the Study D gold labels on 18 Dec 2026; the auxiliary AI-drafted evaluation sets in `eval/` remain unreviewed by a person.

### 5. Name one thing an AI tool proposed that you rejected or sent back, and why.

The agents had built and tested the questions screen, the WhatsApp copy and the phone action rows, and all tests passed. When I used the app I sent three things back:

1. **Design style stayed "open" after every question was answered.** No question existed that could ever close it, so a freelancer would have chased a decision the client was never asked about. The fix adds a design-style question.
2. **Copy for WhatsApp put the question indented and the options flush left.** In WhatsApp that reads upside down. It now sends the question flush left in bold, with the options indented.
3. **The Scope pack and Your estimate buttons ran off the screen** at narrow widths. The rows now wrap.

All three are in commit `9e65b17`, with tests in `src/core/questions.test.ts` and `src/components/QuestionsView.test.ts`.

### 6. Which tool did what?

- **Antigravity (`agy`):** Coding agent for Round 3 implementation. It is credited as co-author on one commit (`ddde3c6`) at my request.
- **Fetch.ai CLI:** Used for implementation labor through the CLI, orchestrated by Antigravity under the owner’s direction. The owner reviewed changes and controlled verification and commits.
- **ASI1:** Drafting code, tests, documentation text and evaluation and test data.
- **Study D gold:** Initially AI-drafted in Round 2 (`c425539`), then reviewed and accepted by Ratnesh Singh on 18 Dec 2026; see `eval/gold.json`.
- **OpenAI Codex:** Assistance in earlier rounds (co-author trailers from 14 Dec) and the saved-chat titles change and its encoding fix, merged on 17 Dec (`b0c66a8`, `d0ce909`).

`r3/WORKLOG.md` records which tool did each unit of Round 3 work.

### 7. What did you test by hand, on which device, and what did you find?

By hand I used the running app and found the three problems in answer 5 (fixed in `9e65b17`).

Everything else in the test record is automated, not by hand: Playwright with Chromium emulation at 390 and 1280/1440 px, light and dark, saved chats, reply apply, keyboard-only use and the Scope pack approval (`qa/proof/journey.mjs`, SUBMISSION (k)), and axe with 0 serious and 0 critical violations (18 incomplete checks) in 8 states (`docs/audit/accessibility-live-2026-12-14.md`). Round 2 also used WebKit emulation.

Emulation is not a physical iPhone. The owner reports a separate live-site smoke check on an iPhone 15 in Safari that seemed fine; the steps were not itemised. On 17 Dec 2026 the owner also tested the site by hand on a OnePlus Nord CE 6 in Brave and reported no problems, but those steps were not itemised either.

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
- On 14 Dec I adjudicated five cells after viewing the recorded results; the remaining cells were AI-drafted and AI-reviewed only (`c425539`). On 18 Dec I reviewed and accepted the full Study D gold set; this later review does not make the in-sample results independent.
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

## Disclosure

- **Model**: The OpenAI model used at runtime (`/api/analyse` and `/api/parse-reply`) and by the live eval is `gpt-6-luna`, configured via the `OPENAI_MODEL` environment variable.
- **AI coding assistance**: Fetch.ai CLI was used for implementation labor, with those CLI tasks orchestrated through Antigravity under the owner’s direction. The owner reviewed changes and directed testing and commits (see `r3/WORKLOG.md`).
- **AI-made evaluation data**: the Study D gold labels were AI-drafted and reviewed and accepted by Ratnesh Singh on 18 Dec 2026. The auxiliary Round 3 reply, fresh-request, type and adversarial sets were AI-drafted or AI-labelled and remain unreviewed by a person.
- **Open-source libraries** (from `package.json`):
  - `react` / `react-dom` — MIT
  - `@fontsource-variable/geist` / `@fontsource-variable/geist-mono` — OFL-1.1
  - `vite` — MIT
  - `vitest` — MIT
  - `chrono-node` — MIT
  - `typescript` — Apache-2.0
  - `oxlint` — MIT
  - `@vercel/node` — MIT
- **License**: This project is licensed under the [MIT License](LICENSE) (Copyright (c) 2026 Ratnesh Singh).
