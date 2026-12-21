import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import * as protocol from "@xmatrix/protocol";
import * as shared from "../src/index-shared.ts";
import * as messages from "../src/channel-messages.ts";
import * as adapter from "../src/channel-document-adapter.ts";
import * as commentsStore from "../src/channel-document-comments-store.ts";
import * as storageCutover from "../src/channel-document-storage-cutover.ts";
import * as windows from "../src/channel-document-window.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { lockFlowCommentAnchorsInTx, PostgresContentRepository, PostgresPageRepository, PostgresSpaceControlRepository } from "@xmatrix/db";
import { integration, isolatedPostgres, seedMessageSpace } from "../../db/test/postgres-database.fixture.mjs";
import { deleteInlineComment } from "../src/delete-inline-comment.ts";
import { messageMutationActor } from "../src/agent-run-channel-delegation.ts";
import {
  DocumentTransactionHttpError,
  statusForAnchorError,
  executeUnifiedDocumentTransaction,
  executeDocumentSessionChanges,
  executeUnifiedDocumentPatch,
  undoUnifiedDocumentTransaction,
} from "../src/document-transactions.ts";
import {
  postgresCachedMessageRoute,
  postgresMessageAppend,
  postgresMessageErrorResponse,
  postgresMessageHistory,
  postgresMessageMove,
  postgresMessageMutation,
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
    "@xmatrix/db": await import("@xmatrix/db"),
    "./channel-document-storage-cutover": storageCutover,
    "./index-shared": { ...shared, requireAuth: async () => user },
    "./agent-run-channel-delegation": { messageMutationActor },
    "./channel-messages": messages,
    "./delete-inline-comment": { deleteInlineComment },
    "./channel-document-window": windows,
    "./document-transactions": { statusForAnchorError },
    "./channel-document-adapter": adapter,
    "./channel-inline-comments": await import("../src/channel-inline-comments.ts"),
    "./raw-say-marker": await import("../src/raw-say-marker.ts"),
    "./channel-document-comments-store": commentsStore,
    "./channel-live-judgment": await import("../src/channel-live-judgment.ts"),
    "./document-comment-delivery": await import("../src/document-comment-delivery.ts"),
    "./postgres-message-authority": { postgresCachedMessageRoute, postgresMessageErrorResponse },
  };
  const routes = await loadCommonJsSourceModule(new URL("../src/index-routes-channel-document.ts", import.meta.url),
    name => modules[name] ?? {});
  const app = new Hono();
  routes.registerChannelDocumentRoutes(app);
  const inline = await loadCommonJsSourceModule(new URL("../src/index-routes-channel-inline-comments.ts", import.meta.url),
    name => modules[name] ?? {});
  inline.registerChannelInlineCommentRoutes(app);
  const request = async (id, payload, expected = 200) => {
    const response = await app.request(`/api/channels/${channelId}/document/comments${id ? "/" + id : ""}`,
      payload === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }, env);
    if (id.includes("/attachments/") && response.ok) return response.text();
    const result = await response.json();
    assert.equal(response.status, expected, result.error);
    return result.comment ?? result.comments;
  };
  request.inline = async (path, body, expected = 200, key = randomUUID(), method = "POST") => {
    const response = await app.request(`/api/channels/${channelId}/inline-comments${path}`,
      { method, headers: { "content-type": "application/json", "x-xmatrix-idempotency-key": key }, body: JSON.stringify(body) }, env);
    const result = await response.json();
    assert.equal(response.status, expected, result.error);
    return result;
  };
  return request;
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

function makeIsolatedEnv(f) {
  return {
    RELAY_POSTGRES: { connectionString: f.url.toString() },
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_RUNTIME: recordingRuntimeNamespace([], async () => Response.json({ delivered: 1 })),
  };
}

async function seedIsolatedChannel(f, { spaceId, channelId, members }) {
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
  for (const m of members) {
    await f.run(
      `INSERT INTO data.space_members (space_id, user_id, role, version, email, display_name, created_at, updated_at)
       VALUES ($1, $2, $3, 1, $4, $5, now(), now())`,
      [spaceId, m.id, m.role, m.email, m.name],
    );
  }
}

