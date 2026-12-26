import assert from "node:assert/strict";

import {
  clearChannelAboutSchedule,
  ControlError,
  createAuthorityDatabase,
  deferChannelAboutSchedule,
  PostgresChannelCatalogRepository,
  PostgresSpaceControlRepository,
  readChannelAboutSchedule,
  scheduleChannelAboutUpdate,
} from "../dist/index.js";
import {
  catalogPrincipalContextCte,
  catalogReadChannelPredicateFromContext,
  channelCapabilityPredicate,
} from "../dist/channel-capability-policy.js";
import { connectionString, integration } from "./postgres-database.fixture.mjs";
import { planNodes, recordedStatements } from "./recording-database.fixture.mjs";
import { withPgClient as withClient } from "./pg-seed.fixture.mjs";

const now = "2026-09-01T00:00:00.000Z";
const USER1 = { kind: "user", id: "user-1" };
const OWNER = { kind: "user", id: "owner" };
const makeDb = (opts = {}) => createAuthorityDatabase({ connectionString, shardId: "shard-0", ...opts });

async function seed() {
  await withClient(async (client) => {
    await client.query(`TRUNCATE
      data.space_agent_registration_access,data.channel_transfer_proposals,data.outbox,data.idempotency_keys,data.message_mutations,control.scoped_control_command_replays,
      control.channel_space_directory,control.channel_space_routes,control.entity_space_routes,control.public_share_routes,
      control.user_space_memberships,control.user_space_membership_routes,data.space_billing_usage,
      data.message_attachments,data.message_attachment_refs,data.trace_access_grants,
      data.app_source_relations,data.delivery_cursors,data.message_attention,data.messages,data.instances,data.runs,
      data.channel_access,data.user_space_channel_view_preferences,data.channels,data.space_control_heads,
      data.space_members,data.spaces,control.space_placement,control.postgres_shards CASCADE`);
    await client.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at) VALUES ('shard-0','active','test',$1,$1)`, [now]);
    await client.query(`INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,target_shard_id,plan_class,created_at,updated_at)
      VALUES ('space-catalog','shard-0',1,'active',NULL,'test',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ('space-catalog','owner','Catalog test','space-rank',1,'{}',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,email,display_name,created_at,updated_at) VALUES
      ('space-catalog','user-1','member',1,'user@example.test','User',$1,$1),
      ('space-catalog','owner','owner',1,'owner@example.test','Owner',$1,$1),
      ('space-catalog','admin','admin',1,'admin@example.test','Admin',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.space_control_heads (space_id,commit_sequence,updated_at) VALUES ('space-catalog',77,$1)`, [now]);
    await client.query(`INSERT INTO data.user_space_channel_view_preferences (space_id,user_id,follow_up_review_schedule,pinned_channel_ids_json,version,created_at,updated_at)
      VALUES ('space-catalog','user-1','off','["root-40"]',1,$1,$1)`, [now]);
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at)
      SELECT 'root-'||LPAD(v::text,2,'0'),'space-catalog','Root '||LPAD(v::text,2,'0'),'root-'||LPAD(v::text,2,'0'),'open',
        'channel-root-'||LPAD(v::text,2,'0'),1,'{}',$1,$1,$1::timestamptz + (v||' minutes')::interval
      FROM generate_series(0,54) v`, [now]);
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at) VALUES
      ('child','space-catalog','Child','child','open','channel-child',1,'{}',$1,$1,$1::timestamptz + interval '2 hours'),
      ('grandchild','space-catalog','Grandchild','grandchild','open','channel-grandchild',1,'{}',$1,$1,$1::timestamptz + interval '3 hours'),
      ('775b105d-ac07-4e2c-b966-d8bb09c702ed','space-catalog','Route target','route-target','open','channel-route-target',1,'{}',$1,$1,$1::timestamptz + interval '1 hour'),
      ('archive','space-catalog','Archive','archive','open','channel-archive',1,'{}',$1,$1,$1),
      ('closed-hidden','space-catalog','Closed hidden','closed-hidden','closed','channel-closed-hidden',1,'{}',$1,$1,$1),
      ('closed-visible','space-catalog','Closed visible','closed-visible','closed','channel-closed-visible',1,'{}',$1,$1,$1)`, [now]);
    await client.query(`INSERT INTO data.channel_access (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at) VALUES
      ('space-catalog','closed-visible','user','user-1',1,$1,$1),('space-catalog','closed-visible','agent','root-00:1',1,$1,$1)`, [now]);
    await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES
      ('root-00:1#1','owner','root-00','running',1,'{}',$1,$1),
      ('root-40:6#1','owner','root-40','running',1,'{"executionKey":"execution-6","machineId":"machine-1","hostId":"host-1","remoteRepo":"LambdaLabsHQ/xmatrix"}',$1,$1),
      ('root-40:7#1','owner','root-40','running',1,'{"executionKey":"execution-7","machineId":"machine-1","hostId":"host-1"}',$1,$1),
      ('root-40:8#1','owner','root-40','completed',1,'{"executionKey":"execution-terminal-ghost","machineId":"machine-1","hostId":"host-1"}',$1,$1),
      ('root-40:9#1','owner','root-40','finished',1,'{"executionKey":"execution-offline"}',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES
      ('root-00:1','root-00:1#1','root-00',1,'online',1,$1,$1),('root-40:6','root-40:6#1','root-40',6,'online',1,$1,$1),
      ('root-40:7','root-40:7#1','root-40',7,'busy',1,$1,$1),('root-40:8','root-40:8#1','root-40',8,'online',1,$1,$1),
      ('root-40:9','root-40:9#1','root-40',9,'offline',1,$1,$1)`, [now]);
    await client.query("SET session_replication_role = replica");
    try {
      await client.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
        grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        SELECT run_id,'space-catalog',owner_user_id,'machine-1','claude',owner_user_id,'allocation-'||run_id,repeat('a',64),1,1,1,1,'{}' FROM data.runs`);
    } finally { await client.query("SET session_replication_role = origin"); }
    await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at)
      VALUES ('space-catalog','child','message-1',1,1,'user','owner','message','hash','inline','inline',
        $1::timestamptz + interval '4 hours',$1::timestamptz + interval '4 hours','message-rank','hello',$1)`, [now]);
    await client.query(`INSERT INTO data.message_attention (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at)
      VALUES ('space-catalog','user:user-1','child','message-1','mention',1,$1::timestamptz + interval '4 hours')`, [now]);
    await client.query(`UPDATE data.channels SET activity_at=$1::timestamptz + interval '4 hours' WHERE channel_id='child' AND space_id='space-catalog'`, [now]);
  });
}

async function withSeededSpaceControl(fn) {
  await seed();
  const db = makeDb();
  const repository = new PostgresSpaceControlRepository(db, "shard-0");
  return withClient(async (client) => {
    await client.query(`INSERT INTO control.channel_space_directory SELECT channel_id,space_id,updated_at FROM data.channels`);
    return fn({ client, db, repository });
  });
}

async function withRecordedCatalog(fn) {
  await seed();
  const recording = recordedStatements(makeDb());
  return withClient(async (client) => {
    try {
      return await fn({ client, recording, repository: new PostgresChannelCatalogRepository(recording) });
    } finally {
      await client.query("RESET ALL").catch(() => {});
    }
  });
}

