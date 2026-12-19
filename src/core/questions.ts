import type { ChecklistItem } from "./checklist";
import type { ProjectKind } from "./projectKind";
import { getProjectTemplate, PROJECT_TEMPLATES } from "./projectTemplates";
import type { Decision, VerifiedPoint } from "./verifier";

/**
 * Multiple-choice (and free-text for deadline) website question catalogue keyed by decision.
 * Sourced from `PROJECT_TEMPLATES.website` for backwards compatibility.
 */
export const OPTIONS: Partial<
  Record<Decision, { question: string; options: string[] }>
> = Object.fromEntries(
  Object.entries(PROJECT_TEMPLATES.website.questions).map(([decision, spec]) => [
    decision,
    { question: spec.question, options: [...spec.options] },
  ]),
) as Partial<Record<Decision, { question: string; options: string[] }>>;

/**
 * The brief wording for a point that came from a client reply: its line label
 * and value. Returns `null` for other points, which keep their own text.
 */
export function replyAnswerWording(
  point: {
    decision: Decision;
    value: string;
    fromReply?: boolean;
  },
  kind?: ProjectKind,
): { label: string; value: string } | null {
  if (point.fromReply !== true) {
    return null;
  }
  if (kind !== undefined) {
    const spec = getProjectTemplate(kind).questions[point.decision];
    if (spec?.briefLabel) {
      return {
        label: spec.briefLabel,
        value: spec.briefValues[point.value] ?? point.value,
      };
    }
  }
  const templates = Object.values(PROJECT_TEMPLATES);
  const exact = templates
    .map((template) => template.questions[point.decision])
    .find(
      (spec) =>
        Boolean(spec?.briefLabel) &&
        Object.prototype.hasOwnProperty.call(spec?.briefValues ?? {}, point.value),
    );
  if (exact?.briefLabel) {
    return {
      label: exact.briefLabel,
      value: exact.briefValues[point.value],
    };
  }
  const fallback = templates
    .map((template) => template.questions[point.decision])
    .find((spec) => Boolean(spec?.briefLabel));
  if (!fallback?.briefLabel) {
    return null;
  }
  return {
    label: fallback.briefLabel,
    value: fallback.briefValues[point.value] ?? point.value,
  };
}

/**
 * Order in which website follow-up questions are asked so the most important
 * scope-sizing questions come first and the message stays short.
 */
export const QUESTION_PRIORITY: Decision[] = [
  ...PROJECT_TEMPLATES.website.questionPriority,
];

/**
 * How many questions make up the main list. Questions after them are listed
 * under "More questions (optional)" but keep their numbers, so they can be answered too.
 */
export const CORE_QUESTION_COUNT = 6;

export type Question = {
  decision: Decision;
  text: string;
  options: { letter: string; label: string }[];
};

const INTRO_LINE =
  'Hi! A few quick questions so I can give you a firm quote. Reply with the letters, e.g. "1b 2a 3a". Anything else, just write it and I\'ll update the brief 🙂';

const BRANDING_FILE_FORMATS_REGEX =
  /\b(?:vector|raster|svg|eps|psd|pdf|png|jpe?g)\b/i;

/**
 * Follow-up questions in `template.questionPriority` order for checklist items
 * whose status is `"missing"` or `"unclear"`. Items marked `notApplicable`,
 * `"not_checked"`, and `"confirmed"` are never asked.
 */
export function buildQuestions(
  checklist: ChecklistItem[],
  kind: ProjectKind = "website",
): Question[] {
  const byDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );
  const template = getProjectTemplate(kind);
  const hasDesignFileFormats =
    kind === "design_branding" &&
    checklist.some((item) =>
      item.points.some(
        (point) =>
          point.label === "confirmed" &&
          point.subLabel !== "excluded" &&
          BRANDING_FILE_FORMATS_REGEX.test(point.value),
      ),
    );

  const questions: Question[] = [];

  for (const decision of template.questionPriority) {
    if (decision === "platform" && hasDesignFileFormats) {
      continue;
    }
    const item = byDecision.get(decision);
    if (!item || item.notApplicable === true) {
      continue;
    }
    const answeredByReply = item.points.some(
      (point) => point.fromReply === true && point.label === "confirmed",
    );
    const hasOpenListItem =
      decision === "features" &&
      item.points.some(
        (point) =>
          point.label === "unclear" &&
          !(answeredByReply && point.subLabel === "hedged"),
      );
    // A confirmed facet must not hide other unresolved facets in the same
    // decision (for example, a named colour does not settle the overall style).
    // Ask whenever the decision remains open; list decisions may also have open
    // items while their overall status is confirmed.
    if (
      (item.status !== "missing" && item.status !== "unclear" && !hasOpenListItem)
    ) {
      continue;
    }

    const entry = template.questions[decision];
    if (!entry) {
      continue;
    }

    questions.push({
      decision,
      text: entry.question,
      options: entry.options.map((label, index) => ({
        letter: String.fromCharCode(97 + index),
        label,
      })),
    });
  }

  return questions;
}

