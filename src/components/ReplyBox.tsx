import { buildSampleReply, type Question } from "../core/questions";
import type { UnresolvedItem } from "../core/replyparser";
import { AlertCircle } from "./icons";

export type ReplyFeedback = {
  appliedCount: number;
  unresolved: UnresolvedItem[];
  /** Parts of the reply no question code accounts for; optional for older feedback. */
  unused?: string[];
};

type ReplyBoxProps = {
  questions: Question[];
  replyText: string;
  onChangeReplyText: (text: string) => void;
  feedback: ReplyFeedback | null;
  onApplyReply: (replyText: string) => void;
  onAddUnusedToBrief?: (index: number) => void;
  onIgnoreUnused?: (index: number) => void;
};

export function ReplyBox({
  questions,
  replyText,
  onChangeReplyText,
  feedback,
  onApplyReply,
  onAddUnusedToBrief,
  onIgnoreUnused,
}: ReplyBoxProps) {
  const noOpenQuestions = questions.length === 0;
  const unused = feedback?.unused ?? [];
  const statusText = feedback
    ? `Applied ${feedback.appliedCount} ${feedback.appliedCount === 1 ? "answer" : "answers"}, ${feedback.unresolved.length} still open`
    : "";
  const hasUnresolved = Boolean(feedback && feedback.unresolved.length > 0);
  // Hedged answers were understood, so they are reported separately from "not understood".
  const hedged = feedback
    ? feedback.unresolved.filter((item) => item.hedge !== undefined)
    : [];
  // "no answer found" is shown under the unused parts when there are any.
  const stillOpen = feedback
    ? feedback.unresolved.filter(
        (item) => !(item.reason === "no answer found" && unused.length > 0),
      )
    : [];
  const notUnderstood = stillOpen.filter((item) => item.hedge === undefined);
  const doneMessage = hasUnresolved
    ? "Some codes were not understood. See below."
    : feedback
      ? "All open questions have been answered."
      : "No open questions to reply to.";
  const unresolvedSummary = notUnderstood
    .map((item) => (item.token ? `"${item.token}"` : "(empty reply)"))
    .join(", ");
  const hedgedSummary = hedged
    .map((item) => `${item.token} (${item.hedge})`)
    .join(", ");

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

      {notUnderstood.length > 0 && (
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

      {hedged.length > 0 && (
        <p className="muted-note reply-hedged-note" role="note">
          {`Understood but hedged: ${hedgedSummary}, left open`}
        </p>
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

      {stillOpen.length > 0 && (
        <div
          className="unresolved-box"
          role="region"
          aria-labelledby="unresolved-heading"
        >
          <h3 id="unresolved-heading">Still open, not guessed</h3>
          <ul className="unresolved-list">
            {stillOpen.map((item, idx) => (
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

      {unused.length > 0 && (
        <div
          className="unresolved-box unused-box"
          role="region"
          aria-labelledby="unused-heading"
        >
          <h3 id="unused-heading">From the client, not matched to a question</h3>
          <ul className="unresolved-list">
            {unused.map((text, idx) => (
              <li key={`${idx}-${text}`} className="unresolved-item">
                <span className="unresolved-token">{`"${text}"`}</span>
                <span className="button-group">
                  {onAddUnusedToBrief && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => onAddUnusedToBrief(idx)}
                    >
                      Add to brief
                    </button>
                  )}
                  {onIgnoreUnused && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => onIgnoreUnused(idx)}
                    >
                      Ignore
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
