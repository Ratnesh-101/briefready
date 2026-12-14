# Review: uncommitted label fix (verifier.ts, rules.ts, projectKind.ts)

Read-only review of `briefready-prebuild` (working tree) against `briefready` (HEAD 754b1eb, unchanged). Nothing was applied. All results below came from a temporary probe test that imported both code trees side by side. The probe was deleted afterwards.

Side effect to note: running the full `vitest run` once rewrote `docs/EXCLUSIONS_AUDIT.md` with LF line endings and no content change. It was restored with `git checkout`, and both repos are now as they were before.

Full suite on the fix: 73 files, 801 passed, 1 skipped. `eval/precision.test.ts` passes, and its status snapshot is unchanged.

## 1. Offline eval: before / after

| Set | Before precision | Before recall | After precision | After recall | Cells changed |
|---|---|---|---|---|---|
| Study D stored (`study-d-raw.json`) | 100% (69/69) | 95.8% (69/72) | 100% (69/69) | 95.8% (69/72) | 0 |
| Study D live (`study-d-live-raw.json`) | 100% (72/72) | 100% (72/72) | 100% (72/72) | 100% (72/72) | 0 |
| Fresh 12 (`baseline-raw.json`, reported only, not used for tuning) | 85.7% (24/28) | 80.0% (24/30) | 86.2% (25/29) | 86.2% (25/29) | 5 |

- **Study D:** no cell changes status, and no request changes project kind. The fix is neutral on the tuned set.
- **Fresh per-cell changes:**
  - F04 budget: unclear -> confirmed (gold confirmed). "12k fixed" is now recognised as a budget.
  - F11 changes kind from website to branding (gold `project_type` is design_branding). As a result:
    - pages: missing -> n/a
    - features: unclear -> n/a (gold confirmed)
    - hosting_domain: missing -> n/a
    - maintenance: missing -> n/a
- **Fresh recall caveat:** the recall gain is partly a smaller denominator. F11 features, which gold marks confirmed, is now hidden rather than found. With the denominator held at 30, recall is 83.3% (25/30).
- **Conclusion on the evals:** they cannot see the regressions listed below. None of the eval requests contain these phrasings.

## 2. Findings by severity

Every repro below was run through `verify()` and `runPipeline()` on both trees, with one AI point that names the item and quotes the sentence.

"Excluded" means `confirmed/excluded`, which makes the features row Unclear. "Confirmed" means the client is shown as asking for the thing.

### HIGH 1: a preposition anywhere between the negation and the item cancels the negation
- **Location:** `rules.ts:489` `BETWEEN_PREPOSITION_REGEX`, used in `hasNegationBefore` (`rules.ts:513`).
- **The rule:** any word followed by on/in/from/into/to-the counts as "the item is only a modifier".
- **Effect:** common English refusals flip from Excluded to Confirmed, which is a false positive on Confirmed.

| Input (value) | Before | After |
|---|---|---|
| "Not interested in a blog." (blog) | excluded | **confirmed** |
| "Not keen on a blog or newsletter." (blog) | excluded | **confirmed** |
| "We don't want to rely on a mobile app." (mobile app) | excluded | **confirmed** |
| "We don't want to invest in an Android app right now." | excluded | **confirmed** |
| "No need to switch to a mobile app." | excluded | **confirmed** |

### HIGH 2: "and" + verb splitting breaks a negation that governs two verbs
- **Location:** `rules.ts:460` (`splitClauses` delimiter) and `rules.ts:492` (`hasPositiveShiftBetween`).
- **Cause:** the split fires whenever "and" is followed by add, build, display, support and similar verbs, even when the left side is itself a negated verb.
- **Inconsistency:** `hasPositiveShiftBetween` has a `to <verb>` guard, but `splitClauses` does not.

| Input | Clauses after | Before | After |
|---|---|---|---|
| "No need to design and build a mobile app, website only." | "No need to design" / "build a mobile app" | excluded | **confirmed** |
| "We do not need you to build and support a mobile app." | "...to build" / "support a mobile app" | excluded | **confirmed** |
| "Please don't add and display prices on the site." | "Please don't add" / "display prices" | excluded | **confirmed** |

