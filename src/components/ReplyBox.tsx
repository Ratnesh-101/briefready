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

  return (
    <section className="card" aria-labelledby="reply-heading">
      <div className="pane-header">
        <h2 id="reply-heading">Paste client reply</h2>
      </div>

      <label htmlFor="reply-textarea" className="field-label">
        Paste the client&rsquo;s reply (e.g. 1b 2a 3c)
      </label>
      <textarea
        id="reply-textarea"
        className="reply-textarea"
        rows={3}
        value={replyText}
        placeholder="e.g. 1b 2a 3c"
        disabled={noOpenQuestions}
        onChange={(e) => onChangeReplyText(e.target.value)}
      />

      <div className="input-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={noOpenQuestions || replyText.trim().length === 0}
          onClick={() => onApplyReply(replyText)}
        >
          Apply reply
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

      {feedback && feedback.unresolved.length > 0 && (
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
