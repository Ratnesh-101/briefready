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

describe("emails written in words", () => {
  it("masks 'sneha dot iyer at rediffmail dot com'", () => {
    expect(maskAllPersonalInfo("Write to sneha dot iyer at rediffmail dot com.")).toBe("Write to [email].");
  });
  it.each(["Meet me at the cafe", "We open at nine and close at five", "look at dot patterns"])("leaves ordinary text alone: %s", (t) => {
    expect(maskAllPersonalInfo(t)).toBe(t);
  });
});

describe("masking found by the ASI1 read-only review (Round 3)", () => {
  it("masks an account number after 'account,'", () => {
    expect(maskAllPersonalInfo("please update my account, 123456789012")).not.toContain("123456789012");
  });
  it("masks the whole of 'john (at) gmail.com'", () => {
    expect(maskAllPersonalInfo("reach me at john (at) gmail.com")).not.toContain("john");
  });
  it("keeps the full stop after a handle", () => {
    expect(maskAllPersonalInfo("thanks @john.")).toBe("thanks [link].");
  });
  it("still leaves ordinary sentences with an @ untouched in meaning", () => {
    expect(maskAllPersonalInfo("meet at 5, then call.")).toBe("meet at 5, then call.");
  });
});
