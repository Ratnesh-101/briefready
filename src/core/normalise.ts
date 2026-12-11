import type { Span } from "./types";

export type Normalised = {
  text: string;
  /** toOriginal[i] = index in the original string of normalised char i */
  toOriginal: number[];
};

const NUMBER_WORDS: Record<string, string> = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  thirteen: "13",
  fourteen: "14",
  fifteen: "15",
  sixteen: "16",
  seventeen: "17",
  eighteen: "18",
  nineteen: "19",
  twenty: "20",
  thirty: "30",
  forty: "40",
  fifty: "50",
  sixty: "60",
  seventy: "70",
  eighty: "80",
  ninety: "90",
  hundred: "100",
  // Hindi / Hinglish unambiguous number words
  ek: "1",
  teen: "3",
  chaar: "4",
  paanch: "5",
  panch: "5",
  chhe: "6",
  chhah: "6",
  saat: "7",
  aath: "8",
  nau: "9",
  das: "10",
};

// Hinglish number words that collide with common English/code words ("do", "char")
// and are converted ONLY when directly followed by a unit word.
const UNIT_GATED_NUMBER_WORDS: Record<string, string> = {
  do: "2",
  char: "4",
};

const UNIT_WORDS = new Set([
  "page",
  "pages",
  "revision",
  "revisions",
  "round",
  "rounds",
  "din",
  "day",
  "days",
  "hafta",
  "hafte",
  "week",
  "weeks",
  "mahina",
  "mahine",
  "month",
  "months",
  "saal",
  "year",
  "years",
  "ghanta",
  "ghante",
  "hour",
  "hours",
  "section",
  "sections",
  "screen",
  "screens",
  "product",
  "products",
  "feature",
  "features",
  "item",
  "items",
  "tab",
  "tabs",
  "hazaar",
  "hazar",
  "lakh",
  "lakhs",
]);

// English words directly before "do" that indicate the English verb rather than Hinglish "2".
const ENGLISH_DO_PREV_WORDS = new Set([
  "can",
  "could",
  "will",
  "would",
  "should",
  "shall",
  "may",
  "might",
  "must",
  "to",
  "not",
  "don't",
  "dont",
  "didn't",
  "didnt",
  "doesn't",
  "doesnt",
  "please",
  "pls",
  "plz",
  "let's",
  "lets",
  "let",
  "help",
  "also",
  "just",
  "we",
  "i",
  "you",
  "they",
  "he",
  "she",
  "it",
  "only",
  "even",
]);

const HINGLISH_RANGE_SECOND_NUMBERS = new Set([
  "teen",
  "char",
  "paanch",
  "panch",
]);

