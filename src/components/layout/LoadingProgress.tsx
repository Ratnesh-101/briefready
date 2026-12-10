export type LoadingStage = "masked" | "rules" | "ai" | "verifying";

export type LoadingProgressProps = {
  stage: LoadingStage;
};

type StepState = "done" | "current" | "pending";

const PROGRESS_STEPS: readonly { id: LoadingStage; label: string }[] = [
  { id: "masked", label: "Masked" },
  { id: "rules", label: "Rules checked" },
  { id: "ai", label: "AI proposing points" },
  { id: "verifying", label: "Code verifying" },
];

const STAGE_SUMMARIES: Record<LoadingStage, string> = {
  masked: "Contacts masked. Starting checks.",
  rules: "Rules checked. Sending masked text for analysis.",
  ai: "AI proposing points from your masked message.",
  verifying: "Code verifying proposed points against the client's words.",
};

const STATE_LABELS: Record<StepState, string> = {
  done: "Done",
  current: "In progress",
  pending: "Pending",
};

function StepGlyph({ state }: { state: StepState }) {
  if (state === "done") {
    return (
      <svg
        className="loading-step-glyph"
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
  if (state === "current") {
    return (
      <svg
        className="loading-step-glyph"
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="7"
          cy="7"
          r="5"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <circle cx="7" cy="7" r="2.2" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg
      className="loading-step-glyph"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="7"
        cy="7"
        r="4.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

/**
 * Displays real-time analysis stages (masking, rules, AI proposal, and code
 * verification) above a three-column skeleton matching the brief workspace.
 */
export function LoadingProgress({ stage }: LoadingProgressProps) {
  const currentIndex = PROGRESS_STEPS.findIndex((item) => item.id === stage);

  return (
    <section
      className="loading-progress"
      aria-label="Analysis progress"
      aria-busy="true"
    >
      <div className="loading-status-card">
        <p className="loading-summary" aria-live="polite">
          {STAGE_SUMMARIES[stage]}
        </p>

        <ol className="loading-steps-list">
          {PROGRESS_STEPS.map((item, index) => {
            const state: StepState =
              index < currentIndex
                ? "done"
                : index === currentIndex
                  ? "current"
                  : "pending";

            return (
              <li
                key={item.id}
                className={`loading-step loading-step-${state}`}
                aria-current={state === "current" ? "step" : undefined}
              >
                <StepGlyph state={state} />
                <span className="loading-step-label">{item.label}</span>
                <span className="loading-step-state">
                  {STATE_LABELS[state]}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="workspace-skeleton" aria-hidden="true">
        <div className="skeleton-column skeleton-source">
          <div className="skeleton-line skeleton-heading" />
          <div className="skeleton-line skeleton-long" />
          <div className="skeleton-line skeleton-medium" />
          <div className="skeleton-line skeleton-long" />
          <div className="skeleton-line skeleton-short" />
        </div>

        <div className="skeleton-column skeleton-sheet">
          <div className="skeleton-sheet-margin" />
          <div className="skeleton-sheet-body">
            <div className="skeleton-line skeleton-heading" />
            <div className="skeleton-line skeleton-long" />
            <div className="skeleton-line skeleton-medium" />
            <div className="skeleton-line skeleton-long" />
            <div className="skeleton-line skeleton-medium" />
            <div className="skeleton-line skeleton-short" />
          </div>
        </div>

        <div className="skeleton-column skeleton-ask">
          <div className="skeleton-line skeleton-heading" />
          <div className="skeleton-bubble" />
          <div className="skeleton-line skeleton-medium" />
        </div>
      </div>
    </section>
  );
}
