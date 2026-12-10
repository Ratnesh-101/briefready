import { describe, expect, it } from "vitest";
import type { Question } from "../src/core/questions";
import { answerToPoint, parseReply } from "../src/core/replyparser";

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

type TrickyReplyCase = {
  id: string;
  reply: string;
  expectedAnswers: string[]; // e.g. ["1b", "2c"]
  minUnresolved?: number;
  maxAnswers?: number;
};

// 40 extra tricky replies beyond eval/replies.json
const TRICKY_REPLIES: TrickyReplyCase[] = [
  // Emoji (1-5)
  { id: "qa-01", reply: "👍 1b 2a 🙏", expectedAnswers: ["1b", "2a"] },
  { id: "qa-02", reply: "🔥1a🔥 2c✨", expectedAnswers: ["1a", "2c"] },
  { id: "qa-03", reply: "1️⃣b 2️⃣a", expectedAnswers: [], minUnresolved: 1 },
  { id: "qa-04", reply: "👍👍🙏🙏", expectedAnswers: [], minUnresolved: 1 },
  { id: "qa-05", reply: "ok b a c d a b 🚀🎉", expectedAnswers: ["1b", "2a", "3c", "4d", "5a", "6b"] },

  // Uppercase & formatting variants (6-13)
  { id: "qa-06", reply: "1B 2C 3A 4D 5B 6A", expectedAnswers: ["1b", "2c", "3a", "4d", "5b", "6a"] },
  { id: "qa-07", reply: "1)b 2)c 3)a", expectedAnswers: ["1b", "2c", "3a"] },
  { id: "qa-08", reply: "q2: c", expectedAnswers: ["2c"] },
  { id: "qa-09", reply: "Q1: A, Q3: B, Q6: B", expectedAnswers: ["1a", "3b", "6b"] },
  { id: "qa-10", reply: "(1) b, (2) c, (5) a", expectedAnswers: ["1b", "2c", "5a"] },
  { id: "qa-11", reply: "1 - b; 2 - c; 4 - d", expectedAnswers: ["1b", "2c", "4d"] },
  { id: "qa-12", reply: "1b\r\n2a\r\n3c", expectedAnswers: ["1b", "2a", "3c"] },
  { id: "qa-13", reply: "*1b* _2a_ `3c`", expectedAnswers: ["1b", "2a", "3c"] },

  // Hindi / Hinglish (14-20)
  { id: "qa-14", reply: "pehla b dusra a", expectedAnswers: [], minUnresolved: 1 },
  { id: "qa-15", reply: "ek b do c teen a", expectedAnswers: [], minUnresolved: 1 },
  { id: "qa-16", reply: "१b २a", expectedAnswers: [], minUnresolved: 1 },
  { id: "qa-17", reply: "1b, 2a, shayad 3c", expectedAnswers: ["1b", "2a"], minUnresolved: 1 },
  { id: "qa-18", reply: "1b, 2a, 3c baad mein", expectedAnswers: ["1b", "2a"], minUnresolved: 1 },
  { id: "qa-19", reply: "1b, agar ho sake 2c", expectedAnswers: ["1b"], minUnresolved: 1 },
  { id: "qa-20", reply: "sir ji 1b 2a please", expectedAnswers: ["1b", "2a"] },

  // Mixed clean + invalid / ambiguous / out-of-range (21-28)
  { id: "qa-21", reply: "1b 2 a/b 3c", expectedAnswers: ["1b", "3c"], minUnresolved: 1 },
  { id: "qa-22", reply: "1b, 2a, 7c", expectedAnswers: ["1b", "2a"], minUnresolved: 1 },
  { id: "qa-23", reply: "1b, 0a, 3c", expectedAnswers: ["1b", "3c"], minUnresolved: 1 },
  { id: "qa-24", reply: "1b, 6c, 2a", expectedAnswers: ["1b", "2a"], minUnresolved: 1 },
  { id: "qa-25", reply: "1b, 2, 3c", expectedAnswers: ["1b", "3c"], minUnresolved: 1 },
  { id: "qa-26", reply: "1b, 2) call me, 3c", expectedAnswers: ["1b", "3c"], minUnresolved: 1 },
  { id: "qa-27", reply: "1b and i think 2c", expectedAnswers: [], minUnresolved: 2 },
  { id: "qa-28", reply: "1b, budget 5k", expectedAnswers: ["1b"], minUnresolved: 1 },

  // Empty / whitespace / invisible / free text (29-32)
  { id: "qa-29", reply: "   \n\t   ", expectedAnswers: [], minUnresolved: 1 },
  { id: "qa-30", reply: "\u200B\u200C\uFEFF", expectedAnswers: [], minUnresolved: 1 },
  { id: "qa-31", reply: "1-2 pages and online payment", expectedAnswers: [], minUnresolved: 1 },
  { id: "qa-32", reply: "option b for question 1", expectedAnswers: [], minUnresolved: 1 },

  // Only numbers (33-36)
  { id: "qa-33", reply: "1", expectedAnswers: [], minUnresolved: 1 },
  { id: "qa-34", reply: "1 2 3", expectedAnswers: [], minUnresolved: 3 },
  { id: "qa-35", reply: "1, 2, 3, 4, 5, 6", expectedAnswers: [], minUnresolved: 6 },
  { id: "qa-36", reply: "1) 2) 3)", expectedAnswers: [], minUnresolved: 3 },

  // Duplicates & conflicts (37-40)
  { id: "qa-37", reply: "1b 1b 2a", expectedAnswers: ["1b", "2a"] },
  { id: "qa-38", reply: "1b 2a 1c", expectedAnswers: ["2a"], minUnresolved: 2 },
  { id: "qa-39", reply: "1b 1c 1b", expectedAnswers: [], minUnresolved: 3 },
  { id: "qa-40", reply: "1b 2a 1b?", expectedAnswers: ["2a"], minUnresolved: 2 },
];

