import {
  applyNameAndAddressMasks,
  detectNamesAndAddresses,
} from "./maskNames";

export type SensitiveIdKind =
  | "aadhaar"
  | "pan"
  | "gstin"
  | "ifsc"
  | "account"
  | "pin";

export type MaskResult = {
  masked: string;
  items: {
    kind: "email" | "phone" | "url" | "upi";
    original: string;
    placeholder: string;
  }[];
  /**
   * Best-effort masked Indian ID/financial identifiers. Kept separate from `items`
   * so `MaskResult["items"][number]["kind"]` remains compatible with callers outside `src/core`.
   */
  sensitiveItems?: {
    kind: SensitiveIdKind;
    original: string;
    placeholder: string;
  }[];
};

const SPACE_CHARS = " \\t\\u00A0\\u202F\\u2009";
const DASH_CHARS = "\\-\\u2013\\u2014";
const SEP_CHARS = `${SPACE_CHARS}${DASH_CHARS}`;

// 1. Emails: Unicode-capable local@domain.tld (requires a dot after @ so UPI IDs are not caught here; allows 1-char TLDs like a@b.c).
const SPELLED_DIGITS_REGEX =
  /\b(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)(?:[\s,-]+|\b)){9,}/gi;
const WORDED_EMAIL_REGEX =
  /\b[a-z0-9_%+-]+(?:\s+dot\s+[a-z0-9_%+-]+)*\s+at\s+[a-z0-9-]+(?:\s+dot\s+[a-z0-9-]+)*\s+dot\s+(?:com|in|org|net|co|edu|io|info|gov)\b/gi;
const OBFUSCATED_EMAIL_REGEX =
  /(?<![\p{L}\p{M}\p{N}])[\p{L}\p{M}\p{N}_%+-][\p{L}\p{M}\p{N}._%+-]*\s*[\[(]\s*at\s*[\])]\s*[\p{L}\p{M}\p{N}-]+(?:(?:\s*[\[(]\s*dot\s*[\])]\s*|\.)[\p{L}\p{M}\p{N}-]+)+/giu;
