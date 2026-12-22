import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { cleanupSpaceRowsAndClose } from "./pg-seed.fixture.mjs";

import { teamsApp, teamsReference } from "../../hub/test/support/teams-fixture.mjs";
import { erasePrivateAccountRows } from "../dist/account-deletion-cleanup.js";
import {
  DatabaseCommitUnknownError,
  feishuAppIdentity,
  googleChatAppIdentity,
  MAIL_SNAPSHOT_KEY_PREFIX,
  PostgresAppCredentialRepository,
  PostgresAppRepository,
  PostgresDiscordLifecycleRepository,
  PostgresFeishuAppRepository,
  PostgresFeishuRoomRepository,
  PostgresGmailRoutingRepository,
  PostgresGoogleChatRoomRepository,
  PostgresMailSnapshotLeaseRepository,
  PostgresSentryEventRepository,
  PostgresTeamsRoomRepository,
  PostgresTelegramRoomRepository,
  teamsAppIdentity,
  teamsRoomId,
  telegramAppIdentity,
} from "../dist/index.js";
import { encryptSecretValue } from "../dist/secret-value-control.js";
import { withDropSchema, withIsolatedDb, withTestSchema } from "./pg-seed.fixture.mjs";
import {
  connectorDatabase,
  connectorSubscriptionChannel,
  integration,
} from "./postgres-database.fixture.mjs";
import { failingCommitDatabase } from "./space-secret-postgres.fixture.mjs";

const invalid = (e) => e.status === 409;

