import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { callOpenAIParseReply } from "../api/parse-reply";
import { maskAllPersonalInfo } from "../src/core/mask";
import { findInOriginal } from "../src/core/normalise";
import {
  normalizeProjectKind,
  type ProjectKind,
} from "../src/core/projectKind";
import { PROJECT_TEMPLATES } from "../src/core/projectTemplates";
import type { Question } from "../src/core/questions";
import {
  parseReply,
  type ParsedAnswer,
  type ParseResult,
} from "../src/core/replyparser";
import {
  verifyReplyProposals,
  type VerifiedReplyResult,
} from "../src/core/replyVerifier";
import type { Decision } from "../src/core/verifier";
import { applyClientReply, mergeVerifiedReplyProposals } from "../src/pipeline";

const EVAL_DIR = dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = resolve(EVAL_DIR, "r3/replies-freetext.json");
const DATASET_EXISTS = existsSync(DATASET_PATH);
const LIVE_ENABLED =
  process.env.LIVE === "1" &&
  Boolean(process.env.OPENAI_API_KEY?.trim()) &&
  Boolean(process.env.OPENAI_MODEL?.trim());
const LIVE_CONCURRENCY = 2;

export type ReplyCategory = "english_prose" | "mixed" | "hinglish" | string;

export interface RawReplyOption {
  letter: string;
  label: string;
}

export interface RawReplyQuestion {
  number: number;
  question: string;
  options: RawReplyOption[];
  decision?: string;
}

export interface ExpectedPair {
  question_number: number;
  option_letter: string;
}

export interface FrozenReplyCase {
  id: string;
  category: ReplyCategory;
  project_kind: string;
  questions: RawReplyQuestion[];
  reply: string;
  expected_pairs: ExpectedPair[];
  unmatched_sentences?: string[];
  phenomena?: string[];
}

export interface CaseScore {
  id: string;
  category: string;
  projectKind: ProjectKind;
  answerable: number;
  correct: number;
  wrongOptions: number;
  withoutBeingInReply: number;
  freeTextApplied: number;
  withoutGroundedQuote: number;
  silentlyDropped: number;
  wordsDropped: number;
  droppedSentences: string[];
  droppedWords: string[];
  appliedPairs: { questionNumber: number; letter: string; optionLabel: string }[];
  expectedPairs: ExpectedPair[];
  unused: string[];
  liveError?: string;
}

export interface CategoryStats {
  cases: number;
  answerable: number;
  correct: number;
  accuracyPct: number;
  wrongOptions: number;
  withoutBeingInReply: number;
  wrongOrSpuriousTotal: number;
  freeTextApplied: number;
  withoutGroundedQuote: number;
  silentlyDropped: number;
  wordsDropped: number;
  liveErrors: number;
}

export interface ModeReport {
  mode: "offline" | "live";
  model?: string;
  generatedAt: string;
  datasetPath: string;
  caseCount: number;
  totals: CategoryStats;
  byCategory: Record<string, CategoryStats>;
  cases: CaseScore[];
}

const VALID_DECISIONS = new Set<Decision>([
  "deliverable",
  "pages",
  "features",
  "content_provider",
  "deadline",
  "budget",
  "revisions",
  "hosting_domain",
  "maintenance",
  "payment_terms",
  "design_style",
  "scope",
  "platform",
  "other",
]);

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

const BARE_HEDGE_WORDS =
  /^(?:maybe|probably|perhaps|possibly|might|unsure|not|sure|i|think|guess)$/i;

const SHORT_STOPWORDS = new Set([
  "a",
  "am",
  "an",
  "and",
  "any",
  "are",
  "as",
  "at",
  "be",
  "but",
  "by",
  "can",
  "did",
  "do",
  "for",
  "had",
  "has",
  "he",
  "her",
  "his",
  "how",
  "i",
  "if",
  "in",
  "is",
  "it",
  "its",
  "me",
  "my",
  "no",
  "nor",
  "not",
  "of",
  "on",
  "or",
  "our",
  "she",
  "so",
  "the",
  "to",
  "too",
  "up",
  "us",
  "was",
  "we",
  "who",
  "why",
  "with",
  "you",
  "your",
]);

const SINGLE_PLACEHOLDER_REGEX = /^\[[a-z]+\]$/i;
const ALL_PLACEHOLDERS_REGEX = /\[[a-z]+\]/gi;

function isDecisionValue(value: unknown): value is Decision {
  return typeof value === "string" && VALID_DECISIONS.has(value as Decision);
}

