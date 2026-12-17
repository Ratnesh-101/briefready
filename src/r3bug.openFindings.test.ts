import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReplyBox } from "./components/ReplyBox";
import { SpreadPanel } from "./components/SpreadPanel";
import { estimateSpread, PRESETS } from "./core/spread";
import type { Question } from "./core/questions";
import type { PipelinePoint } from "./pipeline";
import { removeReplyAnswer } from "./hooks/useBriefState";

describe("R3 open findings reproductions", () => {
  it("R3-BUG-open-3: applied reply answers get per-answer Undo that keeps other answers and notes", () => {
    const questions = [
      { decision: "payment_terms", text: "How should payments be split?", options: [{ letter: "a", label: "Yes" }, { letter: "b", label: "No" }] },
      { decision: "deadline", text: "When does this need to launch?", options: [{ letter: "a", label: "Yes" }, { letter: "b", label: "No" }] },
      { decision: "features", text: "Which features matter most?", options: [{ letter: "a", label: "Yes" }, { letter: "b", label: "No" }] },
    ] as unknown as Question[];

    // Two coded answers plus one independent note, shaped exactly like the
    // points that mergeReplyAnswers / addReplyNote store for an applied reply.
    const replyPoints: PipelinePoint[] = [
      {
        id: "reply-payment_terms",
        decision: "payment_terms",
        value: "50% upfront, 50% on launch",
        label: "confirmed",
        reason: 'Client reply "50% upfront, 50% on launch"',
        quotes: ["50% upfront, 50% on launch"],
        spans: [],
        snapped: false,
        fromReply: true,
      },
      {
        id: "reply-deadline",
        decision: "deadline",
        value: "Launch by end of March",
        label: "confirmed",
        reason: 'Client reply "Launch by end of March"',
        quotes: ["Launch by end of March"],
        spans: [],
        snapped: false,
        fromReply: true,
      },
      {
        id: "reply-note-1",
        decision: "other",
        value: "Invoice by bank transfer only",
        label: "confirmed",
        reason: 'Client reply "Invoice by bank transfer only"',
        quotes: ["Invoice by bank transfer only"],
        spans: [],
        snapped: false,
        fromReply: true,
      },
    ];

    const html = renderToStaticMarkup(
      createElement(ReplyBox, {
        questions,
        replyText: "",
        onChangeReplyText: () => {},
        feedback: null,
        openQuestionCount: 1,
        hasBrief: true,
        replyPoints,
        onUndoAnswer: () => {},
        onApplyReply: () => {},
      }),
    );

    expect(html).toContain("Applied answers");
    expect(html).toContain('aria-label="Undo answer to question 1"');
    expect(html).toContain('aria-label="Undo answer to question 2"');
    expect(html).not.toContain('aria-label="Undo answer to question 3"');
    expect(html).toContain("50% upfront, 50% on launch");
    // Each applied answer says which question it answers.
    expect(html).toContain("1. How should payments be split?");

    // Undo only the payment-terms answer: the deadline answer and the
    // independent reply-note-* note survive untouched.
    const remaining = removeReplyAnswer(replyPoints, "payment_terms");
    expect(remaining.map((point) => point.id)).toEqual([
      "reply-deadline",
      "reply-note-1",
    ]);
    expect(
      removeReplyAnswer(replyPoints, "deadline").map((point) => point.id),
    ).toEqual(["reply-payment_terms", "reply-note-1"]);
  });

  it("R3-BUG-open-4: SpreadPanel does not compute or display rupee fee estimate for non-website projects", () => {
    const spread = estimateSpread(
      { pages: null, orders: null, contentBy: null, hosting: null },
      PRESETS.mid,
    );
    const html = renderToStaticMarkup(
      createElement(SpreadPanel, {
        mode: "mid",
        rates: PRESETS.mid,
        spread,
        clientBudgetMax: null,
        budgetWarning: null,
        projectKind: "mobile_app",
        onSelectPreset: () => {},
        onChangeRates: () => {},
      }),
    );

    expect(html).not.toContain("Fee (your estimate)");
    expect(html).not.toMatch(/₹[\d,]+/);
  });

  it("R3-BUG-open-5: README, SUBMISSION, and ARCHITECTURE docs match current brief sections, tour label, and cue/question counts", () => {
    const readme = readFileSync(
      new URL("../README.md", import.meta.url),
      "utf8",
    );
    const submission = readFileSync(
      new URL("../docs/SUBMISSION.md", import.meta.url),
      "utf8",
    );
    const architecture = readFileSync(
      new URL("../docs/ARCHITECTURE.md", import.meta.url),
      "utf8",
    );

    expect(readme).toContain("Budget and revisions");
    expect(submission).toContain("Budget and revisions");
    expect(submission).not.toContain("Watch a 60-second demo");
    expect(architecture).toContain("Budget and revisions");
    expect(architecture).not.toContain("44 cues");
    expect(architecture).not.toContain("max=6");
  });

  it("R3-BUG-open-6: Study D raw JSON and results markdown do not emit the always-true 9/9 covered metric", () => {
    const rawJson = JSON.parse(
      readFileSync(
        new URL("../eval/study-d-live-raw.json", import.meta.url),
        "utf8",
      ),
    ) as { perRunTotals: Record<string, unknown>[] };
    const resultsMd = readFileSync(
      new URL("../eval/study-d-results.md", import.meta.url),
      "utf8",
    );

    expect("decisionsCovered" in (rawJson.perRunTotals[0] ?? {})).toBe(false);
    expect(resultsMd).not.toContain("Decisions Covered (of 9)");
  });
});
