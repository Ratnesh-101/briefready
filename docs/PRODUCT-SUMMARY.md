# BriefReady — Product Summary

## What it is

BriefReady turns a vague client message into a brief where every confirmed line has a quote from the message: the AI proposes, and code verifies. Nothing is stored on a server, and personal data is masked in the browser. It is live at https://briefready-flame.vercel.app, with the repo at github.com/Ratnesh-101/briefready (MIT license), built by a solo team: Creed.

## The main journey

1. Paste a client message or load an example.
2. Run Analyse.
3. Read the brief and the evidence (the quoted lines) behind it.
4. Copy the questions for WhatsApp.
5. Paste the client's reply — codes like 1b 2a, or free text, or Hinglish.
6. See brief v2.
7. Open the scope pack; the client replies APPROVE BR-xxxx.

## The three Round 3 improvements

**1. Project-type templates.** Detects a project type — website, web app, mobile app, or design/branding — and a chip lets the user change the type; no rupee estimate is produced without rates. Try it: load a request and change the type with the chip. First-run type accuracy was 10/12 on 12 fresh requests, and 7/14 and 14/16 on two holdouts; later fixes made those holdouts in-sample. All labels are AI-drafted.

**2. Verified free-text and Hinglish replies.** The AI proposes answers with quotes, and code accepts a proposal only if the quote is in the reply; nothing is silently dropped, and unmatched text shows Add to brief or Ignore. Try it: paste a free-text or Hinglish reply instead of codes. On 40 AI-drafted replies, the plain parser scored 25.2 percent, while checked AI proposals scored 87.0 percent (114/131), with 0 wrong options on the first run.

**3. Scope pack.** Produces a 1–2 page print or PDF of the brief, with the estimate off by default; each version carries a code BR-XXXX (4 hex digits), and APPROVE BR-xxxx marks that version approved in this browser only — not a signature. Try it: open the scope pack and export. The export matched the brief on 20 of 20 test requests.

## What was tested

113 test files: 1185 tests passed, 2 expected fail, 4 skipped. axe reports 0 serious or critical violations. Playwright ran at emulated 390x844 and 1280x800 only — plus one by-hand check on a OnePlus Nord CE 6 in Brave (owner reports no problems; steps not itemised); no iPhone or Safari test. A rules-only fallback banner shows when AI is unavailable, and Try AI again is disabled during a rate-limit cooldown. Evaluation data was AI-drafted and not human-reviewed.

## Known limits

- Eval data is AI-drafted and not human-reviewed; several numbers are in-sample.
- Approval is a browser-side mark, not a signature.
- Project-type detection still misses some requests.
- Live extraction stability is 57 percent across runs.
- One by-hand phone check (OnePlus Nord CE 6, Brave, 17 Dec 2026; owner reports no problems, steps not itemised); no iPhone or Safari test.

## Roadmap

- **Near:** iPhone/Safari test and human-reviewed labels.
- **Next:** better type detection and stable extraction.
- **Later:** verifiable approval by a server-side signature.
