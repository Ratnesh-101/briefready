import * as chrono from "chrono-node";
import { isGreetingOrFillerText } from "./brief";
import { normalise } from "./normalise";
import { CORE_QUESTION_COUNT, type Question } from "./questions";
import {
  findDates,
  findHedgeMatch,
  hasHedge,
  hasHindiNegation,
  hasNegationBefore,
} from "./rules";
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
  quote?: string;
};

export type ReplyCoveredSpan = {
  start: number;
  end: number;
};

/**
 * A part of the reply that was not left open as a question answer: ambiguous,
 * out of range, or invalid. `hedge` is set when the answer was understood but
 * hedged (reason "hedged answer"), e.g. "maybe".
 */
export type UnresolvedItem = {
  token: string;
  reason: string;
  hedge?: string;
  /**
   * For a bare number that also covers the prose word after it ("2 branches"), that whole
   * phrase, so the word is shown with the number instead of vanishing.
   */
  phrase?: string;
};

/**
 * Result of parsing a client's reply:
 * - `answers`: clear, unambiguous answers mapped to questions
 * - `unresolved`: anything ambiguous, out of range, or invalid (never guessed)
 * - `unused`: every part of the reply that no question code accounts for,
 *   so the caller can show it instead of dropping it
 */
export type ParseResult = {
  answers: ParsedAnswer[];
  unresolved: UnresolvedItem[];
  unused: string[];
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

type FreeTextMatch = {
  kind: "free_text";
  start: number;
  end: number;
  token: string;
  questionNumber: number;
  value: string;
  isHedged: boolean;
  isNegated: boolean;
  hasConcreteValue: boolean;
};

type ScannedItem =
  | NumberedMatch
  | BareNumberMatch
  | InvalidNumberMatch
  | FreeTextMatch;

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

// Common English dictionary words composed solely of early option letters (a-g) that must not
// be misread as compact positional replies (e.g. "bad" or "cab" for 3 questions).
const POSITIONAL_WORD_BLOCKLIST = new Set([
  "ace",
  "act",
  "add",
  "age",
  "bad",
  "bag",
  "bed",
  "bee",
  "cab",
  "cad",
  "cafe",
  "dab",
  "dad",
  "dead",
  "deaf",
  "deed",
  "ebb",
  "edge",
  "face",
  "fad",
  "fade",
  "fed",
  "fee",
  "feed",
  "gab",
  "gad",
]);

// Prose words following indefinite article "a" (e.g. "1 a week", "1 a page") so they are not read as option "a".
const ARTICLE_A_FOLLOWERS = new Set([
  "day",
  "days",
  "week",
  "weeks",
  "month",
  "months",
  "year",
  "years",
  "hour",
  "hours",
  "minute",
  "minutes",
  "second",
  "seconds",
  "page",
  "pages",
  "round",
  "rounds",
  "time",
  "times",
  "lot",
  "bit",
  "few",
  "couple",
  "little",
  "call",
  "meeting",
  "website",
  "site",
  "menu",
  "blog",
  "form",
  "store",
  "shop",
  "quote",
  "estimate",
  "range",
  "budget",
  "per",
]);

const CHRONO_REF_DATE = new Date(2024, 0, 1);

const FREE_TEXT_DURATION_REGEX =
  /\b\d+(?:\.\d+)?(?:\s*[-\u2013\u2014]\s*\d+(?:\.\d+)?)?\s*(?:day|days|week|weeks|month|months|year|years|din|hafta|hafte|mahina|mahine)\b/i;

const FREE_TEXT_RELATIVE_PERIOD_REGEX =
  /\b(?:end\s+of\s+(?:the\s+)?(?:week|month|year)|(?:week|month|year)[- ]end)\b/i;

// Matches a numbered answer start like: 1b, 1-b, 1) b, 1.b, 1:b, Q1 b, 1 - b, 1B.
// Rejects leading dashes, slashes, and decimals before the question number (e.g. "-1b", "1-2 b", "1/2 b", "1.2 b").
// Uses horizontal whitespace `[ \t]*` so we don't join a number on one line with a letter on the next.
const NUMBERED_ANSWER_REGEX =
  /(?<![a-zA-Z0-9./\-\u2013\u2014])(?<!\d,)(?:[qQ][ \t]*)?(\d+)(?:[ \t]*[).:\-\u2013\u2014][ \t]*|[ \t]*)([a-zA-Z])(?![a-zA-Z0-9])/g;

