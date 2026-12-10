import { describe, it, expect } from "vitest";
import { buildChecklist, type ChecklistItem } from "./checklist";
import {
  OPTIONS,
  QUESTION_PRIORITY,
  buildQuestions,
  formatQuestionsMessage,
} from "./questions";
import type { VerifiedPoint } from "./verifier";

describe("OPTIONS and QUESTION_PRIORITY", () => {
  it("defines the catalogue for all priority decisions in priority order", () => {
    expect(QUESTION_PRIORITY).toEqual([
      "pages",
      "features",
      "content_provider",
      "budget",
      "revisions",
      "hosting_domain",
      "deadline",
    ]);

    for (const decision of QUESTION_PRIORITY) {
      expect(OPTIONS[decision]).toBeDefined();
    }
    expect(OPTIONS.deadline?.options).toEqual([]);
    expect(OPTIONS.budget?.options).toEqual([
      "under ₹10k",
      "₹10–20k",
      "₹20–40k",
      "above ₹40k",
    ]);
  });
});

describe("buildQuestions", () => {
  it("selects missing and unclear items in priority order, capped at max (default 6)", () => {
    const checklist = buildChecklist([], true, false);
    const defaultQuestions = buildQuestions(checklist);

    expect(defaultQuestions).toHaveLength(6);
    expect(defaultQuestions.map((q) => q.decision)).toEqual([
      "pages",
      "features",
      "content_provider",
      "budget",
      "revisions",
      "hosting_domain",
    ]);
    expect(defaultQuestions[0].options).toEqual([
      { letter: "a", label: "1–2" },
      { letter: "b", label: "3–5" },
      { letter: "c", label: "6–8" },
      { letter: "d", label: "More" },
    ]);

    const allSeven = buildQuestions(checklist, 10);
    expect(allSeven).toHaveLength(7);
    expect(allSeven[6]).toEqual({
      decision: "deadline",
      text: "What date do you need it by?",
      options: [],
    });
  });

  it("skips confirmed and not_checked items", () => {
    const points: VerifiedPoint[] = [
      {
        id: "p1",
        decision: "deadline",
        value: "15 Jan",
        label: "confirmed",
        quotes: ["15 Jan"],
        spans: [{ start: 0, end: 6 }],
        snapped: false,
      },
    ];

    const aiOffChecklist = buildChecklist(points, false, true);
    expect(buildQuestions(aiOffChecklist)).toEqual([]);

    const manualUnclear: ChecklistItem[] = [
      {
        decision: "pages",
        title: "Pages / size",
        status: "confirmed",
        points: [],
      },
      {
        decision: "features",
        title: "Features (e.g. orders, payments)",
        status: "unclear",
        points: [],
      },
      {
        decision: "budget",
        title: "Budget",
        status: "not_checked",
        points: [],
      },
      {
        decision: "deadline",
        title: "Deadline",
        status: "missing",
        points: [],
      },
    ];

    const questions = buildQuestions(manualUnclear);
    expect(questions.map((q) => q.decision)).toEqual(["features", "deadline"]);
  });
});

describe("formatQuestionsMessage", () => {
  it("formats numbered plain-text questions with lettered options and free-text questions", () => {
    const checklist = buildChecklist([], true, false);
    const questions = buildQuestions(checklist, 7).filter(
      (q) => q.decision === "pages" || q.decision === "deadline",
    );

    const message = formatQuestionsMessage(questions);
    expect(message).toBe(
      [
        'Hi! A few quick questions so I can give you a firm quote. Reply with the letters, e.g. "1b 2a 3a". Anything else, just write it and I\'ll update the brief 🙂',
        "",
        "1. How many pages?",
        "a) 1–2",
        "b) 3–5",
        "c) 6–8",
        "d) More",
        "",
        "2. What date do you need it by?",
      ].join("\n"),
    );
    expect(message).not.toMatch(/[*#`_]/);
  });

  it("returns empty string when there are no questions", () => {
    expect(formatQuestionsMessage([])).toBe("");
  });
});
