import * as mbt from "#mbt/connectors_and_product_core";
import {
  CUTOVER_IN_TX_VERIFY_MAX_BLOCKS, confirmChannelDocumentCutoverInTx, DatabaseCommitUnknownError,
  finalizeChannelDocumentCutoverInTx, linkDatabaseFailures, lockChannelForDocumentCutoverInTx,
  MessageAuthorityError, readChannelCutoverPreflightInTx, readChannelDocumentFromBlocksInTx,
  readUnsyncedLegacyMessagesBatchInTx, resolveChannelDocumentLegacyLinkInTx, retryTransactionBeforeCommit,
  singleReadStatements, upsertCutoverBlocksBatchInTx, upsertDocumentCommentInTx,
  type AuthorityDatabase, type ChannelDocumentBlockSyncInput, type CutoverBlockBackfillInput,
  type MessagePrincipal, type StoredChannelDocumentBlockRow,
} from "@xmatrix/db";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE, defaultMessagePosition, effectiveBlockPosition,
  isDocumentBlockRecord, parseChannelDocumentCommentPayload,
} from "@xmatrix/protocol";
import { projectChannelDocumentWindow, type StorageChunkInput } from "./channel-document-adapter";
import type { ChannelDocumentHistoryMessage } from "./channel-document-history";
import { MAX_DOCUMENT_WINDOW_CHUNKS, type DocumentEnds, type HistoryPayload } from "./channel-document-window";
import { shieldJson, unshieldValue } from "./mbt-json";
import { postgresCachedMessageRoute, postgresProductMessage, withPostgresMessageRequestScope } from "./postgres-message-authority";
import type { Env } from "./types";

const MAX_CUTOVER_RETRY_ATTEMPTS = 5, MAX_CUTOVER_PASSES = 3, MAX_SELECTION_HISTORY_BYTES = 4 * 1024 * 1024;
type HistoryRow = ChannelDocumentHistoryMessage & {
  readonly annotations?: readonly Record<string, unknown>[]; readonly messageId: string; readonly sequence?: number;
  readonly position: string; readonly entityVersion: number; readonly authorKind: string; readonly messageKind: string;
  readonly body: string; readonly recalledAt: string | null; readonly attachments: readonly Record<string, unknown>[]; readonly metadata: Record<string, unknown>;
};

const isRetryablePg = (error: unknown): boolean => {
  const c = error as { code?: unknown; cause?: { code?: unknown } } | null;
  return mbt.cutoverIsRetryablePgCode(String(c?.code ?? ""), String(c?.cause?.code ?? ""));
};

const blockRowToHistory = (channelId: string, row: StoredChannelDocumentBlockRow): HistoryRow => {
  const s = shieldJson(row);
  const block = unshieldValue(JSON.parse(mbt.cutoverBlockRowToHistoryJson(channelId, s.json)) as HistoryRow, s.shielded);
  return { ...block, sentAt: row.createdAt, editedAt: row.updatedAt, from: { kind: row.authorKind, id: row.authorId } };
};

