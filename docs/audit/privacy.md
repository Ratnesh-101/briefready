# BriefReady Privacy & Masking Audit

**Scope:** Read-only audit of `src/core/mask.ts`, `src/core/maskNames.ts`, `src/components/layout/PreviewBox.tsx`, `src/components/layout/RequestInput.tsx`, `src/hooks/useAnalysis.ts`, `src/state/persistence.ts`, `src/hooks/useBriefState.ts`, `src/App.tsx`, `api/analyse.ts`, `api/_lib/*`, and privacy claims in `README.md`, `docs/SUBMISSION.md`, `src/components/layout/SiteFooter.tsx`, and `src/components/layout/HowItWorks.tsx`.

**Baseline checks run (unmodified repository):**
- `npm test` -> `35` test files passed, `454` tests passed.
- `npx tsc -b` -> exited `0`.

---

## Executive Summary & Verified Guarantees

- **Original unmasked text never bypasses the preview on normal user flow:** Every user submission flows through `handlePreparePreview()` (`src/hooks/useAnalysis.ts:562-579`) -> `maskPersonalInfo()` -> `createPreviewMaskState()` -> `PreviewBox`, and `handleSendAndAnalyse()` (`src/hooks/useAnalysis.ts:604-654`) sends `previewText` (never `brief.requestText`). The only direct call (`runBakeryDemoAnalysis(BAKERY_REQUEST)` at `src/App.tsx:253`) uses the hardcoded `BAKERY_REQUEST` example, which contains no PII.
- **No server-side storage or request logging:** `api/analyse.ts`, `api/_lib/openai.ts`, `api/_lib/prompt.ts`, `api/_lib/ratelimit.ts`, `api/_lib/health.ts`, and `src/components/layout/ErrorBoundary.tsx` contain zero `console.*` calls, never echo `OPENAI_API_KEY` or request text on errors, and persist nothing on the server (when configured, Upstash Redis stores only `rl:<ip>:<windowIndex>` rate-limit counters for 10 minutes).
- **Where real gaps exist:** Any PII missed by `mask.ts` / `maskNames.ts` stays in `previewText` and is sent to OpenAI; false-positive name/address rules destroy common product/question words and budgets before AI extraction; `localStorage` stores raw unmasked `requestText` on every keystroke despite a `"Nothing stored"` trust item on the landing page; and `PreviewBox` chip state has an out-of-order `[private]` removal bug and stale-preview desync.

---

## Findings (Ranked by Impact on a Judge)

### 1. [HIGH] False-positive `[name]` and `[address]` masking destroys core scope words, question words, company names, and budgets

**Locations:** `src/core/maskNames.ts:31-394`, `531-572`, `574-618`, `708-723`, `725-766`

**Evidence / Concrete Reproductions** (all verified against `detectNames` and `detectAddresses`):

1. **Product/scope & question words masked as `[name]` after greetings/sign-offs/contact:**
   - `NAME_STOPLIST` (`src/core/maskNames.ts:31-394`) omits question words (`how`, `what`, `where`, `when`, `which`, `why`, `who`), common scope/UI nouns (`menu`, `blog`, `gallery`, `booking`, `payment`, `payments`, `hosting`, `domain`, `revisions`, `maintenance`, `section`, `button`, `modal`, `banner`, `home`, `about`, `services`, `catalog`, `cart`, `checkout`), and common openers (`just`, `quick`, `hope`, `calling`, `writing`, `reaching`).
   - `NAME_CUE_REGEXES[4]` (`554`) and `NAME_CUE_REGEXES[5]` (`559`) also allow `\n` in `\s+`, and `NAME_CUE_REGEXES[5]`/`[6]` (`560`, `565`) are case-insensitive (`gi`) with no sentence-start anchor.
   - `"Hi, Menu and booking needed for our bakery website."` -> `"Hi, [name] and booking needed for our bakery website."` (destroys `menu`).
   - `"Hi, Payment gateway needed."` -> `"Hi, [name] gateway needed."`
   - `"Hi, How much for a 5 page website?"` -> `"Hi, [name] much for a 5 page website?"`
   - `"Add a Contact Section and Contact Button"` -> `"Add a Contact [name] and Contact [name]"` (`NAME_CUE_REGEXES[7]` at `569`).
   - `"Need a site.\nThanks\nPayment terms: 50% advance"` -> `"Need a site.\nThanks\n[name] terms: 50% advance"` (`\s+` crosses `\n`).
   - `"We want the best, Apple-style clean design"` -> `"We want the best, [name]-style clean design"` (`NAME_CUE_REGEXES[6]` `/gi` matches lowercase `best, Apple`).
   - Note: `"Hi, I need..."` is safe (`"I"` fails `CAP_WORD_PATTERN` and is in `NAME_STOPLIST`), but `"Hi, Just need..."`, `"Hi, Calling from..."`, `"Hi, Quick question..."` all become `"Hi, [name] ..."`.

