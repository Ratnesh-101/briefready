import {
  isFreelancerRequestPoint,
  isReplyNotePoint,
  normalizeDedupeText,
  toThirdPersonWording,
  type Brief,
  type BriefSection,
} from "./brief";
import type { BriefVersion } from "./briefVersion";
import type { ChecklistItem } from "./checklist";
import { replyAnswerWording } from "./questions";
import type { Spread } from "./spread";
import type { Decision } from "./verifier";

export type PackApproval = {
  code: string;
  approvedAt: number;
  source?: "reply" | "manual";
};

export type ApprovalStatus = "pending" | "approved" | "stale";

export type ScopePackSection = {
  heading: string;
  lines: string[];
};

export type ScopePackEstimate = {
  effortText: string;
  feeText?: string;
};

export type ScopePack = {
  code: string;
  briefVersion: BriefVersion;
  includeEstimate: boolean;
  approvalStatus: ApprovalStatus;
  approval: PackApproval | null;
  project: string[];
  timeline: string[];
  scope: string[];
  outOfScope: string[];
  assumptions: string[];
  revisions: string[];
  paymentMilestones: string[];
  budget: string[];
  checklist: string[];
  openQuestions: string[];
  estimate?: ScopePackEstimate;
  sections: ScopePackSection[];
};

export type BuildScopePackInput = {
  brief: Brief;
  checklist: ChecklistItem[];
  briefVersion?: BriefVersion;
  includeEstimate?: boolean;
  spread?: Spread | null;
  approval?: PackApproval | null;
};

export type ApprovalParseResult =
  | { kind: "none" }
  | { kind: "approved"; code: string }
  | {
      kind: "rejected";
      reason: "wrong_code" | "stale_code";
      submittedCode: string;
      expectedCode: string;
      message: string;
    };

const FNV1A_OFFSET_BASIS = 0x811c9dc5;
const FNV1A_PRIME = 0x01000193;
const PACK_CODE_REGEX = /^BR-[0-9A-F]{4}$/;

