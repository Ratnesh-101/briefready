import type { Span } from "./types";
import {
  HINDI_NEGATION_CUES,
  NEGATION_CUES,
  NEGATION_EXCEPTIONS,
  splitClauses,
} from "./rules";
import type { AiPoint, Decision } from "./verifier";

const SORTED_ENGLISH_CUES: readonly string[] = [...NEGATION_CUES].sort(
  (a, b) => b.length - a.length,
);

const SORTED_HINDI_CUES: readonly string[] = [...HINDI_NEGATION_CUES].sort(
  (a, b) => b.length - a.length,
);

const PLATFORM_KEYWORD_REGEX = /\b(?:app|apps|mobile|android|ios|desktop)\b/i;

const GENERAL_NEGATORS = new Set(["not", "don't", "never"]);

const LEADING_INCLUSION_VERB_REGEX =
  /^(?:add|include|build|create|make|put|want|need|require|keep|use|show|display|enable|support)\s+(.+)$/i;

const LEADING_CONCERN_PHRASE_REGEX =
  /^(?:worry\s+about|bother\s+with|bother\s+about|concern\s+about)\s+(.+)$/i;

const NON_EXCLUSION_START_WORDS = new Set([
  "know",
  "think",
  "believe",
  "understand",
  "remember",
  "mind",
  "care",
  "mean",
  "feel",
  "expect",
  "guess",
  "wonder",
  "doubt",
  "have",
  "has",
  "had",
  "be",
  "been",
  "being",
  "is",
  "am",
  "are",
  "was",
  "were",
  "do",
  "does",
  "did",
  "can",
  "could",
  "will",
  "would",
  "should",
  "may",
  "might",
  "must",
  "sure",
  "certain",
  "clear",
  "decided",
  "finalized",
  "finalised",
  "confirmed",
  "ready",
  "available",
  "working",
  "possible",
  "urgent",
  "fixed",
  "enough",
  "much",
  "many",
  "very",
  "too",
  "so",
  "quite",
  "really",
  "just",
  "even",
  "yet",
  "still",
  "always",
  "often",
  "usually",
  "necessarily",
  "completely",
  "totally",
  "going",
  "able",
  "trying",
  "planning",
  "looking",
  "to",
  "for",
  "in",
  "on",
  "at",
  "with",
  "from",
  "by",
  "about",
  "as",
  "if",
  "when",
  "that",
  "how",
  "why",
  "what",
  "where",
]);

const NO_MODIFIER_PREFIX_REGEX =
  /^(?:fixed|specific|particular|exact|hard|strict)\s+/i;

const NO_TRAILING_BOUNDARY_REGEX =
  /\s+(?:if|when|unless|because|since|while|though|although|that|which|where|for|on|in|at|with|about|to|of|from|until|till|as|than)\b/i;

const NO_TRAILING_NOUN_DENYLIST = new Set([
  "limit",
  "limits",
  "cap",
  "caps",
  "rush",
  "problem",
  "problems",
  "worries",
  "worry",
  "hurry",
  "issue",
  "issues",
]);

const NO_PHRASE_EXCEPTIONS: readonly string[] = [
  "no problem",
  "no rush",
  "no hurry",
  "no worries",
  "no budget limit",
  "no limit",
];

const HINDI_COPULA_OR_KNOW_REGEX =
  /^(?:hai|hain|ho|hoga|hogi|honge|tha|thi|the|pata|malum|maloom)\b/i;

const HINDI_CLAUSE_BOUNDARY_REGEX = /\b(?:ke\s+liye|aur)\b/gi;

const PRONOUNS = new Set([
  "i",
  "me",
  "my",
  "mine",
  "myself",
  "we",
  "us",
  "our",
  "ours",
  "ourselves",
  "you",
  "your",
  "yours",
  "yourself",
  "yourselves",
  "he",
  "him",
  "his",
  "himself",
  "she",
  "her",
  "hers",
  "herself",
  "it",
  "its",
  "itself",
  "they",
  "them",
  "their",
  "theirs",
  "themselves",
  "this",
  "that",
  "these",
  "those",
  "who",
  "whom",
  "whose",
  "which",
  "what",
  "someone",
  "somebody",
  "something",
  "anyone",
  "anybody",
  "anything",
  "everyone",
  "everybody",
  "everything",
  "no one",
  "nobody",
  "nothing",
  "none",
  "all",
  "both",
  "each",
  "few",
  "many",
  "most",
  "other",
  "another",
  "some",
  "such",
  "mujhe",
  "mujhko",
  "hum",
  "hume",
  "humein",
  "aap",
  "tum",
  "woh",
  "wo",
  "yeh",
  "ye",
  "kuch",
  "koi",
  "sab",
  "ise",
  "isey",
  "isko",
  "iski",
  "iske",
  "iska",
  "usse",
  "usko",
  "uski",
  "uske",
  "uska",
]);

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "any",
  "and",
  "or",
  "but",
  "nor",
  "so",
  "yet",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "with",
  "by",
  "from",
  "as",
  "into",
  "like",
  "through",
  "after",
  "over",
  "between",
  "out",
  "against",
  "during",
  "without",
  "before",
  "under",
  "around",
  "among",
  "about",
  "is",
  "am",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "shall",
  "should",
  "can",
  "could",
  "may",
  "might",
  "must",
  "if",
  "then",
  "else",
  "when",
  "where",
  "why",
  "how",
  "than",
  "too",
  "very",
  "just",
  "only",
  "also",
  "even",
  "still",
  "here",
  "there",
  "now",
  "today",
  "tomorrow",
  "abhi",
  "yes",
  "no",
  "not",
  "ok",
  "okay",
  "hi",
  "hello",
  "hey",
  "please",
  "thanks",
  "thank",
]);

