import { describe, expect, it } from "vitest";
import { mergePassPoints } from "./_lib/openai.js";
import type { AnalysePoint } from "./_lib/schema.js";

function makePoint(overrides: Partial<AnalysePoint> = {}): AnalysePoint {
  return {
    decision: "Decision A",
    value: "Shared value",
    suggested_label: "confirmed",
    quotes: ["first quote"],
    note: "",
    ...overrides,
  };
}

function passed(points: AnalysePoint[]) {
  return { ok: true as const, points };
}

describe("mergePassPoints", () => {
  it("keeps the first-seen point and label when duplicates agree", () => {
    const first = makePoint({
      suggested_label: "confirmed",
      quotes: ["first quote", "second quote"],
      note: "first note",
    });
    const duplicate = makePoint({
      suggested_label: "confirmed",
      quotes: ["second quote"],
      note: "second note",
    });

    const result = mergePassPoints([passed([first]), passed([duplicate])]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      decision: first.decision,
      value: first.value,
      suggested_label: "confirmed",
      quotes: ["first quote", "second quote"],
      note: "first note",
    });
  });

  it("downgrades confirmed versus unclear to unclear", () => {
    const first = makePoint({
      value: "Original value",
      suggested_label: "confirmed",
    });
    const duplicate = makePoint({
      value: "original value",
      suggested_label: "unclear",
    });

    const result = mergePassPoints([passed([first]), passed([duplicate])]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      decision: first.decision,
      value: "Original value",
      suggested_label: "unclear",
    });
  });

  it("downgrades unclear versus confirmed to unclear in reverse order", () => {
    const first = makePoint({
      value: "The complete shared value",
      suggested_label: "unclear",
    });
    const duplicate = makePoint({
      value: "shared value",
      suggested_label: "confirmed",
    });

    const result = mergePassPoints([passed([first]), passed([duplicate])]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      value: "The complete shared value",
      suggested_label: "unclear",
    });
  });

  it("does not merge points with different decisions", () => {
    const first = makePoint({
      decision: "Decision A",
      suggested_label: "confirmed",
    });
    const other = makePoint({
      decision: "Decision B",
      suggested_label: "unclear",
    });

    const result = mergePassPoints([passed([first]), passed([other])]);

    expect(result).toEqual([first, other]);
  });

  it("ignores failed passes", () => {
    const ignoredPoint = makePoint({ decision: "Ignored decision" });
    const visiblePoint = makePoint({ decision: "Visible decision" });
    const failedPass = {
      ok: false as const,
      error: "Pass failed",
      points: [ignoredPoint],
    };

    const result = mergePassPoints([failedPass, passed([visiblePoint])]);

    expect(result).toEqual([visiblePoint]);
  });

  it("respects the merged-points cap", () => {
    const points = Array.from({ length: 45 }, (_, index) =>
      makePoint({
        decision: `Decision ${index}`,
        value: `Value ${index}`,
      }),
    );

    const result = mergePassPoints([passed(points)]);

    expect(result).toHaveLength(40);
    expect(result).toEqual(points.slice(0, 40));
  });

  it("unions quotes without duplicates when downgrading a duplicate", () => {
    const first = makePoint({
      suggested_label: "confirmed",
      quotes: ["first quote", "shared quote"],
    });
    const duplicate = makePoint({
      suggested_label: "unclear",
      quotes: ["shared quote", "second quote", "second quote"],
    });

    const result = mergePassPoints([passed([first]), passed([duplicate])]);

    expect(result).toHaveLength(1);
    expect(result[0]?.quotes).toEqual([
      "first quote",
      "shared quote",
      "second quote",
    ]);
  });
});
