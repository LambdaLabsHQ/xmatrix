import {
  buildAgentAwarenessPayloadJson, buildPageNoticeJson, buildPageScheduleProblemsJson, computePagePresentJson,
  filterPagePeopleJson, filterPersistedPageAgentsJson, formatBloatGrowthErrorMessageJson, formatProgramGuardMessageJson,
  isCoWriterUnchangedReconnect, isNativeOutputConnectionJson, mergeAgentAwarenessStateJson, nextAgentAwarenessClock,
  pageAgentClientId, pageCoWriterRunKey, pagePrincipalKey, planCoWriterDisconnectAwarenessJson, planCoWriterSendJson,
  planDropOutdatedAwarenessJson, planPageCommitAttributionJson, planPageOutputApplyPreJson, planPageOutputPrecheckJson,
  planPagePersistChunkingJson, planPagePgHeadReconcile, planPageReloadJson, planPageRestoreMigration,
  planPageShardRestoreJson, planPageSubmitEditBloatJson, planPageSyncReceiveJson, planRenewAgentsJson,
  principalSubjectToWriteBudget, shouldDispatchCoWriterSocketReply, updateSeenCoWritersJson,
} from "#mbt/session_core";
import { LiveDocumentEdits, liveIdentity } from "./document-live-edits";
import type { StoredPageBlock } from "@xmatrix/db";
import { memoryPageWriteBudgetDecision } from "@xmatrix/core-mbt";
import {
  PAGE_AGENT_INK_MS, PAGE_BODY_SAFETY_MAX_BYTES, PAGE_DOCUMENT_FRAGMENT, PAGE_MESSAGE_AWARENESS,
  PAGE_MESSAGE_CO_WRITE, PAGE_MESSAGE_NOTICE, PAGE_MESSAGE_SYNC, PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
  PAGE_SESSION_META_MAP, PAGE_WRITE_BUDGET, isDuplicatedFullPageCorruption, measurePageWriteBudget,
  mergePageConverging, mergePageText, mergePageWords, pageAuthorColor, pageChangedBlocks,
  pageRemovedSections, pageSchedules, parsePageCoWriteReply, shieldLoneSurrogatesInString,
  unshieldLoneSurrogatesInValue, utf8ByteLength, type PageCoWriteRequest, type PageEditCursorAnchor,
  type PageEditResult,
} from "@xmatrix/protocol";
import {
  DEFAULT_MONOLITHIC_UPDATE_LIMIT_BYTES, MAX_INLINE_BLOCK_MANIFEST_BYTES, PageBlockShardStore,
  concatByteChunks, splitBytesIntoChunks, type BlockShardManifest, type BlockShardPersistDelta,
  type ExternalBlockEditInput, type ExternalBlockEditOutcome, type PersistedBlockShard,
} from "./page-block-shards";
import {
  canonicalPageMarkdown, markdownToPageDoc, pageDocBlockAt, pageDocBlocks, pageDocToMarkdown, pageSchema,
  preserveLiveEmptyParagraphs,
} from "@xmatrix/protocol/page-document";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { Selection } from "prosemirror-state";
import { absolutePositionToRelativePosition, initProseMirrorDoc, updateYFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { guardRunningNornBlocks, nornBlocks, nornFactBlocks, nornLibBlocks, nornProgramProblems, pageFactsKey, type NornEditGuardViolation, type SpaceLibraryCatalog } from "./norn-host";
import { PageCoWriter, type PageCoWriterHost, type PageCoWriterPerson } from "./page-co-writer";
import type { PageCoWriteObservation } from "./page-co-write-timing";
import { finishStoredTyping, type PageStoredTypingState } from "./page-stored-typing";
import { PageOutputReceipts, type PageOutputWrite, type PageOutputReceipt, type StoredPageOutputReceipt } from "./page-output-receipts";

export { PAGE_DOCUMENT_FRAGMENT, PAGE_MESSAGE_AWARENESS, PAGE_MESSAGE_NOTICE, PAGE_MESSAGE_SYNC, PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE };

const LEGACY_MARKDOWN_TEXT = "markdown";
const AGENT_RENEW_MS = 15_000;

function pageCoreCall<T>(fn: (s: string) => string, payload: unknown): T {
  let s = false;
  const out = JSON.parse(fn(JSON.stringify(payload, (_k, v) => typeof v === "string" ? (({ text, shielded }) => { if (shielded) s = true; return text; })(shieldLoneSurrogatesInString(v)) : v))) as T;
  return s ? unshieldLoneSurrogatesInValue(out) : out;
}

export interface PageSessionPrincipal {
  kind: "user" | "agent"; id: string; label: string; harness?: string; system?: true; authorId?: string;
  application?: import("@xmatrix/protocol").ExternalAppSource;
  runProof?: { runId: string; instanceId: string; executionKey: string };
  ownerUserId?: string; conversationId?: string;
}

export interface PageHead {
  crdtState?: Uint8Array; revision: number; body: string; agentSuggestOnly: boolean;
  storageMode?: "legacy" | "blocks"; blocks?: readonly StoredPageBlock[];
}

export interface PageCommitInput {
  treeEdits?: LiveDocumentEdits["edits"]; baseRevision: number; body: string; previousBody?: string;
  conversationIds: string[];
  coAuthors: Array<{ kind: "user" | "agent"; id: string; label: string; ownerUserId?: string; harness?: string; system?: true }>;
  blockIds: string[]; factsChanged?: boolean; fromLiveSocket?: boolean; cursorAnchor?: PageEditCursorAnchor | null;
}

export class PageSessionConflict extends Error {
  constructor(readonly headRevision: number, readonly body: string) {
    super("The page changed since you read it in a way that overlaps your edit; merge into the current text and retry");
  }
}

export class PageSessionProgramGuardError extends Error {
  constructor(readonly violations: readonly NornEditGuardViolation[]) {
    super(formatProgramGuardMessageJson(JSON.stringify(violations)));
  }
}

export class PageSessionBloatGrowthError extends Error {
  readonly code = "page_bloat_growth_blocked" as const;
  constructor(readonly detail: {
    readonly sectionId?: string; readonly sectionTitle?: string;
    readonly beforeChars: number; readonly afterChars: number;
    readonly pageBeforeChars: number; readonly pageAfterChars: number;
  }) {
    super(formatBloatGrowthErrorMessageJson(JSON.stringify(detail)));
  }
}

export interface PendingEditor { principal: PageSessionPrincipal; seq: number }
export interface SeenCoWriter { key: string; bodyHash: string; at: number }
export interface RestingAgent { clientId: number; state: Record<string, unknown>; at: number }

export interface PageSessionState {
  base: PageHead; update: Uint8Array; editors: PendingEditor[]; editSeq: number;
  typing?: Array<{ clientId: number; state: PageStoredTypingState }>;
  writing?: Array<{ shown: string; target: string }>;
  agents?: RestingAgent[]; outputs?: StoredPageOutputReceipt[]; coWriters?: SeenCoWriter[];
  docChunkCount?: number; docChunkGen?: string; baseBodyChunkCount?: number; baseBodyChunkGen?: string;
  docEpoch?: string; shardMode?: "blocks"; blockManifest?: BlockShardManifest;
  blockManifestChunkCount?: number; blockManifestChunkGen?: string;
}

export interface PageSessionPorts {
  observeCoWriting?(principal: PageSessionPrincipal, event: PageCoWriteObservation): void;
  loadHead(principal: PageSessionPrincipal): Promise<PageHead>;
  loadHeadMeta?(principal: PageSessionPrincipal): Promise<{ revision: number; agentSuggestOnly: boolean } | null>;
  loadRevision(principal: PageSessionPrincipal, revision: number): Promise<string>;
  commit(principal: PageSessionPrincipal, input: PageCommitInput): Promise<PageSessionCommit>;
  persist(
    state: PageSessionState, shardDelta?: BlockShardPersistDelta, docChunks?: readonly Uint8Array[],
    baseBodyChunks?: readonly Uint8Array[], blockManifestChunks?: readonly Uint8Array[],
  ): Promise<void>;
  loadDocChunks?(count: number, gen?: string): Promise<Uint8Array[] | null>;
  loadBaseBodyChunks?(count: number, gen?: string): Promise<Uint8Array[] | null>;
  loadBlockManifestChunks?(count: number, gen?: string): Promise<Uint8Array[] | null>;
  loadShards?(blockIds: readonly string[]): Promise<ReadonlyMap<string, PersistedBlockShard>>;
  blockShardsEnabled?(): boolean;
  monolithicUpdateLimitBytes?: number;
  send(connectionId: string, data: Uint8Array): void;
  broadcast(data: Uint8Array, exceptConnectionId?: string): void;
  closeConnection?(connectionId: string, code: number, reason: string): void;
  wakeCoWriters?(): void;
  spaceLibraries?(principal: PageSessionPrincipal, overrideBody: string): Promise<SpaceLibraryCatalog>;
  runningPrograms?(): Promise<ReadonlyArray<{ name: string }>>;
}

export type PageSessionCommit = Omit<PageEditResult, "removedSections" | "scheduleProblems"> & {
  agentSuggestOnly: boolean; storageMode?: "legacy" | "blocks"; activeBlocks?: readonly StoredPageBlock[];
};

export interface PageSessionPresent {
  name: string; color: string; kind: "user" | "agent";
  activity: string | null; blockId: string | null; conversationId: string | null;
}

export interface PageSessionConnection {
  id: string; principal: PageSessionPrincipal; canEdit: boolean;
  coWriter?: boolean; streams?: boolean; acknowledged?: boolean; reportsStart?: boolean; initialInput?: string;
}

const principalKey = (p: PageSessionPrincipal): string => pagePrincipalKey(p.kind, p.id);

function coWriterRunKey(p: PageSessionPrincipal): string | null {
  const key = pageCoWriterRunKey(
    p.kind, p.id, Boolean(p.runProof), p.runProof?.runId ?? "", p.runProof?.executionKey ?? "",
    Boolean(p.conversationId), p.conversationId ?? "",
  );
  return key.length > 0 ? key : null;
}

function authoredAs<T>(doc: Y.Doc, clientId: number, change: () => T): T {
  const own = doc.clientID;
  doc.clientID = clientId;
  try { return change(); } finally { doc.clientID = own; }
}

function encodeFrame(msgType: number, json: string): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, msgType);
  encoding.writeVarString(encoder, json);
  return encoding.toUint8Array(encoder);
}

