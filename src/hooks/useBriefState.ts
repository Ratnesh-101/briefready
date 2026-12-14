import { useEffect, useMemo, useRef, useState } from "react";
import type { SummaryCounts } from "../components/layout/SummaryStrip";
import type { ReplyFeedback } from "../components/ReplyBox";
import type { SpreadMode } from "../components/SpreadPanel";
import type { Brief } from "../core/brief";
import {
  activeQuestionList,
  freezeQuestionList,
  type Question,
} from "../core/questions";
import { parseReply } from "../core/replyparser";
import { countSummaryTiles } from "../core/summaryCounts";
import {
  budgetFlag,
  estimateSpread,
  PRESETS,
  type RatePreset,
} from "../core/spread";
import type { Label, VerifiedPoint } from "../core/verifier";
import {
  applyLabelOverrides,
  applyReplyPoints,
  deriveSpreadInput,
  mergeReplyAnswers,
  orderQuestionsBySpread,
  parseBudgetMaxRupees,
  recomputeFromPoints,
  runPipeline,
  type AiInput,
  type LabelOverride,
  type PipelinePoint,
} from "../pipeline";
import {
  clearPersistedState,
  clonePreset,
  loadPersistedState,
  savePersistedState,
  STORAGE_KEY,
  type PersistedState,
} from "../state/persistence";

export type BriefStateSnapshot = {
  persisted: PersistedState;
  replyText: string;
  replyFeedback: ReplyFeedback | null;
  briefVersion: "v1" | "v2";
  selectedPointId: string | null;
};
export function readRawPersistedStorage(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function restoreRawPersistedStorage(rawStorage: string | null): void {
  try {
    if (rawStorage === null) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, rawStorage);
    }
  } catch {
    // Ignore storage errors.
  }
}

export type UseBriefStateOptions = {
  pausePersistence?: boolean;
};

