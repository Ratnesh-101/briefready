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
  findDates,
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
});
