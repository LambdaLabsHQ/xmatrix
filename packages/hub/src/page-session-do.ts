import { DurableObject } from "cloudflare:workers";
import { ControlError, PageControlError, PostgresPageRepository, type PagePrincipal } from "@xmatrix/db";
import {
  pagePrincipalFromSessionJson, pageSessionBuildAttachmentJson, pageSessionBuildTicketPayloadJson,
  pageSessionClassifyCommitError, pageSessionPlanBlockViewDeliveryJson, pageSessionPlanChunkCleanupJson,
  pageSessionPlanCommitPostJson, pageSessionPlanDirtyShardJson, pageSessionPlanEditScheduleNoteJson,
  pageSessionPlanRehydrateLoaderJson, pageSessionPlanRevalidateActionsJson, pageSessionPlanRevalidateKeysJson,
  pageSessionPlanSettleJson, pageSessionPlanSummaryDueJson, pageSessionPlanWakeMissingJson,
  pageSessionProgramsRetryDelayMs, pageSessionRouteRequest, pageSessionValidateBlockShardSyncJson,
} from "#mbt/runtime_and_do_core";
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
  BLOCK_SHARD_STORAGE_PREFIX, concatByteChunks, DOC_UPDATE_CHUNK_STORAGE_PREFIX,
  MAX_INLINE_BLOCK_SHARD_BYTES, splitBytesIntoChunks, type PersistedBlockShard,
} from "./page-block-shards";
import { base64UrlDecodeBytes } from "./relay-v2-primitives";
import { pageCoWriteDataPoint } from "./page-co-write-diagnostics";
import { tellPageCoWriter } from "./page-co-write-instruction";
import { runAsDeliveryInvocation } from "./runtime-transport/runtime-principal-delivery";
import { parsePageOutputWrite } from "./page-output-receipts";
import { PAGE_SESSION_SUBPROTOCOL_PREFIX, parseUnifiedBlockDiffFrame, type PageEditCursorAnchor, type PageScheduleProblem } from "@xmatrix/protocol";
import { fanoutEditedPageBlocks } from "./block-placement-fanout";
import { deliverPageEditToLinkedAgents } from "./page-change-delivery";
import { syncPageFacts } from "./norn-facts";
import { loadSpaceLibraryCatalog, pageProgramsKey, runningPageNornPrograms, syncPagePrograms } from "./norn-page-programs";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import {
  consumeDoTicket, decodeLengthPrefixedBytes, deleteByteChunks, DO_STORAGE_BATCH_LIMIT,
  encodeLengthPrefixedBytes, issueDoTicket, loadByteChunks, writeByteChunks,
} from "./do-chunked-storage";
import { ChannelBlockDoHost, isChannelBlockSocket } from "./channel-block-do-host";
import { ChannelDocumentDoHost, isChannelDocumentSocket } from "./channel-document-do-host";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { notifyWorkspaceResource } from "./workspace-resource-notification";
import { shieldJson, unshieldValue } from "./mbt-json";

export { PAGE_SESSION_SUBPROTOCOL_PREFIX };
export { pageSessionId } from "./page-session-id";
export const PAGE_SESSION_HEARTBEAT_PING = "ping";
const PAGE_SESSION_HEARTBEAT_PONG = "pong";
const TICKET_TTL_MS = 60_000;
const COMMIT_IDLE_MS = 800;
const REVALIDATE_MS = 60_000;
const PAGE_COMMIT_RETRY_KEY = "commitRetryCount";
const PROGRAMS_SYNC_MS = 45_000;
const PROGRAMS_RETRY_MS = 30_000;
const PROGRAMS_ANSWER_MS = 20_000;
const MAX_CONNECTIONS = 64;

interface ProgramsDue { userId: string; attempt: number }
type StoredBlockShardRecord = PersistedBlockShard & { chunkGen?: string; chunkCount?: number };
type SummaryExecution = { requestId: string; revision: number; startedAt: number; ended?: true };
interface Attachment {
  connectionId: string; spaceId: string; pageId: string; principal: PageSessionPrincipal; canEdit: boolean;
  coWriter?: boolean; streams?: boolean; acknowledged?: boolean; reportsStart?: boolean;
}
interface Ticket extends Omit<Attachment, "connectionId"> { expiresAt: number; initialInput?: string }

async function readStoredBlockShardRecords(storage: DurableObjectStorage, blockIds: readonly string[]): Promise<Map<string, StoredBlockShardRecord>> {
  const records = new Map<string, StoredBlockShardRecord>();
  for (let i = 0; i < blockIds.length; i += DO_STORAGE_BATCH_LIMIT) {
    const slice = blockIds.slice(i, i + DO_STORAGE_BATCH_LIMIT);
    const loaded = await storage.get<StoredBlockShardRecord>(slice.map((id) => `${BLOCK_SHARD_STORAGE_PREFIX}${id}`));
    for (const id of slice) {
      const record = loaded.get(`${BLOCK_SHARD_STORAGE_PREFIX}${id}`);
      if (record) records.set(id, record);
    }
  }
  return records;
}

