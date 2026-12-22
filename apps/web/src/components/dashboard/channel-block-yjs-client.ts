import { blockSessionCrdtReconnectAction } from "@xmatrix/core-mbt";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  DEFAULT_HUB_URL,
  CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX,
  type ChannelDocumentYjsFlushPayload,
  type ChannelDocumentYjsNotice,
  type ChannelDocumentYjsTicketResponse,
  normalizeHubUrl,
  type ChannelBlockYjsFlushPayload,
  type ChannelBlockYjsNotice,
  type ChannelBlockYjsTicketResponse,
} from "@xmatrix/protocol";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import {
  defaultDeleteFilter,
  defaultProtectedNodes,
  ySyncPluginKey,
} from "y-prosemirror";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { ReconnectingSocket, type SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import { createInboundSyncDeferBuffer, encodePageAwareness, encodePageSync, readPageSyncReply } from "@/lib/pages/page-sync-codec";

const TICKET_TIMEOUT_MS = 10_000;
const HEARTBEAT_INTERVAL_MS = 25_000;
const HEARTBEAT_TIMEOUT_MS = 10_000;
const FLUSH_DRAIN_MS = 5_000;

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
  /** When true, connects and syncs Y.Doc silently without publishing local awareness until `resume(user)` is called. */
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

/** Encodes a `CHANNEL_BLOCK_YJS_MSG_FLUSH` (3) binary command frame. */
export function encodeChannelBlockFlush(payload: ChannelBlockYjsFlushPayload): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_FLUSH);
  encoding.writeVarString(
    encoder,
    JSON.stringify({
      ...(payload.reason ? { reason: payload.reason } : {}),
      ...(payload.invocationSelections !== undefined
        ? { invocationSelections: payload.invocationSelections }
        : {}),
      ...(payload.commandId ? { commandId: payload.commandId } : {}),
      ...(payload.expectedEntityVersion !== undefined
        ? { expectedEntityVersion: payload.expectedEntityVersion }
        : {}),
      ...(payload.recoveryOpIds !== undefined
        ? { recoveryOpIds: payload.recoveryOpIds }
        : {}),
    }),
  );
  return encoding.toUint8Array(encoder);
}

function locateXmlTextOffset(
  fragment: Y.XmlFragment,
  flatOffset: number,
  preferNextAtBoundary: boolean,
): { readonly node: Y.XmlText; readonly index: number } | null {
  const stack: Array<Y.XmlFragment | Y.XmlElement | Y.XmlText> = [];
  for (let i = fragment.length - 1; i >= 0; i -= 1) {
    const child = fragment.get(i);
    if (child instanceof Y.XmlText || child instanceof Y.XmlElement) stack.push(child);
  }
  let cursor = 0;
  let lastText: Y.XmlText | null = null;
  while (stack.length > 0) {
    const next = stack.pop()!;
    if (next instanceof Y.XmlText) {
      lastText = next;
      const len = next.length;
      // ProseMirror's flat text offset (`doc.textContent`) concatenates text nodes with NO extra
      // separator between paragraphs (#123-1), so advance `cursor` by exact `len` (never `len + 1`).
      const inRange = preferNextAtBoundary
        ? flatOffset < cursor + len
        : flatOffset <= cursor + len;
      if (inRange) {
        return { node: next, index: Math.max(0, flatOffset - cursor) };
      }
      cursor += len;
    } else if (next instanceof Y.XmlElement) {
      for (let i = next.length - 1; i >= 0; i -= 1) {
        const child = next.get(i);
        if (child instanceof Y.XmlText || child instanceof Y.XmlElement) stack.push(child);
      }
    }
  }
  return lastText ? { node: lastText, index: lastText.length } : null;
}

