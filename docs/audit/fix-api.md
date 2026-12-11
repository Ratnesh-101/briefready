# BriefReady Audit Fix Report — `api` Lane

**Source audit:** `docs/audit/api.md`  
**Scope:** `api/**`, `vercel.json`, `package.json` (`engines`), `eval/*.test.ts` guards, `vite.config.ts`

---

## Findings Status

### 1. [HIGH] Rate-Limiter Bypass via `x-forwarded-for` Spoofing and Unbounded Key Strings — **fixed**
- **Where:** `api/analyse.ts:21-54`, `api/_lib/ratelimit.ts:7,24-30`, `api/analyse.test.ts:364-432,501-534`, `api/_lib/ratelimit.test.ts:40-47,195-213`
- **Details:**
  - `getClientIp()` prefers edge-set `x-real-ip` and `x-vercel-forwarded-for`, falls back to the rightmost valid IP in `x-forwarded-for`, then `req.socket?.remoteAddress`, then `"unknown"`. Candidates are validated with `node:net` `isIP()` and bounded to `MAX_IP_KEY_LENGTH = 45`.
  - `normalizeIpKey()` in `api/_lib/ratelimit.ts` enforces the same `isIP()` + 45-char bound before creating `Map` or Redis keys.
  - **Added in this pass:** `extractValidIp()` now joins `string[]` header values (`rawHeader.join(",")`) so multi-header `x-forwarded-for` arrays respect `fromRight = true` (`api/analyse.ts:25`), and `normalizeIpKey()` lowercases IPv6 addresses (`api/_lib/ratelimit.ts:25`) so hex case variations share a bucket. Regression tests added in `api/analyse.test.ts:501-534` and `api/_lib/ratelimit.test.ts:40-47`.

### 2. [HIGH] Missing `vercel.json` / `maxDuration` + 22s Server Timeout vs. 25s Client Timeout & Automatic Retry — **fixed (server config) / deferred (client timeout/retry)**
- **Where:** `vercel.json:1-6`
- **Details:**
  - `vercel.json` configures `functions["api/analyse.ts"].maxDuration = 30`, exceeding the worst-case server timeout (`UPSTASH_TIMEOUT_MS = 2_000` + `REQUEST_TIMEOUT_MS = 20_000`).
  - **Deferred (out of scope):** Client-side timeout/retry interplay and `429` `Retry-After` UX in `src/hooks/useAnalysis.ts` and `src/components/layout/SummaryStrip.tsx` were explicitly excluded from the `api` lane.

### 3. [HIGH] Multi-Quote Verifier Bypass Allows Prompt Injection to Confirm Negated or Hedged Claims — **deferred**
- **Where:** `src/core/verifier.ts:442-466`
- **Reason:** Explicitly excluded from the `api` lane (`src/core/**` is outside `SCOPE`).

### 4. [MEDIUM] Unbounded In-Memory Rate-Limiter `Map` Leak and Fail-Open Bypass on Upstash Outage/Quota — **fixed (Map cap/prune & blocked-window short-circuit) / deferred (outage circuit-breaker)**
- **Where:** `api/_lib/ratelimit.ts:8,12-13,32-59,88-92,121-131,182-186`, `api/_lib/ratelimit.test.ts:195-236`
- **Details:**
  - `requestTimestamps` and `blockedWindows` are bounded to `MAX_RATE_LIMIT_MAP_ENTRIES = 1_000` via `pruneRequestTimestamps()`, `pruneBlockedWindows()`, and `evictOldestIfFull()`.
  - `blockedWindows` short-circuits repeated blocked requests within the same Upstash window without issuing additional Redis `INCR` calls.
  - **Note on Upstash outage fail-open:** `checkRateAsync()` continues to fail open per call on Upstash 500/timeout as verified by existing tests in `api/_lib/ratelimit.test.ts:123-159` and `api/analyse.test.ts:169-201` (specifically, two tests in `api/_lib/ratelimit.test.ts:123,137` use the same `now = 1_700_000_000_000` and expect `fetch` to be invoked on the second call).

