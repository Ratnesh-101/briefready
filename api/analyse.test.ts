import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "./analyse.js";

function createMockReq(options: {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}): VercelRequest {
  return {
    method: options.method ?? "POST",
    body: options.body,
    headers: options.headers ?? {},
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
});

describe("POST /api/analyse", () => {
  it("rejects non-POST methods with 405", async () => {
    const req = createMockReq({ method: "GET" });
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(405);
    expect(mock.getJson()).toEqual({ ok: false, error: "Method not allowed." });
  });

  it("rejects empty or oversized requests with 400", async () => {
    const emptyReq = createMockReq({ body: { request: "   " } });
    const emptyMock = createMockRes();
    await handler(emptyReq, emptyMock.res);
    expect(emptyMock.getStatus()).toBe(400);

    const longReq = createMockReq({ body: { request: "a".repeat(6001) } });
    const longMock = createMockRes();
    await handler(longReq, longMock.res);
    expect(longMock.getStatus()).toBe(400);
  });

  it("returns 200 with points on OpenAI success", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-handler-key");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  points: [
                    {
                      decision: "budget",
                      value: "$2000",
                      suggested_label: "confirmed",
                      quotes: ["budget is $2000"],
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
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = createMockReq({
      body: { request: "Our budget is $2000." },
      headers: { "x-forwarded-for": "192.0.2.50, 10.0.0.1" },
    });
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(200);
    expect(mock.getJson()).toEqual({
      ok: true,
      points: [
        {
          decision: "budget",
          value: "$2000",
          suggested_label: "confirmed",
          quotes: ["budget is $2000"],
          note: "",
        },
      ],
    });
  });

  it("returns 200 with ok: false on AI failure so frontend falls back", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");

    const req = createMockReq({
      body: { request: "Need a brochure site." },
      headers: { "x-forwarded-for": "192.0.2.51" },
    });
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(200);
    expect(mock.getJson()).toMatchObject({ ok: false });
  });

  it("returns 429 with Retry-After after 15 requests from the same x-forwarded-for IP", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");

    const ip = "192.0.2.99";
    for (let i = 0; i < 15; i += 1) {
      const req = createMockReq({
        body: { request: "Need a site." },
        headers: { "x-forwarded-for": `${ip}, 10.0.0.2` },
      });
      const mock = createMockRes();
      await handler(req, mock.res);
      expect(mock.getStatus()).toBe(200);
    }

    const blockedReq = createMockReq({
      body: { request: "Need a site." },
      headers: { "x-forwarded-for": `${ip}, 10.0.0.2` },
    });
    const blockedMock = createMockRes();
    await handler(blockedReq, blockedMock.res);

    expect(blockedMock.getStatus()).toBe(429);
    expect(Number(blockedMock.getHeader("retry-after"))).toBeGreaterThan(0);
  });

  it("blocks with 429 when Upstash reports count over 15 and fails open on 500", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-handler-token");

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 16 }, { result: 1 }]), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(new Response("Server error", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    const blockedReq = createMockReq({
      body: { request: "Need a site." },
      headers: { "x-forwarded-for": "192.0.2.100" },
    });
    const blockedMock = createMockRes();
    await handler(blockedReq, blockedMock.res);
    expect(blockedMock.getStatus()).toBe(429);
    expect(Number(blockedMock.getHeader("retry-after"))).toBeGreaterThan(0);

    const failOpenReq = createMockReq({
      body: { request: "Need a site." },
      headers: { "x-forwarded-for": "192.0.2.101" },
    });
    const failOpenMock = createMockRes();
    await handler(failOpenReq, failOpenMock.res);
    expect(failOpenMock.getStatus()).toBe(200);
  });

  it("calls multi-pass extraction, merges points, and counts one rate-limit request per call", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-multipass-handler");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");
    vi.stubEnv("OPENAI_PASSES", "2");

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(() => {
      const callIndex = fetchMock.mock.calls.length;
      const points =
        callIndex % 2 === 1
          ? [
              {
                decision: "budget",
                value: "$2000",
                suggested_label: "confirmed",
                quotes: ["budget is $2000"],
                note: "",
              },
            ]
          : [
              {
                decision: "platform",
                value: "mobile app",
                suggested_label: "confirmed",
                quotes: ["No need for a mobile app."],
                note: "",
              },
            ];
      return Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ points }) } }],
          }),
          { status: 200 },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const ip = "192.0.2.150";
    for (let i = 0; i < 15; i += 1) {
      const req = createMockReq({
        body: { request: "Our budget is $2000. No need for a mobile app." },
        headers: { "x-forwarded-for": ip },
      });
      const mock = createMockRes();
      await handler(req, mock.res);
      expect(mock.getStatus()).toBe(200);
      if (i === 0) {
        expect(mock.getJson()).toEqual({
          ok: true,
          points: [
            {
              decision: "budget",
              value: "$2000",
              suggested_label: "confirmed",
              quotes: ["budget is $2000"],
              note: "",
            },
            {
              decision: "platform",
              value: "mobile app",
              suggested_label: "confirmed",
              quotes: ["No need for a mobile app."],
              note: "",
            },
          ],
        });
      }
    }

    // 15 handler calls * 2 passes each = 30 upstream fetches, yet 15th succeeded and 16th is rate-limited.
    expect(fetchMock).toHaveBeenCalledTimes(30);

    const blockedReq = createMockReq({
      body: { request: "16th call" },
      headers: { "x-forwarded-for": ip },
    });
    const blockedMock = createMockRes();
    await handler(blockedReq, blockedMock.res);
    expect(blockedMock.getStatus()).toBe(429);
  });
});
