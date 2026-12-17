import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadingProgress } from "../components/layout/LoadingProgress";
import { RequestInput } from "../components/layout/RequestInput";
import { MAX_REQUEST_CHARS } from "../core/types";
import {
  ANALYSE_TIMEOUT_MS,
  executeAnalysisRequest,
  fetchAnalyseWithRetry,
  MIN_REQUEST_CHARS,
  STILL_WORKING_DELAY_MS,
  validateRequestInput,
} from "./useAnalysis";

function makeOkResponse(points: unknown[] = []): Response {
  return new Response(JSON.stringify({ ok: true, points }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function makeErrorResponse(status: number, error: string): Response {
  return new Response(JSON.stringify({ ok: false, error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("validateRequestInput", () => {
  it("returns a clear message for empty or whitespace-only input", () => {
    expect(validateRequestInput("")).toBe(
      "Please paste a client request or choose an example first.",
    );
    expect(validateRequestInput("   \n\t  ")).toBe(
      "Please paste a client request or choose an example first.",
    );
    expect(
      validateRequestInput("   ", "The preview text to send cannot be empty."),
    ).toBe("The preview text to send cannot be empty.");
  });

  it("requires at least 15 non-whitespace characters", () => {
    expect(MIN_REQUEST_CHARS).toBe(15);
    expect(validateRequestInput("Need website")).toBe(
      "Add a bit more detail (at least 15 characters)",
    );
    expect(validateRequestInput(`  ${"a".repeat(14)}  `)).toBe(
      "Add a bit more detail (at least 15 characters)",
    );
    expect(validateRequestInput("a".repeat(15))).toBeNull();
  });

  it("rejects input exceeding MAX_REQUEST_CHARS and includes the character count", () => {
    expect(validateRequestInput("a".repeat(MAX_REQUEST_CHARS))).toBeNull();

    const tooLong = "a".repeat(MAX_REQUEST_CHARS + 1);
    const error = validateRequestInput(tooLong);
    expect(error).not.toBeNull();
    expect(error).toContain(String(MAX_REQUEST_CHARS + 1));
    expect(error).toContain(String(MAX_REQUEST_CHARS));
  });

  it("shows the limit message and disables Analyse message immediately when input exceeds MAX_REQUEST_CHARS", () => {
    const tooLong = "a".repeat(MAX_REQUEST_CHARS + 1);
    const html = renderToStaticMarkup(
      createElement(RequestInput, {
        value: tooLong,
        onChange: () => {},
        examples: [],
        onSelectExample: () => {},
        onCheck: () => {},
        disabled: false,
      }),
    );
    expect(html).toContain(
      `Message is too long (${MAX_REQUEST_CHARS + 1} / ${MAX_REQUEST_CHARS} characters). Please shorten it before sending.`,
    );
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Analyse message<\/button>/);
  });
});

describe("fetchAnalyseWithRetry", () => {
  it("succeeds on the first attempt without retrying", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      makeOkResponse([
        {
          decision: "pages",
          value: "4",
          suggested_label: "confirmed",
          quotes: ["4 pages"],
        },
      ]),
    );

    const result = await fetchAnalyseWithRetry("Need a 4 pages website.", {
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.points).toHaveLength(1);
    }
  });

  it("retries once on network error and falls back when retry also fails", async () => {
    const recoveredFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(makeOkResponse([]));

    const recovered = await fetchAnalyseWithRetry("Need a bakery website.", {
      fetchImpl: recoveredFetch,
    });
    expect(recoveredFetch).toHaveBeenCalledTimes(2);
    expect(recovered).toEqual({ ok: true, points: [] });

    const failingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Offline"));

    const failed = await fetchAnalyseWithRetry("Need a bakery website.", {
      fetchImpl: failingFetch,
    });
    expect(failingFetch).toHaveBeenCalledTimes(2);
    expect(failed.ok).toBe(false);
  });

  it("retries once on 5xx responses and uses fallback after second failure", async () => {
    const recoveredFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeErrorResponse(503, "Service unavailable"))
      .mockResolvedValueOnce(makeOkResponse([]));

    const recovered = await fetchAnalyseWithRetry("Need a bakery website.", {
      fetchImpl: recoveredFetch,
    });
    expect(recoveredFetch).toHaveBeenCalledTimes(2);
    expect(recovered).toEqual({ ok: true, points: [] });

    const failingFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeErrorResponse(500, "Server error"))
      .mockResolvedValueOnce(makeErrorResponse(502, "Bad gateway"));

    const failed = await fetchAnalyseWithRetry("Need a bakery website.", {
      fetchImpl: failingFetch,
    });
    expect(failingFetch).toHaveBeenCalledTimes(2);
    expect(failed).toEqual({ ok: false, error: "Bad gateway" });
  });

  it("does NOT retry on 4xx or 429 responses", async () => {
    for (const status of [400, 404, 429] as const) {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValue(makeErrorResponse(status, `Error ${status}`));

      const result = await fetchAnalyseWithRetry("Need a bakery website.", {
        fetchImpl: fetchMock,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ ok: false, error: `Error ${status}` });
    }
  });

  it("aborts after 25s via AbortController, retries once, and falls back on second timeout", async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];

    const neverResolvingFetch = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          if (signal) {
            signals.push(signal);
            signal.addEventListener(
              "abort",
              () => {
                reject(
                  Object.assign(new Error("Aborted"), { name: "AbortError" }),
                );
              },
              { once: true },
            );
          }
        }),
    );

    const promise = fetchAnalyseWithRetry("Need a bakery website.", {
      fetchImpl: neverResolvingFetch,
    });

    await vi.advanceTimersByTimeAsync(ANALYSE_TIMEOUT_MS - 1);
    expect(neverResolvingFetch).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(false);

    // First 25s timeout triggers abort + automatic retry.
    await vi.advanceTimersByTimeAsync(1);
    expect(signals[0]?.aborted).toBe(true);
    expect(neverResolvingFetch).toHaveBeenCalledTimes(2);

    // Second 25s timeout settles with rules-only fallback error (no 3rd attempt).
    await vi.advanceTimersByTimeAsync(ANALYSE_TIMEOUT_MS);
    expect(signals[1]?.aborted).toBe(true);
    expect(neverResolvingFetch).toHaveBeenCalledTimes(2);

    const result = await promise;
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.toLowerCase()).toContain("timed out");
    }
  });

  it("recovers when retry succeeds after initial 25s timeout", async () => {
    vi.useFakeTimers();

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(() => new Promise<Response>(() => {}))
      .mockResolvedValueOnce(makeOkResponse([]));

    const promise = fetchAnalyseWithRetry("Need a bakery website.", {
      fetchImpl: fetchMock,
    });

    await vi.advanceTimersByTimeAsync(ANALYSE_TIMEOUT_MS);
    const result = await promise;

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ ok: true, points: [] });
  });
});

