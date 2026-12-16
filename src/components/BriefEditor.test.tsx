/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Brief } from "../core/brief";
import type { AiPoint } from "../core/verifier";
import { BAKERY_REQUEST } from "../examples";
import { applyClientReply, runPipeline } from "../pipeline";
import { BriefEditor } from "./BriefEditor";
import { SummaryStrip } from "./layout/SummaryStrip";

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

describe("BriefEditor document declutter and v2 markup (UNIT A)", () => {
  it("removes duplicate copy buttons from BriefEditor while keeping Scope pack, version pill, and SummaryStrip copy split button", () => {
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

    const briefHtml = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief: v2.brief,
        v1Brief: v1.brief,
        briefVersion: "v2",
        onChangeBriefVersion: () => {},
        edits: {},
        onEditLine: () => {},
        onResetEdits: () => {},
        onOpenScopePack: () => {},
        packApprovalStatus: "pending",
        packApprovalCode: "BR-1A2B",
      }),
    );

    expect(briefHtml).toContain("Scope pack");
    expect(briefHtml).toContain("Pending approval");
    expect(briefHtml).toContain('<span class="badge brief-version-badge">v2</span>');
    expect(briefHtml).not.toContain("Copy as plain text");
    expect(briefHtml).not.toContain("Copy as Markdown");

    const summaryHtml = renderToStaticMarkup(
      createElement(SummaryStrip, {
        counts: { confirmed: 4, unclear: 1, missing: 2, vague: 1 },
        questionCount: 2,
        briefVersion: "v2",
        aiAvailable: true,
        onCopyPlain: () => true,
        onCopyMarkdown: () => true,
      }),
    );

    expect(summaryHtml).toContain("Copy brief");
    expect(summaryHtml).toContain('aria-label="Copy brief options"');
  });

  it("shows the edit hint until the first edit and keeps its words in the markup via hidden", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    const uneditedHtml = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief: v1.brief,
        v1Brief: null,
        briefVersion: "v1",
        onChangeBriefVersion: () => {},
        edits: {},
        onEditLine: () => {},
        onResetEdits: () => {},
      }),
    );

    expect(uneditedHtml).toContain(
      "Tip: every line is editable. Click a line, or hover it to see the pencil.",
    );
    const uneditedHint = uneditedHtml.match(/<p[^>]*brief-edit-hint[^>]*>/);
    expect(uneditedHint).not.toBeNull();
    expect(uneditedHint?.[0]).not.toContain("hidden");

    const editedHtml = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief: v1.brief,
        v1Brief: null,
        briefVersion: "v1",
        onChangeBriefVersion: () => {},
        edits: { "deliverable:p1": "website for an artisan bakery" },
        onEditLine: () => {},
        onResetEdits: () => {},
      }),
    );

    expect(editedHtml).toContain(
      "Tip: every line is editable. Click a line, or hover it to see the pencil.",
    );
    const editedHint = editedHtml.match(/<p[^>]*brief-edit-hint[^>]*>/);
    expect(editedHint).not.toBeNull();
    expect(editedHint?.[0]).toContain("hidden");
    expect(editedHtml).toContain("Reset edits");
  });

  it("groups Deliverables checklist and Open questions under one To confirm block while keeping keys, aria-labels, and Ask links", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const questionNumbers = Object.fromEntries(
      v1.questions.map((q, index) => [q.decision, index + 1]),
    );

    const html = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief: v1.brief,
        v1Brief: null,
        briefVersion: "v1",
        onChangeBriefVersion: () => {},
        edits: {},
        onEditLine: () => {},
        onResetEdits: () => {},
        questionNumbers,
      }),
    );

    expect(html).toContain("<h3>To confirm</h3>");
    expect(html).not.toContain("<h3>Deliverables checklist</h3>");
    expect(html).not.toContain("<h3>Open questions</h3>");
    expect(html).toContain("brief-to-confirm");
    expect(html).toContain("brief-confirm-dot");
    expect(html).toContain("status-dot status-dot-missing brief-line-dot brief-confirm-dot");
    expect(workspaceCss).toMatch(
      /\.brief-to-confirm\s+\.brief-confirm-dot\s*\{[^}]*background:\s*var\(--dot-excluded\);/,
    );

    expect(html).toContain('data-brief-line-key="checklist:pages"');
    expect(html).toContain(
      'aria-label="Deliverables checklist line 1 (missing)"',
    );
    expect(html).toContain('href="#question-1"');
    expect(html).toContain("Ask → Q1");
    expect(html).toContain('aria-label="Open questions line 1"');

    // Keyless briefs also keep their positional section#index keys.
    const keylessBrief: Brief = {
      sections: [
        { heading: "Deliverables checklist", lines: ["[ ] Pages / size: To be confirmed"] },
        { heading: "Open questions", lines: ['Budget: "flexible" (no amount given)'] },
      ],
    };
    const keylessHtml = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief: keylessBrief,
        v1Brief: null,
        briefVersion: "v1",
        onChangeBriefVersion: () => {},
        edits: {},
        onEditLine: () => {},
        onResetEdits: () => {},
      }),
    );
    expect(keylessHtml).toContain('data-brief-line-key="Deliverables checklist#0"');
    expect(keylessHtml).toContain('data-brief-line-key="Open questions#0"');
  });

  it("renders sr-only Updated text, 2px changed rule marker, one Confirmed · from reply badge, and preserved banners/chips in v2", () => {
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

    const tightDeadlineBrief: Brief = {
      sections: v2.brief.sections.map((section) =>
        section.heading === "Timeline"
          ? { ...section, lines: ["today"] }
          : section,
      ),
    };

    const html = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief: tightDeadlineBrief,
        v1Brief: v1.brief,
        briefVersion: "v2",
        onChangeBriefVersion: () => {},
        edits: {},
        onEditLine: () => {},
        onResetEdits: () => {},
        removedEditCount: 1,
        canUndoRemovedEdits: true,
        onUndoRemovedEdits: () => {},
        staleEdits: [
          {
            oldKey: "budget:p8",
            newKey: "budget:reply-budget",
            mine: "Budget: ₹15k",
            reply: "Budget: ₹10–20k",
          },
        ],
        onKeepStaleEdit: () => {},
        onUseReplyForStaleEdit: () => {},
      }),
    );

    expect(html).toContain("brief-line-changed");
    expect(html).toContain('<span class="sr-only brief-updated-badge">Updated</span>');
    expect(html).not.toContain('class="badge brief-updated-badge"');

    expect(html).toContain("Confirmed · from reply");
    const replyBadgeMatches = html.match(/Confirmed · from reply/g) ?? [];
    expect(replyBadgeMatches.length).toBe(6);

    expect(html).toContain("Undo");
    expect(html).toContain("Keep mine");
    expect(html).toContain("Use reply");
    expect(html).toContain("very tight deadline: confirm");
  });

  it("defines 32px section spacing, body tokens, no card-in-card borders, and 600ms --accent-soft flash in workspace.css", () => {
    expect(workspaceCss).toMatch(/\.brief-sections\s*\{[^}]*gap:\s*var\(--space-7\)/);
    expect(workspaceCss).toMatch(
      /\.brief-line-mirror,\s*\.brief-sheet\s+\.brief-line-input\s*\{[^}]*font-size:\s*var\(--fs-body\);[^}]*line-height:\s*var\(--lh-body\);/,
    );
    expect(workspaceCss).toMatch(/\.brief-to-confirm\s*\{[^}]*border:\s*0;/);
    expect(workspaceCss).toMatch(
      /@keyframes\s+brief-updated-pulse\s*\{\s*0%\s*\{\s*background-color:\s*var\(--accent-soft\);\s*\}\s*100%\s*\{\s*background-color:\s*transparent;\s*\}\s*\}/,
    );
    expect(workspaceCss).toMatch(/box-shadow:\s*inset\s+2px\s+0\s+0\s+var\(--accent,\s*var\(--brand\)\)/);
    expect(workspaceCss).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{\s*\.brief-line-changed,\s*\.brief-sheet\s+\.brief-line-changed\s*\{[^}]*animation:\s*brief-updated-pulse\s+var\(--dur-flash,\s*600ms\)/,
    );
  });
});
