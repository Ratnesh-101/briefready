import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BriefStateSnapshot } from "../hooks/useBriefState";
import {
  findInitialActiveSavedChat,
  loadSavedChats,
  persistedStatesMatch,
  saveActiveChatId,
  saveChat,
  syncActiveSavedChat,
} from "./chatHistory";

const KEY = "briefready:chats:v1";
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const store = new Map<string, string>();
beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
      },
    },
  });
});

afterEach(() => {
  store.clear();
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

function snapshot(requestText: string): BriefStateSnapshot {
  return {
    persisted: {
      requestText,
      analysedText: requestText,
      aiInput: { ok: false, error: "fixture" },
      labelOverrides: {},
      briefEdits: {},
      replyPoints: [],
      spreadMode: "off",
      spreadRates: {} as BriefStateSnapshot["persisted"]["spreadRates"],
    },
    replyText: "",
    replyFeedback: null,
    briefVersion: "v2",
    selectedPointId: null,
  };
}

describe("saved chat history", () => {
  it("stores multiple analyses and updates the selected chat in place", () => {
    saveChat("one", snapshot("Bakery website"));
    saveChat("two", snapshot("Mobile app"));
    saveChat("one", snapshot("Bakery website with prices"));

    expect(loadSavedChats().map((chat) => chat.id)).toEqual(["one", "two"]);
    expect(loadSavedChats()[0].title).toBe("Bakery Website With Prices");
    expect(loadSavedChats()[0].summary).toContain("Bakery website with prices");
  });

  it("masks personal information before saving a chat snapshot", () => {
    saveChat("pii", snapshot("Hi, I'm Rahul Mehta. Call 9876543210."));
    const saved = loadSavedChats()[0].snapshot.persisted.requestText;
    expect(saved).not.toContain("Rahul Mehta");
    expect(saved).not.toContain("9876543210");
  });

  it("ignores malformed history data", () => {
    store.set(KEY, JSON.stringify([{ id: "bad", title: "bad", updatedAt: 1, snapshot: {} }]));
    expect(loadSavedChats()).toEqual([]);
  });

  it("loads legacy chats without projectKind, normalises 'branding', and tracks projectKind changes in sync", () => {
    const frozenQuestions = [
      {
        decision: "scope" as const,
        text: "What exactly do you need?",
        options: [{ letter: "a", label: "Logo only" }],
      },
    ];
    const base = snapshot("Need a logo for my app");
    base.persisted.frozenQuestions = frozenQuestions;

    // Legacy chat without projectKind and one with "branding"
    store.set(
      KEY,
      JSON.stringify([
        {
          id: "legacy",
          title: "Need a logo for my app",
          updatedAt: 1700000000000,
          snapshot: base,
        },
        {
          id: "old-branding",
          title: "Brand identity",
          updatedAt: 1700000000001,
          snapshot: {
            ...base,
            persisted: { ...base.persisted, projectKind: "branding" },
          },
        },
      ]),
    );

    const loaded = loadSavedChats();
    expect(loaded).toHaveLength(2);
    expect(loaded[0].snapshot.persisted.projectKind).toBeUndefined();
    expect(loaded[0].snapshot.persisted.frozenQuestions).toEqual(frozenQuestions);
    expect(loaded[1].snapshot.persisted.projectKind).toBe("design_branding");

    expect(
      persistedStatesMatch(
        base.persisted,
        { ...base.persisted, projectKind: null },
      ),
    ).toBe(true);
    expect(
      persistedStatesMatch(
        { ...base.persisted, projectKind: "design_branding" },
        { ...base.persisted, projectKind: "branding" as unknown as BriefStateSnapshot["persisted"]["projectKind"] },
      ),
    ).toBe(true);
    expect(
      persistedStatesMatch(
        { ...base.persisted, projectKind: "website" },
        { ...base.persisted, projectKind: "web_app" },
      ),
    ).toBe(false);

    const switchedSnapshot: BriefStateSnapshot = {
      ...base,
      persisted: { ...base.persisted, projectKind: "web_app" },
    };
    const synced = syncActiveSavedChat({
      hasSavedAnalysis: true,
      demoOpen: false,
      activeChatId: "legacy",
      savedChats: loaded,
      snapshot: switchedSnapshot,
      replyEventId: 0,
    });
    expect(synced.savedChats).not.toBeNull();
    expect(synced.savedChats?.[0].snapshot.persisted.projectKind).toBe("web_app");
  });

  it("persists includeEstimateInPack and validated packApproval in saved chats and tracks changes in sync", () => {
    const base = snapshot("Need a bakery website");
    store.set(
      KEY,
      JSON.stringify([
        {
          id: "legacy-pack",
          title: "Need a bakery website",
          updatedAt: 1700000000000,
          snapshot: base,
        },
        {
          id: "bad-approval",
          title: "Need a bakery website",
          updatedAt: 1700000000001,
          snapshot: {
            ...base,
            persisted: {
              ...base.persisted,
              includeEstimateInPack: true,
              packApproval: { code: "INVALID", approvedAt: 1700000000000 },
            },
          },
        },
      ]),
    );

    const loaded = loadSavedChats();
    expect(loaded).toHaveLength(2);
    expect(loaded[0].snapshot.persisted.includeEstimateInPack).toBe(false);
    expect(loaded[0].snapshot.persisted.packApproval).toBeUndefined();
    expect(loaded[1].snapshot.persisted.includeEstimateInPack).toBe(true);
    expect(loaded[1].snapshot.persisted.packApproval).toBeUndefined();

    expect(
      persistedStatesMatch(
        base.persisted,
        { ...base.persisted, includeEstimateInPack: false, packApproval: null },
      ),
    ).toBe(true);

    expect(
      persistedStatesMatch(
        base.persisted,
        { ...base.persisted, includeEstimateInPack: true },
      ),
    ).toBe(false);

    const approvedSnapshot: BriefStateSnapshot = {
      ...base,
      persisted: {
        ...base.persisted,
        includeEstimateInPack: true,
        packApproval: {
          code: "BR-1A2B",
          approvedAt: 1700000000500,
          source: "reply",
        },
      },
    };
    const synced = syncActiveSavedChat({
      hasSavedAnalysis: true,
      demoOpen: false,
      activeChatId: "legacy-pack",
      savedChats: loaded,
      snapshot: approvedSnapshot,
      replyEventId: 0,
    });
    expect(synced.savedChats).not.toBeNull();
    expect(synced.savedChats?.[0].snapshot.persisted.includeEstimateInPack).toBe(true);
    expect(synced.savedChats?.[0].snapshot.persisted.packApproval).toEqual({
      code: "BR-1A2B",
      approvedAt: 1700000000500,
      source: "reply",
    });
  });

  it("builds a concise title and gist from extracted project details", () => {
    const base = snapshot("Hi! I need a website for my bakery, something modern and simple.");
    base.persisted.projectKind = "website";
    base.persisted.aiInput = { ok: true, points: [
      { decision: "deliverable", value: "website", suggested_label: "confirmed", quotes: ["website"], note: "" },
      { decision: "design_style", value: "modern and simple", suggested_label: "confirmed", quotes: ["modern and simple"], note: "" },
      { decision: "features", value: "online ordering", suggested_label: "confirmed", quotes: ["online ordering"], note: "" },
    ] };
    saveChat("bakery", base);
    const saved = loadSavedChats()[0];
    expect(saved.title).toBe("Bakery Website");
    expect(saved.summary).toContain("Design: modern and simple");
    expect(saved.summary).toContain("Features: online ordering");
    expect(saved.summary).toContain("Website • Design: modern and simple • Features: online ordering");
    expect(saved.summary).not.toMatch(/Ã|Â|â€/);
  });

  it("generates metadata for legacy saved chats while preserving their snapshots", () => {
    const legacy = snapshot("Need a portfolio website for my photography business.");
    store.set(KEY, JSON.stringify([{ id: "legacy", title: legacy.persisted.requestText,
      updatedAt: 1700000000000, snapshot: legacy }]));
    const loaded = loadSavedChats();
    expect(loaded[0].title).toBe("Photography Business Website");
    expect(loaded[0].summary).toContain("portfolio website");
    expect(loaded[0].snapshot.persisted.requestText).toBe(legacy.persisted.requestText);
  });

  it("restores the active saved chat on load when its id still exists, and returns null when missing or cleared", () => {
    saveChat("one", snapshot("Bakery website"));
    saveChat("two", snapshot("Mobile app"));
    const chats = loadSavedChats();

    saveActiveChatId("one");
    expect(findInitialActiveSavedChat(chats)?.id).toBe("one");

    saveActiveChatId("deleted-chat");
    expect(findInitialActiveSavedChat(chats)).toBeNull();

    saveActiveChatId(null);
    expect(findInitialActiveSavedChat(chats)).toBeNull();

    Object.defineProperty(globalThis, "window", {
      configurable: true,
      get() {
        throw new Error("storage unavailable");
      },
    });
    expect(findInitialActiveSavedChat(chats)).toBeNull();
  });
});
