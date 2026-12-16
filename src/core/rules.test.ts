import { describe, it, expect } from "vitest";
import {
  VAGUE_TERMS,
  NEGATION_CUES,
  HINDI_NEGATION_CUES,
  HEDGE_CUES,
  NEGATION_EXCEPTIONS,
  findVagueTerms,
  splitClauses,
  hasNegationBefore,
  hasHindiNegation,
  hasHedge,
  findHedgeMatch,
  findDates,
  findHinglishBudgetCues,
} from "./rules";

describe("rules constants", () => {
  it("exports expected vague, negation, hedge, and exception cues", () => {
    expect(VAGUE_TERMS).toContain("modern");
    expect(VAGUE_TERMS).toContain("jaldi");
    expect(VAGUE_TERMS).toContain("sundar");
    expect(NEGATION_CUES).toContain("no need for");
    expect(NEGATION_CUES).toContain("skip the");
    expect(NEGATION_CUES).toContain("don't add");
    expect(NEGATION_CUES).toContain("dont add");
    expect(HINDI_NEGATION_CUES).toEqual(
      expect.arrayContaining(["nahi", "nahin", "nahi chahiye", "mat", "bina"]),
    );
    expect(HEDGE_CUES).toContain("if budget allows");
    expect(HEDGE_CUES).toContain("probably");
    expect(HEDGE_CUES).toContain("shayad");
    expect(HEDGE_CUES).toContain("agar ho sake");
    expect(NEGATION_EXCEPTIONS).toContain("no later than");
  });
});

describe("findVagueTerms", () => {
  it("finds whole-word, case-insensitive, and multi-word terms with longest winning", () => {
    const text =
      "Need a Modern, User-Friendly site delivered AS SOON AS POSSIBLE, plus mast design.";
    const hits = findVagueTerms(text);

    expect(hits.map((h) => h.term)).toEqual([
      "modern",
      "user-friendly",
      "as soon as possible",
      "mast",
    ]);
    expect(
      hits.map((h) => text.slice(h.span.start, h.span.end)),
    ).toEqual(["Modern", "User-Friendly", "AS SOON AS POSSIBLE", "mast"]);
  });

  it("does not match partial words like faster or goodness", () => {
    const hits = findVagueTerms("We want faster loading and etcetera goodness.");
    expect(hits).toEqual([]);
  });

  it("detects expanded Hinglish vague terms and prefers longer phrases", () => {
    const text =
      "Bhai thoda simple sa aur professional wala site banao, ekdum badhiya, sundar, mast, kuch aisa jaldi-se chahiye.";
    const hits = findVagueTerms(text);

    expect(hits.map((h) => h.term)).toEqual([
      "thoda",
      "simple sa",
      "professional wala",
      "ekdum",
      "badhiya",
      "sundar",
      "mast",
      "kuch aisa",
      "jaldi-se",
    ]);
    expect(
      hits.map((h) => text.slice(h.span.start, h.span.end)),
    ).toEqual([
      "thoda",
      "simple sa",
      "professional wala",
      "ekdum",
      "badhiya",
      "sundar",
      "mast",
      "kuch aisa",
      "jaldi-se",
    ]);
  });
});

describe("splitClauses", () => {
  it("splits on punctuation, newlines, and whole-word 'but', trimming whitespace", () => {
    const text = "Build 4 pages, no blog!\nButter is good; login? But no chat.";
    const spans = splitClauses(text);
    const slices = spans.map((s) => text.slice(s.start, s.end));

    expect(slices).toEqual([
      "Build 4 pages",
      "no blog",
      "Butter is good",
      "login",
      "no chat",
    ]);
  });

  it("does not split at commas or periods inside numbers and ranges", () => {
    const text = "Around ₹15,000, maybe 2.5 weeks, budget 20-40k.";
    const slices = splitClauses(text).map((s) => text.slice(s.start, s.end));

    expect(slices).toEqual([
      "Around ₹15,000",
      "maybe 2.5 weeks",
      "budget 20-40k",
    ]);
  });
});

