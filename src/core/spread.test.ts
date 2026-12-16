import { describe, it, expect } from "vitest";
import type { ProjectKind } from "./projectKind";
import { getProjectTemplate } from "./projectTemplates";
import {
  ALWAYS_ASK,
  PRESETS,
  budgetFlag,
  estimateSpread,
  rankQuestionsBySpread,
  spreadRemovedByQuestion,
  type RatePreset,
  type SpreadInput,
} from "./spread";

const ALL_OPEN: SpreadInput = {
  pages: null,
  orders: null,
  contentBy: null,
  hosting: null,
};

describe("PRESETS", () => {
  it("defines the mid preset with exact spec numbers and editable student/studio defaults", () => {
    expect(PRESETS.mid).toMatchObject({
      setupDays: 0.75,
      perPageDays: 0.75,
      contentPerPageDays: 0.25,
      orders: { whatsapp: 0.25, form: 0.5, payment: 4 },
      hostingSetupDays: 0.25,
      dayRate: 4000,
    });

    // Student preset: cheaper per day and slower per page than mid.
    expect(PRESETS.student.dayRate).toBeLessThan(PRESETS.mid.dayRate!);
    expect(PRESETS.student.perPageDays).toBeGreaterThan(PRESETS.mid.perPageDays);

    // Studio preset: higher daily rate than mid.
    expect(PRESETS.studio.dayRate).toBeGreaterThan(PRESETS.mid.dayRate!);
  });
});

describe("estimateSpread — test-only bakery example (mid preset @ ₹4000/day)", () => {
  it("v1 (all open: pages/orders/contentBy/hosting all null)", () => {
    // Mid preset: setup = 0.75, perPage = 0.75, contentPerPage = 0.25,
    // orders = { whatsapp: 0.25, form: 0.5, payment: 4 }, hosting = 0.25, dayRate = 4000.
    //
    // Minimum (pages=1, orders=null -> cheapest real option whatsapp=0.25, contentBy="you"=0, hosting="have"=0):
    //   minDays  = 0.75 + 1*0.75 + 0.25 + 0 + 0 = 1.75 days
    //   minMoney = 1.75 * 4000 = 7000 rupees
    //
    // Maximum (pages=8 capped + openEnded, orders="payment"=4, contentBy="me"=8*0.25=2, hosting="setup"=0.25):
    //   maxDays  = 0.75 + 8*0.75 + 4 + 8*0.25 + 0.25
    //            = 0.75 + 6.0  + 4 + 2.0    + 0.25 = 13.0 days
    //   maxMoney = 13.0 * 4000 = 52000 rupees
    const spread = estimateSpread(ALL_OPEN, PRESETS.mid);

    expect(spread).toEqual({
      minDays: 1.75,
      maxDays: 13,
      openEnded: true,
      minMoney: 7000,
      maxMoney: 52000,
    });
  });

  it('test-only v2: current numbered reply "1b 2b 3a 4b 5b 6b 7b" (pages 3-5, orders form, content you, hosting setup)', () => {
    // 1b -> pages = "3-5" (min 3, max 5, openEnded = false)
    // 2b -> orders = "form" (0.5 days)
    // 3a -> contentBy = "you" (0 days)
    // 4b -> budget 10-20k (used by budgetFlag, not effort days)
    // 5b -> revisions 2 (not in effort days)
    // 6b -> payment terms (no effect on effort days); 7b -> hosting = "setup" (0.25 days)
    //
    // Minimum:
    //   minDays  = 0.75 + 3*0.75 + 0.5 + 0 + 0.25
    //            = 0.75 + 2.25   + 0.5 + 0 + 0.25 = 3.75 days
    //   minMoney = 3.75 * 4000 = 15000 rupees
    //
    // Maximum:
    //   maxDays  = 0.75 + 5*0.75 + 0.5 + 0 + 0.25
    //            = 0.75 + 3.75   + 0.5 + 0 + 0.25 = 5.25 days
    //   maxMoney = 5.25 * 4000 = 21000 rupees
    const spread = estimateSpread(
      {
        pages: "3-5",
        orders: "form",
        contentBy: "you",
        hosting: "setup",
      },
      PRESETS.mid,
    );

    expect(spread).toEqual({
      minDays: 3.75,
      maxDays: 5.25,
      openEnded: false,
      minMoney: 15000,
      maxMoney: 21000,
    });
  });
});

