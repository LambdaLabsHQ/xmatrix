import assert from "node:assert/strict";
import test from "node:test";
import { buildWarmStandbyCommand } from "../dist/index.js";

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

  const prepared = await buildWarmStandbyCommand({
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
  });

  assert.ok(prepared);
  assert.equal(prepared.hostId, "workstation-1");
  assert.equal(prepared.command.type, "machine_warm_standby");
  assert.equal(prepared.command.agentName, "claude");
  assert.equal(prepared.command.requestedModel, "claude-sonnet-4-6");
  assert.equal(prepared.command.requestedEffort, "medium");
  assert.equal(prepared.command.prewarmInference, true);
});