type YjsMarkIdTuple = readonly [number, number];
type YjsFormatChangeTuple = readonly [
  number,
  number,
  number,
  string,
  unknown,
  unknown,
  YjsMarkIdTuple | null,
];
type YjsElementAttrChangeTuple = readonly [
  number,
  number,
  string,
  boolean,
  unknown,
  boolean,
  unknown,
  YjsMarkIdTuple | null,
];
type YjsDeletedTextSliceTuple = readonly [
  number,
  number,
  number,
  string,
  Record<string, unknown> | null,
];
type YjsSerializedTextRun = readonly [
  string,
  Record<string, unknown> | null,
  number,
  number,
  Record<string, YjsMarkIdTuple> | null,
  number | null,
  YjsMarkIdTuple | null,
  YjsMarkIdTuple | null,
  (readonly [string, unknown])?,
];
type YjsSerializedAttrEntry = readonly [
  number,
  number,
  boolean,
  unknown,
  YjsMarkIdTuple | null,
  YjsMarkIdTuple | null,
];
type YjsSerializedXmlNode =
  | {
      readonly t: "del";
      readonly id: YjsMarkIdTuple;
      readonly origin: YjsMarkIdTuple | null;
      readonly rightOrigin: YjsMarkIdTuple | null;
    }
  | {
      readonly t: "text";
      readonly id: YjsMarkIdTuple;
      readonly origin: YjsMarkIdTuple | null;
      readonly rightOrigin: YjsMarkIdTuple | null;
      readonly runs: readonly YjsSerializedTextRun[];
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
type YjsDeletedChildTuple = readonly [
  number,
  number,
  number,
  number,
  YjsSerializedXmlNode,
];

type YjsRawListItem = {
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
};

/**
 * Computes exact per-character formatting deltas (`formatChanges`), per-`Y.XmlElement`
 * attribute deltas (`attrChanges`), same-client deleted text slices (`deletedTextSlices`),
 * AND same-client deleted structural subtrees (`deletedChildren`) produced by the active
 * Yjs transaction BEFORE Yjs garbage-collects deleted items at transaction end (#173..#179).
 */
function collectTransactionRecoveryDeltas(
  docClientId: number,
  fragment: Y.XmlFragment,
  createdRange: readonly [number, number, number] | undefined,
  deletedIds: ReadonlyArray<readonly [number, number, number]>,
): {
  readonly formatChanges: YjsFormatChangeTuple[];
  readonly attrChanges: YjsElementAttrChangeTuple[];
  readonly deletedTextSlices: YjsDeletedTextSliceTuple[];
  readonly deletedChildren: YjsDeletedChildTuple[];
} {
  const formatChanges: YjsFormatChangeTuple[] = [];
  const attrChanges: YjsElementAttrChangeTuple[] = [];
  const deletedTextSlices: YjsDeletedTextSliceTuple[] = [];
  const deletedChildren: YjsDeletedChildTuple[] = [];
  const stack: Array<Y.XmlFragment | Y.XmlElement | Y.XmlText> = [fragment];
  const createdEnd = createdRange ? createdRange[1] + createdRange[2] : 0;
  const isItemCreated = (id: { readonly client: number; readonly clock: number }): boolean =>
    createdRange !== undefined
    && id.client === createdRange[0]
    && id.clock >= createdRange[1]
    && id.clock < createdEnd;
  const isItemDeletedInTx = (
    deleted: boolean,
    id: { readonly client: number; readonly clock: number },
  ): boolean =>
    deleted
    && deletedIds.some(([dc, dk, dl]) => dc === id.client && id.clock >= dk && id.clock < dk + dl);
  const wasLiveBeforeTx = (item: { readonly id: { readonly client: number; readonly clock: number }; readonly deleted: boolean }): boolean =>
    !isItemCreated(item.id) && (!item.deleted || isItemDeletedInTx(item.deleted, item.id));

  const serializeDeletedSubtree = (
    node: Y.XmlElement | Y.XmlText,
    rootItem: YjsRawListItem,
  ): { readonly spec: YjsSerializedXmlNode; readonly maxLocalClock: number } => {
    const toMarkTuple = (id?: { readonly client: number; readonly clock: number } | null): YjsMarkIdTuple | null =>
      id ? [id.client, id.clock] : null;
    let maxLocalClock = rootItem.id.client === docClientId ? rootItem.id.clock : -1;
    const trackLocal = (id: { readonly client: number; readonly clock: number }, len = 1): void => {
      if (id.client === docClientId) {
        const end = id.clock + Math.max(1, len) - 1;
        if (end > maxLocalClock) maxLocalClock = end;
      }
    };
    const build = (
      n: Y.XmlElement | Y.XmlText,
      nodeId: YjsMarkIdTuple,
      nodeOrigin: YjsMarkIdTuple | null,
      nodeRightOrigin: YjsMarkIdTuple | null,
    ): YjsSerializedXmlNode => {
      if (n instanceof Y.XmlText) {
        const runs: YjsSerializedTextRun[] = [];
        const attrs: Record<string, unknown> = {};
        const attrMarkIds: Record<string, YjsMarkIdTuple> = {};
        let cur = (n as unknown as { _start: YjsRawListItem | null })._start;
        while (cur) {
          if (!isItemCreated(cur.id)) {
            const orig = toMarkTuple(cur.origin);
            const rOrig = toMarkTuple(cur.rightOrigin);
            if (wasLiveBeforeTx(cur)) {
              if (!cur.countable && typeof cur.content?.key === "string") {
                trackLocal(cur.id, cur.length);
                if (cur.content.value === null) {
                  delete attrs[cur.content.key];
                  delete attrMarkIds[cur.content.key];
                } else {
                  attrs[cur.content.key] = cur.content.value;
                  attrMarkIds[cur.content.key] = [cur.id.client, cur.id.clock];
                }
                runs.push([
                  "",
                  null,
                  cur.id.client,
                  cur.id.clock,
                  null,
                  cur.length,
                  orig,
                  rOrig,
                  [cur.content.key, cur.content.value],
                ]);
              } else if (cur.countable && typeof cur.content?.str === "string" && cur.content.str.length > 0) {
                trackLocal(cur.id, cur.length);
                const keys = Object.keys(attrs);
                runs.push([
                  cur.content.str,
                  keys.length > 0 ? { ...attrs } : null,
                  cur.id.client,
                  cur.id.clock,
                  keys.length > 0 ? { ...attrMarkIds } : null,
                  null,
                  orig,
                  rOrig,
                ]);
              } else if (cur.length > 0) {
                runs.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig]);
              }
            } else if (cur.length > 0) {
              // Preserve pre-tx-2 deleted/GC'd anchor items with exact Yjs origin/rightOrigin (#185, #187)!
              runs.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig]);
            }
          }
          cur = cur.right;
        }
        return { t: "text", id: nodeId, origin: nodeOrigin, rightOrigin: nodeRightOrigin, runs };
      }
      const attrsObj: Record<string, unknown> = {};
      const attrMarksObj: Record<string, YjsMarkIdTuple> = {};
      const attrHistoryObj: Record<string, YjsSerializedAttrEntry[]> = {};
      const rawMap = (n as unknown as { _map?: Map<string, YjsRawListItem> })._map;
      if (rawMap) {
        for (const [key, head] of rawMap.entries()) {
          const chain: YjsSerializedAttrEntry[] = [];
          let foundLive = false;
          let cur: YjsRawListItem | null = head;
          while (cur) {
            if (!isItemCreated(cur.id)) {
              trackLocal(cur.id, 1);
              const live = wasLiveBeforeTx(cur);
              const hasVal = live && Array.isArray(cur.content?.arr) && cur.content.arr.length > 0;
              const val = hasVal ? cur.content!.arr![cur.content!.arr!.length - 1] : null;
              if (hasVal && !foundLive) {
                attrsObj[key] = val;
                attrMarksObj[key] = [cur.id.client, cur.id.clock];
                foundLive = true;
              }
              chain.push([
                cur.id.client,
                cur.id.clock,
                !live,
                val,
                toMarkTuple(cur.origin),
                toMarkTuple(cur.rightOrigin),
              ]);
            }
            cur = cur.left ?? null;
          }
          if (chain.length > 0) {
            chain.reverse();
            attrHistoryObj[key] = chain;
          }
        }
      }
      const children: YjsSerializedXmlNode[] = [];
      let childCur = (n as unknown as { _start: YjsRawListItem | null })._start;
      while (childCur) {
        if (!isItemCreated(childCur.id)) {
          const orig = toMarkTuple(childCur.origin);
          const rOrig = toMarkTuple(childCur.rightOrigin);
          if (childCur.countable && wasLiveBeforeTx(childCur)) {
            const child = childCur.content?.type;
            if (child instanceof Y.XmlElement || child instanceof Y.XmlText) {
              trackLocal(childCur.id, 1);
              children.push(build(child, [childCur.id.client, childCur.id.clock], orig, rOrig));
            }
          } else {
            children.push({ t: "del", id: [childCur.id.client, childCur.id.clock], origin: orig, rightOrigin: rOrig });
          }
        }
        childCur = childCur.right;
      }
      const hasAttrs = Object.keys(attrsObj).length > 0;
      return {
        t: "el",
        id: nodeId,
        origin: nodeOrigin,
        rightOrigin: nodeRightOrigin,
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

  while (stack.length > 0) {
    const next = stack.pop()!;
    if (next instanceof Y.XmlText) {
      const beforeAttrs: Record<string, unknown> = {};
      const beforeAttrMarkIds: Record<string, YjsMarkIdTuple> = {};
      const afterAttrs: Record<string, unknown> = {};
      let cur = (next as unknown as { _start: YjsRawListItem | null })._start;
      while (cur) {
        const item = cur;
        const isCreated = isItemCreated(item.id);
        const isDeletedInTx = isItemDeletedInTx(item.deleted, item.id);
        if (!item.countable && typeof item.content?.key === "string") {
          const key = item.content.key;
          const val = item.content.value;
          if (!isCreated && (!item.deleted || isDeletedInTx)) {
            if (val === null) {
              delete beforeAttrs[key];
              delete beforeAttrMarkIds[key];
            } else {
              beforeAttrs[key] = val;
              beforeAttrMarkIds[key] = [item.id.client, item.id.clock];
            }
          }
          if (!item.deleted) {
            if (val === null) delete afterAttrs[key];
            else afterAttrs[key] = val;
          }
        } else if (item.countable && !isCreated && item.length > 0) {
          if (!item.deleted) {
            const keys = new Set<string>([...Object.keys(beforeAttrs), ...Object.keys(afterAttrs)]);
            for (const key of keys) {
              const bVal = key in beforeAttrs ? beforeAttrs[key] : null;
              const aVal = key in afterAttrs ? afterAttrs[key] : null;
              if (JSON.stringify(bVal) !== JSON.stringify(aVal)) {
                formatChanges.push([
                  item.id.client,
                  item.id.clock,
                  item.length,
                  key,
                  aVal,
                  bVal,
                  beforeAttrMarkIds[key] ?? null,
                ]);
              }
            }
          } else if (isDeletedInTx && item.id.client === docClientId && typeof item.content?.str === "string" && item.content.str.length > 0) {
            const attrKeys = Object.keys(beforeAttrs);
            deletedTextSlices.push([
              item.id.client,
              item.id.clock,
              item.length,
              item.content.str,
              attrKeys.length > 0 ? { ...beforeAttrs } : null,
            ]);
          }
        }
        cur = item.right;
      }
    } else {
      if (next instanceof Y.XmlElement) {
        const elRaw = next as unknown as {
          _item?: { readonly id: { readonly client: number; readonly clock: number }; readonly deleted: boolean } | null;
          _map?: Map<string, YjsRawListItem>;
        };
        const elItem = elRaw._item;
        if (elItem && !elItem.deleted && !isItemCreated(elItem.id) && elRaw._map) {
          for (const [key, head] of elRaw._map.entries()) {
            const afterPresent = !head.deleted && Array.isArray(head.content?.arr) && head.content.arr.length > 0;
            const afterVal = afterPresent ? head.content!.arr![head.content!.arr!.length - 1] : null;
            let beforePresent = false;
            let beforeVal: unknown = null;
            let beforeMarkId: YjsMarkIdTuple | null = null;
            let cur: YjsRawListItem | null = head;
            while (cur) {
              if (wasLiveBeforeTx(cur)) {
                if (Array.isArray(cur.content?.arr) && cur.content.arr.length > 0) {
                  beforePresent = true;
                  beforeVal = cur.content.arr[cur.content.arr.length - 1];
                  beforeMarkId = [cur.id.client, cur.id.clock];
                }
                break;
              }
              cur = cur.left ?? null;
            }
            if (beforePresent !== afterPresent || JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
              attrChanges.push([
                elItem.id.client,
                elItem.id.clock,
                key,
                afterPresent,
                afterVal,
                beforePresent,
                beforeVal,
                beforeMarkId,
              ]);
            }
          }
        }
      }
      // Walk container `_start` so we capture BOTH live children (for recursive inspection) AND
      // children deleted in THIS transaction (e.g. a paragraph created in an earlier tx of the
      // same merged frame that was wiped out by a whole-doc replacement, #179)!
      const liveChildrenToVisit: Array<Y.XmlElement | Y.XmlText> = [];
      let childCur = (next as unknown as { _start: YjsRawListItem | null })._start;
      while (childCur) {
        if (childCur.countable) {
          const child = childCur.content?.type;
          if (child instanceof Y.XmlElement || child instanceof Y.XmlText) {
            if (!childCur.deleted) {
              liveChildrenToVisit.push(child);
            } else if (!isItemCreated(childCur.id) && isItemDeletedInTx(childCur.deleted, childCur.id)) {
              const { spec, maxLocalClock } = serializeDeletedSubtree(child, childCur);
              if (maxLocalClock >= 0) {
                deletedChildren.push([childCur.id.client, childCur.id.clock, docClientId, maxLocalClock, spec]);
              }
            }
          }
        }
        childCur = childCur.right;
      }
      for (let i = liveChildrenToVisit.length - 1; i >= 0; i -= 1) {
        stack.push(liveChildrenToVisit[i]!);
      }
    }
  }
  return { formatChanges, attrChanges, deletedTextSlices, deletedChildren };
}

