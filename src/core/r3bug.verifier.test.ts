import { describe, expect, it } from "vitest";
import { parseBudgetMaxRupees, runPipeline } from "../pipeline";
import { buildChecklist } from "./checklist";
import { projectKindOf } from "./projectKind";
import { buildQuestions } from "./questions";
import { verify, type AiPoint } from "./verifier";

describe("R3 verifier, questions, and project-kind bug reproductions", () => {
  it("R3-BUG-verifier-1: vague modifiers on concrete features are marked unclear instead of stripped and confirmed", () => {
    const request =
      "We need a website with basic SEO, an easy CMS, and something like Zomato.";
    const aiPoints: AiPoint[] = [
      {
        decision: "features",
        value: "basic SEO",
        suggested_label: "confirmed",
        quotes: ["basic SEO"],
      },
      {
        decision: "features",
        value: "easy CMS",
        suggested_label: "confirmed",
        quotes: ["easy CMS"],
      },
      {
        decision: "features",
        value: "something like Zomato",
        suggested_label: "confirmed",
        quotes: ["something like Zomato"],
      },
    ];

    const result = verify(request, aiPoints);
    expect(result.points).toHaveLength(3);
    expect(result.points.map((point) => point.label)).toEqual([
      "unclear",
      "unclear",
      "unclear",
    ]);
    expect(result.points[0]?.reason).toBe("vague wording");
    expect(result.points[1]?.reason).toBe("vague wording");
  });

  it("R3-BUG-verifier-2: negation does not bleed across and, just, par, or bina-ke boundaries", () => {
    const englishAnd = verify(
      "I don't have a website yet and need a 5-page website with online ordering",
      [
        {
          decision: "pages",
          value: "5-page",
          suggested_label: "confirmed",
          quotes: ["5-page website"],
        },
        {
          decision: "features",
          value: "online ordering",
          suggested_label: "confirmed",
          quotes: ["online ordering"],
        },
      ],
    );
    expect(englishAnd.points.map((p) => [p.value, p.label, p.subLabel])).toEqual([
      ["5-page", "confirmed", undefined],
      ["online ordering", "confirmed", undefined],
    ]);

    const skipAndAdd = verify("Skip the blog and add a gallery", [
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["blog"],
      },
      {
        decision: "features",
        value: "gallery",
        suggested_label: "confirmed",
        quotes: ["gallery"],
      },
    ]);
    expect(skipAndAdd.points[0]?.subLabel).toBe("excluded");
    expect(skipAndAdd.points[1]?.label).toBe("confirmed");
    expect(skipAndAdd.points[1]?.subLabel).toBeUndefined();

    const noNeedJust = verify(
      "No need for a mobile app just build a 5-page website",
      [
        {
          decision: "pages",
          value: "5-page",
          suggested_label: "confirmed",
          quotes: ["5-page website"],
        },
      ],
    );
    expect(noNeedJust.points[0]?.label).toBe("confirmed");
    expect(noNeedJust.points[0]?.subLabel).toBeUndefined();

    const binaKe = verify("Bina login ke menu dikhna chahiye", [
      {
        decision: "features",
        value: "menu",
        suggested_label: "confirmed",
        quotes: ["menu"],
      },
    ]);
    expect(binaKe.points[0]?.label).toBe("confirmed");
    expect(binaKe.points[0]?.subLabel).toBeUndefined();

    const hinglishPar = verify("Website chahiye par mobile app nahi chahiye", [
      {
        decision: "deliverable",
        value: "Website",
        suggested_label: "confirmed",
        quotes: ["Website"],
      },
    ]);
    expect(hinglishPar.points[0]?.label).toBe("confirmed");
    expect(hinglishPar.points[0]?.subLabel).toBeUndefined();
  });

  it("R3-BUG-verifier-3: repeated short quotes do not inherit excluded or hedged from a later unrelated mention", () => {
    const excludedLater = verify(
      "We want a blog for our recipes, no need for comments on the blog.",
      [
        {
          decision: "features",
          value: "blog",
          suggested_label: "confirmed",
          quotes: ["blog"],
        },
      ],
    );
    expect(excludedLater.points[0]?.label).toBe("confirmed");
    expect(excludedLater.points[0]?.subLabel).toBeUndefined();

    const hedgedLater = verify(
      "We definitely need a gallery. Maybe we can add captions to the gallery later.",
      [
        {
          decision: "features",
          value: "gallery",
          suggested_label: "confirmed",
          quotes: ["gallery"],
        },
      ],
    );
    expect(hedgedLater.points[0]?.label).toBe("confirmed");
    expect(hedgedLater.points[0]?.subLabel).toBeUndefined();
  });

  it("R3-BUG-verifier-4: non-exclusion phrases like no fixed deadline and no issues are not marked excluded", () => {
    const noFixed = verify("No fixed deadline", [
      {
        decision: "deadline",
        value: "deadline",
        suggested_label: "unclear",
        quotes: ["No fixed deadline"],
      },
    ]);
    expect(noFixed.points[0]?.label).toBe("unclear");
    expect(noFixed.points[0]?.subLabel).not.toBe("excluded");

    const dontHaveBudget = verify("We don't have a budget yet", [
      {
        decision: "budget",
        value: "budget",
        suggested_label: "unclear",
        quotes: ["don't have a budget yet"],
      },
    ]);
    expect(dontHaveBudget.points[0]?.label).toBe("unclear");
    expect(dontHaveBudget.points[0]?.subLabel).not.toBe("excluded");

    const noIssuesDeadline = verify("No issues with 15 Jan deadline", [
      {
        decision: "deadline",
        value: "15 Jan",
        suggested_label: "confirmed",
        quotes: ["15 Jan deadline"],
      },
    ]);
    expect(noIssuesDeadline.points[0]?.label).toBe("confirmed");
    expect(noIssuesDeadline.points[0]?.subLabel).toBeUndefined();

    const noIssuePayment = verify(
      "No issue with 50% advance, 50% on delivery",
      [
        {
          decision: "payment_terms",
          value: "50% advance, 50% on delivery",
          suggested_label: "confirmed",
          quotes: ["50% advance, 50% on delivery"],
        },
      ],
    );
    expect(noIssuePayment.points[0]?.label).toBe("confirmed");
    expect(noIssuePayment.points[0]?.subLabel).toBeUndefined();
  });

  it("R3-BUG-verifier-5: isAskedOfFreelancer keeps requirements after commas and client business types", () => {
    const afterComma = verify(
      "Please share your timeline, we need 5 pages and online payment.",
      [
        {
          decision: "pages",
          value: "5 pages",
          suggested_label: "confirmed",
          quotes: ["5 pages"],
        },
        {
          decision: "features",
          value: "online payment",
          suggested_label: "confirmed",
          quotes: ["online payment"],
        },
      ],
    );
    expect(afterComma.points[0]?.decision).toBe("pages");
    expect(afterComma.points[0]?.label).toBe("confirmed");
    expect(afterComma.points[1]?.decision).toBe("features");
    expect(afterComma.points[1]?.label).toBe("confirmed");

    const clientAgency = verify(
      "Need a portfolio website for my photography agency",
      [
        {
          decision: "deliverable",
          value: "photography agency website",
          suggested_label: "confirmed",
          quotes: ["portfolio website for my photography agency"],
        },
      ],
    );
    expect(clientAgency.points[0]?.decision).toBe("deliverable");
    expect(clientAgency.points[0]?.label).toBe("confirmed");
  });

  it("R3-BUG-verifier-6: business goal wording does not downgrade concrete features in the same sentence", () => {
    const request =
      "We want a website to promote our business with online ordering, WhatsApp chat, and a photo gallery.";
    const result = verify(request, [
      {
        decision: "features",
        value: "online ordering",
        suggested_label: "confirmed",
        quotes: ["online ordering"],
      },
      {
        decision: "features",
        value: "WhatsApp chat",
        suggested_label: "confirmed",
        quotes: ["WhatsApp chat"],
      },
      {
        decision: "features",
        value: "photo gallery",
        suggested_label: "confirmed",
        quotes: ["photo gallery"],
      },
    ]);

    expect(result.points).toHaveLength(3);
    for (const point of result.points) {
      expect(point.decision).toBe("features");
      expect(point.label).toBe("confirmed");
    }
  });

  it("R3-BUG-verifier-7: attached Indian budget units confirm and parseBudgetMaxRupees scales lakh/hazaar/crore", () => {
    const twentyK = verify("Can we do this for 20k?", [
      {
        decision: "budget",
        value: "20k",
        suggested_label: "confirmed",
        quotes: ["20k"],
      },
    ]);
    expect(twentyK.points[0]?.label).toBe("confirmed");

    const twoLac = verify("2lac max", [
      {
        decision: "budget",
        value: "2lac",
        suggested_label: "confirmed",
        quotes: ["2lac"],
      },
    ]);
    expect(twoLac.points[0]?.label).toBe("confirmed");

    const twoCrores = verify("We have 2 crores for this", [
      {
        decision: "budget",
        value: "2 crores",
        suggested_label: "confirmed",
        quotes: ["2 crores"],
      },
    ]);
    expect(twoCrores.points[0]?.label).toBe("confirmed");

    const lakhBudget = verify("Our budget is 1.5 lakh", [
      {
        decision: "budget",
        value: "1.5 lakh",
        suggested_label: "confirmed",
        quotes: ["Our budget is 1.5 lakh"],
      },
    ]);
    expect(
      parseBudgetMaxRupees(buildChecklist(lakhBudget.points, true, false)),
    ).toBe(150_000);

    const croreVsLakh = verify("Our budget is 1.5 crore, around 150 lakh", [
      {
        decision: "budget",
        value: "1.5 crore",
        suggested_label: "confirmed",
        quotes: ["1.5 crore"],
      },
      {
        decision: "budget",
        value: "150 lakh",
        suggested_label: "confirmed",
        quotes: ["150 lakh"],
      },
    ]);
    expect(croreVsLakh.points[0]?.subLabel).not.toBe("conflict");
  });

  it("R3-BUG-verifier-8: Hinglish and >12 number words confirm pages/revisions and detect page conflicts", () => {
    const hinglish = verify(
      "Ek simple website chahiye paanch pages ka aur do rounds changes",
      [
        {
          decision: "pages",
          value: "paanch pages",
          suggested_label: "confirmed",
          quotes: ["paanch pages"],
        },
        {
          decision: "revisions",
          value: "do rounds",
          suggested_label: "confirmed",
          quotes: ["do rounds"],
        },
      ],
    );
    expect(hinglish.points[0]?.label).toBe("confirmed");
    expect(hinglish.points[1]?.label).toBe("confirmed");

    const fifteen = verify("We need fifteen pages", [
      {
        decision: "pages",
        value: "fifteen pages",
        suggested_label: "confirmed",
        quotes: ["fifteen pages"],
      },
    ]);
    expect(fifteen.points[0]?.label).toBe("confirmed");

    const conflict = verify("We need five pages, actually 8 pages", [
      {
        decision: "pages",
        value: "five pages",
        suggested_label: "confirmed",
        quotes: ["five pages"],
      },
      {
        decision: "pages",
        value: "8 pages",
        suggested_label: "confirmed",
        quotes: ["8 pages"],
      },
    ]);
    expect(conflict.points[0]?.subLabel).toBe("conflict");
    expect(conflict.points[1]?.subLabel).toBe("conflict");
  });

  it("R3-BUG-verifier-9: non-website questions include support and preserve feature-set behavior", () => {
    const mobileChecklist = buildChecklist([], true, false, [], "mobile_app");
    const mobileDecisions = buildQuestions(mobileChecklist, "mobile_app").map(
      (q) => q.decision,
    );
    // Content provider is not part of the mobile-app template; maintenance is.
    expect(mobileDecisions).not.toContain("content_provider");
    expect(mobileDecisions).toContain("maintenance");

    const hedgedRequest =
      "Need a bakery website with our menu and photo gallery. Maybe a blog later.";
    const hedgedPipeline = runPipeline(hedgedRequest, {
      ok: true,
      points: [
        {
          decision: "features",
          value: "menu",
          suggested_label: "confirmed",
          quotes: ["menu"],
        },
        {
          decision: "features",
          value: "photo gallery",
          suggested_label: "confirmed",
          quotes: ["photo gallery"],
        },
        {
          decision: "features",
          value: "blog",
          suggested_label: "confirmed",
          quotes: ["Maybe a blog later"],
        },
      ],
    });
    expect(
      hedgedPipeline.questions.map((q) => q.decision),
    ).toContain("features");

    const openSetRequest =
      "Need a website with a contact form, though the core features aren't fixed yet.";
    const openSetPipeline = runPipeline(openSetRequest, {
      ok: true,
      points: [
        {
          decision: "features",
          value: "contact form",
          suggested_label: "confirmed",
          quotes: ["contact form"],
        },
        {
          decision: "features",
          value: "core features aren't fixed yet",
          suggested_label: "unclear",
          quotes: ["core features aren't fixed yet"],
        },
      ],
    });
    expect(openSetPipeline.questions.map((q) => q.decision)).toContain(
      "features",
    );
  });

  it("R3-BUG-verifier-10: projectKindOf ignores negated or already-owned website and branding mentions", () => {
    expect(
      projectKindOf(
        "We don't need a website, we need an Android app for delivery tracking.",
      ),
    ).toBe("mobile_app");
    expect(
      projectKindOf(
        "We already have a website, now we need a logo and brand identity.",
      ),
    ).toBe("design_branding");
    expect(
      projectKindOf("We already have a logo, now we need an Android app."),
    ).toBe("mobile_app");
  });

  it("R3-BUG-open-1: category gates for revisions, payment_terms, and hosting_domain check full sentenceText", () => {
    const rev = verify("We allow 2 rounds of revisions.", [
      {
        decision: "revisions",
        value: "revisions",
        suggested_label: "confirmed",
        quotes: ["revisions"],
      },
    ]);
    expect(rev.points[0]?.label).toBe("confirmed");

    const pay = verify("We will pay 50% advance as payment terms.", [
      {
        decision: "payment_terms",
        value: "payment terms",
        suggested_label: "confirmed",
        quotes: ["payment terms"],
      },
    ]);
    expect(pay.points[0]?.label).toBe("confirmed");

    const host = verify("Hosting is ready, we use AWS.", [
      {
        decision: "hosting_domain",
        value: "AWS",
        suggested_label: "confirmed",
        quotes: ["AWS"],
      },
    ]);
    expect(host.points[0]?.label).toBe("confirmed");
  });

  it("R3-BUG-open-2: branding request R15 stating vector and raster files does not ask file formats question", () => {
    const r15 =
      'Hi, I need a distinctive logo for my mobile app [BUSINESS], slogan "Tap. Bill. Done." I want a memorable initials icon that works as the app icon, modern and clean, in colour and mono, with vector and raster files. Colour: blue, something like a hex I have in mind. Please give a fixed quote including concepts and revisions.';
    const result = runPipeline(r15, {
      ok: true,
      points: [
        {
          decision: "features",
          value: "vector and raster files",
          suggested_label: "confirmed",
          quotes: ["vector and raster files"],
        },
      ],
    });
    expect(result.questions.map((q) => q.decision)).not.toContain("platform");
  });
});