const encodeCoWrite = (request: PageCoWriteRequest): Uint8Array => encodeFrame(PAGE_MESSAGE_CO_WRITE, JSON.stringify(request));
export const encodeNotice = (notice: Record<string, unknown>): Uint8Array => encodeFrame(PAGE_MESSAGE_NOTICE, JSON.stringify(notice));
const encodeCoreNotice = (payload: Record<string, unknown>): Uint8Array => encodeFrame(PAGE_MESSAGE_NOTICE, buildPageNoticeJson(JSON.stringify(payload)));

export function pageFragmentMarkdown(fragment: Y.XmlFragment): string {
  return pageDocToMarkdown(yXmlFragmentToProseMirrorRootNode(fragment, pageSchema));
}

export function pageFragmentBlockCursor(fragment: Y.XmlFragment, blockId: string): Y.RelativePosition | null {
  if (fragment.length === 0) return null;
  try {
    const { doc, mapping } = initProseMirrorDoc(fragment, pageSchema);
    const trimmed = blockId.trim();
    let targetPos: number | null = null;
    if (trimmed) {
      const matched = pageDocBlocks(doc).find((block) => block.id === trimmed);
      if (matched) {
        const $pos = Selection.near(doc.resolve(Math.min(matched.pos + 1, doc.content.size)), 1).$head;
        targetPos = $pos.parent.isTextblock ? $pos.end() : $pos.pos;
      }
    }
    if (targetPos === null) {
      const $start = Selection.atStart(doc).$head;
      targetPos = $start.parent.isTextblock ? $start.end() : $start.pos;
    }
    return absolutePositionToRelativePosition(targetPos, fragment, mapping) as Y.RelativePosition;
  } catch {
    return null;
  }
}

export function setPageFragmentMarkdown(fragment: Y.XmlFragment, markdown: string, origin: unknown):
  { cursor: Y.RelativePosition | null; block: string; from?: Y.RelativePosition | null } {
  const doc = fragment.doc!;
  const before = yXmlFragmentToProseMirrorRootNode(fragment, pageSchema);
  const rawAfter = markdownToPageDoc(markdown);
  if (fragment.length > 0 && pageDocToMarkdown(before) === pageDocToMarkdown(rawAfter)) return { cursor: null, block: "" };
  const after = fragment.length > 0 ? preserveLiveEmptyParagraphs(before, rawAfter) : rawAfter;
  const start = before.content.findDiffStart(after.content);
  const end = before.content.findDiffEnd(after.content);
  if (start === null || !end) return { cursor: null, block: "" };
  const meta = { mapping: new Map(), isOMark: new Map() };
  doc.transact(() => updateYFragment(doc, fragment, after, meta), origin);
  const $end = Selection.near(after.resolve(Math.min(end.b, after.content.size)), -1).$head;
  const pos = $end.parent.isTextblock ? $end.end() : $end.pos;
  const $start = Selection.near(after.resolve(Math.min(start, end.b, after.content.size)), 1).$head;
  const first = $start.parent.isTextblock ? $start.start() : $start.pos;
  return {
    cursor: absolutePositionToRelativePosition(pos, fragment, meta.mapping),
    block: pageDocBlockAt(after, pos),
    from: absolutePositionToRelativePosition(Math.min(first, pos), fragment, meta.mapping),
  };
}

function extractUpdateLineageSummary(update: Uint8Array): { structCount: number; dsClients: number[]; structRefs: number[] } {
  const decoded = Y.decodeUpdate(update);
  const structRefs: number[] = [];
  for (const struct of decoded.structs) {
    structRefs.push(struct.id.client);
    const item = struct as { origin?: { client: number } | null; rightOrigin?: { client: number } | null; parent?: { client?: number } | string | null };
    if (item.origin) structRefs.push(item.origin.client);
    if (item.rightOrigin) structRefs.push(item.rightOrigin.client);
    if (item.parent && typeof item.parent === "object" && typeof item.parent.client === "number") structRefs.push(item.parent.client);
  }
  return { structCount: decoded.structs.length, dsClients: [...decoded.ds.clients.keys()], structRefs };
}

export class PageSession {
  doc!: Y.Doc;
  fragment!: Y.XmlFragment;
  awareness!: awarenessProtocol.Awareness;
  private base: PageHead | null = null;
  private readonly connections = new Map<string, PageSessionConnection>();
  private readonly connectionClients = new Map<string, Set<number>>();
  private readonly connectionLineage = new Map<string, "pending" | "verified" | "rejected">();
  private currentDocEpoch = "";
  private rebuiltLineage = false;
  private readonly editors = new Map<string, PendingEditor>();
  private editSeq = 0;
  private agentClocks = new Map<number, number>();
  private readonly resting = new Map<number, RestingAgent>();
  private readonly coWriters = new Map<string, PageCoWriter>();
  private readonly seenCoWriters = new Map<string, SeenCoWriter>();
  private readonly outputReceipts = new PageOutputReceipts();
  private readonly outputConnections = new Map<string, { expiresAt: number; notices: PageCoWriteRequest[]; source: string; turn: number; virtual: boolean }>();
  private readonly sourceOutputs = new Map<string, string>();
  private version = 0;
  private cached: { version: number; markdown: string } | null = null;
  private settledVersion = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private ended = false;
  private readonly blockShards = new PageBlockShardStore();
  private shardingActive = false;
  private shardsInSync = true;
  private staleShardIdsToClean: string[] = [];
  private persisting: Promise<void> | null = null;
  private persistPending = false;
  private committedIdentity?: ReturnType<typeof liveIdentity>;

  constructor(private readonly ports: PageSessionPorts) {
    this.attachDoc(new Y.Doc());
  }

