import { useEffect, useMemo, useRef, useState } from "react";
import { BriefEditor } from "./components/BriefEditor";
import { DemoTour, stepTourIndex, type DemoTourStep } from "./components/layout/DemoTour";
import { landOnResults } from "./components/layout/resultsFocus";
import { ResultsHeading } from "./components/layout/ResultsHeading";
import { ErrorBoundary } from "./components/layout/ErrorBoundary";
import { HowItWorks } from "./components/layout/HowItWorks";
import { LoadingProgress } from "./components/layout/LoadingProgress";
import { MOBILE_ACTION_BAR_WRAPPER_CLASS, MobileActionBar } from "./components/layout/MobileActionBar";
import {
  getMobileActionLabel,
  shouldShowMobileReplyButton,
} from "./components/layout/mobileActionLabel";
import { PreviewBox } from "./components/layout/PreviewBox";
import { RequestInput } from "./components/layout/RequestInput";
import { RESULTS_DEFAULT_TAB, ResultsLayout, type ResultsTab } from "./components/layout/ResultsLayout";
import { SiteFooter } from "./components/layout/SiteFooter";
import { SiteHeader } from "./components/layout/SiteHeader";
import { StatusRegion } from "./components/layout/StatusRegion";
import { SummaryStrip } from "./components/layout/SummaryStrip";
import { OriginalPane } from "./components/OriginalPane";
import { PointsPane } from "./components/PointsPane";
import { QuestionsView } from "./components/QuestionsView";
import { ReplyBox } from "./components/ReplyBox";
import { ScopePackModal } from "./components/ScopePackModal";
import { SpreadDrawer } from "./components/SpreadDrawer";
import { SpreadPanel } from "./components/SpreadPanel";
import { useToast } from "./components/Toast";
import {
  findInitialActiveSavedChat,
  loadSavedChats,
  resolveInitialActiveChatId,
  saveActiveChatId,
  syncActiveSavedChat,
  type SavedChat,
} from "./state/chatHistory";
import {
  computeReanalysisChatId,
  finishDemoTourState,
  shouldShowResultsInTourStep,
  skipDemoTourState,
  startDemoTourState,
} from "./state/tourSession";
import { briefToMarkdown, briefToPlainText } from "./core/brief";
import { missingDecisionItems } from "./core/checklist";
import { buildSampleReply } from "./core/questions";
import { hasDiscardableBriefWork, shouldConfirmReanalysis } from "./core/analysisGuard";
import { needsFeasibilityCheck } from "./core/riskFlags";
import { DEMO_RECORDED_FALLBACK_LABEL } from "./demo/bakeryRecorded";
import { BAKERY_REQUEST, EXAMPLES } from "./examples";
import { useAnalysis } from "./hooks/useAnalysis";
import {
  readRawPersistedStorage,
  useBriefState,
  type BriefStateSnapshot,
} from "./hooks/useBriefState";
import {
  aiNoticeFor,
  getChangedBriefLineKeys,
  parseBudgetMaxRupees,
  type AiInput,
} from "./pipeline";

type PreTourSnapshot = {
  rawStorage: string | null;
  brief: BriefStateSnapshot;
  preview: ReturnType<ReturnType<typeof useAnalysis>["getPreviewSnapshot"]>;
  activeTab: ResultsTab;
  drawerOpen: boolean;
  editingRequest: boolean;
  statusMessage: string | null;
  showSavedAnalysis: boolean;
  editedRequestFromHome: boolean;
  activeChatId: string | null;
  demoResultActive: boolean;
};


export function getRetryAnalysisText(analysedText: string | null): string {
  return analysedText ?? "";
}

function PipelineErrorTrigger(): never {
  throw new Error("Unable to compute brief results.");
}

