import { describe, it, expect } from "vitest";
import { buildChecklist } from "./checklist";
import { buildBrief, briefToPlainText, briefToMarkdown } from "./brief";
import type { Decision, Label, SubLabel, VerifiedPoint } from "./verifier";

function makePoint(
  overrides: Partial<VerifiedPoint> & {
    id: string;
    decision: Decision;
    value: string;
    label: Label;
    subLabel?: SubLabel;
  },
): VerifiedPoint {
  return {
    quotes: [overrides.value],
    spans: [{ start: 0, end: overrides.value.length }],
    snapped: false,
    ...overrides,
  };
}

describe("buildBrief", () => {
  it("builds the bakery brief from verified points with all expected sections", () => {
    const bakeryPoints: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "deliverable",
        value: "website for my bakery",
        label: "confirmed",
      }),
      makePoint({
        id: "p2",
        decision: "design_style",
        value: "modern and simple",
        label: "unclear",
        reason: "vague style words",
      }),
      makePoint({
        id: "p3",
        decision: "features",
        value: "menu",
        label: "confirmed",
        quotes: ["our menu"],
      }),
      makePoint({
        id: "p4",
        decision: "features",
        value: "order cakes",
        label: "unclear",
        quotes: ["a way for people to order cakes"],
        reason: "unclear how customers should order",
      }),
      makePoint({
        id: "p5",
        decision: "features",
        value: "blog",
        label: "unclear",
        subLabel: "hedged",
        quotes: ["Maybe a blog later"],
        reason: "hedged wording",
      }),
      makePoint({
        id: "p6",
        decision: "platform",
        value: "mobile app",
        label: "confirmed",
        subLabel: "excluded",
      }),
      makePoint({
        id: "p7",
        decision: "deadline",
        value: "15 Jan",
        label: "confirmed",
      }),
      makePoint({
        id: "p8",
        decision: "budget",
        value: "flexible",
        label: "unclear",
        quotes: ["Budget is flexible"],
        reason: "no amount given",
      }),
    ];

    const checklist = buildChecklist(bakeryPoints, true, false);
    const brief = buildBrief(bakeryPoints, checklist);

    expect(brief.sections.map((s) => s.heading)).toEqual([
      "Project",
      "Timeline",
      "Confirmed requirements",
      "Out of scope",
      "Deliverables checklist",
      "Open questions",
      "Your terms",
    ]);

    const byHeading = new Map(
      brief.sections.map((section) => [section.heading, section.lines]),
    );

    expect(byHeading.get("Project")).toEqual([
      "website for a bakery",
    ]);
    expect(byHeading.get("Timeline")).toEqual(["15 Jan"]);
    expect(byHeading.get("Confirmed requirements")).toEqual(["menu"]);
    expect(byHeading.get("Out of scope")).toEqual([
      "Not included: mobile app",
    ]);
    expect(byHeading.get("Deliverables checklist")).toEqual([
      "[ ] Pages / size: To be confirmed",
      "[x] Features (e.g. orders, payments): menu",
      "[ ] Budget: To be confirmed",
      "[ ] Who provides the content: To be confirmed",
      "[ ] Rounds of revisions: To be confirmed",
      "[ ] Hosting and domain: To be confirmed",
      "[ ] Maintenance after launch: To be confirmed",
      "[ ] Payment terms: To be confirmed",
      "[ ] Design style: To be confirmed",
    ]);
    expect(byHeading.get("Open questions")).toEqual([
      'Design style: "modern and simple" (vague style words)',
      'Features (e.g. orders, payments): "a way for people to order cakes" (unclear how customers should order)',
      'Features (e.g. orders, payments): "Maybe a blog later" (hedged wording)',
      'Budget: "Budget is flexible" (no amount given)',
    ]);
    expect(byHeading.get("Your terms")).toEqual([
      "Payment terms: add to your quote",
      "Maintenance: add to your quote",
    ]);

    // Ensure every output line contains only verified values, quotes, reasons, or fixed wording.
    const plain = briefToPlainText(brief);
    expect(plain).not.toContain("undefined");
    expect(plain).toContain("website for a bakery");
    expect(plain).toContain("Not included: mobile app");
    expect(plain).not.toContain("Your terms");
    expect(plain).not.toContain("Payment terms: add to your quote");
  });

  it("uses 'To be confirmed' for missing items and omits 'Out of scope' when none are excluded", () => {
    const checklist = buildChecklist([], true, false);
    const brief = buildBrief([], checklist);

    expect(brief.sections.map((s) => s.heading)).toEqual([
      "Project",
      "Timeline",
      "Confirmed requirements",
      "Deliverables checklist",
      "Open questions",
      "Your terms",
    ]);

    const byHeading = new Map(
      brief.sections.map((section) => [section.heading, section.lines]),
    );

    expect(byHeading.get("Project")).toEqual(["Project: To be confirmed"]);
    expect(byHeading.get("Timeline")).toEqual(["To be confirmed"]);
    expect(byHeading.get("Confirmed requirements")).toEqual([
      "To be confirmed",
    ]);
    expect(
      byHeading
        .get("Deliverables checklist")
        ?.every((line) => line.endsWith(": To be confirmed")),
    ).toBe(true);
    expect(byHeading.get("Open questions")).toEqual([]);
  });

  it("uses 'Not checked' for not_checked checklist items when AI is unavailable", () => {
    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "deadline",
        value: "15 Jan",
        label: "confirmed",
      }),
    ];
    const checklist = buildChecklist(points, false, true);
    const brief = buildBrief(points, checklist);

    const checklistLines =
      brief.sections.find((s) => s.heading === "Deliverables checklist")
        ?.lines ?? [];

    // The deadline is shown under Timeline, not as a ticked checklist item.
    expect(checklistLines).not.toContain("[x] Deadline: 15 Jan");
    expect(checklistLines).toContain("[ ] Pages / size: Not checked");
    expect(checklistLines).toContain("[ ] Budget: Not checked");
  });

  it("falls back to subLabel ('hedged' or 'conflict') when an unclear point has no reason", () => {
    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "deadline",
        value: "Friday",
        label: "unclear",
        subLabel: "conflict",
        quotes: ["by Friday"],
      }),
    ];
    const checklist = buildChecklist(points, true, false);
    const brief = buildBrief(points, checklist);

    const openQuestions =
      brief.sections.find((s) => s.heading === "Open questions")?.lines ?? [];
    expect(openQuestions).toEqual(['Deadline: "by Friday" (conflict)']);
  });
});