describe("hasNegationBefore", () => {
  it("detects negation cues before the target index only", () => {
    const clause = "I want login without blog";
    const loginIdx = clause.indexOf("login");
    const blogIdx = clause.indexOf("blog");

    expect(hasNegationBefore(clause, loginIdx)).toBe(false);
    expect(hasNegationBefore(clause, blogIdx)).toBe(true);
  });

  it("handles curly apostrophes like don’t need", () => {
    const clause = "We don’t need payment integration";
    const idx = clause.indexOf("payment");
    expect(hasNegationBefore(clause, idx)).toBe(true);
  });

  it("ignores negation cues inside NEGATION_EXCEPTIONS", () => {
    const clause = "Deliver no later than Friday";
    const idx = clause.indexOf("Friday");
    expect(hasNegationBefore(clause, idx)).toBe(false);
  });

  it("matches new English negation cues and keeps regression behavior", () => {
    const cases: [string, string][] = [
      ["skip the blog for now", "blog"],
      ["skip gallery", "gallery"],
      ["don't add live chat", "live chat"],
      ["do not add live chat", "live chat"],
      ["dont add live chat", "live chat"],
      ["don’t add live chat", "live chat"],
      ["remove user login", "user login"],
      ["drop booking", "booking"],
      ["exclude admin panel", "admin panel"],
      ["not required: dark mode", "dark mode"],
      ["no need of mobile app", "mobile app"],
      ["No need for a mobile app", "mobile app"],
    ];

    for (const [clause, target] of cases) {
      expect(hasNegationBefore(clause, clause.indexOf(target))).toBe(true);
    }

    const exceptionClause = "no later than Friday";
    expect(
      hasNegationBefore(exceptionClause, exceptionClause.indexOf("Friday")),
    ).toBe(false);
  });
});

describe("hasHindiNegation", () => {
  it("detects Hindi-English negation cues anywhere in the clause", () => {
    expect(hasHindiNegation("online payment nahi chahiye")).toBe(true);
    expect(hasHindiNegation("gallery nahin chahiye")).toBe(true);
    expect(hasHindiNegation("blog add mat karo")).toBe(true);
    expect(hasHindiNegation("online payment ke bina website")).toBe(true);
    expect(hasHindiNegation("website chahiye")).toBe(false);
  });

  it("does not match partial English words like format for 'mat'", () => {
    expect(hasHindiNegation("Please use clean format and material")).toBe(
      false,
    );
  });

  it("ignores cues overlapping the extracted value span (e.g. 'zyada nahi')", () => {
    const clause = "Budget zyada nahi hai";
    const start = clause.indexOf("zyada nahi");
    const valueSpan = { start, end: start + "zyada nahi".length };
    expect(hasHindiNegation(clause, valueSpan)).toBe(false);
  });

  it("matches expanded Hindi negation cues and ignores epistemic/deferred 'pata nahi' and 'abhi nahi'", () => {
    expect(hasHindiNegation("online payment ki zaroorat nahi")).toBe(true);
    expect(hasHindiNegation("mobile app mat banao")).toBe(true);
    expect(hasHindiNegation("login nahi karna")).toBe(true);
    expect(hasHindiNegation("gallery chhod do")).toBe(true);
    expect(hasHindiNegation("blog abhi nahi chahiye")).toBe(true);

    expect(hasHindiNegation("Pages kitne honge pata nahi")).toBe(false);
    expect(hasHindiNegation("Gallery abhi nahi")).toBe(false);
    expect(hasHindiNegation("3-5 pages pakka nahi")).toBe(false);
    expect(hasHindiNegation("online payment nai chahiye")).toBe(true);
    expect(hasHindiNegation("blog rehne do")).toBe(true);
    expect(hasHindiNegation("live chat hata do")).toBe(true);
  });
});

describe("hasHedge", () => {
  it("matches whole-word and phrase hedges", () => {
    expect(hasHedge("Add dark mode if budget allows")).toBe(true);
    expect(hasHedge("We’ll see about animations")).toBe(true);
    expect(hasHedge("Need a 4 page website")).toBe(false);
  });

  it("matches new English and Hindi-English hedge cues", () => {
    expect(hasHedge("probably need 4 pages")).toBe(true);
    expect(hasHedge("I think 5 pages")).toBe(true);
    expect(hasHedge("not sure about booking")).toBe(true);
    expect(hasHedge("hopefully launch on Monday")).toBe(true);
    expect(hasHedge("ideally under 20000")).toBe(true);
    expect(hasHedge("dark mode could be useful")).toBe(true);
    expect(hasHedge("shayad gallery baad mein add karein")).toBe(true);
    expect(hasHedge("gallery baad me")).toBe(true);
    expect(hasHedge("kabhi chat feature add kar sakte hain")).toBe(true);
    expect(hasHedge("agar ho sake toh animations")).toBe(true);
  });

  it("ignores hedge words inside NEGATION_EXCEPTIONS phrases", () => {
    expect(hasHedge("Deliver no later than Friday")).toBe(false);
    expect(hasHedge("Not later than 15 Jan")).toBe(false);
    expect(hasHedge("Deliver no later than Friday, maybe")).toBe(true);
  });

  it("matches expanded Hinglish hedge cues", () => {
    expect(hasHedge("Blog ho sakta hai baad mein add karein")).toBe(true);
    expect(hasHedge("Live chat dekhte hain")).toBe(true);
    expect(hasHedge("Gallery abhi nahi")).toBe(true);
    expect(hasHedge("Dark mode agar budget ho toh")).toBe(true);
    expect(hasHedge("Kitne pages chahiye pata nahi")).toBe(true);
    expect(hasHedge("Pages ke liye sochna padega")).toBe(true);
    expect(hasHedge("3-5 pages pakka nahi")).toBe(true);
    expect(findHedgeMatch("3-5 pages pakka nahi")).toBe("pakka nahi");
    expect(findHedgeMatch("Deliver no later than Friday")).toBeNull();
  });

  it("detects Hinglish and English conditional cues without matching 'magar'", () => {
    expect(hasHedge("agar 15k mein ho toh")).toBe(true);
    expect(findHedgeMatch("agar 15k mein ho toh")).toBe("ho toh");
    expect(hasHedge("agar scope simple hai")).toBe(true);
    expect(findHedgeMatch("agar scope simple hai")).toBe("agar");
    expect(hasHedge("jab tak designs final nahi")).toBe(true);
    expect(findHedgeMatch("jab tak designs final nahi")).toBe("jab tak");
    expect(hasHedge("budget depends on scope")).toBe(true);
    expect(findHedgeMatch("budget depends on scope")).toBe("depends on");
    expect(hasHedge("₹15,000 unless more pages")).toBe(true);
    expect(findHedgeMatch("₹15,000 unless more pages")).toBe("unless");
    expect(hasHedge("budget 15k ho to")).toBe(true);
    expect(findHedgeMatch("budget 15k ho to")).toBe("ho to");
    expect(hasHedge("magar website chahiye")).toBe(false);
  });
});

