import assert from "node:assert/strict";
import test from "node:test";
import {
  listAuthorizedCrossSourceDocumentComments,
  readAuthorizedDocumentComment,
} from "../src/channel-document-comments-store.ts";
import {
  readChannelDocumentWindowFromBlocks,
  resolveChannelDocumentLegacyLink,
} from "../src/channel-document-storage-cutover.ts";
import { placedSingleReadRow, wireRecoveryDatabase } from "../../db/test/wire-recovery.fixture.mjs";
import { activePlacementRow } from "../../db/test/recording-database.fixture.mjs";

const now = "2026-12-21T09:00:00.000Z";
const principal = { kind: "user", id: "user-1" };
const authUser = { id: "user-1", name: "User One", email: "user@example.com" };
const stubEnv = {
  RELAY_POSTGRES: { connectionString: "postgres://unused-when-authority-db-supplied" },
  RELAY_POSTGRES_SHARD_ID: "shard-0",
};

function routeRows(text) {
  if (text.includes("FROM control.channel_space_routes")) {
    return [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }];
  }
  if (text.includes("FROM control.space_placement WHERE space_id = $1")) {
    return [activePlacementRow()];
  }
  return undefined;
}

function blockRow(overrides = {}) {
  return {
    space_id: "space-1",
    channel_id: "channel-1",
    block_id: "blk-1",
    position: "0000000000000000001",
    legacy_sequence: 1,
    block_kind: "prose",
    body: "Recovered prose",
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
      charEnd: 9,
      quote: "Recovered",
      body: "Still here",
      status: "open",
      authorLabel: "User One",
      authorKind: "user",
      createdAt: now,
      replies: [],
    },
    status: "open",
    author_user_id: "user-1",
    author_label: "User One",
    version: 1,
    created_at: now,
    updated_at: now,
    cursor_at: now,
    ...overrides,
  };
}

test("XMATRIX-HUB-J4: readChannelDocumentWindowFromBlocks runs as placed single_read and recovers from 08006", async () => {
  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database, pools } = wireRecoveryDatabase("doc_blocks_read", [lost], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.channel_documents doc") ? "doc_blocks_read" : "other"),
    rowsForQuery: (text) => {
      const routed = routeRows(text);
      if (routed) return routed;
      if (text.includes("FROM data.channel_documents doc")) {
        return placedSingleReadRow({
          __doc_authorized: true,
          __doc_storage_mode: "document",
          __doc_content_revision: 3,
          __doc_cutover_revision: 0,
          __doc_history_head_sequence: 1,
          ...blockRow(),
        });
      }
      return [];
    },
  });

  const session = database.openSession();
  let result;
  try {
    result = await readChannelDocumentWindowFromBlocks(stubEnv, {
      channelId: "channel-1",
      principal,
      limit: 50,
      authorityDatabase: session,
    });
  } finally {
    await session.close();
  }

  assert.equal(result.cutover, true);
  assert.equal(result.payload.historyHeadSequence, 1);
  assert.equal(result.payload.contentAuthority?.contentRevision, 3);
  assert.equal(result.payload.messages?.length, 1);
  assert.equal(result.payload.messages?.[0]?.body, "Recovered prose");
  assert.equal(pools.length, 1);
  assert.deepEqual(pools[0].releases, [true, false], "dropped connection is destroyed and replaced on a fresh checkout");
  assert.ok(pools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)), "document.blocks.read never emits BEGIN or COMMIT");
  assert.equal(
    pools[0].queries.filter((sql) => sql.includes("FROM data.channel_documents doc")).length,
    2,
    "replayed once on a fresh checkout after 08006",
  );
});

test("resolveChannelDocumentLegacyLink runs as placed single_read and recovers from 08006", async () => {
  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database, pools } = wireRecoveryDatabase("legacy_link", [lost], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.channel_document_blocks") ? "legacy_link" : "other"),
    rowsForQuery: (text) => {
      const routed = routeRows(text);
      if (routed) return routed;
      if (text.includes("FROM data.channel_document_blocks")) {
        return placedSingleReadRow({ __doc_authorized: true, ...blockRow({ block_id: "blk-42", legacy_sequence: 42 }) });
      }
      return [];
    },
  });

  const session = database.openSession();
  let block;
  try {
    block = await resolveChannelDocumentLegacyLink(stubEnv, {
      channelId: "channel-1",
      principal,
      legacySequence: 42,
      authorityDatabase: session,
    });
  } finally {
    await session.close();
  }

  assert.equal(block?.blockId, "blk-42");
  assert.equal(pools.length, 1);
  assert.deepEqual(pools[0].releases, [true, false]);
  assert.ok(pools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.equal(pools[0].queries.filter((sql) => sql.includes("FROM data.channel_document_blocks")).length, 2);
});

test("readAuthorizedDocumentComment and listAuthorizedCrossSourceDocumentComments recover from 08006 via single_read", async () => {
  const lostRead = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database: readDb, pools: readPools } = wireRecoveryDatabase("comment_read", [lostRead], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.document_comments") ? "comment_read" : "other"),
    rowsForQuery: (text) => {
      const routed = routeRows(text);
      if (routed) return routed;
      if (text.includes("FROM data.document_comments")) {
        return placedSingleReadRow({ __doc_authorized: true, ...commentRow() });
      }
      return [];
    },
  });

  const readSession = readDb.openSession();
  let one;
  try {
    one = await readAuthorizedDocumentComment(stubEnv, {
      channelId: "channel-1",
      commentId: "cmt-1",
      authUser,
      principal,
      authorityDatabase: readSession,
    });
  } finally {
    await readSession.close();
  }
  assert.equal(one?.commentId, "cmt-1");
  assert.equal(readPools.length, 1);
  assert.deepEqual(readPools[0].releases, [true, false]);
  assert.ok(readPools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.equal(readPools[0].queries.filter((sql) => sql.includes("FROM data.document_comments")).length, 2);

  const lostList = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database: listDb, pools: listPools } = wireRecoveryDatabase("comment_list", [lostList], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.document_comments") ? "comment_list" : "other"),
    rowsForQuery: (text) => {
      const routed = routeRows(text);
      if (routed) return routed;
      if (text.includes("FROM data.channels c")) {
        return placedSingleReadRow({ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 });
      }
      if (text.includes("FROM data.document_comments")) {
        return placedSingleReadRow(commentRow());
      }
      return [];
    },
  });

  const listSession = listDb.openSession();
  let listed;
  try {
    listed = await listAuthorizedCrossSourceDocumentComments(stubEnv, {
      channelId: "channel-1",
      authUser,
      window: {
        channelId: "channel-1",
        chunks: [{ chunkId: "blk-1", start: 0, end: 15, body: "Recovered prose" }],
        view: { text: "Recovered prose", totalChars: 15, blocks: [], contentRevision: 1 },
      },
      authorityDatabase: listSession,
    });
  } finally {
    await listSession.close();
  }
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, "cmt-1");
  assert.equal(listPools.length, 1);
  assert.deepEqual(listPools[0].releases, [true, false]);
  assert.ok(listPools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.equal(listPools[0].queries.filter((sql) => sql.includes("FROM data.document_comments")).length, 2);
});
