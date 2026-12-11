import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../health.js";
import {
  checkHealth,
  checkHealthCached,
  HEALTH_CACHE_TTL_MS,
  resetHealthCacheForTest,
} from "./health.js";

function createMockReq(method = "GET"): VercelRequest {
  return {
    method,
    headers: {},
    socket: { remoteAddress: "127.0.0.1" },
  } as unknown as VercelRequest;
}

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: unknown = null;

  const res = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: unknown) {
      jsonBody = body;
      return res;
    },
  } as unknown as VercelResponse;

  return {
    res,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getHeader: (name: string) => headers[name.toLowerCase()],
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("checkHealth", () => {
  it("reports missing url and/or token without calling fetch", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    await expect(checkHealth(fetchMock, {})).resolves.toEqual({
      ok: true,
      limiter: "memory",
      upstash: {
        configured: false,
        missing: ["url", "token"],
      },
    });

    await expect(
      checkHealth(fetchMock, {
        UPSTASH_REDIS_REST_URL: "   ",
        UPSTASH_REDIS_REST_TOKEN: "token-123",
      }),
    ).resolves.toEqual({
      ok: true,
      limiter: "memory",
      upstash: {
        configured: false,
        missing: ["url"],
      },
    });

    await expect(
      checkHealth(fetchMock, {
        UPSTASH_REDIS_REST_URL: "https://redis.example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "  ",
      }),
    ).resolves.toEqual({
      ok: true,
      limiter: "memory",
      upstash: {
        configured: false,
        missing: ["token"],
      },
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports upstash limiter when PING returns PONG", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      expect(input).toBe("https://redis.example.upstash.io/pipeline");
      expect(init?.method).toBe("POST");
      expect(init?.headers).toEqual({
        Authorization: "Bearer upstash-secret-token",
        "Content-Type": "application/json",
      });
      expect(JSON.parse(String(init?.body))).toEqual([["PING"]]);

      return new Response(JSON.stringify([{ result: "PONG" }]), {
        status: 200,
      });
    });

    const res = await checkHealth(fetchMock, {
      UPSTASH_REDIS_REST_URL: "  https://redis.example.upstash.io/  ",
      UPSTASH_REDIS_REST_TOKEN: "  upstash-secret-token  ",
    });

    expect(res).toEqual({
      ok: true,
      limiter: "upstash",
      upstash: {
        configured: true,
        reachable: true,
        httpStatus: 200,
        urlLooksValid: true,
        error: null,
      },
    });
  });

  it("reports memory limiter and unauthorized error on 401 response", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("Unauthorized", { status: 401 }));

    const res = await checkHealth(fetchMock, {
      UPSTASH_REDIS_REST_URL: "https://redis.example.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "bad-token",
    });

    expect(res).toEqual({
      ok: true,
      limiter: "memory",
      upstash: {
        configured: true,
        reachable: false,
        httpStatus: 401,
        urlLooksValid: true,
        error: "unauthorized",
      },
    });
  });

  it("reports bad response when 200 body is not PONG", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: "ERR" }]), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response("not json", { status: 200 }));

    await expect(
      checkHealth(fetchMock, {
        UPSTASH_REDIS_REST_URL: "https://redis.example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "upstash-secret-token",
      }),
    ).resolves.toEqual({
      ok: true,
      limiter: "memory",
      upstash: {
        configured: true,
        reachable: false,
        httpStatus: 200,
        urlLooksValid: true,
        error: "bad response",
      },
    });

    await expect(
      checkHealth(fetchMock, {
        UPSTASH_REDIS_REST_URL: "https://redis.example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "upstash-secret-token",
      }),
    ).resolves.toEqual({
      ok: true,
      limiter: "memory",
      upstash: {
        configured: true,
        reachable: false,
        httpStatus: 200,
        urlLooksValid: true,
        error: "bad response",
      },
    });
  });

  it("reports timeout after 2 seconds and network error when fetch throws", async () => {
    vi.useFakeTimers();

    let capturedSignal: AbortSignal | undefined;
    const hangingFetch = vi.fn<typeof fetch>((_input, init) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
    });

    const pending = checkHealth(hangingFetch, {
      UPSTASH_REDIS_REST_URL: "https://redis.example.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "upstash-secret-token",
    });
    await vi.advanceTimersByTimeAsync(2_000);

    await expect(pending).resolves.toEqual({
      ok: true,
      limiter: "memory",
      upstash: {
        configured: true,
        reachable: false,
        httpStatus: null,
        urlLooksValid: true,
        error: "timeout",
      },
    });
    expect(capturedSignal?.aborted).toBe(true);

    const throwingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error("ECONNREFUSED"));

    await expect(
      checkHealth(throwingFetch, {
        UPSTASH_REDIS_REST_URL: "https://redis.example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "upstash-secret-token",
      }),
    ).resolves.toEqual({
      ok: true,
      limiter: "memory",
      upstash: {
        configured: true,
        reachable: false,
        httpStatus: null,
        urlLooksValid: true,
        error: "network error",
      },
    });
  });

  it("flags malformed or non-https URLs via urlLooksValid: false", async () => {
    const httpFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify([{ result: "PONG" }]), { status: 200 }),
      );

    await expect(
      checkHealth(httpFetch, {
        UPSTASH_REDIS_REST_URL: "http://redis.example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "upstash-secret-token",
      }),
    ).resolves.toEqual({
      ok: true,
      limiter: "upstash",
      upstash: {
        configured: true,
        reachable: true,
        httpStatus: 200,
        urlLooksValid: false,
        error: null,
      },
    });

    const invalidUrlFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to parse URL"));

    await expect(
      checkHealth(invalidUrlFetch, {
        UPSTASH_REDIS_REST_URL: "not-a-valid-url",
        UPSTASH_REDIS_REST_TOKEN: "upstash-secret-token",
      }),
    ).resolves.toEqual({
      ok: true,
      limiter: "memory",
      upstash: {
        configured: true,
        reachable: false,
        httpStatus: null,
        urlLooksValid: false,
        error: "network error",
      },
    });
  });

  it("never exposes the token or URL in any returned JSON or logs", async () => {
    const secretToken = "upstash-super-secret-health-token-987654";
    const secretUrl = "https://private-redis-987654.upstash.io";

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(`unauthorized ${secretToken} ${secretUrl}`, {
          status: 401,
        }),
      )
      .mockResolvedValueOnce(
        new Response(`server error ${secretToken}`, { status: 500 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ error: `bad ${secretToken}` }]), {
          status: 200,
        }),
      )
      .mockRejectedValueOnce(
        new Error(`connection failed for ${secretUrl} with ${secretToken}`),
      );

    for (let i = 0; i < 4; i += 1) {
      const result = await checkHealth(fetchMock, {
        UPSTASH_REDIS_REST_URL: secretUrl,
        UPSTASH_REDIS_REST_TOKEN: secretToken,
      });
      const json = JSON.stringify(result);
      expect(json).not.toContain(secretToken);
      expect(json).not.toContain("987654");
      expect(json).not.toContain(secretUrl);
      expect(json).not.toContain("private-redis");
    }

    for (const spy of [logSpy, warnSpy, errorSpy]) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});

