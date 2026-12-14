# Accessibility scan — 2026-12-14

Automated axe-core scan of the deployed BriefReady build `2216d73` on 2026-12-14 16:03 UTC. The scan used Microsoft Edge 159.0.4402.55 with axe-core 4.14.1 and the WCAG 2.0/2.1 A/AA plus axe best-practice rules.

| Viewport | Theme | State | axe violations | Passed rules | Incomplete rules |
| --- | --- | --- | ---: | ---: | ---: |
| 1440 × 844 | Light | Landing | 0 | 43 | 2 |
| 1440 × 844 | Light | Saved results | 0 | 46 | 3 |
| 1440 × 844 | Dark | Landing | 0 | 43 | 2 |
| 1440 × 844 | Dark | Saved results | 0 | 46 | 3 |
| 390 × 844 | Light | Landing | 0 | 43 | 2 |
| 390 × 844 | Light | Saved results | 0 | 45 | 2 |
| 390 × 844 | Dark | Landing | 0 | 43 | 2 |
| 390 × 844 | Dark | Saved results | 0 | 45 | 2 |

**Result:** 0 automated violations across all 8 viewport/theme/state combinations. The saved-results state was loaded from a temporary local browser-QA fixture (not included in this repository); analysis requests were blocked during the scan. Theme and viewport were checked after the application hydrated.

The scan is reproducible with `qa/accessibility/scan.mjs`; its generic saved-results fixture is `qa/accessibility/saved-state.json`, and the raw output is `qa/accessibility/results.json`. Install the pinned development dependencies, run `npx playwright install chromium` (or set `A11Y_BROWSER_PATH` to Edge/Chrome), then run `npm run qa:accessibility`. `A11Y_SITE_URL` selects a deployed or local site and `A11Y_OUTPUT` changes the output path. The script verifies the requested theme and that saved results actually rendered before collecting axe output. It blocks analysis API requests and covers 8 viewport/theme/state combinations. `npm run qa:keyboard` runs focused keyboard smoke checks for the estimate preset, stale-edit choices and **File under** select. `npm run qa:screenshots -- <site-url> <output-directory>` replays the saved browser fixture and retakes all 10 submission screenshots; the script exits nonzero when a walkthrough assertion fails.
The keyboard smoke check on the same deployment passed all three controls: ArrowDown changes the landing preset, Tab moves from **Keep mine** to **Use reply**, and arrow keys change the **File under** selection. Raw results are in `qa/accessibility/keyboard-results.json`; the screenshot walkthrough assertions are in `qa/accessibility/screenshot-results.txt`.

The 18 incomplete axe checks across these runs need manual review; this report does not count them as passes. The scan does not certify screen-reader behavior, keyboard operation of every interaction, Safari on a physical iPhone, or unvisited states such as an open estimate drawer and tour dialogs. The physical iPhone test is still pending.
