import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { describe } from "node:test";
import { Hono } from "hono";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { Client } from "pg";
import { createAuthorityDatabase, PostgresSpaceControlRepository } from "@xmatrix/db";
import { integration, isolatedPostgres } from "../../db/test/postgres-database.fixture.mjs";
import { signAgentRunToken, verifyAuthToken } from "../src/auth.ts";
import { authDirectoryAdminUsers, authDirectoryEmails, authHasGitHubAccount, authUserByGitHubId } from "../src/auth-authority.ts";
import { SESSION_EXCHANGE_USER_MISMATCH } from "../src/auth-errors.ts";
import { clearBetterAuthPublicKeyCache, getBetterAuthPublicKey } from "../src/auth-jwks-cache.ts";
import { listSignedInSessions, revokeOtherSignedInSessions, revokeSignedInSession } from "../src/auth-sessions.ts";
import { accessTokenSessionAlive, createBetterAuthSessionForUser, revokeBetterAuthSession } from "../src/better-auth.ts";
import { readCodexVoicePreference, writeCodexVoicePreference } from "../src/codex-voice-preference.ts";
import { signMachineDaemonCredential, verifyMachineDaemonCredential } from "../src/connections/machine-daemon/auth.ts";
import { readDiagnosticsConsent, recordDiagnosticsChoice } from "../src/diagnostics-consent.ts";
import { backfillHumanHandles, mintHandleForNewAccount } from "../src/human-handle-mint.ts";
import { readStoredProfile } from "../src/human-profile-store.ts";
import { registerAccountDeletionRoutes } from "../src/index-routes-account-deletion.ts";