describe("GET /api/health", () => {
  it("rejects non-GET methods with 405, Allow: GET, and Cache-Control: no-store", async () => {
    const req = createMockReq("POST");
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(405);
    expect(mock.getHeader("allow")).toBe("GET");
    expect(mock.getHeader("cache-control")).toBe("no-store");
    expect(mock.getJson()).toEqual({ ok: false, error: "Method not allowed." });
  });

  it("returns 200 with Cache-Control: no-store on GET", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-handler-token");

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify([{ result: "PONG" }]), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const req = createMockReq("GET");
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(200);
    expect(mock.getHeader("cache-control")).toBe("no-store");
    expect(mock.getJson()).toEqual({
      ok: true,
      limiter: "upstash",
      upstash: {
        configured: true,
        reachable: true,
        httpStatus: 200,
        urlLooksValid: true,
        error: null,
      },
    });
  });

  it("caches checkHealthCached results for 30s and coalesces concurrent calls to prevent Redis quota drain", async () => {
    resetHealthCacheForTest();

    const env = {
      UPSTASH_REDIS_REST_URL: "https://redis-cache-test.example.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "upstash-cache-token",
    };

    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify([{ result: "PONG" }]), { status: 200 }),
      ),
    );

    const t0 = 1_750_000_000_000;
    const [r1, r2, r3] = await Promise.all([
      checkHealthCached({ fetchImpl: fetchMock, env, now: t0 }),
      checkHealthCached({ fetchImpl: fetchMock, env, now: t0 + 100 }),
      checkHealthCached({ fetchImpl: fetchMock, env, now: t0 + 5_000 }),
    ]);

    expect(r1.limiter).toBe("upstash");
    expect(r2).toEqual(r1);
    expect(r3).toEqual(r1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const cachedAgain = await checkHealthCached({
      fetchImpl: fetchMock,
      env,
      now: t0 + HEALTH_CACHE_TTL_MS - 1,
    });
    expect(cachedAgain).toEqual(r1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const refreshed = await checkHealthCached({
      fetchImpl: fetchMock,
      env,
      now: t0 + HEALTH_CACHE_TTL_MS,
    });
    expect(refreshed).toEqual(r1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not re-ping Upstash on repeated GET /api/health within the cache TTL", async () => {
    resetHealthCacheForTest();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T10:00:00.000Z"));

    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis-handler-cache.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-handler-cache-token");

    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify([{ result: "PONG" }]), { status: 200 }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    for (let i = 0; i < 5; i += 1) {
      const mock = createMockRes();
      await handler(createMockReq("GET"), mock.res);
      expect(mock.getStatus()).toBe(200);
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
