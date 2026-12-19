import { describe, it, expect } from "vitest";
import type { Question } from "./questions";
import {
  answerToPoint,
  findDeterministicCoveredSpans,
  findUnusedParts,
  isConcreteFreeTextAnswer,
  parseReply,
  positionalReplyExpectedCount,
} from "./replyparser";

/**
 * Test-only positional fixture: six hand-written questions with options.
 */
const QUESTIONS: Question[] = [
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
    decision: "features",
    text: "How should people order or pay?",
    options: [
      { letter: "a", label: "WhatsApp button" },
      { letter: "b", label: "Order request form" },
      { letter: "c", label: "Online payment" },
      { letter: "d", label: "Other" },
    ],
  },
  {
    decision: "content_provider",
    text: "Who will provide the text and photos?",
    options: [
      { letter: "a", label: "You'll send them" },
      { letter: "b", label: "I write them" },
      { letter: "c", label: "A mix" },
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
    decision: "hosting_domain",
    text: "Hosting and domain?",
    options: [
      { letter: "a", label: "I already have them" },
      { letter: "b", label: "Please set them up" },
    ],
  },
];

type CleanExpectation = {
  questionNumber: number;
  letter: string;
  optionLabel: string;
  decision: Question["decision"];
};

const ans = (
  questionNumber: number,
  letter: string,
): CleanExpectation => {
  const question = QUESTIONS[questionNumber - 1];
  const option = question.options.find((opt) => opt.letter === letter);
  if (!option) {
    throw new Error(`Invalid test expectation Q${questionNumber}${letter}`);
  }
  return {
    questionNumber,
    letter,
    optionLabel: option.label,
    decision: question.decision,
  };
};

