import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { AlertCircle, Sparkles, X } from "../icons";

export type DemoTourStep = {
  id: string;
  title: string;
  description: string;
  targetSelector: string;
  fallbackSelector?: string;
};

export type RectLike = {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
};

export type PopoverPosition = {
  top: number;
  left: number;
  width: number;
  placement: "bottom" | "top" | "center";
};

export type DemoTourProps = {
  open: boolean;
  steps: readonly DemoTourStep[];
  stepIndex: number;
  busy?: boolean;
  recordedFallbackLabel?: string | null;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
};

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

const VIEWPORT_MARGIN = 12;
const TARGET_GAP = 12;

export function stepTourIndex(
  currentIndex: number,
  direction: "next" | "back",
  totalSteps: number,
): number {
  if (totalSteps <= 0) {
    return 0;
  }
  const delta = direction === "next" ? 1 : -1;
  return Math.max(0, Math.min(totalSteps - 1, currentIndex + delta));
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * Computes a clamped viewport position for the tour popover anchored to `targetRect`
 * so it repositions on any screen size (including narrow phones) and never renders off-screen.
 */
export function computePopoverPosition(
  targetRect: RectLike | null,
  popoverSize: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = VIEWPORT_MARGIN,
  gap = TARGET_GAP,
): PopoverPosition {
  const safeViewportW = Math.max(240, viewport.width);
  const safeViewportH = Math.max(200, viewport.height);
  const maxWidth = Math.max(200, Math.min(360, safeViewportW - margin * 2));
  const effectiveWidth = maxWidth;
  const effectiveHeight =
    popoverSize.height > 0 ? popoverSize.height : 220;

  const minTop = margin;
  const maxTop = Math.max(margin, safeViewportH - effectiveHeight - margin);
  const minLeft = margin;
  const maxLeft = Math.max(margin, safeViewportW - effectiveWidth - margin);

  if (!targetRect) {
    return {
      top: Math.round(
        Math.min(maxTop, Math.max(minTop, (safeViewportH - effectiveHeight) / 2)),
      ),
      left: Math.round(
        Math.min(maxLeft, Math.max(minLeft, (safeViewportW - effectiveWidth) / 2)),
      ),
      width: Math.round(maxWidth),
      placement: "center",
    };
  }

  const desiredLeft =
    targetRect.left + targetRect.width / 2 - effectiveWidth / 2;
  const clampedLeft = Math.round(Math.min(maxLeft, Math.max(minLeft, desiredLeft)));

  const belowTop = targetRect.bottom + gap;
  if (belowTop <= maxTop) {
    return {
      top: Math.round(Math.max(minTop, belowTop)),
      left: clampedLeft,
      width: Math.round(maxWidth),
      placement: "bottom",
    };
  }

  const aboveTop = targetRect.top - gap - effectiveHeight;
  if (aboveTop >= minTop) {
    return {
      top: Math.round(Math.min(maxTop, aboveTop)),
      left: clampedLeft,
      width: Math.round(maxWidth),
      placement: "top",
    };
  }

  const moreSpaceAbove = targetRect.top > safeViewportH - targetRect.bottom;
  return {
    top: Math.round(moreSpaceAbove ? minTop : maxTop),
    left: clampedLeft,
    width: Math.round(maxWidth),
    placement: moreSpaceAbove ? "top" : "bottom",
  };
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((el) => {
    if (el.closest("[hidden]") || el.getAttribute("aria-hidden") === "true") {
      return false;
    }
    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden";
    }
    return true;
  });
}

export function handleTourKeyDown(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "preventDefault" | "stopPropagation">,
  dialog: HTMLElement | null,
  onSkip: () => void,
): void {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    onSkip();
    return;
  }

  if (event.key !== "Tab" || !dialog) {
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

function findTargetElement(step: DemoTourStep | undefined): HTMLElement | null {
  if (!step || typeof document === "undefined") {
    return null;
  }
  const primary = document.querySelector<HTMLElement>(step.targetSelector);
  if (primary) {
    return primary;
  }
  if (step.fallbackSelector) {
    return document.querySelector<HTMLElement>(step.fallbackSelector);
  }
  return null;
}

function toRectLike(rect: DOMRect): RectLike {
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
    bottom: rect.bottom,
    right: rect.right,
  };
}

/**
 * Accessible guided 60-second demo tour popover anchored to `[data-tour]` targets,
 * with Escape/Skip exit, focus trapping and return, live step announcements,
 * reduced-motion support, and viewport-clamped positioning on phone widths.
 */
