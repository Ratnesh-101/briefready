import {
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type MarkKind =
  | "confirmed"
  | "unclear"
  | "missing"
  | "hedged"
  | "excluded"
  | "conflict";

export type BadgeKind = MarkKind;

export type StatusDotKind = BadgeKind | "vague" | "not_checked";

export type HighlightKind = MarkKind | "selected" | "vague";

const BADGE_WORDS: Record<BadgeKind, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
  hedged: "Hedged",
  excluded: "Excluded",
  conflict: "Conflict",
};

const STATUS_DOT_CLASSES: Record<StatusDotKind, string> = {
  confirmed: "status-dot-confirmed",
  unclear: "status-dot-unclear",
  missing: "status-dot-missing",
  hedged: "status-dot-hedged",
  excluded: "status-dot-excluded",
  conflict: "status-dot-conflict",
  vague: "status-dot-vague",
  not_checked: "status-dot-not-checked",
};

/**
 * 8px semantic status dot; always paired with a visible text label.
 */
export function StatusDot({
  kind,
  className,
}: {
  kind: StatusDotKind;
  className?: string;
}) {
  return (
    <span
      className={`status-dot ${STATUS_DOT_CLASSES[kind]}${className ? ` ${className}` : ""}`}
      aria-hidden="true"
    />
  );
}

export type BadgeProps = {
  kind: BadgeKind;
  className?: string;
  style?: CSSProperties;
  compact?: boolean;
  label?: string;
};

/**
 * Neutral status label combining an 8px dot and visible label word.
 */
export function Badge({
  kind,
  className,
  style,
  compact = false,
  label,
}: BadgeProps) {
  const word = label ?? BADGE_WORDS[kind];
  return (
    <span
      className={`badge status-label badge-${kind}${compact ? " badge-compact" : ""}${className ? ` ${className}` : ""}`}
      style={style}
      title={compact ? word : undefined}
    >
      <StatusDot kind={kind} />
      <span className="badge-label">{word}</span>
    </span>
  );
}

type MarkProps = {
  kind: MarkKind;
  className?: string;
  style?: CSSProperties;
  compact?: boolean;
};

/**
 * Compatibility wrapper around `Badge` so existing `Mark` imports keep working.
 */
export function Mark({
  kind,
  className,
  style,
  compact = false,
}: MarkProps) {
  return (
    <Badge
      kind={kind}
      className={className}
      style={style}
      compact={compact}
    />
  );
}

type HighlightProps = {
  kind: HighlightKind;
  className?: string;
  pointId?: string | null;
  onSelect?: () => void;
  style?: CSSProperties;
  children: ReactNode;
};

/**
 * Soft coloured inline highlight span for client message quotes and vague terms.
 */
export function Highlight({
  kind,
  className,
  pointId,
  onSelect,
  style,
  children,
}: HighlightProps) {
  const interactive = typeof onSelect === "function";

  function handleKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (!interactive) {
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect();
    }
  }

  return (
    <mark
      className={`hl hl-${kind}${interactive ? " hl-interactive" : ""}${className ? ` ${className}` : ""}`}
      data-point-id={pointId ?? undefined}
      style={style}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={interactive ? onSelect : undefined}
      onKeyDown={interactive ? handleKeyDown : undefined}
    >
      {children}
    </mark>
  );
}

type MarkLegendProps = {
  className?: string;
  showVague?: boolean;
  showSelected?: boolean;
};

const LEGEND_MARKS: BadgeKind[] = [
  "confirmed",
  "unclear",
  "hedged",
  "conflict",
  "excluded",
  "missing",
];

/**
 * Displays the badge and highlight legend inside a "?" help disclosure
 * that opens on focus and closes on Escape.
 */
export function MarkLegend({
  className,
  showVague = true,
  showSelected = false,
}: MarkLegendProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const openedOnPointerRef = useRef(false);
  const ignoreNextFocusRef = useRef(false);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      if (
        document.activeElement &&
        document.activeElement !== triggerRef.current
      ) {
        ignoreNextFocusRef.current = true;
        triggerRef.current?.focus();
      }
    }
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    const nextTarget = event.relatedTarget as Node | null;
    if (!event.currentTarget.contains(nextTarget)) {
      setOpen(false);
    }
  }

  return (
    <div
      className={`legend mark-legend-disclosure${className ? ` ${className}` : ""}`}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
    >
      <div className="legend-help-bar">
        <button
          ref={triggerRef}
          type="button"
          className="btn btn-ghost legend-help-trigger"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label="Label legend"
          title="Label legend"
          onMouseDown={() => {
            if (!open) {
              openedOnPointerRef.current = true;
            }
          }}
          onFocus={() => {
            if (ignoreNextFocusRef.current) {
              ignoreNextFocusRef.current = false;
              return;
            }
            setOpen(true);
          }}
          onClick={() => {
            if (openedOnPointerRef.current) {
              openedOnPointerRef.current = false;
              setOpen(true);
              return;
            }
            setOpen((prev) => !prev);
          }}
        >
          <span aria-hidden="true">?</span>
        </button>
      </div>

      <div
        id={panelId}
        className="mark-legend legend-help-panel"
        role="region"
        aria-label="Highlight and badge legend"
        hidden={!open}
      >
        {showSelected && (
          <span className="legend-item">
            <Highlight kind="selected">Selected</Highlight>
          </span>
        )}
        {LEGEND_MARKS.map((kind) => (
          <span key={kind} className="legend-item">
            <Badge kind={kind} />
          </span>
        ))}
        {showVague && (
          <span className="legend-item">
            <Highlight kind="vague">Vague term</Highlight>
          </span>
        )}
      </div>
    </div>
  );
}
