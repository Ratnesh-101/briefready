import type { ReplyFeedback } from "../components/ReplyBox";
import { isBriefVersion } from "../core/briefVersion";
import type { UnresolvedItem } from "../core/replyparser";
import type { BriefStateSnapshot } from "../hooks/useBriefState";
import { maskAllPersonalInfo } from "../core/mask";
import { normalizeProjectKind } from "../core/projectKind";
import { buildChatMetadata } from "./chatGist";
import {
  parsePersistedPackApproval,
  parsePersistedRecord,
  sanitizePersistedState,
  type PersistedState,
} from "./persistence";

const CHAT_HISTORY_KEY = "briefready:chats:v1";
const ACTIVE_CHAT_ID_KEY = "briefready:active-chat:v1";
const MAX_SAVED_CHATS = 30;

export type SavedChat = {
  id: string;
  title: string;
  summary: string;
  updatedAt: number;
  snapshot: BriefStateSnapshot;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSavedReplyFeedback(raw: unknown): ReplyFeedback | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  if (
    typeof raw.appliedCount !== "number" ||
    !Number.isFinite(raw.appliedCount) ||
    raw.appliedCount < 0 ||
    !Array.isArray(raw.unresolved)
  ) {
    return null;
  }
  const unresolved: UnresolvedItem[] = [];
  for (const item of raw.unresolved) {
    if (!isPlainObject(item)) {
      continue;
    }
    if (typeof item.token !== "string" || typeof item.reason !== "string") {
      continue;
    }
    unresolved.push({
      token: item.token,
      reason: item.reason,
      ...(typeof item.hedge === "string" ? { hedge: item.hedge } : {}),
      ...(typeof item.phrase === "string" ? { phrase: item.phrase } : {}),
    });
  }
  const unused = Array.isArray(raw.unused)
    ? raw.unused.filter((part): part is string => typeof part === "string")
    : undefined;
  return {
    appliedCount: raw.appliedCount,
    unresolved,
    ...(unused !== undefined ? { unused } : {}),
  };
}

function parseSavedChat(item: unknown): SavedChat | null {
  if (!isPlainObject(item)) return null;
  if (
    typeof item.id !== "string" ||
    typeof item.title !== "string" ||
    typeof item.updatedAt !== "number" ||
    !Number.isFinite(item.updatedAt) ||
    Number.isNaN(new Date(item.updatedAt).getTime()) ||
    !isPlainObject(item.snapshot)
  ) {
    return null;
  }
  const snap = item.snapshot;
  if (
    !isPlainObject(snap.persisted) ||
    typeof snap.persisted.requestText !== "string" ||
    typeof snap.persisted.analysedText !== "string" ||
    !isPlainObject(snap.persisted.aiInput) ||
    typeof snap.replyText !== "string" ||
    !isBriefVersion(snap.briefVersion) ||
    (snap.selectedPointId !== null && typeof snap.selectedPointId !== "string")
  ) {
    return null;
  }
  const persisted = parsePersistedRecord(snap.persisted);
  if (persisted.analysedText === null || persisted.aiInput === null) {
    return null;
  }
  const snapshot: BriefStateSnapshot = {
    persisted, replyText: snap.replyText,
    replyFeedback: parseSavedReplyFeedback(snap.replyFeedback),
    briefVersion: snap.briefVersion, selectedPointId: snap.selectedPointId,
  };
  const metadata = buildChatMetadata(snapshot);
  return { id: item.id, ...metadata, updatedAt: item.updatedAt, snapshot };
}

export function loadSavedChats(): SavedChat[] {
  try {
    const raw = window.localStorage.getItem(CHAT_HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const chats: SavedChat[] = [];
    for (const item of parsed) {
      let chat: SavedChat | null = null;
      try {
        chat = parseSavedChat(item);
      } catch {
        // One unreadable saved chat must not hide the others.
        chat = null;
      }
      if (chat) {
        chats.push(chat);
      }
      if (chats.length >= MAX_SAVED_CHATS) {
        break;
      }
    }
    return chats;
  } catch {
    return [];
  }
}

function findOldestEvictableIndex(chats: SavedChat[]): number {
  let oldestIdx = chats.length - 1;
  for (let i = chats.length - 2; i >= 1; i -= 1) {
    if (chats[i]!.updatedAt < chats[oldestIdx]!.updatedAt) {
      oldestIdx = i;
    }
  }
  return oldestIdx;
}

export function saveChat(id: string, snapshot: BriefStateSnapshot): SavedChat[] {
  const persisted = sanitizePersistedState(snapshot.persisted);
  const safeSnapshot: BriefStateSnapshot = {
    ...snapshot,
    persisted,
  };
  const metadata = buildChatMetadata(safeSnapshot);
  const chat: SavedChat = { id, ...metadata, updatedAt: Date.now(), snapshot: safeSnapshot };
  const candidate = [chat, ...loadSavedChats().filter((item) => item.id !== id)].slice(0, MAX_SAVED_CHATS);
  while (candidate.length > 0) {
    try {
      window.localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(candidate));
      return candidate;
    } catch {
      if (candidate.length === 1) {
        break;
      }
      candidate.splice(findOldestEvictableIndex(candidate), 1);
    }
  }
  return loadSavedChats();
}

