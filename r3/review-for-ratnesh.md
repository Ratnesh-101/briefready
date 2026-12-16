# For your review at the end

## 1. Disclosure paragraph (draft)
Some work was done between rounds, before the Round 3 window opened on 16 Dec 23:59 IST. It includes frozen test sets, six privacy masking fixes, and saved-chat and labelling bug fixes written on 15 Dec and committed later, plus the earlier commits listed below. It is not Round 3 window work. The code was written with AI coding agents (agy, Claude, Codex) under my direction.
(Delete from the list any commit that was part of your Round 2 submission.)

## 2. Commits since 13 Dec
- `754b1eb` 15 Dec 01:07 fix(privacy): mask six inputs that reached the server unmasked (made between rounds)
- `97da52f` 15 Dec 00:18 test: freeze Round 3 test sets before the window (type labels, 40 replies, 12 new requests)
- `31070d0` 14 Dec 22:30 test: cover saved chat home in browser QA
- `08b2313` 14 Dec 22:00 feat: add saved chat home screen
- `81229df` 14 Dec 21:45 docs: align screenshot count and capture build
- `8ce9402` 14 Dec 21:42 docs: align screenshot count across submission
- `fc1d578` 14 Dec 21:40 docs: refresh final screenshots and QA evidence
- `2216d73` 14 Dec 21:25 fix: close final brief and QA gaps
- `117909a` 14 Dec 20:46 fix(eval): preserve stored Study D baseline during live runs
- `d94d8e5` 14 Dec 20:40 docs: clarify accessibility scan provenance
- `c47294c` 14 Dec 20:37 test: allow CI time for seeded robustness coverage
- `0c74432` 14 Dec 20:33 ci: enforce typecheck precision and build gates
- `a5b22cd` 14 Dec 20:29 docs: record live accessibility results
- `24e9b1d` 14 Dec 20:06 docs: correct study evaluation and submission details
- `a1a9eb1` 14 Dec 19:36 docs: refresh screenshots from deployed build
- `159cc8e` 14 Dec 19:30 fix: complete QA addendum and final accuracy pass
- `9b3de8f` 14 Dec 18:33 fix(accuracy): improve visible-row precision and recall
- `f71cb93` 14 Dec 18:18 fix(accuracy): keep all-vague values unclear
- `f036589` 14 Dec 18:18 fix(accuracy): scope gates and strip vague modifiers
- `8ce8031` 14 Dec 18:11 test(eval): score visible cells across both study runs
- `9fbd3f2` 14 Dec 18:07 fix(questions): retain open features before reply
- `b59c3ca` 14 Dec 18:06 test(accuracy): align feature questions with row status
- `c1fc7b5` 14 Dec 18:05 fix(questions): keep open feature items askable
- `454df3a` 14 Dec 18:03 fix(accuracy): correct feature and page row status
- `cc323b9` 14 Dec 17:42 docs: add labelled excerpt of the Round 1 named improvements
- `26f2fd3` 14 Dec 17:39 docs: show the live Study D run first, correct counts and non-website scope
- `e965a0e` 14 Dec 17:37 feat(results): open phone results on the Brief tab, first in tab order
- `ebe27d0` 14 Dec 17:29 docs: refresh screenshots and correct question counts, rules-only and known limits after browser pass
- `a0b7cfc` 14 Dec 17:26 fix: browser-pass defects in results landing, out of scope, rules-only and questions
- `e6720f4` 14 Dec 17:14 docs: drop tool name from audit heading
- `b600206` 14 Dec 17:14 docs: update payment/maintenance and precision figures, mark two bugs fixed
- `f39f84e` 14 Dec 17:14 fix: keep non-website questions under Scope Spread; map positional replies to main-list options
- `3575818` 14 Dec 17:10 Merge branch 'recall'
- `9fd08e3` 14 Dec 09:25 eval: score the live 3-run study offline with the B8 verifier
- `dcf248b` 14 Dec 09:25 Merge branch 'plan-doc'
- `dd93d90` 14 Dec 09:17 eval: live 3-run Study D on the current pipeline (gpt-6-luna, 2 passes), kept beside the original run
- `a228093` 14 Dec 09:24 fix(verifier): recover Confirmed recall lost to the category gates (B8)
- `7248271` 14 Dec 09:24 fix(copy): do not suggest adding a question, the app has no way to
- `b1b4113` 14 Dec 09:23 Merge branch 'polish-ui'
- `7ee5483` 14 Dec 09:23 docs: add Round 1 plan to delivered table from the author's plan text
- `71b978b` 14 Dec 09:23 fix(css): guard field-sizing with @supports; note pending iPhone test
- `28981ad` 14 Dec 09:19 fix(request): emoji-safe preview, n / 6000 counter, clamped rates, same-day deadline chip
- `46b54f8` 14 Dec 09:17 fix(a11y): visible focus on all buttons, labels, drawer landmarks, toast region
- `767d069` 14 Dec 09:16 feat(estimate): open the estimate drawer on Mid-level
- `cdc3f50` 14 Dec 09:15 fix(status): one message per event; copy is announced, not bannered
- `203e3de` 14 Dec 09:14 docs: link the reconstructed Round 1 plan
- `83c8c39` 14 Dec 09:14 Merge branch 'plan-doc'
- `1d6d446` 14 Dec 09:14 docs: Round 1 plan reconstructed from repository records (not the submitted plan)
- `fc3e601` 14 Dec 09:14 Merge branch 'docs-f'
- `efe1449` 14 Dec 09:14 docs: report reply-set results separately from untested free-text handling
- `a35b5d2` 14 Dec 09:13 feat(brief): brief above evidence; pencil and edit hint on brief lines
- `893063e` 14 Dec 09:13 docs: replace verified-brief wording in architecture and redesign spec
- `187a0e5` 14 Dec 09:13 docs: state what the verifier guarantees (quote-grounded, code-checked) and link precision
- `b9213bd` 14 Dec 09:13 docs: replace Round 3 proposals with one planned list (templates, verified free-text replies, client pack)
- `b2d90f2` 14 Dec 09:12 fix(request): one primary action while the preview is open
- `39fd803` 14 Dec 09:12 fix(demo): keep the tour sample reply in a ref; rename to guided tour
- `c57eb2d` 14 Dec 09:10 feat(prompt): ask for one point per comma-listed item
- `1942e7a` 14 Dec 09:10 feat(analyse): report partial AI analysis (passes ok/total) and warn on empty results for long messages
- `1464ef7` 14 Dec 09:07 feat(scope): non-website projects (mobile app, logo, web app) skip website questions and ask scope and platform
- `87e987e` 14 Dec 09:02 feat(rules-only): rule-found facts as unclear cards, missing decisions and standard questions without AI
- `2520090` 14 Dec 09:00 feat(questions): payment terms and support-after-launch questions; optional questions after the core six
- `e6f108a` 14 Dec 08:56 feat(brief): reply answers read as labelled brief lines; timeline, budget section, open features
- `77551d5` 14 Dec 08:50 docs: lead with Confirmed precision vs Claude-reviewed gold; 0-invented as secondary self-consistency check
- `4c5f92f` 14 Dec 08:49 eval: offline Confirmed precision/recall vs gold, CI floor 0.9, before/after report
- `123ee54` 14 Dec 08:49 fix(verifier): a features value made only of technologies or tools is platform
- `c425539` 14 Dec 08:47 eval: add Claude-drafted gold labels for the 20 Study D requests (not human-reviewed)
- `2142775` 14 Dec 08:43 feat(prompt): define each decision with a counter-example
- `9431acd` 14 Dec 08:42 feat(verifier): cap vague values at unclear for every decision; pin same-decision dedupe
- `86c9387` 14 Dec 08:41 feat(verifier): category gates, freelancer-request check, conditional hedging
- `7ac6e2e` 14 Dec 08:36 fix(dedupe): merge points by value, not by quote containment
- `cf87edd` 14 Dec 08:34 fix(a11y): land on the results heading after analysis and the demo tour
- `12b5d6f` 14 Dec 08:31 fix(replies): show every unused part of a reply and report hedged answers
- `2d06af4` 14 Dec 08:27 fix(brief): keep user edits through replies and label changes
- `5969861` 14 Dec 08:22 fix(questions): append questions for decisions that open after freezing
- `7f176f1` 14 Dec 08:18 fix(replies): a reply only closes the question it answers
- `3c695de` 14 Dec 08:16 fix(questions): freeze numbered questions once shown or copied

