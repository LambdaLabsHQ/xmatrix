import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";

import {
  dingtalkAppIdentity,
  dingtalkRecipientRef,
  PostgresAppCredentialRepository,
  PostgresAppRepository,
  PostgresDingTalkCompanyRepository,
  PostgresDingTalkInboundConsentRepository,
  PostgresDingTalkInboundInboxRepository,
  PostgresDingTalkInstallRepository,
  PostgresDingTalkSuiteRepository,
  PostgresDingTalkTokenRepository,
  PostgresDingTalkVisibilityRepository,
  PostgresWeComCompanyRepository,
  PostgresWeComInstallRepository,
  PostgresWeComSuiteRepository,
  wecomAppIdentity,
  wecomRecipientRef,
} from "../dist/index.js";
import { parseLifecycleOptions, runLifecycleMaintenance } from "../scripts/postgres-lifecycle-maintenance.mjs";
import { inboundFixture } from "./dingtalk-inbound.fixture.mjs";
import { withIsolatedDb } from "./pg-seed.fixture.mjs";
import { connectorDatabase, integration } from "./postgres-database.fixture.mjs";

const changed = (e) => e.status === 409;
const corrupt = (e) => e.code === "secret_authority_corrupt";

async function seedConnectorSpaces(sql, spaces, providerId, providerName, members = [["owner", "owner"], ["other", "admin"]]) {
  for (const space of spaces) {
    await sql(
      `INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at)
       SELECT $1, u, r, 1, now(), now() FROM unnest($2::text[], $3::text[]) AS t(u, r)`,
      [space, members.map(([u]) => u), members.map(([, r]) => r)],
    );
    await sql(`INSERT INTO data.app_connector_connections(connection_id,space_id,provider_id,provider_name,status,auth_mode,
      scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,version,created_at,updated_at)
      VALUES($1||':'||$2,$1,$2,$3,'disconnected','api-token','[]','[]','[]','[]','owner',$1||':birth',1,now(),now())`, [space, providerId, providerName]);
  }
}

