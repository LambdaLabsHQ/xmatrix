import assert from "node:assert/strict";
import test from "node:test";
import { Pool } from "pg";
import { ConnectivityBreaker, createAuthorityDatabase } from "@xmatrix/db";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { retryPool } from "../../db/test/retry-pool.fixture.mjs";
import { createAuth } from "../src/better-auth.ts";
import { transientFailure } from "../src/error-contract.ts";
import { requestFailure } from "../src/index-shared.ts";
import { postgresRetryAfterSeconds, postgresTransactionConflict, retryablePostgresFailure } from "../src/postgres-error-classification.ts";
import { postgresMessageErrorResponse, postgresMessageSearch } from "../src/postgres-message-authority.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";

async function captureStalledSingleRead(t, { diagnosticRows, errorFactory, operation, query, applicationName }) {
  t.mock.method(console, "warn", () => {});
  const envelopes = captureErrorReports(t);
  let attempts = 0;
  const diagnosticClient = {
    connect: async () => {}, end: async () => {},
    async query() { if (diagnosticRows instanceof Error) throw diagnosticRows; return { rows: diagnosticRows }; },
  };
  const stalledClient = {
    connect: async () => {}, end: async () => {},
    async query() { attempts += 1; await new Promise((r) => setTimeout(r, 550)); throw errorFactory(); },
  };
  const database = createDiagnosticDatabase({
    connectionString: "postgres://fixture", shardId: "shard-0",
    ...(applicationName ? { applicationName } : {}),
    clientFactory: (cfg) => (cfg.application_name === "xmatrix-lock-diagnostic" ? diagnosticClient : stalledClient),
  });
  let failure;
  await assert.rejects(
    database.transaction({ requestId: "private-request", operation, statement: "single_read" }, (tx) => tx.query(query)),
    (err) => { failure = err; return true; },
  );
  assert.equal(attempts, 2);
  transientFailure(failure);
  await sendErrorReports();
  return exceptionEvents(envelopes).at(-1);
}

