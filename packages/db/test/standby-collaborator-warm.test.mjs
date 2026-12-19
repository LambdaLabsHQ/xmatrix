import assert from "node:assert/strict";
import test from "node:test";
import { buildWarmStandbyCommand, PostgresRegistrationLaunchRepository } from "../dist/index.js";

function contractEnforcingDb(rowsByQuery) {
  return {
    cacheMode: "disabled",
    openSession() {
      throw new Error("not used");
    },
    health() {
      throw new Error("not used");
    },
    async transaction(context, callback) {
      let queryCount = 0;
      const tx = {
        async query(query) {
          queryCount += 1;
          if (context.statement === "single_read" && queryCount > 1) {
            throw new Error(`DatabaseContractError: single_read transaction executed ${queryCount} queries (${query.name})`);
          }
          return rowsByQuery[query.name] ?? [];
        },
      };
      return await callback(tx);
    },
  };
}

test("buildWarmStandbyCommand runs multi-query reads without single_read violation and preserves preferredModel", async () => {
  const database = contractEnforcingDb({
    standby_warm_registration_v1: [{ display_name: "claude", configuration_json: { workspaceReferences: [] } }],
    space_rules_page_for_spawn_v1: [],
    space_connected_apps_for_spawn_v1: [],
  });
  const directory = contractEnforcingDb({
    standby_warm_environment_v1: [{
      declaration_json: {
        schemaVersion: 1,
        enabled: true,
        availability: "interactive",
        models: [],
        capabilities: [],
        description: "",
        launch: { runtime: "claude", backend: "claude-print" },
      },
    }],
    standby_warm_daemon_v1: [{ hostname: "workstation-1" }],
  });

  const input = {
    database,
    directory,
    placement: { spaceId: "space-1", shardId: "shard-1", placementEpoch: 1 },
    requestId: "warm-test-1",
    key: {
      spaceId: "space-1",
      ownerUserId: "user-1",
      machineId: "machine-1",
      harness: "claude",
    },
    model: "claude-sonnet-4-6",
    preferredModel: "claude-sonnet-4-6",
    effort: "medium",
    useRuntimeDefaultModel: true,
  };
  const prepared = await buildWarmStandbyCommand({ ...input, prewarmInference: true });

  assert.ok(prepared);
  assert.equal(prepared.hostId, "workstation-1");
  assert.equal(prepared.command.type, "machine_warm_standby");
  assert.equal(prepared.command.agentName, "claude");
  assert.equal(prepared.command.requestedModel, "claude-sonnet-4-6");
  assert.equal(prepared.command.requestedEffort, "medium");
  assert.equal(prepared.command.prewarmInference, true);
  // Preparing a slot while reading the Space must produce the same claimable
  // launch configuration without authorizing a static model turn.
  const passive = await buildWarmStandbyCommand({ ...input, prewarmInference: false });
  assert.deepEqual(passive.command, { ...prepared.command, prewarmInference: false });
});

test("standbyCandidates excludes offline daemons in reconnect grace while normal launch candidates keep queuing them", async () => {
  const sharedCandidateRow = {
    owner_user_id: "user-1",
    machine_id: "machine-1",
    harness: "claude",
    display_name: "claude",
    configuration_json: { workspaceReferences: [] },
    grant_limits: { workspaces: [], models: [], capabilities: [] },
    policy_limits: { workspaces: [], models: [], capabilities: [] },
    profile_description: null,
  };
  const sharedEnvRow = {
    owner: "user-1",
    machine: "machine-1",
    harness: "claude",
    declaration_json: {
      schemaVersion: 1,
      enabled: true,
      availability: "interactive",
      models: ["claude-sonnet-4-6"],
      capabilities: [],
      description: "",
      launch: { runtime: "claude", backend: "claude-print" },
    },
    evaluated_at: new Date().toISOString(),
    machine_allocations: 0,
    registration_allocations: 0,
  };
  const reconnectingDaemonRow = {
    owner: "user-1",
    machine: "machine-1",
    hostname: "workstation-1",
    capabilities_json: ["registration_launch_v3", "registration_optional_model_v1", "registration_managed_v1"],
    metadata_json: {},
    connection_epoch: 1,
    status: "offline",
    reconnecting: true,
    machine_unanswered_at: null,
    machine_name: "Workstation",
    auto_assign: true,
  };

  const database = contractEnforcingDb({
    registration_launch_candidates_v5: [sharedCandidateRow],
    registration_launch_observed_batch_v3: [],
    registration_launch_startup_latency_v1: [],
    registration_launch_first_reply_latency_v1: [],
  });
  const directory = contractEnforcingDb({
    registration_launch_daemon_facts_batch_v1: [reconnectingDaemonRow],
    registration_launch_observations_batch_v1: [sharedEnvRow],
  });

  const repo = new PostgresRegistrationLaunchRepository(database, directory, {
    spaceId: "space-1",
    shardId: "shard-1",
    placementEpoch: 1,
  });

  // Standby query MUST NOT advertise a reconnecting/offline machine as online.
  const standby = await repo.standbyCandidates();
  assert.deepEqual(standby, []);

  // Normal summon candidates MUST still offer the reconnecting daemon for queueing.
  const normal = await repo.candidatesFor({ harness: "claude", managedWorkspace: true });
  assert.equal(normal.offered.length, 1);
  assert.equal(normal.offered[0].key.machineId, "machine-1");

  // Once the daemon is genuinely online, standbyCandidates includes it.
  reconnectingDaemonRow.status = "online";
  reconnectingDaemonRow.reconnecting = false;
  const onlineStandby = await repo.standbyCandidates();
  assert.equal(onlineStandby.length, 1);
  assert.equal(onlineStandby[0].key.machineId, "machine-1");
});