const CHECKBOX_PREFIX_REGEX = /^\[[x ]\]\s*/i;
const OVERRIDDEN_BY_YOU_REGEX = /\(overridden by you:/gi;

const ASSUMPTION_DECISIONS: readonly Decision[] = [
  "content_provider",
  "hosting_domain",
  "maintenance",
];

const ENGLISH_PERSPECTIVE_WORDS: readonly string[] = [
  "i",
  "i'm",
  "i'll",
  "i've",
  "i'd",
  "me",
  "my",
  "mine",
  "myself",
  "we",
  "we're",
  "we'll",
  "we've",
  "we'd",
  "us",
  "our",
  "ours",
  "ourselves",
  "let's",
  "you",
  "you're",
  "you'll",
  "you've",
  "you'd",
  "your",
  "yours",
  "yourself",
  "yourselves",
];

const HINGLISH_PERSPECTIVE_WORDS: readonly string[] = [
  "mai",
  "mujhe",
  "mujhko",
  "mujhse",
  "mera",
  "meri",
  "mere",
  "hum",
  "humne",
  "hume",
  "humein",
  "humko",
  "humse",
  "humara",
  "humari",
  "humare",
  "ham",
  "hamne",
  "hame",
  "hamein",
  "hamko",
  "hamse",
  "hamara",
  "hamari",
  "hamare",
  "aap",
  "aapne",
  "aapko",
  "aapse",
  "aapka",
  "aapki",
  "aapke",
  "tum",
  "tumne",
  "tumhe",
  "tumhein",
  "tumko",
  "tumse",
  "tumhara",
  "tumhari",
  "tumhare",
  "tu",
  "tune",
  "tujhe",
  "tujhko",
  "tujhse",
  "tera",
  "teri",
  "tere",
  "apna",
  "apni",
  "apne",
];

const ALL_UNCONDITIONAL_LEAK_WORDS: readonly string[] = [
  ...ENGLISH_PERSPECTIVE_WORDS,
  ...HINGLISH_PERSPECTIVE_WORDS,
];

const ENGLISH_MAIN_BEFORE_REGEX = /(?:^|\s)(?:the|a|an|this|each|its)$/i;
const ENGLISH_MAIN_AFTER_REGEX =
  /^\s+(?:page|pages|menu|screen|screens|section|sections|feature|features|dashboard|module|modules|site|website|app|nav|navigation|header|footer|content|flow|list|view|button|form|banner|hero|gallery|area|part|purpose|goal|focus|item|items)\b/i;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeBriefLine(line: string): string {
  return line.replace(OVERRIDDEN_BY_YOU_REGEX, "(note:");
}

function getSection(brief: Brief, heading: string): BriefSection | undefined {
  const target = heading.trim().toLowerCase();
  return brief.sections.find(
    (section) => section.heading.trim().toLowerCase() === target,
  );
}

function getSectionEntries(
  section: BriefSection | undefined,
): { text: string; key: string | undefined }[] {
  if (!section) {
    return [];
  }
  return section.lines.map((line, index) => ({
    text: sanitizeBriefLine(line),
    key: section.keys?.[index],
  }));
}

function formatDays(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

function formatRupees(value: number): string {
  return Math.round(value).toLocaleString("en-IN");
}

function buildEstimate(spread: Spread): ScopePackEstimate {
  const plus = spread.openEnded ? "+" : "";
  const minDaysText = formatDays(spread.minDays);
  const maxDaysText = formatDays(spread.maxDays);
  const effortText =
    minDaysText === maxDaysText
      ? minDaysText === "1" && !spread.openEnded
        ? "1 day"
        : `${minDaysText}${plus} days`
      : `${minDaysText}–${maxDaysText}${plus} days`;

  if (
    spread.minMoney !== undefined &&
    spread.maxMoney !== undefined &&
    Number.isFinite(spread.minMoney) &&
    Number.isFinite(spread.maxMoney)
  ) {
    const minMoneyText = formatRupees(spread.minMoney);
    const maxMoneyText = formatRupees(spread.maxMoney);
    const feeText =
      minMoneyText === maxMoneyText
        ? `₹${minMoneyText}${plus}`
        : `₹${minMoneyText}–₹${maxMoneyText}${plus}`;
    return { effortText, feeText };
  }

  return { effortText };
}

function stripCheckboxPrefix(line: string): string {
  return line.replace(CHECKBOX_PREFIX_REGEX, "");
}

function formatChecklistFallbackLine(item: ChecklistItem): string {
  if (item.status === "not_checked") {
    return `${item.title}: Not checked`;
  }
  const confirmedValues = item.points
    .filter(
      (p) =>
        p.label === "confirmed" &&
        p.subLabel !== "excluded" &&
        !isFreelancerRequestPoint(p),
    )
    .map((p) => {
      const answer = replyAnswerWording(p);
      if (answer) {
        return answer.value;
      }
      return isReplyNotePoint(p) ? p.value : toThirdPersonWording(p.value);
    });
  if (item.status === "confirmed") {
    const valueText =
      confirmedValues.length > 0
        ? confirmedValues.join(", ")
        : "To be confirmed";
    return `${item.title}: ${valueText}`;
  }
  return `${item.title}: ${[...confirmedValues, "To be confirmed"].join(", ")}`;
}

function matchesItemTitle(lineText: string, title: string): boolean {
  const titlePrefix = new RegExp(`^${escapeRegExp(title)}:`, "i");
  return titlePrefix.test(stripCheckboxPrefix(lineText));
}

function matchesDecisionEntry(
  entry: { text: string; key: string | undefined },
  decision: Decision,
  fallbackPrefix: RegExp,
): boolean {
  if (entry.key !== undefined) {
    return entry.key.startsWith(`${decision}:`);
  }
  return fallbackPrefix.test(entry.text);
}

function findChecklistLineForDecision(
  checklistEntries: { text: string; key: string | undefined }[],
  checklistByDecision: Map<Decision, ChecklistItem>,
  decision: Decision,
): string | null {
  const item = checklistByDecision.get(decision);
  if (item?.notApplicable) {
    return null;
  }

  const byKey = checklistEntries.find(
    (entry) => entry.key === `checklist:${decision}`,
  );
  if (byKey) {
    return stripCheckboxPrefix(byKey.text);
  }

  if (item) {
    const byTitle = checklistEntries.find(
      (entry) =>
        entry.key === undefined && matchesItemTitle(entry.text, item.title),
    );
    if (byTitle) {
      return stripCheckboxPrefix(byTitle.text);
    }
    return formatChecklistFallbackLine(item);
  }

  return null;
}

function isNotApplicableLine(
  entry: { text: string; key: string | undefined },
  checklistByDecision: Map<Decision, ChecklistItem>,
): boolean {
  if (entry.key && entry.key.startsWith("checklist:")) {
    const decision = entry.key.slice("checklist:".length) as Decision;
    return Boolean(checklistByDecision.get(decision)?.notApplicable);
  }

  for (const item of checklistByDecision.values()) {
    if (item.notApplicable && matchesItemTitle(entry.text, item.title)) {
      return true;
    }
  }
  return false;
}

function canonicalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJson);
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const entry = record[key];
      if (entry !== undefined) {
        sorted[key] = canonicalizeJson(entry);
      }
    }
    return sorted;
  }
  return value;
}

