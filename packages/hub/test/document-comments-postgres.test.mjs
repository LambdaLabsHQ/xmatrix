import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PostgresContentRepository, PostgresPageRepository } from "@xmatrix/db";
import { integration } from "../../db/test/postgres-database.fixture.mjs";
import { messageMutationActor } from "../src/agent-run-channel-delegation.ts";
import { projectChannelDocumentComments } from "../src/channel-document-adapter.ts";
import * as commentsStore from "../src/channel-document-comments-store.ts";
import { readDocumentCommentEnds } from "../src/channel-document-window.ts";
import { channelMessageCommand } from "../src/channel-messages.ts";
import {
  DocumentTransactionHttpError,
  executeUnifiedDocumentPatch,
  executeUnifiedDocumentTransaction,
  executeDocumentSessionChanges,
  undoUnifiedDocumentTransaction,
} from "../src/document-transactions.ts";
import { postgresMessageAppend, postgresMessageHistory, postgresMessageOutline } from "../src/postgres-message-authority.ts";
import {
  appendOwnerBlock,
  openDocumentChannelFixture,
  readProjectedFlow,
  seedExtraChannel,
} from "./support/document-transactions-postgres.fixture.mjs";
import { commentClient } from "./support/document-comments-client.fixture.mjs";

integration(
  "split-fence outlines, native and legacy inline comments, cross-block migration, and cross-source restricted discussions enforce authority",
  async () => {
    const spaceId = "space-doc-cmt";
    const otherChannel = "ch-other";
    const fenceChannel = "ch-fence";
    const ctx = await openDocumentChannelFixture("doc_comments_pg", {
      spaceId,
      channelId: otherChannel,
      ownerId: "owner",
      viewerId: "viewer-page",
    });
    const { f, env, deps, ownerId, ownerAuth, viewerAuth } = ctx;

    try {
      await seedExtraChannel(f, { spaceId, channelId: fenceChannel, name: "Fence" });

      // Cross-row Markdown code-fence state in postgresMessageOutline ignores headings inside split fences.
      await postgresMessageAppend(
        env,
        fenceChannel,
        {
          commandId: "f-1",
          messageId: "f1",
          channelId: fenceChannel,
          principal: { kind: "user", id: ownerId },
          body: "Opening code block without hash:\n```md",
        },
        deps,
      );
      await postgresMessageAppend(
        env,
        fenceChannel,
        {
          commandId: "f-2",
          messageId: "f2",
          channelId: fenceChannel,
          principal: { kind: "user", id: ownerId },
          body: "# Fake Heading Inside Split Fence",
        },
        deps,
      );
      await postgresMessageAppend(
        env,
        fenceChannel,
        {
          commandId: "f-3",
          messageId: "f3",
          channelId: fenceChannel,
          principal: { kind: "user", id: ownerId },
          body: "```\n## Real Heading After Closing Fence",
        },
        deps,
      );
      const outline = await postgresMessageOutline(env, {
        channelId: fenceChannel,
        principal: { kind: "user", id: ownerId },
      });
      assert.deepEqual(
        outline.entries.map((e) => [e.level, e.title]),
        [[2, "Real Heading After Closing Fence"]],
      );

      // Both the crossing thread and a thread on the surviving suffix must
      // follow the text even when the second carrier is removed altogether.
      const actor = await messageMutationActor(env, ownerAuth, fenceChannel);
      const channel = { hostChannelId: fenceChannel, authUser: ownerAuth, actor };
      const readComments = async () => readProjectedFlow(env, fenceChannel, actor.principal);
      for (const [messageId, body] of [
        ["f4", "Keep Alpha"],
        ["f5", "Review suffix"],
      ]) {
        await postgresMessageAppend(
          env,
          fenceChannel,
          {
            commandId: randomUUID(),
            messageId,
            body,
            channelId: fenceChannel,
            principal: actor.principal,
          },
          deps,
        );
      }
      const native = await commentClient(env, fenceChannel, ownerAuth);
      const nativeBase = {
        startBlockId: "f5",
        startCharOffset: 7,
        endBlockId: "f5",
        endCharOffset: 13,
        body: "Review",
        quote: "suffix",
      };
      const countRows = () => f.run(`SELECT count(*) AS n FROM data.messages WHERE channel_id=$1`, [fenceChannel]);
      const n = await countRows();
      await native("", { ...nativeBase, quote: "wrong!" }, 409);
      const legacyCreate = { targetMessageId: "f5", quote: "suffix", body: "Older client" };
      const createKey = randomUUID();
      const oldClient = await native.inline("", legacyCreate, 201, createKey);
      const threadId = oldClient.comment.messageId;
      assert.equal((await native.inline("", legacyCreate, 201, createKey)).comment.messageId, threadId);
      await native.inline("", { ...legacyCreate, body: "Different" }, 409, createKey);
      assert.ok((await native("")).some((c) => c.id === threadId && c.body === "Older client"));
      await native(threadId, { action: "delete", source: "annotation", version: 1 });
      const web = await native("", nativeBase, 201);
      const replyKey = randomUUID();
      const postReply = () => native.inline("/" + web.id + "/replies", { body: "From CLI" }, 201, replyKey);
      const cliReceipt = await postReply();
      assert.ok(cliReceipt.reply.messageId);
      assert.equal((await postReply()).reply.messageId, cliReceipt.reply.messageId);
      const resolution = await native.inline("/" + web.id, { status: "resolved", note: "Done" }, 200, randomUUID(), "PATCH");
      assert.equal(resolution.comment.status, "resolved");
      assert.deepEqual(
        resolution.comment.replies.map((item) => item.body),
        ["From CLI", "Done"],
      );
      await native.inline("/" + web.id, { status: "open" }, 200, randomUUID(), "PATCH");
      await native.inline("/" + web.id + "/crystallize", { to: "absent:99" }, 409);
      const reopened = (await native("")).find((c) => c.id === web.id);
      assert.equal(reopened.status, "open");
      assert.deepEqual(reopened.replies.map(r => r.authorUserId), [ownerId, ownerId]);
      await native(web.id, { action: "delete", source: "annotation", version: reopened.version });
      const root = await native("", nativeBase, 201);
      assert.equal(root.version, 1);
      const viewer = await commentClient(env, fenceChannel, viewerAuth);
      await viewer(root.id, { action: "reply", body: "Second", authorUserId: ownerId });
      await native(root.id, { action: "resolving" });
      const pending = (await native("")).find((c) => c.id === root.id);
      assert.equal(pending.status, "resolving");
      assert.equal(pending.version, 3);
      assert.equal(pending.replies[0].body, "Second");
      assert.equal(pending.authorUserId, ownerId);
      assert.equal(pending.replies[0].authorUserId, viewerAuth.id);
      await native(root.id, { action: "resolve" });
      assert.ok(!(await native("")).some((c) => c.id === root.id));
      await native(root.id, { action: "reopen" });
      await native(root.id, { action: "delete", source: "annotation", version: 1 }, 409);
      assert.deepEqual(await countRows(), n);
      assert.deepEqual(await f.run("SELECT annotation_id FROM data.message_annotations WHERE annotation_id=$1", [root.id]), []);
      const originalQuote = "Alpha\n\nReview";
      const cross = randomUUID();
      const suffix = randomUUID();
      for (const [messageId, annotationId, range] of [
        ["f4", cross, { charStart: 5, charEnd: 10, endChunkId: "f5", endCharOffset: 6, quote: originalQuote }],
        ["f5", suffix, { charStart: 7, charEnd: 13, quote: "suffix" }],
      ]) {
        await channelMessageCommand(env, fenceChannel, "document-comment-annotation", {
          commandId: randomUUID(),
          channelId: fenceChannel,
          messageId,
          annotationId,
          principal: actor.principal,
          authorLabel: "Owner",
          payload: {
            ...range,
            authorLabel: "Owner",
            authorKind: "user",
            createdAt: new Date().toISOString(),
            body: "Thread",
            replies: [],
            status: "open",
          },
        });
      }
      const before = await readComments();
      const offset = before.view.text.lastIndexOf(originalQuote);
      assert.ok(offset > 0);
      const checkThreads = (window, quote) => {
        const threads = projectChannelDocumentComments(window);
        assert.equal(threads.length, 2);
        for (const [id, expected] of [
          [cross, quote],
          [suffix, "suffix"],
        ]) {
          const thread = threads.find((c) => c.id === id);
          assert.equal(thread.quote, expected);
          assert.equal(thread.body, "Thread");
          assert.equal(window.view.text.slice(thread.docStart, thread.docEnd), expected);
        }
      };
      checkThreads(before, originalQuote);
      const mergeRange = () =>
        executeUnifiedDocumentTransaction(env, {
          ...channel,
          request: {
            opId: randomUUID(),
            insertText: "new words",
            spans: [
              {
                source: { kind: "flow", channelId: fenceChannel },
                from: offset,
                to: offset + originalQuote.length,
                expectedText: originalQuote,
                expectedRevision: before.view.contentRevision,
                windowToken: before.view.windowToken,
              },
            ],
          },
        });
      // Simulate a concurrent annotation write after the snapshot. The
      // failed move must roll back the text and the preceding thread move.
      const bumpSuffix = (delta) =>
        f.run(
          `UPDATE data.message_annotations SET version = version + $3
        WHERE space_id = $1 AND annotation_id = $2`,
          [spaceId, suffix, delta],
        );
      await bumpSuffix(1);
      await assert.rejects(mergeRange(), (err) => err.code === "revision_conflict");
      const refused = await readComments();
      assert.equal(refused.view.contentRevision, before.view.contentRevision);
      assert.equal(refused.view.text, before.view.text);
      checkThreads(refused, originalQuote);
      await bumpSuffix(-1);
      const merge = await mergeRange();
      const committedBlock = merge.results[0].updatedBlocks.find((b) => b.blockId === "f4");
      assert.equal(committedBlock.message.annotations.find((a) => a.id === suffix).target.messageId, "f4");
      assert.equal(committedBlock.message.annotations.find((a) => a.id === cross).payload.endChunkId, undefined);
      checkThreads(await readComments(), "new words");
      const moved = (await native("")).find((c) => c.id === root.id);
      assert.equal(moved.startBlockId, "f4");
      assert.equal(moved.quote, "suffix");
      assert.equal(moved.version, 6);
      assert.deepEqual(await readDocumentCommentEnds(env, fenceChannel, actor.principal, suffix), ["f4", "f4"]);
      await assert.rejects(
        readDocumentCommentEnds(env, otherChannel, actor.principal, suffix),
        (e) => e.code === "comment_not_found",
      );
      const rows = await f.run(
        `SELECT annotation_id, message_id, payload_json FROM data.message_annotations
        WHERE space_id = $1 AND channel_id = $2 AND annotation_id IN ($3, $4)`,
        [spaceId, fenceChannel, cross, suffix],
      );
      assert.deepEqual(
        rows.map((row) => row.message_id),
        ["f4", "f4"],
      );
      assert.equal(rows.find((row) => row.annotation_id === cross).payload_json.quote, "new words");
      const undo = await undoUnifiedDocumentTransaction(env, {
        ...channel,
        request: { opId: randomUUID(), undo: merge.undo },
      });
      checkThreads(await readComments(), originalQuote);
      const restored = (await native("")).find((c) => c.id === root.id);
      assert.equal((await readComments()).view.text.slice(restored.docStart, restored.docEnd), "suffix");
      await native(root.id, { action: "delete", source: "annotation", version: restored.version });
      assert.ok(!(await native("")).some((c) => c.id === root.id));
      await undoUnifiedDocumentTransaction(env, { ...channel, request: { opId: randomUUID(), undo: undo.undo } });
      const afterRedo = await readComments();
      checkThreads(afterRedo, "new words");
      const cleared = await executeUnifiedDocumentTransaction(env, {
        ...channel,
        request: {
          opId: randomUUID(),
          insertText: "",
          spans: [
            {
              source: { kind: "flow", channelId: fenceChannel },
              from: 0,
              to: afterRedo.view.totalChars,
              expectedText: afterRedo.view.text,
              expectedRevision: afterRedo.view.contentRevision,
              windowToken: afterRedo.view.windowToken,
            },
          ],
        },
      });
      assert.equal(projectChannelDocumentComments(await readComments()).length, 0);
      await undoUnifiedDocumentTransaction(env, { ...channel, request: { opId: randomUUID(), undo: cleared.undo } });
      checkThreads(await readComments(), "new words");

      // Phase 2 real-PG checks:
      // 1) Unified document storage mirrors live blocks & content revision into data.channel_documents + data.channel_document_blocks.
      const docHeadRows = await f.run(
        `SELECT content_revision FROM data.channel_documents WHERE space_id = $1 AND channel_id = $2`,
        [spaceId, fenceChannel],
      );
      assert.equal(docHeadRows.length, 1);
      assert.ok(Number(docHeadRows[0].content_revision) >= 1);
      const docBlockRows = await f.run(
        `SELECT block_id, body, archived_at FROM data.channel_document_blocks
         WHERE space_id = $1 AND channel_id = $2 ORDER BY block_id`,
        [spaceId, fenceChannel],
      );
      assert.ok(docBlockRows.some((row) => row.archived_at === null && row.body.includes("new words")));

      // 2) Cross-source (Flow <-> Restricted Memory Page) comments enforce dual-reader permissions
      //    and never leak restricted Page text into data.messages.annotations_json.
      const pageRepo = new PostgresPageRepository(f.session);
      const initialPrefix = "# Secret Design\n\n|A|B|\n|---|---|\n|x|y|\n\n";
      const revisedPrefix = "# Secret Design\n\n| A | B |\n| --- | --- |\n| x | y |\n\nMore ";
      const secretPage = await pageRepo.create({
        requestId: randomUUID(),
        spaceId,
        principal: { kind: "user", id: ownerId, label: "Owner" },
        title: "Secret Design",
        body: initialPrefix + "ConfidentialBravo",
        accessMode: "restricted",
      });
      const crossChannel = `cross-${randomUUID().slice(0, 8)}`;
      const outsiderAuth = viewerAuth;
      await seedExtraChannel(f, { spaceId, channelId: crossChannel, name: "Cross Comment" });
      const c1Body = `FlowAlpha page:${secretPage.page.pageId}`;
      await appendOwnerBlock(ctx, crossChannel, "xc-1", c1Body);
      const crossWin = await readProjectedFlow(env, crossChannel, { kind: "user", id: ownerId });
      const ownerCrossActor = await messageMutationActor(env, ownerAuth, crossChannel);
      const outsiderCrossActor = await messageMutationActor(env, outsiderAuth, crossChannel);
      const tokenStart = c1Body.indexOf(`page:${secretPage.page.pageId}`);
      const createdCross = await commentsStore.createCrossSourceDocumentComment(env, {
        channelId: crossChannel,
        authUser: ownerAuth,
        actor: ownerCrossActor,
        authorLabel: "Owner",
        window: crossWin,
        request: {
          body: "Review secret alignment",
          windowToken: crossWin.view.windowToken,
          sourceSpans: [
            {
              source: { kind: "flow", channelId: crossChannel },
              expectedRevision: crossWin.view.contentRevision,
              startBlockId: "xc-1",
              startCharOffset: 0,
              endBlockId: "xc-1",
              endCharOffset: 9,
              quote: "FlowAlpha",
            },
            {
              source: { kind: "page", spaceId, pageId: secretPage.page.pageId },
              expectedRevision: secretPage.page.headRevision,
              startCharOffset: initialPrefix.length,
              endCharOffset: initialPrefix.length + "ConfidentialBravo".length,
              quote: "ConfidentialBravo",
              placement: { blockId: "xc-1", tokenStart },
            },
          ],
        },
      });
      assert.equal(createdCross.crossSource, true);
      assert.equal(createdCross.sourceSpans?.length, 2);

      const pageKey = { spaceId, principal: { kind: "user", id: ownerId, label: "Owner" }, pageId: secretPage.page.pageId };
      const revised = await pageRepo.edit({ ...pageKey, requestId: randomUUID(), baseRevision: secretPage.page.headRevision,
        body: revisedPrefix + "ConfidentialBravo" });
      await channelMessageCommand(env, crossChannel, "edit-message", {
        commandId: randomUUID(), messageId: "xc-1", channelId: crossChannel, body: "New " + c1Body, baseBody: c1Body,
        principal: ownerCrossActor.principal, skipYjsSync: true,
      });

      // Owner sees the cross-source comment and can reply; outsider (Channel reader without Page access) sees 0 comments & gets 404!
      const ownerVisible = await commentsStore.listAuthorizedCrossSourceDocumentComments(env, {
        channelId: crossChannel,
        authUser: ownerAuth,
        window: crossWin,
      });
      assert.equal(ownerVisible.length, 1);
      const [flowAfter, pageAfter] = ownerVisible[0].sourceSpans;
      assert.equal(flowAfter.startCharOffset, 4);
      assert.equal(pageAfter.expectedRevision, revised.page.headRevision);
      assert.equal(pageAfter.startCharOffset, revisedPrefix.length);
      assert.equal(pageAfter.quote, "ConfidentialBravo");
      assert.equal(pageAfter.placement.tokenStart, tokenStart + 4);
      assert.equal(pageAfter.passage.relative.epoch, createdCross.sourceSpans[1].passage.relative.epoch);
      const outsiderVisible = await commentsStore.listAuthorizedCrossSourceDocumentComments(env, {
        channelId: crossChannel,
        authUser: outsiderAuth,
        window: crossWin,
      });
      assert.equal(outsiderVisible.length, 0);
      await assert.rejects(
        commentsStore.updateCrossSourceDocumentComment(env, {
          channelId: crossChannel,
          commentId: createdCross.id,
          authUser: outsiderAuth,
          actor: outsiderCrossActor,
          authorLabel: "Outsider",
          window: crossWin,
          update: { action: "reply", body: "Snooping" },
        }),
        (err) => err instanceof DocumentTransactionHttpError && err.status === 404,
      );
      const ownerReplied = await commentsStore.updateCrossSourceDocumentComment(env, {
        channelId: crossChannel,
        commentId: createdCross.id,
        authUser: ownerAuth,
        actor: ownerCrossActor,
        authorLabel: "Owner",
        window: crossWin,
        update: { action: "reply", body: "Aligned" },
      });
      assert.equal(ownerReplied?.replies.length, 1);
      const removeCross = await commentClient(env, crossChannel, ownerAuth);
      const content = new PostgresContentRepository(f.session, "shard-0");
      const intentId = randomUUID();
      const hash = "ab".repeat(32);
      const upload = {
        attachmentId: randomUUID(),
        intentId,
        contentHash: hash,
        encodedBytes: 3,
        mimeType: "text/plain",
        name: "test.txt",
      };
      await content.createIntent({
        requestId: intentId,
        commandId: randomUUID(),
        intentId,
        scopeId: "space:" + spaceId,
        contentHash: hash,
        encodedBytes: 3,
        principal: actor.principal,
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      });
      env.RELAY_PAYLOAD_BUCKET = {
        async head() {
          return {
            size: 3,
            etag: "stored",
            checksums: { sha256: Buffer.from(hash, "hex") },
            customMetadata: { "xmatrix-content-hash": hash, "xmatrix-encoded-size": "3" },
          };
        },
        async get(key) {
          assert.equal(key, "objects/" + hash);
          return { size: 3, body: "abc" };
        },
      };
      await removeCross(createdCross.id, { action: "reply", body: "", attachments: [{ ...upload, encodedBytes: 4 }] }, 409);
      const withMedia = await removeCross(createdCross.id, { action: "reply", body: "", attachments: [upload] });
      const file = withMedia.replies.at(-1).attachments[0];
      assert.equal(file.name, "test.txt");
      assert.equal(file.objectKey, undefined);
      const download = createdCross.id + "/attachments/" + file.id;
      assert.equal(await removeCross(download), "abc");
      const deniedClient = await commentClient(env, crossChannel, viewerAuth);
      await deniedClient(download, undefined, 404);
      await deniedClient.inline("/" + createdCross.id + "/replies", { body: "Denied" }, 404);
      await assert.rejects(
        content.readRef({ requestId: randomUUID(), principal: actor.principal, refId: file.id }),
        (e) => e.code === "private_record_reader_required",
      );
      const deletion = { action: "delete", source: "annotation", version: createdCross.version };
      await removeCross(createdCross.id, deletion, 409);
      await removeCross(createdCross.id, { ...deletion, version: withMedia.version });
      await removeCross(download, undefined, 404);
      assert.deepEqual(await f.run("SELECT ref_id FROM data.content_refs WHERE ref_id=$1", [file.id]), []);
      assert.deepEqual(
        await commentsStore.listAuthorizedCrossSourceDocumentComments(env, {
          channelId: crossChannel,
          authUser: ownerAuth,
          window: crossWin,
        }),
        [],
      );
      // Confirm zero restricted Page text leaked into legacy data.messages.annotations_json!
      const legacyAnnotRows = await f.run(
        `SELECT annotations_json::text AS raw FROM data.messages WHERE space_id = $1 AND channel_id = $2`,
        [spaceId, crossChannel],
      );
      assert.equal(legacyAnnotRows.some((r) => String(r.raw).includes("ConfidentialBravo")), false);
    } finally {
      await f.close();
    }
  },
);

