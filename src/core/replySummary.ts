import type { UnresolvedItem } from "./replyparser";

export function countOpenStatusDecisions(
  openQuestionCount: number,
  missingDecisionCount: number,
  openToConfirmCount = 0,
): number {
  return Math.max(openQuestionCount, missingDecisionCount, openToConfirmCount);
}

export function formatReplySummary(
  appliedCount: number,
  unresolved: readonly UnresolvedItem[],
  openQuestionCount: number,
): string {
  const parts: string[] = [];
  if (appliedCount > 0) {
    parts.push(`Applied ${appliedCount} ${appliedCount === 1 ? "answer" : "answers"}`);
  }
  const hedged = unresolved.filter((item) => item.hedge !== undefined);
  if (appliedCount === 0 && hedged.length > 0) {
    parts.push(`Understood but hedged: ${hedged.map((item) => item.token).join(", ")}`);
  }
  parts.push(`${openQuestionCount} ${openQuestionCount === 1 ? "question" : "questions"} still open`);
  const notUnderstood = unresolved.filter(
    (item) => item.hedge === undefined && item.reason !== "no answer found",
  ).length;
  if (notUnderstood > 0) parts.push(`${notUnderstood} not understood`);
  return parts.join("; ");
}