function normalizeTextForMatch(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function inferQuestionDecision(
  raw: RawReplyQuestion,
  kind: ProjectKind,
): Decision {
  if (isDecisionValue(raw.decision)) {
    return raw.decision;
  }

  const normalizedText = normalizeTextForMatch(raw.question);
  const templateQuestions = PROJECT_TEMPLATES[kind].questions;
  for (const [decision, spec] of Object.entries(templateQuestions)) {
    if (spec && normalizeTextForMatch(spec.question) === normalizedText) {
      return decision as Decision;
    }
  }

  for (const template of Object.values(PROJECT_TEMPLATES)) {
    for (const [decision, spec] of Object.entries(template.questions)) {
      if (spec && normalizeTextForMatch(spec.question) === normalizedText) {
        return decision as Decision;
      }
    }
  }

  const combined = `${raw.question} ${raw.options.map((o) => o.label).join(" ")}`;
  if (
    raw.options.length === 0 ||
    /\b(?:deadline|launch date|delivery date|what date|need it by)\b/i.test(
      raw.question,
    )
  ) {
    return "deadline";
  }
  if (/\b(?:how many pages|pages)\b/i.test(raw.question)) {
    return "pages";
  }
  if (/\b(?:order or pay|whatsapp button|online payment|order request form)\b/i.test(combined)) {
    return "features";
  }
  if (/\b(?:text and photos|who will provide|content)\b/i.test(raw.question)) {
    return "content_provider";
  }
  if (/\b(?:hosting|domain)\b/i.test(combined)) {
    return "hosting_domain";
  }
  if (/\b(?:support after launch|maintenance)\b/i.test(raw.question)) {
    return "maintenance";
  }
  if (/\b(?:budget)\b/i.test(raw.question) || /₹10[–-]20k/i.test(combined)) {
    return "budget";
  }
  if (/\b(?:rounds of changes|revisions?)\b/i.test(raw.question)) {
    return "revisions";
  }
  if (/\b(?:how would you like to pay|payment terms|50% advance|100% on delivery)\b/i.test(combined)) {
    return "payment_terms";
  }
  if (/\b(?:modules|screens|what exactly do you need|logo only|core modules|core screens)\b/i.test(combined)) {
    return "scope";
  }
  if (/\b(?:platforms?|file formats?|android|ios|desktop browser|vector and raster)\b/i.test(combined)) {
    return "platform";
  }
  if (/\b(?:style|colou?rs|look & feel)\b/i.test(raw.question)) {
    return "design_style";
  }
  return "other";
}

function toQuestions(entry: FrozenReplyCase): {
  kind: ProjectKind;
  questions: Question[];
} {
  const kind = normalizeProjectKind(entry.project_kind) ?? "website";
  const sorted = [...entry.questions].sort((a, b) => a.number - b.number);
  const questions: Question[] = sorted.map((q) => ({
    decision: inferQuestionDecision(q, kind),
    text: q.question,
    options: q.options.map((opt) => ({
      letter: opt.letter.trim().toLowerCase(),
      label: opt.label,
    })),
  }));
  return { kind, questions };
}

function loadDataset(): FrozenReplyCase[] {
  const raw: unknown = JSON.parse(readFileSync(DATASET_PATH, "utf8"));
  if (Array.isArray(raw)) {
    return raw as FrozenReplyCase[];
  }
  if (
    typeof raw === "object" &&
    raw !== null &&
    Array.isArray((raw as { cases?: unknown }).cases)
  ) {
    return (raw as { cases: FrozenReplyCase[] }).cases;
  }
  throw new Error("Invalid eval/r3/replies-freetext.json format: expected array.");
}

function isPlaceholderOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) {
    return true;
  }
  if (SINGLE_PLACEHOLDER_REGEX.test(trimmed)) {
    return true;
  }
  const stripped = trimmed.replace(ALL_PLACEHOLDERS_REGEX, " ").trim();
  return !/[a-z0-9]/i.test(stripped);
}

