import { useState } from "react";
import {
  briefToMarkdown,
  briefToPlainText,
  type Brief,
} from "../core/brief";

type BriefEditorProps = {
  brief: Brief;
  edits: Record<string, string>;
  onEditLine: (key: string, value: string) => void;
  onResetEdits: () => void;
};

export function BriefEditor({
  brief,
  edits,
  onEditLine,
  onResetEdits,
}: BriefEditorProps) {
  const [copyStatus, setCopyStatus] = useState<string>("");
  const [fallbackText, setFallbackText] = useState<string | null>(null);

  const effectiveBrief: Brief = {
    sections: brief.sections.map((section, sectionIndex) => ({
      heading: section.heading,
      lines: section.lines.map((line, lineIndex) => {
        const key = `${sectionIndex}:${lineIndex}`;
        return edits[key] ?? line;
      }),
    })),
  };

  async function handleCopy(format: "plain" | "markdown") {
    const content =
      format === "plain"
        ? briefToPlainText(effectiveBrief)
        : briefToMarkdown(effectiveBrief);
    const label = format === "plain" ? "plain text" : "Markdown";

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(content);
      setFallbackText(null);
      setCopyStatus(`Copied brief as ${label}.`);
    } catch {
      setFallbackText(content);
      setCopyStatus(
        `Clipboard unavailable — copy the ${label} manually from the box below.`,
      );
    }
  }

  const hasEdits = Object.keys(edits).length > 0;

  return (
    <section className="card" aria-labelledby="brief-heading">
      <div className="pane-header">
        <h2 id="brief-heading">Verified brief</h2>
        <div className="button-group">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void handleCopy("plain")}
          >
            Copy as plain text
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void handleCopy("markdown")}
          >
            Copy as Markdown
          </button>
          {hasEdits && (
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
        {effectiveBrief.sections.map((section, sectionIndex) => (
          <div key={section.heading} className="brief-section">
            <h3>{section.heading}</h3>
            {section.lines.length === 0 ? (
              <p className="muted-note">None</p>
            ) : (
              <ul className="brief-lines">
                {section.lines.map((line, lineIndex) => {
                  const key = `${sectionIndex}:${lineIndex}`;
                  return (
                    <li key={key}>
                      <input
                        type="text"
                        className="brief-line-input"
                        value={line}
                        aria-label={`${section.heading} line ${lineIndex + 1}`}
                        onChange={(e) => onEditLine(key, e.target.value)}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
