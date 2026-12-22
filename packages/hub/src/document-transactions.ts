import { DocumentFlushRejected } from "./document-flush-rejection";
import {
  DetailedControlError,
  MessageAuthorityError,
  PageControlError,
  PostgresMessageRepository,
  PostgresPageRepository,
  copySelectedDocumentMediaInTx,
  moveDocumentCommentsInTx, lockFlowCommentAnchorsInTx, moveFlowCommentAnchorsInTx,
  flowDocumentsInTx, saveFlowDocumentsInTx, reanchorChannelSourceSpansInTx, sourceEdits, type DocumentCrdt, type TreeEdit,
  readSpaceCommandReplay,
  retryTransactionBeforeCommit,
  storeSpaceCommandReplay,
  type AuthorityDatabase,
  type PagePrincipal,
} from "@xmatrix/db";
import {
  channelMediaReferences, channelFileReferences, pageMediaReferences, pageFileReferences,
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
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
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
  appendDocumentSectionInTx,
  committedLiveRouting,
  committedWorkTarget,
  deliverDocumentPatchBatchSideEffects,
  scheduleChannelLiveDelivery,
} from "./channel-messages";
import { documentEnds, MAX_DOCUMENT_WINDOW_CHUNKS, projectHistoryPayloadWindow, readLegacySelectionHistory, readSelectionHistory } from "./channel-document-window";
import { sessionCall, sessionPrincipal } from "./page-session-client";
import { guardRunningNornBlocks, nornBlocks } from "./norn-host";
import { loadSpaceLibraryCatalog, runningPageNornPrograms } from "./norn-page-programs";
import { pageRepositoryOptions } from "./page-blocks-flag";
import {
  postgresCachedMessageRoute,
  reanchorTargetInlineComments,
  postgresPrepareAndCommitDocumentPatchInTx,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import {
  dispatchProductMessageEditPostCommit,
  dispatchProductMessagePostCommit,
  dispatchProductMessageTombstonePostCommit,
} from "./product-message-post-commit";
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
  const history = await (restore ? readLegacySelectionHistory : readSelectionHistory)(env, {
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
  const label = actor.from.label ?? actor.from.name ?? actor.principal.id;
  return {
    kind: actor.principal.kind,
    id: actor.principal.id,
    name: actor.from.name ?? label,
    label,
    ...(actor.principal.kind === "user"
      ? { userId: actor.principal.id }
      : { identityId: actor.principal.id }),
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
  readonly session?: { readonly launch?: boolean; readonly wait?: boolean; readonly invocationSelections?: unknown };
  readonly treeEdits?: ReadonlyMap<string, readonly TreeEdit[]>;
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

  // This handler belongs only to reads before BEGIN and to the SQL attempt.
  // A 4xx during publication cannot establish that COMMIT failed.
  function beforeCommitFailure(error: unknown): never {
    if (!input.session) throw error;
    if (error instanceof MessageAuthorityError && error.status >= 500) throw error;
    const rejection = normalizeTransactionError(error);
    if (rejection.status < 400 || rejection.status >= 500) throw rejection;
    throw new DocumentFlushRejected(rejection.code, rejection.message);
  }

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
  const transfers: { pageId: string; hash: string; toPage: boolean }[] = [];
  if (hasMultipleSources) {
    for (const group of groupsByKey.values()) {
      const dest = group.source;
      const toPage = dest.kind === "page";
      for (const [index, entry] of group.edits.entries()) {
        let text = entry.insertText;
        if (!text) continue;
        for (const [kind, files] of [
          ["media", toPage ? channelMediaReferences(text) : pageMediaReferences(text)],
          ["file", toPage ? channelFileReferences(text) : pageFileReferences(text)],
        ] as const) {
          for (const file of files) {
            const ref = `xmatrix:${toPage ? "channel" : "page"}-${kind}/${file}`;
            const src = spans.find(e => e.span.source.kind !== dest.kind && e.span.expectedText?.includes(ref))?.span.source;
            const page = toPage ? dest : src;
            if (!src || page?.kind !== "page") continue;
            transfers.push({ pageId: page.pageId, hash: file.slice(0, 64), toPage });
            text = text.replaceAll(ref, `xmatrix:${toPage ? "page" : "channel"}-${kind}/${file}`);
          }
        }
        if (text !== entry.insertText) group.edits[index] = { ...entry, insertText: text };
      }
    }
  }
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
        spans: spans.map(({ span, insertText, restoreAttachments }) => ({ ...span, insertText, ...(restoreAttachments ? { restoreAttachments } : {}) })),
      }),
      ...(input.session ? { session: input.session } : {}),
      ...(input.incomingClearProofPrefix ? { undo: input.incomingClearProofPrefix } : {}),
    }),
  );

  try {
    return await withPostgresMessageRequestScope(env, async (scope) => {
      const db = input.authorityDatabase ?? scope.recoveryDatabase;
      const route = await postgresCachedMessageRoute(env, hostChannelId, requestId, { database: db }).catch(beforeCommitFailure);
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
      const nornSpaceLibrariesByPage = new Map<string, Readonly<Record<string, string>>>();
      for (const key of orderedSourceKeys) {
        const group = groupsByKey.get(key)!;
        if (group.source.kind === "flow") {
          loadedFlow = input.patch?.snapshot ??
            await loadFlowSnapshot(env, group.source.channelId, actor.principal, group.edits[0]!.span).catch(beforeCommitFailure);
        } else {
          // An unavailable program registry cannot establish that editing is safe.
          const running = await runningPageNornPrograms(env, {
            spaceId,
            pageId: group.source.pageId,
          });
          nornRunningByPage.set(group.source.pageId, running);
          if (running.length > 0) {
            const catalog = await loadSpaceLibraryCatalog(env, {
              spaceId,
              principal: pagePrincipal,
            }).catch(() => undefined);
            if (catalog) nornSpaceLibrariesByPage.set(group.source.pageId, catalog.libraries);
          }
        }
      }

      const placements = spans.flatMap(({ span }) =>
        span.placement && span.source.kind === "page" ? [{ ...span.placement, pageId: span.source.pageId }] : []);
      const host = placements[0];
      if (!loadedFlow && host) loadedFlow = await loadFlowSnapshot(env, hostChannelId, actor.principal, host);

      const initialLoadedFlow = loadedFlow;
      const messagesRepo = new PostgresMessageRepository(db);
      const pageRepo = new PostgresPageRepository(db, pageRepositoryOptions(env));

      interface PostCommitEffects {
        movedComments?: boolean;
        publishAppend?: () => Promise<void>;
        flowCommitResult?: Record<string, unknown>;
        flowChannelId?: string;
        flowRecalledChunkIds?: readonly string[];
        committedPages: { readonly spaceId: string; readonly pageId: string }[];
      }

      let effects: PostCommitEffects = { committedPages: [] };

      // XMATRIX-HUB-J8/J9/K6: the whole document transaction is database-only
      // until COMMIT. A fast pre-COMMIT 08006 or 55P03 lock deadline replays
      // once on a fresh session; bound replay start to 8s so a 10s PG
      // transaction_timeout (25P04 surfaced as 08006 via Hyperdrive) does not
      // spend a second 10s attempt holding the channel lock.
      const replayBeforeMs = Date.now() + 8_000;
      const txResponse = await retryTransactionBeforeCommit(
        db,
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
          effects = { committedPages: [] };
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

          // An inverse is supplied by the client. Only restore blobs named in
          // an actual receipt for this principal, channel and target revision.
          const proofKey = async (prefix: string, media: unknown) => ({
            commandId: `doc-media:${prefix}`, commandKind: "document-media-undo", spaceId,
            requestDigest: await sha256Hex(canonicalJson({ hostChannelId, principal: actor.principal, media })),
          });
          const incoming = spans.filter(e => e.restoreAttachments?.length)
            .map(e => [e.span.source, e.span.expectedRevision, e.restoreAttachments]);
          if (incoming.length) {
            const denied = () => new DocumentTransactionHttpError("invalid_undo", 409, "Attachment undo receipt is invalid or expired.");
            if (!input.incomingClearProofPrefix || !await readSpaceCommandReplay(tx, "document_media_undo_read_v1",
              await proofKey(input.incomingClearProofPrefix, incoming), denied)) throw denied();
          }

          // Selection reads may prefetch older rows. A Yjs receipt must describe
          // exactly the ticketed sections, never a larger history page. Reset the
          // preloaded snapshot on every attempt so a pre-COMMIT replay projects
          // the same window once.
          loadedFlow = initialLoadedFlow;
          const sessionToken = input.session && spans[0]?.span.windowToken;
          if (loadedFlow && sessionToken) {
            const aligned = alignDocumentWindowToToken(loadedFlow.window, sessionToken);
            if (!aligned.ok) throw new DocumentTransactionHttpError(aligned.code, 409, aligned.error);
            const visible = new Set(loadedFlow.window.chunks.slice(aligned.firstChunkIndex, aligned.lastChunkIndex + 1)
              .map(chunk => chunk.chunkId));
            const rawMessages = loadedFlow.rawMessages.filter(row => visible.has(row.messageId));
            const hasOlder = loadedFlow.hasOlder || aligned.firstChunkIndex > 0;
            const { historyHeadSequence, contentRevision } = loadedFlow.window.view;
            loadedFlow = { rawMessages, hasOlder, window: projectChannelDocumentWindow(hostChannelId,
              rawMessages, hasOlder, { historyHeadSequence, contentRevision }) };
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
              const append = plan.operations.find(op => op.kind === "append");
              if (append && (hasMultipleSources || input.incomingClearProofPrefix)) {
                throw new DocumentTransactionHttpError("window_mismatch", 409, "Cannot restore or join an empty Flow without its original anchor.");
              }

              const batchOps = plan.operations.filter(
                (op): op is Exclude<ChunkMutationOp, { readonly kind: "append" }> => op.kind !== "append",
              );

              if (!batchOps.length) {
                await messagesRepo.lockDocumentRevisionInTx(tx, spaceId, group.source.channelId, expectedRevision);
              }
              let flowCommit: Record<string, unknown> = { contentRevision: expectedRevision };
              if (batchOps.length) {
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

                flowCommit = await postgresPrepareAndCommitDocumentPatchInTx(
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
                    ...(input.session?.launch !== undefined ? { launch: input.session.launch } : {}),
                    ...(input.session?.invocationSelections !== undefined
                      ? { invocationSelections: input.session.invocationSelections }
                      : {}),
                  },
                );

                effects.flowCommitResult = flowCommit;
                effects.flowChannelId = group.source.channelId;
              }
              const removedBlockIds = batchOps.filter((op) => op.kind === "recall").map((op) => op.chunkId);
              effects.flowRecalledChunkIds = removedBlockIds;

              let newRevision =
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

              let appendedBlockId: string | undefined;
              if (append) {
                const channelId = group.source.channelId;
                const messageId = crypto.randomUUID();
                const body = append.body;
                const { committed, afterCommit } = await appendDocumentSectionInTx(env, db, tx, route.placement, channelId, {
                  commandId: `doc-tx-append:${opId}`, messageId, channelId, body,
                  sender: actorSnapshot, principal: actor.principal, ...input.session,
                });
                appendedBlockId = messageId;
                const sequence = Number(committed.sequence);
                const position = typeof committed.position === "string" ? committed.position : undefined;
                const editedAt = String(committed.committedAt ?? new Date().toISOString());
                newRevision = Number(committed.contentRevision ?? newRevision + 1);
                updatedBlocks.push({ blockId: messageId, sequence, position, body, entityVersion: 1, editedAt });
                nextRawMessages.push({ messageId, sequence, position, body, authorKind: actor.principal.kind, entityVersion: 1 });
                effects.publishAppend = async () => {
                  const tasks: Promise<unknown>[] = [];
                  const scheduleBackground = (task: Promise<unknown>) => { tasks.push(task); };
                  scheduleChannelLiveDelivery(env, scheduleBackground, channelId, {
                    messageId, channelId, sequence, position, body, sentAt: editedAt, from: actor.from, entityVersion: 1,
                  }, committedLiveRouting(committed));
                  tasks.push(afterCommit(), dispatchProductMessagePostCommit({
                    env, channelId, messageId, body, sequence, committedAt: editedAt, scheduleBackground,
                    actorUserId: authUser.id, senderKind: actor.principal.kind, senderId: actor.principal.id,
                    skipFirstMessageAutoStart: input.session?.launch === false,
                    hasInvocationSelections: input.session?.invocationSelections !== undefined,
                    workTarget: committedWorkTarget(committed),
                  }));
                  while (tasks.length) await Promise.allSettled(tasks.splice(0));
                };
              }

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
              const commentScope = { spaceId, channelId: group.source.channelId,
                now: String(flowCommit.committedAt ?? new Date().toISOString()) };
              const byBlock = new Map(flowWindow.chunks.map(chunk => [chunk.chunkId, chunk]));
              const changedChunks = nextFlowWindow.chunks
                .map((chunk) => ({ chunk, prior: byBlock.get(chunk.chunkId) }))
                .filter((entry): entry is { chunk: typeof nextFlowWindow.chunks[number]; prior: NonNullable<typeof entry.prior> } =>
                  Boolean(entry.prior && entry.prior.body !== entry.chunk.body));
              const documents = new Map<string, DocumentCrdt>();
              if (changedChunks.length) {
                const loadedDocs = await flowDocumentsInTx(tx, {
                  ...commentScope,
                  blocks: changedChunks.map(({ chunk, prior }) => ({ blockId: chunk.chunkId, body: prior.body })),
                });
                const savedEntries: { blockId: string; document: DocumentCrdt }[] = [];
                const spanChanges: { blockId: string; previousBody: string; nextBody: string; document: DocumentCrdt; revision: number }[] = [];
                for (const { chunk, prior } of changedChunks) {
                  const blockId = chunk.chunkId;
                  const previous = loadedDocs.get(blockId)!;
                  const edits = input.treeEdits?.get(blockId) ?? sourceEdits(previous, chunk.body,
                    (plan.forwardEdits ?? []).flatMap(edit => {
                      if (edit.from < prior.start || edit.to > prior.end) return [];
                      return [{ from: edit.from - prior.start, to: edit.to - prior.start, insert: edit.insertText }];
                    }));
                  const document = previous.advance(chunk.body, edits);
                  documents.set(blockId, document);
                  savedEntries.push({ blockId, document });
                  spanChanges.push({ blockId, previousBody: prior.body, nextBody: chunk.body, document, revision: newRevision });
                }
                await saveFlowDocumentsInTx(tx, { ...commentScope, entries: savedEntries });
                if (await reanchorChannelSourceSpansInTx(tx, { ...commentScope, changes: spanChanges })) {
                  effects.movedComments = true;
                }
              }
              const anchors = await lockFlowCommentAnchorsInTx(tx, { ...commentScope, blockIds: [...byBlock.keys()] });
              const entries = anchors.map(entry => {
                const chunk = byBlock.get(entry.chunkId)!;
                return { ...entry, chunkStart: chunk.start, chunkLength: chunk.body.length };
              });
              const flowAnchorMoves = planDocumentCommentMoves(flowWindow, nextFlowWindow, plan.inverseEdits ?? [],
                Boolean(input.incomingClearProofPrefix), entries, documents);
              if (flowAnchorMoves.length) {
                effects.movedComments = true;
                await moveFlowCommentAnchorsInTx(tx, { ...commentScope, changes: flowAnchorMoves });
              }
              const collections = await moveDocumentCommentsInTx(tx, {
                spaceId, channelId: group.source.channelId,
                now: String(flowCommit.committedAt ?? new Date().toISOString()),
                changes: planDocumentCommentMoves(
                  flowWindow, nextFlowWindow, plan.inverseEdits ?? [], Boolean(input.incomingClearProofPrefix), undefined, documents,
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
                ...(appendedBlockId ? { focusBlockId: appendedBlockId, focusCharOffset: append!.body.length }
                  : plan.cursorAnchor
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
                const violations = guardRunningNornBlocks(head.body, nextPageBody, runningPrograms, {
                  extraLibraries: nornSpaceLibrariesByPage.get(pageSource.pageId),
                });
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
                sourceEdits: sortedPageEdits.map(({ span, insertText }) => ({
                  from: span.from, to: span.to, insert: insertText,
                })),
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

          for (const transfer of transfers) {
            if (!await copySelectedDocumentMediaInTx(tx, { ...transfer, spaceId, channelId: hostChannelId })) {
              throw new DocumentTransactionHttpError("target_not_found", 404, "Selected media is no longer available.");
            }
          }

          // Preserve caller's original source appearance order for `results` and `undo.inverseSpans`.
          const orderedResults = Array.from(groupsByKey.keys(), key => receiptByKey.get(key)!);
          const orderedInverseSpans = Array.from({ length: input.patch ? 1 : spans.length },
            (_, index) => inverseBySpanIndex.get(index)!);

          const outgoing = orderedInverseSpans.filter(s => s?.restoreAttachments?.length)
            .map(s => [s.source, s.expectedRevision, s.restoreAttachments]);
          if (outgoing.length) {
            await storeSpaceCommandReplay(tx, "document_media_undo_write_v1", {
              ...await proofKey(outgoingClearProofPrefix, outgoing), result: { approved: true },
              commitSequence: null, at: new Date().toISOString(), ttlMs: TRANSACTION_REPLAY_TTL_MS,
            });
          }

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
          return response;
        },
        replayBeforeMs,
      ).catch(beforeCommitFailure);

      if (txResponse.reused) return txResponse;
      if (effects.publishAppend) await effects.publishAppend();

      // Post-commit live Yjs DO sync & WebSocket delivery for all mutated Flow blocks and Pages!
      const sideEffects: Promise<unknown>[] = [];
      if (effects.flowCommitResult && effects.flowChannelId) {
        if (effects.movedComments) sideEffects.push(publishDocumentCommentsChanged(env, effects.flowChannelId));
        const edits = effects.flowCommitResult.editedMessages;
        const reanchoredCommentMessages: Record<string, unknown>[] = [];
        for (const { message, previousBody } of Array.isArray(edits) ? edits : []) {
          if (typeof message.body !== "string" || previousBody === message.body) continue;
          reanchoredCommentMessages.push(...await reanchorTargetInlineComments(db, {
            requestId, spaceId, channelId: effects.flowChannelId,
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
            ...(input.session?.launch === false ? [{ skipLaunchDispatch: true }] : []),
          ).then(async ({ editPostCommits }) => {
            if (editPostCommits.length > 0) {
              await Promise.all(
                editPostCommits.map((editPostCommit) =>
                  dispatchProductMessageEditPostCommit({ env, ...editPostCommit }).catch(() => undefined),
                ),
              );
            }
          }),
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
          sideEffects.push((async () => {
            const payload = { principal: sessionPrincipal(authUser, hostChannelId) };
            let lastError: unknown;
            for (let attempt = 0; attempt < 2; attempt += 1) {
              try {
                const res = await sessionCall(env, committedPage.spaceId, committedPage.pageId, "/internal/reload", payload);
                if (res.ok) return;
                lastError = new Error(`page session reload returned ${res.status}`);
              } catch (error) {
                lastError = error;
              }
            }
            captureServerErrorDiagnostic("document.transaction.page_reload", lastError, {
              spaceId: committedPage.spaceId,
              pageId: committedPage.pageId,
            });
          })());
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

/** Private session port. Each replacement belongs to one addressed section.
 * Public range transactions still insert just once, at their first span. */
export function executeDocumentSessionChanges(
  env: Env,
  input: Pick<UnifiedTransactionExecutionInput, "hostChannelId" | "authUser" | "actor" | "opId" | "session" | "authorityDatabase" | "treeEdits">
    & { changes: readonly { span: DocumentTransactionSpan; insertText: string }[] },
) {
  if (!input.changes.length) throw new Error("Empty document flush");
  return runUnifiedTransactionCore(env, {
    ...input, spans: input.changes.map((change, spanIndex) => ({ ...change, spanIndex })),
  });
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
      ...(inv.removeAttachmentIds?.length ? { removeAttachmentIds: inv.removeAttachmentIds } : {}),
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
