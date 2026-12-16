/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Brief } from "../core/brief";
import type { ChecklistItem } from "../core/checklist";
import type { PipelinePoint } from "../pipeline";
import { BriefEditor } from "./BriefEditor";
import { ChecklistView } from "./ChecklistView";
import { OriginalPane } from "./OriginalPane";
import { PointsPane } from "./PointsPane";
import { SummaryStrip } from "./layout/SummaryStrip";
import { Badge, MarkLegend, type BadgeKind } from "./marks";

const STATUS_CASES: readonly { kind: BadgeKind; word: string }[] = [
  { kind: "confirmed", word: "Confirmed" },
  { kind: "unclear", word: "Unclear" },
  { kind: "missing", word: "Missing" },
  { kind: "hedged", word: "Hedged" },
  { kind: "excluded", word: "Excluded" },
];

const SAMPLE_POINTS: PipelinePoint[] = [
  {
    id: "p-confirmed",
    decision: "deliverable",
    value: "bakery website",
    label: "confirmed",
    quotes: ["website for my bakery"],
    spans: [{ start: 0, end: 21 }],
    snapped: false,
  },
  {
    id: "p-unclear",
    decision: "budget",
    value: "flexible",
    label: "unclear",
    reason: "no amount given",
    quotes: ["Budget is flexible"],
    spans: [{ start: 23, end: 41 }],
    snapped: false,
  },
  {
    id: "p-hedged",
    decision: "features",
    value: "blog",
    label: "unclear",
    subLabel: "hedged",
    quotes: ["Maybe a blog later"],
    spans: [{ start: 43, end: 61 }],
    snapped: false,
  },
  {
    id: "p-excluded",
    decision: "platform",
    value: "mobile app",
    label: "confirmed",
    subLabel: "excluded",
    quotes: ["No mobile app"],
    spans: [{ start: 63, end: 76 }],
    snapped: false,
  },
];

const SAMPLE_CHECKLIST: ChecklistItem[] = [
  { decision: "pages", title: "Pages / size", status: "confirmed", points: [] },
  { decision: "budget", title: "Budget", status: "unclear", points: [] },
  { decision: "hosting_domain", title: "Hosting and domain", status: "missing", points: [] },
  { decision: "revisions", title: "Rounds of revisions", status: "not_checked", points: [] },
];

