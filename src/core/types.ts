/**
 * A half-open character range [start, end) in the ORIGINAL input string.
 * `start` is inclusive and `end` is exclusive, so `text.slice(span.start, span.end)`
 * gives the exact matching substring.
 */
export type Span = { start: number; end: number };
