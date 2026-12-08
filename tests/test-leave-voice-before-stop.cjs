// Plus: before Steamcord stops Vesktop the client leaves the call and clears
// the voice channel Discord remembers, or Discord rejoins it on the next start.
const fs = require("fs"), assert = require("node:assert/strict");
const src = fs.readFileSync("defaults/steamcord_client.js", "utf8");
const a = src.indexOf("// BEGIN LEAVE VOICE FOR STOP"), b = src.indexOf("// END LEAVE VOICE FOR STOP");
assert.ok(a > 0 && b > a, "leave-voice block present");
const run = new Function("window", "FluxDispatcher", "Vencord", "setTimeout",
  `return (async () => { let result; const data = { type: "$leave_voice_for_stop" }; switch (data.type) { ${src.slice(a, b)} } return result; })();`);

function fixture(inCall) {
  let vc = inCall ? "123" : null, rtcState = inCall ? "RTC_CONNECTED" : "DISCONNECTED";
  const dispatched = [];
  const storage = new Map([["SelectedChannelStore", JSON.stringify({ selectedVoiceChannelId: vc, lastConnectedTime: 1, selectedChannelIds: {} })]]);
  const window = { __scCompat: { store: (name) => name === "SelectedChannelStore"
    ? { getVoiceChannelId: () => vc } : { getState: () => rtcState } } };
  const FluxDispatcher = { dispatch: (e) => { dispatched.push(e); if (e.type === "VOICE_CHANNEL_SELECT" && e.channelId === null) { vc = null; rtcState = "DISCONNECTED"; } } };
  const Vencord = { Util: { localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) } } };
  return { window, FluxDispatcher, Vencord, dispatched, storage };
}
const fast = (fn) => fn();

(async () => {
  const f = fixture(true);
  const r = await run(f.window, f.FluxDispatcher, f.Vencord, fast);
  assert.deepEqual(r, { left: true, cleared: true });
  assert.equal(f.dispatched.length, 1);
  assert.equal(f.dispatched[0].channelId, null);
  const saved = JSON.parse(f.storage.get("SelectedChannelStore"));
  assert.equal(saved.selectedVoiceChannelId, null, "Discord will not rejoin on the next start");
  assert.equal(saved.lastConnectedTime, 1, "other saved fields are kept");

  const idle = fixture(false);
  assert.deepEqual(await run(idle.window, idle.FluxDispatcher, idle.Vencord, fast), { left: false, cleared: false });
  assert.equal(idle.dispatched.length, 0, "nothing is sent when not in a call");
  console.log("Leave voice before stopping Vesktop: call left, remembered channel cleared, idle untouched: OK");
})().catch((e) => { console.error(e); process.exitCode = 1; });
