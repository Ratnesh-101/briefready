import { describe, expect, it, vi } from "vitest";
import handler from "../api/analyse.js";
import { briefToMarkdown, briefToPlainText } from "../src/core/brief";
import { maskPersonalInfo } from "../src/core/mask";
import { formatQuestionsMessage } from "../src/core/questions";
import { parseAnalyseResponse, runPipeline } from "../src/pipeline";
import type { VercelRequest, VercelResponse } from "@vercel/node";

describe("maskPersonalInfo adversarial & round-trip QA", () => {
  it("masks supported Indian/international phones, emails, URLs, and UPI IDs with zero leaks", () => {
    const raw = [
      "Contact Priya.Sharma+work@gmail.com or founder@my-bakery.co.in.",
      "Sites: https://mybakery.in/menu?cat=cakes#top, http://oldsite.org, www.instagram.com/bakery.",
      "UPI: 9876543210@ybl, bakery.owner@oksbi.",
      "Phones: 9876543210, 98765 43210, 98765-43210, +91 98765 43210, +1 (555) 234-5678, +44 20 7946 0958.",
      "Need 4 pages and budget is ₹25000 by 15 Jan.",
    ].join(" ");

    const result = maskPersonalInfo(raw);

    expect(result.masked).not.toMatch(/\d{10,}/);
    expect(result.masked).not.toContain("@");
    expect(result.masked.toLowerCase()).not.toContain("http");
    expect(result.masked).not.toContain("www.");
    expect(result.masked).toContain("₹25000");
    expect(result.masked).toContain("4 pages");
    expect(result.items.length).toBeGreaterThanOrEqual(13);
  });

  it("masks phone numbers adjacent to punctuation or slash without leaking", () => {
    const raw = "Call:9876543210/8123456789 or mail a_b@test.io.";
    const result = maskPersonalInfo(raw);
    expect(result.masked).toBe("Call:[phone]/[phone] or mail [email].");
    expect(result.masked).not.toMatch(/\d{10,}/);
    expect(result.masked).not.toContain("@");
  });

  it("masks uppercase URLs and URLs containing @ handles in path", () => {
    const raw = "Profile: HTTPS://EXAMPLE.COM/@bakery_shop and HTTP://TEST.IN/1234567890.";
    const result = maskPersonalInfo(raw);
    expect(result.masked).not.toMatch(/http/i);
    expect(result.masked).not.toContain("@");
    expect(result.masked).not.toMatch(/\d{10,}/);
  });

  it(
    "masks Indian leading-zero 11-digit mobile (09876543210) without leaking 10+ digit run",
    () => {
      const result = maskPersonalInfo("Call me on 09876543210 tomorrow.");
      expect(result.masked).not.toMatch(/\d{10,}/);
    },
  );

  it(
    "masks Indian country-code 12-digit mobile without '+' (919876543210) without leaking 10+ digit run",
    () => {
      const result = maskPersonalInfo("WhatsApp 919876543210 please.");
      expect(result.masked).not.toMatch(/\d{10,}/);
    },
  );

  it(
    "masks 10-digit non-[6-9] phone number without '+' (5551234567) without leaking 10-digit run",
    () => {
      const result = maskPersonalInfo("US office: 5551234567.");
      expect(result.masked).not.toMatch(/\d{10,}/);
    },
  );

  it(
    "masks hyphenated UPI handle (shop@ok-axis) completely without leaving '-axis' behind",
    () => {
      const result = maskPersonalInfo("Send advance to shop@ok-axis.");
      expect(result.masked).toBe("Send advance to [upi].");
    },
  );

  it(
    "masks short 1-char TLD and short UPI handle (a@b.c, r@x) without leaking '@'",
    () => {
      const result = maskPersonalInfo("Mail a@b.c or pay r@x.");
      expect(result.masked).not.toContain("@");
    },
  );

  it(
    "masks bare 'http://' with trailing punctuation ('http://.') without leaking 'http'",
    () => {
      const result = maskPersonalInfo("Check http://. for details.");
      expect(result.masked.toLowerCase()).not.toContain("http");
    },
  );

  it("masks spaced/parenthesized phone numbers and does not false-positive on amounts, years, pages, or dates", () => {
    const phones = maskPersonalInfo(
      "Office (555) 234-5678, WhatsApp 91 98765 43210, landline 098765 43210.",
    );
    expect(phones.masked).toBe(
      "Office [phone], WhatsApp [phone], landline [phone].",
    );

    const nonPii =
      "Need 3 pages in 2026 by 15 Jan (2026-12-10 or 15/01/2026). Budget is ₹20000 or 20000 rupees (even ₹ 1000000000 or 2000000000 rupees).";
    const clean = maskPersonalInfo(nonPii);
    expect(clean.masked).toBe(nonPii);
    expect(clean.items).toEqual([]);
  });

  it("round-trip: sends only masked text to /api/analyse and runs pipeline on masked text", async () => {
    const raw =
      "Hi, call 9876543210 or mail priya@bakery.in. Check https://oldbakery.in. Pay to priya@oksbi. Need a 4 page bakery website with menu by 15 Jan, budget 25000.";
    const maskResult = maskPersonalInfo(raw);

    expect(maskResult.masked).not.toMatch(/\d{10,}/);
    expect(maskResult.masked).not.toContain("@");
    expect(maskResult.masked.toLowerCase()).not.toContain("http");

    vi.stubEnv("OPENAI_API_KEY", "sk-qa-roundtrip");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");

    let sentToOpenAI = "";
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
        sentToOpenAI = String(init?.body ?? "");
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    points: [
                      {
                        decision: "deliverable",
                        value: "bakery website",
                        suggested_label: "confirmed",
                        quotes: ["bakery website"],
                        note: "",
                      },
                      {
                        decision: "pages",
                        value: "4",
                        suggested_label: "confirmed",
                        quotes: ["4 page"],
                        note: "",
                      },
                      {
                        decision: "features",
                        value: "menu",
                        suggested_label: "confirmed",
                        quotes: ["menu"],
                        note: "",
                      },
                      {
                        decision: "deadline",
                        value: "15 Jan",
                        suggested_label: "confirmed",
                        quotes: ["15 Jan"],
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
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        );
      }),
    );

    const req = {
      method: "POST",
      body: { request: maskResult.masked },
      headers: { "x-forwarded-for": "198.51.100.220" },
      socket: { remoteAddress: "198.51.100.220" },
    } as unknown as VercelRequest;

    let responsePayload: unknown = null;
    const res = {
      setHeader: () => res,
      status: () => res,
      json: (body: unknown) => {
        responsePayload = body;
        return res;
      },
    } as unknown as VercelResponse;

    await handler(req, res);

    // Ensure no unmasked PII ever reached OpenAI fetch payload.
    expect(sentToOpenAI).not.toContain("9876543210");
    expect(sentToOpenAI).not.toContain("priya@bakery.in");
    expect(sentToOpenAI).not.toContain("https://oldbakery.in");
    expect(sentToOpenAI).not.toContain("priya@oksbi");

    // Pipeline runs on the masked text (matching App.tsx).
    const aiInput = parseAnalyseResponse(responsePayload);
    const pipelineResult = runPipeline(maskResult.masked, aiInput);

    for (const point of pipelineResult.verified.points) {
      for (const span of point.spans) {
        expect(
          maskResult.masked.slice(span.start, span.end).length,
        ).toBeGreaterThan(0);
      }
    }

    const briefText = briefToPlainText(pipelineResult.brief);
    const briefMd = briefToMarkdown(pipelineResult.brief);
    const qMsg = formatQuestionsMessage(pipelineResult.questions);

    for (const out of [briefText, briefMd, qMsg]) {
      expect(out).not.toContain("9876543210");
      expect(out).not.toContain("priya@bakery.in");
      expect(out).not.toContain("https://oldbakery.in");
      expect(out).not.toContain("priya@oksbi");
    }

    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
});
