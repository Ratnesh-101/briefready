import { useEffect, useRef, useState } from "react";
import {
  DEMO_LIVE_TIMEOUT_MS,
  getRecordedBakeryAiInput,
} from "../demo/bakeryRecorded";
import { maskPersonalInfo, type MaskResult } from "../core/mask";
import {
  applyNameAndAddressMasksDetailed,
  detectNamesAndAddresses,
  type ApplyNameAddressResult,
  type NameAddressDetection,
} from "../core/maskNames";
import { MAX_REQUEST_CHARS } from "../core/types";
import {
  parseAnalyseResponse,
  summarizeMaskedItems,
  type AiInput,
} from "../pipeline";

export type ProgressStage = "idle" | "masked" | "rules" | "ai" | "verifying";

export type PreviewChip = {
  id: string;
  kind: "name" | "address" | "private";
  text: string;
};

export type PreviewChipSpan = {
  id: string;
  kind: "name" | "address" | "private";
  placeholder: "[name]" | "[address]" | "[private]";
  text: string;
  start: number;
  end: number;
};

export type ManualPrivateEntry = {
  id: string;
  start: number;
  end: number;
  text: string;
  isDirect?: boolean;
};

export type PreviewMaskState = {
  baseMaskedText: string;
  detections: NameAddressDetection[];
  enabledIds: string[];
  manualRanges: ManualPrivateEntry[];
  lastApplied: ApplyNameAddressResult;
  previewText: string;
  chipSpans: PreviewChipSpan[];
};

function placeholderForChipKind(
  kind: PreviewChip["kind"],
): PreviewChipSpan["placeholder"] {
  if (kind === "name") return "[name]";
  if (kind === "address") return "[address]";
  return "[private]";
}

function chipSpansFromApplied(
  baseMaskedText: string,
  applied: ApplyNameAddressResult,
): PreviewChipSpan[] {
  const spans: PreviewChipSpan[] = [];
  for (const seg of applied.segments) {
    if (seg.kind === "text" || !seg.id) {
      continue;
    }
    spans.push({
      id: seg.id,
      kind: seg.kind,
      placeholder: placeholderForChipKind(seg.kind),
      text: baseMaskedText.slice(seg.origStart, seg.origEnd),
      start: seg.maskedStart,
      end: seg.maskedEnd,
    });
  }
  return spans;
}

/**
 * Builds the initial preview masking state by composing `detectNamesAndAddresses`
 * on top of `maskPersonalInfo().masked`.
 */
export function createPreviewMaskState(baseMaskedText: string): PreviewMaskState {
  const detections = detectNamesAndAddresses(baseMaskedText);
  const enabledIds = detections.map((d) => d.id);
  const lastApplied = applyNameAndAddressMasksDetailed(
    baseMaskedText,
    detections,
    enabledIds,
    [],
  );
  return {
    baseMaskedText,
    detections,
    enabledIds,
    manualRanges: [],
    lastApplied,
    previewText: lastApplied.masked,
    chipSpans: chipSpansFromApplied(baseMaskedText, lastApplied),
  };
}

/**
 * Returns the active removable chips (detected names/addresses plus manual private spans).
 */
export function getRemovablePreviewChips(state: PreviewMaskState | null): PreviewChip[] {
  if (!state) {
    return [];
  }
  const detectionChips: PreviewChip[] = [];
  const manualChips: PreviewChip[] = [];
  for (const span of state.chipSpans) {
    const chip: PreviewChip = {
      id: span.id,
      kind: span.kind,
      text: span.text,
    };
    if (span.kind === "private") {
      manualChips.push(chip);
    } else {
      detectionChips.push(chip);
    }
  }
  return [...detectionChips, ...manualChips];
}

/**
 * Re-aligns tracked chip spans after a manual edit to the preview textarea,
 * dropping any chip whose placeholder was deleted or modified by hand and
 * shifting surviving spans to their updated character offsets.
 */
