import { useEffect, useRef } from "react";
import { CheckCircle, Spinner } from "../icons";

export type LoadingStage = "masked" | "rules" | "ai" | "verifying";

export type LoadingProgressProps = {
  stage: LoadingStage;
  stillWorking?: boolean;
  onCancel?: () => void;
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
    return <CheckCircle size={16} className="loading-step-glyph" />;
  }
  if (state === "current") {
    return <Spinner size={16} className="loading-step-glyph" />;
  }
  return <span className="loading-step-pending-dot" aria-hidden="true" />;
}

/**
 * Displays real-time analysis stages (masking, rules, AI proposal, and code
 * verification) beside skeleton cards matching the brief workspace.
 */
export function LoadingProgress({
  stage,
  stillWorking = false,
  onCancel,
}: LoadingProgressProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const currentIndex = PROGRESS_STEPS.findIndex((item) => item.id === stage);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || typeof window === "undefined" || typeof panel.scrollIntoView !== "function") return;
    panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [stage]);

  return (
    <section
      ref={panelRef}
      className="loading-progress"
      aria-label="Analysis progress"
      aria-busy="true"
      data-tour="loading-progress"
    >
      <div className="loading-layout">
        <div className="card loading-status-card">
          <p className="loading-summary" aria-live="polite">
            {STAGE_SUMMARIES[stage]}
          </p>
          {stillWorking && (
            <p className="loading-still-working" aria-live="polite">
              Still working...
            </p>
          )}
          {onCancel && <button type="button" className="btn btn-ghost loading-cancel" onClick={onCancel}>Cancel</button>}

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
          <div className="card skeleton-column skeleton-source">
            <div className="skeleton skeleton-line skeleton-heading" />
            <div className="skeleton skeleton-line skeleton-long" />
            <div className="skeleton skeleton-line skeleton-medium" />
            <div className="skeleton skeleton-line skeleton-long" />
            <div className="skeleton skeleton-line skeleton-short" />
          </div>

          <div className="card skeleton-column skeleton-sheet">
            <div className="skeleton skeleton-line skeleton-heading" />
            <div className="skeleton skeleton-line skeleton-long" />
            <div className="skeleton skeleton-line skeleton-medium" />
            <div className="skeleton skeleton-line skeleton-long" />
            <div className="skeleton skeleton-line skeleton-medium" />
            <div className="skeleton skeleton-line skeleton-short" />
          </div>

          <div className="card skeleton-column skeleton-ask">
            <div className="skeleton skeleton-line skeleton-heading" />
            <div className="skeleton skeleton-bubble" />
            <div className="skeleton skeleton-line skeleton-medium" />
            <div className="skeleton skeleton-line skeleton-short" />
          </div>
        </div>
      </div>
    </section>
  );
}
