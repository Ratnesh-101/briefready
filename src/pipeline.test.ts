import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BriefEditor } from "./components/BriefEditor";
import { OriginalPane } from "./components/OriginalPane";
import { SummaryStrip } from "./components/layout/SummaryStrip";
import { PointsPane } from "./components/PointsPane";
import { SpreadPanel } from "./components/SpreadPanel";
import { briefToMarkdown, briefToPlainText } from "./core/brief";
import { reconcileBriefEdits } from "./core/briefEdits";
import { missingDecisionItems, type ChecklistItem } from "./core/checklist";
import { maskPersonalInfo } from "./core/mask";
import {
  PROJECT_KIND_LABELS,
  projectKindOf,
  type ProjectKind,
} from "./core/projectKind";
import { getProjectTemplate } from "./core/projectTemplates";
import { buildQuestions, formatQuestionsMessage } from "./core/questions";
import { parseReply } from "./core/replyparser";
import { budgetFlag, estimateSpread, PRESETS } from "./core/spread";
import {
  buildRestoredBriefState,
  shouldRefreezeQuestionsOnKindSwitch,
} from "./hooks/useBriefState";
import { BAKERY_REQUEST } from "./examples";
import {
  aiNoticeFor,
  applyClientReply,
  applyLabelOverrides,
  deriveSpreadInput,
  diffPlainTextLines,
  displayQuestionList,
  getChangedBriefLineKeys,
  getDecisionLabel,
  getNextTabOnKey,
  mergeReplyAnswers,
  mergeVerifiedReplyProposals,
  orderQuestionsBySpread,
  parseAnalyseResponse,
  parseBudgetMaxRupees,
  recomputeFromPoints,
  runPipeline,
  summarizeMaskedItems,
} from "./pipeline";
import type { AiPoint, Decision } from "./core/verifier";

const BAKERY_AI_POINTS: AiPoint[] = [
  {
    decision: "deliverable",
    value: "website for my bakery",
    suggested_label: "confirmed",
    quotes: ["website for my bakery"],
  },
  {
    decision: "design_style",
    value: "modern and simple",
    suggested_label: "confirmed",
    quotes: ["something modern and simple"],
  },
  {
    decision: "features",
    value: "menu",
    suggested_label: "confirmed",
    quotes: ["our menu"],
  },
  {
    decision: "features",
    value: "order cakes",
    suggested_label: "unclear",
    quotes: ["a way for people to order cakes"],
    note: "unclear how customers should order",
  },
  {
    decision: "features",
    value: "blog",
    suggested_label: "confirmed",
    quotes: ["Maybe a blog later"],
  },
  {
    decision: "platform",
    value: "mobile app",
    suggested_label: "confirmed",
    quotes: ["No need for a mobile app"],
  },
  {
    decision: "deadline",
    value: "15 Jan",
    suggested_label: "confirmed",
    quotes: ["15 Jan"],
  },
  {
    decision: "budget",
    value: "flexible",
    suggested_label: "confirmed",
    quotes: ["Budget is flexible"],
  },
];

describe("runPipeline", () => {
  it("verifies bakery example points, checklist statuses, brief, questions, and vague hits", () => {
    const result = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    expect(result.aiAvailable).toBe(true);
    expect(result.verified.dropped).toEqual([]);

    const deliverable = result.verified.points.find(
      (p) => p.decision === "deliverable",
    );
    expect(deliverable?.label).toBe("confirmed");
    expect(deliverable?.value).toBe("website for my bakery");

    const menu = result.verified.points.find((p) => p.value === "menu");
    expect(menu?.label).toBe("confirmed");

    const deadline = result.verified.points.find(
      (p) => p.decision === "deadline",
    );
    expect(deadline?.label).toBe("confirmed");
    expect(deadline?.value).toBe("15 Jan");

    const mobileApp = result.verified.points.find(
      (p) => p.value === "mobile app",
    );
    expect(mobileApp?.label).toBe("confirmed");
    expect(mobileApp?.subLabel).toBe("excluded");

    const blog = result.verified.points.find((p) => p.value === "blog");
    expect(blog?.label).toBe("unclear");
    expect(blog?.subLabel).toBe("hedged");

    const budget = result.verified.points.find((p) => p.decision === "budget");
    expect(budget?.label).toBe("unclear");
    expect(budget?.reason).toBe("no amount given");

    const statusByDecision = new Map(
      result.checklist.map((item) => [item.decision, item.status]),
    );
    expect(statusByDecision.get("deadline")).toBe("confirmed");
    expect(statusByDecision.get("features")).toBe("confirmed");
    expect(statusByDecision.get("budget")).toBe("unclear");
    expect(statusByDecision.get("design_style")).toBe("unclear");

    for (const missingDecision of [
      "pages",
      "content_provider",
      "revisions",
      "hosting_domain",
      "maintenance",
      "payment_terms",
    ] as const) {
      expect(statusByDecision.get(missingDecision)).toBe("missing");
    }

    expect(result.vague.map((v) => v.term)).toEqual([
      "modern",
      "simple",
      "flexible",
    ]);
    expect(result.questions.length).toBeGreaterThan(0);
    expect(result.brief.sections.map((s) => s.heading)).toContain("Out of scope");
  });

  it("uses zero AI points and marks checklist items not_checked when ai.ok is false", () => {
    const shortVague = "Build a modern website quickly";
    const result = runPipeline(shortVague, {
      ok: false,
      error: "AI unavailable",
    });

    expect(result.aiAvailable).toBe(false);
    expect(result.verified.points).toEqual([]);
    expect(result.checklist.every((item) => item.status === "not_checked")).toBe(
      true,
    );
    // Rules-only mode still asks the standard questions.
    expect(result.questions.length).toBeGreaterThanOrEqual(5);
    expect(result.vague.map((v) => v.term)).toEqual(["modern", "quickly"]);
  });

  it("marks non-deadline checklist items not_checked and still detects dates, vague terms, and rule exclusions on bakery when ai.ok is false", () => {
    const result = runPipeline(BAKERY_REQUEST, {
      ok: false,
      error: "Network error",
    });

    expect(result.aiAvailable).toBe(false);
    expect(result.verified.points).toHaveLength(2);
    expect(result.verified.points[0]).toMatchObject({
      decision: "platform",
      value: "mobile app",
      label: "confirmed",
      subLabel: "excluded",
      source: "rules",
    });
    // The rule-found date is an unclear card to confirm.
    expect(result.verified.points[1]).toMatchObject({
      decision: "deadline",
      label: "unclear",
      reason: "found by rules, confirm",
      source: "rules",
    });

    const nonDeadline = result.checklist.filter(
      (item) => item.decision !== "deadline",
    );
    expect(nonDeadline.every((item) => item.status === "not_checked")).toBe(
      true,
    );
    const deadline = result.checklist.find(
      (item) => item.decision === "deadline",
    );
    expect(deadline?.status).toBe("unclear");
    expect(deadline?.points.map((p) => p.value)).toEqual(["on 15 Jan"]);
    // Rules-only mode still asks the standard questions.
    expect(result.questions.length).toBeGreaterThanOrEqual(5);
    expect(result.vague.map((v) => v.term)).toEqual([
      "modern",
      "simple",
      "flexible",
    ]);
  });

  it("recomputes checklist, brief, and questions when a point label is overridden", () => {
    const base = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const designStyle = base.verified.points.find(
      (p) => p.decision === "design_style",
    );
    expect(designStyle).toBeDefined();
    if (!designStyle) return;

    const overriddenPoints = applyLabelOverrides(base.verified.points, {
      [designStyle.id]: "confirmed",
    });
    const updated = recomputeFromPoints(
      BAKERY_REQUEST,
      overriddenPoints,
      base.aiAvailable,
    );

    const styleChecklist = updated.checklist.find(
      (c) => c.decision === "design_style",
    );
    expect(styleChecklist?.status).toBe("confirmed");

    const openQuestionsSection = updated.brief.sections.find(
      (s) => s.heading === "Open questions",
    );
    expect(
      openQuestionsSection?.lines.some((line) => line.startsWith("Design style:")),
    ).toBe(false);
  });
});