export function updatePreviewTextInState(
  state: PreviewMaskState,
  nextText: string,
): PreviewMaskState {
  const prevText = state.previewText;
  if (prevText === nextText) {
    return state;
  }

  if (state.chipSpans.length === 0) {
    return {
      ...state,
      previewText: nextText,
    };
  }

  const prevLen = prevText.length;
  const nextLen = nextText.length;
  const minLen = Math.min(prevLen, nextLen);
  const delta = nextLen - prevLen;

  let maxPrefix = 0;
  while (
    maxPrefix < minLen &&
    prevText.charCodeAt(maxPrefix) === nextText.charCodeAt(maxPrefix)
  ) {
    maxPrefix += 1;
  }

  let maxSuffix = 0;
  while (
    maxSuffix < minLen &&
    prevText.charCodeAt(prevLen - 1 - maxSuffix) ===
      nextText.charCodeAt(nextLen - 1 - maxSuffix)
  ) {
    maxSuffix += 1;
  }

  const minPrefix = Math.max(0, minLen - maxSuffix);
  const candidatePrefixes = new Set<number>([maxPrefix, minPrefix]);
  for (const span of state.chipSpans) {
    if (span.end >= minPrefix && span.end <= maxPrefix) {
      candidatePrefixes.add(span.end);
    }
    const suffixBoundPrefix = span.start + minLen - prevLen;
    if (suffixBoundPrefix >= minPrefix && suffixBoundPrefix <= maxPrefix) {
      candidatePrefixes.add(suffixBoundPrefix);
    }
  }

  let bestPrefix = maxPrefix;
  let bestSpans: PreviewChipSpan[] = [];
  let bestScore = -1;

  for (const p of candidatePrefixes) {
    const s = Math.min(maxSuffix, minLen - p);
    const suffixOrigStart = prevLen - s;
    const candidateSpans: PreviewChipSpan[] = [];

    for (const span of state.chipSpans) {
      if (span.end <= p) {
        if (nextText.slice(span.start, span.end) === span.placeholder) {
          candidateSpans.push(span);
        }
      } else if (span.start >= suffixOrigStart) {
        const newStart = span.start + delta;
        const newEnd = span.end + delta;
        if (nextText.slice(newStart, newEnd) === span.placeholder) {
          candidateSpans.push({ ...span, start: newStart, end: newEnd });
        }
      }
    }

    if (
      candidateSpans.length > bestScore ||
      (candidateSpans.length === bestScore && p > bestPrefix)
    ) {
      bestScore = candidateSpans.length;
      bestPrefix = p;
      bestSpans = candidateSpans;
    }
  }

  const survivingIds = new Set(bestSpans.map((s) => s.id));
  return {
    ...state,
    enabledIds: state.enabledIds.filter((id) => survivingIds.has(id)),
    manualRanges: state.manualRanges.filter((m) => survivingIds.has(m.id)),
    previewText: nextText,
    chipSpans: bestSpans,
  };
}

/**
 * Removes an active name/address/private chip from the preview state, restoring
 * that item's original text at its tracked span while keeping all other masks intact.
 */
export function removePreviewChipFromState(
  state: PreviewMaskState,
  chipId: string,
): PreviewMaskState {
  const target = state.chipSpans.find((s) => s.id === chipId);
  if (!target) {
    return state;
  }

  const nextEnabledIds = state.enabledIds.filter((id) => id !== chipId);
  const nextManualRanges = state.manualRanges.filter((m) => m.id !== chipId);

  if (
    state.previewText.slice(target.start, target.end) !== target.placeholder
  ) {
    const survivingSpans = state.chipSpans.filter(
      (s) =>
        s.id !== chipId &&
        state.previewText.slice(s.start, s.end) === s.placeholder,
    );
    const survivingIds = new Set(survivingSpans.map((s) => s.id));
    return {
      ...state,
      enabledIds: nextEnabledIds.filter((id) => survivingIds.has(id)),
      manualRanges: nextManualRanges.filter((m) => survivingIds.has(m.id)),
      chipSpans: survivingSpans,
    };
  }

  const nextPreviewText = `${state.previewText.slice(0, target.start)}${target.text}${state.previewText.slice(target.end)}`;
  const delta = target.text.length - (target.end - target.start);
  const nextChipSpans = state.chipSpans
    .filter((s) => s.id !== chipId)
    .map((s) =>
      s.start >= target.end
        ? { ...s, start: s.start + delta, end: s.end + delta }
        : s,
    );

  return {
    ...state,
    enabledIds: nextEnabledIds,
    manualRanges: nextManualRanges,
    previewText: nextPreviewText,
    chipSpans: nextChipSpans,
  };
}

