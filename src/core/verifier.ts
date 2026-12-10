import * as chrono from "chrono-node";
import type { Span } from "./types";
import { normalise, findInOriginal } from "./normalise";
import {
  findVagueTerms,
  splitClauses,
  hasNegationBefore,
  hasHindiNegation,
  hasHedge,
  NEGATION_EXCEPTIONS,
} from "./rules";

export type Decision =
  | "deliverable"
  | "pages"
  | "features"
  | "content_provider"
  | "deadline"
  | "budget"
  | "revisions"
  | "hosting_domain"
  | "maintenance"
  | "payment_terms"
  | "design_style"
  | "platform"
  | "other";

export type AiPoint = {
  decision: Decision;
  value: string;
  suggested_label: "confirmed" | "unclear";
  quotes: string[];
  note?: string;
};

export type Label = "confirmed" | "unclear";
export type SubLabel = "excluded" | "hedged" | "conflict";

export type VerifiedPoint = {
  id: string;
  decision: Decision;
  value: string;
  label: Label;
  subLabel?: SubLabel;
  reason?: string;
  quotes: string[];
  spans: Span[];
  snapped: boolean;
};

export type VerifyResult = {
  points: VerifiedPoint[];
  dropped: { point: AiPoint; reason: string }[];
};

// Stopwords dropped when comparing content words between a value and its quoted spans.
const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "my",
  "our",
  "your",
  "for",
  "of",
  "to",
  "with",
  "and",
  "we",
  "i",
]);

// Decisions that represent a single factual answer; two differing confirmed values conflict.
const SINGLE_VALUE_DECISIONS: ReadonlySet<Decision> = new Set([
  "deadline",
  "budget",
  "pages",
  "revisions",
  "content_provider",
  "hosting_domain",
  "payment_terms",
  "design_style",
]);

// Fixed leap-year reference date so relative dates ("Friday") and "29 Feb" parse consistently.
const CHRONO_REF_DATE = new Date(2024, 0, 1);

function extractNumbers(normText: string): string[] {
  const withoutThousandsCommas = normText.replace(/(?<=\d),(?=\d)/g, "");
  return withoutThousandsCommas.match(/\d+/g) ?? [];
}

function hasDigit(text: string): boolean {
  return /\d/.test(normalise(text).text);
}

// Light plural tolerance: "cakes" ~ "cake", "bakeries" ~ "bakery".
function stemLightPlural(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) {
    return word.slice(0, -1);
  }
  return word;
}

function extractContentWords(text: string): string[] {
  const norm = normalise(text).text
    .replace(/(?<=\d),(?=\d)/g, "")
    .replace(/'s(?![a-z0-9])/g, "");
  const tokens = norm.match(/[a-z0-9]+/g) ?? [];
  return tokens.filter((token) => !STOPWORDS.has(token));
}

function getParsedDayMonth(item: chrono.ParsedResult): {
  day: number;
  month: number;
} {
  const date = item.start.date();
  return {
    day: item.start.get("day") ?? date.getDate(),
    month: item.start.get("month") ?? date.getMonth() + 1,
  };
}

/**
 * Checks whether `value` is actually supported by `spanText`:
 * - For `deadline`, compares day and month via chrono-node (falling back to text if unparseable).
 * - If the normalised value contains digits, every number in `value` must appear as a number in `spanText`.
 * - Otherwise (and after the number check), every non-stopword content word in `value`
 *   must appear in `spanText` with light plural tolerance.
 */
export function valueInSpans(
  value: string,
  spanText: string,
  decision: Decision,
): boolean {
  if (decision === "deadline") {
    const valueDates = chrono.parse(value, CHRONO_REF_DATE);
    if (valueDates.length > 0) {
      const spanDates = chrono.parse(spanText, CHRONO_REF_DATE);
      if (spanDates.length === 0) {
        return false;
      }
      return valueDates.every((vd) => {
        const target = getParsedDayMonth(vd);
        return spanDates.some((sd) => {
          const candidate = getParsedDayMonth(sd);
          return (
            candidate.day === target.day && candidate.month === target.month
          );
        });
      });
    }
  }

  const normValue = normalise(value).text;
  const normSpan = normalise(spanText).text;

  // Every number in the value must appear as a whole number in the span text.
  const valueNumbers = extractNumbers(normValue);
  if (valueNumbers.length > 0) {
    const spanNumberSet = new Set(extractNumbers(normSpan));
    for (const num of valueNumbers) {
      if (!spanNumberSet.has(num)) {
        return false;
      }
    }
  }

  // Every content word (after dropping stopwords and possessive 's) must appear in the span text.
  const valueWords = extractContentWords(value);
  if (valueWords.length === 0) {
    return false;
  }

  const spanWordSet = new Set<string>();
  for (const word of extractContentWords(spanText)) {
    spanWordSet.add(word);
    spanWordSet.add(stemLightPlural(word));
  }

  return valueWords.every(
    (word) =>
      spanWordSet.has(word) || spanWordSet.has(stemLightPlural(word)),
  );
}

// Strip NEGATION_EXCEPTIONS (like "no later than") before checking hasHedge,
// so the word "later" inside "no later than" does not falsely trigger hedging.
function stripNegationExceptions(clause: string): string {
  let cleaned = clause;
  for (const phrase of NEGATION_EXCEPTIONS) {
    const escaped = phrase
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\s+/g, "\\s+");
    const regex = new RegExp(
      `(?<![a-zA-Z0-9'])${escaped}(?![a-zA-Z0-9'])`,
      "gi",
    );
    cleaned = cleaned.replace(regex, " ");
  }
  return cleaned;
}

