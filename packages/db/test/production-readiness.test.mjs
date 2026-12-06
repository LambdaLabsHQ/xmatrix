import assert from "node:assert/strict";
import test from "node:test";

import { runShardReadiness } from "../scripts/production-readiness.mjs";

const REVISION = "a".repeat(40);
const MANIFEST = [
  { id: "0000_expand_init", phase: "expand", checksumSha256: "1".repeat(64) },
  { id: "0001_expand_next", phase: "expand", checksumSha256: "2".repeat(64) },
];

function fakeClient() {
  const queries = [];
  return {
    queries,
    async query(sql) {
      queries.push(sql);
      return { rows: [] };
    },
  };
}

function validAccess(runtimeRole) {
  return {
    runtimeRole,
    roleExists: true,
    checkedRelations: 50,
    deniedRelations: [],
    checkedSequences: 4,
    deniedSequences: [],
    deniedSchemas: [],
  };
}

function shardInput({ client = fakeClient(), shardId = "shard-0", runtimeRole = "xmatrix_prod_runtime", ops = {} } = {}) {
  return {
    client,
    manifest: MANIFEST,
    expectedRelations: { tables: [], views: [] },
    shardId,
    fleetShardIds: ["shard-0", "shard-1"],
    capacityClass: "shared-single-node-v1",
    runtimeRole,
    revision: REVISION,
    ops: {
      readLedger: async () => [],
      assertExistingExpandTarget: async () => [],
      applyMigration: async () => true,
      convergeRuntimeAccessTransaction: async () => ({ runtimeRole, tables: 50 }),
      readRuntimeAccessSnapshot: async () => validAccess(runtimeRole),
      readOperationalSnapshot: async () => ({ pendingMigrations: [] }),
      ...ops,
    },
  };
}

test("shard readiness skips redundant GRANT convergence when no migrations are pending and access is already valid", async () => {
  const client = fakeClient();
  let converged = 0;
  let appliedCalls = 0;
  let passedPreloaded = null;

  const result = await runShardReadiness(shardInput({
    client,
    ops: {
      applyMigration: async () => { appliedCalls += 1; return true; },
      convergeRuntimeAccessTransaction: async () => { converged += 1; return { runtimeRole: "xmatrix_prod_runtime" }; },
      readOperationalSnapshot: async (_client, _options, preloaded) => {
        passedPreloaded = preloaded;
        return { pendingMigrations: [] };
      },
    },
  }));

  assert.equal(appliedCalls, 0);
  assert.equal(converged, 0);
  assert.equal(passedPreloaded.manifest, MANIFEST);
  assert.deepEqual(client.queries, ["SET lock_timeout = '5s'", "SET statement_timeout = '25s'"]);
  assert.deepEqual(result.plan.pending, []);
  assert.deepEqual(result.apply.applied, []);
  assert.equal(result.apply.runtimeAccess.converged, "already-granted");
  assert.equal(result.runtimeAccess.checkedRelations, 50);
});

test("shard readiness converges runtime access when migrations are applied or when access check fails", async () => {
  let converged = 0;
  const appliedIds = [];
  const withMigration = await runShardReadiness(shardInput({
    shardId: "shard-1",
    runtimeRole: "xmatrix_prod_shard_1_runtime",
    ops: {
      assertExistingExpandTarget: async () => [MANIFEST[1]],
      applyMigration: async (_client, migration) => { appliedIds.push(migration.id); return true; },
      convergeRuntimeAccessTransaction: async () => { converged += 1; return { runtimeRole: "xmatrix_prod_shard_1_runtime", tables: 50 }; },
    },
  }));
  assert.deepEqual(appliedIds, ["0001_expand_next"]);
  assert.equal(converged, 1);
  assert.deepEqual(withMigration.apply.applied, ["0001_expand_next"]);

  let accessReads = 0;
  let fallbackConverged = 0;
  await runShardReadiness(shardInput({
    ops: {
      convergeRuntimeAccessTransaction: async () => { fallbackConverged += 1; return { runtimeRole: "xmatrix_prod_runtime", tables: 50 }; },
      readRuntimeAccessSnapshot: async () => {
        accessReads += 1;
        if (accessReads === 1) throw new Error("lacks access");
        return validAccess("xmatrix_prod_runtime");
      },
    },
  }));
  assert.equal(accessReads, 2);
  assert.equal(fallbackConverged, 1);
});

test("shard readiness rejects an invalid revision before touching PostgreSQL", async () => {
  const client = fakeClient();
  await assert.rejects(
    () => runShardReadiness({ ...shardInput({ client }), revision: "not-a-sha" }),
    /exact 40-character revision/u,
  );
  assert.equal(client.queries.length, 0);
});
