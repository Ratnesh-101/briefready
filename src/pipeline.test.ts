import { describe, expect, it } from "vitest";
import { BAKERY_REQUEST } from "./examples";
import {
  applyLabelOverrides,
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