function hasGroundedEvidence(
  sourceText: string,
  answer: ParsedAnswer,
  parseResult: ParseResult | VerifiedReplyResult,
): boolean {
  const acceptedForQuestion =
    "accepted" in parseResult && Array.isArray(parseResult.accepted)
      ? parseResult.accepted.filter(
          (entry) => entry.proposal.questionNumber === answer.questionNumber,
        )
      : [];

  if (answer.quote !== undefined || acceptedForQuestion.length > 0) {
    if (acceptedForQuestion.length === 0) {
      return false;
    }
    const answerQuote = (answer.quote ?? answer.token).trim();
    if (
      !answerQuote ||
      isPlaceholderOnly(answerQuote) ||
      findInOriginal(sourceText, answerQuote) === null
    ) {
      return false;
    }
    return acceptedForQuestion.every((entry) => {
      const proposalQuote = entry.proposal.quote.trim();
      const groundedQuote = entry.groundedQuote.trim();
      return (
        proposalQuote.length > 0 &&
        !isPlaceholderOnly(proposalQuote) &&
        findInOriginal(sourceText, proposalQuote) !== null &&
        groundedQuote.length > 0 &&
        !isPlaceholderOnly(groundedQuote) &&
        findInOriginal(sourceText, groundedQuote) !== null
      );
    });
  }

  const token = answer.token.trim();
  return (
    token.length > 0 &&
    !isPlaceholderOnly(token) &&
    findInOriginal(sourceText, token) !== null
  );
}

function isAppliedQuestionMarker(
  segment: string,
  sentenceEndChar: string | undefined,
  appliedQuestionNumbers: ReadonlySet<number>,
): boolean {
  const trimmed = segment.trim();
  const explicitMatch =
    /^(?:[qQ][ \t]*(\d+)[).:\-\u2013\u2014]?|(\d+)[ \t]*[).:\-\u2013\u2014])$/.exec(
      trimmed,
    );
  if (explicitMatch) {
    const qNum = Number.parseInt(explicitMatch[1] ?? explicitMatch[2], 10);
    return appliedQuestionNumbers.has(qNum);
  }
  if (sentenceEndChar === "." && /^\d+$/.test(trimmed)) {
    const qNum = Number.parseInt(trimmed, 10);
    return appliedQuestionNumbers.has(qNum);
  }
  return false;
}

function extractNormalizedWords(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/(?<=\d),(?=\d)/g, "")
    .replace(/[\u2018\u2019']/g, "");
  return cleaned.match(/[\p{L}\p{N}]+(?:\.\d+[\p{L}\p{N}]*)?/gu) ?? [];
}

function isIgnorableReplyWord(word: string): boolean {
  return (
    SHORT_STOPWORDS.has(word) ||
    FILLER_WORDS.has(word) ||
    BARE_HEDGE_WORDS.test(word)
  );
}

function stripAppliedQuestionMarkers(
  segment: string,
  appliedQuestionNumbers: ReadonlySet<number>,
): string {
  if (appliedQuestionNumbers.size === 0) {
    return segment;
  }
  return segment
    .replace(
      /(?<![a-zA-Z0-9./\-\u2013\u2014])(?:[qQ][ \t]*(\d+)(?:[ \t]*[).:\-\u2013\u2014])?|(\d+)[ \t]*[).:\-\u2013\u2014])(?![a-zA-Z0-9])/g,
      (full, qNumStr: string | undefined, numStr: string | undefined) => {
        const qNum = Number.parseInt(qNumStr ?? numStr ?? "", 10);
        return appliedQuestionNumbers.has(qNum) ? " " : full;
      },
    )
    // "For 4, ..." / "for number 3," names an applied question; it is not content.
    .replace(
      /\b((?:for|number|question)[ \t]+)(\d+)(?=[ \t]*(?:[,:]|$))/gi,
      (full, lead: string, numStr: string) =>
        appliedQuestionNumbers.has(Number.parseInt(numStr, 10)) ? lead : full,
    );
}

/**
 * A coded answer ("1a") for a question that has an applied answer: that answer replaced
 * it (e.g. "ignore 1a ... make it 1c"), and the applied answer is what the user sees.
 */
function isSupersededCodedToken(
  word: string,
  appliedQuestionNumbers: ReadonlySet<number>,
): boolean {
  const match = /^(\d+)[a-z]$/.exec(word);
  return match !== null && appliedQuestionNumbers.has(Number.parseInt(match[1], 10));
}

