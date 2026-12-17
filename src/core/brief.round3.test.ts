import { describe, expect, it } from "vitest";
import { buildBrief, isGreetingOrFillerPoint } from "./brief";
import { buildChecklist, type ChecklistItem } from "./checklist";
import type { Decision, Label, SubLabel, VerifiedPoint } from "./verifier";

function makePoint(
  overrides: Partial<VerifiedPoint> & {
    id: string;
    decision: Decision;
    value: string;
    label: Label;
    subLabel?: SubLabel;
    fromReply?: boolean;
  },
): VerifiedPoint & { fromReply?: boolean } {
  return {
    quotes: [overrides.value],
    spans: [{ start: 0, end: overrides.value.length }],
    snapped: false,
    ...overrides,
  };
}

describe("buildBrief round 3 fixes", () => {
  it("omits open questions for decisions already answered by a confirmed point or confirmed checklist row", () => {
    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "pages",
        value: "Pages 3-5",
        label: "confirmed",
      }),
      makePoint({
        id: "p2",
        decision: "pages",
        value: "maybe 4 pages",
        label: "unclear",
        subLabel: "hedged",
        quotes: ["maybe 4 pages"],
        reason: "hedged wording",
      }),
      makePoint({
        id: "p3",
        decision: "features",
        value: "menu",
        label: "confirmed",
      }),
      makePoint({
        id: "p4",
        decision: "features",
        value: "order cakes",
        label: "unclear",
        quotes: ["order cakes"],
        reason: "unclear flow",
      }),
    ];

    const checklist = buildChecklist(points, true, false);
    const brief = buildBrief(points, checklist);
    const openQuestions =
      brief.sections.find((s) => s.heading === "Open questions")?.lines ?? [];

    expect(openQuestions.some((line) => line.startsWith("Pages / size:"))).toBe(
      false,
    );
    expect(openQuestions).toEqual([
      'Features (e.g. orders, payments): "order cakes" (unclear flow)',
    ]);

    // Also skips when only the checklist row is marked confirmed.
    const checklistOnlyConfirmed: ChecklistItem[] = checklist.map((item) =>
      item.decision === "pages" ? { ...item, status: "confirmed" } : item,
    );
    const briefFromChecklist = buildBrief(
      [points[1]!],
      checklistOnlyConfirmed,
    );
    const openFromChecklist =
      briefFromChecklist.sections.find((s) => s.heading === "Open questions")
        ?.lines ?? [];
    expect(openFromChecklist).toEqual([]);
  });

  it("deduplicates repeated lines and repeated hedged quotes within a section", () => {
    const points: VerifiedPoint[] = [
      makePoint({
        id: "r1",
        decision: "features",
        value: "Contact form",
        label: "confirmed",
      }),
      makePoint({
        id: "r2",
        decision: "features",
        value: "  contact   form ",
        label: "confirmed",
      }),
      makePoint({
        id: "h1",
        decision: "features",
        value: "blog",
        label: "unclear",
        subLabel: "hedged",
        quotes: ["Maybe a blog later"],
        reason: "hedged wording",
      }),
      makePoint({
        id: "h2",
        decision: "scope",
        value: "blog section",
        label: "unclear",
        subLabel: "hedged",
        quotes: ["maybe a  blog later"],
        reason: "hedged",
      }),
      makePoint({
        id: "u1",
        decision: "budget",
        value: "flexible",
        label: "unclear",
        quotes: ["Budget is flexible"],
        reason: "no amount given",
      }),
      makePoint({
        id: "u2",
        decision: "budget",
        value: "flexible",
        label: "unclear",
        quotes: ["Budget is flexible"],
        reason: "no amount given",
      }),
    ];

    const checklist = buildChecklist(points, true, false);
    const brief = buildBrief(points, checklist);

    const reqSection = brief.sections.find(
      (s) => s.heading === "Confirmed requirements",
    );
    expect(reqSection?.lines).toEqual(["Contact form"]);
    expect(reqSection?.keys).toEqual(["features:r1"]);

    const openSection = brief.sections.find(
      (s) => s.heading === "Open questions",
    );
    expect(openSection?.lines).toEqual([
      'Features (e.g. orders, payments): "Maybe a blog later" (hedged wording)',
      'Budget: "Budget is flexible" (no amount given)',
    ]);
    expect(openSection?.keys).toEqual(["features:h1", "budget:u1"]);
  });

  it("drops lone greeting and filler clauses from requirements, checklist, and open questions", () => {
    const greetings = ["Bhai", "Hi", "Hello", "Hey", "Namaste", "Sir", "Ji"];
    const greetingPoints: VerifiedPoint[] = [
      ...greetings.map((word, index) =>
        makePoint({
          id: `g-${index}`,
          decision: "other",
          value: word,
          label: "confirmed",
        }),
      ),
      makePoint({
        id: "g-combo",
        decision: "features",
        value: "Hi sir,",
        label: "confirmed",
      }),
      makePoint({
        id: "g-unclear",
        decision: "other",
        value: "Namaste ji!",
        label: "unclear",
        reason: "unclear",
      }),
      makePoint({
        id: "real-req",
        decision: "features",
        value: "contact form",
        label: "confirmed",
      }),
    ];

    for (const p of greetingPoints.slice(0, -1)) {
      expect(isGreetingOrFillerPoint(p)).toBe(true);
    }
    expect(isGreetingOrFillerPoint(greetingPoints.at(-1)!)).toBe(false);

    const checklist = buildChecklist(greetingPoints, true, false);
    const brief = buildBrief(greetingPoints, checklist);

    const reqLines =
      brief.sections.find((s) => s.heading === "Confirmed requirements")
        ?.lines ?? [];
    expect(reqLines).toEqual(["contact form"]);

    const checklistLines =
      brief.sections.find((s) => s.heading === "Deliverables checklist")
        ?.lines ?? [];
    expect(checklistLines).toContain(
      "[x] Features (e.g. orders, payments): contact form",
    );

    const openLines =
      brief.sections.find((s) => s.heading === "Open questions")?.lines ?? [];
    expect(openLines).toEqual([]);
  });
});
