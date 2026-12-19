import { CHECKLIST_DECISIONS, type ChecklistItem } from "./checklist";
import type { ProjectKind } from "./projectKind";
import { getProjectTemplate } from "./projectTemplates";
import { replyAnswerWording } from "./questions";
import type { Decision, VerifiedPoint } from "./verifier";

export type BriefSection = {
  heading: string;
  lines: string[];
  /**
   * Stable id per line (parallel to `lines`), e.g. `features:p3`. Edits are keyed
   * by it so they follow their line when the brief is recomputed. Optional so
   * hand-built briefs still work; see `briefLineKey` in `./briefEdits`.
   */
  keys?: string[];
};

type KeyedLine = { text: string; key: string };

function keyedSection(heading: string, entries: KeyedLine[]): BriefSection {
  return {
    heading,
    lines: entries.map((entry) => entry.text),
    keys: entries.map((entry) => entry.key),
  };
}

export type Brief = {
  sections: BriefSection[];
};

const EXTRA_DECISION_TITLES: Partial<Record<Decision, string>> = {
  deliverable: "Project",
  scope: "Scope",
  platform: "Platform",
  concept_count: "Initial concepts",
  usage_rights: "Usage rights & source files",
  other: "Other",
};

const DECISION_TITLES = new Map<Decision, string>([
  ...CHECKLIST_DECISIONS.map((d): [Decision, string] => [d.decision, d.title]),
  ...(Object.entries(EXTRA_DECISION_TITLES) as [Decision, string][]),
]);

const MULTI_ITEM_DECISIONS: ReadonlySet<Decision> = new Set<Decision>([
  "features",
  "other",
]);

