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
});