function fnv1a32Code(payload: unknown): string {
  const canonicalJson = JSON.stringify(canonicalizeJson(payload));
  const bytes = new TextEncoder().encode(canonicalJson);
  let hash = FNV1A_OFFSET_BASIS;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i];
    hash = Math.imul(hash, FNV1A_PRIME);
  }
  const unsigned = hash >>> 0;
  const folded = ((unsigned >>> 16) ^ (unsigned & 0xffff)) & 0xffff;
  return `BR-${folded.toString(16).toUpperCase().padStart(4, "0")}`;
}

/**
 * Builds a client-facing Scope Pack strictly from `displayedBrief` and `checklist`.
 * Never includes "Your terms", "your estimate", preset names, or `budgetFlag`,
 * and includes spread figures only when `includeEstimate` is explicitly true.
 */
export function buildScopePack(input: BuildScopePackInput): ScopePack {
  const {
    brief,
    checklist,
    briefVersion = "v1",
    includeEstimate = false,
    spread = null,
    approval = null,
  } = input;

  const checklistByDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );

  const project = getSectionEntries(getSection(brief, "Project")).map(
    (entry) => entry.text,
  );
  const timeline = getSectionEntries(getSection(brief, "Timeline")).map(
    (entry) => entry.text,
  );
  const confirmedRequirements = getSectionEntries(
    getSection(brief, "Confirmed requirements"),
  );
  const budgetAndRevisions = getSectionEntries(
    getSection(brief, "Budget and revisions"),
  );
  const outOfScope = getSectionEntries(getSection(brief, "Out of scope")).map(
    (entry) => entry.text,
  );
  const rawChecklistEntries = getSectionEntries(
    getSection(brief, "Deliverables checklist"),
  );
  const openQuestions = getSectionEntries(
    getSection(brief, "Open questions"),
  ).map((entry) => entry.text);

  const scope = confirmedRequirements.map((entry) => entry.text);
  const scopeNormalized = new Set(scope.map(normalizeDedupeText));
  // A decision already confirmed as a Scope line is not repeated under Assumptions, even when its label differs.
  const confirmedDecisions = new Set(
    confirmedRequirements.flatMap((entry) =>
      entry.key !== undefined ? [entry.key.split(":")[0]] : [],
    ),
  );

  const checklistLines = rawChecklistEntries
    .filter((entry) => !isNotApplicableLine(entry, checklistByDecision))
    .map((entry) => entry.text);

  const assumptions: string[] = [];
  for (const decision of ASSUMPTION_DECISIONS) {
    const line = findChecklistLineForDecision(
      rawChecklistEntries,
      checklistByDecision,
      decision,
    );
    if (
      line !== null &&
      !confirmedDecisions.has(decision) &&
      !scopeNormalized.has(normalizeDedupeText(line))
    ) {
      assumptions.push(line);
    }
  }

  const revisionsFromBudget = budgetAndRevisions
    .filter((entry) => matchesDecisionEntry(entry, "revisions", /^Revisions:/i))
    .map((entry) => entry.text);
  const revisionsFallback = findChecklistLineForDecision(
    rawChecklistEntries,
    checklistByDecision,
    "revisions",
  );
  const revisions =
    revisionsFromBudget.length > 0
      ? revisionsFromBudget
      : revisionsFallback !== null
        ? [revisionsFallback]
        : [];

  const paymentFromConfirmed = confirmedRequirements
    .filter((entry) =>
      matchesDecisionEntry(entry, "payment_terms", /^Payment terms:/i),
    )
    .map((entry) => entry.text);
  const paymentFallback = findChecklistLineForDecision(
    rawChecklistEntries,
    checklistByDecision,
    "payment_terms",
  );
  const paymentMilestones = (
    paymentFromConfirmed.length > 0
      ? paymentFromConfirmed
      : paymentFallback !== null
        ? [paymentFallback]
        : []
  ).filter((line) => !scopeNormalized.has(normalizeDedupeText(line)));

  const budget = budgetAndRevisions
    .filter((entry) => matchesDecisionEntry(entry, "budget", /^Budget:/i))
    .map((entry) => entry.text);

  const estimate =
    includeEstimate && spread !== null && spread !== undefined
      ? buildEstimate(spread)
      : undefined;

  const sections: ScopePackSection[] = [
    { heading: "Project", lines: project },
    { heading: "Timeline", lines: timeline },
    { heading: "Scope", lines: scope },
  ];

  if (budget.length > 0) {
    sections.push({ heading: "Budget", lines: budget });
  }
  if (outOfScope.length > 0) {
    sections.push({ heading: "Out of scope", lines: outOfScope });
  }
  if (assumptions.length > 0) {
    sections.push({ heading: "Assumptions", lines: assumptions });
  }
  if (revisions.length > 0) {
    sections.push({ heading: "Revisions", lines: revisions });
  }
  if (paymentMilestones.length > 0) {
    sections.push({ heading: "Payment milestones", lines: paymentMilestones });
  }
  if (checklistLines.length > 0) {
    sections.push({ heading: "Deliverables checklist", lines: checklistLines });
  }
  if (openQuestions.length > 0) {
    sections.push({ heading: "Open questions", lines: openQuestions });
  }
  if (estimate) {
    const estimateLines = [`Estimated effort: ${estimate.effortText}`];
    if (estimate.feeText !== undefined) {
      estimateLines.push(`Estimated fee: ${estimate.feeText}`);
    }
    sections.push({ heading: "Estimate", lines: estimateLines });
  }

  const code = fnv1a32Code({
    briefVersion,
    includeEstimate: Boolean(estimate),
    project,
    timeline,
    scope,
    budget,
    outOfScope,
    assumptions,
    revisions,
    paymentMilestones,
    checklist: checklistLines,
    openQuestions,
    ...(estimate ? { estimate } : {}),
  });

  let approvalStatus: ApprovalStatus = "pending";
  let normalizedApproval: PackApproval | null = null;
  if (approval) {
    const normalizedCode = approval.code.trim().toUpperCase();
    normalizedApproval = { ...approval, code: normalizedCode };
    approvalStatus = normalizedCode === code ? "approved" : "stale";
  }

  return {
    code,
    briefVersion,
    includeEstimate: Boolean(estimate),
    approvalStatus,
    approval: normalizedApproval,
    project,
    timeline,
    scope,
    outOfScope,
    assumptions,
    revisions,
    paymentMilestones,
    budget,
    checklist: checklistLines,
    openQuestions,
    ...(estimate ? { estimate } : {}),
    sections,
  };
}