async function explainStmt(client, stmt, modeSql) {
  if (modeSql) await client.query(modeSql);
  const plan = (await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${stmt.text}`, stmt.values)).rows[0]["QUERY PLAN"][0].Plan;
  return [...planNodes(plan)];
}

function catalogInstances(channel) {
  const presence = channel.memberPresence;
  assert.deepEqual(Object.keys(presence), ["root-40:6", "root-40:7"]);
  return Object.values(presence).flatMap((m) => m.instances);
}

integration("Channel transfers: move isolation, two-role acks, legacy parent cutover, admin/agent boundaries, and invalidation", async () => {
  await withSeededSpaceControl(async ({ client, repository }) => {
    const attachmentHash = "a".repeat(64);
    await repository.createSpace({ requestId: "move-target", commandId: "move-target", spaceId: "move-target", ownerUserId: "owner", name: "Private" });
    await client.query(`INSERT INTO data.message_attachments (space_id,attachment_id,message_id,channel_id,object_key,content_hash,encoded_bytes,mime_type,name,version,created_at,updated_at)
      VALUES ('space-catalog','move-attachment','message-1','child',$2,$3,4,'text/plain','note.txt',1,$1,$1)`, [now, `objects/${attachmentHash}`, attachmentHash]);
    await client.query(`INSERT INTO data.message_attachment_refs
      SELECT space_id,attachment_id,message_id,channel_id,owner_user_id,object_key,content_hash,encoded_bytes,mime_type,name,presentation_residual_json,version,created_at,updated_at
      FROM data.message_attachments WHERE attachment_id='move-attachment'`);
    await client.query(`INSERT INTO data.trace_access_grants (grant_id,owner_user_id,viewer_user_id,agent_id,channel_id,duration,status,version,requested_at)
      VALUES ('move-trace','owner','user-1','agent-1','root-40','channel','approved',1,$1)`, [now]);
    await client.query(`INSERT INTO data.app_source_relations (relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,version,created_by,created_at,updated_at)
      VALUES ('move-relation','connection-1','space-catalog','child','repository','o/r','{}',1,'owner',$1,$1)`, [now]);

    await assert.rejects(repository.mutateChannel({
      requestId: "move-test", commandId: "move-test", kind: "channel_configure", channelId: "root-40",
      actorUserId: "owner", expectedVersion: 1, spaceId: "move-target", at: new Date().toISOString(),
    }), /require a proposal/);

    const drafted = await repository.createTransferProposal({
      requestId: "draft", proposalId: "proposal-1", channelId: "root-40", targetSpaceId: "move-target", principal: OWNER,
    });
    assert.deepEqual([drafted.proposal.outbound, drafted.proposal.inbound], [null, null]);
    const ack = (role) => repository.acknowledgeTransferProposal({
      requestId: `ack-${role}`, sourceSpaceId: "space-catalog", proposalId: "proposal-1", role, principal: OWNER,
    });
    await ack("outbound");
    assert.equal((await client.query("SELECT space_id FROM data.channels WHERE channel_id='root-40'")).rows[0].space_id, "space-catalog");

    await client.query("UPDATE data.instances SET run_id='root-40:8#9' WHERE instance_id='root-40:8'");
    await assert.rejects(ack("inbound"), /resolve live instance before moving/u);
    assert.equal((await client.query("SELECT space_id FROM data.channels WHERE channel_id='child'")).rows[0].space_id, "space-catalog");
    assert.deepEqual((await client.query(`SELECT status FROM data.runs WHERE run_id IN ('root-40:6#1','root-40:7#1') ORDER BY run_id`)).rows.map((r) => r.status), ["running", "running"]);

    await client.query("UPDATE data.instances SET run_id='root-40:8#1' WHERE instance_id='root-40:8'");
    const moved = await ack("inbound");
    assert.equal(moved.proposal.status, "completed");
    assert.deepEqual(moved.stopTargets.map((t) => t.runId).sort(), ["root-40:6#1", "root-40:7#1", "root-40:8#1"]);
    assert.deepEqual((await client.query(`SELECT run_id,status FROM data.runs WHERE run_id IN ('root-40:6#1','root-40:7#1') ORDER BY run_id`)).rows,
      [{ run_id: "root-40:6#1", status: "stopped" }, { run_id: "root-40:7#1", status: "stopped" }]);
    assert.equal((await client.query(`SELECT count(*)::int AS live FROM data.instances WHERE channel_id='root-40' AND status<>'offline'`)).rows[0].live, 0);
    assert.equal((await client.query("SELECT status FROM data.trace_access_grants WHERE grant_id='move-trace'")).rows[0].status, "expired");
    assert.equal(moved.proposal.tree.length, 1);
    assert.equal((await ack("outbound")).proposal.status, "completed");
    assert.deepEqual((await client.query(`SELECT channel_id FROM data.channels WHERE space_id='move-target' ORDER BY channel_id`)).rows, [{ channel_id: "root-40" }]);
    assert.equal((await client.query("SELECT space_id FROM data.channels WHERE channel_id='child'")).rows[0].space_id, "space-catalog");
    for (const table of ["messages", "message_attachments", "message_attachment_refs"]) {
      assert.deepEqual((await client.query(`SELECT space_id FROM data.${table} WHERE channel_id='child'`)).rows, [{ space_id: "space-catalog" }], table);
    }
    assert.equal((await client.query("SELECT count(*)::int AS n FROM data.app_source_relations WHERE relation_id='move-relation'")).rows[0].n, 1);
  });

  const withTransfer = (targetOwner, fn) => withSeededSpaceControl(async ({ client, repository }) => {
    await repository.createSpace({ requestId: "transfer-target", commandId: "transfer-target", spaceId: "transfer-target", ownerUserId: targetOwner, name: "Target Private" });
    const propose = (id = "proposal", principal = OWNER) => repository.createTransferProposal({
      requestId: `draft-${id}`, proposalId: id, channelId: "root-00", targetSpaceId: "transfer-target", principal,
    });
    const ack = (role, userId = "owner", principalKind = "user", proposalId = "proposal") => repository.acknowledgeTransferProposal({
      requestId: crypto.randomUUID(), sourceSpaceId: "space-catalog", proposalId, role, principal: { kind: principalKind, id: userId },
    });
    return fn({ client, repo: repository, propose, ack });
  });

  await withTransfer("owner", async (f) => {
    await f.propose();
    await f.ack("outbound"); await f.ack("outbound");
    assert.equal((await f.client.query("SELECT space_id FROM data.channels WHERE channel_id='root-00'")).rows[0].space_id, "space-catalog");
    const results = await Promise.all(Array.from({ length: 4 }, () => f.ack("inbound")));
    assert.ok(results.every((r) => r.proposal.status === "completed"));
    const row = (await f.client.query("SELECT space_id,version FROM data.channels WHERE channel_id='root-00'")).rows[0];
    assert.deepEqual([row.space_id, Number(row.version)], ["transfer-target", 2]);
  });

  await withTransfer("owner", async (f) => {
    await f.propose();
    await f.client.query(`UPDATE data.channel_transfer_proposals SET target_parent_id='old-parent',
      snapshot_json=jsonb_set(snapshot_json,'{targetParent}','[{"channel_id":"old-parent"}]'::jsonb) WHERE proposal_id='proposal'`);
    await f.ack("outbound");
    assert.equal((await f.ack("inbound")).proposal.status, "completed");
    assert.deepEqual((await f.client.query("SELECT space_id FROM data.channels WHERE channel_id='root-00'")).rows, [{ space_id: "transfer-target" }]);
  });

  await withTransfer("destination-owner", async (f) => {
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
  });

  await withTransfer("owner", async (f) => {
    const draft = await f.propose("agent-draft", { kind: "agent", id: "root-00:1" });
    assert.deepEqual([draft.proposal.targetName, draft.proposal.lostUserIds, draft.proposal.canAckInbound], [undefined, undefined, undefined]);
    await assert.rejects(f.ack("inbound", "root-00:1", "agent", "agent-draft"), /Only humans/);
    await assert.rejects(f.repo.listTransferProposals({ requestId: "agent-list", spaceId: "transfer-target", principal: { kind: "agent", id: "root-00:1" } }), /Only human admins/);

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
  });
});

integration("Space listChannels: private page batching, family list, word search, and unreadable Space denial", async (t) => {
  await seed();
  await withClient(async (client) => {
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      SELECT 'batch-'||LPAD(v::text,3,'0'),'space-catalog','Batch '||v,'batch-'||LPAD(v::text,3,'0'),'closed','batch-rank-'||v,1,'{}',$1,$1
      FROM generate_series(0,229) v`, [now]);
    await client.query(`INSERT INTO data.channel_access (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
      VALUES ('space-catalog','batch-000','user','user-1',1,$1,$1)`, [now]);
  });
  const queries = [];
  const spaces = new PostgresSpaceControlRepository(makeDb({
    observer: (obs) => { if (obs.operation === "channel.list" && !obs.queryName.startsWith("database_phase_")) queries.push(obs.queryName); },
  }), "shard-0");
  const page = await spaces.listChannels({ requestId: "private-page", spaceId: "space-catalog", principal: OWNER, limit: 200 });
  assert.equal(page.channels.length, 200);
  assert.equal(page.cursor, "batch-197");
  const byId = new Map(page.channels.map((c) => [c.id, c]));
  assert.deepEqual(byId.get("batch-000").visibleHumanMemberIds, ["user:admin", "user:owner", "user:user-1"]);
  assert.deepEqual(byId.get("batch-001").visibleHumanMemberIds, ["user:admin", "user:owner"]);
  assert.ok(queries.length <= 6);
  assert.equal(queries.filter((n) => n === "closed_channel_visible_members_v1").length, 0);
  assert.deepEqual((await spaces.listChannels({ requestId: "private-not-granted", spaceId: "space-catalog", principal: USER1, familyOfChannelId: "batch-001" })).channels, []);

  // Family list & word search on fresh seed.
  await seed();
  const thread = (root) => JSON.stringify({ kind: "thread", threadRootChannelId: root, threadRootMessageId: "m" });
  await withClient(async (client) => {
    await client.query(`UPDATE data.channels SET metadata_json=$1::jsonb WHERE channel_id IN ('child','closed-hidden','closed-visible')`, [thread("root-00")]);
    await client.query(`UPDATE data.channels SET metadata_json=$1::jsonb WHERE channel_id IN ('grandchild','775b105d-ac07-4e2c-b966-d8bb09c702ed')`, [thread("child")]);
  });
  const s2 = new PostgresSpaceControlRepository(makeDb(), "shard-0");
  const read = (principal, familyOfChannelId) => s2.listChannels({
    requestId: "family-list", spaceId: "space-catalog", principal, limit: 200, ...(familyOfChannelId ? { familyOfChannelId } : {}),
  });
  const ids = (listed) => listed.channels.map((c) => c.id);
  const family = await read(USER1, "root-00");
  assert.deepEqual(ids(family), ["child", "closed-visible", "root-00"]);
  assert.equal(family.cursor, null);
  assert.deepEqual(ids(await read(OWNER, "root-00")), ["child", "closed-hidden", "closed-visible", "root-00"]);
  assert.deepEqual(ids(await read({ kind: "agent", id: "root-00:1" }, "root-00")), ["child", "closed-visible", "root-00"]);
  assert.deepEqual(ids(await read(USER1, "child")), ["775b105d-ac07-4e2c-b966-d8bb09c702ed", "child", "grandchild"]);
  assert.deepEqual(ids(await read(USER1, "closed-hidden")), []);
  const full = await read(USER1);
  const fullMap = new Map(full.channels.map((c) => [c.id, c]));
  assert.deepEqual([fullMap.get("child").messageCount, fullMap.get("child").historyHeadSequence, fullMap.get("child").updatedAt], [1, 1, "2026-09-01T04:00:00.000Z"]);
  assert.deepEqual([fullMap.get("root-00").messageCount, fullMap.get("root-00").updatedAt], [0, now]);
  const fullBytes = JSON.stringify(full).length, familyBytes = JSON.stringify(family).length;
  t.diagnostic(`family list ${familyBytes} bytes vs full catalog ${fullBytes} bytes (${full.channels.length} rows)`);
  assert.ok(full.channels.length > family.channels.length && familyBytes < fullBytes);

  await withClient((client) => client.query(`UPDATE data.channels SET metadata_json=CASE channel_id
    WHEN 'grandchild' THEN jsonb_build_object('topic','Billing egress','summary',7) ELSE jsonb_build_object('summary',$1::text) END
    WHERE channel_id IN ('child','closed-hidden','grandchild')`, ["Egress 出流量 review"]));
  const found = async (principal, ...find) => (await s2.listChannels({ requestId: "find-list", spaceId: "space-catalog", principal, limit: 200, find })).channels.map((c) => c.id);
  assert.deepEqual(await found(USER1, "EGRESS"), ["child", "grandchild"]);
  assert.deepEqual(await found(USER1, "child", "出流量"), ["child"]);
  assert.deepEqual(await found(USER1, "egress", "billing"), ["grandchild"]);
  assert.deepEqual(await found(USER1, "egress", "nothing-holds-this"), []);
  assert.deepEqual(await found(OWNER, "egress"), ["child", "closed-hidden", "grandchild"]);
  assert.equal((await found(USER1)).length, 60);
  await assert.rejects(s2.listChannels({ requestId: "find-many", spaceId: "space-catalog", principal: USER1, find: Array.from({ length: 21 }, (_, i) => `word-${i}`) }), /too many words/u);

  const catalog = new PostgresChannelCatalogRepository(makeDb());
  const selections = [
    (i) => catalog.page({ ...i, view: "flat", filter: "all" }),
    (i) => catalog.page({ ...i, view: "flat", filter: "all", includeCounts: false }),
    (i) => catalog.page({ ...i, view: "flat", filter: "all", countsOnly: true }),
    (i) => catalog.resolve({ ...i, channelIds: ["root-40"] }),
    (i) => catalog.resolve({ ...i, channelIds: ["root-40"], includeParticipants: false }),
  ];
  for (const principal of [{ kind: "user", id: "outsider" }, { kind: "agent", id: "unregistered" }]) {
    for (const spaceId of ["space-catalog", "missing-space"]) {
      for (const op of selections) {
        await assert.rejects(op({ requestId: "catalog-denied", spaceId, principal }), (e) =>
          e instanceof ControlError && e.status === 404 && e.code === "space_not_found" && e.message === "Space not found" && e.retryable === false);
      }
    }
  }
});

