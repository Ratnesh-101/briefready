import type { AiNotice } from "../../pipeline";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Lock,
} from "../icons";
import { StatusDot } from "../marks";

export type SummaryCounts = {
  confirmed: number;
  unclear: number;
  /** Optional so callers without exclusions keep working; the tile shows only when > 0. */
  excluded?: number;
  missing: number;
  vague: number;
};

export type CopyActionResult = void | boolean | Promise<void | boolean>;

export type SummaryStripProps = {
  counts: SummaryCounts;
  questionCount: number;
  briefVersion: "v1" | "v2";
  aiAvailable: boolean;
  aiError?: string | null;
  /** Partial analysis or an empty result for a long message; shown with a Retry button. */
  aiNotice?: AiNotice | null;
  rateLimited?: boolean;
  onTryAgain?: () => void;
  title?: string;
  onCopyPlain?: () => CopyActionResult;
  onCopyMarkdown?: () => CopyActionResult;
  onOpenEstimate?: () => void;
  onEditRequest?: () => void;
};

type MenuActionItem = {
  id: "plain" | "markdown";
  label: string;
  onSelect: () => CopyActionResult;
};

export async function executeCopyWithFeedback(
  action: () => CopyActionResult,
  onSuccess: () => void,
): Promise<boolean> {
  const result = await action();
  if (result === false) {
    return false;
  }
  onSuccess();
  return true;
}

/**
 * Workspace summary bar card with status badges, brief version/AI status,
 * optional workspace actions, rules-only amber callout, and live reply updates.
 */
