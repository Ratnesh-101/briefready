import { describe, expect, it } from "vitest";
import { briefToMarkdown, briefToPlainText } from "../src/core/brief";
import { CHECKLIST_DECISIONS } from "../src/core/checklist";
import { formatQuestionsMessage } from "../src/core/questions";
import type { AiPoint } from "../src/core/verifier";
import { EXAMPLES } from "../src/examples";
import {
  applyClientReply,
  applyLabelOverrides,
  getChangedBriefLineKeys,
  runPipeline,
} from "../src/pipeline";

const PLAUSIBLE_AI_BY_EXAMPLE: Record<string, AiPoint[]> = {
  bakery: [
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
      note: "ordering flow not specified",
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
  ],
  vague: [
    {
      decision: "deliverable",
      value: "website",
      suggested_label: "confirmed",
      quotes: ["modern website"],
    },
    {
      decision: "design_style",
      value: "modern",
      suggested_label: "confirmed",
      quotes: ["modern"],
    },
    {
      decision: "deadline",
      value: "quickly",
      suggested_label: "unclear",
      quotes: ["quickly"],
      note: "no exact date",
    },
  ],
  ecommerce: [
    {
      decision: "deliverable",
      value: "e-commerce website for a clothing store",
      suggested_label: "confirmed",
      quotes: ["e-commerce website for a clothing store"],
    },
    {
      decision: "features",
      value: "online payments",
      suggested_label: "confirmed",
      quotes: ["online payments"],
    },
    {
      decision: "features",
      value: "20 products",
      suggested_label: "confirmed",
      quotes: ["20 products"],
    },
    {
      decision: "deadline",
      value: "end of month",
      suggested_label: "unclear",
      quotes: ["end of month"],
      note: "exact calendar date not given",
    },
    {
      decision: "budget",
      value: "30000",
      suggested_label: "confirmed",
      quotes: ["budget is 30000"],
    },
  ],
  hinglish: [
    {
      decision: "deliverable",
      value: "website",
      suggested_label: "confirmed",
      quotes: ["simple website"],
    },
    {
      decision: "design_style",
      value: "simple",
      suggested_label: "confirmed",
      quotes: ["simple"],
    },
    {
      decision: "features",
      value: "timings",
      suggested_label: "confirmed",
      quotes: ["timings"],
    },
    {
      decision: "features",
      value: "fees",
      suggested_label: "confirmed",
      quotes: ["fees"],
    },
    {
      decision: "deadline",
      value: "kal",
      suggested_label: "unclear",
      quotes: ["Kal tak ho jaye toh best"],
      note: "ambiguous kal",
    },
    {
      decision: "budget",
      value: "zyada nahi",
      suggested_label: "confirmed",
      quotes: ["Budget zyada nahi hai"],
    },
  ],
};

const REQUIRED_BASE_SECTIONS = [
  "Project",
  "Timeline",
  "Confirmed requirements",
  "Deliverables checklist",
  "Open questions",
  "Your terms",
];

