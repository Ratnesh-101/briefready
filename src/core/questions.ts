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
  payment_terms: {
    question: "How would you like to pay?",
    options: [
      "50% advance, 50% on delivery",
      "100% on delivery",
      "Milestones",
      "Other",
    ],
  },
  hosting_domain: {
    question: "Hosting and domain?",
    options: ["I already have them", "Please set them up"],
  },
  maintenance: {
    question: "Support after launch?",
    options: ["Not needed", "1 month included", "Monthly plan"],
  },
  deadline: {
    question: "What date do you need it by?",
    options: [],
  },
};

/**
 * How a client's answer reads in the brief, written from the freelancer's point of
 * view (no "you" or "I"). Keyed by decision, then by the option label the client picked.
 */
const REPLY_BRIEF_WORDING: Partial<
  Record<Decision, { label: string; values: Record<string, string> }>
> = {
  pages: {
    label: "Pages",
    values: {
      "1–2": "1–2",
      "3–5": "3–5",
      "6–8": "6–8",
      More: "more than 8",
    },
  },
  features: {
    label: "Ordering",
    values: {
      "WhatsApp button": "WhatsApp button",
      "Order request form": "order request form",
      "Online payment": "online payment",
      Other: "other method, to be confirmed",
    },
  },
  content_provider: {
    label: "Content",
    values: {
      "You'll send them": "client provides text and photos",
      "I write them": "written by the freelancer",
      "A mix": "shared between client and freelancer",
    },
  },
  budget: {
    label: "Budget",
    values: {
      "under ₹10k": "under ₹10k",
      "₹10–20k": "₹10–20k",
      "₹20–40k": "₹20–40k",
      "above ₹40k": "above ₹40k",
    },
  },
  revisions: {
    label: "Revisions",
    values: { "1": "1 round", "2": "2 rounds", "3 or more": "3 or more rounds" },
  },
  hosting_domain: {
    label: "Hosting and domain",
    values: {
      "I already have them": "client already has them",
      "Please set them up": "freelancer sets them up",
    },
  },
  payment_terms: {
    label: "Payment terms",
    values: {
      "50% advance, 50% on delivery": "50% advance, 50% on delivery",
      "100% on delivery": "100% on delivery",
      Milestones: "by milestones",
      Other: "other arrangement, to be confirmed",
    },
  },
  maintenance: {
    label: "Maintenance",
    values: {
      "Not needed": "not needed",
      "1 month included": "1 month included",
      "Monthly plan": "monthly plan",
    },
  },
};

/**
 * The brief wording for a point that came from a client reply: its line label
 * and value. Returns `null` for other points, which keep their own text.
 */
export function replyAnswerWording(point: {
  decision: Decision;
  value: string;
  fromReply?: boolean;
}): { label: string; value: string } | null {
  if (point.fromReply !== true) {
    return null;
  }
  const wording = REPLY_BRIEF_WORDING[point.decision];
  const value = wording?.values[point.value];
  return wording && value !== undefined
    ? { label: wording.label, value }
    : null;
}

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
  "payment_terms",
  "hosting_domain",
  "maintenance",
  "deadline",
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

/**
 * Follow-up questions in `QUESTION_PRIORITY` order for checklist items whose
 * status is `"missing"` or `"unclear"`. The first `CORE_QUESTION_COUNT` are the
 * main questions; the rest are optional. `"not_checked"` and `"confirmed"` items
 * are never asked.
 */
export function buildQuestions(checklist: ChecklistItem[]): Question[] {
  const byDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );

  const questions: Question[] = [];

  for (const decision of QUESTION_PRIORITY) {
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

  const core = blocks.slice(0, CORE_QUESTION_COUNT);
  const optional = blocks.slice(CORE_QUESTION_COUNT);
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
