import { describe, expect, it } from "vitest";
import { checkRate } from "./ratelimit.js";

describe("checkRate", () => {
  it("allows 15 requests, blocks the 16th, and allows again after the 10-minute window", () => {
    const ip = "203.0.113.10";
    const start = 1_700_000_000_000;

    for (let i = 0; i < 15; i += 1) {
      const res = checkRate(ip, start + i * 1000);
      expect(res.allowed).toBe(true);
      expect(res.retryAfterSeconds).toBe(0);
    }

    const blocked = checkRate(ip, start + 15_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // 10 minutes after the first request, the oldest entry expires.
    const afterWindow = checkRate(ip, start + 10 * 60 * 1000);
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.retryAfterSeconds).toBe(0);
  });

  it("tracks separate IPs independently", () => {
    const start = 1_700_000_000_000;
    for (let i = 0; i < 15; i += 1) {
      expect(checkRate("198.51.100.1", start + i).allowed).toBe(true);
    }
    expect(checkRate("198.51.100.1", start + 20).allowed).toBe(false);
    expect(checkRate("198.51.100.2", start + 20).allowed).toBe(true);
  });
});
