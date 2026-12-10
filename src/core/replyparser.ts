import type { Question } from "./questions";
import { hasHedge, hasHindiNegation, hasNegationBefore } from "./rules";
import type { Decision, VerifiedPoint } from "./verifier";

/**
 * One successfully parsed multiple-choice answer from a client's reply.
 */
export type ParsedAnswer = {
  questionNumber: number;
  letter: string;
  token: string;
  optionLabel: string;
  decision: Decision;
};

/**
 * Result of parsing a client's reply:
 * - `answers`: clear, unambiguous answers mapped to questions
 * - `unresolved`: anything ambiguous, out of range, or invalid (never guessed)
 */
export type ParseResult = {
  answers: ParsedAnswer[];
  unresolved: { token: string; reason: string }[];
};

type NumberedMatch = {
  kind: "numbered";
  start: number;
  end: number;
  token: string;
  questionNumber: number;
  letters: string[];
};

type BareNumberMatch = {
  kind: "bare_number";
  start: number;
  end: number;
  token: string;
};

type InvalidNumberMatch = {
  kind: "invalid_number";
  start: number;
  end: number;
  token: string;
  reason: string;
};

type ScannedItem = NumberedMatch | BareNumberMatch | InvalidNumberMatch;

// Polite filler words ignored when checking for a pure positional reply ("ok b a c thanks").
const FILLER_WORDS = new Set([
  "ok",
  "okay",
  "thanks",
  "thank",
  "you",
  "thankyou",
  "ty",
  "thx",
  "hi",
  "hello",
  "hey",
  "please",
  "pls",
  "plz",
  "sure",
  "yes",
  "yeah",
  "yep",
  "alright",
  "great",
  "cool",
  "sir",
  "ji",
]);

// Extra reply-specific hedge words beyond `HEDGE_CUES` in `rules.ts`.
const EXTRA_REPLY_HEDGES = /\b(?:probably|unsure|i\s+think|guess)\b/i;

// Matches emojis and joiners/modifiers without matching ASCII digits.
const EMOJI_REGEX =
  /[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]/gu;

// Neutral punctuation stripped when checking positional-only replies (keep `?` to avoid hiding uncertainty).
const NEUTRAL_PUNCTUATION_REGEX = /[.,;!\-:\u2013\u2014/()[\]"'`~]/g;

// Matches a numbered answer start like: 1b, 1-b, 1) b, 1.b, 1:b, Q1 b, 1 - b, 1B.
// Rejects leading dashes/en-dashes/em-dashes before the question number (e.g. "-1b", "1-2 b").
// Uses horizontal whitespace `[ \t]*` so we don't join a number on one line with a letter on the next.
const NUMBERED_ANSWER_REGEX =
  /(?<![a-zA-Z0-9\-\u2013\u2014])(?:[qQ][ \t]*)?(\d+)(?:[ \t]*[).:\-\u2013\u2014][ \t]*|[ \t]*)([a-zA-Z])(?![a-zA-Z0-9])/g;

// Matches negative question-number tokens like "-1b", "-1 b", "-Q1 b" (never treated as positive answers).
const NEGATIVE_NUMBER_LETTER_REGEX =
  /(?<![a-zA-Z0-9\-\u2013\u2014])[\-\u2013\u2014](?:[qQ][ \t]*)?\d+(?:[ \t]*[).:\-\u2013\u2014][ \t]*|[ \t]*)[a-zA-Z](?![a-zA-Z0-9])/g;

// Matches numeric ranges before a single option letter like "1-2 b", "1-2b", "1 - 2 b".
const RANGE_BEFORE_LETTER_REGEX =
  /(?<![a-zA-Z0-9\-\u2013\u2014])(?:[qQ][ \t]*)?\d+[ \t]*[\-\u2013\u2014][ \t]*\d+(?:[ \t]*[).:\-\u2013\u2014][ \t]*|[ \t]*)[a-zA-Z](?![a-zA-Z0-9])/g;

// Matches an extra option letter chained onto the same question: "2 a and b", "2 a/b", "2 a, b".
const CHAINED_CONNECTOR_LETTER_REGEX =
  /^(?:[ \t]*(?:,|\/|&|\+|\band\b|\bor\b)[ \t]*)([a-zA-Z])(?![a-zA-Z0-9])/i;

