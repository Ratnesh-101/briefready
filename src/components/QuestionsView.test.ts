/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Question } from "../core/questions";
import { QuestionsView } from "./QuestionsView";

const workspaceCss = readFileSync(
  new URL("../styles/workspace.css", import.meta.url),
  "utf8",
);

const SAMPLE_QUESTIONS: Question[] = [
  {
    decision: "pages",
    text: "How many pages?",
    options: [
      { letter: "a", label: "1–2" },
      { letter: "b", label: "3–5" },
    ],
  },
  {
    decision: "features",
    text: "How should people order or pay?",
    options: [
      { letter: "a", label: "WhatsApp button" },
      { letter: "b", label: "Order request form" },
    ],
  },
  {
    decision: "content_provider",
    text: "Who will provide the text and photos?",
    options: [
      { letter: "a", label: "You'll send them" },
      { letter: "b", label: "I write them" },
    ],
  },
  {
    decision: "budget",
    text: "What budget range?",
    options: [
      { letter: "a", label: "under ₹10k" },
      { letter: "b", label: "₹10–20k" },
    ],
  },
  {
    decision: "revisions",
    text: "How many revision rounds?",
    options: [
      { letter: "a", label: "1 round" },
      { letter: "b", label: "2 rounds" },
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
  {
    decision: "hosting_domain",
    text: "Hosting and domain?",
    options: [
      { letter: "a", label: "Already have both" },
      { letter: "b", label: "Need setup" },
    ],
  },
];

describe("QuestionsView static markup and neutral preview CSS (UNIT B)", () => {
  it("renders full numbered questions, Preview label, Show all N expander, and Copy for WhatsApp without +N truncation", () => {
    const html = renderToStaticMarkup(
      createElement(QuestionsView, {
        questions: SAMPLE_QUESTIONS,
      }),
    );

    expect(html).toContain("7 questions to send");
    expect(html).toContain(">Preview</p>");
    expect(html).toContain("Copy for WhatsApp");
    expect(html).toContain("btn btn-primary btn-copy");
    expect(html).not.toContain("more questions · scroll to see all");
    expect(html).toContain("Show all 7");
    expect(html).toMatch(/id="question-1"[^>]*><span[^>]*>1\. How many pages\?/);
    expect(html).toMatch(/id="question-7"[^>]*><span[^>]*>7\. Hosting and domain\?/);
    // Preview shows WhatsApp bold without asterisks and indents options via
    // the wa-bubble-option class instead of literal leading spaces.
    expect(html).toMatch(/wa-bubble-q-title">1\. How many pages\?</);
    expect(html).toMatch(/wa-bubble-option">a\) /);
    expect(html).not.toContain(">    a)");
  });

  it("preserves empty-state open decision messaging", () => {
    const html = renderToStaticMarkup(
      createElement(QuestionsView, {
        questions: [],
        openDecisionCount: 2,
        openDecisionTitles: ["Budget", "Deadline"],
      }),
    );

    expect(html).toContain("2 decisions still open");
    expect(html).toContain("Budget, Deadline");
    expect(html).toContain("Ask the client about them directly.");
  });

  it("uses neutral --bubble/--bubble-text styling, 320px fade clamp, :focus-visible help control, and flat section hairlines", () => {
    const start = workspaceCss.indexOf("/* 2. QuestionsView");
    expect(start).toBeGreaterThan(-1);
    const unitBCss = workspaceCss.slice(start);

    expect(unitBCss).toMatch(
      /\.wa-bubble-outgoing\s*\{[^}]*background:\s*var\(--bubble\);[^}]*color:\s*var\(--bubble-text\);[^}]*border-radius:\s*var\(--radius-panel\)\s+var\(--radius-panel\)\s+4px\s+var\(--radius-panel\);/,
    );
    expect(unitBCss).toMatch(
      /\.wa-bubble-outgoing:not\(\.is-expanded\)\s*\{[^}]*max-height:\s*320px;/,
    );
    expect(unitBCss).toMatch(
      /\.wa-bubble-option\s*\{[^}]*padding-left:\s*[^;]+;/,
    );
    expect(unitBCss).toContain(".questions-message-wrap.is-collapsed::after");
    expect(unitBCss).toContain(".reply-help-btn:focus-visible");
    expect(workspaceCss).not.toContain(".questions-overflow-hint");
    expect(workspaceCss).toMatch(
      /\.results-panel-questions\s+\.reply-box-card\s*\{[^}]*border-top:\s*1px\s+solid\s+var\(--border\);/,
    );
  });
});
