import type { ResultsTab } from "./ResultsLayout";

/**
 * Label for the sticky mobile action; it follows the step of the loop:
 * "Send N questions" (until the questions are copied), then "Paste reply"
 * (jumps to the reply box), "Apply reply" once a reply is typed on the
 * Questions tab, and "Copy brief" when the v2 brief is ready.
 */
export function getMobileActionLabel(
  activeTab: ResultsTab,
  replyText: string,
  openQuestionCount?: number,
  hasReplyV2 = false,
  questionsCopied = false,
): string {
  if (activeTab === "questions" && replyText.trim().length > 0) {
    return "Apply reply";
  }
  if (hasReplyV2) return "Copy brief";
  if (questionsCopied || openQuestionCount === 0) return "Paste reply";
  if (openQuestionCount === undefined) return "Send questions";
  return `Send ${openQuestionCount} ${openQuestionCount === 1 ? "question" : "questions"}`;
}

/** True when the sticky bottom bar should offer a quick Reply button to jump to Questions & reply. */
export function shouldShowMobileReplyButton(activeTab: ResultsTab): boolean {
  return activeTab !== "questions";
}
