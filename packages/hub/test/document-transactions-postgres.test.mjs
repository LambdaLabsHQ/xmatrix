import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import * as protocol from "@xmatrix/protocol";
import * as shared from "../src/index-shared.ts";
import * as messages from "../src/channel-messages.ts";
import * as adapter from "../src/channel-document-adapter.ts";
import * as windows from "../src/channel-document-window.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { PostgresPageRepository } from "@xmatrix/db";
import { integration, isolatedPostgres, seedMessageSpace } from "../../db/test/postgres-database.fixture.mjs";
import { deleteInlineComment } from "../src/delete-inline-comment.ts";
import { messageMutationActor } from "../src/agent-run-channel-delegation.ts";
import {
  DocumentTransactionHttpError,
  executeUnifiedDocumentTransaction,
  executeUnifiedDocumentPatch,
  undoUnifiedDocumentTransaction,
} from "../src/document-transactions.ts";
import {
  postgresMessageAppend,
  postgresMessageErrorResponse,
  postgresMessageHistory,
  postgresMessageOutline,
} from "../src/postgres-message-authority.ts";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";

const { readDocumentCommentEnds, readSelectionHistory, projectHistoryPayloadWindow } = windows;
const { channelMessageCommand } = messages;
const { projectChannelDocumentComments, projectChannelDocumentWindow } = adapter;

// Exercise the real route, command IDs and database checks with a fixture user.
async function commentClient(env, channelId, user) {
  const modules = {
    "@xmatrix/protocol": protocol,
    "./index-shared": { ...shared, requireAuth: async () => user },
    "./agent-run-channel-delegation": { messageMutationActor },
    "./channel-messages": messages,
    "./delete-inline-comment": { deleteInlineComment },
    "./channel-document-window": windows,
    "./channel-document-adapter": adapter,
    "./postgres-message-authority": { postgresMessageErrorResponse },
  };
  const routes = await loadCommonJsSourceModule(new URL("../src/index-routes-channel-document.ts", import.meta.url),
    name => modules[name] ?? {});
  const app = new Hono();
  routes.registerChannelDocumentRoutes(app);
  return async (id, payload, expected = 200) => {
    const response = await app.request(`/api/channels/${channelId}/document/comments/${id}`,
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }, env);
    const result = await response.json();
    assert.equal(response.status, expected, result.error);
    return result.comment;
  };
}

function makeAuthUser(id, name = id) {
  return {
    id,
    email: `${id}@example.test`,
    name,
    avatarUrl: null,
  };
}

async function readProjectedFlow(env, channelId, principal) {
  const history = await postgresMessageHistory(env, {
    channelId,
    principal,
    order: "position",
    limit: 200,
  });
  return projectChannelDocumentWindow(channelId, history.messages, Boolean(history.hasMore), {
    historyHeadSequence: history.historyHeadSequence,
    contentRevision: history.contentAuthority?.contentRevision,
  });
}

