import { useState } from "react";
import type { ChecklistItem } from "../core/checklist";
import type { VagueHit } from "../core/rules";
import type { SubLabel, VerifiedPoint } from "../core/verifier";
import {
  getDecisionLabel,
  type LabelOverride,
  type PipelinePoint,
} from "../pipeline";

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
};

const SUB_LABEL_TEXT: Record<SubLabel, string> = {
  excluded: "Excluded",
  hedged: "Hedged",
  conflict: "Conflict",
};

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
}: PointsPaneProps) {
  const [editingReasonId, setEditingReasonId] = useState<string | null>(null);
  const missingItems = aiAvailable
    ? checklist.filter((item) => item.status === "missing")
    : [];

  return (
    <section className="card pane" aria-labelledby="points-heading">
      <div className="pane-header">
        <h2 id="points-heading">Verified points &amp; flags</h2>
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
          {points.map((point) => {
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

            return (
              <li
                key={point.id}
                className={`point-card ${isSelected ? "point-card-selected" : ""} ${isSuperseded ? "point-card-superseded" : ""}`}
              >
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
                    <div className="badge-row">
                      <span
                        className={`badge ${
                          point.label === "confirmed"
                            ? "badge-confirmed"
                            : "badge-unclear"
                        }`}
                      >
                        {point.label === "confirmed" ? "Confirmed" : "Unclear"}
                      </span>
                      {point.subLabel && (
                        <span className={`badge badge-${point.subLabel}`}>
                          {SUB_LABEL_TEXT[point.subLabel]}
                        </span>
                      )}
                      {point.source === "rules" && (
                        <span className="badge badge-not-checked badge-rules">
                          found by rules
                        </span>
                      )}
                      {point.snapped && (
                        <span
                          className="badge badge-snapped"
                          title="Matched close wording in original text"
                        >
                          Snapped
                        </span>
                      )}
                      {isOverridden && (
                        <span className="badge badge-overridden">
                          Overridden
                        </span>
                      )}
                      {isFromReply && (
                        <span className="badge badge-reply">Client reply</span>
                      )}
                      {isSuperseded && (
                        <span className="badge badge-superseded">
                          Superseded
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="point-value">{point.value}</p>

                  {isFromReply ? (
                    point.reason && (
                      <p className="point-reason">Evidence: {point.reason}</p>
                    )
                  ) : (
                    <>
                      {point.quotes.length > 0 && (
                        <p className="point-quote">
                          Quote: {point.quotes.map((q) => `"${q}"`).join(", ")}
                        </p>
                      )}

                      {showBaseReason && (
                        <p className="point-reason">Reason: {rawReason}</p>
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
                        className="btn btn-small"
                        onClick={() => {
                          setEditingReasonId(isOverridden ? null : point.id);
                          onToggleOverride(point);
                        }}
                      >
                        Override label (mark {nextLabelText})
                      </button>
                      {isOverridden && !isEditingReason && (
                        <button
                          type="button"
                          className="btn btn-small btn-secondary"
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
              </li>
            );
          })}
        </ul>
      )}

      {missingItems.length > 0 && (
        <div className="subsection">
          <h3>Missing scope items</h3>
          <ul className="missing-list">
            {missingItems.map((item) => (
              <li key={item.decision} className="missing-item">
                <span>{item.title}</span>
                <span className="badge badge-missing">Missing</span>
              </li>
            ))}
          </ul>
        </div>
      )}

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
                  <span className="badge badge-vague">Vague</span>
                  <span>
                    &ldquo;{snippet}&rdquo;
                    {snippet.toLowerCase() !== hit.term.toLowerCase()
                      ? ` (${hit.term})`
                      : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {droppedCount > 0 && (
        <p className="muted-note">
          {droppedCount} AI suggestion(s) dropped because no matching quote was
          found in the request.
        </p>
      )}
    </section>
  );
}
