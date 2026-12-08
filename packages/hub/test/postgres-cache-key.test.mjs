import assert from "node:assert/strict";
import test from "node:test";

import { stablePostgresCacheKey } from "../src/postgres-cache-key.ts";

test("stablePostgresCacheKey keeps Hyperdrive cache keys constant across per-request rotating host and password", () => {
  const req1 = {
    connectionString: "postgresql://app_rw:ephemeral-token-1@3a8f1b2c.hyperdrive.local:5432/postgres",
    user: "app_rw",
    database: "postgres",
    host: "3a8f1b2c.hyperdrive.local",
    password: "ephemeral-token-1",
    port: 5432,
  };
  const req2 = {
    connectionString: "postgresql://app_rw:ephemeral-token-2@9d4e7f10.hyperdrive.local:5432/postgres",
    user: "app_rw",
    database: "postgres",
    host: "9d4e7f10.hyperdrive.local",
    password: "ephemeral-token-2",
    port: 5432,
  };

  assert.equal(
    stablePostgresCacheKey(req1, "shard-0"),
    stablePostgresCacheKey(req2, "shard-0"),
    "Hyperdrive bindings on the same logical database must share one isolate cache bucket",
  );
  assert.notEqual(
    stablePostgresCacheKey(req1, "shard-0"),
    stablePostgresCacheKey(req2, "shard-1"),
    "distinct shard IDs must stay isolated",
  );
  assert.notEqual(
    stablePostgresCacheKey(req1),
    stablePostgresCacheKey({ ...req1, database: "other_db", connectionString: "postgresql://app_rw:x@abc.hyperdrive.local:5432/other_db" }),
    "distinct databases must stay isolated",
  );
  assert.notEqual(
    stablePostgresCacheKey(req1),
    stablePostgresCacheKey({ ...req1, user: "readonly", connectionString: "postgresql://readonly:x@abc.hyperdrive.local:5432/postgres" }),
    "distinct users must stay isolated",
  );
});

test("stablePostgresCacheKey detects Hyperdrive URLs even when only connectionString is passed", () => {
  const a = stablePostgresCacheKey({ connectionString: "postgresql://app_rw:secretA@aa11bb22.hyperdrive.local:5432/prod" });
  const b = stablePostgresCacheKey("postgresql://app_rw:secretB@cc33dd44.hyperdrive.local:5432/prod");
  assert.equal(a, "hyperdrive||app_rw|/prod");
  assert.equal(a, b);
});

test("stablePostgresCacheKey isolates direct and local test PostgreSQL connections by host, port, and database", () => {
  const localA = stablePostgresCacheKey({ connectionString: "postgresql://postgres:pw1@127.0.0.1:54321/test_a" });
  const localB = stablePostgresCacheKey("postgresql://postgres:pw2@127.0.0.1:54321/test_a");
  const localDifferentPort = stablePostgresCacheKey({ connectionString: "postgresql://postgres:pw1@127.0.0.1:54322/test_a" });
  const localDifferentDb = stablePostgresCacheKey({ connectionString: "postgresql://postgres:pw1@127.0.0.1:54321/test_b" });

  assert.equal(localA, "direct||127.0.0.1:54321/test_a");
  assert.equal(localA, localB, "rotating password on the same direct DB endpoint reuses its bucket");
  assert.notEqual(localA, localDifferentPort, "different local test ports must not share isolate caches");
  assert.notEqual(localA, localDifferentDb, "different databases must not share isolate caches");
});
