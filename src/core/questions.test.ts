import { describe, it, expect } from "vitest";
import { buildChecklist, type ChecklistItem } from "./checklist";
import { parsePersistedQuestions } from "../state/persistence";
import { projectKindOf, type ProjectKind } from "./projectKind";
import { getProjectTemplate } from "./projectTemplates";
import { parseReply } from "./replyparser";
import {
  CORE_QUESTION_COUNT,
  OPTIONS,
  QUESTION_PRIORITY,
  buildQuestions,
  formatQuestionsMessage,
  freezeQuestionList,
  replyAnswerWording,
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
      "payment_terms",
      "hosting_domain",
      "maintenance",
      "deadline",
      "design_style",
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
  it("selects missing and unclear items in priority order; the first CORE_QUESTION_COUNT are core, the rest optional", () => {
    const checklist = buildChecklist([], true, false);
    const questions = buildQuestions(checklist);

    expect(questions).toHaveLength(10);
    expect(questions.slice(0, CORE_QUESTION_COUNT).map((q) => q.decision)).toEqual([
      "pages",
      "features",
      "content_provider",
      "budget",
      "revisions",
      "payment_terms",
    ]);
    expect(questions[0].options).toEqual([
      { letter: "a", label: "1–2" },
      { letter: "b", label: "3–5" },
      { letter: "c", label: "6–8" },
      { letter: "d", label: "More" },
    ]);
    expect(questions[8]).toEqual({
      decision: "deadline",
      text: "What date do you need it by?",
      options: [],
    });
    expect(questions[9]).toEqual({
      decision: "design_style",
      text: "What look and feel do you want?",
      options: [
        { letter: "a", label: "Modern and minimal" },
        { letter: "b", label: "Warm and classic" },
        { letter: "c", label: "Bold and colourful" },
        { letter: "d", label: "I will share examples" },
      ],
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

  it("still asks about a decision with one confirmed facet and another unclear facet", () => {
    const points: VerifiedPoint[] = [
      {
        id: "style-colour",
        decision: "design_style",
        value: "blue",
        label: "confirmed",
        quotes: ["Colour: blue"],
        spans: [],
        snapped: false,
      },
      {
        id: "style-mood",
        decision: "design_style",
        value: "modern and clean",
        label: "unclear",
        quotes: ["modern and clean"],
        spans: [],
        snapped: false,
      },
    ];
    const questions = buildQuestions(
      buildChecklist(points, true, false, [], "design_branding"),
      "design_branding",
    );

    expect(questions.map((question) => question.decision)).toContain("design_style");
  });

  it("keeps logo deliverable, concept count, and rights as separate branding decisions", () => {
    const points: VerifiedPoint[] = [{
      id: "logo-deliverable",
      decision: "deliverable",
      value: "logo",
      label: "confirmed",
      quotes: ["logo"],
      spans: [],
      snapped: false,
    }];
    const questions = buildQuestions(
      buildChecklist(points, true, false, [], "design_branding"),
      "design_branding",
    );

    expect(questions.map((question) => question.decision)).toContain("concept_count");
    expect(questions.map((question) => question.decision)).toContain("usage_rights");
  });
});

describe("formatQuestionsMessage", () => {
  it("formats numbered WhatsApp-bold questions with four-space indented options and free-text questions", () => {
    const checklist = buildChecklist([], true, false);
    const questions = buildQuestions(checklist).filter(
      (q) => q.decision === "pages" || q.decision === "deadline",
    );

    const message = formatQuestionsMessage(questions);
    expect(message).toBe(
      [
        'Hi! A few quick questions so I can give you a firm quote. Reply with the letters, e.g. "1b 2a 3a". Anything else, just write it and I\'ll update the brief 🙂',
        "",
        "*1. How many pages?*",
        "    a) 1–2",
        "    b) 3–5",
        "    c) 6–8",
        "    d) More",
        "",
        "*2. What date do you need it by?*",
      ].join("\n"),
    );
    // Question lines are WhatsApp bold at character 0; options are indented
    // with four literal spaces. No other Markdown syntax is used.
    expect(message).toMatch(/^\*\d+\. .+\*$/m);
    expect(message).toMatch(/^ {4}[a-z]\) /m);
    expect(message).not.toMatch(/[#`_]/);
  });

  it("returns empty string when there are no questions", () => {
    expect(formatQuestionsMessage([])).toBe("");
  });

  it("promotes optional questions when every main question is answered", () => {
    const questions = buildQuestions(buildChecklist([], true, false));
    const main = new Set(questions.slice(0, 6).map((question) => question.decision));
    const message = formatQuestionsMessage(questions, main);
    expect(message).toContain("*7. Hosting and domain?*");
    expect(message).toContain("*8. Support after launch?*");
    expect(message).not.toContain("More questions (optional):");
  });
});

describe("payment terms and maintenance questions", () => {
  it("asks payment terms and support after launch, with the core cap and optional list", () => {
    const checklist = buildChecklist([], true, false);
    const questions = buildQuestions(checklist);

    const payment = questions.find((q) => q.decision === "payment_terms");
    expect(payment?.text).toBe("How would you like to pay?");
    expect(payment?.options.map((o) => o.label)).toEqual([
      "50% advance, 50% on delivery",
      "100% on delivery",
      "Milestones",
      "Other",
    ]);
    const maintenance = questions.find((q) => q.decision === "maintenance");
    expect(maintenance?.text).toBe("Support after launch?");
    expect(maintenance?.options.map((o) => o.label)).toEqual([
      "Not needed",
      "1 month included",
      "Monthly plan",
    ]);

    const message = formatQuestionsMessage(questions);
    const optionalAt = message.indexOf("More questions (optional):");
    expect(optionalAt).toBeGreaterThan(message.indexOf("*6. How would you like to pay?*"));
    expect(message.indexOf("*7. Hosting and domain?*")).toBeGreaterThan(optionalAt);
    expect(message.indexOf("*8. Support after launch?*")).toBeGreaterThan(optionalAt);
    expect(message.indexOf("*5. How many rounds of changes?*")).toBeLessThan(optionalAt);
  });

  it("parses answers to the payment and maintenance questions by their numbers", () => {
    const questions = buildQuestions(buildChecklist([], true, false));
    const parsed = parseReply("6b 8c", questions);
    expect(parsed.unresolved).toEqual([]);
    expect(parsed.answers.map((a) => [a.decision, a.optionLabel])).toEqual([
      ["payment_terms", "100% on delivery"],
      ["maintenance", "Monthly plan"],
    ]);
  });

  it("keeps a frozen list from before these questions and appends the new ones after it", () => {
    const live = buildQuestions(buildChecklist([], true, false));
    const oldFrozen = live.filter((q) => q.decision !== "payment_terms" && q.decision !== "maintenance");
    const frozen = freezeQuestionList(oldFrozen, live);
    expect(frozen?.slice(0, oldFrozen.length)).toEqual(oldFrozen);
    expect(frozen?.map((q) => q.decision).slice(-2)).toEqual(["payment_terms", "maintenance"]);

    const persisted = parsePersistedQuestions(JSON.parse(JSON.stringify(oldFrozen)));
    expect(persisted).toEqual(oldFrozen);
  });
});
describe("non-website projects", () => {
  it("detects the project kind from the request, with a website mention taking precedence", () => {
    expect(
      projectKindOf(
        'Hi, I need a distinctive logo for my mobile app [BUSINESS], slogan "Tap. Bill. Done."',
      ),
    ).toBe("design_branding");
    expect(
      projectKindOf(
        "Hi, hum ek solar energy company hain aur ek professional mobile app banwana chahte hain, saath mein web admin bhi.",
      ),
    ).toBe("mobile_app");
    expect(projectKindOf("We need an admin dashboard web app for our team")).toBe("web_app");
    expect(projectKindOf("Need a website for my bakery with a logo and an admin panel")).toBe("website");
    expect(projectKindOf("Build a modern website quickly")).toBe("website");
  });

  it("asks scope and platform, plus budget, revisions, payment terms and timeline, for a logo", () => {
    const checklist = buildChecklist([], true, false, [], "design_branding");
    const questions = buildQuestions(checklist, "design_branding");

    expect(questions.map((q) => q.decision)).toEqual([
      "scope",
      "platform",
      "budget",
      "revisions",
      "payment_terms",
      "deadline",
      "design_style",
      "concept_count",
      "usage_rights",
    ]);
    expect(questions[0].text).toBe("What exactly do you need?");
    expect(questions[1].text).toBe("Which file formats do you need?");
    expect(questions[7].text).toBe("How many initial design concepts should be included?");
    expect(questions[8].text).toBe("What usage rights and source files should be handed over?");
    expect(questions.map((q) => q.decision)).not.toContain("pages");
    expect(questions.map((q) => q.decision)).not.toContain("hosting_domain");
    expect(questions.map((q) => q.decision)).not.toContain("features");
  });

  it("keeps mobile-app and web-app maintenance in the optional question list", () => {
    for (const kind of ["mobile_app", "web_app"] as const) {
      const questions = buildQuestions(buildChecklist([], true, false, [], kind), kind);
      const maintenanceIndex = questions.findIndex((q) => q.decision === "maintenance");
      expect(maintenanceIndex).toBeGreaterThanOrEqual(6);
      expect(questions[maintenanceIndex]?.text).toBe("Support after launch?");
    }
  });

  it("asks no pages, ordering or hosting question for a mobile app, web app or design_branding, even when open", () => {
    for (const kind of ["mobile_app", "web_app", "design_branding"] as const) {
      const checklist = buildChecklist([], true, false, [], kind);
      const questions = buildQuestions(checklist, kind);
      const decisions = questions.map((q) => q.decision);

      expect(questions.length).toBeGreaterThan(0);
      expect(decisions).not.toContain("pages");
      expect(decisions).not.toContain("features");
      expect(decisions).not.toContain("hosting_domain");
      if (kind === "design_branding") {
        expect(decisions).not.toContain("maintenance");
      } else {
        expect(decisions).toContain("maintenance");
      }
      expect(questions.map((q) => q.text).join(" ")).not.toMatch(/pages|hosting|domain|ordering/i);
    }
  });

  it("does not ask for file formats after the client confirmed vector and raster files", () => {
    const points: VerifiedPoint[] = [{
      id: "reply-platform-files",
      decision: "platform",
      value: "vector and raster files",
      label: "confirmed",
      quotes: ["vector and raster files"],
      spans: [],
      snapped: false,
    }];
    const questions = buildQuestions(
      buildChecklist(points, true, false, [], "design_branding"),
      "design_branding",
    );
    expect(questions.map((question) => question.decision)).not.toContain("platform");
  });

  it("uses distinct questionPriority orders across all 4 project kinds and skips notApplicable items", () => {
    const kinds: ProjectKind[] = [
      "website",
      "web_app",
      "mobile_app",
      "design_branding",
    ];
    const priorities = kinds.map((kind) =>
      getProjectTemplate(kind).questionPriority.join(","),
    );
    expect(new Set(priorities).size).toBe(4);
    expect(priorities.map((priority) => priority.split(",").length)).toEqual([
      10,
      8,
      8,
      9,
    ]);
    expect(
      kinds.map((kind) => getProjectTemplate(kind).checklistDecisions.length),
    ).toEqual([10, 8, 8, 9]);

    const withNotApplicable: ChecklistItem[] = [
      {
        decision: "scope",
        title: "Modules & workflows",
        status: "missing",
        points: [],
        notApplicable: true,
      },
      {
        decision: "budget",
        title: "Budget",
        status: "missing",
        points: [],
      },
    ];
    const filtered = buildQuestions(withNotApplicable, "web_app");
    expect(filtered.map((q) => q.decision)).toEqual(["budget"]);
  });

  it("reads replyAnswerWording from template question briefValues for non-website kinds", () => {
    expect(
      replyAnswerWording(
        { decision: "scope", value: "Core modules plus admin panel", fromReply: true },
        "web_app",
      ),
    ).toEqual({ label: "Scope", value: "core modules plus admin panel" });
    expect(
      replyAnswerWording(
        { decision: "platform", value: "Android and iOS", fromReply: true },
        "mobile_app",
      ),
    ).toEqual({ label: "Platforms or formats", value: "Android and iOS" });
    expect(
      replyAnswerWording(
        { decision: "deadline", value: "15 Jan", fromReply: true },
        "website",
      ),
    ).toBeNull();
  });
});
