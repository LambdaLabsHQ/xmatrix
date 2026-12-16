import { isolatedPostgres, integration } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { createAuthorityDatabase } from "../dist/client.js";
import { MessageAuthorityError, PostgresMessageRepository } from "../dist/message-control.js";
import { defaultMessagePosition } from "@xmatrix/protocol";
import {
  appendTestBlock as appendChunk,
  preparedTestMessage as preparedMessage,
  seedTestMessageChannel,
  TEST_MESSAGE_HASH as HASH_A,
} from "./message-postgres-channel.fixture.mjs";

const HASH_B = "b".repeat(64);
const REDACTED_HASH = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

const seedPatchChannel = (client, id) =>
  seedTestMessageChannel(client, { prefix: "docpatch", id, spaceName: "DocPatch" });

integration("applyDocumentPatchBatch commits cross-chunk merge atomically and rolls back completely on failure injection", async () => {
  const isolated = await isolatedPostgres("message_doc_patch");
  const { client, url } = isolated;
  const database = createAuthorityDatabase({
    connectionString: url.toString(),
    shardId: "shard-0",
    applicationName: "message-doc-patch-test",
    statementTimeoutMs: 10_000,
    transactionTimeoutMs: 15_000,
    lockTimeoutMs: 5_000,
  });
  try {
    const repo = new PostgresMessageRepository(database);
    const ctx = await seedPatchChannel(client, randomUUID().slice(0, 8));
    const principal = { kind: "user", id: ctx.user };

    await appendChunk(repo, { ...ctx, messageId: "m-1", body: "Alpha chunk." });
    await appendChunk(repo, { ...ctx, messageId: "m-2", body: "Beta chunk." });
    await appendChunk(repo, { ...ctx, messageId: "m-3", body: "Gamma chunk." });
    await appendChunk(repo, { ...ctx, messageId: "m-4", body: "Delta chunk." });

    const initialCounter = Number((await client.query(
      "SELECT COALESCE((SELECT content_revision FROM data.channel_content_counters WHERE space_id=$1 AND channel_id=$2), 0) AS rev",
      [ctx.space, ctx.channel],
    )).rows[0].rev);

    // 1. Optimistic version conflict on op #2 rejects BEFORE committing op #1.
    await assert.rejects(
      () => repo.applyDocumentPatchBatch({
        requestId: "req-conflict",
        commandId: "cmd-conflict",
        requestDigest: HASH_A,
        spaceId: ctx.space,
        channelId: ctx.channel,
        principal,
        operations: [
          {
            kind: "edit",
            messageId: "m-1",
            expectedEntityVersion: 1,
            editedAt: "2026-12-06T12:00:00.000Z",
            prepared: preparedMessage("Should never commit", HASH_B),
            recordBlockRevision: true,
            previousBody: "Alpha chunk.",
            nextBody: "Should never commit",
          },
          {
            kind: "recall",
            messageId: "m-2",
            expectedEntityVersion: 99,
            redactedContentHash: REDACTED_HASH,
            recordBlockRevision: true,
            previousBody: "Beta chunk.",
          },
        ],
      }),
      (err) => err instanceof MessageAuthorityError && err.code === "message_version_conflict",
    );

    const afterConflict = await client.query(
      "SELECT message_id, entity_version::int AS entity_version, edited_at, recalled_at FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id IN ('m-1','m-2') ORDER BY message_id",
      [ctx.space, ctx.channel],
    );
    assert.deepEqual(afterConflict.rows, [
      { message_id: "m-1", entity_version: 1, edited_at: null, recalled_at: null },
      { message_id: "m-2", entity_version: 1, edited_at: null, recalled_at: null },
    ]);

    // 2. Mid-transaction fault injection AFTER op #1 (`m-1`) has ALREADY written
    //    `data.messages`, `data.block_revisions`, `data.message_mutations`, and `data.outbox`.
    //    PostgreSQL MUST roll back ALL of op #1 when op #2 (`m-2`) throws.
    await client.query(`
      CREATE OR REPLACE FUNCTION fail_on_m2_update() RETURNS trigger AS $$
      BEGIN
        IF NEW.message_id = 'm-2' THEN
          RAISE EXCEPTION 'injected_mid_tx_failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER trg_fail_m2 BEFORE UPDATE ON data.messages
      FOR EACH ROW EXECUTE FUNCTION fail_on_m2_update();
    `);

    const m1Before = (await client.query(
      "SELECT payload_bundle_base64 FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id='m-1'",
      [ctx.space, ctx.channel],
    )).rows[0].payload_bundle_base64;

    await assert.rejects(
      () => repo.applyDocumentPatchBatch({
        requestId: "req-fault",
        commandId: "cmd-fault",
        requestDigest: HASH_B,
        spaceId: ctx.space,
        channelId: ctx.channel,
        principal,
        operations: [
          {
            kind: "edit",
            messageId: "m-1",
            expectedEntityVersion: 1,
            editedAt: "2026-12-06T12:01:00.000Z",
            prepared: preparedMessage("Partial write must roll back", HASH_B),
            recordBlockRevision: true,
            previousBody: "Alpha chunk.",
            nextBody: "Partial write must roll back",
          },
          {
            kind: "recall",
            messageId: "m-2",
            expectedEntityVersion: 1,
            redactedContentHash: REDACTED_HASH,
            recordBlockRevision: true,
            previousBody: "Beta chunk.",
          },
        ],
      }),
      /injected_mid_tx_failure/u,
    );

    const m1AfterFault = (await client.query(
      "SELECT entity_version::int AS entity_version, edited_at, payload_bundle_base64 FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id='m-1'",
      [ctx.space, ctx.channel],
    )).rows[0];
    assert.equal(m1AfterFault.entity_version, 1);
    assert.equal(m1AfterFault.edited_at, null);
    assert.equal(m1AfterFault.payload_bundle_base64, m1Before);

    const leakedRevs = Number((await client.query(
      "SELECT COUNT(*)::int AS cnt FROM data.block_revisions WHERE space_id=$1",
      [ctx.space],
    )).rows[0].cnt);
    const leakedMutations = Number((await client.query(
      "SELECT COUNT(*)::int AS cnt FROM data.message_mutations WHERE space_id=$1 AND channel_id=$2 AND entity_version > 1",
      [ctx.space, ctx.channel],
    )).rows[0].cnt);
    const leakedOutbox = Number((await client.query(
      "SELECT COUNT(*)::int AS cnt FROM data.outbox WHERE space_id=$1 AND outbox_id=$2",
      [ctx.space, `message:${ctx.space}:m-1:2`],
    )).rows[0].cnt);
    const revAfterFault = Number((await client.query(
      "SELECT COALESCE((SELECT content_revision FROM data.channel_content_counters WHERE space_id=$1 AND channel_id=$2), 0) AS rev",
      [ctx.space, ctx.channel],
    )).rows[0].rev);
    assert.equal(leakedRevs, 0);
    assert.equal(leakedMutations, 0);
    assert.equal(leakedOutbox, 0);
    assert.equal(revAfterFault, initialCounter);

    // Drop fault trigger and verify atomic 3-chunk merge + idempotency replay.
    await client.query("DROP TRIGGER trg_fail_m2 ON data.messages; DROP FUNCTION fail_on_m2_update();");

    const batchInput = {
      requestId: "req-merge",
      commandId: "cmd-merge-1",
      requestDigest: HASH_B,
      spaceId: ctx.space,
      channelId: ctx.channel,
      principal,
      operations: [
        {
          kind: "edit",
          messageId: "m-1",
          expectedEntityVersion: 1,
          editedAt: "2026-12-06T12:02:00.000Z",
          prepared: preparedMessage("Merged Alpha + Beta + Gamma.", HASH_B),
          recordBlockRevision: true,
          previousBody: "Alpha chunk.",
          nextBody: "Merged Alpha + Beta + Gamma.",
          wakeMentionScope: "",
        },
        {
          kind: "recall",
          messageId: "m-2",
          expectedEntityVersion: 1,
          redactedContentHash: REDACTED_HASH,
          recordBlockRevision: true,
          previousBody: "Beta chunk.",
        },
        {
          kind: "recall",
          messageId: "m-3",
          expectedEntityVersion: 1,
          redactedContentHash: REDACTED_HASH,
          recordBlockRevision: true,
          previousBody: "Gamma chunk.",
        },
      ],
    };
    const committed = await repo.applyDocumentPatchBatch(batchInput);
    assert.equal(committed.operations.length, 3);
    assert.equal(committed.contentRevision, initialCounter + 1);

    const edits = await client.query(
      "SELECT mutation_json FROM data.message_mutations WHERE space_id=$1 AND channel_id=$2 AND mutation_kind='edit'",
      [ctx.space, ctx.channel],
    );
    assert.deepEqual(edits.rows.map(({ mutation_json: edit }) => [edit.wakeMentionScope, edit.wakeBody]),
      [["", "Merged Alpha + Beta + Gamma."]]);
    const rowsAfterCommit = await client.query(
      "SELECT message_id, entity_version::int AS entity_version, edited_at IS NOT NULL AS edited, recalled_at IS NOT NULL AS recalled FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id IN ('m-1','m-2','m-3') ORDER BY message_id",
      [ctx.space, ctx.channel],
    );
    assert.deepEqual(rowsAfterCommit.rows, [
      { message_id: "m-1", entity_version: 2, edited: true, recalled: false },
      { message_id: "m-2", entity_version: 2, edited: false, recalled: true },
      { message_id: "m-3", entity_version: 2, edited: false, recalled: true },
    ]);

    // Idempotent retry returns the original receipt without double-mutating.
    const replayed = await repo.applyDocumentPatchBatch(batchInput);
    assert.equal(replayed.contentRevision, committed.contentRevision);
    assert.equal(replayed.operations.length, 3);

    // Reusing commandId with a different digest fails closed with 409 idempotency_conflict.
    await assert.rejects(
      () => repo.applyDocumentPatchBatch({ ...batchInput, requestDigest: HASH_A }),
      (err) => err instanceof MessageAuthorityError && err.code === "idempotency_conflict",
    );

    // 3. Multi-page `order=position` pagination with a mid-document `under:` reply visits
    //    every row in exact document order with zero gaps and zero 400 errors.
    await appendChunk(repo, { ...ctx, messageId: "m-under-1", body: "Under m-1 reply", underMessageId: "m-1" });
    const visitedIds = [];
    let beforePosition;
    let beforeMessageId;
    for (let pageIndex = 0; pageIndex < 5; pageIndex += 1) {
      const page = await repo.history({
        requestId: `req-page-${pageIndex}`,
        spaceId: ctx.space,
        channelId: ctx.channel,
        principal,
        order: "position",
        limit: 2,
        ...(beforePosition ? { beforePosition, beforeMessageId } : {}),
      });
      visitedIds.unshift(...page.messages.map((m) => m.messageId));
      if (!page.hasMore) break;
      const earliest = page.messages[0];
      beforePosition = earliest.position ?? defaultMessagePosition(earliest.sequence);
      beforeMessageId = earliest.messageId;
    }
    assert.deepEqual(visitedIds, ["m-1", "m-under-1", "m-2", "m-3", "m-4"]);
  } finally {
    await isolated.close();
  }
});
