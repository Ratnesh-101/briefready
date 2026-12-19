import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterEach, describe, expect, it, vi } from "vitest";
import analyseHandler from "./analyse.js";
import handler, {
  MAX_OPTIONS_PER_QUESTION,
  MAX_QUESTIONS,
  MAX_REPLY_CHARS,
  callOpenAIParseReply,
} from "./parse-reply.js";
import { REPLY_START_DELIMITER, type ReplyQuestion } from "./_lib/replyPrompt.js";
import { REPLY_SCHEMA } from "./_lib/replySchema.js";

const SAMPLE_QUESTIONS: ReplyQuestion[] = [
  {
    decision: "pages",
    text: "How many pages?",
    options: [
      { letter: "a", label: "1–2" },
      { letter: "b", label: "3–5" },
      { letter: "c", label: "6–8" },
    ],
  },
  {
    decision: "payment_terms",
    text: "How would you like to pay?",
    options: [
      { letter: "a", label: "50% advance, 50% on delivery" },
      { letter: "b", label: "100% on delivery" },
      { letter: "c", label: "Milestones" },
    ],
  },
  {
    decision: "deadline",
    text: "What date do you need it by?",
    options: [],
  },
];

function createMockReq(options: {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}): VercelRequest {
  return {
    method: options.method ?? "POST",
    body: options.body,
    headers: options.headers ?? {},
    socket: { remoteAddress: "203.0.113.200" },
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
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/parse-reply", () => {
  it("disables gpt-6-luna reasoning when a custom temperature is sent", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ proposals: [] }) } }],
        }),
        { status: 200 },
      ),
    );

    await callOpenAIParseReply(
      "The client says the budget is 15k.",
      SAMPLE_QUESTIONS,
      {
        apiKey: "test-key",
        model: "gpt-6-luna",
        temperature: "0",
      },
      fetchMock,
    );

    const [, init] = fetchMock.mock.calls[0];
    const sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(sentBody.temperature).toBe(0);
    expect(sentBody.reasoning_effort).toBe("none");
  });

  it("sets Cache-Control: no-store and rejects non-POST methods with 405", async () => {
    const req = createMockReq({
      method: "GET",
      headers: { "x-real-ip": "203.0.113.201" },
    });
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(405);
    expect(mock.getHeader("allow")).toBe("POST");
    expect(mock.getHeader("cache-control")).toBe("no-store");
    expect(mock.getJson()).toEqual({ ok: false, error: "Method not allowed." });
  });

  it("rejects non-JSON Content-Type with 415 while allowing missing header", async () => {
    const textPlainMock = createMockRes();
    await handler(
      createMockReq({
        body: JSON.stringify({ reply: "3-5 pages", questions: SAMPLE_QUESTIONS }),
        headers: {
          "content-type": "text/plain",
          "x-real-ip": "203.0.113.202",
        },
      }),
      textPlainMock.res,
    );
    expect(textPlainMock.getStatus()).toBe(415);
    expect(textPlainMock.getHeader("cache-control")).toBe("no-store");

    const formMock = createMockRes();
    await handler(
      createMockReq({
        body: { reply: "3-5 pages", questions: SAMPLE_QUESTIONS },
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "x-real-ip": "203.0.113.203",
        },
      }),
      formMock.res,
    );
    expect(formMock.getStatus()).toBe(415);

    const missingCtMock = createMockRes();
    await handler(
      createMockReq({
        body: JSON.stringify({ reply: "3-5 pages", questions: SAMPLE_QUESTIONS }),
        headers: { "x-real-ip": "203.0.113.204" },
      }),
      missingCtMock.res,
    );
    expect(missingCtMock.getStatus()).not.toBe(415);
  });

  it("rejects oversized raw bodies (> MAX_RAW_BODY_CHARS) with 413", async () => {
    const mock = createMockRes();
    await handler(
      createMockReq({
        body: "x".repeat(16_385),
        headers: {
          "content-type": "application/json",
          "x-real-ip": "203.0.113.205",
        },
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(413);
    expect(mock.getHeader("cache-control")).toBe("no-store");
    expect(mock.getJson()).toMatchObject({ ok: false });
  });

  it("rejects empty/oversized reply, Buffer bodies, and invalid questions arrays with 400", async () => {
    const emptyReplyMock = createMockRes();
    await handler(
      createMockReq({
        body: { reply: "   ", questions: SAMPLE_QUESTIONS },
        headers: { "x-real-ip": "203.0.113.206" },
      }),
      emptyReplyMock.res,
    );
    expect(emptyReplyMock.getStatus()).toBe(400);

    const longReplyMock = createMockRes();
    await handler(
      createMockReq({
        body: {
          reply: "a".repeat(MAX_REPLY_CHARS + 1),
          questions: SAMPLE_QUESTIONS,
        },
        headers: { "x-real-ip": "203.0.113.207" },
      }),
      longReplyMock.res,
    );
    expect(longReplyMock.getStatus()).toBe(400);

    const emptyQuestionsMock = createMockRes();
    await handler(
      createMockReq({
        body: { reply: "3-5 pages", questions: [] },
        headers: { "x-real-ip": "203.0.113.208" },
      }),
      emptyQuestionsMock.res,
    );
    expect(emptyQuestionsMock.getStatus()).toBe(400);

    const tooManyQuestionsMock = createMockRes();
    await handler(
      createMockReq({
        body: {
          reply: "3-5 pages",
          questions: Array.from({ length: MAX_QUESTIONS + 1 }, () => SAMPLE_QUESTIONS[0]),
        },
        headers: { "x-real-ip": "203.0.113.209" },
      }),
      tooManyQuestionsMock.res,
    );
    expect(tooManyQuestionsMock.getStatus()).toBe(400);

    const invalidQuestionShapeMock = createMockRes();
    await handler(
      createMockReq({
        body: {
          reply: "3-5 pages",
          questions: [
            {
              decision: "pages",
              text: "How many?",
              options: Array.from({ length: MAX_OPTIONS_PER_QUESTION + 1 }, (_, i) => ({
                letter: String.fromCharCode(97 + i),
                label: `Opt ${i}`,
              })),
            },
          ],
        },
        headers: { "x-real-ip": "203.0.113.210" },
      }),
      invalidQuestionShapeMock.res,
    );
    expect(invalidQuestionShapeMock.getStatus()).toBe(400);

    const bufferMock = createMockRes();
    await handler(
      createMockReq({
        body: Buffer.from(
          JSON.stringify({ reply: "3-5 pages", questions: SAMPLE_QUESTIONS }),
        ),
        headers: { "x-real-ip": "203.0.113.211" },
      }),
      bufferMock.res,
    );
    expect(bufferMock.getStatus()).toBe(400);
    expect(bufferMock.getHeader("cache-control")).toBe("no-store");
  });

  it("shares the 15-request checkRateAsync bucket with /api/analyse and returns 429 + Retry-After", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");

    const sharedIp = "203.0.113.212";
    for (let i = 0; i < 10; i += 1) {
      const analyseMock = createMockRes();
      await analyseHandler(
        createMockReq({
          body: { request: "Need a site." },
          headers: { "x-real-ip": sharedIp },
        }),
        analyseMock.res,
      );
      expect(analyseMock.getStatus()).toBe(200);
    }

    for (let i = 0; i < 5; i += 1) {
      const replyMock = createMockRes();
      await handler(
        createMockReq({
          body: { reply: "3-5 pages", questions: SAMPLE_QUESTIONS },
          headers: { "x-real-ip": sharedIp },
        }),
        replyMock.res,
      );
      expect(replyMock.getStatus()).toBe(200);
    }

    const blockedMock = createMockRes();
    await handler(
      createMockReq({
        body: { reply: "3-5 pages", questions: SAMPLE_QUESTIONS },
        headers: { "x-real-ip": sharedIp },
      }),
      blockedMock.res,
    );
    expect(blockedMock.getStatus()).toBe(429);
    expect(Number(blockedMock.getHeader("retry-after"))).toBeGreaterThan(0);
    expect(blockedMock.getJson()).toEqual({ ok: false, error: "Too many requests." });
  });

  it("uses Upstash checkRateAsync and returns 429 + Retry-After when over limit", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-parse-reply-token");

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 16 }, { result: 1 }]), {
          status: 200,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const mock = createMockRes();
    await handler(
      createMockReq({
        body: { reply: "3-5 pages", questions: SAMPLE_QUESTIONS },
        headers: { "x-real-ip": "203.0.113.213" },
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(429);
    expect(Number(mock.getHeader("retry-after"))).toBeGreaterThan(0);
    expect(mock.getJson()).toEqual({ ok: false, error: "Too many requests." });
  });

  it("calls OpenAI single-pass with strict REPLY_SCHEMA, passes masked text unchanged, and returns proposals", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-parse-reply");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");
    vi.stubEnv("OPENAI_TEMPERATURE", "");

    const maskedReply =
      "3-5 pages, payment delivery pe hi, 15 Jan tak. Call [phone], budget 15000.";
    const expectedProposals = [
      {
        questionNumber: 1,
        option: "b",
        value: "3–5",
        quote: "3-5 pages",
      },
      {
        questionNumber: 2,
        option: "b",
        value: "100% on delivery",
        quote: "payment delivery pe hi",
      },
      {
        questionNumber: 3,
        option: "",
        value: "15 Jan",
        quote: "15 Jan tak",
      },
    ];

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  proposals: [
                    ...expectedProposals,
                    { questionNumber: 0, option: "a", value: "bad", quote: "bad" },
                    { questionNumber: 1, option: "a", value: "x", quote: "   " },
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

    const mock = createMockRes();
    await handler(
      createMockReq({
        body: { reply: maskedReply, questions: SAMPLE_QUESTIONS },
        headers: {
          "content-type": "application/json; charset=utf-8",
          "x-real-ip": "203.0.113.214",
        },
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(200);
    expect(mock.getHeader("cache-control")).toBe("no-store");
    expect(mock.getJson()).toEqual({
      ok: true,
      proposals: expectedProposals,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");

    const sentBody = JSON.parse(String(init?.body)) as {
      temperature?: unknown;
      response_format: unknown;
      messages: Array<{ role: string; content: string }>;
    };
    expect(sentBody).not.toHaveProperty("temperature");
    expect(sentBody.response_format).toEqual({
      type: "json_schema",
      json_schema: {
        name: "reply_proposals",
        strict: true,
        schema: REPLY_SCHEMA,
      },
    });
    expect(sentBody.messages[1]?.content).toContain(REPLY_START_DELIMITER);
    // Endpoint must mask nothing itself: placeholders and numbers pass through intact.
    expect(sentBody.messages[1]?.content).toContain(maskedReply);
  });

  it("falls back cleanly with sanitized ok: false on 18s AbortController timeout", async () => {
    vi.useFakeTimers();
    const apiKey = "sk-timeout-secret-key";
    vi.stubEnv("OPENAI_API_KEY", apiKey);
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn<typeof fetch>((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const abortError = new Error(`Aborted with ${apiKey}`);
          abortError.name = "AbortError";
          reject(abortError);
        });
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const mock = createMockRes();
    const pending = handler(
      createMockReq({
        body: { reply: "3-5 pages", questions: SAMPLE_QUESTIONS },
        headers: { "x-real-ip": "203.0.113.215" },
      }),
      mock.res,
    );

    await vi.advanceTimersByTimeAsync(18_000);
    await pending;

    expect(mock.getStatus()).toBe(200);
    expect(mock.getJson()).toEqual({
      ok: false,
      error: "AI service is temporarily unavailable.",
    });

    const logged = errorSpy.mock.calls.flat().map(String).join(" ");
    expect(logged).not.toContain(apiKey);
  });

  it("returns sanitized ok: false without echoing raw upstream errors or user reply text", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const secretReply = "Private client reply secret-phrase-778899";
    const apiKey = "sk-secret-parse-reply-key-778899";

    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");
    const unconfiguredMock = createMockRes();
    await handler(
      createMockReq({
        body: { reply: secretReply, questions: SAMPLE_QUESTIONS },
        headers: { "x-real-ip": "203.0.113.216" },
      }),
      unconfiguredMock.res,
    );
    expect(unconfiguredMock.getStatus()).toBe(200);
    expect(unconfiguredMock.getJson()).toEqual({
      ok: false,
      error: "AI service is temporarily unavailable.",
    });

    vi.stubEnv("OPENAI_API_KEY", apiKey);
    const upstreamMockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(`Upstream trace with ${apiKey} and ${secretReply}`, {
          status: 502,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { refusal: "Refused for policy" } }],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: "{bad-json" } }],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", upstreamMockFetch);

    for (let i = 0; i < 3; i += 1) {
      const mock = createMockRes();
      await handler(
        createMockReq({
          body: { reply: secretReply, questions: SAMPLE_QUESTIONS },
          headers: { "x-real-ip": `203.0.113.${217 + i}` },
        }),
        mock.res,
      );
      expect(mock.getStatus()).toBe(200);
      expect(mock.getJson()).toEqual({
        ok: false,
        error: "AI service is temporarily unavailable.",
      });
    }

    const logged = errorSpy.mock.calls.flat().map(String).join(" ");
    expect(logged).not.toContain(secretReply);
    expect(logged).not.toContain(apiKey);
  });
});
