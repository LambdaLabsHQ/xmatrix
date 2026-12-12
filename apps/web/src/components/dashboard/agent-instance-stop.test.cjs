const assert = require("node:assert/strict");
const test = require("node:test");

async function load() {
  return await import("./agent-instance-stop.ts");
}

test("target addresses the Channel ordinal by name, never by an internal id or imperative suffix", async () => {
  const { agentInstanceTargetAddress } = await load();
  assert.equal(agentInstanceTargetAddress({ id: "instance:e3284238-170b-4a3a-b83c-d6bc07907367", name: "codex" },
    { label: "codex:3", channelInstanceId: "3" }), "codex:3");
});

test("target uses the Instance card address when live agent_list is empty", async () => {
  const { agentInstanceTargetAddress } = await load();
  assert.equal(
    agentInstanceTargetAddress(undefined, {
      label: "grok:1",
      channelInstanceId: "1",
    }),
    "grok:1",
  );
});

test("target prefers the card label over a missing catalog name", async () => {
  const { agentInstanceTargetAddress } = await load();
  assert.equal(
    agentInstanceTargetAddress(
      { name: "" },
      { label: "Codex:2", channelInstanceId: "2" },
      "ignored-when-label-has-the-slot",
    ),
    "Codex:2",
  );
});

test("target falls back to the presence label when the card has no address label", async () => {
  const { agentInstanceTargetAddress } = await load();
  assert.equal(
    agentInstanceTargetAddress(
      undefined,
      { channelInstanceId: "3" },
      "grok",
    ),
    "grok:3",
  );
});

test("target refuses the reserved xMatrix name", async () => {
  const { agentInstanceTargetAddress } = await load();
  assert.equal(
    agentInstanceTargetAddress(undefined, { label: "xMatrix:1", channelInstanceId: "1" }),
    null,
  );
});

test("target refuses a card that has no channel ordinal", async () => {
  const { agentInstanceTargetAddress } = await load();
  assert.equal(
    agentInstanceTargetAddress({ name: "grok" }, { label: "grok" }),
    null,
  );
});

test("Web stop and offline relay paths reconcile stale modern InstanceStore entries", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const actionsSrc = fs.readFileSync(path.join(__dirname, "use-workspace-shell-actions.ts"), "utf8");
  const stateSrc = fs.readFileSync(path.join(__dirname, "use-workspace-shell-state.ts"), "utf8");
  const relaySrc = fs.readFileSync(path.join(__dirname, "human-relay.ts"), "utf8");

  assert.match(stateSrc, /reconcileInstances,/u);
  assert.match(
    actionsSrc,
    /\(action\.kind === "stop" \|\| action\.kind === "stop_all"\)[\s\S]*?entry\.status === "skipped"[\s\S]*?s\.reconcileInstances\?\.\(channelId\)/u,
  );
  assert.match(relaySrc, /scheduleOfflineReconcile\(message\.event\.channelId,\s*instanceId\)/u);
  assert.match(relaySrc, /scheduleOfflineReconcile\(message\.channelId,\s*message\.instanceId\)/u);
  assert.match(relaySrc, /offlineReconcileTimers\.clear\(\)/u);
});
