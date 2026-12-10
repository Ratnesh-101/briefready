import { useEffect, useRef, useState } from "react";
import { BriefEditor } from "./components/BriefEditor";
import { HowItWorks } from "./components/layout/HowItWorks";
import { LoadingProgress } from "./components/layout/LoadingProgress";
import {
  MOBILE_ACTION_BAR_WRAPPER_CLASS,
  MobileActionBar,
} from "./components/layout/MobileActionBar";
import { PreviewBox } from "./components/layout/PreviewBox";
import { RequestInput } from "./components/layout/RequestInput";
import { ResultsLayout, type ResultsTab } from "./components/layout/ResultsLayout";
import { SiteFooter } from "./components/layout/SiteFooter";
import { SiteHeader } from "./components/layout/SiteHeader";
import { StatusRegion } from "./components/layout/StatusRegion";
import { SummaryStrip } from "./components/layout/SummaryStrip";
import { OriginalPane } from "./components/OriginalPane";
import { PointsPane } from "./components/PointsPane";
import { QuestionsView } from "./components/QuestionsView";
import { ReplyBox } from "./components/ReplyBox";
import { SpreadDrawer } from "./components/SpreadDrawer";
import { SpreadPanel } from "./components/SpreadPanel";
import { briefToPlainText } from "./core/brief";
import { EXAMPLES } from "./examples";
import { useAnalysis } from "./hooks/useAnalysis";
import { useBriefState } from "./hooks/useBriefState";