describe("estimateSpread — options and edge cases", () => {
  it("omits minMoney and maxMoney when dayRate is not provided", () => {
    const noRatePreset: RatePreset = {
      name: "Days only",
      setupDays: PRESETS.mid.setupDays,
      perPageDays: PRESETS.mid.perPageDays,
      contentPerPageDays: PRESETS.mid.contentPerPageDays,
      orders: PRESETS.mid.orders,
      hostingSetupDays: PRESETS.mid.hostingSetupDays,
    };

    const spread = estimateSpread(ALL_OPEN, noRatePreset);
    expect(spread.minDays).toBe(1.75);
    expect(spread.maxDays).toBe(13);
    expect(spread.minMoney).toBeUndefined();
    expect(spread.maxMoney).toBeUndefined();
    expect("minMoney" in spread).toBe(false);
    expect("maxMoney" in spread).toBe(false);
  });

  it("sets openEnded true for null or 'more' pages and false for closed bands or exact counts", () => {
    expect(estimateSpread({ ...ALL_OPEN, pages: null }, PRESETS.mid).openEnded).toBe(true);
    expect(estimateSpread({ ...ALL_OPEN, pages: "more" }, PRESETS.mid).openEnded).toBe(true);
    expect(estimateSpread({ ...ALL_OPEN, pages: "1-2" }, PRESETS.mid).openEnded).toBe(false);
    expect(estimateSpread({ ...ALL_OPEN, pages: "3-5" }, PRESETS.mid).openEnded).toBe(false);
    expect(estimateSpread({ ...ALL_OPEN, pages: "6-8" }, PRESETS.mid).openEnded).toBe(false);
    expect(estimateSpread({ ...ALL_OPEN, pages: 4 }, PRESETS.mid).openEnded).toBe(false);

    // "more" caps maximum at 8 pages and keeps minDays <= maxDays.
    const moreSpread = estimateSpread(
      { pages: "more", orders: "none", contentBy: "you", hosting: "have" },
      PRESETS.mid,
    );
    expect(moreSpread.openEnded).toBe(true);
    expect(moreSpread.maxDays).toBe(0.75 + 8 * 0.75);
    expect(moreSpread.minDays).toBeLessThanOrEqual(moreSpread.maxDays);

    // Numeric pages > 8 clamp to the same 8-page cap with openEnded = true.
    const largeNumericSpread = estimateSpread(
      { pages: 30, orders: "none", contentBy: "you", hosting: "have" },
      PRESETS.mid,
    );
    expect(largeNumericSpread).toEqual(moreSpread);
  });

  it("handles mix content and concrete page counts", () => {
    // pages=4, orders="whatsapp"(0.25), contentBy="mix"(0.5 * 4 * 0.25 = 0.5), hosting="have"(0)
    // days = 0.75 + 4*0.75 + 0.25 + 0.5 + 0 = 4.5
    const spread = estimateSpread(
      { pages: 4, orders: "whatsapp", contentBy: "mix", hosting: "have" },
      PRESETS.mid,
    );
    expect(spread).toEqual({
      minDays: 4.5,
      maxDays: 4.5,
      openEnded: false,
      minMoney: 18000,
      maxMoney: 18000,
    });
  });
});

describe("spreadRemovedByQuestion and rankQuestionsBySpread", () => {
  it("computes worst-case spread removed for each decision", () => {
    // Current spread when all open: 13 - 1.75 = 11.25 days.
    // features: every answer fixes order days (0 width), leaving 7.5 days -> removed = 3.75.
    expect(spreadRemovedByQuestion(ALL_OPEN, PRESETS.mid, "features")).toBe(3.75);

    // pages: worst-case band is "6-8" (spread = 7.5) -> removed = 11.25 - 7.5 = 3.75.
    expect(spreadRemovedByQuestion(ALL_OPEN, PRESETS.mid, "pages")).toBe(3.75);

    // content_provider: worst-case answer is "me" (spread = 11.0) -> removed = 0.25.
    expect(spreadRemovedByQuestion(ALL_OPEN, PRESETS.mid, "content_provider")).toBe(0.25);

    // hosting_domain: either answer removes 0.25 -> removed = 0.25.
    expect(spreadRemovedByQuestion(ALL_OPEN, PRESETS.mid, "hosting_domain")).toBe(0.25);

    // budget & revisions always return 0.
    expect(spreadRemovedByQuestion(ALL_OPEN, PRESETS.mid, "budget")).toBe(0);
    expect(spreadRemovedByQuestion(ALL_OPEN, PRESETS.mid, "revisions")).toBe(0);

    // Already answered decisions remove 0.
    expect(
      spreadRemovedByQuestion({ ...ALL_OPEN, pages: "3-5" }, PRESETS.mid, "pages"),
    ).toBe(0);

    // orders: "none" stays 0 while orders: null costs at least WhatsApp (0.25).
    const noneOrders = estimateSpread({ ...ALL_OPEN, orders: "none" }, PRESETS.mid);
    expect(noneOrders.minDays).toBe(1.5);
    expect(noneOrders.minMoney).toBe(6000);
  });

  it("ranks pages and orders above content while keeping ALWAYS_ASK decisions", () => {
    const ranked = rankQuestionsBySpread(ALL_OPEN, PRESETS.mid);

    expect(ranked.indexOf("features")).toBeLessThan(ranked.indexOf("content_provider"));
    expect(ranked.indexOf("pages")).toBeLessThan(ranked.indexOf("content_provider"));

    for (const required of ALWAYS_ASK) {
      expect(ranked).toContain(required);
    }

    // Ties preserve original priority: pages before features (both 3.75),
    // content_provider before hosting_domain (both 0.25), and budget before revisions (both 0).
    expect(ranked).toEqual([
      "pages",
      "features",
      "content_provider",
      "hosting_domain",
      "budget",
      "revisions",
    ]);

    // Even if caller passes only scope-sizing questions, ALWAYS_ASK items are still included.
    const fromSubset = rankQuestionsBySpread(ALL_OPEN, PRESETS.mid, [
      "pages",
      "features",
      "content_provider",
    ]);
    for (const required of ALWAYS_ASK) {
      expect(fromSubset).toContain(required);
    }
  });
});

