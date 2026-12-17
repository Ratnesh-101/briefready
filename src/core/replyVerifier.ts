import { isGreetingOrFillerText } from "./brief";
import { findAllExactInOriginal, findInOriginal, normalise } from "./normalise";
import type { Question } from "./questions";
import {
  describeBareNumbers,
  findDeterministicCoveredSpans,
  findUnusedParts,
  isConcreteFreeTextAnswer,
  type ParsedAnswer,
  type ParseResult,
  type ReplyCoveredSpan,
  type UnresolvedItem,
} from "./replyparser";
import {
  findHedgeMatch,
  hasHindiNegation,
  hasNegationBefore,
  hasTrailingNegation,
  splitClauses,
} from "./rules";
import type { Span } from "./types";
import { extractContentWords } from "./verifier";

export type ReplyProposal = {
  questionNumber: number;
  option: string;
  value: string;
  quote: string;
};

export type RejectedProposal = {
  proposal: ReplyProposal;
  reason: string;
};

export type AcceptedProposal = {
  proposal: ReplyProposal;
  groundedQuote: string;
};

export type VerifiedReplyResult = ParseResult & {
  rejected: RejectedProposal[];
  accepted?: AcceptedProposal[];
};

const SINGLE_PLACEHOLDER_REGEX = /^\[[a-z]+\]$/i;
const ANY_PLACEHOLDER_REGEX = /\[[a-z]+\]/i;
const ALL_PLACEHOLDERS_REGEX = /\[[a-z]+\]/gi;
const STANDALONE_KAL_REGEX = /\bkal\b(?!\s+tak\b)/i;

function isPlaceholderOnlyQuote(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }
  if (SINGLE_PLACEHOLDER_REGEX.test(trimmed)) {
    return true;
  }
  if (!ANY_PLACEHOLDER_REGEX.test(trimmed)) {
    return false;
  }
  const stripped = trimmed.replace(ALL_PLACEHOLDERS_REGEX, " ").trim();
  return !/[a-z0-9]/i.test(stripped);
}

function findContainingClauseEntries(
  clauses: readonly Span[],
  span: Span,
): { clause: Span; idx: number }[] {
  const indexed = clauses.map((clause, idx) => ({ clause, idx }));
  const enclosing = indexed.filter(
    ({ clause }) => clause.start <= span.start && span.end <= clause.end,
  );
  if (enclosing.length > 0) {
    return enclosing;
  }
  return indexed.filter(
    ({ clause }) => clause.start < span.end && clause.end > span.start,
  );
}

function findTargetInClause(
  clause: Span,
  clauseText: string,
  quoteSpan: Span,
  optionLabel: string,
): { index: number; span?: Span } {
  const startInClause = Math.max(0, quoteSpan.start - clause.start);
  const endInClause = Math.min(clauseText.length, quoteSpan.end - clause.start);

  if (endInClause > startInClause) {
    const quoteSlice = clauseText.slice(startInClause, endInClause);
    const exactLabel = findInOriginal(quoteSlice, optionLabel);
    if (exactLabel) {
      const start = startInClause + exactLabel.span.start;
      const end = startInClause + exactLabel.span.end;
      return { index: start, span: { start, end } };
    }

    let minStart = Infinity;
    let maxEnd = -1;
    for (const word of extractContentWords(optionLabel)) {
      const wordHit = findInOriginal(quoteSlice, word);
      if (wordHit) {
        minStart = Math.min(minStart, startInClause + wordHit.span.start);
        maxEnd = Math.max(maxEnd, startInClause + wordHit.span.end);
      }
    }
    if (maxEnd !== -1) {
      return {
        index: minStart,
        span: { start: minStart, end: maxEnd },
      };
    }
  }

  return { index: endInClause };
}

