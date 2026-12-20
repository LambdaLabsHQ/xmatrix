import assert from "node:assert/strict";
import test from "node:test";
import {
  DatabaseCommitUnknownError,
  PostgresContentRepository,
  PostgresRegistrationRevocationRepository,
  databaseFailureEvidence,
} from "../dist/index.js";
import { activePlacementRow } from "./recording-database.fixture.mjs";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const lost = () => Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
const lockTimeout = () => Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });

const placedFence = {
  __xmatrix_fence_shard_id: "shard-0",
  __xmatrix_fence_placement_epoch: 1,
  __xmatrix_fence_state: "active",
  __xmatrix_fence_target_shard_id: null,
};

function placedRow(row) {
  return [{ ...placedFence, __xmatrix_read_row: true, ...row }];
}

function contentFixture(stage, failures) {
  const hash = "a".repeat(64);
  const scope = "channel-user:channel-1:user-1";
  const { database, pools } = wireRecoveryDatabase(stage, failures, {
    shardId: "shard-0",
    phaseForQuery: (text) => {
      if (text.includes("r.owner_id = ANY($4::text[])")) return "content_read";
      if (text.includes("UPDATE data.app_connector_executions")) return "expire_exec";
      if (text.includes("WITH cutoff_row AS MATERIALIZED")) return "next_expiry";
      return "other";
    },
    rowsForQuery: (text) => {
      if (text.startsWith("BEGIN")) return [activePlacementRow()];
      if (text.includes("FROM control.space_placement WHERE space_id = $1")) return [activePlacementRow()];
      if (text.includes("FROM control.channel_space_routes")) {
        return [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }];
      }
      if (text.includes("FROM data.channels")) {
        return placedRow({ channel_id: "channel-1", space_id: "space-1", mode: "open", archived_at: null, space_role: "member" });
      }
      if (text.includes("r.owner_id = ANY($4::text[])")) {
        return placedRow({
          ref_id: "connector-result:msg-1",
          root_set_id: scope,
          owner_kind: "connector_result",
          owner_id: "msg-1",
          storage_key: `restricted/${encodeURIComponent(scope)}/objects/${hash}`,
          checksum: hash,
          byte_length: 128,
          created_at: new Date("2026-12-20T00:00:00.000Z"),
        });
      }
      if (text.includes("UPDATE data.app_connector_executions")) {
        return [{ cutoff: new Date("2026-11-20T00:00:00.000Z"), executions: 2 }];
      }
      if (text.includes("WITH cutoff_row AS MATERIALIZED")) {
        return placedRow({
          cutoff: new Date("2026-11-20T00:00:00.000Z"),
          oldest: new Date("2026-11-25T00:00:00.000Z"),
        });
      }
      if (text.includes("annotations")) return [{ annotations: 0 }];
      return [];
    },
  });
  return { pools, repo: new PostgresContentRepository(database, "shard-0") };
}

test("content connector-result and expiry-schedule reads run as placed single_read and retry a dropped connection", async () => {
  // Attempt 0 resolves the Channel route; attempt 1 opens the placed read session.
  const { pools, repo } = contentFixture("content_read", [undefined, lost()]);
  const refs = await repo.connectorResultRefs({
    requestId: "req-1",
    channelId: "channel-1",
    messageIds: ["msg-1"],
    principal: { kind: "user", id: "user-1" },
  });
  assert.equal(refs["msg-1"].refId, "connector-result:msg-1");
  const readPool = pools.at(-1);
  assert.ok(readPool.ended);
  assert.deepEqual(readPool.releases, [true, false]);
  assert.ok(readPool.queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.equal(readPool.queries.filter((sql) => sql.includes("r.owner_id = ANY($4::text[])")).length, 2);

  const next = contentFixture("next_expiry", [lost()]);
  const dueAt = await next.repo.nextAppResultsExpiry({
    requestId: "req-2",
    spaceId: "space-1",
    appId: "gmail",
    retentionDays: 29,
  });
  assert.ok(Number.isFinite(dueAt));
  assert.deepEqual(next.pools[0].releases, [true, false]);
  assert.ok(next.pools.every((pool) => pool.ended && pool.queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql))));
});

