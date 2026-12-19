import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../api/analyse.js";
import { callOpenAI, callOpenAIMultiPass } from "../api/_lib/openai.js";
import { runPipeline } from "../src/pipeline.js";

function createMockReq(options: {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  remoteAddress?: string;
}): VercelRequest {
  return {
    method: options.method ?? "POST",
    body: options.body,
    headers: options.headers ?? {},
    socket: { remoteAddress: options.remoteAddress ?? "198.51.100.1" },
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

const SECRET_KEY = "sk-qa-super-secret-key-do-not-leak-98765";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("api/analyse handler adversarial QA", () => {
  it("returns 405 with Allow: POST for GET and other non-POST methods", async () => {
    for (const method of ["GET", "PUT", "DELETE", "PATCH", "OPTIONS"]) {
      const req = createMockReq({ method });
      const mock = createMockRes();
      await handler(req, mock.res);
      expect(mock.getStatus()).toBe(405);
      expect(mock.getHeader("allow")).toBe("POST");
      expect(mock.getJson()).toEqual({ ok: false, error: "Method not allowed." });
    }
  });

  it("returns 400 on empty, whitespace, missing, non-string, malformed JSON, and >6000 char requests", async () => {
    const badBodies: unknown[] = [
      undefined,
      null,
      "",
      "{not-json",
      "[]",
      [],
      {},
      { request: "" },
      { request: "   \n\t  " },
      { request: 12345 },
      { request: null },
      { request: ["hello"] },
      { request: "x".repeat(6001) },
      JSON.stringify({ request: "y".repeat(6001) }),
    ];

    for (const body of badBodies) {
      const req = createMockReq({
        method: "POST",
        body,
        headers: { "x-forwarded-for": "198.51.100.2" },
      });
      const mock = createMockRes();
      await handler(req, mock.res);
      expect(mock.getStatus()).toBe(400);
      expect(mock.getJson()).toMatchObject({ ok: false });
    }
  });

  it("accepts exact 6000-char boundary request", async () => {
    vi.stubEnv("OPENAI_API_KEY", SECRET_KEY);
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ points: [] }) } }],
          }),
          { status: 200 },
        ),
      ),
    );

    const req = createMockReq({
      method: "POST",
      body: { request: "a".repeat(6000) },
      headers: { "x-forwarded-for": "198.51.100.3" },
    });
    const mock = createMockRes();
    await handler(req, mock.res);
    expect(mock.getStatus()).toBe(200);
    // Only one fixture Response is used, so the second pass fails: a partial analysis (1 of 2).
    expect(mock.getJson()).toEqual({
      ok: true,
      points: [],
      passesOk: 1,
      passesTotal: 2,
    });
  });

  it("enforces 429 with Retry-After after 15 requests per IP and isolates different IPs", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");

    const ipA = "198.51.100.40";
    for (let i = 0; i < 15; i += 1) {
      const req = createMockReq({
        body: { request: `Need a site ${i}` },
        headers: { "x-forwarded-for": ipA },
      });
      const mock = createMockRes();
      await handler(req, mock.res);
      expect(mock.getStatus()).toBe(200);
    }

    const blockedReq = createMockReq({
      body: { request: "16th request" },
      headers: { "x-forwarded-for": ipA },
    });
    const blockedMock = createMockRes();
    await handler(blockedReq, blockedMock.res);
    expect(blockedMock.getStatus()).toBe(429);
    expect(Number(blockedMock.getHeader("retry-after"))).toBeGreaterThan(0);

    // Different IP should still succeed
    const otherReq = createMockReq({
      body: { request: "Separate IP request" },
      headers: { "x-forwarded-for": "198.51.100.41" },
    });
    const otherMock = createMockRes();
    await handler(otherReq, otherMock.res);
    expect(otherMock.getStatus()).toBe(200);
  });

  it("ok:false path never returns a 5xx and never leaks OPENAI_API_KEY in any response body", async () => {
    const scenarios: Array<{
      name: string;
      apiKey?: string;
      model?: string;
      fetchImpl?: typeof fetch;
    }> = [
      { name: "missing key", apiKey: "", model: "gpt-4o-mini" },
      { name: "missing model", apiKey: SECRET_KEY, model: "" },
      {
        name: "openai 401 echoing key",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
          new Response(
            JSON.stringify({ error: { message: `Invalid key ${SECRET_KEY}` } }),
            { status: 401 },
          ),
        ),
      },
      {
        name: "openai 500",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi
          .fn<typeof fetch>()
          .mockResolvedValue(new Response(`Crash ${SECRET_KEY}`, { status: 500 })),
      },
      {
        name: "openai 503",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi
          .fn<typeof fetch>()
          .mockResolvedValue(new Response("Unavailable", { status: 503 })),
      },
      {
        name: "fetch rejects with Error containing key",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi
          .fn<typeof fetch>()
          .mockRejectedValue(new Error(`Network fail Bearer ${SECRET_KEY}`)),
      },
      {
        name: "fetch rejects with AbortError",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(
          Object.assign(new Error("aborted"), { name: "AbortError" }),
        ),
      },
      {
        name: "invalid response json",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi
          .fn<typeof fetch>()
          .mockResolvedValue(new Response("not-json", { status: 200 })),
      },
      {
        name: "empty choices",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi
          .fn<typeof fetch>()
          .mockResolvedValue(
            new Response(JSON.stringify({ choices: [] }), { status: 200 }),
          ),
      },
      {
        name: "refusal",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
          new Response(
            JSON.stringify({
              choices: [{ message: { refusal: "Refused" } }],
            }),
            { status: 200 },
          ),
        ),
      },
      {
        name: "invalid JSON content",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: "{bad" } }],
            }),
            { status: 200 },
          ),
        ),
      },
      {
        name: "wrong shape content",
        apiKey: SECRET_KEY,
        model: "gpt-4o-mini",
        fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify({ other: 1 }) } }],
            }),
            { status: 200 },
          ),
        ),
      },
    ];

    for (let i = 0; i < scenarios.length; i += 1) {
      const scenario = scenarios[i];
      vi.stubEnv("OPENAI_API_KEY", scenario.apiKey ?? "");
      vi.stubEnv("OPENAI_MODEL", scenario.model ?? "");
      if (scenario.fetchImpl) {
        vi.stubGlobal("fetch", scenario.fetchImpl);
      }

      const req = createMockReq({
        method: "POST",
        body: { request: "Need a 4 page site." },
        headers: { "x-forwarded-for": `198.51.100.${100 + i}` },
      });
      const mock = createMockRes();
      await handler(req, mock.res);

      expect(mock.getStatus(), scenario.name).toBeLessThan(500);
      expect(mock.getStatus(), scenario.name).toBe(200);
      const serialized = JSON.stringify(mock.getJson());
      expect(mock.getJson(), scenario.name).toMatchObject({ ok: false });
      expect(serialized, scenario.name).not.toContain(SECRET_KEY);
    }
  });

  it("never logs request text to console in any code path", async () => {
    const spies = [
      vi.spyOn(console, "log").mockImplementation(() => {}),
      vi.spyOn(console, "info").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
      vi.spyOn(console, "error").mockImplementation(() => {}),
      vi.spyOn(console, "debug").mockImplementation(() => {}),
    ];

    const secretRequestText =
      "CONFIDENTIAL_CLIENT_REQUEST_TOKEN_774422 Need a 5 page site.";

    vi.stubEnv("OPENAI_API_KEY", SECRET_KEY);
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    points: [
                      {
                        decision: "pages",
                        value: "5",
                        suggested_label: "confirmed",
                        quotes: ["5 page"],
                        note: "",
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    // 1. Success path
    const okReq = createMockReq({
      body: { request: secretRequestText },
      headers: { "x-forwarded-for": "198.51.100.200" },
    });
    await handler(okReq, createMockRes().res);

    // 2. Oversized 400 path
    const longReq = createMockReq({
      body: { request: `${secretRequestText}${"x".repeat(6000)}` },
      headers: { "x-forwarded-for": "198.51.100.201" },
    });
    await handler(longReq, createMockRes().res);

    // 3. Error fallback path
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue(new Error("boom")),
    );
    const errReq = createMockReq({
      body: { request: secretRequestText },
      headers: { "x-forwarded-for": "198.51.100.202" },
    });
    await handler(errReq, createMockRes().res);

    for (const spy of spies) {
      for (const call of spy.mock.calls) {
        const joined = call.map((arg) => String(arg)).join(" ");
        expect(joined).not.toContain(secretRequestText);
        expect(joined).not.toContain("CONFIDENTIAL_CLIENT_REQUEST_TOKEN_774422");
        expect(joined).not.toContain(SECRET_KEY);
      }
    }
  });

  it("callOpenAI sends strict json_schema and filters malformed points safely", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  points: [
                    {
                      decision: "pages",
                      value: "4",
                      suggested_label: "confirmed",
                      quotes: ["4 pages"],
                      note: "",
                    },
                    { decision: "", value: "bad", quotes: ["x"] },
                    { decision: "budget", value: "1000", quotes: [123] },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const res = await callOpenAI(
      "Need 4 pages",
      { apiKey: SECRET_KEY, model: "gpt-4o-mini", temperature: "0.2" },
      fetchMock,
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.points).toHaveLength(1);
    }

    const [, init] = fetchMock.mock.calls[0];
    const parsedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(parsedBody.temperature).toBe(0.2);
    expect(parsedBody.response_format).toMatchObject({
      type: "json_schema",
      json_schema: { strict: true },
    });
  });

  it("sends prompt rules forbidding negation/hedge words in value and requiring quote-derived wording", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ points: [] }) } }],
        }),
        { status: 200 },
      ),
    );

    await callOpenAI(
      "No need for a mobile app. Text and photos I will send.",
      { apiKey: SECRET_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    const [, init] = fetchMock.mock.calls[0];
    const parsedBody = JSON.parse(String(init?.body)) as {
      messages: Array<{ role: string; content: string }>;
    };
    const systemMessage = parsedBody.messages.find((m) => m.role === "system")?.content ?? "";

    expect(systemMessage).toContain("NEVER contain a negation or hedge word");
    expect(systemMessage).toContain("Build value ONLY from words that appear in its quote(s)");
    expect(systemMessage).toContain('subjects like "client"');
  });

  it("pipeline excludes 'no mobile app', confirms stemmed/filler-stripped values, and blocks invented words", () => {
    const request =
      "Website for bakery, something modern and simple, a way for people to order cakes. No need for a mobile app. Text and photos I will send.";
    const result = runPipeline(request, {
      ok: true,
      points: [
        {
          decision: "platform",
          value: "no mobile app",
          suggested_label: "confirmed",
          quotes: ["No need for a mobile app."],
        },
        {
          decision: "features",
          value: "cake ordering",
          suggested_label: "confirmed",
          quotes: ["a way for people to order cakes"],
        },
        {
          decision: "content_provider",
          value: "client provides text and photos",
          suggested_label: "confirmed",
          quotes: ["Text and photos I will send."],
        },
        {
          decision: "pages",
          value: "4 pages",
          suggested_label: "confirmed",
          quotes: ["something modern and simple"],
        },
        {
          decision: "features",
          value: "cake delivery",
          suggested_label: "confirmed",
          quotes: ["a way for people to order cakes"],
        },
      ],
    });

    const [mobile, cakes, content, pages, delivery] = result.verified.points;
    expect(mobile).toMatchObject({
      value: "mobile app",
      label: "confirmed",
      subLabel: "excluded",
    });
    expect(cakes).toMatchObject({ value: "cake ordering", label: "confirmed" });
    expect(content).toMatchObject({
      value: "client provides text and photos",
      label: "confirmed",
    });
    expect(pages).toMatchObject({
      value: "4 pages",
      label: "unclear",
      reason: "value goes beyond the quote",
    });
    expect(delivery).toMatchObject({
      value: "cake delivery",
      label: "unclear",
      reason: "value goes beyond the quote",
    });
  });
});

