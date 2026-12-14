import { describe, expect, it } from "vitest";
import { selectDisplayedResult } from "./briefVersion";

describe("selected brief version is the workspace result source", () => {
  const v1 = { marker: "before reply", missing: 4, points: ["original"] };
  const v2 = { marker: "after reply", missing: 1, points: ["reply"] };

  it("selects the pre-reply snapshot for v1 counts, evidence and questions", () => {
    expect(selectDisplayedResult(v1, v2, "v1", true)).toBe(v1);
  });

  it("selects the recomputed snapshot for v2 counts, evidence and questions", () => {
    expect(selectDisplayedResult(v1, v2, "v2", true)).toBe(v2);
  });

  it("uses the only available analysis before any reply", () => {
    expect(selectDisplayedResult(v1, v1, "v1", false)).toBe(v1);
  });
});
