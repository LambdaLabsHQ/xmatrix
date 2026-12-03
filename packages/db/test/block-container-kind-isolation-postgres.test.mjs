import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { eraseAccountMessageProfiles } from "../dist/account-message-profile-erasure.js";
import { purgeChannelRows } from "../dist/channel-deletion.js";
import { createAuthorityDatabase } from "../dist/client.js";
import { queryMessageAgentTargets } from "../dist/message-agent-targets.js";
import { resolveMessageWorkTarget } from "../dist/message-work-target.js";
import { MessageAuthorityError, PostgresMessageRepository } from "../dist/message-control.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

integration("Phase 3a PostgreSQL container_kind isolation: page blocks never leak into message append, history, or work-target selection", async (t) => {
  const suffix = randomUUID().slice(0, 8);
  const pg = await isolatedPostgres("container_kind_iso");
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ shardId: "shard-0", connectionString: pg.url.toString() });
  const repo = new PostgresMessageRepository(db);

  const spaceId = `space-iso-${suffix}`;
  const channelId = `channel-iso-${suffix}`;
  const pageId = `page-iso-${suffix}`;
  const userId = `user-iso-${suffix}`;
  const instanceId = `${channelId}:1`;
  const runId = `${instanceId}#1`;
  const pageBlockId = `blk-page-${suffix}`;
  const roguePageBlockInChannelId = `blk-rogue-${suffix}`;

  await pg.client.query(
    `INSERT INTO control.postgres_shards VALUES ('shard-0','active','shard-0',now(),now()) ON CONFLICT DO NOTHING`,
  );
  await pg.client.query(
    `INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
     VALUES ($1,'shard-0',1,'active','standard',now(),now())`,
    [spaceId],
  );
  await pg.client.query(
    `INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$2,'Isolation',$1,1,'{}',now(),now())`,
    [spaceId, userId],
  );
  await pg.client.query(
    `INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at)
     VALUES ($1,$2,'owner','Ada','ada@example.com',1,now(),now())`,
    [spaceId, userId],
  );
  await pg.client.query(
    `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$2,'general','general','open',$1,1,'{}',now(),now())`,
    [channelId, spaceId],
  );
  await pg.client.query(
    `INSERT INTO data.pages (space_id,page_id,position,access_mode,head_revision,version,created_by_user_id,created_at,updated_at)
     VALUES ($1,$2,'a0','open',1,1,$3,now(),now())`,
    [spaceId, pageId, userId],
  );
  await pg.client.query(
    `INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
     VALUES ($1,$2,$3,'exited',1,'{}',now(),now())`,
    [runId, userId, channelId],
  );
  await pg.client.query(
    `INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,version,presentation_json,created_at,updated_at)
     VALUES ($1,$2,$3,'1','offline','sleeping',1,'{}',now(),now())`,
    [instanceId, runId, channelId],
  );

  const hash = sha256("page-block");
  // Insert a Phase 3 page block (`channel_id = page_id`, `container_kind = 'page'`).
  await pg.client.query(
    `INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,created_at,updated_at,search_rank_sequence,
       container_kind,block_kind,home_container_id)
     VALUES
      ($1,$2,$3,1,1,'agent',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0001','page','prose',$2),
      ($1,$7,$8,1,1,'agent',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0002','page','prose',$2)`,
    [spaceId, pageId, pageBlockId, instanceId, hash, `inline:${hash}`, channelId, roguePageBlockInChannelId],
  );

  // 1. Channel message append preflight rejects `page_id` with 404 channel_not_found.
  await assert.rejects(
    () =>
      repo.prepareAppend({
        requestId: "prep-page",
        spaceId,
        channelId: pageId,
        principal: { kind: "user", id: userId },
        senderPrincipal: { kind: "user", id: userId },
      }),
    (error) => error instanceof MessageAuthorityError && error.code === "channel_not_found" && error.status === 404,
  );

  // 2. Channel message history rejects `page_id` with 404 channel_not_found.
  await assert.rejects(
    () =>
      repo.history({
        requestId: "hist-page",
        spaceId,
        channelId: pageId,
        principal: { kind: "user", id: userId },
        limit: 20,
      }),
    (error) => error instanceof MessageAuthorityError && error.code === "channel_not_found" && error.status === 404,
  );

  // 3. resolveMessageWorkTarget ignores `container_kind = 'page'` rows when resolving reply targets
  // (an unmentioned Agent message replying to a page block authored by a resting Agent must NOT wake it).
  const workTarget = await db.transaction(
    { requestId: "wt-page", operation: "test.work-target" },
    (tx) =>
      resolveMessageWorkTarget(tx, {
        spaceId,
        channelId,
        body: "Agent note replying to a page block id",
        senderKind: "agent",
        senderInstanceId: "other-agent-inst",
        replyToMessageId: roguePageBlockInChannelId,
      }),
  );
  assert.deepEqual(workTarget, { mode: "none", targetInstanceId: null });

  // 4. queryMessageAgentTargets ignores `container_kind = 'page'` rows.
  const pageTargetJson = JSON.stringify({
    entityVersion: 1,
    bodyHash: hash,
    targets: [{
      id: "t-1",
      sourceMention: "@claude:1",
      targetName: "claude",
      channelInstanceId: "1",
      resolution: "resolved",
      instanceId,
      runId,
    }],
  });
  await pg.client.query(
    `UPDATE data.messages SET body_hash=$3, agent_invocation_targets_json=$4::jsonb
     WHERE space_id=$1 AND message_id=$2`,
    [spaceId, roguePageBlockInChannelId, hash, pageTargetJson],
  );
  const targets = await db.transaction(
    { requestId: "targets-page", operation: "test.agent-targets" },
    (tx) =>
      queryMessageAgentTargets(tx, {
        spaceId,
        channelId,
        messageIds: [roguePageBlockInChannelId],
        limit: 10,
      }),
  );
  assert.deepEqual(targets.records, []);

  // 5. eraseAccountMessageProfiles erases a user-authored page block's profile
  // without writing Channel-only counters, mutations, or outbox events for pageId.
  const userPageBlockId = `blk-user-page-${suffix}`;
  await pg.client.query(
    `INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,created_at,updated_at,search_rank_sequence,
       container_kind,block_kind,home_container_id,preview_json)
     VALUES
      ($1,$2,$3,2,1,'user',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0003','page','prose',$2,
       '{"bodyPreview":"Page note","senderSnapshot":{"kind":"user","id":"u","label":"Ada"}}'::jsonb)`,
    [spaceId, pageId, userPageBlockId, userId, hash, `inline:${hash}`],
  );
  await pg.client.query(
    `INSERT INTO data.account_deletion_fences (user_id,request_id,committed,cleaned)
     VALUES ($1,$2,TRUE,FALSE) ON CONFLICT (user_id) DO UPDATE SET committed=TRUE`,
    [userId, `del-${suffix}`],
  );
  const eraseDone = await eraseAccountMessageProfiles(db, db, "shard-0", userId, async () => null);
  assert.equal(eraseDone, true);
  const erasedPageRow = (await pg.client.query(
    `SELECT sender_profile_erased_at FROM data.messages WHERE space_id=$1 AND message_id=$2`,
    [spaceId, userPageBlockId],
  )).rows[0];
  assert.ok(erasedPageRow?.sender_profile_erased_at, "user page block must be marked erased");
  const pageCounters = (await pg.client.query(
    `SELECT 1 FROM data.channel_content_counters WHERE space_id=$1 AND channel_id=$2`,
    [spaceId, pageId],
  )).rows;
  assert.equal(pageCounters.length, 0, "page block erasure must not write channel_content_counters");
  const pageMutations = (await pg.client.query(
    `SELECT 1 FROM data.message_mutations WHERE space_id=$1 AND channel_id=$2`,
    [spaceId, pageId],
  )).rows;
  assert.equal(pageMutations.length, 0, "page block erasure must not write Channel message_mutations");
  const pageOutbox = (await pg.client.query(
    `SELECT 1 FROM data.outbox WHERE space_id=$1 AND aggregate_id=$2`,
    [spaceId, userPageBlockId],
  )).rows;
  assert.equal(pageOutbox.length, 0, "page block erasure must not emit Channel message outbox events");

  // 6. purgeChannelRows deletes Channel-homed rows while preserving page blocks
  // and cross-container shared blocks (`home_container_id != channel_id`).
  const channelOwnedMsgId = `msg-chan-owned-${suffix}`;
  const sharedFromPageMsgId = `msg-shared-page-${suffix}`;
  await pg.client.query(
    `INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,created_at,updated_at,search_rank_sequence,
       container_kind,block_kind,home_container_id)
     VALUES
      ($1,$2,$3,2,1,'agent',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0004','channel','turn',NULL),
      ($1,$2,$7,3,1,'agent',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0005','channel','prose',$8)`,
    [spaceId, channelId, channelOwnedMsgId, instanceId, hash, `inline:${hash}`, sharedFromPageMsgId, pageId],
  );
  await pg.client.query(
    `UPDATE data.channels SET mode='deleted', version=version+1 WHERE space_id=$1 AND channel_id=$2`,
    [spaceId, channelId],
  );
  await pg.client.query(
    `INSERT INTO data.channel_deletions (space_id,channel_id,requested_by,requested_at,updated_at,state,objects_done)
     VALUES ($1,$2,$3,now(),now(),'purging',TRUE)`,
    [spaceId, channelId, userId],
  );
  for (let pass = 0; pass < 10; pass++) {
    const finished = await db.transaction(
      { requestId: `purge-${pass}`, operation: "test.channel-purge" },
      (tx) => purgeChannelRows(tx, { spaceId, channelId, at: new Date().toISOString() }),
    );
    if (finished) break;
  }
  const surviving = (await pg.client.query(
    `SELECT message_id FROM data.messages WHERE space_id=$1 ORDER BY message_id`,
    [spaceId],
  )).rows.map((r) => r.message_id);
  assert.equal(surviving.includes(channelOwnedMsgId), false, "channel-owned message must be purged");
  assert.equal(surviving.includes(pageBlockId), true, "page block must survive channel purge");
  assert.equal(surviving.includes(roguePageBlockInChannelId), true, "container_kind='page' row must survive channel purge");
  assert.equal(surviving.includes(sharedFromPageMsgId), true, "shared block homed on page must survive channel purge");
});
