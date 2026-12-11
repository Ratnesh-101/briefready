# BriefReady Study D Evaluation Results

Generated on 2026-12-11 (2026-12-11T06:38:04.762Z).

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
| Client Questions Generated | 106.33 | 106–107 | 5.32 | 5.30–5.35 | 3–6 |
| Verifier Downgraded (Confirmed→Unclear) | 16.00 | 13–19 | 0.80 | 0.65–0.95 | 0–6 |
| Verifier Dropped | 0.00 | 0 | 0.00 | 0.00 | 0 |
| Downgraded + Dropped (Total) | 16.00 | 13–19 | 0.80 | 0.65–0.95 | 0–6 |
| Failed Runs | 0.00/20 | 0/20 | — | — | — |

## Per-Run Totals

| Run | Requests | Failed | Invented Confirmed | Decisions Covered | Breakdown (C / U / M / NC) | Questions | Downgraded | Dropped | Downgraded+Dropped |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Run #1 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 30 / 18 / 132 / 0 | 106 (mean 5.30) | 19 | 0 | 19 |
| Run #2 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 31 / 17 / 132 / 0 | 106 (mean 5.30) | 13 | 0 | 13 |
| Run #3 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 29 / 17 / 134 / 0 | 107 (mean 5.35) | 16 | 0 | 16 |
| **Mean** | 20 | 0.00 | 0.00 | 180.00/180 (9.00/9) | — | 106.33 (5.32/req) | 16.00 | 0.00 | 16.00 |
| **Range** | 20 | 0 | 0 | 180/180 | — | 106–107 | 13–19 | 0 | 13–19 |

## Per-Request Results (Mean, Range, and Per-Run Values)

| ID | Source | Type | Failed | Invented Confirmed (Mean, Range) | Decisions Covered /9 (Mean, Range; Runs) | Extracted C+U /9 (Mean, Range) | Questions (Mean, Range; Runs) | Downgraded (Mean, Range; Runs) | Dropped (Mean, Range; Runs) |
| --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- |
| R01 | J01 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.33 (3–4) | 4.33 (4–5; [4, 4, 5]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R02 | J02 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 4.00 (4) | 5.00 (5; [5, 5, 5]) | 2.33 (2–3; [3, 2, 2]) | 0.00 (0; [0, 0, 0]) |
| R03 | J03 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.67 (3–4) | 5.00 (4–6; [5, 6, 4]) | 1.67 (0–3; [2, 0, 3]) | 0.00 (0; [0, 0, 0]) |
| R04 | J04 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.67 (3–4) | 4.00 (3–5; [4, 3, 5]) | 3.33 (1–6; [6, 1, 3]) | 0.00 (0; [0, 0, 0]) |
| R05 | J05 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 4.00 (4; [4, 4, 4]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R06 | J06 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R07 | J07 | web_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.33 (1–2) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R08 | J08 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 5.00 (5; [5, 5, 5]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R09 | J09 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 5.67 (5–6; [6, 5, 6]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R10 | J10 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.33 (1–2) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R11 | J11 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.33 (1–3) | 6.00 (6; [6, 6, 6]) | 0.67 (0–2; [0, 2, 0]) | 0.00 (0; [0, 0, 0]) |
| R12 | J12 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R13 | J13 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.33 (1–2) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R14 | J14 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.33 (3–4) | 4.67 (4–5; [4, 5, 5]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R15 | J15 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.67 (3–4) | 4.67 (4–5; [5, 5, 4]) | 4.00 (4; [4, 4, 4]) | 0.00 (0; [0, 0, 0]) |
| R16 | J16 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 6.00 (6; [6, 6, 6]) | 0.33 (0–1; [1, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R17 | J17 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R18 | J18 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.67 (1–2) | 6.00 (6; [6, 6, 6]) | 0.67 (0–1; [0, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R19 | J19 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.67 (3–4) | 4.00 (4; [4, 4, 4]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R20 | J20 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |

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
| R01 | #2 | ok | design_style="fast, modern UI" (vague style words) | — | 0 |
| R01 | #3 | ok | design_style="fast, modern UI" (vague style words) | — | 0 |
| R02 | #1 | ok | hosting_domain="domain" (two statements disagree); hosting_domain="moving it to my domain" (two statements disagree); design_style="responsive mock-ups" (vague style words) | — | 0 |
| R02 | #2 | ok | hosting_domain="moving it to my domain" (two statements disagree); hosting_domain="domain" (two statements disagree) | — | 0 |
| R02 | #3 | ok | hosting_domain="moving it to my domain" (two statements disagree); hosting_domain="domain" (two statements disagree) | — | 0 |
| R03 | #1 | ok | design_style="mobile-first" (two statements disagree); design_style="brand colours" (two statements disagree) | — | 0 |
| R03 | #3 | ok | design_style="mobile-first" (two statements disagree); features="e-commerce or booking" (hedged wording); design_style="brand colours" (two statements disagree) | — | 0 |
| R04 | #1 | ok | design_style="clean, professional" (vague style words); content_provider="300+ words" (two statements disagree); content_provider="scope" (two statements disagree); content_provider="benefits" (two statements disagree); content_provider="what makes us different" (two statements disagree); content_provider="a call to action" (two statements disagree) | — | 0 |
| R04 | #2 | ok | design_style="clean, professional" (vague style words) | — | 0 |
| R04 | #3 | ok | design_style="clean, professional" (vague style words); pages="one page per service" (two statements disagree); pages="300+ words" (two statements disagree) | — | 0 |
| R09 | #1 | ok | design_style="clean, professional corporate" (vague style words) | — | 0 |
| R09 | #2 | ok | design_style="clean, professional corporate" (vague style words) | — | 0 |
| R09 | #3 | ok | design_style="clean, professional corporate" (vague style words) | — | 0 |
| R11 | #2 | ok | content_provider="traditional Indian attire" (two statements disagree); content_provider="sarees" (two statements disagree) | — | 0 |
| R14 | #1 | ok | design_style="professional" (vague style words) | — | 0 |
| R14 | #2 | ok | design_style="professional" (vague style words) | — | 0 |
| R14 | #3 | ok | design_style="professional" (vague style words) | — | 0 |
| R15 | #1 | ok | design_style="modern and clean" (vague style words); design_style="blue" (two statements disagree); budget="fixed quote" (no amount given); design_style="colour and mono" (two statements disagree) | — | 0 |
| R15 | #2 | ok | design_style="modern and clean" (vague style words); budget="fixed quote" (no amount given); design_style="colour and mono" (two statements disagree); design_style="blue" (two statements disagree) | — | 0 |
| R15 | #3 | ok | design_style="modern and clean" (vague style words); design_style="colour and mono" (two statements disagree); design_style="blue" (two statements disagree); budget="fixed quote" (no amount given) | — | 0 |
| R16 | #1 | ok | content_provider="video" (value goes beyond the quote) | — | 0 |
| R18 | #2 | ok | design_style="simple" (vague style words) | — | 0 |
| R18 | #3 | ok | design_style="simple" (vague style words) | — | 0 |
