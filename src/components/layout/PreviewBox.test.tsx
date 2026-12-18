import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { maskPersonalInfo } from "../../core/mask";
import {
  addManualPrivateRangeToState,
  createPreviewMaskState,
  getRemovablePreviewChips,
  removePreviewChipFromState,
} from "../../hooks/useAnalysis";
import { PreviewBox } from "./PreviewBox";
import { RequestInput } from "./RequestInput";
import { SiteFooter } from "./SiteFooter";

describe("PreviewBox name/address chips and Mark private controls", () => {
  it("renders removable Name, Address, and Private chips with accessible names and Mark private button", () => {
    const html = renderToStaticMarkup(
      createElement(PreviewBox, {
        maskedText: "Hi, I'm [name] at [address] for [private].",
        onChangeText: () => {},
        maskedItems: [{ kind: "phone", placeholder: "[phone]" }],
        removableChips: [
          { id: "name-8-13", kind: "name", text: "Priya" },
          { id: "address-17-27", kind: "address", text: "42 MG Road" },
          { id: "private-1", kind: "private", text: "Sunrise Bakery" },
        ],
        onRemoveChip: () => {},
        onMarkPrivate: () => {},
        onSend: () => {},
        onEditOriginal: () => {},
        disabled: false,
      }),
    );

    expect(html).toContain("4 items hidden");
    expect(html).toContain("[phone]");
    expect(html).toContain("Name: Priya");
    expect(html).toContain("Address: 42 MG Road");
    expect(html).toContain("Private: Sunrise Bakery");
    expect(html).toContain('aria-label="Name: Priya, click to unmask"');
    expect(html).toContain('aria-label="Address: 42 MG Road, click to unmask"');
    expect(html).toContain('aria-label="Private: Sunrise Bakery, click to unmask"');
    expect(html).toContain("Mark private");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*Mark private/);
  });

  it("renders empty-state count and disables removable chips while loading", () => {
    const emptyHtml = renderToStaticMarkup(
      createElement(PreviewBox, {
        maskedText: "Need a 4 page bakery site.",
        onChangeText: () => {},
        maskedItems: [],
        removableChips: [],
        onRemoveChip: () => {},
        onMarkPrivate: () => {},
        onSend: () => {},
        onEditOriginal: () => {},
        disabled: false,
      }),
    );
    expect(emptyHtml).toContain("No personal info found");
    expect(emptyHtml).toContain(
      "the text shown here is sent to the analysis service",
    );

    const disabledHtml = renderToStaticMarkup(
      createElement(PreviewBox, {
        maskedText: "Hi, I'm [name].",
        onChangeText: () => {},
        maskedItems: [],
        removableChips: [{ id: "name-8-13", kind: "name", text: "Priya" }],
        onRemoveChip: () => {},
        onMarkPrivate: () => {},
        onSend: () => {},
        onEditOriginal: () => {},
        disabled: true,
      }),
    );
    expect(disabledHtml).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Name: Priya, click to unmask"/);
  });

  it("composes maskPersonalInfo + maskNames in preview state, unmasks false positives, and applies manual [private] ranges", () => {
    const raw =
      "Hi, I'm Priya Sharma, call 9876543210. Visit Acme Bakery at 42 MG Road, Bengaluru 560001.";
    const base = maskPersonalInfo(raw);
    let state = createPreviewMaskState(base.masked);

    expect(state.previewText).toBe(
      "Hi, I'm [name], call [phone]. Visit Acme Bakery at [address].",
    );
    expect(
      getRemovablePreviewChips(state).map((c) => `${c.kind}:${c.text}`),
    ).toEqual([
      "name:Priya Sharma",
      "address:42 MG Road, Bengaluru 560001",
    ]);

    const initialHtml = renderToStaticMarkup(
      createElement(PreviewBox, {
        maskedText: state.previewText,
        onChangeText: () => {},
        maskedItems: base.items,
        removableChips: getRemovablePreviewChips(state),
        onRemoveChip: () => {},
        onMarkPrivate: () => {},
        onSend: () => {},
        onEditOriginal: () => {},
        disabled: false,
      }),
    );
    expect(initialHtml).toContain("3 items hidden");
    expect(initialHtml).toContain("Name: Priya Sharma");
    expect(initialHtml).toContain("Address: 42 MG Road, Bengaluru 560001");

    // Click chip to unmask Priya Sharma
    const nameChip = getRemovablePreviewChips(state).find(
      (c) => c.kind === "name",
    )!;
    state = removePreviewChipFromState(state, nameChip.id);
    expect(state.previewText).toBe(
      "Hi, I'm Priya Sharma, call [phone]. Visit Acme Bakery at [address].",
    );
    expect(getRemovablePreviewChips(state).map((c) => c.text)).toEqual([
      "42 MG Road, Bengaluru 560001",
    ]);

    const afterUnmaskHtml = renderToStaticMarkup(
      createElement(PreviewBox, {
        maskedText: state.previewText,
        onChangeText: () => {},
        maskedItems: base.items,
        removableChips: getRemovablePreviewChips(state),
        onRemoveChip: () => {},
        onMarkPrivate: () => {},
        onSend: () => {},
        onEditOriginal: () => {},
        disabled: false,
      }),
    );
    expect(afterUnmaskHtml).toContain("2 items hidden");
    expect(afterUnmaskHtml).not.toContain("Name: Priya Sharma");

    // Select "Acme Bakery" and Mark private
    const start = state.previewText.indexOf("Acme Bakery");
    const end = start + "Acme Bakery".length;
    state = addManualPrivateRangeToState(state, start, end, "private-1");
    expect(state.previewText).toBe(
      "Hi, I'm Priya Sharma, call [phone]. Visit [private] at [address].",
    );
    expect(
      getRemovablePreviewChips(state).map((c) => `${c.kind}:${c.text}`),
    ).toEqual([
      "address:42 MG Road, Bengaluru 560001",
      "private:Acme Bakery",
    ]);

    const afterPrivateHtml = renderToStaticMarkup(
      createElement(PreviewBox, {
        maskedText: state.previewText,
        onChangeText: () => {},
        maskedItems: base.items,
        removableChips: getRemovablePreviewChips(state),
        onRemoveChip: () => {},
        onMarkPrivate: () => {},
        onSend: () => {},
        onEditOriginal: () => {},
        disabled: false,
      }),
    );
    expect(afterPrivateHtml).toContain("3 items hidden");
    expect(afterPrivateHtml).toContain("Private: Acme Bakery");

    // Unmask manual [private] chip
    state = removePreviewChipFromState(state, "private-1");
    expect(state.previewText).toBe(
      "Hi, I'm Priya Sharma, call [phone]. Visit Acme Bakery at [address].",
    );
  });

  it("renders updated privacy text in RequestInput and SiteFooter", () => {
    const inputHtml = renderToStaticMarkup(
      createElement(RequestInput, {
        value: "",
        onChange: () => {},
        examples: [],
        onSelectExample: () => {},
        onCheck: () => {},
        disabled: false,
      }),
    );
    expect(inputHtml).toContain(
      "Review the masked preview before analysis; masking is best-effort",
    );

    const footerHtml = renderToStaticMarkup(createElement(SiteFooter));
    expect(footerHtml).toContain("names, and addresses are masked");
    expect(footerHtml).toContain("best-effort");
    expect(footerHtml).toContain("anything unmasked is included");
    expect(footerHtml).not.toContain("Remove client names before pasting");
  });
});
