import { useEffect, useRef, useState } from "react";
import { formatQuestionsMessage, type Question } from "../core/questions";

type QuestionsViewProps = {
  questions: Question[];
  rulesOnly?: boolean;
};

export function QuestionsView({
  questions,
  rulesOnly = false,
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
    >
      <div className="pane-header">
        <h2 id="questions-heading">Ask the client</h2>
        {message.length > 0 && (
          <button
            type="button"
            className={`btn btn-secondary btn-copy${copied ? " is-copied" : ""}`}
            data-copy-label="Copy for WhatsApp"
            onClick={() => void handleCopyQuestions()}
          >
            <span className="btn-copy-text">
              {copied ? "Copied" : "Copy for WhatsApp"}
            </span>
          </button>
        )}
      </div>

      <p className="sr-status" aria-live="polite">
        {copyStatus}
      </p>

      {message.length === 0 ? (
        <p className="muted-note">
          {rulesOnly
            ? "No questions in rules-only mode."
            : "No follow-up questions generated (priority items are either confirmed or not checked)."}
        </p>
      ) : (
        <>
          <div
            className="wa-bubble-outgoing"
            role="region"
            aria-label="WhatsApp follow-up questions message"
          >
            {blocks.map((block, blockIdx) => (
              <div key={blockIdx} className="wa-bubble-block">
                {block.split("\n").map((line, lineIdx) => (
                  <p key={lineIdx} className="wa-bubble-line">
                    {line}
                  </p>
                ))}
              </div>
            ))}
          </div>

          {showFallback && (
            <div className="fallback-box questions-fallback">
              <label htmlFor="questions-copy-fallback" className="field-label">
                Copy manually
              </label>
              <textarea
                id="questions-copy-fallback"
                readOnly
                className="questions-textarea"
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