function peekPrevWord(original: string, fromIndex: number): string | null {
  let k = fromIndex - 1;
  while (k >= 0 && /\s/.test(original[k])) {
    k -= 1;
  }
  if (k < 0 || !/[a-zA-Z']/.test(original[k])) {
    return null;
  }
  const end = k + 1;
  while (k >= 0 && /[a-zA-Z']/.test(original[k])) {
    k -= 1;
  }
  return original
    .slice(k + 1, end)
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase();
}

function peekNextUnitWordWithOffset(
  original: string,
  fromIndex: number,
): { word: string; endIndex: number } | null {
  let k = fromIndex;
  if (original[k] === "-") {
    k += 1;
  } else if (k < original.length && /\s/.test(original[k])) {
    while (k < original.length && /\s/.test(original[k])) {
      k += 1;
    }
  } else {
    return null;
  }

  if (k >= original.length || !/[a-zA-Z]/.test(original[k])) {
    return null;
  }
  const wordStart = k;
  while (k < original.length && /[a-zA-Z]/.test(original[k])) {
    k += 1;
  }
  if (isWordChar(original[k])) {
    return null;
  }
  return { word: original.slice(wordStart, k).toLowerCase(), endIndex: k };
}

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[a-zA-Z0-9_]/.test(ch);
}

function normaliseChar(ch: string): string {
  if (ch === "\u2018" || ch === "\u2019") return "'";
  if (ch === "\u201C" || ch === "\u201D") return '"';
  if (ch === "\u2013" || ch === "\u2014") return "-";
  return ch.toLowerCase();
}

type NormalisedWithBounds = Normalised & {
  /** toOriginalEnd[i] = exclusive end index in the original string of the token/grapheme that produced normalised char i */
  toOriginalEnd: number[];
};

function normaliseWithBounds(original: string): NormalisedWithBounds {
  const outChars: string[] = [];
  const toOriginal: number[] = [];
  const toOriginalEnd: number[] = [];

  let i = 0;
  while (i < original.length) {
    const ch = original[i];

    // 1. Collapse any run of whitespace to a single space mapped to the whitespace span.
    if (/\s/.test(ch)) {
      const firstSpaceIndex = i;
      while (i < original.length && /\s/.test(original[i])) {
        i += 1;
      }
      outChars.push(" ");
      toOriginal.push(firstSpaceIndex);
      toOriginalEnd.push(i);
      continue;
    }

    // 2. Check for a whole-word English number word (e.g. "four" -> "4", but NOT "someone").
    if (/[a-zA-Z]/.test(ch) && !isWordChar(original[i - 1])) {
      let j = i;
      while (j < original.length && /[a-zA-Z]/.test(original[j])) {
        j += 1;
      }
      if (!isWordChar(original[j])) {
        const wordLower = original.slice(i, j).toLowerCase();
        let digits = NUMBER_WORDS[wordLower];
        if (digits === undefined) {
          const gatedDigits = UNIT_GATED_NUMBER_WORDS[wordLower];
          if (gatedDigits !== undefined) {
            const isEnglishVerbDo =
              wordLower === "do" &&
              ENGLISH_DO_PREV_WORDS.has(peekPrevWord(original, i) ?? "");
            if (!isEnglishVerbDo) {
              const nextInfo = peekNextUnitWordWithOffset(original, j);
              if (nextInfo !== null) {
                if (UNIT_WORDS.has(nextInfo.word)) {
                  digits = gatedDigits;
                } else if (
                  wordLower === "do" &&
                  HINGLISH_RANGE_SECOND_NUMBERS.has(nextInfo.word)
                ) {
                  const afterRange = peekNextUnitWordWithOffset(
                    original,
                    nextInfo.endIndex,
                  );
                  if (afterRange !== null && UNIT_WORDS.has(afterRange.word)) {
                    digits = gatedDigits;
                  }
                }
              }
            }
          }
        }
        if (digits !== undefined) {
          for (const digit of digits) {
            outChars.push(digit);
            toOriginal.push(i);
            toOriginalEnd.push(j);
          }
          i = j;
          continue;
        }
      }
    }

    // 3. Normal single-character / surrogate-pair mapping.
    const codePoint = original.codePointAt(i);
    const charLen = codePoint !== undefined && codePoint > 0xffff ? 2 : 1;
    const nextI = i + charLen;
    const mapped = normaliseChar(original.slice(i, nextI));
    for (const mappedChar of mapped) {
      outChars.push(mappedChar);
      toOriginal.push(i);
      toOriginalEnd.push(nextI);
    }
    i = nextI;
  }

  return {
    text: outChars.join(""),
    toOriginal,
    toOriginalEnd,
  };
}

/**
 * Normalises `original` text while tracking a character-by-character index map
 * back to the original string (`toOriginal`).
 *
 * Rules:
 * - Lowercase
 * - Curly quotes -> straight quotes, en/em dashes -> "-"
 * - Runs of whitespace collapse to a single " " mapped to the first whitespace char
 * - Whole-word number words (English one..twenty/thirty/forty/fifty/hundred,
 *   plus Hindi/Hinglish ek..das with unit-word gating for "do" and "char") -> digits
 */
export function normalise(original: string): Normalised {
  const { text, toOriginal } = normaliseWithBounds(original);
  return { text, toOriginal };
}

type WordToken = {
  word: string;
  normStart: number;
  normEnd: number;
};

// Split normalised text into word tokens while trimming leading/trailing punctuation.
function extractWords(normText: string): WordToken[] {
  const tokens: WordToken[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(normText)) !== null) {
    let start = match.index;
    let end = start + match[0].length;

    while (start < end && !/[a-z0-9]/.test(normText[start])) {
      start += 1;
    }
    while (end > start && !/[a-z0-9]/.test(normText[end - 1])) {
      end -= 1;
    }

    if (start < end) {
      tokens.push({
        word: normText.slice(start, end).replace(/(?<=\d),(?=\d)/g, ""),
        normStart: start,
        normEnd: end,
      });
    }
  }

  return tokens;
}

// Count how many of `phraseWords` appear in `windowWords` (respecting duplicates).
function countMatchedWords(
  windowWords: WordToken[],
  phraseWords: string[],
): number {
  const available = new Map<string, number>();
  for (const token of windowWords) {
    available.set(token.word, (available.get(token.word) ?? 0) + 1);
  }

  let matched = 0;
  for (const word of phraseWords) {
    const count = available.get(word) ?? 0;
    if (count > 0) {
      matched += 1;
      available.set(word, count - 1);
    }
  }
  return matched;
}

