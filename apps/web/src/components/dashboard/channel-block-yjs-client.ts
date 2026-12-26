import {
  cbyCanTransmitSync,
  cbyComputeRecoveryDeltas,
  cbyFallbackReason,
  cbyPlanCloseDecision,
  cbyPlanNoticeTransition,
  cbyPlanTicketValidation,
} from "#mbt/component_engines";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT, CHANNEL_BLOCK_YJS_HEARTBEAT_PING, CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_FLUSH, CHANNEL_BLOCK_YJS_MSG_NOTICE, CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP, CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX, PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
  type ChannelBlockYjsFlushPayload, type ChannelBlockYjsNotice, type ChannelBlockYjsTicketResponse,
  type ChannelDocumentYjsFlushPayload, type ChannelDocumentYjsNotice, type ChannelDocumentYjsTicketResponse,
} from "@xmatrix/protocol";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { ySyncPluginKey } from "y-prosemirror";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { createSharedYjsUndoManager } from "@/components/document/yjs-undo-manager";
import { ReconnectingSocket, type SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import {
  YJS_SESSION_HEARTBEAT_INTERVAL_MS, YJS_SESSION_HEARTBEAT_TIMEOUT_MS, checkCrdtReconnectEpoch,
  clearRemoteAwareness, createInboundSyncDeferBuffer, drainMergedYjsUpdates, encodePageAwareness,
  encodePageSync, publishLocalAwarenessUser, readPageSyncReply, resolveHubWebSocketUrl, sendYjsInitialSync,
} from "@/lib/pages/page-sync-codec";

const TICKET_TIMEOUT_MS = 10_000;
const FLUSH_DRAIN_MS = 5_000;
const LOCAL_UNDO_CAPTURE_TIMEOUT_MS = 500;

export interface ChannelBlockYjsUser { readonly id?: string; readonly name: string; readonly color: string }
export type ChannelBlockYjsEvent =
  | (ChannelBlockYjsNotice & { readonly opId?: string })
  | { readonly type: "flush_confirmed"; readonly opId: string }
  | { readonly type: "closed"; readonly reason: "not_authenticated" | "scope_changed" | "section_readonly" | "not_found" }
  | { readonly type: "synced" }
  | { readonly type: "status"; readonly connected: boolean }
  | { readonly type: "fallback"; readonly reason: string };
export interface ChannelBlockYjsTicketRequest { readonly channelId: string; readonly blockId: string; readonly token: string; readonly signal: AbortSignal }
export interface ChannelBlockYjsSessionInput {
  readonly channelId: string; readonly blockId: string; readonly token: string; readonly user: ChannelBlockYjsUser;
  readonly startParked?: boolean;
  readonly window?: { ticket(signal: AbortSignal): Promise<ChannelDocumentYjsTicketResponse>; receive(notice: ChannelDocumentYjsNotice): void; hasPending(): boolean; onClosed(): void };
  readonly requestTicket?: (input: ChannelBlockYjsTicketRequest) => Promise<ChannelBlockYjsTicketResponse>;
  readonly createSocket?: (url: string, protocol: string) => SocketTransport;
}

export function encodeChannelBlockFlush(payload: ChannelBlockYjsFlushPayload): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_FLUSH);
  encoding.writeVarString(encoder, JSON.stringify({
    ...(payload.reason ? { reason: payload.reason } : {}),
    ...(payload.invocationSelections !== undefined ? { invocationSelections: payload.invocationSelections } : {}),
    ...(payload.commandId ? { commandId: payload.commandId } : {}),
    ...(payload.expectedEntityVersion !== undefined ? { expectedEntityVersion: payload.expectedEntityVersion } : {}),
    ...(payload.recoveryOpIds !== undefined ? { recoveryOpIds: payload.recoveryOpIds } : {}),
  }));
  return encoding.toUint8Array(encoder);
}

function locateXmlTextOffset(fragment: Y.XmlFragment, flatOffset: number, preferNextAtBoundary: boolean): { readonly node: Y.XmlText; readonly index: number } | null {
  const stack: Array<Y.XmlFragment | Y.XmlElement | Y.XmlText> = [];
  for (let i = fragment.length - 1; i >= 0; i -= 1) {
    const c = fragment.get(i);
    if (c instanceof Y.XmlText || c instanceof Y.XmlElement) stack.push(c);
  }
  let cursor = 0;
  let lastText: Y.XmlText | null = null;
  while (stack.length > 0) {
    const next = stack.pop()!;
    if (next instanceof Y.XmlText) {
      lastText = next;
      const len = next.length;
      if (preferNextAtBoundary ? flatOffset < cursor + len : flatOffset <= cursor + len) {
        return { node: next, index: Math.max(0, flatOffset - cursor) };
      }
      cursor += len;
    } else if (next instanceof Y.XmlElement) {
      for (let i = next.length - 1; i >= 0; i -= 1) {
        const c = next.get(i);
        if (c instanceof Y.XmlText || c instanceof Y.XmlElement) stack.push(c);
      }
    }
  }
  return lastText ? { node: lastText, index: lastText.length } : null;
}

