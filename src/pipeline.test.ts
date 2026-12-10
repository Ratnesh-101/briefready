import { describe, expect, it } from "vitest";
import { briefToPlainText } from "./core/brief";
import { parseReply } from "./core/replyparser";
import { BAKERY_REQUEST } from "./examples";
import {
  applyClientReply,
  applyLabelOverrides,
  diffPlainTextLines,
  getChangedBriefLineKeys,
  mergeReplyAnswers,
  parseAnalyseResponse,
  recomputeFromPoints,
  runPipeline,
} from "./pipeline";
import type { AiPoint } from "./core/verifier";

const BAKERY_AI_POINTS: AiPoint[] = [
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

describe("runPipeline", () => {
  it("verifies bakery example points, checklist statuses, brief, questions, and vague hits", () => {
    const result = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    expect(result.aiAvailable).toBe(true);
    expect(result.verified.dropped).toEqual([]);

    const deliverable = result.verified.points.find(
      (p) => p.decision === "deliverable",
    );
    expect(deliverable?.label).toBe("confirmed");
    expect(deliverable?.value).toBe("website for my bakery");

    const menu = result.verified.points.find((p) => p.value === "menu");
    expect(menu?.label).toBe("confirmed");

    const deadline = result.verified.points.find(
      (p) => p.decision === "deadline",
    );
    expect(deadline?.label).toBe("confirmed");
    expect(deadline?.value).toBe("15 Jan");

    const mobileApp = result.verified.points.find(
      (p) => p.value === "mobile app",
    );
    expect(mobileApp?.label).toBe("confirmed");
    expect(mobileApp?.subLabel).toBe("excluded");

    const blog = result.verified.points.find((p) => p.value === "blog");
    expect(blog?.label).toBe("unclear");
    expect(blog?.subLabel).toBe("hedged");

    const budget = result.verified.points.find((p) => p.decision === "budget");
    expect(budget?.label).toBe("unclear");
    expect(budget?.reason).toBe("no amount given");

    const statusByDecision = new Map(
      result.checklist.map((item) => [item.decision, item.status]),
    );
    expect(statusByDecision.get("deadline")).toBe("confirmed");
    expect(statusByDecision.get("features")).toBe("unclear");
    expect(statusByDecision.get("budget")).toBe("unclear");
    expect(statusByDecision.get("design_style")).toBe("unclear");

    for (const missingDecision of [
      "pages",
      "content_provider",
      "revisions",
      "hosting_domain",
      "maintenance",
      "payment_terms",
    ] as const) {
      expect(statusByDecision.get(missingDecision)).toBe("missing");
    }

    expect(result.vague.map((v) => v.term)).toEqual([
      "modern",
      "simple",
      "flexible",
    ]);
    expect(result.questions.length).toBeGreaterThan(0);
    expect(result.brief.sections.map((s) => s.heading)).toContain("Out of scope");
  });

  it("uses zero AI points and marks checklist items not_checked when ai.ok is false", () => {
    const shortVague = "Build a modern website quickly";
    const result = runPipeline(shortVague, {
      ok: false,
      error: "AI unavailable",
    });

    expect(result.aiAvailable).toBe(false);
    expect(result.verified.points).toEqual([]);
    expect(result.checklist.every((item) => item.status === "not_checked")).toBe(
      true,
    );
    expect(result.questions).toEqual([]);
    expect(result.vague.map((v) => v.term)).toEqual(["modern", "quickly"]);
  });

  it("marks non-deadline checklist items not_checked and still detects dates and vague terms on bakery when ai.ok is false", () => {
    const result = runPipeline(BAKERY_REQUEST, {
      ok: false,
      error: "Network error",
    });

    expect(result.aiAvailable).toBe(false);
    expect(result.verified.points).toEqual([]);

    const nonDeadline = result.checklist.filter(
      (item) => item.decision !== "deadline",
    );
    expect(nonDeadline.every((item) => item.status === "not_checked")).toBe(
      true,
    );
    expect(result.vague.map((v) => v.term)).toEqual([
      "modern",
      "simple",
      "flexible",
    ]);
  });

  it("recomputes checklist, brief, and questions when a point label is overridden", () => {
    const base = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const designStyle = base.verified.points.find(
      (p) => p.decision === "design_style",
    );
    expect(designStyle).toBeDefined();
    if (!designStyle) return;

    const overriddenPoints = applyLabelOverrides(base.verified.points, {
      [designStyle.id]: "confirmed",
    });
    const updated = recomputeFromPoints(
      BAKERY_REQUEST,
      overriddenPoints,
      base.aiAvailable,
    );

    const styleChecklist = updated.checklist.find(
      (c) => c.decision === "design_style",
    );
    expect(styleChecklist?.status).toBe("confirmed");

    const openQuestionsSection = updated.brief.sections.find(
      (s) => s.heading === "Open questions",
    );
    expect(
      openQuestionsSection?.lines.some((line) => line.startsWith("Design style:")),
    ).toBe(false);
  });
});

describe("parseAnalyseResponse", () => {
  it("validates well-formed AI responses and filters invalid entries", () => {
    const parsed = parseAnalyseResponse({
      ok: true,
      points: [
        {
          decision: "deadline",
          value: "15 Jan",
          suggested_label: "confirmed",
          quotes: ["15 Jan"],
          note: "",
        },
        {
          decision: "not_a_decision",
          value: "foo",
          suggested_label: "confirmed",
          quotes: ["foo"],
        },
      ],
    });

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.points).toHaveLength(1);
      expect(parsed.points[0]?.decision).toBe("deadline");
    }
  });

  it("returns ok: false when payload reports an error", () => {
    const parsed = parseAnalyseResponse({ ok: false, error: "Rate limited" });
    expect(parsed).toEqual({ ok: false, error: "Rate limited" });
  });
});

