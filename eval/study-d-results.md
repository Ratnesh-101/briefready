# BriefReady Study D Evaluation Results

Generated on 2026-12-11 (2026-12-11T12:47:54.315Z).

- **Model:** `gpt-6-luna`
- **Passes (`OPENAI_PASSES`):** 2
- **STUDY_D_RUNS:** 3
- **Concurrency:** 2
- **Stimuli:** 20 (`eval/stimuli.json`)
- **Total runs:** 60
- **Failed runs (API error/timeout/unparseable):** 0/60
- **Invented Confirmed (total across all runs, target 0):** **0**

## Summary Across Runs (Mean and Range)

| Metric | Per-Run Total Mean | Per-Run Total Range | Per-Request Mean (across runs) | Per-Request Run-Mean Range | Per-Item Min–Max |
| --- | ---: | ---: | ---: | ---: | ---: |
| Invented Confirmed | 0.00 | 0 | 0.00 | 0.00 | 0 |
| Decisions Covered (of 9) | 180.00/180 | 180/180 | 9.00/9 | 9.00 | 9/9 |
| Client Questions Generated | 103.67 | 102–105 | 5.18 | 5.10–5.25 | 3–6 |
| Verifier Downgraded (Confirmed→Unclear) | 8.67 | 8–9 | 0.43 | 0.40–0.45 | 0–2 |
| Verifier Dropped | 0.00 | 0 | 0.00 | 0.00 | 0 |
| Downgraded + Dropped (Total) | 8.67 | 8–9 | 0.43 | 0.40–0.45 | 0–2 |
| Failed Runs | 0.00/20 | 0/20 | — | — | — |

## Per-Run Totals

| Run | Requests | Failed | Invented Confirmed | Decisions Covered | Breakdown (C / U / M / NC) | Questions | Downgraded | Dropped | Downgraded+Dropped |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Run #1 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 31 / 18 / 131 / 0 | 105 (mean 5.25) | 9 | 0 | 9 |
| Run #2 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 36 / 15 / 129 / 0 | 102 (mean 5.10) | 8 | 0 | 8 |
| Run #3 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 34 / 18 / 128 / 0 | 104 (mean 5.20) | 9 | 0 | 9 |
| **Mean** | 20 | 0.00 | 0.00 | 180.00/180 (9.00/9) | — | 103.67 (5.18/req) | 8.67 | 0.00 | 8.67 |
| **Range** | 20 | 0 | 0 | 180/180 | — | 102–105 | 8–9 | 0 | 8–9 |

## Per-Request Results (Mean, Range, and Per-Run Values)

