// Shared mock PostgreSQL authority & RelayV2 message row builders for channel/message tests.
import { registeredRunRows } from "../../../db/test/registered-run.fixture.mjs";
import {
  prepareRelayV2MessageRecord,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
} from "../../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../../src/relay-v2-primitives.ts";
import { activePlacementRow, sessionAuthorityDatabase } from "./postgres-database.mjs";

export const DEFAULT_SENT_AT = "2026-12-02T17:00:00.000Z";
export const SHARD_ENV = { RELAY_POSTGRES_SHARD_ID: "shard-0" };

export function makeDirectoryRow({ channelId = "ch-1", spaceId = "sp-1", shardId = "shard-0", epoch = 1 } = {}) {
  const placement = activePlacementRow(shardId, spaceId);
  return {
    channel_id: channelId,
    space_id: spaceId,
    shard_id: shardId,
    placement_epoch: epoch,
    entity_version: 1,
    placement_space_id: placement.space_id,
    placement_shard_id: placement.shard_id,
    placement_placement_epoch: epoch,
    placement_state: placement.state,
    placement_target_shard_id: placement.target_shard_id,
    placement_plan_class: placement.plan_class,
  };
}

export async function makeStoredBlock({
  channelId = "ch-1",
  messageId = "msg-agent-1",
  timelineSequence = 4,
  authorKind = "agent",
  authorId = "agent:owner-1:claude",
  messageKind = "xmatrix.message.text",
  body = "Original agent paragraph",
  sentAt = DEFAULT_SENT_AT,
  senderSnapshot = {
    kind: "agent",
    agentId: "agent:owner-1:claude",
    agentName: "claude",
    instanceId: "inst-1",
    channelInstanceId: "1",
    label: "claude:1",
  },
  appMetadata,
  recalledAt = null,
} = {}) {
  const prepared = await prepareRelayV2MessageRecord({
    messageId,
    channelId,
    timelineSequence,
    senderKind: authorKind,
    senderId: authorId,
    messageKind,
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 1,
    sentAt,
    body,
    senderSnapshot,
    ...(appMetadata ? { residual: { appMetadata } } : {}),
  });
  return {
    message_id: messageId,
    channel_id: channelId,
    timeline_sequence: timelineSequence,
    entity_version: 1,
    author_kind: authorKind,
    author_id: authorId,
    message_kind: messageKind,
    sent_at: sentAt,
    created_at: sentAt,
    updated_at: sentAt,
    edited_at: null,
    recalled_at: recalledAt,
    deleted_at: null,
    codec_id: prepared.codecId,
    payload_schema_version: prepared.payloadSchemaVersion,
    payload_kind: "hot-inline",
    field_presence_base64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
    record_encoded_bytes: prepared.recordEncodedBytes,
    content_hash: prepared.bodyHash,
    payload_bundle_base64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
    body_hash: prepared.bodyHash,
    sender_snapshot_digest: prepared.senderSnapshotDigest,
    record_digest: prepared.recordDigest,
    reactions_json: [],
    annotations_json: [],
    attachments_json: [],
  };
}

export function liveAgentPrincipal(id) {
  return { kind: "agent", id, writeProof: { instanceId: id, runId: "run-1", executionKey: "current" } };
}

export function makeEditDb(row, { isAdmin = false, liveInstances = [], onBeforeLock, extraQuery } = {}) {
  let currentRow = { ...row };
  const blockRevisionQueries = [];
  const mutations = [];
  const placement = activePlacementRow("shard-0", "sp-1");
  const directoryRow = makeDirectoryRow({ channelId: row.channel_id ?? "ch-1", spaceId: "sp-1" });
  const db = sessionAuthorityDatabase((spec) => {
    if (extraQuery) {
      const custom = extraQuery(spec, { getRow: () => currentRow, setRow: (next) => { currentRow = next; } });
      if (custom !== undefined) return custom;
    }
    const registered = registeredRunRows(spec, { spaceId: "sp-1", channelId: row.channel_id ?? "ch-1" });
    if (registered) return registered;
    if (spec.name === "agent_channel_registered_run_access_v2") {
      return [{ owner_user_id: "owner-1", channel_id: "ch-1", instance_channel_id: "ch-1", status: "running", metadata_json: { executionKey: "current" } }];
    }
    if (spec.name === "space_placement_resolve_v1") return [placement];
    if (spec.name?.startsWith("channel_space_directory_resolve_")) return [directoryRow];
    if (
      spec.name === "channel_capability_read_v1" || spec.name === "channel_capability_check_v1" ||
      spec.name === "message_active_command" || spec.name === "message_active_command_preflight" ||
      spec.text?.includes("FROM data.channels")
    ) {
      return [{ channel_id: "ch-1", space_id: "sp-1", mode: "open", metadata_json: {}, authorized: true }];
    }
    if (spec.name === "message_mutation_candidate_read_v1" || spec.name === "message_mutation_candidate_read_deleted_v1") return [{ ...currentRow }];
    if (spec.name === "message_mutation_candidate_lock_v1") {
      if (onBeforeLock) currentRow = onBeforeLock(currentRow);
      return [{ ...currentRow }];
    }
    if (spec.name === "message_mutation_admin_v1") return isAdmin ? [{ user_id: spec.values[1] }] : [];
    if (spec.name === "message_mutation_finalize_v1" || spec.name === "message_mutation_finalize_no_bump_v1") {
      mutations.push(JSON.parse(spec.values[5]));
      return [];
    }
    if (spec.name === "message_edit_update_v1" || spec.name === "message_edit_update_with_launch_v1") {
      currentRow = {
        ...currentRow,
        entity_version: spec.values[3],
        content_hash: spec.values[4],
        edited_at: spec.values[5],
        updated_at: spec.values[5],
        payload_bundle_base64: spec.values[9],
        body_hash: spec.values[4],
        sender_snapshot_digest: spec.values[10],
        record_digest: spec.values[11],
      };
      return [{ message_id: currentRow.message_id }];
    }
    if (spec.name === "message_attachment_collection_update_v1") {
      currentRow = { ...currentRow, attachments_json: JSON.parse(spec.values[3]), entity_version: spec.values[4], updated_at: spec.values[5] };
      return [{ message_id: currentRow.message_id }];
    }
    if (spec.name === "message_recall_update_v1" || spec.name === "message_delete_update_v1") {
      currentRow = {
        ...currentRow,
        ...(spec.name === "message_recall_update_v1" ? { recalled_at: spec.values[3] } : { deleted_at: spec.values[3] }),
        entity_version: spec.values[4],
        updated_at: spec.values[3],
        content_hash: spec.values[5],
        payload_kind: "redacted",
        payload_ref: spec.values[7],
        payload_bundle_base64: null,
        body_hash: null,
      };
      return [{ message_id: currentRow.message_id }];
    }
    if (typeof spec.name === "string" && spec.name.startsWith("block_revision_")) {
      blockRevisionQueries.push({ name: spec.name, values: spec.values });
      return spec.name.includes("latest") || spec.name.includes("read") ? [] : [{ revision_no: blockRevisionQueries.length }];
    }
    if (spec.name === "message_live_recipients_open_v1" || spec.name === "message_live_recipients_private_v1") return [{ user_id: "user-member" }];
    if (spec.name === "message_live_instance_owners_v1") return liveInstances.map((inst) => ({ owner_user_id: inst.ownerUserId }));
    return [];
  });
  return { db, getRow: () => currentRow, blockRevisionQueries, mutations };
}
