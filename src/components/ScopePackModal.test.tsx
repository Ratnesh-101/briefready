import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildBrief } from "../core/brief";
import { buildChecklist } from "../core/checklist";
import { buildScopePack } from "../core/scopePack";
import { estimateSpread, PRESETS } from "../core/spread";
import type { Decision, Label, SubLabel, VerifiedPoint } from "../core/verifier";
import { ScopePackModal } from "./ScopePackModal";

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

function buildBakeryPackFixture(options?: {
  includeEstimate?: boolean;
  daysOnly?: boolean;
  approval?: { code: string; approvedAt: number; source?: "reply" | "manual" } | null;
}) {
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
  ];

  const checklist = buildChecklist(points, true, false, [], "website");
  const brief = buildBrief(points, checklist, "website");
  const spread = options?.daysOnly
    ? { minDays: 4, maxDays: 7, openEnded: false }
    : estimateSpread(
        { pages: "3-5", orders: "form", contentBy: "you", hosting: "have" },
        PRESETS.mid,
      );

  return buildScopePack({
    brief,
    checklist,
    briefVersion: "v2",
    includeEstimate: options?.includeEstimate ?? false,
    spread,
    approval: options?.approval ?? null,
  });
}

describe("ScopePackModal static markup", () => {
  it("renders dialog markup, opt-in estimate off by default, WhatsApp copy + fallback, approval badge, Print button, and .scope-pack-print-root", () => {
    const pack = buildBakeryPackFixture();

    const html = renderToStaticMarkup(
      createElement(ScopePackModal, {
        open: true,
        onClose: () => undefined,
        pack,
      }),
    );

    expect(html).toContain('class="scope-pack-backdrop scope-pack-open"');
    const backdropMatch = html.match(/<div[^>]*scope-pack-backdrop[^>]*>/);
    expect(backdropMatch).not.toBeNull();
    expect(backdropMatch?.[0]).not.toContain("hidden");
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="Close"');

    expect(html).toContain(pack.code);
    expect(html).toContain("Pending approval");
    expect(html).toContain(`awaiting APPROVE ${pack.code}`);

    expect(html).toContain("Include effort estimate in scope pack");
    const checkboxMatch = html.match(/<input[^>]*scope-pack-estimate-checkbox[^>]*>/);
    expect(checkboxMatch).not.toBeNull();
    expect(checkboxMatch?.[0]).not.toContain("checked");

    expect(html).toContain("Copy WhatsApp message");
    expect(html).toContain("WhatsApp approval message (manual copy)");
    expect(html).toContain(`Scope Pack (${pack.code})`);
    expect(html).toContain(`APPROVE ${pack.code}`);
    expect(html).toContain("Print / Save PDF");

    expect(html).toContain('class="scope-pack-print-root"');
    expect(html).toContain("website for a bakery");
    expect(html).toContain("menu and contact form");
    expect(html).toContain("Not included: mobile app");
    expect(html).toContain("Payment terms: 50% advance, 50% on delivery");

    expect(html).not.toContain("Your terms");
    expect(html).not.toContain("your estimate");
    expect(html).not.toContain(PRESETS.mid.name);
    expect(html).not.toContain("Estimated effort:");
    expect(html).not.toContain("Estimated fee:");
  });

  it("renders hidden attribute when closed while keeping static markup intact", () => {
    const pack = buildBakeryPackFixture();

    const html = renderToStaticMarkup(
      createElement(ScopePackModal, {
        open: false,
        onClose: () => undefined,
        pack,
      }),
    );

    const backdropMatch = html.match(/<div[^>]*scope-pack-backdrop[^>]*>/);
    expect(backdropMatch).not.toBeNull();
    expect(backdropMatch?.[0]).toContain("hidden");
    expect(html).not.toContain("scope-pack-open");
    expect(html).toContain('class="scope-pack-print-root"');
  });

  it("renders Estimate section inside .scope-pack-print-root when includeEstimate is true", () => {
    const packWithFee = buildBakeryPackFixture({ includeEstimate: true });
    const htmlWithFee = renderToStaticMarkup(
      createElement(ScopePackModal, {
        open: true,
        onClose: () => undefined,
        pack: packWithFee,
      }),
    );

    const checkboxMatch = htmlWithFee.match(
      /<input[^>]*scope-pack-estimate-checkbox[^>]*>/,
    );
    expect(checkboxMatch).not.toBeNull();
    expect(checkboxMatch?.[0]).toContain("checked");
    expect(htmlWithFee).toContain("Estimated effort:");
    expect(htmlWithFee).toContain("Estimated fee:");
    expect(htmlWithFee).not.toContain(PRESETS.mid.name);

    const packDaysOnly = buildBakeryPackFixture({
      includeEstimate: true,
      daysOnly: true,
    });
    const htmlDaysOnly = renderToStaticMarkup(
      createElement(ScopePackModal, {
        open: true,
        onClose: () => undefined,
        pack: packDaysOnly,
      }),
    );

    expect(htmlDaysOnly).toContain("Estimated effort: 4–7 days");
    expect(htmlDaysOnly).not.toContain("Estimated fee:");
  });

  it("renders approved and stale approval badges and local approval log states", () => {
    const basePack = buildBakeryPackFixture();

    const approvedPack = buildBakeryPackFixture({
      approval: {
        code: basePack.code,
        approvedAt: 1700000000000,
        source: "reply",
      },
    });
    const approvedHtml = renderToStaticMarkup(
      createElement(ScopePackModal, {
        open: true,
        onClose: () => undefined,
        pack: approvedPack,
        onApproveLocally: () => undefined,
      }),
    );

    expect(approvedHtml).toContain(`Approved ${basePack.code}`);
    expect(approvedHtml).toContain("via client reply");
    expect(approvedHtml).toContain("2023-11-14 22:13 UTC");
    expect(approvedHtml).not.toContain("Mark approved locally");

    const stalePack = buildBakeryPackFixture({
      approval: {
        code: "BR-0001",
        approvedAt: 1700000000000,
        source: "manual",
      },
    });
    const staleHtml = renderToStaticMarkup(
      createElement(ScopePackModal, {
        open: true,
        onClose: () => undefined,
        pack: stalePack,
        onApproveLocally: () => undefined,
      }),
    );

    expect(staleHtml).toContain("Approval stale");
    expect(staleHtml).toContain("BR-0001");
    expect(staleHtml).toContain("Mark approved locally");
  });
});
