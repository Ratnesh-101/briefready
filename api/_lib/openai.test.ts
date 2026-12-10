import { afterEach, describe, expect, it, vi } from "vitest";
import { callOpenAI } from "./openai.js";
import { ANALYSE_SCHEMA } from "./schema.js";

const TEST_API_KEY = "sk-test-secret-key-do-not-leak";

function makeOpenAIResponse(content: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      choices: [
        {
          message: {
            content:
              typeof content === "string" ? content : JSON.stringify(content),
          },
        },
      ],
    }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    },
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("callOpenAI", () => {
  it("returns validated points on success and sends strict json_schema without temperature by default", async () => {
    vi.stubEnv("OPENAI_TEMPERATURE", "");

    const expectedPoints = [
      {
        decision: "deliverable",
        value: "restaurant menu website",
        suggested_label: "confirmed",
        quotes: ["We need a restaurant menu website"],
        note: "",
      },
      {
        decision: "deadline",
        value: "15 Jan",
        suggested_label: "unclear",
        quotes: ["ideally around 15 Jan"],
        note: "Client said ideally",
      },
    ];

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeOpenAIResponse({ points: expectedPoints }),
    );

    const result = await callOpenAI(
      "We need a restaurant menu website, ideally around 15 Jan.",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result).toEqual({ ok: true, points: expectedPoints });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: `Bearer ${TEST_API_KEY}`,
    });

    const sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(sentBody).not.toHaveProperty("temperature");
    expect(sentBody.model).toBe("gpt-4o-mini");
    expect(sentBody.response_format).toEqual({
      type: "json_schema",
      json_schema: {
        name: "brief_points",
        strict: true,
        schema: ANALYSE_SCHEMA,
      },
    });
  });

  it("includes temperature only when OPENAI_TEMPERATURE is set", async () => {
    vi.stubEnv("OPENAI_TEMPERATURE", "0.2");

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(makeOpenAIResponse({ points: [] }));

    await callOpenAI(
      "Simple landing page",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    const [, init] = fetchMock.mock.calls[0];
    const sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(sentBody.temperature).toBe(0.2);
  });

  it("drops malformed points while keeping valid ones", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeOpenAIResponse({
        points: [
          null,
          "bad-point",
          { decision: 123, value: "menu", quotes: ["menu"] },
          { decision: "pages", value: 4, quotes: ["4 pages"] },
          { decision: "pages", value: "4", quotes: "4 pages" },
          { decision: "pages", value: "4", quotes: ["4 pages", 99] },
          {
            decision: "pages",
            value: "4",
            suggested_label: "confirmed",
            quotes: ["4 pages"],
            note: "",
          },
        ],
      }),
    );

    const result = await callOpenAI(
      "4 pages",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result).toEqual({
      ok: true,
      points: [
        {
          decision: "pages",
          value: "4",
          suggested_label: "confirmed",
          quotes: ["4 pages"],
          note: "",
        },
      ],
    });
  });

  it("returns ok: false on HTTP 500 and never leaks API key or upstream body", async () => {
    const upstreamLeak = `Upstream failed with key ${TEST_API_KEY} and internal stack trace`;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(upstreamLeak, { status: 500 }));

    const result = await callOpenAI(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).not.toContain(TEST_API_KEY);
      expect(result.error).not.toContain("internal stack trace");
    }
  });

  it("returns ok: false on timeout and never leaks API key", async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn<typeof fetch>((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const abortError = new Error(`Aborted with ${TEST_API_KEY}`);
          abortError.name = "AbortError";
          reject(abortError);
        });
      });
    });

    const promise = callOpenAI(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    await vi.advanceTimersByTimeAsync(20_000);
    const result = await promise;

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).not.toContain(TEST_API_KEY);
    }
  });

  it("returns ok: false without calling fetch when API key is missing", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const result = await callOpenAI(
      "Build a site",
      { apiKey: "", model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns ok: false without calling fetch when model is missing", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const result = await callOpenAI(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "" },
      fetchMock,
    );

    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns ok: false on refusal or invalid JSON", async () => {
    const refusalFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { refusal: "Refused for policy reasons" } }],
        }),
        { status: 200 },
      ),
    );

    const refusalResult = await callOpenAI(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      refusalFetch,
    );
    expect(refusalResult.ok).toBe(false);

    const badJsonFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(makeOpenAIResponse("{not-valid-json"));

    const badJsonResult = await callOpenAI(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      badJsonFetch,
    );
    expect(badJsonResult.ok).toBe(false);
  });
});
