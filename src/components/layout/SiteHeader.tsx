export type SiteHeaderProps = {
  step: 1 | 2 | 3 | 4;
  resultsVisible: boolean;
  onOpenEstimate: () => void;
  onCopyBrief: () => void;
  copyLabel?: string;
};

const WORKFLOW_STEPS: readonly { num: 1 | 2 | 3 | 4; label: string }[] = [
  { num: 1, label: "Request" },
  { num: 2, label: "Review" },
  { num: 3, label: "Ask" },
  { num: 4, label: "Reply" },
];

/**
 * Top bar displaying the app title, subtitle, and when results are visible,
 * the four-step progress tracker plus brief copy and estimate drawer actions.
 */
export function SiteHeader({
  step,
  resultsVisible,
  onOpenEstimate,
  onCopyBrief,
  copyLabel,
}: SiteHeaderProps) {
  const resolvedCopyLabel =
    copyLabel && copyLabel.length > 0 ? copyLabel : "Copy brief";

  return (
    <header className="site-header header-bar">
      <div className="header-bar-main">
        <div className="header-bar-brand">
          <h1>BriefReady</h1>
          <p className="subtitle">
            Turn a vague client message into a verified brief and the questions
            to send back.
          </p>
        </div>

        {resultsVisible && (
          <div className="header-bar-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onCopyBrief}
            >
              {resolvedCopyLabel}
            </button>
            <button
              type="button"
              className="btn btn-secondary header-estimate-btn"
              onClick={onOpenEstimate}
            >
              <svg
                className="header-lock-glyph"
                width="14"
                height="14"
                viewBox="0 0 14 14"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="2.5"
                  y="6.2"
                  width="9"
                  height="6"
                  rx="1.2"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <path
                  d="M4.5 6.2V4.5C4.5 3.12 5.62 2 7 2C8.38 2 9.5 3.12 9.5 4.5V6.2"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              <span>Your estimate</span>
            </button>
          </div>
        )}
      </div>

      {resultsVisible && (
        <nav className="header-steps-nav" aria-label="Brief workflow steps">
          <ol className="header-steps-list">
            {WORKFLOW_STEPS.map((item) => {
              const isCurrent = item.num === step;
              const isDone = item.num < step;
              const stateClass = isCurrent
                ? "header-step-current"
                : isDone
                  ? "header-step-done"
                  : "header-step-pending";

              return (
                <li
                  key={item.num}
                  className={`header-step ${stateClass}`}
                  aria-current={isCurrent ? "step" : undefined}
                >
                  <span className="header-step-num" aria-hidden="true">
                    {item.num}
                  </span>
                  <span className="header-step-label">{item.label}</span>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
    </header>
  );
}