describe("parseReply — clean formats", () => {
  const cleanCases: {
    name: string;
    reply: string;
    expected: CleanExpectation[];
  }[] = [
    {
      name: "1. compact space-separated (1b 2a 3c)",
      reply: "1b 2a 3c",
      expected: [ans(1, "b"), ans(2, "a"), ans(3, "c")],
    },
    {
      name: "2. hyphenated with commas (1-b, 2-a)",
      reply: "1-b, 2-a",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "3. closing parenthesis with space (1) b 2) a)",
      reply: "1) b 2) a",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "4. dot without space (1.b 2.a)",
      reply: "1.b 2.a",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "5. dot with space (1. b, 2. a)",
      reply: "1. b, 2. a",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "6. colon without space (1:b 2:a)",
      reply: "1:b 2:a",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "7. colon with space (1: b, 2: a)",
      reply: "1: b, 2: a",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "8. Q prefix uppercase with space (Q1 b Q2 a)",
      reply: "Q1 b Q2 a",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "9. Q prefix lowercase compact (q1b q2a q3c)",
      reply: "q1b q2a q3c",
      expected: [ans(1, "b"), ans(2, "a"), ans(3, "c")],
    },
    {
      name: "10. spaces around hyphen (1 - b, 2 - a)",
      reply: "1 - b, 2 - a",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "11. uppercase letters (1B 2A)",
      reply: "1B 2A",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "12. comma-separated no spaces (1b,2a,3c)",
      reply: "1b,2a,3c",
      expected: [ans(1, "b"), ans(2, "a"), ans(3, "c")],
    },
    {
      name: "13. one per line compact",
      reply: "1b\n2a\n3c",
      expected: [ans(1, "b"), ans(2, "a"), ans(3, "c")],
    },
    {
      name: "14. one per line all 6 with dots",
      reply: "1. b\n2. a\n3. c\n4. b\n5. a\n6. b",
      expected: [
        ans(1, "b"),
        ans(2, "a"),
        ans(3, "c"),
        ans(4, "b"),
        ans(5, "a"),
        ans(6, "b"),
      ],
    },
    {
      name: "15. emojis and filler words (ok 1b thanks 2a 👍)",
      reply: "ok 1b thanks 2a 👍",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "16. greeting, mixed punctuation, and emoji",
      reply: "Hi please 1) b, 2: a, sure 6a 🙏",
      expected: [ans(1, "b"), ans(2, "a"), ans(6, "a")],
    },
    {
      name: "17. same question answered twice with same letter accepted once",
      reply: "1b 2a 1b",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "18. same question twice with different case accepted once",
      reply: "1b 2a 1B",
      expected: [ans(1, "b"), ans(2, "a")],
    },
    {
      name: "19. positional letters separated by spaces",
      reply: "b a c d a b",
      expected: [
        ans(1, "b"),
        ans(2, "a"),
        ans(3, "c"),
        ans(4, "d"),
        ans(5, "a"),
        ans(6, "b"),
      ],
    },
    {
      name: "20. positional letters separated by commas",
      reply: "b, a, c, d, a, b",
      expected: [
        ans(1, "b"),
        ans(2, "a"),
        ans(3, "c"),
        ans(4, "d"),
        ans(5, "a"),
        ans(6, "b"),
      ],
    },
    {
      name: "21. positional compact string of letters (bacdab)",
      reply: "bacdab",
      expected: [
        ans(1, "b"),
        ans(2, "a"),
        ans(3, "c"),
        ans(4, "d"),
        ans(5, "a"),
        ans(6, "b"),
      ],
    },
    {
      name: "22. positional with fillers, punctuation, and emoji",
      reply: "ok b, a, c, d, a, b thanks 👍",
      expected: [
        ans(1, "b"),
        ans(2, "a"),
        ans(3, "c"),
        ans(4, "d"),
        ans(5, "a"),
        ans(6, "b"),
      ],
    },
    {
      name: "23. positional uppercase letters",
      reply: "B A C D A B",
      expected: [
        ans(1, "b"),
        ans(2, "a"),
        ans(3, "c"),
        ans(4, "d"),
        ans(5, "a"),
        ans(6, "b"),
      ],
    },
    {
      name: "24. numbered answers out of order (6b 1a)",
      reply: "6b 1a",
      expected: [ans(6, "b"), ans(1, "a")],
    },
  ];

  it.each(cleanCases)("$name", ({ reply, expected }) => {
    const result = parseReply(reply, QUESTIONS);
    expect(result.unresolved).toEqual([]);
    expect(result.answers).toHaveLength(expected.length);
    expect(
      result.answers.map((a) => ({
        questionNumber: a.questionNumber,
        letter: a.letter,
        optionLabel: a.optionLabel,
        decision: a.decision,
      })),
    ).toEqual(expected);
  });
});

