import { afterEach, describe, expect, it, vi } from "vitest";
import { BAKERY_REQUEST } from "../examples";
import { getRecordedBakeryAiInput } from "../demo/bakeryRecorded";
import {
  loadPersistedState,
  savePersistedState,
  type PersistedState,
} from "../state/persistence";
import {
  applyLabelOverrides,
  applyClientReply,
  runPipeline,
  type LabelOverride,
} from "../pipeline";
import type { Brief } from "./brief";
import {
  applyBriefEdits,
  briefLineKey,
  findStaleBriefEdits,
  reconcileBriefEdits,
  removedEditsMessage,
} from "./briefEdits";
import { PRESETS } from "./spread";

const SAMPLE_REPLY = "1b 2b 3a 4b 5b 6b";

describe("stale brief edits", () => {
  it("offers Keep mine and Use reply data when a reply replaces an edited decision line", () => {
    const before: Brief = {
      sections: [{ heading: "Budget and revisions", lines: ["Budget: flexible"], keys: ["budget:p-budget"] }],
    };
    const after: Brief = {
      sections: [{ heading: "Budget and revisions", lines: ["Budget: ₹10–20k"], keys: ["budget:reply-budget"] }],
    };
    expect(findStaleBriefEdits(before, after, { "budget:p-budget": "Budget around ₹15k" })).toEqual([
      {
        oldKey: "budget:p-budget",
        newKey: "budget:reply-budget",
        mine: "Budget around ₹15k",
        reply: "Budget: ₹10–20k",
      },
    ]);
  });

  it("finds the replacement decision for a positional line from an older saved brief", () => {
    const before: Brief = {
      sections: [{ heading: "Open questions", lines: ['Budget: "Budget is flexible" (no amount)'] }],
    };
    const after: Brief = {
      sections: [{ heading: "Budget and revisions", lines: ["Budget: ₹10–20k"], keys: ["budget:reply-budget"] }],
    };
    expect(findStaleBriefEdits(before, after, { "Open questions#0": "Budget: around ₹15k" })).toEqual([
      {
        oldKey: "Open questions#0",
        newKey: "budget:reply-budget",
        mine: "Budget: around ₹15k",
        reply: "Budget: ₹10–20k",
      },
    ]);
  });
});

function findLineKey(brief: Brief, includes: string, heading?: string): string {
  for (const section of brief.sections) {
    if (heading !== undefined && section.heading !== heading) {
      continue;
    }
    const index = section.lines.findIndex((line) => line.includes(includes));
    if (index !== -1) {
      return briefLineKey(section, index);
    }
  }
  throw new Error(`no line containing "${includes}"`);
}

