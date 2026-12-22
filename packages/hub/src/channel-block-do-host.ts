import { base64UrlDecodeBytes } from "./relay-v2-primitives";
import { resolveVoiceFinal } from "./voice-handoff-authority";
import type { AuthorityPrincipal } from "./product-message-command";
import {
  blockSessionAlarmAction,
  blockSessionDormantReloadAction,
  blockSessionIdleSettleAction,
} from "@xmatrix/core-mbt";
import {
  messagePublicationEvidence,
  plainRecord,
  type BlockStreamMode,
  type BlockStreamPlacement,
  type ChannelAttachment,
  type MessageSender,
} from "@xmatrix/protocol";
import {
  AGENT_STREAM_INACTIVITY_TTL_MS,
  ChannelBlockPersistError,
  ChannelBlockSession,
  type ChannelBlockLoadedHead,
  type ChannelBlockPersistedState,
  type ChannelBlockSessionPrincipal,
} from "./channel-block-session";
import { concatByteChunks, DOC_UPDATE_CHUNK_SIZE_BYTES, splitBytesIntoChunks } from "./page-block-shards";
import {
  type ChunkedSlotRef,
  cleanupSupersededByteChunks,
  createDoSocketPorts,
  decodeLengthPrefixedBytes,
  encodeLengthPrefixedBytes,
  issueDoTicket,
  loadByteChunks,
  scheduleDoAlarm,
  scheduleDoBackground,
  upgradeDoWebSocket,
  validateDoTicketUpgrade,
  waitUntilOrAwait,
  writeByteChunks,
} from "./do-chunked-storage";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import {
  appendChannelMessage,
  channelMessageCommand,
  committedEditPostCommit,
  committedLiveRouting,
  committedWorkTarget,
  scheduleChannelLiveDelivery,
} from "./channel-messages";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import {
  dispatchProductMessageEditPostCommit,
  dispatchProductMessagePostCommit,
  dispatchProductMessageTombstonePostCommit,
} from "./product-message-post-commit";
import { postgresReadCollaborativeChannelBlock } from "./postgres-message-authority";
import type { Env } from "./types";

const CHANNEL_BLOCK_TICKET_TTL_MS = 60_000;
const CHANNEL_BLOCK_MAX_CONNECTIONS = 64;
export const CHANNEL_BLOCK_IDLE_COMMIT_MS = 2_500;
export const CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS = 6_000;
export const CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS = 6;
const STORAGE_IDENTITY_KEY = "channelBlockIdentity";
const STORAGE_STATE_KEY = "channelBlockState";
const STORAGE_STATE_CHUNK_PREFIX = "channelBlockChunk:";
const STORAGE_ALARM_RETRY_KEY = "channelBlockAlarmRetryCount";
const STORAGE_INLINE_STATE_LIMIT_BYTES = 64 * 1024;

interface StoredChannelBlockStateEnvelope {
  readonly chunked?: true;
  readonly chunkGen?: string;
  readonly chunkCount?: number;
}

interface ChannelBlockSocketAttachment {
  readonly kind: "channel-block";
  readonly connectionId: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly principal: ChannelBlockSessionPrincipal;
  readonly canEdit: boolean;
}

interface ChannelBlockTicket extends Omit<ChannelBlockSocketAttachment, "kind" | "connectionId"> {
  readonly head?: ChannelBlockLoadedHead;
  readonly expiresAt: number;
}

interface ChannelBlockIdentity {
  readonly channelId: string;
  readonly blockId: string;
}

async function saveChannelBlockPersistedState(
  storage: DurableObjectStorage,
  state: ChannelBlockPersistedState,
  prevChunk: ChunkedSlotRef,
): Promise<ChunkedSlotRef> {
  const { update, ...rest } = state;
  const encoded = encodeLengthPrefixedBytes(JSON.stringify(rest), update);
  let nextGen: string | undefined;
  let nextCount = 0;
  if (encoded.byteLength > STORAGE_INLINE_STATE_LIMIT_BYTES) {
    const chunks = splitBytesIntoChunks(encoded, DOC_UPDATE_CHUNK_SIZE_BYTES);
    nextGen = crypto.randomUUID();
    nextCount = chunks.length;
    await writeByteChunks(storage, STORAGE_STATE_CHUNK_PREFIX, chunks, nextGen);
    await storage.put(STORAGE_STATE_KEY, { chunked: true, chunkGen: nextGen, chunkCount: nextCount } satisfies StoredChannelBlockStateEnvelope);
  } else {
    await storage.put(STORAGE_STATE_KEY, state);
  }
  return cleanupSupersededByteChunks(storage, STORAGE_STATE_CHUNK_PREFIX, prevChunk, nextCount, nextGen);
}

async function loadChannelBlockPersistedState(
  storage: DurableObjectStorage,
): Promise<{ state: ChannelBlockPersistedState | null; chunk: ChunkedSlotRef }> {
  const raw = await storage.get<ChannelBlockPersistedState | StoredChannelBlockStateEnvelope>(STORAGE_STATE_KEY);
  if (!raw) return { state: null, chunk: { count: 0 } };
  const envelope = raw as StoredChannelBlockStateEnvelope;
  if (envelope.chunked === true && envelope.chunkGen && (envelope.chunkCount ?? 0) > 0) {
    const chunks = await loadByteChunks(storage, STORAGE_STATE_CHUNK_PREFIX, envelope.chunkCount!, envelope.chunkGen);
    const decoded = chunks ? decodeLengthPrefixedBytes(concatByteChunks(chunks)) : null;
    if (!decoded) return { state: null, chunk: { count: 0 } };
    try {
      const rest = JSON.parse(decoded.headText) as Omit<ChannelBlockPersistedState, "update">;
      return { state: { ...rest, update: decoded.tailBytes }, chunk: { gen: envelope.chunkGen, count: envelope.chunkCount! } };
    } catch {
      return { state: null, chunk: { count: 0 } };
    }
  }
  return { state: raw as ChannelBlockPersistedState, chunk: { count: 0 } };
}

