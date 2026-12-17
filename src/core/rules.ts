import * as chrono from "chrono-node";
import type { Span } from "./types";

/**
 * Common vague words and phrases clients use instead of concrete requirements.
 * Includes a few common Hindi-English (Hinglish) terms too.
 */
export const VAGUE_TERMS: string[] = [
  "as soon as possible",
  "something like",
  "user-friendly",
  "modern",
  "simple",
  "clean",
  "professional",
  "fast",
  "quick",
  "quickly",
  "asap",
  "soon",
  "urgent",
  "nice",
  "good",
  "great",
  "awesome",
  "beautiful",
  "attractive",
  "flexible",
  "easy",
  "minimal",
  "sleek",
  "premium",
  "elegant",
  "intuitive",
  "smooth",
  "appealing",
  "basic",
  "solid",
  "trustworthy",
  "distinctive",
  "memorable",
  "clear",
  "visually",
  "etc",
  // Hindi-English vague words
  "jaldi-se",
  "jaldi se",
  "jaldi",
  "achha",
  "accha",
  "mast",
  "sundar",
  "badhiya",
  "badiya",
  "thoda",
  "ekdum",
  "ekdam",
  "kuch aisa",
  "simple sa",
  "professional wala",
  "fatafat",
];

export type VagueHit = { term: string; span: Span };

/** Budget cues that communicate an open/low budget without a numeric amount. */
export function findHinglishBudgetCues(
  text: string,
): { text: string; span: Span }[] {
  const cues: { text: string; span: Span }[] = [];
  const regex = /\b(?:budget|kharcha)\s+(?:zyada|jyada)\s+nahi\b/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    cues.push({
      text: match[0],
      span: { start: match.index, end: match.index + match[0].length },
    });
  }
  return cues;
}

/** Phrases that say the client does NOT want something (checked before the value in English). */
export const NEGATION_CUES: string[] = [
  "anything but",
  "do not touch",
  "don't touch",
  "dont touch",
  "anything except",
  "no need for",
  "no need to",
  "no need",
  "don't need",
  "do not need",
  "dont need",
  "don't add",
  "do not add",
  "dont add",
  "won't need",
  "wont need",
  "won't add",
  "wont add",
  "isn't needed",
  "isnt needed",
  "isn't required",
  "isnt required",
  "not needed",
  "not required",
  "skip the",
  "skip",
  "remove",
  "drop",
  "exclude",
  "without",
  "no",
  "not",
  "don't",
  "never",
];

// Bare modal/contraction negation cues checked by `hasNegationBefore` (subject to
// `NON_EXCLUSION_NEGATION_PHRASES`), kept separate from `NEGATION_CUES` so
// `detectExclusions()` (outside `core2` scope) does not misread "can't wait" etc.
const EXTRA_VERIFIER_NEGATION_CUES: string[] = [
  "dont",
  "cant",
  "can't",
  "cannot",
  "wont",
  "won't",
  "isnt",
  "isn't",
];

/**
 * Hindi-English (Hinglish) negation cues.
 * Extension to the English rule: Hindi-English word order puts negation AFTER the value
 * (e.g. "online payment nahi chahiye"), so these cues apply anywhere in the same clause.
 */
export const HINDI_NEGATION_CUES: string[] = [
  "nahi chahiye",
  "nahin chahiye",
  "nai chahiye",
  "nahi chahie",
  "nahin chahie",
  "nai chahie",
  "zaroorat nahi",
  "zaroorat nahin",
  "zarurat nahi",
  "zarurat nahin",
  "mat banao",
  "mat karo",
  "mat rakhna",
  "mat rakho",
  "mat daalo",
  "nahi karna",
  "nahin karna",
  "chhod do",
  "hata do",
  "rehne do",
  "rahne do",
  "nahi",
  "nahin",
  "mat",
  "bina",
];

/**
 * Phrases that signal uncertainty or "maybe later".
 * Includes Hindi-English hedge cues as an extension to the English rule.
 */
