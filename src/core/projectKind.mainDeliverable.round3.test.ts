import { describe, expect, it } from "vitest";
import { projectKindOf } from "./projectKind";

describe("the first deliverable named is the main one (Round 3)", () => {
  it.each([
    ["We want an app for iPhone and Android for our salon. Also a small one-page website.", "mobile_app"],
    ["Humein ek mobile app chahiye booking ke liye. Aur ek chhota website bhi bana dena.", "mobile_app"],
    ["Need cover art and social media templates for my cooking channel. A simple website later maybe.", "design_branding"],
    ["Need a 4 page website for my school. Also a logo refresh.", "website"],
    ["I want a website for my shop and later maybe an app.", "website"],
  ])("%s -> %s", (text, kind) => {
    expect(projectKindOf(text)).toBe(kind);
  });
});