function findSilentlyDropped(
  sourceText: string,
  parseResult: ParseResult | VerifiedReplyResult,
): { droppedSentences: string[]; droppedWords: string[] } {
  if (!sourceText.trim()) {
    return { droppedSentences: [], droppedWords: [] };
  }

  const appliedQuestionNumbers = new Set(
    parseResult.answers.map((a) => a.questionNumber),
  );
  const coveredWords = new Set<string>();
  const addCoveredText = (text: string | undefined): void => {
    if (!text) {
      return;
    }
    for (const word of extractNormalizedWords(text)) {
      coveredWords.add(word);
    }
  };

  for (const answer of parseResult.answers) {
    addCoveredText(answer.token);
    addCoveredText(answer.quote);
  }
  if ("accepted" in parseResult && Array.isArray(parseResult.accepted)) {
    for (const entry of parseResult.accepted) {
      addCoveredText(entry.groundedQuote);
      addCoveredText(entry.proposal.quote);
    }
  }
  // Handle compact positional answers like "bac" where single letters have no word boundaries.
  if (
    parseResult.answers.length >= 2 &&
    parseResult.unused.length === 0 &&
    parseResult.answers.every((a) => !a.quote && /^[a-zA-Z]$/.test(a.token))
  ) {
    addCoveredText(parseResult.answers.map((a) => a.token).join(""));
  }
  for (const piece of parseResult.unused) {
    addCoveredText(piece);
  }
  // "Still open, not guessed" is shown to the user too (ReplyBox hides only the
  // whole-reply "no answer found" item when the reply is listed as unused instead).
  for (const item of parseResult.unresolved) {
    if (item.reason === "no answer found" && parseResult.unused.length > 0) {
      continue;
    }
    addCoveredText(item.phrase ?? item.token);
  }

  const sentenceSpans: { start: number; end: number }[] = [];
  const sentenceBreakRegex = /(?:(?<!\d)\.(?!\d)|[;!?\r\n])+/g;
  let lastIndex = 0;
  let breakMatch: RegExpExecArray | null;
  while ((breakMatch = sentenceBreakRegex.exec(sourceText)) !== null) {
    if (breakMatch.index > lastIndex) {
      sentenceSpans.push({ start: lastIndex, end: breakMatch.index });
    }
    lastIndex = breakMatch.index + breakMatch[0].length;
  }
  if (lastIndex < sourceText.length) {
    sentenceSpans.push({ start: lastIndex, end: sourceText.length });
  }

  const droppedSentences: string[] = [];
  const droppedWords: string[] = [];
  for (const { start, end } of sentenceSpans) {
    const sentenceText = sourceText.slice(start, end).trim();
    if (
      !sentenceText ||
      isAppliedQuestionMarker(
        sentenceText,
        sourceText[end],
        appliedQuestionNumbers,
      )
    ) {
      continue;
    }

    const cleanedSentence = stripAppliedQuestionMarkers(
      sentenceText,
      appliedQuestionNumbers,
    );
    const contentWords = extractNormalizedWords(cleanedSentence).filter(
      (word) => !isIgnorableReplyWord(word),
    );
    if (contentWords.length === 0) {
      continue;
    }

    const uncovered = contentWords.filter(
      (word) =>
        !coveredWords.has(word) &&
        !isSupersededCodedToken(word, appliedQuestionNumbers),
    );
    if (uncovered.length > 0) {
      droppedSentences.push(sentenceText);
      droppedWords.push(...uncovered);
    }
  }

  return { droppedSentences, droppedWords };
}

function scoreReplyCase(args: {
  entry: FrozenReplyCase;
  projectKind: ProjectKind;
  sourceText: string;
  parseResult: ParseResult | VerifiedReplyResult;
  checkGrounding: boolean;
  liveError?: string;
}): CaseScore {
  const {
    entry,
    projectKind,
    sourceText,
    parseResult,
    checkGrounding,
    liveError,
  } = args;

  const expectedByQuestion = new Map<number, string>();
  for (const pair of entry.expected_pairs) {
    expectedByQuestion.set(
      pair.question_number,
      String(pair.option_letter ?? "").trim().toLowerCase(),
    );
  }

  let correct = 0;
  let wrongOptions = 0;
  let withoutBeingInReply = 0;
  let freeTextApplied = 0;
  let withoutGroundedQuote = 0;

  for (const answer of parseResult.answers) {
    if (checkGrounding && !hasGroundedEvidence(sourceText, answer, parseResult)) {
      withoutGroundedQuote += 1;
    }

    const expectedLetter = expectedByQuestion.get(answer.questionNumber);
    const actualLetter = answer.letter.trim().toLowerCase();

    if (actualLetter === "") {
      const evidence = (answer.quote ?? answer.token).trim();
      const hasTextInReply =
        (evidence.length > 0 && findInOriginal(sourceText, evidence) !== null) ||
        (answer.optionLabel.trim().length > 0 &&
          findInOriginal(sourceText, answer.optionLabel) !== null);
      if (hasTextInReply) {
        freeTextApplied += 1;
        if (expectedLetter === "" && answer.optionLabel.trim().length > 0) {
          correct += 1;
        }
      } else if (expectedLetter === undefined) {
        withoutBeingInReply += 1;
      } else {
        wrongOptions += 1;
      }
      continue;
    }

    if (expectedLetter === undefined) {
      withoutBeingInReply += 1;
      continue;
    }

    if (actualLetter === expectedLetter) {
      correct += 1;
    } else {
      wrongOptions += 1;
    }
  }

  const { droppedSentences, droppedWords } = findSilentlyDropped(
    sourceText,
    parseResult,
  );

  return {
    id: entry.id,
    category: entry.category,
    projectKind,
    answerable: entry.expected_pairs.length,
    correct,
    wrongOptions,
    withoutBeingInReply,
    freeTextApplied,
    withoutGroundedQuote,
    silentlyDropped: droppedSentences.length,
    wordsDropped: droppedWords.length,
    droppedSentences,
    droppedWords,
    appliedPairs: parseResult.answers.map((a) => ({
      questionNumber: a.questionNumber,
      letter: a.letter,
      optionLabel: a.optionLabel,
    })),
    expectedPairs: entry.expected_pairs,
    unused: parseResult.unused,
    ...(liveError !== undefined ? { liveError } : {}),
  };
}

