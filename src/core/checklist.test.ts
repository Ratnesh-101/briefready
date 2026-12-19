import { describe, it, expect } from "vitest";
import { CHECKLIST_DECISIONS, buildChecklist, missingDecisionItems } from "./checklist";
import type { ProjectKind } from "./projectKind";
import { getProjectTemplate } from "./projectTemplates";
import type { Decision, Label, SubLabel, VerifiedPoint } from "./verifier";

function makePoint(
  overrides: Partial<VerifiedPoint> & {
    decision: Decision;
    value: string;
    label: Label;
    subLabel?: SubLabel;
  },
): VerifiedPoint {
  return {
    id: "p1",
    quotes: [overrides.value],
    spans: [{ start: 0, end: overrides.value.length }],
    snapped: false,
    ...overrides,
  };
}

describe("CHECKLIST_DECISIONS", () => {
  it("lists the 10 fixed website decisions in order", () => {
    expect(CHECKLIST_DECISIONS).toEqual([
      { decision: "pages", title: "Pages / size" },
      { decision: "features", title: "Features (e.g. orders, payments)" },
      { decision: "deadline", title: "Deadline" },
      { decision: "budget", title: "Budget" },
      { decision: "content_provider", title: "Who provides the content" },
      { decision: "revisions", title: "Rounds of revisions" },
      { decision: "hosting_domain", title: "Hosting and domain" },
      { decision: "maintenance", title: "Maintenance after launch" },
      { decision: "payment_terms", title: "Payment terms" },
      { decision: "design_style", title: "Design style" },
    ]);
  });
});

