import { describe, expect, it } from "vitest";
import { briefToMarkdown, briefToPlainText } from "../src/core/brief";
import type { ProjectKind } from "../src/core/projectKind";
import { getProjectTemplate } from "../src/core/projectTemplates";
import { formatQuestionsMessage } from "../src/core/questions";
import {
  budgetFlag,
  estimateSpread,
  PRESETS,
  rankQuestionsBySpread,
  spreadRemovedByQuestion,
  type RatePreset,
  type RevisionsTier,
  type SpreadInput,
  type SpreadTier,
} from "../src/core/spread";
import {
  deriveSpreadInput,
  orderQuestionsBySpread,
  parseBudgetMaxRupees,
  runPipeline,
} from "../src/pipeline";

const PAGE_OPTS: SpreadInput["pages"][] = ["1-2", "3-5", "6-8", "more", 4, null];
const ORDER_OPTS: SpreadInput["orders"][] = [
  "none",
  "whatsapp",
  "form",
  "payment",
  null,
];
const CONTENT_OPTS: SpreadInput["contentBy"][] = ["you", "mix", "me", null];
const HOSTING_OPTS: SpreadInput["hosting"][] = ["have", "setup", null];

const PRESET_LIST: RatePreset[] = [
  PRESETS.student,
  PRESETS.mid,
  PRESETS.studio,
  {
    name: "Days only",
    setupDays: 0.5,
    perPageDays: 0.5,
    contentPerPageDays: 0.25,
    orders: { whatsapp: 0.25, form: 0.5, payment: 2 },
    hostingSetupDays: 0.5,
  },
];

describe("scope spread properties & isolation", () => {
  it("invariant: minDays <= maxDays and minMoney <= maxMoney across all input & preset combinations", () => {
    for (const preset of PRESET_LIST) {
      for (const pages of PAGE_OPTS) {
        for (const orders of ORDER_OPTS) {
          for (const contentBy of CONTENT_OPTS) {
            for (const hosting of HOSTING_OPTS) {
              const spread = estimateSpread(
                { pages, orders, contentBy, hosting },
                preset,
              );
              expect(spread.minDays).toBeLessThanOrEqual(spread.maxDays);
              expect(spread.minDays).toBeGreaterThanOrEqual(0);
              if (
                spread.minMoney !== undefined &&
                spread.maxMoney !== undefined
              ) {
                expect(spread.minMoney).toBeLessThanOrEqual(spread.maxMoney);
              }
            }
          }
        }
      }
    }
  });

  it("invariant: monotonic — making any confirmed field open (null) never shrinks spread width", () => {
    for (const preset of PRESET_LIST) {
      for (const pages of PAGE_OPTS) {
        for (const orders of ORDER_OPTS) {
          for (const contentBy of CONTENT_OPTS) {
            for (const hosting of HOSTING_OPTS) {
              const base: SpreadInput = { pages, orders, contentBy, hosting };
              const baseSpread = estimateSpread(base, preset);
              const baseWidth = baseSpread.maxDays - baseSpread.minDays;

              const relaxations: {
                moreOpen: SpreadInput;
                checkEndpointContainment: boolean;
              }[] = [
                { moreOpen: { ...base, pages: null }, checkEndpointContainment: true },
                // orders: "none" means no ordering requested, whereas orders: null means ordering requested (method unknown).
                {
                  moreOpen: { ...base, orders: null },
                  checkEndpointContainment: base.orders !== "none",
                },
                {
                  moreOpen: { ...base, contentBy: null },
                  checkEndpointContainment: true,
                },
                {
                  moreOpen: { ...base, hosting: null },
                  checkEndpointContainment: true,
                },
              ];

              for (const { moreOpen, checkEndpointContainment } of relaxations) {
                const openSpread = estimateSpread(moreOpen, preset);
                const openWidth = openSpread.maxDays - openSpread.minDays;
                expect(openWidth).toBeGreaterThanOrEqual(baseWidth - 1e-9);
                if (checkEndpointContainment) {
                  expect(openSpread.minDays).toBeLessThanOrEqual(
                    baseSpread.minDays + 1e-9,
                  );
                  expect(openSpread.maxDays).toBeGreaterThanOrEqual(
                    baseSpread.maxDays - 1e-9,
                  );
                }
              }
            }
          }
        }
      }
    }
  });

  it(
    "clamps confirmed numeric pages > 8 to the 8-page cap so spread width stays monotonic against pages=null",
    () => {
      const confirmedLarge: SpreadInput = {
        pages: 30,
        orders: "none",
        contentBy: null,
        hosting: "have",
      };
      const moreOpen: SpreadInput = {
        ...confirmedLarge,
        pages: null,
      };
      const largeSpread = estimateSpread(confirmedLarge, PRESETS.student);
      const openSpread = estimateSpread(moreOpen, PRESETS.student);
      const wConfirmed = largeSpread.maxDays - largeSpread.minDays;
      const wOpen = openSpread.maxDays - openSpread.minDays;
      expect(wOpen).toBeGreaterThanOrEqual(wConfirmed);
      expect(largeSpread.openEnded).toBe(true);
    },
  );

  it("spreadRemovedByQuestion is >= 0 and rankQuestionsBySpread preserves ALWAYS_ASK", () => {
    const input: SpreadInput = {
      pages: null,
      orders: null,
      contentBy: null,
      hosting: null,
    };
    const decisions = [
      "pages",
      "features",
      "content_provider",
      "hosting_domain",
      "budget",
      "revisions",
    ] as const;

    for (const preset of PRESET_LIST) {
      for (const d of decisions) {
        expect(spreadRemovedByQuestion(input, preset, d)).toBeGreaterThanOrEqual(
          0,
        );
      }
      const ranked = rankQuestionsBySpread(input, preset, ["pages"]);
      expect(ranked).toContain("budget");
      expect(ranked).toContain("revisions");
      expect(ranked).toContain("hosting_domain");
    }
  });

  it("spread figures and warnings NEVER appear in brief or question text", () => {
    const request =
      "We need a website with online ordering. Budget is 5000. We want 4 pages.";
    const res = runPipeline(request, {
      ok: true,
      points: [
        {
          decision: "deliverable",
          value: "website",
          suggested_label: "confirmed",
          quotes: ["website"],
        },
        {
          decision: "pages",
          value: "4",
          suggested_label: "confirmed",
          quotes: ["4 pages"],
        },
        {
          decision: "budget",
          value: "5000",
          suggested_label: "confirmed",
          quotes: ["Budget is 5000"],
        },
      ],
    });

    const spreadInput = deriveSpreadInput(request, res.checklist);
    const spread = estimateSpread(spreadInput, PRESETS.studio);
    const budgetMax = parseBudgetMaxRupees(res.checklist);
    const flag = budgetFlag(budgetMax, spread);
    expect(flag).toBe("below_estimate");

    const orderedQuestions = orderQuestionsBySpread(
      res.checklist,
      spreadInput,
      PRESETS.studio,
    );
    expect(formatQuestionsMessage(orderedQuestions).includes("More questions (optional):")).toBe(orderedQuestions.length > 6);

    const clientFacingOutputs = [
      briefToPlainText(res.brief),
      briefToMarkdown(res.brief),
      formatQuestionsMessage(orderedQuestions),
    ];

    const forbiddenStrings = [
      "your estimate",
      "below_estimate",
      "Range width",
      "Day rate",
      PRESETS.studio.name,
      String(spread.minMoney),
      String(spread.maxMoney),
    ];

    for (const output of clientFacingOutputs) {
      for (const forbidden of forbiddenStrings) {
        expect(output.toLowerCase()).not.toContain(forbidden.toLowerCase());
      }
    }
  });
});