type YjsMarkIdTuple = readonly [number, number];
type YjsSerializedTextRun = readonly [string, Record<string, unknown> | null, number, number, Record<string, YjsMarkIdTuple> | null, number | null, YjsMarkIdTuple | null, YjsMarkIdTuple | null, (readonly [string, unknown])?];
type YjsSerializedAttrEntry = readonly [number, number, boolean, unknown, YjsMarkIdTuple | null, YjsMarkIdTuple | null];
type YjsSerializedXmlNode =
  | { readonly t: "del"; readonly id: YjsMarkIdTuple; readonly origin: YjsMarkIdTuple | null; readonly rightOrigin: YjsMarkIdTuple | null }
  | { readonly t: "text"; readonly id: YjsMarkIdTuple; readonly origin: YjsMarkIdTuple | null; readonly rightOrigin: YjsMarkIdTuple | null; readonly runs: readonly YjsSerializedTextRun[] }
  | { readonly t: "el"; readonly id: YjsMarkIdTuple; readonly origin: YjsMarkIdTuple | null; readonly rightOrigin: YjsMarkIdTuple | null; readonly name: string; readonly attrs: Record<string, unknown> | null; readonly attrMarkIds: Record<string, YjsMarkIdTuple> | null; readonly attrHistory: Record<string, readonly YjsSerializedAttrEntry[]>; readonly children: readonly YjsSerializedXmlNode[] };
type YjsDeletedChildTuple = readonly [number, number, number, number, YjsSerializedXmlNode];
type YjsRawListItem = {
  readonly right: YjsRawListItem | null; readonly left?: YjsRawListItem | null;
  readonly origin?: { readonly client: number; readonly clock: number } | null;
  readonly rightOrigin?: { readonly client: number; readonly clock: number } | null;
  readonly id: { readonly client: number; readonly clock: number };
  readonly length: number; readonly deleted: boolean; readonly countable: boolean;
  readonly content?: { readonly str?: string; readonly key?: string; readonly value?: unknown; readonly type?: unknown; readonly arr?: readonly unknown[] };
};

