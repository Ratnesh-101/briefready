/** Pick one consistent result snapshot for every panel in the workspace. */
export function selectDisplayedResult<T>(
  beforeReply: T | null,
  afterReply: T | null,
  version: "v1" | "v2",
  hasReply: boolean,
): T | null {
  return hasReply && version === "v1" ? beforeReply : afterReply;
}