describe("parseAnalyseResponse", () => {
  it("validates well-formed AI responses and filters invalid entries", () => {
    const parsed = parseAnalyseResponse({
      ok: true,
      points: [
        {
          decision: "deadline",
          value: "15 Jan",
          suggested_label: "confirmed",
          quotes: ["15 Jan"],
          note: "",
        },
        {
          decision: "not_a_decision",
          value: "foo",
          suggested_label: "confirmed",
          quotes: ["foo"],
        },
      ],
    });

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.points).toHaveLength(1);
      expect(parsed.points[0]?.decision).toBe("deadline");
    }
  });

  it("returns ok: false when payload reports an error", () => {
    const parsed = parseAnalyseResponse({ ok: false, error: "Rate limited" });
    expect(parsed).toEqual({ ok: false, error: "Rate limited" });
  });

  it("rejects empty, oversized, and ungrounded quote payload shapes", () => {
    const validPoint = {
      decision: "features",
      value: "gallery",
      suggested_label: "confirmed",
      quotes: ["gallery"],
    };
    const parsed = parseAnalyseResponse({
      ok: true,
      points: Array.from({ length: 42 }, (_, i) => ({
          ...validPoint,
          value: `gallery ${i}`,
        })),
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.points).toHaveLength(40);
      expect(parsed.points.every((point) => point.quotes.length > 0)).toBe(true);
      expect(parsed.points.every((point) => point.value.length <= 1000)).toBe(true);
    }

    const malformed = parseAnalyseResponse({
      ok: true,
      points: [
        { ...validPoint, quotes: [] },
        { ...validPoint, value: "x".repeat(1001) },
        { ...validPoint, quotes: ["x".repeat(6001)] },
      ],
    });
    expect(malformed.ok).toBe(true);
    if (malformed.ok) expect(malformed.points).toEqual([]);
  });
});

describe("applyClientReply and reply merging / diffing", () => {
  it('confirms bakery decisions for reply "1b 2b 3a 4b 5b 6b", hides superseded unclear points, empties answered questions, and diffs brief lines', () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    // Use the questions actually produced by the pipeline for the bakery example.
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
      aiAvailable: v1.aiAvailable,
    });

    expect(v2.parseResult.unresolved).toEqual([]);
    expect(v2.parseResult.answers).toHaveLength(6);

    // Reply points carry the expected evidence string.
    const replyPages = v2.replyPoints.find((p) => p.decision === "pages");
    expect(replyPages?.reason).toBe('Client reply "1b" = 3–5');
    const replyFeatures = v2.replyPoints.find((p) => p.decision === "features");
    expect(replyFeatures?.reason).toBe('Client reply "2b" = Order request form');

    // All 6 answered decisions are confirmed in the checklist and disappear from questions.
    const statusByDecision = new Map(
      v2.checklist.map((item) => [item.decision, item.status]),
    );
    for (const decision of [
      "pages",
      "features",
      "content_provider",
      "budget",
      "revisions",
      "payment_terms",
    ] as const) {
      expect(statusByDecision.get(decision)).toBe("confirmed");
    }
    // Hosting, maintenance and design_style were not answered, so they stay as optional questions.
    expect(v2.questions.map((q) => q.decision)).toEqual([
      "hosting_domain",
      "maintenance",
      "design_style",
    ]);

    // Existing unclear points linked to answered questions are marked superseded and hidden from activePoints/brief.
    // The hedged "blog" point has no question of its own, so it stays open.
    const supersededValues = v2.points
      .filter((p) => p.superseded)
      .map((p) => p.value);
    expect(supersededValues).toEqual(
      expect.arrayContaining(["order cakes", "flexible"]),
    );
    expect(supersededValues).not.toContain("blog");
    expect(v2.activePoints.some((p) => p.value === "order cakes")).toBe(false);
    expect(v2.activePoints.some((p) => p.value === "flexible")).toBe(false);

    // Existing confirmed point ("menu") and unanswered unclear point ("modern and simple") stay active.
    expect(v2.activePoints.some((p) => p.value === "menu")).toBe(true);
    expect(v2.activePoints.some((p) => p.value === "modern and simple")).toBe(
      true,
    );

    const openQuestionsSection = v2.brief.sections.find(
      (s) => s.heading === "Open questions",
    );
    expect(openQuestionsSection?.lines).toEqual([
      'Design style: "something modern and simple" (vague style words)',
      'Features (e.g. orders, payments): "Maybe a blog later" (hedged wording)',
    ]);

    const checklistSection = v2.brief.sections.find(
      (s) => s.heading === "Deliverables checklist",
    );
    expect(checklistSection?.lines).toContain("[x] Pages / size: 3–5");
    expect(checklistSection?.lines).toContain(
      "[x] Features (e.g. orders, payments): menu, order request form",
    );
    expect(checklistSection?.lines).toContain("[x] Budget: ₹10–20k");

    // Plain-text brief line diff marks changed/new lines and preserves unchanged ones.
    const diffLines = diffPlainTextLines(
      briefToPlainText(v1.brief),
      briefToPlainText(v2.brief),
    );
    const changedTexts = diffLines
      .filter((line) => line.changed)
      .map((line) => line.text);
    expect(changedTexts).toContain("Pages: 3–5");
    expect(changedTexts).toContain("Ordering: order request form");
    expect(changedTexts).toContain("[x] Pages / size: 3–5");
    expect(changedTexts).toContain("[x] Budget: ₹10–20k");

    const unchangedTexts = diffLines
      .filter((line) => !line.changed && line.text.length > 0)
      .map((line) => line.text);
    expect(unchangedTexts).toContain("website for a bakery");
    expect(unchangedTexts).toContain("Not included: mobile app");
    expect(unchangedTexts).toContain("15 Jan");

    const changedKeys = getChangedBriefLineKeys(v1.brief, v2.brief);
    expect(changedKeys.size).toBeGreaterThan(0);
  });

  it("renders the v2 bakery brief as plain text with brief-point-of-view reply lines", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: "1b 2b 3a 4b 5b 6b",
      aiAvailable: v1.aiAvailable,
    });

    expect(briefToPlainText(v2.brief)).toBe(
      [
        "Project\nwebsite for a bakery",
        "Timeline\n15 Jan",
        [
          "Confirmed requirements",
          "menu",
          "Pages: 3–5",
          "Ordering: order request form",
          "Content: client provides text and photos",
          "Payment terms: 100% on delivery",
        ].join("\n"),
        ["Budget and revisions", "Budget: ₹10–20k", "Revisions: 2 rounds"].join(
          "\n",
        ),
        "Out of scope\nNot included: mobile app",
        [
          "Deliverables checklist",
          "[x] Pages / size: 3–5",
          "[x] Features (e.g. orders, payments): menu, order request form",
          "[x] Budget: ₹10–20k",
          "[x] Who provides the content: client provides text and photos",
          "[x] Rounds of revisions: 2 rounds",
          "[ ] Hosting and domain: To be confirmed",
          "[ ] Maintenance after launch: To be confirmed",
          "[x] Payment terms: 100% on delivery",
          "[ ] Design style: To be confirmed",
        ].join("\n"),
        [
          "Open questions",
          'Design style: "something modern and simple" (vague style words)',
          'Features (e.g. orders, payments): "Maybe a blog later" (hedged wording)',
        ].join("\n"),
      ].join("\n\n"),
    );
  });

  it("leaves ambiguous reply items open without guessing or superseding unanswered decisions", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: "1b, maybe 2b, 4 a or b, 10a",
      aiAvailable: v1.aiAvailable,
    });

    // Only 1b is unambiguous; 2b (hedged), 4 a or b (multiple), 10a (out of range) remain open.
    expect(v2.parseResult.answers.map((a) => a.decision)).toEqual(["pages"]);
    expect(v2.parseResult.unresolved.map((u) => u.token)).toEqual([
      "10a",
      "2b",
      "4 a or b",
    ]);

    const questionDecisions = v2.questions.map((q) => q.decision);
    expect(questionDecisions).not.toContain("pages");
    expect(questionDecisions).toContain("features");
    expect(questionDecisions).toContain("budget");

    // Unresolved decisions are NOT superseded.
    expect(
      v2.points.some((p) => p.decision === "budget" && p.superseded),
    ).toBe(false);
  });

  it("supports applying replies multiple times and replacing an earlier answer for the same decision", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    const afterFirst = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: "1b 2b",
      aiAvailable: v1.aiAvailable,
    });

    expect(afterFirst.questions.map((q) => q.decision)).toEqual([
      "content_provider",
      "budget",
      "revisions",
      "payment_terms",
      "hosting_domain",
      "maintenance",
      "design_style",
    ]);

    // Second apply uses new question numbers (1a -> content_provider, 2c -> budget).
    const afterSecond = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: afterFirst.replyPoints,
      questions: afterFirst.questions,
      replyText: "1a 2c",
      aiAvailable: v1.aiAvailable,
    });

    expect(afterSecond.replyPoints.map((p) => p.decision)).toEqual([
      "pages",
      "features",
      "content_provider",
      "budget",
    ]);
    expect(afterSecond.questions.map((q) => q.decision)).toEqual([
      "revisions",
      "payment_terms",
      "hosting_domain",
      "maintenance",
      "design_style",
    ]);

    // Direct merge test: a later answer for the same decision replaces the earlier one.
    const firstPages = parseReply("1a", v1.questions).answers;
    const secondPages = parseReply("1b", v1.questions).answers;
    const initialMerged = mergeReplyAnswers([], firstPages, "1a");
    const replacedMerged = mergeReplyAnswers(initialMerged, secondPages, "1b");

    expect(replacedMerged).toHaveLength(1);
    expect(replacedMerged[0]?.decision).toBe("pages");
    expect(replacedMerged[0]?.value).toBe("3–5");
    expect(replacedMerged[0]?.reason).toBe('Client reply "1b" = 3–5');
  });
});

