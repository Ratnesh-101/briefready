import { CHECKLIST_DECISIONS, type ChecklistItem } from "./checklist";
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

  // Line keys are "decision:pointId" (or "checklist:decision"), so a line keeps its
  // key when its point changes section, e.g. after a label change.

  // 1. Project
  const projectPoints = confirmedIncluded.filter(
    (p) => p.decision === "deliverable",
  );
  const projectEntries: KeyedLine[] =
    projectPoints.length > 0
      ? projectPoints.map((p) => ({
          text: `Project: ${p.value}`,
          key: `deliverable:${p.id}`,
        }))
      : [{ text: "Project: To be confirmed", key: "deliverable:none" }];

  // 2. Deadline
  const deadlinePoint = confirmedIncluded.find(
    (p) => p.decision === "deadline",
  );
  const deadlineEntries: KeyedLine[] = [
    deadlinePoint
      ? { text: deadlinePoint.value, key: `deadline:${deadlinePoint.id}` }
      : { text: "To be confirmed", key: "deadline:none" },
  ];

  // 3. Confirmed requirements (everything confirmed except Project & Deadline)
  const requirementPoints = confirmedIncluded.filter(
    (p) => p.decision !== "deliverable" && p.decision !== "deadline",
  );
  const requirementEntries: KeyedLine[] =
    requirementPoints.length > 0
      ? requirementPoints.map((p) => ({
          text: p.value,
          key: `${p.decision}:${p.id}`,
        }))
      : [{ text: "To be confirmed", key: "requirements:none" }];

  // 4. Out of scope (omitted when there are no excluded points)
  const excludedPoints = points.filter((p) => p.subLabel === "excluded");

  // 5. Deliverables checklist
  const checklistByDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );
  const checklistEntries: KeyedLine[] = CHECKLIST_DECISIONS.map(
    ({ decision, title }) => ({
      text: formatChecklistLine(
        decision,
        title,
        checklistByDecision.get(decision),
        points,
      ),
      key: `checklist:${decision}`,
    }),
  );

  // 6. Open questions (all unclear points)
  const unclearPoints = points.filter((p) => p.label === "unclear");
  const openQuestionEntries: KeyedLine[] = unclearPoints.map((p) => ({
    text: formatOpenQuestionLine(p),
    key: `${p.decision}:${p.id}`,
  }));

  // 7. Your terms (fixed freelancer reminders)
  const termsEntries: KeyedLine[] = [
    { text: "Payment terms: add to your quote", key: "terms:payment" },
    { text: "Maintenance: add to your quote", key: "terms:maintenance" },
  ];

  const sections: BriefSection[] = [
    keyedSection("Project", projectEntries),
    keyedSection("Deadline", deadlineEntries),
    keyedSection("Confirmed requirements", requirementEntries),
  ];

  if (excludedPoints.length > 0) {
    sections.push(
      keyedSection(
        "Out of scope",
        excludedPoints.map((p) => ({
          text: `Not included: ${p.value}`,
          key: `out_of_scope:${p.id}`,
        })),
      ),
    );
  }

  sections.push(
    keyedSection("Deliverables checklist", checklistEntries),
    keyedSection("Open questions", openQuestionEntries),
    keyedSection("Your terms", termsEntries),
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
