import { isIP } from "node:net";
import type { VercelRequest } from "@vercel/node";

const MAX_IP_KEY_LENGTH = 45;
export const MAX_RAW_BODY_CHARS = 16_384;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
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

export function getClientIp(req: VercelRequest): string {
  return (
    extractValidIp(req.headers["x-real-ip"]) ??
    extractValidIp(req.headers["x-vercel-forwarded-for"]) ??
    extractValidIp(req.headers["x-forwarded-for"], true) ??
    extractValidIp(req.socket?.remoteAddress) ??
    "unknown"
  );
}

export function hasAllowedContentType(req: VercelRequest): boolean {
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

export function isBodyTooLarge(
  rawBody: unknown,
  maxRawBodyChars = MAX_RAW_BODY_CHARS,
): boolean {
  if (typeof rawBody === "string") {
    return rawBody.length > maxRawBodyChars;
  }
  if (!isPlainObject(rawBody)) {
    return false;
  }
  try {
    return JSON.stringify(rawBody).length > maxRawBodyChars;
  } catch {
    return false;
  }
}

export function parseBody(
  rawBody: unknown,
  maxRawBodyChars = MAX_RAW_BODY_CHARS,
): Record<string, unknown> | null {
  if (typeof rawBody === "string") {
    if (isBodyTooLarge(rawBody, maxRawBodyChars)) {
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
    try {
      const serialized = JSON.stringify(rawBody);
      return serialized.length <= maxRawBodyChars ? rawBody : null;
    } catch {
      return null;
    }
  }
  return null;
}
