# Changes from the Round 1 plan

Running log: what changed and why.

- (none yet)
- Pinned Vite 6 / plugin-react 4 instead of the Vite 8 default: the dev machine runs Node 20.18, and Vite 8 (rolldown) needs Node >= 20.19.
- Eval found 3 real rule gaps (neg-4 "skip", hedge-3 "probably", hin-4 Hindi-English). Fixed in code, expectations untouched: tricky suite 22/25 -> 25/25 (simulated AI output).
- Added a Hindi-English extension: "nahi/nahin/mat/bina" count as negation anywhere in the clause (the English rule needs the cue before the value), because Hindi puts negation after the value.
- Scope Spread: open ordering in v1 costs at least the WhatsApp option, so the worked example gives 1.75 days (7,000 rupees) as in the plan; v2 gives 3.75-5.25 days (15,000-21,000 rupees); both asserted in tests.
- Live run showed the model sometimes skips explicit exclusions, so a rule-based exclusion detector (`src/core/exclusions.ts`) was added and routed through `verify()`.
- Prompt (`api/_lib/prompt.ts`) now requires values without negation/hedge words and built strictly from quote words, paired with light suffix stemming in `src/core/verifier.ts`, after the live trace showed good points downgraded.
- Hosted on Vercel only: the plan's Render/other separate backend is not used; the `/api/analyse` endpoint runs as a Vercel Function (`api/analyse.ts`).
