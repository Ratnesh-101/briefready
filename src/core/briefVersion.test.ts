import { describe, expect, it } from "vitest";
import {
  isBriefVersion,
  nextBriefVersion,
  selectDisplayedResult,
} from "./briefVersion";

describe("briefVersion", () => {
  it("bumps version past v2 on each subsequent reply batch", () => {
    expect(nextBriefVersion("v2", false)).toBe("v2");
    expect(nextBriefVersion("v2", true)).toBe("v3");
    expect(nextBriefVersion("v3", true)).toBe("v4");
  });

  it("validates persisted version strings while remaining backward compatible with v1 and v2", () => {
    expect(isBriefVersion("v1")).toBe(true);
    expect(isBriefVersion("v2")).toBe(true);
    expect(isBriefVersion("v3")).toBe(true);
    expect(isBriefVersion("v0")).toBe(false);
    expect(isBriefVersion("latest")).toBe(false);
  });

  it("selects v1 when toggled to v1 and the latest version otherwise", () => {
    expect(selectDisplayedResult("before", "after", "v1", true)).toBe("before");
    expect(selectDisplayedResult("before", "after", "v3", true)).toBe("after");
    expect(selectDisplayedResult("before", "after", "v1", false)).toBe("after");
  });
});