describe("parseReply — ambiguous and unresolved replies (never guess)", () => {
  const ambiguousCases: {
    name: string;
    reply: string;
    expectedConfirmedQuestions: number[];
    expectedUnresolvedTokens: string[];
    expectedReasonSubstring: string;
  }[] = [
    {
      name: "1. hedge word between two answers without punctuation (1b maybe 2c)",
      reply: "1b maybe 2c",
      expectedConfirmedQuestions: [1],
      expectedUnresolvedTokens: ["2c"],
      expectedReasonSubstring: "hedged",
    },
    {
      name: "2. hedge word after comma only affects the hedged clause (1b, maybe 2c)",
      reply: "1b, maybe 2c",
      expectedConfirmedQuestions: [1],
      expectedUnresolvedTokens: ["2c"],
      expectedReasonSubstring: "hedged",
    },
    {
      name: "3. hedge word before comma only affects the hedged clause (1b maybe, 2c)",
      reply: "1b maybe, 2c",
      expectedConfirmedQuestions: [2],
      expectedUnresolvedTokens: ["1b"],
      expectedReasonSubstring: "hedged",
    },
    {
      name: "4. two letters with 'and' for one question (2 a and b)",
      reply: "2 a and b",
      expectedConfirmedQuestions: [],
      expectedUnresolvedTokens: ["2 a and b"],
      expectedReasonSubstring: "multiple",
    },
    {
      name: "5. two letters with 'or' between valid neighbours (1b 2 a or b 3c)",
      reply: "1b 2 a or b 3c",
      expectedConfirmedQuestions: [1, 3],
      expectedUnresolvedTokens: ["2 a or b"],
      expectedReasonSubstring: "multiple",
    },
    {
      name: "6. two letters with slash (2 a/b)",
      reply: "2 a/b",
      expectedConfirmedQuestions: [],
      expectedUnresolvedTokens: ["2 a/b"],
      expectedReasonSubstring: "multiple",
    },
    {
      name: "7. same question answered twice with different letters (1b 2a 1c)",
      reply: "1b 2a 1c",
      expectedConfirmedQuestions: [2],
      expectedUnresolvedTokens: ["1b", "1c"],
      expectedReasonSubstring: "conflicting",
    },
    {
      name: "8. question number above range (7a)",
      reply: "7a",
      expectedConfirmedQuestions: [],
      expectedUnresolvedTokens: ["7a"],
      expectedReasonSubstring: "out of range",
    },
    {
      name: "9. question number 0 out of range alongside valid answer (0a 2b)",
      reply: "0a 2b",
      expectedConfirmedQuestions: [2],
      expectedUnresolvedTokens: ["0a"],
      expectedReasonSubstring: "out of range",
    },
    {
      name: "10. number with no letter (1 2a 3c)",
      reply: "1 2a 3c",
      expectedConfirmedQuestions: [2, 3],
      expectedUnresolvedTokens: ["1"],
      expectedReasonSubstring: "number with no letter",
    },
    {
      name: "11. Q-number with no letter (Q1, 2a)",
      reply: "Q1, 2a",
      expectedConfirmedQuestions: [2],
      expectedUnresolvedTokens: ["Q1"],
      expectedReasonSubstring: "number with no letter",
    },
    {
      name: "12. invalid option letter for that question (6c — Q6 only has a, b)",
      reply: "6c",
      expectedConfirmedQuestions: [],
      expectedUnresolvedTokens: ["6c"],
      expectedReasonSubstring: "no such option",
    },
    {
      name: "13. positional count mismatch with spaces (b a a)",
      reply: "b a a",
      expectedConfirmedQuestions: [],
      expectedUnresolvedTokens: ["b a a"],
      expectedReasonSubstring: "letter count does not match",
    },
    {
      name: "14. positional count mismatch compact (bac)",
      reply: "bac",
      expectedConfirmedQuestions: [],
      expectedUnresolvedTokens: ["bac"],
      expectedReasonSubstring: "letter count does not match",
    },
    {
      name: "15. free text with no answer tokens",
      reply: "Let's discuss this on a quick call tomorrow",
      expectedConfirmedQuestions: [],
      expectedUnresolvedTokens: [
        "Let's discuss this on a quick call tomorrow",
      ],
      expectedReasonSubstring: "no answer found",
    },
    {
      name: "16. negated answer (not 1b, 2a)",
      reply: "not 1b, 2a",
      expectedConfirmedQuestions: [2],
      expectedUnresolvedTokens: ["1b"],
      expectedReasonSubstring: "negated",
    },
    {
      name: "17. Hinglish negated answer (1b nahi, 2a)",
      reply: "1b nahi, 2a",
      expectedConfirmedQuestions: [2],
      expectedUnresolvedTokens: ["1b"],
      expectedReasonSubstring: "negated",
    },
    {
      name: "18. negative number token (-1b)",
      reply: "-1b",
      expectedConfirmedQuestions: [],
      expectedUnresolvedTokens: ["-1b"],
      expectedReasonSubstring: "negative",
    },
    {
      name: "19. range before option (1-2 b)",
      reply: "1-2 b",
      expectedConfirmedQuestions: [],
      expectedUnresolvedTokens: ["1-2 b"],
      expectedReasonSubstring: "range",
    },
  ];

  it.each(ambiguousCases)(
    "$name",
    ({
      reply,
      expectedConfirmedQuestions,
      expectedUnresolvedTokens,
      expectedReasonSubstring,
    }) => {
      const result = parseReply(reply, QUESTIONS);
      expect(result.answers.map((a) => a.questionNumber)).toEqual(
        expectedConfirmedQuestions,
      );
      expect(result.unresolved.map((u) => u.token)).toEqual(
        expectedUnresolvedTokens,
      );
      expect(
        result.unresolved.some((u) =>
          u.reason.includes(expectedReasonSubstring),
        ),
      ).toBe(true);
    },
  );
});

