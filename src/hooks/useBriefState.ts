import { useEffect, useMemo, useRef, useState } from "react";
import type { SummaryCounts } from "../components/layout/SummaryStrip";
import type { ReplyFeedback } from "../components/ReplyBox";
import type { SpreadMode } from "../components/SpreadPanel";
import type { Brief } from "../core/brief";
import { selectDisplayedResult } from "../core/briefVersion";
import {
  normalizeProjectKind,
  projectKindOf,
  type ProjectKind,
} from "../core/projectKind";
import { getProjectTemplate } from "../core/projectTemplates";
import {
  applyBriefEdits,
  findStaleBriefEdits,
  reconcileBriefEdits,
  type BriefEdits,
} from "../core/briefEdits";
import {
  activeQuestionList,
  freezeQuestionList,
  isReorderedFrom,
  recoverQuestionList,
  type Question,
} from "../core/questions";
import { parseReply } from "../core/replyparser";
import { filterIgnoredReplyParts } from "../core/replyUnused";
import { formatReplySummary } from "../core/replySummary";
import { countSummaryTiles } from "../core/summaryCounts";
import {
  budgetFlag,
  estimateSpread,
  PRESETS,
  type RatePreset,
} from "../core/spread";
import type { Decision, Label, VerifiedPoint } from "../core/verifier";
import {
  applyLabelOverrides,
  applyReplyPoints,
  deriveSpreadInput,
  addReplyNote,
  mergeReplyAnswers,
  displayQuestionList,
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

type UndoSnapshot = {
  labelOverrides: Record<string, LabelOverride>;
  replyPoints: PipelinePoint[];
  replyFeedback: ReplyFeedback | null;
  replyText: string;
  briefVersion: "v1" | "v2";
  ignoredReplyParts: string[];
};

export type EditRemoval = {
  /** The edits whose line was removed, keyed as they were. */
  edits: BriefEdits;
  /** Restores the state before the label change or reply that removed them. */
  undo: UndoSnapshot | null;
};

export function shouldRefreezeQuestionsOnKindSwitch(
  hasReplyV2: boolean,
): boolean {
  return !hasReplyV2;
}

/**
 * Builds the state fields applied when restoring a saved chat or pre-tour
 * snapshot, always clearing any pending "edit removed / Undo" state.
 */
export function buildRestoredBriefState(snapshot: BriefStateSnapshot) {
  const { persisted } = snapshot;
  return {
    requestText: persisted.requestText,
    analysedText: persisted.analysedText,
    aiInput: persisted.aiInput,
    frozenQuestions: persisted.frozenQuestions ?? null,
    projectKindOverride: normalizeProjectKind(persisted.projectKind),
    labelOverrides: persisted.labelOverrides,
    briefEdits: persisted.briefEdits,
    replyPoints: persisted.replyPoints,
    spreadMode: persisted.spreadMode,
    spreadRates: clonePreset(persisted.spreadRates),
    ignoredReplyParts: persisted.ignoredReplyParts ?? [],
    replyText: snapshot.replyText,
    replyFeedback: snapshot.replyFeedback,
    briefVersion: snapshot.briefVersion,
    selectedPointId: snapshot.selectedPointId,
    editRemoval: null as EditRemoval | null,
    pendingUndo: null as UndoSnapshot | null,
  };
}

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
  const [briefEdits, setBriefEdits] = useState<BriefEdits>(initial.briefEdits);
  const [editRemoval, setEditRemoval] = useState<EditRemoval | null>(null);
  // State before the last label change or reply, so "Undo" can bring back a removed edit's line.
  const pendingUndoRef = useRef<UndoSnapshot | null>(null);
  const [replyPoints, setReplyPoints] = useState<PipelinePoint[]>(
    initial.replyPoints,
  );
  const [replyText, setReplyText] = useState<string>("");
  const [replyFeedback, setReplyFeedback] = useState<ReplyFeedback | null>(
    null,
  );
  const [ignoredReplyParts, setIgnoredReplyParts] = useState<string[]>(
    initial.ignoredReplyParts ?? [],
  );
  const [replyEventId, setReplyEventId] = useState(0);
  const [briefVersion, setBriefVersion] = useState<"v1" | "v2">("v2");
  const [spreadMode, setSpreadMode] = useState<SpreadMode>(initial.spreadMode);
  const [spreadRates, setSpreadRates] = useState<RatePreset>(
    initial.spreadRates,
  );
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [frozenQuestions, setFrozenQuestions] = useState<Question[] | null>(
    initial.frozenQuestions ?? null,
  );
  const [projectKindOverride, setProjectKindOverrideState] =
    useState<ProjectKind | null>(normalizeProjectKind(initial.projectKind));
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
      ignoredReplyParts,
      ...(projectKindOverride !== null
        ? { projectKind: projectKindOverride }
        : {}),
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
    ignoredReplyParts,
    projectKindOverride,
  ]);

  const detectedProjectKind = useMemo<ProjectKind>(
    () => projectKindOf(analysedText ?? requestText),
    [analysedText, requestText],
  );
  const effectiveProjectKind: ProjectKind =
    projectKindOverride ?? detectedProjectKind;

  const basePipelineState = useMemo(() => {
    if (analysedText === null || aiInput === null) {
      return { value: null, error: false };
    }
    try {
      return {
        value: runPipeline(analysedText, aiInput, effectiveProjectKind),
        error: false,
      };
    } catch {
      return { value: null, error: true };
    }
  }, [analysedText, aiInput, effectiveProjectKind]);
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
        effectiveProjectKind,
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
  }, [basePipeline, analysedText, labelOverrides, effectiveProjectKind]);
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
        effectiveProjectKind,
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
  }, [v1Result, analysedText, replyPoints, effectiveProjectKind]);
  const computedResult = computedState.value;

  const displayedResult = selectDisplayedResult(
    v1Result,
    computedResult,
    effectiveBriefVersion,
    hasReplyV2,
  );
  const staleBriefEdits = useMemo(
    () => hasReplyV2 && v1Result && computedResult
      ? findStaleBriefEdits(v1Result.brief, computedResult.brief, briefEdits)
      : [],
    [hasReplyV2, v1Result, computedResult, briefEdits],
  );

  const displayedBrief = useMemo<Brief | null>(() => {
    if (!computedResult) {
      return null;
    }
    if (hasReplyV2 && v1Result && effectiveBriefVersion === "v1") {
      return applyBriefEdits(v1Result.brief, briefEdits);
    }
    return applyBriefEdits(computedResult.brief, briefEdits);
  }, [computedResult, hasReplyV2, v1Result, effectiveBriefVersion, briefEdits]);

  // Edits follow their line by stable key. After every recompute, an edit whose
  // line no longer exists is dropped and reported, so the user can undo it.
  useEffect(() => {
    if (!computedResult) {
      return;
    }
    const undo = pendingUndoRef.current;
    pendingUndoRef.current = null;
    const reconciled = reconcileBriefEdits(briefEdits, computedResult.brief);
    const staleKeys = new Set(staleBriefEdits.map((item) => item.oldKey));
    const retainedStale = Object.fromEntries(
      Object.entries(briefEdits).filter(([key]) => staleKeys.has(key)),
    );
    const removed = Object.fromEntries(
      Object.entries(reconciled.removed).filter(([key]) => !staleKeys.has(key)),
    );
    const nextEdits = { ...reconciled.edits, ...retainedStale };
    if (Object.keys(removed).length === 0) {
      if (JSON.stringify(nextEdits) !== JSON.stringify(briefEdits)) {
        setBriefEdits(nextEdits);
      }
      return;
    }
    setBriefEdits(nextEdits);
    setEditRemoval({ edits: removed, undo });
  }, [computedResult, briefEdits, staleBriefEdits]);

  const summaryCounts = useMemo<SummaryCounts>(() => {
    if (!displayedResult) {
      return { confirmed: 0, unclear: 0, excluded: 0, missing: 0, vague: 0 };
    }
    return {
      ...countSummaryTiles(
        displayedResult.points,
        displayedResult.checklist,
        displayedResult.aiAvailable,
      ),
      vague: displayedResult.vague.length,
    };
  }, [displayedResult]);

  const activePreset = spreadMode === "off" ? null : spreadRates;
  const hasRates = getProjectTemplate(effectiveProjectKind).estimateModel.hasRates;

  const spreadInputState = useMemo(() => {
    if (!computedResult || analysedText === null) {
      return { value: null, error: false };
    }
    try {
      return {
        value: deriveSpreadInput(
          analysedText,
          computedResult.checklist,
          effectiveProjectKind,
        ),
        error: false,
      };
    } catch {
      return { value: null, error: true };
    }
  }, [computedResult, analysedText, effectiveProjectKind]);
  const spreadInput = spreadInputState.value;

  const spreadState = useMemo(() => {
    if (!spreadInput || (hasRates && !activePreset)) {
      return { value: null, error: false };
    }
    try {
      return {
        value: estimateSpread(
          spreadInput,
          activePreset ?? spreadRates,
          effectiveProjectKind,
        ),
        error: false,
      };
    } catch {
      return { value: null, error: true };
    }
  }, [hasRates, activePreset, spreadRates, spreadInput, effectiveProjectKind]);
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
    if (!computedResult) {
      return [];
    }
    return displayQuestionList(
      computedResult,
      activePreset,
      spreadInput,
      effectiveProjectKind,
    );
  }, [computedResult, activePreset, spreadInput, effectiveProjectKind]);

  const recoveryQuestions = useMemo(() => {
    if (!hasReplyV2 || !v1Result || analysedText === null) return null;
    try {
      return displayQuestionList(
        v1Result,
        activePreset,
        deriveSpreadInput(
          analysedText,
          v1Result.checklist,
          effectiveProjectKind,
        ),
        effectiveProjectKind,
      );
    } catch {
      return v1Result.questions;
    }
  }, [hasReplyV2, v1Result, analysedText, activePreset, effectiveProjectKind]);
  const questionSource = frozenQuestions === null && recoveryQuestions
    ? recoveryQuestions
    : liveQuestions;

  // The numbers the client sees are frozen the first time the list is shown, so
  // effort ordering or later checklist changes never renumber them.
  useEffect(() => {
    const next = freezeQuestionList(frozenQuestions, questionSource);
    if (next !== frozenQuestions) {
      setFrozenQuestions(next);
    }
  }, [frozenQuestions, questionSource]);

  const activeQuestions = useMemo(() => {
    if (frozenQuestions && frozenQuestions.length > 0) {
      return frozenQuestions;
    }
    if (hasReplyV2 && effectiveBriefVersion === "v1" && v1Result) {
      return recoverQuestionList(
        frozenQuestions,
        recoveryQuestions ?? v1Result.questions,
        liveQuestions,
      );
    }
    return activeQuestionList(frozenQuestions, questionSource);
  }, [
    frozenQuestions,
    questionSource,
    liveQuestions,
    hasReplyV2,
    effectiveBriefVersion,
    v1Result,
    recoveryQuestions,
  ]);

  // Frozen questions that are no longer open (answered by a reply or confirmed by
  // a label change). They stay numbered for parsing but are left out of the message.
  const answeredDecisions = useMemo(() => {
    const openList =
      hasReplyV2 && effectiveBriefVersion === "v1" && v1Result
        ? (recoveryQuestions ?? v1Result.questions)
        : liveQuestions;
    const open = new Set(openList.map((question) => question.decision));
    return new Set(
      activeQuestions
        .map((question) => question.decision)
        .filter((decision) => !open.has(decision)),
    );
  }, [
    activeQuestions,
    liveQuestions,
    effectiveBriefVersion,
    hasReplyV2,
    v1Result,
    recoveryQuestions,
  ]);
  const openQuestionCount = activeQuestions.length - answeredDecisions.size;

  const replySummary = useMemo<string | null>(() => {
    if (!replyFeedback) return null;
    return formatReplySummary(
      replyFeedback.appliedCount,
      replyFeedback.unresolved,
      openQuestionCount,
    );
  }, [replyFeedback, openQuestionCount]);

  // "Suggested order by effort" is claimed only when the numbered list really
  // differs from the default order (a preset chosen before the list froze).
  const questionsReordered = useMemo(
    () =>
      computedResult !== null &&
      isReorderedFrom(activeQuestions, computedResult.questions),
    [activeQuestions, computedResult],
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

    pendingUndoRef.current = snapshotForUndo(replyText);
    setEditRemoval(null);
    setLabelOverrides((prev) => {
      const next = { ...prev };
      if (basePoint && basePoint.label === nextLabel) {
        delete next[point.id];
      } else {
        next[point.id] = { label: nextLabel };
      }
      return next;
    });
  }

  /** The state a label change or reply can be undone back to. */
  function snapshotForUndo(replyTextValue: string): UndoSnapshot {
    return {
      labelOverrides,
      replyPoints,
      replyFeedback,
      replyText: replyTextValue,
      briefVersion,
      ignoredReplyParts,
    };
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
  }

  function handleEditBriefLine(key: string, value: string) {
    setEditRemoval(null);
    setBriefEdits((prev) => ({ ...prev, [key]: value }));
  }

  function handleResetBriefEdits() {
    setEditRemoval(null);
    setBriefEdits({});
  }

  function handleUndoEditRemoval() {
    if (!editRemoval) {
      return;
    }
    const { edits, undo } = editRemoval;
    if (undo) {
      setLabelOverrides(undo.labelOverrides);
      setReplyPoints(undo.replyPoints);
      setReplyFeedback(undo.replyFeedback);
      setReplyText(undo.replyText);
      setBriefVersion(undo.briefVersion);
      setIgnoredReplyParts(undo.ignoredReplyParts);
    }
    setBriefEdits((prev) => ({ ...prev, ...edits }));
    setEditRemoval(null);
  }

  function handleApplyReply(rawReply: string) {
    if (!computedResult) {
      return;
    }
    const parsed = parseReply(rawReply, activeQuestions);
    const filteredUnused = filterIgnoredReplyParts(
      parsed.unused,
      ignoredReplyParts,
    );
    const unresolved =
      parsed.unused.length > 0 && filteredUnused.length === 0
        ? parsed.unresolved.filter((item) => item.reason !== "no answer found")
        : parsed.unresolved;
    setReplyEventId((current) => current + 1);
    setReplyFeedback({
      appliedCount: parsed.answers.length,
      unresolved,
      unused: filteredUnused,
    });

    if (parsed.answers.length > 0) {
      pendingUndoRef.current = snapshotForUndo(rawReply);
      setEditRemoval(null);
      setReplyPoints((prev) =>
        mergeReplyAnswers(prev, parsed.answers, rawReply),
      );
      setBriefVersion("v2");
      setReplyText("");
    }
  }

  /**
   * Adds an unused part of the client's reply to the brief as a Confirmed line that
   * quotes the reply. The line is a reply point, so it is persisted like any answer.
   */
  function handleAddUnusedToBrief(index: number, decision: Decision = "other") {
    const text = replyFeedback?.unused?.[index];
    if (text === undefined) {
      return;
    }
    pendingUndoRef.current = snapshotForUndo(replyText);
    setReplyPoints((prev) => addReplyNote(prev, text, decision));
    setBriefVersion("v2");
    handleIgnoreUnused(index);
  }

  function handleKeepStaleEdit(oldKey: string, newKey: string) {
    setBriefEdits((previous) => {
      const mine = previous[oldKey];
      const next = { ...previous };
      delete next[oldKey];
      if (mine !== undefined) next[newKey] = mine;
      return next;
    });
  }

  function handleUseReplyForStaleEdit(oldKey: string) {
    setBriefEdits((previous) => {
      const next = { ...previous };
      delete next[oldKey];
      return next;
    });
  }

  function handleIgnoreUnused(index: number) {
    const ignored = replyFeedback?.unused?.[index];
    if (ignored !== undefined) {
      setIgnoredReplyParts((previous) => previous.includes(ignored) ? previous : [...previous, ignored]);
    }
    setReplyFeedback((prev) => {
      if (!prev?.unused || index < 0 || index >= prev.unused.length) {
        return prev;
      }
      const nextUnused = prev.unused.filter((_, i) => i !== index);
      return {
        ...prev,
        unused: nextUnused,
        unresolved:
          nextUnused.length === 0
            ? prev.unresolved.filter((item) => item.reason !== "no answer found")
            : prev.unresolved,
      };
    });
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

  function setProjectKindOverride(next: ProjectKind | null) {
    const normalized = next === null ? null : normalizeProjectKind(next);
    if (normalized === projectKindOverride) {
      return;
    }
    setProjectKindOverrideState(normalized);
    if (shouldRefreezeQuestionsOnKindSwitch(replyPoints.length > 0)) {
      setFrozenQuestions(null);
    }
  }

  function applyAnalysisResult(nextAnalysedText: string, nextAi: AiInput) {
    // IMPORTANT: run the pipeline against the MASKED preview text that was sent.
    pendingUndoRef.current = null;
    setAnalysedText(nextAnalysedText);
    setIgnoredReplyParts([]);
    setAiInput(nextAi);
    setFrozenQuestions(null);
    setProjectKindOverrideState(null);
    setLabelOverrides({});
    setEditRemoval(null);
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setIgnoredReplyParts([]);
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  function resetBriefState() {
    skipPersistJsonRef.current = null;
    clearPersistedState();
    pendingUndoRef.current = null;
    setRequestText("");
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setProjectKindOverrideState(null);
    setLabelOverrides({});
    setEditRemoval(null);
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setIgnoredReplyParts([]);
    setBriefVersion("v2");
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
        ignoredReplyParts,
        ...(projectKindOverride !== null
          ? { projectKind: projectKindOverride }
          : {}),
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
    const next = buildRestoredBriefState(snapshot);
    skipPersistJsonRef.current = JSON.stringify(snapshot.persisted);
    restoreRawPersistedStorage(rawStorage);
    pendingUndoRef.current = next.pendingUndo;
    setEditRemoval(next.editRemoval);
    setRequestText(next.requestText);
    setAnalysedText(next.analysedText);
    setAiInput(next.aiInput);
    setFrozenQuestions(next.frozenQuestions);
    setProjectKindOverrideState(next.projectKindOverride);
    setLabelOverrides(next.labelOverrides);
    setBriefEdits(next.briefEdits);
    setReplyPoints(next.replyPoints);
    setSpreadMode(next.spreadMode);
    setSpreadRates(next.spreadRates);
    setIgnoredReplyParts(next.ignoredReplyParts);
    setReplyText(next.replyText);
    setReplyFeedback(next.replyFeedback);
    setBriefVersion(next.briefVersion);
    setSelectedPointId(next.selectedPointId);
  }

  function loadDemoRequest(text: string) {
    setRequestText(text);
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setProjectKindOverrideState(null);
    setLabelOverrides({});
    setEditRemoval(null);
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  function clearAnalysisForDemo() {
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setProjectKindOverrideState(null);
    setLabelOverrides({});
    setEditRemoval(null);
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
    setEditRemoval(null);
    setBriefEdits({});
  }

  function clearOverridesAndReplies() {
    setProjectKindOverrideState(null);
    setLabelOverrides({});
    setEditRemoval(null);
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
    setProjectKindOverrideState(null);
    setLabelOverrides({});
    setEditRemoval(null);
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
    projectKindOverride,
    detectedProjectKind,
    effectiveProjectKind,
    setProjectKindOverride,
    labelOverrides,
    briefEdits,
    replyText,
    replyPoints,
    ignoredReplyParts,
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
    displayedResult,
    pipelineError,
    displayedBrief,
    staleBriefEdits,
    summaryCounts,
    replySummary,
    replyEventId,
    spreadInput,
    spread,
    clientBudgetMax,
    spreadBudgetWarning,
    activeQuestions,
    answeredDecisions,
    openQuestionCount,
    questionsReordered,
    handleToggleOverride,
    handleChangeOverrideReason,
    handleEditBriefLine,
    handleResetBriefEdits,
    editRemovedCount: editRemoval ? Object.keys(editRemoval.edits).length : 0,
    undoFocusKey: editRemoval ? Object.keys(editRemoval.edits)[0] ?? null : null,
    canUndoEditRemoval: editRemoval?.undo != null,
    handleUndoEditRemoval,
    handleApplyReply,
    handleAddUnusedToBrief,
    handleKeepStaleEdit,
    handleUseReplyForStaleEdit,
    handleIgnoreUnused,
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
