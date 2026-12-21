import { LiveDocumentEdits, liveIdentity } from "./document-live-edits";
import { documentFlushPlan } from "@xmatrix/core-mbt";
import { DocumentFlushRejected } from "./document-flush-rejection";
import {
  CHANNEL_DOC_YJS_FRAGMENT,
  CHANNEL_DOC_YJS_MSG_AWARENESS,
  CHANNEL_DOC_YJS_MSG_FLUSH,
  CHANNEL_DOC_YJS_MSG_NOTICE,
  CHANNEL_DOC_YJS_MSG_SYNC,
  CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR,
  CHANNEL_DOC_YJS_SECTION_DOC_NODE,
  CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR,
  CHANNEL_DOC_YJS_SECTION_NODE,
  CHANNEL_DOC_YJS_TAIL_BLOCK_ID,
  mergePageConverging,
  documentFlushId,
  parseChannelDocumentYjsFlushPayload,
  resolveBlockFlushPlan,
  sha256Hex,
  type ChannelDocumentBlockSpan,
  type ChannelDocumentYjsFlushPayload,
  type ChannelDocumentYjsNotice,
  type DocumentTransactionFlowBlockUpdate,
  type DocumentWindowToken,
} from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as Y from "yjs";
import { normalizeBlockBody, readShardFragment, writeShardFragment } from "./page-block-shards";

/**
 * Pure window-scoped Channel Document Y.Doc CRDT engine (`ChannelDocumentSession`).
 *
 * Structure inside `yDoc.getXmlFragment("prosemirror")`:
 *   - One `Y.XmlElement("section")` per authorized readable block in strict
 *     document order (`blockId = "<id>"`, `editable = "true" | "false"`), whose
 *     children are that block's ProseMirror nodes (`pageSchema`).
 *   - One trailing `Y.XmlElement("section")` with `blockId = ""` (empty string)
 *     for appending new trailing content without touching the previous tail
 *     block (even when that tail block belongs to another author or is read-only).
 *
 * Isolation invariant:
 *   - Session identity includes `windowScopeHash = sha256(orderedBlockIds.join("\0"))`
 *     covering EVERY readable block in order (including intermediate read-only blocks),
 *     so callers with different windows or visibility sets never share a Y.Doc.
 */

const ORIGIN_HYDRATE = "channel-doc-hydrate";
const ORIGIN_EXTERNAL = "channel-doc-external";

export interface ChannelDocumentSessionPrincipal {
  readonly kind?: "user" | "agent";
  readonly id: string;
  readonly label: string;
  readonly actorSnapshot?: Record<string, unknown>;
}

export interface ChannelDocumentSessionClient {
  readonly id: string;
  readonly principal: ChannelDocumentSessionPrincipal;
  readonly canEdit: boolean;
  readonly canAppend: boolean;
}

export interface ChannelDocumentSectionSnapshot {
  readonly blockId: string;
  readonly body: string;
  readonly editable: boolean;
  readonly entityVersion?: number;
}

export interface ChannelDocumentLoadedHead {
  readonly contentRevision: number;
  readonly hasOlder: boolean;
  readonly windowToken: DocumentWindowToken;
  readonly blocks: readonly ChannelDocumentBlockSpan[];
  readonly sections: readonly ChannelDocumentSectionSnapshot[];
}

export interface ChannelDocumentSectionChange {
  readonly liveEdits?: LiveDocumentEdits;
  readonly blockId: string;
  readonly previousBody: string;
  readonly nextBody: string;
}

export interface ChannelDocumentCommitInput {
  readonly principal: ChannelDocumentSessionPrincipal;
  readonly opId: string;
  readonly expectedContentRevision: number;
  readonly windowToken: DocumentWindowToken;
  readonly edits: readonly ChannelDocumentSectionChange[];
  readonly tailAppendText?: string;
  readonly launch?: boolean;
  readonly wait?: boolean;
  readonly invocationSelections?: unknown;
}

export interface ChannelDocumentCommitOutcome {
  readonly contentRevision: number;
  readonly windowToken: DocumentWindowToken;
  readonly blocks: readonly ChannelDocumentBlockSpan[];
  readonly sections: readonly ChannelDocumentSectionSnapshot[];
  readonly updatedBlocks: readonly DocumentTransactionFlowBlockUpdate[];
  readonly removedBlockIds: readonly string[];
  readonly evictBlockIds: readonly string[];
  readonly editedAt: string;
  readonly editedBy?: Record<string, unknown>;
  readonly wokenInstanceIds?: readonly string[];
  readonly appendedBlockId?: string;
}

