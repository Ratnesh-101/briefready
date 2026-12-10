import { useEffect, useId, useRef, type ReactNode } from "react";

export type SpreadDrawerProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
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

export function SpreadDrawer({
  open,
  onClose,
  title = "Your estimate",
  children,
}: SpreadDrawerProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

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

  return (
    <div
      className={`drawer-backdrop${open ? " drawer-open" : ""}`}
      hidden={!open}
    >
      <div
        className="drawer-scrim"
        aria-hidden="true"
        onClick={() => onCloseRef.current()}
      />
      <div
        ref={dialogRef}
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="drawer-header">
          <h2 id={titleId} className="drawer-title">
            {title}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            className="btn btn-secondary btn-small drawer-close-btn"
            onClick={() => onCloseRef.current()}
          >
            Close
          </button>
        </header>

        <div className="drawer-body">{children}</div>

        <footer className="drawer-footer">
          <p className="drawer-footer-note">
            <svg
              className="drawer-lock-icon"
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <rect x="3" y="7" width="10" height="7" rx="1" />
              <path d="M5 7V5a3 3 0 0 1 6 0v2" />
            </svg>
            <span>Private: never included in anything you copy.</span>
          </p>
        </footer>
      </div>
    </div>
  );
}
