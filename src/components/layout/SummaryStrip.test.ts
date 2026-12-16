/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ProjectKind } from "../../core/projectKind";
import { SummaryStrip } from "./SummaryStrip";

const workspaceCss = readFileSync(
  new URL("../../styles/workspace.css", import.meta.url),
  "utf8",
);

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

describe("SummaryStrip accessibility static markup", () => {
  it("gives every project-type chip an aria-label containing its visible text and keeps aria-pressed", () => {
    const kinds: readonly ProjectKind[] = [
      "website",
      "web_app",
      "mobile_app",
      "design_branding",
    ];

    for (const detected of kinds) {
      for (const active of kinds) {
        const html = renderToStaticMarkup(
          createElement(SummaryStrip, {
            counts: { confirmed: 3, unclear: 1, excluded: 1, missing: 2, vague: 1 },
            questionCount: 4,
            briefVersion: "v1",
            aiAvailable: true,
            projectKind: active,
            detectedProjectKind: detected,
            projectKindOverridden: active !== detected,
            hasAppliedReply: false,
            onSelectProjectKind: () => undefined,
          }),
        );

        const chipMatches = [
          ...html.matchAll(
            /<button([^>]*summary-kind-chip[^>]*)>([\s\S]*?)<\/button>/g,
          ),
        ];
        expect(chipMatches).toHaveLength(kinds.length);

        let activeCount = 0;
        for (const [, attrs, innerHtml] of chipMatches) {
          const labelMatch = attrs.match(/aria-label="([^"]*)"/);
          expect(labelMatch).not.toBeNull();
          const ariaLabel = decodeEntities(labelMatch![1]!);
          const visibleText = decodeEntities(
            innerHtml.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
          );

          expect(visibleText.length).toBeGreaterThan(0);
          expect(ariaLabel.startsWith(visibleText)).toBe(true);
          expect(ariaLabel).toContain(visibleText);

          if (attrs.includes('aria-pressed="true"')) {
            activeCount += 1;
            expect(attrs).toContain("summary-kind-chip-active");
          } else {
            expect(attrs).toContain('aria-pressed="false"');
          }
        }
        expect(activeCount).toBe(1);
      }
    }
  });

  it("makes horizontally scrollable summary rows keyboard-focusable with role=group, aria-label, and :focus-visible styling", () => {
    const html = renderToStaticMarkup(
      createElement(SummaryStrip, {
        counts: { confirmed: 2, unclear: 1, missing: 3, vague: 0 },
        questionCount: 3,
        briefVersion: "v1",
        aiAvailable: true,
        projectKind: "website",
        detectedProjectKind: "website",
        projectKindOverridden: false,
        hasAppliedReply: false,
        onSelectProjectKind: () => undefined,
      }),
    );

    const scrollingClasses = [
      "summary-heading-group",
      "summary-badges",
      "summary-project-kind-chips",
    ] as const;

    for (const className of scrollingClasses) {
      const tagMatch = html.match(
        new RegExp(`<div[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`),
      );
      expect(tagMatch, className).not.toBeNull();
      const tag = tagMatch![0];
      expect(tag, className).toContain('tabindex="0"');
      expect(tag, className).toContain('role="group"');
      const ariaLabelMatch = tag.match(/aria-label="([^"]+)"/);
      expect(ariaLabelMatch, className).not.toBeNull();
      expect(ariaLabelMatch![1]!.trim().length).toBeGreaterThan(0);
    }

    expect(workspaceCss).toMatch(
      /\.summary-heading-group:focus-visible,\s*\.summary-badges:focus-visible,\s*\.summary-project-kind-chips:focus-visible\s*\{[^}]*outline:\s*2px\s+solid\s+var\(--brand\);\s*outline-offset:\s*2px;/,
    );
  });
});