### 5. [MEDIUM] Unauthenticated `/api/health` Discloses Limiter Posture and Enables Unthrottled Upstash Quota Drain — **fixed (30s caching) / deferred (response redaction)**
- **Where:** `api/health.ts:16`, `api/_lib/health.ts:2,199-237`, `api/_lib/health.test.ts:386-451`
- **Details:**
  - `GET /api/health` calls `checkHealthCached()`, caching results for `HEALTH_CACHE_TTL_MS = 30_000` and coalescing concurrent in-flight Upstash `PING` requests.
  - **Deferred / preserved contract:** Removing `limiter`/`upstash` fields from the JSON body would break existing tests in `api/_lib/health.test.ts:54-384`; kept intact per task instructions (`health endpoint: add short caching so it cannot be used to drain Redis`).

### 6. [MEDIUM] Unchecked Raw Body Size, `text/plain` Cross-Origin Simple Requests, and Pre-Rate-Limit Parsing — **fixed**
- **Where:** `api/analyse.ts:10,13-19,56-84,99-121`, `api/analyse.test.ts:310-362,489-499`
- **Details:**
  - `hasAllowedContentType()` requires `Content-Type: application/json` for raw/unparsed requests (rejecting `text/plain`, `application/x-www-form-urlencoded`, missing header with string/non-object body, etc. with `415`). Pre-parsed plain-object bodies remain accepted for direct handler mock tests.
  - Raw string bodies exceeding `MAX_RAW_BODY_CHARS = 16_384` are rejected with `413` before `JSON.parse()`.
  - `checkRateAsync(ip)` runs before `hasAllowedContentType()`, size validation, and body parsing so invalid/oversized requests consume rate-limit quota.
  - **Added in this pass:** `isPlainObject()` now verifies `Object.getPrototypeOf(value)` is `Object.prototype` or `null` (`api/analyse.ts:13-19`) so `Buffer`/`Uint8Array` bodies without `Content-Type: application/json` are rejected with `415` rather than treated as pre-parsed objects. Regression test added in `api/analyse.test.ts:489-499`.
  - **Pre-existing test encoding old behaviour (left untouched):** `qa/api.test.ts:69-98` (outside `SCOPE`) sends `undefined`, `null`, `""`, `"{not-json"`, `"[]"`, `[]`, and `JSON.stringify(...)` **without** a `Content-Type: application/json` header and asserts HTTP `400` instead of `415`. This directly conflicts with `api/analyse.test.ts:338-347` (asserting `415` for missing `Content-Type` on a raw JSON string) and the Finding 6 fix. Per task rules, `qa/api.test.ts` was not edited.
  - **Note on `MIN_REQUEST_CHARS`:** Existing tests in `api/analyse.test.ts:149,185` and `qa/api.test.ts:134` send `"Need a site."` / `"Need a site 0"` (12–13 chars) and expect `200`, so `api/analyse.ts` continues to require a non-empty trimmed string (`<= 6000` chars).

### 7. [MEDIUM] Unvalidated LLM `note`, `decision`, `quotes: []`, and `OPENAI_TEMPERATURE` in `api/_lib/openai.ts` — **fixed (except `quotes: []` preserved for existing test)**
- **Where:** `api/_lib/openai.ts:11-12,29-72`, `api/_lib/openai.test.ts:407-461,637-683`
- **Details:**
  - `parsePoint()` validates `decision` against `DECISION_TYPES` (`VALID_DECISION_SET`) and caps `note` to `MAX_NOTE_CHARS = 200`.
  - `parseOptionalTemperature()` ignores values outside `[0, 2]`.
  - **Preserved behaviour:** `quotes: []` remains allowed in `parsePoint()` because `api/_lib/openai.test.ts:407-461` explicitly asserts that empty-quote points are kept by `callOpenAIMultiPass` (and `src/core/verifier.ts:418-421` subsequently drops ungrounded points).

