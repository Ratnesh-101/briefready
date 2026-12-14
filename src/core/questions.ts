import type { ChecklistItem } from "./checklist";
import type { Decision, VerifiedPoint } from "./verifier";

/**
 * Multiple-choice (and free-text for deadline) question catalogue keyed by decision.
 * Designed so clients can answer quickly with short codes like "1b 2a 3a".
 */
export const OPTIONS: Partial<
  Record<Decision, { question: string; options: string[] }>
> = {
  pages: {
    question: "How many pages?",
    options: ["1–2", "3–5", "6–8", "More"],
  },
  features: {
    question: "How should people order or pay?",
    options: [
      "WhatsApp button",
      "Order request form",
      "Online payment",
      "Other",
    ],
  },
  content_provider: {
    question: "Who will provide the text and photos?",
    options: ["You'll send them", "I write them", "A mix"],
  },
  budget: {
    question: "What budget range?",
    options: ["under ₹10k", "₹10–20k", "₹20–40k", "above ₹40k"],
  },
  revisions: {
    question: "How many rounds of changes?",
    options: ["1", "2", "3 or more"],
  },
  hosting_domain: {
    question: "Hosting and domain?",
    options: ["I already have them", "Please set them up"],
  },
  deadline: {
    question: "What date do you need it by?",
    options: [],
  },
};

/**
 * Order in which follow-up questions are asked so the most important
 * scope-sizing questions come first and the message stays short.
 */
export const QUESTION_PRIORITY: Decision[] = [
  "pages",
  "features",
  "content_provider",
  "budget",
  "revisions",
  "hosting_domain",
  "deadline",
];

export type Question = {
  decision: Decision;
  text: string;
  options: { letter: string; label: string }[];
};

const INTRO_LINE =
  'Hi! A few quick questions so I can give you a firm quote. Reply with the letters, e.g. "1b 2a 3a". Anything else, just write it and I\'ll update the brief 🙂';

/**
 * Picks up to `max` follow-up questions in `QUESTION_PRIORITY` order
 * for checklist items whose status is `"missing"` or `"unclear"`.
 * `"not_checked"` and `"confirmed"` items are never asked.
 */
export function buildQuestions(
  checklist: ChecklistItem[],
  max = 6,
): Question[] {
  if (max <= 0) {
    return [];
  }

  const byDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );

  const questions: Question[] = [];

  for (const decision of QUESTION_PRIORITY) {
    if (questions.length >= max) {
      break;
    }

    const item = byDecision.get(decision);
    if (!item || (item.status !== "missing" && item.status !== "unclear")) {
      continue;
    }

    const entry = OPTIONS[decision];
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
export function activeQuestionList(
  frozen: Question[] | null,
  live: Question[],
): Question[] {
  return frozen ?? live;
}

/**
 * Formats follow-up questions into a plain-text WhatsApp/chat message
 * with no Markdown syntax. Returns `""` when there are no questions.
 */
export function formatQuestionsMessage(questions: Question[]): string {
  if (questions.length === 0) {
    return "";
  }

  const blocks = questions.map((question, index) => {
    const header = `${index + 1}. ${question.text}`;
    if (question.options.length === 0) {
      return header;
    }
    const optionLines = question.options.map(
      (opt) => `${opt.letter}) ${opt.label}`,
    );
    return [header, ...optionLines].join("\n");
  });

  return [INTRO_LINE, ...blocks].join("\n\n");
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
