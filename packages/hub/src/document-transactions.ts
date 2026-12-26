import { DocumentFlushRejected } from "./document-flush-rejection";
import {
  DetailedControlError, MessageAuthorityError, PageControlError, PostgresMessageRepository, PostgresPageRepository,
  copySelectedDocumentMediaInTx, moveDocumentCommentsInTx, lockFlowCommentAnchorsInTx, moveFlowCommentAnchorsInTx,
  flowDocumentsInTx, saveFlowDocumentsInTx, reanchorChannelSourceSpansInTx, sourceEdits, readSpaceCommandReplay,
  retryTransactionBeforeCommit, storeSpaceCommandReplay,
  type AuthorityDatabase, type DocumentCrdt, type PagePrincipal, type TreeEdit,
} from "@xmatrix/db";
import {
  channelMediaReferences, channelFileReferences, pageMediaReferences, pageFileReferences, reassemblePageMarkdownFromBlocks, sha256Hex,
  type ChannelDocumentPatchRequest, type ChannelDocumentPatchResponse, type DocumentAttachmentRestoreEntry, type DocumentInverseSpan,
  type DocumentTransactionFlowBlockUpdate, type DocumentTransactionRequest, type DocumentTransactionResponse,
  type DocumentTransactionSourceReceipt, type DocumentTransactionSpan, type DocumentTransactionUndoRequest, type UnifiedDocumentRef,
} from "@xmatrix/protocol";
import * as mbt from "#mbt/routes_orchestration";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import type { AuthUser } from "./auth";
import type { messageMutationActor } from "./agent-run-channel-delegation";
import {
  alignDocumentWindowToToken, locateDocumentAnchor, planChannelDocumentPatch, planChannelDocumentRangeEdits,
  planDocumentCommentMoves, projectChannelDocumentWindow,
  type ChannelDocumentWindow, type ChunkMutationOp, type DocumentAnchorErrorCode, type RangeEditInput, type StorageChunkInput,
} from "./channel-document-adapter";
import { appendDocumentSectionInTx, committedLiveRouting, committedWorkTarget, deliverDocumentPatchBatchSideEffects, scheduleChannelLiveDelivery } from "./channel-messages";
import { documentEnds, MAX_DOCUMENT_WINDOW_CHUNKS, projectHistoryPayloadWindow, readLegacySelectionHistory, readSelectionHistory } from "./channel-document-window";
import { shieldJson, unshieldValue } from "./mbt-json";
import { sessionCall, sessionPrincipal } from "./page-session-client";
import { guardRunningNornBlocks, nornBlocks } from "./norn-host";
import { loadSpaceLibraryCatalog, runningPageNornPrograms } from "./norn-page-programs";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { postgresCachedMessageRoute, reanchorTargetInlineComments, postgresPrepareAndCommitDocumentPatchInTx, withPostgresMessageRequestScope } from "./postgres-message-authority";
import { dispatchProductMessageEditPostCommit, dispatchProductMessagePostCommit, dispatchProductMessageTombstonePostCommit } from "./product-message-post-commit";
import { canonicalJson } from "./relay-v2-primitives";
import { runPrincipalOf } from "./run-principal";
import type { Env } from "./types";

const TRANSACTION_REPLAY_TTL_MS = 24 * 60 * 60 * 1_000;
const decodeMbt = <T>(raw: string, shielded: boolean): T => unshieldValue(JSON.parse(raw) as T, shielded);

export type DocumentWriteActor = Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response>;
export class DocumentTransactionHttpError extends DetailedControlError {
  constructor(code: string, status: 400 | 403 | 404 | 409 | 503, message: string, details?: Record<string, unknown>) {
    super(code, status, message, status === 503, details);
    this.name = "DocumentTransactionHttpError";
  }
}

export function statusForAnchorError(code: DocumentAnchorErrorCode): 403 | 404 | 409 {
  return mbt.statusForAnchorError(code) as 403 | 404 | 409;
}

function normalizeTransactionError(error: unknown): DocumentTransactionHttpError {
  if (error instanceof DocumentTransactionHttpError) return error;
  if (error instanceof PageControlError || error instanceof MessageAuthorityError) {
    const isPage = error instanceof PageControlError;
    const mapped = JSON.parse(mbt.normalizeAuthorityFailureJson(isPage ? "page" : "message", error.status, error.code, error.message)) as {
      code: string; status: 400 | 403 | 404 | 409 | 503; message: string;
    };
    const detail = isPage && error.detail && typeof error.detail === "object" && mapped.status === 409 ? (error.detail as Record<string, unknown>) : undefined;
    return new DocumentTransactionHttpError(mapped.code, mapped.status, mapped.message, detail);
  }
  throw error;
}

interface NormalizedSourceEdit {
  readonly spanIndex: number; readonly span: DocumentTransactionSpan; readonly insertText: string;
  readonly restoreAttachments?: readonly DocumentAttachmentRestoreEntry[];
}
interface LoadedFlowSnapshot { readonly rawMessages: readonly StorageChunkInput[]; readonly hasOlder: boolean; readonly window: ChannelDocumentWindow; }

