import type { BriefStateSnapshot } from "../hooks/useBriefState";
import { maskAllPersonalInfo } from "../core/mask";

const CHAT_HISTORY_KEY = "briefready:chats:v1";
const MAX_SAVED_CHATS = 30;

export type SavedChat = {
  id: string;
  title: string;
  updatedAt: number;
  snapshot: BriefStateSnapshot;
};

export function loadSavedChats(): SavedChat[] {
  try {
    const raw = window.localStorage.getItem(CHAT_HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SavedChat =>
      typeof item === "object" && item !== null &&
      typeof item.id === "string" && typeof item.title === "string" &&
      typeof item.updatedAt === "number" && Number.isFinite(item.updatedAt) && typeof item.snapshot === "object" &&
      item.snapshot !== null && typeof item.snapshot.persisted === "object" &&
      item.snapshot.persisted !== null && typeof item.snapshot.persisted.requestText === "string" &&
      typeof item.snapshot.persisted.analysedText === "string" &&
      typeof item.snapshot.persisted.aiInput === "object" && item.snapshot.persisted.aiInput !== null &&
      typeof item.snapshot.replyText === "string" &&
      (item.snapshot.briefVersion === "v1" || item.snapshot.briefVersion === "v2") &&
      (item.snapshot.selectedPointId === null || typeof item.snapshot.selectedPointId === "string"),
    ).slice(0, MAX_SAVED_CHATS);
  } catch {
    return [];
  }
}

export function saveChat(id: string, snapshot: BriefStateSnapshot): SavedChat[] {
  const safeSnapshot: BriefStateSnapshot = {
    ...snapshot,
    persisted: {
      ...snapshot.persisted,
      requestText: maskAllPersonalInfo(snapshot.persisted.requestText),
    },
  };
  const title = safeSnapshot.persisted.requestText.replace(/\s+/g, " ").trim().slice(0, 80) || "Untitled request";
  const chat: SavedChat = { id, title, updatedAt: Date.now(), snapshot: safeSnapshot };
  const chats = [chat, ...loadSavedChats().filter((item) => item.id !== id)].slice(0, MAX_SAVED_CHATS);
  try {
    window.localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(chats));
  } catch {
    // Keep the active draft usable if browser storage is unavailable.
  }
  return chats;
}
