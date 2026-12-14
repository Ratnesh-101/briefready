export function hasDiscardableBriefWork(
  edits: Record<string, unknown>,
  labelOverrides: Record<string, unknown>,
  hasReply: boolean,
): boolean {
  return Object.keys(edits).length > 0 || Object.keys(labelOverrides).length > 0 || hasReply;
}

export function shouldConfirmReanalysis(
  hasExistingAnalysis: boolean,
  hasWork: boolean,
): boolean {
  return hasExistingAnalysis && hasWork;
}
