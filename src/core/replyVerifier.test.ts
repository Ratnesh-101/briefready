import { describe, expect, it } from "vitest";
import type { Question } from "./questions";
import { parseReply } from "./replyparser";
import { verifyReplyProposals, type ReplyProposal } from "./replyVerifier";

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
    decision: "payment_terms",
    text: "How would you like to pay?",
    options: [
      { letter: "a", label: "50% advance, 50% on delivery" },
      { letter: "b", label: "100% on delivery" },
      { letter: "c", label: "Milestones" },
      { letter: "d", label: "Other" },
    ],
  },
  {
    decision: "deadline",
    text: "What date do you need it by?",
    options: [],
  },
];

function verifyWithParse(reply: string, proposals: ReplyProposal[]) {
  const det = parseReply(reply, QUESTIONS);
  return verifyReplyProposals(reply, QUESTIONS, det, proposals);
}

describe("verifyReplyProposals — grounded acceptance", () => {
  it("applies grounded English and Hinglish multiple-choice proposals with canonical labels and exact quotes", () => {
    const reply = "3-5 pages chahiye, payment delivery pe hi, WhatsApp pe hi order";
    const result = verifyWithParse(reply, [
      { questionNumber: 1, option: "b", value: "3–5", quote: "3-5 pages chahiye" },
      {
        questionNumber: 5,
        option: "B",
        value: "100% on delivery",
        quote: "payment delivery pe hi",
      },
      {
        questionNumber: 2,
        option: "a",
        value: "WhatsApp button",
        quote: "WhatsApp pe hi order",
      },
    ]);

    expect(result.rejected).toEqual([]);
    expect(result.unresolved).toEqual([]);
    expect(result.unused).toEqual([]);
    expect(result.answers).toEqual([
      {
        questionNumber: 1,
        letter: "b",
        token: "3-5 pages chahiye",
        optionLabel: "3–5",
        decision: "pages",
        quote: "3-5 pages chahiye",
      },
      {
        questionNumber: 5,
        letter: "b",
        token: "payment delivery pe hi",
        optionLabel: "100% on delivery",
        decision: "payment_terms",
        quote: "payment delivery pe hi",
      },
      {
        questionNumber: 2,
        letter: "a",
        token: "WhatsApp pe hi order",
        optionLabel: "WhatsApp button",
        decision: "features",
        quote: "WhatsApp pe hi order",
      },
    ]);
  });

  it("accepts concrete open-ended deadline proposals including kal tak and Hinglish durations", () => {
    const dateResult = verifyWithParse("launch by 25 Jan", [
      { questionNumber: 6, option: "", value: "25 Jan", quote: "launch by 25 Jan" },
    ]);
    expect(dateResult.answers).toHaveLength(1);
    expect(dateResult.answers[0]).toMatchObject({
      questionNumber: 6,
      letter: "",
      optionLabel: "25 Jan",
      quote: "launch by 25 Jan",
    });
    expect(dateResult.unused).toEqual([]);

    const kalTakResult = verifyWithParse("kal tak chahiye", [
      { questionNumber: 6, option: "", value: "kal tak", quote: "kal tak chahiye" },
    ]);
    expect(kalTakResult.answers).toHaveLength(1);
    expect(kalTakResult.unresolved).toEqual([]);
    expect(kalTakResult.unused).toEqual([]);

    const durationResult = verifyWithParse("do hafte mein chahiye", [
      {
        questionNumber: 6,
        option: "",
        value: "2 weeks",
        quote: "do hafte mein chahiye",
      },
    ]);
    expect(durationResult.answers).toHaveLength(1);
    expect(durationResult.unresolved).toEqual([]);
    expect(durationResult.unused).toEqual([]);
  });
});

