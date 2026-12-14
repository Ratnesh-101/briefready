# BriefReady Study D Evaluation Results

Generated on 2026-12-14 (2026-12-14T03:43:08.766Z).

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
| Client Questions Generated | 142.67 | 141–144 | 7.13 | 7.05–7.20 | 3–9 |
| Verifier Downgraded (Confirmed→Unclear) | 40.33 | 35–43 | 2.02 | 1.75–2.15 | 0–9 |
| Verifier Dropped | 0.67 | 0–2 | 0.03 | 0.00–0.10 | 0–2 |
| Downgraded + Dropped (Total) | 41.00 | 37–43 | 2.05 | 1.85–2.15 | 0–9 |
| Failed Runs | 0.00/20 | 0/20 | — | — | — |

## Per-Run Totals

| Run | Requests | Failed | Invented Confirmed | Decisions Covered | Breakdown (C / U / M / NC) | Questions | Downgraded | Dropped | Downgraded+Dropped |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Run #1 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 18 / 19 / 143 / 0 | 143 (mean 7.15) | 43 | 0 | 43 |
| Run #2 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 15 / 20 / 145 / 0 | 144 (mean 7.20) | 43 | 0 | 43 |
| Run #3 | 20 | 0 | 0 | 180/180 (mean 9.00/9) | 18 / 18 / 144 / 0 | 141 (mean 7.05) | 35 | 2 | 37 |
| **Mean** | 20 | 0.00 | 0.00 | 180.00/180 (9.00/9) | — | 142.67 (7.13/req) | 40.33 | 0.67 | 41.00 |
| **Range** | 20 | 0 | 0 | 180/180 | — | 141–144 | 35–43 | 0–2 | 37–43 |

## Per-Request Results (Mean, Range, and Per-Run Values)