async function seedRoomSpaces(sql, spaces, providerId, providerName, { status = "disconnected", authMode = "api-token" } = {}) {
  for (const space of spaces) {
    await sql(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at) VALUES ($1,'owner','owner',1,now(),now()),($1,'member','member',1,now(),now())`, [space]);
    await sql(`INSERT INTO data.app_connector_connections (space_id,connection_id,version,provider_id,provider_name,status,auth_mode,
      scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at)
      VALUES ($1,$1||':'||$2,1,$2,$3,$4,$5,'[]','[]','[]','[]','owner',$1||':generation',now(),now())`, [space, providerId, providerName, status, authMode]);
  }
}

integration("Feishu, Google Chat, Teams, and Telegram room bindings enforce challenges, limits, concurrency, removal, manual replacement, and routes", async () => {
  // 1. Feishu app tickets, tenant lifecycle, 20-room limit, concurrency, manual replacement, routes, and cleanup.
  {
    const { client, database, sql } = await connectorDatabase("feishu-company-test");
    const prefix = `feishu-test-${randomUUID()}`, spaces = [`${prefix}-a`, `${prefix}-b`];
    const app = { providerId: "feishu", appId: `cli_${randomUUID().replaceAll("-", "")}`, apiOrigin: "https://open.feishu.cn", eventKeyDigest: "a".repeat(64) };
    const identity = feishuAppIdentity(app), chatSpace = "tenantA/oc_AbCd";
    const rooms = new PostgresFeishuRoomRepository(database), authority = new PostgresFeishuAppRepository(database, "fixture-encryption-material");
    const credentials = new PostgresAppCredentialRepository(database, "fixture-encryption-material"), apps = new PostgresAppRepository(database);
    const req = (extra) => ({ requestId: randomUUID(), app, ...extra });
    const time = async () => (await sql("SELECT clock_timestamp() AS at")).rows[0].at.toISOString();
    const ev = async (extra) => req({ eventId: randomUUID(), eventTime: await time(), ...extra });
    const lifecycle = async (active, extra = {}) => authority.applyTenant(await ev({ tenantKey: "tenantA", active, ...extra }));
    const begin = (i = 0, extra = {}) => rooms.begin(req({ spaceId: spaces[i], actorUserId: "owner", chatSpace, ...extra }));
    const confirm = async (a, extra = {}) => rooms.confirm(req({ chatSpace: a.chatSpace, nonce: a.nonce, eventTime: await time(), ...extra }));
    try {
      await seedRoomSpaces(sql, spaces, "feishu", "Feishu");
      await assert.rejects(authority.ticket(req()), (e) => e.code === "feishu_ticket_missing");
      const t1 = await ev({ ticket: "private-feishu-ticket" }); await authority.acceptTicket(t1);
      const tRow = (await sql("SELECT * FROM data.app_feishu_tickets WHERE app_identity=$1", [identity])).rows[0];
      assert.doesNotMatch(JSON.stringify(tRow), /private-feishu-ticket/);
      await authority.acceptTicket({ ...t1, eventId: "older", eventTime: new Date(Date.parse(t1.eventTime) - 1000).toISOString(), ticket: "old" });
      assert.equal(await authority.ticket(req()), "private-feishu-ticket");
      await authority.acceptTicket(await ev({ ticket: "new-ticket" }));
      assert.equal(await authority.ticket(req()), "new-ticket");
      await sql("UPDATE data.app_feishu_tickets SET encrypted_value_json=$2::jsonb WHERE app_identity=$1", [identity, JSON.stringify(tRow.encrypted_value_json)]);
      await assert.rejects(authority.ticket(req()), (e) => e.code === "secret_authority_corrupt");
      await assert.rejects(begin(), invalid);

      await lifecycle(true);
      await assert.rejects(begin(0, { actorUserId: "member" }), (e) => e.status === 404);
      const raced = await Promise.allSettled((await Promise.all([begin(0), begin(1)])).map((a) => confirm(a)));
      assert.equal(raced.filter((r) => r.status === "fulfilled").length, 1);
      const winner = raced.find((r) => r.status === "fulfilled").value;
      const winIdx = winner.spaceId === spaces[0] ? 0 : 1;

      const ch = await connectorSubscriptionChannel(sql, spaces[winIdx], 1, "feishu");
      const readR = (extra) => apps.connectorEventRoutes({ requestId: randomUUID(), connectionId: winner.connectionId, sourceRef: "feishu:*", limit: 32, feishuBinding: { appIdentity: identity, chatSpace, grantGeneration: winner.grantGeneration, ...extra } });
      assert.deepEqual((await readR()).map((r) => r.channelId), [ch]);
      assert.equal((await readR({ grantGeneration: randomUUID() })).length, 0);

      // Out-of-order stop retires pre-stop grants; 20-room limit & cleanup.
      const stopEv = await ev({ tenantKey: "tenantA", active: false });
      await lifecycle(true, { eventTime: new Date(Date.parse(stopEv.eventTime) + 1).toISOString() });
      await authority.applyTenant(stopEv);
      assert.equal(await rooms.current(req({ binding: winner })), false);
      assert.equal((await readR()).length, 0);

      for (let i = 0; i < 20; i++) await confirm(await begin(0, { chatSpace: `tenantA/oc_Chat${i}` }));
      await assert.rejects(confirm(await begin(0, { chatSpace: "tenantA/oc_Chat20" })), (e) => e.code === "chat_room_limit");
      await rooms.unlink(req({ spaceId: spaces[0], actorUserId: "owner", chatSpace: "tenantA/oc_Chat0" }));
      assert.equal((await rooms.list(req({ spaceId: spaces[0] }))).length, 19);
      await credentials.put({ requestId: randomUUID(), spaceId: spaces[0], providerId: "feishu", actorUserId: "owner", fields: { appId: "m", appSecret: "s" }, policy: { allowed: ["appId", "appSecret"] }, at: new Date().toISOString() });
      await assert.rejects(rooms.cleanup({ requestId: randomUUID(), limit: 257 }), (e) => e.status === 400);
      await rooms.cleanup({ requestId: randomUUID(), limit: 1 });
    } finally {
      for (const t of ["app_feishu_tickets", "app_feishu_tenant_lifecycle", "app_feishu_room_lifecycle"]) await sql(`DELETE FROM data.${t} WHERE app_identity=$1`, [identity]);
      await cleanupSpaceRowsAndClose(sql, database, client, ["app_source_relations", "channels", "app_connector_credentials", "app_connector_connections", "space_deletions", "space_members"], spaces);
    }
  }

  // 2. Google Chat challenges, ABA, reconnect, removal, routing, lock-skipping cleanup (HUB-9B), and fanout bound.
  {
    const { client, database, sql } = await connectorDatabase("googlechat-room-test");
    const prefix = `chat-test-${randomUUID()}`, spaces = [`${prefix}-a`, `${prefix}-b`];
    const appId = String(Date.now()) + String(Math.floor(Math.random() * 1e6));
    const app = { appId, systemServiceAccountEmail: `service-${appId}@gcp-sa-gsuiteaddons.iam.gserviceaccount.com`, serviceAccountEmail: "fixture@app-project.iam.gserviceaccount.com" };
    const repo = new PostgresGoogleChatRoomRepository(database), apps = new PostgresAppRepository(database), creds = new PostgresAppCredentialRepository(database, "googlechat-test-material");
    const chatSpace = "spaces/AbC-opaque", req = (e) => ({ requestId: randomUUID(), app, ...e });
    const time = async () => new Date((await sql("SELECT clock_timestamp() AS at")).rows[0].at.getTime() + 1).toISOString();
    const begin = (i = 0, e = {}) => repo.begin(req({ spaceId: spaces[i], actorUserId: "owner", chatSpace, ...e }));
    const confirm = async (a, e = {}) => repo.confirm(req({ chatSpace, nonce: a.nonce, eventTime: await time(), ...e }));
    try {
      await seedRoomSpaces(sql, spaces, "googlechat", "Google Chat");
      await assert.rejects(begin(0, { actorUserId: "member" }), (e) => e.status === 404);
      const a0 = await begin();
      assert.match(a0.nonce, /^[A-Za-z0-9_-]{32}$/);
      assert.doesNotMatch(JSON.stringify((await sql("SELECT * FROM data.app_googlechat_link_attempts WHERE space_id=$1", [spaces[0]])).rows[0]), new RegExp(a0.nonce));
      await assert.rejects(confirm(a0, { chatSpace: "spaces/Other" }), invalid);
      const pRace = await Promise.allSettled([confirm(a0), confirm(a0), confirm(a0)]);
      assert.equal(pRace.filter((r) => r.status === "fulfilled").length, 1);
      const bound = pRace.find((r) => r.status === "fulfilled").value;
      assert.equal((await repo.resolve(req({ spaceId: spaces[0] }))).grantGeneration, bound.grantGeneration);
      await assert.rejects(begin(1), invalid);

      // Reconnect, removal, routing, and fanout bound.
      const ch1 = await connectorSubscriptionChannel(sql, spaces[0], 1, "googlechat");
      const routes = (b, extra = {}) => apps.connectorEventRoutes({ requestId: randomUUID(), connectionId: b.connectionId, sourceRef: "googlechat:*", limit: 2, googleChatBinding: { appIdentity: googleChatAppIdentity(app), chatSpace: b.chatSpace, grantGeneration: b.grantGeneration }, ...extra });
      assert.deepEqual((await routes(bound)).map((r) => r.channelId), [ch1]);
      const remAt = await time();
      await repo.remove(req({ chatSpace, eventTime: remAt }));
      assert.deepEqual([await repo.current(req({ binding: bound })), await routes(bound)], [false, []]);
      const renewed = await confirm(await begin());
      await repo.remove(req({ chatSpace, eventTime: remAt }));
      assert.equal(await repo.current(req({ binding: renewed })), true);
      await connectorSubscriptionChannel(sql, spaces[0], 2, "googlechat");
      await connectorSubscriptionChannel(sql, spaces[0], 3, "googlechat");
      await assert.rejects(routes(renewed), (e) => e.status === 503);

      // HUB-9B: lock-skipping expiry cleanup + bounds.
      await begin(1, { chatSpace: "spaces/Another" });
      await sql(`UPDATE data.app_googlechat_link_attempts SET started_at=statement_timestamp()-interval '4 minutes',expires_at=statement_timestamp()-interval '1 minute' WHERE space_id=$1`, [spaces[1]]);
      const id = googleChatAppIdentity(app);
      await sql(`INSERT INTO data.app_googlechat_room_lifecycle(app_identity,chat_space,removed_at) VALUES ($1,'spaces/OldA',now()-interval '2 days'),($1,'spaces/OldB',now()-interval '2 days'),($1,'spaces/Fresh',now())`, [id]);
      let release, locked; const holding = new Promise((r) => { locked = r; }), finish = new Promise((r) => { release = r; });
      const lost = database.transaction({ requestId: randomUUID(), operation: "chat-test.lost" }, async (tx) => {
        await tx.query({ name: "l1", text: "SELECT connection_id FROM data.app_googlechat_link_attempts WHERE space_id=$1 FOR UPDATE", values: [spaces[1]], maxRows: 1 });
        await tx.query({ name: "l2", text: "SELECT chat_space FROM data.app_googlechat_room_lifecycle WHERE app_identity=$1 AND chat_space='spaces/OldA' FOR UPDATE", values: [id], maxRows: 1 });
        locked(); await finish;
      });
      let calls = 0;
      const replaying = new PostgresGoogleChatRoomRepository({ cacheMode: "disabled", transaction: (ctx, cb) => (calls++ === 0 ? Promise.reject(new Error("Query read timeout")) : database.transaction(ctx, cb)) });
      try {
        await Promise.race([holding, lost]);
        await replaying.cleanup({ requestId: randomUUID(), limit: 1 });
        assert.equal(calls, 2);
        assert.equal((await sql("SELECT count(*) FROM data.app_googlechat_link_attempts WHERE space_id=$1", [spaces[1]])).rows[0].count, "1");
      } finally { release(); await lost; }
      await repo.cleanup({ requestId: randomUUID(), limit: 1 });
      assert.equal((await sql("SELECT count(*) FROM data.app_googlechat_link_attempts WHERE space_id=$1", [spaces[1]])).rows[0].count, "0");
      for (const limit of [0, -1, 257, 1.5]) await assert.rejects(repo.cleanup({ requestId: randomUUID(), limit }), (e) => e.status === 400);

      // Manual credential edit replaces native mode.
      await creds.put({ requestId: randomUUID(), spaceId: spaces[0], providerId: "googlechat", actorUserId: "owner", fields: { webhookUrl: "https://chat.googleapis.com/v1/spaces/x/messages?key=k" }, policy: { allowed: ["webhookUrl"] }, at: new Date().toISOString() });
      assert.deepEqual([await repo.current(req({ binding: renewed })), await repo.resolve(req({ spaceId: spaces[0] }))], [false, null]);
    } finally {
      await sql("DELETE FROM data.app_googlechat_room_lifecycle WHERE app_identity=$1", [googleChatAppIdentity(app)]);
      await cleanupSpaceRowsAndClose(sql, database, client, ["app_source_relations", "channels", "app_connector_credentials", "app_connector_connections", "space_deletions", "space_members"], spaces);
    }
  }

  // 3. Teams & Telegram room lifecycle, routing, and manual credential replacement.
  {
    const { client, database, sql } = await connectorDatabase("teams-telegram-test");
    const tSpaces = [randomUUID(), randomUUID()], gSpaces = [randomUUID(), randomUUID()];
    const tApp = { ...teamsApp, appId: randomUUID() }, tRepo = new PostgresTeamsRoomRepository(database), room = await teamsRoomId(teamsReference);
    const tgApp = { providerId: "telegram", botId: String(100000 + Math.floor(Math.random() * 899999)), eventKeyDigest: "b".repeat(64) }, tgRepo = new PostgresTelegramRoomRepository(database);
    const apps = new PostgresAppRepository(database), creds = new PostgresAppCredentialRepository(database, "room-fixture-material");
    const tIn = (f) => ({ requestId: randomUUID(), app: tApp, ...f });
    const tgIn = (f) => ({ requestId: randomUUID(), app: tgApp, ...f });
    const tTime = async () => new Date((await sql("SELECT clock_timestamp() AS at")).rows[0].at.getTime() + 1).toISOString();
    const tgTime = async () => (await sql("SELECT date_trunc('second',clock_timestamp()) AS at")).rows[0].at.toISOString();
    try {
      await seedRoomSpaces(sql, tSpaces, "teams", "Microsoft Teams");
      await seedRoomSpaces(sql, gSpaces, "telegram", "Telegram");

      // Teams
      const ta = await tRepo.begin(tIn({ spaceId: tSpaces[0], actorUserId: "owner", chatSpace: "pending" }));
      await assert.rejects(tRepo.confirm(tIn({ chatSpace: room, nonce: ta.nonce, eventTime: await tTime(), teamsReference: { ...teamsReference, tenantId: randomUUID() } })));
      const tRace = await Promise.allSettled([0, 1, 2].map(async () => tRepo.confirm(tIn({ chatSpace: room, nonce: ta.nonce, eventTime: await tTime(), teamsReference }))));
      assert.equal(tRace.filter((r) => r.status === "fulfilled").length, 1);
      const tBound = tRace.find((r) => r.status === "fulfilled").value;
      assert.deepEqual(tBound.teamsReference, teamsReference);
      const tCh = await connectorSubscriptionChannel(sql, tSpaces[0], 1, "teams");
      const tRoutes = (b, ex = {}) => apps.connectorEventRoutes({ requestId: randomUUID(), connectionId: b.connectionId, sourceRef: "teams:*", limit: 2, teamsBinding: { appIdentity: teamsAppIdentity(tApp), chatSpace: b.chatSpace, grantGeneration: b.grantGeneration }, ...ex });
      assert.deepEqual((await tRoutes(tBound)).map((r) => r.channelId), [tCh]);
      await assert.rejects(tRoutes(tBound, { googleChatBinding: { appIdentity: "x", chatSpace: "spaces/1", grantGeneration: randomUUID() } }));
      await tRepo.unlink(tIn({ spaceId: tSpaces[0], actorUserId: "owner", chatSpace: room }));
      assert.equal(await tRepo.current(tIn({ binding: tBound })), false);
      const tNext = await tRepo.confirm(tIn({ chatSpace: room, nonce: (await tRepo.begin(tIn({ spaceId: tSpaces[0], actorUserId: "owner", chatSpace: "pending" }))).nonce, eventTime: await tTime(), teamsReference }));
      await creds.put({ requestId: randomUUID(), spaceId: tSpaces[0], providerId: "teams", actorUserId: "owner", fields: { webhookUrl: "https://fixture.webhook.office.com/p" }, policy: { allowed: ["webhookUrl"] }, at: await tTime() });
      assert.deepEqual([await tRepo.current(tIn({ binding: tNext })), await tRepo.resolve(tIn({ spaceId: tSpaces[0] }))], [false, null]);

      // Telegram
      for (const badRoom of ["100", "-01", "-9999999999999999", "-0", "@group"]) {
        await assert.rejects(tgRepo.begin(tgIn({ spaceId: gSpaces[0], chatSpace: badRoom, actorUserId: "owner" })), { status: 400 });
      }
      const tgChat = "-100123456789";
      const tgRaced = await Promise.allSettled((await Promise.all([0, 1].map((i) => tgRepo.begin(tgIn({ spaceId: gSpaces[i], chatSpace: tgChat, actorUserId: "owner" }))))).map(async (a) => tgRepo.confirm(tgIn({ chatSpace: tgChat, nonce: a.nonce, eventTime: await tgTime() }))));
      assert.equal(tgRaced.filter((r) => r.status === "fulfilled").length, 1);
      const tgBound = tgRaced.find((r) => r.status === "fulfilled").value;
      const tgWinSpace = tgBound.spaceId;
      for (let i = 1; i <= 19; i++) {
        const a = await tgRepo.begin(tgIn({ spaceId: tgWinSpace, chatSpace: `-${i}`, actorUserId: "owner" }));
        await tgRepo.confirm(tgIn({ chatSpace: `-${i}`, nonce: a.nonce, eventTime: await tgTime() }));
      }
      await assert.rejects(tgRepo.confirm(tgIn({ chatSpace: "-21", nonce: (await tgRepo.begin(tgIn({ spaceId: tgWinSpace, chatSpace: "-21", actorUserId: "owner" }))).nonce, eventTime: await tgTime() })), (e) => e.code === "chat_room_limit");
      await tgRepo.unlink(tgIn({ spaceId: tgWinSpace, actorUserId: "owner", chatSpace: "-1" }));
      assert.equal((await tgRepo.list(tgIn({ spaceId: tgWinSpace }))).length, 19);
      const tgCh = await connectorSubscriptionChannel(sql, tgWinSpace, 1, "telegram");
      const tgRoutes = () => apps.connectorEventRoutes({ requestId: randomUUID(), connectionId: tgBound.connectionId, sourceRef: "telegram:*", limit: 32, telegramBinding: { appIdentity: telegramAppIdentity(tgApp), chatSpace: tgChat, grantGeneration: tgBound.grantGeneration } });
      assert.deepEqual((await tgRoutes()).map((r) => r.channelId), [tgCh]);
      const remAt = await tgTime();
      await tgRepo.remove(tgIn({ chatSpace: tgChat, eventTime: remAt }));
      assert.deepEqual([await tgRepo.current(tgIn({ binding: tgBound })), await tgRoutes()], [false, []]);
    } finally {
      await sql("DELETE FROM data.app_teams_room_lifecycle WHERE app_identity=$1", [teamsAppIdentity(tApp)]);
      await sql("DELETE FROM data.app_telegram_room_lifecycle WHERE app_identity=$1", [telegramAppIdentity(tgApp)]);
      for (const t of ["app_source_relations", "channels", "app_connector_credentials", "app_connector_connections", "space_members"]) {
        await sql(`DELETE FROM data.${t} WHERE space_id=ANY($1::text[])`, [[...tSpaces, ...gSpaces]]);
      }
      await database.close?.(); await client.end();
    }
  }
});

integration("Discord lifecycle: revocations, authorization events, lock contention, refresh retention, and >50 overflow", () =>
  withDropSchema("discord", async ({ client, sql, database }) => {
    const appId = "123456789012345678", userId = "323456789012345678", guildId = "223456789012345678";
    const started = "2026-10-04T20:00:00.000Z", revoked = "2026-10-04T20:01:00.000Z";
    const fields = { oauthClientId: appId, oauthGuildId: guildId, oauthUserId: userId, oauthToken: "private-access", oauthRefreshToken: "private-refresh", oauthExpiresAt: "1791154800000", oauthScopes: "bot identify", botToken: null };
    const policy = { allowed: Object.keys(fields) };
    await sql(`CREATE TABLE data.space_members(space_id text,user_id text,role text)`);
    await sql(`CREATE TABLE data.space_deletions(space_id text)`);
    await sql(`CREATE TABLE data.app_connector_connections(connection_id text PRIMARY KEY,space_id text,provider_id text,status text,version bigint,search_rank_sequence text,created_by text,created_at timestamptz,updated_at timestamptz,last_checked_at timestamptz,error text)`);
    await sql(`CREATE TABLE data.app_connector_credentials(connection_id text PRIMARY KEY,space_id text,field_names_json jsonb,encrypted_value_json jsonb,version bigint,updated_by text,created_at timestamptz,updated_at timestamptz)`);
    for (const m of ["0140_expand_connector_oauth_installations.sql", "0141_expand_vercel_event_scope.sql", "0142_expand_sentry_installation_binding.sql", "0144_expand_sentry_event_receipts.sql", "0153_expand_discord_installation_lifecycle.sql", "0202_expand_slack_workspace_claims.sql"]) {
      await client.query("BEGIN");
      await sql(await readFile(new URL(`../migrations/${m}`, import.meta.url), "utf8"));
      await client.query("COMMIT");
    }
    const creds = new PostgresAppCredentialRepository(database, "fixture-encryption-key"), lc = new PostgresDiscordLifecycleRepository(database);
    const install = async (space, opts = {}) => {
      const vals = { ...fields, ...opts.fields };
      const snap = opts.snapshot ?? await creds.installationSnapshot({ requestId: randomUUID(), spaceId: space, actorUserId: "owner", providerId: "discord" });
      return (opts.repository ?? creds).put({ requestId: randomUUID(), spaceId: space, providerId: "discord", actorUserId: "owner", fields: vals, policy, at: new Date().toISOString(), expectedInstallationSnapshot: snap, oauthInstallation: { appClientId: vals.oauthClientId, installationId: vals.oauthGuildId, eventScopeId: vals.oauthUserId, discordAuthorizedAt: opts.startedAt ?? started } });
    };
    const create = async (space, opts = {}) => {
      await sql(`INSERT INTO data.space_members VALUES($1,'owner','owner')`, [space]);
      await sql(`INSERT INTO data.app_connector_connections(connection_id,space_id,provider_id,status,version,search_rank_sequence,created_by,created_at,updated_at) VALUES($1||':discord',$1,'discord','configured',1,$2,'owner',now(),now())`, [space, `${space}-gen`]);
      return install(space, opts);
    };
    const ev = (extra = {}) => lc.receive({ requestId: randomUUID(), appClientId: appId, userId, type: "APPLICATION_DEAUTHORIZED", eventAt: revoked, ...extra });
    const res = (space) => creds.resolve({ requestId: randomUUID(), spaceId: space, providerId: "discord" });

    assert.equal((await ev({ type: "APPLICATION_AUTHORIZED", guildId })).matched, 0);
    await create("selected"); await create("same-human");
    await create("other-user", { fields: { oauthUserId: "423456789012345678" } });
    await create("other-app", { fields: { oauthClientId: "523456789012345678" } });
    assert.equal((await ev({ type: "APPLICATION_AUTHORIZED", guildId })).matched, 2);
    assert.deepEqual([(await ev()).matched, (await ev()).matched], [2, 0]);
    assert.deepEqual([await res("selected"), await res("same-human")], [null, null]);
    assert.ok(await res("other-user") && await res("other-app"));

    // Post-revoke fence & new Connect survival + rotating refresh retains authorization time.
    await assert.rejects(create("pending"), (e) => e.code === "installation_revoked");
    await install("pending", { startedAt: "2026-10-04T20:02:00Z" });
    assert.equal((await ev()).matched, 0);
    const orig = await res("pending");
    await creds.put({ requestId: randomUUID(), spaceId: "pending", providerId: "discord", actorUserId: "hub", fields: { oauthToken: "rot", oauthRefreshToken: "rot-r" }, policy, at: new Date().toISOString(), asHub: true, expectedVersion: orig.version });
    assert.equal((await ev({ eventAt: "2026-10-04T20:03:00Z" })).matched, 1);

    // Space deletion, invalid inputs, cached refusal, and >50 overflow retirement.
    await create("deleted", { startedAt: "2026-10-04T20:04:00Z" });
    await sql(`INSERT INTO data.space_deletions VALUES ('deleted')`);
    assert.equal((await ev({ eventAt: "2026-10-04T20:05:00Z" })).matched, 0);
    await assert.rejects(ev({ userId: "bad" }), (e) => e.status === 400);
    assert.throws(() => new PostgresDiscordLifecycleRepository({ cacheMode: "enabled" }), (e) => e.status === 500);

    await create("bounded", { fields: { oauthUserId: "623456789012345678" } });
    await sql(`INSERT INTO data.app_connector_connections SELECT 'overflow-'||n||':discord','overflow-'||n,provider_id,status,version,'overflow-'||n,created_by,created_at,updated_at,last_checked_at,error FROM data.app_connector_connections CROSS JOIN generate_series(1,150) n WHERE space_id='bounded'`);
    await sql(`INSERT INTO data.app_connector_credentials SELECT 'overflow-'||n||':discord','overflow-'||n,field_names_json,encrypted_value_json,version,updated_by,created_at,updated_at FROM data.app_connector_credentials CROSS JOIN generate_series(1,150) n WHERE space_id='bounded'`);
    await sql(`INSERT INTO data.app_connector_oauth_installations SELECT 'overflow-'||n||':discord','overflow-'||n,provider_id,app_client_id,installation_id,credential_version,updated_at,event_scope_id,gen_random_uuid(),discord_authorized_at FROM data.app_connector_oauth_installations CROSS JOIN generate_series(1,150) n WHERE space_id='bounded'`);
    assert.equal((await ev({ userId: "623456789012345678" })).matched, 151);
  }));

integration("Gmail routing: OAuth, multi-poller, credential changes, signals, lock-skipping claim, account erasure, poll index, and lost COMMIT reconciliation", async () => {
  const withGmail = async (run) => {
    const { client, database, sql } = await connectorDatabase("gmail-routing-test");
    const spaceId = `gmail-test-${randomUUID()}`, connectionId = `${spaceId}:gmail`, generation = randomUUID();
    const repo = new PostgresGmailRoutingRepository(database, "fixture-encryption-key");
    const selection = { address: "private@example.com", account: "ca_fixture", owner: "user:owner", oauthVerifier: "private-verifier", appIdentity: "fixture-app" };
    const mailbox = { address: selection.address, account: selection.account, owner: selection.owner };
    try {
      await sql(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) VALUES($1,'owner','owner',1,now(),now()),($1,'viewer','viewer',1,now(),now())`, [spaceId]);
      await sql(`INSERT INTO data.app_connector_connections(space_id,connection_id,version,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at)
        VALUES($1,$2,1,'gmail','Gmail','configured','oauth','[]','[]','[]','[]','owner',$3,now(),now())`, [spaceId, connectionId, generation]);
      const env = await encryptSecretValue("fixture-encryption-key", `app-connection:${connectionId}`, "credentials", 1, JSON.stringify({ mailboxes: JSON.stringify([mailbox]), composioApiKey: "fixture-api-key" }));
      await sql(`INSERT INTO data.app_connector_credentials(connection_id,space_id,field_names_json,encrypted_value_json,version,updated_by,created_at,updated_at) VALUES($1,$2,'["mailboxes","composioApiKey"]',$3::jsonb,1,'owner',now(),now())`, [connectionId, spaceId, JSON.stringify(env)]);
      const create = (ch = {}) => repo.create({ spaceId, userId: "owner", credentialVersion: 1, generation, mailboxDigest: "mailbox-digest", tokenDigest: "signal-digest", nonceDigest: "nonce-digest", selection, historyId: "0", ...ch });
      const activate = async () => { const id = await create(); await repo.activate(await repo.consumeOAuth(id, "owner", "nonce-digest"), "private-refresh-token", "100", new Date(Date.now() + 86400000).toISOString()); return id; };
      const creds = new PostgresAppCredentialRepository(database, "fixture-encryption-key");
      const put = (fields) => creds.put({ requestId: randomUUID(), spaceId, providerId: "gmail", actorUserId: "owner", fields, policy: { allowed: ["mailboxes", "composioApiKey"] }, at: new Date().toISOString() });
      await run({ repo, database, sql, create, activate, put, mailbox, spaceId, connectionId });
    } finally {
      await cleanupSpaceRowsAndClose(sql, database, client, ["app_gmail_routes", "app_connector_credentials", "app_connector_connections", "space_members"], spaceId);
    }
  };

  await withGmail(async ({ repo, create, activate, put, mailbox, sql, spaceId }) => {
    await assert.rejects(create({ userId: "viewer" }));
    const active = await activate(), pending = await create();
    const raced = await Promise.allSettled([repo.consumeOAuth(pending, "owner", "nonce-digest"), repo.consumeOAuth(pending, "owner", "nonce-digest")]);
    assert.equal(raced.filter((r) => r.status === "fulfilled").length, 1);
    assert.doesNotMatch(JSON.stringify((await sql("SELECT * FROM data.app_gmail_routes WHERE space_id=$1", [spaceId])).rows), /private@example|private-refresh-token|private-verifier/);
    await assert.rejects(repo.list(spaceId, "viewer"));

    // Signals, staging, heartbeat, lease expiry, pagination budget, and blocked erasure.
    await repo.signal("signal-digest");
    const [job] = await repo.claim();
    assert.deepEqual([await repo.current(job), (await repo.claim()).length], [true, 0]);
    await repo.stage(job, ["abcdef1234567890"], "100", "page-two");
    await repo.stage(job, ["abcdef1234567890"], "100", "page-two");
    assert.deepEqual(await repo.pending(job), ["abcdef1234567890"]);
    await repo.heartbeat(job);
    await repo.renewed(job, new Date(Date.now() + 86400000).toISOString());
    await repo.delivered(job, "abcdef1234567890");
    await repo.finish(job, "continue");
    await sql("UPDATE data.app_gmail_routes SET available_at=now()-interval '1 second' WHERE route_id=$1", [active]);
    const [j2] = await repo.claim();
    await sql("UPDATE data.app_gmail_routes SET lease_until=now()-interval '1 second' WHERE route_id=$1", [active]);
    assert.equal(await repo.current(j2), false);
    await repo.finish(j2, "blocked");
    assert.equal((await repo.list(spaceId, "owner")).find((r) => r.id === active).enabled, true);

    // Adding mailbox preserves listener; shared key change retires all.
    const other = { address: "other@example.com", account: "ca_second", owner: "user:owner" };
    await put({ mailboxes: JSON.stringify([mailbox, other]) });
    assert.equal((await repo.list(spaceId, "owner")).find((r) => r.id === active).credentialVersion, 2);
    await put({ composioApiKey: "replacement-key" });
    assert.equal((await repo.list(spaceId, "owner")).filter((r) => r.enabled).length, 0);
  });

  // Poller lifecycle, account closure erasure, poll partial index, and lost COMMIT reconciliation (HUB-J0 / HUB-90).
  await withGmail(async ({ repo, database, create, sql, spaceId, connectionId }) => {
    const userId = `closing-${randomUUID()}`;
    await sql("INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) VALUES($1,$2,'admin',1,now(),now())", [spaceId, userId]);
    try {
      const id = await create({ userId, selection: { address: "private@example.com", account: "ca_fixture", owner: `user:${userId}`, oauthVerifier: "p", appIdentity: "app" } });
      await repo.activate(await repo.consumeOAuth(id, userId, "nonce-digest"), "ref", "100", new Date(Date.now() + 86400000).toISOString());
      await repo.signal("signal-digest"); const [job] = await repo.claim();
      await sql("INSERT INTO data.account_deletion_fences(user_id,request_id,committed) VALUES($1,$2,true)", [userId, randomUUID()]);
      assert.equal(await repo.current(job), false);
      await database.transaction({ requestId: randomUUID(), operation: "test.erase" }, (tx) => erasePrivateAccountRows(tx, userId));
      assert.equal((await sql("SELECT count(*)::int AS n FROM data.app_gmail_routes WHERE created_by=$1", [userId])).rows[0].n, 0);
    } finally { await sql("DELETE FROM data.account_deletion_fences WHERE user_id=$1", [userId]); }

    // Lost COMMIT on cleanup, claim, polled, finish (HUB-J0).
    const { database: cleanDb, state: cleanSt } = failingCommitDatabase({ applicationName: "xmatrix-gmail-cleanup", writePattern: /DELETE FROM data\.app_gmail_routes/u });
    const cleanRepo = new PostgresGmailRoutingRepository(cleanDb, "fixture-encryption-key");
    assert.deepEqual(await cleanRepo.cleanup(), []);
    const exp = await create();
    await sql("UPDATE data.app_gmail_routes SET created_at=now()-interval '11 minutes' WHERE route_id=$1", [exp]);
    assert.deepEqual((await cleanRepo.cleanup()).map((r) => r.route_id), [exp]);
    assert.deepEqual([cleanSt.writes, cleanSt.commits], [1, 1]);
    const expRb = await create();
    await sql("UPDATE data.app_gmail_routes SET created_at=now()-interval '11 minutes' WHERE route_id=$1", [expRb]);
    cleanSt.writes = 0; cleanSt.commits = 0; cleanSt.rollback = true;
    await assert.rejects(() => cleanRepo.cleanup(), DatabaseCommitUnknownError);

    const pollId = await create({ mode: "poll" });
    await repo.activate(await repo.consumeOAuth(pollId, "owner", "nonce-digest"), "ref", "100", undefined, { token: { accessToken: "tok", expiresAt: Date.now() + 3600000 }, fingerprint: "10,7,8,6" });
    const { database: claimDb } = failingCommitDatabase({ applicationName: "xmatrix-gmail-claim", writePattern: /UPDATE data\.app_gmail_routes r SET lease_id=/u });
    const [claimed] = await new PostgresGmailRoutingRepository(claimDb, "fixture-encryption-key").claim();
    assert.equal(claimed.id, pollId);
    const { database: polledDb } = failingCommitDatabase({ applicationName: "xmatrix-gmail-polled", writePattern: /SET wake_version=wake_version\+CASE/u });
    await new PostgresGmailRoutingRepository(polledDb, "fixture-encryption-key").polled(claimed, "11,8,9,7");
    assert.equal(claimed.pendingWake, true);
    const { database: finDb } = failingCommitDatabase({ applicationName: "xmatrix-gmail-finish", writePattern: /SET lease_id=NULL,lease_until=NULL/u });
    await new PostgresGmailRoutingRepository(finDb, "fixture-encryption-key").finish(claimed, "done");

    // Partial poll index check across 2000 routes.
    await sql(`INSERT INTO data.app_gmail_routes(route_id,space_id,connection_id,credential_version,connection_generation,created_by,mailbox_digest,token_digest,oauth_nonce_digest,oauth_consumed,expires_at,renew_at,encrypted_value_json,history_id,enabled,wake_version,processed_version,attempts,available_at,notification_mode,next_poll_at)
      SELECT $1||'-'||n,$1,$2,1,'1','owner','mbox-'||n,'tok-'||n,'nonce-'||n,true,CASE WHEN n%2=0 THEN now()+interval '5 days' END,CASE WHEN n%2=0 THEN now()+interval '1 day' END,'{}'::jsonb,'1',true,1,1,0,
        CASE WHEN n=3 THEN now()-interval '1 minute' ELSE now()+interval '10 minutes' END,CASE WHEN n%2=0 THEN 'native' ELSE 'poll' END,
        CASE WHEN n%2=1 THEN CASE WHEN n=3 THEN now()-interval '1 minute' ELSE now()+interval '10 minutes' END END FROM generate_series(1,2000) n`, [spaceId, connectionId]);
    await sql("ANALYZE data.app_gmail_routes");
    let claimSql, claimValues;
    await new PostgresGmailRoutingRepository({ cacheMode: "disabled", transaction: async (_c, run) => run({ async query(q) { claimSql = q.text; claimValues = q.values; return []; } }) }, "fixture-encryption-key").claim();
    const walk = (n) => [n, ...(n.Plans ?? []).flatMap(walk)];
    const nodes = walk((await sql(`EXPLAIN (FORMAT JSON) ${claimSql}`, claimValues)).rows[0]["QUERY PLAN"][0].Plan);
    assert.equal(nodes.some((n) => n["Node Type"] === "Seq Scan" && n["Relation Name"] === "app_gmail_routes"), false);
    assert.equal(nodes.some((n) => n["Index Name"] === "app_gmail_routes_poll_idx"), true);
  });
});

