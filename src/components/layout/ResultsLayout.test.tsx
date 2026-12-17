import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResultsLayout } from "./ResultsLayout";

describe("ResultsLayout", () => {
  it("labels the questions tab as 'Questions & reply' so mobile users can find the reply box", () => {
    const html = renderToStaticMarkup(
      createElement(ResultsLayout, {
        original: createElement("div", null, "original"),
        points: createElement("div", null, "points"),
        brief: createElement("div", null, "brief"),
        questions: createElement("div", null, "questions"),
        activeTab: "brief",
        onChangeTab: () => undefined,
      }),
    );

    expect(html).toContain('id="tab-questions"');
    expect(html).toContain(">Questions &amp; reply</button>");
  });

  it("makes all four tabs reachable with Tab and preserves their ARIA attributes", () => {
    const html = renderToStaticMarkup(
      createElement(ResultsLayout, {
        original: createElement("div", null, "original"),
        points: createElement("div", null, "points"),
        brief: createElement("div", null, "brief"),
        questions: createElement("div", null, "questions"),
        activeTab: "brief",
        onChangeTab: () => undefined,
      }),
    );

    expect(html).not.toContain('tabindex="-1"');

    for (const tab of [
      { id: "brief", selected: "true" },
      { id: "original", selected: "false" },
      { id: "points", selected: "false" },
      { id: "questions", selected: "false" },
    ]) {
      expect(html).toContain(
        `id="tab-${tab.id}" tabindex="0" aria-selected="${tab.selected}"`,
      );
    }
  });
});
