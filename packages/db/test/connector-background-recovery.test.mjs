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

const originLost = () => Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });

/** Wire failures exercise the real transaction owner, including its commit-unknown boundary. */
function fixture(stage, failures, { breaker = new ConnectivityBreaker("fixture"), confirm = true,
  cleanupCandidates = true, cleanupRows = true, writeRows = true } = {}) {
  return wireRecoveryDatabase(stage, failures, { breaker,
    phaseForQuery: text => {
      if (!text.includes("DELETE FROM") && text.includes("WHERE NOT enabled")) return "precheck";
      if (/AS confirmed/u.test(text) || /WHERE enabled AND lease_id=ANY/u.test(text)) return "reconcile";
      if (/DELETE FROM data\.app_\w+_room_lifecycle/u.test(text)) return "second-delete";
      if (/UPDATE\s+data\.app_connector_connections/u.test(text)) return "invalidation-write";
      return "sql";
    },
    rowsForQuery: text => {
      if (!text.includes("DELETE FROM") && text.includes("WHERE NOT enabled")) {
        return cleanupCandidates ? [{ route_id: "dead-route-1" }] : [];
      }
      if (/AS confirmed/u.test(text)) return [{ confirmed: confirm }];
      if (/DELETE FROM data\.app_gmail_routes/u.test(text)) {
        return cleanupRows ? [{ route_id: "dead-route-1" }] : [];
      }
      if (/DELETE FROM data\.app_\w+_link_attempts/u.test(text)) {
        return cleanupRows ? [{ nonce_digest: "a".repeat(64) }] : [];
      }
      if (/DELETE FROM data\.app_\w+_room_lifecycle/u.test(text)) {
        return cleanupRows ? [{ app_identity: "app", chat_space: "spaces/1", deleted_version: "42" }] : [];
      }
      if (/UPDATE data\.app_gmail_routes[\s\S]*RETURNING xmin::text AS written_version/u.test(text)
        || /UPDATE data\.app_gmail_notifications[\s\S]*RETURNING xmin::text AS written_version/u.test(text)) {
        return writeRows ? [{ written_version: "77" }] : [];
      }
      if (/UPDATE data\.app_gmail_routes[\s\S]*RETURNING wake_version,processed_version,xmin::text AS written_version/u.test(text)) {
        return writeRows ? [{ wake_version: "4", processed_version: "3", written_version: "78" }] : [];
      }
      if (/UPDATE data\.app_gmail_routes[\s\S]*RETURNING route_id,xmin::text AS written_version/u.test(text)) {
        return writeRows ? [{ route_id: "route", written_version: "79" }] : [];
      }
      if (/SELECT count\(\*\)/u.test(text)) return [{ count: "0" }];
      if (/SELECT\s+c\.connection_id,c\.space_id FROM data\.app_connector_connections/u.test(text)) {
        return [{ connection_id: "connection", space_id: "linked-space" }];
      }
      if (text.startsWith("SELECT pg_try_advisory_xact_lock")) return [{ acquired: true }];
      return [];
    },
  });
}

