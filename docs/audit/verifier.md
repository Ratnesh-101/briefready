# BriefReady Core Audit: Verifier, Rules, Checklist, Questions, Reply Parser & Spread

**Scope:** Read-only audit of `src/core/` (`verifier.ts`, `rules.ts`, `exclusions.ts`, `normalise.ts`, `checklist.ts`, `questions.ts`, `replyparser.ts`, `spread.ts`, `brief.ts`) and its wiring in `src/pipeline.ts`.  
**Baseline:** `npm test` executed during audit — **35 test files passed, 454 tests passed**.  
**Ranking:** Ordered by impact on a hackathon judge opening the live site cold (technical depth/reliability, usability, and progress against plan).

---

## Findings (Ranked by Judge Impact)

### 1. [HIGH] Questions/requests to the freelancer (e.g. `"share your timeline"`) become `Confirmed` deadlines
- **Where:** `src/core/verifier.ts:240-257`, `src/core/verifier.ts:469-480`, `src/core/rules.ts:235-262`
- **Evidence / Reproduction:**
  - `valueInSpans()` (`src/core/verifier.ts:240-257`) runs `chrono.parse(value, CHRONO_REF_DATE)` for `decision === "deadline"`. When `value` has no parseable date (e.g., `"timeline"`, `"milestone timeline"`, `"schedule"`), `valueDates.length === 0`, so it falls through to plain content-word matching (`verifier.ts:259-292`).
  - `verify()` (`verifier.ts:469-480`) checks specificity for `budget` (`!hasDigit`) and `design_style` (`findVagueTerms`), but performs **no** specificity check for `deadline`, and `splitClauses()` (`src/core/rules.ts:236`) strips `?` as a delimiter so `clauseText` loses interrogative punctuation.
  - **Concrete case** (recorded in `eval/study-d-comparison.md:70` from `eval/stimuli.json:6-7`, `R01`):
    - Input: `"Please share your approach, stack, timeline and 2-3 sites you've built."`
    - AI point: `{ decision: "deadline", value: "timeline", suggested_label: "confirmed", quotes: ["Please share your approach, stack, timeline and 2-3 sites you've built."] }`
    - Output: `verify()` marks `deadline: "timeline"` as **`Confirmed`** (`label: "confirmed"`).
- **Minimal fix:**
  - In `verify()` (`src/core/verifier.ts:469-480`), require `deadline` values to contain either a `chrono.parse` date, a `findDates()` cue (`aaj`/`parso`/`agle hafte`/`agle mahine`), or a digit-backed duration (`/\b\d+\s*(?:day|days|week|weeks|month|months|din|hafta|hafte|mahina|mahine)\b/i`); otherwise downgrade to `unclear` (`reason: "no concrete date given"`).
  - Detect request-to-freelancer phrasing (`/\b(?:share|send|suggest|recommend|what(?:'s| is))\s+(?:your|a)\b/i`) in the clause and downgrade to `unclear`.

---

