import { describe, it, expect } from "vitest";
import { normalise, findInOriginal } from "./normalise";

describe("normalise", () => {
  it("lowercases, straightens quotes/dashes, collapses whitespace, and converts number words", () => {
    const original = "“Build”   Four\t\tPages — someone\u2019s TWENTY ideas";
    const result = normalise(original);

    expect(result.text).toBe('"build" 4 pages - someone\'s 20 ideas');
    expect(result.toOriginal.length).toBe(result.text.length);

    // Whitespace run maps to the first whitespace character in original.
    const spaceIdx = result.text.indexOf(" ");
    expect(result.toOriginal[spaceIdx]).toBe(7); // first space after "Build"
  });

  it("does not convert partial words like someone, anyone, or hundredth", () => {
    const result = normalise("Someone needs anyone on the hundredth day");
    expect(result.text).toBe("someone needs anyone on the hundredth day");
    expect(result.toOriginal.length).toBe(result.text.length);
  });

  it("converts Hindi/Hinglish number words ek..das and guards 'do' and 'char' on unit words", () => {
    const result = normalise(
      "Ek website, do pages, teen sections, char rounds, paanch din, chhe mahine, chhah weeks, saat hours, aath screens, nau items, das products",
    );
    expect(result.text).toBe(
      "1 website, 2 pages, 3 sections, 4 rounds, 5 din, 6 mahine, 6 weeks, 7 hours, 8 screens, 9 items, 10 products",
    );
    expect(result.toOriginal.length).toBe(result.text.length);
  });

  it("does NOT convert English 'do' or non-unit 'char', or substrings like domain/charcoal/ekdum", () => {
    const input =
      "What do you do? Do not do it. Max char limit on charcoal domain is ekdum clear.";
    const result = normalise(input);
    expect(result.text).toBe(input.toLowerCase());
    expect(result.toOriginal.length).toBe(result.text.length);
  });
});

describe("findInOriginal", () => {
  it("finds an exact match with snapped: false and accurate original offsets", () => {
    const request = "Please build a Contact Form for us.";
    const found = findInOriginal(request, "Contact Form");

    expect(found).not.toBeNull();
    expect(found!.snapped).toBe(false);
    expect(request.slice(found!.span.start, found!.span.end)).toBe(
      "Contact Form",
    );
  });

  it("matches across different casing, curly quotes, dashes, and collapsed whitespace", () => {
    const request = "We want  “User–Friendly”\n\n  PAGES  today";
    const found = findInOriginal(request, '"user-friendly" pages');

    expect(found).not.toBeNull();
    expect(found!.snapped).toBe(false);
    expect(request.slice(found!.span.start, found!.span.end)).toBe(
      "“User–Friendly”\n\n  PAGES",
    );
  });

  it("matches 'four' against '4' and returns the exact original substring", () => {
    const request = "Build   FOUR   pages by Friday";
    const found = findInOriginal(request, "4 pages");

    expect(found).not.toBeNull();
    expect(found!.snapped).toBe(false);
    expect(request.slice(found!.span.start, found!.span.end)).toBe(
      "FOUR   pages",
    );
  });

  it("snaps when a paraphrase window covers >= 90% of the phrase words", () => {
    const request =
      "We really need four simple landing pages for our new bakery.";
    const found = findInOriginal(request, "need 4 landing pages");

    expect(found).not.toBeNull();
    expect(found!.snapped).toBe(true);
    expect(request.slice(found!.span.start, found!.span.end)).toBe(
      "need four simple landing pages",
    );
  });

  it("returns null when the phrase is not present", () => {
    const request = "Build a 4 page portfolio website.";
    expect(findInOriginal(request, "ecommerce payment gateway")).toBeNull();
  });

  it("never maps a partial expansion match to an empty span", () => {
    const numHit = findInOriginal("twenty pages", "2");
    expect(numHit).not.toBeNull();
    expect(numHit!.span).toEqual({ start: 0, end: 6 });

    const unicodeHit = findInOriginal("İstanbul bakery", "i");
    expect(unicodeHit).not.toBeNull();
    expect(unicodeHit!.span).toEqual({ start: 0, end: 1 });
  });

  it("matches Hinglish number words like 'do pages', 'char din', and 'paanch rounds' against digits", () => {
    const request = "Mujhe  do   pages aur char din mein paanch rounds chahiye";
    const foundPages = findInOriginal(request, "2 pages");
    expect(foundPages).not.toBeNull();
    expect(foundPages!.snapped).toBe(false);
    expect(request.slice(foundPages!.span.start, foundPages!.span.end)).toBe(
      "do   pages",
    );

    const foundDays = findInOriginal(request, "4 din");
    expect(foundDays).not.toBeNull();
    expect(request.slice(foundDays!.span.start, foundDays!.span.end)).toBe(
      "char din",
    );

    const foundRounds = findInOriginal(request, "5 rounds");
    expect(foundRounds).not.toBeNull();
    expect(request.slice(foundRounds!.span.start, foundRounds!.span.end)).toBe(
      "paanch rounds",
    );
  });
});