export default function App() {
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoResultActive, setDemoResultActive] = useState(false);
  const [demoStepIndex, setDemoStepIndex] = useState(0);
  const [demoUsedFallback, setDemoUsedFallback] = useState(false);
  const [savedChats, setSavedChats] = useState<SavedChat[]>(() => loadSavedChats());
  const [initialActiveChat] = useState<SavedChat | null>(() =>
    findInitialActiveSavedChat(savedChats),
  );
  const [showSavedAnalysis, setShowSavedAnalysis] = useState(
    () => initialActiveChat !== null,
  );
  const [editedRequestFromHome, setEditedRequestFromHome] = useState(false);
  const [cachedBakeryAi, setCachedBakeryAi] = useState<{
    aiInput: AiInput;
    usedFallback: boolean;
  } | null>(null);
  const preTourSnapshotRef = useRef<PreTourSnapshot | null>(null);
  const demoAbortRef = useRef<AbortController | null>(null);
  const errorResetStageRef = useRef<number>(0);
  const resultsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  // Set when an analysis succeeds or the demo ends; consumed once the results heading is mounted.
  const landOnResultsPendingRef = useRef<boolean>(false);

  const brief = useBriefState({
    pausePersistence: demoOpen || demoResultActive,
    initialSnapshot: initialActiveChat?.snapshot ?? null,
  });
  const [initialActiveChatId] = useState<string | null>(
    () =>
      initialActiveChat?.id ??
      resolveInitialActiveChatId(savedChats, brief.getSnapshot().persisted),
  );
  const activeChatIdRef = useRef<string | null>(initialActiveChatId);
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<ResultsTab>(RESULTS_DEFAULT_TAB);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scopePackOpen, setScopePackOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [briefFallback, setBriefFallback] = useState<{
    format: "plain" | "markdown";
    seq: number;
  } | null>(null);

  const analysis = useAnalysis({
    requestText: brief.requestText,
    initialAiInput: brief.aiInput,
    onApplyAnalysis: brief.applyAnalysisResult,
    onChangeRequestText: brief.setRequestText,
    onResetBriefState: brief.resetBriefState,
    onResetUi: () => {
      setActiveTab(RESULTS_DEFAULT_TAB);
      setDrawerOpen(false);
      setScopePackOpen(false);
      setEditingRequest(false);
      setStatusMessage(null);
      setBriefFallback(null);
      setShowSavedAnalysis(false);
      setEditedRequestFromHome(false);
      setDemoResultActive(false);
      activeChatIdRef.current = null;
      saveActiveChatId(null);
      errorResetStageRef.current = 0;
    },
  });

  // In memory only: whether the questions were copied for this analysis (drives the phone action label).
  // Keyed by the analysed text, so a new analysis starts back at "Send N questions".
  const [questionsCopiedFor, setQuestionsCopiedFor] = useState<string | null>(null);
  const questionsCopied = questionsCopiedFor !== null && questionsCopiedFor === brief.analysedText;
  const copyQuestionsRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    errorResetStageRef.current = 0;
  }, [brief.analysedText]);

  // Runs after every commit, so it sees the results heading once it is mounted.
  useEffect(() => {
    if (landOnResultsPendingRef.current && resultsHeadingRef.current) {
      landOnResultsPendingRef.current = false;
      landOnResults(resultsHeadingRef.current);
    }
  });

  const toastedReplyEventRef = useRef(0);
  useEffect(() => {
    if (
      !brief.replyFeedback ||
      brief.replyEventId === 0 ||
      toastedReplyEventRef.current === brief.replyEventId
    ) return;
    toastedReplyEventRef.current = brief.replyEventId;
    toast(brief.replySummary ?? "Client reply updated.", {
      kind: brief.replyFeedback.appliedCount === 0 ? "warning" : "success",
    });
    if (
      brief.hasReplyV2 &&
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 767px)").matches
    ) {
      brief.setBriefVersion(brief.latestBriefVersion);
      setActiveTab("brief");
    }
  }, [brief.replyEventId, brief.replyFeedback, brief.replySummary, brief.hasReplyV2, brief.latestBriefVersion, brief.setBriefVersion, toast]);

  const toastedApprovalEventRef = useRef(0);
  useEffect(() => {
    if (
      !brief.packApproval ||
      brief.approvalEventId === 0 ||
      toastedApprovalEventRef.current === brief.approvalEventId
    ) {
      return;
    }
    toastedApprovalEventRef.current = brief.approvalEventId;
    if (brief.packApproval.source === "reply") {
      return;
    }
    toast(
      `Scope pack ${brief.packApproval.code} marked approved in this browser only.`,
      {
        kind: "success",
      },
    );
  }, [brief.approvalEventId, brief.packApproval, toast]);

  const { computedResult, analysedText } = brief;
  const displayedResult = brief.displayedResult;
  const hasSavedAnalysis = computedResult !== null && analysedText !== null;
  const resultsVisible = showSavedAnalysis && !analysis.isLoading && hasSavedAnalysis;

  useEffect(() => {
    const synced = syncActiveSavedChat({
      hasSavedAnalysis,
      demoOpen: demoOpen || demoResultActive,
      activeChatId: activeChatIdRef.current,
      savedChats,
      snapshot: brief.getSnapshot(),
      replyEventId: brief.replyEventId,
    });
    activeChatIdRef.current = synced.activeChatId;
    if (synced.savedChats !== null) {
      setSavedChats(synced.savedChats);
    }
  }, [hasSavedAnalysis, demoOpen, demoResultActive, brief.analysedText, brief.aiInput, brief.labelOverrides, brief.briefEdits, brief.replyPoints, brief.ignoredReplyParts, brief.replyEventId, brief.spreadMode, brief.spreadRates, brief.projectKindOverride, brief.includeEstimateInPack, brief.packApproval, brief.hasReplyV2, brief.computedResult]);
  const isCompactRequest =
    (resultsVisible || (analysis.isLoading && computedResult !== null && !analysis.showPreview)) &&
    !editingRequest;
  const step: 1 | 2 | 3 | 4 = !resultsVisible ? 1 : brief.hasReplyV2 ? 4 : activeTab === "questions" ? 3 : 2;
  const questionNumbers = useMemo(
    () => Object.fromEntries(brief.activeQuestions.map((q, i) => [q.decision, i + 1])),
    [brief.activeQuestions],
  );
  const openDecisionTitles = useMemo(
    () =>
      displayedResult
        ? missingDecisionItems(
            displayedResult.checklist,
            displayedResult.aiAvailable,
          )
            .filter((item) => !brief.activeQuestions.some((q) => q.decision === item.decision))
            .map((item) => item.title)
        : [],
    [displayedResult, brief.activeQuestions],
  );
  const retryText = getRetryAnalysisText(analysedText);
  const demoSampleReply = buildSampleReply(brief.activeQuestions);
  const demoSampleReplyRef = useRef("");

  const demoSteps = useMemo<DemoTourStep[]>(() => {
    const confirmedPoint =
      computedResult?.points.find(
        (p) =>
          p.label === "confirmed" &&
          p.subLabel !== "excluded" &&
          p.spans.length > 0,
      ) ?? null;
    const missingItems = computedResult?.aiAvailable
      ? computedResult.checklist.filter(
          (item) => item.status === "missing" && !item.notApplicable,
        )
      : [];
    const missingItem =
      missingItems.find((item) => questionNumbers[item.decision] !== undefined) ??
      missingItems[0] ??
      null;
    const missingQNum = missingItem
      ? questionNumbers[missingItem.decision]
      : undefined;
    const changedLinesCount =
      brief.hasReplyV2 && brief.v1Result && computedResult
        ? getChangedBriefLineKeys(brief.v1Result.brief, computedResult.brief).size
        : 0;

    return [
      {
        id: "fill-example",
        title: "1. Paste a client request",
        description:
          "Start with a messy WhatsApp or email message. Here we filled the Bakery website example.",
        targetSelector: '[data-tour="request-input"]',
      },
      {
        id: "masked-preview",
        title: "2. Review the masked preview",
        description:
          "Contacts, IDs, names, and addresses are masked locally in your browser before anything is sent.",
        targetSelector: '[data-tour="masked-preview"]',
        fallbackSelector: '[data-tour="request-input"]',
      },
      {
        id: "run-analysis",
        title: analysis.isLoading
          ? "3. Analysing request…"
          : "3. AI proposes, code verifies",
        description: analysis.isLoading
          ? "Checking rules and proposing points from the masked message…"
          : "AI proposes candidate points, then deterministic code verifies every quote and marks missing items.",
        targetSelector: analysis.isLoading
          ? '[data-tour="loading-progress"]'
          : '[data-tour="analysis-summary"]',
        fallbackSelector: '[data-tour="loading-progress"]',
      },
      {
        id: "confirmed-point",
        title: "4. Confirmed point & quote",
        description: confirmedPoint
          ? `Confirmed "${confirmedPoint.value}" is grounded to the client's exact words: "${confirmedPoint.quotes[0] ?? ""}".`
          : "Every Confirmed point must quote the client's exact words.",
        targetSelector: '[data-tour="confirmed-point"]',
        fallbackSelector: '[data-tour="analysis-summary"]',
      },
      {
        id: "missing-decision",
        title: "5. Missing decision & question",
        description: missingItem
          ? `${missingItem.title} wasn't stated, so it's flagged under Missing decisions${missingQNum !== undefined ? ` with a direct Ask → Q${missingQNum} link` : ""}.`
          : "Unmentioned scope items are flagged under Missing decisions with links to follow-up questions.",
        targetSelector: '[data-tour="missing-decision"]',
        fallbackSelector: '[data-tour="analysis-summary"]',
      },
      {
        id: "copy-questions",
        title: "6. Copy WhatsApp questions",
        description:
          "Plain-text numbered questions are ready to copy for WhatsApp so the client can reply with short codes.",
        targetSelector: '[data-tour="copy-questions"]',
        fallbackSelector: '[data-tour="questions-pane"]',
      },
      {
        id: "apply-reply",
        title: "7. Apply client reply",
        description: `Applying the sample reply "${demoSampleReplyRef.current || demoSampleReply}" answers the numbered questions it can read. Anything it cannot read stays open, and nothing is guessed.`,
        targetSelector: '[data-tour="reply-box"]',
      },
      {
        id: "v2-changes",
        title: "8. Inspect v2 brief changes",
        description:
          changedLinesCount > 0
            ? `The brief updated to v2 with ${changedLinesCount} highlighted change(s) and a Show v1 / Show v2 toggle.`
            : "Confirmed answers update the brief to v2 with Updated badges and a Show v1 / Show v2 toggle.",
        targetSelector: '[data-tour="v2-changes"]',
        fallbackSelector: '[data-tour="brief-sheet"]',
      },
    ];
  }, [
    analysis.isLoading,
    brief.hasReplyV2,
    brief.v1Result,
    computedResult,
    demoSampleReply,
    questionNumbers,
  ]);

  function handleStartDemo() {
    if (analysis.isLoading) {
      return;
    }
    const snapshot: PreTourSnapshot = {
      rawStorage: readRawPersistedStorage(),
      brief: brief.getSnapshot(),
      preview: analysis.getPreviewSnapshot(),
      activeTab,
      drawerOpen,
      editingRequest,
      statusMessage,
      showSavedAnalysis,
      editedRequestFromHome,
      activeChatId: activeChatIdRef.current,
      demoResultActive,
    };
    const next = startDemoTourState(snapshot);
    preTourSnapshotRef.current = next.preTourSnapshot;
    activeChatIdRef.current = next.activeChatId;
    demoSampleReplyRef.current = "";
    setCachedBakeryAi(null);
    setDemoUsedFallback(false);
    setDemoStepIndex(next.demoStepIndex);
    setShowSavedAnalysis(next.showSavedAnalysis);
    setDemoResultActive(next.demoResultActive);
    setDemoOpen(next.demoOpen);

    brief.loadDemoRequest(BAKERY_REQUEST);
    analysis.handleSelectExample(BAKERY_REQUEST);
    setActiveTab("original");
    setDrawerOpen(false);
    setScopePackOpen(false);
    setEditingRequest(false);
    setStatusMessage(null);
  }

  function handleDemoNext() {
    if (demoStepIndex >= demoSteps.length - 1) {
      demoAbortRef.current?.abort();
      demoAbortRef.current = null;
      const next = finishDemoTourState<PreTourSnapshot>(
        activeChatIdRef.current,
        editedRequestFromHome,
      );
      preTourSnapshotRef.current = next.preTourSnapshot;
      activeChatIdRef.current = next.activeChatId;
      setDemoResultActive(next.demoResultActive);
      setDemoOpen(next.demoOpen);
      setShowSavedAnalysis(next.showSavedAnalysis);
      landOnResultsPendingRef.current = true;
      return;
    }

    const nextIndex = stepTourIndex(demoStepIndex, "next", demoSteps.length);
    if (nextIndex === 1) {
      setDemoStepIndex(1);
      analysis.handlePreparePreview(BAKERY_REQUEST);
      return;
    }

    if (nextIndex === 2) {
      setDemoStepIndex(2);
      setShowSavedAnalysis(shouldShowResultsInTourStep(2));
      demoAbortRef.current?.abort();
      const controller = new AbortController();
      demoAbortRef.current = controller;
      setStatusMessage(null);
      setEditingRequest(false);
      void analysis
        .runBakeryDemoAnalysis(BAKERY_REQUEST, {
          signal: controller.signal,
          cachedAiInput: cachedBakeryAi?.aiInput ?? null,
          cachedUsedFallback: cachedBakeryAi?.usedFallback ?? false,
        })
        .then((res) => {
          if (res.aborted || controller.signal.aborted) {
            return;
          }
          setCachedBakeryAi({
            aiInput: res.aiInput,
            usedFallback: res.usedRecordedFallback,
          });
          setDemoUsedFallback(res.usedRecordedFallback);
        });
      return;
    }

    if (nextIndex === 3) {
      const firstConfirmed =
        computedResult?.points.find(
          (p) =>
            p.label === "confirmed" &&
            p.subLabel !== "excluded" &&
            p.spans.length > 0,
        ) ?? null;
      brief.setSelectedPointId(firstConfirmed?.id ?? null);
      setActiveTab("points");
      setDemoStepIndex(3);
      return;
    }

    if (nextIndex === 4) {
      brief.setSelectedPointId(null);
      setActiveTab("points");
      setDemoStepIndex(4);
      return;
    }

    if (nextIndex === 5) {
      setActiveTab("questions");
      setDemoStepIndex(5);
      return;
    }

    if (nextIndex === 6) {
      setActiveTab("questions");
      // Kept in a ref: once applied, the questions are answered and the live value would be empty.
      demoSampleReplyRef.current = demoSampleReply;
      brief.setReplyText(demoSampleReply);
      void brief.handleApplyReply(demoSampleReply);
      setDemoStepIndex(6);
      return;
    }

    if (nextIndex === 7) {
      setActiveTab("brief");
      brief.setBriefVersion(brief.latestBriefVersion);
      setDemoStepIndex(7);
    }
  }

  function handleDemoBack() {
    const prevIndex = stepTourIndex(demoStepIndex, "back", demoSteps.length);
    if (prevIndex === 0) {
      analysis.setShowPreview(false);
      brief.loadDemoRequest(BAKERY_REQUEST);
      setDemoStepIndex(0);
      return;
    }

    if (prevIndex === 1) {
      setShowSavedAnalysis(shouldShowResultsInTourStep(1));
      brief.clearAnalysisForDemo();
      analysis.handlePreparePreview(BAKERY_REQUEST);
      setDemoStepIndex(1);
      return;
    }

    if (prevIndex === 2) {
      brief.setSelectedPointId(null);
      setActiveTab("original");
      setDemoStepIndex(2);
      return;
    }

    if (prevIndex === 3) {
      const firstConfirmed =
        computedResult?.points.find(
          (p) =>
            p.label === "confirmed" &&
            p.subLabel !== "excluded" &&
            p.spans.length > 0,
        ) ?? null;
      brief.setSelectedPointId(firstConfirmed?.id ?? null);
      setActiveTab("points");
      setDemoStepIndex(3);
      return;
    }

    if (prevIndex === 4) {
      brief.setSelectedPointId(null);
      setActiveTab("points");
      setDemoStepIndex(4);
      return;
    }

    if (prevIndex === 5) {
      brief.clearReplyForDemo();
      setActiveTab("questions");
      setDemoStepIndex(5);
      return;
    }

    if (prevIndex === 6) {
      setActiveTab("questions");
      setDemoStepIndex(6);
    }
  }

  function handleDemoSkip() {
    demoAbortRef.current?.abort();
    demoAbortRef.current = null;
    const snap = preTourSnapshotRef.current;
    const next = skipDemoTourState(snap);
    preTourSnapshotRef.current = next.preTourSnapshot;
    activeChatIdRef.current = next.activeChatId;
    if (snap) {
      brief.restoreSnapshot(snap.brief, snap.rawStorage);
      analysis.restorePreviewSnapshot(snap.preview);
      setActiveTab(snap.activeTab);
      setDrawerOpen(snap.drawerOpen);
      setEditingRequest(snap.editingRequest);
      setStatusMessage(snap.statusMessage);
    }
    setShowSavedAnalysis(next.showSavedAnalysis);
    setEditedRequestFromHome(next.editedRequestFromHome);
    setDemoResultActive(next.demoResultActive);
    setDemoOpen(next.demoOpen);
    setDemoStepIndex(next.demoStepIndex);
    setDemoUsedFallback(false);
    setScopePackOpen(false);
    setCachedBakeryAi(null);
    window.requestAnimationFrame(() => {
      {
        const tourBtn = document.querySelector<HTMLButtonElement>(".request-compact-tour, .demo-launch-btn");
        tourBtn?.focus();
        if (tourBtn && document.activeElement !== tourBtn) {
          document.querySelector<HTMLButtonElement>(".request-compact-menu-btn")?.focus();
        }
      }
    });
  }

  function handleChooseExample(text: string) {
    setEditedRequestFromHome(true);
    analysis.handleSelectExample(text);
    analysis.handlePreparePreview(text);
  }

  function handleOpenHome() {
    setShowSavedAnalysis(false);
    setEditedRequestFromHome(false);
    setScopePackOpen(false);
    setActiveTab(RESULTS_DEFAULT_TAB);
  }

  function handleSelectSavedChat(chat: SavedChat) {
    setDemoResultActive(false);
    activeChatIdRef.current = chat.id;
    saveActiveChatId(chat.id);
    brief.restoreSnapshot(chat.snapshot, JSON.stringify(chat.snapshot.persisted));
    analysis.setShowPreview(false);
    setShowSavedAnalysis(true);
    setEditedRequestFromHome(false);
    setScopePackOpen(false);
    setActiveTab(RESULTS_DEFAULT_TAB);
    landOnResultsPendingRef.current = true;
  }

  async function handleRunAnalysis(overrideText?: string) {
    const hasWork = hasDiscardableBriefWork(
      brief.briefEdits,
      brief.labelOverrides,
      brief.hasReplyV2,
    );
    if (
      shouldConfirmReanalysis(brief.analysedText !== null, hasWork) &&
      !window.confirm("Re-analyse this request? Your reply, labels and brief edits will be discarded.")
    ) {
      return false;
    }
    setStatusMessage(null);
    setBriefFallback(null);
    const ran = await analysis.handleSendAndAnalyse(overrideText);
    const nextId = computeReanalysisChatId(activeChatIdRef.current, ran);
    activeChatIdRef.current = nextId;
    if (ran) {
      setDemoResultActive(false);
      saveActiveChatId(nextId);
      setShowSavedAnalysis(true);
      setEditedRequestFromHome(false);
      setEditingRequest(false);
      setActiveTab(RESULTS_DEFAULT_TAB);
      landOnResultsPendingRef.current = true;
    }
    return ran;
  }

  async function handleCopyBrief(format: "plain" | "markdown"): Promise<boolean> {
    if (!brief.displayedBrief) return false;
    const content =
      format === "plain" ? briefToPlainText(brief.displayedBrief) : briefToMarkdown(brief.displayedBrief);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(content);
      setBriefFallback(null);
      // Success is shown by the button label and announced by SummaryStrip's live region only.
      return true;
    } catch {
      setStatusMessage("Clipboard unavailable. A manual copy field is open in the brief.");
      setBriefFallback((prev) => ({ format, seq: (prev?.seq ?? 0) + 1 }));
      setActiveTab("brief");
      return false;
    }
  }

  function handleAskQuestion(questionNumber: number) {
    setActiveTab("questions");
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        const target = document.getElementById(`question-${questionNumber}`);
        if (target && typeof target.scrollIntoView === "function") {
          const reduced =
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          target.scrollIntoView({
            behavior: reduced ? "auto" : "smooth",
            block: "nearest",
          });
        }
      });
    }
  }

  // Starting over discards brief edits and the client reply, so ask first.
  // The guided demo calls the brief state directly and never goes through here.
  function confirmThenStartOver() {
    const hasWork = hasDiscardableBriefWork(
      brief.briefEdits,
      brief.labelOverrides,
      brief.hasReplyV2,
    );
    if (
      hasWork &&
      !window.confirm(
        "Start over? Your brief edits and the client reply will be discarded.",
      )
    ) {
      return;
    }
    analysis.handleClear();
  }

  function handleResetResultsError() {
    const hasTransientUiOrEdits =
      Object.keys(brief.briefEdits).length > 0 ||
      brief.selectedPointId !== null ||
      activeTab !== RESULTS_DEFAULT_TAB ||
      drawerOpen ||
      brief.effectiveBriefVersion !== brief.latestBriefVersion ||
      briefFallback !== null;
    const hasOverridesOrReplies =
      Object.keys(brief.labelOverrides).length > 0 || brief.hasReplyV2;

    if (
      !brief.pipelineError &&
      errorResetStageRef.current === 0 &&
      hasTransientUiOrEdits
    ) {
      errorResetStageRef.current = 1;
      brief.handleResetBriefEdits();
      brief.setSelectedPointId(null);
      brief.setBriefVersion(brief.latestBriefVersion);
      setActiveTab(RESULTS_DEFAULT_TAB);
      setDrawerOpen(false);
      setScopePackOpen(false);
      setBriefFallback(null);
      return;
    }

    if (
      !brief.pipelineError &&
      errorResetStageRef.current <= 1 &&
      hasOverridesOrReplies
    ) {
      errorResetStageRef.current = 2;
      brief.clearOverridesAndReplies();
      setActiveTab(RESULTS_DEFAULT_TAB);
      setDrawerOpen(false);
      setScopePackOpen(false);
      setBriefFallback(null);
      return;
    }

    errorResetStageRef.current = 0;
    brief.clearResultsKeepRequest();
    setActiveTab(RESULTS_DEFAULT_TAB);
    setDrawerOpen(false);
    setScopePackOpen(false);
    setBriefFallback(null);
    setStatusMessage(null);
  }

  function focusAfterTabChange(getTarget: () => HTMLElement | null) {
    window.requestAnimationFrame(() => {
      const target = getTarget();
      if (!target) return;
      target.focus({ preventScroll: true });
      if (typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ block: "center" });
      }
    });
  }

  function handleMobileReply() {
    setActiveTab("questions");
    focusAfterTabChange(() => document.getElementById("reply-textarea"));
  }

  function handleMobileAction() {
    if (
      activeTab === "questions" &&
      brief.replyText.trim().length > 0 &&
      !brief.isParsingReply
    ) {
      void brief.handleApplyReply(brief.replyText);
      return;
    }
    if (brief.hasReplyV2) {
      void handleCopyBrief("plain").then((ok) => {
        if (ok) toast("Brief copied.", { kind: "success" });
      });
      return;
    }
    if (!questionsCopied && brief.openQuestionCount > 0) {
      if (activeTab === "questions" && copyQuestionsRef.current) {
        copyQuestionsRef.current.click();
        return;
      }
      setActiveTab("questions");
      focusAfterTabChange(() => copyQuestionsRef.current);
      return;
    }
    setActiveTab("questions");
    focusAfterTabChange(() => document.getElementById("reply-textarea"));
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
        onHomeClick={handleOpenHome}
      />

      <main id="main-content" tabIndex={-1}>
        <RequestInput
          value={hasSavedAnalysis && !showSavedAnalysis && !editedRequestFromHome ? "" : brief.requestText}
          onChange={(nextText) => {
            setEditedRequestFromHome(true);
            if (analysis.showPreview) {
              analysis.setShowPreview(false);
            }
            brief.setRequestText(nextText);
          }}
          examples={EXAMPLES}
          onSelectExample={handleChooseExample}
          onCheck={() => analysis.handlePreparePreview()}
          onClear={confirmThenStartOver}
          compact={isCompactRequest}
          onEdit={() => setEditingRequest(true)}
          onNewRequest={confirmThenStartOver}
          onStartDemo={!analysis.isLoading ? handleStartDemo : undefined}
          spreadMode={brief.spreadMode}
          onSelectSpreadPreset={brief.handleSelectSpreadPreset}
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
              onEditOriginal={() => analysis.cancelPreview()}
              disabled={analysis.isLoading}
              error={analysis.errorMsg}
            />
          ) : null}
        </RequestInput>

        {!resultsVisible && savedChats.length > 0 && (
          <section className="saved-chat-history" aria-labelledby="saved-chat-heading">
            <h2 id="saved-chat-heading">Your saved chats</h2>
            <div className="saved-chat-list">
              {savedChats.map((chat) => (
                <button key={chat.id} type="button" className="saved-chat-item" onClick={() => handleSelectSavedChat(chat)}>
                  <span className="saved-chat-copy">
                    <span className="saved-chat-title">{chat.title}</span>
                    <span className="saved-chat-summary">{chat.summary}</span>
                  </span>
                  <time dateTime={new Date(chat.updatedAt).toISOString()}>{new Date(chat.updatedAt).toLocaleDateString()}</time>
                </button>
              ))}
            </div>
          </section>
        )}

        <StatusRegion message={statusMessage} />

        {analysis.isLoading && analysis.progressStage !== "idle" && (
          <LoadingProgress
            stage={analysis.progressStage}
            stillWorking={analysis.stillWorking}
            onCancel={analysis.cancelAnalysis}
          />
        )}

        {!resultsVisible && !analysis.isLoading && !brief.pipelineError && <HowItWorks />}

        {((resultsVisible && computedResult !== null && analysedText !== null) ||
          (!analysis.isLoading && brief.pipelineError)) && (
          <ErrorBoundary
            key={analysedText ?? "pipeline-error"}
            onReset={handleResetResultsError}
          >
            {brief.pipelineError || computedResult === null || displayedResult === null || analysedText === null ? (
              <PipelineErrorTrigger />
            ) : (
              <>
                {/* Only in compact mode: the hero h1 is rendered otherwise, and the page keeps one h1. */}
                {isCompactRequest && <ResultsHeading headingRef={resultsHeadingRef} />}
                <SummaryStrip
                  title="Brief"
                  counts={brief.summaryCounts}
                  questionCount={brief.openQuestionCount}
                  openStatusCount={brief.openStatusCount}
                  briefVersion={brief.effectiveBriefVersion}
                  aiAvailable={displayedResult.aiAvailable}
                  aiError={
                    !displayedResult.aiAvailable &&
                    brief.aiInput &&
                    !brief.aiInput.ok
                      ? brief.aiInput.error
                      : null
                  }
                  aiNotice={
                    brief.aiInput && analysedText !== null
                      ? aiNoticeFor(brief.aiInput, analysedText)
                      : null
                  }
                  rateLimited={analysis.isRateLimited}
                  onTryAgain={() => {
                    if (!analysis.isRateLimited) {
                      void handleRunAnalysis(retryText);
                    }
                  }}
                  onCopyPlain={() => handleCopyBrief("plain")}
                  onCopyMarkdown={() => handleCopyBrief("markdown")}
                  onOpenEstimate={() => {
                    setDrawerOpen(true);
                  }}
                  onOpenScopePack={
                    brief.scopePack ? () => setScopePackOpen(true) : undefined
                  }
                  packApprovalStatus={brief.scopePack?.approvalStatus}
                  packApprovalCode={
                    brief.scopePack?.approval?.code ?? brief.scopePack?.code ?? null
                  }
                  onEditRequest={() => setEditingRequest(true)}
                  projectKind={brief.effectiveProjectKind}
                  detectedProjectKind={brief.detectedProjectKind}
                  projectKindOverridden={brief.projectKindOverride !== null}
                  hasAppliedReply={brief.hasReplyV2}
                  onSelectProjectKind={brief.setProjectKindOverride}
                />

                <ResultsLayout
                  activeTab={activeTab}
                  onChangeTab={setActiveTab}
                  original={
                    <OriginalPane
                      text={analysedText}
                      points={displayedResult.points}
                      vagueHits={displayedResult.vague}
                      selectedPointId={brief.selectedPointId}
                      onSelectPoint={brief.setSelectedPointId}
                    />
                  }
                  points={
                    <PointsPane
                      text={analysedText}
                      points={displayedResult.points}
                      droppedCount={displayedResult.droppedCount}
                      checklist={displayedResult.checklist}
                      vagueHits={displayedResult.vague}
                      aiAvailable={displayedResult.aiAvailable}
                      labelOverrides={brief.labelOverrides}
                      selectedPointId={brief.selectedPointId}
                      onSelectPoint={brief.setSelectedPointId}
                      onToggleOverride={brief.handleToggleOverride}
                      onChangeOverrideReason={brief.handleChangeOverrideReason}
                      hideMissing={false}
                      hideVague
                      questionNumbers={questionNumbers}
                      onAskQuestion={handleAskQuestion}
                    />
                  }
                  brief={
                    <BriefEditor
                      brief={displayedResult.brief}
                      v1Brief={brief.hasReplyV2 && brief.v1Result ? brief.v1Result.brief : null}
                      briefVersion={brief.effectiveBriefVersion}
                      latestVersion={brief.latestBriefVersion}
                      onChangeBriefVersion={brief.setBriefVersion}
                      edits={brief.briefEdits}
                      onEditLine={brief.handleEditBriefLine}
                      onResetEdits={brief.handleResetBriefEdits}
                      externalFallback={briefFallback}
                      removedEditCount={brief.editRemovedCount}
                      undoFocusKey={brief.undoFocusKey}
                      canUndoRemovedEdits={brief.canUndoEditRemoval}
                      onUndoRemovedEdits={brief.handleUndoEditRemoval}
                      staleEdits={brief.staleBriefEdits}
                      feasibilityRisk={needsFeasibilityCheck(
                        displayedResult.points.filter((point) => point.decision === "features" && point.label === "confirmed" && point.subLabel !== "excluded").length,
                        parseBudgetMaxRupees(displayedResult.checklist),
                        displayedResult.points.find((point) => point.decision === "deadline" && point.label === "confirmed")?.value ?? "",
                      )}
                      onKeepStaleEdit={brief.handleKeepStaleEdit}
                      onUseReplyForStaleEdit={brief.handleUseReplyForStaleEdit}
                      onOpenScopePack={
                        brief.scopePack ? () => setScopePackOpen(true) : undefined
                      }
                      packApprovalStatus={brief.scopePack?.approvalStatus}
                      packApprovalCode={
                        brief.scopePack?.approval?.code ?? brief.scopePack?.code ?? null
                      }
                    />
                  }
                  questions={
                    <div className="stack-gap">
                      {brief.questionsReordered && <p className="questions-order-note">Suggested order by effort</p>}
                      <QuestionsView
                        questions={brief.activeQuestions}
                        answered={brief.answeredDecisions}
                        rulesOnly={!displayedResult.aiAvailable}
                        openDecisionCount={openDecisionTitles.length}
                        openDecisionTitles={openDecisionTitles}
                        openToConfirmCount={brief.openStatusCount}
                        statusResetKey={`${brief.replyEventId}:${brief.approvalEventId}:${brief.effectiveProjectKind}:${brief.analysedText ?? ""}`}
                        copyButtonRef={copyQuestionsRef}
                        onCopied={() => setQuestionsCopiedFor(brief.analysedText)}
                      />
                      <ReplyBox
                        questions={brief.activeQuestions}
                        openQuestionCount={brief.openQuestionCount}
                        hasBrief={brief.displayedBrief !== null}
                        replySummary={brief.replySummary}
                        approvalFeedback={brief.approvalFeedback}
                        replyText={brief.replyText}
                        onChangeReplyText={brief.setReplyText}
                        feedback={brief.replyFeedback}
                        isParsing={brief.isParsingReply}
                        onApplyReply={brief.handleApplyReply}
                        onAddUnusedToBrief={brief.handleAddUnusedToBrief}
                        onIgnoreUnused={brief.handleIgnoreUnused}
                        replyPoints={brief.replyPoints}
                        onUndoAnswer={brief.handleUndoReplyAnswer}
                      />
                    </div>
                  }
                />
              </>
            )}
          </ErrorBoundary>
        )}
      </main>

      <SpreadDrawer open={resultsVisible && drawerOpen} onClose={() => setDrawerOpen(false)}>
        <SpreadPanel
          mode={brief.spreadMode}
          rates={brief.spreadRates}
          projectKind={brief.effectiveProjectKind}
          spread={brief.spread}
          clientBudgetMax={brief.clientBudgetMax}
          budgetWarning={brief.spreadBudgetWarning}
          onSelectPreset={brief.handleSelectSpreadPreset}
          onChangeRates={brief.handleChangeSpreadRates}
        />
      </SpreadDrawer>

      {brief.scopePack && (
        <ScopePackModal
          open={resultsVisible && scopePackOpen}
          onClose={() => setScopePackOpen(false)}
          pack={brief.scopePack}
          onToggleIncludeEstimate={brief.setIncludeEstimateInPack}
          onApproveLocally={() => brief.handleApprovePackToken("manual")}
        />
      )}

      <SiteFooter />

      <MobileActionBar
        hidden={!resultsVisible}
        label={getMobileActionLabel(activeTab, brief.replyText, brief.openQuestionCount, brief.hasReplyV2, questionsCopied)}
        disabled={activeTab === "questions" && brief.isParsingReply}
        onClick={handleMobileAction}
        onReplyClick={shouldShowMobileReplyButton(activeTab) ? handleMobileReply : undefined}
      />

      <DemoTour
        open={demoOpen}
        steps={demoSteps}
        stepIndex={demoStepIndex}
        busy={demoStepIndex === 2 && analysis.isLoading}
        recordedFallbackLabel={
          demoUsedFallback && demoStepIndex >= 2
            ? DEMO_RECORDED_FALLBACK_LABEL
            : null
        }
        onNext={handleDemoNext}
        onBack={handleDemoBack}
        onSkip={handleDemoSkip}
      />
    </div>
  );
}