| ID | Source | Type | Failed | Invented Confirmed (Mean, Range) | Decisions Covered /9 (Mean, Range; Runs) | Extracted C+U /9 (Mean, Range) | Questions (Mean, Range; Runs) | Downgraded (Mean, Range; Runs) | Dropped (Mean, Range; Runs) |
| --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- |
| R01 | J01 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 9.00 (9; [9, 9, 9]) | 6.00 (6; [6, 6, 6]) | 0.00 (0; [0, 0, 0]) |
| R02 | J02 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 8.00 (8; [8, 8, 8]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R03 | J03 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 7.67 (7–8; [8, 8, 7]) | 3.00 (0–5; [4, 5, 0]) | 0.00 (0; [0, 0, 0]) |
| R04 | J04 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 7.00 (7; [7, 7, 7]) | 3.33 (3–4; [4, 3, 3]) | 0.00 (0; [0, 0, 0]) |
| R05 | J05 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 7.00 (7; [7, 7, 7]) | 1.33 (1–2; [1, 2, 1]) | 0.00 (0; [0, 0, 0]) |
| R06 | J06 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 8.00 (8; [8, 8, 8]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R07 | J07 | web_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 9.00 (9; [9, 9, 9]) | 8.33 (8–9; [8, 9, 8]) | 0.00 (0; [0, 0, 0]) |
| R08 | J08 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 9.00 (9; [9, 9, 9]) | 2.33 (2–3; [3, 2, 2]) | 0.00 (0; [0, 0, 0]) |
| R09 | J09 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 8.67 (8–9; [8, 9, 9]) | 7.00 (7; [7, 7, 7]) | 0.00 (0; [0, 0, 0]) |
| R10 | J10 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.33 (1–2) | 8.33 (8–9; [9, 8, 8]) | 0.33 (0–1; [1, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R11 | J11 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 8.67 (8–9; [9, 9, 8]) | 0.00 (0; [0, 0, 0]) | 0.67 (0–2; [0, 0, 2]) |
| R12 | J12 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 5.00 (5; [5, 5, 5]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R13 | J13 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 5.00 (5; [5, 5, 5]) | 0.33 (0–1; [1, 0, 0]) | 0.00 (0; [0, 0, 0]) |
| R14 | J14 | mobile_app | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 3.00 (3) | 3.00 (3; [3, 3, 3]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R15 | J15 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 6.00 (6; [6, 6, 6]) | 1.33 (1–2; [1, 2, 1]) | 0.00 (0; [0, 0, 0]) |
| R16 | J16 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.00 (2) | 5.00 (5; [5, 5, 5]) | 0.67 (0–1; [0, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R17 | J17 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 9.00 (9; [9, 9, 9]) | 2.67 (2–3; [3, 2, 3]) | 0.00 (0; [0, 0, 0]) |
| R18 | J18 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 1.00 (1) | 8.00 (8; [8, 8, 8]) | 1.00 (1; [1, 1, 1]) | 0.00 (0; [0, 0, 0]) |
| R19 | J19 | website | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 2.67 (2–3) | 6.33 (6–7; [6, 7, 6]) | 0.67 (0–1; [1, 1, 0]) | 0.00 (0; [0, 0, 0]) |
| R20 | J20 | design | 0/3 | 0.00 (0; total 0) | 9.00 (9; [9, 9, 9]) | 0.00 (0) | 5.00 (5; [5, 5, 5]) | 0.00 (0; [0, 0, 0]) | 0.00 (0; [0, 0, 0]) |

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
| R01 | #1 | ok | features="fast" (vague wording); design_style="modern UI" (vague style words); features="easy content updates" (vague wording); features="basic SEO" (vague wording); content_provider="branding" (who provides the content is not stated); content_provider="copy" (who provides the content is not stated) | — | 0 |
| R01 | #2 | ok | features="fast" (vague wording); design_style="modern UI" (vague style words); features="easy content updates" (vague wording); features="basic SEO" (vague wording); content_provider="branding" (who provides the content is not stated); content_provider="copy" (who provides the content is not stated) | — | 0 |
| R01 | #3 | ok | features="fast" (vague wording); design_style="modern UI" (vague style words); features="easy content updates" (vague wording); features="basic SEO" (vague wording); content_provider="branding" (who provides the content is not stated); content_provider="copy" (who provides the content is not stated) | — | 0 |
| R02 | #1 | ok | features="easy CMS" (vague wording) | — | 0 |
| R02 | #2 | ok | features="easy CMS" (vague wording) | — | 0 |
| R02 | #3 | ok | features="easy CMS" (vague wording) | — | 0 |
| R03 | #1 | ok | features="easy CMS" (vague wording); features="e-commerce" (hedged wording); features="booking" (hedged wording); content_provider="product/service idea" (who provides the content is not stated) | — | 0 |
| R03 | #2 | ok | content_provider="brand colours" (who provides the content is not stated); content_provider="product/service idea" (who provides the content is not stated); features="easy CMS" (vague wording); features="e-commerce" (hedged wording); features="booking" (hedged wording) | — | 0 |
| R04 | #1 | ok | design_style="clean, professional" (vague style words); features="Basic on-page SEO" (vague wording); platform="simple CMS" (vague wording); features="simple CMS" (vague wording) | — | 0 |
| R04 | #2 | ok | design_style="clean, professional" (vague style words); features="Basic on-page SEO" (vague wording); features="simple CMS" (vague wording) | — | 0 |
| R04 | #3 | ok | design_style="clean, professional" (vague style words); features="Basic on-page SEO" (vague wording); features="simple CMS" (vague wording) | — | 0 |
| R05 | #1 | ok | content_provider="our own content" (who provides the content is not stated) | — | 0 |
| R05 | #2 | ok | content_provider="we" (value goes beyond the quote); content_provider="our own content" (who provides the content is not stated) | — | 0 |
| R05 | #3 | ok | content_provider="our own content" (who provides the content is not stated) | — | 0 |
| R07 | #1 | ok | other="business website" (asked of you, not a requirement); other="seasoned full-stack developer" (asked of you, not a requirement); other="native English speaker" (asked of you, not a requirement); other="responsive front end" (asked of you, not a requirement); other="back-end APIs" (asked of you, not a requirement); other="auth" (asked of you, not a requirement); other="database design" (asked of you, not a requirement); other="deployment guidance" (asked of you, not a requirement) | — | 0 |
| R07 | #2 | ok | other="business website" (asked of you, not a requirement); other="seasoned full-stack developer" (asked of you, not a requirement); other="native English speaker" (asked of you, not a requirement); other="responsive front end" (asked of you, not a requirement); other="back-end APIs" (asked of you, not a requirement); other="auth" (asked of you, not a requirement); other="database design" (asked of you, not a requirement); other="deployment guidance" (asked of you, not a requirement); other="deployment guidance" (asked of you, not a requirement) | — | 0 |
| R07 | #3 | ok | other="business website" (asked of you, not a requirement); other="seasoned full-stack developer" (asked of you, not a requirement); other="native English speaker" (asked of you, not a requirement); other="responsive front end" (asked of you, not a requirement); other="back-end APIs" (asked of you, not a requirement); other="auth" (asked of you, not a requirement); other="database design" (asked of you, not a requirement); other="deployment guidance" (asked of you, not a requirement) | — | 0 |
| R08 | #1 | ok | features="clear, trustworthy information" (vague wording); platform="editable CMS" (hedged wording); pages="About page" (no page count or page list given) | — | 0 |
| R08 | #2 | ok | pages="About page" (no page count or page list given); features="clear, trustworthy information" (vague wording) | — | 0 |
| R08 | #3 | ok | features="clear, trustworthy information" (vague wording); pages="About page" (no page count or page list given) | — | 0 |
| R09 | #1 | ok | design_style="clean, professional" (vague style words); pages="Home" (no page count or page list given); pages="About" (no page count or page list given); pages="Services" (no page count or page list given); pages="Packages" (no page count or page list given); pages="Gallery" (no page count or page list given); pages="Testimonials" (no page count or page list given) | — | 0 |
| R09 | #2 | ok | pages="Home" (no page count or page list given); pages="About" (no page count or page list given); pages="Services" (no page count or page list given); pages="Packages" (no page count or page list given); pages="Gallery" (no page count or page list given); pages="Testimonials" (no page count or page list given); design_style="clean, professional corporate" (vague style words) | — | 0 |
| R09 | #3 | ok | pages="Home" (no page count or page list given); pages="About" (no page count or page list given); pages="Services" (no page count or page list given); pages="Packages" (no page count or page list given); pages="Gallery" (no page count or page list given); pages="Testimonials" (no page count or page list given); design_style="clean, professional corporate" (vague style words) | — | 0 |
| R10 | #1 | ok | features="responsive build" (value goes beyond the quote) | — | 0 |
| R11 | #3 | ok | — | platform="Platform" [ai] (no evidence in the request); features="payment gateway" [ai] (no evidence in the request) | 0 |
| R13 | #1 | ok | features="OTP login" (value goes beyond the quote) | — | 0 |
| R14 | #1 | ok | design_style="professional" (vague style words) | — | 0 |
| R14 | #2 | ok | design_style="professional" (vague style words) | — | 0 |
| R14 | #3 | ok | design_style="professional" (vague style words) | — | 0 |
| R15 | #1 | ok | design_style="modern and clean" (vague style words) | — | 0 |
| R15 | #2 | ok | design_style="modern and clean" (vague style words); design_style="blue" (vague style words) | — | 0 |
| R15 | #3 | ok | design_style="modern and clean" (vague style words) | — | 0 |
| R16 | #2 | ok | content_provider="video" (value goes beyond the quote) | — | 0 |
| R16 | #3 | ok | content_provider="video" (value goes beyond the quote) | — | 0 |
| R17 | #1 | ok | design_style="visually appealing" (vague style words); features="fast" (vague wording); design_style="professional" (vague style words) | — | 0 |
| R17 | #2 | ok | design_style="visually appealing" (vague style words); features="fast" (vague wording) | — | 0 |
| R17 | #3 | ok | design_style="visually appealing" (vague style words); features="fast" (vague wording); design_style="professional" (vague style words) | — | 0 |
| R18 | #1 | ok | design_style="simple" (vague style words) | — | 0 |
| R18 | #2 | ok | design_style="simple" (vague style words) | — | 0 |
| R18 | #3 | ok | design_style="simple" (vague style words) | — | 0 |
| R19 | #1 | ok | other="basic yet solid" (asked of you, not a requirement) | — | 0 |
| R19 | #2 | ok | other="cPanel shared hosting" (asked of you, not a requirement) | — | 0 |