2. **Company/project names mangled or masked as `[name]`:**
   - `"This is Sunrise Bakery. We need a website."` -> `"This is [name] Bakery. We need a website."` (`NAME_CUE_REGEXES[1]` at `539` stops at stoplisted `"Bakery"` and replaces `"Sunrise"`).
   - `"This is Urban Threads, an online store."` -> `"This is [name], an online store."`
   - `"Client: Real Estate portal with 10 pages."` -> `"Client: [name] portal with 10 pages."` (`NAME_CUE_REGEXES[6]` at `564`).

3. **Project/UI phrases and budgets destroyed as `[address]`:**
   - `NAMED_STREET_REGEX` (`588-591`) + `trimStreetLeadingStopwords` (`725-766`) stops trimming at the first non-`STREET_PREFIX_STOPLIST` word (`website`, `need`, `build`, `indian`, `housing`, `sunrise`):
     - `"Website for Indian Street food"` -> `"[address] food"`
     - `"Website for Housing Society"` -> `"[address]"`
     - `"Need a website for Sunrise Apartments"` -> `"Need a website for [address]"`
   - `BLOCK_REGEX` (`597`) matches UI/layout terms:
     - `"Add Content Block 1 and Hero Block A"` -> `"Add Content [address] and Hero [address]"`
     - `"Need A Block for testimonials"` -> `"Need [address] for testimonials"`
   - `isPinGuarded` (`708-723`) + `PIN_LEADING_DISQUALIFIER_REGEX` (`608`) / `PIN_RANGE_DISQUALIFIER_REGEX` (`611`) / `PIN_TRAILING_DISQUALIFIER_REGEX` (`614`) miss `~`, `can be`, `or`, `+`, and `people`:
     - `"Budget is ~150000"` -> `"Budget is ~[address]"`
     - `"Budget can be 150000"` -> `"Budget can be [address]"`
     - `"Budget is 100000 or 150000"` -> `"Budget is 100000 or [address]"`
     - `"150000+ monthly hits"` -> `"[address]+ monthly hits"`

**Impact on a judge:** On cold real-world prompts, BriefReady replaces budgets, business names, and scope features with `[name]` / `[address]` before calling `/api/analyse`, causing the AI/verifier to drop them or mark them `Missing`.

**Minimal suggested fix:**
- Add the missing question, scope, UI, and opener words above to `NAME_STOPLIST`.
- Restrict `NAME_CUE_REGEXES[4]`/`[5]` whitespace separators to `[ \t]*` instead of `\s+` so sign-offs don't match across newlines, and require sentence/line start (or capitalized `Best`/`From`/`Name`/`Client`/`Thanks`/`Regards`) on `NAME_CUE_REGEXES[5]`/`[6]`.
- In `BLOCK_REGEX`, drop bare `[A-Z] Block` unless preceded by a unit/locality or followed by a locality/PIN, and ignore `Content|Hero|FAQ|Text|Feature Block`.
- In `trimStreetLeadingStopwords`, reject matches when a leading non-address project noun (`website`, `app`, `portal`, `site`, `food`, `menu`) was consumed, and in `isPinGuarded` include `~`, `can be`, `will be`, `or`, and trailing `+`.

---

### 2. [HIGH] PII leaks in `mask.ts` and `maskNames.ts` (Unicode emails/names, odd phone/Aadhaar/account formats, lowercase addresses)

