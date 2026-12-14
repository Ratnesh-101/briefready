import { describe, expect, it } from "vitest";
import { filterIgnoredReplyParts } from "./replyUnused";

describe("ignored reply fragments", () => {
  it("keeps explicit Ignore choices out of later reply lists", () => {
    expect(
      filterIgnoredReplyParts(
        ["please add a photo gallery", "50% advance", "instagram link"],
        ["please add a photo gallery", "instagram link"],
      ),
    ).toEqual(["50% advance"]);
  });
});