describe("deriveSpreadInput, budget parsing, question ranking, and client output isolation", () => {
  it("derives SpreadInput for bakery v1 (all open) and v2 (reply 1b 2b 3a 4b 5b 6b 7b)", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    const v1Input = deriveSpreadInput(BAKERY_REQUEST, v1.checklist);
    expect(v1Input).toEqual({
      pages: null,
      orders: null,
      contentBy: null,
      hosting: null,
    });
    expect(estimateSpread(v1Input, PRESETS.mid)).toEqual({
      minDays: 1.75,
      maxDays: 13,
      openEnded: true,
      minMoney: 7000,
      maxMoney: 52000,
    });

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      // 7b answers hosting (the seventh question), which the spread estimate reads.
      replyText: "1b 2b 3a 4b 5b 6b 7b",
      aiAvailable: v1.aiAvailable,
    });

    const v2Input = deriveSpreadInput(BAKERY_REQUEST, v2.checklist);
    expect(v2Input).toEqual({
      pages: "3-5",
      orders: "form",
      contentBy: "you",
      hosting: "setup",
    });
    expect(estimateSpread(v2Input, PRESETS.mid)).toEqual({
      minDays: 3.75,
      maxDays: 5.25,
      openEnded: false,
      minMoney: 15000,
      maxMoney: 21000,
    });

    const budgetMax = parseBudgetMaxRupees(v2.checklist);
    expect(budgetMax).toBe(20000);
    expect(
      budgetFlag(budgetMax, estimateSpread(v2Input, PRESETS.mid)),
    ).toBeNull();
    expect(
      budgetFlag(budgetMax, estimateSpread(v2Input, PRESETS.studio)),
    ).toBe("below_estimate");
  });

  it('sets orders to "none" when the request does not mention ordering at all', () => {
    const noOrdersRequest =
      "We need a 4 page portfolio website in order to show our menu and gallery.";
    const result = runPipeline(noOrdersRequest, {
      ok: true,
      points: [
        {
          decision: "pages",
          value: "4",
          suggested_label: "confirmed",
          quotes: ["4 page"],
        },
        {
          decision: "features",
          value: "menu",
          suggested_label: "confirmed",
          quotes: ["our menu"],
        },
      ],
    });

    expect(deriveSpreadInput(noOrdersRequest, result.checklist)).toEqual({
      pages: 4,
      orders: "none",
      contentBy: null,
      hosting: null,
    });
  });

  it("parses budget ceiling values from confirmed checklist answers", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    const makeReply = (replyText: string) =>
      applyClientReply({
        request: BAKERY_REQUEST,
        v1Points: v1.verified.points,
        existingReplyPoints: [],
        questions: v1.questions,
        replyText,
        aiAvailable: v1.aiAvailable,
      });

    expect(parseBudgetMaxRupees(v1.checklist)).toBeNull();
    expect(parseBudgetMaxRupees(makeReply("4a").checklist)).toBe(10000);
    expect(parseBudgetMaxRupees(makeReply("4b").checklist)).toBe(20000);
    expect(parseBudgetMaxRupees(makeReply("4c").checklist)).toBe(40000);
    expect(parseBudgetMaxRupees(makeReply("4d").checklist)).toBeNull();
  });

  it("re-ranks open questions by spread removed when a preset is active and keeps max 6 + ALWAYS_ASK", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const v1Input = deriveSpreadInput(BAKERY_REQUEST, v1.checklist);

    // With student preset, hosting (0.5d) removes more spread than content (0.35d).
    const studentRanked = orderQuestionsBySpread(
      v1.checklist,
      v1Input,
      PRESETS.student,
    );
    // The first six are the core questions; payment terms, maintenance and design_style follow as optional.
    const studentDecisions = studentRanked.map((q) => q.decision);
    expect(studentDecisions).toEqual([
      "pages",
      "features",
      "hosting_domain",
      "content_provider",
      "budget",
      "revisions",
      "payment_terms",
      "maintenance",
      "design_style",
    ]);
    expect(studentDecisions).toContain("budget");
    expect(studentDecisions).toContain("revisions");
    expect(studentDecisions).toContain("hosting_domain");
  });

  it("keeps every open question for non-website kinds when a preset is active", () => {
    const openDecisions: Decision[] = [
      "scope",
      "platform",
      "budget",
      "revisions",
      "payment_terms",
      "deadline",
    ];
    const checklist: ChecklistItem[] = openDecisions.map((decision) => ({
      decision,
      title: decision,
      status: "missing",
      points: [],
    }));
    const emptyInput = {
      pages: null,
      orders: null,
      contentBy: null,
      hosting: null,
    };

    for (const kind of ["mobile_app", "web_app", "design_branding"] as const) {
      const expected = buildQuestions(checklist, kind).map((q) => q.decision);
      const ranked = orderQuestionsBySpread(
        checklist,
        emptyInput,
        PRESETS.student,
        kind,
      ).map((q) => q.decision);
      expect(ranked, kind).toContain("scope");
      expect(ranked, kind).toContain("platform");
      expect([...ranked].sort(), kind).toEqual([...expected].sort());
    }
  });

  it("never includes spread numbers or estimate text in the WhatsApp message or brief strings", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const v1Input = deriveSpreadInput(BAKERY_REQUEST, v1.checklist);
    const v1Spread = estimateSpread(v1Input, PRESETS.mid);
    const v1RankedQuestions = orderQuestionsBySpread(
      v1.checklist,
      v1Input,
      PRESETS.mid,
    );

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1RankedQuestions,
      replyText: "1b 2b 3a 4b 5b 6b",
      aiAvailable: v1.aiAvailable,
    });
    const v2Input = deriveSpreadInput(BAKERY_REQUEST, v2.checklist);
    const v2Spread = estimateSpread(v2Input, PRESETS.mid);

    const forbiddenStrings = [
      String(v1Spread.minDays),
      String(v1Spread.maxDays),
      String(v1Spread.minMoney),
      String(v1Spread.maxMoney),
      "7,000",
      "52,000",
      String(v2Spread.minDays),
      String(v2Spread.maxDays),
      String(v2Spread.minMoney),
      String(v2Spread.maxMoney),
      "15,000",
      "21,000",
      "your estimate",
    ];

    const clientFacingTexts = [
      briefToPlainText(v1.brief),
      briefToMarkdown(v1.brief),
      formatQuestionsMessage(v1RankedQuestions),
      briefToPlainText(v2.brief),
      briefToMarkdown(v2.brief),
      formatQuestionsMessage(v2.questions),
    ];

    for (const text of clientFacingTexts) {
      const lower = text.toLowerCase();
      for (const forbidden of forbiddenStrings) {
        expect(lower).not.toContain(forbidden.toLowerCase());
      }
    }
  });
});

