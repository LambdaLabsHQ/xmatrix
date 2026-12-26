import {
  buildBlockStreamCreateCommandJson, channelBlockAlarmRetryDelayMs as mbtChannelBlockAlarmRetryDelayMs,
  channelBlockBuildCommandId, channelBlockComputeDormantDriftJson, channelBlockFormatCommitReceiptJson,
  channelBlockFormatSubmitEditErrorJson, channelBlockMergeRecoveryOpIdsJson, channelBlockPlanAlarmPostFlushJson,
  channelBlockPlanPersistStateJson, channelBlockPlanSocketMessageAlarm, channelBlockPlanStreamCloseCreateJson,
  channelBlockRouteRequest, channelBlockValidateStreamOpenJson, channelBlockValidateSubmitEditJson,
  channelBlockValidateSyncJson, channelBlockValidateTicketJson,
} from "#mbt/runtime_and_do_core";
import { base64UrlDecodeBytes } from "./relay-v2-primitives";
import { resolveVoiceFinal } from "./voice-handoff-authority";
import type { AuthorityPrincipal } from "./product-message-command";
import { blockSessionAlarmAction, blockSessionDormantReloadAction, blockSessionIdleSettleAction } from "@xmatrix/core-mbt";
import { messagePublicationEvidence, type BlockStreamMode, type BlockStreamPlacement } from "@xmatrix/protocol";
import {
  AGENT_STREAM_INACTIVITY_TTL_MS, ChannelBlockPersistError, ChannelBlockSession,
  type ChannelBlockLoadedHead, type ChannelBlockPersistedState, type ChannelBlockSessionPrincipal,
} from "./channel-block-session";
import { concatByteChunks, DOC_UPDATE_CHUNK_SIZE_BYTES, splitBytesIntoChunks } from "./page-block-shards";
import {
  consumeDoTicket, decodeLengthPrefixedBytes, deleteByteChunks, encodeLengthPrefixedBytes,
  forEachAttachedSocket, issueDoTicket, loadByteChunks, writeByteChunks,
} from "./do-chunked-storage";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import {
  appendChannelMessage, channelMessageCommand, committedEditPostCommit, committedLiveRouting,
  committedWorkTarget, scheduleChannelLiveDelivery,
} from "./channel-messages";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import {
  dispatchProductMessageEditPostCommit, dispatchProductMessagePostCommit, dispatchProductMessageTombstonePostCommit,
} from "./product-message-post-commit";
import { postgresReadCollaborativeChannelBlock } from "./postgres-message-authority";
import { shieldJson, unshieldValue } from "./mbt-json";
import type { Env } from "./types";

const CHANNEL_BLOCK_TICKET_TTL_MS = 60_000;
const CHANNEL_BLOCK_MAX_CONNECTIONS = 64;
export const CHANNEL_BLOCK_IDLE_COMMIT_MS = 2_500;
export const CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS = 6_000;
/** @testonly */
export const CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS = 6;
const STORAGE_IDENTITY_KEY = "channelBlockIdentity";
const STORAGE_STATE_KEY = "channelBlockState";
const STORAGE_STATE_CHUNK_PREFIX = "channelBlockChunk:";
const STORAGE_ALARM_RETRY_KEY = "channelBlockAlarmRetryCount";

interface StoredChannelBlockStateEnvelope { readonly chunked?: true; readonly chunkGen?: string; readonly chunkCount?: number }
interface ChannelBlockSocketAttachment {
  readonly kind: "channel-block"; readonly connectionId: string; readonly channelId: string;
  readonly blockId: string; readonly principal: ChannelBlockSessionPrincipal; readonly canEdit: boolean;
}
interface ChannelBlockTicket {
  readonly channelId: string; readonly blockId: string; readonly principal: ChannelBlockSessionPrincipal;
  readonly canEdit: boolean; readonly head?: ChannelBlockLoadedHead; readonly expiresAt: number;
}
interface ChannelBlockIdentity { readonly channelId: string; readonly blockId: string }

async function saveChannelBlockPersistedState(
  storage: DurableObjectStorage, state: ChannelBlockPersistedState, prevChunk: { gen?: string; count: number },
): Promise<{ gen?: string; count: number }> {
  const { update, ...rest } = state;
  const encoded = encodeLengthPrefixedBytes(JSON.stringify(rest), update);
  const candidateGen = crypto.randomUUID();
  const plan = JSON.parse(channelBlockPlanPersistStateJson(
    encoded.byteLength, prevChunk.count, Boolean(prevChunk.gen), prevChunk.gen ?? "", candidateGen,
  )) as { chunked: boolean; deletePrev: boolean };
  let nextGen: string | undefined, nextCount = 0;
  if (plan.chunked) {
    const chunks = splitBytesIntoChunks(encoded, DOC_UPDATE_CHUNK_SIZE_BYTES);
    nextGen = candidateGen;
    nextCount = chunks.length;
    await writeByteChunks(storage, STORAGE_STATE_CHUNK_PREFIX, chunks, nextGen);
    await storage.put(STORAGE_STATE_KEY, { chunked: true, chunkGen: nextGen, chunkCount: nextCount } satisfies StoredChannelBlockStateEnvelope);
  } else await storage.put(STORAGE_STATE_KEY, state);
  if (plan.deletePrev && prevChunk.gen) await deleteByteChunks(storage, STORAGE_STATE_CHUNK_PREFIX, prevChunk.count, prevChunk.gen);
  return { gen: nextGen, count: nextCount };
}

