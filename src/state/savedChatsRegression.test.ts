import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { BriefEditor } from "../components/BriefEditor";
import { PRESETS } from "../core/spread";
import { getRecordedBakeryAiInput } from "../demo/bakeryRecorded";
import { BAKERY_REQUEST, EXAMPLES } from "../examples";
import { executeAnalysisRequest } from "../hooks/useAnalysis";
import {
  buildRestoredBriefState,
  type BriefStateSnapshot,
} from "../hooks/useBriefState";
import { runPipeline, type AiInput } from "../pipeline";
import {
  loadActiveChatId,
  loadSavedChats,
  resolveInitialActiveChatId,
  saveActiveChatId,
  saveChat,
  syncActiveSavedChat,
  type SavedChat,
} from "./chatHistory";
import {
  clonePreset,
  loadPersistedState,
  savePersistedState,
  STORAGE_KEY,
  type PersistedState,
} from "./persistence";
import {
  computeReanalysisChatId,
  finishDemoTourState,
  shouldShowResultsInTourStep,
  skipDemoTourState,
  startDemoTourState,
} from "./tourSession";

const CHATS_KEY = "briefready:chats:v1";

function installMemoryStorage() {
  const store = new Map<string, string>();
  const localStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
  vi.stubGlobal("window", { localStorage });
  return store;
}

function makeSnapshot(
  text: string,
  overrides: Partial<PersistedState> = {},
  extra: Partial<Omit<BriefStateSnapshot, "persisted">> = {},
): BriefStateSnapshot {
  const aiInput: AiInput = overrides.aiInput ?? {
    ok: true,
    points: [],
  };
  return {
    persisted: {
      requestText: text,
      analysedText: text,
      aiInput,
      labelOverrides: {},
      briefEdits: {},
      replyPoints: [],
      spreadMode: "off",
      spreadRates: clonePreset(PRESETS.mid),
      ignoredReplyParts: [],
      ...overrides,
    },
    replyText: "",
    replyFeedback: null,
    briefVersion: "v2",
    selectedPointId: null,
    ...extra,
  };
}

let store: Map<string, string>;

