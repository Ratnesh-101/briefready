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
  other: "Other",
};

const DECISION_TITLES = new Map<Decision, string>([
  ...CHECKLIST_DECISIONS.map((d): [Decision, string] => [d.decision, d.title]),
  ...(Object.entries(EXTRA_DECISION_TITLES) as [Decision, string][]),
]);

function isConfirmedAndIncluded(point: VerifiedPoint): boolean {
  return point.label === "confirmed" && point.subLabel !== "excluded";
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

  const sourcePoints =
    item && item.points.length > 0
      ? item.points
      : allPoints.filter((p) => p.decision === decision);
  const confirmedValues = sourcePoints
    .filter(isConfirmedAndIncluded)
    .map((point) => pointValue(point, kind));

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
  return replyAnswerWording(point, kind)?.value ?? point.value;
}

/** A requirement line. Reply answers read as "Label: value", other points keep their text. */
function requirementText(
  point: VerifiedPoint & { fromReply?: boolean },
  kind: ProjectKind,
): string {
  const answer = replyAnswerWording(point, kind);
  return answer ? `${answer.label}: ${answer.value}` : point.value;
}

/** Project wording: first-person possessives become the object's article ("my bakery" -> "a bakery"). */
function projectWording(value: string): string {
  return value.replace(
    /\b(?:my|our)\s+([a-z])/gi,
    (_match, letter: string) => `${/[aeiou]/i.test(letter) ? "an" : "a"} ${letter}`,
  );
}

function formatOpenQuestionLine(
  point: VerifiedPoint,
  titleForDecision: (decision: Decision) => string,
): string {
  const title = titleForDecision(point.decision);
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
  kind: ProjectKind = "website",
): Brief {
  const confirmedIncluded = points.filter(isConfirmedAndIncluded);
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
      ? projectPoints.map((p) => ({
          text: projectWording(p.value).replace(/^Project:\s*/i, ""),
          key: `deliverable:${p.id}`,
        }))
      : [{ text: "Project: To be confirmed", key: "deliverable:none" }];

  // 2. Timeline (the deadline is shown here, not as a checklist item)
  const deadlinePoint = confirmedIncluded.find(
    (p) => p.decision === "deadline",
  );
  const timelineEntries: KeyedLine[] = [
    deadlinePoint
      ? { text: deadlinePoint.value, key: `deadline:${deadlinePoint.id}` }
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
      ? requirementPoints.map((p) => ({
          text: requirementText(p, kind),
          key: `${p.decision}:${p.id}`,
        }))
      : [{ text: "To be confirmed", key: "requirements:none" }];

  // 3b. Budget and revisions (omitted when none is confirmed)
  const budgetEntries: KeyedLine[] = confirmedIncluded
    .filter(isBudgetPoint)
    .map((p) => {
      const answer = replyAnswerWording(p, kind);
      const label = answer?.label ?? BUDGET_LINE_LABELS[p.decision];
      return {
        text: `${label}: ${answer?.value ?? p.value}`,
        key: `${p.decision}:${p.id}`,
      };
    });

  // 4. Out of scope (omitted when there are no excluded points)
  // One line per excluded thing: the AI can report the same exclusion under two
  // decisions (bakery: "mobile app" as platform and as deliverable).
  const seenExcluded = new Set<string>();
  const excludedPoints = points.filter((p) => {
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
        points,
        kind,
      ),
      key: `checklist:${item.decision}`,
    }));

  // 6. Open questions (all unclear points)
  const unclearPoints = points.filter((p) => p.label === "unclear");
  const openQuestionEntries: KeyedLine[] = unclearPoints.map((p) => ({
    text: formatOpenQuestionLine(p, titleForDecision),
    key: `${p.decision}:${p.id}`,
  }));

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
          text: `Not included: ${p.value}`,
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
