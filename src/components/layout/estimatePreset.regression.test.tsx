import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RequestInput } from "./RequestInput";
import { SpreadPanel } from "../SpreadPanel";
import { PRESETS } from "../../core/spread";

describe("landing estimate preset and website rate notice", () => {
  it("exposes an Off-by-default preset selector before analysis", () => {
    const html = renderToStaticMarkup(
      createElement(RequestInput, {
        value: "",
        onChange: vi.fn(),
        examples: [],
        onSelectExample: vi.fn(),
        onCheck: vi.fn(),
        disabled: false,
        spreadMode: "off",
        onSelectSpreadPreset: vi.fn(),
      }),
    );
    expect(html).toContain("Estimate preset");
    expect(html).toMatch(/<option value="off" selected="">Off<\/option>/);
  });

  it("warns when website rates are displayed for a non-website project", () => {
    const html = renderToStaticMarkup(
      createElement(SpreadPanel, {
        mode: "mid",
        rates: PRESETS.mid,
        spread: null,
        clientBudgetMax: null,
        budgetWarning: null,
        projectKind: "mobile_app",
        onSelectPreset: vi.fn(),
        onChangeRates: vi.fn(),
      }),
    );
    expect(html).toContain("Website rates; this estimate may not apply to a mobile app.");
  });
});
