import assert from "node:assert/strict";
import test from "node:test";

import { Client } from "pg";

import {
  ControlError,
  createAuthorityDatabase,
  describePageConversations,
  PostgresChannelCatalogRepository,
  PostgresSpaceControlRepository,
} from "../dist/index.js";
import {
  catalogPrincipalContextCte,
  catalogReadChannelPredicateFromContext,
  channelCapabilityPredicate,
} from "../dist/channel-capability-policy.js";
import { planNodes, recordedStatements } from "./recording-database.fixture.mjs";

const connectionString = process.env.XMATRIX_TEST_POSTGRES_URL;
const postgresRequired = process.env.XMATRIX_REQUIRE_POSTGRES_TEST === "true";
const integration = connectionString ? test : postgresRequired ? test : test.skip;
const now = "2026-09-01T00:00:00.000Z";

async function seed() {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required for PostgreSQL catalog tests");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(`TRUNCATE
      data.space_agent_registration_access,data.channel_transfer_proposals,data.outbox,data.idempotency_keys,data.message_mutations,control.scoped_control_command_replays,
      control.channel_space_directory,control.channel_space_routes,control.entity_space_routes,control.public_share_routes,
      control.user_space_memberships,control.user_space_membership_routes,data.space_billing_usage,
      data.message_attachments,data.message_attachment_refs,data.trace_access_grants,
      data.app_source_relations,
      data.delivery_cursors,data.message_attention,data.messages,data.instances,data.runs,data.channel_access,
      data.user_space_channel_view_preferences,data.channels,data.space_control_heads,
      data.space_members,data.spaces,control.space_placement,control.postgres_shards CASCADE`);
    await client.query(`INSERT INTO control.postgres_shards
      (shard_id,state,capacity_class,created_at,updated_at)
      VALUES ('shard-0','active','test',$1,$1)`, [now]);
    await client.query(`INSERT INTO control.space_placement
      (space_id,shard_id,placement_epoch,state,target_shard_id,plan_class,created_at,updated_at)
      VALUES ('space-catalog','shard-0',1,'active',NULL,'test',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.spaces
      (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ('space-catalog','owner','Catalog test','space-rank',1,'{}',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.space_members
      (space_id,user_id,role,version,email,display_name,created_at,updated_at)
      VALUES ('space-catalog','user-1','member',1,'user@example.test','User',$1,$1),
        ('space-catalog','owner','owner',1,'owner@example.test','Owner',$1,$1),
        ('space-catalog','admin','admin',1,'admin@example.test','Admin',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.space_control_heads (space_id,commit_sequence,updated_at)
      VALUES ('space-catalog',77,$1)`, [now]);
    await client.query(`INSERT INTO data.user_space_channel_view_preferences
      (space_id,user_id,follow_up_review_schedule,pinned_channel_ids_json,
       version,created_at,updated_at)
      VALUES ('space-catalog','user-1','off','["root-40"]',1,$1,$1)`, [now]);
    await client.query(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,
       search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at)
      SELECT 'root-'||LPAD(value::text,2,'0'),'space-catalog',
        'Root '||LPAD(value::text,2,'0'),'root-'||LPAD(value::text,2,'0'),'open',
        'channel-root-'||LPAD(value::text,2,'0'),1,'{}',$1,$1,
        $1::timestamptz + (value||' minutes')::interval
      FROM generate_series(0,54) value`, [now]);
    await client.query(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,
       search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at)
      VALUES
      ('child','space-catalog','Child','child','open',
       'channel-child',1,'{}',$1,$1,$1::timestamptz + interval '2 hours'),
      ('grandchild','space-catalog','Grandchild','grandchild','open',
       'channel-grandchild',1,'{}',$1,$1,$1::timestamptz + interval '3 hours'),
      ('775b105d-ac07-4e2c-b966-d8bb09c702ed','space-catalog',
       'Route target','route-target','open','channel-route-target',1,'{}',$1,$1,
       $1::timestamptz + interval '1 hour'),
      ('archive','space-catalog','Archive','archive','open',
       'channel-archive',1,'{}',$1,$1,$1),
      ('closed-hidden','space-catalog','Closed hidden','closed-hidden','closed',
       'channel-closed-hidden',1,'{}',$1,$1,$1),
      ('closed-visible','space-catalog','Closed visible','closed-visible','closed',
       'channel-closed-visible',1,'{}',$1,$1,$1)`, [now]);
    await client.query(`INSERT INTO data.channel_access
      (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
      VALUES ('space-catalog','closed-visible','user','user-1',1,$1,$1),
        ('space-catalog','closed-visible','agent','root-00:1',1,$1,$1)`, [now]);
    await client.query(`INSERT INTO data.runs
      (run_id,owner_user_id,channel_id,status,version,metadata_json,
       created_at,updated_at)
      VALUES
      ('root-00:1#1','owner','root-00','running',1,'{}',$1,$1),
      ('root-40:6#1','owner','root-40','running',1,
       '{"executionKey":"execution-6","machineId":"machine-1","hostId":"host-1","remoteRepo":"LambdaLabsHQ/xmatrix"}',$1,$1),
      ('root-40:7#1','owner','root-40','running',1,
       '{"executionKey":"execution-7","machineId":"machine-1","hostId":"host-1"}',$1,$1),
      ('root-40:8#1','owner','root-40','completed',1,
       '{"executionKey":"execution-terminal-ghost","machineId":"machine-1","hostId":"host-1"}',$1,$1),
      ('root-40:9#1','owner','root-40','finished',1,
       '{"executionKey":"execution-offline"}',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.instances
      (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
      VALUES
      ('root-00:1','root-00:1#1','root-00',1,'online',1,$1,$1),
      ('root-40:6','root-40:6#1','root-40',6,'online',1,$1,$1),
      ('root-40:7','root-40:7#1','root-40',7,'busy',1,$1,$1),
      ('root-40:8','root-40:8#1','root-40',8,'online',1,$1,$1),
      ('root-40:9','root-40:9#1','root-40',9,'offline',1,$1,$1)`, [now]);
    // Catalogs project registered Runs as their actual Instance principals.
    // The registration allocation foreign keys belong to launch tests.
    await client.query("SET session_replication_role = replica");
    try {
      await client.query(`INSERT INTO data.run_agent_registrations
        (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
         grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        SELECT run_id,'space-catalog',owner_user_id,'machine-1','claude',owner_user_id,
          'allocation-'||run_id,repeat('a',64),1,1,1,1,'{}' FROM data.runs`);
    } finally { await client.query("SET session_replication_role = origin"); }
    await client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,
       legacy_body,created_at)
      VALUES ('space-catalog','child','message-1',1,1,'user','owner','message','hash',
        'inline','inline', $1::timestamptz + interval '4 hours',
        $1::timestamptz + interval '4 hours','message-rank','hello',$1)`, [now]);
    await client.query(`INSERT INTO data.message_attention
      (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at)
      VALUES ('space-catalog','user:user-1','child','message-1','mention',1,
        $1::timestamptz + interval '4 hours')`, [now]);
    // Match the production message writer's atomic activity-index update.
    await client.query(`UPDATE data.channels SET activity_at=$1::timestamptz + interval '4 hours'
      WHERE channel_id='child' AND space_id='space-catalog'`, [now]);
  } finally {
    await client.end();
  }
}

integration("a conversation moves with its own work; other conversations keep theirs", async () => {
  await seed();
  const db = createAuthorityDatabase({ connectionString, shardId: "shard-0" });
  const repository = new PostgresSpaceControlRepository(db, "shard-0");
  const attachmentHash = "a".repeat(64);
  await repository.createSpace({ requestId: "move-target", commandId: "move-target",
    spaceId: "move-target", ownerUserId: "owner", name: "Private" });
  const client = new Client({ connectionString });
  await client.connect();
  const command = { requestId: "move-test", commandId: "move-test", kind: "channel_configure",
    channelId: "root-40", actorUserId: "owner", expectedVersion: 1,
    spaceId: "move-target", at: new Date().toISOString() };
  try {
    await client.query(`INSERT INTO control.channel_space_directory
      SELECT channel_id,space_id,updated_at FROM data.channels`);
    await client.query(`INSERT INTO data.message_attachments
      (space_id,attachment_id,message_id,channel_id,object_key,content_hash,encoded_bytes,
       mime_type,name,version,created_at,updated_at)
      VALUES ('space-catalog','move-attachment','message-1','child',$2,
        $3,4,'text/plain','note.txt',1,$1,$1)`, [now, `objects/${attachmentHash}`, attachmentHash]);
    await client.query(`INSERT INTO data.message_attachment_refs
      SELECT space_id,attachment_id,message_id,channel_id,owner_user_id,object_key,
        content_hash,encoded_bytes,mime_type,name,presentation_residual_json,version,created_at,updated_at
      FROM data.message_attachments WHERE attachment_id='move-attachment'`);
    await client.query(`INSERT INTO data.trace_access_grants
      (grant_id,owner_user_id,viewer_user_id,agent_id,channel_id,duration,status,version,requested_at)
      VALUES ('move-trace','owner','user-1','agent-1','root-40','channel','approved',1,$1)`, [now]);
    await client.query(`INSERT INTO data.app_source_relations
      (relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,version,
       created_by,created_at,updated_at)
      VALUES ('move-relation','connection-1','space-catalog','child','repository','o/r','{}',1,'owner',$1,$1)`, [now]);
    await assert.rejects(repository.mutateChannel(command), /require a proposal/);
    const drafted = await repository.createTransferProposal({ requestId: "draft", proposalId: "proposal-1",
      channelId: "root-40", targetSpaceId: "move-target", principal: { kind: "user", id: "owner" } });
    assert.equal(drafted.proposal.outbound, null);
    assert.equal(drafted.proposal.inbound, null);
    const ack = (role) => repository.acknowledgeTransferProposal({ requestId: `ack-${role}`,
      sourceSpaceId: "space-catalog", proposalId: "proposal-1", role, principal: { kind: "user", id: "owner" } });
    await ack("outbound");
    assert.equal((await client.query("SELECT space_id FROM data.channels WHERE channel_id='root-40'")).rows[0].space_id, "space-catalog");
    // The move stops only live work it can account for; a live Instance
    // without its Run still blocks, and the failed move stops nothing.
    await client.query("UPDATE data.instances SET run_id='root-40:8#9' WHERE instance_id='root-40:8'");
    await assert.rejects(ack("inbound"), /resolve live instance before moving/u);
    assert.equal((await client.query("SELECT space_id FROM data.channels WHERE channel_id='child'")).rows[0].space_id,
      "space-catalog", "a failed move changes no Space");
    assert.deepEqual((await client.query(`SELECT status FROM data.runs
      WHERE run_id IN ('root-40:6#1','root-40:7#1') ORDER BY run_id`)).rows.map((row) => row.status),
    ["running", "running"], "failed move keeps live Runs running");
    await client.query("UPDATE data.instances SET run_id='root-40:8#1' WHERE instance_id='root-40:8'");
    const moved = await ack("inbound");
    assert.equal(moved.proposal.status, "completed");
    assert.deepEqual(moved.stopTargets.map((target) => target.runId).sort(),
      ["root-40:6#1", "root-40:7#1", "root-40:8#1"]);
    assert.deepEqual((await client.query(`SELECT run_id,status FROM data.runs
      WHERE run_id IN ('root-40:6#1','root-40:7#1') ORDER BY run_id`)).rows,
    [{ run_id: "root-40:6#1", status: "stopped" }, { run_id: "root-40:7#1", status: "stopped" }]);
    assert.equal((await client.query(`SELECT count(*)::int AS live FROM data.instances
      WHERE channel_id='root-40' AND status<>'offline'`)).rows[0].live, 0);
    assert.equal((await client.query("SELECT status FROM data.trace_access_grants WHERE grant_id='move-trace'"))
      .rows[0].status, "expired");
    assert.equal(moved.proposal.tree.length, 1);
    assert.equal((await ack("outbound")).proposal.status, "completed");
    assert.deepEqual((await client.query(`SELECT channel_id FROM data.channels
      WHERE space_id='move-target' ORDER BY channel_id`)).rows, [{ channel_id: "root-40" }]);
    // Another conversation keeps its Space, its history and its work.
    assert.equal((await client.query("SELECT space_id FROM data.channels WHERE channel_id='child'")).rows[0].space_id,
      "space-catalog");
    for (const table of ["messages", "message_attachments", "message_attachment_refs"]) {
      const facts = (await client.query(`SELECT space_id FROM data.${table} WHERE channel_id='child'`)).rows;
      assert.deepEqual(facts, [{ space_id: "space-catalog" }], table);
    }
    assert.equal((await client.query("SELECT count(*)::int AS n FROM data.app_source_relations WHERE relation_id='move-relation'"))
      .rows[0].n, 1);
  } finally {
    await client.end();
  }
});

integration("a private catalog page reads member presentation without per-Channel queries", async () => {
  await seed();
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,
       metadata_json,created_at,updated_at)
      SELECT 'batch-'||LPAD(value::text,3,'0'),'space-catalog',
        'Batch '||value,'batch-'||LPAD(value::text,3,'0'),'closed',
        'batch-rank-'||value,1,'{}',$1,$1
      FROM generate_series(0,229) value`, [now]);
    await client.query(`INSERT INTO data.channel_access
      (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
      VALUES ('space-catalog','batch-000','user','user-1',1,$1,$1)`, [now]);
  } finally {
    await client.end();
  }
  const queries = [];
  const database = createAuthorityDatabase({ connectionString, shardId: "shard-0",
    observer: (observation) => {
      if (observation.operation === "channel.list" &&
          !observation.queryName.startsWith("database_phase_")) queries.push(observation.queryName);
    } });
  const spaces = new PostgresSpaceControlRepository(database, "shard-0");
  const page = await spaces.listChannels({ requestId: "private-page", spaceId: "space-catalog",
    principal: { kind: "user", id: "owner" }, limit: 200 });
  assert.equal(page.channels.length, 200);
  assert.equal(page.cursor, "batch-197");
  const byId = new Map(page.channels.map((channel) => [channel.id, channel]));
  assert.deepEqual(byId.get("batch-000").visibleHumanMemberIds,
    ["user:admin", "user:owner", "user:user-1"]);
  assert.deepEqual(byId.get("batch-001").visibleHumanMemberIds, ["user:admin", "user:owner"]);
  assert.ok(queries.length <= 6, `a catalog page made ${queries.length} SQL round trips`);
  assert.equal(queries.filter((name) => name === "closed_channel_visible_members_v1").length, 0);
  const inaccessible = await spaces.listChannels({ requestId: "private-not-granted", spaceId: "space-catalog",
    principal: { kind: "user", id: "user-1" }, familyOfChannelId: "batch-001" });
  assert.deepEqual(inaccessible.channels, []);
});

integration("a family list reads one Channel and the readable threads opened on it", async (t) => {
  await seed();
  const client = new Client({ connectionString });
  await client.connect();
  const thread = (root) => JSON.stringify({ kind: "thread", threadRootChannelId: root, threadRootMessageId: "m" });
  try {
    // root-00 has threads: open ones, one user-1 was granted, and one user-1
    // cannot read; `child` has threads of its own.
    await client.query(`UPDATE data.channels SET metadata_json=$1::jsonb
      WHERE channel_id IN ('child','closed-hidden','closed-visible')`, [thread("root-00")]);
    await client.query(`UPDATE data.channels SET metadata_json=$1::jsonb
      WHERE channel_id IN ('grandchild','775b105d-ac07-4e2c-b966-d8bb09c702ed')`, [thread("child")]);
  } finally {
    await client.end();
  }
  const { spaces } = catalogSpaceControl();
  const read = (principal, familyOfChannelId) => spaces.listChannels({
    requestId: "family-list", spaceId: "space-catalog", principal, limit: 200,
    ...(familyOfChannelId ? { familyOfChannelId } : {}),
  });
  const ids = (listed) => listed.channels.map((channel) => channel.id);
  const user = { kind: "user", id: "user-1" };
  const family = await read(user, "root-00");
  // Grandchildren, siblings and a closed child without a grant never appear.
  assert.deepEqual(ids(family), ["child", "closed-visible", "root-00"]);
  assert.equal(family.cursor, null);
  assert.deepEqual(ids(await read({ kind: "user", id: "owner" }, "root-00")),
    ["child", "closed-hidden", "closed-visible", "root-00"]);
  assert.deepEqual(ids(await read({ kind: "agent", id: "root-00:1" }, "root-00")),
    ["child", "closed-visible", "root-00"]);
  assert.deepEqual(ids(await read(user, "child")),
    ["775b105d-ac07-4e2c-b966-d8bb09c702ed", "child", "grandchild"]);
  // A Channel the principal cannot read yields no row for itself.
  assert.deepEqual(ids(await read(user, "closed-hidden")), []);
  const full = await read(user);
  // The catalog carries each Channel's message head and newest activity; a
  // message append never touches the durable updated_at column.
  const byId = new Map(full.channels.map((channel) => [channel.id, channel]));
  assert.equal(byId.get("child").messageCount, 1);
  assert.equal(byId.get("child").historyHeadSequence, 1);
  assert.equal(byId.get("child").updatedAt, "2026-09-01T04:00:00.000Z");
  assert.equal(byId.get("root-00").messageCount, 0);
  assert.equal(byId.get("root-00").updatedAt, now);
  const fullBytes = JSON.stringify(full).length;
  const familyBytes = JSON.stringify(family).length;
  t.diagnostic(`family list ${familyBytes} bytes vs full catalog ${fullBytes} bytes (${full.channels.length} rows)`);
  assert.ok(full.channels.length > family.channels.length);
  assert.ok(familyBytes < fullBytes);
});

// Finding a conversation used to list every Channel of the Space for the
// caller to filter; the list now keeps only the rows that hold every word.
integration("a list that names words keeps the readable Channels whose name, topic or summary holds them all", async () => {
  await seededWith((client) => client.query(`UPDATE data.channels SET metadata_json=CASE channel_id
      WHEN 'grandchild' THEN jsonb_build_object('topic','Billing egress','summary',7)
      ELSE jsonb_build_object('summary',$1::text) END
    WHERE channel_id IN ('child','closed-hidden','grandchild')`, ["Egress 出流量 review"]));
  const { spaces } = catalogSpaceControl();
  const found = async (principal, ...find) => (await spaces.listChannels({ requestId: "find-list",
    spaceId: "space-catalog", principal, limit: 200, find })).channels.map((channel) => channel.id);
  const user = { kind: "user", id: "user-1" };
  assert.deepEqual(await found(user, "EGRESS"), ["child", "grandchild"]);
  // Every word must appear, across the name and the summary together.
  assert.deepEqual(await found(user, "child", "出流量"), ["child"]);
  assert.deepEqual(await found(user, "egress", "billing"), ["grandchild"]);
  assert.deepEqual(await found(user, "egress", "nothing-holds-this"), []);
  // A closed Channel answers only for those it is open to.
  assert.deepEqual(await found({ kind: "user", id: "owner" }, "egress"), ["child", "closed-hidden", "grandchild"]);
  // No words keep the whole readable list.
  assert.equal((await found(user)).length, 60);
  await assert.rejects(spaces.listChannels({ requestId: "find-many", spaceId: "space-catalog", principal: user,
    find: Array.from({ length: 21 }, (_, index) => `word-${index}`) }), /too many words/u);
});

integration("unreadable Spaces return the same not-found rejection across catalog reads", async (t) => {
  await seed();
  const database = createAuthorityDatabase({ connectionString, shardId: "shard-0" });
  const repository = new PostgresChannelCatalogRepository(database);
  const selections = [
    ["page", (input) => repository.page({ ...input, view: "flat", filter: "all" })],
    ["page without counts", (input) => repository.page({ ...input, view: "flat", filter: "all", includeCounts: false })],
    ["counts", (input) => repository.page({ ...input, view: "flat", filter: "all", countsOnly: true })],
    ["resolve", (input) => repository.resolve({ ...input, channelIds: ["root-40"] })],
    ["metadata resolve", (input) => repository.resolve({ ...input, channelIds: ["root-40"], includeParticipants: false })],
  ];
  for (const principal of [{ kind: "user", id: "outsider" }, { kind: "agent", id: "unregistered" }]) {
    for (const spaceId of ["space-catalog", "missing-space"]) {
      for (const [name, read] of selections) {
        await t.test(`${principal.kind}: ${spaceId}: ${name}`, async () => {
          await assert.rejects(read({ requestId: "catalog-denied", spaceId, principal }), (error) =>
            error instanceof ControlError && error.status === 404 && error.code === "space_not_found" &&
            error.message === "Space not found" && error.retryable === false);
        });
      }
    }
  }
});

integration("channel catalog pages and resolves against PostgreSQL", async () => {
  await seed();
  const database = createAuthorityDatabase({
    connectionString,
    shardId: "shard-0",
    connectTimeoutMs: 60_000,
    statementTimeoutMs: 10_000,
    transactionTimeoutMs: 20_000,
  });
  const catalogSession = database.openSession();
  const repository = new PostgresChannelCatalogRepository(catalogSession, true);
  const base = {
    spaceId: "space-catalog",
    principal: { kind: "user", id: "user-1" },
    filter: "all",
  };

  const first = await repository.page({ ...base, requestId: "flat-1", view: "flat", limit: 50 });
  assert.equal(first.rows.length, 50);
  assert.deepEqual(first.rows.slice(0, 5).map((row) => row.channel.id), [
    "root-40", "child", "grandchild", "775b105d-ac07-4e2c-b966-d8bb09c702ed", "root-54",
  ], "pins lead, then every readable conversation by its own activity, wherever it sits");
  // Message appends advance activity_at, not updated_at. Chat-list clients sort
  // by the serialized updatedAt, so it must carry the newest message's time or a
  // busy Channel ranks by its last config write and disappears down the list.
  assert.equal(first.rows[1].channel.updatedAt, "2026-09-01T04:00:00.000Z");
  // The row carries its newest message, so a list can preview it without a
  // live push; a quiet conversation otherwise reads "No messages yet".
  assert.deepEqual(first.rows[1].channel.headMessage, {
    messageId: "message-1", sequence: 1, authorKind: "user", authorId: "owner",
    sentAt: "2026-09-01T04:00:00.000Z", recalledAt: null,
    preview: null, payloadBundleBase64: null, legacyBody: "hello",
  });
  assert.equal(first.rows[0].channel.headMessage, undefined, "no message, no head");
  // A head with a stored preview returns it instead of its payload.
  const seedClient = new Client({ connectionString });
  await seedClient.connect();
  try {
    await seedClient.query(`UPDATE data.messages SET payload_bundle_base64='AA',
      preview_json='{"bodyPreview":"hello","senderSnapshot":{"label":"Owner"}}' WHERE message_id='message-1'`);
  } finally { await seedClient.end(); }
  const previewed = await repository.page({ ...base, requestId: "flat-preview", view: "flat", limit: 50 });
  const previewedHead = previewed.rows.find((row) => row.channel.id === "child").channel.headMessage;
  assert.deepEqual(previewedHead.preview, { bodyPreview: "hello", senderSnapshot: { label: "Owner" } });
  assert.equal(previewedHead.payloadBundleBase64, null, "the payload stays in PostgreSQL");
  assert.equal(previewedHead.legacyBody, null);
  assert.deepEqual(
    catalogInstances(first.rows[0].channel).map((instance) => ({
      id: instance.id, channelInstanceId: instance.channelInstanceId,
    })),
    [
      { id: "root-40:6", channelInstanceId: "6" },
      { id: "root-40:7", channelInstanceId: "7" },
    ],
  );
  assert.equal(first.counts.active, 60, "every readable conversation is listed");
  assert.deepEqual(catalogInstances(first.rows[0].channel).map(instance => instance.repository),
    ["LambdaLabsHQ/xmatrix", undefined], "the catalog reads each exact Run's admitted repository");
  assert.equal(first.catalogRevision, 77);
  assert.ok(first.nextCursor);

  const second = await repository.page({
    ...base, requestId: "flat-2", view: "flat", limit: 50, cursor: first.nextCursor,
  });
  const listed = [...first.rows, ...second.rows].map((row) => row.channel.id);
  assert.equal(new Set(listed).size, 60);
  assert.deepEqual(listed.slice(-3), ["archive", "closed-visible", "root-00"]);
  assert.equal(listed.includes("closed-hidden"), false);

  const unread = await repository.page({
    ...base, requestId: "unread", view: "flat", filter: "unread",
  });
  assert.deepEqual(unread.rows.map((row) => row.channel.id), ["child"]);

  const search = await repository.page({
    ...base, requestId: "search", view: "search", query: "root 4",
  });
  assert.ok(search.rows.length > 0);
  assert.ok(search.rows.every((row) => row.channel.name.toLowerCase().includes("root 4")));

  const resolved = await repository.resolve({
    requestId: "resolve",
    spaceId: base.spaceId,
    principal: base.principal,
    channelIds: ["root-40", "grandchild", "closed-hidden", "closed-visible"],
  });
  assert.deepEqual(resolved.pathsByChannelId.grandchild, ["grandchild"]);
  assert.equal(
    catalogInstances(resolved.channels.find((channel) => channel.id === "root-40")).length,
    2,
  );
  assert.equal(resolved.pathsByChannelId["closed-hidden"], undefined);
  assert.deepEqual(resolved.pathsByChannelId["closed-visible"], ["closed-visible"]);
  const routeResolved = await repository.resolve({
    requestId: "route-resolve",
    spaceId: base.spaceId,
    principal: base.principal,
    channelIds: [],
    routeToken: "c72dq68erek",
  });
  const routedId = "775b105d-ac07-4e2c-b966-d8bb09c702ed";
  assert.deepEqual(routeResolved.pathsByRouteToken.c72dq68erek, [routedId]);
  const mixed = await repository.resolve({
    requestId: "mixed-resolve", spaceId: base.spaceId, principal: base.principal,
    channelIds: [routedId, "closed-hidden"], routeToken: "c72dq68erek",
  });
  assert.deepEqual(mixed.pathsByRouteToken.c72dq68erek, [routedId]);
  assert.deepEqual(mixed.pathsByChannelId[routedId], [routedId]);
  assert.deepEqual(mixed.channels.map((channel) => channel.id), [routedId]);

  const ownerPage = await repository.page({
    ...base, requestId: "owner", view: "search", query: "closed hidden",
    principal: { kind: "user", id: "owner" },
  });
  assert.equal(ownerPage.rows.some((row) => row.channel.id === "closed-hidden"), true);
  const adminResolved = await repository.resolve({
    requestId: "admin-resolve", spaceId: base.spaceId,
    principal: { kind: "user", id: "admin" },
    channelIds: ["closed-hidden", "direct"],
  });
  assert.deepEqual(adminResolved.pathsByChannelId["closed-hidden"], ["closed-hidden"]);
  assert.equal(adminResolved.pathsByChannelId.direct, undefined);
  const agentPage = await repository.page({
    ...base, requestId: "agent-page", view: "search", query: "closed visible",
    principal: { kind: "agent", id: "root-00:1" },
  });
  assert.equal(agentPage.rows.some((row) => row.channel.id === "closed-visible"), true);
  assert.equal(agentPage.rows.some((row) => row.channel.id === "closed-hidden"), false);
  const agentResolved = await repository.resolve({
    requestId: "agent-resolve", spaceId: base.spaceId,
    principal: { kind: "agent", id: "root-00:1" },
    channelIds: ["closed-visible", "closed-hidden"],
  });
  assert.deepEqual(agentResolved.pathsByChannelId["closed-visible"], ["closed-visible"]);
  assert.equal(agentResolved.pathsByChannelId["closed-hidden"], undefined);
  const deferredPage = await repository.page({
    ...base, requestId: "flat-deferred-counts", view: "flat", includeCounts: false,
  });
  assert.equal(deferredPage.counts, null);
  assert.equal(deferredPage.rows.length, 50);
  const countsOnly = await repository.page({
    ...base, requestId: "counts-only", view: "flat", countsOnly: true,
  });
  assert.equal(countsOnly.rows.length, 0);
  assert.equal(countsOnly.nextCursor, null);
  assert.equal(countsOnly.counts.active, 60);
  await catalogSession.close();

  const directSessionA = database.openSession();
  const directSessionB = database.openSession();
  await directSessionA.health({ requestId: "direct-prewarm-a", operation: "test.prewarm" });
  await directSessionB.health({ requestId: "direct-prewarm-b", operation: "test.prewarm" });
  const directRepositories = [
    new PostgresSpaceControlRepository(directSessionA, "shard-0"),
    new PostgresSpaceControlRepository(directSessionB, "shard-0"),
  ];
  const newConversations = ["a", "b"].map((suffix) => ({
    requestId: `fast-create-${suffix}`, commandId: `fast-create-${suffix}`,
    channelId: `fast-create-${suffix}`, spaceId: base.spaceId,
    name: "New conversation", mode: "open", principal: base.principal,
  }));
  const createdConversations = await Promise.all(newConversations.map((input, index) =>
    directRepositories[index].createChannel(input)));
  assert.equal(new Set(createdConversations.map((channel) => channel.searchRankSeq)).size, 2);
  for (const [index, created] of createdConversations.entries()) {
    assert.match(created.searchRankSeq, /^pg:\d{20}$/u);
    const replay = await directRepositories[index].createChannel(newConversations[index]);
    assert.deepEqual(replay, created);
    const read = await directRepositories[index].getChannel({
      requestId: `fast-read-${index}`, spaceId: base.spaceId,
      channelId: created.id, principal: base.principal,
    });
    assert.equal(read.channel.id, created.id);
    await assert.rejects(directRepositories[index].createChannel({
      ...newConversations[index], commandId: `conflicting-create-${index}`,
    }), (error) => error.code === "channel_exists");
  }
  // Direct conversations are retired: creating one is refused.
  await directSessionB.close();
  await assert.rejects(directRepositories[0].createChannel({
    requestId: "direct-retired", commandId: "direct-retired", channelId: "direct-retired",
    spaceId: base.spaceId, name: "Retired DM", mode: "closed", principal: base.principal,
    metadata: {
      kind: "direct", participantKey: "user:owner\nuser:user-1",
      participants: [{ kind: "user", id: "owner" }, { kind: "user", id: "user-1" }],
    },
  }), (error) => error.code === "direct_conversation_retired");
  const spaces = directRepositories[0];
  const listedChannels = await spaces.listChannels({
    requestId: "presence-list", spaceId: base.spaceId, principal: base.principal, limit: 200,
  });
  assert.equal(
    catalogInstances(listedChannels.channels.find((channel) => channel.id === "root-40")).length,
    2,
  );
  const selectedChannel = await spaces.getChannel({
    requestId: "presence-get", spaceId: base.spaceId,
    channelId: "root-40", principal: base.principal,
  });
  assert.deepEqual(
    catalogInstances(selectedChannel.channel)
      .map((instance) => instance.channelInstanceId),
    ["6", "7"],
  );

  await directSessionA.close();
});

async function transferFixture(targetOwner = "owner") {
  await seed();
  const client = new Client({ connectionString }); await client.connect();
  await client.query(`INSERT INTO control.channel_space_directory
    SELECT channel_id,space_id,updated_at FROM data.channels`);
  const db = createAuthorityDatabase({ connectionString, shardId: "shard-0" });
  const repo = new PostgresSpaceControlRepository(db, "shard-0");
  await repo.createSpace({ requestId: "transfer-target", commandId: "transfer-target",
    spaceId: "transfer-target", ownerUserId: targetOwner, name: "Target Private" });
  return { client, repo,
    propose: (id = "proposal", principal = { kind: "user", id: "owner" }) => repo.createTransferProposal({
      requestId: `draft-${id}`, proposalId: id, channelId: "root-00", targetSpaceId: "transfer-target", principal }),
    ack: (role, userId = "owner", principalKind = "user", proposalId = "proposal") => repo.acknowledgeTransferProposal({
      requestId: crypto.randomUUID(), sourceSpaceId: "space-catalog", proposalId, role,
      principal: { kind: principalKind, id: userId } }),
  };
}

integration("Transfer requires two explicit roles even for one admin and concurrent retries move once", async () => {
  const f = await transferFixture();
  try {
    await f.propose();
    await f.ack("outbound"); await f.ack("outbound");
    assert.equal((await f.client.query("SELECT space_id FROM data.channels WHERE channel_id='root-00'")).rows[0].space_id, "space-catalog");
    const results = await Promise.all(Array.from({ length: 4 }, () => f.ack("inbound")));
    assert.ok(results.every((result) => result.proposal.status === "completed"));
    const row = (await f.client.query("SELECT space_id,version FROM data.channels WHERE channel_id='root-00'")).rows[0];
    assert.equal(row.space_id, "transfer-target"); assert.equal(Number(row.version), 2);
  } finally { await f.client.end(); }
});

integration("a proposal saved before the cutover with a target parent moves the conversation without one", async () => {
  const f = await transferFixture();
  try {
    await f.propose();
    // Proposals from before the cutover could name a parent in the target Space.
    await f.client.query(`UPDATE data.channel_transfer_proposals
      SET target_parent_id='old-parent',
        snapshot_json=jsonb_set(snapshot_json,'{targetParent}','[{"channel_id":"old-parent"}]'::jsonb)
      WHERE proposal_id='proposal'`);
    await f.ack("outbound");
    assert.equal((await f.ack("inbound")).proposal.status, "completed");
    assert.deepEqual((await f.client.query(
      "SELECT space_id FROM data.channels WHERE channel_id='root-00'")).rows,
    [{ space_id: "transfer-target" }]);
  } finally { await f.client.end(); }
});

integration("Source and target admins see one proposal and confirm only their own role", async () => {
  const f = await transferFixture("destination-owner");
  try {
    await f.propose();
    for (const [spaceId, userId] of [["space-catalog", "owner"], ["transfer-target", "destination-owner"]]) {
      const listed = await f.repo.listTransferProposals({ requestId: "list", spaceId, principal: { kind: "user", id: userId } });
      assert.equal(listed.proposals[0].id, "proposal");
      assert.ok(listed.proposals[0].lostUserIds.includes("owner"));
    }
    await assert.rejects(f.ack("inbound"), /requires its Space admin/);
    await assert.rejects(f.ack("outbound", "destination-owner"), /requires its Space admin/);
    await f.ack("inbound", "destination-owner");
    assert.equal((await f.ack("outbound")).proposal.status, "completed");
  } finally { await f.client.end(); }
});

integration("Agent drafts disclose no target membership and never acknowledge or discover queues", async () => {
  const f = await transferFixture();
  try {
    const draft = await f.propose("agent-draft", { kind: "agent", id: "root-00:1" });
    assert.equal(draft.proposal.targetName, undefined);
    assert.equal(draft.proposal.lostUserIds, undefined);
    assert.equal(draft.proposal.canAckInbound, undefined);
    await assert.rejects(f.ack("inbound", "root-00:1", "agent", "agent-draft"), /Only humans/);
    await assert.rejects(f.repo.listTransferProposals({ requestId: "agent-list", spaceId: "transfer-target",
      principal: { kind: "agent", id: "root-00:1" } }), /Only human admins/);
  } finally { await f.client.end(); }
});

integration("Channel, membership and expiration changes invalidate outstanding confirmations", async () => {
  const f = await transferFixture();
  try {
    await f.propose("tree"); await f.ack("outbound", "owner", "user", "tree");
    await f.client.query("UPDATE data.channels SET version=version+1 WHERE channel_id='root-00'");
    await assert.rejects(f.ack("inbound", "owner", "user", "tree"), /tree or access changed/);
    await f.propose("members"); await f.ack("outbound", "owner", "user", "members");
    await f.client.query("UPDATE data.space_members SET version=version+1 WHERE user_id='user-1'");
    await assert.rejects(f.ack("inbound", "owner", "user", "members"), /tree or access changed/);
    await f.propose("expired");
    await f.client.query("UPDATE data.channel_transfer_proposals SET expires_at=now()-interval '1 minute' WHERE proposal_id='expired'");
    await assert.rejects(f.ack("outbound", "owner", "user", "expired"), /expired/);
    assert.equal((await f.client.query("SELECT space_id FROM data.channels WHERE channel_id='root-00'")).rows[0].space_id, "space-catalog");
  } finally { await f.client.end(); }
});

integration("startup resolve omits participants, full reads hydrate them, and ACLs stay current", async () => {
  await seed();
  const observations = [];
  const db = createAuthorityDatabase({ connectionString, shardId: "shard-0",
    observer: event => observations.push(event) });
  const catalog = new PostgresChannelCatalogRepository(db);
  const input = { requestId: "startup", spaceId: "space-catalog",
    principal: { kind: "user", id: "user-1" },
    channelIds: ["root-40", "closed-visible", "closed-hidden"] };
  const lean = await catalog.resolve({ ...input, includeParticipants: false });
  assert.deepEqual(lean.channels.map(channel => channel.id).sort(), ["closed-visible", "root-40"]);
  assert.deepEqual(lean.openChannelHumanMemberIdsBySpace, {});
  for (const channel of lean.channels) {
    assert.equal(Object.hasOwn(channel, "memberPresence"), false);
    assert.equal(Object.hasOwn(channel, "visibleHumanMemberIds"), false);
  }
  assert.equal(observations.some(event => event.queryName.startsWith("channel_agent_presence_window_")), false);
  assert.equal(observations.some(event => event.queryName === "channel_catalog_open_space_members_v2"), false);
  const full = await catalog.resolve(input);
  assert.equal(catalogInstances(full.channels.find(channel => channel.id === "root-40")).length, 2);
  assert.ok(full.channels.find(channel => channel.id === "closed-visible")
    .visibleHumanMemberIds.includes("user:user-1"));
  const spaces = new PostgresSpaceControlRepository(db, "shard-0");
  observations.length = 0;
  const detail = await spaces.getChannel({ ...input, channelId: "root-40" });
  assert.equal(observations.some(event => event.queryName === "channel_get_v7"), true);
  assert.equal(observations.some(event => event.queryName === "space_control_head_read_v1"), false);
  assert.equal(observations.some(event => event.queryName === "channel_list_member_v1"), false);
  assert.deepEqual(detail.channel.memberPresence,
    full.channels.find(channel => channel.id === "root-40").memberPresence);
  await assert.rejects(spaces.getChannel({ ...input, channelId: "closed-hidden" }),
    error => error.code === "channel_not_found");
  await assert.rejects(spaces.getChannel({ ...input, channelId: "direct",
    principal: { kind: "user", id: "admin" } }), error => error.code === "channel_not_found");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("DELETE FROM data.channel_access WHERE channel_id='closed-visible' AND subject_id='user-1'");
  } finally { await client.end(); }
  await assert.rejects(spaces.getChannel({ ...input, channelId: "closed-visible" }),
    error => error.code === "channel_not_found");
  const revoked = await catalog.resolve({ ...input, includeParticipants: false });
  assert.deepEqual(revoked.channels.map(channel => channel.id), ["root-40"]);
});

integration("a registered Instance reads its Space's catalog as the Instance it is authorized as", async () => {
  await seed();
  const client = new Client({ connectionString });
  await client.connect();
  try {
    // A registered Run is authorized as its Instance, which has no Profile row.
    // The binding's registration family is not under test, so its foreign keys
    // are not replayed here.
    await client.query("SET session_replication_role = replica");
    await client.query(`INSERT INTO data.runs
      (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
      VALUES ('root-01:1#1','owner','root-01','running',1,'{}',$1,$1),
        ('root-02:1#1','owner','root-02','running',1,'{}',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.instances
      (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
      VALUES ('root-01:1','root-01:1#1','root-01',1,'online',1,$1,$1),
        ('root-02:1','root-02:1#1','root-02',1,'online',1,$1,$1)`, [now]);
    await client.query(`INSERT INTO data.run_agent_registrations
      (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
       grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
      VALUES ('root-01:1#1','space-catalog','owner','machine-1','claude','owner','allocation-1',repeat('a',64),1,1,1,1,'{}'),
        ('root-02:1#1','other-space','owner','machine-1','claude','owner','allocation-2',repeat('b',64),1,1,1,1,'{}')`);
  } finally {
    await client.end();
  }
  const { database, spaces } = catalogSpaceControl();
  const catalogSession = database.openSession();
  const catalog = new PostgresChannelCatalogRepository(catalogSession, true);
  const registered = { kind: "agent", id: "root-01:1" };
  const elsewhere = { kind: "agent", id: "root-02:1" };

  assert.equal((await spaces.getSpace({ requestId: "instance-space", spaceId: "space-catalog",
    principal: registered })).id, "space-catalog");
  const listed = (await spaces.listChannels({ requestId: "instance-list", spaceId: "space-catalog",
    principal: registered, limit: 200 })).channels.map((channel) => channel.id);
  // Open Channels are readable; a closed Channel the Instance holds no grant for is not.
  assert.ok(listed.includes("root-01"));
  assert.ok(!listed.includes("closed-hidden"));
  const resolved = await catalog.resolve({ requestId: "instance-resolve", spaceId: "space-catalog",
    principal: registered, channelIds: ["root-01", "closed-hidden"] });
  assert.deepEqual(resolved.pathsByChannelId["root-01"], ["root-01"]);
  assert.equal(resolved.pathsByChannelId["closed-hidden"], undefined);

  // An Instance bound in another Space reads nothing here.
  await assert.rejects(spaces.getSpace({ requestId: "elsewhere-space", spaceId: "space-catalog",
    principal: elsewhere }), (error) => error.code === "space_not_found");
  await assert.rejects(spaces.listChannels({ requestId: "elsewhere-list", spaceId: "space-catalog",
    principal: elsewhere }), (error) => error.code === "channel_not_found");
  await catalogSession.close();
});

integration("xMatrix renames a conversation only while its name is automatic; a person's name stays", async () => {
  const { client, repository } = await seededSpaceControl();
  try {
    const current = await autoNamedChild(client);
    const rename = async (name, automaticName) => repository.mutateChannel({
      requestId: `rename-${name}`, commandId: `rename-${name}`, kind: "channel_configure", channelId: "child",
      actorUserId: "owner", expectedVersion: Number((await current()).version), at: new Date().toISOString(),
      name, ...(automaticName ? { automaticName: true } : {}) });

    await rename("Flaky login test", true);
    assert.equal((await current()).name, "Flaky login test");
    assert.equal((await current()).metadata_json.autoName, true, "an automatic name stays automatic");

    await rename("Login reliability", false);
    assert.equal((await current()).name, "Login reliability");
    assert.equal((await current()).metadata_json.autoName, undefined, "a person's rename makes the name theirs");
    await assert.rejects(rename("Something else", true), (error) => error.code === "channel_named_by_person");
    assert.equal((await current()).name, "Login reliability");
  } finally {
    await client.end();
  }
});

async function channelAboutHarness(prefix) {
  const { client, db, repository } = await seededSpaceControl();
  const current = await autoNamedChild(client);
  let step = 0;
  const write = async (fields, actorUserId = "user-1") => repository.mutateChannel({
    requestId: `${prefix}-${++step}`, commandId: `${prefix}-${step}`, kind: "channel_configure", channelId: "child",
    actorUserId, expectedVersion: Number((await current()).version), at: now, ...fields });
  return { client, db, current, write, stepNumber: () => step };
}

integration("xMatrix writes a task's About for a member's Machine, never over a person's change or a further reading", async () => {
  const { client, current, write, stepNumber } = await channelAboutHarness("task");
  try {
    const task = (readRevision, throughSequence, summary, name) => ({ summary,
      ...(name ? { name, automaticName: true } : {}),
      summaryAuthor: { taskId: `channel-about:child:${readRevision}:${throughSequence}`, agentName: "codex",
        readRevision, throughSequence } });
    const conflict = (error) => error.code === "metadata_revision_conflict";

    // The member may not edit the conversation; the About from their Machine is xMatrix's to write.
    await assert.rejects(write({ name: "By hand" }), (error) => error.code === "forbidden");
    await write(task(0, 1, "Fixing login", "Login fixes"));
    let row = await current();
    assert.equal(row.name, "Login fixes");
    assert.equal(row.metadata_json.autoName, true, "the name xMatrix chose stays automatic");
    assert.deepEqual(row.metadata_json.summarySource, {
      author: { kind: "task", agentName: "codex" }, generatedAt: now, throughSequence: 1 });
    const [revision] = (await client.query(`SELECT source_json FROM data.channel_metadata_revisions
      WHERE channel_id='child' ORDER BY revision DESC LIMIT 1`)).rows;
    assert.deepEqual(revision.source_json, { kind: "about_task", actorUserId: "user-1", commandId: `task-${stepNumber()}`,
      taskId: "channel-about:child:0:1", agentName: "codex", readRevision: 0, throughSequence: 1 });

    // Two readings of the same revision: one that read further replaces an older one, never the reverse.
    await write(task(0, 5, "Fixing login and signup"));
    assert.equal((await current()).metadata_json.summary, "Fixing login and signup");
    await assert.rejects(write(task(0, 3, "Fixing login again")), conflict);
    await assert.rejects(write(task(0, 5, "The same reading twice")), conflict);
    assert.equal((await current()).metadata_json.summary, "Fixing login and signup");

    // A person's change after a reading stands.
    await write({ name: "Login reliability" }, "admin");
    await assert.rejects(write(task(2, 9, "Read before the rename")), conflict);
    await write(task(3, 9, "Login reliability work"));
    row = await current();
    assert.equal(row.name, "Login reliability");
    assert.equal(row.metadata_json.summary, "Login reliability work");
    // Nobody outside the Space writes one.
    await assert.rejects(write(task(4, 10, "From a stranger"), "stranger"), (error) => error.code === "forbidden");
  } finally {
    await client.end();
  }
});

integration("Channel About content revision watermarking, autoNameSettled, and debounced schedule CAS", async () => {
  const { client, db, current, write } = await channelAboutHarness("rev-task");
  try {
    const revTask = (readRevision, throughSequence, throughContentRevision, summary, name, settleAutomaticName = false) => ({
      summary,
      ...(name ? { name, automaticName: true } : {}),
      ...(settleAutomaticName ? { settleAutomaticName: true } : {}),
      summaryAuthor: {
        taskId: `channel-about:child:${readRevision}:${throughSequence}:r${throughContentRevision}`,
        agentName: "codex",
        readRevision,
        throughSequence,
        throughContentRevision,
      },
    });
    const conflict = (error) => error.code === "metadata_revision_conflict";

    // Reading at (seq=1, rev=0), then concurrent reading after an in-place edit on #1 (seq=1, rev=1) supersedes it.
    await write(revTask(0, 1, 0, "Partial #1", "Partial"));
    await write(revTask(0, 1, 1, "Edited #1 full prompt", "Channel title & summary"));
    let row = await current();
    assert.equal(row.name, "Channel title & summary");
    assert.equal(row.metadata_json.summarySource.throughContentRevision, 1);
    assert.equal(row.metadata_json.autoNameSettled, undefined, "#1 does not settle autoName yet");
    // Stale reading at (seq=1, rev=0) is rejected after (seq=1, rev=1).
    await assert.rejects(write(revTask(0, 1, 0, "Stale #1")), conflict);

    // Calibrating at seq=2 settles autoName; a human rename clears both autoName and autoNameSettled.
    await write(revTask(2, 2, 1, "Calibrated summary", "Calibrated title", true));
    row = await current();
    assert.equal(row.metadata_json.autoName, true);
    assert.equal(row.metadata_json.autoNameSettled, true);
    await write({ name: "Human title" }, "admin");
    row = await current();
    assert.equal(row.metadata_json.autoName, undefined);
    assert.equal(row.metadata_json.autoNameSettled, undefined);

    // Debounced schedule upsert caps dueAt by dirtySince + maxWaitMs and clears/defers atomically by scheduleVersion.
    const {
      scheduleChannelAboutUpdate,
      readChannelAboutSchedule,
      deferChannelAboutSchedule,
      clearChannelAboutSchedule,
    } = await import("../dist/index.js");
    const t0 = "2026-12-07T10:00:00.000Z";
    const s1 = await scheduleChannelAboutUpdate(db, {
      spaceId: "space-a", channelId: "child", now: t0, dueAt: "2026-12-07T10:00:18.000Z", maxWaitMs: 30_000,
    });
    const s2 = await scheduleChannelAboutUpdate(db, {
      spaceId: "space-a", channelId: "child", now: "2026-12-07T10:00:25.000Z", dueAt: "2026-12-07T10:00:43.000Z", maxWaitMs: 30_000,
    });
    assert.equal(s2.dueAt, "2026-12-07T10:00:30.000Z", "trailing debounce is capped at dirtySince + maxWaitMs");
    assert.ok(s2.scheduleVersion > s1.scheduleVersion);
    // Stale clear with s1.scheduleVersion does not clear s2.
    await clearChannelAboutSchedule(db, { spaceId: "space-a", channelId: "child", scheduleVersion: s1.scheduleVersion });
    assert.ok(await readChannelAboutSchedule(db, "child"));
    // Defer with current scheduleVersion advances dueAt and preserves dirtySince by default.
    await deferChannelAboutSchedule(db, {
      spaceId: "space-a", channelId: "child", scheduleVersion: s2.scheduleVersion, nextDueAt: "2026-12-07T10:00:45.000Z",
    });
    const deferredInFlight = await readChannelAboutSchedule(db, "child");
    assert.equal(deferredInFlight.aboutDueAt, Date.parse("2026-12-07T10:00:45.000Z"));
    assert.equal(deferredInFlight.aboutDirtySince, Date.parse(t0));
    // Deferring for Memory Organizer cooldown resets dirtySince so a later edit gets a fresh debounce window instead of clamping into the past.
    await deferChannelAboutSchedule(db, {
      spaceId: "space-a", channelId: "child", scheduleVersion: s2.scheduleVersion, nextDueAt: "2026-12-07T10:10:00.000Z",
      resetDirtySince: true,
    });
    const deferredOrganizer = await readChannelAboutSchedule(db, "child");
    assert.equal(deferredOrganizer.aboutDueAt, Date.parse("2026-12-07T10:10:00.000Z"));
    assert.equal(deferredOrganizer.aboutDirtySince, undefined);
    const s3 = await scheduleChannelAboutUpdate(db, {
      spaceId: "space-a", channelId: "child", now: "2026-12-07T10:05:00.000Z", dueAt: "2026-12-07T10:05:25.000Z", maxWaitMs: 30_000,
    });
    assert.equal(s3.dueAt, "2026-12-07T10:05:25.000Z", "reset dirtySince gives subsequent edits a fresh debounce window");
    // Clear with current scheduleVersion clears it completely.
    await clearChannelAboutSchedule(db, { spaceId: "space-a", channelId: "child", scheduleVersion: s3.scheduleVersion });
    assert.equal(await readChannelAboutSchedule(db, "child"), null);
  } finally {
    await client.end();
  }
});

/** The `child` conversation, still named automatically, and a reader of its row. */
async function autoNamedChild(client) {
  await client.query(`UPDATE data.channels SET metadata_json = metadata_json || '{"autoName":true}'::jsonb
    WHERE channel_id='child'`);
  return async () => (await client.query(
    "SELECT name, version, metadata_json FROM data.channels WHERE channel_id='child'")).rows[0];
}

async function seededSpaceControl() {
  await seed();
  const db = createAuthorityDatabase({ connectionString, shardId: "shard-0" });
  const repository = new PostgresSpaceControlRepository(db, "shard-0");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(`INSERT INTO control.channel_space_directory
      SELECT channel_id,space_id,updated_at FROM data.channels`);
    return { client, db, repository };
  } catch (error) { await client.end(); throw error; }
}

/** The seeded catalog after one change made on its own connection. */
async function seededWith(change) {
  await seed();
  const client = new Client({ connectionString });
  await client.connect();
  await change(client).finally(() => client.end());
}

function catalogSpaceControl() {
  const database = createAuthorityDatabase({ connectionString, shardId: "shard-0" });
  return { database, spaces: new PostgresSpaceControlRepository(database, "shard-0") };
}

function catalogInstances(channel) {
  const presence = channel.memberPresence;
  assert.deepEqual(Object.keys(presence), ["root-40:6", "root-40:7"]);
  return Object.values(presence).flatMap(member => member.instances);
}

integration("metadata revisions retain full content, reject stale writes, and restore by appending with replay", async () => {
  const { client, repository } = await seededSpaceControl();
  let command = 0;
  const mutate = fields => repository.mutateChannel({ requestId: `revision-${++command}`,commandId: `revision-${command}`,
    kind: "channel_configure", channelId: "child",actorUserId: "owner",at: now,...fields });
  const history = (selection = {}, principal = { kind: "user",id: "owner" }) => repository.metadataHistory({
    requestId: "history",spaceId: "space-catalog",channelId: "child",principal,...selection });
  try {
    await mutate({ name: "First",expectedRevision: 0 });
    await mutate({ name: "Second",expectedRevision: 1 });
    let result = await history();
    assert.deepEqual(result.revisions.map(row => [Number(row.revision),row.name]), [[2,"Second"],[1,"First"],[0,"Child"]]);
    assert.equal(result.revisions[2].source_json.provenanceKnown, false);
    assert.equal(result.revisions[0].source_json.actorUserId, "owner");
    assert.equal(result.hasMore, false);
    assert.equal((await history({ limit: 1 })).hasMore, true);
    assert.deepEqual((await history({ beforeRevision: 2 })).revisions.map(row => Number(row.revision)), [1,0]);
    await assert.rejects(mutate({ name: "Stale",expectedRevision: 0 }), error => error.code === "metadata_revision_conflict");
    assert.equal((await history()).revisions.length, 3);
    const restore = { requestId: "restore",commandId: "restore",kind: "channel_configure",channelId: "child",
      actorUserId: "owner",at: new Date().toISOString(),restoreRevision: 1,expectedRevision: 2 };
    const committed = await repository.mutateChannel(restore);
    assert.deepEqual(await repository.mutateChannel(restore), committed, "exact replay adds nothing");
    result = await history();
    assert.equal(result.currentRevision, 3);
    assert.equal(result.revisions[0].name, "First");
    assert.equal(Number(result.revisions[0].parent_revision), 2);
    assert.equal(result.revisions[0].source_json.restoredFromRevision, 1);
    assert.equal(result.revisions[1].name, "Second", "bad version retained");
    await assert.rejects(client.query(`UPDATE data.channel_metadata_revisions SET name='forged' WHERE channel_id='child'`),
      error => error.code === "23514");
    await assert.rejects(mutate({ restoreRevision: 99,expectedRevision: 3 }), error => error.code === "not_found");
    await assert.rejects(mutate({ restoreRevision: 1 }), error => error.code === "invalid_command");
    assert.equal((await history()).currentRevision, 3);
    // Force a failure after history insertion: transaction rollback preserves both old current and history.
    await client.query(`CREATE FUNCTION pg_temp.fail_metadata_write() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.name='fail-after-history' THEN RAISE EXCEPTION 'forced failure after history' USING ERRCODE='P0001'; END IF;
      RETURN NEW; END; $$`);
    await client.query(`CREATE TRIGGER test_metadata_write_failure BEFORE UPDATE ON data.channels
      FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_metadata_write()`);
    try {
      await assert.rejects(mutate({ name: "fail-after-history",expectedRevision: 3 }), error => error.code === "P0001");
    } finally { await client.query("DROP TRIGGER test_metadata_write_failure ON data.channels"); }
    assert.equal((await history()).revisions.length, 4);
  } finally { await client.end(); }
});

integration("metadata history reads obey current Channel content permissions", async () => {
  const { client, repository } = await seededSpaceControl();
  const history = (channelId, principal) => repository.metadataHistory({ requestId: "history-access",
    spaceId: "space-catalog",channelId,principal });
  try {
    for (const channelId of ["closed-hidden","closed-visible"]) {
      await repository.mutateChannel({ requestId: `metadata-${channelId}`,commandId: `metadata-${channelId}`,
        kind: "channel_configure",channelId,actorUserId: "owner",at: now,name: "History" });
    }
    await assert.rejects(history("closed-hidden",{ kind: "user",id: "user-1" }), error => error.code === "channel_not_found");
    assert.equal((await history("closed-visible",{ kind: "user",id: "user-1" })).revisions.length, 2);
    await client.query(`DELETE FROM data.channel_access WHERE channel_id='closed-visible' AND subject_kind='user'`);
    await assert.rejects(history("closed-visible",{ kind: "user",id: "user-1" }), error => error.code === "channel_not_found");
    await assert.rejects(history("child",{ kind: "user",id: "outsider" }), error => error.code === "channel_not_found");
  } finally { await client.end(); }
});

integration("two writers of the same metadata revision commit exactly one new content version", async () => {
  const { client, repository } = await seededSpaceControl();
  try {
    const results = await Promise.allSettled(["A","B"].map(name => repository.mutateChannel({
      requestId: name,commandId: name,kind: "channel_configure",channelId: "child",actorUserId: "owner",at: now,
      name,expectedRevision: 0 })));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(results.filter(result => result.status === "rejected").length, 1);
    const result = await repository.metadataHistory({ requestId: "history",spaceId: "space-catalog",channelId: "child",
      principal: { kind: "user",id: "owner" } });
    assert.equal(result.currentRevision, 1);
    assert.equal(result.revisions.length, 2);
  } finally { await client.end(); }
});

/**
 * The seeded catalog with two more messages in `child` from an Agent Instance
 * that then sleeps: an older wait and a newer mention.
 */
async function catalogWithSleepingAsker() {
  await seed();
  const client = new Client({ connectionString });
  await client.connect();
  await client.query(`INSERT INTO data.messages SELECT (jsonb_populate_record(NULL::data.messages,
    to_jsonb(source)||jsonb_build_object('message_id',item.id,'search_rank_sequence',item.id,
      'timeline_sequence',item.seq,'author_kind','agent','author_id','root-00:1'))).*
    FROM data.messages source CROSS JOIN (VALUES ('older-wait',2),('newer-mention',3)) item(id,seq)
    WHERE source.message_id='message-1'`);
  await client.query(`UPDATE data.instances SET rest_state='sleeping' WHERE instance_id='root-00:1'`);
  return { client, repository: new PostgresChannelCatalogRepository(
    createAuthorityDatabase({ connectionString, shardId: "shard-0" })) };
}

// The aggregate counts Channels, keeps an acknowledged older wait, and cannot
// pick up another principal's or an unreadable Channel's attention rows.
integration("catalog counts keep older declared waits without multiplying or widening attention", async () => {
  const { client, repository } = await catalogWithSleepingAsker();
  const read = () => repository.page({ requestId: crypto.randomUUID(), spaceId: "space-catalog",
    principal: { kind: "user", id: "user-1" }, view: "flat", filter: "all", countsOnly: true });
  try {
    await client.query(`INSERT INTO data.message_attention
      (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response) VALUES
      ('space-catalog','user:user-1','child','older-wait','reply',2,$1,TRUE),
      ('space-catalog','user:user-1','child','newer-mention','mention',3,$1,FALSE),
      ('space-catalog','user:user-1','closed-hidden','hidden','mention',1,$1,FALSE),
      ('space-catalog','user:someone-else','grandchild','other-principal','mention',1,$1,FALSE)`, [now]);
    await client.query(`INSERT INTO data.delivery_cursors
      (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      VALUES ('space-catalog','user:user-1','child',3,1,$1)`, [now]);
    assert.deepEqual((await read()).counts, { active: 60, unread: 1, mentions: 1 });
    await client.query(`UPDATE data.instances SET rest_state='stopped' WHERE instance_id='root-00:1'`);
    assert.deepEqual((await read()).counts, { active: 60, unread: 0, mentions: 0 });
    await client.query(`DELETE FROM data.delivery_cursors WHERE space_id='space-catalog' AND subject_id='user:user-1'`);
    assert.deepEqual((await read()).counts, { active: 60, unread: 1, mentions: 1 });
  } finally { await client.end(); }
});

// A catalog reader learns what waits on it from its own attention rows, one
// small read for the Space, and it is exactly what each Channel's own row says.
integration("the attention read answers what every resolved Channel row carries, for waiting Channels only", async () => {
  const { client, repository } = await catalogWithSleepingAsker();
  const principal = { kind: "user", id: "user-1" };
  try {
    await client.query(`INSERT INTO data.message_attention
      (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response) VALUES
      ('space-catalog','user:user-1','child','older-wait','reply',2,$1,TRUE),
      ('space-catalog','user:user-1','child','newer-mention','mention',3,$1,FALSE),
      ('space-catalog','user:user-1','root-00','read-already','mention',1,$1,FALSE),
      ('space-catalog','user:user-1','closed-hidden','hidden','mention',1,$1,FALSE),
      ('space-catalog','user:someone-else','grandchild','other-principal','mention',1,$1,FALSE)`, [now]);
    await client.query(`INSERT INTO data.delivery_cursors
      (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      VALUES ('space-catalog','user:user-1','root-00',1,1,$1)`, [now]);
    const read = () => repository.attention({ requestId: crypto.randomUUID(), spaceId: "space-catalog", principal });
    const resolved = async () => (await repository.resolve({ requestId: crypto.randomUUID(),
      spaceId: "space-catalog", principal, channelIds: ["child", "root-00", "grandchild", "closed-hidden"],
      includeParticipants: false })).channels.flatMap((channel) => channel.attention
      ? [{ attention: channel.attention, waitingMessage: channel.waitingMessage }] : []);
    const waiting = await read();
    assert.deepEqual(waiting.map((row) => row.attention.channelId), ["child"]);
    assert.equal(waiting[0].attention.unreadAttentionCount, 3);
    assert.equal(waiting[0].attention.lastMessageId, "newer-mention");
    // The message that waits rides along, as it does on the Channel's own row.
    assert.equal(waiting[0].waitingMessage.messageId, "newer-mention");
    assert.deepEqual(waiting, await resolved());
    // Reading to the head leaves only the wait its asker still holds.
    await client.query(`INSERT INTO data.delivery_cursors
      (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      VALUES ('space-catalog','user:user-1','child',3,1,$1)`, [now]);
    assert.deepEqual((await read()).map(({ attention, waitingMessage }) =>
      [attention.channelId, attention.unreadAttentionCount, attention.lastMessageId, waitingMessage.messageId]),
      [["child", 1, "older-wait", "older-wait"]]);
    assert.deepEqual(await read(), await resolved());
    // The sequence can still be referenced after its message was deleted.
    await client.query(`UPDATE data.messages SET deleted_at=$1 WHERE message_id='older-wait'`, [now]);
    const afterDeletion = await read();
    assert.equal(afterDeletion[0].attention.lastMessageId, "older-wait");
    assert.equal(afterDeletion[0].waitingMessage, undefined);
    assert.equal((await resolved())[0].waitingMessage, undefined);
    await client.query(`UPDATE data.instances SET rest_state='stopped' WHERE instance_id='root-00:1'`);
    assert.deepEqual(await read(), []);
    await assert.rejects(repository.attention({ requestId: crypto.randomUUID(), spaceId: "space-catalog",
      principal: { kind: "user", id: "not-a-member" } }), /Space not found/u);
  } finally { await client.end(); }
});

async function withRecordedCatalog(run) {
  await seed();
  const client = new Client({ connectionString });
  await client.connect();
  const recording = recordedStatements(createAuthorityDatabase({ connectionString, shardId: "shard-0" }));
  try {
    return await run({ client, recording, repository: new PostgresChannelCatalogRepository(recording) });
  } finally {
    await client.query("RESET ALL").catch(() => {});
    await client.end();
  }
}

// Production nested-looped every readable Channel against an aggregate of the
// principal's attention (both estimated at a handful of rows): a Space of
// 2,920 Channels compared 2.7 million pairs, a 2.1 s count. Whichever join the
// planner picks, the count pre-resolves attended Channel IDs into one scalar
// array, avoids per-Channel space_members/message_attention probes, and never
// joins data.spaces.
integration("catalog counts use a single-row attended array without nested-looping or per-Channel member/attention probes", async () => {
  await withRecordedCatalog(async ({ client, recording, repository }) => {
    await client.query(`INSERT INTO data.message_attention
      (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response)
      SELECT 'space-catalog','user:user-1','root-'||LPAD(c::text,2,'0'),
        'attended-'||c||'-'||s,'mention',s,$1,FALSE
      FROM generate_series(0,54) c, generate_series(1,3) s`, [now]);
    await client.query("ANALYZE data.message_attention");
    const page = await repository.page({ requestId: "counts-plan",
      spaceId: "space-catalog", principal: { kind: "user", id: "user-1" },
      view: "flat", filter: "all", countsOnly: true });
    // The seed already holds a mention in one more Channel.
    assert.deepEqual(page.counts, { active: 60, unread: 56, mentions: 56 });
    const counts = recording.statements.find((query) => query.name === "channel_catalog_counts_v15");
    assert.ok(counts, "expected channel_catalog_counts_v15");
    for (const planner of ["RESET ALL", "SET enable_hashjoin = off; SET enable_mergejoin = off"]) {
      await client.query(planner);
      const plan = (await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${counts.text}`, counts.values))
        .rows[0]["QUERY PLAN"][0].Plan;
      const nodes = [...planNodes(plan)];
      const compared = nodes.reduce((total, node) =>
        total + (node["Rows Removed by Join Filter"] ?? 0), 0);
      assert.ok(compared <= 60, `${planner}: counting 60 Channels discarded ${compared} joined rows`);
      const memberLoops = nodes.filter((node) => node["Relation Name"] === "space_members")
        .reduce((sum, node) => sum + (node["Actual Loops"] ?? 0), 0);
      assert.ok(memberLoops <= 1, `${planner}: counts probed space_members ${memberLoops} times instead of <=1`);
      const spacesNodes = nodes.filter((node) => node["Relation Name"] === "spaces");
      assert.equal(spacesNodes.length, 0, `${planner}: counts should not touch data.spaces`);
      const attentionLoops = nodes.filter((node) => node["Relation Name"] === "message_attention")
        .reduce((sum, node) => sum + (node["Actual Loops"] ?? 0), 0);
      assert.ok(attentionLoops <= 4, `${planner}: counts looped message_attention ${attentionLoops} times instead of <=4`);
    }
  });
});

integration("catalog page pushes search filters before authorization, defers wide joins to page_rows, and skips delivery_cursors for filter=all candidates", async () => {
  await withRecordedCatalog(async ({ client, recording, repository }) => {
    await client.query(`INSERT INTO data.delivery_cursors
      (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      SELECT 'space-catalog','user:user-1','root-'||LPAD(c::text,2,'0'),1,1,$1
      FROM generate_series(0,54) c`, [now]);
    await client.query("ANALYZE data.channels, data.delivery_cursors, data.channel_access");
    const search = await repository.page({
      requestId: "search-plan", spaceId: "space-catalog",
      principal: { kind: "user", id: "user-1" },
      view: "search", filter: "all", query: "root 40", includeCounts: false,
    });
    assert.deepEqual(search.rows.map((row) => row.channel.id), ["root-40"]);
    const flat = await repository.page({
      requestId: "flat-plan", spaceId: "space-catalog",
      principal: { kind: "user", id: "user-1" },
      view: "flat", filter: "all", limit: 5, includeCounts: false,
    });
    assert.equal(flat.rows.length, 5);
    const searchStmt = recording.statements.find((query) => query.name === "channel_catalog_page_search_all_v27");
    const flatStmt = recording.statements.find((query) => query.name === "channel_catalog_page_flat_all_v27");
    assert.ok(searchStmt, "expected channel_catalog_page_search_all_v27");
    assert.ok(flatStmt, "expected channel_catalog_page_flat_all_v27");
    const searchPlan = (await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${searchStmt.text}`, searchStmt.values))
      .rows[0]["QUERY PLAN"][0].Plan;
    const flatPlan = (await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${flatStmt.text}`, flatStmt.values))
      .rows[0]["QUERY PLAN"][0].Plan;
    const cursorScans = (plan) => [...planNodes(plan)].filter((node) => node["Relation Name"] === "delivery_cursors");
    const searchCursorLoops = cursorScans(searchPlan).reduce((sum, node) => sum + (node["Actual Loops"] ?? 0), 0);
    const flatCursorLoops = cursorScans(flatPlan).reduce((sum, node) => sum + (node["Actual Loops"] ?? 0), 0);
    assert.equal(cursorScans(searchPlan).length, 1, "search filter=all touches delivery_cursors only in page_rows");
    assert.equal(searchCursorLoops, 1, "search filter=all probes delivery_cursors only for matched page rows");
    assert.equal(cursorScans(flatPlan).length, 1, "flat filter=all touches delivery_cursors only in page_rows");
    assert.ok(flatCursorLoops <= 6, `flat limit=5 probed delivery_cursors ${flatCursorLoops} times instead of <=6`);
    const flatNodes = [...planNodes(flatPlan)];
    const flatMemberLoops = flatNodes.filter((node) => node["Relation Name"] === "space_members")
      .reduce((sum, node) => sum + (node["Actual Loops"] ?? 0), 0);
    // One O(1) lookup for principal_context + one O(1) scan for folded open_space_member_ids
    // (eliminating the separate channel_catalog_open_space_members_v2 round trip), never per row.
    assert.ok(flatMemberLoops <= 2, `flat limit=5 probed space_members ${flatMemberLoops} times instead of <=2`);
    assert.equal(
      recording.statements.some((query) => query.name === "channel_catalog_open_space_members_v2"),
      false,
      "open_space_member_ids should fold into channel_catalog_page without a second round trip",
    );
    const flatSpacesLoops = flatNodes.filter((node) => node["Relation Name"] === "spaces")
      .reduce((sum, node) => sum + (node["Actual Loops"] ?? 0), 0);
    assert.ok(flatSpacesLoops <= 6, `flat limit=5 probed data.spaces ${flatSpacesLoops} times instead of <=6`);
    const authorizedCte = [...planNodes(searchPlan)].find((node) => node["Subplan Name"] === "CTE authorized_channels");
    assert.ok(authorizedCte, "expected materialized authorized_channels CTE");
    assert.equal(authorizedCte["Actual Rows"], 1, "search pushes name predicate into authorized_channels");
  });
});

integration("context-backed catalog_read matches channelCapabilityPredicate for every principal role and agent scope", async () => {
  await withRecordedCatalog(async ({ client }) => {
    await client.query(`INSERT INTO data.space_members
      (space_id,user_id,role,version,email,display_name,created_at,updated_at)
      VALUES ('space-catalog','viewer-1','viewer',1,'viewer@example.test','Viewer',$1,$1),
        ('space-catalog','participant-1','participant',1,'participant@example.test','Participant',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.runs
      (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
      VALUES ('closed-hidden:1#1','owner','closed-hidden','running',1,'{}',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.instances
      (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
      VALUES ('closed-hidden:1','closed-hidden:1#1','closed-hidden',1,'online',1,$1,$1)`, [now]);
    await client.query("SET session_replication_role = replica");
    try {
      await client.query(`INSERT INTO data.run_agent_registrations
        (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
         grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        VALUES ('closed-hidden:1#1','space-catalog','owner','machine-1','claude','owner',
          'allocation-closed-hidden:1#1',repeat('a',64),1,1,1,1,'{}')`);
    } finally { await client.query("SET session_replication_role = origin"); }

    const directSql = `SELECT c.channel_id FROM data.channels c
      WHERE c.space_id=$1 AND ${channelCapabilityPredicate({
        capability: "catalog_read", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$2",
      })} ORDER BY c.channel_id`;
    const contextSql = `WITH catalog_input AS (
        SELECT $1::text AS space_id,$2::text AS principal_id,$3::text AS principal_kind
      ), ${catalogPrincipalContextCte("catalog_input")}
      SELECT c.channel_id FROM data.channels c
      CROSS JOIN catalog_input input CROSS JOIN principal_context context
      WHERE c.space_id=input.space_id AND ${catalogReadChannelPredicateFromContext({
        channelAlias: "c", principalKindSql: "input.principal_kind", principalIdSql: "input.principal_id",
      })} ORDER BY c.channel_id`;

    for (const [kind, id] of [
      ["user", "owner"],
      ["user", "admin"],
      ["user", "user-1"],
      ["user", "viewer-1"],
      ["user", "participant-1"],
      ["user", "outsider"],
      ["agent", "root-00:1"],
      ["agent", "closed-hidden:1"],
      ["agent", "unregistered-agent"],
    ]) {
      const direct = (await client.query(directSql, ["space-catalog", id, kind])).rows.map((r) => r.channel_id);
      const fromContext = (await client.query(contextSql, ["space-catalog", id, kind])).rows.map((r) => r.channel_id);
      assert.deepEqual(fromContext, direct, `catalog_read mismatch for ${kind}:${id}`);
    }
  });
});

integration("a later edit previews the edited message while the append head and read cursor stay put", async () => {
  await withRecordedCatalog(async ({ client, repository }) => {
    await client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,
       legacy_body,created_at)
      VALUES ('space-catalog','child','tail',2,1,'user','owner','message','hash-2',
        'inline','inline',$1::timestamptz + interval '5 hours',$1::timestamptz + interval '5 hours',
        'message-rank-2','tail',$1)`, [now]);
    const editedAt = "2026-09-01T06:00:00.000Z";
    await client.query(`UPDATE data.messages SET edited_at=$1, updated_at=$1, entity_version=2
      WHERE message_id='message-1'`, [editedAt]);
    await client.query(`INSERT INTO data.message_mutations VALUES
      ('space-catalog','child','message-1',2,'edit','{}','user','owner',$1)`, [editedAt]);
    const page = await repository.page({
      requestId: "preview-edit", spaceId: "space-catalog",
      principal: { kind: "user", id: "user-1" },
      view: "flat", filter: "all", limit: 10, includeCounts: false,
    });
    const child = page.rows.find((row) => row.channel.id === "child").channel;
    assert.equal(child.historyHeadSequence, 2);
    assert.equal(child.readSequence, 0);
    assert.equal(child.headMessage.messageId, "message-1");
    assert.equal(child.headMessage.sequence, 1);
    assert.equal(child.headMessage.editedAt, editedAt);
  });
});

integration("catalog page preview fast path falls back when head message is an agent instruction", async () => {
  await withRecordedCatalog(async ({ client, repository }) => {
    await client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,
       legacy_body,created_at)
      VALUES ('space-catalog','child','instruction-2',2,1,'system','system',
        'xmatrix.switch-continuation','hash-2','inline','inline',
        $1::timestamptz + interval '5 hours',$1::timestamptz + interval '5 hours',
        'message-rank-2','hidden instruction',$1)`, [now]);
    const page = await repository.page({
      requestId: "preview-fallback", spaceId: "space-catalog",
      principal: { kind: "user", id: "user-1" },
      view: "flat", filter: "all", limit: 10, includeCounts: false,
    });
    const child = page.rows.find((row) => row.channel.id === "child")?.channel;
    assert.ok(child, "expected child row in flat page");
    assert.equal(child.historyHeadSequence, 2);
    assert.equal(child.headMessage?.messageId, "message-1");
    assert.equal(child.headMessage?.legacyBody, "hello");
  });
});

// When delivery_cursors / message_attention hold rows across many Spaces and
// principals, joining on CTE columns (`input.space_id`) prevents PostgreSQL
// from pushing `(space_id, subject_id)` into Hash Right Join inner scans and
// triggers full-table Seq Scans. Direct `$1`/`$2`/`$3` filters prevent that
// under both custom and generic plans.
integration("catalog counts push space and subject parameters into delivery_cursors and message_attention without Seq Scans across Spaces", async () => {
  await withRecordedCatalog(async ({ client, recording, repository }) => {
    await client.query(`INSERT INTO data.spaces
      (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      SELECT 'other-space-'||s,'owner','Other '||s,'other-sr-'||s,1,'{}',$1,$1
      FROM generate_series(1,5) s`, [now]);
    await client.query(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at)
      SELECT 'other-'||s||'-'||c,'other-space-'||s,'Other '||s||' '||c,'other-'||s||'-'||c,'open',
        'other-ch-sr-'||s||'-'||c,1,'{}',$1,$1,$1
      FROM generate_series(1,5) s, generate_series(1,400) c`, [now]);
    await client.query(`INSERT INTO data.delivery_cursors
      (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      SELECT 'other-space-'||s,'user:other-'||u,'other-'||s||'-'||c,3,1,$1
      FROM generate_series(1,5) s, generate_series(1,5) u, generate_series(1,400) c`, [now]);
    await client.query(`INSERT INTO data.message_attention
      (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response)
      SELECT 'other-space-'||s,'user:other-'||u,'other-'||s||'-'||c,'other-msg-'||s||'-'||u||'-'||c,'mention',2,$1,FALSE
      FROM generate_series(1,5) s, generate_series(1,3) u, generate_series(1,200) c`, [now]);
    await client.query("ANALYZE data.channels, data.delivery_cursors, data.message_attention");

    const page = await repository.page({
      requestId: "counts-multi-space", spaceId: "space-catalog",
      principal: { kind: "user", id: "user-1" },
      view: "flat", filter: "all", countsOnly: true,
    });
    assert.deepEqual(page.counts, { active: 60, unread: 1, mentions: 1 });
    const counts = recording.statements.find((query) => query.name === "channel_catalog_counts_v15");
    assert.ok(counts, "expected channel_catalog_counts_v15");

    for (const mode of ["RESET ALL", "RESET ALL; SET plan_cache_mode = force_generic_plan"]) {
      await client.query(mode);
      const plan = (await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${counts.text}`, counts.values))
        .rows[0]["QUERY PLAN"][0].Plan;
      const nodes = [...planNodes(plan)];
      for (const table of ["delivery_cursors", "message_attention", "channels"]) {
        const seqScans = nodes.filter((node) => node["Node Type"] === "Seq Scan" && node["Relation Name"] === table);
        assert.equal(seqScans.length, 0, `${mode}: unexpected Seq Scan on data.${table}`);
      }
    }
  });
});

// Channels accumulate non-reading tail rows (`xmatrix.activity`, instructions,
// norn-ask) past a reader's cursor. `messages_channel_readable_timeline_v3_idx`
// lets PostgreSQL answer unread and effective-read-sequence probes with an
// Index-Only Scan instead of heap-fetching every activity row (XMATRIX-HUB-F5/F8),
// and pushing the preview guard inside `PREVIEW_FALLBACK_JOIN` skips the
// fallback scan whenever `head` is already previewable.
integration("catalog counts, page, and resolve use messages_channel_readable_timeline_v3_idx and short-circuit preview_fallback", async () => {
  await withRecordedCatalog(async ({ client, recording, repository }) => {
    await client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,deleted_at,updated_at,
       search_rank_sequence,legacy_body,created_at)
      SELECT 'space-catalog','root-'||LPAD(c::text,2,'0'),
        'hist-'||c||'-'||s,s,1,'user','owner',
        CASE WHEN s > 10 THEN 'xmatrix.activity' ELSE 'xmatrix.message.text' END,
        'hash-'||c||'-'||s,'inline','inline',$1::timestamptz + (s||' seconds')::interval,
        NULL,$1::timestamptz + (s||' seconds')::interval,
        'hist-rank-'||LPAD(c::text,2,'0')||'-'||LPAD(s::text,4,'0'),'body',$1
      FROM generate_series(0,54) c, generate_series(1,90) s`, [now]);
    await client.query(`INSERT INTO data.delivery_cursors
      (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      SELECT 'space-catalog','user:user-1','root-'||LPAD(c::text,2,'0'),10,1,$1
      FROM generate_series(0,54) c
      ON CONFLICT (space_id,subject_id,channel_id) DO UPDATE SET acknowledged_sequence = EXCLUDED.acknowledged_sequence`, [now]);
    await client.query("VACUUM ANALYZE data.messages, data.delivery_cursors, data.channels");

    const countsPage = await repository.page({
      requestId: "counts-readable-timeline", spaceId: "space-catalog",
      principal: { kind: "user", id: "user-1" },
      view: "flat", filter: "all", countsOnly: true,
    });
    assert.deepEqual(countsPage.counts, { active: 60, unread: 1, mentions: 1 });
    await repository.page({
      requestId: "page-readable-timeline", spaceId: "space-catalog",
      principal: { kind: "user", id: "user-1" },
      view: "flat", filter: "all", limit: 10, includeCounts: false,
    });
    await repository.resolve({
      requestId: "resolve-readable-timeline", spaceId: "space-catalog",
      principal: { kind: "user", id: "user-1" },
      channelIds: ["root-00", "root-10", "root-20", "root-40", "child"],
    });

    const countsStmt = recording.statements.find((query) => query.name === "channel_catalog_counts_v15");
    const pageStmt = recording.statements.find((query) => query.name === "channel_catalog_page_flat_all_v27");
    const resolveStmt = recording.statements.find((query) => query.name === "channel_catalog_resolve_v26");
    for (const stmt of [countsStmt, pageStmt, resolveStmt]) {
      assert.ok(stmt, "expected recorded catalog statement");
      for (const mode of ["RESET ALL", "RESET ALL; SET plan_cache_mode = force_generic_plan"]) {
        await client.query(mode);
        const plan = (await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${stmt.text}`, stmt.values))
          .rows[0]["QUERY PLAN"][0].Plan;
        const nodes = [...planNodes(plan)];
        const readableScans = nodes.filter((node) => node["Index Name"] === "messages_channel_readable_timeline_v3_idx");
        assert.ok(readableScans.length > 0, `${stmt.name} (${mode}): expected Index-Only Scan on messages_channel_readable_timeline_v3_idx`);
        for (const node of readableScans) {
          assert.equal(node["Node Type"], "Index Only Scan", `${stmt.name} (${mode}): expected Index Only Scan on readable timeline index`);
          const removed = (node["Rows Removed by Filter"] ?? 0) * (node["Actual Loops"] ?? 1);
          assert.equal(removed, 0, `${stmt.name} (${mode}): filtered ${removed} activity rows`);
        }
        if (stmt.name !== "channel_catalog_counts_v15") {
          // Every sampled Channel has a previewable head (text or activity),
          // so preview_fallback must never scan data.messages.
          const previewFallbackScans = nodes.filter((node) =>
            node["Relation Name"] === "messages" && node["Alias"] === "message_1");
          for (const node of previewFallbackScans) {
            assert.equal(node["Actual Loops"] ?? 0, 0,
              `${stmt.name} (${mode}): preview_fallback ran ${node["Actual Loops"]} times for previewable heads`);
          }
        }
      }
    }
  });
});

