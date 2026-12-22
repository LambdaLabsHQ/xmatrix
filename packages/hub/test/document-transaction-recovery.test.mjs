import assert from "node:assert/strict";
import test from "node:test";
import { sha256Hex } from "@xmatrix/protocol";
import { base64UrlEncodeBytes, canonicalJson } from "../src/relay-v2-primitives.ts";
import { prepareRelayV2MessageRecord, RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION } from "../src/relay-v2-message-record.ts";
import { projectChannelDocumentWindow } from "../src/channel-document-adapter.ts";
import { executeUnifiedDocumentPatch } from "../src/document-transactions.ts";
import { channelDocumentSessionStub } from "../src/channel-document-do-host.ts";
import { pageSessionStub } from "../src/page-session-client.ts";
import { channelDocumentSessionId, pageSessionId } from "../src/page-session-id.ts";
import { listAuthorizedCrossSourceDocumentComments, readAuthorizedDocumentComment } from "../src/channel-document-comments-store.ts";
import {
  cutoverChannelToDocumentStorage,
  readChannelDocumentWindowFromBlocks,
  resolveChannelDocumentLegacyLink,
} from "../src/channel-document-storage-cutover.ts";
import {
  originLostError,
  placedCommitFenceRows,
  placedSingleReadRow,
  sampleDocumentBlockRow,
  sampleDocumentCommentListRows,
  sampleDocumentCommentRow,
  wireRecoveryDatabase,
} from "../../db/test/wire-recovery.fixture.mjs";
import { activePlacementRow } from "../../db/test/recording-database.fixture.mjs";

const ENV = { RELAY_POSTGRES: { connectionString: "postgres://fixture" }, RELAY_POSTGRES_SHARD_ID: "shard-0" };
const ROUTE_ROW = { channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 };
const PRINCIPAL = { kind: "user", id: "user-1" };
const AUTH_USER = { id: "user-1", email: "owner@example.test", name: "Owner", avatarUrl: null };
const ACTOR = { principal: PRINCIPAL, from: { identityId: "user:user-1", kind: "user", id: "user-1", name: "Owner", label: "Owner" } };

async function replayFixture(failure) {
  const opId = "doc-tx-j8-replay";
  const request = { mode: "append", text: "Recovered", expectedRevision: 2, opId };
  const snapshot = { rawMessages: [], hasOlder: false, window: projectChannelDocumentWindow("channel-1", [], false, { historyHeadSequence: 0, contentRevision: 2 }) };
  const requestDigest = await sha256Hex(canonicalJson({ opId, hostChannelId: "channel-1", principal: PRINCIPAL, patch: request }));
  const replayResponse = {
    ok: true, transactionGroupId: "doc-tx-group-j8", opId,
    results: [{ source: { kind: "flow", channelId: "channel-1" }, newRevision: 3, appliedFrom: 0, appliedTo: 0, totalChars: 0, evictBlockIds: [] }],
    undo: { transactionGroupId: "doc-tx-group-j8", inverseSpans: [] },
  };
  const { database, pools } = wireRecoveryDatabase("replay-read", [undefined, failure], {
    shardId: "shard-0",
    phaseForQuery: (text) => text.includes("FROM data.idempotency_keys") && text.includes("expires_at>clock_timestamp()") ? "replay-read" : "other",
    rowsForQuery: (text) => placedCommitFenceRows(text)
      ?? (text.includes("FROM control.channel_space_routes") ? [ROUTE_ROW]
        : text.includes("FROM data.idempotency_keys") && text.includes("expires_at>clock_timestamp()") ? [{ command_kind: "document-transaction", request_digest: requestDigest, result_json: replayResponse }] : []),
  });
  return { database, pools, request, snapshot, opId };
}

