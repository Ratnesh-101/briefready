import { useEffect, useMemo, useState } from "react";
import { BriefEditor } from "./components/BriefEditor";
import { ErrorBoundary } from "./components/layout/ErrorBoundary";
import { HowItWorks } from "./components/layout/HowItWorks";
import { LoadingProgress } from "./components/layout/LoadingProgress";
import { MOBILE_ACTION_BAR_WRAPPER_CLASS, MobileActionBar } from "./components/layout/MobileActionBar";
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
import { useToast } from "./components/Toast";
import { briefToMarkdown, briefToPlainText } from "./core/brief";
import { EXAMPLES } from "./examples";
import { useAnalysis } from "./hooks/useAnalysis";
import { useBriefState } from "./hooks/useBriefState";

export default function App() {
  const brief = useBriefState();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<ResultsTab>("original");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const analysis = useAnalysis({
    requestText: brief.requestText,
    initialAiInput: brief.aiInput,
    onApplyAnalysis: brief.applyAnalysisResult,
    onChangeRequestText: brief.setRequestText,
    onResetBriefState: brief.resetBriefState,
    onResetUi: () => {
      setActiveTab("original");
      setDrawerOpen(false);
      setEditingRequest(false);
      setStatusMessage(null);
    },
  });

  useEffect(() => {
    if (!brief.replyFeedback) return;
    const { appliedCount: answered, unresolved } = brief.replyFeedback;
    const open = unresolved.length;
    toast(`Reply applied: ${answered} answered, ${open} open`, {
      kind: answered === 0 && open > 0 ? "warning" : "success",
    });
  }, [brief.replyFeedback, toast]);

  const { computedResult, analysedText } = brief;
  const resultsVisible = !analysis.isLoading && computedResult !== null && analysedText !== null;
  const isCompactRequest =
    (resultsVisible || (analysis.isLoading && computedResult !== null && !analysis.showPreview)) &&
    !editingRequest;
  const step: 1 | 2 | 3 | 4 = !resultsVisible ? 1 : brief.hasReplyV2 ? 4 : activeTab === "questions" ? 3 : 2;
  const questionNumbers = useMemo(
    () => Object.fromEntries(brief.activeQuestions.map((q, i) => [q.decision, i + 1])),
    [brief.activeQuestions],
  );
  const retryText =
    analysedText && analysis.previewText.trim().length > 0 ? analysis.previewText : (analysedText ?? "");

  function handleChooseExample(text: string) {
    analysis.handleSelectExample(text);
    analysis.handlePreparePreview(text);
  }

  async function handleRunAnalysis(overrideText?: string) {
    setStatusMessage(null);
    const ran = await analysis.handleSendAndAnalyse(overrideText);
    if (ran) setEditingRequest(false);
  }

  async function handleCopyBrief(format: "plain" | "markdown") {
    if (!brief.displayedBrief) return;
    const content =
      format === "plain" ? briefToPlainText(brief.displayedBrief) : briefToMarkdown(brief.displayedBrief);
    const label = format === "plain" ? "plain text" : "Markdown";
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(content);
      setStatusMessage(`Copied brief as ${label}.`);
      toast("Copied", { kind: "success" });
    } catch {
      setStatusMessage(`Clipboard unavailable — use Copy as ${label} in the Verified brief section.`);
    }
  }

  function handleMobileAction() {
    if (activeTab !== "questions") {
      setActiveTab("questions");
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
      <a href="#main-content" className="skip-link">Skip to main content</a>

      <SiteHeader
        step={step}
        resultsVisible={false}
        compact={resultsVisible}
        onOpenEstimate={() => setDrawerOpen(true)}
        onCopyBrief={() => void handleCopyBrief("plain")}
      />

      <main id="main-content" tabIndex={-1}>
        <RequestInput
          value={brief.requestText}
          onChange={brief.setRequestText}
          examples={EXAMPLES}
          onSelectExample={handleChooseExample}
          onCheck={() => analysis.handlePreparePreview()}
          onClear={analysis.handleClear}
          compact={isCompactRequest}
          onEdit={() => setEditingRequest(true)}
          disabled={analysis.isLoading}
          error={!analysis.showPreview ? analysis.errorMsg : null}
        >
          {analysis.showPreview ? (
            <PreviewBox
              embedded
              maskedText={analysis.previewText}
              onChangeText={analysis.setPreviewText}
              maskedItems={[
                ...(analysis.maskResult?.items ?? []),
                ...(analysis.maskResult?.sensitiveItems ?? []),
              ]}
              removableChips={analysis.removableChips}
              onRemoveChip={analysis.handleRemoveChip}
              onMarkPrivate={analysis.handleMarkPrivate}
              onSend={() => void handleRunAnalysis()}
              onEditOriginal={() => analysis.setShowPreview(false)}
              disabled={analysis.isLoading}
              error={analysis.errorMsg}
            />
          ) : null}
        </RequestInput>

        <StatusRegion message={statusMessage} />

        {analysis.isLoading && analysis.progressStage !== "idle" && (
          <LoadingProgress
            stage={analysis.progressStage}
            stillWorking={analysis.stillWorking}
          />
        )}

        {!resultsVisible && !analysis.isLoading && <HowItWorks />}

        {resultsVisible && computedResult !== null && analysedText !== null && (
          <ErrorBoundary key={analysedText}>
            <SummaryStrip
              title="Brief"
              counts={brief.summaryCounts}
              questionCount={brief.activeQuestions.length}
              briefVersion={brief.effectiveBriefVersion}
              aiAvailable={computedResult.aiAvailable}
              onTryAgain={() => void handleRunAnalysis(retryText)}
              replySummary={brief.replySummary}
              onCopyPlain={() => void handleCopyBrief("plain")}
              onCopyMarkdown={() => void handleCopyBrief("markdown")}
              onOpenEstimate={() => setDrawerOpen(true)}
              onEditRequest={() => setEditingRequest(true)}
            />

            <ResultsLayout
              activeTab={activeTab}
              onChangeTab={setActiveTab}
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
                  hideMissing={false}
                  hideVague
                  questionNumbers={questionNumbers}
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
                <div className="stack-gap">
                  {brief.spreadMode !== "off" && <p className="questions-order-note">Ordered by effort impact</p>}
                  <QuestionsView questions={brief.activeQuestions} rulesOnly={!computedResult.aiAvailable} />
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
          </ErrorBoundary>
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
