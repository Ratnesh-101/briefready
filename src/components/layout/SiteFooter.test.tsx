import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "./SiteFooter";

describe("SiteFooter version stamp", () => {
  it("formats build hash and date in small footer text", () => {
    const html = renderToStaticMarkup(
      createElement(SiteFooter, {
        buildHash: "abc1234",
        buildDate: "2026-12-12",
      }),
    );

    expect(html).toContain("build abc1234 - 2026-12-12");
  });

  it('falls back to "dev" and current date when values are empty', () => {
    const today = new Date().toISOString().slice(0, 10);
    const html = renderToStaticMarkup(
      createElement(SiteFooter, {
        buildHash: "   ",
        buildDate: "",
      }),
    );

    expect(html).toContain(`build dev - ${today}`);
  });

  it("renders a build stamp using injected Vite define values by default", () => {
    const html = renderToStaticMarkup(createElement(SiteFooter));
    expect(html).toMatch(/build [^\s]+ - \d{4}-\d{2}-\d{2}/);
  });
});