describe("Still working loading indicator timing and UI", () => {
  it('calls onStillWorking(true) after 8s and resets on completion', async () => {
    vi.useFakeTimers();
    const stillWorkingCalls: boolean[] = [];

    let resolveFetch!: (value: Response) => void;
    const delayedFetch = vi.fn<typeof fetch>(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const promise = executeAnalysisRequest("Need a bakery website.", {
      fetchImpl: delayedFetch,
      onStillWorking: (active) => stillWorkingCalls.push(active),
    });

    await vi.advanceTimersByTimeAsync(STILL_WORKING_DELAY_MS - 1);
    expect(stillWorkingCalls).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(stillWorkingCalls).toEqual([true]);

    resolveFetch(makeOkResponse([]));
    await promise;
    expect(stillWorkingCalls).toEqual([true, false]);
  });

  it("clears the 8s timer when the request finishes early", async () => {
    vi.useFakeTimers();
    const stillWorkingCalls: boolean[] = [];

    const fastFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeOkResponse([]));

    await executeAnalysisRequest("Need a bakery website.", {
      fetchImpl: fastFetch,
      onStillWorking: (active) => stillWorkingCalls.push(active),
    });

    await vi.advanceTimersByTimeAsync(STILL_WORKING_DELAY_MS * 2);
    expect(stillWorkingCalls).toEqual([false]);
  });

  it('renders "Still working..." in LoadingProgress only when stillWorking is true', () => {
    const initialHtml = renderToStaticMarkup(
      createElement(LoadingProgress, { stage: "ai" }),
    );
    expect(initialHtml).not.toContain("Still working...");

    const delayedHtml = renderToStaticMarkup(
      createElement(LoadingProgress, { stage: "ai", stillWorking: true }),
    );
    expect(delayedHtml).toContain("Still working...");
  });
});
