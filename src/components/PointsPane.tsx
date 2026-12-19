import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { missingDecisionItems, type ChecklistItem } from "../core/checklist";
import { linkedQuestionId } from "../core/questions";
import type { VagueHit } from "../core/rules";
import type { VerifiedPoint } from "../core/verifier";
import {
  getDecisionLabel,
  type LabelOverride,
  type PipelinePoint,
} from "../pipeline";
import { ChevronDown } from "./icons";
import { Badge, Highlight, StatusDot, type BadgeKind } from "./marks";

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

function MoreDotsIcon() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="5" cy="12" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="19" cy="12" r="1.75" />
    </svg>
  );
}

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
    return "points-meta-badge points-meta-badge-brand";
  }
  return "points-meta-badge";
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
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuWrapRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const menuTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const menuIdPrefix = useId();

  useEffect(() => {
    if (!selectedPointId) {
      return;
    }
    setExpandedIds((prev) =>
      prev[selectedPointId] ? prev : { ...prev, [selectedPointId]: true },
    );
  }, [selectedPointId]);

  useEffect(() => {
    if (!openMenuId) {
      return;
    }
    const activeMenuId = openMenuId;
    function handlePointerDown(event: MouseEvent) {
      const target = event.target;
      const wrap = menuWrapRefs.current[activeMenuId];
      if (target instanceof Node && wrap && !wrap.contains(target)) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [openMenuId]);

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

  const activePoints = points.filter((p) => !p.superseded);
  const supersededPoints = points.filter((p) => Boolean(p.superseded));

  function renderPointCard(point: PipelinePoint, idx: number) {
    const isSelected = selectedPointId === point.id;
    const isExpanded = expandedIds[point.id] ?? isSelected;
    const isMenuOpen = openMenuId === point.id;
    const menuId = `${menuIdPrefix}-menu-${idx}`;

    const overrideEntry = labelOverrides[point.id];
    const isOverridden =
      overrideEntry !== undefined && overrideEntry.label === point.label;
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
    const decisionLabel = getDecisionLabel(point.decision);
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
          <div className="point-row-layout">
            <details
              className="point-details"
              open={isExpanded || undefined}
              onToggle={(e) => {
                const nextOpen = e.currentTarget.open;
                setExpandedIds((prev) =>
                  prev[point.id] === nextOpen
                    ? prev
                    : { ...prev, [point.id]: nextOpen },
                );
              }}
            >
              <summary className="point-summary">
                <span className="point-summary-main">
                  <span className="point-top-row">
                    <Badge kind={badgeKind} />
                    <span className="point-decision">{decisionLabel}</span>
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
                  <span className="point-value">{point.value}</span>
                </span>
                <ChevronDown size={14} className="point-summary-chevron" />
              </summary>

              <div className="point-expanded">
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
                        {point.quotes.map((q, qIdx) => (
                          <Fragment key={`${q}-${qIdx}`}>
                            {qIdx > 0 && ", "}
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

                {point.spans.length > 0 && (
                  <div className="point-expanded-actions">
                    <button
                      type="button"
                      className="btn btn-ghost point-highlight-btn"
                      aria-pressed={isSelected}
                      onClick={() => onSelectPoint(isSelected ? null : point.id)}
                    >
                      {isSelected ? "Clear highlight" : "Highlight in message"}
                    </button>
                  </div>
                )}
              </div>
            </details>

            {((!isSuperseded && !isFromReply) ||
              questionNumber !== undefined) && (
              <div className="point-row-controls">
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

                {!isSuperseded && !isFromReply && (
                  <div
                    ref={(el) => {
                      menuWrapRefs.current[point.id] = el;
                    }}
                    className="point-menu-wrap"
                    onKeyDown={(e: ReactKeyboardEvent<HTMLDivElement>) => {
                      if (e.key === "Escape" && isMenuOpen) {
                        e.preventDefault();
                        e.stopPropagation();
                        setOpenMenuId(null);
                        menuTriggerRefs.current[point.id]?.focus();
                      }
                    }}
                    onBlur={(e) => {
                      if (
                        isMenuOpen &&
                        !e.currentTarget.contains(
                          e.relatedTarget as Node | null,
                        )
                      ) {
                        setOpenMenuId(null);
                      }
                    }}
                  >
                    <button
                      ref={(el) => {
                        menuTriggerRefs.current[point.id] = el;
                      }}
                      type="button"
                      className="btn btn-ghost point-menu-trigger"
                      aria-expanded={isMenuOpen}
                      aria-controls={menuId}
                      aria-label={`Actions for ${decisionLabel}: ${point.value}`}
                      title="Row actions"
                      onClick={() =>
                        setOpenMenuId(isMenuOpen ? null : point.id)
                      }
                    >
                      <MoreDotsIcon />
                    </button>

                    <div
                      id={menuId}
                      className="menu point-action-menu"
                      hidden={!isMenuOpen}
                    >
                      <button
                        type="button"
                        className="menu-item point-override-btn"
                        title={`Mark as ${nextLabelText}`}
                        onClick={() => {
                          setOpenMenuId(null);
                          setEditingReasonId(isOverridden ? null : point.id);
                          onToggleOverride(point);
                        }}
                      >
                        {`Change label to ${nextLabelText}`}
                      </button>
                      {isOverridden && !isEditingReason && (
                        <button
                          type="button"
                          className="menu-item point-reason-btn"
                          onClick={() => {
                            setOpenMenuId(null);
                            setEditingReasonId(point.id);
                          }}
                        >
                          {overrideReason ? "Edit reason" : "Add reason"}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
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
      </li>
    );
  }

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
            <span className="missing-decisions-count">
              {missingItems.length}
            </span>
          </div>
          <p className="muted-text missing-decisions-note">
            Missing means the client has not stated this in the request yet. Ask
            using the link when shown; if there is no link, ask the client
            directly. Leave it open until they answer instead of assuming.
          </p>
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
                    <StatusDot kind="missing" />
                    <span className="missing-item-title">{item.title}</span>
                    <span className="missing-item-status">Missing</span>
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
        <>
          {activePoints.length > 0 && (
            <ul className="points-list">
              {activePoints.map((point, idx) => renderPointCard(point, idx))}
            </ul>
          )}

          {supersededPoints.length > 0 && (
            <details className="points-history-details">
              <summary className="points-history-summary">
                <span>{`Show history (${supersededPoints.length})`}</span>
                <ChevronDown size={14} className="points-history-chevron" />
              </summary>
              <ul className="points-list points-history-list">
                {supersededPoints.map((point, idx) =>
                  renderPointCard(point, activePoints.length + idx),
                )}
              </ul>
            </details>
          )}
        </>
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
