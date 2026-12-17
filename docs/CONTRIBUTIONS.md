*The owner's account, supplied by the owner (Ratnesh Singh) on 17 Dec 2026. The wording is the owner's. Two statements were adjusted to match the repository record: the WebKit claim (WebKit was emulation in Round 2 only) and the AI tools' roles (ASI1 also drafted code, tests and documentation text; Opus also acted as an independent judge).*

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

**First:** I wanted the system to follow an "AI proposes, code verifies" architecture. AI-generated requirements shouldn't automatically become confirmed. Each extracted point needs evidence from the original client message, and the verification layer should check that evidence.

**Second:** I wanted the application to preserve uncertainty rather than force an answer. If a client mentions something but leaves the decision open, it should be marked Unclear and turned into a follow-up question.

I also pushed for the system to handle Hindi-English mixed communication because many Indian freelancers receive client messages in Hinglish.

### 4. What did you review before it was merged?

- Code changes and implementation diffs.
- Test results and regression coverage.
- Evaluation results and changes to expected labels.
- README and submission documentation.
- Browser walkthroughs and screenshots.

I also paid attention to whether a change introduced regressions in existing functionality. For example, the project records fixes for mobile navigation, reply application, saved-chat restoration, privacy masking and the scope-pack workflow.

I wouldn't claim that every change received a complete manual review unless I could identify the corresponding review evidence.

### 5. Name one thing an AI tool proposed that you rejected or sent back, and why.

One important correction involved the classification of the word "testing." An isolated work stage such as testing shouldn't automatically be treated as a client-facing feature. The verifier's existing expectation was changed from Confirmed to Unclear, because mentioning a work activity doesn't necessarily mean the client requested it as a deliverable.

This reflects an important principle in BriefReady: the system must distinguish between something mentioned in a conversation and something the client has actually agreed to receive.

### 6. Which tool did what?

- **Antigravity (`agy`):** Coding agent used during Round 3 implementation.
- **Claude Code:** Orchestration and code-diff review.
- **Opus:** Verifier review, assistance with test fixes, and independent judging of the finished project.
- **ASI1:** Drafting code, tests, documentation text and evaluation and test data.
- **OpenAI Codex:** Assistance during earlier development rounds and repository-level engineering work.

The tools weren't treated as interchangeable. Different tools were used for implementation, reviewing, evaluation and testing. The final decisions about product behaviour and what should be accepted still needed human oversight.

### 7. What did you test by hand, on which device, and what did you find?

The project documentation records browser-based walkthroughs using Playwright with Chromium emulation (and WebKit emulation in Round 2). The recorded checks cover:

- Desktop and phone layouts.
- Light and dark themes.
- Saved-chat restoration.
- Applying client replies.
- Keyboard navigation.
- Accessibility scans.
- Scope Pack generation.

The accessibility documentation records zero automated axe violations across eight tested states.

An important distinction is that Chromium and WebKit emulation are not the same as testing on a physical iPhone. I would not claim a physical-device test without being able to identify the actual device and walkthrough.

### 8. What went wrong during the project, and what did you do about it?

One significant issue was that the AI sometimes missed explicit exclusions in client messages. For example, a client could explicitly say that a particular feature wasn't required, but the extraction process might fail to recognise that exclusion. We addressed this by introducing a deterministic, rule-based exclusion detector and integrating it into the verification pipeline.

Another issue involved the evaluation identifying three rule gaps:

- Negation handling for "skip".
- Hedging detection for "probably".
- Hindi-English mixed-language negation.

The tricky evaluation suite improved from 22/25 to 25/25 in the recorded simulated-AI evaluation after the fixes.

We also encountered browser-layout and mobile-interaction issues, which resulted in additional regression tests and UI corrections.

### 9. Which gold labels or evaluation corrections did you specify yourself?

The project records that the Study D gold labels were corrected based on specifications from the project owner. The corrections were intended to improve how the evaluation distinguishes between:

- Explicitly confirmed requirements.
- Unclear or conditional statements.
- Missing information.
- Statements that shouldn't be interpreted as deliverables.

One important correction was that an isolated activity such as testing should not automatically be treated as a client-facing feature.

However, there is an important qualification: the evaluation dataset was AI-drafted and was not independently human-reviewed. The owner-specified corrections should not be presented as evidence that the entire dataset was manually validated.

### 10. What did you write or edit by hand, if anything?

My contribution was primarily around product direction, requirements, acceptance criteria, reviewing changes and deciding how the system should behave. I worked on defining the expected behaviour of features such as:

- Privacy masking.
- Rules-only fallback.
- Requirement verification.
- WhatsApp question generation.
- Client reply handling.
- Scope Pack and approval workflow.

I also reviewed AI-assisted implementation and identified changes that needed correction.

I used AI tools extensively for implementation, so I wouldn't describe the entire codebase as hand-written by me.

### 11. What would you not claim?

- I wouldn't claim that I personally hand-wrote every line of code.
- I wouldn't claim that the evaluation dataset was entirely human-reviewed.
- I wouldn't claim that zero invented Confirmed points proves 100% accuracy.
- I wouldn't claim that automated browser emulation is equivalent to physical-device testing.
- I wouldn't claim that every AI-generated change was accepted without review.
- I wouldn't claim that BriefReady eliminates all scope misunderstandings.

I would rather explain exactly what was implemented, what was measured and what limitations remain. For example, the Study D results distinguish extracted requirements from checklist coverage. Tracking all nine decisions doesn't mean all nine requirements were successfully extracted.

### 12. If you had one more week, what would you do first, and why?

My first priority would be improving extraction accuracy and reliability. The evaluation results show that BriefReady can track requirements and expose missing information, but extracting the correct information consistently remains challenging.

1. **Improve extraction accuracy:** Expand evaluation coverage for ambiguous, conditional and multilingual client messages.
2. **Improve the evaluation dataset:** Have independent humans review the gold labels instead of relying entirely on AI-drafted labels.
3. **Improve privacy:** Test masking against more real-world Indian names, addresses, financial identifiers and unusual message formats.
4. **Strengthen the client approval workflow:** Test version changes, outdated approval codes and modifications after approval.
5. **Improve real-world testing:** Test the entire freelancer-to-client journey on actual desktop and mobile devices.

My goal would be to make BriefReady dependable enough that a freelancer could use it in a real client engagement, rather than just demonstrate it successfully during a hackathon.
