import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HowItWorks } from "./HowItWorks";
import { RequestInput } from "./RequestInput";
import { SiteFooter } from "./SiteFooter";

describe("Landing, footer, and RequestInput privacy guarantees", () => {
  it("reports browser draft storage honestly in HowItWorks and SiteFooter", () => {
    const howHtml = renderToStaticMarkup(createElement(HowItWorks));
    expect(howHtml).toContain("preview text is sent for analysis");

    const footerHtml = renderToStaticMarkup(createElement(SiteFooter));
    expect(footerHtml).toContain("sends the text in the preview to its analysis service");
    expect(footerHtml).toContain("anything unmasked is included");
  });

  it("masks PII in compact RequestInput summary bar", () => {
    const compactHtml = renderToStaticMarkup(
      createElement(RequestInput, {
        value:
          "Hi, I'm Priya Sharma, call 9876543210, mail priya@bakery.in. Need a 5 page bakery site.",
        onChange: () => {},
        examples: [],
        onSelectExample: () => {},
        onCheck: () => {},
        disabled: false,
        compact: true,
        onEdit: () => {},
      }),
    );

    expect(compactHtml).not.toContain("Priya Sharma");
    expect(compactHtml).not.toContain("9876543210");
    expect(compactHtml).not.toContain("priya@bakery.in");
    expect(compactHtml).toContain("[name]");
    expect(compactHtml).toContain("[phone]");
    expect(compactHtml).toContain("[email]");
  });

  it("disables the top RequestInput textarea while PreviewBox child is open", () => {
    const htmlWithPreview = renderToStaticMarkup(
      createElement(
        RequestInput,
        {
          value: "Hi, I'm Priya Sharma, need a website.",
          onChange: () => {},
          examples: [],
          onSelectExample: () => {},
          onCheck: () => {},
          disabled: false,
        },
        createElement("div", { "data-testid": "mock-preview" }, "Preview"),
      ),
    );

    expect(htmlWithPreview).toMatch(/<textarea[^>]*disabled=""/);
  });
});
