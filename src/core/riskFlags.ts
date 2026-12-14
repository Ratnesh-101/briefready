import * as chrono from "chrono-node";

export function deadlineDaysFromText(text: string, now = new Date()): number | null {
  if (/\b(?:today|tonight|same[\s-]day|aaj)\b/i.test(text)) return 0;
  if (/\b(?:tomorrow|kal\s+tak)\b/i.test(text)) return 1;
  if (/\bparso(?:\s+tak)?\b/i.test(text)) return 2;
  const parsed = chrono.parseDate(text, now);
  if (!parsed) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
  const days = Math.ceil((target - today) / 86_400_000);
  return days >= 0 ? days : null;
}

export function isTightDeadline(text: string, now = new Date()): boolean {
  const days = deadlineDaysFromText(text, now);
  return days !== null && days < 3;
}

export function needsFeasibilityCheck(
  confirmedFeatureCount: number,
  budgetMaxRupees: number | null,
  deadlineText: string,
  now = new Date(),
): boolean {
  return confirmedFeatureCount >= 6 &&
    ((budgetMaxRupees !== null && budgetMaxRupees <= 50_000) || isTightDeadline(deadlineText, now));
}