export function SummaryStrip({
  counts,
  questionCount,
  briefVersion,
  aiAvailable,
  aiError = null,
  aiNotice = null,
  rateLimited = false,
  onTryAgain,
  title = "Brief",
  onCopyPlain,
  onCopyMarkdown,
  onOpenEstimate,
}: SummaryStripProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuId = useId();
  const splitRef = useRef<HTMLDivElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pendingFocusIndexRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const menuItems: MenuActionItem[] = [];
  if (onCopyPlain) {
    menuItems.push({ id: "plain", label: "Plain text", onSelect: onCopyPlain });
  }
  if (onCopyMarkdown) {
    menuItems.push({
      id: "markdown",
      label: "Markdown",
      onSelect: onCopyMarkdown,
    });
  }

  const hasCopyActions = menuItems.length > 0;
  const hasAnyAction = hasCopyActions || Boolean(onOpenEstimate);
  const primaryCopyAction = onCopyPlain ?? onCopyMarkdown;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    if (pendingFocusIndexRef.current !== null) {
      const targetIndex = pendingFocusIndexRef.current;
      pendingFocusIndexRef.current = null;
      menuItemRefs.current[targetIndex]?.focus();
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target;
      if (
        target instanceof Node &&
        splitRef.current &&
        !splitRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [menuOpen]);

  function triggerCopiedFeedback() {
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1500);
  }

  async function runCopyAction(action: () => CopyActionResult) {
    await executeCopyWithFeedback(action, triggerCopiedFeedback);
  }

  function focusMenuItem(index: number) {
    if (menuItems.length === 0) {
      return;
    }
    const clamped =
      ((index % menuItems.length) + menuItems.length) % menuItems.length;
    menuItemRefs.current[clamped]?.focus();
  }

  function handleToggleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (menuItems.length === 0) {
      return;
    }

    if (
      event.key === "Enter" ||
      event.key === " " ||
      event.key === "ArrowDown"
    ) {
      event.preventDefault();
      if (!menuOpen) {
        pendingFocusIndexRef.current = 0;
        setMenuOpen(true);
      } else {
        focusMenuItem(0);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      const lastIndex = menuItems.length - 1;
      if (!menuOpen) {
        pendingFocusIndexRef.current = lastIndex;
        setMenuOpen(true);
      } else {
        focusMenuItem(lastIndex);
      }
      return;
    }

    if (event.key === "Escape" && menuOpen) {
      event.preventDefault();
      setMenuOpen(false);
      toggleBtnRef.current?.focus();
    }
  }

  function handleMenuItemKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusMenuItem(index + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusMenuItem(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusMenuItem(0);
        break;
      case "End":
        event.preventDefault();
        focusMenuItem(menuItems.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        setMenuOpen(false);
        toggleBtnRef.current?.focus();
        break;
      case "Tab":
        setMenuOpen(false);
        break;
      default:
        break;
    }
  }

  const questionLabel =
    questionCount === 1 ? "question ready" : "questions ready";
  const openDecisionsLabel = `${counts.missing} ${counts.missing === 1 ? "decision" : "decisions"} still open`;
  const statusText = `${briefVersion} · ${aiAvailable ? "AI verified" : "Rules-only"}`;
  const trimmedAiError = aiError?.trim() ?? "";
  const isRateLimitBanner =
    rateLimited || /too many requests|rate limit/i.test(trimmedAiError);
  const bannerMessage = isRateLimitBanner
    ? `${trimmedAiError || "Rate limit reached."} Rules-only mode: vague terms, dates and missing decisions were checked; AI extraction was skipped.`
    : "Rules-only mode: vague terms, dates and missing decisions were checked; AI extraction was skipped.";

  return (
    <section className="summary-strip" aria-label="Analysis summary">
      {!aiAvailable && (
        <div
          className="callout callout-warning summary-ai-banner"
          role="status"
        >
          <AlertCircle size={16} className="summary-ai-icon" />
          <p className="summary-ai-text">{bannerMessage}</p>
          <button
            type="button"
            className="btn btn-secondary summary-try-again-btn"
            disabled={rateLimited}
            onClick={onTryAgain}
          >
            Try AI again
          </button>
        </div>
      )}

      {aiAvailable && aiNotice && (
        <div className="callout callout-warning summary-ai-banner" role="status">
          <AlertCircle size={16} className="summary-ai-icon" />
          <p className="summary-ai-text">
            {aiNotice.kind === "partial"
              ? `Partial analysis (${aiNotice.passesOk} of ${aiNotice.passesTotal} passes). `
              : "No points were found in this long message, so the brief may be incomplete. "}
          </p>
          <button
            type="button"
            className="btn btn-secondary summary-try-again-btn"
            disabled={rateLimited}
            onClick={onTryAgain}
          >
            Retry
          </button>
        </div>
      )}

      <div className="card summary-card" data-tour="analysis-summary">
        <div className="summary-card-main">
          <div className="summary-heading-group">
            <h2 className="pane-title summary-title">{title}</h2>
            <span className="summary-version-pill">{statusText}</span>
            <span className="summary-questions-count">
              {questionCount === 0 && counts.missing > 0
                ? openDecisionsLabel
                : `${questionCount} ${questionLabel}`}
            </span>
          </div>

          <div className="summary-badges" aria-label="Verification counts">
            <span className="badge status-label badge-confirmed">
              <StatusDot kind="confirmed" />
              <span>Confirmed</span>
              <span className="summary-badge-count">{counts.confirmed}</span>
            </span>
            <span className="badge status-label badge-unclear">
              <StatusDot kind="unclear" />
              <span>Unclear</span>
              <span className="summary-badge-count">{counts.unclear}</span>
            </span>
            {(counts.excluded ?? 0) > 0 && (
              <span className="badge status-label badge-excluded">
                <StatusDot kind="excluded" />
                <span>Excluded</span>
                <span className="summary-badge-count">{counts.excluded}</span>
              </span>
            )}
            <span className="badge status-label badge-missing">
              <StatusDot kind="missing" />
              <span>Missing</span>
              <span className="summary-badge-count">{counts.missing}</span>
            </span>
            <span className="badge status-label summary-badge-vague">
              <StatusDot kind="vague" />
              <span>Vague</span>
              <span className="summary-badge-count">{counts.vague}</span>
            </span>
          </div>
        </div>

        {hasAnyAction && (
          <div className="summary-actions">
            {onOpenEstimate && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onOpenEstimate}
              >
                <Lock size={16} />
                <span>Your estimate</span>
              </button>
            )}

            {hasCopyActions && primaryCopyAction && (
              <div ref={splitRef} className="summary-split-btn">
                <button
                  type="button"
                  className="btn btn-primary summary-split-main"
                  onClick={() => {
                    void runCopyAction(primaryCopyAction);
                  }}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  <span>{copied ? "Copied" : "Copy brief"}</span>
                </button>
                <button
                  ref={toggleBtnRef}
                  type="button"
                  className="btn btn-primary summary-split-toggle"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-controls={menuId}
                  aria-label="Copy brief options"
                  onClick={() => setMenuOpen((open) => !open)}
                  onKeyDown={handleToggleKeyDown}
                >
                  <ChevronDown size={16} />
                </button>

                {menuOpen && (
                  <div
                    id={menuId}
                    role="menu"
                    aria-label="Copy brief formats"
                    className="menu summary-copy-menu"
                  >
                    {menuItems.map((item, idx) => (
                      <button
                        key={item.id}
                        ref={(el) => {
                          menuItemRefs.current[idx] = el;
                        }}
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        className="menu-item"
                        onClick={() => {
                          setMenuOpen(false);
                          toggleBtnRef.current?.focus();
                          void runCopyAction(item.onSelect);
                        }}
                        onKeyDown={(e) => handleMenuItemKeyDown(e, idx)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live region for copy results only: replies are announced by the reply card and toast. */}
      <div
        className="summary-reply-region"
        aria-live="polite"
        aria-atomic="true"
      >
        {copied ? <span className="sr-only">Copied brief</span> : null}
      </div>
    </section>
  );
}
