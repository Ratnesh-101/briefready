import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  briefToMarkdown,
  briefToPlainText,
  type Brief,
} from "../core/brief";
import { getChangedBriefLineKeys } from "../pipeline";
import { Mark, type MarkKind } from "./marks";

type BriefEditorProps = {
  brief: Brief;
  v1Brief: Brief | null;
  briefVersion: "v1" | "v2";
  onChangeBriefVersion: (version: "v1" | "v2") => void;
  edits: Record<string, string>;
  onEditLine: (key: string, value: string) => void;
  onResetEdits: () => void;
};

function getLineMarkKind(heading: string, line: string): MarkKind | null {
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
  if (
    line.startsWith("[x]") ||
    heading === "Project" ||
    heading === "Deadline" ||
    heading === "Confirmed requirements"
  ) {
    return "confirmed";
  }
  return null;
}

export function BriefEditor({
  brief,
  v1Brief,
  briefVersion,
  onChangeBriefVersion,
  edits,
  onEditLine,
  onResetEdits,
}: BriefEditorProps) {
  const [copyStatus, setCopyStatus] = useState<string>("");
  const [copiedFormat, setCopiedFormat] = useState<"plain" | "markdown" | null>(
    null,
  );
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const hasV2 = v1Brief !== null;
  const showingV1 = hasV2 && briefVersion === "v1";

  const effectiveV2Brief: Brief = {
    sections: brief.sections.map((section, sectionIndex) => ({
      heading: section.heading,
      lines: section.lines.map((line, lineIndex) => {
        const key = `${sectionIndex}:${lineIndex}`;
        return edits[key] ?? line;
      }),
    })),
  };

  const displayedBrief = showingV1 ? v1Brief : effectiveV2Brief;
  const changedKeys =
    hasV2 && !showingV1
      ? getChangedBriefLineKeys(v1Brief, displayedBrief)
      : new Set<string>();

  const marginIndexByKey = new Map<string, number>();
  let nextMarginIndex = 0;
  for (const [sectionIndex, section] of displayedBrief.sections.entries()) {
    for (const [lineIndex, line] of section.lines.entries()) {
      const key = `${sectionIndex}:${lineIndex}`;
      const isChanged = changedKeys.has(key);
      const markKind = getLineMarkKind(section.heading, line);
      if (isChanged || markKind !== null) {
        marginIndexByKey.set(key, nextMarginIndex++);
      }
    }
  }

  async function handleCopy(format: "plain" | "markdown") {
    const content =
      format === "plain"
        ? briefToPlainText(displayedBrief)
        : briefToMarkdown(displayedBrief);
    const label = format === "plain" ? "plain text" : "Markdown";

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(content);
      setFallbackText(null);
      setCopiedFormat(format);
      setCopyStatus(`Copied brief as ${label}.`);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedFormat(null);
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      setCopiedFormat(null);
      setFallbackText(content);
      setCopyStatus(
        `Clipboard unavailable — copy the ${label} manually from the box below.`,
      );
    }
  }

  const hasEdits = Object.keys(edits).length > 0;

  return (
    <section className="card brief-sheet" aria-labelledby="brief-heading">
      <div className="pane-header">
        <div className="brief-title-group">
          <h2 id="brief-heading">Verified brief</h2>
          {hasV2 && (
            <span className="brief-version-label">{briefVersion}</span>
          )}
        </div>
        <div className="button-group">
          {hasV2 && (
            <div
              className="version-toggle"
              role="group"
              aria-label="Show v1 / v2"
            >
              <button
                type="button"
                className={`btn btn-small ${briefVersion === "v1" ? "btn-primary" : "btn-secondary"}`}
                aria-pressed={briefVersion === "v1"}
                onClick={() => onChangeBriefVersion("v1")}
              >
                Show v1
              </button>
              <button
                type="button"
                className={`btn btn-small ${briefVersion === "v2" ? "btn-primary" : "btn-secondary"}`}
                aria-pressed={briefVersion === "v2"}
                onClick={() => onChangeBriefVersion("v2")}
              >
                Show v2
              </button>
            </div>
          )}
          <button
            type="button"
            className={`btn btn-secondary btn-copy${copiedFormat === "plain" ? " is-copied" : ""}`}
            data-copy-label="Copy as plain text"
            onClick={() => void handleCopy("plain")}
          >
            <span className="btn-copy-text">
              {copiedFormat === "plain" ? "Copied" : "Copy as plain text"}
            </span>
          </button>
          <button
            type="button"
            className={`btn btn-secondary btn-copy${copiedFormat === "markdown" ? " is-copied" : ""}`}
            data-copy-label="Copy as Markdown"
            onClick={() => void handleCopy("markdown")}
          >
            <span className="btn-copy-text">
              {copiedFormat === "markdown" ? "Copied" : "Copy as Markdown"}
            </span>
          </button>
          {!showingV1 && hasEdits && (
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                onResetEdits();
                setCopyStatus("Brief edits reset to verified values.");
                setFallbackText(null);
              }}
            >
              Reset edits
            </button>
          )}
        </div>
      </div>

      {showingV1 && (
        <p className="muted-note">
          Showing v1 (before client reply). Switch to v2 to see updates and edit.
        </p>
      )}

      <p className="sr-status" aria-live="polite">
        {copyStatus}
      </p>

      {fallbackText !== null && (
        <div className="fallback-box">
          <label htmlFor="brief-copy-fallback">Manual copy fallback</label>
          <textarea
            id="brief-copy-fallback"
            readOnly
            rows={8}
            value={fallbackText}
          />
        </div>
      )}

      <div className="brief-sections">
        {displayedBrief.sections.map((section, sectionIndex) => {
          const isTermsSection = section.heading === "Your terms";
          const sectionBody =
            section.lines.length === 0 ? (
              <p className="muted-note">None</p>
            ) : (
              <ul className="brief-lines">
                {section.lines.map((line, lineIndex) => {
                  const key = `${sectionIndex}:${lineIndex}`;
                  const isChanged = changedKeys.has(key);
                  const markKind = getLineMarkKind(section.heading, line);
                  const isMissing = markKind === "missing";
                  const isUnclear = markKind === "unclear";
                  const isHedged = markKind === "hedged";
                  const isExcluded = markKind === "excluded";
                  const marginIndex = marginIndexByKey.get(key);

                  return (
                    <li
                      key={key}
                      className={`brief-line-row${isChanged ? " brief-line-changed" : ""}${isMissing ? " brief-line-missing" : ""}`}
                    >
                      {(isChanged || markKind !== null) && (
                        <span
                          className={`brief-line-margin brief-line-margin-${isChanged ? "v2" : markKind}`}
                          style={
                            marginIndex !== undefined
                              ? ({ "--i": marginIndex } as CSSProperties)
                              : undefined
                          }
                        >
                          {isChanged ? (
                            <span className="brief-margin-v2-word">v2</span>
                          ) : (
                            markKind !== null && <Mark kind={markKind} compact />
                          )}
                        </span>
                      )}
                      {isMissing && (
                        <span
                          className="brief-missing-caret"
                          aria-hidden="true"
                        >
                          ^
                        </span>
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
                          aria-label={`${section.heading} line ${lineIndex + 1}${isMissing ? " (missing)" : ""}${isChanged ? " (updated)" : ""}`}
                          onChange={(e) => {
                            if (!showingV1) {
                              onEditLine(key, e.target.value);
                            }
                          }}
                        />
                      </div>
                      {isChanged && (
                        <span className="brief-updated-marker">(updated)</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            );

          if (isTermsSection) {
            return (
              <details
                key={section.heading}
                className="brief-section brief-section-terms"
              >
                <summary className="brief-section-summary">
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