// Matches a space-separated extra option letter right before punctuation, another question, or end of string: "2 a b".
const CHAINED_SPACE_LETTER_REGEX =
  /^[ \t]+([a-zA-Z])(?![a-zA-Z0-9])(?=[ \t]*(?:$|[.,;!?\r\n]|(?:[qQ][ \t]*)?\d))/;

// Matches explicit numbered markers without a letter, like "Q1", "1)", "1.", "1:", "1-".
const EXPLICIT_BARE_NUMBER_REGEX =
  /(?<![a-zA-Z0-9\-\u2013\u2014])(?:[qQ][ \t]*\d+|\d+[ \t]*[).:\-\u2013\u2014])(?![a-zA-Z0-9])/g;

// Matches any standalone integer token (not part of ranges like "1-2" or decimals/dates like "15/01").
const STANDALONE_NUMBER_REGEX =
  /(?<![a-zA-Z0-9./\-\u2013\u2014])\d+(?![a-zA-Z0-9./\-\u2013\u2014])/g;

function hasAnyHedge(text: string): boolean {
  return hasHedge(text) || EXTRA_REPLY_HEDGES.test(text);
}

function isPronounIBeforeWords(
  reply: string,
  letterIndex: number,
  rawLetter: string,
  question: Question | undefined,
): boolean {
  if (rawLetter.toLowerCase() !== "i") {
    return false;
  }
  const hasOptionI =
    question?.options.some((opt) => opt.letter.toLowerCase() === "i") ?? false;
  if (hasOptionI) {
    return false;
  }
  // e.g. "1 I want 3-5 pages" or "1b and i think" -> "I" is the English pronoun, not option "i".
  return /^[ \t]+[a-zA-Z]{2,}/.test(reply.slice(letterIndex + 1));
}

/**
 * Step 0: Scan for negative question numbers (e.g. "-1b") and ranges before an option letter
 * (e.g. "1-2 b") so they are left unresolved rather than parsed as positive question answers.
 */
function scanInvalidNumberTokens(reply: string): InvalidNumberMatch[] {
  const invalid: InvalidNumberMatch[] = [];
  const patterns: { regex: RegExp; reason: string }[] = [
    { regex: RANGE_BEFORE_LETTER_REGEX, reason: "range before option" },
    { regex: NEGATIVE_NUMBER_LETTER_REGEX, reason: "negative question number" },
  ];

  for (const { regex, reason } of patterns) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(reply)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (!overlapsAny(start, end, invalid)) {
        invalid.push({
          kind: "invalid_number",
          start,
          end,
          token: match[0],
          reason,
        });
      }
    }
  }

  return invalid;
}

/**
 * Step 1: Scan the reply for numbered tokens (like "1b", "Q1 b", "2 a and b").
 * Keeps exact start/end positions so we can inspect surrounding punctuation and hedge words.
 */
function scanNumberedTokens(
  reply: string,
  questions: Question[],
  invalidNumbers: InvalidNumberMatch[],
): NumberedMatch[] {
  const matches: NumberedMatch[] = [];
  NUMBERED_ANSWER_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = NUMBERED_ANSWER_REGEX.exec(reply)) !== null) {
    const start = match.index;
    let end = start + match[0].length;
    if (overlapsAny(start, end, invalidNumbers)) {
      continue;
    }
    const questionNumber = Number.parseInt(match[1], 10);
    const firstRawLetter = match[2];
    const question = questions[questionNumber - 1];

    // Guard against prose like "1 I want..." where "1" has no option letter.
    const firstLetterIndex = end - 1;
    const hadSeparator = match[0].slice(0, -1).match(/[ \t).:\-\u2013\u2014]$/);
    if (
      hadSeparator &&
      isPronounIBeforeWords(reply, firstLetterIndex, firstRawLetter, question)
    ) {
      continue;
    }

    const letters = [firstRawLetter.toLowerCase()];

    // Check if the client listed multiple letters for this same question (e.g. "2 a and b", "2 a/b", "2 a b").
    while (end < reply.length) {
      const rest = reply.slice(end);
      const chained =
        CHAINED_CONNECTOR_LETTER_REGEX.exec(rest) ??
        CHAINED_SPACE_LETTER_REGEX.exec(rest);
      if (!chained) {
        break;
      }
      const extraRawLetter = chained[1];
      const extraLetterIndex = end + chained[0].length - 1;
      if (
        isPronounIBeforeWords(reply, extraLetterIndex, extraRawLetter, question)
      ) {
        break;
      }
      letters.push(extraRawLetter.toLowerCase());
      end += chained[0].length;
    }

    // Advance regex cursor past any chained extra letters we consumed.
    NUMBERED_ANSWER_REGEX.lastIndex = end;

    matches.push({
      kind: "numbered",
      start,
      end,
      token: reply.slice(start, end),
      questionNumber,
      letters,
    });
  }

  return matches;
}