const NON_EXCLUSION_PHRASES = new Set([
  "problem",
  "problems",
  "rush",
  "hurry",
  "worries",
  "worry",
  "issue",
  "issues",
  "doubt",
  "idea",
  "clue",
  "thanks",
  "thank you",
  "offense",
  "offence",
  "way",
  "matter",
  "preference",
  "big deal",
  "fail",
  "delay",
  "hesitation",
  "baat",
  "tension",
  "fikar",
]);

type CueHit = {
  kind: "english" | "hindi";
  cue: string;
  span: Span;
};

function normaliseQuotes(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildCueRegex(phrase: string): RegExp {
  const escaped = escapeRegex(normaliseQuotes(phrase)).replace(/\s+/g, "\\s+");
  return new RegExp(`(?<![a-zA-Z0-9'])${escaped}(?![a-zA-Z0-9'])`, "gi");
}

function spansOverlap(a: Span, b: Span): boolean {
  return a.start < b.end && a.end > b.start;
}

function findExceptionSpans(clause: string): Span[] {
  const safe = normaliseQuotes(clause);
  const spans: Span[] = [];
  for (const exception of [...NEGATION_EXCEPTIONS, ...NO_PHRASE_EXCEPTIONS]) {
    const regex = buildCueRegex(exception);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(safe)) !== null) {
      spans.push({ start: match.index, end: match.index + match[0].length });
    }
  }
  return spans;
}

function findNonOverlappingCues(
  clause: string,
  phrases: readonly string[],
  kind: "english" | "hindi",
  blockedSpans: Span[],
): CueHit[] {
  const safe = normaliseQuotes(clause);
  const candidates: (CueHit & { length: number })[] = [];

  for (const cue of phrases) {
    const regex = buildCueRegex(cue);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(safe)) !== null) {
      const span = { start: match.index, end: match.index + match[0].length };
      if (blockedSpans.some((b) => spansOverlap(span, b))) {
        continue;
      }
      candidates.push({ kind, cue, span, length: span.end - span.start });
    }
  }

  candidates.sort((a, b) => b.length - a.length || a.span.start - b.span.start);

  const chosen: CueHit[] = [];
  for (const candidate of candidates) {
    if (!chosen.some((hit) => spansOverlap(hit.span, candidate.span))) {
      chosen.push({
        kind: candidate.kind,
        cue: candidate.cue,
        span: candidate.span,
      });
    }
  }

  chosen.sort((a, b) => a.span.start - b.span.start);
  return chosen;
}