/**
 * Adds a manual `[private]` mask for the selected `[start, end)` range in `state.previewText`.
 */
export function addManualPrivateRangeToState(
  state: PreviewMaskState,
  start: number,
  end: number,
  manualId: string,
): PreviewMaskState {
  if (start < 0 || end <= start || end > state.previewText.length) {
    return state;
  }
  const selectedSlice = state.previewText.slice(start, end);
  if (selectedSlice.trim().length === 0) {
    return state;
  }

  let effectiveStart = start;
  let effectiveEnd = end;
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const span of state.chipSpans) {
      if (
        effectiveStart < span.end &&
        effectiveEnd > span.start &&
        (effectiveStart > span.start || effectiveEnd < span.end)
      ) {
        effectiveStart = Math.min(effectiveStart, span.start);
        effectiveEnd = Math.max(effectiveEnd, span.end);
        expanded = true;
      }
    }
  }

  const coveredSpans = state.chipSpans.filter(
    (s) => s.start >= effectiveStart && s.end <= effectiveEnd,
  );
  const coveredIds = new Set(coveredSpans.map((s) => s.id));

  let cursor = effectiveStart;
  let originalSlice = "";
  for (const span of coveredSpans) {
    if (cursor < span.start) {
      originalSlice += state.previewText.slice(cursor, span.start);
    }
    originalSlice += span.text;
    cursor = span.end;
  }
  if (cursor < effectiveEnd) {
    originalSlice += state.previewText.slice(cursor, effectiveEnd);
  }

  const privatePlaceholder = "[private]" as const;
  const nextPreviewText = `${state.previewText.slice(0, effectiveStart)}${privatePlaceholder}${state.previewText.slice(effectiveEnd)}`;
  const delta = privatePlaceholder.length - (effectiveEnd - effectiveStart);

  const remainingSpans = state.chipSpans
    .filter((s) => !coveredIds.has(s.id))
    .map((s) =>
      s.start >= effectiveEnd
        ? { ...s, start: s.start + delta, end: s.end + delta }
        : s,
    );

  const newSpan: PreviewChipSpan = {
    id: manualId,
    kind: "private",
    placeholder: privatePlaceholder,
    text: originalSlice,
    start: effectiveStart,
    end: effectiveStart + privatePlaceholder.length,
  };

  const nextChipSpans = [...remainingSpans, newSpan].sort(
    (a, b) => a.start - b.start,
  );

  const nextEnabledIds = state.enabledIds.filter((id) => !coveredIds.has(id));
  const nextManualRanges: ManualPrivateEntry[] = [
    ...state.manualRanges.filter((m) => !coveredIds.has(m.id)),
    {
      id: manualId,
      start: effectiveStart,
      end: effectiveEnd,
      text: originalSlice,
      isDirect: true,
    },
  ];

  return {
    ...state,
    enabledIds: nextEnabledIds,
    manualRanges: nextManualRanges,
    previewText: nextPreviewText,
    chipSpans: nextChipSpans,
  };
}

export const MIN_REQUEST_CHARS = 15;
export const ANALYSE_TIMEOUT_MS = 25_000;
export const STILL_WORKING_DELAY_MS = 8_000;
const DEFAULT_RATE_LIMIT_COOLDOWN_SECONDS = 30;

const AI_UNAVAILABLE_NOTICE =
  "AI unavailable — showing rules-only fallback (vague terms, dates and missing decisions are checked; AI extraction is skipped).";

/**
 * Parses an HTTP `Retry-After` header (integer seconds or HTTP-date) into
 * positive seconds, or returns `null` when absent/invalid.
 */
export function parseRetryAfterSeconds(
  headerValue: string | null | undefined,
  nowMs = Date.now(),
): number | null {
  if (!headerValue) {
    return null;
  }
  const trimmed = headerValue.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number.parseInt(trimmed, 10);
    return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  }
  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs)) {
    return null;
  }
  const diffSeconds = Math.ceil((parsedMs - nowMs) / 1000);
  return diffSeconds > 0 ? diffSeconds : null;
}

function formatRetryAfterWait(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const mins = Math.ceil(seconds / 60);
  return `${mins} min (${seconds}s)`;
}

