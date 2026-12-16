import { isWholeFeatureSetOpen, type ChecklistItem } from "./checklist";
import type { ProjectKind } from "./projectKind";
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
  scope: {
    label: "Scope",
    values: {
      "Core screens only": "core screens only",
      "Core screens plus web admin": "core screens plus web admin",
      "The full list as described": "full list as described",
      "Logo only": "logo only",
      "Logo plus brand colours and fonts": "logo plus brand colours and fonts",
      "Logo plus stationery or social media kit":
        "logo plus stationery or social media kit",
      "Core modules only": "core modules only",
      "Core modules plus admin panel": "core modules plus admin panel",
    },
  },
  platform: {
    label: "Platforms or formats",
    values: {
      "Android only": "Android only",
      "iOS only": "iOS only",
      "Android and iOS": "Android and iOS",
      "Vector and raster": "vector and raster",
      "Raster only": "raster only",
      "Print-ready PDF too": "print-ready PDF too",
      "Desktop browser only": "desktop browser only",
      "Mobile too": "mobile too",
      "Desktop and mobile": "desktop and mobile",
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
  if (!wording) return null;
  return { label: wording.label, value: wording.values[point.value] ?? point.value };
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
 * Questions for a project that is not a website. They replace the website-only
 * ones (pages, ordering, hosting), which are not asked for these kinds.
 */
const NON_WEBSITE_OPTIONS: Record<
  Exclude<ProjectKind, "website">,
  Partial<Record<Decision, { question: string; options: string[] }>>
> = {
  mobile_app: {
    scope: {
      question: "Which screens or features do you need?",
      options: ["Core screens only", "Core screens plus web admin", "The full list as described"],
    },
    platform: {
      question: "Which platforms do you need?",
      options: ["Android only", "iOS only", "Android and iOS"],
    },
  },
  branding: {
    scope: {
      question: "What exactly do you need?",
      options: ["Logo only", "Logo plus brand colours and fonts", "Logo plus stationery or social media kit"],
    },
    platform: {
      question: "Which file formats do you need?",
      options: ["Vector and raster", "Raster only", "Print-ready PDF too"],
    },
  },
  web_app: {
    scope: {
      question: "Which modules do you need?",
      options: ["Core modules only", "Core modules plus admin panel", "The full list as described"],
    },
    platform: {
      question: "Which platforms do you need?",
      options: ["Desktop browser only", "Mobile too", "Desktop and mobile"],
    },
  },
};

const NON_WEBSITE_PRIORITY: Decision[] = [
  "scope",
  "platform",
  "budget",
  "revisions",
  "payment_terms",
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

const BRANDING_FILE_FORMATS_REGEX =
  /\b(?:vector|raster|svg|eps|psd|pdf|png|jpe?g)\b/i;

/**
 * Follow-up questions in `QUESTION_PRIORITY` order for checklist items whose
 * status is `"missing"` or `"unclear"`. The first `CORE_QUESTION_COUNT` are the
 * main questions; the rest are optional. `"not_checked"` and `"confirmed"` items
 * are never asked.
 */
export function buildQuestions(
  checklist: ChecklistItem[],
  kind: ProjectKind = "website",
): Question[] {
  const byDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );
  const priority = kind === "website" ? QUESTION_PRIORITY : NON_WEBSITE_PRIORITY;
  const hasBrandingFileFormats =
    kind === "branding" &&
    checklist.some((item) =>
      item.points.some(
        (point) =>
          point.label === "confirmed" &&
          point.subLabel !== "excluded" &&
          BRANDING_FILE_FORMATS_REGEX.test(point.value),
      ),
    );

  const questions: Question[] = [];

  for (const decision of priority) {
    if (decision === "platform" && hasBrandingFileFormats) {
      continue;
    }
    const item = byDecision.get(decision);
    const answeredByReply = item?.points.some(
      (point) => point.fromReply === true && point.label === "confirmed",
    );
    const hasOpenListItem =
      decision === "features" &&
      item?.points.some(
        (point) =>
          point.label === "unclear" &&
          !(answeredByReply && point.subLabel === "hedged") &&
          !isWholeFeatureSetOpen(point),
      );
    const hasConfirmedItem = item?.points.some(
      (point) => point.label === "confirmed" && point.subLabel !== "excluded",
    );
    if (
      !item ||
      (hasConfirmedItem && !hasOpenListItem) ||
      (item.status !== "missing" && item.status !== "unclear" && !hasOpenListItem)
    ) {
      continue;
    }

    const entry =
      kind === "website"
        ? OPTIONS[decision]
        : (NON_WEBSITE_OPTIONS[kind]?.[decision] ?? OPTIONS[decision]);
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
 * Formats follow-up questions into a plain-text WhatsApp/chat message
 * with no Markdown syntax. Returns `""` when there are no questions.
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
    const header = `${index + 1}. ${question.text}`;
    if (question.options.length === 0) {
      return header;
    }
    const optionLines = question.options.map(
      (opt) => `${opt.letter}) ${opt.label}`,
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