// Matches negative question-number tokens like "-1b", "-1 b", "-Q1 b" (never treated as positive answers).
const NEGATIVE_NUMBER_LETTER_REGEX =
  /(?<![a-zA-Z0-9./\-\u2013\u2014])(?<!\d,)[\-\u2013\u2014](?:[qQ][ \t]*)?\d+(?:[ \t]*[).:\-\u2013\u2014][ \t]*|[ \t]*)[a-zA-Z](?![a-zA-Z0-9])/g;

// Matches numeric ranges/fractions before a single option letter like "1-2 b", "1/2 b", "1.2 b".
const RANGE_BEFORE_LETTER_REGEX =
  /(?<![a-zA-Z0-9./\-\u2013\u2014])(?<!\d,)(?:[qQ][ \t]*)?\d+[ \t]*(?:[\-\u2013\u2014/]|(?<=\d)\.(?=\d))[ \t]*\d+(?:[ \t]*[).:\-\u2013\u2014][ \t]*|[ \t]*)[a-zA-Z](?![a-zA-Z0-9])(?<!\d[kKlL])/g;

// Matches an extra option letter chained onto the same question: "2 a and b", "2 a/b", "2 a, b".
const CHAINED_CONNECTOR_LETTER_REGEX =
  /^(?:[ \t]*(?:,|\/|&|\+|\band\b|\bor\b)[ \t]*)([a-zA-Z])(?![a-zA-Z0-9])/i;

// Matches a space-separated extra option letter right before punctuation, another question, or end of string: "2 a b".
const CHAINED_SPACE_LETTER_REGEX =
  /^[ \t]+([a-zA-Z])(?![a-zA-Z0-9])(?=[ \t]*(?:$|[.,;!?\r\n]|(?:[qQ][ \t]*)?\d))/;

// Matches explicit numbered markers without a letter, like "Q1", "1)", "1.", "1:", "1-".
const EXPLICIT_BARE_NUMBER_REGEX =
  /(?<![a-zA-Z0-9./\-\u2013\u2014])(?<!\d,)(?:[qQ][ \t]*\d+|\d+[ \t]*[).:\-\u2013\u2014])(?![a-zA-Z0-9])/g;

// Matches explicit question markers introducing an open-ended answer like "6) 15 Jan" or "Q6 20 March".
const OPEN_ENDED_MARKER_REGEX =
  /(?<![a-zA-Z0-9./\-\u2013\u2014])(?<!\d,)(?:[qQ][ \t]*(\d+)(?:[ \t]*[).:\-\u2013\u2014])?|(\d+)[ \t]*[).:\-\u2013\u2014])[ \t]+/g;

// Matches any standalone integer token (not part of ranges like "1-2", thousand-separated numbers like "15,000", or decimals/dates like "15/01").
const STANDALONE_NUMBER_REGEX =
  /(?<![a-zA-Z0-9./\-\u2013\u2014])(?<!\d,)\d+(?!,\d)(?![a-zA-Z0-9./\-\u2013\u2014])/g;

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

function isArticleABeforeProse(
  reply: string,
  letterIndex: number,
  rawLetter: string,
): boolean {
  if (rawLetter.toLowerCase() !== "a") {
    return false;
  }
  const nextWord = /^[ \t]+([a-zA-Z]{2,})/.exec(reply.slice(letterIndex + 1));
  return nextWord !== null && ARTICLE_A_FOLLOWERS.has(nextWord[1].toLowerCase());
}

export function isConcreteFreeTextAnswer(
  decision: Decision,
  answerText: string,
): boolean {
  if (decision === "deadline") {
    if (chrono.parse(answerText, CHRONO_REF_DATE).length > 0) {
      return true;
    }
    if (findDates(answerText).length > 0) {
      return true;
    }
    const norm = normalise(answerText).text;
    return (
      FREE_TEXT_DURATION_REGEX.test(norm) ||
      FREE_TEXT_RELATIVE_PERIOD_REGEX.test(norm)
    );
  }
  return answerText.trim().length > 0;
}