/**
 * Id of the follow-up question for a decision. A list has at most one question
 * per decision, so the id is stable across renumbering.
 */
export function questionIdFor(decision: Decision): string {
  return `q-${decision}`;
}

/**
 * Id of the question an evidence point is linked to, or `null` when it has none.
 * Only unclear points that are not hedged are linked. Hedged wording ("maybe a
 * blog later") has no question of its own, so answering a question never closes it.
 */
export function linkedQuestionId(
  point: Pick<VerifiedPoint, "decision" | "label" | "subLabel">,
): string | null {
  if (point.label !== "unclear" || point.subLabel === "hedged") {
    return null;
  }
  return questionIdFor(point.decision);
}

/**
 * Freezes the numbered question list the first time it is shown or copied for an
 * analysis. Frozen questions never move or change number. A decision that becomes
 * open after freezing (for example after a label change) is appended at the end,
 * so it gets a question without renumbering the ones the client already has.
 * An empty live list is not frozen, so questions that appear later can still be numbered.
 */
export function freezeQuestionList(
  frozen: Question[] | null,
  live: Question[],
): Question[] | null {
  if (live.length === 0) {
    return frozen;
  }
  if (frozen === null) {
    return live;
  }
  const shown = new Set(frozen.map((question) => question.decision));
  const added = live.filter((question) => !shown.has(question.decision));
  return added.length === 0 ? frozen : [...frozen, ...added];
}

/**
 * The list clients are numbered against and replies are parsed against:
 * the frozen list when one exists, otherwise the live (effort-ordered) list.
 */
/**
 * True when `shown` asks the decisions it shares with `defaultOrder` in a
 * different order, i.e. effort ordering really moved something. Decisions only
 * in one list (answered or added later) are ignored.
 */
export function isReorderedFrom(
  shown: Question[],
  defaultOrder: Question[],
): boolean {
  const inDefault = new Set(defaultOrder.map((question) => question.decision));
  const inShown = new Set(shown.map((question) => question.decision));
  const a = shown.filter((question) => inDefault.has(question.decision));
  const b = defaultOrder.filter((question) => inShown.has(question.decision));
  return a.some((question, index) => question.decision !== b[index].decision);
}

export function activeQuestionList(
  frozen: Question[] | null,
  live: Question[],
): Question[] {
  return frozen ?? live;
}

/** Recover old reply drafts from the pre-reply list when a stored freeze is absent or malformed. */
export function recoverQuestionList(
  frozen: Question[] | null,
  preReply: Question[],
  current: Question[],
): Question[] {
  if (frozen && frozen.length > 0) return frozen;
  return preReply.length > 0 ? preReply : current;
}

/**
 * Formats follow-up questions into a WhatsApp plain-text message. Question
 * lines start at character 0 wrapped in WhatsApp bold (`*1. ...*`), which
 * also stops WhatsApp's automatic numbered-list indent, and option lines
 * are indented with four literal spaces. Returns `""` when there are no
 * questions.
 */
export function formatQuestionsMessage(
  questions: Question[],
  answered: ReadonlySet<Decision> = new Set(),
): string {
  // Answered questions are left out, but the rest keep their numbers (and their
  // main/optional place), so a reply code still points at the question it means.
  const blocks = questions.map((question, index) => {
    if (answered.has(question.decision)) {
      return null;
    }
    const header = `*${index + 1}. ${question.text}*`;
    if (question.options.length === 0) {
      return header;
    }
    const optionLines = question.options.map(
      (opt) => `    ${opt.letter}) ${opt.label}`,
    );
    return [header, ...optionLines].join("\n");
  });
  const isBlock = (block: string | null): block is string => block !== null;

  let core = blocks.slice(0, CORE_QUESTION_COUNT).filter(isBlock);
  let optional = blocks.slice(CORE_QUESTION_COUNT).filter(isBlock);
  // Promote optional items when every main question has been answered, so the
  // client-facing copy never consists of a greeting plus an optional heading.
  if (core.length === 0 && optional.length > 0) {
    core = optional;
    optional = [];
  }
  if (core.length === 0 && optional.length === 0) {
    return "";
  }
  const optionalSection =
    optional.length > 0
      ? [["More questions (optional):", ...optional].join("\n\n")]
      : [];
  return [INTRO_LINE, ...core, ...optionalSection].join("\n\n");
}

/**
 * Builds a sample client reply that answers every numbered question with a
 * code: option "b" where it exists, otherwise "a". Questions with no options
 * (free text) have no code, so they are left out. Numbering follows the list
 * shown to the client, so the sample never refers to a question that does not exist.
 */
export function buildSampleReply(questions: Question[]): string {
  const tokens: string[] = [];
  questions.forEach((question, index) => {
    if (question.options.length === 0) {
      return;
    }
    const option =
      question.options.find((opt) => opt.letter === "b") ?? question.options[0];
    tokens.push(`${index + 1}${option.letter}`);
  });
  return tokens.join(" ");
}
