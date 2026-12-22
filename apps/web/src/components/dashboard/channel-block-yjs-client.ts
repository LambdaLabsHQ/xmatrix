import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX,
  PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
  type ChannelDocumentYjsFlushPayload,
  type ChannelDocumentYjsNotice,
  type ChannelDocumentYjsTicketResponse,
  type ChannelBlockYjsFlushPayload,
  type ChannelBlockYjsNotice,
  type ChannelBlockYjsTicketResponse,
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
  YJS_SESSION_HEARTBEAT_INTERVAL_MS,
  YJS_SESSION_HEARTBEAT_TIMEOUT_MS,
  checkCrdtReconnectEpoch,
  clearRemoteAwareness,
  createInboundSyncDeferBuffer,
  drainMergedYjsUpdates,
  encodePageAwareness,
  encodePageSync,
  publishLocalAwarenessUser,
  readPageSyncReply,
  resolveHubWebSocketUrl,
  sendYjsInitialSync,
} from "@/lib/pages/page-sync-codec";

const TICKET_TIMEOUT_MS = 10_000;
const FLUSH_DRAIN_MS = 5_000;
const LOCAL_UNDO_CAPTURE_TIMEOUT_MS = 500;

export interface ChannelBlockYjsUser {
  readonly id?: string;
  readonly name: string;
  readonly color: string;
}

export type ChannelBlockYjsEvent =
  | (ChannelBlockYjsNotice & { readonly opId?: string })
  | { readonly type: "flush_confirmed"; readonly opId: string }
  | { readonly type: "closed"; readonly reason: "not_authenticated" | "scope_changed" | "section_readonly" | "not_found" }
  | { readonly type: "synced" }
  | { readonly type: "status"; readonly connected: boolean }
  | { readonly type: "fallback"; readonly reason: string };

export interface ChannelBlockYjsTicketRequest {
  readonly channelId: string;
  readonly blockId: string;
  readonly token: string;
  readonly signal: AbortSignal;
}

export interface ChannelBlockYjsSessionInput {
  readonly channelId: string;
  readonly blockId: string;
  readonly token: string;
  readonly user: ChannelBlockYjsUser;
  readonly startParked?: boolean;
  readonly window?: {
    ticket(signal: AbortSignal): Promise<ChannelDocumentYjsTicketResponse>;
    receive(notice: ChannelDocumentYjsNotice): void;
    hasPending(): boolean;
    onClosed(): void;
  };
  readonly requestTicket?: (input: ChannelBlockYjsTicketRequest) => Promise<ChannelBlockYjsTicketResponse>;
  readonly createSocket?: (url: string, protocol: string) => SocketTransport;
}

function encodeFlushJson(payload: unknown): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_FLUSH);
  encoding.writeVarString(encoder, JSON.stringify(payload));
  return encoding.toUint8Array(encoder);
}

/** Encodes a `CHANNEL_BLOCK_YJS_MSG_FLUSH` (3) binary command frame. */
export function encodeChannelBlockFlush(payload: ChannelBlockYjsFlushPayload): Uint8Array {
  return encodeFlushJson({
    ...(payload.reason ? { reason: payload.reason } : {}),
    ...(payload.invocationSelections !== undefined ? { invocationSelections: payload.invocationSelections } : {}),
    ...(payload.commandId ? { commandId: payload.commandId } : {}),
    ...(payload.expectedEntityVersion !== undefined ? { expectedEntityVersion: payload.expectedEntityVersion } : {}),
    ...(payload.recoveryOpIds !== undefined ? { recoveryOpIds: payload.recoveryOpIds } : {}),
  });
}

function locateXmlTextOffset(
  fragment: Y.XmlFragment,
  flatOffset: number,
  preferNextAtBoundary: boolean,
): { readonly node: Y.XmlText; readonly index: number } | null {
  const stack: Array<Y.XmlFragment | Y.XmlElement | Y.XmlText> = [];
  const pushChildren = (container: Y.XmlFragment | Y.XmlElement) => {
    for (let i = container.length - 1; i >= 0; i -= 1) {
      const child = container.get(i);
      if (child instanceof Y.XmlText || child instanceof Y.XmlElement) stack.push(child);
    }
  };
  pushChildren(fragment);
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
      pushChildren(next);
    }
  }
  return lastText ? { node: lastText, index: lastText.length } : null;
}