function startsNextQuestionMarker(
  afterSeparator: string,
  questionsCount: number,
): boolean {
  if (
    /^[ \t]*[qQ][ \t]*\d+(?:[ \t]*[).:\-\u2013\u2014]|[ \t]*[a-zA-Z](?![a-zA-Z0-9]))/.test(
      afterSeparator,
    )
  ) {
    return true;
  }

  const numLetter = /^[ \t]*(\d+)[ \t]*([a-zA-Z])(?![a-zA-Z0-9])/.exec(
    afterSeparator,
  );
  if (numLetter) {
    const afterLetter = afterSeparator.slice(numLetter[0].length);
    if (numLetter[2].toLowerCase() === "a") {
      const nextWord = /^[ \t]+([a-zA-Z]{2,})/.exec(afterLetter);
      if (nextWord && ARTICLE_A_FOLLOWERS.has(nextWord[1].toLowerCase())) {
        return false;
      }
    }
    return true;
  }

  const numPunct = /^[ \t]*(\d+)[ \t]*([).:\-\u2013\u2014])([\s\S]*)/.exec(
    afterSeparator,
  );
  if (!numPunct) {
    return false;
  }
  const num = Number.parseInt(numPunct[1], 10);
  const sep = numPunct[2];
  const rest = numPunct[3];

  // Never split inside ISO dates ("2025-01-15"), ranges ("2-3"), decimals ("1.5"),
  // times ("10:30"), or trailing sentence punctuation ("2025.").
  if (/^\d/.test(rest) || !/^[ \t]*\S/.test(rest)) {
    return false;
  }

  if (/^[ \t]*[a-zA-Z](?![a-zA-Z0-9])/.test(rest)) {
    return true;
  }

  if (num >= 1 && num <= questionsCount && /^[ \t]+/.test(rest)) {
    if (
      (sep === "-" || sep === "\u2013" || sep === "\u2014" || sep === ":") &&
      /^[ \t]*\d/.test(rest)
    ) {
      return false;
    }
    return true;
  }

  return false;
}

function findFreeTextSegmentEnd(
  reply: string,
  start: number,
  questionsCount: number,
): number {
  let cursor = start;
  while (cursor < reply.length) {
    const ch = reply[cursor];
    if (ch === ";" || ch === "\r" || ch === "\n") {
      break;
    }
    if (
      ch === "," &&
      startsNextQuestionMarker(reply.slice(cursor + 1), questionsCount)
    ) {
      break;
    }
    if (
      (ch === " " || ch === "\t") &&
      startsNextQuestionMarker(reply.slice(cursor), questionsCount)
    ) {
      break;
    }
    cursor += 1;
  }
  return cursor;
}