describe("label override reasons, masked summary, tab navigation, and XSS output safety", () => {
  it("stores trimmed override reasons and shows (overridden by you: <reason>) in brief only when given", () => {
    const base = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const designStyle = base.verified.points.find(
      (p) => p.decision === "design_style",
    );
    const menu = base.verified.points.find((p) => p.value === "menu");
    const deliverable = base.verified.points.find(
      (p) => p.decision === "deliverable",
    );
    expect(designStyle).toBeDefined();
    expect(menu).toBeDefined();
    expect(deliverable).toBeDefined();
    if (!designStyle || !menu || !deliverable) return;

    const withReasons = applyLabelOverrides(base.verified.points, {
      [designStyle.id]: {
        label: "confirmed",
        reason: "  client confirmed minimal look on call  ",
      },
      [menu.id]: {
        label: "unclear",
        reason: "PDF vs interactive menu undecided",
      },
      [deliverable.id]: {
        label: "unclear",
        reason: "   ",
      },
    });

    const updated = recomputeFromPoints(
      BAKERY_REQUEST,
      withReasons,
      base.aiAvailable,
    );

    const confirmedReqSection = updated.brief.sections.find(
      (s) => s.heading === "Confirmed requirements",
    );
    expect(confirmedReqSection?.lines).toContain(
      "modern and simple (overridden by you: client confirmed minimal look on call)",
    );

    const openQuestionsSection = updated.brief.sections.find(
      (s) => s.heading === "Open questions",
    );
    expect(openQuestionsSection?.lines).toContain(
      'Features (e.g. orders, payments): "our menu" (overridden by you: PDF vs interactive menu undecided)',
    );
    expect(openQuestionsSection?.lines).toContain(
      'Project: "website for my bakery" (marked unclear by user)',
    );
    expect(
      openQuestionsSection?.lines.some(
        (l) =>
          l.includes("website for my bakery") &&
          l.includes("overridden by you:"),
      ),
    ).toBe(false);
  });

  it("attaches override reasons by stable line key even when freelancer-request points are filtered out", () => {
    const request =
      "Need a website for my bakery. Stack is your choice. We want our menu and something modern and simple.";
    const base = runPipeline(request, {
      ok: true,
      points: [
        {
          decision: "deliverable",
          value: "website for my bakery",
          suggested_label: "confirmed",
          quotes: ["website for my bakery"],
        },
        {
          decision: "other",
          value: "stack",
          suggested_label: "confirmed",
          quotes: ["Stack is your choice"],
        },
        {
          decision: "features",
          value: "menu",
          suggested_label: "confirmed",
          quotes: ["our menu"],
        },
        {
          decision: "design_style",
          value: "modern and simple",
          suggested_label: "confirmed",
          quotes: ["modern and simple"],
        },
      ],
    });

    const stackPoint = base.verified.points.find((p) => p.value === "stack");
    const menuPoint = base.verified.points.find((p) => p.value === "menu");
    const stylePoint = base.verified.points.find(
      (p) => p.decision === "design_style",
    );
    expect(stackPoint).toMatchObject({
      decision: "other",
      label: "unclear",
      reason: "asked of you, not a requirement",
    });
    expect(menuPoint?.label).toBe("confirmed");
    expect(stylePoint?.label).toBe("unclear");
    if (!stackPoint || !menuPoint || !stylePoint) return;

    // 1. stackPoint stays unclear (filtered out of Open questions) before menuPoint (overridden with reason)
    // and stylePoint (unclear with no override reason).
    const openOnlyPoints = applyLabelOverrides(base.verified.points, {
      [menuPoint.id]: {
        label: "unclear",
        reason: "PDF vs interactive menu undecided",
      },
    });
    const openOnlyBrief = recomputeFromPoints(
      request,
      openOnlyPoints,
      base.aiAvailable,
    ).brief;
    const openQuestions = openOnlyBrief.sections.find(
      (s) => s.heading === "Open questions",
    );
    expect(openQuestions?.lines).toEqual([
      'Features (e.g. orders, payments): "our menu" (overridden by you: PDF vs interactive menu undecided)',
      'Design style: "modern and simple" (vague style words)',
    ]);

    // 2. stackPoint overridden to confirmed with a reason (still filtered out of Confirmed requirements)
    // must not bleed its reason onto stylePoint when stylePoint is confirmed with its own reason.
    const confirmedPoints = applyLabelOverrides(base.verified.points, {
      [stackPoint.id]: {
        label: "confirmed",
        reason: "should not bleed onto style",
      },
      [menuPoint.id]: {
        label: "unclear",
        reason: "PDF vs interactive menu undecided",
      },
      [stylePoint.id]: {
        label: "confirmed",
        reason: "client confirmed minimal look on call",
      },
    });
    const confirmedBrief = recomputeFromPoints(
      request,
      confirmedPoints,
      base.aiAvailable,
    ).brief;
    const confirmedReq = confirmedBrief.sections.find(
      (s) => s.heading === "Confirmed requirements",
    );
    expect(confirmedReq?.lines).toEqual([
      "modern and simple (overridden by you: client confirmed minimal look on call)",
    ]);
    const openAfterConfirm = confirmedBrief.sections.find(
      (s) => s.heading === "Open questions",
    );
    expect(openAfterConfirm?.lines).toEqual([
      'Features (e.g. orders, payments): "our menu" (overridden by you: PDF vs interactive menu undecided)',
    ]);
  });

  it("summarizes masked items with pluralization", () => {
    const masked = maskPersonalInfo(
      "Call +91 9876543210 or 9811122233, email test@example.com, visit https://example.com, pay ravi@oksbi",
    );
    expect(summarizeMaskedItems(masked.items)).toEqual([
      "2 phone numbers hidden",
      "1 email hidden",
      "1 URL hidden",
      "1 UPI ID hidden",
    ]);
    expect(summarizeMaskedItems([])).toEqual([]);
  });

  it("handles arrow-key, Home, and End navigation across mobile tabs", () => {
    const tabs = ["original", "points", "brief", "questions"] as const;
    expect(getNextTabOnKey("original", tabs, "ArrowRight")).toBe("points");
    expect(getNextTabOnKey("questions", tabs, "ArrowRight")).toBe("original");
    expect(getNextTabOnKey("original", tabs, "ArrowLeft")).toBe("questions");
    expect(getNextTabOnKey("brief", tabs, "Home")).toBe("original");
    expect(getNextTabOnKey("original", tabs, "End")).toBe("questions");
    expect(getNextTabOnKey("original", tabs, "Enter")).toBeNull();
  });

  it("renders pasted <script> text and override reasons safely as escaped text, and displays downgraded reasons & snapped markers", () => {
    const xssRequest =
      "Need <script>alert(1)</script> website for our small neighborhood bakery with menu and photos. Maybe blog later. Deadline is 10 Jan. Deadline is 20 Jan.";
    const xssPipeline = runPipeline(xssRequest, {
      ok: true,
      points: [
        {
          decision: "deliverable",
          value: "website for bakery",
          suggested_label: "confirmed",
          quotes: ["website for my small neighborhood bakery with menu and photos"],
        },
        {
          decision: "features",
          value: "<script>alert(1)</script> plus extra",
          suggested_label: "confirmed",
          quotes: ["<script>alert(1)</script>"],
        },
        {
          decision: "features",
          value: "blog",
          suggested_label: "confirmed",
          quotes: ["Maybe blog later"],
        },
        {
          decision: "deadline",
          value: "10 Jan",
          suggested_label: "confirmed",
          quotes: ["10 Jan"],
        },
        {
          decision: "deadline",
          value: "20 Jan",
          suggested_label: "confirmed",
          quotes: ["20 Jan"],
        },
      ],
    });

    const overridden = applyLabelOverrides(xssPipeline.verified.points, {
      [xssPipeline.verified.points[0]!.id]: {
        label: "unclear",
        reason: '<script>alert("xss")</script>',
      },
    });
    const recomputed = recomputeFromPoints(xssRequest, overridden, true);

    const originalHtml = renderToStaticMarkup(
      createElement(OriginalPane, {
        text: xssRequest,
        points: overridden,
        vagueHits: recomputed.vague,
        selectedPointId: null,
        onSelectPoint: () => {},
      }),
    );
    expect(originalHtml).not.toContain("<script>");
    expect(originalHtml).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");

    const pointsHtml = renderToStaticMarkup(
      createElement(PointsPane, {
        text: xssRequest,
        points: overridden,
        droppedCount: 0,
        checklist: recomputed.checklist,
        vagueHits: recomputed.vague,
        aiAvailable: true,
        labelOverrides: {
          [xssPipeline.verified.points[0]!.id]: {
            label: "unclear",
            reason: '<script>alert("xss")</script>',
          },
        },
        selectedPointId: null,
        onSelectPoint: () => {},
        onToggleOverride: () => {},
        onChangeOverrideReason: () => {},
      }),
    );
    expect(pointsHtml).not.toContain("<script>");
    expect(pointsHtml).toContain("Snapped");
    expect(pointsHtml).toContain("Reason: value goes beyond the quote");
    expect(pointsHtml).toContain("Reason: hedged wording");
    expect(pointsHtml).toContain("Reason: two statements disagree");
    expect(pointsHtml).toContain(
      "Overridden by you: &lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
    );

    const briefHtml = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief: recomputed.brief,
        v1Brief: null,
        briefVersion: "v1",
        onChangeBriefVersion: () => {},
        edits: {},
        onEditLine: () => {},
        onResetEdits: () => {},
      }),
    );
    expect(briefHtml).not.toContain("<script>");
    expect(briefHtml).toContain("&lt;script&gt;");
  });
});

