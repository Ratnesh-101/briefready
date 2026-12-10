const MAX_REQUESTS = 15;
const WINDOW_SECONDS = 10 * 60;
const WINDOW_MS = WINDOW_SECONDS * 1000;
const UPSTASH_TIMEOUT_MS = 2_000;

// In-memory rate limits reset per serverless instance and are not shared across
// instances (documented limitation; Upstash Redis is an optional upgrade).
const requestTimestamps = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

/**
 * Fixed-window rate limiter backed by Upstash Redis REST API when configured,
 * failing open to the in-memory limiter if env vars are missing, Upstash errors,
 * or the request times out.
 */
export async function checkRateAsync(
  ip: string,
  now = Date.now(),
  fetchImpl: typeof fetch = fetch,
): Promise<RateLimitResult> {
  const rawUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!rawUrl || !token) {
    return checkRate(ip, now);
  }

  const baseUrl = rawUrl.replace(/\/+$/, "");
  const normalizedIp = ip.trim() || "unknown";
  const windowIndex = Math.floor(now / WINDOW_MS);
  const key = `rl:${normalizedIp}:${windowIndex}`;

  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new Error("Upstash rate limit request timed out."));
    }, UPSTASH_TIMEOUT_MS);
  });

  try {
    const fetchPromise = fetchImpl(`${baseUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, WINDOW_SECONDS],
      ]),
      signal: controller.signal,
    });
    fetchPromise.catch(() => {});

    const response = await Promise.race([fetchPromise, timeoutPromise]);
    if (!response.ok) {
      return checkRate(ip, now);
    }

    const jsonPromise = response.json() as Promise<unknown>;
    jsonPromise.catch(() => {});
    const data = await Promise.race([jsonPromise, timeoutPromise]);

    if (!Array.isArray(data) || data.length === 0) {
      return checkRate(ip, now);
    }

    const incrEntry = data[0];
    if (
      !isRecord(incrEntry) ||
      (incrEntry.error !== undefined && incrEntry.error !== null) ||
      typeof incrEntry.result !== "number" ||
      !Number.isFinite(incrEntry.result)
    ) {
      return checkRate(ip, now);
    }

    const count = incrEntry.result;
    if (count > MAX_REQUESTS) {
      const windowEndMs = (windowIndex + 1) * WINDOW_MS;
      const retryAfterMs = Math.max(1, windowEndMs - now);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
    };
  } catch {
    return checkRate(ip, now);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}
