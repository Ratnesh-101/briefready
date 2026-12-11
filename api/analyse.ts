import { isIP } from "node:net";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { MAX_REQUEST_CHARS } from "../src/core/types.js";
import { callOpenAIMultiPass } from "./_lib/openai.js";
import { checkRateAsync } from "./_lib/ratelimit.js";

export { MAX_REQUEST_CHARS };

const MAX_IP_KEY_LENGTH = 45;
const MAX_RAW_BODY_CHARS = 16_384;
const GENERIC_AI_UNAVAILABLE_ERROR = "AI service is temporarily unavailable.";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function extractValidIp(
  rawHeader: string | string[] | undefined,
  fromRight = false,
): string | null {
  const headerText = Array.isArray(rawHeader) ? rawHeader.join(",") : rawHeader;
  if (typeof headerText !== "string" || headerText.trim().length === 0) {
    return null;
  }

  const parts = headerText
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (fromRight) {
    parts.reverse();
  }

  for (const candidate of parts) {
    if (candidate.length <= MAX_IP_KEY_LENGTH && isIP(candidate) !== 0) {
      return candidate;
    }
  }
  return null;
}

function getClientIp(req: VercelRequest): string {
  return (
    extractValidIp(req.headers["x-real-ip"]) ??
    extractValidIp(req.headers["x-vercel-forwarded-for"]) ??
    extractValidIp(req.headers["x-forwarded-for"], true) ??
    extractValidIp(req.socket?.remoteAddress) ??
    "unknown"
  );
}

function hasAllowedContentType(req: VercelRequest): boolean {
  const rawHeader = req.headers["content-type"];
  const headerValue = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (typeof headerValue === "string" && headerValue.trim().length > 0) {
    const mediaType = headerValue.split(";")[0]?.trim().toLowerCase();
    return mediaType === "application/json";
  }
  // A missing header only comes from non-browser clients (browsers always send one, and
  // cross-origin simple requests carry text/plain), so it is allowed and validated below.
  return true;
}

function parseBody(rawBody: unknown): Record<string, unknown> | null {
  if (typeof rawBody === "string") {
    if (rawBody.length > MAX_RAW_BODY_CHARS) {
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(rawBody);
      return isPlainObject(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  if (isPlainObject(rawBody)) {
    return rawBody;
  }
  return null;
}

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
