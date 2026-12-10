import type { ChecklistItem } from "../core/checklist";
import type { VagueHit } from "../core/rules";
import type { Label, SubLabel, VerifiedPoint } from "../core/verifier";
import { getDecisionLabel, type PipelinePoint } from "../pipeline";

type PointsPaneProps = {
  text: string;
  points: PipelinePoint[];
  droppedCount: number;
  checklist: ChecklistItem[];
  vagueHits: VagueHit[];
  aiAvailable: boolean;
  labelOverrides: Record<string, Label>;
  selectedPointId: string | null;
  onSelectPoint: (id: string | null) => void;
  onToggleOverride: (point: VerifiedPoint) => void;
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
}: PointsPaneProps) {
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
            const isOverridden =
              labelOverrides[point.id] !== undefined &&
              labelOverrides[point.id] === point.label;
            const nextLabelText =
              point.label === "confirmed" ? "Unclear" : "Confirmed";

            const isSuperseded = Boolean(point.superseded);
            const isFromReply = Boolean(point.fromReply);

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

                      {point.reason && (
                        <p className="point-reason">Reason: {point.reason}</p>
                      )}
                    </>
                  )}
                </button>

                {!isSuperseded && !isFromReply && (
                  <div className="point-actions">
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() => onToggleOverride(point)}
                    >
                      Override label (mark {nextLabelText})
                    </button>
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