integration(
  "unified document transactions commit and undo Flow + embedded Memory Page atomically, replay idempotently, and roll back on 403/409",
  async () => {
    const f = await isolatedPostgres("unified_doc_tx", { shard: true });
    const spaceId = "space-doc";
    const channelId = "ch-doc";
    const ownerId = "owner";
    const viewerId = "viewer-page";
    const env = makeIsolatedEnv(f);
    const placement = { spaceId, shardId: "shard-0", placementEpoch: 1 };
    const deps = { database: f.session, placement };
    const ownerAuth = makeAuthUser(ownerId, "Owner");
    const viewerAuth = makeAuthUser(viewerId, "Viewer");

    try {
      await seedIsolatedChannel(f, {
        spaceId,
        channelId,
        members: [
          { id: ownerId, role: "owner", email: "owner@example.test", name: "Owner" },
          { id: viewerId, role: "member", email: "viewer@example.test", name: "Viewer" },
        ],
      });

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
      // Reloading from the tail must not hide a native discussion in an earlier window.
      const archivedThread = await update("", {
        startBlockId: "copy-11", startCharOffset: 0, endBlockId: "copy-11", endCharOffset: 1, body: "Outside tail",
      }, 201);
      // Same microsecond, more threads than one read or lock batch, with the real thread last.
      await f.run(`INSERT INTO data.document_comments
        (space_id, comment_id, channel_id, anchor_block_id, end_block_id, payload_json, author_user_id, author_label,
          version, created_at, updated_at)
        SELECT space_id, 'bulk-' || i, channel_id, anchor_block_id, end_block_id, payload_json, author_user_id, author_label,
          version, created_at - interval '1 microsecond', updated_at
        FROM data.document_comments CROSS JOIN generate_series(1,500) AS i WHERE space_id=$1 AND comment_id=$2`,
        [spaceId, archivedThread.id]);
      const allThreads = await update("");
      assert.equal(new Set(allThreads.filter(c => c.id.startsWith("bulk-")).map(c => c.id)).size, 500);
      const locked = await f.session.transaction({ requestId: randomUUID(), operation: "document.comment.lock", placement },
        tx => lockFlowCommentAnchorsInTx(tx, { spaceId, channelId, blockIds: ["copy-11"] }));
      assert.equal(locked.length, 501);
      await f.run("DELETE FROM data.document_comments WHERE space_id=$1 AND channel_id=$2 AND comment_id LIKE 'bulk-%'",
        [spaceId, channelId]);
      const offscreen = allThreads.find(c => c.id === archivedThread.id);
      assert.equal(offscreen.outsideWindow, true);
      assert.deepEqual([offscreen.startBlockId, offscreen.startCharOffset, offscreen.endBlockId, offscreen.endCharOffset],
        ["copy-11", 0, "copy-11", 1]);
      const posted = await update(archivedThread.id, { action: "reply", body: "From history" });
      assert.equal(posted.replies[0].body, "From history");
      await update(archivedThread.id, { action: "delete", source: "annotation", version: posted.version });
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
      const native = await commentClient(env, fenceChannel, ownerAuth);
      const nativeBase = { startBlockId: "f5", startCharOffset: 7, endBlockId: "f5", endCharOffset: 13,
        body: "Review", quote: "suffix" };
      const countRows = () => f.run(`SELECT count(*) AS n FROM data.messages WHERE channel_id=$1`, [fenceChannel]);
      const n = await countRows();
      await native("", { ...nativeBase, quote: "wrong!" }, 409);
      const legacyCreate = { targetMessageId: "f5", quote: "suffix", body: "Older client" };
      const createKey = randomUUID();
      const oldClient = await native.inline("", legacyCreate, 201, createKey);
      const threadId = oldClient.comment.messageId;
      assert.equal((await native.inline("", legacyCreate, 201, createKey)).comment.messageId, threadId);
      await native.inline("", { ...legacyCreate, body: "Different" }, 409, createKey);
      assert.ok((await native("")).some(c => c.id === threadId && c.body === "Older client"));
      await native(threadId, { action: "delete", source: "annotation", version: 1 });
      const web = await native("", nativeBase, 201);
      const replyKey = randomUUID();
      const postReply = () => native.inline("/" + web.id + "/replies", { body: "From CLI" }, 201, replyKey);
      const cliReceipt = await postReply();
      assert.ok(cliReceipt.reply.messageId);
      assert.equal((await postReply()).reply.messageId, cliReceipt.reply.messageId);
      const resolution = await native.inline("/" + web.id, { status: "resolved", note: "Done" }, 200, randomUUID(), "PATCH");
      assert.equal(resolution.comment.status, "resolved");
      assert.deepEqual(resolution.comment.replies.map(item => item.body), ["From CLI", "Done"]);
      await native.inline("/" + web.id, { status: "open" }, 200, randomUUID(), "PATCH");
      await native.inline("/" + web.id + "/crystallize", { to: "absent:99" }, 409);
      const reopened = (await native("")).find(c => c.id === web.id);
      assert.equal(reopened.status, "open");
      await native(web.id, { action: "delete", source: "annotation", version: reopened.version });
      const root = await native("", nativeBase, 201);
      assert.equal(root.version, 1);
      await native(root.id, { action: "reply", body: "Second" });
      await native(root.id, { action: "resolving" });
      const pending = (await native("")).find(c => c.id === root.id);
      assert.equal(pending.status, "resolving");
      assert.equal(pending.version, 3);
      assert.equal(pending.replies[0].body, "Second");
      await native(root.id, { action: "resolve" });
      assert.ok(!(await native("")).some(c => c.id === root.id));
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
      const moved = (await native("")).find(c => c.id === root.id);
      assert.equal(moved.startBlockId, "f4");
      assert.equal(moved.quote, "suffix");
      assert.equal(moved.version, 6);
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
      const restored = (await native("")).find(c => c.id === root.id);
      assert.equal((await readComments()).view.text.slice(restored.docStart, restored.docEnd), "suffix");
      await native(root.id, { action: "delete", source: "annotation", version: restored.version });
      assert.ok(!(await native("")).some(c => c.id === root.id));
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
      const secretPage = await pageRepo.create({
        requestId: randomUUID(),
        spaceId,
        principal: { kind: "user", id: ownerId, label: "Owner" },
        title: "Secret Design",
        body: "# Secret Design\n\nConfidentialBravo",
        accessMode: "restricted",
      });
      const seedTestChannel = async (cid, name) => {
        await f.run(
          `INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
           VALUES ($1, $2, $3, $1, 'open', $1, 1, '{}', now(), now())`,
          [cid, spaceId, name],
        );
        await f.run(
          `INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at)
           VALUES ($1, $2, now())`,
          [cid, spaceId],
        );
      };
      const crossChannel = `cross-${randomUUID().slice(0, 8)}`;
      const outsiderAuth = viewerAuth;
      await seedTestChannel(crossChannel, "Cross Comment");
      const c1Body = `FlowAlpha page:${secretPage.page.pageId}`;
      await postgresMessageAppend(env, crossChannel, {
        commandId: `cmd-${randomUUID()}`,
        messageId: "xc-1",
        channelId: crossChannel,
        body: c1Body,
        sender: { kind: "user", id: ownerId, name: "Owner" },
        principal: { kind: "user", id: ownerId },
      }, deps);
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
              startCharOffset: 17,
              endCharOffset: 34,
              quote: "ConfidentialBravo",
              placement: { blockId: "xc-1", tokenStart },
            },
          ],
        },
      });
      assert.equal(createdCross.crossSource, true);
      assert.equal(createdCross.sourceSpans?.length, 2);

      // Owner sees the cross-source comment and can reply; outsider (Channel reader without Page access) sees 0 comments & gets 404!
      const ownerVisible = await commentsStore.listAuthorizedCrossSourceDocumentComments(env, {
        channelId: crossChannel,
        authUser: ownerAuth,
        window: crossWin,
      });
      assert.equal(ownerVisible.length, 1);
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
      const upload = { attachmentId: randomUUID(), intentId, contentHash: hash, encodedBytes: 3, mimeType: "text/plain", name: "test.txt" };
      await content.createIntent({ requestId: intentId, commandId: randomUUID(), intentId,
        scopeId: "space:" + spaceId, contentHash: hash, encodedBytes: 3, principal: ownerActor.principal,
        expiresAt: new Date(Date.now() + 60000).toISOString() });
      env.RELAY_PAYLOAD_BUCKET = {
        async head() { return { size: 3, etag: "stored", checksums: { sha256: Buffer.from(hash, "hex") },
          customMetadata: { "xmatrix-content-hash": hash, "xmatrix-encoded-size": "3" } }; },
        async get(key) { assert.equal(key, "objects/" + hash); return { size: 3, body: "abc" }; },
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
      await assert.rejects(content.readRef({ requestId: randomUUID(), principal: ownerActor.principal, refId: file.id }),
        e => e.code === "private_record_reader_required");
      const deletion = { action: "delete", source: "annotation", version: createdCross.version };
      await removeCross(createdCross.id, deletion, 409);
      await removeCross(createdCross.id, { ...deletion, version: withMedia.version });
      await removeCross(download, undefined, 404);
      assert.deepEqual(await f.run("SELECT ref_id FROM data.content_refs WHERE ref_id=$1", [file.id]), []);
      assert.deepEqual(await commentsStore.listAuthorizedCrossSourceDocumentComments(env, {
        channelId: crossChannel, authUser: ownerAuth, window: crossWin,
      }), []);
      // Confirm zero restricted Page text leaked into legacy data.messages.annotations_json!
      const legacyAnnotRows = await f.run(
        `SELECT annotations_json::text AS raw FROM data.messages WHERE space_id = $1 AND channel_id = $2`,
        [spaceId, crossChannel],
      );
      assert.equal(legacyAnnotRows.some((r) => String(r.raw).includes("ConfidentialBravo")), false);

      // 3) Media-bearing cross-block merge deletes ONLY removeAttachmentIds, migrates surviving attachments
      //    atomically, and restores deleted attachments on grouped undo.
      const mediaChannel = `media-${randomUUID().slice(0, 8)}`;
      await seedTestChannel(mediaChannel, "Media Tx");
      const h1 = "1".repeat(64);
      const h2 = "2".repeat(64);
      const h3 = "3".repeat(64);
      const attImg = { id: "att-img", objectKey: `objects/${h1}`, contentHash: h1, size: 1024, mimeType: "image/png", name: "a.png" };
      const attVid = { id: "att-vid", objectKey: `objects/${h2}`, contentHash: h2, size: 4096, mimeType: "video/mp4", name: "b.mp4" };
      const attKeep = { id: "att-keep", objectKey: `objects/${h3}`, contentHash: h3, size: 512, mimeType: "image/jpeg", name: "c.jpg" };
      const appendMediaBlock = (messageId, body, sealedAttachments) =>
        postgresMessageAppend(env, mediaChannel, {
          commandId: `cmd-${randomUUID()}`,
          messageId,
          channelId: mediaChannel,
          body,
          sealedAttachments,
          authorityRootUserId: ownerId,
          sender: { kind: "user", id: ownerId, name: "Owner" },
          principal: { kind: "user", id: ownerId },
        }, deps);
      await appendMediaBlock("med-1", "Alpha ![a](attachment:1) cut", [attImg]);
      await appendMediaBlock("med-2", "Bravo ![c](attachment:1) end", [attKeep, attVid]);
      const mediaWin = await readProjectedFlow(env, mediaChannel, { kind: "user", id: ownerId });
      const mediaActor = await messageMutationActor(env, ownerAuth, mediaChannel);
      const mFrom = mediaWin.view.text.indexOf("cut");
      const mTo = mediaWin.view.text.indexOf("![c]");
      const mediaCommit = await executeUnifiedDocumentTransaction(env, {
        hostChannelId: mediaChannel,
        authUser: ownerAuth,
        actor: mediaActor,
        request: {
          opId: `media-merge-${randomUUID()}`,
          insertText: " ",
          spans: [
            {
              source: { kind: "flow", channelId: mediaChannel },
              expectedRevision: mediaWin.view.contentRevision,
              windowToken: mediaWin.view.windowToken,
              from: mFrom,
              to: mTo,
              expectedText: mediaWin.view.text.slice(mFrom, mTo),
              removeAttachmentIds: ["att-vid"],
            },
          ],
        },
      });
      assert.deepEqual(mediaCommit.results[0].removedBlockIds, ["med-2"]);
      const refsAfterMerge = await f.run(
        `SELECT message_id, attachment_id FROM data.message_attachment_refs
         WHERE space_id = $1 AND channel_id = $2 ORDER BY message_id, attachment_id`,
        [spaceId, mediaChannel],
      );
      assert.deepEqual(
        refsAfterMerge.map((r) => `${r.message_id}:${r.attachment_id}`),
        ["med-1:att-img", "med-1:att-keep"],
      );
      const mediaText = async () => (await readProjectedFlow(env, mediaChannel, { kind: "user", id: ownerId })).view.text;
      const mergedText = await mediaText();
      assert.equal(mergedText, "Alpha ![a](attachment:1)  ![c](attachment:2) end");
      const forged = structuredClone(mediaCommit.undo);
      forged.inverseSpans[0].restoreAttachments[0].objectKey = "objects/unrelated";
      await assert.rejects(undoUnifiedDocumentTransaction(env, {
        hostChannelId: mediaChannel, authUser: ownerAuth, actor: mediaActor,
        request: { opId: randomUUID(), undo: forged },
      }), (err) => err.code === "invalid_undo");
      assert.equal(await mediaText(), mergedText);
      const restoredMedia = await undoUnifiedDocumentTransaction(env, {
        hostChannelId: mediaChannel,
        authUser: ownerAuth,
        actor: mediaActor,
        request: { opId: `media-undo-${randomUUID()}`, undo: mediaCommit.undo },
      });
      const refsAfterUndo = await f.run(
        `SELECT attachment_id FROM data.message_attachment_refs
         WHERE space_id = $1 AND channel_id = $2 ORDER BY attachment_id`,
        [spaceId, mediaChannel],
      );
      assert.deepEqual(refsAfterUndo.map((r) => r.attachment_id), ["att-img", "att-keep", "att-vid"]);

      assert.equal(await mediaText(), "Alpha ![a](attachment:1) cut\n\nBravo ![c](attachment:2) end");
      await undoUnifiedDocumentTransaction(env, {
        hostChannelId: mediaChannel, authUser: ownerAuth, actor: mediaActor,
        request: { opId: randomUUID(), undo: restoredMedia.undo },
      });
      assert.equal(await mediaText(), mergedText);
      assert.equal((await f.run(
        "SELECT attachment_id FROM data.message_attachment_refs WHERE space_id = $1 AND channel_id = $2",
        [spaceId, mediaChannel],
      )).length, 2);

      // 4) Pure tail append (`appendAtTail: true`) succeeds when tail is a read-only system block without touching it.
      const tailWin = await readProjectedFlow(env, mediaChannel, { kind: "user", id: ownerId });
      const appendedTail = await executeUnifiedDocumentTransaction(env, {
        hostChannelId: mediaChannel,
        authUser: ownerAuth,
        actor: mediaActor,
        request: {
          opId: `tail-append-${randomUUID()}`,
          insertText: "\n\nAppended tail block",
          spans: [
            {
              source: { kind: "flow", channelId: mediaChannel },
              expectedRevision: tailWin.view.contentRevision,
              windowToken: tailWin.view.windowToken,
              from: tailWin.view.totalChars,
              to: tailWin.view.totalChars,
              expectedText: "",
              appendAtTail: true,
            },
          ],
        },
      });
      assert.equal(appendedTail.results[0].updatedBlocks?.length, 1);
      assert.equal(appendedTail.results[0].updatedBlocks?.[0]?.body, "Appended tail block");


      const sessionId = `flush-${randomUUID().slice(0, 8)}`;
      await seedTestChannel(sessionId, "Section flush");
      const sessionActor = await messageMutationActor(env, ownerAuth, sessionId);
      for (const body of ["First", "Second"]) {
        await postgresMessageAppend(env, sessionId, {
          commandId: randomUUID(), messageId: randomUUID(), channelId: sessionId, body,
          principal: sessionActor.principal, sender: sessionActor.from,
        }, deps);
      }
      const readSession = async () => (await readProjectedFlow(env, sessionId, sessionActor.principal)).view;
      const initial = await readSession();
      const { windowToken, contentRevision: expectedRevision, totalChars } = initial;
      const base = { source: { kind: "flow", channelId: sessionId }, windowToken, expectedRevision };
      const flush = {
        hostChannelId: sessionId, authUser: ownerAuth, actor: sessionActor, opId: randomUUID(), session: {},
        changes: [
          { span: { ...base, from: 0, to: 5, expectedText: "First" }, insertText: "A" },
          { span: { ...base, from: 7, to: 13, expectedText: "Second" }, insertText: "B" },
          { span: { ...base, from: totalChars, to: totalChars, appendAtTail: true, expectedText: "" }, insertText: "C" },
        ],
      };
      // Fail after both mutations, at receipt persistence. A retry must see the old head.
      await f.run(`CREATE FUNCTION reject_session_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.idempotency_key = 'doc-tx:${flush.opId}' THEN RAISE EXCEPTION 'flush injection'; END IF; RETURN NEW; END $$`);
      await f.run(`CREATE TRIGGER reject_flush BEFORE INSERT ON data.idempotency_keys
        FOR EACH ROW EXECUTE FUNCTION reject_session_receipt()`);
      await assert.rejects(executeDocumentSessionChanges(env, flush), /flush injection/u);
      await f.run("DROP TRIGGER reject_flush ON data.idempotency_keys");
      assert.deepEqual((await readSession()).windowToken, windowToken);
      assert.equal((await readSession()).text, initial.text);
      const saved = await executeDocumentSessionChanges(env, flush);
      assert.equal((await readSession()).text, "A\n\nB\n\nC");
      assert.equal(saved.results[0].updatedBlocks.length, 3);
      assert.equal((await executeDocumentSessionChanges(env, flush)).reused, true);
      assert.deepEqual((await readSession()).windowToken, saved.results[0].windowToken);
      await undoUnifiedDocumentTransaction(env, {
        hostChannelId: sessionId, authUser: ownerAuth, actor: sessionActor,
        request: { opId: randomUUID(), undo: saved.undo },
      });
      assert.equal((await readSession()).text, initial.text);

      // 5) Full storage cutover proof: backfill legacy channel rows -> switch storage_mode='document'
      //    -> read independently from data.channel_document_blocks (ZERO data.messages reads!)
      //    -> verify byte-for-byte text/windowToken/attachment parity, legacy #doc:<id> & #seq links,
      //    and fail-closed read permission enforcement!
      const beforeCutover = await readProjectedFlow(env, mediaChannel, { kind: "user", id: ownerId });
      const cutover = await storageCutover.cutoverChannelToDocumentStorage(env, {
        channelId: mediaChannel,
        principal: { kind: "user", id: ownerId },
      });
      assert.ok(cutover.backfilledBlocks >= 2);
      assert.equal(cutover.verifiedChars, beforeCutover.view.totalChars);

      const cutoverRead = await storageCutover.readChannelDocumentWindowFromBlocks(env, {
        channelId: mediaChannel,
        principal: { kind: "user", id: ownerId },
        limit: 80,
      });
      assert.equal(cutoverRead.cutover, true);
      const independentWindow = projectChannelDocumentWindow(
        mediaChannel,
        cutoverRead.payload.messages ?? [],
        Boolean(cutoverRead.payload.hasMore),
        { contentRevision: cutoverRead.payload.contentAuthority?.contentRevision ?? 0 },
      );
      assert.equal(independentWindow.view.text, beforeCutover.view.text);
      assert.deepEqual(independentWindow.view.windowToken, beforeCutover.view.windowToken);
      assert.equal(independentWindow.view.blocks?.some((b) => (b.attachments?.length ?? 0) > 0), true);

      // Legacy #doc:<blockId> and #<seq> links resolve strictly from data.channel_document_blocks!
      const byBlockId = await storageCutover.resolveChannelDocumentLegacyLink(env, {
        channelId: mediaChannel,
        principal: { kind: "user", id: ownerId },
        blockId: "med-1",
      });
      assert.equal(byBlockId?.blockId, "med-1");
      assert.ok(byBlockId?.legacySequence && byBlockId.legacySequence >= 1);
      const byLegacySeq = await storageCutover.resolveChannelDocumentLegacyLink(env, {
        channelId: mediaChannel,
        principal: { kind: "user", id: ownerId },
        legacySequence: byBlockId.legacySequence,
      });
      assert.equal(byLegacySeq?.blockId, "med-1");

      // Non-member reader is refused fail-closed on data.channel_document_blocks read!
      const rogueId = `rogue-${randomUUID().slice(0, 8)}`;
      await assert.rejects(
        storageCutover.readChannelDocumentWindowFromBlocks(env, {
          channelId: mediaChannel,
          principal: { kind: "user", id: rogueId },
          limit: 80,
        }),
        (err) => err?.status === 404 || err?.status === 403 || err?.code === "channel_not_found",
      );
    } finally {
      await f.close();
    }
  },
);