**Locations:** `src/core/mask.ts:28-29`, `35-36`, `50-53`, `56-69`, `87-92`, `173-257`; `src/core/maskNames.ts:520-560`, `574-591`, `868-890`

**Evidence / Concrete Reproductions:**

1. **Unicode / internationalized emails leak or corrupt (`src/core/mask.ts:28-29`, `35-36`):**
   - `EMAIL_REGEX` and `UPI_REGEX` are ASCII-only (`[a-zA-Z0-9...]`, `\b`):
     - `"Contact josé@müller.de"` -> `"Contact josé@müller.de"` (100% leaked).
     - `"Email राम@भारत.in"` -> `"Email राम@भारत.in"` (100% leaked).
     - `"Mail josé.sharma@bakery.com"` -> `"Mail josé.[email]"` (leaks `"josé."`).
     - `"Mail ram@bäckerei.de"` -> `"Mail [upi]äckerei.de"` (`UPI_REGEX` matches `ram@b` at the ASCII/non-ASCII `\b` boundary, leaking `"äckerei.de"`).

2. **Odd phone formats & WhatsApp/iOS whitespace/dashes leak (`src/core/mask.ts:68-69`, `238-257`):**
   - `PHONE_REGEX` lacks `00` international dialing, non-3-3-4 parenthesized area codes, `.` separators, and Unicode spaces/dashes (`\u00A0` NBSP, `\u2013` en-dash, `\u2014` em-dash):
     - `"Call 0091 98765 43210"` / `"Call 00919876543210"` -> unmasked.
     - `"Landline (022) 2345 6789"` / `"(0120) 4567890"` -> unmasked (`\(\d{3}\)` branch expects `3-3-4` digits).
     - `"Call 555.234.5678"` / `"+91.98765.43210"` -> unmasked.
     - `"Call 98765\u00A043210"` / `"Call 98765\u201343210"` -> unmasked.

3. **Aadhaar with en-dash/NBSP or preceded by a digit leaks (`src/core/mask.ts:56-57`):**
   - `AADHAAR_GROUPED_REGEX` only allows `[ \t-]` and rejects `(?<!\d[ \t-])`:
     - `"Aadhaar 2345\u20136789\u20130123"` / `"Aadhaar 2345\u00A06789\u00A00123"` -> unmasked.
     - `"Option 1 2345 6789 0123"` -> unmasked (preceded by `1 `, failing `(?<!\d[ \t-])`, and spaces fail `AADHAAR_PLAIN_REGEX`).

4. **Bank account numbers with spaces or punctuation before them leak (`src/core/mask.ts:50-53`, `87-92`, `173-193`):**
   - `ACCOUNT_NUMBER_REGEX` matches only contiguous `\d{9,18}`, and `getTriggerWindow` truncates at `,`/`;` within 25 chars:
     - `"Account 123456 789012"` (12 digits, 6-6) or `"Account 12345 678901"` (11 digits) -> unmasked.
     - `"Account holder: Priya, 12345678901"` -> unmasked (comma clears the trigger window).

5. **Bare domain URLs & underscore-prefixed UPI IDs leak (`src/core/mask.ts:32`, `35-36`):**
   - `"Visit mybakery.in"` -> unmasked (`URL_REGEX` requires `http(s)://` or `www.`).
   - `"Pay _ravi@oksbi"` -> unmasked (`UPI_REGEX` starts with `[a-zA-Z0-9]`).

6. **Unicode names, lowercase WhatsApp names, `"Myself X"`, and common/lowercase addresses leak (`src/core/maskNames.ts:520-591`, `868-890`):**
   - `CAP_WORD_PATTERN` lacks Unicode letters and trailing boundary (`(?![\p{L}])`), so `"Hi, I'm José García"` becomes `"Hi, I'm [name]é García"` (partial mask + leak), and `"My name is देव"` leaks completely.
   - `"hi, i'm priya"`, `"regards, rahul"`, `"Myself Rahul Sharma"`, `"Hi, I'm R Sharma"` -> all leak completely.
   - `"42 mg road, indiranagar, bengaluru"` (lowercase `road`), `"42 Park Avenue, New York"`, `"5th Floor, Prestige Tower, Koramangala"`, `"3rd Cross, 2nd Main, HSR Layout"`, and `"42 MG Road, Bengaluru 560 001"` (spaced 3-3 PIN) -> all leak street/city/PIN.