/**
 * Records a recovery operation's exact `Y.RelativePosition` anchor bounds,
 * inserted text, exact deleted CRDT item ranges (`tr.deleteSet`), per-character
 * format deltas (`formatChanges`), `Y.XmlElement` attribute deltas (`attrChanges`),
 * and local deleted text/subtree snapshots inside the SAME `Y.Doc`
 * (`Y.Map("xmatrix_recovery_ops")`). Call inside the same `doc.transact((tr) => ...)`
 * as the edit so all changes and `recoveryOpId` travel atomically in ONE single
 * Yjs `SYNC` frame (#118-1, #152, #173, #175, #177, #179)!
 */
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
  let formatChanges: YjsFormatChangeTuple[] = [];
  let attrChanges: YjsElementAttrChangeTuple[] = [];
  let deletedTextSlices: YjsDeletedTextSliceTuple[] = [];
  let deletedChildren: YjsDeletedChildTuple[] = [];
  if (activeTx) {
    if (activeTx.deleteSet?.clients) {
      activeTx.deleteSet.clients.forEach((items, client) => {
        for (const item of items) {
          if (item.len > 0) deletedIds.push([client, item.clock, item.len]);
        }
      });
    }
    const startClock = activeTx.beforeState?.get(doc.clientID) ?? 0;
    const endClock = Y.decodeStateVector(Y.encodeStateVector(doc)).get(doc.clientID) ?? startClock;
    if (endClock > startClock) {
      createdRange = [doc.clientID, startClock, endClock - startClock];
    }
    const deltas = collectTransactionRecoveryDeltas(doc.clientID, fragment, createdRange, deletedIds);
    formatChanges = deltas.formatChanges;
    attrChanges = deltas.attrChanges;
    deletedTextSlices = deltas.deletedTextSlices;
    deletedChildren = deltas.deletedChildren;
  }
  const extraDeltas = {
    ...(createdRange ? { createdRange } : {}),
    ...(formatChanges.length > 0 ? { formatChanges } : {}),
    ...(attrChanges.length > 0 ? { attrChanges } : {}),
    ...(deletedTextSlices.length > 0 ? { deletedTextSlices } : {}),
    ...(deletedChildren.length > 0 ? { deletedChildren } : {}),
  };
  const hasTextSpan = text.length > 0 && toOffset > fromOffset;
  if (!hasTextSpan) {
    // Structural-only, pure format-removal, or element-attribute-only recovery (#163, #173, #175):
    if (!createdRange && formatChanges.length === 0 && attrChanges.length === 0) return false;
    doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP).set(opId, {
      text: "",
      deletedIds,
      ...extraDeltas,
    });
    return true;
  }
  const startLoc = locateXmlTextOffset(fragment, fromOffset, true);
  const endLoc = locateXmlTextOffset(fragment, toOffset, false);
  if (!startLoc || !endLoc) return false;
  const startRel = Y.encodeRelativePosition(
    Y.createRelativePositionFromTypeIndex(startLoc.node, startLoc.index, 0),
  );
  const endRel = Y.encodeRelativePosition(
    Y.createRelativePositionFromTypeIndex(endLoc.node, endLoc.index, -1),
  );
  doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP).set(opId, {
    startRel: Array.from(startRel),
    endRel: Array.from(endRel),
    text,
    deletedIds,
    ...extraDeltas,
  });
  return true;
}

