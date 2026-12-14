import { describe, expect, it } from "vitest";
import { formatReplySummary } from "./replySummary";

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
});
