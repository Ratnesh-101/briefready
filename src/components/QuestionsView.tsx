import { useState } from "react";
import { formatQuestionsMessage, type Question } from "../core/questions";

type QuestionsViewProps = {
  questions: Question[];
};

export function QuestionsView({ questions }: QuestionsViewProps) {
  const [copyStatus, setCopyStatus] = useState<string>("");
  const [showFallback, setShowFallback] = useState<boolean>(false);

  const message = formatQuestionsMessage(questions);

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
      setCopyStatus("Copied follow-up questions to clipboard.");
    } catch {
      setShowFallback(true);
      setCopyStatus(
        "Clipboard unavailable — select and copy the questions from the text box.",
      );
    }
  }

  return (
    <section className="card" aria-labelledby="questions-heading">
      <div className="pane-header">
        <h2 id="questions-heading">Follow-up questions (WhatsApp)</h2>
        {message.length > 0 && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void handleCopyQuestions()}
          >
            Copy questions
          </button>
        )}
      </div>

      <p className="sr-status" aria-live="polite">
        {copyStatus}
      </p>

      {message.length === 0 ? (
        <p className="muted-note">
          No follow-up questions generated (priority items are either confirmed
          or not checked).
        </p>
      ) : (
        <>
          <textarea
            readOnly
            className="questions-textarea"
            rows={Math.min(18, Math.max(8, message.split("\n").length + 1))}
            value={message}
            aria-label="WhatsApp follow-up questions message"
          />
          {showFallback && (
            <p className="muted-note">
              Tip: Focus the text box above and press Ctrl+C / Cmd+C to copy.
            </p>
          )}
        </>
      )}
    </section>
  );
}
