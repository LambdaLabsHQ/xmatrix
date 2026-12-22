import { DurableObject } from "cloudflare:workers";
import { ControlError, PageControlError, PostgresPageRepository, type PagePrincipal } from "@xmatrix/db";
import { postgresControlErrorResponse } from "./postgres-authority-http";
import { failureResponse, transientFailure } from "./error-contract";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import {
  PageSession, PageSessionBloatGrowthError, PageSessionConflict, PageSessionProgramGuardError, encodeNotice,
  type PageSessionPorts, type PageSessionPrincipal, type PageSessionState,
} from "./page-session";
import { startPageSummary } from "./page-summary";
import type { Env } from "./types";
import { isPageSessionBlockShardsEnabled, pageRepositoryOptions } from "./page-blocks-flag";
import {
  BASE_BODY_CHUNK_STORAGE_PREFIX, BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX, BLOCK_SHARD_CHUNK_STORAGE_PREFIX,
  BLOCK_SHARD_STORAGE_PREFIX, concatByteChunks, DOC_UPDATE_CHUNK_STORAGE_PREFIX, MAX_INLINE_BLOCK_SHARD_BYTES,
  splitBytesIntoChunks, type PersistedBlockShard,
} from "./page-block-shards";
import { base64UrlDecodeBytes } from "./relay-v2-primitives";
import { pageCoWriteDataPoint } from "./page-co-write-diagnostics";
import { tellPageCoWriter } from "./page-co-write-instruction";
import { runAsDeliveryInvocation } from "./runtime-transport/runtime-principal-delivery";
import { parsePageOutputWrite } from "./page-output-receipts";
import {
  PAGE_SESSION_SUBPROTOCOL_PREFIX, parseUnifiedBlockDiffFrame,
  type PageEditCursorAnchor, type PageScheduleProblem,
} from "@xmatrix/protocol";
import { fanoutEditedPageBlocks } from "./block-placement-fanout";
import { deliverPageEditToLinkedAgents } from "./page-change-delivery";
import { syncPageFacts } from "./norn-facts";
import { loadSpaceLibraryCatalog, pageProgramsKey, runningPageNornPrograms, syncPagePrograms } from "./norn-page-programs";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import {
  type ChunkedSlotRef,
  cleanupSupersededByteChunks,
  createDoSocketPorts,
  decodeLengthPrefixedBytes,
  deleteByteChunks,
  deleteStorageBatch,
  encodeLengthPrefixedBytes,
  getStorageBatch,
  issueDoTicket,
  loadByteChunks,
  putStorageBatch,
  scheduleDoAlarm,
  scheduleDoBackground,
  upgradeDoWebSocket,
  validateDoTicketUpgrade,
  writeByteChunks,
} from "./do-chunked-storage";
import { ChannelBlockDoHost, isChannelBlockSocket } from "./channel-block-do-host";
import { ChannelDocumentDoHost, isChannelDocumentSocket } from "./channel-document-do-host";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { notifyWorkspaceResource } from "./workspace-resource-notification";

export { PAGE_SESSION_SUBPROTOCOL_PREFIX };
export { pageSessionId } from "./page-session-id";

export const PAGE_SESSION_HEARTBEAT_PING = "ping";
const PAGE_SESSION_HEARTBEAT_PONG = "pong";
const TICKET_TTL_MS = 60_000;
const COMMIT_IDLE_MS = 800;
const REVALIDATE_MS = 60_000;
const PAGE_COMMIT_RETRY_BASE_MS = 15_000;
const PAGE_COMMIT_RETRY_MAX_ATTEMPTS = 6;
const PAGE_COMMIT_RETRY_KEY = "commitRetryCount";
const PROGRAMS_SYNC_MS = 45_000;
const PROGRAMS_RETRY_MS = 30_000;
const PROGRAMS_ANSWER_MS = 20_000;
const MAX_CONNECTIONS = 64;
const SUMMARY_EXECUTION_MS = 6 * 60 * 1_000;
const COMMIT_REFUSALS = new Set(["credits_exhausted", "payment_required", "billing_grace_read_only", "page_body_too_large"]);

interface ProgramsDue { userId: string; attempt: number }
type SummaryExecution = { requestId: string; revision: number; startedAt: number; ended?: true };
type StoredBlockShardRecord = PersistedBlockShard & { chunkGen?: string; chunkCount?: number };

interface Attachment {
  connectionId: string;
  spaceId: string;
  pageId: string;
  principal: PageSessionPrincipal;
  canEdit: boolean;
  coWriter?: boolean;
  streams?: boolean;
  acknowledged?: boolean;
  reportsStart?: boolean;
}

interface Ticket extends Omit<Attachment, "connectionId"> {
  expiresAt: number;
  initialInput?: string;
}

function isPageAttachment(att: unknown): att is Attachment {
  return Boolean(att && typeof att === "object" && typeof (att as { connectionId?: unknown }).connectionId === "string");
}

function isPerson(attachment: Attachment): boolean {
  return attachment.principal.kind === "user" && attachment.coWriter !== true;
}

async function writeDirtyBlockShards(
  storage: DurableObjectStorage,
  dirtyShards: readonly PersistedBlockShard[],
): Promise<Array<{ prefix: string; count: number; gen: string }>> {
  if (dirtyShards.length === 0) return [];
  const staleChunks: Array<{ prefix: string; count: number; gen: string }> = [];
  const existingMap = await getStorageBatch<StoredBlockShardRecord>(
    storage,
    dirtyShards.map((shard) => `${BLOCK_SHARD_STORAGE_PREFIX}${shard.blockId}`),
  );
  const recordsToPut: Array<readonly [string, StoredBlockShardRecord]> = [];
  for (const shard of dirtyShards) {
    const key = `${BLOCK_SHARD_STORAGE_PREFIX}${shard.blockId}`;
    const prev = existingMap.get(key);
    const chunkPrefix = `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${shard.blockId}:`;
    const totalBytes = new TextEncoder().encode(shard.baseBody).byteLength + shard.update.byteLength;
    if (totalBytes > MAX_INLINE_BLOCK_SHARD_BYTES) {
      const chunkGen = crypto.randomUUID();
      const chunks = splitBytesIntoChunks(encodeLengthPrefixedBytes(shard.baseBody, shard.update));
      await writeByteChunks(storage, chunkPrefix, chunks, chunkGen);
      recordsToPut.push([key, { ...shard, baseBody: "", update: new Uint8Array(0), chunkGen, chunkCount: chunks.length }]);
      if (prev?.chunkGen && prev.chunkCount && prev.chunkGen !== chunkGen) {
        staleChunks.push({ prefix: chunkPrefix, count: prev.chunkCount, gen: prev.chunkGen });
      }
    } else {
      recordsToPut.push([key, shard]);
      if (prev?.chunkGen && prev.chunkCount) staleChunks.push({ prefix: chunkPrefix, count: prev.chunkCount, gen: prev.chunkGen });
    }
  }
  await putStorageBatch(storage, recordsToPut);
  return staleChunks;
}