export function channelBlockAlarmRetryDelayMs(attemptIndex: number): number {
  const clamped = Math.min(Math.max(0, Math.floor(attemptIndex)), CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS - 1);
  return CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS * (2 ** clamped);
}

export function buildBlockStreamCreateCommand(input: {
  readonly baseCommand: Record<string, unknown>;
  readonly convergedBody: string;
  readonly placement?: BlockStreamPlacement;
}): Record<string, unknown> {
  const existingResidual = plainRecord(input.baseCommand.residual) ?? {};
  const placementAfter = typeof input.placement?.afterMessageId === "string" ? input.placement.afterMessageId.trim() : "";
  const placementUnder = typeof input.placement?.underMessageId === "string" ? input.placement.underMessageId.trim() : "";
  const placementReplyTo = typeof input.placement?.replyToMessageId === "string" ? input.placement.replyToMessageId.trim() : "";
  const mergedResidual: Record<string, unknown> = {
    ...existingResidual,
    ...(placementReplyTo ? { replyToMessageId: placementReplyTo } : {}),
    ...(placementAfter ? { afterMessageId: placementAfter } : {}),
  };
  return {
    ...input.baseCommand,
    body: input.convergedBody,
    ...(placementAfter ? { afterMessageId: placementAfter } : {}),
    ...(placementUnder ? { underMessageId: placementUnder } : {}),
    ...(Object.keys(mergedResidual).length > 0 ? { residual: mergedResidual } : {}),
  };
}

function isChannelBlockAttachment(att: unknown): att is ChannelBlockSocketAttachment {
  return Boolean(att && typeof att === "object" && (att as { kind?: unknown }).kind === "channel-block");
}

export function isChannelBlockSocket(socket: WebSocket): boolean {
  return isChannelBlockAttachment(socket.deserializeAttachment());
}

function streamFail(code: string, error: string, status = 200): Response {
  return Response.json({ ok: false, code, error }, { status });
}

function serializeHostError(error: unknown, defaultCode: string, defaultMessage: string) {
  const rec = error && typeof error === "object" ? error as Record<string, unknown> : undefined;
  const detail = typeof rec?.reason === "string" ? rec.reason : rec?.detail;
  const details = plainRecord(rec?.details);
  return {
    status: typeof rec?.status === "number" ? rec.status : 500,
    code: typeof rec?.code === "string" ? rec.code : defaultCode,
    message: error instanceof Error ? error.message : defaultMessage,
    retryable: rec?.retryable === true,
    ...(detail !== undefined ? { detail } : {}),
    ...(details ? { details } : {}),
  };
}

export class ChannelBlockDoHost {
  private readonly tickets = new Map<string, ChannelBlockTicket>();
  private identity: ChannelBlockIdentity | null = null;
  private identityPersisted = false;
  private session: ChannelBlockSession | null = null;
  private rehydrated: Promise<void> | null = null;
  private persistedStateChunk: ChunkedSlotRef = { count: 0 };

  constructor(private readonly ctx: DurableObjectState, private readonly env: Env) {}

  async isChannelBlockAlarm(): Promise<boolean> {
    if (this.identity) return true;
    const [storedId, storedState] = await Promise.all([
      this.ctx.storage.get<ChannelBlockIdentity>(STORAGE_IDENTITY_KEY),
      this.ctx.storage.get(STORAGE_STATE_KEY),
    ]);
    return storedId !== undefined || storedState !== undefined;
  }

  private activeSockets(): WebSocket[] {
    return this.ctx.getWebSockets().filter(isChannelBlockSocket);
  }

  private bind(channelId: string, blockId: string): void {
    if (this.identity && (this.identity.channelId !== channelId || this.identity.blockId !== blockId)) {
      throw new Error("channel block session identity mismatch");
    }
    this.identity = { channelId, blockId };
    this.session ??= this.createSession(channelId, blockId);
  }

  private async dispatchEditPostCommit(receipt: Record<string, unknown>, awaitFallback = true): Promise<void> {
    const editPostCommit = committedEditPostCommit(receipt);
    if (!editPostCommit) return;
    const task = dispatchProductMessageEditPostCommit({ env: this.env, ...editPostCommit }).catch(() => undefined);
    if (awaitFallback) await waitUntilOrAwait(this.ctx, task);
    else scheduleDoBackground(this.ctx, task);
  }

  private async loadAuthoritativeHead(
    channelId: string,
    blockId: string,
    principal: ChannelBlockSessionPrincipal,
  ): Promise<ChannelBlockLoadedHead> {
    const authPrincipal = principal.kind === "agent"
      ? { kind: "agent" as const, id: principal.id, ...(principal.agentSpaceId ? { agentSpaceId: principal.agentSpaceId } : {}) }
      : { kind: "user" as const, id: principal.id };
    const snapshot = await postgresReadCollaborativeChannelBlock(this.env, {
      channelId, blockId, principal: authPrincipal, ...(principal.kind === "agent" ? { allowAgent: true } : {}),
    });
    return {
      body: snapshot.body,
      ...(snapshot.crdtState ? { crdtState: snapshot.crdtState } : {}),
      entityVersion: snapshot.entityVersion,
      ...(snapshot.hasAttachments ? { hasAttachments: true } : {}),
    };
  }

