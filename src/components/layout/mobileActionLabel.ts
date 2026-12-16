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
  if (activeTab === "questions" && replyText.trim().length > 0) {
    return "Apply reply";
  }
  if (hasReplyV2) return "View v2 brief";
  if (activeTab !== "questions") {
    return openQuestionCount === 0 ? "Paste client reply" : "Send questions";
  }
  return "Paste client reply";
}
