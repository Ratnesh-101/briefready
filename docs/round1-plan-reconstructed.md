# Round 1 plan, reconstructed from repository records

> **Read this first.** Claude wrote this file afterwards (2026-12-14) from what the repository already records. It is **not** the Round 1 plan that was submitted. The original plan PDF is not in this repository. Every plan statement below quotes or paraphrases a named file or commit message. Anything the repository does not record is marked **not recorded**.

## Sources used

- `README.md`, current and as first committed (`864a8dc`) and scaffolded (`14c5e44`)
- `CHANGES.md` ("Changes from the Round 1 plan"), current and as first committed (`14c5e44`, `864a8dc`)
- `docs/SUBMISSION.md`, section (f)
- `docs/audit/docs.md`, `docs/audit/judge-plan.md`
- `src/core/spread.ts`, `src/core/spread.test.ts`
- `eval/study-d-comparison.md`
- Git commit subjects and bodies (`git log --all`)

## What the records say about the plan

- **Product goal.** From the scaffold `README.md` (`14c5e44`): "Paste a vague client request, get a verified project brief: what is Confirmed, Unclear or Missing, with quoted evidence, an editable brief, and client questions ready for WhatsApp." It also says: "AI proposes, code verifies." The records do not say whether this wording came from the plan.
- **Named improvements.** The code and docs label two improvements by number: "Improvement 2" (Reply Parser) and "Improvement 3" (Scope Spread, optional). See the `README.md` headings at `864a8dc` ("Reply Parser (Improvement 2)", "Scope Spread (Improvement 3, Optional)"), the commits `8894f90` and `6ebab8d`, and the header comment in `src/core/spread.ts`. **Improvement 1 is not named anywhere** in the repository or its history. `docs/audit/docs.md` makes the same point: the labels "leave `Improvement 1` unexplained to a cold reader".
- **Hosting.** `CHANGES.md` says "the plan's Render/other separate backend is not used".
- **Toolchain.** `CHANGES.md` says Vite 6 was pinned "instead of the Vite 8 default". The repository does not record whether the plan named Vite 8 or whether Vite 8 was only the scaffold default.
- **Scope Spread worked example.** `CHANGES.md` says "the worked example gives 1.75 days (7,000 rupees) as in the plan".
- **Study D inputs.** `eval/study-d-comparison.md` says the 20 requests come from the Round 1 study ("Source: Round 1 study PDF"). The Round 1 study is a separate document from the plan.
- **Not recorded:** the full plan text, the plan's scope and milestones, success targets, timeline, the plan's wording for each improvement, and what Improvement 1 was.

## Round 1 plan -> delivered

| Improvement | Plan text as recorded (source) | What was built | Evidence | Known gaps |
| --- | --- | --- | --- | --- |
| Improvement 1 | **Not recorded.** No file or commit names an "Improvement 1" (see `docs/audit/docs.md`). | **Not recorded** as Improvement 1. The repository does not say which feature, if any, it refers to. The core "AI proposes, code verifies" verifier (`src/core/verifier.ts`) exists, but no record calls it Improvement 1. | None that can be tied to this label. | The plan item itself is unknown. |
| Improvement 2: Reply Parser | No plan wording is recorded. Only the label "Reply Parser (Improvement 2)" appears (`README.md` at `864a8dc`; commits `8894f90` "client reply parser for one-tap answers (Improvement 2)" and `6ebab8d` "paste client reply, answers become confirmed points, v2 brief with changed lines (Improvement 2)"). | `src/core/replyparser.ts` parses short numbered or positional replies such as `1b 2a 3c`. Clean answers become `Confirmed` "Client reply" points and produce a `v2` brief marked against `v1`. Hedged, conflicting, multi-letter, out-of-range and free-text replies stay open under "Still open, not guessed" (`README.md`, "Reply Parser"). | `eval/replies.json` reported in `eval/results.md`: 38/38 passed (18/18 clean parsed, 20/20 ambiguous left open), as recorded in `README.md`. This is a deterministic suite of hand-written replies, not real client replies. Tests: `src/core/replyparser.test.ts`, `src/core/replyparser.regression.test.ts`. | Free-text replies are not parsed; they are left open. "Verified free-text replies" is only a Round 3 proposal (commit `b9213bd` subject), not implemented. No measurement with real client replies is recorded. |
| Improvement 3: Scope Spread (optional) | Label "Scope Spread (Improvement 3, Optional)" (`README.md` at `864a8dc`; `src/core/spread.ts`). The only recorded plan content is the worked example: "1.75 days (7,000 rupees) as in the plan" (`CHANGES.md`). | Optional, off by default, private "your estimate". It turns confirmed decisions into a min-max day range (and a rupee range when a day rate is set), re-ranks open questions by how much spread each removes, and warns when a confirmed budget ceiling is below the minimum estimate. It never appears in the brief or in client messages (`src/core/spread.ts`, `src/pipeline.ts`, `src/components/SpreadDrawer.tsx`, `src/components/SpreadPanel.tsx`; `README.md`, "Scope Spread"). | `src/core/spread.test.ts` asserts v1 `minDays` 1.75 and `minMoney` 7000. `CHANGES.md` records v2 at 3.75-5.25 days (15,000-21,000 rupees), "both asserted in tests". The first commit (`f7970e7`) says "v1 example needs a follow-up fix"; `00d355d` fixed it by making open orders cost at least the WhatsApp option. | Website-only and priced in INR (`README.md`, Known Limitations). The rates are presets, not calibrated against real projects; no accuracy evaluation of the estimates is recorded. |

## Other recorded plan items (not among the three improvements)

| Item | Plan as recorded (source) | Delivered | Status |
| --- | --- | --- | --- |
| Backend host | Separate Render (or other) backend (`CHANGES.md`) | `/api/analyse` runs as a Vercel Function (`api/analyse.ts`) | Changed |
| Toolchain | "Vite 8 default" (`CHANGES.md`); not recorded whether the plan named it | Vite 6 with plugin-react 4, because Node 20.18 is below Vite 8's 20.19 minimum | Changed |

## Gaps in this reconstruction

- The submitted plan is missing, so the plan's own wording, targets and priorities are unknown.
- "Improvement 1" is not recorded anywhere.
- For Improvements 2 and 3 only the labels (and, for 3, one worked example) are recorded. It is not recorded whether the delivered behaviour matches the plan beyond those points.
- Evaluation figures are copied as the repository records them (`README.md`, generated 2026-12-11). Later commits, such as `2520090` (payment terms and support-after-launch questions), may make some of the "still open" notes in `README.md` out of date. This file does not re-measure anything.