function isAgarTohContinuation(
  maskedReply: string,
  clauses: readonly Span[],
  clauseIdx: number,
  clauseText: string,
): boolean {
  if (!/^\s*toh\b/i.test(clauseText) || clauseIdx <= 0) {
    return false;
  }
  for (let j = clauseIdx - 1; j >= 0; j -= 1) {
    const delimiter = maskedReply.slice(clauses[j].end, clauses[j + 1].start);
    if (/[.;!?\r\n]|\b(?:but|lekin|magar|par)\b/i.test(delimiter)) {
      break;
    }
    const prevText = maskedReply.slice(clauses[j].start, clauses[j].end);
    if (/\bagar\b/i.test(prevText)) {
      return true;
    }
  }
  return false;
}

type SpanInspection =
  | { status: "clean" }
  | { status: "negated" }
  | { status: "hedged"; hedge: string };

function inspectSpansInReply(
  maskedReply: string,
  clauses: readonly Span[],
  spans: readonly Span[],
  optionLabel: string,
): SpanInspection {
  for (const span of spans) {
    const entries = findContainingClauseEntries(clauses, span);
    if (entries.length === 0) {
      const slice = maskedReply.slice(span.start, span.end);
      if (
        hasNegationBefore(slice, slice.length) ||
        hasHindiNegation(slice)
      ) {
        return { status: "negated" };
      }
      continue;
    }

    for (const { clause } of entries) {
      const clauseText = maskedReply.slice(clause.start, clause.end);
      const target = findTargetInClause(clause, clauseText, span, optionLabel);
      if (
        hasNegationBefore(clauseText, target.index) ||
        (target.span !== undefined &&
          hasTrailingNegation(clauseText, target.span.end, target.span.start)) ||
        hasHindiNegation(clauseText, target.span)
      ) {
        return { status: "negated" };
      }
    }
  }

  for (const span of spans) {
    const entries = findContainingClauseEntries(clauses, span);
    if (entries.length === 0) {
      const slice = maskedReply.slice(span.start, span.end);
      const hedgeCue = findHedgeMatch(slice);
      if (hedgeCue !== null) {
        return { status: "hedged", hedge: hedgeCue };
      }
      if (STANDALONE_KAL_REGEX.test(slice)) {
        return { status: "hedged", hedge: "kal" };
      }
      if (slice.includes("?")) {
        return { status: "hedged", hedge: "?" };
      }
      continue;
    }

    for (const { clause, idx } of entries) {
      const clauseText = maskedReply.slice(clause.start, clause.end);
      const nextStart =
        idx + 1 < clauses.length ? clauses[idx + 1].start : maskedReply.length;
      const trailingDelimiter = maskedReply.slice(clause.end, nextStart);

      const hedgeCue = findHedgeMatch(clauseText);
      if (hedgeCue !== null) {
        return { status: "hedged", hedge: hedgeCue };
      }
      if (isAgarTohContinuation(maskedReply, clauses, idx, clauseText)) {
        return { status: "hedged", hedge: "agar" };
      }
      if (STANDALONE_KAL_REGEX.test(clauseText)) {
        return { status: "hedged", hedge: "kal" };
      }
      if (
        maskedReply.slice(span.start, span.end).includes("?") ||
        clauseText.includes("?") ||
        trailingDelimiter.includes("?")
      ) {
        return { status: "hedged", hedge: "?" };
      }
    }
  }

  return { status: "clean" };
}

function answerComparisonKey(answer: ParsedAnswer): string {
  return answer.letter
    ? answer.letter.toLowerCase()
    : normalise(answer.optionLabel).text.trim();
}

function extractLeadingQuestionNumber(token: string): number | null {
  const match = /^\s*(?:[qQ][ \t]*)?(\d+)/.exec(token);
  return match ? Number.parseInt(match[1], 10) : null;
}

type AiCandidate =
  | {
      kind: "valid";
      proposal: ReplyProposal;
      answer: ParsedAnswer;
      key: string;
      span: Span;
    }
  | {
      kind: "negated";
      proposal: ReplyProposal;
      token: string;
      span: Span;
    }
  | {
      kind: "hedged";
      proposal: ReplyProposal;
      token: string;
      hedge: string;
      span: Span;
    }
  | {
      kind: "conflict";
      proposal: ReplyProposal;
      token: string;
      span: Span;
    };

