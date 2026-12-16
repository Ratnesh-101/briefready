import type { VercelRequest, VercelResponse } from "@vercel/node";
import { MAX_REQUEST_CHARS } from "../src/core/types.js";
import {
  getClientIp,
  hasAllowedContentType,
  MAX_RAW_BODY_CHARS,
  parseBody,
} from "./_lib/http.js";
import { callOpenAIMultiPass } from "./_lib/openai.js";
import { checkRateAsync } from "./_lib/ratelimit.js";

export { MAX_REQUEST_CHARS };

const GENERIC_AI_UNAVAILABLE_ERROR = "AI service is temporarily unavailable.";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");

  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res.status(405).json({ ok: false, error: "Method not allowed." });
      return;
    }

    const ip = getClientIp(req);
    const rate = await checkRateAsync(ip);
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSeconds));
      res.status(429).json({ ok: false, error: "Too many requests." });
      return;
    }

    if (!hasAllowedContentType(req)) {
      res.status(415).json({
        ok: false,
        error: "Content-Type must be application/json.",
      });
      return;
    }

    if (typeof req.body === "string" && req.body.length > MAX_RAW_BODY_CHARS) {
      res.status(413).json({
        ok: false,
        error: "Request body exceeds maximum allowed size.",
      });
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

    const result = await callOpenAIMultiPass(requestText, {
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL,
      temperature: process.env.OPENAI_TEMPERATURE,
      passes: process.env.OPENAI_PASSES,
    });

    if (!result.ok) {
      console.error("[analyse] AI unavailable:", result.error);
      res.status(200).json({ ok: false, error: GENERIC_AI_UNAVAILABLE_ERROR });
      return;
    }

    res.status(200).json(result);
  } catch {
    console.error("[analyse] Unhandled error processing request.");
    res.status(500).json({ ok: false, error: GENERIC_AI_UNAVAILABLE_ERROR });
  }
}
