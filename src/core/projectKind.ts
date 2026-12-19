import {
  hasHindiNegation,
  hasNegationBefore,
  hasTrailingNegation,
  splitClauses,
} from "./rules";

/**
 * What kind of thing the client asked for. Only "website" gets the website
 * questions (pages, ordering, hosting); the other kinds get tailored templates.
 */
export type ProjectKind = "website" | "web_app" | "mobile_app" | "design_branding";

export const PROJECT_KIND_LABELS: Record<ProjectKind, string> = {
  website: "Website",
  web_app: "Web app",
  mobile_app: "Mobile app",
  design_branding: "Design & branding",
};

/**
 * Normalises a raw project kind string (including legacy `"branding"` and eval `"design"`)
 * into a valid `ProjectKind`, or `null` when unknown or empty.
 */
export function normalizeProjectKind(raw: unknown): ProjectKind | null {
  if (typeof raw !== "string") {
    return null;
  }
  switch (raw.trim().toLowerCase()) {
    case "website":
      return "website";
    case "web_app":
      return "web_app";
    case "mobile_app":
      return "mobile_app";
    case "design_branding":
    case "branding":
    case "design":
      return "design_branding";
    default:
      return null;
  }
}

const WEBSITE_WORDS =
  /\b(website|web site|webpage|web page|site|landing page|online store|online shop|e-?commerce|ecommerce)\b/i;

const ECOMMERCE_STOREFRONT_WORDS =
  /\b(e-?commerce|ecommerce|online store|online shop|checkout|shopping cart|cart|payment gateways?|razorpay|shopify|woocommerce)\b/i;

/**
 * Strong web-app signals: backend/architecture words (APIs, auth, database,
 * SaaS, CRM, roles, multi-tenant) plus per-user product features: logins and
 * sign-ins, user accounts, dashboards, member portals, membership or members-only
 * areas, booking/appointment systems with an admin side, internal tools.
 * E-commerce storefronts are excluded separately before this is consulted.
 */
const STRONG_WEB_APP_WORDS =
  /\b(web apps?|web applications?|saas|crm|apis?|rest apis?|graphql|auth(?:entication|orization)?|oauth|jwt|rbac|databases?|multi-?tenant|user roles?|role[- ]based|gated (?:user )?(?:area|portal)|(?:client|customer|member)\s+(?:web\s+)?portals?|portals?\s+in\s+(?:the\s+)?browser|log-?ins?|logs?\s+in|logg(?:ed|ing)\s+in|sign-?ins?|signs?\s+in|accounts?|dashboards?|memberships?|members?[-\s]only|members?\s+areas?|book(?:ing)?\s+(?:systems?|platforms?|appointments?)|appointments?\s+(?:systems?|booking|scheduling)|scheduling\s+systems?|admin\s+(?:side|section|area|console|portal)|internal\s+tools?|browser[- ]based\s+(?:systems?|tools?|platforms?)|(?:run|runs|running|work|works|open|use)\s+(?:in|from)\s+(?:the\s+|a\s+|any\s+)?brows[ae]r|web\s+(?:platform|portal|system)|dashbords?)\b/i;

const EXPLICIT_WEB_APP_WORDS =
  /\b(?:web apps?|web applications?|web portals?|client (?:web )?portals?|customer (?:web )?portals?|browser[- ]based systems?|more application than brochure|proper web applications?)\b/i;

const KIND_WORDS: [ProjectKind, RegExp][] = [
  [
    "design_branding",
    /\b(logos?|brand identity|branding|graphic design|brand design|logo design|ui\s*\/\s*ux|ux\s*\/\s*ui|ui design|ux design|user interface|wireframes?|mock-?ups?|app screenshots?|ui graphics?|visual identity|brand guidelines?|style guides?|business cards?|visiting cards?|letterheads?|flyers?|brochures?|posters?)\b/i,
  ],
  [
    "mobile_app",
    /\b(mobile apps?|mobile application|android apps?|ios apps?|iphone apps?|play store|app store)\b/i,
  ],
  [
    "web_app",
    /\b(web apps?|web applications?|web admin|admin panel|admin dashboard|client (?:web )?portals?|customer (?:web )?portals?|web portals?|browser[- ]based systems?|more application than brochure|saas|crm)\b/i,
  ],
];

