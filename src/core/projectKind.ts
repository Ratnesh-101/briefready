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

/**
 * The project kind named in the request. A request that names a website stays a
 * website, even if it also mentions a logo or an admin panel. Otherwise the kind
 * whose words come first wins, so "logo for my mobile app" is branding.
 */
export function projectKindOf(text: string): ProjectKind {
  if (WEBSITE_WORDS.test(text)) {
    return "website";
  }
  let best: { kind: ProjectKind; index: number } | null = null;
  for (const [kind, pattern] of KIND_WORDS) {
    const match = pattern.exec(text);
    if (match && (best === null || match.index < best.index)) {
      best = { kind, index: match.index };
    }
  }
  return best?.kind ?? "website";
}
