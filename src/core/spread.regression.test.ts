import { describe, expect, it } from "vitest";
import {
  PRESETS,
  budgetFlag,
  estimateSpread,
  type Spread,
} from "./spread";

describe("spread regressions (Verifier #9 [MED])", () => {
  it("budgetFlag returns null for null, zero, negative, or non-finite budgets", () => {
    const spread = estimateSpread(
      { pages: "3-5", orders: "form", contentBy: "you", hosting: "setup" },
      PRESETS.mid,
    ); // minMoney = 15000

    expect(budgetFlag(null, spread)).toBeNull();
    expect(budgetFlag(0, spread)).toBeNull();
    expect(budgetFlag(-5000, spread)).toBeNull();
    expect(budgetFlag(Number.NaN, spread)).toBeNull();
    expect(budgetFlag(Number.POSITIVE_INFINITY, spread)).toBeNull();
    expect(budgetFlag(Number.NEGATIVE_INFINITY, spread)).toBeNull();

    const nonFiniteSpread: Spread = {
      ...spread,
      minMoney: Number.NaN,
    };
    expect(budgetFlag(10000, nonFiniteSpread)).toBeNull();

    expect(budgetFlag(10000, spread)).toBe("below_estimate");
    expect(budgetFlag(15000, spread)).toBeNull();
  });

  it("estimateSpread falls back to open pages range for invalid numeric pages (< 1 or non-finite)", () => {
    const openSpread = estimateSpread(
      { pages: null, orders: "none", contentBy: "you", hosting: "have" },
      PRESETS.mid,
    );

    expect(
      estimateSpread(
        { pages: 0, orders: "none", contentBy: "you", hosting: "have" },
        PRESETS.mid,
      ),
    ).toEqual(openSpread);
    expect(
      estimateSpread(
        { pages: -2, orders: "none", contentBy: "you", hosting: "have" },
        PRESETS.mid,
      ),
    ).toEqual(openSpread);
    expect(
      estimateSpread(
        { pages: Number.NaN, orders: "none", contentBy: "you", hosting: "have" },
        PRESETS.mid,
      ),
    ).toEqual(openSpread);
  });
});