function overlapsAny(
  start: number,
  end: number,
  items: { start: number; end: number }[],
): boolean {
  return items.some((item) => start < item.end && end > item.start);
}

/**
 * Step 2: Find question numbers written without an option letter (e.g. "1 2a 3c", "Q1", "1)").
 * Avoids false positives in free-text prose like "I want 3 pages" when no numbered answers exist.
 */
function scanBareNumbers(
  reply: string,
  numbered: NumberedMatch[],
  invalidNumbers: InvalidNumberMatch[],
): BareNumberMatch[] {
  const bare: BareNumberMatch[] = [];

  // First, explicit markers like "Q1", "1)", "1.", "1:", "1-" always indicate an incomplete question reference.
  EXPLICIT_BARE_NUMBER_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = EXPLICIT_BARE_NUMBER_REGEX.exec(reply)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (
      !overlapsAny(start, end, numbered) &&
      !overlapsAny(start, end, invalidNumbers)
    ) {
      bare.push({ kind: "bare_number", start, end, token: match[0] });
    }
  }

  // Next, standalone integers like "1" in "1 2a 3c" or "1b 2" or "2".
  STANDALONE_NUMBER_REGEX.lastIndex = 0;
  while ((match = STANDALONE_NUMBER_REGEX.exec(reply)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (
      overlapsAny(start, end, numbered) ||
      overlapsAny(start, end, bare) ||
      overlapsAny(start, end, invalidNumbers)
    ) {
      continue;
    }

    const after = reply.slice(end);
    const nextWordMatch = /^[ \t]+([a-zA-Z]{2,})/.exec(after);
    const nextWordIsFiller =
      nextWordMatch !== null &&
      FILLER_WORDS.has(nextWordMatch[1].toLowerCase());

    // Treat as bare question number if there are other numbered answers, or it isn't followed by a prose noun (e.g. "3 pages").
    if (numbered.length > 0 || nextWordMatch === null || nextWordIsFiller) {
      bare.push({ kind: "bare_number", start, end, token: match[0] });
    }
  }

  return bare;
}

function getAdjacentClauseParts(
  reply: string,
  items: ScannedItem[],
  index: number,
): { leftClausePart: string; rightClausePart: string; rightGap: string } {
  const current = items[index];
  const prevEnd = index > 0 ? items[index - 1].end : 0;
  const nextStart =
    index + 1 < items.length ? items[index + 1].start : reply.length;

  const leftGap = reply.slice(prevEnd, current.start);
  const rightGap = reply.slice(current.end, nextStart);

  // Only inspect text inside the same clause (stop at `,`, `.`, `;`, `!`, `?`, or newline).
  const leftClausePart = leftGap.split(/[.,;!?\r\n]/).pop() ?? "";
  const rightClausePart = rightGap.split(/[.,;!?\r\n]/)[0] ?? "";

  return { leftClausePart, rightClausePart, rightGap };
}

/**
 * Checks whether an item has a negation cue (English or Hinglish) in the same clause
 * adjacent to it (e.g. "not 1b", "no 1b", "1b nahi").
 */
function isAdjacentToNegation(
  reply: string,
  items: ScannedItem[],
  index: number,
): boolean {
  const { leftClausePart, rightClausePart } = getAdjacentClauseParts(
    reply,
    items,
    index,
  );

  return (
    hasNegationBefore(leftClausePart, leftClausePart.length) ||
    hasHindiNegation(leftClausePart) ||
    hasNegationBefore(rightClausePart, rightClausePart.length) ||
    hasHindiNegation(rightClausePart)
  );
}

/**
 * Checks whether a numbered item has a hedge cue (like "maybe") immediately adjacent to it
 * without a clause separator (comma, period, semicolon, !, ?, newline) in between.
 */
function isAdjacentToHedge(
  reply: string,
  items: ScannedItem[],
  index: number,
): boolean {
  const { leftClausePart, rightClausePart, rightGap } = getAdjacentClauseParts(
    reply,
    items,
    index,
  );

  if (hasAnyHedge(leftClausePart) || hasAnyHedge(rightClausePart)) {
    return true;
  }

  // A trailing question mark right after an answer (e.g. "1b?") also marks it uncertain.
  return /^[ \t]*\?/.test(rightGap);
}

