import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BAKERY_RECORDED_RAW_RESPONSE,
  DEMO_LIVE_TIMEOUT_MS,
  DEMO_RECORDED_FALLBACK_LABEL,
  getRecordedBakeryAiInput,
} from "../../demo/bakeryRecorded";
import { BAKERY_REQUEST, EXAMPLES } from "../../examples";
import {
  executeAnalysisRequest,
  executeBakeryDemoAnalysis,
} from "../../hooks/useAnalysis";
import {
  readRawPersistedStorage,
  restoreRawPersistedStorage,
} from "../../hooks/useBriefState";
import {
  applyClientReply,
  getChangedBriefLineKeys,
  parseAnalyseResponse,
  runPipeline,
} from "../../pipeline";
import {
  loadPersistedState,
  savePersistedState,
  STORAGE_KEY,
  type PersistedState,
} from "../../state/persistence";
import { PRESETS } from "../../core/spread";
import {
  computePopoverPosition,
  DemoTour,
  handleTourKeyDown,
  stepTourIndex,
  type DemoTourStep,
} from "./DemoTour";
import { RequestInput } from "./RequestInput";

const SAMPLE_STEPS: DemoTourStep[] = [
  {
    id: "fill-example",
    title: "1. Paste a client request",
    description: "Bakery example filled.",
    targetSelector: '[data-tour="request-input"]',
  },
  {
    id: "masked-preview",
    title: "2. Review the masked preview",
    description: "Contacts masked locally.",
    targetSelector: '[data-tour="masked-preview"]',
  },
  {
    id: "run-analysis",
    title: "3. AI proposes, code verifies",
    description: "Verified points and missing items.",
    targetSelector: '[data-tour="analysis-summary"]',
  },
  {
    id: "confirmed-point",
    title: "4. Confirmed point & quote",
    description: "Grounded to exact quote.",
    targetSelector: '[data-tour="confirmed-point"]',
  },
  {
    id: "missing-decision",
    title: "5. Missing decision & question",
    description: "Linked to follow-up question.",
    targetSelector: '[data-tour="missing-decision"]',
  },
  {
    id: "copy-questions",
    title: "6. Copy WhatsApp questions",
    description: "Copied for WhatsApp.",
    targetSelector: '[data-tour="copy-questions"]',
  },
  {
    id: "apply-reply",
    title: "7. Apply client reply",
    description: 'Sample reply "1b 2b 3a 4b 5b 6b" applied.',
    targetSelector: '[data-tour="reply-box"]',
  },
  {
    id: "v2-changes",
    title: "8. Inspect v2 brief changes",
    description: "Brief updated to v2.",
    targetSelector: '[data-tour="v2-changes"]',
  },
];

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("bakeryRecorded demo fallback data", () => {
  it("passes through parseAnalyseResponse and runPipeline/verify like a live response", () => {
    const parsed = parseAnalyseResponse(BAKERY_RECORDED_RAW_RESPONSE);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const v1 = runPipeline(BAKERY_REQUEST, parsed);
    expect(v1.aiAvailable).toBe(true);
    expect(v1.verified.dropped).toEqual([]);

    const confirmedValues = v1.verified.points
      .filter((p) => p.label === "confirmed" && p.subLabel !== "excluded")
      .map((p) => p.value);
    expect(confirmedValues).toEqual(
      expect.arrayContaining(["website", "menu", "order cakes", "15 Jan"]),
    );

    const excluded = v1.verified.points.filter((p) => p.subLabel === "excluded");
    expect(excluded.map((p) => p.value)).toEqual(["mobile app"]);

    expect(v1.questions.map((q) => q.decision)).toEqual([
      "pages",
      "features",
      "content_provider",
      "budget",
      "revisions",
      "payment_terms",
      "hosting_domain",
      "maintenance",
      "design_style",
    ]);

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: "1b 2b 3a 4b 5b 6b",
      aiAvailable: true,
    });
    expect(v2.parseResult.unresolved).toEqual([]);
    expect(v2.parseResult.answers).toHaveLength(6);
    expect(getChangedBriefLineKeys(v1.brief, v2.brief).size).toBeGreaterThan(0);
  });

  it("returns recorded AI input ONLY for the exact bakery example", () => {
    expect(getRecordedBakeryAiInput(BAKERY_REQUEST)?.ok).toBe(true);
    expect(getRecordedBakeryAiInput("")).toBeNull();
    expect(getRecordedBakeryAiInput("Build a modern website quickly")).toBeNull();
    expect(getRecordedBakeryAiInput(`${BAKERY_REQUEST} extra`)).toBeNull();
    for (const example of EXAMPLES) {
      if (example.id !== "bakery") {
        expect(getRecordedBakeryAiInput(example.text)).toBeNull();
      }
    }
  });
});

