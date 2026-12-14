import { describe, expect, it } from "vitest";
import { maskAllPersonalInfo } from "./mask";

describe("maskAllPersonalInfo privacy regression tests", () => {
  it("masks 6-digit PIN, pincode, postal code, and zip code phrases including 'is'", () => {
    expect(maskAllPersonalInfo("My PIN code is 560001, need a site")).toBe(
      "My PIN code is [pin], need a site",
    );
    expect(maskAllPersonalInfo("My pincode is 560001, need a site")).toBe(
      "My pincode is [pin], need a site",
    );
    expect(maskAllPersonalInfo("My postal code is 560001, need a site")).toBe(
      "My postal code is [pin], need a site",
    );
    expect(maskAllPersonalInfo("Postal code 560001, need a site")).toBe(
      "Postal code [pin], need a site",
    );
    expect(maskAllPersonalInfo("My zip code is 560001, need a site")).toBe(
      "My zip code is [pin], need a site",
    );
    expect(maskAllPersonalInfo("Zip code: 560001, need a site")).toBe(
      "Zip code: [pin], need a site",
    );
  });

  it("masks bank account numbers even when IFSC or email placeholders appear after Account", () => {
    expect(maskAllPersonalInfo("Account IFSC SBIN0001234 12345678901234")).toBe(
      "Account IFSC [ifsc] [account]",
    );
    expect(maskAllPersonalInfo("Account (priya@gmail.com) 012345678901")).toBe(
      "Account ([email]) [account]",
    );
  });

  it("masks full names separated by double spaces or tabs without leaving trailing letters", () => {
    expect(maskAllPersonalInfo("Hi, I'm Priya  Sharma, need a website")).toBe(
      "Hi, I'm [name], need a website",
    );
    expect(maskAllPersonalInfo("Hi, I'm Priya\tSharma, need a website")).toBe(
      "Hi, I'm [name], need a website",
    );
    expect(maskAllPersonalInfo("Regards,  Dr.  Rahul  Mehta")).toBe(
      "Regards,  [name]",
    );
  });

  it("masks names after greetings ending with an exclamation mark", () => {
    expect(maskAllPersonalInfo("Hi! Priya, I need a bakery website.")).toBe(
      "Hi! [name], I need a bakery website.",
    );
    expect(
      maskAllPersonalInfo("Hello! Rahul Mehta, please send a quote."),
    ).toBe("Hello! [name], please send a quote.");
  });

  it("masks city-hyphen-PIN combinations such as Mumbai-400001", () => {
    expect(maskAllPersonalInfo("Store in Mumbai-400001.")).toBe(
      "Store in Mumbai-[address].",
    );
  });

  it("fully masks short domains and domains with query parameters as [link]", () => {
    expect(maskAllPersonalInfo("t.me/priyasharma")).toBe("[link]");
    expect(maskAllPersonalInfo("x.com/priyasharma")).toBe("[link]");
    expect(maskAllPersonalInfo("myshop.com?owner=priya")).toBe("[link]");
    expect(
      maskAllPersonalInfo(
        "Reach me at t.me/priyasharma, x.com/priyasharma, or myshop.com?owner=priya.",
      ),
    ).toBe("Reach me at [link], [link], or [link].");
  });

  it("does NOT mask prices, budgets, non-name greetings, abbreviations, versions, page counts, or dates", () => {
    const safeCases = [
      "₹560001",
      "Total cost is ₹560001 for the project.",
      "budget 400001",
      "Our budget 400001 includes hosting.",
      "Hi! We need a website",
      "Hello! Need a logo",
      "e.g. 2 pages",
      "Add sections e.g. 2 pages for services.",
      "version 2.5",
      "Update from version 2.5 to 3.0.",
      "Need 5 pages and 12 sections.",
      "Target launch date is 15/01/2026 or 2026-12-10 in 2026.",
    ];

    for (const text of safeCases) {
      expect(maskAllPersonalInfo(text)).toBe(text);
    }
  });
});

describe("privacy masking does not over-mask", () => {
  it.each([
    "I am a B.Com graduate and my sister did M.Com",
    "Our plan-200000 package",
  ])("leaves %s unchanged", (text) => {
    expect(maskAllPersonalInfo(text)).toBe(text);
  });
});