// The cutover suite seeds legacy SQL rows. Exercise the real create command
// here, before any editor ticket could repair a missing or incomplete head.
integration("new Flows start at document revision zero and preserve silent prose and card boundaries", async () => {
  const f = await isolatedPostgres("flow_creation", { shard: true });
  const env = makeIsolatedEnv(f);
  const spaceId = "flow-space", channelId = "fresh";
  const principal = { kind: "user", id: "owner" };
  const repo = new PostgresSpaceControlRepository(f.session, "shard-0");
  const create = (id, mode, extra = {}) => repo.createChannel({
    requestId: randomUUID(), commandId: `create-${id}`, spaceId, channelId: id, name: id, mode, principal, ...extra,
  });
  const read = (options = {}) => readSelectionHistory(env, { channelId, principal, limit: 1, ...options });
  const append = (messageId, body, extra = {}) => postgresMessageAppend(env, channelId, {
    channelId, principal, commandId: `append-${messageId}`, messageId, body, ...extra,
  });
  try {
    await seedIsolatedChannel(f, { spaceId, channelId: "legacy", members: [
      { ...makeAuthUser("owner"), role: "owner" }, { ...makeAuthUser("member"), role: "member" },
    ] });
    await assert.rejects(create("denied", "closed", { creatorAgentInstanceId: "absent" }),
      error => error.code === "forbidden");
    const created = await create(channelId, "closed");
    await create("public", "open");
    const heads = await f.run(`SELECT channel_id, storage_mode, content_revision::int, cutover_revision::int,
        cutover_at = created_at AS at_creation FROM data.channel_documents
      LEFT JOIN data.channels USING (space_id, channel_id) WHERE space_id = $1 ORDER BY channel_id`, [spaceId]);
    assert.deepEqual(heads, [channelId, "public"].map(channel_id => ({
      channel_id, storage_mode: "document", content_revision: 0, cutover_revision: 0, at_creation: true,
    })));
    assert.equal((await read({ channelId: "legacy" })).documentStorage, undefined);
    await assert.rejects(read({ principal: { kind: "user", id: "member" } }), error => error.status === 404);
    const empty = await read();
    assert.equal(empty.documentStorage, true);
    assert.equal(empty.historyHeadSequence, 0);
    assert.deepEqual(empty.messages, []);

    const body = "@codex 历史记录 📝";
    const [imported, opening] = await Promise.all([
      append("import", body, { importedAuthor: { source: "slack", id: "U123", name: "Ada" } }),
      read(),
    ]);
    assert.equal(opening.historyHeadSequence, opening.messages.length);
    assert.equal(imported.attentionTargetCount, 0);
    const first = await read();
    assert.equal(first.historyHeadSequence, 1);
    assert.equal(first.messages[0].body, body);

    await Promise.all([
      append("card", "Choose", { residual: { appMetadata: { xmatrixQuestionnaire: { requestKey: "choice" } } } }),
      create(channelId, "closed").then(replay => assert.deepEqual(replay, created)),
    ]);
    const tail = await read();
    assert.equal(tail.documentStorage, true);
    assert.equal(tail.historyHeadSequence, 2);
    assert.equal(tail.hasMore, true);
    assert.equal(projectHistoryPayloadWindow(channelId, tail).view.blocks[0].editable, false);
    const earlier = await read({ beforePosition: tail.messages[0].position, beforeMessageId: "card" });
    assert.deepEqual(earlier.messages, first.messages);
    assert.equal(earlier.contentAuthority.contentRevision, tail.contentAuthority.contentRevision);
    await postgresMessageMutation(env, "edit-message", {
      channelId, principal, commandId: "edit-import", messageId: "import", baseBody: body, body: "Corrected",
    });
    await create(channelId, "closed");
    const edited = await read({ limit: 2 });
    assert.equal(edited.contentAuthority.contentRevision, 1);
    assert.equal(edited.messages[0].body, "Corrected");
    await postgresMessageMutation(env, "message-reaction", {
      channelId, principal, commandId: "react", messageId: "import", emoji: "👍",
    });
    assert.equal((await read({ limit: 2 })).messages[0].entityVersion, 3);
    await postgresMessageMutation(env, "delete-message", {
      channelId, principal, commandId: "delete-card", messageId: "card",
    });
    const tombstone = await storageCutover.resolveChannelDocumentLegacyLink(env, { channelId, principal, blockId: "card" });
    assert.equal(tombstone, null);
    assert.deepEqual(await f.run(`SELECT body, metadata_json FROM data.channel_document_blocks
      WHERE space_id=$1 AND channel_id=$2 AND block_id='card'`, [spaceId, channelId]), [{ body: "", metadata_json: {} }]);
  } finally { await f.close(); }
});

