import { useEffect, useMemo, useRef, useState } from "react";
import type { SummaryCounts } from "../components/layout/SummaryStrip";
import type { ReplyFeedback } from "../components/ReplyBox";
import type { SpreadMode } from "../components/SpreadPanel";
import { normalizeDedupeText, type Brief } from "../core/brief";
import {
  nextBriefVersion,
  selectDisplayedResult,
  type BriefVersion,
} from "../core/briefVersion";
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
import { maskAllPersonalInfo } from "../core/mask";
import {
  parseReply,
  type ParseResult,
  type UnresolvedItem,
} from "../core/replyparser";
import type { ReplyProposal } from "../core/replyVerifier";
import { filterIgnoredReplyParts } from "../core/replyUnused";
import {
  countOpenStatusDecisions,
  formatReplySummary,
} from "../core/replySummary";
import { countSummaryTiles } from "../core/summaryCounts";
import {
  buildScopePack,
  parseApprovalCommand,
  type ApprovalParseResult,
  type PackApproval,
  type ScopePack,
} from "../core/scopePack";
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
  mergeVerifiedReplyProposals,
  displayQuestionList,
  parseBudgetMaxRupees,
  recomputeFromPoints,
  runPipeline,
  type AiInput,
  type LabelOverride,
  type PipelinePoint,
} from "../pipeline";
import { parseRetryAfterSeconds } from "./useAnalysis";
import {
  clearPersistedState,
  clonePreset,
  loadPersistedState,
  parsePersistedPackApproval,
  savePersistedState,
  STORAGE_KEY,
  type PersistedState,
} from "../state/persistence";

export type BriefStateSnapshot = {
  persisted: PersistedState;
  replyText: string;
  replyFeedback: ReplyFeedback | null;
  briefVersion: BriefVersion;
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
  fetchImpl?: typeof fetch;
  initialSnapshot?: BriefStateSnapshot | null;
};

export const PARSE_REPLY_TIMEOUT_MS = 20_000;
export const DEFAULT_REPLY_COOLDOWN_SECONDS = 30;

const SERVER_FALLBACK_NOTICE =
  "AI reply check unavailable — applied basic matching only.";
const TIMEOUT_FALLBACK_NOTICE =
  "AI reply check timed out — applied basic matching only.";
const OFFLINE_FALLBACK_NOTICE =
  "Offline — applied basic reply matching only.";

function formatRateLimitFallbackNotice(retryAfterSeconds: number | null): string {
  if (retryAfterSeconds !== null && retryAfterSeconds > 0) {
    return `AI reply check is rate-limited (try again in ${retryAfterSeconds}s). Applied basic matching only.`;
  }
  return "AI reply check is rate-limited. Applied basic matching only.";
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type FetchParseReplyOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  signal?: AbortSignal;
  nowMs?: number;
};

export type FetchParseReplyOutcome =
  | { ok: true; proposals: ReplyProposal[] }
  | {
      ok: false;
      reason:
        | "rate_limit"
        | "server_error"
        | "timeout"
        | "abort"
        | "offline"
        | "network";
      abortedByCaller: boolean;
      retryAfterSeconds: number | null;
      fallbackNotice: string;
    };