beforeEach(() => {
  store = installMemoryStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("saved-chat regression suite", () => {
  it("1. isolates activeChatId during the guided tour so finishing or skipping never overwrites or duplicates a saved chat", () => {
    const ecommerceText = EXAMPLES.find((ex) => ex.id === "ecommerce")!.text;
    const existingSnap = makeSnapshot(ecommerceText);
    saveChat("chat-1", existingSnap);
    saveActiveChatId("chat-1");

    const preTour = {
      showSavedAnalysis: true,
      editedRequestFromHome: false,
      activeChatId: "chat-1",
    };

    // Starting the tour isolates activeChatId to null.
    const started = startDemoTourState(preTour);
    expect(started.demoOpen).toBe(true);
    expect(started.activeChatId).toBeNull();

    // Skipping restores the pre-tour activeChatId and does not duplicate or overwrite chat-1.
    const skipped = skipDemoTourState(started.preTourSnapshot);
    expect(skipped.activeChatId).toBe("chat-1");
    expect(skipped.demoOpen).toBe(false);

    const afterSkipSync = syncActiveSavedChat({
      hasSavedAnalysis: true,
      demoOpen: skipped.demoOpen,
      activeChatId: skipped.activeChatId,
      savedChats: loadSavedChats(),
      snapshot: existingSnap,
      replyEventId: 0,
      createId: () => "unexpected-dup",
    });
    expect(afterSkipSync.activeChatId).toBe("chat-1");
    expect(afterSkipSync.savedChats).toBeNull();
    expect(loadSavedChats().map((c) => c.id)).toEqual(["chat-1"]);

    // Finishing the tour keeps activeChatId isolated from chat-1 so chat-1 is never overwritten.
    const startedAgain = startDemoTourState(preTour);
    const finished = finishDemoTourState(startedAgain.activeChatId, false);
    expect(finished.demoOpen).toBe(false);
    expect(finished.activeChatId).toBeNull();

    const bakeryAi = getRecordedBakeryAiInput(BAKERY_REQUEST)!;
    const tourSnap = makeSnapshot(BAKERY_REQUEST, { aiInput: bakeryAi });
    const afterFinishSync = syncActiveSavedChat({
      hasSavedAnalysis: true,
      demoOpen: finished.demoOpen,
      activeChatId: finished.activeChatId,
      savedChats: loadSavedChats(),
      snapshot: tourSnap,
      replyEventId: 1,
      createId: () => "tour-chat-id",
    });
    expect(afterFinishSync.activeChatId).toBe("tour-chat-id");

    const chats = loadSavedChats();
    expect(chats.map((c) => c.id)).toEqual(["tour-chat-id", "chat-1"]);
    const preserved = chats.find((c) => c.id === "chat-1");
    expect(preserved?.snapshot.persisted.analysedText).toBe(ecommerceText);
  });

  it("2. reloading restores or matches the active chat id without creating a duplicate saved chat on mount", () => {
    const request = "Need a 5 page dental clinic site with booking form.";
    const snap = makeSnapshot(request, {
      briefEdits: { "Project#0": "Dental clinic website" },
    });

    // Save once and persist both state and active chat id.
    const initialSync = syncActiveSavedChat({
      hasSavedAnalysis: true,
      demoOpen: false,
      activeChatId: null,
      savedChats: [],
      snapshot: snap,
      replyEventId: 0,
      createId: () => "chat-persisted",
    });
    expect(initialSync.activeChatId).toBe("chat-persisted");
    expect(loadActiveChatId()).toBe("chat-persisted");
    savePersistedState(snap.persisted);

    // Reload with persisted active chat id.
    const chatsAfterReload = loadSavedChats();
    const persistedAfterReload = loadPersistedState();
    const restoredId = resolveInitialActiveChatId(
      chatsAfterReload,
      persistedAfterReload,
    );
    expect(restoredId).toBe("chat-persisted");

    const mountSync = syncActiveSavedChat({
      hasSavedAnalysis: true,
      demoOpen: false,
      activeChatId: restoredId,
      savedChats: chatsAfterReload,
      snapshot: makeSnapshot(
        persistedAfterReload.requestText,
        persistedAfterReload,
      ),
      replyEventId: 0,
      createId: () => "should-not-be-used",
    });
    expect(mountSync.savedChats).toBeNull();
    expect(loadSavedChats()).toHaveLength(1);

    // Legacy storage without briefready:active-chat:v1 and without optional fields.
    store.clear();
    const legacyState = {
      requestText: request,
      analysedText: request,
      aiInput: { ok: false as const, error: "offline" },
      labelOverrides: {},
      briefEdits: { "Project#0": "Dental clinic website" },
      replyPoints: [],
      spreadMode: "off" as const,
      spreadRates: clonePreset(PRESETS.mid),
    };
    const legacyChat: SavedChat = {
      id: "legacy-chat-1",
      title: request,
      summary: request,
      updatedAt: 1700000000000,
      snapshot: {
        persisted: legacyState,
        replyText: "1a",
        replyFeedback: { appliedCount: 1, unresolved: [] },
        briefVersion: "v2",
        selectedPointId: "p-1",
      },
    };
    store.set(STORAGE_KEY, JSON.stringify(legacyState));
    store.set(CHATS_KEY, JSON.stringify([legacyChat]));

    const legacyLoadedChats = loadSavedChats();
    const legacyLoadedState = loadPersistedState();
    const matchedId = resolveInitialActiveChatId(
      legacyLoadedChats,
      legacyLoadedState,
    );
    expect(matchedId).toBe("legacy-chat-1");

    const legacyMountSync = syncActiveSavedChat({
      hasSavedAnalysis: true,
      demoOpen: false,
      activeChatId: matchedId,
      savedChats: legacyLoadedChats,
      snapshot: {
        persisted: legacyLoadedState,
        replyText: "",
        replyFeedback: null,
        briefVersion: "v2",
        selectedPointId: null,
      },
      replyEventId: 0,
      createId: () => "duplicate-id",
    });
    expect(legacyMountSync.savedChats).toBeNull();
    expect(loadSavedChats().map((c) => c.id)).toEqual(["legacy-chat-1"]);
    expect(loadSavedChats()[0]?.snapshot.replyFeedback).toEqual({
      appliedCount: 1,
      unresolved: [],
    });

    // App mounts cleanly with legacy data without throwing.
    const html = renderToStaticMarkup(createElement(App));
    // Since the refresh fix the active saved chat opens straight away instead of the start page.
    expect(html.toLowerCase()).toContain("dental clinic");
    // Without an active chat id the start page still lists the saved chats.
    store.delete("briefready:active-chat:v1");
    const landing = renderToStaticMarkup(createElement(App));
    expect(landing).toContain("Your saved chats");
    expect(landing).toContain("Need A 5 Page Dental Clinic Site With Booking Form");
  });

  it("3. starting the tour from the home screen shows results during steps 3-8 and Skip restores the previous view", () => {
    const homeSnap = {
      showSavedAnalysis: false,
      editedRequestFromHome: true,
      activeChatId: null,
    };

    const started = startDemoTourState(homeSnap);
    expect(started.showSavedAnalysis).toBe(false);
    expect(shouldShowResultsInTourStep(0)).toBe(false);
    expect(shouldShowResultsInTourStep(1)).toBe(false);

    // Steps 3-8 (0-based indices 2..7) show the results workspace.
    for (let stepIdx = 2; stepIdx <= 7; stepIdx += 1) {
      expect(shouldShowResultsInTourStep(stepIdx)).toBe(true);
    }

    // Skipping during steps 3-8 restores the home screen and pre-tour flags.
    const skippedFromStep5 = skipDemoTourState(started.preTourSnapshot);
    expect(skippedFromStep5.demoOpen).toBe(false);
    expect(skippedFromStep5.demoStepIndex).toBe(0);
    expect(skippedFromStep5.showSavedAnalysis).toBe(false);
    expect(skippedFromStep5.editedRequestFromHome).toBe(true);
    expect(skippedFromStep5.activeChatId).toBeNull();

    // Starting from an open results view and skipping restores results view and chat id.
    const fromResults = startDemoTourState({
      showSavedAnalysis: true,
      editedRequestFromHome: false,
      activeChatId: "chat-open",
    });
    expect(fromResults.showSavedAnalysis).toBe(false);
    const skippedFromResults = skipDemoTourState(fromResults.preTourSnapshot);
    expect(skippedFromResults.showSavedAnalysis).toBe(true);
    expect(skippedFromResults.activeChatId).toBe("chat-open");
  });

  it("4. cancelling a re-analysis keeps the current chat id and assigns a new id only after success", async () => {
    const controller = new AbortController();
    const pendingFetch = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => {
              reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
            },
            { once: true },
          );
        }),
    );

    const promise = executeAnalysisRequest("Need a custom bakery website.", {
      fetchImpl: pendingFetch,
      signal: controller.signal,
    });
    controller.abort();
    const cancelledResult = await promise;
    expect(cancelledResult.ok).toBe(false);

    // When re-analysis is cancelled (ran = false), the existing chat id is kept.
    expect(
      computeReanalysisChatId("chat-1", false, () => "chat-new"),
    ).toBe("chat-1");

    // Only when re-analysis succeeds (ran = true) is a new chat id assigned.
    expect(
      computeReanalysisChatId("chat-1", true, () => "chat-new"),
    ).toBe("chat-new");
  });

  it("5. validates saved chats with corrupt nested fields using loadPersistedState validators without crashing", () => {
    const text = "Need a 5 page website for my bakery by 15 Jan.";
    const corruptChatsPayload = [
      {
        id: "corrupt-nested",
        title: "Bakery website",
        updatedAt: 1700000000000,
        snapshot: {
          persisted: {
            requestText: text,
            analysedText: text,
            aiInput: {
              ok: true,
              points: [
                null,
                { decision: "not-a-decision", value: "x", quotes: ["x"] },
                {
                  decision: "pages",
                  value: "5 pages",
                  suggested_label: "confirmed",
                  quotes: ["5 page"],
                },
              ],
            },
            labelOverrides: null,
            briefEdits: ["not-an-object"],
            replyPoints: "not-an-array",
            spreadMode: "bogus-mode",
            spreadRates: { setupDays: "bad", orders: null },
            frozenQuestions: [{ decision: "invalid", text: 123, options: null }],
            ignoredReplyParts: [42, "valid ignored part", null],
          },
          replyText: "",
          replyFeedback: {
            appliedCount: 1,
            unresolved: [
              null,
              { token: 99, reason: "bad" },
              { token: "2?", reason: "ambiguous" },
            ],
            unused: [123, "extra detail"],
          },
          briefVersion: "v2",
          selectedPointId: null,
        },
      },
      {
        id: "corrupt-feedback-root",
        title: "Corrupt feedback",
        updatedAt: 1700000000001,
        snapshot: {
          persisted: {
            requestText: text,
            analysedText: text,
            aiInput: { ok: true, points: "not-an-array" },
            labelOverrides: {
              p1: "bogus",
              p2: { label: "confirmed", reason: "Verified by user" },
            },
            briefEdits: {
              "Project#0": "Custom title",
              badEdit: 999,
            },
            replyPoints: [
              null,
              {
                id: "rp-1",
                decision: "budget",
                value: "₹20k",
                label: "confirmed",
                quotes: ["20k"],
              },
            ],
            spreadMode: "mid",
            spreadRates: clonePreset(PRESETS.mid),
          },
          replyText: "",
          replyFeedback: { appliedCount: 1, unresolved: "corrupt" },
          briefVersion: "v1",
          selectedPointId: null,
        },
      },
    ];

    store.set(CHATS_KEY, JSON.stringify(corruptChatsPayload));
    store.set(
      STORAGE_KEY,
      JSON.stringify(corruptChatsPayload[0]!.snapshot.persisted),
    );

    const persistedLoaded = loadPersistedState();
    const chats = loadSavedChats();
    expect(chats).toHaveLength(2);

    const first = chats[0]!;
    expect(first.snapshot.persisted).toEqual(persistedLoaded);
    expect(first.snapshot.persisted.labelOverrides).toEqual({});
    expect(first.snapshot.persisted.briefEdits).toEqual({});
    expect(first.snapshot.persisted.replyPoints).toEqual([]);
    expect(first.snapshot.persisted.spreadMode).toBe("off");
    expect(first.snapshot.persisted.spreadRates).toEqual(
      clonePreset(PRESETS.mid),
    );
    expect(first.snapshot.persisted.frozenQuestions).toBeUndefined();
    expect(first.snapshot.persisted.ignoredReplyParts).toEqual([
      "valid ignored part",
    ]);
    expect(first.snapshot.replyFeedback).toEqual({
      appliedCount: 1,
      unresolved: [{ token: "2?", reason: "ambiguous" }],
      unused: ["extra detail"],
    });

    const second = chats[1]!;
    expect(second.snapshot.persisted.aiInput).toEqual({
      ok: false,
      error: "AI response missing points array.",
    });
    expect(second.snapshot.persisted.labelOverrides).toEqual({
      p2: { label: "confirmed", reason: "Verified by user" },
    });
    expect(second.snapshot.persisted.briefEdits).toEqual({
      "Project#0": "Custom title",
    });
    expect(second.snapshot.persisted.replyPoints).toHaveLength(1);
    expect(second.snapshot.replyFeedback).toBeNull();

    // Pipeline and full App render must not crash on sanitized saved chats.
    for (const chat of chats) {
      expect(() =>
        runPipeline(
          chat.snapshot.persisted.analysedText!,
          chat.snapshot.persisted.aiInput!,
        ),
      ).not.toThrow();
    }
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain("Your saved chats");
    expect(html).toContain("Bakery website");
  });

  it("6. restoring a saved chat clears the pending edit-removed / Undo state of the previous chat", () => {
    const targetSnap = makeSnapshot("Need a portfolio site with 4 pages.", {
      briefEdits: { "Project#0": "Portfolio site" },
    });

    const restored = buildRestoredBriefState(targetSnap);
    expect(restored.editRemoval).toBeNull();
    expect(restored.pendingUndo).toBeNull();
    expect(restored.briefEdits).toEqual({ "Project#0": "Portfolio site" });
    expect(restored.analysedText).toBe("Need a portfolio site with 4 pages.");

    const pipeline = runPipeline(restored.analysedText!, restored.aiInput!);

    const beforeRestoreHtml = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief: pipeline.brief,
        v1Brief: null,
        briefVersion: "v2",
        onChangeBriefVersion: () => {},
        edits: restored.briefEdits,
        onEditLine: () => {},
        onResetEdits: () => {},
        removedEditCount: 1,
        canUndoRemovedEdits: true,
        onUndoRemovedEdits: () => {},
      }),
    );
    expect(beforeRestoreHtml).toContain("1 edit removed because the line changed");
    expect(beforeRestoreHtml).toContain("Undo");

    const afterRestoreHtml = renderToStaticMarkup(
      createElement(BriefEditor, {
        brief: pipeline.brief,
        v1Brief: null,
        briefVersion: "v2",
        onChangeBriefVersion: () => {},
        edits: restored.briefEdits,
        onEditLine: () => {},
        onResetEdits: () => {},
        removedEditCount: restored.editRemoval ? 1 : 0,
        canUndoRemovedEdits: Boolean(restored.editRemoval?.undo),
        onUndoRemovedEdits: () => {},
      }),
    );
    expect(afterRestoreHtml).not.toContain("removed because the line changed");
    expect(afterRestoreHtml).not.toContain(">Undo<");
  });
});
