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
  parseChannelDocumentYjsFlushPayload,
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
const ORIGIN_REVERT = "channel-doc-revert";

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
  // The editor serializes equivalent Markdown differently (e.g. * vs - lists).
  // Compare in editor form, but retain the exact source for range edits.
  private committedBodies = new Map<string, { source: string; editor: string }>();
  private editableByBlockId = new Map<string, boolean>();
  private crdtEpoch = crypto.randomUUID();
  private flushing: Promise<void> | null = null;
  private preview: Y.Doc | null = null;
  // Only a connection that contributed a real Yjs change to the shared
  // draft may acknowledge its save after another editor flushed it.
  private readonly editBases = new Map<string, number>();

  constructor(ports: ChannelDocumentSessionPorts) {
    this.ports = ports;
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

  private ensureDoc(): { doc: Y.Doc; awareness: awarenessProtocol.Awareness } {
    if (this.doc && this.awareness) {
      return { doc: this.doc, awareness: this.awareness };
    }
    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (this.preview && !this.clients.has(String(origin))) Y.applyUpdate(this.preview, update);
      if (origin === ORIGIN_HYDRATE) return;
      const except = typeof origin === "string" && this.clients.has(origin) ? origin : undefined;
      if (except && this.head) this.editBases.set(except, this.head.contentRevision);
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
    this.committedBodies.clear();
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
      this.committedBodies.set(sec.blockId, { source: sec.body, editor: readShardFragment(docEl) });
    }
    const tailDocEl = this.findSectionDocElement(CHANNEL_DOC_YJS_TAIL_BLOCK_ID);
    if (tailDocEl) writeShardFragment(tailDocEl, "", ORIGIN_HYDRATE);
  }

  private baselineFor(sections: readonly ChannelDocumentSectionSnapshot[]) {
    return new Map(sections.map(({ blockId, body }) => {
      const prev = this.committedBodies.get(blockId);
      return [blockId, prev?.source === body ? prev : {
        source: body, editor: normalizeBlockBody(canonicalPageMarkdown(body)),
      }] as const;
    }));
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
    readonly sections: Array<{ readonly blockId: string; readonly body: string }>;
    readonly tailBody: string;
  } {
    const sections: Array<{ readonly blockId: string; readonly body: string }> = [];
    let tailBody = "";
    if (!this.doc) return { sections, tailBody };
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
        sections.push({ blockId, body });
      }
    }
    return { sections, tailBody };
  }

  async connect(
    client: ChannelDocumentSessionClient,
    prefetchedHead?: ChannelDocumentLoadedHead,
  ): Promise<void> {
    if (this.head && prefetchedHead) {
      const ids = this.head.sections.map(s => s.blockId);
      if (ids.length !== prefetchedHead.sections.length || prefetchedHead.sections.some((s, i) => ids[i] !== s.blockId)) {
        this.clients.set(client.id, client);
        this.ports.close(client.id, 4009, "lineage_reset");
        this.clients.delete(client.id);
        return;
      }
      await this.applyExternalSync({ head: prefetchedHead, authorLabel: client.principal.label });
    }
    if (!this.head) {
      const loaded = prefetchedHead ?? (await this.ports.loadHead(client.principal));
      this.hydrateFromHead(loaded);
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
        windowScopeHash: this.ports.windowScopeHash,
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
    const client = this.clients.get(connectionId);
    this.clients.delete(connectionId);
    const ownedIds = this.clientAwarenessIds.get(connectionId);
    this.clientAwarenessIds.delete(connectionId);
    this.editBases.delete(connectionId);
    if (ownedIds && ownedIds.size > 0 && this.awareness) {
      awarenessProtocol.removeAwarenessStates(this.awareness, [...ownedIds], connectionId);
    }
    if (this.clients.size === 0 && client && (client.canEdit || client.canAppend)) {
      await this.flush(client, { reason: "navigate" }).catch(() => undefined);
    }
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
        this.ports.send(
          connectionId,
          encodeNoticeFrame({
            type: "error",
            code: "document_readonly",
            message: "Read-only session cannot mutate document content.",
            contentRevision: this.head?.contentRevision,
            windowToken: this.head?.windowToken,
          }),
        );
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
      let parsed: ChannelDocumentYjsFlushPayload | undefined;
      try {
        parsed = parseChannelDocumentYjsFlushPayload(JSON.parse(decoding.readVarString(dec)));
      } catch {
        parsed = undefined;
      }
      if (!parsed) {
        this.ports.send(
          connectionId,
          encodeNoticeFrame({
            type: "error",
            code: "invalid_flush",
            message: "Invalid document flush payload.",
          }),
        );
        return;
      }
      await this.flush(client, parsed);
    }
  }

  async flush(
    client: ChannelDocumentSessionClient,
    options: ChannelDocumentYjsFlushPayload = {},
  ): Promise<void> {
    while (this.flushing) await this.flushing;
    const task = this.runFlush(client, options).finally(() => {
      this.flushing = null;
    });
    this.flushing = task;
    await task;
  }

  private async runFlush(
    client: ChannelDocumentSessionClient,
    options: ChannelDocumentYjsFlushPayload,
  ): Promise<void> {
    if (!this.head || !this.doc) return;
    const { sections, tailBody } = this.readAllSections();
    const expected = options.expectedContentRevision;
    const stale = expected !== undefined && expected !== this.head.contentRevision;
    // A second pause can reach us after the first commit captured both
    // editors. Only reuse the no-op acknowledgement below if the entire
    // draft still matches that commit. Never rebase a stale mutation.
    const covered = stale && this.editBases.get(client.id) === expected
      && options.mode === "edit" && !options.launch && !options.wait
      && !Object.keys(options.invocationSelections ?? {}).length
      && !tailBody.trim() && sections.length === this.committedBodies.size
      && sections.every(section => section.body === this.committedBodies.get(section.blockId)?.editor);
    if (stale && !covered) {
      this.ports.send(
        client.id,
        encodeNoticeFrame({
          type: "error",
          code: "revision_conflict",
          message: "Document revision changed; refresh before flushing.",
          contentRevision: this.head.contentRevision,
          windowToken: this.head.windowToken,
        }),
      );
      return;
    }

    const edits: ChannelDocumentSectionChange[] = [];
    for (const sec of sections) {
      const prev = this.committedBodies.get(sec.blockId);
      if (prev === undefined || sec.body === prev.editor) continue;
      if (!client.canEdit || this.editableByBlockId.get(sec.blockId) !== true) {
        const docEl = this.findSectionDocElement(sec.blockId);
        if (docEl) writeShardFragment(docEl, prev.source, ORIGIN_REVERT);
        this.ports.send(
          client.id,
          encodeNoticeFrame({
            type: "error",
            code: "document_readonly",
            message: "Cannot modify a read-only section; append at the tail instead.",
            contentRevision: this.head.contentRevision,
            windowToken: this.head.windowToken,
          }),
        );
        return;
      }
      edits.push({ blockId: sec.blockId, previousBody: prev.source, nextBody: sec.body });
    }

    const wantTailAppend = tailBody.trim().length > 0;
    if (wantTailAppend && !client.canAppend) {
      const tailDocEl = this.findSectionDocElement(CHANNEL_DOC_YJS_TAIL_BLOCK_ID);
      if (tailDocEl) writeShardFragment(tailDocEl, "", ORIGIN_REVERT);
      this.ports.send(
        client.id,
        encodeNoticeFrame({
          type: "error",
          code: "document_readonly",
          message: "Caller cannot append new content to this Channel.",
          contentRevision: this.head.contentRevision,
          windowToken: this.head.windowToken,
        }),
      );
      return;
    }

    if (edits.length === 0 && !wantTailAppend) {
      if (options.opId) this.ports.send(client.id, encodeNoticeFrame({
        type: "committed", channelId: this.ports.channelId, opId: options.opId,
        contentRevision: this.head.contentRevision, windowToken: this.head.windowToken, blocks: this.head.blocks,
        updatedBlocks: [], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString(),
      }));
      return;
    }

    const opId = options.opId ?? `doc-yjs:${this.ports.channelId}:${crypto.randomUUID()}`;
    try {
      const committed = await this.ports.commitChanges({
        principal: client.principal,
        opId,
        expectedContentRevision: this.head.contentRevision,
        windowToken: this.head.windowToken,
        edits,
        ...(wantTailAppend ? { tailAppendText: tailBody } : {}),
        ...(options.launch !== undefined ? { launch: options.launch } : {}),
        ...(options.wait !== undefined ? { wait: options.wait } : {}),
        ...(options.invocationSelections !== undefined
          ? { invocationSelections: options.invocationSelections }
          : {}),
      });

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
      this.committedBodies = this.baselineFor(committed.sections);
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

      this.ports.broadcast(
        encodeNoticeFrame({
          type: "committed",
          channelId: this.ports.channelId,
          opId,
          contentRevision: committed.contentRevision,
          windowToken: committed.windowToken,
          blocks: committed.blocks,
          updatedBlocks: committed.updatedBlocks,
          removedBlockIds: committed.removedBlockIds,
          evictBlockIds: committed.evictBlockIds,
          editedAt: committed.editedAt,
          ...(committed.editedBy ? { editedBy: committed.editedBy } : {}),
          ...(committed.wokenInstanceIds ? { wokenInstanceIds: committed.wokenInstanceIds } : {}),
        }),
      );
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : "commit_failed";
      const message = error instanceof Error ? error.message : "Failed to commit document changes.";
      this.ports.send(
        client.id,
        encodeNoticeFrame({
          type: "error",
          code,
          message,
          contentRevision: this.head.contentRevision,
          windowToken: this.head.windowToken,
        }),
      );
      if (code === "revision_conflict" || code === "window_mismatch") {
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
      if (!outcome.applied) {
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
    if (incomingHash !== this.ports.windowScopeHash) {
      this.resetLineage("window_scope_changed");
      return { applied: true, reset: true };
    }

    if (input.head.contentRevision <= this.head.contentRevision) return { applied: false };
    const incoming = this.baselineFor(input.head.sections);
    let hadConflict = false;
    for (const incomingSec of input.head.sections) {
      const baseBody = this.committedBodies.get(incomingSec.blockId)?.editor ?? "";
      const incomingBody = incoming.get(incomingSec.blockId)!.editor;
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
    }

    this.editBases.clear();
    this.head = input.head;
    this.committedBodies = incoming;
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
    this.committedBodies.clear();
    this.editableByBlockId.clear();
  }
}
