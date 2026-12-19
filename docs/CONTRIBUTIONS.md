*The owner's account, supplied by the owner (Ratnesh Singh) on 17 Dec 2026, and revised the same day after an independent check of each claim against the repository record: statements the record does not support (that the owner reviewed every diff and the eval data; the "testing" example) were removed, and concrete evidence (commits and files) was added.*

### 1. What was the original idea, and what made you pick this problem?

The original idea behind BriefReady was to help freelancers convert messy client messages into clear, structured project requirements.

Clients usually communicate through WhatsApp, emails or informal conversations. They might say something like, "I need a modern website, something simple, with online ordering." But that doesn't tell the freelancer everything they need to know before starting work.

Important details such as the number of pages, budget, deadlines, revisions, hosting and deliverables are often missing.

I chose this problem because unclear requirements can lead to misunderstandings, scope creep, incorrect quotations and disagreements between freelancers and clients.

I wanted to build something that helps freelancers clarify expectations before committing to a project.

### 2. Which product decisions were yours?

- **Rules-only fallback:** The application shouldn't become useless when the AI API is unavailable. It should still perform deterministic checks and generate follow-up questions.
- **Privacy masking:** Personal information should be masked locally in the browser before the request is sent to the backend. Users should also be able to review and control what gets masked.
- **WhatsApp copy format:** Follow-up questions should be formatted as simple, numbered, copyable messages because that's how many freelancers communicate with clients.
- **Scope Pack:** I wanted a professional document that freelancers could share with clients, containing the agreed requirements and an approval code.
- **Approval code:** The client can respond using a code such as `APPROVE BR-XXXX`, making approval easier to associate with a particular version of the scope.
- **Never guess:** If the client's response is ambiguous, BriefReady should leave the requirement unresolved instead of inventing an answer.

The underlying philosophy was that AI could propose information, but deterministic code should verify it before treating it as confirmed.

### 3. What directions did you give the AI tools that changed the outcome?

The product rule came from my Round 1 plan: the AI proposes a point, and code confirms it only if its quote and value are found in the client's message; anything that cannot be mapped stays open, "never guessed" (`docs/round1-plan-excerpt.pdf`, `src/core/verifier.ts`). I also asked for Hindi-English (Hinglish) client messages to be handled, because many Indian freelancers receive them.

For Round 3 I gave the agents working rules, and they changed what we can claim:

- **No keys, no held-out data.** Coding agents worked in copies without `.env.local` and without the 40 test replies or the 12 fresh requests (`eval/r3/README.md`, `r3/WORKLOG.md`). That is why 10/12 on the fresh set and the first reply run (87.0%, 0 wrong options) are figures the agents did not tune on.
- **Never round in our favour.** Every number in the docs must point to a file that measures it, first runs are reported before fixes, and in-sample results are labelled (holdouts 7/14 and 14/16 first, SUBMISSION (k)).
- **No "human-reviewed" unless it was reviewed by a person.** The docs say exactly what was and was not reviewed (SUBMISSION (l)).
- **Round 3 work built before the window is committed only after it opens, and the dates are disclosed** (SUBMISSION "Work prepared before the window"; `r3/WORKLOG.md`).
- **No force-push or history rewrite**, even though two old commit messages (`c425539`, `77551d5`) still name Claude.
- **Who does what:** agy writes code, ASI1 drafts, Claude Code reviews diffs, runs tests and commits, and an Opus agent is called in when something is stuck (WORKLOG units 04, 18, 20).

### 4. What did you review before it was merged?

I did not read every diff before it was committed, and I won't claim that. For Round 3, Claude Code reviewed each agy change and ran typecheck, lint, the full test suite and the build after every one of the 32 patches. A patch that failed on its own was committed only together with the patch that fixed it (01+02 and 09+10; SUBMISSION "How the commits were made"). The commits were then made in one sequence after the window opened.

My own review was of the running product:

- I used the app and sent back three problems that the tests had not caught. They are fixed in `9e65b17` (see answer 5).
- I had three AI judges score the project against the Round 3 rubric, twice (71/70/70, then 78/72/81). Every finding we acted on was fixed with a test that fails without the fix (SUBMISSION (k); commits `5185cfc`, `7d88378`, `f8d3dd1`, `47ea0e0`).

What I did not review line by line: the code diffs and the AI-drafted evaluation data in `eval/`. The docs say so.

### 5. Name one thing an AI tool proposed that you rejected or sent back, and why.

The agents had built and tested the questions screen, the WhatsApp copy and the phone action rows, and all tests passed. When I used the app I sent three things back:

1. **Design style stayed "open" after every question was answered.** No question existed that could ever close it, so a freelancer would have chased a decision the client was never asked about. The fix adds a design-style question.
2. **Copy for WhatsApp put the question indented and the options flush left.** In WhatsApp that reads upside down. It now sends the question flush left in bold, with the options indented.
3. **The Scope pack and Your estimate buttons ran off the screen** at narrow widths. The rows now wrap.

All three are in commit `9e65b17`, with tests in `src/core/questions.test.ts` and `src/components/QuestionsView.test.ts`.

### 6. Which tool did what?

