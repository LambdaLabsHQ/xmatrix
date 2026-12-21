import {
  cutoverChannelDocumentBlocksInTx,
  lockAndReadLegacyChannelMessagesForCutoverInTx,
  MessageAuthorityError,
  readChannelDocumentFromBlocksInTx,
  resolveChannelDocumentLegacyLinkInTx,
  upsertDocumentCommentInTx,
  type AuthorityDatabase,
  type ChannelDocumentBlockSyncInput,
  type MessagePrincipal,
  type StoredChannelDocumentBlockRow,
} from "@xmatrix/db";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  defaultMessagePosition,
  effectiveBlockPosition,
  isDocumentBlockRecord,
  parseChannelDocumentCommentPayload,
} from "@xmatrix/protocol";
import { projectChannelDocumentWindow, type StorageChunkInput } from "./channel-document-adapter";
import { MAX_DOCUMENT_WINDOW_CHUNKS, type DocumentEnds, type HistoryPayload } from "./channel-document-window";
import {
  postgresCachedMessageRoute,
  postgresProductMessage,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import type { Env } from "./types";

const MAX_CUTOVER_RETRY_ATTEMPTS = 5;
const MAX_SELECTION_HISTORY_BYTES = 4 * 1024 * 1024;

function isRetryableSerializationOrDeadlock(error: unknown): boolean {
  const candidate = error as { code?: unknown; cause?: { code?: unknown } } | null;
  const code = String(candidate?.code ?? candidate?.cause?.code ?? "");
  return code === "40P01" || code === "40001";
}

function blockRowToHistoryMessage(channelId: string, row: StoredChannelDocumentBlockRow): StorageChunkInput & {
  readonly annotations?: readonly Record<string, unknown>[];
  readonly messageId: string;
  readonly sequence?: number;
  readonly position: string;
  readonly entityVersion: number;
  readonly authorKind: string;
  readonly messageKind: string;
  readonly body: string;
  readonly recalledAt: string | null;
  readonly attachments: readonly Record<string, unknown>[];
  readonly metadata: Record<string, unknown>;
} {
  const attachments = row.attachments.map((att) => ({
    ...att,
    ...(typeof att.channelId === "string" ? {} : { channelId }),
    ...(typeof att.messageId === "string" ? {} : { messageId: row.blockId }),
  }));
  return {
    messageId: row.blockId,
    annotations: row.annotations,
    ...(row.legacySequence !== null ? { sequence: row.legacySequence } : {}),
    position: row.position,
    entityVersion: row.entityVersion,
    authorKind: row.authorKind,
    messageKind: row.blockKind === "prose" ? "xmatrix.message.text" : row.blockKind,
    body: row.body,
    recalledAt: row.archivedAt,
    attachments,
    hasAttachments: attachments.length > 0,
    metadata: row.metadata,
  };
}

/**
 * Reads an authorized Flow document window strictly from `data.channel_documents`
 * + `data.channel_document_blocks` (ZERO reads from `data.messages`) when the
 * channel has cut over to `storage_mode = 'document'`.
 * Supports tail reads, `beforePosition`/`beforeMessageId`, `afterPosition`/`afterMessageId`,
 * legacy `beforeSequence`, and multi-page `documentEndpoints` anchored in `COLLATE "C"`
 * order under pinned `contentRevision` and `historyHeadSequence`.
 */
export async function readChannelDocumentWindowFromBlocks(
  env: Env,
  input: {
    readonly channelId: string;
    readonly principal: MessagePrincipal;
    readonly limit: number;
    readonly documentEndpoints?: DocumentEnds;
    readonly beforePosition?: string;
    readonly beforeMessageId?: string;
    readonly afterPosition?: string;
    readonly afterMessageId?: string;
    readonly beforeSequence?: number;
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<
  | { readonly cutover: false }
  | { readonly cutover: true; readonly payload: HistoryPayload }
> {
  const requestId = `channel-doc-blocks-read:${crypto.randomUUID()}`;
  return withPostgresMessageRequestScope(env, async (scope) => {
    const db = input.authorityDatabase ?? scope.database;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: db });
    const placement = {
      spaceId: route.placement.spaceId,
      shardId: route.placement.shardId,
      placementEpoch: route.placement.placementEpoch,
    };

    const readPage = (pageInput: {
      readonly limit: number;
      readonly documentEndpoints?: DocumentEnds;
      readonly beforePosition?: string;
      readonly beforeBlockId?: string;
      readonly afterPosition?: string;
      readonly afterBlockId?: string;
      readonly beforeSequence?: number;
    }) =>
      db.transaction(
        {
          requestId,
          operation: "document.blocks.read",
          // Single-statement placed single_read: capability gate, head, and
          // block window share one MVCC snapshot without BEGIN/COMMIT and
          // automatically recover once on origin disconnects (XMATRIX-HUB-J4).
          statement: "single_read",
          placement,
        },
        (tx) =>
          readChannelDocumentFromBlocksInTx(tx, {
            spaceId: placement.spaceId,
            channelId: input.channelId,
            principal: input.principal,
            ...pageInput,
          }),
      );

    const head = await readPage({
      limit: input.limit,
      ...(input.documentEndpoints ? { documentEndpoints: input.documentEndpoints } : {}),
      ...(input.beforePosition !== undefined ? { beforePosition: input.beforePosition } : {}),
      ...(input.beforePosition !== undefined && input.beforeMessageId !== undefined
        ? { beforeBlockId: input.beforeMessageId }
        : {}),
      ...(input.afterPosition !== undefined ? { afterPosition: input.afterPosition } : {}),
      ...(input.afterPosition !== undefined && input.afterMessageId !== undefined
        ? { afterBlockId: input.afterMessageId }
        : {}),
      ...(input.beforeSequence !== undefined ? { beforeSequence: input.beforeSequence } : {}),
    });
    if (head.storageMode !== "document") {
      return { cutover: false };
    }

    const blocks = [...head.blocks];
    let hasMore = head.hasMore;
    const ends = input.documentEndpoints;
    if (ends) {
      const missing = new Set(ends);
      const mismatch = () =>
        new MessageAuthorityError("window_mismatch", 409, "Selection endpoints moved or the document changed.");
      for (const row of blocks) missing.delete(row.blockId);
      if (missing.size === new Set(ends).size) throw mismatch();
      let bytes = 0;
      while (missing.size > 0) {
        const edge = blocks[0];
        if (!hasMore || !edge) throw mismatch();
        if (bytes === 0) bytes = new TextEncoder().encode(JSON.stringify(blocks)).byteLength;
        const earlier = await readPage({
          limit: MAX_DOCUMENT_WINDOW_CHUNKS,
          beforePosition: edge.position,
          beforeBlockId: edge.blockId,
        });
        if (
          earlier.storageMode !== "document"
          || earlier.blocks.length === 0
          || earlier.contentRevision !== head.contentRevision
          || earlier.historyHeadSequence !== head.historyHeadSequence
          || earlier.blocks.at(-1)?.blockId === edge.blockId
        ) {
          throw mismatch();
        }
        bytes += new TextEncoder().encode(JSON.stringify(earlier.blocks)).byteLength;
        if (bytes > MAX_SELECTION_HISTORY_BYTES) {
          throw new MessageAuthorityError("document_range_too_large", 413, "Selection exceeds the history byte budget.");
        }
        blocks.unshift(...earlier.blocks);
        for (const row of earlier.blocks) missing.delete(row.blockId);
        hasMore = earlier.hasMore;
      }
    }

    return {
      cutover: true,
      payload: {
        messages: blocks.map((row) => blockRowToHistoryMessage(input.channelId, row)) as unknown as HistoryPayload["messages"],
        hasMore,
        historyHeadSequence: head.historyHeadSequence,
        contentAuthority: { contentRevision: head.contentRevision },
      },
    };
  });
}

/**
 * Resolves a legacy `#doc:<blockId>` or `#<seq>` link strictly from
 * `data.channel_document_blocks` under `channelCapabilityCte("message_content_read")`.
 */
export async function resolveChannelDocumentLegacyLink(
  env: Env,
  input: {
    readonly channelId: string;
    readonly principal: MessagePrincipal;
    readonly blockId?: string;
    readonly legacySequence?: number;
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<StoredChannelDocumentBlockRow | null> {
  const requestId = `channel-doc-legacy-link:${crypto.randomUUID()}`;
  return withPostgresMessageRequestScope(env, async (scope) => {
    const db = input.authorityDatabase ?? scope.database;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: db });
    const block = await db.transaction(
      {
        requestId,
        operation: "document.legacy_link.resolve",
        statement: "single_read",
        placement: {
          spaceId: route.placement.spaceId,
          shardId: route.placement.shardId,
          placementEpoch: route.placement.placementEpoch,
        },
      },
      (tx) =>
        resolveChannelDocumentLegacyLinkInTx(tx, {
          spaceId: route.placement.spaceId,
          channelId: input.channelId,
          principal: input.principal,
          ...(input.blockId !== undefined ? { blockId: input.blockId } : {}),
          ...(input.legacySequence !== undefined ? { legacySequence: input.legacySequence } : {}),
        }),
    );
    if (!block || block.archivedAt || !isDocumentBlockRecord({
      messageId: block.blockId, body: block.body, metadata: block.metadata,
    })) return null;
    return block;
  });
}

/**
 * Verifies 100% full-document parity across EVERY block (no 200-block limit)
 * between the decoded legacy `data.messages` snapshot and the persisted
 * `data.channel_document_blocks` snapshot inside the cutover transaction.
 */
export function verifyFullCutoverParity(input: {
  readonly channelId: string;
  readonly contentRevision: number;
  readonly expectedBlocks: readonly Omit<ChannelDocumentBlockSyncInput, "spaceId" | "channelId" | "now">[];
  readonly legacyMessages: readonly StorageChunkInput[];
  readonly verifiedBlocks: readonly StoredChannelDocumentBlockRow[];
}): { readonly verifiedChars: number; readonly activeBlocks: number } {
  const expectedActive = input.expectedBlocks.filter((b) => b.archivedAt === null);
  if (input.verifiedBlocks.length !== expectedActive.length) {
    throw new Error(
      `Channel cutover parity mismatch: expected ${expectedActive.length} active blocks, found ${input.verifiedBlocks.length}`,
    );
  }
  for (let i = 0; i < expectedActive.length; i += 1) {
    const expected = expectedActive[i]!;
    const actual = input.verifiedBlocks[i]!;
    const expectedKind = expected.blockKind ?? "prose";
    const expectedBody = expected.body ?? "";
    const expectedSeq = expected.legacySequence ?? null;
    const expectedAttIds = (expected.attachments ?? []).map((a) => String(a.id ?? ""));
    const actualAttIds = actual.attachments.map((a) => String(a.id ?? ""));
    if (
      actual.blockId !== expected.blockId
      || actual.position !== expected.position
      || actual.legacySequence !== expectedSeq
      || actual.blockKind !== expectedKind
      || actual.body !== expectedBody
      || actual.entityVersion !== expected.entityVersion
      || actualAttIds.length !== expectedAttIds.length
      || actualAttIds.some((id, idx) => id !== expectedAttIds[idx])
    ) {
      throw new Error(
        `Channel cutover block parity mismatch at index ${i} (expected ${expected.blockId}, actual ${actual.blockId})`,
      );
    }
  }

  const legacyBaseline = projectChannelDocumentWindow(
    input.channelId,
    input.legacyMessages,
    false,
    { contentRevision: input.contentRevision },
  );
  const cutoverWindow = projectChannelDocumentWindow(
    input.channelId,
    input.verifiedBlocks.map((row) => blockRowToHistoryMessage(input.channelId, row)),
    false,
    { contentRevision: input.contentRevision },
  );
  if (
    cutoverWindow.view.text !== legacyBaseline.view.text
    || cutoverWindow.view.totalChars !== legacyBaseline.view.totalChars
    || cutoverWindow.chunks.length !== legacyBaseline.chunks.length
    || JSON.stringify(cutoverWindow.view.windowToken) !== JSON.stringify(legacyBaseline.view.windowToken)
  ) {
    throw new Error("Channel cutover full-document projection parity mismatch");
  }
  return {
    verifiedChars: cutoverWindow.view.totalChars,
    activeBlocks: input.verifiedBlocks.length,
  };
}

/**
 * Atomically locks the channel + content revision + move lock, reads EVERY legacy
 * `data.messages` row inside ONE PostgreSQL transaction, backfills ALL blocks into
 * `data.channel_document_blocks` and legacy `xmatrix.doc_comment.v1` annotations into
 * `data.document_comments`, switches `storage_mode` to `'document'`, and verifies
 * 100% full-document parity across ALL blocks (no 200-block limit) BEFORE COMMIT.
 */
export async function cutoverChannelToDocumentStorage(
  env: Env,
  input: {
    readonly channelId: string;
    readonly principal: MessagePrincipal;
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<{
  readonly backfilledBlocks: number;
  readonly migratedComments: number;
  readonly cutoverRevision: number;
  readonly verifiedChars: number;
}> {
  const requestId = `channel-doc-cutover:${crypto.randomUUID()}`;
  return withPostgresMessageRequestScope(env, async (scope) => {
    const db = input.authorityDatabase ?? scope.recoveryDatabase;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: db });
    const spaceId = route.placement.spaceId;
    const placement = {
      spaceId,
      shardId: route.placement.shardId,
      placementEpoch: route.placement.placementEpoch,
    };

    for (let attempt = 1; attempt <= MAX_CUTOVER_RETRY_ATTEMPTS; attempt += 1) {
      const now = new Date().toISOString();
      try {
        return await db.transaction(
          {
            requestId: attempt === 1 ? requestId : `${requestId}:retry:${attempt}`,
            operation: "document.storage.cutover",
            placement,
          },
          async (tx) => {
            const { contentRevision, rows } = await lockAndReadLegacyChannelMessagesForCutoverInTx(tx, {
              spaceId,
              channelId: input.channelId,
              principal: input.principal,
              now,
            });
            const allMessages = rows.map((row) => postgresProductMessage(row));

            const blocksToBackfill: Omit<ChannelDocumentBlockSyncInput, "spaceId" | "channelId" | "now">[] = [];
            const legacyCommentsToMigrate: Array<{
              readonly commentId: string;
              readonly anchorBlockId: string;
              readonly endBlockId: string;
              readonly payload: NonNullable<ReturnType<typeof parseChannelDocumentCommentPayload>>;
              readonly authorUserId: string;
              readonly authorLabel: string;
            }> = [];

            for (let i = 0; i < allMessages.length; i += 1) {
              const msg = allMessages[i]!;
              const rawRow = rows[i]!;
              const blockId = typeof msg.messageId === "string" ? msg.messageId : "";
              if (!blockId) continue;
              const seq = typeof msg.sequence === "number" && Number.isFinite(msg.sequence) ? msg.sequence : null;
              const pos = effectiveBlockPosition(msg as unknown as StorageChunkInput)
                ?? (seq ? defaultMessagePosition(seq) : blockId);
              const fromObj = msg.from && typeof msg.from === "object" && !Array.isArray(msg.from)
                ? (msg.from as Record<string, unknown>)
                : {};
              const rawAuthorKind = String(rawRow.senderKind ?? fromObj.kind ?? "user");
              const authorKind = (
                rawAuthorKind === "agent" || rawAuthorKind === "app" || rawAuthorKind === "system"
                  ? rawAuthorKind
                  : "user"
              ) as "user" | "agent" | "app" | "system";
              const authorId = String(rawRow.senderId ?? fromObj.id ?? fromObj.userId ?? "unknown");
              const rawKind = typeof rawRow.messageKind === "string"
                ? rawRow.messageKind
                : typeof msg.messageKind === "string"
                  ? msg.messageKind
                  : "xmatrix.message.text";
              const attachments = Array.isArray(msg.attachments) ? (msg.attachments as Record<string, unknown>[]) : [];
              const metadata = msg.metadata && typeof msg.metadata === "object" && !Array.isArray(msg.metadata)
                ? (msg.metadata as Record<string, unknown>)
                : {};
              const archivedAt = typeof msg.recalledAt === "string"
                ? msg.recalledAt
                : typeof msg.deletedAt === "string"
                  ? msg.deletedAt
                  : null;
              const entityVersion = Math.max(1, Number(rawRow.entityVersion ?? msg.entityVersion ?? 1));

              blocksToBackfill.push({
                blockId,
                position: pos,
                legacySequence: seq,
                blockKind: rawKind === "xmatrix.message.text" ? "prose" : rawKind,
                body: typeof msg.body === "string" ? msg.body : "",
                entityVersion,
                authorKind,
                authorId,
                attachments,
                metadata,
                archivedAt,
              });

              if (Array.isArray(msg.annotations)) {
                for (const ann of msg.annotations as Record<string, unknown>[]) {
                  if (ann.namespace !== CHANNEL_DOCUMENT_COMMENT_NAMESPACE) continue;
                  const annId = typeof ann.id === "string" ? ann.id : "";
                  const parsed = parseChannelDocumentCommentPayload(ann.payload);
                  if (!annId || !parsed) continue;
                  legacyCommentsToMigrate.push({
                    commentId: annId,
                    anchorBlockId: blockId,
                    endBlockId: parsed.endChunkId ?? blockId,
                    payload: parsed,
                    authorUserId: typeof ann.authorUserId === "string" ? ann.authorUserId : authorId,
                    authorLabel: parsed.authorLabel,
                  });
                }
              }
            }

            const { backfilledCount, cutoverRevision, verifiedBlocks } = await cutoverChannelDocumentBlocksInTx(tx, {
              spaceId,
              channelId: input.channelId,
              contentRevision,
              blocks: blocksToBackfill,
              now,
            });
            for (const cmt of legacyCommentsToMigrate) {
              await upsertDocumentCommentInTx(tx, {
                spaceId,
                channelId: input.channelId,
                commentId: cmt.commentId,
                anchorBlockId: cmt.anchorBlockId,
                endBlockId: cmt.endBlockId,
                crossSource: false,
                sourceSpans: [],
                restrictedPageIds: [],
                payload: cmt.payload,
                authorUserId: cmt.authorUserId,
                authorLabel: cmt.authorLabel,
                expectedVersion: 0,
                ignoreExisting: true,
                now,
              });
            }

            // Full N-block parity verification INSIDE the locked cutover transaction before COMMIT.
            const { verifiedChars } = verifyFullCutoverParity({
              channelId: input.channelId,
              contentRevision: cutoverRevision,
              expectedBlocks: blocksToBackfill,
              legacyMessages: allMessages as unknown as StorageChunkInput[],
              verifiedBlocks,
            });

            return {
              backfilledBlocks: backfilledCount,
              migratedComments: legacyCommentsToMigrate.length,
              cutoverRevision,
              verifiedChars,
            };
          },
        );
      } catch (error) {
        if (attempt < MAX_CUTOVER_RETRY_ATTEMPTS && isRetryableSerializationOrDeadlock(error)) {
          continue;
        }
        throw error;
      }
    }
    throw new Error("Channel storage cutover exhausted serialization retries");
  });
}