export interface ChannelDocumentPersistedState {
  readonly channelId: string;
  readonly windowScopeHash: string;
  readonly crdtEpoch: string;
  readonly head: ChannelDocumentLoadedHead;
  readonly update: Uint8Array;
  readonly updateChunkCount?: number;
  readonly updateChunkGen?: string;
  readonly tail: Readonly<{ since: number }>;
  readonly editBases: readonly (readonly [string, number])[];
}

export interface ChannelDocumentSessionPorts {
  readonly channelId: string;
  readonly windowScopeHash: string;
  readonly loadHead: (principal: ChannelDocumentSessionPrincipal) => Promise<ChannelDocumentLoadedHead>;
  readonly commitChanges: (input: ChannelDocumentCommitInput) => Promise<ChannelDocumentCommitOutcome>;
  readonly send: (connectionId: string, data: Uint8Array) => void;
  readonly broadcast: (data: Uint8Array, exceptConnectionId?: string) => void;
  readonly close: (connectionId: string, code: number, reason: string) => void;
}

/** Computes deterministic window isolation hash over ALL readable block IDs in document order. */
export async function computeChannelDocumentWindowScopeHash(blockIds: readonly string[]): Promise<string> {
  if (blockIds.length === 0) return "empty";
  return sha256Hex(blockIds.join("\u0000"));
}

function encodeNoticeFrame(notice: ChannelDocumentYjsNotice): Uint8Array {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_DOC_YJS_MSG_NOTICE);
  encoding.writeVarString(enc, JSON.stringify(notice));
  return encoding.toUint8Array(enc);
}

function encodeSyncFrame(writer: (enc: encoding.Encoder) => void): Uint8Array {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_DOC_YJS_MSG_SYNC);
  writer(enc);
  return encoding.toUint8Array(enc);
}

function encodeAwarenessFrame(bytes: Uint8Array): Uint8Array {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_DOC_YJS_MSG_AWARENESS);
  encoding.writeVarUint8Array(enc, bytes);
  return encoding.toUint8Array(enc);
}

export class ChannelDocumentSession {
  private readonly ports: ChannelDocumentSessionPorts;
  private doc: Y.Doc | null = null;
  private awareness: awarenessProtocol.Awareness | null = null;
  private readonly clients = new Map<string, ChannelDocumentSessionClient>();
  private readonly clientAwarenessIds = new Map<string, Set<number>>();
  private head: ChannelDocumentLoadedHead | null = null;
  // Only the committed head owns text. Its editor projection is a disposable
  // cache keyed by immutable section identity, never an independent baseline.
  private readonly identities = new Map<string, ReturnType<typeof liveIdentity>>();
  private readonly projections = new WeakMap<ChannelDocumentSectionSnapshot, string>();
  private editableByBlockId = new Map<string, boolean>();
  private currentWindowScopeHash: string;
  private crdtEpoch: string = crypto.randomUUID();
  private flushing: Promise<void> | null = null;
  private preview: Y.Doc | null = null;
  // Only a connection that contributed a real Yjs change to the shared
  // draft may acknowledge its save after another editor flushed it.
  private readonly editBases = new Map<string, number>();
  // A promotion can advance the sequence without changing contentRevision.
  // Capture this identity with the text so a queued append cannot consume
  // the same section twice, even at an unchanged revision.
  private tail: Readonly<{ since: number }> = { since: 0 };
  private draft = Symbol();
  private coveredDraft?: { readonly draft: symbol; readonly blockId?: string };

  constructor(ports: ChannelDocumentSessionPorts) {
    this.ports = ports;
    this.currentWindowScopeHash = ports.windowScopeHash;
  }

  hasClient(id: string): boolean {
    return this.clients.has(id);
  }

  get clientCount(): number {
    return this.clients.size;
  }

  get currentHead(): ChannelDocumentLoadedHead | null {
    return this.head;
  }

  get yDoc(): Y.Doc | null {
    return this.doc;
  }

  get windowScopeHash(): string {
    return this.currentWindowScopeHash;
  }

  snapshotPersistedState(): ChannelDocumentPersistedState | null {
    if (!this.doc || !this.head) return null;
    return {
      channelId: this.ports.channelId,
      windowScopeHash: this.currentWindowScopeHash,
      crdtEpoch: this.crdtEpoch,
      head: this.head,
      update: Y.encodeStateAsUpdate(this.doc),
      tail: this.tail,
      editBases: [...this.editBases.entries()],
    };
  }

