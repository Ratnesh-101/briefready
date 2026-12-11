import { useEffect, useRef, useState } from "react";
import { maskPersonalInfo, type MaskResult } from "../core/mask";
import { MAX_REQUEST_CHARS } from "../core/types";
import {
  parseAnalyseResponse,
  summarizeMaskedItems,
  type AiInput,
} from "../pipeline";

export type ProgressStage = "idle" | "masked" | "rules" | "ai" | "verifying";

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
};

export type ExecuteAnalysisOptions = FetchAnalyseOptions & {
  stillWorkingDelayMs?: number;
  onStillWorking?: (active: boolean) => void;
};

async function fetchAnalyseOnce(
  requestText: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<{ result: AiInput; retryable: boolean }> {
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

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
      };
    }

    return {
      result: parseAnalyseResponse(payload),
      retryable: false,
    };
  } catch (error: unknown) {
    const isAbort =
      timedOut ||
      controller.signal.aborted ||
      (error instanceof Error && error.name === "AbortError");
    return {
      result: {
        ok: false,
        error: isAbort
          ? "Request timed out reaching /api/analyse."
          : "Network error reaching /api/analyse.",
      },
      retryable: true,
    };
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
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
  const [previewText, setPreviewText] = useState<string>("");
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [stillWorking, setStillWorking] = useState<boolean>(false);
  const [progressStage, setProgressStage] = useState<ProgressStage>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(
    initialAiInput && !initialAiInput.ok ? AI_UNAVAILABLE_NOTICE : null,
  );
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function handleSelectExample(text: string) {
    onChangeRequestText(text);
    setShowPreview(false);
    setMaskResult(null);
    setPreviewText("");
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
    setMaskResult(masked);
    setPreviewText(masked.masked);
    setShowPreview(true);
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

  function handleClear() {
    onResetBriefState();
    setMaskResult(null);
    setPreviewText("");
    setShowPreview(false);
    setErrorMsg(null);
    setAiNotice(null);
    setStillWorking(false);
    onResetUi?.();
  }

  const maskedSummary = maskResult ? summarizeMaskedItems(maskResult.items) : [];

  return {
    maskResult,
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
    handleSendAndAnalyse,
    handleClear,
  };
}
