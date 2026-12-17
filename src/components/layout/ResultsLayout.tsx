import { useEffect, useRef, useState, type ReactNode } from "react";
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

/** The tab shown when results land. The brief is what the requirement asks for first. */
export const RESULTS_DEFAULT_TAB: ResultsTab = "brief";

const RESULTS_TABS: readonly { id: ResultsTab; label: string }[] = [
  { id: "brief", label: "Brief" },
  { id: "original", label: "Message" },
  { id: "points", label: "Review" },
  { id: "questions", label: "Questions & reply" },
];

const RESULTS_TAB_IDS: readonly ResultsTab[] = RESULTS_TABS.map(
  (tab) => tab.id,
);

function matchesMedia(query: string): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => matchesMedia(query));

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
    };
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, [query]);

  return matches;
}

/**
 * Responsive results workspace keeping all four panels mounted in a single DOM:
 * 2 columns at >= 1024px (brief left ~60% + sticky questions/reply right ~40%)
 * with collapsible Evidence (Message + Review) below, 1 column at 768-1023px,
 * and segmented tabs below 768px.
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
  const [sourceOpen, setSourceOpen] = useState(false);
  const isMobileTabs = useMediaQuery("(max-width: 767px)");
  const effectiveSourceOpen = isMobileTabs ? true : sourceOpen;

  useEffect(() => {
    if (activeTab === "original" || activeTab === "points") {
      setSourceOpen(true);
    }
  }, [activeTab]);

  function selectTab(tab: ResultsTab) {
    if (tab === "original" || tab === "points") {
      setSourceOpen(true);
    }
    onChangeTab(tab);
  }

  function panelA11yProps(tabId: ResultsTab) {
    return isMobileTabs
      ? { role: "tabpanel" as const, "aria-labelledby": `tab-${tabId}` }
      : {};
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
        {/* The brief comes first (~60% left); questions + reply sit in the sticky right column (~40%). */}
        <div
          id="panel-brief"
          {...panelA11yProps("brief")}
          data-panel-hidden={activeTab !== "brief" ? "true" : "false"}
          className="results-panel results-panel-brief"
        >
          {brief}
        </div>

        <div
          id="panel-questions"
          {...panelA11yProps("questions")}
          data-panel-hidden={activeTab !== "questions" ? "true" : "false"}
          className="results-panel results-panel-questions"
        >
          {questions}
        </div>

        <details
          open={effectiveSourceOpen}
          onToggle={(e) => {
            if (!isMobileTabs) {
              setSourceOpen(e.currentTarget.open);
            }
          }}
          className="results-source-details"
        >
          <summary className="results-source-summary">
            <span>Evidence &amp; client message</span>
            <ChevronDown size={16} className="results-source-chevron" />
          </summary>

          <div className="results-evidence-panels">
            <div
              id="panel-original"
              {...panelA11yProps("original")}
              data-panel-hidden={activeTab !== "original" ? "true" : "false"}
              className="results-panel results-panel-original"
            >
              {original}
            </div>

            <div
              id="panel-points"
              {...panelA11yProps("points")}
              data-panel-hidden={activeTab !== "points" ? "true" : "false"}
              className="results-panel results-panel-points"
            >
              {points}
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