type YjsMarkIdTuple = readonly [number, number];
type YjsFormatChangeTuple = readonly [number, number, number, string, unknown, unknown, YjsMarkIdTuple | null];
type YjsElementAttrChangeTuple = readonly [number, number, string, boolean, unknown, boolean, unknown, YjsMarkIdTuple | null];
type YjsDeletedTextSliceTuple = readonly [number, number, number, string, Record<string, unknown> | null];
type YjsSerializedTextRun = readonly [
  string, Record<string, unknown> | null, number, number,
  Record<string, YjsMarkIdTuple> | null, number | null,
  YjsMarkIdTuple | null, YjsMarkIdTuple | null, (readonly [string, unknown])?,
];
type YjsSerializedAttrEntry = readonly [number, number, boolean, unknown, YjsMarkIdTuple | null, YjsMarkIdTuple | null];
type YjsSerializedXmlNode =
  | {
    readonly t: "del";
    readonly id: YjsMarkIdTuple;
    readonly origin: YjsMarkIdTuple | null;
    readonly rightOrigin: YjsMarkIdTuple | null
  }
  | {
    readonly t: "text";
    readonly id: YjsMarkIdTuple;
    readonly origin: YjsMarkIdTuple | null;
    readonly rightOrigin: YjsMarkIdTuple | null;
    readonly runs: readonly YjsSerializedTextRun[]
  }
  | {
    readonly t: "el";
    readonly id: YjsMarkIdTuple;
    readonly origin: YjsMarkIdTuple | null;
    readonly rightOrigin: YjsMarkIdTuple | null;
    readonly name: string;
    readonly attrs: Record<string, unknown> | null;
    readonly attrMarkIds: Record<string, YjsMarkIdTuple> | null;
    readonly attrHistory: Record<string, readonly YjsSerializedAttrEntry[]>;
    readonly children: readonly YjsSerializedXmlNode[];
  };
type YjsDeletedChildTuple = readonly [number, number, number, number, YjsSerializedXmlNode];

interface YjsRawListItem {
  readonly right: YjsRawListItem | null;
  readonly left?: YjsRawListItem | null;
  readonly origin?: { readonly client: number; readonly clock: number } | null;
  readonly rightOrigin?: { readonly client: number; readonly clock: number } | null;
  readonly id: { readonly client: number; readonly clock: number };
  readonly length: number;
  readonly deleted: boolean;
  readonly countable: boolean;
  readonly content?: {
    readonly str?: string;
    readonly key?: string;
    readonly value?: unknown;
    readonly type?: unknown;
    readonly arr?: readonly unknown[];
  };
}

const toMarkTuple = (id?: {
  readonly client: number;
  readonly clock: number
} | null): YjsMarkIdTuple | null =>
  id ? [id.client, id.clock] : null;

function applyFormatAttr(
  attrs: Record<string, unknown>,
  markIds: Record<string, YjsMarkIdTuple> | null,
  item: YjsRawListItem,
  key: string,
  val: unknown,
): void {
  if (val === null) {
    delete attrs[key];
    if (markIds) delete markIds[key];
  } else {
    attrs[key] = val;
    if (markIds) markIds[key] = [item.id.client, item.id.clock];
  }
}

function rawStart(node: Y.XmlFragment | Y.XmlElement | Y.XmlText): YjsRawListItem | null {
  return (node as unknown as { _start: YjsRawListItem | null })._start;
}

function rawMapOf(node: Y.XmlElement): Map<string, YjsRawListItem> | undefined {
  return (node as unknown as { _map?: Map<string, YjsRawListItem> })._map;
}