export function DemoTour({
  open,
  steps,
  stepIndex,
  busy = false,
  recordedFallbackLabel = null,
  onNext,
  onBack,
  onSkip,
}: DemoTourProps) {
  const titleId = useId();
  const bodyId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement | null>(null);
  const skipButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);
  const wasBusyRef = useRef<boolean>(false);
  const focusLostToBusyRef = useRef<boolean>(false);
  const onSkipRef = useRef(onSkip);

  const [targetRect, setTargetRect] = useState<RectLike | null>(null);
  const [position, setPosition] = useState<PopoverPosition>({
    top: 24,
    left: 24,
    width: 340,
    placement: "center",
  });

  useEffect(() => {
    onSkipRef.current = onSkip;
  }, [onSkip]);

  const currentStep = steps[stepIndex];
  const isFirstStep = stepIndex <= 0;
  const isLastStep = stepIndex >= steps.length - 1;

  const updateMeasurement = useCallback(() => {
    if (!open || typeof window === "undefined") {
      return;
    }
    const target = findTargetElement(currentStep);
    const rect = target ? toRectLike(target.getBoundingClientRect()) : null;
    setTargetRect(rect);

    const dialogEl = dialogRef.current;
    const popoverRect = dialogEl?.getBoundingClientRect();
    const popoverSize = {
      width: popoverRect && popoverRect.width > 0 ? popoverRect.width : 340,
      height: popoverRect && popoverRect.height > 0 ? popoverRect.height : 220,
    };

    setPosition(
      computePopoverPosition(rect, popoverSize, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    );
  }, [open, currentStep]);

  // Manage focus capture on open and focus return on close.
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const initialTarget =
        (nextButtonRef.current && !nextButtonRef.current.disabled
          ? nextButtonRef.current
          : skipButtonRef.current) ?? dialogRef.current;
      initialTarget?.focus();
    } else if (!open && wasOpenRef.current) {
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    }
    wasOpenRef.current = open;
  }, [open]);

  // Keep focus anchored inside the dialog when `busy` temporarily disables Next/Back.
  useEffect(() => {
    if (!open) {
      wasBusyRef.current = false;
      focusLostToBusyRef.current = false;
      return;
    }

    const dialog = dialogRef.current;
    if (busy && !wasBusyRef.current) {
      const active = document.activeElement;
      const droppedToBody = active === null || active === document.body;
      const onDisabledNav =
        active === nextButtonRef.current ||
        (dialog !== null &&
          active instanceof Node &&
          dialog.contains(active) &&
          active instanceof HTMLButtonElement &&
          active.disabled);
      if (droppedToBody || onDisabledNav) {
        focusLostToBusyRef.current = true;
        (dialog ?? skipButtonRef.current)?.focus();
      }
    } else if (!busy && wasBusyRef.current) {
      const active = document.activeElement;
      const stillOnDialogOrBody =
        active === null ||
        active === document.body ||
        active === dialog;
      if (
        focusLostToBusyRef.current &&
        stillOnDialogOrBody &&
        nextButtonRef.current &&
        !nextButtonRef.current.disabled
      ) {
        nextButtonRef.current.focus();
      }
      focusLostToBusyRef.current = false;
    }

    wasBusyRef.current = busy;
  }, [open, busy]);

  // Global keyboard handler (Escape exits, Tab traps focus inside dialog).
  useEffect(() => {
    if (!open) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      handleTourKeyDown(event, dialogRef.current, () => onSkipRef.current());
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  // Scroll the active target into view when the step changes, then keep anchored on resize/scroll.
  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    const target = findTargetElement(currentStep);
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    }
    updateMeasurement();
    const rafId = window.requestAnimationFrame(updateMeasurement);

    window.addEventListener("resize", updateMeasurement);
    window.addEventListener("scroll", updateMeasurement, true);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => updateMeasurement());
      if (target) observer.observe(target);
      if (dialogRef.current) observer.observe(dialogRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateMeasurement);
      window.removeEventListener("scroll", updateMeasurement, true);
      observer?.disconnect();
    };
  }, [open, currentStep, busy, recordedFallbackLabel, updateMeasurement]);

  if (!open || !currentStep) {
    return null;
  }

  const spotlightStyle: CSSProperties | undefined = targetRect
    ? {
        top: Math.max(4, targetRect.top - 4),
        left: Math.max(4, targetRect.left - 4),
        width: Math.max(0, targetRect.width + 8),
        height: Math.max(0, targetRect.height + 8),
      }
    : undefined;

  const popoverStyle: CSSProperties = {
    top: `${position.top}px`,
    left: `${position.left}px`,
    width: `${position.width}px`,
  };

  return (
    <div className="demo-tour-layer" data-placement={position.placement}>
      {spotlightStyle ? (
        <div className="demo-tour-spotlight" style={spotlightStyle} aria-hidden="true" />
      ) : (
        <div className="demo-tour-scrim" aria-hidden="true" />
      )}

      <div
        ref={dialogRef}
        className="card demo-tour-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        style={popoverStyle}
      >
        <div className="demo-tour-header">
          <span className="badge demo-tour-badge">
            <Sparkles size={12} />
            <span>60-second demo</span>
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-icon demo-tour-close-btn"
            aria-label="Close demo"
            title="Close demo"
            onClick={onSkip}
          >
            <X size={16} />
          </button>
        </div>

        <div
          id={bodyId}
          className="demo-tour-live"
          aria-live="polite"
          aria-atomic="true"
        >
          <p className="demo-tour-step-count">
            {`Step ${stepIndex + 1} of ${steps.length}`}
          </p>
          <h2 id={titleId} className="demo-tour-title">
            {currentStep.title}
          </h2>
          <p className="demo-tour-desc">{currentStep.description}</p>

          {recordedFallbackLabel && (
            <p className="callout callout-warning demo-tour-recorded-note" role="status">
              <AlertCircle size={15} className="demo-tour-recorded-icon" />
              <span>{recordedFallbackLabel}</span>
            </p>
          )}
        </div>

        <div className="demo-tour-actions">
          <button
            ref={skipButtonRef}
            type="button"
            className="btn btn-ghost demo-tour-skip-btn"
            onClick={onSkip}
          >
            Skip
          </button>
          <div className="demo-tour-nav-group">
            <button
              type="button"
              className="btn btn-secondary demo-tour-back-btn"
              disabled={isFirstStep || busy}
              onClick={onBack}
            >
              Back
            </button>
            <button
              ref={nextButtonRef}
              type="button"
              className="btn btn-primary demo-tour-next-btn"
              disabled={busy}
              onClick={onNext}
            >
              {busy ? "Analysing…" : isLastStep ? "Done" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
