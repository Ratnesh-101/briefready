import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import App from "../App";
import { parseReply } from "../core/replyparser";
import { PRESETS } from "../core/spread";
import { BAKERY_REQUEST } from "../examples";
import { runPipeline } from "../pipeline";
import { DemoTour, type DemoTourStep } from "./layout/DemoTour";
import { ErrorBoundary } from "./layout/ErrorBoundary";
import { ResultsLayout } from "./layout/ResultsLayout";
import {
  executeCopyWithFeedback,
  SummaryStrip,
} from "./layout/SummaryStrip";
import { PointsPane } from "./PointsPane";
import { QuestionsView } from "./QuestionsView";
import { ReplyBox } from "./ReplyBox";
import { SpreadPanel } from "./SpreadPanel";
import { ToastProvider } from "./Toast";

describe("Frontend audit regression checks", () => {
  it("renders ToastProvider live region with polite status semantics", () => {
    const html = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement("div", null, "App content"),
      ),
    );
    expect(html).toContain('class="toast-live-region"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
  });

  it("does not trigger Copied feedback when clipboard copy returns false", async () => {
    const onSuccess = vi.fn();

    const denied = await executeCopyWithFeedback(
      async () => false,
      onSuccess,
    );
    expect(denied).toBe(false);
    expect(onSuccess).not.toHaveBeenCalled();

    const succeeded = await executeCopyWithFeedback(
      async () => true,
      onSuccess,
    );
    expect(succeeded).toBe(true);
    expect(onSuccess).toHaveBeenCalledTimes(1);

    const syncUndefined = await executeCopyWithFeedback(() => {}, onSuccess);
    expect(syncUndefined).toBe(true);
    expect(onSuccess).toHaveBeenCalledTimes(2);
  });

  it("shows rate-limit message with Retry-After and disables Try AI again when rateLimited", () => {
    const baseProps = {
      counts: { confirmed: 1, unclear: 1, missing: 2, vague: 1 },
      questionCount: 0,
      briefVersion: "v1" as const,
      aiAvailable: false,
      onTryAgain: () => {},
    };

    const rateLimitedHtml = renderToStaticMarkup(
      createElement(SummaryStrip, {
        ...baseProps,
        aiError: "Too many requests. Retry after 7 min (420s).",
        rateLimited: true,
      }),
    );
    expect(rateLimitedHtml).toContain(
      "Too many requests. Retry after 7 min (420s).",
    );
    expect(rateLimitedHtml).toMatch(
      /<button[^>]*class="btn btn-secondary summary-try-again-btn"[^>]*disabled=""/,
    );

    const normalRulesOnlyHtml = renderToStaticMarkup(
      createElement(SummaryStrip, {
        ...baseProps,
        aiError: "Network error reaching /api/analyse.",
        rateLimited: false,
      }),
    );
    expect(normalRulesOnlyHtml).toContain(
      "Rules-only mode: vague terms, dates and missing decisions were checked; AI extraction was skipped.",
    );
    expect(normalRulesOnlyHtml).not.toContain('disabled=""');
  });

  it("wires Ask -> Q{n} anchors in PointsPane to matching #question-{n} IDs in QuestionsView", () => {
    const result = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: [
        {
          decision: "deliverable",
          value: "bakery website",
          suggested_label: "confirmed",
          quotes: ["website for my bakery"],
        },
        {
          decision: "budget",
          value: "flexible",
          suggested_label: "confirmed",
          quotes: ["Budget is flexible"],
        },
      ],
    });
    const questionNumbers = Object.fromEntries(
      result.questions.map((q, idx) => [q.decision, idx + 1]),
    );
    const onAskQuestion = vi.fn();

    const pointsHtml = renderToStaticMarkup(
      createElement(PointsPane, {
        text: BAKERY_REQUEST,
        points: result.verified.points,
        droppedCount: 0,
        checklist: result.checklist,
        vagueHits: result.vague,
        aiAvailable: true,
        labelOverrides: {},
        selectedPointId: null,
        onSelectPoint: () => {},
        onToggleOverride: () => {},
        onChangeOverrideReason: () => {},
        questionNumbers,
        onAskQuestion,
      }),
    );
    const questionsHtml = renderToStaticMarkup(
      createElement(QuestionsView, { questions: result.questions }),
    );

    expect(pointsHtml).toContain('href="#question-1"');
    expect(pointsHtml).toContain("Ask → Q1");
    expect(questionsHtml).toContain('id="question-1"');
  });

  it("renders ReplyBox with a <textarea> that preserves multiline WhatsApp replies", () => {
    const result = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: [
        {
          decision: "deliverable",
          value: "bakery website",
          suggested_label: "confirmed",
          quotes: ["website for my bakery"],
        },
      ],
    });
    const multilineReply = "1b\n2a\n3c";

    const html = renderToStaticMarkup(
      createElement(ReplyBox, {
        questions: result.questions,
        replyText: multilineReply,
        onChangeReplyText: () => {},
        feedback: null,
        onApplyReply: () => {},
      }),
    );

    expect(html).toContain("<textarea");
    expect(html).toContain('id="reply-textarea"');
    expect(html).not.toContain('<input id="reply-textarea"');
    expect(html).toContain("1b\n2a\n3c");

    const parsed = parseReply(multilineReply, result.questions);
    expect(parsed.answers).toHaveLength(3);
    expect(parsed.unresolved).toEqual([]);
  });

  it("renders SpreadPanel custom mode and preserves ResultsLayout desktop/tablet a11y", () => {
    const spreadHtml = renderToStaticMarkup(
      createElement(SpreadPanel, {
        mode: "custom",
        rates: { ...PRESETS.mid, setupDays: 0 },
        spread: {
          minDays: 1,
          maxDays: 4,
          openEnded: true,
          minMoney: 4000,
          maxMoney: 16000,
        },
        clientBudgetMax: null,
        budgetWarning: null,
        onSelectPreset: () => {},
        onChangeRates: () => {},
      }),
    );
    expect(spreadHtml).toContain("Custom rates");
    expect(spreadHtml).toContain('id="spread-setup-days"');

    const resultsHtml = renderToStaticMarkup(
      createElement(ResultsLayout, {
        original: createElement("div", null, "Original"),
        points: createElement("div", null, "Points"),
        brief: createElement("div", null, "Brief"),
        questions: createElement("div", null, "Questions"),
        activeTab: "points",
        onChangeTab: () => {},
      }),
    );
    expect(resultsHtml).not.toContain('role="tabpanel"');
    // Evidence (message + review) is one collapsed area by default; both panels stay in the markup.
    expect(resultsHtml).toContain('<details class="results-source-details"');
    expect(resultsHtml).toContain('id="panel-original"');
    expect(resultsHtml).toContain('id="panel-points"');
  });

  it("keeps DemoTour dialog focusable when busy disables Next/Back and recovers ErrorBoundary via onReset", () => {
    const steps: DemoTourStep[] = [
      {
        id: "run-analysis",
        title: "3. Analysing request…",
        description: "Checking rules…",
        targetSelector: '[data-tour="loading-progress"]',
      },
    ];
    const tourHtml = renderToStaticMarkup(
      createElement(DemoTour, {
        open: true,
        steps,
        stepIndex: 0,
        busy: true,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
      }),
    );

    expect(tourHtml).toContain('tabindex="-1"');
    expect(tourHtml).toContain("Analysing…");
    expect(tourHtml).toMatch(/class="btn btn-primary demo-tour-next-btn"[^>]*disabled=""/);

    const onReset = vi.fn();
    const boundary = new ErrorBoundary({
      onReset,
      children: createElement("div", null, "Safe view"),
    });
    boundary.state = ErrorBoundary.getDerivedStateFromError();
    boundary.setState = ((
      updater:
        | { hasError: boolean }
        | ((prev: { hasError: boolean }) => { hasError: boolean }),
    ) => {
      boundary.state =
        typeof updater === "function" ? updater(boundary.state) : updater;
    }) as typeof boundary.setState;
    boundary.handleReset();
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(boundary.state.hasError).toBe(false);
    expect(renderToStaticMarkup(boundary.render() as ReactElement)).toContain(
      "Safe view",
    );

    const appHtml = renderToStaticMarkup(
      createElement(ToastProvider, null, createElement(App)),
    );
    expect(appHtml).toContain("BriefReady");
    expect(appHtml).not.toContain("Something broke while showing results.");
  });
});