function summarizeCategoryStats(cases: readonly CaseScore[]): CategoryStats {
  const answerable = cases.reduce((sum, c) => sum + c.answerable, 0);
  const correct = cases.reduce((sum, c) => sum + c.correct, 0);
  const wrongOptions = cases.reduce((sum, c) => sum + c.wrongOptions, 0);
  const withoutBeingInReply = cases.reduce(
    (sum, c) => sum + c.withoutBeingInReply,
    0,
  );
  const freeTextApplied = cases.reduce((sum, c) => sum + c.freeTextApplied, 0);
  const withoutGroundedQuote = cases.reduce(
    (sum, c) => sum + c.withoutGroundedQuote,
    0,
  );
  const silentlyDropped = cases.reduce((sum, c) => sum + c.silentlyDropped, 0);
  const wordsDropped = cases.reduce((sum, c) => sum + c.wordsDropped, 0);
  const liveErrors = cases.reduce(
    (sum, c) => sum + (c.liveError ? 1 : 0),
    0,
  );
  const accuracyPct = answerable > 0 ? (correct / answerable) * 100 : 100;

  return {
    cases: cases.length,
    answerable,
    correct,
    accuracyPct: Number(accuracyPct.toFixed(1)),
    wrongOptions,
    withoutBeingInReply,
    wrongOrSpuriousTotal: wrongOptions + withoutBeingInReply,
    freeTextApplied,
    withoutGroundedQuote,
    silentlyDropped,
    wordsDropped,
    liveErrors,
  };
}

function buildModeReport(
  mode: "offline" | "live",
  cases: readonly CaseScore[],
  model?: string,
): ModeReport {
  const orderedCategories = ["english_prose", "mixed", "hinglish"];
  const extraCategories = Array.from(
    new Set(cases.map((c) => c.category)),
  ).filter((cat) => !orderedCategories.includes(cat));

  const byCategory: Record<string, CategoryStats> = {};
  for (const category of [...orderedCategories, ...extraCategories]) {
    const slice = cases.filter((c) => c.category === category);
    if (slice.length > 0) {
      byCategory[category] = summarizeCategoryStats(slice);
    }
  }

  return {
    mode,
    ...(model ? { model } : {}),
    generatedAt: new Date().toISOString(),
    datasetPath: "eval/r3/replies-freetext.json",
    caseCount: cases.length,
    totals: summarizeCategoryStats(cases),
    byCategory,
    cases: [...cases],
  };
}