test("PostgreSQL error classification distinguishes retryable transport/conflict/breaker/pool-slot failures from SQL defects", async (t) => {
  t.mock.method(console, "error", () => {});
  // SQL/schema defects are non-retryable.
  for (const code of ["42P18", "42601", "42703", "42P01"]) {
    assert.equal(retryablePostgresFailure(Object.assign(new Error("SQL failed"), { code })), false);
  }
  assert.equal(retryablePostgresFailure(new Error("unknown program failure")), false);
  const sqlDefectRes = postgresMessageErrorResponse(Object.assign(new Error("could not determine data type of parameter $4"), { code: "42P18" }));
  assert.deepEqual([sqlDefectRes.status, sqlDefectRes.headers.get("retry-after")], [500, null]);

  // Evidenced connection, serialization, and timeout failures retry; user cancel does not.
  for (const [msg, code] of [
    ["connection reset", "ECONNRESET"], ["connection ended", "CONNECTION_TERMINATED"], ["connection failure", "08006"],
    ["serialization failure", "40001"], ["deadlock detected", "40P01"], ["canceling statement due to statement timeout", "57014"], ["canceling statement due to lock timeout", "55P03"],
  ]) {
    assert.equal(retryablePostgresFailure(Object.assign(new Error(msg), { code })), true);
  }
  assert.equal(retryablePostgresFailure(Object.assign(new Error("canceling statement due to user request"), { code: "57014" })), false);

  // Code-less pg transport messages retry unless an explicit SQLSTATE is attached.
  for (const msg of ["Query read timeout", "Connection terminated unexpectedly", "Connection terminated due to connection timeout", "timeout exceeded when trying to connect"]) {
    assert.equal(retryablePostgresFailure(new Error(msg)), true);
    for (const code of ["42P18", "42501", "XX000"]) assert.equal(retryablePostgresFailure(Object.assign(new Error(msg), { code })), false);
  }
  for (const msg of ["Connection terminated", "Egress connection severed outside of Hyperdrive", "SQL query timeout defect", "Query read timeout: bad SQL"]) {
    assert.equal(retryablePostgresFailure(new Error(msg)), false);
    assert.equal(retryablePostgresFailure(Object.assign(new Error(msg), { code: "58000" })), false);
  }

  // Transaction conflicts vs outages + connect timeout + open breaker Retry-After.
  for (const [msg, code] of [["could not serialize access due to concurrent update", "40001"], ["deadlock detected", "40P01"]]) {
    const conflict = Object.assign(new Error(msg), { code });
    assert.equal(postgresTransactionConflict(conflict), true);
    const res = postgresMessageErrorResponse(conflict);
    assert.deepEqual([res.status, res.headers.get("retry-after")], [503, "1"]);
    assert.deepEqual(await res.json(), { error: "xMatrix was busy with a conflicting change; try again", code: "transaction_conflict", retryable: true });
  }
  for (const outage of [new Error("Connection terminated unexpectedly"), Object.assign(new Error("the database system is starting up"), { code: "57P03" })]) {
    assert.equal(postgresTransactionConflict(outage), false);
    assert.equal(retryablePostgresFailure(outage), true);
  }
  const connectRes = postgresMessageErrorResponse(new Error("timeout exceeded when trying to connect"));
  assert.equal(connectRes.status, 503);
  assert.equal((await connectRes.json()).retryable, true);

  const open = Object.assign(new Error("PostgreSQL shard is temporarily unavailable"), { code: "database_circuit_open", retryAfterMs: 4_200 });
  assert.equal(retryablePostgresFailure(open), true);
  assert.equal(postgresRetryAfterSeconds(open), 5);
  assert.equal(postgresRetryAfterSeconds(Object.assign(new Error("x"), { retryAfterMs: 120_000 })), 30);
  assert.equal(postgresRetryAfterSeconds(Object.assign(new Error("x"), { code: "ETIMEDOUT" })), 2);
  const openRes = postgresMessageErrorResponse(open);
  assert.deepEqual([openRes.status, openRes.headers.get("retry-after")], [503, "5"]);

  // Hyperdrive pool-slot timeout captured by db client is retryable; uncaptured text is not.
  const timedOut = () => Object.assign(new Error("Timed out while waiting for an open slot in the pool."), { code: "58000" });
  const fake = retryPool(/single_read/u, [timedOut(), timedOut()]);
  const captured = await createAuthorityDatabase({ connectionString: "postgres://example.invalid/xmatrix", shardId: "shard-pool-slot", poolFactory: fake.factory })
    .transaction({ requestId: "pool-slot", operation: "read", statement: "single_read" }, (tx) => tx.query({ name: "read_v1", text: "SELECT one", maxRows: 1 }))
    .catch((e) => e);
  assert.equal(retryablePostgresFailure(captured), true);
  assert.equal(retryablePostgresFailure(timedOut()), false);
});

test("shard breaker refusals and breaker-gated JWKS retries preserve cooldown, fingerprint, and driver metadata", async (t) => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const makeFixture = (failures = []) => {
    const breaker = new ConnectivityBreaker("shard-0", () => 1000);
    for (let i = 0; i < 4; i += 1) breaker.failure();
    const pool = retryPool(/single_read/u, failures);
    const db = createAuthorityDatabase({ connectionString: "postgres://fixture", shardId: "shard-0", connectivityBreaker: breaker, poolFactory: pool.factory });
    return { breaker, pool, read: () => db.transaction({ requestId: "private-request", operation: "auth.jwks.read", statement: "single_read" }, (tx) => tx.query({ name: "auth_jwks_read_v1", text: "SELECT 1", maxRows: 1 })) };
  };

  // Open breaker across two HTTP routes shares one database fingerprint.
  const openFix = makeFixture();
  openFix.breaker.failure("08006", "auth.jwks.read", "auth_jwks_read_v1");
  for (const operation of ["GET /api/spaces/:spaceId/pages/:pageId", "POST /api/channels/resolve"]) {
    const res = requestFailure(await openFix.read().catch((e) => e), () => ({ operation }));
    assert.deepEqual([res.status, res.body.code, res.body.retryable, res.headers["retry-after"]], [503, "postgres_unavailable", true, "5"]);
    await sendErrorReports();
    const ev = exceptionEvents(envelopes).at(-1);
    assert.deepEqual(ev.fingerprint, ["postgres.circuit_open", "shard-0"]);
    assert.ok(sentryEventMetadata({ context: ev.extra }).some((l) => l.includes("DATABASE_CIRCUIT_OPEN")));
    assert.doesNotMatch(JSON.stringify(ev.extra), /private-request|durable_object_failure/u);
  }
  assert.equal(openFix.pool.checkouts.length, 0);

  // Breaker-gated transport failure keeps first exception stack + cooldown.
  const lost = Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000" });
  const jwksFix = makeFixture([lost]);
  const err = await jwksFix.read().catch((e) => e);
  assert.equal(err, lost);
  assert.equal(jwksFix.pool.checkouts.length, 1);
  const res = requestFailure(err);
  assert.deepEqual([res.status, res.body.code, res.headers["retry-after"]], [503, "postgres_unavailable", "5"]);
  await sendErrorReports();
  const ev = exceptionEvents(envelopes).at(-1);
  assert.equal(ev.fingerprint, undefined);
  const md = sentryEventMetadata({ context: ev.extra });
  assert.ok(md.some((l) => l.includes("hyperdrive_egress_severed")));
  assert.ok(md.some((l) => l.includes("DATABASE_CIRCUIT_OPEN") && l.includes("retryAfterMs=5000")));
});

