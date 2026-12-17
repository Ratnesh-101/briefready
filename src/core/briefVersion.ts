export type BriefVersion = `v${number}`;

export function isBriefVersion(value: unknown): value is BriefVersion {
  return typeof value === "string" && /^v[1-9]\d*$/.test(value);
}

export function nextBriefVersion(
  latestVersion: BriefVersion,
  hasReply: boolean,
): BriefVersion {
  if (!hasReply) {
    return "v2";
  }
  const num = Number.parseInt(latestVersion.slice(1), 10);
  return `v${Number.isFinite(num) && num >= 2 ? num + 1 : 3}`;
}

/** Pick one consistent result snapshot for every panel in the workspace. */
export function selectDisplayedResult<T>(
  beforeReply: T | null,
  afterReply: T | null,
  version: BriefVersion,
  hasReply: boolean,
): T | null {
  return hasReply && version === "v1" ? beforeReply : afterReply;
}
