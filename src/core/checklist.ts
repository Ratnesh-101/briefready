import type { Span } from "./types";
import type { ProjectKind } from "./projectKind";
import { getProjectTemplate, PROJECT_TEMPLATES } from "./projectTemplates";
import type { Decision, VerifiedPoint } from "./verifier";

/**
 * Fixed list of website scope decisions tracked on every brief,
 * ordered from highest-impact project scope items to style details.
 */
export const CHECKLIST_DECISIONS: { decision: Decision; title: string }[] =
  PROJECT_TEMPLATES.website.checklistDecisions.map((item) => ({ ...item }));

/** Decisions made of independent items, where one confirmed item confirms the decision. */
const LIST_STATUS_DECISIONS: ReadonlySet<Decision> = new Set<Decision>(["features"]);

export type ChecklistStatus =
  | "confirmed"
  | "unclear"
  | "missing"
  | "not_checked";

export type ChecklistItem = {
  decision: Decision;
  title: string;
  status: ChecklistStatus;
  points: (VerifiedPoint & { fromReply?: boolean })[];
  /** Set for website-only decisions on a non-website project: not shown or asked. */
  notApplicable?: true;
};

export type RuleDeadlineDate = {
  text: string;
  span: Span;
};

function isConfirmedAndIncluded(point: VerifiedPoint): boolean {
  return point.label === "confirmed" && point.subLabel !== "excluded";
}

/** True only when an unclear Features point says the entire set is undecided. */
export function isWholeFeatureSetOpen(point: VerifiedPoint): boolean {
  return /\b(?:core\s+features?|feature\s+set|features?)\b.{0,48}\b(?:aren't|are\s+not|isn't|is\s+not|not\s+fixed|still\s+open|undecided|depends)\b/i.test(
    `${point.value} ${point.quotes.join(" ")}`,
  );
}

// Points may carry `fromReply` once a client reply has been applied.
type ChecklistPoint = VerifiedPoint & { fromReply?: boolean };

function resolveStatus(
  decision: Decision,
  decisionPoints: ChecklistPoint[],
  aiAvailable: boolean,
  ruleFoundDeadline: boolean,
): ChecklistStatus {
  if (decisionPoints.length === 0) {
    // Without AI extraction, a decision with no rule-found point is "not checked":
    // the client may have mentioned it in a way the rules do not parse. Rule-found
    // dates are shown as unclear (with rule date evidence) rather than missing.
    if (!aiAvailable) {
      return decision === "deadline" && ruleFoundDeadline
        ? "unclear"
        : "not_checked";
    }
    return "missing";
  }

  const hasConfirmed = decisionPoints.some(isConfirmedAndIncluded);
  // Once the client's reply has answered this decision, a hedged point left open
  // (it has no question of its own) does not reopen the decision.
  const answeredByReply = decisionPoints.some(
    (p) => p.fromReply === true && isConfirmedAndIncluded(p),
  );
  const hasUnclear = decisionPoints.some(
    (p) =>
      p.label === "unclear" &&
      p.reason !== "value goes beyond the quote" &&
      !(answeredByReply && p.subLabel === "hedged"),
  );

  if (hasConfirmed && !hasUnclear) {
    return "confirmed";
  }

  // A list decision (features) is a set of independent items: a clearly confirmed item
  // confirms it when the only open items are items with vague wording ("easy CMS"); those
  // stay unclear points under Open questions. Hedged extras ("maybe a blog later") still keep
  // it open, because the client has not decided the scope; so do items the AI itself marked
  // open ("how customers order is unclear") and conflicts. Single-answer decisions (pages,
  // budget, ...) are not affected.
  if (
    hasConfirmed &&
    LIST_STATUS_DECISIONS.has(decision) &&
    !decisionPoints.some(
      (p) =>
        p.label === "unclear" &&
        isWholeFeatureSetOpen(p),
    )
  ) {
    return "confirmed";
  }

  return "unclear";
}

/**
 * Groups verified points into the template's checklist rows (`getProjectTemplate(kind)`)
 * and marks out-of-template website decisions as `notApplicable: true`.
 */
export function buildChecklist(
  points: VerifiedPoint[],
  aiAvailable: boolean,
  ruleFoundDeadline: boolean,
  ruleDeadlineDates: readonly RuleDeadlineDate[] = [],
  kind: ProjectKind = "website",
): ChecklistItem[] {
  const byDecision = new Map<Decision, VerifiedPoint[]>();
  for (const point of points) {
    const existing = byDecision.get(point.decision) ?? [];
    existing.push(point);
    byDecision.set(point.decision, existing);
  }

  const template = getProjectTemplate(kind);
  const inTemplate = new Set<Decision>(
    template.checklistDecisions.map((d) => d.decision),
  );
  const outOfTemplate = CHECKLIST_DECISIONS.filter(
    (d) => !inTemplate.has(d.decision),
  );

  const toChecklistItem = (
    decision: Decision,
    title: string,
    notApplicable: boolean,
  ): ChecklistItem => {
    const decisionPoints = byDecision.get(decision) ?? [];
    const itemPoints =
      !aiAvailable &&
      decision === "deadline" &&
      ruleFoundDeadline &&
      decisionPoints.length === 0 &&
      ruleDeadlineDates.length > 0
        ? ruleDeadlineDates.map((d, idx) => ({
            id: `rule-deadline-${idx + 1}`,
            decision: "deadline" as const,
            value: d.text,
            label: "unclear" as const,
            reason: "found by rules, confirm deadline",
            quotes: [d.text],
            spans: [d.span],
            snapped: false,
          }))
        : decisionPoints;

    return {
      decision,
      title,
      status: resolveStatus(
        decision,
        decisionPoints,
        aiAvailable,
        ruleFoundDeadline,
      ),
      points: itemPoints,
      ...(notApplicable ? { notApplicable: true as const } : {}),
    };
  };

  return [
    ...template.checklistDecisions.map(({ decision, title }) =>
      toChecklistItem(decision, title, false),
    ),
    ...outOfTemplate.map(({ decision, title }) =>
      toChecklistItem(decision, title, true),
    ),
  ];
}

/**
 * Decisions shown under "Missing decisions". With AI unavailable, the decisions
 * the rules did not find are "not checked", and they are listed as missing so the
 * freelancer can confirm them.
 */
export function missingDecisionItems(
  checklist: ChecklistItem[],
  aiAvailable: boolean,
): ChecklistItem[] {
  return checklist.filter(
    (item) =>
      !item.notApplicable &&
      (item.status === "missing" || item.status === "unclear" ||
        (!aiAvailable && item.status === "not_checked")),
  );
}

/**
 * The checklist as questions see it. With AI unavailable, "not checked" decisions
 * are asked about too, so the standard questions are always produced.
 */
export function askableChecklist(
  checklist: ChecklistItem[],
  aiAvailable: boolean,
): ChecklistItem[] {
  if (aiAvailable) {
    return checklist;
  }
  return checklist.map((item) =>
    item.status === "not_checked" ? { ...item, status: "missing" } : item,
  );
}
