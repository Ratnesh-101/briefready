# Accessibility scan — 2026-12-14

Automated axe-core scan of the deployed BriefReady site on 2026-12-14. The scan used Microsoft Edge 159.0.4402.55 with axe-core 4.14.1 and the WCAG 2.0/2.1 A/AA plus axe best-practice rules.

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

The scan script and raw axe output were not checked into this repository, so the run is not independently reproducible from this report alone. The 18 incomplete axe checks across these runs need manual review; this report does not count them as passes. This scan does not certify screen-reader behavior, keyboard operation of every interaction, Safari on a physical iPhone, or unvisited states such as an open estimate drawer and tour dialogs. The physical iPhone test is still pending.