/**
 * Collects all distinct valid option letters across all questions (e.g. a, b, c, d),
 * used to distinguish compact positional replies like "bac" from English words like "soon".
 */
function collectAllOptionLetters(questions: Question[]): Set<string> {
  const letters = new Set<string>();
  for (const question of questions) {
    for (const option of question.options) {
      letters.add(option.letter.toLowerCase());
    }
  }
  return letters;
}

/**
 * Attempts positional parsing when NO numbered tokens exist in the reply.
 * Only triggers when removing emojis, neutral punctuation, and filler words leaves nothing but single letters
 * (e.g. "b a a", "b, a, a", or a compact valid-option string like "bac").
 */
function tryParsePositional(
  reply: string,
  questions: Question[],
): ParseResult | null {
  if (
    hasAnyHedge(reply) ||
    hasNegationBefore(reply, reply.length) ||
    hasHindiNegation(reply) ||
    reply.includes("?")
  ) {
    return null;
  }

  const cleaned = reply
    .replace(EMOJI_REGEX, " ")
    .replace(NEUTRAL_PUNCTUATION_REGEX, " ");

  const remainingTokens = cleaned
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0 && !FILLER_WORDS.has(word.toLowerCase()));

  if (remainingTokens.length === 0) {
    return null;
  }

  let rawLetters: string[] | null = null;

  if (remainingTokens.every((t) => /^[a-zA-Z]$/.test(t))) {
    rawLetters = remainingTokens;
  } else if (
    remainingTokens.length === 1 &&
    /^[a-zA-Z]{2,}$/.test(remainingTokens[0])
  ) {
    const chars = remainingTokens[0].split("");
    const knownOptionLetters = collectAllOptionLetters(questions);
    if (chars.every((ch) => knownOptionLetters.has(ch.toLowerCase()))) {
      rawLetters = chars;
    }
  }

  if (!rawLetters) {
    return null;
  }

  // Never guess if the number of letters doesn't match the number of questions.
  if (rawLetters.length !== questions.length) {
    return {
      answers: [],
      unresolved: [
        { token: reply.trim(), reason: "letter count does not match" },
      ],
    };
  }

  const answers: ParsedAnswer[] = [];
  const unresolved: { token: string; reason: string }[] = [];

  for (let i = 0; i < questions.length; i += 1) {
    const question = questions[i];
    const rawLetter = rawLetters[i];
    const letter = rawLetter.toLowerCase();
    const option = question.options.find(
      (opt) => opt.letter.toLowerCase() === letter,
    );

    if (!option) {
      unresolved.push({ token: rawLetter, reason: "no such option" });
      continue;
    }

    answers.push({
      questionNumber: i + 1,
      letter,
      token: rawLetter,
      optionLabel: option.label,
      decision: question.decision,
    });
  }

  return { answers, unresolved };
}

/**
 * Parses a client's reply to numbered multiple-choice questions (`Question[]`).
 * Follows a strict "never guess" rule: ambiguous, hedged, out-of-range, or conflicting
 * tokens are left open in `unresolved` with a clear reason.
 */