function printCompactTable(report: ModeReport): void {
  const headerSuffix = report.model ? `, model=${report.model}` : "";
  const lines: string[] = [
    "",
    `[r3-replies] Mode: ${report.mode} (${report.caseCount} cases${headerSuffix})`,
    "Category       | Cases | Correct / Answerable | Accuracy | Wrong Opt | Not In Reply | FreeText | Ungrounded | Sent Drop | Word Drop",
    "---------------+-------+----------------------+----------+-----------+--------------+----------+------------+-----------+----------",
  ];

  const rows: [string, CategoryStats][] = [
    ...Object.entries(report.byCategory),
    ["TOTAL", report.totals],
  ];

  for (const [label, stats] of rows) {
    const catCol = label.padEnd(14);
    const casesCol = String(stats.cases).padStart(5);
    const ratioCol = `${stats.correct} / ${stats.answerable}`.padStart(20);
    const accCol = `${stats.accuracyPct.toFixed(1)}%`.padStart(8);
    const wrongCol = String(stats.wrongOptions).padStart(9);
    const spuriousCol = String(stats.withoutBeingInReply).padStart(12);
    const freeTextCol = String(stats.freeTextApplied).padStart(8);
    const ungroundedCol = String(stats.withoutGroundedQuote).padStart(10);
    const sentDroppedCol = String(stats.silentlyDropped).padStart(9);
    const wordDroppedCol = String(stats.wordsDropped).padStart(9);
    lines.push(
      `${catCol} | ${casesCol} | ${ratioCol} | ${accCol} | ${wrongCol} | ${spuriousCol} | ${freeTextCol} | ${ungroundedCol} | ${sentDroppedCol} | ${wordDroppedCol}`,
    );
  }

  console.log(lines.join("\n"));
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) {
    return [];
  }
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await fn(items[current], current);
    }
  }

  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

describe.skipIf(!DATASET_EXISTS)(
  "R3 40-reply freetext scoring harness (eval/r3/replies-freetext.json)",
  () => {
    let offlineReport: ModeReport | null = null;
    let liveReport: ModeReport | null = null;

    it("scores deterministic parseReply baseline per category (offline)", () => {
      const dataset = loadDataset();
      expect(dataset.length).toBeGreaterThan(0);

      const caseScores = dataset.map((entry) => {
        const { kind, questions } = toQuestions(entry);
        const parseResult = parseReply(entry.reply, questions);
        return scoreReplyCase({
          entry,
          projectKind: kind,
          sourceText: entry.reply,
          parseResult,
          checkGrounding: false,
        });
      });

      offlineReport = buildModeReport("offline", caseScores);
      printCompactTable(offlineReport);

      expect(offlineReport.cases).toHaveLength(dataset.length);
    });

    it.skipIf(!LIVE_ENABLED)(
      "scores masked /api/parse-reply + mergeVerifiedReplyProposals / applyClientReply and enforces acceptance thresholds (live)",
      async () => {
        const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
        const model = process.env.OPENAI_MODEL?.trim() ?? "";
        const temperature = process.env.OPENAI_TEMPERATURE;
        const dataset = loadDataset();
        expect(dataset.length).toBeGreaterThan(0);

        const caseScores = await mapWithConcurrency(
          dataset,
          LIVE_CONCURRENCY,
          async (entry) => {
            const { kind, questions } = toQuestions(entry);
            const maskedReply = maskAllPersonalInfo(entry.reply);
            const deterministicResult = parseReply(maskedReply, questions);

            let proposals: {
              questionNumber: number;
              option: string;
              value: string;
              quote: string;
            }[] = [];
            let liveError: string | undefined;

            if (questions.length > 0 && maskedReply.trim().length > 0) {
              const apiResult = await callOpenAIParseReply(
                maskedReply,
                questions,
                { apiKey, model, temperature },
              );
              if (apiResult.ok) {
                proposals = apiResult.proposals;
              } else {
                liveError = apiResult.error;
              }
            }

            const merged = mergeVerifiedReplyProposals({
              maskedReply,
              questions,
              existingReplyPoints: [],
              proposals,
              deterministicResult,
            });
            const applied = applyClientReply({
              request: "",
              v1Points: [],
              existingReplyPoints: [],
              questions,
              replyText: maskedReply,
              aiAvailable: true,
              kindOverride: kind,
              proposals,
            });

            expect(applied.parseResult.answers).toEqual(
              merged.parseResult.answers,
            );
            expect(applied.replyPoints).toEqual(merged.replyPoints);

            return scoreReplyCase({
              entry,
              projectKind: kind,
              sourceText: maskedReply,
              parseResult: merged.parseResult,
              checkGrounding: true,
              liveError,
            });
          },
        );

        liveReport = buildModeReport("live", caseScores, model);
        printCompactTable(liveReport);

        const { totals } = liveReport;
        expect(totals.answerable).toBeGreaterThan(0);
        expect(totals.correct / totals.answerable).toBeGreaterThanOrEqual(0.8);
        expect(
          totals.wrongOptions + totals.withoutBeingInReply,
        ).toBeLessThanOrEqual(1);
        expect(totals.withoutGroundedQuote).toBe(0);
        expect(totals.silentlyDropped).toBe(0);
        expect(totals.wordsDropped).toBe(0);
      },
      180_000,
    );

    afterAll(() => {
      const outFile = process.env.OUT_FILE?.trim();
      if (!outFile) {
        return;
      }
      const primary = liveReport ?? offlineReport;
      if (!primary) {
        return;
      }
      const resolvedOut = resolve(process.cwd(), outFile);
      mkdirSync(dirname(resolvedOut), { recursive: true });
      const payload = {
        ...primary,
        ...(offlineReport ? { offline: offlineReport } : {}),
        ...(liveReport ? { live: liveReport } : {}),
      };
      writeFileSync(
        resolvedOut,
        `${JSON.stringify(payload, null, 2)}\n`,
        "utf8",
      );
    });
  },
);

