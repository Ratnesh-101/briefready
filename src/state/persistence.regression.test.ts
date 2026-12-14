import { afterEach, describe, expect, it } from "vitest";
import type { Question } from "../core/questions";
import {
  loadPersistedState,
  parsePersistedQuestions,
  savePersistedState,
  STORAGE_KEY,
  type PersistedState,
} from "./persistence";

function installMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  } as Storage;
  const origWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: mockStorage },
  });
  return {
    store,
    restore: () => {
      if (origWindow) {
        Object.defineProperty(globalThis, "window", origWindow);
      } else {
        Reflect.deleteProperty(globalThis, "window");
      }
    },
  };
}

let restoreWindow: (() => void) | null = null;

afterEach(() => {
  restoreWindow?.();
  restoreWindow = null;
});

const FROZEN: Question[] = [
  {
    decision: "pages",
    text: "How many pages?",
    options: [
      { letter: "a", label: "1–2" },
      { letter: "b", label: "3–5" },
    ],
  },
  {
    decision: "budget",
    text: "What budget range?",
    options: [{ letter: "a", label: "under ₹10k" }],
  },
];

describe("persisted draft compatibility", () => {
  it("loads an old-shape draft that has no frozen question list", () => {
    const oldDraft = {
      requestText: "Need a bakery website",
      analysedText: "Need a bakery website for my shop",
      aiInput: { ok: true, points: [] },
      labelOverrides: {},
      briefEdits: {},
      replyPoints: [],
      spreadMode: "mid",
      spreadRates: {
        name: "Mid-level",
        setupDays: 1,
        perPageDays: 0.5,
        contentPerPageDays: 0.25,
        orders: { whatsapp: 0.5, form: 1, payment: 2 },
        hostingSetupDays: 0.5,
      },
    };
    const { restore } = installMemoryStorage({
      [STORAGE_KEY]: JSON.stringify(oldDraft),
    });
    restoreWindow = restore;

    const loaded = loadPersistedState();
    expect(loaded.analysedText).toBe("Need a bakery website for my shop");
    expect(loaded.spreadMode).toBe("mid");
    expect(loaded.frozenQuestions).toBeUndefined();
  });

  it("round-trips a frozen question list through localStorage", () => {
    const { store, restore } = installMemoryStorage();
    restoreWindow = restore;

    const payload: PersistedState = {
      requestText: "",
      analysedText: null,
      aiInput: null,
      labelOverrides: {},
      briefEdits: {},
      replyPoints: [],
      spreadMode: "off",
      spreadRates: loadPersistedState().spreadRates,
      frozenQuestions: FROZEN,
    };
    savePersistedState(payload);
    expect(store.get(STORAGE_KEY)).toContain("What budget range?");
    expect(loadPersistedState().frozenQuestions).toEqual(FROZEN);
  });

  it("drops a malformed frozen list instead of renumbering it", () => {
    expect(parsePersistedQuestions(undefined)).toBeNull();
    expect(parsePersistedQuestions([])).toBeNull();
    expect(
      parsePersistedQuestions([
        ...FROZEN,
        { decision: "not_a_decision", text: "x", options: [] },
      ]),
    ).toBeNull();
    expect(
      parsePersistedQuestions([{ decision: "pages", text: "x", options: [{ letter: 1 }] }]),
    ).toBeNull();
  });
});
