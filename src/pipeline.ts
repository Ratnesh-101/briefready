import { buildBrief, type Brief } from "./core/brief";
import {
  buildChecklist,
  CHECKLIST_DECISIONS,
  type ChecklistItem,
} from "./core/checklist";
import { buildQuestions, type Question } from "./core/questions";
import { findDates, findVagueTerms, type VagueHit } from "./core/rules";
import {
  verify,
  type AiPoint,
  type Decision,
  type Label,
  type VerifiedPoint,
  type VerifyResult,
} from "./core/verifier";

export type AiInput =
  | { ok: true; points: AiPoint[] }
  | { ok: false; error: string };

export type PipelineResult = {
  verified: VerifyResult;
  checklist: ChecklistItem[];
  brief: Brief;
  questions: Question[];
  vague: VagueHit[];
  aiAvailable: boolean;
};

const VALID_DECISIONS: ReadonlySet<string> = new Set<Decision>([
  "deliverable",
  "pages",
  "features",
  "content_provider",
  "deadline",
  "budget",
  "revisions",
  "hosting_domain",
  "maintenance",
  "payment_terms",
  "design_style",
  "platform",
  "other",
]);

const DECISION_LABELS = new Map<Decision, string>([
  ...CHECKLIST_DECISIONS.map((d): [Decision, string] => [d.decision, d.title]),
  ["deliverable", "Project / deliverable"],
  ["platform", "Platform"],
  ["other", "Other"],
]);

/**
 * Returns a human-readable label for any `Decision` key.
 */
export function getDecisionLabel(decision: Decision): string {
  return DECISION_LABELS.get(decision) ?? decision;
}

function isDecision(value: unknown): value is Decision {
  return typeof value === "string" && VALID_DECISIONS.has(value);
}

/**
 * Normalises an unknown `/api/analyse` JSON payload into a strongly typed `AiInput`.
 * Drops malformed points safely without throwing.
 */
export function parseAnalyseResponse(raw: unknown): AiInput {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "Unexpected response from AI service." };
  }

  const record = raw as Record<string, unknown>;
  if (record.ok !== true) {
    const message =
      typeof record.error === "string" && record.error.trim().length > 0
        ? record.error
        : "AI service returned an error.";
    return { ok: false, error: message };
  }

  if (!Array.isArray(record.points)) {
    return { ok: false, error: "AI response missing points array." };
  }

  const points: AiPoint[] = [];
  for (const item of record.points) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      continue;
    }
    const candidate = item as Record<string, unknown>;
    if (
      !isDecision(candidate.decision) ||
      typeof candidate.value !== "string" ||
      !Array.isArray(candidate.quotes) ||
      !candidate.quotes.every((q): q is string => typeof q === "string")
    ) {
      continue;
    }

    const suggestedLabel =
      candidate.suggested_label === "confirmed" ? "confirmed" : "unclear";
    const note =
      typeof candidate.note === "string" && candidate.note.trim().length > 0
        ? candidate.note
        : undefined;

    points.push({
      decision: candidate.decision,
      value: candidate.value,
      suggested_label: suggestedLabel,
      quotes: candidate.quotes,
      ...(note !== undefined ? { note } : {}),
    });
  }

  return { ok: true, points };
}

/**
 * Recomputes checklist, brief, questions, and vague hits from an existing list
 * of verified points (e.g. after a user overrides a point's label).
 */
export function recomputeFromPoints(
  request: string,
  points: VerifiedPoint[],
  aiAvailable: boolean,
): {
  checklist: ChecklistItem[];
  brief: Brief;
  questions: Question[];
  vague: VagueHit[];
} {
  const ruleFoundDeadline = findDates(request).length > 0;
  const checklist = buildChecklist(points, aiAvailable, ruleFoundDeadline);
  const brief = buildBrief(points, checklist);
  const questions = buildQuestions(checklist);
  const vague = findVagueTerms(request);

  return { checklist, brief, questions, vague };
}

/**
 * Applies user label overrides (`confirmed` <-> `unclear`) to verified points
 * without mutating the original array.
 */
export function applyLabelOverrides(
  points: VerifiedPoint[],
  overrides: Record<string, Label>,
): VerifiedPoint[] {
  return points.map((point) => {
    const override = overrides[point.id];
    if (!override || override === point.label) {
      return point;
    }
    return {
      ...point,
      label: override,
      reason:
        override === "unclear" && !point.reason
          ? "marked unclear by user"
          : point.reason,
    };
  });
}

/**
 * Runs the full deterministic BriefReady pipeline over a (masked) client request
 * and the AI extraction result. When `ai.ok` is false, zero AI points are used
 * and rule-based checks (vague terms, date detection) still run.
 */
export function runPipeline(request: string, ai: AiInput): PipelineResult {
  const aiAvailable = ai.ok;
  const aiPoints = ai.ok ? ai.points : [];
  const verified = verify(request, aiPoints);
  const { checklist, brief, questions, vague } = recomputeFromPoints(
    request,
    verified.points,
    aiAvailable,
  );

  return {
    verified,
    checklist,
    brief,
    questions,
    vague,
    aiAvailable,
  };
}
