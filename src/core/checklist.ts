import type { Span } from "./types";
import type { Decision, VerifiedPoint } from "./verifier";

/**
 * Fixed list of website scope decisions tracked on every brief,
 * ordered from highest-impact project scope items to style details.
 */
export const CHECKLIST_DECISIONS: { decision: Decision; title: string }[] = [
  { decision: "pages", title: "Pages / size" },
  { decision: "features", title: "Features (e.g. orders, payments)" },
  { decision: "deadline", title: "Deadline" },
  { decision: "budget", title: "Budget" },
  { decision: "content_provider", title: "Who provides the content" },
  { decision: "revisions", title: "Rounds of revisions" },
  { decision: "hosting_domain", title: "Hosting and domain" },
  { decision: "maintenance", title: "Maintenance after launch" },
  { decision: "payment_terms", title: "Payment terms" },
  { decision: "design_style", title: "Design style" },
];

export type ChecklistStatus =
  | "confirmed"
  | "unclear"
  | "missing"
  | "not_checked";

export type ChecklistItem = {
  decision: Decision;
  title: string;
  status: ChecklistStatus;
  points: VerifiedPoint[];
};

export type RuleDeadlineDate = {
  text: string;
  span: Span;
};

function isConfirmedAndIncluded(point: VerifiedPoint): boolean {
  return point.label === "confirmed" && point.subLabel !== "excluded";
}

// Points may carry `fromReply` once a client reply has been applied.
type ChecklistPoint = VerifiedPoint & { fromReply?: boolean };

function resolveStatus(
  decision: Decision,
  decisionPoints: ChecklistPoint[],
  aiAvailable: boolean,
  ruleFoundDeadline: boolean,
): ChecklistStatus {
  // Without AI extraction, we cannot claim a decision is missing because the
  // client may have mentioned it in a way deterministic rules do not parse.
  // Only `deadline` can still be checked reliably via rule-based date parsing.
  if (!aiAvailable && !(decision === "deadline" && ruleFoundDeadline)) {
    return "not_checked";
  }

  if (decisionPoints.length === 0) {
    // In rules-only mode when rule-based date parsing found a date, mark Deadline
    // as "unclear" (with rule date evidence) rather than "missing".
    if (!aiAvailable && decision === "deadline" && ruleFoundDeadline) {
      return "unclear";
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
      !(answeredByReply && p.subLabel === "hedged"),
  );

  if (hasConfirmed && !hasUnclear) {
    return "confirmed";
  }

  return "unclear";
}

/**
 * Groups verified points into the fixed `CHECKLIST_DECISIONS` table and
 * computes each decision's status (`confirmed`, `unclear`, `missing`, or `not_checked`).
 */
export function buildChecklist(
  points: VerifiedPoint[],
  aiAvailable: boolean,
  ruleFoundDeadline: boolean,
  ruleDeadlineDates: readonly RuleDeadlineDate[] = [],
): ChecklistItem[] {
  const byDecision = new Map<Decision, VerifiedPoint[]>();
  for (const point of points) {
    const existing = byDecision.get(point.decision) ?? [];
    existing.push(point);
    byDecision.set(point.decision, existing);
  }

  return CHECKLIST_DECISIONS.map(({ decision, title }) => {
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
            reason: "detected by date rules (AI unavailable)",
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
    };
  });
}
