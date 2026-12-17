import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { formatQuestionsMessage, type Question } from "../core/questions";
import type { Decision } from "../core/verifier";
import { Check, ChevronDown, Copy, MessageCircle } from "./icons";

const COLLAPSED_PREVIEW_HEIGHT_PX = 320;

type QuestionsViewProps = {
  questions: Question[];
  /** Decisions a reply or label change has settled; left out, the rest keep their numbers. */
  answered?: ReadonlySet<Decision>;
  rulesOnly?: boolean;
  /** Decisions still missing; shown when there is no question to send. */
  openDecisionCount?: number;
  /** Titles of those decisions, listed when none has a question yet. */
  openDecisionTitles?: string[];
  /** Total unresolved items (including To confirm items in the brief). */
  openToConfirmCount?: number;
  /** Changing this key clears any stale copy live-region message on the next action. */
  statusResetKey?: string | number;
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
  openToConfirmCount = 0,
  statusResetKey,
  copyButtonRef,
  onCopied,
}: QuestionsViewProps) {
  const [copyStatus, setCopyStatus] = useState<string>("");
  // Success is announced only (button label plus live region); failures stay visible.
  const [copyStatusVisible, setCopyStatusVisible] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [showFallback, setShowFallback] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);
  const bubbleId = useId();
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const [isTall, setIsTall] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const message = formatQuestionsMessage(questions, answered);
  const blocks = message.length > 0 ? message.split("\n\n") : [];
  const openQuestionCount = questions.filter(
    (question) => !answered?.has(question.decision),
  ).length;

  useEffect(() => {
    setExpanded(false);
    setCopyStatus("");
    setCopyStatusVisible(false);
  }, [message, statusResetKey]);

  useEffect(() => {
    const bubble = bubbleRef.current;
    if (!bubble || message.length === 0) {
      setIsTall(false);
      return;
    }
    const measure = () => {
      setIsTall(bubble.scrollHeight > COLLAPSED_PREVIEW_HEIGHT_PX);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(bubble);
    return () => {
      observer?.disconnect();
    };
  }, [message]);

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
        setCopyStatus("");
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
      className="questions-pane"
      aria-labelledby="questions-heading"
      data-tour="questions-pane"
    >
      <div className="pane-header">
        <h2 id="questions-heading" className="pane-title">
          {openQuestionCount > 0
            ? `${openQuestionCount} ${openQuestionCount === 1 ? "question" : "questions"} to send`
            : "Message to the client"}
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
                : openToConfirmCount > 0
                  ? `No follow-up questions to send; ${openToConfirmCount} ${openToConfirmCount === 1 ? "item" : "items"} still to confirm in the brief.`
                  : "No follow-up questions needed: every priority item is confirmed or not checked."}
          </p>
        </div>
      ) : (
        <>
          <p className="questions-preview-label">Preview</p>
          <div className={`questions-message-wrap${isTall && !expanded ? " is-collapsed" : ""}`}>
            <div
              ref={bubbleRef}
              id={bubbleId}
              className={`wa-bubble-outgoing${expanded ? " is-expanded" : ""}`}
              role="region"
              aria-label="WhatsApp follow-up questions message"
              tabIndex={0}
              onScroll={() => {
                if (!expanded) {
                  if (bubbleRef.current) {
                    bubbleRef.current.scrollTop = 0;
                  }
                  setExpanded(true);
                }
              }}
            >
              {blocks.map((block, blockIdx) => {
                // Anchors use the question's own number, so the "More questions"
                // header or a left-out answered question never shifts them.
                const number = /^\*(\d+)\. /.exec(block)?.[1];
                const isGreeting = number === undefined;
                return (
                  <p
                    key={blockIdx}
                    id={isGreeting ? undefined : `question-${number}`}
                    className={`wa-bubble-block${isGreeting ? " wa-bubble-greeting" : " wa-bubble-question"}`}
                  >
                    {block.split("\n").map((line, lineIdx) => {
                      // Preview only: the WhatsApp bold asterisks on the title
                      // and the four-space option indent become CSS styling.
                      const isTitle = !isGreeting && lineIdx === 0;
                      const isOption = !isGreeting && !isTitle;
                      const text = isTitle
                        ? line.replace(/^\*(.+)\*$/, "$1")
                        : line.replace(/^ {4}/, "");
                      return (
                        <span
                          key={lineIdx}
                          className={`wa-bubble-line${isTitle ? " wa-bubble-q-title" : ""}${isOption ? " wa-bubble-option" : ""}`}
                        >
                          {text}
                        </span>
                      );
                    })}
                  </p>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost questions-expand-btn"
            aria-expanded={expanded}
            aria-controls={bubbleId}
            hidden={!isTall && !expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            <span>{expanded ? "Show less" : `Show all ${openQuestionCount}`}</span>
            <ChevronDown size={14} className="questions-expand-chevron" />
          </button>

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
