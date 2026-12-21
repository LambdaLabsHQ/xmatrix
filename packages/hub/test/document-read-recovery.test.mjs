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
import {
  originLostError,
  placedSingleReadRow,
  sampleDocumentBlockRow,
  sampleDocumentCommentListRows,
  sampleDocumentCommentRow,
  wireRecoveryDatabase,
} from "../../db/test/wire-recovery.fixture.mjs";
import { activePlacementRow } from "../../db/test/recording-database.fixture.mjs";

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

async function runWithOriginLoss(matchSql, responseForSql, fn) {
  const { database, pools } = wireRecoveryDatabase("target", [originLostError()], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes(matchSql) ? "target" : "other"),
    rowsForQuery: (text) => routeRows(text) ?? responseForSql(text),
  });
  const session = database.openSession();
  try {
    const value = await fn(session);
    return { value, pools };
  } finally {
    await session.close();
  }
}

function assertReplayedSingleRead(pools, matchSql) {
  assert.equal(pools.length, 1);
  assert.deepEqual(pools[0].releases, [true, false], "dropped checkout is destroyed and replaced once");
  assert.ok(pools[0].queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)), "lock-free read never emits BEGIN or COMMIT");
  assert.equal(pools[0].queries.filter((sql) => sql.includes(matchSql)).length, 2, "replayed once after 08006");
}

test("XMATRIX-HUB-J4: readChannelDocumentWindowFromBlocks runs as placed single_read and recovers from 08006", async () => {
  const { value, pools } = await runWithOriginLoss(
    "FROM data.channel_documents doc",
    (text) => (text.includes("FROM data.channel_documents doc")
      ? placedSingleReadRow({
        __doc_authorized: true,
        __doc_storage_mode: "document",
        __doc_content_revision: 3,
        __doc_cutover_revision: 0,
        __doc_history_head_sequence: 1,
        ...sampleDocumentBlockRow(),
      })
      : []),
    (authorityDatabase) => readChannelDocumentWindowFromBlocks(stubEnv, {
      channelId: "channel-1", principal, limit: 50, authorityDatabase,
    }),
  );

  assert.equal(value.cutover, true);
  assert.equal(value.payload.historyHeadSequence, 1);
  assert.equal(value.payload.contentAuthority?.contentRevision, 3);
  assert.equal(value.payload.messages?.[0]?.body, "Recovered prose");
  assertReplayedSingleRead(pools, "FROM data.channel_documents doc");
});

test("resolveChannelDocumentLegacyLink runs as placed single_read and recovers from 08006", async () => {
  const { value, pools } = await runWithOriginLoss(
    "FROM data.channel_document_blocks",
    (text) => (text.includes("FROM data.channel_document_blocks")
      ? placedSingleReadRow({ __doc_authorized: true, ...sampleDocumentBlockRow({ block_id: "blk-42", legacy_sequence: 42 }) })
      : []),
    (authorityDatabase) => resolveChannelDocumentLegacyLink(stubEnv, {
      channelId: "channel-1", principal, legacySequence: 42, authorityDatabase,
    }),
  );

  assert.equal(value?.blockId, "blk-42");
  assertReplayedSingleRead(pools, "FROM data.channel_document_blocks");
});

test("readAuthorizedDocumentComment and listAuthorizedCrossSourceDocumentComments recover from 08006 via single_read", async () => {
  const readRes = await runWithOriginLoss(
    "FROM data.document_comments",
    (text) => (text.includes("FROM data.document_comments")
      ? placedSingleReadRow({ __doc_authorized: true, ...sampleDocumentCommentRow() })
      : []),
    (authorityDatabase) => readAuthorizedDocumentComment(stubEnv, {
      channelId: "channel-1", commentId: "cmt-1", authUser, principal, authorityDatabase,
    }),
  );
  assert.equal(readRes.value?.commentId, "cmt-1");
  assertReplayedSingleRead(readRes.pools, "FROM data.document_comments");

  const listRes = await runWithOriginLoss(
    "FROM data.document_comments",
    sampleDocumentCommentListRows,
    (authorityDatabase) => listAuthorizedCrossSourceDocumentComments(stubEnv, {
      channelId: "channel-1",
      authUser,
      window: {
        channelId: "channel-1",
        chunks: [{ chunkId: "blk-1", start: 0, end: 15, body: "Recovered prose" }],
        view: { text: "Recovered prose", totalChars: 15, blocks: [], contentRevision: 1 },
      },
      authorityDatabase,
    }),
  );
  assert.equal(listRes.value.length, 1);
  assert.equal(listRes.value[0].id, "cmt-1");
  assertReplayedSingleRead(listRes.pools, "FROM data.document_comments");
});
