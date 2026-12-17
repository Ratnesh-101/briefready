import { normalizeDedupeText } from "./brief";

/** Remove reply fragments the user previously chose to ignore for this request, and dedupe by normalized text. */
export function filterIgnoredReplyParts(unused: string[], ignored: string[]): string[] {
  const seen = new Set(ignored.map(normalizeDedupeText));
  const result: string[] = [];
  for (const part of unused) {
    const key = normalizeDedupeText(part);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(part);
    }
  }
  return result;
}