describe("briefToMarkdown and briefToPlainText", () => {
  it("formats markdown headings with ## and list items with - including checklist boxes", () => {
    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "deliverable",
        value: "bakery site",
        label: "confirmed",
      }),
      makePoint({
        id: "p2",
        decision: "deadline",
        value: "15 Jan",
        label: "confirmed",
      }),
    ];
    const checklist = buildChecklist(points, true, false);
    const brief = buildBrief(points, checklist);

    const md = briefToMarkdown(brief);
    expect(md).toContain("## Project\n- bakery site");
    expect(md).toContain("## Timeline\n- 15 Jan");
    expect(md).not.toContain("- [x] Deadline: 15 Jan");
    expect(md).toContain("- [ ] Pages / size: To be confirmed");
    expect(md).not.toContain("Your terms");

    const plain = briefToPlainText(brief);
    expect(plain).toContain("Project\nbakery site");
    expect(plain).toContain("Timeline\n15 Jan");
    expect(plain).not.toContain("## ");
  });

  it("omits private reminders for payment and maintenance already answered", () => {
    const points: VerifiedPoint[] = [
      makePoint({ id: "pay", decision: "payment_terms", value: "50% advance", label: "confirmed" }),
      makePoint({ id: "support", decision: "maintenance", value: "No support needed", label: "confirmed" }),
    ];
    const brief = buildBrief(points, buildChecklist(points, true, false));
    expect(brief.sections.some((section) => section.heading === "Your terms")).toBe(false);
    expect(briefToPlainText(brief)).not.toContain("add to your quote");
  });

  it("does not add a maintenance quote reminder for design_branding projects", () => {
    const points: VerifiedPoint[] = [
      makePoint({ id: "logo", decision: "deliverable", value: "logo design", label: "confirmed" }),
    ];
    const checklist = buildChecklist(points, true, false, [], "design_branding");
    const brief = buildBrief(points, checklist, "design_branding");
    expect(checklist.find((item) => item.decision === "maintenance")?.notApplicable).toBe(true);
    expect(brief.sections.some((section) => section.heading === "Your terms" &&
      section.lines.some((line) => line.startsWith("Maintenance:")))).toBe(false);
  });

  it("uses template checklist titles and preserves decision:pointId and checklist:decision keys for non-website kinds", () => {
    const replyScope: VerifiedPoint & { fromReply?: boolean } = {
      ...makePoint({
        id: "reply-scope",
        decision: "scope",
        value: "Core modules plus admin panel",
        label: "confirmed",
      }),
      fromReply: true,
    };
    const unclearPlatform = makePoint({
      id: "p2",
      decision: "platform",
      value: "mobile support",
      label: "unclear",
      reason: "depends on budget",
    });
    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "deliverable",
        value: "CRM web app",
        label: "confirmed",
      }),
      replyScope,
      unclearPlatform,
    ];

    const checklist = buildChecklist(points, true, false, [], "web_app");
    const brief = buildBrief(points, checklist, "web_app");

    const reqSection = brief.sections.find(
      (s) => s.heading === "Confirmed requirements",
    );
    expect(reqSection?.lines).toEqual(["Scope: core modules plus admin panel"]);
    expect(reqSection?.keys).toEqual(["scope:reply-scope"]);

    const checklistSection = brief.sections.find(
      (s) => s.heading === "Deliverables checklist",
    );
    expect(checklistSection?.lines).toContain(
      "[x] Modules & workflows: core modules plus admin panel",
    );
    expect(checklistSection?.lines.some((l) => l.includes("Pages / size"))).toBe(false);
    expect(checklistSection?.keys).toContain("checklist:scope");
    expect(checklistSection?.keys).toContain("checklist:platform");

    const openSection = brief.sections.find((s) => s.heading === "Open questions");
    expect(openSection?.lines).toEqual([
      'Browsers & devices: "mobile support" (depends on budget)',
    ]);
    expect(openSection?.keys).toEqual(["platform:p2"]);
  });
});
