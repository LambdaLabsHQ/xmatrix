import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createAuthorityDatabase } from "../dist/client.js";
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
     VALUES ($1,$2,$3,'running',1,'{}',now(),now())`,
    [runId, userId, channelId],
  );
  await pg.client.query(
    `INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,presentation_json,created_at,updated_at)
     VALUES ($1,$2,$3,'1','online',1,'{}',now(),now())`,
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
  // (an unmentioned Agent message replying to a page block must NOT wake its author).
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
});
