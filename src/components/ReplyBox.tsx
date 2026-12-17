import { isGreetingOrFillerText } from "../core/brief";
import { buildSampleReply, type Question } from "../core/questions";
import { positionalReplyExpectedCount, type UnresolvedItem } from "../core/replyparser";
import type { ApprovalParseResult } from "../core/scopePack";
import { AlertCircle, CheckCircle, Info, Spinner } from "./icons";
import { useEffect, useId, useRef, useState } from "react";
import type { Decision } from "../core/verifier";
import { formatReplySummary } from "../core/replySummary";
import type { PipelinePoint } from "../pipeline";

export type ReplyFeedback = {
  appliedCount: number;
  unresolved: UnresolvedItem[];
  /** Parts of the reply no question code accounts for; optional for older feedback. */
  unused?: string[];
  /** Short notice shown when AI reply parsing falls back to deterministic matching. */
  fallbackNotice?: string;
};

type ReplyBoxProps = {
  questions: Question[];
  replyText: string;
  onChangeReplyText: (text: string) => void;
  feedback: ReplyFeedback | null;
  openQuestionCount?: number;
  hasBrief?: boolean;
  replySummary?: string | null;
  approvalFeedback?: ApprovalParseResult | null;
  isParsing?: boolean;
  onApplyReply: (replyText: string) => void | Promise<void>;
  onAddUnusedToBrief?: (index: number, decision: Decision) => void;
  onIgnoreUnused?: (index: number) => void;
  /** Applied coded answers (reply points excluding `reply-note-*` notes). */
  replyPoints?: PipelinePoint[];
  /** Undoes one applied answer: removes it, reopens its question, keeps the rest. */
  onUndoAnswer?: (decision: Decision) => void;
};