**Impact on a judge:** Directly violates `"Contacts, names, and addresses are masked before sending"` (`RequestInput.tsx:174`) on realistic WhatsApp and international inputs, sending raw PII to OpenAI.

**Minimal suggested fix:**
- Normalise `\u00A0` -> `" "` and `\u2013`/`\u2014` -> `"-"` (or include them in separator classes) for matching in `maskPersonalInfo`.
- Use Unicode property escapes (`/u`, `\p{L}`) with proper word boundaries in `EMAIL_REGEX`, `UPI_REGEX`, and `CAP_WORD_PATTERN`/`CAP_NAME_WORD_REGEX`.
- Extend `PHONE_REGEX` for `00` country prefix, 2–4 digit parenthesized STD/area codes, and `.` separators; allow spaced/dashed 9–18 digit runs after `ACCOUNT_TRIGGER_REGEX`; add `Myself` and lowercase name support after strong cues (`I'm`/`I am`/`Regards,`/`Thanks,`), plus `/i` and `Avenue|Ave|Cross|Main|Plaza|Tower|Floor|Layout|Enclave|Vihar` to `STREET_KEYWORD_PATTERN` (with stoplist guards).

---

### 3. [HIGH] `localStorage` persists raw unmasked `requestText`, contradicting `"Nothing stored"` on the landing page, and compact header shows raw PII

**Locations:** `src/state/persistence.ts:13-22`, `217-223`; `src/hooks/useBriefState.ts:99-130`; `src/components/layout/HowItWorks.tsx:39`; `src/App.tsx:441-449`; `src/components/layout/RequestInput.tsx:83-107`

**Evidence:**
- `useBriefState.ts:99-130` calls `savePersistedState(payload)` on every change to `requestText`, writing the raw, **unmasked** `requestText` (including Aadhaar, PAN, bank accounts, phones, emails, names, addresses) to `window.localStorage["briefready:state:v1"]`. It persists indefinitely across reloads even after masking and analysis. (Clearing the textarea manually with Backspace instead of clicking `X` also leaves `analysedText` and `aiInput` in `localStorage`.)
- `src/components/layout/HowItWorks.tsx:39` displays `"Nothing stored"` in the landing-page trust row (without `"on a server"`, unlike `SiteFooter.tsx:32` and `README.md:257`).
- When results are visible, `App.tsx:442` passes `value={brief.requestText}` (unmasked) to `RequestInput` in `compact` mode (`RequestInput.tsx:92`), displaying the first 96 chars of unmasked PII in the top `Request` bar right above the masked `OriginalPane`.

**Impact on a judge:** A judge reading `"Nothing stored"` and opening DevTools -> Application -> Local Storage (or taking a workspace screenshot) immediately sees raw unmasked PII stored in plaintext and rendered in the compact header.

**Minimal suggested fix:**
- Change `HowItWorks.tsx:39` from `"Nothing stored"` to `"Nothing stored on a server (browser draft only)"` (matching `SiteFooter.tsx:32`).
- Display `analysedText` (masked) in the compact `Request` bar when results are visible, and either avoid persisting raw unmasked `requestText` once `analysedText` exists (or store a masked copy / add a clear-draft indicator).

---

### 4. [MEDIUM] Out-of-order `[private]` chip removal corrupts preview text, and manual textarea edits desync chips

**Locations:** `src/hooks/useAnalysis.ts:88-108`, `114-184`, `189-256`, `546-551`; `src/components/layout/PreviewBox.tsx:163-171`, `210-226`

