/** Remove reply fragments the user previously chose to ignore for this request. */
export function filterIgnoredReplyParts(unused: string[], ignored: string[]): string[] {
  const ignoredSet = new Set(ignored);
  return unused.filter((part) => !ignoredSet.has(part));
}