async function readStoredBlockShardRecords(
  storage: DurableObjectStorage,
  blockIds: readonly string[],
): Promise<Map<string, StoredBlockShardRecord>> {
  const loaded = await getStorageBatch<StoredBlockShardRecord>(
    storage,
    blockIds.map((id) => `${BLOCK_SHARD_STORAGE_PREFIX}${id}`),
  );
  const records = new Map<string, StoredBlockShardRecord>();
  for (const id of blockIds) {
    const record = loaded.get(`${BLOCK_SHARD_STORAGE_PREFIX}${id}`);
    if (record) records.set(id, record);
  }
  return records;
}

async function deleteRemovedBlockShards(storage: DurableObjectStorage, removedBlockIds: readonly string[]): Promise<void> {
  if (removedBlockIds.length === 0) return;
  const records = await readStoredBlockShardRecords(storage, removedBlockIds);
  for (const [id, record] of records) {
    if (record.chunkGen && record.chunkCount) {
      await deleteByteChunks(storage, `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${id}:`, record.chunkCount, record.chunkGen);
    }
  }
  await deleteStorageBatch(storage, removedBlockIds.map((id) => `${BLOCK_SHARD_STORAGE_PREFIX}${id}`));
}

async function loadBlockShardsFromStorage(
  storage: DurableObjectStorage,
  blockIds: readonly string[],
): Promise<Map<string, PersistedBlockShard>> {
  const out = new Map<string, PersistedBlockShard>();
  const records = await readStoredBlockShardRecords(storage, blockIds);
  for (const [id, record] of records) {
    if (record.chunkGen && (record.chunkCount ?? 0) > 0) {
      const chunks = await loadByteChunks(storage, `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${id}:`, record.chunkCount!, record.chunkGen);
      const decoded = chunks ? decodeLengthPrefixedBytes(concatByteChunks(chunks)) : null;
      if (!decoded) continue;
      const { chunkGen: _g, chunkCount: _c, ...rest } = record;
      out.set(id, { ...rest, baseBody: decoded.headText, update: decoded.tailBytes });
    } else {
      out.set(id, record);
    }
  }
  return out;
}

export function pagePrincipalFromSession(principal: PageSessionPrincipal): PagePrincipal {
  if (principal.kind === "agent" && (principal.runProof || principal.ownerUserId)) {
    return {
      kind: "agent", id: principal.id, label: principal.label,
      ...(principal.harness ? { harness: principal.harness } : {}),
      ...(principal.runProof ? { runProof: principal.runProof } : { ownerUserId: principal.ownerUserId! }),
    };
  }
  return {
    kind: "user", id: principal.id, label: principal.label,
    ...(principal.application ? { application: principal.application } : {}),
    ...(principal.system ? { system: true as const } : {}),
    ...(principal.authorId ? { authorId: principal.authorId } : {}),
  };
}

export function deliverPageSessionBlockViewFrame(
  sockets: Iterable<{ deserializeAttachment(): unknown; send(data: Uint8Array): void }>,
  body: { frame?: unknown; allowedUserIds?: unknown } | null,
): { ok: true; delivered: number } | { ok: false } {
  const frame = parseUnifiedBlockDiffFrame(body?.frame);
  if (!frame || (frame.type !== "block_updated" && frame.type !== "block_placement_changed")) return { ok: false };
  const allowed = new Set(
    Array.isArray(body?.allowedUserIds)
      ? body.allowedUserIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [],
  );
  const encoded = encodeNotice({ type: frame.type, frame });
  let delivered = 0;
  for (const socket of sockets) {
    const attachment = socket.deserializeAttachment() as Attachment | null;
    if (!attachment || attachment.coWriter || attachment.principal.kind !== "user" || !allowed.has(attachment.principal.id)) continue;
    try { socket.send(encoded); delivered += 1; } catch { /* closed */ }
  }
  return { ok: true, delivered };
}

function pages(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-page-session", connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
    statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }), pageRepositoryOptions(env));
}

async function waitWithTimeout(promise: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([promise, new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); })]);
  clearTimeout(timer);
}

export class RelayPageSession extends DurableObject<Env> {
  private readonly session: PageSession;
  private channelBlockHost: ChannelBlockDoHost | null = null;
  private channelDocumentHost: ChannelDocumentDoHost | null = null;
  private readonly tickets = new Map<string, Ticket>();
  private spaceId: string | null = null;
  private pageId: string | null = null;
  private rehydrated: Promise<void> | null = null;
  private persistedChunks: { doc: ChunkedSlotRef; base: ChunkedSlotRef; manifest: ChunkedSlotRef } = {
    doc: { count: 0 }, base: { count: 0 }, manifest: { count: 0 },
  };
  private summaryStarting: Promise<void> | null = null;
  private readonly waking = new Set<string>();
  private wakeAgain = false;
  private wakeRunning = false;
  private programsSynced: string | null = null;
  private programsSyncing: Promise<void> = Promise.resolve();
  private factsSyncing: Promise<void> = Promise.resolve();
  private programsProblem: string | null = null;
  private programsFound: { key: string; problems: PageScheduleProblem[] } | null = null;

