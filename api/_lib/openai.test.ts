import { afterEach, describe, expect, it, vi } from "vitest";
import { callOpenAI, callOpenAIMultiPass, mergePassPoints } from "./openai.js";
import { PASS_2_RECALL_PROMPT, PASS_3_RECALL_PROMPT } from "./prompt.js";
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

  it("retries one HTTP 429 or 5xx response, then returns the successful result", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 429 }))
      .mockResolvedValueOnce(makeOpenAIResponse({ points: [] }));

    const pending = callOpenAI(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );
    await vi.advanceTimersByTimeAsync(250);
    const result = await pending;

    expect(result).toEqual({ ok: true, points: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry a second transient failure more than once", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(new Response("still busy", { status: 503 }));

    const pending = callOpenAI(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );
    await vi.advanceTimersByTimeAsync(250);
    const result = await pending;

    expect(result).toEqual({ ok: false, error: "AI service error (503)." });
    expect(fetchMock).toHaveBeenCalledTimes(2);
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

describe("callOpenAIMultiPass", () => {
  it("runs 2 passes in parallel by default, merges union without duplicates, and preserves strict schema without temperature", async () => {
    vi.stubEnv("OPENAI_TEMPERATURE", "");
    vi.stubEnv("OPENAI_PASSES", "");

    const pass1Points = [
      {
        decision: "deliverable",
        value: "bakery website",
        suggested_label: "confirmed",
        quotes: ["Website for bakery"],
        note: "",
      },
      {
        decision: "features",
        value: "order cakes",
        suggested_label: "confirmed",
        quotes: ["a way for people to order cakes"],
        note: "",
      },
    ];
    const pass2Points = [
      {
        decision: "features",
        value: "  Order   Cakes ",
        suggested_label: "confirmed",
        quotes: ["order cakes"],
        note: "duplicate by normalised value",
      },
      {
        decision: "platform",
        value: "mobile app",
        suggested_label: "confirmed",
        quotes: ["No need for a mobile app."],
        note: "",
      },
    ];

    let resolveFirst!: (res: Response) => void;
    let resolveSecond!: (res: Response) => void;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const promise = callOpenAIMultiPass(
      "Website for bakery, a way for people to order cakes. No need for a mobile app.",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    // Both fetches must start concurrently via Promise.all before either resolves.
    expect(fetchMock).toHaveBeenCalledTimes(2);

    resolveFirst(makeOpenAIResponse({ points: pass1Points }));
    resolveSecond(makeOpenAIResponse({ points: pass2Points }));

    const result = await promise;
    expect(result).toEqual({
      ok: true,
      points: [
        pass1Points[0],
        {
          ...pass1Points[1],
          quotes: ["a way for people to order cakes", "order cakes"],
        },
        pass2Points[1],
      ],
    });

    for (const [, init] of fetchMock.mock.calls) {
      const body = JSON.parse(String(init?.body)) as {
        temperature?: unknown;
        response_format: unknown;
        messages: Array<{ role: string; content: string }>;
      };
      expect(body).not.toHaveProperty("temperature");
      expect(body.response_format).toEqual({
        type: "json_schema",
        json_schema: {
          name: "brief_points",
          strict: true,
          schema: ANALYSE_SCHEMA,
        },
      });
    }

    const pass1System = (
      JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
        messages: Array<{ role: string; content: string }>;
      }
    ).messages[0]?.content;
    const pass2System = (
      JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as {
        messages: Array<{ role: string; content: string }>;
      }
    ).messages[0]?.content;
    expect(pass1System).not.toContain(PASS_2_RECALL_PROMPT);
    expect(pass2System).toContain(PASS_2_RECALL_PROMPT);
  });

  it("keeps a negated value separate from its positive substring", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeOpenAIResponse({
          points: [
            {
              decision: "platform",
              value: "mobile app",
              suggested_label: "confirmed",
              quotes: ["No need for a mobile app."],
              note: "pass 1",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        makeOpenAIResponse({
          points: [
            {
              decision: "platform",
              value: "no mobile app",
              suggested_label: "confirmed",
              quotes: ["  no   need for a mobile app. "],
              note: "pass 2",
            },
          ],
        }),
      );

    const result = await callOpenAIMultiPass(
      "No need for a mobile app.",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result).toEqual({
      ok: true,
      points: [
        {
          decision: "platform",
          value: "mobile app",
          suggested_label: "confirmed",
          quotes: ["No need for a mobile app."],
          note: "pass 1",
        },
        {
          decision: "platform",
          value: "no mobile app",
          suggested_label: "confirmed",
          quotes: ["  no   need for a mobile app. "],
          note: "pass 2",
        },
      ],
    });
  });

  it("does not dedupe distinct values when one quote contains the other (R01: 'fast, modern UI' vs 'maintainable code')", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeOpenAIResponse({
          points: [
            {
              decision: "features",
              value: "fast, modern UI",
              suggested_label: "confirmed",
              quotes: ["fast, modern UI"],
              note: "",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        makeOpenAIResponse({
          points: [
            {
              decision: "features",
              value: "maintainable code",
              suggested_label: "confirmed",
              quotes: ["fast, modern UI, maintainable code"],
              note: "",
            },
          ],
        }),
      );

    const result = await callOpenAIMultiPass(
      "fast, modern UI, maintainable code",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.points.map((point) => point.value)).toEqual([
        "fast, modern UI",
        "maintainable code",
      ]);
    }
  });

  it("does not treat a number embedded in a larger number as duplicate-value containment", () => {
    const result = mergePassPoints([
      {
        ok: true,
        points: [
          { decision: "pages", value: "2 pages", suggested_label: "confirmed", quotes: ["2 pages"], note: "" },
          { decision: "pages", value: "12 pages", suggested_label: "confirmed", quotes: ["12 pages"], note: "" },
        ],
      },
    ]);

    expect(result.map((point) => point.value)).toEqual(["2 pages", "12 pages"]);
  });

  it("does not merge apostrophe negation with the positive value it contains", () => {
    const result = mergePassPoints([
      {
        ok: true,
        points: [
          { decision: "features", value: "Don't need a mobile app", suggested_label: "unclear", quotes: ["don't need a mobile app"], note: "" },
          { decision: "features", value: "mobile app", suggested_label: "confirmed", quotes: ["mobile app"], note: "" },
        ],
      },
    ]);

    expect(result.map((point) => point.value)).toEqual([
      "Don't need a mobile app",
      "mobile app",
    ]);
  });

  it("keeps one point when both passes report the same decision and value with overlapping quotes (R17 'builds trust')", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeOpenAIResponse({
          points: [
            {
              decision: "features",
              value: "builds trust",
              suggested_label: "confirmed",
              quotes: ["builds trust"],
              note: "",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        makeOpenAIResponse({
          points: [
            {
              decision: "features",
              value: "builds trust",
              suggested_label: "confirmed",
              quotes: ["clearly communicates our brand, builds trust"],
              note: "",
            },
          ],
        }),
      );

    const result = await callOpenAIMultiPass(
      "clearly communicates our brand, builds trust",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result).toEqual({
      ok: true,
      points: [
        {
          decision: "features",
          value: "builds trust",
          suggested_label: "confirmed",
          quotes: ["builds trust", "clearly communicates our brand, builds trust"],
          note: "",
        },
      ],
    });
  });

  it("does not dedupe points with different decisions or empty quotes", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeOpenAIResponse({
          points: [
            {
              decision: "features",
              value: "contact form",
              suggested_label: "confirmed",
              quotes: [],
              note: "",
            },
            {
              decision: "pages",
              value: "5",
              suggested_label: "confirmed",
              quotes: ["5 pages"],
              note: "",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        makeOpenAIResponse({
          points: [
            {
              decision: "features",
              value: "login",
              suggested_label: "confirmed",
              quotes: ["user login"],
              note: "",
            },
            {
              decision: "deliverable",
              value: "5",
              suggested_label: "confirmed",
              quotes: ["5 pages"],
              note: "",
            },
          ],
        }),
      );

    const result = await callOpenAIMultiPass(
      "5 pages with user login",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.points).toHaveLength(4);
    }
  });

  it("returns ok: true with pass 2 points when pass 1 fails and pass 2 succeeds", async () => {
    const pass2Point = {
      decision: "platform",
      value: "mobile app",
      suggested_label: "confirmed",
      quotes: ["No need for a mobile app."],
      note: "",
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(`Error leaking ${TEST_API_KEY}`, { status: 401 }),
      )
      .mockResolvedValueOnce(makeOpenAIResponse({ points: [pass2Point] }));

    const result = await callOpenAIMultiPass(
      "No need for a mobile app.",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    // One of the two passes failed, so the result says the analysis is partial.
    expect(result).toEqual({
      ok: true,
      points: [pass2Point],
      passesOk: 1,
      passesTotal: 2,
    });
  });

  it("gives each pass its own 20s timeout so one pass timing out does not fail another", async () => {
    vi.useFakeTimers();

    const pass2Point = {
      decision: "pages",
      value: "4",
      suggested_label: "confirmed",
      quotes: ["4 pages"],
      note: "",
    };

    let callCount = 0;
    const fetchMock = vi.fn<typeof fetch>((_url, init) => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const abortError = new Error(`Aborted ${TEST_API_KEY}`);
            abortError.name = "AbortError";
            reject(abortError);
          });
        });
      }
      return Promise.resolve(makeOpenAIResponse({ points: [pass2Point] }));
    });

    const promise = callOpenAIMultiPass(
      "4 pages",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    await vi.advanceTimersByTimeAsync(20_000);
    const result = await promise;
    expect(result).toEqual({
      ok: true,
      points: [pass2Point],
      passesOk: 1,
      passesTotal: 2,
    });
  });

  it("reports no pass counts when both passes succeed", async () => {
    vi.stubEnv("OPENAI_PASSES", "");
    const point = {
      decision: "pages",
      value: "4",
      suggested_label: "confirmed",
      quotes: ["4 pages"],
      note: "",
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(() =>
        Promise.resolve(makeOpenAIResponse({ points: [point] })),
      );

    const result = await callOpenAIMultiPass(
      "4 pages",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result).toMatchObject({ ok: true });
    expect(result).not.toHaveProperty("passesOk");
  });

  it("returns ok: false without leaking the API key when all passes fail", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(`Unauthorized ${TEST_API_KEY}`, { status: 401 }),
      )
      .mockRejectedValueOnce(new Error(`Network error Bearer ${TEST_API_KEY}`));

    const result = await callOpenAIMultiPass(
      "Build a website",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("AI service error (401).");
      expect(JSON.stringify(result)).not.toContain(TEST_API_KEY);
    }
  });

  it("respects OPENAI_PASSES=1, OPENAI_PASSES=3, invalid values -> 2, and clamping [1, 3]", async () => {
    const makeMock = () =>
      vi.fn<typeof fetch>(() =>
        Promise.resolve(makeOpenAIResponse({ points: [] })),
      );

    const oneFetch = makeMock();
    await callOpenAIMultiPass(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini", passes: "1" },
      oneFetch,
    );
    expect(oneFetch).toHaveBeenCalledTimes(1);

    const threeFetch = makeMock();
    await callOpenAIMultiPass(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini", passes: "3" },
      threeFetch,
    );
    expect(threeFetch).toHaveBeenCalledTimes(3);
    const pass3System = (
      JSON.parse(String(threeFetch.mock.calls[2]?.[1]?.body)) as {
        messages: Array<{ role: string; content: string }>;
      }
    ).messages[0]?.content;
    expect(pass3System).toContain(PASS_3_RECALL_PROMPT);

    for (const invalid of ["invalid", "1.5", "", "NaN"]) {
      vi.stubEnv("OPENAI_PASSES", invalid);
      const invalidFetch = makeMock();
      await callOpenAIMultiPass(
        "Build a site",
        { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
        invalidFetch,
      );
      expect(invalidFetch, `passes=${invalid}`).toHaveBeenCalledTimes(2);
    }

    const minClampFetch = makeMock();
    await callOpenAIMultiPass(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini", passes: "0" },
      minClampFetch,
    );
    expect(minClampFetch).toHaveBeenCalledTimes(1);

    const maxClampFetch = makeMock();
    await callOpenAIMultiPass(
      "Build a site",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini", passes: "5" },
      maxClampFetch,
    );
    expect(maxClampFetch).toHaveBeenCalledTimes(3);
  });

  it("caps merged points at 40", async () => {
    const pass1 = Array.from({ length: 25 }, (_, i) => ({
      decision: "features",
      value: `feature p1 [${i}]`,
      suggested_label: "confirmed",
      quotes: [`[feature p1 ${i}]`],
      note: "",
    }));
    const pass2 = Array.from({ length: 25 }, (_, i) => ({
      decision: "features",
      value: `feature p2 [${i}]`,
      suggested_label: "confirmed",
      quotes: [`[feature p2 ${i}]`],
      note: "",
    }));

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeOpenAIResponse({ points: pass1 }))
      .mockResolvedValueOnce(makeOpenAIResponse({ points: pass2 }));

    const result = await callOpenAIMultiPass(
      "Many features",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.points).toHaveLength(40);
      expect(result.points[0]?.value).toBe("feature p1 [0]");
      expect(result.points[39]?.value).toBe("feature p2 [14]");
    }
  });

  it("drops unknown decision keys, caps note length to 200 chars, and ignores out-of-range temperature", async () => {
    vi.stubEnv("OPENAI_TEMPERATURE", "5");

    const longNote = "n".repeat(350);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeOpenAIResponse({
        points: [
          {
            decision: "invented_decision",
            value: "something",
            suggested_label: "confirmed",
            quotes: ["something"],
            note: "",
          },
          {
            decision: "budget",
            value: "$500",
            suggested_label: "unclear",
            quotes: ["around $500"],
            note: `  ${longNote}  `,
          },
        ],
      }),
    );

    const result = await callOpenAI(
      "around $500",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result).toEqual({
      ok: true,
      points: [
        {
          decision: "budget",
          value: "$500",
          suggested_label: "unclear",
          quotes: ["around $500"],
          note: "n".repeat(200),
        },
      ],
    });

    const sentBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
    expect(sentBody).not.toHaveProperty("temperature");
  });
});
