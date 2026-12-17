import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildBrief } from "../../core/brief";
import { buildChecklist } from "../../core/checklist";
import {
  formatQuestionsMessage,
  isReorderedFrom,
  type Question,
} from "../../core/questions";
import type { VerifiedPoint } from "../../core/verifier";
import { displayQuestionList, runPipeline } from "../../pipeline";
import { QuestionsView } from "../QuestionsView";
import { ResultsHeading } from "./ResultsHeading";
import { SummaryStrip } from "./SummaryStrip";

function excluded(id: string, decision: VerifiedPoint["decision"], value: string): VerifiedPoint {
  return {
    id,
    decision,
    value,
    label: "confirmed",
    subLabel: "excluded",
    quotes: ["No need for a mobile app."],
    spans: [{ start: 0, end: 10 }],
    snapped: false,
  };
}

const q = (decision: Question["decision"], text: string): Question => ({
  decision,
  text,
  options: [
    { letter: "a", label: "A" },
    { letter: "b", label: "B" },
  ],
});

describe("final browser pass fixes", () => {
  it("lists one Out of scope line when two points exclude the same thing (bakery 'mobile app')", () => {
    const points = [
      excluded("p1", "platform", "mobile app"),
      excluded("p2", "deliverable", "Mobile app"),
    ];
    const brief = buildBrief(points, buildChecklist(points, true, false));
    const out = brief.sections.find((s) => s.heading === "Out of scope");
    expect(out?.lines).toEqual(["Not included: mobile app"]);
  });

  it("keeps the results heading clear of the sticky header when it is scrolled to the top", () => {
    const html = renderToStaticMarkup(createElement(ResultsHeading, { headingRef: null }));
    expect(html).toContain("results-heading");
    const css = readFileSync(new URL("../../styles/workspace.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.results-heading\s*\{[^}]*scroll-margin-top:/);
  });

  it("shows the standard questions in rules-only mode, even with a rate preset", () => {
    const result = runPipeline("Build a modern website quickly", { ok: false, error: "AI unavailable" });
    expect(result.questions.length).toBeGreaterThanOrEqual(5);
    expect(displayQuestionList(result, null, null)).toEqual(result.questions);
    expect(
      displayQuestionList(result, { days: { min: 1, max: 2 } } as never, {} as never),
    ).toEqual(result.questions);
  });

  it("does not say questions were skipped in the rules-only banner", () => {
    const html = renderToStaticMarkup(
      createElement(SummaryStrip, {
        title: "Brief",
        counts: { confirmed: 0, unclear: 0, excluded: 0, missing: 0, vague: 2 },
        questionCount: 6,
        briefVersion: "v1",
        aiAvailable: false,
        aiError: null,
        rateLimited: false,
        onRetryAi: () => {},
        onOpenEstimate: () => {},
        onCopyBrief: async () => true,
      } as never),
    );
    expect(html).not.toContain("questions were skipped");
  });

  it("gives each optional question its own anchor, not the 'More questions' header", () => {
    const list = ["pages", "features", "content_provider", "budget", "revisions", "payment_terms", "hosting_domain", "maintenance"].map(
      (d, i) => q(d as Question["decision"], `Question ${i + 1}?`),
    );
    const html = renderToStaticMarkup(createElement(QuestionsView, { questions: list }));
    expect(html).toMatch(/id="question-7"[^>]*>(<span[^>]*>)?7\. Question 7\?/);
    expect(html).toMatch(/id="question-8"[^>]*>(<span[^>]*>)?8\. Question 8\?/);
    expect(html).not.toMatch(/id="question-\d+"[^>]*>(<span[^>]*>)?More questions/);
  });

  it("leaves answered questions out of the message without renumbering the rest", () => {
    const list = [q("pages", "Pages?"), q("features", "Ordering?"), q("budget", "Budget?")];
    const message = formatQuestionsMessage(list, new Set(["pages"]));
    expect(message).not.toContain("Pages?");
    expect(message).toContain("2. Ordering?");
    expect(message).toContain("3. Budget?");
    expect(formatQuestionsMessage(list, new Set(["pages", "features", "budget"]))).toBe("");
  });

  it("keeps answered optional questions out without moving the rest out of the optional section", () => {
    const list = ["pages", "features", "content_provider", "budget", "revisions", "payment_terms", "hosting_domain", "maintenance"].map(
      (d, i) => q(d as Question["decision"], `Question ${i + 1}?`),
    );
    const message = formatQuestionsMessage(list, new Set(["pages", "hosting_domain"]));
    expect(message).toMatch(/\*6\. Question 6\?\*[\s\S]*More questions \(optional\):\n\n\*8\. Question 8\?\*/);
    expect(message).not.toContain("7. Question 7?");
  });

  it("claims an effort order only when the shown list differs from the default order", () => {
    const def = [q("pages", "P"), q("features", "F"), q("budget", "B")];
    expect(isReorderedFrom(def, def)).toBe(false);
    expect(isReorderedFrom([def[1], def[0], def[2]], def)).toBe(true);
    // After a reply the default list drops answered items; the shown order is still the default.
    expect(isReorderedFrom(def, [def[0], def[2]])).toBe(false);
  });
});
