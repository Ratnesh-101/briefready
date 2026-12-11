# Fix lane ui3 - UI findings

Branch `fix-ui3`, uncommitted. Checks: `npm test` (47 files, 545 tests pass), `npm run lint` (exit 0, same 15 warnings as before), `npx tsc -b` (exit 0), `npm run build` (exit 0). No existing tests were edited; new tests are `src/styles/tokens.contrast.test.ts` and `src/components/layout/ui3Fixes.regression.test.tsx`.

## Findings

1. **axe color-contrast, light theme (10 violations) - fixed.** Computed WCAG ratios for every token pair in `tokens.css`. The original palette passed on the page background but failed on tinted surfaces and under opacity:
   - light `--text-subtle` `#71717A` -> `#6B6B75` (was 4.32-4.41 on brand-soft, excluded-bg, missing-bg, hedged-bg; now >= 4.71).
   - light `--unclear-text` `#B45309` -> `#A8500A` (was 4.49 on brand-soft; now >= 4.92).
   - `.point-card-superseded` used `opacity` (0.78 and, as the effective later rule, 0.68), which dimmed the text to about 3.4-4.3:1. Replaced with `color: var(--text-muted)` and no opacity (both duplicate rules in `workspace.css`).
   - Dark theme already passed every pair; unchanged.
   - Not reproduced in a browser: I did not run axe against the live site, so the count of 10 is not re-measured. The token and opacity cases that fail by calculation are fixed.
   - Not changed: the `.masked-chip-remove` X icon (opacity 0.8) is an SVG, not text.

2. **Empty submit shows nothing - fixed.** `RequestInput.tsx` disabled "Analyse message" when empty, so `validateRequestInput`'s message never showed. The button is now enabled whenever not loading; clicking it runs the existing validation, and the message appears through the `error` prop (`role="alert"`). Ctrl/Cmd+Enter still requires text.

3. **No visible "New request" after a result - fixed.** The compact request card now has a "New request" button next to "Edit request". It calls `analysis.handleClear`, the same reset as the prompt's Clear (clears request, results and saved draft). It has no confirmation step.

4. **Mobile Questions/Reply discoverability - partly fixed.** The sticky action read "Apply reply" on the Questions tab even when the reply box was empty (it only focused the box). `getMobileActionLabel` (new file `src/components/layout/mobileActionLabel.ts`) now reads "Paste client reply" when empty and "Apply reply" when filled. Deferred: moving the reply box above the question list, which is a layout change.

5. **Demo tour reply copy and slow live call - fixed.** Step 7 claimed "parses all 6 clean answers" as a fixed fact; it now says the reply answers the numbered questions it can read and leaves the rest open, with nothing guessed. The live-call timeout for the demo (`DEMO_LIVE_TIMEOUT_MS`) went from 8 s to 4 s, so the recorded response takes over sooner. Trade-off: a live answer that takes 4-8 s will now use the recorded response; adjust if that is too eager.

6. **Non-removable `[pan]` / `[phone]` badges - fixed by explanation.** These come from the regex masks in `src/core/mask.ts`, which do not track spans for the preview, so they cannot be unmasked by a click. `PreviewBox` now shows: "Automatic masks such as [pan] or [phone] cannot be clicked off here. To restore one, edit the text below." The note is shown only when such items exist. Deferred: making them removable needs span tracking in the mask pipeline (core, other lane). Also deferred (core lane): `PAN_REGEX` is case-insensitive, so words like `batch2026a` are masked as `[pan]`.
