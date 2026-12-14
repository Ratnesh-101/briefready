import { Fragment, useState } from "react";
import { missingDecisionItems, type ChecklistItem } from "../core/checklist";
import { linkedQuestionId } from "../core/questions";
import type { VagueHit } from "../core/rules";
import type { VerifiedPoint } from "../core/verifier";
import {
  getDecisionLabel,
  type LabelOverride,
  type PipelinePoint,
} from "../pipeline";
import { Badge, Highlight, type BadgeKind } from "./marks";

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
  questionNumbers?: Record<string, number>;
  onAskQuestion?: (questionNumber: number) => void;
};

function getPointBadgeKind(point: PipelinePoint): BadgeKind {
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

function getMetaBadgeClass(tag: string): string {
  if (tag === "Snapped" || tag === "Client reply") {
    return "badge points-meta-badge points-meta-badge-brand";
  }
  return "badge points-meta-badge";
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
  questionNumbers,
  onAskQuestion,
}: PointsPaneProps) {
  const [editingReasonId, setEditingReasonId] = useState<string | null>(null);
  const missingItems = missingDecisionItems(checklist, aiAvailable);
  const firstMissingDecision =
    (
      missingItems.find((item) => questionNumbers?.[item.decision] !== undefined) ??
      missingItems[0]
    )?.decision ?? null;
  const firstConfirmedId =
    points.find(
      (p) =>
        p.label === "confirmed" &&
        p.subLabel !== "excluded" &&
        p.spans.length > 0,
    )?.id ?? null;

  return (
    <section
      className="card pane evidence-section"
      aria-labelledby="points-heading"
    >
      <div className="pane-header">
        <h2 id="points-heading" className="pane-title">
          Evidence
        </h2>
        <span className="muted-count">{points.length} point(s)</span>
      </div>

      {!aiAvailable && (
        <p className="callout callout-warning points-rules-note">
          Rules-only mode: AI extraction was unavailable. Vague terms and facts
          the rules found (dates, amounts, page counts) are listed to confirm;
          decisions the rules did not find are listed as missing.
        </p>
      )}

      {!hideMissing && missingItems.length > 0 && (
        <div
          className="missing-decisions-group"
          aria-labelledby="missing-decisions-heading"
        >
          <div className="missing-decisions-header">
            <h3 id="missing-decisions-heading" className="missing-decisions-title">
              Missing decisions
            </h3>
            <span className="badge badge-missing missing-decisions-count">
              {missingItems.length}
            </span>
          </div>
          <ul className="missing-list">
            {missingItems.map((item) => {
              const qNum = questionNumbers?.[item.decision];
              return (
                <li
                  key={item.decision}
                  className="missing-item"
                  data-tour={
                    item.decision === firstMissingDecision
                      ? "missing-decision"
                      : undefined
                  }
                >
                  <div className="missing-item-main">
                    <span className="missing-item-title">{item.title}</span>
                    <Badge kind="missing" />
                  </div>
                  {qNum !== undefined && (
                    <a
                      href={`#question-${qNum}`}
                      className="ask-question-link"
                      onClick={(e) => {
                        if (onAskQuestion) {
                          e.preventDefault();
                          onAskQuestion(qNum);
                        }
                      }}
                    >
                      {`Ask → Q${qNum}`}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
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

            const badgeKind = getPointBadgeKind(point);
            const questionNumber =
              !isSuperseded && linkedQuestionId(point) !== null
                ? questionNumbers?.[point.decision]
                : undefined;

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
                data-tour={
                  point.id === firstConfirmedId ? "confirmed-point" : undefined
                }
                className={`point-card${isSelected ? " point-card-selected" : ""}${isSuperseded ? " point-card-superseded" : ""}`}
              >
                <div className="point-row">
                  <button
                    type="button"
                    className="point-select-btn"
                    aria-pressed={isSelected}
                    onClick={() => onSelectPoint(isSelected ? null : point.id)}
                  >
                    <span className="point-top-row">
                      <span className="point-decision">
                        {getDecisionLabel(point.decision)}
                      </span>
                      <span className="point-badges-row">
                        <Badge kind={badgeKind} />
                        {metaTags.map((tag) => (
                          <span
                            key={tag}
                            className={getMetaBadgeClass(tag)}
                            title={
                              tag === "Snapped"
                                ? "Matched close wording in original text"
                                : undefined
                            }
                          >
                            {tag}
                          </span>
                        ))}
                      </span>
                    </span>

                    <span className="point-value">{point.value}</span>

                    {isFromReply ? (
                      point.reason && (
                        <span className="point-quote point-quote-confirmed">
                          {point.reason}
                        </span>
                      )
                    ) : (
                      <>
                        {point.quotes.length > 0 && (
                          <span className={`point-quote point-quote-${badgeKind}`}>
                            {point.quotes.map((q, idx) => (
                              <Fragment key={`${q}-${idx}`}>
                                {idx > 0 && ", "}
                                &ldquo;{q}&rdquo;
                              </Fragment>
                            ))}
                          </span>
                        )}

                        {showBaseReason && (
                          <span className="point-reason">
                            {`Reason: ${rawReason}`}
                          </span>
                        )}

                        {overrideReason && (
                          <span className="point-reason point-override-reason">
                            {`Overridden by you: ${overrideReason}`}
                          </span>
                        )}
                      </>
                    )}
                  </button>

                  {((!isSuperseded && !isFromReply) || questionNumber !== undefined) && (
                    <div className="point-actions">
                      <div className="point-actions-row">
                        {!isSuperseded && !isFromReply && (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost point-override-btn"
                              aria-label={`Change label to ${nextLabelText}`}
                              title={`Mark as ${nextLabelText}`}
                              onClick={() => {
                                setEditingReasonId(isOverridden ? null : point.id);
                                onToggleOverride(point);
                              }}
                            >
                              Change label
                            </button>
                            {isOverridden && !isEditingReason && (
                              <button
                                type="button"
                                className="btn btn-ghost point-reason-btn"
                                onClick={() => setEditingReasonId(point.id)}
                              >
                                {overrideReason ? "Edit reason" : "Add reason"}
                              </button>
                            )}
                          </>
                        )}
                        {questionNumber !== undefined && (
                          <a
                            href={`#question-${questionNumber}`}
                            className="ask-question-link"
                            onClick={(e) => {
                              if (onAskQuestion) {
                                e.preventDefault();
                                onAskQuestion(questionNumber);
                              }
                            }}
                          >
                            {`Ask → Q${questionNumber}`}
                          </a>
                        )}
                      </div>

                      {!isSuperseded && !isFromReply && isEditingReason && (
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
                            className="input override-reason-input"
                            placeholder="Why? (optional)"
                            value={overrideEntry?.reason ?? ""}
                            autoFocus
                            onChange={(e) =>
                              onChangeOverrideReason(point.id, e.target.value)
                            }
                          />
                          <button type="submit" className="btn btn-secondary">
                            Done
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!hideVague && (
        <div className="subsection points-vague-section">
          <h3 className="points-subsection-title">
            Vague terms flagged ({vagueHits.length})
          </h3>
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
        <p className="muted-note points-dropped-note">
          {droppedCount} AI suggestion(s) dropped because no matching quote was
          found in the request.
        </p>
      )}
    </section>
  );
}
