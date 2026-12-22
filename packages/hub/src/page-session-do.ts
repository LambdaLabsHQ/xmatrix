import { DurableObject } from "cloudflare:workers";
import { ControlError, PageControlError, PostgresPageRepository, type PagePrincipal } from "@xmatrix/db";
import { postgresControlErrorResponse } from "./postgres-authority-http";
import { failureResponse, transientFailure } from "./error-contract";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import {
  PageSession, PageSessionBloatGrowthError, PageSessionConflict, PageSessionProgramGuardError, encodeNotice, type PageSessionPorts, type PageSessionPrincipal,
  type PageSessionState,
} from "./page-session";
import { startPageSummary } from "./page-summary";
import type { Env } from "./types";
import { isPageSessionBlockShardsEnabled, pageRepositoryOptions } from "./page-blocks-flag";
import {
  BASE_BODY_CHUNK_STORAGE_PREFIX,
  BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX,
  BLOCK_SHARD_CHUNK_STORAGE_PREFIX,
  BLOCK_SHARD_STORAGE_PREFIX,
  concatByteChunks,
  DOC_UPDATE_CHUNK_STORAGE_PREFIX,
  MAX_INLINE_BLOCK_SHARD_BYTES,
  splitBytesIntoChunks,
  type PersistedBlockShard,
} from "./page-block-shards";
import { base64UrlDecodeBytes } from "./relay-v2-primitives";
import { pageCoWriteDataPoint } from "./page-co-write-diagnostics";
import { tellPageCoWriter } from "./page-co-write-instruction";
import { runAsDeliveryInvocation } from "./runtime-transport/runtime-principal-delivery";
import { parsePageOutputWrite } from "./page-output-receipts";
import {
  PAGE_SESSION_SUBPROTOCOL_PREFIX,
  parseUnifiedBlockDiffFrame,
  type PageEditCursorAnchor,
  type PageScheduleProblem,
} from "@xmatrix/protocol";
import { fanoutEditedPageBlocks } from "./block-placement-fanout";
import { deliverPageEditToLinkedAgents } from "./page-change-delivery";
import { syncPageFacts } from "./norn-facts";
import { loadSpaceLibraryCatalog, pageProgramsKey, runningPageNornPrograms, syncPagePrograms } from "./norn-page-programs";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { ChannelBlockDoHost, isChannelBlockSocket } from "./channel-block-do-host";
import { ChannelDocumentDoHost, isChannelDocumentSocket } from "./channel-document-do-host";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { notifyWorkspaceResource } from "./workspace-resource-notification";

/**
 * One Durable Object per page hosts its live session (page-session.ts). It
 * holds only session state: the committed page lives in PostgreSQL, and the
 * object clears its storage once every editor has left and the session has
 * committed.
 */

export { PAGE_SESSION_SUBPROTOCOL_PREFIX };
/**
 * The editor's heartbeat: answered by the runtime itself (a WebSocket
 * auto-response) without waking this object. The ticket names it, so an
 * editor only pings a Hub that answers.
 */
export const PAGE_SESSION_HEARTBEAT_PING = "ping";
const PAGE_SESSION_HEARTBEAT_PONG = "pong";
const TICKET_TTL_MS = 60_000;
const COMMIT_IDLE_MS = 800;
const REVALIDATE_MS = 60_000;
const PAGE_COMMIT_RETRY_BASE_MS = 15_000;
const PAGE_COMMIT_RETRY_MAX_ATTEMPTS = 6;
const PAGE_COMMIT_RETRY_KEY = "commitRetryCount";
/** How long one sync of a page's programs may take, and how long after a failed one the next is made (doubling). */
const PROGRAMS_SYNC_MS = 45_000;
const PROGRAMS_RETRY_MS = 30_000;
/** How long a whole-document edit's answer waits for the programs it changed. */
const PROGRAMS_ANSWER_MS = 20_000;
/** The sync of its programs a page is owed: as whom, and how many times it has failed. */
interface ProgramsDue { userId: string; attempt: number }
const MAX_CONNECTIONS = 64;
const DO_STORAGE_BATCH_LIMIT = 128;

type StoredBlockShardRecord = PersistedBlockShard & {
  chunkGen?: string;
  chunkCount?: number;
};

function encodeBlockShardPayload(shard: PersistedBlockShard): Uint8Array {
  const bodyBytes = new TextEncoder().encode(shard.baseBody);
  const out = new Uint8Array(4 + bodyBytes.byteLength + shard.update.byteLength);
  new DataView(out.buffer).setUint32(0, bodyBytes.byteLength, false);
  out.set(bodyBytes, 4);
  out.set(shard.update, 4 + bodyBytes.byteLength);
  return out;
}

function decodeBlockShardPayload(bytes: Uint8Array): { baseBody: string; update: Uint8Array } | null {
  if (bytes.byteLength < 4) return null;
  const bodyLen = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, false);
  if (4 + bodyLen > bytes.byteLength) return null;
  return {
    baseBody: new TextDecoder().decode(bytes.subarray(4, 4 + bodyLen)),
    update: bytes.slice(4 + bodyLen),
  };
}

/**
 * Writes dirty `block:<blockId>` shards BEFORE `"state"` flips, chunking any
 * shard over 64 KiB into `blockChunk:<blockId>:<gen>:<idx>` so no single DO KV
 * entry breaches Cloudflare's 128 KiB limit. Returns stale chunk descriptors to
 * delete only AFTER `"state"` commits.
 */
async function writeDirtyBlockShards(
  storage: DurableObjectStorage,
  dirtyShards: readonly PersistedBlockShard[],
): Promise<Array<{ prefix: string; count: number; gen: string }>> {
  if (dirtyShards.length === 0) return [];
  const staleChunks: Array<{ prefix: string; count: number; gen: string }> = [];
  const existingKeys = dirtyShards.map((shard) => `${BLOCK_SHARD_STORAGE_PREFIX}${shard.blockId}`);
  const existingMap = new Map<string, StoredBlockShardRecord>();
  for (let i = 0; i < existingKeys.length; i += DO_STORAGE_BATCH_LIMIT) {
    const loaded = await storage.get<StoredBlockShardRecord>(existingKeys.slice(i, i + DO_STORAGE_BATCH_LIMIT));
    for (const [k, v] of loaded) existingMap.set(k, v);
  }
  const recordsToPut: Array<[string, StoredBlockShardRecord]> = [];
  for (const shard of dirtyShards) {
    const key = `${BLOCK_SHARD_STORAGE_PREFIX}${shard.blockId}`;
    const prev = existingMap.get(key);
    const bodyBytes = new TextEncoder().encode(shard.baseBody);
    const totalBytes = bodyBytes.byteLength + shard.update.byteLength;
    if (totalBytes > MAX_INLINE_BLOCK_SHARD_BYTES) {
      const chunkGen = crypto.randomUUID();
      const chunks = splitBytesIntoChunks(encodeBlockShardPayload(shard));
      const chunkPrefix = `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${shard.blockId}:`;
      await writeByteChunks(storage, chunkPrefix, chunks, chunkGen);
      recordsToPut.push([key, {
        ...shard,
        baseBody: "",
        update: new Uint8Array(0),
        chunkGen,
        chunkCount: chunks.length,
      }]);
      if (prev?.chunkGen && prev.chunkCount && prev.chunkGen !== chunkGen) {
        staleChunks.push({ prefix: chunkPrefix, count: prev.chunkCount, gen: prev.chunkGen });
      }
    } else {
      recordsToPut.push([key, shard]);
      if (prev?.chunkGen && prev.chunkCount) {
        staleChunks.push({
          prefix: `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${shard.blockId}:`,
          count: prev.chunkCount,
          gen: prev.chunkGen,
        });
      }
    }
  }
  for (let i = 0; i < recordsToPut.length; i += DO_STORAGE_BATCH_LIMIT) {
    const batch: Record<string, StoredBlockShardRecord> = {};
    for (const [key, record] of recordsToPut.slice(i, i + DO_STORAGE_BATCH_LIMIT)) {
      batch[key] = record;
    }
    await storage.put(batch);
  }
  return staleChunks;
}

