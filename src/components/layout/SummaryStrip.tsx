export type SummaryCounts = {
  confirmed: number;
  unclear: number;
  missing: number;
  vague: number;
};

export type SummaryStripProps = {
  counts: SummaryCounts;
  questionCount: number;
  briefVersion: "v1" | "v2";
  aiAvailable: boolean;
  onTryAgain?: () => void;
  replySummary?: string | null;
};

function ConfirmedGlyph() {
  return (
    <svg
      className="summary-mark-glyph"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2.2 7.4L5.4 10.6L11.8 3.4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UnclearGlyph() {
  return (
    <svg
      className="summary-mark-glyph"
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 1.2C9.2 1.2 9.8 1.9 10.9 2.2C12 2.5 12.9 2.3 13.6 3.2C14.3 4.1 13.9 5 14.3 6C14.7 7 15.2 7.7 14.8 8.9C14.4 10.1 13.6 10.5 13.3 11.6C13 12.7 12.9 13.6 11.9 14.1C10.9 14.6 10.1 14 9 14.3C7.9 14.6 7.3 15.2 6.2 14.7C5.1 14.2 4.8 13.4 3.7 13C2.6 12.6 1.8 12.6 1.5 11.5C1.2 10.4 1.8 9.6 1.6 8.5C1.4 7.4 0.9 6.7 1.4 5.6C1.9 4.5 2.7 4.2 3.1 3.2C3.5 2.2 3.8 1.4 4.9 1.3C6 1.2 6.8 1.2 8 1.2Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.4 6.1C6.5 5.2 7.2 4.7 8.1 4.7C9 4.7 9.6 5.3 9.6 6.1C9.6 6.9 8.9 7.3 8.3 7.8C8 8.1 7.9 8.4 7.9 9"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <circle cx="7.95" cy="11.1" r="0.85" fill="currentColor" />
    </svg>
  );
}

function MissingGlyph() {
  return (
    <svg
      className="summary-mark-glyph"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 10.2L7 3.8L11 10.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Quiet one-line verification summary with proofreader marks, brief version,
 * rules-only AI fallback notice, and polite live region for reply updates.
 */
export function SummaryStrip({
  counts,
  questionCount,
  briefVersion,
  aiAvailable,
  onTryAgain,
  replySummary,
}: SummaryStripProps) {
  const vagueLabel = counts.vague === 1 ? "vague term" : "vague terms";
  const questionLabel =
    questionCount === 1 ? "question ready" : "questions ready";

  return (
    <section className="summary-strip" aria-label="Analysis summary">
      <div className="summary-strip-row">
        <p className="summary-strip-counts">
          <span className="summary-mark summary-mark-confirmed">
            <ConfirmedGlyph />
            <span>{counts.confirmed} confirmed</span>
          </span>
          {", "}
          <span className="summary-mark summary-mark-unclear">
            <UnclearGlyph />
            <span>{counts.unclear} unclear</span>
          </span>
          {", "}
          <span className="summary-mark summary-mark-missing">
            <MissingGlyph />
            <span>{counts.missing} missing</span>
          </span>
          {", "}
          <span className="summary-mark summary-mark-vague">
            {counts.vague} {vagueLabel}
          </span>
          {"; "}
          <span className="summary-questions-count">
            {questionCount} {questionLabel}
          </span>
        </p>

        <span className="summary-version">Brief {briefVersion}</span>
      </div>

      {!aiAvailable && (
        <div className="summary-ai-strip" role="status">
          <p className="summary-ai-text">
            Rules-only mode: vague terms and dates were checked; AI extraction
            and questions were skipped.
          </p>
          <button
            type="button"
            className="btn btn-secondary summary-try-again-btn"
            onClick={onTryAgain}
          >
            Try AI again
          </button>
        </div>
      )}

      <div
        className="summary-reply-region"
        aria-live="polite"
        aria-atomic="true"
      >
        {replySummary ? (
          <p className="summary-reply-text">{replySummary}</p>
        ) : null}
      </div>
    </section>
  );
}
