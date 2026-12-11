import { describe, it, expect } from "vitest";
import { maskAllPersonalInfo, maskPersonalInfo } from "./mask";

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

  it("masks Aadhaar (4-4-4 grouped and valid 12-digit), PAN, GSTIN, IFSC, bank account, and PIN code", () => {
    const input = [
      "Aadhaar: 2345 6789 0123, 3456-7890-1234, and 456789012345.",
      "PAN ABCDE1234F, GSTIN 27AAPFU0939F1ZV, IFSC SBIN0001234.",
      "Bank account 123456789012, a/c: 98765432109876, acct 112233445566.",
      "PIN code 400001, pincode: 560001, pin 110001.",
    ].join(" ");

    const result = maskPersonalInfo(input);
    expect(result.masked).toBe(
      [
        "Aadhaar: [aadhaar], [aadhaar], and [aadhaar].",
        "PAN [pan], GSTIN [gstin], IFSC [ifsc].",
        "Bank account [account], a/c: [account], acct [account].",
        "PIN code [pin], pincode: [pin], pin [pin].",
      ].join(" "),
    );
    expect(result.sensitiveItems?.map((item) => item.kind)).toEqual([
      "gstin",
      "pan",
      "ifsc",
      "account",
      "account",
      "account",
      "aadhaar",
      "aadhaar",
      "aadhaar",
      "pin",
      "pin",
      "pin",
    ]);
  });

  it("masks GSTIN as [gstin] without splitting embedded PAN, and masks Aadhaar starting with 91 when grouped or triggered", () => {
    const result = maskPersonalInfo(
      "GSTIN 27ABCDE1234F1Z5, Aadhaar 9198 7654 3210, UID 919876543210, call 919876543210. Account 123456789012, call 9876543210.",
    );
    expect(result.masked).toBe(
      "GSTIN [gstin], Aadhaar [aadhaar], UID [aadhaar], call [phone]. Account [account], call [phone].",
    );
  });

  it("does NOT mask amounts, years, dates, page counts, order numbers, invalid Aadhaar (0/1 start), or untriggered PIN/account numbers", () => {
    const negativeCases = [
      "Budget is ₹20000 or 20000 rupees, max budget 30000.",
      "Large amounts: ₹234567890123, ₹ 234567890123, Rs. 234567890123, INR 234567890123, 234567890123 rupees.",
      "Delivery by 2026-12-10 or 15/01/2026 in 2026 with 5 pages.",
      "Order #123456, order 400001, order 123456789, order 12345678901234.",
      "Invalid plain Aadhaar starting with 0 or 1: 012345678901 and 123456789012.",
      "Account balance ₹100000000 and account limit 100000000 rupees.",
      "Account details are stored in our main branch office: 1234567890123.",
      "Short 8-digit ref account 12345678 and 19-digit ref account 1234567890123456789.",
      "Mumbai 400001 and 6-digit code 560001 without pin trigger.",
      "Contact Rahul Sharma at 42 MG Road, Indiranagar, Bengaluru.",
    ];

    for (const text of negativeCases) {
      const result = maskPersonalInfo(text);
      expect(result.masked).toBe(text);
      expect(result.items).toEqual([]);
      expect(result.sensitiveItems).toEqual([]);
    }
  });
});

describe("maskPersonalInfo & maskAllPersonalInfo regression checks", () => {
  it("masks Unicode emails, bare domain URLs, and underscore-prefixed UPI IDs", () => {
    const result = maskPersonalInfo(
      "Contact josé@müller.de, email राम@भारत.in, mail josé.sharma@bakery.com or ram@bäckerei.de. Visit mybakery.in and pay _ravi@oksbi.",
    );
    expect(result.masked).toBe(
      "Contact [email], email [email], mail [email] or [email]. Visit [link] and pay [upi].",
    );
  });

  it("masks 00 international, area-code parenthesized, dot-separated, and NBSP/en-dash phone numbers", () => {
    const result = maskPersonalInfo(
      "Call 0091 98765 43210, 00919876543210, (022) 2345 6789, (0120) 4567890, 555.234.5678, +91.98765.43210, 98765\u00A043210, and 98765\u201343210.",
    );
    expect(result.masked).toBe(
      "Call [phone], [phone], [phone], [phone], [phone], [phone], [phone], and [phone].",
    );
  });

  it("masks NBSP/en-dash Aadhaar, digit-preceded grouped Aadhaar, and spaced or comma-separated bank accounts", () => {
    const result = maskPersonalInfo(
      "Aadhaar 2345\u20136789\u20130123, 2345\u00A06789\u00A00123, Option 1 2345 6789 0123. Account 123456 789012, Account 12345 678901, Account holder: Priya, 12345678901.",
    );
    expect(result.masked).toBe(
      "Aadhaar [aadhaar], [aadhaar], Option 1 [aadhaar]. Account [account], Account [account], Account holder: Priya, [account].",
    );
  });

  it("does not mask order numbers after a comma even when account appears earlier", () => {
    const text = "Account created, order 123456789.";
    const result = maskPersonalInfo(text);
    expect(result.masked).toBe(text);
  });

  it("maskAllPersonalInfo masks contacts, names, and addresses together and is idempotent", () => {
    const raw =
      "Hi, I'm Priya Sharma, call 9876543210 or mail priya@bakery.in. Visit 42 MG Road, Bengaluru 560001.";
    const once = maskAllPersonalInfo(raw);
    expect(once).toBe(
      "Hi, I'm [name], call [phone] or mail [email]. Visit [address].",
    );
    expect(maskAllPersonalInfo(once)).toBe(once);
  });
});