describe("rule-based exclusion safety net", () => {
  it("does not let a related but different AI value suppress an explicit exclusion", () => {
    const result = runPipeline("No mobile app for mobile users.", {
      ok: true,
      points: [
        {
          decision: "platform",
          value: "mobile users",
          suggested_label: "confirmed",
          quotes: ["mobile users"],
        },
      ],
    });

    expect(
      result.verified.points.some(
        (point) =>
          point.value.toLowerCase().startsWith("mobile app") &&
          point.source === "rules" &&
          point.subLabel === "excluded",
      ),
    ).toBe(true);
  });

  it("appends excluded 'mobile app' with source 'rules' when AI omits it on bakery", () => {
    const aiPointsWithoutMobileApp = BAKERY_AI_POINTS.filter(
      (p) => p.value !== "mobile app",
    );
    const result = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: aiPointsWithoutMobileApp,
    });

    const mobileApps = result.verified.points.filter(
      (p) => p.value === "mobile app",
    );
    expect(mobileApps).toHaveLength(1);
    expect(mobileApps[0]).toMatchObject({
      decision: "platform",
      value: "mobile app",
      label: "confirmed",
      subLabel: "excluded",
      source: "rules",
    });

    const outOfScope = result.brief.sections.find(
      (s) => s.heading === "Out of scope",
    );
    expect(outOfScope?.lines).toContain("Not included: mobile app");
  });

  it("does not duplicate 'mobile app' when AI already includes it", () => {
    const result = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });

    const mobileApps = result.verified.points.filter(
      (p) => p.value === "mobile app",
    );
    expect(mobileApps).toHaveLength(1);
    expect(mobileApps[0]?.source).toBe("ai");
    expect(mobileApps[0]?.subLabel).toBe("excluded");
  });

  it("finds excluded 'mobile app' in rules-only mode (ai.ok false) and shows it under Out of scope", () => {
    const result = runPipeline(BAKERY_REQUEST, {
      ok: false,
      error: "AI unavailable",
    });

    expect(result.aiAvailable).toBe(false);
    const mobileApp = result.verified.points.find(
      (p) => p.value === "mobile app",
    );
    expect(mobileApp).toMatchObject({
      decision: "platform",
      value: "mobile app",
      label: "confirmed",
      subLabel: "excluded",
      source: "rules",
    });

    const outOfScope = result.brief.sections.find(
      (s) => s.heading === "Out of scope",
    );
    expect(outOfScope?.lines).toEqual(["Not included: mobile app"]);
  });

  it("renders a 'found by rules' text badge on rule-detected points in PointsPane", () => {
    const result = runPipeline(BAKERY_REQUEST, {
      ok: false,
      error: "AI unavailable",
    });
    const html = renderToStaticMarkup(
      createElement(PointsPane, {
        text: BAKERY_REQUEST,
        points: result.verified.points,
        droppedCount: result.verified.dropped.length,
        checklist: result.checklist,
        vagueHits: result.vague,
        aiAvailable: result.aiAvailable,
        labelOverrides: {},
        selectedPointId: null,
        onSelectPoint: () => {},
        onToggleOverride: () => {},
        onChangeOverrideReason: () => {},
      }),
    );

    expect(html).toContain("found by rules");
    expect(html).toContain("Excluded");
  });
});