function collectTransactionRecoveryDeltas(
  docClientId: number, fragment: Y.XmlFragment,
  createdRange: readonly [number, number, number] | undefined,
  deletedIds: ReadonlyArray<readonly [number, number, number]>,
) {
  const createdEnd = createdRange ? createdRange[1] + createdRange[2] : 0;
  const isCreated = (id: { readonly client: number; readonly clock: number }) =>
    createdRange !== undefined && id.client === createdRange[0] && id.clock >= createdRange[1] && id.clock < createdEnd;
  const isDelInTx = (deleted: boolean, id: { readonly client: number; readonly clock: number }) =>
    deleted && deletedIds.some(([dc, dk, dl]) => dc === id.client && id.clock >= dk && id.clock < dk + dl);
  const wasLive = (item: { readonly id: { readonly client: number; readonly clock: number }; readonly deleted: boolean }) =>
    !isCreated(item.id) && (!item.deleted || isDelInTx(item.deleted, item.id));
  const toMark = (id?: { readonly client: number; readonly clock: number } | null): YjsMarkIdTuple | null => (id ? [id.client, id.clock] : null);

  const serializeDeletedSubtree = (node: Y.XmlElement | Y.XmlText, rootItem: YjsRawListItem) => {
    let maxLocalClock = rootItem.id.client === docClientId ? rootItem.id.clock : -1;
    const track = (id: { readonly client: number; readonly clock: number }, len = 1) => {
      if (id.client === docClientId) maxLocalClock = Math.max(maxLocalClock, id.clock + Math.max(1, len) - 1);
    };
    const build = (n: Y.XmlElement | Y.XmlText, nodeId: YjsMarkIdTuple, nodeOrigin: YjsMarkIdTuple | null, nodeRightOrigin: YjsMarkIdTuple | null): YjsSerializedXmlNode => {
      if (n instanceof Y.XmlText) {
        const runs: YjsSerializedTextRun[] = [];
        const attrs: Record<string, unknown> = {};
        const attrMarkIds: Record<string, YjsMarkIdTuple> = {};
        for (let cur = (n as unknown as { _start: YjsRawListItem | null })._start; cur; cur = cur.right) {
          if (isCreated(cur.id)) continue;
          const orig = toMark(cur.origin); const rOrig = toMark(cur.rightOrigin);
          if (wasLive(cur)) {
            if (!cur.countable && typeof cur.content?.key === "string") {
              track(cur.id, cur.length);
              if (cur.content.value === null) { delete attrs[cur.content.key]; delete attrMarkIds[cur.content.key]; }
              else { attrs[cur.content.key] = cur.content.value; attrMarkIds[cur.content.key] = [cur.id.client, cur.id.clock]; }
              runs.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig, [cur.content.key, cur.content.value]]);
            } else if (cur.countable && typeof cur.content?.str === "string" && cur.content.str.length > 0) {
              track(cur.id, cur.length);
              const hasKeys = Object.keys(attrs).length > 0;
              runs.push([cur.content.str, hasKeys ? { ...attrs } : null, cur.id.client, cur.id.clock, hasKeys ? { ...attrMarkIds } : null, null, orig, rOrig]);
            } else if (cur.length > 0) runs.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig]);
          } else if (cur.length > 0) runs.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig]);
        }
        return { t: "text", id: nodeId, origin: nodeOrigin, rightOrigin: nodeRightOrigin, runs };
      }
      const attrsObj: Record<string, unknown> = {}; const attrMarksObj: Record<string, YjsMarkIdTuple> = {};
      const attrHistoryObj: Record<string, YjsSerializedAttrEntry[]> = {};
      const rawMap = (n as unknown as { _map?: Map<string, YjsRawListItem> })._map;
      if (rawMap) {
        for (const [key, head] of rawMap.entries()) {
          const chain: YjsSerializedAttrEntry[] = [];
          let foundLive = false;
          for (let cur: YjsRawListItem | null = head; cur; cur = cur.left ?? null) {
            if (isCreated(cur.id)) continue;
            track(cur.id, 1);
            const live = wasLive(cur);
            const hasVal = live && Array.isArray(cur.content?.arr) && cur.content.arr.length > 0;
            const val = hasVal ? cur.content!.arr![cur.content!.arr!.length - 1] : null;
            if (hasVal && !foundLive) { attrsObj[key] = val; attrMarksObj[key] = [cur.id.client, cur.id.clock]; foundLive = true; }
            chain.push([cur.id.client, cur.id.clock, !live, val, toMark(cur.origin), toMark(cur.rightOrigin)]);
          }
          if (chain.length > 0) attrHistoryObj[key] = chain.reverse();
        }
      }
      const children: YjsSerializedXmlNode[] = [];
      for (let childCur = (n as unknown as { _start: YjsRawListItem | null })._start; childCur; childCur = childCur.right) {
        if (isCreated(childCur.id)) continue;
        const orig = toMark(childCur.origin); const rOrig = toMark(childCur.rightOrigin);
        if (childCur.countable && wasLive(childCur)) {
          const child = childCur.content?.type;
          if (child instanceof Y.XmlElement || child instanceof Y.XmlText) { track(childCur.id, 1); children.push(build(child, [childCur.id.client, childCur.id.clock], orig, rOrig)); }
        } else children.push({ t: "del", id: [childCur.id.client, childCur.id.clock], origin: orig, rightOrigin: rOrig });
      }
      const hasAttrs = Object.keys(attrsObj).length > 0;
      return { t: "el", id: nodeId, origin: nodeOrigin, rightOrigin: nodeRightOrigin, name: n.nodeName, attrs: hasAttrs ? attrsObj : null, attrMarkIds: hasAttrs ? attrMarksObj : null, attrHistory: attrHistoryObj, children };
    };
    return { spec: build(node, [rootItem.id.client, rootItem.id.clock], toMark(rootItem.origin), toMark(rootItem.rightOrigin)), maxLocalClock };
  };

  const textNodes: unknown[][] = [];
  const elementAttrs: unknown[] = [];
  const deletedChildren: YjsDeletedChildTuple[] = [];
  const stack: Array<Y.XmlFragment | Y.XmlElement | Y.XmlText> = [fragment];
  while (stack.length > 0) {
    const next = stack.pop()!;
    if (next instanceof Y.XmlText) {
      const items: unknown[] = [];
      for (let cur = (next as unknown as { _start: YjsRawListItem | null })._start; cur; cur = cur.right) {
        items.push({
          client: cur.id.client, clock: cur.id.clock, length: cur.length, deleted: cur.deleted, countable: cur.countable,
          hasFmtKey: typeof cur.content?.key === "string", fmtKey: cur.content?.key ?? "", fmtVal: cur.content?.value ?? null,
          str: typeof cur.content?.str === "string" ? cur.content.str : "",
        });
      }
      textNodes.push(items);
    } else {
      if (next instanceof Y.XmlElement) {
        const elRaw = next as unknown as { _item?: { readonly id: { readonly client: number; readonly clock: number }; readonly deleted: boolean } | null; _map?: Map<string, YjsRawListItem> };
        if (elRaw._item && !elRaw._item.deleted && elRaw._map) {
          const entries: unknown[] = [];
          for (const [key, head] of elRaw._map.entries()) {
            const afterPresent = !head.deleted && Array.isArray(head.content?.arr) && head.content.arr.length > 0;
            const afterVal = afterPresent ? head.content!.arr![head.content!.arr!.length - 1] : null;
            const history: unknown[] = [];
            for (let cur: YjsRawListItem | null = head; cur; cur = cur.left ?? null) {
              const hasVal = Array.isArray(cur.content?.arr) && cur.content.arr.length > 0;
              history.push({ client: cur.id.client, clock: cur.id.clock, deleted: cur.deleted, hasVal, val: hasVal ? cur.content!.arr![cur.content!.arr!.length - 1] : null });
            }
            entries.push({ key, afterPresent, afterVal, history });
          }
          elementAttrs.push({ client: elRaw._item.id.client, clock: elRaw._item.id.clock, entries });
        }
      }
      const liveChildren: Array<Y.XmlElement | Y.XmlText> = [];
      for (let c = (next as unknown as { _start: YjsRawListItem | null })._start; c; c = c.right) {
        if (!c.countable) continue;
        const child = c.content?.type;
        if (!(child instanceof Y.XmlElement || child instanceof Y.XmlText)) continue;
        if (!c.deleted) liveChildren.push(child);
        else if (!isCreated(c.id) && isDelInTx(c.deleted, c.id)) {
          const { spec, maxLocalClock } = serializeDeletedSubtree(child, c);
          if (maxLocalClock >= 0) deletedChildren.push([c.id.client, c.id.clock, docClientId, maxLocalClock, spec]);
        }
      }
      for (let i = liveChildren.length - 1; i >= 0; i -= 1) stack.push(liveChildren[i]!);
    }
  }
  const computed = JSON.parse(cbyComputeRecoveryDeltas(JSON.stringify({
    docClientId, createdRange: createdRange ?? [], deletedIds, textNodes, elementAttrs,
  }))) as { formatChanges: unknown[]; attrChanges: unknown[]; deletedTextSlices: unknown[] };
  return { ...computed, deletedChildren };
}

