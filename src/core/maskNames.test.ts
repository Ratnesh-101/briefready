import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../examples";
import { maskPersonalInfo } from "./mask";
import {
  applyNameAndAddressMasks,
  applyNameAndAddressMasksDetailed,
  detectNamesAndAddresses,
  mapMaskedRangeToOriginal,
  type NameAddressDetection,
} from "./maskNames";

describe("detectNamesAndAddresses - names", () => {
  it("detects names after greetings, self-introductions, and sign-offs", () => {
    const cases: { input: string; expectedNames: string[] }[] = [
      { input: "Hi, I'm Priya and I need a bakery site.", expectedNames: ["Priya"] },
      { input: "Hello, I am Rahul Mehta. Need 5 pages.", expectedNames: ["Rahul Mehta"] },
      { input: "This is Sam calling about the website.", expectedNames: ["Sam"] },
      { input: "Hi, my name is Anita Sharma and we run a clinic.", expectedNames: ["Anita Sharma"] },
      { input: "My name is priya and I need a landing page.", expectedNames: ["priya"] },
      { input: "Dear Vikram Rao, please share your quote.", expectedNames: ["Vikram Rao"] },
      { input: "Hi Priya, can you build an online store?", expectedNames: ["Priya"] },
      { input: "Need a gym website.\nRegards, Rahul Mehta", expectedNames: ["Rahul Mehta"] },
      { input: "Send cost estimate.\nThanks, Anita", expectedNames: ["Anita"] },
      { input: "Warm regards, Dr. Sneha Nair", expectedNames: ["Dr. Sneha Nair"] },
      { input: "Best, A. K. Verma", expectedNames: ["A. K. Verma"] },
      { input: "Contact Rahul Sharma for details.", expectedNames: ["Rahul Sharma"] },
    ];

    for (const { input, expectedNames } of cases) {
      const detections = detectNamesAndAddresses(input);
      const names = detections.filter((d) => d.kind === "name");
      expect(names.map((n) => n.text)).toEqual(expectedNames);
      for (const det of names) {
        expect(input.slice(det.start, det.end)).toBe(det.text);
        expect(det.id).toBeTruthy();
      }
    }
  });

  it("does NOT false-positive on common pronouns, brands, weekdays, months, greetings, or examples", () => {
    const safeCases = [
      "Hi, I need a website for my bakery.",
      "Hi! I need a modern website with menu and online ordering.",
      "Hi, Please send a quote by Monday in January.",
      "Hello, Google Maps, Instagram, and WhatsApp integration needed.",
      "Thanks, Please confirm before Friday or February.",
      "This is urgent and important for our business.",
      "I am interested in a clean portfolio website.",
      "I am looking for a developer to build a coaching site.",
      "Dear Sir, Dear Madam, Dear Team, please review.",
      "Contact Us or fill the Contact Form on Wednesday.",
      "Best price and Best quality in March.",
      "My name is not important, need 4 pages.",
      ...EXAMPLES.map((ex) => ex.text),
    ];

    for (const text of safeCases) {
      const detections = detectNamesAndAddresses(text);
      expect(detections).toEqual([]);
    }
  });
});

