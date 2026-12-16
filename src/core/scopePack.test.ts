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
    expect(pack.paymentMilestones).toEqual([
      "Payment terms: 50% advance, 50% on delivery",
    ]);
    expect(pack.budget).toEqual(["Budget: ₹10–20k"]);
    expect(pack.assumptions).toEqual([
      "Who provides the content: client provides text and photos",
      "Hosting and domain: client already has them",
      "Maintenance after launch: To be confirmed",
    ]);
    expect(pack.openQuestions).toEqual([
      'Design style: "we want something modern and simple" (vague style words)',
    ]);

    const whatsapp = formatWhatsAppApprovalMessage(pack);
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
    const mobileBrief = buildBrief(points, mobileChecklist);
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
    expect(
      mobilePack.assumptions.some((line) => /maintenance/i.test(line)),
    ).toBe(true);

    const brandingChecklist = buildChecklist(points, true, false, [], "branding");
    const brandingBrief = buildBrief(points, brandingChecklist);
    const brandingPack = buildScopePack({
      brief: brandingBrief,
      checklist: brandingChecklist,
    });

    expect(
      brandingPack.assumptions.some((line) => /hosting/i.test(line)),
    ).toBe(false);
    expect(
      brandingPack.assumptions.some((line) => /maintenance/i.test(line)),
    ).toBe(false);
    expect(brandingPack.assumptions).toEqual([
      "Who provides the content: To be confirmed",
    ]);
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
});
