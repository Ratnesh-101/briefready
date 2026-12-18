import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PointsPane } from "../components/PointsPane";
import { BAKERY_REQUEST } from "../examples";
import { applyClientReply, applyReplyPoints, runPipeline } from "../pipeline";
import { buildSampleReply } from "./questions";
import type { AiPoint, VerifiedPoint } from "./verifier";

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

describe("A2: a reply only closes the item it answers", () => {
  it("keeps a confirmed v1 point when a later reply answers the same decision", () => {
    const confirmedV1 = {
      id: "p-confirmed",
      decision: "features" as const,
      value: "menu",
      label: "confirmed" as const,
      quotes: ["our menu"],
      spans: [{ start: 0, end: 0 }],
      snapped: false,
    };
    const replyPoint = {
      id: "reply-features",
      decision: "features" as const,
      value: "online ordering",
      label: "confirmed" as const,
      quotes: ["We need online ordering."],
      spans: [],
      snapped: false,
      fromReply: true,
    };

    const result = applyReplyPoints([confirmedV1], [replyPoint]);

    expect(result.points.find((point) => point.id === "p-confirmed")?.superseded).toBeFalsy();
    expect(result.activePoints.map((point) => point.id)).toContain("p-confirmed");
  });

  it("answering Q2 (ordering) keeps the hedged blog point listed as open", () => {
    const v1 = runPipeline(BAKERY_REQUEST, { ok: true, points: BAKERY_POINTS });
    const reply = buildSampleReply(v1.questions);
    expect(reply).toContain("2b");

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: reply,
      aiAvailable: v1.aiAvailable,
    });

    const blog = v2.points.find((p) => p.value === "blog");
    expect(blog?.superseded).toBeFalsy();

    const openLines =
      v2.brief.sections.find((s) => s.heading === "Open questions")?.lines ?? [];
    expect(openLines.some((line) => line.includes("Maybe a blog later"))).toBe(
      true,
    );

    // The answered ordering question is closed; the hedged blog remains open without its own question.
    const features = v2.checklist.find((item) => item.decision === "features");
    expect(features?.status).toBe("confirmed");
    expect(v2.questions.map((q) => q.decision)).not.toContain("features");
  });

  it("the Ask link appears only on points that have their own question", () => {
    const v1 = runPipeline(BAKERY_REQUEST, { ok: true, points: BAKERY_POINTS });
    const questionNumbers = Object.fromEntries(
      v1.questions.map((q, idx) => [q.decision, idx + 1]),
    );
    const render = (point: VerifiedPoint) =>
      renderToStaticMarkup(
        createElement(PointsPane, {
          text: BAKERY_REQUEST,
          points: [point],
          droppedCount: 0,
          checklist: [],
          vagueHits: [],
          aiAvailable: true,
          labelOverrides: {},
          selectedPointId: null,
          onSelectPoint: () => {},
          onToggleOverride: () => {},
          onChangeOverrideReason: () => {},
          hideMissing: true,
          questionNumbers,
        }),
      );

    const blog = v1.verified.points.find((p) => p.value === "blog");
    const orderCakes = v1.verified.points.find((p) => p.value === "order cakes");
    expect(blog && render(blog)).not.toContain("Ask →");
    expect(orderCakes && render(orderCakes)).toContain("Ask → Q2");
  });
});
