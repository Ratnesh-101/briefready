import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { callOpenAIParseReply } from "../api/parse-reply";
import { maskAllPersonalInfo } from "../src/core/mask";
import { findAllExactInOriginal, findInOriginal } from "../src/core/normalise";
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
  droppedSentences: string[];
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

function markSpan(accounted: boolean[], start: number, end: number): void {
  const clampedStart = Math.max(0, start);
  const clampedEnd = Math.min(accounted.length, end);
  for (let i = clampedStart; i < clampedEnd; i += 1) {
    accounted[i] = true;
  }
}

function isSpanFullyAccounted(
  accounted: boolean[],
  start: number,
  end: number,
): boolean {
  const clampedStart = Math.max(0, start);
  const clampedEnd = Math.min(accounted.length, end);
  if (clampedEnd <= clampedStart) {
    return true;
  }
  for (let i = clampedStart; i < clampedEnd; i += 1) {
    if (!accounted[i]) {
      return false;
    }
  }
  return true;
}

function isFillerRun(text: string): boolean {
  const trimmed = text.replace(
    /^[\s.,;:!?'"()\-–—]+|[\s.,;:!?'"()\-–—]+$/g,
    "",
  );
  if (!/[a-zA-Z0-9]/.test(trimmed)) {
    return true;
  }
  const words = trimmed
    .split(/\s+/)
    .map((w) =>
      w.replace(/^[\s.,;:!?'"()\-–—]+|[\s.,;:!?'"()\-–—]+$/g, ""),
    )
    .filter((w) => w.length > 0);
  if (words.length === 0) {
    return true;
  }
  return words.every(
    (word) =>
      FILLER_WORDS.has(word.toLowerCase()) || BARE_HEDGE_WORDS.test(word),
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

function normalizeForDropCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/(?<=\d),(?=\d)/g, "")
    .replace(/[\u2018\u2019']/g, "")
    .replace(/[^\p{L}\p{N}\s₹$€£]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findSilentlyDroppedSentences(
  sourceText: string,
  answers: readonly ParsedAnswer[],
  unused: readonly string[],
): string[] {
  if (!sourceText.trim()) {
    return [];
  }

  const accounted = new Array<boolean>(sourceText.length).fill(false);
  const appliedQuestionNumbers = new Set(answers.map((a) => a.questionNumber));
  const normalizedEvidence: string[] = [];
  for (const answer of answers) {
    if (answer.token) {
      normalizedEvidence.push(normalizeForDropCheck(answer.token));
    }
    if (answer.quote) {
      normalizedEvidence.push(normalizeForDropCheck(answer.quote));
    }
  }
  for (const item of unused) {
    normalizedEvidence.push(normalizeForDropCheck(item));
  }

  // Handle compact positional answers like "bac" where single letters have no word boundaries.
  if (
    answers.length >= 2 &&
    unused.length === 0 &&
    answers.every((a) => !a.quote && /^[a-zA-Z]$/.test(a.token))
  ) {
    const compact = answers.map((a) => a.token).join("");
    const compactRegex = new RegExp(`\\b${compact}\\b`, "i");
    const compactMatch = compactRegex.exec(sourceText);
    if (compactMatch) {
      markSpan(
        accounted,
        compactMatch.index,
        compactMatch.index + compactMatch[0].length,
      );
    }
  }

  for (const answer of answers) {
    const evidence = (answer.quote ?? answer.token).trim();
    if (!evidence) {
      continue;
    }
    const exactSpans = findAllExactInOriginal(sourceText, evidence);
    const unmarkedExact = exactSpans.find(
      (s) => !isSpanFullyAccounted(accounted, s.start, s.end),
    );
    if (unmarkedExact) {
      markSpan(accounted, unmarkedExact.start, unmarkedExact.end);
      continue;
    }
    const found = findInOriginal(sourceText, evidence);
    if (found) {
      markSpan(accounted, found.span.start, found.span.end);
    }
  }

  let unusedCursor = 0;
  for (const piece of unused) {
    if (!piece) {
      continue;
    }
    const directIdx = sourceText.indexOf(piece, unusedCursor);
    if (directIdx !== -1) {
      markSpan(accounted, directIdx, directIdx + piece.length);
      unusedCursor = directIdx + piece.length;
      continue;
    }
    const sliceFound = findInOriginal(sourceText.slice(unusedCursor), piece);
    if (sliceFound) {
      const absStart = unusedCursor + sliceFound.span.start;
      const absEnd = unusedCursor + sliceFound.span.end;
      markSpan(accounted, absStart, absEnd);
      unusedCursor = absEnd;
      continue;
    }
    const fullFound = findInOriginal(sourceText, piece);
    if (fullFound) {
      markSpan(accounted, fullFound.span.start, fullFound.span.end);
    }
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

  const dropped: string[] = [];
  for (const { start, end } of sentenceSpans) {
    const sentenceText = sourceText.slice(start, end).trim();
    if (!sentenceText || isFillerRun(sentenceText)) {
      continue;
    }

    let hasDroppedSegment = false;
    let runStart = -1;
    for (let i = start; i <= end; i += 1) {
      const uncovered = i < end && !accounted[i];
      if (uncovered && runStart === -1) {
        runStart = i;
      } else if (!uncovered && runStart !== -1) {
        const segment = sourceText.slice(runStart, i);
        if (
          !isFillerRun(segment) &&
          !isAppliedQuestionMarker(
            segment,
            sourceText[end],
            appliedQuestionNumbers,
          )
        ) {
          hasDroppedSegment = true;
          break;
        }
        runStart = -1;
      }
    }

    if (hasDroppedSegment) {
      const normSentence = normalizeForDropCheck(sentenceText);
      const coveredByNormalizedText =
        normSentence.length === 0 ||
        normalizedEvidence.some(
          (evidence) => evidence.length > 0 && evidence.includes(normSentence),
        );
      if (!coveredByNormalizedText) {
        dropped.push(sentenceText);
      }
    }
  }

  return dropped;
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

  const droppedSentences = findSilentlyDroppedSentences(
    sourceText,
    parseResult.answers,
    parseResult.unused,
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
    droppedSentences,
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
    "Category       | Cases | Correct / Answerable | Accuracy | Wrong Opt | Not In Reply | FreeText | Ungrounded | Dropped",
    "---------------+-------+----------------------+----------+-----------+--------------+----------+------------+--------",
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
    const droppedCol = String(stats.silentlyDropped).padStart(7);
    lines.push(
      `${catCol} | ${casesCol} | ${ratioCol} | ${accCol} | ${wrongCol} | ${spuriousCol} | ${freeTextCol} | ${ungroundedCol} | ${droppedCol}`,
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

  it("counts silentlyDropped only when normalised sentence text is in neither answers nor unused", () => {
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
    expect(dropped.droppedSentences).toEqual(["Please send invoice"]);
  });
});
