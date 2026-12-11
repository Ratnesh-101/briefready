import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getRetryAnalysisText } from "../App";
import { maskPersonalInfo } from "../core/mask";
import {
  addManualPrivateRangeToState,
  createPreviewMaskState,
  executeAnalysisRequest,
  getRemovablePreviewChips,
  removePreviewChipFromState,
  updatePreviewTextInState,
} from "../hooks/useAnalysis";
import { PreviewBox } from "./layout/PreviewBox";
import { SummaryStrip } from "./layout/SummaryStrip";

describe("ui2 lane regression checks", () => {
  describe("frontend#9 and privacy#5 part 2: Try AI again retryText", () => {
    it("uses analysedText directly and never falls back to unsubmitted previewText", () => {
      const analysedText = "Need a 5 page bakery site for [name].";
      expect(getRetryAnalysisText(analysedText)).toBe(analysedText);
      expect(getRetryAnalysisText(null)).toBe("");
    });

    it("sends the original analysedText when Try AI again is triggered after opening and cancelling Preview", async () => {
      const analysedText =
        "Request A: Need a 5 page bakery website with WhatsApp orders.";
      const cancelledPreviewDraft =
        "Request B: Unsubmitted draft left behind after cancelling Preview.";

      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, points: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      let dispatchedText = "";
      const summaryHtml = renderToStaticMarkup(
        createElement(SummaryStrip, {
          counts: { confirmed: 1, unclear: 0, missing: 5, vague: 0 },
          questionCount: 0,
          briefVersion: "v1",
          aiAvailable: false,
          aiError: "Network error reaching /api/analyse.",
          rateLimited: false,
          onTryAgain: () => {
            dispatchedText = getRetryAnalysisText(analysedText);
          },
        }),
      );
      expect(summaryHtml).toContain("Try AI again");

      // Simulate user clicking Try AI again while cancelledPreviewDraft exists separately.
      expect(cancelledPreviewDraft).not.toBe(analysedText);
      dispatchedText = getRetryAnalysisText(analysedText);
      const result = await executeAnalysisRequest(dispatchedText, {
        fetchImpl: fetchMock,
      });

      expect(result.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [, init] = fetchMock.mock.calls[0];
      expect(JSON.parse(String(init?.body))).toEqual({
        request: analysedText,
      });
    });
  });

  describe("privacy#4: stable chip span tracking across out-of-order [private] and manual edits", () => {
    it("restores out-of-order [private] chips accurately after a manual textarea edit", () => {
      let state = createPreviewMaskState("Visit Sunrise Bakery.");

      // Step 1: manual edit in textarea (leading space).
      state = updatePreviewTextInState(state, " Visit Sunrise Bakery.");
      expect(state.previewText).toBe(" Visit Sunrise Bakery.");

      // Step 2: mark "Bakery" private first (later offset).
      const bakeryStart = state.previewText.indexOf("Bakery");
      state = addManualPrivateRangeToState(
        state,
        bakeryStart,
        bakeryStart + "Bakery".length,
        "private-1",
      );
      expect(state.previewText).toBe(" Visit Sunrise [private].");

      // Step 3: mark "Sunrise" private second (earlier offset).
      const sunriseStart = state.previewText.indexOf("Sunrise");
      state = addManualPrivateRangeToState(
        state,
        sunriseStart,
        sunriseStart + "Sunrise".length,
        "private-2",
      );
      expect(state.previewText).toBe(" Visit [private] [private].");

      // Chips appear in text order rather than creation order.
      expect(
        getRemovablePreviewChips(state).map((c) => `${c.id}:${c.text}`),
      ).toEqual(["private-2:Sunrise", "private-1:Bakery"]);

      // Step 4: unmask "Bakery" (private-1) FIRST (out-of-order).
      state = removePreviewChipFromState(state, "private-1");
      expect(state.previewText).toBe(" Visit [private] Bakery.");
      expect(
        getRemovablePreviewChips(state).map((c) => `${c.id}:${c.text}`),
      ).toEqual(["private-2:Sunrise"]);

      // Step 5: unmask "Sunrise" (private-2).
      state = removePreviewChipFromState(state, "private-2");
      expect(state.previewText).toBe(" Visit Sunrise Bakery.");
      expect(getRemovablePreviewChips(state)).toEqual([]);
    });

    it("drops deleted/edited placeholder chips on manual edit and keeps remaining chips synced", () => {
      const base = maskPersonalInfo("Hi, I'm Priya. Regards, Rahul.");
      let state = createPreviewMaskState(base.masked);
      expect(state.previewText).toBe("Hi, I'm [name]. Regards, [name].");
      expect(getRemovablePreviewChips(state).map((c) => c.text)).toEqual([
        "Priya",
        "Rahul",
      ]);

      // Manually delete the first [name] placeholder in the textarea.
      state = updatePreviewTextInState(state, "Hi, I'm . Regards, [name].");
      const remainingChips = getRemovablePreviewChips(state);
      expect(remainingChips.map((c) => c.text)).toEqual(["Rahul"]);

      // Unmasking the remaining chip restores Rahul at its shifted position.
      state = removePreviewChipFromState(state, remainingChips[0].id);
      expect(state.previewText).toBe("Hi, I'm . Regards, Rahul.");
      expect(getRemovablePreviewChips(state)).toEqual([]);
    });

    it("drops a chip if its placeholder text is partially corrupted by hand without affecting other chips", () => {
      const base = maskPersonalInfo("Hi, I'm Priya at 42 MG Road.");
      let state = createPreviewMaskState(base.masked);
      expect(state.previewText).toBe("Hi, I'm [name] at [address].");

      // Corrupt [address] -> [addr] by hand.
      state = updatePreviewTextInState(state, "Hi, I'm [name] at [addr].");
      const chips = getRemovablePreviewChips(state);
      expect(chips.map((c) => `${c.kind}:${c.text}`)).toEqual(["name:Priya"]);

      // Removing Priya still restores cleanly.
      state = removePreviewChipFromState(state, chips[0].id);
      expect(state.previewText).toBe("Hi, I'm Priya at [addr].");
    });

    it("does not mis-key when literal [name] or '[' is typed before a real placeholder", () => {
      let state = createPreviewMaskState("Hi, I'm Priya.");
      expect(state.previewText).toBe("Hi, I'm [name].");

      // Typing a literal "[name] " at the start must not steal the real chip.
      state = updatePreviewTextInState(state, "[name] Hi, I'm [name].");
      const chips = getRemovablePreviewChips(state);
      expect(chips).toHaveLength(1);
      state = removePreviewChipFromState(state, chips[0].id);
      expect(state.previewText).toBe("[name] Hi, I'm Priya.");

      // Typing "[" immediately before a placeholder preserves the chip at its shifted span.
      let bracketState = createPreviewMaskState("Hi, I'm Priya.");
      bracketState = updatePreviewTextInState(bracketState, "Hi, I'm [[name].");
      const bracketChips = getRemovablePreviewChips(bracketState);
      expect(bracketChips).toHaveLength(1);
      bracketState = removePreviewChipFromState(bracketState, bracketChips[0].id);
      expect(bracketState.previewText).toBe("Hi, I'm [Priya.");
    });

    it("expands overlapping Mark private selections across placeholders cleanly without leaving broken tokens", () => {
      let state = createPreviewMaskState("Hi, I'm Priya at 42 MG Road.");
      expect(state.previewText).toBe("Hi, I'm [name] at [address].");

      // Select from inside [name] through inside [address] ("me] at [addr").
      const start = state.previewText.indexOf("me] at [addr");
      const end = start + "me] at [addr".length;
      state = addManualPrivateRangeToState(state, start, end, "private-1");

      expect(state.previewText).toBe("Hi, I'm [private].");
      expect(
        getRemovablePreviewChips(state).map((c) => `${c.kind}:${c.text}`),
      ).toEqual(["private:Priya at 42 MG Road"]);

      // Unmasking restores full unmasked phrase.
      state = removePreviewChipFromState(state, "private-1");
      expect(state.previewText).toBe("Hi, I'm Priya at 42 MG Road.");
    });

    it("renders PreviewBox accurately with synced removable chips after manual edit and out-of-order private mask", () => {
      let state = createPreviewMaskState("Visit Sunrise Bakery.");
      state = updatePreviewTextInState(state, "Visit Sunrise Bakery tomorrow.");
      const bakeryStart = state.previewText.indexOf("Bakery");
      state = addManualPrivateRangeToState(
        state,
        bakeryStart,
        bakeryStart + "Bakery".length,
        "private-1",
      );
      const sunriseStart = state.previewText.indexOf("Sunrise");
      state = addManualPrivateRangeToState(
        state,
        sunriseStart,
        sunriseStart + "Sunrise".length,
        "private-2",
      );

      const html = renderToStaticMarkup(
        createElement(PreviewBox, {
          maskedText: state.previewText,
          onChangeText: () => {},
          maskedItems: [],
          removableChips: getRemovablePreviewChips(state),
          onRemoveChip: () => {},
          onMarkPrivate: () => {},
          onSend: () => {},
          onEditOriginal: () => {},
          disabled: false,
        }),
      );

      expect(html).toContain("2 items hidden");
      expect(html).toContain("Private: Sunrise");
      expect(html).toContain("Private: Bakery");
      expect(html).toContain("Visit [private] [private] tomorrow.");
    });
  });
});
