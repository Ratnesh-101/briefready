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

describe("phone numbers written oddly", () => {
  it.each([
    ["new sim 9876.543.210 save it", "9876.543.210"],
    ["call nine eight seven six five four three two one zero now", "nine eight seven"],
  ])("%s", (text, secret) => {
    expect(maskAllPersonalInfo(text)).not.toContain(secret);
  });
  it("short number words are left alone", () => {
    expect(maskAllPersonalInfo("we need two or three pages")).toBe("we need two or three pages");
  });
});
