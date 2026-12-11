import type { VercelRequest, VercelResponse } from "@vercel/node";
import { MAX_REQUEST_CHARS } from "../src/core/types.js";
import { callOpenAIMultiPass } from "./_lib/openai.js";
import { checkRateAsync } from "./_lib/ratelimit.js";

export { MAX_REQUEST_CHARS };

function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers["x-forwarded-for"];
  const rawHeader = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof rawHeader === "string" && rawHeader.trim().length > 0) {
    const firstIp = rawHeader.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }
  return req.socket?.remoteAddress ?? "unknown";
}

function parseBody(rawBody: unknown): Record<string, unknown> | null {
  if (typeof rawBody === "string") {
    try {
      const parsed: unknown = JSON.parse(rawBody);
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof rawBody === "object" && rawBody !== null && !Array.isArray(rawBody)) {
    return rawBody as Record<string, unknown>;
  }
  return null;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ ok: false, error: "Method not allowed." });
    return;
  }

  const body = parseBody(req.body);
  const requestText = body?.request;

  if (typeof requestText !== "string" || requestText.trim().length === 0) {
    res.status(400).json({ ok: false, error: "Request must be a non-empty string." });
    return;
  }

  if (requestText.length > MAX_REQUEST_CHARS) {
    res.status(400).json({
      ok: false,
      error: `Request exceeds maximum length of ${MAX_REQUEST_CHARS} characters.`,
    });
    return;
  }

  const ip = getClientIp(req);
  const rate = await checkRateAsync(ip);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    res.status(429).json({ ok: false, error: "Too many requests." });
    return;
  }

  const result = await callOpenAIMultiPass(requestText, {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL,
    temperature: process.env.OPENAI_TEMPERATURE,
    passes: process.env.OPENAI_PASSES,
  });

  res.status(200).json(result);
}
