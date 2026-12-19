import assert from "node:assert/strict";
import test from "node:test";
import { PostgresSentryEventRepository, databaseFailureEvidence } from "../dist/index.js";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const input = {
  requestId: "receipt", appClientId: "app", appUuid: crypto.randomUUID(), installationId: crypto.randomUUID(),
  deliveryDigest: "a".repeat(64), identity: { kind: "issue", action: "created", objectId: "1", projectId: "2", projectSlug: "test" },
};
const lock = /pg_advisory_xact_lock/u;
const jobs = /INSERT INTO data\.app_sentry_event_jobs/u;
function receipt(stage, failures) {
  return wireRecoveryDatabase(stage, failures, {
    phaseForQuery: text => lock.test(text) ? "lock" : jobs.test(text) ? "jobs" : "other",
    rowsForQuery: text => {
      if (text.includes("SELECT retired_at")) return [{ retired_at: null }];
      if (text.includes("SELECT count(*)")) return [{ count: "0" }];
      if (text.includes("RETURNING xmin")) return [{ written_version: "123" }];
      if (text.includes("SELECT i.connection_id")) return [{ connection_id: "app", space_id: "space", grant_generation: crypto.randomUUID() }];
      return [];
    },
  });
}
const lockTimeout = () => Object.assign(new Error("lock timeout"), { code: "55P03" });

test("Sentry admission retries a capacity lock timeout or lost jobs write once on a fresh session", async () => {
  for (const [stage, error] of [["lock", lockTimeout()], ["jobs", Object.assign(new Error("lost"), { code: "08006" })]]) {
    const { database, pools } = receipt(stage, [error]);
    assert.deepEqual(await new PostgresSentryEventRepository(database).accept(input),
      { accepted: true, retired: false, reused: false, jobs: 1 });
    assert.equal(pools.length, 2);
    assert.ok(pools.every(pool => pool.ended && pool.queries.some(sql => lock.test(sql))));
    assert.ok(!pools[0].queries.includes("COMMIT"));
    assert.equal(pools[1].queries.at(-1), "COMMIT");
  }
});

test("Sentry admission preserves both lock failures and skips late retries", async () => {
  const second = lockTimeout();
  const twice = receipt("lock", [lockTimeout(), second]);
  await assert.rejects(new PostgresSentryEventRepository(twice.database).accept(input), error => error === second);
  assert.equal(databaseFailureEvidence(second).length, 2);
  assert.equal(twice.pools.length, 2);
  const first = lockTimeout();
  const late = receipt("lock", [first]);
  await assert.rejects(new PostgresSentryEventRepository(late.database).accept({ ...input, replayBeforeMs: 0 }),
    error => error === first);
  assert.equal(late.pools.length, 1);
});