async function loadFlowSnapshot(
  env: Env, channelId: string, principal: DocumentWriteActor["principal"],
  span: Pick<DocumentTransactionSpan, "windowToken" | "startBlockId" | "endBlockId">,
): Promise<LoadedFlowSnapshot> {
  const restore = span.windowToken?.firstBlockId === null && span.startBlockId;
  const history = await (restore ? readLegacySelectionHistory : readSelectionHistory)(env, {
    channelId, principal, order: "position", documentEndpoints: documentEnds(span), limit: restore ? 1 : MAX_DOCUMENT_WINDOW_CHUNKS,
  });
  const window = projectHistoryPayloadWindow(channelId, history);
  if (restore && window.recalledCarrierBlockId !== restore) {
    throw new DocumentTransactionHttpError("window_mismatch", 409, "The cleared document range is no longer available.");
  }
  return { rawMessages: history.messages ?? [], hasOlder: Boolean(history.hasMore), window };
}

function resolveFlowSpanOffsets(window: ChannelDocumentWindow, span: DocumentTransactionSpan): { readonly from: number; readonly to: number } {
  const aligned = span.windowToken ? alignDocumentWindowToToken(window, span.windowToken) : undefined;
  const located = span.startBlockId !== undefined
    ? locateDocumentAnchor(window, { startBlockId: span.startBlockId, startCharOffset: span.startCharOffset ?? 0, endBlockId: span.endBlockId ?? span.startBlockId, endCharOffset: span.endCharOffset ?? span.startCharOffset ?? 0 })
    : undefined;
  const result = JSON.parse(mbt.validateFlowSpanOffsetsJson(JSON.stringify({
    actualRevision: window.view.contentRevision ?? 0, expectedRevision: span.expectedRevision,
    hasWindowToken: Boolean(span.windowToken), tokenContentRevision: span.windowToken?.contentRevision ?? -1,
    tokenFirstBlockNull: span.windowToken?.firstBlockId === null, chunkCount: window.chunks.length,
    from: span.from, to: span.to, hasStartBlockId: span.startBlockId !== undefined,
    alignedOk: aligned?.ok ?? false, alignedCode: aligned && !aligned.ok ? aligned.code : "", alignedError: aligned && !aligned.ok ? aligned.error : "",
    alignedOffsetShift: aligned?.ok ? aligned.offsetShift : 0, alignedSubEnd: aligned?.ok && aligned.lastChunkIndex >= 0 ? window.chunks[aligned.lastChunkIndex]!.end : 0,
    locatedOk: located?.ok ?? false, locatedCode: located && !located.ok ? located.code : "", locatedError: located && !located.ok ? located.error : "",
    locatedDocStart: located?.ok ? located.anchor.docStart : 0, locatedDocEnd: located?.ok ? located.anchor.docEnd : 0,
    hasOlder: Boolean(window.view.hasOlder), totalChars: window.view.totalChars,
  }))) as { ok: boolean; from?: number; to?: number; code?: string; status?: 400 | 403 | 404 | 409 | 503; message?: string; details?: Record<string, unknown> };
  if (!result.ok) throw new DocumentTransactionHttpError(result.code!, result.status!, result.message!, result.details);
  return { from: result.from!, to: result.to! };
}

export function documentActorSnapshot(actor: DocumentWriteActor): Record<string, unknown> {
  const sActor = shieldJson({ principal: actor.principal, from: actor.from, ...(actor.run ? { run: { instanceId: actor.run.instanceId } } : {}) });
  return decodeMbt<Record<string, unknown>>(mbt.documentActorSnapshotJson(sActor.json), sActor.shielded);
}

const SESSION_APPEND_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

interface UnifiedTransactionExecutionInput {
  readonly patch?: { readonly request: Exclude<ChannelDocumentPatchRequest, { mode: "append" }>; readonly snapshot: LoadedFlowSnapshot };
  readonly hostChannelId: string; readonly authUser: AuthUser; readonly actor: DocumentWriteActor; readonly opId: string;
  readonly spans: readonly NormalizedSourceEdit[];
  readonly session?: { readonly launch?: boolean; readonly wait?: boolean; readonly invocationSelections?: unknown };
  readonly scheduleBackground?: (task: Promise<unknown>) => void;
  readonly treeEdits?: ReadonlyMap<string, readonly TreeEdit[]>; readonly incomingClearProofPrefix?: string; readonly authorityDatabase?: AuthorityDatabase;
}

