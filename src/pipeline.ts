import { buildBrief, normalizeDedupeText, type Brief } from "./core/brief";
import { briefLineKey } from "./core/briefEdits";
import { projectKindOf, type ProjectKind } from "./core/projectKind";
import { getProjectTemplate } from "./core/projectTemplates";
import type { MaskResult } from "./core/mask";
import {
  askableChecklist,
  buildChecklist,
  CHECKLIST_DECISIONS,
  type ChecklistItem,
} from "./core/checklist";
import {
  buildQuestions,
  linkedQuestionId,
  questionIdFor,
  type Question,
} from "./core/questions";
import {
  answerToPoint,
  parseReply,
  type ParsedAnswer,
  type ParseResult,
} from "./core/replyparser";
import {
  verifyReplyProposals,
  type ReplyProposal,
  type VerifiedReplyResult,
} from "./core/replyVerifier";
import {
  findDates,
  findHinglishBudgetCues,
  findVagueTerms,
  splitClauses,
  type VagueHit,
} from "./core/rules";
import { detectExclusions } from "./core/exclusions";
import { findInOriginal } from "./core/normalise";
import type { Span } from "./core/types";
import {
  rankQuestionsBySpread,
  type RatePreset,
  type RevisionsTier,
  type SpreadInput,
  type SpreadTier,
} from "./core/spread";
import {
  extractContentWords,
  stemVariants,
  stripLeadingNegation,
  verify,
  type AiPoint,
  type Decision,
  type Label,
  type VerifiedPoint,
  type VerifyResult,
} from "./core/verifier";

export type AiInput =
  | {
      ok: true;
      points: AiPoint[];
      /** How many of the AI passes succeeded, when the API reports it. */
      passes?: { ok: number; total: number };
    }
  | { ok: false; error: string };

/** A warning about the AI result to show above the brief, or null for none. */
export type AiNotice =
  | { kind: "partial"; passesOk: number; passesTotal: number }
  | { kind: "no_points" };

/** Messages longer than this are expected to yield at least one point. */
const LONG_MESSAGE_CHARS = 200;

/**
 * Partial analysis (one of the AI passes failed) and empty results for a long
 * message are warned about, not shown as a silent all-Missing brief.
 */
export function aiNoticeFor(ai: AiInput, requestText: string): AiNotice | null {
  if (!ai.ok) {
    return null;
  }
  if (ai.passes && ai.passes.ok < ai.passes.total) {
    return {
      kind: "partial",
      passesOk: ai.passes.ok,
      passesTotal: ai.passes.total,
    };
  }
  if (ai.points.length === 0 && requestText.length > LONG_MESSAGE_CHARS) {
    return { kind: "no_points" };
  }
  return null;
}

export type PipelineResult = {
  verified: VerifyResult;
  checklist: ChecklistItem[];
  brief: Brief;
  questions: Question[];
  vague: VagueHit[];
  aiAvailable: boolean;
};

export type PipelinePoint = VerifiedPoint & {
  superseded?: boolean;
  fromReply?: boolean;
  overridden?: boolean;
  overrideReason?: string;
};

export type LabelOverride = {
  label: Label;
  reason?: string;
};

export type LabelOverrideInput = Label | LabelOverride;

export type DiffLine = {
  text: string;
  changed: boolean;
};

export type ReplyApplyResult = {
  parseResult: ParseResult | VerifiedReplyResult;
  replyPoints: PipelinePoint[];
  points: PipelinePoint[];
  activePoints: PipelinePoint[];
  checklist: ChecklistItem[];
  brief: Brief;
  questions: Question[];
  vague: VagueHit[];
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
  "scope",
  "platform",
  "concept_count",
  "usage_rights",
  "other",
]);

const DECISION_LABELS = new Map<Decision, string>([
  ...CHECKLIST_DECISIONS.map((d): [Decision, string] => [d.decision, d.title]),
  ["deliverable", "Project / deliverable"],
  ["scope", "Scope"],
  ["platform", "Platform"],
  ["concept_count", "Initial concepts"],
  ["usage_rights", "Usage rights & source files"],
  ["other", "Other"],
]);

/**
 * Returns a human-readable label for any `Decision` key, preferring the
 * template's title when `kind` is provided.
 */
export function getDecisionLabel(
  decision: Decision,
  kind?: ProjectKind,
): string {
  if (kind !== undefined) {
    const templateTitle = getProjectTemplate(kind).checklistDecisions.find(
      (d) => d.decision === decision,
    )?.title;
    if (templateTitle) {
      return templateTitle;
    }
  }
  return DECISION_LABELS.get(decision) ?? decision;
}

export function isDecision(value: unknown): value is Decision {
  return typeof value === "string" && VALID_DECISIONS.has(value);
}

/**
 * Normalises an unknown `/api/analyse` JSON payload into a strongly typed `AiInput`.
 * Drops malformed points safely without throwing.
 */