for (const [name, run] of Object.entries(operations)) {
  const hasPrecheck = name === "Gmail cleanup";
  const shiftForWrite = (stage, failures) => hasPrecheck && stage !== "checkout" ? [undefined, ...failures] : failures;
  const stages = [["checkout", "Connection terminated due to connection timeout"],
    ["begin", "Query read timeout"], ["sql", "Connection terminated unexpectedly"],
    ...(name === "GitHub catalog invalidation" ? [["invalidation-write", "Query read timeout"]] : []),
    ...(name.endsWith("room cleanup") ? [["second-delete", "Query read timeout"]] : [])];
  test(`${name} recovers one lost checkout, BEGIN or SQL response on a fresh session (HUB-97/98/9B)`, async () => {
    for (const [stage, message] of stages) {
      const { database, pools } = fixture(stage, shiftForWrite(stage, [new Error(message)]));
      const result = await run(database);
      assert.deepEqual(result, name === "GitHub catalog invalidation" ? ["linked-space"] :
        name === "Gmail cleanup" ? [{ route_id: "dead-route-1" }] :
        name.endsWith("room cleanup") ? undefined : []);
      assert.equal(pools.length, hasPrecheck && stage === "checkout" ? 2 : hasPrecheck ? 3 : 2, stage);
      assert.equal(pools.every(pool => pool.ended), true);
      const writeAttempt = hasPrecheck && stage !== "checkout" ? pools[1] : pools[0];
      assert.equal(writeAttempt.queries.includes("COMMIT"), false);
      assert.equal(writeAttempt.queries.includes("ROLLBACK"), false);
      assert.deepEqual(writeAttempt.releases, stage === "checkout" ? (hasPrecheck ? [false] : []) : [true]);
      assert.equal(pools.at(-1).queries.at(-1), "COMMIT");
    }
  });

  test(`${name} surfaces a second connection loss without a third attempt`, async () => {
    for (const [stage] of stages) {
      const failure = () => new Error(stage === "checkout" ? "timeout exceeded when trying to connect" : "Query read timeout");
      const second = failure();
      const { database, pools } = fixture(stage, shiftForWrite(stage, [failure(), second]));
      await assert.rejects(run(database), error => {
        if (stage !== "checkout" || !hasPrecheck) assert.equal(error, second);
        const attempts = databaseFailureEvidence(error);
        assert.equal(attempts.length, 2);
        assert.ok(attempts.every(item => item.phase === (stage === "checkout" ? "pool_checkout" :
          ["sql", "second-delete", "invalidation-write"].includes(stage) ? "sql" : stage)));
        return true;
      });
      assert.equal(pools.length, hasPrecheck && stage === "checkout" ? 1 : hasPrecheck ? 3 : 2, stage);
      assert.equal(pools.every(pool => pool.ended), true);
    }
  });

  test(`${name} never replays an unknown COMMIT, answered SQL rejection or open breaker`, async () => {
    const reconcilesCommit = name === "Sentry claim" || name === "Gmail cleanup" || name === "Gmail claim" || name.endsWith("room cleanup");
    for (const err of [() => new Error("Query read timeout"), () => new Error("Connection terminated due to connection timeout"), originLost]) {
      const { database, pools } = fixture("commit", shiftForWrite("commit", [err()]), { confirm: true });
      if (reconcilesCommit) {
        const result = await run(database);
        assert.deepEqual(result, name === "Gmail cleanup" ? [{ route_id: "dead-route-1" }] :
          name.endsWith("room cleanup") ? undefined : []);
        if (name === "Gmail claim") {
          assert.equal(pools.length, 1, "zero-row claim COMMIT disconnect mutates nothing and needs no replay");
        } else {
          assert.equal(pools.length, hasPrecheck ? 3 : 2);
          assert.equal(pools.at(-1).queries.length, 1, "only a reconciliation read follows the unknown commit");
          assert.ok(pools.at(-1).queries[0].startsWith("SELECT"));
        }
      } else {
        await assert.rejects(run(database), error => {
          assert.ok(error instanceof DatabaseCommitUnknownError);
          assert.equal(databaseFailureEvidence(error).at(-1)?.phase, "commit");
          return true;
        });
        assert.equal(pools.length, 1);
      }
      const commitPool = hasPrecheck ? pools[1] : pools[0];
      assert.deepEqual(commitPool.releases, [true]);
    }
    if (name === "Gmail cleanup" || name.endsWith("room cleanup")) {
      const unconfirmed = fixture("commit", shiftForWrite("commit", [originLost()]), { confirm: false });
      await assert.rejects(run(unconfirmed.database), DatabaseCommitUnknownError);
      assert.equal(unconfirmed.pools.length, hasPrecheck ? 3 : 2, "unconfirmed cleanup COMMIT surfaces without replaying DELETE");
      assert.ok(unconfirmed.pools.at(-1).queries[0].startsWith("SELECT"));

      const zeroRowCommit = fixture("commit", shiftForWrite("commit", [originLost()]), { cleanupRows: false });
      assert.deepEqual(await run(zeroRowCommit.database), name === "Gmail cleanup" ? [] : undefined);
      assert.equal(zeroRowCommit.pools.length, hasPrecheck ? 2 : 1, "zero-row cleanup COMMIT disconnect needs no reconciliation");
    }
    const answered = Object.assign(new Error("deadlock detected"), { code: "40P01" });
    const rejected = fixture("sql", shiftForWrite("sql", [answered]));
    await assert.rejects(run(rejected.database), error => error === answered);
    assert.equal(rejected.pools.length, hasPrecheck ? 2 : 1);
    assert.equal(rejected.pools.at(-1).queries.at(-1), "ROLLBACK");
    const breaker = new ConnectivityBreaker("fixture");
    for (let index = 0; index < 5; index++) breaker.failure();
    const blocked = fixture("checkout", [], { breaker });
    await assert.rejects(run(blocked.database), DatabaseCircuitOpenError);
    assert.equal(blocked.pools.length, 1);
    assert.deepEqual(blocked.pools[0].queries, []);
  });
}

