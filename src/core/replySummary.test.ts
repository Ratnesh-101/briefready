import { describe, expect, it } from "vitest";
import { countOpenStatusDecisions, formatReplySummary } from "./replySummary";

describe("reply summary counts", () => {
  it("counts open questions separately from unparsed tokens", () => {
    expect(formatReplySummary(2, [
      { token: "5", reason: "not understood" },
      { token: "extra", reason: "not understood" },
    ], 6)).toBe("Applied 2 answers; 6 questions still open; 2 not understood");
  });

  it("reports a hedged-only reply as understood but left open, not zero answered", () => {
    expect(formatReplySummary(0, [
      { token: "1b", reason: "hedged answer", hedge: "maybe" },
    ], 6)).toBe("Understood but hedged: 1b; 6 questions still open");
  });

  it("includes open Unclear/Missing decisions when all numbered questions are answered", () => {
    const openCount = countOpenStatusDecisions(0, 1);
    expect(openCount).toBe(1);
    expect(formatReplySummary(6, [], openCount)).toBe(
      "Applied 6 answers; 1 question still open",
    );
  });

  it("counts open To confirm items so 0 questions still open never appears next to an open item", () => {
    const openCount = countOpenStatusDecisions(0, 0, 1);
    expect(openCount).toBe(1);
    expect(formatReplySummary(6, [], openCount)).toBe(
      "Applied 6 answers; 1 question still open",
    );
  });
});