describe("buildChecklist", () => {
  it("marks empty decisions as missing when AI is available", () => {
    const checklist = buildChecklist([], true, false);
    expect(checklist).toHaveLength(10);
    expect(checklist.every((item) => item.status === "missing")).toBe(true);
    expect(checklist.every((item) => item.points.length === 0)).toBe(true);
  });

  it("marks confirmed, mixed confirmed+unclear, and excluded-only decisions accurately", () => {
    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "deadline",
        value: "15 Jan",
        label: "confirmed",
      }),
      // A confirmed feature confirms the row; an individual open feature remains a question.
      makePoint({
        id: "p2",
        decision: "features",
        value: "menu",
        label: "confirmed",
      }),
      makePoint({
        id: "p3",
        decision: "features",
        value: "blog",
        label: "unclear",
        subLabel: "hedged",
      }),
      // An excluded point alone does not confirm a decision.
      makePoint({
        id: "p4",
        decision: "hosting_domain",
        value: "hosting",
        label: "confirmed",
        subLabel: "excluded",
      }),
      makePoint({
        id: "p5",
        decision: "budget",
        value: "flexible",
        label: "unclear",
        reason: "no amount given",
      }),
    ];

    const checklist = buildChecklist(points, true, false);
    const byDecision = new Map(checklist.map((item) => [item.decision, item]));

    expect(byDecision.get("deadline")?.status).toBe("confirmed");
    expect(byDecision.get("features")?.status).toBe("confirmed");
    expect(byDecision.get("features")?.points).toHaveLength(2);
    expect(byDecision.get("hosting_domain")?.status).toBe("unclear");
    expect(byDecision.get("budget")?.status).toBe("unclear");
    expect(byDecision.get("pages")?.status).toBe("missing");
  });

  it("confirms features when the only open items have vague wording, not other decisions", () => {
    const vague = { label: "unclear" as const, reason: "vague wording" };
    const checklist = buildChecklist(
      [
        makePoint({ id: "p1", decision: "features", value: "contact forms", label: "confirmed" }),
        makePoint({ id: "p2", decision: "features", value: "easy CMS", ...vague }),
        makePoint({ id: "p3", decision: "content_provider", value: "we send photos", label: "confirmed" }),
        makePoint({ id: "p4", decision: "content_provider", value: "nice text", ...vague }),
      ],
      true,
      false,
    );
    const byDecision = new Map(checklist.map((item) => [item.decision, item]));
    expect(byDecision.get("features")?.status).toBe("confirmed");
    expect(byDecision.get("features")?.points).toHaveLength(2);
    expect(byDecision.get("content_provider")?.status).toBe("unclear");
  });

  it("confirms the Features row when an individual item is AI-marked unclear", () => {
    const checklist = buildChecklist(
      [
        makePoint({ id: "p1", decision: "features", value: "menu", label: "confirmed" }),
        makePoint({ id: "p2", decision: "features", value: "easy CMS", label: "unclear", reason: "vague wording" }),
        makePoint({ id: "p3", decision: "features", value: "order cakes", label: "unclear" }),
      ],
      true,
      false,
    );
    expect(checklist.find((i) => i.decision === "features")?.status).toBe("confirmed");
  });

  it("confirms the Features row when an individual item is open, but keeps it open for a whole-set hedge", () => {
    const individual = buildChecklist(
      [
        makePoint({ id: "f1", decision: "features", value: "menu", label: "confirmed" }),
        makePoint({ id: "f2", decision: "features", value: "blog", label: "unclear", subLabel: "hedged" }),
      ],
      true,
      false,
    ).find((item) => item.decision === "features");
    const wholeSet = buildChecklist(
      [
        makePoint({ id: "f1", decision: "features", value: "menu", label: "confirmed" }),
        makePoint({ id: "f2", decision: "features", value: "core features aren't fixed", label: "unclear", quotes: ["core features aren't fixed"] }),
      ],
      true,
      false,
    ).find((item) => item.decision === "features");

    expect(individual?.status).toBe("confirmed");
    expect(wholeSet?.status).toBe("unclear");
  });

  it("does not let an ungrounded sibling value drag down a confirmed row", () => {
    const checklist = buildChecklist(
      [
        makePoint({ id: "p1", decision: "pages", value: "4 pages", label: "confirmed" }),
        makePoint({
          id: "p2",
          decision: "pages",
          value: "four pages with checkout",
          label: "unclear",
          reason: "value goes beyond the quote",
        }),
      ],
      true,
      false,
    );
    expect(checklist.find((item) => item.decision === "pages")?.status).toBe("confirmed");
  });

  it("treats confirmed + excluded points together as confirmed", () => {
    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "features",
        value: "menu",
        label: "confirmed",
      }),
      makePoint({
        id: "p2",
        decision: "features",
        value: "chat",
        label: "confirmed",
        subLabel: "excluded",
      }),
    ];

    const checklist = buildChecklist(points, true, false);
    const features = checklist.find((item) => item.decision === "features");
    expect(features?.status).toBe("confirmed");
  });

  it("marks everything not_checked when aiAvailable is false and no rule deadline", () => {
    const checklist = buildChecklist([], false, false);
    expect(checklist.every((item) => item.status === "not_checked")).toBe(true);
  });

  it("keeps deadline checked when aiAvailable is false and ruleFoundDeadline is true", () => {
    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "deadline",
        value: "15 Jan",
        label: "confirmed",
      }),
    ];

    const checklist = buildChecklist(points, false, true);
    const byDecision = new Map(checklist.map((item) => [item.decision, item]));

    expect(byDecision.get("deadline")?.status).toBe("confirmed");
    expect(byDecision.get("deadline")?.points).toHaveLength(1);

    for (const item of checklist) {
      if (item.decision !== "deadline") {
        expect(item.status).toBe("not_checked");
      }
    }
  });

  it("marks deadline unclear with matched date evidence when aiAvailable is false and no AI points exist", () => {
    const checklist = buildChecklist([], false, true, [
      { text: "15 Jan", span: { start: 10, end: 16 } },
    ]);
    const deadline = checklist.find((item) => item.decision === "deadline");
    expect(deadline?.status).toBe("unclear");
    expect(deadline?.points).toHaveLength(1);
    expect(deadline?.points[0]?.value).toBe("15 Jan");
  });

  it("sources template checklist titles per ProjectKind and marks out-of-template items notApplicable", () => {
    const kinds: ProjectKind[] = [
      "website",
      "web_app",
      "mobile_app",
      "design_branding",
    ];
    const signatures = kinds.map((kind) =>
      getProjectTemplate(kind)
        .checklistDecisions.map((d) => `${d.decision}:${d.title}`)
        .join("|"),
    );
    expect(new Set(signatures).size).toBe(4);

    for (const kind of ["web_app", "mobile_app", "design_branding"] as const) {
      const checklist = buildChecklist([], true, false, [], kind);
      const byDecision = new Map(checklist.map((item) => [item.decision, item]));

      expect(byDecision.get("pages")?.notApplicable).toBe(true);
      expect(byDecision.get("features")?.notApplicable).toBe(true);
      expect(byDecision.get("hosting_domain")?.notApplicable).toBe(true);
      expect(byDecision.get("scope")?.notApplicable).toBeUndefined();
      expect(byDecision.get("platform")?.notApplicable).toBeUndefined();

      if (kind === "design_branding") {
        expect(
          checklist.filter((item) => item.notApplicable !== true),
        ).toHaveLength(9);
        expect(byDecision.get("concept_count")?.title).toBe(
          "Number of initial concepts",
        );
        expect(byDecision.get("usage_rights")?.title).toBe(
          "Usage rights & source files",
        );
        expect(byDecision.get("maintenance")?.notApplicable).toBe(true);
      } else {
        expect(byDecision.get("maintenance")?.notApplicable).toBeUndefined();
      }

      const missingDecisions = missingDecisionItems(checklist, true).map(
        (item) => item.decision,
      );
      expect(missingDecisions).not.toContain("pages");
      expect(missingDecisions).not.toContain("features");
      expect(missingDecisions).not.toContain("hosting_domain");
    }
  });
});