export function parseAnalyseResponse(raw: unknown): AiInput {
  const MAX_POINTS = 40;
  const MAX_VALUE_LENGTH = 1000;
  const MAX_QUOTES_PER_POINT = 8;
  const MAX_QUOTE_LENGTH = 6000;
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

  const passesOk = record.passesOk;
  const passesTotal = record.passesTotal;
  const passes =
    typeof passesOk === "number" &&
    Number.isInteger(passesOk) &&
    passesOk >= 0 &&
    typeof passesTotal === "number" &&
    Number.isInteger(passesTotal) &&
    passesTotal > 0 &&
    passesOk <= passesTotal
      ? { ok: passesOk, total: passesTotal }
      : undefined;

  const points: AiPoint[] = [];
  for (const item of record.points.slice(0, MAX_POINTS)) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      continue;
    }
    const candidate = item as Record<string, unknown>;
    if (
      !isDecision(candidate.decision) ||
      typeof candidate.value !== "string" ||
      candidate.value.length > MAX_VALUE_LENGTH ||
      !Array.isArray(candidate.quotes) ||
      candidate.quotes.length === 0 ||
      candidate.quotes.length > MAX_QUOTES_PER_POINT ||
      !candidate.quotes.every(
        (q): q is string =>
          typeof q === "string" && q.length > 0 && q.length <= MAX_QUOTE_LENGTH,
      )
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

  return passes ? { ok: true, points, passes } : { ok: true, points };
}

function applyOverrideReasonsToBrief(
  brief: Brief,
  points: PipelinePoint[],
): Brief {
  const reasonByKey = new Map<string, string>();
  for (const point of points) {
    const reason = point.overrideReason?.trim();
    if (reason) {
      reasonByKey.set(`${point.decision}:${point.id}`, reason);
    }
  }
  if (reasonByKey.size === 0) {
    return brief;
  }

  const annotatedSections = new Set([
    "Project",
    "Budget and revisions",
    "Timeline",
    "Confirmed requirements",
    "Open questions",
  ]);

  return {
    sections: brief.sections.map((section) => {
      if (!annotatedSections.has(section.heading) || !section.keys) {
        return section;
      }
      const isOpenQuestions = section.heading === "Open questions";
      return {
        ...section,
        lines: section.lines.map((line, idx) => {
          const key = section.keys?.[idx];
          const reason = key ? reasonByKey.get(key) : undefined;
          if (!reason) {
            return line;
          }
          if (isOpenQuestions && line.endsWith(" (marked unclear by user)")) {
            return `${line.slice(0, -" (marked unclear by user)".length)} (overridden by you: ${reason})`;
          }
          return `${line} (overridden by you: ${reason})`;
        }),
      };
    }),
  };
}

/**
 * Appends any confirmed `deadline` reply notes (`reply-note-*`) beyond the
 * primary Timeline line so filing a note under Timeline renders even when a
 * deadline already exists.
 */
function appendTimelineReplyNotesToBrief(
  brief: Brief,
  points: PipelinePoint[],
): Brief {
  const confirmedDeadlines = points.filter(
    (p) =>
      p.decision === "deadline" &&
      p.label === "confirmed" &&
      p.subLabel !== "excluded",
  );
  const primary = confirmedDeadlines[0];
  const extraNotes = confirmedDeadlines.filter(
    (p) => p !== primary && p.id.startsWith("reply-note-"),
  );
  if (extraNotes.length === 0) {
    return brief;
  }
  return {
    sections: brief.sections.map((section) => {
      if (section.heading !== "Timeline") {
        return section;
      }
      const baseKeys =
        section.keys ?? section.lines.map((_, idx) => briefLineKey(section, idx));
      return {
        ...section,
        lines: [...section.lines, ...extraNotes.map((n) => n.value)],
        keys: [...baseKeys, ...extraNotes.map((n) => `deadline:${n.id}`)],
      };
    }),
  };
}

/**
 * Recomputes checklist, brief, questions, and vague hits from an existing list
 * of verified points (e.g. after a user overrides a point's label).
 */
export function recomputeFromPoints(
  request: string,
  points: PipelinePoint[],
  aiAvailable: boolean,
  kindOverride?: ProjectKind,
): {
  checklist: ChecklistItem[];
  brief: Brief;
  questions: Question[];
  vague: VagueHit[];
} {
  const foundDates = findDates(request);
  const ruleFoundDeadline = foundDates.length > 0;
  const kind = kindOverride ?? projectKindOf(request);
  const checklist = buildChecklist(
    points,
    aiAvailable,
    ruleFoundDeadline,
    foundDates,
    kind,
  );
  const brief = appendTimelineReplyNotesToBrief(
    applyOverrideReasonsToBrief(buildBrief(points, checklist, kind), points),
    points,
  );
  // The standard questions are asked in rules-only mode too (see askableChecklist).
  const questions = buildQuestions(
    askableChecklist(checklist, aiAvailable),
    kind,
  );
  const vague = findVagueTerms(request);

  return { checklist, brief, questions, vague };
}