describe("applyClientReply and reply merging / diffing", () => {
  it('confirms bakery decisions for reply "1b 2b 3a 4b 5b 6b", hides superseded unclear points, empties answered questions, and diffs brief lines', () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    // Use the questions actually produced by the pipeline for the bakery example.
    expect(v1.questions.map((q) => q.decision)).toEqual([
      "pages",
      "features",
      "content_provider",
      "budget",
      "revisions",
      "hosting_domain",
    ]);

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: "1b 2b 3a 4b 5b 6b",
      aiAvailable: v1.aiAvailable,
    });

    expect(v2.parseResult.unresolved).toEqual([]);
    expect(v2.parseResult.answers).toHaveLength(6);

    // Reply points carry the expected evidence string.
    const replyPages = v2.replyPoints.find((p) => p.decision === "pages");
    expect(replyPages?.reason).toBe('Client reply "1b" = 3–5');
    const replyFeatures = v2.replyPoints.find((p) => p.decision === "features");
    expect(replyFeatures?.reason).toBe('Client reply "2b" = Order request form');

    // All 6 answered decisions are confirmed in the checklist and disappear from questions.
    const statusByDecision = new Map(
      v2.checklist.map((item) => [item.decision, item.status]),
    );
    for (const decision of [
      "pages",
      "features",
      "content_provider",
      "budget",
      "revisions",
      "hosting_domain",
    ] as const) {
      expect(statusByDecision.get(decision)).toBe("confirmed");
    }
    expect(v2.questions).toEqual([]);

    // Existing unclear points for answered decisions are marked superseded and hidden from activePoints/brief.
    const supersededValues = v2.points
      .filter((p) => p.superseded)
      .map((p) => p.value);
    expect(supersededValues).toEqual(
      expect.arrayContaining(["order cakes", "blog", "flexible"]),
    );
    expect(v2.activePoints.some((p) => p.value === "order cakes")).toBe(false);
    expect(v2.activePoints.some((p) => p.value === "flexible")).toBe(false);

    // Existing confirmed point ("menu") and unanswered unclear point ("modern and simple") stay active.
    expect(v2.activePoints.some((p) => p.value === "menu")).toBe(true);
    expect(v2.activePoints.some((p) => p.value === "modern and simple")).toBe(
      true,
    );

    const openQuestionsSection = v2.brief.sections.find(
      (s) => s.heading === "Open questions",
    );
    expect(openQuestionsSection?.lines).toEqual([
      'Design style: "something modern and simple" (vague style words)',
    ]);

    const checklistSection = v2.brief.sections.find(
      (s) => s.heading === "Deliverables checklist",
    );
    expect(checklistSection?.lines).toContain("[x] Pages / size: 3–5");
    expect(checklistSection?.lines).toContain(
      "[x] Features (e.g. orders, payments): menu, Order request form",
    );
    expect(checklistSection?.lines).toContain("[x] Budget: ₹10–20k");

    // Plain-text brief line diff marks changed/new lines and preserves unchanged ones.
    const diffLines = diffPlainTextLines(
      briefToPlainText(v1.brief),
      briefToPlainText(v2.brief),
    );
    const changedTexts = diffLines
      .filter((line) => line.changed)
      .map((line) => line.text);
    expect(changedTexts).toContain("3–5");
    expect(changedTexts).toContain("Order request form");
    expect(changedTexts).toContain("[x] Pages / size: 3–5");
    expect(changedTexts).toContain("[x] Budget: ₹10–20k");

    const unchangedTexts = diffLines
      .filter((line) => !line.changed && line.text.length > 0)
      .map((line) => line.text);
    expect(unchangedTexts).toContain("Project: website for my bakery");
    expect(unchangedTexts).toContain("Not included: mobile app");
    expect(unchangedTexts).toContain("[x] Deadline: 15 Jan");

    const changedKeys = getChangedBriefLineKeys(v1.brief, v2.brief);
    expect(changedKeys.size).toBeGreaterThan(0);
  });

  it("leaves ambiguous reply items open without guessing or superseding unanswered decisions", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: "1b, maybe 2b, 4 a or b, 7a",
      aiAvailable: v1.aiAvailable,
    });

    // Only 1b is unambiguous; 2b (hedged), 4 a or b (multiple), 7a (out of range) remain open.
    expect(v2.parseResult.answers.map((a) => a.decision)).toEqual(["pages"]);
    expect(v2.parseResult.unresolved.map((u) => u.token)).toEqual([
      "7a",
      "2b",
      "4 a or b",
    ]);

    const questionDecisions = v2.questions.map((q) => q.decision);
    expect(questionDecisions).not.toContain("pages");
    expect(questionDecisions).toContain("features");
    expect(questionDecisions).toContain("budget");

    // Unresolved decisions are NOT superseded.
    expect(
      v2.points.some((p) => p.decision === "budget" && p.superseded),
    ).toBe(false);
  });

  it("supports applying replies multiple times and replacing an earlier answer for the same decision", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    const afterFirst = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: "1b 2b",
      aiAvailable: v1.aiAvailable,
    });

    expect(afterFirst.questions.map((q) => q.decision)).toEqual([
      "content_provider",
      "budget",
      "revisions",
      "hosting_domain",
    ]);

    // Second apply uses new question numbers (1a -> content_provider, 2c -> budget).
    const afterSecond = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: afterFirst.replyPoints,
      questions: afterFirst.questions,
      replyText: "1a 2c",
      aiAvailable: v1.aiAvailable,
    });

    expect(afterSecond.replyPoints.map((p) => p.decision)).toEqual([
      "pages",
      "features",
      "content_provider",
      "budget",
    ]);
    expect(afterSecond.questions.map((q) => q.decision)).toEqual([
      "revisions",
      "hosting_domain",
    ]);

    // Direct merge test: a later answer for the same decision replaces the earlier one.
    const firstPages = parseReply("1a", v1.questions).answers;
    const secondPages = parseReply("1b", v1.questions).answers;
    const initialMerged = mergeReplyAnswers([], firstPages, "1a");
    const replacedMerged = mergeReplyAnswers(initialMerged, secondPages, "1b");

    expect(replacedMerged).toHaveLength(1);
    expect(replacedMerged[0]?.decision).toBe("pages");
    expect(replacedMerged[0]?.value).toBe("3–5");
    expect(replacedMerged[0]?.reason).toBe('Client reply "1b" = 3–5');
  });
});
