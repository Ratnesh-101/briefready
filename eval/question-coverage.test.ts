import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { projectKindOf } from "../src/core/projectKind";
import { getProjectTemplate } from "../src/core/projectTemplates";
import { runPipeline, type AiInput } from "../src/pipeline";
import type { AiPoint } from "../src/core/verifier";

type StoredRun = {
  id: string;
  message: string;
  ok: boolean;
  rawAiPoints: AiPoint[];
};

const storedRuns = (
  JSON.parse(
    readFileSync(new URL("./study-d-live-raw.json", import.meta.url), "utf8"),
  ) as { runs: StoredRun[] }
).runs;

describe("Study D open-decision question coverage", () => {
  it("asks about every applicable Missing or Unclear decision (directly or with a project-type scope question)", () => {
    const uncovered: string[] = [];
    let openApplicable = 0;
    let coveredApplicable = 0;

    for (const run of storedRuns) {
      const ai: AiInput = run.ok
        ? { ok: true, points: run.rawAiPoints }
        : { ok: false, error: "stored analysis failed" };
      const kind = projectKindOf(run.message);
      const result = runPipeline(run.message, ai, kind);
      const questionDecisions = new Set(
        result.questions.map((question) => question.decision),
      );

      for (const item of result.checklist) {
        if (
          item.notApplicable ||
          (item.status !== "missing" && item.status !== "unclear")
        ) {
          continue;
        }
        openApplicable += 1;
        const direct = questionDecisions.has(item.decision);
        const coveredByGenericScope =
          kind !== "website" &&
          item.decision === "features" &&
          questionDecisions.has("scope");
        const coveredByExplicitBrandingFormats =
          kind === "design_branding" &&
          item.decision === "platform" &&
          result.checklist.some((checklistItem) =>
            checklistItem.points.some(
              (point) =>
                point.label === "confirmed" &&
                /\b(?:vector|raster|svg|eps|psd|pdf|png|jpe?g)\b/i.test(
                  point.value,
                ),
            ),
          );
        if (direct || coveredByGenericScope || coveredByExplicitBrandingFormats) {
          coveredApplicable += 1;
        } else {
          uncovered.push(`${run.id}/${kind}/${item.decision}/${item.status}`);
        }
      }
    }

    expect(uncovered, `Unasked open decisions: ${uncovered.join(", ")}`).toEqual(
      [],
    );
    expect(openApplicable).toBeGreaterThan(0);
    expect(coveredApplicable).toBe(openApplicable);
  }, 20_000);

  it("asks every template decision in rules-only mode, where AI decisions are not_checked", () => {
    for (const kind of ["website", "web_app", "mobile_app", "design_branding"] as const) {
      const result = runPipeline(
        "Build the project and make it ready to launch.",
        { ok: false, error: "offline" },
        kind,
      );
      const asked = result.questions.map((question) => question.decision);

      expect(asked, `${kind} rules-only questions`).toEqual(
        getProjectTemplate(kind).questionPriority,
      );
    }
  });
});