## 3. Your role and contribution (rewrite in your own words; only keep what is true)
I defined the product and its "AI proposes, code verifies" rule, planned the three improvements, directed AI coding agents, set the acceptance targets, and [say what you tested and checked yourself]. The part I built: [name it].

## 4. Gold cells a second AI would change (18)
"Current" is what the gold set says now. Changing any of them moves the scores.

Second opinion on [gold.json] against [stimuli.json] and [prompt.ts] (all unlisted cells match my reading):

| Request | Decision | Current status | My status | Quote | One-line reason |
|---|---|---|---|---|---|
| **R07** | `features` | `unclear` | `confirmed` (debatable vs `unclear`) | `"A contact channel is the minimum"` / `"auth"` | `"auth"` is unhedged and `"A contact channel is the minimum"` sets a committed baseline feature, matching how R12 `features` is `confirmed` despite `"The feature set ... are still open"`. |
| **R08** | `pages` | `unclear` | `confirmed` | `"an About page"` | `"an About page"` is an explicit, unhedged named page; nothing in the request leaves `pages` open or hedged. |
| **R02** | `hosting_domain` | `confirmed` *(borderline)* | debatable (`confirmed` / `unclear`) | `"I have a domain"` | Domain ownership is stated, but [prompt.ts] defines `hosting_domain` as both domain ownership and where the site is hosted, and hosting is unmentioned. |
| **R03** | `hosting_domain` | `confirmed` *(borderline)* | debatable (`confirmed` / `unclear`) | `"I have the domain"` | Domain ownership is stated while hosting location is unmentioned, leaving half of `hosting_domain` unspecified. |
| **R03** | `content_provider` | `unclear` *(borderline)* | `confirmed` or `missing` (not `unclear`) | `"I have the domain, brand colours and my product/service idea"` | Nothing in this clause is hedged: if `"brand colours"` counts as `"branding"` under `content_provider`, the client confirms supplying it (parallel to `"I have the domain"` -> `confirmed`); otherwise it is `design_style` and no content supplier is named (`missing`). |
| **R13** | `content_provider` | `missing` | debatable (`missing` / `unclear`) | `"Not sure yet about bringing in existing data."` | Best read as an undecided data-migration feature/scope question (`missing` for `content_provider`), though `"existing data"` arguably involves client-supplied `"data"` left open (`unclear`). |
| **R04** | `pages` | `confirmed` *(borderline)* | debatable (`confirmed` / `unclear`) | `"one page per service"` | Sets a concrete per-service page rule (`confirmed`), though neither the page count nor the service/page names are given. |
| **R04** | `content_provider` | `missing` *(borderline)* | debatable (`missing` / `confirmed`) | `"a simple CMS so I can add services"` | Mirrors R05 (`"we can add our own content"` -> `confirmed`); either both count as client-supplied content (`confirmed`) or both only describe post-launch CMS self-editing (`missing`). |
| **R04** | `hosting_domain` | `confirmed` | debatable (`confirmed` / `unclear`) | `"deployed to my hosting"` | Confirms hosting without mentioning domain ownership—the exact mirror image of R02/R03, which are marked `borderline: true`. |
| **R05** | `content_provider` | `confirmed` | debatable (`confirmed` / `missing`) | `"we can add our own content"` | `"We need a CMS so we can add our own content"` may describe ongoing self-service CMS usage rather than who supplies initial launch content, and conflicts with R04 `missing`. |
| **R10** | `pages` | `unclear` *(borderline)* | debatable (`unclear` / `missing`) | `"the content structure"` | `"haven't decided on ... the content structure"` refers to information architecture broadly rather than explicitly naming or counting `pages`. |
| **R12** | `features` | `confirmed` *(borderline)* | debatable (`confirmed` / `unclear`) | `"secure local storage"` (vs `"The feature set, backend choice and the app's core purpose are still open."`) | Concrete technical capability is stated (`confirmed`), yet the client explicitly says `"The feature set ... are still open"` (`unclear`)—and this is inconsistent with R07 being `unclear`. |
| **R15** | `features` | `confirmed` *(borderline)* | `missing` | `"works as the app icon"` | Functioning as an app icon is a deliverable/design constraint on a static logo (`deliverable` / `design_style`), not a software feature (`"what the product must do or show"`). |
| **R16** | `pages` | `confirmed` *(borderline)* | `missing` | `"my eight app screenshots redesigned"` | Store/app screenshots are graphic design deliverables (`deliverable`), not website pages (`"how many pages, or which named pages, the site has"`). |
| **R16** | `features` | `confirmed` *(borderline)* | `missing` (debatable) | `"the entry video in the app swapped for one I'll give you"` | Swapping an existing media asset is a design/content-replacement deliverable (`deliverable`), not a new product feature. |
| **R17** | `features` | `confirmed` *(borderline)* | debatable (`confirmed` / `missing`) | `"SEO-optimised"` | SEO is treated as a feature in R01/R08, though phrased here purely as a quality adjective alongside `"visually appealing, mobile-friendly, fast"`. |
| **R18** | `pages` | `unclear` *(borderline)* | `missing` | `"a simple website"` | `"simple"` describes overall complexity/scope without raising `pages` at all; [prompt.ts] forbids creating a point when a decision is not stated. |
| **R19** | `hosting_domain` | `confirmed` | debatable (`confirmed` / `unclear`) | `"It must deploy on cPanel shared hosting."` | Hosting is confirmed while domain ownership is unmentioned—same half-specified `hosting_domain` pattern flagged as `borderline` in R02/R03. |