describe("recorded fallback isolation in executeBakeryDemoAnalysis", () => {
  it("uses live response when /api/analyse succeeds within 8s", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          points: [
            {
              decision: "deliverable",
              value: "website",
              suggested_label: "confirmed",
              quotes: ["I need a website for my bakery"],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const res = await executeBakeryDemoAnalysis(BAKERY_REQUEST, {
      fetchImpl: fetchMock,
    });
    expect(res.aborted).toBe(false);
    expect(res.usedRecordedFallback).toBe(false);
    expect(res.aiInput.ok).toBe(true);
    if (res.aiInput.ok) {
      expect(res.aiInput.points).toHaveLength(1);
    }
  });

  it("uses recorded bakery fallback when live call fails or exceeds 8s during the demo", async () => {
    const failingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("Offline"));

    const offlineRes = await executeBakeryDemoAnalysis(BAKERY_REQUEST, {
      fetchImpl: failingFetch,
    });
    expect(offlineRes.usedRecordedFallback).toBe(true);
    expect(offlineRes.aiInput.ok).toBe(true);

    vi.useFakeTimers();
    const slowFetch = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => {
              reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
            },
            { once: true },
          );
        }),
    );

    const slowPromise = executeBakeryDemoAnalysis(BAKERY_REQUEST, {
      fetchImpl: slowFetch,
    });
    await vi.advanceTimersByTimeAsync(DEMO_LIVE_TIMEOUT_MS);
    const slowRes = await slowPromise;

    expect(slowRes.usedRecordedFallback).toBe(true);
    expect(slowRes.aiInput.ok).toBe(true);
  });

  it("never uses recorded fallback for user input or outside the demo tour", async () => {
    const failingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Offline"));

    const userDemoAttempt = await executeBakeryDemoAnalysis(
      "Need a custom SaaS landing page with pricing table.",
      { fetchImpl: failingFetch },
    );
    expect(userDemoAttempt.usedRecordedFallback).toBe(false);
    expect(userDemoAttempt.aiInput.ok).toBe(false);

    const normalBakeryAttempt = await executeAnalysisRequest(BAKERY_REQUEST, {
      fetchImpl: failingFetch,
    });
    expect(normalBakeryAttempt.ok).toBe(false);
  });
});