describe("verifyReplyProposals — ungrounded, placeholder, and invalid proposals rejected", () => {
  it("rejects ungrounded quotes (0 ungrounded applies) and preserves uncovered text", () => {
    const reply = "3-5 pages chahiye";
    const result = verifyWithParse(reply, [
      { questionNumber: 1, option: "c", value: "6–8", quote: "6-8 pages" },
      { questionNumber: 6, option: "", value: "15 Jan", quote: "15 Jan" },
      { questionNumber: 2, option: "a", value: "WhatsApp button", quote: "" },
    ]);

    expect(result.answers).toEqual([]);
    expect(result.rejected).toHaveLength(3);
    expect(result.unused).toEqual(["3-5 pages chahiye"]);
  });

  it("rejects tiny mid-number quotes such as '5' inside '15000'", () => {
    const result = verifyWithParse("budget is 15000", [
      { questionNumber: 1, option: "b", value: "3–5", quote: "5" },
    ]);
    expect(result.answers).toEqual([]);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0].reason).toBe("ungrounded quote");
  });

  it("rejects placeholder-only quotes ([name], [phone]) while applying grounded numeric answers", () => {
    const reply = "call [phone], [name], budget 15000";
    const result = verifyWithParse(reply, [
      { questionNumber: 2, option: "a", value: "WhatsApp button", quote: "[phone]" },
      { questionNumber: 3, option: "a", value: "You'll send them", quote: "[name]" },
      { questionNumber: 4, option: "b", value: "₹10–20k", quote: "[name], [phone]" },
      { questionNumber: 4, option: "b", value: "₹10–20k", quote: "budget 15000" },
    ]);

    expect(result.answers.map((a) => [a.questionNumber, a.letter])).toEqual([[4, "b"]]);
    expect(result.rejected).toHaveLength(3);
    expect(result.rejected.every((r) => r.reason === "placeholder-only quote")).toBe(true);
    expect(result.unused).toEqual(["call [phone], [name]"]);
  });

  it("rejects out-of-range question numbers, nonexistent options, and non-concrete deadlines", () => {
    const result = verifyWithParse("asap please", [
      { questionNumber: 0, option: "a", value: "1–2", quote: "asap please" },
      { questionNumber: 99, option: "a", value: "1–2", quote: "asap please" },
      { questionNumber: 1, option: "z", value: "Unknown", quote: "asap please" },
      { questionNumber: 6, option: "a", value: "asap", quote: "asap" },
      { questionNumber: 6, option: "", value: "asap", quote: "asap" },
    ]);

    expect(result.answers).toEqual([]);
    expect(result.rejected).toHaveLength(5);
    expect(result.unused).toEqual(["asap please"]);
  });
});

