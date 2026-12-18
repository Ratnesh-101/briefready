import { useEffect, useRef, useState } from "react";
import {
  briefToMarkdown,
  briefToPlainText,
  type Brief,
  type BriefSection,
} from "../core/brief";
import {
  applyBriefEdits,
  briefLineKey,
  removedEditsMessage,
  type StaleBriefEdit,
} from "../core/briefEdits";
import type { BriefVersion } from "../core/briefVersion";
import { getChangedBriefLineKeys } from "../pipeline";
import { isTightDeadline } from "../core/riskFlags";
import type { ApprovalStatus } from "../core/scopePack";
import { ScopePackStatusPill } from "./ScopePackModal";
import { ChevronDown, Edit } from "./icons";
import { StatusDot } from "./marks";

type BriefEditorProps = {
  brief: Brief;
  v1Brief: Brief | null;
  briefVersion: BriefVersion;
  latestVersion?: BriefVersion;
  onChangeBriefVersion: (version: BriefVersion) => void;
  edits: Record<string, string>;
  onEditLine: (key: string, value: string) => void;
  onResetEdits: () => void;
  externalFallback?: { format: "plain" | "markdown"; seq: number } | null;
  /** Edits dropped after the recompute because their line no longer exists. */
  removedEditCount?: number;
  undoFocusKey?: string | null;
  canUndoRemovedEdits?: boolean;
  onUndoRemovedEdits?: () => void;
  staleEdits?: StaleBriefEdit[];
  feasibilityRisk?: boolean;
  onKeepStaleEdit?: (oldKey: string, newKey: string) => void;
  onUseReplyForStaleEdit?: (oldKey: string) => void;
  onOpenScopePack?: () => void;
  packApprovalStatus?: ApprovalStatus;
  packApprovalCode?: string | null;
  questionNumbers?: Record<string, number>;
  onAskQuestion?: (questionNumber: number) => void;
};

type LineKind = "missing" | "unclear" | "hedged" | "excluded";

const TO_CONFIRM_HEADINGS = new Set([
  "Deliverables checklist",
  "Open questions",
]);

function decisionFromBriefKey(key: string): string | null {
  if (key.startsWith("checklist:")) {
    return key.slice("checklist:".length);
  }
  const colonIndex = key.indexOf(":");
  if (colonIndex > 0 && !key.includes("#")) {
    return key.slice(0, colonIndex);
  }
  return null;
}

function getLineKind(heading: string, line: string): LineKind | null {
  if (/to be confirmed/i.test(line) || line.startsWith("[ ]")) {
    return "missing";
  }
  if (/hedged/i.test(line)) {
    return "hedged";
  }
  if (heading === "Out of scope" || line.startsWith("Not included:")) {
    return "excluded";
  }
  if (heading === "Open questions") {
    return "unclear";
  }
  return null;
}

/** A deadline of today (or same day) leaves no time to work, so it needs a confirmation chip. */
export function isSameDayDeadline(heading: string, line: string): boolean {
  return (heading === "Timeline" || heading === "Deadline") && isTightDeadline(line);
}

