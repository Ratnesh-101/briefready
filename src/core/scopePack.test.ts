import { describe, expect, it } from "vitest";
import { buildBrief, type Brief } from "./brief";
import { applyBriefEdits } from "./briefEdits";
import { buildChecklist } from "./checklist";
import {
  buildScopePack,
  findPerspectiveLeaks,
  formatWhatsAppApprovalMessage,
  parseApprovalCommand,
} from "./scopePack";
import type { ProjectKind } from "./projectKind";
import { PRESETS, estimateSpread } from "./spread";
import type { Decision, Label, SubLabel, VerifiedPoint } from "./verifier";

function makePoint(
  overrides: Partial<VerifiedPoint> & {
    id: string;
    decision: Decision;
    value: string;
    label: Label;
    subLabel?: SubLabel;
    fromReply?: boolean;
  },
): VerifiedPoint & { fromReply?: boolean } {
  return {
    quotes: [overrides.value],
    spans: [{ start: 0, end: overrides.value.length }],
    snapped: false,
    ...overrides,
  };
}

function buildBakeryFixture() {
  const points: (VerifiedPoint & { fromReply?: boolean })[] = [
    makePoint({
      id: "p1",
      decision: "deliverable",
      value: "website for my bakery",
      label: "confirmed",
    }),
    makePoint({
      id: "p2",
      decision: "pages",
      value: "3–5",
      label: "confirmed",
      fromReply: true,
    }),
    makePoint({
      id: "p3",
      decision: "features",
      value: "menu and contact form",
      label: "confirmed",
    }),
    makePoint({
      id: "p4",
      decision: "deadline",
      value: "15 Jan",
      label: "confirmed",
    }),
    makePoint({
      id: "p5",
      decision: "budget",
      value: "₹10–20k",
      label: "confirmed",
      fromReply: true,
    }),
    makePoint({
      id: "p6",
      decision: "revisions",
      value: "2",
      label: "confirmed",
      fromReply: true,
    }),
    makePoint({
      id: "p7",
      decision: "content_provider",
      value: "You'll send them",
      label: "confirmed",
      fromReply: true,
    }),
    makePoint({
      id: "p8",
      decision: "payment_terms",
      value: "50% advance, 50% on delivery",
      label: "confirmed",
      fromReply: true,
    }),
    makePoint({
      id: "p9",
      decision: "hosting_domain",
      value: "I already have them",
      label: "confirmed",
      fromReply: true,
    }),
    makePoint({
      id: "p10",
      decision: "platform",
      value: "mobile app",
      label: "confirmed",
      subLabel: "excluded",
    }),
    makePoint({
      id: "p11",
      decision: "design_style",
      value: "modern and simple",
      label: "unclear",
      quotes: ["we want something modern and simple"],
      reason: "vague style words",
    }),
  ];

  const checklist = buildChecklist(points, true, false, [], "website");
  const brief = buildBrief(points, checklist);
  return { points, checklist, brief };
}