  restorePersistedState(
    state: ChannelDocumentPersistedState,
    resumedClients: readonly ChannelDocumentSessionClient[],
  ): void {
    const { doc } = this.ensureDoc();
    this.head = state.head;
    this.currentWindowScopeHash = state.windowScopeHash;
    this.crdtEpoch = state.crdtEpoch;
    this.tail = state.tail;
    this.editableByBlockId = new Map(state.head.sections.map((s) => [s.blockId, s.editable]));
    this.editBases.clear();
    for (const [id, base] of state.editBases ?? []) {
      this.editBases.set(id, base);
    }
    if (state.update.byteLength > 0) {
      Y.applyUpdate(doc, state.update, ORIGIN_HYDRATE);
    }
    this.identities.clear();
    for (const sec of state.head.sections) {
      const docEl = this.findSectionDocElement(sec.blockId);
      if (docEl) {
        this.identities.set(sec.blockId, liveIdentity(docEl));
      }
    }
    this.clients.clear();
    this.clientAwarenessIds.clear();
    for (const client of resumedClients) {
      this.clients.set(client.id, client);
      this.clientAwarenessIds.set(client.id, new Set());
    }
  }

  private ensureDoc(): { doc: Y.Doc; awareness: awarenessProtocol.Awareness } {
    if (this.doc && this.awareness) {
      return { doc: this.doc, awareness: this.awareness };
    }
    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);
    // Clear Awareness's 3s interval timer so the Durable Object can hibernate cleanly.
    clearInterval(awareness._checkInterval);
    awareness.setLocalState(null);
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (this.preview && !this.clients.has(String(origin))) Y.applyUpdate(this.preview, update);
      if (origin === ORIGIN_HYDRATE) return;
      const except = typeof origin === "string" && this.clients.has(origin) ? origin : undefined;
      if (except && this.head) {
        this.editBases.set(except, this.head.contentRevision);
        this.draft = Symbol();
      }
      this.ports.broadcast(
        encodeSyncFrame((enc) => syncProtocol.writeUpdate(enc, update)),
        except,
      );
    });
    awareness.on(
      "update",
      (
        { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
        origin: unknown,
      ) => {
        const changed = [...added, ...updated, ...removed];
        if (changed.length === 0) return;
        const except = typeof origin === "string" && this.clients.has(origin) ? origin : undefined;
        const bytes = awarenessProtocol.encodeAwarenessUpdate(awareness, changed);
        this.ports.broadcast(encodeAwarenessFrame(bytes), except);
      },
    );
    this.doc = doc;
    this.awareness = awareness;
    return { doc, awareness };
  }

  private hydrateFromHead(head: ChannelDocumentLoadedHead): void {
    const { doc } = this.ensureDoc();
    this.head = head;
    this.tail = { since: head.contentRevision };
    this.identities.clear();
    this.editableByBlockId = new Map(head.sections.map((s) => [s.blockId, s.editable]));
    const root = doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
    doc.transact(() => {
      if (root.length > 0) root.delete(0, root.length);
      for (const sec of head.sections) {
        const el = new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_NODE);
        el.setAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR, sec.blockId);
        el.setAttribute(CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR, sec.editable ? "true" : "false");
        el.insert(0, [new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_DOC_NODE)]);
        root.insert(root.length, [el]);
      }
      const tailEl = new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_NODE);
      tailEl.setAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR, CHANNEL_DOC_YJS_TAIL_BLOCK_ID);
      tailEl.setAttribute(CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR, "true");
      tailEl.insert(0, [new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_DOC_NODE)]);
      root.insert(root.length, [tailEl]);
    }, ORIGIN_HYDRATE);

    for (const sec of head.sections) {
      const docEl = this.findSectionDocElement(sec.blockId);
      if (!docEl) throw new Error("Missing document section during hydration");
      writeShardFragment(docEl, sec.body, ORIGIN_HYDRATE);
      this.projections.set(sec, readShardFragment(docEl));
      this.identities.set(sec.blockId, liveIdentity(docEl));
    }
    const tailDocEl = this.findSectionDocElement(CHANNEL_DOC_YJS_TAIL_BLOCK_ID);
    if (tailDocEl) writeShardFragment(tailDocEl, "", ORIGIN_HYDRATE);
  }

  private projectionOf(section: ChannelDocumentSectionSnapshot) {
    const cached = this.projections.get(section);
    if (cached !== undefined) return cached;
    const text = normalizeBlockBody(canonicalPageMarkdown(section.body));
    this.projections.set(section, text);
    return text;
  }

  private findSectionElement(blockId: string): Y.XmlElement | null {
    if (!this.doc) return null;
    const root = this.doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
    for (let i = 0; i < root.length; i += 1) {
      const child = root.get(i);
      if (
        child instanceof Y.XmlElement
        && child.nodeName === CHANNEL_DOC_YJS_SECTION_NODE
        && child.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) === blockId
      ) {
        return child;
      }
    }
    return null;
  }

  private sectionDocElement(sectionEl: Y.XmlElement): Y.XmlElement | null {
    const first = sectionEl.length > 0 ? sectionEl.get(0) : null;
    if (first instanceof Y.XmlElement && first.nodeName === CHANNEL_DOC_YJS_SECTION_DOC_NODE) {
      return first;
    }
    return null;
  }

  private findSectionDocElement(blockId: string): Y.XmlElement | null {
    const el = this.findSectionElement(blockId);
    return el ? this.sectionDocElement(el) : null;
  }

  private readAllSections(): {
    readonly sections: Array<{ readonly blockId: string; readonly body: string; readonly identity?: ReturnType<typeof liveIdentity> }>;
    readonly tailBody: string;
    readonly tail: Readonly<{ since: number }>;
  } {
    const sections: Array<{ readonly blockId: string; readonly body: string; readonly identity?: ReturnType<typeof liveIdentity> }> = [];
    let tailBody = "";
    if (!this.doc) return { sections, tailBody, tail: this.tail };
    const root = this.doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
    for (let i = 0; i < root.length; i += 1) {
      const child = root.get(i);
      if (!(child instanceof Y.XmlElement) || child.nodeName !== CHANNEL_DOC_YJS_SECTION_NODE) continue;
      const blockId = String(child.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) ?? "");
      const docEl = this.sectionDocElement(child);
      const body = docEl ? normalizeBlockBody(readShardFragment(docEl)) : "";
      if (blockId === CHANNEL_DOC_YJS_TAIL_BLOCK_ID) {
        tailBody = body;
      } else {
        sections.push({ blockId, body, ...(docEl ? { identity: liveIdentity(docEl) } : {}) });
      }
    }
    return { sections, tailBody, tail: this.tail };
  }

  async connect(
    client: ChannelDocumentSessionClient,
    prefetchedHead?: ChannelDocumentLoadedHead,
  ): Promise<void> {
    if (this.head && prefetchedHead) {
      const ids = this.head.sections.map(s => s.blockId);
      const structureMatches = ids.length === prefetchedHead.sections.length
        && !prefetchedHead.sections.some((s, i) => ids[i] !== s.blockId);
      if (!structureMatches) {
        // If this live session is already strictly ahead of a lagging ticket prefetch
        // (e.g. a sibling appended a tail block while this client's ticket was in flight),
        // admit the client directly onto the live session's newer head instead of 4009.
        if (prefetchedHead.contentRevision >= this.head.contentRevision) {
          this.clients.set(client.id, client);
          this.ports.close(client.id, 4009, "lineage_reset");
          this.clients.delete(client.id);
          return;
        }
      } else {
        await this.applyExternalSync({ head: prefetchedHead, authorLabel: client.principal.label });
      }
    }
    if (!this.head) {
      const loaded = prefetchedHead ?? (await this.ports.loadHead(client.principal));
      this.hydrateFromHead(loaded);
      this.currentWindowScopeHash = await computeChannelDocumentWindowScopeHash(
        loaded.sections.map((s) => s.blockId),
      );
    }
    const { doc, awareness } = this.ensureDoc();
    this.clients.set(client.id, client);
    this.clientAwarenessIds.set(client.id, new Set());

    const head = this.head!;
    this.ports.send(
      client.id,
      encodeNoticeFrame({
        type: "session",
        channelId: this.ports.channelId,
        windowScopeHash: this.currentWindowScopeHash,
        canEdit: client.canEdit,
        canAppend: client.canAppend,
        contentRevision: head.contentRevision,
        hasOlder: head.hasOlder,
        windowToken: head.windowToken,
        blocks: head.blocks,
        crdtEpoch: this.crdtEpoch,
      }),
    );

    this.ports.send(
      client.id,
      encodeSyncFrame((enc) => syncProtocol.writeSyncStep1(enc, doc)),
    );
    const states = awareness.getStates();
    if (states.size > 0) {
      this.ports.send(
        client.id,
        encodeAwarenessFrame(awarenessProtocol.encodeAwarenessUpdate(awareness, [...states.keys()])),
      );
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    this.clients.delete(connectionId);
    const ownedIds = this.clientAwarenessIds.get(connectionId);
    this.clientAwarenessIds.delete(connectionId);
    this.editBases.delete(connectionId);
    if (ownedIds && ownedIds.size > 0 && this.awareness) {
      awarenessProtocol.removeAwarenessStates(this.awareness, [...ownedIds], connectionId);
    }
    // A disconnect is not a new intent. In particular, never retry a rejected
    // edit or an uncertain append with a fresh server-generated id.
    while (this.clients.size === 0 && this.flushing) await this.flushing;
    if (this.clients.size === 0) {
      this.destroy();
    }
  }

  // Keep a validation replica so a rejected update never reaches the live
  // document or its other readers, even briefly. A new replica is needed
  // only on the first write or after a rejected frame.
  private allowsUpdate(client: ChannelDocumentSessionClient, update: Uint8Array): boolean {
    if (!this.doc || !this.head) return false;
    if (!this.preview) {
      this.preview = new Y.Doc();
      this.preview.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
      Y.applyUpdate(this.preview, Y.encodeStateAsUpdate(this.doc));
    }
    const preview = this.preview;
    const root = preview.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
    const sections = this.head.sections;
    let allowed = true;
    const check = (transaction: Y.Transaction) => {
      for (const [target, keys] of transaction.changed) {
        let parent = target;
        while (parent.parent && parent.parent !== root) parent = parent.parent;
        if (parent.parent !== root || parent === target || !(parent instanceof Y.XmlElement)) {
          allowed = false;
          break;
        }
        const id = parent.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR);
        if (id === CHANNEL_DOC_YJS_TAIL_BLOCK_ID ? !client.canAppend : !client.canEdit || !id || !this.editableByBlockId.get(id)) {
          allowed = false;
          break;
        }
        if (Object.is(parent.get(0), target) && [...keys].some(k => k !== null)) allowed = false;
      }
    };
    preview.on("afterTransaction", check);
    try {
      Y.applyUpdate(preview, update);
      allowed &&= root.length === sections.length + 1 && !preview.store.pendingStructs && !preview.store.pendingDs;
    } catch {
      allowed = false;
    } finally {
      preview.off("afterTransaction", check);
    }
    if (!allowed) {
      preview.destroy();
      this.preview = null;
    }
    return allowed;
  }

  async receive(connectionId: string, payload: Uint8Array): Promise<void> {
    const client = this.clients.get(connectionId);
    if (!client || !this.doc || !this.awareness) return;
    const dec = decoding.createDecoder(payload);
    const kind = decoding.readVarUint(dec);

    if (kind === CHANNEL_DOC_YJS_MSG_SYNC) {
      const subKind = decoding.peekVarUint(dec);
      if (subKind === syncProtocol.messageYjsSyncStep2 || subKind === syncProtocol.messageYjsUpdate) {
        decoding.readVarUint(dec);
        const update = decoding.readVarUint8Array(dec);
        if (this.allowsUpdate(client, update)) {
          Y.applyUpdate(this.doc, update, connectionId);
          return;
        }
        // A rejected SYNC has no operation id. The replica diverged, so a
        // subsequent no-op FLUSH must not confirm the rejected bytes.
        this.ports.send(connectionId, encodeNoticeFrame({ type: "closed", reason: "forbidden" }));
        this.ports.close(connectionId, 4003, "document_readonly");
        await this.disconnect(connectionId);
        return;
      }
      const responseEnc = encoding.createEncoder();
      encoding.writeVarUint(responseEnc, CHANNEL_DOC_YJS_MSG_SYNC);
      syncProtocol.readSyncMessage(dec, responseEnc, this.doc, connectionId);
      if (encoding.length(responseEnc) > 1) {
        this.ports.send(connectionId, encoding.toUint8Array(responseEnc));
      }
      return;
    }

    if (kind === CHANNEL_DOC_YJS_MSG_AWARENESS) {
      const raw = decoding.readVarUint8Array(dec);
      const before = new Set(this.awareness.getStates().keys());
      awarenessProtocol.applyAwarenessUpdate(this.awareness, raw, connectionId);
      const owned = this.clientAwarenessIds.get(connectionId);
      if (owned) {
        for (const id of this.awareness.getStates().keys()) {
          if (!before.has(id)) owned.add(id);
        }
      }
      return;
    }

    if (kind === CHANNEL_DOC_YJS_MSG_FLUSH) {
      let raw: unknown;
      try { raw = JSON.parse(decoding.readVarString(dec)); } catch { /* invalid frame */ }
      const parsed = parseChannelDocumentYjsFlushPayload(raw);
      if (!parsed) {
        this.sendFailure(client, documentFlushId(raw), "rejected", "invalid_flush", "Invalid document flush payload.");
        return;
      }
      await this.flush(client, parsed);
    }
  }

  private sendFailure(
    client: ChannelDocumentSessionClient, opId: string | undefined,
    outcome: "rejected" | "unknown", code: string, message: string,
  ) {
    this.ports.send(client.id, encodeNoticeFrame(opId
      ? { type: "flush_error", opId, outcome, code, message }
      : { type: "error", code, message }));
  }

  async flush(
    client: ChannelDocumentSessionClient,
    options: ChannelDocumentYjsFlushPayload = {},
  ): Promise<void> {
    // Freeze the input before waiting. Later typing must never become part of
    // an earlier flush, even when the preceding transaction was rejected.
    const snapshot = this.readAllSections();
    const expectedContentRevision = options.expectedContentRevision ?? this.head?.contentRevision;
    const draft = this.draft;
    while (this.flushing) await this.flushing;
    const task = this.runFlush(client, { ...options, expectedContentRevision }, snapshot, draft).finally(() => {
      this.flushing = null;
    });
    this.flushing = task;
    await task;
  }

  private async runFlush(
    client: ChannelDocumentSessionClient,
    options: ChannelDocumentYjsFlushPayload,
    { sections, tailBody: rawTail, tail }: ReturnType<ChannelDocumentSession["readAllSections"]>,
    draft: symbol,
  ): Promise<void> {
    if (!this.head || !this.doc || this.clients.get(client.id) !== client) return;
    const expected = options.expectedContentRevision;
    // The Y.Doc retains unconfirmed commands. Apply the same projection as
    // the editor before persisting an automatic save, including peer drafts.
    const reason = options.reason;
    const automatic = reason === "pause" || reason === "blur" || reason === "navigate";
    const tailPlan = automatic && options.mode !== "edit" && rawTail.trim()
      ? resolveBlockFlushPlan(reason, "", rawTail) : undefined;
    const tailBody = !tailPlan ? rawTail : tailPlan.action === "commit" ? tailPlan.body : "";
    const consumed = options.mode !== "edit" && Boolean(rawTail.trim()) && tail !== this.tail;
    const staleAt = (revision: number) => consumed || (expected !== undefined && expected !== revision);
    if (options.blockId && (!client.canEdit || !this.editableByBlockId.get(options.blockId))) {
      this.sendFailure(client, options.opId, "rejected", "document_readonly", "This document section is read-only.");
      return;
    }
    const committedById = new Map(this.head.sections.map(section => [section.blockId, section]));
    const edits: ChannelDocumentSectionChange[] = [];
    for (const sec of sections) {
      if (options.blockId && sec.blockId !== options.blockId) continue;
      const prev = committedById.get(sec.blockId);
      if (!prev) continue;
      const editor = this.projectionOf(prev);
      if (sec.body !== editor) {
        const projection = automatic ? resolveBlockFlushPlan(reason, editor, sec.body) : undefined;
        if (projection && projection.action !== "commit") continue;
        const nextBody = projection?.body ?? sec.body;
        if (nextBody !== editor) {
          const changes = sec.identity && new LiveDocumentEdits(this.identities.get(sec.blockId), sec.identity);
          edits.push({ blockId: sec.blockId, previousBody: prev.body, nextBody,
            ...(nextBody === sec.body && changes?.edits.length ? { liveEdits: changes } : {}) });
        }
      }
    }
    const planAt = (revision: number) => documentFlushPlan({
      stale: staleAt(revision),
      mode: options.mode, edits: edits.length > 0, tail: Boolean(tailBody.trim()),
      sameTail: Boolean(options.opId) && tail === this.tail && expected !== undefined
        && expected >= tail.since && expected < revision,
      coveredEdit: this.coveredDraft?.draft === draft && this.editBases.get(client.id) === expected
        && (!this.coveredDraft.blockId || this.coveredDraft.blockId === options.blockId)
        && !options.launch && !options.wait && !Object.keys(options.invocationSelections ?? {}).length,
    });
    const plan = planAt(this.head.contentRevision);
    if (plan === "reject") {
      const stale = staleAt(this.head.contentRevision);
      this.sendFailure(client, options.opId, "rejected", stale ? "revision_conflict" : "invalid_flush",
        stale ? "Document revision changed. Refresh before saving." : "No paragraph to append.");
      return;
    }
    const wantTailAppend = plan === "append" || plan === "both";
    const writeEdits = plan === "edit" || plan === "both";
    if ((wantTailAppend && !client.canAppend)
      || (writeEdits && edits.some(edit => !client.canEdit || !this.editableByBlockId.get(edit.blockId)))) {
      this.sendFailure(client, options.opId, "rejected", "document_readonly", "This document section is read-only.");
      return;
    }
    if (plan === "covered") {
      if (options.opId) this.ports.send(client.id, encodeNoticeFrame({
        type: "committed", channelId: this.ports.channelId, opId: options.opId,
        contentRevision: this.head.contentRevision, windowToken: this.head.windowToken, blocks: this.head.blocks,
        updatedBlocks: [], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString(),
      }));
      return;
    }

    const opId = options.opId ?? `doc-yjs:${this.ports.channelId}:${crypto.randomUUID()}`;
    try {
      const input: ChannelDocumentCommitInput = {
        principal: client.principal,
        opId,
        expectedContentRevision: this.head.contentRevision,
        windowToken: this.head.windowToken,
        edits: writeEdits ? edits : [],
        ...(wantTailAppend ? { tailAppendText: tailBody } : {}),
        ...(wantTailAppend && tailPlan?.action === "commit" && !tailPlan.allowAutoSummon
          ? { launch: false }
          : options.launch !== undefined ? { launch: options.launch } : {}),
        ...(options.wait !== undefined ? { wait: options.wait } : {}),
        ...(options.invocationSelections !== undefined
          ? { invocationSelections: options.invocationSelections }
          : {}),
      };
      const committed = await this.ports.commitChanges(input).catch(async (error: unknown) => {
        // A writer outside this session may advance PG before external_sync
        // arrives. Re-anchor only a definitely rejected, identified append,
        // once, using the frozen text and the original operation id.
        if (options.mode !== "append" || !options.opId || !(error instanceof DocumentFlushRejected)
          || !error.staleWindow || !this.head) throw error;
        const fresh = await this.ports.loadHead(client.principal).catch(() => null);
        if (!fresh || fresh.contentRevision <= input.expectedContentRevision
          || fresh.sections.length !== this.head.sections.length
          || fresh.sections.some((sec, i) => sec.blockId !== this.head?.sections[i]?.blockId)) throw error;
        await this.applyExternalSync({ head: fresh, authorLabel: "external" });
        if (!this.head || this.clients.get(client.id) !== client
          || this.head.contentRevision !== fresh.contentRevision || planAt(fresh.contentRevision) !== "append") throw error;
        return this.ports.commitChanges({ ...input, expectedContentRevision: fresh.contentRevision, windowToken: fresh.windowToken });
      });

      if (!this.head || !this.doc) return;
      if (wantTailAppend || committed.removedBlockIds.length) this.tail = { since: committed.contentRevision };
      this.coveredDraft = writeEdits ? { draft, blockId: options.blockId } : undefined;
      for (const [id, base] of this.editBases) {
        if (base !== this.head.contentRevision) this.editBases.delete(id);
      }
      this.head = {
        contentRevision: committed.contentRevision,
        hasOlder: this.head.hasOlder,
        windowToken: committed.windowToken,
        blocks: committed.blocks,
        sections: committed.sections,
      };
      if (wantTailAppend || committed.removedBlockIds.length > 0) {
        this.currentWindowScopeHash = await computeChannelDocumentWindowScopeHash(
          committed.sections.map((s) => s.blockId),
        );
      }
      for (const sec of sections) if (sec.identity && edits.some(e => e.blockId === sec.blockId)) this.identities.set(sec.blockId, sec.identity);
      this.editableByBlockId = new Map(committed.sections.map((s) => [s.blockId, s.editable]));

      // Keep the Y.Doc section count aligned with `head.sections` after deletions
      // so `allowsUpdate` continues accepting edits on remaining sections.
      if (committed.removedBlockIds.length > 0) {
        const removedSet = new Set(committed.removedBlockIds);
        const root = this.doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
        this.doc.transact(() => {
          for (let i = root.length - 1; i >= 0; i -= 1) {
            const child = root.get(i);
            if (
              child instanceof Y.XmlElement
              && child.nodeName === CHANNEL_DOC_YJS_SECTION_NODE
              && removedSet.has(String(child.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) ?? ""))
            ) {
              root.delete(i, 1);
            }
          }
        }, ORIGIN_EXTERNAL);
      }

      // Promote appended tail section into an addressed section and clear the empty tail section.
      if (wantTailAppend && committed.appendedBlockId) {
        const root = this.doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
        const tailEl = this.findSectionElement(CHANNEL_DOC_YJS_TAIL_BLOCK_ID);
        if (tailEl) {
          this.doc.transact(() => {
            tailEl.setAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR, committed.appendedBlockId!);
            tailEl.setAttribute(CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR, "true");
            const freshTail = new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_NODE);
            freshTail.setAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR, CHANNEL_DOC_YJS_TAIL_BLOCK_ID);
            freshTail.setAttribute(CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR, "true");
            freshTail.insert(0, [new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_DOC_NODE)]);
            root.insert(root.length, [freshTail]);
          }, ORIGIN_EXTERNAL);
          const freshTailDoc = this.findSectionDocElement(CHANNEL_DOC_YJS_TAIL_BLOCK_ID);
          if (freshTailDoc) writeShardFragment(freshTailDoc, "", ORIGIN_EXTERNAL);
        }
      }

      // The shared projection cannot settle a peer's operation, even if
      // two sockets choose identical client ids for their commands.
      const projection = {
        type: "committed", channelId: this.ports.channelId,
        contentRevision: committed.contentRevision, windowToken: committed.windowToken,
        blocks: committed.blocks, updatedBlocks: committed.updatedBlocks,
        removedBlockIds: committed.removedBlockIds, evictBlockIds: committed.evictBlockIds,
        editedAt: committed.editedAt, editedBy: committed.editedBy,
        wokenInstanceIds: committed.wokenInstanceIds, appendedBlockId: committed.appendedBlockId,
      } as const;
      this.ports.send(client.id, encodeNoticeFrame({ ...projection, opId }));
      this.ports.broadcast(encodeNoticeFrame(projection), client.id);
    } catch (error) {
      if (!(error instanceof DocumentFlushRejected)) {
        this.sendFailure(client, options.opId, "unknown", "document_unconfirmed",
          "The document save was not confirmed. Check the latest revision before retrying.");
        return;
      }
      this.sendFailure(client, options.opId, "rejected", error.code, error.message);
      if (error.staleWindow) {
        await this.reconcileAfterStaleCommit(client.principal);
      }
    }
  }

  private resetLineage(closeReason: string): void {
    const notice = encodeNoticeFrame({ type: "closed", reason: "lineage_reset" });
    for (const id of this.clients.keys()) {
      this.ports.send(id, notice);
      this.ports.close(id, 4009, closeReason);
    }
    this.destroy();
  }

  private async reconcileAfterStaleCommit(principal: ChannelDocumentSessionPrincipal): Promise<void> {
    if (!this.head || !this.doc) return;
    try {
      const freshHead = await this.ports.loadHead(principal);
      const outcome = await this.applyExternalSync({ head: freshHead, authorLabel: "external" });
      // A bounded retry may have already installed this exact head.
      if (!outcome.applied && freshHead.contentRevision !== this.head?.contentRevision) {
        this.resetLineage("window_scope_changed");
      }
    } catch {
      this.resetLineage("window_scope_changed");
    }
  }

  /**
   * Reconciles an external commit (Agent, CLI, or HTTP document transaction) into
   * the live session. Resets the session cleanly when block membership/order changed.
   */
  async applyExternalSync(input: {
    readonly head: ChannelDocumentLoadedHead;
    readonly authorLabel: string;
  }): Promise<{ readonly applied: boolean; readonly reset?: boolean; readonly hadConflict?: boolean }> {
    if (!this.head || !this.doc) return { applied: false };

    const incomingHash = await computeChannelDocumentWindowScopeHash(
      input.head.sections.map((s) => s.blockId),
    );
    if (incomingHash !== this.currentWindowScopeHash) {
      this.resetLineage("window_scope_changed");
      return { applied: true, reset: true };
    }

    if (input.head.contentRevision <= this.head.contentRevision) return { applied: false };
    const previous = new Map(this.head.sections.map(section => [section.blockId, section]));
    let hadConflict = false;
    for (const incomingSec of input.head.sections) {
      const prior = previous.get(incomingSec.blockId);
      if (prior?.body === incomingSec.body) continue;
      const baseBody = prior ? this.projectionOf(prior) : "";
      const incomingBody = this.projectionOf(incomingSec);
      if (baseBody === incomingBody) continue;
      const docEl = this.findSectionDocElement(incomingSec.blockId);
      if (!docEl) continue;
      const liveBody = normalizeBlockBody(readShardFragment(docEl));
      if (liveBody === incomingBody) continue;
      const merged = liveBody === baseBody
        ? { text: incomingBody, overlaps: 0 }
        : mergePageConverging(baseBody, liveBody, incomingBody);
      if (merged.overlaps > 0) hadConflict = true;
      writeShardFragment(docEl, merged.text, ORIGIN_EXTERNAL);
      this.identities.set(incomingSec.blockId, liveIdentity(docEl));
    }

    this.editBases.clear();
    this.head = input.head;
    this.editableByBlockId = new Map(input.head.sections.map((s) => [s.blockId, s.editable]));

    this.ports.broadcast(
      encodeNoticeFrame({
        type: "external_sync",
        channelId: this.ports.channelId,
        contentRevision: input.head.contentRevision,
        windowToken: input.head.windowToken,
        blocks: input.head.blocks,
        authorLabel: input.authorLabel,
        hadConflict,
      }),
    );
    return { applied: true, hadConflict };
  }

  destroy(): void {
    this.preview?.destroy();
    this.preview = null;
    this.awareness?.destroy();
    this.doc?.destroy();
    this.awareness = null;
    this.doc = null;
    this.head = null;
    this.clients.clear();
    this.clientAwarenessIds.clear();
    this.editBases.clear();
    this.editableByBlockId.clear();
  }
}
