import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RequestInput } from "./RequestInput";
import { landOnResults } from "./resultsFocus";
import { ResultsHeading } from "./ResultsHeading";

const baseInputProps = {
  value: "Bakery website",
  onChange: () => {},
  examples: [],
  onSelectExample: () => {},
  onCheck: () => {},
  disabled: false,
};

function countH1(html: string): number {
  return html.match(/<h1[\s>]/g)?.length ?? 0;
}

describe("A6: landing on the results after an analysis", () => {
  it("renders the results heading as a focusable h1", () => {
    const html = renderToStaticMarkup(
      createElement(ResultsHeading, { headingRef: null }),
    );
    expect(html).toMatch(/<h1[^>]*tabindex="-1"[^>]*>Analysis results<\/h1>/);
  });

  it("scrolls the heading to the top and focuses it without a second scroll", () => {
    const heading = {
      scrollIntoView: vi.fn(),
      focus: vi.fn(),
    } as unknown as HTMLElement;

    landOnResults(heading);

    expect(heading.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(heading.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("does nothing when the results heading is not mounted", () => {
    expect(() => landOnResults(null)).not.toThrow();
  });

  it("keeps exactly one h1: the hero title on the landing page, the results heading once results are shown", () => {
    const landing = renderToStaticMarkup(
      createElement(RequestInput, { ...baseInputProps, value: "" }),
    );
    expect(countH1(landing)).toBe(1);

    const compact = renderToStaticMarkup(
      createElement(RequestInput, { ...baseInputProps, compact: true, onEdit: () => {} }),
    );
    expect(countH1(compact)).toBe(0);
    expect(countH1(compact + renderToStaticMarkup(createElement(ResultsHeading, { headingRef: null })))).toBe(1);
  });
});
