import { describe, expect, it } from "vitest";
import { maskAllPersonalInfo } from "./mask";

describe("masking found by the ASI adversarial run (Round 3)", () => {
  it.each([
    ["Write to ravi [at] gmail [dot] com anytime", "ravi [at] gmail"],
    ["Use priya.sharma (at) yahoo (dot) co (dot) in please", "priya.sharma (at)"],
    ["Our Instagram is @ravi_kumar_creations for samples", "@ravi_kumar_creations"],
  ])("%s", (text, secret) => {
    expect(maskAllPersonalInfo(text)).not.toContain(secret);
  });
  it("an ordinary email is still masked once and the sentence survives", () => {
    expect(maskAllPersonalInfo("mail ravi@example.com about the site")).toBe("mail [email] about the site");
  });
});
