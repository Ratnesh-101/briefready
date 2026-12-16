import { useEffect, useRef, useState, type RefObject } from "react";
import { formatQuestionsMessage, type Question } from "../core/questions";
import type { Decision } from "../core/verifier";
import { Check, Copy, MessageCircle } from "./icons";

type QuestionsViewProps = {
  questions: Question[];
  /** Decisions a reply or label change has settled; left out, the rest keep their numbers. */
  answered?: ReadonlySet<Decision>;
  rulesOnly?: boolean;
  /** Decisions still missing; shown when there is no question to send. */
  openDecisionCount?: number;
  /** Titles of those decisions, listed when none has a question yet. */
  openDecisionTitles?: string[];
  copyButtonRef?: RefObject<HTMLButtonElement | null>;
  /** Called after the questions reach the clipboard (moves the phone action to "Paste reply"). */
  onCopied?: () => void;
};

export function QuestionsView({
  questions,
  answered,
  rulesOnly = false,
  openDecisionCount = 0,
  openDecisionTitles = [],
  copyButtonRef,
  onCopied,
}: QuestionsViewProps) {
  const [copyStatus, setCopyStatus] = useState<string>("");
  // Success is announced only (button label plus live region); failures stay visible.
  const [copyStatusVisible, setCopyStatusVisible] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [showFallback, setShowFallback] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const [hiddenQuestionCount, setHiddenQuestionCount] = useState(0);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const message = formatQuestionsMessage(questions, answered);
  const blocks = message.length > 0 ? message.split("\n\n") : [];

  useEffect(() => {
    const bubble = bubbleRef.current;
    if (!bubble) return;
    const measure = () => {
      const bounds = bubble.getBoundingClientRect();
      const questionsInView = Array.from(bubble.querySelectorAll<HTMLElement>(".wa-bubble-question"))
        .filter((item) => item.getBoundingClientRect().top >= bounds.bottom).length;
      setHiddenQuestionCount(questionsInView);
    };
    measure();
    bubble.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(bubble);
    return () => {
      bubble.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, [questions.length, message]);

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
      onCopied?.();
      setCopyStatus("Copied follow-up questions to clipboard.");
      setCopyStatusVisible(false);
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
      setCopyStatusVisible(true);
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

      <p className={copyStatusVisible ? "sr-status" : "sr-only"} aria-live="polite">
        {copyStatus}
      </p>

      {message.length === 0 ? (
        <div className="questions-empty">
          <MessageCircle size={18} className="questions-empty-icon" />
          <p className="muted-note">
            {rulesOnly
              ? "No open questions left."
              : openDecisionCount > 0
                ? `${openDecisionCount} ${openDecisionCount === 1 ? "decision" : "decisions"} still open with no question yet${openDecisionTitles.length > 0 ? `: ${openDecisionTitles.join(", ")}` : ""}. Ask the client about ${openDecisionCount === 1 ? "it" : "them"} directly.`
                : "No follow-up questions needed: every priority item is confirmed or not checked."}
          </p>
        </div>
      ) : (
        <>
          <div className={`questions-message-wrap${hiddenQuestionCount > 0 ? " has-overflow" : ""}`}>
          <div
            ref={bubbleRef}
            className="wa-bubble-outgoing"
            role="region"
            aria-label="WhatsApp follow-up questions message"
            tabIndex={0}
          >
            {blocks.map((block, blockIdx) => {
              // Anchors use the question's own number, so the "More questions"
              // header or a left-out answered question never shifts them.
              const number = /^(\d+)\. /.exec(block)?.[1];
              const isGreeting = number === undefined;
              return (
                <p
                  key={blockIdx}
                  id={isGreeting ? undefined : `question-${number}`}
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
          {hiddenQuestionCount > 0 && <p className="questions-overflow-hint" aria-hidden="true">+{hiddenQuestionCount} more questions · scroll to see all</p>}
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
