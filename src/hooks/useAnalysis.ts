import { useEffect, useRef, useState } from "react";
import {
  DEMO_LIVE_TIMEOUT_MS,
  getRecordedBakeryAiInput,
} from "../demo/bakeryRecorded";
import { maskPersonalInfo, type MaskResult } from "../core/mask";
import {
  applyNameAndAddressMasksDetailed,
  detectNamesAndAddresses,
  mapMaskedRangeToOriginal,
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
};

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
  };
}

/**
 * Returns the active removable chips (detected names/addresses plus manual private spans).
 */
export function getRemovablePreviewChips(state: PreviewMaskState | null): PreviewChip[] {
  if (!state) {
    return [];
  }
  const enabledSet = new Set(state.enabledIds);
  const detectionChips: PreviewChip[] = state.detections
    .filter((d) => enabledSet.has(d.id))
    .map((d) => ({ id: d.id, kind: d.kind, text: d.text }));
  const manualChips: PreviewChip[] = state.manualRanges.map((m) => ({
    id: m.id,
    kind: "private",
    text: m.text,
  }));
  return [...detectionChips, ...manualChips];
}

function replaceNthPlaceholder(
  text: string,
  placeholder: string,
  occurrenceIndex: number,
  replacement: string,
): string {
  let searchFrom = 0;
  let seen = 0;
  while (searchFrom <= text.length) {
    const idx = text.indexOf(placeholder, searchFrom);
    if (idx === -1) {
      return text;
    }
    if (seen === occurrenceIndex) {
      return `${text.slice(0, idx)}${replacement}${text.slice(idx + placeholder.length)}`;
    }
    seen += 1;
    searchFrom = idx + placeholder.length;
  }
  return text;
}

/**
 * Removes an active name/address/private chip from the preview state, restoring
 * that item's original text while keeping all other masks intact.
 */
export function removePreviewChipFromState(
  state: PreviewMaskState,
  chipId: string,
): PreviewMaskState {
  const removedDetection = state.detections.find(
    (d) => d.id === chipId && state.enabledIds.includes(d.id),
  );
  const removedManual = state.manualRanges.find((m) => m.id === chipId);
  if (!removedDetection && !removedManual) {
    return state;
  }

  const nextEnabledIds = state.enabledIds.filter((id) => id !== chipId);
  const nextManualRanges = state.manualRanges.filter((m) => m.id !== chipId);

  if (
    state.previewText === state.lastApplied.masked &&
    !removedManual?.isDirect
  ) {
    const nextApplied = applyNameAndAddressMasksDetailed(
      state.baseMaskedText,
      state.detections,
      nextEnabledIds,
      nextManualRanges,
    );
    return {
      ...state,
      enabledIds: nextEnabledIds,
      manualRanges: nextManualRanges,
      lastApplied: nextApplied,
      previewText: nextApplied.masked,
    };
  }

  let nextPreviewText = state.previewText;
  if (removedDetection) {
    const placeholder =
      removedDetection.kind === "name" ? "[name]" : "[address]";
    const sameKindActive = state.detections.filter(
      (d) => d.kind === removedDetection.kind && state.enabledIds.includes(d.id),
    );
    const occIdx = Math.max(
      0,
      sameKindActive.findIndex((d) => d.id === chipId),
    );
    nextPreviewText = replaceNthPlaceholder(
      nextPreviewText,
      placeholder,
      occIdx,
      removedDetection.text,
    );
  } else if (removedManual) {
    const occIdx = Math.max(
      0,
      state.manualRanges.findIndex((m) => m.id === chipId),
    );
    nextPreviewText = replaceNthPlaceholder(
      nextPreviewText,
      "[private]",
      occIdx,
      removedManual.text,
    );
  }

  return {
    ...state,
    enabledIds: nextEnabledIds,
    manualRanges: nextManualRanges,
    previewText: nextPreviewText,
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

  if (state.previewText === state.lastApplied.masked) {
    const mapped = mapMaskedRangeToOriginal(
      state.lastApplied.segments,
      start,
      end,
    );
    if (mapped) {
      const origSlice = state.baseMaskedText.slice(mapped.start, mapped.end);
      const nextEnabledIds = state.enabledIds.filter((id) => {
        const det = state.detections.find((d) => d.id === id);
        if (!det) return false;
        return !(mapped.start < det.end && mapped.end > det.start);
      });
      const nextManualRanges: ManualPrivateEntry[] = [
        ...state.manualRanges,
        {
          id: manualId,
          start: mapped.start,
          end: mapped.end,
          text: origSlice,
        },
      ];
      const nextApplied = applyNameAndAddressMasksDetailed(
        state.baseMaskedText,
        state.detections,
        nextEnabledIds,
        nextManualRanges,
      );
      return {
        ...state,
        enabledIds: nextEnabledIds,
        manualRanges: nextManualRanges,
        lastApplied: nextApplied,
        previewText: nextApplied.masked,
      };
    }
  }

  const nextPreviewText = `${state.previewText.slice(0, start)}[private]${state.previewText.slice(end)}`;
  return {
    ...state,
    manualRanges: [
      ...state.manualRanges,
      {
        id: manualId,
        start,
        end,
        text: selectedSlice,
        isDirect: true,
      },
    ],
    previewText: nextPreviewText,
  };
}

export const MIN_REQUEST_CHARS = 15;
export const ANALYSE_TIMEOUT_MS = 25_000;
export const STILL_WORKING_DELAY_MS = 8_000;

const AI_UNAVAILABLE_NOTICE =
  "AI unavailable — showing rules-only fallback (only vague terms and dates are checked; AI extraction and follow-up questions are skipped).";

/**
 * Validates a client request before preparing a preview or sending to `/api/analyse`.
 * Returns `null` when valid, or a clear user-facing error message.
 */
export function validateRequestInput(
  text: string,
  emptyMessage = "Please paste a client request or choose an example first.",
): string | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return emptyMessage;
  }
  if (trimmed.length < MIN_REQUEST_CHARS) {
    return `Add a bit more detail (at least ${MIN_REQUEST_CHARS} characters)`;
  }
  if (text.length > MAX_REQUEST_CHARS) {
    return `Message is too long (${text.length} / ${MAX_REQUEST_CHARS} characters). Please shorten it before sending.`;
  }
  return null;
}