async function writeDirtyBlockShards(storage: DurableObjectStorage, dirtyShards: readonly PersistedBlockShard[]): Promise<Array<{ prefix: string; count: number; gen: string }>> {
  if (dirtyShards.length === 0) return [];
  const staleChunks: Array<{ prefix: string; count: number; gen: string }> = [];
  const existing = await readStoredBlockShardRecords(storage, dirtyShards.map((s) => s.blockId));
  const recordsToPut: Array<[string, StoredBlockShardRecord]> = [];
  const encoder = new TextEncoder();
  for (const shard of dirtyShards) {
    const key = `${BLOCK_SHARD_STORAGE_PREFIX}${shard.blockId}`;
    const prev = existing.get(shard.blockId);
    const chunkGen = crypto.randomUUID();
    const plan = JSON.parse(pageSessionPlanDirtyShardJson(
      shard.blockId, encoder.encode(shard.baseBody).byteLength, shard.update.byteLength,
      MAX_INLINE_BLOCK_SHARD_BYTES, Boolean(prev?.chunkGen), prev?.chunkGen ?? "", prev?.chunkCount ?? 0, chunkGen,
    )) as { chunk: boolean; deleteStale: boolean; staleGen?: string; staleCount?: number };
    const chunkPrefix = `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${shard.blockId}:`;
    if (plan.chunk) {
      const chunks = splitBytesIntoChunks(encodeLengthPrefixedBytes(shard.baseBody, shard.update));
      await writeByteChunks(storage, chunkPrefix, chunks, chunkGen);
      recordsToPut.push([key, { ...shard, baseBody: "", update: new Uint8Array(0), chunkGen, chunkCount: chunks.length }]);
    } else recordsToPut.push([key, shard]);
    if (plan.deleteStale && plan.staleGen && plan.staleCount) staleChunks.push({ prefix: chunkPrefix, count: plan.staleCount, gen: plan.staleGen });
  }
  for (let i = 0; i < recordsToPut.length; i += DO_STORAGE_BATCH_LIMIT) {
    await storage.put(Object.fromEntries(recordsToPut.slice(i, i + DO_STORAGE_BATCH_LIMIT)));
  }
  return staleChunks;
}

async function deleteRemovedBlockShards(storage: DurableObjectStorage, removedBlockIds: readonly string[]): Promise<void> {
  if (removedBlockIds.length === 0) return;
  for (const [id, record] of await readStoredBlockShardRecords(storage, removedBlockIds)) {
    if (record.chunkGen && record.chunkCount) await deleteByteChunks(storage, `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${id}:`, record.chunkCount, record.chunkGen);
  }
  for (let i = 0; i < removedBlockIds.length; i += DO_STORAGE_BATCH_LIMIT) {
    await storage.delete(removedBlockIds.slice(i, i + DO_STORAGE_BATCH_LIMIT).map((id) => `${BLOCK_SHARD_STORAGE_PREFIX}${id}`));
  }
}

async function loadBlockShardsFromStorage(storage: DurableObjectStorage, blockIds: readonly string[]): Promise<Map<string, PersistedBlockShard>> {
  const out = new Map<string, PersistedBlockShard>();
  for (const [id, record] of await readStoredBlockShardRecords(storage, blockIds)) {
    if (record.chunkGen && (record.chunkCount ?? 0) > 0) {
      const chunks = await loadByteChunks(storage, `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${id}:`, record.chunkCount!, record.chunkGen);
      const decoded = chunks ? decodeLengthPrefixedBytes(concatByteChunks(chunks)) : null;
      if (!decoded) continue;
      const { chunkGen: _g, chunkCount: _c, ...rest } = record;
      out.set(id, { ...rest, baseBody: decoded.headText, update: decoded.tailBytes });
    } else out.set(id, record);
  }
  return out;
}

export function pagePrincipalFromSession(principal: PageSessionPrincipal): PagePrincipal {
  const { json, shielded } = shieldJson(principal);
  return unshieldValue(JSON.parse(pagePrincipalFromSessionJson(json)) as PagePrincipal, shielded);
}

export function deliverPageSessionBlockViewFrame(
  sockets: Iterable<{ deserializeAttachment(): unknown; send(data: Uint8Array): void }>,
  body: { frame?: unknown; allowedUserIds?: unknown } | null,
): { ok: true; delivered: number } | { ok: false } {
  const frame = parseUnifiedBlockDiffFrame(body?.frame);
  const socketList = [...sockets];
  const plan = JSON.parse(pageSessionPlanBlockViewDeliveryJson(
    Boolean(frame), frame?.type ?? "", shieldJson(body?.allowedUserIds ?? []).json,
    shieldJson(socketList.map((s) => s.deserializeAttachment())).json,
  )) as { ok: boolean; targetIndices: number[] };
  if (!plan.ok || !frame) return { ok: false };
  const encoded = encodeNotice({ type: frame.type as "block_updated" | "block_placement_changed", frame });
  let delivered = 0;
  for (const idx of plan.targetIndices) { try { socketList[idx]?.send(encoded); delivered += 1; } catch { /* closed */ } }
  return { ok: true, delivered };
}

function pages(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-page-session", connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
    statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }), pageRepositoryOptions(env));
}