/**
 * Validates a client request before preparing a preview or sending to `/api/analyse`.
 * Returns `null` when valid, or a clear user-facing error message.
 */
export function validateRequestInput(
  text: string,
  emptyMessage = "Please paste a client request or choose an example first.",
  options?: { skipMinLength?: boolean; skipMaxLength?: boolean },
): string | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return emptyMessage;
  }
  if (!options?.skipMinLength && trimmed.length < MIN_REQUEST_CHARS) {
    return `Add a bit more detail (at least ${MIN_REQUEST_CHARS} characters)`;
  }
  if (!options?.skipMaxLength && text.length > MAX_REQUEST_CHARS) {
    return `Message is too long (${text.length} / ${MAX_REQUEST_CHARS} characters). Please shorten it before sending.`;
  }
  return null;
}

function validateSendRequest(
  textToSend: string,
  userSourceText: string,
): string | null {
  if (textToSend.trim().length === 0) {
    return "The preview text to send cannot be empty.";
  }
  const minError = validateRequestInput(
    userSourceText,
    "Please paste a client request or choose an example first.",
    { skipMaxLength: true },
  );
  if (minError !== null) {
    return minError;
  }
  return validateRequestInput(
    textToSend,
    "The preview text to send cannot be empty.",
    { skipMinLength: true },
  );
}

export type FetchAnalyseOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export type ExecuteAnalysisOptions = FetchAnalyseOptions & {
  stillWorkingDelayMs?: number;
  onStillWorking?: (active: boolean) => void;
  onRateLimit?: (info: {
    error: string;
    retryAfterSeconds: number | null;
  }) => void;
};

export type BakeryDemoAnalysisResult = {
  aiInput: AiInput;
  usedRecordedFallback: boolean;
  aborted: boolean;
};

type FetchAnalyseOnceResult = {
  result: AiInput;
  retryable: boolean;
  abortedByCaller: boolean;
  status?: number;
  retryAfterSeconds?: number | null;
};

async function fetchAnalyseOnce(
  requestText: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<FetchAnalyseOnceResult> {
  if (externalSignal?.aborted) {
    return {
      result: { ok: false, error: "Request cancelled." },
      retryable: false,
      abortedByCaller: true,
    };
  }

  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  let abortedByCaller = false;
  let onExternalAbort: (() => void) | undefined;

  const callerAbortPromise = externalSignal
    ? new Promise<never>((_, reject) => {
        onExternalAbort = () => {
          abortedByCaller = true;
          controller.abort();
          reject(new Error("Request cancelled."));
        };
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      })
    : null;
  callerAbortPromise?.catch(() => {});

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new Error("Request timed out reaching /api/analyse."));
    }, timeoutMs);
  });
  timeoutPromise.catch(() => {});

  try {
    const fetchPromise = fetchImpl("/api/analyse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: requestText }),
      signal: controller.signal,
    });
    // Prevent unhandled rejections if the underlying fetch settles after timeout.
    fetchPromise.catch(() => {});

    const response = await Promise.race(
      callerAbortPromise
        ? [fetchPromise, timeoutPromise, callerAbortPromise]
        : [fetchPromise, timeoutPromise],
    );

    const jsonPromise = response.json().catch(() => null) as Promise<unknown>;
    jsonPromise.catch(() => {});
    const payload = await Promise.race(
      callerAbortPromise
        ? [jsonPromise, timeoutPromise, callerAbortPromise]
        : [jsonPromise, timeoutPromise],
    );

    if (abortedByCaller || externalSignal?.aborted) {
      return {
        result: { ok: false, error: "Request cancelled." },
        retryable: false,
        abortedByCaller: true,
      };
    }

    if (!response.ok) {
      const parsedError = parseAnalyseResponse(payload);
      const baseError = parsedError.ok
        ? `HTTP ${response.status}`
        : parsedError.error;
      const retryAfterSeconds =
        response.status === 429
          ? parseRetryAfterSeconds(response.headers?.get?.("Retry-After"))
          : null;
      const error =
        response.status === 429 && retryAfterSeconds !== null
          ? `${baseError} Retry after ${formatRetryAfterWait(retryAfterSeconds)}.`
          : baseError;

      return {
        result: { ok: false, error },
        retryable: response.status >= 500,
        abortedByCaller,
        status: response.status,
        retryAfterSeconds,
      };
    }

    return {
      result: parseAnalyseResponse(payload),
      retryable: false,
      abortedByCaller,
      status: response.status,
      retryAfterSeconds: null,
    };
  } catch (error: unknown) {
    const isCallerAbort = abortedByCaller || Boolean(externalSignal?.aborted);
    const isAbort =
      timedOut ||
      controller.signal.aborted ||
      (error instanceof Error && error.name === "AbortError");
    return {
      result: {
        ok: false,
        error: isCallerAbort
          ? "Request cancelled."
          : isAbort
            ? "Request timed out reaching /api/analyse."
            : "Network error reaching /api/analyse.",
      },
      retryable: !isCallerAbort,
      abortedByCaller: isCallerAbort,
    };
  } finally {
    if (onExternalAbort) {
      externalSignal?.removeEventListener("abort", onExternalAbort);
    }
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Runs `/api/analyse` with an ~8 s timeout for the guided bakery demo tour,
 * falling back to the recorded real-model bakery response ONLY when the input
 * is the bakery example and the live call fails or exceeds the timeout.
 */
export async function executeBakeryDemoAnalysis(
  requestText: string,
  options: FetchAnalyseOptions = {},
): Promise<BakeryDemoAnalysisResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEMO_LIVE_TIMEOUT_MS;

  const { result, abortedByCaller } = await fetchAnalyseOnce(
    requestText,
    fetchImpl,
    timeoutMs,
    options.signal,
  );

  if (abortedByCaller || options.signal?.aborted) {
    return {
      aiInput: { ok: false, error: "Request cancelled." },
      usedRecordedFallback: false,
      aborted: true,
    };
  }

  if (result.ok) {
    return {
      aiInput: result,
      usedRecordedFallback: false,
      aborted: false,
    };
  }

  const recorded = getRecordedBakeryAiInput(requestText);
  if (recorded && recorded.ok) {
    return {
      aiInput: recorded,
      usedRecordedFallback: true,
      aborted: false,
    };
  }

  return {
    aiInput: result,
    usedRecordedFallback: false,
    aborted: false,
  };
}

