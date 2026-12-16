import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RequestInput } from "./RequestInput";
import { SpreadPanel } from "../SpreadPanel";
import { estimateSpread, PRESETS } from "../../core/spread";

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

  it("shows a days-only effort breakdown and website-only rates note without rupee figures for a non-website project", () => {
    const spread = estimateSpread(
      { pages: null, orders: null, contentBy: null, hosting: null },
      PRESETS.mid,
      "mobile_app",
    );
    const html = renderToStaticMarkup(
      createElement(SpreadPanel, {
        mode: "mid",
        rates: PRESETS.mid,
        spread,
        clientBudgetMax: null,
        budgetWarning: null,
        projectKind: "mobile_app",
        onSelectPreset: vi.fn(),
        onChangeRates: vi.fn(),
      }),
    );
    expect(html).not.toContain("₹");
    expect(html).not.toContain("spread-day-rate");
    expect(html).not.toContain("spread-setup-days");
    expect(html).not.toContain("Your rates (editable, your estimate)");
    expect(html).not.toContain("Scope spread preset");
    expect(html).toContain("Effort breakdown (days)");
    expect(html).toContain(
      "Days-only effort estimate for mobile app projects. Rate tables and fee presets are available for websites only.",
    );
  });
});
