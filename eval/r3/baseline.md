# Baseline on fresh requests (unchanged product code, commit 754b1eb)

12 synthetic requests, AI-written and AI-labelled, **not human-reviewed**. One live run, gpt-6-luna, 2 passes. Failed analyses: 0/12. Do not tune on these.

- Confirmed precision: 85.7% (24/28)
- Confirmed recall: 80.0% (24/30)
- Cells hidden as not applicable: 12

| Decision | Precision | Recall |
|---|---|---|
| pages | 100.0% (2/2) | 100.0% (2/2) |
| features | 85.7% (6/7) | 85.7% (6/7) |
| deadline | 80.0% (4/5) | 100.0% (4/4) |
| budget | 50.0% (1/2) | 50.0% (1/2) |
| content_provider | 100.0% (4/4) | 57.1% (4/7) |
| revisions | 100.0% (1/1) | 100.0% (1/1) |
| hosting_domain | 100.0% (1/1) | 100.0% (1/1) |
| maintenance | 50.0% (1/2) | 100.0% (1/1) |
| payment_terms | 100.0% (4/4) | 80.0% (4/5) |

## Disagreements

- F02 payment_terms: app=unclear gold=confirmed
- F04 deadline: app=confirmed gold=unclear
- F04 budget: app=unclear gold=confirmed
- F04 content_provider: app=unclear gold=confirmed
- F05 features: app=confirmed gold=unclear
- F05 content_provider: app=unclear gold=confirmed
- F08 content_provider: app=unclear gold=confirmed
- F08 maintenance: app=confirmed gold=unclear
- F09 budget: app=confirmed gold=unclear
- F11 features: app=unclear gold=confirmed
