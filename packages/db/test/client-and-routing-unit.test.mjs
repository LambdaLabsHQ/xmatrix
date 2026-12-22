import assert from "node:assert/strict";
import test from "node:test";
import { EventEmitter } from "node:events";

import {
  BillingControlError,
  ConnectivityBreaker,
  connectivityFailureCode,
  ControlError,
  createAuthorityDatabase,
  DatabaseCircuitOpenError,
  DatabaseCommitUnknownError,
  DatabaseContractError,
  databaseFailureEvidence,
  DatabasePlacementStaleError,
  databaseReplayExhausted,
  DatabaseRowLimitError,
  lostBeforeCommit,
  PostgresAccountDeletionRepository,
  PostgresBillingRepository,
  PostgresChannelCatalogRepository,
  PostgresChannelSpaceDirectory,
  PostgresCreditPackRepository,
  PostgresSpacePlacementDirectory,
  readOwnerRegistrationQuotaState,
  readRegistrationQuotaState,
  registrationQuotaKey,
  retryTransactionBeforeCommit,
  SpacePlacementHints,
} from "../dist/index.js";
import { WritableSpacePlacements } from "../dist/placement.js";
import { createAuthorityDatabaseRouter } from "../dist/router.js";
import { activePlacementRow, recordingDatabase } from "./recording-database.fixture.mjs";
import { retryPool } from "./retry-pool.fixture.mjs";

const URL = "postgres://example.invalid/xmatrix";
const opening = (input) => typeof input === "string" && /^BEGIN(?: ISOLATION LEVEL SERIALIZABLE)?;/u.test(input);
const context = {
  requestId: "request-1",
  operation: "message.append",
  placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 2 },
};
const singleRead = { requestId: "single-timeout", operation: "read", statement: "single_read" };
const readOne = (tx) => tx.query({ name: "read_v1", text: "SELECT one", maxRows: 1 });
const fence = {
  __xmatrix_fence_shard_id: "shard-0",
  __xmatrix_fence_placement_epoch: "2",
  __xmatrix_fence_state: "active",
  __xmatrix_fence_target_shard_id: null,
};

function fakeFactory(options = {}) {
  const calls = [];
  const clients = [];
  let remainingConnectFailures = options.connectFailures ?? 0;
  const factory = (config) => {
    const connection = options.rowBytes === undefined ? undefined : new EventEmitter();
    const answered = (result) => {
      for (const _row of result.rows) connection?.emit("dataRow", { length: options.rowBytes });
      return result;
    };
    const client = {
      config,
      ...(connection ? { connection } : {}),
      async connect() {
        calls.push({ kind: "connect" });
        if (remainingConnectFailures > 0) {
          remainingConnectFailures -= 1;
          throw new Error("redacted connection failure");
        }
      },
      async query(input) { return answered(await answer(input)); },
      async end() { calls.push({ kind: "end" }); },
    };
    async function answer(input) {
      const text = typeof input === "string" ? input : input.text;
      calls.push({ kind: "query", input });
      if (options.failOn?.test(text)) {
        const error = new Error("redacted database failure");
        error.code = options.failureCode ?? "40001";
        throw error;
      }
      if (text === "SELECT many") return { rows: [{ id: 1 }, { id: 2 }], rowCount: 2 };
      if (text.includes("__xmatrix_fence_shard_id")) {
        const rows = options.placedReadRows ?? [];
        return { rows, rowCount: rows.length };
      }
      if (text.includes("FROM control.space_placement")) {
        const rows = options.placementRows ?? [{
          shard_id: "shard-0", placement_epoch: 2, state: "active", target_shard_id: null,
        }];
        return { rows, rowCount: rows.length };
      }
      return { rows: text === "SELECT one" ? [{ id: 1 }] : [], rowCount: 0 };
    }
    clients.push(client);
    return client;
  };
  return { calls, clients, factory };
}

function makeDb(options = {}) {
  return createAuthorityDatabase({ connectionString: URL, shardId: "shard-0", ...options });
}

function observedDb(factoryOptions = {}, dbOptions = {}) {
  const fake = fakeFactory(factoryOptions);
  const observations = [];
  const sessions = [];
  const database = makeDb({
    clientFactory: fake.factory,
    observer: (point) => observations.push(point),
    sessionObserver: (summary) => sessions.push(summary),
    ...dbOptions,
  });
  return { fake, observations, sessions, database };
}

function failedWirePool(failOn, failure, rollbackFailure) {
  const queries = [];
  const releases = [];
  let fail = true;
  let ended = 0;
  const client = {
    async query(input) {
      const text = typeof input === "string" ? input : input.text;
      queries.push(text);
      if (text === "ROLLBACK" && rollbackFailure) throw rollbackFailure;
      if (fail && failOn.test(text)) { fail = false; throw failure; }
      return { rows: [], rowCount: 0 };
    },
    release(destroy) { releases.push(destroy); },
  };
  return {
    queries,
    releases,
    get ended() { return ended; },
    factory: () => ({
      async connect() { return client; },
      async end() { ended += 1; },
    }),
  };
}

function clock(start = 1_000) {
  let now = start;
  return { now: () => now, advance: (ms) => { now += ms; } };
}

test("authority database applies transaction-local context, isolation, safe quoting, bounds, health, and rollback redaction", async () => {
  const { fake, observations, database } = observedDb();
  const result = await database.transaction(context, (tx) => tx.query({ name: "one_v1", text: "SELECT one", maxRows: 1 }));
  assert.deepEqual(result, [{ id: 1 }]);
  assert.equal(database.cacheMode, "disabled");
  assert.equal(fake.clients[0].config.connectionTimeoutMillis, 3_000);
  assert.equal(fake.clients[0].config.max, 1);

  const texts = fake.calls.filter((c) => c.kind === "query").map((c) => typeof c.input === "string" ? c.input : c.input.text);
  assert.equal(opening(texts[0]), true, "BEGIN, settings, and fence share one round trip");
  assert.match(texts[0], /set_config\('xmatrix\.placement_epoch', '2', true\)/u);
  assert.match(texts[0], /FROM control\.space_placement\s+WHERE space_id='space-1'/u);
  assert.equal(texts[1], "SELECT one");
  assert.equal(texts.at(-1), "COMMIT");
  assert.equal(fake.calls.some((c) => c.kind === "query" && typeof c.input !== "string" && "name" in c.input), false);
  assert.equal(fake.calls.at(-1).kind, "end");
  assert.deepEqual(
    observations.filter((o) => o.queryName === "one_v1")
      .map(({ requestId, operation, queryName, shardId, outcome, rowCount }) => ({
        requestId, operation, queryName, shardId, outcome, rowCount,
      })),
    [{ requestId: "request-1", operation: "message.append", queryName: "one_v1", shardId: "shard-0", outcome: "ok", rowCount: 1 }],
  );
  assert.deepEqual(
    observations.filter((o) => o.queryName.startsWith("database_phase_")).map((o) => o.queryName),
    ["database_phase_pool_checkout_v1", "database_phase_begin_v1", "database_phase_commit_v1"],
  );

  // Serializable isolation in opening message.
  const ser = observedDb();
  await ser.database.transaction({ ...context, isolation: "serializable" }, async () => undefined);
  const serQueries = ser.fake.calls.filter((c) => c.kind === "query").map((c) => c.input);
  assert.match(serQueries[0], /^BEGIN ISOLATION LEVEL SERIALIZABLE;SELECT/u);
  assert.deepEqual(serQueries.slice(1), ["COMMIT"]);

  // Opening settings literal quoting + NUL rejection.
  const quoted = observedDb();
  const hostile = "a'); DROP TABLE data.messages; --\\'";
  await quoted.database.transaction({ ...context, requestId: hostile }, async () => undefined);
  const [firstQuoted] = quoted.fake.calls.filter((c) => c.kind === "query").map((c) => c.input);
  assert.ok(firstQuoted.includes("set_config('xmatrix.request_id',  E'a''); DROP TABLE data.messages; --\\\\''', true)"), firstQuoted);
  await assert.rejects(quoted.database.transaction({ ...context, requestId: "nul\u0000byte" }, async () => undefined),
    /transaction setting is invalid/u);

  // Result row & query contract bounds.
  await assert.rejects(database.transaction(context, (tx) => tx.query({ name: "many_v1", text: "SELECT many", maxRows: 1 })),
    DatabaseRowLimitError);
  await assert.rejects(database.transaction(context, (tx) => tx.query({ name: "invalid_v1", text: "SELECT one", maxRows: 10_001 })),
    DatabaseContractError);

  // Wrong physical shard rejected before connecting.
  const wrongShard = observedDb();
  await assert.rejects(wrongShard.database.health({
    requestId: "wrong-shard", operation: "postgres.readiness",
    placement: { spaceId: "space-1", shardId: "shard-1", placementEpoch: 1 },
  }), /placement shard does not match/u);
  assert.equal(wrongShard.fake.clients.length, 0);

  // Infrastructure health runs as a single unplaced statement without inventing a Space.
  const healthy = observedDb();
  const health = await healthy.database.health({ requestId: "health-request", operation: "postgres.readiness" });
  assert.equal(health.shardId, "shard-0");
  assert.equal(healthy.observations[0].shardId, "shard-0");
  const healthQueries = healthy.fake.calls.filter((c) => c.kind === "query");
  assert.equal(healthQueries.length, 1);
  const ctxQuery = healthQueries[0].input;
  assert.match(ctxQuery.text, /set_config\('xmatrix\.request_id', \$5, true\)/u);
  assert.match(ctxQuery.text, /set_config\('xmatrix\.space_id', \$7, true\)/u);
  assert.match(ctxQuery.text, /set_config\('xmatrix\.shard_id', \$8, true\)/u);
  assert.match(ctxQuery.text, /set_config\('xmatrix\.placement_epoch', \$9, true\)/u);
  assert.deepEqual([ctxQuery.values[4], ctxQuery.values[6], ctxQuery.values[7], ctxQuery.values[8]],
    ["health-request", "", "shard-0", ""]);
  assert.doesNotMatch(ctxQuery.text, /space_placement/u);

  // Rollback redacts SQL and parameter values from observations.
  const broken = observedDb({ failOn: /SELECT broken/u });
  await assert.rejects(broken.database.transaction(context, (tx) => tx.query({
    name: "broken_v1", text: "SELECT broken WHERE secret = $1", values: ["do-not-observe"], maxRows: 1,
  })), /redacted database failure/u);
  assert.equal(broken.fake.calls.some((c) => c.input === "ROLLBACK"), true);
  assert.equal(broken.fake.calls.at(-1).kind, "end");
  assert.equal(broken.observations.find((o) => o.queryName === "broken_v1").errorCode, "40001");
  assert.equal(JSON.stringify(broken.observations).includes("secret"), false);
  assert.equal(JSON.stringify(broken.observations).includes("do-not-observe"), false);
});

