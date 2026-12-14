import { describe, expect, it } from "vitest";
import { runPipeline } from "./pipeline";

describe("rules-only Hinglish deadline and budget cues", () => {
  it.each(["Deliver the site kal tak", "Deliver the site parso tak"])(
    "shows %s as an Unclear deadline that needs confirmation",
    (request) => {
      const result = runPipeline(request, {
        ok: false,
        error: "AI request failed.",
      });
      const deadline = result.checklist.find((item) => item.decision === "deadline");
      expect(deadline?.status).toBe("unclear");
      expect(deadline?.points[0]?.reason).toContain("confirm");
      expect(deadline?.points[0]?.spans.length).toBeGreaterThan(0);
    },
  );

  it("shows 'budget zyada nahi' as an Unclear budget cue without inventing an amount", () => {
    const result = runPipeline("Build a website, budget zyada nahi", {
      ok: false,
      error: "AI request failed.",
    });
    const budget = result.checklist.find((item) => item.decision === "budget");
    expect(budget?.status).toBe("unclear");
    expect(budget?.points.map((point) => point.value)).toContain("budget zyada nahi");
    expect(budget?.points[0]?.spans.length).toBeGreaterThan(0);
  });
});