test("document.transaction replays pre-COMMIT 08006/lock timeout within 8s budget and DO stubs apply locationHint", async () => {
  const lockTimeout = Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
  for (const failure of [originLostError(), lockTimeout]) {
    const fix = await replayFixture(failure);
    const res = await executeUnifiedDocumentPatch(ENV, { hostChannelId: "channel-1", authUser: AUTH_USER, actor: ACTOR, opId: fix.opId, patch: { request: fix.request, snapshot: fix.snapshot }, authorityDatabase: fix.database });
    assert.deepEqual([res.ok, res.contentRevision], [true, 3]);
    assert.equal(fix.pools.flatMap((p) => p.queries).filter((s) => s.includes("FROM data.idempotency_keys") && s.includes("expires_at>clock_timestamp()")).length, 2);
    assert.equal(fix.pools.filter((p) => p.queries.includes("COMMIT")).length, 1);
    assert.ok(fix.pools.every((p) => p.ended));
  }

  // Stop replaying once 8s budget elapses.
  const realNow = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;
  try {
    const fix = await replayFixture(originLostError());
    const baseOpen = fix.database.openSession.bind(fix.database);
    fix.database.openSession = () => {
      const s = baseOpen(); const baseTx = s.transaction.bind(s);
      s.transaction = async (ctx, cb) => { try { return await baseTx(ctx, cb); } catch (e) { now += 10_200; throw e; } };
      return s;
    };
    await assert.rejects(executeUnifiedDocumentPatch(ENV, { hostChannelId: "channel-1", authUser: AUTH_USER, actor: ACTOR, opId: fix.opId, patch: { request: fix.request, snapshot: fix.snapshot }, authorityDatabase: fix.database }), (e) => e?.code === "08006");
    assert.equal(fix.pools.flatMap((p) => p.queries).filter((s) => s.includes("FROM data.idempotency_keys") && s.includes("expires_at>clock_timestamp()")).length, 1);
  } finally {
    Date.now = realNow;
  }

  // DO location hints.
  const calls = [];
  const ns = { idFromName: (name) => ({ name }), get: (id, options) => { calls.push({ name: id.name, options }); return { id, options }; } };
  channelDocumentSessionStub({ RELAY_PAGE_SESSION: ns, XMATRIX_RUNTIME_LOCATION_HINT: "apac" }, "ch-1", "scope-a");
  channelDocumentSessionStub({ RELAY_PAGE_SESSION: ns }, "ch-1", "scope-a");
  pageSessionStub({ RELAY_PAGE_SESSION: ns, XMATRIX_RUNTIME_LOCATION_HINT: "apac" }, "sp-1", "pg-1");
  assert.deepEqual(calls, [
    { name: `${channelDocumentSessionId("ch-1", "scope-a")}@apac`, options: { locationHint: "apac" } },
    { name: channelDocumentSessionId("ch-1", "scope-a"), options: undefined },
    { name: pageSessionId("sp-1", "pg-1"), options: { locationHint: "apac" } },
  ]);
});