const TIER_OPTS: (SpreadTier | null)[] = ["low", "mid", "high", null];
const REVISION_OPTS: (RevisionsTier | null)[] = ["1", "2", "3+", null];
const NON_RATE_KINDS: readonly ProjectKind[] = [
  "web_app",
  "mobile_app",
  "design_branding",
];

describe("non-website spread invariants (no ₹ without rates)", () => {
  it("invariant: minMoney/maxMoney stay undefined, items stay populated, and budgetFlag is null across all non-website kinds and presets", () => {
    const emptyBase: SpreadInput = {
      pages: null,
      orders: null,
      contentBy: null,
      hosting: null,
    };

    for (const kind of NON_RATE_KINDS) {
      expect(getProjectTemplate(kind).estimateModel.hasRates).toBe(false);
      for (const preset of PRESET_LIST) {
        for (const scope of TIER_OPTS) {
          for (const platform of TIER_OPTS) {
            for (const revisions of REVISION_OPTS) {
              const spread = estimateSpread(
                { ...emptyBase, scope, platform, revisions },
                preset,
                kind,
              );
              expect(spread.minDays).toBeGreaterThanOrEqual(0);
              expect(spread.minDays).toBeLessThanOrEqual(spread.maxDays);
              expect(spread.minMoney).toBeUndefined();
              expect(spread.maxMoney).toBeUndefined();
              expect("minMoney" in spread).toBe(false);
              expect("maxMoney" in spread).toBe(false);
              expect(spread.items?.length).toBeGreaterThan(0);
              expect(budgetFlag(1000, spread)).toBeNull();
            }
          }
        }
      }
    }
  });

  it("invariant: monotonic — making scope, platform, or revisions open (null) never shrinks non-website spread width", () => {
    const emptyBase: SpreadInput = {
      pages: null,
      orders: null,
      contentBy: null,
      hosting: null,
    };

    for (const kind of NON_RATE_KINDS) {
      for (const scope of TIER_OPTS) {
        for (const platform of TIER_OPTS) {
          for (const revisions of REVISION_OPTS) {
            const base: SpreadInput = { ...emptyBase, scope, platform, revisions };
            const baseSpread = estimateSpread(base, PRESETS.mid, kind);
            const baseWidth = baseSpread.maxDays - baseSpread.minDays;

            const relaxations: SpreadInput[] = [
              { ...base, scope: null },
              { ...base, platform: null },
              { ...base, revisions: null },
            ];
            for (const moreOpen of relaxations) {
              const openSpread = estimateSpread(moreOpen, PRESETS.mid, kind);
              const openWidth = openSpread.maxDays - openSpread.minDays;
              expect(openWidth).toBeGreaterThanOrEqual(baseWidth - 1e-9);
              expect(openSpread.minDays).toBeLessThanOrEqual(
                baseSpread.minDays + 1e-9,
              );
              expect(openSpread.maxDays).toBeGreaterThanOrEqual(
                baseSpread.maxDays - 1e-9,
              );
            }
          }
        }
      }
    }
  });
});
