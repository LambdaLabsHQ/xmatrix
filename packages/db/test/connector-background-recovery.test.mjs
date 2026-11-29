import assert from "node:assert/strict";
import test from "node:test";
import { ConnectivityBreaker, databaseFailureEvidence, DatabaseCircuitOpenError,
  DatabaseCommitUnknownError, PostgresAppleCommerceRepository, PostgresGmailRoutingRepository,
  PostgresSentryEventRepository, PostgresGoogleChatRoomRepository, PostgresFeishuRoomRepository,
  PostgresTelegramRoomRepository, PostgresTeamsRoomRepository, PostgresAppRepository } from "../dist/index.js";

import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const operations = {
  "GitHub catalog invalidation": database => new PostgresAppRepository(database).invalidateGitHubRepositoryCatalog({
    requestId: "invalidate", installationId: "777", limit: 1000 }),
  "Apple commerce claim": database => new PostgresAppleCommerceRepository(database).claim(),
  "Gmail cleanup": database => new PostgresGmailRoutingRepository(database, "fixture-key").cleanup(),
  "Gmail claim": database => new PostgresGmailRoutingRepository(database, "fixture-key").claim(),
  "Sentry claim": database => new PostgresSentryEventRepository(database).claim({ requestId: "claim",
    appClientId: "client", appUuid: "00000000-0000-4000-8000-000000000001" }),
};
for (const Repository of [PostgresGoogleChatRoomRepository, PostgresFeishuRoomRepository,
  PostgresTelegramRoomRepository, PostgresTeamsRoomRepository]) {
  operations[`${Repository.name} room cleanup`] = database => new Repository(database).cleanup({ requestId: "cleanup", limit: 1 });
}

/** Wire failures exercise the real transaction owner, including its commit-unknown boundary. */
function fixture(stage, failures, breaker = new ConnectivityBreaker("fixture")) {
  return wireRecoveryDatabase(stage, failures, { breaker,
    phaseForQuery: text => /DELETE FROM data\.app_\w+_room_lifecycle/u.test(text) ? "second-delete" :
      /UPDATE\s+data\.app_connector_connections/u.test(text) ? "invalidation-write" : "sql",
    rowsForQuery: text => /SELECT count\(\*\)/u.test(text) ? [{ count: "0" }] :
      /SELECT\s+c\.connection_id,c\.space_id FROM data\.app_connector_connections/u.test(text)
        ? [{ connection_id: "connection", space_id: "linked-space" }] :
      text.startsWith("SELECT pg_try_advisory_xact_lock") ? [{ acquired: true }] : [],
  });
}