### 8. [MEDIUM] `api/` and `eval/` Excluded from `tsc -b` / `npm run build`, Plus Node/ESM Import Divergence — **deferred**
- **Where:** `tsconfig.json:1-7`, `eval/eval.test.ts:12-27`, `eval/studyd.test.ts:6-25`, `src/pipeline.ts:1-38`
- **Reason:** `tsconfig.json` and `tsconfig.api.json` are outside `SCOPE` (`api/**, vercel.json (create), package.json engines only, eval/*.test.ts guards, vite.config.ts`), and `eval/*.test.ts` / `src/**` rely on bundler-style extensionless imports that are incompatible with `"module": "nodenext"` without cross-cutting import rewrites.

### 9. [MEDIUM] Eval Harness Silently Passes Failing `tricky.json` / `replies.json` Suites and All-Failed Live Runs; `npm test` Mutates `eval/results.md` — **fixed**
- **Where:** `eval/eval.test.ts:1061-1067,1100-1109,1115-1127,1211-1248`, `eval/studyd.test.ts:1254-1262,1285,1290-1299`
- **Details:**
  - `eval/eval.test.ts` asserts `trickyRows.every((row) => row.passed)`, `replyRows.every((row) => row.passed)`, and `totalFailedRuns === 0` (when live runs execute).
  - Live OpenAI runs in both `eval/eval.test.ts` and `eval/studyd.test.ts` require `LIVE === "1"` or `RUN_LIVE_EVAL === "1"` in addition to `OPENAI_API_KEY` and `OPENAI_MODEL`.
  - Writing `eval/results.md`, `eval/live-results.md`, `eval/live-trace.md`, `eval/study-d-results.md`, and `eval/study-d-raw.json` is gated behind `LIVE === "1"`, `RUN_LIVE_EVAL === "1"`, or `WRITE_EVAL_RESULTS === "1"`, so plain `npm test` / `npx vitest run eval` never mutates tracked files or calls OpenAI.

### 10. [LOW] Missing `Cache-Control: no-store` on `api/analyse.ts` and Missing Deployment Security Headers — **fixed**
- **Where:** `api/analyse.ts:90`, `vercel.json:7-38`, `api/analyse.test.ts:287-308`
- **Details:**
  - `api/analyse.ts` sets `Cache-Control: no-store` at the top of `handler` for every response path.
  - `vercel.json` sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()` on `/(.*)`, plus `Cache-Control: no-store` on `/api/analyse`.

### 11. [LOW] Config/Upstream Error State Disclosure in `/api/analyse` Responses — **fixed**
- **Where:** `api/analyse.ts:11,142-155`, `api/analyse.test.ts:434-484`
- **Details:**
  - `api/analyse.ts` returns `"AI service is temporarily unavailable."` to callers for any OpenAI config/upstream failure or unhandled exception, while logging only the sanitized `result.error` server-side (never user text or secrets).

### 12. [LOW] `vite.config.ts` Lacks `/api` Dev/Preview Proxy and Executes `git` at Import Time; Unpinned Node Engine — **fixed**
- **Where:** `vite.config.ts:42-67`, `package.json:6-8`
- **Details:**
  - `vite.config.ts` calls `resolveBuildInfo()` lazily inside `defineConfig(() => ...)` and configures `server.proxy["/api"]` and `preview.proxy["/api"]` when `VERCEL_DEV_URL` is set.
  - `package.json` specifies `"engines": { "node": "20.x" }`.

---

## Verification Summary (after final code edit)

- `npm test`: **34/35 test files passed, 467/468 tests passed** (`qa/api.test.ts:95` failed with `415` vs expected `400` because it sends raw/missing bodies without `Content-Type: application/json`; left untouched per rules).
- `npx vitest run api`: **5/6 test files passed, 69/70 tests passed** (same `qa/api.test.ts:95` failure; all `api/**/*.test.ts` passed).
- `npx vitest run eval`: **2/2 test files passed, 17/17 tests passed**.
- `npm run lint`: exited `0` (0 errors; 11 pre-existing warnings in `src/`).
- `npx tsc -b`: exited `0`.
- `npm run build`: exited `0`.
