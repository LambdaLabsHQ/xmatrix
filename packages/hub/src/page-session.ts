import { LiveDocumentEdits, liveIdentity } from "./document-live-edits";
import type { StoredPageBlock } from "@xmatrix/db";
import { memoryPageWriteBudgetDecision } from "@xmatrix/core-mbt";
import {
  PAGE_AGENT_INK_MS, PAGE_BODY_SAFETY_MAX_BYTES, PAGE_DOCUMENT_FRAGMENT, PAGE_MESSAGE_CO_WRITE,
  PAGE_WRITE_BUDGET,
  isDuplicatedFullPageCorruption, measurePageWriteBudget, mergePageConverging, mergePageText, mergePageWords, pageAuthorColor,
  pageChangedBlocks,
  pageRemovedSections, pageSchedules,
  parsePageCoWriteReply, type PageCoWriteRequest, type PageEditCursorAnchor, type PageEditResult,
  utf8ByteLength,
} from "@xmatrix/protocol";
import {
  DEFAULT_MONOLITHIC_UPDATE_LIMIT_BYTES,
  MAX_INLINE_BLOCK_MANIFEST_BYTES,
  PageBlockShardStore,
  concatByteChunks,
  splitBytesIntoChunks,
  type BlockShardManifest,
  type BlockShardPersistDelta,
  type ExternalBlockEditInput,
  type ExternalBlockEditOutcome,
  type PersistedBlockShard,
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
import { PageOutputReceipts, type PageOutputWrite, type PageOutputReceipt,
  type StoredPageOutputReceipt } from "./page-output-receipts";

/**
 * A page's live co-editing session (docs/design/pages-and-conversations.md
 * §5.2). The session is the only writer of a page's content: humans edit
 * the page's document (docs/design/pages-live-document.md §4.1) through the
 * Yjs sync protocol, Agents submit whole-document markdown edits that are
 * three-way merged and applied as minimal structural updates under a visible
 * Agent cursor. The session commits the document's canonical markdown to the
 * page repository when it goes idle; the repository stays the authority and
 * the CRDT is session state.
 */

export { PAGE_DOCUMENT_FRAGMENT };
/**
 * What an edit answers for each task line still written as a schedule (`🔁`, `⏳`): released CLIs hint that
 * syntax and print these problems after `xmatrix page edit`, so whoever wrote the line learns it runs nothing.
 */
const SCHEDULE_LINE_PROBLEM = "Schedule lines no longer run. Write this as a program: a code block tagged "
  + "`norn run <name>` (https://xmatrix.page/docs/programs)";
/** Where sessions before the document kept plain markdown; read once to convert them. */
const LEGACY_MARKDOWN_TEXT = "markdown";

export const PAGE_MESSAGE_SYNC = 0;
export const PAGE_MESSAGE_AWARENESS = 1;
/** Server → client JSON notices: committed revisions, errors. */
export const PAGE_MESSAGE_NOTICE = 2;
/** WebSocket close code when the server rebuilt a fresh Y.Doc lineage and clients must remount a fresh Y.Doc. */
export const PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE = 4009;
const PAGE_SESSION_META_MAP = "__xmatrix_meta";

export interface PageSessionPrincipal {
  kind: "user" | "agent";
  id: string;
  label: string;
  /** Optional harness/preset id for agent principals (e.g. "codex", "claude") so faces resolve without a live Run. */
  harness?: string;
  /** True when xMatrix writes a housekeeping edit under a member's authority (e.g. Norn auto-retire). */
  system?: true;
  /** Distinct synthetic author id recorded on system-authored revisions so they never collide with the authorizing user. */
  authorId?: string;
  application?: import("@xmatrix/protocol").ExternalAppSource;
  runProof?: { runId: string; instanceId: string; executionKey: string };
  ownerUserId?: string;
  /** The conversation an Agent works from. */
  conversationId?: string;
}

export interface PageHead {
  crdtState?: Uint8Array;
  revision: number;
  body: string;
  agentSuggestOnly: boolean;
  storageMode?: "legacy" | "blocks";
  blocks?: readonly StoredPageBlock[];
}

export interface PageCommitInput {
  treeEdits?: LiveDocumentEdits["edits"];
  baseRevision: number;
  body: string;
  /** Committed markdown prior to this edit, for diffing newly added `@` mentions and changes. */
  previousBody?: string;
  conversationIds: string[];
  coAuthors: Array<{ kind: "user" | "agent"; id: string; label: string; ownerUserId?: string; harness?: string; system?: true }>;
  blockIds: string[];
  /** True only when `norn 1 facts` blocks changed between base and committed body; prose-only edits omit this. */
  factsChanged?: boolean;
  /** True when the commit originated from a live Yjs WebSocket turn (not an HTTP submitEdit). */
  fromLiveSocket?: boolean;
  /** Commit-time Channel cursor anchor for an Agent's page edit, when captured. */
  cursorAnchor?: PageEditCursorAnchor | null;
}

export class PageSessionConflict extends Error {
  constructor(readonly headRevision: number, readonly body: string) {
    super("The page changed since you read it in a way that overlaps your edit; merge into the current text and retry");
  }
}

function formatProgramGuardMessage(violations: readonly NornEditGuardViolation[]): string {
  const removed = violations.filter((v) => v.reason === "removed");
  const broken = violations.filter((v) => v.reason === "broken");
  const parts: string[] = [];
  if (removed.length) {
    const names = removed.map((v) => `\`${v.name}\``).join(", ");
    const flags = removed.map((v) => `--remove-program ${v.name}`).join(" ");
    parts.push(`running program${removed.length > 1 ? "s" : ""} ${names} would be removed from the page (keep the \`norn run\` block${removed.length > 1 ? "s" : ""}, or pass ${flags} to stop ${removed.length > 1 ? "them" : "it"} explicitly)`);
  }
  if (broken.length) {
    const items = broken.map((v) => `\`${v.name}\`: ${v.detail}`).join("; ");
    parts.push(`running program${broken.length > 1 ? "s" : ""} would no longer check (${items})`);
  }
  return `Edit refused: ${parts.join("; ")}.`;
}

export class PageSessionProgramGuardError extends Error {
  constructor(readonly violations: readonly NornEditGuardViolation[]) {
    super(formatProgramGuardMessage(violations));
  }
}

/** Agent edit blocked by the Memory write-budget ratchet (Z3 `memory_page_write_budget_decision`). */
export class PageSessionBloatGrowthError extends Error {
  readonly code = "page_bloat_growth_blocked" as const;
  constructor(readonly detail: {
    readonly sectionId?: string;
    readonly sectionTitle?: string;
    readonly beforeChars: number;
    readonly afterChars: number;
    readonly pageBeforeChars: number;
    readonly pageAfterChars: number;
  }) {
    const section = detail.sectionTitle
      ? `section "${detail.sectionTitle}" ${detail.beforeChars}→${detail.afterChars} prose chars`
      : `page ${detail.pageBeforeChars}→${detail.pageAfterChars} prose chars`;
    super(
      `Memory write budget blocked agent growth (${section}). Rewrite the overweight section in place to current truth only, or split into a child page; shrink/flat edits always pass.`,
    );
  }
}

/** Agents and Layer-2 Memory Organizer (which may commit as `kind: "user"`) hit the write budget. */
function principalSubjectToWriteBudget(principal: PageSessionPrincipal): boolean {
  if (principal.kind === "agent") return true;
  return typeof principal.label === "string" && principal.label.startsWith("Memory Organizer");
}

/** An editor whose edits are not committed yet, with the sequence of their latest edit. */
export interface PendingEditor { principal: PageSessionPrincipal; seq: number }

/**
 * What a session persists, as one unit: the committed base, the CRDT state
 * (so the document keeps its identity across restarts and reconnects), and
 * who authored the edits not committed yet.
 */
export interface PageSessionState {
  base: PageHead;
  update: Uint8Array;
  editors: PendingEditor[];
  editSeq: number;
  /**
   * What a session kept by an earlier version still had to type of committed Agent edits, each with the
   * Agent's awareness id (page-stored-typing.ts). Read once: the rest goes in at once, without another commit.
   */
  typing?: Array<{ clientId: number; state: PageStoredTypingState }>;
  /** What a session kept before `typing`: each Agent's writing as page texts. Read once to recover it. */
  writing?: Array<{ shown: string; target: string }>;
  /** Where each Agent's caret rests, by awareness client id (absent before carets rested). */
  agents?: RestingAgent[];
  /** Delivery receipts, saved atomically with the document they describe. */
  outputs?: StoredPageOutputReceipt[];
  /** Document fingerprints last read by live co-writer Runs, so socket reconnects do not re-ask over unchanged text. */
  coWriters?: SeenCoWriter[];
  /** Number of `docChunk:[<gen>:]0..N-1` records storing the whole-page Yjs state when it exceeds the inline limit. */
  docChunkCount?: number;
  /** Atomic generation id for `docChunk:<gen>:0..N-1` so in-flight writes never tear the committed generation. */
  docChunkGen?: string;
  /** Number of `baseBodyChunk:[<gen>:]0..N-1` records storing `base.body` when it exceeds the inline limit. */
  baseBodyChunkCount?: number;
  /** Atomic generation id for `baseBodyChunk:<gen>:0..N-1` so in-flight writes never tear the committed generation. */
  baseBodyChunkGen?: string;
  /** Monotonic CRDT lineage epoch; changes only when the live `Y.Doc` is rebuilt without prior Yjs state. */
  docEpoch?: string;
  /** Phase 3b-2 per-block `Y.Doc` sharding state (present when `block:<id>` keys are persisted). */
  shardMode?: "blocks";
  blockManifest?: BlockShardManifest;
  /** Chunked `blockManifest` JSON UTF-8 bytes when the manifest alone would push `"state"` toward 128 KiB. */
  blockManifestChunkCount?: number;
  blockManifestChunkGen?: string;
}

/** A co-writer Run's last observed document fingerprint, persisted across socket reconnects and DO restarts. */
export interface SeenCoWriter { key: string; bodyHash: string; at: number }

/**
 * An Agent's awareness as it last read or edited the page. Its caret rests
 * at its last edit while its Run lives, as a person's stays while their page
 * is open; readers show it only while that Run is live, so the session keeps
 * it until a newer one replaces it or it ages out.
 */
export interface RestingAgent { clientId: number; state: Record<string, unknown>; at: number }

export interface PageSessionPorts {
  /** Metadata from session-initiated co-writing turns; never text or browser paint measurements. */
  observeCoWriting?(principal: PageSessionPrincipal, event: PageCoWriteObservation): void;
  loadHead(principal: PageSessionPrincipal): Promise<PageHead>;
  /** Lightweight PG head metadata check on cold wake so persisted DO state never serves or overwrites a newer PG head. */
  loadHeadMeta?(principal: PageSessionPrincipal): Promise<{ revision: number; agentSuggestOnly: boolean } | null>;
  loadRevision(principal: PageSessionPrincipal, revision: number): Promise<string>;
  /** Commits a revision; returns the committed revision and the page head. */
  commit(principal: PageSessionPrincipal, input: PageCommitInput): Promise<PageSessionCommit>;
  persist(
    state: PageSessionState,
    shardDelta?: BlockShardPersistDelta,
    docChunks?: readonly Uint8Array[],
    baseBodyChunks?: readonly Uint8Array[],
    blockManifestChunks?: readonly Uint8Array[],
  ): Promise<void>;
  /** Load chunked whole-page Yjs state (`docChunk:[<gen>:]0..count-1`). Returns `null` if any chunk is missing. */
  loadDocChunks?(count: number, gen?: string): Promise<Uint8Array[] | null>;
  /** Load chunked `base.body` UTF-8 bytes (`baseBodyChunk:[<gen>:]0..count-1`). Returns `null` if any chunk is missing. */
  loadBaseBodyChunks?(count: number, gen?: string): Promise<Uint8Array[] | null>;
  /** Load chunked `blockManifest` JSON UTF-8 bytes (`manifestChunk:<gen>:0..count-1`). */
  loadBlockManifestChunks?(count: number, gen?: string): Promise<Uint8Array[] | null>;
  /** Load persisted per-block `Y.Doc` shards by `blockId` (Phase 3b-2). */
  loadShards?(blockIds: readonly string[]): Promise<ReadonlyMap<string, PersistedBlockShard>>;
  /** Whether Phase 3b-2 per-block `Y.Doc` sharding is enabled for this Space. */
  blockShardsEnabled?(): boolean;
  /** Threshold above which whole-page `update` is chunked (or omitted when no chunk store is wired). */
  monolithicUpdateLimitBytes?: number;
  send(connectionId: string, data: Uint8Array): void;
  broadcast(data: Uint8Array, exceptConnectionId?: string): void;
  /** Close a connection cleanly (e.g. code 4009 on CRDT lineage reset). */
  closeConnection?(connectionId: string, code: number, reason: string): void;
  /** A person typed. Wake co-writers that are not on the page; do not wait on it. */
  wakeCoWriters?(): void;
  /** Space-wide `norn 1 lib` catalog readable by `principal`, with this page's text overridden. */
  spaceLibraries?(principal: PageSessionPrincipal, overrideBody: string): Promise<SpaceLibraryCatalog>;
  /** Currently running Norn programs on this page, checked before committing a whole-document edit. */
  runningPrograms?(): Promise<ReadonlyArray<{ name: string }>>;
}

/** A committed revision as the repository answers it, and whether the page takes Agent edits as suggestions. */
export type PageSessionCommit = Omit<PageEditResult, "removedSections" | "scheduleProblems"> & {
  agentSuggestOnly: boolean;
  storageMode?: "legacy" | "blocks";
  activeBlocks?: readonly StoredPageBlock[];
};

export interface PageSessionPresent {
  name: string;
  color: string;
  kind: "user" | "agent";
  activity: string | null;
  blockId: string | null;
  conversationId: string | null;
}

export interface PageSessionConnection {
  id: string;
  principal: PageSessionPrincipal;
  canEdit: boolean;
  /**
   * An Agent's runtime co-writing the page live (page-co-writer.ts): it is not a replica of the
   * document; it hears turns and answers with the Agent's words.
   */
  coWriter?: boolean;
  /**
   * A co-writer that streams what its Agent writes from a conversation (`⟦write page:<id>⟧`): it opens
   * its turns itself and is asked nothing.
   */
  streams?: boolean;
  /** Inputs stay on this socket; assistant output arrives through acknowledged HTTP. */
  acknowledged?: boolean;
  /** The runtime sends `{ type: "started", turn }` when its harness begins executing a session-asked turn. */
  reportsStart?: boolean;
  /** Ordinary launch input, composed with the first Page request by the Hub once. */
  initialInput?: string;
}

/** Kept past any Run's life; readers already hide the caret of a sleeping Run. */
const AGENT_REST_MS = 24 * 60 * 60_000;
/** A human client renews its awareness every 15 s and drops others' after 30 s. */
const AGENT_RENEW_MS = 15_000;
/** How long an Agent counts as present after it read or edited, for readers that cannot tell its Run is live. */
const AGENT_PRESENT_MS = 30_000;
const MAX_SEEN_CO_WRITERS = 64;

function principalKey(principal: PageSessionPrincipal): string {
  return `${principal.kind}:${principal.id}`;
}

/** Identifies one live co-writer Run across socket reconnects. */
function coWriterRunKey(principal: PageSessionPrincipal): string | null {
  if (principal.kind !== "agent") return null;
  if (principal.runProof) {
    return `${principal.id}:${principal.runProof.runId}:${principal.runProof.executionKey}`;
  }
  return principal.conversationId ? `${principal.id}:${principal.conversationId}` : null;
}

/** Fast synchronous fingerprint of canonical page markdown for reconnect change detection. */
function markdownFingerprint(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (code + i), 0x85ebca6b) >>> 0;
  }
  return `${text.length}:${h1.toString(16)}:${h2.toString(16)}`;
}