export async function fetchParseReplyProposals(
  maskedReply: string,
  questions: ReadonlyArray<{
    decision: string;
    text: string;
    options: { letter: string; label: string }[];
  }>,
  options: FetchParseReplyOptions = {},
): Promise<FetchParseReplyOutcome> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? PARSE_REPLY_TIMEOUT_MS;
  const externalSignal = options.signal;

  if (externalSignal?.aborted) {
    return {
      ok: false,
      reason: "abort",
      abortedByCaller: true,
      retryAfterSeconds: null,
      fallbackNotice: SERVER_FALLBACK_NOTICE,
    };
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return {
      ok: false,
      reason: "offline",
      abortedByCaller: false,
      retryAfterSeconds: null,
      fallbackNotice: OFFLINE_FALLBACK_NOTICE,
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
          reject(new Error("Reply parse cancelled."));
        };
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      })
    : null;
  callerAbortPromise?.catch(() => {});

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new Error("Reply parse timed out."));
    }, timeoutMs);
  });
  timeoutPromise.catch(() => {});

  try {
    const fetchPromise = fetchImpl("/api/parse-reply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply: maskedReply, questions }),
      signal: controller.signal,
    });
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
        ok: false,
        reason: "abort",
        abortedByCaller: true,
        retryAfterSeconds: null,
        fallbackNotice: SERVER_FALLBACK_NOTICE,
      };
    }

    if (!response.ok) {
      if (response.status === 429) {
        const retryAfterSeconds = parseRetryAfterSeconds(
          response.headers?.get?.("Retry-After"),
          options.nowMs ?? Date.now(),
        );
        return {
          ok: false,
          reason: "rate_limit",
          abortedByCaller: false,
          retryAfterSeconds,
          fallbackNotice: formatRateLimitFallbackNotice(retryAfterSeconds),
        };
      }
      return {
        ok: false,
        reason: "server_error",
        abortedByCaller: false,
        retryAfterSeconds: null,
        fallbackNotice: SERVER_FALLBACK_NOTICE,
      };
    }

    if (
      !isPlainRecord(payload) ||
      payload.ok !== true ||
      !Array.isArray(payload.proposals)
    ) {
      return {
        ok: false,
        reason: "server_error",
        abortedByCaller: false,
        retryAfterSeconds: null,
        fallbackNotice: SERVER_FALLBACK_NOTICE,
      };
    }

    const proposals: ReplyProposal[] = [];
    for (const item of payload.proposals) {
      if (!isPlainRecord(item)) {
        continue;
      }
      if (
        typeof item.questionNumber !== "number" ||
        !Number.isInteger(item.questionNumber) ||
        typeof item.option !== "string" ||
        typeof item.value !== "string" ||
        typeof item.quote !== "string"
      ) {
        continue;
      }
      proposals.push({
        questionNumber: item.questionNumber,
        option: item.option,
        value: item.value,
        quote: item.quote,
      });
    }

    return { ok: true, proposals };
  } catch (error: unknown) {
    const isCallerAbort = abortedByCaller || Boolean(externalSignal?.aborted);
    if (isCallerAbort) {
      return {
        ok: false,
        reason: "abort",
        abortedByCaller: true,
        retryAfterSeconds: null,
        fallbackNotice: SERVER_FALLBACK_NOTICE,
      };
    }
    if (timedOut) {
      return {
        ok: false,
        reason: "timeout",
        abortedByCaller: false,
        retryAfterSeconds: null,
        fallbackNotice: TIMEOUT_FALLBACK_NOTICE,
      };
    }
    if (
      controller.signal.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      return {
        ok: false,
        reason: "abort",
        abortedByCaller: false,
        retryAfterSeconds: null,
        fallbackNotice: SERVER_FALLBACK_NOTICE,
      };
    }
    return {
      ok: false,
      reason: "network",
      abortedByCaller: false,
      retryAfterSeconds: null,
      fallbackNotice: OFFLINE_FALLBACK_NOTICE,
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

export type ResolveClientReplyArgs = {
  rawReply: string;
  activeQuestions: Question[];
  answeredDecisions?: ReadonlySet<Decision>;
  existingReplyPoints: PipelinePoint[];
  ignoredReplyParts?: string[];
  cooldownUntil?: number | null;
  nowMs?: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export type ResolveClientReplyResult = {
  maskedReply: string;
  parseResult: ParseResult;
  replyPoints: PipelinePoint[];
  filteredUnused: string[];
  unresolved: UnresolvedItem[];
  fallbackNotice?: string;
  usedAi: boolean;
  calledApi: boolean;
  abortedByCaller: boolean;
  nextCooldownUntil: number | null;
};

export type PreparedClientReply =
  | { done: true; result: ResolveClientReplyResult }
  | {
      done: false;
      maskedReply: string;
      activeQuestions: Question[];
      deterministicResult: ParseResult;
      existingReplyPoints: PipelinePoint[];
      ignoredParts: string[];
      apiQuestions: {
        decision: string;
        text: string;
        options: { letter: string; label: string }[];
      }[];
      cooldownUntil: number | null;
      nowMs?: number;
    };

function buildDeterministicReplyResult(args: {
  maskedReply: string;
  deterministicResult: ParseResult;
  filteredUnused: string[];
  existingReplyPoints: PipelinePoint[];
  fallbackNotice?: string;
  calledApi: boolean;
  abortedByCaller: boolean;
  nextCooldownUntil: number | null;
}): ResolveClientReplyResult {
  const unresolved =
    args.deterministicResult.unused.length > 0 &&
    args.filteredUnused.length === 0
      ? args.deterministicResult.unresolved.filter(
          (item) => item.reason !== "no answer found",
        )
      : args.deterministicResult.unresolved;
  const replyPoints =
    args.deterministicResult.answers.length > 0
      ? mergeReplyAnswers(
          args.existingReplyPoints,
          args.deterministicResult.answers,
          args.maskedReply,
        )
      : args.existingReplyPoints;

  return {
    maskedReply: args.maskedReply,
    parseResult: args.deterministicResult,
    replyPoints,
    filteredUnused: args.filteredUnused,
    unresolved,
    ...(args.fallbackNotice !== undefined
      ? { fallbackNotice: args.fallbackNotice }
      : {}),
    usedAi: false,
    calledApi: args.calledApi,
    abortedByCaller: args.abortedByCaller,
    nextCooldownUntil: args.nextCooldownUntil,
  };
}

/**
 * Masks personal data in `rawReply` first, runs deterministic `parseReply`,
 * and decides synchronously whether `/api/parse-reply` is needed.
 */
export function prepareClientReply(
  args: ResolveClientReplyArgs,
): PreparedClientReply {
  const now = args.nowMs ?? Date.now();
  const maskedReply = maskAllPersonalInfo(args.rawReply);
  const deterministicResult = parseReply(maskedReply, args.activeQuestions);
  const ignoredParts = args.ignoredReplyParts ?? [];
  const filteredDetUnused = filterIgnoredReplyParts(
    deterministicResult.unused,
    ignoredParts,
  );
  const answered = args.answeredDecisions ?? new Set<Decision>();
  const detAnswered = new Set(
    deterministicResult.answers.map((a) => a.decision),
  );
  const remainingOpenCount = args.activeQuestions.filter(
    (q) => !answered.has(q.decision) && !detAnswered.has(q.decision),
  ).length;
  const shouldCallApi =
    maskedReply.trim().length > 0 &&
    remainingOpenCount > 0 &&
    (deterministicResult.answers.length === 0 || filteredDetUnused.length > 0);

  const cooldownUntil = args.cooldownUntil ?? null;
  if (!shouldCallApi) {
    return {
      done: true,
      result: buildDeterministicReplyResult({
        maskedReply,
        deterministicResult,
        filteredUnused: filteredDetUnused,
        existingReplyPoints: args.existingReplyPoints,
        calledApi: false,
        abortedByCaller: false,
        nextCooldownUntil: cooldownUntil,
      }),
    };
  }

  if (cooldownUntil !== null && now < cooldownUntil) {
    const remainingSeconds = Math.max(
      1,
      Math.ceil((cooldownUntil - now) / 1000),
    );
    return {
      done: true,
      result: buildDeterministicReplyResult({
        maskedReply,
        deterministicResult,
        filteredUnused: filteredDetUnused,
        existingReplyPoints: args.existingReplyPoints,
        fallbackNotice: formatRateLimitFallbackNotice(remainingSeconds),
        calledApi: false,
        abortedByCaller: false,
        nextCooldownUntil: cooldownUntil,
      }),
    };
  }

  const apiQuestions = args.activeQuestions.map((q) => ({
    decision: q.decision,
    text: q.text,
    options: q.options.map((opt) => ({
      letter: opt.letter,
      label: opt.label,
    })),
  }));

  return {
    done: false,
    maskedReply,
    activeQuestions: args.activeQuestions,
    deterministicResult,
    existingReplyPoints: args.existingReplyPoints,
    ignoredParts,
    apiQuestions,
    cooldownUntil,
    nowMs: args.nowMs,
  };
}

export async function completeClientReply(
  prep: Extract<PreparedClientReply, { done: false }>,
  options: FetchParseReplyOptions = {},
): Promise<ResolveClientReplyResult> {
  const outcome = await fetchParseReplyProposals(
    prep.maskedReply,
    prep.apiQuestions,
    {
      ...options,
      nowMs: options.nowMs ?? prep.nowMs,
    },
  );

  if (!outcome.ok) {
    const filteredDetUnused = filterIgnoredReplyParts(
      prep.deterministicResult.unused,
      prep.ignoredParts,
    );
    const now = options.nowMs ?? prep.nowMs ?? Date.now();
    const nextCooldownUntil =
      outcome.reason === "rate_limit"
        ? now +
          (outcome.retryAfterSeconds ?? DEFAULT_REPLY_COOLDOWN_SECONDS) * 1000
        : prep.cooldownUntil !== null && now < prep.cooldownUntil
          ? prep.cooldownUntil
          : null;

    return buildDeterministicReplyResult({
      maskedReply: prep.maskedReply,
      deterministicResult: prep.deterministicResult,
      filteredUnused: filteredDetUnused,
      existingReplyPoints: prep.existingReplyPoints,
      fallbackNotice: outcome.fallbackNotice,
      calledApi: true,
      abortedByCaller: outcome.abortedByCaller,
      nextCooldownUntil,
    });
  }

  const merged = mergeVerifiedReplyProposals({
    maskedReply: prep.maskedReply,
    questions: prep.activeQuestions,
    existingReplyPoints: prep.existingReplyPoints,
    proposals: outcome.proposals,
    deterministicResult: prep.deterministicResult,
  });
  const filteredUnused = filterIgnoredReplyParts(
    merged.parseResult.unused,
    prep.ignoredParts,
  );
  const unresolved =
    merged.parseResult.unused.length > 0 && filteredUnused.length === 0
      ? merged.parseResult.unresolved.filter(
          (item) => item.reason !== "no answer found",
        )
      : merged.parseResult.unresolved;

  return {
    maskedReply: prep.maskedReply,
    parseResult: merged.parseResult,
    replyPoints: merged.replyPoints,
    filteredUnused,
    unresolved,
    usedAi: true,
    calledApi: true,
    abortedByCaller: false,
    nextCooldownUntil: null,
  };
}

/**
 * Masks PII, runs deterministic `parseReply`, and calls `/api/parse-reply` when
 * needed, verifying every proposal via `mergeVerifiedReplyProposals` and falling
 * back immediately to deterministic results on errors/cooldowns.
 */
export async function resolveClientReply(
  args: ResolveClientReplyArgs,
): Promise<ResolveClientReplyResult> {
  const prep = prepareClientReply(args);
  if (prep.done) {
    return prep.result;
  }
  return completeClientReply(prep, {
    fetchImpl: args.fetchImpl,
    timeoutMs: args.timeoutMs,
    signal: args.signal,
    nowMs: args.nowMs,
  });
}

type UndoSnapshot = {
  labelOverrides: Record<string, LabelOverride>;
  replyPoints: PipelinePoint[];
  replyFeedback: ReplyFeedback | null;
  replyText: string;
  briefVersion: BriefVersion;
  ignoredReplyParts: string[];
};

export type EditRemoval = {
  /** The edits whose line was removed, keyed as they were. */
  edits: BriefEdits;
  /** Restores the state before the label change or reply that removed them. */
  undo: UndoSnapshot | null;
};

/**
 * Removes only the coded reply answer for `decision` (the `reply-<decision>`
 * point) from the stored reply points. Every other coded answer and each
 * independent `reply-note-*` note is left untouched, and the array is returned
 * unchanged when there is no coded answer for the decision.
 */
export function removeReplyAnswer(
  replyPoints: PipelinePoint[],
  decision: Decision,
): PipelinePoint[] {
  const answerId = `reply-${decision}`;
  return replyPoints.filter((point) => point.id !== answerId);
}

export function nextReplyFeedbackAfterAction(
  current: ReplyFeedback | null,
  action: "approve" | "new_analyse" | "undo",
): ReplyFeedback | null {
  void current;
  void action;
  return null;
}

export type ApprovalReplyAttempt =
  | { handled: false }
  | {
      handled: true;
      result: Exclude<ApprovalParseResult, { kind: "none" }>;
      nextApproval: PackApproval | null;
      approvedNow: boolean;
    };

/**
 * Synchronously checks whether `rawReply` is an `APPROVE BR-XXXX` command
 * against `currentPackCode` before any deterministic or AI reply parsing runs.
 * On mismatch, leaves `currentApproval` untouched.
 */
export function evaluatePackApprovalReply(args: {
  rawReply: string;
  currentPackCode: string | null;
  currentApproval: PackApproval | null;
  nowMs?: number;
}): ApprovalReplyAttempt {
  if (!args.currentPackCode) {
    return { handled: false };
  }
  const parsed = parseApprovalCommand(
    args.rawReply,
    args.currentPackCode,
    args.currentApproval?.code ?? null,
  );
  if (parsed.kind === "none") {
    return { handled: false };
  }
  if (parsed.kind === "approved") {
    return {
      handled: true,
      result: parsed,
      nextApproval: {
        code: parsed.code,
        approvedAt: args.nowMs ?? Date.now(),
        source: "reply",
      },
      approvedNow: true,
    };
  }
  return {
    handled: true,
    result: parsed,
    nextApproval: args.currentApproval,
    approvedNow: false,
  };
}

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
    includeEstimateInPack: persisted.includeEstimateInPack === true,
    packApproval: parsePersistedPackApproval(persisted.packApproval),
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
  const { pausePersistence = false, fetchImpl, initialSnapshot = null } = options;
  const restoredInitial = useMemo(
    () => (initialSnapshot ? buildRestoredBriefState(initialSnapshot) : null),
    // Initial snapshot is only consumed on mount, matching loadPersistedState().
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const initial = useMemo(
    () => (restoredInitial ? null : loadPersistedState()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [requestText, setRequestText] = useState<string>(
    restoredInitial ? restoredInitial.requestText : initial!.requestText,
  );
  const [analysedText, setAnalysedText] = useState<string | null>(
    restoredInitial ? restoredInitial.analysedText : initial!.analysedText,
  );
  const [aiInput, setAiInput] = useState<AiInput | null>(
    restoredInitial ? restoredInitial.aiInput : initial!.aiInput,
  );
  const [labelOverrides, setLabelOverrides] = useState<
    Record<string, LabelOverride>
  >(restoredInitial ? restoredInitial.labelOverrides : initial!.labelOverrides);
  const [briefEdits, setBriefEdits] = useState<BriefEdits>(
    restoredInitial ? restoredInitial.briefEdits : initial!.briefEdits,
  );
  const [editRemoval, setEditRemoval] = useState<EditRemoval | null>(null);
  // State before the last label change or reply, so "Undo" can bring back a removed edit's line.
  const pendingUndoRef = useRef<UndoSnapshot | null>(null);
  const [replyPoints, setReplyPoints] = useState<PipelinePoint[]>(
    restoredInitial ? restoredInitial.replyPoints : initial!.replyPoints,
  );
  const [replyText, setReplyText] = useState<string>(
    restoredInitial ? restoredInitial.replyText : "",
  );
  const [replyFeedback, setReplyFeedback] = useState<ReplyFeedback | null>(
    restoredInitial ? restoredInitial.replyFeedback : null,
  );
  const [ignoredReplyParts, setIgnoredReplyParts] = useState<string[]>(
    restoredInitial
      ? restoredInitial.ignoredReplyParts
      : (initial!.ignoredReplyParts ?? []),
  );
  const [replyEventId, setReplyEventId] = useState(0);
  const [isParsingReply, setIsParsingReply] = useState(false);
  const [replyCooldownUntil, setReplyCooldownUntil] = useState<number | null>(
    null,
  );
  const replyCooldownUntilRef = useRef<number | null>(null);
  const replyRequestIdRef = useRef(0);
  const replyAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const [briefVersion, setBriefVersion] = useState<BriefVersion>(
    restoredInitial ? restoredInitial.briefVersion : "v2",
  );
  const [latestBriefVersion, setLatestBriefVersion] = useState<BriefVersion>(
    restoredInitial && restoredInitial.briefVersion !== "v1"
      ? restoredInitial.briefVersion
      : "v2",
  );
  const [spreadMode, setSpreadMode] = useState<SpreadMode>(
    restoredInitial ? restoredInitial.spreadMode : initial!.spreadMode,
  );
  const [spreadRates, setSpreadRates] = useState<RatePreset>(
    restoredInitial ? restoredInitial.spreadRates : initial!.spreadRates,
  );
  const [selectedPointId, setSelectedPointId] = useState<string | null>(
    restoredInitial ? restoredInitial.selectedPointId : null,
  );
  const [frozenQuestions, setFrozenQuestions] = useState<Question[] | null>(
    restoredInitial
      ? restoredInitial.frozenQuestions
      : (initial!.frozenQuestions ?? null),
  );
  const [projectKindOverride, setProjectKindOverrideState] =
    useState<ProjectKind | null>(
      restoredInitial
        ? restoredInitial.projectKindOverride
        : normalizeProjectKind(initial!.projectKind),
    );
  const [includeEstimateInPack, setIncludeEstimateInPack] = useState<boolean>(
    restoredInitial
      ? restoredInitial.includeEstimateInPack
      : initial!.includeEstimateInPack === true,
  );
  const [packApproval, setPackApproval] = useState<PackApproval | null>(
    restoredInitial
      ? restoredInitial.packApproval
      : (initial!.packApproval ?? null),
  );
  const [approvalFeedback, setApprovalFeedback] =
    useState<ApprovalParseResult | null>(null);
  const [approvalEventId, setApprovalEventId] = useState(0);
  const skipPersistJsonRef = useRef<string | null>(null);

  function cancelActiveReplyParse(updateState = true): number {
    replyRequestIdRef.current += 1;
    if (replyAbortRef.current) {
      replyAbortRef.current.abort();
      replyAbortRef.current = null;
    }
    if (updateState && mountedRef.current) {
      setIsParsingReply(false);
    }
    return replyRequestIdRef.current;
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      replyRequestIdRef.current += 1;
      if (replyAbortRef.current) {
        replyAbortRef.current.abort();
        replyAbortRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (replyCooldownUntil === null) {
      return;
    }
    const remainingMs = Math.max(0, replyCooldownUntil - Date.now());
    const timer = setTimeout(() => {
      if (mountedRef.current) {
        replyCooldownUntilRef.current = null;
        setReplyCooldownUntil(null);
      }
    }, remainingMs);
    return () => clearTimeout(timer);
  }, [replyCooldownUntil]);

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
      includeEstimateInPack,
      ...(packApproval !== null ? { packApproval } : {}),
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
    includeEstimateInPack,
    packApproval,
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
  const effectiveBriefVersion: BriefVersion = hasReplyV2 ? briefVersion : "v1";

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

  const packSpread = useMemo(() => {
    if (spread) {
      return spread;
    }
    if (!includeEstimateInPack || !spreadInput) {
      return null;
    }
    try {
      const { dayRate: _omitted, ...daysOnlyPreset } = spreadRates;
      return estimateSpread(spreadInput, daysOnlyPreset, effectiveProjectKind);
    } catch {
      return null;
    }
  }, [
    spread,
    includeEstimateInPack,
    spreadInput,
    spreadRates,
    effectiveProjectKind,
  ]);

  const scopePack = useMemo<ScopePack | null>(() => {
    if (!displayedBrief || !displayedResult) {
      return null;
    }
    return buildScopePack({
      brief: displayedBrief,
      checklist: displayedResult.checklist,
      briefVersion: effectiveBriefVersion,
      includeEstimate: includeEstimateInPack,
      spread: packSpread,
      approval: packApproval,
    });
  }, [
    displayedBrief,
    displayedResult,
    effectiveBriefVersion,
    includeEstimateInPack,
    packSpread,
    packApproval,
  ]);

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
  const openToConfirmCount =
    displayedBrief?.sections.find((s) => s.heading === "Open questions")?.lines
      .length ?? 0;
  const openStatusCount = countOpenStatusDecisions(
    openQuestionCount,
    summaryCounts.missing,
    openToConfirmCount,
  );

  const replySummary = useMemo<string | null>(() => {
    if (!replyFeedback) return null;
    return formatReplySummary(
      replyFeedback.appliedCount,
      replyFeedback.unresolved,
      openStatusCount,
    );
  }, [replyFeedback, openStatusCount]);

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
    setApprovalFeedback(null);
    setBriefEdits((prev) => ({ ...prev, [key]: value }));
  }

  function handleResetBriefEdits() {
    setEditRemoval(null);
    setApprovalFeedback(null);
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
      setLatestBriefVersion(
        undo.briefVersion !== "v1" ? undo.briefVersion : "v2",
      );
      setIgnoredReplyParts(undo.ignoredReplyParts);
    }
    setBriefEdits((prev) => ({ ...prev, ...edits }));
    setEditRemoval(null);
  }

  /**
   * Per-answer undo for applied client reply answers: removes only the coded
   * reply answer for `decision`, keeping every other coded answer and any
   * `reply-note-*` note. The v2 brief is recomputed from `v1Result` and the
   * remaining reply points on the next render; when no reply points remain,
   * the brief falls back to v1.
   */
  function handleUndoReplyAnswer(decision: Decision) {
    const nextReplyPoints = removeReplyAnswer(replyPoints, decision);
    if (nextReplyPoints.length === replyPoints.length) {
      return;
    }
    pendingUndoRef.current = snapshotForUndo(replyText);
    setReplyPoints(nextReplyPoints);
    if (nextReplyPoints.length === 0) {
      setLatestBriefVersion("v2");
      setBriefVersion("v1");
    }
    setEditRemoval(null);
    setReplyFeedback((prev) => nextReplyFeedbackAfterAction(prev, "undo"));
  }

  async function handleApplyReply(rawReply: string): Promise<void> {
    if (!computedResult) {
      return;
    }

    const approvalAttempt = evaluatePackApprovalReply({
      rawReply,
      currentPackCode: scopePack?.code ?? null,
      currentApproval: packApproval,
    });
    if (approvalAttempt.handled) {
      cancelActiveReplyParse();
      setApprovalFeedback(approvalAttempt.result);
      if (approvalAttempt.approvedNow && approvalAttempt.nextApproval) {
        setPackApproval(approvalAttempt.nextApproval);
        setApprovalEventId((current) => current + 1);
        setReplyFeedback((prev) => nextReplyFeedbackAfterAction(prev, "approve"));
        setReplyText("");
      }
      return;
    }

    setApprovalFeedback(null);
    const requestId = cancelActiveReplyParse();
    const prep = prepareClientReply({
      rawReply,
      activeQuestions,
      answeredDecisions,
      existingReplyPoints: replyPoints,
      ignoredReplyParts,
      cooldownUntil: replyCooldownUntilRef.current,
    });

    const commitResult = (result: ResolveClientReplyResult) => {
      if (result.nextCooldownUntil !== replyCooldownUntilRef.current) {
        replyCooldownUntilRef.current = result.nextCooldownUntil;
        setReplyCooldownUntil(result.nextCooldownUntil);
      }
      setReplyEventId((current) => current + 1);
      setReplyFeedback({
        appliedCount: result.parseResult.answers.length,
        unresolved: result.unresolved,
        unused: result.filteredUnused,
        ...(result.fallbackNotice !== undefined
          ? { fallbackNotice: result.fallbackNotice }
          : {}),
      });

      if (result.parseResult.answers.length > 0) {
        const nextVersion = nextBriefVersion(latestBriefVersion, hasReplyV2);
        pendingUndoRef.current = snapshotForUndo(rawReply);
        setEditRemoval(null);
        setReplyPoints((prev) =>
          mergeReplyAnswers(prev, result.parseResult.answers, result.maskedReply),
        );
        setLatestBriefVersion(nextVersion);
        setBriefVersion(nextVersion);
        setReplyText("");
      }
    };

    if (prep.done) {
      commitResult(prep.result);
      return;
    }

    const controller = new AbortController();
    replyAbortRef.current = controller;
    setIsParsingReply(true);

    const result = await completeClientReply(prep, {
      fetchImpl,
      signal: controller.signal,
    });

    if (replyAbortRef.current === controller) {
      replyAbortRef.current = null;
    }

    if (!mountedRef.current || requestId !== replyRequestIdRef.current) {
      return;
    }

    setIsParsingReply(false);
    commitResult(result);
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
    const nextVersion = nextBriefVersion(latestBriefVersion, hasReplyV2);
    pendingUndoRef.current = snapshotForUndo(replyText);
    setReplyPoints((prev) => addReplyNote(prev, text, decision));
    setLatestBriefVersion(nextVersion);
    setBriefVersion(nextVersion);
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
      const normIgnored = normalizeDedupeText(ignored);
      setIgnoredReplyParts((previous) =>
        previous.some((item) => normalizeDedupeText(item) === normIgnored)
          ? previous
          : [...previous, ignored],
      );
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

  function handleToggleIncludeEstimateInPack(next: boolean) {
    setIncludeEstimateInPack(next);
    setApprovalFeedback(null);
  }

  function handleApprovePackToken(
    source: "reply" | "manual" = "manual",
  ): PackApproval | null {
    if (!scopePack) {
      return null;
    }
    const resolvedSource = source === "reply" ? "reply" : "manual";
    const nextApproval: PackApproval = {
      code: scopePack.code,
      approvedAt: Date.now(),
      source: resolvedSource,
    };
    setPackApproval(nextApproval);
    setApprovalFeedback(null);
    setReplyFeedback((prev) => nextReplyFeedbackAfterAction(prev, "approve"));
    setApprovalEventId((current) => current + 1);
    return nextApproval;
  }

  function resetPackState() {
    setIncludeEstimateInPack(false);
    setPackApproval(null);
    setApprovalFeedback(null);
  }

  function setProjectKindOverride(next: ProjectKind | null) {
    const normalized = next === null ? null : normalizeProjectKind(next);
    if (normalized === projectKindOverride) {
      return;
    }
    setProjectKindOverrideState(normalized);
    setApprovalFeedback(null);
    if (shouldRefreezeQuestionsOnKindSwitch(replyPoints.length > 0)) {
      setFrozenQuestions(null);
    }
  }

  function applyAnalysisResult(nextAnalysedText: string, nextAi: AiInput) {
    // IMPORTANT: run the pipeline against the MASKED preview text that was sent.
    cancelActiveReplyParse();
    replyCooldownUntilRef.current = null;
    setReplyCooldownUntil(null);
    pendingUndoRef.current = null;
    setAnalysedText(nextAnalysedText);
    setIgnoredReplyParts([]);
    setAiInput(nextAi);
    setFrozenQuestions(null);
    setProjectKindOverrideState(null);
    resetPackState();
    setLabelOverrides({});
    setEditRemoval(null);
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback((prev) => nextReplyFeedbackAfterAction(prev, "new_analyse"));
    setIgnoredReplyParts([]);
    setLatestBriefVersion("v2");
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  function resetBriefState() {
    cancelActiveReplyParse();
    replyCooldownUntilRef.current = null;
    setReplyCooldownUntil(null);
    skipPersistJsonRef.current = null;
    clearPersistedState();
    pendingUndoRef.current = null;
    setRequestText("");
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setProjectKindOverrideState(null);
    resetPackState();
    setLabelOverrides({});
    setEditRemoval(null);
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback((prev) => nextReplyFeedbackAfterAction(prev, "new_analyse"));
    setIgnoredReplyParts([]);
    setLatestBriefVersion("v2");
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
        includeEstimateInPack,
        ...(packApproval !== null ? { packApproval } : {}),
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
    cancelActiveReplyParse();
    replyCooldownUntilRef.current = null;
    setReplyCooldownUntil(null);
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
    setIncludeEstimateInPack(next.includeEstimateInPack);
    setPackApproval(next.packApproval);
    setApprovalFeedback(null);
    setLabelOverrides(next.labelOverrides);
    setBriefEdits(next.briefEdits);
    setReplyPoints(next.replyPoints);
    setSpreadMode(next.spreadMode);
    setSpreadRates(next.spreadRates);
    setIgnoredReplyParts(next.ignoredReplyParts);
    setReplyText(next.replyText);
    setReplyFeedback(next.replyFeedback);
    setLatestBriefVersion(
      next.briefVersion !== "v1" ? next.briefVersion : "v2",
    );
    setBriefVersion(next.briefVersion);
    setSelectedPointId(next.selectedPointId);
  }

  function loadDemoRequest(text: string) {
    cancelActiveReplyParse();
    replyCooldownUntilRef.current = null;
    setReplyCooldownUntil(null);
    setRequestText(text);
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setProjectKindOverrideState(null);
    resetPackState();
    setLabelOverrides({});
    setEditRemoval(null);
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setLatestBriefVersion("v2");
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  function clearAnalysisForDemo() {
    cancelActiveReplyParse();
    replyCooldownUntilRef.current = null;
    setReplyCooldownUntil(null);
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setProjectKindOverrideState(null);
    resetPackState();
    setLabelOverrides({});
    setEditRemoval(null);
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setLatestBriefVersion("v2");
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  function clearReplyForDemo() {
    cancelActiveReplyParse();
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setPackApproval(null);
    setApprovalFeedback(null);
    setBriefVersion("v2");
    setEditRemoval(null);
    setBriefEdits({});
  }

  function clearOverridesAndReplies() {
    cancelActiveReplyParse();
    setProjectKindOverrideState(null);
    resetPackState();
    setLabelOverrides({});
    setEditRemoval(null);
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setLatestBriefVersion("v2");
    setBriefVersion("v2");
    setSelectedPointId(null);
  }

  function clearResultsKeepRequest() {
    cancelActiveReplyParse();
    replyCooldownUntilRef.current = null;
    setReplyCooldownUntil(null);
    setAnalysedText(null);
    setAiInput(null);
    setFrozenQuestions(null);
    setProjectKindOverrideState(null);
    resetPackState();
    setLabelOverrides({});
    setEditRemoval(null);
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setLatestBriefVersion("v2");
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
    latestBriefVersion,
    setBriefVersion,
    spreadMode,
    spreadRates,
    includeEstimateInPack,
    setIncludeEstimateInPack: handleToggleIncludeEstimateInPack,
    packApproval,
    scopePack,
    approvalFeedback,
    approvalEventId,
    handleApprovePackToken,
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
    isParsingReply,
    replyCooldownUntil,
    spreadInput,
    spread,
    clientBudgetMax,
    spreadBudgetWarning,
    activeQuestions,
    answeredDecisions,
    openQuestionCount,
    openStatusCount,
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
    handleUndoReplyAnswer,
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