/**
 * Eight questions: the first six are the main list, the last two are optional.
 * Question 2 is the free-text deadline (no options), so it has no letter.
 * The main list has five questions with options (1, 3, 4, 5, 6).
 */
const POSITIONAL_LIST: Question[] = [
  QUESTIONS[0],
  { decision: "deadline", text: "What date do you need it by?", options: [] },
  QUESTIONS[1],
  QUESTIONS[3],
  QUESTIONS[4],
  QUESTIONS[2],
  QUESTIONS[5],
  {
    decision: "maintenance",
    text: "Maintenance after launch?",
    options: [
      { letter: "a", label: "Not needed" },
      { letter: "b", label: "1 month included" },
      { letter: "c", label: "Monthly plan" },
    ],
  },
];

describe("parseReply â€” positional replies map to the main list with options", () => {
  it("reports the exact expected positional letter count for the shown main list", () => {
    expect(positionalReplyExpectedCount(POSITIONAL_LIST)).toBe(5);
  });
  it("maps letters in order onto main-list questions, skipping the free-text deadline", () => {
    const result = parseReply("b a c a b", POSITIONAL_LIST);
    expect(result.unresolved).toEqual([]);
    expect(result.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
      [3, "a"],
      [4, "c"],
      [5, "a"],
      [6, "b"],
    ]);
  });

  it.each([
    ["one letter too many", "b a c a b c"],
    ["one letter too few", "b a c a"],
    ["optional questions answered by letter", "b a c a b c a"],
  ])("does not guess when the count is wrong (%s)", (_name, reply) => {
    const result = parseReply(reply, POSITIONAL_LIST);
    expect(result.answers).toEqual([]);
    expect(result.unresolved.map((u) => u.token)).toEqual([reply.trim()]);
    expect(result.unresolved[0].reason).toContain("letter count does not match");
  });

  it("leaves a letter that is not an option unresolved and keeps the others", () => {
    const result = parseReply("b a z a b", POSITIONAL_LIST);
    expect(result.answers.map((a) => a.questionNumber)).toEqual([1, 3, 5, 6]);
    expect(result.unresolved).toEqual([
      { token: "z", reason: "no such option" },
    ]);
  });

  it("keeps numbered replies working on the same list", () => {
    const result = parseReply("1b 3a 8c", POSITIONAL_LIST);
    expect(result.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
      [3, "a"],
      [8, "c"],
    ]);
  });
});

describe("answerToPoint", () => {
  it("builds a confirmed VerifiedPoint with reply evidence and empty spans", () => {
    const replyText = "1b 2a";
    const parsed = parseReply(replyText, QUESTIONS);
    expect(parsed.answers).toHaveLength(2);

    const point = answerToPoint(parsed.answers[0], replyText);
    expect(point).toEqual({
      id: "reply-q1",
      decision: "pages",
      value: "3–5",
      label: "confirmed",
      reason: 'Client reply "1b" = 3–5',
      quotes: ["1b"],
      spans: [],
      snapped: false,
    });
  });

  it("preserves grounded free-text quotes in VerifiedPoint.quotes and reason", () => {
    const replyText = "3-5 pages chahiye";
    const point = answerToPoint(
      {
        questionNumber: 1,
        letter: "b",
        token: "3-5 pages chahiye",
        optionLabel: "3–5",
        decision: "pages",
        quote: "3-5 pages chahiye",
      },
      replyText,
    );
    expect(point).toEqual({
      id: "reply-q1",
      decision: "pages",
      value: "3–5",
      label: "confirmed",
      reason: 'Client reply "3-5 pages chahiye" = 3–5',
      quotes: ["3-5 pages chahiye"],
      spans: [],
      snapped: false,
    });

    const withDistinctToken = answerToPoint(
      {
        questionNumber: 1,
        letter: "b",
        token: "1b",
        optionLabel: "3–5",
        decision: "pages",
        quote: "3-5 pages",
      },
      "1b (3-5 pages)",
    );
    expect(withDistinctToken.quotes).toEqual(["3-5 pages"]);
    expect(withDistinctToken.reason).toBe('Client reply "3-5 pages" (1b) = 3–5');
  });
});