/** Computes exact formatting, attribute, and deleted text/subtree recovery deltas before Yjs GC. */
function collectTransactionRecoveryDeltas(
  docClientId: number,
  fragment: Y.XmlFragment,
  createdRange: readonly [number, number, number] | undefined,
  deletedIds: ReadonlyArray<readonly [number, number, number]>,
) {
  const formatChanges: YjsFormatChangeTuple[] = [];
  const attrChanges: YjsElementAttrChangeTuple[] = [];
  const deletedTextSlices: YjsDeletedTextSliceTuple[] = [];
  const deletedChildren: YjsDeletedChildTuple[] = [];
  const createdEnd = createdRange ? createdRange[1] + createdRange[2] : 0;
  const isItemCreated = (id: { readonly client: number; readonly clock: number }): boolean =>
    createdRange !== undefined && id.client === createdRange[0] && id.clock >= createdRange[1] && id.clock < createdEnd;
  const isItemDeletedInTx = (deleted: boolean, id: {
    readonly client: number;
    readonly clock: number
  }): boolean =>
    deleted && deletedIds.some(([dc, dk, dl]) => dc === id.client && id.clock >= dk && id.clock < dk + dl);
  const wasLiveBeforeTx = (item: { readonly id: { readonly client: number; readonly clock: number }; readonly deleted: boolean }): boolean =>
    !isItemCreated(item.id) && (!item.deleted || isItemDeletedInTx(item.deleted, item.id));

  const serializeDeletedSubtree = (node: Y.XmlElement | Y.XmlText, rootItem: YjsRawListItem) => {
    let maxLocalClock = rootItem.id.client === docClientId ? rootItem.id.clock : -1;
    const trackLocal = (id: { readonly client: number; readonly clock: number }, len = 1) => {
      if (id.client === docClientId) maxLocalClock = Math.max(maxLocalClock, id.clock + Math.max(1, len) - 1);
    };
    const build = (
      n: Y.XmlElement | Y.XmlText,
      nodeId: YjsMarkIdTuple,
      origin: YjsMarkIdTuple | null,
      rightOrigin: YjsMarkIdTuple | null,
    ): YjsSerializedXmlNode => {
      if (n instanceof Y.XmlText) {
        const runs: YjsSerializedTextRun[] = [];
        const attrs: Record<string, unknown> = {};
        const attrMarkIds: Record<string, YjsMarkIdTuple> = {};
        for (let cur = rawStart(n); cur; cur = cur.right) {
          if (isItemCreated(cur.id)) continue;
          const orig = toMarkTuple(cur.origin);
          const rOrig = toMarkTuple(cur.rightOrigin);
          if (wasLiveBeforeTx(cur)) {
            if (!cur.countable && typeof cur.content?.key === "string") {
              trackLocal(cur.id, cur.length);
              applyFormatAttr(attrs, attrMarkIds, cur, cur.content.key, cur.content.value);
              runs.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig, [cur.content.key, cur.content.value]]);
            } else if (cur.countable && typeof cur.content?.str === "string" && cur.content.str.length > 0) {
              trackLocal(cur.id, cur.length);
              const hasAttrs = Object.keys(attrs).length > 0;
              runs.push([cur.content.str, hasAttrs ? { ...attrs } : null, cur.id.client, cur.id.clock, hasAttrs ? { ...attrMarkIds } : null, null, orig, rOrig]);
            } else if (cur.length > 0) {
              runs.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig]);
            }
          } else if (cur.length > 0) {
            runs.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig]);
          }
        }
        return { t: "text", id: nodeId, origin, rightOrigin, runs };
      }
      const attrsObj: Record<string, unknown> = {};
      const attrMarksObj: Record<string, YjsMarkIdTuple> = {};
      const attrHistoryObj: Record<string, YjsSerializedAttrEntry[]> = {};
      for (const [key, head] of rawMapOf(n)?.entries() ?? []) {
        const chain: YjsSerializedAttrEntry[] = [];
        let foundLive = false;
        for (let cur: YjsRawListItem | null = head; cur; cur = cur.left ?? null) {
          if (isItemCreated(cur.id)) continue;
          trackLocal(cur.id, 1);
          const live = wasLiveBeforeTx(cur);
          const arr = cur.content?.arr;
          const hasVal = live && Array.isArray(arr) && arr.length > 0;
          const val = hasVal ? arr[arr.length - 1] : null;
          if (hasVal && !foundLive) {
            attrsObj[key] = val;
            attrMarksObj[key] = [cur.id.client, cur.id.clock];
            foundLive = true;
          }
          chain.push([cur.id.client, cur.id.clock, !live, val, toMarkTuple(cur.origin), toMarkTuple(cur.rightOrigin)]);
        }
        if (chain.length > 0) attrHistoryObj[key] = chain.reverse();
      }
      const children: YjsSerializedXmlNode[] = [];
      for (let childCur = rawStart(n); childCur; childCur = childCur.right) {
        if (isItemCreated(childCur.id)) continue;
        const orig = toMarkTuple(childCur.origin);
        const rOrig = toMarkTuple(childCur.rightOrigin);
        if (childCur.countable && wasLiveBeforeTx(childCur)) {
          const child = childCur.content?.type;
          if (child instanceof Y.XmlElement || child instanceof Y.XmlText) {
            trackLocal(childCur.id, 1);
            children.push(build(child, [childCur.id.client, childCur.id.clock], orig, rOrig));
          }
        } else {
          children.push({
            t: "del",
            id: [childCur.id.client, childCur.id.clock],
            origin: orig,
            rightOrigin: rOrig,
          });
        }
      }
      const hasAttrs = Object.keys(attrsObj).length > 0;
      return {
        t: "el",
        id: nodeId,
        origin,
        rightOrigin,
        name: n.nodeName,
        attrs: hasAttrs ? attrsObj : null,
        attrMarkIds: hasAttrs ? attrMarksObj : null,
        attrHistory: attrHistoryObj,
        children,
      };
    };
    return {
      spec: build(node, [rootItem.id.client, rootItem.id.clock], toMarkTuple(rootItem.origin), toMarkTuple(rootItem.rightOrigin)),
      maxLocalClock,
    };
  };

  const stack: Array<Y.XmlFragment | Y.XmlElement | Y.XmlText> = [fragment];
  while (stack.length > 0) {
    const next = stack.pop()!;
    if (next instanceof Y.XmlText) {
      const beforeAttrs: Record<string, unknown> = {};
      const beforeAttrMarkIds: Record<string, YjsMarkIdTuple> = {};
      const afterAttrs: Record<string, unknown> = {};
      for (let item = rawStart(next); item; item = item.right) {
        const isCreated = isItemCreated(item.id);
        const isDeleted = isItemDeletedInTx(item.deleted, item.id);
        if (!item.countable && typeof item.content?.key === "string") {
          const { key, value } = item.content;
          if (!isCreated && (!item.deleted || isDeleted)) applyFormatAttr(beforeAttrs, beforeAttrMarkIds, item, key, value);
          if (!item.deleted) applyFormatAttr(afterAttrs, null, item, key, value);
        } else if (item.countable && !isCreated && item.length > 0) {
          if (!item.deleted) {
            for (const key of new Set([...Object.keys(beforeAttrs), ...Object.keys(afterAttrs)])) {
              const bVal = key in beforeAttrs ? beforeAttrs[key] : null;
              const aVal = key in afterAttrs ? afterAttrs[key] : null;
              if (JSON.stringify(bVal) !== JSON.stringify(aVal)) {
                formatChanges.push([item.id.client, item.id.clock, item.length, key, aVal, bVal, beforeAttrMarkIds[key] ?? null]);
              }
            }
          } else if (isDeleted && item.id.client === docClientId && typeof item.content?.str === "string" && item.content.str.length > 0) {
            deletedTextSlices.push([
              item.id.client,
              item.id.clock,
              item.length,
              item.content.str,
              Object.keys(beforeAttrs).length > 0 ? { ...beforeAttrs } : null,
            ]);
          }
        }
      }
      continue;
    }

    if (next instanceof Y.XmlElement) {
      const elItem = (next as unknown as { _item?: {
        readonly id: { readonly client: number; readonly clock: number };
        readonly deleted: boolean
      } | null })._item;
      if (elItem && !elItem.deleted && !isItemCreated(elItem.id)) {
        for (const [key, head] of rawMapOf(next)?.entries() ?? []) {
          const afterArr = head.content?.arr;
          const afterPresent = !head.deleted && Array.isArray(afterArr) && afterArr.length > 0;
          const afterVal = afterPresent ? afterArr[afterArr.length - 1] : null;
          let beforePresent = false;
          let beforeVal: unknown = null;
          let beforeMarkId: YjsMarkIdTuple | null = null;
          for (let cur: YjsRawListItem | null = head; cur; cur = cur.left ?? null) {
            if (!wasLiveBeforeTx(cur)) continue;
            if (Array.isArray(cur.content?.arr) && cur.content.arr.length > 0) {
              beforePresent = true;
              beforeVal = cur.content.arr[cur.content.arr.length - 1];
              beforeMarkId = [cur.id.client, cur.id.clock];
            }
            break;
          }
          if (beforePresent !== afterPresent || JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
            attrChanges.push([elItem.id.client, elItem.id.clock, key, afterPresent, afterVal, beforePresent, beforeVal, beforeMarkId]);
          }
        }
      }
    }
    const liveChildren: Array<Y.XmlElement | Y.XmlText> = [];
    for (let childCur = rawStart(next); childCur; childCur = childCur.right) {
      const child = childCur.countable ? childCur.content?.type : undefined;
      if (!(child instanceof Y.XmlElement || child instanceof Y.XmlText)) continue;
      if (!childCur.deleted) {
        liveChildren.push(child);
      } else if (!isItemCreated(childCur.id) && isItemDeletedInTx(childCur.deleted, childCur.id)) {
        const { spec, maxLocalClock } = serializeDeletedSubtree(child, childCur);
        if (maxLocalClock >= 0) {
          deletedChildren.push([childCur.id.client, childCur.id.clock, docClientId, maxLocalClock, spec]);
        }
      }
    }
    for (let i = liveChildren.length - 1; i >= 0; i -= 1) stack.push(liveChildren[i]!);
  }
  return { formatChanges, attrChanges, deletedTextSlices, deletedChildren };
}

