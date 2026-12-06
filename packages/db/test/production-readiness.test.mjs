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

test("shard readiness skips redundant GRANT convergence when no migrations are pending and access is already valid", async () => {
  const client = fakeClient();
  let converged = 0;
  let appliedCalls = 0;
  let passedPreloaded = null;

  const result = await runShardReadiness({
    client,
    manifest: MANIFEST,
    expectedRelations: { tables: [], views: [] },
    shardId: "shard-0",
    fleetShardIds: ["shard-0", "shard-1"],
    capacityClass: "shared-single-node-v1",
    runtimeRole: "xmatrix_prod_runtime",
    revision: REVISION,
    ops: {
      readLedger: async () => [],
      assertExistingExpandTarget: async () => [],
      applyMigration: async () => {
        appliedCalls += 1;
        return true;
      },
      convergeRuntimeAccessTransaction: async () => {
        converged += 1;
        return { runtimeRole: "xmatrix_prod_runtime" };
      },
      readRuntimeAccessSnapshot: async () => ({
        runtimeRole: "xmatrix_prod_runtime",
        roleExists: true,
        checkedRelations: 50,
        deniedRelations: [],
        checkedSequences: 4,
        deniedSequences: [],
        deniedSchemas: [],
      }),
      readOperationalSnapshot: async (_client, _options, preloaded) => {
        passedPreloaded = preloaded;
        return { pendingMigrations: [] };
      },
    },
  });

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
  const client = fakeClient();
  let converged = 0;
  const appliedIds = [];

  const withMigration = await runShardReadiness({
    client,
    manifest: MANIFEST,
    expectedRelations: { tables: [], views: [] },
    shardId: "shard-1",
    fleetShardIds: ["shard-0", "shard-1"],
    capacityClass: "shared-single-node-v1",
    runtimeRole: "xmatrix_prod_shard_1_runtime",
    revision: REVISION,
    ops: {
      readLedger: async () => [],
      assertExistingExpandTarget: async () => [MANIFEST[1]],
      applyMigration: async (_client, migration) => {
        appliedIds.push(migration.id);
        return true;
      },
      convergeRuntimeAccessTransaction: async () => {
        converged += 1;
        return { runtimeRole: "xmatrix_prod_shard_1_runtime", tables: 50 };
      },
      readRuntimeAccessSnapshot: async () => ({
        runtimeRole: "xmatrix_prod_shard_1_runtime",
        roleExists: true,
        checkedRelations: 50,
        deniedRelations: [],
        checkedSequences: 4,
        deniedSequences: [],
        deniedSchemas: [],
      }),
      readOperationalSnapshot: async () => ({ pendingMigrations: [] }),
    },
  });
  assert.deepEqual(appliedIds, ["0001_expand_next"]);
  assert.equal(converged, 1);
  assert.deepEqual(withMigration.apply.applied, ["0001_expand_next"]);

  let accessReads = 0;
  let fallbackConverged = 0;
  await runShardReadiness({
    client: fakeClient(),
    manifest: MANIFEST,
    expectedRelations: { tables: [], views: [] },
    shardId: "shard-0",
    fleetShardIds: ["shard-0", "shard-1"],
    capacityClass: "shared-single-node-v1",
    runtimeRole: "xmatrix_prod_runtime",
    revision: REVISION,
    ops: {
      readLedger: async () => [],
      assertExistingExpandTarget: async () => [],
      applyMigration: async () => true,
      convergeRuntimeAccessTransaction: async () => {
        fallbackConverged += 1;
        return { runtimeRole: "xmatrix_prod_runtime", tables: 50 };
      },
      readRuntimeAccessSnapshot: async () => {
        accessReads += 1;
        if (accessReads === 1) throw new Error("lacks access");
        return {
          runtimeRole: "xmatrix_prod_runtime",
          roleExists: true,
          checkedRelations: 50,
          deniedRelations: [],
          checkedSequences: 4,
          deniedSequences: [],
          deniedSchemas: [],
        };
      },
      readOperationalSnapshot: async () => ({ pendingMigrations: [] }),
    },
  });
  assert.equal(accessReads, 2);
  assert.equal(fallbackConverged, 1);
});

test("shard readiness rejects an invalid revision before touching PostgreSQL", async () => {
  await assert.rejects(
    runShardReadiness({
      client: fakeClient(),
      manifest: MANIFEST,
      expectedRelations: { tables: [], views: [] },
      shardId: "shard-0",
      fleetShardIds: ["shard-0"],
      capacityClass: "shared-single-node-v1",
      runtimeRole: "xmatrix_prod_runtime",
      revision: "not-a-sha",
    }),
    /exact 40-character revision/u,
  );
});