function scanFreeTextAnswers(
  reply: string,
  questions: Question[],
  invalidNumbers: InvalidNumberMatch[],
): FreeTextMatch[] {
  const openEndedQuestions = new Map<number, Question>();
  questions.forEach((q, idx) => {
    if (q.options.length === 0) {
      openEndedQuestions.set(idx + 1, q);
    }
  });
  if (openEndedQuestions.size === 0) {
    return [];
  }

  const results: FreeTextMatch[] = [];
  OPEN_ENDED_MARKER_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = OPEN_ENDED_MARKER_REGEX.exec(reply)) !== null) {
    const start = match.index;
    const markerEnd = start + match[0].length;
    if (overlapsAny(start, markerEnd, invalidNumbers) || overlapsAny(start, markerEnd, results)) {
      continue;
    }
    const qNum = Number.parseInt(match[1] ?? match[2], 10);
    const question = openEndedQuestions.get(qNum);
    if (!question) {
      continue;
    }

    const segmentEnd = findFreeTextSegmentEnd(reply, markerEnd, questions.length);
    const rawSegment = reply.slice(markerEnd, segmentEnd);
    const trimmedRaw = rawSegment.trimEnd();
    const cleanEnd = markerEnd + trimmedRaw.length;
    const value = trimmedRaw.replace(/[.,!]+$/, "").trim();

    if (!value || /^[a-zA-Z]$/.test(value)) {
      continue;
    }

    results.push({
      kind: "free_text",
      start,
      end: cleanEnd,
      token: reply.slice(start, cleanEnd),
      questionNumber: qNum,
      value: value.replace(/\?+$/, "").trim(),
      isHedged: trimmedRaw.includes("?") || hasAnyHedge(value),
      isNegated:
        hasNegationBefore(value, value.length) || hasHindiNegation(value),
      hasConcreteValue: isConcreteFreeTextAnswer(question.decision, value),
    });
  }

  return results;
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
  freeTextMatches: FreeTextMatch[],
): NumberedMatch[] {
  const matches: NumberedMatch[] = [];
  NUMBERED_ANSWER_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = NUMBERED_ANSWER_REGEX.exec(reply)) !== null) {
    const start = match.index;
    let end = start + match[0].length;
    if (
      overlapsAny(start, end, invalidNumbers) ||
      overlapsAny(start, end, freeTextMatches)
    ) {
      continue;
    }
    const questionNumber = Number.parseInt(match[1], 10);
    const firstRawLetter = match[2];
    const question = questions[questionNumber - 1];

    // Guard against prose like "1 I want..." or "1 a week" where "1" has no option letter.
    const firstLetterIndex = end - 1;
    const hadSeparator = match[0].slice(0, -1).match(/[ \t).:\-\u2013\u2014]$/);
    if (
      hadSeparator &&
      (isPronounIBeforeWords(reply, firstLetterIndex, firstRawLetter, question) ||
        isArticleABeforeProse(reply, firstLetterIndex, firstRawLetter))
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
        isPronounIBeforeWords(reply, extraLetterIndex, extraRawLetter, question) ||
        isArticleABeforeProse(reply, extraLetterIndex, extraRawLetter)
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
  questions: Question[],
  numbered: NumberedMatch[],
  invalidNumbers: InvalidNumberMatch[],
  freeTextMatches: FreeTextMatch[],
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
      !overlapsAny(start, end, invalidNumbers) &&
      !overlapsAny(start, end, freeTextMatches)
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
      overlapsAny(start, end, invalidNumbers) ||
      overlapsAny(start, end, freeTextMatches)
    ) {
      continue;
    }

    const before = reply.slice(0, start);
    if (/[₹$€£][ \t]*$/.test(before)) {
      continue;
    }

    const after = reply.slice(end);
    const articleAMatch = /^[ \t]+a[ \t]+([a-zA-Z]{2,})/i.exec(after);
    if (
      articleAMatch !== null &&
      ARTICLE_A_FOLLOWERS.has(articleAMatch[1].toLowerCase())
    ) {
      continue;
    }

    const num = Number.parseInt(match[0], 10);
    const prevWordMatch = /([a-zA-Z]{2,})[ \t]+$/.exec(before);
    const prevWordLower = prevWordMatch?.[1].toLowerCase() ?? "";
    const precededByProse =
      prevWordMatch !== null &&
      !FILLER_WORDS.has(prevWordLower) &&
      prevWordLower !== "question" &&
      prevWordLower !== "number";
    if (num > questions.length && (num >= 100 || precededByProse)) {
      continue;
    }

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

const REPLY_CLAUSE_BOUNDARY_REGEX =
  /(?:(?<!\d)[.,]|[.,](?!\d)|[;!?\r\n])|(?<!anything\s)\b(?:but|lekin|magar|par)\b/gi;

function getEnclosingClause(
  reply: string,
  item: ScannedItem,
): {
  clauseStart: number;
  clauseText: string;
  endsWithQuestion: boolean;
} {
  let clauseStart = 0;
  const before = reply.slice(0, item.start);
  REPLY_CLAUSE_BOUNDARY_REGEX.lastIndex = 0;
  let beforeMatch: RegExpExecArray | null;
  while ((beforeMatch = REPLY_CLAUSE_BOUNDARY_REGEX.exec(before)) !== null) {
    clauseStart = beforeMatch.index + beforeMatch[0].length;
  }

  REPLY_CLAUSE_BOUNDARY_REGEX.lastIndex = 0;
  const afterMatch = REPLY_CLAUSE_BOUNDARY_REGEX.exec(reply.slice(item.end));
  const clauseEnd = afterMatch ? item.end + afterMatch.index : reply.length;
  const endsWithQuestion = afterMatch ? afterMatch[0] === "?" : false;

  return {
    clauseStart,
    clauseText: reply.slice(clauseStart, clauseEnd),
    endsWithQuestion,
  };
}

/**
 * Checks whether an item has a negation cue (English or Hinglish) in the same clause
 * (e.g. "not 1b", "no 1b", "1b nahi").
 */
function isAdjacentToNegation(
  reply: string,
  items: ScannedItem[],
  index: number,
): boolean {
  const item = items[index];
  const { clauseStart, clauseText } = getEnclosingClause(reply, item);
  const offset = Math.max(0, item.start - clauseStart);

  return (
    hasNegationBefore(clauseText, offset) || hasHindiNegation(clauseText)
  );
}

const HEDGE_WORD_REGEX =
  /\b(maybe|probably|perhaps|possibly|might|unsure|not\s+sure|i\s+think|guess)\b/i;

