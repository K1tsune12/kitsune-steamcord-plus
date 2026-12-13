// Plus: the frontend reads the running game's Steam status from Steam's own
// friends store and sends it to the backend only when it changes.
const fs = require("fs"), vm = require("vm"), ts = require("typescript"), assert = require("node:assert/strict");
const out = ts.transpileModule(fs.readFileSync("src/gameStatus.ts", "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const calls = [], intervals = new Map(), callbacks = new Set();
let nextId = 1, unregistered = 0;
const persona = { m_unGamePlayedAppID: 2483190, status: "Explorando o Japão", GetCurrentGameStatus() { return this.status; } };
const g_FriendsUIApp = { FriendStore: { self: { m_persona: persona },
  AddPersonaStateChangedCallback: (fn) => { callbacks.add(fn); return { Unregister: () => { callbacks.delete(fn); unregistered++; } }; } } };
const context = {
  exports: {}, g_FriendsUIApp, String,
  setInterval: (fn, ms) => { const id = nextId++; intervals.set(id, fn); return id; },
  clearInterval: (id) => intervals.delete(id),
  require: (n) => n === "@decky/api" ? { call: async (...a) => { calls.push(a); return true; } } : {},
};
vm.runInNewContext(out, context);
const gs = context.exports;
const fireSteam = () => { for (const fn of callbacks) fn(); };

gs.startGameStatus();
assert.deepEqual(calls.at(-1), ["set_rpc_status", "Explorando o Japão"]);
assert.equal(callbacks.size, 1); assert.equal(intervals.size, 1);
fireSteam(); fireSteam();
assert.equal(calls.length, 1, "unchanged status is not sent again");
persona.status = "  Conferindo   as novidades ";
fireSteam();
assert.deepEqual(calls.at(-1), ["set_rpc_status", "Conferindo as novidades"]);
persona.status = "";
[...intervals.values()][0]();
assert.deepEqual(calls.at(-1), ["set_rpc_status", ""], "no localized text: game name only");
persona.m_unGamePlayedAppID = 0; persona.status = "stale";
assert.equal(gs.readGameStatus(), "", "no game running: no status");
gs.syncGameStatus(true);
assert.equal(calls.length, 4, "force sends even an unchanged value (new game)");
gs.stopGameStatus();
assert.equal(unregistered, 1); assert.equal(intervals.size, 0); assert.equal(callbacks.size, 0);
console.log("Game status: read from Steam, sent on change, released on unload: OK");
