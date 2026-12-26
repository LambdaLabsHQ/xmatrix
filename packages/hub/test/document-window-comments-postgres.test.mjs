import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  formatInlineCommentBlock,
} from "@xmatrix/protocol";
const protocol = {
  formatInlineCommentBlock,
};
import { lockFlowCommentAnchorsInTx } from "@xmatrix/db";
import { integration } from "../../db/test/postgres-database.fixture.mjs";
import { messageMutationActor } from "../src/agent-run-channel-delegation.ts";
import { projectChannelDocumentComments } from "../src/channel-document-adapter.ts";
import {
  projectHistoryPayloadWindow,
  readDocumentCommentEnds,
  readSelectionHistory,
} from "../src/channel-document-window.ts";
import { channelMessageCommand } from "../src/channel-messages.ts";
import {
  executeUnifiedDocumentPatch,
  executeUnifiedDocumentTransaction,
  undoUnifiedDocumentTransaction,
} from "../src/document-transactions.ts";
import { postgresMessageAppend, postgresMessageHistory } from "../src/postgres-message-authority.ts";
import {
  openDocumentChannelFixture,
  readProjectedFlow,
} from "./support/document-transactions-postgres.fixture.mjs";
import { commentClient } from "./support/document-comments-client.fixture.mjs";