for (const [name, run] of Object.entries(operations)) {
  const stages = [["checkout", "Connection terminated due to connection timeout"],
    ["begin", "Query read timeout"], ["sql", "Connection terminated unexpectedly"],
    ...(name === "GitHub catalog invalidation" ? [["invalidation-write", "Query read timeout"]] : []),
    ...(name.endsWith("room cleanup") ? [["second-delete", "Query read timeout"]] : [])];
  test(`${name} recovers one lost checkout, BEGIN or SQL response on a fresh session (HUB-97/98/9B)`, async () => {
    for (const [stage, message] of stages) {
      const { database, pools } = fixture(stage, [new Error(message)]);
      assert.deepEqual(await run(database), name === "GitHub catalog invalidation" ? ["linked-space"] :
        name.endsWith("room cleanup") ? undefined : []);
      assert.equal(pools.length, 2, stage);
      assert.equal(pools.every(pool => pool.ended), true);
      assert.equal(pools[0].queries.includes("COMMIT"), false);
      assert.equal(pools[0].queries.includes("ROLLBACK"), false);
      assert.deepEqual(pools[0].releases, stage === "checkout" ? [] : [true]);
      assert.equal(pools[1].queries.at(-1), "COMMIT");
    }
  });

  test(`${name} surfaces a second connection loss without a third attempt`, async () => {
    for (const [stage] of stages) {
      const failure = () => new Error(stage === "checkout" ? "timeout exceeded when trying to connect" : "Query read timeout");
      const second = failure();
      const { database, pools } = fixture(stage, [failure(), second]);
      await assert.rejects(run(database), error => {
        assert.equal(error, second);
        const attempts = databaseFailureEvidence(error);
        assert.equal(attempts.length, 2);
        assert.ok(attempts.every(item => item.phase === (stage === "checkout" ? "pool_checkout" :
          ["sql", "second-delete", "invalidation-write"].includes(stage) ? "sql" : stage)));
        return true;
      });
      assert.equal(pools.length, 2, stage);
      assert.equal(pools.every(pool => pool.ended), true);
    }
  });

  test(`${name} never replays an unknown COMMIT, answered SQL rejection or open breaker`, async () => {
    for (const message of ["Query read timeout", "Connection terminated due to connection timeout"]) {
      const { database, pools } = fixture("commit", [new Error(message)]);
      if (name === "Sentry claim") {
        assert.deepEqual(await run(database), []);
        assert.equal(pools.length, 2);
        assert.equal(pools[1].queries.length, 1, "only a reconciliation read follows the unknown commit");
        assert.ok(pools[1].queries[0].startsWith("SELECT"));
      } else {
        await assert.rejects(run(database), error => {
          assert.ok(error instanceof DatabaseCommitUnknownError);
          assert.equal(databaseFailureEvidence(error).at(-1)?.phase, "commit");
          return true;
        });
        assert.equal(pools.length, 1);
      }
      assert.deepEqual(pools[0].releases, [true]);
    }
    const answered = Object.assign(new Error("deadlock detected"), { code: "40P01" });
    const rejected = fixture("sql", [answered]);
    await assert.rejects(run(rejected.database), error => error === answered);
    assert.equal(rejected.pools.length, 1);
    assert.equal(rejected.pools[0].queries.at(-1), "ROLLBACK");
    const breaker = new ConnectivityBreaker("fixture");
    for (let index = 0; index < 5; index++) breaker.failure();
    const blocked = fixture("checkout", [], breaker);
    await assert.rejects(run(blocked.database), DatabaseCircuitOpenError);
    assert.equal(blocked.pools.length, 1);
    assert.deepEqual(blocked.pools[0].queries, []);
  });
}

// HUB-9T / HUB-92: a failed completion must not strand a successfully processed
// watch or mailbox for its full lease. This exercises the same wire owner as
// the claim tests.
for (const [name, finish] of [
  ["Gmail completion", database => new PostgresGmailRoutingRepository(database, "fixture-key").finish(
    { id: "route", leaseId: "00000000-0000-4000-8000-000000000002", wakeVersion: 3 }, "done")],
  ["Apple commerce completion", database => new PostgresAppleCommerceRepository(database).finish(
    { relationId: "relation", leaseId: "00000000-0000-4000-8000-000000000003" }, false)],
]) {
  test(`${name} retries only before COMMIT`, async () => {
    for (const stage of ["begin", "sql", "commit"]) {
      const { database, pools } = fixture(stage, [new Error("Query read timeout")]);
      const result = finish(database);
      if (stage === "commit") await assert.rejects(result, DatabaseCommitUnknownError);
      else await result;
      assert.equal(pools.length, stage === "commit" ? 1 : 2);
    }
  });
}

for (const [name, run, expected] of [
  ["Apple commerce status", database => new PostgresAppleCommerceRepository(database).status({
    spaceId: "space", channelId: "channel", userId: "user", sourceRef: "appstoreconnect:com.example.app" }), null],
  ["Gmail pending IDs", database => new PostgresGmailRoutingRepository(database, "fixture-key").pending({ id: "route" }), []],
  ["Sentry current grant", database => new PostgresSentryEventRepository(database).current({ requestId: "current", appClientId: "client",
    appUuid: "00000000-0000-4000-8000-000000000001", installationId: "00000000-0000-4000-8000-000000000002",
    deliveryDigest: "a".repeat(64), connectionId: "connection", spaceId: "space", grantGeneration: crypto.randomUUID(), leaseId: crypto.randomUUID() }), null],
]) {
  test(`${name} recover a lost read without opening a transaction`, async () => {
    const { database, pools } = fixture("sql", [new Error("Query read timeout")]);
    assert.deepEqual(await run(database), expected);
    assert.equal(pools.length, 1, "a single-read retry replaces the checkout within its session");
    assert.equal(pools[0].queries.length, 2);
    assert.ok(pools[0].queries.every(sql => !/^(?:BEGIN|COMMIT|ROLLBACK)\b/u.test(sql)));
    assert.equal(pools[0].ended, true);
  });
}