export async function readChannelDocumentWindowFromBlocks(
  env: Env,
  input: {
    readonly channelId: string; readonly principal: MessagePrincipal; readonly limit: number; readonly documentEndpoints?: DocumentEnds;
    readonly beforePosition?: string; readonly beforeMessageId?: string; readonly afterPosition?: string;
    readonly afterMessageId?: string; readonly beforeSequence?: number; readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<{ readonly cutover: false } | { readonly cutover: true; readonly payload: HistoryPayload }> {
  const requestId = `channel-doc-blocks-read:${crypto.randomUUID()}`;
  return withPostgresMessageRequestScope(env, async scope => {
    const db = input.authorityDatabase ?? scope.database;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: db });
    const placement = { spaceId: route.placement.spaceId, shardId: route.placement.shardId, placementEpoch: route.placement.placementEpoch };
    const readPage = (pageInput: { readonly limit: number; readonly documentEndpoints?: DocumentEnds; readonly beforePosition?: string; readonly beforeBlockId?: string; readonly afterPosition?: string; readonly afterBlockId?: string; readonly beforeSequence?: number }) =>
      db.transaction({ requestId, operation: "document.blocks.read", statement: "single_read", placement }, tx =>
        readChannelDocumentFromBlocksInTx(tx, { spaceId: placement.spaceId, channelId: input.channelId, principal: input.principal, ...pageInput }));
    const head = await readPage({
      limit: input.limit, ...(input.documentEndpoints ? { documentEndpoints: input.documentEndpoints } : {}),
      ...(input.beforePosition !== undefined ? { beforePosition: input.beforePosition } : {}),
      ...(input.beforePosition !== undefined && input.beforeMessageId !== undefined ? { beforeBlockId: input.beforeMessageId } : {}),
      ...(input.afterPosition !== undefined ? { afterPosition: input.afterPosition } : {}),
      ...(input.afterPosition !== undefined && input.afterMessageId !== undefined ? { afterBlockId: input.afterMessageId } : {}),
      ...(input.beforeSequence !== undefined ? { beforeSequence: input.beforeSequence } : {}),
    });
    if (head.storageMode !== "document") return { cutover: false };
    const blocks = [...head.blocks];
    let hasMore = head.hasMore;
    if (input.documentEndpoints) {
      const missing = new Set(input.documentEndpoints), mismatch = () => new MessageAuthorityError("window_mismatch", 409, "Selection endpoints moved or the document changed.");
      for (const row of blocks) missing.delete(row.blockId);
      if (missing.size === new Set(input.documentEndpoints).size) throw mismatch();
      let bytes = 0;
      while (missing.size > 0) {
        const edge = blocks[0];
        if (!hasMore || !edge) throw mismatch();
        if (bytes === 0) bytes = new TextEncoder().encode(JSON.stringify(blocks)).byteLength;
        const earlier = await readPage({ limit: MAX_DOCUMENT_WINDOW_CHUNKS, beforePosition: edge.position, beforeBlockId: edge.blockId });
        if (earlier.storageMode !== "document") throw mismatch();
        bytes += new TextEncoder().encode(JSON.stringify(earlier.blocks)).byteLength;
        const check = mbt.cutoverCheckSelectionEarlierPage(earlier.storageMode, earlier.blocks.length, earlier.contentRevision, head.contentRevision, earlier.historyHeadSequence, head.historyHeadSequence, earlier.blocks.at(-1)?.blockId ?? "", edge.blockId, bytes, MAX_SELECTION_HISTORY_BYTES);
        if (check === "window_mismatch") throw mismatch();
        if (check === "document_range_too_large") throw new MessageAuthorityError("document_range_too_large", 413, "Selection exceeds the history byte budget.");
        blocks.unshift(...earlier.blocks);
        for (const row of earlier.blocks) missing.delete(row.blockId);
        hasMore = earlier.hasMore;
      }
    }
    return { cutover: true, payload: { messages: blocks.map(r => blockRowToHistory(input.channelId, r)) as unknown as HistoryPayload["messages"], hasMore, historyHeadSequence: head.historyHeadSequence, contentAuthority: { contentRevision: head.contentRevision } } };
  });
}

export async function resolveChannelDocumentLegacyLink(
  env: Env,
  input: { readonly channelId: string; readonly principal: MessagePrincipal; readonly blockId?: string; readonly legacySequence?: number; readonly authorityDatabase?: AuthorityDatabase },
): Promise<StoredChannelDocumentBlockRow | null> {
  const requestId = `channel-doc-legacy-link:${crypto.randomUUID()}`;
  return withPostgresMessageRequestScope(env, async scope => {
    const db = input.authorityDatabase ?? scope.database;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: db });
    const block = await db.transaction(
      { requestId, operation: "document.legacy_link.resolve", statement: "single_read", placement: { spaceId: route.placement.spaceId, shardId: route.placement.shardId, placementEpoch: route.placement.placementEpoch } },
      tx => resolveChannelDocumentLegacyLinkInTx(tx, { spaceId: route.placement.spaceId, channelId: input.channelId, principal: input.principal, ...(input.blockId !== undefined ? { blockId: input.blockId } : {}), ...(input.legacySequence !== undefined ? { legacySequence: input.legacySequence } : {}) }),
    );
    return !block || block.archivedAt || !isDocumentBlockRecord({ messageId: block.blockId, body: block.body, metadata: block.metadata }) ? null : block;
  });
}

