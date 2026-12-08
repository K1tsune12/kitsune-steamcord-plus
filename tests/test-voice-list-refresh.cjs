// Plus: the server and channel lists reload who is in each voice channel when
// our own call changes and periodically, instead of only when the view opens.
const fs = require("fs"), vm = require("vm"), ts = require("typescript"), assert = require("node:assert/strict");
const out = ts.transpileModule(fs.readFileSync("src/voiceListRefresh.ts", "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const listeners = new Set(), timers = new Map(), intervals = new Map();
let nextId = 1, cleanup = null;
const api = { addEventListener: (n, fn) => n === "state" && listeners.add(fn), removeEventListener: (n, fn) => listeners.delete(fn) };
const react = { useRef: (v) => ({ current: v }), useEffect: (fn) => { cleanup = fn(); } };
const context = {
  exports: {}, console,
  setTimeout: (fn, ms) => { const id = nextId++; timers.set(id, { fn, ms }); return id; },
  clearTimeout: (id) => timers.delete(id),
  setInterval: (fn, ms) => { const id = nextId++; intervals.set(id, { fn, ms }); return id; },
  clearInterval: (id) => intervals.delete(id),
  require: (n) => n === "@decky/api" ? api : n === "react" ? react : {},
};
vm.runInNewContext(out, context);
let calls = 0;
context.exports.useVoiceListRefresh(() => { calls++; });
const emit = (vc) => { for (const fn of listeners) fn({ vc: vc ? { channel_id: vc } : null }); };
const fire = () => { for (const [id, t] of [...timers]) { timers.delete(id); t.fn(); } };
assert.equal(listeners.size, 1);
assert.equal(intervals.size, 1, "periodic refresh while the view is open");
emit("642"); assert.equal(timers.size, 0, "the first state only records the current call");
emit("642"); assert.equal(timers.size, 0, "same call: nothing to reload");
emit(null); assert.equal(timers.size, 2, "leaving the call schedules two reloads");
emit("700"); assert.equal(timers.size, 2, "a quick change replaces the pending reloads");
fire(); assert.equal(calls, 2);
[...intervals.values()][0].fn(); assert.equal(calls, 3);
cleanup();
assert.equal(listeners.size, 0); assert.equal(intervals.size, 0); assert.equal(timers.size, 0);
console.log("Voice channel lists reload on call change and periodically, and stop on unmount: OK");