integration("Flow and Memory keep the selected Yjs item across cold loads with identical final Markdown", async () => {
  const spaceId = "durable-space";
  const channelId = "durable-channel";
  const ctx = await openDocumentChannelFixture("doc_identity", { spaceId, channelId });
  const { env, ownerAuth, ownerId, f } = ctx;
  const { openDocumentCrdt } = await import("@xmatrix/db");
  const { LiveDocumentEdits, liveIdentity } = await import("../src/document-live-edits.ts");
  const Y = await import("yjs");
  const { PAGE_DOCUMENT_FRAGMENT } = await import("@xmatrix/protocol");
  const principal = { kind: "user", id: ownerId, label: "Owner" };
  const raw = "cat cat";
  try {
    const pages = new PostgresPageRepository(f.session);
    const actor = await messageMutationActor(env, ownerAuth, channelId);
    const post = await commentClient(env, channelId, ownerAuth);
    for (const mode of ["socket", "window", "range", "patch"]) for (const start of [0, 3]) {
      const blockId = "item-" + mode + "-" + start;
      await appendOwnerBlock(ctx, channelId, blockId, raw);
      if (mode === "window") {
        // A pre-cutover block has no mirror until its first comment.
        await f.run("DELETE FROM data.channel_document_blocks WHERE space_id=$1 AND channel_id=$2 AND block_id=$3",
          [spaceId, channelId, blockId]);
      }
      const thread = await post("", { startBlockId: blockId, endBlockId: blockId, startCharOffset: 4,
        endCharOffset: 7, quote: "cat", body: "second occurrence" }, 201);
      const page = await pages.create({ requestId: randomUUID(), spaceId, principal, body: raw });
      const pageKey = { spaceId, principal, pageId: page.page.pageId };
      const { comment } = await pages.createComment({ ...pageKey, requestId: randomUUID(), body: "same",
        anchor: { from: {}, to: {}, range: { start: 4, end: 7 }, quote: "cat" } });
      const flowState = async () => (await f.run(
        "SELECT crdt_state FROM data.channel_document_blocks WHERE space_id=$1 AND channel_id=$2 AND block_id=$3",
        [spaceId, channelId, blockId]))[0].crdt_state;
      const before = new Y.Doc();
      Y.applyUpdate(before, await flowState());
      const fragment = before.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
      const identity = liveIdentity(fragment);
      fragment.get(0).get(0).delete(start, 4);
      const liveEdits = new LiveDocumentEdits(identity, liveIdentity(fragment));
      assert.equal(liveEdits.edits[0].from, start + 1);
      const credentials = { hostChannelId: channelId, authUser: ownerAuth, actor };
      let receipt;
      if (mode === "socket") {
        await channelMessageCommand(env, channelId, "edit-message", {
          commandId: randomUUID(), messageId: blockId, channelId, body: "cat", baseBody: raw,
          principal: actor.principal, liveEdits, skipYjsSync: true,
        });
      } else {
        const win = await readProjectedFlow(env, channelId, actor.principal);
        const base = win.chunks.find(chunk => chunk.chunkId === blockId).start;
        // Repeated text can make the transport diff choose the other deletion.
        const at = mode === "window" ? 3 - start : start;
        const span = { source: { kind: "flow", channelId }, expectedRevision: win.view.contentRevision,
          windowToken: win.view.windowToken, from: base + at, to: base + at + 4,
          startBlockId: blockId, startCharOffset: at, endBlockId: blockId, endCharOffset: at + 4,
          expectedText: raw.slice(at, at + 4) };
        if (mode === "window") {
          await executeDocumentSessionChanges(env, { ...credentials, opId: randomUUID(),
            changes: [{ span, insertText: "" }], treeEdits: new Map([[blockId, liveEdits.edits]]) });
        } else if (mode === "patch") {
          const history = await postgresMessageHistory(env, { channelId, principal: actor.principal,
            order: "position", limit: 200 });
          receipt = await executeUnifiedDocumentPatch(env, { ...credentials, opId: randomUUID(),
            patch: { snapshot: { rawMessages: history.messages, hasOlder: Boolean(history.hasMore), window: win },
              request: { mode: "replace_range", text: "", range: { windowToken: win.view.windowToken,
                anchor: { docOffset: span.from }, focus: { docOffset: span.to }, quote: span.expectedText } } } });
        } else {
          receipt = await executeUnifiedDocumentTransaction(env, { ...credentials,
            request: { opId: randomUUID(), insertText: "", spans: [span] } });
        }
      }
      await pages.edit({ ...pageKey, requestId: randomUUID(), baseRevision: page.page.headRevision,
        body: "cat", treeEdits: liveEdits.edits });
      const load = await pages.read({ ...pageKey, requestId: randomUUID(), loadDocument: true });
      const saved = (await post("")).find(item => item.id === thread.id);
      const [memory] = (await pages.listComments({ ...pageKey, requestId: randomUUID() })).comments;
      for (const [original, current, bytes] of [
        [thread.passage, saved.passage, await flowState()],
        [comment.anchor.passage, memory.anchor.passage, load.crdtState],
      ]) {
        const cold = openDocumentCrdt("cat", bytes);
        assert.equal(cold.epoch, original.relative.epoch);
        assert.deepEqual(cold.locate(original.relative)?.range, start === 0 ? { start: 0, end: 3 } : undefined);
        assert.equal(current.kind, start === 0 ? "tree" : "detached");
      }
      if (start === 0) assert.deepEqual([saved.startCharOffset, saved.endCharOffset], [0, 3]);
      else assert.equal(saved.startCharOffset, saved.endCharOffset);
      assert.equal(memory.anchor.range?.start, start === 0 ? 0 : undefined);
      if (receipt) {
        await undoUnifiedDocumentTransaction(env, { ...credentials, request: { opId: randomUUID(), undo: receipt.undo } });
        const recovered = (await post("")).find(item => item.id === thread.id);
        if (start === 0) assert.deepEqual([recovered.startCharOffset, recovered.endCharOffset], [4, 7]);
        else assert.equal(recovered.passage.kind, "detached");
      }
    }
  } finally {
    await f.close();
  }
});