integration(
  "unified document transactions commit and undo Flow + embedded Memory Page atomically, replay idempotently, and roll back on 403/409",
  async () => {
    const f = await isolatedPostgres("unified_doc_tx", { shard: true });
    const spaceId = "space-doc";
    const channelId = "ch-doc";
    const ownerId = "owner";
    const viewerId = "viewer-page";
    const env = {
      RELAY_POSTGRES: { connectionString: f.url.toString() },
      RELAY_POSTGRES_SHARD_ID: "shard-0",
      RELAY_RUNTIME: recordingRuntimeNamespace([], async () => Response.json({ delivered: 1 })),
    };
    const placement = { spaceId, shardId: "shard-0", placementEpoch: 1 };
    const deps = { database: f.session, placement };
    const ownerAuth = makeAuthUser(ownerId, "Owner");
    const viewerAuth = makeAuthUser(viewerId, "Viewer");

    try {
      await seedMessageSpace(f.client, {
        space: spaceId,
        channel: channelId,
        at: new Date().toISOString(),
        tables: [],
      });
      await f.run("INSERT INTO data.space_control_heads VALUES ($1, 0, now()) ON CONFLICT DO NOTHING", [spaceId]);
      await f.run(
        `INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at)
         VALUES ($1, $2, now())`,
        [channelId, spaceId],
      );
      await f.run(
        `INSERT INTO data.space_members (space_id, user_id, role, version, email, display_name, created_at, updated_at)
         VALUES ($1, $2, 'owner', 1, 'owner@example.test', 'Owner', now(), now()),
                ($1, $3, 'member', 1, 'viewer@example.test', 'Viewer', now(), now())`,
        [spaceId, ownerId, viewerId],
      );

      const ownerActor = await messageMutationActor(env, ownerAuth, channelId);
      assert.equal(ownerActor instanceof Response, false);
      const viewerActor = await messageMutationActor(env, viewerAuth, channelId);
      assert.equal(viewerActor instanceof Response, false);

      const pageRepo = new PostgresPageRepository(f.session);
      const createdPage = await pageRepo.create({
        requestId: randomUUID(),
        spaceId,
        principal: { kind: "user", id: ownerId, label: "Owner" },
        title: "Architecture",
        body: "# Architecture\n\nReview Bravo details.",
      });
      const pageId = createdPage.page.pageId;
      const initialPageBody = "# Architecture\n\nReview Bravo details.";

      // Append two Flow prose blocks from two different authors to verify cross-author coedit + transclusion preservation.
      await postgresMessageAppend(
        env,
        channelId,
        {
          commandId: "seed-1",
          messageId: "m-alpha",
          channelId,
          principal: { kind: "user", id: ownerId },
          body: `Alpha lead-in\n\npage:${pageId}`,
        },
        deps,
      );
      await postgresMessageAppend(
        env,
        channelId,
        {
          commandId: "seed-2",
          messageId: "m-tail",
          channelId,
          principal: { kind: "user", id: viewerId },
          body: "Trailing paragraph",
        },
        deps,
      );

      const initialFlow = await readProjectedFlow(env, channelId, { kind: "user", id: ownerId });
      assert.equal(initialFlow.view.contentRevision, initialFlow.view.windowToken.contentRevision);
      assert.equal(initialFlow.view.blocks[0].transclusions[0].pageId, pageId);

      // 1. Cross-source atomic replace: Flow "Alpha lead-in" [6..13) ("lead-in") + Page "Bravo" -> replaced once at first span!
      const pageBravoStart = initialPageBody.indexOf("Bravo");
      const pageBravoEnd = pageBravoStart + "Bravo".length;
      const txOpId = `tx-${randomUUID()}`;
      const txRequest = {
        opId: txOpId,
        insertText: "UNIFIED",
        spans: [
          {
            source: { kind: "flow", channelId },
            expectedRevision: initialFlow.view.contentRevision,
            windowToken: initialFlow.view.windowToken,
            from: 6,
            to: 13,
            startBlockId: "m-alpha",
            startCharOffset: 6,
            endBlockId: "m-alpha",
            endCharOffset: 13,
            expectedText: "lead-in",
          },
          {
            source: { kind: "page", spaceId, pageId },
            placement: {
              windowToken: initialFlow.view.windowToken,
              blockId: "m-alpha", tokenStart: initialFlow.view.blocks[0].transclusions[0].tokenStart,
            },
            expectedRevision: createdPage.page.headRevision,
            from: pageBravoStart,
            to: pageBravoEnd,
            expectedText: "Bravo",
          },
        ],
      };

      const embedded = txRequest.spans[1];
      const byOwner = { hostChannelId: channelId, authUser: ownerAuth, actor: ownerActor };
      for (const [spans, code] of [
        [[{ ...embedded, placement: { ...embedded.placement, blockId: "m-tail" } }], "window_mismatch"],
        [[txRequest.spans[0], embedded, { ...embedded, placementId: "second" }], "overlapping_spans"],
      ]) {
        await assert.rejects(executeUnifiedDocumentTransaction(env, {
          ...byOwner, request: { ...txRequest, opId: randomUUID(), spans },
        }), err => err.status === 409 && err.code === code);
      }
      const committed = await executeUnifiedDocumentTransaction(env, {
        hostChannelId: channelId,
        authUser: ownerAuth,
        actor: ownerActor,
        request: txRequest,
      });
      assert.equal(committed.ok, true);
      assert.equal(committed.opId, txOpId);
      assert.equal(committed.results.length, 2);

      const pageReceipt = committed.results.find((r) => r.source.kind === "page");
      assert.equal(pageReceipt.pageBody, "# Architecture\n\nReview  details.");
      assert.equal(pageReceipt.newRevision, createdPage.page.headRevision + 1);

      const afterFlow = await readProjectedFlow(env, channelId, { kind: "user", id: ownerId });
      assert.equal(afterFlow.view.text, `Alpha UNIFIED\n\npage:${pageId}\n\nTrailing paragraph`);

      // 2. Idempotent opId replay returns reused receipt without bumping revisions; mutated payload under same opId -> 409.
      const replayed = await executeUnifiedDocumentTransaction(env, {
        hostChannelId: channelId,
        authUser: ownerAuth,
        actor: ownerActor,
        request: txRequest,
      });
      assert.equal(replayed.reused, true);
      assert.equal(replayed.results.length, 2);

      await assert.rejects(
        executeUnifiedDocumentTransaction(env, {
          hostChannelId: channelId,
          authUser: ownerAuth,
          actor: ownerActor,
          request: { ...txRequest, insertText: "TAMPERED" },
        }),
        (err) => err instanceof DocumentTransactionHttpError && err.status === 409 && err.code === "idempotency_conflict",
      );

      // 3. Single-action grouped undo restores BOTH Flow and embedded Memory Page atomically, and returns a redo token!
      const undone = await undoUnifiedDocumentTransaction(env, {
        hostChannelId: channelId,
        authUser: ownerAuth,
        actor: ownerActor,
        request: {
          opId: `undo-${randomUUID()}`,
          undo: committed.undo,
        },
      });
      assert.equal(undone.ok, true);
      const restoredFlow = await readProjectedFlow(env, channelId, { kind: "user", id: ownerId });
      assert.equal(restoredFlow.view.text, initialFlow.view.text);
      const restoredPage = await pageRepo.read({
        requestId: randomUUID(),
        spaceId,
        pageId,
        principal: { kind: "user", id: ownerId },
      });
      assert.equal(restoredPage.page.body, initialPageBody);

      // Redo via returned `undone.undo` token re-applies both documents!
      const redone = await undoUnifiedDocumentTransaction(env, {
        hostChannelId: channelId,
        authUser: ownerAuth,
        actor: ownerActor,
        request: {
          opId: `redo-${randomUUID()}`,
          undo: undone.undo,
        },
      });
      assert.equal(redone.ok, true);
      const redoneFlow = await readProjectedFlow(env, channelId, { kind: "user", id: ownerId });
      assert.equal(redoneFlow.view.text, afterFlow.view.text);

      // 4. Joint authorization rollback: restricted view-only Page rejects 403 and leaves Flow 100% untouched in PostgreSQL!
      const restricted = await pageRepo.create({
        requestId: randomUUID(),
        spaceId,
        principal: { kind: "user", id: ownerId, label: "Owner" },
        title: "Restricted",
        body: "# Restricted\n\nSecret target",
        accessMode: "restricted",
      });
      await f.run(
        `INSERT INTO data.page_access (space_id, page_id, subject_kind, subject_id, access, created_at)
         VALUES ($1, $2, 'user', $3, 'read', now())`,
        [spaceId, restricted.page.pageId, viewerId],
      );

      const flowBeforeDenied = await readProjectedFlow(env, channelId, { kind: "user", id: viewerId });
      const alphaFlowSpan = (flow) => ({
        source: { kind: "flow", channelId },
        expectedRevision: flow.view.contentRevision,
        windowToken: flow.view.windowToken,
        from: 0,
        to: 5,
        expectedText: "Alpha",
      });
      await assert.rejects(
        executeUnifiedDocumentTransaction(env, {
          hostChannelId: channelId,
          authUser: viewerAuth,
          actor: viewerActor,
          request: {
            opId: `denied-${randomUUID()}`,
            insertText: "SHOULD_NOT_COMMIT",
            spans: [
              alphaFlowSpan(flowBeforeDenied),
              {
                source: { kind: "page", spaceId, pageId: restricted.page.pageId },
                expectedRevision: restricted.page.headRevision,
                from: 14,
                to: 20,
                expectedText: "Secret",
              },
            ],
          },
        }),
        (err) => err instanceof DocumentTransactionHttpError && err.status === 403 && err.code === "document_readonly",
      );

      const flowAfterDenied = await readProjectedFlow(env, channelId, { kind: "user", id: viewerId });
      assert.equal(flowAfterDenied.view.contentRevision, flowBeforeDenied.view.contentRevision);
      assert.equal(flowAfterDenied.view.text, flowBeforeDenied.view.text);

      // 5. Stale Page revision rolls back valid Flow edit atomically (409 revision_conflict).
      await assert.rejects(
        executeUnifiedDocumentTransaction(env, {
          hostChannelId: channelId,
          authUser: ownerAuth,
          actor: ownerActor,
          request: {
            opId: `stale-${randomUUID()}`,
            insertText: "STALE_WRITE",
            spans: [
              alphaFlowSpan(flowBeforeDenied),
              {
                source: { kind: "page", spaceId, pageId },
                expectedRevision: 1, // stale!
                from: 0,
                to: 14,
                expectedText: "# Architecture",
              },
            ],
          },
        }),
        (err) => err instanceof DocumentTransactionHttpError && err.status === 409 && err.code === "revision_conflict",
      );
      const flowAfterStale = await readProjectedFlow(env, channelId, { kind: "user", id: ownerId });
      assert.equal(flowAfterStale.view.contentRevision, flowBeforeDenied.view.contentRevision);
      assert.equal(flowAfterStale.view.text, flowBeforeDenied.view.text);

      // 6. Full-window cross-author clear to "" + grouped undo carrier restoration.
      const clearTx = await executeUnifiedDocumentTransaction(env, {
        hostChannelId: channelId,
        authUser: viewerAuth,
        actor: viewerActor,
        request: {
          opId: `clear-${randomUUID()}`,
          insertText: "",
          spans: [
            {
              source: { kind: "flow", channelId },
              expectedRevision: flowAfterStale.view.contentRevision,
              windowToken: flowAfterStale.view.windowToken,
              from: 0,
              to: flowAfterStale.view.totalChars,
              expectedText: flowAfterStale.view.text,
            },
          ],
        },
      });
      assert.equal(clearTx.ok, true);
      const clearedFlow = await readProjectedFlow(env, channelId, { kind: "user", id: viewerId });
      assert.equal(clearedFlow.view.text, "");

      // The append command cannot share the Page transaction. A missing
      // Flow carrier must fail before staging any writes into the Page.
      await assert.rejects(executeUnifiedDocumentTransaction(env, {
        ...byOwner,
        request: { opId: randomUUID(), insertText: "first", spans: [
          { source: { kind: "flow", channelId }, from: 0, to: 0, expectedText: "",
            windowToken: clearedFlow.view.windowToken, expectedRevision: clearedFlow.view.contentRevision },
          { source: embedded.source, expectedRevision: 1, from: 0, to: 1, expectedText: "#" },
        ] },
      }), err => err.status === 409 && err.code === "window_mismatch");
      const restoredFromClear = await undoUnifiedDocumentTransaction(env, {
        hostChannelId: channelId,
        authUser: viewerAuth,
        actor: viewerActor,
        request: {
          opId: `restore-clear-${randomUUID()}`,
          undo: clearTx.undo,
        },
      });
      assert.equal(restoredFromClear.ok, true);
      const afterClearUndo = await readProjectedFlow(env, channelId, { kind: "user", id: viewerId });
      assert.equal(afterClearUndo.view.text, flowAfterStale.view.text);

      // Place an identical paragraph on both sides of a physical page boundary.
      // Use the real payload so history decodes every copy through the product codec.
      const original = afterClearUndo.view.blocks[0].blockId;
      await f.run(`INSERT INTO data.messages
        SELECT (jsonb_populate_record(seed, jsonb_build_object(
          'message_id', 'copy-' || g, 'timeline_sequence', g, 'position', lpad(g::text, 19, '0'),
          'search_rank_sequence', g + 1000, 'payload_ref', 'copy-' || g
        ))).* FROM data.messages seed CROSS JOIN generate_series(10, 426) g
        WHERE seed.space_id=$1 AND seed.channel_id=$2 AND seed.message_id=$3`, [spaceId, channelId, original]);
      const historyInput = { channelId, principal: ownerActor.principal, order: "position", limit: 200 };
      const latest = await readProjectedFlow(env, channelId, ownerActor.principal);
      assert.equal(latest.view.blocks.length, 200);
      assert.ok(!latest.view.blocks.some(b => b.blockId === "copy-11"));
      const readBetween = async (a, b) => projectHistoryPayloadWindow(channelId,
        await readSelectionHistory(env, { ...historyInput, documentEndpoints: [a, b] }));
      const reverse = await readBetween("copy-219", "copy-11");
      assert.equal(reverse.view.windowToken.lastBlockId, "copy-219");
      assert.ok(reverse.view.blocks.some(b => b.blockId === "copy-11"));
      assert.deepEqual(reverse.view, (await readBetween("copy-11", "copy-219")).view);
      await assert.rejects(readBetween("unknown-id", "copy-219"), e => e.code === "window_mismatch");
      const oldTarget = reverse.view.blocks.find(b => b.blockId === "copy-11");
      const from = oldTarget.start;
      const oldRequest = { opId: randomUUID(), insertText: "OLD", spans: [{
        source: { kind: "flow", channelId },
        expectedRevision: reverse.view.contentRevision, windowToken: reverse.view.windowToken,
        from, to: from + 3, expectedText: reverse.view.text.slice(from, from + 3),
      }] };
      const mutate = { hostChannelId: channelId, authUser: ownerAuth, actor: ownerActor };
      const oldChange = await executeUnifiedDocumentTransaction(env, { ...mutate, request: oldRequest });
      assert.equal((await readProjectedFlow(env, channelId, ownerActor.principal)).view.text, latest.view.text);
      const changed = await readBetween("copy-219", "copy-11");
      assert.equal(changed.view.text, reverse.view.text.slice(0, from) + "OLD" + reverse.view.text.slice(from + 3));
      await undoUnifiedDocumentTransaction(env, { ...mutate, request: { opId: randomUUID(), undo: oldChange.undo } });
      assert.equal((await readBetween("copy-219", "copy-11")).view.text, reverse.view.text);

      // Exercise the same quote through the CLI patch adapter. Repeating
      // the original operation against the updated read must return the first
      // receipt without matching a second occurrence or losing the undo group.
      const readPatchSnapshot = async () => {
        const history = await readSelectionHistory(env, {
          ...historyInput, documentEndpoints: ["copy-219", "copy-11"],
        });
        return { window: projectHistoryPayloadWindow(channelId, history),
          hasOlder: history.hasMore, rawMessages: history.messages };
      };
      const beforePatch = await readPatchSnapshot();
      const opId = randomUUID();
      const patch = async (snapshot, text) => executeUnifiedDocumentPatch(env, {
        ...byOwner, opId, patch: { snapshot, request: {
          mode: "replace_range", text, range: {
            windowToken: beforePatch.window.view.windowToken,
            anchor: { docOffset: from + 3 }, focus: { docOffset: from },
          },
        } },
      });
      const receipt = await patch(beforePatch, "CLI");
      assert.equal(receipt.mutatedChunks, 1);
      assert.equal(receipt.appliedStart, from);
      const afterPatch = await readPatchSnapshot();
      assert.equal(afterPatch.window.view.text.slice(from, from + 3), "CLI");
      // The wire receipt excludes undefined optional sender fields.
      assert.deepEqual(await patch(afterPatch, "CLI"), JSON.parse(JSON.stringify(receipt)));
      await assert.rejects(patch(afterPatch, "changed"), err => err.code === "idempotency_conflict");
      await undoUnifiedDocumentTransaction(env, { ...byOwner, request: { opId: randomUUID(), undo: receipt.undo } });
      assert.equal((await readPatchSnapshot()).window.view.text, beforePatch.window.view.text);

      // Both endpoints are outside the latest 200 paragraphs. A reply must
      // follow the stored endpoints even if all copies contain identical text.
      const historicId = randomUUID();
      const historicEnd = reverse.view.blocks.find(b => b.blockId === "copy-219").start + 2;
      const threadBody = {
        charStart: 0, charEnd: oldTarget.end - from, endChunkId: "copy-219", endCharOffset: 2,
        quote: reverse.view.text.slice(from, historicEnd).slice(0, 200),
        authorLabel: "Owner", authorKind: "user", createdAt: new Date().toISOString(),
        body: "An earlier passage", replies: [], status: "open",
      };
      const save = (expectedAnnotationVersion, payload) =>
        channelMessageCommand(env, channelId, "document-comment-annotation", {
          commandId: randomUUID(), channelId, messageId: "copy-11", annotationId: historicId,
          principal: ownerActor.principal, authorLabel: "Owner", expectedAnnotationVersion, payload,
        });
      await save(0, threadBody);
      const lookup = id => readDocumentCommentEnds(env, channelId, ownerActor.principal, id);
      await assert.rejects(lookup(randomUUID()), e => e.code === "comment_not_found");
      const ends = await lookup(historicId);
      assert.deepEqual(ends, ["copy-11", "copy-219"]);
      const reply = { id: randomUUID(), authorLabel: "Owner", authorKind: "user",
        createdAt: new Date().toISOString(), body: "A reply" };
      await save(1, { ...threadBody, replies: [reply] });
      await assert.rejects(save(1, { ...threadBody, status: "resolved" }), e => e.code === "revision_conflict");
      const earlier = projectChannelDocumentComments(await readBetween(...ends)).find(c => c.id === historicId);
      assert.deepEqual([earlier.docStart, earlier.docEnd], [from, historicEnd]);
      assert.deepEqual(earlier.replies, [reply]);

      const update = await commentClient(env, channelId, ownerAuth);
      await update(randomUUID(), { action: "resolve" }, 404);
      await update(historicId, { action: "reply", body: "Second" });
      const third = await update(historicId, { action: "reply", body: "Third" });
      assert.deepEqual(third.replies.map(r => r.body), ["A reply", "Second", "Third"]);
      for (const [action, status] of [["resolve", "resolved"], ["reopen", "open"], ["resolve", "resolved"]]) {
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
      await assert.rejects(lookup(historicId), e => e.code === "comment_not_found");
      assert.equal((await readBetween(...ends)).view.text, passageBeforeDelete);

      // The client cannot substitute the host, omit a reply or delete stale content.
      const commentId = randomUUID();
      const replyId = randomUUID();
      const appendCommentBlock = (messageId, body, placement) => postgresMessageAppend(env, channelId, {
        commandId: randomUUID(), messageId, channelId, principal: ownerActor.principal, body, ...placement,
      }, deps);
      await appendCommentBlock(commentId, protocol.formatInlineCommentBlock({
        targetMessageId: "copy-11", quote: "copy", content: "Remove this comment",
      }), { underMessageId: "copy-11" });
      await appendCommentBlock(replyId, "And this reply", { afterMessageId: commentId });
      const remove = (...entries) => ({ action: "delete", source: "message", entries });
      const rootEntry = { id: commentId, version: 1 };
      const replyEntry = { id: replyId, version: 1 };
      await update(commentId, remove(rootEntry), 409);
      await update(commentId, remove(rootEntry, { id: "copy-11", version: 1 }), 409);
      await update(commentId, remove(rootEntry, { ...replyEntry, version: 2 }), 409);
      const readBlock = async messageId => (await postgresMessageHistory(env, {
        channelId, principal: ownerActor.principal, messageId,
      })).messages[0];
      assert.equal((await readBlock(replyId)).body, "And this reply");
      const hostBefore = await readBlock("copy-11");
      await update(commentId, remove(rootEntry, replyEntry));
      assert.ok((await readBlock(commentId)).recalledAt);
      assert.ok((await readBlock(replyId)).recalledAt);
      assert.equal((await readBlock("copy-11")).body, hostBefore.body);

      // 7. Cross-row Markdown code-fence state in postgresMessageOutline ignores headings inside split fences.
      const fenceChannel = "ch-fence";
      await f.run(
        `INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
         VALUES ($1, $2, 'Fence', $1, 'open', $1, 1, '{}', now(), now())`,
        [fenceChannel, spaceId],
      );
      await f.run(
        `INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at)
         VALUES ($1, $2, now())`,
        [fenceChannel, spaceId],
      );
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
      for (const [messageId, body] of [["f4", "Keep Alpha"], ["f5", "Review suffix"]]) {
        await postgresMessageAppend(env, fenceChannel, {
          commandId: randomUUID(), messageId, body, channelId: fenceChannel, principal: actor.principal,
        }, deps);
      }
      const originalQuote = "Alpha\n\nReview";
      const cross = randomUUID();
      const suffix = randomUUID();
      for (const [messageId, annotationId, range] of [
        ["f4", cross, { charStart: 5, charEnd: 10, endChunkId: "f5", endCharOffset: 6, quote: originalQuote }],
        ["f5", suffix, { charStart: 7, charEnd: 13, quote: "suffix" }],
      ]) {
        await channelMessageCommand(env, fenceChannel, "document-comment-annotation", {
          commandId: randomUUID(), channelId: fenceChannel, messageId, annotationId,
          principal: actor.principal, authorLabel: "Owner",
          payload: { ...range, authorLabel: "Owner", authorKind: "user", createdAt: new Date().toISOString(),
            body: "Thread", replies: [], status: "open" },
        });
      }
      const before = await readComments();
      const offset = before.view.text.lastIndexOf(originalQuote);
      assert.ok(offset > 0);
      const checkThreads = (window, quote) => {
        const threads = projectChannelDocumentComments(window);
        assert.equal(threads.length, 2);
        for (const [id, expected] of [[cross, quote], [suffix, "suffix"]]) {
          const thread = threads.find(c => c.id === id);
          assert.equal(thread.quote, expected);
          assert.equal(thread.body, "Thread");
          assert.equal(window.view.text.slice(thread.docStart, thread.docEnd), expected);
        }
      };
      checkThreads(before, originalQuote);
      const mergeRange = () => executeUnifiedDocumentTransaction(env, { ...channel, request: {
        opId: randomUUID(), insertText: "new words", spans: [{
          source: { kind: "flow", channelId: fenceChannel }, from: offset, to: offset + originalQuote.length,
          expectedText: originalQuote, expectedRevision: before.view.contentRevision, windowToken: before.view.windowToken,
        }],
      } });
      // Simulate a concurrent annotation write after the snapshot. The
      // failed move must roll back the text and the preceding thread move.
      const bumpSuffix = delta => f.run(`UPDATE data.message_annotations SET version = version + $3
        WHERE space_id = $1 AND annotation_id = $2`, [spaceId, suffix, delta]);
      await bumpSuffix(1);
      await assert.rejects(mergeRange(), err => err.code === "revision_conflict");
      const refused = await readComments();
      assert.equal(refused.view.contentRevision, before.view.contentRevision);
      assert.equal(refused.view.text, before.view.text);
      checkThreads(refused, originalQuote);
      await bumpSuffix(-1);
      const merge = await mergeRange();
      const committedBlock = merge.results[0].updatedBlocks.find(b => b.blockId === "f4");
      assert.equal(committedBlock.message.annotations.find(a => a.id === suffix).target.messageId, "f4");
      assert.equal(committedBlock.message.annotations.find(a => a.id === cross).payload.endChunkId, undefined);
      checkThreads(await readComments(), "new words");
      assert.deepEqual(await readDocumentCommentEnds(env, fenceChannel, actor.principal, suffix), ["f4", "f4"]);
      await assert.rejects(lookup(suffix), e => e.code === "comment_not_found");
      const rows = await f.run(`SELECT annotation_id, message_id, payload_json FROM data.message_annotations
        WHERE space_id = $1 AND channel_id = $2 AND annotation_id IN ($3, $4)`, [spaceId, fenceChannel, cross, suffix]);
      assert.deepEqual(rows.map(row => row.message_id), ["f4", "f4"]);
      assert.equal(rows.find(row => row.annotation_id === cross).payload_json.quote, "new words");
      const undo = await undoUnifiedDocumentTransaction(env, {
        ...channel, request: { opId: randomUUID(), undo: merge.undo },
      });
      checkThreads(await readComments(), originalQuote);
      await undoUnifiedDocumentTransaction(env, { ...channel, request: { opId: randomUUID(), undo: undo.undo } });
      const afterRedo = await readComments();
      checkThreads(afterRedo, "new words");
      const cleared = await executeUnifiedDocumentTransaction(env, { ...channel, request: {
        opId: randomUUID(), insertText: "", spans: [{
          source: { kind: "flow", channelId: fenceChannel }, from: 0, to: afterRedo.view.totalChars,
          expectedText: afterRedo.view.text, expectedRevision: afterRedo.view.contentRevision,
          windowToken: afterRedo.view.windowToken,
        }],
      } });
      assert.equal(projectChannelDocumentComments(await readComments()).length, 0);
      await undoUnifiedDocumentTransaction(env, { ...channel, request: { opId: randomUUID(), undo: cleared.undo } });
      checkThreads(await readComments(), "new words");
    } finally {
      await f.close();
    }
  },
);