### 2. [HIGH] Hinglish copula negation on the landing-page `Gym (Hinglish)` example (`"Budget zyada nahi hai."`) & `"aur ... nahi chahiye"` clauses are wrongly marked `Excluded`
- **Where:** `src/core/rules.ts:291-298`, `src/core/rules.ts:307-350`, `src/core/verifier.ts:456`, `src/core/brief.ts:104`, `src/examples.ts:29`
- **Evidence / Reproduction:**
  - `HINDI_NON_EXCLUSION_NAHI_PHRASES` (`src/core/rules.ts:291-298`) only exempts `pata nahi`, `nahi pata`, `abhi nahi` (and `nahin` variants). Unlike `extractHindiExclusion()` (`src/core/exclusions.ts:642-650`), `hasHindiNegation()` (`src/core/rules.ts:307-350`) does **not** exempt copula/state predicates (`hai`, `hain`, `ho`, `hoga`, `tha`, etc.) or undecided phrases (`decide nahi`, `fixed nahi`).
  - On BriefReady's own 4th example chip (`src/examples.ts:29`: `"Bhai mujhe ek simple website chahiye jaldi, mera gym ka, timings aur fees dikhane ke liye. Kal tak ho jaye toh best. Budget zyada nahi hai."`), as recorded in `eval/live-trace.md:121`:
    - AI point: `{ decision: "budget", value: "Budget", suggested_label: "unclear", quotes: ["Budget zyada nahi hai."] }`
    - `hasHindiNegation("Budget zyada nahi hai", { start: 0, end: 6 })` returns `true` (`"nahi"` does not overlap `"Budget"`), so `verify()` sets `subLabel = "excluded"` and `buildBrief()` (`src/core/brief.ts:104`) puts **`Not included: Budget`** under **Out of scope**.
  - Additionally, `splitClauses()` (`src/core/rules.ts:236`) does not split on `aur`, `par`, or `lekin`, and `hasHindiNegation()` matches anywhere in the clause:
    - Input: `"Ek bakery website aur online payment nahi chahiye"` with AI point `{ decision: "deliverable", value: "bakery website", suggested_label: "confirmed", quotes: ["Ek bakery website aur online payment nahi chahiye"] }` -> `verify()` marks **`bakery website`** as **`Excluded`** (`Out of scope`).
- **Minimal fix:**
  - Port the copula/state guard (`HINDI_COPULA_OR_KNOW_REGEX` plus `decide`/`final`/`confirm`/`fixed` checks) from `src/core/exclusions.ts:642-650` into `hasHindiNegation()` (`src/core/rules.ts:307-350`).
  - Split clauses on `par`/`lekin`/`magar` in `splitClauses()` (or scope `hasHindiNegation` to the sub-segment after the last `aur`/`ke liye` preceding the cue).

---

### 3. [HIGH] Rule-detected trailing exclusions (`"blog not needed"`) flip to `Confirmed` included features in `verify()`, while `"Not sure about budget"` is marked `Excluded`
- **Where:** `src/core/exclusions.ts:612-625`, `src/core/verifier.ts:454-460`, `src/core/rules.ts:141-147`, `src/core/rules.ts:268-288`, `src/core/brief.ts:104`
- **Evidence / Reproduction:**
  - **Missed exclusion -> `Confirmed` included:** `extractEnglishExclusion()` (`src/core/exclusions.ts:612-625`) detects trailing `"not needed"` / `"not required"` and passes `{ decision: "features", value: "blog", suggested_label: "confirmed", quotes: ["blog not needed"], source: "rules" }` to `verify()` (`src/pipeline.ts:425`). Inside `verify()`:
    - `stripLeadingNegation("blog")` returns `strippedNegation: false` (`verifier.ts:427`).
    - `hasNegationBefore("blog not needed", 0)` (`rules.ts:276`) checks `cueSpan.end <= valueIndexInClause`. Because `"not needed"` starts at index `5 > 0`, it returns **`false`**!
    - Output: `runPipeline("Build a 3 page site, blog not needed.", { ok: false, error: "..." })` (or AI mode when AI skips `"blog"`) marks `"blog"` as **`Confirmed`** (included in **Confirmed requirements** instead of **Out of scope**).
  - **False exclusion on uncertainty:** `hasNegationBefore` runs before `hasHedge` (`verifier.ts:455` before `460`), and `NEGATION_EXCEPTIONS` (`rules.ts:141-147`) omits `"not sure"`, `"don't know"`, `"not decided"`, and `NO_PHRASE_EXCEPTIONS` (`exclusions.ts:140-147`).
    - Input: `"Need a website. Not sure about budget."` with AI point `{ decision: "budget", value: "budget", suggested_label: "unclear", quotes: ["Not sure about budget."] }` -> `hasNegationBefore` matches `"not"` before `"budget"`, skips `hasHedge`, sets `subLabel: "excluded"`, and puts **`Not included: budget`** into **Out of scope**.
    - Similarly, `stripLeadingNegation("not sure")` (`verifier.ts:186-202`) strips `"not"` from `"not sure"` and marks `value: "sure"` as `excluded` (`Not included: sure`).