async function runFetchAnalyseWithRetry(
  requestText: string,
  options: FetchAnalyseOptions = {},
): Promise<{
  result: AiInput;
  rateLimited: boolean;
  retryAfterSeconds: number | null;
}> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? ANALYSE_TIMEOUT_MS;
  const maxAttempts = 2;

  let lastResult: AiInput = {
    ok: false,
    error: "Network error reaching /api/analyse.",
  };

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (options.signal?.aborted) {
      return {
        result: { ok: false, error: "Request cancelled." },
        rateLimited: false,
        retryAfterSeconds: null,
      };
    }
    const { result, retryable, abortedByCaller, status, retryAfterSeconds } =
      await fetchAnalyseOnce(
        requestText,
        fetchImpl,
        timeoutMs,
        options.signal,
      );
    lastResult = result;
    if (abortedByCaller || !retryable) {
      return {
        result,
        rateLimited: status === 429,
        retryAfterSeconds: status === 429 ? (retryAfterSeconds ?? null) : null,
      };
    }
  }

  return {
    result: lastResult,
    rateLimited: false,
    retryAfterSeconds: null,
  };
}

/**
 * Sends `/api/analyse` with a 25 s client-side AbortController timeout and one
 * automatic retry on network error, timeout, or 5xx (never on 4xx/429).
 */
export async function fetchAnalyseWithRetry(
  requestText: string,
  options: FetchAnalyseOptions = {},
): Promise<AiInput> {
  const outcome = await runFetchAnalyseWithRetry(requestText, options);
  return outcome.result;
}

/**
 * Runs `fetchAnalyseWithRetry` while managing the 8 s "Still working..." timer.
 */
