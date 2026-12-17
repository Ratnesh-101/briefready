import { describe, expect, it } from "vitest";
import { shouldShowMobileReplyButton } from "./mobileActionLabel";

describe("shouldShowMobileReplyButton", () => {
  it("shows the sticky Reply button only when the Questions tab is not active", () => {
    expect(shouldShowMobileReplyButton("brief")).toBe(true);
    expect(shouldShowMobileReplyButton("points")).toBe(true);
    expect(shouldShowMobileReplyButton("original")).toBe(true);
    expect(shouldShowMobileReplyButton("questions")).toBe(false);
  });
});
