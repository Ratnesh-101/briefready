import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type ToastKind = "success" | "info" | "warning";

export type ToastOptions = {
  kind?: ToastKind;
};

export type ToastContextValue = {
  toast: (message: string, opts?: ToastOptions) => void;
};

type ToastItem = {
  id: number;
  message: string;
  kind: ToastKind;
  exiting: boolean;
};

export function replaceVisibleToasts(_current: ToastItem[], next: ToastItem): ToastItem[] {
  return [next];
}

type Announcement = {
  id: number;
  text: string;
};

export const TOAST_AUTO_DISMISS_MS = 4000;
const EXIT_DURATION_MS = 200;

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

function ToastKindIcon({ kind }: { kind: ToastKind }) {
  if (kind === "success") {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M8.5 12.5l2.5 2.5 4.5-5" />
      </svg>
    );
  }

  if (kind === "warning") {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5" />
        <path d="M12 16h.01" />
      </svg>
    );
  }

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </svg>
  );
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export type ToastProviderProps = {
  children: ReactNode;
};

/**
 * Provides toast notification context and renders the accessible status live
 * region plus the bottom-right (bottom-center on mobile) toast viewport.
 */
export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const nextIdRef = useRef(0);
  const activeToastIdRef = useRef<number | null>(null);
  const dismissTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const exitTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const clearTimersFor = useCallback((id: number) => {
    const dismissTimer = dismissTimersRef.current.get(id);
    if (dismissTimer !== undefined) {
      clearTimeout(dismissTimer);
      dismissTimersRef.current.delete(id);
    }
    const exitTimer = exitTimersRef.current.get(id);
    if (exitTimer !== undefined) {
      clearTimeout(exitTimer);
      exitTimersRef.current.delete(id);
    }
  }, []);

  useEffect(() => {
    const dismissTimers = dismissTimersRef.current;
    const exitTimers = exitTimersRef.current;
    return () => {
      for (const timer of dismissTimers.values()) clearTimeout(timer);
      dismissTimers.clear();
      for (const timer of exitTimers.values()) clearTimeout(timer);
      exitTimers.clear();
    };
  }, []);

  const startDismiss = useCallback(
    (id: number) => {
      const dismissTimer = dismissTimersRef.current.get(id);
      if (dismissTimer !== undefined) {
        clearTimeout(dismissTimer);
        dismissTimersRef.current.delete(id);
      }

      if (prefersReducedMotion()) {
        clearTimersFor(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
        return;
      }

      if (exitTimersRef.current.has(id)) {
        return;
      }

      setToasts((prev) =>
        prev.map((item) => (item.id === id ? { ...item, exiting: true } : item)),
      );

      const exitTimer = setTimeout(() => {
        exitTimersRef.current.delete(id);
        if (activeToastIdRef.current === id) activeToastIdRef.current = null;
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, EXIT_DURATION_MS);
      exitTimersRef.current.set(id, exitTimer);
    },
    [clearTimersFor],
  );

  const toast = useCallback(
    (message: string, opts?: ToastOptions) => {
      if (message.trim().length === 0) return;

      const id = ++nextIdRef.current;
      const kind: ToastKind = opts?.kind ?? "info";

      setAnnouncement({ id, text: message });
      if (activeToastIdRef.current !== null) clearTimersFor(activeToastIdRef.current);
      activeToastIdRef.current = id;
      setToasts((previous) => replaceVisibleToasts(previous, { id, message, kind, exiting: false }));

      const timer = setTimeout(() => {
        dismissTimersRef.current.delete(id);
        startDismiss(id);
      }, TOAST_AUTO_DISMISS_MS);
      dismissTimersRef.current.set(id, timer);
    },
    [clearTimersFor, startDismiss],
  );

  const contextValue = useMemo<ToastContextValue>(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      <div
        className="toast-live-region"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {announcement ? <span key={announcement.id}>{announcement.text}</span> : null}
      </div>

      {toasts.length > 0 && (
        <section aria-label="Notifications">
          <div className="toast-viewport">
            {toasts.map((item) => (
              <div
                key={item.id}
                className={`toast-card toast-card--${item.kind}${item.exiting ? " is-exiting" : ""}`}
              >
                <span className="toast-icon">
                  <ToastKindIcon kind={item.kind} />
                </span>
                <span className="toast-message">{item.message}</span>
                <button
                  type="button"
                  className="toast-dismiss"
                  aria-label="Dismiss notification"
                  onClick={() => startDismiss(item.id)}
                >
                  <CloseIcon />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </ToastContext.Provider>
  );
}

/**
 * Returns the toast trigger `{ toast }` from the nearest `ToastProvider`.
 */
export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
