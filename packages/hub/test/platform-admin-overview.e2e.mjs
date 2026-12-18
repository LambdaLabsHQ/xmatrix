import { describe } from "node:test";
import { createSpace, startPgHubWorker } from "./agent-launch-postgres.fixture.mjs";
import { createFileScopedHubWorker } from "./e2e-utils.mjs";
import {
  assert,
  json,
  MOCK_TOKEN,
  postChannelMessage,
  randomUUID,
  test,
} from "./agent-mention-spawn.fixture.mjs";
import { createAuthorityDatabase, PostgresSpaceControlRepository } from "../../db/dist/index.js";
import { Client } from "pg";
import { POSTGRES_ADMIN_OVERVIEW_QUERY } from "../src/postgres-admin-overview-query.ts";
import { rollUpAdminActivity } from "../src/postgres-admin-activity-rollup.ts";
import { ADMIN_EMAIL, adminFixture, createOpenChannel } from "./platform-admin-overview.fixture.mjs";

const OVERVIEW_USER_ID = `platform-admin-e2e-${randomUUID()}`;
const DETAIL_USER_ID = `platform-admin-detail-${randomUUID()}`;
const SPACE_USER_ID = `platform-admin-space-${randomUUID()}`;
const NON_ADMIN_USER_ID = `platform-non-admin-${randomUUID()}`;
const OVERVIEW_TOKEN = `admin-overview-token-${randomUUID()}`;
const DETAIL_TOKEN = `admin-detail-token-${randomUUID()}`;
const SPACE_TOKEN = `admin-space-token-${randomUUID()}`;
const NON_ADMIN_TOKEN = `non-admin-token-${randomUUID()}`;
const DETAIL_EMAIL = "platform-admin-detail@example.com";
const SPACE_EMAIL = "platform-admin-space@example.com";
const NON_ADMIN_EMAIL = "platform-non-admin@example.com";

const sharedAdminDetailWorker = createFileScopedHubWorker({}, () =>
  startPgHubWorker({
    vars: {
      PLATFORM_ADMIN_EMAILS: `${ADMIN_EMAIL},${DETAIL_EMAIL},${SPACE_EMAIL}`,
      XMATRIX_MOCK_AUTH_USERS: JSON.stringify({
        [OVERVIEW_TOKEN]: { id: OVERVIEW_USER_ID, email: ADMIN_EMAIL, name: "Platform Admin E2E" },
        [DETAIL_TOKEN]: { id: DETAIL_USER_ID, email: DETAIL_EMAIL, name: "Platform Admin Detail" },
        [SPACE_TOKEN]: { id: SPACE_USER_ID, email: SPACE_EMAIL, name: "Platform Admin Space" },
        [NON_ADMIN_TOKEN]: { id: NON_ADMIN_USER_ID, email: NON_ADMIN_EMAIL, name: "Non Admin User" },
      }),
    },
  }));