describe("rules-only fallback (AI unavailable)", () => {
  it('"Build a modern website quickly" shows vague terms, missing decisions and at least 5 questions', () => {
    const result = runPipeline("Build a modern website quickly", {
      ok: false,
      error: "AI request failed.",
    });

    expect(result.aiAvailable).toBe(false);
    expect(result.vague.map((v) => v.term)).toEqual(
      expect.arrayContaining(["modern", "quickly"]),
    );
    const missing = missingDecisionItems(result.checklist, false).map(
      (item) => item.decision,
    );
    expect(missing).toEqual(
      expect.arrayContaining(["pages", "features", "budget", "hosting_domain"]),
    );
    expect(result.questions.length).toBeGreaterThanOrEqual(5);
    expect(result.questions.map((q) => q.decision)).toContain("pages");
  });

  it("shows rule-found dates, amounts and page counts as Unclear cards with highlights", () => {
    const request =
      "Need a 5 page website, budget 20k, launch on 15 Jan. Pay with Rs 12000 on delivery.";
    const result = runPipeline(request, { ok: false, error: "AI request failed." });

    const found = result.verified.points.filter(
      (p) => p.reason === "found by rules, confirm",
    );
    expect(found.map((p) => p.decision).sort()).toEqual(
      ["budget", "budget", "deadline", "pages"].sort(),
    );
    for (const point of found) {
      expect(point.label).toBe("unclear");
      expect(point.spans.length).toBeGreaterThan(0);
    }
    const budgetValues = found
      .filter((p) => p.decision === "budget")
      .map((p) => p.value);
    expect(budgetValues).toEqual(expect.arrayContaining(["20k", "Rs 12000"]));

    const openQuestions =
      result.brief.sections.find((s) => s.heading === "Open questions")?.lines ?? [];
    expect(openQuestions.some((l) => l.startsWith("Budget:"))).toBe(true);
  });

  it("finds a vague Hinglish budget in rules-only mode and leaves it open", () => {
    const result = runPipeline("Budget zyada nahi hai, make an Android app.", {
      ok: false,
      error: "AI request failed.",
    });
    const point = result.verified.points.find(
      (candidate) => candidate.decision === "budget" && candidate.source === "rules",
    );
    expect(point?.label).toBe("unclear");
    expect(point?.value.toLowerCase()).toContain("budget zyada nahi");
    expect(result.questions.some((question) => question.decision === "budget")).toBe(true);
  });
});
describe("non-website projects in the pipeline (C2)", () => {
  it("R15 logo request is not asked how many pages or about hosting", () => {
    const request =
      'Hi, I need a distinctive logo for my mobile app [BUSINESS], slogan "Tap. Bill. Done." I want a memorable initials icon that works as the app icon, modern and clean, in colour and mono, with vector and raster files. Colour: blue, something like a hex I have in mind. Please give a fixed quote including concepts and revisions.';
    const result = runPipeline(request, { ok: true, points: [] });
    const message = formatQuestionsMessage(result.questions);

    expect(message).not.toContain("How many pages?");
    expect(message).not.toContain("Hosting and domain?");
    expect(result.questions.map((q) => q.decision)).toContain("scope");
    const hosting = result.checklist.find((c) => c.decision === "hosting_domain");
    expect(hosting?.notApplicable).toBe(true);
    expect(briefToPlainText(result.brief)).not.toContain("Hosting and domain");
  });

  it("R14 mobile app with payments confirmed is not asked how to order or pay", () => {
    const request =
      "Hi, hum ek solar energy company hain aur apne customers ke liye ek professional mobile app banwana chahte hain, Android aur iOS dono, saath mein web admin bhi. Features: OTP login, product listings, payments, invoices/warranty. Budget ₹20000-50000 fixed, timeline 2 weeks.";
    const result = runPipeline(request, {
      ok: true,
      points: [
        {
          decision: "features",
          value: "payments",
          suggested_label: "confirmed",
          quotes: ["payments"],
        },
      ],
    });

    expect(result.questions.map((q) => q.decision)).not.toContain("features");
    expect(result.questions.map((q) => q.decision)).toContain("scope");
    expect(result.questions.map((q) => q.decision)).toContain("platform");
  });

  it("a website that mentions a logo or an admin panel is still asked website questions", () => {
    const request =
      "We need a website for our bakery with a logo and an admin panel to edit the menu.";
    const result = runPipeline(request, { ok: true, points: [] });

    expect(result.questions.map((q) => q.decision)).toEqual(
      expect.arrayContaining(["pages", "features", "hosting_domain"]),
    );
  });

  it("threads kindOverride through runPipeline, recomputeFromPoints, applyClientReply, displayQuestionList, orderQuestionsBySpread, and getDecisionLabel", () => {
    const websiteOnlyDecisions = new Set<Decision>([
      "pages",
      "features",
      "content_provider",
      "hosting_domain",
    ]);

    // BAKERY_REQUEST auto-detects as "website", but kindOverride: "web_app" switches all outputs.
    const webAppV1 = runPipeline(
      BAKERY_REQUEST,
      { ok: true, points: BAKERY_AI_POINTS },
      "web_app",
    );
    expect(
      webAppV1.questions.some((q) => websiteOnlyDecisions.has(q.decision)),
    ).toBe(false);
    expect(webAppV1.questions.map((q) => q.decision)).toEqual([
      "scope",
      "budget",
      "platform",
      "revisions",
      "payment_terms",
      "maintenance",
      "design_style",
    ]);
    expect(
      webAppV1.checklist.find((c) => c.decision === "pages")?.notApplicable,
    ).toBe(true);
    expect(
      webAppV1.checklist.find((c) => c.decision === "scope")?.title,
    ).toBe("Modules & workflows");
    expect(briefToPlainText(webAppV1.brief)).toContain("Modules & workflows");
    expect(briefToPlainText(webAppV1.brief)).not.toContain("Pages / size");

    // displayQuestionList and orderQuestionsBySpread emit 0 website-only questions even when a RatePreset is active.
    const spreadInput = deriveSpreadInput(
      BAKERY_REQUEST,
      webAppV1.checklist,
      "web_app",
    );
    const displayed = displayQuestionList(
      webAppV1,
      PRESETS.studio,
      spreadInput,
      "web_app",
    );
    expect(displayed.map((q) => q.decision)).toEqual([
      "scope",
      "budget",
      "platform",
      "revisions",
      "payment_terms",
      "maintenance",
      "design_style",
    ]);
    expect(displayed.some((q) => websiteOnlyDecisions.has(q.decision))).toBe(
      false,
    );

    // Even if a checklist contains open website decisions without notApplicable, non-website kinds never emit them.
    const mixedChecklist: ChecklistItem[] = (
      [
        "pages",
        "features",
        "content_provider",
        "hosting_domain",
        "scope",
        "platform",
        "budget",
        "revisions",
        "payment_terms",
        "deadline",
      ] as Decision[]
    ).map((decision) => ({
      decision,
      title: decision,
      status: "missing",
      points: [],
    }));
    for (const kind of ["web_app", "mobile_app", "design_branding"] as const) {
      const ordered = orderQuestionsBySpread(
        mixedChecklist,
        spreadInput,
        PRESETS.studio,
        kind,
      );
      expect(
        ordered.some((q) => websiteOnlyDecisions.has(q.decision)),
        kind,
      ).toBe(false);
    }

    // recomputeFromPoints respects kindOverride when switching project kinds.
    const brandingRecomputed = recomputeFromPoints(
      BAKERY_REQUEST,
      webAppV1.verified.points,
      true,
      "design_branding",
    );
    expect(
      brandingRecomputed.checklist.find((c) => c.decision === "scope")?.title,
    ).toBe("Design deliverables");
    expect(
      brandingRecomputed.checklist.find((c) => c.decision === "maintenance")
        ?.notApplicable,
    ).toBe(true);
    expect(
      brandingRecomputed.questions.some((q) =>
        websiteOnlyDecisions.has(q.decision),
      ),
    ).toBe(false);

    // applyClientReply preserves kindOverride and derives days-only spread with no rupee figures.
    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: webAppV1.verified.points,
      existingReplyPoints: [],
      questions: webAppV1.questions,
      replyText: "1b 2b 3a 4b",
      aiAvailable: true,
      kindOverride: "web_app",
    });
    expect(v2.questions.map((q) => q.decision)).toEqual([
      "payment_terms",
      "maintenance",
      "design_style",
    ]);
    expect(v2.checklist.find((c) => c.decision === "pages")?.notApplicable).toBe(
      true,
    );
    expect(briefToPlainText(v2.brief)).toContain(
      "Scope: core modules plus admin panel",
    );
    expect(briefToPlainText(v2.brief)).toContain(
      "[x] Modules & workflows: core modules plus admin panel",
    );

    const v2SpreadInput = deriveSpreadInput(
      BAKERY_REQUEST,
      v2.checklist,
      "web_app",
    );
    const v2Spread = estimateSpread(v2SpreadInput, PRESETS.studio);
    expect(v2Spread.minDays).toBe(9);
    expect(v2Spread.maxDays).toBe(13.5);
    expect(v2Spread.openEnded).toBe(false);
    expect(v2Spread.minMoney).toBeUndefined();
    expect(v2Spread.maxMoney).toBeUndefined();
    expect(v2Spread.items).toHaveLength(3);
    expect(budgetFlag(parseBudgetMaxRupees(v2.checklist), v2Spread)).toBeNull();

    // getDecisionLabel uses template titles when kind is provided.
    expect(getDecisionLabel("scope", "web_app")).toBe("Modules & workflows");
    expect(getDecisionLabel("platform", "mobile_app")).toBe(
      "Target platforms (Android / iOS)",
    );
    expect(getDecisionLabel("scope", "design_branding")).toBe(
      "Design deliverables",
    );
    expect(getDecisionLabel("scope")).toBe("Scope");
  });
});
describe("AI partial analysis and empty-points notice (B5)", () => {
  const longMessage =
    "Hi, I need a website for my bakery. We want our menu, a way to order cakes, a page about us, and a contact form. Budget is around 15000 and we want it live before the festival season starts in October. Please let me know the timeline.";

  it("parses passesOk and passesTotal from the API response", () => {
    expect(
      parseAnalyseResponse({ ok: true, points: [], passesOk: 1, passesTotal: 2 }),
    ).toEqual({ ok: true, points: [], passes: { ok: 1, total: 2 } });
  });

  it("ignores malformed pass counts instead of reporting an impossible partial result", () => {
    for (const [passesOk, passesTotal] of [
      [-1, 2],
      [3, 2],
      [1.5, 2],
      [1, 0],
      [Number.NaN, 2],
    ]) {
      const ai = parseAnalyseResponse({
        ok: true,
        points: [],
        passesOk,
        passesTotal,
      });
      expect(ai).toEqual({ ok: true, points: [] });
      expect(aiNoticeFor(ai, "Build a website")).toBeNull();
    }
  });

  it("returns a partial notice when one of two passes failed", () => {
    const ai = parseAnalyseResponse({
      ok: true,
      points: [],
      passesOk: 1,
      passesTotal: 2,
    });
    expect(aiNoticeFor(ai, "Build a website")).toEqual({
      kind: "partial",
      passesOk: 1,
      passesTotal: 2,
    });
  });

  it("warns instead of showing an all-Missing brief when a message over 200 characters gets 0 points", () => {
    expect(longMessage.length).toBeGreaterThan(200);
    expect(aiNoticeFor({ ok: true, points: [] }, longMessage)).toEqual({
      kind: "no_points",
    });
    expect(aiNoticeFor({ ok: true, points: [] }, "Build a website")).toBeNull();
    expect(
      aiNoticeFor(
        {
          ok: true,
          points: [
            {
              decision: "deliverable",
              value: "website for my bakery",
              suggested_label: "confirmed",
              quotes: ["website for my bakery"],
            },
          ],
        },
        longMessage,
      ),
    ).toBeNull();
  });

  it("shows 'Partial analysis (1 of 2 passes). Retry' in the summary", () => {
    const html = renderToStaticMarkup(
      createElement(SummaryStrip, {
        counts: { confirmed: 0, unclear: 0, missing: 0, vague: 0 },
        questionCount: 0,
        briefVersion: "v1",
        aiAvailable: true,
        aiNotice: { kind: "partial", passesOk: 1, passesTotal: 2 },
        onTryAgain: () => undefined,
      }),
    );
    expect(html).toContain("Partial analysis (1 of 2 passes). ");
    expect(html).toContain(">Retry</button>");
  });
});