/**
 * Looser fallback keywords, tried only when nothing in KIND_WORDS matched.
 * A bare "app" ("ek app chahiye", "app banwana/banwani hai", "app for iPhone
 * and Android") means a mobile app unless it belongs to an already-covered
 * phrase (mobile/android/ios/iphone/web app) or a design ask ("app design",
 * "app screens", "app mockups"); extra brand/packaging/Figma wording means
 * design & branding. Negation and already-owned handling still apply.
 */
const FALLBACK_KIND_WORDS: [ProjectKind, RegExp][] = [
  [
    "design_branding",
    /\b(brand kits?|rebrand\w*|packaging design|app design\w*|figma)\b/i,
  ],
  ["design_branding", /\b(?:(?:ui|ux)\s+screens?|screen\s+sets?|high-?fidelity\s+(?:ui|screens?)|zero\s+development|no\s+development|design[- ]only)\b/i],
  ["mobile_app", /\b(?:andr[io]{1,2}d|iphone|ipad)\b/i],
  ["design_branding", new RegExp("(?:\\b(?:cover art|podcast cover)\\b)|(?:\\bsocial media templates\\b)|(?:\\b(?:title|visiting|business)\\s+cards?\\b)|(?:\\b(?:signage|packaging|banner)\\s+design\\b)|(?:\\b(?:brand identity|stationery)\\b)|(?:\\bapp screens? in figma\\b|\\bui mockups?\\b)", "i")],
  ["mobile_app", new RegExp("(?:\\bmobile app\\b)|(?:\\bapp\\s+(?:chahiye|banwana|banwani|banana|banaye)\\b)|(?:\\b(?:humein|hamein|mujhe|muje|humhe)\\s+(?:ek\\s+|an?\\s+)?app\\b)|(?:\\bapp\\b.{0,25}\\b(?:iphone|android|ios)\\b)|(?:\\b(?:play|app)\\s*store\\b)|(?:\\b(?:android|ios)\\s+app\\b)", "i")],
  [
    "mobile_app",
    /(?<!mobile\s)(?<!android\s)(?<!ios\s)(?<!iphone\s)(?<!web\s)(?<!web)\bapps?\b(?!\s+(?:design\w*|screens?|mock-?ups?))/i,
  ],
];