export function verifyFullCutoverParity(input: {
  readonly channelId: string; readonly contentRevision: number;
  readonly expectedBlocks: readonly Omit<ChannelDocumentBlockSyncInput, "spaceId" | "channelId" | "now">[];
  readonly legacyMessages: readonly StorageChunkInput[]; readonly verifiedBlocks: readonly StoredChannelDocumentBlockRow[];
}): { readonly verifiedChars: number; readonly activeBlocks: number } {
  const blockParity = JSON.parse(mbt.cutoverVerifyFullBlocksParityJson(shieldJson(input.expectedBlocks).json, shieldJson(input.verifiedBlocks).json)) as { ok: boolean; error?: string };
  if (!blockParity.ok) throw new Error(blockParity.error ?? "Channel cutover parity mismatch");
  const legacyBaseline = projectChannelDocumentWindow(input.channelId, input.legacyMessages, false, { contentRevision: input.contentRevision });
  const cutoverWindow = projectChannelDocumentWindow(input.channelId, input.verifiedBlocks.map(r => blockRowToHistory(input.channelId, r)), false, { contentRevision: input.contentRevision });
  const winErr = mbt.cutoverVerifyWindowParity(cutoverWindow.view.text, legacyBaseline.view.text, cutoverWindow.view.totalChars, legacyBaseline.view.totalChars, cutoverWindow.chunks.length, legacyBaseline.chunks.length, JSON.stringify(cutoverWindow.view.windowToken), JSON.stringify(legacyBaseline.view.windowToken));
  if (winErr) throw new Error(winErr);
  return { verifiedChars: cutoverWindow.view.totalChars, activeBlocks: input.verifiedBlocks.length };
}

interface LegacyComment { readonly commentId: string; readonly anchorBlockId: string; readonly endBlockId: string; readonly payload: NonNullable<ReturnType<typeof parseChannelDocumentCommentPayload>>; readonly authorUserId: string; readonly authorLabel: string }

function decodeLegacyCutoverRows(rows: readonly Record<string, unknown>[]) {
  const blocks: CutoverBlockBackfillInput[] = [], comments: LegacyComment[] = [], messages: StorageChunkInput[] = [];
  for (const rawRow of rows) {
    const msg = postgresProductMessage(rawRow), blockId = typeof msg.messageId === "string" ? msg.messageId : "";
    if (!blockId) continue;
    messages.push(msg as unknown as StorageChunkInput);
    const seq = typeof msg.sequence === "number" && Number.isFinite(msg.sequence) ? msg.sequence : null;
    const pos = effectiveBlockPosition(msg as unknown as StorageChunkInput) ?? (seq ? defaultMessagePosition(seq) : blockId);
    const sRaw = shieldJson(rawRow), sMsg = shieldJson(msg);
    const norm = unshieldValue(JSON.parse(mbt.cutoverNormalizeLegacyRowJson(sRaw.json, sMsg.json, pos)) as { ok: boolean; block?: CutoverBlockBackfillInput; authorId?: string }, sRaw.shielded || sMsg.shielded);
    if (!norm.ok || !norm.block) continue;
    blocks.push(norm.block);
    if (Array.isArray(msg.annotations)) {
      for (const ann of msg.annotations as Record<string, unknown>[]) {
        if (ann.namespace !== CHANNEL_DOCUMENT_COMMENT_NAMESPACE) continue;
        const annId = typeof ann.id === "string" ? ann.id : "", parsed = parseChannelDocumentCommentPayload(ann.payload);
        if (annId && parsed) comments.push({ commentId: annId, anchorBlockId: blockId, endBlockId: parsed.endChunkId ?? blockId, payload: parsed, authorUserId: typeof ann.authorUserId === "string" ? ann.authorUserId : norm.authorId!, authorLabel: parsed.authorLabel });
      }
    }
  }
  return { blocks, comments, messages };
}

function verifyPersistedBatch(expected: readonly CutoverBlockBackfillInput[], persisted: readonly StoredChannelDocumentBlockRow[], allowSuperseded: boolean): void {
  const res = JSON.parse(mbt.cutoverVerifyPersistedBatchJson(shieldJson(expected).json, shieldJson(persisted).json, allowSuperseded)) as { ok: boolean; error?: string };
  if (!res.ok) throw new Error(res.error ?? "Channel cutover block parity mismatch");
}

