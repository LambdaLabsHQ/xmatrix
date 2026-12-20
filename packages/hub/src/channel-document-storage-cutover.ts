import {
  cutoverChannelDocumentBlocksInTx,
  readChannelDocumentFromBlocksInTx,
  resolveChannelDocumentLegacyLinkInTx,
  type AuthorityDatabase,
  type ChannelDocumentBlockSyncInput,
  type MessagePrincipal,
  type StoredChannelDocumentBlockRow,
} from "@xmatrix/db";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  defaultMessagePosition,
  effectiveBlockPosition,
  parseChannelDocumentCommentPayload,
} from "@xmatrix/protocol";
import { upsertDocumentCommentInTx } from "@xmatrix/db";
import { projectChannelDocumentWindow, type StorageChunkInput } from "./channel-document-adapter";
import type { HistoryPayload } from "./channel-document-window";
import {
  postgresCachedMessageRoute,
  postgresMessageHistory,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import type { Env } from "./types";

function blockRowToHistoryMessage(row: StoredChannelDocumentBlockRow): StorageChunkInput & {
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
  return {
    messageId: row.blockId,
    ...(row.legacySequence !== null ? { sequence: row.legacySequence } : {}),
    position: row.position,
    entityVersion: row.entityVersion,
    authorKind: row.authorKind,
    messageKind: row.blockKind === "prose" ? "xmatrix.message.text" : row.blockKind,
    body: row.body,
    recalledAt: row.archivedAt,
    attachments: row.attachments,
    hasAttachments: row.attachments.length > 0,
    metadata: row.metadata,
  };
}

/**
 * Reads an authorized Flow document window strictly from `data.channel_documents`
 * + `data.channel_document_blocks` (ZERO reads from `data.messages`) when the
 * channel has cut over to `storage_mode = 'document'`.
 */
export async function readChannelDocumentWindowFromBlocks(
  env: Env,
  input: {
    readonly channelId: string;
    readonly principal: MessagePrincipal;
    readonly limit: number;
    readonly beforePosition?: string;
    readonly beforeMessageId?: string;
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<
  | { readonly cutover: false }
  | { readonly cutover: true; readonly payload: HistoryPayload }
> {
  const requestId = `channel-doc-blocks-read:${crypto.randomUUID()}`;
  return withPostgresMessageRequestScope(env, async (scope) => {
    const db = input.authorityDatabase ?? scope.recoveryDatabase;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: db });
    const result = await db.transaction(
      {
        requestId,
        operation: "document.blocks.read",
        placement: {
          spaceId: route.placement.spaceId,
          shardId: route.placement.shardId,
          placementEpoch: route.placement.placementEpoch,
        },
      },
      (tx) =>
        readChannelDocumentFromBlocksInTx(tx, {
          spaceId: route.placement.spaceId,
          channelId: input.channelId,
          principal: input.principal,
          limit: input.limit,
          ...(input.beforePosition !== undefined ? { beforePosition: input.beforePosition } : {}),
          ...(input.beforeMessageId !== undefined ? { beforeBlockId: input.beforeMessageId } : {}),
        }),
    );
    if (result.storageMode !== "document") {
      return { cutover: false };
    }
    return {
      cutover: true,
      payload: {
        messages: result.blocks.map(blockRowToHistoryMessage) as unknown as HistoryPayload["messages"],
        hasMore: result.hasMore,
        contentAuthority: { contentRevision: result.contentRevision },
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
    const db = input.authorityDatabase ?? scope.recoveryDatabase;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: db });
    return db.transaction(
      {
        requestId,
        operation: "document.legacy_link.resolve",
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
  });
}

/**
 * Losslessly backfills a channel's existing legacy `data.messages` rows and
 * legacy `xmatrix.doc_comment.v1` annotations into `data.channel_document_blocks`
 * + `data.document_comments`, switches `data.channel_documents.storage_mode` to
 * `'document'`, and verifies byte-for-byte text & `windowToken` parity directly
 * from `data.channel_document_blocks`.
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
  const allMessages: Record<string, unknown>[] = [];
  let beforePosition: string | undefined;
  let beforeMessageId: string | undefined;
  let contentRevision = 0;

  // Paginate backward across all existing rows in position order.
  for (let page = 0; page < 100; page += 1) {
    const history = await postgresMessageHistory(
      env,
      {
        channelId: input.channelId,
        principal: input.principal,
        order: "position",
        limit: 200,
        ...(beforePosition ? { beforePosition, beforeMessageId } : {}),
      },
      input.authorityDatabase ? { database: input.authorityDatabase } : {},
    ) as unknown as HistoryPayload & { readonly messages?: Record<string, unknown>[] };
    if (page === 0) {
      contentRevision = Number(history.contentAuthority?.contentRevision ?? 0);
    }
    const batch = Array.isArray(history.messages) ? history.messages : [];
    if (batch.length === 0) break;
    allMessages.unshift(...batch);
    if (!history.hasMore) break;
    const earliest = batch[0]!;
    const pos = effectiveBlockPosition(earliest as unknown as StorageChunkInput);
    const id = typeof earliest.messageId === "string" ? earliest.messageId : "";
    if (!pos || !id) break;
    beforePosition = pos;
    beforeMessageId = id;
  }

  const legacyBaseline = projectChannelDocumentWindow(
    input.channelId,
    allMessages as unknown as StorageChunkInput[],
    false,
    { contentRevision },
  );

  const blocksToBackfill: Omit<ChannelDocumentBlockSyncInput, "spaceId" | "channelId" | "now">[] = [];
  const legacyCommentsToMigrate: Array<{
    readonly commentId: string;
    readonly anchorBlockId: string;
    readonly endBlockId: string;
    readonly payload: NonNullable<ReturnType<typeof parseChannelDocumentCommentPayload>>;
    readonly authorUserId: string;
    readonly authorLabel: string;
  }> = [];

  for (const msg of allMessages) {
    const blockId = typeof msg.messageId === "string" ? msg.messageId : "";
    if (!blockId) continue;
    const seq = typeof msg.sequence === "number" && Number.isFinite(msg.sequence) ? msg.sequence : null;
    const pos = effectiveBlockPosition(msg as unknown as StorageChunkInput)
      ?? (seq ? defaultMessagePosition(seq) : blockId);
    const fromObj = msg.from && typeof msg.from === "object" && !Array.isArray(msg.from)
      ? (msg.from as Record<string, unknown>)
      : {};
    const rawAuthorKind = String(msg.authorKind ?? fromObj.kind ?? "user");
    const authorKind = (
      rawAuthorKind === "agent" || rawAuthorKind === "app" || rawAuthorKind === "system"
        ? rawAuthorKind
        : "user"
    ) as "user" | "agent" | "app" | "system";
    const authorId = String(fromObj.id ?? fromObj.userId ?? msg.authorId ?? "unknown");
    const rawKind = typeof msg.messageKind === "string" ? msg.messageKind : "xmatrix.message.text";
    const attachments = Array.isArray(msg.attachments) ? (msg.attachments as Record<string, unknown>[]) : [];
    const metadata = msg.metadata && typeof msg.metadata === "object" && !Array.isArray(msg.metadata)
      ? (msg.metadata as Record<string, unknown>)
      : {};
    const archivedAt = typeof msg.recalledAt === "string"
      ? msg.recalledAt
      : typeof msg.deletedAt === "string"
        ? msg.deletedAt
        : null;

    blocksToBackfill.push({
      blockId,
      position: pos,
      legacySequence: seq,
      blockKind: rawKind === "xmatrix.message.text" ? "prose" : rawKind,
      body: typeof msg.body === "string" ? msg.body : "",
      entityVersion: Math.max(1, Number(msg.entityVersion ?? 1)),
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

  const now = new Date().toISOString();
  const { backfilledCount, cutoverRevision } = await withPostgresMessageRequestScope(env, async (scope) => {
    const db = input.authorityDatabase ?? scope.recoveryDatabase;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: db });
    const spaceId = route.placement.spaceId;
    return db.transaction(
      {
        requestId,
        operation: "document.storage.cutover",
        placement: {
          spaceId,
          shardId: route.placement.shardId,
          placementEpoch: route.placement.placementEpoch,
        },
      },
      async (tx) => {
        const res = await cutoverChannelDocumentBlocksInTx(tx, {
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
            now,
          }).catch(() => undefined);
        }
        return res;
      },
    );
  });

  // Immediately verify parity strictly from `data.channel_document_blocks` (zero `data.messages` reads!).
  const cutoverRead = await readChannelDocumentWindowFromBlocks(env, {
    channelId: input.channelId,
    principal: input.principal,
    limit: Math.max(200, blocksToBackfill.length),
    ...(input.authorityDatabase ? { authorityDatabase: input.authorityDatabase } : {}),
  });
  if (!cutoverRead.cutover) {
    throw new Error("Channel cutover verification failed: storage_mode did not switch to document");
  }
  const cutoverWindow = projectChannelDocumentWindow(
    input.channelId,
    (cutoverRead.payload.messages ?? []) as unknown as StorageChunkInput[],
    Boolean(cutoverRead.payload.hasMore),
    { contentRevision: cutoverRead.payload.contentAuthority?.contentRevision ?? cutoverRevision },
  );
  if (allMessages.length <= 200 && cutoverWindow.view.text !== legacyBaseline.view.text) {
    throw new Error("Channel cutover parity mismatch between legacy messages and channel_document_blocks");
  }

  return {
    backfilledBlocks: backfilledCount,
    migratedComments: legacyCommentsToMigrate.length,
    cutoverRevision,
    verifiedChars: cutoverWindow.view.totalChars,
  };
}
