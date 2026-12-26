import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { PostgresTraceAccessRepository } from "@xmatrix/db";
import { POSTGRES_READINESS_PATH, registerIndexRoutesPostgresReadiness } from "../src/postgres-readiness.ts";
import { createPostgresAuthorityFleet } from "../src/postgres-authority-fleet.ts";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "../src/postgres-message-database-policy.ts";
import { stablePostgresCacheKey } from "../src/postgres-cache-key.ts";
import { sealMessageAttachments } from "../src/postgres-content-authority.ts";
import { listOwnerWorkspaces, workspaceRepository } from "../src/postgres-workspace-authority.ts";
import { readChannelViewPreference, updateLocalePreference } from "../src/user-preference-postgres-authority.ts";
import { recordingDatabase } from "./support/postgres-database.mjs";

const FRESH_SECRET = "postgres://fresh-user:fresh-password@fresh.invalid/database";
const TWO_SHARD_ENV = {
  RELAY_POSTGRES: { connectionString: FRESH_SECRET },
  RELAY_POSTGRES_SHARD_ID: "shard-0",
  RELAY_POSTGRES_SHARD_1: { connectionString: "postgres://shard-1.invalid/database" },
  RELAY_POSTGRES_SHARD_1_ID: "shard-1",
};

function readinessApp(deps) {
  const app = new Hono();
  registerIndexRoutesPostgresReadiness(app, deps);
  return app;
}

test("PostgreSQL readiness probes cache-disabled shards concurrently, fails closed on missing bindings, and hides credentials", async () => {
  // Single shard readiness with server-owned request ID.
  const created = []; const healthContexts = [];
  const app = readinessApp({
    randomUUID: () => "server-generated-id",
    createDatabase(opts) {
      created.push(opts);
      return { cacheMode: "disabled", async health(ctx) { healthContexts.push(ctx); return { ok: true, latencyMs: 1, shardId: opts.shardId }; } };
    },
  });
  const ok = await app.request(POSTGRES_READINESS_PATH, { headers: { "x-request-id": "caller-controlled-id" } }, { RELAY_POSTGRES: { connectionString: FRESH_SECRET }, RELAY_POSTGRES_SHARD_ID: "shard-0" });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.deepEqual(await ok.json(), { status: "ready", service: "xmatrix-postgres", cacheMode: "disabled" });
  assert.deepEqual(healthContexts, [{ requestId: "postgres-readiness:server-generated-id", operation: "postgres.readiness" }]);

  // Fails closed when binding or shard ID is absent.
  let creates = 0;
  const strict = readinessApp({ createDatabase() { creates += 1; throw new Error("must not run"); } });
  for (const env of [{ RELAY_POSTGRES_SHARD_ID: "shard-0" }, { RELAY_POSTGRES: { connectionString: FRESH_SECRET } }]) {
    const res = await strict.request(POSTGRES_READINESS_PATH, {}, env);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { status: "unavailable", service: "xmatrix-postgres", code: "postgres_unavailable", retryable: true });
  }
  assert.equal(creates, 0);

  // Transient error hides credentials/driver code.
  const transient = readinessApp({
    createDatabase() {
      return { cacheMode: "disabled", async health() { throw Object.assign(new Error(`connection failed for ${FRESH_SECRET}`), { code: "ECONNRESET" }); } };
    },
  });
  const errRes = await transient.request(POSTGRES_READINESS_PATH, {}, { RELAY_POSTGRES: { connectionString: FRESH_SECRET }, RELAY_POSTGRES_SHARD_ID: "shard-0" });
  const errText = await errRes.text();
  assert.equal(errRes.status, 503);
  assert.equal(errText.includes("fresh-password"), false);
  assert.equal(errText.includes("ECONNRESET"), false);

  // Concurrent multi-shard probe + wait for all shards to settle on failure.
  const blockers = [];
  const concurrent = readinessApp({
    createDatabase: (opts) => ({ cacheMode: "disabled", async health() { await new Promise((resolve) => blockers.push({ shardId: opts.shardId, resolve })); } }),
  });
  const pending = concurrent.request(POSTGRES_READINESS_PATH, {}, TWO_SHARD_ENV);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(blockers.map((b) => b.shardId).sort(), ["shard-0", "shard-1"]);
  for (const b of blockers) b.resolve();
  assert.equal((await pending).status, 200);

  const settled = [];
  const partialFail = readinessApp({
    createDatabase: (opts) => ({
      cacheMode: "disabled",
      async health() {
        if (opts.shardId === "shard-0") throw new Error("offline");
        await new Promise((r) => setTimeout(r, 5));
        settled.push(opts.shardId);
      },
    }),
  });
  assert.equal((await partialFail.request(POSTGRES_READINESS_PATH, {}, TWO_SHARD_ENV)).status, 503);
  assert.deepEqual(settled, ["shard-1"]);
});