- **Antigravity (`agy`):** Coding agent for Round 3 implementation. It is credited as co-author on one commit (`ddde3c6`) at my request.
- **Claude Code:** Orchestration, diff review, running the tests, repairing failing tests and making the commits.
- **Opus:** Verifier review, test fixes, the Round 3 phone layout (`4852189`) and Round 3 docs update (`1351994`), and independent judging of the finished project.
- **ASI1:** Drafting code, tests, documentation text and evaluation and test data.
- **Claude:** Drafted the Study D gold labels in Round 2 (`c425539`, "not human-reviewed").
- **OpenAI Codex:** Assistance in earlier rounds (co-author trailers from 14 Dec) and the saved-chat titles change and its encoding fix, merged on 17 Dec (`b0c66a8`, `d0ce909`).

`r3/WORKLOG.md` records which tool did each unit of Round 3 work.

### 7. What did you test by hand, on which device, and what did you find?

By hand I used the running app and found the three problems in answer 5 (fixed in `9e65b17`).

Everything else in the test record is automated, not by hand: Playwright with Chromium emulation at 390 and 1280/1440 px, light and dark, saved chats, reply apply, keyboard-only use and the Scope pack approval (`qa/proof/journey.mjs`, SUBMISSION (k)), and axe with 0 serious and 0 critical violations plus 18 incomplete checks in 8 states (`docs/audit/accessibility-live-2026-12-14.md`). Round 2 also used WebKit emulation.

Emulation is not a physical iPhone. On 17 Dec 2026 I tested the live site by hand on a OnePlus Nord CE 6 in Brave and saw no problems; on 18 Dec I opened it on an iPhone 15 in Safari and it seemed fine. I did not itemise either set of steps or record OS/browser versions, so both are owner-reported smoke checks, not reproducible compatibility tests.

### 8. What went wrong during the project, and what did you do about it?

One significant issue was that the AI sometimes missed explicit exclusions in client messages. For example, a client could explicitly say that a particular feature wasn't required, but the extraction process might fail to recognise that exclusion. We addressed this by introducing a deterministic, rule-based exclusion detector and integrating it into the verification pipeline.

Another issue involved the evaluation identifying three rule gaps:

- Negation handling for "skip".
- Hedging detection for "probably".
- Hindi-English mixed-language negation.

The tricky evaluation suite improved from 22/25 to 25/25 in the recorded simulated-AI evaluation after the fixes.

We also encountered browser-layout and mobile-interaction issues, which resulted in additional regression tests and UI corrections.

### 9. Which gold labels or evaluation corrections did you specify yourself?

`eval/gold.json` ("method" field), `CHANGES.md` and `eval/precision.md` record five Study D adjudications that I made on 14 Dec (diff in commit `9b3de8f`):

- R07 features: Confirmed → Unclear ("A contact channel is the minimum" sets a floor, not a feature list).
- R08 pages: Confirmed → Unclear.
- R02 and R03 hosting: marked borderline, because owning a domain says nothing about hosting.
- R13: "Not sure yet about bringing in existing data" is not a content supplier, so it became Missing.

Two honest limits:

- The R08 change moved the label to what the system already output: it says Unclear in all 6 recorded runs (`eval/status-snapshot.json`). That cell is therefore not independent evidence of accuracy.
- These were adjudications of a few cells, not a review. The rest of the gold set was drafted by Claude and reviewed by AI only (`c425539`).
- Two later AI second opinions read R07 and R08 as Confirmed, and one reads R13 as Unclear. These three cells are now marked borderline, and `eval/precision.md` reports recall under both readings (the gap is entirely R08, which agreed with the system's output in all 6 runs).

### 10. What did you write or edit by hand, if anything?

I did not hand-write the product code; AI agents wrote it (answer 6). What I wrote myself:

- **The Round 1 plan text** for the three named improvements (`docs/round1-plan-excerpt.pdf`). It fixed the core rules: value-level verification, "never guessed", and the estimate "never put into client messages".
- **This contributions account** (commit `3282daa`; two statements were corrected to match the record, as noted at the top).
- **The working rules for the agents** (answer 3) and **the bug reports in answer 5**.

### 11. What would you not claim?

- I wouldn't claim that I personally hand-wrote every line of code.
- I wouldn't claim that the evaluation dataset was entirely human-reviewed.
- I wouldn't claim that zero invented Confirmed points proves 100% accuracy.
- I wouldn't claim that automated browser emulation is equivalent to physical-device testing.
- I wouldn't claim I read every diff before it was committed.
- I wouldn't claim that BriefReady eliminates all scope misunderstandings.

I would rather explain exactly what was implemented, what was measured and what limitations remain. I would not present the Study D precision as accuracy: it is in-sample, the gold set is AI-drafted, and one of the owner-adjudicated cells (R08) matches what the system already said. We also removed the "Decisions Covered 9/9" metric because it was always 9/9 (`bc8590c`).

### 12. If you had one more week, what would you do first, and why?

My first priority would be improving extraction accuracy and reliability. The evaluation results show that BriefReady can track requirements and expose missing information, but extracting the correct information consistently remains challenging.

1. **Improve extraction accuracy:** Expand evaluation coverage for ambiguous, conditional and multilingual client messages.
2. **Improve the evaluation dataset:** Have independent humans review the gold labels instead of relying entirely on AI-drafted labels.
3. **Improve privacy:** Test masking against more real-world Indian names, addresses, financial identifiers and unusual message formats.
4. **Strengthen the client approval workflow:** Test version changes, outdated approval codes and modifications after approval.
5. **Improve real-world testing:** Test the entire freelancer-to-client journey on actual desktop and mobile devices.

My goal would be to make BriefReady dependable enough that a freelancer could use it in a real client engagement, rather than just demonstrate it successfully during a hackathon.
