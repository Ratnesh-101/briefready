import { describe, expect, it } from "vitest";
import type { Question } from "./questions";
import { answerToPoint, parseReply } from "./replyparser";

const QUESTIONS_WITH_DEADLINE: Question[] = [
  {
    decision: "pages",
    text: "How many pages?",
    options: [
      { letter: "a", label: "1–2" },
      { letter: "b", label: "3–5" },
      { letter: "c", label: "6–8" },
      { letter: "d", label: "More" },
    ],
  },
  {
    decision: "budget",
    text: "What budget range?",
    options: [
      { letter: "a", label: "under ₹10k" },
      { letter: "b", label: "₹10–20k" },
      { letter: "c", label: "₹20–40k" },
      { letter: "d", label: "above ₹40k" },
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
    decision: "deadline",
    text: "What date do you need it by?",
    options: [],
  },
];

const THREE_MC_QUESTIONS = QUESTIONS_WITH_DEADLINE.slice(0, 3);

describe("replyparser regressions (Verifier #8 [MED])", () => {
  it("parses concrete free-text deadline answers and rejects hedged/vague/conflicting ones", () => {
    const clean = parseReply("1b, 4) 15 Jan", QUESTIONS_WITH_DEADLINE);
    expect(clean.unresolved).toEqual([]);
    expect(clean.answers).toEqual([
      {
        questionNumber: 1,
        letter: "b",
        token: "1b",
        optionLabel: "3–5",
        decision: "pages",
      },
      {
        questionNumber: 4,
        letter: "",
        token: "4) 15 Jan",
        optionLabel: "15 Jan",
        decision: "deadline",
      },
    ]);
    expect(answerToPoint(clean.answers[1], "1b, 4) 15 Jan")).toMatchObject({
      decision: "deadline",
      value: "15 Jan",
      label: "confirmed",
      reason: 'Client reply "4) 15 Jan" = 15 Jan',
    });

    const hedged = parseReply("4) maybe 15 Jan", QUESTIONS_WITH_DEADLINE);
    expect(hedged.answers).toEqual([]);
    expect(hedged.unresolved).toHaveLength(1);

    const vague = parseReply("4) asap", QUESTIONS_WITH_DEADLINE);
    expect(vague.answers).toEqual([]);
    expect(vague.unresolved[0].reason).toBe("no concrete date given");

    const conflicting = parseReply(
      "4) 15 Jan, 4) 20 Jan",
      QUESTIONS_WITH_DEADLINE,
    );
    expect(conflicting.answers).toEqual([]);
    expect(conflicting.unresolved).toHaveLength(2);

    const invalidLetter = parseReply("4b", QUESTIONS_WITH_DEADLINE);
    expect(invalidLetter.answers).toEqual([]);
    expect(invalidLetter.unresolved[0].reason).toBe("no such option");
  });

  it("does not mis-confirm '1 a week', '1/2 b', '1.2 b', or dictionary words like 'bad'/'cab'", () => {
    const aWeek = parseReply("1 a week", THREE_MC_QUESTIONS);
    expect(aWeek.answers).toEqual([]);

    const slashFrac = parseReply("1/2 b", THREE_MC_QUESTIONS);
    expect(slashFrac.answers).toEqual([]);
    expect(slashFrac.unresolved).toEqual([
      { token: "1/2 b", reason: "range before option" },
    ]);

    const dotFrac = parseReply("1.2 b", THREE_MC_QUESTIONS);
    expect(dotFrac.answers).toEqual([]);
    expect(dotFrac.unresolved).toEqual([
      { token: "1.2 b", reason: "range before option" },
    ]);

    const dictBad = parseReply("bad", THREE_MC_QUESTIONS);
    expect(dictBad.answers).toEqual([]);
    expect(dictBad.unresolved[0].reason).toBe("no answer found");

    const dictCab = parseReply("cab", THREE_MC_QUESTIONS);
    expect(dictCab.answers).toEqual([]);
  });

  it("propagates clause-level hedges across multiple tokens, accepts 'no problem', and ignores prose integers like 'budget 15000'", () => {
    const hedgedClause = parseReply("1b 2a maybe", THREE_MC_QUESTIONS);
    expect(hedgedClause.answers).toEqual([]);
    expect(hedgedClause.unresolved.map((u) => u.token)).toEqual(["1b", "2a"]);

    const noProblem = parseReply("1b no problem", THREE_MC_QUESTIONS);
    expect(noProblem.unresolved).toEqual([]);
    expect(noProblem.answers.map((a) => `${a.questionNumber}${a.letter}`)).toEqual([
      "1b",
    ]);

    const proseInt = parseReply("1b 2a budget 15000", THREE_MC_QUESTIONS);
    expect(proseInt.unresolved).toEqual([]);
    expect(proseInt.answers.map((a) => `${a.questionNumber}${a.letter}`)).toEqual([
      "1b",
      "2a",
    ]);
  });
});
