import { describe, expect, it } from "vitest";
import { buildChatMetadata } from "./chatGist";
import type { BriefStateSnapshot } from "../hooks/useBriefState";

const titleOf = (requestText: string) =>
  buildChatMetadata({
    persisted: { requestText, projectKind: undefined, aiInput: null },
    replyText: "",
    replyFeedback: null,
    briefVersion: "v1",
    selectedPointId: null,
  } as unknown as BriefStateSnapshot).title;

describe("saved chat titles (Round 3 review of the saved-chat gist)", () => {
  it.each([
    ["I need a website for my bakery in Leeds with online ordering.", "Bakery Website"],
    ["Hi, we want an app for our gym members to book classes.", "Gym Members Mobile App"],
    ["Need a logo for my startup next month, budget 20k.", "Startup Design & Branding"],
    ["Website for a dental clinic.", "Dental Clinic Website"],
    ["We need an internal dashboard for our fleet.", "Fleet Web App"],
    ["Please build a portfolio site for me. Email me at ravi@x.com", "Portfolio Site"],
  ])("%s -> %s", (request, title) => {
    expect(titleOf(request)).toBe(title);
  });
  it("never puts a masked placeholder in a title", () => {
    expect(titleOf("Please build a site for [email]")).not.toMatch(/\[/);
  });
});

describe("saved chat summary leaves out what the client ruled out", () => {
  const snapshot = (aiPoints: unknown[]) =>
    ({
      persisted: {
        requestText: "I need a website for my shop. No need for a mobile app.",
        projectKind: undefined,
        aiInput: { ok: true, points: aiPoints },
      },
      replyText: "", replyFeedback: null, briefVersion: "v1", selectedPointId: null,
    }) as unknown as BriefStateSnapshot;
  it("does not list an excluded platform", () => {
    const summary = buildChatMetadata(
      snapshot([
        { decision: "platform", value: "mobile app", suggested_label: "confirmed", quotes: ["No need for a mobile app"] },
        { decision: "features", value: "online ordering", suggested_label: "confirmed", quotes: ["online ordering"] },
      ]),
    ).summary;
    expect(summary).not.toMatch(/mobile app/i);
    expect(summary).toContain("Features: online ordering");
  });
});