test("deadlock waits, lock timeouts, search recovery, and diagnostic redaction reach Sentry cleanly", async (t) => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});

  // 1) Deadlock wait graph + sanitization.
  const conflict = Object.assign(new Error("deadlock detected"), {
    code: "40P01",
    detail: "Process 771 waits for ShareLock on transaction 991; blocked by process 772.\nProcess 772 waits for ExclusiveLock on tuple (1,2) of relation 123; blocked by process 771.\nProcess 771: UPDATE data.runs SET metadata_json='private-canary';",
    where: 'while locking tuple (11,12) in relation "runs"',
  });
  const dlDb = createDiagnosticDatabase({ connectionString: "postgres://fixture", shardId: "shard-0", clientFactory: () => ({ connect: async () => {}, end: async () => {}, query: async (i) => { if (typeof i === "object") throw conflict; return { rows: [] }; } }) });
  await assert.rejects(dlDb.transaction({ requestId: "private-request-id", operation: "page.edit" }, (tx) => tx.query({ name: "agent_channel_registered_run_access_v2", text: "SELECT private_canary", maxRows: 1 })), (e) => e === conflict);
  assert.equal(transientFailure(conflict).body.code, "transaction_conflict");
  await sendErrorReports();
  const dlEv = exceptionEvents(envelopes).at(-1);
  const dlMeta = sentryEventMetadata({ context: dlEv.extra });
  assert.ok(dlMeta.includes("PostgreSQL deadlock waits (local process aliases): 1>2:ShareLock:transaction;2>1:ExclusiveLock:tuple"));
  assert.ok(dlMeta.includes("PostgreSQL deadlock relation: runs"));
  assert.doesNotMatch(JSON.stringify(dlEv.extra), /private|771|772|991|UPDATE|SELECT|11,12/u);
  assert.deepEqual(sentryEventMetadata({ context: { postgres_conflict_locks: "private-canary", postgres_conflict_relation: "private-canary" } }), []);

  // 2) Message lock timeout reaches Sentry once with WeakMap evidence and original stack.
  const lockErr = Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03", stack: "Error: canceling statement due to lock timeout\n    at channelLock (index.js:123:4)" });
  const lockDb = createDiagnosticDatabase({ connectionString: "postgres://fixture", shardId: "shard-0", clientFactory: () => ({ connect: async () => {}, end: async () => {}, query: async (i) => { if (typeof i === "object") throw lockErr; return { rows: [] }; } }) });
  await assert.rejects(lockDb.transaction({ requestId: "private-request", operation: "message.append" }, (tx) => tx.query({ name: "channel_lifecycle_lock_runtime_new_work_v1", text: "SELECT private_canary", values: ["private-channel"], maxRows: 1 })), (e) => e === lockErr);
  const lockRes = postgresMessageErrorResponse(lockErr);
  assert.equal(lockRes.status, 503);
  await sendErrorReports();
  const lockEv = exceptionEvents(envelopes).at(-1);
  assert.equal(JSON.parse(lockEv.extra.database_failure_attempts)[0].queryName, "channel_lifecycle_lock_runtime_new_work_v1");
  assert.ok(lockEv.exception.values[0].stacktrace.frames.some((f) => f.function === "channelLock"));
  assert.doesNotMatch(JSON.stringify(lockEv.extra), /private-|SELECT|postgres:\/\//u);

  // 3) Exhausted search recovery reports both attempts & bounded shape; arbitrary diagnostics rejected.
  for (const resumed of [false, true]) {
    let searchQueries = 0; const errors = [];
    const sDb = createDiagnosticDatabase({
      connectionString: "postgres://fixture", shardId: "shard-0",
      clientFactory: () => ({
        connect: async () => {}, end: async () => {},
        async query(input) {
          if (input.text.includes("SELECT space_id, shard_id, placement_epoch, state,")) return { rows: [{ space_id: "private-space", shard_id: "shard-0", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "standard" }] };
          if (resumed && ++searchQueries === 1) return { rows: Array.from({ length: 1000 }, (_, i) => ({ __xmatrix_fence_shard_id: "shard-0", __xmatrix_fence_placement_epoch: 1, __xmatrix_fence_state: "active", __xmatrix_fence_target_shard_id: null, __xmatrix_read_row: true, message_id: `private-message-${i}`, channel_id: "private-channel", timeline_sequence: i + 1, entity_version: 1, search_rank_sequence: `private-rank-${i}`, author_kind: "agent", author_id: "private-author", legacy_body: "not a match", sent_at: "2026-10-26T00:00:00Z" })) };
          const e = Object.assign(new Error("Query read timeout"), { stack: `Error: Query read timeout\n    at messageSearch (index.js:${resumed ? 321 : 123}:4)` });
          errors.push(e);
          throw e;
        },
      }),
    });
    let failure;
    await assert.rejects(postgresMessageSearch({}, { spaceId: "private-space", query: "private-query", principal: { kind: "user", id: "private-principal" }, channelId: "private-channel", from: resumed ? { kind: "agent", name: "private-agent" } : { kind: "user", userId: "private-user" }, ...(resumed ? { resumeToken: "private-cursor" } : {}) }, { database: sDb }), (e) => { failure = e; return true; });
    assert.equal(failure, errors[1]);
    assert.deepEqual(transientFailure(failure).headers["retry-after"], "2");
    await sendErrorReports();
    const ev = exceptionEvents(envelopes).at(-1);
    assert.deepEqual(JSON.parse(ev.extra.message_search_failure), { channelFiltered: true, authorFilter: resumed ? "agent" : "user", resumed, cursorPresent: resumed, scanned: resumed ? 1000 : 0, requested: 1000 });
    assert.doesNotMatch(JSON.stringify(ev.extra), /private-|SELECT|postgres:\/\//u);
  }

  const valid = { channelFiltered: false, authorFilter: "none", resumed: false, cursorPresent: false, scanned: 0, requested: 1000 };
  for (const val of [null, "{", JSON.stringify(null), JSON.stringify({ ...valid, query: "x" }), JSON.stringify({ ...valid, scanned: -1 }), JSON.stringify({ ...valid, requested: 1001 }), JSON.stringify({ ...valid, authorFilter: "x" }), JSON.stringify({ ...valid, resumed: "x" })]) {
    assert.deepEqual(sentryEventMetadata({ context: { message_search_failure: val } }), []);
  }
});