describe("detectNamesAndAddresses - Indian & street addresses", () => {
  it("detects street suffixes, house/flat numbers, sectors, blocks, and 6-digit Indian PIN codes", () => {
    const cases: { input: string; expectedAddresses: string[] }[] = [
      {
        input: "Visit us at 42 MG Road, Indiranagar, Bengaluru 560001.",
        expectedAddresses: ["42 MG Road, Indiranagar, Bengaluru 560001"],
      },
      {
        input: "Office is at 15 Park St, Kolkata.",
        expectedAddresses: ["15 Park St, Kolkata"],
      },
      {
        input: "Deliver to 14 Connaught Rd, New Delhi.",
        expectedAddresses: ["14 Connaught Rd, New Delhi"],
      },
      {
        input: "Shop at 221B Baker Street, London.",
        expectedAddresses: ["221B Baker Street"],
      },
      {
        input: "Clinic is in B-24, Lajpat Nagar, New Delhi 110024.",
        expectedAddresses: ["B-24, Lajpat Nagar, New Delhi 110024"],
      },
      {
        input: "House No. 18, Patel Colony, Jaipur.",
        expectedAddresses: ["House No. 18, Patel Colony, Jaipur"],
      },
      {
        input: "Meet at Plot 7, Sector 14, Gurgaon 122001.",
        expectedAddresses: ["Plot 7, Sector 14, Gurgaon 122001"],
      },
      {
        input: "Address: 12/4 Tilak Marg, Jaipur.",
        expectedAddresses: ["12/4 Tilak Marg, Jaipur"],
      },
      {
        input: "Near 2nd Lane, HSR Layout.",
        expectedAddresses: ["2nd Lane, HSR Layout"],
      },
      {
        input: "Flat 302, Greenview Apartments, Pune 411001.",
        expectedAddresses: ["Flat 302, Greenview Apartments, Pune 411001"],
      },
      {
        input: "A-404, Sunshine Society, Mumbai 400058.",
        expectedAddresses: ["A-404, Sunshine Society, Mumbai 400058"],
      },
      {
        input: "Office in Block B, Sector 62, Noida.",
        expectedAddresses: ["Block B, Sector 62, Noida"],
      },
      {
        input: "Flat No. 4B, Lotus Tower, Bandra West.",
        expectedAddresses: ["Flat No. 4B, Lotus Tower, Bandra West"],
      },
      {
        input: "Store located in Mumbai 400001 and Pune 411001.",
        expectedAddresses: ["400001", "411001"],
      },
    ];

    for (const { input, expectedAddresses } of cases) {
      const detections = detectNamesAndAddresses(input);
      const addresses = detections.filter((d) => d.kind === "address");
      expect(addresses.map((a) => a.text)).toEqual(expectedAddresses);
      for (const det of addresses) {
        expect(input.slice(det.start, det.end)).toBe(det.text);
      }
    }
  });

  it("does not swallow trailing non-address words like Please or Monday after a street", () => {
    const text = "Office is at 15 Park St, Please confirm by Monday.";
    const detections = detectNamesAndAddresses(text);
    expect(detections.map((d) => d.text)).toEqual(["15 Park St"]);
  });

  it("does NOT false-positive on budgets, orders, page counts, IT sector, ad block, or already-masked [pin]", () => {
    const safeCases = [
      "Need 1st draft and 2nd revision by Friday.",
      "In this IT sector I need a fast website.",
      "Please add no ad block warning.",
      "Budget is ₹200000 or 200000 rupees.",
      "Budget is 150000 to 200000 for e-commerce.",
      "Order #400001 and order 560001 for 100000 users.",
      "We are on the road to launch, hit the road soon.",
      "PIN code [pin] and pincode [pin] already masked.",
    ];

    for (const text of safeCases) {
      const detections = detectNamesAndAddresses(text);
      expect(detections).toEqual([]);
    }
  });
});