function hedgeWordIn(text: string): string | null {
  const match = HEDGE_WORD_REGEX.exec(text);
  return match ? match[1].toLowerCase().replace(/\s+/g, " ") : null;
}

function isAgarTohContinuation(
  reply: string,
  clauseStart: number,
  clauseText: string,
): boolean {
  if (!/^\s*toh\b/i.test(clauseText) || clauseStart <= 0) {
    return false;
  }
  const before = reply.slice(0, clauseStart);
  const lastComma = before.lastIndexOf(",");
  if (lastComma === -1 || /[^\s,]/.test(before.slice(lastComma))) {
    return false;
  }
  let sentenceStart = 0;
  const sentenceBreakRegex = /(?:(?<!\d)\.(?!\d)|[;!?\r\n])+/g;
  let match: RegExpExecArray | null;
  while ((match = sentenceBreakRegex.exec(before.slice(0, lastComma))) !== null) {
    sentenceStart = match.index + match[0].length;
  }
  const prevSegment = before.slice(sentenceStart, lastComma);
  return /\bagar\b/i.test(prevSegment);
}

/**
 * Checks whether a numbered item sits in a clause with a hedge cue (like "maybe")
 * or is immediately followed by a question mark (e.g. "1b?").
 * Returns the hedge word shown to the client ("maybe", or "?"), or `null`.
 */
function findHedgeCue(
  reply: string,
  items: ScannedItem[],
  index: number,
): string | null {
  const current = items[index];
  const previousEnd = index > 0 ? items[index - 1].end : 0;
  const nextStart = index + 1 < items.length ? items[index + 1].start : reply.length;
  const leftGap = reply.slice(previousEnd, current.start);
  const rightGap = reply.slice(current.end, nextStart);
  const leftHedge = hedgeWordIn(leftGap);
  const rightHedge = hedgeWordIn(rightGap);
  // In an unpunctuated "1b maybe 2c", attach the hedge to the nearest
  // following answer. Punctuation or contrastive conjunctions keep clause-level behavior.
  const leftHedgeOffset = leftGap.search(HEDGE_WORD_REGEX);
  if (
    leftHedge === "maybe" &&
    leftHedgeOffset >= 0 &&
    !/[,;.!?]|(?<!anything\s)\b(?:but|lekin|magar|par)\b/i.test(
      leftGap.slice(leftHedgeOffset + leftHedge.length),
    )
  ) {
    return leftHedge;
  }
  if (/^[ \t]*\?/.test(rightGap)) return "?";
  const rightHedgeOffset = rightGap.search(HEDGE_WORD_REGEX);
  if (
    rightHedge === "maybe" &&
    index + 1 < items.length &&
    rightHedgeOffset >= 0 &&
    !/[,;.!?]|(?<!anything\s)\b(?:but|lekin|magar|par)\b/i.test(
      rightGap.slice(rightHedgeOffset + rightHedge.length),
    )
  ) {
    return null;
  }

  const { clauseStart, clauseText } = getEnclosingClause(reply, current);
  if (hasAnyHedge(clauseText)) {
    return hedgeWordIn(clauseText) ?? findHedgeMatch(clauseText) ?? "hedged";
  }
  if (isAgarTohContinuation(reply, clauseStart, clauseText)) {
    return "agar";
  }
  return null;
}

function isBareNumberItem(
  item: ScannedItem | ReplyCoveredSpan,
): item is BareNumberMatch {
  return "kind" in item && item.kind === "bare_number";
}

// Connectors are not the thing a number counts ("2 or 3"), so a bare number never covers them.
const BARE_NUMBER_CONNECTOR_WORDS = new Set([
  "or",
  "and",
  "to",
  "of",
  "in",
  "on",
  "at",
  "by",
  "ya",
  "aur",
  "se",
  "ke",
  "ki",
  "ka",
  "ko",
]);

/**
 * Where a bare number's coverage ends. A plain number ("2", not "2." or "Q2") also covers the
 * prose word right after it ("2 rounds"); that word is then reported with the number as its
 * `phrase`. Explicit markers never reach past their punctuation into the next sentence.
 */
function bareNumberCoverEnd(reply: string, item: BareNumberMatch): number {
  if (!/^\d+$/.test(item.token)) {
    return item.end;
  }
  const word = /^[ \t]+([a-zA-Z]{2,})/.exec(reply.slice(item.end));
  if (!word || BARE_NUMBER_CONNECTOR_WORDS.has(word[1].toLowerCase())) {
    return item.end;
  }
  return item.end + word[0].length;
}