describe("buildScopePack", () => {
  it("maintains 100% parity with displayedBrief and excludes internal Your terms / estimate / presets / budgetFlag", () => {
    const { checklist, brief } = buildBakeryFixture();
    const spread = estimateSpread(
      { pages: "3-5", orders: "form", contentBy: "you", hosting: "have" },
      PRESETS.studio,
    );

    const pack = buildScopePack({
      brief,
      checklist,
      briefVersion: "v2",
      includeEstimate: false,
      spread,
    });

    expect(pack.code).toMatch(/^BR-[0-9A-F]{4}$/);
    expect(pack.briefVersion).toBe("v2");
    expect(pack.includeEstimate).toBe(false);
    expect(pack.estimate).toBeUndefined();
    expect(pack.approvalStatus).toBe("pending");

    expect(pack.project).toEqual(["website for a bakery"]);
    expect(pack.timeline).toEqual(["15 Jan"]);
    expect(pack.scope).toContain("menu and contact form");
    expect(pack.scope).toContain("Pages: 3–5");
    expect(pack.outOfScope).toEqual(["Not included: mobile app"]);
    expect(pack.revisions).toEqual(["Revisions: 2 rounds"]);
    expect(pack.paymentMilestones).toEqual([]);
    expect(pack.budget).toEqual(["Budget: ₹10–20k"]);
    // The confirmed content line is shown once, under Scope; Assumptions keeps only what is not confirmed.
    expect(pack.assumptions).toEqual(["Maintenance after launch: To be confirmed"]);
    expect(pack.openQuestions).toEqual([
      'Design style: "we want something modern and simple" (vague style words)',
    ]);

    const whatsapp = formatWhatsAppApprovalMessage(pack);
    expect(whatsapp).toContain("recorded in this browser only");
    expect(whatsapp).toContain("not a signed agreement");
    const combinedText = `${JSON.stringify(pack.sections)}\n${whatsapp}`;

    expect(combinedText).not.toContain("Your terms");
    expect(combinedText).not.toContain("add to your quote");
    expect(combinedText).not.toContain("your estimate");
    expect(combinedText).not.toContain(PRESETS.studio.name);
    expect(combinedText).not.toContain("below_estimate");
    expect(combinedText).not.toContain(String(spread.minDays));
    expect(combinedText).not.toContain(String(spread.maxDays));
    expect(combinedText).not.toContain("26,400");
    expect(combinedText).not.toContain("36,000");
    expect(combinedText).not.toContain("Estimated effort");
    expect(combinedText).not.toContain("Estimated fee");
  });

  it("emits neutral Estimated effort and optional Estimated fee only when includeEstimate is true", () => {
    const { checklist, brief } = buildBakeryFixture();

    const spreadWithMoney = estimateSpread(
      { pages: "3-5", orders: "form", contentBy: "you", hosting: "setup" },
      PRESETS.mid,
    );
    const packWithMoney = buildScopePack({
      brief,
      checklist,
      briefVersion: "v2",
      includeEstimate: true,
      spread: spreadWithMoney,
    });

    expect(packWithMoney.includeEstimate).toBe(true);
    expect(packWithMoney.estimate).toEqual({
      effortText: "3.75–5.25 days",
      feeText: "₹15,000–₹21,000",
    });

    const estimateSection = packWithMoney.sections.find(
      (s) => s.heading === "Estimate",
    );
    expect(estimateSection?.lines).toEqual([
      "Estimated effort: 3.75–5.25 days",
      "Estimated fee: ₹15,000–₹21,000",
    ]);

    const whatsappWithMoney = formatWhatsAppApprovalMessage(packWithMoney);
    expect(whatsappWithMoney).toContain("Estimated effort: 3.75–5.25 days");
    expect(whatsappWithMoney).toContain("Estimated fee: ₹15,000–₹21,000");
    expect(whatsappWithMoney).not.toContain("your estimate");
    expect(whatsappWithMoney).not.toContain(PRESETS.mid.name);

    const daysOnlySpread = {
      minDays: 4,
      maxDays: 7,
      openEnded: false,
      minMoney: undefined,
      maxMoney: undefined,
    };
    const packDaysOnly = buildScopePack({
      brief,
      checklist,
      briefVersion: "v2",
      includeEstimate: true,
      spread: daysOnlySpread,
    });

    expect(packDaysOnly.estimate).toEqual({
      effortText: "4–7 days",
    });
    expect(packDaysOnly.estimate?.feeText).toBeUndefined();

    const daysOnlySection = packDaysOnly.sections.find(
      (s) => s.heading === "Estimate",
    );
    expect(daysOnlySection?.lines).toEqual(["Estimated effort: 4–7 days"]);
    expect(formatWhatsAppApprovalMessage(packDaysOnly)).not.toContain(
      "Estimated fee",
    );
  });

  it("omits hosting assumptions when hosting_domain is notApplicable (and maintenance on branding)", () => {
    const points: VerifiedPoint[] = [
      makePoint({
        id: "p1",
        decision: "deliverable",
        value: "mobile app for retail orders",
        label: "confirmed",
      }),
    ];

    const mobileChecklist = buildChecklist(points, true, false, [], "mobile_app");
    const mobileBrief = buildBrief(points, mobileChecklist, "mobile_app");
    const mobilePack = buildScopePack({
      brief: mobileBrief,
      checklist: mobileChecklist,
    });

    expect(
      mobilePack.assumptions.some((line) => /hosting/i.test(line)),
    ).toBe(false);
    expect(
      mobilePack.checklist.some((line) => /hosting/i.test(line)),
    ).toBe(false);
    expect(mobilePack.assumptions).toEqual([
      "App updates & support: To be confirmed",
    ]);

    const brandingChecklist = buildChecklist(points, true, false, [], "design_branding");
    const brandingBrief = buildBrief(points, brandingChecklist, "design_branding");
    const brandingPack = buildScopePack({
      brief: brandingBrief,
      checklist: brandingChecklist,
    });

    expect(
      brandingPack.assumptions.some((line) => /hosting/i.test(line)),
    ).toBe(false);
    expect(
      brandingPack.assumptions.some((line) => /maintenance|updates & support/i.test(line)),
    ).toBe(false);
    expect(brandingPack.assumptions).toEqual([]);

    const contentOnlyChecklist = brandingChecklist.map((item) =>
      item.decision === "content_provider"
        ? {
            decision: item.decision,
            title: item.title,
            status: item.status,
            points: item.points,
          }
        : item,
    );
    const contentOnlyBrief = buildBrief(points, contentOnlyChecklist, "design_branding");
    const contentOnlyPack = buildScopePack({
      brief: contentOnlyBrief,
      checklist: contentOnlyChecklist,
    });
    expect(contentOnlyPack.assumptions).toEqual([
      "Who provides the content: To be confirmed",
    ]);
  });

  it("derives assumptions, revisions, payment milestones, and budget by decision across all four project kinds (with and without brief keys)", () => {
    const cases: {
      kind: ProjectKind;
      points: (VerifiedPoint & { fromReply?: boolean })[];
      expectedAssumptions: string[];
      expectedMinimalAssumptions?: string[];
      expectedKeylessAssumptions?: string[];
      expectedRevisions: string[];
      expectedPaymentMilestones: string[];
      expectedBudget: string[];
      expectedChecklistTitles: string[];
      omittedChecklistTitles: string[];
    }[] = [
      {
        kind: "website",
        points: [
          makePoint({
            id: "p1",
            decision: "deliverable",
            value: "website for my bakery",
            label: "confirmed",
          }),
          makePoint({
            id: "p2",
            decision: "content_provider",
            value: "You'll send them",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p3",
            decision: "hosting_domain",
            value: "I already have them",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p4",
            decision: "revisions",
            value: "2",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p5",
            decision: "payment_terms",
            value: "50% advance, 50% on delivery",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p6",
            decision: "budget",
            value: "₹10–20k",
            label: "confirmed",
            fromReply: true,
          }),
        ],
        expectedAssumptions: [
          "Maintenance after launch: To be confirmed",
        ],
        // Without line keys the pack cannot tell which decision a Scope line belongs to, so it falls back to comparing text.
        expectedKeylessAssumptions: [
          "Who provides the content: client provides text and photos",
          "Maintenance after launch: To be confirmed",
        ],
        expectedMinimalAssumptions: [
          "Who provides the content: To be confirmed",
          "Hosting and domain: To be confirmed",
          "Maintenance after launch: To be confirmed",
        ],
        expectedRevisions: ["Revisions: 2 rounds"],
        expectedPaymentMilestones: [
          "Payment terms: 50% advance, 50% on delivery",
        ],
        expectedBudget: ["Budget: ₹10–20k"],
        expectedChecklistTitles: [
          "Pages / size",
          "Who provides the content",
          "Hosting and domain",
          "Maintenance after launch",
        ],
        omittedChecklistTitles: ["Modules & workflows"],
      },
      {
        kind: "web_app",
        points: [
          makePoint({
            id: "p1",
            decision: "deliverable",
            value: "CRM web app",
            label: "confirmed",
          }),
          makePoint({
            id: "p2",
            decision: "scope",
            value: "Core modules plus admin panel",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p3",
            decision: "revisions",
            value: "2",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p4",
            decision: "payment_terms",
            value: "50% advance, 50% on delivery",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p5",
            decision: "budget",
            value: "₹20–40k",
            label: "confirmed",
            fromReply: true,
          }),
        ],
        expectedAssumptions: [
          "Ongoing support & maintenance: To be confirmed",
        ],
        expectedRevisions: ["Revisions: 2 rounds"],
        expectedPaymentMilestones: [
          "Payment terms: 50% advance, 50% on delivery",
        ],
        expectedBudget: ["Budget: ₹20–40k"],
        expectedChecklistTitles: [
          "Modules & workflows",
          "Browsers & devices",
          "Ongoing support & maintenance",
        ],
        omittedChecklistTitles: [
          "Pages / size",
          "Who provides the content",
          "Hosting and domain",
        ],
      },
      {
        kind: "mobile_app",
        points: [
          makePoint({
            id: "p1",
            decision: "deliverable",
            value: "mobile app for retail orders",
            label: "confirmed",
          }),
          makePoint({
            id: "p2",
            decision: "platform",
            value: "Android and iOS",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p3",
            decision: "revisions",
            value: "3 or more",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p4",
            decision: "payment_terms",
            value: "Milestones",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p5",
            decision: "budget",
            value: "above ₹40k",
            label: "confirmed",
            fromReply: true,
          }),
        ],
        expectedAssumptions: ["App updates & support: To be confirmed"],
        expectedRevisions: ["Revisions: 3 or more rounds"],
        expectedPaymentMilestones: ["Payment terms: by milestones"],
        expectedBudget: ["Budget: above ₹40k"],
        expectedChecklistTitles: [
          "Target platforms (Android / iOS)",
          "App screens & backend scope",
          "App updates & support",
        ],
        omittedChecklistTitles: [
          "Pages / size",
          "Who provides the content",
          "Hosting and domain",
        ],
      },
      {
        kind: "design_branding",
        points: [
          makePoint({
            id: "p1",
            decision: "deliverable",
            value: "logo and brand identity",
            label: "confirmed",
          }),
          makePoint({
            id: "p2",
            decision: "scope",
            value: "Logo plus brand colours and fonts",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p3",
            decision: "revisions",
            value: "1",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p4",
            decision: "payment_terms",
            value: "100% on delivery",
            label: "confirmed",
            fromReply: true,
          }),
          makePoint({
            id: "p5",
            decision: "budget",
            value: "under ₹10k",
            label: "confirmed",
            fromReply: true,
          }),
        ],
        expectedAssumptions: [],
        expectedRevisions: ["Revisions: 1 round"],
        expectedPaymentMilestones: ["Payment terms: 100% on delivery"],
        expectedBudget: ["Budget: under ₹10k"],
        expectedChecklistTitles: [
          "Design deliverables",
          "File formats & sizes",
          "Visual style & colours",
        ],
        omittedChecklistTitles: [
          "Pages / size",
          "Who provides the content",
          "Hosting and domain",
          "Maintenance after launch",
          "App updates & support",
          "Ongoing support & maintenance",
        ],
      },
    ];

    for (const testCase of cases) {
      const checklist = buildChecklist(
        testCase.points,
        true,
        false,
        [],
        testCase.kind,
      );
      const keyedBrief = buildBrief(testCase.points, checklist, testCase.kind);
      const keylessBrief: Brief = {
        sections: keyedBrief.sections.map(({ heading, lines }) => ({
          heading,
          lines,
        })),
      };

      for (const briefVariant of [keyedBrief, keylessBrief]) {
        const pack = buildScopePack({ brief: briefVariant, checklist });

        expect(pack.assumptions).toEqual(
          briefVariant === keylessBrief
            ? (testCase.expectedKeylessAssumptions ?? testCase.expectedAssumptions)
            : testCase.expectedAssumptions,
        );
        expect(pack.revisions).toEqual(testCase.expectedRevisions);
        // A payment line that is already shown in Scope is not repeated under Payment milestones.
        expect(pack.paymentMilestones).toEqual(
          testCase.expectedPaymentMilestones.filter(
            (line) => !pack.scope.includes(line),
          ),
        );
        expect(pack.budget).toEqual(testCase.expectedBudget);

        for (const title of testCase.expectedChecklistTitles) {
          expect(
            pack.checklist.some((line) => line.includes(`${title}:`)),
          ).toBe(true);
        }
        for (const title of testCase.omittedChecklistTitles) {
          expect(
            pack.checklist.some((line) => line.includes(`${title}:`)),
          ).toBe(false);
        }

        expect(findPerspectiveLeaks(formatWhatsAppApprovalMessage(pack))).toEqual(
          [],
        );
      }

      const minimalPoints = testCase.points.slice(0, 1);
      const minimalChecklist = buildChecklist(
        minimalPoints,
        true,
        false,
        [],
        testCase.kind,
      );
      const minimalBrief = buildBrief(
        minimalPoints,
        minimalChecklist,
        testCase.kind,
      );
      const minimalPack = buildScopePack({
        brief: minimalBrief,
        checklist: minimalChecklist,
      });

      expect(minimalPack.revisions).toEqual([
        "Rounds of revisions: To be confirmed",
      ]);
      expect(minimalPack.paymentMilestones).toEqual([
        "Payment terms: To be confirmed",
      ]);
      expect(minimalPack.budget).toEqual([]);
      expect(minimalPack.assumptions).toEqual(
        testCase.expectedMinimalAssumptions ??
          testCase.expectedAssumptions.map((line) =>
            line.replace(/: .+$/, ": To be confirmed"),
          ),
      );
    }
  });

  it("computes deterministic BR-XXXX hash that changes on brief edit, reply update, and opt-in toggle, but not on approval", () => {
    const { checklist, brief } = buildBakeryFixture();
    const spread = estimateSpread(
      { pages: "3-5", orders: "form", contentBy: "you", hosting: "have" },
      PRESETS.mid,
    );

    const basePackA = buildScopePack({
      brief,
      checklist,
      briefVersion: "v1",
      includeEstimate: false,
      spread,
    });
    const basePackB = buildScopePack({
      brief,
      checklist,
      briefVersion: "v1",
      includeEstimate: false,
      spread,
    });
    expect(basePackA.code).toBe(basePackB.code);

    const approvedPack = buildScopePack({
      brief,
      checklist,
      briefVersion: "v1",
      includeEstimate: false,
      spread,
      approval: { code: basePackA.code, approvedAt: 1700000000000 },
    });
    expect(approvedPack.code).toBe(basePackA.code);
    expect(approvedPack.approvalStatus).toBe("approved");

    const editedBrief = applyBriefEdits(brief, {
      "deliverable:p1": "website for an artisan bakery",
    });
    const editedPack = buildScopePack({
      brief: editedBrief,
      checklist,
      briefVersion: "v1",
      includeEstimate: false,
      spread,
      approval: { code: basePackA.code, approvedAt: 1700000000000 },
    });
    expect(editedPack.code).not.toBe(basePackA.code);
    expect(editedPack.approvalStatus).toBe("stale");
    expect(editedPack.project).toEqual(["website for an artisan bakery"]);

    const v2Pack = buildScopePack({
      brief,
      checklist,
      briefVersion: "v2",
      includeEstimate: false,
      spread,
    });
    expect(v2Pack.code).not.toBe(basePackA.code);

    const optInPack = buildScopePack({
      brief,
      checklist,
      briefVersion: "v1",
      includeEstimate: true,
      spread,
    });
    expect(optInPack.code).not.toBe(basePackA.code);
  });

  it("neutralizes internal '(overridden by you: ...)' markers if present in displayedBrief", () => {
    const { checklist, brief } = buildBakeryFixture();
    const overriddenBrief: Brief = {
      sections: brief.sections.map((section) =>
        section.heading === "Timeline"
          ? {
              ...section,
              lines: ["15 Jan (overridden by you: client confirmed on call)"],
            }
          : section,
      ),
    };

    const pack = buildScopePack({ brief: overriddenBrief, checklist });
    expect(pack.timeline).toEqual([
      "15 Jan (note: client confirmed on call)",
    ]);
    expect(findPerspectiveLeaks(formatWhatsAppApprovalMessage(pack))).toEqual(
      [],
    );
  });
});

