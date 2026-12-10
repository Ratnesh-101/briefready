import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import {
  AlertCircle,
  Arrows,
  CheckCircle,
  HelpCircle,
  MinusCircle,
  Wave,
} from "./icons";

export type MarkKind =
  | "confirmed"
  | "unclear"
  | "missing"
  | "hedged"
  | "excluded"
  | "conflict";

export type BadgeKind = MarkKind;

export type HighlightKind = MarkKind | "selected" | "vague";

const BADGE_WORDS: Record<BadgeKind, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
  hedged: "Hedged",
  excluded: "Excluded",
  conflict: "Conflict",
};

function BadgeIcon({ kind }: { kind: BadgeKind }) {
  switch (kind) {
    case "confirmed":
      return <CheckCircle size={14} />;
    case "unclear":
      return <HelpCircle size={14} />;
    case "missing":
      return <AlertCircle size={14} />;
    case "excluded":
      return <MinusCircle size={14} />;
    case "hedged":
      return <Wave size={14} />;
    case "conflict":
      return <Arrows size={14} />;
  }
}

export type BadgeProps = {
  kind: BadgeKind;
  className?: string;
  style?: CSSProperties;
  compact?: boolean;
  label?: string;
};

/**
 * Soft pill status badge combining an inline icon and visible label word.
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
      className={`badge badge-${kind}${compact ? " badge-compact" : ""}${className ? ` ${className}` : ""}`}
      style={style}
      title={compact ? word : undefined}
    >
      <BadgeIcon kind={kind} />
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
 * Displays the badge and highlight legend for the source message pane.
 */
export function MarkLegend({
  className,
  showVague = true,
  showSelected = false,
}: MarkLegendProps) {
  return (
    <div
      className={`legend mark-legend${className ? ` ${className}` : ""}`}
      aria-label="Highlight and badge legend"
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
  );
}
