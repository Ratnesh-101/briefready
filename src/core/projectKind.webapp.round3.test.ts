import { describe, expect, it } from "vitest";
import { projectKindOf } from "./projectKind";

describe("web_app signals (Round 3)", () => {
  it.each([
    "We need an internal dashboard to track our fleet and drivers. Each manager logs in and sees their own region.",
    "A clinic booking system where patients register, log in and pick appointment slots. The admin side shows the day's schedule.",
    "Member portal for our housing society: every flat owner has a login, sees maintenance dues and raises complaints.",
    "A membership site with paid plans and a members-only area.",
  ])("%s -> web_app", (text) => {
    expect(projectKindOf(text)).toBe("web_app");
  });
  it("an ordinary website with a contact form stays website", () => {
    expect(projectKindOf("A 5 page website for my bakery with a menu, gallery and a contact form.")).toBe("website");
  });
});