export function BriefEditor({
  brief,
  v1Brief,
  briefVersion,
  latestVersion,
  onChangeBriefVersion,
  edits,
  onEditLine,
  onResetEdits,
  externalFallback = null,
  removedEditCount = 0,
  undoFocusKey = null,
  canUndoRemovedEdits = false,
  onUndoRemovedEdits,
  staleEdits = [],
  feasibilityRisk = false,
  onKeepStaleEdit,
  onUseReplyForStaleEdit,
  onOpenScopePack,
  packApprovalStatus,
  packApprovalCode = null,
  questionNumbers,
  onAskQuestion,
}: BriefEditorProps) {
  const [copyStatus, setCopyStatus] = useState<string>("");
  // Messages stay visible in the live status line (e.g. clipboard fallback or reset).
  const [copyStatusVisible, setCopyStatusVisible] = useState<boolean>(false);
  const [fallbackFormat, setFallbackFormat] = useState<"plain" | "markdown" | null>(
    null,
  );
  const lastExternalFallbackSeqRef = useRef<number>(0);

  const hasV2 = v1Brief !== null;
  const resolvedLatestVersion: BriefVersion =
    latestVersion ?? (briefVersion !== "v1" ? briefVersion : "v2");
  const showingV1 = hasV2 && briefVersion === "v1";

  const effectiveV2Brief = applyBriefEdits(brief, edits);
  const displayedBrief =
    showingV1 && v1Brief
      ? applyBriefEdits(v1Brief, edits)
      : effectiveV2Brief;
  const fallbackText =
    fallbackFormat === "plain"
      ? briefToPlainText(displayedBrief)
      : fallbackFormat === "markdown"
        ? briefToMarkdown(displayedBrief)
        : null;

  useEffect(() => {
    if (
      externalFallback &&
      externalFallback.seq > lastExternalFallbackSeqRef.current
    ) {
      lastExternalFallbackSeqRef.current = externalFallback.seq;
      const label =
        externalFallback.format === "plain" ? "plain text" : "Markdown";
      setFallbackFormat(externalFallback.format);
      setCopyStatus(
        `Clipboard unavailable — copy the ${label} manually from the box below.`,
      );
      setCopyStatusVisible(true);
    }
  }, [externalFallback]);
  const changedKeys =
    hasV2 && !showingV1
      ? getChangedBriefLineKeys(v1Brief, displayedBrief)
      : new Set<string>();
  let firstChangedKey: string | null = null;
  if (changedKeys.size > 0) {
    for (let sIdx = 0; sIdx < displayedBrief.sections.length; sIdx += 1) {
      const section = displayedBrief.sections[sIdx];
      for (let lIdx = 0; lIdx < section.lines.length; lIdx += 1) {
        const candidateKey = briefLineKey(section, lIdx);
        if (changedKeys.has(candidateKey)) {
          firstChangedKey = candidateKey;
          break;
        }
      }
      if (firstChangedKey !== null) break;
    }
  }

  const hasEdits = Object.keys(edits).length > 0;
  const toConfirmSections = displayedBrief.sections.filter((section) =>
    TO_CONFIRM_HEADINGS.has(section.heading),
  );
  // Open-question lines already shown in the brief: a checklist row repeating
  // one of them is skipped so each open item is listed once in "To confirm".
  const openQuestionTexts = new Set(
    displayedBrief.sections
      .filter((section) => section.heading === "Open questions")
      .flatMap((section) => section.lines)
      .map((line) => line.trim()),
  );
  const seenToConfirmTexts = new Set<string>();
  const toConfirmEntries = toConfirmSections.flatMap((confirmSection) => {
    const isChecklist = confirmSection.heading === "Deliverables checklist";
    return confirmSection.lines
      .map((line, lineIndex) => ({ section: confirmSection, line, lineIndex }))
      .filter(({ line }) => {
        const text = line.trim();
        // Ticked checklist rows are already confirmed, not open items.
        if (isChecklist && /^\[x\]/i.test(text)) {
          return false;
        }
        // Rows already asked as an open question are not repeated here.
        if (isChecklist && openQuestionTexts.has(text)) {
          return false;
        }
        // Never list the same line twice in the "To confirm" block.
        if (seenToConfirmTexts.has(text)) {
          return false;
        }
        seenToConfirmTexts.add(text);
        return true;
      });
  });
  let renderedToConfirm = false;

  function renderBriefLine(
    section: BriefSection,
    line: string,
    lineIndex: number,
    isToConfirm: boolean,
  ) {
    const key = briefLineKey(section, lineIndex);
    const isChanged = changedKeys.has(key);
    const lineKind = getLineKind(section.heading, line);
    const isToBeConfirmed = /to be confirmed/i.test(line);
    const rawLine =
      brief.sections.find((item) => item.heading === section.heading)?.lines[
        lineIndex
      ] ?? line;
    const isAnsweredPages =
      key.toLowerCase().includes("pages") && /^\[x\]/i.test(rawLine);
    const isMissing = lineKind === "missing" && !isAnsweredPages;
    const isUnclear = lineKind === "unclear";
    const isHedged = lineKind === "hedged";
    const isExcluded = lineKind === "excluded";
    const isConfirmedFromReply = !isToConfirm && key.includes(":reply-");
    const decision = isToConfirm ? decisionFromBriefKey(key) : null;
    const isConfirmedChecklistRow =
      section.heading === "Deliverables checklist" && /^\[x\]/i.test(rawLine);
    const isHedgedQuestionRow =
      section.heading === "Open questions" && /hedged/i.test(rawLine);
    const questionNumber =
      isToConfirm &&
      decision !== null &&
      !isConfirmedChecklistRow &&
      !isHedgedQuestionRow
        ? questionNumbers?.[decision]
        : undefined;

    return (
      <li
        key={key}
        data-tour={key === firstChangedKey ? "v2-changes" : undefined}
        className={`brief-line-row${isChanged ? " brief-line-changed" : ""}${isMissing ? " brief-line-missing" : ""}${isToBeConfirmed ? " brief-line-tbc" : ""}`}
      >
        {isToConfirm ? (
          <StatusDot
            kind={isMissing ? "missing" : "not_checked"}
            className="brief-line-dot brief-confirm-dot"
          />
        ) : (
          isMissing && <StatusDot kind="missing" className="brief-line-dot" />
        )}
        <div className="brief-line-control">
          <span className="brief-line-mirror" aria-hidden="true">
            {line.length > 0 ? `${line}\u200b` : "\u00a0"}
          </span>
          <textarea
            rows={1}
            readOnly={showingV1}
            className={`brief-line-input${isChanged ? " brief-line-input-changed" : ""}${isMissing ? " brief-line-input-missing" : ""}${isUnclear ? " brief-line-input-unclear" : ""}${isHedged ? " brief-line-input-hedged" : ""}${isExcluded ? " brief-line-input-excluded" : ""}`}
            value={line}
            data-brief-line-key={key}
            aria-label={`${section.heading} line ${lineIndex + 1}${isMissing ? " (missing)" : ""}${isChanged ? " (updated)" : ""}`}
            onChange={(e) => {
              if (!showingV1) {
                onEditLine(key, e.target.value);
              }
            }}
          />
        </div>
        {!showingV1 && (
          <span className="brief-edit-icon" aria-hidden="true">
            <Edit size={13} />
          </span>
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
        {isSameDayDeadline(section.heading, line) && (
          <span className="badge status-label badge-unclear brief-deadline-chip">
            <StatusDot kind="unclear" />
            <span>very tight deadline: confirm</span>
          </span>
        )}
        {!showingV1 && isConfirmedFromReply && (
          <span className="badge status-label badge-confirmed brief-reply-badge">
            <StatusDot kind="confirmed" />
            <span>Confirmed · from reply</span>
          </span>
        )}
        {isChanged && (
          <span className="sr-only brief-updated-badge">Updated</span>
        )}
      </li>
    );
  }

  return (
    <section
      className="card brief-sheet"
      aria-labelledby="brief-heading"
      data-tour="brief-sheet"
    >
      <div className="pane-header brief-header">
        <div className="brief-title-group">
          <h2 id="brief-heading" className="pane-title">
            Code-checked brief
          </h2>
          {hasV2 && (
            <span className="badge brief-version-badge">{briefVersion}</span>
          )}
          {packApprovalStatus !== undefined && (
            <ScopePackStatusPill
              status={packApprovalStatus}
              code={packApprovalCode}
            />
          )}
        </div>
        <div className="button-group brief-actions">
          {onOpenScopePack && (
            <button
              type="button"
              className="btn btn-secondary brief-scope-pack-btn"
              onClick={onOpenScopePack}
            >
              Scope pack
            </button>
          )}
          {hasV2 && (
            <div
              className="segmented brief-version-toggle"
              role="group"
              aria-label={`Show v1 / ${resolvedLatestVersion}`}
            >
              <button
                type="button"
                className="segmented-item"
                aria-pressed={briefVersion === "v1"}
                onClick={() => onChangeBriefVersion("v1")}
              >
                Show v1
              </button>
              <button
                type="button"
                className="segmented-item"
                aria-pressed={briefVersion === resolvedLatestVersion}
                onClick={() => onChangeBriefVersion(resolvedLatestVersion)}
              >
                {`Show ${resolvedLatestVersion}`}
              </button>
            </div>
          )}
          {!showingV1 && hasEdits && (
            <button
              type="button"
              className="btn btn-ghost brief-reset-btn"
              onClick={() => {
                onResetEdits();
                setCopyStatus("Brief edits reset to verified values.");
                setCopyStatusVisible(true);
                setFallbackFormat(null);
              }}
            >
              Reset edits
            </button>
          )}
        </div>
      </div>

      {showingV1 && (
        <p className="muted-note brief-v1-note">
          {`Showing v1 (before client reply). Switch to ${resolvedLatestVersion} to see updates and edit.`}
        </p>
      )}

      <p className={copyStatusVisible ? "sr-status" : "sr-only"} aria-live="polite">
        {copyStatus}
      </p>

      <p className="muted-note brief-edit-hint" hidden={showingV1 || hasEdits}>
        Tip: every line is editable. Click a line, or hover it to see the pencil.
      </p>

      {fallbackText !== null && (
        <div className="fallback-box">
          <label htmlFor="brief-copy-fallback" className="field-label">
            Manual copy fallback
          </label>
          <textarea
            id="brief-copy-fallback"
            className="textarea"
            readOnly
            rows={8}
            value={fallbackText}
          />
        </div>
      )}

      {removedEditCount > 0 && (
        <div className="muted-note brief-removed-edits" role="status">
          <span>{removedEditsMessage(removedEditCount)}</span>{" "}
          {canUndoRemovedEdits && onUndoRemovedEdits && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                onUndoRemovedEdits();
                window.requestAnimationFrame(() => {
                  const target = undoFocusKey
                    ? Array.from(document.querySelectorAll<HTMLTextAreaElement>("[data-brief-line-key]"))
                        .find((input) => input.dataset.briefLineKey === undoFocusKey)
                    : null;
                  (target ?? document.getElementById("reply-textarea"))?.focus();
                });
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}

      {!showingV1 && staleEdits.length > 0 && (
        <div className="callout callout-warning brief-stale-edits" role="region" aria-label="Edited lines changed by the client reply">
          {staleEdits.map((item) => (
            <div className="brief-stale-edit" key={item.oldKey}>
              <p>Your edited version: “{item.mine}”</p>
              <p>Client now says: “{item.reply}”</p>
              <div className="button-group">
                <button type="button" className="btn btn-ghost" onClick={() => onKeepStaleEdit?.(item.oldKey, item.newKey)}>Keep mine</button>
                <button type="button" className="btn btn-ghost" onClick={() => onUseReplyForStaleEdit?.(item.oldKey)}>Use reply</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="brief-sections">
        {feasibilityRisk && (
          <p className="badge status-label badge-unclear brief-feasibility-chip" role="note">
            <StatusDot kind="unclear" />
            <span>Check feasibility</span>
          </p>
        )}
        {displayedBrief.sections.map((section) => {
          if (TO_CONFIRM_HEADINGS.has(section.heading)) {
            if (renderedToConfirm) {
              return null;
            }
            renderedToConfirm = true;
            return (
              <div key="to-confirm" className="brief-section brief-to-confirm">
                <h3>To confirm</h3>
                {toConfirmEntries.length === 0 ? (
                  <p className="muted-note">None</p>
                ) : (
                  <ul className="brief-lines brief-to-confirm-lines">
                    {toConfirmEntries.map((entry) =>
                      renderBriefLine(
                        entry.section,
                        entry.line,
                        entry.lineIndex,
                        true,
                      ),
                    )}
                  </ul>
                )}
              </div>
            );
          }

          const isTermsSection = section.heading === "Your terms";
          const sectionBody =
            section.lines.length === 0 ? (
              <p className="muted-note">None</p>
            ) : (
              <ul className="brief-lines">
                {section.lines.map((line, lineIndex) =>
                  renderBriefLine(section, line, lineIndex, false),
                )}
              </ul>
            );

          if (isTermsSection) {
            return (
              <details
                key={section.heading}
                className="brief-section brief-section-terms"
              >
                <summary className="brief-section-summary">
                  <ChevronDown size={16} className="brief-terms-chevron" />
                  <h3>{section.heading}</h3>
                </summary>
                <div className="brief-terms-body">{sectionBody}</div>
              </details>
            );
          }

          return (
            <div key={section.heading} className="brief-section">
              <h3>{section.heading}</h3>
              {sectionBody}
            </div>
          );
        })}
      </div>
    </section>
  );
}
