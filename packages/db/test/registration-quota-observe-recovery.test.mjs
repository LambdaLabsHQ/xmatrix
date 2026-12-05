import assert from "node:assert/strict";
import test from "node:test";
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