export default function App() {
  const brief = useBriefState();
  const [activeTab, setActiveTab] = useState<ResultsTab>("original");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [questionsUsed, setQuestionsUsed] = useState(false);
  const [copyLabel, setCopyLabel] = useState<string | undefined>(undefined);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const analysis = useAnalysis({
    requestText: brief.requestText,
    initialAiInput: brief.aiInput,
    onApplyAnalysis: brief.applyAnalysisResult,
    onChangeRequestText: brief.setRequestText,
    onResetBriefState: brief.resetBriefState,
    onResetUi: () => {
      setActiveTab("original");
      setDrawerOpen(false);
      setQuestionsUsed(false);
      setCopyLabel(undefined);
      setStatusMessage(null);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    },
  });

  const { computedResult, analysedText } = brief;
  const resultsVisible = !analysis.isLoading && computedResult !== null && analysedText !== null;
  const step: 1 | 2 | 3 | 4 = !resultsVisible
    ? 1
    : brief.hasReplyV2
      ? 4
      : questionsUsed || activeTab === "questions"
        ? 3
        : 2;

  function handleChooseExample(text: string) {
    analysis.handleSelectExample(text);
    analysis.handlePreparePreview(text);
  }

  async function handleRunAnalysis(overrideText?: string) {
    setQuestionsUsed(false);
    setCopyLabel(undefined);
    setStatusMessage(null);
    await analysis.handleSendAndAnalyse(overrideText);
  }

  function handleChangeTab(tab: ResultsTab) {
    setActiveTab(tab);
    if (tab === "questions") setQuestionsUsed(true);
  }

  async function handleCopyBrief() {
    if (!brief.displayedBrief) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(briefToPlainText(brief.displayedBrief));
      setCopyLabel("Copied");
      setStatusMessage("Copied brief as plain text.");
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopyLabel(undefined);
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      setCopyLabel(undefined);
      setStatusMessage("Clipboard unavailable — use Copy as plain text in the Verified brief section.");
    }
  }

  function handleMobileAction() {
    if (activeTab !== "questions") {
      handleChangeTab("questions");
      return;
    }
    if (brief.replyText.trim().length > 0) {
      brief.handleApplyReply(brief.replyText);
      return;
    }
    document.getElementById("reply-textarea")?.focus();
  }

  return (
    <div className={`app-shell${resultsVisible ? ` ${MOBILE_ACTION_BAR_WRAPPER_CLASS}` : ""}`}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <SiteHeader
        step={step}
        resultsVisible={resultsVisible}
        onOpenEstimate={() => setDrawerOpen(true)}
        onCopyBrief={() => void handleCopyBrief()}
        copyLabel={copyLabel}
      />

      <main id="main-content" tabIndex={-1}>
        <RequestInput
          value={brief.requestText}
          onChange={brief.setRequestText}
          examples={EXAMPLES}
          onSelectExample={handleChooseExample}
          onCheck={() => analysis.handlePreparePreview()}
          disabled={analysis.isLoading}
          error={!analysis.showPreview ? analysis.errorMsg : null}
        />

        <div className="request-utility-row">
          <button type="button" className="btn btn-small" onClick={analysis.handleClear} disabled={analysis.isLoading}>
            Clear
          </button>
        </div>

        {analysis.showPreview && (
          <PreviewBox
            maskedText={analysis.previewText}
            onChangeText={analysis.setPreviewText}
            maskedItems={analysis.maskResult?.items ?? []}
            onSend={() => void handleRunAnalysis()}
            onEditOriginal={() => analysis.setShowPreview(false)}
            disabled={analysis.isLoading}
            error={analysis.errorMsg}
          />
        )}

        <StatusRegion message={statusMessage} />

        {analysis.isLoading && analysis.progressStage !== "idle" && (
          <LoadingProgress stage={analysis.progressStage} />
        )}

        {!resultsVisible && !analysis.isLoading && <HowItWorks />}

        {resultsVisible && computedResult !== null && analysedText !== null && (
          <>
            <SummaryStrip
              counts={brief.summaryCounts}
              questionCount={brief.activeQuestions.length}
              briefVersion={brief.effectiveBriefVersion}
              aiAvailable={computedResult.aiAvailable}
              onTryAgain={() =>
                void handleRunAnalysis(
                  analysis.previewText.trim().length > 0 ? analysis.previewText : analysedText,
                )
              }
              replySummary={brief.replySummary}
            />

            <ResultsLayout
              activeTab={activeTab}
              onChangeTab={handleChangeTab}
              original={
                <OriginalPane
                  text={analysedText}
                  points={computedResult.points}
                  vagueHits={computedResult.vague}
                  selectedPointId={brief.selectedPointId}
                  onSelectPoint={brief.setSelectedPointId}
                />
              }
              points={
                <PointsPane
                  text={analysedText}
                  points={computedResult.points}
                  droppedCount={computedResult.droppedCount}
                  checklist={computedResult.checklist}
                  vagueHits={computedResult.vague}
                  aiAvailable={computedResult.aiAvailable}
                  labelOverrides={brief.labelOverrides}
                  selectedPointId={brief.selectedPointId}
                  onSelectPoint={brief.setSelectedPointId}
                  onToggleOverride={brief.handleToggleOverride}
                  onChangeOverrideReason={brief.handleChangeOverrideReason}
                  hideMissing
                  hideVague
                />
              }
              brief={
                <BriefEditor
                  brief={computedResult.brief}
                  v1Brief={brief.hasReplyV2 && brief.v1Result ? brief.v1Result.brief : null}
                  briefVersion={brief.effectiveBriefVersion}
                  onChangeBriefVersion={brief.setBriefVersion}
                  edits={brief.briefEdits}
                  onEditLine={brief.handleEditBriefLine}
                  onResetEdits={brief.handleResetBriefEdits}
                />
              }
              questions={
                <div
                  className="stack-gap"
                  onClickCapture={() => setQuestionsUsed(true)}
                  onFocusCapture={() => setQuestionsUsed(true)}
                >
                  {brief.spreadMode !== "off" && (
                    <p className="questions-order-note">Ordered by effort impact</p>
                  )}
                  <QuestionsView
                    questions={brief.activeQuestions}
                    rulesOnly={!computedResult.aiAvailable}
                  />
                  <ReplyBox
                    questions={brief.activeQuestions}
                    replyText={brief.replyText}
                    onChangeReplyText={brief.setReplyText}
                    feedback={brief.replyFeedback}
                    onApplyReply={brief.handleApplyReply}
                  />
                </div>
              }
            />
          </>
        )}
      </main>

      <SpreadDrawer open={resultsVisible && drawerOpen} onClose={() => setDrawerOpen(false)}>
        <SpreadPanel
          mode={brief.spreadMode}
          rates={brief.spreadRates}
          spread={brief.spread}
          clientBudgetMax={brief.clientBudgetMax}
          budgetWarning={brief.spreadBudgetWarning}
          onSelectPreset={brief.handleSelectSpreadPreset}
          onChangeRates={brief.handleChangeSpreadRates}
        />
      </SpreadDrawer>

      <SiteFooter />

      <MobileActionBar
        hidden={!resultsVisible}
        label={activeTab === "questions" ? "Apply reply" : "Send questions"}
        disabled={activeTab === "questions" && brief.activeQuestions.length === 0}
        onClick={handleMobileAction}
      />
    </div>
  );
}
