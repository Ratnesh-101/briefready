import { afterEach, describe, expect, it, vi } from "vitest";
import { callOpenAI } from "../api/_lib/openai";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("R3 API timeout bug reproduction", () => {
  it.fails("R3-BUG-api-7: callOpenAI aborts a stalled response.json() body read at the 20s server timeout", async () => {
    vi.useFakeTimers();

    const stalledBodyFetch = vi.fn<typeof fetch>(async (_input, init) => {
      const signal = init?.signal;
      return {
        ok: true,
        status: 200,
        json: () =>
          new Promise<unknown>((_resolve, reject) => {
            if (signal?.aborted) {
              reject(
                Object.assign(new Error("Aborted"), { name: "AbortError" }),
              );
              return;
            }
            signal?.addEventListener(
              "abort",
              () => {
                reject(
                  Object.assign(new Error("Aborted"), { name: "AbortError" }),
                );
              },
              { once: true },
            );
          }),
      } as Response;
    });

    const promise = callOpenAI(
      "Need a bakery website.",
      { apiKey: "test-key", model: "gpt-6-luna" },
      stalledBodyFetch,
    );

    // Let fetchImpl resolve headers so execution reaches `await response.json()`.
    await Promise.resolve();
    await Promise.resolve();

    await vi.advanceTimersByTimeAsync(20_000);

    const outcome = await Promise.race([
      promise,
      Promise.resolve("still_pending" as const),
    ]);
    expect(outcome).toEqual({ ok: false, error: "AI request timed out." });
  });
});