function bareNumberPhrase(
  reply: string,
  item: BareNumberMatch,
): string | undefined {
  const end = bareNumberCoverEnd(reply, item);
  return end > item.end ? reply.slice(item.start, end).trim() : undefined;
}

const QUESTION_REFERENCE_WORD_BEFORE_REGEX =
  /\b(?:for|number|question|regarding|about|re)[ \t]*$/i;
const CLAUSE_OR_CODE_BEFORE_REGEX =
  /(?:^|[.,;:!?\r\n(–—]|\b\d+[ \t]*\)?[ \t]*[a-zA-Z])[ \t]*$/;
const REFERENCE_FOLLOWER_REGEX =
  /^[ \t]*(?:[,:)\-–—]|$|\d+[ \t]*\)?[ \t]*[a-zA-Z](?![a-zA-Z]))/;

/**
 * Whether a bare number names a question ("For 4, ...", "Q2", "1b 2 3c") rather than counting
 * something ("2 branches", "maybe 2 or 3").
 */
function isBareNumberQuestionReference(
  reply: string,
  item: BareNumberMatch,
): boolean {
  if (bareNumberPhrase(reply, item) !== undefined) {
    return false;
  }
  if (/^[qQ]/.test(item.token)) {
    return true;
  }
  const before = reply.slice(0, item.start);
  if (QUESTION_REFERENCE_WORD_BEFORE_REGEX.test(before)) {
    return true;
  }
  if (!CLAUSE_OR_CODE_BEFORE_REGEX.test(before)) {
    return false;
  }
  return (
    /[).:\-–—]$/.test(item.token) ||
    REFERENCE_FOLLOWER_REGEX.test(reply.slice(item.end))
  );
}

/** A bare number reported as "number with no letter", in the order `parseReply` reports them. */
export type BareNumberInfo = {
  token: string;
  /** True when the number names a question rather than counting something. */
  isQuestionReference: boolean;
};

/** Describes each bare number `parseReply` reports as "number with no letter", in order. */
export function describeBareNumbers(
  reply: string,
  questions: Question[],
): BareNumberInfo[] {
  if (!reply.trim()) {
    return [];
  }
  return collectScannedItems(reply, questions)
    .filter(isBareNumberItem)
    .map((item) => ({
      token: item.token,
      isQuestionReference: isBareNumberQuestionReference(reply, item),
    }));
}

/**
 * Parts of the reply that no question code or verified span accounts for. A plain bare number
 * also covers the prose word right after it ("2 rounds"), which is reported with the number.
 * The rest is split at sentence breaks, with filler-only pieces dropped.
 */
