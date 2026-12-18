/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RESULTS_DEFAULT_TAB, ResultsLayout } from "./ResultsLayout";

const workspaceCss = readFileSync(
  new URL("../../styles/workspace.css", import.meta.url),
  "utf8",
);

describe("ResultsLayout markup and two-column CSS contract", () => {
  it("renders tabs in contract order, BRIEF before POINTS, and Evidence collapsed by default", () => {
    expect(RESULTS_DEFAULT_TAB).toBe("brief");

    const html = renderToStaticMarkup(
      createElement(ResultsLayout, {
        original: createElement("div", { "data-slot": "original" }, "Original message"),
        points: createElement("div", { "data-slot": "points" }, "Review points"),
        brief: createElement("div", { "data-slot": "brief" }, "Code-checked brief"),
        questions: createElement("div", { "data-slot": "questions" }, "Questions & reply"),
        activeTab: RESULTS_DEFAULT_TAB,
        onChangeTab: () => {},
      }),
    );

    const tabBriefIdx = html.indexOf('id="tab-brief"');
    const tabOriginalIdx = html.indexOf('id="tab-original"');
    const tabPointsIdx = html.indexOf('id="tab-points"');
    const tabQuestionsIdx = html.indexOf('id="tab-questions"');

    expect(tabBriefIdx).toBeGreaterThan(-1);
    expect(tabOriginalIdx).toBeGreaterThan(tabBriefIdx);
    expect(tabPointsIdx).toBeGreaterThan(tabOriginalIdx);
    expect(tabQuestionsIdx).toBeGreaterThan(tabPointsIdx);

    expect(html).toContain(">Brief</button>");
    expect(html).toContain(">Message</button>");
    expect(html).toContain(">Review</button>");
    expect(html).toContain(">Questions &amp; reply</button>");

    expect(html).toMatch(/id="tab-brief"[^>]*tabindex="0"[^>]*aria-selected="true"/);
    expect(html).toMatch(/id="tab-original"[^>]*tabindex="0"[^>]*aria-selected="false"/);
    expect(html).not.toContain('role="tabpanel"');

    const briefIdx = html.indexOf('id="panel-brief"');
    const questionsIdx = html.indexOf('id="panel-questions"');
    const detailsIdx = html.indexOf('<details class="results-source-details">');
    const originalIdx = html.indexOf('id="panel-original"');
    const pointsIdx = html.indexOf('id="panel-points"');
    const detailsCloseIdx = html.indexOf("</details>", detailsIdx);

    expect(briefIdx).toBeGreaterThan(-1);
    expect(questionsIdx).toBeGreaterThan(briefIdx);
    expect(detailsIdx).toBeGreaterThan(questionsIdx);
    expect(originalIdx).toBeGreaterThan(detailsIdx);
    expect(pointsIdx).toBeGreaterThan(originalIdx);
    expect(detailsCloseIdx).toBeGreaterThan(pointsIdx);
    expect(briefIdx).toBeLessThan(pointsIdx);

    expect(html).not.toContain('<details open="" class="results-source-details"');
  });

  it("defines two-column desktop/tablet CSS with sticky right column, breakpoints, and preserved scroll rules", () => {
    const laterStart = workspaceCss.lastIndexOf("/* Results layout */");
    expect(laterStart).toBeGreaterThan(-1);
    const laterCss = workspaceCss.slice(laterStart);

    expect(laterCss).toMatch(
      /\.results-layout-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*3fr\)\s+minmax\(0,\s*2fr\)/,
    );
    expect(laterCss).toMatch(
      /\.results-panel-questions\s*\{[^}]*position:\s*sticky;[^}]*top:\s*var\(--space-11\)/,
    );
    expect(laterCss).toMatch(
      /\.results-source-details\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/,
    );
    expect(laterCss).toMatch(
      /@media\s*\(max-width:\s*1279px\)\s*\{[\s\S]*?\.results-layout-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(300px,\s*340px\)/,
    );
    expect(laterCss).toMatch(
      /@media\s*\(max-width:\s*767px\)\s*\{[\s\S]*?\.results-tabs\s*\{[\s\S]*?display:\s*flex;/,
    );

    expect(workspaceCss).toMatch(/\.results-heading\s*\{\s*scroll-margin-top:/);
    expect(workspaceCss).toContain("scroll-padding-top: 72px;");
    expect(workspaceCss).toContain(
      "scroll-padding-bottom: calc(72px + env(safe-area-inset-bottom, 0px) + 12px);",
    );
    expect(workspaceCss.match(/field-sizing:\s*content;/g)).toHaveLength(1);
  });
});
