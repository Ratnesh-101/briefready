import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEMO_LIVE_TIMEOUT_MS } from "../../demo/bakeryRecorded";
import { SpreadDrawer } from "../SpreadDrawer";
import { isSameDayDeadline } from "../BriefEditor";
import { clampDraft, isOutOfRange } from "../SpreadPanel";
import { MAX_REQUEST_CHARS } from "../../core/types";
import { getMobileActionLabel } from "./mobileActionLabel";
import { PreviewBox } from "./PreviewBox";
import { RequestInput } from "./RequestInput";
import { ResultsLayout } from "./ResultsLayout";
import { QuestionsView } from "../QuestionsView";

const baseInputProps = {
  value: "",
  onChange: () => {},
  examples: [],
  onSelectExample: () => {},
  onCheck: () => {},
  disabled: false,
};

describe("empty submit shows the inline validation, not a dead button", () => {
  it("keeps Analyse message enabled when the request is empty", () => {
    const html = renderToStaticMarkup(
      createElement(RequestInput, { ...baseInputProps, value: "   " }),
    );
    const button = html.match(/<button[^>]*>[^<]*Analyse message<\/button>/)?.[0] ?? "";
    expect(button).not.toBe("");
    expect(button).not.toContain('disabled=""');
  });

  it("renders the validation message from the error prop", () => {
    const message = "Please paste a client request or choose an example first.";
    const html = renderToStaticMarkup(
      createElement(RequestInput, { ...baseInputProps, error: message }),
    );
    expect(html).toContain(message);
    expect(html).toMatch(/role="alert"/);
  });
});

describe("one primary action while the preview is open", () => {
  it("hides Analyse message when the embedded preview is shown", () => {
    const html = renderToStaticMarkup(
      createElement(
        RequestInput,
        { ...baseInputProps, value: "Bakery website" },
        createElement("p", null, "preview"),
      ),
    );
    expect(html).not.toContain("Analyse message");
    expect(html).toContain("preview");
  });
});

describe("code-checked brief sits directly under the summary, Evidence below it", () => {
  it("renders the brief panel before the points panel in the sheet column", () => {
    const html = renderToStaticMarkup(
      createElement(ResultsLayout, {
        original: createElement("p", null, "ORIGINAL"),
        points: createElement("p", null, "POINTS_MARK"),
        brief: createElement("p", null, "BRIEF_MARK"),
        questions: createElement("p", null, "QUESTIONS"),
        activeTab: "brief",
        onChangeTab: () => {},
      }),
    );
    expect(html.indexOf("BRIEF_MARK")).toBeGreaterThan(-1);
    expect(html.indexOf("BRIEF_MARK")).toBeLessThan(html.indexOf("POINTS_MARK"));
  });
});

describe("open decisions without a question are listed, not described as nothing to send", () => {
  it("names the open decisions and asks for a question", () => {
    const html = renderToStaticMarkup(
      createElement(QuestionsView, {
        questions: [],
        openDecisionCount: 2,
        openDecisionTitles: ["Budget", "Deadline"],
      }),
    );
    expect(html).toContain("Budget, Deadline");
    expect(html).toContain("Ask the client about them directly.");
    expect(html).not.toContain("nothing to send");
  });
});

describe("keyboard focus is visible on every button", () => {
  it("gives .btn and segmented buttons a 2px brand outline on focus-visible", () => {
    const css = readFileSync(new URL("../../styles/components.css", import.meta.url), "utf8");
    for (const selector of [".btn:focus-visible {", ".segmented-item:focus-visible {"]) {
      const start = css.indexOf(selector);
      expect(start).toBeGreaterThan(-1);
      const block = css.slice(start, css.indexOf("}", start));
      expect(block).toContain("outline: 2px solid var(--brand);");
      expect(block).toContain("outline-offset: 2px;");
      expect(block).not.toContain("outline: none");
    }
  });
});

describe("field-sizing is guarded, with the mirror as the fallback", () => {
  it("only applies field-sizing inside an @supports block", () => {
    const css = readFileSync(new URL("../../styles/workspace.css", import.meta.url), "utf8");
    const guard = css.indexOf("@supports (field-sizing: content)");
    expect(guard).toBeGreaterThan(-1);
    // Exactly one declaration, and it sits inside the guarded block.
    expect(css.split("field-sizing: content;").length - 1).toBe(1);
    const guardedBlock = css.slice(guard, guard + 200);
    expect(guardedBlock).toContain("field-sizing: content;");
  });
});

describe("drawer and toast landmarks", () => {
  it("renders the estimate drawer with divs, not header or footer elements", () => {
    const html = renderToStaticMarkup(
      createElement(SpreadDrawer, { open: true, onClose: () => {}, children: "BODY" }),
    );
    expect(html).toContain("BODY");
    expect(html).not.toMatch(/<header[\s>]/);
    expect(html).not.toMatch(/<footer[\s>]/);
  });
});