async function readStoredBlockShardRecords(
  storage: DurableObjectStorage,
  blockIds: readonly string[],
): Promise<Map<string, StoredBlockShardRecord>> {
  const records = new Map<string, StoredBlockShardRecord>();
  for (let i = 0; i < blockIds.length; i += DO_STORAGE_BATCH_LIMIT) {
    const slice = blockIds.slice(i, i + DO_STORAGE_BATCH_LIMIT);
    const keys = slice.map((id) => `${BLOCK_SHARD_STORAGE_PREFIX}${id}`);
    const loaded = await storage.get<StoredBlockShardRecord>(keys);
    for (const id of slice) {
      const record = loaded.get(`${BLOCK_SHARD_STORAGE_PREFIX}${id}`);
      if (record) records.set(id, record);
    }
  }
  return records;
}

/**
 * Deletes removed `block:<blockId>` shards (and any associated chunked payloads)
 * AFTER `"state"` has committed the updated manifest.
 */
async function deleteRemovedBlockShards(
  storage: DurableObjectStorage,
  removedBlockIds: readonly string[],
): Promise<void> {
  if (removedBlockIds.length === 0) return;
  const records = await readStoredBlockShardRecords(storage, removedBlockIds);
  for (const [id, record] of records) {
    if (record.chunkGen && record.chunkCount) {
      await deleteSurplusByteChunks(
        storage,
        `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${id}:`,
        0,
        record.chunkCount,
        record.chunkGen,
      );
    }
  }
  for (let i = 0; i < removedBlockIds.length; i += DO_STORAGE_BATCH_LIMIT) {
    const keys = removedBlockIds
      .slice(i, i + DO_STORAGE_BATCH_LIMIT)
      .map((id) => `${BLOCK_SHARD_STORAGE_PREFIX}${id}`);
    await storage.delete(keys);
  }
}

async function loadBlockShardsFromStorage(
  storage: DurableObjectStorage,
  blockIds: readonly string[],
): Promise<Map<string, PersistedBlockShard>> {
  const out = new Map<string, PersistedBlockShard>();
  const records = await readStoredBlockShardRecords(storage, blockIds);
  for (const [id, record] of records) {
    if (record.chunkGen && (record.chunkCount ?? 0) > 0) {
      const chunks = await loadByteChunksFromStorage(
        storage,
        `${BLOCK_SHARD_CHUNK_STORAGE_PREFIX}${id}:`,
        record.chunkCount!,
        record.chunkGen,
      );
      if (!chunks) continue;
      const decoded = decodeBlockShardPayload(concatByteChunks(chunks));
      if (!decoded) continue;
      const { chunkGen: _g, chunkCount: _c, ...rest } = record;
      out.set(id, { ...rest, baseBody: decoded.baseBody, update: decoded.update });
    } else {
      out.set(id, record);
    }
  }
  return out;
}

function chunkKeyPrefix(prefix: string, gen?: string): string {
  return gen ? `${prefix}${gen}:` : prefix;
}

async function writeByteChunks(
  storage: DurableObjectStorage,
  prefix: string,
  chunks: readonly Uint8Array[],
  gen?: string,
): Promise<void> {
  const keyPrefix = chunkKeyPrefix(prefix, gen);
  for (let i = 0; i < chunks.length; i += DO_STORAGE_BATCH_LIMIT) {
    const batch: Record<string, Uint8Array> = {};
    for (let j = i; j < Math.min(i + DO_STORAGE_BATCH_LIMIT, chunks.length); j++) {
      batch[`${keyPrefix}${j}`] = chunks[j]!;
    }
    await storage.put(batch);
  }
}

async function deleteSurplusByteChunks(
  storage: DurableObjectStorage,
  prefix: string,
  fromIndex: number,
  previousCount: number,
  previousGen?: string,
): Promise<void> {
  if (previousCount <= fromIndex) return;
  const keyPrefix = chunkKeyPrefix(prefix, previousGen);
  const keys: string[] = [];
  for (let i = fromIndex; i < previousCount; i++) {
    keys.push(`${keyPrefix}${i}`);
  }
  for (let i = 0; i < keys.length; i += DO_STORAGE_BATCH_LIMIT) {
    await storage.delete(keys.slice(i, i + DO_STORAGE_BATCH_LIMIT));
  }
}

async function loadByteChunksFromStorage(
  storage: DurableObjectStorage,
  prefix: string,
  count: number,
  gen?: string,
): Promise<Uint8Array[] | null> {
  if (!Number.isInteger(count) || count <= 0) return null;
  const keyPrefix = chunkKeyPrefix(prefix, gen);
  const out: Uint8Array[] = [];
  for (let i = 0; i < count; i += DO_STORAGE_BATCH_LIMIT) {
    const end = Math.min(i + DO_STORAGE_BATCH_LIMIT, count);
    const keys: string[] = [];
    for (let j = i; j < end; j++) keys.push(`${keyPrefix}${j}`);
    const loaded = await storage.get<Uint8Array>(keys);
    for (let j = i; j < end; j++) {
      const chunk = loaded.get(`${keyPrefix}${j}`);
      if (!(chunk instanceof Uint8Array)) return null;
      out.push(chunk);
    }
  }
  return out;
}

interface Attachment {
  connectionId: string;
  spaceId: string;
  pageId: string;
  principal: PageSessionPrincipal;
  canEdit: boolean;
  /** An Agent's runtime co-writing the page live, not a replica of the document. */
  coWriter?: boolean;
  /** A co-writer streaming what its Agent writes from a conversation; the session asks it nothing. */
  streams?: boolean;
  acknowledged?: boolean;
  reportsStart?: boolean;
}

interface Ticket extends Omit<Attachment, "connectionId"> {
  expiresAt: number;
  /** Consumed on the fresh connect; never serialized into the socket attachment. */
  initialInput?: string;
}

export { pageSessionId } from "./page-session-id";

export function pagePrincipalFromSession(principal: PageSessionPrincipal): PagePrincipal {
  if (principal.kind === "agent" && principal.runProof) {
    return {
      kind: "agent",
      id: principal.id,
      label: principal.label,
      ...(principal.harness ? { harness: principal.harness } : {}),
      runProof: principal.runProof,
    };
  }
  if (principal.kind === "agent" && principal.ownerUserId) {
    return {
      kind: "agent",
      id: principal.id,
      label: principal.label,
      ...(principal.harness ? { harness: principal.harness } : {}),
      ownerUserId: principal.ownerUserId,
    };
  }
  return {
    kind: "user",
    id: principal.id,
    label: principal.label,
    ...(principal.application ? { application: principal.application } : {}),
    ...(principal.system ? { system: true as const } : {}),
    ...(principal.authorId ? { authorId: principal.authorId } : {}),
  };
}

