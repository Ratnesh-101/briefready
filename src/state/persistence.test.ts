import { afterEach, describe, expect, it } from "vitest";
import { PRESETS } from "../core/spread";
import {
  clearPersistedState,
  clonePreset,
  loadPersistedState,
  savePersistedState,
  STORAGE_KEY,
  type PersistedState,
} from "./persistence";

function installMemoryStorage() {
  const store = new Map<string, string>();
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

function makeState(requestText: string): PersistedState {
  return {
    requestText,
    analysedText: null,
    aiInput: null,
    labelOverrides: {},
    briefEdits: {},
    replyPoints: [],
    spreadMode: "off",
    spreadRates: clonePreset(PRESETS.mid),
  };
}

describe("persistence privacy masking", () => {
  it("persists masked requestText in localStorage without storing raw PII and keeps state restorable", () => {
    const { store, restore } = installMemoryStorage();
    restoreWindow = restore;

    const raw =
      "Hi, I'm Priya Sharma, call 9876543210, mail priya@bakery.in. Visit 42 MG Road, Bengaluru 560001.";
    const payload = makeState(raw);
    savePersistedState(payload);

    // Does not mutate caller's in-memory object.
    expect(payload.requestText).toBe(raw);

    const rawStored = store.get(STORAGE_KEY);
    expect(rawStored).toBeDefined();
    expect(rawStored).not.toContain("Priya Sharma");
    expect(rawStored).not.toContain("9876543210");
    expect(rawStored).not.toContain("priya@bakery.in");
    expect(rawStored).not.toContain("42 MG Road");

    const loaded = loadPersistedState();
    expect(loaded.requestText).toBe(
      "Hi, I'm [name], call [phone], mail [email]. Visit [address].",
    );
    expect(loaded.spreadMode).toBe("off");
    expect(loaded.replyPoints).toEqual([]);

    clearPersistedState();
    expect(store.has(STORAGE_KEY)).toBe(false);
  });

  it("masks any legacy unmasked PII when loading from localStorage", () => {
    const { store, restore } = installMemoryStorage();
    restoreWindow = restore;

    const legacy = makeState("Hi, I'm Rahul Mehta. Call 9876543210.");
    store.set(STORAGE_KEY, JSON.stringify(legacy));

    const loaded = loadPersistedState();
    expect(loaded.requestText).toBe("Hi, I'm [name]. Call [phone].");
  });

  it("preserves non-PII project details unchanged across save and load", () => {
    const { restore } = installMemoryStorage();
    restoreWindow = restore;

    const clean =
      "Need a 5 page bakery website with menu and payment gateway before 15 Jan. Budget is ~150000.";
    savePersistedState(makeState(clean));

    const loaded = loadPersistedState();
    expect(loaded.requestText).toBe(clean);
  });
});
