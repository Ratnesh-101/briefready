import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReplyBox } from "./ReplyBox";
import { LoadingProgress } from "./layout/LoadingProgress";
import { getMobileActionLabel } from "./layout/mobileActionLabel";
import { replaceVisibleToasts, TOAST_AUTO_DISMISS_MS } from "./Toast";

describe("assigned UI accessibility fixes", () => {
  it("replaces visible toasts and holds one for four seconds", () => {
    const current = [{ id: 1, message: "old", kind: "info" as const, exiting: false }];
    const next = { id: 2, message: "new", kind: "success" as const, exiting: false };
    expect(replaceVisibleToasts(current, next)).toEqual([next]);
    expect(TOAST_AUTO_DISMISS_MS).toBe(4000);
  });

  it("labels the answered phone action as Copy brief (the v2 brief is the deliverable)", () => {
    expect(getMobileActionLabel("questions", "", 0, true)).toBe("Copy brief");
    expect(getMobileActionLabel("questions", "", 2, true)).toBe("Copy brief");
    expect(getMobileActionLabel("brief", "", 2, true, true)).toBe("Copy brief");
  });

  it("gives unused reply actions item-specific accessible names and one live announcement", () => {
    const html = renderToStaticMarkup(createElement(ReplyBox, {
      questions: [{ decision: "pages", text: "Pages?", options: [{ letter: "a", label: "1–2" }] }],
      replyText: "",
      onChangeReplyText: () => {},
      feedback: { appliedCount: 1, unresolved: [], unused: ["Add gallery", "Add Instagram"] },
      onApplyReply: () => {},
      onAddUnusedToBrief: () => {},
      onIgnoreUnused: () => {},
    }));
    expect(html).toContain('aria-label="Add “Add gallery” to brief"');
    expect(html).toContain('aria-label="Ignore “Add Instagram”"');
    expect(html).toContain('class="sr-status reply-status" aria-live="off"');
  });

  it("provides a Cancel control in the scrollable progress panel", () => {
    const html = renderToStaticMarkup(createElement(LoadingProgress, { stage: "ai", onCancel: () => {} }));
    expect(html).toContain("Analysis progress");
    expect(html).toContain(">Cancel</button>");
  });

  it("keeps mobile focus targets clear of both sticky bars and puts toasts below the header", () => {
    const workspace = readFileSync(new URL("../styles/workspace.css", import.meta.url), "utf8");
    const landing = readFileSync(new URL("../styles/landing.css", import.meta.url), "utf8");
    const components = readFileSync(new URL("../styles/components.css", import.meta.url), "utf8");
    expect(workspace).toContain("scroll-padding-bottom: calc(72px + env(safe-area-inset-bottom, 0px) + 12px)");
    expect(workspace).toContain("scroll-padding-top: 72px");
    expect(landing).toMatch(/\.request-compact\s*\{\s*position: sticky;/);
    expect(components).toMatch(/\.toast-viewport\s*\{\s*position: fixed;\s*right: var\(--space-4\);\s*top: 5rem;/);
    expect(components).toContain("body:has(.drawer-open) .toast-viewport");
  });
});
