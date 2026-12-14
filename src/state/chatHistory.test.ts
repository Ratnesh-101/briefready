import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BriefStateSnapshot } from "../hooks/useBriefState";
import { loadSavedChats, saveChat } from "./chatHistory";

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
    expect(loadSavedChats()[0].title).toBe("Bakery website with prices");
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
});