export function findUnusedParts(
  reply: string,
  items: readonly (ScannedItem | ReplyCoveredSpan)[],
): string[] {
  const covered = new Array<boolean>(reply.length).fill(false);
  for (const item of items) {
    const end = isBareNumberItem(item)
      ? bareNumberCoverEnd(reply, item)
      : item.end;
    const clampedStart = Math.max(0, item.start);
    const clampedEnd = Math.min(reply.length, end);
    for (let k = clampedStart; k < clampedEnd; k += 1) {
      covered[k] = true;
    }
  }

  const parts: string[] = [];
  const pushRun = (run: string) => {
    const text = run.replace(/^[\s.,;:!?'"()\-–—]+|[\s.,;:!?'"()\-–—]+$/g, "");
    if (!/[\p{L}\p{N}]/u.test(text)) {
      return;
    }
    // Filler and bare hedge words ("maybe" in "1b maybe 2c", "Hi bhai, thanks") are not requests of their own.
    if (isGreetingOrFillerText(text)) {
      return;
    }
    const words = text.split(/\s+/);
    if (
      words.every(
        (word) =>
          FILLER_WORDS.has(word.toLowerCase()) ||
          /^(?:maybe|probably|perhaps|possibly|might|unsure|not|sure|i|think|guess)$/i.test(word),
      )
    ) {
      return;
    }
    parts.push(text);
  };

  let run = "";
  for (let k = 0; k < reply.length; k += 1) {
    const ch = reply[k];
    const isBetweenDigits =
      (ch === "." || ch === ",") &&
      k > 0 &&
      k + 1 < reply.length &&
      /\d/.test(reply[k - 1]) &&
      /\d/.test(reply[k + 1]);
    if (covered[k] || (!isBetweenDigits && /[.;!?\r\n]/.test(ch))) {
      pushRun(run);
      run = "";
    } else {
      run += ch;
    }
  }
  pushRun(run);
  return parts;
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

/** Number of single letters accepted by the positional parser for this list. */
export function positionalReplyExpectedCount(questions: Question[]): number {
  return questions
    .slice(0, CORE_QUESTION_COUNT)
    .filter((question) => question.options.length > 0).length;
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
    const compactLower = remainingTokens[0].toLowerCase();
    if (!POSITIONAL_WORD_BLOCKLIST.has(compactLower)) {
      const chars = remainingTokens[0].split("");
      const knownOptionLetters = collectAllOptionLetters(questions);
      if (chars.every((ch) => knownOptionLetters.has(ch.toLowerCase()))) {
        rawLetters = chars;
      }
    }
  }

  if (!rawLetters) {
    return null;
  }

  // Letters map, in order, to the main-list questions that have options.
  // The free-text deadline (no options) and optional questions past the main list get no letter.
  const positionalTargets = questions
    .map((question, index) => ({ question, questionNumber: index + 1 }))
    .slice(0, CORE_QUESTION_COUNT)
    .filter(({ question }) => question.options.length > 0);

  // Never guess if the number of letters doesn't match the number of those questions.
  if (rawLetters.length !== positionalReplyExpectedCount(questions)) {
    return {
      answers: [],
      unresolved: [
        {
          token: reply.trim(),
          reason: `letter count does not match (expected ${positionalTargets.length})`,
        },
      ],
      unused: [],
    };
  }

  const answers: ParsedAnswer[] = [];
  const unresolved: { token: string; reason: string }[] = [];

  for (let i = 0; i < positionalTargets.length; i += 1) {
    const { question, questionNumber } = positionalTargets[i];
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
      questionNumber,
      letter,
      token: rawLetter,
      optionLabel: option.label,
      decision: question.decision,
    });
  }

  return { answers, unresolved, unused: [] };
}

function collectScannedItems(
  reply: string,
  questions: Question[],
): ScannedItem[] {
  const invalidNumbers = scanInvalidNumberTokens(reply);
  const freeTextMatches = scanFreeTextAnswers(reply, questions, invalidNumbers);
  const numbered = scanNumberedTokens(
    reply,
    questions,
    invalidNumbers,
    freeTextMatches,
  );
  const bareNumbers = scanBareNumbers(
    reply,
    questions,
    numbered,
    invalidNumbers,
    freeTextMatches,
  );
  return [
    ...invalidNumbers,
    ...freeTextMatches,
    ...numbered,
    ...bareNumbers,
  ].sort((a, b) => a.start - b.start);
}

/**
 * Returns the character spans in `reply` already covered by deterministic parsing
 * (`parseReply` tokens, including whole-reply coverage for positional replies).
 */
export function findDeterministicCoveredSpans(
  reply: string,
  questions: Question[],
): ReplyCoveredSpan[] {
  if (!reply.trim()) {
    return [];
  }
  const items = collectScannedItems(reply, questions);
  if (items.length === 0) {
    if (tryParsePositional(reply, questions) !== null) {
      return [{ start: 0, end: reply.length }];
    }
    return [];
  }
  return items.map((item) => ({
    start: item.start,
    end: isBareNumberItem(item) ? bareNumberCoverEnd(reply, item) : item.end,
  }));
}

/**
 * Parses a client's reply to numbered multiple-choice questions (`Question[]`).
 * Follows a strict "never guess" rule: ambiguous, hedged, out-of-range, or conflicting
 * tokens are left open in `unresolved` with a clear reason.
 */
const HINGLISH_ORDINALS: [RegExp, string][] = [
  [/\b(?:pehla|pehle|pahla|pahle)\s+([a-e])\b/gi, "1 $1"],
  [/\b(?:dusra|doosra|dusre|doosre)\s+([a-e])\b/gi, "2 $1"],
  [/\b(?:teesra|tisra|teesre|tisre)\s+([a-e])\b/gi, "3 $1"],
  [/\b(?:chautha|chauthe|chotha)\s+([a-e])\b/gi, "4 $1"],
  [/\b(?:paanchva|panchva|paanchvan|panchvan)\s+([a-e])\b/gi, "5 $1"],
];