/** @testonly Historical single-block recovery log compatibility. */
export function recordYjsRecoveryOp(
  doc: Y.Doc, fragment: Y.XmlFragment, opId: string, fromOffset: number, toOffset: number, text: string, transaction?: Y.Transaction | null,
): boolean {
  if (!opId) return false;
  const activeTx = transaction ?? (doc as unknown as { _transaction?: Y.Transaction | null })._transaction ?? null;
  const deletedIds: Array<[number, number, number]> = [];
  let createdRange: [number, number, number] | undefined;
  let deltas: { formatChanges: unknown[]; attrChanges: unknown[]; deletedTextSlices: unknown[]; deletedChildren: YjsDeletedChildTuple[] } = {
    formatChanges: [], attrChanges: [], deletedTextSlices: [], deletedChildren: [],
  };
  if (activeTx) {
    activeTx.deleteSet?.clients?.forEach((items, client) => {
      for (const item of items) if (item.len > 0) deletedIds.push([client, item.clock, item.len]);
    });
    const startClock = activeTx.beforeState?.get(doc.clientID) ?? 0;
    const endClock = Y.decodeStateVector(Y.encodeStateVector(doc)).get(doc.clientID) ?? startClock;
    if (endClock > startClock) createdRange = [doc.clientID, startClock, endClock - startClock];
    deltas = collectTransactionRecoveryDeltas(doc.clientID, fragment, createdRange, deletedIds);
  }
  const extraDeltas = {
    ...(createdRange ? { createdRange } : {}),
    ...(deltas.formatChanges.length ? { formatChanges: deltas.formatChanges } : {}),
    ...(deltas.attrChanges.length ? { attrChanges: deltas.attrChanges } : {}),
    ...(deltas.deletedTextSlices.length ? { deletedTextSlices: deltas.deletedTextSlices } : {}),
    ...(deltas.deletedChildren.length ? { deletedChildren: deltas.deletedChildren } : {}),
  };
  if (!(text.length > 0 && toOffset > fromOffset)) {
    if (!createdRange && deltas.formatChanges.length === 0 && deltas.attrChanges.length === 0) return false;
    doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP).set(opId, { text: "", deletedIds, ...extraDeltas });
    return true;
  }
  const startLoc = locateXmlTextOffset(fragment, fromOffset, true);
  const endLoc = locateXmlTextOffset(fragment, toOffset, false);
  if (!startLoc || !endLoc) return false;
  doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP).set(opId, {
    startRel: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(startLoc.node, startLoc.index, 0))),
    endRel: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(endLoc.node, endLoc.index, -1))),
    text, deletedIds, ...extraDeltas,
  });
  return true;
}

/** @testonly Historical single-block recovery log compatibility. */
export function removeYjsRecoveryOp(doc: Y.Doc, opId: string): void {
  const map = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
  if (!map.has(opId)) return;
  doc.transact(() => map.set(opId, { revoked: true }), ySyncPluginKey);
}

export function decodeChannelBlockNotice(bytes: Uint8Array): ChannelBlockYjsNotice | null {
  try {
    const decoder = decoding.createDecoder(bytes);
    if (decoding.readVarUint(decoder) !== CHANNEL_BLOCK_YJS_MSG_NOTICE) return null;
    const parsed = JSON.parse(decoding.readVarString(decoder)) as { type?: unknown } | null;
    return parsed && typeof parsed === "object" && typeof parsed.type === "string" ? (parsed as ChannelBlockYjsNotice) : null;
  } catch { return null; }
}

export function channelBlockYjsSocketUrl(socketPath: string): string { return resolveHubWebSocketUrl(socketPath); }
export function createChannelBlockLocalUndoManager(fragment: Y.XmlFragment): Y.UndoManager {
  return createSharedYjsUndoManager(fragment, { captureTimeout: LOCAL_UNDO_CAPTURE_TIMEOUT_MS });
}

