import { afterEach, describe, expect, it, vi } from "vitest";
import { BAKERY_REQUEST } from "../examples";
import {
  executeAnalysisRequest,
  executeBakeryDemoAnalysis,
  fetchAnalyseWithRetry,
  parseRetryAfterSeconds,
} from "./useAnalysis";

function makeOkResponse(points: unknown[] = []): Response {
  return new Response(JSON.stringify({ ok: true, points }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function make429Response(error: string, retryAfter?: string): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (retryAfter !== undefined) {
    headers["Retry-After"] = retryAfter;
  }
  return new Response(JSON.stringify({ ok: false, error }), {
    status: 429,
    headers,
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("parseRetryAfterSeconds", () => {
  it("parses positive integer seconds and HTTP-date headers", () => {
    expect(parseRetryAfterSeconds("420")).toBe(420);
    expect(parseRetryAfterSeconds(" 45 ")).toBe(45);
    expect(parseRetryAfterSeconds("0")).toBeNull();
    expect(parseRetryAfterSeconds("-5")).toBeNull();
    expect(parseRetryAfterSeconds(null)).toBeNull();
    expect(parseRetryAfterSeconds("invalid")).toBeNull();

    const now = Date.UTC(2026, 0, 1, 0, 0, 0);
    const futureDate = new Date(now + 90_000).toUTCString();
    expect(parseRetryAfterSeconds(futureDate, now)).toBe(90);
    expect(
      parseRetryAfterSeconds(new Date(now - 5_000).toUTCString(), now),
    ).toBeNull();
  });
});

describe("fetchAnalyseWithRetry AbortController cancellation", () => {
  it("returns cancelled immediately without calling fetch when signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn<typeof fetch>();

    const result = await fetchAnalyseWithRetry("Need a bakery website.", {
      fetchImpl: fetchMock,
      signal: controller.signal,
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, error: "Request cancelled." });
  });

  it("forwards signal to fetch, aborts mid-flight immediately, and does not retry", async () => {
    const controller = new AbortController();
    let seenSignal: AbortSignal | null | undefined;

    const hangingFetch = vi.fn<typeof fetch>((_input, init) => {
      seenSignal = init?.signal;
      return new Promise<Response>(() => {});
    });

    const promise = fetchAnalyseWithRetry("Need a bakery website.", {
      fetchImpl: hangingFetch,
      signal: controller.signal,
    });

    expect(hangingFetch).toHaveBeenCalledTimes(1);
    expect(seenSignal).toBeDefined();
    expect(seenSignal?.aborted).toBe(false);

    controller.abort();
    const result = await promise;

    expect(seenSignal?.aborted).toBe(true);
    expect(hangingFetch).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: false, error: "Request cancelled." });
  });

  it("stops before retry attempt when aborted after a 5xx response", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn<typeof fetch>().mockImplementationOnce(async () => {
      controller.abort();
      return new Response(JSON.stringify({ ok: false, error: "Server busy" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    });

    const result = await fetchAnalyseWithRetry("Need a bakery website.", {
      fetchImpl: fetchMock,
      signal: controller.signal,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: false, error: "Request cancelled." });
  });

  it("aborts demo analysis without falling back to recorded data when cancelled", async () => {
    const controller = new AbortController();
    const slowFetch = vi.fn<typeof fetch>(
      () => new Promise<Response>(() => {}),
    );

    const promise = executeBakeryDemoAnalysis(BAKERY_REQUEST, {
      fetchImpl: slowFetch,
      signal: controller.signal,
    });

    controller.abort();
    const res = await promise;

    expect(res.aborted).toBe(true);
    expect(res.usedRecordedFallback).toBe(false);
    expect(res.aiInput).toEqual({ ok: false, error: "Request cancelled." });
  });
});

describe("429 rate-limit handling and Retry-After propagation", () => {
  it("never retries on 429, includes Retry-After when present, and notifies onRateLimit", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(make429Response("Too many requests.", "420"));
    const onRateLimit = vi.fn();

    const result = await executeAnalysisRequest("Need a bakery website.", {
      fetchImpl: fetchMock,
      onRateLimit,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: false,
      error: "Too many requests. Retry after 7 min (420s).",
    });
    expect(onRateLimit).toHaveBeenCalledTimes(1);
    expect(onRateLimit).toHaveBeenCalledWith({
      error: "Too many requests. Retry after 7 min (420s).",
      retryAfterSeconds: 420,
    });
  });

  it("formats sub-minute Retry-After in seconds and handles 429 without Retry-After", async () => {
    const subMinuteFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(make429Response("Too many requests.", "45"));
    const subMinuteCallback = vi.fn();

    const subMinuteResult = await executeAnalysisRequest(
      "Need a bakery website.",
      {
        fetchImpl: subMinuteFetch,
        onRateLimit: subMinuteCallback,
      },
    );

    expect(subMinuteFetch).toHaveBeenCalledTimes(1);
    expect(subMinuteResult).toEqual({
      ok: false,
      error: "Too many requests. Retry after 45s.",
    });
    expect(subMinuteCallback).toHaveBeenCalledWith({
      error: "Too many requests. Retry after 45s.",
      retryAfterSeconds: 45,
    });

    const noHeaderFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(make429Response("Too many requests."));
    const noHeaderCallback = vi.fn();

    const noHeaderResult = await executeAnalysisRequest(
      "Need a bakery website.",
      {
        fetchImpl: noHeaderFetch,
        onRateLimit: noHeaderCallback,
      },
    );

    expect(noHeaderFetch).toHaveBeenCalledTimes(1);
    expect(noHeaderResult).toEqual({ ok: false, error: "Too many requests." });
    expect(noHeaderCallback).toHaveBeenCalledWith({
      error: "Too many requests.",
      retryAfterSeconds: null,
    });
  });

  it("does not invoke onRateLimit when request succeeds", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(makeOkResponse());
    const onRateLimit = vi.fn();

    const result = await executeAnalysisRequest("Need a bakery website.", {
      fetchImpl: fetchMock,
      onRateLimit,
    });

    expect(result).toEqual({ ok: true, points: [] });
    expect(onRateLimit).not.toHaveBeenCalled();
  });
});