/** @testonly Historical single-block recovery log compatibility. */
export function recordYjsRecoveryOp(
  doc: Y.Doc,
  fragment: Y.XmlFragment,
  opId: string,
  fromOffset: number,
  toOffset: number,
  text: string,
  transaction?: Y.Transaction | null,
): boolean {
  if (!opId) return false;
  const activeTx = transaction ?? (doc as unknown as { _transaction?: Y.Transaction | null })._transaction ?? null;
  const deletedIds: Array<[number, number, number]> = [];
  let createdRange: [number, number, number] | undefined;
  let deltas: ReturnType<typeof collectTransactionRecoveryDeltas> = {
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
    ...(deltas.formatChanges.length > 0 ? { formatChanges: deltas.formatChanges } : {}),
    ...(deltas.attrChanges.length > 0 ? { attrChanges: deltas.attrChanges } : {}),
    ...(deltas.deletedTextSlices.length > 0 ? { deletedTextSlices: deltas.deletedTextSlices } : {}),
    ...(deltas.deletedChildren.length > 0 ? { deletedChildren: deltas.deletedChildren } : {}),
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
    text,
    deletedIds,
    ...extraDeltas,
  });
  return true;
}

/** @testonly Historical single-block recovery log compatibility. */
export function removeYjsRecoveryOp(doc: Y.Doc, opId: string): void {
  const map = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
  if (!map.has(opId)) return;
  doc.transact(() => map.set(opId, { revoked: true }), ySyncPluginKey);
}