describe("pipeline end-to-end across all 4 examples", () => {
  it("covers all 4 examples in src/examples.ts", () => {
    expect(EXAMPLES).toHaveLength(4);
    for (const example of EXAMPLES) {
      expect(PLAUSIBLE_AI_BY_EXAMPLE[example.id]).toBeDefined();
    }
  });

  for (const example of EXAMPLES) {
    it(`runs full AI pipeline for example "${example.id}" without crashing`, () => {
      const aiPoints = PLAUSIBLE_AI_BY_EXAMPLE[example.id];
      const result = runPipeline(example.text, { ok: true, points: aiPoints });

      expect(result.aiAvailable).toBe(true);
      expect(result.checklist).toHaveLength(CHECKLIST_DECISIONS.length);
      expect(result.checklist.map((c) => c.decision)).toEqual(
        CHECKLIST_DECISIONS.map((d) => d.decision),
      );
      expect(formatQuestionsMessage(result.questions).includes("More questions (optional):")).toBe(result.questions.length > 6);

      const headings = result.brief.sections.map((s) => s.heading);
      for (const reqHeading of REQUIRED_BASE_SECTIONS) {
        expect(headings).toContain(reqHeading);
      }

      const checklistSection = result.brief.sections.find(
        (s) => s.heading === "Deliverables checklist",
      );
      expect(checklistSection).toBeDefined();
      // The deadline is shown under Timeline, so the checklist has one line less.
      expect(checklistSection!.lines).toHaveLength(9);

      for (const item of result.checklist) {
        if (
          item.decision !== "deadline" &&
          (item.status === "missing" || item.status === "unclear")
        ) {
          const line = checklistSection!.lines.find((l) =>
            l.includes(item.title),
          );
          expect(line).toBeDefined();
          expect(line).toContain("To be confirmed");
        }
      }

      const plain = briefToPlainText(result.brief);
      const md = briefToMarkdown(result.brief);
      expect(plain.length).toBeGreaterThan(0);
      expect(md).toContain("## Project");

      const msg = formatQuestionsMessage(result.questions);
      if (result.questions.length > 0) {
        expect(msg.length).toBeGreaterThan(0);
      }
    });

    it(`runs rules-only fallback (ai.ok=false) for example "${example.id}" safely`, () => {
      const result = runPipeline(example.text, {
        ok: false,
        error: "AI service unavailable",
      });

      expect(result.aiAvailable).toBe(false);
      for (const point of result.verified.points) {
        expect(point.source).toBe("rules");
        // Rule facts are unclear cards to confirm; rule exclusions are excluded.
        if (point.reason !== "found by rules, confirm" && !/no amount given/i.test(point.reason ?? "")) {
          expect(point.subLabel).toBe("excluded");
        }
      }
      if (example.id === "bakery") {
        expect(result.verified.points.length).toBeGreaterThan(0);
      } else {
        // Rule-found facts include date, amount/page-count cues and open Hinglish budget cues.
        for (const point of result.verified.points) {
          expect(point.reason === "found by rules, confirm" || /no amount given/i.test(point.reason ?? "")).toBe(true);
        }
      }
      expect(result.checklist).toHaveLength(10);
      expect(formatQuestionsMessage(result.questions).includes("More questions (optional):")).toBe(result.questions.length > 6);

      const headings = result.brief.sections.map((s) => s.heading);
      for (const reqHeading of REQUIRED_BASE_SECTIONS) {
        expect(headings).toContain(reqHeading);
      }

      const projectSection = result.brief.sections.find(
        (s) => s.heading === "Project",
      );
      const deadlineSection = result.brief.sections.find(
        (s) => s.heading === "Timeline",
      );
      const reqSection = result.brief.sections.find(
        (s) => s.heading === "Confirmed requirements",
      );
      expect(projectSection?.lines).toEqual(["Project: To be confirmed"]);
      expect(deadlineSection?.lines).toEqual(["To be confirmed"]);
      expect(reqSection?.lines).toEqual(["To be confirmed"]);

      // Rules-only mode may report explicit deadline and budget cues as Unclear.
      for (const item of result.checklist) {
        if (item.decision !== "deadline" && item.decision !== "budget") {
          expect(item.status).toBe("not_checked");
        }
      }
    });
  }

  it(
    "rules-only mode marks Deadline 'unclear' with date evidence and still asks the standard questions when findDates detects a date",
    () => {
      const bakery = EXAMPLES.find((e) => e.id === "bakery")!;
      const result = runPipeline(bakery.text, { ok: false, error: "offline" });
      const deadlineItem = result.checklist.find(
        (i) => i.decision === "deadline",
      );
      expect(deadlineItem?.status).not.toBe("missing");
      expect(deadlineItem?.status).toBe("unclear");
      expect(deadlineItem?.points.map((p) => p.value)).toContain("on 15 Jan");
      // Rules-only mode still asks the standard questions.
      expect(result.questions.length).toBeGreaterThanOrEqual(5);
    },
  );

  it("completes reply round-trip (v1 -> v2 diff) and label overrides on bakery example", () => {
    const bakery = EXAMPLES.find((e) => e.id === "bakery")!;
    const v1 = runPipeline(bakery.text, {
      ok: true,
      points: PLAUSIBLE_AI_BY_EXAMPLE.bakery,
    });

    const v2 = applyClientReply({
      request: bakery.text,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: "1b 2b 3a 4b",
      aiAvailable: true,
    });

    expect(v2.parseResult.answers.length).toBe(4);
    expect(v2.parseResult.unresolved).toHaveLength(0);
    const changedKeys = getChangedBriefLineKeys(v1.brief, v2.brief);
    expect(changedKeys.size).toBeGreaterThan(0);

    const overridden = applyLabelOverrides(v1.verified.points, {
      p2: { label: "confirmed", reason: "client shared Figma link" },
    });
    const stylePoint = overridden.find((p) => p.id === "p2");
    expect(stylePoint?.label).toBe("confirmed");
    expect(stylePoint?.overridden).toBe(true);
  });
});
