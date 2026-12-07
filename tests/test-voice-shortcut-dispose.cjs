// Plus: unloading the plugin must undo initVoiceShortcut, or the previous
// instance keeps its Steam controller subscription and resume timer after a
// reload and every press is handled twice.
const fs = require("fs"), vm = require("vm"), ts = require("typescript"), assert = require("node:assert/strict");
const out = ts.transpileModule(fs.readFileSync("src/voiceShortcut.ts", "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;

const listeners = new Map(), intervals = new Set(), calls = [];
let registrations = 0, unregistrations = 0, nextId = 1;
const api = {
  call: async (name, ...args) => { calls.push([name, ...args]); return name === "get_voice_shortcut" ? {} : false; },
  addEventListener: (name, fn) => { listeners.set(name, (listeners.get(name) || new Set()).add(fn)); },
  removeEventListener: (name, fn) => { listeners.get(name)?.delete(fn); },
};
const window = { SteamClient: { Input: { RegisterForControllerInputMessages: () => {
  registrations++; return { unregister: () => { unregistrations++; } };
} } } };
const context = {
  exports: {}, window, console: { log() {}, warn() {}, error() {} }, Date, Set, Map, Promise, JSON, Math, Number, String, Object, Array,
  setInterval: () => { const id = nextId++; intervals.add(id); return id; },
  clearInterval: (id) => { intervals.delete(id); },
  setTimeout: () => 0, clearTimeout: () => {},
  localStorage: { getItem: () => null, setItem() {} },
  require: (name) => name === "@decky/api" ? api : name === "./notify" ? { notify() {} } : name === "./i18n" ? { t: (k) => k } : {},
};
vm.runInNewContext(out, context);
const vs = context.exports;
vs.initVoiceShortcut();
assert.equal(registrations, 1);
assert.equal(intervals.size, 1, "resume watcher running");
assert.equal(listeners.get("controller_hid")?.size, 1);
vs.disposeVoiceShortcut();
assert.equal(unregistrations, 1, "controller subscription released");
assert.equal(intervals.size, 0, "resume watcher stopped");
assert.equal(listeners.get("controller_hid")?.size, 0, "controller_hid listener removed");
vs.initVoiceShortcut();
vs.initVoiceShortcut();
assert.equal(intervals.size, 1, "a second init does not stack resume watchers");
vs.disposeVoiceShortcut();
assert.equal(intervals.size, 0);
console.log("Voice shortcut: controller subscription, resume timer and listener released on unload: OK");
