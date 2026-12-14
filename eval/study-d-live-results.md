# BriefReady Study D Evaluation Results

Generated on 2026-12-14 (2026-12-14T13:37:12.517Z).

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
| Client Questions Generated | 140.00 | 139–142 | 7.00 | 6.95–7.10 | 3–9 |
| Verifier Downgraded (Confirmed→Unclear) | 40.67 | 35–44 | 2.03 | 1.75–2.20 | 0–9 |
| Verifier Dropped | 6.67 | 2–13 | 0.33 | 0.10–0.65 | 0–6 |
| Downgraded + Dropped (Total) | 47.33 | 40–56 | 2.37 | 2.00–2.80 | 0–10 |
| Failed Runs | 0.00/20 | 0/20 | — | — | — |

## Per-Run Totals

| Run | Requests | Failed | Invented Confirmed | Decisions Covered | Breakdown (C / U / M / NC) | Questions | Downgraded | Dropped | Downgraded+Dropped |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Run #1 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 28 / 8 / 144 / 0 | 142 (mean 7.10) | 35 | 5 | 40 |
| Run #2 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 28 / 8 / 144 / 0 | 139 (mean 6.95) | 44 | 2 | 46 |
| Run #3 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 29 / 9 / 142 / 0 | 139 (mean 6.95) | 43 | 13 | 56 |
| **Mean** | 20 | 0.00 | 0.00 | 180.00/180 (9.00/9) | — | 140.00 (7.00/req) | 40.67 | 6.67 | 47.33 |
| **Range** | 20 | 0 | 0 | 180/180 | — | 139–142 | 35–44 | 2–13 | 40–56 |

## Per-Request Results (Mean, Range, and Per-Run Values)

