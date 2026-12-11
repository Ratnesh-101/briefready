import { describe, expect, it } from "vitest";
import { buildBrief } from "./brief";
import { verify, type AiPoint } from "./verifier";

function labelsOf(request: string, points: AiPoint[]) {
  return verify(request, points).points;
}

describe("core3 regressions: masked placeholders are never requirements", () => {
  const request =
    "Hi, I'm [name], [address]. Call [phone] or [email]. Need a bakery site by 20 Dec, budget 25k, no blog.";

  it("drops an other-point whose value is only masked placeholders (confirmed suggestion)", () => {
    const res = verify(request, [
      {
        decision: "other",
        value: "[phone] [email]",
        suggested_label: "confirmed",
        quotes: ["Call [phone] or [email]."],
      },
    ]);

    expect(res.points).toHaveLength(0);
    expect(res.dropped).toHaveLength(1);
    expect(res.dropped[0].reason).toMatch(/placeholder/i);
  });

  it("drops a placeholder-only value even when the AI suggested unclear", () => {
    const res = verify(request, [
      {
        decision: "other",
        value: "[phone] or [email]",
        suggested_label: "unclear",
        quotes: ["Call [phone] or [email]."],
      },
    ]);

    expect(res.points).toHaveLength(0);
  });

  it("keeps a real requirement next to a placeholder point", () => {
    const res = verify(request, [
      {
        decision: "other",
        value: "[email]",
        suggested_label: "confirmed",
        quotes: ["[email]"],
      },
      {
        decision: "budget",
        value: "25k",
        suggested_label: "confirmed",
        quotes: ["budget 25k"],
      },
    ]);

    expect(res.points.map((p) => p.value)).toEqual(["25k"]);
    expect(res.points[0].label).toBe("confirmed");
  });

  it("never lists a placeholder in the brief's confirmed requirements", () => {
    const res = verify(request, [
      {
        decision: "other",
        value: "[phone] [email]",
        suggested_label: "confirmed",
        quotes: ["Call [phone] or [email]."],
      },
    ]);
    const brief = buildBrief(res.points, []);
    const text = JSON.stringify(brief);

    expect(text).not.toContain("[phone]");
    expect(text).not.toContain("[email]");
  });
});

describe("core3 regressions: deadline direction", () => {
  it("does not confirm 'after 15 Jan' against a quote saying 'before 15 Jan'", () => {
    const res = labelsOf("Final files are due before 15 Jan.", [
      {
        decision: "deadline",
        value: "after 15 Jan",
        suggested_label: "confirmed",
        quotes: ["before 15 Jan"],
      },
    ]);

    expect(res).toHaveLength(1);
    expect(res[0].label).toBe("unclear");
  });

  it("does not confirm 'before 15 Jan' against a quote saying 'after 15 Jan'", () => {
    const res = labelsOf("Launch after 15 Jan.", [
      {
        decision: "deadline",
        value: "before 15 Jan",
        suggested_label: "confirmed",
        quotes: ["after 15 Jan"],
      },
    ]);

    expect(res[0].label).toBe("unclear");
  });

  it("still confirms a deadline whose direction matches the quote", () => {
    const res = labelsOf("We need it by 15 Jan.", [
      {
        decision: "deadline",
        value: "by 15 Jan",
        suggested_label: "confirmed",
        quotes: ["by 15 Jan"],
      },
    ]);

    expect(res[0].label).toBe("confirmed");
  });

  it("still confirms a bare date with no direction word", () => {
    const res = labelsOf("Launch on 15 Jan.", [
      {
        decision: "deadline",
        value: "15 Jan",
        suggested_label: "confirmed",
        quotes: ["on 15 Jan"],
      },
    ]);

    expect(res[0].label).toBe("confirmed");
  });
});

describe("core3 regressions: content_provider keeps subject words", () => {
  it("does not confirm 'client provides photos' against 'Need photos on menu'", () => {
    const res = labelsOf("Need photos on menu.", [
      {
        decision: "content_provider",
        value: "client provides photos",
        suggested_label: "confirmed",
        quotes: ["Need photos on menu"],
      },
    ]);

    expect(res[0].label).toBe("unclear");
  });

  it("still confirms 'client provides photos' when the quote says so", () => {
    const res = labelsOf("Client provides photos for the menu.", [
      {
        decision: "content_provider",
        value: "client provides photos",
        suggested_label: "confirmed",
        quotes: ["Client provides photos"],
      },
    ]);

    expect(res[0].label).toBe("confirmed");
  });
});

describe("core3 regressions: repeated short quotes check every occurrence", () => {
  it("marks a feature excluded when a later clause excludes the same short quote", () => {
    const res = labelsOf("We want a blog. Actually, skip the blog.", [
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["blog"],
      },
    ]);

    expect(res).toHaveLength(1);
    expect(res[0].subLabel).toBe("excluded");
  });

  it("does not match a short quote inside a longer word", () => {
    const res = labelsOf("Need a blogs section. No blog.", [
      {
        decision: "features",
        value: "blog",
        suggested_label: "confirmed",
        quotes: ["blog"],
      },
    ]);

    expect(res[0].subLabel).toBe("excluded");
    expect(res[0].spans).toEqual([{ start: 25, end: 29 }]);
  });
});

describe("core3 regressions: pages must be a count or a page list", () => {
  it("does not confirm 'menu' from 'our menu' as a page size", () => {
    const res = labelsOf("Our menu is ready for the site.", [
      {
        decision: "pages",
        value: "menu",
        suggested_label: "confirmed",
        quotes: ["our menu"],
      },
    ]);

    expect(res[0].label).toBe("unclear");
  });

  it("confirms a numeric page count", () => {
    const res = labelsOf("Build 5 pages: home, about, contact.", [
      {
        decision: "pages",
        value: "5",
        suggested_label: "confirmed",
        quotes: ["5 pages"],
      },
    ]);

    expect(res[0].label).toBe("confirmed");
  });

  it("confirms a page list that names the pages", () => {
    const res = labelsOf("Need home, about and contact pages.", [
      {
        decision: "pages",
        value: "home about contact",
        suggested_label: "confirmed",
        quotes: ["home, about and contact pages"],
      },
    ]);

    expect(res[0].label).toBe("confirmed");
  });
});