| ID | Source | Type | Failed | Invented Confirmed (Mean, Range) | Decisions Covered /9 (Mean, Range; Runs) | Extracted C+U /9 (Mean, Range) | Questions (Mean, Range; Runs) | Downgraded (Mean, Range; Runs) | Dropped (Mean, Range; Runs) |
| --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- |
| R01 | J01 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.33 (3–4) | 5.00 (5; [5, 5, 5]) | 1.67 (1–2; [1, 2, 2]) | 0.00 (0; [0, 0, 0]) |
| R02 | J02 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 4.00 (4) | 5.00 (5; [5, 5, 5]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R03 | J03 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 4.00 (4) | 5.00 (5; [5, 5, 5]) | 1.00 (0–2; [2, 0, 1]) | 0.00 (0; [0, 0, 0]) |
| R04 | J04 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 4.00 (4) | 3.00 (3; [3, 3, 3]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R05 | J05 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 4.00 (4; [4, 4, 4]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R06 | J06 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (1–3) | 5.67 (5–6; [6, 6, 5]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R07 | J07 | web_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.67 (1–2) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R08 | J08 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 5.00 (5; [5, 5, 5]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R09 | J09 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 5.33 (5–6; [5, 5, 6]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R10 | J10 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.33 (1–2) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R11 | J11 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.33 (2–3) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R12 | J12 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R13 | J13 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.33 (1–2) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R14 | J14 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.67 (3–4) | 4.33 (4–5; [5, 4, 4]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R15 | J15 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 4.00 (4) | 4.00 (4; [4, 4, 4]) | 2.00 (2; [2, 2, 2]) | 0.00 (0; [0, 0, 0]) |
| R16 | J16 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R17 | J17 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R18 | J18 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R19 | J19 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 4.00 (4; [4, 4, 4]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R20 | J20 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (1–3) | 5.33 (4–6; [6, 4, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |

## Study D Decision Mapping

BriefReady's `CHECKLIST_DECISIONS` (`src/core/checklist.ts`) tracks 10 fixed website decisions. All 9 Study D decisions map 1-to-1 to existing checklist IDs (`design_style` is BriefReady's 10th decision and is excluded from the `/9` Study D coverage score). A decision counts as covered when BriefReady reports its checklist status as `confirmed`, `unclear`, or `missing` (`not_checked` does not count as covered).

| # | Study D Decision | BriefReady Decision ID | BriefReady Checklist Title |
| ---: | --- | --- | --- |
| 1 | Scope size | `pages` | Pages / size |
| 2 | Features | `features` | Features (e.g. orders, payments) |
| 3 | Deadline | `deadline` | Deadline |
| 4 | Budget | `budget` | Budget |
| 5 | Content provider | `content_provider` | Who provides the content |
| 6 | Revisions | `revisions` | Rounds of revisions |
| 7 | Hosting / domain | `hosting_domain` | Hosting and domain |
| 8 | Maintenance | `maintenance` | Maintenance after launch |
| 9 | Payment terms | `payment_terms` | Payment terms |

## Verifier Downgrades, Drops, and Run Failures

| ID | Run | Status | Downgraded Points (Reasons) | Dropped Points (Reasons) | Invented Confirmed |
| --- | ---: | --- | --- | --- | --- |
| R01 | #1 | ok | design_style="fast, modern UI" (vague style words) | — | 0 |
| R01 | #2 | ok | design_style="fast, modern UI" (vague style words); deadline="timeline" (no concrete date given) | — | 0 |
| R01 | #3 | ok | deadline="timeline" (no concrete date given); design_style="fast, modern UI" (vague style words) | — | 0 |
| R02 | #1 | ok | deadline="timeline" (no concrete date given) | — | 0 |
| R02 | #2 | ok | deadline="timeline" (no concrete date given) | — | 0 |
| R02 | #3 | ok | deadline="timeline" (no concrete date given) | — | 0 |
| R03 | #1 | ok | features="e-commerce or booking" (hedged wording); deadline="milestone timeline" (no concrete date given) | — | 0 |
| R03 | #3 | ok | deadline="milestone timeline" (no concrete date given) | — | 0 |
| R04 | #1 | ok | design_style="clean, professional" (vague style words) | — | 0 |
| R04 | #2 | ok | design_style="clean, professional" (vague style words) | — | 0 |
| R04 | #3 | ok | design_style="clean, professional" (vague style words) | — | 0 |
| R09 | #1 | ok | design_style="clean, professional corporate website" (vague style words) | — | 0 |
| R09 | #2 | ok | design_style="clean, professional corporate" (vague style words) | — | 0 |
| R09 | #3 | ok | design_style="clean, professional corporate" (vague style words) | — | 0 |
| R14 | #1 | ok | design_style="professional" (vague style words) | — | 0 |
| R14 | #2 | ok | design_style="professional" (vague style words) | — | 0 |
| R14 | #3 | ok | design_style="professional" (vague style words) | — | 0 |
| R15 | #1 | ok | design_style="modern and clean" (vague style words); budget="fixed quote" (no amount given) | — | 0 |
| R15 | #2 | ok | design_style="modern and clean" (vague style words); budget="fixed quote" (no amount given) | — | 0 |
| R15 | #3 | ok | design_style="modern and clean" (vague style words); budget="fixed quote" (no amount given) | — | 0 |