describe("findDates", () => {
  it("extracts standard dates via chrono-node with day and month", () => {
    const now = new Date(2026, 11, 10); // Dec 10, 2026
    const text = "Launch on 25 December and review on 5 Jan.";
    const dates = findDates(text, now);

    expect(dates).toHaveLength(2);
    expect(dates[0]).toMatchObject({ day: 25, month: 12 });
    expect(text.slice(dates[0].span.start, dates[0].span.end)).toBe(
      dates[0].text,
    );
    expect(dates[1]).toMatchObject({ day: 5, month: 1 });
  });

  it("handles 'aaj' and 'agle hafte' relative to now, and ignores ambiguous 'kal'", () => {
    const now = new Date(2026, 11, 10); // Dec 10, 2026
    const text = "Start aaj, demo agle hafte, maybe talk kal.";
    const dates = findDates(text, now);

    expect(dates.map((d) => ({ text: d.text, day: d.day, month: d.month }))).toEqual([
      { text: "aaj", day: 10, month: 12 },
      { text: "agle hafte", day: 17, month: 12 },
    ]);

    expect(findDates("Meet kal", now)).toEqual([]);

    const yearEnd = new Date(2026, 11, 28); // Dec 28, 2026
    expect(findDates("Delivery agle hafte", yearEnd)).toEqual([
      {
        text: "agle hafte",
        span: { start: 9, end: 19 },
        day: 4,
        month: 1,
      },
    ]);
  });

  it("handles 'parso' and 'agle mahine' relative to now while keeping 'kal' ignored", () => {
    const now = new Date(2026, 11, 10); // Dec 10, 2026
    const text = "Kickoff aaj, review parso, kal confirm karenge, launch agle mahine.";
    const dates = findDates(text, now);

    expect(dates.map((d) => ({ text: d.text, day: d.day, month: d.month }))).toEqual([
      { text: "aaj", day: 10, month: 12 },
      { text: "parso", day: 12, month: 12 },
      { text: "agle mahine", day: 10, month: 1 },
    ]);

    // Clamps month-end dates (Jan 31 + 1 month -> Feb 28 in non-leap year 2026).
    const janEnd = new Date(2026, 0, 31);
    expect(findDates("Agle mahine launch", janEnd)).toEqual([
      {
        text: "Agle mahine",
        span: { start: 0, end: 11 },
        day: 28,
        month: 2,
      },
    ]);
  });

  it("recognises explicit Hinglish future deadlines while keeping bare kal ambiguous", () => {
    const now = new Date(2026, 11, 10);
    const text = "Delivery kal tak, review parso tak; maybe meet kal.";
    const dates = findDates(text, now);

    expect(
      dates.map(({ text: value, day, month }) => ({ value, day, month })),
    ).toEqual([
      { value: "kal tak", day: 11, month: 12 },
      { value: "parso tak", day: 12, month: 12 },
    ]);
  });

  it("finds non-numeric Hinglish budget cues with exact source spans", () => {
    const text = "Budget zyada nahi hai, kharcha jyada nahi rakhna.";
    const cues = findHinglishBudgetCues(text);
    expect(cues.map((cue) => cue.text)).toEqual([
      "Budget zyada nahi",
      "kharcha jyada nahi",
    ]);
    expect(
      cues.every(({ text: cue, span }) => text.slice(span.start, span.end) === cue),
    ).toBe(true);
  });
});
