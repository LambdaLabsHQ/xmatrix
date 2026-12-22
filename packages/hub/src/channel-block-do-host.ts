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

/**
 * Durable Object host for one Channel block's on-demand Y.Doc CRDT session,
 * mounted inside `RelayPageSession` under disjoint key `channelBlockSessionId`.
 */

const CHANNEL_BLOCK_TICKET_TTL_MS = 60_000;
const CHANNEL_BLOCK_MAX_CONNECTIONS = 64;
export const CHANNEL_BLOCK_IDLE_COMMIT_MS = 2_500;
/** Drain outstanding saves from pre-upgrade sessions. */
export const CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS = 6_000;
export const CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS = 6;
const STORAGE_IDENTITY_KEY = "channelBlockIdentity";
const STORAGE_STATE_KEY = "channelBlockState";
const STORAGE_STATE_CHUNK_PREFIX = "channelBlockChunk:";
const STORAGE_ALARM_RETRY_KEY = "channelBlockAlarmRetryCount";
const STORAGE_INLINE_STATE_LIMIT_BYTES = 64 * 1024;
const STORAGE_CHUNK_BATCH_LIMIT = 128;

interface StoredChannelBlockStateEnvelope {
  readonly chunked?: true;
  readonly chunkGen?: string;
  readonly chunkCount?: number;
  readonly state?: ChannelBlockPersistedState;
}

function encodeChannelBlockPersistedState(state: ChannelBlockPersistedState): Uint8Array {
  const { update, ...rest } = state;
  const metaBytes = new TextEncoder().encode(JSON.stringify(rest));
  const out = new Uint8Array(4 + metaBytes.byteLength + update.byteLength);
  new DataView(out.buffer).setUint32(0, metaBytes.byteLength, false);
  out.set(metaBytes, 4);
  out.set(update, 4 + metaBytes.byteLength);
  return out;
}

function decodeChannelBlockPersistedState(bytes: Uint8Array): ChannelBlockPersistedState | null {
  if (bytes.byteLength < 4) return null;
  const metaLen = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, false);
  if (4 + metaLen > bytes.byteLength) return null;
  try {
    const rest = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + metaLen))) as Omit<ChannelBlockPersistedState, "update">;
    return { ...rest, update: bytes.slice(4 + metaLen) };
  } catch {
    return null;
  }
}

async function saveChannelBlockPersistedState(
  storage: DurableObjectStorage,
  state: ChannelBlockPersistedState,
  prevChunk: { gen?: string; count: number },
): Promise<{ gen?: string; count: number }> {
  const encoded = encodeChannelBlockPersistedState(state);
  let nextGen: string | undefined;
  let nextCount = 0;
  if (encoded.byteLength > STORAGE_INLINE_STATE_LIMIT_BYTES) {
    const chunks = splitBytesIntoChunks(encoded, DOC_UPDATE_CHUNK_SIZE_BYTES);
    nextGen = crypto.randomUUID();
    nextCount = chunks.length;
    const prefix = `${STORAGE_STATE_CHUNK_PREFIX}${nextGen}:`;
    for (let i = 0; i < chunks.length; i += STORAGE_CHUNK_BATCH_LIMIT) {
      const batch: Record<string, Uint8Array> = {};
      for (let j = i; j < Math.min(i + STORAGE_CHUNK_BATCH_LIMIT, chunks.length); j += 1) {
        batch[`${prefix}${j}`] = chunks[j]!;
      }
      await storage.put(batch);
    }
    await storage.put(STORAGE_STATE_KEY, {
      chunked: true,
      chunkGen: nextGen,
      chunkCount: nextCount,
    } satisfies StoredChannelBlockStateEnvelope);
  } else {
    await storage.put(STORAGE_STATE_KEY, state);
  }
  if (prevChunk.count > 0 && prevChunk.gen && prevChunk.gen !== nextGen) {
    const oldPrefix = `${STORAGE_STATE_CHUNK_PREFIX}${prevChunk.gen}:`;
    const keys = Array.from({ length: prevChunk.count }, (_, idx) => `${oldPrefix}${idx}`);
    for (let i = 0; i < keys.length; i += STORAGE_CHUNK_BATCH_LIMIT) {
      await storage.delete(keys.slice(i, i + STORAGE_CHUNK_BATCH_LIMIT));
    }
  }
  return { gen: nextGen, count: nextCount };
}

async function loadChannelBlockPersistedState(
  storage: DurableObjectStorage,
): Promise<{ state: ChannelBlockPersistedState | null; chunk: { gen?: string; count: number } }> {
  const raw = await storage.get<ChannelBlockPersistedState | StoredChannelBlockStateEnvelope>(STORAGE_STATE_KEY);
  if (!raw) return { state: null, chunk: { count: 0 } };
  const envelope = raw as StoredChannelBlockStateEnvelope;
  if (envelope.chunked === true && envelope.chunkGen && (envelope.chunkCount ?? 0) > 0) {
    const prefix = `${STORAGE_STATE_CHUNK_PREFIX}${envelope.chunkGen}:`;
    const keys = Array.from({ length: envelope.chunkCount! }, (_, idx) => `${prefix}${idx}`);
    const chunks: Uint8Array[] = [];
    for (let i = 0; i < keys.length; i += STORAGE_CHUNK_BATCH_LIMIT) {
      const slice = keys.slice(i, i + STORAGE_CHUNK_BATCH_LIMIT);
      const loaded = await storage.get<Uint8Array>(slice);
      for (const key of slice) {
        const chunk = loaded.get(key);
        if (!(chunk instanceof Uint8Array)) return { state: null, chunk: { count: 0 } };
        chunks.push(chunk);
      }
    }
    return {
      state: decodeChannelBlockPersistedState(concatByteChunks(chunks)),
      chunk: { gen: envelope.chunkGen, count: envelope.chunkCount! },
    };
  }
  return { state: raw as ChannelBlockPersistedState, chunk: { count: 0 } };
}