integration("Sentry events: dedup, leases, grant fencing, retry exhaustion, 122-page fanout, backlog cap, and uncertain COMMIT reconciliation (HUB-BY)", async () => {
  const issue = { kind: "issue", action: "created", objectId: "42", projectId: "123", projectSlug: "test" };
  const withSentryEv = async (run) => {
    const { client, database, sql } = await connectorDatabase("sentry-event-test");
    const repo = new PostgresSentryEventRepository(database), spaceId = `sentry-event-${randomUUID()}`, connectionId = `${spaceId}:sentry`;
    const key = { appClientId: `test-${randomUUID()}`, appUuid: randomUUID(), installationId: randomUUID() }, generation = randomUUID(), nowIso = new Date().toISOString();
    const accept = (d = "a".repeat(64), id = issue) => repo.accept({ ...key, requestId: randomUUID(), deliveryDigest: d, identity: id });
    const claim = () => repo.claim({ ...key, requestId: randomUUID() });
    const finish = (job, outcome) => repo.finish({ ...job, requestId: randomUUID(), outcome });
    const current = (job) => repo.current({ ...job, requestId: randomUUID() });
    try {
      await sql(`INSERT INTO data.app_connector_connections(space_id,connection_id,version,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at) VALUES ($1,$2,1,'sentry','Sentry','configured','oauth','[]','[]','[]','[]','owner',$2,$3,$3)`, [spaceId, connectionId, nowIso]);
      await sql(`INSERT INTO data.app_connector_credentials(connection_id,space_id,field_names_json,encrypted_value_json,version,updated_by,created_at,updated_at) VALUES ($1,$2,'[]','{}',1,'owner',$3,$3)`, [connectionId, spaceId, nowIso]);
      await sql(`INSERT INTO data.app_connector_oauth_installations(connection_id,space_id,provider_id,app_client_id,installation_id,event_scope_id,credential_version,updated_at,grant_generation) VALUES ($1,$2,'sentry',$3,$4,$5,1,$6,$7::uuid)`, [connectionId, spaceId, key.appClientId, key.installationId, key.appUuid, nowIso, generation]);
      await run({ sql, database, repo, key, spaceId, connectionId, generation, accept, claim, finish, current });
    } finally {
      await sql("DELETE FROM data.app_sentry_event_receipts WHERE app_client_id=$1", [key.appClientId]);
      await sql("DELETE FROM data.app_sentry_installation_lifecycle WHERE app_client_id=$1", [key.appClientId]);
      for (const t of ["app_source_relations", "channels", "space_deletions", "app_connector_oauth_installations", "app_connector_credentials", "app_connector_connections", "space_members"]) await sql(`DELETE FROM data.${t} WHERE space_id LIKE $1`, [`${spaceId}%`]);
      await database.close?.(); await client.end();
    }
  };

  await withSentryEv(async ({ sql, database, key, spaceId, connectionId, generation, accept, claim, finish, current }) => {
    const res = await Promise.all([accept(), accept(), accept()]);
    assert.deepEqual([res.filter((r) => !r.reused).length, res.filter((r) => r.reused).length], [1, 2]);
    await assert.rejects(accept("b".repeat(64), { ...issue, title: "private" }), /Invalid Sentry/);
    const [old] = await claim();
    assert.equal((await claim()).length, 0);
    await sql("UPDATE data.app_sentry_event_jobs SET lease_until=now()-interval '1 second' WHERE app_client_id=$1", [key.appClientId]);
    assert.equal(await current(old), null);
    const [job] = await claim();
    await finish(old, "done");
    assert.deepEqual(await current(job), { credentialVersion: 1 });

    // Grant version/generation/disconnect/uninstall fencing.
    await sql("UPDATE data.app_connector_credentials SET version=2 WHERE connection_id=$1", [connectionId]);
    assert.equal(await current(job), null);
    await sql("UPDATE data.app_connector_oauth_installations SET credential_version=2 WHERE connection_id=$1", [connectionId]);
    assert.deepEqual(await current(job), { credentialVersion: 2 });
    await sql("UPDATE data.app_connector_connections SET status='disconnected' WHERE space_id=$1", [spaceId]);
    assert.equal(await current(job), null);
    await sql("UPDATE data.app_connector_connections SET status='configured' WHERE space_id=$1", [spaceId]);
    await finish(job, "done");

    // Advisory lock deferral & 8-lease overlap cap.
    for (let n = 1; n <= 10; n++) await accept(n.toString(16).padStart(64, "0"));
    const groups = (await Promise.all([claim(), claim(), claim()])).flat();
    groups.push(...await claim());
    assert.deepEqual([groups.length, new Set(groups.map((j) => j.leaseId)).size, (await claim()).length], [8, 8, 0]);
    for (const j of groups) await finish(j, "done");

    // Uncertain COMMIT reconciliation for claim & accept (HUB-BY).
    const uncertainCommit = (method, afterCommit, { rollback = false, readFailure } = {}) => {
      const unknown = new DatabaseCommitUnknownError("CONNECTION_TERMINATED"), contexts = [];
      const r = new PostgresSentryEventRepository({
        cacheMode: "disabled",
        async transaction(ctx, cb) {
          contexts.push(ctx);
          if (ctx.operation === `app.sentry-event.${method}`) {
            if (rollback) await assert.rejects(database.transaction(ctx, async (tx) => { await cb(tx); throw unknown; }), (e) => e === unknown);
            else await database.transaction(ctx, cb);
            await afterCommit?.();
            throw unknown;
          }
          if (readFailure) throw readFailure;
          return database.transaction(ctx, cb);
        },
      });
      return { contexts, run: (k) => r[method]({ ...k, requestId: randomUUID() }) };
    };
    const recClaim = uncertainCommit("claim");
    const recJobs = await recClaim.run(key);
    assert.deepEqual([recJobs.length, recClaim.contexts.length, recClaim.contexts[1].statement], [2, 2, "single_read"]);
    const recAccept = uncertainCommit("accept");
    assert.deepEqual(await recAccept.run({ ...key, deliveryDigest: "f".repeat(64), identity: issue }), { accepted: true, retired: false, reused: false, jobs: 1 });
    const rbAccept = uncertainCommit("accept", undefined, { rollback: true });
    await assert.rejects(rbAccept.run({ ...key, deliveryDigest: "e".repeat(64), identity: issue }), DatabaseCommitUnknownError);
    await new PostgresAppCredentialRepository(database, "fixture-material").retireSentryInstallation({ ...key, requestId: randomUUID(), at: new Date().toISOString(), limit: 50 });
    assert.equal((await accept("d".repeat(64))).retired, true);
    assert.ok(generation);
  });

  // 122-page binding fanout & backlog overflow rollback.
  await withSentryEv(async ({ sql, key, accept, claim, finish, current, spaceId, connectionId }) => {
    for (const t of ["app_connector_connections", "app_connector_credentials", "app_connector_oauth_installations"]) {
      await sql(`INSERT INTO data.${t} SELECT (jsonb_populate_record(NULL::data.${t},to_jsonb(c)||jsonb_build_object('connection_id',$1||'-'||lpad(n::text,3,'0')||':sentry','space_id',$1||'-'||lpad(n::text,3,'0'),'search_rank_sequence',$2||'-rank-'||n,'grant_generation',gen_random_uuid()))).* FROM data.${t} c CROSS JOIN generate_series(1,122) n WHERE c.connection_id=$2`, [spaceId, connectionId]);
    }
    await sql("UPDATE data.app_connector_credentials SET version=2 WHERE connection_id=$1", [`${spaceId}-122:sentry`]);
    assert.equal((await accept()).jobs, 122);
    let delivered = 0;
    for (;;) {
      const jobs = await claim(); if (!jobs.length) break;
      for (const j of jobs) { assert.deepEqual(await current(j), { credentialVersion: 1 }); await finish(j, "done"); delivered++; }
    }
    assert.equal(delivered, 122);
    await sql(`UPDATE data.app_sentry_event_jobs SET state='pending' WHERE app_client_id=$1`, [key.appClientId]);
    await sql(`INSERT INTO data.app_sentry_event_jobs SELECT app_client_id,app_uuid,installation_uuid,delivery_digest,connection_id||'-extra-'||n,space_id,grant_generation,state,attempts,available_at,lease_id,lease_until,updated_at FROM data.app_sentry_event_jobs CROSS JOIN generate_series(1,778) n WHERE app_client_id=$1 AND connection_id=$2`, [key.appClientId, connectionId]);
    await assert.rejects(accept("b".repeat(64)), (e) => e.code === "sentry_event_backlog_full");
  });
});

