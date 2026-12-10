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

function isConfirmedAndIncluded(point: VerifiedPoint): boolean {
  return point.label === "confirmed" && point.subLabel !== "excluded";
}

function resolveStatus(
  decision: Decision,
  decisionPoints: VerifiedPoint[],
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
    return "missing";
  }

  const hasConfirmed = decisionPoints.some(isConfirmedAndIncluded);
  const hasUnclear = decisionPoints.some((p) => p.label === "unclear");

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
): ChecklistItem[] {
  const byDecision = new Map<Decision, VerifiedPoint[]>();
  for (const point of points) {
    const existing = byDecision.get(point.decision) ?? [];
    existing.push(point);
    byDecision.set(point.decision, existing);
  }

  return CHECKLIST_DECISIONS.map(({ decision, title }) => {
    const decisionPoints = byDecision.get(decision) ?? [];
    return {
      decision,
      title,
      status: resolveStatus(
        decision,
        decisionPoints,
        aiAvailable,
        ruleFoundDeadline,
      ),
      points: decisionPoints,
    };
  });
}
