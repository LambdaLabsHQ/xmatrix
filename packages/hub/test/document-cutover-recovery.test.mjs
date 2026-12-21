import assert from "node:assert/strict";
import test from "node:test";
import {
  prepareRelayV2MessageRecord,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
} from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";
import {
  originLostError,
  placedCommitFenceRows,
  placedSingleReadRow,
  sampleDocumentBlockRow,
  wireRecoveryDatabase,
} from "../../db/test/wire-recovery.fixture.mjs";
import { cutoverChannelToDocumentStorage } from "../src/channel-document-storage-cutover.ts";

const NOW = "2026-12-21T09:33:00.000Z";
const ROUTE_ENV = {
  RELAY_POSTGRES: { connectionString: "postgres://fixture" },
  RELAY_POSTGRES_SHARD_ID: "shard-0",
};

async function sampleLegacyMessageRow(id, seq, body) {
  const prepared = await prepareRelayV2MessageRecord({
    messageId: id,
    channelId: "channel-1",
    timelineSequence: seq,
    senderKind: "user",
    senderId: "user-1",
    messageKind: "xmatrix.message.text",
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 1,
    sentAt: NOW,
    body,
    senderSnapshot: { id: "user-1", kind: "user", name: "Owner" },
  });
  const { codecId, payloadSchemaVersion, fieldPresenceBytes, payloadBundleBytes,
    bodyHash, senderSnapshotDigest, recordDigest, recordEncodedBytes } = prepared;
  return {
    message_id: id,
    channel_id: "channel-1",
    timeline_sequence: seq,
    position: String(seq).padStart(19, "0"),
    parent_message_id: null,
    entity_version: 1,
    author_kind: "user",
    author_id: "user-1",
    message_kind: "xmatrix.message.text",
    content_hash: "h",
    payload_kind: "relay_v2",
    payload_ref: null,
    reactions_json: [],
    annotations_json: [],
    attachments_json: [],
    sent_at: NOW,
    edited_at: null,
    recalled_at: null,
    deleted_at: null,
    updated_at: NOW,
    moved_at: null,
    search_rank_sequence: seq,
    codec_id: codecId,
    payload_schema_version: payloadSchemaVersion,
    field_presence_base64: base64UrlEncodeBytes(fieldPresenceBytes),
    payload_bundle_base64: base64UrlEncodeBytes(payloadBundleBytes),
    body_hash: bodyHash,
    sender_snapshot_digest: senderSnapshotDigest,
    record_digest: recordDigest,
    record_encoded_bytes: recordEncodedBytes,
  };
}