integration("mail snapshot leases & Channel-policy retirement migrations", async () => {
  await withIsolatedDb("mail_snapshot_leases", async ({ db }) => {
    const repo = new PostgresMailSnapshotLeaseRepository(db);
    const keyFor = (ch) => `${MAIL_SNAPSHOT_KEY_PREFIX}${ch.repeat(43)}`;
    const baseMs = Date.parse("2026-11-23T00:00:00.000Z"), iso = (off) => new Date(baseMs + off).toISOString();
    for (const bad of ["objects/abc", `${MAIL_SNAPSHOT_KEY_PREFIX}short`, `${MAIL_SNAPSHOT_KEY_PREFIX}../escape`]) {
      await assert.rejects(repo.reserve({ requestId: randomUUID(), objectKey: bad, commandId: "bad", expiresAt: iso(600_000) }), { code: "invalid_app_request" });
    }
    const [kA, kB, kC] = ["a", "b", "c"].map(keyFor);
    const rA = await repo.reserve({ requestId: randomUUID(), objectKey: kA, commandId: "a:1", expiresAt: iso(600_000) });
    assert.deepEqual([rA.state, rA.attempts, rA.expiresAt, rA.nextAttemptAt], ["staged", 0, iso(600_000), iso(600_000)]);
    await repo.reserve({ requestId: randomUUID(), objectKey: kB, commandId: "a:2", expiresAt: iso(600_000) });
    await repo.reserve({ requestId: randomUUID(), objectKey: kC, commandId: "a:3", expiresAt: iso(1_200_000) });
    assert.deepEqual(await repo.due({ requestId: randomUUID(), now: iso(300_000) }), []);
    const f1 = await repo.markDeleteFailed({ requestId: randomUUID(), objectKey: kB, baseDelayMs: 15_000, now: iso(10_000) });
    assert.deepEqual([f1.state, f1.attempts, f1.nextAttemptAt], ["delete_pending", 1, iso(25_000)]);
    assert.deepEqual((await repo.due({ requestId: randomUUID(), now: iso(30_000) })).map((r) => r.objectKey), [kB]);
    const f2 = await repo.markDeleteFailed({ requestId: randomUUID(), objectKey: kB, baseDelayMs: 15_000, now: iso(30_000) });
    assert.deepEqual([f2.attempts, f2.nextAttemptAt], [2, iso(60_000)]);
    const p1 = await repo.due({ requestId: randomUUID(), limit: 1, now: iso(600_000) });
    const p2 = await repo.due({ requestId: randomUUID(), limit: 1, afterObjectKey: p1[0].objectKey, now: iso(600_000) });
    const p3 = await repo.due({ requestId: randomUUID(), limit: 1, afterObjectKey: p2[0].objectKey, now: iso(600_000) });
    assert.deepEqual([p1.map((r) => r.objectKey), p2.map((r) => r.objectKey), p3], [[kA], [kB], []]);
    assert.deepEqual([await repo.markDeleted({ requestId: randomUUID(), objectKey: kA }), await repo.markDeleted({ requestId: randomUUID(), objectKey: kA }), await repo.markDeleted({ requestId: randomUUID(), objectKey: kB })], [true, false, true]);
    assert.equal(await repo.markDeleteFailed({ requestId: randomUUID(), objectKey: kB, now: iso(700_000) }), null);
    assert.deepEqual((await repo.due({ requestId: randomUUID(), now: iso(1_200_000) })).map((r) => r.objectKey), [kC]);
  }, { shard: true });

  await withTestSchema("retire_policy", async ({ client, sql }) => {
    await sql("CREATE TABLE data.app_connector_action_policies (mode text NOT NULL)");
    await sql("CREATE TABLE data.app_connector_connections (connection_id text)");
    const expand = await readFile(new URL("../migrations/0226_expand_connector_permission.sql", import.meta.url), "utf8");
    await sql("INSERT INTO data.app_connector_action_policies VALUES ('deny')");
    await client.query("SAVEPOINT refusal");
    await assert.rejects(sql(expand), /fresh restrictive-rule migration/u);
    await client.query("ROLLBACK TO SAVEPOINT refusal");
    await sql("DELETE FROM data.app_connector_action_policies; INSERT INTO data.app_connector_action_policies VALUES ('allow')");
    await sql(expand);
    for (const stmt of ["INSERT INTO data.app_connector_action_policies VALUES ('allow')", "UPDATE data.app_connector_action_policies SET mode='deny'"]) {
      await client.query("SAVEPOINT old_writer");
      await assert.rejects(sql(stmt), (e) => e.code === "23514");
      await client.query("ROLLBACK TO SAVEPOINT old_writer");
    }
    await sql("INSERT INTO data.app_connector_connections (connection_id,permission_mode) VALUES ('r','read'),('a','ask'),('w','write')");
    await sql(await readFile(new URL("../migrations/0227_contract_retire_channel_permissions.sql", import.meta.url), "utf8"));
    assert.equal((await sql("SELECT to_regclass('data.app_connector_action_policies') AS retired")).rows[0].retired, null);
    assert.deepEqual((await sql("SELECT permission_mode FROM data.app_connector_connections ORDER BY connection_id")).rows.map((r) => r.permission_mode), ["ask", "read", "write"]);
  });
});