- **Minimal fix:**
  - In `verifier.ts:455` (or `rules.ts`), check for trailing `not needed` / `not required` after `target` (matching `exclusions.ts:613-625`).
  - Exempt epistemic/non-exclusion phrases (`"not sure"`, `"don't know"`, `"do not know"`, `"not decided"`, `"no problem"`, `"no worries"`, `"no rush"`, `"no hurry"`, `"no limit"`, `"no budget limit"`) from `hasNegationBefore` and `stripLeadingNegation` (`NEGATION_EXCEPTIONS`).

---

### 4. [HIGH] False-positive `Conflict` (`two statements disagree`) when complementary facets or differently formatted values sit under one decision
- **Where:** `src/core/verifier.ts:80-89`, `src/core/verifier.ts:354-385`, `api/_lib/openai.ts:98-140`
- **Evidence / Reproduction:**
  - `markConflicts()` (`src/core/verifier.ts:354-385`) downgrades every non-excluded `confirmed` point for the 8 `SINGLE_VALUE_DECISIONS` (`deadline`, `budget`, `pages`, `revisions`, `content_provider`, `hosting_domain`, `payment_terms`, `design_style`) whenever `normalise(p.value).text.trim()` produces more than one distinct string.
  - Because `callOpenAIMultiPass()` (`api/_lib/openai.ts:98-140`) merges disjoint quotes across passes and clients often state multi-part facets or mixed formats, `eval/study-d-results.md:84-101` shows 27 false-positive `Conflict` downgrades across 60 live runs:
    - `R02 #1`: `hosting_domain="domain"` vs `"moving it to my domain"` -> both downgraded (`two statements disagree`).
    - `R03 #1`: `design_style="mobile-first"` vs `"brand colours"` -> both downgraded.
    - `R04 #1`: `content_provider="300+ words"`, `"scope"`, `"benefits"`, `"what makes us different"`, `"a call to action"` -> 5 complementary content items all downgraded as conflicting.
    - `R11 #2`: `content_provider="traditional Indian attire"` vs `"sarees"` -> both downgraded.
    - `R15 #1`: `design_style="colour and mono"` vs `"blue"` -> both downgraded.
  - Even within a single pass, identical values formatted differently (`"₹30,000"` vs `"30000"`, `"5 pages"` vs `"5"`, `"15 Jan"` vs `"15 January"`) have unequal `normalise(p.value).text.trim()` strings and falsely trigger `Conflict`.
- **Minimal fix:**
  - Remove multi-facet decisions (`content_provider`, `design_style`, `hosting_domain`, `payment_terms`) from `SINGLE_VALUE_DECISIONS` (or require explicit opposition rather than distinct strings).
  - For scalar decisions (`deadline`, `budget`, `pages`, `revisions`), canonicalise before comparing: compare parsed day/month/year via `chrono.parse` for `deadline`, strip currency/commas/unit nouns (`pages`, `rounds`) for numeric values, and ignore subsumed values (when one value's content words/numbers are a subset of another's).

---

### 5. [HIGH] `maintenance` and `payment_terms` are never asked as follow-up questions (`0/60`), and `deadline` is dropped when 6 other items are open
- **Where:** `src/core/questions.ts:8-58`, `src/core/questions.ts:74-114`, `src/core/checklist.ts:8-19`
- **Evidence / Reproduction:**
  - `CHECKLIST_DECISIONS` (`src/core/checklist.ts:8-19`) tracks 10 decisions including `maintenance` (`"Maintenance after launch"`) and `payment_terms` (`"Payment terms"`).
  - `OPTIONS` (`src/core/questions.ts:8-44`) and `QUESTION_PRIORITY` (`src/core/questions.ts:50-58`) only define 7 decisions (`pages`, `features`, `content_provider`, `budget`, `revisions`, `hosting_domain`, `deadline`). `buildQuestions()` (`src/core/questions.ts:98-101`) hits `if (!entry) continue;`.
  - Measured across all 60 Study D runs (`eval/study-d-comparison.md:34,62-63`): `maintenance` and `payment_terms` were asked **0/60** times—even on requests that only emitted 3–4 questions (`R04`, `R05`, `R14`, `R19` in `eval/study-d-results.md`)—and show as `Missing` without `Ask → Q{n}` links in `PointsPane`.
  - Because `deadline` sits at position 7 in `QUESTION_PRIORITY` while `max = 6` (`src/core/questions.ts:76`), `deadline` is also omitted whenever the top 6 items are open.
