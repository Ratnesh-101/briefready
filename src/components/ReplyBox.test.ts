import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Question } from "../core/questions";
import { ReplyBox } from "./ReplyBox";

const SAMPLE_QUESTIONS: Question[] = [
  {
    decision: "pages",
    text: "How many pages?",
    options: [
      { letter: "a", label: "1–2" },
      { letter: "b", label: "3–5" },
      { letter: "c", label: "6–8" },
    ],
  },
  {
    decision: "payment_terms",
    text: "How would you like to pay?",
    options: [
      { letter: "a", label: "50% advance, 50% on delivery" },
      { letter: "b", label: "100% on delivery" },
    ],
  },
];

describe("ReplyBox static markup (UNIT R-06)", () => {
  it("(d) renders loading/disabled state while parsing", () => {
    const html = renderToStaticMarkup(
      createElement(ReplyBox, {
        questions: SAMPLE_QUESTIONS,
        replyText: "3-5 pages chahiye",
        onChangeReplyText: () => {},
        feedback: {
          appliedCount: 0,
          unresolved: [],
          unused: [],
          fallbackNotice: "Old fallback should stay hidden while loading.",
        },
        openQuestionCount: 2,
        isParsing: true,
        onApplyReply: () => {},
      }),
    );

    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('id="reply-textarea"');
    expect(html).toMatch(/<textarea[^>]*id="reply-textarea"[^>]*disabled(?:="")?/);
    expect(html).toMatch(/<button[^>]*class="btn btn-primary"[^>]*disabled(?:="")?/);
    expect(html).toMatch(/<button[^>]*class="reply-sample-link"[^>]*disabled(?:="")?/);
    expect(html).toContain("Applying reply…");
    expect(html).toContain("Reading client reply…");
    expect(html).not.toContain("Old fallback should stay hidden while loading.");
  });

  it("(d) renders fallback notice and 'New from client' heading with Add/Ignore aria-labels", () => {
    const html = renderToStaticMarkup(
      createElement(ReplyBox, {
        questions: SAMPLE_QUESTIONS,
        replyText: "",
        onChangeReplyText: () => {},
        feedback: {
          appliedCount: 1,
          unresolved: [],
          unused: ["payment delivery pe hi"],
          fallbackNotice: "AI reply check unavailable — applied basic matching only.",
        },
        openQuestionCount: 1,
        isParsing: false,
        onApplyReply: () => {},
        onAddUnusedToBrief: () => {},
        onIgnoreUnused: () => {},
      }),
    );

    expect(html).toContain("reply-fallback-callout");
    expect(html).toContain(
      "AI reply check unavailable — applied basic matching only.",
    );
    expect(html).toContain('<h3 id="unused-heading">New from client</h3>');
    expect(html).not.toContain("From the client, not matched to a question");
    expect(html).toContain('aria-label="File “payment delivery pe hi” under"');
    expect(html).toContain('aria-label="Add “payment delivery pe hi” to brief"');
    expect(html).toContain('aria-label="Ignore “payment delivery pe hi”"');
    expect(html).not.toContain("Reading client reply…");
  });
});
