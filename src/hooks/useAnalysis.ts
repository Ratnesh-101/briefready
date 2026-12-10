import { useState } from "react";
import { maskPersonalInfo, type MaskResult } from "../core/mask";
import {
  parseAnalyseResponse,
  summarizeMaskedItems,
  type AiInput,
} from "../pipeline";

export type ProgressStage = "idle" | "masked" | "rules" | "ai" | "verifying";

const AI_UNAVAILABLE_NOTICE =
  "AI unavailable — showing rules-only fallback (only vague terms and dates are checked; AI extraction and follow-up questions are skipped).";

type UseAnalysisOptions = {
  requestText: string;
  initialAiInput: AiInput | null;
  onApplyAnalysis: (analysedText: string, nextAi: AiInput) => void;
  onChangeRequestText: (text: string) => void;
  onResetBriefState: () => void;
  onResetUi?: () => void;
};

export function useAnalysis({
  requestText,
  initialAiInput,
  onApplyAnalysis,
  onChangeRequestText,
  onResetBriefState,
  onResetUi,
}: UseAnalysisOptions) {
  const [maskResult, setMaskResult] = useState<MaskResult | null>(null);
  const [previewText, setPreviewText] = useState<string>("");
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [progressStage, setProgressStage] = useState<ProgressStage>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(
    initialAiInput && !initialAiInput.ok ? AI_UNAVAILABLE_NOTICE : null,
  );

  function handleSelectExample(text: string) {
    onChangeRequestText(text);
    setShowPreview(false);
    setMaskResult(null);
    setPreviewText("");
    setErrorMsg(null);
  }

  function handlePreparePreview(overrideText?: string) {
    const targetText = overrideText ?? requestText;
    if (targetText.trim().length === 0) {
      setErrorMsg("Please paste a client request or choose an example first.");
      return;
    }
    setErrorMsg(null);
    const masked = maskPersonalInfo(targetText);
    setMaskResult(masked);
    setPreviewText(masked.masked);
    setShowPreview(true);
  }

  async function handleSendAndAnalyse(overrideText?: string) {
    const textToSend = overrideText ?? previewText;
    if (textToSend.trim().length === 0) {
      setErrorMsg("The preview text to send cannot be empty.");
      return;
    }

    if (overrideText !== undefined) {
      setPreviewText(overrideText);
    }
    setErrorMsg(null);
    setAiNotice(null);
    setIsLoading(true);
    setProgressStage("masked");
    setProgressStage("rules");

    let nextAi: AiInput;
    try {
      setProgressStage("ai");
      const response = await fetch("/api/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: textToSend }),
      });

      setProgressStage("verifying");
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const parsedError = parseAnalyseResponse(payload);
        nextAi = {
          ok: false,
          error: parsedError.ok ? `HTTP ${response.status}` : parsedError.error,
        };
      } else {
        nextAi = parseAnalyseResponse(payload);
      }
    } catch {
      setProgressStage("verifying");
      nextAi = { ok: false, error: "Network error reaching /api/analyse." };
    }

    if (!nextAi.ok) {
      setAiNotice(AI_UNAVAILABLE_NOTICE);
    } else {
      setAiNotice(null);
    }

    // IMPORTANT: run the pipeline against the MASKED preview text that was sent.
    onApplyAnalysis(textToSend, nextAi);
    setShowPreview(false);
    setIsLoading(false);
    setProgressStage("idle");
  }

  function handleClear() {
    onResetBriefState();
    setMaskResult(null);
    setPreviewText("");
    setShowPreview(false);
    setErrorMsg(null);
    setAiNotice(null);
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
    progressStage,
    errorMsg,
    aiNotice,
    handleSelectExample,
    handlePreparePreview,
    handleSendAndAnalyse,
    handleClear,
  };
}