/** "pehla b, dusra a" means question 1 option b, question 2 option a. Only an ordinal directly followed by a letter is rewritten. */
function normaliseHinglishOrdinals(reply: string): string {
  return HINGLISH_ORDINALS.reduce((text, [regex, replacement]) => text.replace(regex, replacement), reply);
}

export function parseReply(rawReply: string, questions: Question[]): ParseResult {
  const reply = normaliseHinglishOrdinals(rawReply);
  const trimmed = reply.trim();
  if (!trimmed) {
    return {
      answers: [],
      unresolved: [{ token: "", reason: "no answer found" }],
      unused: [],
    };
  }

  const items = collectScannedItems(reply, questions);

  // If no numbered or bare-number tokens were found, try positional or fall back to free text.
  if (items.length === 0) {
    const positional = tryParsePositional(reply, questions);
    if (positional) {
      return positional;
    }
    return {
      answers: [],
      unresolved: [{ token: trimmed, reason: "no answer found" }],
      unused: findUnusedParts(reply, items),
    };
  }

  const unresolved: UnresolvedItem[] = [];

  // Track all tokens targeting each valid question number so we can resolve duplicates/conflicts.
  type Candidate =
    | { ok: true; answer: ParsedAnswer }
    | { ok: false; token: string; reason: string; hedge?: string };

  const candidatesByQuestion = new Map<number, Candidate[]>();
  const questionOrder: number[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];

    if (item.kind === "invalid_number") {
      unresolved.push({ token: item.token, reason: item.reason });
      continue;
    }

    if (item.kind === "bare_number") {
      const phrase = bareNumberPhrase(reply, item);
      unresolved.push({
        token: item.token,
        reason: "number with no letter",
        ...(phrase !== undefined ? { phrase } : {}),
      });
      continue;
    }

    if (item.kind === "free_text") {
      const list = candidatesByQuestion.get(item.questionNumber) ?? [];
      if (!candidatesByQuestion.has(item.questionNumber)) {
        questionOrder.push(item.questionNumber);
      }
      const freeTextHedge =
        findHedgeCue(reply, items, i) ??
        (item.isHedged
          ? (hedgeWordIn(item.value) ?? findHedgeMatch(item.value) ?? "?")
          : null);
      if (item.isNegated || isAdjacentToNegation(reply, items, i)) {
        list.push({ ok: false, token: item.token, reason: "negated answer" });
      } else if (freeTextHedge !== null) {
        list.push({
          ok: false,
          token: item.token,
          reason: "hedged answer",
          hedge: freeTextHedge,
        });
      } else if (!item.hasConcreteValue) {
        list.push({
          ok: false,
          token: item.token,
          reason: "no concrete date given",
        });
      } else {
        const question = questions[item.questionNumber - 1];
        list.push({
          ok: true,
          answer: {
            questionNumber: item.questionNumber,
            letter: "",
            token: item.token,
            optionLabel: item.value,
            decision: question.decision,
          },
        });
      }
      candidatesByQuestion.set(item.questionNumber, list);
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

    const hedge = findHedgeCue(reply, items, i);
    if (hedge !== null) {
      list.push({
        ok: false,
        token: item.token,
        reason: "hedged answer",
        hedge,
      });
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

    const distinctValues = new Set(
      valid.map((v) =>
        v.answer.letter
          ? v.answer.letter
          : v.answer.optionLabel.toLowerCase(),
      ),
    );

    if (invalid.length === 0 && distinctValues.size === 1) {
      answers.push(valid[0].answer);
      continue;
    }

    if (distinctValues.size > 1) {
      for (const candidate of candidates) {
        unresolved.push({
          token: candidate.ok ? candidate.answer.token : candidate.token,
          reason: candidate.ok
            ? "conflicting answers for same question"
            : candidate.reason,
          ...(candidate.ok || !candidate.hedge ? {} : { hedge: candidate.hedge }),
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
        ...(candidate.ok || !candidate.hedge ? {} : { hedge: candidate.hedge }),
      });
    }
  }

  return { answers, unresolved, unused: findUnusedParts(reply, items) };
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

  const evidence = a.quote ?? a.token;
  const reason =
    a.quote && a.token && a.token !== a.quote
      ? `Client reply "${a.quote}" (${a.token}) = ${a.optionLabel}`
      : `Client reply "${evidence}" = ${a.optionLabel}`;

  return {
    id: `reply-q${a.questionNumber}`,
    decision: a.decision,
    value: a.optionLabel,
    label: "confirmed",
    reason,
    quotes: [evidence],
    spans: [],
    snapped: false,
  };
}