export async function executeAnalysisRequest(
  requestText: string,
  options: ExecuteAnalysisOptions = {},
): Promise<AiInput> {
  const stillWorkingDelayMs =
    options.stillWorkingDelayMs ?? STILL_WORKING_DELAY_MS;
  const { onStillWorking, onRateLimit } = options;

  let stillWorkingTimer: ReturnType<typeof setTimeout> | undefined;
  if (onStillWorking) {
    stillWorkingTimer = setTimeout(() => {
      onStillWorking(true);
    }, stillWorkingDelayMs);
  }

  try {
    const outcome = await runFetchAnalyseWithRetry(requestText, options);
    if (outcome.rateLimited && !outcome.result.ok) {
      onRateLimit?.({
        error: outcome.result.error,
        retryAfterSeconds: outcome.retryAfterSeconds,
      });
    }
    return outcome.result;
  } finally {
    if (stillWorkingTimer !== undefined) {
      clearTimeout(stillWorkingTimer);
    }
    onStillWorking?.(false);
  }
}

type UseAnalysisOptions = {
  requestText: string;
  initialAiInput: AiInput | null;
  onApplyAnalysis: (analysedText: string, nextAi: AiInput) => void;
  onChangeRequestText: (text: string) => void;
  onResetBriefState: () => void;
  onResetUi?: () => void;
  fetchImpl?: typeof fetch;
};