export function parseReply(reply: string, questions: Question[]): ParseResult {
  const trimmed = reply.trim();
  if (!trimmed) {
    return {
      answers: [],
      unresolved: [{ token: "", reason: "no answer found" }],
    };
  }

  const invalidNumbers = scanInvalidNumberTokens(reply);
  const numbered = scanNumberedTokens(reply, questions, invalidNumbers);
  const bareNumbers = scanBareNumbers(reply, numbered, invalidNumbers);
  const items: ScannedItem[] = [
    ...invalidNumbers,
    ...numbered,
    ...bareNumbers,
  ].sort((a, b) => a.start - b.start);

  // If no numbered or bare-number tokens were found, try positional or fall back to free text.
  if (items.length === 0) {
    const positional = tryParsePositional(reply, questions);
    if (positional) {
      return positional;
    }
    return {
      answers: [],
      unresolved: [{ token: trimmed, reason: "no answer found" }],
    };
  }

  const unresolved: { token: string; reason: string }[] = [];

  // Track all tokens targeting each valid question number so we can resolve duplicates/conflicts.
  type Candidate =
    | { ok: true; answer: ParsedAnswer }
    | { ok: false; token: string; reason: string };

  const candidatesByQuestion = new Map<number, Candidate[]>();
  const questionOrder: number[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];

    if (item.kind === "invalid_number") {
      unresolved.push({ token: item.token, reason: item.reason });
      continue;
    }

    if (item.kind === "bare_number") {
      unresolved.push({ token: item.token, reason: "number with no letter" });
      continue;
    }

    // 1. Question number must be within 1..questions.length.
    if (item.questionNumber < 1 || item.questionNumber > questions.length) {
      unresolved.push({
        token: item.token,
        reason: "question number out of range",
      });
      continue;
    }

    const list = candidatesByQuestion.get(item.questionNumber) ?? [];
    if (!candidatesByQuestion.has(item.questionNumber)) {
      questionOrder.push(item.questionNumber);
    }

    // 2. Two or more letters for one question (e.g. "2 a and b") is ambiguous.
    if (item.letters.length > 1) {
      list.push({
        ok: false,
        token: item.token,
        reason: "multiple options selected",
      });
      candidatesByQuestion.set(item.questionNumber, list);
      continue;
    }

    // 3. A negation or hedge cue next to an answer leaves it unresolved.
    if (isAdjacentToNegation(reply, items, i)) {
      list.push({ ok: false, token: item.token, reason: "negated answer" });
      candidatesByQuestion.set(item.questionNumber, list);
      continue;
    }

    if (isAdjacentToHedge(reply, items, i)) {
      list.push({ ok: false, token: item.token, reason: "hedged answer" });
      candidatesByQuestion.set(item.questionNumber, list);
      continue;
    }

    // 4. The letter must match one of the options defined on that question.
    const letter = item.letters[0];
    const question = questions[item.questionNumber - 1];
    const option = question.options.find(
      (opt) => opt.letter.toLowerCase() === letter,
    );

    if (!option) {
      list.push({ ok: false, token: item.token, reason: "no such option" });
      candidatesByQuestion.set(item.questionNumber, list);
      continue;
    }

    list.push({
      ok: true,
      answer: {
        questionNumber: item.questionNumber,
        letter,
        token: item.token,
        optionLabel: option.label,
        decision: question.decision,
      },
    });
    candidatesByQuestion.set(item.questionNumber, list);
  }

  // Resolve duplicates per question:
  // - Same letter repeated cleanly -> accept once.
  // - Different letters or any ambiguous/hedged occurrence -> leave open and list all as unresolved.
  const answers: ParsedAnswer[] = [];

  for (const questionNumber of questionOrder) {
    const candidates = candidatesByQuestion.get(questionNumber) ?? [];
    const invalid = candidates.filter(
      (c): c is Extract<Candidate, { ok: false }> => !c.ok,
    );
    const valid = candidates.filter(
      (c): c is Extract<Candidate, { ok: true }> => c.ok,
    );

    const distinctLetters = new Set(valid.map((v) => v.answer.letter));

    if (invalid.length === 0 && distinctLetters.size === 1) {
      answers.push(valid[0].answer);
      continue;
    }

    if (distinctLetters.size > 1) {
      for (const candidate of candidates) {
        unresolved.push({
          token: candidate.ok ? candidate.answer.token : candidate.token,
          reason: candidate.ok
            ? "conflicting answers for same question"
            : candidate.reason,
        });
      }
      continue;
    }

    // Question had at least one invalid/hedged entry alongside a clean one (or only invalid entries).
    for (const candidate of candidates) {
      unresolved.push({
        token: candidate.ok ? candidate.answer.token : candidate.token,
        reason: candidate.ok
          ? "conflicting or ambiguous answer for same question"
          : candidate.reason,
      });
    }
  }

  return { answers, unresolved };
}

/**
 * Converts a confirmed `ParsedAnswer` into a `VerifiedPoint` for the brief checklist.
 *
 * `spans` is `[]` because the client's reply is a separate follow-up message and is NOT
 * part of the original client request string; the `reason` field records the exact reply evidence.
 */
export function answerToPoint(
  a: ParsedAnswer,
  replyText: string,
): VerifiedPoint {
  // `replyText` is kept in the signature for caller context; `spans` stays empty because
  // `VerifiedPoint.spans` indexes into the original request, not the follow-up reply.
  void replyText;

  return {
    id: `reply-q${a.questionNumber}`,
    decision: a.decision,
    value: a.optionLabel,
    label: "confirmed",
    reason: `Client reply "${a.token}" = ${a.optionLabel}`,
    quotes: [a.token],
    spans: [],
    snapped: false,
  };
}