function candidateToUnresolvedItem(
  candidate: AiCandidate,
  validReason: string,
): UnresolvedItem {
  if (candidate.kind === "negated") {
    return { token: candidate.token, reason: "negated answer" };
  }
  if (candidate.kind === "hedged") {
    return {
      token: candidate.token,
      reason: "hedged answer",
      hedge: candidate.hedge,
    };
  }
  return {
    token: candidate.kind === "valid" ? candidate.answer.token : candidate.token,
    reason: validReason,
  };
}

/**
 * Deterministically verifies AI reply proposals against `maskedReply` and `activeQuestions`,
 * combining them with `deterministicResult`.
 *
 * Guarantees:
 * - An AI proposal is applied only if its quote grounds in `maskedReply` (and is not placeholder-only),
 *   its question/option/deadline is valid, its enclosing clause is not negated or hedged
 *   (including standalone `"kal"` and `"?"`), and it does not conflict with another answer.
 * - Negated, hedged, and conflicting grounded proposals are routed to `unresolved` (never guessed).
 * - Every remaining non-filler sentence/newline segment not covered by deterministic matches or
 *   accepted AI quote spans is emitted in `unused` ("New from client").
 */
export function verifyReplyProposals(
  maskedReply: string,
  activeQuestions: Question[],
  deterministicResult: ParseResult,
  proposals: readonly ReplyProposal[],
): VerifiedReplyResult {
  if (proposals.length === 0) {
    return {
      answers: [...deterministicResult.answers],
      unresolved: [...deterministicResult.unresolved],
      unused: deterministicResult.unused.filter(
        (part) => !isGreetingOrFillerText(part),
      ),
      rejected: [],
      accepted: [],
    };
  }

  const clauses = splitClauses(maskedReply);
  const rejected: RejectedProposal[] = [];

  const detByQuestion = new Map<number, ParsedAnswer>();
  for (const answer of deterministicResult.answers) {
    detByQuestion.set(answer.questionNumber, answer);
  }

  const detConflictedQuestions = new Set<number>();
  for (const item of deterministicResult.unresolved) {
    if (item.reason.includes("conflicting")) {
      const qNum = extractLeadingQuestionNumber(item.token);
      if (qNum !== null) {
        detConflictedQuestions.add(qNum);
      }
    }
  }

  const aiCandidatesByQuestion = new Map<number, AiCandidate[]>();
  const aiQuestionOrder: number[] = [];

  for (const proposal of proposals) {
    if (
      !Number.isInteger(proposal.questionNumber) ||
      proposal.questionNumber < 1 ||
      proposal.questionNumber > activeQuestions.length
    ) {
      rejected.push({ proposal, reason: "question number out of range" });
      continue;
    }

    const question = activeQuestions[proposal.questionNumber - 1];
    let letter = "";
    let optionLabel = "";
    let normalizedKey = "";

    if (question.options.length > 0) {
      const candidateLetter = proposal.option.trim().toLowerCase();
      const matchedOption = question.options.find(
        (opt) => opt.letter.toLowerCase() === candidateLetter,
      );
      if (!matchedOption) {
        rejected.push({ proposal, reason: "no such option" });
        continue;
      }
      letter = candidateLetter;
      optionLabel = matchedOption.label;
      normalizedKey = candidateLetter;
    } else {
      if (proposal.option.trim() !== "") {
        rejected.push({
          proposal,
          reason: "unexpected option for open-ended question",
        });
        continue;
      }
      if (isPlaceholderOnlyQuote(proposal.value)) {
        rejected.push({ proposal, reason: "placeholder-only value" });
        continue;
      }
      optionLabel = proposal.value.trim();
      normalizedKey = normalise(optionLabel).text.trim();
    }

    if (!proposal.quote || !proposal.quote.trim()) {
      rejected.push({ proposal, reason: "empty quote" });
      continue;
    }
    if (isPlaceholderOnlyQuote(proposal.quote)) {
      rejected.push({ proposal, reason: "placeholder-only quote" });
      continue;
    }

    const grounded = findInOriginal(maskedReply, proposal.quote);
    if (!grounded) {
      rejected.push({ proposal, reason: "ungrounded quote" });
      continue;
    }

    const groundedSlice = maskedReply.slice(
      grounded.span.start,
      grounded.span.end,
    );
    if (isPlaceholderOnlyQuote(groundedSlice)) {
      rejected.push({ proposal, reason: "placeholder-only quote" });
      continue;
    }

    const exactMatches = findAllExactInOriginal(maskedReply, proposal.quote);
    if (
      !grounded.snapped &&
      exactMatches.length === 0 &&
      /^[a-z0-9]{1,2}$/i.test(proposal.quote.trim())
    ) {
      rejected.push({ proposal, reason: "ungrounded quote" });
      continue;
    }

    const spansToInspect =
      exactMatches.length > 0 ? exactMatches : [grounded.span];
    const inspection = inspectSpansInReply(
      maskedReply,
      clauses,
      spansToInspect,
      optionLabel,
    );

    const bucket = aiCandidatesByQuestion.get(proposal.questionNumber) ?? [];
    if (!aiCandidatesByQuestion.has(proposal.questionNumber)) {
      aiQuestionOrder.push(proposal.questionNumber);
    }

    if (inspection.status === "negated") {
      bucket.push({
        kind: "negated",
        proposal,
        token: groundedSlice,
        span: grounded.span,
      });
      aiCandidatesByQuestion.set(proposal.questionNumber, bucket);
      continue;
    }

    if (inspection.status === "hedged") {
      bucket.push({
        kind: "hedged",
        proposal,
        token: groundedSlice,
        hedge: inspection.hedge,
        span: grounded.span,
      });
      aiCandidatesByQuestion.set(proposal.questionNumber, bucket);
      continue;
    }

    if (
      question.options.length === 0 &&
      (!isConcreteFreeTextAnswer(question.decision, optionLabel) ||
        !isConcreteFreeTextAnswer(question.decision, groundedSlice))
    ) {
      rejected.push({ proposal, reason: "no concrete date given" });
      continue;
    }

    if (detConflictedQuestions.has(proposal.questionNumber)) {
      bucket.push({
        kind: "conflict",
        proposal,
        token: groundedSlice,
        span: grounded.span,
      });
      aiCandidatesByQuestion.set(proposal.questionNumber, bucket);
      continue;
    }

    bucket.push({
      kind: "valid",
      proposal,
      answer: {
        questionNumber: proposal.questionNumber,
        letter,
        token: groundedSlice,
        optionLabel,
        decision: question.decision,
        quote: groundedSlice,
      },
      key: normalizedKey,
      span: grounded.span,
    });
    aiCandidatesByQuestion.set(proposal.questionNumber, bucket);
  }

  const acceptedAiAnswers: ParsedAnswer[] = [];
  const addedUnresolved: UnresolvedItem[] = [];
  const acceptedSpans: ReplyCoveredSpan[] = [];
  const accepted: AcceptedProposal[] = [];
  const answeredByAcceptedAi = new Set<number>();
  const conflictedDetQuestions = new Set<number>();
  let anyAiOutcome = false;

  for (const qNum of aiQuestionOrder) {
    const candidates = aiCandidatesByQuestion.get(qNum) ?? [];
    if (candidates.length === 0) {
      continue;
    }

    const detAnswer = detByQuestion.get(qNum);
    const validCandidates = candidates.filter(
      (c): c is Extract<AiCandidate, { kind: "valid" }> => c.kind === "valid",
    );
    const hasNegatedOrHedged = candidates.some(
      (c) => c.kind === "negated" || c.kind === "hedged",
    );
    const hasDetConflict = candidates.some((c) => c.kind === "conflict");

    const distinctKeys = new Set<string>();
    if (detAnswer) {
      distinctKeys.add(answerComparisonKey(detAnswer));
    }
    for (const candidate of validCandidates) {
      distinctKeys.add(candidate.key);
    }

    if (!hasDetConflict && !hasNegatedOrHedged && distinctKeys.size === 1) {
      if (detAnswer) {
        for (const candidate of validCandidates) {
          acceptedSpans.push(candidate.span);
          accepted.push({
            proposal: candidate.proposal,
            groundedQuote: candidate.answer.quote ?? candidate.answer.token,
          });
        }
        anyAiOutcome = true;
      } else if (validCandidates.length > 0) {
        acceptedAiAnswers.push(validCandidates[0].answer);
        answeredByAcceptedAi.add(qNum);
        for (const candidate of validCandidates) {
          acceptedSpans.push(candidate.span);
          accepted.push({
            proposal: candidate.proposal,
            groundedQuote: candidate.answer.quote ?? candidate.answer.token,
          });
        }
        anyAiOutcome = true;
      }
      continue;
    }

    if (hasDetConflict || distinctKeys.size > 1) {
      if (detAnswer) {
        conflictedDetQuestions.add(qNum);
        addedUnresolved.push({
          token: detAnswer.token,
          reason: "conflicting answers for same question",
        });
      }
      for (const candidate of candidates) {
        addedUnresolved.push(
          candidateToUnresolvedItem(
            candidate,
            "conflicting answers for same question",
          ),
        );
      }
      anyAiOutcome = true;
      continue;
    }

    if (detAnswer) {
      conflictedDetQuestions.add(qNum);
      addedUnresolved.push({
        token: detAnswer.token,
        reason: "conflicting or ambiguous answer for same question",
      });
    }
    for (const candidate of candidates) {
      addedUnresolved.push(
        candidateToUnresolvedItem(
          candidate,
          "conflicting or ambiguous answer for same question",
        ),
      );
    }
    anyAiOutcome = true;
  }

  const keptDetAnswers = deterministicResult.answers.filter(
    (a) => !conflictedDetQuestions.has(a.questionNumber),
  );
  const answers = [...keptDetAnswers, ...acceptedAiAnswers];

  // A bare number is dropped only when it names a question the AI answered ("For 4, milestones").
  // A number that counts something ("2 branches", "maybe 2 or 3") stays shown as still open.
  const bareNumbers = describeBareNumbers(maskedReply, activeQuestions);
  let bareIndex = 0;
  const baseUnresolved = deterministicResult.unresolved.filter((item) => {
    if (
      item.reason === "no answer found" &&
      (anyAiOutcome || answers.length > 0)
    ) {
      return false;
    }
    if (item.reason === "number with no letter") {
      const info = bareNumbers[bareIndex];
      bareIndex += 1;
      const qNum = extractLeadingQuestionNumber(item.token);
      if (
        qNum !== null &&
        answeredByAcceptedAi.has(qNum) &&
        info?.token === item.token &&
        info.isQuestionReference
      ) {
        return false;
      }
    }
    return true;
  });

  const unresolved = [...baseUnresolved, ...addedUnresolved];

  const deterministicSpans = findDeterministicCoveredSpans(
    maskedReply,
    activeQuestions,
  );
  const extraDetSpans: ReplyCoveredSpan[] = [];
  for (const detAnswer of keptDetAnswers) {
    const source = detAnswer.quote ?? detAnswer.token;
    if (source.length > 1) {
      const found = findInOriginal(maskedReply, source);
      if (found) {
        extraDetSpans.push(found.span);
      }
    }
  }

  const rawUnused =
    acceptedSpans.length === 0
      ? [...deterministicResult.unused]
      : findUnusedParts(maskedReply, [
          ...deterministicSpans,
          ...extraDetSpans,
          ...acceptedSpans,
        ]);
  const unused = rawUnused.filter((part) => !isGreetingOrFillerText(part));

  return {
    answers,
    unresolved,
    unused,
    rejected,
    accepted,
  };
}
