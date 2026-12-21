import { randomUUID } from "node:crypto";
import { defaultMessagePosition } from "@xmatrix/protocol";
import { projectChannelDocumentWindow } from "../../src/channel-document-adapter.ts";
import { postgresMessageAppend, postgresMessageHistory } from "../../src/postgres-message-authority.ts";
import {
  prepareRelayV2MessageRecord,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
} from "../../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../../src/relay-v2-primitives.ts";
import { isolatedPostgres, seedMessageSpace } from "../../../db/test/postgres-database.fixture.mjs";
import { recordingRuntimeNamespace } from "./runtime-namespace.mjs";

export function makeAuthUser(id, name = id) {
  return {
    id,
    email: `${id}@example.test`,
    name,
    avatarUrl: null,
  };
}

export async function readProjectedFlow(env, channelId, principal) {
  const history = await postgresMessageHistory(env, {
    channelId,
    principal,
    order: "position",
    limit: 200,
  });
  return projectChannelDocumentWindow(channelId, history.messages, Boolean(history.hasMore), {
    historyHeadSequence: history.historyHeadSequence,
    contentRevision: history.contentAuthority?.contentRevision,
  });
}

export function makeIsolatedEnv(f) {
  return {
    RELAY_POSTGRES: { connectionString: f.url.toString() },
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_RUNTIME: recordingRuntimeNamespace([], async () => Response.json({ delivered: 1 })),
  };
}

export async function seedIsolatedChannel(f, { spaceId, channelId, members }) {
  await seedMessageSpace(f.client, {
    space: spaceId,
    channel: channelId,
    at: new Date().toISOString(),
    tables: [],
  });
  await f.run("INSERT INTO data.space_control_heads VALUES ($1, 0, now()) ON CONFLICT DO NOTHING", [spaceId]);
  await f.run(
    `INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at)
     VALUES ($1, $2, now())`,
    [channelId, spaceId],
  );
  for (const m of members) {
    await f.run(
      `INSERT INTO data.space_members (space_id, user_id, role, version, email, display_name, created_at, updated_at)
       VALUES ($1, $2, $3, 1, $4, $5, now(), now())`,
      [spaceId, m.id, m.role, m.email, m.name],
    );
  }
}

export async function seedExtraChannel(f, { spaceId, channelId, name }) {
  await f.run(
    `INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
     VALUES ($1, $2, $3, $1, 'open', $1, 1, '{}', now(), now())`,
    [channelId, spaceId, name],
  );
  await f.run(
    `INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at)
     VALUES ($1, $2, now())`,
    [channelId, spaceId],
  );
}

export async function openDocumentChannelFixture(
  prefix,
  { spaceId, channelId, ownerId = "owner", viewerId = null },
) {
  const f = await isolatedPostgres(prefix, { shard: true });
  const env = makeIsolatedEnv(f);
  const placement = { spaceId, shardId: "shard-0", placementEpoch: 1 };
  const deps = { database: f.session, placement };
  const ownerAuth = makeAuthUser(ownerId, "Owner");
  const viewerAuth = viewerId ? makeAuthUser(viewerId, "Viewer") : null;
  const members = [
    { id: ownerId, role: "owner", email: ownerAuth.email, name: ownerAuth.name },
    ...(viewerAuth ? [{ id: viewerAuth.id, role: "member", email: viewerAuth.email, name: viewerAuth.name }] : []),
  ];
  try {
    await seedIsolatedChannel(f, { spaceId, channelId, members });
    return { f, env, placement, deps, ownerId, viewerId, ownerAuth, viewerAuth };
  } catch (error) {
    await f.close();
    throw error;
  }
}

export function appendOwnerBlock(ctx, channelId, messageId, body, extra = {}) {
  return postgresMessageAppend(
    ctx.env,
    channelId,
    {
      commandId: `cmd-${randomUUID()}`,
      messageId,
      channelId,
      body,
      sender: { kind: "user", id: ctx.ownerId, name: "Owner" },
      principal: { kind: "user", id: ctx.ownerId },
      ...extra,
    },
    ctx.deps,
  );
}

/**
 * Bulk-inserts real Relay V2 encoded rows into `data.messages` and advances
 * `data.channel_message_sequences`, producing the same stored payload format as
 * `postgresMessageAppend` without paying hundreds of serial DB round trips.
 */