const SOCIAL_HANDLE_REGEX = /(^|[\s(])(@[A-Za-z0-9_][A-Za-z0-9_.]{1,28}[A-Za-z0-9_])(?![A-Za-z0-9_.]*@)/g;
const EMAIL_REGEX =
  /(?<![\p{L}\p{M}\p{N}])[\p{L}\p{M}\p{N}_%+-][\p{L}\p{M}\p{N}._%+-]*@[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)*\.[\p{L}\p{M}]+(?![\p{L}\p{M}\p{N}])/gu;

// 2. URLs: starts with http://, https://, or www., or a bare domain with a known web TLD.
const URL_REGEX =
  /(?<![\p{L}\p{M}\p{N}])(?:https?:\/\/|www\.)[^\s<>"']*|\b(?<![@._-])(?=(?:[a-zA-Z0-9-]{2,}\.|(?:t\.me|x\.com|g\.co)\/))[a-zA-Z0-9-]*[a-zA-Z][a-zA-Z0-9-]*(?:\.[a-zA-Z0-9-]+)*\.(?:com|in|co\.in|org\.in|net\.in|org|net|io|ai|app|dev|co|me|biz|info|shop|store|site|online|tech|xyz|edu|gov|uk|us|ca|au|de|fr)(?![a-zA-Z0-9_-])(?:[\/?#][^\s<>"']*)?/giu;

// 3. UPI IDs: name@bank with NO dot-word after the @ part (e.g., ravi@oksbi, _ravi@oksbi, shop@ok-axis, r@x, 9876543210@ybl).
const UPI_REGEX =
  /(?<![\p{L}\p{M}\p{N}_])[\p{L}\p{M}\p{N}_][\p{L}\p{M}\p{N}._+-]*@[\p{L}\p{M}\p{N}](?:[\p{L}\p{M}\p{N}-]*[\p{L}\p{M}\p{N}])?(?![\p{L}\p{M}\p{N}]|\.[\p{L}\p{M}\p{N}])/gu;

// 4. Indian GSTIN: 15 chars = 2 digits + PAN (5 letters, 4 digits, 1 letter) + 1 alnum + Z + 1 alnum.
const GSTIN_REGEX =
  /(?<![a-zA-Z0-9])[0-9]{2}[a-zA-Z]{5}[0-9]{4}[a-zA-Z][a-zA-Z0-9][zZ][a-zA-Z0-9](?![a-zA-Z0-9])/g;

// 5. Indian PAN: 5 letters, 4 digits, 1 letter.
const PAN_REGEX = /(?<![a-zA-Z0-9])[a-zA-Z]{5}[0-9]{4}[a-zA-Z](?![a-zA-Z0-9])/g;

// 6. Indian IFSC: 4 letters, literal '0', 6 alphanumeric chars.
const IFSC_REGEX =
  /(?<![a-zA-Z0-9])[a-zA-Z]{4}0[a-zA-Z0-9]{6}(?![a-zA-Z0-9])/g;

// 7. Bank account numbers: 9-18 digits (contiguous or grouped with spaces/dashes) when triggered by account / a/c / acct before it.
const ACCOUNT_NUMBER_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}₹$€£+])(?<![₹$€£][${SPACE_CHARS}]+)(?:\\d{9,18}|(?:\\d{3,8}[${SEP_CHARS}]){1,4}\\d{2,8})(?![\\p{L}\\p{N}])`,
  "gu",
);
const ACCOUNT_TRIGGER_REGEX =
  /(?<![a-zA-Z0-9])(?:account|a\/c|acct\.?)(?![a-zA-Z0-9])/i;
const ACCOUNT_LABELED_TRIGGER_REGEX =
  /(?<![a-zA-Z0-9])(?:account\s+(?:holder|name|no\.?|number)|(?:account|a\/c|acct\.?)\s*(?:holder|name|no\.?|number)?\s*[:=,-])/i;
const NON_ACCOUNT_LEADING_REGEX =
  /(?:order|invoice|ticket|ref|code|id|sku|serial|batch|pin(?:code)?|budget|price|cost|amount|total|balance|limit|phone|mobile|mob\.?|whatsapp|tel|call)\s*(?:no\.?|number|#|:|=|-)?\s*$/i;

// 8. Aadhaar: 4-4-4 grouped with spaces/dashes (including NBSP/en-dash), or 12 plain digits not starting with 0/1.
const AADHAAR_GROUPED_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}₹$€£+])(?<![₹$€£][${SPACE_CHARS}]+)(?<!\\+\\d{1,3}[${SEP_CHARS}])(?<!\\d{2}[${SEP_CHARS}])(?<!\\d[${DASH_CHARS}])\\d{4}[${SEP_CHARS}]\\d{4}[${SEP_CHARS}]\\d{4}(?![${SEP_CHARS}]\\d)(?![\\p{L}\\p{N}])`,
  "gu",
);
const AADHAAR_PLAIN_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}₹$€£+])(?<![₹$€£][${SPACE_CHARS}]+)[2-9]\\d{11}(?![\\p{L}\\p{N}])`,
  "gu",
);
const AADHAAR_TRIGGER_REGEX =
  /(?<![a-zA-Z0-9])(?:aadha?ar|uid)(?![a-zA-Z0-9])/i;

// 9. Phone numbers:
//    - International: +<country code> ... or 00<country code> ... with 8-15 / 11-15 digits
//    - Indian 12-digit with 91 prefix (without +): 91 followed by [6-9] and 9 digits
//    - Indian 11-digit with leading 0: 0 followed by [1-9] and 9 digits
//    - Parenthesized STD/area code (2-5 digits) followed by subscriber digits
//    - Dot-grouped 10-digit or plain/space/dash 10-digit numbers
const PHONE_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}₹$€£])(?<![₹$€£][${SPACE_CHARS}]+)(?:\\+\\d(?:[${SEP_CHARS}().]*\\d){7,14}|00[1-9](?:[${SEP_CHARS}().]*\\d){9,13}|91[${SEP_CHARS}.]?[6-9](?:[${SEP_CHARS}.]?\\d){9}|0[${SEP_CHARS}.]?[1-9](?:[${SEP_CHARS}.]?\\d){9}|\\(\\d{2,5}\\)[${SEP_CHARS}.]?\\d(?:[${SEP_CHARS}.]?\\d){5,9}|(?:[1-9]\\d{2}\\.\\d{3}\\.\\d{4}|[6-9]\\d{4}\\.\\d{5}|[6-9]\\d{3}\\.\\d{3}\\.\\d{3})|[1-9](?:[${SEP_CHARS}]?\\d){9})(?![\\p{L}\\p{N}])`,
  "gu",
);

// 10. Indian PIN codes: 6 digits (or 3-3 spaced) preceded by pin / pincode / PIN code / postal code / zip code (no city/state name required).
const PIN_CODE_REGEX = new RegExp(
  `(?<![a-zA-Z0-9])((?:pincode|pin(?:\\s*-?\\s*code|\\s+no\\.?|\\s+number)?|postalcode|zipcode|(?:postal|zip)(?:\\s*-?\\s*code|\\s+no\\.?|\\s+number))(?:\\s+is(?:\\s*[:=-])?|\\s*[:=-]?)\\s*)(\\d{3}[${SPACE_CHARS}]?\\d{3})(?![a-zA-Z0-9])`,
  "gi",
);