describe("request bar preview and counter", () => {
  it("does not cut an emoji in half in the compact preview", () => {
    const text = `${"a".repeat(94)}😀😀😀`;
    const html = renderToStaticMarkup(
      createElement(RequestInput, { ...baseInputProps, value: text, compact: true, onEdit: () => {} }),
    );
    expect(html).toContain("😀…");
    expect(html).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });

  it("shows the character count against the limit and turns amber near it", () => {
    const low = renderToStaticMarkup(createElement(RequestInput, { ...baseInputProps, value: "x".repeat(100) }));
    expect(low).toContain(`100 / ${MAX_REQUEST_CHARS}`);
    expect(low).not.toContain("is-near-limit");
    const high = renderToStaticMarkup(
      createElement(RequestInput, { ...baseInputProps, value: "x".repeat(5500) }),
    );
    expect(high).toContain(`5500 / ${MAX_REQUEST_CHARS}`);
    expect(high).toContain("is-near-limit");
  });
});

describe("custom rates are kept within their limits", () => {
  it("clamps negative and oversized day values to the field range", () => {
    expect(isOutOfRange("setupDays", "-50")).toBe(true);
    expect(clampDraft("setupDays", "-50")).toBe("0");
    expect(isOutOfRange("dayRate", "99999999999")).toBe(true);
    expect(clampDraft("dayRate", "99999999999")).toBe("100000");
    expect(isOutOfRange("perPageDays", "2")).toBe(false);
    expect(clampDraft("perPageDays", "2")).toBe("2");
    expect(isOutOfRange("dayRate", "")).toBe(false);
    expect(clampDraft("dayRate", "")).toBeNull();
  });
});

describe("same-day deadlines need confirmation", () => {
  it("flags Today and same-day deadlines only in the Deadline section", () => {
    expect(isSameDayDeadline("Deadline", "Today")).toBe(true);
    expect(isSameDayDeadline("Deadline", "Same day")).toBe(true);
    expect(isSameDayDeadline("Timeline", "within 2 days")).toBe(true);
    expect(isSameDayDeadline("Deadline", "2 weeks")).toBe(false);
    expect(isSameDayDeadline("Project", "Today")).toBe(false);
  });
});

describe("New request action after a result", () => {
  it("shows a New request button next to Edit request in compact mode", () => {
    const html = renderToStaticMarkup(
      createElement(RequestInput, {
        ...baseInputProps,
        value: "Bakery website",
        compact: true,
        onEdit: () => {},
        onNewRequest: () => {},
      }),
    );
    expect(html).toContain("Edit request");
    expect(html).toMatch(/<button[^>]*>(?:(?!<\/button>).)*New request<\/span><\/button>/);
  });

  it("omits New request when no handler is supplied", () => {
    const html = renderToStaticMarkup(
      createElement(RequestInput, {
        ...baseInputProps,
        value: "Bakery website",
        compact: true,
        onEdit: () => {},
      }),
    );
    expect(html).not.toContain("New request");
  });
});

describe("mobile action label makes the reply step discoverable", () => {
  it("sends the user to the questions tab from other tabs", () => {
    expect(getMobileActionLabel("original", "")).toBe("Send questions");
    expect(getMobileActionLabel("brief", "1b")).toBe("Send questions");
    expect(getMobileActionLabel("brief", "", 8)).toBe("Send 8 questions");
    expect(getMobileActionLabel("original", "", 1)).toBe("Send 1 question");
  });

  it("names the reply action on the questions tab", () => {
    // Until the questions are copied the step is still "send"; after the copy it is "paste".
    expect(getMobileActionLabel("questions", "", 8)).toBe("Send 8 questions");
    expect(getMobileActionLabel("questions", "", 8, false, true)).toBe("Paste reply");
    expect(getMobileActionLabel("questions", "   ", 8, false, true)).toBe("Paste reply");
    expect(getMobileActionLabel("brief", "", 8, false, true)).toBe("Paste reply");
    expect(getMobileActionLabel("questions", "")).toBe("Send questions");
    expect(getMobileActionLabel("questions", "1b 2a")).toBe("Apply reply");
    expect(getMobileActionLabel("questions", "", 0, true)).toBe("Copy brief");
  });
});

describe("automatic masks explain why they cannot be removed", () => {
  const previewProps = {
    maskedText: "Call [phone] about [pan]",
    onChangeText: () => {},
    onSend: () => {},
    onEditOriginal: () => {},
    disabled: false,
  };

  it("explains non-removable [pan] and [phone] badges", () => {
    const html = renderToStaticMarkup(
      createElement(PreviewBox, {
        ...previewProps,
        maskedItems: [
          { kind: "phone", placeholder: "[phone]" },
          { kind: "pan", placeholder: "[pan]" },
        ],
      }),
    );
    expect(html).toContain("Automatic masks such as [pan] or [phone] cannot be clicked off here.");
  });

  it("does not show the note when nothing was masked automatically", () => {
    const html = renderToStaticMarkup(
      createElement(PreviewBox, { ...previewProps, maskedItems: [] }),
    );
    expect(html).not.toContain("cannot be clicked off here");
  });
});

describe("demo tour switches to the recorded response quickly", () => {
  it("uses a live-call timeout of at most 5 seconds", () => {
    expect(DEMO_LIVE_TIMEOUT_MS).toBeLessThanOrEqual(5_000);
  });
});
