# Round 3 measurements (prebuild, 16 Dec 2026)

## Improvement 1: project-type templates
- Dev labels (eval/r3/type-labels.json, from the existing Study D stimulus labels; the classifier author saw them, so this is partly tuned): type correct **20/20** on both recorded run files. Website-only questions (pages, hosting, ordering) on non-website requests: **0 of 21 runs** in each run file.
- Fresh requests (12 synthetic, AI-written and AI-labelled, never shown to the coding agent): type correct **10/12 (83%)**. Misses: F09 (mobile app called website), F12 (design/branding called website). Not tuned on; these are the honest figure.
- Acceptance target in the plan: >=18/20 on the Study D labels: met (20/20, tuned). Fresh set is the headline.

## Improvement 2: free-text and Hinglish replies (40 frozen replies, FIRST run, before any diagnosis; the replies were AI-drafted and are not human-reviewed)
- Plain code parser only (no AI): 33/131 answers correct = 25.2% (English prose 0/44, mixed 31/47, Hinglish 2/40); 3 wrong options.
- With AI proposals checked by the code verifier (gpt-6-luna, one call per reply): 114/131 = 87.0% (English prose 36/44, mixed 41/47, Hinglish 37/40); 0 wrong options.
- Not met in this first run: answers applied that were not expected = 4 (target <= 1 wrong); harness reported 118 "ungrounded" and 33 "dropped" (target 0 each). Whether the last two are real or a harness counting problem is being checked; files: replies-live-FIRST-RUN.json, replies-offline-FIRST-RUN.json.
- After the first run the replies were used to diagnose failures, so later numbers on this set are no longer held out.

### Reply runs after the first (replies already used for diagnosis, so NOT held out any more)
- Run 2 (after the number-splitting and Hinglish-conditional fixes, sentence-level drop metric): 113/131 = 86.3%; wrong options 0; unexpected answers 0 (3 free-text deadlines counted separately); ungrounded 0; "dropped" 29 sentences (metric too strict: see below).
- Run 3 (word-level drop metric): 113/131 = 86.3% (English 35/44, mixed 41/47, Hinglish 37/40); wrong 0; ungrounded 0; 28 sentences / 44 words not shown. Inspection found two kinds: answer tokens or text consumed by applied answers (and tokens listed under 'Still open') that the harness did not count, and at least one real drop ("2 branches ... 3 staff" vanishing from the leftovers). An Opus agent is separating them; fixes will be listed in the WORKLOG.
- Target status at this point: >=80% correct: met (86.3%); <=1 wrong option: met (0); 0 ungrounded: met (0); 0 silently dropped: NOT met yet.
- Plain code parser only: 25.2%.
- Run 4 (after Opus fixed 10 real drops and 34 harness flaws; same 40 replies, now in-sample): 114/131 = 87.0% (English 36/44, mixed 41/47, Hinglish 37/40); wrong options 0; unexpected answers 0 (3 free-text deadlines applied, counted separately); applied without a grounded quote 0; sentences dropped 0; words dropped 0. All four plan targets met on this run. Caveats to state in the docs: the replies are AI-drafted and not human-reviewed; the drop metric was redefined after run 1; the set was used for diagnosis after run 1, so run 1 (87.0% correct before any fix, 0 wrong options) is the cleaner figure; one model (gpt-6-luna), one run each.

## Improvement 3: scope pack (checked in Edge on a local build of the prebuild tree, bakery example)
- 1440 px and 390 px: Scope pack button present; pack opens with no horizontal scroll; shows version code (BR-9589), 'Pending approval', estimate toggle off by default (no estimate or rupee figure in the pack when off); no first/second-person words in the pack text; print layout (A4, print stylesheet) comes to 2 pages.
- APPROVE flow: a wrong code (APPROVE BR-0000) is rejected with a message and nothing is approved; the current code approves; after a brief edit the approval shows as stale. Desktop: all three checked. Phone: wrong and right code checked (reply box is in the Questions tab); the edit-then-stale step was only checked on desktop.
- Parity suite qa/scopePack.test.ts: all 20 Study D requests (pack lines equal brief lines, no person words, stable code); it found 12 real leaks, fixed in unit 17.
- Limits: approval is a mark kept in the browser (and a 'Mark approved locally' button exists), not a signature; the code is 4 hex digits (collisions possible); no real iPhone or Safari test.
- Screenshots: briefready-r3/pack-shots.
