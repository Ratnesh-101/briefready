import { describe, expect, it } from "vitest";
import { BAKERY_REQUEST } from "../examples";
import { detectExclusions } from "./exclusions";
import type { Decision } from "./verifier";

type ExclusionCase = {
  name: string;
  request: string;
  expected: { decision: Decision; value: string; quote?: string }[];
};

const EXCLUSION_CASES: ExclusionCase[] = [
  {
    name: "bakery request with 'No need for a mobile app'",
    request: BAKERY_REQUEST,
    expected: [
      {
        decision: "platform",
        value: "mobile app",
        quote: "No need for a mobile app",
      },
    ],
  },
  {
    name: "English 'don't add live chat'",
    request: "Please build a 4 page site, don't add live chat.",
    expected: [{ decision: "features", value: "live chat" }],
  },
  {
    name: "English 'skip the blog for now' strips article and trailing filler",
    request: "We need a menu page, skip the blog for now.",
    expected: [{ decision: "features", value: "blog" }],
  },
  {
    name: "English 'without a login' strips article",
    request: "Simple store website without a login.",
    expected: [{ decision: "features", value: "login" }],
  },
  {
    name: "Hindi-English 'online payment nahi chahiye'",
    request: "Clinic website chahiye, online payment nahi chahiye.",
    expected: [{ decision: "features", value: "online payment" }],
  },
  {
    name: "Hindi-English clause boundary after 'aur'",
    request:
      "Doctor clinic ke liye website chahiye aur online payment nahi chahiye.",
    expected: [{ decision: "features", value: "online payment" }],
  },
  {
    name: "Hindi-English clause boundary after 'ke liye'",
    request: "Website ke liye booking form nahi chahiye.",
    expected: [{ decision: "features", value: "booking form" }],
  },
  {
    name: "Hindi-English 'nahin chahiye' and 'ke bina'",
    request: "Gallery nahin chahiye, online payment ke bina site banao.",
    expected: [
      { decision: "features", value: "Gallery" },
      { decision: "features", value: "online payment" },
    ],
  },
  {
    name: "platform detection for iOS and desktop",
    request:
      "We don't need an iOS app, please. Exclude the desktop dashboard, thanks.",
    expected: [
      { decision: "platform", value: "iOS app" },
      { decision: "platform", value: "desktop dashboard" },
    ],
  },
  {
    name: "does not misclassify WhatsApp as platform",
    request: "No WhatsApp chat please.",
    expected: [{ decision: "features", value: "WhatsApp chat" }],
  },
  {
    name: "strips 'my' and trailing 'needed'",
    request: "Remove my account page. No blog needed.",
    expected: [
      { decision: "features", value: "account page" },
      { decision: "features", value: "blog" },
    ],
  },
  {
    name: "negative: 'no later than Friday'",
    request: "Please deliver the website no later than Friday.",
    expected: [],
  },
  {
    name: "negative: 'not only a website but an app'",
    request: "We need not only a website but an app.",
    expected: [],
  },
  {
    name: "negative: 'no more than 3 revisions'",
    request: "Include no more than 3 revisions in the quote.",
    expected: [],
  },
  {
    name: "negative: 'I do not know the budget'",
    request: "I do not know the budget.",
    expected: [],
  },
  {
    name: "negative: 'Not sure yet'",
    request: "Not sure yet.",
    expected: [],
  },
  {
    name: "negative: 'No rush'",
    request: "No rush on launch.",
    expected: [],
  },
  {
    name: "negative: greeting 'No problem!'",
    request: "No problem! Thanks for checking.",
    expected: [],
  },
  {
    name: "negative: Hinglish 'Budget zyada nahi hai'",
    request: "Simple gym website chahiye. Budget zyada nahi hai.",
    expected: [],
  },
  {
    name: "strips leading 'worry about' / 'bother with' / 'bother about' / 'concern about' after negation cue",
    request:
      "Build a 5-page architecture website, don't worry about the logo, I have one.",
    expected: [{ decision: "features", value: "logo" }],
  },
  {
    name: "strips 'bother with', 'bother about', and 'concern about' after negation cues",
    request:
      "Don't bother with a newsletter. No need to bother about dark mode. Do not concern about the hosting.",
    expected: [
      { decision: "features", value: "newsletter" },
      { decision: "features", value: "dark mode" },
      { decision: "features", value: "hosting" },
    ],
  },
  {
    name: "negative: 'don't worry about' pronoun or non-exclusion noun returns empty",
    request: "Don't worry about it, and don't worry about the delay.",
    expected: [],
  },
  {
    name: "negative: 'no budget limit if quality is great' and 'no X <trailing noun>' phrases",
    request:
      "Need a full online store for jewellery with custom filters, no budget limit if quality is great.",
    expected: [],
  },
  {
    name: "negative: 'no X limit/cap/rush/problem/worries/hurry/issue' and phrase deny-list",
    request:
      "No page cap on the site. No time limit if quality is high. No delivery rush. No major problem. No extra worries. No big hurry. No timeline issue. No limit.",
    expected: [],
  },
  {
    name: "negative: skips empty, 1-char, pronouns, and stop words",
    request: "Skip it. Don't add a. Without any. Drop this.",
    expected: [],
  },
  {
    name: "Hinglish 'X nahi chahiye', 'X mat banao', and 'X ki zaroorat nahi'",
    request:
      "Blog nahi chahiye, mobile app mat banao, aur online payment ki zaroorat nahi hai.",
    expected: [
      { decision: "features", value: "Blog" },
      { decision: "platform", value: "mobile app" },
      { decision: "features", value: "online payment" },
    ],
  },
  {
    name: "Hinglish 'X nahi karna', 'X chhod do', and 'bina X ke'",
    request:
      "Dark mode nahi karna, newsletter ko chhod do, bina login ke site chahiye.",
    expected: [
      { decision: "features", value: "Dark mode" },
      { decision: "features", value: "newsletter" },
      { decision: "features", value: "login" },
    ],
  },
  {
    name: "negative: Hinglish epistemic/deferred 'pata nahi', 'abhi nahi', and pronoun 'iski zaroorat nahi'",
    request:
      "Kitne pages honge pata nahi. Photos abhi nahi ready. Iski zaroorat nahi hai. Koi zaroorat nahi.",
    expected: [],
  },
];

describe("detectExclusions", () => {
  it.each(EXCLUSION_CASES)("$name", ({ request, expected }) => {
    const actual = detectExclusions(request);
    expect(actual).toHaveLength(expected.length);

    actual.forEach((point, idx) => {
      const exp = expected[idx];
      expect(point.decision).toBe(exp.decision);
      expect(point.value).toBe(exp.value);
      expect(point.suggested_label).toBe("confirmed");
      expect(point.note).toBe("found by rules");
      expect(point.source).toBe("rules");
      expect(point.quotes).toHaveLength(1);
      if (exp.quote !== undefined) {
        expect(point.quotes[0]).toBe(exp.quote);
      }
    });
  });

  it("still returns hedged exclusion clauses so verify() handles them", () => {
    const points = detectExclusions("Maybe skip the blog.");
    expect(points).toEqual([
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["Maybe skip the blog"],
        note: "found by rules",
        source: "rules",
      },
    ]);
  });
});
