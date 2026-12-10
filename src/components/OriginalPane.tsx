import { Fragment } from "react";
import type { VagueHit } from "../core/rules";
import type { Span } from "../core/types";
import type { VerifiedPoint } from "../core/verifier";

type OriginalPaneProps = {
  text: string;
  points: VerifiedPoint[];
  vagueHits: VagueHit[];
  selectedPointId: string | null;
  onSelectPoint: (id: string | null) => void;
};

type SegmentKind = "plain" | "selected" | "confirmed" | "unclear" | "excluded" | "vague";

type TextSegment = {
  start: number;
  end: number;
  text: string;
  kind: SegmentKind;
  pointId: string | null;
};

function spanCovers(span: Span, start: number, end: number): boolean {
  return span.start <= start && end <= span.end;
}

/**
 * Splits `text` into contiguous non-overlapping slices aligned to all point
 * and vague-term spans so React renders every character safely as text.
 */
function buildTextSegments(
  text: string,
  points: VerifiedPoint[],
  vagueHits: VagueHit[],
  selectedPointId: string | null,
): TextSegment[] {
  if (text.length === 0) {
    return [];
  }

  const boundaries = new Set<number>([0, text.length]);
  const clamp = (index: number) => Math.max(0, Math.min(text.length, index));

  for (const point of points) {
    for (const span of point.spans) {
      boundaries.add(clamp(span.start));
      boundaries.add(clamp(span.end));
    }
  }
  for (const hit of vagueHits) {
    boundaries.add(clamp(hit.span.start));
    boundaries.add(clamp(hit.span.end));
  }

  const sorted = Array.from(boundaries).sort((a, b) => a - b);
  const selectedPoint = selectedPointId
    ? points.find((p) => p.id === selectedPointId)
    : undefined;

  const segments: TextSegment[] = [];

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (start >= end) {
      continue;
    }

    const isSelected = Boolean(
      selectedPoint?.spans.some((span) => spanCovers(span, start, end)),
    );

    const coveringPoints = points.filter((p) =>
      p.spans.some((span) => spanCovers(span, start, end)),
    );
    const isVague = vagueHits.some((hit) => spanCovers(hit.span, start, end));

    let kind: SegmentKind = "plain";
    let pointId: string | null = null;

    if (isSelected && selectedPoint) {
      kind = "selected";
      pointId = selectedPoint.id;
    } else if (coveringPoints.length > 0) {
      const first = coveringPoints[0];
      pointId = first.id;
      if (coveringPoints.some((p) => p.subLabel === "excluded")) {
        kind = "excluded";
      } else if (coveringPoints.some((p) => p.label === "unclear")) {
        kind = "unclear";
      } else {
        kind = "confirmed";
      }
    } else if (isVague) {
      kind = "vague";
    }

    segments.push({
      start,
      end,
      text: text.slice(start, end),
      kind,
      pointId,
    });
  }

  return segments;
}

const KIND_CLASS: Record<Exclude<SegmentKind, "plain">, string> = {
  selected: "hl hl-selected",
  confirmed: "hl hl-confirmed",
  unclear: "hl hl-unclear",
  excluded: "hl hl-excluded",
  vague: "hl hl-vague",
};

export function OriginalPane({
  text,
  points,
  vagueHits,
  selectedPointId,
  onSelectPoint,
}: OriginalPaneProps) {
  const segments = buildTextSegments(text, points, vagueHits, selectedPointId);

  return (
    <section className="card pane" aria-labelledby="original-heading">
      <div className="pane-header">
        <h2 id="original-heading">Sent request (masked)</h2>
        {selectedPointId !== null && (
          <button
            type="button"
            className="btn btn-small"
            onClick={() => onSelectPoint(null)}
          >
            Clear highlight
          </button>
        )}
      </div>

      <div className="legend" aria-label="Highlight legend">
        <span className="legend-item">
          <mark className="hl hl-selected">Selected</mark>
        </span>
        <span className="legend-item">
          <mark className="hl hl-confirmed">Confirmed</mark>
        </span>
        <span className="legend-item">
          <mark className="hl hl-unclear">Unclear</mark>
        </span>
        <span className="legend-item">
          <mark className="hl hl-excluded">Excluded</mark>
        </span>
        <span className="legend-item">
          <mark className="hl hl-vague">Vague term</mark>
        </span>
      </div>

      <div className="original-text-box" role="region" aria-label="Masked request text with highlights">
        {segments.map((seg) => {
          const key = `${seg.start}-${seg.end}`;
          if (seg.kind === "plain") {
            return <Fragment key={key}>{seg.text}</Fragment>;
          }

          return (
            <mark
              key={key}
              className={KIND_CLASS[seg.kind]}
              data-point-id={seg.pointId ?? undefined}
            >
              {seg.text}
            </mark>
          );
        })}
      </div>
    </section>
  );
}