describe("platform admin overview", () => {
test("platform admin reads a cross-Space overview of spaces, users, and message volume", async () => {
  const userId = OVERVIEW_USER_ID;
  const worker = await sharedAdminDetailWorker.get();
  const auth = { Authorization: `Bearer ${OVERVIEW_TOKEN}` };
  const jsonAuth = { ...auth, "content-type": "application/json" };
  {
    const spaceName = `Admin Overview ${randomUUID()}`;
    const space = await createSpace(worker, spaceName, OVERVIEW_TOKEN);
    const channel = await createOpenChannel(worker, jsonAuth, space.id, "admin");
    await postChannelMessage(worker, OVERVIEW_TOKEN, channel.id, "first admin overview message");
    await postChannelMessage(worker, OVERVIEW_TOKEN, channel.id, "second admin overview message");

    const lastAgentMessageAt = new Date(Date.now() + 1_000).toISOString();
    const later = new Date(Date.now() + 2_000).toISOString();
    const client = new Client({ connectionString: worker.postgresUrl });
    await client.connect();
    try {
      // Send-time ownership must survive an absent Instance and must not be
      // inferred from a display name, another owner's Agent, or system traffic.
      for (const [index, [kind, owner, at, deleted]] of [
        ["agent", userId, lastAgentMessageAt, false],
        ["agent", "another-user", later, false],
        ["agent", null, later, false],
        ["system", userId, later, false],
        ["agent", userId, later, true],
      ].entries()) {
        await client.query(`INSERT INTO data.messages SELECT (jsonb_populate_record(
          NULL::data.messages, to_jsonb(source) || jsonb_build_object(
            'message_id', $2::text, 'author_kind', $3::text, 'author_id', $4::text,
            'timeline_sequence', $5::bigint, 'search_rank_sequence', 'admin-agent:' || $2::text,
            'created_at', $6::timestamptz,
            'updated_at', $6::timestamptz, 'sent_at', $6::timestamptz,
            'deleted_at', CASE WHEN $7::boolean THEN $6::timestamptz ELSE NULL END,
            'preview_json', jsonb_build_object('bodyPreview', 'private agent message',
              'senderSnapshot', jsonb_build_object('kind', $3::text, 'userId', $8::text,
                'name', 'same-display-name'))))).*
          FROM data.messages source WHERE channel_id = $1 AND author_kind = 'user' LIMIT 1`,
        [channel.id, randomUUID(), kind, `instance:${randomUUID()}`, 10_000 + index,
        at, deleted, owner]);
      }
      await client.query(`INSERT INTO data.machine_daemons
        (daemon_id, owner_user_id, owner_email, machine_id, hostname, status,
         capabilities_json, metadata_json, connection_epoch, version, created_at, updated_at)
        VALUES ($1, $2, $3, $4, 'private-admin-machine-host', 'online',
         '[]', '{"private":"must-not-appear"}', 1, 1, now(), now())`,
      [`daemon:${userId}`, userId, ADMIN_EMAIL, `machine:${userId}`]);
    } finally { await client.end(); }

    const me = await json(await worker.fetch("/api/auth/me", { headers: auth }));
    assert.equal(me.capabilities.platformAdmin, true);

    const { overview } = await json(await worker.fetch(
      "/api/admin/overview?activityDays=7",
      { headers: auth },
    ));

    assert.equal(overview.activityDays, 7);
    assert.equal(overview.activity.length, 7);
    assert.ok(overview.totals.spaces >= 1, "at least the created Space is counted");
    assert.ok(overview.totals.users >= 1, "the member of that Space is counted");
    assert.ok(overview.totals.activeChannels >= 1);
    assert.ok(overview.totals.messages >= 2);
    assert.ok(overview.totals.humanMessages >= 2);
    assert.equal(overview.totals.machines, 1);
    assert.equal(overview.totals.onlineMachines, 1);

    const summary = overview.spaces.find((entry) => entry.id === space.id);
    assert.equal(summary?.name, spaceName);
    assert.equal(summary?.ownerUserId, userId);
    assert.equal(summary?.members, 1);
    assert.equal(summary?.activeChannels, 1);
    assert.equal(summary?.messages, 6);
    assert.equal(summary?.messagesLast7d, 6);
    assert.ok(summary?.lastMessageAt, "an active Space reports its last message time");

    const user = overview.users.find((entry) => entry.userId === userId);
    assert.ok(user, "the Space member appears in the user table");
    assert.equal(user.messages, 2);
    assert.equal(user.machines, 1);
    assert.ok(user.spaces >= 1);

    assert.equal(user.lastMessageAt, lastAgentMessageAt,
      "the owner's Agent advances activity, with foreign/system/deleted/unattributed messages excluded");
    const { detail } = await json(await worker.fetch(
      `/api/admin/users/${encodeURIComponent(userId)}`, { headers: auth },
    ));
    assert.equal(detail.user.lastMessageAt, lastAgentMessageAt);
    assert.equal(detail.messages.lastMessageAt, lastAgentMessageAt);
    assert.equal(detail.messages.total, 2, "message counts remain user-authored");

    // Daily volume is a dense oldest-first series that sums to the window total.
    const dailyTotal = overview.activity.reduce((sum, point) => sum + point.messages, 0);
    assert.ok(dailyTotal >= 2);
    assert.deepEqual(
      [...overview.activity].sort((left, right) => left.date.localeCompare(right.date))
        .map((point) => point.date),
      overview.activity.map((point) => point.date),
    );

    // The operator read carries no Channel content.
    const serialized = JSON.stringify(overview);
    assert.equal(serialized.includes("first admin overview message"), false);
    assert.equal(serialized.includes(channel.name), false);
    assert.equal(serialized.includes("private agent message"), false);
    assert.equal(serialized.includes("same-display-name"), false);
    assert.equal(serialized.includes("private-admin-machine-host"), false);
    assert.equal(serialized.includes("must-not-appear"), false);

    // Protect the admin read's cost at the real SQL boundary. Once settled, a
    // wide history is read from the per-day rollup and the sent-time index,
    // never by scanning every message.
    const profile = new Client({ connectionString: worker.postgresUrl });
    await profile.connect();
    const database = createAuthorityDatabase({ connectionString: worker.postgresUrl, shardId: "admin-cost",
      applicationName: "admin-cost", statementTimeoutMs: 30_000, transactionTimeoutMs: 60_000 });
    try {
      // Shift the seed rows back 3 days first so the bulk insert writes final
      // timestamps in one pass with zero dead tuples (no 20k-row UPDATE/VACUUM).
      await profile.query("UPDATE data.messages SET sent_at = sent_at - interval '3 days' WHERE space_id = $1",
        [space.id]);
      await profile.query(`INSERT INTO data.messages SELECT (jsonb_populate_record(
        NULL::data.messages, to_jsonb(source) || jsonb_build_object(
          'message_id', 'admin-cost:' || n, 'author_kind', 'agent',
          'author_id', 'instance:admin-cost', 'timeline_sequence', 20000 + n,
          'search_rank_sequence', 'admin-cost:' || n,
          'preview_json', jsonb_build_object('bodyPreview', repeat('a', 512),
            'senderSnapshot', jsonb_build_object('userId', $2::text))))).*
        FROM (SELECT * FROM data.messages WHERE channel_id = $1 AND author_kind = 'user' LIMIT 1) source
        CROSS JOIN generate_series(1, 1000) n`, [channel.id, userId]);
      assert.equal((await rollUpAdminActivity(database, { requestId: "admin-cost", now: Date.now() })).status,
        "settled");
      await profile.query('ANALYZE data.messages');
      const { rows: [state] } = await profile.query(
        "SELECT to_char(settled_through + 1, 'YYYY-MM-DD') AS live FROM data.admin_activity_rollup");
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      const first = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
      const result = await profile.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${POSTGRES_ADMIN_OVERVIEW_QUERY}`,
        [new Date(+now - 86400000), today, 201, first, today, true, `${state.live}T00:00:00.000Z`]);
      const scans = [];
      function inspect(plan) {
        if (plan['Relation Name'] === 'messages') scans.push(plan['Node Type']);
        for (const child of plan.Plans ?? []) inspect(child);
      }
      inspect(result.rows[0]['QUERY PLAN'][0].Plan);
      assert.ok(scans.length > 0);
      assert.ok(scans.every(type => /Index|Bitmap Heap/u.test(type)), `history must stay on indexes: ${scans}`);
    } finally { await profile.end(); await database.close?.(); }
  }
});

test("settled activity reads the same as every message, and counts each day once", async () => {
  const userId = `platform-admin-rollup-${randomUUID()}`;
  const { worker, auth, jsonAuth } = await adminFixture(userId);
  const database = createAuthorityDatabase({ connectionString: worker.postgresUrl, shardId: "admin-rollup",
    applicationName: "admin-rollup", statementTimeoutMs: 30_000, transactionTimeoutMs: 60_000 });
  const client = new Client({ connectionString: worker.postgresUrl });
  await client.connect();
  try {
    const space = await createSpace(worker, `Admin Rollup ${randomUUID()}`);
    const channel = await createOpenChannel(worker, jsonAuth, space.id, "rollup");
    await postChannelMessage(worker, MOCK_TOKEN, channel.id, "settled message one");
    await postChannelMessage(worker, MOCK_TOKEN, channel.id, "settled message two");
    // History: sent three days ago, so its day settles on the next roll-up.
    await client.query("UPDATE data.messages SET sent_at = sent_at - interval '3 days' WHERE space_id = $1",
      [space.id]);
    const read = async () => (await json(await worker.fetch("/api/admin/overview?activityDays=30",
      { headers: auth }))).overview;
    const facts = (overview) => {
      const user = overview.users.find((entry) => entry.userId === userId);
      const summary = overview.spaces.find((entry) => entry.id === space.id);
      return {
        messages: overview.totals.messages, humanMessages: overview.totals.humanMessages,
        space: summary?.messages, spaceLastMessageAt: summary?.lastMessageAt,
        user: user?.messages, lastMessageAt: user?.lastMessageAt, activeDays: user?.activeDays,
        activity: overview.activity,
      };
    };

    const unsettled = facts(await read());
    assert.equal(unsettled.space, 2);
    const historyDay = unsettled.activity.at(-4);
    assert.deepEqual([historyDay.ownMessages, historyDay.activeUsers, historyDay.activeSpaces], [2, 1, 1]);
    assert.equal(unsettled.activity.at(-1).activeUsers7d, 1, "three days ago is inside the last 7 days");
    assert.equal(unsettled.activeDays.length, 1);

    const first = await rollUpAdminActivity(database, { requestId: "admin-rollup-1", now: Date.now() });
    assert.equal(first.status, "settled");
    assert.equal(first.from, null, "the first roll-up settles every day before it");
    const { rows: [settledRows] } = await client.query(
      "SELECT COALESCE(SUM(messages), 0)::int AS messages FROM data.admin_activity_days WHERE space_id = $1",
      [space.id]);
    assert.equal(settledRows.messages, 2, "settled days are in the rollup");
    assert.deepEqual(facts(await read()), unsettled, "a settled read equals reading every message");

    // Today stays live, then settles exactly once.
    await postChannelMessage(worker, MOCK_TOKEN, channel.id, "settled message three");
    const live = facts(await read());
    assert.equal(live.space, 3);
    assert.equal(live.activity.at(-1).ownMessages, 1);
    const later = await rollUpAdminActivity(database, { requestId: "admin-rollup-2", now: Date.now() + 3 * 86400000 });
    assert.equal(later.status, "settled");
    assert.deepEqual(facts(await read()), live, "settling a live day does not count it twice");
    assert.equal((await rollUpAdminActivity(database, { requestId: "admin-rollup-3",
      now: Date.now() + 3 * 86400000 })).status, "current");
  } finally {
    await client.end();
    await database.close?.();
    await worker.stop();
  }
});

test("platform admin reads one user's metadata-only detail, and every read is audited", async () => {
  const userId = DETAIL_USER_ID;
  const worker = await sharedAdminDetailWorker.get();
  const auth = { Authorization: `Bearer ${DETAIL_TOKEN}` };
  const jsonAuth = { ...auth, "content-type": "application/json" };
  {
    const spaceName = `Admin Detail ${randomUUID()}`;
    const space = await createSpace(worker, spaceName, DETAIL_TOKEN);
    const channel = await createOpenChannel(worker, jsonAuth, space.id, "detail");
    await postChannelMessage(worker, DETAIL_TOKEN, channel.id, "private detail message");

    // The owning read must aggregate real execution/message metadata without
    // mixing Spaces/providers or counting action receipts as incoming events.
    const otherSpace = await createSpace(worker, `Other ${randomUUID()}`, DETAIL_TOKEN);
    const client = new Client({ connectionString: worker.postgresUrl });
    await client.connect();
    const recent = new Date().toISOString();
    const old = new Date(Date.now() - 31 * 86_400_000).toISOString();
    try {
      for (const [sid, provider, creator] of [
        [space.id, "github", userId], [space.id, "notion", userId], [space.id, "slack", "other-user"],
        [otherSpace.id, "github", "other-user"],
      ]) {
        await client.query(`INSERT INTO data.app_connector_connections
          (connection_id, space_id, provider_id, provider_name, status, auth_mode,
           scopes_json, secret_refs_json, capabilities_json, channel_ids_json,
           created_by, metadata_json, search_rank_sequence, version, created_at, updated_at)
          VALUES ($1,$2,$3,$3,'configured','oauth','[]','[]','[]','[]',$4,
            '{"private":"connector-private"}',$1,1,$5,$5)`,
        [`${sid}:${provider}`, sid, provider, creator, recent]);
      }
      const cases = [
        [space.id, "github", "completed", old],
        ...["queued", "completed", "failed", "blocked", "planned"].map(status => [space.id, "github", status, recent]),
        [space.id, "slack", "completed", recent], [otherSpace.id, "github", "completed", recent],
      ];
      for (const [sid, provider, status, at] of cases) {
        await client.query(`INSERT INTO data.app_connector_executions
          (execution_id,space_id,channel_id,message_id,provider_id,provider_name,status,
           connection_id,requested_by,reason,result_summary,version,created_at,updated_at)
          VALUES ($1,$2,$3,$1,$4,$4,$5,$6,'another-caller','private-error','private-result',1,$7,$7)`,
        [randomUUID(), sid, channel.id, provider, status, `${sid}:${provider}`, at]);
      }
      await client.query(`INSERT INTO data.app_source_relations
        (relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,version,created_by,created_at,updated_at)
        VALUES ($1,$2,$3,$4,'repository','github:private/repo','[]',1,$5,$6,$6)`,
      [randomUUID(), `${space.id}:github`, space.id, channel.id, userId, recent]);
      for (const [index, [sid, provider, id, at, deleted]] of [
        [space.id, "github", "app:github:old", old, false],
        [space.id, "github", "app:github:delivery:one", recent, false],
        [space.id, "github", "app:github:delivery:two", recent, false],
        [space.id, "github", "app:github:deleted", recent, true],
        [space.id, "github", "system:command:github", recent, false],
        [space.id, "slack", "app:slack:delivery", recent, false],
        [otherSpace.id, "github", "app:github:foreign", recent, false],
      ].entries()) {
        const insert = `INSERT INTO data.messages SELECT (jsonb_populate_record(
          NULL::data.messages, to_jsonb(source) || jsonb_build_object(
            'space_id', $2::text, 'message_id', $3::text, 'author_kind', 'app', 'author_id', $4::text,
            'timeline_sequence', $5::bigint, 'search_rank_sequence', $3::text,
            'created_at', $6::timestamptz, 'updated_at', $6::timestamptz, 'sent_at', $6::timestamptz,
            'deleted_at', CASE WHEN $7::boolean THEN $6::timestamptz ELSE NULL END))).*
          FROM data.messages source WHERE channel_id = $1 AND author_kind = 'user' LIMIT 1
          ON CONFLICT DO NOTHING`;
        const values = [channel.id, sid, id, provider, 20_000 + index, at, deleted];
        await client.query(insert, values);
        await client.query(insert, values); // Provider retry cannot inflate the retained delivery count.
      }
    } finally { await client.end(); }

    const { detail } = await json(await worker.fetch(
      `/api/admin/users/${encodeURIComponent(userId)}`,
      { headers: auth },
    ));
    assert.equal(detail.user.userId, userId);
    const membership = detail.spaces.find((entry) => entry.spaceId === space.id);
    assert.equal(membership?.name, spaceName);
    assert.equal(membership?.role, "owner");
    assert.equal(membership?.messages, 1);
    assert.ok(detail.messages.total >= 1);
    assert.equal(detail.activity.length, 30);
    assert.equal(detail.activity.at(-1).messages >= 1, true);
    assert.deepEqual(detail.connectors.map(c => c.providerId), ["github", "notion"],
      "only this user's added connections appear, including an idle connection");
    assert.deepEqual(detail.connectors[0].usage, {
      requests: 6, requestsLast30d: 5,
      byStatus: { queued: 1, completed: 2, failed: 1, blocked: 1, planned: 1 },
      lastRequestAt: recent, eventDeliveries: 3, eventDeliveriesLast30d: 2,
      lastEventAt: recent, subscribedChannels: 1, subscriptions: 1,
    });
    assert.deepEqual(detail.connectors[1].usage, {
      requests: 0, requestsLast30d: 0,
      byStatus: { queued: 0, completed: 0, failed: 0, blocked: 0, planned: 0 },
      eventDeliveries: 0, eventDeliveriesLast30d: 0, subscribedChannels: 0, subscriptions: 0,
    });

    // Metadata only: no message text, no Channel name.
    const serialized = JSON.stringify(detail);
    assert.equal(serialized.includes("private detail message"), false);
    assert.equal(serialized.includes(channel.name), false);
    for (const content of ["connector-private", "private-error", "private-result", "github:private/repo"]) {
      assert.equal(serialized.includes(content), false, "connector content must stay private");
    }

    assert.equal((await worker.fetch(
      `/api/admin/users/${encodeURIComponent(`absent-${randomUUID()}`)}`,
      { headers: auth },
    )).status, 404);

    const { events } = await json(await worker.fetch("/api/admin/audit?limit=20", { headers: auth }));
    const userRead = events.find((event) => event.action === "user.read" && event.targetId === userId);
    assert.ok(userRead, "the detail read is in the audit trail");
    assert.equal(userRead.actorUserId, userId);
    assert.equal(userRead.targetKind, "user");
    assert.equal(events.find((event) => event.actorUserId === userId)?.action, "audit.read",
      "reading the trail is itself recorded first");
  }
});

test("platform admin reads one Space's metadata-only detail and platform operations, audited", async () => {
  const userId = SPACE_USER_ID;
  const worker = await sharedAdminDetailWorker.get();
  const auth = { Authorization: `Bearer ${SPACE_TOKEN}` };
  const jsonAuth = { ...auth, "content-type": "application/json" };
  {
    const spaceName = `Admin Space ${randomUUID()}`;
    const space = await createSpace(worker, spaceName, SPACE_TOKEN);
    const channel = await createOpenChannel(worker, jsonAuth, space.id, "space-detail");
    await postChannelMessage(worker, SPACE_TOKEN, channel.id, "private space message");

    const { detail } = await json(await worker.fetch(
      `/api/admin/spaces/${encodeURIComponent(space.id)}`, { headers: auth }));
    assert.equal(detail.space.spaceId, space.id);
    assert.equal(detail.space.name, spaceName);
    assert.equal(detail.space.ownerUserId, userId);
    assert.equal(detail.totals.members, 1);
    assert.ok(detail.totals.channels >= 1);
    assert.equal(detail.totals.messages >= 1, true);
    assert.equal(detail.members[0].userId, userId);
    assert.equal(detail.members[0].role, "owner");
    assert.equal(detail.members[0].messages, 1);
    assert.equal(detail.activity.length, 30);
    assert.equal(detail.activity.at(-1).humanMessages >= 1, true);
    assert.deepEqual(detail.truncated, []);
    const serializedDetail = JSON.stringify(detail);
    assert.equal(serializedDetail.includes("private space message"), false);
    assert.equal(serializedDetail.includes(channel.name), false);

    assert.equal((await worker.fetch(
      `/api/admin/spaces/${encodeURIComponent(`absent-${randomUUID()}`)}`, { headers: auth })).status, 404);

    const { operations } = await json(await worker.fetch("/api/admin/operations", { headers: auth }));
    assert.equal(operations.days, 30);
    assert.equal(operations.runs.daily.length, 30);
    assert.equal(typeof operations.outbox.byStatus, "object");
    assert.ok(Array.isArray(operations.machines));
    assert.ok(Array.isArray(operations.billing.subscriptions));
    assert.equal(JSON.stringify(operations).includes("private space message"), false);

    const { events } = await json(await worker.fetch("/api/admin/audit?limit=20", { headers: auth }));
    const spaceRead = events.find((event) => event.action === "space.read" && event.targetId === space.id);
    assert.ok(spaceRead, "the Space read is in the audit trail");
    assert.equal(spaceRead.targetKind, "space");
    assert.ok(events.some((event) => event.action === "operations.read"), "the operations read is audited");
  }
});

test("platform admin deletes an onboarding test account with solo Space cleanup, refuses unsafe targets, and audits the action", async () => {
  const worker = await sharedAdminDetailWorker.get();
  const auth = { Authorization: `Bearer ${OVERVIEW_TOKEN}` };
  const jsonAuth = { ...auth, "content-type": "application/json" };
  const testUserId = `onboarding-test-${randomUUID()}`;
  const testEmail = `${testUserId}@example.test`;
  const soloSpaceId = `solo-space-${randomUUID()}`;
  const sharedSpace = await createSpace(worker, `Admin Shared ${randomUUID()}`, OVERVIEW_TOKEN);
  const ownedSharedSpaceId = `owned-shared-${randomUUID()}`;

  const client = new Client({ connectionString: worker.postgresUrl });
  await client.connect();
  const shardId = (await client.query("SELECT shard_id FROM control.postgres_shards WHERE state<>'retired' LIMIT 1")).rows[0].shard_id;
  const authorityDb = createAuthorityDatabase({ connectionString: worker.postgresUrl, shardId });
  const spaceControl = new PostgresSpaceControlRepository(authorityDb, shardId);
  try {
    // Seed a real registered test user with auth row, session, OAuth account, Machine, solo Space, and non-owner membership.
    await client.query(`INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at,handle)
      VALUES($1,'Onboarding Tester',$2,true,now(),now(),$3)`, [testUserId, testEmail, `tester${randomUUID().slice(0, 8)}`]);
    await client.query(`INSERT INTO control.auth_sessions(id,token,user_id,expires_at,created_at,updated_at)
      VALUES($1,$1,$2,now()+interval '1 day',now(),now())`, [`sess-${testUserId}`, testUserId]);
    await client.query(`INSERT INTO control.auth_accounts(id,account_id,provider_id,user_id,created_at,updated_at)
      VALUES($1,$1,'google',$2,now(),now())`, [`acct-${testUserId}`, testUserId]);
    await client.query(`INSERT INTO data.machines(owner_user_id,machine_id,name)
      VALUES($1,$2,'Onboarding Laptop')`, [testUserId, `machine-${testUserId}`]);
    await spaceControl.createSpace({
      requestId: randomUUID(), commandId: randomUUID(), spaceId: soloSpaceId,
      ownerUserId: testUserId, name: "Personal Test Space",
    });
    await spaceControl.mutateMembership({
      requestId: randomUUID(), commandId: randomUUID(), actorUserId: OVERVIEW_USER_ID,
      spaceId: sharedSpace.id, userId: testUserId, kind: "space_member_put", role: "member",
      at: new Date().toISOString(),
    });
    await client.query(`INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at)
      VALUES($1,'Platform Admin E2E',$2,true,now(),now()) ON CONFLICT (id) DO NOTHING`, [OVERVIEW_USER_ID, ADMIN_EMAIL]);
    await client.query(`INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at)
      VALUES($1,'Platform Admin Detail',$2,true,now(),now()) ON CONFLICT (id) DO NOTHING`, [DETAIL_USER_ID, DETAIL_EMAIL]);

    // Non-admin is refused.
    assert.equal((await worker.fetch(`/api/admin/users/${encodeURIComponent(testUserId)}/deletion`, {
      headers: { Authorization: `Bearer ${NON_ADMIN_TOKEN}` },
    })).status, 403);
    assert.equal((await worker.fetch(`/api/admin/users/${encodeURIComponent(testUserId)}/delete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${NON_ADMIN_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ email: testEmail, confirmation: "DELETE", acknowledge: true }),
    })).status, 403);

    // Self-deletion and deleting another platform admin are refused.
    assert.equal((await worker.fetch(`/api/admin/users/${encodeURIComponent(OVERVIEW_USER_ID)}/delete`, {
      method: "POST",
      headers: jsonAuth,
      body: JSON.stringify({ email: ADMIN_EMAIL, confirmation: "DELETE", acknowledge: true }),
    })).status, 403);
    assert.equal((await worker.fetch(`/api/admin/users/${encodeURIComponent(DETAIL_USER_ID)}/delete`, {
      method: "POST",
      headers: jsonAuth,
      body: JSON.stringify({ email: DETAIL_EMAIL, confirmation: "DELETE", acknowledge: true }),
    })).status, 403);

    // Temporarily add a shared Space owned by testUserId: preview and execute must refuse.
    await spaceControl.createSpace({
      requestId: randomUUID(), commandId: randomUUID(), spaceId: ownedSharedSpaceId,
      ownerUserId: testUserId, name: "Shared Owned Space",
    });
    await spaceControl.mutateMembership({
      requestId: randomUUID(), commandId: randomUUID(), actorUserId: testUserId,
      spaceId: ownedSharedSpaceId, userId: DETAIL_USER_ID, kind: "space_member_put", role: "member",
      at: new Date().toISOString(),
    });
    const blockedPreview = await json(await worker.fetch(`/api/admin/users/${encodeURIComponent(testUserId)}/deletion`, { headers: auth }));
    assert.equal(blockedPreview.preview.eligible, false);
    assert.ok(blockedPreview.preview.blockers.some((b) => b.kind === "shared_owned_space" && b.spaceId === ownedSharedSpaceId));
    assert.equal((await worker.fetch(`/api/admin/users/${encodeURIComponent(testUserId)}/delete`, {
      method: "POST",
      headers: jsonAuth,
      body: JSON.stringify({ email: testEmail, confirmation: "DELETE", acknowledge: true }),
    })).status, 409);

    // Remove the other member so ownedSharedSpaceId becomes solo, then delete the account.
    await spaceControl.mutateMembership({
      requestId: randomUUID(), commandId: randomUUID(), actorUserId: testUserId,
      spaceId: ownedSharedSpaceId, userId: DETAIL_USER_ID, kind: "space_member_remove",
      at: new Date().toISOString(),
    });

    const { preview } = await json(await worker.fetch(`/api/admin/users/${encodeURIComponent(testUserId)}/deletion`, { headers: auth }));
    assert.equal(preview.eligible, true);
    assert.equal(preview.soloOwnedSpacesToClose.length, 2);
    assert.equal(preview.soloOwnedSpacesToClose.some((s) => s.spaceId === soloSpaceId), true);
    assert.equal(preview.soloOwnedSpacesToClose.some((s) => s.spaceId === ownedSharedSpaceId), true);
    assert.equal(preview.membershipsToRemove.some((m) => m.spaceId === sharedSpace.id), true);

    // Wrong confirmation is refused without mutating.
    assert.equal((await worker.fetch(`/api/admin/users/${encodeURIComponent(testUserId)}/delete`, {
      method: "POST",
      headers: jsonAuth,
      body: JSON.stringify({ email: "wrong@example.test", confirmation: "DELETE", acknowledge: true }),
    })).status, 400);

    // Valid confirmation deletes the account, closes its solo Spaces, removes its non-owner membership, and frees the email.
    const { result } = await json(await worker.fetch(`/api/admin/users/${encodeURIComponent(testUserId)}/delete`, {
      method: "POST",
      headers: jsonAuth,
      body: JSON.stringify({ email: testEmail, confirmation: "DELETE", acknowledge: true }),
    }));
    assert.equal(result.deleted, true);
    assert.equal(result.userId, testUserId);
    assert.equal(result.state, "completed");
    assert.deepEqual([...result.closedSpaceIds].sort(), [ownedSharedSpaceId, soloSpaceId].sort());
    assert.deepEqual(result.removedSpaceIds, [sharedSpace.id]);

    assert.equal((await client.query("SELECT count(*)::int AS n FROM control.auth_users WHERE id=$1", [testUserId])).rows[0].n, 0);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM data.machines WHERE owner_user_id=$1", [testUserId])).rows[0].n, 0);
    assert.equal((await client.query("SELECT state FROM data.space_deletions WHERE space_id=$1", [soloSpaceId])).rows[0]?.state, "scheduled");
    assert.equal((await client.query("SELECT state FROM data.space_deletions WHERE space_id=$1", [ownedSharedSpaceId])).rows[0]?.state, "scheduled");
    assert.equal((await client.query("SELECT count(*)::int AS n FROM data.space_members WHERE space_id=$1 AND user_id=$2", [sharedSpace.id, testUserId])).rows[0].n, 0);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM data.space_members WHERE space_id=$1 AND user_id=$2", [sharedSpace.id, OVERVIEW_USER_ID])).rows[0].n, 1);

    // Audit trail records user.delete for this target user.
    const { events } = await json(await worker.fetch("/api/admin/audit?limit=30", { headers: auth }));
    assert.ok(events.some((event) => event.action === "user.delete" && event.targetKind === "user" && event.targetId === testUserId));
  } finally {
    await client.end();
  }
});
});
