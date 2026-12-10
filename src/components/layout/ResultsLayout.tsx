import { useRef, useState, type ReactNode } from "react";
import { getNextTabOnKey } from "../../pipeline";
import { ChevronDown } from "../icons";

export type ResultsTab = "original" | "points" | "brief" | "questions";

export type ResultsLayoutProps = {
  original: ReactNode;
  points: ReactNode;
  brief: ReactNode;
  questions: ReactNode;
  activeTab: ResultsTab;
  onChangeTab: (tab: ResultsTab) => void;
};

const RESULTS_TABS: readonly { id: ResultsTab; label: string }[] = [
  { id: "original", label: "Message" },
  { id: "points", label: "Review" },
  { id: "brief", label: "Brief" },
  { id: "questions", label: "Questions" },
];

const RESULTS_TAB_IDS: readonly ResultsTab[] = RESULTS_TABS.map(
  (tab) => tab.id,
);

/**
 * Responsive results workspace keeping all four panels mounted in a single DOM:
 * 3 columns at >= 1280px (source | main | ask), 2 columns (main + ask) with
 * collapsible source above at 768-1279px, and segmented tabs below 768px.
 */
export function ResultsLayout({
  original,
  points,
  brief,
  questions,
  activeTab,
  onChangeTab,
}: ResultsLayoutProps) {
  const tabRefs = useRef<Partial<Record<ResultsTab, HTMLButtonElement | null>>>(
    {},
  );
  const [sourceOpen, setSourceOpen] = useState(true);

  function selectTab(tab: ResultsTab) {
    if (tab === "original") {
      setSourceOpen(true);
    }
    onChangeTab(tab);
  }

  return (
    <div className="results-layout">
      <div
        className="segmented results-tabs"
        role="tablist"
        aria-label="Result sections"
      >
        {RESULTS_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              aria-selected={isActive}
              aria-controls={`panel-${tab.id}`}
              className={`segmented-item results-tab-btn${isActive ? " results-tab-btn-active" : ""}`}
              onClick={() => selectTab(tab.id)}
              onKeyDown={(e) => {
                const nextTab = getNextTabOnKey(
                  tab.id,
                  RESULTS_TAB_IDS,
                  e.key,
                );
                if (nextTab) {
                  e.preventDefault();
                  selectTab(nextTab);
                  tabRefs.current[nextTab]?.focus();
                }
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="results-layout-grid">
        <details
          open={sourceOpen}
          onToggle={(e) => setSourceOpen(e.currentTarget.open)}
          className="results-source-details"
        >
          <summary className="results-source-summary">
            <span>Client message</span>
            <ChevronDown size={16} className="results-source-chevron" />
          </summary>

          <div
            id="panel-original"
            role="tabpanel"
            aria-labelledby="tab-original"
            data-panel-hidden={activeTab !== "original" ? "true" : "false"}
            className="results-panel results-panel-original"
          >
            {original}
          </div>
        </details>

        <div className="results-sheet-col">
          <div
            id="panel-points"
            role="tabpanel"
            aria-labelledby="tab-points"
            data-panel-hidden={activeTab !== "points" ? "true" : "false"}
            className="results-panel results-panel-points"
          >
            {points}
          </div>

          <div
            id="panel-brief"
            role="tabpanel"
            aria-labelledby="tab-brief"
            data-panel-hidden={activeTab !== "brief" ? "true" : "false"}
            className="results-panel results-panel-brief"
          >
            {brief}
          </div>
        </div>

        <div
          id="panel-questions"
          role="tabpanel"
          aria-labelledby="tab-questions"
          data-panel-hidden={activeTab !== "questions" ? "true" : "false"}
          className="results-panel results-panel-questions"
        >
          {questions}
        </div>
      </div>
    </div>
  );
}
