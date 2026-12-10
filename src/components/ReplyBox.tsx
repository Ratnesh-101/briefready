import type { Question } from "../core/questions";

export type ReplyFeedback = {
  appliedCount: number;
  unresolved: { token: string; reason: string }[];
};

type ReplyBoxProps = {
  questions: Question[];
  replyText: string;
  onChangeReplyText: (text: string) => void;
  feedback: ReplyFeedback | null;
  onApplyReply: (replyText: string) => void;
};

const SAMPLE_REPLY = "1b 2b 3a 4b 5b 6b";

export function ReplyBox({
  questions,
  replyText,
  onChangeReplyText,
  feedback,
  onApplyReply,
}: ReplyBoxProps) {
  const noOpenQuestions = questions.length === 0;
  const statusText = feedback
    ? `Applied ${feedback.appliedCount} ${feedback.appliedCount === 1 ? "answer" : "answers"}, ${feedback.unresolved.length} still open`
    : "";
  const hasUnresolved = Boolean(feedback && feedback.unresolved.length > 0);
  const unresolvedSummary =
    feedback && feedback.unresolved.length > 0
      ? feedback.unresolved
          .map((item) => (item.token ? `"${item.token}"` : "(empty reply)"))
          .join(", ")
      : "";

  return (
    <section
      className={`card reply-box-card${feedback ? " reply-has-feedback" : ""}`}
      data-reply-applied={feedback ? String(feedback.appliedCount) : undefined}
      aria-labelledby="reply-heading"
    >
      <div className="pane-header">
        <h2 id="reply-heading">Client reply</h2>
      </div>

      {hasUnresolved && feedback && (
        <p className="reply-amber-note" role="note">
          {`Applied ${feedback.appliedCount}. Not understood: ${unresolvedSummary}. These stay open; nothing is guessed.`}
        </p>
      )}

      <div className="wa-bubble-incoming">
        <label htmlFor="reply-textarea" className="field-label">
          Paste the client&rsquo;s reply
        </label>
        <textarea
          id="reply-textarea"
          className="reply-textarea"
          rows={3}
          value={replyText}
          placeholder="1b 2a 3c"
          disabled={noOpenQuestions}
          onChange={(e) => onChangeReplyText(e.target.value)}
        />
      </div>

      <div className="input-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={noOpenQuestions || replyText.trim().length === 0}
          onClick={() => onApplyReply(replyText)}
        >
          Apply reply
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={noOpenQuestions}
          onClick={() => onChangeReplyText(SAMPLE_REPLY)}
        >
          Try a sample reply
        </button>
      </div>

      {noOpenQuestions && (
        <p className="muted-note reply-done-note">
          {feedback
            ? "All open questions have been answered."
            : "No open questions to reply to."}
        </p>
      )}

      <p className="sr-status reply-status" aria-live="polite">
        {statusText}
      </p>

      {hasUnresolved && feedback && (
        <div
          className="unresolved-box"
          role="region"
          aria-labelledby="unresolved-heading"
        >
          <h3 id="unresolved-heading">Still open, not guessed</h3>
          <ul className="unresolved-list">
            {feedback.unresolved.map((item, idx) => (
              <li
                key={`${item.token}-${item.reason}-${idx}`}
                className="unresolved-item"
              >
                <span className="unresolved-token">
                  {item.token ? `"${item.token}"` : "(empty reply)"}
                </span>
                <span className="unresolved-reason">{item.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
