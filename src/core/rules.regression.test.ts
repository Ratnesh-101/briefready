import { describe, expect, it } from "vitest";
import { detectExclusions } from "./exclusions";
import { hasHedge, hasNegationBefore, hasTrailingNegation } from "./rules";
import { verify } from "./verifier";

describe("rules regressions (Verifier #11 [LOW]: non-apostrophe negation & hedge cues)", () => {
  it("detects non-apostrophe negation cues ('dont', 'dont need', 'cant', 'wont', 'isnt')", () => {
    for (const [clause, target] of [
      ["We dont need a blog", "blog"],
      ["We dont want live chat", "live chat"],
      ["We wont need a mobile app", "mobile app"],
      ["We cant support online payment", "online payment"],
      ["It isnt a blog site", "blog"],
    ] as const) {
      expect(hasNegationBefore(clause, clause.indexOf(target)), clause).toBe(
        true,
      );
    }

    expect(hasTrailingNegation("blog isnt needed", 4)).toBe(true);
    expect(hasTrailingNegation("blog isn't required", 4)).toBe(true);

    const ruleExclusions = detectExclusions(
      "We dont need a blog, and wont add live chat.",
    );
    expect(ruleExclusions.map((p) => p.value)).toEqual(["blog", "live chat"]);
  });

  it("treats non-apostrophe epistemic phrases as hedges rather than exclusions", () => {
    const request =
      "Cant decide about blog. Budget isnt fixed yet. Wont know deadline until Friday. Cant wait to see the design.";
    const res = verify(request, [
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["Cant decide about blog"],
      },
      {
        decision: "budget",
        value: "Budget",
        suggested_label: "unclear",
        quotes: ["Budget isnt fixed yet"],
      },
      {
        decision: "deadline",
        value: "Friday",
        suggested_label: "confirmed",
        quotes: ["Wont know deadline until Friday"],
      },
      {
        decision: "deliverable",
        value: "design",
        suggested_label: "confirmed",
        quotes: ["Cant wait to see the design"],
      },
    ]);

    expect(res.points[0]).toMatchObject({
      label: "unclear",
      subLabel: "hedged",
    });
    expect(res.points[1]).toMatchObject({
      label: "unclear",
      subLabel: "hedged",
    });
    expect(res.points[2]).toMatchObject({
      label: "unclear",
      subLabel: "hedged",
    });
    expect(res.points[3]).toMatchObject({
      label: "confirmed",
    });
    expect(res.points[3]?.subLabel).toBeUndefined();
  });

  it("hedges approximate English & Hinglish cues ('around', 'approx', 'roughly', 'lagbhag', 'kareeb', 'confirm nahi')", () => {
    for (const clause of [
      "around 5 pages",
      "approx 20000",
      "approximately 3 weeks",
      "roughly 4 pages",
      "tentative launch 15 Jan",
      "lagbhag 5 pages",
      "kareeb 15000",
      "budget confirm nahi hai",
      "date fix nahi hai",
      "well see about blog",
    ]) {
      expect(hasHedge(clause), clause).toBe(true);
    }

    const res = verify("We need around 5 pages.", [
      {
        decision: "pages",
        value: "5",
        suggested_label: "confirmed",
        quotes: ["around 5 pages"],
      },
    ]);
    expect(res.points[0]).toMatchObject({
      label: "unclear",
      subLabel: "hedged",
      reason: "hedged wording",
    });
  });
});
