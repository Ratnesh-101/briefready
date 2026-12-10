export type MaskResult = {
  masked: string;
  items: {
    kind: "email" | "phone" | "url" | "upi";
    original: string;
    placeholder: string;
  }[];
};

// 1. Emails: standard local@domain.tld (requires a dot after @ so UPI IDs are not caught here).
const EMAIL_REGEX =
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}\b/g;

// 2. URLs: starts with http://, https://, or www. followed by non-whitespace characters.
const URL_REGEX = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;

// 3. UPI IDs: name@bank with NO dot-word after the @ part (e.g., ravi@oksbi, 9876543210@ybl).
const UPI_REGEX = /\b[a-zA-Z0-9][a-zA-Z0-9._+-]*@[a-zA-Z0-9]{2,}\b(?!\.\w)/g;

// 4. Phone numbers:
//    - International: +<country code> ... with 8 to 15 digits total
//    - Indian 10-digit mobile: starts with 6-9, allows spaces or dashes between digits
const PHONE_REGEX =
  /(?<![a-zA-Z0-9])(?:\+\d(?:[ \t()-]*\d){7,14}|(?<![₹$€£])[6-9](?:[ \t-]?\d){9})\b(?!\d)/g;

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

    // Guard against bare "http://" or "www." with nothing useful after it.
    if (cleaned.length <= 4 || /^https?:\/\/$/i.test(cleaned)) {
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
  masked = masked.replace(PHONE_REGEX, (match) => {
    const digitsOnly = match.replace(/\D/g, "");

    // International numbers must have 8-15 digits; domestic numbers have 10 digits.
    if (digitsOnly.length < 8 || digitsOnly.length > 15) {
      return match;
    }

    items.push({ kind: "phone", original: match, placeholder: "[phone]" });
    return "[phone]";
  });

  return { masked, items };
}
