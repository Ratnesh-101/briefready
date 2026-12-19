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
  it.each(["APPROVE BR-1A2B please", "Ok, APPROVE BR-1A2B!!", "approve br-1a2b \u{1F44D}", "\uFF21\uFF30\uFF30\uFF32\uFF2F\uFF36\uFF25 \uFF22\uFF32\uFF0D\uFF11\uFF21\uFF12\uFF22", "APPROVE BR-1A2B, thanks"])(
    "a polite or decorated command still approves: %s",
    (text) => {
      expect(parseApprovalCommand(text, "BR-1A2B")).toEqual({ kind: "approved", code: "BR-1A2B" });
    },
  );
  it.each(["APPROVE BR-1A2B and also add a blog", "do not approve BR-1A2B", "I will not approve BR-1A2B yet", "Please do not approve BR-1A2B"])(
    "other words around the command are not an approval: %s",
    (text) => {
      expect(parseApprovalCommand(text, "BR-1A2B")).toEqual({ kind: "none" });
    },
  );
});

describe("Hinglish approval", () => {
  it("'approve kar diya BR-1A2B' approves", () => {
    expect(parseApprovalCommand("approve kar diya BR-1A2B", "BR-1A2B")).toEqual({ kind: "approved", code: "BR-1A2B" });
  });
});

describe("punctuation around the code (ASI1 read-only review)", () => {
  it.each(["APPROVE BR-1A2B,", "APPROVE: BR-1A2B", "approve - br-1a2b;"])(
    "%s approves",
    (text) => {
      expect(parseApprovalCommand(text, "BR-1A2B")).toEqual({ kind: "approved", code: "BR-1A2B" });
    },
  );
  it("does not accept a question asking whether to approve", () => {
    expect(parseApprovalCommand("APPROVE BR-1A2B?", "BR-1A2B")).toEqual({ kind: "none" });
  });
  it("a wrong code with punctuation reports the clean code", () => {
    expect(parseApprovalCommand("APPROVE BR-9999,", "BR-1A2B")).toMatchObject({ kind: "rejected", submittedCode: "BR-9999" });
  });
});
