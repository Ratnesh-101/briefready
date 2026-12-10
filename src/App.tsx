import { useRef, useState } from "react";
import { BriefEditor } from "./components/BriefEditor";
import { ChecklistView } from "./components/ChecklistView";
import { OriginalPane } from "./components/OriginalPane";
import { PointsPane } from "./components/PointsPane";
import { QuestionsView } from "./components/QuestionsView";
import { ReplyBox } from "./components/ReplyBox";
import { SpreadPanel } from "./components/SpreadPanel";
import { EXAMPLES } from "./examples";
import { useAnalysis } from "./hooks/useAnalysis";
import { useBriefState } from "./hooks/useBriefState";
import { getNextTabOnKey } from "./pipeline";

const MOBILE_TABS = [
  { id: "original", label: "Original" },
  { id: "points", label: "Points" },
  { id: "brief", label: "Brief" },
  { id: "questions", label: "Questions" },
] as const;

type MobileTab = (typeof MOBILE_TABS)[number]["id"];
const MOBILE_TAB_IDS: readonly MobileTab[] = MOBILE_TABS.map((tab) => tab.id);

export default function App() {
  const {
    requestText,
    setRequestText,
    analysedText,
    aiInput,
    labelOverrides,
    briefEdits,
    replyText,
    setReplyText,
    replyFeedback,
    briefVersion,
    setBriefVersion,
    spreadMode,
    spreadRates,
    selectedPointId,
    setSelectedPointId,
    v1Result,
    hasReplyV2,
    computedResult,
    spread,
    clientBudgetMax,
    spreadBudgetWarning,
    activeQuestions,
    handleToggleOverride,
    handleChangeOverrideReason,
    handleEditBriefLine,
    handleResetBriefEdits,
    handleApplyReply,
    handleSelectSpreadPreset,
    handleChangeSpreadRates,
    applyAnalysisResult,
    resetBriefState,
  } = useBriefState();

  const [activeTab, setActiveTab] = useState<MobileTab>("original");
  const tabRefs = useRef<Partial<Record<MobileTab, HTMLButtonElement | null>>>(
    {},
  );

  const {
    previewText,
    setPreviewText,
    showPreview,
    setShowPreview,
    maskedSummary,
    isLoading,
    errorMsg,
    aiNotice,
    handleSelectExample,
    handlePreparePreview,
    handleSendAndAnalyse,
    handleClear,
  } = useAnalysis({
    requestText,
    initialAiInput: aiInput,
    onApplyAnalysis: applyAnalysisResult,
    onChangeRequestText: setRequestText,
    onResetBriefState: resetBriefState,
    onResetUi: () => setActiveTab("original"),
  });

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="site-header">
        <h1>BriefReady</h1>
        <p className="subtitle">
          Paste a vague client request. Get a verified brief and the questions
          to ask.
        </p>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className="card input-card" aria-labelledby="input-heading">
          <div className="pane-header">
            <h2 id="input-heading">Client request</h2>
            <button
              type="button"
              className="btn btn-small"
              onClick={handleClear}
              disabled={isLoading}
            >
              Clear
            </button>
          </div>

          <div className="examples-bar" aria-label="Example client requests">
            <span className="examples-label">Try an example:</span>
            <div className="button-group">
              {EXAMPLES.map((example) => (
                <button
                  key={example.id}
                  type="button"
                  className="btn btn-chip"
                  disabled={isLoading}
                  onClick={() => handleSelectExample(example.text)}
                >
                  {example.label}
                </button>
              ))}
            </div>
          </div>

          <label htmlFor="request-textarea" className="field-label">
            Paste client message (WhatsApp, email, or notes)
          </label>
          <textarea
            id="request-textarea"
            className="request-textarea"
            rows={5}
            value={requestText}
            placeholder="e.g. Hi! I need a website for my bakery, something modern and simple..."
            onChange={(e) => setRequestText(e.target.value)}
            disabled={isLoading}
          />

          <div className="input-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={isLoading || requestText.trim().length === 0}
              onClick={handlePreparePreview}
            >
              Analyse
            </button>
          </div>

          {showPreview && (
            <div
              className="preview-box"
              role="region"
              aria-labelledby="preview-heading"
            >
              <h3 id="preview-heading">Preview of what will be sent</h3>
              {maskedSummary.length > 0 ? (
                <>
                  <p className="muted-note">
                    Personal items hidden before sending. You can edit this text
                    further before sending:
                  </p>
                  <ul className="masked-summary-list">
                    {maskedSummary.map((summaryItem) => (
                      <li key={summaryItem} className="masked-summary-item">
                        {summaryItem}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="muted-note">
                  No email, phone, URL, or UPI detected. Review and remove any
                  client names before sending.
                </p>
              )}

              <label htmlFor="preview-textarea" className="field-label">
                Masked request to send
              </label>
              <textarea
                id="preview-textarea"
                className="preview-textarea"
                rows={4}
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                disabled={isLoading}
              />

              <div className="button-group">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isLoading || previewText.trim().length === 0}
                  onClick={() => void handleSendAndAnalyse()}
                >
                  {isLoading ? "Analysing…" : "Send and analyse"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isLoading}
                  onClick={() => setShowPreview(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="status-region" aria-live="polite">
            {isLoading && (
              <p className="notice notice-loading">
                Analysing masked request…
              </p>
            )}
            {errorMsg && (
              <p className="notice notice-error" role="alert">
                {errorMsg}
              </p>
            )}
            {aiNotice && (
              <p className="notice notice-warning">{aiNotice}</p>
            )}
          </div>
        </section>

        <SpreadPanel
          mode={spreadMode}
          rates={spreadRates}
          spread={spread}
          clientBudgetMax={clientBudgetMax}
          budgetWarning={spreadBudgetWarning}
          onSelectPreset={handleSelectSpreadPreset}
          onChangeRates={handleChangeSpreadRates}
        />

        {computedResult === null || analysedText === null ? (
          <section className="card empty-state" aria-label="Getting started">
            <h2>No request analysed yet</h2>
            <p>
              Paste a client message above or pick one of the examples, then
              click <strong>Analyse</strong>. You will preview the masked text
              first, see every extracted claim checked against the client&rsquo;s
              exact words, edit the structured brief, and copy ready-to-send
              follow-up questions.
            </p>
          </section>
        ) : (
          <div className="results-wrapper">
            <div
              className="mobile-tabs"
              role="tablist"
              aria-label="Result sections"
            >
              {MOBILE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  aria-selected={activeTab === tab.id}
                  aria-controls={`panel-${tab.id}`}
                  className={`tab-btn ${activeTab === tab.id ? "tab-btn-active" : ""}`}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => {
                    const nextTab = getNextTabOnKey(
                      tab.id,
                      MOBILE_TAB_IDS,
                      e.key,
                    );
                    if (nextTab) {
                      e.preventDefault();
                      setActiveTab(nextTab);
                      tabRefs.current[nextTab]?.focus();
                    }
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="results-grid">
              <div
                id="panel-original"
                role="tabpanel"
                aria-labelledby="tab-original"
                className={
                  activeTab === "original" ? "" : "panel-hidden-mobile"
                }
              >
                <OriginalPane
                  text={analysedText}
                  points={computedResult.points}
                  vagueHits={computedResult.vague}
                  selectedPointId={selectedPointId}
                  onSelectPoint={setSelectedPointId}
                />
              </div>

              <div
                id="panel-points"
                role="tabpanel"
                aria-labelledby="tab-points"
                className={activeTab === "points" ? "" : "panel-hidden-mobile"}
              >
                <PointsPane
                  text={analysedText}
                  points={computedResult.points}
                  droppedCount={computedResult.droppedCount}
                  checklist={computedResult.checklist}
                  vagueHits={computedResult.vague}
                  aiAvailable={computedResult.aiAvailable}
                  labelOverrides={labelOverrides}
                  selectedPointId={selectedPointId}
                  onSelectPoint={setSelectedPointId}
                  onToggleOverride={handleToggleOverride}
                  onChangeOverrideReason={handleChangeOverrideReason}
                />
              </div>
            </div>

            <div
              id="panel-brief"
              role="tabpanel"
              aria-labelledby="tab-brief"
              className={`stack-gap ${activeTab === "brief" ? "" : "panel-hidden-mobile"}`}
            >
              <BriefEditor
                brief={computedResult.brief}
                v1Brief={hasReplyV2 && v1Result ? v1Result.brief : null}
                briefVersion={hasReplyV2 ? briefVersion : "v1"}
                onChangeBriefVersion={setBriefVersion}
                edits={briefEdits}
                onEditLine={handleEditBriefLine}
                onResetEdits={handleResetBriefEdits}
              />
              <ChecklistView checklist={computedResult.checklist} />
            </div>

            <div
              id="panel-questions"
              role="tabpanel"
              aria-labelledby="tab-questions"
              className={`stack-gap ${activeTab === "questions" ? "" : "panel-hidden-mobile"}`}
            >
              <QuestionsView questions={activeQuestions} />
              <ReplyBox
                questions={activeQuestions}
                replyText={replyText}
                onChangeReplyText={setReplyText}
                feedback={replyFeedback}
                onApplyReply={handleApplyReply}
              />
            </div>
          </div>
        )}
      </main>

      <footer className="site-footer">
        <p>
          AI proposes, code verifies. Nothing is stored on a server. Remove
          client names before pasting.{" "}
          <a
            href="https://github.com/Ratnesh-101/briefready"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </p>
      </footer>
    </div>
  );
}