**Evidence / Concrete Reproduction:**
1. Open `PreviewBox` on `"Visit Sunrise Bakery."`
2. Type a leading space in the `Masked text` textarea (`setPreviewText` at `useAnalysis.ts:546-551`), making `state.previewText !== state.lastApplied.masked`.
3. Select `"Bakery"` and click **Mark private** (`private-1`, `isDirect: true` via `useAnalysis.ts:241-255`).
4. Select `"Sunrise"` (earlier in the string) and click **Mark private** (`private-2`, `isDirect: true`). `state.manualRanges` is `[private-1 ("Bakery"), private-2 ("Sunrise")]`, and `previewText` is `" Visit [private] [private]."`.
5. Click chip `Private: Bakery` (`private-1`).
6. `removePreviewChipFromState` (`useAnalysis.ts:166-175`) computes `occIdx = state.manualRanges.findIndex((m) => m.id === chipId)` = `0` (creation order, not text order) and calls `replaceNthPlaceholder(nextPreviewText, "[private]", 0, "Bakery")`.
7. **Wrong output:** `" Visit Bakery [private]."` (`"Sunrise"` is replaced with `"Bakery"` while `"Bakery"` remains `[private]`).
8. Similarly, if the user manually deletes the first `[name]` in the textarea when two `[name]` tokens exist and clicks the second `Name:` chip (`occIdx = 1`), `replaceNthPlaceholder` finds only 1 `[name]`, leaves the second `[name]` masked in the text, and deletes its chip (`useAnalysis.ts:149-164`).

**Impact on a judge:** Testing the flagship interactive unmasking + **Mark private** workflow after a quick manual edit restores the wrong word or strands `[name]` placeholders without chips.

**Minimal suggested fix:**
- Store direct manual ranges ordered by text offset (or insert unique internal markers mapped to `[private]` before display, or re-derive chip presence/order from current `previewText` on `setPreviewText` so deleted placeholders drop their chips and occurrence indices match text order).

---

### 5. [MEDIUM] Top `RequestInput` stays editable while `PreviewBox` is open, and `"Try AI again"` (`retryText`) can send the wrong draft

**Locations:** `src/App.tsx:97-98`, `441-472`, `493`; `src/components/layout/RequestInput.tsx:138-149`

**Evidence:**
- In `src/App.tsx:441-472`, when `analysis.showPreview` is `true`, `RequestInput`'s `<textarea>` receives `disabled={analysis.isLoading}` (`false`), so the user can edit the top textarea while `PreviewBox` is open below it. `PreviewBox` keeps rendering and sends the stale `previewText` from before the edit, while `localStorage` and the compact `Request` bar reflect the unmasked edited `requestText`.
- In `src/App.tsx:97-98`, `retryText` prefers `analysis.previewText` over `analysedText` (`analysedText && analysis.previewText.trim().length > 0 ? analysis.previewText : (analysedText ?? "")`). If a user has a rules-only result for Request A (`analysedText`), opens **Edit request**, clicks **Analyse message** on Request B (setting `analysis.previewText` to Request B), and then clicks **Try AI again** on Request A's still-visible rules-only banner (`App.tsx:493`), it analyses Request B's `previewText` instead of Request A's `analysedText`.

**Minimal suggested fix:**
- Close/reset `showPreview` whenever `requestText` changes (`onChange` in `App.tsx:443`), and change `onTryAgain` (`App.tsx:493`) to send `analysedText` directly.

---

### 6. [LOW] Non-removable `maskedItems` false positives (`[pan]`, `[phone]`) hide original text, and `DemoTour` "Done" overwrites prior `localStorage` draft

**Locations:** `src/core/mask.ts:43`, `68-69`; `src/components/layout/PreviewBox.tsx:163-171`; `src/App.tsx:229-236`

**Evidence:**
- `PAN_REGEX` (`mask.ts:43`) is case-insensitive, masking ordinary lowercase words like `"batch2026a"` or `"model2025b"` as `[pan]`, and `PHONE_REGEX` (`mask.ts:69`) masks 10-digit separated dimensions/codes like `"1200-800-600"` or `"2026-01-15-10"` as `[phone]`. Unlike `Name:`/`Address:`/`Private:` chips, `PreviewBox.tsx:163-171` renders `maskedItems` as non-clickable badges displaying only `item.placeholder` (`title={item.kind}`), so users cannot click to unmask false positives or even see what was masked without discarding preview edits via `Edit`.
- In `src/App.tsx:229-236`, clicking **Skip** on `DemoTour` restores the user's pre-tour `localStorage` snapshot (`handleDemoSkip`, `371-388`), whereas clicking **Done** on the last step clears `preTourSnapshotRef.current = null` and resumes persistence, overwriting the user's prior draft with `BAKERY_REQUEST`.

