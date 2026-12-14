import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SummaryStrip } from "./layout/SummaryStrip";
import { QuestionsView } from "./QuestionsView";
import { ReplyBox } from "./ReplyBox";

const stripBase = {
  questionCount: 0,
  briefVersion: "v2" as const,
  aiAvailable: true,
};

describe("fix-ui4: reply result copy", () => {
  it("does not claim all answered while listing not-understood codes", () => {
    const html = renderToStaticMarkup(
      createElement(ReplyBox, {
        questions: [],
        replyText: "",
        onChangeReplyText: () => {},
        onApplyReply: () => {},
        feedback: { appliedCount: 5, unresolved: [{ token: "6b", reason: "question number out of range" }] },
      }),
    );
    expect(html).toContain("Not understood");
    expect(html).not.toContain("All open questions have been answered.");
    expect(html).toContain("Some parts were not understood. See below.");
  });

  it("still says all answered when nothing is unresolved", () => {
    const html = renderToStaticMarkup(
      createElement(ReplyBox, {
        questions: [],
        replyText: "",
        onChangeReplyText: () => {},
        onApplyReply: () => {},
        feedback: { appliedCount: 5, unresolved: [] },
      }),
    );
    expect(html).toContain("All open questions have been answered.");
    expect(html).not.toContain("Not understood");
  });
});

describe("fix-ui4: summary strip copy and tiles", () => {
  it("says what is still open instead of 0 questions ready when decisions remain Missing", () => {
    const html = renderToStaticMarkup(
      createElement(SummaryStrip, {
        ...stripBase,
        counts: { confirmed: 3, unclear: 0, excluded: 2, missing: 2, vague: 0 },
      }),
    );
    expect(html).toContain("2 decisions still open");
    expect(html).not.toContain("0 questions ready");
  });

  it("keeps the questions-ready count when questions exist", () => {
    const html = renderToStaticMarkup(
      createElement(SummaryStrip, {
        ...stripBase,
        questionCount: 4,
        counts: { confirmed: 1, unclear: 1, missing: 3, vague: 0 },
      }),
    );
    expect(html).toContain("4 questions ready");
  });

  it("shows an Excluded tile with the excluded count when there are exclusions", () => {
    const html = renderToStaticMarkup(
      createElement(SummaryStrip, {
        ...stripBase,
        counts: { confirmed: 3, unclear: 0, excluded: 2, missing: 6, vague: 0 },
      }),
    );
    expect(html).toMatch(/badge-excluded[^]*?summary-badge-count">2</);
  });

  it("omits the Excluded tile when there are none", () => {
    const html = renderToStaticMarkup(
      createElement(SummaryStrip, {
        ...stripBase,
        counts: { confirmed: 1, unclear: 1, missing: 2, vague: 0 },
      }),
    );
    expect(html).not.toContain("badge-excluded");
  });
});

describe("fix-ui4: questions empty-state copy", () => {
  it("names the open decisions when none has a question", () => {
    const html = renderToStaticMarkup(
      createElement(QuestionsView, { questions: [], openDecisionCount: 2 }),
    );
    expect(html).toContain("2 decisions still open");
    expect(html).not.toContain("priority items are either confirmed or not checked");
  });
});