  private createSession(channelId: string, blockId: string): ChannelBlockSession {
    return new ChannelBlockSession({
      channelId,
      blockId,
      loadBlock: (principal) => this.loadAuthoritativeHead(channelId, blockId, principal),
      commitBlock: async ({ principal, body, baseBody, diffPreviousBody, invocationSelections, recoveryOpIds, liveEdits }) => {
        const receipt = await channelMessageCommand(this.env, channelId, "edit-message", {
          commandId: `yjs-flush:${blockId}:${crypto.randomUUID()}`,
          messageId: blockId, channelId, body,
          ...(liveEdits ? { liveEdits } : {}),
          ...(baseBody !== undefined ? { baseBody } : {}),
          ...(diffPreviousBody !== undefined ? { diffPreviousBody } : {}),
          ...(principal.actorSnapshot ? { actorSnapshot: principal.actorSnapshot } : {}),
          ...(invocationSelections !== undefined ? { invocationSelections } : {}),
          ...(recoveryOpIds?.length ? { recoveryOpIds } : {}),
          skipYjsSync: true,
          principal: { kind: "user", id: principal.id },
        });
        await this.dispatchEditPostCommit(receipt, true);
        return {
          entityVersion: Number(receipt.entityVersion ?? 0),
          editedAt: typeof receipt.editedAt === "string" ? receipt.editedAt : new Date().toISOString(),
          ...(typeof receipt.body === "string" ? { body: receipt.body } : {}),
          ...(plainRecord(receipt.editedBy) ? { editedBy: plainRecord(receipt.editedBy) } : {}),
          ...(Array.isArray(receipt.wokenInstanceIds) ? { wokenInstanceIds: receipt.wokenInstanceIds as string[] } : {}),
          ...(Array.isArray(receipt.settledRecoveryOpIds) ? { settledRecoveryOpIds: receipt.settledRecoveryOpIds as string[] } : {}),
        };
      },
      tombstoneBlock: async ({ principal, reason, commandId: callerCommandId, expectedEntityVersion }) => {
        const commandKind = reason === "deleted" ? "delete-message" : "recall-message";
        const commandId = callerCommandId?.trim()
          ? `product:${commandKind}:${callerCommandId.trim().slice(0, 120)}`.slice(0, 200)
          : `yjs-tombstone:${blockId}:${crypto.randomUUID()}`;
        const receipt = await channelMessageCommand(this.env, channelId, commandKind, {
          commandId, messageId: blockId, channelId,
          ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
          skipYjsSync: true,
          principal: { kind: "user", id: principal.id },
        });
        await waitUntilOrAwait(
          this.ctx,
          dispatchProductMessageTombstonePostCommit({
            env: this.env, channelId, messageId: blockId, actorUserId: principal.id,
            ...(typeof receipt.committedAt === "string" ? { committedAt: receipt.committedAt } : {}),
          }).catch(() => undefined),
        );
      },
      persist: async (state) => {
        if (this.identity) await this.persistIdentityIfNeeded(this.identity.channelId, this.identity.blockId);
        this.persistedStateChunk = await saveChannelBlockPersistedState(this.ctx.storage, state, this.persistedStateChunk);
      },
      clearPersisted: async () => {
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
        this.identityPersisted = false;
        this.persistedStateChunk = { count: 0 };
        this.rehydrated = null;
      },
      ...createDoSocketPorts(this.ctx, isChannelBlockAttachment),
    });
  }

  private async persistIdentityIfNeeded(channelId: string, blockId: string): Promise<void> {
    if (this.identityPersisted && this.identity?.channelId === channelId && this.identity?.blockId === blockId) return;
    await this.ctx.storage.put(STORAGE_IDENTITY_KEY, { channelId, blockId } satisfies ChannelBlockIdentity);
    this.identityPersisted = true;
  }

  private async applyHeadAsExternalEdit(session: ChannelBlockSession, head: ChannelBlockLoadedHead): Promise<void> {
    await session.applyExternalEdit({
      entityVersion: head.entityVersion,
      body: head.body,
      authorLabel: "external",
      ...(head.hasAttachments !== undefined ? { hasAttachments: head.hasAttachments } : {}),
    });
  }

  private async loadPersistedAndReconcile(
    loader: ChannelBlockSessionPrincipal | undefined,
    persisted: ChannelBlockPersistedState | null,
    prefetchedHead: ChannelBlockLoadedHead | undefined,
    activeSocketCount: number,
  ): Promise<void> {
    let newerExternalHead: ChannelBlockLoadedHead | null = null;
    if (persisted && activeSocketCount === 0 && loader && this.identity) {
      try {
        const head = prefetchedHead ?? await this.loadAuthoritativeHead(this.identity.channelId, this.identity.blockId, loader);
        const norm = (s: string) => s.replace(/\r\n?/gu, "\n").trim();
        const hasPersistedUnnotified = persisted.unnotifiedCommit === true
          || (typeof persisted.lastNotifiedBody === "string" && norm(persisted.lastNotifiedBody) !== norm(persisted.committedBody));
        const reloadAction = blockSessionDormantReloadAction({
          hasPersisted: true,
          isStaleVersion: head.entityVersion > persisted.entityVersion,
          isCleanBodyDrift: !persisted.dirty && !hasPersistedUnnotified && norm(head.body) !== norm(persisted.committedBody),
        });
        if (reloadAction === "apply_newer_head_preserve_epoch") newerExternalHead = head;
      } catch {
        /* fall back to persisted snapshot on transient PG lookup failure */
      }
    }
    await this.session!.ensureLoaded(loader, persisted, prefetchedHead);
    if (newerExternalHead) await this.applyHeadAsExternalEdit(this.session!, newerExternalHead);
  }

