# Judge review: Progress Against the Plan and Submission Quality (20 pts)

Scope: README.md, docs/SUBMISSION.md, CHANGES.md, eval/*.md, recorded sessions in docs/audit/_judge/*.json (live build 336a41c; HEAD 9f1b15d is docs-only).
Re-verified independently: `npx vitest run` gives 48 files / 560 tests passed, matching SUBMISSION.md. The live site and the GitHub repo both return HTTP 200 (`/api/health` also 200).

## Score: 16 / 20

Justification: the delivered product matches the docs closely. Every headline number I checked against disk matches. That covers simulated 25/25, replies 38/38, live 5/5 with 4.8/10 coverage, 57.0% stability, Study D 60 runs with 0 failures, 9.00/9 covered and 2.42/9 extracted, and 560 tests. The docs also state their own weaknesses: stale screenshots, simulated versus live, "covered" versus "extracted", and the open issues. That is unusually honest. Points are lost for these reasons:
- The submission is hard to read.
- Several metrics are framed in a way that flatters the product.
- The Round 3 proposals are thin on baselines and sizing.
- Visual assets are stale.
- There is no demo video or walkthrough link.

## Findings (severity, evidence, minimal fix)

1. **High: the headline Study D metric flatters the product.**
   - README.md:207 and docs/SUBMISSION.md:120 lead with "9.00/9 covered".
   - The same row says "2.42/9 extracted", and eval/study-d-results.md shows 395 of 540 slots as `Missing`.
   - A skimming judge reads 9/9. The caveat is present but is not the lead (README.md:249, SUBMISSION.md:162).
   - Fix: lead with "2.42/9 extracted, 9/9 visible as Confirmed/Unclear/Missing". Put the chatbot's 4.6-5.7 comparator next to the extracted figure only. eval/study-d-comparison.md:57 already does this correctly.

2. **High: the live-extraction result is weak and the narrative under-explains it.**
   - eval/live-results.md gives 4.8/10 average coverage, gym-hinglish at 3/10, and mean stability of 57.0%.
   - SUBMISSION.md:112 mentions "earlier sessions measured 74.2% and 66.7%". Stability fell across re-runs, and no cause or plan is given.
   - The two-pass merge issue (confirmed kept over unclear) is listed as still open in SUBMISSION.md:213-219.
   - Fix: add one sentence with the cause hypothesis (model variance versus the prompt change) and say the trend is downward. State that "invented confirmed = 0" is the guarantee, not recall.

3. **Medium: the "Changes from plan" section hides the plan.**
   - SUBMISSION.md:188-203 and CHANGES.md list deltas, but never say what the Round 1 plan was.
   - A judge cannot assess progress against the plan without it. "Study D" and "the Round 1 chatbot study" are undefined in the README (README.md:244-257).
   - Fix: add a 5-line "Round 1 plan versus delivered" table (feature, planned, delivered, status). Add a one-line definition of Study D.

4. **Medium: the Round 3 proposals are well-formed but vague in two places.**
   - SUBMISSION.md:253-263 is correctly labelled "PROPOSALS ONLY".
   - I found no approval/export feature in src (copy-only), so none is already built. Proposal 1 is partly built: manual override and brief editing exist, and the doc says so.
   - Proposal 2 is the weakest. "Broader regional-language support" names no languages, and "Hinglish expansion" is already shipped (CHANGES.md:36). It also bundles two separate features.
   - No proposal has a baseline value for its target (for example, how many irrelevant website questions the 7 non-website stimuli get today).
   - No proposal has effort or ordering.
   - Fix: split Proposal 2 into 2a (templates) and 2b (named languages). Record the current baseline, for example "today N irrelevant questions across 7 stimuli". Add an S/M/L size and a recommended order.

5. **Medium: the stale screenshots are the only visuals.**
   - README.md:7 and SUBMISSION.md:269-277 admit that all 8 captures predate fix-ui3. Six of them are marked stale.
   - There is no demo video link and no architecture diagram image. The ASCII pipeline in SUBMISSION.md is fine but dense.
   - Fix: re-capture at least 01, 02 and 04 from the live build. Add a 2-minute demo link if one exists.

6. **Medium: the documents are over-dense for a judge.**
   - README.md is 305 lines and SUBMISSION.md is 284. Many lines are 300+ character feature paragraphs.
   - The same hardening and limitations text is duplicated in README, SUBMISSION and CHANGES.
   - Internal references such as "judge #6/#7/#8/#9", `QA-01`-`QA-08` and "lane" are unexplained (SUBMISSION.md:213-219).
   - Fix: add a 10-line executive summary at the top of SUBMISSION.md. Replace "judge #N" with plain descriptions.

7. **Low: unfixed issues carried forward.**
   - The "Still open" list in SUBMISSION.md:213 is honest. It includes maintenance and payment_terms never being asked (0/60), the SummaryStrip count mix, and api/eval being outside tsc.
   - The first of these is a visible product gap that a judge will notice.
   - Fix: either add those two questions (small) or promote them to the Round 3 proposal as the first measured item.

8. **Low: the checklist count differs between documents.**
   - The product has 10 decisions (SUBMISSION.md:27) and Study D scores 9. The reason is not stated near the table.
   - Fix: one line saying which decision is excluded from the Study D scoring.

9. **Low: the "internal-consistency check only" caveat on Invented-Confirmed is good.**
   - The Study D row notes it is an internal-consistency check only (README.md:207). Keep it.
   - Offline suites (simulated 25/25, replies 38/38) are clearly labelled as simulated or deterministic. No overclaim found.

## Missing items a judge would expect
- Demo video or live walkthrough link.
- A "Round 1 plan versus delivered" summary.
- Fresh screenshots.
- A short "what I'd do first with another week" ordering.

## Top-5 fixes by score impact
1. Add the Round 1 plan versus delivered table and define Study D (+1.5).
2. Lead metrics with extracted 2.42/9 and the stability trend plus cause (+1).
3. Rewrite Proposal 2 into two proposals with named languages and baselines, and add sizing and order to all three (+1).
4. Refresh screenshots 01, 02 and 04 and add a demo link (+0.75).
5. Add an executive summary and strip internal jargon ("judge #N", "lane") from SUBMISSION.md (+0.75).
