import type { SpreadMode } from "../components/SpreadPanel";
import { maskAllPersonalInfo } from "../core/mask";
import { normalizeProjectKind, type ProjectKind } from "../core/projectKind";
import type { Question } from "../core/questions";
import type { PackApproval } from "../core/scopePack";
import { PRESETS, type RatePreset } from "../core/spread";
import {
  isDecision,
  parseAnalyseResponse,
  type AiInput,
  type LabelOverride,
  type PipelinePoint,
} from "../pipeline";

export const STORAGE_KEY = "briefready:state:v1";

export type PersistedState = {
  requestText: string;
  analysedText: string | null;
  aiInput: AiInput | null;
  labelOverrides: Record<string, LabelOverride>;
  briefEdits: Record<string, string>;
  replyPoints: PipelinePoint[];
  spreadMode: SpreadMode;
  spreadRates: RatePreset;
  /** Numbered question list frozen for this analysis; optional so older drafts still load. */
  frozenQuestions?: Question[] | null;
  /** Client reply fragments explicitly ignored by the user for this request. */
  ignoredReplyParts?: string[];
  /** Optional user override for project type (`null` or absent = auto-detect). */
  projectKind?: ProjectKind | null;
  /** Opt-in flag to include neutral effort/fee estimate in client Scope Pack (default false). */
  includeEstimateInPack?: boolean;
  /** Self-attested client Scope Pack approval stored locally in the browser. */
  packApproval?: PackApproval | null;
};

const PACK_CODE_REGEX = /^BR-[0-9A-F]{4}$/;

export function clonePreset(preset: RatePreset): RatePreset {
  return {
    ...preset,
    orders: { ...preset.orders },
  };
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function parsePersistedSpreadMode(raw: unknown): SpreadMode {
  if (
    raw === "off" ||
    raw === "student" ||
    raw === "mid" ||
    raw === "studio" ||
    raw === "custom"
  ) {
    return raw;
  }
  return "off";
}

export function parsePersistedRates(raw: unknown): RatePreset {
  const fallback = clonePreset(PRESETS.mid);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return fallback;
  }
  const r = raw as Record<string, unknown>;
  const ordersRaw = r.orders;
  if (
    typeof ordersRaw !== "object" ||
    ordersRaw === null ||
    Array.isArray(ordersRaw)
  ) {
    return fallback;
  }
  const orders = ordersRaw as Record<string, unknown>;
  if (
    !isNonNegativeNumber(r.setupDays) ||
    !isNonNegativeNumber(r.perPageDays) ||
    !isNonNegativeNumber(r.contentPerPageDays) ||
    !isNonNegativeNumber(orders.whatsapp) ||
    !isNonNegativeNumber(orders.form) ||
    !isNonNegativeNumber(orders.payment) ||
    !isNonNegativeNumber(r.hostingSetupDays)
  ) {
    return fallback;
  }

  const parsed: RatePreset = {
    name: typeof r.name === "string" ? r.name : fallback.name,
    setupDays: r.setupDays,
    perPageDays: r.perPageDays,
    contentPerPageDays: r.contentPerPageDays,
    orders: {
      whatsapp: orders.whatsapp,
      form: orders.form,
      payment: orders.payment,
    },
    hostingSetupDays: r.hostingSetupDays,
  };
  if (isNonNegativeNumber(r.dayRate)) {
    parsed.dayRate = r.dayRate;
  }
  return parsed;
}

export function parsePersistedReplyPoints(raw: unknown): PipelinePoint[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const points: PipelinePoint[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      continue;
    }
    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.id !== "string" ||
      !isDecision(candidate.decision) ||
      typeof candidate.value !== "string" ||
      candidate.label !== "confirmed" ||
      !Array.isArray(candidate.quotes) ||
      !candidate.quotes.every((q): q is string => typeof q === "string")
    ) {
      continue;
    }
    points.push({
      id: candidate.id,
      decision: candidate.decision,
      value: candidate.value,
      label: "confirmed",
      ...(typeof candidate.reason === "string"
        ? { reason: candidate.reason }
        : {}),
      quotes: candidate.quotes,
      spans: [],
      snapped: false,
      fromReply: true,
    });
  }
  return points;
}

/**
 * Restores a frozen question list. Returns `null` when absent or when any entry
 * is malformed: a partly-read list would renumber the questions, so it is dropped.
 */
export function parsePersistedQuestions(raw: unknown): Question[] | null {
  if (!Array.isArray(raw) || raw.length === 0) {
    return null;
  }
  const questions: Question[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return null;
    }
    const candidate = item as Record<string, unknown>;
    if (
      !isDecision(candidate.decision) ||
      typeof candidate.text !== "string" ||
      !Array.isArray(candidate.options)
    ) {
      return null;
    }
    const options: Question["options"] = [];
    for (const opt of candidate.options) {
      if (typeof opt !== "object" || opt === null || Array.isArray(opt)) {
        return null;
      }
      const o = opt as Record<string, unknown>;
      if (typeof o.letter !== "string" || typeof o.label !== "string") {
        return null;
      }
      options.push({ letter: o.letter, label: o.label });
    }
    questions.push({ decision: candidate.decision, text: candidate.text, options });
  }
  return questions;
}

