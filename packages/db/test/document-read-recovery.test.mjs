import assert from "node:assert/strict";
import test from "node:test";
import {
  listChannelDocumentCommentsInTx,
  readAuthorizedChannelDocumentCommentInTx,
  readChannelDocumentFromBlocksInTx,
  requireDocumentReadCapability,
  resolveChannelDocumentLegacyLinkInTx,
  singleReadStatements,
} from "../dist/index.js";
import { placedSingleReadRow, wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const placement = { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 };
const principal = { kind: "user", id: "user-1" };
const now = "2026-12-21T09:00:00.000Z";

function blockRow(overrides = {}) {
  return {
    space_id: "space-1",
    channel_id: "channel-1",
    block_id: "blk-1",
    position: "0000000000000000001",
    legacy_sequence: 1,
    block_kind: "prose",
    body: "Hello world",
    entity_version: 2,
    author_kind: "user",
    author_id: "user-1",
    attachments_json: [],
    metadata_json: {},
    media_refs_json: [],
    archived_at: null,
    created_at: now,
    updated_at: now,
    annotations: null,
    ...overrides,
  };
}

function commentRow(overrides = {}) {
  return {
    space_id: "space-1",
    comment_id: "cmt-1",
    channel_id: "channel-1",
    anchor_block_id: "blk-1",
    end_block_id: "blk-1",
    cross_source: false,
    source_spans_json: [],
    restricted_page_ids: [],
    payload_json: {
      anchorKind: "document",
      charStart: 0,
      charEnd: 5,
      quote: "Hello",
      body: "Note",
      status: "open",
      authorLabel: "User",
      authorKind: "user",
      createdAt: now,
      replies: [],
    },
    status: "open",
    author_user_id: "user-1",
    author_label: "User",
    version: 1,
    created_at: now,
    updated_at: now,
    cursor_at: now,
    ...overrides,
  };
}

test("XMATRIX-HUB-J4: readChannelDocumentFromBlocksInTx runs as one placed single_read and replays 08006 without BEGIN/COMMIT", async () => {
  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database, pools } = wireRecoveryDatabase("doc_blocks", [lost], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.channel_documents doc") ? "doc_blocks" : "other"),
    rowsForQuery: (text) => {
      if (!text.includes("FROM data.channel_documents doc")) return [];
      return [
        ...placedSingleReadRow({
          __doc_authorized: true,
          __doc_storage_mode: "document",
          __doc_content_revision: 4,
          __doc_cutover_revision: 2,
          __doc_history_head_sequence: 7,
          ...blockRow({ block_id: "blk-2", position: "0000000000000000002", legacy_sequence: 2, body: "Second" }),
        }),
        ...placedSingleReadRow({
          __doc_authorized: true,
          __doc_storage_mode: "document",
          __doc_content_revision: 4,
          __doc_cutover_revision: 2,
          __doc_history_head_sequence: 7,
          ...blockRow({ block_id: "blk-1", position: "0000000000000000001", legacy_sequence: 1, body: "First" }),
        }),
      ];
    },
  });

  const result = await database.transaction(
    { requestId: "req-j4", operation: "document.blocks.read", statement: "single_read", placement },
    (tx) => readChannelDocumentFromBlocksInTx(tx, { spaceId: "space-1", channelId: "channel-1", principal, limit: 1 }),
  );

  assert.equal(result.storageMode, "document");
  assert.equal(result.contentRevision, 4);
  assert.equal(result.cutoverRevision, 2);
  assert.equal(result.historyHeadSequence, 7);
  assert.equal(result.hasMore, true);
  assert.deepEqual(result.blocks.map((b) => b.blockId), ["blk-2"]);
  assert.equal(pools.length, 1);
  assert.equal(pools[0].ended, true);
  assert.deepEqual(pools[0].releases, [true, false], "dropped connection is destroyed and replaced on fresh checkout");
  assert.ok(pools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)), "never emits BEGIN or COMMIT");
  assert.equal(
    pools[0].queries.filter((sql) => sql.includes("FROM data.channel_documents doc")).length,
    2,
    "replayed once after 08006",
  );
});

