import assert from "node:assert/strict";
import test from "node:test";

import { DatabaseContractError } from "../dist/errors.js";
import { legacyChannelRouteUuidRanges } from "../dist/index.js";
import {
  loadChannelInstanceRecords,
  loadVisibleLiveAgentPresence,
  readChannelInstances,
} from "../dist/channel-agent-presence.js";

const loadPresence = async (tx, spaceId, channelIds) => (await readChannelInstances(tx, spaceId, channelIds)).memberPresence;
const envelope = (live = [], resting = []) => [{ live_rows: live, resting_rows: resting }];
const txOf = (fn) => ({ query: async (input) => fn(input) });

function row(overrides = {}) {
  return {
    instance_id: "instance-1", channel_id: "channel-1", channel_instance_id: 6,
    status: "online", run_status: "running", instance_version: 1,
    created_at: "2026-09-05T00:00:00.000Z", updated_at: "2026-09-05T00:01:00.000Z",
    workspace_machine_id: "machine-workspace", workspace_canonical_cwd: "/workspace",
    run_metadata_json: { machineId: "machine-runtime", hostId: "host-1" },
    agent_name: "Codex", owner_email: "owner@example.test",
    registration_owner: "owner-1", registration_machine: "machine-1", registration_harness: "codex",
    ...overrides,
  };
}

