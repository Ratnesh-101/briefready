export type MaskResult = {
  masked: string;
  items: {
    kind: "email" | "phone" | "url" | "upi";
    original: string;
    placeholder: string;
  }[];
};

// 1. Emails: standard local@domain.tld (requires a dot after @ so UPI IDs are not caught here; allows 1-char TLDs like a@b.c).
const EMAIL_REGEX =
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]+\b/g;

// 2. URLs: starts with http://, https://, or www. followed by optional non-whitespace characters.
const URL_REGEX = /\b(?:https?:\/\/|www\.)[^\s<>"']*/gi;

// 3. UPI IDs: name@bank with NO dot-word after the @ part (e.g., ravi@oksbi, shop@ok-axis, r@x, 9876543210@ybl).
const UPI_REGEX =
  /\b[a-zA-Z0-9][a-zA-Z0-9._+-]*@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\b(?!\.\w)/g;

// 4. Phone numbers:
//    - International: +<country code> ... with 8 to 15 digits total
//    - Indian 12-digit with 91 prefix (without +): 91 followed by [6-9] and 9 digits
//    - Indian 11-digit with leading 0: 0 followed by [1-9] and 9 digits
//    - 10-digit parenthesized or plain/separated phone numbers (not preceded by currency symbols)
const PHONE_REGEX =
  /(?<![a-zA-Z0-9₹$€£])(?<![₹$€£][ \t]+)(?:\+\d(?:[ \t()-]*\d){7,14}|91[ \t-]?[6-9](?:[ \t-]?\d){9}|0[ \t-]?[1-9](?:[ \t-]?\d){9}|\(\d{3}\)[ \t-]?\d{3}[ \t-]?\d{4}|[1-9](?:[ \t-]?\d){9})\b(?!\d)/g;

// Strip trailing sentence punctuation from a matched URL (e.g., "https://site.com." -> ".").
const TRAILING_URL_PUNCTUATION = /[.,!?;:)\]}"']+$/;

/**
 * Replaces personal information (emails, URLs, UPI IDs, and phone numbers)
 * with safe placeholders before sending text elsewhere.
 *
 * Order matters:
 * 1. email (has a dot after @)
 * 2. url   (may contain digits or @ handles in paths)
 * 3. upi   (runs before phone so 9876543210@ybl becomes [upi], not [phone]@ybl)
 * 4. phone
 */
export function maskPersonalInfo(text: string): MaskResult {
  const items: MaskResult["items"] = [];
  let masked = text;

  // Step 1: Emails -> [email]
  masked = masked.replace(EMAIL_REGEX, (match) => {
    items.push({ kind: "email", original: match, placeholder: "[email]" });
    return "[email]";
  });

  // Step 2: URLs -> [link]
  masked = masked.replace(URL_REGEX, (match) => {
    const cleaned = match.replace(TRAILING_URL_PUNCTUATION, "");
    const trailing = match.slice(cleaned.length);

    // Guard against bare "www." with nothing useful after it, while still masking degenerate "http://" / "https://" tokens.
    if (cleaned.length <= 4 && !/^https?:\/\/$/i.test(cleaned)) {
      return match;
    }

    items.push({ kind: "url", original: cleaned, placeholder: "[link]" });
    return `[link]${trailing}`;
  });

  // Step 3: UPI IDs -> [upi]
  masked = masked.replace(UPI_REGEX, (match) => {
    items.push({ kind: "upi", original: match, placeholder: "[upi]" });
    return "[upi]";
  });

  // Step 4: Phone numbers -> [phone]
  masked = masked.replace(PHONE_REGEX, (match, offset: number, full: string) => {
    const digitsOnly = match.replace(/\D/g, "");

    // International numbers must have 8-15 digits; domestic/country-prefixed numbers have 10-12 digits.
    if (digitsOnly.length < 8 || digitsOnly.length > 15) {
      return match;
    }

    // Guard against large unprefixed amounts written with trailing currency words (e.g. "2000000000 rupees").
    if (
      !/^\+/.test(match) &&
      /^[ \t]*(?:rupees|rs\.?|inr)\b/i.test(full.slice(offset + match.length))
    ) {
      return match;
    }

    items.push({ kind: "phone", original: match, placeholder: "[phone]" });
    return "[phone]";
  });

  return { masked, items };
}
