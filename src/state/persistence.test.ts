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

  it("loads legacy drafts lacking projectKind and normalises 'branding'/'design' to 'design_branding' without dropping fields", () => {
    const { store, restore } = installMemoryStorage();
    restoreWindow = restore;

    const frozenQuestions = [
      {
        decision: "scope" as const,
        text: "What exactly do you need?",
        options: [{ letter: "a", label: "Logo only" }],
      },
    ];

    // Legacy draft without projectKind
    const legacyWithoutKind = {
      ...makeState("Need a web app with auth and APIs."),
      analysedText: "Need a web app with auth and APIs.",
      aiInput: { ok: true, points: [] },
      frozenQuestions,
    };
    store.set(STORAGE_KEY, JSON.stringify(legacyWithoutKind));
    const loadedLegacy = loadPersistedState();
    expect(loadedLegacy.projectKind).toBeUndefined();
    expect(loadedLegacy.frozenQuestions).toEqual(frozenQuestions);
    expect(loadedLegacy.analysedText).toBe("Need a web app with auth and APIs.");

    // Draft with old "branding" value
    store.set(
      STORAGE_KEY,
      JSON.stringify({ ...legacyWithoutKind, projectKind: "branding" }),
    );
    const loadedBranding = loadPersistedState();
    expect(loadedBranding.projectKind).toBe("design_branding");
    expect(loadedBranding.frozenQuestions).toEqual(frozenQuestions);

    // Draft with eval "design" value
    store.set(
      STORAGE_KEY,
      JSON.stringify({ ...legacyWithoutKind, projectKind: "design" }),
    );
    expect(loadPersistedState().projectKind).toBe("design_branding");

    // Draft with unknown projectKind falls back cleanly
    store.set(
      STORAGE_KEY,
      JSON.stringify({ ...legacyWithoutKind, projectKind: "unknown_kind" }),
    );
    expect(loadPersistedState().projectKind).toBeUndefined();
    expect(loadPersistedState().frozenQuestions).toEqual(frozenQuestions);

    // Explicit override round-trips and null resets to absent/auto-detect
    savePersistedState({ ...makeState("Need a site"), projectKind: "web_app" });
    expect(loadPersistedState().projectKind).toBe("web_app");

    savePersistedState({ ...makeState("Need a site"), projectKind: null });
    expect(loadPersistedState().projectKind).toBeUndefined();
  });

  it("defaults includeEstimateInPack to false and validates packApproval (BR-XXXX + finite timestamp)", () => {
    const { store, restore } = installMemoryStorage();
    restoreWindow = restore;

    // Empty storage defaults includeEstimateInPack to false
    expect(loadPersistedState().includeEstimateInPack).toBe(false);
    expect(loadPersistedState().packApproval).toBeUndefined();

    // Legacy draft without new fields
    store.set(STORAGE_KEY, JSON.stringify(makeState("Need a 5 page website")));
    const legacyLoaded = loadPersistedState();
    expect(legacyLoaded.includeEstimateInPack).toBe(false);
    expect(legacyLoaded.packApproval).toBeUndefined();

    // Valid opt-in and approval round-trip
    savePersistedState({
      ...makeState("Need a 5 page website"),
      includeEstimateInPack: true,
      packApproval: { code: "BR-1A2B", approvedAt: 1700000000000, source: "reply" },
    });
    const validLoaded = loadPersistedState();
    expect(validLoaded.includeEstimateInPack).toBe(true);
    expect(validLoaded.packApproval).toEqual({
      code: "BR-1A2B",
      approvedAt: 1700000000000,
      source: "reply",
    });

    // Rejects malformed packApproval codes and non-finite / negative timestamps without dropping other fields
    const invalidApprovals: unknown[] = [
      { code: "br-1a2b", approvedAt: 1700000000000 },
      { code: "BR-123", approvedAt: 1700000000000 },
      { code: "BR-GGGG", approvedAt: 1700000000000 },
      { code: "BR-1A2B", approvedAt: Number.NaN },
      { code: "BR-1A2B", approvedAt: Number.POSITIVE_INFINITY },
      { code: "BR-1A2B", approvedAt: -1 },
      { code: "BR-1A2B", approvedAt: "1700000000000" },
      "BR-1A2B",
    ];
    for (const badApproval of invalidApprovals) {
      store.set(
        STORAGE_KEY,
        JSON.stringify({
          ...makeState("Need a 5 page website"),
          includeEstimateInPack: "yes",
          packApproval: badApproval,
        }),
      );
      const loadedBad = loadPersistedState();
      expect(loadedBad.requestText).toBe("Need a 5 page website");
      expect(loadedBad.includeEstimateInPack).toBe(false);
      expect(loadedBad.packApproval).toBeUndefined();
    }
  });
});
