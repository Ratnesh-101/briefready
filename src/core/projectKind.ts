import {
  hasHindiNegation,
  hasNegationBefore,
  hasTrailingNegation,
  splitClauses,
} from "./rules";

/**
 * What kind of thing the client asked for. Only "website" gets the website
 * questions (pages, ordering, hosting); the other kinds get generic ones.
 */
export type ProjectKind = "website" | "mobile_app" | "branding" | "web_app";

const WEBSITE_WORDS =
  /\b(website|web site|webpage|web page|landing page|online store|online shop|e-?commerce|ecommerce)\b/i;

const KIND_WORDS: [ProjectKind, RegExp][] = [
  ["branding", /\b(logos?|brand identity|branding|graphic design|brand design|logo design|business cards?|visiting cards?|letterheads?|flyers?|brochures?|posters?)\b/i],
  ["mobile_app", /\b(mobile apps?|mobile application|android apps?|ios apps?|iphone apps?|play store|app store)\b/i],
  ["web_app", /\b(web apps?|web application|web admin|admin panel|admin dashboard|saas|crm)\b/i],
];

const ALREADY_OWNED_BEFORE_REGEX =
  /(?:\balready\s+(?:have|has|had|got|own)\s+(?:(?:a|an|the|my|our|one)\s+)?|\bpehle\s+se\s+(?:ek\s+)?)(?:(?!(?:and|or|need|want|build|create|make|redesign|update)\b)[a-z0-9'-]+\s+){0,2}$/i;

const ALREADY_OWNED_AFTER_REGEX =
  /^\s+(?:already\b|(?:is|are|was)\s+already\b|exists?\b|pehle\s+se\b)/i;

const REDESIGN_REQUEST_REGEX =
  /\b(?:redesign(?:ed|ing)?|revamp(?:ed|ing)?|redo(?:ing)?|rebuild(?:ing)?|rebuilt|overhaul(?:ed|ing)?)\b|\bupdate\b(?!\s+(?:the\s+|my\s+|our\s+)?(?:logos?|apps?|brand(?:ing)?|brochures?|flyers?|posters?)\b)/i;

const NON_WEBSITE_INDICATOR_ONLY_WORDS =
  /^(?:e-?commerce|ecommerce|online\s+store|online\s+shop)$/i;

function isInactiveKindMention(
  clause: string,
  start: number,
  end: number,
  fullText: string,
  isWebsiteMatch: boolean,
): boolean {
  const matched = clause.slice(start, end);
  const after = clause.slice(end);
  const skipNegation =
    isWebsiteMatch &&
    (NON_WEBSITE_INDICATOR_ONLY_WORDS.test(matched) ||
      /^\s+builder\b/i.test(after));

  if (
    !skipNegation &&
    (hasNegationBefore(clause, start) ||
      hasTrailingNegation(clause, end, start) ||
      hasHindiNegation(clause, { start, end }))
  ) {
    return true;
  }
  if (isWebsiteMatch && REDESIGN_REQUEST_REGEX.test(fullText)) {
    return false;
  }
  const before = clause.slice(0, start);
  return (
    ALREADY_OWNED_BEFORE_REGEX.test(before) ||
    ALREADY_OWNED_AFTER_REGEX.test(after)
  );
}

function findFirstActiveMatch(
  text: string,
  pattern: RegExp,
  isWebsiteMatch = false,
): number | null {
  const globalFlags = pattern.flags.includes("g")
    ? pattern.flags
    : `${pattern.flags}g`;
  for (const clauseSpan of splitClauses(text)) {
    const clause = text.slice(clauseSpan.start, clauseSpan.end);
    const regex = new RegExp(pattern.source, globalFlags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(clause)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (!isInactiveKindMention(clause, start, end, text, isWebsiteMatch)) {
        return clauseSpan.start + start;
      }
    }
  }
  return null;
}

/**
 * The project kind named in the request. A request that names an active (wanted)
 * website stays a website, even if it also mentions a logo or an admin panel;
 * negated or already-owned mentions ("don't need a website", "already have a
 * website") are ignored. Otherwise the kind whose active words come first wins,
 * so "logo for my mobile app" is branding.
 */
export function projectKindOf(text: string): ProjectKind {
  if (findFirstActiveMatch(text, WEBSITE_WORDS, true) !== null) {
    return "website";
  }
  let best: { kind: ProjectKind; index: number } | null = null;
  for (const [kind, pattern] of KIND_WORDS) {
    const index = findFirstActiveMatch(text, pattern);
    if (index !== null && (best === null || index < best.index)) {
      best = { kind, index };
    }
  }
  return best?.kind ?? "website";
}