export function loadActiveChatId(): string | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_CHAT_ID_KEY);
    return typeof raw === "string" && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function saveActiveChatId(id: string | null): void {
  try {
    if (id === null || id.length === 0) {
      if (typeof window.localStorage.removeItem === "function") {
        window.localStorage.removeItem(ACTIVE_CHAT_ID_KEY);
      } else {
        window.localStorage.setItem(ACTIVE_CHAT_ID_KEY, "");
      }
    } else {
      window.localStorage.setItem(ACTIVE_CHAT_ID_KEY, id);
    }
  } catch {
    // Ignore storage errors.
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((item, idx) => deepEqual(item, b[idx]));
  }
  if (typeof a === "object" && typeof b === "object") {
    const aObj = a as Record<string, unknown>;
    const bObj = b as Record<string, unknown>;
    const aKeys = Object.keys(aObj).filter((k) => aObj[k] !== undefined);
    const bKeys = Object.keys(bObj).filter((k) => bObj[k] !== undefined);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every(
      (k) =>
        Object.prototype.hasOwnProperty.call(bObj, k) &&
        deepEqual(aObj[k], bObj[k]),
    );
  }
  return false;
}

function normalizePersistedForMatch(p: PersistedState) {
  return {
    requestText: maskAllPersonalInfo(p.requestText),
    analysedText: p.analysedText,
    aiInput: p.aiInput,
    labelOverrides: p.labelOverrides,
    briefEdits: p.briefEdits,
    replyPoints: p.replyPoints,
    spreadMode: p.spreadMode,
    spreadRates: p.spreadRates,
    ignoredReplyParts: p.ignoredReplyParts ?? [],
    projectKind: normalizeProjectKind(p.projectKind),
    includeEstimateInPack: p.includeEstimateInPack === true,
    packApproval: parsePersistedPackApproval(p.packApproval),
  };
}

export function persistedStatesMatch(
  a: PersistedState,
  b: PersistedState,
): boolean {
  return deepEqual(
    normalizePersistedForMatch(a),
    normalizePersistedForMatch(b),
  );
}

export function snapshotsMatch(
  a: BriefStateSnapshot,
  b: BriefStateSnapshot,
): boolean {
  return (
    persistedStatesMatch(a.persisted, b.persisted) &&
    a.replyText === b.replyText &&
    deepEqual(a.replyFeedback, b.replyFeedback) &&
    a.briefVersion === b.briefVersion &&
    a.selectedPointId === b.selectedPointId
  );
}

/**
 * Finds the saved chat referenced by `ACTIVE_CHAT_ID_KEY` on initial load,
 * returning `null` if no active id is stored, storage is unavailable, or the
 * chat no longer exists in `chats`.
 */
export function findInitialActiveSavedChat(chats: SavedChat[]): SavedChat | null {
  const storedId = loadActiveChatId();
  if (storedId === null) {
    return null;
  }
  return chats.find((chat) => chat.id === storedId) ?? null;
}

/**
 * Restores the persisted active chat id on mount, or matches the restored draft
 * against `savedChats` when no active chat id was stored (e.g. legacy storage).
 */
export function resolveInitialActiveChatId(
  chats: SavedChat[],
  persisted: PersistedState,
): string | null {
  if (persisted.analysedText === null || persisted.aiInput === null) {
    return null;
  }
  const storedId = loadActiveChatId();
  if (storedId !== null) {
    const storedChat = chats.find((chat) => chat.id === storedId);
    if (
      storedChat &&
      storedChat.snapshot.persisted.analysedText === persisted.analysedText
    ) {
      return storedId;
    }
  }
  const matched = chats.find((chat) =>
    persistedStatesMatch(chat.snapshot.persisted, persisted),
  );
  return matched?.id ?? null;
}

/**
 * Syncs the active analysis into `savedChats`, skipping writes when the active
 * chat already matches (e.g. on mount reload or after skipping the demo tour).
 */
export function syncActiveSavedChat(args: {
  hasSavedAnalysis: boolean;
  demoOpen: boolean;
  activeChatId: string | null;
  savedChats: SavedChat[];
  snapshot: BriefStateSnapshot;
  replyEventId: number;
  createId?: () => string;
}): {
  activeChatId: string | null;
  savedChats: SavedChat[] | null;
} {
  if (!args.hasSavedAnalysis || args.demoOpen) {
    return { activeChatId: args.activeChatId, savedChats: null };
  }
  if (args.activeChatId !== null) {
    const existing = args.savedChats.find(
      (chat) => chat.id === args.activeChatId,
    );
    if (
      existing &&
      persistedStatesMatch(
        existing.snapshot.persisted,
        args.snapshot.persisted,
      ) &&
      (args.replyEventId === 0 ||
        snapshotsMatch(existing.snapshot, args.snapshot))
    ) {
      saveActiveChatId(args.activeChatId);
      return { activeChatId: args.activeChatId, savedChats: null };
    }
  }
  const id =
    args.activeChatId ??
    args.createId?.() ??
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}`;
  const savedChats = saveChat(id, args.snapshot);
  const persisted = savedChats.some((chat) => chat.id === id);
  if (persisted) {
    saveActiveChatId(id);
  }
  return {
    activeChatId: persisted ? id : args.activeChatId,
    savedChats,
  };
}
