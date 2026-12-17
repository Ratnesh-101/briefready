import { describe, it, expect } from "vitest";
import { applyBriefEdits } from "./briefEdits";
import { buildChecklist } from "./checklist";
import {
  buildBrief,
  briefToPlainText,
  briefToMarkdown,
  isFreelancerRequestPoint,
  projectWording,
  toThirdPersonWording,
} from "./brief";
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

  it("normalizes derived point text to third person while preserving quotes, reply notes, user edits, and keys", () => {
    expect(
      toThirdPersonWording('emails me about "my domain" and your rates for our US office'),
    ).toBe('emails the client about "my domain" and the freelancer\'s rates for the client\'s US office');
    expect(projectWording("website for my bakery")).toBe("website for a bakery");
    expect(projectWording("website for our online store")).toBe("website for an online store");
    expect(projectWording('website for "my bakery"')).toBe('website for "my bakery"');

    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "deliverable",
        value: "website to promote my new business",
        label: "confirmed",
      }),
      makePoint({
        id: "p2",
        decision: "deadline",
        value: "before we launch",
        label: "confirmed",
      }),
      makePoint({
        id: "p3",
        decision: "hosting_domain",
        value: "moving it to my domain",
        label: "confirmed",
      }),
      makePoint({
        id: "p4",
        decision: "features",
        value: "contact form that emails me inquiries",
        label: "confirmed",
      }),
      makePoint({
        id: "p5",
        decision: "other",
        value: "communicates our brand and works with our team",
        label: "confirmed",
      }),
      makePoint({
        id: "p6",
        decision: "budget",
        value: "our cap is $800",
        label: "confirmed",
      }),
      makePoint({
        id: "p7",
        decision: "features",
        value: "you manage our hosting",
        label: "unclear",
        subLabel: "excluded",
      }),
      makePoint({
        id: "reply-note-1",
        decision: "other",
        value: "Client said: \"use my domain\"",
        label: "confirmed",
      }),
    ];

    const checklist = buildChecklist(points, true, false);
    const brief = buildBrief(points, checklist);
    const byHeading = new Map(brief.sections.map((s) => [s.heading, s]));

    expect(byHeading.get("Project")?.lines).toEqual([
      "website to promote a new business",
    ]);
    expect(byHeading.get("Project")?.keys).toEqual(["deliverable:p1"]);

    expect(byHeading.get("Timeline")?.lines).toEqual(["before the client launch"]);
    expect(byHeading.get("Timeline")?.keys).toEqual(["deadline:p2"]);

    expect(byHeading.get("Confirmed requirements")?.lines).toEqual([
      "moving it to the client's domain",
      "contact form that emails the client inquiries",
      "communicates the client's brand and works with the client's team",
      'Client said: "use my domain"',
    ]);
    expect(byHeading.get("Confirmed requirements")?.keys).toEqual([
      "hosting_domain:p3",
      "features:p4",
      "other:p5",
      "other:reply-note-1",
    ]);

    expect(byHeading.get("Budget and revisions")?.lines).toEqual([
      "Budget: the client's cap is $800",
    ]);
    expect(byHeading.get("Out of scope")?.lines).toEqual([
      "Not included: the freelancer manage the client's hosting",
    ]);
    expect(byHeading.get("Deliverables checklist")?.lines).toContain(
      "[x] Hosting and domain: moving it to the client's domain",
    );

    const edited = applyBriefEdits(brief, {
      "features:p4": "I want the form emailed to me directly",
    });
    const editedReq = edited.sections.find(
      (s) => s.heading === "Confirmed requirements",
    );
    expect(editedReq?.lines[1]).toBe("I want the form emailed to me directly");
  });

  it("omits freelancer-request points from brief sections while keeping genuine client open questions", () => {
    const askedOfYouPoint = makePoint({
      id: "p-stack",
      decision: "other",
      value: "stack",
      quotes: ["Stack is your choice"],
      label: "unclear",
      reason: "asked of you, not a requirement",
    });
    const directApproachPoint = makePoint({
      id: "p-approach",
      decision: "other",
      value: "approach and timeline",
      quotes: ["Let me know your approach and timeline."],
      label: "unclear",
    });
    const genuineOpenBudget = makePoint({
      id: "p-budget",
      decision: "budget",
      value: "budget",
      quotes: ["I'm open to your input on budget and design."],
      label: "unclear",
      reason: "no amount given",
    });

    expect(isFreelancerRequestPoint(askedOfYouPoint)).toBe(true);
    expect(isFreelancerRequestPoint(directApproachPoint)).toBe(true);
    expect(isFreelancerRequestPoint(genuineOpenBudget)).toBe(false);

    const points = [askedOfYouPoint, directApproachPoint, genuineOpenBudget];
    const checklist = buildChecklist(points, true, false);
    const brief = buildBrief(points, checklist);

    const openQuestions = brief.sections.find(
      (s) => s.heading === "Open questions",
    );
    expect(openQuestions?.lines).toEqual([
      'Budget: "I\'m open to your input on budget and design." (no amount given)',
    ]);
    expect(openQuestions?.keys).toEqual(["budget:p-budget"]);
  });

  it("drops an empty Budget line when a valued Budget point exists", () => {
    const emptyBudget = makePoint({
      id: "p-budget-empty",
      decision: "budget",
      value: "   ",
      label: "confirmed",
    });
    const valuedBudget: VerifiedPoint & { fromReply?: boolean } = {
      ...makePoint({
        id: "reply-budget",
        decision: "budget",
        value: "₹10–20k",
        label: "confirmed",
      }),
      fromReply: true,
    };
    const points = [emptyBudget, valuedBudget];
    const checklist = buildChecklist(points, true, false);
    const brief = buildBrief(points, checklist);

    const budgetLines =
      brief.sections.find((s) => s.heading === "Budget and revisions")?.lines ?? [];
    expect(budgetLines).toEqual(["Budget: ₹10–20k"]);
    expect(budgetLines).not.toContain("Budget:");
    const checklistLines =
      brief.sections.find((s) => s.heading === "Deliverables checklist")?.lines ?? [];
    expect(checklistLines).toContain("[x] Budget: ₹10–20k");
  });
});
