<section class="cover">
<div class="cover-text">
<p class="badge">TryHackingMe · Round 3 final · Team Creed</p>
<h1>BriefReady</h1>
<p class="tag">Turn vague client messages into briefs you can quote on.<br><b>AI proposes, code verifies.</b></p>
<p class="links"><b>Live:</b> <a href="https://briefready-flame.vercel.app">briefready-flame.vercel.app</a><br><b>Code:</b> <a href="https://github.com/Ratnesh-101/briefready">github.com/Ratnesh-101/briefready</a> (MIT)<br><b>Source check:</b> 18 Dec 2026 candidate, source commit <code>5e5c34c</code>, with the documentation and PDF updates described in this submission.</p>
</div>
<img class="hero" src="screenshots/01-landing-light-desktop.png">
<div class="stats">
<div><b>87.0%</b><span>free-text and Hinglish reply answers applied correctly (114/131), <b>0 wrong options</b>, first run. Code-only parser: 25.2%</span></div>
<div><b>20 / 20</b><span>scope packs match the on-screen brief exactly</span></div>
<div><b>10 / 12</b><span>project types correct on fresh requests, first run</span></div>
<div><b>1,196</b><span>tests passing · typecheck and lint 0 errors · axe 0 serious or critical</span></div>
</div>
<p class="fine">The Study D gold labels were AI-drafted and owner-reviewed by Ratnesh Singh on 18 Dec 2026; the raw requests and other evaluation sets remain AI-drafted. First-run figures are shown before in-sample ones. Screenshots are Playwright emulation of local production app source <code>5e5c34c</code> using recorded states; they do not show a fresh model run. The deployed footer was checked after the final documentation/screenshot push at build <code>4ce12a7</code>; the app source used for the screenshots is <code>5e5c34c</code> (see the submission's verification record). This PDF is built from <code>docs/PRODUCT-SUMMARY.md</code> and <code>docs/SUBMISSION.md</code> by <code>qa/pdf/build-product-pdf.py</code>.</p>
</section>

<section class="page">

## The problem

A client writes: *"I need a modern website for my bakery, something simple, with our menu and online ordering."* That message leaves out pages, budget, deadline, revisions, hosting and who writes the content. Freelancers quote anyway, and scope creep and payment disputes follow. Chatbots make it worse: they fill the gaps with confident guesses.

## What BriefReady does differently

<div class="cols">
<div>

1. **Masks personal data in the browser** — emails, phones, UPI, PAN, GSTIN, Aadhaar, names and addresses — before anything is sent.
2. **The AI only proposes** points, each with a verbatim quote, inside a strict JSON schema.
3. **Code decides what is Confirmed.** A point is confirmed only if its quote is in the message and its value is inside that quote. Hedged, negated and conflicting points become Unclear or Out of scope; ungrounded ones are dropped.
4. **Gaps become WhatsApp questions** with one-tap options (reply `1b 2a`).
5. **Replies update the brief to v2**; free text and Hinglish are checked the same way. Nothing is guessed and no reply text is silently dropped.
6. **Scope pack + approval code**: a 1–2 page PDF the client approves with `APPROVE BR-xxxx`.

If the AI is down or rate-limited, rules-only mode still flags vague words and exclusions, shows detected dates as Unclear with their evidence, and still offers the standard questions.

</div>
<div><img src="screenshots/02-results-light-desktop.png"><p class="cap">Brief v1: Confirmed / Unclear / Excluded / Missing counts, the project-type chip, and the questions ready to copy for WhatsApp.</p></div>
</div>

</section>

<section class="page">

## Round 3: the three improvements we promised, built and measured

<div class="cards">
<div class="card">
<h3>1 · Project-type templates</h3>
<p>Detects website, web app, mobile app or design / branding, with a chip to change it. Each type has its own checklist (10 / 8 / 8 / 9 rows) and question priority list (10 / 8 / 8 / 7 possible slots); at most six open questions appear in the main list and the rest are optional. No rupee figure is shown without rates.</p>
<table><tr><td>Fresh requests, first run</td><td><b>10/12</b></td></tr><tr><td>Holdouts, first runs</td><td>7/14, 14/16</td></tr><tr><td>Website-only questions on non-website requests</td><td><b>0</b> in 21 runs</td></tr></table>
<p class="try"><b>Try it:</b> load an example and switch the chip; checklist, brief and questions recompute without a new AI call.</p>
</div>
<div class="card">
<h3>2 · Verified free-text and Hinglish replies</h3>
<p>Coded replies never call the AI. For prose, the AI proposes (question, option, quote); code applies it only if the quote is in the reply and is not negated, hedged or conflicting. Leftover text shows under <i>New from client</i> with Add to brief / Ignore.</p>
<table><tr><td>Code-only parser</td><td>25.2% (33/131)</td></tr><tr><td>With checked AI proposals, first run</td><td><b>87.0% (114/131)</b></td></tr><tr><td>Hinglish replies</td><td>2/40 → <b>37/40</b></td></tr><tr><td>Wrong options applied</td><td><b>0</b></td></tr></table>
<p class="try"><b>Try it:</b> reply in prose or Hinglish, e.g. "pehla wala, budget 15k".</p>
</div>
<div class="card">
<h3>3 · Client scope pack and approval code</h3>
<p>A print / PDF pack of the shown brief: scope, out of scope, assumptions, revisions, payment milestones. The estimate is off by default. Each version gets a <code>BR-xxxx</code> code; only the current code approves, and any edit marks the approval stale.</p>
<table><tr><td>Pack matches brief (Study D)</td><td><b>20/20</b></td></tr><tr><td>Estimate figures with opt-in off</td><td><b>0</b></td></tr><tr><td>Person-word leaks found and fixed</td><td>12 of 20 requests</td></tr></table>
<p class="try"><b>Try it:</b> open Scope pack, export, then paste <code>APPROVE BR-xxxx</code> in the reply box.</p>
</div>
</div>

<div class="cols">
<div><img src="screenshots/06-rules-only-fallback-desktop.png" class="short"><p class="cap">No AI? Rules-only mode still flags vague words and writes the questions; Try AI again respects rate-limit cooldowns.</p></div>
<div><img src="screenshots/03-results-dark-desktop.png" class="short"><p class="cap">Dark theme, two-column results; on phones the same flow runs in tabs with a sticky action bar.</p></div>
</div>

</section>

<section class="page">

## Evidence beyond the three improvements

<div class="cols">
<div><img src="screenshots/04-reply-applied-v2-desktop.png" class="tall"><p class="cap">Reply applied: brief v2 with "Confirmed · from reply" lines, per-answer Undo, and only the unanswered questions left to send.</p></div>
<div>

### Hardened by adversarial testing

An independent model drafted 160 tricky cases against the real code. First run → after fixes:

| Area | First run | Now |
|---|---|---|
| Privacy masking | 30/40 | **40/40** |
| Approval messages | 22/40 | **32/40** |
| Replies | 33/40 | **37/40** |
| Project type | 25/40 | **36/40** |

The later figures are in-sample; the remaining approval mismatches are strict by design (no code, or other words around the command, is not an approval).

### Core verifier evidence

- **0 invented Confirmed points** in 60 live runs (a grounding self-check, not an accuracy score).
- Study D Confirmed precision **100.0%** in both the stored and latest live runs (62/62 and 66/66), with owner-label recall of 89.8% (62/69) stored and 95.6% (66/69) live. The strict vague-value gate intentionally lowers recall on some feature cells; the AI-drafted gold labels were reviewed and accepted by the owner on 18 Dec 2026. The results remain in-sample. See [the precision report](../eval/precision.md).

</div>
</div>

</section>

<section class="page">

## Built to be checked

<div class="cols">
<div>

| Check on the 18 Dec candidate | Result |
|---|---|
| `tsc` app and node (incl. `api/`) | 0 errors |
| `oxlint` | 0 errors (warnings only) |
| `vitest run` | Follow-up check: 114 files, 1197 passed, 0 expected-fail, 4 skipped |
| `npm run build` | OK |
| axe, 390 and 1280 px, light and dark | 0 serious or critical |

The [full submission's verification table](SUBMISSION.md#how-to-verify-the-headline-numbers) lists commands and evidence files for checking key figures. Test sets were frozen with SHA-256 hashes before the code changed, and coding agents worked without access to the held-out replies or fresh requests.

**Our rules for claims:** never round in our favour; report the first run before any fix; label in-sample results; never say "human-reviewed" unless a person reviewed it.

</div>
<div><img src="screenshots/09-name-masking-preview-desktop.png"><p class="cap">Privacy preview: names, addresses, email and phone masked locally before anything leaves the browser.</p></div>
</div>

<div class="cols">
<div>

## Honest limits

- The Study D gold labels are AI-drafted and owner-reviewed; auxiliary reply/type evaluation labels remain AI-drafted and unreviewed. Several numbers are in-sample.
- Live extraction stability is 57% across runs: some points appear in one run and not another. The verifier keeps what is confirmed grounded; what is missed becomes a question.
- Approval is a mark in this browser, not a signature; the 4-hex code can collide.
- Type detection is keyword-based and still misses some requests (the chip is the fallback).
- Owner reports that the live site seemed fine in a manual iPhone 15 Safari smoke check; steps and OS/browser versions were not itemised. Earlier phone checks included a OnePlus Nord CE 6 in Brave. This is not full feature-by-feature iPhone/Safari testing.

</div>
<div>

## Roadmap

| When | Next step |
|---|---|
| Near (Dec 2026) | Human review of the 40 replies and 12 fresh requests, then re-run the figures |
| Next (Jan 2027) | Stabilise extraction; fix remaining type misses on a fresh human-labelled set; calibrate non-website rates |
| Later (Feb 2027+) | Server-signed approval and a shareable client link |

The full submission follows: features, architecture, evaluation, Round 1 plan vs delivered, AI disclosure, testing notes and the owner's contributions account.

</div>
</div>

</section>
