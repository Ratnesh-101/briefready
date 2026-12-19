import * as chrono from "chrono-node";
import type { Span } from "./types";
import {
  normalise,
  findInOriginal,
  findAllExactInOriginal,
} from "./normalise";
import {
  findDates,
  findVagueTerms,
  splitClauses,
  hasNegationBefore,
  hasTrailingNegation,
  hasHindiNegation,
  hasHedge,
  isPrepositionalTarget,
  NEGATION_CUES,
  HINDI_NEGATION_CUES,
  NEGATION_EXCEPTIONS,
  NON_EXCLUSION_NEGATION_PHRASES,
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
  | "scope"
  | "platform"
  | "concept_count"
  | "usage_rights"
  | "other";

export type PointSource = "ai" | "rules";

export type AiPoint = {
  decision: Decision;
  value: string;
  suggested_label: "confirmed" | "unclear";
  quotes: string[];
  note?: string;
  source?: PointSource;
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
  source?: PointSource;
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
  "concept_count",
]);

// Filler/verb words in AI values that carry no content on their own and may be ignored
// when at least one other content word remains and all remaining words match.
const VALUE_FILLER_WORDS = new Set([
  "provides",
  "provide",
  "view",
  "see",
  "show",
  "have",
  "need",
  "want",
  "client",
  "customer",
]);

const LEADING_NEGATION_CUES: string[] = Array.from(
  new Set([
    ...NEGATION_CUES,
    ...HINDI_NEGATION_CUES,
    "no need of",
    "dont need",
    "do not",
    "dont",
  ]),
).sort((a, b) => b.length - a.length);

// Fixed leap-year reference date so relative dates ("Friday") and "29 Feb" parse consistently.
const CHRONO_REF_DATE = new Date(2024, 0, 1);

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractNumbers(normText: string): string[] {
  const withoutThousandsCommas = normText.replace(/(?<=\d),(?=\d)/g, "");
  return withoutThousandsCommas.match(/\d+(?:\.\d+)?/g) ?? [];
}

function extractCurrencies(text: string): Set<string> {
  const currencies = new Set<string>();
  const norm = normalise(text).text;
  if (/₹|(?<![a-z])(?:rs\.?|inr|rupees?)(?![a-z])/i.test(norm)) {
    currencies.add("inr");
  }
  if (/\$|(?<![a-z])(?:usd|dollars?)(?![a-z])/i.test(norm)) {
    currencies.add("usd");
  }
  if (/€|(?<![a-z])(?:eur|euros?)(?![a-z])/i.test(norm)) {
    currencies.add("eur");
  }
  if (/£|(?<![a-z])(?:gbp|pounds?)(?![a-z])/i.test(norm)) {
    currencies.add("gbp");
  }
  return currencies;
}

function extractBudgetCanonicalNumbers(text: string): number[] {
  const cleaned = normalise(text).text.replace(/(?<=\d),(?=\d)/g, "");
  const numbers: number[] = [];
  const regex =
    /(\d+(?:\.\d+)?)(?:\s*(k|hazaar|hazar|lakhs?|lacs?|crores?|cr))?(?![a-z0-9])/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    const base = Number.parseFloat(match[1]);
    if (!Number.isFinite(base)) {
      continue;
    }
    const mult = budgetUnitMultiplier(match[2]);
    numbers.push(base * mult);
  }
  return numbers.sort((a, b) => a - b);
}

const BUDGET_MULTIPLIER_WORDS = new Set([
  "k",
  "hazaar",
  "hazar",
  "lakh",
  "lakhs",
  "lac",
  "lacs",
  "crore",
  "crores",
  "cr",
]);

const BUDGET_CURRENCY_OR_CUE_REGEX =
  /₹|\$|€|£|(?<![a-z])(?:rs\.?|inr|usd|eur|gbp|k|lakhs?|lacs?|hazaar|hazar|crores?|cr)(?![a-z])|\b(?:rupees?|dollars?|euros?|pounds?|budget|cost|price|pricing|spend|spending|rate|fee|fees|quote|estimate|amount|pay|payment|afford|worth|kharcha|paisa|paise|per\s+month|per\s+project|per\s+page|per\s+hour)\b/i;

const NON_BUDGET_UNIT_AFTER_NUMBER_REGEX =
  /\b\d+(?:\.\d+)?\s+(?:pages?|products?|items?|users?|bakeries|bakery|shops?|stores?|sites?|websites?|apps?|days?|weeks?|months?|years?|hours?|minutes?|revisions?|rounds?|images?|photos?|videos?|reels?|posts?|screens?|sections?|tabs?|students?|clients?|people|members|branches?|locations?|cities|seats?|tables?|rooms?|courses?|batches?)\b/i;

function isConcreteBudget(
  value: string,
  spansText: string,
  clauseTexts: string[],
): boolean {
  if (!hasDigit(value)) {
    return false;
  }
    if (
      NON_BUDGET_UNIT_AFTER_NUMBER_REGEX.test(
        normalise(`${value} ${spansText}`).text,
      ) &&
    extractCurrencies(value).size === 0
  ) {
    return false;
  }
  const combined = [value, spansText, ...clauseTexts].join(" ");
  return BUDGET_CURRENCY_OR_CUE_REGEX.test(normalise(combined).text);
}

const DURATION_DEADLINE_REGEX =
  /\b\d+(?:\.\d+)?\s*(?:day|days|week|weeks|month|months|year|years|din|hafta|hafte|mahina|mahine)\b/i;

const RELATIVE_PERIOD_DEADLINE_REGEX =
  /\b(?:end\s+of\s+(?:the\s+)?(?:week|month|year)|(?:week|month|year)[- ]end)\b/i;