test("document block window, legacy link, and comment reads recover from 08006 as lock-free placed single_reads", async () => {
  const runWithOriginLoss = async (matchSql, responseForSql, fn) => {
    const { database, pools } = wireRecoveryDatabase("target", [originLostError()], {
      shardId: "shard-0",
      phaseForQuery: (t) => (t.includes(matchSql) ? "target" : "other"),
      rowsForQuery: (t) => t.includes("FROM control.channel_space_routes") ? [ROUTE_ROW]
        : t.includes("FROM control.space_placement WHERE space_id = $1") ? [activePlacementRow()] : responseForSql(t),
    });
    const session = database.openSession();
    let value;
    try {
      value = await fn(session);
    } finally {
      await session.close();
    }
    assert.equal(pools.length, 1);
    assert.deepEqual(pools[0].releases, [true, false]);
    assert.ok(pools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
    assert.equal(pools[0].queries.filter((sql) => sql.includes(matchSql)).length, 2);
    return value;
  };

  const win = await runWithOriginLoss(
    "FROM data.channel_documents doc",
    (t) => t.includes("FROM data.channel_documents doc") ? placedSingleReadRow({ __doc_authorized: true, __doc_storage_mode: "document", __doc_content_revision: 3, __doc_cutover_revision: 0, __doc_history_head_sequence: 1, ...sampleDocumentBlockRow() }) : [],
    (db) => readChannelDocumentWindowFromBlocks(ENV, { channelId: "channel-1", principal: PRINCIPAL, limit: 50, authorityDatabase: db }),
  );
  assert.deepEqual([win.cutover, win.payload.contentAuthority?.contentRevision, win.payload.messages?.[0]?.body], [true, 3, "Recovered prose"]);

  const link = await runWithOriginLoss(
    "FROM data.channel_document_blocks",
    (t) => t.includes("FROM data.channel_document_blocks") ? placedSingleReadRow({ __doc_authorized: true, ...sampleDocumentBlockRow({ block_id: "blk-42", legacy_sequence: 42 }) }) : [],
    (db) => resolveChannelDocumentLegacyLink(ENV, { channelId: "channel-1", principal: PRINCIPAL, legacySequence: 42, authorityDatabase: db }),
  );
  assert.equal(link?.blockId, "blk-42");

  const cmt = await runWithOriginLoss(
    "FROM data.document_comments",
    (t) => t.includes("FROM data.document_comments") ? placedSingleReadRow({ __doc_authorized: true, ...sampleDocumentCommentRow() }) : [],
    (db) => readAuthorizedDocumentComment(ENV, { channelId: "channel-1", commentId: "cmt-1", authUser: AUTH_USER, principal: PRINCIPAL, authorityDatabase: db }),
  );
  assert.equal(cmt?.commentId, "cmt-1");

  const list = await runWithOriginLoss(
    "FROM data.document_comments",
    sampleDocumentCommentListRows,
    (db) => listAuthorizedCrossSourceDocumentComments(ENV, {
      channelId: "channel-1", authUser: AUTH_USER, authorityDatabase: db,
      window: { channelId: "channel-1", chunks: [{ chunkId: "blk-1", start: 0, end: 15, body: "Recovered prose" }], view: { text: "Recovered prose", totalChars: 15, blocks: [], contentRevision: 1 } },
    }),
  );
  assert.deepEqual([list.length, list[0].id], [1, "cmt-1"]);
});

test("cutoverChannelToDocumentStorage recovers from pre-COMMIT 08006 and reconciles COMMIT-unknown 08006", async () => {
  const NOW = "2026-12-21T09:33:00.000Z";
  const prepared = await prepareRelayV2MessageRecord({
    messageId: "msg-1", channelId: "channel-1", timelineSequence: 1, senderKind: "user", senderId: "user-1",
    messageKind: "xmatrix.message.text", payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 1, sentAt: NOW, body: "Cutover body", senderSnapshot: { id: "user-1", kind: "user", name: "Owner" },
  });
  const legacyRow = {
    message_id: "msg-1", channel_id: "channel-1", timeline_sequence: 1, position: "0000000000000000001", parent_message_id: null,
    entity_version: 1, author_kind: "user", author_id: "user-1", message_kind: "xmatrix.message.text", content_hash: "h",
    payload_kind: "relay_v2", payload_ref: null, reactions_json: [], annotations_json: [], attachments_json: [],
    sent_at: NOW, edited_at: null, recalled_at: null, deleted_at: null, updated_at: NOW, moved_at: null, search_rank_sequence: 1,
    codec_id: prepared.codecId, payload_schema_version: prepared.payloadSchemaVersion,
    field_presence_base64: base64UrlEncodeBytes(prepared.fieldPresenceBytes), payload_bundle_base64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
    body_hash: prepared.bodyHash, sender_snapshot_digest: prepared.senderSnapshotDigest, record_digest: prepared.recordDigest, record_encoded_bytes: prepared.recordEncodedBytes,
  };
  const persistedBlockRow = sampleDocumentBlockRow({ block_id: "msg-1", body: "Cutover body", entity_version: 1, created_at: NOW, updated_at: NOW });

  const makeCutoverDb = ({ stage, commitConfirmed = true }) => {
    let prefillDone = false; let cutoverCommitted = false; let injected = false;
    return wireRecoveryDatabase("none", [], {
      shardId: "shard-0",
      rowsForQuery: (t) => {
        if (t.startsWith("BEGIN;SELECT settings.backend_pid")) return placedCommitFenceRows(t);
        if (t === "COMMIT" && !injected && ((stage === "prefill_commit" && prefillDone && !cutoverCommitted) || (stage === "cutover_commit" && cutoverCommitted))) {
          injected = true; throw originLostError();
        }
        if (t.includes("channel_space_directory")) return [ROUTE_ROW];
        if (t.includes("space_placement") && !t.includes("__xmatrix_fence_shard_id")) return [{ space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "single" }];
        if (t.includes("auth.authorized AS __doc_authorized")) return placedSingleReadRow({ __doc_authorized: true, storage_mode: "hybrid", content_revision: 3 });
        if (t.includes("xmin::text AS current_xmin")) return placedSingleReadRow(commitConfirmed && cutoverCommitted ? { storage_mode: "document", content_revision: 3, cutover_revision: 3, current_xmin: "777" } : { storage_mode: "hybrid", content_revision: 3, cutover_revision: null, current_xmin: "100" });
        if (t.includes("AS drifted_count")) return [{ drifted_count: 0, orphan_count: 0, total_blocks: 1, active_blocks: 1, visible_chars: 12 }];
        if (t.includes("FROM data.messages m") && t.includes("__xmatrix_fence_shard_id")) return prefillDone ? [] : placedSingleReadRow(legacyRow);
        if (t.includes("INSERT INTO data.channel_document_blocks")) { if (stage === "prefill_write" && !injected) { injected = true; throw originLostError(); } prefillDone = true; return [persistedBlockRow]; }
        if (t.includes("pg_advisory_xact_lock")) return [{ pg_advisory_xact_lock: "" }];
        if (t.includes("FROM data.channels c")) return [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 }];
        if (t.includes("FROM data.channels")) return [{ channel_id: "channel-1" }];
        if (t.includes("INSERT INTO data.channel_content_counters")) return [{ content_revision: 3 }];
        if (t.includes("FROM data.channel_documents") && t.includes("FOR UPDATE")) return [{ storage_mode: "hybrid", content_revision: 3 }];
        if (t.includes("INSERT INTO data.channel_documents")) { if (stage === "cutover_flip" && !injected) { injected = true; throw originLostError(); } cutoverCommitted = true; return [{ storage_mode: "document", content_revision: 3, cutover_xmin: "777" }]; }
        if (t.includes("FROM data.channel_document_blocks")) return [persistedBlockRow];
        return [];
      },
    });
  };

  for (const stage of ["prefill_write", "prefill_commit", "cutover_flip"]) {
    const { database, pools } = makeCutoverDb({ stage });
    const res = await cutoverChannelToDocumentStorage(ENV, { channelId: "channel-1", principal: PRINCIPAL, authorityDatabase: database });
    assert.deepEqual([res.cutoverRevision, res.backfilledBlocks, res.verifiedChars], [3, 1, 12]);
    const needle = stage === "cutover_flip" ? "INSERT INTO data.channel_documents" : "INSERT INTO data.channel_document_blocks";
    assert.equal(pools.flatMap((p) => p.queries).filter((s) => s.includes(needle)).length, 2);
  }

  for (const [commitConfirmed, expectedInserts] of [[true, 1], [false, 2]]) {
    const { database, pools } = makeCutoverDb({ stage: "cutover_commit", commitConfirmed });
    const res = await cutoverChannelToDocumentStorage(ENV, { channelId: "channel-1", principal: PRINCIPAL, authorityDatabase: database });
    assert.equal(res.cutoverRevision, 3);
    assert.equal(pools.flatMap((p) => p.queries).filter((s) => s.includes("INSERT INTO data.channel_documents")).length, expectedInserts);
  }
});