- **Minimal fix:**
  - Add concise multiple-choice options for `maintenance` and `payment_terms` to `OPTIONS` and `QUESTION_PRIORITY` in `src/core/questions.ts`, and verify priority ordering for `deadline` within the 6-question cap.

---

### 6. [MED] Website-only checklist & question wording on non-website requests and non-ecommerce sites
- **Where:** `src/core/checklist.ts:8-19`, `src/core/questions.ts:11-43`, `src/core/spread.ts:22-53`, `src/pipeline.ts:648-732`
- **Evidence / Reproduction:**
  - `CHECKLIST_DECISIONS` (`src/core/checklist.ts:8-19`) and `OPTIONS` (`src/core/questions.ts:11-43`) assume a website priced in INR (`"Pages / size"`, `"How many pages?"`, `"How should people order or pay?"`, `"Hosting and domain?"`, `"under ₹10k"`..`"above ₹40k"`).
  - On non-website stimuli (`R12`–`R14` mobile apps, `R15`–`R16`/`R20` logo & UI design in `eval/stimuli.json`), BriefReady marks `"Pages / size"` and `"Hosting and domain"` as `Missing` and asks logo/Android clients `"How many pages?"` and `"How should people order or pay?"`.
  - Even on a website that never mentions ordering (`coaching-classes` in `eval/live-trace.md:46,65`: `"see batch timings and download PDF notes. Maybe an online test series later"`), because `"online test series"` makes `features` status `unclear`, `buildQuestions()` generates `"How should people order or pay?"` (`WhatsApp button / Order request form / Online payment / Other`).
- **Minimal fix:**
  - Classify project type (`website` / `mobile_app` / `design`) from verified `deliverable`/`platform` points (or expose a template selector) to adapt `CHECKLIST_DECISIONS` and `OPTIONS`, and only emit `"How should people order or pay?"` when ordering/payments are actually mentioned (`features` unclear without ordering should ask a scope-clarification question instead).

---

### 7. [MED] `valueInSpans()` & `normalise()` gaps on dates (year/extra words), currency/decimals/ranges, `VALUE_FILLER_WORDS`, and Hinglish `"do"`
- **Where:** `src/core/verifier.ts:93-104`, `src/core/verifier.ts:124-127`, `src/core/verifier.ts:208-293`, `src/core/verifier.ts:470`, `src/core/normalise.ts:9-96`, `src/core/normalise.ts:233-259`
- **Evidence / Reproduction:**
  - **Deadline year & extra ungrounded words ignored (`verifier.ts:240-257`):** When `chrono.parse(value)` succeeds, `valueInSpans` returns immediately after comparing only `day` and `month`.
    - Input `"Launch on 15 Jan 2027."` + AI `{ decision: "deadline", value: "15 Jan 2026 strict penalty", suggested_label: "confirmed", quotes: ["Launch on 15 Jan 2027."] }` -> **`Confirmed`** with wrong year and ungrounded words.
  - **Currency symbols stripped & non-monetary numbers pass `budget` (`verifier.ts:124-127, 212, 470`):**
    - `extractContentWords` uses `/[a-z0-9]+/g`, stripping `₹`, `$`, `€`, `£`. Input `"Budget is $500"` + AI `budget: "₹500"` -> **`Confirmed`** with wrong currency; `"We have 500 products"` + AI `budget: "₹500"` -> **`Confirmed`**; `"I have 2 bakeries"` + AI `budget: "2 bakeries"` -> **`Confirmed`** (`hasDigit` is true).
    - `extractNumbers("2.5")` yields `["2", "5"]`, which matches `"5 days and 2 pages"` (`Confirmed`).
    - Ranges like `"Budget ₹20000-50000 fixed"` (`R14`) allow AI to confirm `"50000"` or `"20000"` alone, dropping the bound.
  - **`VALUE_FILLER_WORDS` applies across all decisions (`verifier.ts:93-104, 280-281`):**
    - Because `"client"` and `"provides"` are ignored whenever another content word matches, `{ decision: "content_provider", value: "client provides photos", quotes: ["Need photos on menu"] }` is **`Confirmed`** even though neither `"client"` nor `"provides"` exists in the request.
  - **Hinglish `"do"` verb collision & number-format mismatches (`normalise.ts:50-96, 233-259`):**
    - `UNIT_GATED_NUMBER_WORDS` converts `"do"` -> `"2"` before English `UNIT_WORDS` (`page`, `round`, `feature`, `item`, `day`, `week`): `normalise("We can do page 1 first").text` becomes `"we can 2 page 1 first"`, allowing `valueInSpans("2", "We can do page 1 first", "pages")` to **`Confirm`** `"2"`. Meanwhile `"do-teen pages"` (`"2-3 pages"`) is not converted because `"teen"` is not in `UNIT_WORDS`.
    - `NUMBER_WORDS` omits `"sixty"`..`"ninety"`, `"thousand"`, `"hazaar"->1000`, `"lakh"->100000`, and compound numbers (`"twenty five"` -> `"20 5"`). And `findInOriginal("Budget is ₹20,000", "20000")` returns `null` because `extractWords()` (`normalise.ts:233-259`) leaves commas inside `"20,000"`.
