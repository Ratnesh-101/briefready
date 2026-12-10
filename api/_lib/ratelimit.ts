const MAX_REQUESTS = 15;
const WINDOW_MS = 10 * 60 * 1000;

// In-memory rate limits reset per serverless instance and are not shared across
// instances (documented limitation; Upstash Redis is an optional upgrade).
const requestTimestamps = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * In-memory sliding window rate limiter: allows 15 requests per 10 minutes per IP.
 */
export function checkRate(ip: string, now = Date.now()): RateLimitResult {
  const key = ip.trim() || "unknown";
  const windowStart = now - WINDOW_MS;
  const recent = (requestTimestamps.get(key) ?? []).filter(
    (timestamp) => timestamp > windowStart,
  );

  if (recent.length >= MAX_REQUESTS) {
    requestTimestamps.set(key, recent);
    const oldestInWindow = recent[0];
    const retryAfterMs = Math.max(1, oldestInWindow + WINDOW_MS - now);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  recent.push(now);
  requestTimestamps.set(key, recent);
  return {
    allowed: true,
    retryAfterSeconds: 0,
  };
}
