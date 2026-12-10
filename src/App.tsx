import { useEffect, useMemo, useRef, useState } from "react";
import { BriefEditor } from "./components/BriefEditor";
import { ChecklistView } from "./components/ChecklistView";
import { OriginalPane } from "./components/OriginalPane";
import { PointsPane } from "./components/PointsPane";
import { QuestionsView } from "./components/QuestionsView";
import { ReplyBox, type ReplyFeedback } from "./components/ReplyBox";
import { SpreadPanel, type SpreadMode } from "./components/SpreadPanel";
import { maskPersonalInfo, type MaskResult } from "./core/mask";
import { parseReply } from "./core/replyparser";
import {
  budgetFlag,
  estimateSpread,
  PRESETS,
  type RatePreset,
} from "./core/spread";
import type { Label, VerifiedPoint } from "./core/verifier";
import { EXAMPLES } from "./examples";
import {
  applyLabelOverrides,
  applyReplyPoints,
  deriveSpreadInput,
  getNextTabOnKey,
  isDecision,
  mergeReplyAnswers,
  orderQuestionsBySpread,
  parseAnalyseResponse,
  parseBudgetMaxRupees,
  recomputeFromPoints,
  runPipeline,
  summarizeMaskedItems,
  type AiInput,
  type LabelOverride,
  type PipelinePoint,
} from "./pipeline";

const MOBILE_TABS = [
  { id: "original", label: "Original" },
  { id: "points", label: "Points" },
  { id: "brief", label: "Brief" },
  { id: "questions", label: "Questions" },
] as const;

type MobileTab = (typeof MOBILE_TABS)[number]["id"];
const MOBILE_TAB_IDS: readonly MobileTab[] = MOBILE_TABS.map((tab) => tab.id);

const AI_UNAVAILABLE_NOTICE =
  "AI unavailable — showing rules-only fallback (only vague terms and dates are checked; AI extraction and follow-up questions are skipped).";

const STORAGE_KEY = "briefready:state:v1";

type PersistedState = {
  requestText: string;
  analysedText: string | null;
  aiInput: AiInput | null;
  labelOverrides: Record<string, LabelOverride>;
  briefEdits: Record<string, string>;
  replyPoints: PipelinePoint[];
  spreadMode: SpreadMode;
  spreadRates: RatePreset;
};

function clonePreset(preset: RatePreset): RatePreset {
  return {
    ...preset,
    orders: { ...preset.orders },
  };
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function parsePersistedSpreadMode(raw: unknown): SpreadMode {
  if (
    raw === "off" ||
    raw === "student" ||
    raw === "mid" ||
    raw === "studio" ||
    raw === "custom"
  ) {
    return raw;
  }
  return "off";
}

function parsePersistedRates(raw: unknown): RatePreset {
  const fallback = clonePreset(PRESETS.mid);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return fallback;
  }
  const r = raw as Record<string, unknown>;
  const ordersRaw = r.orders;
  if (
    typeof ordersRaw !== "object" ||
    ordersRaw === null ||
    Array.isArray(ordersRaw)
  ) {
    return fallback;
  }
  const orders = ordersRaw as Record<string, unknown>;
  if (
    !isNonNegativeNumber(r.setupDays) ||
    !isNonNegativeNumber(r.perPageDays) ||
    !isNonNegativeNumber(r.contentPerPageDays) ||
    !isNonNegativeNumber(orders.whatsapp) ||
    !isNonNegativeNumber(orders.form) ||
    !isNonNegativeNumber(orders.payment) ||
    !isNonNegativeNumber(r.hostingSetupDays)
  ) {
    return fallback;
  }

  const parsed: RatePreset = {
    name: typeof r.name === "string" ? r.name : fallback.name,
    setupDays: r.setupDays,
    perPageDays: r.perPageDays,
    contentPerPageDays: r.contentPerPageDays,
    orders: {
      whatsapp: orders.whatsapp,
      form: orders.form,
      payment: orders.payment,
    },
    hostingSetupDays: r.hostingSetupDays,
  };
  if (isNonNegativeNumber(r.dayRate)) {
    parsed.dayRate = r.dayRate;
  }
  return parsed;
}