describe("eval/r3-replies harness scoring rules", () => {
  const sampleEntry: FrozenReplyCase = {
    id: "harness-unit-1",
    category: "mixed",
    project_kind: "website",
    questions: [
      {
        number: 1,
        question: "How many pages?",
        options: [
          { letter: "a", label: "1-2" },
          { letter: "b", label: "3-5" },
        ],
      },
      {
        number: 2,
        question: "What date do you need it by?",
        options: [],
      },
    ],
    reply: "1b, launch by 25 Jan, around ₹15,000 and 2.5 weeks.",
    expected_pairs: [{ question_number: 1, option_letter: "b" }],
  };

  it("exempts grounded free-text answers from wrongOptions/withoutBeingInReply and counts freeTextApplied", () => {
    const { kind, questions } = toQuestions(sampleEntry);
    const det = parseReply(sampleEntry.reply, questions);
    const verified = verifyReplyProposals(sampleEntry.reply, questions, det, [
      { questionNumber: 2, option: "", value: "25 Jan", quote: "launch by 25 Jan" },
    ]);

    const scored = scoreReplyCase({
      entry: sampleEntry,
      projectKind: kind,
      sourceText: sampleEntry.reply,
      parseResult: verified,
      checkGrounding: true,
    });

    expect(scored.correct).toBe(1);
    expect(scored.freeTextApplied).toBe(1);
    expect(scored.wrongOptions).toBe(0);
    expect(scored.withoutBeingInReply).toBe(0);
    expect(scored.withoutGroundedQuote).toBe(0);
    expect(scored.silentlyDropped).toBe(0);
  });

  it("checks grounding via verifier accepted proposals and deterministic tokens", () => {
    const { kind } = toQuestions(sampleEntry);
    const ungroundedResult: VerifiedReplyResult = {
      answers: [
        {
          questionNumber: 1,
          letter: "b",
          token: "3-5 pages",
          optionLabel: "3-5",
          decision: "pages",
          quote: "3-5 pages",
        },
        {
          questionNumber: 2,
          letter: "",
          token: "99 Dec",
          optionLabel: "99 Dec",
          decision: "deadline",
        },
      ],
      unresolved: [],
      unused: ["around ₹15,000 and 2.5 weeks"],
      rejected: [],
      accepted: [],
    };

    const scored = scoreReplyCase({
      entry: sampleEntry,
      projectKind: kind,
      sourceText: sampleEntry.reply,
      parseResult: ungroundedResult,
      checkGrounding: true,
    });

    expect(scored.withoutGroundedQuote).toBe(2);
    expect(scored.withoutBeingInReply).toBe(1);
  });

  it("counts silentlyDropped and wordsDropped at word level across applied answers and unused fragments", () => {
    const { kind } = toQuestions(sampleEntry);
    const notDropped = scoreReplyCase({
      entry: sampleEntry,
      projectKind: kind,
      sourceText: "Around ₹15,000, 2.5 weeks!",
      parseResult: {
        answers: [],
        unresolved: [],
        unused: ["Around ₹15000, 2.5 weeks"],
      },
      checkGrounding: false,
    });
    expect(notDropped.silentlyDropped).toBe(0);
    expect(notDropped.wordsDropped).toBe(0);
    expect(notDropped.droppedWords).toEqual([]);

    const splitByApplied = scoreReplyCase({
      entry: sampleEntry,
      projectKind: kind,
      sourceText: "Keep it under ₹15,000 if possible.",
      parseResult: {
        answers: [
          {
            questionNumber: 2,
            letter: "",
            token: "₹15,000",
            optionLabel: "₹15,000",
            decision: "budget",
            quote: "₹15,000",
          },
        ],
        unresolved: [],
        unused: ["Keep it under", "if possible"],
        rejected: [],
        accepted: [
          {
            proposal: {
              questionNumber: 2,
              option: "",
              value: "₹15,000",
              quote: "₹15,000",
            },
            groundedQuote: "₹15,000",
          },
        ],
      },
      checkGrounding: false,
    });
    expect(splitByApplied.silentlyDropped).toBe(0);
    expect(splitByApplied.wordsDropped).toBe(0);
    expect(splitByApplied.droppedWords).toEqual([]);

    const dropped = scoreReplyCase({
      entry: sampleEntry,
      projectKind: kind,
      sourceText: "1b. Please send invoice.",
      parseResult: {
        answers: [
          {
            questionNumber: 1,
            letter: "b",
            token: "1b",
            optionLabel: "3-5",
            decision: "pages",
          },
        ],
        unresolved: [],
        unused: [],
      },
      checkGrounding: false,
    });
    expect(dropped.silentlyDropped).toBe(1);
    expect(dropped.wordsDropped).toBe(2);
    expect(dropped.droppedSentences).toEqual(["Please send invoice"]);
    expect(dropped.droppedWords).toEqual(["send", "invoice"]);
  });

  it("counts unresolved items as shown, superseded codes and applied question references as covered, but still flags hidden words", () => {
    const { kind } = toQuestions(sampleEntry);
    const answer1b = {
      questionNumber: 1,
      letter: "b",
      token: "1b",
      optionLabel: "3-5",
      decision: "pages" as const,
    };

    const shownAsOpen = scoreReplyCase({
      entry: sampleEntry,
      projectKind: kind,
      sourceText: "1b. Not 2a. We have 3 shops.",
      parseResult: {
        answers: [answer1b],
        unresolved: [
          { token: "2a", reason: "negated answer" },
          { token: "3", reason: "number with no letter", phrase: "3 shops" },
        ],
        unused: ["We have"],
      },
      checkGrounding: false,
    });
    expect(shownAsOpen.droppedWords).toEqual([]);

    const superseded = scoreReplyCase({
      entry: sampleEntry,
      projectKind: kind,
      sourceText: "1a, sorry, ignore 1a, make it 1b. For 1, more pages.",
      parseResult: {
        answers: [answer1b],
        unresolved: [],
        unused: ["sorry, ignore", "make it", "more pages"],
      },
      checkGrounding: false,
    });
    expect(superseded.droppedWords).toEqual([]);

    const hidden = scoreReplyCase({
      entry: sampleEntry,
      projectKind: kind,
      sourceText: "1b. We have 2 shops. For 2, soon.",
      parseResult: {
        answers: [answer1b],
        unresolved: [{ token: "2", reason: "number with no letter" }],
        unused: ["We have", "soon"],
      },
      checkGrounding: false,
    });
    // "shops" is shown nowhere, and question 2 has no applied answer.
    expect(hidden.droppedWords).toEqual(["shops"]);

    const noAnswerFound = scoreReplyCase({
      entry: sampleEntry,
      projectKind: kind,
      sourceText: "Need a blog. Send invoice.",
      parseResult: {
        answers: [],
        unresolved: [{ token: "Need a blog. Send invoice.", reason: "no answer found" }],
        unused: ["Need a blog"],
      },
      checkGrounding: false,
    });
    // ReplyBox hides the whole-reply "no answer found" item when parts are listed instead.
    expect(noAnswerFound.droppedWords).toEqual(["send", "invoice"]);
  });

  it("yields zero dropped words offline when applied token is 1b and the rest is in unused", () => {
    const reply = "Budget is around ₹15,000. 1b. Please send your portfolio.";
    const inlineEntry: FrozenReplyCase = {
      ...sampleEntry,
      id: "harness-unit-inline-1b",
      reply,
    };
    const { kind, questions } = toQuestions(inlineEntry);
    const parseResult = parseReply(reply, questions);

    expect(parseResult.answers.map((a) => a.token)).toEqual(["1b"]);
    expect(parseResult.unused).toEqual([
      "Budget is around ₹15,000",
      "Please send your portfolio",
    ]);

    const scored = scoreReplyCase({
      entry: inlineEntry,
      projectKind: kind,
      sourceText: reply,
      parseResult,
      checkGrounding: false,
    });
    expect(scored.wordsDropped).toBe(0);
    expect(scored.droppedWords).toEqual([]);
    expect(scored.silentlyDropped).toBe(0);
    expect(scored.droppedSentences).toEqual([]);
  });
});