test("stalled single-read wait diagnostics survive truncation and distinguish missing/active/capacity waiters", async (t) => {
  const noBlockers = await captureStalledSingleRead(t, {
    diagnosticRows: [], operation: "channel-catalog.page", query: { name: "channel_catalog_counts_v15", text: "SELECT 1", maxRows: 1 },
    errorFactory: () => Object.assign(new Error("Query read timeout"), { stack: "Error: Query read timeout\n    at catalogCounts (index.js:425:22)" }),
  });
  assert.deepEqual(JSON.parse(noBlockers.extra.database_failure_attempts).map((i) => i.queryWait), [{ status: "missing", blockers: [] }, { status: "missing", blockers: [] }]);

  const truncatedEv = await captureStalledSingleRead(t, {
    diagnosticRows: [{ waiter: { state: "active", wait: "IO", owner: "op:auth.jwks.read", ageMs: 512, queryAgeMs: 512, stateAgeMs: 512 }, blocker: null }],
    applicationName: "xmatrix-hub-auth", operation: "auth.jwks.read",
    query: { name: "auth_jwks_read_v1", text: "SELECT id, public_key FROM control.auth_jwks WHERE id = $1 LIMIT 1", values: ["private-kid"], maxRows: 1 },
    errorFactory: () => Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000", stack: "Error: Egress connection severed outside of Hyperdrive\n    at loadBetterAuthPublicKey (index.js:437:22)" }),
  });
  for (const k of ["database_failure_1", "database_failure_2", "database_read_wait_1", "database_read_wait_2"]) {
    assert.ok(truncatedEv.extra[k].length < 512);
  }
  const md = sentryEventMetadata({ context: { ...truncatedEv.extra, database_failure_attempts: `${truncatedEv.extra.database_failure_attempts.slice(0, 512)}…` } });
  assert.equal(md.filter((l) => l.startsWith("Database failure ")).length, 2);
  assert.equal(md.filter((l) => l.startsWith("Database read wait ")).length, 2);
  assert.ok(md.some((l) => l.includes("hyperdrive_egress_severed")));
  assert.ok(md.some((l) => l.includes("waiter=op:auth.jwks.read/active/IO")));

  const capEv = await captureStalledSingleRead(t, {
    operation: "channel.resolve-space", query: { name: "channel_space_directory_resolve_placed_v1", text: "SELECT 1", maxRows: 1 },
    diagnosticRows: Object.assign(new Error("private diagnostic detail"), { code: "53300" }),
    errorFactory: () => Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000" }),
  });
  assert.equal(sentryEventMetadata({ context: capEv.extra }).filter((l) => /^Database read wait [12]: capacity$/u.test(l)).length, 2);
  assert.doesNotMatch(JSON.stringify(capEv.extra), /private|xmatrix-read/u);
});