describe("mergeVerifiedReplyProposals and free-text quote preservation (R-05)", () => {
  it("preserves grounded free-text quotes in mergeReplyAnswers while keeping coded 1b identical", () => {
    const replyText = "1b, payment delivery pe hi";
    const merged = mergeReplyAnswers(
      [],
      [
        {
          questionNumber: 1,
          letter: "b",
          token: "1b",
          optionLabel: "3–5",
          decision: "pages",
        },
        {
          questionNumber: 6,
          letter: "b",
          token: "payment delivery pe hi",
          optionLabel: "100% on delivery",
          decision: "payment_terms",
          quote: "payment delivery pe hi",
        },
      ],
      replyText,
    );

    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({
      id: "reply-pages",
      quotes: ["1b"],
      reason: 'Client reply "1b" = 3–5',
    });
    expect(merged[1]).toMatchObject({
      id: "reply-payment_terms",
      quotes: ["payment delivery pe hi"],
      reason: 'Client reply "payment delivery pe hi" = 100% on delivery',
    });
  });

  it("combines deterministic fast-path with verified AI proposals and leaves uncovered clauses in unused", () => {
    const v1 = runPipeline(BAKERY_REQUEST, {
      ok: true,
      points: BAKERY_AI_POINTS,
    });
    const replyText =
      "1b, payment delivery pe hi, online payment nahi chahiye, also need GST invoice";

    const merged = mergeVerifiedReplyProposals({
      maskedReply: replyText,
      questions: v1.questions,
      existingReplyPoints: [],
      proposals: [
        {
          questionNumber: 6,
          option: "b",
          value: "100% on delivery",
          quote: "payment delivery pe hi",
        },
        {
          questionNumber: 2,
          option: "c",
          value: "Online payment",
          quote: "online payment nahi chahiye",
        },
        {
          questionNumber: 4,
          option: "b",
          value: "₹10–20k",
          quote: "budget 15k",
        },
      ],
    });

    expect(merged.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
      [6, "b"],
    ]);
    expect(merged.parseResult.unresolved).toEqual([
      { token: "online payment nahi chahiye", reason: "negated answer" },
    ]);
    expect(merged.parseResult.unused).toEqual([
      "online payment nahi chahiye, also need GST invoice",
    ]);
    expect(merged.parseResult.rejected).toHaveLength(1);
    expect(merged.replyPoints.find((p) => p.decision === "payment_terms")).toMatchObject({
      value: "100% on delivery",
      quotes: ["payment delivery pe hi"],
      reason: 'Client reply "payment delivery pe hi" = 100% on delivery',
    });

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText,
      aiAvailable: v1.aiAvailable,
      proposals: [
        {
          questionNumber: 6,
          option: "b",
          value: "100% on delivery",
          quote: "payment delivery pe hi",
        },
      ],
    });
    const statusByDecision = new Map(
      v2.checklist.map((item) => [item.decision, item.status]),
    );
    expect(statusByDecision.get("pages")).toBe("confirmed");
    expect(statusByDecision.get("payment_terms")).toBe("confirmed");
    expect(statusByDecision.get("features")).toBe(
      v1.checklist.find((item) => item.decision === "features")?.status,
    );
  });
});