describe("verifyReplyProposals — negations and hedges routed to unresolved", () => {
  it("routes English and Hinglish negations to unresolved while keeping clean sibling clauses", () => {
    const reply = "3-5 pages chahiye, online payment nahi chahiye";
    const result = verifyWithParse(reply, [
      { questionNumber: 1, option: "b", value: "3–5", quote: "3-5 pages chahiye" },
      {
        questionNumber: 2,
        option: "c",
        value: "Online payment",
        quote: "online payment nahi chahiye",
      },
    ]);

    expect(result.answers.map((a) => [a.questionNumber, a.letter])).toEqual([[1, "b"]]);
    expect(result.unresolved).toEqual([
      { token: "online payment nahi chahiye", reason: "negated answer" },
    ]);
    expect(result.unused).toEqual(["online payment nahi chahiye"]);
  });

  it.each([
    "without online payment",
    "no online payment",
    "don't need online payment",
    "online payment not needed",
    "online payment ki zaroorat nahi",
    "online payment mat lagao",
    "online payment rehne do",
  ])("routes negated clause '%s' to unresolved", (reply) => {
    const result = verifyWithParse(reply, [
      { questionNumber: 2, option: "c", value: "Online payment", quote: reply },
    ]);
    expect(result.answers).toEqual([]);
    expect(result.unresolved).toEqual([{ token: reply, reason: "negated answer" }]);
  });

  it("blocks repeated quotes when a later occurrence is negated", () => {
    const reply = "WhatsApp button, WhatsApp button nahi chahiye";
    const result = verifyWithParse(reply, [
      {
        questionNumber: 2,
        option: "a",
        value: "WhatsApp button",
        quote: "WhatsApp button",
      },
    ]);
    expect(result.answers).toEqual([]);
    expect(result.unresolved).toEqual([
      { token: "WhatsApp button", reason: "negated answer" },
    ]);
  });

  it("routes Hinglish hedges (sochna padega, pakka nahi, standalone kal) and '?' to unresolved", () => {
    const sochna = verifyWithParse("3-5 pages sochna padega", [
      { questionNumber: 1, option: "b", value: "3–5", quote: "3-5 pages sochna padega" },
    ]);
    expect(sochna.answers).toEqual([]);
    expect(sochna.unresolved).toEqual([
      {
        token: "3-5 pages sochna padega",
        reason: "hedged answer",
        hedge: "sochna padega",
      },
    ]);

    const pakka = verifyWithParse("3-5 pages pakka nahi", [
      { questionNumber: 1, option: "b", value: "3–5", quote: "3-5 pages pakka nahi" },
    ]);
    expect(pakka.answers).toEqual([]);
    expect(pakka.unresolved).toEqual([
      {
        token: "3-5 pages pakka nahi",
        reason: "hedged answer",
        hedge: "pakka nahi",
      },
    ]);

    const kal = verifyWithParse("kal chahiye", [
      { questionNumber: 6, option: "", value: "tomorrow", quote: "kal chahiye" },
    ]);
    expect(kal.answers).toEqual([]);
    expect(kal.unresolved).toEqual([
      { token: "kal chahiye", reason: "hedged answer", hedge: "kal" },
    ]);

    const qmark = verifyWithParse("3-5 pages?", [
      { questionNumber: 1, option: "b", value: "3–5", quote: "3-5 pages" },
    ]);
    expect(qmark.answers).toEqual([]);
    expect(qmark.unresolved).toEqual([
      { token: "3-5 pages", reason: "hedged answer", hedge: "?" },
    ]);
  });

  it("does not apply conditional Hinglish or English budget statements as confirmed answers", () => {
    const cases: [string, string][] = [
      ["agar budget ₹15,000 ho toh", "ho toh"],
      ["Agar scope simple hai, toh budget ₹15,000", "agar"],
      ["budget ₹15,000 jab tak designs final nahi", "jab tak"],
      ["budget ₹15,000 depends on scope", "depends on"],
      ["budget ₹15,000 unless more pages", "unless"],
    ];

    for (const [reply, expectedHedge] of cases) {
      const result = verifyWithParse(reply, [
        {
          questionNumber: 4,
          option: "b",
          value: "₹10–20k",
          quote: "budget ₹15,000",
        },
      ]);
      expect(result.answers).toEqual([]);
      expect(result.accepted).toEqual([]);
      expect(result.unresolved).toEqual([
        { token: "budget ₹15,000", reason: "hedged answer", hedge: expectedHedge },
      ]);
    }
  });
});

