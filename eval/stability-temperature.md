# Exploratory GPT-6 Luna stability check at temperature 0

Run: 2026-12-18. The existing live harness ran the same five requests in `eval/requests.json` for three runs each, using two parallel extraction passes per run. The request set and verifier were unchanged. The experimental configuration set `OPENAI_TEMPERATURE=0`; for GPT-6 Luna the request also set `reasoning_effort=none`, as required for custom sampling parameters. The summarized run artifact is [`stability-temperature.json`](stability-temperature.json); raw model traces were kept outside the repository.

## Result

| Measure | Existing recorded run (default sampling) | Temperature 0 run |
|---|---:|---:|
| Requests | 5 | 5 |
| Runs | 15 | 15 |
| Failed runs | 0 | 0 |
| Mean run-to-run stability | 57.0% | 76.2% |
| Mean checklist decisions covered | 4.8 / 10 | 4.2 / 10 |
| Invented-Confirmed self-consistency check | 0 | 0 |

Per-request stability at temperature 0: bakery 100.0%, coaching classes 70.0%, clothing boutique 100.0%, gym (Hinglish) 66.7%, architect portfolio 44.4%. The experiment artifact records counts and per-run confirmed/unclear/excluded totals without publishing the API key.

## Interpretation and limits

Stability increased by 19.2 percentage points on these five requests, while average checklist coverage fell by 0.6 decisions. This is a small exploratory sample, not a held-out quality evaluation; `Invented-Confirmed = 0` remains a self-consistency check and does not establish semantic accuracy. The setting changes both temperature and GPT-6 Luna reasoning effort (`none`), so the result does not isolate temperature as the cause. Do not treat it as evidence of better overall extraction quality or as a production default. Further comparison needs fresh, independently labelled requests and a quality measure before changing the production configuration.

The run used `eval/eval.test.ts` with `LIVE_RUNS=3`, `OPENAI_PASSES=2`, and five `requests.json` cases (30 model calls). Generated raw trace and summary were kept outside the repository; the checked-in `eval/live-results.md` remains the default-sampling baseline.