**Minimal suggested fix:**
- Require uppercase for `PAN_REGEX` unless preceded by a `pan` keyword, and expose `maskedItems` as removable chips (or show `item.original` in `title` for manual restore) if false-positive un-masking is needed; restore `preTourSnapshotRef` on tour completion (or clearly confirm replacing an existing draft).

---

## Privacy Claims vs. Real Behaviour Check

| Claim & Location | Real Behaviour | Verdict |
| --- | --- | --- |
| `HowItWorks.tsx:39`: `"Nothing stored"` | `localStorage["briefready:state:v1"]` stores raw unmasked `requestText`, `analysedText`, `aiInput`, edits, replies, and spread rates on every keystroke (`useBriefState.ts:99-130`). | **Inaccurate / Misleading** (omits `"on a server"` and stores unmasked PII locally). |
| `SiteFooter.tsx:32`: `"Nothing is stored on a server."` | `api/analyse.ts` and `api/_lib/*` have no DB and no `console.*` logging; Upstash stores only `rl:<ip>:<windowIndex>` if enabled. | **Accurate** (subject to OpenAI API transit of `previewText`). |
| `RequestInput.tsx:174`: `"Contacts, names, and addresses are masked before sending"` / `DemoTour.tsx:135` | `maskPersonalInfo()` + `maskNames()` always run before `/api/analyse`, **but** Unicode emails/names, `00`/area-code/dot/NBSP phones, NBSP/en-dash Aadhaar, spaced accounts, and lowercase/non-keyword addresses still leak into `previewText`. | **Partially true** — best-effort caveats appear in `SiteFooter.tsx:33-35` and `README.md:258`, not in `RequestInput.tsx:174` or `DemoTour.tsx:135`. |
| `README.md:22, 258` & `docs/SUBMISSION.md:22, 197`: Masking order, `PreviewBox` chips, `[private]`, best-effort caveats | Matches implemented architecture, except `README.md:22` claims `"street addresses, and 6-digit Indian PIN codes ([address])"` while non-keyword/lowercase streets and `560 001` PINs leak and UI/budget words (`Block 1`, `~150000`) false-positive. | **Mostly accurate** (gaps documented above). |
| `SpreadPanel.tsx:227` / `SpreadDrawer.tsx:193`: `"Private: never sent to the client."` / `"never included in anything you copy."` | Verified in `brief.ts`, `questions.ts`, `SummaryStrip.tsx`: spread figures and `below_estimate` warnings never enter copied briefs or WhatsApp questions. | **Accurate**. |

---

## Top 5 Priorities to Fix

1. **Fix false-positive `[name]` and `[address]` destruction in `src/core/maskNames.ts`** (stop masking `"Menu"`, `"Payment"`, `"How"`, `"Contact Section"`, `"Indian Street"`, `"Content Block 1"`, `"~150000"`, and company names like `"Sunrise Bakery"`).
2. **Plug PII leaks in `src/core/mask.ts` & `src/core/maskNames.ts`** (Unicode emails/names, `00` / `(022) 2345 6789` / `.` / NBSP / en-dash phones & Aadhaar, spaced bank accounts, lowercase street keywords).
3. **Align `localStorage` & UI with privacy claims** (change `"Nothing stored"` in `HowItWorks.tsx:39` to `"Nothing stored on a server"`, stop rendering raw unmasked `requestText` in the workspace compact bar, and avoid leaving raw PII in `localStorage` after analysis).
4. **Fix out-of-order `[private]` chip restoration and textarea-edit chip desync in `src/hooks/useAnalysis.ts`** (`removePreviewChipFromState` / `replaceNthPlaceholder`).
5. **Lock or reset `PreviewBox` when editing `RequestInput` and fix `"Try AI again"` (`retryText`) in `src/App.tsx`** so stale or wrong-message text can never be sent.