async function runUnifiedTransactionCore(env: Env, input: UnifiedTransactionExecutionInput): Promise<DocumentTransactionResponse> {
  const { hostChannelId, authUser, actor, opId, spans } = input;
  const transactionGroupId = crypto.randomUUID(), outgoingClearProofPrefix = `tx-clear:${transactionGroupId}`, requestId = `doc-tx:${opId}`.slice(0, 180);

  function beforeCommitFailure(error: unknown): never {
    if (!input.session) throw error;
    if (error instanceof MessageAuthorityError && error.status >= 500) throw error;
    const rejection = normalizeTransactionError(error);
    if (rejection.status < 400 || rejection.status >= 500) throw rejection;
    throw new DocumentFlushRejected(rejection.code, rejection.message);
  }

  const spanMediaRefs = spans.map((entry) => {
    const toPage = entry.span.source.kind === "page";
    return entry.insertText
      ? { media: toPage ? channelMediaReferences(entry.insertText) : pageMediaReferences(entry.insertText), file: toPage ? channelFileReferences(entry.insertText) : pageFileReferences(entry.insertText) }
      : { media: [], file: [] };
  });
  const sPrep = shieldJson({ hostChannelId, hasPatch: Boolean(input.patch), spans, spanMediaRefs });
  const prep = decodeMbt<{
    ok: boolean; code?: string; status?: 400 | 403 | 404 | 409 | 503; message?: string;
    groupOrder?: string[]; orderedSourceKeys?: string[]; hasMultipleSources?: boolean;
    groups?: Record<string, { source: UnifiedDocumentRef; edits: NormalizedSourceEdit[] }>;
    transfers?: Array<{ pageId: string; hash: string; toPage: boolean }>;
    placements?: Array<{ blockId: string; tokenStart: number; windowToken: NonNullable<DocumentTransactionSpan["windowToken"]>; pageId: string }>;
    incomingRestoreProofs?: unknown[];
  }>(mbt.planDocumentTransactionPrepJson(sPrep.json), sPrep.shielded);
  if (!prep.ok) throw new DocumentTransactionHttpError(prep.code!, prep.status!, prep.message!);

  const { groupOrder, orderedSourceKeys, hasMultipleSources, groups: groupsByKey, transfers, placements, incomingRestoreProofs: incoming } = prep as Required<typeof prep>;
  const actorSnapshot = documentActorSnapshot(actor), pagePrincipal: PagePrincipal = runPrincipalOf(authUser);
  const requestDigest = await sha256Hex(canonicalJson({
    opId, hostChannelId, principal: { kind: actor.principal.kind, id: actor.principal.id },
    ...(input.patch ? { patch: input.patch.request } : { spans: spans.map(({ span, insertText, restoreAttachments }) => ({ ...span, insertText, ...(restoreAttachments ? { restoreAttachments } : {}) })) }),
    ...(input.session ? { session: input.session } : {}), ...(input.incomingClearProofPrefix ? { undo: input.incomingClearProofPrefix } : {}),
  }));

  try {
    const committed = await withPostgresMessageRequestScope(env, async (scope) => {
      const db = input.authorityDatabase ?? scope.recoveryDatabase;
      const route = await postgresCachedMessageRoute(env, hostChannelId, requestId, { database: db }).catch(beforeCommitFailure);
      const spaceId = route.placement.spaceId;
      for (const key of orderedSourceKeys) {
        const group = groupsByKey[key]!;
        if (group.source.kind === "page" && group.source.spaceId !== spaceId) {
          throw new DocumentTransactionHttpError("cross_space_atomic_write_unsupported", 403, "Cross-Space document mutations cannot be committed atomically.");
        }
      }

      let loadedFlow: LoadedFlowSnapshot | undefined;
      const nornRunningByPage = new Map<string, readonly { readonly name: string }[]>();
      const nornSpaceLibrariesByPage = new Map<string, Readonly<Record<string, string>>>();
      for (const key of orderedSourceKeys) {
        const group = groupsByKey[key]!;
        if (group.source.kind === "flow") {
          loadedFlow = input.patch?.snapshot ?? await loadFlowSnapshot(env, group.source.channelId, actor.principal, group.edits[0]!.span).catch(beforeCommitFailure);
        } else {
          const running = await runningPageNornPrograms(env, { spaceId, pageId: group.source.pageId });
          nornRunningByPage.set(group.source.pageId, running);
          if (running.length > 0) {
            const catalog = await loadSpaceLibraryCatalog(env, { spaceId, principal: pagePrincipal }).catch(() => undefined);
            if (catalog) nornSpaceLibrariesByPage.set(group.source.pageId, catalog.libraries);
          }
        }
      }
      const host = placements[0];
      if (!loadedFlow && host) loadedFlow = await loadFlowSnapshot(env, hostChannelId, actor.principal, host);

      const initialLoadedFlow = loadedFlow;
      const messagesRepo = new PostgresMessageRepository(db), pageRepo = new PostgresPageRepository(db, pageRepositoryOptions(env));
      let effects: {
        movedComments?: boolean; publishAppend?: () => Promise<void>; flowCommitResult?: Record<string, unknown>;
        flowChannelId?: string; flowRecalledChunkIds?: readonly string[]; committedPages: { readonly spaceId: string; readonly pageId: string }[];
      } = { committedPages: [] };

      const txResponse = await retryTransactionBeforeCommit(
        db, { requestId, operation: "document.transaction", placement: { spaceId, shardId: route.placement.shardId, placementEpoch: route.placement.placementEpoch } },
        async (tx) => {
          effects = { committedPages: [] };
          const replay = await readSpaceCommandReplay(
            tx, "document_transaction_replay_read_v1",
            { spaceId, commandId: `doc-tx:${opId}`, commandKind: "document-transaction", requestDigest },
            () => new MessageAuthorityError("idempotency_conflict", 409, "opId was reused with different parameters"),
          );
          if (replay) return { ...(replay as unknown as DocumentTransactionResponse), reused: true };

          const proofKey = async (prefix: string, media: unknown) => ({
            commandId: `doc-media:${prefix}`, commandKind: "document-media-undo", spaceId,
            requestDigest: await sha256Hex(canonicalJson({ hostChannelId, principal: actor.principal, media })),
          });
          if (incoming.length) {
            const denied = () => new DocumentTransactionHttpError("invalid_undo", 409, "Attachment undo receipt is invalid or expired.");
            if (!input.incomingClearProofPrefix || !await readSpaceCommandReplay(tx, "document_media_undo_read_v1", await proofKey(input.incomingClearProofPrefix, incoming), denied)) throw denied();
          }

          loadedFlow = initialLoadedFlow;
          const sessionToken = input.session && spans[0]?.span.windowToken;
          if (loadedFlow && sessionToken) {
            const aligned = alignDocumentWindowToToken(loadedFlow.window, sessionToken);
            if (!aligned.ok) throw new DocumentTransactionHttpError(aligned.code, 409, aligned.error);
            const visible = new Set(loadedFlow.window.chunks.slice(aligned.firstChunkIndex, aligned.lastChunkIndex + 1).map((c) => c.chunkId));
            const rawMessages = loadedFlow.rawMessages.filter((row) => visible.has(row.messageId));
            const hasOlder = loadedFlow.hasOlder || aligned.firstChunkIndex > 0;
            const { historyHeadSequence, contentRevision } = loadedFlow.window.view;
            loadedFlow = { rawMessages, hasOlder, window: projectChannelDocumentWindow(hostChannelId, rawMessages, hasOlder, { historyHeadSequence, contentRevision }) };
          }
          if (host) {
            const window = loadedFlow!.window;
            for (const placement of placements) {
              const aligned = alignDocumentWindowToToken(window, placement.windowToken);
              const index = window.chunks.findIndex((chunk) => chunk.chunkId === placement.blockId);
              if (!aligned.ok || index < aligned.firstChunkIndex || index > aligned.lastChunkIndex ||
                  !window.chunks[index]?.transclusions?.some((ref) => ref.tokenStart === placement.tokenStart && ref.pageId === placement.pageId)) {
                throw new DocumentTransactionHttpError("window_mismatch", 409, "Embedded document reference changed.");
              }
            }
            if (!spans.some(({ span }) => span.source.kind === "flow")) {
              await messagesRepo.lockDocumentRevisionInTx(tx, spaceId, hostChannelId, host.windowToken.contentRevision);
            }
          }

          const receiptByKey = new Map<string, DocumentTransactionSourceReceipt>();
          const inverseBySpanIndex = new Map<number, DocumentInverseSpan>();

          for (const key of orderedSourceKeys) {
            const group = groupsByKey[key]!;
            if (group.source.kind === "flow") {
              const snapshot = loadedFlow!, flowWindow = snapshot.window;
              const sortedFlowEdits: (RangeEditInput & { readonly spanIndex: number })[] = group.edits.map((entry) => {
                const { from, to } = resolveFlowSpanOffsets(flowWindow, entry.span);
                return {
                  spanIndex: entry.spanIndex, from, to, insertText: entry.insertText, expectedText: entry.span.expectedText,
                  ...(entry.span.removeAttachmentIds ? { removeAttachmentIds: entry.span.removeAttachmentIds } : {}),
                  ...(entry.span.appendAtTail ? { appendAtTail: true } : {}),
                  ...(entry.restoreAttachments ? { restoreAttachments: entry.restoreAttachments } : {}),
                };
              }).sort((a, b) => a.from - b.from || a.to - b.to || a.spanIndex - b.spanIndex);

              const plan = input.patch
                ? planChannelDocumentPatch(flowWindow, input.patch.request)
                : planChannelDocumentRangeEdits(flowWindow, sortedFlowEdits, { transactionClearProofPrefix: input.incomingClearProofPrefix });
              if (!plan.ok) throw new DocumentTransactionHttpError(plan.code, statusForAnchorError(plan.code), plan.error, { matchCount: plan.matchCount });

              const expectedRevision = flowWindow.view.windowToken!.contentRevision;
              const append = plan.operations.find((op) => op.kind === "append");
              if (append && (hasMultipleSources || input.incomingClearProofPrefix)) {
                throw new DocumentTransactionHttpError("window_mismatch", 409, "Cannot restore or join an empty Flow without its original anchor.");
              }
              const batchOps = plan.operations.filter((op): op is Exclude<ChunkMutationOp, { readonly kind: "append" }> => op.kind !== "append");
              if (!batchOps.length) await messagesRepo.lockDocumentRevisionInTx(tx, spaceId, group.source.channelId, expectedRevision);

              let flowCommit: Record<string, unknown> = { contentRevision: expectedRevision };
              if (batchOps.length) {
                const flowPatchCommandId = `doc-tx-flow:${opId}`;
                const flowPatchDigest = await sha256Hex(canonicalJson({ flowPatchCommandId, channelId: group.source.channelId, expectedRevision, batchOps }));
                const settledClearProofOpIds = plan.clearsEntireWindow && plan.clearedAnchorBlockId ? [`${outgoingClearProofPrefix}:${plan.clearedAnchorBlockId}`] : undefined;
                flowCommit = await postgresPrepareAndCommitDocumentPatchInTx(
                  env, tx,
                  { requestId, commandId: flowPatchCommandId, requestDigest: flowPatchDigest, spaceId, channelId: group.source.channelId, actor: actor.principal, messages: messagesRepo, authorityDatabase: db },
                  {
                    commandId: flowPatchCommandId, channelId: group.source.channelId, operations: batchOps, actorSnapshot, principal: actor.principal,
                    expectedContentRevision: expectedRevision, ...(settledClearProofOpIds ? { settledClearProofOpIds } : {}),
                    forceRecordBlockRevision: plan.clearsEntireWindow === true,
                    ...(input.session?.launch !== undefined ? { launch: input.session.launch } : {}),
                    ...(input.session?.invocationSelections !== undefined ? { invocationSelections: input.session.invocationSelections } : {}),
                  },
                );
                effects.flowCommitResult = flowCommit;
                effects.flowChannelId = group.source.channelId;
              }
              const removedBlockIds = batchOps.filter((op) => op.kind === "recall").map((op) => op.chunkId);
              effects.flowRecalledChunkIds = removedBlockIds;
              let newRevision = typeof flowCommit.contentRevision === "number" ? flowCommit.contentRevision : expectedRevision + 1;
              const editedEntries = Array.isArray(flowCommit.editedMessages) ? (flowCommit.editedMessages as { message: Record<string, unknown>; previousBody: string }[]) : [];
              const editedById = new Map<string, Record<string, unknown>>();
              for (const { message } of editedEntries) { const bid = String(message.messageId ?? ""); if (bid) editedById.set(bid, message); }
              const sPost = shieldJson({
                rawMessages: snapshot.rawMessages, editedMessages: editedEntries, removedBlockIds,
                committedAt: typeof flowCommit.committedAt === "string" ? flowCommit.committedAt : "", fallbackNowIso: new Date().toISOString(),
              });
              const postRaw = decodeMbt<{ updatedBlocks: DocumentTransactionFlowBlockUpdate[]; nextRawMessages: StorageChunkInput[] }>(
                mbt.planFlowPostCommitRawMessagesJson(sPost.json), sPost.shielded,
              );
              const updatedBlocks = postRaw.updatedBlocks.map((ub) => ({ ...ub, ...(editedById.has(ub.blockId) ? { message: editedById.get(ub.blockId)! } : {}) }));
              const nextRawMessages = postRaw.nextRawMessages;

              let appendedBlockId: string | undefined;
              if (append) {
                const channelId = group.source.channelId, messageId = input.session && SESSION_APPEND_UUID_RE.test(opId) ? opId : crypto.randomUUID(), body = append.body;
                const { committed, afterCommit } = await appendDocumentSectionInTx(env, db, tx, route.placement, channelId, {
                  commandId: `doc-tx-append:${opId}`, messageId, channelId, body, sender: actorSnapshot, principal: actor.principal, ...input.session,
                });
                appendedBlockId = messageId;
                const sequence = Number(committed.sequence), position = typeof committed.position === "string" ? committed.position : undefined;
                const editedAt = String(committed.committedAt ?? new Date().toISOString());
                newRevision = Number(committed.contentRevision ?? newRevision + 1);
                updatedBlocks.push({ blockId: messageId, sequence, position, body, entityVersion: 1, editedAt });
                nextRawMessages.push({ messageId, sequence, position, body, authorKind: actor.principal.kind, entityVersion: 1 });
                effects.publishAppend = async () => {
                  const livePayload = { messageId, channelId, sequence, position, body, sentAt: editedAt, from: actor.from, entityVersion: 1 };
                  const postCommitInput = {
                    env, channelId, messageId, body, sequence, committedAt: editedAt,
                    actorUserId: authUser.id, senderKind: actor.principal.kind, senderId: actor.principal.id,
                    skipFirstMessageAutoStart: input.session?.launch === false,
                    hasInvocationSelections: input.session?.invocationSelections !== undefined, workTarget: committedWorkTarget(committed),
                  };
                  if (input.scheduleBackground) {
                    const runBg = input.scheduleBackground;
                    scheduleChannelLiveDelivery(env, runBg, channelId, livePayload, committedLiveRouting(committed));
                    runBg(afterCommit().catch(() => undefined));
                    runBg(dispatchProductMessagePostCommit({ ...postCommitInput, scheduleBackground: runBg }).catch(() => undefined));
                    return;
                  }
                  const tasks: Promise<unknown>[] = [];
                  const scheduleBackground = (task: Promise<unknown>) => { tasks.push(task); };
                  scheduleChannelLiveDelivery(env, scheduleBackground, channelId, livePayload, committedLiveRouting(committed));
                  tasks.push(afterCommit(), dispatchProductMessagePostCommit({ ...postCommitInput, scheduleBackground }));
                  while (tasks.length) await Promise.allSettled(tasks.splice(0));
                };
              }

              const nextFlowWindow = projectChannelDocumentWindow(group.source.channelId, nextRawMessages, snapshot.hasOlder, {
                ...(flowWindow.view.historyHeadSequence !== undefined ? { historyHeadSequence: flowWindow.view.historyHeadSequence } : {}),
                contentRevision: newRevision,
              });
              const commentScope = { spaceId, channelId: group.source.channelId, now: String(flowCommit.committedAt ?? new Date().toISOString()) };
              const byBlock = new Map(flowWindow.chunks.map((c) => [c.chunkId, c]));
              const sPrior = shieldJson(flowWindow.chunks), sNext = shieldJson(nextFlowWindow.chunks), sFwd = shieldJson(plan.forwardEdits ?? []);
              const changedChunks = decodeMbt<Array<{ blockId: string; priorBody: string; nextBody: string; localEdits: Array<{ from: number; to: number; insert: string }> }>>(
                mbt.planFlowChangedChunksJson(sPrior.json, sNext.json, sFwd.json), sPrior.shielded || sNext.shielded || sFwd.shielded,
              );
              const documents = new Map<string, DocumentCrdt>();
              if (changedChunks.length) {
                const loadedDocs = await flowDocumentsInTx(tx, { ...commentScope, blocks: changedChunks.map(({ blockId, priorBody }) => ({ blockId, body: priorBody })) });
                const savedEntries: { blockId: string; document: DocumentCrdt }[] = [];
                const spanChanges: { blockId: string; previousBody: string; nextBody: string; document: DocumentCrdt; revision: number }[] = [];
                for (const { blockId, priorBody, nextBody, localEdits } of changedChunks) {
                  const previous = loadedDocs.get(blockId)!;
                  const document = previous.advance(nextBody, input.treeEdits?.get(blockId) ?? sourceEdits(previous, nextBody, localEdits));
                  documents.set(blockId, document);
                  savedEntries.push({ blockId, document });
                  spanChanges.push({ blockId, previousBody: priorBody, nextBody, document, revision: newRevision });
                }
                await saveFlowDocumentsInTx(tx, { ...commentScope, entries: savedEntries });
                if (await reanchorChannelSourceSpansInTx(tx, { ...commentScope, changes: spanChanges })) effects.movedComments = true;
              }
              const anchors = await lockFlowCommentAnchorsInTx(tx, { ...commentScope, blockIds: [...byBlock.keys()] });
              const entries = anchors.map((entry) => { const c = byBlock.get(entry.chunkId)!; return { ...entry, chunkStart: c.start, chunkLength: c.body.length }; });
              const flowAnchorMoves = planDocumentCommentMoves(flowWindow, nextFlowWindow, plan.inverseEdits ?? [], Boolean(input.incomingClearProofPrefix), entries, documents);
              if (flowAnchorMoves.length) { effects.movedComments = true; await moveFlowCommentAnchorsInTx(tx, { ...commentScope, changes: flowAnchorMoves }); }
              const collections = await moveDocumentCommentsInTx(tx, {
                spaceId, channelId: group.source.channelId, now: commentScope.now,
                changes: planDocumentCommentMoves(flowWindow, nextFlowWindow, plan.inverseEdits ?? [], Boolean(input.incomingClearProofPrefix), undefined, documents),
              });
              for (const [id, annotations] of collections) { const msg = editedById.get(id); if (msg) msg.annotations = annotations; }

              const sRec = shieldJson({
                source: group.source, newRevision, appliedFrom: plan.appliedStart, appliedTo: plan.appliedEnd,
                totalChars: nextFlowWindow.view.totalChars, windowToken: nextFlowWindow.view.windowToken,
                blocks: nextFlowWindow.view.blocks ?? [], updatedBlocks, removedBlockIds,
                ...(appendedBlockId ? { appendedBlockId, appendedBodyLength: append!.body.length } : {}),
                ...(plan.cursorAnchor ? { cursorAnchor: plan.cursorAnchor } : {}),
                inverseEdits: plan.inverseEdits ?? [], spanIndices: sortedFlowEdits.map((e) => e.spanIndex),
                isPatch: Boolean(input.patch), clearsEntireWindow: plan.clearsEntireWindow === true, clearedAnchorBlockId: plan.clearedAnchorBlockId,
              });
              const flowOut = decodeMbt<{ receipt: DocumentTransactionSourceReceipt; inverses: Array<{ spanIndex: number; inverse: DocumentInverseSpan }> }>(
                mbt.buildFlowReceiptAndInversesJson(sRec.json), sRec.shielded,
              );
              // Keep live message references on updatedBlocks so receipt and delivery share committed annotations.
              receiptByKey.set(key, { ...flowOut.receipt, updatedBlocks });
              for (const { spanIndex, inverse } of flowOut.inverses) inverseBySpanIndex.set(spanIndex, inverse);
            } else {
              const pageSource = group.source;
              const head = await pageRepo.readHeadInTransaction(tx, { spaceId, pageId: pageSource.pageId, principal: pagePrincipal, requireEdit: true });
              const sPage = shieldJson({
                headBody: head.body, headRevision: head.headRevision, isAgent: head.isAgent,
                agentSuggestOnly: head.agentSuggestOnly, hasMultipleSources, edits: group.edits,
              });
              const pagePlan = decodeMbt<{
                ok: boolean; code?: string; status?: 400 | 403 | 404 | 409 | 503; message?: string; details?: Record<string, unknown>;
                expectedRevision?: number; nextPageBody?: string; sourceEdits?: Array<{ from: number; to: number; insert: string }>;
                pendingInverses?: Array<{ spanIndex: number; from: number; to: number; expectedText: string; restoreText: string }>;
              }>(mbt.applyPageRangeEditsJson(sPage.json), sPage.shielded);
              if (!pagePlan.ok) throw new DocumentTransactionHttpError(pagePlan.code!, pagePlan.status!, pagePlan.message!, pagePlan.details);
              const nextPageBody = pagePlan.nextPageBody!;
              const runningPrograms = nornRunningByPage.get(pageSource.pageId);
              if (runningPrograms?.length && nornBlocks(head.body).length > 0) {
                const violations = guardRunningNornBlocks(head.body, nextPageBody, runningPrograms, { extraLibraries: nornSpaceLibrariesByPage.get(pageSource.pageId) });
                if (violations.length > 0) throw new DocumentTransactionHttpError("document_readonly", 403, `Range edit would break running Norn program "${violations[0]!.name}".`);
              }
              const committedPage = await pageRepo.editInTransaction(tx, {
                spaceId, pageId: pageSource.pageId, principal: pagePrincipal, baseRevision: pagePlan.expectedRevision!,
                body: nextPageBody, sourceEdits: pagePlan.sourceEdits!, conversationIds: [hostChannelId], forbidSuggestion: true,
              });
              effects.committedPages.push({ spaceId, pageId: pageSource.pageId });
              const newPageRev = committedPage.page.headRevision;
              const committedPageBody = committedPage.activeBlocks ? reassemblePageMarkdownFromBlocks(committedPage.activeBlocks) : nextPageBody;
              const firstInv = pagePlan.pendingInverses![0]!;
              receiptByKey.set(key, {
                source: pageSource, newRevision: newPageRev, appliedFrom: firstInv.from, appliedTo: firstInv.to,
                totalChars: committedPageBody.length, pageBody: committedPageBody, pageTitle: committedPage.page.title, updatedAt: committedPage.page.updatedAt,
              });
              for (const inv of pagePlan.pendingInverses!) {
                inverseBySpanIndex.set(inv.spanIndex, { source: pageSource, expectedRevision: newPageRev, from: inv.from, to: inv.to, expectedText: inv.expectedText, restoreText: inv.restoreText });
              }
            }
          }

          for (const transfer of transfers) {
            if (!await copySelectedDocumentMediaInTx(tx, { ...transfer, spaceId, channelId: hostChannelId })) {
              throw new DocumentTransactionHttpError("target_not_found", 404, "Selected media is no longer available.");
            }
          }

          const orderedResults = groupOrder.map((key) => receiptByKey.get(key)!);
          const orderedInverseSpans = Array.from({ length: input.patch ? 1 : spans.length }, (_, idx) => inverseBySpanIndex.get(idx)!);
          const outgoing = orderedInverseSpans.filter((s) => s?.restoreAttachments?.length).map((s) => [s.source, s.expectedRevision, s.restoreAttachments]);
          if (outgoing.length) {
            await storeSpaceCommandReplay(tx, "document_media_undo_write_v1", {
              ...await proofKey(outgoingClearProofPrefix, outgoing), result: { approved: true }, commitSequence: null, at: new Date().toISOString(), ttlMs: TRANSACTION_REPLAY_TTL_MS,
            });
          }
          const response: DocumentTransactionResponse = { ok: true, transactionGroupId, opId, results: orderedResults, undo: { transactionGroupId, inverseSpans: orderedInverseSpans } };
          await storeSpaceCommandReplay(tx, "document_transaction_replay_write_v1", {
            spaceId, commandId: `doc-tx:${opId}`, commandKind: "document-transaction", requestDigest,
            result: response as unknown as Record<string, unknown>, commitSequence: null, at: new Date().toISOString(), ttlMs: TRANSACTION_REPLAY_TTL_MS,
          });
          return response;
        },
        Date.now() + 8_000,
      ).catch(beforeCommitFailure);

      if (txResponse.reused) return { txResponse, effects, reanchoredCommentMessages: [] as Record<string, unknown>[] };

      const reanchoredCommentMessages: Record<string, unknown>[] = [];
      if (effects.flowCommitResult && effects.flowChannelId) {
        const edits = effects.flowCommitResult.editedMessages;
        for (const { message, previousBody } of Array.isArray(edits) ? edits : []) {
          if (typeof message.body !== "string" || previousBody === message.body) continue;
          reanchoredCommentMessages.push(...await reanchorTargetInlineComments(db, {
            requestId, spaceId, channelId: effects.flowChannelId, targetMessageId: message.messageId,
            targetParentMessageId: message.parentMessageId, previousBody, nextBody: message.body, editedAt: message.editedAt,
          }));
        }
      }
      return { txResponse, effects, reanchoredCommentMessages };
    });

    const { txResponse, effects, reanchoredCommentMessages } = committed;
    if (txResponse.reused) return txResponse;
    if (effects.publishAppend) await effects.publishAppend();

    const sideEffects: Promise<unknown>[] = [];
    if (effects.flowCommitResult && effects.flowChannelId) {
      if (effects.movedComments) sideEffects.push(publishDocumentCommentsChanged(env, effects.flowChannelId));
      sideEffects.push(
        deliverDocumentPatchBatchSideEffects(
          env, effects.flowChannelId, { ...effects.flowCommitResult, reanchoredCommentMessages },
          actor.principal, undefined,
          {
            ...(input.session?.launch === false ? { skipLaunchDispatch: true } : {}),
            ...(input.session ? { skipDocumentExternalSync: true } : {}),
          },
        ).then(async ({ editPostCommits }) => {
          if (!editPostCommits.length) return;
          if (input.scheduleBackground) {
            for (const epc of editPostCommits) input.scheduleBackground(dispatchProductMessageEditPostCommit({ env, ...epc }).catch(() => undefined));
          } else {
            await Promise.all(editPostCommits.map((epc) => dispatchProductMessageEditPostCommit({ env, ...epc }).catch(() => undefined)));
          }
        }),
      );
      if (actor.principal.kind === "user" && effects.flowRecalledChunkIds?.length) {
        const committedAt = typeof effects.flowCommitResult.committedAt === "string" ? effects.flowCommitResult.committedAt : undefined;
        for (const chunkId of effects.flowRecalledChunkIds) {
          sideEffects.push(dispatchProductMessageTombstonePostCommit({
            env, channelId: effects.flowChannelId, messageId: chunkId, actorUserId: actor.principal.id, ...(committedAt ? { committedAt } : {}),
          }).catch(() => undefined));
        }
      }
    }
    for (const committedPage of effects.committedPages) {
      if (env.RELAY_PAGE_SESSION) {
        sideEffects.push((async () => {
          const payload = { principal: sessionPrincipal(authUser, hostChannelId) };
          let lastError: unknown;
          for (let attempt = 0; attempt < 2; attempt += 1) {
            try { const res = await sessionCall(env, committedPage.spaceId, committedPage.pageId, "/internal/reload", payload); if (res.ok) return; lastError = new Error(`page session reload returned ${res.status}`); }
            catch (error) { lastError = error; }
          }
          captureServerErrorDiagnostic("document.transaction.page_reload", lastError, { spaceId: committedPage.spaceId, pageId: committedPage.pageId });
        })());
      }
    }
    if (sideEffects.length) await Promise.all(sideEffects);
    return txResponse;
  } catch (error) {
    throw normalizeTransactionError(error);
  }
}