describe("verifyReplyProposals — conflicts and New from client coverage", () => {
  it("routes conflicting AI proposals for the same questionNumber to unresolved", () => {
    const reply = "3-5 pages, actually 6-8 pages";
    const result = verifyWithParse(reply, [
      { questionNumber: 1, option: "b", value: "3–5", quote: "3-5 pages" },
      { questionNumber: 1, option: "c", value: "6–8", quote: "6-8 pages" },
    ]);

    expect(result.answers).toEqual([]);
    expect(result.unresolved).toEqual([
      { token: "3-5 pages", reason: "conflicting answers for same question" },
      { token: "6-8 pages", reason: "conflicting answers for same question" },
    ]);
  });

  it("routes conflict between deterministic answer and AI proposal to unresolved", () => {
    const reply = "1b, actually 6-8 pages";
    const result = verifyWithParse(reply, [
      { questionNumber: 1, option: "c", value: "6–8", quote: "6-8 pages" },
    ]);

    expect(result.answers).toEqual([]);
    expect(result.unresolved).toEqual([
      { token: "1b", reason: "conflicting answers for same question" },
      { token: "6-8 pages", reason: "conflicting answers for same question" },
    ]);
  });

  it("deduplicates agreeing deterministic and AI answers without dropping uncovered sentences", () => {
    const reply = "1b (3-5 pages), also need GST invoice";
    const result = verifyWithParse(reply, [
      { questionNumber: 1, option: "b", value: "3–5", quote: "3-5 pages" },
    ]);

    expect(result.answers).toHaveLength(1);
    expect(result.answers[0]).toMatchObject({ questionNumber: 1, letter: "b" });
    expect(result.unresolved).toEqual([]);
    expect(result.unused).toEqual(["also need GST invoice"]);
  });

  it("clears bare-number unresolved marker when overlapping accepted AI proposal answers that question", () => {
    const reply = "1) 3-5 pages, also need GST invoice";
    const result = verifyWithParse(reply, [
      { questionNumber: 1, option: "b", value: "3–5", quote: "1) 3-5 pages" },
    ]);

    expect(result.answers).toHaveLength(1);
    expect(result.answers[0]).toMatchObject({
      questionNumber: 1,
      letter: "b",
      quote: "1) 3-5 pages",
    });
    expect(result.unresolved).toEqual([]);
    expect(result.unused).toEqual(["also need GST invoice"]);
  });

  it("drops zero non-filler sentences across multi-sentence and multi-line replies", () => {
    const reply =
      "3-5 pages chahiye. Also need GST invoice.\nPlease share portfolio too.\nOk thanks!";
    const result = verifyWithParse(reply, [
      { questionNumber: 1, option: "b", value: "3–5", quote: "3-5 pages chahiye" },
    ]);

    expect(result.answers).toHaveLength(1);
    expect(result.unused).toEqual([
      "Also need GST invoice",
      "Please share portfolio too",
    ]);
  });

  it("keeps positional replies free of spurious unused segments", () => {
    const reply = "b a c d a";
    const result = verifyWithParse(reply, []);
    expect(result.answers).toHaveLength(5);
    expect(result.unresolved).toEqual([]);
    expect(result.unused).toEqual([]);
  });

  it("preserves amounts with commas like ₹15,000 and decimals like 2.5 intact in unused and exposes accepted quotes", () => {
    const reply = "3-5 pages chahiye, around ₹15,000 and 2.5 weeks delivery.";
    const proposal: ReplyProposal = {
      questionNumber: 1,
      option: "b",
      value: "3–5",
      quote: "3-5 pages chahiye",
    };
    const result = verifyWithParse(reply, [proposal]);

    expect(result.answers).toHaveLength(1);
    expect(result.accepted).toEqual([
      { proposal, groundedQuote: "3-5 pages chahiye" },
    ]);
    expect(result.unused).toEqual(["around ₹15,000 and 2.5 weeks delivery"]);
  });

  it("filters greeting and filler segments like Bhai, Hi bhai thanks, and ok thanks sir while keeping content segments", () => {
    const reply =
      "Bhai. Hi bhai, thanks. ok thanks sir. 3-5 pages chahiye. add a gallery. Hi bhai, add a gallery.";
    const proposal: ReplyProposal = {
      questionNumber: 1,
      option: "b",
      value: "3–5",
      quote: "3-5 pages chahiye",
    };
    const result = verifyWithParse(reply, [proposal]);

    expect(result.answers).toHaveLength(1);
    expect(result.unused).toEqual(["add a gallery", "Hi bhai, add a gallery"]);
  });
});
