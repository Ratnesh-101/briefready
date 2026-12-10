import { CHECKLIST_DECISIONS, type ChecklistItem } from "./checklist";
import type { Decision, VerifiedPoint } from "./verifier";

export type BriefSection = {
  heading: string;
  lines: string[];
};

export type Brief = {
  sections: BriefSection[];
};

const EXTRA_DECISION_TITLES: Partial<Record<Decision, string>> = {
  deliverable: "Project",
  platform: "Platform",
  other: "Other",
};

const DECISION_TITLES = new Map<Decision, string>([
  ...CHECKLIST_DECISIONS.map((d): [Decision, string] => [d.decision, d.title]),
  ...(Object.entries(EXTRA_DECISION_TITLES) as [Decision, string][]),
]);

function isConfirmedAndIncluded(point: VerifiedPoint): boolean {
  return point.label === "confirmed" && point.subLabel !== "excluded";
}

function getDecisionTitle(decision: Decision): string {
  return DECISION_TITLES.get(decision) ?? decision;
}

function formatChecklistLine(
  decision: Decision,
  title: string,
  item: ChecklistItem | undefined,
  allPoints: VerifiedPoint[],
): string {
  const status = item?.status ?? "missing";

  if (status === "not_checked") {
    return `[ ] ${title}: Not checked`;
  }

  if (status === "confirmed") {
    const sourcePoints =
      item && item.points.length > 0
        ? item.points
        : allPoints.filter((p) => p.decision === decision);
    const values = sourcePoints
      .filter(isConfirmedAndIncluded)
      .map((p) => p.value);
    const valueText =
      values.length > 0 ? values.join(", ") : "To be confirmed";
    return `[x] ${title}: ${valueText}`;
  }

  return `[ ] ${title}: To be confirmed`;
}

function formatOpenQuestionLine(point: VerifiedPoint): string {
  const title = getDecisionTitle(point.decision);
  const quote = point.quotes[0] ?? point.value;
  const detail = point.reason || point.subLabel || "unclear";
  return `${title}: "${quote}" (${detail})`;
}

/**
 * Builds a structured brief strictly from verified points, checklist items,
 * and fixed template wording — no generated or unverified prose is added.
 */
export function buildBrief(
  points: VerifiedPoint[],
  checklist: ChecklistItem[],
): Brief {
  const confirmedIncluded = points.filter(isConfirmedAndIncluded);

  // 1. Project
  const projectPoints = confirmedIncluded.filter(
    (p) => p.decision === "deliverable",
  );
  const projectLines =
    projectPoints.length > 0
      ? projectPoints.map((p) => `Project: ${p.value}`)
      : ["Project: To be confirmed"];

  // 2. Deadline
  const deadlinePoint = confirmedIncluded.find(
    (p) => p.decision === "deadline",
  );
  const deadlineLines = [
    deadlinePoint ? deadlinePoint.value : "To be confirmed",
  ];

  // 3. Confirmed requirements (everything confirmed except Project & Deadline)
  const requirementPoints = confirmedIncluded.filter(
    (p) => p.decision !== "deliverable" && p.decision !== "deadline",
  );
  const requirementLines =
    requirementPoints.length > 0
      ? requirementPoints.map((p) => p.value)
      : ["To be confirmed"];

  // 4. Out of scope (omitted when there are no excluded points)
  const excludedPoints = points.filter((p) => p.subLabel === "excluded");

  // 5. Deliverables checklist
  const checklistByDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );
  const checklistLines = CHECKLIST_DECISIONS.map(({ decision, title }) =>
    formatChecklistLine(
      decision,
      title,
      checklistByDecision.get(decision),
      points,
    ),
  );

  // 6. Open questions (all unclear points)
  const unclearPoints = points.filter((p) => p.label === "unclear");
  const openQuestionLines = unclearPoints.map(formatOpenQuestionLine);

  // 7. Your terms (fixed freelancer reminders)
  const termsLines = [
    "Payment terms: add to your quote",
    "Maintenance: add to your quote",
  ];

  const sections: BriefSection[] = [
    { heading: "Project", lines: projectLines },
    { heading: "Deadline", lines: deadlineLines },
    { heading: "Confirmed requirements", lines: requirementLines },
  ];

  if (excludedPoints.length > 0) {
    sections.push({
      heading: "Out of scope",
      lines: excludedPoints.map((p) => `Not included: ${p.value}`),
    });
  }

  sections.push(
    { heading: "Deliverables checklist", lines: checklistLines },
    { heading: "Open questions", lines: openQuestionLines },
    { heading: "Your terms", lines: termsLines },
  );

  return { sections };
}

/**
 * Renders a `Brief` as plain text with section headings and one item per line.
 */
export function briefToPlainText(brief: Brief): string {
  return brief.sections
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