async function loadChannelBlockPersistedState(
  storage: DurableObjectStorage,
): Promise<{ state: ChannelBlockPersistedState | null; chunk: { gen?: string; count: number } }> {
  const raw = await storage.get<ChannelBlockPersistedState | StoredChannelBlockStateEnvelope>(STORAGE_STATE_KEY);
  if (!raw) return { state: null, chunk: { count: 0 } };
  const env = raw as StoredChannelBlockStateEnvelope;
  if (env.chunked === true && env.chunkGen && (env.chunkCount ?? 0) > 0) {
    const chunks = await loadByteChunks(storage, STORAGE_STATE_CHUNK_PREFIX, env.chunkCount!, env.chunkGen);
    if (!chunks) return { state: null, chunk: { count: 0 } };
    const decoded = decodeLengthPrefixedBytes(concatByteChunks(chunks));
    let state: ChannelBlockPersistedState | null = null;
    if (decoded) { try { state = { ...(JSON.parse(decoded.headText) as Omit<ChannelBlockPersistedState, "update">), update: decoded.tailBytes }; } catch { state = null; } }
    return { state, chunk: { gen: env.chunkGen, count: env.chunkCount! } };
  }
  return { state: raw as ChannelBlockPersistedState, chunk: { count: 0 } };
}

/** @testonly */
export function channelBlockAlarmRetryDelayMs(attemptIndex: number): number { return mbtChannelBlockAlarmRetryDelayMs(attemptIndex); }

export function buildBlockStreamCreateCommand(input: {
  readonly baseCommand: Record<string, unknown>; readonly convergedBody: string; readonly placement?: BlockStreamPlacement;
}): Record<string, unknown> {
  const { json, shielded } = shieldJson(input);
  return unshieldValue(JSON.parse(buildBlockStreamCreateCommandJson(json)) as Record<string, unknown>, shielded);
}

const isChannelBlockAttachment = (att: unknown): att is ChannelBlockSocketAttachment =>
  Boolean(att && typeof att === "object" && (att as { kind?: unknown }).kind === "channel-block");

export function isChannelBlockSocket(socket: WebSocket): boolean { return isChannelBlockAttachment(socket.deserializeAttachment()); }

export class ChannelBlockDoHost {
  private readonly tickets = new Map<string, ChannelBlockTicket>();
  private identity: ChannelBlockIdentity | null = null;
  private identityPersisted = false;
  private session: ChannelBlockSession | null = null;
  private rehydrated: Promise<void> | null = null;
  private persistedStateChunk: { gen?: string; count: number } = { count: 0 };

  constructor(private readonly ctx: DurableObjectState, private readonly env: Env) {}

  async isChannelBlockAlarm(): Promise<boolean> {
    if (this.identity) return true;
    const [storedId, storedState] = await Promise.all([this.ctx.storage.get<ChannelBlockIdentity>(STORAGE_IDENTITY_KEY), this.ctx.storage.get(STORAGE_STATE_KEY)]);
    return storedId !== undefined || storedState !== undefined;
  }

  private bind(channelId: string, blockId: string): void {
    if (this.identity && (this.identity.channelId !== channelId || this.identity.blockId !== blockId)) throw new Error("channel block session identity mismatch");
    this.identity = { channelId, blockId };
    this.session ??= this.createSession(channelId, blockId);
  }

  private scheduleBg(task: Promise<unknown>): void { if (typeof this.ctx.waitUntil === "function") this.ctx.waitUntil(task); else void task; }
  private async runPostCommit(task: Promise<unknown>): Promise<void> { if (typeof this.ctx.waitUntil === "function") this.ctx.waitUntil(task); else await task; }

  private async loadAuthoritativeHead(channelId: string, blockId: string, principal: ChannelBlockSessionPrincipal): Promise<ChannelBlockLoadedHead> {
    const authPrincipal = principal.kind === "agent"
      ? { kind: "agent" as const, id: principal.id, ...(principal.agentSpaceId ? { agentSpaceId: principal.agentSpaceId } : {}) }
      : { kind: "user" as const, id: principal.id };
    const snapshot = await postgresReadCollaborativeChannelBlock(this.env, { channelId, blockId, principal: authPrincipal, ...(principal.kind === "agent" ? { allowAgent: true } : {}) });
    return { body: snapshot.body, entityVersion: snapshot.entityVersion, ...(snapshot.crdtState ? { crdtState: snapshot.crdtState } : {}), ...(snapshot.hasAttachments ? { hasAttachments: true } : {}) };
  }