function defaultCreateSocket(url: string, protocol: string): WebSocket {
  const socket = new WebSocket(url, protocol);
  socket.binaryType = "arraybuffer";
  return socket;
}

const isSocketOpen = (socket: SocketTransport | null): socket is SocketTransport => Boolean(socket && socket.readyState === 1);
const toUint8Array = (data: unknown): Uint8Array | null =>
  data instanceof ArrayBuffer ? new Uint8Array(data) : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : null;

export class ChannelBlockYjsSession {
  readonly doc = new Y.Doc();
  readonly fragment = this.doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  readonly awareness = new awarenessProtocol.Awareness(this.doc);

  canEdit = false;
  synced = false;
  fallback = false;
  entityVersion = 0;

  private destroyed = false;
  private draining = false;
  private parked = false;
  private pendingFlushCount = 0;
  private pendingTombstoneResolvers: Array<{ readonly resolve: () => void; readonly reject: (error: Error) => void }> = [];
  private composingGate: (() => boolean) | null = null;
  private pendingLocalUpdates: Uint8Array[] = [];
  private readonly inboundDefer = createInboundSyncDeferBuffer();
  private bufferedEpochSyncFrames: Uint8Array[] = [];
  private deferredSyncReplyOnSettle = false;
  private deferredSyncServerStateVector: Uint8Array | null = null;
  private drainTimer: ReturnType<typeof setTimeout> | undefined;
  private hasSyncedOnce = false;
  private serverCrdtEpoch: string | null = null;
  private awaitingEpochCheck = false;
  private readonly heartbeatSockets = new WeakSet<SocketTransport>();
  private readonly listeners = new Set<(event: ChannelBlockYjsEvent) => void>();
  private readonly persistentListeners = new Set<(event: ChannelBlockYjsEvent) => void>();
  private readonly evictionListeners = new Set<() => void>();
  private readonly connection: ReconnectingSocket<SocketTransport>;

  constructor(private readonly input: ChannelBlockYjsSessionInput) {
    if (input.startParked) { this.parked = true; this.awareness.setLocalState(null); }
    else publishLocalAwarenessUser(this.awareness, input.user);
    this.doc.on("update", this.handleLocalDocUpdate);
    this.awareness.on("update", this.handleLocalAwarenessUpdate);
    this.connection = new ReconnectingSocket<SocketTransport>({
      open: () => this.openSocket(),
      onOpen: (socket) => {
        if (this.destroyed || this.draining || this.fallback) return;
        if (this.hasSyncedOnce) { this.awaitingEpochCheck = true; this.emit({ type: "status", connected: true }); return; }
        sendYjsInitialSync(socket, this.doc, this.awareness, this.parked);
        this.emit({ type: "status", connected: true });
      },
      onMessage: (_socket, event) => { const bytes = toUint8Array(event.data); if (bytes) this.receiveBinary(bytes); },
      onDown: () => {
        this.synced = false; this.awaitingEpochCheck = false; this.bufferedEpochSyncFrames = [];
        clearRemoteAwareness(this.awareness, this.doc, this);
        if (this.draining) this.closeNow(); else if (!this.destroyed) this.emit({ type: "status", connected: false });
      },
      onClose: (event) => {
        const d = JSON.parse(cbyPlanCloseDecision(this.destroyed, this.draining, event.code, PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE, this.hasSyncedOnce)) as { action: "stop" | "fallback" | "closed_evict" | "reconnect"; reason?: string };
        if (d.action === "fallback") { this.triggerFallback(d.reason!); return "stop"; }
        if (d.action === "closed_evict") { this.emit({ type: "closed", reason: d.reason as "deleted" | "forbidden" }); this.notifyEvicted(); return "stop"; }
        return d.action;
      },
      heartbeat: { intervalMs: YJS_SESSION_HEARTBEAT_INTERVAL_MS, timeoutMs: YJS_SESSION_HEARTBEAT_TIMEOUT_MS, ping: (s) => s.send(CHANNEL_BLOCK_YJS_HEARTBEAT_PING), supported: (s) => this.heartbeatSockets.has(s) },
      backoff: { baseMs: 500, maxMs: 15_000 },
    });
  }

