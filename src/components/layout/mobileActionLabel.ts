import type { ResultsTab } from "./ResultsLayout";

/**
 * Label for the sticky mobile action. Off the Questions tab it sends the user
 * there; on it, the label says whether the next tap applies a reply or jumps
 * to the reply box, so the reply field is discoverable without scrolling.
 */
export function getMobileActionLabel(
  activeTab: ResultsTab,
  replyText: string,
  openQuestionCount?: number,
  hasReplyV2 = false,
): string {
  if (hasReplyV2 && openQuestionCount === 0) return "View v2 brief";
  if (activeTab !== "questions") {
    return "Send questions";
  }
  return replyText.trim().length > 0 ? "Apply reply" : "Paste client reply";
}
