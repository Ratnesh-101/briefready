import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Question } from "../core/questions";
import { ReplyBox, type ReplyFeedback } from "./ReplyBox";

const QUESTIONS: Question[] = [
  {
    decision: "pages",
    text: "How many pages?",
    options: [
      { letter: "a", label: "1-2" },
      { letter: "b", label: "3-5" },
    ],
  },
];

function render(feedback: ReplyFeedback): string {
  return renderToStaticMarkup(
    createElement(ReplyBox, {
      questions: QUESTIONS,
      replyText: "",
      onChangeReplyText: () => {},
      feedback,
      onApplyReply: () => {},
      onAddUnusedToBrief: () => {},
      onIgnoreUnused: () => {},
    }),
  );
}

describe("A4: reply UI shows every unused part", () => {
  it("lists the unused part with Add to brief and Ignore", () => {
    const html = render({
      appliedCount: 5,
      unresolved: [{ token: "5", reason: "number with no letter" }],
      unused: ["Also need payment 50% advance"],
    });
    expect(html).toContain("New from client");
    expect(html).toContain('id="unused-heading"');
    expect(html).toContain("Also need payment 50% advance");
    expect(html).toContain("Add to brief");
    expect(html).toContain("File under");
    expect(html).toContain("File “Also need payment 50% advance” under");
    expect(html).toContain("Ignore");
  });

  it("reports a hedged answer as understood but hedged, not as not understood", () => {
    const html = render({
      appliedCount: 0,
      unresolved: [
        { token: "1b", reason: "hedged answer", hedge: "maybe" },
      ],
      unused: [],
    });
    expect(html).toContain("Understood but hedged: 1b (maybe), left open");
    expect(html).not.toContain("Not understood");
    expect(html).toContain("Still open, not guessed");
  });

  it("still reports a real code error as not understood", () => {
    const html = render({
      appliedCount: 0,
      unresolved: [{ token: "9z", reason: "question number out of range" }],
    });
    expect(html).toContain("Not understood");
    expect(html).not.toContain("From the client");
  });
});
