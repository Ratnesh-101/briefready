import { useEffect, useRef, useState, type RefObject } from "react";
import { formatQuestionsMessage, type Question } from "../core/questions";
import { Check, Copy, MessageCircle } from "./icons";

type QuestionsViewProps = {
  questions: Question[];
  rulesOnly?: boolean;
  /** Decisions still missing; shown when there is no question to send. */
  openDecisionCount?: number;
  copyButtonRef?: RefObject<HTMLButtonElement | null>;
};

export function QuestionsView({
  questions,
  rulesOnly = false,
  openDecisionCount = 0,
  copyButtonRef,
}: QuestionsViewProps) {
  const [copyStatus, setCopyStatus] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [showFallback, setShowFallback] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const message = formatQuestionsMessage(questions);
  const blocks = message.length > 0 ? message.split("\n\n") : [];

  async function handleCopyQuestions() {
    if (!message) {
      return;
    }

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(message);
      setShowFallback(false);
      setCopied(true);
      setCopyStatus("Copied follow-up questions to clipboard.");
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 1500);
    } catch {
      setCopied(false);
      setShowFallback(true);
      setCopyStatus(
        "Clipboard unavailable — select and copy the questions from the box below.",
      );
    }
  }

  return (
    <section
      className="card questions-pane"
      aria-labelledby="questions-heading"
      data-tour="questions-pane"
    >
      <div className="pane-header">
        <h2 id="questions-heading" className="pane-title">
          Message to the client
        </h2>
        {message.length > 0 && (
          <button
            ref={copyButtonRef}
            type="button"
            data-tour="copy-questions"
            className={`btn btn-primary btn-copy${copied ? " is-copied" : ""}`}
            onClick={() => void handleCopyQuestions()}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            <span className="btn-copy-sizer" data-copy-label="Copy for WhatsApp">
              <span className="btn-copy-text">
                {copied ? "Copied" : "Copy for WhatsApp"}
              </span>
            </span>
          </button>
        )}
      </div>

      <p className="sr-status" aria-live="polite">
        {copyStatus}
      </p>

      {message.length === 0 ? (
        <div className="questions-empty">
          <MessageCircle size={18} className="questions-empty-icon" />
          <p className="muted-note">
            {rulesOnly
              ? "No questions in rules-only mode."
              : openDecisionCount > 0
                ? `${openDecisionCount} ${openDecisionCount === 1 ? "decision" : "decisions"} still open, but no follow-up question is set up for ${openDecisionCount === 1 ? "it" : "them"}, so there is nothing to send.`
                : "No follow-up questions needed: every priority item is confirmed or not checked."}
          </p>
        </div>
      ) : (
        <>
          <div
            className="wa-bubble-outgoing"
            role="region"
            aria-label="WhatsApp follow-up questions message"
            tabIndex={0}
          >
            {blocks.map((block, blockIdx) => {
              const isGreeting = blockIdx === 0;
              return (
                <p
                  key={blockIdx}
                  id={isGreeting ? undefined : `question-${blockIdx}`}
                  className={`wa-bubble-block${isGreeting ? " wa-bubble-greeting" : " wa-bubble-question"}`}
                >
                  {block.split("\n").map((line, lineIdx) => (
                    <span
                      key={lineIdx}
                      className={`wa-bubble-line${!isGreeting && lineIdx === 0 ? " wa-bubble-q-title" : ""}`}
                    >
                      {line}
                    </span>
                  ))}
                </p>
              );
            })}
          </div>

          {showFallback && (
            <div className="fallback-box questions-fallback">
              <label htmlFor="questions-copy-fallback" className="field-label">
                Copy manually
              </label>
              <textarea
                id="questions-copy-fallback"
                readOnly
                className="textarea questions-textarea"
                rows={Math.min(18, Math.max(8, message.split("\n").length + 1))}
                value={message}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
