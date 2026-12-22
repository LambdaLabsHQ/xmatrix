import assert from "node:assert/strict";
import test from "node:test";

import {
  postgresRetryAfterSeconds,
  postgresTransactionConflict,
  retryablePostgresFailure,
} from "../src/postgres-error-classification.ts";
import { postgresMessageErrorResponse } from "../src/postgres-message-authority.ts";

test("deterministic PostgreSQL SQL and schema defects are non-retryable", async () => {
  for (const code of ["42P18", "42601", "42703", "42P01"]) {
    assert.equal(retryablePostgresFailure(Object.assign(new Error("SQL failed"), { code })), false);
  }
  assert.equal(retryablePostgresFailure(new Error("unknown program failure")), false);
  const response = postgresMessageErrorResponse(
    Object.assign(new Error("could not determine data type of parameter $4"), { code: "42P18" }));
  assert.equal(response.status, 500);
  assert.equal(response.headers.get("retry-after"), null);
});

test("only evidenced PostgreSQL connection, serialization, and timeout failures retry", () => {
  for (const error of [
    Object.assign(new Error("connection reset"), { code: "ECONNRESET" }),
    Object.assign(new Error("connection ended"), { code: "CONNECTION_TERMINATED" }),
    Object.assign(new Error("connection failure"), { code: "08006" }),
    Object.assign(new Error("serialization failure"), { code: "40001" }),
    Object.assign(new Error("deadlock detected"), { code: "40P01" }),
    Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" }),
    Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" }),
  ]) assert.equal(retryablePostgresFailure(error), true);
  assert.equal(retryablePostgresFailure(
    Object.assign(new Error("canceling statement due to user request"), { code: "57014" }),
  ), false);
});

test("pg's exact code-less transport failures retry without masking explicit SQLSTATE", () => {
  for (const message of [
    "Query read timeout",
    "Connection terminated unexpectedly",
    "Connection terminated due to connection timeout",
    "timeout exceeded when trying to connect",
  ]) {
    assert.equal(retryablePostgresFailure(new Error(message)), true);
    for (const code of ["42P18", "42501", "XX000"]) {
      assert.equal(retryablePostgresFailure(Object.assign(new Error(message), { code })), false);
    }
  }
  for (const message of ["Connection terminated", "Egress connection severed outside of Hyperdrive",
    "SQL query timeout defect", "Query read timeout: bad SQL"]) {
    assert.equal(retryablePostgresFailure(new Error(message)), false);
    assert.equal(retryablePostgresFailure(Object.assign(new Error(message), { code: "58000" })), false);
  }
});

test("a lost transaction conflict is told apart from an outage and replays at once", async (t) => {
  t.mock.method(console, "error", () => {});
  for (const [message, code] of [
    ["could not serialize access due to concurrent update", "40001"], ["deadlock detected", "40P01"],
  ]) {
    const conflict = Object.assign(new Error(message), { code });
    assert.equal(postgresTransactionConflict(conflict), true, code);
    const response = postgresMessageErrorResponse(conflict);
    assert.deepEqual([response.status, response.headers.get("retry-after")], [503, "1"], code);
    assert.deepEqual(await response.json(),
      { error: "xMatrix was busy with a conflicting change; try again", code: "transaction_conflict", retryable: true });
  }
  for (const outage of [new Error("Connection terminated unexpectedly"),
    Object.assign(new Error("the database system is starting up"), { code: "57P03" })]) {
    assert.equal(postgresTransactionConflict(outage), false);
    assert.equal(retryablePostgresFailure(outage), true);
  }
});

test("a pg-pool connect timeout answers unavailable", async () => {
  const response = postgresMessageErrorResponse(new Error("timeout exceeded when trying to connect"));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).retryable, true);
});

test("an open shard breaker answers unavailable with its cooldown as Retry-After", async () => {
  const open = Object.assign(new Error("PostgreSQL shard is temporarily unavailable"),
    { code: "database_circuit_open", retryAfterMs: 4_200 });
  assert.equal(retryablePostgresFailure(open), true);
  assert.equal(postgresRetryAfterSeconds(open), 5);
  assert.equal(postgresRetryAfterSeconds(Object.assign(new Error("x"), { retryAfterMs: 120_000 })), 30);
  assert.equal(postgresRetryAfterSeconds(Object.assign(new Error("x"), { code: "ETIMEDOUT" })), 2);
  const unavailable = postgresMessageErrorResponse(open);
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get("retry-after"), "5");
  const internal = postgresMessageErrorResponse(Object.assign(new Error("bad"), { code: "42703" }));
  assert.equal(internal.status, 500);
  assert.equal(internal.headers.get("retry-after"), null, "a defect is not worth retrying");
});

test("a Hyperdrive pool-slot timeout the db client captured is retryable (XMATRIX-HUB-DC)", async () => {
  const { createAuthorityDatabase } = await import("@xmatrix/db");
  const { retryPool } = await import("../../db/test/retry-pool.fixture.mjs");
  const timedOut = () => Object.assign(new Error("Timed out while waiting for an open slot in the pool."), { code: "58000" });
  const fake = retryPool(/single_read/u, [timedOut(), timedOut()]);
  const error = await createAuthorityDatabase({
    connectionString: "postgres://example.invalid/xmatrix", shardId: "shard-pool-slot", poolFactory: fake.factory,
  }).transaction({ requestId: "pool-slot", operation: "read", statement: "single_read" },
    (transaction) => transaction.query({ name: "read_v1", text: "SELECT one", maxRows: 1 })).catch((caught) => caught);
  assert.equal(retryablePostgresFailure(error), true);
  // The same text without the db client's capture is not evidence of an outage.
  assert.equal(retryablePostgresFailure(timedOut()), false);
});

test("Hyperdrive 58000 pool-acquire and connection_refused captured by db client retry as 503", async () => {
  const { createAuthorityDatabase, classifyHyperdriveProviderReason } = await import("@xmatrix/db");
  const { retryPool } = await import("../../db/test/retry-pool.fixture.mjs");
  for (const [message, expectedReason] of [
    ["Failed to acquire a connection from the pool.", "hyperdrive_pool_acquire"],
    ["Server connection attempt failed: connection_refused", "hyperdrive_connection_refused"],
  ]) {
    const mk = () => Object.assign(new Error(message), { code: "58000" });
    const fake = retryPool(/single_read/u, [mk(), mk()]);
    const error = await createAuthorityDatabase({
      connectionString: "postgres://example.invalid/xmatrix", shardId: `shard-${expectedReason}`, poolFactory: fake.factory,
    }).transaction({ requestId: expectedReason, operation: "read", statement: "single_read" },
      (transaction) => transaction.query({ name: "read_v1", text: "SELECT 1", maxRows: 1 })).catch((caught) => caught);
    assert.equal(retryablePostgresFailure(error), true, message);
    assert.equal(classifyHyperdriveProviderReason(error), expectedReason, message);
    const response = postgresMessageErrorResponse(error);
    assert.equal(response.status, 503, message);
  }
});
