import { describe, expect, it } from "vitest";
import freshRequests from "../../eval/r3/fresh-requests.json";
import stimuli from "../../eval/stimuli.json";
import {
  PROJECT_KIND_LABELS,
  normalizeProjectKind,
  projectKindOf,
  type ProjectKind,
} from "./projectKind";

describe("PROJECT_KIND_LABELS and normalizeProjectKind", () => {
  it("exposes labels for all four project kinds", () => {
    const kinds: ProjectKind[] = [
      "website",
      "web_app",
      "mobile_app",
      "design_branding",
    ];
    for (const kind of kinds) {
      expect(PROJECT_KIND_LABELS[kind]).toBeTruthy();
    }
  });

  it("normalises legacy 'branding' and eval 'design' to 'design_branding'", () => {
    expect(normalizeProjectKind("branding")).toBe("design_branding");
    expect(normalizeProjectKind("design")).toBe("design_branding");
    expect(normalizeProjectKind("design_branding")).toBe("design_branding");
    expect(normalizeProjectKind(" Branding ")).toBe("design_branding");
    expect(normalizeProjectKind("website")).toBe("website");
    expect(normalizeProjectKind("web_app")).toBe("web_app");
    expect(normalizeProjectKind("mobile_app")).toBe("mobile_app");
    expect(normalizeProjectKind("unknown")).toBeNull();
    expect(normalizeProjectKind("")).toBeNull();
    expect(normalizeProjectKind(null)).toBeNull();
    expect(normalizeProjectKind(42)).toBeNull();
  });
});

describe("projectKindOf", () => {
  it("matches >= 18/20 Study D stimuli and gets key benchmark requests right", () => {
    expect(stimuli).toHaveLength(20);

    let matches = 0;
    const byId = new Map<string, ProjectKind>();

    for (const entry of stimuli) {
      const expected = normalizeProjectKind(entry.project_type);
      expect(expected).not.toBeNull();
      const actual = projectKindOf(entry.request);
      byId.set(entry.id, actual);
      if (actual === expected) {
        matches += 1;
      }
    }

    expect(matches).toBeGreaterThanOrEqual(18);
    expect(byId.get("R07")).toBe("web_app");
    expect(byId.get("R11")).toBe("website");
    expect(byId.get("R19")).toBe("website");
    expect(byId.get("R12")).toBe("mobile_app");
    expect(byId.get("R13")).toBe("mobile_app");
    expect(byId.get("R14")).toBe("mobile_app");
    expect(byId.get("R15")).toBe("design_branding");
    expect(byId.get("R16")).toBe("design_branding");
    expect(byId.get("R20")).toBe("design_branding");
  });

  it("keeps websites with a logo or admin panel as website unless strong backend architecture signals appear", () => {
    expect(
      projectKindOf("Need a website for my bakery with a logo and an admin panel"),
    ).toBe("website");
    expect(
      projectKindOf("Need an e-commerce website with auth, database, and checkout"),
    ).toBe("website");
    expect(
      projectKindOf("Need a SaaS website with REST APIs, auth, and database design"),
    ).toBe("web_app");
    expect(
      projectKindOf("We need a website, no database or auth needed"),
    ).toBe("website");
    expect(
      projectKindOf("Already have a website, just need a logo and brand identity"),
    ).toBe("design_branding");
  });

  it("does not classify a requested site by apps or portals mentioned as alternatives (F03, F05)", () => {
    const f03 = freshRequests.find((entry) => entry.id === "F03");
    const f05 = freshRequests.find((entry) => entry.id === "F05");
    expect(f03).toBeDefined();
    expect(f05).toBeDefined();
    expect(projectKindOf(f03!.request)).toBe("website");
    expect(projectKindOf(f05!.request)).toBe("website");
  });
});