describe("parseApprovalCommand", () => {
  it("matches APPROVE BR-XXXX case-insensitively and ignores surrounding whitespace or punctuation", () => {
    expect(parseApprovalCommand("APPROVE BR-1A2B", "BR-1A2B")).toEqual({
      kind: "approved",
      code: "BR-1A2B",
    });
    expect(parseApprovalCommand("  approve br-1a2b. ", "BR-1A2B")).toEqual({
      kind: "approved",
      code: "BR-1A2B",
    });
    expect(parseApprovalCommand("Approve BR-1A2B?", "BR-1A2B")).toEqual({
      kind: "none",
    });
  });

  it("rejects wrong and stale codes without treating normal replies as approvals", () => {
    expect(parseApprovalCommand("APPROVE BR-9999", "BR-1A2B")).toEqual({
      kind: "rejected",
      reason: "wrong_code",
      submittedCode: "BR-9999",
      expectedCode: "BR-1A2B",
      message: "Code BR-9999 does not match the current scope pack (BR-1A2B).",
    });

    expect(
      parseApprovalCommand("APPROVE BR-0001", "BR-1A2B", "BR-0001"),
    ).toEqual({
      kind: "rejected",
      reason: "stale_code",
      submittedCode: "BR-0001",
      expectedCode: "BR-1A2B",
      message:
        "Code BR-0001 is for an earlier brief version. Reply with APPROVE BR-1A2B for the current scope pack.",
    });

    expect(parseApprovalCommand("APPROVE", "BR-1A2B")).toMatchObject({
      kind: "rejected",
      reason: "wrong_code",
      submittedCode: "",
      expectedCode: "BR-1A2B",
    });

    expect(parseApprovalCommand("1b 2a 3a", "BR-1A2B")).toEqual({
      kind: "none",
    });
    expect(
      parseApprovalCommand("Please do not approve BR-1A2B yet", "BR-1A2B"),
    ).toEqual({ kind: "none" });
  });
});