export class RelayPageSession extends DurableObject<Env> {
  private readonly session: PageSession;
  private channelBlockHost: ChannelBlockDoHost | null = null;
  private channelDocumentHost: ChannelDocumentDoHost | null = null;
  private readonly tickets = new Map<string, Ticket>();
  private spaceId: string | null = null;
  private pageId: string | null = null;
  private rehydrated: Promise<void> | null = null;
  private chunkMeta: { doc: [number, string | undefined]; base: [number, string | undefined]; manifest: [number, string | undefined] } = {
    doc: [0, undefined], base: [0, undefined], manifest: [0, undefined],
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

  private getChannelBlockHost(): ChannelBlockDoHost { return (this.channelBlockHost ??= new ChannelBlockDoHost(this.ctx, this.env)); }
  private getChannelDocumentHost(): ChannelDocumentDoHost { return (this.channelDocumentHost ??= new ChannelDocumentDoHost(this.ctx, this.env)); }

  private newSession(): PageSession {
    const ports: PageSessionPorts = {
      observeCoWriting: (principal, event) => {
        const sink = this.env.DIAGNOSTICS_AE;
        if (sink) this.later(pageCoWriteDataPoint(principal, this.need("page"), event, this.env.DIAGNOSTICS_HASH_SECRET || this.env.BETTER_AUTH_SECRET).then((pt) => sink.writeDataPoint(pt)).catch(() => undefined));
      },
      loadHead: async (principal) => {
        const { page, storageMode, blocks, crdtState } = await pages(this.env).read({
          loadDocument: true, requestId: crypto.randomUUID(), spaceId: this.need("space"), pageId: this.need("page"), principal: pagePrincipalFromSession(principal),
        });
        return { revision: page.headRevision, body: page.body, agentSuggestOnly: page.agentSuggestOnly, storageMode, ...(crdtState ? { crdtState } : {}), ...(blocks ? { blocks } : {}) };
      },
      loadHeadMeta: async (principal) => {
        const access = await pages(this.env).access({ requestId: crypto.randomUUID(), spaceId: this.need("space"), pageId: this.need("page"), principal: pagePrincipalFromSession(principal) });
        return { revision: access.headRevision, agentSuggestOnly: access.agentSuggestOnly };
      },
      loadRevision: async (principal, revision) => (await pages(this.env).read({ requestId: crypto.randomUUID(), spaceId: this.need("space"), pageId: this.need("page"), principal: pagePrincipalFromSession(principal), revision })).page.body,
      commit: async (principal, input) => {
        try {
          const { previousBody, fromLiveSocket, ...editInput } = input;
          const result = await pages(this.env).edit({ requestId: crypto.randomUUID(), spaceId: this.need("space"), pageId: this.need("page"), principal: pagePrincipalFromSession(principal), ...editInput });
          const post = JSON.parse(pageSessionPlanCommitPostJson(
            result.revision.kind, Boolean(input.factsChanged), result.reanchoredCommentCount ?? 0,
            result.editedBlocks?.length ?? 0, principal.kind, Boolean(principal.system),
            typeof previousBody === "string", fromLiveSocket === true, editInput.conversationIds.length,
          )) as { syncPrograms: boolean; syncFacts: boolean; notifyComments: boolean; fanoutBlocks: boolean; deliverAgents: boolean; awaitAgents: boolean };
          if (post.syncPrograms) this.programsChanged(principal, input.body);
          if (post.syncFacts) this.factsChanged(principal);
          if (post.notifyComments) this.later(notifyWorkspaceResource(this.env, { spaceId: this.need("space"), resource: "page_comments" }).catch(() => undefined));
          if (post.fanoutBlocks) this.later(fanoutEditedPageBlocks(this.env, { spaceId: this.need("space"), editedBlocks: result.editedBlocks!, updatedAt: result.revision.createdAt }));
          if (post.deliverAgents) {
            const p = deliverPageEditToLinkedAgents(this.env, {
              spaceId: this.need("space"), pageId: this.need("page"), pageTitle: result.page.title,
              restricted: result.page.effectivelyRestricted ?? result.page.accessMode === "restricted",
              revision: result.revision.revision, previousBody: previousBody!, nextBody: input.body, principal,
              sourceConversationIds: editInput.conversationIds, fromLiveSocket: fromLiveSocket === true,
              connectedCoWriterConversationIds: [...this.connectedCoWriters()], updatedAt: result.revision.createdAt,
            }).catch((error: unknown) => { console.warn("Page edit delivery to linked agents failed", { pageId: this.need("page"), error: error instanceof Error ? error.message : String(error) }); });
            if (post.awaitAgents) await p; else this.later(p);
          }
          return {
            revision: result.revision.revision, kind: result.revision.kind, headRevision: result.page.headRevision,
            agentSuggestOnly: result.page.agentSuggestOnly, ...(result.storageMode ? { storageMode: result.storageMode } : {}),
            ...(result.activeBlocks ? { activeBlocks: result.activeBlocks } : {}),
          };
        } catch (error) {
          const isPageErr = error instanceof PageControlError;
          const kind = pageSessionClassifyCommitError(isPageErr, isPageErr ? error.status : 500, isPageErr ? error.code : "");
          if (kind === "conflict" && isPageErr) throw new PageSessionConflict(Number(error.detail?.headRevision ?? 0), String(error.detail?.body ?? ""));
          if (kind === "broadcast_refusal" && isPageErr) ports.broadcast(encodeNotice({ type: "error", code: error.code }));
          throw error;
        }
      },
      blockShardsEnabled: () => Boolean(this.spaceId && isPageSessionBlockShardsEnabled(this.env, this.spaceId)),
      loadShards: (blockIds) => loadBlockShardsFromStorage(this.ctx.storage, blockIds),
      loadDocChunks: (count, gen) => loadByteChunks(this.ctx.storage, DOC_UPDATE_CHUNK_STORAGE_PREFIX, count, gen),
      loadBaseBodyChunks: (count, gen) => loadByteChunks(this.ctx.storage, BASE_BODY_CHUNK_STORAGE_PREFIX, count, gen),
      loadBlockManifestChunks: (count, gen) => loadByteChunks(this.ctx.storage, BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX, count, gen),
      persist: async (state, shardDelta, docChunks, baseBodyChunks, blockManifestChunks) => {
        const nextDoc = docChunks?.length ?? 0, nextBase = baseBodyChunks?.length ?? 0, nextMan = blockManifestChunks?.length ?? 0;
        if (docChunks && nextDoc > 0) await writeByteChunks(this.ctx.storage, DOC_UPDATE_CHUNK_STORAGE_PREFIX, docChunks, state.docChunkGen);
        if (baseBodyChunks && nextBase > 0) await writeByteChunks(this.ctx.storage, BASE_BODY_CHUNK_STORAGE_PREFIX, baseBodyChunks, state.baseBodyChunkGen);
        if (blockManifestChunks && nextMan > 0) await writeByteChunks(this.ctx.storage, BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX, blockManifestChunks, state.blockManifestChunkGen);
        const staleShardChunks = shardDelta ? await writeDirtyBlockShards(this.ctx.storage, shardDelta.dirtyShards) : [];
        await this.ctx.storage.put("state", state);
        if (shardDelta?.removedBlockIds.length) await deleteRemovedBlockShards(this.ctx.storage, shardDelta.removedBlockIds);
        for (const stale of staleShardChunks) await deleteByteChunks(this.ctx.storage, stale.prefix, stale.count, stale.gen);
        const [pDoc, pBase, pMan] = [this.chunkMeta.doc, this.chunkMeta.base, this.chunkMeta.manifest];
        const cleanup = JSON.parse(pageSessionPlanChunkCleanupJson(
          pDoc[0], Boolean(pDoc[1]), pDoc[1] ?? "", nextDoc, Boolean(state.docChunkGen), state.docChunkGen ?? "",
          pBase[0], Boolean(pBase[1]), pBase[1] ?? "", nextBase, Boolean(state.baseBodyChunkGen), state.baseBodyChunkGen ?? "",
          pMan[0], Boolean(pMan[1]), pMan[1] ?? "", nextMan, Boolean(state.blockManifestChunkGen), state.blockManifestChunkGen ?? "",
        )) as { docDeleteFrom: number; baseDeleteFrom: number; manifestDeleteFrom: number };
        await deleteByteChunks(this.ctx.storage, DOC_UPDATE_CHUNK_STORAGE_PREFIX, pDoc[0], pDoc[1], cleanup.docDeleteFrom);
        await deleteByteChunks(this.ctx.storage, BASE_BODY_CHUNK_STORAGE_PREFIX, pBase[0], pBase[1], cleanup.baseDeleteFrom);
        await deleteByteChunks(this.ctx.storage, BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX, pMan[0], pMan[1], cleanup.manifestDeleteFrom);
        this.chunkMeta = { doc: [nextDoc, state.docChunkGen], base: [nextBase, state.baseBodyChunkGen], manifest: [nextMan, state.blockManifestChunkGen] };
      },
      send: (connectionId, data) => this.forEachConnection(connectionId, (s) => { try { s.send(data); } catch { /* closed */ } }),
      broadcast: (data, except) => {
        for (const s of this.ctx.getWebSockets()) {
          const att = s.deserializeAttachment() as Attachment | null;
          if (att?.connectionId !== except && !att?.coWriter) { try { s.send(data); } catch { /* closed */ } }
        }
      },
      closeConnection: (connectionId, code, reason) => this.forEachConnection(connectionId, (s) => { try { s.close(code, reason); } catch { /* closed */ } }),
      wakeCoWriters: () => this.onPeopleTyped(),
      spaceLibraries: (principal, overrideBody) => loadSpaceLibraryCatalog(this.env, { spaceId: this.need("space"), principal: pagePrincipalFromSession(principal), override: { pageId: this.need("page"), body: overrideBody } }),
      runningPrograms: async () => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([this.programsSyncing, new Promise<void>((r) => { timer = setTimeout(r, 5_000); })]);
        clearTimeout(timer);
        return runningPageNornPrograms(this.env, { spaceId: this.need("space"), pageId: this.need("page") });
      },
    };
    return new PageSession(ports);
  }

