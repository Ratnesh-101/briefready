import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRate, checkRateAsync } from "./ratelimit.js";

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

describe("checkRateAsync", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("uses Upstash when env is set, counts 15 requests, then blocks", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io/");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-secret-token");

    const counts = new Map<string, number>();
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      expect(input).toBe("https://redis.example.upstash.io/pipeline");
      expect(init?.method).toBe("POST");
      expect(init?.headers).toEqual({
        Authorization: "Bearer upstash-secret-token",
        "Content-Type": "application/json",
      });

      const pipeline = JSON.parse(String(init?.body)) as unknown[][];
      expect(pipeline[0]?.[0]).toBe("INCR");
      const key = String(pipeline[0]?.[1]);
      expect(pipeline[1]).toEqual(["EXPIRE", key, 600]);

      const nextCount = (counts.get(key) ?? 0) + 1;
      counts.set(key, nextCount);
      return new Response(
        JSON.stringify([{ result: nextCount }, { result: 1 }]),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const ip = "198.51.100.10";
    const start = 1_700_000_400_000; // aligned to window start (divisible by 600_000)
    const expectedWindow = Math.floor(start / 600_000);

    for (let i = 0; i < 15; i += 1) {
      const res = await checkRateAsync(ip, start + i * 1000);
      expect(res).toEqual({ allowed: true, retryAfterSeconds: 0 });
    }

    const blocked = await checkRateAsync(ip, start + 15_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(585);
    expect(counts.get(`rl:${ip}:${expectedWindow}`)).toBe(16);

    const nextWindow = await checkRateAsync(ip, start + 600_000);
    expect(nextWindow).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(counts.get(`rl:${ip}:${expectedWindow + 1}`)).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(17);
  });

  it("falls back to the in-memory limiter when Upstash env vars are missing", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");

    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const ip = "198.51.100.11";
    const start = 1_700_000_000_000;

    for (let i = 0; i < 15; i += 1) {
      const res = await checkRateAsync(ip, start + i * 1000);
      expect(res).toEqual({ allowed: true, retryAfterSeconds: 0 });
    }

    const blocked = await checkRateAsync(ip, start + 15_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Also falls back when only one of the two env vars is present.
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    const stillInMemory = await checkRateAsync(ip, start + 16_000);
    expect(stillInMemory.allowed).toBe(false);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails open to the in-memory limiter on a 500 from Upstash", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-secret-token");

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("Upstream error", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await checkRateAsync("198.51.100.12", 1_700_000_000_000);
    expect(res).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails open to the in-memory limiter on a 2-second timeout", async () => {
    vi.useFakeTimers();
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-secret-token");

    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn<typeof fetch>((_input, init) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const pending = checkRateAsync("198.51.100.13", 1_700_000_000_000);
    await vi.advanceTimersByTimeAsync(2_000);

    const res = await pending;
    expect(res).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(capturedSignal?.aborted).toBe(true);
  });

  it("never exposes the token or IP in errors or logs", async () => {
    const secretToken = "upstash-super-secret-token-98765";
    const clientIp = "198.51.100.14";
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", secretToken);

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(`error for ${secretToken}`, { status: 500 }),
      )
      .mockRejectedValueOnce(new Error(`network failure ${secretToken}`));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      checkRateAsync(clientIp, 1_700_000_000_000),
    ).resolves.toEqual({ allowed: true, retryAfterSeconds: 0 });
    await expect(
      checkRateAsync(clientIp, 1_700_000_001_000),
    ).resolves.toEqual({ allowed: true, retryAfterSeconds: 0 });

    for (const spy of [logSpy, warnSpy, errorSpy]) {
      for (const call of spy.mock.calls) {
        const serialized = call.map((arg) => String(arg)).join(" ");
        expect(serialized).not.toContain(secretToken);
        expect(serialized).not.toContain(clientIp);
      }
    }
  });
});
