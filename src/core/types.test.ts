import { describe, it, expect } from "vitest";
import type { Span } from "./types";

describe("Span type", () => {
  it("represents a half-open [start, end) slice of original text", () => {
    const text = "Build a website";
    const span: Span = { start: 8, end: 15 };

    expect(text.slice(span.start, span.end)).toBe("website");
  });
});
