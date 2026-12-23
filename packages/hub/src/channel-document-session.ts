import { LiveDocumentEdits, liveIdentity } from "./document-live-edits";
import { documentFlushPlan } from "@xmatrix/core-mbt";
import { DocumentFlushRejected } from "./document-flush-rejection";
import {
  CHANNEL_DOC_YJS_FRAGMENT, CHANNEL_DOC_YJS_MSG_AWARENESS, CHANNEL_DOC_YJS_MSG_FLUSH,
  CHANNEL_DOC_YJS_MSG_NOTICE, CHANNEL_DOC_YJS_MSG_SYNC, CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR,
  CHANNEL_DOC_YJS_SECTION_DOC_NODE, CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR, CHANNEL_DOC_YJS_SECTION_NODE,
  CHANNEL_DOC_YJS_TAIL_BLOCK_ID, documentFlushId, mergePageConverging, parseChannelDocumentYjsFlushPayload,
  resolveBlockFlushPlan, sha256Hex, type ChannelDocumentBlockSpan, type ChannelDocumentYjsFlushPayload,
  type ChannelDocumentYjsNotice, type DocumentTransactionFlowBlockUpdate, type DocumentWindowToken,
} from "@xmatrix/protocol";
import {
  allowsSectionYjsUpdateMbt, buildCommittedNoticesJson, buildCoveredCommittedNoticeJson,
  buildExternalSyncNoticeJson, buildFailureNoticeJson, buildSessionNoticeJson,
  canReanchorStaleAppendMbt, computeFlushGateInputsMbt, planExternalSyncSectionsJson,
  planFlushVerdictMbt, planSessionConnectActionMbt, resolveFlushLaunchOptionMbt,
} from "#mbt/runtime_transport_tail";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as Y from "yjs";
import { shieldJson, unshieldValue } from "./mbt-json";
import { canonicalBlockBody, normalizeBlockBody, readShardFragment, writeShardFragment } from "./page-block-shards";

const ORIGIN_HYDRATE = "channel-doc-hydrate";
const ORIGIN_EXTERNAL = "channel-doc-external";

export interface ChannelDocumentSessionPrincipal {
  readonly kind?: "user" | "agent"; readonly id: string; readonly label: string; readonly actorSnapshot?: Record<string, unknown>;
}
export interface ChannelDocumentSessionClient {
  readonly id: string; readonly principal: ChannelDocumentSessionPrincipal; readonly canEdit: boolean; readonly canAppend: boolean;
}
export interface ChannelDocumentSectionSnapshot {
  readonly blockId: string; readonly body: string; readonly editable: boolean; readonly entityVersion?: number;
}
export interface ChannelDocumentLoadedHead {
  readonly contentRevision: number; readonly hasOlder: boolean; readonly windowToken: DocumentWindowToken;
  readonly blocks: readonly ChannelDocumentBlockSpan[]; readonly sections: readonly ChannelDocumentSectionSnapshot[];
}
export interface ChannelDocumentSectionChange {
  readonly liveEdits?: LiveDocumentEdits; readonly blockId: string; readonly previousBody: string; readonly nextBody: string;
}
export interface ChannelDocumentCommitInput {
  readonly principal: ChannelDocumentSessionPrincipal; readonly opId: string; readonly expectedContentRevision: number;
  readonly windowToken: DocumentWindowToken; readonly edits: readonly ChannelDocumentSectionChange[];
  readonly tailAppendText?: string; readonly launch?: boolean; readonly wait?: boolean; readonly invocationSelections?: unknown;
}
export interface ChannelDocumentCommitOutcome {
  readonly contentRevision: number; readonly windowToken: DocumentWindowToken;
  readonly blocks: readonly ChannelDocumentBlockSpan[]; readonly sections: readonly ChannelDocumentSectionSnapshot[];
  readonly updatedBlocks: readonly DocumentTransactionFlowBlockUpdate[];
  readonly removedBlockIds: readonly string[]; readonly evictBlockIds: readonly string[];
  readonly editedAt: string; readonly editedBy?: Record<string, unknown>;
  readonly wokenInstanceIds?: readonly string[]; readonly appendedBlockId?: string;
}
export interface ChannelDocumentPersistedState {
  readonly channelId: string; readonly windowScopeHash: string; readonly crdtEpoch: string;
  readonly head: ChannelDocumentLoadedHead; readonly update: Uint8Array;
  readonly updateChunkCount?: number; readonly updateChunkGen?: string;
  readonly tail: Readonly<{ since: number }>; readonly editBases: readonly (readonly [string, number])[];
}
export interface ChannelDocumentSessionPorts {
  readonly channelId: string; readonly windowScopeHash: string;
  readonly loadHead: (principal: ChannelDocumentSessionPrincipal) => Promise<ChannelDocumentLoadedHead>;
  readonly commitChanges: (input: ChannelDocumentCommitInput) => Promise<ChannelDocumentCommitOutcome>;
  readonly send: (connectionId: string, data: Uint8Array) => void;
  readonly broadcast: (data: Uint8Array, exceptConnectionId?: string) => void;
  readonly close: (connectionId: string, code: number, reason: string) => void;
}

