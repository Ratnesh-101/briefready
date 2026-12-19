import { useEffect, useId, useRef, useState } from "react";
import {
  formatWhatsAppApprovalMessage,
  type ApprovalStatus,
  type ScopePack,
} from "../core/scopePack";
import { Check, Copy, Lock, X } from "./icons";
import { StatusDot, type StatusDotKind } from "./marks";

export type ScopePackModalProps = {
  open: boolean;
  onClose: () => void;
  pack: ScopePack;
  onToggleIncludeEstimate?: (includeEstimate: boolean) => void;
  onApproveLocally?: () => void;
  onPrint?: () => void;
  title?: string;
};

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((el) => {
    if (el.closest("[hidden]") || el.getAttribute("aria-hidden") === "true") {
      return false;
    }
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  });

  // For native radio groups, only the active (or first) radio participates in Tab order.
  const checkedRadioNames = new Set<string>();
  for (const el of candidates) {
    if (
      el instanceof HTMLInputElement &&
      el.type === "radio" &&
      el.name &&
      el.checked
    ) {
      checkedRadioNames.add(el.name);
    }
  }

  const seenUncheckedRadioNames = new Set<string>();
  return candidates.filter((el) => {
    if (!(el instanceof HTMLInputElement) || el.type !== "radio" || !el.name) {
      return true;
    }
    if (checkedRadioNames.has(el.name)) {
      return el.checked;
    }
    if (seenUncheckedRadioNames.has(el.name)) {
      return false;
    }
    seenUncheckedRadioNames.add(el.name);
    return true;
  });
}

function PrintIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect width="12" height="8" x="6" y="14" />
    </svg>
  );
}

export function getScopePackApprovalMeta(
  status: ApprovalStatus,
  code?: string | null,
): {
  dotKind: StatusDotKind;
  badgeText: string;
  badgeClass: string;
} {
  if (status === "approved") {
    return {
      dotKind: "confirmed",
      badgeText: code
        ? `Approved in this browser only (${code})`
        : "Approved in this browser only",
      badgeClass: "scope-pack-approval-approved",
    };
  }
  if (status === "stale") {
    return {
      dotKind: "unclear",
      badgeText: "Approval stale",
      badgeClass: "scope-pack-approval-stale",
    };
  }
  return {
    dotKind: "not_checked",
    badgeText: "Pending approval",
    badgeClass: "scope-pack-approval-pending",
  };
}

export function ScopePackStatusPill({
  status,
  code,
  className,
}: {
  status: ApprovalStatus;
  code?: string | null;
  className?: string;
}) {
  const meta = getScopePackApprovalMeta(status, code);
  return (
    <span
      className={`badge scope-pack-approval-badge ${meta.badgeClass}${className ? ` ${className}` : ""}`}
      title="Recorded in this browser only; not a signed agreement."
    >
      <StatusDot kind={meta.dotKind} />
      <span>{meta.badgeText}</span>
    </span>
  );
}