export function useAnalysis({
  requestText,
  initialAiInput,
  onApplyAnalysis,
  onChangeRequestText,
  onResetBriefState,
  onResetUi,
  fetchImpl,
}: UseAnalysisOptions) {
  const [maskResult, setMaskResult] = useState<MaskResult | null>(null);
  const [previewMaskState, setPreviewMaskState] =
    useState<PreviewMaskState | null>(null);
  const [previewText, setPreviewTextState] = useState<string>("");
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [stillWorking, setStillWorking] = useState<boolean>(false);
  const [progressStage, setProgressStage] = useState<ProgressStage>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(
    initialAiInput && !initialAiInput.ok ? AI_UNAVAILABLE_NOTICE : null,
  );
  const [rateLimitInfo, setRateLimitInfo] = useState<{
    message: string;
    retryAfterSeconds: number | null;
    retryAt: number;
  } | null>(null);
  const mountedRef = useRef(true);
  const nextManualIdRef = useRef(1);
  const runSeqRef = useRef(0);
  const activeControllerRef = useRef<AbortController | null>(null);
  const previewSourceRef = useRef<string | null>(null);

  function cancelActiveRun(): number {
    runSeqRef.current += 1;
    if (activeControllerRef.current) {
      activeControllerRef.current.abort();
      activeControllerRef.current = null;
    }
    return runSeqRef.current;
  }

  function isCurrentRun(seq: number): boolean {
    return mountedRef.current && seq === runSeqRef.current;
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runSeqRef.current += 1;
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!rateLimitInfo) {
      return;
    }
    const remainingMs = Math.max(0, rateLimitInfo.retryAt - Date.now());
    const timer = setTimeout(() => {
      if (mountedRef.current) {
        setRateLimitInfo(null);
      }
    }, remainingMs);
    return () => clearTimeout(timer);
  }, [rateLimitInfo]);

  function setPreviewText(nextText: string) {
    setPreviewTextState(nextText);
    setPreviewMaskState((prev) =>
      prev ? updatePreviewTextInState(prev, nextText) : prev,
    );
  }

  function cancelPreview() {
    previewSourceRef.current = null;
    setShowPreview(false);
    setMaskResult(null);
    setPreviewMaskState(null);
    setPreviewTextState("");
  }

  function cancelAnalysis() {
    cancelActiveRun();
    setIsLoading(false);
    setStillWorking(false);
    setProgressStage("idle");
    setErrorMsg(null);
  }

  function handleSelectExample(text: string) {
    cancelActiveRun();
    previewSourceRef.current = null;
    onChangeRequestText(text);
    setShowPreview(false);
    setMaskResult(null);
    setPreviewMaskState(null);
    setPreviewTextState("");
    setErrorMsg(null);
    setRateLimitInfo(null);
    setIsLoading(false);
    setStillWorking(false);
    setProgressStage("idle");
  }

  function handlePreparePreview(overrideText?: string) {
    const targetText = overrideText ?? requestText;
    const validationError = validateRequestInput(
      targetText,
      "Please paste a client request or choose an example first.",
      { skipMaxLength: true },
    );
    if (validationError !== null) {
      setErrorMsg(validationError);
      return;
    }
    setErrorMsg(null);
    previewSourceRef.current = targetText;
    const masked = maskPersonalInfo(targetText);
    const nextMaskState = createPreviewMaskState(masked.masked);
    setMaskResult(masked);
    setPreviewMaskState(nextMaskState);
    setPreviewTextState(nextMaskState.previewText);
    setShowPreview(true);
  }

  function handleRemoveChip(chipId: string) {
    setPreviewMaskState((prev) => {
      if (!prev) {
        return prev;
      }
      const next = removePreviewChipFromState(prev, chipId);
      setPreviewTextState(next.previewText);
      return next;
    });
  }

  function handleMarkPrivate(start: number, end: number) {
    const manualId = `private-${nextManualIdRef.current++}`;
    setPreviewMaskState((prev) => {
      if (!prev) {
        return prev;
      }
      const next = addManualPrivateRangeToState(prev, start, end, manualId);
      setPreviewTextState(next.previewText);
      return next;
    });
  }

  async function handleSendAndAnalyse(overrideText?: string): Promise<boolean> {
    const textToSend = overrideText ?? previewText;
    const userSourceText =
      overrideText ??
      (requestText.trim().length > 0
        ? requestText
        : (previewSourceRef.current ?? textToSend));
    const validationError = validateSendRequest(textToSend, userSourceText);
    if (validationError !== null) {
      setErrorMsg(validationError);
      return false;
    }

    const seq = cancelActiveRun();
    const controller = new AbortController();
    activeControllerRef.current = controller;

    if (overrideText !== undefined) {
      setShowPreview(false);
      setPreviewText(overrideText);
    }
    setErrorMsg(null);
    setAiNotice(null);
    setRateLimitInfo(null);
    setStillWorking(false);
    setIsLoading(true);
    setProgressStage("masked");
    setProgressStage("rules");
    setProgressStage("ai");

    let hitRateLimit = false;
    const nextAi = await executeAnalysisRequest(textToSend, {
      fetchImpl,
      signal: controller.signal,
      onStillWorking: (active) => {
        if (isCurrentRun(seq)) {
          setStillWorking(active);
        }
      },
      onRateLimit: ({ error, retryAfterSeconds }) => {
        if (!isCurrentRun(seq)) {
          return;
        }
        hitRateLimit = true;
        const cooldownSeconds =
          retryAfterSeconds !== null && retryAfterSeconds > 0
            ? retryAfterSeconds
            : DEFAULT_RATE_LIMIT_COOLDOWN_SECONDS;
        setRateLimitInfo({
          message: error,
          retryAfterSeconds,
          retryAt: Date.now() + cooldownSeconds * 1000,
        });
      },
    });

    if (activeControllerRef.current === controller) {
      activeControllerRef.current = null;
    }

    if (!isCurrentRun(seq) || controller.signal.aborted) {
      return false;
    }

    setProgressStage("verifying");

    if (!nextAi.ok) {
      setAiNotice(hitRateLimit ? nextAi.error : AI_UNAVAILABLE_NOTICE);
    } else {
      setAiNotice(null);
      setRateLimitInfo(null);
    }

    // IMPORTANT: run the pipeline against the MASKED preview text that was sent.
    onApplyAnalysis(textToSend, nextAi);
    setShowPreview(false);
    setIsLoading(false);
    setStillWorking(false);
    setProgressStage("idle");
    return true;
  }

  async function runBakeryDemoAnalysis(
    overrideText?: string,
    options?: {
      signal?: AbortSignal;
      cachedAiInput?: AiInput | null;
      cachedUsedFallback?: boolean;
    },
  ): Promise<BakeryDemoAnalysisResult> {
    const textToSend = overrideText ?? previewText;
    const userSourceText =
      overrideText ??
      (requestText.trim().length > 0
        ? requestText
        : (previewSourceRef.current ?? textToSend));
    const validationError = validateSendRequest(textToSend, userSourceText);
    if (validationError !== null) {
      setErrorMsg(validationError);
      return {
        aiInput: { ok: false, error: validationError },
        usedRecordedFallback: false,
        aborted: false,
      };
    }

    const seq = cancelActiveRun();

    if (overrideText !== undefined) {
      setShowPreview(false);
      setPreviewText(overrideText);
    }
    setErrorMsg(null);
    setAiNotice(null);
    setRateLimitInfo(null);
    setStillWorking(false);
    setShowPreview(false);

    if (options?.cachedAiInput) {
      if (options.signal?.aborted) {
        return {
          aiInput: { ok: false, error: "Request cancelled." },
          usedRecordedFallback: false,
          aborted: true,
        };
      }
      onApplyAnalysis(textToSend, options.cachedAiInput);
      setIsLoading(false);
      setProgressStage("idle");
      return {
        aiInput: options.cachedAiInput,
        usedRecordedFallback: Boolean(options.cachedUsedFallback),
        aborted: false,
      };
    }

    const controller = new AbortController();
    activeControllerRef.current = controller;
    let onExternalAbort: (() => void) | undefined;
    if (options?.signal) {
      if (options.signal.aborted) {
        controller.abort();
      } else {
        onExternalAbort = () => controller.abort();
        options.signal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }

    setIsLoading(true);
    setProgressStage("masked");
    setProgressStage("rules");
    setProgressStage("ai");

    let demoResult: BakeryDemoAnalysisResult;
    try {
      demoResult = await executeBakeryDemoAnalysis(textToSend, {
        fetchImpl,
        signal: controller.signal,
      });
    } finally {
      if (onExternalAbort) {
        options?.signal?.removeEventListener("abort", onExternalAbort);
      }
      if (activeControllerRef.current === controller) {
        activeControllerRef.current = null;
      }
    }

    if (!isCurrentRun(seq)) {
      return { ...demoResult, aborted: true };
    }

    if (
      demoResult.aborted ||
      controller.signal.aborted ||
      options?.signal?.aborted
    ) {
      setIsLoading(false);
      setStillWorking(false);
      setProgressStage("idle");
      return { ...demoResult, aborted: true };
    }

    setProgressStage("verifying");

    if (!demoResult.aiInput.ok) {
      setAiNotice(AI_UNAVAILABLE_NOTICE);
    } else {
      setAiNotice(null);
    }

    onApplyAnalysis(textToSend, demoResult.aiInput);
    setIsLoading(false);
    setStillWorking(false);
    setProgressStage("idle");
    return demoResult;
  }

  function getPreviewSnapshot() {
    return {
      maskResult,
      previewMaskState,
      previewText,
      showPreview,
      errorMsg,
      aiNotice,
    };
  }

  function restorePreviewSnapshot(snapshot: {
    maskResult: MaskResult | null;
    previewMaskState: PreviewMaskState | null;
    previewText: string;
    showPreview: boolean;
    errorMsg: string | null;
    aiNotice: string | null;
  }) {
    cancelActiveRun();
    setMaskResult(snapshot.maskResult);
    setPreviewMaskState(snapshot.previewMaskState);
    setPreviewTextState(snapshot.previewText);
    setShowPreview(snapshot.showPreview);
    setErrorMsg(snapshot.errorMsg);
    setAiNotice(snapshot.aiNotice);
    setRateLimitInfo(null);
    setIsLoading(false);
    setStillWorking(false);
    setProgressStage("idle");
  }

  function handleClear() {
    cancelActiveRun();
    previewSourceRef.current = null;
    onResetBriefState();
    setMaskResult(null);
    setPreviewMaskState(null);
    setPreviewTextState("");
    setShowPreview(false);
    setErrorMsg(null);
    setAiNotice(null);
    setRateLimitInfo(null);
    setIsLoading(false);
    setStillWorking(false);
    setProgressStage("idle");
    onResetUi?.();
  }

  const maskedSummary = maskResult ? summarizeMaskedItems(maskResult.items) : [];
  const removableChips = getRemovablePreviewChips(previewMaskState);

  return {
    maskResult,
    previewMaskState,
    removableChips,
    previewText,
    setPreviewText,
    showPreview,
    setShowPreview,
    cancelPreview,
    cancelAnalysis,
    maskedSummary,
    isLoading,
    stillWorking,
    progressStage,
    errorMsg,
    aiNotice,
    isRateLimited: rateLimitInfo !== null,
    rateLimitMessage: rateLimitInfo?.message ?? null,
    retryAfterSeconds: rateLimitInfo?.retryAfterSeconds ?? null,
    handleSelectExample,
    handlePreparePreview,
    handleRemoveChip,
    handleMarkPrivate,
    handleSendAndAnalyse,
    runBakeryDemoAnalysis,
    getPreviewSnapshot,
    restorePreviewSnapshot,
    handleClear,
  };
}
