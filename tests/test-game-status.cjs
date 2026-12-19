// Plus: the frontend reads the running game's Steam status from Steam's own
// friends store, in Steamcord's language, plus the device line, and sends them
// to the backend only when they change.
const fs = require("fs"), vm = require("vm"), ts = require("typescript"), assert = require("node:assert/strict");
const out = ts.transpileModule(fs.readFileSync("src/gameStatus.ts", "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;

// A stand-in for Steam's Rich Presence localization object: the same shape and
// the same Localize() logic (Steam's language first, English as fallback,
// %key% filled from the Rich Presence map).
const STEAM_LANG = "brazilian";
const loc = {
  m_mapLanguages: new Map([
    ["brazilian", new Map([["#rp_region", "Explorando a Região de %region%"], ["#rp_race", "Numa corrida"]])],
    ["english", new Map([["#rp_region", "Exploring the %region% Region"], ["#rp_race", "In a race"]])],
  ]),
  GetTokenList(l) { return this.m_mapLanguages.has(l) ? this.m_mapLanguages.get(l) : null; },
  Localize(token, rp) {
    const x = this.GetTokenList(STEAM_LANG), e = STEAM_LANG !== "english" ? this.GetTokenList("english") : null;
    const raw = x?.get(token.toLowerCase()) ?? e?.get(token.toLowerCase()) ?? token;
    return raw.replace(/%(\w+)%/g, (_, k) => rp.get(k) ?? "");
  },
};

const calls = [], intervals = new Map(), callbacks = new Set(), fetches = [];
let nextId = 1, unregistered = 0, locale = "pt";
const rp = new Map([["steam_display", "#RP_REGION"], ["region", "Minamino"]]);
const persona = {
  m_unGamePlayedAppID: 2483190, m_eGamingDeviceType: 544, m_mapRichPresence: rp, status: "Explorando a Região de Minamino",
  GetCurrentGameStatus() { return this.status; },
};
const g_FriendsUIApp = {
  FriendStore: { self: { m_persona: persona },
    AddPersonaStateChangedCallback: (fn) => { callbacks.add(fn); return { Unregister: () => { callbacks.delete(fn); unregistered++; } }; } },
  m_AppInfoStore: { GetRichPresenceLoc: () => loc },
};
let pendingFetch = null;
const context = {
  exports: {}, g_FriendsUIApp, String, Number, Map, Date, Object, Array,
  setInterval: (fn, ms) => { const id = nextId++; intervals.set(id, fn); return id; },
  clearInterval: (id) => intervals.delete(id),
  fetch: (url) => { fetches.push(url); return pendingFetch = Promise.resolve({ ok: true, json: async () => ({ response: { token_lists: [{ language: "french", tokens: [{ name: "#RP_REGION", value: "Explore la région de %region%" }] }] } }) }); },
  require: (n) => n === "@decky/api" ? { call: async (...a) => { if (a[0] !== "get_rpc_device_info") calls.push(a); return true; } }
    : n === "./i18n" ? { currentLocale: () => locale, t: (k) => (k === "rpc_on_ps5"
      ? { pt: "No PS5 com SteamOS", en: "On PS5 with SteamOS", fr: "Sur PS5 avec SteamOS" }
      : k === "rpc_on_steamos" ? { pt: "No SteamOS", en: "On SteamOS", fr: "Sur SteamOS" }
      : { pt: "No Steam Deck", en: "On Steam Deck", fr: "Sur Steam Deck" })[locale] } : {},
};
vm.runInNewContext(out, context);
const gs = context.exports;
const fireSteam = () => { for (const fn of callbacks) fn(); };
const tick = () => new Promise((r) => setTimeout(r, 0));

(async () => {
  gs.startGameStatus();
  assert.deepEqual(calls.at(-1), ["set_rpc_status", "Explorando a Região de Minamino", "No Steam Deck"]);
  assert.equal(callbacks.size, 1); assert.equal(intervals.size, 1);
  fireSteam(); fireSteam();
  assert.equal(calls.length, 1, "unchanged lines are not sent again");

  // Steam's own language: the text Steam shows, as is.
  persona.status = "  Conferindo   as novidades ";
  rp.set("steam_display", "#RP_UNKNOWN");
  fireSteam();
  assert.deepEqual(calls.at(-1), ["set_rpc_status", "Conferindo as novidades", "No Steam Deck"]);

  // English is already in Steam: translated at once, values filled in.
  rp.set("steam_display", "#RP_REGION");
  locale = "en";
  fireSteam();
  assert.deepEqual(calls.at(-1), ["set_rpc_status", "Exploring the Minamino Region", "On Steam Deck"]);

  // French is not in Steam: Steam's text until the Web API answers, then French.
  locale = "fr";
  persona.status = "Explorando a Região de Minamino";
  fireSteam();
  assert.deepEqual(calls.at(-1), ["set_rpc_status", "Explorando a Região de Minamino", "Sur Steam Deck"]);
  assert.equal(fetches.length, 1);
  assert.match(fetches[0], /GetAppRichPresenceLocalization\/v1\/\?appid=2483190&language=french$/);
  await pendingFetch; await tick(); await tick();
  assert.deepEqual(calls.at(-1), ["set_rpc_status", "Explore la région de Minamino", "Sur Steam Deck"]);
  fireSteam();
  assert.equal(fetches.length, 1, "the translation is fetched once per game and language");

  // Another device than a Steam Deck: no device line.
  persona.m_eGamingDeviceType = 1;
  fireSteam();
  assert.deepEqual(calls.at(-1), ["set_rpc_status", "Explore la région de Minamino", ""]);

  // Plus: the backend's answer wins over Steam's device type (a PS5 on
  // Bazzite may call itself a Steam Deck), and a typed name wins over both.
  persona.m_eGamingDeviceType = 544;
  gs.setDeviceInfo({ kind: "steamos", mode: "auto", name: "" });
  assert.deepEqual(calls.at(-1), ["set_rpc_status", "Explore la région de Minamino", "Sur SteamOS"]);
  gs.setDeviceInfo({ kind: "steamos", mode: "custom", name: "  Sur ma PS5 " });
  assert.deepEqual(calls.at(-1), ["set_rpc_status", "Explore la région de Minamino", "Sur ma PS5"]);
  gs.setDeviceInfo({ kind: "steam_deck", mode: "custom", name: "  " });
  assert.equal(gs.readDevice(), "Sur Steam Deck", "an empty typed name falls back to the automatic one");
  gs.setDeviceInfo({ kind: "pc", mode: "auto", name: "" });
  assert.equal(gs.readDevice(), "Sur Steam Deck", "Windows: Steam's own device type");
  persona.m_eGamingDeviceType = 1;
  assert.equal(gs.readDevice(), "", "a Windows PC: no device line");
  assert.equal(gs.autoDeviceText("steamos"), "Sur SteamOS");
  assert.equal(gs.autoDeviceText("ps5", 544), "Sur PS5 avec SteamOS", "a PS5 is named even if Steam says Steam Deck");

  // No status at all.
  locale = "pt"; rp.delete("steam_display"); persona.status = "";
  [...intervals.values()][0]();
  assert.deepEqual(calls.at(-1), ["set_rpc_status", "", ""], "no localized text: game name only");

  persona.m_unGamePlayedAppID = 0; persona.status = "stale"; persona.m_eGamingDeviceType = 544;
  assert.equal(gs.readGameStatus(), "", "no game running: no status");
  assert.equal(gs.readDevice(), "", "no game running: no device line");
  const n = calls.length;
  gs.syncGameStatus(true);
  assert.equal(calls.length, n + 1, "force sends even unchanged lines (new game)");
  gs.stopGameStatus();
  assert.equal(unregistered, 1); assert.equal(intervals.size, 0); assert.equal(callbacks.size, 0);
  console.log("Game status: Steamcord's language, device line, sent on change, released on unload: OK");
})().catch((e) => { console.error(e); process.exit(1); });