export function useBriefState(options: UseBriefStateOptions = {}) {
  const { pausePersistence = false } = options;
  const initial = useMemo(() => loadPersistedState(), []);

  const [requestText, setRequestText] = useState<string>(initial.requestText);
  const [analysedText, setAnalysedText] = useState<string | null>(
    initial.analysedText,
  );
  const [aiInput, setAiInput] = useState<AiInput | null>(initial.aiInput);
  const [labelOverrides, setLabelOverrides] = useState<
    Record<string, LabelOverride>
  >(initial.labelOverrides);
  const [briefEdits, setBriefEdits] = useState<Record<string, string>>(
    initial.briefEdits,
  );
  const [replyPoints, setReplyPoints] = useState<PipelinePoint[]>(
    initial.replyPoints,
  );
  const [replyText, setReplyText] = useState<string>("");
  const [replyFeedback, setReplyFeedback] = useState<ReplyFeedback | null>(
    null,
  );
  const [briefVersion, setBriefVersion] = useState<"v1" | "v2">("v2");
  const [spreadMode, setSpreadMode] = useState<SpreadMode>(initial.spreadMode);
  const [spreadRates, setSpreadRates] = useState<RatePreset>(
    initial.spreadRates,
  );
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [frozenQuestions, setFrozenQuestions] = useState<Question[] | null>(
    initial.frozenQuestions ?? null,
  );
  const skipPersistJsonRef = useRef<string | null>(null);

  // Persist request text, edits, and spread preset/rates safely in localStorage.
  useEffect(() => {
    if (pausePersistence) {
      return;
    }
    const payload: PersistedState = {
      requestText,
      analysedText,
      aiInput,
      labelOverrides,
      briefEdits,
      replyPoints,
      spreadMode,
      spreadRates,
      frozenQuestions,
    };
    if (skipPersistJsonRef.current !== null) {
      if (JSON.stringify(payload) === skipPersistJsonRef.current) {
        return;
      }
      skipPersistJsonRef.current = null;
    }
    savePersistedState(payload);
  }, [
    pausePersistence,
    requestText,
    analysedText,
    aiInput,
    labelOverrides,
    briefEdits,
    replyPoints,
    spreadMode,
    spreadRates,
    frozenQuestions,
  ]);

  const basePipelineState = useMemo(() => {
    if (analysedText === null || aiInput === null) {
      return { value: null, error: false };
    }
    try {
      return { value: runPipeline(analysedText, aiInput), error: false };
    } catch {
      return { value: null, error: true };
    }
  }, [analysedText, aiInput]);
  const basePipeline = basePipelineState.value;

  const v1State = useMemo(() => {
    if (!basePipeline || analysedText === null) {
      return { value: null, error: false };
    }
    try {
      const hasOverrides = Object.keys(labelOverrides).length > 0;
      if (!hasOverrides) {
        return {
          value: {
            points: basePipeline.verified.points as PipelinePoint[],
            droppedCount: basePipeline.verified.dropped.length,
            checklist: basePipeline.checklist,
            brief: basePipeline.brief,
            questions: basePipeline.questions,
            vague: basePipeline.vague,
            aiAvailable: basePipeline.aiAvailable,
          },
          error: false,
        };
      }

      const points = applyLabelOverrides(
        basePipeline.verified.points,
        labelOverrides,
      );
      const recomputed = recomputeFromPoints(
        analysedText,
        points,
        basePipeline.aiAvailable,
      );
      return {
        value: {
          points: points as PipelinePoint[],
          droppedCount: basePipeline.verified.dropped.length,
          checklist: recomputed.checklist,
          brief: recomputed.brief,
          questions: recomputed.questions,
          vague: recomputed.vague,
          aiAvailable: basePipeline.aiAvailable,
        },
        error: false,
      };
    } catch {
      return { value: null, error: true };
    }
  }, [basePipeline, analysedText, labelOverrides]);
  const v1Result = v1State.value;

  const hasReplyV2 = replyPoints.length > 0;
  const effectiveBriefVersion: "v1" | "v2" = hasReplyV2 ? briefVersion : "v1";

  const computedState = useMemo(() => {
    if (!v1Result || analysedText === null) {
      return { value: null, error: false };
    }
    if (replyPoints.length === 0) {
      return { value: v1Result, error: false };
    }
    try {
      const { points, activePoints } = applyReplyPoints(
        v1Result.points,
        replyPoints,
      );
      const recomputed = recomputeFromPoints(
        analysedText,
        activePoints,
        v1Result.aiAvailable,
      );
      return {
        value: {
          points,
          droppedCount: v1Result.droppedCount,
          checklist: recomputed.checklist,
          brief: recomputed.brief,
          questions: recomputed.questions,
          vague: recomputed.vague,
          aiAvailable: v1Result.aiAvailable,
        },
        error: false,
      };
    } catch {
      return { value: null, error: true };
    }
  }, [v1Result, analysedText, replyPoints]);
  const computedResult = computedState.value;

  const displayedBrief = useMemo<Brief | null>(() => {
    if (!computedResult) {
      return null;
    }
    if (hasReplyV2 && v1Result && effectiveBriefVersion === "v1") {
      return v1Result.brief;
    }
    return {
      sections: computedResult.brief.sections.map((section, sectionIndex) => ({
        heading: section.heading,
        lines: section.lines.map((line, lineIndex) => {
          const key = `${sectionIndex}:${lineIndex}`;
          return briefEdits[key] ?? line;
        }),
      })),
    };
  }, [computedResult, hasReplyV2, v1Result, effectiveBriefVersion, briefEdits]);

  const summaryCounts = useMemo<SummaryCounts>(() => {
    if (!computedResult) {
      return { confirmed: 0, unclear: 0, excluded: 0, missing: 0, vague: 0 };
    }
    return {
      ...countSummaryTiles(computedResult.points, computedResult.checklist),
      vague: computedResult.vague.length,
    };
  }, [computedResult]);

  const replySummary = useMemo<string | null>(() => {
    if (!replyFeedback) {
      return null;
    }
    const answerWord = replyFeedback.appliedCount === 1 ? "answer" : "answers";
    return `Applied ${replyFeedback.appliedCount} ${answerWord}, ${replyFeedback.unresolved.length} still open`;
  }, [replyFeedback]);

  const activePreset = spreadMode === "off" ? null : spreadRates;

  const spreadInputState = useMemo(() => {
    if (!computedResult || analysedText === null) {
      return { value: null, error: false };
    }
    try {
      return {
        value: deriveSpreadInput(analysedText, computedResult.checklist),
        error: false,
      };
    } catch {
      return { value: null, error: true };
    }
  }, [computedResult, analysedText]);
  const spreadInput = spreadInputState.value;

  const spreadState = useMemo(() => {
    if (!activePreset || !spreadInput) {
      return { value: null, error: false };
    }
    try {
      return { value: estimateSpread(spreadInput, activePreset), error: false };
    } catch {
      return { value: null, error: true };
    }
  }, [activePreset, spreadInput]);
  const spread = spreadState.value;

  const pipelineError = Boolean(
    basePipelineState.error ||
      v1State.error ||
      computedState.error ||
      spreadInputState.error ||
      spreadState.error,
  );

  const clientBudgetMax = useMemo(() => {
    if (!computedResult) {
      return null;
    }
    return parseBudgetMaxRupees(computedResult.checklist);
  }, [computedResult]);

  const spreadBudgetWarning = useMemo(() => {
    if (!spread) {
      return null;
    }
    return budgetFlag(clientBudgetMax, spread);
  }, [clientBudgetMax, spread]);

  const liveQuestions = useMemo(() => {
    if (!computedResult || !computedResult.aiAvailable) {
      return [];
    }
    if (!activePreset || !spreadInput) {
      return computedResult.questions;
    }
    return orderQuestionsBySpread(
      computedResult.checklist,
      spreadInput,
      activePreset,
    );
  }, [computedResult, activePreset, spreadInput]);

  // The numbers the client sees are frozen the first time the list is shown, so
  // effort ordering or later checklist changes never renumber them.
  useEffect(() => {
    const next = freezeQuestionList(frozenQuestions, liveQuestions);
    if (next !== frozenQuestions) {
      setFrozenQuestions(next);
    }
  }, [frozenQuestions, liveQuestions]);

  const activeQuestions = useMemo(
    () => activeQuestionList(frozenQuestions, liveQuestions),
    [frozenQuestions, liveQuestions],
  );

  function handleToggleOverride(point: VerifiedPoint) {
    if (!basePipeline) {
      return;
    }
    const basePoint = basePipeline.verified.points.find(
      (p) => p.id === point.id,
    );
    const nextLabel: Label =
      point.label === "confirmed" ? "unclear" : "confirmed";

    setLabelOverrides((prev) => {
      const next = { ...prev };
      if (basePoint && basePoint.label === nextLabel) {
        delete next[point.id];
      } else {
        next[point.id] = { label: nextLabel };
      }
      return next;
    });
    // Reset manual line edits so the recomputed brief reflects the overridden label.
    setBriefEdits({});
  }

  function handleChangeOverrideReason(pointId: string, reason: string) {
    setLabelOverrides((prev) => {
      const existing = prev[pointId];
      if (!existing) {
        return prev;
      }
      return {
        ...prev,
        [pointId]: {
          label: existing.label,
          ...(reason.length > 0 ? { reason } : {}),
        },
      };
    });
    setBriefEdits({});
  }

  function handleEditBriefLine(key: string, value: string) {
    setBriefEdits((prev) => ({ ...prev, [key]: value }));
  }

  function handleResetBriefEdits() {
    setBriefEdits({});
  }

  function handleApplyReply(rawReply: string) {
    if (!computedResult) {
      return;
    }
    const parsed = parseReply(rawReply, activeQuestions);
    setReplyFeedback({
      appliedCount: parsed.answers.length,
      unresolved: parsed.unresolved,
    });

    if (parsed.answers.length > 0) {
      setReplyPoints((prev) =>
        mergeReplyAnswers(prev, parsed.answers, rawReply),
      );
      setBriefEdits({});
      setBriefVersion("v2");
      setReplyText("");
    }
  }

  function handleSelectSpreadPreset(nextMode: SpreadMode) {
    setSpreadMode(nextMode);
    if (nextMode === "student" || nextMode === "mid" || nextMode === "studio") {
      setSpreadRates(clonePreset(PRESETS[nextMode]));
    } else if (nextMode === "custom") {
      setSpreadRates((prev) => ({ ...prev, name: "Custom (your rates)" }));
    }
  }

  function handleChangeSpreadRates(nextRates: RatePreset) {
    setSpreadMode("custom");
    setSpreadRates({ ...nextRates, name: "Custom (your rates)" });
  }

  function applyAnalysisResult(nextAnalysedText: string, nextAi: AiInput) {
    // IMPORTANT: run the pipeline against the MASKED preview text that was sent.
    setAnalysedText(nextAnalysedText);
    setAiInput(nextAi);
    setFrozenQuestions(null);
    setLabelOverrides({});
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  function resetBriefState() {
    skipPersistJsonRef.current = null;
    clearPersistedState();
    setRequestText("");
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setLabelOverrides({});
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setSpreadMode("off");
    setSpreadRates(clonePreset(PRESETS.mid));
    setSelectedPointId(null);
  }

  function getSnapshot(): BriefStateSnapshot {
    return {
      persisted: {
        requestText,
        analysedText,
        aiInput,
        labelOverrides: { ...labelOverrides },
        briefEdits: { ...briefEdits },
        replyPoints: [...replyPoints],
        spreadMode,
        spreadRates: clonePreset(spreadRates),
        frozenQuestions,
      },
      replyText,
      replyFeedback,
      briefVersion,
      selectedPointId,
    };
  }

  function restoreSnapshot(
    snapshot: BriefStateSnapshot,
    rawStorage: string | null,
  ) {
    const { persisted } = snapshot;
    skipPersistJsonRef.current = JSON.stringify(persisted);
    restoreRawPersistedStorage(rawStorage);
    setRequestText(persisted.requestText);
    setAnalysedText(persisted.analysedText);
    setAiInput(persisted.aiInput);
    setFrozenQuestions(persisted.frozenQuestions ?? null);
    setLabelOverrides(persisted.labelOverrides);
    setBriefEdits(persisted.briefEdits);
    setReplyPoints(persisted.replyPoints);
    setSpreadMode(persisted.spreadMode);
    setSpreadRates(clonePreset(persisted.spreadRates));
    setReplyText(snapshot.replyText);
    setReplyFeedback(snapshot.replyFeedback);
    setBriefVersion(snapshot.briefVersion);
    setSelectedPointId(snapshot.selectedPointId);
  }

  function loadDemoRequest(text: string) {
    setRequestText(text);
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setLabelOverrides({});
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setSpreadMode("off");
    setSpreadRates(clonePreset(PRESETS.mid));
    setSelectedPointId(null);
  }

  function clearAnalysisForDemo() {
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setLabelOverrides({});
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  function clearReplyForDemo() {
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setBriefEdits({});
  }

  function clearOverridesAndReplies() {
    setLabelOverrides({});
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  function clearResultsKeepRequest() {
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setLabelOverrides({});
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  return {
    requestText,
    setRequestText,
    analysedText,
    aiInput,
    labelOverrides,
    briefEdits,
    replyText,
    setReplyText,
    replyFeedback,
    briefVersion,
    setBriefVersion,
    spreadMode,
    spreadRates,
    selectedPointId,
    setSelectedPointId,
    basePipeline,
    v1Result,
    hasReplyV2,
    effectiveBriefVersion,
    computedResult,
    pipelineError,
    displayedBrief,
    summaryCounts,
    replySummary,
    spreadInput,
    spread,
    clientBudgetMax,
    spreadBudgetWarning,
    activeQuestions,
    handleToggleOverride,
    handleChangeOverrideReason,
    handleEditBriefLine,
    handleResetBriefEdits,
    handleApplyReply,
    handleSelectSpreadPreset,
    handleChangeSpreadRates,
    applyAnalysisResult,
    resetBriefState,
    getSnapshot,
    restoreSnapshot,
    loadDemoRequest,
    clearAnalysisForDemo,
    clearReplyForDemo,
    clearOverridesAndReplies,
    clearResultsKeepRequest,
  };
}