describe("replyparser exported helpers", () => {
  it("validates concrete deadline free-text answers including kal tak and Hinglish durations", () => {
    expect(isConcreteFreeTextAnswer("deadline", "15 Jan")).toBe(true);
    expect(isConcreteFreeTextAnswer("deadline", "kal tak")).toBe(true);
    expect(isConcreteFreeTextAnswer("deadline", "do hafte")).toBe(true);
    expect(isConcreteFreeTextAnswer("deadline", "end of month")).toBe(true);
    expect(isConcreteFreeTextAnswer("deadline", "kal")).toBe(false);
    expect(isConcreteFreeTextAnswer("deadline", "asap")).toBe(false);
  });

  it("computes deterministic covered spans and uncovered non-filler parts", () => {
    const reply = "1b, also need GST invoice";
    const spans = findDeterministicCoveredSpans(reply, QUESTIONS);
    expect(spans).toEqual([{ start: 0, end: 2 }]);
    expect(findUnusedParts(reply, spans)).toEqual(["also need GST invoice"]);

    const positional = "b a c d a b";
    const posSpans = findDeterministicCoveredSpans(positional, QUESTIONS);
    expect(posSpans).toEqual([{ start: 0, end: positional.length }]);
    expect(findUnusedParts(positional, posSpans)).toEqual([]);
  });

  it("keeps a short meaningful fragment after punctuation in unmatched reply text", () => {
    const reply = "1b. Logo color: navy.";
    const spans = findDeterministicCoveredSpans(reply, QUESTIONS);
    expect(findUnusedParts(reply, spans)).toContain("Logo color: navy");
  });

  it("preserves unmatched replies written in non-Latin scripts", () => {
    const reply = "1b. कृपया रंग नीला रखें";
    const spans = findDeterministicCoveredSpans(reply, QUESTIONS);
    expect(findUnusedParts(reply, spans)).toEqual(["कृपया रंग नीला रखें"]);
  });

  it("never splits unused text at commas or periods inside numbers like ₹15,000 and decimals like 2.5", () => {
    const withAmountAndDecimal = parseReply(
      "1b, around ₹15,000 and 2.5 weeks delivery.",
      QUESTIONS,
    );
    expect(withAmountAndDecimal.answers).toHaveLength(1);
    expect(withAmountAndDecimal.answers[0]).toMatchObject({
      questionNumber: 1,
      letter: "b",
    });
    expect(withAmountAndDecimal.unresolved).toEqual([]);
    expect(withAmountAndDecimal.unused).toEqual([
      "around ₹15,000 and 2.5 weeks delivery",
    ]);

    const multiSentence = parseReply(
      "1b, around ₹15,000. Need 2.5 weeks and 20-40k.",
      QUESTIONS,
    );
    expect(multiSentence.unresolved).toEqual([]);
    expect(multiSentence.unused).toEqual([
      "around ₹15,000",
      "Need 2.5 weeks and 20-40k",
    ]);

    expect(
      findUnusedParts("around ₹15,000, 1,000 advance, 2.5 days, 20-40k", []),
    ).toEqual(["around ₹15,000, 1,000 advance, 2.5 days, 20-40k"]);
  });

  it("leaves Hinglish and English conditional answers hedged in unresolved", () => {
    const cases: [string, string][] = [
      ["4b scope simple ho toh", "ho toh"],
      ["Agar scope simple ho, toh 4b", "agar"],
      ["4b jab tak confirm nahi hota", "jab tak"],
      ["4b depends on scope", "depends on"],
      ["4b unless more pages", "unless"],
    ];

    for (const [reply, expectedHedge] of cases) {
      const result = parseReply(reply, QUESTIONS);
      expect(result.answers).toEqual([]);
      expect(result.unresolved).toEqual([
        { token: "4b", reason: "hedged answer", hedge: expectedHedge },
      ]);
    }
  });
});