function mapNormRangeToOriginal(
  normStart: number,
  normEnd: number,
  toOriginal: number[],
  toOriginalEnd: number[],
): Span {
  const start = toOriginal[normStart];
  const end = toOriginalEnd[normEnd - 1];
  return { start, end };
}

/**
 * Returns the spans of every whole-word exact occurrence of `phrase` in `request`
 * (same normalisation as `findInOriginal`). Empty when there is no exact occurrence.
 */
export function findAllExactInOriginal(request: string, phrase: string): Span[] {
  const normReq = normaliseWithBounds(request);
  const target = normalise(phrase).text.trim();
  if (!target || !normReq.text) {
    return [];
  }

  const startsWordChar = /[a-z0-9]/.test(target[0]);
  const endsWordChar = /[a-z0-9]/.test(target[target.length - 1]);
  const spans: Span[] = [];
  let index = normReq.text.indexOf(target);
  while (index !== -1) {
    const end = index + target.length;
    const boundaryBefore =
      !startsWordChar || index === 0 || !/[a-z0-9]/.test(normReq.text[index - 1]);
    const boundaryAfter =
      !endsWordChar ||
      end >= normReq.text.length ||
      !/[a-z0-9]/.test(normReq.text[end]);
    if (boundaryBefore && boundaryAfter) {
      spans.push({
        start: normReq.toOriginal[index],
        end: normReq.toOriginalEnd[end - 1],
      });
    }
    index = normReq.text.indexOf(target, index + 1);
  }
  return spans;
}

/**
 * Finds `phrase` inside `request` and returns its span in the ORIGINAL `request` string.
 *
 * 1. Exact match first: normalise both strings, search via indexOf, map back to original offsets.
 * 2. Snap fallback: slide a word window of length 70%-130% of the phrase's word count;
 *    pick the best window where >= 90% of the phrase's words appear (`snapped: true`).
 * 3. Returns `null` if no match meets the threshold.
 */
export function findInOriginal(
  request: string,
  phrase: string,
): { span: Span; snapped: boolean } | null {
  const normReq = normaliseWithBounds(request);
  const normPhrase = normalise(phrase);
  const target = normPhrase.text.trim();

  if (!target || !normReq.text) {
    return null;
  }

  // 1. Exact match on normalised strings.
  const exactIndex = normReq.text.indexOf(target);
  if (exactIndex !== -1) {
    const span = mapNormRangeToOriginal(
      exactIndex,
      exactIndex + target.length,
      normReq.toOriginal,
      normReq.toOriginalEnd,
    );
    return { span, snapped: false };
  }

  // 2. Snap fallback over normalised request words.
  const phraseTokens = extractWords(target);
  const reqTokens = extractWords(normReq.text);

  if (phraseTokens.length === 0 || reqTokens.length === 0) {
    return null;
  }

  const phraseWords = phraseTokens.map((t) => t.word);
  const minWindowLen = Math.ceil(phraseWords.length * 0.7);
  const maxWindowLen = Math.floor(phraseWords.length * 1.3);

  let bestScore = -1;
  let bestLenDiff = Infinity;
  let bestRange: { first: WordToken; last: WordToken } | null = null;

  for (let winLen = minWindowLen; winLen <= maxWindowLen; winLen += 1) {
    if (winLen <= 0 || winLen > reqTokens.length) {
      continue;
    }

    for (let startIdx = 0; startIdx <= reqTokens.length - winLen; startIdx += 1) {
      const windowSlice = reqTokens.slice(startIdx, startIdx + winLen);
      const matched = countMatchedWords(windowSlice, phraseWords);
      const ratio = matched / phraseWords.length;

      if (ratio < 0.9) {
        continue;
      }

      const lenDiff = Math.abs(winLen - phraseWords.length);
      const isBetter =
        ratio > bestScore || (ratio === bestScore && lenDiff < bestLenDiff);

      if (isBetter) {
        bestScore = ratio;
        bestLenDiff = lenDiff;
        bestRange = {
          first: windowSlice[0],
          last: windowSlice[windowSlice.length - 1],
        };
      }
    }
  }

  if (!bestRange) {
    return null;
  }

  const span = mapNormRangeToOriginal(
    bestRange.first.normStart,
    bestRange.last.normEnd,
    normReq.toOriginal,
    normReq.toOriginalEnd,
  );
  return { span, snapped: true };
}
