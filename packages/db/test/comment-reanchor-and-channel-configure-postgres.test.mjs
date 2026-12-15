import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { CHANNEL_DOCUMENT_COMMENT_NAMESPACE } from "@xmatrix/protocol";
import {
  createAuthorityDatabase,
  listTargetInlineCommentCandidates,
  reanchorDocumentCommentAnnotations,
  updateInlineCommentAnchorMessage,
} from "../dist/index.js";
import { PostgresSpaceControlRepository } from "../dist/space-control.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

async function seedPlacedSpace(t, prefix, now) {
  const pg = await isolatedPostgres(prefix, { shard: true });
  t.after(() => pg.close());
  const sql = (text, values) => pg.client.query(text, values);
  const spaceId = `space-${randomUUID()}`;
  const channelId = `ch-${randomUUID()}`;
  await sql(
    `INSERT INTO control.space_placement
      (space_id, shard_id, placement_epoch, state, plan_class, created_at, updated_at)
     VALUES ($1, 'shard-0', 1, 'active', 'standard', $2, $2)`,
    [spaceId, now],
  );
  return { pg, sql, spaceId, channelId };
}

integration("inline comment reanchor scans and updates real data.messages schema without 42703 (XMATRIX-HUB-G9)", async (t) => {
  const now = "2026-12-15T21:40:00.000Z";
  const { pg, sql, spaceId, channelId } = await seedPlacedSpace(t, "comment_reanchor_g9", now);
  await sql(
    `INSERT INTO data.messages
      (space_id, channel_id, message_id, timeline_sequence, entity_version, position, parent_message_id,
       container_kind, author_kind, author_id, message_kind, content_hash, payload_kind, payload_ref,
       reactions_json, annotations_json, attachments_json, sent_at, updated_at, search_rank_sequence,
       codec_id, payload_schema_version, field_presence_base64, payload_bundle_base64,
       body_hash, sender_snapshot_digest, record_digest, record_encoded_bytes, created_at)
     VALUES
      ($1, $2, 'm-target', 1, 1, '00000000000000000001', NULL, 'channel', 'user', 'u-1', 'xmatrix.message.text',
       'h1', 'relay_v2', 'inline:1', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, $3, $3, 'pg:0001',
       'relay_v2', 2, 'AA', 'dGFyZ2V0', 'h1', 's1', 'r1', 32, $3),
      ($1, $2, 'm-comment', 2, 1, '00000000000000000002', 'm-target', 'channel', 'user', 'u-2', 'xmatrix.message.text',
       'h2', 'relay_v2', 'inline:2', '[{"emoji":"👍"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, $3, $3, 'pg:0002',
       'relay_v2', 2, 'AA', 'Y29tbWVudA', 'h2', 's2', 'r2', 40, $3),
      ($1, $2, 'm-page', 3, 1, '00000000000000000003', 'm-target', 'page', 'user', 'u-2', 'xmatrix.message.text',
       'h3', 'relay_v2', 'inline:3', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, $3, $3, 'pg:0003',
       'relay_v2', 2, 'AA', 'cGFnZQ', 'h3', 's3', 'r3', 32, $3)`,
    [spaceId, channelId, now],
  );
  await sql(
    `INSERT INTO data.message_annotations
      (space_id, annotation_id, channel_id, message_id, namespace, target_kind, payload_json,
       author_user_id, author_label, version, created_at, updated_at)
     VALUES ($1, 'ann-1', $2, 'm-target', $3, 'message_range', $4::jsonb, 'u-2', 'Reader', 1, $5, $5)`,
    [
      spaceId,
      channelId,
      CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
      JSON.stringify({
        charStart: 6,
        charEnd: 16,
        quote: "old phrase",
        body: "Clarify?",
        status: "open",
        authorLabel: "Reader",
        authorKind: "user",
        createdAt: now,
        replies: [],
      }),
      now,
    ],
  );

  const db = createAuthorityDatabase({
    connectionString: pg.url.toString(),
    shardId: "shard-0",
    applicationName: "xmatrix-hub-g9-test",
  });
  const candidates = await listTargetInlineCommentCandidates(db, {
    requestId: randomUUID(),
    spaceId,
    channelId,
    targetMessageId: "m-target",
    targetParentMessageId: null,
  });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].messageId, "m-comment");
  assert.equal(candidates[0].payloadBundleBase64, "Y29tbWVudA");
  assert.deepEqual(candidates[0].reactions, [{ emoji: "👍" }]);

  const updated = await updateInlineCommentAnchorMessage(db, {
    requestId: randomUUID(),
    spaceId,
    channelId,
    messageId: "m-comment",
    expectedVersion: 1,
    editedAt: "2026-12-15T21:41:00.000Z",
    prepared: {
      codecId: "relay_v2",
      payloadSchemaVersion: 2,
      fieldPresenceBase64: "AA",
      payloadBundleBase64: "bmV3LWNvbW1lbnQ",
      bodyHash: "h2-new",
      senderSnapshotDigest: "s2",
      recordDigest: "r2-new",
      recordEncodedBytes: 48,
      preview: { bodyPreview: "updated", senderSnapshot: { label: "Reader" } },
    },
  });
  assert.equal(updated.updated, true);
  assert.equal(updated.entityVersion, 2);

  const annCount = await reanchorDocumentCommentAnnotations(db, {
    requestId: randomUUID(),
    spaceId,
    channelId,
    messageId: "m-target",
    previousBody: "Hello old phrase here",
    nextBody: "Hello updated old phrase here",
    now: "2026-12-15T21:41:00.000Z",
  });
  assert.equal(annCount, 1);
  const annRow = (await sql(
    "SELECT payload_json, version FROM data.message_annotations WHERE space_id = $1 AND annotation_id = 'ann-1'",
    [spaceId],
  )).rows[0];
  assert.equal(Number(annRow.version), 2);
  assert.equal(annRow.payload_json.charStart, 14);
  assert.equal(annRow.payload_json.charEnd, 24);
});