test("session lifecycle, concurrency serialization, checkout recovery, nesting, result bytes, and summaries", async () => {
  // Summary splitting wait, checkout, SQL time, and roundTrips.
  const timed = observedDb();
  const session = timed.database.openSession();
  await Promise.all([
    session.transaction(context, (tx) => tx.query({ name: "many_v1", text: "SELECT many", maxRows: 2 })),
    session.transaction({ ...context, operation: "message.read" }, async (tx) => {
      await tx.query({ name: "one_v1", text: "SELECT one", maxRows: 1 });
      await tx.query({ name: "one_v1", text: "SELECT one", maxRows: 1 });
    }),
  ]);
  assert.equal(timed.sessions.length, 0, "summary waits for close");
  await session.close();
  await session.close();
  assert.equal(timed.sessions.length, 1);
  const [summary] = timed.sessions;
  assert.equal(summary.operation, "message.append");
  assert.equal(summary.shardId, "shard-0");
  assert.equal(summary.outcome, "ok");
  assert.equal(summary.errorCode, undefined);
  assert.equal(summary.transactions, 2);
  assert.equal(summary.queries, 3);
  assert.equal(summary.rows, 4);
  assert.equal(summary.roundTrips, 7);
  for (const field of ["wallMs", "queueMs", "checkoutMs", "firstStatementMs", "beginMs", "sqlMs", "sqlMaxMs", "commitMs", "rollbackMs"]) {
    assert.ok(Number.isFinite(summary[field]) && summary[field] >= 0, field);
  }
  assert.ok(summary.sqlMaxMs <= summary.sqlMs);
  assert.ok(summary.wallMs >= summary.sqlMs);

  // Nested session tracking.
  const nested = observedDb();
  const read = { name: "one_v1", text: "SELECT one", maxRows: 1 };
  await nested.database.transaction({ ...context, operation: "message.append" }, async (tx) => {
    await tx.query(read);
    await nested.database.transaction({ ...context, operation: "message.read" }, (inner) => inner.query(read));
  });
  await nested.database.transaction({ ...context, operation: "message.read" }, (inner) => inner.query(read));
  assert.deepEqual(nested.sessions.map((s) => [s.operation, s.nestedIn]),
    [["message.read", "message.append"], ["message.append", undefined], ["message.read", undefined]]);

  // Wire result bytes attribution (metered & unmetered).
  const metered = observedDb({ rowBytes: 99 });
  await metered.database.transaction(context, async (tx) => {
    await tx.query({ name: "many_v1", text: "SELECT many", maxRows: 2 });
    await tx.query({ name: "one_v1", text: "SELECT one", maxRows: 1 });
  });
  const bytes = Object.fromEntries(metered.observations.map((p) => [p.queryName, p.resultBytes]));
  assert.deepEqual([bytes.many_v1, bytes.one_v1, bytes.database_phase_begin_v1, bytes.database_phase_commit_v1, metered.sessions[0].resultBytes],
    [200, 100, 100, 0, 400]);
  const unmetered = observedDb();
  await unmetered.database.transaction(context, (tx) => tx.query({ name: "one_v1", text: "SELECT one", maxRows: 1 }));
  assert.equal(unmetered.observations.find((p) => p.queryName === "one_v1").resultBytes, 0);

  // Database failure vs business rollback summaries.
  for (const [opts, outcome, code] of [[{ failOn: /SELECT broken/u, failureCode: "57014" }, "error", "57014"], [{}, "rollback", undefined]]) {
    const run = observedDb(opts);
    await assert.rejects(run.database.transaction(context, async (tx) => {
      await tx.query({ name: "broken_v1", text: "SELECT broken", maxRows: 1 });
      throw new Error("callback gave up");
    }));
    assert.equal(run.sessions.length, 1);
    assert.equal(run.sessions[0].outcome, outcome);
    assert.equal(run.sessions[0].errorCode, code);
    assert.ok(run.sessions[0].rollbackMs >= 0);
  }

  // Session reuse, close idempotence, and post-close rejection.
  const reused = observedDb();
  const s1 = reused.database.openSession();
  await s1.transaction(context, (tx) => tx.query({ name: "session_one_v1", text: "SELECT one", maxRows: 1 }));
  await s1.transaction(context, (tx) => tx.query({ name: "session_two_v1", text: "SELECT one", maxRows: 1 }));
  await s1.close();
  await s1.close();
  assert.equal(reused.fake.clients.length, 1);
  assert.equal(reused.fake.calls.filter((c) => c.kind === "connect").length, 1);
  assert.equal(reused.fake.calls.filter((c) => c.kind === "end").length, 1);
  assert.equal(reused.fake.calls.filter((c) => opening(c.input)).length, 2);
  assert.equal(reused.fake.calls.filter((c) => c.input === "COMMIT").length, 2);
  await assert.rejects(s1.transaction(context, async () => undefined), /session is closed/u);

  // Concurrent transactions serialized on one physical shard.
  const serial = observedDb();
  const s2 = serial.database.openSession();
  let releaseFirst;
  const firstBlocked = new Promise((r) => { releaseFirst = r; });
  let firstEntered = false;
  let secondEntered = false;
  const first = s2.transaction(context, async () => { firstEntered = true; await firstBlocked; return "first"; });
  const second = s2.transaction(context, async () => { secondEntered = true; return "second"; });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual([firstEntered, secondEntered], [true, false]);
  releaseFirst();
  assert.deepEqual(await Promise.all([first, second]), ["first", "second"]);
  assert.equal(secondEntered, true);
  await s2.close();
  assert.equal(serial.fake.calls.filter((c) => c.kind === "connect").length, 1);

  // Reusable after a failed pool checkout.
  const flaky = observedDb({ connectFailures: 1 });
  const s3 = flaky.database.openSession();
  await assert.rejects(s3.transaction(context, async () => undefined), /redacted connection failure/u);
  assert.deepEqual(await s3.transaction(context, (tx) => tx.query({ name: "recovered_checkout_v1", text: "SELECT one", maxRows: 1 })), [{ id: 1 }]);
  await s3.close();
  assert.equal(flaky.fake.calls.filter((c) => c.kind === "connect").length, 2);
});