/**
 * Formats a plain-text WhatsApp approval message from a `ScopePack`.
 * Uses neutral third-person wording with zero Markdown syntax and zero perspective leaks.
 */
export function formatWhatsAppApprovalMessage(pack: ScopePack): string {
  const blocks: string[] = [`Scope Pack (${pack.code})`];

  for (const section of pack.sections) {
    if (section.lines.length === 0) {
      continue;
    }
    blocks.push([`${section.heading}:`, ...section.lines].join("\n"));
  }

  blocks.push(
    `To approve this scope, reply with:\nAPPROVE ${pack.code}\n\nNote: Approval is recorded in this browser only and is not a signed agreement.`,
  );
  return blocks.join("\n\n");
}

/**
 * Parses a client approval command (`APPROVE BR-XXXX`).
 * Returns `{ kind: "none" }` for non-approval replies so normal reply parsing runs.
 */
export function parseApprovalCommand(
  rawReply: string,
  currentCode: string,
  previousApprovedCode?: string | null,
): ApprovalParseResult {
  // Tolerate a polite or decorated command: full-width letters, emoji, "!!", "ok," / "please" before, "please" / "thanks" after.
  const trimmed = rawReply
    .normalize("NFKC")
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:(?:ok(?:ay)?|yes|haan|ji)[,.!]?\s+)+/i, "")
    .replace(/^please\s+(?=approve\b)/i, "")
    .replace(/^approve\s+kar\s+(?:diya|do|dijiye|diya hai)\s+(br\b)/i, "approve $1")
    .replace(/^(br[\s-]*[0-9a-f]{4})\s+approve\s+(?:kar\s+(?:diya|do)|hai)$/i, "approve $1")
    .replace(/(?:[,.!\s]+(?:please|thanks|thank you|thx|ji))+[.!\s]*$/i, "")
    .replace(/[.,!?;:\s]+$/, "")
    .replace(/^approve\s*[:\-\u2013]\s*/i, "approve ")
    .trim();
  // A code may be typed with spaces or no dash ("BR 1A2B", "br1a2b"): read it as BR-1A2B.
  const spaced = /^approve\s+br[\s\-\u2013]*([0-9a-f]{4})\s*[.!]?$/i.exec(trimmed);
  const match = spaced
    ? [trimmed, `BR-${spaced[1]}`]
    : /^approve(?:\s+([^\s.!?]+))?\s*[.!]?$/i.exec(trimmed);
  if (!match) {
    return { kind: "none" };
  }

  const expectedCode = currentCode.trim().toUpperCase();
  const submittedCode = (match[1] ?? "").trim().toUpperCase();

  if (PACK_CODE_REGEX.test(submittedCode) && submittedCode === expectedCode) {
    return { kind: "approved", code: expectedCode };
  }

  const prev = previousApprovedCode?.trim().toUpperCase();
  if (
    prev &&
    PACK_CODE_REGEX.test(submittedCode) &&
    submittedCode === prev &&
    submittedCode !== expectedCode
  ) {
    return {
      kind: "rejected",
      reason: "stale_code",
      submittedCode,
      expectedCode,
      message: `Code ${submittedCode} is for an earlier brief version. Reply with APPROVE ${expectedCode} for the current scope pack.`,
    };
  }

  return {
    kind: "rejected",
    reason: "wrong_code",
    submittedCode,
    expectedCode,
    message: submittedCode
      ? `Code ${submittedCode} does not match the current scope pack (${expectedCode}).`
      : `Missing scope pack code. Reply with APPROVE ${expectedCode}.`,
  };
}

