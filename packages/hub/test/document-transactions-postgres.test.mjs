import { DocumentFlushRejected } from "../src/document-flush-rejection.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PostgresPageRepository } from "@xmatrix/db";
import { integration } from "../../db/test/postgres-database.fixture.mjs";
import { messageMutationActor } from "../src/agent-run-channel-delegation.ts";
import {
  DocumentTransactionHttpError,
  executeUnifiedDocumentTransaction,
  executeDocumentSessionChanges,
  undoUnifiedDocumentTransaction,
} from "../src/document-transactions.ts";
import { postgresMessageAppend } from "../src/postgres-message-authority.ts";
import {
  appendOwnerBlock,
  openDocumentChannelFixture,
  readProjectedFlow,
  seedExtraChannel,
} from "./support/document-transactions-postgres.fixture.mjs";

integration(
  "unified document transactions commit and undo Flow + embedded Memory Page atomically, replay idempotently, and roll back on 403/409",
  async () => {
    const spaceId = "space-doc";
    const channelId = "ch-doc";
    const ctx = await openDocumentChannelFixture("unified_doc_tx", {
      spaceId,
      channelId,
      ownerId: "owner",
      viewerId: "viewer-page",
    });
    const { f, env, deps, ownerId, viewerId, ownerAuth, viewerAuth } = ctx;

    try {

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
              blockId: "m-alpha",
              tokenStart: initialFlow.view.blocks[0].transclusions[0].tokenStart,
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
        await assert.rejects(
          executeUnifiedDocumentTransaction(env, {
            ...byOwner,
            request: { ...txRequest, opId: randomUUID(), spans },
          }),
          (err) => err.status === 409 && err.code === code,
        );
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
      await assert.rejects(
        executeUnifiedDocumentTransaction(env, {
          ...byOwner,
          request: {
            opId: randomUUID(),
            insertText: "first",
            spans: [
              {
                source: { kind: "flow", channelId },
                from: 0,
                to: 0,
                expectedText: "",
                windowToken: clearedFlow.view.windowToken,
                expectedRevision: clearedFlow.view.contentRevision,
              },
              { source: embedded.source, expectedRevision: 1, from: 0, to: 1, expectedText: "#" },
            ],
          },
        }),
        (err) => err.status === 409 && err.code === "window_mismatch",
      );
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
    } finally {
      await f.close();
    }
  },
);