describe("composition with maskPersonalInfo, apply, unmask, manual ranges, and overlaps", () => {
  it("composes cleanly after maskPersonalInfo without double-masking [pin] or [phone]/[email]", () => {
    const raw =
      "Hi, I'm Priya Sharma. Call +91 98765 43210 or email priya@bakery.in. Address: 42 MG Road, Indiranagar, Bengaluru 560001. PIN code 560002. Regards, Rahul Mehta";
    const base = maskPersonalInfo(raw);
    expect(base.masked).toContain("[phone]");
    expect(base.masked).toContain("[email]");
    expect(base.masked).toContain("PIN code [pin]");

    const detections = detectNamesAndAddresses(base.masked);
    expect(detections.map((d) => `${d.kind}:${d.text}`)).toEqual([
      "name:Priya Sharma",
      "address:42 MG Road, Indiranagar, Bengaluru 560001",
      "name:Rahul Mehta",
    ]);

    const allEnabled = new Set(detections.map((d) => d.id));
    const fullyMasked = applyNameAndAddressMasks(
      base.masked,
      detections,
      allEnabled,
    );
    expect(fullyMasked).toBe(
      "Hi, I'm [name]. Call [phone] or email [email]. Address: [address]. PIN code [pin]. Regards, [name]",
    );

    // Unmasking one false-positive detection restores only that original text while keeping others masked.
    const withoutRahul = new Set(
      detections.filter((d) => d.text !== "Rahul Mehta").map((d) => d.id),
    );
    const partialMasked = applyNameAndAddressMasks(
      base.masked,
      detections,
      withoutRahul,
    );
    expect(partialMasked).toBe(
      "Hi, I'm [name]. Call [phone] or email [email]. Address: [address]. PIN code [pin]. Regards, Rahul Mehta",
    );
  });

  it("supports manual [private] ranges, merges overlapping manual ranges, and maps masked selections back to original", () => {
    const text = "Hi, I'm Priya, build a site for Sunrise Bakery in Koramangala.";
    const detections = detectNamesAndAddresses(text);
    expect(detections.map((d) => d.text)).toEqual(["Priya"]);

    const enabled = new Set(detections.map((d) => d.id));
    const firstPass = applyNameAndAddressMasksDetailed(text, detections, enabled);
    expect(firstPass.masked).toBe(
      "Hi, I'm [name], build a site for Sunrise Bakery in Koramangala.",
    );

    // User selects "Sunrise Bakery" in the masked preview string.
    const selStart = firstPass.masked.indexOf("Sunrise Bakery");
    const selEnd = selStart + "Sunrise Bakery".length;
    const mapped = mapMaskedRangeToOriginal(firstPass.segments, selStart, selEnd);
    expect(mapped).not.toBeNull();
    expect(text.slice(mapped!.start, mapped!.end)).toBe("Sunrise Bakery");

    // Overlapping manual ranges merge cleanly into a single [private].
    const kStart = text.indexOf("Bakery");
    const kEnd = text.indexOf(" in");
    const applied = applyNameAndAddressMasks(text, detections, enabled, [
      mapped!,
      { start: kStart, end: kEnd + 3 },
    ]);
    expect(applied).toBe(
      "Hi, I'm [name], build a site for [private] Koramangala.",
    );
  });

  it("handles overlapping custom detections safely and lets manual ranges override automatic detections", () => {
    const text = "Contact Priya Mehta at 42 MG Road.";
    const customDetections: NameAddressDetection[] = [
      { id: "d1", kind: "name", text: "Priya Mehta", start: 8, end: 19 },
      { id: "d2", kind: "name", text: "Mehta", start: 14, end: 19 },
      { id: "d3", kind: "address", text: "42 MG Road", start: 23, end: 33 },
    ];

    // Overlapping detections keep longest/earliest without duplicating placeholders.
    expect(
      applyNameAndAddressMasks(text, customDetections, new Set(["d1", "d2", "d3"])),
    ).toBe("Contact [name] at [address].");

    // Manual range overlapping d1 replaces it with [private] without corrupting offsets.
    const result = applyNameAndAddressMasks(text, [customDetections[0], customDetections[2]], new Set(["d1", "d3"]), [
      { start: 8, end: 13 }, // "Priya"
      { start: -5, end: -1 }, // ignored out-of-bounds
      { start: 20, end: 20 }, // ignored empty range
    ]);
    expect(result).toBe("Contact [private] Mehta at [address].");
  });

  it("works in a window-less / localStorage-less environment without touching browser globals", () => {
    const origWin = Object.getOwnPropertyDescriptor(globalThis, "window");
    const origStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

    Object.defineProperty(globalThis, "window", {
      configurable: true,
      get() {
        throw new Error("maskNames must not touch window");
      },
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("maskNames must not touch localStorage");
      },
    });

    try {
      const sample = "Hi, I'm Priya at 42 MG Road, Bengaluru 560001.";
      const result = detectNamesAndAddresses(sample);
      expect(result).toHaveLength(2);
      expect(
        applyNameAndAddressMasks(
          sample,
          result,
          new Set(result.map((d) => d.id)),
          [{ start: 0, end: 2 }],
        ),
      ).toBe("[private], I'm [name] at [address].");
    } finally {
      if (origWin) {
        Object.defineProperty(globalThis, "window", origWin);
      } else {
        Reflect.deleteProperty(globalThis, "window");
      }
      if (origStorage) {
        Object.defineProperty(globalThis, "localStorage", origStorage);
      } else {
        Reflect.deleteProperty(globalThis, "localStorage");
      }
    }
  });
});