test("authority fleet routes placed shards, rejects partial/duplicate bindings, and stablePostgresCacheKey normalizes Hyperdrive/direct URLs", async () => {
  const calls = [];
  const fakeDb = (opts, sink) => {
    sink.push(opts);
    return {
      cacheMode: "disabled",
      transaction: async (ctx, cb) => cb({ query: async () => [{ selected: opts.shardId, ctx }] }),
      health: async () => ({ status: "ready", shardId: opts.shardId }),
    };
  };
  const fleet = createPostgresAuthorityFleet({
    RELAY_POSTGRES: { connectionString: "postgres://directory" }, RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_POSTGRES_SHARD_1: { connectionString: "postgres://shard-1" }, RELAY_POSTGRES_SHARD_1_ID: "shard-1",
  }, { applicationName: "fleet-test" }, { createDatabase: (opts) => fakeDb(opts, calls) });
  assert.equal(fleet.defaultShardId, "shard-0");
  assert.deepEqual(fleet.physicalShards.map((s) => s.shardId), ["shard-0", "shard-1"]);
  // Fleet defaults connectTimeoutMs to the 8s Hyperdrive checkout budget so callers omitting it do not fall back to the 3s driver default.
  assert.deepEqual(calls.map((c) => c.connectTimeoutMs), [POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS, POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS]);
  const explicitTimeoutCalls = [];
  createPostgresAuthorityFleet({
    RELAY_POSTGRES: { connectionString: "postgres://directory" }, RELAY_POSTGRES_SHARD_ID: "shard-0",
  }, { applicationName: "fleet-explicit-timeout", connectTimeoutMs: 3_000 }, { createDatabase: (opts) => fakeDb(opts, explicitTimeoutCalls) });
  assert.deepEqual(explicitTimeoutCalls.map((c) => c.connectTimeoutMs), [3_000]);
  const routed = await fleet.database.transaction(
    { requestId: "request-1", operation: "fleet.route", placement: { spaceId: "space-1", shardId: "shard-1", placementEpoch: 2 } },
    (tx) => tx.query({ name: "fleet_route_test_v1", text: "SELECT 1", maxRows: 1 }),
  );
  assert.equal(routed[0].selected, "shard-1");
  assert.throws(() => createPostgresAuthorityFleet({ RELAY_POSTGRES: { connectionString: "postgres://d" }, RELAY_POSTGRES_SHARD_ID: "shard-0", RELAY_POSTGRES_SHARD_1: { connectionString: "postgres://s1" } }, {}, { createDatabase: (o) => fakeDb(o, []) }), /must be configured together/u);
  assert.throws(() => createPostgresAuthorityFleet({ RELAY_POSTGRES: { connectionString: "postgres://d" }, RELAY_POSTGRES_SHARD_ID: "shard-0", RELAY_POSTGRES_SHARD_1: { connectionString: "postgres://dup" }, RELAY_POSTGRES_SHARD_1_ID: "shard-0" }, {}, { createDatabase: (o) => fakeDb(o, []) }), /duplicated/u);

  // stablePostgresCacheKey: Hyperdrive rotating host/password vs shard/db/user isolation vs local/direct URLs.
  const hd1 = { connectionString: "postgresql://app_rw:tok1@3a8f1b2c.hyperdrive.local:5432/postgres", user: "app_rw", database: "postgres", host: "3a8f1b2c.hyperdrive.local", password: "tok1", port: 5432 };
  const hd2 = { connectionString: "postgresql://app_rw:tok2@9d4e7f10.hyperdrive.local:5432/postgres", user: "app_rw", database: "postgres", host: "9d4e7f10.hyperdrive.local", password: "tok2", port: 5432 };
  assert.equal(stablePostgresCacheKey(hd1, "shard-0"), stablePostgresCacheKey(hd2, "shard-0"));
  assert.notEqual(stablePostgresCacheKey(hd1, "shard-0"), stablePostgresCacheKey(hd2, "shard-1"));
  assert.notEqual(stablePostgresCacheKey(hd1), stablePostgresCacheKey({ ...hd1, database: "other_db", connectionString: "postgresql://app_rw:x@abc.hyperdrive.local:5432/other_db" }));
  assert.notEqual(stablePostgresCacheKey(hd1), stablePostgresCacheKey({ ...hd1, user: "readonly", connectionString: "postgresql://readonly:x@abc.hyperdrive.local:5432/postgres" }));
  assert.equal(stablePostgresCacheKey({ connectionString: "postgresql://app_rw:secretA@aa11bb22.hyperdrive.local:5432/prod" }), "hyperdrive||app_rw|/prod");
  assert.equal(stablePostgresCacheKey("postgresql://app_rw:secretB@cc33dd44.hyperdrive.local:5432/prod"), "hyperdrive||app_rw|/prod");
  const localA = stablePostgresCacheKey({ connectionString: "postgresql://postgres:pw1@127.0.0.1:54321/test_a" });
  assert.equal(localA, "direct||127.0.0.1:54321/test_a");
  assert.equal(localA, stablePostgresCacheKey("postgresql://postgres:pw2@127.0.0.1:54321/test_a"));
  assert.notEqual(localA, stablePostgresCacheKey({ connectionString: "postgresql://postgres:pw1@127.0.0.1:54322/test_a" }));
  assert.notEqual(localA, stablePostgresCacheKey({ connectionString: "postgresql://postgres:pw1@127.0.0.1:54321/test_b" }));
});