  start(): void { if (!this.destroyed && !this.fallback) this.connection.start(); }
  on(listener: (event: ChannelBlockYjsEvent) => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  onPersistent(listener: (event: ChannelBlockYjsEvent) => void): () => void { this.persistentListeners.add(listener); return () => this.persistentListeners.delete(listener); }
  onEvict(listener: () => void): () => void { this.evictionListeners.add(listener); return () => this.evictionListeners.delete(listener); }
  get isParked(): boolean { return this.parked; }
  get hasPendingFlush(): boolean { return this.input.window?.hasPending() ?? (this.pendingFlushCount > 0); }
  canPark(): boolean { return !this.destroyed && !this.draining && !this.fallback; }

  park(): void {
    if (!this.canPark()) { this.closeNow(); return; }
    this.composingGate = null; this.inboundDefer.setGate(null);
    this.flushPendingLocalUpdates(); this.flushDeferredInbound();
    this.listeners.clear(); this.parked = true;
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
  }

  resume(user: ChannelBlockYjsUser): void { if (this.canPark()) { this.parked = false; publishLocalAwarenessUser(this.awareness, user); } }
  private isComposing(): boolean { return this.composingGate?.() ?? false; }
  private canTransmitSync(): boolean { return cbyCanTransmitSync(this.destroyed, this.draining, this.fallback, this.awaitingEpochCheck, this.isComposing()); }

  bindComposingGate(gate: (() => boolean) | null): void {
    if (this.destroyed || this.draining) return;
    this.composingGate = gate;
    if (this.canTransmitSync()) this.flushPendingLocalUpdates();
  }

  bindInboundDeferGate(gate: (() => boolean) | null): void {
    if (this.destroyed || this.draining) return;
    this.inboundDefer.setGate(gate);
    if (!gate || !gate()) this.flushDeferredInbound();
  }

  flushPendingIfReady(): void { if (!this.destroyed && !this.draining) { this.flushPendingLocalUpdates(); this.flushDeferredInbound(); } }
  flushDeferredInbound(): void {
    this.inboundDefer.drain({
      canApply: () => !this.destroyed && !this.draining && !this.fallback && !this.awaitingEpochCheck,
      applySyncFrame: (frame) => this.receiveBinary(frame),
      applyAwareness: (update) => awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this),
    });
  }

  setComposing(composing: boolean): void {
    if (this.destroyed || this.draining) return;
    if (composing) { this.composingGate = () => true; return; }
    this.composingGate = null; this.flushPendingLocalUpdates();
  }