export const HEDGE_CUES: string[] = [
  "maybe",
  "might",
  "if possible",
  "unless",
  "later",
  "optional",
  "depends on",
  "depends",
  "perhaps",
  "possibly",
  "probably",
  "around",
  "approx",
  "approximately",
  "roughly",
  "tentative",
  "i think",
  "i guess",
  "unsure",
  "not sure",
  "don't know",
  "do not know",
  "dont know",
  "don't remember",
  "dont remember",
  "can't say",
  "cant say",
  "can't tell",
  "cant tell",
  "can't decide",
  "cant decide",
  "can't confirm",
  "cant confirm",
  "won't know",
  "wont know",
  "isn't sure",
  "isnt sure",
  "isn't clear",
  "isnt clear",
  "isn't decided",
  "isnt decided",
  "isn't fixed",
  "isnt fixed",
  "isn't final",
  "isnt final",
  "isn't finalised",
  "isnt finalised",
  "isn't finalized",
  "isnt finalized",
  "isn't confirmed",
  "isnt confirmed",
  "not decided",
  "hopefully",
  "ideally",
  "could be",
  "if budget allows",
  "we'll see",
  "well see",
  // Hindi-English hedge cues (extension to the English rule)
  "shayad",
  "ho sakta hai",
  "dekhte hain",
  "dekhte hai",
  "baad mein",
  "baad me",
  "abhi nahi",
  "agar budget ho",
  "agar ho sake",
  "agar",
  "jab tak",
  "ho toh",
  "ho to",
  "pata nahi",
  "nahi pata",
  "kabhi",
  "lagbhag",
  "kareeb",
  "confirm nahi",
  "confirm nahin",
  "fix nahi",
  "fix nahin",
  "decide nahi",
  "decide nahin",
  "final nahi",
  "final nahin",
  "pakka nahi",
  "pakka nahin",
  "pata nahin",
  "nahin pata",
  "abhi nahin",
  "sure nahi",
  "sure nahin",
  "clear nahi",
  "clear nahin",
  "sochna padega",
  "sochna hoga",
  "dekhna padega",
  "soch ke batata",
  "soch ke bataunga",
  "soch ke batate",
  "dekh lenge",
  "dekha jayega",
  "no fixed",
  "no specific",
  "no exact",
  "no set",
];

/** Phrases that contain "no"/"not" but are NOT negating a feature or date. */
export const NEGATION_EXCEPTIONS: string[] = [
  "no later than",
  "not only",
  "no more than",
  "not later than",
  "no less than",
];

/**
 * Epistemic/idiomatic phrases that contain "no"/"not" but are NOT exclusions
 * (unlike `NEGATION_EXCEPTIONS`, `"not sure"` / `"don't know"` still count as hedges).
 */
export const NON_EXCLUSION_NEGATION_PHRASES: string[] = [
  "not sure",
  "don't know",
  "do not know",
  "don't remember",
  "can't say",
  "can't tell",
  "can't decide",
  "can't confirm",
  "won't know",
  "isn't sure",
  "isn't clear",
  "isn't decided",
  "isn't fixed",
  "isn't final",
  "isn't finalised",
  "isn't finalized",
  "isn't confirmed",
  "not decided",
  "not finalised",
  "not finalized",
  "not confirmed",
  "not fixed",
  "not clear",
  "can't wait",
  "no problem",
  "no problems",
  "no worries",
  "no worry",
  "no rush",
  "no hurry",
  "no limit",
  "no budget limit",
  "no page cap",
  "no time limit",
  "no cap",
  "no idea",
  "no clue",
  "no fixed",
  "no specific",
  "no exact",
  "no set",
  "no issue with",
  "no issues with",
  "no major issue",
  "no major issues",
  "no big issue",
  "no big issues",
  "no major problem",
  "no major problems",
  "no big problem",
  "no big problems",
  "no objection to",
  "no objections to",
  "no trouble",
  "no hassle",
  "no concern",
  "no concerns",
  "no doubt",
  "no doubts",
  "no hesitation",
  "no tension",
  "don't mind",
  "do not mind",
  "don't have a problem",
  "do not have a problem",
  "don't have any problem",
  "do not have any problem",
  "don't have an issue",
  "do not have an issue",
  "don't have any issue",
  "do not have any issue",
  "don't have issues",
  "do not have issues",
  "don't have a budget",
  "do not have a budget",
  "don't have any budget",
  "do not have any budget",
  "don't have a deadline",
  "do not have a deadline",
  "don't have any deadline",
  "do not have any deadline",
  "koi issue nahi",
  "koi issue nahin",
  "koi issues nahi",
  "koi issues nahin",
  "koi problem nahi",
  "koi problem nahin",
  "koi dikkat nahi",
  "koi dikkat nahin",
  "koi tension nahi",
  "koi tension nahin",
  "koi pareshani nahi",
  "koi pareshani nahin",
  "koi objection nahi",
  "koi objection nahin",
];

