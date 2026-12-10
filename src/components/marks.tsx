import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

export type MarkKind =
  | "confirmed"
  | "unclear"
  | "missing"
  | "hedged"
  | "excluded"
  | "conflict";

export type HighlightKind = MarkKind | "selected" | "vague";

type MarkProps = {
  kind: MarkKind;
  className?: string;
  style?: CSSProperties;
  compact?: boolean;
};

const MARK_WORDS: Record<MarkKind, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
  hedged: "Hedged",
  excluded: "Excluded",
  conflict: "Conflict",
};

function MarkGlyph({ kind }: { kind: MarkKind }) {
  switch (kind) {
    case "confirmed":
      return (
        <svg
          className="mark-glyph"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2.2 7.4L5.4 10.6L11.8 3.4"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "unclear":
      return (
        <svg
          className="mark-glyph mark-glyph-unclear"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M8 1.2C9.2 1.2 9.8 1.9 10.9 2.2C12 2.5 12.9 2.3 13.6 3.2C14.3 4.1 13.9 5 14.3 6C14.7 7 15.2 7.7 14.8 8.9C14.4 10.1 13.6 10.5 13.3 11.6C13 12.7 12.9 13.6 11.9 14.1C10.9 14.6 10.1 14 9 14.3C7.9 14.6 7.3 15.2 6.2 14.7C5.1 14.2 4.8 13.4 3.7 13C2.6 12.6 1.8 12.6 1.5 11.5C1.2 10.4 1.8 9.6 1.6 8.5C1.4 7.4 0.9 6.7 1.4 5.6C1.9 4.5 2.7 4.2 3.1 3.2C3.5 2.2 3.8 1.4 4.9 1.3C6 1.2 6.8 1.2 8 1.2Z"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6.4 6.1C6.5 5.2 7.2 4.7 8.1 4.7C9 4.7 9.6 5.3 9.6 6.1C9.6 6.9 8.9 7.3 8.3 7.8C8 8.1 7.9 8.4 7.9 9"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
          <circle cx="7.95" cy="11.1" r="0.85" fill="currentColor" />
        </svg>
      );
    case "missing":
      return (
        <svg
          className="mark-glyph"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 10.2L7 3.8L11 10.2"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "hedged":
      return (
        <svg
          className="mark-glyph"
          width="15"
          height="14"
          viewBox="0 0 15 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M1.8 7.6C3 5.4 4.6 5.4 6.2 7.4C7.8 9.4 9.4 9.4 11 7.2C11.8 6.1 12.6 5.6 13.4 5.8"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "conflict":
      return (
        <svg
          className="mark-glyph"
          width="15"
          height="14"
          viewBox="0 0 15 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2.2 4.8H12.4M10.1 2.6L12.6 4.8L10.1 7"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12.8 9.6H2.6M4.9 7.4L2.4 9.6L4.9 11.8"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "excluded":
      return (
        <svg
          className="mark-glyph mark-glyph-excluded"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2.5 7H11.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

/**
 * Renders a proofreader mark glyph (aria-hidden) alongside its visible word.
 */
export function Mark({
  kind,
  className,
  style,
  compact = false,
}: MarkProps) {
  return (
    <span
      className={`mark mark-${kind}${compact ? " mark-compact" : ""}${className ? ` ${className}` : ""}`}
      style={style}
      title={compact ? MARK_WORDS[kind] : undefined}
    >
      <MarkGlyph kind={kind} />
      <span className="mark-word">{MARK_WORDS[kind]}</span>
    </span>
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
 * Highlighter band wrapper matching source quotes and evidence clips.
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

const LEGEND_MARKS: MarkKind[] = [
  "confirmed",
  "unclear",
  "hedged",
  "conflict",
  "excluded",
  "missing",
];

/**
 * Displays the proofreader mark and highlight key for source & evidence views.
 */
export function MarkLegend({
  className,
  showVague = true,
  showSelected = false,
}: MarkLegendProps) {
  return (
    <div
      className={`legend mark-legend${className ? ` ${className}` : ""}`}
      aria-label="Highlight and mark legend"
    >
      {showSelected && (
        <span className="legend-item">
          <Highlight kind="selected">Selected</Highlight>
        </span>
      )}
      {LEGEND_MARKS.map((kind) => (
        <span key={kind} className="legend-item">
          <Mark kind={kind} />
        </span>
      ))}
      {showVague && (
        <span className="legend-item">
          <Highlight kind="vague">Vague term</Highlight>
        </span>
      )}
    </div>
  );
}