function stripOuterPunctuation(text: string): string {
  return text
    .replace(/^[\s:;\-–—,"'(]+/, "")
    .replace(/[\s:;\-–—,"').!?]+$/, "");
}

function stripTrailingFiller(text: string, cueLower: string): string {
  const fillers = [
    "for now",
    "right now",
    "thank you",
    "thanks",
    "please",
    "at all",
    "either",
    "yet",
    "and",
    "or",
  ];
  if (cueLower === "no") {
    fillers.push("needed", "required");
  }

  let current = text;
  let changed = true;
  while (changed) {
    changed = false;
    current = stripOuterPunctuation(current);
    for (const filler of fillers) {
      const regex = new RegExp(
        `(?:^|\\s+)${escapeRegex(filler).replace(/\s+/g, "\\s+")}$`,
        "i",
      );
      if (regex.test(current)) {
        current = current.replace(regex, "");
        changed = true;
        break;
      }
    }
  }
  return stripOuterPunctuation(current);
}

function stripLeadingArticles(text: string): string {
  let current = stripOuterPunctuation(text);
  let changed = true;
  while (changed) {
    changed = false;
    const match = /^(?:a|an|the|our|my|any)\s+(.+)$/i.exec(current);
    if (match) {
      current = stripOuterPunctuation(match[1]);
      changed = true;
    }
  }
  return current;
}

function isInvalidExtractedPhrase(phrase: string): boolean {
  const trimmed = phrase.trim();
  if (trimmed.length <= 1) {
    return true;
  }

  const lower = trimmed.toLowerCase();
  if (
    PRONOUNS.has(lower) ||
    STOP_WORDS.has(lower) ||
    NON_EXCLUSION_PHRASES.has(lower)
  ) {
    return true;
  }

  const words = lower.match(/[a-z0-9']+/g) ?? [];
  if (words.length === 0) {
    return true;
  }

  return words.every((w) => PRONOUNS.has(w) || STOP_WORDS.has(w));
}

function cleanEnglishPhrase(raw: string, cueLower: string): string | null {
  let text = stripOuterPunctuation(raw);

  if (cueLower === "no need") {
    text = text.replace(/^(?:for|of|to)\s+/i, "");
  }

  if (
    cueLower === "no need to" ||
    cueLower === "don't need" ||
    cueLower === "do not need" ||
    GENERAL_NEGATORS.has(cueLower)
  ) {
    const concernMatch = LEADING_CONCERN_PHRASE_REGEX.exec(text);
    if (concernMatch) {
      text = concernMatch[1];
    }

    const verbMatch = LEADING_INCLUSION_VERB_REGEX.exec(text);
    if (verbMatch) {
      text = verbMatch[1];
    } else if (GENERAL_NEGATORS.has(cueLower)) {
      const firstWord = text.split(/\s+/)[0]?.toLowerCase() ?? "";
      if (NON_EXCLUSION_START_WORDS.has(firstWord)) {
        return null;
      }
    }
  }

  if (cueLower === "no") {
    if (NO_MODIFIER_PREFIX_REGEX.test(text)) {
      return null;
    }
    const firstWord = text.split(/\s+/)[0]?.toLowerCase() ?? "";
    if (NON_EXCLUSION_PHRASES.has(firstWord)) {
      return null;
    }
  }

  text = stripTrailingFiller(text, cueLower);
  text = stripLeadingArticles(text);
  text = stripTrailingFiller(text, cueLower);

  if (cueLower === "no") {
    const headPhrase = text.split(NO_TRAILING_BOUNDARY_REGEX)[0] ?? text;
    const headWords = headPhrase.toLowerCase().match(/[a-z0-9']+/g) ?? [];
    const firstHeadWord = headWords[0] ?? "";
    const lastHeadWord = headWords[headWords.length - 1] ?? "";
    if (
      headWords.length > 0 &&
      (NO_TRAILING_NOUN_DENYLIST.has(firstHeadWord) ||
        NO_TRAILING_NOUN_DENYLIST.has(lastHeadWord))
    ) {
      return null;
    }
  }

  return isInvalidExtractedPhrase(text) ? null : text;
}

function hasUnclosedOpenParen(prefix: string): boolean {
  let depth = 0;
  for (const ch of prefix) {
    if (ch === "(") depth += 1;
    else if (ch === ")" && depth > 0) depth -= 1;
  }
  return depth > 0;
}

function extractEnglishExclusion(
  clause: string,
  hit: CueHit,
  nextCueStart: number | undefined,
): string | null {
  const cueLower = hit.cue.toLowerCase();
  const limit = nextCueStart ?? clause.length;
  let rawAfter = clause.slice(hit.span.end, limit);

  if (hasUnclosedOpenParen(clause.slice(0, hit.span.start))) {
    const closeIdx = rawAfter.indexOf(")");
    if (closeIdx !== -1) {
      rawAfter = rawAfter.slice(0, closeIdx);
    }
  }

  const fromAfter = cleanEnglishPhrase(rawAfter, cueLower);
  if (fromAfter) {
    return fromAfter;
  }

  // Support trailing "not needed" / "not required" (e.g. "blog not needed").
  if (
    (cueLower === "not needed" || cueLower === "not required") &&
    stripTrailingFiller(rawAfter, cueLower).length === 0
  ) {
    let rawBefore = clause.slice(0, hit.span.start);
    rawBefore = rawBefore.replace(/\s+(?:is|are|was|were|be)\s*$/i, "");
    const cleanedBefore = stripLeadingArticles(
      stripTrailingFiller(rawBefore, cueLower),
    );
    if (!isInvalidExtractedPhrase(cleanedBefore)) {
      return cleanedBefore;
    }
  }

  return null;
}

function extractHindiExclusion(
  clause: string,
  hit: CueHit,
  prevBoundary: number,
  nextBoundary: number,
): string | null {
  const cueLower = hit.cue.toLowerCase();

  let rawBefore = clause.slice(prevBoundary, hit.span.start);

  // Ignore copula / epistemic / deferred Hindi negations like "Budget zyada nahi hai", "nahi pata",
  // "Budget pata nahi", or "Photos abhi nahi".
  if (cueLower === "nahi" || cueLower === "nahin") {
    const after = clause.slice(hit.span.end).trim();
    if (
      HINDI_COPULA_OR_KNOW_REGEX.test(after) ||
      /(?:^|\s)(?:pata|malum|maloom|abhi)$/i.test(stripOuterPunctuation(rawBefore))
    ) {
      return null;
    }
  }

  // Slice back to the latest "ke liye" or "aur" boundary inside the clause.
  HINDI_CLAUSE_BOUNDARY_REGEX.lastIndex = 0;
  let lastBoundaryEnd = 0;
  let match: RegExpExecArray | null;
  while ((match = HINDI_CLAUSE_BOUNDARY_REGEX.exec(rawBefore)) !== null) {
    lastBoundaryEnd = match.index + match[0].length;
  }
  if (lastBoundaryEnd > 0) {
    rawBefore = rawBefore.slice(lastBoundaryEnd);
  }

  rawBefore = stripOuterPunctuation(rawBefore);
  if (cueLower === "bina") {
    rawBefore = rawBefore.replace(/\s+ke$/i, "");
    if (!rawBefore) {
      const rawAfter = clause.slice(hit.span.end, nextBoundary);
      const binaAfterMatch = /^(.+?)\s+ke\b/i.exec(stripOuterPunctuation(rawAfter));
      if (binaAfterMatch) {
        const cleanedAfter = stripLeadingArticles(
          stripTrailingFiller(binaAfterMatch[1], cueLower),
        );
        return isInvalidExtractedPhrase(cleanedAfter) ? null : cleanedAfter;
      }
    }
  } else if (cueLower === "mat" || cueLower.startsWith("mat ")) {
    rawBefore = rawBefore.replace(
      /\s+(?:add|karo|karna|lagao|rakho|daalo|banao)$/i,
      "",
    );
  } else if (cueLower.includes("zaroorat") || cueLower.includes("zarurat")) {
    rawBefore = rawBefore
      .replace(/\s+(?:ki|ke|ka)(?:\s+koi)?$/i, "")
      .replace(/\s+koi$/i, "");
  } else if (cueLower === "nahi karna" || cueLower === "nahin karna") {
    rawBefore = rawBefore.replace(/\s+add$/i, "");
  } else if (cueLower === "chhod do") {
    rawBefore = rawBefore.replace(/\s+ko$/i, "");
  }

  const cleaned = stripLeadingArticles(stripTrailingFiller(rawBefore, cueLower));
  return isInvalidExtractedPhrase(cleaned) ? null : cleaned;
}

function classifyDecision(phrase: string): Decision {
  return PLATFORM_KEYWORD_REGEX.test(phrase) ? "platform" : "features";
}

/**
 * Rule-based safety net that detects explicit client exclusions (English and Hinglish)
 * directly from request clauses so missed AI points are still surfaced for verification.
 */
export function detectExclusions(request: string): AiPoint[] {
  const clauses = splitClauses(request);
  const results: AiPoint[] = [];

  for (const clauseSpan of clauses) {
    const clause = request.slice(clauseSpan.start, clauseSpan.end);
    const exceptionSpans = findExceptionSpans(clause);

    const englishHits = findNonOverlappingCues(
      clause,
      SORTED_ENGLISH_CUES,
      "english",
      exceptionSpans,
    );
    const hindiBlocked = [
      ...exceptionSpans,
      ...englishHits.map((h) => h.span),
    ];
    const hindiHits = findNonOverlappingCues(
      clause,
      SORTED_HINDI_CUES,
      "hindi",
      hindiBlocked,
    );

    const allHits = [...englishHits, ...hindiHits].sort(
      (a, b) => a.span.start - b.span.start,
    );

    for (let i = 0; i < allHits.length; i += 1) {
      const hit = allHits[i];
      const value =
        hit.kind === "english"
          ? extractEnglishExclusion(clause, hit, allHits[i + 1]?.span.start)
          : extractHindiExclusion(
              clause,
              hit,
              allHits[i - 1]?.span.end ?? 0,
              allHits[i + 1]?.span.start ?? clause.length,
            );

      if (!value) {
        continue;
      }

      results.push({
        decision: classifyDecision(value),
        value,
        suggested_label: "confirmed",
        quotes: [clause],
        note: "found by rules",
        source: "rules",
      });
    }
  }

  return results;
}