/** Marks a revoked/undone recovery operation with a durable CRDT tombstone in `Y.Doc` so neither Yjs nor a late FLUSH can resurrect it (#127-1). */
/** @testonly Historical single-block recovery log compatibility. */
export function removeYjsRecoveryOp(doc: Y.Doc, opId: string): void {
  const map = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
  if (!map.has(opId)) return;
  doc.transact(() => {
    map.set(opId, { revoked: true });
  }, ySyncPluginKey);
}

/** Decodes a `CHANNEL_BLOCK_YJS_MSG_NOTICE` (2) binary frame, returning null for other/malformed frames. */
export function decodeChannelBlockNotice(bytes: Uint8Array): ChannelBlockYjsNotice | null {
  try {
    const decoder = decoding.createDecoder(bytes);
    if (decoding.readVarUint(decoder) !== CHANNEL_BLOCK_YJS_MSG_NOTICE) return null;
    const parsed = JSON.parse(decoding.readVarString(decoder)) as { type?: unknown } | null;
    if (!parsed || typeof parsed !== "object" || typeof parsed.type !== "string") return null;
    return parsed as ChannelBlockYjsNotice;
  } catch {
    return null;
  }
}

/** Resolves a Hub-relative WebSocket path against the configured Hub origin. */
export function channelBlockYjsSocketUrl(socketPath: string): string {
  const target = new URL(socketPath, normalizeHubUrl(process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL));
  target.protocol = target.protocol === "https:" ? "wss:" : "ws:";
  return target.toString();
}

