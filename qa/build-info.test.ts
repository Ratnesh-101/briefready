import { describe, expect, it } from "vitest";
import { resolveBuildInfo } from "../vite.config";

describe("resolveBuildInfo", () => {
  const fixedNow = new Date("2026-12-12T08:30:00.000Z");

  it("prefers VERCEL_GIT_COMMIT_SHA (shortened to 7 chars) over git command", () => {
    let gitCalled = false;
    const info = resolveBuildInfo({
      env: { VERCEL_GIT_COMMIT_SHA: "abc1234567890def" },
      runGit: () => {
        gitCalled = true;
        return "9999999\n";
      },
      now: fixedNow,
    });

    expect(gitCalled).toBe(false);
    expect(info).toEqual({
      hash: "abc1234",
      date: "2026-12-12",
    });
  });

  it("uses git short hash when VERCEL_GIT_COMMIT_SHA is absent", () => {
    const info = resolveBuildInfo({
      env: {},
      runGit: () => "deadbee\n",
      now: fixedNow,
    });

    expect(info).toEqual({
      hash: "deadbee",
      date: "2026-12-12",
    });
  });

  it('falls back to "dev" when git is unavailable or fails', () => {
    const info = resolveBuildInfo({
      env: {},
      runGit: () => {
        throw new Error("git not found");
      },
      now: fixedNow,
    });

    expect(info).toEqual({
      hash: "dev",
      date: "2026-12-12",
    });
  });
});
