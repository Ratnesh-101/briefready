import { Fragment, useState, type CSSProperties } from "react";
import type { ChecklistItem } from "../core/checklist";
import type { VagueHit } from "../core/rules";
import type { VerifiedPoint } from "../core/verifier";
import {
  getDecisionLabel,
  type LabelOverride,
  type PipelinePoint,
} from "../pipeline";
import { Highlight, Mark, type HighlightKind, type MarkKind } from "./marks";

type PointsPaneProps = {
  text: string;
  points: PipelinePoint[];
  droppedCount: number;
  checklist: ChecklistItem[];
  vagueHits: VagueHit[];
  aiAvailable: boolean;
  labelOverrides: Record<string, LabelOverride>;
  selectedPointId: string | null;
  onSelectPoint: (id: string | null) => void;
  onToggleOverride: (point: VerifiedPoint) => void;
  onChangeOverrideReason: (pointId: string, reason: string) => void;
  hideMissing?: boolean;
  hideVague?: boolean;
};

function getPointMarkKind(point: PipelinePoint): MarkKind {
  if (point.subLabel === "excluded") {
    return "excluded";
  }
  if (point.subLabel === "conflict") {
    return "conflict";
  }
  if (point.subLabel === "hedged") {
    return "hedged";
  }
  return point.label === "confirmed" ? "confirmed" : "unclear";
}

function getPointHighlightKind(point: PipelinePoint): HighlightKind {
  return getPointMarkKind(point);
}