integration("same-Space channel_configure serializes space_control_heads via row lock without 40001 and replays duplicate commandId (XMATRIX-HUB-7N)", async (t) => {
  const now = "2026-12-15T19:42:00.000Z";
  const { pg, sql, spaceId, channelId } = await seedPlacedSpace(t, "channel_configure_7n", now);
  await sql(
    `INSERT INTO data.spaces
      (space_id, owner_user_id, name, search_rank_sequence, version, metadata_json, created_at, updated_at)
     VALUES ($1, 'owner', 'Space 7N', $1, 1, '{}'::jsonb, $2, $2)`,
    [spaceId, now],
  );
  await sql(
    `INSERT INTO data.space_control_heads (space_id, commit_sequence, updated_at) VALUES ($1, 1, $2)`,
    [spaceId, now],
  );
  await sql(
    `INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at)
     VALUES ($1, 'owner', 'owner', 1, $2, $2)`,
    [spaceId, now],
  );
  await sql(
    `INSERT INTO data.channels
      (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
     VALUES ($1, $2, 'General', 'general', 'open', $1, 1, '{}'::jsonb, $3, $3)`,
    [channelId, spaceId, now],
  );
  await sql(
    `INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at) VALUES ($1, $2, $3)`,
    [channelId, spaceId, now],
  );

  // Hold an uncommitted head update in another connection while channel_configure
  // starts and advances past its initial snapshot; once released, channel_configure
  // must commit monotonically on READ COMMITTED without throwing 40001.
  const headHolder = pg.client;
  await headHolder.query("BEGIN");
  await headHolder.query(
    "UPDATE data.space_control_heads SET commit_sequence = commit_sequence + 1, updated_at = $2 WHERE space_id = $1",
    [spaceId, now],
  );

  const db = createAuthorityDatabase({
    connectionString: pg.url.toString(),
    shardId: "shard-0",
    applicationName: "xmatrix-hub-7n-test",
    lockTimeoutMs: 4000,
  });
  const repo = new PostgresSpaceControlRepository(db, "shard-0");
  const configurePromise = repo.mutateChannel({
    kind: "channel_configure",
    requestId: randomUUID(),
    commandId: `cmd-${randomUUID()}`,
    channelId,
    actorUserId: "owner",
    expectedVersion: 1,
    at: "2026-12-15T19:42:24.000Z",
    summary: "Updated under head contention",
  }, undefined, spaceId);

  await new Promise((resolve) => setTimeout(resolve, 150));
  await headHolder.query("COMMIT");

  const result = await configurePromise;
  assert.equal(result.entityVersion, 2);
  const headSeq = Number((await headHolder.query(
    "SELECT commit_sequence FROM data.space_control_heads WHERE space_id = $1",
    [spaceId],
  )).rows[0].commit_sequence);
  assert.equal(headSeq, 3, "concurrent head advance and channel_configure both commit monotonically");

  // Two concurrent identical commandId configures serialize on data.channels FOR UPDATE
  // and return the exact same idempotent replay without 409 or 23505.
  const sharedCommandId = `dup-${randomUUID()}`;
  const input = {
    kind: "channel_configure",
    requestId: randomUUID(),
    commandId: sharedCommandId,
    channelId,
    actorUserId: "owner",
    at: "2026-12-15T19:42:25.000Z",
    summary: "Idempotent concurrent update",
  };
  const [first, second] = await Promise.all([
    repo.mutateChannel(input, undefined, spaceId),
    repo.mutateChannel({ ...input }, undefined, spaceId),
  ]);
  assert.equal(first.entityVersion, 3);
  assert.equal(second.entityVersion, 3);

  // Space Flows subscriber & recent open Flow reads run as placed single_read
  // against real data.channels without non-existent deleted_at (XMATRIX-HUB-GA/GB).
  await sql(
    `INSERT INTO data.channels
      (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
     VALUES
      ('ch-sub', $1, 'Feed', 'feed', 'open', 'pg:feed', 1,
       '{"spaceFlowSubscription":{"enabled":true,"scope":"open","subscribedAt":"2026-12-15T19:42:00.000Z","subscribedByUserId":"owner"}}'::jsonb, $2, $2),
      ('ch-deleted-sub', $1, 'Gone', 'gone', 'deleted', 'pg:gone', 1,
       '{"spaceFlowSubscription":{"enabled":true,"scope":"open","subscribedAt":"2026-12-15T19:42:00.000Z","subscribedByUserId":"owner"}}'::jsonb, $2, $2),
      ('ch-closed', $1, 'Secret', 'secret', 'closed', 'pg:secret', 1, '{}'::jsonb, $2, $2)`,
    [spaceId, now],
  );
  const subscribers = await repo.listSpaceFlowSubscribers({
    requestId: randomUUID(),
    spaceId,
    excludeChannelId: channelId,
    limit: 10,
  });
  assert.deepEqual(subscribers.map((s) => s.channelId), ["ch-sub"]);
  const recentOpen = await repo.listRecentOpenSpaceFlows({
    requestId: randomUUID(),
    spaceId,
    excludeChannelId: "ch-sub",
    limit: 10,
  });
  assert.deepEqual(recentOpen.map((f) => f.channelId), [channelId]);
  assert.equal(recentOpen[0].summary, "Idempotent concurrent update");
});