export function parsePersistedLabelOverrides(
  raw: unknown,
): Record<string, LabelOverride> {
  const labelOverrides: Record<string, LabelOverride> = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return labelOverrides;
  }
  for (const [k, v] of Object.entries(raw)) {
    if (v === "confirmed" || v === "unclear") {
      labelOverrides[k] = { label: v };
    } else if (typeof v === "object" && v !== null && !Array.isArray(v)) {
      const ov = v as Record<string, unknown>;
      if (ov.label === "confirmed" || ov.label === "unclear") {
        labelOverrides[k] = {
          label: ov.label,
          ...(typeof ov.reason === "string" && ov.reason.length > 0
            ? { reason: ov.reason }
            : {}),
        };
      }
    }
  }
  return labelOverrides;
}

export function parsePersistedBriefEdits(raw: unknown): Record<string, string> {
  const briefEdits: Record<string, string> = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return briefEdits;
  }
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string") {
      briefEdits[k] = v;
    }
  }
  return briefEdits;
}

export function parsePersistedIgnoredReplyParts(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw.filter((part): part is string => typeof part === "string")
    : [];
}

/**
 * Strictly validates a persisted Scope Pack approval (`BR-[0-9A-F]{4}` + finite timestamp).
 */
export function parsePersistedPackApproval(raw: unknown): PackApproval | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.code !== "string" ||
    !PACK_CODE_REGEX.test(candidate.code) ||
    typeof candidate.approvedAt !== "number" ||
    !Number.isFinite(candidate.approvedAt) ||
    candidate.approvedAt < 0
  ) {
    return null;
  }
  const source =
    candidate.source === "reply" || candidate.source === "manual"
      ? candidate.source
      : undefined;
  return {
    code: candidate.code,
    approvedAt: candidate.approvedAt,
    ...(source !== undefined ? { source } : {}),
  };
}

function parsePersistedPasses(
  raw: unknown,
): { ok: number; total: number } | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return undefined;
  }
  const record = raw as Record<string, unknown>;
  const passesRaw = record.passes;
  if (
    typeof passesRaw === "object" &&
    passesRaw !== null &&
    !Array.isArray(passesRaw)
  ) {
    const passes = passesRaw as Record<string, unknown>;
    if (
      typeof passes.ok === "number" &&
      Number.isFinite(passes.ok) &&
      typeof passes.total === "number" &&
      Number.isFinite(passes.total)
    ) {
      return { ok: passes.ok, total: passes.total };
    }
  }
  return undefined;
}

function parsePersistedAiInput(raw: unknown): AiInput | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const parsed = parseAnalyseResponse(raw);
  if (!parsed.ok || parsed.passes) {
    return parsed;
  }
  const passes = parsePersistedPasses(raw);
  return passes ? { ...parsed, passes } : parsed;
}

/**
 * Validates and normalizes a persisted state record, dropping or falling back
 * on malformed nested fields. Shared by `loadPersistedState` and `loadSavedChats`.
 */
export function parsePersistedRecord(
  record: Record<string, unknown>,
): PersistedState {
  const requestText =
    typeof record.requestText === "string"
      ? maskAllPersonalInfo(record.requestText)
      : "";
  const analysedText =
    typeof record.analysedText === "string" ? record.analysedText : null;
  const aiInput = parsePersistedAiInput(record.aiInput);

  const labelOverrides = parsePersistedLabelOverrides(record.labelOverrides);
  const briefEdits = parsePersistedBriefEdits(record.briefEdits);
  const replyPoints = parsePersistedReplyPoints(record.replyPoints);
  const spreadMode = parsePersistedSpreadMode(record.spreadMode);
  const spreadRates = parsePersistedRates(record.spreadRates);
  const frozenQuestions = parsePersistedQuestions(record.frozenQuestions);
  const ignoredReplyParts = parsePersistedIgnoredReplyParts(
    record.ignoredReplyParts,
  );
  const projectKind = normalizeProjectKind(record.projectKind);
  const includeEstimateInPack = record.includeEstimateInPack === true;
  const packApproval = parsePersistedPackApproval(record.packApproval);

  return {
    requestText,
    analysedText,
    aiInput,
    labelOverrides,
    briefEdits,
    replyPoints,
    spreadMode,
    spreadRates,
    ignoredReplyParts,
    ...(frozenQuestions ? { frozenQuestions } : {}),
    ...(projectKind !== null ? { projectKind } : {}),
    includeEstimateInPack,
    ...(packApproval !== null ? { packApproval } : {}),
  };
}

export function loadPersistedState(): PersistedState {
  const fallback: PersistedState = {
    requestText: "",
    analysedText: null,
    aiInput: null,
    labelOverrides: {},
    briefEdits: {},
    replyPoints: [],
    spreadMode: "off",
    spreadRates: clonePreset(PRESETS.mid),
    includeEstimateInPack: false,
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return fallback;
    }
    return parsePersistedRecord(parsed as Record<string, unknown>);
  } catch {
    return fallback;
  }
}

export function sanitizePersistedState(payload: PersistedState): PersistedState {
  const normalizedKind = normalizeProjectKind(payload.projectKind);
  const validApproval = parsePersistedPackApproval(payload.packApproval);
  const sanitized: PersistedState = {
    ...payload,
    requestText: maskAllPersonalInfo(payload.requestText),
    includeEstimateInPack: payload.includeEstimateInPack === true,
  };
  if (normalizedKind !== null) {
    sanitized.projectKind = normalizedKind;
  } else {
    delete sanitized.projectKind;
  }
  if (validApproval !== null) {
    sanitized.packApproval = validApproval;
  } else {
    delete sanitized.packApproval;
  }
  return sanitized;
}

export function savePersistedState(payload: PersistedState): void {
  try {
    const sanitized = sanitizePersistedState(payload);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

export function clearPersistedState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