// XMATRIX-HUB-F8: a lookup for one Channel scanned the entire Space. A null
// attention sequence still triggered a history scan for every returned row.
integration("catalog resolve bounds Channel reads and skips messages without a waiting sequence", async () => {
  await withRecordedCatalog(async ({ client, recording, repository }) => {
    await client.query(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      SELECT 'unrelated-'||i,'space-catalog','Other '||i,'other-'||i,'open',
        'rank-'||i,1,'{}',$1,$1 FROM generate_series(1,4200) i`, [now]);
    await client.query("ANALYZE data.channels");
    const result = await repository.resolve({
      requestId: "bounded-resolve", spaceId: "space-catalog",
      principal: { kind: "user", id: "owner" }, channelIds: ["child"], includeParticipants: false,
    });
    assert.deepEqual(result.pathsByChannelId.child, ["child"]);
    assert.equal(result.channels[0].waitingMessage, undefined);
    const stmt = recording.statements.find((query) => query.name.startsWith("channel_catalog_resolve_"));
    for (const mode of ["auto", "force_generic_plan"]) {
      await client.query(`SET plan_cache_mode = ${mode}`);
      const plan = (await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${stmt.text}`, stmt.values))
        .rows[0]["QUERY PLAN"][0].Plan;
      const nodes = [...planNodes(plan)];
      const channels = nodes.filter((n) => n["Relation Name"] === "channels");
      const reads = channels.reduce((count, n) =>
        count + n["Actual Loops"] * (n["Actual Rows"] + (n["Rows Removed by Filter"] ?? 0)), 0);
      assert.equal(reads, 1, `${mode}: one requested id read ${reads} Channel rows`);
      const waiting = nodes.filter((n) => n["Relation Name"] === "messages" &&
        [n["Index Cond"], n.Filter].some((expr) => expr?.includes("last_attention_sequence")));
      assert.ok(waiting.length > 0, "expected a waiting-message lookup");
      for (const scan of waiting) assert.equal(scan["Actual Loops"], 0, `${mode}: read a missing wait`);
    }
  });
});

