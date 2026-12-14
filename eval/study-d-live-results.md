# BriefReady Study D Evaluation Results

Generated on 2026-12-14 (2026-12-14T15:17:28.069Z).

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
| Client Questions Generated | 138.67 | 138–139 | 6.93 | 6.90–6.95 | 3–9 |
| Verifier Downgraded (Confirmed→Unclear) | 40.00 | 36–42 | 2.00 | 1.80–2.10 | 0–9 |
| Verifier Dropped | 7.33 | 4–12 | 0.37 | 0.20–0.60 | 0–6 |
| Downgraded + Dropped (Total) | 47.33 | 46–48 | 2.37 | 2.30–2.40 | 0–11 |
| Failed Runs | 0.00/20 | 0/20 | — | — | — |

## Per-Run Totals

| Run | Requests | Failed | Invented Confirmed | Breakdown (C / U / M / NC) | Questions | Downgraded | Dropped | Downgraded+Dropped |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Run #1 | 20 | 0 | 0 | 28 / 9 / 143 / 0 | 139 (mean 6.95) | 36 | 12 | 48 |
| Run #2 | 20 | 0 | 0 | 29 / 7 / 144 / 0 | 139 (mean 6.95) | 42 | 4 | 46 |
| Run #3 | 20 | 0 | 0 | 28 / 9 / 143 / 0 | 138 (mean 6.90) | 42 | 6 | 48 |
| **Mean** | 20 | 0.00 | 0.00 | — | 138.67 (6.93/req) | 40.00 | 7.33 | 47.33 |
| **Range** | 20 | 0 | 0 | — | 138–139 | 36–42 | 4–12 | 46–48 |

## Per-Request Results (Mean, Range, and Per-Run Values)

