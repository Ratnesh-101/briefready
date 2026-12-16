import { describe, expect, it } from "vitest";
import { parseApprovalCommand } from "./scopePack";

describe("approval code typed with spaces or no dash (Round 3)", () => {
  it.each(["APPROVE BR 1A2B", "approve br1a2b", "Approve  BR - 1a2b.", "APPROVE br–1A2B"])(
    "%s approves the current version",
    (text) => {
      expect(parseApprovalCommand(text, "BR-1A2B")).toEqual({ kind: "approved", code: "BR-1A2B" });
    },
  );
  it("a spaced old code is reported as an earlier version", () => {
    expect(parseApprovalCommand("approve br 0001", "BR-1A2B", "BR-0001")).toMatchObject({
      kind: "rejected",
      reason: "stale_code",
    });
  });
  it("a spaced wrong code is rejected with the canonical code in the message", () => {
    const r = parseApprovalCommand("approve br 9999", "BR-1A2B");
    expect(r).toMatchObject({ kind: "rejected", reason: "wrong_code", submittedCode: "BR-9999" });
  });
  it("words after the code are not an approval", () => {
    expect(parseApprovalCommand("APPROVE BR-1A2B please", "BR-1A2B")).toEqual({ kind: "none" });
  });
});