  private async ready(
    principal?: ChannelBlockSessionPrincipal,
    prefetchedHead?: ChannelBlockLoadedHead,
  ): Promise<ChannelBlockSession | null> {
    let evictedStaleSockets = false;
    if (!this.rehydrated) {
      this.rehydrated = (async () => {
        const [storedId, loadedState] = await Promise.all([
          this.identity ? Promise.resolve(this.identity) : this.ctx.storage.get<ChannelBlockIdentity>(STORAGE_IDENTITY_KEY),
          loadChannelBlockPersistedState(this.ctx.storage),
        ]);
        const persisted = loadedState.state;
        this.persistedStateChunk = loadedState.chunk;
        if (storedId) {
          this.bind(storedId.channelId, storedId.blockId);
          this.identityPersisted = true;
        }
        const sockets = this.activeSockets();
        const firstAtt = (sockets[0]?.deserializeAttachment() as ChannelBlockSocketAttachment | null) ?? null;
        if (firstAtt) this.bind(firstAtt.channelId, firstAtt.blockId);
        const loader = firstAtt?.principal ?? principal;
        if (this.session && (persisted || (loader && sockets.length > 0))) {
          if (!persisted && sockets.length > 0) {
            evictedStaleSockets = true;
            for (const socket of sockets) {
              try { socket.close(4010, "CRDT epoch reset"); } catch { /* already closed */ }
            }
            this.rehydrated = null;
            return;
          }
          await this.loadPersistedAndReconcile(loader, persisted ?? null, prefetchedHead, sockets.length);
          for (const socket of sockets) {
            const att = socket.deserializeAttachment();
            if (isChannelBlockAttachment(att)) {
              this.session.connect({ id: att.connectionId, principal: att.principal, canEdit: att.canEdit }, { resumed: true });
            }
          }
        }
      })();
      this.rehydrated.catch(() => { this.rehydrated = null; });
    }
    await this.rehydrated;
    if (evictedStaleSockets) return null;
    if (this.session && !this.session.loaded) {
      const loadedState = await loadChannelBlockPersistedState(this.ctx.storage);
      this.persistedStateChunk = loadedState.chunk;
      const persisted = loadedState.state;
      const loader = principal ?? persisted?.lastEditor;
      if (principal || persisted) {
        await this.loadPersistedAndReconcile(loader, persisted ?? null, prefetchedHead, this.activeSockets().length);
      }
    } else if (
      prefetchedHead
      && this.session?.loaded
      && !this.session.hasPendingEdits
      && !this.session.hasUnnotifiedCommit
      && this.activeSockets().length === 0
      && prefetchedHead.entityVersion > this.session.currentEntityVersion
    ) {
      await this.applyHeadAsExternalEdit(this.session, prefetchedHead);
    }
    return this.session;
  }

  private scheduleIdleCommit(options?: { readonly reset?: boolean; readonly delayMs?: number }): Promise<void> {
    return scheduleDoAlarm(this.ctx.storage, options?.delayMs ?? CHANNEL_BLOCK_IDLE_COMMIT_MS, options?.reset ? "reset" : "if_absent");
  }