  private forEachConnection(connectionId: string, fn: (socket: WebSocket) => void): void {
    for (const s of this.ctx.getWebSockets()) if ((s.deserializeAttachment() as Attachment | null)?.connectionId === connectionId) fn(s);
  }

  private need(which: "space" | "page"): string {
    const value = which === "space" ? this.spaceId : this.pageId;
    if (!value) throw new Error("page session identity is unknown");
    return value;
  }

  private bind(spaceId: string, pageId: string): void {
    if ((this.spaceId && this.spaceId !== spaceId) || (this.pageId && this.pageId !== pageId)) throw new Error("page session identity mismatch");
    this.spaceId = spaceId;
    this.pageId = pageId;
  }

  private async bindAndPersist(spaceId: string, pageId: string): Promise<void> {
    this.bind(spaceId, pageId);
    await this.ctx.storage.put("identity", { spaceId, pageId });
  }

  private async ready(principal?: PageSessionPrincipal): Promise<void> {
    if (!this.rehydrated) {
      const hydration = (async () => {
        const identity = await this.ctx.storage.get<{ spaceId: string; pageId: string }>("identity");
        if (identity) this.bind(identity.spaceId, identity.pageId);
        const sockets = this.ctx.getWebSockets();
        const first = (sockets[0]?.deserializeAttachment() as Attachment | null) ?? null;
        if (first) this.bind(first.spaceId, first.pageId);
        const persisted = await this.ctx.storage.get<PageSessionState>("state");
        const plan = JSON.parse(pageSessionPlanRehydrateLoaderJson(
          Boolean(first?.principal), Boolean(principal),
          persisted ? shieldJson({
            docChunkCount: persisted.docChunkCount, docChunkGen: persisted.docChunkGen,
            baseBodyChunkCount: persisted.baseBodyChunkCount, baseBodyChunkGen: persisted.baseBodyChunkGen,
            blockManifestChunkCount: persisted.blockManifestChunkCount, blockManifestChunkGen: persisted.blockManifestChunkGen,
            editors: persisted.editors,
          }).json : "null",
          sockets.length,
        )) as { docChunkCount: number; docChunkGen?: string; baseBodyChunkCount: number; baseBodyChunkGen?: string; blockManifestChunkCount: number; blockManifestChunkGen?: string; loaderSource: string; shouldLoad: boolean };
        this.chunkMeta = { doc: [plan.docChunkCount, plan.docChunkGen], base: [plan.baseBodyChunkCount, plan.baseBodyChunkGen], manifest: [plan.blockManifestChunkCount, plan.blockManifestChunkGen] };
        const loader = plan.loaderSource === "first_socket" ? first?.principal : plan.loaderSource === "arg" ? principal
          : plan.loaderSource === "persisted_editor" ? persisted?.editors?.[persisted.editors.length - 1]?.principal
          : plan.loaderSource === "system_rehydrate" ? { kind: "user" as const, id: "system:page-session-rehydrate", label: "system" } : undefined;
        if (plan.shouldLoad && loader) await this.session.ensureLoaded(loader, persisted ?? null);
        for (const ws of sockets) {
          const a = ws.deserializeAttachment() as Attachment | null;
          if (a) this.session.connect({ id: a.connectionId, principal: a.principal, canEdit: a.canEdit, coWriter: a.coWriter === true, streams: a.streams === true, acknowledged: a.acknowledged === true, reportsStart: a.reportsStart === true }, { resumed: true });
        }
      })();
      this.rehydrated = hydration;
      hydration.catch(() => { this.rehydrated = null; });
    }
    await this.rehydrated;
    if (principal) await this.session.ensureLoaded(principal, await this.ctx.storage.get<PageSessionState>("state") ?? null);
  }

