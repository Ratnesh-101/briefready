import { describe, expect, it } from "vitest";
import { isBodyTooLarge, parseBody } from "./http.js";

describe("parseBody", () => {
  it("enforces the raw-size limit on pre-parsed objects too", () => {
    expect(parseBody({ request: "short" }, 100)).toEqual({ request: "short" });
    expect(parseBody({ request: "x".repeat(20) }, 10)).toBeNull();
  });

  it("rejects objects that cannot be serialized safely", () => {
    const body: Record<string, unknown> = {};
    body.self = body;
    expect(parseBody(body)).toBeNull();
  });

  it("identifies oversized parsed objects so handlers can return 413", () => {
    expect(isBodyTooLarge({ request: "x".repeat(20) }, 10)).toBe(true);
    expect(isBodyTooLarge({ request: "short" }, 100)).toBe(false);
  });
});