integration(
  "Storage cutover verifies >200 blocks inside the locked tx, serializes concurrent writes, serves old windows, and mirrors post-cutover legacy client writes",
  async () => {
    const f = await isolatedPostgres("document_storage_cutover_v2", { shard: true });
    const spaceId = "space-cutover";
    const channelId = "ch-cutover";
    const ownerId = "owner-cutover";
    const env = makeIsolatedEnv(f);
    const principal = { kind: "user", id: ownerId };
    const ownerSnapshot = { id: ownerId, kind: "user", name: "Owner" };
    try {
      await seedIsolatedChannel(f, {
        spaceId,
        channelId,
        members: [{ id: ownerId, role: "owner", email: "owner-cutover@example.test", name: "Owner" }],
      });

      // 1) Seed 240 blocks (>200!) into a hybrid channel, including an attachment-bearing block at #235.
      const TOTAL_BLOCKS = 240;
      for (let i = 1; i <= TOTAL_BLOCKS; i += 1) {
        const blockId = `bulk-${String(i).padStart(3, "0")}`;
        await postgresMessageAppend(env, channelId, {
          commandId: `seed-${blockId}-${randomUUID()}`,
          messageId: blockId,
          principal,
          senderKind: "user",
          senderId: ownerId,
          senderSnapshot: ownerSnapshot,
          body: `Paragraph ${String(i).padStart(3, "0")} body text`,
          ...(i === 235
            ? {
                authorityRootUserId: ownerId,
                sealedAttachments: [
                  {
                    id: "att-235",
                    objectKey: `spaces/${spaceId}/channels/${channelId}/att-235.png`,
                    contentHash: "e".repeat(64),
                    size: 1234,
                    mimeType: "image/png",
                    name: "shot-235.png",
                  },
                ],
              }
            : {}),
        });
      }

      // 2) Concurrent writes while cutover runs: cutover holds channel + revision + move locks
      //    so concurrent append, legacy edit, and move serialize cleanly with ZERO lost writes or deadlocks!
      const [cutoverRes, concurrentAppend, concurrentEdit, concurrentMove] = await Promise.all([
        storageCutover.cutoverChannelToDocumentStorage(env, {
          channelId,
          principal,
        }),
        postgresMessageAppend(env, channelId, {
          commandId: `conc-append-${randomUUID()}`,
          messageId: "bulk-241",
          principal,
          senderKind: "user",
          senderId: ownerId,
          senderSnapshot: ownerSnapshot,
          body: "Paragraph 241 concurrent append",
        }),
        postgresMessageMutation(env, "edit-message", {
          channelId,
          messageId: "bulk-010",
          commandId: `conc-edit-${randomUUID()}`,
          principal,
          body: "Paragraph 010 concurrently edited",
          baseBody: "Paragraph 010 body text",
        }),
        postgresMessageMove(env, "move-message", {
          channelId,
          messageId: "bulk-020",
          commandId: `conc-move-${randomUUID()}`,
          principal,
          afterMessageId: "bulk-005",
        }),
      ]);
      assert.ok(cutoverRes.backfilledBlocks >= TOTAL_BLOCKS);
      assert.ok(cutoverRes.verifiedChars > 4000);
      assert.equal(concurrentAppend.messageId, "bulk-241");
      assert.equal(concurrentEdit.messageId, "bulk-010");
      assert.equal(concurrentMove.messageId, "bulk-020");

      // Verify full-document parity unit check catches a 1-char mismatch at block #235 (>200!).
      const allCutoverBlocks = await f.run(
        `SELECT * FROM data.channel_document_blocks
         WHERE space_id = $1 AND channel_id = $2 AND archived_at IS NULL
         ORDER BY (position COLLATE "C") ASC, (block_id COLLATE "C") ASC`,
        [spaceId, channelId],
      );
      assert.equal(allCutoverBlocks.length, TOTAL_BLOCKS + 1);
      const mappedActual = allCutoverBlocks.map((r) => ({
        blockId: String(r.block_id),
        position: String(r.position),
        legacySequence: Number(r.legacy_sequence),
        blockKind: String(r.block_kind),
        body: String(r.body),
        entityVersion: Number(r.entity_version),
        authorKind: String(r.author_kind),
        authorId: String(r.author_id),
        attachments: Array.isArray(r.attachments_json) ? r.attachments_json : [],
        metadata: r.metadata_json ?? {},
        archivedAt: null,
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
      }));
      const corrupted = mappedActual.map((b) =>
        b.blockId === "bulk-235" ? { ...b, body: `${b.body}!` } : b,
      );
      assert.throws(
        () =>
          storageCutover.verifyFullCutoverParity({
            channelId,
            contentRevision: cutoverRes.cutoverRevision,
            expectedBlocks: mappedActual,
            legacyMessages: mappedActual.map((b) => ({
              messageId: b.blockId,
              sequence: b.legacySequence,
              position: b.position,
              entityVersion: b.entityVersion,
              authorKind: b.authorKind,
              messageKind: "xmatrix.message.text",
              body: b.body,
              attachments: b.attachments,
              hasAttachments: b.attachments.length > 0,
            })),
            verifiedBlocks: corrupted,
          }),
        /parity mismatch/u,
      );

      // 3) Old windows read strictly from data.channel_document_blocks (ZERO data.messages reads!)
      //    match postgresMessageHistory / readSelectionHistory byte-for-byte!
      // 3a) Tail window (80 blocks)
      const tailFromBlocks = await storageCutover.readChannelDocumentWindowFromBlocks(env, {
        channelId,
        principal,
        limit: 80,
      });
      const tailFromMessages = await postgresMessageHistory(env, {
        channelId,
        principal,
        order: "position",
        limit: 80,
      });
      assert.equal(tailFromBlocks.cutover, true);
      assert.equal(tailFromBlocks.payload.hasMore, tailFromMessages.hasMore);
      assert.equal(tailFromBlocks.payload.historyHeadSequence, tailFromMessages.historyHeadSequence);
      assert.equal(
        tailFromBlocks.payload.contentAuthority?.contentRevision,
        tailFromMessages.contentAuthority?.contentRevision,
      );
      const tailProjBlocks = projectChannelDocumentWindow(
        channelId,
        tailFromBlocks.payload.messages ?? [],
        Boolean(tailFromBlocks.payload.hasMore),
        { contentRevision: tailFromBlocks.payload.contentAuthority?.contentRevision ?? 0 },
      );
      const tailProjMessages = projectChannelDocumentWindow(
        channelId,
        tailFromMessages.messages ?? [],
        Boolean(tailFromMessages.hasMore),
        { contentRevision: tailFromMessages.contentAuthority?.contentRevision ?? 0 },
      );
      assert.equal(tailProjBlocks.view.text, tailProjMessages.view.text);
      assert.deepEqual(tailProjBlocks.view.windowToken, tailProjMessages.view.windowToken);
      assert.ok(tailProjBlocks.view.text.includes("Paragraph 241 concurrent append"));

      // 3b) Older paginated window via beforePosition + beforeMessageId
      const oldestInTail = tailFromBlocks.payload.messages[0];
      const olderFromBlocks = await storageCutover.readChannelDocumentWindowFromBlocks(env, {
        channelId,
        principal,
        limit: 80,
        beforePosition: oldestInTail.position,
        beforeMessageId: oldestInTail.messageId,
      });
      const olderFromMessages = await postgresMessageHistory(env, {
        channelId,
        principal,
        order: "position",
        limit: 80,
        beforePosition: oldestInTail.position,
        beforeMessageId: oldestInTail.messageId,
      });
      assert.equal(olderFromBlocks.cutover, true);
      assert.equal(
        projectChannelDocumentWindow(channelId, olderFromBlocks.payload.messages ?? [], Boolean(olderFromBlocks.payload.hasMore)).view.text,
        projectChannelDocumentWindow(channelId, olderFromMessages.messages ?? [], Boolean(olderFromMessages.hasMore)).view.text,
      );

      // 3c) Legacy beforeSequence cursor
      const seqFromBlocks = await storageCutover.readChannelDocumentWindowFromBlocks(env, {
        channelId,
        principal,
        limit: 50,
        beforeSequence: 120,
      });
      const seqFromMessages = await postgresMessageHistory(env, {
        channelId,
        principal,
        order: "sequence",
        limit: 50,
        beforeSequence: 120,
      });
      assert.equal(seqFromBlocks.cutover, true);
      assert.deepEqual(
        seqFromBlocks.payload.messages.map((m) => m.messageId),
        seqFromMessages.messages.map((m) => m.messageId),
      );

      // 3d) Reverse cross-page documentEndpoints spanning >200 blocks (bulk-230 .. bulk-010)!
      const endpointsFromBlocks = await storageCutover.readChannelDocumentWindowFromBlocks(env, {
        channelId,
        principal,
        limit: 200,
        documentEndpoints: ["bulk-230", "bulk-010"],
      });
      const endpointsFromMessages = await windows.readLegacySelectionHistory(env, {
        channelId,
        principal,
        order: "position",
        limit: 200,
        documentEndpoints: ["bulk-230", "bulk-010"],
      });
      assert.equal(endpointsFromBlocks.cutover, true);
      const epProjBlocks = projectChannelDocumentWindow(
        channelId,
        endpointsFromBlocks.payload.messages ?? [],
        Boolean(endpointsFromBlocks.payload.hasMore),
        { contentRevision: endpointsFromBlocks.payload.contentAuthority?.contentRevision ?? 0 },
      );
      const epProjMessages = projectChannelDocumentWindow(
        channelId,
        endpointsFromMessages.messages ?? [],
        Boolean(endpointsFromMessages.hasMore),
        { contentRevision: endpointsFromMessages.contentAuthority?.contentRevision ?? 0 },
      );
      assert.equal(epProjBlocks.view.text, epProjMessages.view.text);
      assert.deepEqual(epProjBlocks.view.windowToken, epProjMessages.view.windowToken);
      assert.ok(epProjBlocks.view.text.includes("Paragraph 010 concurrently edited"));
      // Verify moved block bulk-020 now sorts right after bulk-005 in data.channel_document_blocks!
      const epIds = endpointsFromBlocks.payload.messages.map((m) => m.messageId);
      assert.equal(epIds.indexOf("bulk-020"), epIds.indexOf("bulk-005") + 1);

      // Nonexistent documentEndpoints fail closed with window_mismatch (409).
      await assert.rejects(
        storageCutover.readChannelDocumentWindowFromBlocks(env, {
          channelId,
          principal,
          limit: 80,
          documentEndpoints: ["missing-a", "missing-b"],
        }),
        (err) => err?.code === "window_mismatch" && err?.status === 409,
      );

      // 4) Post-cutover legacy client writes are immediately reflected in data.channel_document_blocks reads!
      // 4a) Legacy append
      await postgresMessageAppend(env, channelId, {
        commandId: `post-append-${randomUUID()}`,
        messageId: "bulk-242",
        principal,
        senderKind: "user",
        senderId: ownerId,
        senderSnapshot: ownerSnapshot,
        body: "Post-cutover legacy append",
      });
      // 4b) Legacy edit-message
      await postgresMessageMutation(env, "edit-message", {
        channelId,
        messageId: "bulk-242",
        commandId: `post-edit-${randomUUID()}`,
        principal,
        body: "Post-cutover legacy edited body",
        baseBody: "Post-cutover legacy append",
      });
      // 4c) Legacy message-attachment add
      await postgresMessageMutation(env, "message-attachment", {
        channelId,
        messageId: "bulk-242",
        commandId: `post-att-add-${randomUUID()}`,
        action: "add",
        principal,
        actorUserId: ownerId,
        sealedAttachments: [
          {
            id: "att-post-242",
            objectKey: `spaces/${spaceId}/channels/${channelId}/att-post-242.png`,
            contentHash: "f".repeat(64),
            size: 512,
            mimeType: "image/png",
            name: "post-242.png",
          },
        ],
      });
      // 4d) Legacy move (move bulk-242 before bulk-241 -> after bulk-240)
      await postgresMessageMove(env, "move-message", {
        channelId,
        messageId: "bulk-242",
        commandId: `post-move-${randomUUID()}`,
        principal,
        afterMessageId: "bulk-240",
      });

      const afterLegacyWrites = await storageCutover.readChannelDocumentWindowFromBlocks(env, {
        channelId,
        principal,
        limit: 10,
      });
      assert.equal(afterLegacyWrites.cutover, true);
      const tailIdsAfterLegacy = afterLegacyWrites.payload.messages.map((m) => m.messageId);
      assert.deepEqual(tailIdsAfterLegacy.slice(-3), ["bulk-240", "bulk-242", "bulk-241"]);
      const row242 = afterLegacyWrites.payload.messages.find((m) => m.messageId === "bulk-242");
      assert.equal(row242.body, "Post-cutover legacy edited body");
      assert.deepEqual(row242.attachments.map((a) => a.id), ["att-post-242"]);

      // 4e) Legacy move revert + attachment remove + recall-message + delete-message
      await postgresMessageMove(env, "revert-message-move", {
        channelId,
        messageId: "bulk-242",
        commandId: `post-move-revert-${randomUUID()}`,
        principal,
      });
      const afterMoveRevert = await storageCutover.readChannelDocumentWindowFromBlocks(env, {
        channelId,
        principal,
        limit: 10,
      });
      assert.deepEqual(
        afterMoveRevert.payload.messages.map((m) => m.messageId).slice(-3),
        ["bulk-240", "bulk-241", "bulk-242"],
      );
      await postgresMessageMutation(env, "message-attachment", {
        channelId,
        messageId: "bulk-242",
        commandId: `post-att-rm-${randomUUID()}`,
        action: "remove",
        principal,
        attachmentId: "att-post-242",
      });
      const afterAttRemove = await storageCutover.readChannelDocumentWindowFromBlocks(env, {
        channelId,
        principal,
        limit: 10,
      });
      assert.equal(
        afterAttRemove.payload.messages.find((m) => m.messageId === "bulk-242")?.attachments.length,
        0,
      );

      await postgresMessageMutation(env, "recall-message", {
        channelId,
        messageId: "bulk-242",
        commandId: `post-recall-${randomUUID()}`,
        principal,
      });
      await postgresMessageMutation(env, "delete-message", {
        channelId,
        messageId: "bulk-241",
        commandId: `post-delete-${randomUUID()}`,
        principal,
      });
      const afterTombstones = await storageCutover.readChannelDocumentWindowFromBlocks(env, {
        channelId,
        principal,
        limit: 10,
      });
      const tailIdsAfterTombstones = afterTombstones.payload.messages.map((m) => m.messageId);
      assert.equal(tailIdsAfterTombstones.includes("bulk-242"), false);
      assert.equal(tailIdsAfterTombstones.includes("bulk-241"), false);
      assert.equal(tailIdsAfterTombstones.at(-1), "bulk-240");
    } finally {
      await f.close();
    }
  },
);