  private async clearIdleCommit(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) !== null) await this.ctx.storage.deleteAlarm();
  }

  private clearAlarmRetries(): Promise<boolean> {
    return this.ctx.storage.delete(STORAGE_ALARM_RETRY_KEY);
  }

  private async loadActiveOrPersistedSession(channelId: string, blockId: string): Promise<ChannelBlockSession | null> {
    if (!this.session?.loaded && this.activeSockets().length === 0 && !(await this.ctx.storage.get(STORAGE_STATE_KEY))) {
      return null;
    }
    this.bind(channelId, blockId);
    const session = await this.ready();
    return session?.loaded ? session : null;
  }

  private requireLoadedStreamSession(channelId: string, blockId: string): ChannelBlockSession | Response {
    if (!this.session?.loaded) return streamFail("block_stream_not_open", "No active stream is open on this block");
    this.bind(channelId, blockId);
    return this.session;
  }

  private async settleIdleAlarmAfterMutation(session: ChannelBlockSession, hibernateIfIdle: boolean): Promise<void> {
    const activeClients = this.activeSockets().length;
    const action = blockSessionIdleSettleAction({
      hasActiveAgentStream: session.hasActiveAgentStream,
      activeClients,
      hasPendingEdits: session.hasPendingEdits,
      hasUnnotifiedCommit: session.hasUnnotifiedCommit,
      hibernateIfIdle,
    });
    if (action === "schedule_dirty_alarm") {
      await this.scheduleIdleCommit({ reset: true });
      return;
    }
    if (action === "schedule_unnotified_alarm") {
      if (session.hasIncompleteDeclaration()) {
        await this.clearIdleCommit();
        if (hibernateIfIdle && activeClients === 0 && !session.hasActiveAgentStream) session.hibernate();
        return;
      }
      await this.scheduleIdleCommit({ reset: true, delayMs: CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS });
      return;
    }
    await this.clearIdleCommit();
    if (action === "clear_alarm_and_hibernate") session.hibernate();
  }

  async onRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/ws-channel-block") return this.accept(request);
    if (request.method !== "POST") return Response.json({ error: "Not found" }, { status: 404 });

    if (url.pathname === "/internal/channel-block/ticket") {
      const body = await request.json<{
        ticket?: string; channelId?: string; blockId?: string; principal?: ChannelBlockSessionPrincipal; canEdit?: boolean;
        head?: { body?: unknown; entityVersion?: unknown; hasAttachments?: unknown; document?: unknown };
      }>();
      if (!body.ticket || !body.channelId || !body.blockId || !body.principal?.id) {
        return Response.json({ error: "Invalid channel block ticket request" }, { status: 400 });
      }
      this.bind(body.channelId, body.blockId);
      const prefetchedHead: ChannelBlockLoadedHead | undefined =
        body.head && typeof body.head.body === "string" && typeof body.head.entityVersion === "number"
          ? {
              body: body.head.body, entityVersion: body.head.entityVersion,
              ...(typeof body.head.document === "string" ? { crdtState: base64UrlDecodeBytes(body.head.document) } : {}),
              ...(body.head.hasAttachments === true ? { hasAttachments: true } : {}),
            }
          : undefined;
      if (!issueDoTicket(this.tickets, body.ticket, {
        channelId: body.channelId, blockId: body.blockId, principal: body.principal, canEdit: body.canEdit === true,
        ...(prefetchedHead ? { head: prefetchedHead } : {}),
      }, CHANNEL_BLOCK_TICKET_TTL_MS, CHANNEL_BLOCK_MAX_CONNECTIONS)) {
        return Response.json({ error: "Too many pending block co-editing connections" }, { status: 503 });
      }
      if (!this.session?.loaded) {
        scheduleDoBackground(this.ctx, (async () => {
          await this.persistIdentityIfNeeded(body.channelId!, body.blockId!);
          await this.ready(body.principal, prefetchedHead);
        })().catch(() => undefined));
      }
      return Response.json({ ok: true });
    }

    if (url.pathname === "/internal/channel-block/sync" || url.pathname === "/internal/channel-block/sync-meta") {
      const isMetaOnly = url.pathname === "/internal/channel-block/sync-meta";
      const body = await request.json<{
        channelId?: string; blockId?: string; entityVersion?: number; body?: string; authorLabel?: string; authorId?: string; hasAttachments?: boolean;
      }>().catch(() => null);
      if (!body?.channelId || !body?.blockId || (!isMetaOnly && (typeof body.entityVersion !== "number" || typeof body.body !== "string"))) {
        return Response.json({ error: "Invalid channel block sync payload" }, { status: 400 });
      }
      const session = await this.loadActiveOrPersistedSession(body.channelId, body.blockId);
      if (!session) return Response.json({ applied: false, reason: "session_inactive" });
      if (isMetaOnly) {
        return Response.json(await session.applyExternalMetadata({
          ...(typeof body.entityVersion === "number" ? { entityVersion: body.entityVersion } : {}),
          ...(typeof body.hasAttachments === "boolean" ? { hasAttachments: body.hasAttachments } : {}),
        }));
      }
      const outcome = await session.applyExternalEdit({
        entityVersion: body.entityVersion!, body: body.body!, authorLabel: body.authorLabel || "external",
        ...(typeof body.authorId === "string" && body.authorId ? { authorId: body.authorId } : {}),
        ...(typeof body.hasAttachments === "boolean" ? { hasAttachments: body.hasAttachments } : {}),
      });
      await this.settleIdleAlarmAfterMutation(session, true);
      return Response.json(outcome);
    }

    if (url.pathname === "/internal/channel-block/submit-edit") {
      const payload = await request.json<{
        channelId?: string; blockId?: string; authorLabel?: string; authorId?: string; command?: Record<string, unknown>;
      }>().catch(() => null);
      if (!payload?.channelId || !payload?.blockId || !payload?.command || typeof payload.command.body !== "string") {
        return Response.json({ error: "Invalid channel block submit-edit payload" }, { status: 400 });
      }
      if (this.activeSockets().length === 0 && !this.session?.hasActiveAgentStream) {
        return Response.json({ handled: false, reason: "no_live_editors" });
      }
      this.bind(payload.channelId, payload.blockId);
      const session = await this.ready();
      if (!session?.loaded) return Response.json({ handled: false, reason: "session_inactive" });
      try {
        const command = payload.command;
        if (typeof command.expectedEntityVersion === "number" && command.expectedEntityVersion !== session.currentEntityVersion) {
          return Response.json({
            handled: true,
            error: {
              status: 409, code: "message_version_conflict", message: "Message version changed since you read it",
              retryable: false, details: { currentEntityVersion: session.currentEntityVersion },
            },
          });
        }
        const receipt = await session.submitExternalEdit({
          incomingBody: String(command.body),
          ...(typeof command.baseBody === "string" ? { baseBody: command.baseBody } : {}),
          authorLabel: payload.authorLabel || "external",
          ...(typeof payload.authorId === "string" && payload.authorId ? { authorId: payload.authorId } : {}),
          commitExternal: async (convergedBody, foldedRecoveryOpIds) => {
            const { baseBody: _ignoredBase, ...restCommand } = command;
            const mergedRecoveryOpIds = [
              ...(Array.isArray(restCommand.recoveryOpIds) ? restCommand.recoveryOpIds.filter((s): s is string => typeof s === "string") : []),
              ...(foldedRecoveryOpIds ?? []),
            ];
            const committed = await channelMessageCommand(this.env, payload.channelId!, "edit-message", {
              ...restCommand,
              body: convergedBody,
              ...(mergedRecoveryOpIds.length > 0 ? { recoveryOpIds: [...new Set(mergedRecoveryOpIds)] } : {}),
              skipYjsSync: true,
            });
            await this.dispatchEditPostCommit(committed, true);
            return committed;
          },
        });
        await this.settleIdleAlarmAfterMutation(session, false);
        return Response.json({ handled: true, receipt });
      } catch (error) {
        return Response.json({ handled: true, error: serializeHostError(error, "edit_failed", "Failed to submit external block edit") });
      }
    }

    if (url.pathname === "/internal/channel-block/stream-open") {
      const payload = await request.json<{
        channelId?: string; blockId?: string; ownerId?: string; authorLabel?: string; mode?: BlockStreamMode;
        initialText?: string; baseBody?: string; expectedEntityVersion?: number; placement?: BlockStreamPlacement;
        from?: MessageSender; since?: number; minLiveRev?: number; initialSeq?: number; principal?: ChannelBlockSessionPrincipal;
      }>().catch(() => null);
      if (!payload?.channelId || !payload?.blockId || !payload?.ownerId ||
        (payload.mode !== "create" && payload.mode !== "replace" && payload.mode !== "append")) {
        return streamFail("invalid_payload", "Invalid block stream open payload", 400);
      }
      this.bind(payload.channelId, payload.blockId);
      let session: ChannelBlockSession | null = null;
      try {
        if (payload.mode === "create") {
          session = this.session!;
          session.ensureLoadedForCreate();
        } else {
          if (!payload.principal?.id) return streamFail("invalid_payload", "Principal required for edit stream", 400);
          session = await this.ready(payload.principal);
        }
      } catch (error) {
        const serialized = serializeHostError(error, "stream_open_failed", "Failed to load block for streaming");
        return streamFail(serialized.code, serialized.message);
      }
      if (!session?.loaded) return streamFail("session_inactive", "Block session unavailable");
      const outcome = session.openAgentStream({
        ownerId: payload.ownerId, authorLabel: payload.authorLabel || "agent", mode: payload.mode,
        ...(typeof payload.initialText === "string" ? { initialText: payload.initialText } : {}),
        ...(typeof payload.baseBody === "string" ? { baseBody: payload.baseBody } : {}),
        ...(typeof payload.expectedEntityVersion === "number" && Number.isSafeInteger(payload.expectedEntityVersion) && payload.expectedEntityVersion >= 1
          ? { expectedEntityVersion: payload.expectedEntityVersion } : {}),
        ...(payload.placement ? { placement: payload.placement } : {}),
        ...(payload.from ? { from: payload.from } : {}),
        ...(typeof payload.since === "number" ? { since: payload.since } : {}),
        ...(typeof payload.minLiveRev === "number" ? { minLiveRev: payload.minLiveRev } : {}),
        ...(typeof payload.initialSeq === "number" && Number.isSafeInteger(payload.initialSeq) && payload.initialSeq > 0
          ? { initialSeq: payload.initialSeq } : {}),
      });
      if (outcome.ok) {
        await this.persistIdentityIfNeeded(payload.channelId, payload.blockId);
        await this.scheduleIdleCommit({ delayMs: AGENT_STREAM_INACTIVITY_TTL_MS });
      }
      return Response.json(outcome);
    }

    if (url.pathname === "/internal/channel-block/stream-delta") {
      const payload = await request.json<{ channelId?: string; blockId?: string; ownerId?: string; seq?: number; append?: string }>().catch(() => null);
      if (!payload?.channelId || !payload?.blockId || !payload?.ownerId || typeof payload.seq !== "number" || typeof payload.append !== "string") {
        return streamFail("invalid_payload", "Invalid block stream delta payload", 400);
      }
      const loaded = this.requireLoadedStreamSession(payload.channelId, payload.blockId);
      if (loaded instanceof Response) return loaded;
      return Response.json(loaded.applyAgentStreamDelta({ ownerId: payload.ownerId, seq: payload.seq, append: payload.append }));
    }

    if (url.pathname === "/internal/channel-block/stream-close") {
      return this.handleStreamClose(request);
    }

    if (url.pathname === "/internal/channel-block/stream-abort") {
      const payload = await request.json<{ channelId?: string; blockId?: string; ownerId?: string }>().catch(() => null);
      if (!payload?.channelId || !payload?.blockId || !payload?.ownerId) {
        return streamFail("invalid_payload", "Invalid block stream abort payload", 400);
      }
      if (!this.session?.loaded) return Response.json({ ok: true });
      this.bind(payload.channelId, payload.blockId);
      const outcome = this.session.abortAgentStream({ ownerId: payload.ownerId });
      await this.settleIdleAlarmAfterMutation(this.session, true);
      return Response.json(outcome);
    }

    if (url.pathname === "/internal/channel-block/close") {
      const body = await request.json<{ channelId?: string; blockId?: string; reason?: "recalled" | "deleted" }>().catch(() => null);
      if (!body?.channelId || !body?.blockId || (body.reason !== "recalled" && body.reason !== "deleted")) {
        return Response.json({ error: "Invalid channel block close payload" }, { status: 400 });
      }
      const session = await this.loadActiveOrPersistedSession(body.channelId, body.blockId);
      if (!session) return Response.json({ closed: false });
      await session.applyExternalTombstone(body.reason);
      return Response.json({ closed: true });
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  }

  private async handleStreamClose(request: Request): Promise<Response> {
    const payload = await request.json<{
      channelId?: string; blockId?: string; ownerId?: string; finalBody?: string; actorUserId?: string;
      senderInstanceId?: string; senderRunId?: string; fallbackSender?: Record<string, unknown>;
      createCommand?: Record<string, unknown>; editCommand?: Record<string, unknown>;
    }>().catch(() => null);
    if (!payload?.channelId || !payload?.blockId || !payload?.ownerId) {
      return streamFail("invalid_payload", "Invalid block stream close payload", 400);
    }
    const loaded = this.requireLoadedStreamSession(payload.channelId, payload.blockId);
    if (loaded instanceof Response) return loaded;
    const scheduleBg = (task: Promise<unknown>) => scheduleDoBackground(this.ctx, task);
    const result = await loaded.closeAgentStream({
      ownerId: payload.ownerId,
      ...(typeof payload.finalBody === "string" ? { finalBody: payload.finalBody } : {}),
      commitStream: async ({ isCreate, convergedBody, baseBody, placement, recoveryOpIds }) => {
        if (isCreate) {
          if (!payload.createCommand) {
            throw Object.assign(new Error("Missing createCommand for unpersisted block close"), { code: "invalid_payload" });
          }
          const voiceReply = await resolveVoiceFinal(
            this.env, payload.channelId!, payload.createCommand.principal as AuthorityPrincipal,
            convergedBody, payload.createCommand.finalReplyExecutionId,
          );
          const publishedBody = voiceReply?.goodbye ?? convergedBody;
          const createCmd = buildBlockStreamCreateCommand({
            baseCommand: voiceReply ? { ...payload.createCommand, finalReplyVoiceAction: voiceReply.voiceAction } : payload.createCommand,
            convergedBody: publishedBody, placement,
          });
          const committed = await appendChannelMessage(this.env, payload.channelId!, createCmd);
          const committedSenderSnapshot = plainRecord(committed.senderSnapshot);
          const principal = plainRecord(createCmd.principal) as { kind?: "user" | "agent"; id?: string } | undefined;
          const committedSender = committedSenderSnapshot && principal?.kind && principal?.id
            ? productMessageSenderPresentation(committedSenderSnapshot, principal.kind, principal.id) : undefined;
          const committedAttachments = Array.isArray(committed.attachments) ? committed.attachments as ChannelAttachment[] : undefined;
          const residual = plainRecord(createCmd.residual);
          const appMetadata = plainRecord(residual?.appMetadata);
          const committedAfterMessageId =
            (typeof placement?.afterMessageId === "string" && placement.afterMessageId.trim())
            || (typeof residual?.afterMessageId === "string" && residual.afterMessageId.trim()) || undefined;
          const committedEntityVersion = typeof committed.entityVersion === "number" && committed.entityVersion >= 1
            ? committed.entityVersion : 1;
          scheduleChannelLiveDelivery(this.env, scheduleBg, payload.channelId!, {
            channelId: payload.channelId!, messageId: payload.blockId!, sequence: Number(committed.sequence),
            entityVersion: committedEntityVersion,
            ...(typeof committed.position === "string" ? { position: committed.position } : {}),
            ...(typeof committed.parentMessageId === "string" ? { parentMessageId: committed.parentMessageId } : {}),
            ...(committedAfterMessageId ? { afterMessageId: committedAfterMessageId } : {}),
            ...messagePublicationEvidence(committed),
            body: publishedBody, from: committedSender || payload.fallbackSender,
            sentAt: committed.committedAt, clientMessageId: payload.blockId!,
            ...(placement?.replyToMessageId ? { replyToMessageId: placement.replyToMessageId } : {}),
            ...(appMetadata && Object.keys(appMetadata).length > 0 ? { metadata: appMetadata } : {}),
            ...(committedAttachments?.length ? { attachments: committedAttachments } : {}),
          }, committedLiveRouting(committed));
          if (payload.actorUserId && principal?.kind && principal?.id) {
            scheduleBg(dispatchProductMessagePostCommit({
              env: this.env, channelId: payload.channelId!, messageId: payload.blockId!, body: publishedBody,
              actorUserId: payload.actorUserId, senderKind: principal.kind, senderId: principal.id,
              ...(payload.senderInstanceId ? { senderInstanceId: payload.senderInstanceId } : {}),
              ...(payload.senderRunId ? { senderRunId: payload.senderRunId } : {}),
              committedAt: new Date().toISOString(), scheduleBackground: scheduleBg, sequence: Number(committed.sequence),
              ...(createCmd.launch === false ? { skipFirstMessageAutoStart: true } : {}),
              ...(committed.reused !== true && createCmd.invocationSelections === undefined ? { hasInvocationSelections: false } : {}),
              ...(committedAttachments?.length ? { attachments: committedAttachments } : {}),
              ...(committedWorkTarget(committed) ? { workTarget: committedWorkTarget(committed) } : {}),
            }).catch(() => undefined));
          }
          return { entityVersion: committedEntityVersion, sequence: Number(committed.sequence), body: publishedBody };
        }
        if (!payload.editCommand) {
          throw Object.assign(new Error("Missing editCommand for persisted block close"), { code: "invalid_payload" });
        }
        const { baseBody: _ignoredBase, ...restEdit } = payload.editCommand;
        const committed = await channelMessageCommand(this.env, payload.channelId!, "edit-message", {
          ...restEdit, baseBody, body: convergedBody,
          ...(recoveryOpIds?.length ? { recoveryOpIds } : {}),
          skipYjsSync: true,
        });
        await this.dispatchEditPostCommit(committed, false);
        const settledRecoveryOpIds = Array.isArray(committed.settledRecoveryOpIds)
          ? committed.settledRecoveryOpIds.filter((s): s is string => typeof s === "string") : undefined;
        return {
          entityVersion: typeof committed.entityVersion === "number" ? committed.entityVersion : undefined,
          ...(typeof committed.sequence === "number" ? { sequence: committed.sequence } : {}),
          body: typeof committed.body === "string" ? committed.body : convergedBody,
          ...(settledRecoveryOpIds?.length ? { settledRecoveryOpIds } : {}),
        };
      },
    });
    await this.settleIdleAlarmAfterMutation(loaded, true);
    return Response.json(result);
  }

  private async accept(request: Request): Promise<Response> {
    const validated = validateDoTicketUpgrade(request, this.ctx, this.tickets, {
      header: "x-xmatrix-channel-block-ticket",
      invalidMessage: "Invalid channel block ticket",
      maxConnections: CHANNEL_BLOCK_MAX_CONNECTIONS,
      fullMessage: "Block co-editing session is full",
    });
    if (!validated.ok) return validated.response;
    const { ticket } = validated;
    this.bind(ticket.channelId, ticket.blockId);
    await this.persistIdentityIfNeeded(ticket.channelId, ticket.blockId);
    const session = await this.ready(ticket.principal, ticket.head);
    if (!session) return new Response("Block session unavailable", { status: 503 });
    const attachment: ChannelBlockSocketAttachment = {
      kind: "channel-block", connectionId: crypto.randomUUID(), channelId: ticket.channelId,
      blockId: ticket.blockId, principal: ticket.principal, canEdit: ticket.canEdit,
    };
    return upgradeDoWebSocket(request, this.ctx, attachment, () => {
      session.connect({ id: attachment.connectionId, principal: attachment.principal, canEdit: attachment.canEdit });
    });
  }

  async onSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const attachment = socket.deserializeAttachment();
    if (!isChannelBlockAttachment(attachment) || typeof message === "string") return;
    this.bind(attachment.channelId, attachment.blockId);
    const session = await this.ready(attachment.principal);
    if (!session) return;
    const editEpochBefore = session.currentEditEpoch;
    try {
      await session.receive(attachment.connectionId, new Uint8Array(message));
    } catch (error) {
      if (!(error instanceof ChannelBlockPersistError)) {
        socket.close(1003, "Invalid channel block Yjs frame");
        return;
      }
      captureServerErrorDiagnostic("channel_block.persist_snapshot", error, {
        channelId: attachment.channelId, blockId: attachment.blockId,
      });
    }
    if (session.currentEditEpoch !== editEpochBefore) await this.clearAlarmRetries();
    if (session.hasPendingEdits) {
      await this.scheduleIdleCommit({ reset: session.currentEditEpoch !== editEpochBefore });
    } else if (session.hasUnnotifiedCommit && !session.hasIncompleteDeclaration()) {
      await this.scheduleIdleCommit({ delayMs: CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS });
    } else {
      await this.clearIdleCommit();
    }
  }

  async onSocketClose(socket: WebSocket): Promise<void> {
    const attachment = socket.deserializeAttachment();
    if (!isChannelBlockAttachment(attachment)) return;
    this.bind(attachment.channelId, attachment.blockId);
    const session = await this.ready(attachment.principal);
    if (!session) return;
    await session.disconnect(attachment.connectionId);
    await this.settleIdleAlarmAfterMutation(session, false);
  }

  async onAlarm(): Promise<void> {
    const session = await this.ready();
    if (!session?.loaded) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    session.expireStaleAgentStream();
    const activeClients = this.activeSockets().length;
    const action = blockSessionAlarmAction({
      hasActiveAgentStream: session.hasActiveAgentStream,
      activeClients,
      hasPendingEdits: session.hasPendingEdits,
      deferEmpty: session.shouldDeferIdleFlush({ allowTombstoneEmpty: activeClients === 0 }),
      hasUnnotifiedCommit: session.hasUnnotifiedCommit,
      hasIncompleteDecl: session.hasIncompleteDeclaration(),
    });
    if (action === "keep_active_no_flush") {
      await this.clearAlarmRetries();
      if (session.hasActiveAgentStream) await this.scheduleIdleCommit({ reset: true, delayMs: AGENT_STREAM_INACTIVITY_TTL_MS });
      return;
    }
    if (action === "hibernate_clean") {
      await this.clearAlarmRetries();
      session.hibernate();
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const editEpochBefore = session.currentEditEpoch;
    let threwTransient = false;
    try {
      await session.flush({ reason: activeClients === 0 ? "disconnect" : "idle" });
    } catch {
      threwTransient = true;
    }
    const outcome = threwTransient ? "transient_error" : session.lastFlushOutcome;
    if (outcome === "transient_error" && (session.hasPendingEdits || session.hasUnnotifiedCommit)) {
      const retries = (await this.ctx.storage.get<number>(STORAGE_ALARM_RETRY_KEY)) ?? 0;
      if (retries < CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS) {
        await this.ctx.storage.put(STORAGE_ALARM_RETRY_KEY, retries + 1);
        await this.scheduleIdleCommit({ reset: true, delayMs: channelBlockAlarmRetryDelayMs(retries) });
        return;
      }
      await this.clearAlarmRetries();
      if (activeClients === 0) session.hibernate();
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.clearAlarmRetries();
    if (outcome === "committed" && session.hasPendingEdits && session.currentEditEpoch !== editEpochBefore) {
      await this.scheduleIdleCommit({ reset: true });
      return;
    }
    if (outcome === "committed" && !session.hasPendingEdits && session.hasUnnotifiedCommit && !session.hasIncompleteDeclaration()) {
      await this.scheduleIdleCommit({ reset: true, delayMs: CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS });
      return;
    }
    if (
      this.activeSockets().length === 0
      && !session.hasActiveAgentStream
      && (action === "flush_dirty_and_hibernate" || action === "flush_unnotified_and_hibernate")
    ) {
      session.hibernate();
    }
    await this.ctx.storage.deleteAlarm();
  }
}