/** Decodes a `CHANNEL_BLOCK_YJS_MSG_NOTICE` (2) binary frame, returning null for other/malformed frames. */
export function decodeChannelBlockNotice(bytes: Uint8Array): ChannelBlockYjsNotice | null {
  try {
    const decoder = decoding.createDecoder(bytes);
    if (decoding.readVarUint(decoder) !== CHANNEL_BLOCK_YJS_MSG_NOTICE) return null;
    const parsed = JSON.parse(decoding.readVarString(decoder)) as { type?: unknown } | null;
    return parsed && typeof parsed === "object" && typeof parsed.type === "string"
      ? (parsed as ChannelBlockYjsNotice)
      : null;
  } catch {
    return null;
  }
}

export function channelBlockYjsSocketUrl(socketPath: string): string {
  return resolveHubWebSocketUrl(socketPath);
}

export function createChannelBlockLocalUndoManager(fragment: Y.XmlFragment): Y.UndoManager {
  return createSharedYjsUndoManager(fragment, { captureTimeout: LOCAL_UNDO_CAPTURE_TIMEOUT_MS });
}

function defaultCreateSocket(url: string, protocol: string): WebSocket {
  const socket = new WebSocket(url, protocol);
  socket.binaryType = "arraybuffer";
  return socket;
}

function fallbackReasonOf(error: unknown): string {
  const status = typeof (error as { status?: unknown })?.status === "number"
    ? (error as { status: number }).status
    : null;
  if (status !== null) return `http_${status}`;
  return error instanceof Error && error.message ? error.message : "unavailable";
}

const isSocketOpen = (socket: SocketTransport | null): socket is SocketTransport => Boolean(socket && socket.readyState === 1);

function subscribeToSet<T>(set: Set<T>, listener: T): () => void {
  set.add(listener);
  return () => { set.delete(listener); };
}

function toUint8Array(data: unknown): Uint8Array | null {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : null;
}

