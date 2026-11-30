const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { composerInstance } = require("./realtime-channels.tsx");

test("the composer keeps what an Instance advertises and drops what moves while it works", () => {
  const advertised = {
    id: "i1", channelId: "c1", agentName: "claude", label: "claude", status: "busy",
    connectedAt: "2026-11-30T10:00:00Z", lastSeenAt: "2026-11-30T10:05:00Z",
    commands: [{ token: "/compact" }], parameters: [{ id: "fast" }], model: "m", models: ["m"], effort: "high",
    capabilities: { modelSwitch: true },
  };
  const working = { ...advertised, activity: { kind: "tool" }, intent: "editing", files: ["a.ts"] };
  const seen = composerInstance(working);
  for (const key of ["commands", "parameters", "model", "models", "effort", "capabilities", "status"]) {
    assert.deepEqual(seen[key], advertised[key], key);
  }
  assert.equal(seen.activity, undefined);
  assert.equal(seen.intent, undefined);
  assert.equal(seen.files, undefined);
  // A heartbeat or new activity gives an equal value, so the editor does not re-render.
  const later = composerInstance({ ...working, lastSeenAt: "2026-11-30T10:06:00Z", activity: { kind: "text" } });
  assert.deepEqual(later, seen);
});
