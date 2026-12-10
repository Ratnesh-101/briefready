import { describe, it, expect } from "vitest";
import { maskPersonalInfo } from "./mask";

describe("maskPersonalInfo", () => {
  it("masks email addresses", () => {
    const result = maskPersonalInfo("Reach out at Priya.Sharma+work@gmail.com.");
    expect(result.masked).toBe("Reach out at [email].");
    expect(result.items).toEqual([
      {
        kind: "email",
        original: "Priya.Sharma+work@gmail.com",
        placeholder: "[email]",
      },
    ]);
  });

  it("masks http, https, and www URLs without swallowing trailing punctuation", () => {
    const result = maskPersonalInfo(
      "Check https://example.com/about, http://foo.in and www.myshop.co.in!",
    );
    expect(result.masked).toBe("Check [link], [link] and [link]!");
    expect(result.items.map((item) => item.original)).toEqual([
      "https://example.com/about",
      "http://foo.in",
      "www.myshop.co.in",
    ]);
  });

  it("masks UPI IDs including phone-based UPI handles", () => {
    const result = maskPersonalInfo("Pay to ravi@oksbi or 9876543210@ybl.");
    expect(result.masked).toBe("Pay to [upi] or [upi].");
    expect(result.items).toEqual([
      { kind: "upi", original: "ravi@oksbi", placeholder: "[upi]" },
      { kind: "upi", original: "9876543210@ybl", placeholder: "[upi]" },
    ]);
  });

  it("masks Indian, spaced, dashed, and international phone numbers", () => {
    const result = maskPersonalInfo(
      "Call 9876543210, 98765 43210, 98765-43210, +91 98765 43210, or +1 (555) 234-5678.",
    );
    expect(result.masked).toBe(
      "Call [phone], [phone], [phone], [phone], or [phone].",
    );
    expect(result.items).toHaveLength(5);
    expect(result.items.every((item) => item.kind === "phone")).toBe(true);
  });

  it("masks a mixed message in order: email, url, upi, phone", () => {
    const result = maskPersonalInfo(
      "Call +91 98765 43210, pay ravi@oksbi, see https://site.com/9876543210 or mail a@b.com",
    );
    expect(result.masked).toBe(
      "Call [phone], pay [upi], see [link] or mail [email]",
    );
    expect(result.items.map((item) => item.kind)).toEqual([
      "email",
      "url",
      "upi",
      "phone",
    ]);
  });

  it("does not mask plain numbers such as budgets, dates, or page counts", () => {
    const input =
      "Need 4 pages in 15 days before 2026 with budget ₹20000 and +500 bonus.";
    const result = maskPersonalInfo(input);
    expect(result.masked).toBe(input);
    expect(result.items).toEqual([]);
  });

  it("masks 0-prefixed, 91-prefixed, parenthesized phones, hyphenated UPI, short domains, and degenerate http:// while ignoring amounts/dates", () => {
    const pii = maskPersonalInfo(
      "Call 09876543210, 919876543210, (555) 234-5678, pay shop@ok-axis or r@x, mail a@b.c, see http://.",
    );
    expect(pii.masked).toBe(
      "Call [phone], [phone], [phone], pay [upi] or [upi], mail [email], see [link].",
    );

    const safe = "3 pages in 2026, delivery 15/01/2026, budget 20000 rupees.";
    const safeResult = maskPersonalInfo(safe);
    expect(safeResult.masked).toBe(safe);
    expect(safeResult.items).toEqual([]);
  });
});