function hasLine(brief: Brief, text: string): boolean {
  return brief.sections.some((section) =>
    section.lines.some((line) => line.includes(text)),
  );
}

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("A3: brief edits survive reply, label change and reload", () => {
  it("keeps an edit on the menu line through the sample reply in v1 and v2, a label change and a reload", () => {
    const ai = getRecordedBakeryAiInput(BAKERY_REQUEST);
    expect(ai).not.toBeNull();
    const v1 = runPipeline(BAKERY_REQUEST, ai!);

    const menuKey = findLineKey(v1.brief, "menu", "Confirmed requirements");
    const edits = { [menuKey]: "menu page with prices" };

    // v1 shows the edit as well.
    expect(hasLine(applyBriefEdits(v1.brief, edits), "menu page with prices")).toBe(true);

    // Applying the sample reply recomputes the brief. The edit is re-applied and nothing is removed.
    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: SAMPLE_REPLY,
      aiAvailable: v1.aiAvailable,
    });
    const afterReply = reconcileBriefEdits(edits, v2.brief);
    expect(afterReply.removed).toEqual({});
    expect(afterReply.edits).toEqual(edits);
    expect(hasLine(applyBriefEdits(v2.brief, afterReply.edits), "menu page with prices")).toBe(true);

    // Changing the label of the menu point moves its line but keeps its key.
    const menuPoint = v1.verified.points.find((p) => p.value === "menu");
    expect(menuPoint).toBeDefined();
    const overrides: Record<string, LabelOverride> = {
      [menuPoint!.id]: { label: "unclear" },
    };
    const overridden = applyLabelOverrides(v1.verified.points, overrides);
    const v2Relabelled = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: overridden,
      existingReplyPoints: v2.replyPoints,
      questions: v1.questions,
      replyText: SAMPLE_REPLY,
      aiAvailable: v1.aiAvailable,
    });
    const afterLabel = reconcileBriefEdits(afterReply.edits, v2Relabelled.brief);
    expect(afterLabel.removed).toEqual({});
    expect(hasLine(applyBriefEdits(v2Relabelled.brief, afterLabel.edits), "menu page with prices")).toBe(true);

    // Reload: the persisted draft still carries the edit under the same key.
    vi.stubGlobal("window", {
      localStorage: createMemoryStorage(),
    });
    const draft: PersistedState = {
      requestText: BAKERY_REQUEST,
      analysedText: BAKERY_REQUEST,
      aiInput: ai,
      labelOverrides: overrides,
      briefEdits: afterLabel.edits,
      replyPoints: v2Relabelled.replyPoints,
      spreadMode: "off",
      spreadRates: PRESETS.mid,
    };
    savePersistedState(draft);
    const reloaded = loadPersistedState();
    expect(reloaded.briefEdits).toEqual(afterLabel.edits);
  });

  it("removes only the edit whose line was superseded by a reply, and reports it", () => {
    const ai = getRecordedBakeryAiInput(BAKERY_REQUEST);
    const v1 = runPipeline(BAKERY_REQUEST, ai!);
    // "flexible" is the unclear budget point; the sample reply answers the budget question (4b).
    const budgetKey = findLineKey(v1.brief, "flexible", "Open questions");
    const menuKey = findLineKey(v1.brief, "menu", "Confirmed requirements");
    const edits = {
      [budgetKey]: "Budget about 15k",
      [menuKey]: "menu page with prices",
    };

    const v2 = applyClientReply({
      request: BAKERY_REQUEST,
      v1Points: v1.verified.points,
      existingReplyPoints: [],
      questions: v1.questions,
      replyText: SAMPLE_REPLY,
      aiAvailable: v1.aiAvailable,
    });
    const result = reconcileBriefEdits(edits, v2.brief);
    expect(result.removed).toEqual({ [budgetKey]: "Budget about 15k" });
    expect(result.edits).toEqual({ [menuKey]: "menu page with prices" });
    expect(removedEditsMessage(1)).toBe("1 edit removed because the line changed");
    expect(removedEditsMessage(2)).toBe("2 edits removed because the line changed");
  });

  it("migrates an old-format positional edit to the line now at that position", () => {
    const ai = getRecordedBakeryAiInput(BAKERY_REQUEST);
    const v1 = runPipeline(BAKERY_REQUEST, ai!);
    const expectedKey = briefLineKey(v1.brief.sections[0], 0);

    const migrated = reconcileBriefEdits({ "0:0": "Clinic website" }, v1.brief);
    expect(migrated.edits).toEqual({ [expectedKey]: "Clinic website" });
    expect(migrated.removed).toEqual({});

    const outOfRange = reconcileBriefEdits({ "99:0": "Gone" }, v1.brief);
    expect(outOfRange.edits).toEqual({});
    expect(outOfRange.removed).toEqual({ "99:0": "Gone" });
  });

  it("loads an old-shape draft with positional briefEdits without losing them", () => {
    const store = createMemoryStorage();
    store.setItem(
      "briefready:state:v1",
      JSON.stringify({
        requestText: BAKERY_REQUEST,
        analysedText: BAKERY_REQUEST,
        aiInput: null,
        labelOverrides: {},
        briefEdits: { "0:0": "Clinic website", "2:1": "Budget note" },
        replyPoints: [],
        spreadMode: "off",
        spreadRates: PRESETS.mid,
      }),
    );
    vi.stubGlobal("window", { localStorage: store });

    const loaded = loadPersistedState();
    expect(loaded.briefEdits).toEqual({ "0:0": "Clinic website", "2:1": "Budget note" });
    expect(loaded.frozenQuestions).toBeUndefined();
  });
});