| ID | Source | Type | Failed | Invented Confirmed (Mean, Range) | Extracted C+U /9 (Mean, Range) | Questions (Mean, Range; Runs) | Downgraded (Mean, Range; Runs) | Dropped (Mean, Range; Runs) |
| --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- |
| R01 | J01 | website | 0/3 | 0.00 (0; total 0) | 2.00 (2) | 8.00 (8; [8, 8, 8]) | 2.00 (2; [2, 2, 2]) | 0.00 (0; [0, 0, 0]) |
| R02 | J02 | website | 0/3 | 0.00 (0; total 0) | 3.00 (3) | 7.00 (7; [7, 7, 7]) | 0.00 (0; [0, 0, 0]) | 0.33 (0–1; [0, 1, 0]) |
| R03 | J03 | website | 0/3 | 0.00 (0; total 0) | 3.00 (3) | 8.00 (8; [8, 8, 8]) | 3.00 (1–4; [1, 4, 4]) | 0.00 (0; [0, 0, 0]) |
| R04 | J04 | website | 0/3 | 0.00 (0; total 0) | 3.00 (3) | 6.00 (6; [6, 6, 6]) | 2.33 (2–3; [2, 2, 3]) | 2.33 (0–6; [6, 1, 0]) |
| R05 | J05 | website | 0/3 | 0.00 (0; total 0) | 3.00 (3) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R06 | J06 | website | 0/3 | 0.00 (0; total 0) | 1.00 (1) | 8.00 (8; [8, 8, 8]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R07 | J07 | web_app | 0/3 | 0.00 (0; total 0) | 2.00 (2) | 9.00 (9; [9, 9, 9]) | 9.00 (9; [9, 9, 9]) | 1.00 (0–2; [1, 0, 2]) |
| R08 | J08 | website | 0/3 | 0.00 (0; total 0) | 2.00 (2) | 8.00 (8; [8, 8, 8]) | 4.00 (4; [4, 4, 4]) | 0.00 (0; [0, 0, 0]) |
| R09 | J09 | website | 0/3 | 0.00 (0; total 0) | 2.00 (2) | 8.00 (8; [8, 8, 8]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R10 | J10 | website | 0/3 | 0.00 (0; total 0) | 1.00 (1) | 9.00 (9; [9, 9, 9]) | 2.00 (2; [2, 2, 2]) | 0.67 (0–1; [0, 1, 1]) |
| R11 | J11 | website | 0/3 | 0.00 (0; total 0) | 1.00 (1) | 8.67 (8–9; [9, 9, 8]) | 0.00 (0; [0, 0, 0]) | 0.67 (0–2; [0, 0, 2]) |
| R12 | J12 | mobile_app | 0/3 | 0.00 (0; total 0) | 1.00 (1) | 5.00 (5; [5, 5, 5]) | 0.67 (0–1; [0, 1, 1]) | 1.00 (1; [1, 1, 1]) |
| R13 | J13 | mobile_app | 0/3 | 0.00 (0; total 0) | 1.00 (1) | 5.00 (5; [5, 5, 5]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R14 | J14 | mobile_app | 0/3 | 0.00 (0; total 0) | 3.00 (3) | 3.00 (3; [3, 3, 3]) | 1.67 (1–2; [2, 2, 1]) | 0.00 (0; [0, 0, 0]) |
| R15 | J15 | design | 0/3 | 0.00 (0; total 0) | 1.67 (1–2) | 6.00 (6; [6, 6, 6]) | 2.33 (2–3; [2, 2, 3]) | 0.00 (0; [0, 0, 0]) |
| R16 | J16 | design | 0/3 | 0.00 (0; total 0) | 2.00 (2) | 5.00 (5; [5, 5, 5]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R17 | J17 | website | 0/3 | 0.00 (0; total 0) | 1.00 (1) | 9.00 (9; [9, 9, 9]) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) |
| R18 | J18 | website | 0/3 | 0.00 (0; total 0) | 1.00 (1) | 9.00 (9; [9, 9, 9]) | 2.33 (2–3; [2, 3, 2]) | 0.00 (0; [0, 0, 0]) |
| R19 | J19 | website | 0/3 | 0.00 (0; total 0) | 3.00 (3) | 6.00 (6; [6, 6, 6]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R20 | J20 | design | 0/3 | 0.00 (0; total 0) | 0.00 (0) | 5.00 (5; [5, 5, 5]) | 1.67 (1–2; [1, 2, 2]) | 1.33 (0–4; [4, 0, 0]) |

## Study D Decision Mapping

BriefReady's `CHECKLIST_DECISIONS` (`src/core/checklist.ts`) tracks 10 decisions. All 9 Study D decisions map 1-to-1 to checklist IDs; `design_style` is an extra checklist category outside the Study D measures. The tables below report extracted Confirmed + Unclear points and per-status counts, rather than a fixed-schema coverage score.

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
| R02 | #2 | ok | — | other="testing" [ai] (already listed under another decision) | 0 |
| R03 | #1 | ok | content_provider="brand colours" (who provides the content is not stated) | — | 0 |
| R03 | #2 | ok | content_provider="brand colours" (who provides the content is not stated); features="e-commerce" (hedged wording); features="booking" (hedged wording); content_provider="product/service idea" (who provides the content is not stated) | — | 0 |
| R03 | #3 | ok | content_provider="brand colours" (who provides the content is not stated); features="e-commerce" (hedged wording); features="booking" (hedged wording); content_provider="product/service idea" (who provides the content is not stated) | — | 0 |
| R04 | #1 | ok | design_style="clean, professional" (vague style words); other="Responsive" (quality-only attribute, not a deliverable) | other="business information" [ai] (already listed under another decision); other="services" [ai] (already listed under another decision); other="scope" [ai] (already listed under another decision); other="benefits" [ai] (already listed under another decision); other="what makes us different" [ai] (already listed under another decision); other="a call to action" [ai] (already listed under another decision) | 0 |
| R04 | #2 | ok | other="responsive" (quality-only attribute, not a deliverable); design_style="clean, professional" (vague style words) | other="300+ words" [ai] (already listed under another decision) | 0 |
| R04 | #3 | ok | design_style="clean" (vague style words); design_style="professional" (vague style words); other="Responsive" (quality-only attribute, not a deliverable) | — | 0 |
| R07 | #1 | ok | other="new business website" (asked of you, not a requirement); other="seasoned full-stack developer" (asked of you, not a requirement); other="native English speaker" (asked of you, not a requirement); other="responsive front end" (asked of you, not a requirement); other="back-end APIs" (asked of you, not a requirement); other="auth" (asked of you, not a requirement); other="database design" (asked of you, not a requirement); features="core features" (downgraded by verifier); features="blog" (hedged wording) | other="deployment guidance" [ai] (already listed under another decision) | 0 |
| R07 | #2 | ok | other="business website" (asked of you, not a requirement); other="seasoned full-stack developer" (asked of you, not a requirement); other="native English speaker" (asked of you, not a requirement); other="responsive front end" (asked of you, not a requirement); other="back-end APIs" (asked of you, not a requirement); other="auth" (asked of you, not a requirement); other="database design" (asked of you, not a requirement); other="deployment guidance" (asked of you, not a requirement); other="concept to launch" (asked of you, not a requirement) | — | 0 |
| R07 | #3 | ok | other="business website" (asked of you, not a requirement); other="seasoned full-stack developer" (asked of you, not a requirement); other="native English speaker" (asked of you, not a requirement); other="responsive front end" (asked of you, not a requirement); other="back-end APIs" (asked of you, not a requirement); other="auth" (asked of you, not a requirement); features="blog" (hedged wording); features="gated user area" (hedged wording); features="Core features" (downgraded by verifier) | other="database design" [ai] (already listed under another decision); other="deployment guidance" [ai] (already listed under another decision) | 0 |
| R08 | #1 | ok | other="clear" (quality-only attribute, not a deliverable); platform="WordPress or Webflow" (hedged wording); other="Responsive" (quality-only attribute, not a deliverable); pages="About page" (no page count or page list given) | — | 0 |
| R08 | #2 | ok | other="clear" (quality-only attribute, not a deliverable); platform="WordPress or Webflow" (hedged wording); other="Responsive" (quality-only attribute, not a deliverable); pages="About page" (no page count or page list given) | — | 0 |
| R08 | #3 | ok | other="clear" (quality-only attribute, not a deliverable); platform="WordPress or Webflow" (hedged wording); other="Responsive" (quality-only attribute, not a deliverable); pages="About page" (no page count or page list given) | — | 0 |
| R09 | #1 | ok | design_style="clean, professional" (vague style words) | — | 0 |
| R09 | #2 | ok | design_style="clean, professional" (vague style words) | — | 0 |
| R09 | #3 | ok | design_style="clean, professional" (vague style words) | — | 0 |
| R10 | #1 | ok | other="responsive" (quality-only attribute, not a deliverable); other="accessible" (quality-only attribute, not a deliverable) | — | 0 |
| R10 | #2 | ok | other="responsive" (quality-only attribute, not a deliverable); other="accessible" (quality-only attribute, not a deliverable) | other="wireframes/mock-ups" [ai] (already listed under another decision) | 0 |
| R10 | #3 | ok | other="responsive" (quality-only attribute, not a deliverable); other="accessible build" (quality-only attribute, not a deliverable) | other="handover" [ai] (already listed under another decision) | 0 |
| R11 | #3 | ok | — | platform="Platform" [ai] (no evidence in the request); features="payment gateway" [ai] (no evidence in the request) | 0 |
| R12 | #1 | ok | — | other="backend choice" [ai] (already listed under another decision) | 0 |
| R12 | #2 | ok | features="feature set" (downgraded by verifier) | other="testing" [ai] (already listed under another decision) | 0 |
| R12 | #3 | ok | features="feature set" (downgraded by verifier) | other="testing" [ai] (already listed under another decision) | 0 |
| R14 | #1 | ok | design_style="professional" (vague style words); features="quote request" (value goes beyond the quote) | — | 0 |
| R14 | #2 | ok | design_style="professional" (vague style words); features="quote request" (value goes beyond the quote) | — | 0 |
| R14 | #3 | ok | design_style="professional" (vague style words) | — | 0 |
| R15 | #1 | ok | design_style="modern" (vague style words); design_style="clean" (vague style words) | — | 0 |
| R15 | #2 | ok | design_style="modern and clean" (vague style words); design_style="memorable" (vague style words) | — | 0 |
| R15 | #3 | ok | design_style="modern and clean" (vague style words); deliverable="vector files" (value goes beyond the quote); revisions="revisions" (no number of revision rounds given) | — | 0 |
| R16 | #1 | ok | other="UI/UX designer" (asked of you, not a requirement) | — | 0 |
| R16 | #2 | ok | other="UI/UX designer" (asked of you, not a requirement) | — | 0 |
| R16 | #3 | ok | other="UI/UX designer" (asked of you, not a requirement) | — | 0 |
| R17 | #1 | ok | other="clearly communicates our brand" (Goal, not a deliverable); other="builds trust" (Goal, not a deliverable); other="converts visitors into leads" (Goal, not a deliverable); design_style="visually appealing" (vague style words); features="fast" (vague wording); design_style="professional" (vague style words) | — | 0 |
| R17 | #2 | ok | design_style="professional" (vague style words); other="clearly communicates our brand" (Goal, not a deliverable); other="builds trust" (Goal, not a deliverable); other="converts visitors into leads" (Goal, not a deliverable); design_style="visually appealing" (vague style words); features="fast" (vague wording) | — | 0 |
| R17 | #3 | ok | other="clearly communicates our brand" (Goal, not a deliverable); other="builds trust" (Goal, not a deliverable); other="converts visitors into leads" (Goal, not a deliverable); design_style="visually appealing" (vague style words); features="fast" (vague wording); design_style="professional" (vague style words) | — | 0 |
| R18 | #1 | ok | design_style="simple" (vague style words); other="motorcycle touring holidays in central Italy" (Goal, not a deliverable) | — | 0 |
| R18 | #2 | ok | other="motorcycle touring holidays in central Italy" (Goal, not a deliverable); design_style="simple" (vague style words); other="promote my new business" (Goal, not a deliverable) | — | 0 |
| R18 | #3 | ok | other="motorcycle touring holidays" (Goal, not a deliverable); design_style="simple" (vague style words) | — | 0 |
| R19 | #1 | ok | other="yet" (asked of you, not a requirement) | — | 0 |
| R19 | #2 | ok | other="yet" (asked of you, not a requirement) | — | 0 |
| R19 | #3 | ok | other="yet" (asked of you, not a requirement) | — | 0 |
| R20 | #1 | ok | other="Remote" (asked of you, not a requirement) | other="CSS" [ai] (already listed under another decision); other="HTML5" [ai] (already listed under another decision); other="JS" [ai] (already listed under another decision); other="jQuery" [ai] (already listed under another decision) | 0 |
| R20 | #2 | ok | other="user interface/front-end designer" (asked of you, not a requirement); other="Remote" (asked of you, not a requirement) | — | 0 |
| R20 | #3 | ok | other="Remote" (asked of you, not a requirement); other="UI/front-end designer" (value goes beyond the quote) | — | 0 |