function findContainingClause(clauses: Span[], span: Span): Span | undefined {
  return (
    clauses.find((c) => c.start <= span.start && span.end <= c.end) ??
    clauses.find((c) => c.start < span.end && c.end > span.start)
  );
}

// Locate the value inside the clause (or fall back to the matched quote start) for negation checks.
function findTargetInClause(
  clause: Span,
  clauseText: string,
  firstSpan: Span,
  value: string,
): { index: number; exactSpan?: Span } {
  const spanOffsetInClause = Math.max(0, firstSpan.start - clause.start);
  const spanEndInClause = Math.min(
    clauseText.length,
    firstSpan.end - clause.start,
  );

  if (spanEndInClause > spanOffsetInClause) {
    const quoteSlice = clauseText.slice(spanOffsetInClause, spanEndInClause);
    const inQuote = findInOriginal(quoteSlice, value);
    if (inQuote) {
      const start = spanOffsetInClause + inQuote.span.start;
      const end = spanOffsetInClause + inQuote.span.end;
      return {
        index: start,
        ...(!inQuote.snapped ? { exactSpan: { start, end } } : {}),
      };
    }
  }

  const inClause = findInOriginal(clauseText, value);
  if (inClause) {
    return {
      index: inClause.span.start,
      ...(!inClause.snapped ? { exactSpan: inClause.span } : {}),
    };
  }

  return { index: spanOffsetInClause };
}

function markConflicts(points: VerifiedPoint[]): void {
  const byDecision = new Map<Decision, VerifiedPoint[]>();

  for (const point of points) {
    if (
      point.label !== "confirmed" ||
      point.subLabel === "excluded" ||
      !SINGLE_VALUE_DECISIONS.has(point.decision)
    ) {
      continue;
    }
    const group = byDecision.get(point.decision) ?? [];
    group.push(point);
    byDecision.set(point.decision, group);
  }

  for (const group of byDecision.values()) {
    if (group.length < 2) {
      continue;
    }
    const distinctValues = new Set(
      group.map((p) => normalise(p.value).text.trim()),
    );
    if (distinctValues.size > 1) {
      for (const point of group) {
        point.label = "unclear";
        point.subLabel = "conflict";
        point.reason = "two statements disagree";
      }
    }
  }
}

/**
 * Deterministic verifier for AI-extracted brief points.
 * Only this function may mark a point as `"confirmed"`, after checking that:
 * 1. At least one quote grounds to a span in the original request.
 * 2. The extracted value does not go beyond the quoted spans.
 * 3. The enclosing clause is checked for exclusions (`excluded`) and hedging (`hedged`).
 * 4. Budget values without digits and vague design styles are marked `unclear`.
 * 5. AI `"unclear"` suggestions are never upgraded to `"confirmed"`.
 * 6. Differing confirmed values for single-value decisions are flagged as `conflict`.
 */
export function verify(request: string, aiPoints: AiPoint[]): VerifyResult {
  const clauses = splitClauses(request);
  const points: VerifiedPoint[] = [];
  const dropped: { point: AiPoint; reason: string }[] = [];

  for (const point of aiPoints) {
    const spans: Span[] = [];
    const matchedQuotes: string[] = [];
    let snapped = false;

    for (const quote of point.quotes) {
      const found = findInOriginal(request, quote);
      if (found) {
        spans.push(found.span);
        matchedQuotes.push(quote);
        if (found.snapped) {
          snapped = true;
        }
      }
    }

    if (spans.length === 0) {
      dropped.push({ point, reason: "no evidence in the request" });
      continue;
    }

    const spansText = spans
      .map((span) => request.slice(span.start, span.end))
      .join(" ");

    let label: Label = "confirmed";
    let subLabel: SubLabel | undefined;
    let reason: string | undefined;

    if (!valueInSpans(point.value, spansText, point.decision)) {
      label = "unclear";
      reason = "value goes beyond the quote";
    } else {
      const firstSpan = spans[0];
      const clause = findContainingClause(clauses, firstSpan);

      if (clause) {
        const clauseText = request.slice(clause.start, clause.end);
        const target = findTargetInClause(
          clause,
          clauseText,
          firstSpan,
          point.value,
        );

        if (
          hasNegationBefore(clauseText, target.index) ||
          hasHindiNegation(clauseText, target.exactSpan)
        ) {
          // Excluded points stay excluded; do not apply hedged on top of a negation clause.
          subLabel = "excluded";
        } else if (hasHedge(stripNegationExceptions(clauseText))) {
          label = "unclear";
          subLabel = "hedged";
          reason = "hedged wording";
        }
      }

      // Check VAGUE_TERMS (via findVagueTerms) for design_style and digits for budget.
      if (label === "confirmed" && subLabel !== "excluded") {
        if (point.decision === "budget" && !hasDigit(point.value)) {
          label = "unclear";
          reason = "no amount given";
        } else if (
          point.decision === "design_style" &&
          findVagueTerms(spansText).length > 0
        ) {
          label = "unclear";
          reason = "vague style words";
        }
      }

      // AI "unclear" stays at most unclear, using its note as the reason.
      if (label === "confirmed" && point.suggested_label === "unclear") {
        label = "unclear";
        if (point.note) {
          reason = point.note;
        }
      }
    }

    points.push({
      id: `p${points.length + 1}`,
      decision: point.decision,
      value: point.value,
      label,
      ...(subLabel !== undefined ? { subLabel } : {}),
      ...(reason !== undefined ? { reason } : {}),
      quotes: matchedQuotes,
      spans,
      snapped,
    });
  }

  markConflicts(points);

  return { points, dropped };
}
