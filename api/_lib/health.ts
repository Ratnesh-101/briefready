const UPSTASH_TIMEOUT_MS = 2_000;
export const HEALTH_CACHE_TTL_MS = 30_000;

interface CachedHealthEntry {
  key: string;
  expiresAt: number;
  result: HealthResult;
}

let cachedHealth: CachedHealthEntry | null = null;
const inFlightHealth = new Map<string, Promise<HealthResult>>();

export interface HealthCheckEnv {
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
}

export type UpstashMissingVar = "url" | "token";

export interface UpstashUnconfiguredStatus {
  configured: false;
  missing: UpstashMissingVar[];
}

export interface UpstashConfiguredStatus {
  configured: true;
  reachable: boolean;
  httpStatus: number | null;
  urlLooksValid: boolean;
  error: string | null;
}

export interface HealthResult {
  ok: true;
  limiter: "upstash" | "memory";
  upstash: UpstashUnconfiguredStatus | UpstashConfiguredStatus;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPongPipelineResponse(data: unknown): boolean {
  if (!Array.isArray(data) || data.length === 0) {
    return false;
  }
  const first = data[0];
  return (
    isRecord(first) &&
    (first.error === undefined || first.error === null) &&
    first.result === "PONG"
  );
}

function buildConfiguredFailure(
  urlLooksValid: boolean,
  httpStatus: number | null,
  error: string,
): HealthResult {
  return {
    ok: true,
    limiter: "memory",
    upstash: {
      configured: true,
      reachable: false,
      httpStatus,
      urlLooksValid,
      error,
    },
  };
}

/**
 * Checks whether Upstash Redis REST is configured and reachable via a PING pipeline call.
 * Never returns, logs, or echoes the Upstash URL or token.
 */
export async function checkHealth(
  fetchImpl: typeof fetch = fetch,
  env: HealthCheckEnv = process.env,
): Promise<HealthResult> {
  const rawUrl = env.UPSTASH_REDIS_REST_URL?.trim() ?? "";
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim() ?? "";

  const missing: UpstashMissingVar[] = [];
  if (!rawUrl) {
    missing.push("url");
  }
  if (!token) {
    missing.push("token");
  }
  if (missing.length > 0) {
    return {
      ok: true,
      limiter: "memory",
      upstash: {
        configured: false,
        missing,
      },
    };
  }

  const urlLooksValid = rawUrl.startsWith("https://");
  const baseUrl = rawUrl.replace(/\/+$/, "");

  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new Error("Upstash health check timed out."));
    }, UPSTASH_TIMEOUT_MS);
  });

  let httpStatus: number | null = null;

  try {
    const fetchPromise = fetchImpl(`${baseUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([["PING"]]),
      signal: controller.signal,
    });
    fetchPromise.catch(() => {});

    const response = await Promise.race([fetchPromise, timeoutPromise]);
    httpStatus = response.status;

    if (!response.ok) {
      const error =
        response.status === 401 || response.status === 403
          ? "unauthorized"
          : "bad response";
      return buildConfiguredFailure(urlLooksValid, httpStatus, error);
    }

    let data: unknown;
    try {
      const jsonPromise = response.json() as Promise<unknown>;
      jsonPromise.catch(() => {});
      data = await Promise.race([jsonPromise, timeoutPromise]);
    } catch {
      return buildConfiguredFailure(
        urlLooksValid,
        httpStatus,
        timedOut ? "timeout" : "bad response",
      );
    }

    if (!isPongPipelineResponse(data)) {
      return buildConfiguredFailure(urlLooksValid, httpStatus, "bad response");
    }

    return {
      ok: true,
      limiter: "upstash",
      upstash: {
        configured: true,
        reachable: true,
        httpStatus,
        urlLooksValid,
        error: null,
      },
    };
  } catch (error) {
    const isTimeout =
      timedOut || (error instanceof Error && error.name === "AbortError");
    return buildConfiguredFailure(
      urlLooksValid,
      httpStatus,
      isTimeout ? "timeout" : "network error",
    );
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

export interface CachedHealthOptions {
  fetchImpl?: typeof fetch;
  env?: HealthCheckEnv;
  now?: number;
}

export function resetHealthCacheForTest(): void {
  cachedHealth = null;
  inFlightHealth.clear();
}

/**
 * Returns a short-lived cached health result (30s TTL) and coalesces concurrent
 * checks so repeated GET /api/health calls cannot be used to drain Upstash quota.
 */
export async function checkHealthCached(
  options: CachedHealthOptions = {},
): Promise<HealthResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;
  const now = options.now ?? Date.now();
  const rawUrl = env.UPSTASH_REDIS_REST_URL?.trim() ?? "";
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim() ?? "";
  const cacheKey = `${rawUrl}\0${token}`;

  if (
    cachedHealth !== null &&
    cachedHealth.key === cacheKey &&
    now < cachedHealth.expiresAt
  ) {
    return cachedHealth.result;
  }

  const existingInFlight = inFlightHealth.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const promise = checkHealth(fetchImpl, env)
    .then((result) => {
      cachedHealth = {
        key: cacheKey,
        expiresAt: now + HEALTH_CACHE_TTL_MS,
        result,
      };
      return result;
    })
    .finally(() => {
      inFlightHealth.delete(cacheKey);
    });

  inFlightHealth.set(cacheKey, promise);
  return promise;
}