The split also produces "Add to cart" / "add wishlist" and "We need a website" / "want it fast". Both are harmless here, but they show how wide the rule is.

### HIGH 3: Hinglish "par" is treated as "but", but it usually means "on"
- **Location:** `rules.ts:460` (`par` in the clause delimiter) and `rules.ts:594` (`HINDI_SUBCLAUSE_BOUNDARY_REGEX`).
- **Effect:** "X ... page par nahi chahiye" ("don't want X on the page") is a very common Hinglish pattern. It loses its exclusion.

| Input (value) | Before | After |
|---|---|---|
| "WhatsApp button har page par nahi chahiye" (WhatsApp button) | excluded | **confirmed** |
| "Blog section homepage par nahi chahiye" (Blog section) | excluded | **confirmed** |
| "Homepage par slider chahiye, blog nahi" | clauses: "Homepage par slider chahiye" / "blog nahi" | clauses: "Homepage" / "slider chahiye" / "blog nahi" |
| "Design should be on par with Apple" | one clause | "Design should be on" / "with Apple" |

### HIGH 4: project kind now flips website requests to branding or web_app, which hides the website rows
- **Location:** `projectKind.ts:23-27` (`ALREADY_OWNED_*`) and `projectKind.ts:72`.
- **Cause 1:** "e-commerce", "online store" and "website builder" are WEBSITE_WORDS. When they are negated, the request loses its only website word.
- **Cause 2:** an existing website with a redesign request counts as "already owned".
- **Effect:** the pages, hosting and maintenance rows become n/a.

| Input | Before | After |
|---|---|---|
| "We have an existing website that needs a redesign with a new logo." | website | branding |
| "We have an old website on Wix; need it rebuilt with an admin panel for orders." | website | web_app |
| "Our website is already live but looks outdated; redo it and design new business cards." | website | branding |
| "Hamari website pehle se bani hai, usko redesign karna hai aur naya logo bhi" | website | branding |
| "Need a simple site for my cafe with a menu and a new logo, no e-commerce." | website | branding |
| "Need a 5-page site with an admin panel, no online store." | website | web_app |
| "No website builder like Wix please, custom code, also need a logo" | website | branding |

These cases are still correct: "We don't need a website, we need an Android app" gives mobile_app, "Not only a website but also a mobile app" gives website, and "Need an online store, not a mobile app" gives website.

### MEDIUM 5: multi-clause quote scoping drops list exclusions
- **Location:** `verifier.ts:1215-1235` (`anyClauseMatchedTarget` / `checkNegation`).
- **Cause:** once the value is found in one clause, the clause that carries the negation is skipped.

| Input (value) | Before | After |
|---|---|---|
| "Blog, newsletter, chat - ye sab nahi chahiye" (blog) | excluded | **confirmed** |
| "Blog, newsletter: not needed." (blog) | confirmed | confirmed (already missed before) |

### MEDIUM 6: the trailing-negation guard drops real exclusions
- **Location:** `rules.ts:562-570`.
- **Repro:** "Content in Hindi is not needed." with value Hindi was excluded before and is **confirmed** now.

### MEDIUM 7: client-requirement cues are too broad, so questions the client asks you become requirements
- **Location:** `verifier.ts:229` (`CLIENT_REQUIREMENT_CUE_REGEX` matches i, we, my, want, have, will…), used at `verifier.ts:296-313`. Also `isForDeliverable` in `verifier.ts:232-246`.

| Input (decision:value) | Before | After |
|---|---|---|
| "Please share your timeline, and I'd also like your suggestion on hosting." (hosting_domain:hosting suggestion) | asked-of-you | **hosting_domain confirmed** |
| "Please share your portfolio, we want to know which CMS you would recommend." (features:CMS) | asked-of-you | **features confirmed** |
| "App for our team: we need a senior developer to build it." (features:senior developer) | asked-of-you | **features confirmed** (via `isForDeliverable`) |

The intended fix works: "Please share your timeline, we need 5 pages and online payment" now gives pages and features confirmed.

