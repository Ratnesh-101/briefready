# Fix-ui4: UI bugs from the judge reviews (Claude Code)

Scope: the four items in the fix brief, checked against `docs/audit/judge-usability.md` and `docs/audit/judge-technical.md`. No new dependencies, no edits to existing tests, localStorage key and shape unchanged, no commits.

| # | Finding | Status | Evidence / change |
|---|---------|--------|-------------------|
| 1 | Sample reply `1b 2b 3a 4b 5b 6b` is hardcoded; with 5 questions `6b` is out of range, and the result says "All open questions have been answered." next to "Not understood". | **Fixed** | `buildSampleReply(questions)` in `src/core/questions.ts` builds `N` codes from the live question list (option `b` if present, else `a`; free-text questions skipped). Used by `ReplyBox.tsx` (Try a sample reply) and the demo tour in `App.tsx` (step 7 text and apply). The ReplyBox done-message no longer says "All answered" when any code is unresolved; it says "Some codes were not understood. See below." |
| 2 | Summary strip counts disagree with the cards. Strip reads Confirmed 2 / Unclear 2 / Missing 6 / Vague 0; cards show 3 confirmed points, 0 unclear and 2 Excluded. Cause: `useBriefState.summaryCounts` counted checklist decisions, and a decision whose only point is excluded resolves to `unclear` in `buildChecklist`, so each excluded blog point counted as an unclear decision. Excluded had no tile. | **Fixed** | New pure `countSummaryTiles` in `src/core/summaryCounts.ts`: Confirmed / Unclear (incl. hedged, conflict) / Excluded counted per evidence point using the Evidence badge rule; superseded points skipped; Missing = decisions in the "Missing decisions" list. `SummaryStrip` gets an Excluded tile (shown only when > 0; `excluded` is optional in its type so existing callers still compile). Vague is unchanged (count of vague terms, matching the original-text highlights). |
| 3 | "no blog" shown under "Pages / size" as well as "Features". Reproduced: when the AI emits the same exclusion under `features` and `pages`, the verifier keeps both. The rule-based exclusion (`classifyDecision` in `src/core/exclusions.ts`) only ever returns `features` or `platform`, so the wrong decision comes from the AI output (and the rule point is dropped as "covered"). | **Deferred** | Not fixed: it needs either a prompt change (`api/_lib/prompt.ts`) or a decision re-mapping in the verifier, which is not low-risk. The strip no longer counts it as an unclear Pages decision, and the Excluded tile now shows 2. Suggested follow-up: tell the model that exclusions use `features` (or `platform`), and/or de-duplicate identical excluded quotes across decisions. |
| 4 | "0 questions ready" while Missing items remain after a reply. | **Fixed** | `SummaryStrip`: when there are no questions and Missing > 0, shows "N decisions still open". `QuestionsView` empty state (new optional `openDecisionCount` prop, passed from `App.tsx`) names the open decisions instead of "priority items are either confirmed or not checked". |

## Claims checked and found accurate
- Usability #1: the sample reply was hardcoded and out of range for 5 questions (confirmed in `docs/audit/_judge/adversarial.json`, `pii-after`, which lists 5 questions).
- Technical #1: strip vs cards mismatch reproduced (see row 2).

## Not a bug / left as is
- Usability #4 "Vague 3 overlaps Unclear 3": Vague counts flagged vague terms in the original text, not points, so it is not a subset of a tile. Its meaning is not labelled on screen. Deferred as copy work, not a logic bug.
- Usability #8 "How it works" repeated in the header, body and footer: marketing copy, out of scope for this brief.

## Tests added
- `src/core/fixUi4.regression.test.ts`: sample reply for 5 questions, fallback to `a`, skipping free-text questions, empty list; sample parses with no unresolved codes; tile counts for the blog case (2 excluded, 0 unclear, 3 confirmed, 6 missing); hedged/conflict count as unclear; superseded points ignored.
- `src/components/fixUi4.regression.test.tsx`: not-understood vs all-answered message; strip "N decisions still open" vs "N questions ready"; Excluded tile shown/hidden; QuestionsView open-decisions copy.

## Verification
- `npx vitest run`: 50 files, 574 tests pass (includes the new files).
- `npm run lint`: no new warnings (15 before and after, all pre-existing).
- `npx tsc -b`: passes.
- `npm run build`: passes.
- `npm test` also rewrites `CHANGES.md`, `README.md`, `docs/SUBMISSION.md` and `eval/study-d-comparison.md`; these were reverted with `git checkout` and are not part of this change.
