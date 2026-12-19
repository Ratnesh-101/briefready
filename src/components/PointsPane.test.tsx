/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BAKERY_REQUEST } from "../examples";
import type { AiPoint } from "../core/verifier";
import {
  applyClientReply,
  applyLabelOverrides,
  recomputeFromPoints,
  runPipeline,
} from "../pipeline";
import { ChecklistView } from "./ChecklistView";
import { MarkLegend } from "./marks";
import { PointsPane } from "./PointsPane";

const workspaceCss = readFileSync(
  new URL("../styles/workspace.css", import.meta.url),
  "utf8",
);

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

describe("PointsPane calm Evidence static markup (UNIT C)", () => {
  it("renders collapsed per-row <details>, keeps quote/reason/menu/Ask links in static markup, and nests no interactive elements in <summary>", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const designStyle = v1.verified.points.find(
      (p) => p.decision === "design_style",
    );
    expect(designStyle).toBeDefined();
    if (!designStyle) return;

    const overrides = {
      [designStyle.id]: {
        label: "confirmed" as const,
        reason: "Confirmed on call",
      },
    };
    const points = applyLabelOverrides(v1.verified.points, overrides);
    const recomputed = recomputeFromPoints(BAKERY_REQUEST, points, true);
    const questionNumbers = Object.fromEntries(
      recomputed.questions.map((q, i) => [q.decision, i + 1]),
    );

    const html = renderToStaticMarkup(
      createElement(PointsPane, {
        text: BAKERY_REQUEST,
        points,
        droppedCount: 0,
        checklist: recomputed.checklist,
        vagueHits: recomputed.vague,
        aiAvailable: true,
        labelOverrides: overrides,
        selectedPointId: null,
        onSelectPoint: () => {},
        onToggleOverride: () => {},
        onChangeOverrideReason: () => {},
        questionNumbers,
      }),
    );

    // Per-row details are collapsed by default, with label dot + meta text + value in <summary>
    expect(html).toContain('<details class="point-details">');
    expect(html).not.toContain('<details open="" class="point-details"');
    expect(html).toContain("status-dot");

    // Tested strings remain in static markup inside collapsed details and hidden action menu
    expect(html).toContain("Ask → Q1");
    expect(html).toContain('href="#question-1"');
    expect(html).toContain("Reason: ");
    expect(html).toContain("Overridden by you: Confirmed on call");
    expect(html).toContain("Excluded");

    // "Change label to <label>" sits inside a hidden per-row disclosure and contains visible text
    expect(html).toMatch(/class="menu point-action-menu"[^>]*hidden(?:="")?/);
    expect(html).toContain(">Change label to Unclear</button>");
    expect(html).toContain(">Change label to Confirmed</button>");

    // Missing decisions stay quieter: dot + text, no badge-missing count pill
    expect(html).toContain('data-tour="missing-decision"');
    expect(html).toContain("status-dot-missing");
    expect(html).toContain('<span class="missing-item-status">Missing</span>');
    expect(html).toContain("Missing means the client has not stated this in the request yet.");
    expect(html).not.toContain("badge-missing missing-decisions-count");

    // No interactive elements (<button> or <a ...>) nested inside any <summary>
    const summaries = [...html.matchAll(/<summary\b[^>]*>([\s\S]*?)<\/summary>/g)];
    expect(summaries.length).toBeGreaterThan(0);
    for (const [, body] of summaries) {
      expect(body).not.toMatch(/<(?:button|a|input|select|textarea)\b/i);
    }
  });

  it("groups superseded cards under one collapsed 'Show history' disclosure", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: "1b 2b 3a 4b 5b 6b",
      aiAvailable: v1.aiAvailable,
    });

    const html = renderToStaticMarkup(
      createElement(PointsPane, {
        text: BAKERY_REQUEST,
        points: v2.points,
        droppedCount: 0,
        checklist: v2.checklist,
        vagueHits: v2.vague,
        aiAvailable: true,
        labelOverrides: {},
        selectedPointId: null,
        onSelectPoint: () => {},
        onToggleOverride: () => {},
        onChangeOverrideReason: () => {},
      }),
    );

    const historyIdx = html.indexOf('<details class="points-history-details">');
    expect(historyIdx).toBeGreaterThan(-1);
    expect(html).not.toContain('<details open="" class="points-history-details"');
    expect(html).toContain("Show history (2)");
    const supersededIdx = html.indexOf("point-card-superseded");
    expect(supersededIdx).toBeGreaterThan(historyIdx);
  });

  it("moves the 7-label legend into a '?' help disclosure using hidden (not conditional rendering)", () => {
    const html = renderToStaticMarkup(
      createElement(MarkLegend, { showVague: true, showSelected: false }),
    );

    expect(html).toContain('class="btn btn-ghost legend-help-trigger"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain(">?</span>");
    expect(html).toMatch(/class="mark-legend legend-help-panel"[^>]*hidden(?:="")?/);

    for (const label of [
      "Confirmed",
      "Unclear",
      "Hedged",
      "Conflict",
      "Excluded",
      "Missing",
      "Vague term",
    ]) {
      expect(html).toContain(label);
    }
  });

  it("renders ChecklistView with pane-title, status dots, and hairline rows without card-inside-card borders", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const html = renderToStaticMarkup(
      createElement(ChecklistView, { checklist: v1.checklist }),
    );

    expect(html).toContain('id="checklist-heading"');
    expect(html).toContain("Scope checklist");
    expect(html).toContain("checklist-row");
    expect(html).toContain("status-dot");

    const checklistRowRules = [
      ...workspaceCss.matchAll(/\.checklist-row\s*\{([^}]*)\}/g),
    ];
    expect(checklistRowRules.length).toBeGreaterThan(0);
    for (const [, body] of checklistRowRules) {
      expect(body).toMatch(/border:\s*0;/);
    }

    expect(workspaceCss).toMatch(
      /\.point-action-menu\[hidden\]\s*\{\s*display:\s*none;\s*\}/,
    );
    expect(workspaceCss).toMatch(
      /\.legend-help-panel\[hidden\]\s*\{\s*display:\s*none;\s*\}/,
    );
  });
});