integration("DingTalk & WeCom suite tickets and DingTalk token cache enforce encryption, monotonicity, ambiguity, leases, and expiry", async () => {
  // DingTalk suite tickets + token cache.
  const { client, database, sql } = await connectorDatabase("dingtalk-suite-token-test");
  const dtApp = { suiteKey: `suite${randomUUID().replaceAll("-", "")}`, eventKeyDigest: "a".repeat(64) };
  const dtId = dingtalkAppIdentity(dtApp), wcApp = { suiteId: `ww${randomUUID().replaceAll("-", "")}`, eventKeyDigest: "a".repeat(64) }, wcId = wecomAppIdentity(wcApp);
  const mat = "fixture-encryption-material";
  const dtTickets = new PostgresDingTalkSuiteRepository(database, mat), dtTokens = new PostgresDingTalkTokenRepository(database, mat);
  const wcTickets = new PostgresWeComSuiteRepository(database, mat);
  const dtReq = (extra) => ({ requestId: randomUUID(), app: dtApp, ...extra });
  const wcReq = (extra) => ({ requestId: randomUUID(), app: wcApp, ...extra });
  const clockIso = async () => (await sql("SELECT clock_timestamp() AS at")).rows[0].at.toISOString();
  try {
    await assert.rejects(dtTickets.ticket(dtReq()), (e) => e.code === "dingtalk_ticket_missing");
    for (const d of [-601000, 31000]) await assert.rejects(dtTickets.acceptTicket(dtReq({ eventId: randomUUID(), ticket: "bad", eventTime: new Date(Date.now() + d).toISOString() })), changed);
    const t0 = await clockIso();
    const ev1 = dtReq({ eventId: randomUUID(), eventTime: t0, ticket: "private_dt_ticket" });
    await dtTickets.acceptTicket(ev1);
    assert.doesNotMatch(JSON.stringify((await sql("SELECT * FROM data.app_dingtalk_suite_tickets WHERE app_identity=$1", [dtId])).rows[0]), /private_dt_ticket/);
    await sql("UPDATE data.app_dingtalk_suite_tickets SET event_time=clock_timestamp()-interval '6 hours' WHERE app_identity=$1", [dtId]);
    assert.equal(await dtTickets.ticket(dtReq()), "private_dt_ticket");
    await Promise.all([
      dtTickets.acceptTicket({ ...ev1, eventId: "later", eventTime: new Date(Date.parse(t0) + 1).toISOString(), ticket: "latest" }),
      dtTickets.acceptTicket({ ...ev1, eventId: "stale", eventTime: new Date(Date.parse(t0) - 1).toISOString(), ticket: "stale" }),
    ]);
    assert.equal(await dtTickets.ticket(dtReq()), "latest");
    await assert.rejects(dtTickets.acceptTicket({ ...ev1, eventTime: new Date(Date.parse(t0) + 1).toISOString(), eventId: "conflict", ticket: "conflicting" }), (e) => e.code === "dingtalk_ticket_ambiguous");
    const amb = (await sql("SELECT ambiguous,encrypted_value_json FROM data.app_dingtalk_suite_tickets WHERE app_identity=$1", [dtId])).rows[0];
    assert.deepEqual([amb.ambiguous, amb.encrypted_value_json], [true, {}]);
    await dtTickets.acceptTicket(ev1);
    await assert.rejects(dtTickets.ticket(dtReq()), (e) => e.code === "dingtalk_ticket_missing");
    await dtTickets.acceptTicket({ ...ev1, eventId: "fresh", eventTime: new Date(Date.parse(t0) + 2).toISOString(), ticket: "fresh" });
    assert.equal(await dtTickets.ticket(dtReq()), "fresh");
    await assert.rejects(dtTickets.ticket(dtReq({ app: { ...dtApp, eventKeyDigest: "b".repeat(64) } })), (e) => e.code === "dingtalk_ticket_missing");
    await assert.rejects(new PostgresDingTalkSuiteRepository(database, "wrong").ticket(dtReq()), corrupt);
    assert.throws(() => new PostgresDingTalkSuiteRepository({ ...database, cacheMode: "enabled" }, "k"), (e) => e.status === 503);

    // DingTalk token cache leases, expiry, ticket-version retirement, and invalid expireIn rejection.
    const snap = await dtTickets.snapshot(dtReq());
    const corpKey = { kind: "corp", corpId: "dingCaseCompany", ticketVersion: snap.version };
    const lease = await dtTokens.acquire(dtReq(corpKey));
    for (const bad of [0, 30, 7201, 1.5]) await assert.rejects(dtTokens.save(dtReq({ ...corpKey, ...lease, value: "tok", expireIn: bad })), changed);
    await dtTokens.save(dtReq({ ...corpKey, ...lease, value: "private_corp_token", expireIn: 7200 }));
    assert.deepEqual(await dtTokens.acquire(dtReq(corpKey)), { value: "private_corp_token" });
    assert.doesNotMatch(JSON.stringify((await sql("SELECT * FROM data.app_dingtalk_company_tokens WHERE app_identity=$1", [dtId])).rows[0]), /private_corp_token/);
    await assert.rejects(dtTokens.acquire(dtReq({ ...corpKey, kind: "suite" })), changed);
    const suiteKey = { kind: "suite", ticketVersion: snap.version };
    const raced = await Promise.allSettled([dtTokens.acquire(dtReq(suiteKey)), dtTokens.acquire(dtReq(suiteKey))]);
    assert.equal(raced.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(raced.find((r) => r.status === "rejected").reason.code, "dingtalk_token_refresh_busy");
    const oldLease = raced.find((r) => r.status === "fulfilled").value;
    await sql("UPDATE data.app_dingtalk_company_tokens SET lease_until=clock_timestamp()-interval '1 second' WHERE app_identity=$1 AND token_kind='suite'", [dtId]);
    const freshLease = await dtTokens.acquire(dtReq(suiteKey));
    await assert.rejects(dtTokens.save(dtReq({ ...suiteKey, ...oldLease, value: "private_stale_token", expireIn: 60 })), changed);
    await dtTokens.save(dtReq({ ...suiteKey, ...freshLease, value: "private_current_token", expireIn: 60 }));
    assert.deepEqual(await dtTokens.acquire(dtReq(suiteKey)), { value: "private_current_token" });
    await assert.rejects(new PostgresDingTalkTokenRepository(database, "rotated").acquire(dtReq(corpKey)), corrupt);
    await sql("UPDATE data.app_dingtalk_company_tokens SET token_generation=$2 WHERE app_identity=$1 AND token_kind='corp'", [dtId, randomUUID()]);
    await assert.rejects(dtTokens.acquire(dtReq(corpKey)), corrupt);
    await dtTickets.acceptTicket(dtReq({ eventId: randomUUID(), eventTime: new Date(Date.parse(t0) + 50).toISOString(), ticket: "v2" }));
    await assert.rejects(dtTokens.acquire(dtReq(suiteKey)), changed);
    assert.throws(() => new PostgresDingTalkTokenRepository({ ...database, cacheMode: "enabled" }, "k"), (e) => e.status === 503);

    // WeCom suite tickets: monotonic, ambiguity, 30m expiry, and tampering.
    await assert.rejects(wcTickets.ticket(wcReq()), (e) => e.code === "wecom_ticket_missing");
    for (const d of [-601000, 31000]) await assert.rejects(wcTickets.acceptTicket(wcReq({ eventId: randomUUID(), ticket: "bad", eventTime: new Date(Date.now() + d).toISOString() })), changed);
    const wt = await clockIso();
    const we1 = wcReq({ eventId: randomUUID(), eventTime: wt, ticket: "private-wc-ticket" });
    await wcTickets.acceptTicket(we1);
    const wcRow = (await sql("SELECT * FROM data.app_wecom_suite_tickets WHERE app_identity=$1", [wcId])).rows[0];
    assert.doesNotMatch(JSON.stringify(wcRow), /private-wc-ticket/);
    await Promise.all([
      wcTickets.acceptTicket({ ...we1, eventId: "later", eventTime: new Date(Date.parse(wt) + 1).toISOString(), ticket: "latest-wc" }),
      wcTickets.acceptTicket({ ...we1, eventId: "stale", eventTime: new Date(Date.parse(wt) - 1).toISOString(), ticket: "stale-wc" }),
    ]);
    assert.equal(await wcTickets.ticket(wcReq()), "latest-wc");
    await assert.rejects(wcTickets.acceptTicket({ ...we1, eventTime: new Date(Date.parse(wt) + 1).toISOString(), eventId: "conflict", ticket: "diff" }), (e) => e.code === "wecom_ticket_ambiguous");
    await wcTickets.acceptTicket({ ...we1, eventId: "newer", eventTime: new Date(Date.parse(wt) + 2).toISOString(), ticket: "newer-wc" });
    assert.equal(await wcTickets.ticket(wcReq()), "newer-wc");
    await assert.rejects(new PostgresWeComSuiteRepository(database, "wrong").ticket(wcReq()), corrupt);
    await sql("UPDATE data.app_wecom_suite_tickets SET event_time=clock_timestamp()-interval '30 minutes' WHERE app_identity=$1", [wcId]);
    await assert.rejects(wcTickets.ticket(wcReq()), (e) => e.code === "wecom_ticket_missing");
    assert.throws(() => new PostgresWeComSuiteRepository({ ...database, cacheMode: "enabled" }, "m"), (e) => e.status === 503);
  } finally {
    await sql("DELETE FROM data.app_dingtalk_company_tokens WHERE app_identity=$1", [dtId]);
    await sql("DELETE FROM data.app_dingtalk_suite_tickets WHERE app_identity=$1", [dtId]);
    await sql("DELETE FROM data.app_wecom_suite_tickets WHERE app_identity=$1", [wcId]);
    await database.close?.(); await client.end();
  }
});

async function withDingTalkCompany(run, targetUrl) {
  const { client, database, sql } = await connectorDatabase("dingtalk-company-boundary", targetUrl);
  const spaces = [0, 1].map(() => `dt-company-${randomUUID()}`);
  const app = { suiteKey: `suite${randomUUID().replaceAll("-", "")}`, eventKeyDigest: "a".repeat(64) };
  const identity = dingtalkAppIdentity(app), key = "private-encryption-test-key";
  const selection = { corpId: "dingPrivateTestCompany", appId: 43847, members: ["MemberCase", "membercase"] };
  const installs = new PostgresDingTalkInstallRepository(database, key), companies = new PostgresDingTalkCompanyRepository(database, key), visibility = new PostgresDingTalkVisibilityRepository(database, key);
  const request = (extra) => ({ requestId: randomUUID(), app, actorUserId: "owner", ...extra });
  const time = async () => (await sql("SELECT clock_timestamp() AS at")).rows[0].at.toISOString();
  const visible = async (extra) => visibility.accept(request({ scope: { corpId: selection.corpId, appId: selection.appId, agentId: 989887, users: selection.members, departments: [] }, eventTime: await time(), ...extra }));
  const begin = (n = 0, extra = {}) => installs.begin(request({ spaceId: spaces[n], selection, ...extra }));
  const prepare = async (n = 0) => {
    const a = await begin(n);
    await installs.take(request({ ...a, corpId: selection.corpId }));
    await installs.verify(request({ ...a, grant: { ...selection, agentId: 989887, nativeAdminId: "NativeAdminFixture" } }));
    return a;
  };
  const confirm = (a, n = 0, extra = {}) => installs.confirm(request({ ...a, spaceId: spaces[n], confirmed: true, ...extra }));
  const resolve = (n = 0, extra = {}) => companies.resolve(request({ spaceId: spaces[n], ...extra }));
  try {
    await seedConnectorSpaces(sql, spaces, "dingtalk", "DingTalk");
    await visible();
    await run({ sql, database, spaces, app, identity, key, selection, installs, companies, visibility, visible, request, time, begin, prepare, confirm, resolve });
  } finally {
    await sql("DELETE FROM data.app_dingtalk_company_fences WHERE app_identity=$1", [identity]);
    await sql("DELETE FROM data.app_dingtalk_company_visibility WHERE app_identity=$1", [identity]);
    for (const table of ["app_connector_connections", "space_members", "space_deletions"]) await sql(`DELETE FROM data.${table} WHERE space_id=ANY($1::text[])`, [spaces]);
    await database.close?.(); await client.end();
  }
}

integration("DingTalk company consent, ciphertext AAD, visibility, retirement, membership fencing, locks, and maintenance", async () => {
  await withDingTalkCompany(async (f) => {
    // Consent, competing take, nativeAdminId validation, and encryption.
    const started = await f.begin();
    const row = (await f.sql("SELECT * FROM data.app_dingtalk_company_attempts WHERE space_id=$1", [f.spaces[0]])).rows[0];
    assert.doesNotMatch(JSON.stringify(row), new RegExp(`${started.state}|dingPrivateTestCompany|MemberCase`));
    assert.equal(row.expires_at - row.started_at, 600000);
    await assert.rejects(f.installs.take(f.request({ ...started, corpId: "dingOtherCorp" })), changed);
    await assert.rejects(f.installs.take(f.request({ ...started, corpId: f.selection.corpId, actorUserId: "other" })), changed);
    const taken = await Promise.allSettled([0, 1].map(() => f.installs.take(f.request({ ...started, corpId: f.selection.corpId }))));
    assert.equal(taken.filter((r) => r.status === "fulfilled").length, 1);
    assert.deepEqual((await f.installs.taken(f.request(started))).grant, { ...f.selection, agentId: 989887 });
    for (const badAdmin of [undefined, "", "@ALL", {}]) {
      await assert.rejects(f.installs.verify(f.request({ ...started, grant: { ...f.selection, agentId: 989887, nativeAdminId: badAdmin } })), changed);
    }
    await assert.rejects(f.installs.verify(f.request({ ...started, grant: { ...f.selection, appId: 1, agentId: 2 } })), changed);
    await f.installs.verify(f.request({ ...started, grant: { ...f.selection, agentId: 989887, nativeAdminId: "NativeAdminFixture" } }));
    assert.equal((await f.installs.prepared(f.request(started))).grant.nativeAdminId, "NativeAdminFixture");
    await assert.rejects(f.confirm(started, 1), changed);
    await f.confirm(started);
    await assert.rejects(f.confirm(started), changed);
    const saved = await f.resolve();
    assert.deepEqual([saved.members, saved.nativeAdminId, saved.actorUserId], [["MemberCase", "membercase"], "NativeAdminFixture", "owner"]);
    assert.notEqual(await dingtalkRecipientRef(saved, "MemberCase"), await dingtalkRecipientRef(saved, "membercase"));

    // Ciphertext tamper & incoming case-sensitivity.
    const stored = (await f.sql("SELECT * FROM data.app_dingtalk_company_grants WHERE space_id=$1", [f.spaces[0]])).rows[0];
    assert.doesNotMatch(JSON.stringify(stored), /dingPrivateTestCompany|MemberCase|989887|43847|NativeAdminFixture/);
    await assert.rejects(new PostgresDingTalkCompanyRepository(f.database, "wrong-key").resolve(f.request({ spaceId: f.spaces[0] })), corrupt);
    for (const field of ["actor_user_id", "company_digest", "grant_generation"]) {
      const val = field === "actor_user_id" ? "other" : field === "company_digest" ? "b".repeat(64) : randomUUID();
      await f.sql(`UPDATE data.app_dingtalk_company_grants SET ${field}=$2 WHERE space_id=$1`, [f.spaces[0], val]);
      if (field === "company_digest") assert.equal(await f.resolve(), null); else await assert.rejects(f.resolve(), corrupt);
      await f.sql(`UPDATE data.app_dingtalk_company_grants SET ${field}=$2 WHERE space_id=$1`, [f.spaces[0], stored[field]]);
    }
    const baseIn = { corpId: f.selection.corpId, memberId: "MemberCase", eventTime: await f.time() };
    assert.equal((await f.companies.incoming(f.request(baseIn))).length, 1);
    for (const extra of [{ corpId: "dingOther" }, { memberId: "MEMBERCASE" }, { app: { ...f.app, eventKeyDigest: "b".repeat(64) } }, { eventTime: new Date(Date.now() - 700000).toISOString() }, { eventTime: new Date(Date.now() + 60000).toISOString() }]) {
      assert.deepEqual(await f.companies.incoming(f.request({ ...baseIn, ...extra })), []);
    }

    // Current checks hold FOR SHARE/UPDATE locks against concurrent replacement.
    let entered, release;
    const stopped = new Promise((r) => { entered = r; }), resume = new Promise((r) => { release = r; });
    const guarded = { cacheMode: "disabled", transaction: (ctx, cb) => f.database.transaction(ctx, (tx) => cb({ query: async (st) => { if (st.name === "dingtalk_visible_scope_v1") { entered(); await resume; } return tx.query(st); } })) };
    const resolving = new PostgresDingTalkCompanyRepository(guarded, f.key).resolve(f.request({ spaceId: f.spaces[0] }));
    await stopped;
    const writer = new Client({ connectionString: process.env.XMATRIX_TEST_POSTGRES_URL });
    await writer.connect();
    try {
      await writer.query("SET lock_timeout='100ms'");
      for (const q of [
        "UPDATE data.app_dingtalk_company_grants SET grant_generation=gen_random_uuid() WHERE space_id=$1",
        "UPDATE data.space_members SET role='member' WHERE space_id=$1 AND user_id='owner'",
        "UPDATE data.app_connector_connections SET status='disconnected' WHERE space_id=$1",
      ]) await assert.rejects(writer.query(q, [f.spaces[0]]), (e) => e.code === "55P03");
    } finally { release(); await writer.end(); }
    assert.ok(await resolving);
  });

  // Visibility, retirement, membership re-add, rotation, and connection cascade.
  await withDingTalkCompany(async (f) => {
    const attempt = await f.prepare();
    await assert.rejects(f.confirm(attempt, 0, { app: { ...f.app, eventKeyDigest: "b".repeat(64) } }), changed);
    await f.sql("UPDATE data.app_dingtalk_company_attempts SET expires_at=clock_timestamp()-interval '1 second' WHERE space_id=$1", [f.spaces[0]]);
    await assert.rejects(f.confirm(attempt), changed);
    const a2 = await f.prepare();
    await f.sql("UPDATE data.app_connector_connections SET version=version+1 WHERE space_id=$1", [f.spaces[0]]);
    await assert.rejects(f.confirm(a2), changed);
    await f.confirm(await f.prepare());
    const captured = await f.resolve();

    // Membership removal/re-add & version bump fence grants.
    const pending1 = await f.prepare(1);
    await f.sql("DELETE FROM data.space_members WHERE space_id=ANY($1::text[]) AND user_id='owner'", [f.spaces]);
    await f.sql("INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) SELECT unnest($1::text[]),'owner','owner',1,clock_timestamp(),clock_timestamp()", [f.spaces]);
    assert.deepEqual([await f.resolve(), await f.companies.current(f.request({ installation: captured }))], [null, false]);
    await assert.rejects(f.confirm(pending1, 1), changed);
    await f.confirm(await f.prepare());
    await f.sql("UPDATE data.app_connector_connections SET status='error' WHERE space_id=$1", [f.spaces[0]]);
    assert.equal(await f.resolve(), null);
    assert.ok(await f.resolve(0, { forCheck: true }));
    await f.sql("UPDATE data.app_connector_connections SET status='configured' WHERE space_id=$1", [f.spaces[0]]);

    // Signed retirement & ambiguous visibility fences.
    const oldTime = await f.time(), pending2 = await f.prepare(1);
    await f.companies.retire(f.request({ corpId: f.selection.corpId, eventTime: await f.time() }));
    await assert.rejects(f.confirm(pending2, 1), changed);
    assert.equal(await f.resolve(), null);
    await assert.rejects(f.visible({ eventTime: oldTime }), changed);
    await f.sql("UPDATE data.app_dingtalk_company_fences SET changed_at=clock_timestamp()-interval '12 minutes' WHERE app_identity=$1", [f.identity]);
    await f.visible();
    const raced = await f.prepare(), at = await f.time();
    await Promise.allSettled([f.confirm(raced), f.companies.retire(f.request({ corpId: f.selection.corpId, eventTime: at }))]);
    assert.equal(await f.resolve(), null);
    assert.throws(() => new PostgresDingTalkCompanyRepository({ ...f.database, cacheMode: "enabled" }, f.key), (e) => e.status === 503);
  });

  // Isolated lifecycle maintenance deletes expired attempts only.
  await withIsolatedDb("dingtalk_lifecycle", async ({ client, url }) => {
    await withDingTalkCompany(async (f) => {
      await f.prepare(); await f.prepare(1);
      await f.sql("UPDATE data.app_dingtalk_company_attempts SET expires_at=clock_timestamp()-interval '1 second' WHERE space_id=$1", [f.spaces[0]]);
      const res = await runLifecycleMaintenance(client, parseLifecycleOptions(["--batch-size=1", "--max-rows=1"]));
      assert.equal(res.deletedExpiredDingTalkCompanyAttempts, 1);
      assert.deepEqual((await f.sql("SELECT space_id FROM data.app_dingtalk_company_attempts WHERE space_id=ANY($1::text[])", [f.spaces])).rows.map((r) => r.space_id), [f.spaces[1]]);
    }, url.toString());
  }, { authority: false });
});

function holdQuery(database, name) {
  let release, entered;
  const waiting = new Promise((r) => { release = r; }), seen = new Promise((r) => { entered = r; });
  return {
    release, seen,
    database: {
      ...database,
      transaction: (ctx, run) => database.transaction(ctx, (tx) => run({
        query: async (q) => { const res = await tx.query(q); if (q.name === name) { entered(); await waiting; } return res; },
      })),
    },
  };
}
async function assertWaiting(f, pattern = "SELECT pg_advisory_xact_lock%") {
  const until = Date.now() + 1500;
  do {
    const rows = (await f.sql(`SELECT pid FROM pg_stat_activity WHERE application_name LIKE 'dingtalk-inbound-boundary %' AND wait_event_type='Lock' AND query LIKE $1`, [pattern])).rows;
    if (rows.length) return;
    await new Promise((r) => setTimeout(r, 10));
  } while (Date.now() < until);
  assert.fail("Expected a physically observed primary advisory-lock waiter");
}

integration("DingTalk inbound consent, encryption, leases, AAD, quota, retry erasure, and lock-ordered retirement", async () => {
  await inboundFixture(async (f) => {
    await assert.rejects(f.accept(await f.message()), changed);
    const started = await f.consent.begin(f.request({ selection: f.scope }));
    let proofs = 0;
    const verify = async ({ selection }) => { proofs++; return { ...selection, verifierDigest: f.verifierDigest }; };
    await assert.rejects(f.consent.confirm(f.request({ ...started, confirmed: true, actorUserId: "other" }), verify), changed);
    await assert.rejects(f.consent.confirm(f.request({ ...started, confirmed: true }, 1), verify), changed);
    const res = await Promise.allSettled([1, 2].map(() => f.consent.confirm(f.request({ ...started, confirmed: true }), verify)));
    assert.deepEqual([res.filter((v) => v.status === "fulfilled").length, proofs], [1, 1]);
    await assert.rejects(f.consent.confirm(f.request({ ...started, confirmed: true }), verify), changed);
    const second = await f.consent.begin(f.request({ selection: f.scope }));
    await assert.rejects(f.consent.confirm(f.request({ ...second, confirmed: true }), async ({ selection }) => ({ ...selection, conversationId: "Other", verifierDigest: f.verifierDigest })), changed);
    await assert.rejects(f.consent.confirm(f.request({ ...second, confirmed: true }), verify), changed);
    assert.throws(() => new PostgresDingTalkInboundInboxRepository({ ...f.database, cacheMode: "enabled" }, f.key), (e) => e.status === 503);

    // Parallel dedup, encrypted storage, conflicting text/member rejection, exact provenance checks, and revoke.
    const value = await f.message();
    const acc = await Promise.all([f.accept(value), f.accept(value), f.accept(value)]);
    assert.deepEqual([acc.filter((v) => !v.reused).length, acc.filter((v) => v.reused).length], [1, 2]);
    const rows = (await f.sql(`SELECT to_jsonb(j) body FROM data.app_dingtalk_inbound_jobs j WHERE app_identity=$1`, [f.identity])).rows;
    const scopes = (await f.sql(`SELECT to_jsonb(s) body FROM data.app_dingtalk_inbound_scopes s WHERE app_identity=$1`, [f.identity])).rows;
    assert.doesNotMatch(JSON.stringify([...rows, ...scopes]), /PrivateConversation|PrivateRobot|Private text|MemberCase|dingInbound/);
    for (const extra of [{ text: "Changed" }, { memberId: "Other" }, { corpId: "dingOther" }, { appId: 1 }, { memberId: "membercase" }, { robotId: "Wrong" }, { conversationId: "Wrong" }, { verifierDigest: "c".repeat(64) }, { createdAtMs: Date.now() - 86400001 }, { createdAtMs: Date.now() + 31000 }]) {
      await assert.rejects(f.accept({ ...value, ...extra }), changed);
    }
    const [job] = await f.inbox.claim(f.request());
    assert.ok(job && !("text" in job));
    const live = await f.current(job);
    assert.equal(live.candidate.text, value.text);
    assert.match(live.sourceRef, /^dingtalk:inbound-[a-f0-9]{64}$/);
    await f.finish(job, "done");
    assert.equal(await f.current(job), null);
    assert.deepEqual((await f.sql("SELECT encrypted_value_json FROM data.app_dingtalk_inbound_jobs WHERE app_identity=$1", [f.identity])).rows[0].encrypted_value_json, {});
    assert.equal((await f.accept(value)).reused, true);
  });

  // Eight-slot global lease bound, expired lease handoff, cross-Space AAD, and reinstall/membership/visibility invalidation.
  await inboundFixture(async (f) => {
    await f.inbound(); await f.parent(1); await f.inbound(1);
    for (let n = 0; n < 5; n++) await f.accept(await f.message());
    const jobs = (await Promise.all([f.inbox.claim(f.request()), f.inbox.claim(f.request())])).flat();
    assert.deepEqual([jobs.length, new Set(jobs.map((j) => `${j.connectionId}:${j.eventDigest}`)).size], [8, 8]);
    const old = jobs[0], other = jobs.find((j) => j.spaceId !== old.spaceId);
    assert.equal(await f.current({ ...old, spaceId: other.spaceId, connectionId: other.connectionId }), null);
    assert.equal(await f.current({ ...old, parentGeneration: randomUUID() }), null);
    await assert.rejects(f.current({ ...old, appIdentity: "wrong-app" }), changed);
    await f.sql("UPDATE data.app_dingtalk_inbound_jobs SET lease_until=clock_timestamp()-interval '1 second' WHERE app_identity=$1 AND event_digest=$2 AND connection_id=$3", [f.identity, old.eventDigest, old.connectionId]);
    assert.equal(await f.current(old), null);
    const [succ] = await f.inbox.claim(f.request());
    assert.ok(succ && succ.leaseId !== old.leaseId);
    await f.finish(old, "done");
    assert.ok(await f.current(succ));
    await f.sql(`UPDATE data.app_dingtalk_inbound_jobs SET encrypted_value_json=(SELECT encrypted_value_json FROM data.app_dingtalk_inbound_jobs WHERE app_identity=$1 AND connection_id=$2 LIMIT 1) WHERE app_identity=$1 AND connection_id=$3 AND event_digest=$4`, [f.identity, other.connectionId, succ.connectionId, succ.eventDigest]);
    await assert.rejects(f.current(succ), corrupt);
    await assert.rejects(new PostgresDingTalkInboundInboxRepository(f.database, "wrong-key").current(f.request({ job: other })), corrupt);
  });

  // Quota rollback + 5-attempt failure erasure + bounded receipt cleanup + retirement supersedes exhaustion.
  await inboundFixture(async (f) => {
    await f.inbound(); await f.parent(1); await f.inbound(1); await f.accept(await f.message());
    const id = `${f.spaces[0]}:dingtalk`;
    await f.sql(`INSERT INTO data.app_dingtalk_inbound_receipts(app_identity,event_digest,company_digest,content_digest)
      SELECT app_identity,md5(n::text)||md5('event'||n::text),company_digest,content_digest FROM data.app_dingtalk_inbound_receipts CROSS JOIN generate_series(1,254) n WHERE app_identity=$1 LIMIT 254`, [f.identity]);
    await f.sql(`INSERT INTO data.app_dingtalk_inbound_jobs
      SELECT j.app_identity,md5(n::text)||md5('event'||n::text),j.connection_id,j.scope_digest,j.space_id,j.company_digest,j.parent_generation,j.inbound_generation,
        j.actor_user_id,j.actor_membership_generation,j.connection_generation,j.visibility_version,j.content_digest,j.payload_expires_epoch,
        j.encrypted_value_json,j.state,j.attempts,j.available_at,j.lease_id,j.lease_until FROM data.app_dingtalk_inbound_jobs j CROSS JOIN generate_series(1,254) n WHERE j.app_identity=$1 AND j.connection_id=$2`, [f.identity, id]);
    const raced = await Promise.allSettled((await Promise.all([f.message(), f.message()])).map(f.accept));
    assert.equal(raced.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(raced.filter((r) => r.status === "rejected" && r.reason.code === "dingtalk_inbound_capacity").length, 1);
  });

  await inboundFixture(async (f) => {
    await f.inbound(); await f.accept(await f.message());
    for (let n = 0; n < 5; n++) {
      const [j] = await f.inbox.claim(f.request()); assert.ok(j); await f.finish(j, "retry");
      await f.sql("UPDATE data.app_dingtalk_inbound_jobs SET available_at=clock_timestamp()-interval '1 second' WHERE app_identity=$1", [f.identity]);
    }
    const failed = (await f.sql("SELECT state,encrypted_value_json FROM data.app_dingtalk_inbound_jobs WHERE app_identity=$1", [f.identity])).rows[0];
    assert.deepEqual([failed.state, failed.encrypted_value_json], ["failed", {}]);
    await f.accept(await f.message()); await f.inbox.claim(f.request());
    await f.sql("UPDATE data.app_dingtalk_inbound_jobs SET attempts=5,lease_until=clock_timestamp()-interval '1 second' WHERE app_identity=$1 AND state='leased'", [f.identity]);
    await f.companies.retire(f.request({ corpId: f.selection.corpId, eventTime: await f.time() }));
    await f.inbox.maintain(f.request());
    assert.ok((await f.sql("SELECT state FROM data.app_dingtalk_inbound_jobs WHERE app_identity=$1", [f.identity])).rows.every((r) => r.state === "obsolete" || r.state === "failed"));
  });

  // Physical lock-order serialization between accept/cleanup/begin/revoke/confirm/current and retirement.
  await inboundFixture(async (f) => {
    await f.inbound(); const val = await f.message(), hold = holdQuery(f.database, "dingtalk_inbound_job_insert_v1");
    const acc = new PostgresDingTalkInboundInboxRepository(hold.database, f.key).accept(f.request({ candidate: val }));
    try {
      await hold.seen; const ret = f.companies.retire(f.request({ corpId: f.selection.corpId, eventTime: await f.time() }));
      await assertWaiting(f); hold.release(); await acc; await ret;
      assert.equal((await f.inbox.claim(f.request())).length, 0);
    } finally { hold.release(); await acc.catch(() => {}); }
  });
  for (const op of ["accept", "begin", "revoke", "confirm", "current"]) {
    await inboundFixture(async (f) => {
      const grant = await f.inbound(); const val = await f.message();
      if (op !== "accept") await f.accept(val);
      const [job] = op === "current" ? await f.inbox.claim(f.request()) : [null];
      const started = op === "confirm" ? await f.consent.begin(f.request({ selection: f.scope })) : null;
      const hold = holdQuery(f.database, "dingtalk_fence_save_v1");
      const ret = new PostgresDingTalkCompanyRepository(hold.database, f.key).retire(f.request({ corpId: f.selection.corpId, eventTime: await f.time() }));
      try {
        await hold.seen;
        const doing = op === "accept" ? f.accept(val) : op === "begin" ? f.consent.begin(f.request({ selection: f.scope }))
          : op === "revoke" ? f.consent.revoke(f.request({ scopeDigest: grant.scopeDigest }))
            : op === "confirm" ? f.consent.confirm(f.request({ ...started, confirmed: true }), async () => { assert.fail("must not run"); })
              : f.current(job);
        const check = op === "current" ? doing.then((v) => assert.equal(v, null)) : assert.rejects(doing, changed);
        await assertWaiting(f); hold.release(); await ret; await check;
      } finally { hold.release(); await ret.catch(() => {}); }
    });
  }
  for (const op of ["begin", "accept", "claim", "maintain"]) {
    await inboundFixture(async (f) => {
      await f.inbound(); await f.accept(await f.message()); await f.consent.begin(f.request({ selection: f.scope }));
      await f.sql("UPDATE data.app_dingtalk_inbound_attempts SET expires_at=clock_timestamp()-interval '1 second' WHERE app_identity=$1", [f.identity]);
      const hold = holdQuery(f.database, "dingtalk_inbound_attempt_cleanup_v1");
      const consent = new PostgresDingTalkInboundConsentRepository(hold.database, f.key), inbox = new PostgresDingTalkInboundInboxRepository(hold.database, f.key);
      const cand = await f.message();
      const doing = op === "begin" ? consent.begin(f.request({ selection: f.scope })) : op === "accept" ? inbox.accept(f.request({ candidate: cand })) : inbox[op](f.request());
      const settled = doing.then((v) => ({ v }), (error) => ({ error }));
      try {
        await hold.seen;
        const retired = f.companies.retire(f.request({ corpId: f.selection.corpId, eventTime: await f.time() })).then((v) => ({ v }), (error) => ({ error }));
        await assertWaiting(f, "DELETE FROM data.app_dingtalk_company_grants%");
        hold.release(); const [a, b] = await Promise.all([settled, retired]);
        assert.equal(b.error, undefined, `${op} must not deadlock retirement`);
        if (a.error) assert.equal(a.error.status, 409);
      } finally { hold.release(); await settled; }
    });
  }
});

integration("WeCom company consent, encryption, routes, retirement, suite token leases, and lifecycle maintenance", async () => {
  const { client, database, sql } = await connectorDatabase("wecom-company-test");
  const spaces = [0, 1].map(() => `wecom-test-${randomUUID()}`);
  const app = { suiteId: `ww${randomUUID().replaceAll("-", "")}`, eventKeyDigest: "a".repeat(64) }, identity = wecomAppIdentity(app);
  const mat = "wecom-company-test-encryption", grant = { corpId: "wpOpaqueCompany", agentId: 1000001, permanentCode: "private-permanent-fixture" };
  const installs = new PostgresWeComInstallRepository(database, mat), companies = new PostgresWeComCompanyRepository(database, mat);
  const credentials = new PostgresAppCredentialRepository(database, mat), apps = new PostgresAppRepository(database);
  const req = (extra) => ({ requestId: randomUUID(), app, actorUserId: "owner", ...extra });
  const time = async () => (await sql("SELECT clock_timestamp() AS at")).rows[0].at.toISOString();
  const begin = (i = 0, extra = {}) => installs.begin(req({ spaceId: spaces[i], ...extra }));
  const prepare = async (i = 0, extra = {}) => { const a = await begin(i); await installs.take(req(a)); await installs.prepare(req({ ...a, grant, ...extra })); return a; };
  const confirm = (a, i = 0, extra = {}) => installs.confirm(req({ ...a, spaceId: spaces[i], members: ["MemberOne"], confirmed: true, ...extra }));
  const resolve = (i = 0) => companies.resolve(req({ spaceId: spaces[i] }));
  try {
    await seedConnectorSpaces(sql, spaces, "wecom", "WeCom", [["owner", "owner"], ["member", "member"]]);
    await assert.rejects(begin(0, { actorUserId: "member" }), (e) => e.status === 404);
    const first = await begin();
    assert.match(first.state, /^[a-f0-9]{64}$/);
    const takes = await Promise.allSettled([installs.take(req(first)), installs.take(req(first))]);
    assert.equal(takes.filter((r) => r.status === "fulfilled").length, 1);

    await credentials.put({ requestId: randomUUID(), spaceId: spaces[0], providerId: "wecom", actorUserId: "owner", fields: { webhookKey: "old-wh" }, policy: { allowed: ["webhookKey"] }, at: new Date().toISOString() });
    const pending = await prepare();
    assert.equal((await credentials.resolve({ requestId: randomUUID(), spaceId: spaces[0], providerId: "wecom" })).values.webhookKey, "old-wh");
    await assert.rejects(confirm(pending, 1), changed);
    await assert.rejects(confirm(pending, 0, { members: ["@ALL"] }), changed);
    const beforeTime = await time();
    await confirm(pending);
    const live = await resolve();
    assert.deepEqual([live.permanentCode, live.members], [grant.permanentCode, ["memberone"]]);
    assert.equal(await credentials.resolve({ requestId: randomUUID(), spaceId: spaces[0], providerId: "wecom" }), null);

    // Primary routes & connectorEventRoutes binding check.
    const ref = await wecomRecipientRef(live, "memberone");
    const routeIn = { corpId: grant.corpId, agentId: grant.agentId, memberId: "MemberOne", eventTime: await time() };
    assert.equal((await companies.routes(req(routeIn))).length, 1);
    assert.deepEqual(await companies.routes(req({ ...routeIn, eventTime: beforeTime })), []);
    const ch = `channel-${randomUUID()}`;
    await sql(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at) VALUES($1,$2,'co',$1,'open',$1||':rank',1,now(),now())`, [ch, spaces[0]]);
    await sql(`INSERT INTO data.app_source_relations(relation_id,space_id,connection_id,channel_id,source_kind,source_ref,features_json,version,created_by,created_at,updated_at) VALUES($1,$2,$2||':wecom',$3,'repository',$4,'["messages"]',1,'owner',now(),now())`, [randomUUID(), spaces[0], ch, `wecom:${ref}`]);
    const evRoute = { requestId: randomUUID(), connectionId: live.connectionId, sourceRef: `wecom:${ref}`, limit: 32, wecomBinding: { appIdentity: live.appIdentity, companyDigest: live.companyDigest, grantGeneration: live.grantGeneration } };
    assert.equal((await apps.connectorEventRoutes(evRoute)).length, 1);
    assert.equal((await apps.connectorEventRoutes({ ...evRoute, wecomBinding: { ...evRoute.wecomBinding, companyDigest: "f".repeat(64) } })).length, 0);

    // Retirement, tamper, suite token lease, and lifecycle maintenance.
    await assert.rejects(new PostgresWeComCompanyRepository(database, "wrong").resolve(req({ spaceId: spaces[0] })), corrupt);
    const p1 = await prepare(1), et = await time();
    await companies.retire(req({ corpId: grant.corpId, eventTime: et }));
    assert.deepEqual([await resolve(), await companies.current(req({ installation: live })), (await apps.connectorEventRoutes(evRoute)).length], [null, false, 0]);
    await assert.rejects(confirm(p1, 1), changed);

    const tokRace = await Promise.allSettled([companies.suiteToken(req()), companies.suiteToken(req())]);
    assert.equal(tokRace.filter((r) => r.status === "fulfilled").length, 1);
    const tokLease = tokRace.find((r) => r.status === "fulfilled").value;
    await companies.saveSuiteToken(req({ ...tokLease, value: "private-suite-token", expiresIn: 7200 }));
    assert.deepEqual(await companies.suiteToken(req()), { value: "private-suite-token" });
    await assert.rejects(companies.saveSuiteToken(req({ ...tokLease, value: "stale", expiresIn: 7200 })), changed);

    await sql("UPDATE data.app_wecom_company_lifecycle SET changed_at=clock_timestamp()-interval '1 second' WHERE app_identity=$1", [identity]);
    await prepare(0); const keep = await prepare(1);
    await client.query("SELECT pg_advisory_lock(728194)");
    try {
      await sql("UPDATE data.app_wecom_install_attempts SET expires_at=clock_timestamp()-interval '1 second' WHERE space_id=$1", [spaces[0]]);
      const maint = await runLifecycleMaintenance(client, parseLifecycleOptions(["--batch-size=1", "--max-rows=2"]));
      assert.equal(maint.deletedExpiredWeComInstallAttempts, 1);
      assert.equal((await installs.prepared(req(keep))).spaceId, spaces[1]);
    } finally { await client.query("SELECT pg_advisory_unlock(728194)").catch(() => {}); }
  } finally {
    for (const t of ["app_wecom_company_lifecycle", "app_wecom_suite_tokens"]) await sql(`DELETE FROM data.${t} WHERE app_identity=$1`, [identity]);
    for (const t of ["app_source_relations", "app_connector_connections", "channels", "space_deletions", "space_members"]) await sql(`DELETE FROM data.${t} WHERE space_id=ANY($1::text[])`, [spaces]);
    await database.close?.(); await client.end();
  }
});