describe("DemoTour step sequencing, accessibility, Escape/skip, and positioning", () => {
  it("renders the Take a 60-second guided tour button near the examples on landing", () => {
    const html = renderToStaticMarkup(
      createElement(RequestInput, {
        value: "",
        onChange: () => {},
        examples: EXAMPLES,
        onSelectExample: () => {},
        onCheck: () => {},
        onStartDemo: () => {},
        disabled: false,
      }),
    );

    expect(html).toContain("Take a 60-second guided tour");
    expect(html).toContain('data-tour="request-input"');
  });

  it("sequences forward and backward cleanly across all 8 steps", () => {
    let idx = 0;
    const visited: string[] = [SAMPLE_STEPS[idx]!.id];

    while (idx < SAMPLE_STEPS.length - 1) {
      idx = stepTourIndex(idx, "next", SAMPLE_STEPS.length);
      visited.push(SAMPLE_STEPS[idx]!.id);
    }

    expect(visited).toEqual([
      "fill-example",
      "masked-preview",
      "run-analysis",
      "confirmed-point",
      "missing-decision",
      "copy-questions",
      "apply-reply",
      "v2-changes",
    ]);

    // Clamps at end and start.
    expect(stepTourIndex(7, "next", SAMPLE_STEPS.length)).toBe(7);
    expect(stepTourIndex(6, "back", SAMPLE_STEPS.length)).toBe(5);
    expect(stepTourIndex(0, "back", SAMPLE_STEPS.length)).toBe(0);
  });

  it("renders dialog semantics, aria-live step text, Next/Back/Skip buttons, and optional recorded notice", () => {
    expect(
      renderToStaticMarkup(
        createElement(DemoTour, {
          open: false,
          steps: SAMPLE_STEPS,
          stepIndex: 0,
          onNext: () => {},
          onBack: () => {},
          onSkip: () => {},
        }),
      ),
    ).toBe("");

    const step1Html = renderToStaticMarkup(
      createElement(DemoTour, {
        open: true,
        steps: SAMPLE_STEPS,
        stepIndex: 0,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
      }),
    );

    expect(step1Html).toContain('role="dialog"');
    expect(step1Html).toContain('aria-modal="true"');
    expect(step1Html).toContain('aria-live="polite"');
    expect(step1Html).toContain("Step 1 of 8");
    expect(step1Html).toContain("Back");
    expect(step1Html).toContain("Next");
    expect(step1Html).toContain("Skip");
    expect(step1Html).not.toContain(DEMO_RECORDED_FALLBACK_LABEL);

    const step3RecordedHtml = renderToStaticMarkup(
      createElement(DemoTour, {
        open: true,
        steps: SAMPLE_STEPS,
        stepIndex: 2,
        recordedFallbackLabel: DEMO_RECORDED_FALLBACK_LABEL,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
      }),
    );
    expect(step3RecordedHtml).toContain("Step 3 of 8");
    expect(step3RecordedHtml).toContain(DEMO_RECORDED_FALLBACK_LABEL);

    const finalStepHtml = renderToStaticMarkup(
      createElement(DemoTour, {
        open: true,
        steps: SAMPLE_STEPS,
        stepIndex: 7,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
      }),
    );
    expect(finalStepHtml).toContain("Step 8 of 8");
    expect(finalStepHtml).toContain("Done");
  });

  it("calls onSkip and prevents default propagation when Escape is pressed", () => {
    const onSkip = vi.fn();
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();

    handleTourKeyDown(
      { key: "Enter", shiftKey: false, preventDefault, stopPropagation },
      null,
      onSkip,
    );
    expect(onSkip).not.toHaveBeenCalled();

    handleTourKeyDown(
      { key: "Escape", shiftKey: false, preventDefault, stopPropagation },
      null,
      onSkip,
    );
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it("repositions popover and never goes off-screen on phone and desktop viewports", () => {
    const cases = [
      {
        viewport: { width: 375, height: 667 },
        target: { top: 40, left: 16, width: 343, height: 120, bottom: 160, right: 359 },
      },
      {
        viewport: { width: 320, height: 568 },
        target: { top: 480, left: 8, width: 304, height: 70, bottom: 550, right: 312 },
      },
      {
        viewport: { width: 375, height: 667 },
        target: { top: 20, left: 10, width: 355, height: 580, bottom: 600, right: 365 },
      },
      {
        viewport: { width: 375, height: 667 },
        target: null,
      },
      {
        viewport: { width: 1440, height: 900 },
        target: { top: 180, left: 1200, width: 220, height: 60, bottom: 240, right: 1420 },
      },
    ];

    const popoverSize = { width: 340, height: 220 };
    const margin = 12;

    for (const c of cases) {
      const pos = computePopoverPosition(c.target, popoverSize, c.viewport, margin);
      expect(pos.left).toBeGreaterThanOrEqual(margin);
      expect(pos.top).toBeGreaterThanOrEqual(margin);
      expect(pos.left + pos.width).toBeLessThanOrEqual(c.viewport.width - margin);
      expect(pos.top + popoverSize.height).toBeLessThanOrEqual(c.viewport.height - margin);
    }
  });
});

describe("persisted state preservation when demo tour is skipped", () => {
  it("leaves empty localStorage unset when pre-tour storage was null", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });

    const preTourRaw = readRawPersistedStorage();
    expect(preTourRaw).toBeNull();

    // Simulate state changes occurring during tour, then skip restoring pre-tour snapshot.
    savePersistedState({
      requestText: BAKERY_REQUEST,
      analysedText: BAKERY_REQUEST,
      aiInput: getRecordedBakeryAiInput(BAKERY_REQUEST),
      labelOverrides: {},
      briefEdits: {},
      replyPoints: [],
      spreadMode: "off",
      spreadRates: PRESETS.mid,
    });
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();

    restoreRawPersistedStorage(preTourRaw);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("restores pre-existing persisted user state verbatim when the tour is skipped", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });

    const userDraft: PersistedState = {
      requestText: "Need a 5 page clinic site with booking form by 20 Feb.",
      analysedText: null,
      aiInput: null,
      labelOverrides: {},
      briefEdits: { "0:0": "Clinic website" },
      replyPoints: [],
      ignoredReplyParts: [],
      spreadMode: "mid",
      spreadRates: PRESETS.mid,
      includeEstimateInPack: false,
    };
    savePersistedState(userDraft);
    const preTourRaw = readRawPersistedStorage();
    expect(preTourRaw).not.toBeNull();

    // Overwrite during hypothetical tour run, then restore on skip.
    savePersistedState({
      ...userDraft,
      requestText: BAKERY_REQUEST,
      analysedText: BAKERY_REQUEST,
    });
    expect(loadPersistedState().requestText).toBe(BAKERY_REQUEST);

    restoreRawPersistedStorage(preTourRaw);
    expect(readRawPersistedStorage()).toBe(preTourRaw);
    expect(loadPersistedState()).toEqual(userDraft);
  });
});