describe("fe-labels: 8px dot plus neutral text everywhere status labels appear", () => {
  it("renders a dot and visible word for Confirmed, Unclear, Missing, Hedged, and Excluded badges", () => {
    for (const { kind, word } of STATUS_CASES) {
      const html = renderToStaticMarkup(createElement(Badge, { kind }));
      expect(html).toContain(`badge-${kind}`);
      expect(html).toContain(`status-dot status-dot-${kind}`);
      expect(html).toContain(`aria-hidden="true"`);
      expect(html).toContain(`<span class="badge-label">${word}</span>`);
      expect(html).not.toContain("<svg");
    }
  });

  it("renders dot+word chips in SummaryStrip while keeping tested classes", () => {
    const html = renderToStaticMarkup(
      createElement(SummaryStrip, {
        counts: { confirmed: 1, unclear: 1, excluded: 1, missing: 1, vague: 2 },
        questionCount: 3,
        briefVersion: "v1",
        aiAvailable: true,
      }),
    );

    const summaryStatusCases = STATUS_CASES.filter(({ kind }) => kind !== "hedged");
    for (const { kind, word } of summaryStatusCases) {
      expect(html).toMatch(
        new RegExp(`badge-${kind}[^>]*>\\s*<span class="status-dot status-dot-${kind}"[^>]*></span><span>${word}</span>`),
      );
    }
    expect(html).toMatch(/badge-excluded[^]*?summary-badge-count">1</);
    expect(html).toMatch(/summary-badge-vague[^>]*>\s*<span class="status-dot status-dot-vague"[^>]*><\/span><span>Vague<\/span>/);
  });

  it("renders dot+word in OriginalPane legend, PointsPane, and ChecklistView", () => {
    const originalHtml = renderToStaticMarkup(
      createElement(OriginalPane, {
        text: "website for my bakery. Budget is flexible. Maybe a blog later. No mobile app.",
        points: SAMPLE_POINTS,
        vagueHits: [],
        selectedPointId: null,
        onSelectPoint: () => {},
      }),
    );
    const legendHtml = renderToStaticMarkup(createElement(MarkLegend));
    for (const { kind, word } of STATUS_CASES) {
      expect(originalHtml).toContain(`status-dot-${kind}`);
      expect(originalHtml).toContain(word);
      expect(legendHtml).toContain(`status-dot-${kind}`);
      expect(legendHtml).toContain(word);
    }

    const pointsHtml = renderToStaticMarkup(
      createElement(PointsPane, {
        text: "website for my bakery. Budget is flexible. Maybe a blog later. No mobile app.",
        points: SAMPLE_POINTS,
        droppedCount: 0,
        checklist: SAMPLE_CHECKLIST,
        vagueHits: [],
        aiAvailable: true,
        labelOverrides: {},
        selectedPointId: null,
        onSelectPoint: () => {},
        onToggleOverride: () => {},
        onChangeOverrideReason: () => {},
      }),
    );
    for (const { kind, word } of STATUS_CASES) {
      expect(pointsHtml).toContain(`status-dot-${kind}`);
      expect(pointsHtml).toContain(word);
    }

    const checklistHtml = renderToStaticMarkup(
      createElement(ChecklistView, { checklist: SAMPLE_CHECKLIST }),
    );
    expect(checklistHtml).toContain("status-dot-confirmed");
    expect(checklistHtml).toContain("Confirmed");
    expect(checklistHtml).toContain("status-dot-unclear");
    expect(checklistHtml).toContain("Unclear");
    expect(checklistHtml).toContain("status-dot-missing");
    expect(checklistHtml).toContain("Missing");
    expect(checklistHtml).toContain("status-dot-not-checked");
    expect(checklistHtml).toContain("Not checked");
  });

  it("renders a missing status dot next to neutral checklist lines like '[ ] Budget: To be confirmed'", () => {
    const brief: Brief = {
      sections: [
        {
          heading: "Deliverables checklist",
          lines: ["[ ] Budget: To be confirmed", "[x] Pages / size: 3–5"],
        },
      ],
    };
    const html = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief,
        v1Brief: null,
        briefVersion: "v1",
        onChangeBriefVersion: () => {},
        edits: {},
        onEditLine: () => {},
        onResetEdits: () => {},
      }),
    );

    expect(html).toContain("status-dot status-dot-missing brief-line-dot");
    expect(html).toContain("[ ] Budget: To be confirmed");
  });

  it("styles status dots with --dot-* tokens and removes tinted pill backgrounds/borders", () => {
    const componentsCss = readFileSync(new URL("../styles/components.css", import.meta.url), "utf8");
    const workspaceCss = readFileSync(new URL("../styles/workspace.css", import.meta.url), "utf8");

    expect(componentsCss).toContain("width: 8px;");
    expect(componentsCss).toContain("height: 8px;");
    for (const token of [
      "--dot-confirmed",
      "--dot-unclear",
      "--dot-missing",
      "--dot-hedged",
      "--dot-excluded",
    ]) {
      expect(componentsCss).toContain(`var(${token})`);
    }

    for (const cls of [
      ".badge-confirmed",
      ".badge-unclear",
      ".badge-missing",
      ".badge-excluded",
      ".badge-hedged",
      ".badge-not-checked",
    ]) {
      const idx = componentsCss.indexOf(cls);
      expect(idx).toBeGreaterThan(-1);
      const block = componentsCss.slice(idx, componentsCss.indexOf("}", idx));
      expect(block).toContain("background: transparent;");
      expect(block).toContain("border: 0;");
    }

    const tbcBlocks = Array.from(
      workspaceCss.matchAll(/\.brief-sheet \.brief-line-tbc \.brief-line-input\s*\{([^}]*)\}/g),
      (match) => match[1],
    );
    expect(tbcBlocks.length).toBeGreaterThan(0);
    const tbcCombined = tbcBlocks.join("\n");
    expect(tbcCombined).toContain("background: transparent;");
    expect(tbcCombined).toContain("color: var(--text);");
    expect(tbcCombined).not.toContain("--missing-bg");
  });
});