/**
 * Per-user local `Y.UndoManager` scoped strictly to `ySyncPluginKey` so `⌘Z` / `Ctrl+Z`
 * reverts ONLY this collaborator's own edits and NEVER rolls back another human's
 * or Agent's concurrent edits on the same Channel block.
 */
const LOCAL_UNDO_CAPTURE_TIMEOUT_MS = 500;

export function createChannelBlockLocalUndoManager(fragment: Y.XmlFragment): Y.UndoManager {
  const localOrigins = new Set<unknown>([ySyncPluginKey]);
  return new Y.UndoManager(fragment, {
    captureTimeout: LOCAL_UNDO_CAPTURE_TIMEOUT_MS,
    trackedOrigins: localOrigins,
    captureTransaction: (transaction) => transaction.meta.get("addToHistory") !== false,
    deleteFilter: (item) => defaultDeleteFilter(item, defaultProtectedNodes),
  });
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
  if (error instanceof Error && error.message) return error.message;
  return "unavailable";
}

function isSocketOpen(socket: SocketTransport | null): socket is SocketTransport {
  return Boolean(socket && socket.readyState === 1);
}

/** Shared Yjs framing, IME deferral, reconnect epoch and drain lifetime.
 * Only injected transports can use the legacy single-fragment wire codec. */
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
      this.awareness.setLocalStateField("user", { ...input.user, kind: "user" });
    }

    this.doc.on("update", this.handleLocalDocUpdate);
    this.awareness.on("update", this.handleLocalAwarenessUpdate);

    this.connection = new ReconnectingSocket<SocketTransport>({
      open: () => this.openSocket(),
      onOpen: (socket) => {
        if (this.destroyed || this.draining || this.fallback) return;
        if (this.hasSyncedOnce) {
          // Hold SyncStep1 on reconnect until Hub's `session` notice confirms we still share
          // the same CRDT epoch (prevents Yjs from concatenating disjoint Y.Doc histories).
          this.awaitingEpochCheck = true;
          this.emit({ type: "status", connected: true });
          return;
        }
        socket.send(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, this.doc)));
        if (!this.parked) {
          socket.send(
            encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID])),
          );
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
        const remoteIds = Array.from(this.awareness.getStates().keys()).filter((id) => id !== this.doc.clientID);
        if (remoteIds.length > 0) {
          awarenessProtocol.removeAwarenessStates(this.awareness, remoteIds, this);
        }
        if (this.draining) this.closeNow();
        else if (!this.destroyed) this.emit({ type: "status", connected: false });
      },
      onClose: (event) => {
        if (this.destroyed || this.draining) return "stop";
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
        intervalMs: HEARTBEAT_INTERVAL_MS,
        timeoutMs: HEARTBEAT_TIMEOUT_MS,
        ping: (socket) => socket.send(CHANNEL_BLOCK_YJS_HEARTBEAT_PING),
        supported: (socket) => this.heartbeatSockets.has(socket),
      },
      backoff: { baseMs: 500, maxMs: 15_000 },
    });
  }

  start(): void {
    if (this.destroyed || this.fallback) return;
    this.connection.start();
  }

  on(listener: (event: ChannelBlockYjsEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Subscribes a channel-level listener (such as `ChannelBlockYjsPool` feeding
   * `ChannelBlockStreamStore`) that survives `park()` / editor unmount so Hub
   * `committed` and `external_sync` notices continue updating Read mode.
   */
  onPersistent(listener: (event: ChannelBlockYjsEvent) => void): () => void {
    this.persistentListeners.add(listener);
    return () => {
      this.persistentListeners.delete(listener);
    };
  }

  /** Subscribes to terminal invalidation (`closed`, `fallback`, `destroy`) so a keep-alive pool evicts immediately. */
  onEvict(listener: () => void): () => void {
    this.evictionListeners.add(listener);
    return () => {
      this.evictionListeners.delete(listener);
    };
  }

  get isParked(): boolean {
    return this.parked;
  }

  /** True when a `FLUSH` frame has been sent and its Hub `committed` notice has not yet arrived. */
  get hasPendingFlush(): boolean {
    return this.input.window?.hasPending() ?? (this.pendingFlushCount > 0);
  }

  /** True when this session is healthy and eligible to stay warm in the LRU keep-alive pool. */
  canPark(): boolean {
    return !this.destroyed && !this.draining && !this.fallback;
  }

  /**
   * Parks this session in the keep-alive pool after the editor unmounts:
   * flushes any pending local updates, immediately removes local awareness
   * so collaborators stop seeing our cursor, detaches UI listeners, and
   * keeps the hibernatable WebSocket + live `Y.Doc` warm for 0ms re-entry.
   */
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

  /** Resumes a parked or prewarmed session for an active `LiveBlockEditor` and publishes local awareness. */
  resume(user: ChannelBlockYjsUser): void {
    if (!this.canPark()) return;
    this.parked = false;
    const nextUser = { ...user, kind: "user" as const };
    // `y-protocols/awareness` ignores `setLocalStateField` when local state is `null`
    // (which `startParked` and `park()` set via `setLocalState(null)` / `removeAwarenessStates`).
    if (this.awareness.getLocalState() === null) {
      this.awareness.setLocalState({ user: nextUser });
    } else {
      this.awareness.setLocalStateField("user", nextUser);
    }
  }

  private isComposing(): boolean {
    return this.composingGate?.() ?? false;
  }

  /**
   * Single transport gate for outbound Yjs `SYNC` / `FLUSH` frames: requires an
   * active, non-fallback session that is neither mid-IME nor awaiting reconnect
   * epoch verification.
   */
  private canTransmitSync(): boolean {
    return !this.destroyed
      && !this.draining
      && !this.fallback
      && !this.awaitingEpochCheck
      && !this.isComposing();
  }

  /**
   * Binds a single external IME-guard predicate (e.g. `() => imeGuard.isComposing()`)
   * so CRDT transport never maintains a separate mirror boolean that can drift from
   * the editor's IME state machine.
   */
  bindComposingGate(gate: (() => boolean) | null): void {
    if (this.destroyed || this.draining) return;
    this.composingGate = gate;
    if (this.canTransmitSync()) {
      this.flushPendingLocalUpdates();
    }
  }

  /**
   * Buffers inbound remote Yjs sync/awareness frames while the local user is actively
   * composing, typing, or dictating so remote AI edits never trigger mid-input DOM
   * replacement or cancel mobile voice dictation.
   */
  bindInboundDeferGate(gate: (() => boolean) | null): void {
    if (this.destroyed || this.draining) return;
    this.inboundDefer.setGate(gate);
    if (!gate || !gate()) {
      this.flushDeferredInbound();
    }
  }

  /** Flushes any buffered local and inbound Yjs updates once the bound gates and epoch check are clear. */
  flushPendingIfReady(): void {
    if (this.destroyed || this.draining) return;
    this.flushPendingLocalUpdates();
    this.flushDeferredInbound();
  }

  /** Applies buffered inbound remote sync & awareness frames once active input settles. */
  flushDeferredInbound(): void {
    this.inboundDefer.drain({
      canApply: () => !this.destroyed && !this.draining && !this.fallback && !this.awaitingEpochCheck,
      applySyncFrame: (frame) => this.receiveBinary(frame),
      applyAwareness: (update) => awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this),
    });
  }

  /**
   * Convenience boolean gate for standalone/test callers without an external
   * `DocumentImeGuard`. Production editors bind their single guard via
   * `bindComposingGate(...)`.
   */
  setComposing(composing: boolean): void {
    if (this.destroyed || this.draining) return;
    if (composing) {
      this.composingGate = () => true;
      return;
    }
    this.composingGate = null;
    this.flushPendingLocalUpdates();
  }

  /**
   * Sends a `CHANNEL_BLOCK_YJS_MSG_FLUSH` command to persist the current `Y.Doc` state
   * on the Hub and optionally wake `@mentioned` Agents. Returns `false` when the CRDT
   * session is not active/open or while IME composition or epoch check is in progress.
   */
  flush(payload: ChannelBlockYjsFlushPayload): boolean {
    return this.sendFlush(encodeChannelBlockFlush(payload));
  }

  flushDocument(payload: ChannelDocumentYjsFlushPayload): boolean {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_FLUSH);
    encoding.writeVarString(encoder, JSON.stringify(payload));
    return this.sendFlush(encoding.toUint8Array(encoder));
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

  /**
   * Flushes an emptied `Y.Doc` to Hub DO so the single-writer session tombstones
   * the block in PostgreSQL and broadcasts `closed`. Resolves when Hub confirms
   * `closed`, rejects on server `error`, or rejects with `tombstone_unconfirmed`
   * if the socket closes before confirmation.
   */
  flushDelete(reason: ChannelBlockYjsFlushPayload["reason"] = "blur"): {
    readonly settled: Promise<void>;
    readonly commandId: string;
    readonly expectedEntityVersion?: number;
  } | null {
    const commandId = crypto.randomUUID();
    const expectedEntityVersion =
      Number.isSafeInteger(this.entityVersion) && this.entityVersion >= 1
        ? this.entityVersion
        : undefined;
    if (
      !this.flush({
        reason,
        commandId,
        ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
      })
    ) {
      return null;
    }
    const settled = new Promise<void>((resolve, reject) => {
      this.pendingTombstoneResolvers.push({ resolve, reject });
    });
    return {
      settled,
      commandId,
      ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
    };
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

  /**
   * Releases this session. When `drainFlush` is true (e.g. closing immediately after a
   * blur/`Mod-Enter` flush), keeps the socket open briefly until Hub confirms `committed`
   * (or `FLUSH_DRAIN_MS` elapses) while detaching editor listeners and clearing awareness.
   */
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
      this.doc.off("update", this.handleLocalDocUpdate);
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
    if (!this.canTransmitSync()) {
      this.pendingLocalUpdates.push(update);
      return;
    }
    this.sendBinary(encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, update)));
  };

  private flushPendingLocalUpdates(): void {
    if (!this.canTransmitSync()) return;
    if (this.deferredSyncReplyOnSettle) {
      this.deferredSyncReplyOnSettle = false;
      this.pendingLocalUpdates = [];
      this.sendBinary(
        encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, Y.encodeStateAsUpdate(this.doc))),
      );
      return;
    }
    if (this.pendingLocalUpdates.length === 0) return;
    const updates = this.pendingLocalUpdates;
    this.pendingLocalUpdates = [];
    const merged = updates.length === 1 ? updates[0]! : Y.mergeUpdates(updates);
    this.sendBinary(encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, merged)));
  }

  private readonly handleLocalAwarenessUpdate = (
    changes: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === this || this.destroyed) return;
    const changed = [...changes.added, ...changes.updated, ...changes.removed];
    if (changed.length === 0) return;
    this.sendBinary(
      encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed)),
    );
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
    let ticket: ChannelBlockYjsTicketResponse | ChannelDocumentYjsTicketResponse;
    try {
      if (this.input.window) ticket = await this.input.window.ticket(signal);
      else if (this.input.requestTicket) ticket = await this.input.requestTicket({
        channelId: this.input.channelId, blockId: this.input.blockId, token: this.input.token, signal,
      });
      else throw new Error("missing_document");
    } catch (error: unknown) {
      if (!this.hasSyncedOnce) {
        this.triggerFallback(fallbackReasonOf(error));
      }
      throw error;
    }

    if (this.destroyed || this.draining) {
      throw new Error("session_closed");
    }

    if (!ticket.protocol.startsWith(this.input.window ? CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX : CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX)) {
      if (!this.hasSyncedOnce) this.triggerFallback("unsupported_protocol");
      throw new Error("unsupported_protocol");
    }
    if (!ticket.canEdit && !("canAppend" in ticket && ticket.canAppend)) {
      if (!this.hasSyncedOnce) this.triggerFallback("read_only");
      throw new Error("read_only");
    }

    this.canEdit = ticket.canEdit || ("canAppend" in ticket && ticket.canAppend);
    this.entityVersion = "entityVersion" in ticket ? ticket.entityVersion : ticket.contentRevision;

    const createSocket = this.input.createSocket ?? defaultCreateSocket;
    const socket = createSocket(channelBlockYjsSocketUrl(ticket.socketPath), ticket.protocol);
    if (ticket.heartbeat === CHANNEL_BLOCK_YJS_HEARTBEAT_PING) {
      this.heartbeatSockets.add(socket);
    }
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
        if (this.isComposing()) {
          this.deferredSyncReplyOnSettle = true;
        } else {
          this.sendBinary(reply);
        }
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
      if (this.inboundDefer.deferAwarenessIfNeeded(update, this.synced)) return;
      awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this);
      return;
    }

    if (kind === CHANNEL_BLOCK_YJS_MSG_NOTICE) {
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
      if (this.draining) {
        if (notice.type === "closed") {
          this.settlePendingTombstones({ ok: true });
          this.closeNow();
        } else if (notice.type === "error") {
          for (const listener of this.persistentListeners) listener(notice);
          this.settlePendingTombstones({ ok: false, error: new Error(notice.message || "Failed to delete block") });
          this.closeNow();
        } else if (notice.type === "committed") {
          this.entityVersion = notice.entityVersion;
          if (this.pendingFlushCount > 0) this.pendingFlushCount -= 1;
          for (const listener of this.persistentListeners) listener(notice);
          this.closeNow();
        }
        return;
      }
      if (notice.type === "session") {
        if (!this.acceptEpoch(notice.crdtEpoch)) return;
        this.canEdit = notice.canEdit;
        this.entityVersion = notice.entityVersion;
      } else if (notice.type === "committed" || notice.type === "external_sync") {
        this.entityVersion = notice.entityVersion;
        if (notice.type === "committed" && this.pendingFlushCount > 0) {
          this.pendingFlushCount -= 1;
        }
      } else if (notice.type === "error") {
        this.pendingFlushCount = 0;
        this.settlePendingTombstones({ ok: false, error: new Error(notice.message || "Failed to delete block") });
      } else if (notice.type === "closed") {
        this.pendingFlushCount = 0;
        this.settlePendingTombstones({ ok: true });
        this.connection.stop();
        this.notifyEvicted();
      }
      this.emit(notice);
    }
  }

  private acceptEpoch(epoch: string | undefined) {
    const hasServerEpoch = typeof epoch === "string" && epoch.length > 0;
    const epochMatches = Boolean(
      hasServerEpoch && this.serverCrdtEpoch && epoch === this.serverCrdtEpoch,
    );
    if (blockSessionCrdtReconnectAction(this.hasSyncedOnce, hasServerEpoch, epochMatches) === "reset_epoch") {
      this.awaitingEpochCheck = false;
      this.triggerFallback("crdt_epoch_reset");
      return false;
    }
    if (hasServerEpoch) {
      this.serverCrdtEpoch = epoch!;
    }
    if (this.awaitingEpochCheck) {
      this.awaitingEpochCheck = false;
      const socket = this.connection.current;
      if (isSocketOpen(socket)) {
        socket.send(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, this.doc)));
        this.flushPendingLocalUpdates();
        if (!this.parked) {
          socket.send(
            encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID])),
          );
        }
      }
    }
    return true;
  }

  private closeNow(): void {
    if (this.destroyed) return;
    if (this.synced && this.canTransmitSync()) {
      this.flushPendingLocalUpdates();
    }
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
    this.doc.off("update", this.handleLocalDocUpdate);
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
    this.awareness.off("update", this.handleLocalAwarenessUpdate);
    this.connection.stop();
    this.awareness.destroy();
    this.doc.destroy();
  }
}

function toUint8Array(data: unknown): Uint8Array | null {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}