export function PointsPane({
  text,
  points,
  droppedCount,
  checklist,
  vagueHits,
  aiAvailable,
  labelOverrides,
  selectedPointId,
  onSelectPoint,
  onToggleOverride,
  onChangeOverrideReason,
  hideMissing = false,
  hideVague = false,
}: PointsPaneProps) {
  const [editingReasonId, setEditingReasonId] = useState<string | null>(null);
  const [redrawCounts, setRedrawCounts] = useState<Record<string, number>>({});
  const missingItems = aiAvailable
    ? checklist.filter((item) => item.status === "missing")
    : [];

  return (
    <section
      className="card pane evidence-section"
      aria-labelledby="points-heading"
    >
      <div className="pane-header">
        <h2 id="points-heading">Evidence</h2>
        <span className="muted-count">{points.length} point(s)</span>
      </div>

      {!aiAvailable && (
        <p className="info-note">
          Rules-only mode: AI extraction was unavailable, so only vague terms
          and date checks were run.
        </p>
      )}

      {points.length === 0 ? (
        <p className="muted-note">
          {aiAvailable
            ? "No grounded points were extracted from this request."
            : "No AI-extracted points available."}
        </p>
      ) : (
        <ul className="points-list">
          {points.map((point, index) => {
            const isSelected = selectedPointId === point.id;
            const overrideEntry = labelOverrides[point.id];
            const isOverridden =
              overrideEntry !== undefined &&
              overrideEntry.label === point.label;
            const overrideReason = isOverridden
              ? (point.overrideReason ?? overrideEntry.reason?.trim() ?? "")
              : "";
            const nextLabelText =
              point.label === "confirmed" ? "Unclear" : "Confirmed";

            const isSuperseded = Boolean(point.superseded);
            const isFromReply = Boolean(point.fromReply);
            const isEditingReason = isOverridden && editingReasonId === point.id;
            const fallbackUnclearReason =
              point.label === "unclear" && !isOverridden
                ? point.subLabel === "hedged"
                  ? "hedged wording"
                  : point.subLabel === "conflict"
                    ? "two statements disagree"
                    : "marked unclear by AI"
                : undefined;
            const rawReason = point.reason ?? fallbackUnclearReason;
            const showBaseReason =
              Boolean(rawReason) &&
              !(overrideReason && rawReason === "marked unclear by user");

            const markKind = getPointMarkKind(point);
            const highlightKind = getPointHighlightKind(point);
            const redrawCount = redrawCounts[point.id] ?? 0;

            const metaTags: string[] = [];
            if (point.source === "rules") {
              metaTags.push("found by rules");
            }
            if (point.snapped) {
              metaTags.push("Snapped");
            }
            if (isOverridden) {
              metaTags.push("Overridden");
            }
            if (isFromReply) {
              metaTags.push("Client reply");
            }
            if (isSuperseded) {
              metaTags.push("Superseded");
            }

            return (
              <li
                key={point.id}
                className={`point-card ${isSelected ? "point-card-selected" : ""} ${isSuperseded ? "point-card-superseded" : ""}`}
              >
                <div className="point-row-grid">
                  <div
                    className="point-margin-col"
                    style={{ "--i": index } as CSSProperties}
                  >
                    <Mark
                      key={redrawCount > 0 ? `${markKind}-${redrawCount}` : markKind}
                      kind={markKind}
                      className={redrawCount > 0 ? "mark-redraw" : undefined}
                    />
                  </div>

                  <div className="point-main-col">
                    <button
                      type="button"
                      className="point-select-btn"
                      aria-pressed={isSelected}
                      onClick={() => onSelectPoint(isSelected ? null : point.id)}
                    >
                      <div className="point-top-row">
                        <span className="point-decision">
                          {getDecisionLabel(point.decision)}
                        </span>
                        {metaTags.length > 0 && (
                          <span className="point-meta-notes">
                            {metaTags.map((tag, idx) => (
                              <Fragment key={tag}>
                                {idx > 0 && ", "}
                                <span
                                  className="point-meta-note"
                                  title={
                                    tag === "Snapped"
                                      ? "Matched close wording in original text"
                                      : undefined
                                  }
                                >
                                  {tag}
                                </span>
                              </Fragment>
                            ))}
                          </span>
                        )}
                      </div>

                      <p className="point-value">{point.value}</p>

                      {isFromReply ? (
                        point.reason && (
                          <p className="point-quote">
                            <Highlight kind="confirmed">
                              {point.reason}
                            </Highlight>
                          </p>
                        )
                      ) : (
                        <>
                          {point.quotes.length > 0 && (
                            <p className="point-quote">
                              {point.quotes.map((q, idx) => (
                                <Fragment key={`${q}-${idx}`}>
                                  {idx > 0 && ", "}
                                  <Highlight kind={highlightKind}>
                                    &ldquo;{q}&rdquo;
                                  </Highlight>
                                </Fragment>
                              ))}
                            </p>
                          )}

                          {showBaseReason && (
                            <p className="point-reason">
                              <span aria-hidden="true">Why: {rawReason}</span>
                              <span className="sr-only">
                                {`Reason: ${rawReason}`}
                              </span>
                            </p>
                          )}

                          {overrideReason && (
                            <p className="point-reason point-override-reason">
                              Overridden by you: {overrideReason}
                            </p>
                          )}
                        </>
                      )}
                    </button>

                    {!isSuperseded && !isFromReply && (
                      <div className="point-actions">
                        <div className="point-actions-row">
                          <button
                            type="button"
                            className="point-text-btn"
                            onClick={() => {
                              setEditingReasonId(isOverridden ? null : point.id);
                              setRedrawCounts((prev) => ({
                                ...prev,
                                [point.id]: (prev[point.id] ?? 0) + 1,
                              }));
                              onToggleOverride(point);
                            }}
                          >
                            {`Mark as ${nextLabelText}`}
                          </button>
                          {isOverridden && !isEditingReason && (
                            <button
                              type="button"
                              className="point-text-btn point-text-btn-secondary"
                              onClick={() => setEditingReasonId(point.id)}
                            >
                              {overrideReason ? "Edit reason" : "Add reason"}
                            </button>
                          )}
                        </div>

                        {isEditingReason && (
                          <form
                            className="override-reason-row"
                            onSubmit={(e) => {
                              e.preventDefault();
                              setEditingReasonId(null);
                            }}
                          >
                            <label
                              htmlFor={`override-reason-${point.id}`}
                              className="override-reason-label"
                            >
                              Why?
                            </label>
                            <input
                              id={`override-reason-${point.id}`}
                              type="text"
                              className="override-reason-input"
                              placeholder="Why? (optional)"
                              value={overrideEntry?.reason ?? ""}
                              autoFocus
                              onChange={(e) =>
                                onChangeOverrideReason(point.id, e.target.value)
                              }
                            />
                            <button type="submit" className="btn btn-small">
                              Done
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!hideMissing && missingItems.length > 0 && (
        <div className="subsection">
          <h3>Missing scope items</h3>
          <ul className="missing-list">
            {missingItems.map((item) => (
              <li key={item.decision} className="missing-item">
                <span>{item.title}</span>
                <Mark kind="missing" />
              </li>
            ))}
          </ul>
        </div>
      )}

      {!hideVague && (
        <div className="subsection">
          <h3>Vague terms flagged ({vagueHits.length})</h3>
          {vagueHits.length === 0 ? (
            <p className="muted-note">No vague terms detected.</p>
          ) : (
            <ul className="vague-list">
              {vagueHits.map((hit) => {
                const snippet = text.slice(hit.span.start, hit.span.end);
                return (
                  <li
                    key={`${hit.term}-${hit.span.start}`}
                    className="vague-flag"
                  >
                    <Highlight kind="vague">
                      &ldquo;{snippet}&rdquo;
                    </Highlight>
                    {snippet.toLowerCase() !== hit.term.toLowerCase()
                      ? ` (${hit.term})`
                      : ""}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {droppedCount > 0 && (
        <p className="muted-note">
          {droppedCount} AI suggestion(s) dropped because no matching quote was
          found in the request.
        </p>
      )}
    </section>
  );
}