  private attachDoc(doc: Y.Doc): void {
    const previousAwareness = this.awareness;
    const previousDoc = this.doc;
    const fragment = doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
    const awareness = new awarenessProtocol.Awareness(doc);
    clearInterval(awareness._checkInterval);
    awareness.setLocalState(null);
    this.doc = doc; this.fragment = fragment; this.awareness = awareness;
    this.connectionClients.clear(); this.cached = null; this.version++;
    if (previousAwareness) previousAwareness.destroy();
    if (previousDoc) previousDoc.destroy();
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (this.doc !== doc) return;
      this.version++;
      if (origin === "load") return;
      if (origin !== "external-block" && this.shardingActive) {
        this.shardsInSync = this.blockShards.syncFromWholeMarkdown(this.markdown(), origin) !== null;
      }
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, PAGE_MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      this.ports.broadcast(encoding.toUint8Array(encoder), typeof origin === "string" ? origin : undefined);
      if (typeof origin === "string") {
        const connection = this.connections.get(origin);
        if (connection) this.noteEditor(connection.principal);
      }
      const human = typeof origin === "string" && this.connections.get(origin)?.principal.kind === "user";
      for (const [id, writer] of this.coWriters) if (origin !== id) writer.othersEdited(human);
      if (human) this.ports.wakeCoWriters?.();
      if (origin !== "external-block") {
        void this.persist().catch((error: unknown) => console.warn("page session persist failed", { error: error instanceof Error ? error.message : String(error) }));
      }
    });
    awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      if (this.awareness !== awareness) return;
      const changed = [...added, ...updated, ...removed];
      if (typeof origin === "string" && this.connections.has(origin)) {
        const owned = this.connectionClients.get(origin) ?? new Set<number>();
        for (const id of [...added, ...updated]) owned.add(id);
        for (const id of removed) owned.delete(id);
        this.connectionClients.set(origin, owned);
        for (const writer of this.coWriters.values()) writer.othersMoved();
      }
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, PAGE_MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed));
      this.ports.broadcast(encoding.toUint8Array(encoder), typeof origin === "string" ? origin : undefined);
    });
  }

  private canCoWrite(connection: PageSessionConnection): boolean { return connection.canEdit && this.base?.agentSuggestOnly === false; }

  private refreshCoWriters(): void {
    for (const [id, writer] of this.coWriters) {
      const connection = this.connections.get(id);
      writer.setWritable(connection !== undefined && this.canCoWrite(connection));
    }
  }

  private setHead(head: PageHead): void {
    this.committedIdentity = liveIdentity(this.fragment);
    this.base = head;
    this.refreshCoWriters();
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  get loaded(): boolean { return this.base !== null; }
  get headRevision(): number | null { return this.base?.revision ?? null; }
  get docEpoch(): string { return this.currentDocEpoch; }
  get rebuiltFromMarkdown(): boolean { return this.rebuiltLineage; }
  get blockShardMode(): boolean { return this.shardingActive; }
  get blockShardOrder(): readonly string[] { return this.blockShards.blockOrder; }
  getBlockShardBody(blockId: string): string | null { return this.blockShards.getShardBody(blockId); }
  get hasPendingEdits(): boolean { return this.base !== null && this.version !== this.settledVersion; }

  private stampDocEpoch(epoch: string): void {
    this.currentDocEpoch = epoch;
    const meta = this.doc.getMap<string>(PAGE_SESSION_META_MAP);
    if (meta.get("docEpoch") !== epoch) this.doc.transact(() => { meta.set("docEpoch", epoch); }, "load");
  }

  private restorePersistedUpdate(update: Uint8Array, persistedEpoch?: string): void {
    Y.applyUpdate(this.doc, update, "load");
    this.currentDocEpoch = persistedEpoch || this.doc.getMap<string>(PAGE_SESSION_META_MAP).get("docEpoch") || crypto.randomUUID();
    this.rebuiltLineage = false;
  }

  private rebuildDocFromMarkdown(markdown: string): void {
    this.attachDoc(new Y.Doc());
    setPageFragmentMarkdown(this.fragment, markdown, "load");
    this.stampDocEpoch(crypto.randomUUID());
    this.rebuiltLineage = true;
  }

  private healDuplicatedLiveDoc(reason: "load" | "commit" | "submit_edit"): boolean {
    if (!this.base) return false;
    const live = this.markdown();
    if (live === this.base.body || !isDuplicatedFullPageCorruption(this.base.body, live)) return false;
    console.warn("page session healed duplicated live document", { reason, revision: this.base.revision, baseBytes: utf8ByteLength(this.base.body), liveBytes: utf8ByteLength(live) });
    this.editors.clear();
    this.rebuildDocFromMarkdown(this.base.body);
    if (this.shardingActive) this.blockShards.syncFromWholeMarkdown(this.base.body, "load");
    for (const [connectionId, connection] of this.connections) if (!connection.coWriter) this.rejectForeignLineage(connectionId);
    this.settle();
    return true;
  }

  private rejectForeignLineage(connectionId: string): void {
    this.connectionLineage.set(connectionId, "rejected");
    this.ports.send(connectionId, encodeCoreNotice({ type: "session-reset", reason: "crdt_lineage_mismatch", docEpoch: this.currentDocEpoch }));
    this.ports.closeConnection?.(connectionId, PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE, "Page session lineage reset");
  }

  private wantsBlockShards(storageMode?: "legacy" | "blocks"): boolean {
    return storageMode === "blocks" && this.ports.blockShardsEnabled?.() === true;
  }

  private reconcileShardsAfterCommit(storageMode: "legacy" | "blocks" | undefined, activeBlocks: readonly StoredPageBlock[] | undefined): void {
    if (storageMode === "blocks" && activeBlocks && this.ports.blockShardsEnabled?.() === true) {
      if (!this.shardingActive) { this.blockShards.seedFromBlocks(activeBlocks); this.shardingActive = true; }
      else this.blockShards.reconcileCommittedBlocks(activeBlocks);
      const live = this.markdown();
      this.shardsInSync = live === this.blockShards.reassembleMarkdown() || this.blockShards.syncFromWholeMarkdown(live, "post-commit") !== null;
    } else if (storageMode === "legacy" && this.shardingActive) {
      this.staleShardIdsToClean.push(...this.blockShards.blockOrder);
      this.blockShards.destroy();
      this.shardingActive = false;
      this.shardsInSync = true;
    }
  }

  markdown(): string {
    if (this.cached?.version !== this.version) this.cached = { version: this.version, markdown: pageFragmentMarkdown(this.fragment) };
    return this.cached.markdown;
  }

  private settle(): void { if (this.base && this.markdown() === this.base.body) this.settledVersion = this.version; }
  private canonical(head: PageHead): PageHead { return { ...head, body: canonicalPageMarkdown(head.body) }; }
  private noteEditor(principal: PageSessionPrincipal): void { this.editors.set(principalKey(principal), { principal, seq: ++this.editSeq }); }

  async ensureLoaded(principal: PageSessionPrincipal, persisted?: PageSessionState | null, seed?: Uint8Array): Promise<void> {
    if (this.base) return;
    await this.serial(async () => {
      if (this.base) return;
      if (persisted) {
        this.outputReceipts.restore(persisted.outputs ?? []);
        let needsPersist = false;
        if ((persisted.baseBodyChunkCount ?? 0) > 0) {
          const baseChunks = await this.ports.loadBaseBodyChunks?.(persisted.baseBodyChunkCount!, persisted.baseBodyChunkGen);
          if (baseChunks && baseChunks.length === persisted.baseBodyChunkCount) {
            persisted = { ...persisted, base: { ...persisted.base, body: new TextDecoder().decode(concatByteChunks(baseChunks)) } };
          } else {
            persisted = { ...persisted, base: this.canonical(await this.ports.loadHead(principal)) };
            needsPersist = true;
          }
        }
        let persistedUpdate: Uint8Array | null = persisted.update.byteLength > 0 ? persisted.update : null;
        if (!persistedUpdate && (persisted.docChunkCount ?? 0) > 0 && this.ports.loadDocChunks) {
          const chunks = await this.ports.loadDocChunks(persisted.docChunkCount!, persisted.docChunkGen);
          if (chunks && chunks.length === persisted.docChunkCount) {
            const combined = concatByteChunks(chunks);
            if (combined.byteLength > 0) persistedUpdate = combined;
          }
        }
        let blockManifest = persisted.blockManifest;
        if (!blockManifest && (persisted.blockManifestChunkCount ?? 0) > 0 && this.ports.loadBlockManifestChunks) {
          const manifestChunks = await this.ports.loadBlockManifestChunks(persisted.blockManifestChunkCount!, persisted.blockManifestChunkGen);
          if (manifestChunks && manifestChunks.length === persisted.blockManifestChunkCount) {
            try { blockManifest = JSON.parse(new TextDecoder().decode(concatByteChunks(manifestChunks))) as BlockShardManifest; }
            catch { blockManifest = undefined; }
          }
        }
        let restoredFromShards = false;
        if (persisted.shardMode === "blocks" && blockManifest) {
          const loadedShards = await this.ports.loadShards?.(blockManifest.order);
          restoredFromShards = Boolean(loadedShards && this.blockShards.restoreFromPersisted(blockManifest, loadedShards));
        }
        const shardPlan = pageCoreCall<{
          docSource: "persisted_update" | "rebuild_shards" | "load_fresh_head";
          syncShardsFromLive: boolean; seedShardsFromFreshHead: boolean; needsPersist: boolean;
        }>(planPageShardRestoreJson, {
          persistedShardModeBlocks: persisted.shardMode === "blocks", hasBlockManifest: Boolean(blockManifest),
          hasPersistedUpdate: Boolean(persistedUpdate), restoredFromShards, wantsBlockShards: this.wantsBlockShards(persisted.base.storageMode),
        });
        if (shardPlan.needsPersist) needsPersist = true;
        if (shardPlan.docSource === "persisted_update" && persistedUpdate) {
          this.restorePersistedUpdate(persistedUpdate, persisted.docEpoch);
        } else if (shardPlan.docSource === "rebuild_shards") {
          this.rebuildDocFromMarkdown(this.blockShards.reassembleMarkdown());
        } else {
          const freshHead = this.canonical(await this.ports.loadHead(principal));
          this.rebuildDocFromMarkdown(freshHead.body);
          if (persisted.shardMode === "blocks" && blockManifest && this.wantsBlockShards(freshHead.storageMode) && freshHead.blocks) {
            this.blockShards.seedFromBlocks(freshHead.blocks);
            restoredFromShards = true;
          }
          persisted = { ...persisted, base: freshHead };
        }
        if (persisted.shardMode === "blocks" && blockManifest) {
          if (this.wantsBlockShards(persisted.base.storageMode) && restoredFromShards) {
            this.shardingActive = true;
            if (shardPlan.syncShardsFromLive) {
              const live = this.markdown();
              if (live !== this.blockShards.reassembleMarkdown()) this.blockShards.syncFromWholeMarkdown(live, "load");
            }
          } else {
            this.shardingActive = false;
            this.staleShardIdsToClean.push(...blockManifest.order);
            this.blockShards.destroy();
            needsPersist = true;
          }
        } else if (shardPlan.seedShardsFromFreshHead) {
          const freshHead = this.canonical(await this.ports.loadHead(principal));
          if (freshHead.storageMode === "blocks" && freshHead.blocks) {
            this.blockShards.seedFromBlocks(freshHead.blocks);
            const live = this.markdown();
            if (live !== this.blockShards.reassembleMarkdown()) this.blockShards.syncFromWholeMarkdown(live, "load");
            this.shardingActive = true;
            needsPersist = true;
          }
        }
        this.setHead(this.canonical(persisted.base));
        this.editSeq = persisted.editSeq;
        for (const editor of persisted.editors) this.editors.set(principalKey(editor.principal), editor);
        const filtered = pageCoreCall<{ validAgents: RestingAgent[]; validCoWriters: SeenCoWriter[]; droppedInvalidAgent: boolean }>(
          filterPersistedPageAgentsJson,
          { nowMs: Date.now(), agents: persisted.agents ?? [], coWriters: persisted.coWriters ?? [] },
        );
        if (filtered.droppedInvalidAgent) needsPersist = true;
        for (const agent of filtered.validAgents) this.resting.set(agent.clientId, agent);
        for (const seen of filtered.validCoWriters) this.seenCoWriters.set(seen.key, seen);
        this.renewAgents(0);
        const legacy = this.doc.getText(LEGACY_MARKDOWN_TEXT);
        const migration = planPageRestoreMigration(
          legacy.length > 0, Boolean(persisted.typing?.length), Boolean(persisted.writing?.length),
          this.editors.size, this.markdown() === this.base!.body,
        );
        if (migration === "convert_legacy") {
          const text = legacy.toString();
          this.doc.transact(() => { if (this.fragment.length === 0) setPageFragmentMarkdown(this.fragment, text, "load"); legacy.delete(0, legacy.length); }, "load");
          needsPersist = true;
        } else if (migration === "finish_typing") {
          for (const { clientId, state } of persisted.typing!) authoredAs(this.doc, clientId, () => finishStoredTyping(this.doc, state, "load"));
          needsPersist = true;
        } else if (migration === "merge_writing") {
          let text = this.markdown();
          for (const stream of persisted.writing!) { const merged = mergePageText(stream.shown, text, stream.target); if (merged.ok) text = merged.text; }
          setPageFragmentMarkdown(this.fragment, text, "load");
          needsPersist = true;
        } else if (migration === "reset_orphan") {
          setPageFragmentMarkdown(this.fragment, this.base!.body, "load");
          if (this.shardingActive) this.blockShards.syncFromWholeMarkdown(this.base!.body, "load");
          needsPersist = true;
        }
        if (this.healDuplicatedLiveDoc("load")) needsPersist = true;
        if (this.ports.loadHeadMeta && principal.id !== "system:page-session-rehydrate") {
          const pgMeta = await this.ports.loadHeadMeta(principal).catch(() => null);
          const reconcile = planPagePgHeadReconcile(
            pgMeta !== null, principal.id, pgMeta?.revision ?? 0, this.base!.revision, pgMeta?.agentSuggestOnly ?? false, this.base!.agentSuggestOnly,
          );
          if (reconcile === "adopt_fresh_head") {
            const freshHead = this.canonical(await this.ports.loadHead(principal));
            this.adopt(this.base!.body, freshHead.body, "server");
            this.setHead(freshHead);
            this.reconcileShardsAfterCommit(freshHead.storageMode, freshHead.blocks);
            needsPersist = true;
          } else if (reconcile === "update_suggest_only" && pgMeta) {
            this.setHead({ ...this.base!, agentSuggestOnly: pgMeta.agentSuggestOnly });
            needsPersist = true;
          }
        }
        if (needsPersist) await this.persist();
        this.settle();
        return;
      }
      const { crdtState, ...loaded } = await this.ports.loadHead(principal);
      const head = this.canonical(loaded);
      if (seed) Y.applyUpdate(this.doc, seed, "load");
      else { if (crdtState) Y.applyUpdate(this.doc, crdtState, "load"); setPageFragmentMarkdown(this.fragment, head.body, "load"); }
      this.rebuiltLineage = false;
      this.stampDocEpoch(crypto.randomUUID());
      this.setHead(head);
      if (this.wantsBlockShards(head.storageMode) && head.blocks) {
        this.blockShards.seedFromBlocks(head.blocks);
        if (seed) { const live = this.markdown(); if (live !== this.blockShards.reassembleMarkdown()) this.blockShards.syncFromWholeMarkdown(live, "load"); }
        this.shardingActive = true;
      }
      this.settledVersion = this.version;
      await this.persist();
    });
  }

  async flushPersist(): Promise<void> {
    while (this.persisting) await this.persisting;
    if (this.persistPending && this.base && !this.ended) await this.persist();
  }

  private async drainPersist(): Promise<void> {
    while (this.persistPending && this.base && !this.ended) {
      this.persistPending = false;
      try { await this.persistOnce(); } catch (error) { this.persistPending = true; throw error; }
    }
  }

  private async persist(): Promise<void> {
    if (!this.base || this.ended) return;
    this.persistPending = true;
    while (this.persisting) { await this.persisting; if (!this.persistPending || !this.base || this.ended) return; }
    const active = this.drainPersist();
    const settled = active.catch(() => undefined);
    this.persisting = settled;
    try { await active; } finally { if (this.persisting === settled) this.persisting = null; }
  }

  private async persistOnce(): Promise<void> {
    if (!this.base || this.ended) return;
    const baseBodyBytes = new TextEncoder().encode(this.base.body);
    const rawUpdate = Y.encodeStateAsUpdate(this.doc);
    const shardSnapshot = this.shardingActive ? this.blockShards.peekPersistDelta() : null;
    const manifestBytes = shardSnapshot ? new TextEncoder().encode(JSON.stringify(shardSnapshot.delta.manifest)) : null;
    const plan = pageCoreCall<{ chunkBaseBody: boolean; chunkUpdate: boolean; clearUpdateForShards: boolean; chunkManifest: boolean }>(
      planPagePersistChunkingJson,
      {
        baseBodyBytes: baseBodyBytes.byteLength, rawUpdateBytes: rawUpdate.byteLength,
        limit: this.ports.monolithicUpdateLimitBytes ?? DEFAULT_MONOLITHIC_UPDATE_LIMIT_BYTES,
        hasLoadBaseBodyChunks: Boolean(this.ports.loadBaseBodyChunks), hasLoadDocChunks: Boolean(this.ports.loadDocChunks),
        shardingActive: this.shardingActive, hasLoadBlockManifestChunks: Boolean(this.ports.loadBlockManifestChunks),
        manifestBytes: manifestBytes?.byteLength ?? 0, maxInlineManifestBytes: MAX_INLINE_BLOCK_MANIFEST_BYTES,
      },
    );
    const baseBodyChunks = plan.chunkBaseBody ? splitBytesIntoChunks(baseBodyBytes) : undefined;
    const docChunks = plan.chunkUpdate ? splitBytesIntoChunks(rawUpdate) : undefined;
    const commonState = {
      base: { revision: this.base.revision, body: plan.chunkBaseBody ? "" : this.base.body, agentSuggestOnly: this.base.agentSuggestOnly, ...(this.base.storageMode ? { storageMode: this.base.storageMode } : {}) },
      update: plan.chunkUpdate || plan.clearUpdateForShards ? new Uint8Array(0) : rawUpdate,
      ...(docChunks ? { docChunkCount: docChunks.length, docChunkGen: crypto.randomUUID() } : {}),
      ...(baseBodyChunks ? { baseBodyChunkCount: baseBodyChunks.length, baseBodyChunkGen: crypto.randomUUID() } : {}),
      docEpoch: this.currentDocEpoch || (this.currentDocEpoch = crypto.randomUUID()),
      editors: [...this.editors.values()], editSeq: this.editSeq, agents: [...this.resting.values()],
      outputs: this.outputReceipts.snapshot(), coWriters: [...this.seenCoWriters.values()],
    };
    if (shardSnapshot) {
      const blockManifestChunks = plan.chunkManifest && manifestBytes ? splitBytesIntoChunks(manifestBytes) : undefined;
      await this.ports.persist(
        {
          ...commonState, shardMode: "blocks",
          ...(blockManifestChunks
            ? { blockManifestChunkCount: blockManifestChunks.length, blockManifestChunkGen: crypto.randomUUID() }
            : { blockManifest: shardSnapshot.delta.manifest }),
        },
        shardSnapshot.delta, docChunks, baseBodyChunks, blockManifestChunks,
      );
      this.blockShards.ackPersistDelta(shardSnapshot);
      return;
    }
    const pendingCleanupIds = this.staleShardIdsToClean.length > 0 ? [...this.staleShardIdsToClean] : [];
    const cleanupDelta: BlockShardPersistDelta | undefined = pendingCleanupIds.length > 0
      ? { manifest: { order: [], meta: {} }, dirtyShards: [], removedBlockIds: pendingCleanupIds } : undefined;
    await this.ports.persist(commonState, cleanupDelta, docChunks, baseBodyChunks);
    if (pendingCleanupIds.length > 0) {
      const cleaned = new Set(pendingCleanupIds);
      this.staleShardIdsToClean = this.staleShardIdsToClean.filter((id) => !cleaned.has(id));
    }
  }

  private noteCoWriterRead(principal: PageSessionPrincipal, markdown: string, shouldPersist = true): void {
    const key = coWriterRunKey(principal);
    if (!key) return;
    const updated = pageCoreCall<{ entries: SeenCoWriter[] }>(updateSeenCoWritersJson, { key, markdown, nowMs: Date.now(), entries: [...this.seenCoWriters.values()] });
    this.seenCoWriters.clear();
    for (const entry of updated.entries) this.seenCoWriters.set(entry.key, entry);
    if (shouldPersist) {
      void this.persist().catch((error: unknown) => console.warn("page session co-writer persist failed", { error: error instanceof Error ? error.message : String(error) }));
    }
  }

  private hasHumanConnections(): boolean {
    for (const connection of this.connections.values()) if (connection.principal.kind === "user" && !connection.coWriter) return true;
    return false;
  }

  async output(principal: PageSessionPrincipal, write: PageOutputWrite): Promise<PageOutputReceipt> {
    return this.serial(async () => {
      const precheck = pageCoreCall<{ authorized: boolean; expired: Array<{ id: string; source: string; virtual: boolean }> }>(
        planPageOutputPrecheckJson,
        {
          ended: this.ended, loaded: this.base !== null, principalKind: principal.kind, hasRunProof: Boolean(principal.runProof),
          agentSuggestOnly: this.base?.agentSuggestOnly ?? true, nowMs: Date.now(),
          outputConnections: [...this.outputConnections.entries()].map(([id, c]) => ({ id, expiresAt: c.expiresAt, source: c.source, virtual: c.virtual })),
        },
      );
      if (!precheck.authorized) return { status: "rejected", seq: write.seq };
      for (const exp of precheck.expired) {
        if (exp.virtual) this.disconnect(exp.source);
        if (this.sourceOutputs.get(exp.source) === exp.id) this.sourceOutputs.delete(exp.source);
        this.outputConnections.delete(exp.id);
      }
      const id = JSON.stringify(["output", principal.id, principal.runProof, write.stream]);
      return this.outputReceipts.receive(id, write, {
        persist: () => this.persist(),
        apply: (first) => {
          const source = write.session ?? id;
          const connection = this.connections.get(source);
          const proof = connection?.principal.runProof;
          const native = isNativeOutputConnectionJson(JSON.stringify({
            hasWriteSession: write.session !== undefined, connExists: connection !== undefined,
            connAcknowledged: connection?.acknowledged === true, connStreams: connection?.streams === true,
            connPrincipalId: connection?.principal.id ?? "", connPrincipalKind: connection?.principal.kind ?? "",
            connCanCoWrite: connection ? this.canCoWrite(connection) : false,
            connRunId: proof?.runId ?? "", connInstanceId: proof?.instanceId ?? "", connExecutionKey: proof?.executionKey ?? "",
            principalId: principal.id, runId: principal.runProof!.runId, instanceId: principal.runProof!.instanceId, executionKey: principal.runProof!.executionKey,
          }));
          const linked = this.sourceOutputs.get(source);
          const pre = pageCoreCall<{ action: "cancel" | "interrupt_immediate" | "register_and_dispatch" | "dispatch"; shouldCancelWriter: boolean; registerVirtual: boolean }>(
            planPageOutputApplyPreJson,
            {
              first, hasWriteSession: write.session !== undefined, native,
              outputVirtual: this.outputConnections.get(id)?.virtual === true,
              replyType: write.reply.type, replyTurn: write.reply.turn,
              writerAcceptsTurn: this.coWriters.get(source)?.acceptsTurn(write.reply.turn) === true,
              hasLinkedOutput: Boolean(linked && this.outputConnections.has(linked)),
              linkedOutputTurn: linked ? (this.outputConnections.get(linked)?.turn ?? -1) : -1,
            },
          );
          if (write.reply.type === "cancel" || pre.action === "cancel") {
            if (pre.shouldCancelWriter) this.coWriters.get(source)?.cancelTurn(write.reply.turn);
            return [];
          }
          if (pre.action === "interrupt_immediate") return [{ type: "interrupt", turn: write.reply.turn }];
          if (pre.action === "register_and_dispatch") {
            this.outputConnections.set(id, { expiresAt: write.expiresAt, notices: [], source, turn: write.reply.turn, virtual: pre.registerVirtual });
            this.sourceOutputs.set(source, id);
            if (pre.registerVirtual) this.connect({ id, principal, canEdit: true, coWriter: true, streams: true });
          }
          const output = this.outputConnections.get(id);
          const writer = this.coWriters.get(source);
          const accepted = output && (!write.session || native) && (write.reply.type === "answer" ? writer?.acceptsTurn(write.reply.turn) : writer?.receive(write.reply));
          const notices = output?.notices.splice(0) ?? [];
          if (!accepted && !notices.some((notice) => notice.type === "limited" || notice.type === "interrupt")) {
            notices.push({ type: "interrupt", turn: write.reply.turn });
          }
          return notices;
        },
      });
    });
  }

  private renewAgents(staleMs: number): void {
    const states = this.awareness.getStates();
    const plan = pageCoreCall<{ expiredClientIds: number[]; renewClientIds: number[] }>(planRenewAgentsJson, {
      nowMs: Date.now(), staleMs,
      resting: [...this.resting.values()].map((a) => {
        const meta = this.awareness.meta.get(a.clientId);
        return { clientId: a.clientId, at: a.at, inAwareness: states.has(a.clientId), hasMeta: meta !== undefined, lastUpdated: meta?.lastUpdated ?? 0 };
      }),
    });
    for (const cid of plan.expiredClientIds) this.resting.delete(cid);
    for (const cid of plan.renewClientIds) { const agent = this.resting.get(cid); if (agent) this.applyAgentState(agent.clientId, agent.state); }
  }

  private dropOutdated(): void {
    const plan = pageCoreCall<{ outdatedClientIds: number[] }>(planDropOutdatedAwarenessJson, {
      nowMs: Date.now(), outdatedTimeoutMs: awarenessProtocol.outdatedTimeout,
      entries: [...this.awareness.meta].map(([clientId, meta]) => ({ clientId, inStates: this.awareness.states.has(clientId), lastUpdated: meta.lastUpdated })),
    });
    if (plan.outdatedClientIds.length) awarenessProtocol.removeAwarenessStates(this.awareness, plan.outdatedClientIds, "timeout");
  }

  connect(connection: PageSessionConnection, options: { resumed?: boolean } = {}): void {
    this.connections.set(connection.id, connection);
    if (connection.coWriter) {
      const writer = new PageCoWriter(this.coWriterHost(connection), {
        streams: connection.streams === true, immediate: connection.acknowledged === true || this.outputConnections.has(connection.id), reportsStart: connection.reportsStart === true,
      });
      this.coWriters.set(connection.id, writer);
      const key = !connection.streams && !connection.initialInput ? coWriterRunKey(connection.principal) : null;
      const seen = key ? this.seenCoWriters.get(key) : undefined;
      const unchangedReconnect = isCoWriterUnchangedReconnect(seen !== undefined, seen?.at ?? 0, seen?.bodyHash ?? "", Date.now(), this.markdown());
      writer.start(this.canCoWrite(connection), options.resumed === true || unchangedReconnect);
      return;
    }
    if (options.resumed === true && this.rebuiltLineage) { this.rejectForeignLineage(connection.id); return; }
    this.connectionLineage.set(connection.id, options.resumed === true ? "verified" : "pending");
    this.ports.send(connection.id, encodeCoreNotice({ type: "session", headRevision: this.base?.revision ?? null, canEdit: connection.canEdit, docEpoch: this.currentDocEpoch }));
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, PAGE_MESSAGE_SYNC);
    syncProtocol.writeSyncStep1(encoder, this.doc);
    this.ports.send(connection.id, encoding.toUint8Array(encoder));
    this.renewAgents(0);
    this.dropOutdated();
    const states = [...this.awareness.getStates().keys()];
    if (states.length) {
      const aware = encoding.createEncoder();
      encoding.writeVarUint(aware, PAGE_MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(aware, awarenessProtocol.encodeAwarenessUpdate(this.awareness, states));
      this.ports.send(connection.id, encoding.toUint8Array(aware));
    }
  }

  disconnect(connectionId: string): void {
    const writer = this.coWriters.get(connectionId);
    if (writer) {
      writer.stop();
      this.coWriters.delete(connectionId);
      const principal = this.connections.get(connectionId)?.principal;
      if (principal) {
        const resting = this.resting.get(pageAgentClientId(principalKey(principal)))?.state ?? null;
        const plan = pageCoreCall<{ keepWatching: boolean; nextState: Record<string, unknown> | null }>(
          planCoWriterDisconnectAwarenessJson, { restingState: resting, nowMs: Date.now(), inkMs: PAGE_AGENT_INK_MS },
        );
        this.agentAwareness(principal, plan.keepWatching ? plan.nextState : null);
      }
    }
    const owned = this.connectionClients.get(connectionId);
    this.connections.delete(connectionId); this.sourceOutputs.delete(connectionId);
    this.connectionClients.delete(connectionId); this.connectionLineage.delete(connectionId);
    if (owned?.size) awarenessProtocol.removeAwarenessStates(this.awareness, [...owned], "close");
  }

  undoCoWriting(conversationId: string, by: string): "undone" | "changed" | "nothing" {
    let latest: PageCoWriter | undefined;
    for (const [id, writer] of this.coWriters) {
      if (this.connections.get(id)?.principal.conversationId === conversationId && writer.undoWrittenAt !== null && writer.undoWrittenAt >= (latest?.undoWrittenAt ?? -1)) latest = writer;
    }
    return latest?.undo(by) ?? "nothing";
  }

  setCanEdit(connectionId: string, canEdit: boolean): void {
    const connection = this.connections.get(connectionId);
    if (!connection || connection.canEdit === canEdit) return;
    connection.canEdit = canEdit;
    this.refreshCoWriters();
    this.ports.send(connectionId, encodeCoreNotice({ type: "access", canEdit }));
  }

  receive(connectionId: string, data: Uint8Array): void {
    const connection = this.connections.get(connectionId);
    if (!connection) return;
    const decoder = decoding.createDecoder(data);
    const type = decoding.readVarUint(decoder);
    if (connection.coWriter) {
      if (type !== PAGE_MESSAGE_CO_WRITE) return;
      const reply = parsePageCoWriteReply(JSON.parse(decoding.readVarString(decoder)) as unknown);
      if (!reply || !shouldDispatchCoWriterSocketReply(connection.acknowledged === true, reply.type)) return;
      this.coWriters.get(connectionId)?.receive(reply);
      return;
    }
    if (type === PAGE_MESSAGE_SYNC) {
      const lineage = this.connectionLineage.get(connectionId) ?? "pending";
      const subtype = decoding.peekVarUint(decoder);
      const isSyncStep1 = subtype === syncProtocol.messageYjsSyncStep1;
      const isUpdateOrStep2 = subtype === syncProtocol.messageYjsSyncStep2 || subtype === syncProtocol.messageYjsUpdate;
      let clientSv: Array<[number, number]> = [];
      let serverSv: Array<[number, number]> = [];
      let updateSummary = { structCount: 0, dsClients: [] as number[], structRefs: [] as number[] };
      if (lineage === "pending" && (connection.canEdit || isSyncStep1)) {
        const inspect = decoding.createDecoder(data);
        decoding.readVarUint(inspect); decoding.readVarUint(inspect);
        if (isSyncStep1) {
          clientSv = [...Y.decodeStateVector(decoding.readVarUint8Array(inspect)).entries()];
          if (this.fragment.length > 0) serverSv = [...Y.decodeStateVector(Y.encodeStateVector(this.doc)).entries()];
        } else if (isUpdateOrStep2) {
          const update = decoding.readVarUint8Array(inspect);
          if (this.fragment.length > 0) {
            serverSv = [...Y.decodeStateVector(Y.encodeStateVector(this.doc)).entries()];
            updateSummary = extractUpdateLineageSummary(update);
          }
        }
      }
      const decision = pageCoreCall<{ action: "ignore" | "reject_foreign" | "apply"; nextLineage: "pending" | "verified" | "rejected" }>(
        planPageSyncReceiveJson,
        {
          lineage, canEdit: connection.canEdit, isSyncStep1, isUpdateOrStep2, fragmentHasContent: this.fragment.length > 0,
          clientSv, serverSv, updateStructCount: updateSummary.structCount, updateDsClients: updateSummary.dsClients, updateStructRefs: updateSummary.structRefs,
        },
      );
      if (decision.action === "ignore") return;
      if (decision.action === "reject_foreign") { this.rejectForeignLineage(connectionId); return; }
      this.connectionLineage.set(connectionId, decision.nextLineage);
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, PAGE_MESSAGE_SYNC);
      syncProtocol.readSyncMessage(decoder, encoder, this.doc, connectionId);
      if (encoding.length(encoder) > 1) this.ports.send(connectionId, encoding.toUint8Array(encoder));
    } else if (type === PAGE_MESSAGE_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(decoder), connectionId);
      this.renewAgents(AGENT_RENEW_MS);
      this.dropOutdated();
    }
  }

  commit(): Promise<{ revision: number; kind: string } | null> { return this.serial(() => this.commitNow()); }

  private async commitNow(): Promise<{ revision: number; kind: string } | null> {
    if (!this.base) return null;
    const snapshot = this.markdown();
    const identity = liveIdentity(this.fragment);
    const changes = new LiveDocumentEdits(this.committedIdentity, identity);
    const snapshotVersion = this.version;
    const snapshotSeq = this.editSeq;
    if (snapshot === this.base.body) { this.settledVersion = snapshotVersion; return null; }
    if (this.healDuplicatedLiveDoc("commit")) { await this.persist(); return null; }
    const editorList = [...this.editors.values()];
    const plan = pageCoreCall<{ action: "settled_unchanged" | "too_large" | "no_author" | "commit"; authorIndex?: number; conversationIds?: string[]; coAuthors?: PageCommitInput["coAuthors"] }>(
      planPageCommitAttributionJson,
      { snapshot, baseBody: this.base.body, maxBytes: PAGE_BODY_SAFETY_MAX_BYTES, snapshotSeq, editors: editorList.map((e) => ({ seq: e.seq, principal: e.principal })) },
    );
    if (plan.action === "settled_unchanged" || plan.action === "no_author") { this.settledVersion = snapshotVersion; return null; }
    if (plan.action === "too_large") { this.ports.broadcast(encodeCoreNotice({ type: "error", code: "page_body_too_large" })); return null; }
    const author = editorList[plan.authorIndex!]!.principal;
    const input = (base: PageHead, body: string): PageCommitInput => ({
      baseRevision: base.revision, body,
      ...(body === snapshot && changes.edits.length ? { treeEdits: changes.edits } : {}),
      previousBody: base.body, conversationIds: plan.conversationIds ?? [], coAuthors: plan.coAuthors ?? [],
      blockIds: pageChangedBlocks(base.body, body).filter((id) => id), fromLiveSocket: true,
      ...(pageFactsKey(base.body) !== pageFactsKey(body) ? { factsChanged: true } : {}),
    });
    let committedBody = snapshot;
    let result;
    try {
      result = await this.ports.commit(author, input(this.base, committedBody));
    } catch (error) {
      if (!(error instanceof PageSessionConflict)) throw error;
      const head = this.canonical(await this.ports.loadHead(author));
      const merged = mergePageText(this.base.body, snapshot, head.body);
      committedBody = merged.ok ? canonicalPageMarkdown(merged.text) : snapshot;
      if (utf8ByteLength(committedBody) > PAGE_BODY_SAFETY_MAX_BYTES) {
        this.ports.broadcast(encodeCoreNotice({ type: "error", code: "page_body_too_large" }));
        return null;
      }
      result = await this.ports.commit(author, input(head, committedBody));
      this.setHead(head);
      this.adopt(snapshot, committedBody, "server");
    }
    this.setHead({ ...this.base, revision: result.headRevision, body: committedBody, agentSuggestOnly: result.agentSuggestOnly, ...(result.storageMode ? { storageMode: result.storageMode } : {}) });
    if (committedBody === snapshot) this.committedIdentity = identity;
    for (const [key, editor] of this.editors) if (editor.seq <= snapshotSeq) this.editors.delete(key);
    this.reconcileShardsAfterCommit(result.storageMode, result.activeBlocks);
    this.settle();
    await this.persist();
    this.ports.broadcast(encodeCoreNotice({ type: "committed", revision: result.revision, headRevision: result.headRevision, author: author.label }));
    return { revision: result.revision, kind: result.kind };
  }

  private adopt(from: string, to: string, origin: string): ReturnType<typeof setPageFragmentMarkdown> {
    const live = this.markdown();
    if (live === to) return { cursor: null, block: "" };
    const merged = live === from ? { ok: true as const, text: to } : mergePageText(from, live, to);
    return setPageFragmentMarkdown(this.fragment, merged.ok ? merged.text : live, origin);
  }

  private people(): PageCoWriterPerson[] {
    const rows = pageCoreCall<Array<{ name: string; cursorHead: unknown }>>(filterPagePeopleJson, {
      states: [...this.awareness.getStates()].map(([clientId, state]) => ({ clientId, isResting: this.resting.has(clientId), state })),
    });
    return rows.map((row) => {
      let caret: Y.RelativePosition | null = null;
      try { caret = row.cursorHead ? Y.createRelativePositionFromJSON(row.cursorHead) : null; } catch { caret = null; }
      return { name: row.name, caret };
    });
  }

  private coWriterHost(connection: PageSessionConnection): PageCoWriterHost {
    const principal = connection.principal;
    const clientId = pageAgentClientId(principalKey(principal));
    return {
      doc: this.doc, fragment: this.fragment, markdown: () => this.markdown(),
      write: (change) => authoredAs(this.doc, clientId, () => this.doc.transact(change, connection.id)),
      present: ({ activity, cursor, say, undoable, wrote, since, stalled }) => {
        const resolvedCursor = cursor ?? (!this.resting.get(clientId)?.state.cursor ? pageFragmentBlockCursor(this.fragment, "") : null);
        this.agentAwareness(principal, pageCoreCall<Record<string, unknown>>(buildAgentAwarenessPayloadJson, {
          id: principal.id, label: principal.label, color: pageAuthorColor(principal), kind: principal.kind,
          harness: principal.harness ?? "", conversationId: principal.conversationId ?? "", activity, since,
          stalled: Boolean(stalled), cursorAt: resolvedCursor ? Y.relativePositionToJSON(resolvedCursor) : null,
          say: say ?? "", undoable: Boolean(undoable),
          wrote: wrote.map((c) => ({ from: Y.relativePositionToJSON(c.from), to: Y.relativePositionToJSON(c.to), at: c.at })),
        }));
      },
      people: () => this.people(),
      hasPeople: () => this.hasHumanConnections(),
      onRead: (markdown) => { if (!connection.streams) this.noteCoWriterRead(principal, markdown); },
      send: (request) => {
        const outputId = this.sourceOutputs.get(connection.id);
        const output = outputId ? this.outputConnections.get(outputId) : undefined;
        const plan = pageCoreCall<{ bufferNotice: boolean; sendSocket: boolean; clearInitialInput: boolean; outboundRequest: PageCoWriteRequest }>(
          planCoWriterSendJson,
          {
            request, hasOutput: output !== undefined, outputTurn: output?.turn ?? -2, outputVirtual: output?.virtual ?? false,
            outputNoticesLen: output?.notices.length ?? 0, connectionId: connection.id, acknowledged: connection.acknowledged === true,
            hasInitialInput: connection.initialInput !== undefined, initialInput: connection.initialInput ?? "",
          },
        );
        if (plan.bufferNotice && output) output.notices.push(request);
        if (plan.clearInitialInput) connection.initialInput = undefined;
        if (plan.sendSocket) this.ports.send(connection.id, encodeCoWrite(plan.outboundRequest));
      },
      observe: (event) => this.ports.observeCoWriting?.(principal, event),
    };
  }

  private agentAwareness(principal: PageSessionPrincipal, state: Record<string, unknown> | null): void {
    if (principal.kind !== "agent") return;
    const clientId = pageAgentClientId(principalKey(principal));
    if (state) {
      const now = Date.now();
      const next = pageCoreCall<Record<string, unknown>>(mergeAgentAwarenessStateJson, { state, restingState: this.resting.get(clientId)?.state ?? null, nowMs: now });
      this.resting.set(clientId, { clientId, state: next, at: now });
      this.applyAgentState(clientId, next);
    } else {
      this.resting.delete(clientId);
      this.applyAgentState(clientId, null);
    }
  }

  private applyAgentState(clientId: number, state: Record<string, unknown> | null): void {
    const clock = nextAgentAwarenessClock(this.agentClocks.get(clientId) ?? 0, Date.now());
    this.agentClocks.set(clientId, clock);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 1); encoding.writeVarUint(encoder, clientId);
    encoding.writeVarUint(encoder, clock); encoding.writeVarString(encoder, JSON.stringify(state));
    awarenessProtocol.applyAwarenessUpdate(this.awareness, encoding.toUint8Array(encoder), "agent");
  }

  agentViewing(principal: PageSessionPrincipal, blockId: string, options?: { activity?: "viewing" | "editing" | "writing"; commentId?: string }): void {
    const activity = options?.activity === "editing" || options?.activity === "writing" ? options.activity : "viewing";
    const commentId = options?.commentId?.trim();
    const viewCursor = !commentId ? pageFragmentBlockCursor(this.fragment, blockId) : null;
    this.agentAwareness(principal, pageCoreCall<Record<string, unknown>>(buildAgentAwarenessPayloadJson, {
      id: principal.id, label: principal.label, color: pageAuthorColor(principal), kind: principal.kind,
      harness: principal.harness ?? "", conversationId: principal.conversationId ?? "", activity, block: blockId,
      cursorAt: viewCursor ? Y.relativePositionToJSON(viewCursor) : null, commentId: commentId ?? "",
    }));
  }

  present(): PageSessionPresent[] {
    return pageCoreCall<PageSessionPresent[]>(computePagePresentJson, {
      nowMs: Date.now(),
      states: [...this.awareness.getStates()].map(([clientId, state]) => {
        const rest = this.resting.get(clientId);
        return { clientId, state, hasResting: rest !== undefined, restingAt: rest?.at ?? 0 };
      }),
    });
  }

  submitEdit(principal: PageSessionPrincipal, input: {
    baseRevision: number; body: string; conversationIds: string[]; removePrograms?: string[]; cursorAnchor?: PageEditCursorAnchor | null;
  }): Promise<PageEditResult> {
    return this.serial(async () => {
      if (!this.base) throw new Error("page session is not loaded");
      if (principal.kind === "agent" && this.base.agentSuggestOnly) {
        const result = await this.ports.commit(principal, { baseRevision: input.baseRevision, body: input.body, conversationIds: input.conversationIds, coAuthors: [], blockIds: [] });
        this.ports.broadcast(encodeCoreNotice({ type: "suggestion", revision: result.revision, author: principal.label }));
        return { ...result, removedSections: [], scheduleProblems: [] } as PageEditResult;
      }
      await this.commitNow();
      const loaded = await this.ports.loadHead(principal);
      if (loaded.revision !== this.base.revision) {
        const head = this.canonical(loaded);
        const live = this.markdown();
        const merged = mergePageText(this.base.body, live, head.body);
        this.adopt(this.base.body, merged.ok ? canonicalPageMarkdown(merged.text) : live, "server");
        this.setHead(head);
      }
      if (this.healDuplicatedLiveDoc("submit_edit")) await this.persist();
      const current = this.markdown();
      const baseText = input.baseRevision === this.base.revision ? this.base.body : canonicalPageMarkdown(await this.ports.loadRevision(principal, input.baseRevision));
      const body = canonicalPageMarkdown(input.body);
      const merge = mergePageConverging(baseText, current, body, "theirs");
      const target = merge.text === body ? body : canonicalPageMarkdown(merge.text);
      let spaceCatalog: SpaceLibraryCatalog | undefined;
      const loadSpaceCatalog = async () => {
        if (!spaceCatalog && this.ports.spaceLibraries) spaceCatalog = await this.ports.spaceLibraries(principal, target);
        return spaceCatalog;
      };
      if (this.ports.runningPrograms && nornBlocks(current).length > 0) {
        const [running, catalog] = await Promise.all([this.ports.runningPrograms(), loadSpaceCatalog()]);
        const violations = guardRunningNornBlocks(current, target, running, {
          removePrograms: input.removePrograms?.length ? new Set(input.removePrograms) : undefined, extraLibraries: catalog?.libraries,
        });
        if (violations.length) throw new PageSessionProgramGuardError(violations);
      }
      let hygieneWarnings: string[] | undefined;
      if (principalSubjectToWriteBudget(principal.kind, principal.label ?? "")) {
        const measured = measurePageWriteBudget(current, target);
        const decision = memoryPageWriteBudgetDecision({
          principalIsAgent: true, pageNetGrew: measured.pageNetGrew, pageAfterOverHard: measured.pageAfterOverHard,
          pageGrowthSignificant: measured.pageGrowthSignificant, sectionHardGrowth: measured.sectionHardGrowth, softWarn: measured.softWarn,
        });
        const bloat = pageCoreCall<{ action: "allow" | "warn" | "block"; detail?: PageSessionBloatGrowthError["detail"]; warnings?: string[] }>(
          planPageSubmitEditBloatJson,
          { decision, ...measured, sectionSoftBudget: PAGE_WRITE_BUDGET.sectionSoft, pageSoftBudget: PAGE_WRITE_BUDGET.pageSoft },
        );
        if (bloat.action === "block" && bloat.detail) throw new PageSessionBloatGrowthError(bloat.detail);
        if (bloat.action === "warn") hygieneWarnings = bloat.warnings;
      }
      const key = principalKey(principal);
      const conversationId = principal.conversationId ?? input.conversationIds[0] ?? null;
      const result = await this.ports.commit(principal, {
        baseRevision: this.base.revision, body: target, previousBody: current, conversationIds: input.conversationIds, coAuthors: [],
        blockIds: pageChangedBlocks(current, target).filter((id) => id), fromLiveSocket: false,
        ...(input.cursorAnchor !== undefined ? { cursorAnchor: input.cursorAnchor } : {}),
        ...(pageFactsKey(current) !== pageFactsKey(target) ? { factsChanged: true } : {}),
      });
      if (result.kind === "suggestion") {
        this.setHead({ ...this.base, agentSuggestOnly: result.agentSuggestOnly });
        this.ports.broadcast(encodeCoreNotice({ type: "suggestion", revision: result.revision, author: principal.label }));
        return { ...result, removedSections: [], scheduleProblems: [], ...(hygieneWarnings?.length ? { hygieneWarnings } : {}) } as PageEditResult;
      }
      this.setHead({ ...this.base, revision: result.headRevision, body: target, agentSuggestOnly: result.agentSuggestOnly, ...(result.storageMode ? { storageMode: result.storageMode } : {}) });
      const live = this.markdown();
      const into = live === current ? target : canonicalPageMarkdown(mergePageWords(current, live, target, "ours").text);
      const change = authoredAs(this.doc, pageAgentClientId(key), () => setPageFragmentMarkdown(this.fragment, into, `agent:${key}`));
      this.reconcileShardsAfterCommit(result.storageMode, result.activeBlocks);
      if (principal.kind === "agent") {
        const at = change.cursor ? Y.relativePositionToJSON(change.cursor) : null;
        this.agentAwareness(principal, pageCoreCall<Record<string, unknown>>(buildAgentAwarenessPayloadJson, {
          id: principal.id, label: principal.label, color: pageAuthorColor(principal), kind: principal.kind,
          harness: principal.harness ?? "", conversationId: conversationId ?? "", activity: "editing", block: change.block,
          cursorAt: at, wroteFrom: change.from ? Y.relativePositionToJSON(change.from) : null, wroteTo: at, wroteAt: Date.now(),
        }));
      }
      this.settle();
      const writerKey = coWriterRunKey(principal);
      if (writerKey && this.seenCoWriters.has(writerKey)) this.noteCoWriterRead(principal, this.markdown(), false);
      await this.persist();
      this.ports.broadcast(encodeCoreNotice({ type: "committed", revision: result.revision, headRevision: result.headRevision, author: principal.label }));
      const hasNorn = nornBlocks(target).length > 0 || nornLibBlocks(target).length > 0 || nornFactBlocks(target).length > 0;
      const catalog = hasNorn ? await loadSpaceCatalog() : undefined;
      return {
        ...result, removedSections: pageRemovedSections(current, target),
        ...(merge.overlaps > 0 ? { mergedConflicts: merge.overlaps } : {}),
        ...(hygieneWarnings?.length ? { hygieneWarnings } : {}),
        scheduleProblems: [...pageCoreCall<Array<{ source: string; problem: string }>>(buildPageScheduleProblemsJson, pageSchedules(target)), ...nornProgramProblems(target, catalog)],
      } as PageEditResult;
    });
  }

  applyExternalBlockEdit(input: ExternalBlockEditInput): Promise<ExternalBlockEditOutcome> {
    return this.serial(async () => {
      if (!this.base || !this.shardingActive) return { applied: false, reason: "unknown_block" };
      if (!this.shardsInSync) {
        if (this.blockShards.syncFromWholeMarkdown(this.markdown(), "external-block-sync") === null) return { applied: false, reason: "shards_out_of_sync" };
        this.shardsInSync = true;
      }
      const hadPendingEdits = this.hasPendingEdits;
      const outcome = this.blockShards.applyExternalBlockEdit(input);
      if (!outcome.applied || outcome.wholeMarkdown === undefined) return outcome;
      setPageFragmentMarkdown(this.fragment, outcome.wholeMarkdown, "external-block");
      if (!hadPendingEdits) { this.setHead({ ...this.base, body: outcome.wholeMarkdown }); this.settle(); }
      await this.persist();
      return outcome;
    });
  }

  reload(principal: PageSessionPrincipal, options?: { needle: string; replacement: string } | { redact?: { needle: string; replacement: string }; replace?: boolean }): Promise<void> {
    const redact = options && "needle" in options ? options : options?.redact;
    const replace = Boolean(options && "replace" in options && options.replace === true);
    return this.serial(async () => {
      const plan = pageCoreCall<{ mode: "noop" | "redact" | "replace" | "rebase"; scrubbedChanged: boolean; scrubbedMarkdown: string }>(
        planPageReloadJson,
        { loaded: this.base !== null, hasRedact: Boolean(redact?.needle), needle: redact?.needle ?? "", replacement: redact?.replacement ?? "", replace, currentMarkdown: this.base ? this.markdown() : "" },
      );
      if (plan.mode === "noop" || !this.base) return;
      if (plan.mode === "redact") {
        if (this.healDuplicatedLiveDoc("submit_edit")) await this.persist();
        const afterHeal = pageCoreCall<{ scrubbedChanged: boolean; scrubbedMarkdown: string }>(planPageReloadJson, {
          loaded: true, hasRedact: true, needle: redact?.needle ?? "", replacement: redact?.replacement ?? "", replace: false, currentMarkdown: this.markdown(),
        });
        if (afterHeal.scrubbedChanged) setPageFragmentMarkdown(this.fragment, afterHeal.scrubbedMarkdown, "server");
        const head = this.canonical(await this.ports.loadHead(principal));
        this.editors.clear(); this.resting.clear(); this.seenCoWriters.clear(); this.sourceOutputs.clear();
        this.rebuildDocFromMarkdown(head.body);
        this.setHead(head); this.reconcileShardsAfterCommit(head.storageMode, head.blocks); this.settle();
        await this.persist();
        for (const [connectionId, connection] of this.connections) if (!connection.coWriter) this.rejectForeignLineage(connectionId);
        this.ports.broadcast(encodeCoreNotice({ type: "committed", revision: head.revision, headRevision: head.revision }));
        return;
      }
      const head = this.canonical(await this.ports.loadHead(principal));
      if (plan.mode === "replace") { this.editors.clear(); setPageFragmentMarkdown(this.fragment, head.body, "server"); }
      else this.adopt(this.base.body, head.body, "server");
      this.setHead(head); this.reconcileShardsAfterCommit(head.storageMode, head.blocks); this.settle();
      await this.persist();
      this.ports.broadcast(encodeCoreNotice({ type: "committed", revision: head.revision, headRevision: head.revision }));
    });
  }

  end<T>(remove: () => Promise<T>): Promise<T> {
    return this.serial(async () => {
      this.ended = true;
      try { return await remove(); } catch (error) { this.ended = false; throw error; }
    });
  }

  destroy(): void {
    for (const writer of this.coWriters.values()) writer.stop();
    this.coWriters.clear(); this.blockShards.destroy(); this.awareness.destroy(); this.doc.destroy();
  }

  setAgentSuggestOnly(value: boolean): Promise<void> {
    if (!this.base) return Promise.resolve();
    this.setHead({ ...this.base, agentSuggestOnly: value });
    return this.persist();
  }
}