// Escape special regex characters in a literal phrase.
function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Convert curly quotes to straight quotes (1-to-1, so character indices stay identical).
function normaliseQuotes(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

// Build a case-insensitive whole-word/phrase regex for a term or cue.
function buildPhraseRegex(phrase: string, allowApostropheInWord: boolean): RegExp {
  let escaped = escapeRegex(normaliseQuotes(phrase)).replace(/\s+/g, "\\s+");
  if (allowApostropheInWord) {
    escaped = escaped.replace(/n't\b/gi, "n'?t");
  }
  const wordChar = allowApostropheInWord ? "[a-zA-Z0-9']" : "[a-zA-Z0-9]";
  return new RegExp(`(?<!${wordChar})${escaped}(?!${wordChar})`, "gi");
}

// Find all [start, end) spans where any phrase in `phrases` matches `text`.
function findPhraseSpans(
  text: string,
  phrases: string[],
  allowApostropheInWord: boolean,
): Span[] {
  const safeText = normaliseQuotes(text);
  const spans: Span[] = [];

  for (const phrase of phrases) {
    const regex = buildPhraseRegex(phrase, allowApostropheInWord);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(safeText)) !== null) {
      spans.push({ start: match.index, end: match.index + match[0].length });
    }
  }

  return spans;
}

function spansOverlap(a: Span, b: Span): boolean {
  return a.start < b.end && a.end > b.start;
}

/**
 * Finds all vague terms in `text` (whole-word, case-insensitive, multi-word supported).
 * When two matches overlap (e.g. "as soon as possible" and "soon"), the longest wins.
 * Returned hits use ORIGINAL text spans and are sorted by `span.start`.
 */
export function findVagueTerms(text: string): VagueHit[] {
  const candidates: (VagueHit & { length: number })[] = [];

  for (const term of VAGUE_TERMS) {
    const regex = buildPhraseRegex(term, false);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      candidates.push({
        term,
        span: { start, end },
        length: end - start,
      });
    }
  }

  // Pick longest matches first so "as soon as possible" beats "soon".
  candidates.sort((a, b) => b.length - a.length || a.span.start - b.span.start);

  const chosen: VagueHit[] = [];
  for (const candidate of candidates) {
    const overlapsChosen = chosen.some((hit) =>
      spansOverlap(hit.span, candidate.span),
    );
    if (!overlapsChosen) {
      chosen.push({ term: candidate.term, span: candidate.span });
    }
  }

  chosen.sort((a, b) => a.span.start - b.span.start);
  return chosen;
}

/**
 * Splits `text` into clauses on . , ; ! ? newlines and contrastive conjunctions
 * ("but", "lekin", "magar", and Hinglish "par" right after a finished verb).
 * Trims surrounding whitespace from each span and drops empty clauses.
 */
export function splitClauses(text: string): Span[] {
  const delimiterRegex =
    /(?:(?<!\d)[.,]|[.,](?!\d)|[;!?\r\n])+|\b(?:but|lekin|magar)\b|(?<=\b(?:chahiye|hai|hain|karna)\s+)par\b/gi;
  const clauses: Span[] = [];
  let cursor = 0;

  const pushTrimmed = (rawStart: number, rawEnd: number) => {
    let start = rawStart;
    let end = rawEnd;
    while (start < end && /\s/.test(text[start])) {
      start += 1;
    }
    while (end > start && /\s/.test(text[end - 1])) {
      end -= 1;
    }
    if (start < end) {
      clauses.push({ start, end });
    }
  };

  let match: RegExpExecArray | null;
  while ((match = delimiterRegex.exec(text)) !== null) {
    pushTrimmed(cursor, match.index);
    cursor = match.index + match[0].length;
  }
  pushTrimmed(cursor, text.length);

  return clauses;
}

const SHIFT_CLAUSE_VERBS =
  "add|include|keep|build|create|make|want|need|require|give|put|show|display|enable|support|use|have|chahiye";

