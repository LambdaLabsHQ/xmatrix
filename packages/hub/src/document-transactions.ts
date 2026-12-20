import {
  DetailedControlError,
  MessageAuthorityError,
  PageControlError,
  PostgresMessageRepository,
  PostgresPageRepository,
  moveDocumentCommentsInTx,
  readSpaceCommandReplay,
  storeSpaceCommandReplay,
  type AuthorityDatabase,
  type PagePrincipal,
} from "@xmatrix/db";
import {
  reassemblePageMarkdownFromBlocks,
  sha256Hex,
  type ChannelDocumentPatchRequest,
  type ChannelDocumentPatchResponse,
  type DocumentAttachmentRestoreEntry,
  type DocumentInverseSpan,
  type DocumentTransactionFlowBlockUpdate,
  type DocumentTransactionRequest,
  type DocumentTransactionResponse,
  type DocumentTransactionSourceReceipt,
  type DocumentTransactionSpan,
  type DocumentTransactionUndoRequest,
  type UnifiedDocumentRef,
} from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import type { messageMutationActor } from "./agent-run-channel-delegation";
import {
  alignDocumentWindowToToken,
  locateDocumentAnchor,
  planChannelDocumentPatch,
  planChannelDocumentRangeEdits,
  planDocumentCommentMoves,
  projectChannelDocumentWindow,
  type ChannelDocumentWindow,
  type ChunkMutationOp,
  type DocumentAnchorErrorCode,
  type RangeEditInput,
  type StorageChunkInput,
} from "./channel-document-adapter";
import {
  appendChannelMessage,
  deliverDocumentPatchBatchSideEffects,
  scheduleChannelLiveDelivery,
} from "./channel-messages";
import { documentEnds, MAX_DOCUMENT_WINDOW_CHUNKS, projectHistoryPayloadWindow, readSelectionHistory } from "./channel-document-window";
import { scheduleChannelAbout } from "./channel-about-schedule";
import { sessionCall, sessionPrincipal } from "./index-routes-pages";
import { guardRunningNornBlocks, nornBlocks } from "./norn-host";
import { runningPageNornPrograms } from "./norn-page-programs";
import { pageRepositoryOptions } from "./page-blocks-flag";
import {
  postgresCachedMessageRoute,
  reanchorTargetInlineComments,
  postgresPrepareAndCommitDocumentPatchInTx,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import { channelAboutEventForMessage, dispatchProductMessageTombstonePostCommit } from "./product-message-post-commit";
import { canonicalJson } from "./relay-v2-primitives";
import { runPrincipalOf } from "./run-principal";
import type { Env } from "./types";

const TRANSACTION_REPLAY_TTL_MS = 24 * 60 * 60 * 1_000;

export type DocumentWriteActor = Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response>;

export class DocumentTransactionHttpError extends DetailedControlError {
  constructor(
    code: string,
    status: 400 | 403 | 404 | 409 | 503,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(code, status, message, status === 503, details);
    this.name = "DocumentTransactionHttpError";
  }
}

export function statusForAnchorError(code: DocumentAnchorErrorCode): 403 | 404 | 409 {
  if (code === "document_readonly") return 403;
  if (code === "target_not_found") return 404;
  return 409;
}

function mapAuthorityFailure(
  status: number,
  code: string,
  message: string,
  readonlyCode: string,
  conflictCode: string,
  detail?: Record<string, unknown>,
): DocumentTransactionHttpError {
  if (status === 403) return new DocumentTransactionHttpError(readonlyCode, 403, message);
  if (status === 404) return new DocumentTransactionHttpError("target_not_found", 404, message);
  if (status === 503) return new DocumentTransactionHttpError(code || "service_unavailable", 503, message);
  if (status === 409) return new DocumentTransactionHttpError(conflictCode, 409, message, detail);
  return new DocumentTransactionHttpError(code || "invalid_request", 400, message);
}

function normalizeTransactionError(error: unknown): DocumentTransactionHttpError {
  if (error instanceof DocumentTransactionHttpError) return error;
  if (error instanceof PageControlError) {
    return mapAuthorityFailure(
      error.status === 409 || error.code === "page_revision_conflict" ? 409 : error.status,
      error.code,
      error.message,
      error.code === "page_agent_suggest_only" ? "page_agent_suggest_only" : "document_readonly",
      "revision_conflict",
      error.detail && typeof error.detail === "object" ? (error.detail as Record<string, unknown>) : undefined,
    );
  }
  if (error instanceof MessageAuthorityError) {
    const isReadonly = error.status === 403 || error.code === "message_not_editable" || error.code === "forbidden";
    const conflictCode =
      error.code === "idempotency_conflict"
        ? "idempotency_conflict"
        : error.code === "window_mismatch" || error.code === "overlapping_spans"
          ? error.code
          : "revision_conflict";
    return mapAuthorityFailure(isReadonly ? 403 : error.status, error.code, error.message, "document_readonly", conflictCode);
  }
  throw error;
}

function sourceKeyOf(source: UnifiedDocumentRef): string {
  return source.kind === "flow"
    ? `0:flow:${source.channelId}`
    : `1:page:${source.spaceId}:${source.pageId}`;
}

interface NormalizedSourceEdit {
  readonly spanIndex: number;
  readonly span: DocumentTransactionSpan;
  readonly insertText: string;
  readonly restoreAttachments?: readonly DocumentAttachmentRestoreEntry[];
}

interface LoadedFlowSnapshot {
  readonly rawMessages: readonly StorageChunkInput[];
  readonly hasOlder: boolean;
  readonly window: ChannelDocumentWindow;
}

async function loadFlowSnapshot(
  env: Env,
  channelId: string,
  principal: DocumentWriteActor["principal"],
  span: Pick<DocumentTransactionSpan, "windowToken" | "startBlockId" | "endBlockId">,
): Promise<LoadedFlowSnapshot> {
  const restore = span.windowToken?.firstBlockId === null && span.startBlockId;
  const history = await readSelectionHistory(env, {
    channelId, principal, order: "position", documentEndpoints: documentEnds(span),
    limit: restore ? 1 : MAX_DOCUMENT_WINDOW_CHUNKS,
  });
  const window = projectHistoryPayloadWindow(channelId, history);
  if (restore && window.recalledCarrierBlockId !== restore) {
    throw new DocumentTransactionHttpError("window_mismatch", 409, "The cleared document range is no longer available.");
  }
  return { rawMessages: history.messages ?? [], hasOlder: Boolean(history.hasMore), window };
}

function resolveFlowSpanOffsets(
  window: ChannelDocumentWindow,
  span: DocumentTransactionSpan,
): { readonly from: number; readonly to: number } {
  const actualRev = window.view.contentRevision ?? 0;
  if (actualRev !== span.expectedRevision) {
    throw new DocumentTransactionHttpError(
      "revision_conflict",
      409,
      `Flow revision changed (expected ${span.expectedRevision}, current ${actualRev}).`,
      { currentRevision: actualRev, expectedRevision: span.expectedRevision },
    );
  }
  if (span.windowToken) {
    if (span.windowToken.contentRevision !== span.expectedRevision) {
      throw new DocumentTransactionHttpError(
        "window_mismatch",
        409,
        "Span windowToken revision does not match expectedRevision.",
      );
    }
    if (window.chunks.length === 0 && span.windowToken.firstBlockId === null && span.from === 0 && span.to === 0) {
      return { from: 0, to: 0 };
    }
    const aligned = alignDocumentWindowToToken(window, span.windowToken);
    if (!aligned.ok) {
      throw new DocumentTransactionHttpError(aligned.code, 409, aligned.error);
    }
    const absFrom = aligned.offsetShift + span.from;
    const absTo = aligned.offsetShift + span.to;
    const subEnd = aligned.lastChunkIndex >= 0 ? window.chunks[aligned.lastChunkIndex]!.end : 0;
    if (absFrom < aligned.offsetShift || absTo > subEnd || absTo < absFrom) {
      throw new DocumentTransactionHttpError(
        "window_mismatch",
        409,
        "Flow span offsets fall outside the provided windowToken.",
      );
    }
    if (span.startBlockId !== undefined) {
      const located = locateDocumentAnchor(window, {
        startBlockId: span.startBlockId,
        startCharOffset: span.startCharOffset ?? 0,
        endBlockId: span.endBlockId ?? span.startBlockId,
        endCharOffset: span.endCharOffset ?? span.startCharOffset ?? 0,
      });
      if (!located.ok) {
        throw new DocumentTransactionHttpError(located.code, statusForAnchorError(located.code), located.error);
      }
      if (located.anchor.docStart !== absFrom || located.anchor.docEnd !== absTo) {
        throw new DocumentTransactionHttpError(
          "window_mismatch",
          409,
          "Block endpoint offsets disagree with windowToken document offsets.",
        );
      }
    }
    return { from: absFrom, to: absTo };
  }

  if (span.startBlockId !== undefined) {
    const located = locateDocumentAnchor(window, {
      startBlockId: span.startBlockId,
      startCharOffset: span.startCharOffset ?? 0,
      endBlockId: span.endBlockId ?? span.startBlockId,
      endCharOffset: span.endCharOffset ?? span.startCharOffset ?? 0,
    });
    if (!located.ok) {
      throw new DocumentTransactionHttpError(located.code, statusForAnchorError(located.code), located.error);
    }
    return { from: located.anchor.docStart, to: located.anchor.docEnd };
  }

  if (window.view.hasOlder) {
    throw new DocumentTransactionHttpError(
      "window_mismatch",
      409,
      "Paginated Flow spans require windowToken or block endpoints.",
    );
  }
  if (span.from < 0 || span.to < span.from || span.to > window.view.totalChars) {
    throw new DocumentTransactionHttpError(
      "window_mismatch",
      409,
      "Flow span offsets exceed document length.",
    );
  }
  return { from: span.from, to: span.to };
}

export function documentActorSnapshot(actor: DocumentWriteActor): Record<string, unknown> {
  return {
    kind: actor.principal.kind,
    id: actor.principal.id,
    name: actor.from.name ?? actor.from.label ?? actor.principal.id,
    ...(actor.run?.instanceId ? { instanceId: actor.run.instanceId } : {}),
  };
}

interface UnifiedTransactionExecutionInput {
  readonly patch?: {
    readonly request: Exclude<ChannelDocumentPatchRequest, { mode: "append" }>;
    readonly snapshot: LoadedFlowSnapshot;
  };
  readonly hostChannelId: string;
  readonly authUser: AuthUser;
  readonly actor: DocumentWriteActor;
  readonly opId: string;
  readonly spans: readonly NormalizedSourceEdit[];
  readonly incomingClearProofPrefix?: string;
  /** Optional database injection for isolated tests. */
  readonly authorityDatabase?: AuthorityDatabase;
}

async function runUnifiedTransactionCore(
  env: Env,
  input: UnifiedTransactionExecutionInput,
): Promise<DocumentTransactionResponse> {
  const { hostChannelId, authUser, actor, opId, spans } = input;
  const transactionGroupId = crypto.randomUUID();
  const outgoingClearProofPrefix = `tx-clear:${transactionGroupId}`;
  const requestId = `doc-tx:${opId}`.slice(0, 180);

  // Group spans by canonical source while keeping original span indices for result/undo ordering.
  const groupsByKey = new Map<string, { readonly source: UnifiedDocumentRef; readonly edits: NormalizedSourceEdit[] }>();
  for (const entry of spans) {
    if (entry.span.source.kind === "flow" && entry.span.source.channelId !== hostChannelId) {
      throw new DocumentTransactionHttpError(
        "cross_flow_transaction_unsupported",
        400,
        "Flow spans inside a Channel document transaction must target the host Flow.",
      );
    }
    const key = sourceKeyOf(entry.span.source);
    const existing = groupsByKey.get(key);
    if (existing) {
      existing.edits.push(entry);
    } else {
      groupsByKey.set(key, { source: entry.span.source, edits: [entry] });
    }
  }

  if (input.patch) {
    const source = { kind: "flow", channelId: hostChannelId } as const;
    groupsByKey.set(sourceKeyOf(source), { source, edits: [] });
  }
  const orderedSourceKeys = [...groupsByKey.keys()].sort();
  const hasMultipleSources = orderedSourceKeys.length > 1;
  const actorSnapshot = documentActorSnapshot(actor);
  const pagePrincipal: PagePrincipal = runPrincipalOf(authUser);

  const requestDigest = await sha256Hex(
    canonicalJson({
      opId,
      hostChannelId,
      principal: { kind: actor.principal.kind, id: actor.principal.id },
      // Digest the original request. A replay must not resolve its old quote
      // a second time against a document that the first call already changed.
      ...(input.patch ? { patch: input.patch.request } : {
        spans: spans.map(({ span, insertText }) => ({ ...span, insertText })),
      }),
      ...(input.incomingClearProofPrefix ? { undo: input.incomingClearProofPrefix } : {}),
    }),
  );

  try {
    return await withPostgresMessageRequestScope(env, async (scope) => {
      const db = input.authorityDatabase ?? scope.recoveryDatabase;
      const route = await postgresCachedMessageRoute(env, hostChannelId, requestId, { database: db });
      const spaceId = route.placement.spaceId;

      // Fail closed before opening transaction if any Page span crosses Space boundaries.
      for (const key of orderedSourceKeys) {
        const group = groupsByKey.get(key)!;
        if (group.source.kind === "page" && group.source.spaceId !== spaceId) {
          throw new DocumentTransactionHttpError(
            "cross_space_atomic_write_unsupported",
            403,
            "Cross-Space document mutations cannot be committed atomically.",
          );
        }
      }

      // Pre-load Flow snapshot if a Flow source participates, plus any running Norn sets for Page sources.
      let loadedFlow: LoadedFlowSnapshot | undefined;
      const nornRunningByPage = new Map<string, readonly { readonly name: string }[]>();
      for (const key of orderedSourceKeys) {
        const group = groupsByKey.get(key)!;
        if (group.source.kind === "flow") {
          loadedFlow = input.patch?.snapshot ??
            await loadFlowSnapshot(env, group.source.channelId, actor.principal, group.edits[0]!.span);
        } else {
          // An unavailable program registry cannot establish that editing is safe.
          const running = await runningPageNornPrograms(env, {
            spaceId,
            pageId: group.source.pageId,
          });
          nornRunningByPage.set(group.source.pageId, running);
        }
      }

      const placements = spans.flatMap(({ span }) =>
        span.placement && span.source.kind === "page" ? [{ ...span.placement, pageId: span.source.pageId }] : []);
      const host = placements[0];
      if (!loadedFlow && host) loadedFlow = await loadFlowSnapshot(env, hostChannelId, actor.principal, host);

      // Single-Flow tail append (empty channel or explicit `appendAtTail` without mutating prior tail block):
      let pendingTailFlowAppend: {
        readonly channelId: string;
        readonly body: string;
        readonly expectedRevision: number;
        readonly snapshot: LoadedFlowSnapshot;
      } | undefined;

      const messagesRepo = new PostgresMessageRepository(db);
      const pageRepo = new PostgresPageRepository(db, pageRepositoryOptions(env));

      interface PostCommitEffects {
        flowCommitResult?: Record<string, unknown>;
        flowChannelId?: string;
        flowRecalledChunkIds?: readonly string[];
        committedPages: { readonly spaceId: string; readonly pageId: string }[];
      }

      const effects: PostCommitEffects = { committedPages: [] };

      const txResponse = await db.transaction(
        {
          requestId,
          operation: "document.transaction",
          placement: {
            spaceId,
            shardId: route.placement.shardId,
            placementEpoch: route.placement.placementEpoch,
          },
        },
        async (tx) => {
          const replay = await readSpaceCommandReplay(
            tx,
            "document_transaction_replay_read_v1",
            {
              spaceId,
              commandId: `doc-tx:${opId}`,
              commandKind: "document-transaction",
              requestDigest,
            },
            () => new MessageAuthorityError("idempotency_conflict", 409, "opId was reused with different parameters"),
          );
          if (replay) {
            return {
              ...(replay as unknown as DocumentTransactionResponse),
              reused: true,
            };
          }

          if (host) {
            const window = loadedFlow!.window;
            for (const placement of placements) {
              const aligned = alignDocumentWindowToToken(window, placement.windowToken);
              const index = window.chunks.findIndex(chunk => chunk.chunkId === placement.blockId);
              if (!aligned.ok || index < aligned.firstChunkIndex || index > aligned.lastChunkIndex ||
                  !window.chunks[index]?.transclusions?.some(ref =>
                    ref.tokenStart === placement.tokenStart && ref.pageId === placement.pageId)) {
                throw new DocumentTransactionHttpError("window_mismatch", 409, "Embedded document reference changed.");
              }
            }
            // A Page-only selection has no Flow patch to acquire this lock.
            if (!spans.some(({ span }) => span.source.kind === "flow")) {
              await messagesRepo.lockDocumentRevisionInTx(tx, spaceId, hostChannelId, host.windowToken.contentRevision);
            }
          }
          const receiptByKey = new Map<string, DocumentTransactionSourceReceipt>();
          const inverseBySpanIndex = new Map<number, DocumentInverseSpan>();

          for (const key of orderedSourceKeys) {
            const group = groupsByKey.get(key)!;
            if (group.source.kind === "flow") {
              const snapshot = loadedFlow!;
              const flowWindow = snapshot.window;
              const resolvedEdits: (RangeEditInput & { readonly spanIndex: number })[] = group.edits.map((entry) => {
                const { from, to } = resolveFlowSpanOffsets(flowWindow, entry.span);
                return {
                  spanIndex: entry.spanIndex,
                  from,
                  to,
                  insertText: entry.insertText,
                  expectedText: entry.span.expectedText,
                  ...(entry.span.removeAttachmentIds ? { removeAttachmentIds: entry.span.removeAttachmentIds } : {}),
                  ...(entry.span.appendAtTail ? { appendAtTail: true } : {}),
                  ...(entry.restoreAttachments ? { restoreAttachments: entry.restoreAttachments } : {}),
                };
              });

              const sortedFlowEdits = resolvedEdits
                .slice()
                .sort((a, b) => a.from - b.from || a.to - b.to || a.spanIndex - b.spanIndex);

              const plan = input.patch
                ? planChannelDocumentPatch(flowWindow, input.patch.request)
                : planChannelDocumentRangeEdits(flowWindow, sortedFlowEdits, {
                    transactionClearProofPrefix: input.incomingClearProofPrefix,
                  });
              if (!plan.ok) {
                throw new DocumentTransactionHttpError(plan.code, statusForAnchorError(plan.code), plan.error, {
                  matchCount: plan.matchCount,
                });
              }

              const expectedRevision = flowWindow.view.windowToken!.contentRevision;
              const captureInverse = (revision: number, token?: DocumentTransactionSourceReceipt["windowToken"]) => {
                plan.inverseEdits?.forEach((inv, idx) => {
                  const index = input.patch ? idx : sortedFlowEdits[idx]!.spanIndex;
                  inverseBySpanIndex.set(index, {
                    source: group.source, expectedRevision: revision,
                    ...(token ? { windowToken: token } : {}),
                    ...(plan.clearsEntireWindow && plan.clearedAnchorBlockId
                      ? { startBlockId: plan.clearedAnchorBlockId, startCharOffset: 0 } : {}),
                    ...inv,
                  });
                });
              };
              const appendOnly = plan.operations.length === 1 && plan.operations[0]!.kind === "append"
                ? plan.operations[0]!
                : undefined;

              if (appendOnly) {
                // Creating a new trailing paragraph goes through append authority,
                // which cannot participate in a multi-source transaction or empty-clear undo.
                if (hasMultipleSources || input.incomingClearProofPrefix) {
                  throw new DocumentTransactionHttpError("window_mismatch", 409, "Cannot restore or join an empty Flow without its original anchor.");
                }
                pendingTailFlowAppend = {
                  channelId: group.source.channelId,
                  body: appendOnly.body,
                  expectedRevision,
                  snapshot,
                };
                // Placeholder receipt finalized right after append
                const nextRev = expectedRevision + 1;
                receiptByKey.set(key, {
                  source: group.source,
                  newRevision: nextRev,
                  appliedFrom: plan.appliedStart,
                  appliedTo: plan.appliedEnd,
                  totalChars: plan.totalChars,
                });
                captureInverse(nextRev);
                continue;
              }

              const batchOps = plan.operations.filter(
                (op): op is Exclude<ChunkMutationOp, { readonly kind: "append" }> => op.kind !== "append",
              );

              if (batchOps.length === 0) {
                await messagesRepo.lockDocumentRevisionInTx(tx, spaceId, group.source.channelId, expectedRevision);
                const currentWindowToken = flowWindow.view.windowToken!;
                receiptByKey.set(key, {
                  source: group.source,
                  newRevision: expectedRevision,
                  appliedFrom: plan.appliedStart,
                  appliedTo: plan.appliedEnd,
                  totalChars: plan.totalChars,
                  windowToken: currentWindowToken,
                  blocks: flowWindow.view.blocks ?? [],
                  updatedBlocks: [],
                  removedBlockIds: [],
                  evictBlockIds: [],
                });
                captureInverse(expectedRevision, currentWindowToken);
                continue;
              }

              const flowPatchCommandId = `doc-tx-flow:${opId}`;
              const flowPatchDigest = await sha256Hex(
                canonicalJson({
                  flowPatchCommandId,
                  channelId: group.source.channelId,
                  expectedRevision,
                  batchOps,
                }),
              );
              const settledClearProofOpIds =
                plan.clearsEntireWindow && plan.clearedAnchorBlockId
                  ? [`${outgoingClearProofPrefix}:${plan.clearedAnchorBlockId}`]
                  : undefined;

              const flowCommit = await postgresPrepareAndCommitDocumentPatchInTx(
                env,
                tx,
                {
                  requestId,
                  commandId: flowPatchCommandId,
                  requestDigest: flowPatchDigest,
                  spaceId,
                  channelId: group.source.channelId,
                  actor: actor.principal,
                  messages: messagesRepo,
                  authorityDatabase: db,
                },
                {
                  commandId: flowPatchCommandId,
                  channelId: group.source.channelId,
                  operations: batchOps,
                  actorSnapshot,
                  principal: actor.principal,
                  expectedContentRevision: expectedRevision,
                  ...(settledClearProofOpIds ? { settledClearProofOpIds } : {}),
                  forceRecordBlockRevision: plan.clearsEntireWindow === true,
                },
              );

              effects.flowCommitResult = flowCommit;
              effects.flowChannelId = group.source.channelId;
              const removedBlockIds = batchOps.filter((op) => op.kind === "recall").map((op) => op.chunkId);
              effects.flowRecalledChunkIds = removedBlockIds;

              const newRevision =
                typeof flowCommit.contentRevision === "number"
                  ? flowCommit.contentRevision
                  : expectedRevision + 1;

              const editedEntries = Array.isArray(flowCommit.editedMessages)
                ? (flowCommit.editedMessages as { message: Record<string, unknown>; previousBody: string }[])
                : [];
              const editedById = new Map<string, Record<string, unknown>>();
              const updatedBlocks: DocumentTransactionFlowBlockUpdate[] = [];
              for (const { message } of editedEntries) {
                const blockId = String(message.messageId ?? "");
                if (!blockId) continue;
                editedById.set(blockId, message);
                updatedBlocks.push({
                  blockId,
                  entityVersion: Number(message.entityVersion ?? 1),
                  body: typeof message.body === "string" ? message.body : "",
                  ...(typeof message.sequence === "number" ? { sequence: message.sequence } : {}),
                  ...(typeof message.position === "string" ? { position: message.position } : {}),
                  editedAt: typeof message.editedAt === "string" ? message.editedAt : new Date().toISOString(),
                  message,
                });
              }

              const removedSet = new Set(removedBlockIds);
              const nextRawMessages: StorageChunkInput[] = snapshot.rawMessages.map((msg) => {
                if (removedSet.has(msg.messageId)) {
                  return {
                    ...msg,
                    body: "",
                    attachments: [],
                    hasAttachments: false,
                    recalledAt: String(flowCommit.committedAt ?? new Date().toISOString()),
                  };
                }
                const updated = editedById.get(msg.messageId);
                if (updated) {
                  const nextAtts = Array.isArray(updated.attachments) ? updated.attachments : msg.attachments;
                  return {
                    ...msg,
                    recalledAt: null,
                    body: typeof updated.body === "string" ? updated.body : msg.body,
                    entityVersion: Number(updated.entityVersion ?? msg.entityVersion ?? 1),
                    ...(nextAtts !== undefined ? { attachments: nextAtts, hasAttachments: nextAtts !== null && nextAtts.length > 0 } : {}),
                  };
                }
                return msg;
              });

              const nextFlowWindow = projectChannelDocumentWindow(
                group.source.channelId,
                nextRawMessages,
                snapshot.hasOlder,
                {
                  ...(flowWindow.view.historyHeadSequence !== undefined
                    ? { historyHeadSequence: flowWindow.view.historyHeadSequence }
                    : {}),
                  contentRevision: newRevision,
                },
              );
              const collections = await moveDocumentCommentsInTx(tx, {
                spaceId, channelId: group.source.channelId,
                now: String(flowCommit.committedAt ?? new Date().toISOString()),
                changes: planDocumentCommentMoves(
                  flowWindow, nextFlowWindow, plan.inverseEdits ?? [], Boolean(input.incomingClearProofPrefix),
                ),
              });
              // The receipt and live delivery share these committed message records.
              for (const [id, annotations] of collections) {
                const message = editedById.get(id);
                if (message) message.annotations = annotations;
              }
              const nextWindowToken = nextFlowWindow.view.windowToken!;
              const evictBlockIds = [
                ...new Set([...updatedBlocks.map((b) => b.blockId), ...removedBlockIds]),
              ];

              receiptByKey.set(key, {
                source: group.source,
                newRevision,
                appliedFrom: plan.appliedStart,
                appliedTo: plan.appliedEnd,
                totalChars: nextFlowWindow.view.totalChars,
                windowToken: nextWindowToken,
                blocks: nextFlowWindow.view.blocks ?? [],
                updatedBlocks,
                removedBlockIds,
                evictBlockIds,
                ...(plan.cursorAnchor
                  ? {
                      focusBlockId: plan.cursorAnchor.startChunkId,
                      focusCharOffset: plan.cursorAnchor.startCharOffset,
                    }
                  : {}),
              });

              captureInverse(newRevision, nextWindowToken);
            } else {
              // Page source inside the exact same PostgreSQL transaction!
              const pageSource = group.source;
              const expectedRevision = group.edits[0]!.span.expectedRevision;
              for (const entry of group.edits) {
                if (entry.span.expectedRevision !== expectedRevision) {
                  throw new DocumentTransactionHttpError(
                    "revision_conflict",
                    409,
                    "Conflicting expectedRevision values for the same Page in one transaction.",
                  );
                }
              }

              const head = await pageRepo.readHeadInTransaction(tx, {
                spaceId,
                pageId: pageSource.pageId,
                principal: pagePrincipal,
                requireEdit: true,
              });
              if (head.isAgent && head.agentSuggestOnly && (hasMultipleSources || group.edits.length > 0)) {
                throw new DocumentTransactionHttpError(
                  "document_readonly",
                  403,
                  "Direct document range transactions cannot mutate an agent-suggest-only page.",
                );
              }
              if (head.headRevision !== expectedRevision) {
                throw new DocumentTransactionHttpError(
                  "revision_conflict",
                  409,
                  `Page revision changed (expected ${expectedRevision}, current ${head.headRevision}).`,
                  { currentRevision: head.headRevision, expectedRevision },
                );
              }

              const sortedPageEdits = group.edits
                .slice()
                .sort((a, b) => a.span.from - b.span.from || a.span.to - b.span.to || a.spanIndex - b.spanIndex);

              let cursor = 0;
              let outLength = 0;
              const parts: string[] = [];
              const pendingPageInverses: {
                readonly spanIndex: number;
                readonly from: number;
                readonly to: number;
                readonly expectedText: string;
                readonly restoreText: string;
              }[] = [];

              for (const entry of sortedPageEdits) {
                const { from, to, expectedText } = entry.span;
                if (from < 0 || to < from || to > head.body.length) {
                  throw new DocumentTransactionHttpError(
                    "window_mismatch",
                    409,
                    "Page span offsets exceed the current page length.",
                  );
                }
                if (from < cursor) {
                  throw new DocumentTransactionHttpError(
                    "overlapping_spans",
                    409,
                    "Overlapping edit spans on the same Page are refused.",
                  );
                }
                const actualSlice = head.body.slice(from, to);
                if (actualSlice !== expectedText) {
                  throw new DocumentTransactionHttpError(
                    "revision_conflict",
                    409,
                    "Page text changed inside the selected range.",
                  );
                }
                const keep = head.body.slice(cursor, from);
                parts.push(keep, entry.insertText);
                outLength += keep.length;
                pendingPageInverses.push({
                  spanIndex: entry.spanIndex,
                  from: outLength,
                  to: outLength + entry.insertText.length,
                  expectedText: entry.insertText,
                  restoreText: actualSlice,
                });
                outLength += entry.insertText.length;
                cursor = to;
              }
              parts.push(head.body.slice(cursor));
              const nextPageBody = parts.join("");

              const runningPrograms = nornRunningByPage.get(pageSource.pageId);
              if (runningPrograms && runningPrograms.length > 0 && nornBlocks(head.body).length > 0) {
                const violations = guardRunningNornBlocks(head.body, nextPageBody, runningPrograms);
                if (violations.length > 0) {
                  throw new DocumentTransactionHttpError(
                    "document_readonly",
                    403,
                    `Range edit would break running Norn program "${violations[0]!.name}".`,
                  );
                }
              }

              const committedPage = await pageRepo.editInTransaction(tx, {
                spaceId,
                pageId: pageSource.pageId,
                principal: pagePrincipal,
                baseRevision: expectedRevision,
                body: nextPageBody,
                conversationIds: [hostChannelId],
                forbidSuggestion: true,
              });

              effects.committedPages.push({ spaceId, pageId: pageSource.pageId });
              const newPageRev = committedPage.page.headRevision;
              const committedPageBody = committedPage.activeBlocks
                ? reassemblePageMarkdownFromBlocks(committedPage.activeBlocks)
                : nextPageBody;
              const firstInv = pendingPageInverses[0]!;

              receiptByKey.set(key, {
                source: pageSource,
                newRevision: newPageRev,
                appliedFrom: firstInv.from,
                appliedTo: firstInv.to,
                totalChars: committedPageBody.length,
                pageBody: committedPageBody,
                pageTitle: committedPage.page.title,
                updatedAt: committedPage.page.updatedAt,
              });

              for (const inv of pendingPageInverses) {
                inverseBySpanIndex.set(inv.spanIndex, {
                  source: pageSource,
                  expectedRevision: newPageRev,
                  from: inv.from,
                  to: inv.to,
                  expectedText: inv.expectedText,
                  restoreText: inv.restoreText,
                });
              }
            }
          }

          // Preserve caller's original source appearance order for `results` and `undo.inverseSpans`.
          const orderedResults = Array.from(groupsByKey.keys(), key => receiptByKey.get(key)!);
          const orderedInverseSpans = Array.from({ length: input.patch ? 1 : spans.length },
            (_, index) => inverseBySpanIndex.get(index)!);

          const response: DocumentTransactionResponse = {
            ok: true,
            transactionGroupId,
            opId,
            results: orderedResults,
            undo: {
              transactionGroupId,
              inverseSpans: orderedInverseSpans,
            },
          };

          if (!pendingTailFlowAppend) {
            await storeSpaceCommandReplay(tx, "document_transaction_replay_write_v1", {
              spaceId,
              commandId: `doc-tx:${opId}`,
              commandKind: "document-transaction",
              requestDigest,
              result: response as unknown as Record<string, unknown>,
              commitSequence: null,
              at: new Date().toISOString(),
              ttlMs: TRANSACTION_REPLAY_TTL_MS,
            });
          }

          return response;
        },
      );

      if (txResponse.reused) {
        return txResponse;
      }

      // Tail append when creating a new trailing paragraph without mutating the previous tail block.
      if (pendingTailFlowAppend) {
        const messageId = crypto.randomUUID();
        const appended = await appendChannelMessage(env, pendingTailFlowAppend.channelId, {
          commandId: `doc-tx-append:${opId}`,
          messageId,
          channelId: pendingTailFlowAppend.channelId,
          body: pendingTailFlowAppend.body,
          sender: actorSnapshot,
          principal: actor.principal,
        });
        const committedAt = typeof appended.committedAt === "string" ? appended.committedAt : new Date().toISOString();
        const newRevision =
          typeof appended.contentRevision === "number"
            ? appended.contentRevision
            : pendingTailFlowAppend.expectedRevision + 1;
        scheduleChannelLiveDelivery(env, (t) => void t, pendingTailFlowAppend.channelId, {
          messageId,
          channelId: pendingTailFlowAppend.channelId,
          sequence: appended.sequence,
          body: pendingTailFlowAppend.body,
          sentAt: committedAt,
          from: actor.from,
        });
        const aboutEvent = channelAboutEventForMessage(Number(appended.sequence));
        if (aboutEvent) {
          void scheduleChannelAbout(env, { channelId: pendingTailFlowAppend.channelId, event: aboutEvent }).catch(
            () => undefined,
          );
        }
        const appendedRaw: StorageChunkInput = {
          messageId,
          ...(typeof appended.sequence === "number" ? { sequence: appended.sequence } : {}),
          ...(typeof appended.position === "string" ? { position: appended.position } : {}),
          body: pendingTailFlowAppend.body,
          authorKind: actor.principal.kind,
          entityVersion: 1,
        };
        const nextFlowWindow = projectChannelDocumentWindow(
          pendingTailFlowAppend.channelId,
          [...pendingTailFlowAppend.snapshot.rawMessages, appendedRaw],
          pendingTailFlowAppend.snapshot.hasOlder,
          { contentRevision: newRevision },
        );
        const newWindowToken = nextFlowWindow.view.windowToken!;
        const priorReceipt = txResponse.results.find(
          (r) => r.source.kind === "flow" && r.source.channelId === pendingTailFlowAppend!.channelId,
        );
        const updatedFlowReceipt: DocumentTransactionSourceReceipt = {
          source: { kind: "flow", channelId: pendingTailFlowAppend.channelId },
          newRevision,
          appliedFrom: priorReceipt?.appliedFrom ?? 0,
          appliedTo: priorReceipt?.appliedTo ?? pendingTailFlowAppend.body.length,
          totalChars: nextFlowWindow.view.totalChars,
          windowToken: newWindowToken,
          blocks: nextFlowWindow.view.blocks ?? [],
          updatedBlocks: [
            {
              blockId: messageId,
              entityVersion: 1,
              body: pendingTailFlowAppend.body,
              ...(typeof appended.sequence === "number" ? { sequence: appended.sequence } : {}),
              ...(typeof appended.position === "string" ? { position: appended.position } : {}),
              editedAt: committedAt,
            },
          ],
          removedBlockIds: [],
          evictBlockIds: [messageId],
          focusBlockId: messageId,
          focusCharOffset: pendingTailFlowAppend.body.length,
        };
        return {
          ...txResponse,
          results: txResponse.results.map((r) =>
            r.source.kind === "flow" && r.source.channelId === pendingTailFlowAppend!.channelId
              ? updatedFlowReceipt
              : r,
          ),
          undo: {
            ...txResponse.undo,
            inverseSpans: txResponse.undo.inverseSpans.map((inv) =>
              inv.source.kind === "flow" && inv.source.channelId === pendingTailFlowAppend!.channelId
                ? { ...inv, expectedRevision: newRevision, windowToken: newWindowToken }
                : inv,
            ),
          },
        };
      }

      // Post-commit live Yjs DO sync & WebSocket delivery for all mutated Flow blocks and Pages!
      const sideEffects: Promise<unknown>[] = [];
      if (effects.flowCommitResult && effects.flowChannelId) {
        const edits = effects.flowCommitResult.editedMessages;
        const reanchoredCommentMessages: Record<string, unknown>[] = [];
        for (const { message, previousBody } of Array.isArray(edits) ? edits : []) {
          if (typeof message.body !== "string" || previousBody === message.body) continue;
          reanchoredCommentMessages.push(...await reanchorTargetInlineComments(db, {
            requestId, spaceId, channelId: effects.flowChannelId,
            documentRangesCommitted: true,
            targetMessageId: message.messageId, targetParentMessageId: message.parentMessageId,
            previousBody, nextBody: message.body, editedAt: message.editedAt,
          }));
        }
        sideEffects.push(
          deliverDocumentPatchBatchSideEffects(
            env,
            effects.flowChannelId,
            { ...effects.flowCommitResult, reanchoredCommentMessages },
            actor.principal,
            scope,
          ),
        );
        if (actor.principal.kind === "user" && effects.flowRecalledChunkIds && effects.flowRecalledChunkIds.length > 0) {
          const committedAt =
            typeof effects.flowCommitResult.committedAt === "string"
              ? effects.flowCommitResult.committedAt
              : undefined;
          for (const chunkId of effects.flowRecalledChunkIds) {
            sideEffects.push(
              dispatchProductMessageTombstonePostCommit({
                env,
                channelId: effects.flowChannelId,
                messageId: chunkId,
                actorUserId: actor.principal.id,
                ...(committedAt ? { committedAt } : {}),
              }).catch(() => undefined),
            );
          }
        }
      }

      for (const committedPage of effects.committedPages) {
        if (env.RELAY_PAGE_SESSION) {
          sideEffects.push(
            sessionCall(env, committedPage.spaceId, committedPage.pageId, "/internal/reload", {
              principal: sessionPrincipal(authUser, hostChannelId),
            }).catch(() => undefined),
          );
        }
      }

      if (sideEffects.length > 0) {
        await Promise.all(sideEffects);
      }

      return txResponse;
    });
  } catch (error) {
    throw normalizeTransactionError(error);
  }
}

/** Translate the CLI patch response at the edge. Planning, authorization,
 * replay, persistence, undo and delivery are shared with Web selections. */
export async function executeUnifiedDocumentPatch(
  env: Env,
  input: Pick<UnifiedTransactionExecutionInput, "hostChannelId" | "actor" | "authUser" | "opId"> & {
    readonly patch: NonNullable<UnifiedTransactionExecutionInput["patch"]>;
  },
): Promise<ChannelDocumentPatchResponse> {
  const tx = await runUnifiedTransactionCore(env, { ...input, spans: [] });
  const { source: _source, appliedFrom, appliedTo, newRevision, ...fields } = tx.results[0]!;
  return {
    ok: true, mode: input.patch.request.mode, ...fields, appliedStart: appliedFrom, appliedEnd: appliedTo,
    mutatedChunks: fields.evictBlockIds?.length ?? 0,
    contentRevision: newRevision, undo: tx.undo,
  };
}

export async function executeUnifiedDocumentTransaction(
  env: Env,
  input: {
    readonly hostChannelId: string;
    readonly authUser: AuthUser;
    readonly actor: DocumentWriteActor;
    readonly request: DocumentTransactionRequest;
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<DocumentTransactionResponse> {
  const normalizedSpans: NormalizedSourceEdit[] = input.request.spans.map((span, idx) => ({
    spanIndex: idx,
    span,
    insertText: idx === 0 ? input.request.insertText : "",
  }));
  return runUnifiedTransactionCore(env, {
    hostChannelId: input.hostChannelId,
    authUser: input.authUser,
    actor: input.actor,
    opId: input.request.opId,
    spans: normalizedSpans,
    ...(input.authorityDatabase ? { authorityDatabase: input.authorityDatabase } : {}),
  });
}

export async function undoUnifiedDocumentTransaction(
  env: Env,
  input: {
    readonly hostChannelId: string;
    readonly authUser: AuthUser;
    readonly actor: DocumentWriteActor;
    readonly request: DocumentTransactionUndoRequest;
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<DocumentTransactionResponse> {
  const normalizedSpans: NormalizedSourceEdit[] = input.request.undo.inverseSpans.map((inv, idx) => ({
    spanIndex: idx,
    span: {
      source: inv.source,
      expectedRevision: inv.expectedRevision,
      from: inv.from,
      to: inv.to,
      ...(inv.windowToken ? { windowToken: inv.windowToken } : {}),
      ...(inv.startBlockId
        ? { startBlockId: inv.startBlockId, startCharOffset: inv.startCharOffset ?? 0 }
        : {}),
      ...(inv.endBlockId
        ? { endBlockId: inv.endBlockId, endCharOffset: inv.endCharOffset ?? 0 }
        : {}),
      expectedText: inv.expectedText,
    },
    insertText: inv.restoreText,
    ...(inv.restoreAttachments ? { restoreAttachments: inv.restoreAttachments } : {}),
  }));
  return runUnifiedTransactionCore(env, {
    hostChannelId: input.hostChannelId,
    authUser: input.authUser,
    actor: input.actor,
    opId: input.request.opId,
    spans: normalizedSpans,
    incomingClearProofPrefix: `tx-clear:${input.request.undo.transactionGroupId}`,
    ...(input.authorityDatabase ? { authorityDatabase: input.authorityDatabase } : {}),
  });
}
