import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BriefStateSnapshot } from "../hooks/useBriefState";

// One saved chat that throws while its title is built must not wipe the whole list
// (found by an ASI1 read-only review of chatHistory.ts, Round 3).
vi.mock("./chatGist", async () => {
  const actual = await vi.importActual<typeof import("./chatGist")>("./chatGist");
  return {
    ...actual,
    buildChatMetadata: (snapshot: BriefStateSnapshot) => {
      if (snapshot.persisted.requestText.includes("BOOM")) throw new Error("bad saved chat");
      return actual.buildChatMetadata(snapshot);
    },
  };
});

import { loadSavedChats, saveChat } from "./chatHistory";

const KEY = "briefready:chats:v1";
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const store = new Map<string, string>();
beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } },
  });
});
afterEach(() => {
  store.clear();
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

const snap = (requestText: string): BriefStateSnapshot =>
  ({
    persisted: {
      requestText,
      analysedText: requestText,
      aiInput: { ok: false, error: "fixture" },
      labelOverrides: {},
      briefEdits: {},
      replyPoints: [],
      spreadMode: "off",
      spreadRates: {},
    },
    replyText: "",
    replyFeedback: null,
    briefVersion: "v2",
    selectedPointId: null,
  }) as unknown as BriefStateSnapshot;

describe("saved chats survive one bad entry", () => {
  it("skips the entry that throws and keeps the others", () => {
    saveChat("good-1", snap("Bakery website"));
    saveChat("good-2", snap("Portfolio site"));
    const list = JSON.parse(store.get(KEY) as string) as { id: string; snapshot: BriefStateSnapshot }[];
    const bad = structuredClone(list[0]);
    bad.id = "bad";
    bad.snapshot.persisted.requestText = "BOOM";
    bad.snapshot.persisted.analysedText = "BOOM";
    store.set(KEY, JSON.stringify([list[0], bad, list[1]]));
    expect(loadSavedChats().map((c) => c.id)).toContain(list[0].id);
    expect(loadSavedChats().map((c) => c.id)).toContain(list[1].id);
    expect(loadSavedChats().map((c) => c.id)).not.toContain("bad");
  });
});
