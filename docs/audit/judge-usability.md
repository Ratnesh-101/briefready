# Usability judge report (fresh sessions, build 336a41c, 2026-12-11)

Method: read docs/audit/_judge/*.json (5 personas), src/components, README. No browser. Axe: 0 violations in all personas. Console errors: none. overflowX: false at every recorded step on phone, Safari-iPhone and desktop.

## Score: 7.5 / 10

First impression is strong: a single clear headline, one-sentence promise, a paste box, four one-click examples and a "Watch a 60-second demo" link. Empty and too-short states give plain-language errors ("Please paste a client request or choose an example first." / "Add a bit more detail (at least 15 characters)" plus a live "4 chars" counter). Axe is clean. The PII preview ("What will be sent: [email] [phone] Name: Priya Sharma / Address: ...") is an unusually good trust moment. Points are lost for a confusing sample-reply flow, number contradictions in the results strip, a mislabelled brief row, unproven tour and mobile reply steps, and a few redundant or odd copy bits.

## Problems (evidence, severity, fix)

1. HIGH - The "Try a sample reply" path shows an error on the hero demo.
   - Evidence: src/components/ReplyBox.tsx:17 and src/App.tsx:44 use "1b 2b 3a 4b 5b 6b". The questions list has 5 questions (desktop-light `results`). The `reply-v2` step then shows "Not understood: "6b". These stay open; nothing is guessed." and "Still open, not guessed | "6b" | question number out of range". The same step also says "All open questions have been answered." and "Applied 5 answers, 1 still open".
   - Impact: the one reply flow every judge will click ends with a red-looking failure and a self-contradicting status. Honest "nothing is guessed" behaviour is good, but it is the wrong thing to show first.
   - Fix: make the sample reply match the number of questions generated (build it from `questions.length`), or drop "6b". Keep a separate "try a bad code" example if you want to show the guard. Reword the closing line to "All questions answered" only when there are zero open codes.

2. HIGH - Phone and Safari-iPhone recordings never complete the core workflow.
   - Evidence: phone-dark and safari-iphone both end with `reply` -> "Locator.fill: Timeout 30000ms ... textbox name /repl/". On mobile the results page shows tabs "Message | Review | Brief | Questions", so the reply box is probably on a tab the script never opened. I cannot tell from the text whether a real user finds it. Mobile `copy` step also shows "Copied | Copied" (duplicate toasts and a button label, safari-iphone).
   - Impact: unproven that a phone judge can reach "Apply reply" and v2. The mobile action bar says "Send questions"; check that the reply box is reachable from there.
   - Fix: after Send/Copy questions on mobile, auto-switch to a "Reply" step or show a visible "Paste their reply" button in MobileActionBar. Add a Playwright step that opens the Questions tab and fills the reply. De-duplicate the toast and the live-region announcement.

3. MED - Adversarial persona: 3 of 8 steps (hinglish, injection, huge) failed to run, and the Gym (Hinglish) example is not shown as a result anywhere.
   - Evidence: adversarial.json, steps "hinglish", "injection", "huge" all error with "waiting for button /Send|Analy/" after the `pii-after` step left the app on the results screen with no "New request" click. This is probably a script bug rather than an app bug, but there is no evidence in the recordings for Hinglish, long text or injection behaviour. Unverified is not "pass".
   - Fix: re-record with a "New request" click between steps.

4. MED - Result tile counts are not self-explanatory or stable.
   - Evidence: the summary tiles read "Confirmed 2 | Unclear 3 | Missing 5 | Vague 3" while the legend has Confirmed, Unclear, Hedged, Conflict, Excluded, Missing, Vague term. "Vague 3" overlaps "Unclear 3" (it is a subset or a different cut) and Hedged/Excluded have no tile. The same bakery example gives Confirmed 2 / Unclear 3 / Missing 5 (desktop), Confirmed 1 / Unclear 4 / Missing 5 with 6 questions (phone), Confirmed 2 / Unclear 4 / Missing 4 with 5 questions (Safari). A judge on two devices sees different numbers for the "same" demo. The AI is non-deterministic, but the first-run tour will be compared against the README.
   - Fix: tooltip or one line under the tiles ("Vague = flagged words inside Unclear"). Make example inputs deterministic by using a recorded fallback for the four chips (the tour already has a "recorded" note path) or cache the results.

5. MED - Wrong category label on a verified brief row.
   - Evidence: adversarial `pii-after`: "no blog" appears as "Features (e.g. orders, payments) | Excluded | blog" AND "Pages / size | Excluded | blog". "Pages / size" is not what "no blog" excludes. Also "Pages / size | Missing | Ask -> Q3" disappears in that case, so the user is never asked about page count.
   - Fix: only attach an exclusion to the best-matching category, or de-dupe by quote. The "Change label" control exists, which helps, but a first-time judge will read this as a bug.

6. MED - Tour proof stops at step 3 of 8.
   - Evidence: tour-desktop.json has tour0 (Step 1 of 8), tour1 (Step 2), tour2 (Step 3, "Analysing...", Next button disabled with label "Analysing..."), and `timings` is {}. Steps 4-8 are not recorded, so I cannot confirm the demo completes in 60 seconds or ends cleanly. Live analysis takes 5.6-7.3 s on the other personas, so the tour depends on a network call (the code has a "recorded fallback" note, DemoTour.tsx:484). A tour that stalls on a cold, rate-limited API is the worst first impression.
   - Fix: run the tour entirely on recorded data (no live call) and say so; add a visible progress cue during the 6-7 s wait; record all 8 steps.

7. LOW - "Your estimate" (private scope estimate) is just a button in the summary strip and the "Your terms" section is empty-looking in text ("Your terms | Message to the client"). A judge may not discover the headline "private estimate" feature. Fix: one-line caption, or surface it in the tour.

8. LOW - Redundant/odd copy. "How it works" appears three times on the landing page (header link, a section heading, footer link) and the privacy sentence repeats in the page body and the footer. "No follow-up questions generated (priority items are either confirmed or not checked)" is shown under v2 while 2 items are still Missing: jargon ("not checked") and contradictory with "Missing 2". "0 questions ready" with Missing 2 reads the same way. Fix: "Nothing left to ask about the priority items. 2 optional points (maintenance, payment terms) are still missing."

9. LOW - Keyboard and accessibility positives, with caveats. Skip link present on every page; tabs use role="tab" with aria-selected (ResultsLayout.tsx:111); status messages use role="status"; focus-visible rules exist. Gaps: several controls have min-height 30-36 px (components.css:7, 110, 248, 356, 507), only raised to 44 px inside the mobile media block (lines 392-402, 573-575), so desktop and tablet-width touch targets are small. "Ctrl/⌘ ↵" shortcut hint is hidden on phone (good).

10. INFO - Dark mode and Safari: no contrast or layout failures in axe for phone-dark; Safari-iPhone shows the same text and no overflow. I could not see pixels, so a visual dark-mode check (chips, evidence quotes) is unverified.

## Top-5 fixes by score impact
1. Make the sample reply valid for the number of questions (no "6b" error) and fix the "All answered" / "1 still open" contradiction. (+0.5)
2. Prove and smooth the mobile path: reply box reachable after "Send questions", single toast, re-record phone and Safari through v2. (+0.5)
3. Make the demo tour and example chips deterministic and fully recorded (all 8 steps, no live-call stall, stable counts across devices). (+0.4)
4. Fix exclusion mapping ("no blog" under Pages / size) and clarify the Vague / Unclear / Hedged tiles. (+0.3)
5. Re-record adversarial steps (Hinglish, injection, huge) and surface "Your estimate" plus the v2 "Missing 2 but 0 questions" wording. (+0.2)