integration("channel catalog pages, resolves, lean startup, registered Instances, and concurrent creates against PostgreSQL", async (t) => {
  await seed();
  const db = makeDb({ connectTimeoutMs: 60_000, statementTimeoutMs: 10_000, transactionTimeoutMs: 20_000 });
  const catalogSession = db.openSession();
  let catalogSessionClosed = false;
  const closeCatalogSession = async () => {
    if (catalogSessionClosed) return;
    catalogSessionClosed = true;
    await catalogSession.close();
  };
  t.after(closeCatalogSession);
  const repository = new PostgresChannelCatalogRepository(catalogSession, true);
  const base = { spaceId: "space-catalog", principal: USER1, filter: "all" };

  const first = await repository.page({ ...base, requestId: "flat-1", view: "flat", limit: 50 });
  assert.equal(first.rows.length, 50);
  assert.deepEqual(first.rows.slice(0, 5).map((r) => r.channel.id), ["root-40", "child", "grandchild", "775b105d-ac07-4e2c-b966-d8bb09c702ed", "root-54"]);
  assert.equal(first.rows[1].channel.updatedAt, "2026-09-01T04:00:00.000Z");
  assert.deepEqual(first.rows[1].channel.headMessage, {
    messageId: "message-1", sequence: 1, authorKind: "user", authorId: "owner",
    sentAt: "2026-09-01T04:00:00.000Z", recalledAt: null, preview: null, payloadBundleBase64: null, legacyBody: "hello",
  });
  assert.equal(first.rows[0].channel.headMessage, undefined);

  await withClient((c) => c.query(`UPDATE data.messages SET payload_bundle_base64='AA', preview_json='{"bodyPreview":"hello","senderSnapshot":{"label":"Owner"}}' WHERE message_id='message-1'`));
  const previewedHead = (await repository.page({ ...base, requestId: "flat-preview", view: "flat", limit: 50 })).rows.find((r) => r.channel.id === "child").channel.headMessage;
  assert.deepEqual(previewedHead.preview, { bodyPreview: "hello", senderSnapshot: { label: "Owner" } });
  assert.deepEqual([previewedHead.payloadBundleBase64, previewedHead.legacyBody], [null, null]);

  // Removing/recalling the tail block falls back to the previous still-visible block (never a recall tombstone).
  await withClient((c) => c.query(
    `INSERT INTO data.messages SELECT (jsonb_populate_record(NULL::data.messages,
       to_jsonb(source)||jsonb_build_object(
         'message_id','message-2-recalled',
         'search_rank_sequence','message-2-recalled',
         'timeline_sequence',2,
         'author_kind','agent',
         'author_id','antigravity:103',
         'sent_at','2026-09-01T04:01:00.000Z',
         'recalled_at','2026-09-01T04:02:00.000Z',
         'legacy_body','removed',
         'updated_at','2026-09-01T04:02:00.000Z'
       ))).*
     FROM data.messages source WHERE source.message_id='message-1'`,
  ));
  const afterTailRecall = (await repository.page({ ...base, requestId: "flat-after-tail-recall", view: "flat", limit: 50 })).rows.find((r) => r.channel.id === "child").channel;
  assert.equal(afterTailRecall.headMessage?.messageId, "message-1");
  assert.equal(afterTailRecall.headMessage?.recalledAt, null);
  await withClient((c) => c.query(`UPDATE data.messages SET recalled_at='2026-09-01T04:03:00.000Z' WHERE message_id='message-1'`));
  const afterAllRecalled = (await repository.page({ ...base, requestId: "flat-after-all-recalled", view: "flat", limit: 50 })).rows.find((r) => r.channel.id === "child").channel;
  assert.equal(afterAllRecalled.headMessage, undefined);
  await withClient((c) => c.query(`DELETE FROM data.messages WHERE message_id='message-2-recalled'`));
  await withClient((c) => c.query(`UPDATE data.messages SET recalled_at=NULL WHERE message_id='message-1'`));

  assert.deepEqual(catalogInstances(first.rows[0].channel).map((i) => ({ id: i.id, channelInstanceId: i.channelInstanceId })),
    [{ id: "root-40:6", channelInstanceId: "6" }, { id: "root-40:7", channelInstanceId: "7" }]);
  assert.equal(first.counts.active, 60);
  assert.deepEqual(catalogInstances(first.rows[0].channel).map((i) => i.repository), ["LambdaLabsHQ/xmatrix", undefined]);
  assert.equal(first.catalogRevision, 77);
  assert.ok(first.nextCursor);

  const second = await repository.page({ ...base, requestId: "flat-2", view: "flat", limit: 50, cursor: first.nextCursor });
  const listed = [...first.rows, ...second.rows].map((r) => r.channel.id);
  assert.equal(new Set(listed).size, 60);
  assert.deepEqual(listed.slice(-3), ["archive", "closed-visible", "root-00"]);
  assert.equal(listed.includes("closed-hidden"), false);

  assert.deepEqual((await repository.page({ ...base, requestId: "unread", view: "flat", filter: "unread" })).rows.map((r) => r.channel.id), ["child"]);
  const search = await repository.page({ ...base, requestId: "search", view: "search", query: "root 4" });
  assert.ok(search.rows.length > 0 && search.rows.every((r) => r.channel.name.toLowerCase().includes("root 4")));

  const resolved = await repository.resolve({ requestId: "resolve", spaceId: base.spaceId, principal: USER1, channelIds: ["root-40", "grandchild", "closed-hidden", "closed-visible"] });
  assert.deepEqual(resolved.pathsByChannelId.grandchild, ["grandchild"]);
  assert.equal(catalogInstances(resolved.channels.find((c) => c.id === "root-40")).length, 2);
  assert.equal(resolved.pathsByChannelId["closed-hidden"], undefined);
  assert.deepEqual(resolved.pathsByChannelId["closed-visible"], ["closed-visible"]);

  const routedId = "775b105d-ac07-4e2c-b966-d8bb09c702ed";
  assert.deepEqual((await repository.resolve({ requestId: "route-resolve", spaceId: base.spaceId, principal: USER1, channelIds: [], routeToken: "c72dq68erek" })).pathsByRouteToken.c72dq68erek, [routedId]);
  const mixed = await repository.resolve({ requestId: "mixed-resolve", spaceId: base.spaceId, principal: USER1, channelIds: [routedId, "closed-hidden"], routeToken: "c72dq68erek" });
  assert.deepEqual(mixed.pathsByRouteToken.c72dq68erek, [routedId]);
  assert.deepEqual(mixed.pathsByChannelId[routedId], [routedId]);
  assert.deepEqual(mixed.channels.map((c) => c.id), [routedId]);

  assert.equal((await repository.page({ ...base, requestId: "owner", view: "search", query: "closed hidden", principal: OWNER })).rows.some((r) => r.channel.id === "closed-hidden"), true);
  const adminResolved = await repository.resolve({ requestId: "admin-resolve", spaceId: base.spaceId, principal: { kind: "user", id: "admin" }, channelIds: ["closed-hidden", "direct"] });
  assert.deepEqual([adminResolved.pathsByChannelId["closed-hidden"], adminResolved.pathsByChannelId.direct], [["closed-hidden"], undefined]);
  const agent = { kind: "agent", id: "root-00:1" };
  const agentPage = await repository.page({ ...base, requestId: "agent-page", view: "search", query: "closed visible", principal: agent });
  assert.equal(agentPage.rows.some((r) => r.channel.id === "closed-visible"), true);
  assert.equal(agentPage.rows.some((r) => r.channel.id === "closed-hidden"), false);
  const agentResolved = await repository.resolve({ requestId: "agent-resolve", spaceId: base.spaceId, principal: agent, channelIds: ["closed-visible", "closed-hidden"] });
  assert.deepEqual([agentResolved.pathsByChannelId["closed-visible"], agentResolved.pathsByChannelId["closed-hidden"]], [["closed-visible"], undefined]);

  const deferredPage = await repository.page({ ...base, requestId: "flat-deferred-counts", view: "flat", includeCounts: false });
  assert.deepEqual([deferredPage.counts, deferredPage.rows.length], [null, 50]);
  const countsOnly = await repository.page({ ...base, requestId: "counts-only", view: "flat", countsOnly: true });
  assert.deepEqual([countsOnly.rows.length, countsOnly.nextCursor, countsOnly.counts.active], [0, null, 60]);
  await closeCatalogSession();

  // Lean startup resolve, full hydration, and live ACL revocation.
  const obs = [];
  const obsDb = makeDb({ observer: (e) => obs.push(e) });
  const obsCatalog = new PostgresChannelCatalogRepository(obsDb);
  const obsSpaces = new PostgresSpaceControlRepository(obsDb, "shard-0");
  const startIn = { requestId: "startup", spaceId: "space-catalog", principal: USER1, channelIds: ["root-40", "closed-visible", "closed-hidden"] };
  const lean = await obsCatalog.resolve({ ...startIn, includeParticipants: false });
  assert.deepEqual(lean.channels.map((c) => c.id).sort(), ["closed-visible", "root-40"]);
  assert.deepEqual(lean.openChannelHumanMemberIdsBySpace, {});
  for (const ch of lean.channels) assert.deepEqual([Object.hasOwn(ch, "memberPresence"), Object.hasOwn(ch, "visibleHumanMemberIds")], [false, false]);
  assert.equal(obs.some((e) => e.queryName.startsWith("channel_agent_presence_window_") || e.queryName === "channel_catalog_open_space_members_v2"), false);
  const full = await obsCatalog.resolve(startIn);
  assert.equal(catalogInstances(full.channels.find((c) => c.id === "root-40")).length, 2);
  assert.ok(full.channels.find((c) => c.id === "closed-visible").visibleHumanMemberIds.includes("user:user-1"));
  obs.length = 0;
  const detail = await obsSpaces.getChannel({ ...startIn, channelId: "root-40" });
  assert.equal(obs.some((e) => e.queryName === "channel_get_v8"), true);
  assert.equal(obs.some((e) => e.queryName === "space_control_head_read_v1" || e.queryName === "channel_list_member_v1"), false);
  assert.deepEqual(detail.channel.memberPresence, full.channels.find((c) => c.id === "root-40").memberPresence);
  await assert.rejects(obsSpaces.getChannel({ ...startIn, channelId: "closed-hidden" }), (e) => e.code === "channel_not_found");
  await assert.rejects(obsSpaces.getChannel({ ...startIn, channelId: "direct", principal: { kind: "user", id: "admin" } }), (e) => e.code === "channel_not_found");
  await withClient((c) => c.query("DELETE FROM data.channel_access WHERE channel_id='closed-visible' AND subject_id='user-1'"));
  await assert.rejects(obsSpaces.getChannel({ ...startIn, channelId: "closed-visible" }), (e) => e.code === "channel_not_found");
  assert.deepEqual((await obsCatalog.resolve({ ...startIn, includeParticipants: false })).channels.map((c) => c.id), ["root-40"]);

  // Concurrent creates + direct retirement + presence read.
  const sessA = db.openSession(), sessB = db.openSession();
  await sessA.health({ requestId: "prewarm-a", operation: "test.prewarm" });
  await sessB.health({ requestId: "prewarm-b", operation: "test.prewarm" });
  const repos = [new PostgresSpaceControlRepository(sessA, "shard-0"), new PostgresSpaceControlRepository(sessB, "shard-0")];
  const creates = ["a", "b"].map((s) => ({ requestId: `fast-create-${s}`, commandId: `fast-create-${s}`, channelId: `fast-create-${s}`, spaceId: base.spaceId, name: "New conversation", mode: "open", principal: USER1 }));
  const created = await Promise.all(creates.map((inp, i) => repos[i].createChannel(inp)));
  assert.equal(new Set(created.map((c) => c.searchRankSeq)).size, 2);
  for (const [i, ch] of created.entries()) {
    assert.match(ch.searchRankSeq, /^pg:\d{20}$/u);
    assert.deepEqual(await repos[i].createChannel(creates[i]), ch);
    assert.equal((await repos[i].getChannel({ requestId: `fast-read-${i}`, spaceId: base.spaceId, channelId: ch.id, principal: USER1 })).channel.id, ch.id);
    await assert.rejects(repos[i].createChannel({ ...creates[i], commandId: `conflicting-create-${i}` }), (e) => e.code === "channel_exists");
  }
  await sessB.close();
  await assert.rejects(repos[0].createChannel({
    requestId: "direct-retired", commandId: "direct-retired", channelId: "direct-retired", spaceId: base.spaceId, name: "Retired DM", mode: "closed", principal: USER1,
    metadata: { kind: "direct", participantKey: "user:owner\nuser:user-1", participants: [{ kind: "user", id: "owner" }, { kind: "user", id: "user-1" }] },
  }), (e) => e.code === "direct_conversation_retired");
  assert.equal(catalogInstances((await repos[0].listChannels({ requestId: "presence-list", spaceId: base.spaceId, principal: USER1, limit: 200 })).channels.find((c) => c.id === "root-40")).length, 2);
  assert.deepEqual(catalogInstances((await repos[0].getChannel({ requestId: "presence-get", spaceId: base.spaceId, channelId: "root-40", principal: USER1 })).channel).map((i) => i.channelInstanceId), ["6", "7"]);
  await sessA.close();

  // Registered Instance reads its Space's catalog; an Instance bound elsewhere reads nothing.
  await withClient(async (c) => {
    await c.query("SET session_replication_role = replica");
    await c.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES
      ('root-01:1#1','owner','root-01','running',1,'{}',$1,$1),('root-02:1#1','owner','root-02','running',1,'{}',$1,$1)`, [now]);
    await c.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES
      ('root-01:1','root-01:1#1','root-01',1,'online',1,$1,$1),('root-02:1','root-02:1#1','root-02',1,'online',1,$1,$1)`, [now]);
    await c.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
      grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json) VALUES
      ('root-01:1#1','space-catalog','owner','machine-1','claude','owner','allocation-1',repeat('a',64),1,1,1,1,'{}'),
      ('root-02:1#1','other-space','owner','machine-1','claude','owner','allocation-2',repeat('b',64),1,1,1,1,'{}')`);
  });
  const regSession = db.openSession();
  const regCatalog = new PostgresChannelCatalogRepository(regSession, true);
  const regSpaces = new PostgresSpaceControlRepository(db, "shard-0");
  const registered = { kind: "agent", id: "root-01:1" }, elsewhere = { kind: "agent", id: "root-02:1" };
  assert.equal((await regSpaces.getSpace({ requestId: "instance-space", spaceId: "space-catalog", principal: registered })).id, "space-catalog");
  const regList = (await regSpaces.listChannels({ requestId: "instance-list", spaceId: "space-catalog", principal: registered, limit: 200 })).channels.map((c) => c.id);
  assert.ok(regList.includes("root-01") && !regList.includes("closed-hidden"));
  const regRes = await regCatalog.resolve({ requestId: "instance-resolve", spaceId: "space-catalog", principal: registered, channelIds: ["root-01", "closed-hidden"] });
  assert.deepEqual([regRes.pathsByChannelId["root-01"], regRes.pathsByChannelId["closed-hidden"]], [["root-01"], undefined]);
  await assert.rejects(regSpaces.getSpace({ requestId: "elsewhere-space", spaceId: "space-catalog", principal: elsewhere }), (e) => e.code === "space_not_found");
  await assert.rejects(regSpaces.listChannels({ requestId: "elsewhere-list", spaceId: "space-catalog", principal: elsewhere }), (e) => e.code === "channel_not_found");
  await regSession.close();
});

integration("Channel About, autoName, content-revision watermarking, debounced schedule CAS, and metadata revision history", async () => {
  await withSeededSpaceControl(async ({ client, db, repository }) => {
    await client.query(`UPDATE data.channels SET metadata_json = metadata_json || '{"autoName":true}'::jsonb WHERE channel_id='child'`);
    const current = async () => (await client.query("SELECT name, version, metadata_json FROM data.channels WHERE channel_id='child'")).rows[0];
    let step = 0;
    const write = async (fields, actorUserId = "user-1") => repository.mutateChannel({
      requestId: `about-${++step}`, commandId: `about-${step}`, kind: "channel_configure", channelId: "child",
      actorUserId, expectedVersion: Number((await current()).version), at: now, ...fields,
    });
    const conflict = (e) => e.code === "metadata_revision_conflict";
    const task = (readRevision, throughSequence, summary, name, extra = {}) => ({
      summary, ...(name ? { name, automaticName: true } : {}),
      summaryAuthor: { taskId: `channel-about:child:${readRevision}:${throughSequence}`, agentName: "codex", readRevision, throughSequence, ...extra.author },
      ...extra.fields,
    });

    // Automatic rename vs human rename lock.
    await write({ name: "Flaky login test", automaticName: true }, "owner");
    assert.deepEqual([(await current()).name, (await current()).metadata_json.autoName], ["Flaky login test", true]);
    await assert.rejects(write({ name: "By hand" }), (e) => e.code === "forbidden");

    // Task About writes watermark sequence, reject older/duplicate readings, and yield to human edits.
    await write(task(1, 1, "Fixing login", "Login fixes"));
    let row = await current();
    assert.deepEqual([row.name, row.metadata_json.autoName], ["Login fixes", true]);
    assert.deepEqual(row.metadata_json.summarySource, { author: { kind: "task", agentName: "codex" }, generatedAt: now, throughSequence: 1 });
    const [revRow] = (await client.query(`SELECT source_json FROM data.channel_metadata_revisions WHERE channel_id='child' ORDER BY revision DESC LIMIT 1`)).rows;
    assert.deepEqual(revRow.source_json, { kind: "about_task", actorUserId: "user-1", commandId: `about-${step}`, taskId: "channel-about:child:1:1", agentName: "codex", readRevision: 1, throughSequence: 1 });

    await write(task(1, 5, "Fixing login and signup"));
    assert.equal((await current()).metadata_json.summary, "Fixing login and signup");
    await assert.rejects(write(task(1, 3, "Older")), conflict);
    await assert.rejects(write(task(1, 5, "Duplicate")), conflict);

    // Content-revision watermarking and autoNameSettled.
    await write(task(1, 6, "Partial #6", "Partial", { author: { throughContentRevision: 0 } }));
    await write(task(1, 6, "Edited #6", "Edited title", { author: { throughContentRevision: 1 } }));
    row = await current();
    assert.deepEqual([row.name, row.metadata_json.summarySource.throughContentRevision, row.metadata_json.autoNameSettled], ["Edited title", 1, undefined]);
    await assert.rejects(write(task(1, 6, "Stale #6", undefined, { author: { throughContentRevision: 0 } })), conflict);
    await write(task(1, 7, "Calibrated", "Calibrated title", { author: { throughContentRevision: 1 }, fields: { settleAutomaticName: true } }));
    assert.deepEqual([(await current()).metadata_json.autoName, (await current()).metadata_json.autoNameSettled], [true, true]);

    await write({ name: "Login reliability" }, "admin");
    row = await current();
    assert.deepEqual([row.name, row.metadata_json.autoName, row.metadata_json.autoNameSettled], ["Login reliability", undefined, undefined]);
    await assert.rejects(write({ name: "Auto after human", automaticName: true }, "owner"), (e) => e.code === "channel_named_by_person");
    const curRev = Number(row.metadata_json.metadataRevision);
    await assert.rejects(write(task(curRev - 1, 9, "Before rename")), conflict);
    await write(task(curRev, 9, "Login reliability work"));
    assert.equal((await current()).metadata_json.summary, "Login reliability work");
    await assert.rejects(write(task(curRev + 1, 10, "Stranger"), "stranger"), (e) => e.code === "forbidden");

    // Debounced schedule CAS: maxWaitMs cap, stale clear ignored, defer preserves or resets dirtySince, current clear succeeds.
    const t0 = "2026-12-07T10:00:00.000Z";
    const s1 = await scheduleChannelAboutUpdate(db, { spaceId: "space-a", channelId: "child", now: t0, dueAt: "2026-12-07T10:00:18.000Z", maxWaitMs: 30_000 });
    const s2 = await scheduleChannelAboutUpdate(db, { spaceId: "space-a", channelId: "child", now: "2026-12-07T10:00:25.000Z", dueAt: "2026-12-07T10:00:43.000Z", maxWaitMs: 30_000 });
    assert.equal(s2.dueAt, "2026-12-07T10:00:30.000Z");
    assert.ok(s2.scheduleVersion > s1.scheduleVersion);
    await clearChannelAboutSchedule(db, { spaceId: "space-a", channelId: "child", scheduleVersion: s1.scheduleVersion });
    assert.ok(await readChannelAboutSchedule(db, "child"));
    await deferChannelAboutSchedule(db, { spaceId: "space-a", channelId: "child", scheduleVersion: s2.scheduleVersion, nextDueAt: "2026-12-07T10:00:45.000Z" });
    const deferred = await readChannelAboutSchedule(db, "child");
    assert.deepEqual([deferred.aboutDueAt, deferred.aboutDirtySince], [Date.parse("2026-12-07T10:00:45.000Z"), Date.parse(t0)]);
    await deferChannelAboutSchedule(db, { spaceId: "space-a", channelId: "child", scheduleVersion: s2.scheduleVersion, nextDueAt: "2026-12-07T10:10:00.000Z", resetDirtySince: true });
    const reset = await readChannelAboutSchedule(db, "child");
    assert.deepEqual([reset.aboutDueAt, reset.aboutDirtySince], [Date.parse("2026-12-07T10:10:00.000Z"), undefined]);
    const s3 = await scheduleChannelAboutUpdate(db, { spaceId: "space-a", channelId: "child", now: "2026-12-07T10:05:00.000Z", dueAt: "2026-12-07T10:05:25.000Z", maxWaitMs: 30_000 });
    assert.equal(s3.dueAt, "2026-12-07T10:05:25.000Z");
    await clearChannelAboutSchedule(db, { spaceId: "space-a", channelId: "child", scheduleVersion: s3.scheduleVersion });
    assert.equal(await readChannelAboutSchedule(db, "child"), null);
  });

  // Revision history immutability, restore replay, trigger rollback, ACL enforcement, and concurrent writer serialization.
  await withSeededSpaceControl(async ({ client, repository }) => {
    let cmd = 0;
    const mutate = (fields, channelId = "child") => repository.mutateChannel({
      requestId: `rev-${++cmd}`, commandId: `rev-${cmd}`, kind: "channel_configure", channelId, actorUserId: "owner", at: now, ...fields,
    });
    const history = (sel = {}, principal = OWNER, channelId = "child") => repository.metadataHistory({
      requestId: "history", spaceId: "space-catalog", channelId, principal, ...sel,
    });
    await mutate({ name: "First", expectedRevision: 0 });
    await mutate({ name: "Second", expectedRevision: 1 });
    let result = await history();
    assert.deepEqual(result.revisions.map((r) => [Number(r.revision), r.name]), [[2, "Second"], [1, "First"], [0, "Child"]]);
    assert.deepEqual([result.revisions[2].source_json.provenanceKnown, result.revisions[0].source_json.actorUserId, result.hasMore], [false, "owner", false]);
    assert.equal((await history({ limit: 1 })).hasMore, true);
    assert.deepEqual((await history({ beforeRevision: 2 })).revisions.map((r) => Number(r.revision)), [1, 0]);
    await assert.rejects(mutate({ name: "Stale", expectedRevision: 0 }), (e) => e.code === "metadata_revision_conflict");

    const restoreCmd = { requestId: "restore", commandId: "restore", kind: "channel_configure", channelId: "child", actorUserId: "owner", at: new Date().toISOString(), restoreRevision: 1, expectedRevision: 2 };
    const committed = await repository.mutateChannel(restoreCmd);
    assert.deepEqual(await repository.mutateChannel(restoreCmd), committed);
    result = await history();
    assert.deepEqual([result.currentRevision, result.revisions[0].name, Number(result.revisions[0].parent_revision), result.revisions[0].source_json.restoredFromRevision, result.revisions[1].name],
      [3, "First", 2, 1, "Second"]);
    await assert.rejects(client.query(`UPDATE data.channel_metadata_revisions SET name='forged' WHERE channel_id='child'`), (e) => e.code === "23514");
    await assert.rejects(mutate({ restoreRevision: 99, expectedRevision: 3 }), (e) => e.code === "not_found");
    await assert.rejects(mutate({ restoreRevision: 1 }), (e) => e.code === "invalid_command");

    await client.query(`CREATE FUNCTION pg_temp.fail_metadata_write() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.name='fail-after-history' THEN RAISE EXCEPTION 'forced failure after history' USING ERRCODE='P0001'; END IF; RETURN NEW; END; $$`);
    await client.query(`CREATE TRIGGER test_metadata_write_failure BEFORE UPDATE ON data.channels FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_metadata_write()`);
    try {
      await assert.rejects(mutate({ name: "fail-after-history", expectedRevision: 3 }), (e) => e.code === "P0001");
    } finally { await client.query("DROP TRIGGER test_metadata_write_failure ON data.channels"); }
    assert.equal((await history()).revisions.length, 4);

    for (const cid of ["closed-hidden", "closed-visible"]) await mutate({ name: "History" }, cid);
    await assert.rejects(history({}, USER1, "closed-hidden"), (e) => e.code === "channel_not_found");
    assert.equal((await history({}, USER1, "closed-visible")).revisions.length, 2);
    await client.query(`DELETE FROM data.channel_access WHERE channel_id='closed-visible' AND subject_kind='user'`);
    await assert.rejects(history({}, USER1, "closed-visible"), (e) => e.code === "channel_not_found");
    await assert.rejects(history({}, { kind: "user", id: "outsider" }, "child"), (e) => e.code === "channel_not_found");

    // Concurrent writers at same expectedRevision serialize to exactly one success.
    const raced = await Promise.allSettled(["A", "B"].map((name) => repository.mutateChannel({
      requestId: name, commandId: name, kind: "channel_configure", channelId: "root-00", actorUserId: "owner", at: now, name, expectedRevision: 0,
    })));
    assert.equal(raced.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(raced.filter((r) => r.status === "rejected").length, 1);
    const rootHist = await history({}, OWNER, "root-00");
    assert.deepEqual([rootHist.currentRevision, rootHist.revisions.length], [1, 2]);
  });
});

integration("catalog attention, waits, edit/instruction preview fallbacks, and context-backed capability parity", async () => {
  await withRecordedCatalog(async ({ client, repository }) => {
    await client.query(`INSERT INTO data.messages SELECT (jsonb_populate_record(NULL::data.messages,
      to_jsonb(source)||jsonb_build_object('message_id',item.id,'search_rank_sequence',item.id,'timeline_sequence',item.seq,'author_kind','agent','author_id','root-00:1'))).*
      FROM data.messages source CROSS JOIN (VALUES ('older-wait',2),('newer-mention',3)) item(id,seq) WHERE source.message_id='message-1'`);
    await client.query(`UPDATE data.instances SET rest_state='sleeping' WHERE instance_id='root-00:1'`);
    await client.query(`INSERT INTO data.message_attention (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response) VALUES
      ('space-catalog','user:user-1','child','older-wait','reply',2,$1,TRUE),
      ('space-catalog','user:user-1','child','newer-mention','mention',3,$1,FALSE),
      ('space-catalog','user:user-1','root-00','read-already','mention',1,$1,FALSE),
      ('space-catalog','user:user-1','closed-hidden','hidden','mention',1,$1,FALSE),
      ('space-catalog','user:someone-else','grandchild','other-principal','mention',1,$1,FALSE)`, [now]);
    await client.query(`INSERT INTO data.delivery_cursors (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      VALUES ('space-catalog','user:user-1','root-00',1,1,$1)`, [now]);

    const readCounts = () => repository.page({ requestId: crypto.randomUUID(), spaceId: "space-catalog", principal: USER1, view: "flat", filter: "all", countsOnly: true });
    const readAtt = () => repository.attention({ requestId: crypto.randomUUID(), spaceId: "space-catalog", principal: USER1 });
    const resolvedAtt = async () => (await repository.resolve({
      requestId: crypto.randomUUID(), spaceId: "space-catalog", principal: USER1,
      channelIds: ["child", "root-00", "grandchild", "closed-hidden"], includeParticipants: false,
    })).channels.flatMap((c) => c.attention ? [{ attention: c.attention, waitingMessage: c.waitingMessage }] : []);

    const waiting = await readAtt();
    assert.deepEqual([waiting.map((r) => r.attention.channelId), waiting[0].attention.unreadAttentionCount, waiting[0].attention.lastMessageId, waiting[0].waitingMessage.messageId],
      [["child"], 3, "newer-mention", "newer-mention"]);
    assert.deepEqual(waiting, await resolvedAtt());

    await client.query(`INSERT INTO data.delivery_cursors (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      VALUES ('space-catalog','user:user-1','child',3,1,$1)`, [now]);
    assert.deepEqual((await readCounts()).counts, { active: 60, unread: 1, mentions: 1 });
    assert.deepEqual((await readAtt()).map(({ attention, waitingMessage }) => [attention.channelId, attention.unreadAttentionCount, attention.lastMessageId, waitingMessage.messageId]),
      [["child", 1, "older-wait", "older-wait"]]);
    assert.deepEqual(await readAtt(), await resolvedAtt());

    await client.query(`UPDATE data.messages SET deleted_at=$1 WHERE message_id='older-wait'`, [now]);
    assert.equal((await readAtt())[0].waitingMessage, undefined);
    assert.equal((await resolvedAtt())[0].waitingMessage, undefined);

    await client.query(`UPDATE data.instances SET rest_state='stopped' WHERE instance_id='root-00:1'`);
    assert.deepEqual((await readCounts()).counts, { active: 60, unread: 0, mentions: 0 });
    assert.deepEqual(await readAtt(), []);
    await client.query(`DELETE FROM data.delivery_cursors WHERE space_id='space-catalog' AND subject_id='user:user-1' AND channel_id='child'`);
    assert.deepEqual((await readCounts()).counts, { active: 60, unread: 1, mentions: 1 });
    await assert.rejects(repository.attention({ requestId: crypto.randomUUID(), spaceId: "space-catalog", principal: { kind: "user", id: "not-a-member" } }), /Space not found/u);
  });

  // Preview edit vs instruction fallback & context-backed capability parity.
  await withRecordedCatalog(async ({ client, repository }) => {
    await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at) VALUES
      ('space-catalog','child','instruction-2',2,1,'system','system','xmatrix.switch-continuation','hash-2','inline','inline',
       $1::timestamptz + interval '5 hours',$1::timestamptz + interval '5 hours','message-rank-2','hidden instruction',$1)`, [now]);
    let child = (await repository.page({ requestId: "preview-fallback", spaceId: "space-catalog", principal: USER1, view: "flat", filter: "all", limit: 10, includeCounts: false })).rows.find((r) => r.channel.id === "child").channel;
    assert.deepEqual([child.historyHeadSequence, child.headMessage?.messageId, child.headMessage?.legacyBody], [2, "message-1", "hello"]);

    const editedAt = "2026-09-01T06:00:00.000Z";
    await client.query(`UPDATE data.messages SET message_kind='message', author_kind='user', author_id='owner' WHERE message_id='instruction-2'`);
    await client.query(`UPDATE data.messages SET edited_at=$1, updated_at=$1, entity_version=2 WHERE message_id='message-1'`, [editedAt]);
    await client.query(`INSERT INTO data.message_mutations VALUES ('space-catalog','child','message-1',2,'edit','{}','user','owner',$1)`, [editedAt]);
    child = (await repository.page({ requestId: "preview-edit", spaceId: "space-catalog", principal: USER1, view: "flat", filter: "all", limit: 10, includeCounts: false })).rows.find((r) => r.channel.id === "child").channel;
    assert.deepEqual([child.historyHeadSequence, child.readSequence, child.headMessage.messageId, child.headMessage.sequence, child.headMessage.editedAt], [2, 0, "message-1", 1, editedAt]);

    // Parity between channelCapabilityPredicate and context-backed catalog_read across all roles & agent scopes.
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,email,display_name,created_at,updated_at) VALUES
      ('space-catalog','viewer-1','viewer',1,'v@e.test','V',$1,$1),('space-catalog','participant-1','participant',1,'p@e.test','P',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES ('closed-hidden:1#1','owner','closed-hidden','running',1,'{}',$1,$1)`, [now]);
    await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES ('closed-hidden:1','closed-hidden:1#1','closed-hidden',1,'online',1,$1,$1)`, [now]);
    await client.query("SET session_replication_role = replica");
    try {
      await client.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
        grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        VALUES ('closed-hidden:1#1','space-catalog','owner','machine-1','claude','owner','allocation-closed-hidden:1#1',repeat('a',64),1,1,1,1,'{}')`);
    } finally { await client.query("SET session_replication_role = origin"); }
    const directSql = `SELECT c.channel_id FROM data.channels c WHERE c.space_id=$1 AND ${channelCapabilityPredicate({ capability: "catalog_read", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$2" })} ORDER BY c.channel_id`;
    const contextSql = `WITH catalog_input AS (SELECT $1::text AS space_id,$2::text AS principal_id,$3::text AS principal_kind), ${catalogPrincipalContextCte("catalog_input")}
      SELECT c.channel_id FROM data.channels c CROSS JOIN catalog_input input CROSS JOIN principal_context context
      WHERE c.space_id=input.space_id AND ${catalogReadChannelPredicateFromContext({ channelAlias: "c", principalKindSql: "input.principal_kind", principalIdSql: "input.principal_id" })} ORDER BY c.channel_id`;
    for (const [kind, id] of [["user", "owner"], ["user", "admin"], ["user", "user-1"], ["user", "viewer-1"], ["user", "participant-1"], ["user", "outsider"], ["agent", "root-00:1"], ["agent", "closed-hidden:1"], ["agent", "unregistered-agent"]]) {
      const direct = (await client.query(directSql, ["space-catalog", id, kind])).rows.map((r) => r.channel_id);
      const fromCtx = (await client.query(contextSql, ["space-catalog", id, kind])).rows.map((r) => r.channel_id);
      assert.deepEqual(fromCtx, direct, `catalog_read mismatch for ${kind}:${id}`);
    }
  });
});

integration("catalog EXPLAIN plans: attended-array counts, search/flat pushdowns, multi-Space no-SeqScan, readable-timeline index-only, and bounded resolve", async () => {
  await withRecordedCatalog(async ({ client, recording, repository }) => {
    await client.query(`INSERT INTO data.message_attention (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response)
      SELECT 'space-catalog','user:user-1','root-'||LPAD(c::text,2,'0'),'attended-'||c||'-'||s,'mention',s,$1,FALSE
      FROM generate_series(0,54) c, generate_series(1,3) s`, [now]);
    await client.query(`INSERT INTO data.delivery_cursors (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      SELECT 'space-catalog','user:user-1','root-'||LPAD(c::text,2,'0'),1,1,$1 FROM generate_series(0,54) c`, [now]);
    await client.query("ANALYZE data.channels, data.delivery_cursors, data.channel_access, data.message_attention");

    const countsPage = await repository.page({ requestId: "counts-plan", spaceId: "space-catalog", principal: USER1, view: "flat", filter: "all", countsOnly: true });
    assert.deepEqual(countsPage.counts, { active: 60, unread: 56, mentions: 56 });
    const search = await repository.page({ requestId: "search-plan", spaceId: "space-catalog", principal: USER1, view: "search", filter: "all", query: "root 40", includeCounts: false });
    assert.deepEqual(search.rows.map((r) => r.channel.id), ["root-40"]);
    const flat = await repository.page({ requestId: "flat-plan", spaceId: "space-catalog", principal: USER1, view: "flat", filter: "all", limit: 5, includeCounts: false });
    assert.equal(flat.rows.length, 5);
    assert.equal(recording.statements.some((q) => q.name === "channel_catalog_open_space_members_v2"), false);

    const countsStmt = recording.statements.find((q) => q.name === "channel_catalog_counts_v15");
    const searchStmt = recording.statements.find((q) => q.name === "channel_catalog_page_search_all_v27");
    const flatStmt = recording.statements.find((q) => q.name === "channel_catalog_page_flat_all_v27");
    assert.ok(countsStmt && searchStmt && flatStmt);

    for (const planner of ["RESET ALL", "SET enable_hashjoin = off; SET enable_mergejoin = off"]) {
      const nodes = await explainStmt(client, countsStmt, planner);
      assert.ok(nodes.reduce((t, n) => t + (n["Rows Removed by Join Filter"] ?? 0), 0) <= 60);
      assert.ok(nodes.filter((n) => n["Relation Name"] === "space_members").reduce((s, n) => s + (n["Actual Loops"] ?? 0), 0) <= 1);
      assert.equal(nodes.filter((n) => n["Relation Name"] === "spaces").length, 0);
      assert.ok(nodes.filter((n) => n["Relation Name"] === "message_attention").reduce((s, n) => s + (n["Actual Loops"] ?? 0), 0) <= 4);
    }

    const searchNodes = await explainStmt(client, searchStmt, "RESET ALL");
    const flatNodes = await explainStmt(client, flatStmt, "RESET ALL");
    const cursorScans = (nodes) => nodes.filter((n) => n["Relation Name"] === "delivery_cursors");
    assert.equal(cursorScans(searchNodes).length, 1);
    assert.equal(cursorScans(searchNodes).reduce((s, n) => s + (n["Actual Loops"] ?? 0), 0), 1);
    assert.equal(cursorScans(flatNodes).length, 1);
    assert.ok(cursorScans(flatNodes).reduce((s, n) => s + (n["Actual Loops"] ?? 0), 0) <= 6);
    assert.ok(flatNodes.filter((n) => n["Relation Name"] === "space_members").reduce((s, n) => s + (n["Actual Loops"] ?? 0), 0) <= 2);
    assert.ok(flatNodes.filter((n) => n["Relation Name"] === "spaces").reduce((s, n) => s + (n["Actual Loops"] ?? 0), 0) <= 6);
    assert.equal(searchNodes.find((n) => n["Subplan Name"] === "CTE authorized_channels")?.["Actual Rows"], 1);
  });

  // Multi-Space no-SeqScan + readable_timeline_v3 Index-Only Scan + preview_fallback short-circuit + bounded resolve.
  await withRecordedCatalog(async ({ client, recording, repository }) => {
    await client.query(`INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      SELECT 'other-space-'||s,'owner','Other '||s,'other-sr-'||s,1,'{}',$1,$1 FROM generate_series(1,5) s`, [now]);
    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at)
      SELECT 'other-'||s||'-'||c,'other-space-'||s,'Other '||s||' '||c,'other-'||s||'-'||c,'open','other-ch-sr-'||s||'-'||c,1,'{}',$1,$1,$1
      FROM generate_series(1,5) s, generate_series(1,400) c`, [now]);
    await client.query(`INSERT INTO data.delivery_cursors (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      SELECT 'other-space-'||s,'user:other-'||u,'other-'||s||'-'||c,3,1,$1 FROM generate_series(1,5) s, generate_series(1,5) u, generate_series(1,400) c`, [now]);
    await client.query(`INSERT INTO data.message_attention (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response)
      SELECT 'other-space-'||s,'user:other-'||u,'other-'||s||'-'||c,'other-msg-'||s||'-'||u||'-'||c,'mention',2,$1,FALSE FROM generate_series(1,5) s, generate_series(1,3) u, generate_series(1,200) c`, [now]);
    await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,payload_kind,payload_ref,sent_at,deleted_at,updated_at,search_rank_sequence,legacy_body,created_at)
      SELECT 'space-catalog','root-'||LPAD(c::text,2,'0'),'hist-'||c||'-'||s,s,1,'user','owner',
        CASE WHEN s > 10 THEN 'xmatrix.activity' ELSE 'xmatrix.message.text' END,
        'hash-'||c||'-'||s,'inline','inline',$1::timestamptz + (s||' seconds')::interval,NULL,$1::timestamptz + (s||' seconds')::interval,
        'hist-rank-'||LPAD(c::text,2,'0')||'-'||LPAD(s::text,4,'0'),'body',$1
      FROM generate_series(0,54) c, generate_series(1,90) s`, [now]);
    await client.query(`INSERT INTO data.delivery_cursors (space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
      SELECT 'space-catalog','user:user-1','root-'||LPAD(c::text,2,'0'),10,1,$1 FROM generate_series(0,54) c
      ON CONFLICT (space_id,subject_id,channel_id) DO UPDATE SET acknowledged_sequence = EXCLUDED.acknowledged_sequence`, [now]);
    await client.query("VACUUM ANALYZE data.messages, data.delivery_cursors, data.message_attention, data.channels");

    const countsPage = await repository.page({ requestId: "counts-multi", spaceId: "space-catalog", principal: USER1, view: "flat", filter: "all", countsOnly: true });
    assert.deepEqual(countsPage.counts, { active: 60, unread: 1, mentions: 1 });
    await repository.page({ requestId: "page-readable", spaceId: "space-catalog", principal: USER1, view: "flat", filter: "all", limit: 10, includeCounts: false });
    await repository.resolve({ requestId: "resolve-readable", spaceId: "space-catalog", principal: USER1, channelIds: ["root-00", "root-10", "root-20", "root-40", "child"] });

    const countsStmt = recording.statements.find((q) => q.name === "channel_catalog_counts_v15");
    const pageStmt = recording.statements.find((q) => q.name === "channel_catalog_page_flat_all_v27");
    const resolveReadStmt = recording.statements.find((q) => q.name === "channel_catalog_resolve_v26");
    assert.ok(countsStmt && pageStmt && resolveReadStmt);

    for (const mode of ["RESET ALL", "RESET ALL; SET plan_cache_mode = force_generic_plan"]) {
      const cNodes = await explainStmt(client, countsStmt, mode);
      for (const table of ["delivery_cursors", "message_attention", "channels"]) {
        assert.equal(cNodes.filter((n) => n["Node Type"] === "Seq Scan" && n["Relation Name"] === table).length, 0, `${mode}: Seq Scan on ${table}`);
      }
      for (const stmt of [countsStmt, pageStmt, resolveReadStmt]) {
        const nodes = await explainStmt(client, stmt, mode);
        const readable = nodes.filter((n) => n["Index Name"] === "messages_channel_readable_timeline_v3_idx");
        assert.ok(readable.length > 0, `${stmt.name} (${mode}): missing readable_timeline index`);
        for (const n of readable) {
          assert.equal(n["Node Type"], "Index Only Scan");
          assert.equal((n["Rows Removed by Filter"] ?? 0) * (n["Actual Loops"] ?? 1), 0);
        }
        if (stmt !== countsStmt) {
          for (const n of nodes.filter((x) => x["Relation Name"] === "messages" && x["Alias"] === "message_1")) {
            assert.equal(n["Actual Loops"] ?? 0, 0);
          }
        }
      }
    }

    await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      SELECT 'unrelated-'||i,'space-catalog','Other '||i,'other-'||i,'open','rank-'||i,1,'{}',$1,$1 FROM generate_series(1,4200) i`, [now]);
    await client.query("ANALYZE data.channels");
    const bounded = await repository.resolve({ requestId: "bounded-resolve", spaceId: "space-catalog", principal: OWNER, channelIds: ["child"], includeParticipants: false });
    assert.deepEqual([bounded.pathsByChannelId.child, bounded.channels[0].waitingMessage], [["child"], undefined]);
    const boundedStmt = recording.statements.filter((q) => q.name === "channel_catalog_resolve_v26").at(-1);
    for (const mode of ["RESET ALL", "RESET ALL; SET plan_cache_mode = force_generic_plan"]) {
      const bNodes = await explainStmt(client, boundedStmt, mode);
      const reads = bNodes.filter((n) => n["Relation Name"] === "channels")
        .reduce((c, n) => c + n["Actual Loops"] * (n["Actual Rows"] + (n["Rows Removed by Filter"] ?? 0)), 0);
      assert.equal(reads, 1);
      const waiting = bNodes.filter((n) => n["Relation Name"] === "messages" && [n["Index Cond"], n.Filter].some((e) => e?.includes("last_attention_sequence")));
      assert.ok(waiting.length > 0 && waiting.every((n) => n["Actual Loops"] === 0));
    }
  });
});