integration(
  "media-bearing cross-block merges preserve surviving attachments, reject forged undos, and support tail appends and atomic session flushes",
  async () => {
    const spaceId = "space-doc-media";
    const mediaChannel = "ch-media";
    const ctx = await openDocumentChannelFixture("unified_doc_media_flush", {
      spaceId,
      channelId: mediaChannel,
      ownerId: "owner",
    });
    const { f, env, deps, ownerId, ownerAuth } = ctx;

    try {
      // Media-bearing cross-block merge deletes ONLY removeAttachmentIds, migrates surviving attachments
      // atomically, and restores deleted attachments on grouped undo.
      const h1 = "1".repeat(64);
      const h2 = "2".repeat(64);
      const h3 = "3".repeat(64);
      const attImg = { id: "att-img", objectKey: `objects/${h1}`, contentHash: h1, size: 1024, mimeType: "image/png", name: "a.png" };
      const attVid = { id: "att-vid", objectKey: `objects/${h2}`, contentHash: h2, size: 4096, mimeType: "video/mp4", name: "b.mp4" };
      const attKeep = { id: "att-keep", objectKey: `objects/${h3}`, contentHash: h3, size: 512, mimeType: "image/jpeg", name: "c.jpg" };
      const appendMediaBlock = (messageId, body, sealedAttachments) =>
        appendOwnerBlock(ctx, mediaChannel, messageId, body, { sealedAttachments, authorityRootUserId: ownerId });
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
      await assert.rejects(
        undoUnifiedDocumentTransaction(env, {
          hostChannelId: mediaChannel,
          authUser: ownerAuth,
          actor: mediaActor,
          request: { opId: randomUUID(), undo: forged },
        }),
        (err) => err.code === "invalid_undo",
      );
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
        hostChannelId: mediaChannel,
        authUser: ownerAuth,
        actor: mediaActor,
        request: { opId: randomUUID(), undo: restoredMedia.undo },
      });
      assert.equal(await mediaText(), mergedText);
      assert.equal(
        (await f.run(
          "SELECT attachment_id FROM data.message_attachment_refs WHERE space_id = $1 AND channel_id = $2",
          [spaceId, mediaChannel],
        )).length,
        2,
      );

      // Pure tail append (`appendAtTail: true`) succeeds when tail is a read-only system block without touching it.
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

      // Multi-change document session flush with rollback injection, replay, and undo.
      const sessionId = `flush-${randomUUID().slice(0, 8)}`;
      await seedExtraChannel(f, { spaceId, channelId: sessionId, name: "Section flush" });
      const sessionActor = await messageMutationActor(env, ownerAuth, sessionId);
      for (const body of ["First", "Second"]) {
        await postgresMessageAppend(env, sessionId, {
          commandId: randomUUID(),
          messageId: randomUUID(),
          channelId: sessionId,
          body,
          principal: sessionActor.principal,
          sender: sessionActor.from,
        }, deps);
      }
      const readSession = async () => (await readProjectedFlow(env, sessionId, sessionActor.principal)).view;
      const initial = await readSession();
      const { windowToken, contentRevision: expectedRevision, totalChars } = initial;
      const base = { source: { kind: "flow", channelId: sessionId }, windowToken, expectedRevision };
      const flush = {
        hostChannelId: sessionId,
        authUser: ownerAuth,
        actor: sessionActor,
        opId: randomUUID(),
        session: {},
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
        hostChannelId: sessionId,
        authUser: ownerAuth,
        actor: sessionActor,
        request: { opId: randomUUID(), undo: saved.undo },
      });
      assert.equal((await readSession()).text, initial.text);

      // Distinct operations based on the same revision. Failure of an edit
      // cannot consume the append, including replay after losing its receipt.
      const head = await readSession();
      const current = { ...base, expectedRevision: head.contentRevision, windowToken: head.windowToken };
      const invalid = { ...flush, opId: randomUUID(), changes: [
        { span: { ...current, from: 0, to: 5, expectedText: "Wrong" }, insertText: "Rejected" },
      ] };
      const append = { ...flush, opId: randomUUID(), changes: [
        { span: { ...current, from: head.totalChars, to: head.totalChars, appendAtTail: true, expectedText: "" }, insertText: "Accepted" },
      ] };
      // Missing pinned endpoints fail in the selection read, before opening a transaction.
      const gone = { ...current.windowToken, firstBlockId: randomUUID(), lastBlockId: randomUUID() };
      await assert.rejects(executeDocumentSessionChanges(env, {
        ...invalid, opId: randomUUID(), changes: [
          { ...invalid.changes[0], span: { ...invalid.changes[0].span, windowToken: gone } },
        ],
      }), error => error instanceof DocumentFlushRejected && error.code === "window_mismatch");
      await assert.rejects(executeDocumentSessionChanges(env, invalid), DocumentFlushRejected);
      const receipt = await executeDocumentSessionChanges(env, append);
      assert.equal(receipt.opId, append.opId);
      assert.equal(receipt.results[0].appendedBlockId, append.opId);
      assert.equal(receipt.results[0].updatedBlocks.some((b) => b.blockId === append.opId), true);
      assert.equal((await executeDocumentSessionChanges(env, append)).reused, true);
      assert.equal((await readSession()).text, "First\n\nSecond\n\nAccepted");

      // Session append with scheduleBackground hands live delivery + post-commit dispatch to background without blocking receipt.
      const headAfterAppend = await readSession();
      const bgTasks = [];
      const bgOpId = randomUUID();
      const bgReceipt = await executeDocumentSessionChanges(env, {
        ...flush,
        opId: bgOpId,
        scheduleBackground: (task) => { bgTasks.push(task); },
        changes: [
          {
            span: { ...base, expectedRevision: headAfterAppend.contentRevision, windowToken: headAfterAppend.windowToken, from: headAfterAppend.totalChars, to: headAfterAppend.totalChars, appendAtTail: true, expectedText: "" },
            insertText: "@codex check",
          },
        ],
      });
      assert.equal(bgReceipt.results[0].appendedBlockId, bgOpId);
      assert.ok(bgTasks.length > 0, "expected background post-commit tasks to be scheduled instead of awaited inline");
      await Promise.allSettled(bgTasks);
      assert.equal((await readSession()).text, "First\n\nSecond\n\nAccepted\n\n@codex check");
    } finally {
      await f.close();
    }
  },
);