test("placement fences, placement hints LRU/TTL, and unplaced/placed single-read contracts", async () => {
  // Missing and stale placement fences fail closed before domain SQL and forget hints.
  const hints = new SpacePlacementHints();
  hints.remember({ spaceId: "space-1", shardId: "shard-0", placementEpoch: 2, state: "active", targetShardId: null, planClass: "shared" });
  const staleDb = observedDb({ placementRows: [{ shard_id: "shard-0", placement_epoch: 3, state: "active", target_shard_id: null }] }, { placementHints: hints });
  assert.equal(staleDb.database.placementHints, hints);
  assert.equal(staleDb.database.openSession().placementHints, hints);
  await assert.rejects(staleDb.database.transaction(context, (tx) => tx.query({ name: "must_not_run_v1", text: "SELECT one", maxRows: 1 })),
    (err) => err instanceof DatabasePlacementStaleError && err.spaceId === "space-1");
  assert.equal(hints.get("space-1"), undefined);
  assert.equal(staleDb.fake.calls.some((c) => c.kind === "query" && typeof c.input !== "string" && c.input.text === "SELECT one"), false);
  assert.equal(staleDb.fake.calls.some((c) => c.input === "ROLLBACK"), true);

  const missingDb = observedDb({ placementRows: [{ shard_id: null, placement_epoch: null, state: null, target_shard_id: null }] });
  await assert.rejects(missingDb.database.transaction(context, (tx) => tx.query({ name: "must_not_run_v1", text: "SELECT one", maxRows: 1 })),
    /local Space placement fence is stale/u);
  assert.equal(missingDb.fake.calls.some((c) => c.input === "ROLLBACK"), true);

  // SpacePlacementHints LRU eviction, TTL expiry, writable-only filter, and channel route caching.
  const originalNow = Date.now;
  let now = 1_000;
  Date.now = () => now;
  try {
    const mk = (spaceId, overrides = {}) => Object.freeze({
      spaceId, shardId: "shard-0", placementEpoch: 1, state: "active", targetShardId: null, planClass: "shared", ...overrides,
    });
    const bounded = new SpacePlacementHints(2, 50);
    const first = mk("space-1");
    bounded.remember(first);
    bounded.remember(mk("space-2"));
    assert.equal(bounded.get("space-1"), first);
    bounded.remember(mk("space-3"));
    assert.equal(bounded.get("space-2"), undefined);
    now += 51;
    assert.equal(bounded.get("space-1"), undefined);

    const writable = new SpacePlacementHints();
    writable.remember(mk("space-1"));
    writable.remember(mk("space-1", { state: "moving", targetShardId: "shard-1" }));
    assert.equal(writable.get("space-1"), undefined);
    writable.remember(mk("space-2"));
    writable.forget("space-2");
    assert.equal(writable.get("space-2"), undefined);

    const routes = new SpacePlacementHints(2, 100);
    const route = Object.freeze({ channelId: "ch-1", spaceId: "space-1", channelRevision: 3 });
    routes.rememberChannelRoute(route);
    assert.deepEqual(routes.getChannelRoute("ch-1"), route);
    routes.forgetChannelRoute("ch-1");
    assert.equal(routes.getChannelRoute("ch-1"), undefined);
    routes.rememberChannelRoute(route);
    now += 101;
    assert.equal(routes.getChannelRoute("ch-1"), undefined);
  } finally {
    Date.now = originalNow;
  }

  // Unplaced single read runs as one statement and rejects multi-query, locks, writes, isolation, mismatched shard.
  const single = observedDb();
  await single.database.transaction({ requestId: "read-1", operation: "channel.resolve-space", statement: "single_read" },
    (tx) => tx.query({ name: "route_v1", text: "SELECT route FROM routes WHERE id = $1", values: ["channel-1"], maxRows: 1 }));
  const singleQueries = single.fake.calls.filter((c) => c.kind === "query");
  assert.equal(singleQueries.length, 1);
  assert.match(singleQueries[0].input.text, /set_config\('xmatrix\.request_id', \$6, true\)/u);
  assert.match(singleQueries[0].input.text, /CROSS JOIN LATERAL \(SELECT route FROM routes WHERE id = \$1\)/u);
  assert.deepEqual(singleQueries[0].input.values.slice(0, 2), ["channel-1", "xmatrix-hub channel.resolve-space"]);
  assert.equal(singleQueries[0].input.values[5], "read-1");
  assert.deepEqual(single.observations.map((o) => o.queryName), ["database_phase_pool_checkout_v1", "route_v1"]);

  const guarded = makeDb({ clientFactory: fakeFactory().factory });
  const readCtx = { requestId: "read-2", operation: "read", statement: "single_read" };
  await assert.rejects(guarded.transaction(readCtx, async (tx) => {
    await tx.query({ name: "a_v1", text: "SELECT one", maxRows: 1 });
    await tx.query({ name: "b_v1", text: "SELECT one", maxRows: 1 });
  }), /allows one query/u);
  await assert.rejects(guarded.transaction(readCtx, (tx) => tx.query({ name: "lock_v1", text: "SELECT id FROM t WHERE id = $1 FOR SHARE", values: ["x"], maxRows: 1 })), /lock-free SELECT/u);
  await assert.rejects(guarded.transaction(readCtx, (tx) => tx.query({ name: "write_v1", text: "UPDATE t SET x = 1", maxRows: 1 })), /lock-free SELECT/u);
  await assert.rejects(guarded.transaction({ ...readCtx, isolation: "serializable" }, async () => undefined), /cannot carry isolation/u);
  await assert.rejects(guarded.transaction({ ...readCtx, placement: context.placement }, (tx) => tx.query({ name: "lock_v1", text: "SELECT id FROM t FOR UPDATE", maxRows: 1 })), /lock-free SELECT/u);
  await assert.rejects(guarded.transaction({ ...readCtx, placement: { ...context.placement, shardId: "shard-9" } }, async () => undefined), /placement shard does not match/u);

  // Placed single read fences in same statement, strips fence columns, handles empty/overfull/stale fences.
  const placed = { requestId: "placed-1", operation: "message.history", statement: "single_read", placement: context.placement };
  const placedRun = observedDb({ placedReadRows: [{ ...fence, __xmatrix_read_row: true, id: 1 }, { ...fence, __xmatrix_read_row: true, id: 2 }] });
  const rows = await placedRun.database.transaction(placed, (tx) => tx.query({ name: "page_v1", text: "SELECT id FROM page WHERE channel = $1 ORDER BY id", values: ["c"], maxRows: 2 }));
  assert.deepEqual(rows, [{ id: 1 }, { id: 2 }]);
  const placedQueries = placedRun.fake.calls.filter((c) => c.kind === "query");
  assert.equal(placedQueries.length, 1);
  assert.match(placedQueries[0].input.text, /FROM control\.space_placement\s+WHERE space_id=\$8 AND settings\.configured IS NOT NULL\s+FOR SHARE/u);
  assert.match(placedQueries[0].input.text, /FROM \(SELECT id FROM page WHERE channel = \$1 ORDER BY id\) placed_read\s+WHERE fence\.state IS NOT NULL/u);
  assert.deepEqual([placedQueries[0].input.values[0], placedQueries[0].input.values[7], placedQueries[0].input.values[8], placedQueries[0].input.values[9]],
    ["c", "space-1", "shard-0", "2"]);

  assert.deepEqual(await makeDb({ clientFactory: fakeFactory({ placedReadRows: [{ ...fence, __xmatrix_read_row: null }] }).factory })
    .transaction(placed, (tx) => tx.query({ name: "page_v1", text: "SELECT id FROM page", maxRows: 1 })), []);
  await assert.rejects(makeDb({ clientFactory: fakeFactory({ placedReadRows: [{ ...fence, __xmatrix_read_row: true, id: 1 }, { ...fence, __xmatrix_read_row: true, id: 2 }] }).factory })
    .transaction(placed, (tx) => tx.query({ name: "page_v1", text: "SELECT id FROM page", maxRows: 1 })), DatabaseRowLimitError);

  for (const badRows of [
    [],
    [{ __xmatrix_fence_shard_id: null, __xmatrix_fence_placement_epoch: null, __xmatrix_fence_state: null, __xmatrix_fence_target_shard_id: null, __xmatrix_read_row: null }],
    [{ ...fence, __xmatrix_fence_placement_epoch: "3", __xmatrix_read_row: true, id: 1 }],
    [{ ...fence, __xmatrix_fence_shard_id: "shard-1", __xmatrix_read_row: true, id: 1 }],
    [{ ...fence, __xmatrix_fence_state: "moving", __xmatrix_fence_target_shard_id: "shard-1", __xmatrix_read_row: true, id: 1 }],
    [{ ...fence, __xmatrix_fence_state: "blocked", __xmatrix_read_row: true, id: 1 }],
  ]) {
    await assert.rejects(makeDb({ clientFactory: fakeFactory({ placedReadRows: badRows }).factory })
      .transaction(placed, (tx) => tx.query({ name: "page_v1", text: "SELECT id FROM page", maxRows: 5 })),
    /local Space placement fence is stale/u, JSON.stringify(badRows));
  }
});

