import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PostgresSpaceControlRepository } from "@xmatrix/db";
import { integration, isolatedPostgres } from "../../db/test/postgres-database.fixture.mjs";
import { projectChannelDocumentWindow } from "../src/channel-document-adapter.ts";
import * as storageCutover from "../src/channel-document-storage-cutover.ts";
import * as windows from "../src/channel-document-window.ts";
import {
  postgresMessageAppend,
  postgresMessageHistory,
  postgresMessageMove,
  postgresMessageMutation,
} from "../src/postgres-message-authority.ts";
import {
  appendOwnerBlock,
  bulkSeedLegacyChannelMessages,
  makeAuthUser,
  makeIsolatedEnv,
  openDocumentChannelFixture,
  readProjectedFlow,
  seedIsolatedChannel,
} from "./support/document-transactions-postgres.fixture.mjs";

const { readSelectionHistory, projectHistoryPayloadWindow } = windows;

// The cutover suite seeds legacy SQL rows. Exercise the real create command
// here, before any editor ticket could repair a missing or incomplete head.
integration("new Flows start at document revision zero and preserve silent prose and card boundaries", async () => {
  const f = await isolatedPostgres("flow_creation", { shard: true });
  const env = makeIsolatedEnv(f);
  const spaceId = "flow-space",
    channelId = "fresh";
  const principal = { kind: "user", id: "owner" };
  const repo = new PostgresSpaceControlRepository(f.session, "shard-0");
  const create = (id, mode, extra = {}) =>
    repo.createChannel({
      requestId: randomUUID(),
      commandId: `create-${id}`,
      spaceId,
      channelId: id,
      name: id,
      mode,
      principal,
      ...extra,
    });
  const read = (options = {}) => readSelectionHistory(env, { channelId, principal, limit: 1, ...options });
  const append = (messageId, body, extra = {}) =>
    postgresMessageAppend(env, channelId, {
      channelId,
      principal,
      commandId: `append-${messageId}`,
      messageId,
      body,
      ...extra,
    });
  try {
    await seedIsolatedChannel(f, {
      spaceId,
      channelId: "legacy",
      members: [
        { ...makeAuthUser("owner"), role: "owner" },
        { ...makeAuthUser("member"), role: "member" },
      ],
    });
    await assert.rejects(
      create("denied", "closed", { creatorAgentInstanceId: "absent" }),
      (error) => error.code === "forbidden",
    );
    const created = await create(channelId, "closed");
    await create("public", "open");
    const heads = await f.run(
      `SELECT channel_id, storage_mode, content_revision::int, cutover_revision::int,
        cutover_at = created_at AS at_creation FROM data.channel_documents
      LEFT JOIN data.channels USING (space_id, channel_id) WHERE space_id = $1 ORDER BY channel_id`,
      [spaceId],
    );
    assert.deepEqual(
      heads,
      [channelId, "public"].map((channel_id) => ({
        channel_id,
        storage_mode: "document",
        content_revision: 0,
        cutover_revision: 0,
        at_creation: true,
      })),
    );
    assert.equal((await read({ channelId: "legacy" })).documentStorage, undefined);
    await assert.rejects(read({ principal: { kind: "user", id: "member" } }), (error) => error.status === 404);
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
      create(channelId, "closed").then((replay) => assert.deepEqual(replay, created)),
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
      channelId,
      principal,
      commandId: "edit-import",
      messageId: "import",
      baseBody: body,
      body: "Corrected",
    });
    await create(channelId, "closed");
    const edited = await read({ limit: 2 });
    assert.equal(edited.contentAuthority.contentRevision, 1);
    assert.equal(edited.messages[0].body, "Corrected");
    await postgresMessageMutation(env, "message-reaction", {
      channelId,
      principal,
      commandId: "react",
      messageId: "import",
      emoji: "👍",
    });
    assert.equal((await read({ limit: 2 })).messages[0].entityVersion, 3);
    await postgresMessageMutation(env, "delete-message", {
      channelId,
      principal,
      commandId: "delete-card",
      messageId: "card",
    });
    const tombstone = await storageCutover.resolveChannelDocumentLegacyLink(env, {
      channelId,
      principal,
      blockId: "card",
    });
    assert.equal(tombstone, null);
    const excerpt = await windows.readDocumentExcerpt(env, { channelId, principal, limit: 10 });
    assert.deepEqual(excerpt.blocks.map(b => [b.blockId, b.body]), [["import", "Corrected"]]);
    assert.ok(Number.isFinite(Date.parse(excerpt.blocks[0].editedAt)));
    await assert.rejects(windows.readDocumentExcerpt(env, {
      channelId, principal: { kind: "user", id: "member" }, limit: 10,
    }), e => e.status === 404);
    assert.deepEqual(
      await f.run(
        `SELECT body, metadata_json FROM data.channel_document_blocks
      WHERE space_id=$1 AND channel_id=$2 AND block_id='card'`,
        [spaceId, channelId],
      ),
      [{ body: "", metadata_json: {} }],
    );
  } finally {
    await f.close();
  }
});

