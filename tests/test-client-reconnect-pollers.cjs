// Plus: connect() runs on every reconnect attempt. The voice, stream and render
// pollers must be created once per page, and a new socket must still receive
// the current voice channel and streams.
const fs = require("fs"), vm = require("vm"), assert = require("node:assert/strict");
const src = fs.readFileSync("defaults/steamcord_client.js", "utf8");
const start = src.indexOf("if (!window.__sc_pollersStarted) {");
const end = src.indexOf("} // end of the once-per-page pollers");
assert.ok(start > 0 && end > start, "poller block markers present");
const block = src.slice(start, end + 1);

const intervals = [], sent = [], fetched = [];
const socket = () => ({ readyState: 1, send: (m) => sent.push(JSON.parse(m)) });
const window = {
  STEAMCORD_WS: socket(),
  STEAMCORD_VIDEO: {},
  __scCompat: { store: (name) => name === "SelectedChannelStore"
    ? { getVoiceChannelId: () => "200" }
    : name === "VoiceStateStore" ? { getVoiceStatesForChannel: () => ({ "7": { selfStream: true } }) } : {} },
  __sc_names: () => ({}),
  __sc_streamsForChannel: () => [{ key: "guild:1:200:7", s: { ownerId: "7" } }],
};
const context = {
  window, Vencord: { Webpack: { Common: { ChannelStore: { getChannel: () => ({ guild_id: "1" }) }, UserStore: { getCurrentUser: () => ({ id: "9" }) } } } },
  setInterval: (fn) => { intervals.push(fn); return intervals.length; },
  setTimeout: () => 0,
  fetch: (url) => { fetched.push(url); return Promise.resolve(); },
  encodeURIComponent, JSON, Set, Map, String, Object, console: { log() {} },
};
vm.createContext(context);
const connectOnce = () => vm.runInContext(block, context);
connectOnce();
connectOnce();
connectOnce();
assert.equal(intervals.length, 3, "three pollers per page, not three per reconnect");

const tick = () => intervals.forEach((fn) => fn());
tick();
assert.equal(sent.filter((m) => m.type === "VOICE_CHANNEL_SELECT").length, 1);
assert.equal(sent.filter((m) => m.type === "STREAM_START").length, 1);
assert.equal(fetched.filter((u) => u.includes("voice_render")).length, 1);
tick();
assert.equal(sent.filter((m) => m.type === "VOICE_CHANNEL_SELECT").length, 1, "no resend on the same socket");
assert.equal(sent.filter((m) => m.type === "STREAM_START").length, 1);

window.STEAMCORD_WS = socket(); // backend restarted, client reconnected
tick();
assert.equal(sent.filter((m) => m.type === "VOICE_CHANNEL_SELECT").length, 2, "new socket gets the voice channel");
assert.equal(sent.filter((m) => m.type === "STREAM_START").length, 2, "new socket gets the active streams");
assert.equal(fetched.filter((u) => u.includes("voice_render")).length, 2, "new backend gets voice_render");

window.STEAMCORD_WS = { readyState: 0, send() { throw Error("CONNECTING"); } };
tick(); // a socket still connecting is skipped, not reset
assert.equal(fetched.filter((u) => u.includes("voice_render")).length, 2);
console.log("Client pollers: once per page, state resent to a new socket, connecting socket skipped: OK");
