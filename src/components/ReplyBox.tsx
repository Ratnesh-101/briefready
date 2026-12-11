import { buildSampleReply, type Question } from "../core/questions";
import { AlertCircle } from "./icons";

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
  const doneMessage = hasUnresolved
    ? "Some codes were not understood. See below."
    : feedback
      ? "All open questions have been answered."
      : "No open questions to reply to.";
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
      data-tour="reply-box"
      aria-labelledby="reply-heading"
    >
      <div className="pane-header">
        <h2 id="reply-heading" className="pane-title">
          Client reply
        </h2>
      </div>

      {hasUnresolved && feedback && (
        <div
          className="callout callout-warning reply-amber-callout"
          role="note"
        >
          <AlertCircle size={16} className="reply-callout-icon" />
          <span>
            {`Not understood: ${unresolvedSummary}. These stay open; nothing is guessed.`}
          </span>
        </div>
      )}

      <div className="reply-field-group">
        <label htmlFor="reply-textarea" className="field-label">
          Paste the client&rsquo;s reply
        </label>
        <textarea
          id="reply-textarea"
          rows={2}
          className="input reply-input"
          value={replyText}
          placeholder="1b 2a 3c"
          disabled={noOpenQuestions}
          onChange={(e) => onChangeReplyText(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !noOpenQuestions &&
              replyText.trim().length > 0
            ) {
              e.preventDefault();
              onApplyReply(replyText);
            }
          }}
        />
      </div>

      <div className="input-actions reply-actions">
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
          className="reply-sample-link"
          disabled={noOpenQuestions}
          onClick={() => onChangeReplyText(buildSampleReply(questions))}
        >
          Try a sample reply
        </button>
      </div>

      {noOpenQuestions && (
        <p className="muted-note reply-done-note">
          {doneMessage}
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