describe("callOpenAIMultiPass QA", () => {
  function makeJsonResponse(points: unknown[], status = 200): Response {
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ points }) } }],
      }),
      { status },
    );
  }

  it("merges union across 2 successful passes, removes duplicates, and enforces strict schema without temperature", async () => {
    vi.stubEnv("OPENAI_TEMPERATURE", "");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeJsonResponse([
          {
            decision: "deliverable",
            value: "bakery site",
            suggested_label: "confirmed",
            quotes: ["bakery site"],
            note: "",
          },
          {
            decision: "platform",
            value: "mobile app",
            suggested_label: "confirmed",
            quotes: ["No need for a mobile app."],
            note: "",
          },
        ]),
      )
      .mockResolvedValueOnce(
        makeJsonResponse([
          {
            decision: "platform",
            value: "no mobile app",
            suggested_label: "confirmed",
            quotes: ["no need for a mobile app."],
            note: "",
          },
          {
            decision: "budget",
            value: "25000",
            suggested_label: "confirmed",
            quotes: ["budget 25000"],
            note: "",
          },
        ]),
      );

    const res = await callOpenAIMultiPass(
      "Need a bakery site, budget 25000. No need for a mobile app.",
      { apiKey: SECRET_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res).toEqual({
      ok: true,
      points: [
        {
          decision: "deliverable",
          value: "bakery site",
          suggested_label: "confirmed",
          quotes: ["bakery site"],
          note: "",
        },
        {
          decision: "platform",
          value: "mobile app",
          suggested_label: "confirmed",
          quotes: ["No need for a mobile app."],
          note: "",
        },
        {
          decision: "platform",
          value: "no mobile app",
          suggested_label: "confirmed",
          quotes: ["no need for a mobile app."],
          note: "",
        },
        {
          decision: "budget",
          value: "25000",
          suggested_label: "confirmed",
          quotes: ["budget 25000"],
          note: "",
        },
      ],
    });

    for (const [, init] of fetchMock.mock.calls) {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body).not.toHaveProperty("temperature");
      expect(body.response_format).toMatchObject({
        type: "json_schema",
        json_schema: { strict: true },
      });
    }
  });

  it("returns ok: true with pass 2 points when pass 1 fails, and ok: false without key leak when all fail", async () => {
    const partialFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error(`fail ${SECRET_KEY}`))
      .mockResolvedValueOnce(
        makeJsonResponse([
          {
            decision: "deadline",
            value: "15 Jan",
            suggested_label: "confirmed",
            quotes: ["by 15 Jan"],
            note: "",
          },
        ]),
      );

    const partialRes = await callOpenAIMultiPass(
      "Launch by 15 Jan",
      { apiKey: SECRET_KEY, model: "gpt-4o-mini" },
      partialFetch,
    );
    expect(partialRes).toEqual({
      ok: true,
      passesOk: 1,
      passesTotal: 2,
      points: [
        {
          decision: "deadline",
          value: "15 Jan",
          suggested_label: "confirmed",
          quotes: ["by 15 Jan"],
          note: "",
        },
      ],
    });

    const allFailFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(`Err ${SECRET_KEY}`, { status: 401 }))
      .mockRejectedValueOnce(new Error(`Bearer ${SECRET_KEY}`));

    const allFailRes = await callOpenAIMultiPass(
      "Launch by 15 Jan",
      { apiKey: SECRET_KEY, model: "gpt-4o-mini" },
      allFailFetch,
    );
    expect(allFailRes.ok).toBe(false);
    expect(JSON.stringify(allFailRes)).not.toContain(SECRET_KEY);
  });

  it("runs 1 fetch when OPENAI_PASSES=1 and 2 fetches when OPENAI_PASSES is invalid", async () => {
    const oneFetch = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(makeJsonResponse([])));
    vi.stubEnv("OPENAI_PASSES", "1");
    await callOpenAIMultiPass(
      "Need 4 pages",
      { apiKey: SECRET_KEY, model: "gpt-4o-mini" },
      oneFetch,
    );
    expect(oneFetch).toHaveBeenCalledTimes(1);

    const invalidFetch = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(makeJsonResponse([])));
    vi.stubEnv("OPENAI_PASSES", "not-a-number");
    await callOpenAIMultiPass(
      "Need 4 pages",
      { apiKey: SECRET_KEY, model: "gpt-4o-mini" },
      invalidFetch,
    );
    expect(invalidFetch).toHaveBeenCalledTimes(2);
  });
});
