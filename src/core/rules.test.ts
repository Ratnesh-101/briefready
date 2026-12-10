import { describe, it, expect } from "vitest";
import {
  VAGUE_TERMS,
  NEGATION_CUES,
  HEDGE_CUES,
  NEGATION_EXCEPTIONS,
  findVagueTerms,
  splitClauses,
  hasNegationBefore,
  hasHedge,
  findDates,
} from "./rules";

describe("rules constants", () => {
  it("exports expected vague, negation, hedge, and exception cues", () => {
    expect(VAGUE_TERMS).toContain("modern");
    expect(VAGUE_TERMS).toContain("jaldi");
    expect(VAGUE_TERMS).toContain("sundar");
    expect(NEGATION_CUES).toContain("no need for");
    expect(HEDGE_CUES).toContain("if budget allows");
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
});

describe("hasHedge", () => {
  it("matches whole-word and phrase hedges", () => {
    expect(hasHedge("Add dark mode if budget allows")).toBe(true);
    expect(hasHedge("We’ll see about animations")).toBe(true);
    expect(hasHedge("Need a 4 page website")).toBe(false);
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