integration(
  "Storage cutover preserves media attachments, resolves legacy #doc and #seq links, and refuses non-member readers",
  async () => {
    const spaceId = "space-cutover-media";
    const mediaChannel = "ch-cutover-media";
    const ctx = await openDocumentChannelFixture("doc_cutover_media", {
      spaceId,
      channelId: mediaChannel,
      ownerId: "owner",
    });
    const { f, env, ownerId } = ctx;
    try {
      const h1 = "1".repeat(64);
      const h3 = "3".repeat(64);
      const attImg = { id: "att-img", objectKey: `objects/${h1}`, contentHash: h1, size: 1024, mimeType: "image/png", name: "a.png" };
      const attKeep = { id: "att-keep", objectKey: `objects/${h3}`, contentHash: h3, size: 512, mimeType: "image/jpeg", name: "c.jpg" };
      await appendOwnerBlock(ctx, mediaChannel, "med-1", "Alpha ![a](attachment:1) ![c](attachment:2) end", {
        sealedAttachments: [attImg, attKeep],
        authorityRootUserId: ownerId,
      });
      await appendOwnerBlock(ctx, mediaChannel, "med-2", "Appended tail block");

      const excerpt = () => windows.readDocumentExcerpt(env, {
        channelId: mediaChannel, principal: { kind: "user", id: ownerId }, limit: 2,
      }).then(view => view.blocks.map(b => [b.blockId, b.body]));
      const before = await excerpt();
      assert.equal(before.length, 2);
      const beforeCutover = await readProjectedFlow(env, mediaChannel, { kind: "user", id: ownerId });
      const cutover = await storageCutover.cutoverChannelToDocumentStorage(env, {
        channelId: mediaChannel,
        principal: { kind: "user", id: ownerId },
      });
      assert.ok(cutover.backfilledBlocks >= 2);
      assert.deepEqual(await excerpt(), before);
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
    const placement = { spaceId, shardId: "shard-0", placementEpoch: 1 };
    const deps = { database: f.session, placement, spaceId };
    try {
      await seedIsolatedChannel(f, {
        spaceId,
        channelId,
        members: [{ id: ownerId, role: "owner", email: "owner-cutover@example.test", name: "Owner" }],
      });

      // 1) Seed 240 blocks (>200!) into a hybrid channel, including an attachment-bearing block at #235.
      //    Encode real Relay V2 payloads and bulk-insert non-attachment rows in one SQL statement while
      //    exercising real postgresMessageAppend for #1, attachment-bearing #235, and tail #240.
      const TOTAL_BLOCKS = 240;
      const blockIdOf = (seq) => `bulk-${String(seq).padStart(3, "0")}`;
      const bodyOf = (seq) => `Paragraph ${String(seq).padStart(3, "0")} body text`;
      await postgresMessageAppend(
        env,
        channelId,
        {
          commandId: `seed-bulk-001-${randomUUID()}`,
          messageId: blockIdOf(1),
          principal,
          senderKind: "user",
          senderId: ownerId,
          senderSnapshot: ownerSnapshot,
          body: bodyOf(1),
        },
        deps,
      );
      await bulkSeedLegacyChannelMessages(f, {
        spaceId,
        channelId,
        senderKind: "user",
        senderId: ownerId,
        senderSnapshot: ownerSnapshot,
        startSeq: 2,
        endSeq: 234,
        messageIdOf: blockIdOf,
        bodyOf,
      });
      await postgresMessageAppend(
        env,
        channelId,
        {
          commandId: `seed-bulk-235-${randomUUID()}`,
          messageId: blockIdOf(235),
          principal,
          senderKind: "user",
          senderId: ownerId,
          senderSnapshot: ownerSnapshot,
          body: bodyOf(235),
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
        },
        deps,
      );
      await bulkSeedLegacyChannelMessages(f, {
        spaceId,
        channelId,
        senderKind: "user",
        senderId: ownerId,
        senderSnapshot: ownerSnapshot,
        startSeq: 236,
        endSeq: 239,
        messageIdOf: blockIdOf,
        bodyOf,
      });
      await postgresMessageAppend(
        env,
        channelId,
        {
          commandId: `seed-bulk-240-${randomUUID()}`,
          messageId: blockIdOf(TOTAL_BLOCKS),
          principal,
          senderKind: "user",
          senderId: ownerId,
          senderSnapshot: ownerSnapshot,
          body: bodyOf(TOTAL_BLOCKS),
        },
        deps,
      );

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
      const corrupted = mappedActual.map((b) => (b.blockId === "bulk-235" ? { ...b, body: `${b.body}!` } : b));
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
        projectChannelDocumentWindow(
          channelId,
          olderFromBlocks.payload.messages ?? [],
          Boolean(olderFromBlocks.payload.hasMore),
        ).view.text,
        projectChannelDocumentWindow(channelId, olderFromMessages.messages ?? [], Boolean(olderFromMessages.hasMore)).view
          .text,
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

      const excerpt = await windows.readDocumentExcerpt(env, { channelId, principal, limit: 2 });
      assert.deepEqual(excerpt.blocks.map(b => b.blockId), ["bulk-242", "bulk-241"]);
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
      assert.deepEqual(
        row242.attachments.map((a) => a.id),
        ["att-post-242"],
      );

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
      assert.equal(afterAttRemove.payload.messages.find((m) => m.messageId === "bulk-242")?.attachments.length, 0);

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