/**
 * Detects first- and second-person English and Hinglish words outside `"..."` quoted
 * client spans. Returns unique lowercased leak words in order of first appearance.
 */
export function findPerspectiveLeaks(text: string): string[] {
  const withoutQuoted = text
    .replace(/"[^"\r\n]*"/g, " ")
    .replace(/\u201C[^\u201D\r\n]*\u201D/g, " ");
  const normalized = withoutQuoted.replace(/[\u2018\u2019]/g, "'");

  const sortedWords = [...ALL_UNCONDITIONAL_LEAK_WORDS].sort(
    (a, b) => b.length - a.length,
  );
  const pattern = sortedWords.map(escapeRegExp).join("|");
  const leakRegex = new RegExp(
    `(?<![a-zA-Z0-9'])(?:${pattern})(?![a-zA-Z0-9'])`,
    "gi",
  );

  const hits: { index: number; word: string }[] = [];
  let match: RegExpExecArray | null;
  while ((match = leakRegex.exec(normalized)) !== null) {
    hits.push({ index: match.index, word: match[0].toLowerCase() });
  }

  const mainRegex = /(?<![a-zA-Z0-9'])main(?![a-zA-Z0-9'])/gi;
  while ((match = mainRegex.exec(normalized)) !== null) {
    const before = normalized.slice(Math.max(0, match.index - 16), match.index);
    const after = normalized.slice(
      match.index + match[0].length,
      match.index + match[0].length + 24,
    );
    if (
      !ENGLISH_MAIN_BEFORE_REGEX.test(before) &&
      !ENGLISH_MAIN_AFTER_REGEX.test(after)
    ) {
      hits.push({ index: match.index, word: "main" });
    }
  }

  hits.sort((a, b) => a.index - b.index);

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const hit of hits) {
    if (!seen.has(hit.word)) {
      seen.add(hit.word);
      unique.push(hit.word);
    }
  }
  return unique;
}