async function makeCutoverWireDb({ stage, injectOnce = true, commitConfirmed = true }) {
  let prefillDone = false;
  let cutoverCommitted = false;
  let injected = false;
  const legacyRow = await sampleLegacyMessageRow("msg-1", 1, "Cutover body");
  const persistedBlockRow = sampleDocumentBlockRow({
    block_id: "msg-1",
    body: "Cutover body",
    entity_version: 1,
    created_at: NOW,
    updated_at: NOW,
  });

  return wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      if (text.startsWith("BEGIN;SELECT settings.backend_pid")) {
        return placedCommitFenceRows(text);
      }
      if (text === "COMMIT" && injectOnce && !injected) {
        if ((stage === "prefill_commit" && prefillDone && !cutoverCommitted)
          || (stage === "cutover_commit" && cutoverCommitted)) {
          injected = true;
          throw originLostError();
        }
      }
      if (text.includes("channel_space_directory")) {
        return [{
          channel_id: "channel-1",
          space_id: "space-1",
          shard_id: "shard-0",
          placement_epoch: 1,
          entity_version: 1,
        }];
      }
      if (text.includes("space_placement") && !text.includes("__xmatrix_fence_shard_id")) {
        return [{
          space_id: "space-1",
          shard_id: "shard-0",
          placement_epoch: 1,
          state: "active",
          target_shard_id: null,
          plan_class: "single",
        }];
      }
      if (text.includes("auth.authorized AS __doc_authorized")) {
        return placedSingleReadRow({
          __doc_authorized: true,
          storage_mode: "hybrid",
          content_revision: 3,
        });
      }
      if (text.includes("xmin::text AS current_xmin")) {
        return placedSingleReadRow(
          commitConfirmed && cutoverCommitted
            ? { storage_mode: "document", content_revision: 3, cutover_revision: 3, current_xmin: "777" }
            : { storage_mode: "hybrid", content_revision: 3, cutover_revision: null, current_xmin: "100" },
        );
      }
      if (text.includes("AS drifted_count")) {
        return [{ drifted_count: 0, orphan_count: 0, total_blocks: 1, active_blocks: 1, visible_chars: 12 }];
      }
      if (text.includes("FROM data.messages m") && text.includes("__xmatrix_fence_shard_id")) {
        return prefillDone ? [] : placedSingleReadRow(legacyRow);
      }
      if (text.includes("INSERT INTO data.channel_document_blocks")) {
        if (stage === "prefill_write" && injectOnce && !injected) {
          injected = true;
          throw originLostError();
        }
        prefillDone = true;
        return [persistedBlockRow];
      }
      if (text.includes("pg_advisory_xact_lock")) return [{ pg_advisory_xact_lock: "" }];
      if (text.includes("FROM data.channels c")) {
        return [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 }];
      }
      if (text.includes("FROM data.channels")) return [{ channel_id: "channel-1" }];
      if (text.includes("INSERT INTO data.channel_content_counters")) return [{ content_revision: 3 }];
      if (text.includes("FROM data.channel_documents") && text.includes("FOR UPDATE")) {
        return [{ storage_mode: "hybrid", content_revision: 3 }];
      }
      if (text.includes("FROM data.messages m")) return [];
      if (text.includes("INSERT INTO data.channel_documents")) {
        if (stage === "cutover_flip" && injectOnce && !injected) {
          injected = true;
          throw originLostError();
        }
        cutoverCommitted = true;
        return [{ storage_mode: "document", content_revision: 3, cutover_xmin: "777" }];
      }
      if (text.includes("FROM data.channel_document_blocks")) return [persistedBlockRow];
      return [];
    },
  });
}

test("XMATRIX-HUB-J6: cutover replays pre-COMMIT 08006 on both lock-free prefill and locked cutover", async () => {
  for (const stage of ["prefill_write", "prefill_commit", "cutover_flip"]) {
    const { database, pools } = await makeCutoverWireDb({ stage });
    const result = await cutoverChannelToDocumentStorage(ROUTE_ENV, {
      channelId: "channel-1",
      principal: { kind: "user", id: "user-1" },
      authorityDatabase: database,
    });
    assert.equal(result.cutoverRevision, 3);
    assert.equal(result.backfilledBlocks, 1);
    assert.equal(result.verifiedChars, 12);
    const needle = stage === "cutover_flip"
      ? "INSERT INTO data.channel_documents"
      : "INSERT INTO data.channel_document_blocks";
    assert.equal(
      pools.flatMap((p) => p.queries).filter((sql) => sql.includes(needle)).length,
      2,
      `replayed ${stage} once after 08006`,
    );
  }
});

test("XMATRIX-HUB-J6: cutover reconciles COMMIT-unknown 08006 when committed and retries when proved rolled back", async () => {
  const confirmed = await makeCutoverWireDb({ stage: "cutover_commit", commitConfirmed: true });
  const confirmedResult = await cutoverChannelToDocumentStorage(ROUTE_ENV, {
    channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
    authorityDatabase: confirmed.database,
  });
  assert.equal(confirmedResult.cutoverRevision, 3);
  assert.equal(confirmedResult.backfilledBlocks, 1);
  assert.ok(
    confirmed.pools.flatMap((p) => p.queries).some((sql) => sql.includes("xmin::text AS current_xmin")),
    "confirmed via single_read reconciliation",
  );
  assert.equal(
    confirmed.pools.flatMap((p) => p.queries).filter((sql) => sql.includes("INSERT INTO data.channel_documents")).length,
    1,
    "never re-ran cutover after COMMIT confirmed",
  );

  const rolledBack = await makeCutoverWireDb({ stage: "cutover_commit", commitConfirmed: false });
  const retriedResult = await cutoverChannelToDocumentStorage(ROUTE_ENV, {
    channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
    authorityDatabase: rolledBack.database,
  });
  assert.equal(retriedResult.cutoverRevision, 3);
  assert.equal(
    rolledBack.pools.flatMap((p) => p.queries).filter((sql) => sql.includes("INSERT INTO data.channel_documents")).length,
    2,
    "retried once after proving rollback",
  );
});