/**
 * Deliver a read-only cross-container block view frame (`block_updated` or
 * `block_placement_changed`) to connected non-coWriter Human sockets whose
 * userId is in `allowedUserIds`. Structurally NEVER wakes co-writers.
 */
export function deliverPageSessionBlockViewFrame(
  sockets: Iterable<{ deserializeAttachment(): unknown; send(data: Uint8Array): void }>,
  body: { frame?: unknown; allowedUserIds?: unknown } | null,
): { ok: true; delivered: number } | { ok: false } {
  const frame = parseUnifiedBlockDiffFrame(body?.frame);
  if (!frame || (frame.type !== "block_updated" && frame.type !== "block_placement_changed")) {
    return { ok: false };
  }
  const allowed = new Set(
    Array.isArray(body?.allowedUserIds)
      ? body.allowedUserIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [],
  );
  const encoded = encodeNotice({ type: frame.type, frame });
  let delivered = 0;
  for (const socket of sockets) {
    const attachment = socket.deserializeAttachment() as Attachment | null;
    if (!attachment || attachment.coWriter || attachment.principal.kind !== "user") continue;
    if (!allowed.has(attachment.principal.id)) continue;
    try {
      socket.send(encoded);
      delivered += 1;
    } catch {
      /* closed */
    }
  }
  return { ok: true, delivered };
}

function pages(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-page-session", connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
    statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }), pageRepositoryOptions(env));
}

/**
 * A commit the Space answers without a server fault: plan refusals (Agent
 * credits gone, Free allowance used, past-due read-only) and a page over its
 * markdown size. Pending edits stay for a later commit; CaptureConsole must
 * not open a Hub issue (HUB-FW).
 */
const COMMIT_REFUSALS = new Set([
  "credits_exhausted", "payment_required", "billing_grace_read_only", "page_body_too_large",
]);

/** The summary being written for this page, so a second one does not start beside it. */
type SummaryExecution = { requestId: string; revision: number; startedAt: number; ended?: true };
/** A summary that has not ended in this long is taken as lost: an unclaimed task expires, a claimed one times out. */
const SUMMARY_EXECUTION_MS = 6 * 60 * 1_000;

export class RelayPageSession extends DurableObject<Env> {
  private readonly session: PageSession;
  private channelBlockHost: ChannelBlockDoHost | null = null;
  private channelDocumentHost: ChannelDocumentDoHost | null = null;
  private readonly tickets = new Map<string, Ticket>();
  private spaceId: string | null = null;
  private pageId: string | null = null;
  private rehydrated: Promise<void> | null = null;
  private persistedDocChunkCount = 0;
  private persistedDocChunkGen: string | undefined;
  private persistedBaseBodyChunkCount = 0;
  private persistedBaseBodyChunkGen: string | undefined;
  private persistedManifestChunkCount = 0;
  private persistedManifestChunkGen: string | undefined;
  private summaryStarting: Promise<void> | null = null;
  /** Co-writers already told to join, until their socket is here. One tell, not one per keystroke. */
  private readonly waking = new Set<string>();
  private wakeAgain = false;
  private wakeRunning = false;