// Strip trailing sentence punctuation from a matched URL (e.g., "https://site.com." -> ".").
const TRAILING_URL_PUNCTUATION = /[.,!?;:)\]}"']+$/;

function hasLeadingCurrencyWord(full: string, offset: number): boolean {
  const before = full.slice(Math.max(0, offset - 10), offset);
  return /(?:^|[^a-zA-Z0-9])(?:inr|rs\.?)[ \t]*$/i.test(before);
}

function hasTrailingCurrencyWord(full: string, afterOffset: number): boolean {
  return /^[ \t]*(?:rupees|rs\.?|inr)\b/i.test(full.slice(afterOffset));
}

function getTriggerWindow(
  full: string,
  offset: number,
  maxLookback = 25,
  splitComma = true,
): string {
  const raw = full.slice(Math.max(0, offset - maxLookback), offset);
  // Stop at prior numeric-ID placeholders or clause boundaries (while keeping "no." / "acct." and non-numeric placeholders like [ifsc]/[email] intact).
  const splitter = splitComma
    ? /[,;!?\r\n]|\[(?:account|aadhaar|phone)\]|(?<!\bno|\bacct)\.(?=\s)/i
    : /[;!?\r\n]|\[(?:account|aadhaar|phone)\]|(?<!\bno|\bacct)\.(?=\s)/i;
  const parts = raw.split(splitter);
  return parts[parts.length - 1] ?? "";
}

function hasAccountTrigger(full: string, offset: number): boolean {
  const immediateClause = getTriggerWindow(full, offset, 25, true);
  if (NON_ACCOUNT_LEADING_REGEX.test(immediateClause)) {
    return false;
  }
  if (ACCOUNT_TRIGGER_REGEX.test(immediateClause)) {
    return true;
  }
  const labeledClause = getTriggerWindow(full, offset, 45, false);
  return ACCOUNT_LABELED_TRIGGER_REGEX.test(labeledClause);
}

/**
 * Replaces personal information (emails, URLs, UPI IDs, phone numbers, and
 * best-effort Indian ID/financial identifiers) with safe placeholders before
 * sending text elsewhere.
 *
 * Order matters:
 * 1. email      (has a dot after @)
 * 2. url        (may contain digits or @ handles in paths)
 * 3. upi        (runs before phone/PAN so 9876543210@ybl becomes [upi])
 * 4. gstin      (contains a PAN substring, so must run before PAN)
 * 5. pan
 * 6. ifsc
 * 7. account    (runs before Aadhaar/phone when account/a/c/acct precedes 9-18 digits)
 * 8. aadhaar    (4-4-4 grouped and triggered 12-digit run before phone; untriggered 12-digit runs after phone so 919876543210 stays [phone])
 * 9. phone
 * 10. pin       (runs last; requires explicit pin/pincode/PIN code trigger)
 */
