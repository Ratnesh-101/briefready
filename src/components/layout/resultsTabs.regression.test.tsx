import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getNextTabOnKey } from "../../pipeline";
import { RESULTS_DEFAULT_TAB, ResultsLayout, type ResultsTab } from "./ResultsLayout";

function renderTabs(activeTab: ResultsTab): string {
  return renderToStaticMarkup(
    createElement(ResultsLayout, {
      original: createElement("p", null, "ORIGINAL"),
      points: createElement("p", null, "POINTS"),
      brief: createElement("p", null, "BRIEF"),
      questions: createElement("p", null, "QUESTIONS"),
      activeTab,
      onChangeTab: () => {},
    }),
  );
}

describe("results open on the brief", () => {
  it("makes the brief the default tab", () => {
    expect(RESULTS_DEFAULT_TAB).toBe("brief");
  });

  it("puts the Brief tab first in the tab order, then Message, Review and Questions", () => {
    const html = renderTabs(RESULTS_DEFAULT_TAB);
    const order = ["tab-brief", "tab-original", "tab-points", "tab-questions"].map((id) =>
      html.indexOf(`id="${id}"`),
    );
    expect(order.every((index) => index > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("marks the Brief tab as selected and focusable when it is the default", () => {
    const html = renderTabs(RESULTS_DEFAULT_TAB);
    const briefTag = html.match(/<button[^>]*id="tab-brief"[^>]*>/)?.[0] ?? "";
    const messageTag = html.match(/<button[^>]*id="tab-original"[^>]*>/)?.[0] ?? "";
    expect(briefTag).toContain('aria-selected="true"');
    expect(briefTag).toContain('tabindex="0"');
    expect(messageTag).toContain('aria-selected="false"');
    expect(messageTag).toContain('tabindex="-1"');
  });

  it("keeps arrow-key and Home/End navigation working in the new order", () => {
    const tabs = ["brief", "original", "points", "questions"] as const;
    expect(getNextTabOnKey("brief", tabs, "ArrowRight")).toBe("original");
    expect(getNextTabOnKey("brief", tabs, "ArrowLeft")).toBe("questions");
    expect(getNextTabOnKey("brief", tabs, "Home")).toBe("brief");
    expect(getNextTabOnKey("brief", tabs, "End")).toBe("questions");
  });
});