export async function computeChannelDocumentWindowScopeHash(blockIds: readonly string[]): Promise<string> {
  return blockIds.length === 0 ? "empty" : sha256Hex(blockIds.join("\u0000"));
}

function encodeRawNoticeFrame(json: string): Uint8Array {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_DOC_YJS_MSG_NOTICE);
  encoding.writeVarString(enc, json);
  return encoding.toUint8Array(enc);
}
function encodeNoticeFrame(notice: ChannelDocumentYjsNotice): Uint8Array { return encodeRawNoticeFrame(JSON.stringify(notice)); }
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
  private readonly identities = new Map<string, ReturnType<typeof liveIdentity>>();
  private readonly projections = new WeakMap<ChannelDocumentSectionSnapshot, string>();
  private editableByBlockId = new Map<string, boolean>();
  private currentWindowScopeHash: string;
  private crdtEpoch: string = crypto.randomUUID();
  private flushing: Promise<void> | null = null;
  private preview: Y.Doc | null = null;
  private readonly editBases = new Map<string, number>();
  private tail: Readonly<{ since: number }> = { since: 0 };
  private draft = Symbol();
  private coveredDraft?: { readonly draft: symbol; readonly blockId?: string };

  constructor(ports: ChannelDocumentSessionPorts) {
    this.ports = ports;
    this.currentWindowScopeHash = ports.windowScopeHash;
  }

  hasClient(id: string): boolean { return this.clients.has(id); }
  get clientCount(): number { return this.clients.size; }
  get currentHead(): ChannelDocumentLoadedHead | null { return this.head; }
  get yDoc(): Y.Doc | null { return this.doc; }
  get windowScopeHash(): string { return this.currentWindowScopeHash; }

  snapshotPersistedState(): ChannelDocumentPersistedState | null {
    if (!this.doc || !this.head) return null;
    return {
      channelId: this.ports.channelId, windowScopeHash: this.currentWindowScopeHash, crdtEpoch: this.crdtEpoch,
      head: this.head, update: Y.encodeStateAsUpdate(this.doc), tail: this.tail, editBases: [...this.editBases.entries()],
    };
  }

  restorePersistedState(state: ChannelDocumentPersistedState, resumedClients: readonly ChannelDocumentSessionClient[]): void {
    const { doc } = this.ensureDoc();
    this.head = state.head;
    this.currentWindowScopeHash = state.windowScopeHash;
    this.crdtEpoch = state.crdtEpoch;
    this.tail = state.tail;
    this.editableByBlockId = new Map(state.head.sections.map((s) => [s.blockId, s.editable]));
    this.editBases.clear();
    for (const [id, base] of state.editBases ?? []) this.editBases.set(id, base);
    if (state.update.byteLength > 0) Y.applyUpdate(doc, state.update, ORIGIN_HYDRATE);
    this.identities.clear();
    for (const sec of state.head.sections) {
      const docEl = this.findSectionDocElement(sec.blockId);
      if (docEl) this.identities.set(sec.blockId, liveIdentity(docEl));
    }
    this.clients.clear();
    this.clientAwarenessIds.clear();
    for (const client of resumedClients) { this.clients.set(client.id, client); this.clientAwarenessIds.set(client.id, new Set()); }
  }

  private ensureDoc(): { doc: Y.Doc; awareness: awarenessProtocol.Awareness } {
    if (this.doc && this.awareness) return { doc: this.doc, awareness: this.awareness };
    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);
    clearInterval(awareness._checkInterval);
    awareness.setLocalState(null);
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (this.preview && !this.clients.has(String(origin))) Y.applyUpdate(this.preview, update);
      if (origin === ORIGIN_HYDRATE) return;
      const except = typeof origin === "string" && this.clients.has(origin) ? origin : undefined;
      if (except && this.head) { this.editBases.set(except, this.head.contentRevision); this.draft = Symbol(); }
      this.ports.broadcast(encodeSyncFrame((enc) => syncProtocol.writeUpdate(enc, update)), except);
    });
    awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      const changed = [...added, ...updated, ...removed];
      if (changed.length === 0) return;
      const except = typeof origin === "string" && this.clients.has(origin) ? origin : undefined;
      this.ports.broadcast(encodeAwarenessFrame(awarenessProtocol.encodeAwarenessUpdate(awareness, changed)), except);
    });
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
      const addSection = (blockId: string, editable: boolean) => {
        const el = new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_NODE);
        el.setAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR, blockId);
        el.setAttribute(CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR, editable ? "true" : "false");
        el.insert(0, [new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_DOC_NODE)]);
        root.insert(root.length, [el]);
      };
      for (const sec of head.sections) addSection(sec.blockId, sec.editable);
      addSection(CHANNEL_DOC_YJS_TAIL_BLOCK_ID, true);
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
    const text = canonicalBlockBody(section.body);
    this.projections.set(section, text);
    return text;
  }

  private findSectionElement(blockId: string): Y.XmlElement | null {
    if (!this.doc) return null;
    const root = this.doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
    for (let i = 0; i < root.length; i += 1) {
      const child = root.get(i);
      if (child instanceof Y.XmlElement && child.nodeName === CHANNEL_DOC_YJS_SECTION_NODE
        && child.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) === blockId) return child;
    }
    return null;
  }

  private sectionDocElement(sectionEl: Y.XmlElement): Y.XmlElement | null {
    const first = sectionEl.length > 0 ? sectionEl.get(0) : null;
    return first instanceof Y.XmlElement && first.nodeName === CHANNEL_DOC_YJS_SECTION_DOC_NODE ? first : null;
  }

  private findSectionDocElement(blockId: string): Y.XmlElement | null {
    const el = this.findSectionElement(blockId);
    return el ? this.sectionDocElement(el) : null;
  }

  private readAllSections() {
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
      if (blockId === CHANNEL_DOC_YJS_TAIL_BLOCK_ID) tailBody = body;
      else sections.push({ blockId, body, ...(docEl ? { identity: liveIdentity(docEl) } : {}) });
    }
    return { sections, tailBody, tail: this.tail };
  }

  async connect(client: ChannelDocumentSessionClient, prefetchedHead?: ChannelDocumentLoadedHead): Promise<void> {
    const action = planSessionConnectActionMbt(
      Boolean(this.head), this.head ? this.head.sections.map((s) => s.blockId) : [], this.head?.contentRevision ?? 0,
      Boolean(prefetchedHead), prefetchedHead ? prefetchedHead.sections.map((s) => s.blockId) : [], prefetchedHead?.contentRevision ?? 0,
    );
    if (action === "close_4009") { this.clients.set(client.id, client); this.ports.close(client.id, 4009, "lineage_reset"); this.clients.delete(client.id); return; }
    if (action === "external_sync" && prefetchedHead) await this.applyExternalSync({ head: prefetchedHead, authorLabel: client.principal.label });
    if (!this.head) {
      const loaded = prefetchedHead ?? (await this.ports.loadHead(client.principal));
      this.hydrateFromHead(loaded);
      this.currentWindowScopeHash = await computeChannelDocumentWindowScopeHash(loaded.sections.map((s) => s.blockId));
    }
    const { doc, awareness } = this.ensureDoc();
    this.clients.set(client.id, client);
    this.clientAwarenessIds.set(client.id, new Set());
    const head = this.head!;
    this.ports.send(client.id, encodeRawNoticeFrame(buildSessionNoticeJson(
      this.ports.channelId, this.currentWindowScopeHash, client.canEdit, client.canAppend,
      head.contentRevision, head.hasOlder, JSON.stringify(head.windowToken), JSON.stringify(head.blocks), this.crdtEpoch,
    )));
    this.ports.send(client.id, encodeSyncFrame((enc) => syncProtocol.writeSyncStep1(enc, doc)));
    const states = awareness.getStates();
    if (states.size > 0) this.ports.send(client.id, encodeAwarenessFrame(awarenessProtocol.encodeAwarenessUpdate(awareness, [...states.keys()])));
  }

  async disconnect(connectionId: string): Promise<void> {
    this.clients.delete(connectionId);
    const ownedIds = this.clientAwarenessIds.get(connectionId);
    this.clientAwarenessIds.delete(connectionId);
    this.editBases.delete(connectionId);
    if (ownedIds && ownedIds.size > 0 && this.awareness) awarenessProtocol.removeAwarenessStates(this.awareness, [...ownedIds], connectionId);
    while (this.clients.size === 0 && this.flushing) await this.flushing;
    if (this.clients.size === 0) this.destroy();
  }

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
    const check = (tx: Y.Transaction) => {
      for (const [target, keys] of tx.changed) {
        let parent = target;
        while (parent.parent && parent.parent !== root) parent = parent.parent;
        if (parent.parent !== root || parent === target || !(parent instanceof Y.XmlElement)) { allowed = false; break; }
        const id = String(parent.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) ?? "");
        if (!allowsSectionYjsUpdateMbt(id, CHANNEL_DOC_YJS_TAIL_BLOCK_ID, client.canAppend, client.canEdit, Boolean(this.editableByBlockId.get(id)))) { allowed = false; break; }
        if (Object.is(parent.get(0), target) && [...keys].some((k) => k !== null)) allowed = false;
      }
    };
    preview.on("afterTransaction", check);
    try {
      Y.applyUpdate(preview, update);
      allowed &&= root.length === sections.length + 1 && !preview.store.pendingStructs && !preview.store.pendingDs;
    } catch { allowed = false; }
    finally { preview.off("afterTransaction", check); }
    if (!allowed) { preview.destroy(); this.preview = null; }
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
        if (this.allowsUpdate(client, update)) { Y.applyUpdate(this.doc, update, connectionId); return; }
        this.ports.send(connectionId, encodeNoticeFrame({ type: "closed", reason: "forbidden" }));
        this.ports.close(connectionId, 4003, "document_readonly");
        await this.disconnect(connectionId);
        return;
      }
      const responseEnc = encoding.createEncoder();
      encoding.writeVarUint(responseEnc, CHANNEL_DOC_YJS_MSG_SYNC);
      syncProtocol.readSyncMessage(dec, responseEnc, this.doc, connectionId);
      if (encoding.length(responseEnc) > 1) this.ports.send(connectionId, encoding.toUint8Array(responseEnc));
      return;
    }
    if (kind === CHANNEL_DOC_YJS_MSG_AWARENESS) {
      const raw = decoding.readVarUint8Array(dec);
      const before = new Set(this.awareness.getStates().keys());
      awarenessProtocol.applyAwarenessUpdate(this.awareness, raw, connectionId);
      const owned = this.clientAwarenessIds.get(connectionId);
      if (owned) for (const id of this.awareness.getStates().keys()) if (!before.has(id)) owned.add(id);
      return;
    }
    if (kind === CHANNEL_DOC_YJS_MSG_FLUSH) {
      let raw: unknown;
      try { raw = JSON.parse(decoding.readVarString(dec)); } catch { /* invalid frame */ }
      const parsed = parseChannelDocumentYjsFlushPayload(raw);
      if (!parsed) { this.sendFailure(client, documentFlushId(raw), "rejected", "invalid_flush", "Invalid document flush payload."); return; }
      await this.flush(client, parsed);
    }
  }

  private sendFailure(client: ChannelDocumentSessionClient, opId: string | undefined, outcome: "rejected" | "unknown", code: string, message: string) {
    this.ports.send(client.id, encodeRawNoticeFrame(buildFailureNoticeJson(Boolean(opId), opId ?? "", outcome, code, message)));
  }

  async flush(client: ChannelDocumentSessionClient, options: ChannelDocumentYjsFlushPayload = {}): Promise<void> {
    const snapshot = this.readAllSections();
    const expectedContentRevision = options.expectedContentRevision ?? this.head?.contentRevision;
    const draft = this.draft;
    while (this.flushing) await this.flushing;
    const task = this.runFlush(client, { ...options, expectedContentRevision }, snapshot, draft).finally(() => { this.flushing = null; });
    this.flushing = task;
    await task;
  }

  private async runFlush(
    client: ChannelDocumentSessionClient, options: ChannelDocumentYjsFlushPayload,
    { sections, tailBody: rawTail, tail }: ReturnType<ChannelDocumentSession["readAllSections"]>, draft: symbol,
  ): Promise<void> {
    if (!this.head || !this.doc || this.clients.get(client.id) !== client) return;
    const expected = options.expectedContentRevision;
    const reason = options.reason;
    const automatic = reason === "pause" || reason === "blur" || reason === "navigate";
    const tailPlan = automatic && options.mode !== "edit" && rawTail.trim() ? resolveBlockFlushPlan(reason, "", rawTail) : undefined;
    const tailBody = !tailPlan ? rawTail : tailPlan.action === "commit" ? tailPlan.body : "";
    const gateAt = (revision: number) => computeFlushGateInputsMbt(
      options.mode ?? "", Boolean(options.blockId), client.canEdit, Boolean(options.blockId && this.editableByBlockId.get(options.blockId)),
      rawTail, tailBody, tail === this.tail, expected !== undefined, expected ?? 0, revision, tail.since, Boolean(options.opId),
      this.coveredDraft?.draft === draft, this.editBases.get(client.id) === expected,
      !this.coveredDraft?.blockId || this.coveredDraft.blockId === options.blockId,
      Boolean(options.launch), Boolean(options.wait), Object.keys(options.invocationSelections ?? {}).length > 0,
    );
    const gate = gateAt(this.head.contentRevision);
    if (gate.blockReadOnly) { this.sendFailure(client, options.opId, "rejected", "document_readonly", "This document section is read-only."); return; }
    const collectEdits = (snapshotSections: ReturnType<ChannelDocumentSession["readAllSections"]>["sections"]) => {
      const committedById = new Map(this.head!.sections.map((s) => [s.blockId, s]));
      const collected: ChannelDocumentSectionChange[] = [];
      for (const sec of snapshotSections) {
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
            collected.push({ blockId: sec.blockId, previousBody: prev.body, nextBody, ...(nextBody === sec.body && changes?.edits.length ? { liveEdits: changes } : {}) });
          }
        }
      }
      return collected;
    };
    let latestSections = sections;
    let edits = collectEdits(latestSections);
    const planAt = (revision: number) => {
      const g = gateAt(revision);
      return documentFlushPlan({ stale: g.stale, mode: options.mode, edits: edits.length > 0, tail: g.hasTail, sameTail: g.sameTail, coveredEdit: g.coveredEdit });
    };
    const rawVerdict = planFlushVerdictMbt(
      planAt(this.head.contentRevision), gate.stale, client.canAppend, client.canEdit, edits.every((e) => Boolean(this.editableByBlockId.get(e.blockId))),
    );
    // Scoped live-editor block edits already reside in the shared CRDT Y.Doc.
    // Never reject them with revision_conflict just because another block advanced the channel revision.
    const scopedStaleEdit = rawVerdict.action === "reject"
      && gate.stale
      && options.mode === "edit"
      && Boolean(options.blockId)
      && client.canEdit;
    const verdict = scopedStaleEdit && edits.length === 0
      ? { action: "covered", errorCode: "", errorMessage: "", wantTailAppend: false, writeEdits: false }
      : scopedStaleEdit && edits.length > 0 && edits.every((e) => Boolean(this.editableByBlockId.get(e.blockId)))
        ? { action: "commit", errorCode: "", errorMessage: "", wantTailAppend: false, writeEdits: true }
        : rawVerdict;
    if (verdict.action === "reject") { this.sendFailure(client, options.opId, "rejected", verdict.errorCode, verdict.errorMessage); return; }
    if (verdict.action === "covered") {
      if (options.opId) {
        this.ports.send(client.id, encodeRawNoticeFrame(buildCoveredCommittedNoticeJson(
          this.ports.channelId, options.opId, this.head.contentRevision, JSON.stringify(this.head.windowToken), JSON.stringify(this.head.blocks), new Date().toISOString(),
        )));
      }
      return;
    }

    const opId = options.opId ?? `doc-yjs:${this.ports.channelId}:${crypto.randomUUID()}`;
    const launchOpt = resolveFlushLaunchOptionMbt(
      verdict.wantTailAppend, tailPlan?.action === "commit", Boolean(tailPlan?.action === "commit" && tailPlan.allowAutoSummon),
      options.launch !== undefined, options.launch === true,
    );
    try {
      const baseInput: ChannelDocumentCommitInput = {
        principal: client.principal, opId, expectedContentRevision: this.head.contentRevision,
        windowToken: this.head.windowToken, edits: verdict.writeEdits ? edits : [],
        ...(verdict.wantTailAppend ? { tailAppendText: tailBody } : {}),
        ...(launchOpt >= 0 ? { launch: launchOpt === 1 } : {}),
        ...(options.wait !== undefined ? { wait: options.wait } : {}),
        ...(options.invocationSelections !== undefined ? { invocationSelections: options.invocationSelections } : {}),
      };
      const commitWithAutoMerge = async (): Promise<ChannelDocumentCommitOutcome> => {
        let attemptInput = baseInput;
        for (let attempt = 0; ; attempt += 1) {
          try {
            return await this.ports.commitChanges(attemptInput);
          } catch (error: unknown) {
            if (!(error instanceof DocumentFlushRejected) || !error.staleWindow || !this.head) throw error;
            if (options.mode === "append") {
              if (attempt > 0) throw error;
              const fresh = options.opId ? await this.ports.loadHead(client.principal).catch(() => null) : null;
              if (!fresh || !canReanchorStaleAppendMbt(
                options.mode ?? "", Boolean(options.opId), error.staleWindow, attemptInput.expectedContentRevision,
                fresh.contentRevision, this.head.sections.map((s) => s.blockId), fresh.sections.map((s) => s.blockId),
              )) throw error;
              await this.applyExternalSync({ head: fresh, authorLabel: "external" });
              if (!this.head || this.clients.get(client.id) !== client || this.head.contentRevision !== fresh.contentRevision || planAt(fresh.contentRevision) !== "append") throw error;
              attemptInput = { ...attemptInput, expectedContentRevision: fresh.contentRevision, windowToken: fresh.windowToken };
              continue;
            }
            if (!verdict.writeEdits || verdict.wantTailAppend || attempt >= 2) throw error;
            const fresh = await this.ports.loadHead(client.principal).catch(() => null);
            const freshHash = fresh ? await computeChannelDocumentWindowScopeHash(fresh.sections.map((s) => s.blockId)) : "";
            if (!fresh || fresh.contentRevision < attemptInput.expectedContentRevision || (fresh.contentRevision === attemptInput.expectedContentRevision && freshHash === this.currentWindowScopeHash)) throw error;
            const synced = await this.applyExternalSync({ head: fresh, authorLabel: "external" });
            if (synced.reset || !this.head || !this.doc || this.clients.get(client.id) !== client) throw error;
            latestSections = this.readAllSections().sections;
            edits = collectEdits(latestSections);
            if (edits.length === 0) {
              return {
                contentRevision: this.head.contentRevision,
                windowToken: this.head.windowToken,
                blocks: this.head.blocks,
                sections: this.head.sections,
                updatedBlocks: [],
                removedBlockIds: [],
                evictBlockIds: [],
                editedAt: new Date().toISOString(),
              };
            }
            if (!edits.every((e) => Boolean(this.editableByBlockId.get(e.blockId)))) throw error;
            attemptInput = {
              ...attemptInput,
              expectedContentRevision: this.head.contentRevision,
              windowToken: this.head.windowToken,
              edits,
            };
          }
        }
      };
      const committed = await commitWithAutoMerge();

      if (!this.head || !this.doc) return;
      if (verdict.wantTailAppend || committed.removedBlockIds.length) this.tail = { since: committed.contentRevision };
      this.coveredDraft = verdict.writeEdits ? { draft, blockId: options.blockId } : undefined;
      for (const [id, base] of this.editBases) if (base !== this.head.contentRevision) this.editBases.delete(id);
      this.head = { contentRevision: committed.contentRevision, hasOlder: this.head.hasOlder, windowToken: committed.windowToken, blocks: committed.blocks, sections: committed.sections };
      if (verdict.wantTailAppend || committed.removedBlockIds.length > 0) {
        this.currentWindowScopeHash = await computeChannelDocumentWindowScopeHash(committed.sections.map((s) => s.blockId));
      }
      for (const sec of latestSections) if (sec.identity && edits.some((e) => e.blockId === sec.blockId)) this.identities.set(sec.blockId, sec.identity);
      this.editableByBlockId = new Map(committed.sections.map((s) => [s.blockId, s.editable]));

      if (committed.removedBlockIds.length > 0) {
        const removedSet = new Set(committed.removedBlockIds);
        const root = this.doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
        this.doc.transact(() => {
          for (let i = root.length - 1; i >= 0; i -= 1) {
            const child = root.get(i);
            if (child instanceof Y.XmlElement && child.nodeName === CHANNEL_DOC_YJS_SECTION_NODE
              && removedSet.has(String(child.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) ?? ""))) root.delete(i, 1);
          }
        }, ORIGIN_EXTERNAL);
      }
      if (verdict.wantTailAppend && committed.appendedBlockId) {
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

      const cEnc = shieldJson(committed);
      const notices = unshieldValue(JSON.parse(buildCommittedNoticesJson(this.ports.channelId, opId, cEnc.json)) as { sender: string; broadcast: string }, cEnc.shielded);
      this.ports.send(client.id, encodeRawNoticeFrame(notices.sender));
      this.ports.broadcast(encodeRawNoticeFrame(notices.broadcast), client.id);
    } catch (error) {
      if (!(error instanceof DocumentFlushRejected)) {
        this.sendFailure(client, options.opId, "unknown", "document_unconfirmed", "The document save was not confirmed. Check the latest revision before retrying.");
        return;
      }
      this.sendFailure(client, options.opId, "rejected", error.code, error.message);
      if (error.staleWindow) await this.reconcileAfterStaleCommit(client.principal);
    }
  }

  private resetLineage(closeReason: string): void {
    const notice = encodeNoticeFrame({ type: "closed", reason: "lineage_reset" });
    for (const id of this.clients.keys()) { this.ports.send(id, notice); this.ports.close(id, 4009, closeReason); }
    this.destroy();
  }

  private async reconcileAfterStaleCommit(principal: ChannelDocumentSessionPrincipal): Promise<void> {
    if (!this.head || !this.doc) return;
    try {
      const freshHead = await this.ports.loadHead(principal);
      const outcome = await this.applyExternalSync({ head: freshHead, authorLabel: "external" });
      if (!outcome.applied && freshHead.contentRevision !== this.head?.contentRevision) this.resetLineage("window_scope_changed");
    } catch { this.resetLineage("window_scope_changed"); }
  }

  async applyExternalSync(input: { readonly head: ChannelDocumentLoadedHead; readonly authorLabel: string }): Promise<{ readonly applied: boolean; readonly reset?: boolean; readonly hadConflict?: boolean }> {
    if (!this.head || !this.doc) return { applied: false };
    const incomingHash = await computeChannelDocumentWindowScopeHash(input.head.sections.map((s) => s.blockId));
    const prevEnc = shieldJson(this.head.sections.map((s) => ({ blockId: s.blockId, body: s.body, projected: this.projectionOf(s) })));
    const incEnc = shieldJson(input.head.sections.map((s) => {
      const docEl = this.findSectionDocElement(s.blockId);
      return { blockId: s.blockId, body: s.body, projected: this.projectionOf(s), hasDocEl: Boolean(docEl), liveBody: docEl ? normalizeBlockBody(readShardFragment(docEl)) : "" };
    }));
    const plan = unshieldValue(
      JSON.parse(planExternalSyncSectionsJson(this.head.contentRevision, input.head.contentRevision, this.currentWindowScopeHash, incomingHash, prevEnc.json, incEnc.json)) as
        | { action: "reset_lineage" } | { action: "noop" }
        | { action: "apply"; removedBlockIds?: string[]; addedBlockIds?: string[]; steps: Array<{ blockId: string; mode: "direct" | "merge"; baseBody: string; liveBody: string; incomingBody: string }> },
      prevEnc.shielded || incEnc.shielded,
    );
    if (plan.action === "reset_lineage") { this.resetLineage("window_scope_changed"); return { applied: true, reset: true }; }
    if (plan.action === "noop") return { applied: false };

    const removedSet = new Set(plan.removedBlockIds ?? []);
    const addedSet = new Set(plan.addedBlockIds ?? []);
    const root = this.doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
    const hasEditableChange = input.head.sections.some((sec) => !addedSet.has(sec.blockId) && this.editableByBlockId.get(sec.blockId) !== sec.editable);
    if (removedSet.size > 0 || addedSet.size > 0 || hasEditableChange) {
      const addedDocEls: Array<{ readonly sec: ChannelDocumentSectionSnapshot; readonly docEl: Y.XmlElement }> = [];
      this.doc.transact(() => {
        if (removedSet.size > 0) {
          for (let i = root.length - 1; i >= 0; i -= 1) {
            const child = root.get(i);
            if (child instanceof Y.XmlElement && child.nodeName === CHANNEL_DOC_YJS_SECTION_NODE) {
              const bid = String(child.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) ?? "");
              if (bid !== CHANNEL_DOC_YJS_TAIL_BLOCK_ID && removedSet.has(bid)) {
                root.delete(i, 1);
                this.identities.delete(bid);
              }
            }
          }
        }
        for (let i = 0; i < input.head.sections.length; i += 1) {
          const sec = input.head.sections[i]!;
          if (addedSet.has(sec.blockId)) {
            if (!this.findSectionElement(sec.blockId)) {
              const el = new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_NODE);
              el.setAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR, sec.blockId);
              el.setAttribute(CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR, sec.editable ? "true" : "false");
              const insertAt = Math.min(i, Math.max(0, root.length - 1));
              root.insert(insertAt, [el]);
              const docEl = new Y.XmlElement(CHANNEL_DOC_YJS_SECTION_DOC_NODE);
              el.insert(0, [docEl]);
              addedDocEls.push({ sec, docEl });
            }
          } else {
            const existing = this.findSectionElement(sec.blockId);
            const nextAttr = sec.editable ? "true" : "false";
            if (existing && existing.getAttribute(CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR) !== nextAttr) {
              existing.setAttribute(CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR, nextAttr);
            }
          }
        }
        for (const { sec, docEl } of addedDocEls) {
          writeShardFragment(docEl, sec.body, ORIGIN_EXTERNAL);
        }
      }, ORIGIN_EXTERNAL);
      if (root.length !== input.head.sections.length + 1) {
        this.resetLineage("window_scope_changed");
        return { applied: true, reset: true };
      }
      for (const { sec, docEl } of addedDocEls) {
        this.projections.set(sec, readShardFragment(docEl));
        this.identities.set(sec.blockId, liveIdentity(docEl));
      }
    }

    let hadConflict = false;
    for (const step of plan.steps) {
      const docEl = this.findSectionDocElement(step.blockId);
      if (!docEl) continue;
      const merged = step.mode === "direct" ? { text: step.incomingBody, overlaps: 0 } : mergePageConverging(step.baseBody, step.liveBody, step.incomingBody);
      if (merged.overlaps > 0) hadConflict = true;
      writeShardFragment(docEl, merged.text, ORIGIN_EXTERNAL);
      this.identities.set(step.blockId, liveIdentity(docEl));
    }
    this.currentWindowScopeHash = incomingHash;
    this.editBases.clear();
    this.head = input.head;
    this.editableByBlockId = new Map(input.head.sections.map((s) => [s.blockId, s.editable]));
    this.ports.broadcast(encodeRawNoticeFrame(buildExternalSyncNoticeJson(
      this.ports.channelId, input.head.contentRevision, JSON.stringify(input.head.windowToken), JSON.stringify(input.head.blocks), input.authorLabel, hadConflict,
    )));
    return { applied: true, hadConflict };
  }

  destroy(): void {
    this.preview?.destroy(); this.preview = null;
    this.awareness?.destroy(); this.doc?.destroy();
    this.awareness = null; this.doc = null; this.head = null;
    this.clients.clear(); this.clientAwarenessIds.clear(); this.editBases.clear(); this.editableByBlockId.clear();
  }
}