export async function bulkSeedLegacyChannelMessages(
  f,
  { spaceId, channelId, senderKind = "user", senderId, senderSnapshot, startSeq, endSeq, messageIdOf, bodyOf },
) {
  const sentAt = new Date().toISOString();
  const rows = await Promise.all(
    Array.from({ length: endSeq - startSeq + 1 }, async (_, offset) => {
      const seq = startSeq + offset;
      const messageId = messageIdOf(seq);
      const body = bodyOf(seq);
      const prepared = await prepareRelayV2MessageRecord({
        messageId,
        channelId,
        timelineSequence: seq,
        senderKind,
        senderId,
        messageKind: "xmatrix.message.text",
        payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
        entityVersion: 1,
        sentAt,
        body,
        senderSnapshot,
      });
      return {
        message_id: messageId,
        timeline_sequence: seq,
        position: defaultMessagePosition(seq),
        codec_id: prepared.codecId,
        payload_schema_version: prepared.payloadSchemaVersion,
        field_presence_base64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
        payload_bundle_base64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
        body_hash: prepared.bodyHash,
        sender_snapshot_digest: prepared.senderSnapshotDigest,
        record_digest: prepared.recordDigest,
        record_encoded_bytes: prepared.recordEncodedBytes,
        preview_json: { bodyPreview: body, senderSnapshot },
      };
    }),
  );

  await f.run(
    `INSERT INTO data.messages (
      space_id, channel_id, message_id, timeline_sequence, entity_version,
      author_kind, author_id, message_kind, content_hash, payload_kind,
      payload_ref, archive_source_json, reactions_json, annotations_json,
      attachments_json, sent_at, edited_at, recalled_at, deleted_at, updated_at,
      search_rank_sequence, codec_id, payload_schema_version,
      field_presence_base64, payload_bundle_base64, legacy_body, body_hash,
      sender_snapshot_digest, record_digest, record_encoded_bytes,
      source_family_sequence, created_at, invocation_input_version,
      agent_final_reply_json, origin_channel_id, origin_message_id,
      origin_run_id, preview_json, agent_invocation_targets_json, position,
      parent_message_id
    )
    SELECT
      $1, $2, r.message_id, r.timeline_sequence, 1,
      $3, $4, 'xmatrix.message.text', r.body_hash, 'hot-inline',
      r.message_id, NULL, '[]'::jsonb, '[]'::jsonb,
      '[]'::jsonb, $5::timestamptz, NULL, NULL, NULL, $5::timestamptz,
      'pg:' || lpad(nextval('data.search_rank_sequence_v1')::text, 20, '0'),
      r.codec_id, r.payload_schema_version,
      r.field_presence_base64, r.payload_bundle_base64, NULL, r.body_hash,
      r.sender_snapshot_digest, r.record_digest, r.record_encoded_bytes,
      NULL, $5::timestamptz, 1,
      NULL, NULL, NULL,
      NULL, r.preview_json, NULL, r.position,
      NULL
    FROM jsonb_to_recordset($6::jsonb) AS r(
      message_id text,
      timeline_sequence bigint,
      position text,
      codec_id text,
      payload_schema_version integer,
      field_presence_base64 text,
      payload_bundle_base64 text,
      body_hash text,
      sender_snapshot_digest text,
      record_digest text,
      record_encoded_bytes integer,
      preview_json jsonb
    )`,
    [spaceId, channelId, senderKind, senderId, sentAt, JSON.stringify(rows)],
  );

  await f.run(
    `INSERT INTO data.channel_message_sequences (space_id, channel_id, allocated_sequence, confirmed_sequence, updated_at)
     VALUES ($1, $2, $3, $3, $4)
     ON CONFLICT (space_id, channel_id) DO UPDATE SET
       allocated_sequence = GREATEST(data.channel_message_sequences.allocated_sequence, EXCLUDED.allocated_sequence),
       confirmed_sequence = GREATEST(data.channel_message_sequences.confirmed_sequence, EXCLUDED.confirmed_sequence),
       updated_at = EXCLUDED.updated_at`,
    [spaceId, channelId, endSeq, sentAt],
  );
}
