import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { exportJWK, generateKeyPair } from "jose";

import {
  ConnectivityBreaker,
  DatabaseCircuitOpenError,
  databaseFailureEvidence,
} from "@xmatrix/db";
import { ATTEMPT_WINDOW_MS, chargeAttempt } from "../src/auth-attempt-limit.ts";
import { retryablePostgresFailure } from "../src/postgres-error-classification.ts";
import {
  AUTH_POSTGRES_TYPES,
  authAuthority,
  authDirectoryAdminUsers,
  createAuthPostgresPool,
  parseAuthPostgresInt8,
  requireAuthD1,
  retryAuthAdapterReads,
  withAuthPostgresPool,
} from "../src/auth-authority.ts";
import { resolveAuthCookieDomain, resolveAuthCookiePrefix } from "../src/auth-cookie-domain.ts";
import { getBetterAuthPublicKey } from "../src/auth-jwks-cache.ts";
import { countAuthMetricsIn, logAuthMetric, logBetterAuthHandlerMetrics } from "../src/auth-observability.ts";
import { passwordResetEmail } from "../src/auth-password-policy.ts";
import { AUTH_POSTGRES_MODELS } from "../src/auth-postgres-models.ts";
import { isTransientBetterAuthStatus, normalizeBetterAuthRouteStatus } from "../src/better-auth-error-policy.ts";
import { runBetterAuthHandlerWithObservedHookFailure } from "../src/better-auth-request-lifecycle.ts";
import {
  boundedRedemptionExpiry,
  DEVICE_AUTH_PRUNE_INTERVAL_MS,
  DeviceAuthRedemptionCoordinator,
  shouldPruneDeviceAuth,
} from "../src/device-auth-redemption.ts";
import { secondFactorPage } from "../src/two-factor.ts";
import { forAll } from "./support/property.mjs";