function normalizeLabelOverride(
  entry: LabelOverrideInput | undefined,
): { label: Label; reason?: string } | null {
  if (!entry) {
    return null;
  }
  if (typeof entry === "string") {
    return { label: entry };
  }
  const trimmed = entry.reason?.trim();
  return {
    label: entry.label,
    ...(trimmed ? { reason: trimmed } : {}),
  };
}

/**
 * Applies user label overrides (`confirmed` <-> `unclear`) and optional reasons
 * to verified points without mutating the original array.
 */
export function applyLabelOverrides(
  points: VerifiedPoint[],
  overrides: Record<string, LabelOverrideInput>,
): PipelinePoint[] {
  return points.map((point) => {
    const normalized = normalizeLabelOverride(overrides[point.id]);
    if (!normalized || normalized.label === point.label) {
      return point;
    }
    return {
      ...point,
      label: normalized.label,
      overridden: true,
      ...(normalized.reason ? { overrideReason: normalized.reason } : {}),
      reason:
        normalized.label === "unclear" && !point.reason
          ? "marked unclear by user"
          : point.reason,
    };
  });
}

const EXTRA_NON_CONTENT_WORDS = new Set([
  "in",
  "on",
  "at",
  "by",
  "or",
  "is",
  "are",
  "was",
  "were",
  "be",
  "it",
  "this",
  "that",
  "no",
  "not",
  "any",
]);

function spansOverlap(a: Span, b: Span): boolean {
  return a.start < b.end && a.end > b.start;
}

function getCoreContentWords(rawValue: string): string[] {
  const { coreValue } = stripLeadingNegation(rawValue);
  const words = extractContentWords(coreValue);
  const filtered = words.filter((w) => !EXTRA_NON_CONTENT_WORDS.has(w));
  return filtered.length > 0 ? filtered : words;
}

function filterUncoveredRuleExclusions(
  request: string,
  aiPoints: AiPoint[],
  rulePoints: AiPoint[],
): AiPoint[] {
  if (rulePoints.length === 0) {
    return [];
  }
  if (aiPoints.length === 0) {
    return rulePoints;
  }

  const clauses = splitClauses(request);
  const aiCoverage = aiPoints.map((point) => {
    const quoteSpans: Span[] = [];
    for (const quote of point.quotes) {
      const found = findInOriginal(request, quote);
      if (found) {
        quoteSpans.push(found.span);
      }
    }
    const wordSet = new Set<string>();
    for (const word of getCoreContentWords(point.value)) {
      for (const variant of stemVariants(word)) {
        wordSet.add(variant);
      }
    }
    return { quoteSpans, wordSet };
  });

  return rulePoints.filter((rulePoint) => {
    const clauseText = rulePoint.quotes[0];
    const matchingClauses = clauseText
      ? clauses.filter((c) => request.slice(c.start, c.end) === clauseText)
      : [];
    const ruleWords = getCoreContentWords(rulePoint.value);

    const isCovered = aiCoverage.some((aiEntry) => {
      const overlapsSameClause = aiEntry.quoteSpans.some((qs) =>
        matchingClauses.some((cs) => spansOverlap(qs, cs)),
      );
      if (!overlapsSameClause) {
        return false;
      }
      return (
        ruleWords.length > 0 &&
        ruleWords.every((rw) =>
          stemVariants(rw).some((variant) => aiEntry.wordSet.has(variant)),
        )
      );
    });

    return !isCovered;
  });
}

const RULE_FACT_NOTE = "found by rules, confirm";
const RULE_AMOUNT_REGEX =
  /(?:₹|\bRs\.?\s*|\bINR\s*)\s?\d[\d,]*(?:\.\d+)?\s*k?\b|\b\d[\d,]*(?:\.\d+)?\s*k\b/gi;
const RULE_PAGES_REGEX = /\b\d+\s*(?:-|–|to)?\s*\d*\s*pages?\b/gi;

/**
 * Facts the rules find without AI (dates, rupee or "k" amounts, page counts).
 * Each becomes an unclear point that asks the freelancer to confirm it.
 */
function ruleFactPoints(request: string): AiPoint[] {
  const facts: AiPoint[] = [];
  const add = (decision: Decision, text: string) =>
    facts.push({
      decision,
      value: text,
      suggested_label: "unclear",
      quotes: [text],
      note: RULE_FACT_NOTE,
      source: "rules",
    });

  for (const date of findDates(request)) {
    add("deadline", date.text);
  }
  for (const match of request.matchAll(RULE_AMOUNT_REGEX)) {
    add("budget", match[0].trim());
  }
  for (const cue of findHinglishBudgetCues(request)) {
    add("budget", cue.text);
  }
  for (const match of request.matchAll(RULE_PAGES_REGEX)) {
    add("pages", match[0].trim());
  }
  return facts;
}

