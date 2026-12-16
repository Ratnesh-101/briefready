import { describe, expect, it } from "vitest";
import { runPipeline } from "../pipeline";
import { projectKindOf } from "./projectKind";
import { hasHindiNegation, hasNegationBefore, splitClauses } from "./rules";
import { verify, type AiPoint } from "./verifier";

describe("label and project-kind regression suite", () => {
  it("1. does not exclude gallery in 'Skip the blog and add a gallery' or website in 'Website chahiye par mobile app nahi chahiye'", () => {
    const englishReq = "Skip the blog and add a gallery";
    const englishPoints: AiPoint[] = [
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["Skip the blog"],
      },
      {
        decision: "features",
        value: "gallery",
        suggested_label: "confirmed",
        quotes: ["add a gallery"],
      },
    ];

    const englishRes = verify(englishReq, englishPoints);
    const englishByVal = new Map(englishRes.points.map((p) => [p.value, p]));
    expect(englishByVal.get("blog")?.label).toBe("confirmed");
    expect(englishByVal.get("blog")?.subLabel).toBe("excluded");
    expect(englishByVal.get("gallery")?.label).toBe("confirmed");
    expect(englishByVal.get("gallery")?.subLabel).toBeUndefined();

    const fullQuoteRes = verify(englishReq, [
      {
        decision: "features",
        value: "gallery",
        suggested_label: "confirmed",
        quotes: [englishReq],
      },
    ]);
    expect(fullQuoteRes.points[0]?.label).toBe("confirmed");
    expect(fullQuoteRes.points[0]?.subLabel).toBeUndefined();

    expect(
      hasNegationBefore(englishReq, englishReq.indexOf("blog")),
    ).toBe(true);
    expect(
      hasNegationBefore(englishReq, englishReq.indexOf("gallery")),
    ).toBe(false);

    const hindiReq = "Website chahiye par mobile app nahi chahiye";
    expect(
      splitClauses(hindiReq).map((s) => hindiReq.slice(s.start, s.end)),
    ).toEqual(["Website chahiye", "mobile app nahi chahiye"]);
    expect(hasHindiNegation(hindiReq, { start: 0, end: 7 })).toBe(false);

    const hindiRes = verify(hindiReq, [
      {
        decision: "deliverable",
        value: "Website",
        suggested_label: "confirmed",
        quotes: ["Website chahiye"],
      },
      {
        decision: "platform",
        value: "mobile app",
        suggested_label: "confirmed",
        quotes: ["mobile app nahi chahiye"],
      },
    ]);
    const hindiByVal = new Map(hindiRes.points.map((p) => [p.value, p]));
    expect(hindiByVal.get("Website")?.label).toBe("confirmed");
    expect(hindiByVal.get("Website")?.subLabel).toBeUndefined();
    expect(hindiByVal.get("mobile app")?.label).toBe("confirmed");
    expect(hindiByVal.get("mobile app")?.subLabel).toBe("excluded");

    const hindiFullQuoteRes = verify(hindiReq, [
      {
        decision: "deliverable",
        value: "Website",
        suggested_label: "confirmed",
        quotes: [hindiReq],
      },
    ]);
    expect(hindiFullQuoteRes.points[0]?.label).toBe("confirmed");
    expect(hindiFullQuoteRes.points[0]?.subLabel).toBeUndefined();
  });

  it("2. does not exclude blog in 'We want a blog for our recipes, no need for comments on the blog.'", () => {
    const req =
      "We want a blog for our recipes, no need for comments on the blog.";
    const res = verify(req, [
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["blog"],
      },
      {
        decision: "features",
        value: "comments",
        suggested_label: "confirmed",
        quotes: ["no need for comments on the blog"],
      },
    ]);

    const byVal = new Map(res.points.map((p) => [p.value, p]));
    expect(byVal.get("blog")?.label).toBe("confirmed");
    expect(byVal.get("blog")?.subLabel).toBeUndefined();
    expect(byVal.get("comments")?.label).toBe("confirmed");
    expect(byVal.get("comments")?.subLabel).toBe("excluded");

    const secondClause = "no need for comments on the blog";
    expect(
      hasNegationBefore(secondClause, secondClause.indexOf("comments")),
    ).toBe(true);
    expect(
      hasNegationBefore(secondClause, secondClause.indexOf("blog")),
    ).toBe(false);

    const trailingReq =
      "We want a blog for our recipes, comments on the blog are not needed.";
    const trailingRes = verify(trailingReq, [
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["blog"],
      },
      {
        decision: "features",
        value: "comments on the blog",
        suggested_label: "confirmed",
        quotes: ["comments on the blog are not needed"],
      },
    ]);
    const trailingByVal = new Map(trailingRes.points.map((p) => [p.value, p]));
    expect(trailingByVal.get("blog")?.label).toBe("confirmed");
    expect(trailingByVal.get("blog")?.subLabel).toBeUndefined();
    expect(trailingByVal.get("comments on the blog")?.subLabel).toBe("excluded");
  });

  it("3. never marks 'No fixed deadline' or 'No issues with 50% advance, 50% on delivery' as excluded", () => {
    const deadlineRes = verify("No fixed deadline.", [
      {
        decision: "deadline",
        value: "No fixed deadline",
        suggested_label: "confirmed",
        quotes: ["No fixed deadline"],
      },
    ]);
    expect(deadlineRes.points[0]?.label).toBe("unclear");
    expect(deadlineRes.points[0]?.subLabel).not.toBe("excluded");

    const deadlineWordRes = verify("No fixed deadline.", [
      {
        decision: "deadline",
        value: "deadline",
        suggested_label: "confirmed",
        quotes: ["No fixed deadline"],
      },
    ]);
    expect(deadlineWordRes.points[0]?.label).toBe("unclear");
    expect(deadlineWordRes.points[0]?.subLabel).not.toBe("excluded");

    const paymentReq = "No issues with 50% advance, 50% on delivery.";
    const paymentRes = verify(paymentReq, [
      {
        decision: "payment_terms",
        value: "50% advance, 50% on delivery",
        suggested_label: "confirmed",
        quotes: ["No issues with 50% advance, 50% on delivery"],
      },
    ]);
    expect(paymentRes.points[0]?.label).toBe("confirmed");
    expect(paymentRes.points[0]?.subLabel).toBeUndefined();

    const pipelineRes = runPipeline(
      "No fixed deadline. No issues with 50% advance, 50% on delivery.",
      {
        ok: true,
        points: [
          {
            decision: "deadline",
            value: "No fixed deadline",
            suggested_label: "unclear",
            quotes: ["No fixed deadline"],
          },
          {
            decision: "payment_terms",
            value: "50% advance, 50% on delivery",
            suggested_label: "confirmed",
            quotes: ["No issues with 50% advance, 50% on delivery"],
          },
        ],
      },
    );
    const checklistByDecision = new Map(
      pipelineRes.checklist.map((c) => [c.decision, c.status]),
    );
    expect(checklistByDecision.get("deadline")).toBe("unclear");
    expect(checklistByDecision.get("payment_terms")).toBe("confirmed");
  });

  it("4. keeps client requirements after 'Please share your timeline,' and keeps client agency deliverables", () => {
    const req =
      "Please share your timeline, we need 5 pages and online payment.";
    const res = verify(req, [
      {
        decision: "deadline",
        value: "timeline",
        suggested_label: "confirmed",
        quotes: ["share your timeline"],
      },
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
    ]);

    const byVal = new Map(res.points.map((p) => [p.value, p]));
    expect(byVal.get("timeline")?.decision).toBe("other");
    expect(byVal.get("timeline")?.label).toBe("unclear");
    expect(byVal.get("timeline")?.reason).toBe(
      "asked of you, not a requirement",
    );

    expect(byVal.get("5 pages")?.decision).toBe("pages");
    expect(byVal.get("5 pages")?.label).toBe("confirmed");
    expect(byVal.get("5 pages")?.reason).toBeUndefined();

    expect(byVal.get("online payment")?.decision).toBe("features");
    expect(byVal.get("online payment")?.label).toBe("confirmed");
    expect(byVal.get("online payment")?.reason).toBeUndefined();

    const listReq = "Please share your approach, stack, timeline.";
    const listRes = verify(listReq, [
      {
        decision: "other",
        value: "approach",
        suggested_label: "confirmed",
        quotes: ["approach"],
      },
      {
        decision: "platform",
        value: "stack",
        suggested_label: "confirmed",
        quotes: ["stack"],
      },
      {
        decision: "deadline",
        value: "timeline",
        suggested_label: "confirmed",
        quotes: ["timeline"],
      },
    ]);
    for (const point of listRes.points) {
      expect(point.decision).toBe("other");
      expect(point.label).toBe("unclear");
      expect(point.reason).toBe("asked of you, not a requirement");
    }

    const agencyReq = "Need a portfolio website for my photography agency";
    const agencyRes = verify(agencyReq, [
      {
        decision: "deliverable",
        value: "portfolio website for my photography agency",
        suggested_label: "confirmed",
        quotes: ["portfolio website for my photography agency"],
      },
    ]);
    expect(agencyRes.points[0]?.decision).toBe("deliverable");
    expect(agencyRes.points[0]?.label).toBe("confirmed");
    expect(agencyRes.points[0]?.reason).toBeUndefined();

    const roleAskRes = verify("Looking for a seasoned web developer.", [
      {
        decision: "other",
        value: "seasoned web developer",
        suggested_label: "confirmed",
        quotes: ["seasoned web developer"],
      },
    ]);
    expect(roleAskRes.points[0]?.decision).toBe("other");
    expect(roleAskRes.points[0]?.label).toBe("unclear");
    expect(roleAskRes.points[0]?.reason).toBe(
      "asked of you, not a requirement",
    );
  });

  it("5. recognises budget amounts in 'Can we do this for 20k?' and '2lac max'", () => {
    const res20k = verify("Can we do this for 20k?", [
      {
        decision: "budget",
        value: "20k",
        suggested_label: "confirmed",
        quotes: ["20k"],
      },
    ]);
    expect(res20k.points[0]?.decision).toBe("budget");
    expect(res20k.points[0]?.label).toBe("confirmed");

    const res20kNormalised = verify("Can we do this for 20k?", [
      {
        decision: "budget",
        value: "20000",
        suggested_label: "confirmed",
        quotes: ["20k"],
      },
    ]);
    expect(res20kNormalised.points[0]?.label).toBe("confirmed");

    const res2lac = verify("2lac max", [
      {
        decision: "budget",
        value: "2lac max",
        suggested_label: "confirmed",
        quotes: ["2lac max"],
      },
    ]);
    expect(res2lac.points[0]?.decision).toBe("budget");
    expect(res2lac.points[0]?.label).toBe("confirmed");

    const res2lakh = verify("2lac max", [
      {
        decision: "budget",
        value: "2 lakh max",
        suggested_label: "confirmed",
        quotes: ["2lac max"],
      },
    ]);
    expect(res2lakh.points[0]?.label).toBe("confirmed");
  });

  it("6. confirms pages for 'Ek simple website chahiye paanch pages ka'", () => {
    const req = "Ek simple website chahiye paanch pages ka";
    const res = verify(req, [
      {
        decision: "deliverable",
        value: "simple website",
        suggested_label: "confirmed",
        quotes: ["Ek simple website chahiye"],
      },
      {
        decision: "pages",
        value: "5 pages",
        suggested_label: "confirmed",
        quotes: ["paanch pages ka"],
      },
    ]);

    const byDecision = new Map(res.points.map((p) => [p.decision, p]));
    expect(byDecision.get("deliverable")?.label).toBe("confirmed");
    expect(byDecision.get("deliverable")?.value).toBe("website");
    expect(byDecision.get("pages")?.label).toBe("confirmed");

    const bareCountRes = verify(req, [
      {
        decision: "pages",
        value: "5",
        suggested_label: "confirmed",
        quotes: ["paanch pages"],
      },
    ]);
    expect(bareCountRes.points[0]?.label).toBe("confirmed");
  });

  it("7. detects mobile_app and branding when website is negated or already owned", () => {
    expect(
      projectKindOf("We don't need a website, we need an Android app"),
    ).toBe("mobile_app");
    expect(
      projectKindOf("We already have a website, now we need a logo"),
    ).toBe("design_branding");
    expect(
      projectKindOf(
        "We already have a domain and need a website for our logo",
      ),
    ).toBe("website");
    expect(
      projectKindOf(
        "We need a website for our bakery with a logo and an admin panel.",
      ),
    ).toBe("website");
  });

  it("keeps real exclusions excluded", () => {
    const mobileRes = verify("Build a website. No need for a mobile app.", [
      {
        decision: "platform",
        value: "mobile app",
        suggested_label: "confirmed",
        quotes: ["No need for a mobile app"],
      },
    ]);
    expect(mobileRes.points[0]?.label).toBe("confirmed");
    expect(mobileRes.points[0]?.subLabel).toBe("excluded");

    const repeatedBlogRes = verify("We want a blog, skip the blog.", [
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["blog"],
      },
    ]);
    expect(repeatedBlogRes.points[0]?.label).toBe("confirmed");
    expect(repeatedBlogRes.points[0]?.subLabel).toBe("excluded");
  });
});
