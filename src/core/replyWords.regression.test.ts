import { describe, expect, it } from "vitest";
import type { Question } from "./questions";
import { parseReply } from "./replyparser";
import { verifyReplyProposals } from "./replyVerifier";

const QUESTIONS: Question[] = [
  {
    decision: "pages",
    text: "How many pages?",
    options: [
      { letter: "a", label: "1–2" },
      { letter: "b", label: "3–5" },
      { letter: "c", label: "6–8" },
    ],
  },
  {
    decision: "budget",
    text: "What budget range?",
    options: [
      { letter: "a", label: "under ₹10k" },
      { letter: "b", label: "₹10–20k" },
    ],
  },
  {
    decision: "revisions",
    text: "How many rounds of changes?",
    options: [
      { letter: "a", label: "1" },
      { letter: "b", label: "2" },
      { letter: "c", label: "3 or more" },
    ],
  },
  {
    decision: "payment_terms",
    text: "How would you like to pay?",
    options: [
      { letter: "a", label: "50% advance, 50% on delivery" },
      { letter: "b", label: "Milestones" },
    ],
  },
];

function proposal(questionNumber: number, option: string, quote: string) {
  return { questionNumber, option, value: "", quote };
}

describe("every word of a reply is applied or shown", () => {
  it("shows a counted noun with its bare number instead of hiding it", () => {
    const reply = "1c. We run 2 cafes and 3 cooks share the tablet.";
    const result = parseReply(reply, QUESTIONS);

    expect(result.unresolved).toEqual([
      { token: "2", reason: "number with no letter", phrase: "2 cafes" },
      { token: "3", reason: "number with no letter", phrase: "3 cooks" },
    ]);
    expect(result.unused).toEqual(["We run", "and", "share the tablet"]);
  });

  it("keeps counted numbers open when the AI answers the question with that number", () => {
    const reply = "1c. We run 2 cafes and 3 cooks share the tablet. Budget under ₹10k, 2 rounds is enough.";
    const det = parseReply(reply, QUESTIONS);
    const verified = verifyReplyProposals(reply, QUESTIONS, det, [
      proposal(2, "a", "under ₹10k"),
      proposal(3, "b", "2 rounds is enough"),
    ]);

    expect(verified.answers.map((a) => `${a.questionNumber}${a.letter}`)).toEqual(["1c", "2a", "3b"]);
    const shown = verified.unresolved.map((item) => item.phrase ?? item.token);
    expect(shown).toContain("2 cafes");
    expect(shown).toContain("3 cooks");
  });

  it("keeps a hedged count ('maybe 2 or 3') open even when the AI answers questions 2 and 3", () => {
    const reply = "Budget under ₹10k. Rounds: we only need 2 rounds. Not sure on staff, maybe 2 or 3, will confirm.";
    const det = parseReply(reply, QUESTIONS);
    const verified = verifyReplyProposals(reply, QUESTIONS, det, [
      proposal(2, "a", "Budget under ₹10k"),
      proposal(3, "b", "we only need 2 rounds"),
    ]);

    const bare = verified.unresolved.filter((item) => item.reason === "number with no letter");
    expect(bare.map((item) => item.token)).toEqual(expect.arrayContaining(["2", "3"]));
    expect(verified.unused.join(" ")).toContain("maybe");
  });

  it("still drops a bare question reference ('For 4,') once the AI answers that question", () => {
    const reply = "1c 2a 3b. For 4, milestone payments suit us.";
    const det = parseReply(reply, QUESTIONS);
    expect(det.unresolved).toEqual([{ token: "4", reason: "number with no letter" }]);

    const verified = verifyReplyProposals(reply, QUESTIONS, det, [
      proposal(4, "b", "milestone payments suit us"),
    ]);
    expect(verified.answers.map((a) => `${a.questionNumber}${a.letter}`)).toEqual(["1c", "2a", "3b", "4b"]);
    expect(verified.unresolved).toEqual([]);
  });

  it("does not let a numbered marker ('2.') swallow the first word of the next sentence", () => {
    const reply = "Rounds shayad 1 ya 2. Hosting aapko karna hoga.";
    const result = parseReply(reply, QUESTIONS);

    expect(result.unresolved).toEqual([{ token: "2.", reason: "number with no letter" }]);
    expect(result.unused).toContain("Hosting aapko karna hoga");
  });
});