  constructor(state: DurableObjectState, env: Env) {
    super(state, env);
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PAGE_SESSION_HEARTBEAT_PING, PAGE_SESSION_HEARTBEAT_PONG));
    this.session = this.newSession();
  }

  private getChannelBlockHost(): ChannelBlockDoHost {
    this.channelBlockHost ??= new ChannelBlockDoHost(this.ctx, this.env);
    return this.channelBlockHost;
  }

  private getChannelDocumentHost(): ChannelDocumentDoHost {
    this.channelDocumentHost ??= new ChannelDocumentDoHost(this.ctx, this.env);
    return this.channelDocumentHost;
  }

  private newSession(): PageSession {
    const ports: PageSessionPorts = {
      observeCoWriting: (principal, event) => {
        const sink = this.env.DIAGNOSTICS_AE;
        if (!sink) return;
        this.later(pageCoWriteDataPoint(principal, this.need("page"), event,
          this.env.DIAGNOSTICS_HASH_SECRET || this.env.BETTER_AUTH_SECRET)
          .then((point) => sink.writeDataPoint(point)).catch(() => { /* never block the page on diagnostics */ }));
      },
      loadHead: async (principal) => {
        const { page, storageMode, blocks, crdtState } = await pages(this.env).read({ loadDocument: true, requestId: crypto.randomUUID(), spaceId: this.need("space"),
          pageId: this.need("page"), principal: pagePrincipalFromSession(principal) });
        return {
          revision: page.headRevision,
          ...(crdtState ? { crdtState } : {}),
          body: page.body,
          agentSuggestOnly: page.agentSuggestOnly,
          storageMode,
          ...(blocks ? { blocks } : {}),
        };
      },
      loadHeadMeta: async (principal) => {
        const access = await pages(this.env).access({
          requestId: crypto.randomUUID(),
          spaceId: this.need("space"),
          pageId: this.need("page"),
          principal: pagePrincipalFromSession(principal),
        });
        return { revision: access.headRevision, agentSuggestOnly: access.agentSuggestOnly };
      },
      loadRevision: async (principal, revision) => {
        const { page } = await pages(this.env).read({ requestId: crypto.randomUUID(), spaceId: this.need("space"),
          pageId: this.need("page"), principal: pagePrincipalFromSession(principal), revision });
        return page.body;
      },
      commit: async (principal, input) => {
        try {
          const { previousBody, fromLiveSocket, ...editInput } = input;
          const result = await pages(this.env).edit({ requestId: crypto.randomUUID(), spaceId: this.need("space"),
            pageId: this.need("page"), principal: pagePrincipalFromSession(principal), ...editInput });
          if (result.revision.kind !== "suggestion") {
            this.programsChanged(principal, input.body);
            if (input.factsChanged) this.factsChanged(principal);
            if (result.reanchoredCommentCount && result.reanchoredCommentCount > 0) {
              this.later(
                notifyWorkspaceResource(this.env, {
                  spaceId: this.need("space"),
                  resource: "page_comments",
                }).catch(() => undefined),
              );
            }
            if (result.editedBlocks && result.editedBlocks.length > 0) {
              this.later(
                fanoutEditedPageBlocks(this.env, {
                  spaceId: this.need("space"),
                  editedBlocks: result.editedBlocks,
                  updatedAt: result.revision.createdAt,
                }),
              );
            }
            if ((principal.kind === "user" || principal.kind === "agent") && typeof previousBody === "string" && !principal.system) {
              const deliveryPromise = deliverPageEditToLinkedAgents(this.env, {
                spaceId: this.need("space"),
                pageId: this.need("page"),
                pageTitle: result.page.title,
                restricted: result.page.effectivelyRestricted ?? result.page.accessMode === "restricted",
                revision: result.revision.revision,
                previousBody,
                nextBody: input.body,
                principal,
                sourceConversationIds: editInput.conversationIds,
                fromLiveSocket: fromLiveSocket === true,
                connectedCoWriterConversationIds: [...this.connectedCoWriters()],
                updatedAt: result.revision.createdAt,
              }).catch((error: unknown) => {
                console.warn("Page edit delivery to linked agents failed", {
                  pageId: this.need("page"),
                  error: error instanceof Error ? error.message : String(error),
                });
              });
              if (!fromLiveSocket && editInput.conversationIds.length > 0) {
                await deliveryPromise;
              } else {
                this.later(deliveryPromise);
              }
            }
          }
          return {
            revision: result.revision.revision,
            kind: result.revision.kind,
            headRevision: result.page.headRevision,
            agentSuggestOnly: result.page.agentSuggestOnly,
            ...(result.storageMode ? { storageMode: result.storageMode } : {}),
            ...(result.activeBlocks ? { activeBlocks: result.activeBlocks } : {}),
          };
        } catch (error) {
          if (error instanceof PageControlError && error.code === "page_revision_conflict") {
            throw new PageSessionConflict(Number(error.detail?.headRevision ?? 0), String(error.detail?.body ?? ""));
          }
          // Pending text stays in the session for the next commit the Space's plan admits.
          if (error instanceof PageControlError && COMMIT_REFUSALS.has(error.code)) {
            ports.broadcast(encodeNotice({ type: "error", code: error.code }));
          }
          throw error;
        }
      },
      blockShardsEnabled: () => Boolean(this.spaceId && isPageSessionBlockShardsEnabled(this.env, this.spaceId)),
      loadShards: (blockIds) => loadBlockShardsFromStorage(this.ctx.storage, blockIds),
      loadDocChunks: (count, gen) => loadByteChunksFromStorage(this.ctx.storage, DOC_UPDATE_CHUNK_STORAGE_PREFIX, count, gen),
      loadBaseBodyChunks: (count, gen) => loadByteChunksFromStorage(this.ctx.storage, BASE_BODY_CHUNK_STORAGE_PREFIX, count, gen),
      loadBlockManifestChunks: (count, gen) => loadByteChunksFromStorage(this.ctx.storage, BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX, count, gen),
      persist: async (state, shardDelta, docChunks, baseBodyChunks, blockManifestChunks) => {
        const nextDocChunkCount = docChunks?.length ?? 0;
        const nextDocChunkGen = state.docChunkGen;
        const nextBaseBodyChunkCount = baseBodyChunks?.length ?? 0;
        const nextBaseBodyChunkGen = state.baseBodyChunkGen;
        const nextManifestChunkCount = blockManifestChunks?.length ?? 0;
        const nextManifestChunkGen = state.blockManifestChunkGen;
        if (docChunks && nextDocChunkCount > 0) {
          await writeByteChunks(this.ctx.storage, DOC_UPDATE_CHUNK_STORAGE_PREFIX, docChunks, nextDocChunkGen);
        }
        if (baseBodyChunks && nextBaseBodyChunkCount > 0) {
          await writeByteChunks(this.ctx.storage, BASE_BODY_CHUNK_STORAGE_PREFIX, baseBodyChunks, nextBaseBodyChunkGen);
        }
        if (blockManifestChunks && nextManifestChunkCount > 0) {
          await writeByteChunks(this.ctx.storage, BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX, blockManifestChunks, nextManifestChunkGen);
        }
        const staleShardChunks = shardDelta
          ? await writeDirtyBlockShards(this.ctx.storage, shardDelta.dirtyShards)
          : [];
        // Atomic commit point: `"state"` flips to the new generation only after all new chunks & dirty shards landed.
        await this.ctx.storage.put("state", state);
        // Clean up superseded/removed shards and chunks strictly AFTER `"state"` commits.
        if (shardDelta && shardDelta.removedBlockIds.length > 0) {
          await deleteRemovedBlockShards(this.ctx.storage, shardDelta.removedBlockIds);
        }
        for (const stale of staleShardChunks) {
          await deleteSurplusByteChunks(this.ctx.storage, stale.prefix, 0, stale.count, stale.gen);
        }
        const docDeleteFrom = nextDocChunkGen && nextDocChunkGen !== this.persistedDocChunkGen ? 0 : nextDocChunkCount;
        await deleteSurplusByteChunks(
          this.ctx.storage,
          DOC_UPDATE_CHUNK_STORAGE_PREFIX,
          docDeleteFrom,
          this.persistedDocChunkCount,
          this.persistedDocChunkGen,
        );
        const baseDeleteFrom = nextBaseBodyChunkGen && nextBaseBodyChunkGen !== this.persistedBaseBodyChunkGen ? 0 : nextBaseBodyChunkCount;
        await deleteSurplusByteChunks(
          this.ctx.storage,
          BASE_BODY_CHUNK_STORAGE_PREFIX,
          baseDeleteFrom,
          this.persistedBaseBodyChunkCount,
          this.persistedBaseBodyChunkGen,
        );
        const manifestDeleteFrom = nextManifestChunkGen && nextManifestChunkGen !== this.persistedManifestChunkGen ? 0 : nextManifestChunkCount;
        await deleteSurplusByteChunks(
          this.ctx.storage,
          BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX,
          manifestDeleteFrom,
          this.persistedManifestChunkCount,
          this.persistedManifestChunkGen,
        );
        this.persistedDocChunkCount = nextDocChunkCount;
        this.persistedDocChunkGen = nextDocChunkGen;
        this.persistedBaseBodyChunkCount = nextBaseBodyChunkCount;
        this.persistedBaseBodyChunkGen = nextBaseBodyChunkGen;
        this.persistedManifestChunkCount = nextManifestChunkCount;
        this.persistedManifestChunkGen = nextManifestChunkGen;
      },
      send: (connectionId, data) => {
        for (const socket of this.ctx.getWebSockets()) {
          if ((socket.deserializeAttachment() as Attachment | null)?.connectionId === connectionId) {
            try { socket.send(data); } catch { /* closed; the close handler cleans up */ }
          }
        }
      },
      broadcast: (data, except) => {
        for (const socket of this.ctx.getWebSockets()) {
          const attachment = socket.deserializeAttachment() as Attachment | null;
          // A co-writer is told what it needs in its turns, not every keystroke.
          if (attachment?.connectionId === except || attachment?.coWriter) continue;
          try { socket.send(data); } catch { /* closed */ }
        }
      },
      closeConnection: (connectionId, code, reason) => {
        for (const socket of this.ctx.getWebSockets()) {
          if ((socket.deserializeAttachment() as Attachment | null)?.connectionId === connectionId) {
            try { socket.close(code, reason); } catch { /* closed */ }
          }
        }
      },
      wakeCoWriters: () => this.onPeopleTyped(),
      spaceLibraries: (principal, overrideBody) => loadSpaceLibraryCatalog(this.env, {
        spaceId: this.need("space"),
        principal: pagePrincipalFromSession(principal),
        override: { pageId: this.need("page"), body: overrideBody },
      }),
      runningPrograms: async () => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([this.programsSyncing, new Promise<void>((resolve) => { timer = setTimeout(resolve, 5_000); })]);
        clearTimeout(timer);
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

  /** After hibernation: reload session state and re-register surviving sockets. */
  private async ready(principal?: PageSessionPrincipal): Promise<void> {
    if (!this.rehydrated) {
      this.rehydrated = (async () => {
        const identity = await this.ctx.storage.get<{ spaceId: string; pageId: string }>("identity");
        if (identity) this.bind(identity.spaceId, identity.pageId);
        const sockets = this.ctx.getWebSockets();
        const first = (sockets[0]?.deserializeAttachment() as Attachment | null) ?? null;
        if (first) this.bind(first.spaceId, first.pageId);
        const persisted = await this.ctx.storage.get<PageSessionState>("state");
        this.persistedDocChunkCount = persisted?.docChunkCount ?? 0;
        this.persistedDocChunkGen = persisted?.docChunkGen;
        this.persistedBaseBodyChunkCount = persisted?.baseBodyChunkCount ?? 0;
        this.persistedBaseBodyChunkGen = persisted?.baseBodyChunkGen;
        this.persistedManifestChunkCount = persisted?.blockManifestChunkCount ?? 0;
        this.persistedManifestChunkGen = persisted?.blockManifestChunkGen;
        const persistedEditor = persisted?.editors?.length
          ? persisted.editors[persisted.editors.length - 1]?.principal
          : undefined;
        // Phase 3: With 0 sockets connected (e.g. `onAlarm()` or `/internal/block-shard-sync`
        // after hibernation), fall back to the persisted editor principal (or system rehydration
        // sentinel when persisted state already holds `base` + `update`) so uncommitted human
        // edits are never stranded in storage!
        const loader = first?.principal ?? principal ?? persistedEditor
          ?? (persisted ? { kind: "user" as const, id: "system:page-session-rehydrate", label: "system" } : undefined);
        if (loader && (persisted || sockets.length)) await this.session.ensureLoaded(loader, persisted ?? null);
        for (const socket of sockets) {
          const attachment = socket.deserializeAttachment() as Attachment | null;
          if (attachment) this.session.connect({ id: attachment.connectionId, principal: attachment.principal,
            canEdit: attachment.canEdit, coWriter: attachment.coWriter === true, streams: attachment.streams === true,
            acknowledged: attachment.acknowledged === true, reportsStart: attachment.reportsStart === true },
          { resumed: true });
        }
      })();
      this.rehydrated.catch(() => { this.rehydrated = null; });
    }
    await this.rehydrated;
    if (principal) await this.session.ensureLoaded(principal, await this.ctx.storage.get<PageSessionState>("state") ?? null);
  }

  private async scheduleAlarm(delay: number): Promise<void> {
    const at = Date.now() + delay;
    const current = await this.ctx.storage.getAlarm();
    if (current === null || current > at) await this.ctx.storage.setAlarm(at);
  }

  // Each event is one delivery invocation: what it publishes shares one budget.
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
      if (request.method === "POST" && url.pathname === "/internal/block-view-frame") {
        // Read-only cross-container block view update (`block_updated` / `block_placement_changed`).
        // Pushed ONLY to connected non-coWriter Human sockets whose userId is in `allowedUserIds`.
        // NEVER wakes co-writers (`wakeCoWriters()` / `onPeopleTyped()` is never called here).
        const body = await request.json<{ frame?: unknown; allowedUserIds?: unknown }>().catch(() => null);
        const result = deliverPageSessionBlockViewFrame(this.ctx.getWebSockets(), body);
        if (!result.ok) {
          return Response.json({ error: "Invalid block view frame" }, { status: 400 });
        }
        return Response.json(result);
      }
      if (request.method === "POST" && url.pathname === "/internal/block-shard-sync") {
        // Phase 3b-2 single-block sync from an external home-block edit (`xmatrix block edit`
        // or cross-container home edit). Skips dormant sessions without loading PostgreSQL.
        const body = await request.json<{
          spaceId?: string;
          pageId?: string;
          blockId?: string;
          entityVersion?: number;
          contentHash?: string;
          body?: string;
          authorLabel?: string;
        }>().catch(() => null);
        if (
          !body?.spaceId ||
          !body?.pageId ||
          !body?.blockId ||
          typeof body.entityVersion !== "number" ||
          typeof body.contentHash !== "string" ||
          typeof body.body !== "string"
        ) {
          return Response.json({ error: "Invalid block shard sync payload" }, { status: 400 });
        }
        if (!this.session.loaded && !(await this.ctx.storage.get("state"))) {
          return Response.json({ applied: false, reason: "session_inactive" });
        }
        this.bind(body.spaceId, body.pageId);
        await this.ready();
        const outcome = await this.session.applyExternalBlockEdit({
          blockId: body.blockId,
          entityVersion: body.entityVersion,
          contentHash: body.contentHash,
          body: body.body,
          authorLabel: body.authorLabel || "external",
        });
        return Response.json(outcome);
      }
      if (request.method === "POST" && url.pathname === "/internal/output") {
        const body = await request.json() as { spaceId: string; pageId: string;
          principal: PageSessionPrincipal; write: unknown };
        const write = parsePageOutputWrite(body.write);
        if (!write || body.principal?.kind !== "agent" || !body.principal.runProof) {
          return Response.json({ error: "Invalid page output" }, { status: 400 });
        }
        this.bind(body.spaceId, body.pageId);
        // Recheck the live Run and Page permission on every delivery, including
        // retries. A receipt and a marker never grant access to a page.
        const page = await pages(this.env).access({ requestId: crypto.randomUUID(), spaceId: body.spaceId,
          pageId: body.pageId, principal: pagePrincipalFromSession(body.principal) });
        if (!page.canEdit || page.agentSuggestOnly) {
          return Response.json({ error: "The page does not allow live Agent output" }, { status: 403 });
        }
        await this.ctx.storage.put("identity", { spaceId: body.spaceId, pageId: body.pageId });
        await this.ready(body.principal);
        const receipt = await this.session.output(body.principal, write);
        if (this.session.hasPendingEdits) {
      await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
      await this.scheduleAlarm(COMMIT_IDLE_MS);
    }
        return Response.json(receipt);
      }
      if (request.method === "POST" && url.pathname === "/internal/ticket") {
        const body = await request.json() as Ticket & { ticket: string };
        this.bind(body.spaceId, body.pageId);
        await this.ctx.storage.put("identity", { spaceId: body.spaceId, pageId: body.pageId });
        for (const [key, ticket] of this.tickets) if (ticket.expiresAt < Date.now()) this.tickets.delete(key);
        // A ticket may hold the complete first input until its socket opens.
        // TTL alone does not bound memory when a caller keeps requesting tickets.
        if (this.tickets.size >= MAX_CONNECTIONS) {
          return Response.json({ error: "Too many pending page connections" }, { status: 503 });
        }
        this.tickets.set(body.ticket, { spaceId: body.spaceId, pageId: body.pageId, principal: body.principal,
          canEdit: body.canEdit, ...(body.coWriter === true ? { coWriter: true } : {}),
          ...(body.coWriter === true && body.streams === true ? { streams: true } : {}),
          ...(body.coWriter === true && !body.streams && body.acknowledged === true ? { acknowledged: true } : {}),
          ...(body.coWriter === true && !body.streams && body.reportsStart === true ? { reportsStart: true } : {}),
          ...(body.acknowledged === true && typeof body.initialInput === "string" ? { initialInput: body.initialInput } : {}),
          expiresAt: Date.now() + TICKET_TTL_MS });
        return Response.json({ ok: true });
      }
      if (url.pathname === "/ws") return await this.accept(request);
      if (request.method === "POST" && url.pathname === "/internal/edit") {
        const body = await request.json() as { spaceId: string; pageId: string; principal: PageSessionPrincipal;
          baseRevision: number; body: string; conversationIds: string[]; removePrograms?: string[];
          cursorAnchor?: PageEditCursorAnchor | null };
        this.bind(body.spaceId, body.pageId);
        await this.ctx.storage.put("identity", { spaceId: body.spaceId, pageId: body.pageId });
        await this.ready(body.principal);
        try {
          const result = await this.session.submitEdit(body.principal, body);
          await this.settle();
          // The programs this revision changed are started before its writer is answered, so the answer can say when
          // they were not. A sync of many programs is not waited out: it goes on, owed, and the writer is answered.
          let waited: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([
            Promise.all([this.programsSyncing, this.factsSyncing]),
            new Promise<void>(resolve => { waited = setTimeout(resolve, PROGRAMS_ANSWER_MS); }),
          ]);
          clearTimeout(waited);
          if (this.programsProblem && Array.isArray(result.scheduleProblems)) {
            result.scheduleProblems.push({ source: "```norn run", problem:
              `The page's programs could not be brought up to date just now (${this.programsProblem}). xMatrix tries again by itself; check with xmatrix page read.` });
          } else if (this.programsFound?.key === this.programsSynced && Array.isArray(result.scheduleProblems)) {
            // What the sync of the text as it now stands found that the text alone cannot say.
            result.scheduleProblems.push(...this.programsFound.problems);
          }
          this.later(this.summaryDue());
          return Response.json(result);
        } catch (error) {
          if (error instanceof PageSessionConflict) {
            return Response.json({ error: error.message, code: "page_revision_conflict",
              detail: { headRevision: error.headRevision, body: error.body } }, { status: 409 });
          }
          if (error instanceof PageSessionProgramGuardError) {
            return Response.json({ error: error.message, code: "page_program_edit_blocked",
              detail: { violations: error.violations } }, { status: 422 });
          }
          if (error instanceof PageSessionBloatGrowthError) {
            return Response.json({ error: error.message, code: error.code, detail: error.detail }, { status: 422 });
          }
          throw error;
        }
      }
      if (request.method === "POST" && url.pathname === "/internal/seed") {
        // A page just made from the document its author is writing: the session starts from that
        // document, which their editor goes on syncing. Only a session that never loaded takes one.
        const body = await request.json() as { spaceId: string; pageId: string; principal: PageSessionPrincipal;
          document: string };
        this.bind(body.spaceId, body.pageId);
        await this.ctx.storage.put("identity", { spaceId: body.spaceId, pageId: body.pageId });
        await this.ready();
        if (this.session.loaded || await this.ctx.storage.get("state")) return Response.json({ seeded: false });
        await this.session.ensureLoaded(body.principal, null, base64UrlDecodeBytes(body.document));
        return Response.json({ seeded: true });
      }
      if (request.method === "POST" && url.pathname === "/internal/summary-ended") {
        const body = await request.json() as { spaceId: string; pageId: string; requestId: string };
        this.bind(body.spaceId, body.pageId);
        await this.summaryStarting;
        const running = await this.ctx.storage.get<SummaryExecution>("summary");
        if (running?.requestId === body.requestId) await this.ctx.storage.put("summary", { ...running, ended: true });
        // The page may have moved on while that one ran: the next one reads the new head.
        this.later(this.summaryDue());
        return Response.json({ ok: true });
      }
      if (request.method === "POST" && url.pathname === "/internal/view") {
        const body = await request.json() as {
          principal: PageSessionPrincipal;
          blockId: string;
          activity?: "viewing" | "editing" | "writing";
          commentId?: string;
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
      if (request.method === "POST" && url.pathname === "/internal/reload") {
        const body = await request.json() as { principal: PageSessionPrincipal; agentSuggestOnly?: boolean;
          redact?: { needle: string; replacement: string }; replace?: boolean };
        // A session kept in storage must adopt the change too, even with nobody connected,
        // or it would bring back what was promoted over or redacted when it next loads.
        if (!this.session.loaded && !(await this.ctx.storage.get("state"))) return Response.json({ ok: true });
        await this.ready(body.principal);
        if (typeof body.agentSuggestOnly === "boolean") await this.session.setAgentSuggestOnly(body.agentSuggestOnly);
        else await this.session.reload(body.principal, {
          ...(body.redact ? { redact: body.redact } : {}),
          ...(body.replace ? { replace: true } : {}),
        });
        return Response.json({ ok: true });
      }
      if (request.method === "POST" && url.pathname === "/internal/co-write-undo") {
        const body = await request.json() as { spaceId: string; pageId: string; principal: PageSessionPrincipal;
          conversationId: string };
        this.bind(body.spaceId, body.pageId);
        if (!this.ctx.getWebSockets().length) return Response.json({ outcome: "nothing" });
        await this.ready(body.principal);
        const outcome = this.session.loaded ? this.session.undoCoWriting(body.conversationId, body.principal.label) : "nothing";
        if (this.session.hasPendingEdits) {
      await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
      await this.scheduleAlarm(COMMIT_IDLE_MS);
    }
        return Response.json({ outcome });
      }
      if (request.method === "GET" && url.pathname === "/internal/presence") {
        if (!this.ctx.getWebSockets().length) return Response.json({ present: [] });
        await this.ready();
        return Response.json({ present: this.session.loaded ? this.session.present() : [] });
      }
      if (request.method === "POST" && url.pathname === "/internal/revalidate") {
        await this.revalidateOpenSockets();
        return Response.json({ ok: true });
      }
      if (request.method === "POST" && url.pathname === "/internal/remove") {
        const body = await request.json() as { spaceId: string; pageId: string; principal: PageSessionPrincipal };
        this.bind(body.spaceId, body.pageId);
        return Response.json(await this.remove(body.principal));
      }
      if (request.method === "POST" && url.pathname === "/internal/purge") {
        this.tickets.clear();
        this.channelBlockHost = null;
        this.channelDocumentHost = null;
        this.rehydrated = null;
        this.persistedDocChunkCount = 0;
        this.persistedDocChunkGen = undefined;
        this.persistedBaseBodyChunkCount = 0;
        this.persistedBaseBodyChunkGen = undefined;
        this.persistedManifestChunkCount = 0;
        this.persistedManifestChunkGen = undefined;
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
      // The Hub's console logs are not always kept, so the editor sees what failed.
      const reason = error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 300) : "unknown error";
      return Response.json({ error: `Page session failed (${reason})`, code: "page_session_failed" },
        { status: 500 });
    }
  }

  private async accept(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
    const ticketValue = request.headers.get("x-xmatrix-page-ticket") ?? "";
    const ticket = this.tickets.get(ticketValue);
    this.tickets.delete(ticketValue);
    if (!ticket || ticket.expiresAt < Date.now()) return new Response("Invalid page session ticket", { status: 401 });
    if (this.ctx.getWebSockets().length >= MAX_CONNECTIONS) return new Response("Page session is full", { status: 503 });
    await this.ready(ticket.principal);
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    const attachment: Attachment = { connectionId: crypto.randomUUID(), spaceId: ticket.spaceId,
      pageId: ticket.pageId, principal: ticket.principal, canEdit: ticket.canEdit,
      ...(ticket.coWriter ? { coWriter: true } : {}), ...(ticket.streams ? { streams: true } : {}),
      ...(ticket.acknowledged ? { acknowledged: true } : {}),
      ...(ticket.reportsStart ? { reportsStart: true } : {}) };
    server.serializeAttachment(attachment);
    this.ctx.acceptWebSocket(server);
    if (attachment.coWriter && attachment.principal.conversationId) this.waking.delete(attachment.principal.conversationId);
    this.session.connect({ id: attachment.connectionId, principal: attachment.principal, canEdit: attachment.canEdit,
      coWriter: attachment.coWriter === true, streams: attachment.streams === true,
      acknowledged: attachment.acknowledged === true, reportsStart: attachment.reportsStart === true,
      initialInput: ticket.initialInput });
    await this.scheduleAlarm(REVALIDATE_MS);
    const protocol = request.headers.get("sec-websocket-protocol")?.split(",")[0]?.trim();
    return new Response(null, { status: 101, webSocket: client,
      ...(protocol ? { headers: { "sec-websocket-protocol": protocol } } : {}) });
  }

  private async onSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (isChannelBlockSocket(socket)) {
      await this.getChannelBlockHost().onSocketMessage(socket, message);
      return;
    }
    if (isChannelDocumentSocket(socket)) {
      await this.getChannelDocumentHost().onSocketMessage(socket, message);
      return;
    }
    const attachment = socket.deserializeAttachment() as Attachment | null;
    if (!attachment || typeof message === "string") return;
    await this.ready();
    try {
      this.session.receive(attachment.connectionId, new Uint8Array(message));
    } catch {
      socket.close(1003, "Invalid page session frame");
      return;
    }
    this.later(
      this.session.flushPersist().catch((error: unknown) => {
        captureServerErrorDiagnostic("page.session.persist", error, { pageId: this.pageId ?? undefined });
      }),
    );
    if (this.session.hasPendingEdits) {
      await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
      await this.scheduleAlarm(COMMIT_IDLE_MS);
    }
  }

  private async onSocketClose(socket: WebSocket): Promise<void> {
    if (isChannelBlockSocket(socket)) {
      await this.getChannelBlockHost().onSocketClose(socket);
      return;
    }
    if (isChannelDocumentSocket(socket)) {
      await this.getChannelDocumentHost().onSocketClose(socket);
      return;
    }
    const attachment = socket.deserializeAttachment() as Attachment | null;
    await this.ready();
    if (attachment) this.session.disconnect(attachment.connectionId);
    // Ensure any in-flight keystroke snapshot finishes persisting before settle()
    // so a refused or transient commit failure cannot lose the last edit on eviction.
    if (typeof this.session.flushPersist === "function") {
      await this.session.flushPersist().catch((error: unknown) => {
        captureServerErrorDiagnostic("page.session.persist", error, { pageId: this.pageId ?? undefined });
      });
    }
    await this.settle();
    // The last person leaving is when a page they edited gets its summary.
    this.later(this.summaryDue(socket));
  }

  /**
   * Starts the page's summary when its head has none, nobody is editing it by
   * hand and no summary is already being written. A person in the editor
   * commits every few seconds, so their page is summarised once, when the
   * last of them leaves; an Agent's edit is summarised at once. One at a time:
   * a change during a summary is picked up when that summary ends.
   */
  /**
   * The page's programs are its `norn run` blocks: a revision that changed
   * them is synced as whoever wrote it, after the commit, one sync at a time.
   * The event that committed the revision waits for its sync, so the sync runs
   * while the session is certainly alive, and whoever saved is told when the
   * programs could not be started.
   */
  private programsSynced: string | null = null;
  private programsSyncing: Promise<void> = Promise.resolve();
  private factsSyncing: Promise<void> = Promise.resolve();
  /** Why the page's programs are not yet what its text says; null once a sync succeeded. */
  private programsProblem: string | null = null;
  /** What the last sync that succeeded found wrong with blocks, for the text it synced (`key`). */
  private programsFound: { key: string; problems: PageScheduleProblem[] } | null = null;

  private factsChanged(principal: PageSessionPrincipal): void {
    const editorConversationId = principal.kind === "agent" ? principal.conversationId : undefined;
    this.factsSyncing = this.factsSyncing.then(() =>
      syncPageFacts(this.env, {
        spaceId: this.need("space"),
        pageId: this.need("page"),
        ...(editorConversationId ? { editorConversationId } : {}),
      }).catch((error: unknown) => {
        captureServerErrorDiagnostic("page.facts.sync", error, { pageId: this.pageId ?? undefined });
      }));
    this.later(this.factsSyncing);
  }

  private programsChanged(principal: PageSessionPrincipal, body: string): void {
    // The first revision this session commits is synced whatever it holds: a block removed while
    // the session was away is seen only by reading the page's programs. After that, only a change syncs.
    const key = pageProgramsKey(body);
    if (key === this.programsSynced) return;
    const userId = principal.kind === "agent" ? principal.ownerUserId ?? "" : principal.id;
    if (!userId) return;
    this.programsSynced = key;
    this.programsSyncing = this.programsSyncing.then(() => this.syncPrograms(userId, 0));
    this.later(this.programsSyncing);
  }

  /**
   * Makes the page's programs what its saved text says. What is owed is
   * stored before the work and cleared only when it is done, with an alarm
   * set: a sync that failed, that hung, or that the session did not live to
   * finish is made again from the alarm until it succeeds. Syncing twice
   * starts nothing twice. Never rejects.
   */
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
      // The next revision that touches a program syncs again, and so does the alarm.
      this.programsSynced = null;
      this.programsProblem = error instanceof Error ? error.message : String(error);
      captureServerErrorDiagnostic("page.programs.sync", error, { pageId: this.pageId ?? undefined, attempt });
      await this.scheduleAlarm(Math.min(PROGRAMS_RETRY_MS * 2 ** Math.min(attempt, 6), 15 * 60_000)).catch(() => undefined);
    } finally {
      clearTimeout(timer);
    }
  }

  /** The sync a session owes from before: one that failed, or one it did not live to finish. */
  private async programsOwed(): Promise<void> {
    const due = await this.ctx.storage.get<ProgramsDue>("programsDue");
    if (!due) return;
    this.programsSyncing = this.programsSyncing.then(async () => {
      // A sync made meanwhile, by a newer revision, has settled what was owed.
      if (await this.ctx.storage.get<ProgramsDue>("programsDue")) await this.syncPrograms(due.userId, due.attempt + 1);
    });
    await this.programsSyncing;
  }

  /** Work that outlives the call that started it; a test's context may not retain it. */
  private later(task: Promise<unknown>): void {
    try { this.ctx.waitUntil(task); } catch { void task; }
  }

  private summaryDue(leaving?: WebSocket): Promise<void> {
    if (this.summaryStarting) return this.summaryStarting.then(() => this.summaryDue(leaving));
    this.summaryStarting = this.startSummaryDue(leaving).finally(() => { this.summaryStarting = null; });
    return this.summaryStarting;
  }

  private async startSummaryDue(leaving?: WebSocket): Promise<void> {
    try {
      if (!this.spaceId || !this.pageId) return;
      if (this.people(leaving)) return;
      const last = await this.ctx.storage.get<SummaryExecution>("summary");
      if (last && !last.ended && Date.now() - last.startedAt < SUMMARY_EXECUTION_MS) return;
      const started = await startPageSummary(this.env, { spaceId: this.spaceId, pageId: this.pageId,
        ...(last ? { triedRevision: last.revision } : {}) });
      if (started.started) {
        await this.ctx.storage.put("summary", { requestId: started.requestId, revision: started.revision,
          startedAt: Date.now() } satisfies SummaryExecution);
      }
    } catch (error) {
      captureServerErrorDiagnostic("page.summary.start", error, { pageId: this.pageId ?? undefined });
    }
  }

  /** Whether a person (not an Agent's co-writer) is on the page, besides one leaving. */
  private people(leaving?: WebSocket): boolean {
    return this.ctx.getWebSockets().some((socket) => {
      const attachment = socket.deserializeAttachment() as Attachment | null;
      return socket !== leaving && attachment !== null && isPerson(attachment);
    });
  }

  /**
   * A person typed. Co-writing stays until they stop it (pages-live-document.md §4.2). An Agent that is
   * not on the page — asleep, or told to leave by an older Hub — is woken, once, until its socket arrives.
   */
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
      const attachment = socket.deserializeAttachment() as Attachment | null;
      const conversationId = attachment?.coWriter ? attachment.principal.conversationId : undefined;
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
      due = await pages(this.env).coWritersToWake({ requestId: crypto.randomUUID(), spaceId: this.spaceId,
        pageId: this.pageId });
    } catch (error) {
      captureServerErrorDiagnostic("page.co_writers.list", error, { pageId: this.pageId ?? undefined });
      return;
    }
    for (const co of due) {
      if (present.has(co.conversationId) || this.waking.has(co.conversationId)) continue;
      // Reserved before the await: the socket can arrive while the tell is in flight, and that arrival
      // clears the reservation. Adding it afterwards would hide a co-writer that had already joined.
      this.waking.add(co.conversationId);
      try {
        if (co.ended) await pages(this.env).reopenCoWriting({ requestId: crypto.randomUUID(), spaceId: this.spaceId,
          pageId: this.pageId, conversationId: co.conversationId });
        await tellPageCoWriter(this.env, { spaceId: this.spaceId, pageId: this.pageId, conversationId: co.conversationId,
          userId: co.startedByUserId, active: true });
      } catch (error) {
        this.waking.delete(co.conversationId);
        captureServerErrorDiagnostic("page.co_writers.wake", error, {
          pageId: this.pageId ?? undefined,
          conversationId: co.conversationId,
        });
        continue;
      }
      if (this.connectedCoWriters().has(co.conversationId)) this.waking.delete(co.conversationId);
    }
  }


  /**
   * With nobody connected, commit. The document keeps its CRDT identity in
   * storage, so a client that reconnects later with its own replica merges
   * into the same document instead of a fresh copy of the same text.
   */
  private async settle(options?: { skipCommit?: boolean; retryTransient?: boolean }): Promise<void> {
    if (this.ctx.getWebSockets().length) return;
    let retryTransient = options?.retryTransient ?? false;
    if (!options?.skipCommit) {
      retryTransient = await this.commitPending();
    }
    // A Hub that used to end co-writing when people left may still have that alarm stored.
    await this.ctx.storage.delete("peopleLeft");
    if (this.session.hasPendingEdits && retryTransient) {
      const retries = (await this.ctx.storage.get<number>(PAGE_COMMIT_RETRY_KEY)) ?? 0;
      if (retries < PAGE_COMMIT_RETRY_MAX_ATTEMPTS) {
        const delayMs = PAGE_COMMIT_RETRY_BASE_MS * (2 ** retries);
        await this.ctx.storage.put(PAGE_COMMIT_RETRY_KEY, retries + 1);
        await this.scheduleAlarm(delayMs);
        return;
      }
    }
    await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
    if (!(await this.ctx.storage.get("programsDue"))) await this.ctx.storage.deleteAlarm();
  }

  /**
   * A refused commit (no Agent credits left, a Free allowance used up, a page
   * over its size) keeps its edits pending for a later commit; it never stops
   * the alarm that re-authorizes open connections.
   * Returns `true` only when a transient failure should be retried via bounded alarm backoff.
   */
  private async commitPending(): Promise<boolean> {
    let transient = false;
    try {
      await this.session.commit();
      await this.ctx.storage.delete(PAGE_COMMIT_RETRY_KEY);
    } catch (error) {
      const permanentRefusal =
        error instanceof PageControlError
        && error.status < 500
        && error.status !== 408
        && error.status !== 429;
      if (!permanentRefusal) {
        transient = true;
        captureServerErrorDiagnostic("page.session.commit", error, { pageId: this.pageId ?? undefined });
      }
    }
    // The event that committed waits for the programs and facts the revision changed.
    await Promise.all([this.programsSyncing, this.factsSyncing]);
    return transient;
  }

  /**
   * Removes the page in the session's write order. The removal's intent,
   * with who asked for it, is stored first; the session's storage is dropped
   * only once PostgreSQL confirms the page row is gone. A retry or the alarm
   * resumes an interrupted removal from its intent.
   */
  private async remove(principal: PageSessionPrincipal): Promise<{ removed: boolean }> {
    await this.ctx.storage.put({ identity: { spaceId: this.need("space"), pageId: this.need("page") },
      removing: { principal } });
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
    // The fired alarm is spent; one set above for co-writing that waits to end may come sooner.
    if (this.ctx.getWebSockets().length) await this.scheduleAlarm(REVALIDATE_MS);
    else await this.settle({ skipCommit: true, retryTransient: commitRetryTransient });
  }

  // Access changes reach open connections: re-authorize each distinct principal.
  // Access is the read check without the page's text, which a verdict never needs.
  private async revalidateOpenSockets(): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) return;
    const repository = pages(this.env);
    const verdicts = new Map<string, { canRead: boolean; canEdit: boolean }>();
    for (const socket of sockets) {
      const attachment = socket.deserializeAttachment() as Attachment | null;
      if (!attachment) continue;
      const key = `${attachment.principal.kind}:${attachment.principal.id}:${attachment.principal.runProof?.runId ?? ""}`;
      if (!verdicts.has(key)) {
        try {
          const { canEdit } = await repository.access({ requestId: crypto.randomUUID(), spaceId: attachment.spaceId,
            pageId: attachment.pageId, principal: pagePrincipalFromSession(attachment.principal) });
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
        this.session.disconnect(attachment.connectionId);
        continue;
      }
      if (verdict.canEdit !== attachment.canEdit) {
        socket.serializeAttachment({ ...attachment, canEdit: verdict.canEdit });
        this.session.setCanEdit(attachment.connectionId, verdict.canEdit);
      }
    }
  }
}

/** A person on the page, as against an Agent's runtime co-writing it. */
function isPerson(attachment: Attachment): boolean {
  return attachment.principal.kind === "user" && attachment.coWriter !== true;
}