export function maskPersonalInfo(text: string): MaskResult {
  const items: MaskResult["items"] = [];
  const sensitiveItems: NonNullable<MaskResult["sensitiveItems"]> = [];
  let masked = text;

  // Step 1: Emails -> [email]
  masked = masked.replace(EMAIL_REGEX, (match) => {
    items.push({ kind: "email", original: match, placeholder: "[email]" });
    return "[email]";
  });

  // Step 1b: obfuscated emails written "name [at] host [dot] com" or "name (at) host (dot) com"
  masked = masked.replace(OBFUSCATED_EMAIL_REGEX, (match) => {
    items.push({ kind: "email", original: match, placeholder: "[email]" });
    return "[email]";
  });

  // Step 1a: phone numbers spelled out in words ("nine eight seven six ...", 9 or more digit words)
  masked = masked.replace(SPELLED_DIGITS_REGEX, (match) => {
    items.push({ kind: "phone", original: match.trim(), placeholder: "[phone]" });
    return "[phone] ";
  });

  // Step 1b2: emails written fully in words: "name dot x at host dot com"
  masked = masked.replace(WORDED_EMAIL_REGEX, (match) => {
    items.push({ kind: "email", original: match, placeholder: "[email]" });
    return "[email]";
  });

  // Step 1c: social handles (@name) that are not part of an email
  masked = masked.replace(SOCIAL_HANDLE_REGEX, (_match, lead: string, handle: string) => {
    items.push({ kind: "url", original: handle, placeholder: "[link]" });
    return `${lead}[link]`;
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

  // Step 4: GSTIN -> [gstin] (before PAN because GSTIN embeds a PAN)
  masked = masked.replace(GSTIN_REGEX, (match) => {
    sensitiveItems.push({
      kind: "gstin",
      original: match,
      placeholder: "[gstin]",
    });
    return "[gstin]";
  });

  // Step 5: PAN -> [pan]
  masked = masked.replace(PAN_REGEX, (match) => {
    sensitiveItems.push({
      kind: "pan",
      original: match,
      placeholder: "[pan]",
    });
    return "[pan]";
  });

  // Step 6: IFSC -> [ifsc]
  masked = masked.replace(IFSC_REGEX, (match) => {
    sensitiveItems.push({
      kind: "ifsc",
      original: match,
      placeholder: "[ifsc]",
    });
    return "[ifsc]";
  });

  // Step 7: Bank account numbers -> [account] (9-18 digits with trigger within 25 chars before)
  masked = masked.replace(
    ACCOUNT_NUMBER_REGEX,
    (match, offset: number, full: string) => {
      if (
        hasLeadingCurrencyWord(full, offset) ||
        hasTrailingCurrencyWord(full, offset + match.length)
      ) {
        return match;
      }
      if (!hasAccountTrigger(full, offset)) {
        return match;
      }
      sensitiveItems.push({
        kind: "account",
        original: match,
        placeholder: "[account]",
      });
      return "[account]";
    },
  );

  // Step 8a: 4-4-4 grouped Aadhaar -> [aadhaar] (before phone so 9198 7654 3210 is not treated as phone)
  masked = masked.replace(
    AADHAAR_GROUPED_REGEX,
    (match, offset: number, full: string) => {
      if (
        hasLeadingCurrencyWord(full, offset) ||
        hasTrailingCurrencyWord(full, offset + match.length)
      ) {
        return match;
      }
      sensitiveItems.push({
        kind: "aadhaar",
        original: match,
        placeholder: "[aadhaar]",
      });
      return "[aadhaar]";
    },
  );

  // Step 8b: Plain 12-digit Aadhaar explicitly preceded by aadhaar/aadhar/uid -> [aadhaar]
  masked = masked.replace(
    AADHAAR_PLAIN_REGEX,
    (match, offset: number, full: string) => {
      if (
        hasLeadingCurrencyWord(full, offset) ||
        hasTrailingCurrencyWord(full, offset + match.length)
      ) {
        return match;
      }
      const before = getTriggerWindow(full, offset);
      if (!AADHAAR_TRIGGER_REGEX.test(before)) {
        return match;
      }
      sensitiveItems.push({
        kind: "aadhaar",
        original: match,
        placeholder: "[aadhaar]",
      });
      return "[aadhaar]";
    },
  );

  // Step 9: Phone numbers -> [phone]
  masked = masked.replace(PHONE_REGEX, (match, offset: number, full: string) => {
    const digitsOnly = match.replace(/\D/g, "");

    // International numbers must have 8-15 digits; domestic/country-prefixed numbers have 10-12 digits.
    if (digitsOnly.length < 8 || digitsOnly.length > 15) {
      return match;
    }

    // Guard against unprefixed amounts written with leading/trailing currency words (e.g. "2000000000 rupees").
    if (
      !/^\+/.test(match) &&
      (hasLeadingCurrencyWord(full, offset) ||
        hasTrailingCurrencyWord(full, offset + match.length))
    ) {
      return match;
    }

    items.push({ kind: "phone", original: match, placeholder: "[phone]" });
    return "[phone]";
  });

  // Step 10: Untriggered plain 12-digit Aadhaar (not starting with 0/1, not preceded by currency) -> [aadhaar]
  masked = masked.replace(
    AADHAAR_PLAIN_REGEX,
    (match, offset: number, full: string) => {
      if (
        hasLeadingCurrencyWord(full, offset) ||
        hasTrailingCurrencyWord(full, offset + match.length)
      ) {
        return match;
      }
      sensitiveItems.push({
        kind: "aadhaar",
        original: match,
        placeholder: "[aadhaar]",
      });
      return "[aadhaar]";
    },
  );

  // Step 11: PIN codes (6 digits preceded by pin / pincode / PIN code) -> [pin]
  masked = masked.replace(
    PIN_CODE_REGEX,
    (match, prefix: string, digits: string, offset: number, full: string) => {
      if (hasTrailingCurrencyWord(full, offset + match.length)) {
        return match;
      }
      sensitiveItems.push({
        kind: "pin",
        original: digits,
        placeholder: "[pin]",
      });
      return `${prefix}[pin]`;
    },
  );

  return { masked, items, sensitiveItems };
}

/**
 * Applies both contact/ID masking (`maskPersonalInfo`) and deterministic
 * name/address/PIN masking (`detectNamesAndAddresses` + `applyNameAndAddressMasks`)
 * so persisted drafts and compact previews never expose detected PII.
 */
export function maskAllPersonalInfo(text: string): string {
  if (!text) {
    return text;
  }
  const base = maskPersonalInfo(text).masked;
  const detections = detectNamesAndAddresses(base);
  if (detections.length === 0) {
    return base;
  }
  return applyNameAndAddressMasks(
    base,
    detections,
    detections.map((d) => d.id),
  );
}