export type FetchAnalyseOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export type ExecuteAnalysisOptions = FetchAnalyseOptions & {
  stillWorkingDelayMs?: number;
  onStillWorking?: (active: boolean) => void;
};

export type BakeryDemoAnalysisResult = {
  aiInput: AiInput;
  usedRecordedFallback: boolean;
  aborted: boolean;
};

async function fetchAnalyseOnce(
  requestText: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<{ result: AiInput; retryable: boolean; abortedByCaller: boolean }> {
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

  const onExternalAbort = () => {
    abortedByCaller = true;
    controller.abort();
  };
  externalSignal?.addEventListener("abort", onExternalAbort, { once: true });

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new Error("Request timed out reaching /api/analyse."));
    }, timeoutMs);
  });

  try {
    const fetchPromise = fetchImpl("/api/analyse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: requestText }),
      signal: controller.signal,
    });
    // Prevent unhandled rejections if the underlying fetch settles after timeout.
    fetchPromise.catch(() => {});

    const response = await Promise.race([fetchPromise, timeoutPromise]);

    const jsonPromise = response.json().catch(() => null) as Promise<unknown>;
    jsonPromise.catch(() => {});
    const payload = await Promise.race([jsonPromise, timeoutPromise]);

    if (!response.ok) {
      const parsedError = parseAnalyseResponse(payload);
      const error = parsedError.ok
        ? `HTTP ${response.status}`
        : parsedError.error;
      return {
        result: { ok: false, error },
        retryable: response.status >= 500,
        abortedByCaller,
      };
    }

    return {
      result: parseAnalyseResponse(payload),
      retryable: false,
      abortedByCaller,
    };
  } catch (error: unknown) {
    const isAbort =
      timedOut ||
      controller.signal.aborted ||
      (error instanceof Error && error.name === "AbortError");
    return {
      result: {
        ok: false,
        error: abortedByCaller
          ? "Request cancelled."
          : isAbort
            ? "Request timed out reaching /api/analyse."
            : "Network error reaching /api/analyse.",
      },
      retryable: !abortedByCaller,
      abortedByCaller,
    };
  } finally {
    externalSignal?.removeEventListener("abort", onExternalAbort);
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

/**
 * Sends `/api/analyse` with a 25 s client-side AbortController timeout and one
 * automatic retry on network error, timeout, or 5xx (never on 4xx/429).
 */
export async function fetchAnalyseWithRetry(
  requestText: string,
  options: FetchAnalyseOptions = {},
): Promise<AiInput> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? ANALYSE_TIMEOUT_MS;
  const maxAttempts = 2;

  let lastResult: AiInput = {
    ok: false,
    error: "Network error reaching /api/analyse.",
  };

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { result, retryable } = await fetchAnalyseOnce(
      requestText,
      fetchImpl,
      timeoutMs,
    );
    lastResult = result;
    if (!retryable) {
      return result;
    }
  }

  return lastResult;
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
  const { onStillWorking } = options;

  let stillWorkingTimer: ReturnType<typeof setTimeout> | undefined;
  if (onStillWorking) {
    stillWorkingTimer = setTimeout(() => {
      onStillWorking(true);
    }, stillWorkingDelayMs);
  }

  try {
    return await fetchAnalyseWithRetry(requestText, options);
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
  const mountedRef = useRef(true);
  const nextManualIdRef = useRef(1);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function setPreviewText(nextText: string) {
    setPreviewTextState(nextText);
    setPreviewMaskState((prev) =>
      prev ? { ...prev, previewText: nextText } : prev,
    );
  }

  function handleSelectExample(text: string) {
    onChangeRequestText(text);
    setShowPreview(false);
    setMaskResult(null);
    setPreviewMaskState(null);
    setPreviewTextState("");
    setErrorMsg(null);
  }

  function handlePreparePreview(overrideText?: string) {
    const targetText = overrideText ?? requestText;
    const validationError = validateRequestInput(
      targetText,
      "Please paste a client request or choose an example first.",
    );
    if (validationError !== null) {
      setErrorMsg(validationError);
      return;
    }
    setErrorMsg(null);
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
    const validationError = validateRequestInput(
      textToSend,
      "The preview text to send cannot be empty.",
    );
    if (validationError !== null) {
      setErrorMsg(validationError);
      return false;
    }

    if (overrideText !== undefined) {
      setPreviewText(overrideText);
    }
    setErrorMsg(null);
    setAiNotice(null);
    setStillWorking(false);
    setIsLoading(true);
    setProgressStage("masked");
    setProgressStage("rules");
    setProgressStage("ai");

    const nextAi = await executeAnalysisRequest(textToSend, {
      fetchImpl,
      onStillWorking: (active) => {
        if (mountedRef.current) {
          setStillWorking(active);
        }
      },
    });

    if (!mountedRef.current) {
      return true;
    }

    setProgressStage("verifying");

    if (!nextAi.ok) {
      setAiNotice(AI_UNAVAILABLE_NOTICE);
    } else {
      setAiNotice(null);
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
    const validationError = validateRequestInput(
      textToSend,
      "The preview text to send cannot be empty.",
    );
    if (validationError !== null) {
      setErrorMsg(validationError);
      return {
        aiInput: { ok: false, error: validationError },
        usedRecordedFallback: false,
        aborted: false,
      };
    }

    if (overrideText !== undefined) {
      setPreviewText(overrideText);
    }
    setErrorMsg(null);
    setAiNotice(null);
    setStillWorking(false);
    setShowPreview(false);

    if (options?.cachedAiInput) {
      onApplyAnalysis(textToSend, options.cachedAiInput);
      setIsLoading(false);
      setProgressStage("idle");
      return {
        aiInput: options.cachedAiInput,
        usedRecordedFallback: Boolean(options.cachedUsedFallback),
        aborted: false,
      };
    }

    setIsLoading(true);
    setProgressStage("masked");
    setProgressStage("rules");
    setProgressStage("ai");

    const demoResult = await executeBakeryDemoAnalysis(textToSend, {
      fetchImpl,
      signal: options?.signal,
    });

    if (!mountedRef.current) {
      return { ...demoResult, aborted: true };
    }

    if (demoResult.aborted || options?.signal?.aborted) {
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
    setMaskResult(snapshot.maskResult);
    setPreviewMaskState(snapshot.previewMaskState);
    setPreviewTextState(snapshot.previewText);
    setShowPreview(snapshot.showPreview);
    setErrorMsg(snapshot.errorMsg);
    setAiNotice(snapshot.aiNotice);
    setIsLoading(false);
    setStillWorking(false);
    setProgressStage("idle");
  }

  function handleClear() {
    onResetBriefState();
    setMaskResult(null);
    setPreviewMaskState(null);
    setPreviewTextState("");
    setShowPreview(false);
    setErrorMsg(null);
    setAiNotice(null);
    setStillWorking(false);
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
    maskedSummary,
    isLoading,
    stillWorking,
    progressStage,
    errorMsg,
    aiNotice,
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
