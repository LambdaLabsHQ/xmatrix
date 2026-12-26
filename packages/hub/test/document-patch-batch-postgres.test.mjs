import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createAuthorityDatabase } from "@xmatrix/db";
import { integration } from "../../db/test/postgres-database.fixture.mjs";
import { messageMutationActor } from "../src/agent-run-channel-delegation.ts";
import { executeDocumentSessionChanges } from "../src/document-transactions.ts";
import {
  postgresMessageAppend,
  postgresMessageMutation,
} from "../src/postgres-message-authority.ts";
import {
  openDocumentChannelFixture,
  readProjectedFlow,
} from "./support/document-transactions-postgres.fixture.mjs";
import { commentClient } from "./support/document-comments-client.fixture.mjs";

// XMATRIX-HUB-J9/K6/G0: multi-block Flow edits with inline comments must batch
// candidate locks, revision checks, ledger/outbox/replay finalization, CRDT
// state load/save, cross-source reanchor, and comment anchor moves so round
// trips stay well below the 10s PG transaction_timeout.
integration(
  "XMATRIX-HUB-J9/K6/G0: multi-block document.transaction batches candidate locks, CRDT, comment moves, and finalization",
  async () => {
    const spaceId = "space-doc-batch";
    const channelId = "ch-doc-batch";
    const ctx = await openDocumentChannelFixture("doc_patch_batch", {
      spaceId,
      channelId,
      ownerId: "owner",
    });
    const { f, env, deps, ownerId, ownerAuth } = ctx;

    try {
      const ownerActor = await messageMutationActor(env, ownerAuth, channelId);
      assert.equal(ownerActor instanceof Response, false);

      const blockIds = ["blk-1", "blk-2", "blk-3", "blk-4"];
      for (let i = 0; i < blockIds.length; i += 1) {
        await postgresMessageAppend(
          env,
          channelId,
          {
            commandId: `seed-${i + 1}`,
            messageId: blockIds[i],
            channelId,
            principal: { kind: "user", id: ownerId },
            body: `Paragraph ${i + 1} has target_${i + 1} and anchor_${i + 1} text.`,
          },
          deps,
        );
      }

      const comment = await commentClient(env, channelId, ownerAuth);
      const commentIds = [];
      for (let i = 0; i < 3; i += 1) {
        const body = `Paragraph ${i + 1} has target_${i + 1} and anchor_${i + 1} text.`;
        const quote = `anchor_${i + 1}`;
        const charStart = body.indexOf(quote);
        const created = await comment(
          "",
          {
            startBlockId: blockIds[i],
            startCharOffset: charStart,
            endBlockId: blockIds[i],
            endCharOffset: charStart + quote.length,
            body: `Comment ${i + 1}`,
          },
          201,
        );
        commentIds.push(created.id);
      }

      const projected = await readProjectedFlow(env, channelId, ownerActor.principal);
      const token = projected.view.windowToken;
      assert.ok(token);

      const changes = blockIds.map((blockId, i) => {
        const chunk = projected.chunks.find((c) => c.chunkId === blockId);
        assert.ok(chunk);
        const needle = `target_${i + 1}`;
        const localStart = chunk.body.indexOf(needle);
        assert.ok(localStart >= 0);
        return {
          span: {
            source: { kind: "flow", channelId },
            expectedRevision: token.contentRevision,
            windowToken: token,
            from: chunk.start + localStart,
            to: chunk.start + localStart + needle.length,
            startBlockId: blockId,
            startCharOffset: localStart,
            endBlockId: blockId,
            endCharOffset: localStart + needle.length,
            expectedText: needle,
          },
          insertText: `updated_target_${i + 1}`,
        };
      });

      const recordedQueries = [];
      const observingDb = createAuthorityDatabase({
        connectionString: f.url.toString(),
        shardId: "shard-0",
        applicationName: "doc-patch-batch-test",
        statementTimeoutMs: 10_000,
        transactionTimeoutMs: 15_000,
        lockTimeoutMs: 5_000,
        observer: (obs) => {
          if (obs.operation === "document.transaction" && !obs.queryName.startsWith("database_phase_")) {
            recordedQueries.push(obs.queryName);
          }
        },
      });

      const opId = `op-batch-${randomUUID()}`;
      const result = await executeDocumentSessionChanges(env, {
        hostChannelId: channelId,
        authUser: ownerAuth,
        actor: ownerActor,
        opId,
        changes,
        authorityDatabase: observingDb,
      });

      assert.equal(result.ok, true);
      assert.equal(result.results.length, 1);
      assert.equal(result.results[0].updatedBlocks?.length, 4);

      // Verify batched SQL shapes replaced O(N) per-block and per-comment loops,
      // and revision lock (channels FOR UPDATE) precedes candidate locks (XMATRIX-HUB-KF).
      const countNamed = (name) => recordedQueries.filter((q) => q === name).length;
      assert.equal(countNamed("message_document_patch_revision_lock_v2"), 1);
      assert.equal(countNamed("message_mutation_candidates_lock_v1"), 2, "one batch lock for prepare + one for apply");
      assert.ok(
        recordedQueries.indexOf("message_document_patch_revision_lock_v2") < recordedQueries.indexOf("message_mutation_candidates_lock_v1"),
        `revision lock must precede message candidate lock: ${recordedQueries.join(", ")}`,
      );
      assert.equal(countNamed("message_create_event_sequence_normalize_batch_v1"), 1);
      assert.equal(countNamed("message_document_patch_finalize_v1"), 1);
      assert.equal(countNamed("document_crdt_lock_batch_v1"), 1);
      assert.equal(countNamed("document_crdt_save_batch_v1"), 1);
      assert.equal(countNamed("source_channel_spans_lock_v1"), 1, "cross-source scan runs once per channel, not per block");
      assert.equal(countNamed("document_flow_comment_move_batch_v1"), 1, "all 3 moved comment anchors update in one batch");
      assert.equal(countNamed("document_flow_comment_move_v1"), 0);
      assert.ok(
        recordedQueries.length <= 26,
        `expected <=26 queries for 4 edited blocks + 3 moved comments (was ~58+), got ${recordedQueries.length}: ${recordedQueries.join(", ")}`,
      );

      // Verify all 4 edits and all 3 shifted inline comment anchors persisted accurately.
      const after = await readProjectedFlow(env, channelId, ownerActor.principal);
      for (let i = 0; i < blockIds.length; i += 1) {
        const chunk = after.chunks.find((c) => c.chunkId === blockIds[i]);
        assert.equal(chunk?.body, `Paragraph ${i + 1} has updated_target_${i + 1} and anchor_${i + 1} text.`);
      }
      const listed = await comment("");
      for (let i = 0; i < 3; i += 1) {
        const expectedBody = `Paragraph ${i + 1} has updated_target_${i + 1} and anchor_${i + 1} text.`;
        const expectedQuote = `anchor_${i + 1}`;
        const expectedStart = expectedBody.indexOf(expectedQuote);
        const found = listed.find((c) => c.id === commentIds[i]);
        assert.ok(found, `comment ${commentIds[i]} must survive batched reanchor`);
        assert.equal(found.startCharOffset, expectedStart);
        assert.equal(found.endCharOffset, expectedStart + expectedQuote.length);
        assert.equal(found.quote, expectedQuote);
      }

      // XMATRIX-HUB-KF: concurrent document.transaction vs message.edit (and two
      // concurrent document.transactions on distinct blocks) must serialize cleanly
      // on data.channels FOR UPDATE without 40P01 lock-upgrade deadlocks.
      const concurrentDb = createAuthorityDatabase({
        connectionString: f.url.toString(),
        shardId: "shard-0",
        applicationName: "doc-patch-concurrent-test",
        statementTimeoutMs: 10_000,
        transactionTimeoutMs: 15_000,
        lockTimeoutMs: 5_000,
      });
      const currentFlow = await readProjectedFlow(env, channelId, ownerActor.principal);
      const c1 = currentFlow.chunks.find((c) => c.chunkId === "blk-1");
      const c2 = currentFlow.chunks.find((c) => c.chunkId === "blk-2");
      assert.ok(c1 && c2 && currentFlow.view.windowToken);
      const revToken = currentFlow.view.windowToken;
      const runDocTx = (blockId, chunk, insertText) => executeDocumentSessionChanges(env, {
        hostChannelId: channelId,
        authUser: ownerAuth,
        actor: ownerActor,
        opId: `op-race-${blockId}-${randomUUID()}`,
        authorityDatabase: concurrentDb,
        changes: [{
          span: {
            source: { kind: "flow", channelId },
            expectedRevision: revToken.contentRevision,
            windowToken: revToken,
            from: chunk.start,
            to: chunk.start + 9,
            startBlockId: blockId,
            startCharOffset: 0,
            endBlockId: blockId,
            endCharOffset: 9,
            expectedText: "Paragraph",
          },
          insertText,
        }],
      });
      const [docTxOutcome, editOutcome, docTx2Outcome] = await Promise.allSettled([
        runDocTx("blk-1", c1, "Section"),
        postgresMessageMutation(
          env,
          "edit-message",
          {
            commandId: `cmd-race-edit-${randomUUID()}`,
            channelId,
            messageId: "blk-1",
            principal: ownerActor.principal,
            body: `${c1.body} (concurrent edit)`,
            expectedEntityVersion: c1.entityVersion,
          },
          { ...deps, database: concurrentDb },
        ),
        runDocTx("blk-2", c2, "Clause"),
      ]);
      const outcomes = [docTxOutcome, editOutcome, docTx2Outcome];
      assert.ok(outcomes.some((o) => o.status === "fulfilled"), "at least one concurrent writer must commit");
      for (const o of outcomes) {
        if (o.status === "rejected") {
          assert.notEqual(o.reason?.code, "40P01", `unexpected deadlock: ${o.reason}`);
        }
      }
    } finally {
      await f.close();
    }
  },
);
