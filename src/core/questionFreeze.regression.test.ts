import { describe, expect, it } from "vitest";
import { BAKERY_REQUEST } from "../examples";
import { activeQuestionList, freezeQuestionList, recoverQuestionList } from "./questions";
import { PRESETS } from "./spread";
import {
  applyClientReply,
  deriveSpreadInput,
  orderQuestionsBySpread,
  runPipeline,
} from "../pipeline";
import type { AiPoint } from "./verifier";

const BAKERY_POINTS: AiPoint[] = [
  {
    decision: "deliverable",
    value: "website for my bakery",
    suggested_label: "confirmed",
    quotes: ["website for my bakery"],
  },
  {
    decision: "design_style",
    value: "modern and simple",
    suggested_label: "confirmed",
    quotes: ["something modern and simple"],
  },
  {
    decision: "features",
    value: "menu",
    suggested_label: "confirmed",
    quotes: ["our menu"],
  },
  {
    decision: "features",
    value: "order cakes",
    suggested_label: "unclear",
    quotes: ["a way for people to order cakes"],
    note: "unclear how customers should order",
  },
  {
    decision: "features",
    value: "blog",
    suggested_label: "confirmed",
    quotes: ["Maybe a blog later"],
  },
  {
    decision: "platform",
    value: "mobile app",
    suggested_label: "confirmed",
    quotes: ["No need for a mobile app"],
  },
  {
    decision: "deadline",
    value: "15 Jan",
    suggested_label: "confirmed",
    quotes: ["15 Jan"],
  },
  {
    decision: "budget",
    value: "flexible",
    suggested_label: "confirmed",
    quotes: ["Budget is flexible"],
  },
];

describe("A1: question numbers stay fixed after display or copy", () => {
  it("Mid-level effort ordering after copy does not move Q4 (budget) to another number, so reply 4b gives Budget ₹10–20k", () => {
    const v1 = runPipeline(BAKERY_REQUEST, { ok: true, points: BAKERY_POINTS });
    // The copied/displayed list: Q4 is budget.
    expect(v1.questions[3]?.decision).toBe("budget");

    // Opening "Your estimate" and picking Mid-level re-ranks the live list.
    const liveAfterMid = orderQuestionsBySpread(
      v1.checklist,
      deriveSpreadInput(BAKERY_REQUEST, v1.checklist),
      PRESETS.mid,
    );
    expect(liveAfterMid.map((q) => q.decision)).not.toEqual(
      v1.questions.map((q) => q.decision),
    );

    // The list was frozen when it was first shown/copied, so the numbers the
    // client saw stay the list that replies are parsed against.
    const frozen = freezeQuestionList(null, v1.questions);
    const displayed = activeQuestionList(frozen, liveAfterMid);
    expect(displayed.map((q) => q.decision)).toEqual(
      v1.questions.map((q) => q.decision),
    );

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: displayed,
      replyText: "4b",
      aiAvailable: true,
    });
    const budget = v2.checklist.find((item) => item.decision === "budget");
    expect(budget?.status).toBe("confirmed");
    expect(
      budget?.points.find((p) => p.label === "confirmed")?.value,
    ).toBe("₹10–20k");
  });

  it("freezes only a non-empty list, once; later live orders never replace it", () => {
    const v1 = runPipeline(BAKERY_REQUEST, { ok: true, points: BAKERY_POINTS });
    expect(freezeQuestionList(null, [])).toBeNull();

    const frozen = freezeQuestionList(null, v1.questions);
    expect(frozen).toEqual(v1.questions);

    const reordered = [...v1.questions].reverse();
    expect(freezeQuestionList(frozen, reordered)).toBe(frozen);
    expect(activeQuestionList(frozen, reordered)).toEqual(v1.questions);
  });

  it("appends a question for a decision that becomes open after freezing, never renumbering the frozen ones", () => {
    const frozenList = [
      { decision: "pages" as const, text: "How many pages?", options: [{ letter: "a", label: "1-2" }] },
      { decision: "features" as const, text: "How should people order or pay?", options: [{ letter: "a", label: "WhatsApp button" }] },
    ];
    const live = [
      { decision: "features" as const, text: "How should people order or pay?", options: [{ letter: "a", label: "WhatsApp button" }] },
      { decision: "budget" as const, text: "What budget range?", options: [{ letter: "a", label: "under 10k" }] },
      { decision: "pages" as const, text: "How many pages?", options: [{ letter: "a", label: "1-2" }] },
    ];

    const frozen = freezeQuestionList(null, frozenList);
    const next = freezeQuestionList(frozen, live);
    expect(next?.map((q) => q.decision)).toEqual(["pages", "features", "budget"]);
    expect(next?.slice(0, 2)).toEqual(frozenList);
    expect(next?.[2].text).toBe("What budget range?");
    // Nothing new opened: the frozen list is returned unchanged.
    expect(freezeQuestionList(next, live)).toBe(next);
  });

  it.each(["old draft without frozenQuestions", "malformed frozenQuestions"])(
    "recovers reply numbering from the pre-reply question list for an %s",
    () => {
      const preReply = runPipeline(BAKERY_REQUEST, { ok: true, points: BAKERY_POINTS }).questions;
      const postReply = preReply.filter((question) => question.decision !== "budget");
      // Both an absent and a rejected malformed persisted list are represented as null.
      expect(recoverQuestionList(null, preReply, postReply)).toEqual(preReply);
      expect(recoverQuestionList([], preReply, postReply)).toEqual(preReply);
    },
  );
});
