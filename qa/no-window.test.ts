import { afterEach, describe, expect, it } from "vitest";
import handler from "../api/analyse.js";
import { callOpenAI } from "../api/_lib/openai.js";
import { buildMessages } from "../api/_lib/prompt.js";
import { checkRate } from "../api/_lib/ratelimit.js";
import { briefToMarkdown, briefToPlainText, buildBrief } from "../src/core/brief";
import { buildChecklist } from "../src/core/checklist";
import { maskPersonalInfo } from "../src/core/mask";
import { findInOriginal, normalise } from "../src/core/normalise";
import { buildQuestions, formatQuestionsMessage } from "../src/core/questions";
import { answerToPoint, parseReply } from "../src/core/replyparser";
import {
  findDates,
  findVagueTerms,
  hasHedge,
  hasHindiNegation,
  hasNegationBefore,
  splitClauses,
} from "../src/core/rules";
import {
  budgetFlag,
  estimateSpread,
  PRESETS,
  rankQuestionsBySpread,
  spreadRemovedByQuestion,
} from "../src/core/spread";
import { valueInSpans, verify } from "../src/core/verifier";
import { EXAMPLES } from "../src/examples";
import {
  applyClientReply,
  applyLabelOverrides,
  deriveSpreadInput,
  diffPlainTextLines,
  getChangedBriefLineKeys,
  getNextTabOnKey,
  orderQuestionsBySpread,
  parseAnalyseResponse,
  parseBudgetMaxRupees,
  recomputeFromPoints,
  runPipeline,
  summarizeMaskedItems,
} from "../src/pipeline";

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "window",
);
const originalStorageDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "localStorage",
);

afterEach(() => {
  if (originalWindowDescriptor) {
    Object.defineProperty(globalThis, "window", originalWindowDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, "window");
  }
  if (originalStorageDescriptor) {
    Object.defineProperty(
      globalThis,
      "localStorage",
      originalStorageDescriptor,
    );
  } else {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});

describe("localStorage-less & window-less environment", () => {
  it("runs every pure function without window or localStorage existing or being accessed", async () => {
    expect(typeof window).toBe("undefined");
    expect(typeof localStorage).toBe("undefined");

    // Install poisoned getters so any accidental touch throws immediately.
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      get() {
        throw new Error("Pure function must not touch window");
      },
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("Pure function must not touch localStorage");
      },
    });

    const req = EXAMPLES[0].text;
    const masked = maskPersonalInfo(`${req} mail test@example.com 9876543210`);
    expect(summarizeMaskedItems(masked.items).length).toBe(2);

    expect(normalise(masked.masked).text.length).toBeGreaterThan(0);
    expect(findInOriginal(masked.masked, "bakery")?.span.end).toBeGreaterThan(0);
    expect(splitClauses(masked.masked).length).toBeGreaterThan(0);
    expect(findVagueTerms(masked.masked).length).toBeGreaterThan(0);
    expect(findDates(masked.masked).length).toBeGreaterThan(0);
    expect(hasNegationBefore("no mobile app", 5)).toBe(true);
    expect(hasHindiNegation("payment nahi chahiye")).toBe(true);
    expect(hasHedge("maybe later")).toBe(true);

    const verified = verify(masked.masked, [
      {
        decision: "deliverable",
        value: "website for my bakery",
        suggested_label: "confirmed",
        quotes: ["website for my bakery"],
      },
    ]);
    expect(valueInSpans("website for my bakery", "website for my bakery", "deliverable")).toBe(true);

    const checklist = buildChecklist(verified.points, true, true);
    const brief = buildBrief(verified.points, checklist);
    expect(briefToPlainText(brief)).toContain("website for my bakery");
    expect(briefToMarkdown(brief)).toContain("## Project");

    const questions = buildQuestions(checklist);
    expect(formatQuestionsMessage(questions).length).toBeGreaterThan(0);

    const parsedReply = parseReply("1b 2a", questions);
    expect(parsedReply.answers.length).toBe(2);
    expect(answerToPoint(parsedReply.answers[0], "1b 2a").label).toBe("confirmed");

    const spreadInput = deriveSpreadInput(masked.masked, checklist);
    const spread = estimateSpread(spreadInput, PRESETS.mid);
    expect(spreadRemovedByQuestion(spreadInput, PRESETS.mid, "pages")).toBeGreaterThanOrEqual(0);
    expect(rankQuestionsBySpread(spreadInput, PRESETS.mid).length).toBeGreaterThan(0);
    expect(budgetFlag(parseBudgetMaxRupees(checklist), spread)).toBeNull();
    expect(orderQuestionsBySpread(checklist, spreadInput, PRESETS.mid).length).toBeGreaterThan(0);

    const pipelineRes = runPipeline(masked.masked, {
      ok: true,
      points: [
        {
          decision: "deliverable",
          value: "website for my bakery",
          suggested_label: "confirmed",
          quotes: ["website for my bakery"],
        },
      ],
    });
    const overridden = applyLabelOverrides(pipelineRes.verified.points, {
      p1: { label: "unclear", reason: "check scope" },
    });
    const recomputed = recomputeFromPoints(masked.masked, overridden, true);
    const applied = applyClientReply({
      request: masked.masked,
      v1Points: pipelineRes.verified.points,
      existingReplyPoints: [],
      questions: pipelineRes.questions,
      replyText: "1b",
      aiAvailable: true,
    });
    expect(diffPlainTextLines(briefToPlainText(pipelineRes.brief), briefToPlainText(applied.brief)).length).toBeGreaterThan(0);
    expect(getChangedBriefLineKeys(pipelineRes.brief, recomputed.brief).size).toBeGreaterThan(0);
    expect(getNextTabOnKey("original", ["original", "points", "brief", "questions"], "ArrowRight")).toBe("points");

    expect(parseAnalyseResponse({ ok: false, error: "off" }).ok).toBe(false);
    expect(buildMessages("Need 4 pages")).toHaveLength(2);
    expect(checkRate("198.51.100.250").allowed).toBe(true);
    expect((await callOpenAI("Need 4 pages", {})).ok).toBe(false);

    let status = 0;
    const mockRes = {
      setHeader: () => mockRes,
      status: (code: number) => {
        status = code;
        return mockRes;
      },
      json: () => mockRes,
    };
    await handler({ method: "GET", headers: {} } as never, mockRes as never);
    expect(status).toBe(405);
  });
});
