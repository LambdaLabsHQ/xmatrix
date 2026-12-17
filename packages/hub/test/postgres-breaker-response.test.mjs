import assert from "node:assert/strict";
import test from "node:test";
import { ConnectivityBreaker, createAuthorityDatabase } from "@xmatrix/db";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { retryPool } from "../../db/test/retry-pool.fixture.mjs";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { requestFailure } from "../src/index-shared.ts";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";

// The message-authority test uses a plain error without the breaker's retryable
// flag. Drive the real shard refusal through the shared HTTP/Sentry boundary.
function fixture(failures = []) {
  const breaker = new ConnectivityBreaker("shard-0", () => 1000);
  for (let i = 0; i < 4; i++) breaker.failure();
  const pool = retryPool(/single_read/u, failures);
  const db = createAuthorityDatabase({ connectionString: "postgres://fixture", shardId: "shard-0",
    connectivityBreaker: breaker, poolFactory: pool.factory });
  return { breaker, pool, read: () => db.transaction({
    requestId: "private-request", operation: "auth.jwks.read", statement: "single_read",
  }, tx => tx.query({ name: "auth_jwks_read_v1", text: "SELECT 1", maxRows: 1 })) };
}

test("shard refusal carries its cooldown and one database fingerprint across HTTP routes (HUB-GJ)", async t => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const { breaker, pool, read } = fixture();
  breaker.failure("08006", "auth.jwks.read", "auth_jwks_read_v1");
  for (const operation of ["GET /api/spaces/:spaceId/pages/:pageId", "POST /api/channels/resolve"]) {
    const error = await read().catch(e => e);
    const response = requestFailure(error, () => ({ operation }));
    assert.deepEqual([response.status, response.body.code, response.body.retryable, response.headers["retry-after"]],
      [503, "postgres_unavailable", true, "5"]);
    await sendErrorReports();
    const event = exceptionEvents(envelopes).at(-1);
    assert.equal(event.tags.operation, "postgres.unavailable");
    assert.deepEqual(event.fingerprint, ["postgres.circuit_open", "shard-0"]);
    assert.ok(sentryEventMetadata({ context: event.extra }).some(line => line.includes("DATABASE_CIRCUIT_OPEN")));
    assert.doesNotMatch(JSON.stringify(event.extra), /private-request|durable_object_failure/u);
  }
  assert.equal(pool.checkouts.length, 0);
});

test("a breaker-gated JWKS retry keeps the first transport exception and the refusal delay (HUB-FS)", async t => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const lost = Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000" });
  const { read, pool } = fixture([lost]);
  const error = await read().catch(e => e);
  assert.equal(error, lost);
  assert.equal(pool.checkouts.length, 1);
  const response = requestFailure(error);
  assert.deepEqual([response.status, response.body.code, response.body.retryable, response.headers["retry-after"]],
    [503, "postgres_unavailable", true, "5"]);
  await sendErrorReports();
  const [event] = exceptionEvents(envelopes);
  assert.equal(event.tags.operation, "postgres.unavailable");
  assert.equal(event.fingerprint, undefined, "keep the transport failure grouped by its own stack");
  const metadata = sentryEventMetadata({ context: event.extra });
  assert.ok(metadata.some(line => line.includes("hyperdrive_egress_severed")));
  assert.ok(metadata.some(line => line.includes("DATABASE_CIRCUIT_OPEN") && line.includes("retryAfterMs=5000")));
});