test("content app-results expiry replays pre-commit disconnects and lock timeouts on a fresh session, never after COMMIT", async () => {
  // Attempt 0 resolves Space placement; attempt 1 opens the expiry transaction.
  for (const fault of [lost(), lockTimeout()]) {
    const { pools, repo } = contentFixture("expire_exec", [undefined, fault]);
    const result = await repo.expireAppResults({
      requestId: "req-expire",
      spaceId: "space-1",
      appId: "gmail",
      retentionDays: 29,
      limit: 10,
    });
    assert.equal(result.executions, 2);
    const txPools = pools.filter((pool) => pool.queries.some((sql) => sql.startsWith("BEGIN")));
    assert.deepEqual(txPools.map((pool) => pool.queries.includes("COMMIT")), [false, true]);
    assert.ok(txPools.every((pool) => pool.ended));
  }

  const second = lost();
  const twice = contentFixture("expire_exec", [undefined, lost(), second]);
  await assert.rejects(twice.repo.expireAppResults({
    requestId: "req-expire-twice",
    spaceId: "space-1",
    appId: "gmail",
    retentionDays: 29,
    limit: 10,
  }), (error) => error === second);
  assert.equal(databaseFailureEvidence(second).length, 2);

  const uncertain = contentFixture("commit", [undefined, lost()]);
  await assert.rejects(uncertain.repo.expireAppResults({
    requestId: "req-expire-commit",
    spaceId: "space-1",
    appId: "gmail",
    retentionDays: 29,
    limit: 10,
  }), DatabaseCommitUnknownError);
  const uncertainTxPools = uncertain.pools.filter((pool) => pool.queries.some((sql) => sql.startsWith("BEGIN")));
  assert.equal(uncertainTxPools.length, 1);
});

function revocationFixture(stage, failures) {
  const { database, pools } = wireRecoveryDatabase(stage, failures, {
    shardId: "shard-0",
    phaseForQuery: (text) => {
      if (text.includes("SELECT DISTINCT b.owner_user_id")) return "active_keys";
      if (text.includes("UPDATE data.registration_access_changes")) return "complete_changes";
      if (text.includes("UPDATE data.registration_stop_intents s SET lease_owner")) return "claim";
      if (text.includes("UPDATE data.registration_stop_intents SET")) return "settle";
      if (text.includes("FROM data.run_agent_registrations b JOIN data.runs r")) return "prepare_candidates";
      return "other";
    },
    rowsForQuery: (text) => {
      if (text.includes("SELECT DISTINCT b.owner_user_id")) {
        return [{ owner_user_id: "owner-1", machine_id: "machine-1", harness: "codex" }];
      }
      if (text.includes("UPDATE data.registration_access_changes")) {
        return [{ revision: 1 }];
      }
      if (text.includes("UPDATE data.registration_stop_intents s SET lease_owner")) {
        return [{
          run_id: "run-1", instance_id: "inst-1", channel_id: "channel-1", space_id: "space-1",
          owner_user_id: "owner-1", machine_id: "machine-1", harness: "codex", hostname: "host-1",
          execution_key: "exec-1", allocation_id: "alloc-1", control_id: "ctrl-1", generation: 1,
          lease_owner: "worker-1",
        }];
      }
      return [];
    },
  });
  return { pools, repo: new PostgresRegistrationRevocationRepository(database) };
}

test("registration revocation activeRegistrations runs as single_read and recovers on disconnect", async () => {
  const { pools, repo } = revocationFixture("active_keys", [lost()]);
  const keys = await repo.activeRegistrations("channel-1");
  assert.deepEqual(keys, [{ ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" }]);
  assert.equal(pools.length, 1);
  assert.ok(pools[0].ended);
  assert.deepEqual(pools[0].releases, [true, false]);
  assert.ok(pools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.equal(pools[0].queries.filter((sql) => sql.includes("SELECT DISTINCT b.owner_user_id")).length, 2);
});

test("registration revocation write transactions replay pre-commit disconnects/lock timeouts and never replay after COMMIT", async () => {
  const sampleIntent = {
    runId: "run-1", instanceId: "inst-1", channelId: "channel-1",
    key: { spaceId: "space-1", ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" },
    hostId: "host-1", executionKey: "exec-1", allocationId: "alloc-1", controlId: "ctrl-1",
    generation: 1, leaseOwner: "worker-1",
  };
  const cases = [
    { stage: "complete_changes", run: (repo) => repo.completeChanges("channel-1"), assertResult: (v) => assert.equal(v, 1) },
    { stage: "prepare_candidates", run: (repo) => repo.prepare("channel-1"), assertResult: (v) => assert.equal(v, 0) },
    { stage: "claim", run: (repo) => repo.claim("channel-1"), assertResult: (v) => assert.equal(v.length, 1) },
    { stage: "settle", run: (repo) => repo.settle({ intent: sampleIntent, completed: true }), assertResult: () => {} },
  ];
  for (const item of cases) {
    for (const fault of [lost(), lockTimeout()]) {
      const { pools, repo } = revocationFixture(item.stage, [fault]);
      item.assertResult(await item.run(repo));
      assert.deepEqual(pools.map((pool) => pool.queries.includes("COMMIT")), [false, true], `${item.stage} pre-commit retry`);
      assert.ok(pools.every((pool) => pool.ended));
    }
    const uncertain = revocationFixture("commit", [lost()]);
    await assert.rejects(item.run(uncertain.repo), DatabaseCommitUnknownError);
    assert.equal(uncertain.pools.length, 1, `${item.stage} must not replay after COMMIT`);
  }
});