test("wire loss, COMMIT ambiguity, server timeouts, opening/53300/single-read retries, and failure evidence", async () => {
  // COMMIT connection loss vs determinate SQLSTATE.
  const ambiguous = observedDb({ failOn: /^COMMIT$/u, failureCode: "08006" });
  await assert.rejects(ambiguous.database.transaction(context, async () => "prepared"),
    (err) => err instanceof DatabaseCommitUnknownError && err.driverCode === "08006");
  assert.equal(ambiguous.fake.calls.some((c) => c.input === "ROLLBACK"), false);

  const determinate = observedDb({ failOn: /^COMMIT$/u, failureCode: "40001" });
  await assert.rejects(determinate.database.transaction(context, async () => "prepared"), (err) => err.code === "40001");
  assert.equal(determinate.fake.calls.some((c) => c.input === "ROLLBACK"), true);

  // Lost wire responses discard checkout without ROLLBACK or reusing poisoned session.
  for (const [message, code] of [
    ["Query read timeout", "QUERY_READ_TIMEOUT"],
    ["Connection terminated unexpectedly", "CONNECTION_TERMINATED"],
  ]) {
    for (const stage of [...(code === "QUERY_READ_TIMEOUT" ? [/^BEGIN;/u] : []), /^SELECT stalled$/u, /^COMMIT$/u]) {
      const failure = new Error(message);
      const fake = failedWirePool(stage, failure);
      const observations = [];
      const session = makeDb({ poolFactory: fake.factory, observer: (p) => observations.push(p) }).openSession();
      const request = { requestId: "read-timeout", operation: "message.append" };
      const first = session.transaction(request, (tx) => tx.query({ name: "stalled_v1", text: "SELECT stalled", maxRows: 0 }));
      const queued = session.transaction(request, async () => assert.fail("poisoned checkout reused"));
      const [failed, rejected] = await Promise.allSettled([first, queued]);
      assert.equal(failed.status, "rejected");
      if (stage.test("COMMIT")) {
        assert.ok(failed.reason instanceof DatabaseCommitUnknownError && failed.reason.driverCode === code && failed.reason.cause === failure);
      } else {
        assert.equal(failed.reason, failure);
      }
      assert.equal(rejected.status, "rejected");
      assert.match(rejected.reason.message, /session is unusable/u);
      assert.equal(fake.queries.includes("ROLLBACK"), false);
      assert.equal(fake.queries.filter(opening).length, 1);
      await session.close();
      await session.close();
      assert.deepEqual(fake.releases, [true]);
      assert.equal(fake.ended, 1);
      if (stage.test("SELECT stalled")) assert.equal(observations.find((p) => p.queryName === "stalled_v1").errorCode, code);
    }
  }

  // Opening lost (terminated, 08006, 53300) retries once on fresh checkout (unplaced & placed).
  for (const makeFailure of [
    () => new Error("Connection terminated unexpectedly"),
    () => Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" }),
    () => Object.assign(new Error("remaining connection slots are reserved for roles with the SUPERUSER attribute"), { code: "53300" }),
  ]) {
    for (const placement of [undefined, context.placement]) {
      const fake = retryPool(/^BEGIN;/u, [makeFailure()], undefined, [], placement
        ? [{ id: 1, shard_id: "shard-0", placement_epoch: 2, state: "active", target_shard_id: null }] : undefined);
      const sessions = [];
      const session = makeDb({
        poolFactory: fake.factory,
        sessionObserver: (s) => sessions.push(s),
        connectivityBreaker: new ConnectivityBreaker("shard-0"),
      }).openSession();
      let entered = 0;
      const request = { requestId: "begin-lost", operation: "machine-control.get-daemon", ...(placement ? { placement } : {}) };
      assert.equal(await session.transaction(request, async (tx) => { entered++; return (await readOne(tx))[0].id; }), 1);
      assert.equal(entered, 1);
      assert.equal(fake.clients.length, 2);
      assert.deepEqual(fake.clients[0].releases, [true]);
      assert.equal(fake.clients[0].queries.length, 1);
      assert.deepEqual(fake.clients[1].queries.slice(1), ["SELECT one", "COMMIT"]);
      assert.equal((await session.transaction(request, readOne)).length, 1);
      assert.equal(fake.clients.length, 2);
      await session.close();
      assert.deepEqual(fake.clients[1].releases, [false]);
      assert.equal(sessions[0].outcome, "error");
    }
  }

  // Second lost opening surfaces with both attempts; answered opening failure (55P03) is not replayed.
  const secondOpenLoss = new Error("Connection terminated unexpectedly");
  const lostTwice = retryPool(/^BEGIN;/u, [new Error("Connection terminated unexpectedly"), secondOpenLoss, new Error("third")]);
  const lostSession = makeDb({ poolFactory: lostTwice.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") }).openSession();
  let lostEntered = 0;
  await assert.rejects(lostSession.transaction(context, async () => { lostEntered++; }), (err) => err === secondOpenLoss);
  assert.equal(lostEntered, 0);
  assert.deepEqual(databaseFailureEvidence(secondOpenLoss).map((i) => [i.phase, i.code]),
    [["begin", "CONNECTION_TERMINATED"], ["begin", "CONNECTION_TERMINATED"]]);
  assert.equal(lostTwice.clients.length, 2);
  assert.equal(lostTwice.clients.some((c) => c.queries.includes("ROLLBACK")), false);
  await assert.rejects(lostSession.transaction(context, async () => {}), /session is unusable/u);
  await lostSession.close();
  assert.deepEqual(lostTwice.clients.map((c) => c.releases), [[true], [true]]);

  const answeredOpen = Object.assign(new Error("lock timeout"), { code: "55P03" });
  const answeredPool = retryPool(/^BEGIN;/u, [answeredOpen]);
  await assert.rejects(makeDb({ poolFactory: answeredPool.factory }).transaction(context, async () => assert.fail("callback ran")),
    (err) => err === answeredOpen);
  assert.equal(answeredPool.clients.length, 1);
  assert.equal(answeredPool.clients[0].queries.includes("ROLLBACK"), true);

  // Single-read checkout recovery (placed & unplaced), shared budget across checkout/sql, explicit rejection & breaker gating.
  for (const placement of [undefined, context.placement]) {
    const fake = retryPool(/never/u, [], undefined, [new Error("Connection terminated due to connection timeout")]);
    const observations = [];
    const session = makeDb({ poolFactory: fake.factory, observer: (p) => observations.push(p), connectivityBreaker: new ConnectivityBreaker("shard-0") }).openSession();
    let entered = 0;
    assert.deepEqual(await session.transaction({ ...singleRead, ...(placement ? { placement } : {}) }, (tx) => { entered++; return readOne(tx); }), [{ id: 0 }]);
    assert.equal(entered, 1);
    assert.equal(fake.checkouts.length, 2);
    assert.deepEqual(observations.filter((p) => p.queryName === "database_phase_pool_checkout_v1").map((p) => p.outcome), ["error", "ok"]);
    await session.close();
    assert.deepEqual(fake.clients[0].releases, [false]);
  }

  for (const stage of ["checkout", "sql"]) {
    const first = new Error("Connection terminated due to connection timeout");
    const second = new Error(stage === "checkout" ? "timeout exceeded when trying to connect" : "Query read timeout");
    const fake = retryPool(/single_read/u, stage === "sql" ? [second] : [], undefined, stage === "checkout" ? [first, second] : [first]);
    const session = makeDb({ poolFactory: fake.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") }).openSession();
    const expected = stage === "checkout" ? first : second;
    await assert.rejects(session.transaction(singleRead, readOne), (err) => err === expected);
    assert.deepEqual(databaseFailureEvidence(expected).map((i) => i.phase), ["pool_checkout", stage === "checkout" ? "pool_checkout" : "sql"]);
    assert.equal(fake.checkouts.length, 2);
    await assert.rejects(session.transaction(singleRead, readOne), /session is unusable/u);
    await session.close();
    if (stage === "sql") assert.deepEqual(fake.clients[0].releases, [true]);
  }

  for (const failure of [Object.assign(new Error("Connection terminated due to connection timeout"), { code: "28P01" }), new Error("unknown checkout failure")]) {
    const fake = retryPool(/never/u, [], undefined, [failure]);
    await assert.rejects(makeDb({ poolFactory: fake.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") }).transaction(singleRead, readOne), (err) => err === failure);
    assert.deepEqual([fake.checkouts.length, fake.clients.length], [1, 0]);
  }
  const checkoutBreaker = new ConnectivityBreaker("shard-0");
  for (let i = 0; i < 4; i++) checkoutBreaker.failure();
  const checkoutErr = new Error("Connection terminated due to connection timeout");
  const gatedCheckout = retryPool(/never/u, [], undefined, [checkoutErr]);
  await assert.rejects(makeDb({ poolFactory: gatedCheckout.factory, connectivityBreaker: checkoutBreaker }).transaction(singleRead, readOne), (err) => err === checkoutErr);
  assert.equal(gatedCheckout.checkouts.length, 1);
  assert.deepEqual(databaseFailureEvidence(checkoutErr).map((i) => i.code), ["CONNECT_TIMEOUT", "DATABASE_CIRCUIT_OPEN"]);

  // Timed-out single read retries once (placed & unplaced); Hyperdrive 58000; retryTransactionBeforeCommit budget; second timeout; non-retryable cases.
  for (const placement of [undefined, context.placement]) {
    const fake = retryPool(/single_read/u, [new Error("Query read timeout")]);
    const observations = [];
    const sessions = [];
    const session = makeDb({ poolFactory: fake.factory, observer: (p) => observations.push(p), sessionObserver: (s) => sessions.push(s) }).openSession();
    const request = { ...singleRead, ...(placement ? { placement } : {}) };
    assert.deepEqual(await session.transaction(request, readOne), [{ id: 1 }]);
    assert.deepEqual(await session.transaction(request, readOne), [{ id: 1 }]);
    await session.close();
    assert.equal(fake.clients.length, 2);
    assert.deepEqual(fake.clients.map((c) => c.releases), [[true], [false]]);
    assert.deepEqual(observations.filter((p) => p.queryName === "read_v1").map((p) => p.outcome), ["error", "ok", "ok"]);
    assert.equal(sessions[0].errorCode, "QUERY_READ_TIMEOUT");
    assert.equal(sessions[0].queries, 3);
  }

  for (const [message, code, shardId] of [
    ["Egress connection severed outside of Hyperdrive", "CONNECTION_TERMINATED", "shard-0"],
    ["Timed out while waiting for an open slot in the pool.", "CONNECT_TIMEOUT", "shard-pool-slot"],
  ]) {
    const fake = retryPool(/single_read/u, [Object.assign(new Error(message), { code: "58000" })]);
    const sessions = [];
    const session = makeDb({ shardId, poolFactory: fake.factory, sessionObserver: (s) => sessions.push(s) }).openSession();
    assert.deepEqual(await session.transaction(singleRead, readOne), [{ id: 1 }]);
    await session.close();
    assert.equal(fake.clients.length, 2);
    assert.equal(sessions[0].errorCode, code);
  }

  for (const checkout of [false, true]) {
    const lost = () => Object.assign(new Error("connection lost"), { code: "08006" });
    const pool = retryPool(/single_read/u, [lost(), lost()], undefined, checkout ? [undefined, lost()] : []);
    const database = makeDb({ connectivityBreaker: new ConnectivityBreaker("shard-0"), poolFactory: pool.factory });
    await assert.rejects(retryTransactionBeforeCommit(database, singleRead, readOne), { code: "08006" });
    assert.equal(pool.checkouts.length, 2);
  }

  const secondRead = new Error("Query read timeout");
  const exhaustedRead = retryPool(/single_read/u, [new Error("Query read timeout"), secondRead, new Error("third")]);
  const sRead = makeDb({ poolFactory: exhaustedRead.factory }).openSession();
  await assert.rejects(sRead.transaction(singleRead, readOne), (err) => err === secondRead);
  await assert.rejects(sRead.transaction(singleRead, readOne), /session is unusable/u);
  await sRead.close();
  assert.equal(exhaustedRead.clients.length, 2);
  assert.deepEqual(exhaustedRead.clients.map((c) => c.releases), [[true], [true]]);

  // Answered 57014, explicit transaction timeout, and stale placed fence are never retried.
  const answered57014 = Object.assign(new Error("canceling statement"), { code: "57014" });
  const answeredReadPool = retryPool(/single_read/u, [answered57014]);
  await assert.rejects(makeDb({ poolFactory: answeredReadPool.factory }).transaction(singleRead, readOne), (err) => err === answered57014);
  assert.equal(answeredReadPool.clients.length, 1);

  const explicitTimeout = new Error("Query read timeout");
  const explicitPool = retryPool(/^SELECT one$/u, [explicitTimeout]);
  await assert.rejects(makeDb({ poolFactory: explicitPool.factory }).transaction({ requestId: "explicit", operation: "read" }, readOne), (err) => err === explicitTimeout);
  assert.equal(explicitPool.clients.length, 1);
  assert.equal(explicitPool.clients[0].queries.includes("ROLLBACK"), false);
  assert.deepEqual(explicitPool.clients[0].releases, [true]);

  const stalePool = retryPool(/never/u, [], {
    __xmatrix_fence_shard_id: "shard-1", __xmatrix_fence_placement_epoch: 3, __xmatrix_fence_state: "active", __xmatrix_fence_target_shard_id: null,
  });
  await assert.rejects(makeDb({ poolFactory: stalePool.factory }).transaction({ ...singleRead, placement: context.placement }, readOne),
    DatabasePlacementStaleError);
  assert.equal(stalePool.clients.length, 1);

  // Open breaker refuses single-read retry and surfaces original timeout.
  const openBreaker = new ConnectivityBreaker("shard-0");
  for (let i = 0; i < 4; i++) openBreaker.failure();
  const breakerTimeout = new Error("Query read timeout");
  const gatedRead = retryPool(/single_read/u, [breakerTimeout]);
  const obs = [];
  const sGated = makeDb({ poolFactory: gatedRead.factory, connectivityBreaker: openBreaker, observer: (p) => obs.push(p) }).openSession();
  await assert.rejects(sGated.transaction(singleRead, readOne), (err) => err === breakerTimeout);
  assert.deepEqual(databaseFailureEvidence(breakerTimeout).map((i) => i.phase), ["sql", "pool_checkout"]);
  assert.equal(databaseFailureEvidence(breakerTimeout)[1].code, "DATABASE_CIRCUIT_OPEN");
  assert.equal(gatedRead.clients.length, 1);
  assert.equal(obs.at(-1).errorCode, "database_circuit_open");
  await assert.rejects(sGated.transaction(singleRead, readOne), /session is unusable/u);
  await sGated.close();
  assert.throws(() => openBreaker.admit(), DatabaseCircuitOpenError);

  // Client-factory pool destroys released checkout and reconnects afresh.
  const clientFake = fakeFactory();
  let remainingTimeouts = 1;
  const wrappedFactory = (config) => {
    const client = clientFake.factory(config);
    const origQuery = client.query;
    client.query = async (input) => {
      const text = typeof input === "string" ? input : input.text;
      if (remainingTimeouts > 0 && /single_read/u.test(text)) { remainingTimeouts -= 1; throw new Error("Query read timeout"); }
      return origQuery({ ...input, text: "SELECT one" });
    };
    return client;
  };
  assert.deepEqual(await makeDb({ clientFactory: wrappedFactory }).transaction(singleRead, readOne), [{ id: 1 }]);
  assert.equal(clientFake.clients.length, 2);
  assert.equal(clientFake.calls.filter((c) => c.kind === "end").length, 2);

  // Server statement timeouts roll back and allow reuse; failed rollback discards checkout.
  for (const rollbackFailure of [undefined, new Error("Query read timeout")]) {
    const failure = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
    const fake = failedWirePool(/^SELECT stalled$/u, failure, rollbackFailure);
    const s = makeDb({ poolFactory: fake.factory }).openSession();
    const request = { requestId: "server-timeout", operation: "read" };
    await assert.rejects(s.transaction(request, (tx) => tx.query({ name: "stalled_v1", text: "SELECT stalled", maxRows: 0 })), (err) => err === failure);
    assert.equal(fake.queries.includes("ROLLBACK"), true);
    if (rollbackFailure) await assert.rejects(s.transaction(request, async () => undefined), /session is unusable/u);
    else assert.equal(await s.transaction(request, async () => "recovered"), "recovered");
    await s.close();
    assert.deepEqual(fake.releases, [Boolean(rollbackFailure)]);
  }

  // 53300 at single-read or opening start retries once via breaker, never mid-tx or on COMMIT.
  const slotError = () => Object.assign(new Error("remaining connection slots are reserved"), { code: "53300" });
  assert.equal(lostBeforeCommit(slotError()), false);
  for (const placement of [undefined, context.placement]) {
    const fake = retryPool(/single_read/u, [slotError()]);
    assert.deepEqual(await makeDb({ poolFactory: fake.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") })
      .transaction({ ...singleRead, ...(placement ? { placement } : {}) }, readOne), [{ id: 1 }]);
    assert.deepEqual(fake.clients.map((c) => c.releases), [[true], [false]]);
  }
  const second53300 = slotError();
  const exhausted53300 = retryPool(/^BEGIN;/u, [slotError(), second53300, slotError()]);
  await assert.rejects(makeDb({ poolFactory: exhausted53300.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") })
    .transaction(context, async () => assert.fail("callback must not run")), (err) => err === second53300);
  assert.equal(databaseReplayExhausted(second53300), true);
  assert.deepEqual(databaseFailureEvidence(second53300).map((i) => [i.phase, i.code]), [["begin", "53300"], ["begin", "53300"]]);
  assert.equal(exhausted53300.clients.length, 2);

  const slotBreaker = new ConnectivityBreaker("shard-0");
  for (let i = 0; i < 4; i++) slotBreaker.failure();
  const blocked53300 = slotError();
  const gated53300 = retryPool(/single_read/u, [blocked53300]);
  await assert.rejects(makeDb({ poolFactory: gated53300.factory, connectivityBreaker: slotBreaker }).transaction(singleRead, readOne),
    (err) => err === blocked53300);
  assert.equal(gated53300.clients.length, 1);
  assert.deepEqual(databaseFailureEvidence(blocked53300).map((i) => i.code), ["53300", "DATABASE_CIRCUIT_OPEN"]);

  for (const stage of [/^SELECT one$/u, /^COMMIT$/u]) {
    const mid = slotError();
    const fake = retryPool(stage, [mid]);
    await assert.rejects(makeDb({ poolFactory: fake.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") })
      .transaction({ requestId: "mid-53300", operation: "write" }, readOne),
    (err) => err === mid && !(err instanceof DatabaseCommitUnknownError));
    assert.equal(fake.clients.length, 1);
  }

  // Exhausted single reads retain both failed attempts without SQL or parameters.
  const firstEvidence = new Error("Query read timeout");
  const secondEvidence = new Error("Query read timeout");
  const evPool = retryPool(/single_read/u, [firstEvidence, secondEvidence]);
  await assert.rejects(makeDb({ poolFactory: evPool.factory }).transaction(singleRead, (tx) => tx.query({
    name: "read_evidence_v1", text: "SELECT $1 AS private_sql", values: ["private-parameter"], maxRows: 1,
  })), (err) => {
    assert.equal(err, secondEvidence);
    const attempts = databaseFailureEvidence(err);
    assert.equal(attempts.length, 2);
    assert.ok(attempts.every((i) => i.operation === "read" && i.statement === "single_read" &&
      i.phase === "sql" && i.queryName === "read_evidence_v1" && i.code === "QUERY_READ_TIMEOUT" && Number.isSafeInteger(i.durationMs)));
    assert.doesNotMatch(JSON.stringify(attempts), /private-|postgres:\/\//u);
    return true;
  });
});

test("registration quota and account-deletion single-read lost-response recovery", async () => {
  const key = { ownerUserId: "owner", machineId: "machine", harness: "codex" };
  for (const ownerRead of [false, true]) {
    const read = (db) => ownerRead
      ? readOwnerRegistrationQuotaState(db, key.ownerUserId, "quota-recovery")
      : readRegistrationQuotaState(db, [key], "quota-recovery");
    const observedAt = new Date(Date.now() - 1000).toISOString();
    const fake = retryPool(/registration_quota_observations/u, [new Error("Query read timeout")], undefined, [], [{
      owner_user_id: key.ownerUserId, machine_id: key.machineId, harness: key.harness,
      observed_at: observedAt, expires_at: new Date(Date.now() + 60_000).toISOString(),
      source: "daemon", remaining: 60, windows_json: [],
    }]);
    const result = await read(makeDb({ poolFactory: fake.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") }));
    const usage = ownerRead ? result[0].usage : result.get(registrationQuotaKey(key));
    assert.equal(usage.quotaObservedAt, observedAt);
    assert.equal(usage.quotaUsages[0].percent, 40);
    assert.equal(fake.clients.length, 2);
    assert.deepEqual(fake.clients.map((c) => c.releases), [[true], [false]]);
    assert.deepEqual(fake.clients.map((c) => c.queries.length), [1, 1]);

    const second = new Error("Query read timeout");
    const twice = retryPool(/registration_quota_observations/u, [new Error("Query read timeout"), second]);
    await assert.rejects(read(makeDb({ poolFactory: twice.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") })), (err) => err === second);
    assert.equal(twice.clients.length, 2);
    assert.deepEqual(twice.clients.map((c) => c.releases), [[true], [true]]);
  }

  // Account-deletion admission uses one read without fallible COMMIT and bounds retry to 2 checkouts.
  const noCommit = observedDb({ failOn: /^COMMIT$/u, failureCode: "08006" });
  const repo = new PostgresAccountDeletionRepository(noCommit.database, [noCommit.database], ["shard-0"]);
  assert.deepEqual(await repo.pending(), []);
  assert.equal(noCommit.fake.calls.filter((c) => c.kind === "query").length, 1);

  const secondDel = new Error("Query read timeout");
  const delPool = retryPool(/account_deletion_requests/u, [new Error("Query read timeout"), secondDel]);
  const delDb = makeDb({ poolFactory: delPool.factory });
  await assert.rejects(new PostgresAccountDeletionRepository(delDb, [delDb], ["shard-0"]).pending(), (err) => err === secondDel);
  assert.equal(delPool.clients.length, 2);
  assert.deepEqual(delPool.clients.map((c) => c.releases), [[true], [true]]);
});

test("connectivity breaker state machine, failure classification, and open-circuit client telemetry", async () => {
  for (const code of ["ETIMEDOUT", "econnreset", "08006", "57P03", "53300", "CONNECT_TIMEOUT", "QUERY_READ_TIMEOUT"]) {
    assert.equal(connectivityFailureCode(code), true, code);
  }
  for (const code of ["40001", "40P01", "23505", "57014", "42703", "DATABASE_CONTRACT_ERROR", "database_error", "database_circuit_open"]) {
    assert.equal(connectivityFailureCode(code), false, code);
  }

  const refused = (fn) => {
    try { fn(); } catch (err) { return err; }
    assert.fail("expected breaker to refuse");
  };
  const time = clock();
  const breaker = new ConnectivityBreaker("shard-0", time.now);
  for (let i = 0; i < 4; i++) { breaker.admit(); breaker.failure(); }
  assert.deepEqual(breaker.admit(), { probe: false });
  breaker.failure();

  const open = refused(() => breaker.admit());
  assert.ok(open instanceof DatabaseCircuitOpenError && open.code === "database_circuit_open" && open.retryable && open.retryAfterMs === 5_000);
  time.advance(5_000);
  assert.deepEqual(breaker.admit(), { probe: true });
  assert.equal(refused(() => breaker.admit()).retryAfterMs, 1_000);
  breaker.failure();
  assert.equal(refused(() => breaker.admit()).retryAfterMs, 10_000);
  time.advance(10_000);
  assert.deepEqual(breaker.admit(), { probe: true });
  breaker.success();
  assert.deepEqual(breaker.admit(), { probe: false });

  // Spread failures never open; backoff capped at 30s.
  const spread = new ConnectivityBreaker("shard-0", time.now);
  for (let i = 0; i < 10; i++) { spread.failure(); time.advance(3_000); }
  assert.deepEqual(spread.admit(), { probe: false });
  const stuck = new ConnectivityBreaker("shard-1", time.now);
  for (let i = 0; i < 5; i++) stuck.failure();
  for (let round = 0; round < 6; round++) { time.advance(30_000); stuck.admit(); stuck.failure(); }
  assert.equal(refused(() => stuck.admit()).retryAfterMs, 30_000);

  // Open breaker rejects before connecting and reports open/half_open connectivity telemetry.
  const clientClock = clock();
  const clientBreaker = new ConnectivityBreaker("shard-0", clientClock.now);
  let connects = 0;
  const observations = [];
  const database = makeDb({
    connectivityBreaker: clientBreaker,
    observer: (p) => observations.push(p),
    clientFactory: () => ({
      async connect() { connects += 1; throw Object.assign(new Error("connect ETIMEDOUT"), { code: "ETIMEDOUT" }); },
      async query() { assert.fail("no SQL may run"); },
      async end() {},
    }),
  });
  const run = (operation = "message.append") => database.transaction({ requestId: "request-1", operation }, async () => "unreachable");
  for (let i = 0; i < 5; i++) await assert.rejects(run("app.googlechat.cleanup"), { code: "ETIMEDOUT" });
  assert.equal(connects, 5);
  await assert.rejects(run(), (err) => err instanceof DatabaseCircuitOpenError && err.retryAfterMs === 5_000);
  assert.equal(connects, 5);
  assert.deepEqual(observations.at(-1).connectivity, {
    state: "open", failureCode: "ETIMEDOUT", failureOperation: "app.googlechat.cleanup",
    failureQuery: "database_phase_pool_checkout_v1", failureCount: 5, failureAgeMs: 0, retryAfterMs: 5_000,
  });
  clientClock.advance(5_000);
  clientBreaker.admit();
  await assert.rejects(run(), DatabaseCircuitOpenError);
  assert.deepEqual(observations.at(-1).connectivity, {
    state: "half_open", failureCode: "ETIMEDOUT", failureOperation: "app.googlechat.cleanup",
    failureQuery: "database_phase_pool_checkout_v1", failureCount: 5, failureAgeMs: 5_000, retryAfterMs: 1_000,
  });
});

test("database router dispatch, session reuse, stale rerouting, and placement/Channel directories", async () => {
  function stubDb(name) {
    const calls = [];
    return {
      name, calls, cacheMode: "disabled",
      async transaction(ctx, cb) { calls.push({ kind: "transaction", context: ctx }); return cb({ async query() { return []; } }); },
      async health(ctx) { calls.push({ kind: "health", context: ctx }); return { ok: true, latencyMs: 1, shardId: name }; },
    };
  }
  function sessionStub(name) {
    const root = stubDb(name);
    root.sessionOpens = 0;
    root.sessionCloses = 0;
    root.openSession = () => {
      root.sessionOpens += 1;
      const s = stubDb(`${name}-session`);
      s.openSession = root.openSession;
      s.close = async () => { root.sessionCloses += 1; };
      (root.sessions ??= []).push(s);
      return s;
    };
    return root;
  }

  // Disjoint directory/shard routing, unconfigured shard failure, and health probe.
  const directory = stubDb("directory");
  const zero = stubDb("shard-0");
  const one = stubDb("shard-1");
  const router = createAuthorityDatabaseRouter({ directory, shards: { "shard-0": zero, "shard-1": one } });
  await router.transaction({ requestId: "directory-read", operation: "placement.resolve" }, async () => "directory");
  await router.transaction({ requestId: "space-write", operation: "message.append", placement: { spaceId: "space-1", shardId: "shard-1", placementEpoch: 3 } }, async () => "shard");
  assert.deepEqual([directory.calls.length, zero.calls.length, one.calls.length, one.calls[0].context.placement.placementEpoch], [1, 0, 1, 3]);
  await assert.rejects(router.transaction({ requestId: "bad", operation: "message.append", placement: { spaceId: "space-1", shardId: "shard-9", placementEpoch: 1 } }, async () => {}),
    /no configured correctness connection/u);
  assert.equal((await router.health({ requestId: "h", operation: "health", placement: { spaceId: "space-1", shardId: "shard-1", placementEpoch: 2 } })).shardId, "shard-1");
  assert.equal(one.calls[1].kind, "health");

  // Session router reuses shard-0 for directory+shard-0 and bounds shard-1.
  const sZero = sessionStub("shard-0");
  const sOne = sessionStub("shard-1");
  const sRouter = createAuthorityDatabaseRouter({ directory: sZero, shards: { "shard-0": sZero, "shard-1": sOne } });
  const scope = sRouter.openSession();
  await scope.transaction({ requestId: "d", operation: "channel.resolve-space" }, async () => undefined);
  await scope.transaction({ requestId: "z", operation: "message.prepare-append", placement: { spaceId: "space-0", shardId: "shard-0", placementEpoch: 1 } }, async () => undefined);
  assert.deepEqual([sZero.sessions[0].calls.length, sOne.sessions[0].calls.length], [2, 0]);
  await scope.transaction({ requestId: "o", operation: "message.append", placement: { spaceId: "space-1", shardId: "shard-1", placementEpoch: 1 } }, async () => undefined);
  assert.equal(sOne.sessions[0].calls.length, 1);
  await scope.close();
  assert.deepEqual([sZero.sessionOpens, sOne.sessionOpens, sZero.sessionCloses, sOne.sessionCloses], [1, 1, 1, 1]);

  // Stale placement rerouted once via directory and fails closed when nothing newer exists.
  const row = (shardId, epoch, state = "active", target = null) => ({
    space_id: "space-1", shard_id: shardId, placement_epoch: epoch, state, target_shard_id: target, plan_class: "shared",
  });
  const staleReq = { requestId: "write-1", operation: "message.append", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } };
  function fencedFleet({ directoryRow, admittedEpoch, hints }) {
    const dir = {
      ...stubDb("directory"), placementHints: hints,
      async transaction(ctx, cb) { dir.calls.push({ kind: "transaction", context: ctx }); return cb({ async query() { return directoryRow ? [directoryRow] : []; } }); },
    };
    const shard = (name) => {
      const f = stubDb(name);
      f.transaction = async (ctx, cb) => {
        f.calls.push({ kind: "transaction", context: ctx });
        if (ctx.placement.placementEpoch !== admittedEpoch || name !== directoryRow?.shard_id) throw new DatabasePlacementStaleError(ctx.placement.spaceId);
        return cb({ async query() { return [{ ok: true }]; } });
      };
      return f;
    };
    const sh0 = shard("shard-0");
    const sh1 = shard("shard-1");
    return { dir, sh0, sh1, router: createAuthorityDatabaseRouter({ directory: dir, shards: { "shard-0": sh0, "shard-1": sh1 } }) };
  }
  const hints = new SpacePlacementHints();
  const fleet = fencedFleet({ directoryRow: row("shard-1", 2), admittedEpoch: 2, hints });
  let runs = 0;
  assert.deepEqual(await fleet.router.transaction(staleReq, (tx) => { runs += 1; return tx.query({ name: "work_v1", text: "SELECT 1", maxRows: 1 }); }), [{ ok: true }]);
  assert.deepEqual([runs, fleet.sh0.calls.length, hints.get("space-1")?.shardId], [1, 1, "shard-1"]);
  assert.deepEqual(fleet.sh1.calls[0].context.placement, { spaceId: "space-1", shardId: "shard-1", placementEpoch: 2 });
  assert.equal(fleet.router.placementHints, hints);
  for (const [directoryRow, expected] of [
    [row("shard-0", 1), /local Space placement fence is stale/u],
    [row("shard-0", 2, "moving", "shard-1"), /Space placement is unavailable/u],
    [undefined, /Space placement is unavailable/u],
  ]) {
    const bad = fencedFleet({ directoryRow, admittedEpoch: 9 });
    await assert.rejects(bad.router.transaction(staleReq, async () => assert.fail("no work")), expected);
    assert.equal(bad.sh0.calls.length + bad.sh1.calls.length, 1);
  }

  // PostgresSpacePlacementDirectory + PostgresChannelSpaceDirectory + WritableSpacePlacements.
  const rec = (rows, cacheMode = "disabled") => recordingDatabase(() => rows, { cacheMode });
  const pSrc = rec([{ space_id: "space-1", shard_id: "shard-0", placement_epoch: "3", state: "active", target_shard_id: null, plan_class: "free" }]);
  assert.deepEqual(await new PostgresSpacePlacementDirectory(pSrc).resolve({ requestId: "p", operation: "space-placement.resolve" }, "space-1"), {
    spaceId: "space-1", shardId: "shard-0", placementEpoch: 3, state: "active", targetShardId: null, planClass: "free",
  });
  assert.equal(pSrc.calls[0].context.placement, undefined);
  assert.equal(pSrc.calls[1].name, "space_placement_resolve_v1");
  await assert.rejects(new PostgresSpacePlacementDirectory(rec([])).resolve({ requestId: "p", operation: "space-placement.resolve" }, "space-1"), /placement is unavailable/u);
  await assert.rejects(new PostgresSpacePlacementDirectory(rec([activePlacementRow("space-1", { placementEpoch: 0, planClass: "free" })])).resolve({ requestId: "p", operation: "space-placement.resolve" }, "space-1"), /placement row is invalid/u);
  assert.throws(() => new PostgresSpacePlacementDirectory(rec([], "cached")), DatabaseContractError);

  // Channel space directory resolve, publishMany, stale publish rejection, resolveWithPlacement, resolveMany.
  const cSrc = rec([{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-1", placement_epoch: "4", entity_version: "9" }]);
  assert.deepEqual(await new PostgresChannelSpaceDirectory(cSrc).resolve({ requestId: "r", operation: "channel.resolve-space" }, "channel-1"), {
    channelId: "channel-1", spaceId: "space-1", shardId: "shard-1", placementEpoch: 4, entityVersion: 9,
  });
  assert.equal(cSrc.calls[1].name, "channel_space_directory_resolve_v2");

  const pubSrc = rec([]);
  pubSrc.transaction = async (ctx, cb) => {
    pubSrc.calls.push({ context: ctx });
    return cb({
      async query(q) {
        pubSrc.calls.push(q);
        return q.name === "channel_space_directory_placement_fence_v1"
          ? [activePlacementRow("space-1", { shardId: "shard-1", placementEpoch: 4, planClass: "paid" })]
          : [];
      },
    });
  };
  await new PostgresChannelSpaceDirectory(pubSrc).publishMany({ requestId: "p", operation: "channel.directory-publish" }, [
    { channelId: "channel-1", spaceId: "space-1", shardId: "shard-1", placementEpoch: 4, entityVersion: 7, state: "active", updatedAt: new Date("2026-08-30T00:00:00.000Z") },
    { channelId: "channel-2", spaceId: "space-1", shardId: "shard-1", placementEpoch: 4, entityVersion: 3, state: "deleted", updatedAt: "2026-08-30T00:00:00.000Z" },
  ]);
  const pubCall = pubSrc.calls.find((c) => c.name === "channel_space_directory_publish_v2");
  assert.deepEqual(JSON.parse(pubCall.values[0]).map((v) => [v.channel_id, v.state, v.updated_at]), [
    ["channel-1", "active", "2026-08-30T00:00:00.000Z"],
    ["channel-2", "deleted", "2026-08-30T00:00:00.000Z"],
  ]);
  assert.match(pubCall.text, /EXCLUDED\.placement_epoch/u);

  const stalePub = rec([activePlacementRow("space-1", { shardId: "shard-2", placementEpoch: 5, planClass: "paid" })]);
  await assert.rejects(new PostgresChannelSpaceDirectory(stalePub).publish({ requestId: "s", operation: "channel.directory-publish" }, {
    channelId: "channel-1", spaceId: "space-1", shardId: "shard-1", placementEpoch: 4, entityVersion: 7, state: "active", updatedAt: "2026-08-30T00:00:00.000Z",
  }), /publication is stale/u);
  assert.equal(stalePub.calls.some((c) => c.name === "channel_space_directory_publish_v2"), false);

  const joinedRow = {
    channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: "2", entity_version: "4",
    placement_space_id: "space-1", placement_shard_id: "shard-1", placement_placement_epoch: "3",
    placement_state: "moving", placement_target_shard_id: "shard-2", placement_plan_class: "free",
  };
  const joinSrc = rec([joinedRow]);
  const rCtx = { requestId: "route-req", operation: "channel.resolve-space" };
  assert.deepEqual(await new PostgresChannelSpaceDirectory(joinSrc).resolveWithPlacement(rCtx, "channel-1"), {
    route: { channelId: "channel-1", spaceId: "space-1", shardId: "shard-0", placementEpoch: 2, entityVersion: 4 },
    placement: { spaceId: "space-1", shardId: "shard-1", placementEpoch: 3, state: "moving", targetShardId: "shard-2", planClass: "free" },
  });
  assert.equal(joinSrc.calls[0].context.statement, "single_read");
  assert.equal(joinSrc.calls[1].name, "channel_space_directory_resolve_placed_v1");
  assert.equal(await new PostgresChannelSpaceDirectory(rec([])).resolveWithPlacement(rCtx, "channel-1"), null);
  assert.equal((await new PostgresChannelSpaceDirectory(rec([{ ...joinedRow, placement_space_id: null }])).resolveWithPlacement(rCtx, "channel-1")).placement, null);
  await assert.rejects(new PostgresChannelSpaceDirectory(rec([{ ...joinedRow, channel_id: "other" }])).resolveWithPlacement(rCtx, "channel-1"), DatabaseContractError);
  await assert.rejects(new PostgresChannelSpaceDirectory(rec([{ ...joinedRow, placement_state: "unknown" }])).resolveWithPlacement(rCtx, "channel-1"), DatabaseContractError);

  const mkRoute = (channelId, spaceId) => ({ channel_id: channelId, space_id: spaceId, shard_id: "shard-0", placement_epoch: "2", entity_version: "1" });
  const manySrc = rec([mkRoute("channel-1", "space-1"), mkRoute("channel-3", "space-2")]);
  const manyDir = new PostgresChannelSpaceDirectory(manySrc);
  assert.deepEqual([...(await manyDir.resolveMany(rCtx, ["channel-1", "channel-2", "channel-3", "channel-1"]))].map(([id, v]) => [id, v.spaceId]),
    [["channel-1", "space-1"], ["channel-3", "space-2"]]);
  assert.deepEqual(manySrc.calls[1].values, [["channel-1", "channel-2", "channel-3"]]);
  assert.deepEqual(await manyDir.resolveMany(rCtx, []), new Map());
  await assert.rejects(new PostgresChannelSpaceDirectory(rec([mkRoute("channel-9", "space-9")])).resolveMany(rCtx, ["channel-1"]), /directory identity differs/u);
  await assert.rejects(manyDir.resolveMany(rCtx, Array.from({ length: 513 }, (_, i) => `channel-${i}`)), /read is too large/u);

  // WritableSpacePlacements + Billing/CreditPack/ChannelCatalog typed domain errors for missing/moving placements.
  const missing = rec([]);
  const moving = rec([{ space_id: "space-1", shard_id: "shard-0", placement_epoch: "3", state: "moving", target_shard_id: "shard-1", plan_class: "free" }]);
  const notFoundErr = new ControlError("space_not_found", 404, "Space not found");
  const unavailErr = new ControlError("space_placement_unavailable", 503, "Space placement is unavailable", true);
  await assert.rejects(new WritableSpacePlacements(missing, () => unavailErr, () => notFoundErr).resolve("req-1", "test.missing", "space-missing"), (err) => err === notFoundErr);
  await assert.rejects(new WritableSpacePlacements(moving, () => unavailErr, () => notFoundErr).resolve("req-2", "test.moving", "space-1"), (err) => err === unavailErr);
  const isBillingSpaceNotFound = (err) => err instanceof BillingControlError && err.code === "space_not_found" && err.status === 404;
  await assert.rejects(new PostgresBillingRepository(missing, "shard-0").readSpaceBilling({ requestId: "req-3", spaceId: "space-missing", actorUserId: "user-1" }), isBillingSpaceNotFound);
  await assert.rejects(new PostgresCreditPackRepository(missing, "shard-0", { credits: { packCredits: 100 } }).create({ requestId: "req-4", commandId: "cmd-4", spaceId: "space-missing", actorUserId: "user-1" }), isBillingSpaceNotFound);
  await assert.rejects(new PostgresChannelCatalogRepository(moving).page({
    requestId: "req-5", spaceId: "space-1", principal: { kind: "user", id: "user-1" }, view: "flat", filter: "all", query: "", limit: 50,
  }), (err) => err instanceof ControlError && err.code === "space_placement_unavailable" && err.status === 503 && err.retryable === true);
});
