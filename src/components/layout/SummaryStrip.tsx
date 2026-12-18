import type { AiNotice } from "../../pipeline";
import type { BriefVersion } from "../../core/briefVersion";
import { PROJECT_KIND_LABELS, type ProjectKind } from "../../core/projectKind";
import type { ApprovalStatus } from "../../core/scopePack";
import { ScopePackStatusPill } from "../ScopePackModal";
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
  openStatusCount?: number;
  briefVersion: BriefVersion;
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
  onOpenScopePack?: () => void;
  packApprovalStatus?: ApprovalStatus;
  packApprovalCode?: string | null;
  onEditRequest?: () => void;
  projectKind?: ProjectKind;
  detectedProjectKind?: ProjectKind;
  projectKindOverridden?: boolean;
  hasAppliedReply?: boolean;
  onSelectProjectKind?: (next: ProjectKind | null) => void;
};

const PROJECT_KIND_ORDER: readonly ProjectKind[] = [
  "website",
  "web_app",
  "mobile_app",
  "design_branding",
];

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
  openStatusCount,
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
  onOpenScopePack,
  packApprovalStatus,
  packApprovalCode = null,
  projectKind,
  detectedProjectKind,
  projectKindOverridden,
  hasAppliedReply = false,
  onSelectProjectKind,
}: SummaryStripProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pendingKindSwitch, setPendingKindSwitch] = useState<{
    target: ProjectKind | null;
    label: string;
  } | null>(null);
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
  const hasAnyAction =
    hasCopyActions || Boolean(onOpenEstimate) || Boolean(onOpenScopePack);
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
  const resolvedOpenCount = openStatusCount ?? counts.missing;
  const openDecisionsLabel = `${resolvedOpenCount} ${resolvedOpenCount === 1 ? "decision" : "decisions"} still open`;
  const statusText = `${briefVersion} · ${aiAvailable ? "Code-checked" : "Rules-only"}`;
  const trimmedAiError = aiError?.trim() ?? "";
  const isRateLimitBanner =
    rateLimited || /too many requests|rate limit/i.test(trimmedAiError);
  const bannerMessage = isRateLimitBanner
    ? `${trimmedAiError || "Rate limit reached."} Rules-only mode: vague terms, dates and missing decisions were checked; AI extraction was skipped.`
    : "Rules-only mode: vague terms, dates and missing decisions were checked; AI extraction was skipped.";

  const showProjectKindSelector =
    projectKind !== undefined ||
    detectedProjectKind !== undefined ||
    onSelectProjectKind !== undefined;
  const resolvedDetectedKind: ProjectKind =
    detectedProjectKind ?? projectKind ?? "website";
  const resolvedActiveKind: ProjectKind = projectKind ?? resolvedDetectedKind;
  const isKindOverridden =
    projectKindOverridden ?? resolvedActiveKind !== resolvedDetectedKind;
  const activePendingSwitch = hasAppliedReply ? pendingKindSwitch : null;

  function requestProjectKindSwitch(nextTarget: ProjectKind | null) {
    const nextResolved = nextTarget ?? resolvedDetectedKind;
    if (nextTarget === null && !isKindOverridden) {
      setPendingKindSwitch(null);
      return;
    }
    if (nextTarget !== null && nextTarget === resolvedActiveKind && isKindOverridden) {
      setPendingKindSwitch(null);
      return;
    }
    if (nextTarget !== null && nextTarget === resolvedDetectedKind && !isKindOverridden) {
      setPendingKindSwitch(null);
      return;
    }
    if (hasAppliedReply) {
      setPendingKindSwitch({
        target: nextTarget,
        label: PROJECT_KIND_LABELS[nextResolved],
      });
      return;
    }
    setPendingKindSwitch(null);
    onSelectProjectKind?.(nextTarget);
  }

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
          <div
            className="summary-heading-group"
            tabIndex={0}
            role="group"
            aria-label="Brief status"
          >
            <h2 className="pane-title summary-title">{title}</h2>
            <span className="summary-version-pill">{statusText}</span>
            {packApprovalStatus !== undefined && (
              <ScopePackStatusPill
                status={packApprovalStatus}
                code={packApprovalCode}
              />
            )}
            <span className="summary-questions-count">
              {questionCount === 0 && resolvedOpenCount > 0
                ? openDecisionsLabel
                : `${questionCount} ${questionLabel}`}
            </span>
          </div>

          <div
            className="summary-badges"
            tabIndex={0}
            role="group"
            aria-label="Verification counts"
          >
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

          {showProjectKindSelector && (
            <div
              className="summary-project-kind"
              role="group"
              aria-label="Project type"
            >
              <span className="summary-project-kind-label">Project type</span>
              <div
                className="segmented summary-project-kind-chips"
                tabIndex={0}
                role="group"
                aria-label="Project type options"
              >
                {PROJECT_KIND_ORDER.map((kind) => {
                  const isActive = resolvedActiveKind === kind;
                  const isDetected = resolvedDetectedKind === kind;
                  const label = PROJECT_KIND_LABELS[kind];
                  const nextTarget =
                    kind === resolvedDetectedKind ? null : kind;
                  return (
                    <button
                      key={kind}
                      type="button"
                      className={`segmented-item summary-kind-chip${isActive ? " summary-kind-chip-active" : ""}`}
                      aria-pressed={isActive}
                      aria-label={
                        isDetected ? `${label} Auto (auto-detected)` : label
                      }
                      title={
                        isDetected ? "Auto-detected from request" : undefined
                      }
                      onClick={() => requestProjectKindSwitch(nextTarget)}
                    >
                      <span>{label}</span>
                      {isDetected && (
                        <>
                          {" "}
                          <span className="summary-kind-detected-tag">
                            Auto
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              {isKindOverridden && (
                <button
                  type="button"
                  className="btn btn-ghost summary-kind-reset-btn"
                  onClick={() => requestProjectKindSwitch(null)}
                >
                  {`Reset to detected (${PROJECT_KIND_LABELS[resolvedDetectedKind]})`}
                </button>
              )}

              {hasAppliedReply && !activePendingSwitch && (
                <span className="muted-note summary-kind-reply-note">
                  Reply applied — switching type keeps existing question numbers.
                </span>
              )}

              {activePendingSwitch && (
                <div
                  className="callout callout-warning summary-kind-confirm"
                  role="alert"
                >
                  <span className="summary-kind-confirm-text">
                    {`A client reply is already applied. Switch to ${activePendingSwitch.label}? Existing question numbers stay unchanged.`}
                  </span>
                  <div className="button-group">
                    <button
                      type="button"
                      className="btn btn-secondary summary-kind-confirm-btn"
                      onClick={() => {
                        onSelectProjectKind?.(activePendingSwitch.target);
                        setPendingKindSwitch(null);
                      }}
                    >
                      Switch type
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost summary-kind-cancel-btn"
                      onClick={() => setPendingKindSwitch(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {hasAnyAction && (
          <div className="summary-actions">
            {onOpenScopePack && (
              <button
                type="button"
                className="btn btn-secondary summary-scope-pack-btn"
                title="Open scope pack (approval is recorded in this browser only and is not a signed agreement)"
                onClick={onOpenScopePack}
              >
                <span>Scope pack</span>
              </button>
            )}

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
