# Changes from the Round 1 plan

Running log: what changed and why.

- (none yet)
- Pinned Vite 6 / plugin-react 4 instead of the Vite 8 default: the dev machine runs Node 20.18, and Vite 8 (rolldown) needs Node >= 20.19.
- Eval found 3 real rule gaps (neg-4 "skip", hedge-3 "probably", hin-4 Hindi-English). Fixed in code, expectations untouched: tricky suite 22/25 -> 25/25 (simulated AI output).
- Added a Hindi-English extension: "nahi/nahin/mat/bina" count as negation anywhere in the clause (the English rule needs the cue before the value), because Hindi puts negation after the value.
