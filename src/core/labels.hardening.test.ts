import { describe, expect, it } from "vitest";
import { runPipeline } from "../pipeline";
import { projectKindOf } from "./projectKind";
import { splitClauses } from "./rules";
import { verify, type AiPoint } from "./verifier";

function verifySingle(
  request: string,
  point: AiPoint,
) {
  const res = verify(request, [point]);
  expect(res.points).toHaveLength(1);
  return res.points[0]!;
}

function runPipelineSingle(
  request: string,
  point: AiPoint,
) {
  const res = runPipeline(request, { ok: true, points: [point] });
  const match = res.verified.points.find(
    (p) => p.value.toLowerCase() === point.value.toLowerCase(),
  );
  expect(match).toBeDefined();
  return match!;
}

describe("label hardening regressions from verifier review", () => {
  it("HIGH 1: keeps refusals with prepositions between negation and item as Excluded", () => {
    const cases: [string, string, AiPoint["decision"]][] = [
      ["Not interested in a blog.", "blog", "features"],
      ["Not keen on a blog or newsletter.", "blog", "features"],
      ["We don't want to rely on a mobile app.", "mobile app", "platform"],
      ["We don't want to invest in an Android app right now.", "Android app", "platform"],
      ["No need to switch to a mobile app.", "mobile app", "platform"],
    ];

    for (const [request, value, decision] of cases) {
      const point: AiPoint = {
        decision,
        value,
        suggested_label: "confirmed",
        quotes: [request],
      };
      const verified = verifySingle(request, point);
      expect(verified.label, request).toBe("confirmed");
      expect(verified.subLabel, request).toBe("excluded");

      const pipelined = runPipelineSingle(request, point);
      expect(pipelined.label, request).toBe("confirmed");
      expect(pipelined.subLabel, request).toBe("excluded");
    }
  });

  it("HIGH 2: keeps coordinated negated verbs ('and' + verb) as Excluded", () => {
    const cases: [string, string, AiPoint["decision"]][] = [
      ["No need to design and build a mobile app, website only.", "mobile app", "platform"],
      ["We do not need you to build and support a mobile app.", "mobile app", "platform"],
      ["Please don't add and display prices on the site.", "prices", "features"],
    ];

    for (const [request, value, decision] of cases) {
      const verified = verifySingle(request, {
        decision,
        value,
        suggested_label: "confirmed",
        quotes: [value],
      });
      expect(verified.label, request).toBe("confirmed");
      expect(verified.subLabel, request).toBe("excluded");
    }
  });

  it("HIGH 3: treats Hinglish 'par' as 'on' unless preceded by a finished verb", () => {
    const whatsapp = verifySingle("WhatsApp button har page par nahi chahiye", {
      decision: "features",
      value: "WhatsApp button",
      suggested_label: "confirmed",
      quotes: ["WhatsApp button har page par nahi chahiye"],
    });
    expect(whatsapp.label).toBe("confirmed");
    expect(whatsapp.subLabel).toBe("excluded");

    const blogSection = verifySingle("Blog section homepage par nahi chahiye", {
      decision: "features",
      value: "Blog section",
      suggested_label: "confirmed",
      quotes: ["Blog section homepage par nahi chahiye"],
    });
    expect(blogSection.label).toBe("confirmed");
    expect(blogSection.subLabel).toBe("excluded");

    const sliderRequest = "Homepage par slider chahiye, blog nahi";
    expect(
      splitClauses(sliderRequest).map((s) => sliderRequest.slice(s.start, s.end)),
    ).toEqual(["Homepage par slider chahiye", "blog nahi"]);

    const appleRequest = "Design should be on par with Apple";
    expect(
      splitClauses(appleRequest).map((s) => appleRequest.slice(s.start, s.end)),
    ).toEqual(["Design should be on par with Apple"]);

    const contrastRequest = "Website chahiye par mobile app nahi chahiye";
    expect(
      splitClauses(contrastRequest).map((s) => contrastRequest.slice(s.start, s.end)),
    ).toEqual(["Website chahiye", "mobile app nahi chahiye"]);
  });

  it("HIGH 4: does not flip website redesign or non-ecommerce website requests to branding/web_app", () => {
    expect(
      projectKindOf(
        "We have an existing website that needs a redesign with a new logo.",
      ),
    ).toBe("website");
    expect(
      projectKindOf(
        "We have an old website on Wix; need it rebuilt with an admin panel for orders.",
      ),
    ).toBe("website");
    expect(
      projectKindOf(
        "Our website is already live but looks outdated; redo it and design new business cards.",
      ),
    ).toBe("website");
    expect(
      projectKindOf(
        "Hamari website pehle se bani hai, usko redesign karna hai aur naya logo bhi",
      ),
    ).toBe("website");
    expect(
      projectKindOf(
        "Need a simple site for my cafe with a menu and a new logo, no e-commerce.",
      ),
    ).toBe("website");
    expect(
      projectKindOf("Need a 5-page site with an admin panel, no online store."),
    ).toBe("website");
    expect(
      projectKindOf(
        "No website builder like Wix please, custom code, also need a logo",
      ),
    ).toBe("website");

    expect(
      projectKindOf("We don't need a website, we need an Android app"),
    ).toBe("mobile_app");
    expect(
      projectKindOf("Not only a website but also a mobile app"),
    ).toBe("website");
    expect(
      projectKindOf("Need an online store, not a mobile app"),
    ).toBe("website");
  });

  it("MEDIUM 5: applies list-closing exclusions across comma-separated items in one quote", () => {
    const hinglishList = verifySingle(
      "Blog, newsletter, chat - ye sab nahi chahiye",
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["Blog, newsletter, chat - ye sab nahi chahiye"],
      },
    );
    expect(hinglishList.label).toBe("confirmed");
    expect(hinglishList.subLabel).toBe("excluded");

    const englishList = verifySingle("Blog, newsletter: not needed.", {
      decision: "features",
      value: "blog",
      suggested_label: "confirmed",
      quotes: ["Blog, newsletter: not needed."],
    });
    expect(englishList.label).toBe("confirmed");
    expect(englishList.subLabel).toBe("excluded");
  });

  it("MEDIUM 6: keeps trailing-negation exclusions for prepositional phrases like 'Content in Hindi is not needed.'", () => {
    const hindiContent = verifySingle("Content in Hindi is not needed.", {
      decision: "features",
      value: "Hindi",
      suggested_label: "confirmed",
      quotes: ["Content in Hindi is not needed."],
    });
    expect(hindiContent.label).toBe("confirmed");
    expect(hindiContent.subLabel).toBe("excluded");
  });

  it("MEDIUM 7: keeps freelancer suggestions, recommendations, and hiring asks as asked-of-you", () => {
    const hostingSuggestion = verifySingle(
      "Please share your timeline, and I'd also like your suggestion on hosting.",
      {
        decision: "hosting_domain",
        value: "hosting suggestion",
        suggested_label: "confirmed",
        quotes: ["your suggestion on hosting"],
      },
    );
    expect(hostingSuggestion.decision).toBe("other");
    expect(hostingSuggestion.label).toBe("unclear");
    expect(hostingSuggestion.reason).toBe("asked of you, not a requirement");

    const cmsRecommend = verifySingle(
      "Please share your portfolio, we want to know which CMS you would recommend.",
      {
        decision: "features",
        value: "CMS",
        suggested_label: "confirmed",
        quotes: ["which CMS you would recommend"],
      },
    );
    expect(cmsRecommend.decision).toBe("other");
    expect(cmsRecommend.label).toBe("unclear");
    expect(cmsRecommend.reason).toBe("asked of you, not a requirement");

    const seniorDev = verifySingle(
      "App for our team: we need a senior developer to build it.",
      {
        decision: "features",
        value: "senior developer",
        suggested_label: "confirmed",
        quotes: ["senior developer"],
      },
    );
    expect(seniorDev.decision).toBe("other");
    expect(seniorDev.label).toBe("unclear");
    expect(seniorDev.reason).toBe("asked of you, not a requirement");
  });

  it("MEDIUM 8 & phrase scoping: prevents hedge cues in another clause from spreading and avoids overbroad non-exclusion matches", () => {
    const fixedBudget = verifySingle(
      "Budget is 40k fixed, no fixed deadline.",
      {
        decision: "budget",
        value: "40k",
        suggested_label: "confirmed",
        quotes: ["Budget is 40k fixed, no fixed deadline."],
      },
    );
    expect(fixedBudget.label).toBe("confirmed");
    expect(fixedBudget.subLabel).toBeUndefined();

    const noSetDeadline = verifySingle("No set deadline", {
      decision: "deadline",
      value: "deadline",
      suggested_label: "unclear",
      quotes: ["No set deadline"],
    });
    expect(noSetDeadline.label).toBe("unclear");
    expect(noSetDeadline.subLabel).toBe("hedged");

    const issueTracker = verifySingle(
      "No issue tracker or helpdesk needed.",
      {
        decision: "features",
        value: "issue tracker",
        suggested_label: "confirmed",
        quotes: ["No issue tracker or helpdesk needed."],
      },
    );
    expect(issueTracker.label).toBe("confirmed");
    expect(issueTracker.subLabel).toBe("excluded");

    const brochures = verifySingle("No hard copy brochures needed", {
      decision: "features",
      value: "hard copy brochures",
      suggested_label: "confirmed",
      quotes: ["No hard copy brochures needed"],
    });
    expect(brochures.label).toBe("confirmed");
    expect(brochures.subLabel).toBe("excluded");
  });
});