describe("auth recovery, sessions, and account deletion postgres", () => {
  integration("Auth reads/writes recover lost responses and reconcile commits by xmin (XMATRIX-HUB-AT, HUB-HY)", async (t) => {
    const f = await isolatedPostgres("auth_read_recovery");
    const keys = await generateKeyPair("ES256");
    const publicKey = JSON.stringify(await exportJWK(keys.publicKey));
    const env = { AUTH_AUTHORITY: "postgres", RELAY_POSTGRES_SHARD_ID: "shard-0", RELAY_POSTGRES: { connectionString: f.url.toString() }, HUB_URL: "https://auth.example.test" };
    const freshEnv = () => (clearBetterAuthPublicKeyCache(), { ...env, RELAY_POSTGRES: { ...env.RELAY_POSTGRES } });
    const token = await new SignJWT({ email: "recovery@example.test", auth_session_id: "session" })
      .setProtectedHeader({ alg: "ES256", kid: "key" }).setSubject("person")
      .setIssuer(env.HUB_URL).setAudience(env.HUB_URL).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);
    let fault;
    const queries = [], ended = new Set();
    const origQuery = Client.prototype.query, origEnd = Client.prototype.end;
    try {
      await f.run(`INSERT INTO control.auth_users(id,name,email,email_verified,handle,created_at,updated_at) VALUES('person','Recovery','recovery@example.test',true,'recovery',now(),now())`);
      await f.run(`INSERT INTO control.auth_sessions(id,token,user_id,expires_at,created_at,updated_at) VALUES('session','synthetic-session','person',now()+interval '1 day',now(),now())`);
      await f.run(`INSERT INTO control.auth_jwks(id,public_key,private_key,created_at) VALUES('key',$1,'unused',now())`, [publicKey]);
      t.mock.method(Client.prototype, "end", async function (...args) { ended.add(this); return origEnd.apply(this, args); });
      t.mock.method(Client.prototype, "query", async function (input, ...args) {
        if (this.connectionParameters.application_name !== "xmatrix-hub-auth") return origQuery.call(this, input, ...args);
        const text = typeof input === "string" ? input : input.text;
        queries.push({ client: this, text });
        const result = await origQuery.call(this, input, ...args);
        if (fault?.matches.test(text)) {
          if (fault.clients.length) assert.ok(ended.has(fault.clients.at(-1)));
          fault.clients.push(this);
          if (fault.remaining-- > 0) { await fault.beforeLoss?.(); throw fault.error; }
        }
        return result;
      });
      const inject = (remaining, error = new Error("Query read timeout"), matches = /FROM control\.auth_jwks/u) => (fault = { remaining, error, matches, clients: [] });

      inject(1);
      assert.equal((await verifyAuthToken(token, freshEnv())).id, "person");
      assert.equal(fault.clients.length, 2);

      for (const [err, attempts] of [[new Error("Query read timeout"), 2], [Object.assign(new Error("statement timeout"), { code: "57014" }), 1]]) {
        const fEnv = freshEnv();
        inject(3, err);
        await assert.rejects(verifyAuthToken(token, fEnv), (c) => c === err);
        assert.equal(fault.clients.length, attempts);
        fault = undefined;
        assert.equal((await verifyAuthToken(token, fEnv)).id, "person");
      }

      const missingEnv = freshEnv();
      assert.equal(await getBetterAuthPublicKey(missingEnv, "rotated"), null);
      await f.run(`INSERT INTO control.auth_jwks(id,public_key,private_key,created_at) VALUES('rotated',$1,'unused',now())`, [publicKey]);
      assert.ok(await getBetterAuthPublicKey(missingEnv, "rotated"));
      const expired = await new SignJWT({ email: "recovery@example.test" }).setProtectedHeader({ alg: "ES256", kid: "key" }).setSubject("person").setIssuer(env.HUB_URL).setAudience(env.HUB_URL).setExpirationTime(1).sign(keys.privateKey);
      inject(1);
      await assert.rejects(verifyAuthToken(expired, freshEnv()), /Invalid or expired auth token/u);
      fault = undefined;

      const now = new Date().toISOString();
      const consent = (recordMissingRegime) => readDiagnosticsConsent(env, "person", "default-ok", { recordMissingRegime });
      for (const read of [
        () => consent(false), () => authDirectoryEmails(env, ["person"]), () => authUserByGitHubId(env, "gh-id"),
        () => authHasGitHubAccount(env, "person"), () => authDirectoryAdminUsers(env, now, 10),
        () => listSignedInSessions(env, "person", "session"), () => accessTokenSessionAlive(env, token),
        () => readStoredProfile(env, "person"), () => readCodexVoicePreference(env, "person"), () => mintHandleForNewAccount(env, "missing"),
      ]) {
        const expected = await read();
        inject(1, new Error("Connection terminated unexpectedly"), /FROM control\.auth_/u);
        assert.deepEqual(await read(), expected);
        assert.equal(fault.clients.length, 2);
        fault = undefined;
      }
      for (const matches of [/WHERE handle IS NULL ORDER BY/u, /SELECT count\(\*\) AS count/u]) {
        const expected = await backfillHumanHandles(env, 10);
        inject(1, new Error("Query read timeout"), matches);
        assert.deepEqual(await backfillHumanHandles(env, 10), expected);
        fault = undefined;
      }
      assert.ok(queries.every(({ text }) => !/^(BEGIN|COMMIT)/u.test(text)));

      const lost = Object.assign(new Error("Connection lost"), { code: "08006" });
      inject(1, lost, /UPDATE control\.auth_users SET diagnostics_regime/u);
      assert.deepEqual(await consent(true), { accountRegime: "default-ok", requestRegime: "default-ok", choice: null });
      inject(1, lost, /^COMMIT$/u);
      assert.equal(await recordDiagnosticsChoice(env, "person", "opted-out"), true);
      inject(1, lost, /^COMMIT$/u).beforeLoss = () => f.run("UPDATE control.auth_users SET diagnostics_choice='opted-out' WHERE id='person'");
      await assert.rejects(recordDiagnosticsChoice(env, "person", "opted-in"), { code: "database_commit_unknown" });

      inject(1, lost, /UPDATE control\.auth_users SET codex_voice_preference/u);
      assert.equal(await writeCodexVoicePreference(env, "person", "juniper"), true);
      inject(1, lost, /^COMMIT$/u);
      assert.equal(await writeCodexVoicePreference(env, "person", "cove"), true);
      inject(1, lost, /^COMMIT$/u).beforeLoss = () => f.run("UPDATE control.auth_users SET codex_voice_preference='cove' WHERE id='person'");
      await assert.rejects(writeCodexVoicePreference(env, "person", "juniper"), { code: "database_commit_unknown" });
      assert.deepEqual(await readCodexVoicePreference(env, "person"), { voice: "cove" });
    } finally { t.mock.restoreAll(); await f.close(); }
  });

  integration("session revocation, session listing, and session exchange preserve profiles and enforce ownership", async () => {
    const f = await isolatedPostgres("auth_sessions_exchange", { shard: true });
    const env = { AUTH_AUTHORITY: "postgres", RELAY_POSTGRES: { connectionString: f.url.toString() }, RELAY_POSTGRES_SHARD_ID: "shard-0", BETTER_AUTH_SECRET: "isolated-session-secret-not-production", APP_URL: "https://app.sess.test", HUB_URL: "https://hub.sess.test" };
    try {
      await f.run(`INSERT INTO control.auth_users(id,name,email,email_verified,image,handle,profile_version,profile_completed_at,created_at,updated_at)
        VALUES ('owner','QA Chosen Name','owner@example.test',true,NULL,'qa-chosen',4,now(),now(),now()),('other','Other','other@example.test',true,NULL,'other',1,now(),now(),now())`);
      const before = (await f.run("SELECT name,image,handle,profile_version,profile_completed_at,updated_at FROM control.auth_users WHERE id='owner'"))[0];
      const stale = { id: "owner", email: "owner@example.test", name: "User old-token", avatarUrl: "https://example.test/old.png" };
      const kept = await createBetterAuthSessionForUser(env, stale);
      assert.deepEqual((await f.run("SELECT name,image,handle,profile_version,profile_completed_at,updated_at FROM control.auth_users WHERE id='owner'"))[0], before);
      assert.deepEqual([kept.user.name, kept.user.avatarUrl], ["QA Chosen Name", undefined]);
      await assert.rejects(createBetterAuthSessionForUser(env, { ...stale, id: "different-person" }), (e) => e.message === SESSION_EXCHANGE_USER_MISMATCH);
      assert.equal((await createBetterAuthSessionForUser(env, { id: "new-person", email: "new@example.test", name: "New" })).user.name, "New");

      const ended = await createBetterAuthSessionForUser(env, stale);
      assert.equal(await accessTokenSessionAlive(env, ended.token), true);
      await revokeBetterAuthSession(env, ended.refreshToken);
      assert.deepEqual([await accessTokenSessionAlive(env, ended.token), await accessTokenSessionAlive(env, kept.token)], [false, true]);
      await revokeBetterAuthSession(env, ended.refreshToken);
      await f.run("DELETE FROM control.auth_sessions");

      const addSess = (id, user, ua, exp = "30 days") => f.run(`INSERT INTO control.auth_sessions(id,expires_at,token,created_at,updated_at,user_id,user_agent) VALUES ($1,now()+$4::interval,$1||'-tok',now(),now(),$2,$3)`, [id, user, ua, exp]);
      await addSess("current", "owner", "Mozilla/5.0 (Macintosh) Chrome/140");
      await addSess("phone", "owner", "Mozilla/5.0 (iPhone) AppleWebKit");
      await addSess("app", "owner", "xMatrix app");
      await addSess("cli", "owner", "xMatrix CLI · xmatrix/1.0.556");
      await addSess("legacy", "owner", null);
      await addSess("gone", "owner", "Mozilla/5.0", "-1 day");
      await addSess("theirs", "other", "Mozilla/5.0");

      const listed = await listSignedInSessions(env, "owner", "current");
      assert.deepEqual([listed.total, listed.sessions[0].id, listed.sessions[0].current], [5, "current", true]);
      assert.equal(await revokeSignedInSession(env, "owner", "theirs"), false);
      assert.equal(await revokeSignedInSession(env, "owner", "phone"), true);
      assert.equal(await revokeOtherSignedInSessions(env, "owner", "current", "browsers"), 2);
      assert.deepEqual((await listSignedInSessions(env, "owner", "current")).sessions.map((s) => s.id).sort(), ["cli", "current", "legacy"]);
      assert.equal(await revokeOtherSignedInSessions(env, "owner", "current", "everything"), 2);
      assert.deepEqual((await listSignedInSessions(env, "owner", "current")).sessions.map((s) => s.id), ["current"]);
    } finally { await f.close(); }
  });

  integration("account deletion requires fresh Human session, closes owned spaces, and revokes Human/Agent/Machine tokens", async () => {
    const f = await isolatedPostgres("account_auth", { shard: true });
    try {
      const user = { id: "auth-user", email: "auth-user@example.test", name: "Test user" };
      await f.run("INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at) VALUES($1,$2,$3,true,now(),now())", [user.id, user.name, user.email]);
      await f.run("INSERT INTO control.auth_sessions(id,token,user_id,expires_at,created_at,updated_at) VALUES('fresh-session','test-cookie',$1,now()+interval '1 day',now(),now())", [user.id]);
      const keys = await generateKeyPair("ES256");
      await f.run("INSERT INTO control.auth_jwks(id,public_key,private_key,created_at) VALUES('test-key',$1,'unused',now())", [JSON.stringify(await exportJWK(keys.publicKey))]);
      const objects = new Set(["avatars/auth-user/one.png", "avatars/other-user/two.png"]);
      await new PostgresSpaceControlRepository(createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" }), "shard-0")
        .createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "auth-owned", ownerUserId: user.id, name: "Owned work" });
      let armed = 0;
      const env = {
        AUTH_AUTHORITY: "postgres", RELAY_POSTGRES: { connectionString: f.url.toString() }, RELAY_POSTGRES_SHARD_ID: "shard-0",
        BETTER_AUTH_SECRET: "isolated-account-test-signing-secret", HUB_URL: "https://hub.example.test", APP_URL: "https://example.test",
        RELAY_SPACE_DELETION_CLOCK: { idFromName: (id) => id, get: () => ({ arm: async () => { armed += 1; } }) },
        ATTACHMENT_BUCKET: { list: async ({ prefix }) => ({ objects: [...objects].filter((k) => k.startsWith(prefix)).map((key) => ({ key })), truncated: false }), delete: async (ks) => ks.forEach((k) => objects.delete(k)) },
      };
      const token = await new SignJWT({ email: user.email, auth_session_id: "fresh-session" }).setProtectedHeader({ alg: "ES256", kid: "test-key" }).setIssuer(env.HUB_URL).setAudience(env.HUB_URL).setSubject(user.id).setIssuedAt().setExpirationTime("1h").sign(keys.privateKey);
      const agent = await signAgentRunToken(env, user, { agentId: "a", agentName: "t", runId: "r", executionKey: "e", spaceId: "s", channelId: "c", machineId: "m", hostId: "h", permissions: [] });
      const machine = await signMachineDaemonCredential(env, { ownerUserId: user.id, ownerEmail: user.email, machineId: "m", hostId: "h" });
      assert.equal((await verifyAuthToken(token, env)).id, user.id);
      assert.equal((await verifyAuthToken(agent, env)).agentRun.ownerUserId, user.id);
      assert.equal((await verifyMachineDaemonCredential(machine, env)).ownerUserId, user.id);

      const app = new Hono();
      registerAccountDeletionRoutes(app);
      const work = [];
      const proof = { requestId: randomUUID(), receipt: "c".repeat(64), email: user.email, confirmation: "DELETE", acknowledge: true };
      const close = { spaceId: "auth-owned", name: "Owned work", email: user.email, confirmation: "CLOSE SPACE", acknowledge: true };
      const send = (path, body, cred = token) => app.fetch(new Request(env.HUB_URL + path, { method: "POST", headers: { "content-type": "application/json", ...(cred ? { authorization: `Bearer ${cred}` } : {}) }, body: JSON.stringify(body) }), env, { waitUntil: (p) => work.push(p) });

      assert.equal((await send("/api/account-deletion", proof, agent)).status, 401);
      assert.equal((await send("/api/account-deletion", { ...proof, acknowledge: false })).status, 400);
      assert.equal((await send("/api/account-deletion/close-space", close, agent)).status, 401);
      assert.equal((await send("/api/account-deletion/close-space", { ...close, name: "Wrong" })).status, 409);
      assert.equal((await send("/api/account-deletion/close-space", close)).status, 200);
      assert.equal((await send("/api/account-deletion/close-space", close)).status, 200);
      assert.equal(armed, 2);
      assert.equal((await send("/api/account-deletion", proof)).status, 202);
      await Promise.all(work);
      assert.deepEqual(await (await send("/api/account-deletion/status", proof, "")).json(), { state: "completed" });
      assert.equal((await send("/api/account-deletion/status", { ...proof, receipt: "d".repeat(64) }, "")).status, 404);
      await assert.rejects(verifyAuthToken(token, env), /Invalid or expired auth token/u);
      await assert.rejects(verifyAuthToken(agent, env), /Invalid or expired auth token/u);
      await assert.rejects(verifyMachineDaemonCredential(machine, env), /Invalid or expired Machine Daemon/u);
      assert.deepEqual([...objects], ["avatars/other-user/two.png"]);
      assert.equal((await f.run("SELECT receipt_hash FROM control.account_deletion_requests WHERE user_id=$1", [user.id]))[0].receipt_hash, createHash("sha256").update(proof.receipt).digest("hex"));
    } finally { await f.close(); }
  });
});