function formatApprovalTimestamp(timestamp: number): string {
  if (!Number.isFinite(timestamp)) {
    return "recorded";
  }
  return new Date(timestamp).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

/**
 * Props-driven client Scope Pack modal with focus trap, Escape close,
 * opt-in estimate toggle, WhatsApp copy + manual fallback, approval badge,
 * and A4 printable root.
 */
export function ScopePackModal({
  open,
  onClose,
  pack,
  onToggleIncludeEstimate,
  onApproveLocally,
  onPrint,
  title = "Client Scope Pack",
}: ScopePackModalProps) {
  const titleId = useId();
  const estimateToggleId = useId();
  const whatsappTextareaId = useId();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  const copyTimerRef = useRef<number | null>(null);

  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const [copyStatusVisible, setCopyStatusVisible] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const target = closeButtonRef.current ?? dialogRef.current;
      target?.focus();
    } else if (!open && wasOpenRef.current) {
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const dialog = dialogRef.current;
      if (!dialog) {
        return;
      }

      const focusables = getFocusableElements(dialog);
      if (focusables.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;

      if (event.shiftKey) {
        if (
          active === first ||
          active === dialog ||
          !(active instanceof Node) ||
          !dialog.contains(active)
        ) {
          event.preventDefault();
          last.focus();
        }
      } else if (
        active === last ||
        !(active instanceof Node) ||
        !dialog.contains(active)
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const whatsappMessage = formatWhatsAppApprovalMessage(pack);
  const approvalMeta = getScopePackApprovalMeta(
    pack.approvalStatus,
    pack.approval?.code ?? pack.code,
  );

  async function handleCopyWhatsApp() {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(whatsappMessage);
      setCopyFailed(false);
      setCopied(true);
      setCopyStatus("Copied WhatsApp scope pack message to clipboard.");
      setCopyStatusVisible(false);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      setCopied(false);
      setCopyFailed(true);
      setCopyStatus(
        "Clipboard unavailable — copy the WhatsApp message manually from the box below.",
      );
      setCopyStatusVisible(true);
    }
  }

  function handlePrint() {
    if (onPrint) {
      onPrint();
      return;
    }
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  return (
    <div
      className={`scope-pack-backdrop${open ? " scope-pack-open" : ""}`}
      hidden={!open}
    >
      <div
        className="scope-pack-modal-scrim"
        aria-hidden="true"
        onClick={() => onCloseRef.current()}
      />
      <div
        ref={dialogRef}
        className="scope-pack-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="scope-pack-modal-header">
          <div className="scope-pack-modal-title-group">
            <h2 id={titleId} className="scope-pack-modal-title">
              {title}
            </h2>
            <div className="scope-pack-header-badges">
              <span className="badge scope-pack-code-badge">{pack.code}</span>
              <ScopePackStatusPill
                status={pack.approvalStatus}
                code={pack.approval?.code ?? pack.code}
              />
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="btn btn-ghost btn-icon scope-pack-close-btn"
            aria-label="Close"
            title="Close"
            onClick={() => onCloseRef.current()}
          >
            <X size={18} />
          </button>
        </div>

        <div className="scope-pack-modal-body">
          <div className="scope-pack-approval-log scope-pack-no-print" role="region" aria-label="Approval log">
            <div className="scope-pack-approval-log-details">
              <span className="badge scope-pack-approval-log-pill">
                <StatusDot kind={approvalMeta.dotKind} />
                <span>
                  {pack.approvalStatus === "approved" && pack.approval
                    ? `Approved in this browser only: ${pack.approval.code}`
                    : pack.approvalStatus === "stale" && pack.approval
                      ? `Browser approval log: ${pack.approval.code} (stale)`
                      : `Browser approval log: awaiting APPROVE ${pack.code}`}
                </span>
              </span>
              {pack.approvalStatus === "approved" && pack.approval && (
                <p className="muted-note scope-pack-approval-meta">
                  Recorded{" "}
                  <time dateTime={new Date(pack.approval.approvedAt).toISOString()}>
                    {formatApprovalTimestamp(pack.approval.approvedAt)}
                  </time>{" "}
                  ({pack.approval.source === "reply"
                    ? "via client reply, saved in this browser only"
                    : "marked in this browser only — not client sign-off"}).
                </p>
              )}
              {pack.approvalStatus === "stale" && pack.approval && (
                <p className="muted-note scope-pack-approval-meta">
                  Brief changed since {pack.approval.code} was approved. Current pack code is{" "}
                  <strong>{pack.code}</strong>.
                </p>
              )}
              {pack.approvalStatus === "pending" && (
                <p className="muted-note scope-pack-approval-meta">
                  Client can reply with <code>APPROVE {pack.code}</code> to record approval in this browser only.
                </p>
              )}
              <p className="muted-note scope-pack-approval-meta">
                This approval log is recorded in this browser only; it is not a signed agreement or proof the client approved. The 4-character code can collide.
              </p>
            </div>
            {onApproveLocally && pack.approvalStatus !== "approved" && (
              <button
                type="button"
                className="btn btn-secondary scope-pack-approve-btn"
                onClick={onApproveLocally}
              >
                <Check size={16} />
                <span>Mark approved in this browser only</span>
              </button>
            )}
          </div>

          <div className="scope-pack-modal-controls scope-pack-no-print">
            <label
              className="scope-pack-estimate-toggle"
              htmlFor={estimateToggleId}
            >
              <input
                id={estimateToggleId}
                type="checkbox"
                className="scope-pack-estimate-checkbox"
                checked={pack.includeEstimate}
                onChange={(event) =>
                  onToggleIncludeEstimate?.(event.target.checked)
                }
              />
              <span className="scope-pack-estimate-toggle-text">
                <span className="scope-pack-estimate-toggle-label">
                  Include effort estimate in scope pack
                </span>
                <span className="scope-pack-estimate-toggle-hint">
                  Off by default. Shares neutral effort (and fee if configured) — never internal rates or presets.
                </span>
              </span>
            </label>

            <div className="scope-pack-actions">
              <button
                type="button"
                className={`btn btn-primary btn-copy scope-pack-copy-btn${copied ? " is-copied" : ""}`}
                onClick={() => void handleCopyWhatsApp()}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span
                  className="btn-copy-sizer"
                  data-copy-label="Copy WhatsApp message"
                >
                  <span className="btn-copy-text">
                    {copied ? "Copied" : "Copy WhatsApp message"}
                  </span>
                </span>
              </button>

              <button
                type="button"
                className="btn btn-secondary scope-pack-print-btn"
                onClick={handlePrint}
              >
                <PrintIcon size={16} />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>

          <p
            className={`${copyStatusVisible ? "sr-status" : "sr-only"} scope-pack-no-print`}
            aria-live="polite"
          >
            {copyStatus}
          </p>

          <div className="fallback-box scope-pack-whatsapp-fallback scope-pack-no-print">
            <label htmlFor={whatsappTextareaId} className="field-label">
              {copyFailed
                ? "Clipboard unavailable — copy the WhatsApp message manually"
                : "WhatsApp approval message (manual copy)"}
            </label>
            <textarea
              id={whatsappTextareaId}
              readOnly
              className="textarea scope-pack-whatsapp-textarea"
              rows={6}
              value={whatsappMessage}
            />
          </div>

          <article className="scope-pack-print-root" aria-label="Printable scope pack">
            <header className="scope-pack-doc-header">
              <h3 className="scope-pack-doc-title">Scope Pack</h3>
              <p className="scope-pack-doc-meta">
                <span>
                  Pack code: <strong>{pack.code}</strong>
                </span>
                {" · "}
                <span>Brief {pack.briefVersion}</span>
                {" · "}
                <span>{approvalMeta.badgeText}</span>
              </p>
            </header>

            <div className="scope-pack-sections">
              {pack.sections.map((section) => (
                <section
                  key={section.heading}
                  className="scope-pack-section"
                  aria-label={section.heading}
                >
                  <h4 className="scope-pack-section-heading">{section.heading}</h4>
                  {section.lines.length === 0 ? (
                    <p className="scope-pack-empty-line">None specified</p>
                  ) : (
                    <ul className="scope-pack-section-list">
                      {section.lines.map((line, index) => (
                        <li
                          key={`${section.heading}-${index}`}
                          className="scope-pack-section-item"
                        >
                          {line}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            <footer className="scope-pack-doc-footer">
              <p className="scope-pack-doc-approval-prompt">
                {pack.approvalStatus === "approved" && pack.approval ? (
                  <>
                    Approved in this browser only with code{" "}
                    <code className="scope-pack-doc-code">{pack.approval.code}</code>
                    {" · "}
                    <time dateTime={new Date(pack.approval.approvedAt).toISOString()}>
                      {formatApprovalTimestamp(pack.approval.approvedAt)}
                    </time>
                  </>
                ) : (
                  <>
                    To approve this scope, reply with:{" "}
                    <code className="scope-pack-doc-code">APPROVE {pack.code}</code>
                  </>
                )}
              </p>
              <p className="muted-note scope-pack-doc-approval-caveat">
                {pack.approvalStatus === "approved" && pack.approval
                  ? "Recorded in this browser only — not a signed agreement or remote client sign-off."
                  : "Approval is recorded in this browser only and is not a signed agreement."}
              </p>
            </footer>
          </article>
        </div>

        <div className="scope-pack-modal-footer">
          <p className="scope-pack-footer-note">
            <Lock size={14} className="scope-pack-lock-icon" />
            <span>
              Client-ready pack: internal rates, presets, and private terms are excluded.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
