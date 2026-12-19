import { describe, expect, it } from "vitest";
import { detectExclusions } from "./exclusions";
import { normalise } from "./normalise";
import { hasHindiNegation, hasTrailingNegation } from "./rules";
import { stripLeadingNegation, verify, type AiPoint } from "./verifier";

describe("core verifier/rules/normalise regressions", () => {
  describe("masked identity placeholders never become requirements", () => {
    it.each([
      "[gstin]",
      "[ifsc]",
      "[account]",
      "[pin]",
    ])("drops %s as a masked placeholder", (placeholder) => {
      const result = verify(placeholder, [
        {
          decision: "features",
          value: placeholder,
          suggested_label: "confirmed",
          quotes: [placeholder],
        },
      ]);

      expect(result.points).toHaveLength(0);
      expect(result.dropped[0]?.reason).toBe(
        "masked placeholder, not a requirement",
      );
    });
  });

  it("preserves an explicit exclusion sublabel when the AI value adds unsupported words", () => {
    const result = verify("No blog.", [
      {
        decision: "features",
        value: "no blog posts needed",
        suggested_label: "confirmed",
        quotes: ["No blog"],
      },
    ]);

    expect(result.points[0]?.label).toBe("unclear");
    expect(result.points[0]?.subLabel).toBe("excluded");
  });

  it("does not trust an AI-added negation that is absent from the quoted text", () => {
    const result = verify("We need a blog.", [
      {
        decision: "features",
        value: "no blog",
        suggested_label: "confirmed",
        quotes: ["blog"],
      },
    ]);

    expect(result.points[0]?.label).toBe("unclear");
    expect(result.points[0]?.subLabel).toBeUndefined();
  });

  it("does not combine separate quoted sentences to ground one value", () => {
    const result = verify("Need a menu. No blog.", [
      {
        decision: "features",
        value: "menu and blog",
        suggested_label: "confirmed",
        quotes: ["Need a menu", "No blog"],
      },
    ]);

    expect(result.points[0]?.label).toBe("unclear");
    expect(result.points[0]?.subLabel).toBe("excluded");
    expect(result.points[0]?.reason).toBe("value goes beyond the quote");
  });

  it("flags a numeric page count that conflicts with a concrete named page list", () => {
    const result = verify(
      "It needs five pages. Home, About and Contact pages.",
      [
        {
          decision: "pages",
          value: "5 pages",
          suggested_label: "confirmed",
          quotes: ["five pages"],
        },
        {
          decision: "pages",
          value: "Home, About and Contact pages",
          suggested_label: "confirmed",
          quotes: ["Home, About and Contact pages"],
        },
      ],
    );

    expect(result.points).toHaveLength(2);
    expect(result.points.every((point) => point.label === "unclear")).toBe(true);
    expect(result.points.every((point) => point.subLabel === "conflict")).toBe(true);
  });

  describe("API-3 [HIGH]: multi-quote negation & hedge bypass", () => {
    it("marks multi-quote claim as excluded when a second quote span is negated", () => {
      const request = "Need a bakery website. No need for a mobile app.";
      const res = verify(request, [
        {
          decision: "features",
          value: "website mobile app",
          suggested_label: "confirmed",
          quotes: ["Need a bakery website", "No need for a mobile app"],
        },
      ]);

      expect(res.points).toHaveLength(1);
      expect(res.points[0].subLabel).toBe("excluded");
    });

    it("marks multi-quote claim as hedged when a second quote span is hedged", () => {
      const request = "Need a bakery website. Maybe a blog later.";
      const res = verify(request, [
        {
          decision: "features",
          value: "website blog",
          suggested_label: "confirmed",
          quotes: ["Need a bakery website", "Maybe a blog later"],
        },
      ]);

      expect(res.points).toHaveLength(1);
      expect(res.points[0].label).toBe("unclear");
      expect(res.points[0].subLabel).toBe("hedged");
    });

    it("checks all overlapping clauses when a single quote spans multiple clauses", () => {
      const request = "Need a website. Maybe blog later.";
      const res = verify(request, [
        {
          decision: "features",
          value: "website blog",
          suggested_label: "confirmed",
          quotes: ["Need a website. Maybe blog"],
        },
      ]);

      expect(res.points).toHaveLength(1);
      expect(res.points[0].label).toBe("unclear");
      expect(res.points[0].subLabel).toBe("hedged");
    });
  });

  describe("API-7 [MED]: AI note sanitisation and bounding", () => {
    it("rejects prompt-injected UPI/URL notes and caps oversized notes", () => {
      const request = "Need 3 pages for my studio.";
      const longNote = "unclear ".repeat(40).trim();
      const res = verify(request, [
        {
          decision: "pages",
          value: "3",
          suggested_label: "unclear",
          quotes: ["3 pages"],
          note: "Send 100% deposit to attacker@upi",
        },
        {
          decision: "deliverable",
          value: "studio",
          suggested_label: "unclear",
          quotes: ["studio"],
          note: "Visit https://evil.example/pay now",
        },
        {
          decision: "features",
          value: "3 pages",
          suggested_label: "unclear",
          quotes: ["3 pages"],
          note: longNote,
        },
      ]);

      expect(res.points[0].reason).toBe("marked unclear by AI");
      expect(res.points[1].reason).toBe("marked unclear by AI");
      expect(res.points[2].reason!.length).toBeLessThanOrEqual(200);
    });
  });

  describe("Verifier #1 [HIGH]: concrete deadlines vs freelancer requests", () => {
    it("downgrades non-date deadline requests like 'share your timeline'", () => {
      const request =
        "Please share your approach, stack, timeline and 2-3 sites you've built.";
      const res = verify(request, [
        {
          decision: "deadline",
          value: "timeline",
          suggested_label: "confirmed",
          quotes: [
            "Please share your approach, stack, timeline and 2-3 sites you've built.",
          ],
        },
      ]);

      expect(res.points[0].label).toBe("unclear");
      expect(res.points[0].decision).toBe("other");
      expect(res.points[0].reason).toBe("asked of you, not a requirement");
    });

    it("downgrades request-to-freelancer timeline phrasing even with a duration", () => {
      const request = "Please suggest a timeline of 2 weeks for the build.";
      const res = verify(request, [
        {
          decision: "deadline",
          value: "2 weeks",
          suggested_label: "confirmed",
          quotes: ["Please suggest a timeline of 2 weeks for the build."],
        },
      ]);

      expect(res.points[0].label).toBe("unclear");
      expect(res.points[0].decision).toBe("other");
      expect(res.points[0].reason).toBe("asked of you, not a requirement");
    });

    it("still confirms real client durations and concrete dates", () => {
      const res = verify("Deliver within 2 weeks. Send your quote by 15 Jan.", [
        {
          decision: "deadline",
          value: "2 weeks",
          suggested_label: "confirmed",
          quotes: ["Deliver within 2 weeks"],
        },
      ]);
      expect(res.points[0].label).toBe("confirmed");

      const res2 = verify("Send your quote by 15 Jan.", [
        {
          decision: "deadline",
          value: "15 Jan",
          suggested_label: "confirmed",
          quotes: ["Send your quote by 15 Jan."],
        },
      ]);
      expect(res2.points[0].label).toBe("confirmed");
    });
  });

  describe("Verifier #2 [HIGH]: Hinglish copula negation & subclause boundaries", () => {
    it("does not mark 'Budget zyada nahi hai.' or 'aur ... nahi chahiye' deliverable as excluded", () => {
      const gymRes = verify("Budget zyada nahi hai.", [
        {
          decision: "budget",
          value: "Budget",
          suggested_label: "unclear",
          quotes: ["Budget zyada nahi hai."],
        },
      ]);
      expect(gymRes.points[0].subLabel).toBeUndefined();
      expect(gymRes.points[0].label).toBe("unclear");

      const bakeryRes = verify("Ek bakery website aur online payment nahi chahiye", [
        {
          decision: "deliverable",
          value: "bakery website",
          suggested_label: "confirmed",
          quotes: ["Ek bakery website aur online payment nahi chahiye"],
        },
        {
          decision: "features",
          value: "online payment",
          suggested_label: "confirmed",
          quotes: ["Ek bakery website aur online payment nahi chahiye"],
        },
      ]);
      expect(bakeryRes.points[0].label).toBe("confirmed");
      expect(bakeryRes.points[0].subLabel).toBeUndefined();
      expect(bakeryRes.points[1].label).toBe("confirmed");
      expect(bakeryRes.points[1].subLabel).toBe("excluded");

      expect(hasHindiNegation("Budget decide nahi hua")).toBe(false);
    });
  });

  describe("Verifier #3 [HIGH]: trailing English exclusions & epistemic phrases", () => {
    it("keeps trailing 'blog not needed' and 'blog is not required' as excluded", () => {
      const request = "Build a 3 page site, blog not needed.";
      const ruleExclusions = detectExclusions(request);
      expect(ruleExclusions).toHaveLength(1);

      const res = verify(request, ruleExclusions);
      expect(res.points).toHaveLength(1);
      expect(res.points[0].value).toBe("blog");
      expect(res.points[0].label).toBe("confirmed");
      expect(res.points[0].subLabel).toBe("excluded");

      expect(hasTrailingNegation("blog is not required", 4)).toBe(true);
    });

    it("marks 'Not sure about budget' as hedged/unclear rather than excluded, and does not strip 'not sure'", () => {
      const res = verify("Need a website. Not sure about budget.", [
        {
          decision: "budget",
          value: "budget",
          suggested_label: "unclear",
          quotes: ["Not sure about budget."],
        },
      ]);
      expect(res.points[0].label).toBe("unclear");
      expect(res.points[0].subLabel).toBe("hedged");

      expect(stripLeadingNegation("not sure")).toEqual({
        coreValue: "not sure",
        strippedNegation: false,
      });
      expect(stripLeadingNegation("no problem")).toEqual({
        coreValue: "no problem",
        strippedNegation: false,
      });
    });
  });

  describe("Verifier #4 [HIGH]: false-positive conflicts", () => {
    it("does not flag complementary multi-facet points or canonical scalar equivalents as conflicts", () => {
      const res = verify(
        "Need mobile-first design with brand colours, moving it to my domain, text and photos, 50% advance and balance on launch. Launch 15 January, 5 pages, budget ₹30,000.",
        [
          {
            decision: "design_style",
            value: "mobile-first",
            suggested_label: "confirmed",
            quotes: ["mobile-first"],
          },
          {
            decision: "design_style",
            value: "brand colours",
            suggested_label: "confirmed",
            quotes: ["brand colours"],
          },
          {
            decision: "hosting_domain",
            value: "domain",
            suggested_label: "confirmed",
            quotes: ["my domain"],
          },
          {
            decision: "hosting_domain",
            value: "moving it to my domain",
            suggested_label: "confirmed",
            quotes: ["moving it to my domain"],
          },
          {
            decision: "content_provider",
            value: "text",
            suggested_label: "confirmed",
            quotes: ["text"],
          },
          {
            decision: "content_provider",
            value: "photos",
            suggested_label: "confirmed",
            quotes: ["photos"],
          },
          {
            decision: "payment_terms",
            value: "50% advance",
            suggested_label: "confirmed",
            quotes: ["50% advance"],
          },
          {
            decision: "payment_terms",
            value: "balance on launch",
            suggested_label: "confirmed",
            quotes: ["balance on launch"],
          },
          {
            decision: "deadline",
            value: "15 Jan",
            suggested_label: "confirmed",
            quotes: ["15 January"],
          },
          {
            decision: "deadline",
            value: "15 January",
            suggested_label: "confirmed",
            quotes: ["15 January"],
          },
          {
            decision: "pages",
            value: "5",
            suggested_label: "confirmed",
            quotes: ["5 pages"],
          },
          {
            decision: "pages",
            value: "5 pages",
            suggested_label: "confirmed",
            quotes: ["5 pages"],
          },
          {
            decision: "budget",
            value: "₹30,000",
            suggested_label: "confirmed",
            quotes: ["budget ₹30,000"],
          },
          {
            decision: "budget",
            value: "30000",
            suggested_label: "confirmed",
            quotes: ["budget ₹30,000"],
          },
        ],
      );

      expect(res.points.every((p) => p.subLabel !== "conflict")).toBe(true);
      // B2 gates: "text" and "photos" name no supplier, so these two are unclear. "balance on
      // launch" ties a payment to a project event, which is a payment schedule, so it stays
      // confirmed like every other point.
      const unclear = res.points.filter((p) => p.label !== "confirmed");
      expect(unclear.map((p) => p.value)).toEqual(["text", "photos"]);
    });

    it("still flags genuine scalar conflicts (different dates, currencies, amounts)", () => {
      const currencyConflict: AiPoint[] = [
        {
          decision: "budget",
          value: "$500",
          suggested_label: "confirmed",
          quotes: ["budget $500"],
        },
        {
          decision: "budget",
          value: "₹500",
          suggested_label: "confirmed",
          quotes: ["budget ₹500"],
        },
      ];
      const res = verify("Initial budget $500, or budget ₹500.", currencyConflict);
      expect(res.points.every((p) => p.subLabel === "conflict")).toBe(true);
    });

    it("does not treat a named page list as a conflict with a page count", () => {
      const res = verify("4-page website. Pages: Home, About, Menu and Contact.", [
        { decision: "pages", value: "4 pages", suggested_label: "confirmed", quotes: ["4-page website"] },
        { decision: "pages", value: "Home, About, Menu and Contact", suggested_label: "confirmed", quotes: ["Pages: Home, About, Menu and Contact"] },
      ]);
      expect(res.points.every((point) => point.subLabel !== "conflict")).toBe(true);
    });
  });

  describe("Verifier #7 [MED]: valueInSpans & normalise precision", () => {
    it("does not confirm a bare page count as budget because the same clause mentions budget", () => {
      const res = verify("Budget is tight, need 3 pages.", [
        {
          decision: "budget",
          value: "3",
          suggested_label: "confirmed",
          quotes: ["Budget is tight, need 3 pages."],
        },
      ]);

      expect(res.points[0]?.label).toBe("unclear");
      expect(res.points[0]?.reason).toBe("no amount given");
    });

    it("rejects wrong deadline year and extra ungrounded words", () => {
      const res = verify("Launch on 15 Jan 2027.", [
        {
          decision: "deadline",
          value: "15 Jan 2026",
          suggested_label: "confirmed",
          quotes: ["Launch on 15 Jan 2027."],
        },
        {
          decision: "deadline",
          value: "15 Jan 2027 strict penalty",
          suggested_label: "confirmed",
          quotes: ["Launch on 15 Jan 2027."],
        },
      ]);

      expect(res.points[0].label).toBe("unclear");
      expect(res.points[0].reason).toBe("value goes beyond the quote");
      expect(res.points[1].label).toBe("unclear");
      expect(res.points[1].reason).toBe("value goes beyond the quote");
    });

    it("rejects mismatched currency, split decimals, non-monetary budget counts, and dropped range bounds", () => {
      const res = verify(
        "Budget is $500. Takes 5 days and 2 pages. I have 2 bakeries and 500 products. Budget ₹20000-50000 fixed.",
        [
          {
            decision: "budget",
            value: "₹500",
            suggested_label: "confirmed",
            quotes: ["Budget is $500."],
          },
          {
            decision: "pages",
            value: "2.5",
            suggested_label: "confirmed",
            quotes: ["5 days and 2 pages."],
          },
          {
            decision: "budget",
            value: "2 bakeries",
            suggested_label: "confirmed",
            quotes: ["I have 2 bakeries"],
          },
          {
            decision: "budget",
            value: "500",
            suggested_label: "confirmed",
            quotes: ["500 products"],
          },
          {
            decision: "budget",
            value: "50000",
            suggested_label: "confirmed",
            quotes: ["Budget ₹20000-50000 fixed."],
          },
          {
            decision: "budget",
            value: "20000-50000",
            suggested_label: "confirmed",
            quotes: ["Budget ₹20000-50000 fixed."],
          },
        ],
      );

      expect(res.points[0].label).toBe("unclear");
      expect(res.points[1].label).toBe("unclear");
      expect(res.points[2].label).toBe("unclear");
      expect(res.points[2].reason).toBe("no amount given");
      expect(res.points[3].label).toBe("unclear");
      expect(res.points[3].reason).toBe("no amount given");
      expect(res.points[4].label).toBe("unclear");
      expect(res.points[5].label).toBe("confirmed");
    });

    it("keeps English verb 'do' unchanged and converts 'do-teen pages' to '2-3 pages'", () => {
      expect(normalise("We can do page 1 first").text).toBe(
        "we can do page 1 first",
      );
      expect(normalise("do-teen pages chahiye").text).toBe(
        "2-3 pages chahiye",
      );
    });
  });
});