| ID | Source | Type | Failed | Invented Confirmed (Mean, Range) | Decisions Covered /9 (Mean, Range; Runs) | Extracted C+U /9 (Mean, Range) | Questions (Mean, Range; Runs) | Downgraded (Mean, Range; Runs) | Dropped (Mean, Range; Runs) |
| --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- |
| R01 | J01 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 8.00 (8; [8, 8, 8]) | 2.00 (2; [2, 2, 2]) | 0.00 (0; [0, 0, 0]) |
| R02 | J02 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 7.00 (7; [7, 7, 7]) | 0.33 (0–1; [0, 1, 0]) | 0.00 (0; [0, 0, 0]) |
| R03 | J03 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 8.00 (8; [8, 8, 8]) | 2.67 (1–4; [1, 4, 3]) | 0.00 (0; [0, 0, 0]) |
| R04 | J04 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 6.00 (6; [6, 6, 6]) | 2.00 (2; [2, 2, 2]) | 0.00 (0; [0, 0, 0]) |
| R05 | J05 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.67 (2–3) | 6.33 (6–7; [7, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R06 | J06 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 8.33 (8–9; [9, 8, 8]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R07 | J07 | web_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.67 (1–2) | 9.00 (9; [9, 9, 9]) | 8.33 (8–9; [8, 8, 9]) | 0.67 (0–1; [0, 1, 1]) |
| R08 | J08 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 8.00 (8; [8, 8, 8]) | 3.33 (3–4; [3, 3, 4]) | 0.00 (0; [0, 0, 0]) |
| R09 | J09 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 8.00 (8; [8, 8, 8]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R10 | J10 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.33 (1–2) | 8.67 (8–9; [9, 9, 8]) | 3.00 (2–5; [2, 2, 5]) | 1.67 (0–4; [1, 0, 4]) |
| R11 | J11 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 9.00 (9; [9, 9, 9]) | 0.00 (0; [0, 0, 0]) | 0.33 (0–1; [1, 0, 0]) |
| R12 | J12 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 5.00 (5; [5, 5, 5]) | 1.00 (1; [1, 1, 1]) | 1.00 (1; [1, 1, 1]) |
| R13 | J13 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 5.67 (5–6; [6, 5, 6]) | 0.00 (0; [0, 0, 0]) | 0.67 (0–1; [1, 0, 1]) |
| R14 | J14 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 3.00 (3; [3, 3, 3]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R15 | J15 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 6.00 (6; [6, 6, 6]) | 3.33 (2–5; [2, 5, 3]) | 0.33 (0–1; [1, 0, 0]) |
| R16 | J16 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 5.00 (5; [5, 5, 5]) | 1.67 (1–2; [1, 2, 2]) | 0.00 (0; [0, 0, 0]) |
| R17 | J17 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 9.00 (9; [9, 9, 9]) | 5.67 (5–6; [5, 6, 6]) | 0.00 (0; [0, 0, 0]) |
| R18 | J18 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 9.00 (9; [9, 9, 9]) | 2.67 (2–3; [3, 3, 2]) | 0.00 (0; [0, 0, 0]) |
| R19 | J19 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 6.00 (6; [6, 6, 6]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R20 | J20 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 0.00 (0) | 5.00 (5; [5, 5, 5]) | 1.67 (1–2; [2, 2, 1]) | 2.00 (0–6; [0, 0, 6]) |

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
| R01 | #1 | ok | features="fast" (vague wording); design_style="UI" (vague style words) | — | 0 |
| R01 | #2 | ok | features="fast" (vague wording); design_style="UI" (vague style words) | — | 0 |
| R01 | #3 | ok | features="fast" (vague wording); design_style="UI" (vague style words) | — | 0 |
| R02 | #2 | ok | other="timeline" (asked of you, not a requirement) | — | 0 |
| R03 | #1 | ok | content_provider="brand colours" (who provides the content is not stated) | — | 0 |
| R03 | #2 | ok | content_provider="brand colours" (who provides the content is not stated); features="e-commerce" (hedged wording); features="booking" (hedged wording); content_provider="product/service idea" (who provides the content is not stated) | — | 0 |
| R03 | #3 | ok | content_provider="brand colours" (who provides the content is not stated); features="e-commerce" (hedged wording); features="booking" (hedged wording) | — | 0 |
| R04 | #1 | ok | other="Responsive" (quality-only attribute, not a deliverable); design_style="clean, professional" (vague style words) | — | 0 |
| R04 | #2 | ok | design_style="clean, professional" (vague style words); other="Responsive" (quality-only attribute, not a deliverable) | — | 0 |
| R04 | #3 | ok | other="Responsive" (quality-only attribute, not a deliverable); design_style="clean, professional" (vague style words) | — | 0 |
| R07 | #1 | ok | other="business website" (asked of you, not a requirement); other="seasoned full-stack developer" (asked of you, not a requirement); other="native English speaker" (asked of you, not a requirement); other="responsive front end" (asked of you, not a requirement); other="back-end APIs" (asked of you, not a requirement); other="auth" (asked of you, not a requirement); other="database design" (asked of you, not a requirement); other="deployment guidance" (asked of you, not a requirement) | — | 0 |
| R07 | #2 | ok | other="business website" (asked of you, not a requirement); other="seasoned full-stack developer" (asked of you, not a requirement); other="native English speaker" (asked of you, not a requirement); other="responsive front end" (asked of you, not a requirement); other="back-end APIs" (asked of you, not a requirement); other="auth" (asked of you, not a requirement); other="database design" (asked of you, not a requirement); other="deployment guidance" (asked of you, not a requirement) | features="blog" [ai] (no evidence in the request) | 0 |
| R07 | #3 | ok | other="business website" (asked of you, not a requirement); other="seasoned full-stack developer" (asked of you, not a requirement); other="native English speaker" (asked of you, not a requirement); other="responsive front end" (asked of you, not a requirement); other="back-end APIs" (asked of you, not a requirement); other="auth" (asked of you, not a requirement); other="database design" (asked of you, not a requirement); features="Core features" (downgraded by verifier); features="blog" (hedged wording) | other="deployment guidance" [ai] (already listed under another decision) | 0 |
| R08 | #1 | ok | pages="About page" (no page count or page list given); other="clear" (quality-only attribute, not a deliverable); other="Responsive" (quality-only attribute, not a deliverable) | — | 0 |
| R08 | #2 | ok | pages="About page" (no page count or page list given); other="clear" (quality-only attribute, not a deliverable); other="Responsive" (quality-only attribute, not a deliverable) | — | 0 |
| R08 | #3 | ok | other="clear" (quality-only attribute, not a deliverable); platform="WordPress or Webflow" (hedged wording); other="Responsive" (quality-only attribute, not a deliverable); pages="About page" (no page count or page list given) | — | 0 |
| R09 | #1 | ok | design_style=", corporate" (vague style words) | — | 0 |
| R09 | #2 | ok | design_style="clean, professional" (vague style words) | — | 0 |
| R09 | #3 | ok | design_style=", corporate" (vague style words) | — | 0 |
| R10 | #1 | ok | other="responsive" (quality-only attribute, not a deliverable); other="accessible" (quality-only attribute, not a deliverable) | other="wireframes/mock-ups" [ai] (already listed under another decision) | 0 |
| R10 | #2 | ok | other="responsive" (quality-only attribute, not a deliverable); other="accessible" (quality-only attribute, not a deliverable) | — | 0 |
| R10 | #3 | ok | other="responsive" (quality-only attribute, not a deliverable); other="accessible build" (quality-only attribute, not a deliverable); design_style="visual identity" (downgraded by verifier); platform="WordPress, Webflow, Shopify or custom" (downgraded by verifier); pages="content structure" (no page count or page list given) | other="testing" [ai] (already listed under another decision); other="launch" [ai] (already listed under another decision); other="handover" [ai] (already listed under another decision); other="content structure" [ai] (already listed under another decision) | 0 |
| R11 | #1 | ok | — | other="traditional Indian attire" [ai] (already listed under another decision) | 0 |
| R12 | #1 | ok | features="feature set" (downgraded by verifier) | other="testing" [ai] (already listed under another decision) | 0 |
| R12 | #2 | ok | other="testing" (delivery step, not a product feature) | other="testing" [ai] (already listed under another decision) | 0 |
| R12 | #3 | ok | other="testing" (delivery step, not a product feature) | other="Play Store" [ai] (already listed under another decision) | 0 |
| R13 | #1 | ok | — | features="multipliers editable" [ai] (no evidence in the request) | 0 |
| R13 | #3 | ok | — | features="multipliers editable" [ai] (no evidence in the request) | 0 |
| R14 | #1 | ok | design_style="professional" (vague style words) | — | 0 |
| R14 | #2 | ok | design_style="professional" (vague style words) | — | 0 |
| R14 | #3 | ok | design_style="professional" (vague style words) | — | 0 |
| R15 | #1 | ok | design_style="modern and clean" (vague style words); revisions="revisions" (no number of revision rounds given) | deliverable="vector files" [ai] (no evidence in the request) | 0 |
| R15 | #2 | ok | design_style="modern" (vague style words); design_style="clean" (vague style words); deliverable="vector files" (value goes beyond the quote); design_style="memorable" (vague style words); revisions="revisions" (no number of revision rounds given) | — | 0 |
| R15 | #3 | ok | design_style="modern and clean" (vague style words); deliverable="vector files" (value goes beyond the quote); revisions="revisions" (no number of revision rounds given) | — | 0 |
| R16 | #1 | ok | other="UI/UX designer" (asked of you, not a requirement) | — | 0 |
| R16 | #2 | ok | other="UI/UX designer" (asked of you, not a requirement); content_provider="video" (value goes beyond the quote) | — | 0 |
| R16 | #3 | ok | other="UI/UX designer" (asked of you, not a requirement); content_provider="video" (value goes beyond the quote) | — | 0 |
| R17 | #1 | ok | other="clearly communicates our brand" (Goal, not a deliverable); other="builds trust" (Goal, not a deliverable); other="converts visitors into leads" (Goal, not a deliverable); design_style="visually appealing" (vague style words); features="fast" (vague wording) | — | 0 |
| R17 | #2 | ok | design_style="professional" (vague style words); other="communicates our brand" (Goal, not a deliverable); other="builds trust" (Goal, not a deliverable); other="converts visitors into leads" (Goal, not a deliverable); design_style="visually appealing" (vague style words); features="fast" (vague wording) | — | 0 |
| R17 | #3 | ok | other="clearly communicates our brand" (Goal, not a deliverable); other="builds trust" (Goal, not a deliverable); other="converts visitors into leads" (Goal, not a deliverable); design_style="visually appealing" (vague style words); features="fast" (vague wording); design_style="professional" (vague style words) | — | 0 |
| R18 | #1 | ok | design_style="simple" (vague style words); other="promote my new business" (Goal, not a deliverable); other="motorcycle touring holidays in central Italy" (Goal, not a deliverable) | — | 0 |
| R18 | #2 | ok | other="motorcycle touring holidays" (Goal, not a deliverable); other="promote my new business" (Goal, not a deliverable); design_style="simple" (vague style words) | — | 0 |
| R18 | #3 | ok | other="promote my new business offering motorcycle touring holidays in central Italy" (Goal, not a deliverable); design_style="simple" (vague style words) | — | 0 |
| R19 | #1 | ok | other="yet" (asked of you, not a requirement) | — | 0 |
| R19 | #2 | ok | other="yet" (asked of you, not a requirement) | — | 0 |
| R19 | #3 | ok | other="yet" (asked of you, not a requirement) | — | 0 |
| R20 | #1 | ok | other="remote" (asked of you, not a requirement); other="user interface/front-end designer" (asked of you, not a requirement) | — | 0 |
| R20 | #2 | ok | other="Remote" (asked of you, not a requirement); other="excellent user interface/front-end designer" (asked of you, not a requirement) | — | 0 |
| R20 | #3 | ok | other="Remote" (asked of you, not a requirement) | other="CSS" [ai] (already listed under another decision); other="HTML5" [ai] (already listed under another decision); other="JS" [ai] (already listed under another decision); other="jQuery" [ai] (already listed under another decision); other="Illustrator" [ai] (already listed under another decision); other="Dreamweaver" [ai] (already listed under another decision) | 0 |