export function ReplyBox({
  questions,
  replyText,
  onChangeReplyText,
  feedback,
  openQuestionCount = questions.length,
  hasBrief = false,
  replySummary,
  approvalFeedback = null,
  isParsing = false,
  onApplyReply,
  onAddUnusedToBrief,
  onIgnoreUnused,
  replyPoints = [],
  onUndoAnswer,
}: ReplyBoxProps) {
  const [fileUnder, setFileUnder] = useState<Record<string, Decision>>({});
  const noOpenQuestions = openQuestionCount === 0;
  const replyInputDisabled = isParsing || (noOpenQuestions && !hasBrief);
  const hasSampleOptions = buildSampleReply(questions).length > 0;
  const sampleDisabled = noOpenQuestions || isParsing || !hasSampleOptions;
  const fallbackNotice = feedback?.fallbackNotice?.trim() ?? "";
  const unused = (feedback?.unused ?? []).filter(
    (text) => !isGreetingOrFillerText(text),
  );
  const hedged = feedback
    ? feedback.unresolved.filter((item) => item.hedge !== undefined)
    : [];
  const stillOpen = feedback
    ? feedback.unresolved.filter(
        (item) => !(item.reason === "no answer found" && unused.length > 0),
      )
    : [];
  const notUnderstood = stillOpen.filter((item) => item.hedge === undefined);
  const statusText = feedback
    ? replySummary ?? formatReplySummary(feedback.appliedCount, feedback.unresolved, openQuestionCount)
    : "";
  // Hedged answers were understood, so they are reported separately from "not understood".
  const doneMessage = hasBrief
    ? "All questions answered — you can still paste APPROVE BR-XXXX or extra notes."
    : notUnderstood.length > 0
      ? "Some parts were not understood. See below."
      : hedged.length > 0
        ? "The hedged answers were understood and left open."
        : feedback && openQuestionCount === 0
          ? "All open questions have been answered."
          : "No open questions to reply to.";
  const unresolvedSummary = notUnderstood
    .map((item) => (item.token ? `"${item.token}"` : "(empty reply)"))
    .join(", ");
  const hedgedSummary = hedged
    .map((item) => `${item.token} (${item.hedge})`)
    .join(", ");
  const actionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pendingFocusRef = useRef(false);
  const helpId = useId();
  const [helpOpen, setHelpOpen] = useState(false);
  const helpWrapRef = useRef<HTMLDivElement | null>(null);
  const helpButtonRef = useRef<HTMLButtonElement | null>(null);
  const pointerDownRef = useRef(false);
  const openedByHoverRef = useRef(false);
  const expectedPositionalCount = positionalReplyExpectedCount(questions);
  // Applied coded answers from the client reply; independent `reply-note-*`
  // notes are excluded and are never undoable as answers.
  const appliedAnswers = replyPoints.filter(
    (point) => !point.id.startsWith("reply-note-"),
  );

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    pendingFocusRef.current = false;
    const next = actionRefs.current.find((button) => button?.isConnected);
    (next ?? document.getElementById("reply-textarea"))?.focus();
  }, [unused.length]);

  useEffect(() => {
    if (!helpOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        openedByHoverRef.current = false;
        setHelpOpen(false);
      }
    };
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        helpWrapRef.current &&
        !helpWrapRef.current.contains(target)
      ) {
        openedByHoverRef.current = false;
        setHelpOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [helpOpen]);

  return (
    <section
      className={`reply-box-card${feedback ? " reply-has-feedback" : ""}${isParsing ? " reply-is-parsing" : ""}`}
      data-reply-applied={feedback ? String(feedback.appliedCount) : undefined}
      data-tour="reply-box"
      aria-labelledby="reply-heading"
      aria-busy={isParsing || undefined}
    >
      <div className="pane-header reply-pane-header">
        <h2 id="reply-heading" className="pane-title">
          <label htmlFor="reply-textarea" className="reply-heading-label">
            Client replied? Paste it here
          </label>
        </h2>
        {expectedPositionalCount > 0 && (
          <div
            ref={helpWrapRef}
            className="reply-help-wrap"
            onMouseEnter={() => {
              openedByHoverRef.current = true;
              setHelpOpen(true);
            }}
            onMouseLeave={() => {
              openedByHoverRef.current = false;
              if (document.activeElement !== helpButtonRef.current) {
                setHelpOpen(false);
              }
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                openedByHoverRef.current = false;
                setHelpOpen(false);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                openedByHoverRef.current = false;
                setHelpOpen(false);
              }
            }}
          >
            <button
              ref={helpButtonRef}
              type="button"
              className="btn-icon reply-help-btn"
              aria-label="Reply format help"
              aria-expanded={helpOpen}
              aria-controls={helpId}
              aria-describedby={helpId}
              onPointerDown={() => {
                pointerDownRef.current = true;
              }}
              onFocus={() => {
                if (!pointerDownRef.current) {
                  setHelpOpen(true);
                }
              }}
              onClick={() => {
                pointerDownRef.current = false;
                if (openedByHoverRef.current) {
                  openedByHoverRef.current = false;
                  setHelpOpen(true);
                  return;
                }
                setHelpOpen((prev) => !prev);
              }}
            >
              <Info size={16} />
            </button>
            <div
              id={helpId}
              role="tooltip"
              className={`reply-help-popover${helpOpen ? " is-open" : ""}`}
            >
              <p className="muted-note positional-reply-hint">
                Positional reply: exactly {expectedPositionalCount} letters, one per multiple-choice question among Q1–Q6; skip free-text questions.
              </p>
            </div>
          </div>
        )}
      </div>

      {approvalFeedback?.kind === "approved" && (
        <div
          className="callout callout-success reply-approval-callout"
          role="status"
        >
          <CheckCircle size={16} className="reply-callout-icon" />
          <span>
            {`Scope pack ${approvalFeedback.code} marked approved (saved in this browser).`}
          </span>
        </div>
      )}

      {approvalFeedback?.kind === "rejected" && (
        <div
          className="callout callout-warning reply-amber-callout reply-approval-callout"
          role="alert"
        >
          <AlertCircle size={16} className="reply-callout-icon" />
          <span>{approvalFeedback.message}</span>
        </div>
      )}

      {!isParsing && fallbackNotice.length > 0 && (
        <div
          className="callout callout-warning reply-amber-callout reply-fallback-callout"
          role="status"
        >
          <AlertCircle size={16} className="reply-callout-icon" />
          <span>{fallbackNotice}</span>
        </div>
      )}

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
        <textarea
          id="reply-textarea"
          rows={2}
          className="input reply-input"
          value={replyText}
          placeholder="1b 2a 3c… or paste what they said"
          aria-describedby={expectedPositionalCount > 0 ? helpId : undefined}
          disabled={replyInputDisabled}
          onChange={(e) => onChangeReplyText(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !replyInputDisabled &&
              replyText.trim().length > 0
            ) {
              e.preventDefault();
              void onApplyReply(replyText);
            }
          }}
        />
      </div>

      <div className="input-actions reply-actions">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={replyInputDisabled || replyText.trim().length === 0}
          aria-busy={isParsing || undefined}
          onClick={() => void onApplyReply(replyText)}
        >
          {isParsing ? (
            <>
              <Spinner size={16} />
              <span>Applying reply…</span>
            </>
          ) : (
            "Apply reply"
          )}
        </button>
        <button
          type="button"
          className="reply-sample-link"
          disabled={sampleDisabled}
          onClick={() => onChangeReplyText(buildSampleReply(questions))}
        >
          Try a sample reply
        </button>
      </div>

      {appliedAnswers.length > 0 && (
        <div
          className="applied-answers"
          role="region"
          aria-labelledby="applied-answers-heading"
        >
          <h3 id="applied-answers-heading">Applied answers</h3>
          <ul className="applied-answers-list">
            {appliedAnswers.map((answer) => {
              const questionNumber =
                questions.findIndex((q) => q.decision === answer.decision) + 1;
              return (
                <li key={answer.id} className="applied-answer-item">
                  <span className="applied-answer-text">
                    <span className="applied-answer-q">
                      {questionNumber > 0 ? `${questionNumber}. ` : ""}
                      {questions[questionNumber - 1]?.text ?? "Answer"}
                    </span>
                    <span className="applied-answer-value">{answer.value}</span>
                  </span>
                  {onUndoAnswer && (
                    <button
                      type="button"
                      className="btn btn-ghost reply-undo-btn"
                      aria-label={`Undo answer to question ${questionNumber}`}
                      onClick={() => onUndoAnswer(answer.decision)}
                    >
                      Undo
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {isParsing && (
        <p
          className="muted-note reply-parsing-note"
          role="status"
          aria-live="polite"
        >
          <Spinner size={14} />
          <span>Reading client reply…</span>
        </p>
      )}

      {noOpenQuestions && (
        <p className="muted-note reply-done-note">
          {doneMessage}
        </p>
      )}

      <p className="sr-status reply-status" aria-live="off">
        {statusText}
      </p>
      <p className="sr-status reply-status sr-only" aria-live="off" aria-hidden="true">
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
                  {item.phrase
                    ? `"${item.phrase}"`
                    : item.token
                      ? `"${item.token}"`
                      : "(empty reply)"}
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
          <h3 id="unused-heading">New from client</h3>
          <ul className="unresolved-list">
            {unused.map((text, idx) => (
              <li key={`${idx}-${text}`} className="unresolved-item">
                <span className="unresolved-token">{`"${text}"`}</span>
                <span className="button-group">
                  {onAddUnusedToBrief && (
                    <label className="reply-file-under">
                      <span>File under</span>
                      <select
                        className="input"
                        aria-label={`File “${text}” under`}
                        value={fileUnder[text] ?? "other"}
                        onChange={(event) => setFileUnder((previous) => ({
                          ...previous,
                          [text]: event.target.value as Decision,
                        }))}
                      >
                        <option value="other">Other</option>
                        <option value="payment_terms">Payment terms</option>
                        <option value="maintenance">Maintenance</option>
                        <option value="budget">Budget</option>
                        <option value="deadline">Timeline</option>
                        <option value="pages">Pages / size</option>
                        <option value="features">Features</option>
                        <option value="content_provider">Content</option>
                        <option value="revisions">Revisions</option>
                        <option value="hosting_domain">Hosting and domain</option>
                        <option value="design_style">Design style</option>
                        <option value="scope">Scope</option>
                        <option value="platform">Platform / file format</option>
                      </select>
                    </label>
                  )}
                  {onAddUnusedToBrief && (
                    <button
                      ref={(node) => { actionRefs.current[idx * 2] = node; }}
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        pendingFocusRef.current = true;
                        onAddUnusedToBrief(idx, fileUnder[text] ?? "other");
                      }}
                      aria-label={`Add “${text}” to brief`}
                    >
                      Add to brief
                    </button>
                  )}
                  {onIgnoreUnused && (
                    <button
                      ref={(node) => { actionRefs.current[idx * 2 + 1] = node; }}
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        pendingFocusRef.current = true;
                        onIgnoreUnused(idx);
                      }}
                      aria-label={`Ignore “${text}”`}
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
