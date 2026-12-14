import { useEffect, useState } from "react";
import { Check, Copy, Github, Lock } from "../icons";
import { ThemeToggle } from "../ThemeToggle";

export type SiteHeaderProps = {
  step: 1 | 2 | 3 | 4;
  resultsVisible: boolean;
  onOpenEstimate: () => void;
  onCopyBrief: () => void;
  onHomeClick: () => void;
  copyLabel?: string;
  compact?: boolean;
};

const WORKFLOW_STEPS: readonly { num: 1 | 2 | 3 | 4; label: string }[] = [
  { num: 1, label: "Request" },
  { num: 2, label: "Review" },
  { num: 3, label: "Ask" },
  { num: 4, label: "Reply" },
];

function BrandLogoMark() {
  return (
    <svg
      className="site-logo-mark"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="5.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M7.5 8.5h9M7.5 12h5.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="m9.5 16 1.75 1.75L15.5 13.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Sticky top navigation bar with brand mark, navigation links, theme toggle,
 * and workflow step tracker plus brief actions when results are visible.
 */
export function SiteHeader({
  step,
  resultsVisible,
  onOpenEstimate,
  onCopyBrief,
  onHomeClick,
  copyLabel,
  compact = false,
}: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 4);
    }
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const resolvedCopyLabel =
    copyLabel && copyLabel.length > 0 ? copyLabel : "Copy brief";
  const isCopied = resolvedCopyLabel.toLowerCase() === "copied";

  const headerClass = [
    "site-header",
    scrolled || resultsVisible ? "site-header-scrolled" : "",
    compact ? "site-header-compact" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <header className={headerClass}>
      <div className="site-header-inner">
        <a href="#main-content" className="site-brand" onClick={(event) => { event.preventDefault(); onHomeClick(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <span className="site-brand-icon">
            <BrandLogoMark />
          </span>
          <span className="site-brand-name">BriefReady</span>
        </a>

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
                      {isDone ? <Check size={12} /> : item.num}
                    </span>
                    <span className="header-step-label">{item.label}</span>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        <div className="site-header-right">
          {resultsVisible ? (
            <div className="header-bar-actions">
              <button
                type="button"
                className="btn btn-secondary header-action-btn"
                onClick={onCopyBrief}
              >
                {isCopied ? <Check size={15} /> : <Copy size={15} />}
                <span>{resolvedCopyLabel}</span>
              </button>
              <button
                type="button"
                className="btn btn-ghost header-estimate-btn"
                onClick={onOpenEstimate}
              >
                <Lock size={15} />
                <span>Your estimate</span>
              </button>
            </div>
          ) : (
            <nav className="site-header-nav" aria-label="Primary navigation">
              <a
                href="#how-it-works"
                className="site-header-link site-header-how-it-works"
              >
                How it works
              </a>
              <a
                href="https://github.com/Ratnesh-101/briefready"
                target="_blank"
                rel="noreferrer"
                className="site-header-link site-header-github"
                aria-label="GitHub"
              >
                <Github size={16} />
                <span>GitHub</span>
              </a>
            </nav>
          )}

          <ThemeToggle className="btn btn-ghost btn-icon" />
        </div>
      </div>
    </header>
  );
}