export async function executeUnifiedDocumentPatch(
  env: Env, input: Pick<UnifiedTransactionExecutionInput, "hostChannelId" | "actor" | "authUser" | "opId"> & { readonly patch: NonNullable<UnifiedTransactionExecutionInput["patch"]> },
): Promise<ChannelDocumentPatchResponse> {
  const sTx = shieldJson(await runUnifiedTransactionCore(env, { ...input, spans: [] }));
  return decodeMbt<ChannelDocumentPatchResponse>(mbt.formatUnifiedPatchResponseJson(input.patch.request.mode, sTx.json), sTx.shielded);
}

export function executeDocumentSessionChanges(
  env: Env,
  input: Pick<UnifiedTransactionExecutionInput, "hostChannelId" | "authUser" | "actor" | "opId" | "session" | "scheduleBackground" | "authorityDatabase" | "treeEdits"> & { changes: readonly { span: DocumentTransactionSpan; insertText: string }[] },
) {
  if (!input.changes.length) throw new Error("Empty document flush");
  return runUnifiedTransactionCore(env, { ...input, spans: input.changes.map((c, spanIndex) => ({ ...c, spanIndex })) });
}

export async function executeUnifiedDocumentTransaction(
  env: Env, input: { readonly hostChannelId: string; readonly authUser: AuthUser; readonly actor: DocumentWriteActor; readonly request: DocumentTransactionRequest; readonly authorityDatabase?: AuthorityDatabase },
): Promise<DocumentTransactionResponse> {
  return runUnifiedTransactionCore(env, {
    hostChannelId: input.hostChannelId, authUser: input.authUser, actor: input.actor, opId: input.request.opId,
    spans: input.request.spans.map((span, spanIndex) => ({ spanIndex, span, insertText: spanIndex === 0 ? input.request.insertText : "" })),
    ...(input.authorityDatabase ? { authorityDatabase: input.authorityDatabase } : {}),
  });
}

export async function undoUnifiedDocumentTransaction(
  env: Env, input: { readonly hostChannelId: string; readonly authUser: AuthUser; readonly actor: DocumentWriteActor; readonly request: DocumentTransactionUndoRequest; readonly authorityDatabase?: AuthorityDatabase },
): Promise<DocumentTransactionResponse> {
  const sReq = shieldJson(input.request);
  const norm = decodeMbt<{ spans: NormalizedSourceEdit[]; incomingClearProofPrefix: string }>(mbt.normalizeUndoTransactionSpansJson(sReq.json), sReq.shielded);
  return runUnifiedTransactionCore(env, {
    hostChannelId: input.hostChannelId, authUser: input.authUser, actor: input.actor, opId: input.request.opId,
    spans: norm.spans, incomingClearProofPrefix: norm.incomingClearProofPrefix,
    ...(input.authorityDatabase ? { authorityDatabase: input.authorityDatabase } : {}),
  });
}
