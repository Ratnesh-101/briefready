import { buildBrief, type Brief } from "./core/brief";
import {
  buildChecklist,
  CHECKLIST_DECISIONS,
  type ChecklistItem,
} from "./core/checklist";
import {
  buildQuestions,
  QUESTION_PRIORITY,
  type Question,
} from "./core/questions";
import {
  answerToPoint,
  parseReply,
  type ParsedAnswer,
  type ParseResult,
} from "./core/replyparser";
import { findDates, findVagueTerms, type VagueHit } from "./core/rules";
import {
  rankQuestionsBySpread,
  type RatePreset,
  type SpreadInput,
} from "./core/spread";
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

export type PipelinePoint = VerifiedPoint & {
  superseded?: boolean;
  fromReply?: boolean;
};

export type DiffLine = {
  text: string;
  changed: boolean;
};

export type ReplyApplyResult = {
  parseResult: ParseResult;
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

export function isDecision(value: unknown): value is Decision {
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

  for (const existing of existingReplyPoints) {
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

  return merged;
}

/**
 * Re-derives the full point list from v1 points plus all confirmed reply points
 * so far. Existing `unclear` points whose decision has a confirmed reply point
 * are marked `superseded: true` and excluded from `activePoints` (hidden from
 * the checklist and brief), while existing `confirmed` points stay active.
 */
export function applyReplyPoints(
  v1Points: VerifiedPoint[],
  replyPoints: PipelinePoint[],
): {
  points: PipelinePoint[];
  activePoints: PipelinePoint[];
} {
  const answeredDecisions = new Set<Decision>(
    replyPoints.filter((p) => p.label === "confirmed").map((p) => p.decision),
  );

  const annotatedV1: PipelinePoint[] = v1Points.map((point) =>
    point.label === "unclear" && answeredDecisions.has(point.decision)
      ? { ...point, superseded: true }
      : point,
  );

  const points: PipelinePoint[] = [...annotatedV1, ...replyPoints];
  const activePoints = points.filter((p) => !p.superseded);

  return { points, activePoints };
}

/**
 * Parses a client reply against the current open questions, merges confirmed
 * answers with any prior reply points, marks superseded unclear v1 points,
 * and recomputes checklist, brief, and questions.
 */
export function applyClientReply(args: {
  request: string;
  v1Points: VerifiedPoint[];
  existingReplyPoints: PipelinePoint[];
  questions: Question[];
  replyText: string;
  aiAvailable: boolean;
}): ReplyApplyResult {
  const parseResult = parseReply(args.replyText, args.questions);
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
 * Returns `"${sectionIndex}:${lineIndex}"` keys for lines in `v2Brief` that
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

  v2Brief.sections.forEach((section, sectionIndex) => {
    const v1Lines = v1ByHeading.get(section.heading);
    if (!v1Lines) {
      section.lines.forEach((_, lineIndex) => {
        changedKeys.add(`${sectionIndex}:${lineIndex}`);
      });
      return;
    }

    const changedIndices = findChangedLineIndices(v1Lines, section.lines);
    for (const lineIndex of changedIndices) {
      changedKeys.add(`${sectionIndex}:${lineIndex}`);
    }
  });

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

/**
 * Derives `SpreadInput` from the client request and current checklist decisions.
 * Unconfirmed decisions stay `null`, except `orders` which becomes `"none"` when
 * the request does not mention ordering at all.
 */
export function deriveSpreadInput(
  request: string,
  checklist: ChecklistItem[],
): SpreadInput {
  const byDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );

  return {
    pages: parsePagesValue(getConfirmedValues(byDecision.get("pages"))),
    orders: parseOrdersValue(request, byDecision.get("features")),
    contentBy: parseContentValue(
      getConfirmedValues(byDecision.get("content_provider")),
    ),
    hosting: parseHostingValue(
      getConfirmedValues(byDecision.get("hosting_domain")),
    ),
  };
}

/**
 * Extracts the client's upper-bound budget in rupees when `budget` is confirmed
 * (e.g. `"₹10–20k"` -> `20000`, `"under ₹10k"` -> `10000`, `"above ₹40k"` -> `null`).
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
      .replace(/₹|rs\.?|inr|,/gi, "")
      .replace(/[\u2013\u2014]/g, "-")
      .trim();

    const rangeMatch =
      /(\d+(?:\.\d+)?)\s*k?\s*-\s*(\d+(?:\.\d+)?)\s*(k)?\b/i.exec(sanitized);
    if (rangeMatch) {
      const upper = Number.parseFloat(rangeMatch[2]);
      if (Number.isFinite(upper) && upper > 0) {
        return rangeMatch[3] ? upper * 1000 : upper;
      }
    }

    const singleMatch =
      /(?:under|below|upto|up\s+to|<)?\s*(\d+(?:\.\d+)?)\s*(k)?\b/i.exec(
        sanitized,
      );
    if (singleMatch) {
      const amount = Number.parseFloat(singleMatch[1]);
      if (Number.isFinite(amount) && amount > 0) {
        return singleMatch[2] ? amount * 1000 : amount;
      }
    }
  }

  return null;
}

/**
 * Re-ranks open follow-up questions by spread removed when a rate preset is active,
 * keeping at most `max` (default 6) questions and always prioritising
 * `budget`, `revisions`, and `hosting_domain` ahead of non-spread questions.
 */
export function orderQuestionsBySpread(
  checklist: ChecklistItem[],
  spreadInput: SpreadInput,
  preset: RatePreset,
  max = 6,
): Question[] {
  if (max <= 0) {
    return [];
  }

  const allOpen = buildQuestions(checklist, QUESTION_PRIORITY.length);
  if (allOpen.length === 0) {
    return [];
  }

  const openByDecision = new Map<Decision, Question>(
    allOpen.map((q) => [q.decision, q]),
  );

  const rankedDecisions: Decision[] = [
    ...rankQuestionsBySpread(spreadInput, preset),
  ];
  for (const decision of QUESTION_PRIORITY) {
    if (!rankedDecisions.includes(decision)) {
      rankedDecisions.push(decision);
    }
  }

  const ordered: Question[] = [];
  for (const decision of rankedDecisions) {
    if (ordered.length >= max) {
      break;
    }
    const question = openByDecision.get(decision);
    if (question) {
      ordered.push(question);
    }
  }

  return ordered;
}
