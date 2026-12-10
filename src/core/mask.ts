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

// 1. Emails: standard local@domain.tld (requires a dot after @ so UPI IDs are not caught here; allows 1-char TLDs like a@b.c).
const EMAIL_REGEX =
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]+\b/g;

// 2. URLs: starts with http://, https://, or www. followed by optional non-whitespace characters.
const URL_REGEX = /\b(?:https?:\/\/|www\.)[^\s<>"']*/gi;

// 3. UPI IDs: name@bank with NO dot-word after the @ part (e.g., ravi@oksbi, shop@ok-axis, r@x, 9876543210@ybl).
const UPI_REGEX =
  /\b[a-zA-Z0-9][a-zA-Z0-9._+-]*@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\b(?!\.\w)/g;

// 4. Indian GSTIN: 15 chars = 2 digits + PAN (5 letters, 4 digits, 1 letter) + 1 alnum + Z + 1 alnum.
const GSTIN_REGEX =
  /(?<![a-zA-Z0-9])[0-9]{2}[a-zA-Z]{5}[0-9]{4}[a-zA-Z][a-zA-Z0-9][zZ][a-zA-Z0-9](?![a-zA-Z0-9])/g;

// 5. Indian PAN: 5 letters, 4 digits, 1 letter.
const PAN_REGEX = /(?<![a-zA-Z0-9])[a-zA-Z]{5}[0-9]{4}[a-zA-Z](?![a-zA-Z0-9])/g;

// 6. Indian IFSC: 4 letters, literal '0', 6 alphanumeric chars.
const IFSC_REGEX =
  /(?<![a-zA-Z0-9])[a-zA-Z]{4}0[a-zA-Z0-9]{6}(?![a-zA-Z0-9])/g;

// 7. Bank account numbers: 9-18 digits when triggered by account / a/c / acct within 25 chars before it.
const ACCOUNT_NUMBER_REGEX =
  /(?<![a-zA-Z0-9₹$€£+])(?<![₹$€£][ \t]+)\d{9,18}(?![a-zA-Z0-9])/g;
const ACCOUNT_TRIGGER_REGEX =
  /(?<![a-zA-Z0-9])(?:account|a\/c|acct\.?)(?![a-zA-Z0-9])/i;

// 8. Aadhaar: 4-4-4 grouped with spaces/dashes, or 12 plain digits not starting with 0/1.
const AADHAAR_GROUPED_REGEX =
  /(?<![a-zA-Z0-9₹$€£+])(?<![₹$€£][ \t]+)(?<!\+\d{1,3}[ \t-])(?<!\d[ \t-])\d{4}[ \t-]\d{4}[ \t-]\d{4}(?![ \t-]\d)(?![a-zA-Z0-9])/g;
const AADHAAR_PLAIN_REGEX =
  /(?<![a-zA-Z0-9₹$€£+])(?<![₹$€£][ \t]+)[2-9]\d{11}(?![a-zA-Z0-9])/g;
const AADHAAR_TRIGGER_REGEX =
  /(?<![a-zA-Z0-9])(?:aadha?ar|uid)(?![a-zA-Z0-9])/i;

// 9. Phone numbers:
//    - International: +<country code> ... with 8 to 15 digits total
//    - Indian 12-digit with 91 prefix (without +): 91 followed by [6-9] and 9 digits
//    - Indian 11-digit with leading 0: 0 followed by [1-9] and 9 digits
//    - 10-digit parenthesized or plain/separated phone numbers (not preceded by currency symbols)
const PHONE_REGEX =
  /(?<![a-zA-Z0-9₹$€£])(?<![₹$€£][ \t]+)(?:\+\d(?:[ \t()-]*\d){7,14}|91[ \t-]?[6-9](?:[ \t-]?\d){9}|0[ \t-]?[1-9](?:[ \t-]?\d){9}|\(\d{3}\)[ \t-]?\d{3}[ \t-]?\d{4}|[1-9](?:[ \t-]?\d){9})\b(?!\d)/g;

// 10. Indian PIN codes: 6 digits preceded by pin / pincode / PIN code (no city/state name required).
const PIN_CODE_REGEX =
  /(?<![a-zA-Z0-9])((?:pin(?:\s*-?\s*code|\s+no\.?|\s+number)?|pincode)\s*[:=-]?\s*)(\d{6})(?![a-zA-Z0-9])/gi;

// Strip trailing sentence punctuation from a matched URL (e.g., "https://site.com." -> ".").
const TRAILING_URL_PUNCTUATION = /[.,!?;:)\]}"']+$/;

function hasLeadingCurrencyWord(full: string, offset: number): boolean {
  const before = full.slice(Math.max(0, offset - 10), offset);
  return /(?:^|[^a-zA-Z0-9])(?:inr|rs\.?)[ \t]*$/i.test(before);
}

function hasTrailingCurrencyWord(full: string, afterOffset: number): boolean {
  return /^[ \t]*(?:rupees|rs\.?|inr)\b/i.test(full.slice(afterOffset));
}

function getTriggerWindow(full: string, offset: number): string {
  const raw = full.slice(Math.max(0, offset - 25), offset);
  // Stop at prior placeholders or clause boundaries (while keeping "no." / "acct." abbreviations intact).
  const parts = raw.split(/[,;!?\r\n\]]|(?<!\bno|\bacct)\.(?=\s)/i);
  return parts[parts.length - 1] ?? "";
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
      const before = getTriggerWindow(full, offset);
      if (!ACCOUNT_TRIGGER_REGEX.test(before)) {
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
