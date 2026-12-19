import { call } from "@decky/api";
import { currentLocale, t } from "./i18n";

// Plus: what the running game tells Steam it is doing ("Exploring Japan"),
// shown as the second line of the Discord activity, and the device ("On Steam
// Deck") as the third. Steam already localizes the game's Rich Presence tokens
// for its friends list; we read that same text from Steam's own friends store,
// so nothing touches the game itself. Both lines follow Steamcord's language.
declare const g_FriendsUIApp: any;

export const GAME_STATUS_POLL_MS = 10000;
const MAX_LEN = 128;
// Steam's EGamingDeviceType for a Steam Deck.
export const DEVICE_STEAM_DECK = 544;

// Steamcord language -> Steam language name.
export const STEAM_LANGUAGE: Record<string, string> = {
  en: "english", pt: "brazilian", fr: "french", de: "german", es: "spanish",
  it: "italian", nl: "dutch", pl: "polish", ru: "russian",
};

const TOKENS_TTL_MS = 6 * 60 * 60 * 1000;
const TOKENS_RETRY_MS = 10 * 60 * 1000;

// Steam only keeps its own language and English; other languages come from
// Steam's public Web API, once per game and language.
const tokenCache = new Map<string, { at: number; tokens: Map<string, string> | null }>();
const tokenFetches = new Set<string>();

function cachedTokens(appId: number, lang: string): Map<string, string> | null | undefined {
  const hit = tokenCache.get(`${appId}|${lang}`);
  if (!hit) return undefined;
  if (Date.now() - hit.at > (hit.tokens ? TOKENS_TTL_MS : TOKENS_RETRY_MS)) return undefined;
  return hit.tokens;
}

function fetchTokens(appId: number, lang: string) {
  const key = `${appId}|${lang}`;
  if (tokenFetches.has(key)) return;
  tokenFetches.add(key);
  const url = `https://api.steampowered.com/ICommunityService/GetAppRichPresenceLocalization/v1/?appid=${appId}&language=${lang}`;
  fetch(url)
    .then((r) => (r.ok ? r.json() : null))
    .then((body: any) => {
      const list = body?.response?.token_lists?.find((l: any) => l?.language === lang)?.tokens;
      const tokens = new Map<string, string>();
      if (Array.isArray(list)) {
        for (const tk of list) {
          if (typeof tk?.name === "string" && typeof tk?.value === "string") tokens.set(tk.name.toLowerCase(), tk.value);
        }
      }
      return tokens.size ? tokens : null;
    })
    .catch(() => null)
    .then((tokens) => {
      tokenCache.set(key, { at: Date.now(), tokens });
      if (tokenCache.size > 64) tokenCache.delete(tokenCache.keys().next().value!);
      tokenFetches.delete(key);
      if (tokens) syncGameStatus();
    });
}

// The Rich Presence in another language, through Steam's own localizer (it
// fills in the values the game sends, like a region or a car), or null to keep
// the text Steam shows.
export function localizeStatus(persona: any, appId: number, lang: string): string | null {
  const loc = g_FriendsUIApp?.m_AppInfoStore?.GetRichPresenceLoc?.(appId);
  const display = persona?.m_mapRichPresence?.get?.("steam_display");
  if (!loc?.m_mapLanguages || !display || !lang) return null;
  const steamLang = [...loc.m_mapLanguages.keys()].find((l: string) => l !== "english") || "english";
  if (lang === steamLang) return null;
  let list = loc.GetTokenList(lang);
  if (!list) {
    const cached = cachedTokens(appId, lang);
    if (cached === undefined) fetchTokens(appId, lang);
    list = cached || null;
  }
  if (!list) return null;
  const view = Object.create(loc);
  view.GetTokenList = (l: string) => (l === steamLang ? list : loc.GetTokenList(l));
  const text = String(view.Localize(display, persona.m_mapRichPresence) ?? "").trim();
  return text && !text.startsWith("#") ? text : null;
}

export function readGameStatus(): string {
  try {
    const persona = g_FriendsUIApp?.FriendStore?.self?.m_persona;
    const appId = Number(persona?.m_unGamePlayedAppID) || 0;
    if (!persona || !appId) return "";
    let text: string | null = null;
    try { text = localizeStatus(persona, appId, STEAM_LANGUAGE[currentLocale()] ?? ""); } catch { text = null; }
    if (text === null) text = String(persona.GetCurrentGameStatus?.() || "");
    return text.replace(/\s+/g, " ").trim().slice(0, MAX_LEN);
  } catch {
    return "";
  }
}

// Plus: what the backend found about this device, and the user's choice for it.
export type DeviceInfo = { kind: string; mode: "auto" | "custom"; name: string };
let deviceInfo: DeviceInfo | null = null;

export function getDeviceInfo(): DeviceInfo | null {
  return deviceInfo;
}

export function setDeviceInfo(info: DeviceInfo) {
  deviceInfo = info;
  syncGameStatus();
}

export function loadDeviceInfo() {
  call<[], DeviceInfo>("get_rpc_device_info")
    .then((info) => { if (info && typeof info.kind === "string") setDeviceInfo(info); })
    .catch(() => {});
}

// The automatic text for a device kind ("On Steam Deck", "On SteamOS").
export function autoDeviceText(kind: string | undefined, steamDevice?: number): string {
  if (kind === "steam_deck") return t("rpc_on_steam_deck");
  if (kind === "ps5") return t("rpc_on_ps5");
  if (kind === "steamos") return t("rpc_on_steamos");
  // Windows, or the backend has not answered yet: trust Steam's own device type.
  return steamDevice === DEVICE_STEAM_DECK ? t("rpc_on_steam_deck") : "";
}

export function deviceText(info: DeviceInfo | null, steamDevice?: number): string {
  if (info?.mode === "custom" && info.name.trim()) return info.name.trim();
  return autoDeviceText(info?.kind, steamDevice);
}

export function readDevice(): string {
  try {
    const persona = g_FriendsUIApp?.FriendStore?.self?.m_persona;
    if (!persona?.m_unGamePlayedAppID) return "";
    return deviceText(deviceInfo, Number(persona.m_eGamingDeviceType));
  } catch {
    return "";
  }
}

let lastSent: string | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let personaReg: any = null;

// Sends the lines when they changed, or always with force (a new game started:
// the backend has just cleared the previous game's line).
export function syncGameStatus(force = false) {
  const status = readGameStatus();
  const device = readDevice();
  const key = status + "\u0000" + device;
  if (!force && key === lastSent) return;
  lastSent = key;
  call("set_rpc_status", status, device).catch(() => { lastSent = null; });
}

export function startGameStatus() {
  stopGameStatus();
  try {
    personaReg = g_FriendsUIApp?.FriendStore?.AddPersonaStateChangedCallback?.(() => syncGameStatus()) ?? null;
  } catch {
    personaReg = null;
  }
  // Safety net: the callback is internal to Steam and may change. It also
  // picks up a language change made in Steamcord's settings.
  pollTimer = setInterval(() => syncGameStatus(), GAME_STATUS_POLL_MS);
  syncGameStatus(true);
  loadDeviceInfo();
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