describe("Privacy audit regressions (false positives & Unicode/lowercase leaks)", () => {
  it("does NOT mask scope words, question words, UI blocks, company names, or budgets as [name]/[address]", () => {
    const safeCases = [
      "Hi, Menu and booking needed for our bakery website.",
      "Hi, Payment gateway needed.",
      "Hi, How much for a 5 page website?",
      "Add a Contact Section and Contact Button",
      "Need a site.\nThanks\nPayment terms: 50% advance",
      "We want the best, Apple-style clean design",
      "Hi, Just need a quick quote",
      "Hi, Calling from our clinic",
      "Hi, Quick question about hosting",
      "This is Sunrise Bakery. We need a website.",
      "This is Urban Threads, an online store.",
      "Client: Real Estate portal with 10 pages.",
      "Website for Indian Street food",
      "Website for Housing Society",
      "Need a website for Sunrise Apartments",
      "Add Content Block 1 and Hero Block A",
      "Need A Block for testimonials",
      "Budget is ~150000",
      "Budget can be 150000",
      "Budget is 100000 or 150000",
      "150000+ monthly hits",
      "Budget is 150 000 rupees",
    ];

    for (const text of safeCases) {
      expect(detectNamesAndAddresses(text)).toEqual([]);
    }
  });

  it("detects Unicode names, lowercase WhatsApp names, Myself cues, and single-letter initials", () => {
    const cases: { input: string; expectedNames: string[] }[] = [
      { input: "Hi, I'm José García", expectedNames: ["José García"] },
      { input: "My name is देव", expectedNames: ["देव"] },
      { input: "hi, i'm priya", expectedNames: ["priya"] },
      { input: "regards, rahul", expectedNames: ["rahul"] },
      { input: "Myself Rahul Sharma", expectedNames: ["Rahul Sharma"] },
      { input: "Hi, I'm R Sharma", expectedNames: ["R Sharma"] },
    ];

    for (const { input, expectedNames } of cases) {
      const names = detectNamesAndAddresses(input).filter(
        (d) => d.kind === "name",
      );
      expect(names.map((n) => n.text)).toEqual(expectedNames);
    }
  });

  it("detects lowercase addresses, Avenue/Floor/Tower/Cross/Main/Layout, and spaced 3-3 PIN codes", () => {
    const cases: { input: string; expectedAddresses: string[] }[] = [
      {
        input: "Visit 42 mg road, indiranagar, bengaluru",
        expectedAddresses: ["42 mg road, indiranagar, bengaluru"],
      },
      {
        input: "Office at 42 Park Avenue, New York",
        expectedAddresses: ["42 Park Avenue, New York"],
      },
      {
        input: "5th Floor, Prestige Tower, Koramangala",
        expectedAddresses: ["5th Floor, Prestige Tower, Koramangala"],
      },
      {
        input: "3rd Cross, 2nd Main, HSR Layout",
        expectedAddresses: ["3rd Cross, 2nd Main, HSR Layout"],
      },
      {
        input: "42 MG Road, Bengaluru 560 001",
        expectedAddresses: ["42 MG Road, Bengaluru 560 001"],
      },
    ];

    for (const { input, expectedAddresses } of cases) {
      const addresses = detectNamesAndAddresses(input).filter(
        (d) => d.kind === "address",
      );
      expect(addresses.map((a) => a.text)).toEqual(expectedAddresses);
    }
  });
});
