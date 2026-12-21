import {
  CUTOVER_IN_TX_VERIFY_MAX_BLOCKS,
  confirmChannelDocumentCutoverInTx,
  DatabaseCommitUnknownError,
  finalizeChannelDocumentCutoverInTx,
  linkDatabaseFailures,
  lockChannelForDocumentCutoverInTx,
  MessageAuthorityError,
  readChannelCutoverPreflightInTx,
  readChannelDocumentFromBlocksInTx,
  readUnsyncedLegacyMessagesBatchInTx,
  resolveChannelDocumentLegacyLinkInTx,
  retryTransactionBeforeCommit,
  singleReadStatements,
  upsertCutoverBlocksBatchInTx,
  upsertDocumentCommentInTx,
  type AuthorityDatabase,
  type ChannelDocumentBlockSyncInput,
  type CutoverBlockBackfillInput,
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
const MAX_CUTOVER_PASSES = 3;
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

function assertCutoverBlockFieldParity(
  expected: Omit<ChannelDocumentBlockSyncInput, "spaceId" | "channelId" | "now">,
  actual: StoredChannelDocumentBlockRow,
  context: string,
): void {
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
    throw new Error(`Channel cutover block parity mismatch ${context}`);
  }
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
    assertCutoverBlockFieldParity(expected, actual, `at index ${i} (expected ${expected.blockId}, actual ${actual.blockId})`);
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

interface LegacyCommentToMigrate {
  readonly commentId: string;
  readonly anchorBlockId: string;
  readonly endBlockId: string;
  readonly payload: NonNullable<ReturnType<typeof parseChannelDocumentCommentPayload>>;
  readonly authorUserId: string;
  readonly authorLabel: string;
}

function decodeLegacyCutoverRows(rows: readonly Record<string, unknown>[]): {
  readonly blocks: CutoverBlockBackfillInput[];
  readonly comments: LegacyCommentToMigrate[];
  readonly messages: StorageChunkInput[];
} {
  const blocks: CutoverBlockBackfillInput[] = [];
  const comments: LegacyCommentToMigrate[] = [];
  const messages: StorageChunkInput[] = [];
  for (const rawRow of rows) {
    const msg = postgresProductMessage(rawRow);
    const blockId = typeof msg.messageId === "string" ? msg.messageId : "";
    if (!blockId) continue;
    messages.push(msg as unknown as StorageChunkInput);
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
    const sourceUpdatedAt = typeof rawRow.updatedAt === "string" ? rawRow.updatedAt : null;

    blocks.push({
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
      sourceUpdatedAt,
    });

    if (Array.isArray(msg.annotations)) {
      for (const ann of msg.annotations as Record<string, unknown>[]) {
        if (ann.namespace !== CHANNEL_DOCUMENT_COMMENT_NAMESPACE) continue;
        const annId = typeof ann.id === "string" ? ann.id : "";
        const parsed = parseChannelDocumentCommentPayload(ann.payload);
        if (!annId || !parsed) continue;
        comments.push({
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
  return { blocks, comments, messages };
}

function verifyPersistedCutoverBatch(
  expectedBlocks: readonly CutoverBlockBackfillInput[],
  persistedBlocks: readonly StoredChannelDocumentBlockRow[],
  options: { readonly allowSuperseded: boolean },
): void {
  const byId = new Map(persistedBlocks.map((row) => [row.blockId, row]));
  for (const expected of expectedBlocks) {
    const actual = byId.get(expected.blockId);
    if (!actual) {
      if (options.allowSuperseded) continue;
      throw new Error(`Channel cutover block parity mismatch: missing persisted block ${expected.blockId}`);
    }
    assertCutoverBlockFieldParity(expected, actual, `for ${expected.blockId}`);
  }
}

async function migrateLegacyCommentsInTx(
  tx: Parameters<typeof upsertDocumentCommentInTx>[0],
  spaceId: string,
  channelId: string,
  comments: readonly LegacyCommentToMigrate[],
  now: string,
): Promise<void> {
  for (const cmt of comments) {
    await upsertDocumentCommentInTx(tx, {
      spaceId,
      channelId,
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
}

/**
 * Two-phase channel document storage cutover:
 * 1. Lock-free chunked pre-backfill scans unsynced legacy `data.messages` in
 *    keyset `single_read` pages and writes byte-bounded batches with conditional
 *    conflict guards + `RETURNING` parity checks so large channels never hold a
 *    channel lock or exceed the 10s PostgreSQL `transaction_timeout`.
 * 2. Short atomic cutover transaction acquires move/channel/revision locks,
 *    reconciles only remaining delta rows, archives orphans via indexed
 *    `NOT EXISTS`, flips `storage_mode` to `'document'`, and verifies full-channel
 *    parity before COMMIT. Pre-COMMIT disconnects/lock timeouts replay on a fresh
 *    session; `DatabaseCommitUnknownError` reconciles via `single_read`.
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
    const readDb = input.authorityDatabase ?? scope.database;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: readDb });
    const spaceId = route.placement.spaceId;
    const placement = {
      spaceId,
      shardId: route.placement.shardId,
      placementEpoch: route.placement.placementEpoch,
    };

    const preflight = await readChannelCutoverPreflightInTx(
      singleReadStatements(readDb, {
        requestId,
        operation: "document.storage.cutover.preflight",
        placement,
      }),
      { spaceId, channelId: input.channelId, principal: input.principal },
    );
    if (preflight.storageMode === "document") {
      return {
        backfilledBlocks: 0,
        migratedComments: 0,
        cutoverRevision: preflight.contentRevision,
        verifiedChars: 0,
      };
    }

    let prefilledBlocks = 0;
    let totalMigratedComments = 0;
    let prefillBatchSeq = 0;
    let boundedSnapshot: Map<string, {
      readonly block: CutoverBlockBackfillInput;
      readonly message: StorageChunkInput;
    }> | null = new Map();
    const recordSnapshot = (decoded: ReturnType<typeof decodeLegacyCutoverRows>) => {
      if (!boundedSnapshot) return;
      for (let i = 0; i < decoded.blocks.length; i += 1) {
        boundedSnapshot.set(decoded.blocks[i]!.blockId, {
          block: decoded.blocks[i]!,
          message: decoded.messages[i]!,
        });
        if (boundedSnapshot.size > CUTOVER_IN_TX_VERIFY_MAX_BLOCKS) {
          boundedSnapshot = null;
          return;
        }
      }
    };

    for (let pass = 1; pass <= MAX_CUTOVER_PASSES; pass += 1) {
      // Phase 1: lock-free chunked pre-backfill of all unsynced rows.
      let cursor: { readonly pos: string; readonly id: string } | null = null;
      for (;;) {
        const scanned = await readUnsyncedLegacyMessagesBatchInTx(
          singleReadStatements(readDb, {
            requestId: `${requestId}:scan:${pass}:${prefillBatchSeq}`,
            operation: "document.storage.cutover.prefill-scan",
            placement,
          }),
          { spaceId, channelId: input.channelId, after: cursor },
        );
        if (scanned.rows.length === 0) break;
        const decoded = decodeLegacyCutoverRows(scanned.rows);
        recordSnapshot(decoded);
        if (decoded.blocks.length > 0 || decoded.comments.length > 0) {
          const batchNow = new Date().toISOString();
          prefillBatchSeq += 1;
          const runPrefillBatch = () => retryTransactionBeforeCommit(
            db,
            {
              requestId: `${requestId}:prefill:${prefillBatchSeq}`,
              operation: "document.storage.cutover.prefill",
              placement,
            },
            async (tx) => {
              if (decoded.blocks.length > 0) {
                const persisted = await upsertCutoverBlocksBatchInTx(tx, {
                  spaceId,
                  channelId: input.channelId,
                  blocks: decoded.blocks,
                  now: batchNow,
                  conditional: true,
                });
                verifyPersistedCutoverBatch(decoded.blocks, persisted, { allowSuperseded: true });
              }
              if (decoded.comments.length > 0) {
                await migrateLegacyCommentsInTx(tx, spaceId, input.channelId, decoded.comments, batchNow);
              }
            },
          );
          try {
            await runPrefillBatch();
          } catch (error) {
            // Conditional prefill is strictly idempotent (`entity_version` guard +
            // `ignoreExisting` comments); if its COMMIT response is lost, one
            // replay on a fresh session either confirms the rows or fills them.
            if (!(error instanceof DatabaseCommitUnknownError)) throw error;
            await runPrefillBatch();
          }
          prefilledBlocks += decoded.blocks.length;
          totalMigratedComments += decoded.comments.length;
        }
        if (!scanned.hasMore || !scanned.nextCursor) break;
        cursor = scanned.nextCursor;
      }

      // Phase 2: short locked cutover over only remaining delta rows.
      let needsAnotherPass = false;
      for (let attempt = 1; attempt <= MAX_CUTOVER_RETRY_ATTEMPTS; attempt += 1) {
        const now = new Date().toISOString();
        let pendingCommit: {
          readonly cutoverXmin: string;
          readonly expectedRevision: number;
          readonly backfilledBlocks: number;
          readonly migratedComments: number;
          readonly verifiedChars: number;
        } | null = null;
        try {
          const outcome = await retryTransactionBeforeCommit(
            db,
            {
              requestId: pass === 1 && attempt === 1 ? requestId : `${requestId}:p${pass}:r${attempt}`,
              operation: "document.storage.cutover",
              placement,
            },
            async (tx) => {
              pendingCommit = null;
              const locked = await lockChannelForDocumentCutoverInTx(tx, {
                spaceId,
                channelId: input.channelId,
                principal: input.principal,
                now,
              });
              if (locked.alreadyCutover) {
                return {
                  kind: "done" as const,
                  result: {
                    backfilledBlocks: prefilledBlocks,
                    migratedComments: totalMigratedComments,
                    cutoverRevision: locked.contentRevision,
                    verifiedChars: 0,
                  },
                };
              }
              if (locked.deltaExceeded) {
                return { kind: "refill" as const };
              }
              const delta = decodeLegacyCutoverRows(locked.deltaRows);
              recordSnapshot(delta);
              const finalized = await finalizeChannelDocumentCutoverInTx(tx, {
                spaceId,
                channelId: input.channelId,
                contentRevision: locked.contentRevision,
                deltaBlocks: delta.blocks,
                now,
              });
              verifyPersistedCutoverBatch(delta.blocks, finalized.deltaPersisted, { allowSuperseded: false });
              if (delta.comments.length > 0) {
                await migrateLegacyCommentsInTx(tx, spaceId, input.channelId, delta.comments, now);
              }
              let verifiedChars: number;
              if (finalized.verifiedBlocks !== null) {
                const canCompareSnapshot = boundedSnapshot !== null
                  && finalized.verifiedBlocks.every((row) => boundedSnapshot!.has(row.blockId));
                if (canCompareSnapshot) {
                  const orderedEntries = finalized.verifiedBlocks.map((row) => boundedSnapshot!.get(row.blockId)!);
                  verifiedChars = verifyFullCutoverParity({
                    channelId: input.channelId,
                    contentRevision: finalized.cutoverRevision,
                    expectedBlocks: orderedEntries.map((entry) => entry.block),
                    legacyMessages: orderedEntries.map((entry) => entry.message),
                    verifiedBlocks: finalized.verifiedBlocks,
                  }).verifiedChars;
                } else {
                  verifiedChars = projectChannelDocumentWindow(
                    input.channelId,
                    finalized.verifiedBlocks.map((row) => blockRowToHistoryMessage(input.channelId, row)),
                    false,
                    { contentRevision: finalized.cutoverRevision },
                  ).view.totalChars;
                }
              } else {
                verifiedChars = finalized.sqlVisibleChars;
              }
              const result = {
                backfilledBlocks: Math.max(prefilledBlocks + delta.blocks.length, finalized.totalBlocks),
                migratedComments: totalMigratedComments + delta.comments.length,
                cutoverRevision: finalized.cutoverRevision,
                verifiedChars,
              };
              pendingCommit = {
                cutoverXmin: finalized.cutoverXmin,
                expectedRevision: finalized.cutoverRevision,
                backfilledBlocks: result.backfilledBlocks,
                migratedComments: result.migratedComments,
                verifiedChars: result.verifiedChars,
              };
              return { kind: "done" as const, result };
            },
          );
          if (outcome.kind === "done") return outcome.result;
          needsAnotherPass = true;
          break;
        } catch (error) {
          if (error instanceof DatabaseCommitUnknownError && pendingCommit) {
            const committed: {
              readonly cutoverXmin: string;
              readonly expectedRevision: number;
              readonly backfilledBlocks: number;
              readonly migratedComments: number;
              readonly verifiedChars: number;
            } = pendingCommit;
            let reconciled: Awaited<ReturnType<typeof confirmChannelDocumentCutoverInTx>>;
            try {
              reconciled = await confirmChannelDocumentCutoverInTx(
                singleReadStatements(db, {
                  requestId: `${requestId}:reconcile:${pass}:${attempt}`,
                  operation: "document.storage.cutover.reconcile",
                  placement,
                }),
                {
                  spaceId,
                  channelId: input.channelId,
                  expectedXmin: committed.cutoverXmin,
                  expectedRevision: committed.expectedRevision,
                },
              );
            } catch (readError) {
              linkDatabaseFailures(error, error, readError);
              throw error;
            }
            if (reconciled.state === "confirmed") {
              return {
                backfilledBlocks: committed.backfilledBlocks,
                migratedComments: committed.migratedComments,
                cutoverRevision: reconciled.contentRevision,
                verifiedChars: committed.verifiedChars,
              };
            }
            if (attempt < MAX_CUTOVER_RETRY_ATTEMPTS) continue;
            throw error;
          }
          if (attempt < MAX_CUTOVER_RETRY_ATTEMPTS && isRetryableSerializationOrDeadlock(error)) {
            continue;
          }
          throw error;
        }
      }
      if (!needsAnotherPass) {
        throw new Error("Channel storage cutover exhausted serialization retries");
      }
    }
    throw new Error("Channel storage cutover exceeded maximum prefill passes under concurrent writes");
  });
}