/** Shared Yjs framing, IME deferral, reconnect epoch and drain lifetime. */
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
  private deferredSyncReplyOnSettle = false;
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
    if (input.startParked) {
      this.parked = true;
      this.awareness.setLocalState(null);
    } else {
      publishLocalAwarenessUser(this.awareness, input.user);
    }
    this.doc.on("update", this.handleLocalDocUpdate);
    this.awareness.on("update", this.handleLocalAwarenessUpdate);

    this.connection = new ReconnectingSocket<SocketTransport>({
      open: () => this.openSocket(),
      onOpen: (socket) => {
        if (this.destroyed || this.draining || this.fallback) return;
        if (this.hasSyncedOnce) {
          this.awaitingEpochCheck = true;
        } else {
          sendYjsInitialSync(socket, this.doc, this.awareness, this.parked);
        }
        this.emit({ type: "status", connected: true });
      },
      onMessage: (_socket, event) => {
        const bytes = toUint8Array(event.data);
        if (bytes) this.receiveBinary(bytes);
      },
      onDown: () => {
        this.synced = false;
        this.awaitingEpochCheck = false;
        clearRemoteAwareness(this.awareness, this.doc, this);
        if (this.draining) this.closeNow();
        else if (!this.destroyed) this.emit({ type: "status", connected: false });
      },
      onClose: (event) => {
        if (this.destroyed || this.draining) return "stop";
        if (event.code === PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE) {
          this.triggerFallback("crdt_epoch_reset");
          return "stop";
        }
        if (event.code === 4003 || event.code === 4004) {
          this.emit({ type: "closed", reason: event.code === 4004 ? "deleted" : "forbidden" });
          this.notifyEvicted();
          return "stop";
        }
        if (!this.hasSyncedOnce) {
          this.triggerFallback(`ws_closed_${event.code || 1006}`);
          return "stop";
        }
        return "reconnect";
      },
      heartbeat: {
        intervalMs: YJS_SESSION_HEARTBEAT_INTERVAL_MS,
        timeoutMs: YJS_SESSION_HEARTBEAT_TIMEOUT_MS,
        ping: (socket) => socket.send(CHANNEL_BLOCK_YJS_HEARTBEAT_PING),
        supported: (socket) => this.heartbeatSockets.has(socket),
      },
      backoff: { baseMs: 500, maxMs: 15_000 },
    });
  }

  start(): void {
    if (!this.destroyed && !this.fallback) this.connection.start();
  }

  on(listener: (event: ChannelBlockYjsEvent) => void): () => void {
    return subscribeToSet(this.listeners, listener);
  }

  onPersistent(listener: (event: ChannelBlockYjsEvent) => void): () => void {
    return subscribeToSet(this.persistentListeners, listener);
  }

  onEvict(listener: () => void): () => void {
    return subscribeToSet(this.evictionListeners, listener);
  }

  get isParked(): boolean {
    return this.parked;
  }

  get hasPendingFlush(): boolean {
    return this.input.window?.hasPending() ?? (this.pendingFlushCount > 0);
  }

  canPark(): boolean {
    return !this.destroyed && !this.draining && !this.fallback;
  }

  park(): void {
    if (!this.canPark()) {
      this.closeNow();
      return;
    }
    this.composingGate = null;
    this.inboundDefer.setGate(null);
    this.flushPendingLocalUpdates();
    this.flushDeferredInbound();
    this.listeners.clear();
    this.parked = true;
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
  }

  resume(user: ChannelBlockYjsUser): void {
    if (!this.canPark()) return;
    this.parked = false;
    publishLocalAwarenessUser(this.awareness, user);
  }

  private canTransmitSync(): boolean {
    return !this.destroyed && !this.draining && !this.fallback && !this.awaitingEpochCheck && !(this.composingGate?.() ?? false);
  }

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

  flushPendingIfReady(): void {
    if (this.destroyed || this.draining) return;
    this.flushPendingLocalUpdates();
    this.flushDeferredInbound();
  }

  flushDeferredInbound(): void {
    this.inboundDefer.drain({
      canApply: () => !this.destroyed && !this.draining && !this.fallback && !this.awaitingEpochCheck,
      applySyncFrame: (frame) => this.receiveBinary(frame),
      applyAwareness: (update) => awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this),
    });
  }

  setComposing(composing: boolean): void {
    this.bindComposingGate(composing ? () => true : null);
  }

  flush(payload: ChannelBlockYjsFlushPayload): boolean {
    return this.sendFlush(encodeChannelBlockFlush(payload));
  }

  flushDocument(payload: ChannelDocumentYjsFlushPayload): boolean {
    return this.sendFlush(encodeFlushJson(payload));
  }

  private sendFlush(frame: Uint8Array): boolean {
    if (!this.canTransmitSync() || !this.synced) return false;
    const socket = this.connection.current;
    if (!isSocketOpen(socket)) return false;
    this.flushPendingLocalUpdates();
    if (!this.input.window) this.pendingFlushCount += 1;
    socket.send(frame);
    return true;
  }

  flushDelete(reason: ChannelBlockYjsFlushPayload["reason"] = "blur"): {
    readonly settled: Promise<void>;
    readonly commandId: string;
    readonly expectedEntityVersion?: number;
  } | null {
    const commandId = crypto.randomUUID();
    const expectedEntityVersion =
      Number.isSafeInteger(this.entityVersion) && this.entityVersion >= 1 ? this.entityVersion : undefined;
    if (!this.flush({
      reason,
      commandId,
      ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
    })) {
      return null;
    }
    const settled = new Promise<void>((resolve, reject) => {
      this.pendingTombstoneResolvers.push({ resolve, reject });
    });
    return { settled, commandId, ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}) };
  }

  private settlePendingTombstones(outcome: { readonly ok: true } | { readonly ok: false; readonly error: Error }): void {
    if (this.pendingTombstoneResolvers.length === 0) return;
    const waiters = this.pendingTombstoneResolvers;
    this.pendingTombstoneResolvers = [];
    for (const waiter of waiters) {
      if (outcome.ok) waiter.resolve();
      else waiter.reject(outcome.error);
    }
  }

  private detachDocAndAwareness(): void {
    this.doc.off("update", this.handleLocalDocUpdate);
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
    this.awareness.off("update", this.handleLocalAwarenessUpdate);
  }

  destroy(options?: { readonly drainFlush?: boolean }): void {
    if (this.destroyed) return;
    if (options?.drainFlush && isSocketOpen(this.connection.current) && !this.fallback && this.synced) {
      if (this.draining) return;
      this.composingGate = null;
      this.flushPendingLocalUpdates();
      this.draining = true;
      this.pendingLocalUpdates = [];
      this.deferredSyncReplyOnSettle = false;
      this.listeners.clear();
      this.detachDocAndAwareness();
      this.drainTimer = setTimeout(() => this.closeNow(), FLUSH_DRAIN_MS);
      (this.drainTimer as unknown as { unref?: () => void }).unref?.();
      return;
    }
    this.closeNow();
  }

  private readonly handleLocalDocUpdate = (update: Uint8Array, origin: unknown): void => {
    if (origin === this || this.destroyed || this.draining || this.fallback) return;
    if (!this.canTransmitSync()) {
      this.pendingLocalUpdates.push(update);
      return;
    }
    this.sendBinary(encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, update)));
  };

  private flushPendingLocalUpdates(): void {
    if (!this.canTransmitSync()) return;
    const payload = this.deferredSyncReplyOnSettle
      ? ((this.deferredSyncReplyOnSettle = false), (this.pendingLocalUpdates = []), Y.encodeStateAsUpdate(this.doc))
      : drainMergedYjsUpdates(this.pendingLocalUpdates);
    if (payload) this.sendBinary(encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, payload)));
  }

  private readonly handleLocalAwarenessUpdate = (
    changes: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === this || this.destroyed) return;
    const changed = [...changes.added, ...changes.updated, ...changes.removed];
    if (changed.length > 0) {
      this.sendBinary(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed)));
    }
  };

  private emit(event: ChannelBlockYjsEvent): void {
    if (this.destroyed || this.draining) return;
    for (const listener of this.listeners) listener(event);
    for (const listener of this.persistentListeners) listener(event);
  }

  private sendBinary(bytes: Uint8Array): void {
    const socket = this.connection.current;
    if (isSocketOpen(socket)) socket.send(bytes);
  }

  private notifyEvicted(): void {
    if (this.evictionListeners.size === 0) return;
    const listeners = Array.from(this.evictionListeners);
    this.evictionListeners.clear();
    for (const listener of listeners) listener();
  }

  private triggerFallback(reason: string): void {
    if (this.fallback || this.destroyed) return;
    this.fallback = true;
    this.synced = false;
    this.awaitingEpochCheck = false;
    this.pendingLocalUpdates = [];
    this.inboundDefer.clear();
    this.deferredSyncReplyOnSettle = false;
    this.connection.stop();
    this.emit({ type: "fallback", reason });
    this.notifyEvicted();
  }

  private async openSocket(): Promise<SocketTransport> {
    const signal = AbortSignal.timeout(TICKET_TIMEOUT_MS);
    const failInitial = (reason: string): never => {
      if (!this.hasSyncedOnce) this.triggerFallback(reason);
      throw new Error(reason);
    };
    let ticket: ChannelBlockYjsTicketResponse | ChannelDocumentYjsTicketResponse;
    try {
      if (this.input.window) ticket = await this.input.window.ticket(signal);
      else if (this.input.requestTicket) {
        ticket = await this.input.requestTicket({
          channelId: this.input.channelId, blockId: this.input.blockId, token: this.input.token, signal,
        });
      } else throw new Error("missing_document");
    } catch (error: unknown) {
      if (!this.hasSyncedOnce) this.triggerFallback(fallbackReasonOf(error));
      throw error;
    }

    if (this.destroyed || this.draining) throw new Error("session_closed");
    const expectedPrefix = this.input.window ? CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX : CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX;
    if (!ticket.protocol.startsWith(expectedPrefix)) failInitial("unsupported_protocol");
    if (!ticket.canEdit && !("canAppend" in ticket && ticket.canAppend)) failInitial("read_only");

    this.canEdit = ticket.canEdit || ("canAppend" in ticket && ticket.canAppend);
    this.entityVersion = "entityVersion" in ticket ? ticket.entityVersion : ticket.contentRevision;

    const socket = (this.input.createSocket ?? defaultCreateSocket)(channelBlockYjsSocketUrl(ticket.socketPath), ticket.protocol);
    if (ticket.heartbeat === CHANNEL_BLOCK_YJS_HEARTBEAT_PING) this.heartbeatSockets.add(socket);
    return socket;
  }

  private receiveBinary(bytes: Uint8Array): void {
    if (this.destroyed) return;
    const decoder = decoding.createDecoder(bytes);
    const kind = decoding.readVarUint(decoder);

    if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
      if (this.draining || this.fallback || this.awaitingEpochCheck) return;
      if (this.inboundDefer.deferSyncFrameIfNeeded(decoder, bytes, this.synced)) return;
      const { kind: syncKind, reply } = readPageSyncReply(decoder, this.doc, this);
      if (reply) {
        if (this.composingGate?.()) this.deferredSyncReplyOnSettle = true;
        else this.sendBinary(reply);
      }
      if (syncKind === syncProtocol.messageYjsSyncStep2 && !this.synced) {
        this.synced = true;
        this.hasSyncedOnce = true;
        this.connection.markHealthy();
        this.emit({ type: "synced" });
      }
      return;
    }

    if (kind === CHANNEL_BLOCK_YJS_MSG_AWARENESS) {
      if (this.draining) return;
      const update = decoding.readVarUint8Array(decoder);
      if (!this.inboundDefer.deferAwarenessIfNeeded(update, this.synced)) {
        awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this);
      }
      return;
    }

    if (kind !== CHANNEL_BLOCK_YJS_MSG_NOTICE) return;

    if (this.input.window) {
      let message: ChannelDocumentYjsNotice;
      try { message = JSON.parse(decoding.readVarString(decoder)); } catch { return; }
      if (!message || typeof message !== "object" || ("channelId" in message && message.channelId !== this.input.channelId)) return;
      if (message.type === "session") {
        if (!this.acceptEpoch(message.crdtEpoch)) return;
        this.canEdit = message.canEdit || message.canAppend;
      }
      this.input.window.receive(message);
      if (message.type === "closed" || (this.draining && !this.hasPendingFlush)) this.closeNow();
      return;
    }

    const notice = decodeChannelBlockNotice(bytes);
    if (!notice) return;
    if (notice.type === "session" && !this.draining) {
      if (!this.acceptEpoch(notice.crdtEpoch)) return;
      this.canEdit = notice.canEdit;
      this.entityVersion = notice.entityVersion;
    } else if (notice.type === "committed" || (!this.draining && notice.type === "external_sync")) {
      this.entityVersion = notice.entityVersion;
      if (notice.type === "committed" && this.pendingFlushCount > 0) this.pendingFlushCount -= 1;
    } else if (notice.type === "error") {
      this.pendingFlushCount = 0;
      this.settlePendingTombstones({
        ok: false,
        error: new Error(notice.message || "Failed to delete block"),
      });
    } else if (notice.type === "closed") {
      this.pendingFlushCount = 0;
      this.settlePendingTombstones({ ok: true });
      if (!this.draining) {
        this.connection.stop();
        this.notifyEvicted();
      }
    } else if (this.draining) {
      return;
    }

    if (this.draining) {
      if (notice.type === "error" || notice.type === "committed") {
        for (const listener of this.persistentListeners) listener(notice);
      }
      this.closeNow();
      return;
    }
    this.emit(notice);
  }

  private acceptEpoch(epoch: string | undefined): boolean {
    const epochCheck = checkCrdtReconnectEpoch({
      hasSyncedOnce: this.hasSyncedOnce,
      currentEpoch: this.serverCrdtEpoch,
      serverEpoch: epoch,
    });
    if (epochCheck.action === "reset_epoch") {
      this.awaitingEpochCheck = false;
      this.triggerFallback("crdt_epoch_reset");
      return false;
    }
    this.serverCrdtEpoch = epochCheck.nextEpoch;
    if (this.awaitingEpochCheck) {
      this.awaitingEpochCheck = false;
      const socket = this.connection.current;
      if (isSocketOpen(socket)) {
        sendYjsInitialSync(socket, this.doc, this.awareness, this.parked);
        this.flushPendingLocalUpdates();
      }
    }
    return true;
  }

  private closeNow(): void {
    if (this.destroyed) return;
    if (this.synced && this.canTransmitSync()) this.flushPendingLocalUpdates();
    this.destroyed = true;
    this.input.window?.onClosed();
    this.draining = false;
    this.parked = false;
    this.pendingFlushCount = 0;
    this.settlePendingTombstones({ ok: false, error: new Error("tombstone_unconfirmed") });
    this.composingGate = null;
    this.inboundDefer.setGate(null);
    this.pendingLocalUpdates = [];
    this.inboundDefer.clear();
    this.deferredSyncReplyOnSettle = false;
    if (this.drainTimer !== undefined) {
      clearTimeout(this.drainTimer);
      this.drainTimer = undefined;
    }
    this.listeners.clear();
    this.persistentListeners.clear();
    this.notifyEvicted();
    this.detachDocAndAwareness();
    this.connection.stop();
    this.awareness.destroy();
    this.doc.destroy();
  }
}
