import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BriefStateSnapshot } from "../hooks/useBriefState";
import { PRESETS } from "../core/spread";
import { loadSavedChats, saveChat } from "./chatHistory";
import { clonePreset } from "./persistence";

const CHAT_KEY = "briefready:chats:v1";
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

let store = new Map<string, string>();
let quotaBytes: number | null = null;

beforeEach(() => {
  store = new Map<string, string>();
  quotaBytes = null;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (quotaBytes !== null && value.length > quotaBytes) {
            throw new Error("QuotaExceededError");
          }
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    },
  });
});

afterEach(() => {
  if (originalWindow) {
    Object.defineProperty(globalThis, "window", originalWindow);
  } else {
    Reflect.deleteProperty(globalThis, "window");
  }
});

function makeSnapshot(requestText: string): BriefStateSnapshot {
  return {
    persisted: {
      requestText,
      analysedText: requestText,
      aiInput: { ok: false, error: "fixture" },
      labelOverrides: {},
      briefEdits: {},
      replyPoints: [],
      spreadMode: "off",
      spreadRates: clonePreset(PRESETS.mid),
    },
    replyText: "",
    replyFeedback: null,
    briefVersion: "v2",
    selectedPointId: null,
  };
}

describe("R3 saved-chat validation and storage quota bug reproductions", () => {
  it.fails("R3-BUG-state-3: corrupt or partial saved-chat entries in localStorage are sanitized or discarded instead of crashing", () => {
    store.set(
      CHAT_KEY,
      JSON.stringify([
        {
          id: "corrupt-1",
          title: "Corrupt chat",
          updatedAt: 1000,
          snapshot: {
            persisted: {
              requestText: "Need a bakery website",
              analysedText: "Need a bakery website",
              aiInput: {},
              labelOverrides: null,
              briefEdits: null,
              replyPoints: null,
              spreadMode: "off",
              spreadRates: null,
            },
            replyText: "",
            replyFeedback: null,
            briefVersion: "v2",
            selectedPointId: null,
          },
        },
      ]),
    );

    const chats = loadSavedChats();
    for (const chat of chats) {
      expect(() => clonePreset(chat.snapshot.persisted.spreadRates)).not.toThrow();
      expect(Array.isArray(chat.snapshot.persisted.replyPoints)).toBe(true);
      expect(typeof chat.snapshot.persisted.labelOverrides).toBe("object");
      expect(chat.snapshot.persisted.labelOverrides).not.toBeNull();
      expect(typeof chat.snapshot.persisted.briefEdits).toBe("object");
      expect(chat.snapshot.persisted.briefEdits).not.toBeNull();
    }
  });

  it.fails("R3-BUG-state-6: saveChat evicts older chats on quota error or does not return unpersisted items as saved", () => {
    saveChat("c1", makeSnapshot("a".repeat(400)));
    saveChat("c2", makeSnapshot("b".repeat(400)));
    saveChat("c3", makeSnapshot("c".repeat(400)));

    const currentLen = store.get(CHAT_KEY)?.length ?? 0;
    quotaBytes = currentLen + 100;

    const returned = saveChat("c4", makeSnapshot("d".repeat(400)));
    const persisted = loadSavedChats();
    expect(returned.map((chat) => chat.id)).toEqual(
      persisted.map((chat) => chat.id),
    );
  });
});