/**
 * Runs the full deterministic BriefReady pipeline over a (masked) client request
 * and the AI extraction result. When `ai.ok` is false, zero AI points are used
 * and rule-based checks (vague terms, date detection, rule exclusions) still run.
 */
export function runPipeline(
  request: string,
  ai: AiInput,
  kindOverride?: ProjectKind,
): PipelineResult {
  const aiAvailable = ai.ok;
  const aiPoints = ai.ok ? ai.points : [];
  const ruleExclusions = filterUncoveredRuleExclusions(
    request,
    aiPoints,
    detectExclusions(request),
  );
  const combinedPoints: AiPoint[] = [
    ...aiPoints,
    ...ruleExclusions.map((p) => ({ ...p, source: "rules" as const })),
  ];
  const verified = verify(
    request,
    ai.ok ? combinedPoints : [...combinedPoints, ...ruleFactPoints(request)],
  );
  const { checklist, brief, questions, vague } = recomputeFromPoints(
    request,
    verified.points,
    aiAvailable,
    kindOverride,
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

/**
 * Converts newly parsed client reply answers into confirmed `PipelinePoint`s
 * via `answerToPoint` and merges them with earlier reply points so that a
 * later answer for a decision replaces any earlier answer for that decision.
 */
export function mergeReplyAnswers(
  existingReplyPoints: PipelinePoint[],
  answers: ParsedAnswer[],
  replyText: string,
): PipelinePoint[] {
  if (answers.length === 0) {
    return existingReplyPoints;
  }

  const independentNotes = existingReplyPoints.filter((point) =>
    point.id.startsWith("reply-note-"),
  );
  const codedAnswers = existingReplyPoints.filter(
    (point) => !point.id.startsWith("reply-note-"),
  );

  const incomingByDecision = new Map<Decision, PipelinePoint>();
  for (const answer of answers) {
    const basePoint = answerToPoint(answer, replyText);
    incomingByDecision.set(answer.decision, {
      ...basePoint,
      id: `reply-${answer.decision}`,
      fromReply: true,
    });
  }

  const merged: PipelinePoint[] = [];
  const seenDecisions = new Set<Decision>();

  for (const existing of codedAnswers) {
    const replacement = incomingByDecision.get(existing.decision);
    if (replacement) {
      if (!seenDecisions.has(existing.decision)) {
        merged.push(replacement);
        seenDecisions.add(existing.decision);
      }
    } else if (!seenDecisions.has(existing.decision)) {
      merged.push(existing);
      seenDecisions.add(existing.decision);
    }
  }

  for (const [decision, point] of incomingByDecision) {
    if (!seenDecisions.has(decision)) {
      merged.push(point);
      seenDecisions.add(decision);
    }
  }

  return [...merged, ...independentNotes];
}

/**
 * Adds an unused part of the client's reply as a Confirmed "other" point that quotes
 * the reply. It is a reply point, so it persists and shows as a Confirmed requirement.
 */
export function addReplyNote(
  replyPoints: PipelinePoint[],
  text: string,
  decision: Decision = "other",
): PipelinePoint[] {
  const normText = normalizeDedupeText(text);
  const alreadyExists = replyPoints.some(
    (point) =>
      point.id.startsWith("reply-note-") &&
      normalizeDedupeText(point.value) === normText,
  );
  if (alreadyExists) {
    return replyPoints;
  }
  const noteNumbers = replyPoints.flatMap((point) => {
    const match = /^reply-note-(\d+)$/.exec(point.id);
    return match ? [Number(match[1])] : [];
  });
  const nextNumber = Math.max(0, ...noteNumbers) + 1;
  return [
    ...replyPoints,
    {
      id: `reply-note-${nextNumber}`,
      decision,
      value: text,
      label: "confirmed",
      reason: `Client reply "${text}"`,
      quotes: [text],
      spans: [],
      snapped: false,
      fromReply: true,
    },
  ];
}

/**
 * Re-derives the full point list from v1 points plus all confirmed reply points
 * so far. Existing `unclear` points linked to an answered question (see
 * `linkedQuestionId`) are marked `superseded: true` and excluded from
 * `activePoints` (hidden from the checklist and brief). Hedged points,
 * user-overridden points, and points with no question stay open, as do
 * `confirmed` points.
 */
export function applyReplyPoints(
  v1Points: PipelinePoint[],
  replyPoints: PipelinePoint[],
): {
  points: PipelinePoint[];
  activePoints: PipelinePoint[];
} {
  const answeredQuestionIds = new Set<string>(
    replyPoints
      .filter((p) => p.label === "confirmed")
      .map((p) => questionIdFor(p.decision)),
  );

  const annotatedV1: PipelinePoint[] = v1Points.map((point) => {
    const questionId = linkedQuestionId(point);
    return !point.overridden &&
      questionId !== null &&
      answeredQuestionIds.has(questionId)
      ? { ...point, superseded: true }
      : point;
  });

  const points: PipelinePoint[] = [...annotatedV1, ...replyPoints];
  const activePoints = points.filter((p) => !p.superseded);

  return { points, activePoints };
}

/**
 * Combines the deterministic `parseReply` fast-path with verified AI reply proposals
 * and merges all confirmed answers into `existingReplyPoints` (preserving grounded quotes).
 */
export function mergeVerifiedReplyProposals(args: {
  maskedReply: string;
  questions: Question[];
  existingReplyPoints: PipelinePoint[];
  proposals: readonly ReplyProposal[];
  deterministicResult?: ParseResult;
}): {
  parseResult: VerifiedReplyResult;
  replyPoints: PipelinePoint[];
} {
  const deterministicResult =
    args.deterministicResult ?? parseReply(args.maskedReply, args.questions);
  const parseResult = verifyReplyProposals(
    args.maskedReply,
    args.questions,
    deterministicResult,
    args.proposals,
  );
  const replyPoints = mergeReplyAnswers(
    args.existingReplyPoints,
    parseResult.answers,
    args.maskedReply,
  );
  return { parseResult, replyPoints };
}

/**
 * Parses a client reply against the current open questions (optionally verifying
 * AI reply proposals on top of the deterministic fast-path), merges confirmed
 * answers with any prior reply points, marks superseded unclear v1 points,
 * and recomputes checklist, brief, and questions.
 */
export function applyClientReply(args: {
  request: string;
  v1Points: PipelinePoint[];
  existingReplyPoints: PipelinePoint[];
  questions: Question[];
  replyText: string;
  aiAvailable: boolean;
  kindOverride?: ProjectKind;
  proposals?: readonly ReplyProposal[];
}): ReplyApplyResult {
  const deterministicResult = parseReply(args.replyText, args.questions);
  const parseResult = args.proposals
    ? verifyReplyProposals(
        args.replyText,
        args.questions,
        deterministicResult,
        args.proposals,
      )
    : deterministicResult;
  const replyPoints = mergeReplyAnswers(
    args.existingReplyPoints,
    parseResult.answers,
    args.replyText,
  );
  const { points, activePoints } = applyReplyPoints(args.v1Points, replyPoints);
  const recomputed = recomputeFromPoints(
    args.request,
    activePoints,
    args.aiAvailable,
    args.kindOverride,
  );

  return {
    parseResult,
    replyPoints,
    points,
    activePoints,
    ...recomputed,
  };
}

/**
 * Returns the indices in `v2Lines` that do NOT appear in a longest common
 * subsequence with `v1Lines` (ignoring empty lines if desired by callers).
 */
function findChangedLineIndices(v1Lines: string[], v2Lines: string[]): Set<number> {
  const m = v1Lines.length;
  const n = v2Lines.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (v1Lines[i] === v2Lines[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const matchedV2 = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (v1Lines[i] === v2Lines[j]) {
      matchedV2.add(j);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }

  const changed = new Set<number>();
  for (let idx = 0; idx < n; idx += 1) {
    if (!matchedV2.has(idx)) {
      changed.add(idx);
    }
  }
  return changed;
}

/**
 * Compares plain-text lines of `v1Text` and `v2Text` and marks lines in
 * `v2Text` that are new or changed relative to `v1Text`. Blank lines are
 * never marked changed.
 */
export function diffPlainTextLines(v1Text: string, v2Text: string): DiffLine[] {
  const v1Lines = v1Text.split("\n");
  const v2Lines = v2Text.split("\n");
  const changedIndices = findChangedLineIndices(v1Lines, v2Lines);

  return v2Lines.map((text, idx) => ({
    text,
    changed: text.length > 0 && changedIndices.has(idx),
  }));
}

/**
 * Returns the stable line keys (see `briefLineKey`) of lines in `v2Brief` that
 * changed or were added compared to the matching section in `v1Brief`.
 */
export function getChangedBriefLineKeys(
  v1Brief: Brief,
  v2Brief: Brief,
): Set<string> {
  const v1ByHeading = new Map<string, string[]>(
    v1Brief.sections.map((section) => [section.heading, section.lines]),
  );
  const changedKeys = new Set<string>();

  for (const section of v2Brief.sections) {
    const v1Lines = v1ByHeading.get(section.heading);
    const changedIndices = v1Lines
      ? findChangedLineIndices(v1Lines, section.lines)
      : new Set(section.lines.map((_, lineIndex) => lineIndex));
    for (const lineIndex of changedIndices) {
      changedKeys.add(briefLineKey(section, lineIndex));
    }
  }

  return changedKeys;
}

const ORDERING_REQUEST_REGEX =
  /\b(?:order(?:s|ing)?|e-?commerce|checkout|shopping\s+cart|online\s+payment|payments?|pay\s+online|buy\s+online)\b/i;

function getConfirmedValues(item: ChecklistItem | undefined): string[] {
  if (!item || item.status !== "confirmed") {
    return [];
  }
  return item.points
    .filter((p) => p.label === "confirmed" && p.subLabel !== "excluded")
    .map((p) => p.value.trim())
    .filter((v) => v.length > 0);
}

function parsePagesValue(values: string[]): SpreadInput["pages"] {
  for (const raw of values) {
    const normalized = raw
      .toLowerCase()
      .replace(/[\u2013\u2014]/g, "-")
      .trim();

    if (/^1\s*-\s*2(?:\s*pages?)?$/.test(normalized)) {
      return "1-2";
    }
    if (/^3\s*-\s*5(?:\s*pages?)?$/.test(normalized)) {
      return "3-5";
    }
    if (/^6\s*-\s*8(?:\s*pages?)?$/.test(normalized)) {
      return "6-8";
    }
    if (/^(?:more|9\+|more\s+than\s+8|over\s+8)$/.test(normalized)) {
      return "more";
    }
    const exactMatch = /^(\d+)\s*(?:pages?)?$/.exec(normalized);
    if (exactMatch) {
      const count = Number.parseInt(exactMatch[1], 10);
      if (count >= 1) {
        return count;
      }
    }
  }
  return null;
}

function mentionsOrdering(
  request: string,
  featuresItem: ChecklistItem | undefined,
): boolean {
  const cleanedRequest = request.replace(/\bin\s+order\s+to\b/gi, "");
  if (ORDERING_REQUEST_REGEX.test(cleanedRequest)) {
    return true;
  }
  if (!featuresItem) {
    return false;
  }
  return featuresItem.points
    .filter((p) => p.subLabel !== "excluded")
    .some((p) => ORDERING_REQUEST_REGEX.test(p.value));
}

function parseOrdersValue(
  request: string,
  featuresItem: ChecklistItem | undefined,
): SpreadInput["orders"] {
  const confirmed = getConfirmedValues(featuresItem);
  if (confirmed.length > 0) {
    const joined = confirmed.join(" ").toLowerCase();
    if (
      joined.includes("payment") ||
      joined.includes("checkout") ||
      joined.includes("razorpay") ||
      joined.includes("stripe")
    ) {
      return "payment";
    }
    if (joined.includes("form")) {
      return "form";
    }
    if (joined.includes("whatsapp")) {
      return "whatsapp";
    }
    return mentionsOrdering(request, featuresItem) ? null : "none";
  }

  return mentionsOrdering(request, featuresItem) ? null : "none";
}

function parseContentValue(values: string[]): SpreadInput["contentBy"] {
  for (const raw of values) {
    const lower = raw.toLowerCase().trim();
    if (lower.includes("mix") || lower.includes("both")) {
      return "mix";
    }
    if (
      lower.includes("you'll send") ||
      lower.includes("you will send") ||
      lower === "you" ||
      lower.includes("client")
    ) {
      return "you";
    }
    if (
      lower.includes("i write") ||
      lower === "me" ||
      lower.includes("freelancer")
    ) {
      return "me";
    }
  }
  return null;
}

function parseHostingValue(values: string[]): SpreadInput["hosting"] {
  for (const raw of values) {
    const lower = raw.toLowerCase().trim();
    if (
      lower.includes("already have") ||
      lower === "have" ||
      lower.includes("client has")
    ) {
      return "have";
    }
    if (
      lower.includes("set them up") ||
      lower.includes("set up") ||
      lower.includes("setup")
    ) {
      return "setup";
    }
  }
  return null;
}

function parseScopeTier(values: string[]): SpreadTier | null {
  for (const raw of values) {
    const lower = raw.toLowerCase().trim();
    if (
      lower.includes("full list") ||
      lower.includes("stationery") ||
      lower.includes("social media kit")
    ) {
      return "high";
    }
    if (
      lower.includes("admin panel") ||
      lower.includes("web admin") ||
      lower.includes("colours and fonts") ||
      lower.includes("colors and fonts")
    ) {
      return "mid";
    }
    if (
      lower.includes("core modules only") ||
      lower.includes("core screens only") ||
      lower.includes("logo only")
    ) {
      return "low";
    }
  }
  return null;
}

function parsePlatformTier(
  kind: ProjectKind,
  values: string[],
): SpreadTier | null {
  for (const raw of values) {
    const lower = raw.toLowerCase().trim();
    if (kind === "web_app") {
      if (lower.includes("desktop") && lower.includes("mobile")) {
        return "high";
      }
      if (lower.includes("mobile too")) {
        return "mid";
      }
      if (lower.includes("desktop browser only")) {
        return "low";
      }
    } else if (kind === "mobile_app") {
      if (
        (lower.includes("android") && lower.includes("ios")) ||
        lower.includes("cross-platform") ||
        lower.includes("cross platform") ||
        lower.includes("both")
      ) {
        return "high";
      }
      if (lower.includes("android") || lower.includes("ios")) {
        return "low";
      }
    } else if (kind === "design_branding") {
      if (
        lower.includes("print-ready") ||
        lower.includes("print ready") ||
        lower.includes("pdf")
      ) {
        return "high";
      }
      if (lower.includes("vector") && lower.includes("raster")) {
        return "mid";
      }
      if (lower.includes("raster")) {
        return "low";
      }
    }
  }
  return null;
}

function parseRevisionsTier(values: string[]): RevisionsTier | null {
  for (const raw of values) {
    const lower = raw.toLowerCase().trim();
    if (/\b(?:3\s*or\s*more|3\+|unlimited)\b/.test(lower)) {
      return "3+";
    }
    const numMatch = /\b(\d+)\b/.exec(lower);
    if (numMatch) {
      const count = Number.parseInt(numMatch[1], 10);
      if (count === 1) {
        return "1";
      }
      if (count === 2) {
        return "2";
      }
      if (count >= 3) {
        return "3+";
      }
    }
  }
  return null;
}

/**
 * Derives `SpreadInput` from the client request and current checklist decisions.
 * Unconfirmed decisions stay `null`, except `orders` which becomes `"none"` when
 * the request does not mention ordering at all.
 */
export function deriveSpreadInput(
  request: string,
  checklist: ChecklistItem[],
  kindOverride?: ProjectKind,
): SpreadInput {
  const kind = kindOverride ?? projectKindOf(request);
  const byDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );

  const base: SpreadInput = {
    pages: parsePagesValue(getConfirmedValues(byDecision.get("pages"))),
    orders: parseOrdersValue(request, byDecision.get("features")),
    contentBy: parseContentValue(
      getConfirmedValues(byDecision.get("content_provider")),
    ),
    hosting: parseHostingValue(
      getConfirmedValues(byDecision.get("hosting_domain")),
    ),
  };

  if (getProjectTemplate(kind).estimateModel.hasRates) {
    return base;
  }

  return {
    ...base,
    kind,
    scope: parseScopeTier(getConfirmedValues(byDecision.get("scope"))),
    platform: parsePlatformTier(
      kind,
      getConfirmedValues(byDecision.get("platform")),
    ),
    revisions: parseRevisionsTier(
      getConfirmedValues(byDecision.get("revisions")),
    ),
  };
}

const BUDGET_UNIT_MULTIPLIERS: Record<string, number> = {
  k: 1_000,
  hazaar: 1_000,
  hazar: 1_000,
  thousand: 1_000,
  lakh: 100_000,
  lakhs: 100_000,
  lac: 100_000,
  lacs: 100_000,
  crore: 10_000_000,
  crores: 10_000_000,
  cr: 10_000_000,
};

const BUDGET_UNIT_PATTERN =
  "k|hazaar|hazar|thousand|lakhs?|lacs?|crores?|cr";

function scaleBudgetAmount(amount: number, unit: string | undefined): number {
  const mult = unit ? (BUDGET_UNIT_MULTIPLIERS[unit.toLowerCase()] ?? 1) : 1;
  return Math.round(amount * mult * 100) / 100;
}

/**
 * Extracts the client's upper-bound budget in rupees when `budget` is confirmed
 * (e.g. `"₹10–20k"` -> `20000`, `"1.5 lakh"` -> `150000`, `"under ₹10k"` -> `10000`, `"above ₹40k"` -> `null`).
 */
export function parseBudgetMaxRupees(
  checklist: ChecklistItem[],
): number | null {
  const budgetItem = checklist.find((item) => item.decision === "budget");
  const values = getConfirmedValues(budgetItem);

  for (const raw of values) {
    const lower = raw.toLowerCase().trim();
    if (
      /\b(?:above|over|more\s+than)\b/i.test(lower) ||
      /\+\s*$/.test(lower)
    ) {
      return null;
    }

    const sanitized = lower
      .replace(/₹|\brs\.?(?=\s|\d|$)|\binr(?=\s|\d|$)|\brupees?\b|,/gi, "")
      .replace(/[\u2013\u2014]/g, "-")
      .trim();

    const rangeRegex = new RegExp(
      `(\\d+(?:\\.\\d+)?)\\s*(?:${BUDGET_UNIT_PATTERN})?(?![a-z0-9])\\s*(?:-|to(?![a-z0-9]))\\s*(\\d+(?:\\.\\d+)?)\\s*(${BUDGET_UNIT_PATTERN})?(?![a-z0-9])`,
      "i",
    );
    const rangeMatch = rangeRegex.exec(sanitized);
    if (rangeMatch) {
      const upper = Number.parseFloat(rangeMatch[2]);
      if (Number.isFinite(upper) && upper > 0) {
        return scaleBudgetAmount(upper, rangeMatch[3]);
      }
    }

    const singleRegex = new RegExp(
      `(?:under|below|upto|up\\s+to|<)?\\s*(\\d+(?:\\.\\d+)?)\\s*(${BUDGET_UNIT_PATTERN})?(?![a-z0-9])`,
      "i",
    );
    const singleMatch = singleRegex.exec(sanitized);
    if (singleMatch) {
      const amount = Number.parseFloat(singleMatch[1]);
      if (Number.isFinite(amount) && amount > 0) {
        return scaleBudgetAmount(amount, singleMatch[2]);
      }
    }
  }

  return null;
}

/**
 * The open questions to show: the result's own list, re-ranked by effort when a
 * rate preset is active. Rules-only results keep the standard list as is, because
 * their checklist rows are `not_checked` and effort ranking would drop them all.
 */
export function displayQuestionList(
  result: {
    questions: Question[];
    checklist: ChecklistItem[];
    aiAvailable: boolean;
  },
  preset: RatePreset | null,
  spreadInput: SpreadInput | null,
  kind: ProjectKind = "website",
): Question[] {
  if (!result.aiAvailable || !preset || !spreadInput) {
    return result.questions;
  }
  return orderQuestionsBySpread(result.checklist, spreadInput, preset, kind);
}

/**
 * Re-ranks open follow-up questions by spread removed when a rate preset is active
 * and the project kind uses rate-based spread estimates (`estimateModel.hasRates`).
 * Non-rate kinds keep their template `questionPriority` order with zero website-only questions.
 */
export function orderQuestionsBySpread(
  checklist: ChecklistItem[],
  spreadInput: SpreadInput,
  preset: RatePreset,
  kind: ProjectKind = "website",
): Question[] {
  const template = getProjectTemplate(kind);
  const allOpen = buildQuestions(checklist, kind);
  if (allOpen.length === 0) {
    return [];
  }
  if (!template.estimateModel.hasRates) {
    return allOpen;
  }

  const openByDecision = new Map<Decision, Question>(
    allOpen.map((q) => [q.decision, q]),
  );

  const nonPriorityOpen = allOpen
    .map((q) => q.decision)
    .filter((decision) => !template.questionPriority.includes(decision));
  const rankedDecisions: Decision[] = [
    ...new Set<Decision>([
      ...nonPriorityOpen,
      ...rankQuestionsBySpread(spreadInput, preset),
      ...template.questionPriority,
    ]),
  ];

  const ordered: Question[] = [];
  for (const decision of rankedDecisions) {
    const question = openByDecision.get(decision);
    if (question) {
      ordered.push(question);
    }
  }

  return ordered;
}

const MASK_KIND_LABELS: Record<
  MaskResult["items"][number]["kind"],
  { singular: string; plural: string }
> = {
  phone: { singular: "phone number", plural: "phone numbers" },
  email: { singular: "email", plural: "emails" },
  url: { singular: "URL", plural: "URLs" },
  upi: { singular: "UPI ID", plural: "UPI IDs" },
};

const MASK_KIND_ORDER: readonly MaskResult["items"][number]["kind"][] = [
  "phone",
  "email",
  "url",
  "upi",
];

/**
 * Summarizes masked personal items into human-readable count phrases such as
 * `"2 phone numbers hidden"`.
 */
export function summarizeMaskedItems(items: MaskResult["items"]): string[] {
  if (items.length === 0) {
    return [];
  }
  const counts = new Map<MaskResult["items"][number]["kind"], number>();
  for (const item of items) {
    counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
  }
  const summary: string[] = [];
  for (const kind of MASK_KIND_ORDER) {
    const count = counts.get(kind);
    if (!count) {
      continue;
    }
    const labels = MASK_KIND_LABELS[kind];
    summary.push(
      `${count} ${count === 1 ? labels.singular : labels.plural} hidden`,
    );
  }
  return summary;
}

/**
 * Resolves horizontal tab keyboard navigation (`ArrowLeft`, `ArrowRight`,
 * `Home`, `End`) to the target tab ID, or returns `null` for unhandled keys.
 */
export function getNextTabOnKey<T extends string>(
  current: T,
  tabs: readonly T[],
  key: string,
): T | null {
  const index = tabs.indexOf(current);
  if (index === -1 || tabs.length === 0) {
    return null;
  }
  switch (key) {
    case "ArrowRight":
      return tabs[(index + 1) % tabs.length];
    case "ArrowLeft":
      return tabs[(index - 1 + tabs.length) % tabs.length];
    case "Home":
      return tabs[0];
    case "End":
      return tabs[tabs.length - 1];
    default:
      return null;
  }
}