  flush(payload: ChannelBlockYjsFlushPayload): boolean { return this.sendFlush(encodeChannelBlockFlush(payload)); }
  flushDocument(payload: ChannelDocumentYjsFlushPayload): boolean {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_FLUSH);
    encoding.writeVarString(encoder, JSON.stringify(payload));
    return this.sendFlush(encoding.toUint8Array(encoder));
  }

  private sendFlush(frame: Uint8Array): boolean {
    const socket = this.connection.current;
    if (!this.canTransmitSync() || !this.synced || !isSocketOpen(socket)) return false;
    this.flushPendingLocalUpdates();
    if (!this.input.window) this.pendingFlushCount += 1;
    socket.send(frame);
    return true;
  }

  flushDelete(reason: ChannelBlockYjsFlushPayload["reason"] = "blur") {
    const commandId = crypto.randomUUID();
    const expectedEntityVersion = Number.isSafeInteger(this.entityVersion) && this.entityVersion >= 1 ? this.entityVersion : undefined;
    if (!this.flush({ reason, commandId, ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}) })) return null;
    const settled = new Promise<void>((resolve, reject) => { this.pendingTombstoneResolvers.push({ resolve, reject }); });
    return { settled, commandId, ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}) };
  }

  private settlePendingTombstones(outcome: { readonly ok: true } | { readonly ok: false; readonly error: Error }): void {
    if (this.pendingTombstoneResolvers.length === 0) return;
    const waiters = this.pendingTombstoneResolvers;
    this.pendingTombstoneResolvers = [];
    for (const w of waiters) { if (outcome.ok) w.resolve(); else w.reject(outcome.error); }
  }

  destroy(options?: { readonly drainFlush?: boolean }): void {
    if (this.destroyed) return;
    if (options?.drainFlush && isSocketOpen(this.connection.current) && !this.fallback && this.synced) {
      if (this.draining) return;
      this.composingGate = null; this.flushPendingLocalUpdates();
      this.draining = true; this.pendingLocalUpdates = []; this.bufferedEpochSyncFrames = []; this.deferredSyncReplyOnSettle = false; this.deferredSyncServerStateVector = null;
      this.listeners.clear(); this.doc.off("update", this.handleLocalDocUpdate);
      awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
      this.awareness.off("update", this.handleLocalAwarenessUpdate);
      this.drainTimer = setTimeout(() => this.closeNow(), FLUSH_DRAIN_MS);
      (this.drainTimer as unknown as { unref?: () => void }).unref?.();
      return;
    }
    this.closeNow();
  }

  private readonly handleLocalDocUpdate = (update: Uint8Array, origin: unknown): void => {
    if (origin === this || this.destroyed || this.draining || this.fallback) return;
    if (!this.synced || !this.canTransmitSync() || !isSocketOpen(this.connection.current)) {
      this.pendingLocalUpdates.push(update);
      return;
    }
    this.sendBinary(encodePageSync((enc) => syncProtocol.writeUpdate(enc, update)));
  };

  private flushPendingLocalUpdates(): void {
    if (!this.synced || !this.canTransmitSync() || !isSocketOpen(this.connection.current)) return;
    if (this.deferredSyncReplyOnSettle) {
      const sv = this.deferredSyncServerStateVector;
      this.deferredSyncReplyOnSettle = false; this.deferredSyncServerStateVector = null; this.pendingLocalUpdates = [];
      const diff = sv ? Y.encodeStateAsUpdate(this.doc, sv) : Y.encodeStateAsUpdate(this.doc);
      if (diff.byteLength > 0) this.sendBinary(encodePageSync((enc) => syncProtocol.writeUpdate(enc, diff)));
      return;
    }
    const merged = drainMergedYjsUpdates(this.pendingLocalUpdates);
    if (merged) this.sendBinary(encodePageSync((enc) => syncProtocol.writeUpdate(enc, merged)));
  }

  private readonly handleLocalAwarenessUpdate = (changes: { added: number[]; updated: number[]; removed: number[] }, origin: unknown): void => {
    if (origin === this || this.destroyed) return;
    const changed = [...changes.added, ...changes.updated, ...changes.removed];
    if (changed.length > 0) this.sendBinary(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed)));
  };

  private emit(event: ChannelBlockYjsEvent): void {
    if (this.destroyed || this.draining) return;
    for (const l of this.listeners) l(event);
    for (const l of this.persistentListeners) l(event);
  }
  private sendBinary(bytes: Uint8Array): void { const s = this.connection.current; if (isSocketOpen(s)) s.send(bytes); }
  private notifyEvicted(): void {
    if (this.evictionListeners.size === 0) return;
    const ls = Array.from(this.evictionListeners); this.evictionListeners.clear();
    for (const l of ls) l();
  }
  private triggerFallback(reason: string): void {
    if (this.fallback || this.destroyed) return;
    this.fallback = true; this.synced = false; this.awaitingEpochCheck = false;
    this.pendingLocalUpdates = []; this.bufferedEpochSyncFrames = []; this.inboundDefer.clear();
    this.deferredSyncReplyOnSettle = false; this.deferredSyncServerStateVector = null;
    this.connection.stop(); this.emit({ type: "fallback", reason }); this.notifyEvicted();
  }

  private async openSocket(): Promise<SocketTransport> {
    const signal = AbortSignal.timeout(TICKET_TIMEOUT_MS);
    let ticket: ChannelBlockYjsTicketResponse | ChannelDocumentYjsTicketResponse;
    try {
      if (this.input.window) ticket = await this.input.window.ticket(signal);
      else if (this.input.requestTicket) ticket = await this.input.requestTicket({ channelId: this.input.channelId, blockId: this.input.blockId, token: this.input.token, signal });
      else throw new Error("missing_document");
    } catch (error: unknown) {
      if (!this.hasSyncedOnce) {
        const err = error as { status?: unknown; message?: unknown } | null;
        const st = err?.status;
        const reason = typeof err?.message === "string" ? err.message : "";
        this.triggerFallback(cbyFallbackReason(typeof st === "number", typeof st === "number" ? st : 0, reason));
      }
      throw error;
    }
    const v = JSON.parse(cbyPlanTicketValidation(JSON.stringify({
      destroyed: this.destroyed, draining: this.draining, protocol: ticket.protocol,
      expectedPrefix: this.input.window ? CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX : CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
      hasSyncedOnce: this.hasSyncedOnce, canEdit: ticket.canEdit, canAppend: "canAppend" in ticket && ticket.canAppend,
      hasEntityVersion: "entityVersion" in ticket, entityVersion: "entityVersion" in ticket ? ticket.entityVersion : 0,
      contentRevision: "contentRevision" in ticket ? ticket.contentRevision : 0,
      heartbeat: ticket.heartbeat ?? "", expectedHeartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
    }))) as { ok: boolean; error?: string; triggerFallback?: boolean; canEdit?: boolean; entityVersion?: number; supportsHeartbeat?: boolean };
    if (!v.ok) { if (v.triggerFallback) this.triggerFallback(v.error!); throw new Error(v.error!); }
    this.canEdit = Boolean(v.canEdit);
    this.entityVersion = v.entityVersion ?? 0;
    const socket = (this.input.createSocket ?? defaultCreateSocket)(channelBlockYjsSocketUrl(ticket.socketPath), ticket.protocol);
    if (v.supportsHeartbeat) this.heartbeatSockets.add(socket);
    return socket;
  }

  private receiveBinary(bytes: Uint8Array): void {
    if (this.destroyed) return;
    const decoder = decoding.createDecoder(bytes);
    const kind = decoding.readVarUint(decoder);
    if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
      if (this.draining || this.fallback) return;
      if (this.awaitingEpochCheck) { this.bufferedEpochSyncFrames.push(bytes.slice()); return; }
      if (this.inboundDefer.deferSyncFrameIfNeeded(decoder, bytes, this.synced)) return;
      let serverSvForDefer: Uint8Array | null = null;
      if (this.isComposing() && decoding.peekVarUint(decoder) === syncProtocol.messageYjsSyncStep1) {
        const peekDec = decoding.createDecoder(bytes);
        decoding.readVarUint(peekDec);
        decoding.readVarUint(peekDec);
        serverSvForDefer = decoding.readVarUint8Array(peekDec);
      }
      const { kind: syncKind, reply } = readPageSyncReply(decoder, this.doc, this);
      if (reply) {
        this.pendingLocalUpdates = [];
        if (this.isComposing()) {
          this.deferredSyncReplyOnSettle = true;
          this.deferredSyncServerStateVector = serverSvForDefer;
        } else this.sendBinary(reply);
      }
      if (syncKind === syncProtocol.messageYjsSyncStep2 && !this.synced) {
        this.synced = true; this.hasSyncedOnce = true; this.connection.markHealthy();
        this.flushPendingLocalUpdates();
        this.emit({ type: "synced" });
      }
      return;
    }
    if (kind === CHANNEL_BLOCK_YJS_MSG_AWARENESS) {
      if (this.draining) return;
      const update = decoding.readVarUint8Array(decoder);
      if (!this.inboundDefer.deferAwarenessIfNeeded(update, this.synced)) awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this);
      return;
    }
    if (kind !== CHANNEL_BLOCK_YJS_MSG_NOTICE) return;
    if (this.input.window) {
      let msg: ChannelDocumentYjsNotice;
      try { msg = JSON.parse(decoding.readVarString(decoder)); } catch { return; }
      if (!msg || typeof msg !== "object" || ("channelId" in msg && msg.channelId !== this.input.channelId)) return;
      if (msg.type === "session") { if (!this.acceptEpoch(msg.crdtEpoch)) return; this.canEdit = msg.canEdit || msg.canAppend; }
      this.input.window.receive(msg);
      if (msg.type === "closed" || (this.draining && !this.hasPendingFlush)) this.closeNow();
      return;
    }
    const notice = decodeChannelBlockNotice(bytes);
    if (!notice) return;
    const plan = JSON.parse(cbyPlanNoticeTransition(JSON.stringify({
      draining: this.draining, noticeType: notice.type, pendingFlushCount: this.pendingFlushCount, entityVersion: this.entityVersion,
      noticeEntityVersion: "entityVersion" in notice ? notice.entityVersion : this.entityVersion,
      noticeMessage: "message" in notice && typeof notice.message === "string" ? notice.message : "",
    }))) as { checkEpoch: boolean; updateCanEdit: boolean; nextEntityVersion: number; nextPendingFlushCount: number; settleTombstones: "none" | "ok" | "error"; tombstoneError: string; emitScope: "none" | "persistent" | "all"; stopAndEvict: boolean; closeNow: boolean };
    if (plan.checkEpoch && notice.type === "session" && !this.acceptEpoch(notice.crdtEpoch)) return;
    if (plan.updateCanEdit && notice.type === "session") this.canEdit = notice.canEdit;
    this.entityVersion = plan.nextEntityVersion;
    this.pendingFlushCount = plan.nextPendingFlushCount;
    if (plan.emitScope === "persistent") for (const l of this.persistentListeners) l(notice);
    if (plan.settleTombstones === "ok") this.settlePendingTombstones({ ok: true });
    else if (plan.settleTombstones === "error") this.settlePendingTombstones({ ok: false, error: new Error(plan.tombstoneError) });
    if (plan.stopAndEvict) { this.connection.stop(); this.notifyEvicted(); }
    if (plan.emitScope === "all") this.emit(notice);
    if (plan.closeNow) this.closeNow();
  }

  private acceptEpoch(epoch: string | undefined) {
    const check = checkCrdtReconnectEpoch({ hasSyncedOnce: this.hasSyncedOnce, currentEpoch: this.serverCrdtEpoch, serverEpoch: epoch });
    if (check.action === "reset_epoch") { this.awaitingEpochCheck = false; this.triggerFallback("crdt_epoch_reset"); return false; }
    this.serverCrdtEpoch = check.nextEpoch;
    if (this.awaitingEpochCheck) {
      this.awaitingEpochCheck = false;
      this.pendingLocalUpdates = [];
      const s = this.connection.current;
      if (isSocketOpen(s)) sendYjsInitialSync(s, this.doc, this.awareness, this.parked);
      for (const frame of this.bufferedEpochSyncFrames.splice(0)) this.receiveBinary(frame);
    }
    return true;
  }

  private closeNow(): void {
    if (this.destroyed) return;
    if (this.synced && this.canTransmitSync()) this.flushPendingLocalUpdates();
    this.destroyed = true; this.input.window?.onClosed();
    this.draining = false; this.parked = false; this.pendingFlushCount = 0;
    this.settlePendingTombstones({ ok: false, error: new Error("tombstone_unconfirmed") });
    this.composingGate = null; this.inboundDefer.setGate(null);
    this.pendingLocalUpdates = []; this.bufferedEpochSyncFrames = []; this.inboundDefer.clear();
    this.deferredSyncReplyOnSettle = false; this.deferredSyncServerStateVector = null;
    if (this.drainTimer !== undefined) { clearTimeout(this.drainTimer); this.drainTimer = undefined; }
    this.listeners.clear(); this.persistentListeners.clear(); this.notifyEvicted();
    this.doc.off("update", this.handleLocalDocUpdate);
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
    this.awareness.off("update", this.handleLocalAwarenessUpdate);
    this.connection.stop(); this.awareness.destroy(); this.doc.destroy();
  }
}