const GREETING_FILLER_TOKEN_REGEX =
  /^(?:bhai(?:ya)?|hi+|hello+|hey+|namaste|namaskar|sir|ji|bro|madam|ma'?am|boss|dear|greetings|salaa?m|ok(?:ay)?|thanks?|thank|you|thankyou|ty|thx|please|pls|plz|sure|yes|yeah|yep|alright|great|cool)$/i;

/**
 * True when text consists solely of greeting, thanks, or filler words
 * (e.g. "Bhai", "Hi bhai, thanks", "ok thanks sir").
 */
export function isGreetingOrFillerText(text: string): boolean {
  const tokens = text
    .split(/[\s.,!?:;\-\u2013\u2014'"()[\]]+/)
    .filter((token) => token.length > 0);
  return (
    tokens.length > 0 &&
    tokens.every((token) => GREETING_FILLER_TOKEN_REGEX.test(token))
  );
}

/**
 * True when a point's value consists solely of greeting or filler words
 * (e.g. "Bhai", "Hi", "Hello", "Hey", "Namaste", "Sir", "Ji").
 */
export function isGreetingOrFillerPoint(point: VerifiedPoint): boolean {
  if (isReplyNotePoint(point)) {
    return false;
  }
  return isGreetingOrFillerText(point.value);
}

export function normalizeDedupeText(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ");
}

function dedupeEntries(entries: KeyedLine[]): KeyedLine[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    const key = normalizeDedupeText(entry.text);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function isConfirmedAndIncluded(point: VerifiedPoint): boolean {
  return point.label === "confirmed" && point.subLabel !== "excluded";
}

const ASKED_OF_YOU_REASON = "asked of you, not a requirement";

const QUOTED_SPAN_SPLIT_REGEX = /("[^"\r\n]*"|\u201C[^\u201D\r\n]*\u201D)/g;

const THIRD_PERSON_REPLACEMENTS = new Map<string, string>([
  ["i'm", "the client is"],
  ["i'll", "the client will"],
  ["i've", "the client has"],
  ["i'd", "the client would"],
  ["we're", "the client is"],
  ["we'll", "the client will"],
  ["we've", "the client has"],
  ["we'd", "the client would"],
  ["let's", "let the client"],
  ["myself", "the client"],
  ["ourselves", "the client"],
  ["mine", "the client's"],
  ["ours", "the client's"],
  ["my", "the client's"],
  ["our", "the client's"],
  ["me", "the client"],
  ["us", "the client"],
  ["we", "the client"],
  ["i", "the client"],
  ["you're", "the freelancer is"],
  ["you'll", "the freelancer will"],
  ["you've", "the freelancer has"],
  ["you'd", "the freelancer would"],
  ["yourself", "the freelancer"],
  ["yourselves", "the freelancer"],
  ["yours", "the freelancer's"],
  ["your", "the freelancer's"],
  ["you", "the freelancer"],
]);

const PERSPECTIVE_WORD_REGEX =
  /(?<![a-zA-Z0-9'\u2018\u2019])(?:i['\u2018\u2019](?:m|ll|ve|d)|we['\u2018\u2019](?:re|ll|ve|d)|you['\u2018\u2019](?:re|ll|ve|d)|let['\u2018\u2019]s|myself|ourselves|yourself|yourselves|yours|mine|ours|your|our|you|me|us|we|my|i)(?![a-zA-Z0-9'\u2018\u2019])/gi;

const FREELANCER_DIRECT_REQUEST_REGEX =
  /\b(?:asked\s+of\s+(?:you|the\s+freelancer)|your\s+(?:choice|call|decision|pick|preference|approach|stack|tech\s*stack|portfolio|rates?|pricing|availability|estimate|hourly\s+rate)|let\s+(?:me|us)\s+know\s+(?:your|what\s+you|how\s+you)|share\s+(?:your|some\s+of\s+your|past\s+work|examples|portfolio)|send\s+(?:your|over\s+your|examples|portfolio)|(?:share|send|propose|give(?:\s+me|\s+us)?)\s+(?:a|an|your)\s+(?:milestone\s+)?timeline|(?:what|which)\s+(?:stack|tech|platform|framework|tools?|approach)\s+(?:would|do|can)\s+you\s+(?:recommend|suggest|prefer|use)|you\s+(?:suggest|recommend|choose|pick|decide)|(?:aap|tum)\s+(?:suggest|recommend|batao|bataiye|bhejo)|suggest\s+karo|(?:looking\s+for|need|want|hiring|seeking)\s+(?:a|an)\s+(?:seasoned|experienced|senior|native|freelance|reliable)?\s*(?:english\s+speaker|developer|designer|coder|engineer|freelancer|writer|editor))\b/i;

/** True for client reply notes whose wording must remain verbatim. */
export function isReplyNotePoint(point: VerifiedPoint): boolean {
  return point.id.startsWith("reply-note-");
}

/**
 * True when a point asks the freelancer for their choice, portfolio, role, or
 * proposal rather than stating a client scope requirement.
 */
export function isFreelancerRequestPoint(point: VerifiedPoint): boolean {
  if (point.decision === "other" && point.reason === ASKED_OF_YOU_REASON) {
    return true;
  }
  if (point.label !== "unclear") {
    return false;
  }
  if (point.reason === ASKED_OF_YOU_REASON) {
    return true;
  }
  const combined = `${point.value} ${point.quotes.join(" ")}`;
  return FREELANCER_DIRECT_REQUEST_REGEX.test(combined);
}

function rewriteUnquotedSegment(segment: string, isFirstSegment: boolean): string {
  return segment.replace(PERSPECTIVE_WORD_REGEX, (match: string, offset: number) => {
    // Preserve country abbreviation "US" and Latin/list markers ("i.e.", "(i)").
    if (match === "US") {
      return match;
    }
    const lower = match.toLowerCase().replace(/[\u2018\u2019]/g, "'");
    if (lower === "i") {
      const before = segment.slice(0, offset);
      const after = segment.slice(offset + match.length);
      if (
        (after.startsWith(".") && /[a-zA-Z]/.test(after[1] ?? "")) ||
        (before.endsWith("(") && after.startsWith(")"))
      ) {
        return match;
      }
    }
    const replacement = THIRD_PERSON_REPLACEMENTS.get(lower);
    if (!replacement) {
      return match;
    }
    if (isFirstSegment && offset === 0 && /^[A-Z]/.test(match)) {
      return replacement[0].toUpperCase() + replacement.slice(1);
    }
    return replacement;
  });
}

/**
 * Rewrites derived text outside double quotation marks into neutral third person:
 * client first-person pronouns become "the client" forms and freelancer
 * second-person pronouns become "the freelancer" forms.
 */
export function toThirdPersonWording(text: string): string {
  return text
    .split(QUOTED_SPAN_SPLIT_REGEX)
    .map((segment, index) =>
      index % 2 === 1 ? segment : rewriteUnquotedSegment(segment, index === 0),
    )
    .join("");
}

/**
 * Normalizes the Project / deliverable line wording by replacing client
 * possessives (`my`/`our`) before a noun with `a`/`an` outside quotes,
 * while rewriting any other unquoted perspective words to third person.
 */
export function projectWording(text: string): string {
  return text
    .split(QUOTED_SPAN_SPLIT_REGEX)
    .map((segment, index) =>
      index % 2 === 1
        ? segment
        : rewriteUnquotedSegment(
            segment.replace(
              /(?<![a-zA-Z0-9'\u2018\u2019])(?:my|our)\s+([a-zA-Z0-9]+)/gi,
              (match: string, nextWord: string, offset: number) => {
                const article = /^[aeiou]/i.test(nextWord) ? "an" : "a";
                const isCap = index === 0 && offset === 0 && /^[A-Z]/.test(match);
                return `${isCap ? article[0].toUpperCase() + article.slice(1) : article} ${nextWord}`;
              },
            ),
            index === 0,
          ),
    )
    .join("");
}

function normalizeDerivedPointText(point: VerifiedPoint, text: string): string {
  return isReplyNotePoint(point) ? text : toThirdPersonWording(text);
}

const BUDGET_LINE_LABELS: Partial<Record<Decision, string>> = {
  budget: "Budget",
  revisions: "Revisions",
};

function isBudgetPoint(point: VerifiedPoint): boolean {
  return point.decision === "budget" || point.decision === "revisions";
}

function getDecisionTitle(decision: Decision): string {
  return DECISION_TITLES.get(decision) ?? decision;
}

/**
 * Drops points whose value is empty/whitespace when another point for the same
 * decision has a non-empty value (so a bare "Budget:" never sits next to "Budget: ₹10–20k").
 */
function selectConfirmedDecisionPoints(
  points: VerifiedPoint[],
  kind: ProjectKind,
): VerifiedPoint[] {
  const hasValue = (p: VerifiedPoint): boolean =>
    pointValue(p, kind).trim().length > 0;
  const valuedDecisions = new Set<Decision>(
    points.filter(hasValue).map((p) => p.decision),
  );
  const nonEmptyFiltered = points.filter(
    (p) => hasValue(p) || !valuedDecisions.has(p.decision),
  );

  return nonEmptyFiltered;
}

function formatChecklistLine(
  decision: Decision,
  title: string,
  item: ChecklistItem | undefined,
  allPoints: VerifiedPoint[],
  kind: ProjectKind,
): string {
  const status = item?.status ?? "missing";

  if (status === "not_checked") {
    return `[ ] ${title}: Not checked`;
  }

  const rawSourcePoints =
    item && item.points.length > 0
      ? item.points
      : allPoints.filter((p) => p.decision === decision);
  const confirmedSourcePoints = selectConfirmedDecisionPoints(
    rawSourcePoints.filter(
      (point) =>
        isConfirmedAndIncluded(point) &&
        !isFreelancerRequestPoint(point) &&
        !isGreetingOrFillerPoint(point),
    ),
    kind,
  );
  const confirmedValues: string[] = [];
  const seenValues = new Set<string>();
  for (const point of confirmedSourcePoints) {
    const val = pointValue(point, kind);
    if (val.trim().length === 0) {
      continue;
    }
    const normVal = normalizeDedupeText(val);
    if (!seenValues.has(normVal)) {
      seenValues.add(normVal);
      confirmedValues.push(val);
    }
  }

  if (status === "confirmed") {
    const valueText =
      confirmedValues.length > 0
        ? confirmedValues.join(", ")
        : "To be confirmed";
    return `[x] ${title}: ${valueText}`;
  }

  // Open items read as "To be confirmed" after any confirmed values.
  return `[ ] ${title}: ${[...confirmedValues, "To be confirmed"].join(", ")}`;
}

/** The value a point shows in the brief: reply answers use their brief wording. */
function pointValue(
  point: VerifiedPoint & { fromReply?: boolean },
  kind: ProjectKind,
): string {
  if (isReplyNotePoint(point) && point.decision === "other") {
    return point.value;
  }
  return (
    replyAnswerWording(point, kind)?.value ??
    normalizeDerivedPointText(point, point.value)
  );
}

/** A requirement line. Reply answers read as "Label: value", other points keep their normalized text. */
function requirementText(
  point: VerifiedPoint & { fromReply?: boolean },
  kind: ProjectKind,
): string {
  if (isReplyNotePoint(point) && point.decision === "other") {
    return point.value;
  }
  const answer = replyAnswerWording(point, kind);
  return answer
    ? `${answer.label}: ${answer.value}`
    : normalizeDerivedPointText(point, point.value);
}

function formatOpenQuestionLine(
  point: VerifiedPoint,
  titleForDecision: (decision: Decision) => string,
): string {
  const title = titleForDecision(point.decision);
  const quote = point.quotes[0] ?? point.value;
  const rawDetail = point.reason || point.subLabel || "unclear";
  const detail = normalizeDerivedPointText(point, rawDetail);
  return `${title}: "${quote}" (${detail})`;
}

/**
 * Builds a structured brief strictly from verified points, checklist items,
 * and fixed template wording — no generated or unverified prose is added.
 */
export function buildBrief(
  points: VerifiedPoint[],
  checklist: ChecklistItem[],
  kind: ProjectKind = "website",
): Brief {
  const briefPoints = points.filter(
    (p) => !isFreelancerRequestPoint(p) && !isGreetingOrFillerPoint(p),
  );
  const confirmedIncluded = selectConfirmedDecisionPoints(
    briefPoints.filter(isConfirmedAndIncluded),
    kind,
  );
  const templateTitles = new Map<Decision, string>(
    getProjectTemplate(kind).checklistDecisions.map((d) => [d.decision, d.title]),
  );

  // Line keys are "decision:pointId" (or "checklist:decision"), so a line keeps its
  // key when its point changes section, e.g. after a label change.

  // 1. Project
  const projectPoints = confirmedIncluded.filter(
    (p) => p.decision === "deliverable",
  );
  const projectEntries: KeyedLine[] =
    projectPoints.length > 0
      ? dedupeEntries(
          projectPoints.map((p) => ({
            text: (isReplyNotePoint(p) ? p.value : projectWording(p.value)).replace(
              /^Project:\s*/i,
              "",
            ),
            key: `deliverable:${p.id}`,
          })),
        )
      : [{ text: "Project: To be confirmed", key: "deliverable:none" }];

  // 2. Timeline (the deadline is shown here, not as a checklist item)
  const deadlinePoint = confirmedIncluded.find(
    (p) => p.decision === "deadline",
  );
  const timelineEntries: KeyedLine[] = [
    deadlinePoint
      ? {
          text: normalizeDerivedPointText(deadlinePoint, deadlinePoint.value),
          key: `deadline:${deadlinePoint.id}`,
        }
      : { text: "To be confirmed", key: "deadline:none" },
  ];

  // 3. Confirmed requirements (everything confirmed except Project, Timeline, Budget and Revisions)
  const requirementPoints = confirmedIncluded.filter(
    (p) =>
      p.decision !== "deliverable" &&
      p.decision !== "deadline" &&
      !isBudgetPoint(p),
  );
  const requirementEntries: KeyedLine[] =
    requirementPoints.length > 0
      ? dedupeEntries(
          requirementPoints.map((p) => ({
            text: requirementText(p, kind),
            key: `${p.decision}:${p.id}`,
          })),
        )
      : [{ text: "To be confirmed", key: "requirements:none" }];

  // 3b. Budget and revisions (omitted when none is confirmed)
  const budgetEntries: KeyedLine[] = dedupeEntries(
    confirmedIncluded
      .filter(isBudgetPoint)
      .flatMap((p) => {
        const answer = replyAnswerWording(p, kind);
        const label = answer?.label ?? BUDGET_LINE_LABELS[p.decision];
        const value = answer?.value ?? normalizeDerivedPointText(p, p.value);
        if (value.trim().length === 0) {
          return [];
        }
        return [
          {
            text: `${label}: ${value}`,
            key: `${p.decision}:${p.id}`,
          },
        ];
      }),
  );

  // 4. Out of scope (omitted when there are no excluded points)
  // One line per excluded thing: the AI can report the same exclusion under two
  // decisions (bakery: "mobile app" as platform and as deliverable).
  const seenExcluded = new Set<string>();
  const excludedPoints = briefPoints.filter((p) => {
    if (p.subLabel !== "excluded") {
      return false;
    }
    const key = p.value.trim().toLowerCase().replace(/\s+/g, " ");
    if (seenExcluded.has(key)) {
      return false;
    }
    seenExcluded.add(key);
    return true;
  });

  // 5. Deliverables checklist
  const checklistByDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );
  const titleForDecision = (decision: Decision): string =>
    checklistByDecision.get(decision)?.title ??
    templateTitles.get(decision) ??
    getDecisionTitle(decision);

  // Rows follow the checklist passed in (sourced from getProjectTemplate(kind)).
  const checklistEntries: KeyedLine[] = checklist
    .filter((item) => item.decision !== "deadline" && !item.notApplicable)
    .map((item) => ({
      text: formatChecklistLine(
        item.decision,
        item.title,
        checklistByDecision.get(item.decision),
        briefPoints,
        kind,
      ),
      key: `checklist:${item.decision}`,
    }));

  // 6. Open questions (unclear points for unanswered decisions, excluding requests addressed to the freelancer)
  const confirmedDecisions = new Set<Decision>(
    confirmedIncluded.map((p) => p.decision),
  );
  const isDecisionAnswered = (decision: Decision): boolean =>
    !MULTI_ITEM_DECISIONS.has(decision) &&
    (confirmedDecisions.has(decision) ||
      checklistByDecision.get(decision)?.status === "confirmed");

  const unclearPoints = briefPoints.filter(
    (p) => p.label === "unclear" && !isDecisionAnswered(p.decision),
  );
  const seenOpenTexts = new Set<string>();
  const seenOpenQuotes = new Set<string>();
  const seenHedgedQuotes = new Set<string>();
  const openQuestionEntries: KeyedLine[] = [];
  for (const p of unclearPoints) {
    const text = formatOpenQuestionLine(p, titleForDecision);
    const normText = normalizeDedupeText(text);
    const normQuote = normalizeDedupeText(p.quotes[0] ?? p.value);
    if (seenOpenTexts.has(normText)) {
      continue;
    }
    if (
      seenHedgedQuotes.has(normQuote) ||
      (p.subLabel === "hedged" && seenOpenQuotes.has(normQuote))
    ) {
      continue;
    }
    seenOpenTexts.add(normText);
    seenOpenQuotes.add(normQuote);
    if (p.subLabel === "hedged") {
      seenHedgedQuotes.add(normQuote);
    }
    openQuestionEntries.push({
      text,
      key: `${p.decision}:${p.id}`,
    });
  }

  // 7. Your terms (fixed freelancer reminders)
  const termsEntries: KeyedLine[] = [];
  if (!confirmedIncluded.some((p) => p.decision === "payment_terms")) {
    termsEntries.push({ text: "Payment terms: add to your quote", key: "terms:payment" });
  }
  const maintenanceItem = checklist.find((item) => item.decision === "maintenance");
  if (
    !maintenanceItem?.notApplicable &&
    !confirmedIncluded.some((p) => p.decision === "maintenance")
  ) {
    termsEntries.push({ text: "Maintenance: add to your quote", key: "terms:maintenance" });
  }

  const sections: BriefSection[] = [
    keyedSection("Project", projectEntries),
    keyedSection("Timeline", timelineEntries),
    keyedSection("Confirmed requirements", requirementEntries),
  ];

  if (budgetEntries.length > 0) {
    sections.push(keyedSection("Budget and revisions", budgetEntries));
  }

  if (excludedPoints.length > 0) {
    sections.push(
      keyedSection(
        "Out of scope",
        excludedPoints.map((p) => ({
          text: `Not included: ${normalizeDerivedPointText(p, p.value)}`,
          key: `out_of_scope:${p.id}`,
        })),
      ),
    );
  }

  sections.push(
    keyedSection("Deliverables checklist", checklistEntries),
    keyedSection("Open questions", openQuestionEntries),
  );

  if (termsEntries.length > 0) {
    sections.push(keyedSection("Your terms", termsEntries));
  }

  return { sections };
}

/**
 * Renders a `Brief` as plain text with section headings and one item per line.
 */
export function briefToPlainText(brief: Brief): string {
  return brief.sections
    .filter((section) => section.heading !== "Your terms")
    .map((section) =>
      section.lines.length > 0
        ? [section.heading, ...section.lines].join("\n")
        : section.heading,
    )
    .join("\n\n");
}

/**
 * Renders a `Brief` as Markdown (`## Heading` and `- ` bullet items,
 * keeping checklist items as `- [x] ...` / `- [ ] ...`).
 */
export function briefToMarkdown(brief: Brief): string {
  return brief.sections
    .filter((section) => section.heading !== "Your terms")
    .map((section) => {
      const heading = `## ${section.heading}`;
      if (section.lines.length === 0) {
        return heading;
      }
      const bullets = section.lines.map((line) => `- ${line}`);
      return [heading, ...bullets].join("\n");
    })
    .join("\n\n");
}