const NEGATABLE_VERBS_REGEX = new RegExp(
  `\\b(?:${SHIFT_CLAUSE_VERBS}|design|develop|write|install|integrate|connect|set|setup|buy|get|send|upload|offer|allow|accept)\\b$`,
  "i",
);

const POSITIVE_SHIFT_BOUNDARY_REGEX = new RegExp(
  `\\b(?:and|aur|instead|rather)\\b|\\bjust\\b(?=\\s+(?:${SHIFT_CLAUSE_VERBS})\\b)`,
  "gi",
);

const POSITIVE_SHIFT_VERB_REGEX = new RegExp(
  `\\b(?:${SHIFT_CLAUSE_VERBS})\\b(?!-)`,
  "i",
);

function hasPositiveShiftBetween(
  between: string,
  clauseUpToCueEnd: string,
): boolean {
  POSITIVE_SHIFT_BOUNDARY_REGEX.lastIndex = 0;
  let lastMatch: RegExpExecArray | null = null;
  let match: RegExpExecArray | null;
  while ((match = POSITIVE_SHIFT_BOUNDARY_REGEX.exec(between)) !== null) {
    lastMatch = match;
  }
  if (!lastMatch) {
    return false;
  }
  const beforeConj = between.slice(0, lastMatch.index).trim();
  if (!beforeConj) {
    return false;
  }
  if (/\bto\s+[a-z']+$/i.test(beforeConj)) {
    return false;
  }
  if (/\bto\s*$/i.test(clauseUpToCueEnd) && /^[a-z']+$/i.test(beforeConj)) {
    return false;
  }
  if (NEGATABLE_VERBS_REGEX.test(beforeConj)) {
    return false;
  }
  if (
    /\b(?:don't|do\s+not|dont|won't|wont|can't|cant|cannot|never)\s*$/i.test(
      clauseUpToCueEnd,
    ) &&
    /^[a-z']+$/i.test(beforeConj)
  ) {
    return false;
  }
  return POSITIVE_SHIFT_VERB_REGEX.test(between.slice(lastMatch.index));
}

const NON_MODIFIER_HEAD_WORDS = new Set([
  "a",
  "an",
  "the",
  "any",
  "no",
  "not",
  "only",
  "just",
  "also",
  "really",
  "even",
  "worry",
  "bother",
  "concern",
  "care",
  "think",
  "ask",
  "wait",
  "look",
  "looking",
  "go",
  "opt",
  "pay",
  "sure",
  "ready",
  "interested",
  "open",
  "keen",
  "happy",
  "good",
  "need",
  "plan",
  "plans",
  "reason",
  "use",
  "point",
  "sense",
  "chance",
  "budget",
  "time",
  "room",
  "space",
  "support",
  "option",
  "options",
  "way",
  "idea",
  "clue",
  "doubt",
  "issue",
  "issues",
  "problem",
  "problems",
]);

const PREPOSITIONAL_MODIFIER_REGEX =
  /(?:([a-z']+)\s+)?([a-z0-9']+)\s+(on|in|at|to|for|of|with|from|into|onto|upon|under|over|about|near|by)\s+((?:the|a|an|our|my|your|this|that|each|every)\s+)?$/i;

/** Words that mark the head before the preposition as a verb ("to rely on", "don't switch to"). */
const VERB_MARKER_WORDS = new Set([
  "to",
  "not",
  "don't",
  "dont",
  "won't",
  "wont",
  "can't",
  "cant",
  "never",
]);

/**
 * Returns true when the text right before a target word ends in a distinct noun
 * plus preposition (e.g. "comments on the " before "blog"), meaning the target is
 * a prepositional modifier rather than the direct object/subject of the clause.
 * A verb head ("rely on a", "switch to a") or a bare "in <noun>" naming a language
 * or format ("content in Hindi") does not count.
 */
export function isPrepositionalTarget(textBeforeTarget: string): boolean {
  const match = PREPOSITIONAL_MODIFIER_REGEX.exec(
    normaliseQuotes(textBeforeTarget),
  );
  if (!match) {
    return false;
  }
  const [, before, head, preposition, determiner] = match;
  if (before && VERB_MARKER_WORDS.has(before.toLowerCase())) {
    return false;
  }
  if (preposition.toLowerCase() === "in" && !determiner) {
    return false;
  }
  return !NON_MODIFIER_HEAD_WORDS.has(head.toLowerCase());
}

/**
 * Returns true if a negation cue appears before `valueIndexInClause` in `clause`
 * and that cue is NOT part of a `NEGATION_EXCEPTIONS` phrase (like "no later than"),
 * does not precede a positive inclusion shift ("Skip the blog and add a gallery"),
 * and does not target a prepositional modifier of an earlier noun ("no need for comments on the blog").
 */
export function hasNegationBefore(
  clause: string,
  valueIndexInClause: number,
): boolean {
  const safeClause = normaliseQuotes(clause);
  const exceptionSpans = [
    ...findPhraseSpans(clause, NEGATION_EXCEPTIONS, true),
    ...findPhraseSpans(clause, NON_EXCLUSION_NEGATION_PHRASES, true),
  ];
  const negationSpans = findPhraseSpans(
    clause,
    [...NEGATION_CUES, ...EXTRA_VERIFIER_NEGATION_CUES],
    true,
  );

  for (const cueSpan of negationSpans) {
    if (cueSpan.end > valueIndexInClause) {
      continue;
    }
    const insideException = exceptionSpans.some((exSpan) =>
      spansOverlap(cueSpan, exSpan),
    );
    if (insideException) {
      continue;
    }
    const between = safeClause.slice(cueSpan.end, valueIndexInClause);
    const clauseUpToCueEnd = safeClause.slice(0, cueSpan.end);
    if (
      hasPositiveShiftBetween(between, clauseUpToCueEnd) ||
      isPrepositionalTarget(between)
    ) {
      continue;
    }
    return true;
  }

  return false;
}

/**
 * Returns true if a trailing English exclusion ("not needed" / "not required")
 * directly follows `valueEndInClause` within `clause`, unless the value sits
 * inside a prepositional modifier of an earlier noun ("comments on the blog are not needed").
 */
export function hasTrailingNegation(
  clause: string,
  valueEndInClause: number,
  valueStartInClause?: number,
): boolean {
  const safeClause = normaliseQuotes(clause);
  if (
    valueStartInClause !== undefined &&
    isPrepositionalTarget(safeClause.slice(0, valueStartInClause))
  ) {
    return false;
  }
  const safeAfter = safeClause.slice(valueEndInClause);
  return /^(?:[ \t]+(?:is|are|was|were|be|also|really|actually))*(?:[ \t]*[:\-\u2013\u2014(][ \t]*|[ \t]+)(?:not|isn't|isnt|aren't|arent|wasn't|wasnt|weren't|werent)[ \t]+(?:really[ \t]+)?(?:needed|required)(?![a-zA-Z0-9'])/i.test(
    safeAfter,
  );
}

/** Phrases where bare "nahi"/"nahin" signals uncertainty/deferral rather than exclusion. */
const HINDI_NON_EXCLUSION_NAHI_PHRASES: string[] = [
  "pata nahi",
  "pata nahin",
  "nahi pata",
  "nahin pata",
  "abhi nahi",
  "abhi nahin",
  "pakka nahi",
  "pakka nahin",
];

const HINDI_COPULA_OR_KNOW_REGEX =
  /^(?:hai|hain|ho|hoga|hogi|honge|tha|thi|the|hua|hui|hue|pata|malum|maloom)\b/i;

const HINDI_BEFORE_UNDECIDED_REGEX =
  /(?:^|\s)(?:pata|malum|maloom|abhi|decide|decided|final|finalised|finalized|confirm|confirmed|fixed|fix|clear|sure|pakka)$/i;

const HINDI_SUBCLAUSE_BOUNDARY_REGEX =
  /\b(?:aur|ke\s+liye|lekin|magar|but)\b|(?<=\b(?:chahiye|hai|hain|karna)\s+)par\b/gi;

/**
 * Extension to the English `hasNegationBefore` rule for Hindi-English (Hinglish) clauses.
 * Because Hindi-English word order puts negation AFTER the value (e.g. "online payment nahi chahiye"),
 * any `HINDI_NEGATION_CUES` match anywhere in `clause` counts (ignoring `NEGATION_EXCEPTIONS`,
 * epistemic/copula/deferred phrases when only bare "nahi"/"nahin" matched, sub-clause boundaries
 * like "aur" / "ke liye" separating the value from the cue, and any match overlapping
 * `valueSpanInClause` so a value like "zyada nahi" is not self-negated).
 */
export function hasHindiNegation(
  clause: string,
  valueSpanInClause?: Span,
): boolean {
  const exceptionSpans = [
    ...findPhraseSpans(clause, NEGATION_EXCEPTIONS, true),
    ...findPhraseSpans(clause, NON_EXCLUSION_NEGATION_PHRASES, true),
  ];
  const nonExclusionNahiSpans = findPhraseSpans(
    clause,
    HINDI_NON_EXCLUSION_NAHI_PHRASES,
    true,
  );
  const safeClause = normaliseQuotes(clause);
  const sortedCues = [...HINDI_NEGATION_CUES].sort(
    (a, b) => b.length - a.length,
  );

  // Pick longest-first non-overlapping cue spans so "nahi chahiye" beats bare "nahi" inside "abhi nahi chahiye".
  const matchedCues: { cue: string; span: Span }[] = [];
  for (const cue of sortedCues) {
    const regex = buildPhraseRegex(cue, true);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(safeClause)) !== null) {
      const span = { start: match.index, end: match.index + match[0].length };
      if (!matchedCues.some((m) => spansOverlap(m.span, span))) {
        matchedCues.push({ cue, span });
      }
    }
  }

  return matchedCues.some(({ cue, span: cueSpan }) => {
    if (exceptionSpans.some((exSpan) => spansOverlap(cueSpan, exSpan))) {
      return false;
    }
    if (cue === "nahi" || cue === "nahin") {
      if (nonExclusionNahiSpans.some((nonEx) => spansOverlap(cueSpan, nonEx))) {
        return false;
      }
      const after = safeClause.slice(cueSpan.end).trim();
      const before = safeClause
        .slice(0, cueSpan.start)
        .replace(/[\s:;\-–—,"'(]+$/, "");
      if (
        HINDI_COPULA_OR_KNOW_REGEX.test(after) ||
        HINDI_BEFORE_UNDECIDED_REGEX.test(before)
      ) {
        return false;
      }
    }
    if (valueSpanInClause) {
      if (spansOverlap(cueSpan, valueSpanInClause)) {
        return false;
      }
      if (cue === "bina") {
        const beforeCue = safeClause.slice(0, cueSpan.start);
        if (
          /\bke\s*$/i.test(beforeCue) &&
          valueSpanInClause.start >= cueSpan.end
        ) {
          return false;
        }
        if (
          valueSpanInClause.start >= cueSpan.end &&
          /\bke\b/i.test(
            safeClause.slice(cueSpan.end, valueSpanInClause.start),
          )
        ) {
          return false;
        }
      }
      const [betweenStart, betweenEnd] =
        cueSpan.start >= valueSpanInClause.end
          ? [valueSpanInClause.end, cueSpan.start]
          : [cueSpan.end, valueSpanInClause.start];
      HINDI_SUBCLAUSE_BOUNDARY_REGEX.lastIndex = 0;
      let boundaryMatch: RegExpExecArray | null;
      while ((boundaryMatch = HINDI_SUBCLAUSE_BOUNDARY_REGEX.exec(safeClause)) !== null) {
        if (boundaryMatch.index >= betweenStart && boundaryMatch.index < betweenEnd) {
          return false;
        }
      }
    }
    return true;
  });
}

/** Hedge cues that make an answer conditional; preferred when naming the hedge. */
const CONDITIONAL_HEDGE_CUES = new Set([
  "agar budget ho",
  "agar ho sake",
  "agar",
  "jab tak",
  "ho toh",
  "ho to",
  "depends on",
  "unless",
]);

/**
 * Returns the first hedge cue matching `clause` (whole-word/phrase, case-insensitive),
 * preferring conditional cues, then longer cues,
 * ignoring matches that fall inside a `NEGATION_EXCEPTIONS` phrase (like "later" in "no later than"),
 * or `null` if none matched.
 */
export function findHedgeMatch(clause: string): string | null {
  const exceptionSpans = findPhraseSpans(clause, NEGATION_EXCEPTIONS, true);
  const safeClause = normaliseQuotes(clause);
  // Conditional cues ("agar", "jab tak", "unless", ...) are reported first: they
  // make the whole answer conditional, so they name the hedge more precisely
  // than a negation-style cue elsewhere in the clause ("final nahi").
  const sortedHedges = [...HEDGE_CUES].sort(
    (a, b) =>
      Number(CONDITIONAL_HEDGE_CUES.has(b)) - Number(CONDITIONAL_HEDGE_CUES.has(a)) ||
      b.length - a.length,
  );

  for (const cue of sortedHedges) {
    const regex = buildPhraseRegex(cue, true);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(safeClause)) !== null) {
      const hedgeSpan = { start: match.index, end: match.index + match[0].length };
      if (!exceptionSpans.some((exSpan) => spansOverlap(hedgeSpan, exSpan))) {
        return cue;
      }
    }
  }

  return null;
}

/**
 * Returns true if any hedge cue appears in `clause` (whole-word/phrase, case-insensitive),
 * ignoring matches that fall inside a `NEGATION_EXCEPTIONS` phrase (like "later" in "no later than").
 */
export function hasHedge(clause: string): boolean {
  return findHedgeMatch(clause) !== null;
}

/**
 * Extracts date mentions using chrono-node plus unambiguous Hindi-English cues:
 * - "aaj" -> today (relative to `now`)
 * - "kal tak" -> tomorrow (+1 day; explicit tak makes it future-facing)
 * - "parso tak" / "parso" -> day after tomorrow (+2 days relative to `now`)
 * - "agle hafte" -> next week (+7 days relative to `now`)
 * - "agle mahine" -> next month (+1 month clamped to month-end relative to `now`)
 * - "kal" is deliberately ignored because it can mean either yesterday or tomorrow.
 */
export function findDates(
  text: string,
  now: Date = new Date(),
): { text: string; span: Span; day: number; month: number }[] {
  const results: { text: string; span: Span; day: number; month: number }[] =
    [];

  // 1. Standard English dates parsed by chrono-node.
  const parsed = chrono.parse(text, now);
  for (const item of parsed) {
    const date = item.start.date();
    results.push({
      text: item.text,
      span: { start: item.index, end: item.index + item.text.length },
      day: date.getDate(),
      month: date.getMonth() + 1,
    });
  }

  // 2. Unambiguous Hindi-English date expressions.
  const hindiRules: {
    regex: RegExp;
    offsetDays?: number;
    offsetMonths?: number;
  }[] = [
    { regex: /(?<![a-zA-Z0-9])aaj(?![a-zA-Z0-9])/gi, offsetDays: 0 },
    { regex: /(?<![a-zA-Z0-9])kal\s+tak(?![a-zA-Z0-9])/gi, offsetDays: 1 },
    { regex: /(?<![a-zA-Z0-9])parso\s+tak(?![a-zA-Z0-9])/gi, offsetDays: 2 },
    { regex: /(?<![a-zA-Z0-9])parso(?![a-zA-Z0-9])/gi, offsetDays: 2 },
    {
      regex: /(?<![a-zA-Z0-9])agle\s+hafte(?![a-zA-Z0-9])/gi,
      offsetDays: 7,
    },
    {
      regex: /(?<![a-zA-Z0-9])agle\s+mahine(?![a-zA-Z0-9])/gi,
      offsetMonths: 1,
    },
  ];

  for (const rule of hindiRules) {
    let match: RegExpExecArray | null;
    while ((match = rule.regex.exec(text)) !== null) {
      const span: Span = {
        start: match.index,
        end: match.index + match[0].length,
      };
      const overlapsExisting = results.some((r) => spansOverlap(r.span, span));
      if (overlapsExisting) {
        continue;
      }

      let targetDate: Date;
      if (rule.offsetMonths !== undefined) {
        targetDate = new Date(
          now.getFullYear(),
          now.getMonth() + rule.offsetMonths,
          1,
        );
        const daysInTargetMonth = new Date(
          targetDate.getFullYear(),
          targetDate.getMonth() + 1,
          0,
        ).getDate();
        targetDate.setDate(Math.min(now.getDate(), daysInTargetMonth));
      } else {
        targetDate = new Date(now);
        targetDate.setDate(targetDate.getDate() + (rule.offsetDays ?? 0));
      }

      results.push({
        text: match[0],
        span,
        day: targetDate.getDate(),
        month: targetDate.getMonth() + 1,
      });
    }
  }

  results.sort((a, b) => a.span.start - b.span.start);
  return results;
}