describe("findPerspectiveLeaks", () => {
  it("returns 0 hits across generated ScopePack sections and WhatsApp text (with quoted client spans stripped)", () => {
    const { checklist, brief } = buildBakeryFixture();
    const spread = estimateSpread(
      { pages: "3-5", orders: "form", contentBy: "you", hosting: "setup" },
      PRESETS.mid,
    );

    for (const includeEstimate of [false, true]) {
      const pack = buildScopePack({
        brief,
        checklist,
        briefVersion: "v2",
        includeEstimate,
        spread,
      });
      const sectionText = pack.sections
        .map((s) => [s.heading, ...s.lines].join("\n"))
        .join("\n\n");
      const whatsappText = formatWhatsAppApprovalMessage(pack);

      expect(findPerspectiveLeaks(sectionText)).toEqual([]);
      expect(findPerspectiveLeaks(whatsappText)).toEqual([]);
    }
  });

  it("flags English and Hinglish 1st/2nd person words while ignoring quoted client spans and normal English words", () => {
    expect(
      findPerspectiveLeaks(
        'Open questions: Design style: "I want my site clean, hum chahte hain" (vague)',
      ),
    ).toEqual([]);

    expect(
      findPerspectiveLeaks("iOS main page menu status client's email"),
    ).toEqual([]);

    expect(
      findPerspectiveLeaks(
        "I'll share our quote with you and your team for my project.",
      ),
    ).toEqual(["i'll", "our", "you", "your", "my"]);

    expect(
      findPerspectiveLeaks("Hum aapke liye main karunga mera kaam apna budget"),
    ).toEqual(["hum", "aapke", "main", "mera", "apna"]);
  });

  it("normalizes checklist fallback lines to third person while leaving user brief edits verbatim", () => {
    const points = [
      makePoint({
        id: "p1",
        decision: "deliverable",
        value: "website for my studio",
        label: "confirmed",
      }),
      makePoint({
        id: "p2",
        decision: "hosting_domain",
        value: "deployed to my hosting",
        label: "confirmed",
      }),
      makePoint({
        id: "p3",
        decision: "features",
        value: "contact form emails me",
        label: "confirmed",
      }),
    ];
    const checklist = buildChecklist(points, true, false);
    const brief = buildBrief(points, checklist);
    const editedBrief = applyBriefEdits(brief, {
      "features:p3": "I will review form submissions myself",
    });
    const briefWithoutChecklistSection: Brief = {
      sections: editedBrief.sections.filter(
        (s) => s.heading !== "Deliverables checklist",
      ),
    };

    const pack = buildScopePack({
      brief: briefWithoutChecklistSection,
      checklist,
    });

    // Hosting is confirmed, so it is shown once under Scope (not repeated under Assumptions) and is already in third person.
    expect(pack.assumptions.some((line) => line.startsWith("Hosting and domain"))).toBe(false);
    expect(pack.scope).toContain("deployed to the client's hosting");
    expect(findPerspectiveLeaks(pack.scope.filter((line) => !line.includes("I will review")).join("\n"))).toEqual([]);
    expect(findPerspectiveLeaks(pack.assumptions.join("\n"))).toEqual([]);
    expect(pack.scope).toContain("I will review form submissions myself");
  });

  it("does not repeat Scope lines in Assumptions or Payment milestones while keeping checklist ticks", () => {
    const points = [
      makePoint({
        id: "p1",
        decision: "deliverable",
        value: "bakery website",
        label: "confirmed",
      }),
      makePoint({
        id: "p2",
        decision: "hosting_domain",
        value: "freelancer sets them up",
        label: "confirmed",
        fromReply: true,
      }),
      makePoint({
        id: "p3",
        decision: "payment_terms",
        value: "50% advance, 50% on delivery",
        label: "confirmed",
        fromReply: true,
      }),
      makePoint({
        id: "p4",
        decision: "content_provider",
        value: "client provides text and photos",
        label: "confirmed",
        fromReply: true,
      }),
    ];
    const checklist = buildChecklist(points, true, false, [], "website");
    const brief = buildBrief(points, checklist);
    const pack = buildScopePack({ brief, checklist });

    // No line is shown both in Scope and in Assumptions or Payment milestones.
    const scopeSet = new Set(pack.scope);
    for (const line of [...pack.assumptions, ...pack.paymentMilestones]) {
      expect(scopeSet.has(line)).toBe(false);
    }
    expect(pack.checklist).toContain("[x] Hosting and domain: freelancer sets them up");
    expect(pack.checklist).toContain("[x] Payment terms: 50% advance, 50% on delivery");
  });
});