- **Minimal fix:**
  - In `valueInSpans` (`deadline`), also verify `year` when both dates specify a year and check remaining non-date words against `spanText`.
  - Preserve currency symbols (`₹`, `$`, `€`, `£`) and decimal tokens (`\d+(?:\.\d+)?`) in `extractContentWords`/`extractNumbers`; require a budget cue or currency unit before confirming `budget`; restrict `VALUE_FILLER_WORDS` (`"client"`, `"provides"`) appropriately; gate `"do"`->`"2"` to Hindi contexts or exclude `"can do"`, `"will do"`, `"to do"`.

---

### 8. [MED] `replyparser.ts` cannot parse answers to `deadline` questions, leaks prose integers, and mis-confirms `"1 a week"`, `"1/2 b"`, `"bad"`, `"1b 2a maybe"`
- **Where:** `src/core/replyparser.ts:92-93`, `src/core/replyparser.ts:123-139`, `src/core/replyparser.ts:277-300`, `src/core/replyparser.ts:305-369`, `src/core/replyparser.ts:420-430`, `src/core/replyparser.ts:569-580`
- **Evidence / Reproduction:**
  - **Open-ended `deadline` is unanswerable (`replyparser.ts:569-580`, `questions.ts:40-43`):** `deadline` has `options: []`. Replying `"6) 15 Jan"` produces `unresolved: [{ token: "6)", reason: "number with no letter" }, { token: "15", reason: "number with no letter" }]` (and even the UI's `"Try a sample reply"` `"1b 2b 3a 4b 5b 6b"` leaves `"6b"` unresolved when Q6 is `deadline`).
  - **False positive confirmations:**
    - `isPronounIBeforeWords` (`123-139`) guards `"i"` but not `"a"`, so `"1 a week"` confirms **`Q1 = a`**.
    - `NUMBERED_ANSWER_REGEX` (`92-93`) allows `/` and `.` before the question number, so `"1/2 b"` and `"1.2 b"` confirm **`Q2 = b`** with zero unresolved tokens.
    - Compact positional parsing (`420-430`): when 3 questions have options `a–d`, replying `"bad"` or `"cab"` confirms **`Q1=b, Q2=a, Q3=d`**.
  - **Broken hedge/negation propagation & `bare_number` noise:**
    - `getAdjacentClauseParts` (`305-323`) slices only up to the neighboring token, so in `"1b 2a maybe"` or `"1b 2a?"`, `2a` is flagged while **`1b` is confirmed**.
    - `"1b no problem"` rejects `1b` as `"negated answer"` because `NO_PHRASE_EXCEPTIONS` is missing from `rules.ts`.
    - `"1b 2a budget 15000"` flags `"15000"` as `unresolved` (`"number with no letter"`) because `numbered.length > 0` matches any standalone integer (`297`).
- **Minimal fix:**
  - Add `a` followed by time/unit words (`day`, `week`, `month`, `page`) to the prose guard alongside `isPronounIBeforeWords`; forbid `/` and `.` in `NUMBERED_ANSWER_REGEX`'s negative lookbehind; require comma/space separation (or exclude common dictionary words) for compact positional parsing; propagate clause-level hedges/negations across all tokens in the same clause; support free-text capture after `N)`/`N.` when `question.options.length === 0`.

---

### 9. [MED] `deriveSpreadInput()` & `parseBudgetMaxRupees()` misread non-INR currencies, `lakh`/`hazaar`, excluded ordering, and `"payment terms"`
- **Where:** `src/pipeline.ts:648-851`, `src/core/spread.ts:84-114`
- **Evidence / Reproduction:**
  - **False `below_estimate` budget warnings (`src/pipeline.ts:809-851`):** `parseBudgetMaxRupees()` only strips `₹|rs.|inr|,` and only scales `k`. Thus `"$500"` returns `500` (INR), `"1.5 lakh"` returns `1.5` (INR), `"20 hazaar"` returns `20` (INR), and `"10k to 20k"` matches only `"10k"` (`10000`) because `"to"` is not matched by `rangeMatch`. All trigger false `below_estimate` warnings in `SpreadPanel`.
  - **Inflated spread on non-ecommerce sites (`src/pipeline.ts:648-649, 691-732`):** `ORDERING_REQUEST_REGEX` matches `"payment"` in `"What are your payment terms?"` and scans the raw `request` string in `mentionsOrdering()` (`696`), so even `"No online payment needed"` sets `orders: null` (adding `+0.25–4` days / `+₹1,000–₹16,000` under `mid`).
  - **Dropped/inverted spread inputs (`src/pipeline.ts:661-778`):** `parseContentValue(["Text and photos"])` (`coaching-classes`, `eval/live-trace.md:55`) and `parseHostingValue(["domain"])` (`clothing-boutique`, `eval/live-trace.md:91`) return `null`; `"I don't have hosting"` matches `lower.includes("have")` (`763`) and sets `hosting: "have"` (`0` setup days); `resolvePagesRange()` (`src/core/spread.ts:97-113`) clamps `20` pages and `"more"` to `8` pages.
- **Minimal fix:**
  - Return `null` in `parseBudgetMaxRupees()` for non-INR currencies (`$`, `€`, `£`, `USD`, `EUR`), scale `lakh`/`lac` (`* 100000`) and `hazaar` (`* 1000`), and support `to`/`and` ranges.
  - Exclude `"payment terms"` and negated clauses before testing `ORDERING_REQUEST_REGEX`; guard `includes("have")` against preceding `"don't"`/`"no"`/`"not"`.

---

### 10. [LOW] Multi-quote & first-occurrence blind spots in `verify()`/`findInOriginal()`, plus `filterUncoveredRuleExclusions()` & `applyReplyPoints()` drops
- **Where:** `src/core/verifier.ts:442-466`, `src/core/normalise.ts:314`, `src/pipeline.ts:385-405`, `src/pipeline.ts:505-513`
- **Evidence / Reproduction:**
  - `verify()` (`verifier.ts:442-466`) only checks `spans[0]`'s single `findContainingClause()` match, missing hedges/negations in `spans[1..]` or after a comma (`"5 pages, maybe"` splits on `,`, leaving `"5 pages"` confirmed).
  - `findInOriginal()` (`normalise.ts:314`) always picks the first `indexOf` match, so `"We want a blog. Actually, skip the blog."` with AI quote `["blog"]` grounds to the first `"blog"` and misses the exclusion.
  - `filterUncoveredRuleExclusions()` (`pipeline.ts:399-401`) drops a compound rule exclusion (`"mobile app or live chat"`) if AI extracted only `"live chat"` in that clause.
  - `applyReplyPoints()` (`pipeline.ts:505-513`) marks *all* `unclear` points on a decision `superseded: true` when a reply confirms that decision—even if `2c` (`"Online payment"`) leaves `"Maybe a blog later"` unresolved under `features`.
- **Minimal fix:** Check all `spans` (and merge trailing short hedge clauses like `", maybe"`), prefer clause-aware quote grounding when multiple occurrences exist, and require full-token coverage before suppressing rule exclusions.

---

### 11. [LOW] Missing Hinglish/English hedge & non-apostrophe negation cues in `rules.ts`
- **Where:** `src/core/rules.ts:59-80`, `src/core/rules.ts:108-138`, `src/core/rules.ts:394-409`
- **Evidence / Reproduction:**
  - `NEGATION_CUES` (`rules.ts:59-80`) omits `"dont"` (without apostrophe—despite `verifier.ts:111,113` having `"dont"` and `"dont need"` in `LEADING_NEGATION_CUES`), `"cannot"`, `"can't"`, `"won't"`, `"avoid"`. Input `"We dont need a blog"` -> `hasNegationBefore` returns `false` and `detectExclusions` misses it, so `"blog"` becomes **`Confirmed`** (included).
  - `HEDGE_CUES` (`rules.ts:108-138`) omits `"around"`, `"approx"`, `"approximately"`, `"roughly"`, `"tentative"`, `"lagbhag"`, `"kareeb"`, `"confirm nahi"`, `"fix nahi"`. Input `"around 5 pages"` (`src/examples.ts:24`, `eval/live-trace.md:88`) is only `unclear` if the AI suggests `unclear`; if AI suggests `confirmed`, `verify()` confirms `"5 pages"`.
  - `findDates()` (`rules.ts:394-409`) misses `agla hafta`/`agla mahina`/`is hafte`/`is mahine`, and `verifier.ts:241` does not call `findDates()`, so AI translating `"agle hafte"` -> `"next week"` fails `valueInSpans`.
- **Minimal fix:** Add `"dont"`, `"dont need"`, `"cannot"`, `"can't"`, `"won't"` to `NEGATION_CUES`; add `"around"`, `"approx"`, `"roughly"`, `"tentative"`, `"lagbhag"`, `"kareeb"` to `HEDGE_CUES`; use `findDates()` in `valueInSpans` for Hinglish date cues.

---

## Top-5 Most Impactful Fixes for a Judge

1. **Require concrete date/duration for `Confirmed` deadlines & block request-to-freelancer phrasing** (`src/core/verifier.ts:240-257, 469-480`, `src/core/rules.ts:235-262`) — stops `"share your timeline"` from becoming a `Confirmed` deadline.
2. **Fix Hinglish copula negation & clause boundaries (`"Budget zyada nahi hai."`, `"aur ... nahi chahiye"`)** (`src/core/rules.ts:291-350`) — fixes a visible wrong `Out of scope: Not included: Budget` on the landing-page `Gym (Hinglish)` example chip.
3. **Fix trailing English exclusions (`"blog not needed"`) and epistemic exceptions (`"Not sure about budget"`)** (`src/core/verifier.ts:454-460`, `src/core/rules.ts:141-147, 268-288`, `src/core/exclusions.ts:612-625`) — stops rule-detected exclusions from flipping into `Confirmed` requirements and stops `"Not sure..."` from becoming `Excluded`.
4. **Fix false-positive `Conflict` downgrades across single-value decisions** (`src/core/verifier.ts:80-89, 354-385`) — removes multi-facet decisions from `SINGLE_VALUE_DECISIONS` and canonicalises dates/numbers/currency/subsumed phrases so complementary snippets stop triggering `"two statements disagree"`.
5. **Add `maintenance` & `payment_terms` follow-up questions (and handle open-ended `deadline` / non-website / non-INR inputs cleanly)** (`src/core/questions.ts:8-58`, `src/core/replyparser.ts:569-580`, `src/pipeline.ts:809-851`) — closes the 0/60 question gap and prevents broken sample/client replies and false currency/budget warnings.