async function migrateCommentsInTx(tx: Parameters<typeof upsertDocumentCommentInTx>[0], spaceId: string, channelId: string, comments: readonly LegacyComment[], now: string): Promise<void> {
  for (const c of comments) {
    await upsertDocumentCommentInTx(tx, { spaceId, channelId, commentId: c.commentId, anchorBlockId: c.anchorBlockId, endBlockId: c.endBlockId, crossSource: false, sourceSpans: [], restrictedPageIds: [], payload: c.payload, authorUserId: c.authorUserId, authorLabel: c.authorLabel, expectedVersion: 0, ignoreExisting: true, now });
  }
}

export async function cutoverChannelToDocumentStorage(
  env: Env, input: { readonly channelId: string; readonly principal: MessagePrincipal; readonly authorityDatabase?: AuthorityDatabase },
): Promise<{ readonly backfilledBlocks: number; readonly migratedComments: number; readonly cutoverRevision: number; readonly verifiedChars: number }> {
  const requestId = `channel-doc-cutover:${crypto.randomUUID()}`;
  return withPostgresMessageRequestScope(env, async scope => {
    const db = input.authorityDatabase ?? scope.recoveryDatabase, readDb = input.authorityDatabase ?? scope.database;
    const route = await postgresCachedMessageRoute(env, input.channelId, requestId, { database: readDb });
    const spaceId = route.placement.spaceId, placement = { spaceId, shardId: route.placement.shardId, placementEpoch: route.placement.placementEpoch };
    const preflight = await readChannelCutoverPreflightInTx(singleReadStatements(readDb, { requestId, operation: "document.storage.cutover.preflight", placement }), { spaceId, channelId: input.channelId, principal: input.principal });
    if (preflight.storageMode === "document") return { backfilledBlocks: 0, migratedComments: 0, cutoverRevision: preflight.contentRevision, verifiedChars: 0 };
    let prefilledBlocks = 0, totalMigratedComments = 0, prefillBatchSeq = 0;
    let boundedSnapshot: Map<string, { readonly block: CutoverBlockBackfillInput; readonly message: StorageChunkInput }> | null = new Map();
    const recordSnapshot = (decoded: ReturnType<typeof decodeLegacyCutoverRows>) => {
      if (!boundedSnapshot) return;
      for (let i = 0; i < decoded.blocks.length; i += 1) {
        boundedSnapshot.set(decoded.blocks[i]!.blockId, { block: decoded.blocks[i]!, message: decoded.messages[i]! });
        if (boundedSnapshot.size > CUTOVER_IN_TX_VERIFY_MAX_BLOCKS) { boundedSnapshot = null; return; }
      }
    };
    for (let pass = 1; pass <= MAX_CUTOVER_PASSES; pass += 1) {
      let cursor: { readonly pos: string; readonly id: string } | null = null;
      for (;;) {
        const scanned = await readUnsyncedLegacyMessagesBatchInTx(singleReadStatements(readDb, { requestId: `${requestId}:scan:${pass}:${prefillBatchSeq}`, operation: "document.storage.cutover.prefill-scan", placement }), { spaceId, channelId: input.channelId, after: cursor });
        if (scanned.rows.length === 0) break;
        const decoded = decodeLegacyCutoverRows(scanned.rows);
        recordSnapshot(decoded);
        if (decoded.blocks.length > 0 || decoded.comments.length > 0) {
          const batchNow = new Date().toISOString();
          prefillBatchSeq += 1;
          const runPrefill = () => retryTransactionBeforeCommit(db, { requestId: `${requestId}:prefill:${prefillBatchSeq}`, operation: "document.storage.cutover.prefill", placement }, async tx => {
            if (decoded.blocks.length > 0) verifyPersistedBatch(decoded.blocks, await upsertCutoverBlocksBatchInTx(tx, { spaceId, channelId: input.channelId, blocks: decoded.blocks, now: batchNow, conditional: true }), true);
            if (decoded.comments.length > 0) await migrateCommentsInTx(tx, spaceId, input.channelId, decoded.comments, batchNow);
          });
          try { await runPrefill(); } catch (e) { if (!(e instanceof DatabaseCommitUnknownError)) throw e; await runPrefill(); }
          prefilledBlocks += decoded.blocks.length; totalMigratedComments += decoded.comments.length;
        }
        if (!scanned.hasMore || !scanned.nextCursor) break;
        cursor = scanned.nextCursor;
      }
      let needsAnotherPass = false;
      for (let attempt = 1; attempt <= MAX_CUTOVER_RETRY_ATTEMPTS; attempt += 1) {
        const now = new Date().toISOString();
        const commitRef: { current: { readonly cutoverXmin: string; readonly expectedRevision: number; readonly backfilledBlocks: number; readonly migratedComments: number; readonly verifiedChars: number } | null } = { current: null };
        try {
          const outcome = await retryTransactionBeforeCommit(db, { requestId: pass === 1 && attempt === 1 ? requestId : `${requestId}:p${pass}:r${attempt}`, operation: "document.storage.cutover", placement }, async tx => {
            commitRef.current = null;
            const locked = await lockChannelForDocumentCutoverInTx(tx, { spaceId, channelId: input.channelId, principal: input.principal, now });
            if (locked.alreadyCutover) return { kind: "done" as const, result: { backfilledBlocks: prefilledBlocks, migratedComments: totalMigratedComments, cutoverRevision: locked.contentRevision, verifiedChars: 0 } };
            if (locked.deltaExceeded) return { kind: "refill" as const };
            const delta = decodeLegacyCutoverRows(locked.deltaRows);
            recordSnapshot(delta);
            const finalized = await finalizeChannelDocumentCutoverInTx(tx, { spaceId, channelId: input.channelId, contentRevision: locked.contentRevision, deltaBlocks: delta.blocks, now });
            verifyPersistedBatch(delta.blocks, finalized.deltaPersisted, false);
            if (delta.comments.length > 0) await migrateCommentsInTx(tx, spaceId, input.channelId, delta.comments, now);
            const verifiedChars = finalized.verifiedBlocks !== null
              ? (boundedSnapshot !== null && finalized.verifiedBlocks.every(r => boundedSnapshot!.has(r.blockId))
                ? verifyFullCutoverParity({ channelId: input.channelId, contentRevision: finalized.cutoverRevision, expectedBlocks: finalized.verifiedBlocks.map(r => boundedSnapshot!.get(r.blockId)!.block), legacyMessages: finalized.verifiedBlocks.map(r => boundedSnapshot!.get(r.blockId)!.message), verifiedBlocks: finalized.verifiedBlocks }).verifiedChars
                : projectChannelDocumentWindow(input.channelId, finalized.verifiedBlocks.map(r => blockRowToHistory(input.channelId, r)), false, { contentRevision: finalized.cutoverRevision }).view.totalChars)
              : finalized.sqlVisibleChars;
            const result = { backfilledBlocks: Math.max(prefilledBlocks + delta.blocks.length, finalized.totalBlocks), migratedComments: totalMigratedComments + delta.comments.length, cutoverRevision: finalized.cutoverRevision, verifiedChars };
            commitRef.current = { cutoverXmin: finalized.cutoverXmin, expectedRevision: finalized.cutoverRevision, ...result };
            return { kind: "done" as const, result };
          });
          if (outcome.kind === "done") return outcome.result;
          needsAnotherPass = true; break;
        } catch (error) {
          const committed = commitRef.current;
          if (error instanceof DatabaseCommitUnknownError && committed) {
            let reconciled: Awaited<ReturnType<typeof confirmChannelDocumentCutoverInTx>>;
            try { reconciled = await confirmChannelDocumentCutoverInTx(singleReadStatements(db, { requestId: `${requestId}:reconcile:${pass}:${attempt}`, operation: "document.storage.cutover.reconcile", placement }), { spaceId, channelId: input.channelId, expectedXmin: committed.cutoverXmin, expectedRevision: committed.expectedRevision }); }
            catch (readError) { linkDatabaseFailures(error, error, readError); throw error; }
            if (reconciled.state === "confirmed") return { backfilledBlocks: committed.backfilledBlocks, migratedComments: committed.migratedComments, cutoverRevision: reconciled.contentRevision, verifiedChars: committed.verifiedChars };
            if (attempt < MAX_CUTOVER_RETRY_ATTEMPTS) continue;
            throw error;
          }
          if (attempt < MAX_CUTOVER_RETRY_ATTEMPTS && isRetryablePg(error)) continue;
          throw error;
        }
      }
      if (!needsAnotherPass) throw new Error("Channel storage cutover exhausted serialization retries");
    }
    throw new Error("Channel storage cutover exceeded maximum prefill passes under concurrent writes");
  });
}