### MEDIUM 8: a new hedge cue spreads to other values in the same quote
- **Location:** `rules.ts:233-239` ("no fixed" and others added to `HEDGE_CUES`).
- **Repro:** "Budget is 40k fixed, no fixed deadline." with the AI quoting the whole sentence for budget 40k. Budget was **confirmed** before and is **unclear/hedged** now.
- **Cause:** the hedge mechanism already existed. The new cues widen it.
- **Inconsistency:** "no set" is in `NON_EXCLUSION` but not in `HEDGE_CUES`.

### LOW 9: some phrases in the list match items
- **Location:** `rules.ts:309-369`.
- "No issue tracker or helpdesk needed." (issue tracker) was excluded and is **confirmed** now, because of "no issue".
- "No hard copy brochures needed" and "No specific blog needed" were excluded and are hedged now. This is arguable.

### LOW 10: budget cue matches any digit followed by "k"
- **Location:** `verifier.ts:190`.
- **Repro:** "We want 4k video on the homepage." with budget:4k, which the AI mislabelled, was unclear and is **confirmed** now. This needs an AI mislabel first.

### LOW 11: budget range handling is inconsistent
- **Location:** `verifier.ts:153-176` and `verifier.ts:707-723`.
- `hasDroppedRangeBound` gives the low end of "18-20k" the high end's unit, but `extractBudgetCanonicalNumbers` does not. So the value "₹18,000-20,000" against the quote "18-20k" is still unclear, the same as before.
- The budget branch at `verifier.ts:814-840` returns early. That gives a second numeric-matching path for budget only.

### LOW 12: `hasCountNear` no longer crosses commas
- **Location:** `verifier.ts:429`.
- "Need pages, about 5 of them" was confirmed and is unclear now.
- "Launch in 2 weeks, pages Home and About" was confirmed before only because "2 weeks" sat near "pages". It is unclear now, which is the right reason but a different outcome. The underlying problem is that `countNamedPages` does not see "Home and About", and that was already the case before.

### Explainability to a judge
- The clause delimiter (`rules.ts:460`) is a single regex of about 300 characters with nested lookaheads.
- `BETWEEN_PREPOSITION_REGEX` combines a negative lookahead with a lookbehind.
- `isAskedOfFreelancer` now has 5 layered heuristics.
- The negation gate in `verify` is a 3-way boolean.
- About 60 phrases were added, each in 3 apostrophe spellings.

None of these can be explained in one sentence. Each fix also widens a general mechanism to cover one example sentence.

## 3. Recommended simplification (not applied)

These are based only on the adversarial repros and the seven stated bugs, not on fresh-set cells.

1. **"no need for comments on the blog" (bug 2):** drop `BETWEEN_PREPOSITION_REGEX` and the trailing guard. Use one rule instead: *an item the client asks for anywhere unnegated is not excluded*. If any span of the item is un-negated, the item is kept.
2. **"Skip the blog and add a gallery" (bug 1):** remove the "and" split from `splitClauses`. Keep one shared helper, used only by `hasNegationBefore`. It should treat "and/aur + verb" as a new clause only when the word before "and" is not a verb and not "to <verb>".
3. **Hinglish "par":** split on "par" only right after a finished verb (chahiye, hai, hain, karna). Remove "par" from `HINDI_SUBCLAUSE_BOUNDARY_REGEX`.
4. **Project kind:**
   - Ignore only explicitly negated or "already have" website mentions.
   - Never treat negated "e-commerce", "online store" or "website builder" as "no website".
   - Keep the website kind if the request contains redesign, revamp, redo, rebuild, update or naya.
   - Drop "existing/current/live/old" from `ALREADY_OWNED_BEFORE_REGEX`.
5. **Asked-of-you:** keep the old prefix rule, with one exception. A later comma clause counts as the client's own requirement only if it contains a client cue (we, our, need) **and** no second-person word (you, your, aap, suggest, recommend). Drop `isForDeliverable`, because the possessive check alone already covers "website for my photography agency".
6. **Phrase lists:** keep "no fixed", "no specific" and "no exact" in `HEDGE_CUES`. Keep "no issues with" and "no objection to" only when followed by "with" or "to". Normalise apostrophes once, so each phrase is listed once instead of three times.
7. **Multi-clause gate:** when the item is in clause A and a negation that covers a whole list ("ye sab nahi", "not needed" at the end of a comma list) is in clause B, still check clause B.

Each fix should have its adversarial repro above added as a regression test next to the original seven.