function parsePersistedReplyPoints(raw: unknown): PipelinePoint[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const points: PipelinePoint[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      continue;
    }
    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.id !== "string" ||
      !isDecision(candidate.decision) ||
      typeof candidate.value !== "string" ||
      candidate.label !== "confirmed" ||
      !Array.isArray(candidate.quotes) ||
      !candidate.quotes.every((q): q is string => typeof q === "string")
    ) {
      continue;
    }
    points.push({
      id: candidate.id,
      decision: candidate.decision,
      value: candidate.value,
      label: "confirmed",
      ...(typeof candidate.reason === "string"
        ? { reason: candidate.reason }
        : {}),
      quotes: candidate.quotes,
      spans: [],
      snapped: false,
      fromReply: true,
    });
  }
  return points;
}

function loadPersistedState(): PersistedState {
  const fallback: PersistedState = {
    requestText: "",
    analysedText: null,
    aiInput: null,
    labelOverrides: {},
    briefEdits: {},
    replyPoints: [],
    spreadMode: "off",
    spreadRates: clonePreset(PRESETS.mid),
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return fallback;
    }
    const record = parsed as Record<string, unknown>;

    const requestText =
      typeof record.requestText === "string" ? record.requestText : "";
    const analysedText =
      typeof record.analysedText === "string" ? record.analysedText : null;
    const aiInput =
      record.aiInput !== null && record.aiInput !== undefined
        ? parseAnalyseResponse(record.aiInput)
        : null;

    const labelOverrides: Record<string, LabelOverride> = {};
    if (
      typeof record.labelOverrides === "object" &&
      record.labelOverrides !== null &&
      !Array.isArray(record.labelOverrides)
    ) {
      for (const [k, v] of Object.entries(record.labelOverrides)) {
        if (v === "confirmed" || v === "unclear") {
          labelOverrides[k] = { label: v };
        } else if (typeof v === "object" && v !== null && !Array.isArray(v)) {
          const ov = v as Record<string, unknown>;
          if (ov.label === "confirmed" || ov.label === "unclear") {
            labelOverrides[k] = {
              label: ov.label,
              ...(typeof ov.reason === "string" && ov.reason.length > 0
                ? { reason: ov.reason }
                : {}),
            };
          }
        }
      }
    }

    const briefEdits: Record<string, string> = {};
    if (
      typeof record.briefEdits === "object" &&
      record.briefEdits !== null &&
      !Array.isArray(record.briefEdits)
    ) {
      for (const [k, v] of Object.entries(record.briefEdits)) {
        if (typeof v === "string") {
          briefEdits[k] = v;
        }
      }
    }

    const replyPoints = parsePersistedReplyPoints(record.replyPoints);
    const spreadMode = parsePersistedSpreadMode(record.spreadMode);
    const spreadRates = parsePersistedRates(record.spreadRates);

    return {
      requestText,
      analysedText,
      aiInput,
      labelOverrides,
      briefEdits,
      replyPoints,
      spreadMode,
      spreadRates,
    };
  } catch {
    return fallback;
  }
}