test("PostgreSQL content, trace-access, workspace, and user-preference authority boundaries", async () => {
  // Content authority fails closed without PG binding.
  await assert.rejects(sealMessageAttachments({}, {}), /PostgreSQL content bindings are unavailable/u);

  // Trace access batch authorizes checks in one query.
  const traceCalls = [];
  const traceDb = recordingDatabase((q) => {
    if (q.name === "trace_access_instance_v2") return [{ owner_user_id: "owner-1", agent_id: "agent-1", channel_id: "channel-1", instance_status: "online", run_status: "running" }];
    if (q.name === "trace_access_authorize_checks_v4") return [{ ordinality: 1, allowed: true }];
    return [];
  }, traceCalls);
  const traceRes = await new PostgresTraceAccessRepository(traceDb).authorizeBatch({ instanceId: "instance-1", checks: [{ userId: "owner-1", channelId: "channel-1" }] });
  assert.deepEqual(traceRes.decisions, [{ userId: "owner-1", channelId: "channel-1", allowed: true }]);
  assert.equal(traceCalls.some((c) => c.name === "trace_access_authorize_checks_v4"), true);

  // Workspace authority filters exact machine_id.
  const wsQueries = [];
  const wsDb = {
    cacheMode: "disabled",
    async transaction(_ctx, cb) {
      return cb({
        async query(q) {
          wsQueries.push(q);
          return q.name === "workspace_list_v3" ? [{ owner_user_id: "user-1", machine_id: "machine-1", canonical_cwd: "/srv/xmatrix", metadata_json: { hostId: "host-1" }, created_at: "2026-09-04T00:00:00.000Z", updated_at: "2026-09-04T00:00:00.000Z" }] : [];
        },
      });
    },
  };
  const workspaces = await listOwnerWorkspaces(workspaceRepository({ RELAY_POSTGRES: { connectionString: "postgres://unused" }, RELAY_POSTGRES_SHARD_ID: "shard-0" }, wsDb), "user-1", "machine-1");
  assert.deepEqual(wsQueries[0].values, ["user-1", "machine-1", null, null, 201]);
  assert.match(wsQueries[0].text, /machine_id = \$2/u);
  assert.equal(workspaces[0]?.machineId, "machine-1");

  // User preference authority fails closed without binding or membership and filters visible pins.
  await assert.rejects(readChannelViewPreference({}, { spaceId: "space-1", userId: "user-1" }), /is unavailable/u);
  const prefEnv = { RELAY_POSTGRES: { connectionString: "postgres://authority.invalid/xmatrix" }, RELAY_POSTGRES_SHARD_ID: "shard-0" };
  const makeSessionDb = (respond) => {
    const s = { opens: 0, closes: 0, cacheMode: "disabled", close: async () => { s.closes += 1; }, openSession: () => { s.opens += 1; return s; }, transaction: async (ctx, cb) => cb({ query: async (q) => respond(q, ctx) }) };
    return s;
  };
  const activePlacement = [{ space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "shared" }];
  const readDb = makeSessionDb((q) => q.name === "space_placement_resolve_v1" ? activePlacement : q.name === "user_space_channel_view_preference_read_v3" ? [{ is_member: true, has_pref: true, follow_up_review_schedule: "daily", pinned_channel_ids_json: ["channel-open", "channel-direct"], version: 3, visible_pinned_channel_ids: ["channel-open"] }] : []);
  assert.deepEqual(await readChannelViewPreference(prefEnv, { spaceId: "space-1", userId: "user-1" }, { database: readDb }), { spaceId: "space-1", followUpReviewSchedule: "daily", pinnedChannelIds: ["channel-open"], version: 3 });
  assert.deepEqual([readDb.opens, readDb.closes], [1, 1]);

  const denyDb = makeSessionDb((q) => q.name === "space_placement_resolve_v1" ? activePlacement : []);
  await assert.rejects(updateLocalePreference(prefEnv, { spaceId: "space-1", userId: "user-1", update: { commandId: "preference-1", at: "2026-08-31T00:00:00.000Z", expectedVersion: 0, displayLocale: "zh-CN" } }, { database: denyDb }), { message: "Space membership required", code: "user_preference_forbidden", status: 403 });
  assert.deepEqual([denyDb.opens, denyDb.closes], [1, 1]);
});
