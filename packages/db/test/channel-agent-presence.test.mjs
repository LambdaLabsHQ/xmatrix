import assert from "node:assert/strict";
import test from "node:test";

import { DatabaseContractError } from "../dist/errors.js";
import {
  readChannelInstances,
  loadChannelInstanceRecords,
  loadVisibleLiveAgentPresence,
} from "../dist/channel-agent-presence.js";

async function loadChannelAgentPresence(transaction, spaceId, channelIds) {
  return (await readChannelInstances(transaction, spaceId, channelIds)).memberPresence;
}

function row(overrides = {}) {
  return {
    instance_id: "instance-1",
    channel_id: "channel-1",
    channel_instance_id: 6,
    status: "online",
    run_status: "running",
    instance_version: 1,
    created_at: "2026-09-05T00:00:00.000Z",
    updated_at: "2026-09-05T00:01:00.000Z",
    workspace_machine_id: "machine-workspace",
    workspace_canonical_cwd: "/workspace",
    run_metadata_json: { machineId: "machine-runtime", hostId: "host-1" },
    agent_name: "Codex",
    owner_email: "owner@example.test",
    registration_owner: "owner-1",
    registration_machine: "machine-1",
    registration_harness: "codex",
    ...overrides,
  };
}

test("PostgreSQL Channel Presence keys each registered Run by its Instance", async () => {
  let query;
  const transaction = {
    async query(input) {
      if (input.name === "channel_agent_resting_presence_v10") return [];
      query = input;
      return [
        row({ run_metadata_json: { machineId: "machine-runtime", hostname: "current-computer" } }),
        row({
          instance_id: "instance-2", channel_instance_id: "7", status: "busy",
          created_at: "2026-09-05T00:02:00.000Z",
          updated_at: "2026-09-05T00:03:00.000Z",
        }),
      ];
    },
  };
  const result = await loadChannelAgentPresence(
    transaction, "space-1", ["channel-1", "channel-1"],
  );
  const presence = result.get("channel-1");
  assert.deepEqual(Object.keys(presence).sort(), ["instance-1", "instance-2"]);
  assert.equal(presence["instance-2"].kind, "agent");
  assert.equal(presence["instance-2"].lastSeenAt, "2026-09-05T00:03:00.000Z");
  assert.deepEqual(presence["instance-1"].instances.map((instance) => ({
    id: instance.id,
    channelInstanceId: instance.channelInstanceId,
    label: instance.label,
    status: instance.status,
  })), [{ id: "instance-1", channelInstanceId: "6", label: "Codex:6", status: "online" }]);
  assert.equal(presence["instance-1"].instances[0].machineId, "machine-runtime");
  assert.equal(presence["instance-1"].instances[0].hostname, "current-computer");
  assert.equal(presence["instance-1"].instances[0].hostId, "current-computer");
  assert.equal(presence["instance-2"].instances[0].hostId, "host-1", "supported legacy metadata is observation only");
  assert.equal(presence["instance-1"].instances[0].cwd, "/workspace");
  // The member carries its registration, the identity clients read.
  assert.deepEqual(presence["instance-1"].registration,
    { ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" });
  assert.deepEqual(query.values, ["space-1", ["channel-1"]]);
  assert.equal(query.maxRows, 513);
});

test("an Instance is labelled by its registration, whatever its Run was routed as", async () => {
  const transaction = {
    async query(input) {
      if (input.name === "channel_agent_resting_presence_v10") return [];
      return [row({
        run_metadata_json: { routedAs: "management_assistant_mention", managementSpaceId: "space-1" },
      })];
    },
  };
  const result = await loadChannelAgentPresence(transaction, "space-1", ["channel-1"]);
  const presence = result.get("channel-1")["instance-1"];
  assert.equal(presence.label, "Codex");
  // The retired management delegate no longer wears an xMatrix persona.
  assert.deepEqual(presence.instances.map((instance) => instance.label), ["Codex:6"]);
});

test("live and sleeping repo Instances project the Run repository without checkout or credential leakage", async () => {
  const presence = (await loadChannelAgentPresence({ async query(input) {
    return [row({
      instance_id: input.name === "channel_agent_presence_v13" ? "live" : "sleeping",
      status: input.name === "channel_agent_presence_v13" ? "online" : "offline",
      rest_state: input.name === "channel_agent_presence_v13" ? undefined : "sleeping",
      workspace_canonical_cwd: ".xmatrix-management/registration-123",
      run_metadata_json: { remoteRepo: "https://token:private@github.com/LambdaLabsHQ/xmatrix.git?secret=hidden" },
    })];
  } }, "space-1", ["channel-1"])).get("channel-1");
  for (const member of Object.values(presence)) {
    assert.equal(member.instances[0].repository, "LambdaLabsHQ/xmatrix");
  }
});

test("a Run in its managed directory names only the repositories it checked out", async () => {
  const read = async (metadata) => (await loadChannelAgentPresence({ async query(input) {
    return [row({ status: input.name === "channel_agent_presence_v13" ? "online" : "offline",
      rest_state: input.name === "channel_agent_presence_v13" ? undefined : "sleeping",
      workspace_canonical_cwd: ".xmatrix-management/registration-123", run_metadata_json: metadata })];
  } }, "space-1", ["channel-1"])).get("channel-1");
  for (const member of Object.values(await read({ managedWorkspaceKey: "registration-123" }))) {
    assert.equal(member.instances[0].managedWorkspace, true);
    assert.equal(member.instances[0].checkedOutRepositories, undefined);
  }
  for (const member of Object.values(await read({ managedWorkspaceKey: "registration-123",
    checkedOutRepos: ["LambdaLabsHQ/xmatrix", 7, "https://github.com/team/project.git"] }))) {
    assert.deepEqual(member.instances[0].checkedOutRepositories, ["LambdaLabsHQ/xmatrix", "team/project"]);
  }
  for (const member of Object.values(await read({ managedWorkspaceKey: "registration-123",
    remoteRepo: "LambdaLabsHQ/xmatrix", checkedOutRepos: ["team/project"] }))) {
    assert.equal(member.instances[0].managedWorkspace, undefined, "a repo: launch names its own repository");
    assert.equal(member.instances[0].checkedOutRepositories, undefined);
    assert.equal(member.instances[0].repository, "LambdaLabsHQ/xmatrix");
  }
});

test("PostgreSQL Channel Presence fails closed instead of truncating active Instances", async () => {
  const transaction = { async query() { return Array.from({ length: 513 }, (_, index) => row({
    instance_id: `instance-${index}`,
    channel_instance_id: index + 1,
  })); } };
  await assert.rejects(
    loadChannelAgentPresence(transaction, "space-1", ["channel-1"]),
    (error) => error instanceof DatabaseContractError &&
      error.message === "Active Agent Instance presence limit exceeded",
  );
});

test("a resting Instance stays in its Channel's Presence as offline with its rest", async () => {
  const queries = [];
  const transaction = {
    async query(input) {
      queries.push(input);
      if (input.name === "channel_agent_presence_v13") return [row()];
      return [
        row({ instance_id: "instance-2", channel_instance_id: 7, status: "offline", rest_state: "sleeping",
          waking: false }),
        row({ instance_id: "instance-3", channel_instance_id: 8, status: "offline", rest_state: "interrupted",
          waking: false }),
        row({ instance_id: "instance-4", channel_instance_id: 9, status: "offline", rest_state: "sleeping",
          waking: true }),
        // A failed wake's successor Run may still read `starting`: the failure wins.
        row({ instance_id: "instance-5", channel_instance_id: 10, status: "offline", rest_state: "wake_failed",
          rest_reason: "reborn_spawn_failed: slot reclaimed", waking: true }),
      ];
    },
  };
  const presence = (await loadChannelAgentPresence(transaction, "space-1", ["channel-1"])).get("channel-1");
  assert.deepEqual(Object.keys(presence).sort(), ["instance-1", "instance-2", "instance-3", "instance-4", "instance-5"]);
  assert.deepEqual(presence["instance-1"].instances[0].rest, undefined);
  assert.deepEqual(["instance-2", "instance-3", "instance-4", "instance-5"].map((id) => ({
    status: presence[id].instances[0].status, rest: presence[id].instances[0].rest,
    restReason: presence[id].instances[0].restReason,
  })), [
    { status: "offline", rest: "sleeping", restReason: undefined },
    { status: "offline", rest: "interrupted", restReason: undefined },
    { status: "offline", rest: "waking", restReason: undefined },
    { status: "offline", rest: "wake_failed", restReason: "reborn_spawn_failed: slot reclaimed" },
  ]);
  const resting = queries.find((query) => query.name === "channel_agent_resting_presence_v10");
  // Bounded per Channel.
  assert.deepEqual(resting.values, ["space-1", ["channel-1"], 12]);
});

test("a launched Instance that has not connected yet is waking from the summon onwards", async () => {
  const presence = await loadChannelAgentPresence({ async query(input) {
    return input.name === "channel_agent_resting_presence_v10"
      ? [row({ instance_id: "launching", status: "offline", run_status: "starting", rest_state: null, waking: true,
        launch_in_flight: true })] : [];
  } }, "space-1", ["channel-1"]);
  const [member] = Object.values(presence.get("channel-1"));
  assert.equal(member.instances[0].id, "launching");
  assert.equal(member.instances[0].status, "offline");
  assert.equal(member.instances[0].rest, "waking");
});

test("a resting Presence row with a live or stopped state fails closed", async () => {
  for (const bad of [{ status: "online", rest_state: "sleeping" }, { status: "offline", rest_state: "stopped" }]) {
    const transaction = { async query(input) {
      return input.name === "channel_agent_resting_presence_v10" ? [row(bad)] : [];
    } };
    await assert.rejects(loadChannelAgentPresence(transaction, "space-1", ["channel-1"]),
      (error) => error instanceof DatabaseContractError &&
        error.message === "Resting Agent presence state is invalid");
  }
});

test("sleeping and live catalogs keep Instance counters while discarding a legacy quota copy", async () => {
  const usage = { totalTokens: 7, contextUsedTokens: 3, quotaSource: "provider_api", quotaObservedAt: "2026-09-05T00:00:00Z",
    quotaUsages: [{ label: "5h", percent: 99 }] };
  const result = await loadChannelAgentPresence({ async query(input) {
    return input.name === "channel_agent_presence_v13" ? [row({ instance_presentation: { usage } })]
      : [row({ instance_id: "sleeping", status: "offline", rest_state: "sleeping", instance_presentation: { usage } })];
  } }, "space-1", ["channel-1"]);
  for (const presence of Object.values(result.get("channel-1"))) {
    assert.deepEqual(presence.instances[0].usage, { totalTokens: 7, contextUsedTokens: 3 });
    assert.deepEqual(presence.usage, { totalTokens: 7, contextUsedTokens: 3 });
  }
});

test("durable presentation projects model, effort and chips, and drops a chip it cannot show", async () => {
  const chips = [{ id: "model", label: "Model", value: "gpt-5.4", source: "codex", parameterKind: "enum" }];
  const result = await loadChannelAgentPresence({ async query(input) {
    if (input.name === "channel_agent_resting_presence_v10") return [];
    return [
      row({ instance_presentation: { model: "gpt-5.4", effort: "high", statusChips: chips } }),
      row({ instance_id: "instance-2", channel_instance_id: 7, instance_presentation: { statusChips: [{ id: "quota", label: "", percent: 120 }] } }),
    ];
  } }, "space-1", ["channel-1"]);
  const presence = result.get("channel-1");
  assert.equal(presence["instance-1"].instances[0].model, "gpt-5.4");
  assert.equal(presence["instance-1"].instances[0].effort, "high");
  assert.deepEqual(presence["instance-1"].instances[0].statusChips, [...chips, { id: "effort", label: "Effort", value: "high" }]);
  assert.equal(presence["instance-2"].instances[0].model, undefined);
  assert.equal(presence["instance-2"].instances[0].statusChips, undefined);
});

test("a catalog shared by several Instances is read once and shown on each of them", async () => {
  const models = [{ id: "gpt-5.4", displayName: "GPT-5.4" }];
  const commands = [{ token: "/review" }];
  const result = await loadChannelAgentPresence({ async query(input) {
    // The read ships each distinct catalog on the first row naming its digest only.
    if (input.name === "channel_agent_presence_v13") {
      return [
        row({ catalog_digest_models: "m1", catalog_models: models, catalog_digest_commands: "c1", catalog_commands: commands }),
        row({ instance_id: "instance-2", channel_instance_id: 7, catalog_digest_models: "m1", catalog_digest_commands: "c1" }),
      ];
    }
    return [row({ instance_id: "sleeping", channel_instance_id: 8, status: "offline", rest_state: "sleeping",
      catalog_digest_models: "m1", catalog_models: models })];
  } }, "space-1", ["channel-1"]);
  const instances = Object.values(result.get("channel-1")).map((presence) => presence.instances[0]);
  assert.equal(instances.length, 3);
  for (const instance of instances) assert.deepEqual(instance.models.map((model) => model.id), ["gpt-5.4"]);
  assert.deepEqual(instances.filter((instance) => instance.commands).map((instance) => instance.id), ["instance-1", "instance-2"]);
  assert.equal(instances.find((instance) => instance.id === "sleeping").commands, undefined,
    "an Instance without a commands digest reported no commands");
});

test("live-only catalog reads keep active catalogs and omit resting catalogs from SQL", async () => {
  const models = [{ id: "gpt-5.4", displayName: "GPT-5.4" }];
  const statements = [];
  const recordsByChannel = await loadChannelInstanceRecords({ async query(input) {
    statements.push(input);
    return input.name === "channel_agent_presence_v13"
      ? [row({ instance_presentation: { model: "gpt-5.4", effort: "high" }, catalog_digest_models: "m1", catalog_models: models })]
      : [row({ instance_id: "sleeping", channel_instance_id: 8, status: "offline", rest_state: "sleeping",
        instance_presentation: { model: "gpt-5.4" } })];
  } }, "space-1", ["channel-1"], { includeCatalogs: "live-only" });
  assert.deepEqual(statements.map((statement) => statement.name), [
    "channel_agent_presence_v13",
    "channel_agent_resting_presence_compact_v2",
  ]);
  assert.equal(statements[0].text.includes("catalog_digest_"), true);
  assert.equal(statements[1].text.includes("catalog_digest_"), false,
    "resting compact read must not hash or fetch runtime catalogs");
  const records = recordsByChannel.get("channel-1");
  assert.equal(records.length, 2);
  assert.equal(records[0].models[0].id, "gpt-5.4");
  assert.equal(records[1].rest, "sleeping");
  assert.equal(records[1].models, undefined);
});

test("a catalog digest no row of the read carries fails closed", async () => {
  await assert.rejects(loadChannelAgentPresence({ async query(input) {
    return input.name === "channel_agent_presence_v13" ? [row({ catalog_digest_models: "m1" })] : [];
  } }, "space-1", ["channel-1"]), DatabaseContractError);
});

test("visible live agents are the channels this principal may read", async () => {
  const names = [];
  const found = await loadVisibleLiveAgentPresence({ async query(input) {
    names.push(input.name);
    assert.deepEqual(input.values, ["space-1", "agent", "agent-1", 12]);
    assert.match(input.text, /WITH visible AS MATERIALIZED/u);
    assert.equal(input.text.match(/ANY\(SELECT channel_id FROM visible\)/gu).length, 3);
    return [row(), row({ instance_id: "sleeping", channel_instance_id: 8,
      status: "offline", rest_state: "sleeping", run_status: "exited" })];
  } }, "space-1", { kind: "agent", id: "agent-1" });
  assert.deepEqual(names, ["visible_live_agent_presence_v1"]);
  assert.equal(found.get("channel-1").sleeping.instances[0].rest, "sleeping");
  assert.equal(found.get("channel-1")["instance-1"].instances[0].id, "instance-1");
});