/** Stable 31-bit awareness client id for an Agent, distinct from Yjs's random ids in practice. */
function agentClientId(key: string): number {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return (hash & 0x3fffffff) | 0x40000000;
}

/**
 * Runs `change` with the document writing as `clientId`, so the text it adds
 * carries that author's id and the page editor can mark it as theirs.
 */
function authoredAs<T>(doc: Y.Doc, clientId: number, change: () => T): T {
  const own = doc.clientID;
  doc.clientID = clientId;
  try {
    return change();
  } finally {
    doc.clientID = own;
  }
}

function encodeCoWrite(request: PageCoWriteRequest): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, PAGE_MESSAGE_CO_WRITE);
  encoding.writeVarString(encoder, JSON.stringify(request));
  return encoding.toUint8Array(encoder);
}

export function encodeNotice(notice: Record<string, unknown>): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, PAGE_MESSAGE_NOTICE);
  encoding.writeVarString(encoder, JSON.stringify(notice));
  return encoding.toUint8Array(encoder);
}

/** The document's markdown, as the repository keeps it. */
export function pageFragmentMarkdown(fragment: Y.XmlFragment): string {
  return pageDocToMarkdown(yXmlFragmentToProseMirrorRootNode(fragment, pageSchema));
}

/**
 * Resolves a section slug (`blockId`) or page top (`""`) inside a live Yjs Page fragment
 * into a `Y.RelativePosition` so an Agent's viewing cursor renders directly on that section
 * in the Page editor, unified with Human viewing/editing cursors.
 */