integration(
  "historic >200-block document windows support reverse endpoints, CLI patches, offscreen bulk comments, and guarded comment deletion",
  async () => {
    const spaceId = "space-doc-win";
    const channelId = "ch-doc-win";
    const ctx = await openDocumentChannelFixture("doc_window_comments", {
      spaceId,
      channelId,
      ownerId: "owner",
    });
    const { f, env, placement, deps, ownerId, ownerAuth } = ctx;

    try {

      const ownerActor = await messageMutationActor(env, ownerAuth, channelId);
      assert.equal(ownerActor instanceof Response, false);
      const byOwner = { hostChannelId: channelId, authUser: ownerAuth, actor: ownerActor };

      await postgresMessageAppend(
        env,
        channelId,
        {
          commandId: "seed-1",
          messageId: "m-alpha",
          channelId,
          principal: { kind: "user", id: ownerId },
          body: "Alpha UNIFIED\n\nTrailing paragraph",
        },
        deps,
      );

      // Place an identical paragraph on both sides of a physical page boundary.
      // Use the real payload so history decodes every copy through the product codec.
      await f.run(
        `INSERT INTO data.messages
        SELECT (jsonb_populate_record(seed, jsonb_build_object(
          'message_id', 'copy-' || g, 'timeline_sequence', g, 'position', lpad(g::text, 19, '0'),
          'search_rank_sequence', g + 1000, 'payload_ref', 'copy-' || g
        ))).* FROM data.messages seed CROSS JOIN generate_series(10, 426) g
        WHERE seed.space_id=$1 AND seed.channel_id=$2 AND seed.message_id=$3`,
        [spaceId, channelId, "m-alpha"],
      );
      const historyInput = { channelId, principal: ownerActor.principal, order: "position", limit: 200 };
      const latest = await readProjectedFlow(env, channelId, ownerActor.principal);
      assert.equal(latest.view.blocks.length, 200);
      assert.ok(!latest.view.blocks.some((b) => b.blockId === "copy-11"));
      const readBetween = async (a, b) =>
        projectHistoryPayloadWindow(channelId, await readSelectionHistory(env, { ...historyInput, documentEndpoints: [a, b] }));
      const reverse = await readBetween("copy-219", "copy-11");
      assert.equal(reverse.view.windowToken.lastBlockId, "copy-219");
      assert.ok(reverse.view.blocks.some((b) => b.blockId === "copy-11"));
      assert.deepEqual(reverse.view, (await readBetween("copy-11", "copy-219")).view);
      await assert.rejects(readBetween("unknown-id", "copy-219"), (e) => e.code === "window_mismatch");
      const oldTarget = reverse.view.blocks.find((b) => b.blockId === "copy-11");
      const from = oldTarget.start;
      const oldRequest = {
        opId: randomUUID(),
        insertText: "OLD",
        spans: [
          {
            source: { kind: "flow", channelId },
            expectedRevision: reverse.view.contentRevision,
            windowToken: reverse.view.windowToken,
            from,
            to: from + 3,
            expectedText: reverse.view.text.slice(from, from + 3),
          },
        ],
      };
      const oldChange = await executeUnifiedDocumentTransaction(env, { ...byOwner, request: oldRequest });
      assert.equal((await readProjectedFlow(env, channelId, ownerActor.principal)).view.text, latest.view.text);
      const changed = await readBetween("copy-219", "copy-11");
      assert.equal(changed.view.text, reverse.view.text.slice(0, from) + "OLD" + reverse.view.text.slice(from + 3));
      await undoUnifiedDocumentTransaction(env, { ...byOwner, request: { opId: randomUUID(), undo: oldChange.undo } });
      assert.equal((await readBetween("copy-219", "copy-11")).view.text, reverse.view.text);

      // Exercise the same quote through the CLI patch adapter. Repeating
      // the original operation against the updated read must return the first
      // receipt without matching a second occurrence or losing the undo group.
      const readPatchSnapshot = async () => {
        const history = await readSelectionHistory(env, {
          ...historyInput,
          documentEndpoints: ["copy-219", "copy-11"],
        });
        return {
          window: projectHistoryPayloadWindow(channelId, history),
          hasOlder: history.hasMore,
          rawMessages: history.messages,
        };
      };
      const beforePatch = await readPatchSnapshot();
      const opId = randomUUID();
      const patch = async (snapshot, text) =>
        executeUnifiedDocumentPatch(env, {
          ...byOwner,
          opId,
          patch: {
            snapshot,
            request: {
              mode: "replace_range",
              text,
              range: {
                windowToken: beforePatch.window.view.windowToken,
                anchor: { docOffset: from + 3 },
                focus: { docOffset: from },
              },
            },
          },
        });
      const receipt = await patch(beforePatch, "CLI");
      assert.equal(receipt.mutatedChunks, 1);
      assert.equal(receipt.appliedStart, from);
      const afterPatch = await readPatchSnapshot();
      assert.equal(afterPatch.window.view.text.slice(from, from + 3), "CLI");
      // The wire receipt excludes undefined optional sender fields.
      assert.deepEqual(await patch(afterPatch, "CLI"), JSON.parse(JSON.stringify(receipt)));
      await assert.rejects(patch(afterPatch, "changed"), (err) => err.code === "idempotency_conflict");
      await undoUnifiedDocumentTransaction(env, { ...byOwner, request: { opId: randomUUID(), undo: receipt.undo } });
      assert.equal((await readPatchSnapshot()).window.view.text, beforePatch.window.view.text);

      // Both endpoints are outside the latest 200 paragraphs. A reply must
      // follow the stored endpoints even if all copies contain identical text.
      const historicId = randomUUID();
      const historicEnd = reverse.view.blocks.find((b) => b.blockId === "copy-219").start + 2;
      const threadBody = {
        charStart: 0,
        charEnd: oldTarget.end - from,
        endChunkId: "copy-219",
        endCharOffset: 2,
        quote: reverse.view.text.slice(from, historicEnd).slice(0, 200),
        authorLabel: "Owner",
        authorKind: "user",
        createdAt: new Date().toISOString(),
        body: "An earlier passage",
        replies: [],
        status: "open",
      };
      const save = (expectedAnnotationVersion, payload) =>
        channelMessageCommand(env, channelId, "document-comment-annotation", {
          commandId: randomUUID(),
          channelId,
          messageId: "copy-11",
          annotationId: historicId,
          principal: ownerActor.principal,
          authorLabel: "Owner",
          expectedAnnotationVersion,
          payload,
        });
      await save(0, threadBody);
      const lookup = (id) => readDocumentCommentEnds(env, channelId, ownerActor.principal, id);
      await assert.rejects(lookup(randomUUID()), (e) => e.code === "comment_not_found");
      const ends = await lookup(historicId);
      assert.deepEqual(ends, ["copy-11", "copy-219"]);
      const reply = {
        id: randomUUID(),
        authorLabel: "Owner",
        authorKind: "user",
        createdAt: new Date().toISOString(),
        body: "A reply",
      };
      await save(1, { ...threadBody, replies: [reply] });
      await assert.rejects(save(1, { ...threadBody, status: "resolved" }), (e) => e.code === "revision_conflict");
      const earlier = projectChannelDocumentComments(await readBetween(...ends)).find((c) => c.id === historicId);
      assert.deepEqual([earlier.docStart, earlier.docEnd], [from, historicEnd]);
      assert.deepEqual(earlier.replies, [reply]);

      const update = await commentClient(env, channelId, ownerAuth);
      // Reloading from the tail must not hide a native discussion in an earlier window.
      const archivedThread = await update(
        "",
        {
          startBlockId: "copy-11",
          startCharOffset: 0,
          endBlockId: "copy-11",
          endCharOffset: 1,
          body: "Outside tail",
        },
        201,
      );
      // Same microsecond, more threads than one read or lock batch, with the real thread last.
      await f.run(
        `INSERT INTO data.document_comments
        (space_id, comment_id, channel_id, anchor_block_id, end_block_id, payload_json, author_user_id, author_label,
          version, created_at, updated_at)
        SELECT space_id, 'bulk-' || i, channel_id, anchor_block_id, end_block_id, payload_json, author_user_id, author_label,
          version, created_at - interval '1 microsecond', updated_at
        FROM data.document_comments CROSS JOIN generate_series(1,500) AS i WHERE space_id=$1 AND comment_id=$2`,
        [spaceId, archivedThread.id],
      );
      const allThreads = await update("");
      assert.equal(new Set(allThreads.filter((c) => c.id.startsWith("bulk-")).map((c) => c.id)).size, 500);
      const locked = await f.session.transaction(
        { requestId: randomUUID(), operation: "document.comment.lock", placement },
        (tx) => lockFlowCommentAnchorsInTx(tx, { spaceId, channelId, blockIds: ["copy-11"] }),
      );
      assert.equal(locked.length, 501);
      await f.run("DELETE FROM data.document_comments WHERE space_id=$1 AND channel_id=$2 AND comment_id LIKE 'bulk-%'", [
        spaceId,
        channelId,
      ]);
      const offscreen = allThreads.find((c) => c.id === archivedThread.id);
      assert.equal(offscreen.outsideWindow, true);
      assert.deepEqual(
        [offscreen.startBlockId, offscreen.startCharOffset, offscreen.endBlockId, offscreen.endCharOffset],
        ["copy-11", 0, "copy-11", 1],
      );
      const posted = await update(archivedThread.id, { action: "reply", body: "From history" });
      assert.equal(posted.replies[0].body, "From history");
      await update(archivedThread.id, { action: "delete", source: "annotation", version: posted.version });
      await update(randomUUID(), { action: "resolve" }, 404);
      await update(historicId, { action: "reply", body: "Second" });
      const third = await update(historicId, { action: "reply", body: "Third" });
      assert.deepEqual(
        third.replies.map((r) => r.body),
        ["A reply", "Second", "Third"],
      );
      for (const [action, status] of [
        ["resolve", "resolved"],
        ["reopen", "open"],
        ["resolve", "resolved"],
      ]) {
        const updated = await update(historicId, { action });
        assert.equal(updated.status, status);
        assert.equal(updated.replies.length, 3);
      }

      // A stale delete must preserve intervening replies. Removing the annotation
      // must leave both its host and the passage at the far end intact.
      const passageBeforeDelete = (await readBetween(...ends)).view.text;
      const annotationDelete = { action: "delete", source: "annotation", version: 7 };
      await update(historicId, { ...annotationDelete, version: 6 }, 409);
      assert.deepEqual(await lookup(historicId), ends);
      await update(historicId, annotationDelete);
      await assert.rejects(lookup(historicId), (e) => e.code === "comment_not_found");
      assert.equal((await readBetween(...ends)).view.text, passageBeforeDelete);

      // The client cannot substitute the host, omit a reply or delete stale content.
      const commentId = randomUUID();
      const replyId = randomUUID();
      const appendCommentBlock = (messageId, body, placementArg) =>
        postgresMessageAppend(
          env,
          channelId,
          {
            commandId: randomUUID(),
            messageId,
            channelId,
            principal: ownerActor.principal,
            body,
            ...placementArg,
          },
          deps,
        );
      await appendCommentBlock(
        commentId,
        protocol.formatInlineCommentBlock({
          targetMessageId: "copy-11",
          quote: "copy",
          content: "Remove this comment",
        }),
        { underMessageId: "copy-11" },
      );
      await appendCommentBlock(replyId, "And this reply", { afterMessageId: commentId });
      const remove = (...entries) => ({ action: "delete", source: "message", entries });
      const rootEntry = { id: commentId, version: 1 };
      const replyEntry = { id: replyId, version: 1 };
      await update(commentId, remove(rootEntry), 409);
      await update(commentId, remove(rootEntry, { id: "copy-11", version: 1 }), 409);
      await update(commentId, remove(rootEntry, { ...replyEntry, version: 2 }), 409);
      const readBlock = async (messageId) =>
        (
          await postgresMessageHistory(env, {
            channelId,
            principal: ownerActor.principal,
            messageId,
          })
        ).messages[0];
      assert.equal((await readBlock(replyId)).body, "And this reply");
      const hostBefore = await readBlock("copy-11");
      await update(commentId, remove(rootEntry, replyEntry));
      assert.ok((await readBlock(commentId)).recalledAt);
      assert.ok((await readBlock(replyId)).recalledAt);
      assert.equal((await readBlock("copy-11")).body, hostBefore.body);
    } finally {
      await f.close();
    }
  },
);