test("readChannelDocumentFromBlocksInTx handles unauthorized, hybrid, and empty document channels in single_read", async () => {
  const runWithRow = async (row) => {
    const { database } = wireRecoveryDatabase("none", [], {
      shardId: "shard-0",
      rowsForQuery: () => placedSingleReadRow(row),
    });
    return database.transaction(
      { requestId: "req-mode", operation: "document.blocks.read", statement: "single_read", placement },
      (tx) => readChannelDocumentFromBlocksInTx(tx, { spaceId: "space-1", channelId: "channel-1", principal, limit: 10 }),
    );
  };

  await assert.rejects(
    () => runWithRow({ __doc_authorized: false, __doc_storage_mode: null, block_id: null }),
    (error) => error.code === "channel_not_found" && error.status === 404,
  );
  assert.deepEqual(
    await runWithRow({ __doc_authorized: true, __doc_storage_mode: "hybrid", block_id: null }),
    { storageMode: "hybrid" },
  );
  assert.deepEqual(
    await runWithRow({
      __doc_authorized: true,
      __doc_storage_mode: "document",
      __doc_content_revision: 0,
      __doc_cutover_revision: 0,
      __doc_history_head_sequence: 0,
      block_id: null,
    }),
    {
      storageMode: "document",
      contentRevision: 0,
      cutoverRevision: 0,
      historyHeadSequence: 0,
      hasMore: false,
      blocks: [],
    },
  );
});

test("resolveChannelDocumentLegacyLinkInTx replays 08006 as placed single_read and enforces capability", async () => {
  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database, pools } = wireRecoveryDatabase("legacy_link", [lost], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.channel_document_blocks") ? "legacy_link" : "other"),
    rowsForQuery: () => placedSingleReadRow({ __doc_authorized: true, ...blockRow({ block_id: "blk-9", legacy_sequence: 9 }) }),
  });

  const found = await database.transaction(
    { requestId: "req-link", operation: "document.legacy_link.resolve", statement: "single_read", placement },
    (tx) => resolveChannelDocumentLegacyLinkInTx(tx, { spaceId: "space-1", channelId: "channel-1", principal, legacySequence: 9 }),
  );
  assert.equal(found?.blockId, "blk-9");
  assert.equal(found?.legacySequence, 9);
  assert.deepEqual(pools[0].releases, [true, false]);
  assert.ok(pools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));

  const { database: deniedDb } = wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: () => placedSingleReadRow({ __doc_authorized: false, block_id: null }),
  });
  await assert.rejects(
    () => deniedDb.transaction(
      { requestId: "req-link-deny", operation: "document.legacy_link.resolve", statement: "single_read", placement },
      (tx) => resolveChannelDocumentLegacyLinkInTx(tx, { spaceId: "space-1", channelId: "channel-1", principal, blockId: "blk-9" }),
    ),
    (error) => error.code === "channel_not_found" && error.status === 404,
  );
});

test("readAuthorizedChannelDocumentCommentInTx and listChannelDocumentCommentsInTx replay 08006 via single_read", async () => {
  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database: readDb, pools: readPools } = wireRecoveryDatabase("comment_read", [lost], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.document_comments") ? "comment_read" : "other"),
    rowsForQuery: () => placedSingleReadRow({ __doc_authorized: true, ...commentRow() }),
  });

  const comment = await readDb.transaction(
    { requestId: "req-cmt-read", operation: "document.comment.read", statement: "single_read", placement },
    (tx) => readAuthorizedChannelDocumentCommentInTx(tx, {
      spaceId: "space-1", channelId: "channel-1", principal, commentId: "cmt-1",
    }),
  );
  assert.equal(comment?.commentId, "cmt-1");
  assert.deepEqual(readPools[0].releases, [true, false]);
  assert.ok(readPools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));

  const lostList = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database: listDb, pools: listPools } = wireRecoveryDatabase("comment_list", [lostList], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.document_comments") ? "comment_list" : "other"),
    rowsForQuery: (text) => {
      if (text.includes("FROM data.channels c")) {
        return placedSingleReadRow({ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 });
      }
      if (text.includes("FROM data.document_comments")) {
        return placedSingleReadRow(commentRow());
      }
      return [];
    },
  });
  const session = listDb.openSession();
  try {
    const tx = singleReadStatements(session, { requestId: "req-cmt-list", operation: "document.comment.list", placement });
    await requireDocumentReadCapability(tx, "space-1", "channel-1", principal);
    const listed = await listChannelDocumentCommentsInTx(tx, {
      spaceId: "space-1", channelId: "channel-1", includeResolved: false, nativeOnly: true,
    });
    assert.equal(listed.length, 1);
    assert.equal(listed[0].commentId, "cmt-1");
  } finally {
    await session.close();
  }
  assert.equal(listPools.length, 1);
  assert.equal(listPools[0].ended, true);
  assert.deepEqual(listPools[0].releases, [true, false]);
  assert.ok(listPools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
});
