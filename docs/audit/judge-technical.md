# Judge review: Technical Depth and Reliability (re-verified)

Build under test: live `336a41c`, repo HEAD `9f1b15d`. Evidence: `docs/audit/_judge/*.json`, `eval/*`, code, and a local `npx vitest run` (48 files, 560 tests, all pass, which matches the docs).

## Score: 20 / 25

Strong: a deterministic verifier with quote grounding, a delimiter-isolated prompt, client-side masking, rate limiting with an Upstash option, and 560 tests. The docs are unusually candid about what the numbers mean. Docked for the points below.

## What I verified

- The Study D arithmetic in `eval/study-d-results.md`, `study-d-comparison.md`, README and SUBMISSION is consistent:
  - 94 + 51 = 145 extracted decisions, and 145/60 = 2.42.
  - Per-run totals 47, 51 and 47 sum to 145.
  - Downgrades 10 + 16 + 11 = 37.
  - Questions 106 + 104 + 104 = 314, a mean of 5.23.
  - Stability of 57.0% and 0/15 failed runs match `eval/live-results.md`.
- The docs say plainly that the "9.00/9 covered" figure counts Missing as covered, and that "0 invented" reuses the verifier's own grounding functions. Both are disclosed. They are still headline numbers that mislead on a skim (see issues 2 and 3).
- Offline suites (25/25 tricky, 38/38 replies) are labelled as simulated or deterministic. The simulated suites test the verifier, not the model.

## Adversarial persona: which steps actually ran

`adversarial.json` ran: landing, empty (inline error shown), short (error "at least 15 characters"), and pii (the message was masked in the browser and the live analysis returned).

The hinglish, injection and huge steps **did not run**. Each timed out waiting for a "Send|Analy" button, because the page was already in the results view after the pii step. That is a harness sequencing bug, not proof of a product failure, but it also means this session gives **no live evidence** for Hinglish, prompt injection or oversized input. Only unit tests cover them (`api/_lib/prompt.test.ts`, `api/analyse.test.ts`, the `hidden-instructions` and `hindi-english` tricky cases, which use simulated AI output).

The recorded runs are clean: `errors: []`, `axe: []`, `overflowX: false`. Analysis took 5.6 to 7.3 s.

## Issues

1. **Medium: the summary strip disagrees with the cards on the page** (`adversarial/pii-after`). The strip reads Confirmed 2, Unclear 2, Missing 6, Vague 0. The evidence list shows 3 Confirmed (project, deadline, budget), 0 Unclear and 2 Excluded. The "Excluded" blog point is also listed twice, under "Features" and "Pages / size". The strip counts come from `src/components/layout/SummaryStrip.tsx:282-297`. A judge who counts the cards will see the mismatch, and it undercuts the "code verifies" claim.
   Fix: derive the strip from the same list as the cards, and map each exclusion to one decision only.

2. **Medium: the headline "0 invented Confirmed" is circular.** `eval/studyd.test.ts:552` and `eval/eval.test.ts` re-run the verifier's own `findInOriginal` and `valueInSpans`, so the result is 0 by construction. The README discloses this, but there is no independent check, such as a hand-labelled sample of the 94 Confirmed points.
   Fix: hand-audit about 30 Confirmed points and report that precision instead.

3. **Medium: "9.00/9 decisions covered" is a vanity metric.** Only 2.42/9 are actually extracted, and `maintenance` and `payment_terms` are never asked (0/60). The README is honest about it, but the table leads with 9.00/9.
   Fix: lead with 2.42/9 extracted, or drop the 9.00/9 row.

4. **Medium: model stability is 57.0%** (gym-hinglish 37.5%). Counts vary between runs: gym-hinglish Confirmed/Unclear were 3/3, 3/2 and 2/3 across runs 1 to 3. A freelancer gets a different brief on re-run. There is no caching or seeding, and the stability fell from 74.2% to 66.7% to 57.0% as the verifier was tightened. That drop is disclosed but not resolved.
   Fix: set temperature to 0 with a seed, or union the two passes deterministically.

5. **Low-medium: rate limiting is weak without Upstash.** `api/_lib/ratelimit.ts:10-13` uses per-instance in-memory maps and fails open to them. On serverless this is easy to bypass, and the OpenAI key is billed per call. The 16 KB body cap and 6000-character limit are sound.
   Fix: confirm Upstash is set in Vercel and say so in the docs.

6. **Low: typecheck and lint coverage.** `tsconfig.app.json` includes only `src`, so `api/` and `eval/` are not type-checked by `npm run build`. Vercel compiles `api/` separately. The `build` script is `tsc -b && vite build`.
   Fix: add `api` and `eval` to a tsconfig include.

7. **Low: security basics are decent but incomplete.** Headers are set in `vercel.json` (nosniff, X-Frame-Options DENY, Referrer-Policy), but there is no CSP. Masking is client-side only, so the server cannot verify that text was masked. The AI-failure path returns HTTP 200 with `ok:false`, which clients must handle; the frontend does.
   Fix: add a CSP header.

8. **Low: the "Missing 6" figure and the "nine decisions" figure disagree.** Study D docs say nine decisions, while `eval/results.md` uses a ten-item checklist (`4/10`). The strip shows 10 items (2+2+6) for the pii case. Different suites use different denominators.

## Top-5 fixes by score impact

1. Make the summary strip, cards and exclusions come from one source (issue 1).
2. Hand-audit Confirmed precision to replace the circular "0 invented" claim (issue 2).
3. Rerun the adversarial persona so Hinglish, injection and huge input actually execute, and record the results (harness bug).
4. Improve stability: temperature 0 with a seed, or a deterministic merge of the passes (issue 4).
5. Lead with extracted coverage (2.42/9) instead of 9.00/9, and confirm Upstash is configured (issues 3 and 5).
