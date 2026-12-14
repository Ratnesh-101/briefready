import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SpreadPanel } from "./components/SpreadPanel";
import { estimateSpread, PRESETS } from "./core/spread";

describe("R3 open findings reproductions", () => {
  it.fails("R3-BUG-open-4: SpreadPanel does not compute or display rupee fee estimate for non-website projects", () => {
    const spread = estimateSpread(
      { pages: null, orders: null, contentBy: null, hosting: null },
      PRESETS.mid,
    );
    const html = renderToStaticMarkup(
      createElement(SpreadPanel, {
        mode: "mid",
        rates: PRESETS.mid,
        spread,
        clientBudgetMax: null,
        budgetWarning: null,
        projectKind: "mobile_app",
        onSelectPreset: () => {},
        onChangeRates: () => {},
      }),
    );

    expect(html).not.toContain("Fee (your estimate)");
    expect(html).not.toMatch(/₹[\d,]+/);
  });

  it.fails("R3-BUG-open-5: README, SUBMISSION, and ARCHITECTURE docs match current brief sections, tour label, and cue/question counts", () => {
    const readme = readFileSync(
      new URL("../README.md", import.meta.url),
      "utf8",
    );
    const submission = readFileSync(
      new URL("../docs/SUBMISSION.md", import.meta.url),
      "utf8",
    );
    const architecture = readFileSync(
      new URL("../docs/ARCHITECTURE.md", import.meta.url),
      "utf8",
    );

    expect(readme).toContain("Budget and revisions");
    expect(submission).toContain("Budget and revisions");
    expect(submission).not.toContain("Watch a 60-second demo");
    expect(architecture).toContain("Budget and revisions");
    expect(architecture).not.toContain("44 cues");
    expect(architecture).not.toContain("max=6");
  });

  it.fails("R3-BUG-open-6: Study D raw JSON and results markdown do not emit the always-true 9/9 covered metric", () => {
    const rawJson = JSON.parse(
      readFileSync(
        new URL("../eval/study-d-live-raw.json", import.meta.url),
        "utf8",
      ),
    ) as { perRunTotals: Record<string, unknown>[] };
    const resultsMd = readFileSync(
      new URL("../eval/study-d-results.md", import.meta.url),
      "utf8",
    );

    expect("decisionsCovered" in (rawJson.perRunTotals[0] ?? {})).toBe(false);
    expect(resultsMd).not.toContain("Decisions Covered (of 9)");
  });
});
