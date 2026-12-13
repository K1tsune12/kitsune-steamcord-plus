import { call } from "@decky/api";

// Plus: what the running game tells Steam it is doing ("Exploring Japan"),
// shown as the second line of the Discord activity. Steam already localizes
// the game's Rich Presence tokens for its friends list; we read that same text
// from Steam's own friends store, so nothing touches the game itself.
declare const g_FriendsUIApp: any;

export const GAME_STATUS_POLL_MS = 10000;
const MAX_LEN = 128;

let lastSent: string | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let personaReg: any = null;

export function readGameStatus(): string {
  try {
    const persona = g_FriendsUIApp?.FriendStore?.self?.m_persona;
    if (!persona || !persona.m_unGamePlayedAppID) return "";
    const text = String(persona.GetCurrentGameStatus?.() || "").replace(/\s+/g, " ").trim();
    return text.slice(0, MAX_LEN);
  } catch {
    return "";
  }
}

// Sends the status when it changed, or always with force (a new game started:
// the backend has just cleared the previous game's line).
export function syncGameStatus(force = false) {
  const status = readGameStatus();
  if (!force && status === lastSent) return;
  lastSent = status;
  call("set_rpc_status", status).catch(() => { lastSent = null; });
}

export function startGameStatus() {
  stopGameStatus();
  try {
    personaReg = g_FriendsUIApp?.FriendStore?.AddPersonaStateChangedCallback?.(() => syncGameStatus()) ?? null;
  } catch {
    personaReg = null;
  }
  // Safety net: the callback is internal to Steam and may change.
  pollTimer = setInterval(() => syncGameStatus(), GAME_STATUS_POLL_MS);
  syncGameStatus(true);
}

export function stopGameStatus() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  try {
    if (typeof personaReg === "function") personaReg();
    else personaReg?.Unregister?.() ?? personaReg?.unregister?.();
  } catch {}
  personaReg = null;
  lastSent = null;
}