describe("reply parser: 40 extra tricky replies & never-guess assertions", () => {
  it("contains exactly 40 extra tricky cases", () => {
    expect(TRICKY_REPLIES).toHaveLength(40);
  });

  for (const tc of TRICKY_REPLIES) {
    it(`${tc.id}: "${tc.reply.replace(/\r?\n/g, "\\n")}"`, () => {
      const res = parseReply(tc.reply, QUESTIONS);
      const actual = res.answers
        .map((a) => `${a.questionNumber}${a.letter}`)
        .sort();
      expect(actual).toEqual([...tc.expectedAnswers].sort());

      if (tc.minUnresolved !== undefined) {
        expect(res.unresolved.length).toBeGreaterThanOrEqual(tc.minUnresolved);
      }
      if (tc.expectedAnswers.length === 0) {
        expect(res.unresolved.length).toBeGreaterThan(0);
      }

      // Every accepted answer must produce a valid confirmed point pointing to an option in QUESTIONS.
      for (const ans of res.answers) {
        const pt = answerToPoint(ans, tc.reply);
        expect(pt.label).toBe("confirmed");
        expect(pt.spans).toEqual([]);
        expect(pt.value).toBe(ans.optionLabel);
      }
    });
  }

  it(
    "leaves negated answers ('not 1b', 'no 1b') unresolved instead of confirming Q1=b",
    () => {
      const res = parseReply("not 1b, 2a", QUESTIONS);
      expect(res.answers.map((a) => `${a.questionNumber}${a.letter}`)).toEqual([
        "2a",
      ]);
      expect(res.unresolved.length).toBeGreaterThan(0);

      const noRes = parseReply("no 1b", QUESTIONS);
      expect(noRes.answers).toEqual([]);
      expect(noRes.unresolved.length).toBeGreaterThan(0);
    },
  );

  it(
    "leaves Hinglish negated answer ('1b nahi') unresolved instead of confirming Q1=b",
    () => {
      const res = parseReply("1b nahi, 2a", QUESTIONS);
      expect(res.answers.map((a) => `${a.questionNumber}${a.letter}`)).toEqual([
        "2a",
      ]);
      expect(res.unresolved.length).toBeGreaterThan(0);
    },
  );

  it(
    "leaves negative number token ('-1b') unresolved instead of parsing as positive Q1=b",
    () => {
      const res = parseReply("-1b", QUESTIONS);
      expect(res.answers).toEqual([]);
      expect(res.unresolved.length).toBeGreaterThan(0);

      const mixed = parseReply("-1b, 2a", QUESTIONS);
      expect(mixed.answers.map((a) => `${a.questionNumber}${a.letter}`)).toEqual([
        "2a",
      ]);
      expect(mixed.unresolved.map((u) => u.token)).toContain("-1b");
    },
  );

  it(
    "leaves range before option ('1-2 b') unresolved instead of parsing as Q2=b",
    () => {
      const res = parseReply("1-2 b", QUESTIONS);
      expect(res.answers).toEqual([]);
      expect(res.unresolved.length).toBeGreaterThan(0);

      const mixed = parseReply("1-2 b, 3c", QUESTIONS);
      expect(mixed.answers.map((a) => `${a.questionNumber}${a.letter}`)).toEqual([
        "3c",
      ]);
      expect(mixed.unresolved.map((u) => u.token)).toContain("1-2 b");
    },
  );
});
