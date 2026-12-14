import { describe, expect, it } from "vitest";
import { hasDiscardableBriefWork, shouldConfirmReanalysis } from "./analysisGuard";

describe("analysis discard confirmation", () => {
  it("treats edits, label overrides and replies as work that needs confirmation", () => {
    expect(hasDiscardableBriefWork({ "features:p1": "menu page" }, {}, false)).toBe(true);
    expect(hasDiscardableBriefWork({}, { p1: { label: "unclear" } }, false)).toBe(true);
    expect(hasDiscardableBriefWork({}, {}, true)).toBe(true);
    expect(hasDiscardableBriefWork({}, {}, false)).toBe(false);
  });

  it("asks before re-analysis only when existing results and user work will be discarded", () => {
    expect(shouldConfirmReanalysis(true, true)).toBe(true);
    expect(shouldConfirmReanalysis(true, false)).toBe(false);
    expect(shouldConfirmReanalysis(false, true)).toBe(false);
  });
});