export default function App() {
  const initial = useMemo(() => loadPersistedState(), []);

  const [requestText, setRequestText] = useState<string>(initial.requestText);
  const [maskResult, setMaskResult] = useState<MaskResult | null>(null);
  const [previewText, setPreviewText] = useState<string>("");
  const [showPreview, setShowPreview] = useState<boolean>(false);

  const [analysedText, setAnalysedText] = useState<string | null>(
    initial.analysedText,
  );
  const [aiInput, setAiInput] = useState<AiInput | null>(initial.aiInput);
  const [labelOverrides, setLabelOverrides] = useState<
    Record<string, LabelOverride>
  >(initial.labelOverrides);
  const [briefEdits, setBriefEdits] = useState<Record<string, string>>(
    initial.briefEdits,
  );
  const [replyPoints, setReplyPoints] = useState<PipelinePoint[]>(
    initial.replyPoints,
  );
  const [replyText, setReplyText] = useState<string>("");
  const [replyFeedback, setReplyFeedback] = useState<ReplyFeedback | null>(
    null,
  );
  const [briefVersion, setBriefVersion] = useState<"v1" | "v2">("v2");
  const [spreadMode, setSpreadMode] = useState<SpreadMode>(initial.spreadMode);
  const [spreadRates, setSpreadRates] = useState<RatePreset>(
    initial.spreadRates,
  );

  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MobileTab>("original");
  const tabRefs = useRef<Partial<Record<MobileTab, HTMLButtonElement | null>>>(
    {},
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(
    initial.aiInput && !initial.aiInput.ok ? AI_UNAVAILABLE_NOTICE : null,
  );

  // Persist request text, edits, and spread preset/rates safely in localStorage.
  useEffect(() => {
    try {
      const payload: PersistedState = {
        requestText,
        analysedText,
        aiInput,
        labelOverrides,
        briefEdits,
        replyPoints,
        spreadMode,
        spreadRates,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }, [
    requestText,
    analysedText,
    aiInput,
    labelOverrides,
    briefEdits,
    replyPoints,
    spreadMode,
    spreadRates,
  ]);

  const basePipeline = useMemo(() => {
    if (analysedText === null || aiInput === null) {
      return null;
    }
    return runPipeline(analysedText, aiInput);
  }, [analysedText, aiInput]);

  const v1Result = useMemo(() => {
    if (!basePipeline || analysedText === null) {
      return null;
    }
    const hasOverrides = Object.keys(labelOverrides).length > 0;
    if (!hasOverrides) {
      return {
        points: basePipeline.verified.points as PipelinePoint[],
        droppedCount: basePipeline.verified.dropped.length,
        checklist: basePipeline.checklist,
        brief: basePipeline.brief,
        questions: basePipeline.questions,
        vague: basePipeline.vague,
        aiAvailable: basePipeline.aiAvailable,
      };
    }

    const points = applyLabelOverrides(
      basePipeline.verified.points,
      labelOverrides,
    );
    const recomputed = recomputeFromPoints(
      analysedText,
      points,
      basePipeline.aiAvailable,
    );
    return {
      points: points as PipelinePoint[],
      droppedCount: basePipeline.verified.dropped.length,
      checklist: recomputed.checklist,
      brief: recomputed.brief,
      questions: recomputed.questions,
      vague: recomputed.vague,
      aiAvailable: basePipeline.aiAvailable,
    };
  }, [basePipeline, analysedText, labelOverrides]);

  const hasReplyV2 = replyPoints.length > 0;

  const computedResult = useMemo(() => {
    if (!v1Result || analysedText === null) {
      return null;
    }
    if (replyPoints.length === 0) {
      return v1Result;
    }
    const { points, activePoints } = applyReplyPoints(
      v1Result.points,
      replyPoints,
    );
    const recomputed = recomputeFromPoints(
      analysedText,
      activePoints,
      v1Result.aiAvailable,
    );
    return {
      points,
      droppedCount: v1Result.droppedCount,
      checklist: recomputed.checklist,
      brief: recomputed.brief,
      questions: recomputed.questions,
      vague: recomputed.vague,
      aiAvailable: v1Result.aiAvailable,
    };
  }, [v1Result, analysedText, replyPoints]);

  const activePreset = spreadMode === "off" ? null : spreadRates;

  const spreadInput = useMemo(() => {
    if (!computedResult || analysedText === null) {
      return null;
    }
    return deriveSpreadInput(analysedText, computedResult.checklist);
  }, [computedResult, analysedText]);

  const spread = useMemo(() => {
    if (!activePreset || !spreadInput) {
      return null;
    }
    return estimateSpread(spreadInput, activePreset);
  }, [activePreset, spreadInput]);

  const clientBudgetMax = useMemo(() => {
    if (!computedResult) {
      return null;
    }
    return parseBudgetMaxRupees(computedResult.checklist);
  }, [computedResult]);

  const spreadBudgetWarning = useMemo(() => {
    if (!spread) {
      return null;
    }
    return budgetFlag(clientBudgetMax, spread);
  }, [clientBudgetMax, spread]);

  const activeQuestions = useMemo(() => {
    if (!computedResult || !computedResult.aiAvailable) {
      return [];
    }
    if (!activePreset || !spreadInput) {
      return computedResult.questions;
    }
    return orderQuestionsBySpread(
      computedResult.checklist,
      spreadInput,
      activePreset,
    );
  }, [computedResult, activePreset, spreadInput]);

  function handleSelectExample(text: string) {
    setRequestText(text);
    setShowPreview(false);
    setMaskResult(null);
    setPreviewText("");
    setErrorMsg(null);
  }

  function handlePreparePreview() {
    if (requestText.trim().length === 0) {
      setErrorMsg("Please paste a client request or choose an example first.");
      return;
    }
    setErrorMsg(null);
    const masked = maskPersonalInfo(requestText);
    setMaskResult(masked);
    setPreviewText(masked.masked);
    setShowPreview(true);
  }

  async function handleSendAndAnalyse() {
    if (previewText.trim().length === 0) {
      setErrorMsg("The preview text to send cannot be empty.");
      return;
    }

    setErrorMsg(null);
    setAiNotice(null);
    setIsLoading(true);

    let nextAi: AiInput;
    try {
      const response = await fetch("/api/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: previewText }),
      });

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const parsedError = parseAnalyseResponse(payload);
        nextAi = {
          ok: false,
          error: parsedError.ok ? `HTTP ${response.status}` : parsedError.error,
        };
      } else {
        nextAi = parseAnalyseResponse(payload);
      }
    } catch {
      nextAi = { ok: false, error: "Network error reaching /api/analyse." };
    }

    if (!nextAi.ok) {
      setAiNotice(AI_UNAVAILABLE_NOTICE);
    } else {
      setAiNotice(null);
    }

    // IMPORTANT: run the pipeline against the MASKED preview text that was sent.
    setAnalysedText(previewText);
    setAiInput(nextAi);
    setLabelOverrides({});
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setSelectedPointId(null);
    setShowPreview(false);
    setIsLoading(false);
  }

  function handleToggleOverride(point: VerifiedPoint) {
    if (!basePipeline) {
      return;
    }
    const basePoint = basePipeline.verified.points.find(
      (p) => p.id === point.id,
    );
    const nextLabel: Label =
      point.label === "confirmed" ? "unclear" : "confirmed";

    setLabelOverrides((prev) => {
      const next = { ...prev };
      if (basePoint && basePoint.label === nextLabel) {
        delete next[point.id];
      } else {
        next[point.id] = { label: nextLabel };
      }
      return next;
    });
    // Reset manual line edits so the recomputed brief reflects the overridden label.
    setBriefEdits({});
  }

  function handleChangeOverrideReason(pointId: string, reason: string) {
    setLabelOverrides((prev) => {
      const existing = prev[pointId];
      if (!existing) {
        return prev;
      }
      return {
        ...prev,
        [pointId]: {
          label: existing.label,
          ...(reason.length > 0 ? { reason } : {}),
        },
      };
    });
    setBriefEdits({});
  }

  function handleEditBriefLine(key: string, value: string) {
    setBriefEdits((prev) => ({ ...prev, [key]: value }));
  }

  function handleApplyReply(rawReply: string) {
    if (!computedResult) {
      return;
    }
    const parsed = parseReply(rawReply, activeQuestions);
    setReplyFeedback({
      appliedCount: parsed.answers.length,
      unresolved: parsed.unresolved,
    });

    if (parsed.answers.length > 0) {
      setReplyPoints((prev) =>
        mergeReplyAnswers(prev, parsed.answers, rawReply),
      );
      setBriefEdits({});
      setBriefVersion("v2");
      setReplyText("");
    }
  }

  function handleSelectSpreadPreset(nextMode: SpreadMode) {
    setSpreadMode(nextMode);
    if (nextMode === "student" || nextMode === "mid" || nextMode === "studio") {
      setSpreadRates(clonePreset(PRESETS[nextMode]));
    } else if (nextMode === "custom") {
      setSpreadRates((prev) => ({ ...prev, name: "Custom (your rates)" }));
    }
  }

  function handleChangeSpreadRates(nextRates: RatePreset) {
    setSpreadMode("custom");
    setSpreadRates({ ...nextRates, name: "Custom (your rates)" });
  }

  function handleClear() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    setRequestText("");
    setMaskResult(null);
    setPreviewText("");
    setShowPreview(false);
    setAnalysedText(null);
    setAiInput(null);
    setLabelOverrides({});
    setBriefEdits({});
    setReplyPoints([]);
    setReplyText("");
    setReplyFeedback(null);
    setBriefVersion("v2");
    setSpreadMode("off");
    setSpreadRates(clonePreset(PRESETS.mid));
    setSelectedPointId(null);
    setErrorMsg(null);
    setAiNotice(null);
    setActiveTab("original");
  }

  const maskedSummary = maskResult ? summarizeMaskedItems(maskResult.items) : [];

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
                onResetEdits={() => setBriefEdits({})}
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