// XMATRIX-HUB-HV: correlated `m.space_id = c.space_id` inside LATERAL head
// lookups hid `$1`'s MCV selectivity under multi-space skew, so PostgreSQL
// estimated 1 row/channel and chose partial `messages_channel_position_idx` +
// Sort (scanning every live message) instead of `messages_channel_history_idx`.
integration("head message lateral lookups bind $1 and scan messages_channel_history_idx", async () => {
  await withRecordedCatalog(async ({ client, recording, repository }) => {
    await client.query(`INSERT INTO data.spaces
      (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      SELECT 'decoy-'||i,'owner','Decoy '||i,'decoy-rank-'||i,1,'{}',$1,$1 FROM generate_series(1,60) i`, [now]);
    await client.query(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      SELECT 'decoy-ch-'||i,'decoy-'||i,'D '||i,'d-'||i,'open','drank-'||i,1,'{}',$1,$1
      FROM generate_series(1,60) i`, [now]);
    await client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,created_at)
      SELECT 'decoy-'||i,'decoy-ch-'||i,'dm-'||i,1,1,'user','owner','xmatrix.message.text',
        repeat('b',64),'hot-inline','inline',$1,$1,'dm-'||i,$1 FROM generate_series(1,60) i`, [now]);
    await client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,
       deleted_at,created_at)
      SELECT 'space-catalog','root-00','hist-'||i,100+i,1,'user','owner','xmatrix.message.text',
        repeat('c',64),'hot-inline','inline',$1::timestamptz + i * interval '1 second',
        $1::timestamptz + i * interval '1 second','hist-'||i,
        CASE WHEN i % 50 = 0 THEN $1::timestamptz ELSE NULL END,$1
      FROM generate_series(1,250) i`, [now]);
    await client.query("ANALYZE data.messages");
    await client.query("ANALYZE data.channels");

    const session = recording.openSession();
    try {
      await session.transaction({ requestId: "head-plan-page", operation: "page.links", spaceId: "space-catalog",
        statement: "single_read", readOnly: true }, (tx) =>
        describePageConversations(tx, "space-catalog", "owner", ["root-00", "child"], { includeAgents: false }));
    } finally {
      await session.close();
    }
    await repository.page({
      requestId: "head-plan-catalog", spaceId: "space-catalog",
      principal: { kind: "user", id: "owner" }, view: "flat", filter: "all", limit: 5, includeCounts: false,
    });
    await repository.resolve({
      requestId: "head-plan-resolve", spaceId: "space-catalog",
      principal: { kind: "user", id: "owner" }, channelIds: ["root-00"], includeParticipants: false,
    });
    await new PostgresSpaceControlRepository(recording, "shard-0").listChannels({
      requestId: "head-plan-list", spaceId: "space-catalog",
      principal: { kind: "user", id: "owner" }, limit: 10,
    });

    for (const name of [
      "page_conversations_v2",
      "channel_catalog_page_flat_all_v27",
      "channel_catalog_resolve_v26",
      "channel_list_v14",
    ]) {
      const stmt = recording.statements.find((query) => query.name === name);
      assert.ok(stmt, `expected recorded ${name}`);
      await client.query("RESET ALL");
      const plan = (await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${stmt.text}`, stmt.values))
        .rows[0]["QUERY PLAN"][0].Plan;
      const nodes = [...planNodes(plan)];
      const posScans = nodes.filter((n) => n["Index Name"] === "messages_channel_position_idx");
      assert.equal(posScans.length, 0, `${name}: must not scan messages_channel_position_idx for head lookup`);
      const histScans = nodes.filter((n) => n["Index Name"] === "messages_channel_history_idx");
      assert.ok(histScans.length > 0, `${name}: expected Index Scan on messages_channel_history_idx`);
    }
  });
});
