/**
 * A half-open character range [start, end) in the ORIGINAL input string.
 * `start` is inclusive and `end` is exclusive, so `text.slice(span.start, span.end)`
 * gives the exact matching substring.
 */
export type Span = { start: number; end: number };

/** Maximum allowed client request length in characters (shared between UI and /api/analyse). */
export const MAX_REQUEST_CHARS = 6000;