export function pageFragmentBlockCursor(
  fragment: Y.XmlFragment,
  blockId: string,
): Y.RelativePosition | null {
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

/**
 * Brings the document to `markdown` with the smallest structural update, and
 * returns where the change ends, as a cursor for the one who made it, and
 * where the first line it touched starts.
 */
export function setPageFragmentMarkdown(fragment: Y.XmlFragment, markdown: string, origin: unknown):
  { cursor: Y.RelativePosition | null; block: string; from?: Y.RelativePosition | null } {
  const doc = fragment.doc!;
  const before = yXmlFragmentToProseMirrorRootNode(fragment, pageSchema);
  const rawAfter = markdownToPageDoc(markdown);
  // The Markdown projection excludes a reader's unfinished trailing separator.
  // An unchanged projection must leave those live editor bytes in place.
  if (fragment.length > 0 && pageDocToMarkdown(before) === pageDocToMarkdown(rawAfter)) {
    return { cursor: null, block: "" };
  }
  const after = fragment.length > 0 ? preserveLiveEmptyParagraphs(before, rawAfter) : rawAfter;
  const start = before.content.findDiffStart(after.content);
  const end = before.content.findDiffEnd(after.content);
  if (start === null || !end) {
    return { cursor: null, block: "" };
  }
  const meta = { mapping: new Map(), isOMark: new Map() };
  doc.transact(() => updateYFragment(doc, fragment, after, meta), origin);
  // The cursor rests at the end of the last line the change touched.
  const $end = Selection.near(after.resolve(Math.min(end.b, after.content.size)), -1).$head;
  const pos = $end.parent.isTextblock ? $end.end() : $end.pos;
  const $start = Selection.near(after.resolve(Math.min(start, end.b, after.content.size)), 1).$head;
  const first = $start.parent.isTextblock ? $start.start() : $start.pos;
  return { cursor: absolutePositionToRelativePosition(pos, fragment, meta.mapping), block: pageDocBlockAt(after, pos),
    from: absolutePositionToRelativePosition(Math.min(first, pos), fragment, meta.mapping) };
}

function decodeDocStateVector(doc: Y.Doc): Map<number, number> {
  return Y.decodeStateVector(Y.encodeStateVector(doc));
}

function hasPositiveClock(sv: ReadonlyMap<number, number>): boolean {
  for (const clock of sv.values()) {
    if (clock > 0) return true;
  }
  return false;
}

function stateVectorsShareClient(
  clientSv: ReadonlyMap<number, number>,
  serverSv: ReadonlyMap<number, number>,
): boolean {
  for (const [clientId, clock] of clientSv) {
    if (clock > 0 && (serverSv.get(clientId) ?? 0) > 0) return true;
  }
  return false;
}

function updateMatchesServerLineage(
  update: Uint8Array,
  serverSv: ReadonlyMap<number, number>,
): "empty" | "shared" | "foreign" {
  const decoded = Y.decodeUpdate(update);
  if (decoded.structs.length === 0 && decoded.ds.clients.size === 0) return "empty";
  for (const clientId of decoded.ds.clients.keys()) {
    if ((serverSv.get(clientId) ?? 0) > 0) return "shared";
  }
  for (const struct of decoded.structs) {
    if ((serverSv.get(struct.id.client) ?? 0) > 0) return "shared";
    const item = struct as {
      origin?: { client: number } | null;
      rightOrigin?: { client: number } | null;
      parent?: { client?: number } | string | null;
    };
    if (item.origin && (serverSv.get(item.origin.client) ?? 0) > 0) return "shared";
    if (item.rightOrigin && (serverSv.get(item.rightOrigin.client) ?? 0) > 0) return "shared";
    if (
      item.parent
      && typeof item.parent === "object"
      && typeof item.parent.client === "number"
      && (serverSv.get(item.parent.client) ?? 0) > 0
    ) {
      return "shared";
    }
  }
  return "foreign";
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
  /** Agents co-writing the page live, by their runtime's connection. */
  private readonly coWriters = new Map<string, PageCoWriter>();
  /** Document fingerprints last read by live co-writer Runs, keyed by `coWriterRunKey`. */
  private readonly seenCoWriters = new Map<string, SeenCoWriter>();
  private readonly outputReceipts = new PageOutputReceipts();
  private readonly outputConnections = new Map<string, {
    expiresAt: number; notices: PageCoWriteRequest[]; source: string; turn: number; virtual: boolean;
  }>();
  private readonly sourceOutputs = new Map<string, string>();
  /** Bumped by every change to the document; its markdown is read at most once per change. */
  private version = 0;
  private cached: { version: number; markdown: string } | null = null;
  /** The last version known to match the committed base, so a keystroke never serializes the page. */
  private settledVersion = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private ended = false;
  private readonly blockShards = new PageBlockShardStore();
  private shardingActive = false;
  private shardsInSync = true;
  private staleShardIdsToClean: string[] = [];
  private persisting: Promise<void> | null = null;
  private persistPending = false;

  constructor(private readonly ports: PageSessionPorts) {
    this.attachDoc(new Y.Doc());
  }

  /**
   * Binds a fresh `Y.Doc` + `Awareness` instance to this session. Rebuilds
   * (`rebuildDocFromMarkdown`) call this so old `clientID`s from a corrupted
   * or redacted lineage never survive in `decodeDocStateVector(this.doc)`.
   */
  private attachDoc(doc: Y.Doc): void {
    const previousAwareness = this.awareness;
    const previousDoc = this.doc;
    const fragment = doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
    const awareness = new awarenessProtocol.Awareness(doc);
    // Awareness expires stale states on a 3 s interval, and a pending timer
    // keeps the Durable Object from hibernating: every open tab would bill
    // its whole wall-clock time. Stale states expire on arrival instead.
    clearInterval(awareness._checkInterval);
    awareness.setLocalState(null);
    this.doc = doc;
    this.fragment = fragment;
    this.awareness = awareness;
    this.connectionClients.clear();
    this.cached = null;
    this.version++;
    if (previousAwareness) previousAwareness.destroy();
    if (previousDoc) previousDoc.destroy();
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (this.doc !== doc) return;
      this.version++;
      if (origin === "load") return;
      if (origin !== "external-block" && this.shardingActive) {
        const synced = this.blockShards.syncFromWholeMarkdown(this.markdown(), origin);
        this.shardsInSync = synced !== null;
      }
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, PAGE_MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      this.ports.broadcast(encoding.toUint8Array(encoder),
        typeof origin === "string" ? origin : undefined);
      if (typeof origin === "string") {
        const connection = this.connections.get(origin);
        if (connection) this.noteEditor(connection.principal);
      }
      const human = typeof origin === "string" && this.connections.get(origin)?.principal.kind === "user";
      for (const [id, writer] of this.coWriters) if (origin !== id) writer.othersEdited(human);
      if (human) this.ports.wakeCoWriters?.();
      if (origin !== "external-block") {
        void this.persist().catch((error: unknown) => {
          console.warn("page session persist failed", {
            error: error instanceof Error ? error.message : String(error),
          });
        });
      }
    });
    awareness.on("update", ({ added, updated, removed }: {
      added: number[]; updated: number[]; removed: number[];
    }, origin: unknown) => {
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

  /** One write policy for each live co-writer, derived from the current connection and page. */
  private canCoWrite(connection: PageSessionConnection): boolean {
    return connection.canEdit && this.base?.agentSuggestOnly === false;
  }

  private refreshCoWriters(): void {
    for (const [id, writer] of this.coWriters) {
      const connection = this.connections.get(id);
      writer.setWritable(connection !== undefined && this.canCoWrite(connection));
    }
  }

  private committedIdentity?: ReturnType<typeof liveIdentity>;

  private setHead(head: PageHead): void {
    this.committedIdentity = liveIdentity(this.fragment);
    this.base = head;
    this.refreshCoWriters();
  }

  /** Runs session mutations one at a time. */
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

  private stampDocEpoch(epoch: string): void {
    this.currentDocEpoch = epoch;
    const meta = this.doc.getMap<string>(PAGE_SESSION_META_MAP);
    if (meta.get("docEpoch") !== epoch) {
      this.doc.transact(() => { meta.set("docEpoch", epoch); }, "load");
    }
  }

  private restorePersistedUpdate(update: Uint8Array, persistedEpoch?: string): void {
    Y.applyUpdate(this.doc, update, "load");
    this.currentDocEpoch = persistedEpoch
      || this.doc.getMap<string>(PAGE_SESSION_META_MAP).get("docEpoch")
      || crypto.randomUUID();
    this.rebuiltLineage = false;
  }

  private rebuildDocFromMarkdown(markdown: string): void {
    // Instantiate a brand-new Y.Doc so no clientID from a corrupted or redacted
    // lineage remains in decodeDocStateVector(this.doc) to bypass lineage checks.
    this.attachDoc(new Y.Doc());
    setPageFragmentMarkdown(this.fragment, markdown, "load");
    this.stampDocEpoch(crypto.randomUUID());
    this.rebuiltLineage = true;
  }

  /**
   * Self-heals an uncommitted live document that holds a pre-#2920 full-document
   * CRDT duplication of `base.body`. Rebuilds cleanly from committed `base.body`,
   * clears stale pending editors, and resets connected replicas so the corruption
   * is never merged into future edits or committed to Postgres.
   */
  private healDuplicatedLiveDoc(reason: "load" | "commit" | "submit_edit"): boolean {
    if (!this.base) return false;
    const live = this.markdown();
    if (live === this.base.body || !isDuplicatedFullPageCorruption(this.base.body, live)) {
      return false;
    }
    console.warn("page session healed duplicated live document", {
      reason,
      revision: this.base.revision,
      baseBytes: utf8ByteLength(this.base.body),
      liveBytes: utf8ByteLength(live),
    });
    this.editors.clear();
    this.rebuildDocFromMarkdown(this.base.body);
    if (this.shardingActive) {
      this.blockShards.syncFromWholeMarkdown(this.base.body, "load");
    }
    for (const [connectionId, connection] of this.connections) {
      if (!connection.coWriter) this.rejectForeignLineage(connectionId);
    }
    this.settle();
    return true;
  }

  private rejectForeignLineage(connectionId: string): void {
    this.connectionLineage.set(connectionId, "rejected");
    this.ports.send(connectionId, encodeNotice({
      type: "session-reset",
      reason: "crdt_lineage_mismatch",
      ...(this.currentDocEpoch ? { docEpoch: this.currentDocEpoch } : {}),
    }));
    this.ports.closeConnection?.(
      connectionId,
      PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
      "Page session lineage reset",
    );
  }

  private wantsBlockShards(storageMode?: "legacy" | "blocks"): boolean {
    return storageMode === "blocks" && this.ports.blockShardsEnabled?.() === true;
  }

  private reconcileShardsAfterCommit(
    storageMode: "legacy" | "blocks" | undefined,
    activeBlocks: readonly StoredPageBlock[] | undefined,
  ): void {
    if (storageMode === "blocks" && activeBlocks && this.ports.blockShardsEnabled?.() === true) {
      if (!this.shardingActive) {
        this.blockShards.seedFromBlocks(activeBlocks);
        this.shardingActive = true;
      } else {
        this.blockShards.reconcileCommittedBlocks(activeBlocks);
      }
      const live = this.markdown();
      if (live !== this.blockShards.reassembleMarkdown()) {
        this.shardsInSync = this.blockShards.syncFromWholeMarkdown(live, "post-commit") !== null;
      } else {
        this.shardsInSync = true;
      }
    } else if (storageMode === "legacy" && this.shardingActive) {
      this.staleShardIdsToClean.push(...this.blockShards.blockOrder);
      this.blockShards.destroy();
      this.shardingActive = false;
      this.shardsInSync = true;
    }
  }
  /** The live document, as markdown. */
  markdown(): string {
    if (this.cached?.version !== this.version) {
      this.cached = { version: this.version, markdown: pageFragmentMarkdown(this.fragment) };
    }
    return this.cached.markdown;
  }

  /** The live document may differ from what was last committed. */
  get hasPendingEdits(): boolean { return this.base !== null && this.version !== this.settledVersion; }

  /** Marks the document settled when it reads as the committed base. */
  private settle(): void {
    if (this.base && this.markdown() === this.base.body) this.settledVersion = this.version;
  }

  /**
   * The session compares, merges and commits canonical markdown: a head
   * written by hand or over git reads as the document it describes.
   */
  private canonical(head: PageHead): PageHead {
    return { ...head, body: canonicalPageMarkdown(head.body) };
  }

  private noteEditor(principal: PageSessionPrincipal): void {
    this.editors.set(principalKey(principal), { principal, seq: ++this.editSeq });
  }

  /**
   * Restores persisted session state, or loads the head for the first reader. A page made from a
   * document someone was already writing starts from that document itself (`seed`), so the editor
   * they keep typing in merges into the session instead of writing the page a second time.
   */
  async ensureLoaded(principal: PageSessionPrincipal, persisted?: PageSessionState | null,
    seed?: Uint8Array): Promise<void> {
    if (this.base) return;
    await this.serial(async () => {
      if (this.base) return;
      if (persisted) {
        this.outputReceipts.restore(persisted.outputs ?? []);
        let needsPersist = false;
        let restoredFromShards = false;
        if ((persisted.baseBodyChunkCount ?? 0) > 0) {
          const baseChunks = await this.ports.loadBaseBodyChunks?.(
            persisted.baseBodyChunkCount!,
            persisted.baseBodyChunkGen,
          );
          if (baseChunks && baseChunks.length === persisted.baseBodyChunkCount) {
            persisted = {
              ...persisted,
              base: { ...persisted.base, body: new TextDecoder().decode(concatByteChunks(baseChunks)) },
            };
          } else {
            const freshHead = this.canonical(await this.ports.loadHead(principal));
            persisted = { ...persisted, base: freshHead };
            needsPersist = true;
          }
        }
        let persistedUpdate: Uint8Array | null = null;
        if (persisted.update.byteLength > 0) {
          persistedUpdate = persisted.update;
        } else if ((persisted.docChunkCount ?? 0) > 0 && this.ports.loadDocChunks) {
          const chunks = await this.ports.loadDocChunks(persisted.docChunkCount!, persisted.docChunkGen);
          if (chunks && chunks.length === persisted.docChunkCount) {
            const combined = concatByteChunks(chunks);
            if (combined.byteLength > 0) persistedUpdate = combined;
          }
        }
        let blockManifest = persisted.blockManifest;
        if (!blockManifest && (persisted.blockManifestChunkCount ?? 0) > 0 && this.ports.loadBlockManifestChunks) {
          const manifestChunks = await this.ports.loadBlockManifestChunks(
            persisted.blockManifestChunkCount!,
            persisted.blockManifestChunkGen,
          );
          if (manifestChunks && manifestChunks.length === persisted.blockManifestChunkCount) {
            try {
              blockManifest = JSON.parse(new TextDecoder().decode(concatByteChunks(manifestChunks))) as BlockShardManifest;
            } catch {
              blockManifest = undefined;
            }
          }
        }
        if (persisted.shardMode === "blocks" && blockManifest) {
          const manifest = blockManifest;
          const loadedShards = await this.ports.loadShards?.(manifest.order);
          restoredFromShards = Boolean(
            loadedShards && this.blockShards.restoreFromPersisted(manifest, loadedShards),
          );
          if (persistedUpdate) {
            this.restorePersistedUpdate(persistedUpdate, persisted.docEpoch);
          } else if (restoredFromShards) {
            this.rebuildDocFromMarkdown(this.blockShards.reassembleMarkdown());
            needsPersist = true;
          } else {
            const freshHead = this.canonical(await this.ports.loadHead(principal));
            this.rebuildDocFromMarkdown(freshHead.body);
            if (this.wantsBlockShards(freshHead.storageMode) && freshHead.blocks) {
              this.blockShards.seedFromBlocks(freshHead.blocks);
              restoredFromShards = true;
            }
            persisted = { ...persisted, base: freshHead };
            needsPersist = true;
          }
          if (this.wantsBlockShards(persisted.base.storageMode) && restoredFromShards) {
            this.shardingActive = true;
            if (persistedUpdate) {
              const live = this.markdown();
              if (live !== this.blockShards.reassembleMarkdown()) {
                this.blockShards.syncFromWholeMarkdown(live, "load");
              }
            }
          } else {
            // Smooth rollback: flag disabled -> switch back to monolithic "state" and clean block:* keys.
            this.shardingActive = false;
            this.staleShardIdsToClean.push(...manifest.order);
            this.blockShards.destroy();
            needsPersist = true;
          }
        } else {
          if (persistedUpdate) {
            this.restorePersistedUpdate(persistedUpdate, persisted.docEpoch);
          } else {
            const freshHead = this.canonical(await this.ports.loadHead(principal));
            this.rebuildDocFromMarkdown(freshHead.body);
            persisted = { ...persisted, base: freshHead };
            needsPersist = true;
          }
          if (this.wantsBlockShards(persisted.base.storageMode)) {
            const freshHead = this.canonical(await this.ports.loadHead(principal));
            if (freshHead.storageMode === "blocks" && freshHead.blocks) {
              this.blockShards.seedFromBlocks(freshHead.blocks);
              const live = this.markdown();
              if (live !== this.blockShards.reassembleMarkdown()) {
                this.blockShards.syncFromWholeMarkdown(live, "load");
              }
              this.shardingActive = true;
              needsPersist = true;
            }
          }
        }
        this.setHead(this.canonical(persisted.base));
        this.editSeq = persisted.editSeq;
        for (const editor of persisted.editors) this.editors.set(principalKey(editor.principal), editor);
        for (const agent of persisted.agents ?? []) {
          const user = agent.state.user as { kind?: unknown } | undefined;
          if (user?.kind !== "agent") {
            needsPersist = true;
            continue;
          }
          if (Date.now() - agent.at < AGENT_REST_MS) this.resting.set(agent.clientId, agent);
        }
        for (const seen of persisted.coWriters ?? []) {
          if (Date.now() - seen.at < AGENT_REST_MS) this.seenCoWriters.set(seen.key, seen);
        }
        this.renewAgents(0);
        // A session kept from before pages were documents holds markdown text:
        // its pending edits move into the document, and the text is emptied.
        const legacy = this.doc.getText(LEGACY_MARKDOWN_TEXT);
        if (legacy.length) {
          const text = legacy.toString();
          this.doc.transact(() => {
            if (this.fragment.length === 0) setPageFragmentMarkdown(this.fragment, text, "load");
            legacy.delete(0, legacy.length);
          }, "load");
          needsPersist = true;
        }
        if (!legacy.length && persisted.typing?.length) {
          // Edits committed but still being typed in when an earlier version stopped go in whole now, around
          // people's uncommitted edits: what was not typed yet is no person's deletion.
          for (const { clientId, state } of persisted.typing) {
            authoredAs(this.doc, clientId, () => finishStoredTyping(this.doc, state, "load"));
          }
          needsPersist = true;
        } else if (!legacy.length && persisted.writing?.length) {
          // A session kept by an earlier version tracked each Agent's writing apart.
          let text = this.markdown();
          for (const stream of persisted.writing) {
            const merged = mergePageText(stream.shown, text, stream.target);
            if (merged.ok) text = merged.text;
          }
          setPageFragmentMarkdown(this.fragment, text, "load");
          needsPersist = true;
        } else if (!legacy.length && this.editors.size === 0 && this.markdown() !== this.base!.body) {
          // Text that differs from the committed page with no edit pending is no person's: every person's
          // change notes its author until a commit takes it in. It is what an Agent's edit left when it
          // could not be written in whole, so the page reads as committed again.
          setPageFragmentMarkdown(this.fragment, this.base!.body, "load");
          if (this.shardingActive) this.blockShards.syncFromWholeMarkdown(this.base!.body, "load");
          needsPersist = true;
        }
        if (this.healDuplicatedLiveDoc("load")) needsPersist = true;
        // Verify persisted DO baseline against authoritative PG head_revision and
        // agentSuggestOnly on cold wake so out-of-band PG updates (Notion import,
        // document transactions, failed reloads) are never served or clobbered.
        if (this.ports.loadHeadMeta && principal.id !== "system:page-session-rehydrate") {
          const pgMeta = await this.ports.loadHeadMeta(principal).catch(() => null);
          if (pgMeta) {
            if (pgMeta.revision > this.base!.revision) {
              const freshHead = this.canonical(await this.ports.loadHead(principal));
              this.adopt(this.base!.body, freshHead.body, "server");
              this.setHead(freshHead);
              this.reconcileShardsAfterCommit(freshHead.storageMode, freshHead.blocks);
              needsPersist = true;
            } else if (pgMeta.agentSuggestOnly !== this.base!.agentSuggestOnly) {
              this.setHead({ ...this.base!, agentSuggestOnly: pgMeta.agentSuggestOnly });
              needsPersist = true;
            }
          }
        }
        if (needsPersist) await this.persist();
        this.settle();
        return;
      }
      const { crdtState, ...loaded } = await this.ports.loadHead(principal);
      const head = this.canonical(loaded);
      // A seeded document is the page as written, down to the empty line its author is typing into;
      // its markdown, the head, was read from it.
      if (seed) Y.applyUpdate(this.doc, seed, "load");
      else {
        if (crdtState) Y.applyUpdate(this.doc, crdtState, "load");
        setPageFragmentMarkdown(this.fragment, head.body, "load");
      }
      this.rebuiltLineage = false;
      this.stampDocEpoch(crypto.randomUUID());
      this.setHead(head);
      if (this.wantsBlockShards(head.storageMode) && head.blocks) {
        this.blockShards.seedFromBlocks(head.blocks);
        if (seed) {
          const live = this.markdown();
          if (live !== this.blockShards.reassembleMarkdown()) {
            this.blockShards.syncFromWholeMarkdown(live, "load");
          }
        }
        this.shardingActive = true;
      }
      this.settledVersion = this.version;
      // The document's CRDT identity is kept from its first load, so replicas
      // that reconnect after a restart merge instead of duplicating the text.
      await this.persist();
    });
  }

  /**
   * Wait for any in-flight coalesced DO storage persistence to finish, and retry once
   * if an earlier fire-and-forget persist failed transiently leaving `persistPending` true.
   */
  async flushPersist(): Promise<void> {
    while (this.persisting) {
      await this.persisting;
    }
    if (this.persistPending && this.base && !this.ended) {
      await this.persist();
    }
  }

  private async drainPersist(): Promise<void> {
    while (this.persistPending && this.base && !this.ended) {
      this.persistPending = false;
      try {
        await this.persistOnce();
      } catch (error) {
        this.persistPending = true;
        throw error;
      }
    }
  }

  private async persist(): Promise<void> {
    if (!this.base || this.ended) return;
    this.persistPending = true;
    while (this.persisting) {
      await this.persisting;
      if (!this.persistPending || !this.base || this.ended) return;
    }
    const active = this.drainPersist();
    const settled = active.catch(() => undefined);
    this.persisting = settled;
    try {
      await active;
    } finally {
      if (this.persisting === settled) {
        this.persisting = null;
      }
    }
  }

  private async persistOnce(): Promise<void> {
    if (!this.base || this.ended) return;
    const limit = this.ports.monolithicUpdateLimitBytes ?? DEFAULT_MONOLITHIC_UPDATE_LIMIT_BYTES;
    const baseBodyBytes = new TextEncoder().encode(this.base.body);
    const rawUpdate = Y.encodeStateAsUpdate(this.doc);
    // Enforce the combined inline budget (`base.body` + `update` <= limit) so mid-sized
    // 65-96 KiB pages never exceed Cloudflare DO's 128 KiB per-key storage ceiling.
    const combinedExceedsLimit = baseBodyBytes.byteLength + rawUpdate.byteLength > limit;
    let storedBaseBody = this.base.body;
    let inlineBaseBytes = baseBodyBytes.byteLength;
    let baseBodyChunks: Uint8Array[] | undefined;
    let baseBodyChunkGen: string | undefined;
    if (
      this.ports.loadBaseBodyChunks
      && (baseBodyBytes.byteLength > limit || (combinedExceedsLimit && baseBodyBytes.byteLength >= rawUpdate.byteLength))
    ) {
      baseBodyChunks = splitBytesIntoChunks(baseBodyBytes);
      baseBodyChunkGen = crypto.randomUUID();
      storedBaseBody = "";
      inlineBaseBytes = 0;
    }
    const baseSummary: PageHead = {
      revision: this.base.revision,
      body: storedBaseBody,
      agentSuggestOnly: this.base.agentSuggestOnly,
      ...(this.base.storageMode ? { storageMode: this.base.storageMode } : {}),
    };
    const docEpoch = this.currentDocEpoch || (this.currentDocEpoch = crypto.randomUUID());
    let update = rawUpdate;
    let docChunks: Uint8Array[] | undefined;
    let docChunkGen: string | undefined;
    if (rawUpdate.byteLength > limit || inlineBaseBytes + rawUpdate.byteLength > limit) {
      if (this.ports.loadDocChunks) {
        docChunks = splitBytesIntoChunks(rawUpdate);
        docChunkGen = crypto.randomUUID();
        update = new Uint8Array(0);
      } else if (this.shardingActive) {
        update = new Uint8Array(0);
      }
    }
    const docChunkFields = {
      ...(docChunks ? { docChunkCount: docChunks.length, docChunkGen } : {}),
      ...(baseBodyChunks ? { baseBodyChunkCount: baseBodyChunks.length, baseBodyChunkGen } : {}),
    };
    if (this.shardingActive) {
      const shardSnapshot = this.blockShards.peekPersistDelta();
      const manifestBytes = new TextEncoder().encode(JSON.stringify(shardSnapshot.delta.manifest));
      let inlineManifest: BlockShardManifest | undefined = shardSnapshot.delta.manifest;
      let blockManifestChunks: Uint8Array[] | undefined;
      let blockManifestChunkGen: string | undefined;
      if (this.ports.loadBlockManifestChunks && manifestBytes.byteLength > MAX_INLINE_BLOCK_MANIFEST_BYTES) {
        blockManifestChunks = splitBytesIntoChunks(manifestBytes);
        blockManifestChunkGen = crypto.randomUUID();
        inlineManifest = undefined;
      }
      await this.ports.persist(
        {
          base: baseSummary,
          update,
          ...docChunkFields,
          docEpoch,
          editors: [...this.editors.values()],
          editSeq: this.editSeq,
          agents: [...this.resting.values()],
          outputs: this.outputReceipts.snapshot(),
          coWriters: [...this.seenCoWriters.values()],
          shardMode: "blocks",
          ...(inlineManifest ? { blockManifest: inlineManifest } : {}),
          ...(blockManifestChunks
            ? { blockManifestChunkCount: blockManifestChunks.length, blockManifestChunkGen }
            : {}),
        },
        shardSnapshot.delta,
        docChunks,
        baseBodyChunks,
        blockManifestChunks,
      );
      this.blockShards.ackPersistDelta(shardSnapshot);
      return;
    }
    const pendingCleanupIds = this.staleShardIdsToClean.length > 0
      ? [...this.staleShardIdsToClean]
      : [];
    const cleanupDelta: BlockShardPersistDelta | undefined = pendingCleanupIds.length > 0
      ? {
          manifest: { order: [], meta: {} },
          dirtyShards: [],
          removedBlockIds: pendingCleanupIds,
        }
      : undefined;
    await this.ports.persist(
      {
        base: baseSummary,
        update,
        ...docChunkFields,
        docEpoch,
        editors: [...this.editors.values()],
        editSeq: this.editSeq,
        agents: [...this.resting.values()],
        outputs: this.outputReceipts.snapshot(),
        coWriters: [...this.seenCoWriters.values()],
      },
      cleanupDelta,
      docChunks,
      baseBodyChunks,
    );
    if (pendingCleanupIds.length > 0) {
      const cleaned = new Set(pendingCleanupIds);
      this.staleShardIdsToClean = this.staleShardIdsToClean.filter((id) => !cleaned.has(id));
    }
  }

  private noteCoWriterRead(principal: PageSessionPrincipal, markdown: string, shouldPersist = true): void {
    const key = coWriterRunKey(principal);
    if (!key) return;
    const now = Date.now();
    for (const [k, entry] of this.seenCoWriters) {
      if (now - entry.at >= AGENT_REST_MS) this.seenCoWriters.delete(k);
    }
    this.seenCoWriters.delete(key);
    this.seenCoWriters.set(key, { key, bodyHash: markdownFingerprint(markdown), at: now });
    while (this.seenCoWriters.size > MAX_SEEN_CO_WRITERS) {
      const oldest = this.seenCoWriters.keys().next().value;
      if (oldest === undefined) break;
      this.seenCoWriters.delete(oldest);
    }
    if (shouldPersist) {
      void this.persist().catch((error: unknown) => {
        console.warn("page session co-writer persist failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }
  }

  private hasHumanConnections(): boolean {
    for (const connection of this.connections.values()) {
      if (connection.principal.kind === "user" && !connection.coWriter) return true;
    }
    return false;
  }

  /** An authorized, ordered write from the Hub's assistant-output parser. */
  async output(principal: PageSessionPrincipal, write: PageOutputWrite): Promise<PageOutputReceipt> {
    return this.serial(async () => {
      if (this.ended || !this.base || principal.kind !== "agent" || !principal.runProof || this.base.agentSuggestOnly) {
        return { status: "rejected", seq: write.seq };
      }
      for (const [id, connection] of this.outputConnections) if (connection.expiresAt <= Date.now()) {
        if (connection.virtual) this.disconnect(connection.source);
        if (this.sourceOutputs.get(connection.source) === id) this.sourceOutputs.delete(connection.source);
        this.outputConnections.delete(id);
      }
      const id = JSON.stringify(["output", principal.id, principal.runProof, write.stream]);
      return this.outputReceipts.receive(id, write, {
        persist: () => this.persist(),
        apply: (first) => {
          const source = write.session ?? id;
          const connection = this.connections.get(source);
          const proof = connection?.principal.runProof;
          const native = write.session !== undefined && connection?.acknowledged && !connection.streams &&
            connection.principal.id === principal.id && connection.principal.kind === "agent" &&
            proof?.runId === principal.runProof!.runId && proof?.instanceId === principal.runProof!.instanceId &&
            proof?.executionKey === principal.runProof!.executionKey && this.canCoWrite(connection);
          if (write.reply.type === "cancel") {
            if (native || this.outputConnections.get(id)?.virtual) this.coWriters.get(source)?.cancelTurn(write.reply.turn);
            return [];
          }
          if (first) {
            const linked = this.sourceOutputs.get(source);
            if (write.session && (!native || write.reply.type !== "answer" ||
                !this.coWriters.get(source)?.acceptsTurn(write.reply.turn) ||
                (linked && this.outputConnections.get(linked)?.turn === write.reply.turn))) {
              return [{ type: "interrupt", turn: write.reply.turn }];
            }
            this.outputConnections.set(id, { expiresAt: write.expiresAt, notices: [], source,
              turn: write.reply.turn, virtual: !write.session });
            this.sourceOutputs.set(source, id);
            if (!write.session) this.connect({ id, principal, canEdit: true, coWriter: true, streams: true });
          }
          const output = this.outputConnections.get(id);
          const writer = this.coWriters.get(source);
          const accepted = output && (!write.session || native) && (write.reply.type === "answer"
            ? writer?.acceptsTurn(write.reply.turn) : writer?.receive(write.reply));
          const notices = output?.notices.splice(0) ?? [];
          if (!accepted && !notices.some((notice) => notice.type === "limited" || notice.type === "interrupt")) {
            notices.push({ type: "interrupt", turn: write.reply.turn });
          }
          return notices;
        },
      });
    });
  }

  /**
   * Puts resting Agent carets back in awareness when they are older than
   * `staleMs`. Awareness drops a state nobody renews within 30 s; the session
   * renews the Agents' alongside the heartbeats of the people reading.
   */
  private renewAgents(staleMs: number): void {
    const now = Date.now();
    for (const agent of this.resting.values()) {
      if (now - agent.at >= AGENT_REST_MS) { this.resting.delete(agent.clientId); continue; }
      const meta = this.awareness.meta.get(agent.clientId);
      if (this.awareness.getStates().has(agent.clientId) && meta && now - meta.lastUpdated < staleMs) continue;
      this.applyAgentState(agent.clientId, agent.state);
    }
  }

  /** Drops states nobody renewed within Awareness's timeout, as its interval would have. */
  private dropOutdated(): void {
    const now = Date.now();
    const outdated = [...this.awareness.meta].filter(([clientId, meta]) =>
      this.awareness.states.has(clientId) && now - meta.lastUpdated >= awarenessProtocol.outdatedTimeout)
      .map(([clientId]) => clientId);
    if (outdated.length) awarenessProtocol.removeAwarenessStates(this.awareness, outdated, "timeout");
  }

  /** `resumed`: the connection was open before the session woke, so a co-writer has read the page already. */
  connect(connection: PageSessionConnection, options: { resumed?: boolean } = {}): void {
    this.connections.set(connection.id, connection);
    if (connection.coWriter) {
      const writer = new PageCoWriter(this.coWriterHost(connection), { streams: connection.streams === true,
        immediate: connection.acknowledged === true || this.outputConnections.has(connection.id),
        reportsStart: connection.reportsStart === true });
      this.coWriters.set(connection.id, writer);
      const key = !connection.streams && !connection.initialInput ? coWriterRunKey(connection.principal) : null;
      const seen = key ? this.seenCoWriters.get(key) : undefined;
      const unchangedReconnect = Boolean(seen && Date.now() - seen.at < AGENT_REST_MS
        && seen.bodyHash === markdownFingerprint(this.markdown()));
      writer.start(this.canCoWrite(connection), options.resumed === true || unchangedReconnect);
      return;
    }
    if (options.resumed === true && this.rebuiltLineage) {
      // A hibernated replica from before a markdown rebuild holds a foreign Y.Doc lineage;
      // syncing it would merge two disjoint copies of the entire page. Force a clean reset.
      this.rejectForeignLineage(connection.id);
      return;
    }
    this.connectionLineage.set(connection.id, options.resumed === true ? "verified" : "pending");
    // Send session metadata (including `docEpoch`) BEFORE SyncStep1 so reconnecting
    // clients can verify CRDT lineage before exchanging any Yjs updates (parity with ChannelBlockSession).
    this.ports.send(connection.id, encodeNotice({
      type: "session",
      headRevision: this.base?.revision ?? null,
      canEdit: connection.canEdit,
      ...(this.currentDocEpoch ? { docEpoch: this.currentDocEpoch } : {}),
    }));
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
      // It leaves as any Agent leaves its edits: its caret rests at its last change and what it just wrote
      // stays marked while fresh, but nothing it wrote can be taken back from it, and its note goes with it.
      const resting = principal ? this.resting.get(agentClientId(principalKey(principal)))?.state : undefined;
      const fresh = Array.isArray(resting?.wrote) && (resting.wrote as Array<{ at?: unknown }>)
        .some((change) => typeof change.at === "number" && Date.now() - change.at < PAGE_AGENT_INK_MS);
      if (principal && resting && fresh) {
        const { undo: _undo, say: _say, ...left } = resting;
        this.agentAwareness(principal, { ...left, activity: "watching" });
      } else if (principal) this.agentAwareness(principal, null);
    }
    const owned = this.connectionClients.get(connectionId);
    this.connections.delete(connectionId);
    this.sourceOutputs.delete(connectionId);
    this.connectionClients.delete(connectionId);
    this.connectionLineage.delete(connectionId);
    if (owned?.size) awarenessProtocol.removeAwarenessStates(this.awareness, [...owned], "close");
  }

  /** A person takes back what the Agent co-writing from `conversationId` last wrote. */
  undoCoWriting(conversationId: string, by: string): "undone" | "changed" | "nothing" {
    let latest: PageCoWriter | undefined;
    for (const [id, writer] of this.coWriters) {
      if (this.connections.get(id)?.principal.conversationId === conversationId && writer.undoWrittenAt !== null &&
          writer.undoWrittenAt >= (latest?.undoWrittenAt ?? -1)) latest = writer;
    }
    return latest?.undo(by) ?? "nothing";
  }

  setCanEdit(connectionId: string, canEdit: boolean): void {
    const connection = this.connections.get(connectionId);
    if (!connection || connection.canEdit === canEdit) return;
    connection.canEdit = canEdit;
    this.refreshCoWriters();
    this.ports.send(connectionId, encodeNotice({ type: "access", canEdit }));
  }

  /** Handles one binary frame from a connection. Read-only connections cannot write. */
  receive(connectionId: string, data: Uint8Array): void {
    const connection = this.connections.get(connectionId);
    if (!connection) return;
    const decoder = decoding.createDecoder(data);
    const type = decoding.readVarUint(decoder);
    if (connection.coWriter) {
      // A co-writer only answers its turns; the document is written for it, under its caret.
      if (type !== PAGE_MESSAGE_CO_WRITE) return;
      const reply = parsePageCoWriteReply(JSON.parse(decoding.readVarString(decoder)) as unknown);
      if (!reply) return;
      // Acknowledged co-writers deliver assistant text over HTTP, never this socket;
      // only turn-start liveness signals arrive here.
      if (connection.acknowledged && reply.type !== "started") return;
      this.coWriters.get(connectionId)?.receive(reply);
      return;
    }
    if (type === PAGE_MESSAGE_SYNC) {
      const lineage = this.connectionLineage.get(connectionId) ?? "pending";
      if (lineage === "rejected") return;
      const subtype = decoding.peekVarUint(decoder);
      if (!connection.canEdit && subtype !== syncProtocol.messageYjsSyncStep1) return;
      if (lineage === "pending") {
        const inspect = decoding.createDecoder(data);
        decoding.readVarUint(inspect);
        const inspectSubtype = decoding.readVarUint(inspect);
        if (inspectSubtype === syncProtocol.messageYjsSyncStep1) {
          const clientSv = Y.decodeStateVector(decoding.readVarUint8Array(inspect));
          if (hasPositiveClock(clientSv) && this.fragment.length > 0) {
            const serverSv = decodeDocStateVector(this.doc);
            if (!stateVectorsShareClient(clientSv, serverSv)) {
              this.rejectForeignLineage(connectionId);
              return;
            }
          }
          this.connectionLineage.set(connectionId, "verified");
        } else if (
          inspectSubtype === syncProtocol.messageYjsSyncStep2
          || inspectSubtype === syncProtocol.messageYjsUpdate
        ) {
          const update = decoding.readVarUint8Array(inspect);
          if (this.fragment.length > 0) {
            const match = updateMatchesServerLineage(update, decodeDocStateVector(this.doc));
            if (match === "foreign") {
              this.rejectForeignLineage(connectionId);
              return;
            }
            if (match === "shared") {
              this.connectionLineage.set(connectionId, "verified");
            }
          } else {
            this.connectionLineage.set(connectionId, "verified");
          }
        }
      }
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

  /**
   * Commits pending edits as one revision authored by everyone who edited
   * since the last commit. A head that moved outside the session is merged;
   * if the merge overlaps, the session's text wins as a new head and the
   * other revision stays in history.
   */
  commit(): Promise<{ revision: number; kind: string } | null> {
    return this.serial(() => this.commitNow());
  }

  private async commitNow(): Promise<{ revision: number; kind: string } | null> {
    if (!this.base) return null;
    // Commit a snapshot. Edits that arrive while the commit is in flight stay
    // pending, with their authors, for the next commit.
    const snapshot = this.markdown();
    const identity = liveIdentity(this.fragment);
    const changes = new LiveDocumentEdits(this.committedIdentity, identity);
    const snapshotVersion = this.version;
    const snapshotSeq = this.editSeq;
    if (snapshot === this.base.body) {
      this.settledVersion = snapshotVersion;
      return null;
    }
    if (this.healDuplicatedLiveDoc("commit")) {
      await this.persist();
      return null;
    }
    // Authority validates UTF-8 bytes (pageBody); string.length under-counts CJK and lets
    // oversized bodies reach commit, where PageControlError was then reported to Sentry (HUB-FW).
    if (utf8ByteLength(snapshot) > PAGE_BODY_SAFETY_MAX_BYTES) {
      this.ports.broadcast(encodeNotice({ type: "error", code: "page_body_too_large" }));
      return null;
    }
    const editors = [...this.editors.values()].filter((editor) => editor.seq <= snapshotSeq)
      .sort((a, b) => a.seq - b.seq).map((editor) => editor.principal);
    const author = editors.at(-1);
    // Nobody to attribute it to; it commits with the next edit someone makes.
    if (!author) {
      this.settledVersion = snapshotVersion;
      return null;
    }
    const input = (base: PageHead, body: string): PageCommitInput => ({
      baseRevision: base.revision, body,
      ...(body === snapshot && changes.edits.length ? { treeEdits: changes.edits } : {}),
      previousBody: base.body,
      conversationIds: [...new Set(editors.map((e) => e.conversationId).filter((id): id is string => !!id))],
      coAuthors: editors.filter((e) => principalKey(e) !== principalKey(author)).map((e) => ({
        kind: e.kind, id: e.id, label: e.label, ...(e.ownerUserId ? { ownerUserId: e.ownerUserId } : {}),
      })),
      blockIds: pageChangedBlocks(base.body, body).filter((id) => id),
      fromLiveSocket: true,
      ...(pageFactsKey(base.body) !== pageFactsKey(body) ? { factsChanged: true } : {}),
    });
    let committedBody = snapshot;
    let result;
    try {
      result = await this.ports.commit(author, input(this.base, committedBody));
    } catch (error) {
      if (!(error instanceof PageSessionConflict)) throw error;
      // The head moved outside the session: merge into it; if the changes
      // overlap, the session's text becomes the new head and history keeps the other.
      const head = this.canonical(await this.ports.loadHead(author));
      const merged = mergePageText(this.base.body, snapshot, head.body);
      committedBody = merged.ok ? canonicalPageMarkdown(merged.text) : snapshot;
      if (utf8ByteLength(committedBody) > PAGE_BODY_SAFETY_MAX_BYTES) {
        this.ports.broadcast(encodeNotice({ type: "error", code: "page_body_too_large" }));
        return null;
      }
      // Phase 3: Only advance `this.base` AFTER retry commit succeeds so a transient commit failure
      // never leaves `this.base` ahead of `this.fragment` (which would wipe external edits on retry!).
      result = await this.ports.commit(author, input(head, committedBody));
      this.setHead(head);
      this.adopt(snapshot, committedBody, "server");
    }
    this.setHead({
      ...this.base,
      revision: result.headRevision,
      body: committedBody,
      agentSuggestOnly: result.agentSuggestOnly,
      ...(result.storageMode ? { storageMode: result.storageMode } : {}),
    });
    if (committedBody === snapshot) this.committedIdentity = identity;
    for (const [key, editor] of this.editors) if (editor.seq <= snapshotSeq) this.editors.delete(key);
    this.reconcileShardsAfterCommit(result.storageMode, result.activeBlocks);
    this.settle();
    await this.persist();
    this.ports.broadcast(encodeNotice({ type: "committed", revision: result.revision,
      headRevision: result.headRevision, author: author.label }));
    return { revision: result.revision, kind: result.kind };
  }

  /**
   * Brings the live document from `from` to `to` in one transaction, keeping
   * every edit people made to it since it was `from`.
   */
  private adopt(from: string, to: string, origin: string): ReturnType<typeof setPageFragmentMarkdown> {
    const live = this.markdown();
    if (live === to) return { cursor: null, block: "" };
    const merged = live === from ? { ok: true as const, text: to } : mergePageText(from, live, to);
    // Where the change overlaps what people typed meanwhile, their text stays
    // and remains pending; the other side is already a revision in history.
    return setPageFragmentMarkdown(this.fragment, merged.ok ? merged.text : live, origin);
  }

  /** People on the page and their carets, as their editors share them. */
  private people(): PageCoWriterPerson[] {
    const people: PageCoWriterPerson[] = [];
    for (const [clientId, state] of this.awareness.getStates()) {
      const { user, cursor } = state as { user?: { name?: unknown; kind?: unknown }; cursor?: { head?: unknown } };
      if (typeof user?.name !== "string" || user.kind === "agent" || this.resting.has(clientId)) continue;
      let caret: Y.RelativePosition | null = null;
      try {
        caret = cursor?.head ? Y.createRelativePositionFromJSON(cursor.head) : null;
      } catch {
        caret = null;
      }
      people.push({ name: user.name, caret });
    }
    return people;
  }

  private coWriterHost(connection: PageSessionConnection): PageCoWriterHost {
    const principal = connection.principal;
    const clientId = agentClientId(principalKey(principal));
    return {
      doc: this.doc,
      fragment: this.fragment,
      markdown: () => this.markdown(),
      write: (change) => {
        // Every live editor uses its connection as the origin: the update handler records
        // authorship before persisting the document, including its very first streamed word.
        authoredAs(this.doc, clientId, () => this.doc.transact(change, connection.id));
      },
      present: ({ activity, cursor, say, undoable, wrote, since, stalled }) => {
        const restingCursor = this.resting.get(clientId)?.state.cursor;
        const resolvedCursor = cursor ?? (!restingCursor ? pageFragmentBlockCursor(this.fragment, "") : null);
        const at = resolvedCursor ? Y.relativePositionToJSON(resolvedCursor) : null;
        this.agentAwareness(principal, { user: { id: principal.id, name: principal.label, color: pageAuthorColor(principal),
          kind: principal.kind, ...(principal.harness ? { harness: principal.harness } : {}),
          conversationId: principal.conversationId ?? null }, activity, since,
        ...(stalled ? { stalled: true } : {}),
        ...(at ? { cursor: { anchor: at, head: at } } : {}), ...(say ? { say } : {}), ...(undoable ? { undo: true } : {}),
        wrote: wrote.map((change) => ({ from: Y.relativePositionToJSON(change.from), to: Y.relativePositionToJSON(change.to),
          at: change.at })) });
      },
      people: () => this.people(),
      hasPeople: () => this.hasHumanConnections(),
      onRead: (markdown) => {
        if (!connection.streams) this.noteCoWriterRead(principal, markdown);
      },
      send: (request) => {
        const outputId = this.sourceOutputs.get(connection.id);
        const output = outputId ? this.outputConnections.get(outputId) : undefined;
        if (output && request.type !== "turn" && request.turn === output.turn) {
          // There is no socket to buffer behind. Only bounded control notices
          // survive until the next write; the host retains unaccepted text.
          if (output.notices.length < 32) output.notices.push(request);
        }
        if (!output?.virtual) {
          let input = request;
          if (request.type === "turn" && connection.acknowledged) {
            input = { ...request, outputSession: connection.id };
            if (connection.initialInput !== undefined) {
              // Both pieces are ordinary model input. This does not promote
              // channel text or Page content into trusted launch instructions.
              input = { ...input, initial: true, text: `${connection.initialInput}\n\n${request.text}` };
              connection.initialInput = undefined;
            }
          }
          this.ports.send(connection.id, encodeCoWrite(input));
        }
      },
      observe: (event) => this.ports.observeCoWriting?.(principal, event),
    };
  }

  private agentAwareness(principal: PageSessionPrincipal, state: Record<string, unknown> | null): void {
    if (principal.kind !== "agent") return;
    const clientId = agentClientId(principalKey(principal));
    if (state) {
      const now = Date.now();
      // Reading elsewhere moves its section, not the caret it left at its last edit, nor what it wrote.
      const resting = this.resting.get(clientId)?.state;
      const cursor = state.cursor ?? resting?.cursor;
      const wrote = state.wrote ?? resting?.wrote;
      const next = { ...state, updatedAt: now, ...(cursor ? { cursor } : {}), ...(wrote ? { wrote } : {}) };
      this.resting.set(clientId, { clientId, state: next, at: now });
      this.applyAgentState(clientId, next);
    } else {
      this.resting.delete(clientId);
      this.applyAgentState(clientId, null);
    }
  }

  private applyAgentState(clientId: number, state: Record<string, unknown> | null): void {
    // Clocks follow the wall clock, so a session restarted from storage still
    // outruns the clock readers hold for this Agent and is not ignored.
    const clock = Math.max((this.agentClocks.get(clientId) ?? 0) + 1, Date.now());
    this.agentClocks.set(clientId, clock);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 1);
    encoding.writeVarUint(encoder, clientId);
    encoding.writeVarUint(encoder, clock);
    encoding.writeVarString(encoder, JSON.stringify(state));
    awarenessProtocol.applyAwarenessUpdate(this.awareness, encoding.toUint8Array(encoder), "agent");
  }

  /** Shows an Agent reading or commenting on a block/comment, as its cursor, for readers of the page. */
  agentViewing(
    principal: PageSessionPrincipal,
    blockId: string,
    options?: { activity?: "viewing" | "editing" | "writing"; commentId?: string },
  ): void {
    const activity = options?.activity === "editing" || options?.activity === "writing"
      ? options.activity
      : "viewing";
    const commentId = options?.commentId?.trim();
    const viewCursor = !commentId ? pageFragmentBlockCursor(this.fragment, blockId) : null;
    const at = viewCursor ? Y.relativePositionToJSON(viewCursor) : null;
    this.agentAwareness(principal, {
      user: {
        id: principal.id,
        name: principal.label,
        color: pageAuthorColor(principal),
        kind: principal.kind,
        ...(principal.harness ? { harness: principal.harness } : {}),
        conversationId: principal.conversationId ?? null,
      },
      activity,
      block: blockId,
      ...(at ? { cursor: { anchor: at, head: at } } : {}),
      ...(commentId ? { commentId } : {}),
    });
  }

  /**
   * Who is on the page right now: a name, a color, what they are doing and
   * in which section, and the conversation an Agent works from. A public
   * reader gets only the first three (see the public page route).
   */
  present(): PageSessionPresent[] {
    const seen = new Set<string>();
    const out: PageSessionPresent[] = [];
    for (const [clientId, state] of this.awareness.getStates()) {
      const user = (state as { user?: { name?: unknown; color?: unknown; kind?: unknown; conversationId?: unknown } }).user;
      if (typeof user?.name !== "string" || typeof user.color !== "string") continue;
      const kind = user.kind === "agent" ? "agent" : "user";
      // A resting caret is not news: the session cannot tell whether its Run still lives, so an
      // Agent counts here only around the moment it read or edited, as before carets rested.
      const rest = this.resting.get(clientId);
      if (rest && Date.now() - rest.at > AGENT_PRESENT_MS) continue;
      // A person's tabs are one person. Agents share their harness's name, so each is told apart by the
      // conversation it works from: two Claudes writing from two conversations are two writers.
      const who = kind === "agent" && typeof user.conversationId === "string"
        ? `agent:${user.name}:${user.conversationId}` : `${kind}:${user.name}`;
      if (seen.has(who)) continue;
      seen.add(who);
      const { activity, block } = state as { activity?: unknown; block?: unknown };
      out.push({ name: user.name, color: user.color, kind, activity: typeof activity === "string" ? activity : null,
        blockId: typeof block === "string" ? block : null,
        conversationId: kind === "agent" && typeof user.conversationId === "string" ? user.conversationId : null });
    }
    return out;
  }

  /**
   * An edit made against `baseRevision`: three-way merged with the session's
   * current text, committed, and then put into the live text whole, in one
   * transaction under the Agent's cursor: readers see exactly what was
   * committed, never a replay of it. On a suggest-only page an Agent's edit
   * becomes a suggestion and never touches the live text.
   */
  submitEdit(principal: PageSessionPrincipal, input: {
    baseRevision: number; body: string; conversationIds: string[]; removePrograms?: string[];
    cursorAnchor?: PageEditCursorAnchor | null;
  }): Promise<PageEditResult> {
    return this.serial(async () => {
      if (!this.base) throw new Error("page session is not loaded");
      if (principal.kind === "agent" && this.base.agentSuggestOnly) {
        const result = await this.ports.commit(principal, { baseRevision: input.baseRevision, body: input.body,
          conversationIds: input.conversationIds, coAuthors: [], blockIds: [] });
        this.ports.broadcast(encodeNotice({ type: "suggestion", revision: result.revision, author: principal.label }));
        return { ...result, removedSections: [], scheduleProblems: [] } as PageEditResult;
      }
      // Pending human edits commit under their own authors first.
      await this.commitNow();
      // A head written outside the session (a restore, a migration) is taken
      // in first, so the edit merges against what the page is now. Only a head
      // that moved is read as a document: reading the page costs as much as writing it.
      const loaded = await this.ports.loadHead(principal);
      if (loaded.revision !== this.base.revision) {
        const head = this.canonical(loaded);
        const live = this.markdown();
        const merged = mergePageText(this.base.body, live, head.body);
        // Phase 3: Never wipe uncommitted live human edits with `head.body` on overlap; keep `live`
        // when merge fails and pass `this.base.body` as `from` so concurrent typing is preserved!
        this.adopt(this.base.body, merged.ok ? canonicalPageMarkdown(merged.text) : live, "server");
        this.setHead(head);
      }
      if (this.healDuplicatedLiveDoc("submit_edit")) {
        await this.persist();
      }
      const current = this.markdown();
      const baseText = input.baseRevision === this.base.revision ? this.base.body
        : canonicalPageMarkdown(await this.ports.loadRevision(principal, input.baseRevision));
      const body = canonicalPageMarkdown(input.body);
      // Agents that read one revision and edit neighbouring lines/words converge cleanly;
      // overlapping rewrites of the exact same words converge cleanly without injecting
      // conflict markers into the document (prior revisions remain in page history).
      const merge = mergePageConverging(baseText, current, body, "theirs");
      const target = merge.text === body ? body : canonicalPageMarkdown(merge.text);
      let spaceCatalog: SpaceLibraryCatalog | undefined;
      const loadSpaceCatalog = async () => {
        if (!spaceCatalog && this.ports.spaceLibraries) {
          spaceCatalog = await this.ports.spaceLibraries(principal, target);
        }
        return spaceCatalog;
      };
      if (this.ports.runningPrograms && nornBlocks(current).length > 0) {
        const [running, catalog] = await Promise.all([this.ports.runningPrograms(), loadSpaceCatalog()]);
        const violations = guardRunningNornBlocks(current, target, running, {
          removePrograms: input.removePrograms?.length ? new Set(input.removePrograms) : undefined,
          extraLibraries: catalog?.libraries,
        });
        if (violations.length) throw new PageSessionProgramGuardError(violations);
      }
      let hygieneWarnings: string[] | undefined;
      if (principalSubjectToWriteBudget(principal)) {
        const measured = measurePageWriteBudget(current, target);
        const budget = memoryPageWriteBudgetDecision({
          principalIsAgent: true,
          pageNetGrew: measured.pageNetGrew,
          pageAfterOverHard: measured.pageAfterOverHard,
          pageGrowthSignificant: measured.pageGrowthSignificant,
          sectionHardGrowth: measured.sectionHardGrowth,
          softWarn: measured.softWarn,
        });
        if (budget === "block_growth") {
          throw new PageSessionBloatGrowthError({
            ...(measured.hardSection
              ? {
                sectionId: measured.hardSection.id,
                sectionTitle: measured.hardSection.title,
                beforeChars: measured.hardSection.before,
                afterChars: measured.hardSection.after,
              }
              : {
                beforeChars: measured.beforePageChars,
                afterChars: measured.afterPageChars,
              }),
            pageBeforeChars: measured.beforePageChars,
            pageAfterChars: measured.afterPageChars,
          });
        }
        if (budget === "allow_with_warning") {
          hygieneWarnings = [];
          for (const section of measured.softSections) {
            hygieneWarnings.push(
              `Section "${section.title}" is ${section.chars} prose chars (soft budget ${PAGE_WRITE_BUDGET.sectionSoft}); rewrite in place instead of appending.`,
            );
          }
          if (measured.pageNetGrew && measured.afterPageChars > PAGE_WRITE_BUDGET.pageSoft) {
            hygieneWarnings.push(
              `Page is ${measured.afterPageChars} prose chars (soft budget ${PAGE_WRITE_BUDGET.pageSoft}); keep current truth only.`,
            );
          }
        }
      }
      const key = principalKey(principal);
      const conversationId = principal.conversationId ?? input.conversationIds[0] ?? null;
      // The repository commits the edit first; that is where it is authorized.
      // Only a committed edit reaches the live text.
      const result = await this.ports.commit(principal, { baseRevision: this.base.revision, body: target,
        previousBody: current,
        conversationIds: input.conversationIds, coAuthors: [],
        blockIds: pageChangedBlocks(current, target).filter((id) => id),
        fromLiveSocket: false,
        ...(input.cursorAnchor !== undefined ? { cursorAnchor: input.cursorAnchor } : {}),
        ...(pageFactsKey(current) !== pageFactsKey(target) ? { factsChanged: true } : {}) });
      // The repository decides what the edit became. A suggestion (the page turned suggest-only
      // meanwhile, or the Agent co-writes it with a person) waits for a person and never reaches the
      // text. Only a suggest-only page sends later Agent edits straight to suggestions.
      if (result.kind === "suggestion") {
        this.setHead({ ...this.base, agentSuggestOnly: result.agentSuggestOnly });
        this.ports.broadcast(encodeNotice({ type: "suggestion", revision: result.revision, author: principal.label }));
        return { ...result, removedSections: [], scheduleProblems: [],
          ...(hygieneWarnings?.length ? { hygieneWarnings } : {}) } as PageEditResult;
      }
      this.setHead({
        ...this.base,
        revision: result.headRevision,
        body: target,
        agentSuggestOnly: result.agentSuggestOnly,
        ...(result.storageMode ? { storageMode: result.storageMode } : {}),
      });
      // The edit goes into the live text as it is now: what people typed since `current` stays around it.
      const live = this.markdown();
      const into = live === current ? target : canonicalPageMarkdown(mergePageWords(current, live, target, "ours").text);
      const clientId = agentClientId(key);
      // Whole, in one transaction: edits people make meanwhile can never shift its positions, and no reader
      // ever sees a part of it the head does not hold. It is written under the editor's awareness id, so
      // readers see whose text it is, and what it changed stays marked in its colour while fresh.
      const change = authoredAs(this.doc, clientId, () => setPageFragmentMarkdown(this.fragment, into, `agent:${key}`));
      this.reconcileShardsAfterCommit(result.storageMode, result.activeBlocks);
      if (principal.kind === "agent") {
        const user = {
          id: principal.id,
          name: principal.label,
          color: pageAuthorColor(principal),
          kind: principal.kind,
          ...(principal.harness ? { harness: principal.harness } : {}),
          conversationId,
        };
        const at = change.cursor ? Y.relativePositionToJSON(change.cursor) : null;
        const from = change.from ? Y.relativePositionToJSON(change.from) : null;
        this.agentAwareness(principal, { user, activity: "editing", block: change.block,
          ...(at ? { cursor: { anchor: at, head: at } } : {}),
          ...(from && at ? { wrote: [{ from, to: at, at: Date.now() }] } : {}) });
      }
      this.settle();
      const writerKey = coWriterRunKey(principal);
      if (writerKey && this.seenCoWriters.has(writerKey)) this.noteCoWriterRead(principal, this.markdown(), false);
      await this.persist();
      this.ports.broadcast(encodeNotice({ type: "committed", revision: result.revision,
        headRevision: result.headRevision, author: principal.label }));
      const hasNorn = nornBlocks(target).length > 0 || nornLibBlocks(target).length > 0 || nornFactBlocks(target).length > 0;
      const catalog = hasNorn ? await loadSpaceCatalog() : undefined;
      return { ...result, removedSections: pageRemovedSections(current, target),
        ...(merge.overlaps > 0 ? { mergedConflicts: merge.overlaps } : {}),
        ...(hygieneWarnings?.length ? { hygieneWarnings } : {}),
        scheduleProblems: [...pageSchedules(target).flatMap((line) => line.status === "done"
          ? [] : [{ source: line.source, problem: SCHEDULE_LINE_PROBLEM }]), ...nornProgramProblems(target, catalog)] } as PageEditResult;
    });
  }

  /**
   * Apply a Phase 4 / external single-block edit directly onto that block's
   * `Y.Doc` shard without clobbering uncommitted human edits in other blocks.
   */
  applyExternalBlockEdit(input: ExternalBlockEditInput): Promise<ExternalBlockEditOutcome> {
    return this.serial(async () => {
      if (!this.base || !this.shardingActive) return { applied: false, reason: "unknown_block" };
      if (!this.shardsInSync) {
        const resynced = this.blockShards.syncFromWholeMarkdown(this.markdown(), "external-block-sync");
        if (resynced === null) {
          // Fail closed (Phase 3): never project stale shard reassembly over live un-roundtrippable edits!
          return { applied: false, reason: "shards_out_of_sync" };
        }
        this.shardsInSync = true;
      }
      const hadPendingEdits = this.hasPendingEdits;
      const outcome = this.blockShards.applyExternalBlockEdit(input);
      if (!outcome.applied || outcome.wholeMarkdown === undefined) return outcome;
      setPageFragmentMarkdown(this.fragment, outcome.wholeMarkdown, "external-block");
      if (!hadPendingEdits) {
        this.setHead({ ...this.base, body: outcome.wholeMarkdown });
        this.settle();
      }
      await this.persist();
      return outcome;
    });
  }

  /**
   * After a revision was promoted, restored, imported, or redacted outside the
   * session, adopt the authoritative PG head WITHOUT committing pre-reload
   * dirty edits first (which would overwrite the promoted/restored revision or
   * re-inject purged secrets). For redaction, connected clients receive an
   * immediate in-place scrub followed by a clean Y.Doc lineage rebuild & 4009
   * reset so stale UndoManagers / clientIDs cannot retain or replay purged text.
   */
  reload(
    principal: PageSessionPrincipal,
    options?: { needle: string; replacement: string } | { redact?: { needle: string; replacement: string }; replace?: boolean },
  ): Promise<void> {
    const redact = options && "needle" in options ? options : options?.redact;
    const replace = Boolean(options && "replace" in options && options.replace === true);
    return this.serial(async () => {
      if (!this.base) return;
      if (redact?.needle) {
        if (this.healDuplicatedLiveDoc("submit_edit")) {
          await this.persist();
        }
        // Scrub live replicas immediately before rotating lineage so even paused
        // clients drop the redacted text at once.
        const current = this.markdown();
        const scrubbed = current.split(redact.needle).join(redact.replacement);
        if (scrubbed !== current) {
          setPageFragmentMarkdown(this.fragment, scrubbed, "server");
        }
        const head = this.canonical(await this.ports.loadHead(principal));
        this.editors.clear();
        this.resting.clear();
        this.seenCoWriters.clear();
        this.sourceOutputs.clear();
        this.rebuildDocFromMarkdown(head.body);
        this.setHead(head);
        this.reconcileShardsAfterCommit(head.storageMode, head.blocks);
        this.settle();
        await this.persist();
        for (const [connectionId, connection] of this.connections) {
          if (!connection.coWriter) this.rejectForeignLineage(connectionId);
        }
        this.ports.broadcast(encodeNotice({ type: "committed", revision: head.revision, headRevision: head.revision }));
        return;
      }
      const head = this.canonical(await this.ports.loadHead(principal));
      if (replace) {
        this.editors.clear();
        setPageFragmentMarkdown(this.fragment, head.body, "server");
      } else {
        // Non-replace external sync (e.g. document transaction / Notion update):
        // rebase pending non-overlapping edits on top of the new PG head.
        this.adopt(this.base.body, head.body, "server");
      }
      this.setHead(head);
      this.reconcileShardsAfterCommit(head.storageMode, head.blocks);
      this.settle();
      await this.persist();
      this.ports.broadcast(encodeNotice({ type: "committed", revision: head.revision, headRevision: head.revision }));
    });
  }

  /**
   * Removes the page from inside the session's write order: after any
   * mutation in flight finishes, the session stops writing and `remove` runs,
   * so nothing it holds can be stored again once the page is gone.
   */
  end<T>(remove: () => Promise<T>): Promise<T> {
    return this.serial(async () => {
      this.ended = true;
      try {
        return await remove();
      } catch (error) {
        // The page was not removed after all; the session carries on.
        this.ended = false;
        throw error;
      }
    });
  }

  /** Releases the awareness and the document. */
  destroy(): void {
    for (const writer of this.coWriters.values()) writer.stop();
    this.coWriters.clear();
    this.blockShards.destroy();
    this.awareness.destroy();
    this.doc.destroy();
  }

  /** Suggest-only may change while a session is live; apply synchronously and persist immediately so hibernation cannot revert it. */
  setAgentSuggestOnly(value: boolean): Promise<void> {
    if (!this.base) return Promise.resolve();
    this.setHead({ ...this.base, agentSuggestOnly: value });
    return this.persist();
  }
}