describe("budgetFlag", () => {
  it("flags below_estimate only when client max budget is strictly below spread.minMoney", () => {
    const spread = estimateSpread(
      { pages: "3-5", orders: "form", contentBy: "you", hosting: "setup" },
      PRESETS.mid,
    ); // minMoney = 15000

    expect(budgetFlag(10000, spread)).toBe("below_estimate");
    expect(budgetFlag(15000, spread)).toBeNull();
    expect(budgetFlag(20000, spread)).toBeNull();
    expect(budgetFlag(null, spread)).toBeNull();

    const noMoneySpread = estimateSpread(ALL_OPEN, {
      ...PRESETS.mid,
      dayRate: undefined,
    });
    expect(budgetFlag(1000, noMoneySpread)).toBeNull();
  });
});

describe("type-aware estimateSpread (T-04)", () => {
  it("preserves website rupees and adds item breakdown when kind is website", () => {
    const spread = estimateSpread(ALL_OPEN, PRESETS.mid, "website");
    expect(spread.minDays).toBe(1.75);
    expect(spread.maxDays).toBe(13);
    expect(spread.openEnded).toBe(true);
    expect(spread.minMoney).toBe(7000);
    expect(spread.maxMoney).toBe(52000);
    expect(spread.items).toEqual([
      { label: "Pages & setup", minDays: 1.5, maxDays: 6.75 },
      { label: "Ordering / features", minDays: 0.25, maxDays: 4 },
      { label: "Content preparation", minDays: 0, maxDays: 2 },
      { label: "Hosting & domain setup", minDays: 0, maxDays: 0.25 },
    ]);
  });

  it("returns days-only spread with items and no rupee figures for non-website kinds", () => {
    const nonRateKinds: readonly ProjectKind[] = [
      "web_app",
      "mobile_app",
      "design_branding",
    ];

    for (const kind of nonRateKinds) {
      const template = getProjectTemplate(kind);
      expect(template.estimateModel.hasRates).toBe(false);

      const openSpread = estimateSpread(ALL_OPEN, PRESETS.studio, kind);
      expect(openSpread.minMoney).toBeUndefined();
      expect(openSpread.maxMoney).toBeUndefined();
      expect("minMoney" in openSpread).toBe(false);
      expect("maxMoney" in openSpread).toBe(false);
      expect(openSpread.openEnded).toBe(true);
      expect(openSpread.items).toEqual(
        template.estimateModel.items.map(({ label, minDays, maxDays }) => ({
          label,
          minDays,
          maxDays,
        })),
      );
      expect(budgetFlag(1000, openSpread)).toBeNull();
    }
  });

  it("narrows non-website spread ranges from confirmed scope, platform, and revisions", () => {
    const webApp = estimateSpread(
      { ...ALL_OPEN, scope: "low", platform: "low", revisions: "1" },
      PRESETS.mid,
      "web_app",
    );
    expect(webApp).toEqual({
      minDays: 5,
      maxDays: 9,
      openEnded: false,
      items: [
        { label: "Core modules, API & auth", minDays: 3, maxDays: 6.25 },
        { label: "Responsive & browser coverage", minDays: 1, maxDays: 1.75 },
        { label: "QA & revision rounds", minDays: 1, maxDays: 1 },
      ],
    });
    expect(budgetFlag(500, webApp)).toBeNull();

    const mobileApp = estimateSpread(
      { ...ALL_OPEN, scope: "mid", platform: "high", revisions: "2" },
      PRESETS.studio,
      "mobile_app",
    );
    expect(mobileApp).toEqual({
      minDays: 12.75,
      maxDays: 18.5,
      openEnded: false,
      items: [
        { label: "App screens & backend integration", minDays: 7.5, maxDays: 11.5 },
        { label: "Platform builds & store prep", minDays: 3.5, maxDays: 5 },
        { label: "Testing & revision rounds", minDays: 1.75, maxDays: 2 },
      ],
    });
    expect(mobileApp.minMoney).toBeUndefined();
    expect(mobileApp.maxMoney).toBeUndefined();

    const design = estimateSpread(
      { ...ALL_OPEN, scope: "low", platform: "mid", revisions: "1" },
      PRESETS.student,
      "design_branding",
    );
    expect(design).toEqual({
      minDays: 2.25,
      maxDays: 4.25,
      openEnded: false,
      items: [
        { label: "Concepts & design deliverables", minDays: 1, maxDays: 2.5 },
        { label: "Export formats & print prep", minDays: 0.75, maxDays: 1.25 },
        { label: "Revision rounds", minDays: 0.5, maxDays: 0.5 },
      ],
    });
    expect(design.minMoney).toBeUndefined();
    expect(design.maxMoney).toBeUndefined();
  });
});