  private createSession(channelId: string, blockId: string): ChannelBlockSession {
    return new ChannelBlockSession({
      channelId, blockId,
      loadBlock: (principal) => this.loadAuthoritativeHead(channelId, blockId, principal),
      commitBlock: async ({ principal, body, baseBody, diffPreviousBody, invocationSelections, recoveryOpIds, liveEdits, liveAuthors }) => {
        const receipt = await channelMessageCommand(this.env, channelId, "edit-message", {
          commandId: `yjs-flush:${blockId}:${crypto.randomUUID()}`, messageId: blockId, channelId, body,
          ...(liveAuthors ? { liveAuthors } : {}),
          ...(liveEdits ? { liveEdits } : {}), ...(baseBody !== undefined ? { baseBody } : {}),
          ...(diffPreviousBody !== undefined ? { diffPreviousBody } : {}),
          ...(principal.actorSnapshot ? { actorSnapshot: principal.actorSnapshot } : {}),
          ...(invocationSelections !== undefined ? { invocationSelections } : {}),
          ...(recoveryOpIds?.length ? { recoveryOpIds } : {}), skipYjsSync: true, principal: { kind: "user", id: principal.id },
        });
        const editPostCommit = committedEditPostCommit(receipt);
        if (editPostCommit) await this.runPostCommit(dispatchProductMessageEditPostCommit({ env: this.env, ...editPostCommit }).catch(() => undefined));
        const sR = shieldJson(receipt);
        return unshieldValue(JSON.parse(channelBlockFormatCommitReceiptJson(sR.json, new Date().toISOString())) as {
          entityVersion: number; editedAt: string; body?: string; editedBy?: Record<string, unknown>; paragraphCoauthors?: readonly Record<string, unknown>[];
          wokenInstanceIds?: string[]; settledRecoveryOpIds?: string[];
        }, sR.shielded);
      },
      tombstoneBlock: async ({ principal, reason, commandId: callerCommandId, expectedEntityVersion }) => {
        const commandKind = reason === "deleted" ? "delete-message" : "recall-message";
        const receipt = await channelMessageCommand(this.env, channelId, commandKind, {
          commandId: channelBlockBuildCommandId(commandKind, callerCommandId ?? "", blockId, crypto.randomUUID()),
          messageId: blockId, channelId, ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
          skipYjsSync: true, principal: { kind: "user", id: principal.id },
        });
        const committedAt = typeof receipt.committedAt === "string" ? receipt.committedAt : undefined;
        await this.runPostCommit(dispatchProductMessageTombstonePostCommit({ env: this.env, channelId, messageId: blockId, actorUserId: principal.id, ...(committedAt ? { committedAt } : {}) }).catch(() => undefined));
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
      send: (cid, data) => forEachAttachedSocket(this.ctx, isChannelBlockAttachment, (s, a) => { if (a.connectionId === cid) s.send(data); }),
      broadcast: (data, except) => forEachAttachedSocket(this.ctx, isChannelBlockAttachment, (s, a) => { if (a.connectionId !== except) s.send(data); }),
      close: (cid, code, reason) => forEachAttachedSocket(this.ctx, isChannelBlockAttachment, (s, a) => { if (a.connectionId === cid) s.close(code, reason); }),
    });
  }

  private async persistIdentityIfNeeded(channelId: string, blockId: string): Promise<void> {
    if (this.identityPersisted && this.identity?.channelId === channelId && this.identity?.blockId === blockId) return;
    await this.ctx.storage.put(STORAGE_IDENTITY_KEY, { channelId, blockId } satisfies ChannelBlockIdentity);
    this.identityPersisted = true;
  }

  private async loadPersistedAndReconcile(
    loader: ChannelBlockSessionPrincipal | undefined, persisted: ChannelBlockPersistedState | null,
    prefetchedHead: ChannelBlockLoadedHead | undefined, activeSocketCount: number,
  ): Promise<void> {
    let newerExternalHead: ChannelBlockLoadedHead | null = null;
    if (persisted && activeSocketCount === 0 && loader && this.identity) {
      try {
        const head = prefetchedHead ?? await this.loadAuthoritativeHead(this.identity.channelId, this.identity.blockId, loader);
        const drift = JSON.parse(channelBlockComputeDormantDriftJson(
          persisted.entityVersion, Boolean(persisted.dirty), persisted.unnotifiedCommit === true,
          typeof persisted.lastNotifiedBody === "string", persisted.lastNotifiedBody ?? "",
          persisted.committedBody, head.entityVersion, head.body,
        )) as { isStaleVersion: boolean; isCleanBodyDrift: boolean };
        const reloadAction = blockSessionDormantReloadAction({ hasPersisted: true, isStaleVersion: drift.isStaleVersion, isCleanBodyDrift: drift.isCleanBodyDrift });
        if (reloadAction === "apply_newer_head_preserve_epoch") newerExternalHead = head;
      } catch { /* fall back to persisted snapshot */ }
    }
    await this.session!.ensureLoaded(loader, persisted, prefetchedHead);
    if (newerExternalHead) {
      await this.session!.applyExternalEdit({
        entityVersion: newerExternalHead.entityVersion, body: newerExternalHead.body, authorLabel: "external",
        ...(newerExternalHead.hasAttachments !== undefined ? { hasAttachments: newerExternalHead.hasAttachments } : {}),
      });
    }
  }

  private async ready(principal?: ChannelBlockSessionPrincipal, prefetchedHead?: ChannelBlockLoadedHead): Promise<ChannelBlockSession | null> {
    let evictedStaleSockets = false;
    if (!this.rehydrated) {
      this.rehydrated = (async () => {
        const [storedId, loadedState] = await Promise.all([
          this.identity ? Promise.resolve(this.identity) : this.ctx.storage.get<ChannelBlockIdentity>(STORAGE_IDENTITY_KEY),
          loadChannelBlockPersistedState(this.ctx.storage),
        ]);
        const persisted = loadedState.state;
        this.persistedStateChunk = loadedState.chunk;
        if (storedId) { this.bind(storedId.channelId, storedId.blockId); this.identityPersisted = true; }
        const blockSockets = this.ctx.getWebSockets().filter(isChannelBlockSocket);
        const firstAtt = (blockSockets[0]?.deserializeAttachment() as ChannelBlockSocketAttachment | null) ?? null;
        if (firstAtt) this.bind(firstAtt.channelId, firstAtt.blockId);
        const loader = firstAtt?.principal ?? principal;
        if (this.session && (persisted || (loader && blockSockets.length > 0))) {
          if (!persisted && blockSockets.length > 0) {
            evictedStaleSockets = true;
            for (const s of blockSockets) { try { s.close(4010, "CRDT epoch reset"); } catch { /* closed */ } }
            this.rehydrated = null;
            return;
          }
          await this.loadPersistedAndReconcile(loader, persisted ?? null, prefetchedHead, blockSockets.length);
          for (const sock of blockSockets) {
            const attachment = sock.deserializeAttachment() as ChannelBlockSocketAttachment | null;
            if (attachment) this.session.connect({ id: attachment.connectionId, principal: attachment.principal, canEdit: attachment.canEdit }, { resumed: true });
          }
        }
      })();
      this.rehydrated.catch(() => { this.rehydrated = null; });
    }
    await this.rehydrated;
    if (evictedStaleSockets) return null;
    const activeSockets = this.ctx.getWebSockets().filter(isChannelBlockSocket).length;
    if (this.session && !this.session.loaded) {
      const loadedState = await loadChannelBlockPersistedState(this.ctx.storage);
      this.persistedStateChunk = loadedState.chunk;
      if (principal || loadedState.state) await this.loadPersistedAndReconcile(principal ?? loadedState.state!.lastEditor, loadedState.state ?? null, prefetchedHead, activeSockets);
    } else if (prefetchedHead && this.session?.loaded && !this.session.hasPendingEdits && !this.session.hasUnnotifiedCommit && activeSockets === 0 && prefetchedHead.entityVersion > this.session.currentEntityVersion) {
      await this.session.applyExternalEdit({
        entityVersion: prefetchedHead.entityVersion, body: prefetchedHead.body, authorLabel: "external",
        ...(prefetchedHead.hasAttachments !== undefined ? { hasAttachments: prefetchedHead.hasAttachments } : {}),
      });
    }
    return this.session;
  }

  private async scheduleIdleCommit(options?: { readonly reset?: boolean; readonly delayMs?: number }): Promise<void> {
    const at = Date.now() + (options?.delayMs ?? CHANNEL_BLOCK_IDLE_COMMIT_MS);
    if (options?.reset || (await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(at);
  }

  private async clearIdleCommit(): Promise<void> { if ((await this.ctx.storage.getAlarm()) !== null) await this.ctx.storage.deleteAlarm(); }

  private async loadActiveOrPersistedSession(channelId: string, blockId: string): Promise<ChannelBlockSession | null> {
    if (!this.session?.loaded && this.ctx.getWebSockets().filter(isChannelBlockSocket).length === 0 && !(await this.ctx.storage.get(STORAGE_STATE_KEY))) return null;
    this.bind(channelId, blockId);
    const session = await this.ready();
    return session?.loaded ? session : null;
  }

  private requireLoadedStreamSession(channelId: string, blockId: string): ChannelBlockSession | Response {
    if (!this.session?.loaded) return Response.json({ ok: false, code: "block_stream_not_open", error: "No active stream is open on this block" }, { status: 200 });
    this.bind(channelId, blockId);
    return this.session;
  }

  private async settleIdleAlarmAfterMutation(session: ChannelBlockSession, hibernateIfIdle: boolean): Promise<void> {
    const activeClients = this.ctx.getWebSockets().filter(isChannelBlockSocket).length;
    const action = blockSessionIdleSettleAction({
      hasActiveAgentStream: session.hasActiveAgentStream, activeClients,
      hasPendingEdits: session.hasPendingEdits, hasUnnotifiedCommit: session.hasUnnotifiedCommit, hibernateIfIdle,
    });
    if (action === "schedule_dirty_alarm") return void await this.scheduleIdleCommit({ reset: true });
    if (action === "schedule_unnotified_alarm") {
      if (session.hasIncompleteDeclaration()) {
        await this.clearIdleCommit();
        if (hibernateIfIdle && activeClients === 0 && !session.hasActiveAgentStream) session.hibernate();
        return;
      }
      return void await this.scheduleIdleCommit({ reset: true, delayMs: CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS });
    }
    await this.clearIdleCommit();
    if (action === "clear_alarm_and_hibernate") session.hibernate();
  }

  async onRequest(request: Request): Promise<Response> {
    switch (channelBlockRouteRequest(request.method, new URL(request.url).pathname)) {
      case "ws": return this.accept(request);
      case "ticket": return this.handleTicket(request);
      case "sync": return this.handleSync(request, false);
      case "sync_meta": return this.handleSync(request, true);
      case "submit_edit": return this.handleSubmitEdit(request);
      case "stream_open": return this.handleStreamOpen(request);
      case "stream_delta": return this.handleStreamDelta(request);
      case "stream_close": return this.handleStreamClose(request);
      case "stream_abort": {
        const p = await request.json<{ channelId?: string; blockId?: string; ownerId?: string }>().catch(() => null);
        if (!p?.channelId || !p?.blockId || !p?.ownerId) return Response.json({ ok: false, code: "invalid_payload", error: "Invalid block stream abort payload" }, { status: 400 });
        if (!this.session?.loaded) return Response.json({ ok: true });
        this.bind(p.channelId, p.blockId);
        const outcome = this.session.abortAgentStream({ ownerId: p.ownerId });
        await this.settleIdleAlarmAfterMutation(this.session, true);
        return Response.json(outcome);
      }
      case "close": {
        const b = await request.json<{ channelId?: string; blockId?: string; reason?: "recalled" | "deleted" }>().catch(() => null);
        if (!b?.channelId || !b?.blockId || (b.reason !== "recalled" && b.reason !== "deleted")) return Response.json({ error: "Invalid channel block close payload" }, { status: 400 });
        const session = await this.loadActiveOrPersistedSession(b.channelId, b.blockId);
        if (!session) return Response.json({ closed: false });
        await session.applyExternalTombstone(b.reason);
        return Response.json({ closed: true });
      }
      default: return Response.json({ error: "Not found" }, { status: 404 });
    }
  }

  private async handleTicket(request: Request): Promise<Response> {
    const body = await request.json<{ ticket?: string; channelId?: string; blockId?: string; principal?: ChannelBlockSessionPrincipal; canEdit?: boolean; head?: { body?: unknown; entityVersion?: unknown; hasAttachments?: unknown; document?: unknown } }>();
    const { json, shielded } = shieldJson(body);
    const v = unshieldValue(JSON.parse(channelBlockValidateTicketJson(json)) as { ok: boolean; canEdit?: boolean; hasHead?: boolean; headBody?: string; headEntityVersion?: number; headDocument?: string; headHasAttachments?: boolean }, shielded);
    if (!v.ok) return Response.json({ error: "Invalid channel block ticket request" }, { status: 400 });
    this.bind(body.channelId!, body.blockId!);
    const prefetchedHead: ChannelBlockLoadedHead | undefined = v.hasHead ? {
      body: v.headBody!, entityVersion: v.headEntityVersion!,
      ...(v.headDocument !== undefined ? { crdtState: base64UrlDecodeBytes(v.headDocument) } : {}),
      ...(v.headHasAttachments ? { hasAttachments: true } : {}),
    } : undefined;
    if (!issueDoTicket(this.tickets, body.ticket!, { channelId: body.channelId!, blockId: body.blockId!, principal: body.principal!, canEdit: Boolean(v.canEdit), ...(prefetchedHead ? { head: prefetchedHead } : {}) }, CHANNEL_BLOCK_TICKET_TTL_MS, CHANNEL_BLOCK_MAX_CONNECTIONS)) {
      return Response.json({ error: "Too many pending block co-editing connections" }, { status: 503 });
    }
    if (!this.session?.loaded) this.scheduleBg((async () => { await this.persistIdentityIfNeeded(body.channelId!, body.blockId!); await this.ready(body.principal, prefetchedHead); })().catch(() => undefined));
    return Response.json({ ok: true });
  }

  private async handleSync(request: Request, isMetaOnly: boolean): Promise<Response> {
    const body = await request.json<{ channelId?: string; blockId?: string; entityVersion?: number; body?: string; authorLabel?: string; authorId?: string; hasAttachments?: boolean }>().catch(() => null);
    const v = JSON.parse(channelBlockValidateSyncJson(isMetaOnly, shieldJson(body).json)) as { ok: boolean; authorLabel?: string };
    if (!v.ok || !body) return Response.json({ error: "Invalid channel block sync payload" }, { status: 400 });
    const session = await this.loadActiveOrPersistedSession(body.channelId!, body.blockId!);
    if (!session) return Response.json({ applied: false, reason: "session_inactive" });
    if (isMetaOnly) return Response.json(await session.applyExternalMetadata({ ...(typeof body.entityVersion === "number" ? { entityVersion: body.entityVersion } : {}), ...(typeof body.hasAttachments === "boolean" ? { hasAttachments: body.hasAttachments } : {}) }));
    const outcome = await session.applyExternalEdit({
      entityVersion: body.entityVersion!, body: body.body!, authorLabel: v.authorLabel ?? "external",
      ...(typeof body.authorId === "string" && body.authorId ? { authorId: body.authorId } : {}),
      ...(typeof body.hasAttachments === "boolean" ? { hasAttachments: body.hasAttachments } : {}),
    });
    await this.settleIdleAlarmAfterMutation(session, true);
    return Response.json(outcome);
  }

  private async handleSubmitEdit(request: Request): Promise<Response> {
    const payload = await request.json<{ channelId?: string; blockId?: string; authorLabel?: string; authorId?: string; command?: Record<string, unknown> }>().catch(() => null);
    const v = JSON.parse(channelBlockValidateSubmitEditJson(shieldJson(payload).json)) as { ok: boolean; authorLabel?: string };
    if (!v.ok || !payload) return Response.json({ error: "Invalid channel block submit-edit payload" }, { status: 400 });
    if (this.ctx.getWebSockets().filter(isChannelBlockSocket).length === 0 && !this.session?.hasActiveAgentStream) return Response.json({ handled: false, reason: "no_live_editors" });
    this.bind(payload.channelId!, payload.blockId!);
    const session = await this.ready();
    if (!session?.loaded) return Response.json({ handled: false, reason: "session_inactive" });
    try {
      const command = payload.command!;
      if (typeof command.expectedEntityVersion === "number" && command.expectedEntityVersion !== session.currentEntityVersion) {
        return Response.json({ handled: true, error: { status: 409, code: "message_version_conflict", message: "Block version changed since you read it", retryable: false, details: { currentEntityVersion: session.currentEntityVersion } } });
      }
      const receipt = await session.submitExternalEdit({
        incomingBody: String(command.body), ...(typeof command.baseBody === "string" ? { baseBody: command.baseBody } : {}),
        authorLabel: v.authorLabel ?? "external", ...(typeof payload.authorId === "string" && payload.authorId ? { authorId: payload.authorId } : {}),
        commitExternal: async (convergedBody, foldedRecoveryOpIds) => {
          const { baseBody: _ignoredBase, ...restCommand } = command;
          const mergedIds = JSON.parse(channelBlockMergeRecoveryOpIdsJson(JSON.stringify(Array.isArray(restCommand.recoveryOpIds) ? restCommand.recoveryOpIds : []), JSON.stringify(foldedRecoveryOpIds ?? []))) as string[];
          const committed = await channelMessageCommand(this.env, payload.channelId!, "edit-message", { ...restCommand, body: convergedBody, ...(mergedIds.length > 0 ? { recoveryOpIds: mergedIds } : {}), skipYjsSync: true });
          const editPostCommit = committedEditPostCommit(committed);
          if (editPostCommit) await this.runPostCommit(dispatchProductMessageEditPostCommit({ env: this.env, ...editPostCommit }).catch(() => undefined));
          return committed;
        },
      });
      await this.settleIdleAlarmAfterMutation(session, false);
      return Response.json({ handled: true, receipt });
    } catch (error) {
      const raw = error && typeof error === "object" ? { ...(error as Record<string, unknown>), ...(error instanceof Error ? { message: error.message } : {}) } : {};
      return Response.json(JSON.parse(channelBlockFormatSubmitEditErrorJson(shieldJson(raw).json, "Failed to submit external block edit")));
    }
  }

  private async handleStreamOpen(request: Request): Promise<Response> {
    const payload = await request.json<{ channelId?: string; blockId?: string; ownerId?: string; mode?: BlockStreamMode; principal?: ChannelBlockSessionPrincipal }>().catch(() => null);
    const { json, shielded } = shieldJson(payload);
    const v = unshieldValue(JSON.parse(channelBlockValidateStreamOpenJson(json)) as { ok: boolean; error?: string; mode?: BlockStreamMode; options?: Parameters<ChannelBlockSession["openAgentStream"]>[0] }, shielded);
    if (!v.ok || !payload) return Response.json({ ok: false, code: "invalid_payload", error: v.error ?? "Invalid block stream open payload" }, { status: 400 });
    this.bind(payload.channelId!, payload.blockId!);
    let session: ChannelBlockSession | null = null;
    try {
      if (v.mode === "create") { session = this.session!; session.ensureLoadedForCreate(); } else session = await this.ready(payload.principal);
    } catch (error) {
      const code = error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : "stream_open_failed";
      return Response.json({ ok: false, code, error: error instanceof Error ? error.message : "Failed to load block for streaming" });
    }
    if (!session?.loaded) return Response.json({ ok: false, code: "session_inactive", error: "Block session unavailable" });
    const outcome = session.openAgentStream(v.options!);
    if (outcome.ok) { await this.persistIdentityIfNeeded(payload.channelId!, payload.blockId!); await this.scheduleIdleCommit({ delayMs: AGENT_STREAM_INACTIVITY_TTL_MS }); }
    return Response.json(outcome);
  }

  private async handleStreamDelta(request: Request): Promise<Response> {
    const p = await request.json<{ channelId?: string; blockId?: string; ownerId?: string; seq?: number; append?: string }>().catch(() => null);
    if (!p?.channelId || !p?.blockId || !p?.ownerId || typeof p.seq !== "number" || typeof p.append !== "string") {
      return Response.json({ ok: false, code: "invalid_payload", error: "Invalid block stream delta payload" }, { status: 400 });
    }
    const loaded = this.requireLoadedStreamSession(p.channelId, p.blockId);
    return loaded instanceof Response ? loaded : Response.json(loaded.applyAgentStreamDelta({ ownerId: p.ownerId, seq: p.seq, append: p.append }));
  }

  private async handleStreamClose(request: Request): Promise<Response> {
    const payload = await request.json<{ channelId?: string; blockId?: string; ownerId?: string; finalBody?: string; actorUserId?: string; senderInstanceId?: string; senderRunId?: string; fallbackSender?: Record<string, unknown>; createCommand?: Record<string, unknown>; editCommand?: Record<string, unknown> }>().catch(() => null);
    if (!payload?.channelId || !payload?.blockId || !payload?.ownerId) return Response.json({ ok: false, code: "invalid_payload", error: "Invalid block stream close payload" }, { status: 400 });
    const loaded = this.requireLoadedStreamSession(payload.channelId, payload.blockId);
    if (loaded instanceof Response) return loaded;
    const scheduleBg = (task: Promise<unknown>) => this.scheduleBg(task);
    const result = await loaded.closeAgentStream({
      ownerId: payload.ownerId, ...(typeof payload.finalBody === "string" ? { finalBody: payload.finalBody } : {}),
      commitStream: async ({ isCreate, convergedBody, baseBody, placement, recoveryOpIds }) => {
        if (isCreate) {
          if (!payload.createCommand) throw Object.assign(new Error("Missing createCommand for unpersisted block close"), { code: "invalid_payload" });
          const voiceReply = await resolveVoiceFinal(this.env, payload.channelId!, payload.createCommand.principal as AuthorityPrincipal, convergedBody, payload.createCommand.finalReplyExecutionId);
          const publishedBody = voiceReply?.goodbye ?? convergedBody;
          const createCmd = buildBlockStreamCreateCommand({ baseCommand: voiceReply ? { ...payload.createCommand, finalReplyVoiceAction: voiceReply.voiceAction } : payload.createCommand, convergedBody: publishedBody, placement });
          const committed = await appendChannelMessage(this.env, payload.channelId!, createCmd);
          const principal = createCmd.principal && typeof createCmd.principal === "object" && !Array.isArray(createCmd.principal) ? createCmd.principal as { kind?: "user" | "agent"; id?: string } : undefined;
          const committedSender = committed.senderSnapshot && typeof committed.senderSnapshot === "object" && !Array.isArray(committed.senderSnapshot) && principal?.kind && principal?.id
            ? productMessageSenderPresentation(committed.senderSnapshot as Record<string, unknown>, principal.kind, principal.id) : undefined;
          const sC = shieldJson(committed), sCmd = shieldJson(createCmd), sP = shieldJson(placement ?? {}), sCS = shieldJson(committedSender ?? null), sFS = shieldJson(payload.fallbackSender ?? null), sEv = shieldJson(messagePublicationEvidence(committed)), sBody = shieldJson(publishedBody);
          const plan = unshieldValue(JSON.parse(channelBlockPlanStreamCloseCreateJson(
            payload.channelId!, payload.blockId!, JSON.parse(sBody.json) as string, sC.json, sCmd.json, sP.json,
            Boolean(committedSender), sCS.json, sFS.json, sEv.json, payload.actorUserId ?? "", payload.senderInstanceId ?? "", payload.senderRunId ?? "",
          )) as { liveMessage: Record<string, unknown>; entityVersion: number; sequence: number; shouldPostCommit: boolean; postCommit?: Record<string, unknown> },
          sC.shielded || sCmd.shielded || sP.shielded || sCS.shielded || sFS.shielded || sEv.shielded || sBody.shielded);
          scheduleChannelLiveDelivery(this.env, scheduleBg, payload.channelId!, plan.liveMessage as unknown as Parameters<typeof scheduleChannelLiveDelivery>[3], committedLiveRouting(committed));
          if (plan.shouldPostCommit && plan.postCommit) {
            scheduleBg(dispatchProductMessagePostCommit({ ...(plan.postCommit as unknown as Parameters<typeof dispatchProductMessagePostCommit>[0]), env: this.env, committedAt: new Date().toISOString(), scheduleBackground: scheduleBg, ...(committedWorkTarget(committed) ? { workTarget: committedWorkTarget(committed) } : {}) }).catch(() => undefined));
          }
          return { entityVersion: plan.entityVersion, sequence: plan.sequence, body: publishedBody };
        }
        if (!payload.editCommand) throw Object.assign(new Error("Missing editCommand for persisted block close"), { code: "invalid_payload" });
        const { baseBody: _ignoredBase, ...restEdit } = payload.editCommand;
        const committed = await channelMessageCommand(this.env, payload.channelId!, "edit-message", { ...restEdit, baseBody, body: convergedBody, ...(recoveryOpIds?.length ? { recoveryOpIds } : {}), skipYjsSync: true });
        const editPostCommit = committedEditPostCommit(committed);
        if (editPostCommit) scheduleBg(dispatchProductMessageEditPostCommit({ env: this.env, ...editPostCommit }).catch(() => undefined));
        const settledRecoveryOpIds = Array.isArray(committed.settledRecoveryOpIds) ? committed.settledRecoveryOpIds.filter((s): s is string => typeof s === "string") : undefined;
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
    const upgradeHeader = request.headers.get("Upgrade");
    if (upgradeHeader !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    const rawTicket = request.headers.get("x-xmatrix-channel-block-ticket") ?? "";
    const ticket = consumeDoTicket(this.tickets, rawTicket);
    if (!ticket) {
      return new Response("Invalid channel block ticket", { status: 401 });
    }
    const openCount = this.ctx.getWebSockets().length;
    if (openCount >= CHANNEL_BLOCK_MAX_CONNECTIONS) {
      return new Response("Block co-editing session is full", { status: 503 });
    }
    this.bind(ticket.channelId, ticket.blockId);
    await this.persistIdentityIfNeeded(ticket.channelId, ticket.blockId);
    const session = await this.ready(ticket.principal, ticket.head);
    if (!session) return new Response("Block session unavailable", { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    const attachment: ChannelBlockSocketAttachment = { kind: "channel-block", connectionId: crypto.randomUUID(), channelId: ticket.channelId, blockId: ticket.blockId, principal: ticket.principal, canEdit: ticket.canEdit };
    server.serializeAttachment(attachment);
    this.ctx.acceptWebSocket(server);
    session.connect({ id: attachment.connectionId, principal: attachment.principal, canEdit: attachment.canEdit });
    const proto = request.headers.get("sec-websocket-protocol")?.split(",")[0]?.trim();
    return new Response(null, { status: 101, webSocket: client, ...(proto ? { headers: { "sec-websocket-protocol": proto } } : {}) });
  }

  async onSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const att = socket.deserializeAttachment() as ChannelBlockSocketAttachment | null;
    if (!att || att.kind !== "channel-block" || typeof message === "string") return;
    this.bind(att.channelId, att.blockId);
    const session = await this.ready(att.principal);
    if (!session) return;
    const editEpochBefore = session.currentEditEpoch;
    try { await session.receive(att.connectionId, new Uint8Array(message)); } catch (error) {
      if (!(error instanceof ChannelBlockPersistError)) return void socket.close(1003, "Invalid channel block Yjs frame");
      captureServerErrorDiagnostic("channel_block.persist_snapshot", error, { channelId: att.channelId, blockId: att.blockId });
    }
    const epochChanged = session.currentEditEpoch !== editEpochBefore;
    if (epochChanged) await this.ctx.storage.delete(STORAGE_ALARM_RETRY_KEY);
    const alarmPlan = channelBlockPlanSocketMessageAlarm(epochChanged, session.hasPendingEdits, session.hasUnnotifiedCommit, session.hasIncompleteDeclaration());
    if (alarmPlan === "schedule_idle_reset") await this.scheduleIdleCommit({ reset: true });
    else if (alarmPlan === "schedule_idle") await this.scheduleIdleCommit({ reset: false });
    else if (alarmPlan === "schedule_unnotified") await this.scheduleIdleCommit({ delayMs: CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS });
    else await this.clearIdleCommit();
  }

  async onSocketClose(socket: WebSocket): Promise<void> {
    const att = socket.deserializeAttachment() as ChannelBlockSocketAttachment | null;
    if (!att || att.kind !== "channel-block") return;
    this.bind(att.channelId, att.blockId);
    const session = await this.ready(att.principal);
    if (!session) return;
    await session.disconnect(att.connectionId);
    await this.settleIdleAlarmAfterMutation(session, false);
  }

  async onAlarm(): Promise<void> {
    const session = await this.ready();
    if (!session?.loaded) return void await this.ctx.storage.deleteAlarm();
    session.expireStaleAgentStream();
    const activeClients = this.ctx.getWebSockets().filter(isChannelBlockSocket).length;
    const action = blockSessionAlarmAction({
      hasActiveAgentStream: session.hasActiveAgentStream, activeClients, hasPendingEdits: session.hasPendingEdits,
      deferEmpty: session.shouldDeferIdleFlush({ allowTombstoneEmpty: activeClients === 0 }),
      hasUnnotifiedCommit: session.hasUnnotifiedCommit, hasIncompleteDecl: session.hasIncompleteDeclaration(),
    });
    if (action === "keep_active_no_flush") {
      await this.ctx.storage.delete(STORAGE_ALARM_RETRY_KEY);
      if (session.hasActiveAgentStream) await this.scheduleIdleCommit({ reset: true, delayMs: AGENT_STREAM_INACTIVITY_TTL_MS });
      return;
    }
    if (action === "hibernate_clean") {
      await this.ctx.storage.delete(STORAGE_ALARM_RETRY_KEY);
      session.hibernate();
      return void await this.ctx.storage.deleteAlarm();
    }
    const editEpochBefore = session.currentEditEpoch;
    let threwTransient = false;
    try { await session.flush({ reason: activeClients === 0 ? "disconnect" : "idle" }); } catch { threwTransient = true; }
    const post = JSON.parse(channelBlockPlanAlarmPostFlushJson(
      action, threwTransient ? "transient_error" : session.lastFlushOutcome, session.hasPendingEdits, session.hasUnnotifiedCommit,
      session.hasIncompleteDeclaration(), session.currentEditEpoch !== editEpochBefore,
      (await this.ctx.storage.get<number>(STORAGE_ALARM_RETRY_KEY)) ?? 0, activeClients,
      this.ctx.getWebSockets().filter(isChannelBlockSocket).length, session.hasActiveAgentStream,
    )) as { step: string; nextRetries?: number; delayMs?: number; hibernate?: boolean };
    if (post.step === "retry_backoff") { await this.ctx.storage.put(STORAGE_ALARM_RETRY_KEY, post.nextRetries!); return void await this.scheduleIdleCommit({ reset: true, delayMs: post.delayMs! }); }
    await this.ctx.storage.delete(STORAGE_ALARM_RETRY_KEY);
    if (post.step === "reschedule_idle") return void await this.scheduleIdleCommit({ reset: true });
    if (post.step === "reschedule_unnotified") return void await this.scheduleIdleCommit({ reset: true, delayMs: post.delayMs! });
    if (post.hibernate) session.hibernate();
    await this.ctx.storage.deleteAlarm();
  }
}