const ALREADY_OWNED_BEFORE_REGEX =
  /(?:\balready\s+(?:have|has|had|got|own)\s+(?:(?:a|an|the|my|our|one)\s+)?|\bpehle\s+se\s+(?:ek\s+)?|\b(?:existing|current)\s+|\b(?:designer|someone|agency|developer)\s+(?:already\s+)?(?:made|designed|did|created|built)\s+(?:(?:our|my|the|a)\s+)?)(?:(?!(?:and|or|need|want|build|create|make|redesign|update)\b)[a-z0-9'-]+\s+){0,2}$/i;

const HEDGED_BEFORE_REGEX =
  /\b(?:maybe|perhaps|possibly|might|optionally|if\s+(?:possible|budget\s+allows|time\s+permits))\b[^.;!?]{0,25}$/i;

const ALREADY_OWNED_AFTER_REGEX =
  /^\s+(?:already\b|(?:is|are|was)\s+already\b|exists?\b|pehle\s+se\b|(?:has|have)\s+been\s+(?:live|up|running)\b|(?:is|are)\s+(?:almost\s+|nearly\s+)?(?:live|done|ready|finished)\b|(?:someday|some\s+day|eventually|later)\b)/i;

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
  const explicitlyRetainedBranding =
    /\b(?:brand(?:ing)?|logos?)\b/i.test(matched) &&
    /\b(?:do not|don't|dont|never)\s+(?:touch|change|update|alter|replace|redesign)\b[^.;!?]{0,45}\b(?:my|our|the)?\s*(?:brand(?:ing)?|logos?)\b/i.test(
      clause,
    );
  if (explicitlyRetainedBranding) {
    return true;
  }
  const hindiNegationTargetsApp =
    /\bapp\s+ki\s+(?:koi\s+)?zarurat\s+nahi\b/i.test(clause);
  const hindiNegatesThisMention =
    hasHindiNegation(clause, { start, end }) &&
    (!hindiNegationTargetsApp || /\bapps?\b/i.test(matched));
  const skipNegation =
    isWebsiteMatch &&
    (NON_WEBSITE_INDICATOR_ONLY_WORDS.test(matched) ||
      /^\s+builder\b/i.test(after));

  if (
    !skipNegation &&
    (hasNegationBefore(clause, start) ||
      hasTrailingNegation(clause, end, start) ||
      hindiNegatesThisMention)
  ) {
    return true;
  }
  // A hedged mention ("maybe a login", "possibly a members area later") is not the request.
  if (HEDGED_BEFORE_REGEX.test(clause.slice(0, start))) {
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
 * website stays a website unless it carries strong web-app signals (logins /
 * accounts, dashboards, portals, membership or members-only areas, booking or
 * appointment systems with an admin side, internal tools, APIs, auth, database,
 * SaaS, CRM) without e-commerce storefront signals; negated or already-owned
 * mentions ("no login needed", "don't need a dashboard", "already have a
 * portal", "existing dashboard") are ignored. Otherwise the kind whose active
 * words come first wins,
 * so "logo for my mobile app" is design_branding.
 * A looser keyword fallback (bare "app"; brand-kit / rebrand / packaging /
 * Figma wording) runs after KIND_WORDS, before the web-app-signal check and
 * the website default.
 */
export function projectKindOf(text: string): ProjectKind {
  const websiteIndex = findFirstActiveMatch(text, WEBSITE_WORDS, true);
  if (websiteIndex !== null) {
    // The first deliverable the client names is the main one: "an app ... and also a small website" is an app.
    const plainWebsiteIndex = findFirstActiveMatch(text, /\b(website|web site|webpage|web page|site|landing page)\b/i);
    let earlier: { kind: ProjectKind; index: number } | null = null;
    for (const [kind, pattern] of [...KIND_WORDS, ...FALLBACK_KIND_WORDS]) {
      if (kind === "web_app") continue;
      const index = findFirstActiveMatch(text, pattern);
      if (plainWebsiteIndex !== null && index !== null && index < plainWebsiteIndex && (earlier === null || index < earlier.index)) {
        earlier = { kind, index };
      }
    }
    if (earlier) return earlier.kind;
    const explicitWebApp =
      findFirstActiveMatch(text, EXPLICIT_WEB_APP_WORDS) !== null;
    if (
      explicitWebApp ||
      (findFirstActiveMatch(text, ECOMMERCE_STOREFRONT_WORDS) === null &&
        findFirstActiveMatch(text, STRONG_WEB_APP_WORDS) !== null)
    ) {
      return "web_app";
    }
    return "website";
  }
  let best: { kind: ProjectKind; index: number } | null = null;
  for (const [kind, pattern] of KIND_WORDS) {
    const index = findFirstActiveMatch(text, pattern);
    if (index !== null && (best === null || index < best.index)) {
      best = { kind, index };
    }
  }
  if (best) {
    return best.kind;
  }
  for (const [kind, pattern] of FALLBACK_KIND_WORDS) {
    const index = findFirstActiveMatch(text, pattern);
    if (index !== null && (best === null || index < best.index)) {
      best = { kind, index };
    }
  }
  if (best) {
    return best.kind;
  }
  if (findFirstActiveMatch(text, STRONG_WEB_APP_WORDS) !== null) {
    return "web_app";
  }
  return "website";
}