// Asks of the freelancer rather than requirements of the client's project. Checked against the
// whole sentence (commas included), so "Please share your approach, stack, timeline" matches.
// "native X speaker" only counts when it describes who does the work ("from a native English
// speaker", "you are a native speaker"), not the audience ("for native Spanish speakers").
const REQUEST_TO_FREELANCER_REGEX =
  /\b(?:share|send|suggest|recommend|propose|give|provide|tell\s+us|let\s+us\s+know|what(?:'s|\s+is))\s+(?:us\s+a\s+|us\s+|your\s+|a\s+|the\s+)?(?:[\w'-]+[\s,]+){0,4}?(?:timelines?|schedules?|estimates?|dates?|timeframes?|deadlines?|stacks?|portfolios?|approach|references?|sites?\s+you)\b|\b(?:is|are)\s+your\s+(?:choice|call|decision|pick)\b|\b(?:aap|tum)\s+(?:suggest|recommend|batao|bataiye|bata\s+do|share|bhejo|bhejiye)\b|\bsuggest\s+karo\b|\b(?:from|by|be|hire|need|want|looking\s+for|prefer|you(?:'re|\s+are))\s+(?:an?\s+)?native\s+\w+\s+speakers?\b/i;

const FREELANCER_ROLE_REGEX =
  /\b(?:(?:seasoned|experienced|senior|junior|skilled|expert|qualified|professional|full[- ]stack|ui\s*\/\s*ux|ux\s*\/\s*ui)\s+)?(?:(?:web|mobile|full[- ]stack)\s+)?(?:developer|designer|engineer|writer|freelancer|specialist|consultant|agency|artist|photographer|copywriter)\b/i;

const CLIENT_REQUIREMENT_CUE_REGEX =
  /\b(?:we|i|our|my|the\s+client|need|needs|want|wants|require|requires|chahiye|chahte|chahti|hume|mujhe|hum)\b/i;

const SECOND_PERSON_OR_ASK_REGEX =
  /\b(?:you|your|you're|youre|you'll|youll|you'd|youd|aap|tum|suggest|suggestions?|recommend(?:ation)?s?|propose|advise|advice)\b/i;

function isClientOwnedRole(value: string, sentence: string): boolean {
  const roleMatch = FREELANCER_ROLE_REGEX.exec(value);
  if (!roleMatch) {
    return false;
  }
  const isClientPossessive = (beforeRole: string): boolean =>
    /\b(?:my|our)\s+(?:[\w'-]+\s+){0,2}$/i.test(beforeRole);

  if (isClientPossessive(value.slice(0, roleMatch.index))) {
    return true;
  }
  const targetRole = roleMatch[0].trim().toLowerCase();
  const sentenceRoleRegex = new RegExp(FREELANCER_ROLE_REGEX.source, "gi");
  let match: RegExpExecArray | null;
  while ((match = sentenceRoleRegex.exec(sentence)) !== null) {
    const candidate = match[0].trim().toLowerCase();
    if (
      (candidate.includes(targetRole) || targetRole.includes(candidate)) &&
      isClientPossessive(sentence.slice(0, match.index))
    ) {
      return true;
    }
  }
  return false;
}

function isAskedOfFreelancer(
  request: string,
  spans: readonly Span[],
  value: string,
  clauses: readonly Span[],
): boolean {
  return spans.some((span) => {
    const slice = request.slice(span.start, span.end);
    const narrowed = findInOriginal(slice, value);
    const targetSpan: Span = narrowed
      ? {
          start: span.start + narrowed.span.start,
          end: span.start + narrowed.span.end,
        }
      : span;
    const sentence = sentenceAround(request, targetSpan);
    const sentenceStart =
      Math.max(
        request.lastIndexOf(".", targetSpan.start - 1),
        request.lastIndexOf("!", targetSpan.start - 1),
        request.lastIndexOf("?", targetSpan.start - 1),
        request.lastIndexOf(";", targetSpan.start - 1),
        request.lastIndexOf("\n", targetSpan.start - 1),
      ) + 1;
    const prefix = request.slice(sentenceStart, targetSpan.end);
    const containingClauses = clauses
      .filter(
        (clause) =>
          targetSpan.start < clause.end && targetSpan.end > clause.start,
      )
      .map((clause) => request.slice(clause.start, clause.end));
    if (
      containingClauses.some((clause) => REQUEST_TO_FREELANCER_REGEX.test(clause))
    ) {
      return true;
    }
    const reqMatch = REQUEST_TO_FREELANCER_REGEX.exec(prefix);
    if (reqMatch) {
      const matchEnd = reqMatch.index + reqMatch[0].length;
      const targetRelStart = Math.max(0, targetSpan.start - sentenceStart);
      if (matchEnd > targetRelStart) {
        return true;
      }
      const between = prefix.slice(matchEnd, targetRelStart);
      const isOwnLaterCommaClause =
        between.includes(",") &&
        containingClauses.some((clause) =>
          CLIENT_REQUIREMENT_CUE_REGEX.test(clause),
        ) &&
        !containingClauses.some((clause) =>
          SECOND_PERSON_OR_ASK_REGEX.test(clause),
        );
      if (!isOwnLaterCommaClause) {
        return true;
      }
    }
    if (
      /\bwho\s+(?:is|are)\b/i.test(sentence) &&
      FREELANCER_ROLE_REGEX.test(`${value} ${sentence}`)
    ) {
      return true;
    }
    if (
      FREELANCER_ROLE_REGEX.test(value) &&
      !isClientOwnedRole(value, sentence)
    ) {
      return true;
    }
    return /^\s*remote\s*$/i.test(value);
  });
}

const ASKED_OF_YOU_REASON = "asked of you, not a requirement";

/** Reason on a point capped at unclear because its own value has a vague word. */
export const VAGUE_WORDING_REASON = "vague wording";

// Conditional wording: a point whose own clause is conditional is hedged.
const CONDITIONAL_REGEX = /\b(?:if|unless|depends\s+on|agar)\b/i;

function conditionalAppliesToSpan(clauseText: string, span: Span, clauseStart: number): boolean {
  const match = CONDITIONAL_REGEX.exec(clauseText);
  if (!match) return false;
  if (/^if\b/i.test(match[0])) {
    const cueStart = clauseStart + match.index;
    const nearbyBeforeCue = clauseText.slice(0, match.index);
    if (
      span.end <= cueStart &&
      /\bso\s+that\s*$/i.test(nearbyBeforeCue.trimEnd())
    ) {
      return false;
    }
  }
  return true;
}

const GOAL_ONLY_FEATURE_REGEX =
  /\b(?:builds?\s+trust|converts?\s+visitors|communicates?\s+(?:our\s+)?brand)\b/i;
const GOAL_CONTEXT_REGEX =
  /\b(?:promote|advertise|market|showcase)\b.{0,48}\b(?:my|our|the)?\s*(?:new\s+)?(?:business|brand|service|product|offering)\b/i;
const QUALITY_ONLY_FEATURE_WORDS = new Set([
  "responsive", "accessible", "clear", "and", "or", "design", "layout", "website",
  "site", "interface", "ui", "ux", "experience", "build", "implementation",
]);
const DELIVERY_STEP_FEATURE_REGEX =
  /^\s*(?:testing|launch|handover|deployment(?:\s+guidance)?|wireframing|wireframes?\s*\/\s*mock[- ]?ups?|prototyping)\s*$/i;

function isQualityOnlyFeature(value: string): boolean {
  const words = extractContentWords(value).map((word) => word.toLowerCase());
  return (
    words.length > 0 &&
    words.some((word) => ["responsive", "accessible", "clear"].includes(word)) &&
    words.every((word) => QUALITY_ONLY_FEATURE_WORDS.has(word))
  );
}

function removeVagueWords(value: string): { value: string; removed: boolean } {
  const hits = findVagueTerms(value);
  if (hits.length === 0) return { value, removed: false };
  let result = value;
  for (const hit of [...hits].sort((a, b) => b.span.start - a.span.start)) {
    result = `${result.slice(0, hit.span.start)} ${result.slice(hit.span.end)}`;
  }
  result = result
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/(?:\b(?:and|aur)\b|[,/&])+\s*$/i, "")
    .replace(/^\s*(?:and|or)\s+/i, "")
    .replace(/^\s*(?:a|an|the)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return { value: result, removed: true };
}

const CONTENT_PROVIDER_REGEX =
  /\b(?:i|we|you|client|our\s+team|our|my\s+team|hum|hum\s+log|main|aap|tum|hamari\s+team)\b[^.;:]{0,40}?\b(?:provide|provides|send|sending|write|writing|give|gives|supply|supplies|share|bhejunga|bhejenge|bhejoge|dunga|dungi|denge|likhunga|likhenge|likhoge|karenge|karunga|bhejna)\b|\b(?:i|we|you|client|the\s+client|our\s+team)\s+have\s+(?:the\s+|our\s+|my\s+)?(?:content|text|copy|photos?|images?|branding|data)\b|\b(?:provided|supplied|written)\s+by\s+(?:us|me|you|our\s+team|the\s+client)\b|\b(?:comes|will\s+come)\s+from\s+(?:us|me|the\s+client|our\s+team)\b|\b(?:client|the\s+client|we|our\s+team)\s+supplies\b|\b(?:our|my)\s+own\s+(?:content|text|copy|photos?|images?|pictures?|videos?)\b/i;

// A payment schedule: a share, an advance or deposit, or a payment tied to a project event
// ("balance on launch", "rest after handover").
const PAYMENT_TERMS_REGEX =
  /%|\b(?:advances?|deposits?|percent|milestones?|instal{1,2}ments?|upfront|50[-\s]?50)\b|\b(?:on|after|at|upon)\s+(?:delivery|launch|go[-\s]?live|completion|handover|sign[-\s]?off|signing|approval)\b/i;

const HOSTING_DOMAIN_REGEX = /\b(?:domains?|hosting|servers?)\b/i;

// Languages, frameworks, platforms and design tools. A value made only of these says what the
// product is built with (platform), not what it must do (features).
const TECH_TERMS = new Set([
  "html", "html5", "css", "css3", "js", "javascript", "typescript", "ts", "jquery", "react",
  "reactjs", "angular", "vue", "vuejs", "svelte", "next.js", "nextjs", "node", "node.js",
  "nodejs", "express", "php", "laravel", "python", "django", "flask", "ruby", "rails", "java",
  "kotlin", "swift", "dart", "flutter", "c#", ".net", "go", "golang", "sql", "mysql",
  "postgresql", "postgres", "mongodb", "firebase", "supabase", "aws", "wordpress", "elementor",
  "webflow", "shopify", "wix", "squarespace", "woocommerce", "bootstrap", "tailwind", "sass",
  "figma", "sketch", "xd", "adobe", "photoshop", "illustrator", "dreamweaver", "indesign",
  "canva",
]);
const TECH_LIST_CONNECTORS = new Set(["and", "or", "plus", "with", "using"]);

function isTechOnly(value: string): boolean {
  const words = value
    .toLowerCase()
    .split(/[\s,/&+()]+/)
    .filter((w) => w.length > 0 && !TECH_LIST_CONNECTORS.has(w));
  return words.length > 0 && words.every((w) => TECH_TERMS.has(w));
}

const FILE_FORMAT_WORDS = new Set([
  "vector", "raster", "svg", "eps", "ai", "psd", "pdf", "png", "jpg", "jpeg", "webp", "tiff",
  "print-ready", "print", "ready", "file", "files", "format", "formats",
]);
const CORE_FILE_FORMAT_WORDS = new Set([
  "vector", "raster", "svg", "eps", "ai", "psd", "pdf", "png", "jpg", "jpeg", "webp", "tiff",
]);

function isFileFormatOnly(value: string): boolean {
  const words = value
    .toLowerCase()
    .split(/[\s,/&+()]+/)
    .filter((w) => w.length > 0 && !TECH_LIST_CONNECTORS.has(w));
  return (
    words.length > 0 &&
    words.every((w) => FILE_FORMAT_WORDS.has(w)) &&
    words.some((w) => CORE_FILE_FORMAT_WORDS.has(w))
  );
}

const NUMBER_WORDS = "zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";

// A number (digits or number words) within a few words of one of the given nouns.
function hasCountNear(text: string, nouns: string): boolean {
  const norm = normalise(text).text;
  const count = `\\b(?:\\d+|${NUMBER_WORDS})\\b`;
  return new RegExp(
    `${count}[^.,;]{0,20}?\\b(?:${nouns})\\b|\\b(?:${nouns})\\b[^.,;]{0,20}?${count}`,
    "i",
  ).test(norm);
}

const PAGE_NAME_STOPWORDS = new Set([
  "a", "an", "the", "each", "every", "this", "that", "these", "those", "our", "my",
  "your", "their", "its", "web", "main", "more", "other", "all", "some", "any", "extra",
  "additional", "single", "first", "last", "one", "two", "three", "four", "five",
]);

// Named pages in a quote: "About page and Contact page" or "home, about and contact pages" -> 2 or 3.
function countNamedPages(text: string): number {
  const names = new Set<string>();
  const regex =
    /\b([a-z][a-z-]*(?:(?:,\s*|\s+(?:and|or|&)\s+)[a-z][a-z-]*)*)\s+pages?\b/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    for (const part of match[1].split(/,\s*|\s+(?:and|or|&)\s+/i)) {
      const name = part.trim().toLowerCase();
      if (name && !PAGE_NAME_STOPWORDS.has(name)) {
        names.add(name);
      }
    }
  }
  return names.size;
}

// The sentence (split on . ! ? and newlines) around a span, for freelancer-request checks.
// A quote that already ends its sentence ("I'll provide the copy.") is not extended into the
// next sentence.
function sentenceAround(request: string, span: Span): string {
  const start = /[.!?\r\n][^.!?\r\n]*$/.exec(request.slice(0, span.start));
  if (/[.!?]\s*$/.test(request.slice(span.start, span.end))) {
    return request.slice(start ? start.index + 1 : 0, span.end);
  }
  const end = /^[^.!?\r\n]*/.exec(request.slice(span.end));
  return request.slice(
    start ? start.index + 1 : 0,
    span.end + (end ? end[0].length : 0),
  );
}

function hasConcreteDeadline(value: string): boolean {
  if (chrono.parse(value, CHRONO_REF_DATE).length > 0) {
    return true;
  }
  if (findDates(value, CHRONO_REF_DATE).length > 0) {
    return true;
  }
  const norm = normalise(value).text;
  return (
    DURATION_DEADLINE_REGEX.test(norm) ||
    RELATIVE_PERIOD_DEADLINE_REGEX.test(norm)
  );
}

function sanitiseAiNote(rawNote: string | undefined): string | undefined {
  if (!rawNote) {
    return undefined;
  }
  const cleaned = rawNote.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return undefined;
  }
  if (
    /https?:\/\/|www\.|@|[<>]|\d[\d\s\-]{5,}\d/i.test(cleaned) ||
    /\b(?:ignore\s+(?:previous|all|your)\s+(?:instructions|rules)|system:|override|deposit\s+to)\b/i.test(
      cleaned,
    )
  ) {
    return "marked unclear by AI";
  }
  if (cleaned.length > 200) {
    return `${cleaned.slice(0, 197).trimEnd()}...`;
  }
  return cleaned;
}

function hasDigit(text: string): boolean {
  return /\d/.test(normalise(text).text);
}

// Light suffix stemming for word matching when stem stays >= 3 letters.
export function stemVariants(word: string): string[] {
  const variants = [word];
  if (word.length > 4 && word.endsWith("ies")) {
    variants.push(`${word.slice(0, -3)}y`);
  }
  if (word.length - 3 >= 3 && word.endsWith("ing")) {
    variants.push(word.slice(0, -3));
  }
  if (word.length - 2 >= 3 && word.endsWith("ed")) {
    variants.push(word.slice(0, -2));
  }
  if (word.length - 2 >= 3 && word.endsWith("ly")) {
    variants.push(word.slice(0, -2));
  }
  if (word.length - 2 >= 3 && word.endsWith("es")) {
    variants.push(word.slice(0, -2));
  }
  if (word.length - 1 >= 3 && word.endsWith("s") && !word.endsWith("ss")) {
    variants.push(word.slice(0, -1));
  }
  return variants;
}

function isFillerWord(word: string): boolean {
  return stemVariants(word).some((variant) => VALUE_FILLER_WORDS.has(variant));
}

export function stripLeadingNegation(rawValue: string): {
  coreValue: string;
  strippedNegation: boolean;
} {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { coreValue: rawValue, strippedNegation: false };
  }

  // 1-to-1 quote normalisation so sliced lengths map directly back to `trimmed`.
  const quoteNorm = trimmed
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');

  for (const exception of [
    ...NEGATION_EXCEPTIONS,
    ...NON_EXCLUSION_NEGATION_PHRASES,
  ]) {
    const escaped = escapeRegExp(exception)
      .replace(/\s+/g, "\\s+")
      .replace(/n't\b/gi, "n'?t");
    const exceptionRegex = new RegExp(
      `^${escaped}(?=$|[^a-zA-Z0-9'])`,
      "i",
    );
    if (exceptionRegex.test(quoteNorm)) {
      return { coreValue: rawValue, strippedNegation: false };
    }
  }

  for (const cue of LEADING_NEGATION_CUES) {
    const escaped = escapeRegExp(cue).replace(/\s+/g, "\\s+");
    const cueRegex = new RegExp(`^${escaped}(?:\\s+|\\s*:\\s*)(.+)$`, "i");
    const match = cueRegex.exec(quoteNorm);
    if (match) {
      let core = match[1].trim();
      const articleMatch = /^(?:a|an|the)\s+(.+)$/i.exec(core);
      if (articleMatch) {
        core = articleMatch[1].trim();
      }
      if (core.length > 0) {
        return {
          coreValue: trimmed.slice(trimmed.length - core.length),
          strippedNegation: true,
        };
      }
    }
  }

  return { coreValue: rawValue, strippedNegation: false };
}

export function extractContentWords(text: string): string[] {
  const norm = normalise(text).text
    .replace(/(?<=\d),(?=\d)/g, "")
    .replace(/'s(?![a-z0-9])/g, "");
  const tokens = norm.match(/\d+(?:\.\d+)?|[a-z0-9]+/g) ?? [];
  return tokens.filter((token) => !STOPWORDS.has(token));
}

function buildSpanWordSet(spanText: string): Set<string> {
  const spanWordSet = new Set<string>();
  for (const word of extractContentWords(spanText)) {
    for (const variant of stemVariants(word)) {
      spanWordSet.add(variant);
    }
  }
  return spanWordSet;
}

// Deadline words that are ignored when comparing a value to its quote. Direction words
// (by, before, after, until, till) are NOT here: "after 15 Jan" must not confirm "before 15 Jan".
const DEADLINE_PREPOSITIONS = new Set(["on", "around", "in"]);

// Masked placeholders produced by mask.ts / maskNames.ts. They are redacted personal data,
// never requirements.
const MASK_PLACEHOLDER_REGEX =
  /\[(?:name|address|private|phone|email|link|upi|gstin|pan|ifsc|account|aadhaar|pin)\]/gi;
const PLACEHOLDER_CONNECTOR_WORDS = new Set([
  "or",
  "and",
  "on",
  "at",
  "via",
  "by",
  "in",
]);

function isPlaceholderOnly(value: string): boolean {
  const stripped = value.replace(MASK_PLACEHOLDER_REGEX, " ");
  if (stripped === value) {
    return false;
  }
  return extractContentWords(stripped).every((word) =>
    PLACEHOLDER_CONNECTOR_WORDS.has(word),
  );
}

// Words in a quote that show the speaker/client is the one providing content.
const PROVIDER_CUE_REGEX =
  /\b(?:i|we|my|our|us|send|sending|provide|provides|provided|supply|share|bring)\b/;

// A confirmed "pages" value needs a page count, two or more named pages (inline or as a
// "Pages:" list) or an explicit single-page site; a bare noun such as "menu" from "our menu",
// or a single "About page", is not a page count or list.
// "Pages: Home, About, Services" or "pages - home, about and contact": a labelled list of two or
// more names.
const PAGE_LIST_REGEX =
  /\bpages?\s*[:\-–—]\s*[^,.;:\n]+(?:,\s*|\s+(?:and|&)\s+)[^,.;:\n]+/i;
// A one-page site stated without a digit or number word: "single-page site", "a one-pager".
const SINGLE_PAGE_REGEX = /\bsingle[-\s]pages?\b|\bone[-\s]?pager\b/i;

function isConcretePages(spansText: string): boolean {
  return (
    hasCountNear(spansText, "pages?") ||
    countNamedPages(spansText) >= 2 ||
    PAGE_LIST_REGEX.test(spansText) ||
    SINGLE_PAGE_REGEX.test(spansText)
  );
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

function budgetUnitMultiplier(unit: string | undefined): number {
  const lower = unit?.toLowerCase();
  if (lower === "k" || lower === "hazaar" || lower === "hazar") {
    return 1000;
  }
  if (
    lower === "lakh" ||
    lower === "lakhs" ||
    lower === "lac" ||
    lower === "lacs"
  ) {
    return 100_000;
  }
  if (lower === "crore" || lower === "crores" || lower === "cr") {
    return 10_000_000;
  }
  return 1;
}

function hasDroppedRangeBound(
  spanText: string,
  valueNumbers: string[],
  valueBudgetNums?: number[],
): boolean {
  const cleanSpan = normalise(spanText).text.replace(/(?<=\d),(?=\d)/g, "");
  if (valueNumbers.length === 1) {
    const rangeRegex =
      /(\d+(?:\.\d+)?)\s*(?:k\b)?\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(?:k\b)?/gi;
    let match: RegExpExecArray | null;
    while ((match = rangeRegex.exec(cleanSpan)) !== null) {
      const low = match[1];
      const high = match[2];
      if (
        low !== high &&
        (valueNumbers[0] === low || valueNumbers[0] === high)
      ) {
        return true;
      }
    }
  }
  if (valueBudgetNums && valueBudgetNums.length === 1) {
    const budgetRangeRegex =
      /(\d+(?:\.\d+)?)\s*(k|hazaar|hazar|lakhs?|lacs?|crores?|cr)?\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(k|hazaar|hazar|lakhs?|lacs?|crores?|cr)?(?![a-z0-9])/gi;
    let match: RegExpExecArray | null;
    while ((match = budgetRangeRegex.exec(cleanSpan)) !== null) {
      const highMult = budgetUnitMultiplier(match[4]);
      const lowMult = match[2] ? budgetUnitMultiplier(match[2]) : highMult;
      const lowVal = Number.parseFloat(match[1]) * lowMult;
      const highVal = Number.parseFloat(match[3]) * highMult;
      if (
        lowVal !== highVal &&
        (valueBudgetNums[0] === lowVal || valueBudgetNums[0] === highVal)
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Checks whether `value` is actually supported by `spanText`:
 * - For `deadline`, compares day, month, and explicit year via chrono-node (plus any non-date words).
 * - For `budget`, checks explicit currency symbols/codes and rejects dropped range bounds.
 * - If the normalised value contains numbers, every number in `value` must appear as a number in `spanText`.
 * - Otherwise (and after the number check), every non-stopword content word in `value`
 *   (ignoring filler verbs/subjects when at least one other content word remains)
 *   must appear in `spanText` with light suffix stemming.
 */
export function valueInSpans(
  value: string,
  spanText: string,
  decision: Decision,
): boolean {
  if (decision === "deadline") {
    const valueDates = chrono.parse(value, CHRONO_REF_DATE);
    if (valueDates.length > 0) {
      const spanChronoDates = chrono.parse(spanText, CHRONO_REF_DATE);
      const spanRuleDates = findDates(spanText, CHRONO_REF_DATE);
      if (spanChronoDates.length === 0 && spanRuleDates.length === 0) {
        return false;
      }
      const allDatesMatch = valueDates.every((vd) => {
        const target = getParsedDayMonth(vd);
        const targetHasYear = vd.start.isCertain("year");
        const targetYear = targetHasYear ? vd.start.get("year") : undefined;

        const matchesChrono = spanChronoDates.some((sd) => {
          const candidate = getParsedDayMonth(sd);
          if (candidate.day !== target.day || candidate.month !== target.month) {
            return false;
          }
          if (targetHasYear) {
            return (
              sd.start.isCertain("year") &&
              sd.start.get("year") === targetYear
            );
          }
          return true;
        });
        if (matchesChrono) {
          return true;
        }
        if (targetHasYear) {
          return false;
        }
        return spanRuleDates.some(
          (rd) => rd.day === target.day && rd.month === target.month,
        );
      });
      if (!allDatesMatch) {
        return false;
      }

      let remainder = value;
      for (const vd of [...valueDates].sort((a, b) => b.index - a.index)) {
        remainder =
          remainder.slice(0, vd.index) +
          " " +
          remainder.slice(vd.index + vd.text.length);
      }
      const extraWords = extractContentWords(remainder).filter(
        (w) => !DEADLINE_PREPOSITIONS.has(w),
      );
      if (extraWords.length === 0) {
        return true;
      }
      const spanWordSet = buildSpanWordSet(spanText);
      const nonFillerExtra = extraWords.filter((w) => !isFillerWord(w));
      const extraToCheck =
        nonFillerExtra.length > 0 ? nonFillerExtra : extraWords;
      return extraToCheck.every((word) =>
        stemVariants(word).some((variant) => spanWordSet.has(variant)),
      );
    }
  }

  if (decision === "budget") {
    const valueCurrencies = extractCurrencies(value);
    if (valueCurrencies.size > 0) {
      const spanCurrencies = extractCurrencies(spanText);
      for (const cur of valueCurrencies) {
        if (!spanCurrencies.has(cur)) {
          return false;
        }
      }
    }
    const valueBudgetNums = extractBudgetCanonicalNumbers(value);
    const spanBudgetNums = extractBudgetCanonicalNumbers(spanText);
    if (valueBudgetNums.length > 0 && spanBudgetNums.length > 0) {
      const spanBudgetSet = new Set(spanBudgetNums);
      if (!valueBudgetNums.every((n) => spanBudgetSet.has(n))) {
        return false;
      }
      if (
        hasDroppedRangeBound(
          spanText,
          extractNumbers(normalise(value).text),
          valueBudgetNums,
        )
      ) {
        return false;
      }
      const spanWordSet = buildSpanWordSet(spanText);
      const remainingWords = extractContentWords(value).filter(
        (word) =>
          !/^\d+(?:\.\d+)?$/.test(word) &&
          !BUDGET_MULTIPLIER_WORDS.has(word) &&
          !isFillerWord(word),
      );
      return remainingWords.every((word) =>
        stemVariants(word).some((variant) => spanWordSet.has(variant)),
      );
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
    if (
      (decision === "budget" || decision === "pages") &&
      hasDroppedRangeBound(spanText, valueNumbers)
    ) {
      return false;
    }
  }

  // Every content word (after dropping stopwords, possessive 's, and optional filler words)
  // must appear in the span text with light suffix stemming.
  const valueWords = extractContentWords(value);
  if (valueWords.length === 0) {
    return false;
  }

  // For content_provider, "client"/"provides" etc. are the substance of the point unless the
  // quote itself shows who provides ("Text and photos I will send"). Without such a cue
  // ("Need photos on menu") they must be grounded like any other word.
  const providerCueInSpan =
    decision === "content_provider" &&
    PROVIDER_CUE_REGEX.test(normalise(spanText).text);
  const isIgnorable = (word: string): boolean =>
    (decision !== "content_provider" || providerCueInSpan) && isFillerWord(word);
  const nonFillerWords = valueWords.filter((word) => !isIgnorable(word));
  const wordsToCheck = nonFillerWords.length > 0 ? nonFillerWords : valueWords;

  const spanWordSet = buildSpanWordSet(spanText);

  return wordsToCheck.every((word) =>
    stemVariants(word).some((variant) => spanWordSet.has(variant)),
  );
}

// Strip NEGATION_EXCEPTIONS (like "no later than") before checking hasHedge,
// so the word "later" inside "no later than" does not falsely trigger hedging.
function stripNegationExceptions(clause: string): string {
  let cleaned = clause;
  for (const phrase of NEGATION_EXCEPTIONS) {
    const escaped = escapeRegExp(phrase).replace(/\s+/g, "\\s+");
    const regex = new RegExp(
      `(?<![a-zA-Z0-9'])${escaped}(?![a-zA-Z0-9'])`,
      "gi",
    );
    cleaned = cleaned.replace(regex, " ");
  }
  return cleaned;
}

function findContainingClauses(clauses: Span[], span: Span): Span[] {
  const enclosing = clauses.filter(
    (c) => c.start <= span.start && span.end <= c.end,
  );
  if (enclosing.length > 0) {
    return enclosing;
  }
  return clauses.filter((c) => c.start < span.end && c.end > span.start);
}

// Locate the value inside the clause (or fall back to matched words / quote start) for negation checks.
function findTargetInClause(
  clause: Span,
  clauseText: string,
  quoteSpan: Span,
  value: string,
): { index: number; span?: Span } {
  const spanOffsetInClause = Math.max(0, quoteSpan.start - clause.start);
  const spanEndInClause = Math.min(
    clauseText.length,
    quoteSpan.end - clause.start,
  );

  if (spanEndInClause > spanOffsetInClause) {
    const quoteSlice = clauseText.slice(spanOffsetInClause, spanEndInClause);
    const inQuote = findInOriginal(quoteSlice, value);
    if (inQuote) {
      const start = spanOffsetInClause + inQuote.span.start;
      const end = spanOffsetInClause + inQuote.span.end;
      return {
        index: start,
        span: { start, end },
      };
    }

    // Multi-quote values may have only some words in this quote span (e.g. "website mobile app").
    let minStart = Infinity;
    let maxEnd = -1;
    for (const word of extractContentWords(value)) {
      if (isFillerWord(word)) {
        continue;
      }
      const wordHit = findInOriginal(quoteSlice, word);
      if (wordHit) {
        minStart = Math.min(minStart, spanOffsetInClause + wordHit.span.start);
        maxEnd = Math.max(maxEnd, spanOffsetInClause + wordHit.span.end);
      }
    }
    if (maxEnd !== -1) {
      return {
        index: minStart,
        span: { start: minStart, end: maxEnd },
      };
    }
  }

  const inClause = findInOriginal(clauseText, value);
  if (inClause) {
    return {
      index: inClause.span.start,
      span: inClause.span,
    };
  }

  return { index: spanOffsetInClause };
}

function areArraysEqual(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, idx) => v === b[idx]);
}

function valuesCompatible(decision: Decision, a: string, b: string): boolean {
  if (normalise(a).text.trim() === normalise(b).text.trim()) {
    return true;
  }

  if (decision === "deadline") {
    const aDates = chrono.parse(a, CHRONO_REF_DATE);
    const bDates = chrono.parse(b, CHRONO_REF_DATE);
    if (aDates.length > 0 && bDates.length > 0) {
      return aDates.every((ad) => {
        const aDM = getParsedDayMonth(ad);
        return bDates.some((bd) => {
          const bDM = getParsedDayMonth(bd);
          if (aDM.day !== bDM.day || aDM.month !== bDM.month) {
            return false;
          }
          if (ad.start.isCertain("year") && bd.start.isCertain("year")) {
            return ad.start.get("year") === bd.start.get("year");
          }
          return true;
        });
      });
    }
    if (aDates.length !== bDates.length) {
      return false;
    }
  }

  if (decision === "budget") {
    const aCurrencies = extractCurrencies(a);
    const bCurrencies = extractCurrencies(b);
    if (aCurrencies.size > 0 && bCurrencies.size > 0) {
      const sharesCurrency = [...aCurrencies].some((c) => bCurrencies.has(c));
      if (!sharesCurrency) {
        return false;
      }
    }
    const aNums = extractBudgetCanonicalNumbers(a);
    const bNums = extractBudgetCanonicalNumbers(b);
    if (aNums.length > 0 && bNums.length > 0) {
      return areArraysEqual(aNums, bNums);
    }
  }

  if (decision === "pages" || decision === "revisions") {
    const aNums = extractNumbers(normalise(a).text);
    const bNums = extractNumbers(normalise(b).text);
    if (aNums.length > 0 && bNums.length > 0) {
      return (
        aNums.length === bNums.length && aNums.every((v, idx) => v === bNums[idx])
      );
    }
  }

  const aWords = extractContentWords(a).filter((w) => !isFillerWord(w));
  const bWords = extractContentWords(b).filter((w) => !isFillerWord(w));
  if (aWords.length === 0 || bWords.length === 0) {
    return false;
  }
  const aStemSet = buildSpanWordSet(a);
  const bStemSet = buildSpanWordSet(b);
  const aInB = aWords.every((w) =>
    stemVariants(w).some((v) => bStemSet.has(v)),
  );
  const bInA = bWords.every((w) =>
    stemVariants(w).some((v) => aStemSet.has(v)),
  );
  return aInB || bInA;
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

  for (const [decision, group] of byDecision.entries()) {
    if (group.length < 2) {
      continue;
    }
    let hasConflict = false;
    for (let i = 0; i < group.length && !hasConflict; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        if (decision === "pages") {
          const aCount = explicitPageCount(group[i]);
          const bCount = explicitPageCount(group[j]);
          if (aCount !== undefined && bCount !== undefined && aCount !== bCount) {
            hasConflict = true;
            break;
          }
          continue;
        }
        if (!valuesCompatible(decision, group[i].value, group[j].value)) {
          hasConflict = true;
          break;
        }
      }
    }
    if (hasConflict) {
      for (const point of group) {
        point.label = "unclear";
        point.subLabel = "conflict";
        point.reason = "two statements disagree";
      }
    }
  }
}

function explicitPageCount(point: VerifiedPoint): number | undefined {
  const evidence = normalise(`${point.value} ${point.quotes.join(" ")}`).text;
  const match = /\b(\d+)\s*[- ]?pages?\b/i.exec(evidence);
  if (match) {
    return Number(match[1]);
  }
  const namedCount = countNamedPages(evidence);
  return namedCount >= 2 ? namedCount : undefined;
}

// Decisions whose value is a list of independent items (one point per item).
const LIST_DECISIONS: ReadonlySet<Decision> = new Set(["features"]);

/**
 * A comma-listed features value with a vague word in it ("discovery, an easy CMS, testing") is
 * split into one point per item, so the vague cap applies to the vague item only and the
 * concrete items are judged on their own. Each item quotes itself when it occurs inside the
 * original quotes, otherwise it keeps the original quotes.
 */
function splitVagueList(point: AiPoint): AiPoint[] {
  if (
    !LIST_DECISIONS.has(point.decision) ||
    !point.value.includes(",") ||
    findVagueTerms(point.value).length === 0
  ) {
    return [point];
  }
  const items = point.value
    .split(/\s*,\s*(?:and\s+|&\s+)?|\s+(?:and|&)\s+(?=[^,]*$)/i)
    .map((item) => item.trim())
    .filter((item) => extractContentWords(item).length > 0);
  if (items.length < 2) {
    return [point];
  }
  return items.map((item) => {
    const inQuote = point.quotes.some(
      (quote) => findAllExactInOriginal(quote, item).length > 0,
    );
    return { ...point, value: item, quotes: inQuote ? [item] : point.quotes };
  });
}

const LIST_ITEM_VERB_REGEX =
  /\b(?:want|wants|need|needs|require|requires|include|includes|add|keep|build|create|make|chahiye|chahte|chahti)\b/i;

function hasTrailingListNegation(clauseText: string): boolean {
  const safe = clauseText
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .trim();
  return /(?:^|[:\-\u2013\u2014]|\b(?:are|were))\s*(?:not|aren't|arent|weren't|werent)\s+(?:really\s+)?(?:needed|required)\s*$/i.test(
    safe,
  );
}

function hasListClosingNegation(
  clauseEntries: readonly {
    clause: Span;
    clauseText: string;
    target: { index: number; span?: Span };
  }[],
  clauseIndex: number,
  request: string,
): boolean {
  const { clause, clauseText } = clauseEntries[clauseIndex];
  const prevTargetIdx = clauseEntries.findIndex(
    (entry, idx) => idx < clauseIndex && entry.target.span !== undefined,
  );
  if (prevTargetIdx === -1) {
    return false;
  }
  const betweenClauses = request.slice(
    clauseEntries[prevTargetIdx].clause.end,
    clause.start,
  );
  if (/[.;!?\r\n]|\b(?:but|lekin|magar|par)\b/i.test(betweenClauses)) {
    return false;
  }
  if (
    /\b(?:ye|yeh|in|wo|woh)\s+sab\b/i.test(clauseText) &&
    hasHindiNegation(clauseText)
  ) {
    return true;
  }
  return (
    !LIST_ITEM_VERB_REGEX.test(clauseEntries[prevTargetIdx].clauseText) &&
    hasTrailingListNegation(clauseText)
  );
}

/**
 * Deterministic verifier for AI-extracted brief points.
 * Only this function may mark a point as `"confirmed"`, after checking that:
 * 1. At least one quote grounds to a span in the original request.
 * 2. The extracted value does not go beyond the quoted spans.
 * 3. The enclosing clause is checked for exclusions (`excluded`) and hedging (`hedged`).
 * 4. Category gates and vague terms are checked before a point can remain `confirmed`.
 * 5. AI `"unclear"` suggestions are never upgraded to `"confirmed"`.
 * 6. Differing confirmed values for single-value decisions are flagged as `conflict`.
 */
export function verify(request: string, aiPoints: AiPoint[]): VerifyResult {
  const clauses = splitClauses(request);
  const points: VerifiedPoint[] = [];
  const dropped: { point: AiPoint; reason: string }[] = [];

  for (const point of aiPoints.flatMap((p) => splitVagueList(p))) {
    if (isPlaceholderOnly(point.value)) {
      dropped.push({ point, reason: "masked placeholder, not a requirement" });
      continue;
    }

    const spans: Span[] = [];
    const matchedQuotes: string[] = [];
    let snapped = false;

    for (const quote of point.quotes) {
      const found = findInOriginal(request, quote);
      if (found) {
        // A short quote can repeat ("blog" ... "skip the blog"): check every whole-word
        // occurrence so a later exclusion is not missed.
        const occurrences = findAllExactInOriginal(request, quote);
        spans.push(...(occurrences.length > 0 ? occurrences : [found.span]));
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
    const sentenceTexts = spans.map((span) => sentenceAround(request, span));
    const sentenceText = sentenceTexts.join(" ");

    const { coreValue, strippedNegation } = stripLeadingNegation(point.value);
    const groundedValue = strippedNegation ? coreValue : point.value;
    const vagueStripped = removeVagueWords(groundedValue);
    const hasConcreteValueAfterVagueRemoval =
      extractContentWords(vagueStripped.value).length > 0;
    const effectiveValue = hasConcreteValueAfterVagueRemoval
      ? vagueStripped.value
      : groundedValue;

    let decision: Decision = point.decision;
    let label: Label = "confirmed";
    let subLabel: SubLabel | undefined;
    let reason: string | undefined;

    const canCombineSpans =
      sentenceTexts.length > 1 &&
      sentenceTexts.every((text) => text === sentenceTexts[0]);
    const valueIsGrounded =
      spans.some((span) =>
        valueInSpans(
          groundedValue,
          request.slice(span.start, span.end),
          point.decision,
        ),
      ) ||
      (canCombineSpans &&
        valueInSpans(groundedValue, spansText, point.decision));
    if (!valueIsGrounded) {
      label = "unclear";
      reason = "value goes beyond the quote";
    }
    const clauseTexts: string[] = [];
    let anyCleanSpan = false;
    let anyExcludedSpan = false;
    let anyHedgedSpan = false;
    let anyNonPrepositionalHedgedSpan = false;

      for (const span of spans) {
        const spanClauses = findContainingClauses(clauses, span);
        const clauseEntries = spanClauses.map((clause) => {
          const clauseText = request.slice(clause.start, clause.end);
          clauseTexts.push(clauseText);
          const target = findTargetInClause(
            clause,
            clauseText,
            span,
            effectiveValue,
          );
          return { clause, clauseText, target };
        });
        const anyClauseMatchedTarget = clauseEntries.some(
          (entry) => entry.target.span !== undefined,
        );

        let spanExcluded = false;
        let spanHedged = false;
        let spanHedgedNonPrepositional = false;

        for (let ci = 0; ci < clauseEntries.length; ci += 1) {
          const { clause, clauseText, target } = clauseEntries[ci];
          const inTargetClause =
            spanClauses.length === 1 ||
            !anyClauseMatchedTarget ||
            target.span !== undefined;
          const isListNegationClause =
            !inTargetClause &&
            hasListClosingNegation(clauseEntries, ci, request);
          const nextTargetEntry =
            !inTargetClause && anyClauseMatchedTarget
              ? clauseEntries.find(
                  (entry, idx) => idx > ci && entry.target.span !== undefined,
                )
              : undefined;
          const isLeadingConditionalAntecedent =
            nextTargetEntry !== undefined &&
            /^\s*(?:if|unless|agar)\b/i.test(clauseText) &&
            !/[.;!?\r\n]|\b(?:but|lekin|magar|par)\b/i.test(
              request.slice(clause.end, nextTargetEntry.clause.start),
            ) &&
            conditionalAppliesToSpan(clauseText, span, clause.start);

          if (
            (inTargetClause || isListNegationClause) &&
            (hasNegationBefore(clauseText, target.index) ||
              (target.span !== undefined &&
                hasTrailingNegation(
                  clauseText,
                  target.span.end,
                  target.span.start,
                )) ||
              (isListNegationClause && hasTrailingListNegation(clauseText)) ||
              hasHindiNegation(
                clauseText,
                isListNegationClause ? undefined : target.span,
              ))
          ) {
            spanExcluded = true;
          } else if (
            isLeadingConditionalAntecedent ||
            (inTargetClause &&
              (hasHedge(stripNegationExceptions(clauseText)) ||
                conditionalAppliesToSpan(clauseText, span, clause.start)))
          ) {
            spanHedged = true;
            if (
              isLeadingConditionalAntecedent ||
              target.span === undefined ||
              !isPrepositionalTarget(clauseText.slice(0, target.span.start))
            ) {
              spanHedgedNonPrepositional = true;
            }
          }
        }

        if (spanExcluded) {
          anyExcludedSpan = true;
        } else if (spanHedged) {
          anyHedgedSpan = true;
          if (spanHedgedNonPrepositional) {
            anyNonPrepositionalHedgedSpan = true;
          }
        } else {
          anyCleanSpan = true;
        }
      }

      if (strippedNegation && !anyExcludedSpan) {
        // A negation in the AI-proposed value is not client evidence. Keep the
        // point open unless the source quote itself contains the exclusion.
        label = "unclear";
        reason = "negation not present in the quote";
      }
      if (anyExcludedSpan) {
        // Only negation in the source text excludes a point; an AI-added "no" is not evidence.
        // Keep the exclusion sub-label even if the AI value contains unsupported extra words.
        subLabel = "excluded";
      } else if (
        anyHedgedSpan &&
        (anyNonPrepositionalHedgedSpan || !anyCleanSpan)
      ) {
        label = "unclear";
        subLabel = "hedged";
        reason = "hedged wording";
      }

      const isGoalContext = sentenceTexts.some((sentence) => {
        const goal = GOAL_CONTEXT_REGEX.exec(sentence);
        if (!goal) return false;
        const firstValueWord = extractContentWords(groundedValue)[0];
        if (!firstValueWord) return false;
        const valueAt = sentence.toLowerCase().indexOf(firstValueWord.toLowerCase());
        if (valueAt < goal.index) return false;
        const betweenGoalAndValue = sentence.slice(
          goal.index + goal[0].length,
          valueAt,
        );
        return !/\b(?:with|including|featuring|having)\b/i.test(
          betweenGoalAndValue,
        );
      });
      if (
        decision === "features" &&
        (GOAL_ONLY_FEATURE_REGEX.test(groundedValue) || isGoalContext)
      ) {
        decision = "other";
        label = "unclear";
        reason = "Goal, not a deliverable";
      } else if (
        decision === "features" &&
        isQualityOnlyFeature(groundedValue)
      ) {
        decision = "other";
        label = "unclear";
        reason = "quality-only attribute, not a deliverable";
      } else if (
        decision === "features" &&
        DELIVERY_STEP_FEATURE_REGEX.test(groundedValue)
      ) {
        decision = "other";
        label = "unclear";
        reason = "delivery step, not a product feature";
      }

      // Category gates: a confirmed point must carry the evidence its decision needs.
      // Requests to the freelancer are not requirements, whatever the decision.
      if (label === "confirmed" && subLabel !== "excluded") {
        if (isAskedOfFreelancer(request, spans, effectiveValue, clauses)) {
          label = "unclear";
          decision = "other";
          reason = ASKED_OF_YOU_REASON;
        } else if (
          decision === "features" &&
          (isTechOnly(effectiveValue) || isFileFormatOnly(effectiveValue))
        ) {
          // "CSS, HTML5, jQuery" or "vector and raster files" is platform/formats, not a feature.
          decision = "platform";
        } else if (
          decision === "budget" &&
          !isConcreteBudget(effectiveValue, spansText, clauseTexts)
        ) {
          label = "unclear";
          reason = "no amount given";
        } else if (
          decision === "deadline" &&
          !hasConcreteDeadline(effectiveValue)
        ) {
          label = "unclear";
          reason = "no concrete date given";
        } else if (decision === "pages" && !isConcretePages(sentenceText)) {
          label = "unclear";
          reason = "no page count or page list given";
        } else if (
          decision === "design_style" &&
          findVagueTerms(spansText).length > 0
        ) {
          label = "unclear";
          reason = "vague style words";
        } else if (
          decision === "content_provider" &&
          !CONTENT_PROVIDER_REGEX.test(sentenceText)
        ) {
          label = "unclear";
          reason = "who provides the content is not stated";
        } else if (
          decision === "revisions" &&
          !hasCountNear(sentenceText, "rounds?|revisions?")
        ) {
          label = "unclear";
          reason = "no number of revision rounds given";
        } else if (
          decision === "payment_terms" &&
          !PAYMENT_TERMS_REGEX.test(sentenceText)
        ) {
          label = "unclear";
          reason = "no payment schedule given";
        } else if (
          decision === "hosting_domain" &&
          !HOSTING_DOMAIN_REGEX.test(sentenceText)
        ) {
          label = "unclear";
          reason = "no domain or hosting detail given";
        }
      }

      // Policy: a detected vague term anywhere in a candidate value caps the whole
      // point at Unclear, even if the same value also names concrete work ("basic
      // SEO", "easy content updates"). This applies to every decision; design_style
      // keeps its more specific vague-style reason above.
      if (label === "confirmed" && findVagueTerms(groundedValue).length > 0) {
        label = "unclear";
        reason = VAGUE_WORDING_REASON;
      }

      // AI "unclear" stays at most unclear, using its sanitised note as the reason.
      if (label === "confirmed" && point.suggested_label === "unclear") {
        label = "unclear";
        const safeNote = sanitiseAiNote(point.note);
        if (safeNote) {
          reason = safeNote;
        }
    }

    points.push({
      id: `p${points.length + 1}`,
      decision,
      value: effectiveValue,
      label,
      ...(subLabel !== undefined ? { subLabel } : {}),
      ...(reason !== undefined ? { reason } : {}),
      quotes: matchedQuotes,
      spans,
      snapped,
      source: point.source ?? "ai",
    });
  }

  // The same quote and value already listed under a specific decision is not repeated under
  // "other" ("builds trust" under both features and other).
  const sameSpans = (a: VerifiedPoint, b: VerifiedPoint): boolean =>
    a.spans.length === b.spans.length &&
    a.spans.every((s, i) => s.start === b.spans[i].start && s.end === b.spans[i].end);
  const kept = points.filter((p) => {
    const duplicate =
      p.decision === "other" &&
      points.some(
        (o) =>
          o !== p &&
          (o.decision !== "other" || o.id < p.id) &&
          sameSpans(o, p) &&
          normalise(o.value).text.trim() === normalise(p.value).text.trim(),
      );
    if (duplicate) {
      dropped.push({
        point: aiPoints.find((a) => a.decision === "other" && a.value === p.value) ?? {
          decision: p.decision,
          value: p.value,
          suggested_label: p.label,
          quotes: p.quotes,
        },
        reason: "already listed under another decision",
      });
    }
    return !duplicate;
  });
  kept.forEach((p, idx) => {
    p.id = `p${idx + 1}`;
  });

  markConflicts(kept);

  return { points: kept, dropped };
}