integration("Flow and Memory snapshots retain a split suffix and never revive a deleted duplicate", async () => {
  const spaceId = "reparent-space";
  const channelId = "reparent-flow";
  const ctx = await openDocumentChannelFixture("doc_reparent", { spaceId, channelId });
  const { env, ownerAuth, ownerId, f } = ctx;
  const { openDocumentCrdt } = await import("@xmatrix/db");
  const principal = { kind: "user", id: ownerId, label: "Owner" };
  const retained = "选中句子保留。";
  async function verify(blockId, initial, quote, bodies, detached) {
    const start = initial.lastIndexOf(quote);
    const pages = new PostgresPageRepository(f.session);
    await appendOwnerBlock(ctx, channelId, blockId, initial);
    const actor = await messageMutationActor(env, ownerAuth, channelId);
    const post = await commentClient(env, channelId, ownerAuth);
    const thread = await post("", {
      startBlockId: blockId, endBlockId: blockId,
      startCharOffset: start, endCharOffset: initial.length, quote, body: "on the suffix" }, 201);
    const { page } = await pages.create({ requestId: randomUUID(), spaceId, principal, body: initial });
    const key = { spaceId, principal, pageId: page.pageId };
    await pages.createComment({ ...key, requestId: randomUUID(), body: "same",
      anchor: { from: {}, to: {}, range: { start, end: initial.length }, quote } });
    let baseBody = initial;
    let revision = page.headRevision;
    for (const body of bodies) {
      await channelMessageCommand(env, channelId, "edit-message", {
        commandId: randomUUID(), messageId: blockId, channelId, body, baseBody,
        principal: actor.principal, skipYjsSync: true,
      });
      await pages.edit({ ...key, requestId: randomUUID(), baseRevision: revision, body });
      const load = await pages.read({ ...key, requestId: randomUUID(), loadDocument: true });
      revision = load.page.headRevision;
      const saved = (await post("")).find(item => item.id === thread.id);
      const [memory] = (await pages.listComments({ ...key, requestId: randomUUID() })).comments;
      if (detached) {
        assert.equal(saved.passage.kind, "detached", body);
        assert.equal(saved.startCharOffset, saved.endCharOffset);
        assert.equal(memory.anchor.passage.kind, "detached", body);
        assert.equal(memory.anchor.range, undefined);
        baseBody = body;
        continue;
      }
      const [flow] = await f.run(
        "SELECT crdt_state FROM data.channel_document_blocks WHERE space_id=$1 AND channel_id=$2 AND block_id=$3",
        [spaceId, channelId, blockId]);
      for (const [passage, bytes] of [[saved.passage, flow.crdt_state], [memory.anchor.passage, load.crdtState]]) {
        assert.equal(passage.kind, "tree", body);
        const position = openDocumentCrdt(body, bytes).locate(passage.relative);
        assert.deepEqual(position?.range, { start: body.lastIndexOf(quote), end: body.length }, body);
      }
      baseBody = body;
    }
  }
  try {
    await verify("passage", "前文。" + retained, retained,
      ["改写前文。\n\n", "改写前文。", "改写前文。\n\n> ", "改写前文。\n\n- ", "改写前文。\n\n## "]
        .map(prefix => prefix + retained), false);
    await verify("duplicates", "alpha cat\n\nbeta cat", "cat",
      ["alpha\n\ncat\n\nbeta", "alpha\n\ncat\n\nbeta cat"], true);
  } finally {
    await f.close();
  }
});