test("Better Auth /get-session converts exhausted Hyperdrive egress outages into retryable 503 with structured DB evidence instead of console.error (HUB-FT)", async (t) => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const errMock = t.mock.method(console, "error", () => {});

  const makeEnv = (shardId) => ({
    AUTH_AUTHORITY: "postgres",
    RELAY_POSTGRES: { connectionString: "postgres://fixture@127.0.0.1:1/xmatrix" },
    RELAY_POSTGRES_SHARD_ID: shardId,
    BETTER_AUTH_SECRET: "isolated-hub-ft-test-secret-not-production",
    APP_URL: "https://app.hubft.test",
    HUB_URL: "https://hub.hubft.test",
  });

  // 1) Exhausted Hyperdrive egress sever on Better Auth findSession -> 503 + structured Sentry event, zero console.error.
  let queryCalls = 0;
  t.mock.method(Pool.prototype, "connect", async function () {
    return {
      async query() {
        queryCalls += 1;
        throw Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000" });
      },
      release() {},
    };
  });
  t.mock.method(Pool.prototype, "end", async function () {});

  const env = makeEnv("shard-hub-ft-outage");
  const auth = createAuth(env);
  const res = await auth.handler(new Request("https://hub.hubft.test/api/auth/get-session", {
    headers: { authorization: "Bearer synthetic-session-token" },
  }));
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("retry-after"), "2");
  assert.deepEqual(await res.json(), {
    error: "xMatrix is briefly unavailable; try again",
    code: "postgres_unavailable",
    retryable: true,
  });
  assert.equal(queryCalls, 2);
  assert.equal(errMock.mock.callCount(), 0);
  await sendErrorReports();
  const ev = exceptionEvents(envelopes).at(-1);
  assert.equal(ev.tags.operation, "postgres.unavailable");
  const md = sentryEventMetadata({ context: ev.extra });
  assert.equal(md.filter((l) => l.startsWith("Database failure ")).length, 2);
  assert.ok(md.some((l) => l.includes("auth.adapter.read") && l.includes("CONNECTION_TERMINATED")));
  assert.ok(md.some((l) => l.includes("hyperdrive_egress_severed")));

  // 2) Non-retryable SQL defect (42P01) is NOT masked as a 503 outage.
  t.mock.restoreAll();
  t.mock.method(console, "warn", () => {});
  const defectErrMock = t.mock.method(console, "error", () => {});
  t.mock.method(Pool.prototype, "connect", async function () {
    return {
      async query() { throw Object.assign(new Error('relation "control.auth_sessions" does not exist'), { code: "42P01" }); },
      release() {},
    };
  });
  t.mock.method(Pool.prototype, "end", async function () {});

  const defectRes = await createAuth(makeEnv("shard-hub-ft-defect")).handler(new Request("https://hub.hubft.test/api/auth/get-session", {
    headers: { authorization: "Bearer synthetic-session-token" },
  }));
  assert.equal(defectRes.status, 500);
  assert.ok(defectErrMock.mock.callCount() >= 1);
});
