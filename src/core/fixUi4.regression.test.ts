import { describe, expect, it } from "vitest";
import { buildChecklist } from "./checklist";
import { buildQuestions, buildSampleReply, type Question } from "./questions";
import { parseReply } from "./replyparser";
import { countSummaryTiles } from "./summaryCounts";
import { runPipeline } from "../pipeline";

const q = (decision: Question["decision"], options: string[]): Question => ({
  decision,
  text: decision,
  options: options.map((label, i) => ({
    letter: String.fromCharCode(97 + i),
    label,
  })),
});

const NO_BLOG_REQUEST =
  "Hi, I'm [name], [address]. Call [phone] or [email]. Need a bakery site by 20 Dec, budget 25k, no blog.";

describe("fix-ui4: sample reply follows the live question count", () => {
  it("answers 5 questions with 1..5 and never refers to question 6", () => {
    const questions = [
      q("pages", ["1–2", "3–5", "6–8", "More"]),
      q("features", ["WhatsApp button", "Order request form", "Online payment", "Other"]),
      q("content_provider", ["You'll send them", "I write them", "A mix"]),
      q("revisions", ["1", "2", "3 or more"]),
      q("hosting_domain", ["I already have them", "Please set them up"]),
    ];
    expect(buildSampleReply(questions)).toBe("1b 2b 3b 4b 5b");
  });

  it("falls back to option a where b does not exist and skips free-text questions", () => {
    const questions = [
      q("hosting_domain", ["Only one"]),
      q("deadline", []),
      q("revisions", ["1", "2"]),
    ];
    expect(buildSampleReply(questions)).toBe("1a 3b");
  });

  it("returns an empty string when there are no questions", () => {
    expect(buildSampleReply([])).toBe("");
  });

  it("every sample token is accepted with no unresolved codes", () => {
    const result = runPipeline(NO_BLOG_REQUEST, {
      ok: true,
      points: [
        { decision: "deliverable", value: "bakery site", suggested_label: "confirmed", quotes: ["Need a bakery site"] },
        { decision: "deadline", value: "20 Dec", suggested_label: "confirmed", quotes: ["by 20 Dec"] },
        { decision: "budget", value: "25k", suggested_label: "confirmed", quotes: ["budget 25k"] },
      ],
    });
    const questions = buildQuestions(result.checklist);
    expect(questions.length).toBeGreaterThan(0);
    const sample = buildSampleReply(questions);
    const parsed = parseReply(sample, questions);
    expect(parsed.unresolved).toEqual([]);
    expect(parsed.answers.length).toBe(questions.filter((x) => x.options.length > 0).length);
  });
});

describe("fix-ui4: summary tiles match the evidence cards", () => {
  it("counts a blog exclusion listed under two decisions as two excluded cards, not unclear decisions", () => {
    const result = runPipeline(NO_BLOG_REQUEST, {
      ok: true,
      points: [
        { decision: "deliverable", value: "bakery site", suggested_label: "confirmed", quotes: ["Need a bakery site"] },
        { decision: "deadline", value: "20 Dec", suggested_label: "confirmed", quotes: ["by 20 Dec"] },
        { decision: "budget", value: "25k", suggested_label: "confirmed", quotes: ["budget 25k"] },
        { decision: "features", value: "blog", suggested_label: "confirmed", quotes: ["no blog"] },
        { decision: "pages", value: "blog", suggested_label: "confirmed", quotes: ["no blog"] },
      ],
    });
    const tiles = countSummaryTiles(result.verified.points, result.checklist);
    const cardsExcluded = result.verified.points.filter((p) => p.subLabel === "excluded").length;
    const cardsConfirmed = result.verified.points.filter(
      (p) => p.label === "confirmed" && !p.subLabel,
    ).length;

    expect(tiles.excluded).toBe(cardsExcluded);
    expect(tiles.excluded).toBe(2);
    expect(tiles.confirmed).toBe(cardsConfirmed);
    expect(tiles.unclear).toBe(0);
    expect(tiles.missing).toBe(
      buildChecklist(result.verified.points, true, false).filter(
        (i) => i.status === "missing" || i.status === "unclear",
      ).length,
    );
  });

  it("counts hedged and conflicting points as unclear cards", () => {
    const tiles = countSummaryTiles(
      [
        { id: "a", decision: "budget", value: "x", label: "unclear", subLabel: "hedged", quotes: [], spans: [], snapped: false } as never,
        { id: "b", decision: "budget", value: "y", label: "confirmed", subLabel: "conflict", quotes: [], spans: [], snapped: false } as never,
      ],
      [],
    );
    expect(tiles).toEqual({ confirmed: 0, unclear: 2, excluded: 0, missing: 0 });
  });

  it("ignores superseded points, which the Evidence list shows as replaced", () => {
    const tiles = countSummaryTiles(
      [
        { id: "a", decision: "budget", value: "x", label: "unclear", quotes: [], spans: [], snapped: false, superseded: true } as never,
      ],
      [],
    );
    expect(tiles.unclear).toBe(0);
  });

  it("counts every applicable unresolved row shown under Missing decisions", () => {
    const checklist = buildChecklist([], false, false);
    const rowsShown = checklist.filter((item) =>
      item.status === "missing" || item.status === "unclear" || item.status === "not_checked",
    );
    const tiles = countSummaryTiles([], checklist, false);
    expect(tiles.missing).toBe(rowsShown.length);
  });
});