// HUB-9T / HUB-92 / HUB-J0: Gmail and Apple commerce lifecycle writes replay before
// COMMIT; Gmail writes also reconcile uncertain COMMIT replies strictly by row xmin
// (and treat zero-row no-op updates as safe without replaying).
const gmailJob = {
  id: "route", spaceId: "space", connectionId: "space:gmail", credentialVersion: 1, generation: "gen-1",
  userId: "owner", selection: { address: "a@example.com", account: "acc", owner: "user:owner", oauthVerifier: "", appIdentity: "app" },
  historyId: "100", leaseId: "00000000-0000-4000-8000-000000000002", wakeVersion: 3, pendingWake: false, enabled: true, mode: "poll",
};
for (const [name, write, reconciles] of [
  ["Gmail completion", database => new PostgresGmailRoutingRepository(database, "fixture-key").finish(gmailJob, "done"), true],
  ["Gmail heartbeat", database => new PostgresGmailRoutingRepository(database, "fixture-key").heartbeat(gmailJob), true],
  ["Gmail polled", database => new PostgresGmailRoutingRepository(database, "fixture-key").polled({ ...gmailJob }, "1,2,3,4"), true],
  ["Gmail searched", database => new PostgresGmailRoutingRepository(database, "fixture-key").searched(gmailJob), true],
  ["Gmail renewed", database => new PostgresGmailRoutingRepository(database, "fixture-key").renewed(gmailJob, new Date().toISOString()), true],
  ["Gmail stage", database => new PostgresGmailRoutingRepository(database, "fixture-key").stage(gmailJob, ["abcdef12"], "101"), true],
  ["Gmail delivered", database => new PostgresGmailRoutingRepository(database, "fixture-key").delivered(gmailJob, "abcdef12"), true],
  ["Apple commerce completion", database => new PostgresAppleCommerceRepository(database).finish(
    { relationId: "relation", leaseId: "00000000-0000-4000-8000-000000000003" }, false), false],
]) {
  test(`${name} retries before COMMIT and ${reconciles ? "reconciles COMMIT by xmin" : "never replays COMMIT"}`, async () => {
    for (const stage of ["begin", "sql", "commit"]) {
      const { database, pools } = fixture(stage, [new Error("Query read timeout")], { confirm: true });
      const result = write(database);
      if (stage === "commit" && !reconciles) {
        await assert.rejects(result, DatabaseCommitUnknownError);
        assert.equal(pools.length, 1);
      } else {
        await result;
        assert.equal(pools.length, 2);
        if (stage === "commit") assert.ok(pools[1].queries[0].startsWith("SELECT"));
      }
    }
    if (reconciles) {
      const unconfirmed = fixture("commit", [originLost()], { confirm: false });
      await assert.rejects(write(unconfirmed.database), DatabaseCommitUnknownError);
      assert.equal(unconfirmed.pools.length, 2);
      assert.ok(unconfirmed.pools[1].queries[0].startsWith("SELECT"));
    }
  });
}

for (const [name, run, expected] of [
  ["Apple commerce status", database => new PostgresAppleCommerceRepository(database).status({
    spaceId: "space", channelId: "channel", userId: "user", sourceRef: "appstoreconnect:com.example.app" }), null],
  ["Gmail cleanup (empty)", database => new PostgresGmailRoutingRepository(database, "fixture-key").cleanup(), []],
  ["Gmail current grant", database => new PostgresGmailRoutingRepository(database, "fixture-key").current(gmailJob), false],
  ["Gmail pending IDs", database => new PostgresGmailRoutingRepository(database, "fixture-key").pending({ id: "route" }), []],
  ["Sentry current grant", database => new PostgresSentryEventRepository(database).current({ requestId: "current", appClientId: "client",
    appUuid: "00000000-0000-4000-8000-000000000001", installationId: "00000000-0000-4000-8000-000000000002",
    deliveryDigest: "a".repeat(64), connectionId: "connection", spaceId: "space", grantGeneration: crypto.randomUUID(), leaseId: crypto.randomUUID() }), null],
]) {
  test(`${name} recover a lost read without opening a transaction`, async () => {
    const stage = name.includes("cleanup") ? "precheck" : "sql";
    const { database, pools } = fixture(stage, [new Error("Query read timeout")], { cleanupCandidates: false });
    assert.deepEqual(await run(database), expected);
    assert.equal(pools.length, 1, "a single-read retry replaces the checkout within its session");
    assert.equal(pools[0].queries.length, 2);
    assert.ok(pools[0].queries.every(sql => !/^(?:BEGIN|COMMIT|ROLLBACK)\b/u.test(sql)));
    assert.equal(pools[0].ended, true);
  });
}