  private async scheduleAlarm(delay: number): Promise<void> {
    const at = Date.now() + delay;
    const current = await this.ctx.storage.getAlarm();
    if (current === null || current > at) await this.ctx.storage.setAlarm(at);
  }

  private async schedulePendingCommit(): Promise<void> {
    if (!this.session.hasPendingEdits) return;
    await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
    await this.scheduleAlarm(COMMIT_IDLE_MS);
  }

  override fetch(request: Request): Promise<Response> { return runAsDeliveryInvocation(() => this.onRequest(request)); }
  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> { return runAsDeliveryInvocation(() => this.onSocketMessage(socket, message)); }
  override webSocketClose(socket: WebSocket): Promise<void> { return runAsDeliveryInvocation(() => this.onSocketClose(socket)); }
  override webSocketError(socket: WebSocket): Promise<void> { return runAsDeliveryInvocation(() => this.onSocketClose(socket)); }
  override alarm(): Promise<void> { return runAsDeliveryInvocation(() => this.onAlarm()); }

  private async onRequest(request: Request): Promise<Response> {
    const route = pageSessionRouteRequest(request.method, new URL(request.url).pathname);
    try {
      switch (route) {
        case "channel_block": return await this.getChannelBlockHost().onRequest(request);
        case "channel_doc": {
          const res = await this.getChannelDocumentHost().onRequest(request);
          if (res.status === 101) await this.scheduleAlarm(REVALIDATE_MS);
          return res;
        }
        case "ws": return await this.accept(request);
        case "block_view_frame": {
          const result = deliverPageSessionBlockViewFrame(this.ctx.getWebSockets(), await request.json<{ frame?: unknown; allowedUserIds?: unknown }>().catch(() => null));
          return result.ok ? Response.json(result) : Response.json({ error: "Invalid block view frame" }, { status: 400 });
        }
        case "block_shard_sync": {
          const body = await request.json<Record<string, unknown>>().catch(() => null);
          const v = JSON.parse(pageSessionValidateBlockShardSyncJson(shieldJson(body).json)) as { ok: boolean; authorLabel?: string };
          if (!v.ok || !body) return Response.json({ error: "Invalid block shard sync payload" }, { status: 400 });
          if (!this.session.loaded && !(await this.ctx.storage.get("state"))) return Response.json({ applied: false, reason: "session_inactive" });
          this.bind(body.spaceId as string, body.pageId as string);
          await this.ready();
          return Response.json(await this.session.applyExternalBlockEdit({
            blockId: body.blockId as string, entityVersion: body.entityVersion as number,
            contentHash: body.contentHash as string, body: body.body as string, authorLabel: v.authorLabel ?? "external",
          }));
        }
        case "output": {
          const body = await request.json<{ spaceId: string; pageId: string; principal: PageSessionPrincipal; write: unknown }>();
          const write = parsePageOutputWrite(body.write);
          if (!write || body.principal?.kind !== "agent" || !body.principal.runProof) return Response.json({ error: "Invalid page output" }, { status: 400 });
          this.bind(body.spaceId, body.pageId);
          const page = await pages(this.env).access({ requestId: crypto.randomUUID(), spaceId: body.spaceId, pageId: body.pageId, principal: pagePrincipalFromSession(body.principal) });
          if (!page.canEdit || page.agentSuggestOnly) return Response.json({ error: "The page does not allow live Agent output" }, { status: 403 });
          await this.bindAndPersist(body.spaceId, body.pageId);
          await this.ready(body.principal);
          const receipt = await this.session.output(body.principal, write);
          await this.schedulePendingCommit();
          return Response.json(receipt);
        }
        case "ticket": {
          const body = await request.json<Ticket & { ticket: string }>();
          await this.bindAndPersist(body.spaceId, body.pageId);
          const { json, shielded } = shieldJson(body);
          const payload = unshieldValue(JSON.parse(pageSessionBuildTicketPayloadJson(json)) as Omit<Ticket, "expiresAt">, shielded);
          return issueDoTicket(this.tickets, body.ticket, payload, TICKET_TTL_MS, MAX_CONNECTIONS)
            ? Response.json({ ok: true }) : Response.json({ error: "Too many pending page connections" }, { status: 503 });
        }
        case "edit": return await this.handleEdit(request);
        case "seed": {
          const body = await request.json<{ spaceId: string; pageId: string; principal: PageSessionPrincipal; document: string }>();
          await this.bindAndPersist(body.spaceId, body.pageId);
          await this.ready();
          if (this.session.loaded || await this.ctx.storage.get("state")) return Response.json({ seeded: false });
          await this.session.ensureLoaded(body.principal, null, base64UrlDecodeBytes(body.document));
          return Response.json({ seeded: true });
        }
        case "summary_ended": {
          const body = await request.json<{ spaceId: string; pageId: string; requestId: string }>();
          this.bind(body.spaceId, body.pageId);
          await this.summaryStarting;
          const running = await this.ctx.storage.get<SummaryExecution>("summary");
          if (running?.requestId === body.requestId) await this.ctx.storage.put("summary", { ...running, ended: true });
          this.later(this.summaryDue());
          return Response.json({ ok: true });
        }
        case "view": {
          const body = await request.json<{ principal: PageSessionPrincipal; blockId: string; activity?: "viewing" | "editing" | "writing"; commentId?: string }>();
          await this.ready();
          if (this.ctx.getWebSockets().length && this.session.loaded) {
            this.session.agentViewing(body.principal, body.blockId, { ...(body.activity ? { activity: body.activity } : {}), ...(body.commentId ? { commentId: body.commentId } : {}) });
          }
          return Response.json({ ok: true });
        }
        case "reload": {
          const body = await request.json<{ principal: PageSessionPrincipal; agentSuggestOnly?: boolean; redact?: { needle: string; replacement: string }; replace?: boolean }>();
          if (!this.session.loaded && !(await this.ctx.storage.get("state"))) return Response.json({ ok: true });
          await this.ready(body.principal);
          if (typeof body.agentSuggestOnly === "boolean") await this.session.setAgentSuggestOnly(body.agentSuggestOnly);
          else await this.session.reload(body.principal, { ...(body.redact ? { redact: body.redact } : {}), ...(body.replace ? { replace: true } : {}) });
          return Response.json({ ok: true });
        }
        case "co_write_undo": {
          const body = await request.json<{ spaceId: string; pageId: string; principal: PageSessionPrincipal; conversationId: string }>();
          this.bind(body.spaceId, body.pageId);
          if (!this.ctx.getWebSockets().length) return Response.json({ outcome: "nothing" });
          await this.ready(body.principal);
          const outcome = this.session.loaded ? this.session.undoCoWriting(body.conversationId, body.principal.label) : "nothing";
          await this.schedulePendingCommit();
          return Response.json({ outcome });
        }
        case "presence": {
          if (!this.ctx.getWebSockets().length) return Response.json({ present: [] });
          await this.ready();
          return Response.json({ present: this.session.loaded ? this.session.present() : [] });
        }
        case "revalidate": await this.revalidateOpenSockets(); return Response.json({ ok: true });
        case "remove": {
          const body = await request.json<{ spaceId: string; pageId: string; principal: PageSessionPrincipal }>();
          this.bind(body.spaceId, body.pageId);
          return Response.json(await this.remove(body.principal));
        }
        case "purge": {
          this.tickets.clear();
          this.channelBlockHost = this.channelDocumentHost = null;
          this.rehydrated = null;
          this.chunkMeta = { doc: [0, undefined], base: [0, undefined], manifest: [0, undefined] };
          for (const s of this.ctx.getWebSockets()) { try { s.close(4004, "Removed"); } catch { /* closed */ } }
          await this.ctx.storage.deleteAlarm();
          await this.ctx.storage.deleteAll();
          return Response.json({ purged: true });
        }
        default: return Response.json({ error: "Not found" }, { status: 404 });
      }
    } catch (error) {
      if (error instanceof ControlError) return postgresControlErrorResponse(error);
      const transient = transientFailure(error, () => ({ operation: "PageSession.fetch" }));
      if (transient) return failureResponse(transient);
      captureServerErrorDiagnostic("page.session.fetch", error, { pageId: this.pageId ?? undefined });
      const reason = error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 300) : "unknown error";
      return Response.json({ error: `Page session failed (${reason})`, code: "page_session_failed" }, { status: 500 });
    }
  }

  private async handleEdit(request: Request): Promise<Response> {
    const body = await request.json<{ spaceId: string; pageId: string; principal: PageSessionPrincipal; baseRevision: number; body: string; conversationIds: string[]; removePrograms?: string[]; cursorAnchor?: PageEditCursorAnchor | null }>();
    await this.bindAndPersist(body.spaceId, body.pageId);
    await this.ready(body.principal);
    try {
      const result = await this.session.submitEdit(body.principal, body);
      await this.settle();
      let waited: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([Promise.all([this.programsSyncing, this.factsSyncing]), new Promise<void>((r) => { waited = setTimeout(r, PROGRAMS_ANSWER_MS); })]);
      clearTimeout(waited);
      if (Array.isArray(result.scheduleProblems)) {
        const note = JSON.parse(pageSessionPlanEditScheduleNoteJson(
          Boolean(this.programsProblem), this.programsProblem ?? "", this.programsFound !== null,
          this.programsFound?.key ?? "", this.programsSynced ?? "", this.programsSynced !== null,
        )) as { action: string; source?: string; problem?: string };
        if (note.action === "push_problem") result.scheduleProblems.push({ source: note.source!, problem: note.problem! });
        else if (note.action === "push_found" && this.programsFound) result.scheduleProblems.push(...this.programsFound.problems);
      }
      this.later(this.summaryDue());
      return Response.json(result);
    } catch (error) {
      if (error instanceof PageSessionConflict) return Response.json({ error: error.message, code: "page_revision_conflict", detail: { headRevision: error.headRevision, body: error.body } }, { status: 409 });
      if (error instanceof PageSessionProgramGuardError) return Response.json({ error: error.message, code: "page_program_edit_blocked", detail: { violations: error.violations } }, { status: 422 });
      if (error instanceof PageSessionBloatGrowthError) return Response.json({ error: error.message, code: error.code, detail: error.detail }, { status: 422 });
      throw error;
    }
  }

  private async accept(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
    const ticket = consumeDoTicket(this.tickets, request.headers.get("x-xmatrix-page-ticket") ?? "");
    if (!ticket) return new Response("Invalid page session ticket", { status: 401 });
    if (this.ctx.getWebSockets().length >= MAX_CONNECTIONS) return new Response("Page session is full", { status: 503 });
    await this.ready(ticket.principal);
    const wsPair = new WebSocketPair();
    const { json, shielded } = shieldJson(ticket);
    const attachment = unshieldValue(JSON.parse(pageSessionBuildAttachmentJson(crypto.randomUUID(), json)) as Attachment, shielded);
    wsPair[1].serializeAttachment(attachment);
    this.ctx.acceptWebSocket(wsPair[1]);
    if (attachment.coWriter && attachment.principal.conversationId) this.waking.delete(attachment.principal.conversationId);
    this.session.connect({
      id: attachment.connectionId, principal: attachment.principal, canEdit: attachment.canEdit,
      coWriter: attachment.coWriter === true, streams: attachment.streams === true,
      acknowledged: attachment.acknowledged === true, reportsStart: attachment.reportsStart === true,
      initialInput: ticket.initialInput,
    });
    await this.scheduleAlarm(REVALIDATE_MS);
    const subprotocol = request.headers.get("sec-websocket-protocol")?.split(",")[0]?.trim();
    return new Response(null, { status: 101, webSocket: wsPair[0], ...(subprotocol ? { headers: { "sec-websocket-protocol": subprotocol } } : {}) });
  }

  private async onSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (isChannelBlockSocket(socket)) return void await this.getChannelBlockHost().onSocketMessage(socket, message);
    if (isChannelDocumentSocket(socket)) return void await this.getChannelDocumentHost().onSocketMessage(socket, message);
    const attachment = socket.deserializeAttachment() as Attachment | null;
    if (!attachment || typeof message === "string") return;
    await this.ready();
    try { this.session.receive(attachment.connectionId, new Uint8Array(message)); } catch { return void socket.close(1003, "Invalid page session frame"); }
    this.later(this.session.flushPersist().catch((e: unknown) => captureServerErrorDiagnostic("page.session.persist", e, { pageId: this.pageId ?? undefined })));
    await this.schedulePendingCommit();
  }

  private async onSocketClose(socket: WebSocket): Promise<void> {
    if (isChannelBlockSocket(socket)) return void await this.getChannelBlockHost().onSocketClose(socket);
    if (isChannelDocumentSocket(socket)) return void await this.getChannelDocumentHost().onSocketClose(socket);
    const attachment = socket.deserializeAttachment() as Attachment | null;
    await this.ready();
    if (attachment) this.session.disconnect(attachment.connectionId);
    if (typeof this.session.flushPersist === "function") {
      await this.session.flushPersist().catch((e: unknown) => captureServerErrorDiagnostic("page.session.persist", e, { pageId: this.pageId ?? undefined }));
    }
    await this.settle();
    this.later(this.summaryDue(socket));
  }

  private factsChanged(principal: PageSessionPrincipal): void {
    const editorConversationId = principal.kind === "agent" ? principal.conversationId : undefined;
    this.factsSyncing = this.factsSyncing.then(() =>
      syncPageFacts(this.env, { spaceId: this.need("space"), pageId: this.need("page"), ...(editorConversationId ? { editorConversationId } : {}) })
        .catch((e: unknown) => { captureServerErrorDiagnostic("page.facts.sync", e, { pageId: this.pageId ?? undefined }); }));
    this.later(this.factsSyncing);
  }

  private programsChanged(principal: PageSessionPrincipal, body: string): void {
    const key = pageProgramsKey(body);
    const userId = principal.kind === "agent" ? principal.ownerUserId ?? "" : principal.id;
    if (key === this.programsSynced || !userId) return;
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
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("The sync did not finish in time")), PROGRAMS_SYNC_MS); }),
      ]);
      await this.ctx.storage.delete("programsDue");
      this.programsProblem = null;
      this.programsFound = key === null ? null : { key, problems };
    } catch (error) {
      this.programsSynced = null;
      this.programsProblem = error instanceof Error ? error.message : String(error);
      captureServerErrorDiagnostic("page.programs.sync", error, { pageId: this.pageId ?? undefined, attempt });
      await this.scheduleAlarm(pageSessionProgramsRetryDelayMs(attempt)).catch(() => undefined);
    } finally { clearTimeout(timer); }
  }

  private async programsOwed(): Promise<void> {
    const due = await this.ctx.storage.get<ProgramsDue>("programsDue");
    if (!due) return;
    this.programsSyncing = this.programsSyncing.then(async () => { if (await this.ctx.storage.get<ProgramsDue>("programsDue")) await this.syncPrograms(due.userId, due.attempt + 1); });
    await this.programsSyncing;
  }

  private later(task: Promise<unknown>): void { try { this.ctx.waitUntil(task); } catch { void task; } }

  private summaryDue(leaving?: WebSocket): Promise<void> {
    if (this.summaryStarting) return this.summaryStarting.then(() => this.summaryDue(leaving));
    this.summaryStarting = this.startSummaryDue(leaving).finally(() => { this.summaryStarting = null; });
    return this.summaryStarting;
  }

  private async startSummaryDue(leaving?: WebSocket): Promise<void> {
    try {
      const hasPeople = this.ctx.getWebSockets().some((s) => { const a = s.deserializeAttachment() as Attachment | null; return s !== leaving && a !== null && a.principal.kind === "user" && a.coWriter !== true; });
      const last = await this.ctx.storage.get<SummaryExecution>("summary");
      const plan = JSON.parse(pageSessionPlanSummaryDueJson(Boolean(this.spaceId && this.pageId), hasPeople, Boolean(last), Boolean(last?.ended), last?.startedAt ?? 0, last?.revision ?? 0, Date.now())) as { shouldStart: boolean; hasTriedRevision?: boolean; triedRevision?: number };
      if (!plan.shouldStart) return;
      const started = await startPageSummary(this.env, { spaceId: this.spaceId!, pageId: this.pageId!, ...(plan.hasTriedRevision ? { triedRevision: plan.triedRevision } : {}) });
      if (started.started) await this.ctx.storage.put("summary", { requestId: started.requestId, revision: started.revision, startedAt: Date.now() } satisfies SummaryExecution);
    } catch (error) { captureServerErrorDiagnostic("page.summary.start", error, { pageId: this.pageId ?? undefined }); }
  }

  private onPeopleTyped(): void {
    this.wakeAgain = true;
    if (this.wakeRunning) return;
    this.wakeRunning = true;
    this.later((async () => {
      try { while (this.wakeAgain) { this.wakeAgain = false; await this.wakeMissing(); } }
      finally { this.wakeRunning = false; if (this.wakeAgain) this.onPeopleTyped(); }
    })());
  }

  private connectedCoWriters(): Set<string> {
    const present = new Set<string>();
    for (const s of this.ctx.getWebSockets()) { const a = s.deserializeAttachment() as Attachment | null; if (a?.coWriter && a.principal.conversationId) present.add(a.principal.conversationId); }
    return present;
  }

  private async wakeMissing(): Promise<void> {
    if (!this.spaceId || !this.pageId) return;
    const present = this.connectedCoWriters();
    for (const id of present) this.waking.delete(id);
    let due: Array<{ conversationId: string; startedByUserId: string; ended: boolean }>;
    try { due = await pages(this.env).coWritersToWake({ requestId: crypto.randomUUID(), spaceId: this.spaceId, pageId: this.pageId }); }
    catch (error) { return void captureServerErrorDiagnostic("page.co_writers.list", error, { pageId: this.pageId ?? undefined }); }
    for (const co of JSON.parse(pageSessionPlanWakeMissingJson(JSON.stringify([...present]), JSON.stringify([...this.waking]), JSON.stringify(due))) as typeof due) {
      this.waking.add(co.conversationId);
      try {
        if (co.ended) await pages(this.env).reopenCoWriting({ requestId: crypto.randomUUID(), spaceId: this.spaceId, pageId: this.pageId, conversationId: co.conversationId });
        await tellPageCoWriter(this.env, { spaceId: this.spaceId, pageId: this.pageId, conversationId: co.conversationId, userId: co.startedByUserId, active: true });
      } catch (error) {
        this.waking.delete(co.conversationId);
        captureServerErrorDiagnostic("page.co_writers.wake", error, { pageId: this.pageId ?? undefined, conversationId: co.conversationId });
        continue;
      }
      if (this.connectedCoWriters().has(co.conversationId)) this.waking.delete(co.conversationId);
    }
  }

  private async settle(options?: { skipCommit?: boolean; retryTransient?: boolean }): Promise<void> {
    const sockets = this.ctx.getWebSockets().length;
    if (sockets > 0) return;
    const retryTransient = options?.skipCommit ? (options.retryTransient ?? false) : await this.commitPending();
    await this.ctx.storage.delete("peopleLeft");
    const plan = JSON.parse(pageSessionPlanSettleJson(
      sockets, this.session.hasPendingEdits, retryTransient,
      (await this.ctx.storage.get<number>(PAGE_COMMIT_RETRY_KEY)) ?? 0, Boolean(await this.ctx.storage.get("programsDue")),
    )) as { action: string; nextRetries?: number; delayMs?: number; deleteAlarm?: boolean };
    if (plan.action === "schedule_retry") { await this.ctx.storage.put(PAGE_COMMIT_RETRY_KEY, plan.nextRetries!); return void await this.scheduleAlarm(plan.delayMs!); }
    await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
    if (plan.deleteAlarm) await this.ctx.storage.deleteAlarm();
  }

  private async commitPending(): Promise<boolean> {
    let transient = false;
    try { await this.session.commit(); await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY); } catch (error) {
      const isPageErr = error instanceof PageControlError;
      if (pageSessionClassifyCommitError(isPageErr, isPageErr ? error.status : 500, isPageErr ? error.code : "") === "transient") {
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
      const repository = pages(this.env), identity = { requestId: crypto.randomUUID(), spaceId: this.need("space"), pageId: this.need("page") };
      try {
        if (await repository.exists(identity)) {
          const removed = await repository.remove({ ...identity, principal: pagePrincipalFromSession(principal) });
          for (const ch of removed.programChannels ?? []) await wakeAgentLaunchCoordinator(this.env, ch, ["norn"]);
          await syncPageFacts(this.env, { spaceId: identity.spaceId, pageId: identity.pageId, deleted: true }).catch(() => undefined);
        }
      } catch (error) { await this.ctx.storage.delete("removing"); throw error; }
      for (const s of this.ctx.getWebSockets()) s.close(4004, "Page removed");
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
    if (await this.getChannelBlockHost().isChannelBlockAlarm()) return void await this.getChannelBlockHost().onAlarm();
    const removing = await this.ctx.storage.get<{ principal: PageSessionPrincipal }>("removing");
    if (removing) {
      const identity = await this.ctx.storage.get<{ spaceId: string; pageId: string }>("identity");
      if (identity) this.bind(identity.spaceId, identity.pageId);
      return void await this.remove(removing.principal).catch(() => undefined);
    }
    await this.ready();
    const retryTransient = await this.commitPending();
    await this.programsOwed();
    await this.ctx.storage.delete("peopleLeft");
    await this.revalidateOpenSockets();
    if (this.ctx.getWebSockets().length) await this.scheduleAlarm(REVALIDATE_MS);
    else await this.settle({ skipCommit: true, retryTransient });
  }

  private async revalidateOpenSockets(): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) return;
    const attachments = sockets.map((s) => s.deserializeAttachment() as Attachment | null);
    const socketsJson = shieldJson(attachments).json;
    const keyPlan = JSON.parse(pageSessionPlanRevalidateKeysJson(socketsJson)) as { checks: Array<{ key: string; socketIndex: number }>; socketKeys: string[] };
    const repository = pages(this.env);
    const verdicts: Record<string, { canRead: boolean; canEdit: boolean }> = {};
    for (const check of keyPlan.checks) {
      const att = attachments[check.socketIndex];
      if (!att) continue;
      try {
        const { canEdit } = await repository.access({ requestId: crypto.randomUUID(), spaceId: att.spaceId, pageId: att.pageId, principal: pagePrincipalFromSession(att.principal) });
        verdicts[check.key] = { canRead: true, canEdit };
      } catch (error) {
        if (error instanceof PageControlError && error.status < 500) verdicts[check.key] = { canRead: false, canEdit: false };
      }
    }
    for (const act of JSON.parse(pageSessionPlanRevalidateActionsJson(socketsJson, JSON.stringify(keyPlan.socketKeys), JSON.stringify(verdicts))) as Array<{ kind: string; socketIndex: number; connectionId: string; canEdit?: boolean }>) {
      const socket = sockets[act.socketIndex], att = attachments[act.socketIndex];
      if (!socket || !att) continue;
      if (act.kind === "revoke") {
        try { socket.send(encodeNotice({ type: "access", canRead: false })); } catch { /* closed */ }
        socket.close(4003, "Page access revoked");
        this.session.disconnect(act.connectionId);
      } else if (act.kind === "update_can_edit") {
        socket.serializeAttachment({ ...att, canEdit: Boolean(act.canEdit) });
        this.session.setCanEdit(act.connectionId, Boolean(act.canEdit));
      }
    }
  }
}