export function channelBlockAlarmRetryDelayMs(attemptIndex: number): number {
  const clamped = Math.min(Math.max(0, Math.floor(attemptIndex)), CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS - 1);
  return CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS * (2 ** clamped);
}

interface ChannelBlockSocketAttachment {
  readonly kind: "channel-block";
  readonly connectionId: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly principal: ChannelBlockSessionPrincipal;
  readonly canEdit: boolean;
}

interface ChannelBlockTicket {
  readonly channelId: string;
  readonly blockId: string;
  readonly principal: ChannelBlockSessionPrincipal;
  readonly canEdit: boolean;
  readonly head?: ChannelBlockLoadedHead;
  readonly expiresAt: number;
}

interface ChannelBlockIdentity {
  readonly channelId: string;
  readonly blockId: string;
}

export function buildBlockStreamCreateCommand(input: {
  readonly baseCommand: Record<string, unknown>;
  readonly convergedBody: string;
  readonly placement?: BlockStreamPlacement;
}): Record<string, unknown> {
  const existingResidual = input.baseCommand.residual &&
      typeof input.baseCommand.residual === "object" &&
      !Array.isArray(input.baseCommand.residual)
    ? input.baseCommand.residual as Record<string, unknown>
    : {};
  const placementAfter = typeof input.placement?.afterMessageId === "string"
    ? input.placement.afterMessageId.trim()
    : "";
  const placementUnder = typeof input.placement?.underMessageId === "string"
    ? input.placement.underMessageId.trim()
    : "";
  const placementReplyTo = typeof input.placement?.replyToMessageId === "string"
    ? input.placement.replyToMessageId.trim()
    : "";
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

export function isChannelBlockSocket(socket: WebSocket): boolean {
  const att = socket.deserializeAttachment() as { kind?: unknown } | null;
  return att?.kind === "channel-block";
}

export class ChannelBlockDoHost {
  private readonly tickets = new Map<string, ChannelBlockTicket>();
  private identity: ChannelBlockIdentity | null = null;
  private identityPersisted = false;
  private session: ChannelBlockSession | null = null;
  private rehydrated: Promise<void> | null = null;
  private persistedStateChunk: { gen?: string; count: number } = { count: 0 };

  constructor(
    private readonly ctx: DurableObjectState,
    private readonly env: Env,
  ) {}

  async isChannelBlockAlarm(): Promise<boolean> {
    if (this.identity) return true;
    const [storedId, storedState] = await Promise.all([
      this.ctx.storage.get<ChannelBlockIdentity>(STORAGE_IDENTITY_KEY),
      this.ctx.storage.get(STORAGE_STATE_KEY),
    ]);
    return storedId !== undefined || storedState !== undefined;
  }

  private bind(channelId: string, blockId: string): void {
    if (this.identity && (this.identity.channelId !== channelId || this.identity.blockId !== blockId)) {
      throw new Error("channel block session identity mismatch");
    }
    this.identity = { channelId, blockId };
    if (!this.session) {
      this.session = this.createSession(channelId, blockId);
    }
  }

  private async loadAuthoritativeHead(
    channelId: string,
    blockId: string,
    principal: ChannelBlockSessionPrincipal,
  ): Promise<ChannelBlockLoadedHead> {
    const authPrincipal = principal.kind === "agent"
      ? {
          kind: "agent" as const,
          id: principal.id,
          ...(principal.agentSpaceId ? { agentSpaceId: principal.agentSpaceId } : {}),
        }
      : { kind: "user" as const, id: principal.id };
    const snapshot = await postgresReadCollaborativeChannelBlock(this.env, {
      channelId,
      blockId,
      principal: authPrincipal,
      ...(principal.kind === "agent" ? { allowAgent: true } : {}),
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
          messageId: blockId,
          channelId,
          body,
          ...(liveEdits ? { liveEdits } : {}),
          ...(baseBody !== undefined ? { baseBody } : {}),
          ...(diffPreviousBody !== undefined ? { diffPreviousBody } : {}),
          ...(principal.actorSnapshot ? { actorSnapshot: principal.actorSnapshot } : {}),
          ...(invocationSelections !== undefined ? { invocationSelections } : {}),
          ...(recoveryOpIds !== undefined && recoveryOpIds.length > 0 ? { recoveryOpIds } : {}),
          skipYjsSync: true,
          principal: { kind: "user", id: principal.id },
        });
        const editPostCommit = committedEditPostCommit(receipt);
        if (editPostCommit) {
          const postCommitTask = dispatchProductMessageEditPostCommit({ env: this.env, ...editPostCommit }).catch(() => {
            /* best-effort post-commit reconciliation */
          });
          if (typeof this.ctx.waitUntil === "function") this.ctx.waitUntil(postCommitTask);
          else await postCommitTask;
        }
        return {
          entityVersion: Number(receipt.entityVersion ?? 0),
          editedAt: typeof receipt.editedAt === "string" ? receipt.editedAt : new Date().toISOString(),
          ...(typeof receipt.body === "string" ? { body: receipt.body } : {}),
          ...(receipt.editedBy && typeof receipt.editedBy === "object"
            ? { editedBy: receipt.editedBy as Record<string, unknown> }
            : {}),
          ...(Array.isArray(receipt.wokenInstanceIds)
            ? { wokenInstanceIds: receipt.wokenInstanceIds as string[] }
            : {}),
          ...(Array.isArray(receipt.settledRecoveryOpIds)
            ? { settledRecoveryOpIds: receipt.settledRecoveryOpIds as string[] }
            : {}),
        };
      },
      tombstoneBlock: async ({ principal, reason, commandId: callerCommandId, expectedEntityVersion }) => {
        const commandKind = reason === "deleted" ? "delete-message" : "recall-message";
        const commandId = callerCommandId?.trim()
          ? `product:${commandKind}:${callerCommandId.trim().slice(0, 120)}`.slice(0, 200)
          : `yjs-tombstone:${blockId}:${crypto.randomUUID()}`;
        const receipt = await channelMessageCommand(this.env, channelId, commandKind, {
          commandId,
          messageId: blockId,
          channelId,
          ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
          skipYjsSync: true,
          principal: { kind: "user", id: principal.id },
        });
        const committedAt = typeof receipt.committedAt === "string" ? receipt.committedAt : undefined;
        const postCommitTask = dispatchProductMessageTombstonePostCommit({
          env: this.env,
          channelId,
          messageId: blockId,
          actorUserId: principal.id,
          ...(committedAt ? { committedAt } : {}),
        }).catch(() => {
          /* best-effort post-commit reconciliation */
        });
        if (typeof this.ctx.waitUntil === "function") this.ctx.waitUntil(postCommitTask);
        else await postCommitTask;
      },
      persist: async (state) => {
        if (this.identity) {
          await this.persistIdentityIfNeeded(this.identity.channelId, this.identity.blockId);
        }
        this.persistedStateChunk = await saveChannelBlockPersistedState(
          this.ctx.storage,
          state,
          this.persistedStateChunk,
        );
      },
      clearPersisted: async () => {
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
        this.identityPersisted = false;
        this.persistedStateChunk = { count: 0 };
        this.rehydrated = null;
      },
      send: (connectionId, data) => {
        this.forEachSocket((socket, att) => {
          if (att.connectionId === connectionId) socket.send(data);
        });
      },
      broadcast: (data, exceptConnectionId) => {
        this.forEachSocket((socket, att) => {
          if (att.connectionId !== exceptConnectionId) socket.send(data);
        });
      },
      close: (connectionId, code, reason) => {
        this.forEachSocket((socket, att) => {
          if (att.connectionId === connectionId) socket.close(code, reason);
        });
      },
    });
  }

  private forEachSocket(fn: (socket: WebSocket, att: ChannelBlockSocketAttachment) => void): void {
    for (const socket of this.ctx.getWebSockets()) {
      const att = socket.deserializeAttachment() as ChannelBlockSocketAttachment | null;
      if (!att || att.kind !== "channel-block") continue;
      try {
        fn(socket, att);
      } catch {
        /* socket already closed */
      }
    }
  }

  private async persistIdentityIfNeeded(channelId: string, blockId: string): Promise<void> {
    if (
      this.identityPersisted
      && this.identity?.channelId === channelId
      && this.identity?.blockId === blockId
    ) {
      return;
    }
    await this.ctx.storage.put(STORAGE_IDENTITY_KEY, {
      channelId,
      blockId,
    } satisfies ChannelBlockIdentity);
    this.identityPersisted = true;
  }

  private async loadPersistedAndReconcile(
    loader: ChannelBlockSessionPrincipal | undefined,
    persisted: ChannelBlockPersistedState | null,
    prefetchedHead: ChannelBlockLoadedHead | undefined,
    activeSocketCount: number,
  ): Promise<void> {
    let newerExternalHead: ChannelBlockLoadedHead | null = null;
    // If a fresh client connects while no sockets are attached and a dormant
    // persisted snapshot still sits in DO storage (cold rehydration OR warm reload
    // after hibernation), verify against Postgres (or the just-read ticket head)
    // so a stale snapshot never revives an older body.
    if (persisted && activeSocketCount === 0 && loader && this.identity) {
      try {
        const head = prefetchedHead
          ?? await this.loadAuthoritativeHead(this.identity.channelId, this.identity.blockId, loader);
        const isStaleVersion = head.entityVersion > persisted.entityVersion;
        const hasPersistedUnnotified =
          persisted.unnotifiedCommit === true
          || (
            typeof persisted.lastNotifiedBody === "string"
            && persisted.lastNotifiedBody.replace(/\r\n?/gu, "\n").trim()
              !== persisted.committedBody.replace(/\r\n?/gu, "\n").trim()
          );
        const isCleanBodyDrift =
          !persisted.dirty
          && !hasPersistedUnnotified
          && head.body.replace(/\r\n?/gu, "\n").trim() !== persisted.committedBody.replace(/\r\n?/gu, "\n").trim();
        const reloadAction = blockSessionDormantReloadAction({
          hasPersisted: true,
          isStaleVersion,
          isCleanBodyDrift,
        });
        if (reloadAction === "apply_newer_head_preserve_epoch") {
          newerExternalHead = head;
        }
      } catch {
        /* fall back to persisted snapshot when Postgres lookup fails transiently */
      }
    }
    await this.session!.ensureLoaded(loader, persisted, prefetchedHead);
    if (newerExternalHead) {
      await this.session!.applyExternalEdit({
        entityVersion: newerExternalHead.entityVersion,
        body: newerExternalHead.body,
        authorLabel: "external",
        ...(newerExternalHead.hasAttachments !== undefined ? { hasAttachments: newerExternalHead.hasAttachments } : {}),
      });
    }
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
          if (!this.identityPersisted) this.identityPersisted = true;
        }
        const sockets = this.ctx.getWebSockets().filter(isChannelBlockSocket);
        const firstAtt = (sockets[0]?.deserializeAttachment() as ChannelBlockSocketAttachment | null) ?? null;
        if (firstAtt) this.bind(firstAtt.channelId, firstAtt.blockId);
        const loader = firstAtt?.principal ?? principal;
        if (this.session && (persisted || (loader && sockets.length > 0))) {
          if (!persisted && sockets.length > 0) {
            // Pre-upgrade DO hibernated without persisted Y.Doc state: close stale sockets
            // so clients cleanly re-verify CRDT epoch instead of merging disjoint Y.Docs.
            evictedStaleSockets = true;
            for (const socket of sockets) {
              try {
                socket.close(4010, "CRDT epoch reset");
              } catch {
                /* socket already closed */
              }
            }
            this.rehydrated = null;
            return;
          }
          await this.loadPersistedAndReconcile(loader, persisted ?? null, prefetchedHead, sockets.length);
          for (const socket of sockets) {
            const att = socket.deserializeAttachment() as ChannelBlockSocketAttachment | null;
            if (att) {
              this.session.connect(
                { id: att.connectionId, principal: att.principal, canEdit: att.canEdit },
                { resumed: true },
              );
            }
          }
        }
      })();
      this.rehydrated.catch(() => {
        this.rehydrated = null;
      });
    }
    await this.rehydrated;
    if (evictedStaleSockets) return null;
    if (principal && this.session && !this.session.loaded) {
      const loadedState = await loadChannelBlockPersistedState(this.ctx.storage);
      this.persistedStateChunk = loadedState.chunk;
      const persisted = loadedState.state;
      const activeSockets = this.ctx.getWebSockets().filter(isChannelBlockSocket).length;
      await this.loadPersistedAndReconcile(principal, persisted ?? null, prefetchedHead, activeSockets);
    } else if (!principal && this.session && !this.session.loaded) {
      // Self-reload persisted CRDT snapshot for 0-socket alarm wakes after hibernation so
      // dirty edits or unnotified commits stranded in DO storage are guaranteed to flush.
      const loadedState = await loadChannelBlockPersistedState(this.ctx.storage);
      this.persistedStateChunk = loadedState.chunk;
      const persisted = loadedState.state;
      if (persisted) {
        const activeSockets = this.ctx.getWebSockets().filter(isChannelBlockSocket).length;
        await this.loadPersistedAndReconcile(persisted.lastEditor, persisted, prefetchedHead, activeSockets);
      }
    } else if (
      prefetchedHead
      && this.session?.loaded
      && !this.session.hasPendingEdits
      && !this.session.hasUnnotifiedCommit
      && this.ctx.getWebSockets().filter(isChannelBlockSocket).length === 0
      && prefetchedHead.entityVersion > this.session.currentEntityVersion
    ) {
      await this.session.applyExternalEdit({
        entityVersion: prefetchedHead.entityVersion,
        body: prefetchedHead.body,
        authorLabel: "external",
        ...(prefetchedHead.hasAttachments !== undefined ? { hasAttachments: prefetchedHead.hasAttachments } : {}),
      });
    }
    return this.session;
  }

  private async scheduleIdleCommit(options?: { readonly reset?: boolean; readonly delayMs?: number }): Promise<void> {
    const at = Date.now() + (options?.delayMs ?? CHANNEL_BLOCK_IDLE_COMMIT_MS);
    if (options?.reset) {
      await this.ctx.storage.setAlarm(at);
      return;
    }
    const current = await this.ctx.storage.getAlarm();
    if (current === null) {
      await this.ctx.storage.setAlarm(at);
    }
  }

  private async clearIdleCommit(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) !== null) {
      await this.ctx.storage.deleteAlarm();
    }
  }

  private async clearAlarmRetries(): Promise<void> {
    await this.ctx.storage.delete(STORAGE_ALARM_RETRY_KEY);
  }

  private async loadActiveOrPersistedSession(
    channelId: string,
    blockId: string,
  ): Promise<ChannelBlockSession | null> {
    const activeSockets = this.ctx.getWebSockets().filter(isChannelBlockSocket);
    if (!this.session?.loaded && activeSockets.length === 0 && !(await this.ctx.storage.get(STORAGE_STATE_KEY))) {
      return null;
    }
    this.bind(channelId, blockId);
    const session = await this.ready();
    return session?.loaded ? session : null;
  }

  private requireLoadedStreamSession(channelId: string, blockId: string): ChannelBlockSession | Response {
    if (!this.session?.loaded) {
      return Response.json(
        { ok: false, code: "block_stream_not_open", error: "No active stream is open on this block" },
        { status: 200 },
      );
    }
    this.bind(channelId, blockId);
    return this.session;
  }

  private async settleIdleAlarmAfterMutation(session: ChannelBlockSession, hibernateIfIdle: boolean): Promise<void> {
    const activeClients = this.ctx.getWebSockets().filter(isChannelBlockSocket).length;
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
        if (hibernateIfIdle && activeClients === 0 && !session.hasActiveAgentStream) {
          session.hibernate();
        }
        return;
      }
      await this.scheduleIdleCommit({ reset: true, delayMs: CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS });
      return;
    }
    await this.clearIdleCommit();
    if (action === "clear_alarm_and_hibernate") {
      session.hibernate();
    }
  }

  async onRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/internal/channel-block/ticket") {
      const body = await request.json<{
        ticket?: string;
        channelId?: string;
        blockId?: string;
        principal?: ChannelBlockSessionPrincipal;
        canEdit?: boolean;
        head?: { body?: unknown; entityVersion?: unknown; hasAttachments?: unknown; document?: unknown };
      }>();
      if (!body.ticket || !body.channelId || !body.blockId || !body.principal?.id) {
        return Response.json({ error: "Invalid channel block ticket request" }, { status: 400 });
      }
      this.bind(body.channelId, body.blockId);
      const now = Date.now();
      for (const [key, ticket] of this.tickets) {
        if (ticket.expiresAt < now) this.tickets.delete(key);
      }
      if (this.tickets.size >= CHANNEL_BLOCK_MAX_CONNECTIONS) {
        return Response.json({ error: "Too many pending block co-editing connections" }, { status: 503 });
      }
      const prefetchedHead: ChannelBlockLoadedHead | undefined =
        body.head && typeof body.head.body === "string" && typeof body.head.entityVersion === "number"
          ? {
              body: body.head.body,
              entityVersion: body.head.entityVersion,
              ...(typeof body.head.document === "string" ? { crdtState: base64UrlDecodeBytes(body.head.document) } : {}),
              ...(body.head.hasAttachments === true ? { hasAttachments: true } : {}),
            }
          : undefined;
      this.tickets.set(body.ticket, {
        channelId: body.channelId,
        blockId: body.blockId,
        principal: body.principal,
        canEdit: body.canEdit === true,
        ...(prefetchedHead ? { head: prefetchedHead } : {}),
        expiresAt: now + CHANNEL_BLOCK_TICKET_TTL_MS,
      });
      // Overlap DO hydration and storage warm-up with the browser's ticket-response + WS-upgrade RTT.
      if (!this.session?.loaded) {
        const prewarmTask = (async () => {
          await this.persistIdentityIfNeeded(body.channelId!, body.blockId!);
          await this.ready(body.principal, prefetchedHead);
        })().catch(() => {
          /* accept() will hydrate on demand if background prewarm fails transiently */
        });
        if (typeof this.ctx.waitUntil === "function") this.ctx.waitUntil(prewarmTask);
        else void prewarmTask;
      }
      return Response.json({ ok: true });
    }

    if (url.pathname === "/ws-channel-block") {
      return this.accept(request);
    }

    if (
      request.method === "POST"
      && (url.pathname === "/internal/channel-block/sync" || url.pathname === "/internal/channel-block/sync-meta")
    ) {
      const isMetaOnly = url.pathname === "/internal/channel-block/sync-meta";
      const body = await request.json<{
        channelId?: string;
        blockId?: string;
        entityVersion?: number;
        body?: string;
        authorLabel?: string;
        authorId?: string;
        hasAttachments?: boolean;
      }>().catch(() => null);
      if (
        !body?.channelId
        || !body?.blockId
        || (!isMetaOnly && (typeof body.entityVersion !== "number" || typeof body.body !== "string"))
      ) {
        return Response.json({ error: "Invalid channel block sync payload" }, { status: 400 });
      }
      const session = await this.loadActiveOrPersistedSession(body.channelId, body.blockId);
      if (!session) {
        return Response.json({ applied: false, reason: "session_inactive" });
      }
      if (isMetaOnly) {
        const outcome = await session.applyExternalMetadata({
          ...(typeof body.entityVersion === "number" ? { entityVersion: body.entityVersion } : {}),
          ...(typeof body.hasAttachments === "boolean" ? { hasAttachments: body.hasAttachments } : {}),
        });
        return Response.json(outcome);
      }
      const outcome = await session.applyExternalEdit({
        entityVersion: body.entityVersion!,
        body: body.body!,
        authorLabel: body.authorLabel || "external",
        ...(typeof body.authorId === "string" && body.authorId ? { authorId: body.authorId } : {}),
        ...(typeof body.hasAttachments === "boolean" ? { hasAttachments: body.hasAttachments } : {}),
      });
      await this.settleIdleAlarmAfterMutation(session, true);
      return Response.json(outcome);
    }

    if (request.method === "POST" && url.pathname === "/internal/channel-block/submit-edit") {
      const payload = await request.json<{
        channelId?: string;
        blockId?: string;
        authorLabel?: string;
        authorId?: string;
        command?: Record<string, unknown>;
      }>().catch(() => null);
      if (
        !payload?.channelId ||
        !payload?.blockId ||
        !payload?.command ||
        typeof payload.command.body !== "string"
      ) {
        return Response.json({ error: "Invalid channel block submit-edit payload" }, { status: 400 });
      }
      const activeSockets = this.ctx.getWebSockets().filter(isChannelBlockSocket);
      if (activeSockets.length === 0 && !this.session?.hasActiveAgentStream) {
        return Response.json({ handled: false, reason: "no_live_editors" });
      }
      this.bind(payload.channelId, payload.blockId);
      const session = await this.ready();
      if (!session?.loaded) {
        return Response.json({ handled: false, reason: "session_inactive" });
      }
      try {
        const command = payload.command;
        if (
          typeof command.expectedEntityVersion === "number"
          && command.expectedEntityVersion !== session.currentEntityVersion
        ) {
          return Response.json({
            handled: true,
            error: {
              status: 409,
              code: "message_version_conflict",
              message: "Message version changed since you read it",
              retryable: false,
              details: { currentEntityVersion: session.currentEntityVersion },
            },
          }, { status: 200 });
        }
        const receipt = await session.submitExternalEdit({
          incomingBody: String(command.body),
          ...(typeof command.baseBody === "string" ? { baseBody: command.baseBody } : {}),
          authorLabel: payload.authorLabel || "external",
          ...(typeof payload.authorId === "string" && payload.authorId ? { authorId: payload.authorId } : {}),
          commitExternal: async (convergedBody, foldedRecoveryOpIds) => {
            const { baseBody: _ignoredBase, ...restCommand } = command;
            const mergedRecoveryOpIds = [
              ...(Array.isArray(restCommand.recoveryOpIds)
                ? restCommand.recoveryOpIds.filter((s): s is string => typeof s === "string")
                : []),
              ...(foldedRecoveryOpIds ?? []),
            ];
            const committed = await channelMessageCommand(this.env, payload.channelId!, "edit-message", {
              ...restCommand,
              body: convergedBody,
              ...(mergedRecoveryOpIds.length > 0 ? { recoveryOpIds: [...new Set(mergedRecoveryOpIds)] } : {}),
              skipYjsSync: true,
            });
            const editPostCommit = committedEditPostCommit(committed);
            if (editPostCommit) {
              const postCommitTask = dispatchProductMessageEditPostCommit({ env: this.env, ...editPostCommit }).catch(() => {
                /* best-effort post-commit reconciliation */
              });
              if (typeof this.ctx.waitUntil === "function") this.ctx.waitUntil(postCommitTask);
              else await postCommitTask;
            }
            return committed;
          },
        });
        await this.settleIdleAlarmAfterMutation(session, false);
        return Response.json({ handled: true, receipt });
      } catch (error) {
        const status = error && typeof error === "object" && "status" in error && typeof (error as { status?: unknown }).status === "number"
          ? (error as { status: number }).status
          : 500;
        const code = error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : "edit_failed";
        const message = error instanceof Error ? error.message : "Failed to submit external block edit";
        const retryable = Boolean(error && typeof error === "object" && "retryable" in error && (error as { retryable?: unknown }).retryable === true);
        const detail = error && typeof error === "object" && "reason" in error && typeof (error as { reason?: unknown }).reason === "string"
          ? (error as { reason: string }).reason
          : error && typeof error === "object" && "detail" in error
            ? (error as { detail?: unknown }).detail
            : undefined;
        const details = error && typeof error === "object" && "details" in error && (error as { details?: unknown }).details && typeof (error as { details?: unknown }).details === "object"
          ? (error as { details: Record<string, unknown> }).details
          : undefined;
        return Response.json({
          handled: true,
          error: {
            status,
            code,
            message,
            retryable,
            ...(detail !== undefined ? { detail } : {}),
            ...(details !== undefined ? { details } : {}),
          },
        }, { status: 200 });
      }
    }

    if (request.method === "POST" && url.pathname === "/internal/channel-block/stream-open") {
      const payload = await request.json<{
        channelId?: string;
        blockId?: string;
        ownerId?: string;
        authorLabel?: string;
        mode?: BlockStreamMode;
        initialText?: string;
        baseBody?: string;
        expectedEntityVersion?: number;
        placement?: BlockStreamPlacement;
        from?: MessageSender;
        since?: number;
        minLiveRev?: number;
        initialSeq?: number;
        principal?: ChannelBlockSessionPrincipal;
      }>().catch(() => null);
      if (
        !payload?.channelId ||
        !payload?.blockId ||
        !payload?.ownerId ||
        (payload.mode !== "create" && payload.mode !== "replace" && payload.mode !== "append")
      ) {
        return Response.json({ ok: false, code: "invalid_payload", error: "Invalid block stream open payload" }, { status: 400 });
      }
      this.bind(payload.channelId, payload.blockId);
      let session: ChannelBlockSession | null = null;
      try {
        if (payload.mode === "create") {
          session = this.session!;
          session.ensureLoadedForCreate();
        } else {
          if (!payload.principal?.id) {
            return Response.json({ ok: false, code: "invalid_payload", error: "Principal required for edit stream" }, { status: 400 });
          }
          session = await this.ready(payload.principal);
        }
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : "stream_open_failed";
        const message = error instanceof Error ? error.message : "Failed to load block for streaming";
        return Response.json({ ok: false, code, error: message }, { status: 200 });
      }
      if (!session?.loaded) {
        return Response.json({ ok: false, code: "session_inactive", error: "Block session unavailable" }, { status: 200 });
      }
      const outcome = session.openAgentStream({
        ownerId: payload.ownerId,
        authorLabel: payload.authorLabel || "agent",
        mode: payload.mode,
        ...(typeof payload.initialText === "string" ? { initialText: payload.initialText } : {}),
        ...(typeof payload.baseBody === "string" ? { baseBody: payload.baseBody } : {}),
        ...(typeof payload.expectedEntityVersion === "number" &&
          Number.isSafeInteger(payload.expectedEntityVersion) &&
          payload.expectedEntityVersion >= 1
          ? { expectedEntityVersion: payload.expectedEntityVersion }
          : {}),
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

    if (request.method === "POST" && url.pathname === "/internal/channel-block/stream-delta") {
      const payload = await request.json<{
        channelId?: string;
        blockId?: string;
        ownerId?: string;
        seq?: number;
        append?: string;
      }>().catch(() => null);
      if (
        !payload?.channelId ||
        !payload?.blockId ||
        !payload?.ownerId ||
        typeof payload.seq !== "number" ||
        typeof payload.append !== "string"
      ) {
        return Response.json({ ok: false, code: "invalid_payload", error: "Invalid block stream delta payload" }, { status: 400 });
      }
      const loaded = this.requireLoadedStreamSession(payload.channelId, payload.blockId);
      if (loaded instanceof Response) return loaded;
      const outcome = loaded.applyAgentStreamDelta({
        ownerId: payload.ownerId,
        seq: payload.seq,
        append: payload.append,
      });
      return Response.json(outcome);
    }

    if (request.method === "POST" && url.pathname === "/internal/channel-block/stream-close") {
      const payload = await request.json<{
        channelId?: string;
        blockId?: string;
        ownerId?: string;
        finalBody?: string;
        actorUserId?: string;
        senderInstanceId?: string;
        senderRunId?: string;
        fallbackSender?: Record<string, unknown>;
        createCommand?: Record<string, unknown>;
        editCommand?: Record<string, unknown>;
      }>().catch(() => null);
      if (!payload?.channelId || !payload?.blockId || !payload?.ownerId) {
        return Response.json({ ok: false, code: "invalid_payload", error: "Invalid block stream close payload" }, { status: 400 });
      }
      const loaded = this.requireLoadedStreamSession(payload.channelId, payload.blockId);
      if (loaded instanceof Response) return loaded;
      const scheduleBg = (task: Promise<unknown>) => {
        if (typeof this.ctx.waitUntil === "function") this.ctx.waitUntil(task);
        else void task;
      };
      const result = await loaded.closeAgentStream({
        ownerId: payload.ownerId,
        ...(typeof payload.finalBody === "string" ? { finalBody: payload.finalBody } : {}),
        commitStream: async ({ isCreate, convergedBody, baseBody, placement, recoveryOpIds }) => {
          if (isCreate) {
            if (!payload.createCommand) {
              throw Object.assign(new Error("Missing createCommand for unpersisted block close"), { code: "invalid_payload" });
            }
            const voiceReply = await resolveVoiceFinal(this.env, payload.channelId!,
              payload.createCommand.principal as AuthorityPrincipal, convergedBody, payload.createCommand.finalReplyExecutionId);
            const publishedBody = voiceReply?.goodbye ?? convergedBody;
            const createCmd = buildBlockStreamCreateCommand({
              baseCommand: voiceReply ? { ...payload.createCommand, finalReplyVoiceAction: voiceReply.voiceAction } : payload.createCommand,
              convergedBody: publishedBody,
              placement,
            });
            const committed = await appendChannelMessage(this.env, payload.channelId!, createCmd);
            const committedSenderSnapshot = committed.senderSnapshot &&
                typeof committed.senderSnapshot === "object" &&
                !Array.isArray(committed.senderSnapshot)
              ? committed.senderSnapshot as Record<string, unknown>
              : undefined;
            const principal = createCmd.principal && typeof createCmd.principal === "object" && !Array.isArray(createCmd.principal)
              ? createCmd.principal as { kind?: "user" | "agent"; id?: string }
              : undefined;
            const committedSender = committedSenderSnapshot && principal?.kind && principal?.id
              ? productMessageSenderPresentation(committedSenderSnapshot, principal.kind, principal.id)
              : undefined;
            const committedAttachments = Array.isArray(committed.attachments)
              ? committed.attachments as ChannelAttachment[]
              : undefined;
            const residual = createCmd.residual && typeof createCmd.residual === "object" && !Array.isArray(createCmd.residual)
              ? createCmd.residual as Record<string, unknown>
              : undefined;
            const appMetadata = residual?.appMetadata && typeof residual.appMetadata === "object" && !Array.isArray(residual.appMetadata)
              ? residual.appMetadata as Record<string, unknown>
              : undefined;
            const committedAfterMessageId =
              (typeof placement?.afterMessageId === "string" && placement.afterMessageId.trim())
              || (typeof residual?.afterMessageId === "string" && residual.afterMessageId.trim())
              || undefined;
            const committedPlacement = {
              ...(typeof committed.position === "string" ? { position: committed.position } : {}),
              ...(typeof committed.parentMessageId === "string" ? { parentMessageId: committed.parentMessageId } : {}),
              ...(committedAfterMessageId ? { afterMessageId: committedAfterMessageId } : {}),
            };
            const committedEntityVersion = typeof committed.entityVersion === "number" && committed.entityVersion >= 1
              ? committed.entityVersion
              : 1;
            scheduleChannelLiveDelivery(
              this.env,
              scheduleBg,
              payload.channelId!,
              {
                channelId: payload.channelId!,
                messageId: payload.blockId!,
                sequence: Number(committed.sequence),
                entityVersion: committedEntityVersion,
                ...committedPlacement,
                ...messagePublicationEvidence(committed),
                body: publishedBody,
                from: committedSender || payload.fallbackSender,
                sentAt: committed.committedAt,
                clientMessageId: payload.blockId!,
                ...(placement?.replyToMessageId ? { replyToMessageId: placement.replyToMessageId } : {}),
                ...(appMetadata && Object.keys(appMetadata).length > 0 ? { metadata: appMetadata } : {}),
                ...(committedAttachments?.length ? { attachments: committedAttachments } : {}),
              },
              committedLiveRouting(committed),
            );
            if (payload.actorUserId && principal?.kind && principal?.id) {
              const postCommitTask = dispatchProductMessagePostCommit({
                env: this.env,
                channelId: payload.channelId!,
                messageId: payload.blockId!,
                body: publishedBody,
                actorUserId: payload.actorUserId,
                senderKind: principal.kind,
                senderId: principal.id,
                ...(payload.senderInstanceId ? { senderInstanceId: payload.senderInstanceId } : {}),
                ...(payload.senderRunId ? { senderRunId: payload.senderRunId } : {}),
                committedAt: new Date().toISOString(),
                scheduleBackground: scheduleBg,
                sequence: Number(committed.sequence),
                ...(createCmd.launch === false ? { skipFirstMessageAutoStart: true } : {}),
                ...(committed.reused !== true && createCmd.invocationSelections === undefined
                  ? { hasInvocationSelections: false } : {}),
                ...(committedAttachments?.length ? { attachments: committedAttachments } : {}),
                ...(committedWorkTarget(committed) ? { workTarget: committedWorkTarget(committed) } : {}),
              }).catch(() => undefined);
              scheduleBg(postCommitTask);
            }
            return {
              entityVersion: committedEntityVersion,
              sequence: Number(committed.sequence),
              body: publishedBody,
            };
          }
          if (!payload.editCommand) {
            throw Object.assign(new Error("Missing editCommand for persisted block close"), { code: "invalid_payload" });
          }
          const { baseBody: _ignoredBase, ...restEdit } = payload.editCommand;
          const committed = await channelMessageCommand(this.env, payload.channelId!, "edit-message", {
            ...restEdit,
            baseBody,
            body: convergedBody,
            ...(recoveryOpIds?.length ? { recoveryOpIds } : {}),
            skipYjsSync: true,
          });
          const editPostCommit = committedEditPostCommit(committed);
          if (editPostCommit) {
            const postCommitTask = dispatchProductMessageEditPostCommit({ env: this.env, ...editPostCommit }).catch(() => undefined);
            scheduleBg(postCommitTask);
          }
          const settledRecoveryOpIds = Array.isArray(committed.settledRecoveryOpIds)
            ? committed.settledRecoveryOpIds.filter((s): s is string => typeof s === "string")
            : undefined;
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

    if (request.method === "POST" && url.pathname === "/internal/channel-block/stream-abort") {
      const payload = await request.json<{
        channelId?: string;
        blockId?: string;
        ownerId?: string;
      }>().catch(() => null);
      if (!payload?.channelId || !payload?.blockId || !payload?.ownerId) {
        return Response.json({ ok: false, code: "invalid_payload", error: "Invalid block stream abort payload" }, { status: 400 });
      }
      if (!this.session?.loaded) {
        return Response.json({ ok: true });
      }
      this.bind(payload.channelId, payload.blockId);
      const outcome = this.session.abortAgentStream({ ownerId: payload.ownerId });
      await this.settleIdleAlarmAfterMutation(this.session, true);
      return Response.json(outcome);
    }

    if (request.method === "POST" && url.pathname === "/internal/channel-block/close") {
      const body = await request.json<{
        channelId?: string;
        blockId?: string;
        reason?: "recalled" | "deleted";
      }>().catch(() => null);
      if (!body?.channelId || !body?.blockId || (body.reason !== "recalled" && body.reason !== "deleted")) {
        return Response.json({ error: "Invalid channel block close payload" }, { status: 400 });
      }
      const activeSockets = this.ctx.getWebSockets().filter(isChannelBlockSocket);
      if (!this.session?.loaded && activeSockets.length === 0 && !(await this.ctx.storage.get(STORAGE_STATE_KEY))) {
        return Response.json({ closed: false });
      }
      this.bind(body.channelId, body.blockId);
      const session = await this.ready();
      await session?.applyExternalTombstone(body.reason);
      return Response.json({ closed: true });
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  }

  private async accept(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    const ticketValue = request.headers.get("x-xmatrix-channel-block-ticket") ?? "";
    const ticket = this.tickets.get(ticketValue);
    this.tickets.delete(ticketValue);
    if (!ticket || ticket.expiresAt < Date.now()) {
      return new Response("Invalid channel block ticket", { status: 401 });
    }
    if (this.ctx.getWebSockets().length >= CHANNEL_BLOCK_MAX_CONNECTIONS) {
      return new Response("Block co-editing session is full", { status: 503 });
    }
    this.bind(ticket.channelId, ticket.blockId);
    await this.persistIdentityIfNeeded(ticket.channelId, ticket.blockId);
    const session = await this.ready(ticket.principal, ticket.head);
    if (!session) return new Response("Block session unavailable", { status: 503 });

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    const attachment: ChannelBlockSocketAttachment = {
      kind: "channel-block",
      connectionId: crypto.randomUUID(),
      channelId: ticket.channelId,
      blockId: ticket.blockId,
      principal: ticket.principal,
      canEdit: ticket.canEdit,
    };
    server.serializeAttachment(attachment);
    this.ctx.acceptWebSocket(server);
    session.connect({
      id: attachment.connectionId,
      principal: attachment.principal,
      canEdit: attachment.canEdit,
    });
    const protocol = request.headers.get("sec-websocket-protocol")?.split(",")[0]?.trim();
    return new Response(null, {
      status: 101,
      webSocket: client,
      ...(protocol ? { headers: { "sec-websocket-protocol": protocol } } : {}),
    });
  }

  async onSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const attachment = socket.deserializeAttachment() as ChannelBlockSocketAttachment | null;
    if (!attachment || attachment.kind !== "channel-block" || typeof message === "string") return;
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
      // Storage persistence error happened AFTER a valid Yjs update was applied:
      // keep the socket alive and still arm the idle commit alarm so edits flush to PG.
      captureServerErrorDiagnostic("channel_block.persist_snapshot", error, {
        channelId: attachment.channelId,
        blockId: attachment.blockId,
      });
    }
    if (session.currentEditEpoch !== editEpochBefore) {
      await this.clearAlarmRetries();
    }
    if (session.hasPendingEdits) {
      await this.scheduleIdleCommit({ reset: session.currentEditEpoch !== editEpochBefore });
    } else if (session.hasUnnotifiedCommit && !session.hasIncompleteDeclaration()) {
      // Cursor and sync traffic must not postpone a pending legacy wake.
      await this.scheduleIdleCommit({ delayMs: CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS });
    } else {
      await this.clearIdleCommit();
    }
  }

  async onSocketClose(socket: WebSocket): Promise<void> {
    const attachment = socket.deserializeAttachment() as ChannelBlockSocketAttachment | null;
    if (!attachment || attachment.kind !== "channel-block") return;
    this.bind(attachment.channelId, attachment.blockId);
    const session = await this.ready(attachment.principal);
    if (!session) return;
    await session.disconnect(attachment.connectionId);
    // Preserve retry alarms when a disconnect flush fails transiently and dirty/unnotified
    // edits remain in DO storage (never drop alarms unconditionally on 0 sockets).
    await this.settleIdleAlarmAfterMutation(session, false);
  }

  async onAlarm(): Promise<void> {
    const session = await this.ready();
    if (!session?.loaded) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    session.expireStaleAgentStream();
    const activeClients = this.ctx.getWebSockets().filter(isChannelBlockSocket).length;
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
      // Keep a watchdog alarm armed ONLY while an Agent stream is active so a
      // stranded stream self-heals after `AGENT_STREAM_INACTIVITY_TTL_MS`
      // without spinning alarms on deferred empty blocks or incomplete declarations.
      if (session.hasActiveAgentStream) {
        await this.scheduleIdleCommit({ reset: true, delayMs: AGENT_STREAM_INACTIVITY_TTL_MS });
      }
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
    if (
      outcome === "committed"
      && !session.hasPendingEdits
      && session.hasUnnotifiedCommit
      && !session.hasIncompleteDeclaration()
    ) {
      await this.scheduleIdleCommit({ reset: true, delayMs: CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS });
      return;
    }
    // Re-check live sockets & active Agent streams AFTER async flush before hibernating.
    const currentClients = this.ctx.getWebSockets().filter(isChannelBlockSocket).length;
    if (
      currentClients === 0
      && !session.hasActiveAgentStream
      && (action === "flush_dirty_and_hibernate" || action === "flush_unnotified_and_hibernate")
    ) {
      session.hibernate();
    }
    await this.ctx.storage.deleteAlarm();
  }
}
