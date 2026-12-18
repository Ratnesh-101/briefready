import { describe, expect, it } from "vitest";
import { verify, type AiPoint } from "./verifier";

function verifyOne(request: string, point: AiPoint) {
  const result = verify(request, [point]);
  expect(result.points).toHaveLength(1);
  return result.points[0];
}

describe("category gates (B2)", () => {
  describe("features: a list of only technologies or tools is platform", () => {
    it("moves 'React and Node.js' from features to platform, still confirmed", () => {
      const point = verifyOne("Build it in React and Node.js please.", {
        decision: "features",
        value: "React and Node.js",
        suggested_label: "confirmed",
        quotes: ["React and Node.js"],
      });
      expect(point.decision).toBe("platform");
      expect(point.label).toBe("confirmed");
    });

    it("keeps a real feature that names a technology ('WordPress blog') in features", () => {
      const point = verifyOne("We need a WordPress blog.", {
        decision: "features",
        value: "WordPress blog",
        suggested_label: "confirmed",
        quotes: ["WordPress blog"],
      });
      expect(point.decision).toBe("features");
    });
  });

  describe("content_provider: the quote must name who supplies the content", () => {
    it("confirms when the quote names the supplier", () => {
      const point = verifyOne("We will provide the copy and photos.", {
        decision: "content_provider",
        value: "copy and photos",
        suggested_label: "confirmed",
        quotes: ["We will provide the copy and photos"],
      });
      expect(point.label).toBe("confirmed");
    });

    it.each([
      ["The copy comes from us.", "copy"],
      ["The photos will come from us.", "photos"],
      ["The client supplies everything.", "everything"],
    ])("recognizes supplier wording in %s", (request, value) => {
      const point = verifyOne(request, {
        decision: "content_provider",
        value,
        suggested_label: "confirmed",
        quotes: [value],
      });
      expect(point.label).toBe("confirmed");
    });

    it("downgrades '300+ words' because no supplier is named", () => {
      const point = verifyOne("Each page needs 300+ words.", {
        decision: "content_provider",
        value: "300+ words",
        suggested_label: "confirmed",
        quotes: ["300+ words"],
      });
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("who provides the content is not stated");
    });

    it("does not treat possession of a domain or brand colours as supplying copy", () => {
      const point = verifyOne(
        "I have the domain, brand colours and my product/service idea.",
        {
          decision: "content_provider",
          value: "brand colours",
          suggested_label: "confirmed",
          quotes: ["I have the domain, brand colours and my product/service idea."],
        },
      );
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("who provides the content is not stated");
    });

    it("downgrades 'clear, trustworthy information' (judge example)", () => {
      const point = verifyOne("Clear, trustworthy information is key.", {
        decision: "content_provider",
        value: "clear, trustworthy information",
        suggested_label: "confirmed",
        quotes: ["clear, trustworthy information"],
      });
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("who provides the content is not stated");
    });

    it("downgrades 'motorcycle touring holidays' and 'Tap. Bill. Done.' (judge examples)", () => {
      const holidays = verifyOne("We sell motorcycle touring holidays.", {
        decision: "content_provider",
        value: "motorcycle touring holidays",
        suggested_label: "confirmed",
        quotes: ["motorcycle touring holidays"],
      });
      const tap = verifyOne("Tap. Bill. Done. is the whole flow.", {
        decision: "content_provider",
        value: "Tap. Bill. Done.",
        suggested_label: "confirmed",
        quotes: ["Tap. Bill. Done."],
      });
      expect(holidays.label).toBe("unclear");
      expect(tap.label).toBe("unclear");
    });

    it("confirms 'our own content' as the client supplying it", () => {
      const point = verifyOne("We need a CMS so we can add our own content.", {
        decision: "content_provider",
        value: "our own content",
        suggested_label: "confirmed",
        quotes: ["add our own content"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("judges a quote that ends its sentence without reading the next sentence", () => {
      const point = verifyOne(
        "I'll provide the branding and copy. Please share your timeline.",
        {
          decision: "content_provider",
          value: "branding and copy",
          suggested_label: "confirmed",
          quotes: ["I'll provide the branding and copy."],
        },
      );
      expect(point.label).toBe("confirmed");
      expect(point.decision).toBe("content_provider");
    });

    it("uses the full sentence when the AI quote omits the supplier words", () => {
      const point = verifyOne("I'll provide the branding and copy.", {
        decision: "content_provider",
        value: "branding and copy",
        suggested_label: "confirmed",
        quotes: ["branding and copy"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("accepts a Hinglish supplier cue ('main logo dunga')", () => {
      const point = verifyOne("Main logo dunga, aap site banao.", {
        decision: "content_provider",
        value: "logo",
        suggested_label: "confirmed",
        quotes: ["Main logo dunga"],
      });
      expect(point.label).toBe("confirmed");
    });
  });

  describe("revisions: the quote must give a number of rounds", () => {
    it("confirms 'two rounds of revisions' (number word)", () => {
      const point = verifyOne("Two rounds of revisions are included.", {
        decision: "revisions",
        value: "two rounds",
        suggested_label: "confirmed",
        quotes: ["Two rounds of revisions"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("downgrades bare 'revisions' (judge example)", () => {
      const point = verifyOne("We expect revisions.", {
        decision: "revisions",
        value: "revisions",
        suggested_label: "confirmed",
        quotes: ["revisions"],
      });
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("no number of revision rounds given");
    });
  });

  describe("payment_terms: the quote must describe how and when the client pays", () => {
    it("confirms a percentage advance", () => {
      const point = verifyOne("We pay 50% advance and the rest on delivery.", {
        decision: "payment_terms",
        value: "50% advance",
        suggested_label: "confirmed",
        quotes: ["50% advance"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("confirms a payment tied to a project event ('balance on launch')", () => {
      const point = verifyOne("Half now, balance on launch.", {
        decision: "payment_terms",
        value: "balance on launch",
        suggested_label: "confirmed",
        quotes: ["balance on launch"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("downgrades 'Razorpay-only checkout' (gateway, not terms; judge example)", () => {
      const point = verifyOne("Razorpay-only checkout please.", {
        decision: "payment_terms",
        value: "Razorpay-only checkout",
        suggested_label: "confirmed",
        quotes: ["Razorpay-only checkout"],
      });
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("no payment schedule given");
    });
  });

  describe("hosting_domain: the quote must mention a domain, hosting or server", () => {
    it("confirms a domain mention", () => {
      const point = verifyOne("You register the domain for us.", {
        decision: "hosting_domain",
        value: "register the domain",
        suggested_label: "confirmed",
        quotes: ["register the domain"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("downgrades a hosting value whose quote has no hosting wording", () => {
      const point = verifyOne("We want it fast and secure.", {
        decision: "hosting_domain",
        value: "fast",
        suggested_label: "confirmed",
        quotes: ["fast"],
      });
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("no domain or hosting detail given");
    });
  });

  describe("pages: a page count, or two or more named pages", () => {
    it("confirms two named pages", () => {
      const point = verifyOne("Include an About page and a Contact page.", {
        decision: "pages",
        value: "About page, Contact page",
        suggested_label: "confirmed",
        quotes: ["About page and a Contact page"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("downgrades a single named page 'About page' (judge example)", () => {
      const point = verifyOne("Include an About page.", {
        decision: "pages",
        value: "About page",
        suggested_label: "confirmed",
        quotes: ["About page"],
      });
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("no page count or page list given");
    });

    it("confirms a labelled page list ('Pages: Home, About, Services')", () => {
      const point = verifyOne("Pages: Home, About, Services, Gallery.", {
        decision: "pages",
        value: "Home, About, Services, Gallery",
        suggested_label: "confirmed",
        quotes: ["Pages: Home, About, Services, Gallery"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("uses the full sentence when the AI quote contains only part of a labelled list", () => {
      const point = verifyOne("Pages: Home, About, Menu and Contact.", {
        decision: "pages",
        value: "Home, About",
        suggested_label: "confirmed",
        quotes: ["Home, About"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("confirms an explicit single-page site", () => {
      const point = verifyOne("Just a single-page site for the event.", {
        decision: "pages",
        value: "single-page site",
        suggested_label: "confirmed",
        quotes: ["single-page site"],
      });
      expect(point.label).toBe("confirmed");
    });

    it("downgrades 'web analytics panel' (judge example)", () => {
      const point = verifyOne("Add a web analytics panel.", {
        decision: "pages",
        value: "web analytics panel",
        suggested_label: "confirmed",
        quotes: ["web analytics panel"],
      });
      expect(point.label).toBe("unclear");
    });
  });

  describe("requests to the freelancer become unclear, decision 'other'", () => {
    const ASKED_OF_YOU = "asked of you, not a requirement";

    it("downgrades 'stack' from 'share your approach, stack, timeline...'", () => {
      const point = verifyOne(
        "Please share your approach, stack, timeline and 2-3 sites you've built.",
        {
          decision: "features",
          value: "stack",
          suggested_label: "confirmed",
          quotes: [
            "Please share your approach, stack, timeline and 2-3 sites you've built.",
          ],
        },
      );
      expect(point.label).toBe("unclear");
      expect(point.decision).toBe("other");
      expect(point.reason).toBe(ASKED_OF_YOU);
    });

    it("downgrades 'portfolio' from 'send your portfolio'", () => {
      const point = verifyOne("Please send your portfolio.", {
        decision: "deliverable",
        value: "portfolio",
        suggested_label: "confirmed",
        quotes: ["Please send your portfolio."],
      });
      expect(point.label).toBe("unclear");
      expect(point.decision).toBe("other");
      expect(point.reason).toBe(ASKED_OF_YOU);
    });

    it("downgrades 'Stack is your choice' (judge example)", () => {
      const point = verifyOne("Stack is your choice.", {
        decision: "features",
        value: "stack",
        suggested_label: "confirmed",
        quotes: ["Stack is your choice"],
      });
      expect(point.label).toBe("unclear");
      expect(point.decision).toBe("other");
    });

    it("downgrades 'native English speaker' (judge example)", () => {
      const point = verifyOne("Copy must come from a native English speaker.", {
        decision: "other",
        value: "native English speaker",
        suggested_label: "confirmed",
        quotes: ["a native English speaker"],
      });
      expect(point.label).toBe("unclear");
      expect(point.decision).toBe("other");
      expect(point.reason).toBe(ASKED_OF_YOU);
    });

    it("does NOT catch an audience of native speakers ('for native Spanish speakers')", () => {
      const point = verifyOne("The site is for native Spanish speakers in Madrid.", {
        decision: "other",
        value: "native Spanish speakers",
        suggested_label: "confirmed",
        quotes: ["for native Spanish speakers"],
      });
      expect(point.label).toBe("confirmed");
      expect(point.reason).toBeUndefined();
    });

    it("downgrades a Hinglish request ('aap suggest karo')", () => {
      const point = verifyOne("Stack aap suggest karo.", {
        decision: "features",
        value: "stack",
        suggested_label: "confirmed",
        quotes: ["Stack aap suggest karo"],
      });
      expect(point.label).toBe("unclear");
      expect(point.decision).toBe("other");
    });

    it("does NOT catch ordinary client requirements ('send order confirmation emails')", () => {
      const point = verifyOne("We need to send order confirmation emails.", {
        decision: "features",
        value: "order confirmation emails",
        suggested_label: "confirmed",
        quotes: ["send order confirmation emails"],
      });
      expect(point.label).toBe("confirmed");
      expect(point.decision).toBe("features");
    });

    it("does NOT catch ordinary client requirements ('share button on each post')", () => {
      const point = verifyOne("Add a share button on each post.", {
        decision: "features",
        value: "share button",
        suggested_label: "confirmed",
        quotes: ["share button on each post"],
      });
      expect(point.label).toBe("confirmed");
      expect(point.decision).toBe("features");
    });

    it("keeps a budget confirmed when a later comma clause asks for a timeline", () => {
      const point = verifyOne("Budget is ₹30k, please share your timeline.", {
        decision: "budget",
        value: "₹30k",
        suggested_label: "confirmed",
        quotes: ["Budget is ₹30k"],
      });
      expect(point.decision).toBe("budget");
      expect(point.label).toBe("confirmed");
    });

    it.each([
      ["a developer who is a native English speaker", "developer"],
      ["a seasoned full-stack developer", "seasoned full-stack developer"],
      ["a UI/UX designer for the new site", "UI/UX designer"],
      ["Remote", "Remote"],
    ])("treats freelancer requirement %s as other", (request, value) => {
      const point = verifyOne(request, {
        decision: "features",
        value,
        suggested_label: "confirmed",
        quotes: [value],
      });
      expect(point.decision).toBe("other");
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe(ASKED_OF_YOU);
    });
  });

  describe("vague words cannot remain in Confirmed values (A7)", () => {
    it("keeps the grounded deliverable text but caps 'basic' and 'easy' at Unclear", () => {
      const seo = verifyOne("We want basic SEO.", {
        decision: "features",
        value: "basic SEO",
        suggested_label: "confirmed",
        quotes: ["basic SEO"],
      });
      const updates = verifyOne("Easy content updates matter to us.", {
        decision: "features",
        value: "easy content updates",
        suggested_label: "confirmed",
        quotes: ["Easy content updates"],
      });
      const mixedConcreteAndVague = verifyOne(
        "We need a solid backend with role-based access.",
        {
          decision: "features",
          value: "solid backend with role-based access",
          suggested_label: "confirmed",
          quotes: ["solid backend with role-based access"],
        },
      );
      expect([seo.value, seo.label, seo.reason]).toEqual(["SEO", "unclear", "vague wording"]);
      expect([updates.value, updates.label, updates.reason]).toEqual([
        "content updates",
        "unclear",
        "vague wording",
      ]);
      expect(mixedConcreteAndVague.label).toBe("unclear");
      expect(mixedConcreteAndVague.reason).toBe("vague wording");
    });

    it("caps newly listed words: appealing, solid, trustworthy", () => {
      const appealing = verifyOne("It should be visually appealing.", {
        decision: "features",
        value: "visually appealing",
        suggested_label: "confirmed",
        quotes: ["visually appealing"],
      });
      const solid = verifyOne("We need a solid backend.", {
        decision: "features",
        value: "solid backend",
        suggested_label: "confirmed",
        quotes: ["solid backend"],
      });
      const trustworthy = verifyOne("A trustworthy booking site.", {
        decision: "deliverable",
        value: "trustworthy booking site",
        suggested_label: "confirmed",
        quotes: ["trustworthy booking site"],
      });
      expect([appealing.value, appealing.label]).toEqual(["visually appealing", "unclear"]);
      expect([solid.value, solid.label]).toEqual(["backend", "unclear"]);
      expect([trustworthy.value, trustworthy.label]).toEqual(["booking site", "unclear"]);
    });

    it("flags distinctive and memorable as vague", () => {
      for (const value of ["distinctive", "memorable"]) {
        const point = verifyOne(`Make it ${value}.`, {
          decision: "features",
          value,
          suggested_label: "confirmed",
          quotes: [value],
        });
        expect(point.label).toBe("unclear");
      }
    });

    it("keeps an all-vague Hinglish value open instead of confirming its leftover connector", () => {
      const point = verifyOne("The design should be sundar aur mast.", {
        decision: "features",
        value: "sundar aur mast",
        suggested_label: "confirmed",
        quotes: ["sundar aur mast"],
      });
      expect(point.value).toBe("sundar aur mast");
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("vague wording");
    });

    it.each([
      "builds trust",
      "converts visitors",
      "communicates our brand",
    ])("files goal-only value %s as other", (value) => {
      const point = verifyOne(`The site ${value}.`, {
        decision: "features",
        value,
        suggested_label: "confirmed",
        quotes: [value],
      });
      expect(point.decision).toBe("other");
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("Goal, not a deliverable");
    });

    it.each(["responsive", "accessible", "clear"]) (
      "files quality-only feature %s as other",
      (value) => {
        const point = verifyOne(`The site must be ${value}.`, {
          decision: "features",
          value,
          suggested_label: "confirmed",
          quotes: [value],
        });
        expect(point.decision).toBe("other");
        expect(point.label).toBe("unclear");
      },
    );

    it("treats responsive and accessible builds as quality-only", () => {
      for (const value of ["responsive build", "accessible build"]) {
        const point = verifyOne("We need a " + value + ".", {
          decision: "features",
          value,
          suggested_label: "confirmed",
          quotes: [value],
        });
        expect(point.decision).toBe("other");
        expect(point.label).toBe("unclear");
      }
    });

    it.each(["testing", "launch", "handover"])(
      "files project phase %s under other instead of features",
      (value) => {
        const point = verifyOne("The project includes " + value + ".", {
          decision: "features",
          value,
          suggested_label: "confirmed",
          quotes: [value],
        });
        expect(point.decision).toBe("other");
        expect(point.label).toBe("unclear");
        expect(point.reason).toBe("delivery step, not a product feature");
      },
    );

    it("does not treat wireframes/mock-ups as a website feature", () => {
      const point = verifyOne("The work includes wireframes/mock-ups.", {
        decision: "features",
        value: "wireframes/mock-ups",
        suggested_label: "confirmed",
        quotes: ["wireframes/mock-ups"],
      });
      expect(point.decision).toBe("other");
      expect(point.label).toBe("unclear");
    });

    it("treats a business-promotion goal as other, not a feature", () => {
      const point = verifyOne(
        "Design a website to promote my new business offering motorcycle touring holidays.",
        {
          decision: "features",
          value: "motorcycle touring holidays",
          suggested_label: "confirmed",
          quotes: ["to promote my new business offering motorcycle touring holidays"],
        },
      );
      expect(point.decision).toBe("other");
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("Goal, not a deliverable");
    });

    it("recognizes the goal verb when the AI includes it in the value", () => {
      const point = verifyOne(
        "The website will promote my new business offering motorcycle touring holidays.",
        {
          decision: "features",
          value: "promote motorcycle touring holidays",
          suggested_label: "confirmed",
          quotes: ["promote my new business offering motorcycle touring holidays"],
        },
      );
      expect(point.decision).toBe("other");
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("Goal, not a deliverable");
    });

    it("splits a comma-listed features value and caps the vague item with concrete residue", () => {
      const request = "We need discovery, a secure back end, an easy CMS, testing.";
      const result = verify(request, [
        {
          decision: "features",
          value: "discovery, a secure back end, an easy CMS, testing",
          suggested_label: "confirmed",
          quotes: ["discovery, a secure back end, an easy CMS, testing"],
        },
      ]);
      expect(result.points.map((p) => [p.value, p.label])).toEqual([
        ["discovery", "confirmed"],
        ["a secure back end", "confirmed"],
        ["CMS", "unclear"],
        ["testing", "unclear"],
      ]);
    });

    it("does NOT match 'clean' inside 'cleaning service' (whole words only)", () => {
      const point = verifyOne("We are a cleaning service website.", {
        decision: "deliverable",
        value: "cleaning service website",
        suggested_label: "confirmed",
        quotes: ["cleaning service website"],
      });
      expect(point.label).toBe("confirmed");
    });
  });

  it("files a goal under other once even when AI also repeats it under other", () => {
    const result = verify("A site that builds trust.", [
      { decision: "features", value: "builds trust", suggested_label: "confirmed", quotes: ["builds trust"] },
      { decision: "other", value: "builds trust", suggested_label: "confirmed", quotes: ["builds trust"] },
    ]);
    expect(result.points.map((p) => p.decision)).toEqual(["other"]);
    expect(result.points[0]?.reason).toBe("Goal, not a deliverable");
    expect(result.points[0].id).toBe("p1");
    expect(result.dropped.map((d) => d.reason)).toEqual([
      "already listed under another decision",
    ]);
  });

  describe("conditional wording is judged per clause", () => {
    it("downgrades a point whose own clause starts with 'if' as hedged", () => {
      const point = verifyOne("If you want a blog, we need a contact form.", {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["If you want a blog"],
      });
      expect(point.label).toBe("unclear");
      expect(point.subLabel).toBe("hedged");
    });

    it("downgrades Hinglish 'agar' in the point's clause", () => {
      const point = verifyOne("Agar budget ho toh blog add karo.", {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["blog add karo"],
      });
      expect(point.label).toBe("unclear");
      expect(point.subLabel).toBe("hedged");
    });

    it("downgrades a point whose own clause starts with 'unless' as hedged", () => {
      const point = verifyOne("Unless the budget is tight, add a blog.", {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["Unless the budget is tight, add a blog"],
      });
      expect(point.label).toBe("unclear");
      expect(point.subLabel).toBe("hedged");
    });

    it("does not hedge a contact form because its purpose clause contains 'if'", () => {
      const point = verifyOne(
        "We need a contact form so that if customers have questions, they can reach us.",
        {
          decision: "features",
          value: "contact form",
          suggested_label: "confirmed",
          quotes: ["contact form"],
        },
      );
      expect(point.label).toBe("confirmed");
      expect(point.subLabel).toBeUndefined();
    });

    it("does NOT downgrade a point because an unrelated 'if' appears elsewhere", () => {
      const point = verifyOne(
        "We need a contact form. If you can, add a map.",
        {
          decision: "features",
          value: "contact form",
          suggested_label: "confirmed",
          quotes: ["We need a contact form"],
        },
      );
      expect(point.label).toBe("confirmed");
      expect(point.subLabel).toBeUndefined();
    });
  });
});