  constructor(state: DurableObjectState, env: Env) {
    super(state, env);
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PAGE_SESSION_HEARTBEAT_PING, PAGE_SESSION_HEARTBEAT_PONG));
    this.session = this.newSession();
  }

  private getChannelBlockHost(): ChannelBlockDoHost {
    return (this.channelBlockHost ??= new ChannelBlockDoHost(this.ctx, this.env));
  }

  private getChannelDocumentHost(): ChannelDocumentDoHost {
    return (this.channelDocumentHost ??= new ChannelDocumentDoHost(this.ctx, this.env));
  }

  private newSession(): PageSession {
    const socketPorts = createDoSocketPorts(this.ctx, isPageAttachment, { canBroadcastTo: (att) => !att.coWriter });
    const ports: PageSessionPorts = {
      observeCoWriting: (principal, event) => {
        const sink = this.env.DIAGNOSTICS_AE;
        if (!sink) return;
        this.later(pageCoWriteDataPoint(principal, this.need("page"), event,
          this.env.DIAGNOSTICS_HASH_SECRET || this.env.BETTER_AUTH_SECRET)
          .then((point) => sink.writeDataPoint(point)).catch(() => undefined));
      },
      loadHead: async (principal) => {
        const { page, storageMode, blocks, crdtState } = await pages(this.env).read({
          loadDocument: true, requestId: crypto.randomUUID(), spaceId: this.need("space"),
          pageId: this.need("page"), principal: pagePrincipalFromSession(principal),
        });
        return {
          revision: page.headRevision, body: page.body, agentSuggestOnly: page.agentSuggestOnly, storageMode,
          ...(crdtState ? { crdtState } : {}), ...(blocks ? { blocks } : {}),
        };
      },
      loadHeadMeta: async (principal) => {
        const access = await pages(this.env).access({
          requestId: crypto.randomUUID(), spaceId: this.need("space"),
          pageId: this.need("page"), principal: pagePrincipalFromSession(principal),
        });
        return { revision: access.headRevision, agentSuggestOnly: access.agentSuggestOnly };
      },
      loadRevision: async (principal, revision) => {
        const { page } = await pages(this.env).read({
          requestId: crypto.randomUUID(), spaceId: this.need("space"),
          pageId: this.need("page"), principal: pagePrincipalFromSession(principal), revision,
        });
        return page.body;
      },
      commit: async (principal, input) => {
        try {
          const { previousBody, fromLiveSocket, ...editInput } = input;
          const result = await pages(this.env).edit({
            requestId: crypto.randomUUID(), spaceId: this.need("space"),
            pageId: this.need("page"), principal: pagePrincipalFromSession(principal), ...editInput,
          });
          if (result.revision.kind !== "suggestion") {
            this.programsChanged(principal, input.body);
            if (input.factsChanged) this.factsChanged(principal);
            if (result.reanchoredCommentCount && result.reanchoredCommentCount > 0) {
              this.later(notifyWorkspaceResource(this.env, { spaceId: this.need("space"), resource: "page_comments" }).catch(() => undefined));
            }
            if (result.editedBlocks && result.editedBlocks.length > 0) {
              this.later(fanoutEditedPageBlocks(this.env, {
                spaceId: this.need("space"), editedBlocks: result.editedBlocks, updatedAt: result.revision.createdAt,
              }));
            }
            if ((principal.kind === "user" || principal.kind === "agent") && typeof previousBody === "string" && !principal.system) {
              const deliveryPromise = deliverPageEditToLinkedAgents(this.env, {
                spaceId: this.need("space"), pageId: this.need("page"), pageTitle: result.page.title,
                restricted: result.page.effectivelyRestricted ?? result.page.accessMode === "restricted",
                revision: result.revision.revision, previousBody, nextBody: input.body, principal,
                sourceConversationIds: editInput.conversationIds, fromLiveSocket: fromLiveSocket === true,
                connectedCoWriterConversationIds: [...this.connectedCoWriters()], updatedAt: result.revision.createdAt,
              }).catch((error: unknown) => {
                console.warn("Page edit delivery to linked agents failed", {
                  pageId: this.need("page"), error: error instanceof Error ? error.message : String(error),
                });
              });
              if (!fromLiveSocket && editInput.conversationIds.length > 0) await deliveryPromise;
              else this.later(deliveryPromise);
            }
          }
          return {
            revision: result.revision.revision, kind: result.revision.kind,
            headRevision: result.page.headRevision, agentSuggestOnly: result.page.agentSuggestOnly,
            ...(result.storageMode ? { storageMode: result.storageMode } : {}),
            ...(result.activeBlocks ? { activeBlocks: result.activeBlocks } : {}),
          };
        } catch (error) {
          if (error instanceof PageControlError && error.code === "page_revision_conflict") {
            throw new PageSessionConflict(Number(error.detail?.headRevision ?? 0), String(error.detail?.body ?? ""));
          }
          if (error instanceof PageControlError && COMMIT_REFUSALS.has(error.code)) {
            ports.broadcast(encodeNotice({ type: "error", code: error.code }));
          }
          throw error;
        }
      },
      blockShardsEnabled: () => Boolean(this.spaceId && isPageSessionBlockShardsEnabled(this.env, this.spaceId)),
      loadShards: (blockIds) => loadBlockShardsFromStorage(this.ctx.storage, blockIds),
      loadDocChunks: (count, gen) => loadByteChunks(this.ctx.storage, DOC_UPDATE_CHUNK_STORAGE_PREFIX, count, gen),
      loadBaseBodyChunks: (count, gen) => loadByteChunks(this.ctx.storage, BASE_BODY_CHUNK_STORAGE_PREFIX, count, gen),
      loadBlockManifestChunks: (count, gen) => loadByteChunks(this.ctx.storage, BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX, count, gen),
      persist: async (state, shardDelta, docChunks, baseBodyChunks, blockManifestChunks) => {
        const slots = [
          ["doc", DOC_UPDATE_CHUNK_STORAGE_PREFIX, docChunks, state.docChunkGen],
          ["base", BASE_BODY_CHUNK_STORAGE_PREFIX, baseBodyChunks, state.baseBodyChunkGen],
          ["manifest", BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX, blockManifestChunks, state.blockManifestChunkGen],
        ] as const;
        for (const [, prefix, chunks, gen] of slots) {
          if (chunks?.length) await writeByteChunks(this.ctx.storage, prefix, chunks, gen);
        }
        const staleShardChunks = shardDelta ? await writeDirtyBlockShards(this.ctx.storage, shardDelta.dirtyShards) : [];
        await this.ctx.storage.put("state", state);
        if (shardDelta?.removedBlockIds.length) await deleteRemovedBlockShards(this.ctx.storage, shardDelta.removedBlockIds);
        for (const stale of staleShardChunks) await deleteByteChunks(this.ctx.storage, stale.prefix, stale.count, stale.gen);
        for (const [slot, prefix, chunks, gen] of slots) {
          this.persistedChunks[slot] = await cleanupSupersededByteChunks(
            this.ctx.storage, prefix, this.persistedChunks[slot], chunks?.length ?? 0, gen,
          );
        }
      },
      send: socketPorts.send,
      broadcast: socketPorts.broadcast,
      closeConnection: socketPorts.close,
      wakeCoWriters: () => this.onPeopleTyped(),
      spaceLibraries: (principal, overrideBody) => loadSpaceLibraryCatalog(this.env, {
        spaceId: this.need("space"), principal: pagePrincipalFromSession(principal),
        override: { pageId: this.need("page"), body: overrideBody },
      }),
      runningPrograms: async () => {
        await waitWithTimeout(this.programsSyncing, 5_000);
        return runningPageNornPrograms(this.env, { spaceId: this.need("space"), pageId: this.need("page") });
      },
    };
    return new PageSession(ports);
  }

  private need(which: "space" | "page"): string {
    const value = which === "space" ? this.spaceId : this.pageId;
    if (!value) throw new Error("page session identity is unknown");
    return value;
  }

  private bind(spaceId: string, pageId: string): void {
    if ((this.spaceId && this.spaceId !== spaceId) || (this.pageId && this.pageId !== pageId)) {
      throw new Error("page session identity mismatch");
    }
    this.spaceId = spaceId;
    this.pageId = pageId;
  }

  private async bindAndSaveIdentity(spaceId: string, pageId: string): Promise<void> {
    this.bind(spaceId, pageId);
    await this.ctx.storage.put("identity", { spaceId, pageId });
  }

  private async armPendingCommitAlarm(): Promise<void> {
    if (!this.session.hasPendingEdits) return;
    await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
    await this.scheduleAlarm(COMMIT_IDLE_MS);
  }

  private async ready(principal?: PageSessionPrincipal): Promise<void> {
    if (!this.rehydrated) {
      this.rehydrated = (async () => {
        const identity = await this.ctx.storage.get<{ spaceId: string; pageId: string }>("identity");
        if (identity) this.bind(identity.spaceId, identity.pageId);
        const sockets = this.ctx.getWebSockets();
        const first = (sockets[0]?.deserializeAttachment() as Attachment | null) ?? null;
        if (first) this.bind(first.spaceId, first.pageId);
        const persisted = await this.ctx.storage.get<PageSessionState>("state");
        this.persistedChunks = {
          doc: { count: persisted?.docChunkCount ?? 0, gen: persisted?.docChunkGen },
          base: { count: persisted?.baseBodyChunkCount ?? 0, gen: persisted?.baseBodyChunkGen },
          manifest: { count: persisted?.blockManifestChunkCount ?? 0, gen: persisted?.blockManifestChunkGen },
        };
        const persistedEditor = persisted?.editors?.at(-1)?.principal;
        const loader = first?.principal ?? principal ?? persistedEditor
          ?? (persisted ? { kind: "user" as const, id: "system:page-session-rehydrate", label: "system" } : undefined);
        if (loader && (persisted || sockets.length)) await this.session.ensureLoaded(loader, persisted ?? null);
        for (const socket of sockets) {
          const att = socket.deserializeAttachment() as Attachment | null;
          if (att) {
            this.session.connect({
              id: att.connectionId, principal: att.principal, canEdit: att.canEdit,
              coWriter: att.coWriter === true, streams: att.streams === true,
              acknowledged: att.acknowledged === true, reportsStart: att.reportsStart === true,
            }, { resumed: true });
          }
        }
      })();
      this.rehydrated.catch(() => { this.rehydrated = null; });
    }
    await this.rehydrated;
    if (principal) await this.session.ensureLoaded(principal, await this.ctx.storage.get<PageSessionState>("state") ?? null);
  }

  private scheduleAlarm(delay: number): Promise<void> {
    return scheduleDoAlarm(this.ctx.storage, delay, "earliest");
  }

  override fetch(request: Request): Promise<Response> { return runAsDeliveryInvocation(() => this.onRequest(request)); }
  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    return runAsDeliveryInvocation(() => this.onSocketMessage(socket, message));
  }
  override webSocketClose(socket: WebSocket): Promise<void> { return runAsDeliveryInvocation(() => this.onSocketClose(socket)); }
  override webSocketError(socket: WebSocket): Promise<void> { return runAsDeliveryInvocation(() => this.onSocketClose(socket)); }
  override alarm(): Promise<void> { return runAsDeliveryInvocation(() => this.onAlarm()); }

  private async onRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/internal/channel-block/") || url.pathname === "/ws-channel-block") {
        return await this.getChannelBlockHost().onRequest(request);
      }
      if (url.pathname.startsWith("/internal/channel-doc/") || url.pathname === "/ws-channel-doc") {
        const response = await this.getChannelDocumentHost().onRequest(request);
        if (response.status === 101) await this.scheduleAlarm(REVALIDATE_MS);
        return response;
      }
      if (url.pathname === "/ws") return await this.accept(request);
      if (request.method === "GET" && url.pathname === "/internal/presence") {
        if (!this.ctx.getWebSockets().length) return Response.json({ present: [] });
        await this.ready();
        return Response.json({ present: this.session.loaded ? this.session.present() : [] });
      }
      if (request.method !== "POST") return Response.json({ error: "Not found" }, { status: 404 });

      if (url.pathname === "/internal/block-view-frame") {
        const body = await request.json<{ frame?: unknown; allowedUserIds?: unknown }>().catch(() => null);
        const result = deliverPageSessionBlockViewFrame(this.ctx.getWebSockets(), body);
        return result.ok ? Response.json(result) : Response.json({ error: "Invalid block view frame" }, { status: 400 });
      }
      if (url.pathname === "/internal/block-shard-sync") {
        const body = await request.json<{
          spaceId?: string; pageId?: string; blockId?: string; entityVersion?: number; contentHash?: string; body?: string; authorLabel?: string;
        }>().catch(() => null);
        if (!body?.spaceId || !body?.pageId || !body?.blockId ||
          typeof body.entityVersion !== "number" || typeof body.contentHash !== "string" || typeof body.body !== "string") {
          return Response.json({ error: "Invalid block shard sync payload" }, { status: 400 });
        }
        if (!this.session.loaded && !(await this.ctx.storage.get("state"))) {
          return Response.json({ applied: false, reason: "session_inactive" });
        }
        this.bind(body.spaceId, body.pageId);
        await this.ready();
        return Response.json(await this.session.applyExternalBlockEdit({
          blockId: body.blockId, entityVersion: body.entityVersion, contentHash: body.contentHash,
          body: body.body, authorLabel: body.authorLabel || "external",
        }));
      }
      if (url.pathname === "/internal/output") {
        const body = await request.json() as { spaceId: string; pageId: string; principal: PageSessionPrincipal; write: unknown };
        const write = parsePageOutputWrite(body.write);
        if (!write || body.principal?.kind !== "agent" || !body.principal.runProof) {
          return Response.json({ error: "Invalid page output" }, { status: 400 });
        }
        this.bind(body.spaceId, body.pageId);
        const page = await pages(this.env).access({
          requestId: crypto.randomUUID(), spaceId: body.spaceId, pageId: body.pageId,
          principal: pagePrincipalFromSession(body.principal),
        });
        if (!page.canEdit || page.agentSuggestOnly) {
          return Response.json({ error: "The page does not allow live Agent output" }, { status: 403 });
        }
        await this.bindAndSaveIdentity(body.spaceId, body.pageId);
        await this.ready(body.principal);
        const receipt = await this.session.output(body.principal, write);
        await this.armPendingCommitAlarm();
        return Response.json(receipt);
      }
      if (url.pathname === "/internal/ticket") {
        const body = await request.json() as Ticket & { ticket: string };
        await this.bindAndSaveIdentity(body.spaceId, body.pageId);
        const issued = issueDoTicket(this.tickets, body.ticket, {
          spaceId: body.spaceId, pageId: body.pageId, principal: body.principal, canEdit: body.canEdit,
          ...(body.coWriter === true ? { coWriter: true } : {}),
          ...(body.coWriter === true && body.streams === true ? { streams: true } : {}),
          ...(body.coWriter === true && !body.streams && body.acknowledged === true ? { acknowledged: true } : {}),
          ...(body.coWriter === true && !body.streams && body.reportsStart === true ? { reportsStart: true } : {}),
          ...(body.acknowledged === true && typeof body.initialInput === "string" ? { initialInput: body.initialInput } : {}),
        }, TICKET_TTL_MS, MAX_CONNECTIONS);
        return issued ? Response.json({ ok: true }) : Response.json({ error: "Too many pending page connections" }, { status: 503 });
      }
      if (url.pathname === "/internal/edit") {
        const body = await request.json() as {
          spaceId: string; pageId: string; principal: PageSessionPrincipal; baseRevision: number;
          body: string; conversationIds: string[]; removePrograms?: string[]; cursorAnchor?: PageEditCursorAnchor | null;
        };
        await this.bindAndSaveIdentity(body.spaceId, body.pageId);
        await this.ready(body.principal);
        try {
          const result = await this.session.submitEdit(body.principal, body);
          await this.settle();
          await waitWithTimeout(Promise.all([this.programsSyncing, this.factsSyncing]), PROGRAMS_ANSWER_MS);
          if (this.programsProblem && Array.isArray(result.scheduleProblems)) {
            result.scheduleProblems.push({
              source: "```norn run",
              problem: `The page's programs could not be brought up to date just now (${this.programsProblem}). `
                + "xMatrix tries again by itself; check with xmatrix page read.",
            });
          } else if (this.programsFound?.key === this.programsSynced && Array.isArray(result.scheduleProblems)) {
            result.scheduleProblems.push(...this.programsFound.problems);
          }
          this.later(this.summaryDue());
          return Response.json(result);
        } catch (error) {
          if (error instanceof PageSessionConflict) {
            return Response.json(
              { error: error.message, code: "page_revision_conflict", detail: { headRevision: error.headRevision, body: error.body } },
              { status: 409 },
            );
          }
          if (error instanceof PageSessionProgramGuardError) {
            return Response.json({ error: error.message, code: "page_program_edit_blocked", detail: { violations: error.violations } }, { status: 422 });
          }
          if (error instanceof PageSessionBloatGrowthError) {
            return Response.json({ error: error.message, code: error.code, detail: error.detail }, { status: 422 });
          }
          throw error;
        }
      }
      if (url.pathname === "/internal/seed") {
        const body = await request.json() as { spaceId: string; pageId: string; principal: PageSessionPrincipal; document: string };
        await this.bindAndSaveIdentity(body.spaceId, body.pageId);
        await this.ready();
        if (this.session.loaded || await this.ctx.storage.get("state")) return Response.json({ seeded: false });
        await this.session.ensureLoaded(body.principal, null, base64UrlDecodeBytes(body.document));
        return Response.json({ seeded: true });
      }
      if (url.pathname === "/internal/summary-ended") {
        const body = await request.json() as { spaceId: string; pageId: string; requestId: string };
        this.bind(body.spaceId, body.pageId);
        await this.summaryStarting;
        const running = await this.ctx.storage.get<SummaryExecution>("summary");
        if (running?.requestId === body.requestId) await this.ctx.storage.put("summary", { ...running, ended: true });
        this.later(this.summaryDue());
        return Response.json({ ok: true });
      }
      if (url.pathname === "/internal/view") {
        const body = await request.json() as {
          principal: PageSessionPrincipal; blockId: string; activity?: "viewing" | "editing" | "writing"; commentId?: string;
        };
        await this.ready();
        if (this.ctx.getWebSockets().length && this.session.loaded) {
          this.session.agentViewing(body.principal, body.blockId, {
            ...(body.activity ? { activity: body.activity } : {}),
            ...(body.commentId ? { commentId: body.commentId } : {}),
          });
        }
        return Response.json({ ok: true });
      }
      if (url.pathname === "/internal/reload") {
        const body = await request.json() as {
          principal: PageSessionPrincipal; agentSuggestOnly?: boolean; redact?: { needle: string; replacement: string }; replace?: boolean;
        };
        if (!this.session.loaded && !(await this.ctx.storage.get("state"))) return Response.json({ ok: true });
        await this.ready(body.principal);
        if (typeof body.agentSuggestOnly === "boolean") await this.session.setAgentSuggestOnly(body.agentSuggestOnly);
        else await this.session.reload(body.principal, { ...(body.redact ? { redact: body.redact } : {}), ...(body.replace ? { replace: true } : {}) });
        return Response.json({ ok: true });
      }
      if (url.pathname === "/internal/co-write-undo") {
        const body = await request.json() as { spaceId: string; pageId: string; principal: PageSessionPrincipal; conversationId: string };
        this.bind(body.spaceId, body.pageId);
        if (!this.ctx.getWebSockets().length) return Response.json({ outcome: "nothing" });
        await this.ready(body.principal);
        const outcome = this.session.loaded ? this.session.undoCoWriting(body.conversationId, body.principal.label) : "nothing";
        await this.armPendingCommitAlarm();
        return Response.json({ outcome });
      }
      if (url.pathname === "/internal/revalidate") {
        await this.revalidateOpenSockets();
        return Response.json({ ok: true });
      }
      if (url.pathname === "/internal/remove") {
        const body = await request.json() as { spaceId: string; pageId: string; principal: PageSessionPrincipal };
        this.bind(body.spaceId, body.pageId);
        return Response.json(await this.remove(body.principal));
      }
      if (url.pathname === "/internal/purge") {
        this.tickets.clear();
        this.channelBlockHost = null;
        this.channelDocumentHost = null;
        this.rehydrated = null;
        this.persistedChunks = { doc: { count: 0 }, base: { count: 0 }, manifest: { count: 0 } };
        for (const socket of this.ctx.getWebSockets()) {
          try { socket.close(4004, "Removed"); } catch { /* already closed */ }
        }
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
        return Response.json({ purged: true });
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    } catch (error) {
      if (error instanceof ControlError) return postgresControlErrorResponse(error);
      const transient = transientFailure(error, () => ({ operation: "PageSession.fetch" }));
      if (transient) return failureResponse(transient);
      captureServerErrorDiagnostic("page.session.fetch", error, { pageId: this.pageId ?? undefined });
      const reason = error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 300) : "unknown error";
      return Response.json({ error: `Page session failed (${reason})`, code: "page_session_failed" }, { status: 500 });
    }
  }

  private async accept(request: Request): Promise<Response> {
    const validated = validateDoTicketUpgrade(request, this.ctx, this.tickets, {
      header: "x-xmatrix-page-ticket",
      invalidMessage: "Invalid page session ticket",
      maxConnections: MAX_CONNECTIONS,
      fullMessage: "Page session is full",
    });
    if (!validated.ok) return validated.response;
    const { ticket } = validated;
    await this.ready(ticket.principal);
    const attachment: Attachment = {
      connectionId: crypto.randomUUID(), spaceId: ticket.spaceId, pageId: ticket.pageId,
      principal: ticket.principal, canEdit: ticket.canEdit,
      ...(ticket.coWriter ? { coWriter: true } : {}), ...(ticket.streams ? { streams: true } : {}),
      ...(ticket.acknowledged ? { acknowledged: true } : {}), ...(ticket.reportsStart ? { reportsStart: true } : {}),
    };
    return upgradeDoWebSocket(request, this.ctx, attachment, async () => {
      if (attachment.coWriter && attachment.principal.conversationId) this.waking.delete(attachment.principal.conversationId);
      this.session.connect({
        id: attachment.connectionId, principal: attachment.principal, canEdit: attachment.canEdit,
        coWriter: attachment.coWriter === true, streams: attachment.streams === true,
        acknowledged: attachment.acknowledged === true, reportsStart: attachment.reportsStart === true,
        initialInput: ticket.initialInput,
      });
      await this.scheduleAlarm(REVALIDATE_MS);
    });
  }

  private async onSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (isChannelBlockSocket(socket)) return this.getChannelBlockHost().onSocketMessage(socket, message);
    if (isChannelDocumentSocket(socket)) return this.getChannelDocumentHost().onSocketMessage(socket, message);
    const attachment = socket.deserializeAttachment() as Attachment | null;
    if (!attachment || typeof message === "string") return;
    await this.ready();
    try {
      this.session.receive(attachment.connectionId, new Uint8Array(message));
    } catch {
      socket.close(1003, "Invalid page session frame");
      return;
    }
    this.later(this.session.flushPersist().catch((error: unknown) => {
      captureServerErrorDiagnostic("page.session.persist", error, { pageId: this.pageId ?? undefined });
    }));
    await this.armPendingCommitAlarm();
  }

  private async onSocketClose(socket: WebSocket): Promise<void> {
    if (isChannelBlockSocket(socket)) return this.getChannelBlockHost().onSocketClose(socket);
    if (isChannelDocumentSocket(socket)) return this.getChannelDocumentHost().onSocketClose(socket);
    const attachment = socket.deserializeAttachment() as Attachment | null;
    await this.ready();
    if (attachment) this.session.disconnect(attachment.connectionId);
    if (typeof this.session.flushPersist === "function") {
      await this.session.flushPersist().catch((error: unknown) => {
        captureServerErrorDiagnostic("page.session.persist", error, { pageId: this.pageId ?? undefined });
      });
    }
    await this.settle();
    this.later(this.summaryDue(socket));
  }

  private factsChanged(principal: PageSessionPrincipal): void {
    const editorConversationId = principal.kind === "agent" ? principal.conversationId : undefined;
    this.factsSyncing = this.factsSyncing.then(() =>
      syncPageFacts(this.env, {
        spaceId: this.need("space"), pageId: this.need("page"),
        ...(editorConversationId ? { editorConversationId } : {}),
      }).catch((error: unknown) => {
        captureServerErrorDiagnostic("page.facts.sync", error, { pageId: this.pageId ?? undefined });
      }));
    this.later(this.factsSyncing);
  }

  private programsChanged(principal: PageSessionPrincipal, body: string): void {
    const key = pageProgramsKey(body);
    if (key === this.programsSynced) return;
    const userId = principal.kind === "agent" ? principal.ownerUserId ?? "" : principal.id;
    if (!userId) return;
    this.programsSynced = key;
    this.programsSyncing = this.programsSyncing.then(() => this.syncPrograms(userId, 0));
    this.later(this.programsSyncing);
  }

  private async syncPrograms(userId: string, attempt: number): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const key = this.programsSynced;
    try {
      await this.ctx.storage.put("programsDue", { userId, attempt } satisfies ProgramsDue);
      await this.scheduleAlarm(PROGRAMS_SYNC_MS + PROGRAMS_RETRY_MS);
      const problems = await Promise.race([
        syncPagePrograms(this.env, { spaceId: this.need("space"), pageId: this.need("page"), userId }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("The sync did not finish in time")), PROGRAMS_SYNC_MS);
        }),
      ]);
      await this.ctx.storage.delete("programsDue");
      this.programsProblem = null;
      this.programsFound = key === null ? null : { key, problems };
    } catch (error) {
      this.programsSynced = null;
      this.programsProblem = error instanceof Error ? error.message : String(error);
      captureServerErrorDiagnostic("page.programs.sync", error, { pageId: this.pageId ?? undefined, attempt });
      await this.scheduleAlarm(Math.min(PROGRAMS_RETRY_MS * 2 ** Math.min(attempt, 6), 15 * 60_000)).catch(() => undefined);
    } finally {
      clearTimeout(timer);
    }
  }

  private async programsOwed(): Promise<void> {
    const due = await this.ctx.storage.get<ProgramsDue>("programsDue");
    if (!due) return;
    this.programsSyncing = this.programsSyncing.then(async () => {
      if (await this.ctx.storage.get<ProgramsDue>("programsDue")) await this.syncPrograms(due.userId, due.attempt + 1);
    });
    await this.programsSyncing;
  }

  private later(task: Promise<unknown>): void {
    scheduleDoBackground(this.ctx, task);
  }

  private summaryDue(leaving?: WebSocket): Promise<void> {
    if (this.summaryStarting) return this.summaryStarting.then(() => this.summaryDue(leaving));
    this.summaryStarting = this.startSummaryDue(leaving).finally(() => { this.summaryStarting = null; });
    return this.summaryStarting;
  }

  private async startSummaryDue(leaving?: WebSocket): Promise<void> {
    try {
      if (!this.spaceId || !this.pageId || this.people(leaving)) return;
      const last = await this.ctx.storage.get<SummaryExecution>("summary");
      if (last && !last.ended && Date.now() - last.startedAt < SUMMARY_EXECUTION_MS) return;
      const started = await startPageSummary(this.env, {
        spaceId: this.spaceId, pageId: this.pageId, ...(last ? { triedRevision: last.revision } : {}),
      });
      if (started.started) {
        await this.ctx.storage.put("summary", {
          requestId: started.requestId, revision: started.revision, startedAt: Date.now(),
        } satisfies SummaryExecution);
      }
    } catch (error) {
      captureServerErrorDiagnostic("page.summary.start", error, { pageId: this.pageId ?? undefined });
    }
  }

  private people(leaving?: WebSocket): boolean {
    return this.ctx.getWebSockets().some((socket) => {
      const att = socket.deserializeAttachment() as Attachment | null;
      return socket !== leaving && att !== null && isPerson(att);
    });
  }

  private onPeopleTyped(): void {
    this.wakeAgain = true;
    if (this.wakeRunning) return;
    this.wakeRunning = true;
    this.later(this.drainWake());
  }

  private async drainWake(): Promise<void> {
    try {
      while (this.wakeAgain) {
        this.wakeAgain = false;
        await this.wakeMissing();
      }
    } finally {
      this.wakeRunning = false;
      if (this.wakeAgain) this.onPeopleTyped();
    }
  }

  private connectedCoWriters(): Set<string> {
    const present = new Set<string>();
    for (const socket of this.ctx.getWebSockets()) {
      const att = socket.deserializeAttachment() as Attachment | null;
      const conversationId = att?.coWriter ? att.principal.conversationId : undefined;
      if (conversationId) present.add(conversationId);
    }
    return present;
  }

  private async wakeMissing(): Promise<void> {
    if (!this.spaceId || !this.pageId) return;
    const present = this.connectedCoWriters();
    for (const id of present) this.waking.delete(id);
    let due: Array<{ conversationId: string; startedByUserId: string; ended: boolean }>;
    try {
      due = await pages(this.env).coWritersToWake({ requestId: crypto.randomUUID(), spaceId: this.spaceId, pageId: this.pageId });
    } catch (error) {
      captureServerErrorDiagnostic("page.co_writers.list", error, { pageId: this.pageId ?? undefined });
      return;
    }
    for (const co of due) {
      if (present.has(co.conversationId) || this.waking.has(co.conversationId)) continue;
      this.waking.add(co.conversationId);
      try {
        if (co.ended) {
          await pages(this.env).reopenCoWriting({
            requestId: crypto.randomUUID(), spaceId: this.spaceId, pageId: this.pageId, conversationId: co.conversationId,
          });
        }
        await tellPageCoWriter(this.env, {
          spaceId: this.spaceId, pageId: this.pageId, conversationId: co.conversationId, userId: co.startedByUserId, active: true,
        });
      } catch (error) {
        this.waking.delete(co.conversationId);
        captureServerErrorDiagnostic("page.co_writers.wake", error, { pageId: this.pageId ?? undefined, conversationId: co.conversationId });
        continue;
      }
      if (this.connectedCoWriters().has(co.conversationId)) this.waking.delete(co.conversationId);
    }
  }

  private async settle(options?: { skipCommit?: boolean; retryTransient?: boolean }): Promise<void> {
    if (this.ctx.getWebSockets().length) return;
    const retryTransient = options?.skipCommit ? (options.retryTransient ?? false) : await this.commitPending();
    await this.ctx.storage.delete("peopleLeft");
    if (this.session.hasPendingEdits && retryTransient) {
      const retries = (await this.ctx.storage.get<number>(PAGE_COMMIT_RETRY_KEY)) ?? 0;
      if (retries < PAGE_COMMIT_RETRY_MAX_ATTEMPTS) {
        await this.ctx.storage.put(PAGE_COMMIT_RETRY_KEY, retries + 1);
        await this.scheduleAlarm(PAGE_COMMIT_RETRY_BASE_MS * (2 ** retries));
        return;
      }
    }
    await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
    if (!(await this.ctx.storage.get("programsDue"))) await this.ctx.storage.deleteAlarm();
  }

  private async commitPending(): Promise<boolean> {
    let transient = false;
    try {
      await this.session.commit();
      await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
    } catch (error) {
      const permanentRefusal = error instanceof PageControlError && error.status < 500 && error.status !== 408 && error.status !== 429;
      if (!permanentRefusal) {
        transient = true;
        captureServerErrorDiagnostic("page.session.commit", error, { pageId: this.pageId ?? undefined });
      }
    }
    await Promise.all([this.programsSyncing, this.factsSyncing]);
    return transient;
  }

  private async remove(principal: PageSessionPrincipal): Promise<{ removed: boolean }> {
    await this.ctx.storage.put({ identity: { spaceId: this.need("space"), pageId: this.need("page") }, removing: { principal } });
    await this.ctx.storage.setAlarm(Date.now() + REVALIDATE_MS);
    return this.session.end(async () => {
      const repository = pages(this.env);
      const identity = { requestId: crypto.randomUUID(), spaceId: this.need("space"), pageId: this.need("page") };
      try {
        if (await repository.exists(identity)) {
          const removed = await repository.remove({ ...identity, principal: pagePrincipalFromSession(principal) });
          for (const channelId of removed.programChannels ?? []) await wakeAgentLaunchCoordinator(this.env, channelId, ["norn"]);
          await syncPageFacts(this.env, { spaceId: identity.spaceId, pageId: identity.pageId, deleted: true }).catch(() => undefined);
        }
      } catch (error) {
        await this.ctx.storage.delete("removing");
        throw error;
      }
      for (const socket of this.ctx.getWebSockets()) socket.close(4004, "Page removed");
      await this.ctx.storage.deleteAll();
      return { removed: true };
    });
  }

  private async onAlarm(): Promise<void> {
    if (this.ctx.getWebSockets().some(isChannelDocumentSocket)) {
      await this.getChannelDocumentHost().revalidate();
      if (this.ctx.getWebSockets().some(isChannelDocumentSocket)) await this.scheduleAlarm(REVALIDATE_MS);
      return;
    }
    if (await this.getChannelBlockHost().isChannelBlockAlarm()) {
      await this.getChannelBlockHost().onAlarm();
      return;
    }
    const removing = await this.ctx.storage.get<{ principal: PageSessionPrincipal }>("removing");
    if (removing) {
      const identity = await this.ctx.storage.get<{ spaceId: string; pageId: string }>("identity");
      if (identity) this.bind(identity.spaceId, identity.pageId);
      await this.remove(removing.principal).catch(() => undefined);
      return;
    }
    await this.ready();
    const commitRetryTransient = await this.commitPending();
    await this.programsOwed();
    await this.ctx.storage.delete("peopleLeft");
    await this.revalidateOpenSockets();
    if (this.ctx.getWebSockets().length) await this.scheduleAlarm(REVALIDATE_MS);
    else await this.settle({ skipCommit: true, retryTransient: commitRetryTransient });
  }

  private async revalidateOpenSockets(): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) return;
    const repository = pages(this.env);
    const verdicts = new Map<string, { canRead: boolean; canEdit: boolean }>();
    for (const socket of sockets) {
      const att = socket.deserializeAttachment() as Attachment | null;
      if (!att) continue;
      const key = `${att.principal.kind}:${att.principal.id}:${att.principal.runProof?.runId ?? ""}`;
      if (!verdicts.has(key)) {
        try {
          const { canEdit } = await repository.access({
            requestId: crypto.randomUUID(), spaceId: att.spaceId, pageId: att.pageId,
            principal: pagePrincipalFromSession(att.principal),
          });
          verdicts.set(key, { canRead: true, canEdit });
        } catch (error) {
          if (!(error instanceof PageControlError) || error.status >= 500) continue;
          verdicts.set(key, { canRead: false, canEdit: false });
        }
      }
      const verdict = verdicts.get(key);
      if (!verdict) continue;
      if (!verdict.canRead) {
        try { socket.send(encodeNotice({ type: "access", canRead: false })); } catch { /* closed */ }
        socket.close(4003, "Page access revoked");
        this.session.disconnect(att.connectionId);
        continue;
      }
      if (verdict.canEdit !== att.canEdit) {
        socket.serializeAttachment({ ...att, canEdit: verdict.canEdit });
        this.session.setCanEdit(att.connectionId, verdict.canEdit);
      }
    }
  }
}