test("Channel Presence keys registered Runs by Instance, strips management persona, projects repositories, and bounds active rows", async () => {
  let query;
  const presence = (await loadPresence(txOf((input) => {
    query = input;
    return envelope([
      row({ run_metadata_json: { machineId: "machine-runtime", hostname: "current-computer" } }),
      row({ instance_id: "instance-2", channel_instance_id: "7", status: "busy", created_at: "2026-09-05T00:02:00.000Z", updated_at: "2026-09-05T00:03:00.000Z" }),
    ]);
  }), "space-1", ["channel-1", "channel-1"])).get("channel-1");

  assert.deepEqual(Object.keys(presence).sort(), ["instance-1", "instance-2"]);
  assert.equal(presence["instance-2"].kind, "agent");
  assert.equal(presence["instance-2"].lastSeenAt, "2026-09-05T00:03:00.000Z");
  const inst1 = presence["instance-1"].instances[0];
  assert.deepEqual({ id: inst1.id, channelInstanceId: inst1.channelInstanceId, label: inst1.label, status: inst1.status },
    { id: "instance-1", channelInstanceId: "6", label: "Codex:6", status: "online" });
  assert.deepEqual([inst1.machineId, inst1.hostname, inst1.hostId, inst1.cwd], ["machine-runtime", "current-computer", "current-computer", "/workspace"]);
  assert.equal(presence["instance-2"].instances[0].hostId, "host-1");
  assert.deepEqual(presence["instance-1"].registration, { ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" });
  assert.deepEqual(query.values, ["space-1", ["channel-1"], 12]);
  assert.equal(query.maxRows, 1);

  const mgmt = (await loadPresence(txOf(() => envelope([row({
    run_metadata_json: { routedAs: "management_assistant_mention", managementSpaceId: "space-1" },
  })])), "space-1", ["channel-1"])).get("channel-1")["instance-1"];
  assert.equal(mgmt.label, "Codex");
  assert.deepEqual(mgmt.instances.map((i) => i.label), ["Codex:6"]);

  const repoRead = async (metadata) => (await loadPresence(txOf(() => {
    const shared = { workspace_canonical_cwd: ".xmatrix-management/registration-123", run_metadata_json: metadata };
    return envelope([row({ instance_id: "live", status: "online", ...shared })], [row({ instance_id: "sleeping", status: "offline", rest_state: "sleeping", ...shared })]);
  }), "space-1", ["channel-1"])).get("channel-1");
  for (const m of Object.values(await repoRead({ remoteRepo: "https://token:private@github.com/LambdaLabsHQ/xmatrix.git?secret=hidden" }))) {
    assert.equal(m.instances[0].repository, "LambdaLabsHQ/xmatrix");
  }
  for (const m of Object.values(await repoRead({ managedWorkspaceKey: "registration-123" }))) {
    assert.equal(m.instances[0].managedWorkspace, true);
    assert.equal(m.instances[0].checkedOutRepositories, undefined);
  }
  for (const m of Object.values(await repoRead({ managedWorkspaceKey: "registration-123", checkedOutRepos: ["LambdaLabsHQ/xmatrix", 7, "https://github.com/team/project.git"] }))) {
    assert.deepEqual(m.instances[0].checkedOutRepositories, ["LambdaLabsHQ/xmatrix", "team/project"]);
  }
  for (const m of Object.values(await repoRead({ managedWorkspaceKey: "registration-123", remoteRepo: "LambdaLabsHQ/xmatrix", checkedOutRepos: ["team/project"] }))) {
    assert.equal(m.instances[0].managedWorkspace, undefined);
    assert.equal(m.instances[0].checkedOutRepositories, undefined);
    assert.equal(m.instances[0].repository, "LambdaLabsHQ/xmatrix");
  }

  await assert.rejects(
    loadPresence(txOf(() => envelope(Array.from({ length: 513 }, (_, i) => row({ instance_id: `instance-${i}`, channel_instance_id: i + 1 })))), "space-1", ["channel-1"]),
    (e) => e instanceof DatabaseContractError && e.message === "Active Agent Instance presence limit exceeded",
  );
});

test("Channel Presence projects resting, waking, launch-in-flight, and rejects invalid resting states", async () => {
  const queries = [];
  const presence = (await loadPresence(txOf((input) => {
    queries.push(input);
    return envelope([row()], [
      row({ instance_id: "instance-2", channel_instance_id: 7, status: "offline", rest_state: "sleeping", waking: false }),
      row({ instance_id: "instance-3", channel_instance_id: 8, status: "offline", rest_state: "interrupted", waking: false }),
      row({ instance_id: "instance-4", channel_instance_id: 9, status: "offline", rest_state: "sleeping", waking: true }),
      row({ instance_id: "instance-5", channel_instance_id: 10, status: "offline", rest_state: "wake_failed", rest_reason: "reborn_spawn_failed: slot reclaimed", waking: true }),
    ]);
  }), "space-1", ["channel-1"])).get("channel-1");
  assert.deepEqual(Object.keys(presence).sort(), ["instance-1", "instance-2", "instance-3", "instance-4", "instance-5"]);
  assert.equal(presence["instance-1"].instances[0].rest, undefined);
  assert.deepEqual(["instance-2", "instance-3", "instance-4", "instance-5"].map((id) => ({
    status: presence[id].instances[0].status, rest: presence[id].instances[0].rest, restReason: presence[id].instances[0].restReason,
  })), [
    { status: "offline", rest: "sleeping", restReason: undefined },
    { status: "offline", rest: "interrupted", restReason: undefined },
    { status: "offline", rest: "waking", restReason: undefined },
    { status: "offline", rest: "wake_failed", restReason: "reborn_spawn_failed: slot reclaimed" },
  ]);
  assert.equal(queries.length, 1);
  assert.equal(queries[0].name, "channel_agent_presence_window_v1");
  assert.deepEqual(queries[0].values, ["space-1", ["channel-1"], 12]);

  const [launching] = Object.values((await loadPresence(txOf(() => envelope([], [
    row({ instance_id: "launching", status: "offline", run_status: "starting", rest_state: null, waking: true, launch_in_flight: true }),
  ])), "space-1", ["channel-1"])).get("channel-1"));
  assert.deepEqual([launching.instances[0].id, launching.instances[0].status, launching.instances[0].rest], ["launching", "offline", "waking"]);

  for (const bad of [{ status: "online", rest_state: "sleeping" }, { status: "offline", rest_state: "stopped" }]) {
    await assert.rejects(loadPresence(txOf(() => envelope([], [row(bad)])), "space-1", ["channel-1"]),
      (e) => e instanceof DatabaseContractError && e.message === "Resting Agent presence state is invalid");
  }
});

test("Channel Presence projects usage, presentation chips, shared/live-only catalogs, missing digests, and visible live agents", async () => {
  const usage = { totalTokens: 7, contextUsedTokens: 3, quotaSource: "provider_api", quotaObservedAt: "2026-09-05T00:00:00Z", quotaUsages: [{ label: "5h", percent: 99 }] };
  const usageResult = (await loadPresence(txOf(() => envelope(
    [row({ instance_presentation: { usage } })],
    [row({ instance_id: "sleeping", status: "offline", rest_state: "sleeping", instance_presentation: { usage } })],
  )), "space-1", ["channel-1"])).get("channel-1");
  for (const p of Object.values(usageResult)) {
    assert.deepEqual(p.instances[0].usage, { totalTokens: 7, contextUsedTokens: 3 });
    assert.deepEqual(p.usage, { totalTokens: 7, contextUsedTokens: 3 });
  }

  const chips = [{ id: "model", label: "Model", value: "gpt-5.4", source: "codex", parameterKind: "enum" }];
  const pres = (await loadPresence(txOf(() => envelope([
    row({ instance_presentation: { model: "gpt-5.4", effort: "high", statusChips: chips } }),
    row({ instance_id: "instance-2", channel_instance_id: 7, instance_presentation: { statusChips: [{ id: "quota", label: "", percent: 120 }] } }),
  ])), "space-1", ["channel-1"])).get("channel-1");
  assert.equal(pres["instance-1"].instances[0].model, "gpt-5.4");
  assert.equal(pres["instance-1"].instances[0].effort, "high");
  assert.deepEqual(pres["instance-1"].instances[0].statusChips, [...chips, { id: "effort", label: "Effort", value: "high" }]);
  assert.equal(pres["instance-2"].instances[0].model, undefined);
  assert.equal(pres["instance-2"].instances[0].statusChips, undefined);

  const models = [{ id: "gpt-5.4", displayName: "GPT-5.4" }], commands = [{ token: "/review" }];
  const sharedInstances = Object.values((await loadPresence(txOf(() => envelope([
    row({ catalog_digest_models: "m1", catalog_models: models, catalog_digest_commands: "c1", catalog_commands: commands }),
    row({ instance_id: "instance-2", channel_instance_id: 7, catalog_digest_models: "m1", catalog_digest_commands: "c1" }),
  ], [
    row({ instance_id: "sleeping", channel_instance_id: 8, status: "offline", rest_state: "sleeping", catalog_digest_models: "m1", catalog_models: models }),
  ])), "space-1", ["channel-1"])).get("channel-1")).map((p) => p.instances[0]);
  assert.equal(sharedInstances.length, 3);
  for (const inst of sharedInstances) assert.deepEqual(inst.models.map((m) => m.id), ["gpt-5.4"]);
  assert.deepEqual(sharedInstances.filter((i) => i.commands).map((i) => i.id), ["instance-1", "instance-2"]);
  assert.equal(sharedInstances.find((i) => i.id === "sleeping").commands, undefined);

  const statements = [];
  const records = (await loadChannelInstanceRecords(txOf((input) => {
    statements.push(input);
    return envelope(
      [row({ instance_presentation: { model: "gpt-5.4", effort: "high" }, catalog_digest_models: "m1", catalog_models: models })],
      [row({ instance_id: "sleeping", channel_instance_id: 8, status: "offline", rest_state: "sleeping", instance_presentation: { model: "gpt-5.4" } })],
    );
  }), "space-1", ["channel-1"], { includeCatalogs: "live-only" })).get("channel-1");
  assert.deepEqual(statements.map((s) => s.name), ["channel_agent_presence_window_live_only_v1"]);
  const [livePart, restingPart] = statements[0].text.split("AS live_rows,");
  assert.equal(livePart.includes("catalog_digest_"), true);
  assert.equal(restingPart.includes("catalog_digest_"), false);
  assert.deepEqual([records.length, records[0].models[0].id, records[1].rest, records[1].models], [2, "gpt-5.4", "sleeping", undefined]);

  await assert.rejects(loadPresence(txOf(() => envelope([row({ catalog_digest_models: "m1" })])), "space-1", ["channel-1"]), DatabaseContractError);

  const names = [];
  const visible = await loadVisibleLiveAgentPresence(txOf((input) => {
    names.push(input.name);
    assert.deepEqual(input.values, ["space-1", "agent", "agent-1", 12]);
    assert.match(input.text, /WITH visible AS MATERIALIZED/u);
    assert.equal(input.text.match(/ANY\(SELECT channel_id FROM visible\)/gu).length, 3);
    return [row(), row({ instance_id: "sleeping", channel_instance_id: 8, status: "offline", rest_state: "sleeping", run_status: "exited" })];
  }), "space-1", { kind: "agent", id: "agent-1" });
  assert.deepEqual(names, ["visible_live_agent_presence_v1"]);
  assert.equal(visible.get("channel-1").sleeping.instances[0].rest, "sleeping");
  assert.equal(visible.get("channel-1")["instance-1"].instances[0].id, "instance-1");
});

test("legacy Channel route tokens produce bounded UUID ranges and reject invalid tokens", () => {
  const target = "775b105d-ac07-4e2c-b966-d8bb09c702ed";
  const ranges = legacyChannelRouteUuidRanges("c72dq68erek");
  assert.ok(ranges.length > 0 && ranges.length <= 16);
  assert.equal(ranges.some(({ lowerChannelId, upperChannelId }) => lowerChannelId <= target && target <= upperChannelId), true);
  assert.equal(ranges.some(({ lowerChannelId, upperChannelId }) =>
    lowerChannelId <= "a018bbdb-4b40-417b-932d-dbe333bfa7e4" && "a018bbdb-4b40-417b-932d-dbe333bfa7e4" <= upperChannelId), false);
  for (const token of ["", "c72", "x72dq68erek", "c72dq68ere!"]) {
    assert.deepEqual(legacyChannelRouteUuidRanges(token), []);
  }
});
