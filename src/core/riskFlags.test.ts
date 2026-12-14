import { describe, expect, it } from "vitest";
import { isTightDeadline, needsFeasibilityCheck } from "./riskFlags";

describe("timeline and feasibility risk flags", () => {
  const now = new Date(2026, 11, 14, 10);

  it.each(["delivered today", "tonight", "tomorrow", "within 2 days", "kal tak", "parso tak"])(
    "flags the under-three-day deadline %s",
    (text) => expect(isTightDeadline(text, now)).toBe(true),
  );
  it("does not flag a two-week deadline", () => {
    expect(isTightDeadline("in 2 weeks", now)).toBe(false);
  });
  it("marks a large feature set with a small budget or tight time for a feasibility check", () => {
    expect(needsFeasibilityCheck(9, 50_000, "2 weeks", now)).toBe(true);
    expect(needsFeasibilityCheck(9, null, "within 2 days", now)).toBe(true);
    expect(needsFeasibilityCheck(3, 20_000, "tomorrow", now)).toBe(false);
    expect(needsFeasibilityCheck(9, 200_000, "in 2 weeks", now)).toBe(false);
  });
});