const D1_MIGRATIONS = [
  "0001_better_auth_schema.sql",
  "0002_signup_invites.sql",
  "0003_human_profile.sql",
  "0004_auth_postgres_shadow_outbox.sql",
  "0005_auth_authority_write_fence.sql",
].map((name) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8"));

test("Auth authority selection, admin user summaries, PostgreSQL models/int8/pool lifecycle", async () => {
  assert.equal(authAuthority({}), "d1");
  assert.equal(authAuthority({ AUTH_AUTHORITY: "d1" }), "d1");
  const dummyD1 = {};
  assert.equal(requireAuthD1({ AUTH_DB: dummyD1 }), dummyD1);
  assert.throws(() => authAuthority({ AUTH_AUTHORITY: "dual" }), /must be d1 or postgres/u);
  assert.throws(() => requireAuthD1({ AUTH_AUTHORITY: "postgres", AUTH_DB: {} }), /D1 Auth authority is unavailable/u);

  const rows = [
    { id: "user-1", name: "One", handle: "one", email: "one@example.com", email_verified: 1, created_at: "2026-09-01T00:00:00.000Z", profile_completed_at: "2026-09-02T00:00:00.000Z", session_count: 3, active_sessions: 1, last_session_at: "2026-09-17T11:00:00.000Z", providers: "github,credential" },
    { id: "user-2", name: "Two", handle: null, email: "two@example.com", email_verified: 0, created_at: "2026-08-01T00:00:00.000Z", profile_completed_at: null, session_count: 0, active_sessions: 0, last_session_at: null, providers: null },
  ];
  const adminDb = { prepare: (sql) => sql.includes("COUNT(*) AS") ? { first: async () => ({ count: rows.length }) } : { bind: () => ({ all: async () => ({ results: rows }) }) } };
  const adminRes = await authDirectoryAdminUsers({ AUTH_DB: adminDb }, "2026-09-17T12:00:00.000Z", 10);
  assert.deepEqual(adminRes.users[0].providers, ["github", "credential"]);
  assert.deepEqual(adminRes.access, { registeredUsers: 2, emailVerifiedUsers: 1, completedProfiles: 1, activeUsersLast24h: 1, activeUsersLast7d: 1, activeUsersLast30d: 1 });

  assert.equal(parseAuthPostgresInt8("7"), 7);
  assert.equal(AUTH_POSTGRES_TYPES.getTypeParser(20, "text")("7"), 7);
  assert.throws(() => parseAuthPostgresInt8("9007199254740992"), /safe range/u);

  const pool = createAuthPostgresPool({ AUTH_AUTHORITY: "postgres", RELAY_POSTGRES: { connectionString: "postgres://auth@127.0.0.1:1/xmatrix" }, RELAY_POSTGRES_SHARD_ID: "shard-0" });
  try {
    assert.equal(pool.options.options, undefined);
    assert.equal(JSON.stringify(pool.options).includes("search_path"), false);
  } finally { await pool.end(); }

  const created = [], closed = [];
  const factory = () => { const p = { end: async () => void closed.push(p) }; created.push(p); return p; };
  assert.notEqual(await withAuthPostgresPool({}, async (p) => p, factory), await withAuthPostgresPool({}, async (p) => p, factory));
  assert.deepEqual(closed, created);
  let errCloses = 0;
  await assert.rejects(withAuthPostgresPool({}, async () => { throw new Error("handler failed"); }, () => ({ end: async () => { errCloses += 1; } })), /handler failed/u);
  assert.equal(errCloses, 1);

  assert.deepEqual(Object.keys(AUTH_POSTGRES_MODELS), ["user", "session", "account", "verification", "jwks"]);
  assert.deepEqual(Object.values(AUTH_POSTGRES_MODELS).map((m) => m.modelName),
    ["control.auth_users", "control.auth_sessions", "control.auth_accounts", "control.auth_verifications", "control.auth_jwks"]);
  assert.deepEqual([
    AUTH_POSTGRES_MODELS.user.fields.emailVerified,
    AUTH_POSTGRES_MODELS.user.additionalFields.profileVersion,
    AUTH_POSTGRES_MODELS.session.fields.userId,
    AUTH_POSTGRES_MODELS.account.fields.refreshTokenExpiresAt,
    AUTH_POSTGRES_MODELS.verification.fields.expiresAt,
    AUTH_POSTGRES_MODELS.jwks.fields.privateKey,
  ], ["email_verified", "profile_version", "user_id", "refresh_token_expires_at", "expires_at", "private_key"]);
});

test("retryAuthAdapterReads recovers one lost SELECT/53300/slot timeout, never retries writes or answered errors, and preserves callbacks", async () => {
  const adapterPool = (outcomes) => {
    const connections = [];
    return retryAuthAdapterReads({
      connections,
      async connect() {
        const idx = connections.length;
        const outcome = outcomes[idx];
        const client = {
          queries: [], releases: [],
          async query(input, ...rest) {
            client.queries.push(typeof input === "string" ? input : input.text);
            const cb = rest.find((v) => typeof v === "function");
            if (cb) { cb(undefined, { rows: [], rowCount: 0 }); return undefined; }
            if (outcome instanceof Error) { outcomes[idx] = undefined; throw outcome; }
            return typeof outcome === "function" ? outcome(input, ...rest) : { rows: [], rowCount: 0 };
          },
          release(destroy) { client.releases.push(destroy); },
        };
        connections.push(client);
        return client;
      },
    });
  };

  for (const [firstErr, queryInput] of [
    [new Error("Query read timeout"), ['select "id" from "session" where "token"=$1', ["t"]]],
    [new Error("Timed out while waiting for an open slot in the pool."), [{ text: 'select "id" from "user" where "id"=$1', values: ["u"] }]],
    [Object.assign(new Error("remaining connection slots are reserved"), { code: "53300" }), ['select "id" from "session" where "token"=$1', ["t"]]],
  ]) {
    const p = adapterPool([firstErr, () => ({ rows: [{ id: "ok" }], rowCount: 1 })]);
    const res = await (await p.connect()).query(...queryInput);
    assert.deepEqual(res.rows, [{ id: "ok" }]);
    assert.equal(p.connections.length, 2);
    assert.notEqual(p.connections[1].releases[0], true);
  }

  // Writes and answered DB errors (57014) are never replayed.
  for (const [err, sql] of [
    [new Error("Query read timeout"), 'insert into "session" ("id") values ($1)'],
    [Object.assign(new Error("statement timeout"), { code: "57014" }), 'select "id" from "session"'],
  ]) {
    const p = adapterPool([err]);
    await assert.rejects((await p.connect()).query(sql, ["s"]), (c) => c === err);
    assert.equal(p.connections.length, 1);
  }

  // Broken replay checkout is destroyed, and reused clients share one replay then discard both.
  const broken = adapterPool([new Error("Query read timeout"), Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000" })]);
  await assert.rejects((await broken.connect()).query('select "id" from "session"'), /Egress connection severed/u);
  assert.deepEqual(broken.connections[1].releases, [true]);

  const releases = [];
  const clients = [0, 1].map((id) => ({ async query() { throw Object.assign(new Error("lost"), { code: "08006" }); }, release(d) { releases.push([id, d]); } }));
  const seq = [0, 1, 0, 1];
  let n = 0;
  const reused = retryAuthAdapterReads({ async connect() { if (n >= seq.length) throw new Error("nested"); return clients[seq[n++]]; } });
  (await reused.connect()).release();
  (await reused.connect()).release();
  const caller = await reused.connect();
  await assert.rejects(caller.query("select 1"), { code: "08006" });
  caller.release();
  assert.deepEqual(releases, [[0, undefined], [1, undefined], [1, true], [0, true]]);

  // Callback query keeps original behaviour.
  const cbClient = await adapterPool([]).connect();
  assert.equal(await new Promise((res, rej) => cbClient.query('select "id" from "session"', [], (e) => e ? rej(e) : res("cb"))), "cb");

  // Checkout failures recover once, exhausted SELECTs record structured evidence,
  // and the shared shard ConnectivityBreaker fails fast / preserves cooldown (HUB-FT).
  let connectAttempts = 0;
  const connectRecovered = retryAuthAdapterReads({
    async connect() {
      connectAttempts += 1;
      if (connectAttempts === 1) throw Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000" });
      return { async query() { return { rows: [{ id: "ok" }], rowCount: 1 }; }, release() {} };
    },
  }, { shardId: "shard-0" });
  const recoveredClient = await connectRecovered.connect();
  assert.deepEqual((await recoveredClient.query('select "id" from "session"')).rows, [{ id: "ok" }]);
  assert.equal(connectAttempts, 2);

  const e1 = Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000" });
  const e2 = Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000" });
  const evidenced = adapterPool([e1, e2]);
  const failed = await (await evidenced.connect()).query('select "id" from "session"').catch((e) => e);
  assert.equal(failed, e2);
  assert.equal(retryablePostgresFailure(failed), true);
  assert.deepEqual(
    databaseFailureEvidence(failed).map((item) => [item.operation, item.shardId, item.statement, item.phase, item.queryName, item.code, item.driverReason]),
    [
      ["auth.adapter.read", "shard-0", "single_read", "sql", "auth_adapter_read_v1", "CONNECTION_TERMINATED", "hyperdrive_egress_severed"],
      ["auth.adapter.read", "shard-0", "single_read", "sql", "auth_adapter_read_v1", "CONNECTION_TERMINATED", "hyperdrive_egress_severed"],
    ],
  );

  // Breaker already open fails fast before connecting.
  const openBreaker = new ConnectivityBreaker("shard-0", () => 1_000);
  for (let i = 0; i < 5; i += 1) openBreaker.failure("08006", "auth.adapter.read", "auth_adapter_read_v1");
  let openConnects = 0;
  const gatedOpen = retryAuthAdapterReads({ async connect() { openConnects += 1; throw new Error("should not connect"); } }, { shardId: "shard-0", connectivityBreaker: openBreaker });
  const openErr = await gatedOpen.connect().catch((e) => e);
  assert.ok(openErr instanceof DatabaseCircuitOpenError);
  assert.equal(openConnects, 0);
  assert.equal(databaseFailureEvidence(openErr)[0]?.code, "DATABASE_CIRCUIT_OPEN");

  // Attempt 1 trips breaker -> attempt 2 refused fast, preserving first error + cooldown.
  const trippingBreaker = new ConnectivityBreaker("shard-0", () => 1_000);
  for (let i = 0; i < 4; i += 1) trippingBreaker.failure("08006", "auth.adapter.read", "auth_adapter_read_v1");
  const tripErr = Object.assign(new Error("Egress connection severed outside of Hyperdrive"), { code: "58000" });
  let tripConnects = 0;
  const gatedTrip = retryAuthAdapterReads({
    async connect() {
      tripConnects += 1;
      return { async query() { throw tripErr; }, release() {} };
    },
  }, { shardId: "shard-0", connectivityBreaker: trippingBreaker });
  const tripCaught = await (await gatedTrip.connect()).query('select "id" from "session"').catch((e) => e);
  assert.equal(tripCaught, tripErr);
  assert.equal(tripConnects, 1);
  assert.deepEqual(databaseFailureEvidence(tripCaught).map((i) => i.code), ["CONNECTION_TERMINATED", "DATABASE_CIRCUIT_OPEN"]);
});

test("D1 auth shadow outbox captures all 8 tables and write fence blocks insert/update/delete after cutover", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const sql of D1_MIGRATIONS) db.exec(sql);
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'auth_postgres_shadow_%'").all().length, 24);
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'auth_fence_%'").all().length, 24);

  const now = new Date().toISOString();
  const contracts = [
    ["user", 'INSERT INTO "user" ("id","name","email","emailVerified","createdAt","updatedAt") VALUES (?,?,?,1,?,?)', ["u1", "F", "f@e.com", now, now], ["u2", "B", "b@e.com", now, now], 'UPDATE "user" SET "name"=? WHERE "id"=?', ["X", "u1"], 'DELETE FROM "user" WHERE "id"=?', ["u1"]],
    ["session", 'INSERT INTO "session" ("id","expiresAt","token","createdAt","updatedAt","userId") VALUES (?,?,?,?,?,?)', ["s1", now, "t1", now, now, "u1"], ["s2", now, "t2", now, now, "u1"], 'UPDATE "session" SET "userAgent"=? WHERE "id"=?', ["x", "s1"], 'DELETE FROM "session" WHERE "id"=?', ["s1"]],
    ["account", 'INSERT INTO "account" ("id","accountId","providerId","userId","createdAt","updatedAt") VALUES (?,?,?,?,?,?)', ["a1", "aid1", "test", "u1", now, now], ["a2", "aid2", "test", "u1", now, now], 'UPDATE "account" SET "scope"=? WHERE "id"=?', ["x", "a1"], 'DELETE FROM "account" WHERE "id"=?', ["a1"]],
    ["verification", 'INSERT INTO "verification" ("id","identifier","value","expiresAt","createdAt","updatedAt") VALUES (?,?,?,?,?,?)', ["v1", "f@e.com", "otp", now, now, now], ["v2", "b@e.com", "otp", now, now, now], 'UPDATE "verification" SET "value"=? WHERE "id"=?', ["x", "v1"], 'DELETE FROM "verification" WHERE "id"=?', ["v1"]],
    ["jwks", 'INSERT INTO "jwks" ("id","publicKey","privateKey","createdAt") VALUES (?,?,?,?)', ["j1", "pub", "priv", now], ["j2", "pub", "priv", now], 'UPDATE "jwks" SET "publicKey"=? WHERE "id"=?', ["x", "j1"], 'DELETE FROM "jwks" WHERE "id"=?', ["j1"]],
    ["signup_invite_code", 'INSERT INTO "signup_invite_code" ("code","createdAt") VALUES (?,?)', ["c1", now], ["c2", now], 'UPDATE "signup_invite_code" SET "note"=? WHERE "code"=?', ["x", "c1"], 'DELETE FROM "signup_invite_code" WHERE "code"=?', ["c1"]],
    ["signup_invite_claim", 'INSERT INTO "signup_invite_claim" ("email","code","claimedAt","expiresAt") VALUES (?,?,?,?)', ["f@e.com", "c1", now, now], ["b@e.com", "c1", now, now], 'UPDATE "signup_invite_claim" SET "consumedAt"=? WHERE "email"=?', [now, "f@e.com"], 'DELETE FROM "signup_invite_claim" WHERE "email"=?', ["f@e.com"]],
    ["retired_human_handle", 'INSERT INTO "retired_human_handle" ("handle","userId","retiredAt") VALUES (?,?,?)', ["h1", "u1", now], ["h2", "u1", now], 'UPDATE "retired_human_handle" SET "retiredAt"=? WHERE "handle"=?', ["later", "h1"], 'DELETE FROM "retired_human_handle" WHERE "handle"=?', ["h1"]],
  ];
  for (const [, ins, seedArgs] of contracts) db.prepare(ins).run(...seedArgs);
  const events = db.prepare('SELECT "sourceTable","operation" FROM "auth_postgres_shadow_events" ORDER BY "eventSeq"').all();
  assert.deepEqual(events.map((r) => r.sourceTable), contracts.map((c) => c[0]));
  assert.equal(events.every((r) => r.operation === "upsert"), true);

  db.exec('DELETE FROM "auth_postgres_shadow_events"');
  db.exec(`UPDATE "user" SET "name"='Upd' WHERE "id"='u1'; UPDATE "verification" SET "id"='v1b' WHERE "id"='v1'; UPDATE "verification" SET "id"='v1' WHERE "id"='v1b';`);
  const changes = db.prepare('SELECT "sourceTable","sourceKey","operation" FROM "auth_postgres_shadow_events" ORDER BY "eventSeq"').all();
  assert.deepEqual(changes.slice(0, 3).map((r) => [r.sourceTable, r.sourceKey, r.operation]),
    [["user", "u1", "upsert"], ["verification", "v1", "delete"], ["verification", "v1b", "upsert"]]);

  db.prepare(`UPDATE "auth_authority_control" SET "phase"='fenced',"fencedAt"=?,"appRevision"=? WHERE "domain"='auth' AND "phase"='shadow'`).run(now, "a".repeat(40));
  for (const [table, ins, , blockedIns, upd, updArgs, del, delArgs] of contracts) {
    for (const [sql, args] of [[ins, blockedIns], [upd, updArgs], [del, delArgs]]) {
      assert.throws(() => db.prepare(sql).run(...args), /auth_source_fenced/u, `${table}`);
    }
  }
});

test("JWKS cache isolates bindings, avoids coalescing unsettled reads, and skips missing/failed/malformed keys", async () => {
  const jwk = async () => JSON.stringify(await exportJWK((await generateKeyPair("ES256")).publicKey));
  const d1 = (publicKey, { failFirst = false, missingFirst = false } = {}) => {
    let reads = 0;
    const database = {
      prepare: (sql) => (assert.equal(sql, 'SELECT "id", "publicKey" FROM "jwks" WHERE "id" = ?'), {
        bind: (kid) => ({ first: async () => { reads += 1; if (failFirst && reads === 1) throw new Error("temporary D1 failure"); if (missingFirst && reads === 1) return null; return { id: kid, publicKey }; } }),
      }),
    };
    return { env: { AUTH_DB: database }, reads: () => reads };
  };

  const s1 = d1(await jwk());
  const k1 = await getBetterAuthPublicKey(s1.env, "key-1");
  assert.equal(await getBetterAuthPublicKey(s1.env, "key-1"), k1);
  assert.equal(s1.reads(), 1);

  const sConc = d1(await jwk());
  await Promise.all([0, 1, 2].map(() => getBetterAuthPublicKey(sConc.env, "key-2")));
  assert.equal(sConc.reads(), 3);
  assert.ok(await getBetterAuthPublicKey(sConc.env, "key-2"));
  assert.equal(sConc.reads(), 3);

  const s2 = d1(await jwk());
  assert.notEqual(await getBetterAuthPublicKey(s1.env, "shared"), await getBetterAuthPublicKey(s2.env, "shared"));

  const sMiss = d1(await jwk(), { missingFirst: true });
  assert.equal(await getBetterAuthPublicKey(sMiss.env, "ev"), null);
  assert.ok(await getBetterAuthPublicKey(sMiss.env, "ev"));
  assert.equal(sMiss.reads(), 2);

  const sFail = d1(await jwk(), { failFirst: true });
  await assert.rejects(getBetterAuthPublicKey(sFail.env, "ev"), /temporary D1 failure/u);
  assert.ok(await getBetterAuthPublicKey(sFail.env, "ev"));

  const sBad = d1("not-json");
  await assert.rejects(getBetterAuthPublicKey(sBad.env, "bad"), SyntaxError);
  await assert.rejects(getBetterAuthPublicKey(sBad.env, "bad"), SyntaxError);
  assert.equal(sBad.reads(), 2);

  // Stale-on-outage grace (HUB-FS): serves cached key during transient PG outage,
  // backs off 15s, refreshes on recovery, evicts immediately on null, and fails closed
  // on non-retryable errors or after 60m grace expires.
  let now = 1_000_000;
  let mode = "ok";
  let graceReads = 0;
  const keyA = await jwk();
  const keyB = await jwk();
  const graceEnv = {
    AUTH_DB: {
      prepare: () => ({
        bind: (kid) => ({
          first: async () => {
            graceReads += 1;
            if (mode === "outage") throw Object.assign(new Error("connection failure"), { code: "08006" });
            if (mode === "sql_defect") throw Object.assign(new Error("relation missing"), { code: "42P01" });
            if (mode === "missing") return null;
            return { id: kid, publicKey: mode === "rotated" ? keyB : keyA };
          },
        }),
      }),
    },
  };
  const originalWarn = console.warn;
  const warns = [];
  console.warn = (...args) => warns.push(args);
  try {
    const initial = await getBetterAuthPublicKey(graceEnv, "kid-grace", { now: () => now });
    assert.ok(initial);
    assert.equal(graceReads, 1);

    // After 5m TTL expires, transient outage serves cached key and backs off for 15s.
    now += 5 * 60_000 + 1;
    mode = "outage";
    assert.equal(await getBetterAuthPublicKey(graceEnv, "kid-grace", { now: () => now }), initial);
    assert.equal(graceReads, 2);
    assert.equal(warns.length, 1);

    now += 10_000;
    assert.equal(await getBetterAuthPublicKey(graceEnv, "kid-grace", { now: () => now }), initial);
    assert.equal(graceReads, 2);

    // After 15s backoff, DB recovery refreshes the key cleanly.
    now += 6_000;
    mode = "rotated";
    const refreshed = await getBetterAuthPublicKey(graceEnv, "kid-grace", { now: () => now });
    assert.ok(refreshed && refreshed !== initial);
    assert.equal(graceReads, 3);

    // Non-retryable SQL defect propagates fail-closed even within stale grace.
    now += 5 * 60_000 + 1;
    mode = "sql_defect";
    await assert.rejects(getBetterAuthPublicKey(graceEnv, "kid-grace", { now: () => now }), { code: "42P01" });

    // Answered null evicts stale key immediately (rotation/revocation).
    mode = "missing";
    assert.equal(await getBetterAuthPublicKey(graceEnv, "kid-grace", { now: () => now }), null);
    mode = "outage";
    await assert.rejects(getBetterAuthPublicKey(graceEnv, "kid-grace", { now: () => now }), { code: "08006" });

    // Past 60m stale grace, transient outage fails closed.
    mode = "ok";
    assert.ok(await getBetterAuthPublicKey(graceEnv, "kid-grace", { now: () => now }));
    now += 60 * 60_000 + 1;
    mode = "outage";
    await assert.rejects(getBetterAuthPublicKey(graceEnv, "kid-grace", { now: () => now }), { code: "08006" });
  } finally {
    console.warn = originalWarn;
  }
});

test("attempt limits (with property checks), cookie domains, error/lifecycle policies, observability, device redemption, and helper URLs", async (t) => {
  // Attempt limits + seeded property invariant: refused attempt mutates zero counters; window expiry restores capacity.
  const limits = [{ key: "client", max: 3 }, { key: "email", max: 1 }];
  const first = chargeAttempt([[], []], limits, 1_000);
  assert.deepEqual(first, { admitted: true, next: [[1_000], [1_000]] });
  const refused = chargeAttempt(first.next, limits, 2_000);
  assert.deepEqual(refused, { admitted: false, next: first.next });
  assert.equal(chargeAttempt([[1_000]], [{ key: "c", max: 1 }], 1_000 + ATTEMPT_WINDOW_MS - 1).admitted, false);
  assert.equal(chargeAttempt([[1_000]], [{ key: "c", max: 1 }], 1_000 + ATTEMPT_WINDOW_MS).admitted, true);
  assert.equal(chargeAttempt([[1_000, 2_000]], [{ key: "h", max: 2, windowMs: 3_600_000 }], 1_000 + 1_800_000).admitted, false);
  assert.equal(chargeAttempt([[1_000, 2_000]], [{ key: "h", max: 2, windowMs: 3_600_000 }], 2_000 + 3_600_000).admitted, true);

  await forAll(0x41740001, 40, (rng) => {
    const capA = rng.int(1, 5), capB = rng.int(1, 5);
    const lim = [{ key: "a", max: capA }, { key: "b", max: capB }];
    let state = [[], []];
    let now = 10_000;
    let admitted = 0;
    for (let i = 0; i < capA + capB + 2; i += 1) {
      now += rng.int(1, 50);
      const res = chargeAttempt(state, lim, now);
      if (res.admitted) {
        admitted += 1;
        state = res.next;
      } else {
        assert.deepEqual(res.next, state, "refused attempt must not modify any counter");
      }
    }
    assert.equal(admitted, Math.min(capA, capB));
    assert.equal(chargeAttempt(state, lim, now + ATTEMPT_WINDOW_MS + 1).admitted, true);
  });

  // Cookie domains & prefixes.
  assert.equal(resolveAuthCookieDomain({ APP_URL: "https://xmatrix.sh", HUB_URL: "https://xmatrix-hub.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".xmatrix.sh" }), ".xmatrix.sh");
  assert.equal(resolveAuthCookieDomain({ APP_URL: "https://test.xmatrix.sh", HUB_URL: "https://xmatrix-hub.test.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".test.xmatrix.sh" }), ".test.xmatrix.sh");
  assert.equal(resolveAuthCookieDomain({ APP_URL: "http://localhost:3001", HUB_URL: "http://localhost:8787" }), undefined);
  assert.equal(resolveAuthCookieDomain({ APP_URL: "https://xmatrix.page", APP_BETA_URL: "https://beta.xmatrix.page", AUTH_URL: "https://auth.xmatrix.page", HUB_URL: "https://xmatrix-hub.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".xmatrix.page" }), ".xmatrix.page");
  for (const [env, pattern] of [
    [{ APP_URL: "https://test.xmatrix.sh/app", HUB_URL: "https://xmatrix-hub.test.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".test.xmatrix.sh" }, /absolute HTTP\(S\) origin/u],
    [{ APP_URL: "http://test.xmatrix.sh", HUB_URL: "https://xmatrix-hub.test.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".test.xmatrix.sh" }, /requires HTTPS/u],
    [{ APP_URL: "https://test.xmatrix.sh", HUB_URL: "https://xmatrix-hub.test.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".xmatrix.sh" }, /narrowest shared/u],
    [{ APP_URL: "https://xmatrix.page", AUTH_URL: "https://auth.xmatrix.page", HUB_URL: "https://xmatrix-hub.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".xmatrix.sh" }, /narrowest shared/u],
    [{ APP_URL: "https://test.xmatrix.sh", HUB_URL: "https://hub.example.com", AUTH_COOKIE_DOMAIN: ".xmatrix.sh" }, /narrowest shared/u],
    [{ APP_URL: "https://xmatrix.sh", HUB_URL: "https://xmatrix-hub.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".XMatrix.sh" }, /lowercase dotted DNS suffix/u],
    [{ APP_URL: "not a url", HUB_URL: "https://xmatrix-hub.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".xmatrix.sh" }, /absolute HTTP\(S\) origin/u],
  ]) assert.throws(() => resolveAuthCookieDomain(env), pattern);

  assert.equal(resolveAuthCookiePrefix({ AUTH_COOKIE_DOMAIN: ".test.xmatrix.sh", AUTH_COOKIE_PREFIX: "xmatrix-test" }), "xmatrix-test");
  assert.equal(resolveAuthCookiePrefix({ AUTH_COOKIE_DOMAIN: ".xmatrix.sh" }), undefined);
  assert.throws(() => resolveAuthCookiePrefix({ AUTH_COOKIE_PREFIX: "xmatrix-test" }), /requires an explicit AUTH_COOKIE_DOMAIN/u);
  for (const bad of ["XMatrix-test", "-xmatrix", "xmatrix_ test", "x".repeat(33)]) {
    assert.throws(() => resolveAuthCookiePrefix({ AUTH_COOKIE_DOMAIN: ".test.xmatrix.sh", AUTH_COOKIE_PREFIX: bad }), /1-32 lowercase/u);
  }

  // Error policy & request lifecycle.
  for (const [input, norm, transient] of [[400, 400, false], [401, 401, false], [403, 403, false], [408, 408, true], [429, 429, true], [500, 503, true], [504, 503, true]]) {
    assert.equal(normalizeBetterAuthRouteStatus(input), norm);
    assert.equal(isTransientBetterAuthStatus(norm), transient);
  }
  assert.equal(normalizeBetterAuthRouteStatus(undefined, 401), 401);
  const deliveryErr = new Error("email provider unavailable");
  await assert.rejects(runBetterAuthHandlerWithObservedHookFailure(async () => Response.json({ success: true }), () => deliveryErr), deliveryErr);
  assert.deepEqual(await (await runBetterAuthHandlerWithObservedHookFailure(async () => Response.json({ success: true }), () => undefined)).json(), { success: true });

  // Auth observability + OAuth session cookie metric filtering.
  const logMock = t.mock.method(console, "log", () => {});
  const points = [];
  countAuthMetricsIn({ writeDataPoint: (pt) => points.push(pt) });
  await logAuthMetric({ routeGroup: "app_sign_in_token", status: 200, outcome: "issued", authProvider: "better-auth", userId: "user-1" });
  await logAuthMetric({ routeGroup: "login_code_send", status: 429, outcome: "rate_limited" });
  assert.deepEqual(points.map((p) => p.blobs), [["auth", "better-auth", "app_sign_in_token", "issued", "200"], ["auth", "", "login_code_send", "rate_limited", "429"]]);
  assert.match(points[0].indexes[0], /^[0-9a-f]{24}$/u);
  countAuthMetricsIn({ writeDataPoint: () => { throw new Error("down"); } });
  await logAuthMetric({ routeGroup: "device_start", status: 200, outcome: "created" });
  countAuthMetricsIn(undefined);

  for (const provider of ["google", "github"]) {
    logMock.mock.resetCalls();
    await logBetterAuthHandlerMetrics(`/api/auth/callback/${provider}`, new Response(null, { status: 302, headers: { location: "https://app.oauth.test/app", "set-cookie": "__Secure-xmatrix-test.session_token=private-session; Path=/; HttpOnly" } }));
    const logged = logMock.mock.calls.map(({ arguments: a }) => JSON.parse(a[0]));
    assert.deepEqual(logged.filter((e) => e.routeGroup === "session_created").map((e) => e.outcome), [`${provider}_callback`]);
    assert.equal(JSON.stringify(logged).includes("private-session"), false);
    logMock.mock.resetCalls();
    await logBetterAuthHandlerMetrics(`/api/auth/callback/${provider}`, new Response(null, { status: 302, headers: { location: "https://app.oauth.test/app", "set-cookie": "better-auth.session_token=; Max-Age=0" } }));
    assert.equal(logMock.mock.calls.map(({ arguments: a }) => JSON.parse(a[0])).some((e) => e.routeGroup === "session_created"), false);
  }

  // Device auth redemption coordinator & pruning.
  assert.equal(boundedRedemptionExpiry("2026-09-15T01:10:00.000Z", "2026-09-15T01:01:00.000Z", 120_000), "2026-09-15T01:03:00.000Z");
  assert.equal(boundedRedemptionExpiry("2026-09-15T01:02:00.000Z", "2026-09-15T01:01:00.000Z", 120_000), "2026-09-15T01:02:00.000Z");
  const coord = new DeviceAuthRedemptionCoordinator();
  const issuedSession = { token: "t", refreshToken: "r", authProvider: "better-auth", user: { id: "u", email: "p@e.com", name: "P" } };
  assert.deepEqual(await coord.redeem({ deviceCode: "d", session: { issuedSession }, issue: async () => assert.fail("no"), persist: async () => assert.fail("no") }), { issuedSession, replayed: true });
  let issueCalls = 0, persistCalls = 0, unlock;
  const gate = new Promise((r) => { unlock = r; });
  const opts = { deviceCode: "d2", session: {}, issue: async () => { issueCalls += 1; await gate; return issuedSession; }, persist: async () => { persistCalls += 1; } };
  const p1 = coord.redeem(opts), p2 = coord.redeem(opts);
  unlock();
  assert.deepEqual(await Promise.all([p1, p2]), [{ issuedSession, replayed: false }, { issuedSession, replayed: true }]);
  assert.deepEqual([issueCalls, persistCalls], [1, 1]);
  assert.deepEqual([shouldPruneDeviceAuth(0, 1000), shouldPruneDeviceAuth(1000, 1000 + DEVICE_AUTH_PRUNE_INTERVAL_MS - 1), shouldPruneDeviceAuth(1000, 1000 + DEVICE_AUTH_PRUNE_INTERVAL_MS)], [true, false, true]);

  // Password reset email escaping & 2FA redirect URLs.
  const mail = passwordResetEmail('https://auth.example.test/reset?token=fake&next="quoted"');
  assert.ok(mail.html.includes("&amp;") && mail.html.includes("&quot;") && mail.text.includes("10 minutes") && !mail.subject.includes("fake"));
  const urlEnv = { APP_URL: "https://app.example.test", HUB_URL: "https://hub.example.test" };
  assert.equal(secondFactorPage(urlEnv, "https://app.example.test/login?device_code=d&user_code=U"), "https://app.example.test/login?device_code=d&user_code=U&two_factor=1");
  assert.equal(secondFactorPage(urlEnv, "https://app.example.test/oauth/authorize?client_id=c"), "https://app.example.test/login?two_factor=1&next=%2Foauth%2Fauthorize%3Fclient_id%3Dc");
  assert.equal(secondFactorPage(urlEnv, "https://elsewhere.example/"), "https://app.example.test/login?two_factor=1");
  assert.equal(secondFactorPage(urlEnv, "https://hub.example.test/api/auth/app/finish?flow=f"), `https://app.example.test/login?two_factor=1&continue=${encodeURIComponent("https://hub.example.test/api/auth/app/finish?flow=f")}`);
  assert.equal(secondFactorPage(urlEnv, "https://hub.example.test/api/auth/other?flow=f"), "https://app.example.test/login?two_factor=1");
});
