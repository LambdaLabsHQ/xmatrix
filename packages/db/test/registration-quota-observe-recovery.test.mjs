import assert from "node:assert/strict";
import test from "node:test";
import { watchPostgresLockWait } from "../dist/postgres-lock-wait.js";
import { observeRegistrationQuota } from "../dist/registration-quota-state.js";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const key = { ownerUserId: "owner", machineId: "m1", harness: "codex" };
const usage = {
  quotaSource: "provider_api",
  quotaObservedAt: new Date(Date.now() - 60_000).toISOString(),
  quotaUsages: [{ label: "5h", percent: 20, resetAt: new Date(Date.now() + 3_600_000).toISOString() }],
};

test("HUB-FK: observeRegistrationQuota replays one CONNECTION_TERMINATED before COMMIT", async () => {
  const { database, pools } = wireRecoveryDatabase("write", [new Error("Connection terminated unexpectedly")], {
    phaseForQuery: (text) =>
      /registration_quota|advisory_xact_lock|agent_registration_environments/u.test(text) ? "write" : "sql",
    rowsForQuery: (text) => {
      if (/AS quota_pool_id/u.test(text)) return [{ quota_pool_id: "default" }];
      if (/RETURNING 1 AS inserted/u.test(text)) return [{ inserted: 1 }];
      return [];
    },
  });
  // Return value is whether a refused summon became ready; fixture has no waiters.
  assert.equal(await observeRegistrationQuota(database, key, usage, "hub-fk"), false);
  assert.equal(pools.length, 2);
  assert.ok(!pools[0].queries.includes("COMMIT"));
  assert.equal(pools[1].queries.at(-1), "COMMIT");
});

test("HUB-FK: a second CONNECTION_TERMINATED still fails after one replay", async () => {
  const second = new Error("Connection terminated unexpectedly");
  const { database, pools } = wireRecoveryDatabase("write", [
    new Error("Connection terminated unexpectedly"),
    second,
  ], {
    phaseForQuery: (text) =>
      /registration_quota|advisory_xact_lock|agent_registration_environments/u.test(text) ? "write" : "sql",
    rowsForQuery: (text) => (/AS quota_pool_id/u.test(text) ? [{ quota_pool_id: "default" }] : []),
  });
  await assert.rejects(() => observeRegistrationQuota(database, key, usage, "hub-fk-exhausted"), (error) => error === second);
  assert.equal(pools.length, 2);
});

function lockTimeout() {
  return Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
}

const lockPhase = {
  phaseForQuery: (text) => /pg_advisory_xact_lock/u.test(text) ? "write" : "sql",
  rowsForQuery: (text) => {
    if (/AS quota_pool_id/u.test(text)) return [{ quota_pool_id: "default" }];
    if (/RETURNING 1 AS inserted/u.test(text)) return [{ inserted: 1 }];
    return [];
  },
};

test("HUB-FN: observeRegistrationQuota replays one 55P03 on the pool advisory lock before COMMIT", async () => {
  const { database, pools } = wireRecoveryDatabase("write", [lockTimeout()], lockPhase);
  assert.equal(await observeRegistrationQuota(database, key, usage, "hub-fn"), false);
  assert.equal(pools.length, 2);
  assert.ok(!pools[0].queries.includes("COMMIT"));
  assert.ok(pools[0].queries.some((text) => /pg_advisory_xact_lock/u.test(text)));
  assert.equal(pools[1].queries.at(-1), "COMMIT");
});

test("HUB-FN: a second 55P03 on the pool advisory lock still fails after one replay", async () => {
  const second = lockTimeout();
  const { database, pools } = wireRecoveryDatabase("write", [lockTimeout(), second], {
    phaseForQuery: lockPhase.phaseForQuery,
    rowsForQuery: (text) => (/AS quota_pool_id/u.test(text) ? [{ quota_pool_id: "default" }] : []),
  });
  await assert.rejects(() => observeRegistrationQuota(database, key, usage, "hub-fn-exhausted"), (error) => error === second);
  assert.equal(pools.length, 2);
  assert.ok(pools.every((pool) => !pool.queries.includes("COMMIT")));
});

test("HUB-FN: an answered non-lock error on the pool lock is not replayed", async () => {
  const answered = Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });
  const { database, pools } = wireRecoveryDatabase("write", [answered], {
    phaseForQuery: lockPhase.phaseForQuery,
    rowsForQuery: (text) => (/AS quota_pool_id/u.test(text) ? [{ quota_pool_id: "default" }] : []),
  });
  await assert.rejects(() => observeRegistrationQuota(database, key, usage, "hub-fn-answered"), (error) => error === answered);
  assert.equal(pools.length, 1);
});

test("HUB-FN: the pool advisory lock is sampled while it waits", async () => {
  const options = {
    connectionString: "postgres://fixture",
    lockTimeoutMs: 2_000,
    clientFactory() { throw new Error("sample must not open before the wait"); },
  };
  const finish = watchPostgresLockWait("registration_quota_pools_lock_v1", 42, options);
  assert.equal(typeof finish, "function");
  assert.equal(await finish(), undefined);
  assert.equal(watchPostgresLockWait("registration_quota_pools_lock_v1", undefined, options), undefined);
  assert.equal(watchPostgresLockWait("registration_quota_observe_insert_v2", 42, options), undefined);
});