describe("project-type switching, rate-free SpreadPanel & SummaryStrip chips (T-05, T-06, T-07)", () => {
  const R07_REQUEST =
    "Hi, I need a seasoned full-stack developer who is a native English speaker to take my new business website from concept to launch: responsive front end, back-end APIs, auth, database design and deployment guidance. Core features aren't fixed yet. A contact channel is the minimum; a blog or gated user area depends on scope and budget.";

  const R07_POINTS: AiPoint[] = [
    {
      decision: "deliverable",
      value: "new business website from concept to launch",
      suggested_label: "confirmed",
      quotes: ["new business website from concept to launch"],
    },
    {
      decision: "pages",
      value: "responsive front end",
      suggested_label: "confirmed",
      quotes: ["responsive front end"],
    },
    {
      decision: "features",
      value: "contact channel",
      suggested_label: "confirmed",
      quotes: ["A contact channel is the minimum"],
    },
    {
      decision: "scope",
      value: "back-end APIs, auth, database design",
      suggested_label: "confirmed",
      quotes: ["back-end APIs, auth, database design"],
    },
  ];

  it("switches Study D R07 between website and web_app across checklist, questions, brief, and spread with zero fetch calls", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      expect(projectKindOf(R07_REQUEST)).toBe("web_app");

      // Auto-detected web_app
      const webApp = runPipeline(
        R07_REQUEST,
        { ok: true, points: R07_POINTS },
        "web_app",
      );
      expect(
        webApp.checklist.find((c) => c.decision === "pages")?.notApplicable,
      ).toBe(true);
      expect(
        webApp.checklist.find((c) => c.decision === "features")?.notApplicable,
      ).toBe(true);
      expect(
        webApp.checklist.find((c) => c.decision === "scope")?.title,
      ).toBe("Modules & workflows");
      expect(webApp.questions.map((q) => q.decision)).not.toContain("pages");
      expect(webApp.questions.map((q) => q.decision)).not.toContain(
        "hosting_domain",
      );
      const webAppBriefText = briefToPlainText(webApp.brief);
      expect(webAppBriefText).toContain("Modules & workflows");
      expect(webAppBriefText).not.toContain("Pages / size");

      const webAppSpreadInput = deriveSpreadInput(
        R07_REQUEST,
        webApp.checklist,
        "web_app",
      );
      const webAppSpread = estimateSpread(
        webAppSpreadInput,
        PRESETS.studio,
        "web_app",
      );
      expect(webAppSpread.minMoney).toBeUndefined();
      expect(webAppSpread.maxMoney).toBeUndefined();
      expect(webAppSpread.items?.length).toBeGreaterThan(0);

      // Switch to website with zero network calls
      const website = recomputeFromPoints(
        R07_REQUEST,
        webApp.verified.points,
        webApp.aiAvailable,
        "website",
      );
      expect(
        website.checklist.find((c) => c.decision === "pages")?.notApplicable,
      ).toBeUndefined();
      expect(
        website.checklist.find((c) => c.decision === "scope"),
      ).toBeUndefined();
      expect(website.questions.map((q) => q.decision)).toContain("pages");
      expect(website.questions.map((q) => q.decision)).toContain(
        "hosting_domain",
      );
      const websiteBriefText = briefToPlainText(website.brief);
      expect(websiteBriefText).toContain("Pages / size");
      expect(websiteBriefText).not.toContain("Modules & workflows");

      const websiteSpreadInput = deriveSpreadInput(
        R07_REQUEST,
        website.checklist,
        "website",
      );
      const websiteSpread = estimateSpread(
        websiteSpreadInput,
        PRESETS.studio,
        "website",
      );
      expect(websiteSpread.minMoney).toBeGreaterThan(0);
      expect(websiteSpread.maxMoney).toBeGreaterThanOrEqual(
        websiteSpread.minMoney!,
      );

      // Brief edits on removed website-only lines reconcile cleanly when switching back to web_app
      const backToWebApp = recomputeFromPoints(
        R07_REQUEST,
        webApp.verified.points,
        webApp.aiAvailable,
        "web_app",
      );
      const liveKeys = backToWebApp.brief.sections.flatMap((section) =>
        section.lines.map((_, i) => section.keys?.[i] ?? ""),
      );
      const keptKey = liveKeys.find((key) => key.startsWith("deliverable:"));
      expect(keptKey).toBeDefined();
      const reconciled = reconcileBriefEdits(
        {
          "checklist:pages": "[x] Pages / size: 5 pages",
          [keptKey!]: "custom web app",
        },
        backToWebApp.brief,
      );
      expect(reconciled.removed).toEqual({
        "checklist:pages": "[x] Pages / size: 5 pages",
      });
      expect(reconciled.edits).toEqual({ [keptKey!]: "custom web app" });

      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("normalises restored projectKind and only re-freezes questions on chip switch when no reply was applied", () => {
    const restoredLegacy = buildRestoredBriefState({
      persisted: {
        requestText: R07_REQUEST,
        analysedText: R07_REQUEST,
        aiInput: { ok: false, error: "offline" },
        labelOverrides: {},
        briefEdits: {},
        replyPoints: [],
        spreadMode: "off",
        spreadRates: PRESETS.mid,
        projectKind: "branding" as unknown as ProjectKind,
      },
      replyText: "",
      replyFeedback: null,
      briefVersion: "v2",
      selectedPointId: null,
    });
    expect(restoredLegacy.projectKindOverride).toBe("design_branding");

    const restoredAbsent = buildRestoredBriefState({
      persisted: {
        requestText: R07_REQUEST,
        analysedText: R07_REQUEST,
        aiInput: { ok: false, error: "offline" },
        labelOverrides: {},
        briefEdits: {},
        replyPoints: [],
        spreadMode: "off",
        spreadRates: PRESETS.mid,
      },
      replyText: "",
      replyFeedback: null,
      briefVersion: "v2",
      selectedPointId: null,
    });
    expect(restoredAbsent.projectKindOverride).toBeNull();

    expect(shouldRefreezeQuestionsOnKindSwitch(false)).toBe(true);
    expect(shouldRefreezeQuestionsOnKindSwitch(true)).toBe(false);
  });

  it("renders accessible project-type chips in SummaryStrip and rate-free SpreadPanel with zero ₹ for non-website kinds", () => {
    const nonWebsiteKinds: readonly ProjectKind[] = [
      "web_app",
      "mobile_app",
      "design_branding",
    ];

    for (const kind of nonWebsiteKinds) {
      const summaryHtml = renderToStaticMarkup(
        createElement(SummaryStrip, {
          counts: { confirmed: 2, unclear: 1, missing: 3, vague: 0 },
          questionCount: 3,
          briefVersion: "v1",
          aiAvailable: true,
          projectKind: kind,
          detectedProjectKind: kind,
          projectKindOverridden: false,
          hasAppliedReply: false,
          onSelectProjectKind: () => undefined,
        }),
      );

      const visibleSummaryText = summaryHtml
        .replace(/<[^>]+>/g, " ")
        .replace(/&amp;/g, "&");
      for (const label of Object.values(PROJECT_KIND_LABELS)) {
        expect(visibleSummaryText).toContain(label);
      }
      expect(summaryHtml).toContain('aria-pressed="true"');
      expect(summaryHtml).toContain('aria-pressed="false"');
      expect(summaryHtml).toContain("(auto-detected)");
      expect(summaryHtml).not.toContain("₹");

      const template = getProjectTemplate(kind);
      const spread = estimateSpread(
        {
          pages: null,
          orders: null,
          contentBy: null,
          hosting: null,
        },
        PRESETS.studio,
        kind,
      );
      const spreadHtml = renderToStaticMarkup(
        createElement(SpreadPanel, {
          mode: "off",
          rates: PRESETS.studio,
          projectKind: kind,
          spread,
          clientBudgetMax: 500,
          budgetWarning: "below_estimate",
          onSelectPreset: () => undefined,
          onChangeRates: () => undefined,
        }),
      );

      expect(spreadHtml).not.toContain("₹");
      expect(spreadHtml).not.toContain("spread-day-rate");
      expect(spreadHtml).not.toContain("Day rate");
      expect(spreadHtml).not.toContain("spread-setup-days");
      expect(spreadHtml).not.toContain("Your rates (editable, your estimate)");
      expect(spreadHtml).not.toContain("Fee (your estimate)");
      expect(spreadHtml).not.toContain("Budget warning");
      expect(spreadHtml).not.toContain("Scope spread preset");
      expect(spreadHtml).toContain("Effort breakdown (days)");
      const visibleSpreadText = spreadHtml
        .replace(/<[^>]+>/g, " ")
        .replace(/&amp;/g, "&");
      for (const item of template.estimateModel.items) {
        expect(visibleSpreadText).toContain(item.label);
      }
    }

    // Overridden SummaryStrip with applied reply shows reset button and reply warning without ₹
    const overriddenSummaryHtml = renderToStaticMarkup(
      createElement(SummaryStrip, {
        counts: { confirmed: 4, unclear: 0, missing: 1, vague: 0 },
        questionCount: 1,
        briefVersion: "v2",
        aiAvailable: true,
        projectKind: "website",
        detectedProjectKind: "web_app",
        projectKindOverridden: true,
        hasAppliedReply: true,
        onSelectProjectKind: () => undefined,
      }),
    );
    expect(overriddenSummaryHtml).toContain("Reset to detected (Web app)");
    expect(overriddenSummaryHtml).toContain(
      "Reply applied — switching type keeps existing question numbers.",
    );
    expect(overriddenSummaryHtml).not.toContain("₹");

    // Website SpreadPanel preserves presets, ₹ fee, and dayRate input
    const websiteSpread = estimateSpread(
      { pages: "3-5", orders: "form", contentBy: "you", hosting: "setup" },
      PRESETS.mid,
      "website",
    );
    const websiteSpreadHtml = renderToStaticMarkup(
      createElement(SpreadPanel, {
        mode: "mid",
        rates: PRESETS.mid,
        projectKind: "website",
        spread: websiteSpread,
        clientBudgetMax: 10000,
        budgetWarning: "below_estimate",
        onSelectPreset: () => undefined,
        onChangeRates: () => undefined,
      }),
    );
    expect(websiteSpreadHtml).toContain("spread-preset-label");
    expect(websiteSpreadHtml).toContain("Fee (your estimate)");
    expect(websiteSpreadHtml).toContain("₹");
    expect(websiteSpreadHtml).toContain("spread-day-rate");
  });
});
