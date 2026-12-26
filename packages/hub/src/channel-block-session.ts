import {
  blockStreamKeyframeDue as mbtBlockStreamKeyframeDue, buildChannelBlockNoticeJson, buildPreSyncTextRangesJson,
  buildPreSyncXmlNodeJson, buildRevokedRestoreContextJson, buildStreamingStateFrameJson, classifyYjsRecoveryOpsJson,
  clearSettledRecoveryOpIdsJson, collectLiveRecoveryOpIdsJson, combineAgentStreamBody, decodeRecoveryAnchorCandidatesJson,
  evaluateAgentStreamGuardJson, extractUnlockablePendingIndicesJson, filterRevokedDeletedRangesJson,
  hydratePersistedRecoveryStateJson, isAgentStreamExpired, isPermanentFlushError as mbtIsPermanentFlushError,
  partitionIntegratedCandidatesJson, planAgentStreamClosePreJson, planAgentStreamDeltaJson, planAgentStreamOpenJson,
  planAgentStreamRollbackJson, planDeleteYjsRangeJson, planExciseYjsItemsJson, planExternalMetadataJson,
  planFlushCommitErrorJson, planFlushPolicyJson, planOooQueueAdmissionJson, planPostSyncWriteTransitionJson,
  planRestoreDroppedChildrenJson, planRestoreElementAttrsJson, planRestoreTextFormatsJson,
  planRestoreTextInsertionsJson, planSyncFrameFlagsJson, readYjsRangeTextJson,
  resolveIncomingRevokedAnchorMatchesJson, shouldDeleteLegacyFallbackAnchor, shouldHibernateAfterSettle,
} from "#mbt/session_core";
import { LiveDocumentEdits, liveIdentity } from "./document-live-edits";
import {
  blockSessionDisconnectPlan, blockSessionExternalEditPlan, blockSessionExternalSubmitPrefer,
  blockSessionFlushAction, blockSessionPostCommitDirty, blockSessionPostCommitReconcileAction,
  blockSessionShouldRefillAfterWait, blockStreamCommitVersion, blockStreamDoOpPlan, blockStreamNextLiveRev,
} from "@xmatrix/core-mbt";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT, CHANNEL_BLOCK_YJS_MSG_AWARENESS, CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE, CHANNEL_BLOCK_YJS_MSG_SYNC, CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP,
  hasIncompleteAgentDeclaration, landedCommandProjection, mergePageConverging, parseChannelBlockYjsFlushPayload,
  resolveBlockFlushPlan,
  type BlockFlushReason, type BlockStreamMode, type BlockStreamPlacement, type ChannelBlockYjsFlushReason,
  type ChannelBlockYjsNotice, type HumanChannelBlockStateMessage, type MessageSender,
} from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "./mbt-json";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { canonicalBlockBody, normalizeBlockBody, readShardFragment, writeShardFragment } from "./page-block-shards";
import { hasNewUnresolvedAttachmentRef, reconcileUnresolvedAttachmentRefs } from "./channel-block-attachment-refs";

const ORIGIN_HYDRATE = "channel-block-hydrate";
const ORIGIN_EXTERNAL = "channel-block-external";

const callBlockCore = <T>(fn: (raw: string) => string, input: unknown): T => {
  const { json, shielded } = shieldJson(input);
  return unshieldValue(JSON.parse(fn(json)) as T, shielded);
};

export interface ChannelBlockSessionPrincipal {
  readonly kind?: "user" | "agent"; readonly id: string; readonly agentSpaceId?: string;
  readonly label: string; readonly actorSnapshot?: Record<string, unknown>;
}
export interface ChannelBlockSessionClient { readonly id: string; readonly principal: ChannelBlockSessionPrincipal; readonly canEdit: boolean; }
export interface ChannelBlockLoadedHead { readonly crdtState?: Uint8Array; readonly body: string; readonly entityVersion: number; readonly hasAttachments?: boolean; }
export interface ChannelBlockCommitResult {
  readonly entityVersion: number; readonly editedAt: string; readonly body?: string; readonly editedBy?: Record<string, unknown>; readonly paragraphCoauthors?: readonly Record<string, unknown>[];
  readonly wokenInstanceIds?: readonly string[]; readonly settledRecoveryOpIds?: readonly string[];
}
interface ChannelBlockFlushOptions {
  principal?: ChannelBlockSessionPrincipal; initiatorConnectionId?: string; reason?: BlockFlushReason;
  invocationSelections?: unknown; commandId?: string; expectedEntityVersion?: number; recoveryOpIds?: readonly string[];
}
export interface ChannelBlockPendingFlushRecoveryOps { readonly body: string; readonly opIds: readonly string[]; }

export type YjsDeletedIdTuple = readonly [client: number, clock: number, len: number];
export type YjsMarkIdTuple = readonly [client: number, clock: number];
export type YjsFormatChangeTuple = readonly [client: number, clock: number, len: number, key: string, afterVal: unknown, beforeVal?: unknown, beforeMarkId?: YjsMarkIdTuple | null];
export type YjsElementAttrChangeTuple = readonly [client: number, clock: number, key: string, present: boolean, afterVal: unknown, beforePresent?: boolean, beforeVal?: unknown, beforeMarkId?: YjsMarkIdTuple | null];
export type YjsDeletedTextSliceTuple = readonly [client: number, clock: number, len: number, str: string, attrs: Readonly<Record<string, unknown>> | null];
export type YjsSerializedTextRun = readonly [str: string, attrs: Readonly<Record<string, unknown>> | null, client?: number, clock?: number, attrMarkIds?: Readonly<Record<string, YjsMarkIdTuple>> | null, tombstoneLen?: number | null, origin?: YjsMarkIdTuple | null, rightOrigin?: YjsMarkIdTuple | null, formatOp?: readonly [key: string, value: unknown] | null];
export type YjsSerializedAttrEntry = readonly [client: number, clock: number, deleted: boolean, value: unknown, origin: YjsMarkIdTuple | null, rightOrigin: YjsMarkIdTuple | null];
export type YjsSerializedXmlNode =
  | { readonly t: "del"; readonly id: YjsMarkIdTuple; readonly origin?: YjsMarkIdTuple | null; readonly rightOrigin?: YjsMarkIdTuple | null; }
  | { readonly t: "text"; readonly id?: YjsMarkIdTuple; readonly origin?: YjsMarkIdTuple | null; readonly rightOrigin?: YjsMarkIdTuple | null; readonly runs: readonly YjsSerializedTextRun[]; }
  | { readonly t: "el"; readonly id?: YjsMarkIdTuple; readonly origin?: YjsMarkIdTuple | null; readonly rightOrigin?: YjsMarkIdTuple | null; readonly name: string; readonly attrs: Readonly<Record<string, unknown>> | null; readonly attrMarkIds?: Readonly<Record<string, YjsMarkIdTuple>> | null; readonly attrHistory?: Readonly<Record<string, readonly YjsSerializedAttrEntry[]>>; readonly children: readonly YjsSerializedXmlNode[]; };
export type YjsDeletedChildTuple = readonly [itemClient: number, itemClock: number, maxLocalClient: number, maxLocalClock: number, node: YjsSerializedXmlNode];

export interface ChannelBlockRecoveryAnchorMeta<TBytes> {
  readonly startBytes: TBytes | null; readonly endBytes: TBytes | null; readonly text: string;
  readonly deletedIds?: readonly YjsDeletedIdTuple[]; readonly createdRange?: YjsDeletedIdTuple;
  readonly formatChanges?: readonly YjsFormatChangeTuple[]; readonly attrChanges?: readonly YjsElementAttrChangeTuple[];
  readonly deletedTextSlices?: readonly YjsDeletedTextSliceTuple[]; readonly deletedChildren?: readonly YjsDeletedChildTuple[];
}
export interface ChannelBlockPersistedRevokedAnchorCandidate extends ChannelBlockRecoveryAnchorMeta<readonly number[]> {
  readonly idKey: string; readonly client: number; readonly clock: number; readonly directOpId: string | null;
}
export interface ChannelBlockPersistedOutOfOrderUpdate { readonly update: readonly number[]; readonly clientId: string; }
type ParagraphWriter = { readonly kind: "user"; readonly userId: string; readonly label: string };
export interface ChannelBlockPersistedState {
  readonly pendingAuthors?: readonly ParagraphWriter[];
  readonly update: Uint8Array; readonly committedBody: string; readonly lastNotifiedBody?: string;
  readonly entityVersion: number; readonly dirty: boolean; readonly unnotifiedCommit?: boolean;
  readonly hasAttachments?: boolean; readonly crdtEpoch?: string; readonly lastEditor?: ChannelBlockSessionPrincipal;
  readonly pendingFlushRecoveryOps?: ChannelBlockPendingFlushRecoveryOps; readonly revokedRecoveryOpIds?: readonly string[];
  readonly pendingRevokedAnchorCandidates?: readonly ChannelBlockPersistedRevokedAnchorCandidate[];
  readonly pendingOutOfOrderUpdates?: readonly ChannelBlockPersistedOutOfOrderUpdate[];
}
export interface ChannelBlockExternalEditInput { readonly entityVersion: number; readonly body: string; readonly authorLabel: string; readonly authorId?: string; readonly hasAttachments?: boolean; }
export interface ChannelBlockExternalEditOutcome { readonly applied: boolean; readonly reason?: "session_inactive" | "stale_version"; readonly hadConflict?: boolean; readonly body?: string; }
export interface ChannelBlockAgentStreamOpenInput {
  readonly ownerId: string; readonly authorLabel: string; readonly mode: BlockStreamMode;
  readonly initialText?: string; readonly baseBody?: string; readonly expectedEntityVersion?: number;
  readonly placement?: BlockStreamPlacement; readonly from?: MessageSender; readonly since?: number;
  readonly minLiveRev?: number; readonly initialSeq?: number;
}
export interface ChannelBlockAgentStreamStepResult { readonly ok: boolean; readonly duplicate?: boolean; readonly code?: string; readonly error?: string; readonly stateFrame?: HumanChannelBlockStateMessage; }
export interface ChannelBlockAgentStreamCommitReceipt { readonly entityVersion?: number; readonly sequence?: number; readonly body?: string; readonly notice?: string; readonly settledRecoveryOpIds?: readonly string[]; }
export type ChannelBlockAgentStreamCloseResult = ChannelBlockAgentStreamStepResult & ChannelBlockAgentStreamCommitReceipt;

/** @testonly */
export const BLOCK_STREAM_KEYFRAME_REVS = 24;
export const AGENT_STREAM_INACTIVITY_TTL_MS = 90_000;

export class ChannelBlockPersistError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "ChannelBlockPersistError";
    this.cause = cause;
  }
}

/** @testonly */
export function blockStreamKeyframeDue(input: { readonly sinceKeyframeMs: number; readonly revsSinceKeyframe: number }): boolean {
  return mbtBlockStreamKeyframeDue(input.sinceKeyframeMs, input.revsSinceKeyframe);
}

interface ActiveAgentBlockStream {
  readonly ownerId: string; readonly authorLabel: string; readonly mode: BlockStreamMode;
  readonly baseBody: string; readonly entityVersion: number; streamedText: string;
  lastSeq: number | null; lastKeyframeAt: number; lastKeyframeLiveRev: number; lastActivityAt: number;
  readonly placement?: BlockStreamPlacement; readonly from?: MessageSender; readonly since: number;
}

export type ChannelBlockFlushOutcome = "none" | "committed" | "deferred" | "permanent_error" | "transient_error";

function isPermanentFlushError(error: unknown, isFailClosedConflict: boolean): boolean {
  const rec = error && typeof error === "object" ? error as { retryable?: unknown; status?: unknown } : null;
  return mbtIsPermanentFlushError(isFailClosedConflict, typeof rec?.retryable === "boolean", rec?.retryable === true, typeof rec?.status === "number", typeof rec?.status === "number" ? rec.status : 0);
}

export interface ChannelBlockSessionPorts {
  readonly channelId: string; readonly blockId: string;
  loadBlock(principal: ChannelBlockSessionPrincipal): Promise<ChannelBlockLoadedHead>;
  commitBlock(input: {
    liveAuthors?: readonly ParagraphWriter[]; liveEdits?: LiveDocumentEdits; principal: ChannelBlockSessionPrincipal; body: string; baseBody?: string;
    diffPreviousBody?: string; reason?: ChannelBlockYjsFlushReason; invocationSelections?: unknown; recoveryOpIds?: readonly string[];
  }): Promise<ChannelBlockCommitResult>;
  tombstoneBlock?(input: { principal: ChannelBlockSessionPrincipal; reason: "recalled" | "deleted"; commandId?: string; expectedEntityVersion?: number }): Promise<void>;
  persist?(state: ChannelBlockPersistedState): Promise<void>;
  clearPersisted?(): Promise<void>;
  send(connectionId: string, data: Uint8Array): void;
  broadcast(data: Uint8Array, exceptConnectionId?: string): void;
  close(connectionId: string, code: number, reason: string): void;
}

function encodeNoticeJson(json: string): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_NOTICE);
  encoding.writeVarString(encoder, json);
  return encoding.toUint8Array(encoder);
}

const encodeChannelBlockNotice = (notice: ChannelBlockYjsNotice): Uint8Array => encodeNoticeJson(JSON.stringify(notice));
const encodeCoreBlockNotice = (payload: Record<string, unknown>): Uint8Array => encodeNoticeJson(buildChannelBlockNoticeJson(JSON.stringify(payload)));

interface YjsTextItemNode {
  readonly id: { readonly client: number; readonly clock: number };
  readonly length: number; readonly deleted: boolean; readonly countable: boolean;
  readonly origin?: { readonly client: number; readonly clock: number } | null;
  readonly rightOrigin?: { readonly client: number; readonly clock: number } | null;
  readonly content?: { readonly str?: unknown; readonly key?: unknown; readonly value?: unknown; readonly type?: unknown };
  readonly right: YjsTextItemNode | null;
}
type YjsRawAttrItem = {
  readonly id: { readonly client: number; readonly clock: number }; readonly left?: YjsRawAttrItem | null;
  readonly origin?: { readonly client: number; readonly clock: number } | null;
  readonly rightOrigin?: { readonly client: number; readonly clock: number } | null;
  readonly length: number; readonly deleted: boolean; readonly content?: { readonly arr?: readonly unknown[] };
};
interface IncomingRevokedRecoveryAnchor extends ChannelBlockRecoveryAnchorMeta<Uint8Array> { readonly opId: string; readonly anchorClient: number; readonly anchorClock: number; }
interface DecodedRecoveryAnchorCandidate extends ChannelBlockRecoveryAnchorMeta<Uint8Array> { readonly idKey: string; readonly client: number; readonly clock: number; readonly directOpId: string | null; }
interface SavedPreSyncTextRange { readonly client: number; readonly startClock: number; readonly endClock: number; readonly str: string; readonly attrs?: Readonly<Record<string, unknown>>; readonly attrMarkIds?: Readonly<Record<string, YjsMarkIdTuple>>; }
interface SavedPreSyncElementAttr { readonly value: unknown; readonly markClient: number; readonly markClock: number; }
interface PreSyncFragmentSnapshot {
  readonly markdown: string; readonly nodes: readonly Y.XmlText[];
  readonly rangesByNode: ReadonlyMap<Y.XmlText, readonly SavedPreSyncTextRange[]>;
  readonly childrenByContainer: ReadonlyMap<Y.XmlFragment | Y.XmlElement, ReadonlyMap<string, Y.XmlElement | Y.XmlText>>;
  readonly childSpecsByContainer: ReadonlyMap<Y.XmlFragment | Y.XmlElement, ReadonlyMap<string, YjsSerializedXmlNode>>;
  readonly elementAttrsByNode: ReadonlyMap<Y.XmlElement, ReadonlyMap<string, SavedPreSyncElementAttr>>;
}

const firstYjsItem = (parent: Y.XmlText | Y.XmlFragment | Y.XmlElement): YjsTextItemNode | null =>
  (parent as unknown as { _start?: YjsTextItemNode | null })._start ?? null;
const readXmlElementMap = (el: Y.XmlElement): Map<string, YjsRawAttrItem> | undefined =>
  (el as unknown as { _map?: Map<string, YjsRawAttrItem> })._map;
const setXmlElementAttrRaw = (el: Y.XmlElement, key: string, value: unknown): void =>
  (el as unknown as { setAttribute(k: string, v: unknown): void }).setAttribute(key, value);
const toYjsMarkTuple = (id?: { readonly client: number; readonly clock: number } | null): YjsMarkIdTuple | null =>
  id ? [id.client, id.clock] : null;
const toUint8Array = (raw: unknown): Uint8Array | null =>
  raw instanceof Uint8Array ? raw : Array.isArray(raw) && raw.every((n) => typeof n === "number") ? Uint8Array.from(raw) : null;

function readXmlElementAttrValue(el: Y.XmlElement, key: string): { readonly present: boolean; readonly value: unknown; readonly head: YjsRawAttrItem | null } {
  const head = readXmlElementMap(el)?.get(key) ?? null;
  const present = Boolean(head && !head.deleted && Array.isArray(head.content?.arr) && head.content.arr.length > 0);
  return { present, value: present ? head!.content!.arr![head!.content!.arr!.length - 1] : null, head };
}

function collectYjsXmlTextNodes(parent: Y.XmlFragment | Y.XmlElement, out: Y.XmlText[]): void {
  for (let i = 0; i < parent.length; i += 1) {
    const child = parent.get(i);
    if (child instanceof Y.XmlText) out.push(child);
    else if (child instanceof Y.XmlElement) collectYjsXmlTextNodes(child, out);
  }
}

function plainTextOfYjsXmlText(node: Y.XmlText): string {
  let out = "";
  for (const op of node.toDelta() as ReadonlyArray<{ insert?: unknown }>) if (typeof op.insert === "string") out += op.insert;
  return out;
}

function readYjsRangeText(fragment: Y.XmlFragment, startType: Y.AbstractType<unknown>, startIndex: number, endType: Y.AbstractType<unknown>, endIndex: number): string | null {
  const nodes: Y.XmlText[] = [];
  if (startType === endType && startType instanceof Y.XmlText) {
    const r = callBlockCore<{ found: boolean; text: string }>(readYjsRangeTextJson, { sameNode: true, startNodeIdx: 0, startIndex, endNodeIdx: 0, endIndex, nodeTexts: [plainTextOfYjsXmlText(startType)] });
    return r.found ? r.text : null;
  }
  collectYjsXmlTextNodes(fragment, nodes);
  const r = callBlockCore<{ found: boolean; text: string }>(readYjsRangeTextJson, {
    sameNode: false, startNodeIdx: nodes.indexOf(startType as Y.XmlText), startIndex,
    endNodeIdx: nodes.indexOf(endType as Y.XmlText), endIndex, nodeTexts: nodes.map(plainTextOfYjsXmlText),
  });
  return r.found ? r.text : null;
}

function deleteYjsRange(fragment: Y.XmlFragment, startType: Y.AbstractType<unknown>, startIndex: number, endType: Y.AbstractType<unknown>, endIndex: number): void {
  const nodes: Y.XmlText[] = startType === endType && startType instanceof Y.XmlText ? [startType] : [];
  if (nodes.length === 0) collectYjsXmlTextNodes(fragment, nodes);
  const plan = callBlockCore<{ ops: Array<{ nodeIndex: number; offset: number; length: number }> }>(planDeleteYjsRangeJson, {
    sameNode: startType === endType && startType instanceof Y.XmlText,
    startNodeIdx: nodes.indexOf(startType as Y.XmlText), startIndex,
    endNodeIdx: nodes.indexOf(endType as Y.XmlText), endIndex,
    nodeLengths: nodes.map((n) => plainTextOfYjsXmlText(n).length),
  });
  for (const op of plan.ops) nodes[op.nodeIndex]!.delete(op.offset, op.length);
}

function serializeTextItems(node: Y.XmlText, includeStr = false): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  let cur = firstYjsItem(node);
  while (cur) {
    out.push({
      client: cur.id.client, clock: cur.id.clock, length: cur.length, deleted: cur.deleted, countable: cur.countable,
      ...(includeStr ? { origin: toYjsMarkTuple(cur.origin), rightOrigin: toYjsMarkTuple(cur.rightOrigin) } : {}),
      ...(includeStr && typeof cur.content?.str === "string" ? { str: cur.content.str } : {}),
      ...(typeof cur.content?.key === "string" ? { fmtKey: cur.content.key, fmtVal: cur.content.value ?? null } : {}),
    });
    cur = cur.right;
  }
  return out;
}

function extractRawXmlNodeForPreSync(
  node: Y.XmlElement | Y.XmlText,
  nodeId: YjsMarkIdTuple,
  nodeOrigin: YjsMarkIdTuple | null = null,
  nodeRightOrigin: YjsMarkIdTuple | null = null,
): Record<string, unknown> {
  if (node instanceof Y.XmlText) {
    return { kind: "text", id: nodeId, origin: nodeOrigin, rightOrigin: nodeRightOrigin, items: serializeTextItems(node, true) };
  }
  const attrChains: Record<string, Array<Record<string, unknown>>> = {};
  const rawMap = readXmlElementMap(node);
  if (rawMap) {
    for (const [key, head] of rawMap.entries()) {
      const entries: Array<Record<string, unknown>> = [];
      let cur: YjsRawAttrItem | null = head;
      while (cur) {
        const hasVal = Array.isArray(cur.content?.arr) && cur.content.arr.length > 0;
        entries.push({
          client: cur.id.client, clock: cur.id.clock, deleted: cur.deleted, hasVal,
          val: hasVal ? cur.content!.arr![cur.content!.arr!.length - 1] : null,
          origin: toYjsMarkTuple(cur.origin), rightOrigin: toYjsMarkTuple(cur.rightOrigin),
        });
        cur = cur.left ?? null;
      }
      if (entries.length > 0) attrChains[key] = entries;
    }
  }
  const children: Array<Record<string, unknown>> = [];
  let childCur = firstYjsItem(node);
  while (childCur) {
    const child = childCur.content?.type;
    const orig = toYjsMarkTuple(childCur.origin);
    const rOrig = toYjsMarkTuple(childCur.rightOrigin);
    children.push({
      client: childCur.id.client, clock: childCur.id.clock, deleted: childCur.deleted, countable: childCur.countable,
      origin: orig, rightOrigin: rOrig,
      ...(child instanceof Y.XmlElement || child instanceof Y.XmlText
        ? { node: extractRawXmlNodeForPreSync(child, [childCur.id.client, childCur.id.clock], orig, rOrig) }
        : {}),
    });
    childCur = childCur.right;
  }
  return { kind: "el", id: nodeId, origin: nodeOrigin, rightOrigin: nodeRightOrigin, name: node.nodeName, attrChains, children };
}

function serializeLiveXmlNodeForPreSync(
  node: Y.XmlElement | Y.XmlText,
  nodeId: YjsMarkIdTuple,
  nodeOrigin: YjsMarkIdTuple | null = null,
  nodeRightOrigin: YjsMarkIdTuple | null = null,
  revokedDeletedRanges: readonly YjsDeletedIdTuple[] = [],
): YjsSerializedXmlNode {
  return callBlockCore<YjsSerializedXmlNode>(buildPreSyncXmlNodeJson, {
    node: extractRawXmlNodeForPreSync(node, nodeId, nodeOrigin, nodeRightOrigin),
    revokedDeletedRanges,
  });
}

function serializeSubtreeForShellCheck(node: Y.XmlElement | Y.XmlText, excisedTextNodes: ReadonlySet<Y.XmlText>): Record<string, unknown> {
  if (node instanceof Y.XmlText) return { kind: "text", isExcised: excisedTextNodes.has(node), textLen: plainTextOfYjsXmlText(node).length };
  const item = (node as unknown as { _item?: YjsTextItemNode | null })._item;
  const children: Array<Record<string, unknown>> = [];
  for (let i = 0; i < node.length; i += 1) {
    const child = node.get(i);
    children.push(child instanceof Y.XmlElement || child instanceof Y.XmlText ? serializeSubtreeForShellCheck(child, excisedTextNodes) : { kind: "unknown" });
  }
  return { kind: "el", ...(item ? { itemClient: item.id.client, itemClock: item.id.clock, itemLength: item.length } : {}), children };
}

function materializeDeletedXmlNode(spec: YjsSerializedXmlNode): Y.XmlElement | Y.XmlText {
  if (spec.t === "del") return new Y.XmlText();
  if (spec.t === "text") {
    const text = new Y.XmlText();
    const ops = spec.runs.filter(([str]) => str.length > 0).map(([str, attrs]) => (attrs ? { insert: str, attributes: { ...attrs } } : { insert: str }));
    if (ops.length > 0) text.applyDelta(ops);
    return text;
  }
  const el = new Y.XmlElement(spec.name);
  if (spec.attrs) for (const [k, v] of Object.entries(spec.attrs)) setXmlElementAttrRaw(el, k, v);
  const liveChildren = spec.children.filter((c) => c.t !== "del");
  if (liveChildren.length > 0) el.insert(0, liveChildren.map((child) => materializeDeletedXmlNode(child)));
  return el;
}

function extractStructDepsForOoo(rawUpdate: Uint8Array): Array<Record<string, unknown>> | null {
  try {
    const { structs } = Y.decodeUpdate(rawUpdate);
    const out: Array<Record<string, unknown>> = [];
    for (const raw of structs) {
      if (raw instanceof Y.Skip) continue;
      const s = raw as { readonly id?: { readonly client?: number; readonly clock?: number }; readonly length?: number; readonly origin?: { readonly client?: number; readonly clock?: number } | null; readonly rightOrigin?: { readonly client?: number; readonly clock?: number } | null; readonly parent?: unknown };
      if (!s.id || typeof s.id.client !== "number" || typeof s.id.clock !== "number") continue;
      const pObj = s.parent && typeof s.parent === "object" && s.parent !== null ? s.parent as { readonly client?: unknown; readonly clock?: unknown } : null;
      out.push({
        client: s.id.client, clock: s.id.clock, length: typeof s.length === "number" && s.length > 0 ? s.length : 1,
        origin: s.origin && typeof s.origin.client === "number" && typeof s.origin.clock === "number" ? [s.origin.client, s.origin.clock] : null,
        rightOrigin: s.rightOrigin && typeof s.rightOrigin.client === "number" && typeof s.rightOrigin.clock === "number" ? [s.rightOrigin.client, s.rightOrigin.clock] : null,
        parent: pObj && typeof pObj.client === "number" && typeof pObj.clock === "number" ? [pObj.client, pObj.clock] : null,
      });
    }
    return out;
  } catch { return null; }
}

function extractUnlockablePendingSubset<T extends { readonly update: Uint8Array }>(pending: T[], stateVector: ReadonlyMap<number, number>): T[] {
  if (pending.length === 0) return [];
  const plan = callBlockCore<{ unlockedIndices: number[]; remainingIndices: number[] }>(extractUnlockablePendingIndicesJson, {
    entries: pending.map((entry) => extractStructDepsForOoo(entry.update)), stateVector: [...stateVector.entries()],
  });
  if (plan.unlockedIndices.length === 0) return [];
  const extracted = plan.unlockedIndices.map((idx) => pending[idx]!);
  const remaining = plan.remainingIndices.map((idx) => pending[idx]!);
  pending.length = 0; pending.push(...remaining);
  return extracted;
}

const hasMissingUpdatePrerequisites = (rawUpdate: Uint8Array, stateVector: ReadonlyMap<number, number>): boolean =>
  rawUpdate.byteLength > 2 && extractUnlockablePendingSubset([{ update: rawUpdate }], stateVector).length === 0;

function decodeUpdateDeletedIds(rawUpdate: Uint8Array): readonly YjsDeletedIdTuple[] {
  if (rawUpdate.byteLength <= 2) return [];
  try {
    const { ds } = Y.decodeUpdate(rawUpdate);
    const out: YjsDeletedIdTuple[] = [];
    ds.clients.forEach((items, client) => { for (const it of items) if (it.len > 0) out.push([client, it.clock, it.len]); });
    return out;
  } catch { return []; }
}

function peekSyncFrameRawUpdate(decoder: decoding.Decoder): Uint8Array | null {
  try {
    const peek = decoding.createDecoder(decoder.arr.subarray(decoder.pos));
    const msgType = decoding.readVarUint(peek);
    if (msgType !== syncProtocol.messageYjsSyncStep2 && msgType !== syncProtocol.messageYjsUpdate) return null;
    return decoding.readVarUint8Array(peek);
  } catch { return null; }
}

function hydrateCandidateFromJson(raw: ChannelBlockPersistedRevokedAnchorCandidate): DecodedRecoveryAnchorCandidate {
  const { startBytes, endBytes, ...rest } = raw;
  return { ...rest, startBytes: startBytes ? Uint8Array.from(startBytes) : null, endBytes: endBytes ? Uint8Array.from(endBytes) : null };
}

function decodeRecoveryAnchorCandidates(rawUpdate: Uint8Array): DecodedRecoveryAnchorCandidate[] {
  if (rawUpdate.byteLength <= 2) return [];
  try {
    const { structs } = Y.decodeUpdate(rawUpdate);
    const rawStructs: Array<Record<string, unknown>> = [];
    for (const s of structs) {
      const item = s as { id?: { client?: number; clock?: number }; parent?: unknown; parentSub?: unknown; content?: { arr?: unknown } };
      if (!item.id || typeof item.id.client !== "number" || typeof item.id.clock !== "number" || !Array.isArray(item.content?.arr)) continue;
      rawStructs.push({
        client: item.id.client, clock: item.id.clock,
        parentIsRecoveryMap: item.parent === CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP,
        parentSub: typeof item.parentSub === "string" ? item.parentSub : null,
        values: item.content.arr.map((v) => {
          if (!v || typeof v !== "object") return v;
          const rec = v as Record<string, unknown>;
          return { ...rec, ...(rec.startRel instanceof Uint8Array ? { startRel: Array.from(rec.startRel) } : {}), ...(rec.endRel instanceof Uint8Array ? { endRel: Array.from(rec.endRel) } : {}) };
        }),
      });
    }
    if (rawStructs.length === 0) return [];
    return callBlockCore<ChannelBlockPersistedRevokedAnchorCandidate[]>(decodeRecoveryAnchorCandidatesJson, { structs: rawStructs }).map(hydrateCandidateFromJson);
  } catch { return []; }
}

function resolveIncomingRevokedAnchors(doc: Y.Doc, candidates: readonly DecodedRecoveryAnchorCandidate[], revokedOpIds: ReadonlySet<string>): IncomingRevokedRecoveryAnchor[] {
  if (candidates.length === 0 || revokedOpIds.size === 0) return [];
  const byKey = new Map(candidates.map((c) => [c.idKey, c]));
  const mapHistory: Record<string, string[]> = {};
  const rawMap = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP) as unknown as { _map?: Map<string, { id?: { client: number; clock: number }; left?: unknown }> };
  if (rawMap._map) {
    for (const revokedId of revokedOpIds) {
      const chain: string[] = [];
      let cur = rawMap._map.get(revokedId) as { id?: { client: number; clock: number }; left?: unknown } | undefined | null;
      while (cur) { if (cur.id) chain.push(`${cur.id.client}:${cur.id.clock}`); cur = (cur.left as typeof cur) ?? null; }
      if (chain.length > 0) mapHistory[revokedId] = chain;
    }
  }
  const matches = callBlockCore<Array<{ opId: string; idKey: string }>>(resolveIncomingRevokedAnchorMatchesJson, {
    candidates: candidates.map((c) => ({ idKey: c.idKey, directOpId: c.directOpId })), revokedOpIds: [...revokedOpIds], mapHistory,
  });
  return matches.flatMap((m) => {
    const c = byKey.get(m.idKey);
    if (!c) return [];
    const { idKey: _idKey, directOpId: _directOpId, client, clock, ...rest } = c;
    return [{ opId: m.opId, anchorClient: client, anchorClock: clock, ...rest }];
  });
}

function capturePreSyncContainerChildren(
  container: Y.XmlFragment | Y.XmlElement,
  out: Map<Y.XmlFragment | Y.XmlElement, Map<string, Y.XmlElement | Y.XmlText>>,
  specsOut: Map<Y.XmlFragment | Y.XmlElement, Map<string, YjsSerializedXmlNode>>,
  elementAttrsOut: Map<Y.XmlElement, Map<string, SavedPreSyncElementAttr>>,
): void {
  const map = new Map<string, Y.XmlElement | Y.XmlText>();
  const specMap = new Map<string, YjsSerializedXmlNode>();
  let cur = firstYjsItem(container);
  while (cur) {
    if (!cur.deleted && cur.countable) {
      const child = cur.content?.type;
      if (child instanceof Y.XmlElement || child instanceof Y.XmlText) {
        const id: YjsMarkIdTuple = [cur.id.client, cur.id.clock];
        const childKey = `${id[0]}:${id[1]}`;
        map.set(childKey, child.clone());
        specMap.set(childKey, serializeLiveXmlNodeForPreSync(child, id));
        if (child instanceof Y.XmlElement) {
          const savedAttrs = new Map<string, SavedPreSyncElementAttr>();
          const rawMap = readXmlElementMap(child);
          if (rawMap) {
            for (const [key, head] of rawMap.entries()) {
              if (!head.deleted && Array.isArray(head.content?.arr) && head.content.arr.length > 0) {
                savedAttrs.set(key, { value: head.content.arr[head.content.arr.length - 1], markClient: head.id.client, markClock: head.id.clock });
              }
            }
          }
          elementAttrsOut.set(child, savedAttrs);
          capturePreSyncContainerChildren(child, out, specsOut, elementAttrsOut);
        }
      }
    }
    cur = cur.right;
  }
  if (map.size > 0) { out.set(container, map); specsOut.set(container, specMap); }
}

function capturePreSyncFragmentSnapshot(fragment: Y.XmlFragment): PreSyncFragmentSnapshot {
  const nodes: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, nodes);
  const rangesByNode = new Map<Y.XmlText, SavedPreSyncTextRange[]>();
  for (const node of nodes) {
    rangesByNode.set(node, callBlockCore<SavedPreSyncTextRange[]>(buildPreSyncTextRangesJson, { items: serializeTextItems(node, true) }));
  }
  const childrenByContainer = new Map<Y.XmlFragment | Y.XmlElement, Map<string, Y.XmlElement | Y.XmlText>>();
  const childSpecsByContainer = new Map<Y.XmlFragment | Y.XmlElement, Map<string, YjsSerializedXmlNode>>();
  const elementAttrsByNode = new Map<Y.XmlElement, Map<string, SavedPreSyncElementAttr>>();
  capturePreSyncContainerChildren(fragment, childrenByContainer, childSpecsByContainer, elementAttrsByNode);
  return { markdown: readShardFragment(fragment), nodes, rangesByNode, childrenByContainer, childSpecsByContainer, elementAttrsByNode };
}

function exciseYjsItemsByRelativeIdentity(
  fragment: Y.XmlFragment,
  anchor: IncomingRevokedRecoveryAnchor,
  preSyncSnapshot: PreSyncFragmentSnapshot | null,
  excisedTextNodes: Set<Y.XmlText>,
): boolean {
  let targetClient: number, minClock: number, maxClock: number;
  if (anchor.createdRange) {
    [targetClient, minClock] = anchor.createdRange;
    maxClock = minClock + anchor.createdRange[2] - 1;
  } else if (anchor.startBytes && anchor.endBytes) {
    const startItem = Y.decodeRelativePosition(anchor.startBytes).item;
    const endItem = Y.decodeRelativePosition(anchor.endBytes).item;
    if (!startItem || !endItem || startItem.client !== endItem.client || endItem.clock < startItem.clock) return false;
    targetClient = startItem.client; minClock = startItem.clock; maxClock = endItem.clock;
  } else return false;
  const nodes: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, nodes);
  const plan = callBlockCore<{ excisedCount: number; nodeDeletes: Array<{ nodeIndex: number; spans: Array<{ offset: number; length: number }> }> }>(
    planExciseYjsItemsJson,
    { targetClient, minClock, maxClock, nodes: nodes.map((node) => ({ items: serializeTextItems(node), preRanges: preSyncSnapshot?.rangesByNode.get(node) ?? [] })) },
  );
  for (const nd of plan.nodeDeletes) {
    const node = nodes[nd.nodeIndex]!;
    excisedTextNodes.add(node);
    for (const span of nd.spans) node.delete(span.offset, span.length);
  }
  return plan.excisedCount > 0;
}

function collectLiveContainers(container: Y.XmlFragment | Y.XmlElement, out: Set<Y.XmlFragment | Y.XmlElement>): void {
  out.add(container);
  for (let i = 0; i < container.length; i += 1) {
    const child = container.get(i);
    if (child instanceof Y.XmlElement) collectLiveContainers(child, out);
  }
}

function restorePreExistingContentDeletedByRevokedOp(
  fragment: Y.XmlFragment,
  snapshot: PreSyncFragmentSnapshot,
  excisedAnchors: readonly IncomingRevokedRecoveryAnchor[],
  excisedTextNodes: ReadonlySet<Y.XmlText>,
  frameContext?: { readonly beforeStateVector: ReadonlyMap<number, number> | null; readonly frameDeletedIds: readonly YjsDeletedIdTuple[] },
): boolean {
  const beforeSvPairs = frameContext?.beforeStateVector ? [...frameContext.beforeStateVector.entries()] : null;
  const frameDeletedIds = frameContext?.frameDeletedIds ?? [];
  const context = callBlockCore<Record<string, unknown> & { hasWork: boolean }>(buildRevokedRestoreContextJson, {
    anchors: excisedAnchors.map((a) => {
      let startItem: YjsMarkIdTuple | null = null, endItem: YjsMarkIdTuple | null = null;
      if (a.startBytes && a.endBytes) {
        try {
          const s = Y.decodeRelativePosition(a.startBytes).item, e = Y.decodeRelativePosition(a.endBytes).item;
          if (s && e) { startItem = [s.client, s.clock]; endItem = [e.client, e.clock]; }
        } catch { /* Malformed relative anchor */ }
      }
      const { startBytes: _sb, endBytes: _eb, opId: _op, text: _t, ...rest } = a;
      return { ...rest, startItem, endItem };
    }),
  });
  if (!context.hasWork) return false;

  let restoredAny = false;
  const liveContainers = new Set<Y.XmlFragment | Y.XmlElement>();
  collectLiveContainers(fragment, liveContainers);
  const deletedChildrenCount = Object.keys((context.deletedChildrenById as Record<string, unknown>) ?? {}).length;

  for (const container of liveContainers) {
    const savedChildren = snapshot.childrenByContainer.get(container);
    const savedSpecs = snapshot.childSpecsByContainer.get(container);
    if ((!savedChildren || savedChildren.size === 0) && deletedChildrenCount === 0) continue;
    const containerArr = container.toArray();
    const items: Array<Record<string, unknown>> = [];
    let cur = firstYjsItem(container);
    while (cur) {
      const child = !cur.deleted && cur.countable ? cur.content?.type : null;
      items.push({
        client: cur.id.client, clock: cur.id.clock, length: cur.length, deleted: cur.deleted, countable: cur.countable,
        ...(child instanceof Y.XmlElement || child instanceof Y.XmlText ? { subtree: serializeSubtreeForShellCheck(child, excisedTextNodes) } : {}),
      });
      cur = cur.right;
    }
    const plan = callBlockCore<{ insertions: Array<{ index: number; kind: "clone" | "materialize"; savedKey?: string; spec?: YjsSerializedXmlNode }>; shellLiveIndices: number[] }>(
      planRestoreDroppedChildrenJson,
      {
        items, savedChildKeys: savedChildren ? [...savedChildren.keys()] : [],
        savedChildSpecs: savedSpecs ? Object.fromEntries(savedSpecs.entries()) : {},
        context, beforeStateVector: beforeSvPairs, frameDeletedIds,
      },
    );
    const shellsToDelete = plan.shellLiveIndices.map((idx) => containerArr[idx]).filter(Boolean);
    for (const ins of plan.insertions) {
      const node = ins.kind === "materialize" && ins.spec ? materializeDeletedXmlNode(ins.spec) : ins.savedKey ? savedChildren?.get(ins.savedKey) : undefined;
      if (node) { container.insert(ins.index, [node]); restoredAny = true; }
    }
    for (const shell of shellsToDelete) {
      const idx = container.toArray().indexOf(shell as Y.XmlElement | Y.XmlText);
      if (idx !== -1) { container.delete(idx, 1); restoredAny = true; }
    }
  }

  const liveElements = [...liveContainers].filter((c): c is Y.XmlElement => c instanceof Y.XmlElement);
  if (liveElements.length > 0) {
    const attrPlan = callBlockCore<{ ops: Array<{ elementIndex: number; op: "set" | "remove"; key: string; value?: unknown }> }>(planRestoreElementAttrsJson, {
      elements: liveElements.map((el) => {
        const elItem = (el as unknown as { _item?: { readonly id: { readonly client: number; readonly clock: number } } | null })._item;
        const savedAttrs = snapshot.elementAttrsByNode.get(el);
        const rawMap = readXmlElementMap(el);
        const currentAttrs: Record<string, unknown> = {};
        if (rawMap) {
          for (const key of rawMap.keys()) {
            const cur = readXmlElementAttrValue(el, key);
            currentAttrs[key] = { present: cur.present, value: cur.value, hasHead: cur.head !== null, headDeleted: cur.head?.deleted ?? false, headClient: cur.head?.id.client ?? 0, headClock: cur.head?.id.clock ?? 0, headLength: cur.head?.length ?? 1 };
          }
        }
        return { hasItem: elItem != null, itemClient: elItem?.id.client ?? 0, itemClock: elItem?.id.clock ?? 0, hasSavedAttrs: savedAttrs !== undefined, savedAttrs: savedAttrs ? Object.fromEntries(savedAttrs.entries()) : {}, currentAttrs };
      }),
      context, beforeStateVector: beforeSvPairs, frameDeletedIds,
    });
    for (const op of attrPlan.ops) {
      const el = liveElements[op.elementIndex]!;
      if (op.op === "set") setXmlElementAttrRaw(el, op.key, op.value);
      else el.removeAttribute(op.key);
      restoredAny = true;
    }
  }

  const liveNodesAfter: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, liveNodesAfter);
  for (const node of liveNodesAfter) {
    const savedRanges = snapshot.rangesByNode.get(node) ?? [];
    const insPlan = callBlockCore<{ insertions: Array<{ offset: number; str: string; attrs?: Record<string, unknown> }> }>(planRestoreTextInsertionsJson, { items: serializeTextItems(node), savedRanges, context });
    for (const ins of insPlan.insertions) { node.insert(ins.offset, ins.str, ins.attrs); restoredAny = true; }
    const fmtPlan = callBlockCore<{ formatReverts: Array<{ offset: number; length: number; attrs: Record<string, unknown> }> }>(planRestoreTextFormatsJson, { items: serializeTextItems(node), savedRanges, context, beforeStateVector: beforeSvPairs, frameDeletedIds });
    for (const rev of fmtPlan.formatReverts) { node.format(rev.offset, rev.length, rev.attrs); restoredAny = true; }
  }
  return restoredAny;
}

function collectLiveContainerItemRanges(container: Y.XmlFragment | Y.XmlElement, out: YjsDeletedIdTuple[]): void {
  let cur = firstYjsItem(container);
  while (cur) {
    if (!cur.deleted && cur.countable) {
      out.push([cur.id.client, cur.id.clock, cur.length]);
      const child = cur.content?.type;
      if (child instanceof Y.XmlElement) collectLiveContainerItemRanges(child, out);
    }
    cur = cur.right;
  }
}

function classifyYjsRecoveryOps(doc: Y.Doc, fragment: Y.XmlFragment): { readonly live: string[]; readonly invalidated: ReadonlySet<string> } {
  const map = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
  if (map.size === 0) return { live: [], invalidated: new Set() };
  const entries: Array<Record<string, unknown>> = [];
  map.forEach((rawValue, opId) => {
    if (!opId || typeof rawValue !== "object" || rawValue === null) return;
    const rec = rawValue as { startRel?: unknown; endRel?: unknown; text?: unknown; revoked?: unknown; createdRange?: unknown; formatChanges?: unknown; attrChanges?: unknown };
    const startBytes = toUint8Array(rec.startRel), endBytes = toUint8Array(rec.endRel);
    let liveText: string | null = null;
    if (typeof rec.text === "string" && rec.text.length > 0 && startBytes && endBytes) {
      try {
        const absStart = Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(startBytes), doc);
        const absEnd = Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(endBytes), doc);
        if (absStart && absEnd) liveText = readYjsRangeText(fragment, absStart.type, absStart.index, absEnd.type, absEnd.index);
      } catch { liveText = null; }
    }
    entries.push({ opId, revoked: rec.revoked === true, text: typeof rec.text === "string" ? rec.text : "", hasAnchors: Boolean(startBytes && endBytes), liveText, createdRange: rec.createdRange ?? null, formatChanges: rec.formatChanges ?? null, attrChanges: rec.attrChanges ?? null });
  });
  const liveContainerItems: YjsDeletedIdTuple[] = [];
  collectLiveContainerItemRanges(fragment, liveContainerItems);
  const textNodes: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, textNodes);
  const liveContainers = new Set<Y.XmlFragment | Y.XmlElement>();
  collectLiveContainers(fragment, liveContainers);
  const liveElementAttrs: Record<string, Record<string, { present: boolean; value: unknown }>> = {};
  for (const c of liveContainers) {
    if (!(c instanceof Y.XmlElement)) continue;
    const id = (c as unknown as { _item?: { readonly id: { readonly client: number; readonly clock: number } } | null })._item?.id;
    if (!id) continue;
    const rawMap = readXmlElementMap(c);
    const attrs: Record<string, { present: boolean; value: unknown }> = {};
    if (rawMap) for (const key of rawMap.keys()) { const cur = readXmlElementAttrValue(c, key); attrs[key] = { present: cur.present, value: cur.value }; }
    liveElementAttrs[`${id.client}:${id.clock}`] = attrs;
  }
  const res = callBlockCore<{ live: string[]; invalidated: string[] }>(classifyYjsRecoveryOpsJson, {
    entries, liveContainerItems, liveTextNodes: textNodes.map((n) => serializeTextItems(n)), liveElementAttrs,
  });
  return { live: res.live, invalidated: new Set(res.invalidated) };
}

function clearYjsRecoveryOps(doc: Y.Doc, opIds: readonly string[]): void {
  if (opIds.length === 0) return;
  const map = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
  const existing = opIds.filter((id) => map.has(id));
  if (existing.length > 0) doc.transact(() => { for (const id of existing) map.delete(id); }, ORIGIN_EXTERNAL);
}

export class ChannelBlockSession {
  private doc: Y.Doc | null = null;
  private fragment: Y.XmlFragment | null = null;
  private committedIdentity?: ReturnType<typeof liveIdentity>;
  private awareness: awarenessProtocol.Awareness | null = null;
  private readonly clients = new Map<string, ChannelBlockSessionClient>();
  private readonly awarenessClientsByConn = new Map<string, Set<number>>();
  private committedBody = "";
  private committedCanonicalSource: string | null = null;
  private committedCanonicalCache = "";
  private lastNotifiedBody = "";
  private entityVersion = 0;
  private liveRev = 0;
  private unpersisted = false;
  private hasAttachments = false;
  private activeAgentStream: ActiveAgentBlockStream | null = null;
  private crdtEpoch = "";
  private dirty = false;
  private unnotifiedCommit = false;
  private lastFlushOutcomeState: ChannelBlockFlushOutcome = "none";
  private editEpoch = 0;
  // A single save can contain several authenticated peers' edits.
  private readonly pendingAuthors = new Map<string, ParagraphWriter>();
  private lastEditor: ChannelBlockSessionPrincipal | undefined;
  private lastEditorConnectionId: string | undefined;
  private pendingFlushRecoveryOps: ChannelBlockPendingFlushRecoveryOps | null = null;
  private readonly revokedYjsRecoveryOpIds = new Set<string>();
  private readonly pendingRevokedAnchorCandidates = new Map<string, DecodedRecoveryAnchorCandidate>();
  private readonly pendingOutOfOrderUpdates: Array<{ readonly update: Uint8Array; readonly clientId: string }> = [];
  private readonly pendingOutOfOrderResyncClients = new Set<string>();
  private loading: Promise<void> | null = null;
  private flushing: Promise<ChannelBlockCommitResult | null> | null = null;
  private persisting: Promise<void> | null = null;
  private persistPending = false;
  private onUpdateHandler: ((update: Uint8Array, origin: unknown) => void) | null = null;
  private onRecoveryOpsMapChangeHandler: ((event: Y.YMapEvent<unknown>) => void) | null = null;
  private bufferedBroadcastUpdates: Array<{ readonly update: Uint8Array; readonly origin: unknown }> | null = null;

  constructor(private readonly ports: ChannelBlockSessionPorts) {}

  get loaded(): boolean { return this.doc !== null; }
  get connectionCount(): number { return this.clients.size; }
  get hasPendingEdits(): boolean { return this.dirty; }
  get hasUnnotifiedCommit(): boolean { return this.unnotifiedCommit; }
  get lastFlushOutcome(): ChannelBlockFlushOutcome { return this.lastFlushOutcomeState; }
  get hasActiveAgentStream(): boolean { return this.activeAgentStream !== null; }
  get isUnpersisted(): boolean { return this.unpersisted; }
  get currentEditEpoch(): number { return this.editEpoch; }
  get currentEntityVersion(): number { return this.entityVersion; }
  get currentLiveRev(): number { return this.liveRev; }
  currentMarkdown(): string { return this.fragment ? readShardFragment(this.fragment) : ""; }

  private canonicalCommittedBody(): string {
    if (this.committedCanonicalSource !== this.committedBody) {
      this.committedCanonicalSource = this.committedBody;
      this.committedCanonicalCache = canonicalBlockBody(this.committedBody);
    }
    return this.committedCanonicalCache;
  }

  private matchesCommittedBody(markdown: string): boolean { return markdown === this.committedBody || markdown === this.canonicalCommittedBody(); }

  private readReconciledLatestLocal(persistedBody: string): { readonly rawLatestLocal: string; readonly latestLocal: string } {
    const rawLatestLocal = readShardFragment(this.fragment!);
    const reconciledLatest = reconcileUnresolvedAttachmentRefs(this.committedBody, rawLatestLocal, persistedBody);
    return { rawLatestLocal, latestLocal: this.matchesCommittedBody(reconciledLatest) ? this.committedBody : reconciledLatest };
  }

  private isDivergedFromPersisted(markdown: string, persistedBody: string): boolean {
    return markdown !== persistedBody && markdown !== canonicalBlockBody(persistedBody);
  }

  private reconcileFragmentAfterCommit(
    persistedBody: string,
    baseForMerge: string,
    epochBefore: number,
    isCreate: boolean,
  ): string {
    const { rawLatestLocal, latestLocal } = this.readReconciledLatestLocal(persistedBody);
    const reconcileAction = isCreate
      ? "adopt_persisted"
      : blockSessionPostCommitReconcileAction({
          persistedEqBody: persistedBody === baseForMerge,
          epochUnchanged: this.editEpoch === epochBefore && latestLocal === baseForMerge,
          latestEqBody: latestLocal === baseForMerge,
          latestEqPersisted: latestLocal === persistedBody,
        });
    let reconciled = persistedBody;
    if (reconcileAction === "noop") reconciled = latestLocal;
    else if (reconcileAction === "word_merge_prefer_live") {
      reconciled = normalizeBlockBody(mergePageConverging(`${baseForMerge}\n`, `${latestLocal}\n`, `${persistedBody}\n`, "ours").text);
    }
    if (reconciled !== rawLatestLocal) writeShardFragment(this.fragment!, reconciled, ORIGIN_EXTERNAL);
    this.committedIdentity = liveIdentity(this.fragment!);
    return reconciled;
  }

  shouldDeferIdleFlush(options?: { readonly allowTombstoneEmpty?: boolean }): boolean {
    if (!this.dirty || !this.fragment) return false;
    const live = this.currentMarkdown();
    if (hasNewUnresolvedAttachmentRef(this.committedBody, live)) return true;
    if (live.trim().length === 0) return !(options?.allowTombstoneEmpty === true && !this.hasAttachments && Boolean(this.ports.tombstoneBlock));
    const plan = resolveBlockFlushPlan("idle", this.committedBody, live);
    if (plan.action !== "commit") return true;
    return this.matchesCommittedBody(plan.holdsCommands ? normalizeBlockBody(plan.body) : plan.body);
  }

  hasIncompleteDeclaration(): boolean { return this.fragment ? hasIncompleteAgentDeclaration(this.currentMarkdown()) : false; }

  async ensureLoaded(principal?: ChannelBlockSessionPrincipal, persisted: ChannelBlockPersistedState | null = null, prefetchedHead?: ChannelBlockLoadedHead | null): Promise<void> {
    if (this.doc) return;
    if (!persisted && !principal && !prefetchedHead) throw new Error("ChannelBlockSession requires a principal when loading without persisted state");
    if (!this.loading) {
      this.loading = (async () => {
        const doc = new Y.Doc();
        const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
        const awareness = new awarenessProtocol.Awareness(doc);
        clearInterval(awareness._checkInterval);
        awareness.setLocalState(null);
        if (persisted) {
          Y.applyUpdate(doc, persisted.update, ORIGIN_HYDRATE);
          this.crdtEpoch = persisted.crdtEpoch || crypto.randomUUID();
          this.committedBody = normalizeBlockBody(persisted.committedBody);
          this.lastNotifiedBody = normalizeBlockBody(persisted.lastNotifiedBody ?? persisted.committedBody);
          this.entityVersion = persisted.entityVersion; this.liveRev = 0; this.unpersisted = false;
          this.hasAttachments = persisted.hasAttachments === true || prefetchedHead?.hasAttachments === true;
          this.dirty = persisted.dirty;
          this.unnotifiedCommit = persisted.unnotifiedCommit === true || this.lastNotifiedBody !== this.committedBody;
          this.lastEditor = persisted.lastEditor;
          if (persisted.dirty) for (const author of persisted.pendingAuthors ?? []) this.pendingAuthors.set(author.userId, author);
          const hydrated = callBlockCore<{
            pendingFlushRecoveryOps: ChannelBlockPendingFlushRecoveryOps | null; revokedRecoveryOpIds: string[];
            pendingRevokedAnchorCandidates: ChannelBlockPersistedRevokedAnchorCandidate[]; pendingOutOfOrderUpdates: ChannelBlockPersistedOutOfOrderUpdate[];
          }>(hydratePersistedRecoveryStateJson, {
            pendingFlushRecoveryOps: persisted.pendingFlushRecoveryOps ?? null, revokedRecoveryOpIds: persisted.revokedRecoveryOpIds ?? [],
            pendingRevokedAnchorCandidates: persisted.pendingRevokedAnchorCandidates ?? [], pendingOutOfOrderUpdates: persisted.pendingOutOfOrderUpdates ?? [],
          });
          this.pendingFlushRecoveryOps = hydrated.pendingFlushRecoveryOps;
          this.revokedYjsRecoveryOpIds.clear();
          for (const id of hydrated.revokedRecoveryOpIds) this.revokedYjsRecoveryOpIds.add(id);
          this.pendingRevokedAnchorCandidates.clear();
          for (const c of hydrated.pendingRevokedAnchorCandidates) this.pendingRevokedAnchorCandidates.set(c.idKey, hydrateCandidateFromJson(c));
          this.pendingOutOfOrderUpdates.length = 0; this.pendingOutOfOrderResyncClients.clear();
          for (const q of hydrated.pendingOutOfOrderUpdates) this.pendingOutOfOrderUpdates.push({ update: Uint8Array.from(q.update), clientId: q.clientId });
        } else {
          const head = prefetchedHead ?? await this.ports.loadBlock(principal!);
          const normalized = normalizeBlockBody(head.body);
          this.resetTransientState({ unpersisted: false, crdtEpoch: crypto.randomUUID() });
          if (head.crdtState) Y.applyUpdate(doc, head.crdtState, ORIGIN_HYDRATE);
          writeShardFragment(fragment, normalized, ORIGIN_HYDRATE);
          this.committedBody = normalized; this.lastNotifiedBody = normalized;
          this.entityVersion = head.entityVersion; this.hasAttachments = head.hasAttachments === true;
          this.pendingFlushRecoveryOps = null;
        }
        this.attachDocListeners(doc);
        this.doc = doc; this.fragment = fragment; this.committedIdentity = liveIdentity(fragment); this.awareness = awareness;
        if (!persisted || !persisted.crdtEpoch) await this.persistSnapshot();
      })();
      this.loading.catch(() => { this.loading = null; });
    }
    await this.loading;
  }

  private resetTransientState(options: { readonly unpersisted: boolean; readonly crdtEpoch: string }): void {
    this.crdtEpoch = options.crdtEpoch; this.committedBody = ""; this.committedCanonicalSource = null; this.committedCanonicalCache = "";
    this.lastNotifiedBody = ""; this.entityVersion = 0; this.liveRev = 0; this.unpersisted = options.unpersisted;
    this.pendingAuthors.clear();
    this.dirty = false; this.unnotifiedCommit = false; this.lastEditor = undefined;
    this.revokedYjsRecoveryOpIds.clear(); this.pendingRevokedAnchorCandidates.clear();
    this.pendingOutOfOrderUpdates.length = 0; this.pendingOutOfOrderResyncClients.clear();
  }

  ensureLoadedForCreate(): void {
    if (this.doc) return;
    const doc = new Y.Doc();
    const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
    const awareness = new awarenessProtocol.Awareness(doc);
    clearInterval(awareness._checkInterval);
    awareness.setLocalState(null);
    this.resetTransientState({ unpersisted: true, crdtEpoch: crypto.randomUUID() });
    this.attachDocListeners(doc);
    this.doc = doc; this.fragment = fragment; this.committedIdentity = liveIdentity(fragment); this.awareness = awareness;
  }

  private sendYjsSyncStep1(connectionId: string): void {
    if (!this.doc || !this.clients.has(connectionId)) return;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeSyncStep1(encoder, this.doc);
    this.ports.send(connectionId, encoding.toUint8Array(encoder));
  }

  private encodeYjsUpdateFrame(update: Uint8Array): Uint8Array {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    return encoding.toUint8Array(encoder);
  }

  private broadcastYjsUpdate(update: Uint8Array, except?: string): void { this.ports.broadcast(this.encodeYjsUpdateFrame(update), except); }
  private sendYjsUpdate(connectionId: string, update: Uint8Array): void { this.ports.send(connectionId, this.encodeYjsUpdateFrame(update)); }

  private attachDocListeners(doc: Y.Doc): void {
    const onUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin === ORIGIN_HYDRATE) return;
      if (this.bufferedBroadcastUpdates !== null) { this.bufferedBroadcastUpdates.push({ update, origin }); return; }
      this.broadcastYjsUpdate(update, typeof origin === "string" && this.clients.has(origin) ? origin : undefined);
    };
    const recoveryOpsMap = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
    const onRecoveryOpsMapChange = (event: Y.YMapEvent<unknown>) => {
      if (event.transaction.origin === ORIGIN_EXTERNAL || event.transaction.origin === ORIGIN_HYDRATE) return;
      for (const [opId, change] of event.changes.keys.entries()) {
        if (change.action === "delete") this.revokedYjsRecoveryOpIds.add(opId);
        else if (change.action === "add" || change.action === "update") {
          const val = recoveryOpsMap.get(opId);
          if (val && typeof val === "object" && (val as { revoked?: unknown }).revoked === true) this.revokedYjsRecoveryOpIds.add(opId);
        }
      }
    };
    doc.on("update", onUpdate);
    recoveryOpsMap.observe(onRecoveryOpsMapChange);
    this.onUpdateHandler = onUpdate; this.onRecoveryOpsMapChangeHandler = onRecoveryOpsMapChange;
  }

  private computeAgentStreamBody(mode: BlockStreamMode, baseBody: string, streamedText: string): string {
    return normalizeBlockBody(combineAgentStreamBody(mode, baseBody, streamedText));
  }

  private buildStateFrame(payload: Record<string, unknown>): HumanChannelBlockStateMessage {
    return callBlockCore<HumanChannelBlockStateMessage>(buildStreamingStateFrameJson, { channelId: this.ports.channelId, blockId: this.ports.blockId, ...payload });
  }

  expireStaleAgentStream(now = Date.now()): boolean {
    const stream = this.activeAgentStream;
    if (!stream || !isAgentStreamExpired(now, stream.lastActivityAt)) return false;
    this.abortAgentStream({ ownerId: stream.ownerId });
    return true;
  }

  private guardAgentStreamOp(ownerId: string, op: "open" | "delta" | "close" | "abort", incomingSeq?: number): "apply" | "duplicate" | ChannelBlockAgentStreamStepResult {
    const loaded = Boolean(this.doc && this.fragment);
    if (loaded && op === "open") this.expireStaleAgentStream();
    const plan = loaded
      ? blockStreamDoOpPlan({ hasActiveStream: this.activeAgentStream !== null, sameOwner: this.activeAgentStream?.ownerId === ownerId, op, incomingSeq, lastSeq: this.activeAgentStream?.lastSeq ?? 0 })
      : "apply";
    const res = callBlockCore<{ decision: "apply" | "duplicate" | "reject"; code?: string; error?: string }>(evaluateAgentStreamGuardJson, { loaded, plan });
    return res.decision === "reject" ? { ok: false, code: res.code, error: res.error } : res.decision;
  }

  private computeSafeLocalBody(incomingBody: string): string {
    const reconciledLocal = reconcileUnresolvedAttachmentRefs(this.committedBody, readShardFragment(this.fragment!), incomingBody);
    if (this.matchesCommittedBody(reconciledLocal) || hasNewUnresolvedAttachmentRef(this.committedBody, reconciledLocal)) return this.committedBody;
    const landed = landedCommandProjection(this.committedBody, reconciledLocal);
    if (landed === null) return this.committedBody;
    const projected = landed !== reconciledLocal ? normalizeBlockBody(landed) : reconciledLocal;
    return this.matchesCommittedBody(projected) ? this.committedBody : projected;
  }

  private emitExternalSyncNotice(entityVersion: number, authorLabel: string): void {
    this.ports.broadcast(encodeCoreBlockNotice({ type: "external_sync", blockId: this.ports.blockId, entityVersion, authorLabel, hadConflict: false }));
  }

  openAgentStream(input: ChannelBlockAgentStreamOpenInput): ChannelBlockAgentStreamStepResult {
    const guard = this.guardAgentStreamOp(input.ownerId, "open");
    if (guard !== "apply") return guard === "duplicate" ? { ok: true, duplicate: true } : guard;
    const active = this.activeAgentStream, initialText = input.initialText ?? "", now = Date.now();
    const plan = callBlockCore<{
      ok: boolean; resetLastSeq?: boolean; code?: string; error?: string; liveRevSeed?: number;
      streamEntityVersion?: number; since?: number; authorLabel?: string; baseBodySource?: "active" | "empty" | "input" | "committed"; lastSeq?: number;
    }>(planAgentStreamOpenJson, {
      hasActive: active !== null, activeMode: active?.mode ?? "", activeStreamedText: active?.streamedText ?? "",
      activeEntityVersion: active?.entityVersion ?? 0, activeSince: active?.since ?? now, mode: input.mode,
      authorLabel: input.authorLabel, initialText, hasBaseBody: typeof input.baseBody === "string",
      currentEntityVersion: this.entityVersion, currentLiveRev: this.liveRev,
      expectedEntityVersion: input.expectedEntityVersion ?? null, minLiveRev: input.minLiveRev ?? null,
      initialSeq: input.initialSeq ?? 0, since: input.since ?? now, nowMs: now,
    });
    if (!plan.ok) {
      if (plan.resetLastSeq && active) active.lastSeq = null;
      return { ok: false, code: plan.code, error: plan.error };
    }
    const baseBody = plan.baseBodySource === "active" ? active!.baseBody : plan.baseBodySource === "empty" ? "" : normalizeBlockBody(plan.baseBodySource === "input" ? input.baseBody! : this.committedBody);
    const nextAgentBody = this.computeAgentStreamBody(input.mode, baseBody, initialText);
    this.liveRev = blockStreamNextLiveRev(plan.liveRevSeed!);
    const placement = active?.placement ?? input.placement, from = active?.from ?? input.from;
    this.activeAgentStream = {
      ownerId: input.ownerId, authorLabel: plan.authorLabel!, mode: input.mode, baseBody, entityVersion: plan.streamEntityVersion!,
      streamedText: initialText, lastSeq: plan.lastSeq!, lastKeyframeAt: now, lastKeyframeLiveRev: this.liveRev, lastActivityAt: now,
      ...(placement ? { placement } : {}), ...(from ? { from } : {}), since: plan.since!,
    };
    return {
      ok: true,
      stateFrame: this.buildStateFrame({
        entityVersion: this.activeAgentStream.entityVersion, liveRev: this.liveRev, status: "streaming", body: nextAgentBody,
        from: this.activeAgentStream.from ?? null, placement: this.activeAgentStream.placement ?? null, since: this.activeAgentStream.since,
      }),
    };
  }

  applyAgentStreamDelta(input: { readonly ownerId: string; readonly seq: number; readonly append: string }): ChannelBlockAgentStreamStepResult {
    const guard = this.guardAgentStreamOp(input.ownerId, "delta", input.seq);
    if (guard === "duplicate") return { ok: true, duplicate: true };
    if (guard !== "apply") return guard;
    const stream = this.activeAgentStream!, prevLiveRev = this.liveRev;
    const prevAgentBody = this.computeAgentStreamBody(stream.mode, stream.baseBody, stream.streamedText);
    const nextStreamed = stream.streamedText + input.append;
    const nextAgentBody = this.computeAgentStreamBody(stream.mode, stream.baseBody, nextStreamed);
    const nextLiveRev = blockStreamNextLiveRev(this.liveRev), now = Date.now();
    const plan = callBlockCore<{ ok: boolean; code?: string; error?: string; updateKeyframe?: boolean; stateFrame?: HumanChannelBlockStateMessage }>(planAgentStreamDeltaJson, {
      channelId: this.ports.channelId, blockId: this.ports.blockId, entityVersion: stream.entityVersion, prevLiveRev, nextLiveRev,
      hasLastSeq: stream.lastSeq !== null, lastSeq: stream.lastSeq ?? 0, incomingSeq: input.seq, prevAgentBody, nextAgentBody,
      lastKeyframeAt: stream.lastKeyframeAt, lastKeyframeLiveRev: stream.lastKeyframeLiveRev, nowMs: now,
      from: stream.from ?? null, placement: stream.placement ?? null, since: stream.since,
    });
    if (!plan.ok) return { ok: false, code: plan.code, error: plan.error };
    stream.streamedText = nextStreamed; stream.lastSeq = input.seq; this.liveRev = nextLiveRev; stream.lastActivityAt = now;
    if (plan.updateKeyframe) { stream.lastKeyframeAt = now; stream.lastKeyframeLiveRev = this.liveRev; }
    return { ok: true, stateFrame: plan.stateFrame };
  }

  private async runSerializedCommit<T>(work: () => Promise<T>): Promise<T> {
    while (this.flushing) await this.flushing.catch(() => null);
    const task = work(), tracked = task.then(() => null, () => null);
    this.flushing = tracked;
    try { return await task; } finally { if (this.flushing === tracked) this.flushing = null; }
  }

  async closeAgentStream(input: {
    readonly ownerId: string; readonly finalBody?: string;
    readonly commitStream: (args: { readonly isCreate: boolean; readonly convergedBody: string; readonly baseBody: string; readonly placement?: BlockStreamPlacement; readonly recoveryOpIds?: readonly string[] }) => Promise<ChannelBlockAgentStreamCommitReceipt>;
  }): Promise<ChannelBlockAgentStreamCloseResult> {
    return this.runSerializedCommit(async (): Promise<ChannelBlockAgentStreamCloseResult> => {
      const guard = this.guardAgentStreamOp(input.ownerId, "close");
      if (guard !== "apply") return guard === "duplicate" ? { ok: true, duplicate: true } : guard;
      const stream = this.activeAgentStream!, isCreate = this.unpersisted;
      const targetAgentBody = this.computeAgentStreamBody(stream.mode, stream.baseBody, typeof input.finalBody === "string" ? input.finalBody : stream.streamedText);
      const safeLocalForCommit = isCreate ? this.committedBody : this.computeSafeLocalBody(targetAgentBody);
      const canonicalStreamBase = !isCreate && safeLocalForCommit !== stream.baseBody ? canonicalBlockBody(stream.baseBody) : stream.baseBody;
      const prePlan = callBlockCore<{ ok: boolean; code?: string; error?: string; finalStreamedText?: string; humanMovedPastBase?: boolean; mergeStrategy?: "target" | "append_local" | "three_way_merge" }>(
        planAgentStreamClosePreJson,
        { hasLastSeq: stream.lastSeq !== null, streamedText: stream.streamedText, hasFinalBody: typeof input.finalBody === "string", finalBody: input.finalBody ?? "", isCreate, streamMode: stream.mode, streamBaseBody: stream.baseBody, canonicalStreamBase, safeLocalForCommit },
      );
      if (!prePlan.ok) return { ok: false, code: prePlan.code, error: prePlan.error };
      let convergedBody = targetAgentBody;
      if (prePlan.mergeStrategy === "append_local") {
        convergedBody = this.computeAgentStreamBody("append", safeLocalForCommit, prePlan.finalStreamedText!);
      } else if (prePlan.mergeStrategy === "three_way_merge") {
        let merged = mergePageConverging(`${stream.baseBody}\n`, `${safeLocalForCommit}\n`, `${targetAgentBody}\n`, "ours");
        if (merged.overlaps > 0 && canonicalStreamBase !== stream.baseBody) {
          merged = mergePageConverging(`${canonicalStreamBase}\n`, `${canonicalBlockBody(safeLocalForCommit)}\n`, `${canonicalBlockBody(targetAgentBody)}\n`, "ours");
        }
        if (merged.overlaps > 0) {
          const rollbackFrame = this.rollbackActiveAgentStream();
          return { ok: false, code: "edit_conflict_unmerged", error: "Concurrent edit conflicted with Agent stream", ...(rollbackFrame ? { stateFrame: rollbackFrame } : {}) };
        }
        convergedBody = normalizeBlockBody(merged.text);
      }
      const foldedRecoveryOpIds = !isCreate && prePlan.humanMovedPastBase ? this.collectLiveRecoveryOpIds(safeLocalForCommit) : [];
      const epochBefore = this.editEpoch;
      try {
        const receipt = await input.commitStream({
          isCreate, convergedBody, baseBody: isCreate ? stream.baseBody : this.committedBody,
          ...(stream.placement ? { placement: stream.placement } : {}),
          ...(foldedRecoveryOpIds.length > 0 ? { recoveryOpIds: foldedRecoveryOpIds } : {}),
        });
        if (foldedRecoveryOpIds.length > 0) this.clearSettledRecoveryOpIds(receipt.settledRecoveryOpIds ?? foldedRecoveryOpIds);
        const persistedBody = typeof receipt.body === "string" ? normalizeBlockBody(receipt.body) : convergedBody;
        if (!this.doc || !this.fragment) {
          const committedVer = blockStreamCommitVersion(this.entityVersion, Number(receipt.entityVersion ?? 1));
          return {
            ok: true, entityVersion: committedVer, ...(typeof receipt.sequence === "number" ? { sequence: receipt.sequence } : {}),
            body: persistedBody, ...(typeof receipt.notice === "string" ? { notice: receipt.notice } : {}),
            stateFrame: this.buildStateFrame({ entityVersion: committedVer, liveRev: 0, status: "persisted", body: persistedBody }),
          };
        }
        const reconciled = this.reconcileFragmentAfterCommit(persistedBody, safeLocalForCommit, epochBefore, isCreate);
        const nextVersion = blockStreamCommitVersion(this.entityVersion, typeof receipt.entityVersion === "number" ? receipt.entityVersion : this.entityVersion + 1);
        this.committedBody = persistedBody; this.lastNotifiedBody = persistedBody; this.entityVersion = nextVersion;
        this.liveRev = 0; this.unpersisted = false; this.unnotifiedCommit = false;
        this.dirty = this.isDivergedFromPersisted(reconciled, persistedBody);
        this.activeAgentStream = null;
        if (this.clients.size > 0) {
          await this.persistSnapshot();
          this.emitExternalSyncNotice(nextVersion, stream.authorLabel);
        } else if (this.ports.persist && (!isCreate || this.dirty)) {
          await this.persistSnapshot();
        }
        return {
          ok: true, entityVersion: nextVersion, ...(typeof receipt.sequence === "number" ? { sequence: receipt.sequence } : {}),
          body: persistedBody, ...(typeof receipt.notice === "string" ? { notice: receipt.notice } : {}),
          stateFrame: this.buildStateFrame({ entityVersion: nextVersion, liveRev: 0, status: "persisted", body: persistedBody }),
        };
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : "commit_failed";
        const message = error instanceof Error ? error.message : "Failed to commit block stream";
        const rollbackFrame = this.rollbackActiveAgentStream();
        return { ok: false, code, error: message, ...(rollbackFrame ? { stateFrame: rollbackFrame } : {}) };
      }
    });
  }

  abortAgentStream(input: { readonly ownerId: string }): ChannelBlockAgentStreamStepResult {
    const guard = this.guardAgentStreamOp(input.ownerId, "abort");
    if (guard !== "apply") return guard === "duplicate" ? { ok: true, duplicate: true } : guard;
    const stateFrame = this.rollbackActiveAgentStream();
    return { ok: true, ...(stateFrame ? { stateFrame } : {}) };
  }

  private rollbackActiveAgentStream(): HumanChannelBlockStateMessage | undefined {
    const stream = this.activeAgentStream;
    if (!stream || !this.doc || !this.fragment) return undefined;
    this.activeAgentStream = null;
    const plan = callBlockCore<{ nextLiveRev: number; shouldHibernate: boolean; stateFrame: HumanChannelBlockStateMessage }>(planAgentStreamRollbackJson, {
      channelId: this.ports.channelId, blockId: this.ports.blockId, unpersisted: this.unpersisted, clientsCount: this.clients.size,
      currentEntityVersion: this.entityVersion, streamEntityVersion: stream.entityVersion,
      nextLiveRev: blockStreamNextLiveRev(this.liveRev), committedBody: this.committedBody,
    });
    this.liveRev = plan.nextLiveRev;
    if (this.unpersisted) { if (plan.shouldHibernate) this.hibernate(); return plan.stateFrame; }
    this.dirty = !this.matchesCommittedBody(readShardFragment(this.fragment));
    return plan.stateFrame;
  }

  private collectLiveRecoveryOpIds(body: string, explicitRecoveryOpIds?: readonly string[]): string[] {
    if (!this.doc || !this.fragment) return [];
    const { live, invalidated } = classifyYjsRecoveryOps(this.doc, this.fragment);
    const res = callBlockCore<{ opIds: string[]; pendingFlushRecoveryOps: ChannelBlockPendingFlushRecoveryOps | null }>(collectLiveRecoveryOpIdsJson, {
      body, liveYjsOpIds: live, invalidatedYjsOpIds: [...invalidated], revokedYjsOpIds: [...this.revokedYjsRecoveryOpIds],
      hasExplicit: explicitRecoveryOpIds !== undefined, explicitRecoveryOpIds: explicitRecoveryOpIds ?? [], pendingFlushRecoveryOps: this.pendingFlushRecoveryOps,
    });
    this.pendingFlushRecoveryOps = res.pendingFlushRecoveryOps;
    return res.opIds;
  }

  private clearSettledRecoveryOpIds(settledIds: readonly string[]): void {
    if (settledIds.length === 0) return;
    this.pendingFlushRecoveryOps = callBlockCore<{ pendingFlushRecoveryOps: ChannelBlockPendingFlushRecoveryOps | null }>(
      clearSettledRecoveryOpIdsJson, { settledIds, pendingFlushRecoveryOps: this.pendingFlushRecoveryOps },
    ).pendingFlushRecoveryOps;
    if (this.doc) clearYjsRecoveryOps(this.doc, settledIds);
  }

  private advanceEntityVersion(nextVersion: number): void {
    if (nextVersion > this.entityVersion) { this.entityVersion = nextVersion; if (!this.activeAgentStream) this.liveRev = 0; }
  }

  async applyExternalMetadata(input: { readonly entityVersion?: number; readonly hasAttachments?: boolean }): Promise<{ applied: boolean }> {
    while (this.flushing) await this.flushing.catch(() => null);
    if (!this.doc || !this.fragment) return { applied: false };
    const plan = callBlockCore<{ changed: boolean; advanceVersion: boolean; nextEntityVersion: number; updateAttachments: boolean; nextHasAttachments: boolean }>(planExternalMetadataJson, {
      currentEntityVersion: this.entityVersion, currentHasAttachments: this.hasAttachments,
      hasInputVersion: typeof input.entityVersion === "number", inputVersion: input.entityVersion ?? 0,
      hasInputAttachments: typeof input.hasAttachments === "boolean", inputAttachments: input.hasAttachments === true,
    });
    if (plan.advanceVersion) this.advanceEntityVersion(plan.nextEntityVersion);
    if (plan.updateAttachments) this.hasAttachments = plan.nextHasAttachments;
    if (plan.changed) await this.persistSnapshot();
    return { applied: plan.changed };
  }

  connect(client: ChannelBlockSessionClient, options?: { resumed?: boolean }): void {
    if (!this.doc || !this.awareness) throw new Error("ChannelBlockSession must be loaded before connecting clients");
    this.clients.set(client.id, client);
    this.awarenessClientsByConn.set(client.id, new Set());
    if (options?.resumed) return;
    this.ports.send(client.id, encodeCoreBlockNotice({ type: "session", channelId: this.ports.channelId, blockId: this.ports.blockId, canEdit: client.canEdit, entityVersion: this.entityVersion, crdtEpoch: this.crdtEpoch }));
    this.sendYjsSyncStep1(client.id);
    const peerIds = Array.from(this.awareness.getStates().keys());
    if (peerIds.length > 0) {
      const awarenessEncoder = encoding.createEncoder();
      encoding.writeVarUint(awarenessEncoder, CHANNEL_BLOCK_YJS_MSG_AWARENESS);
      encoding.writeVarUint8Array(awarenessEncoder, awarenessProtocol.encodeAwarenessUpdate(this.awareness, peerIds));
      this.ports.send(client.id, encoding.toUint8Array(awarenessEncoder));
    }
  }

  receive(connectionId: string, bytes: Uint8Array): Promise<void> | void {
    const client = this.clients.get(connectionId);
    if (!client || !this.doc || !this.awareness) return;
    const decoder = decoding.createDecoder(bytes);
    const kind = decoding.readVarUint(decoder);
    if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) return this.handleSyncFrame(client, decoder);
    if (kind === CHANNEL_BLOCK_YJS_MSG_AWARENESS) { this.handleAwarenessFrame(connectionId, decoding.readVarUint8Array(decoder)); return; }
    if (kind === CHANNEL_BLOCK_YJS_MSG_FLUSH) {
      if (!client.canEdit) {
        this.ports.send(connectionId, encodeCoreBlockNotice({ type: "error", code: "channel_write_forbidden", message: "Write permission is required to save edits" }));
        return;
      }
      const rawText = decoding.readVarString(decoder);
      let parsedJson: unknown;
      try { parsedJson = rawText ? JSON.parse(rawText) : {}; }
      catch { this.ports.send(connectionId, encodeCoreBlockNotice({ type: "error", code: "invalid_flush_payload", message: "Flush payload must be valid JSON" })); return; }
      const payload = parseChannelBlockYjsFlushPayload(parsedJson);
      if (!payload) {
        this.ports.send(connectionId, encodeCoreBlockNotice({ type: "error", code: "invalid_flush_payload", message: "Invalid flush payload" }));
        return;
      }
      return this.flush({
        principal: client.principal, initiatorConnectionId: connectionId, reason: payload.reason,
        ...(payload.invocationSelections !== undefined ? { invocationSelections: payload.invocationSelections } : {}),
        ...(payload.commandId !== undefined ? { commandId: payload.commandId } : {}),
        ...(payload.expectedEntityVersion !== undefined ? { expectedEntityVersion: payload.expectedEntityVersion } : {}),
        ...(payload.recoveryOpIds !== undefined ? { recoveryOpIds: payload.recoveryOpIds } : {}),
      }).then(() => undefined);
    }
  }

  private buildMergedPendingPreSyncSnapshot(doc: Y.Doc, frag: Y.XmlFragment, combined: Uint8Array): PreSyncFragmentSnapshot | null {
    if (this.revokedYjsRecoveryOpIds.size === 0 || this.pendingRevokedAnchorCandidates.size === 0) return null;
    const revokedDeletedRanges = callBlockCore<YjsDeletedIdTuple[]>(filterRevokedDeletedRangesJson, {
      revokedOpIds: [...this.revokedYjsRecoveryOpIds],
      candidates: [...this.pendingRevokedAnchorCandidates.values()].map((c) => ({ directOpId: c.directOpId, deletedIds: c.deletedIds ?? null })),
    });
    if (revokedDeletedRanges.length === 0) return null;
    const baseSnap = capturePreSyncFragmentSnapshot(frag);
    const scratch = new Y.Doc({ gc: false });
    try {
      Y.applyUpdate(scratch, Y.encodeStateAsUpdate(doc));
      Y.applyUpdate(scratch, combined);
      const scratchFrag = scratch.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
      const enrichedSpecs = new Map<Y.XmlFragment | Y.XmlElement, Map<string, YjsSerializedXmlNode>>();
      for (const [container, map] of baseSnap.childSpecsByContainer.entries()) enrichedSpecs.set(container, new Map(map));
      const liveRootSpecs = enrichedSpecs.get(frag);
      if (liveRootSpecs) {
        let scCur = firstYjsItem(scratchFrag);
        while (scCur) {
          const key = `${scCur.id.client}:${scCur.id.clock}`;
          if (scCur.deleted && scCur.countable && liveRootSpecs.has(key) && revokedDeletedRanges.some(([dc, dk, dl]) => dc === scCur!.id.client && scCur!.id.clock >= dk && scCur!.id.clock <= dk + dl - 1)) {
            const child = scCur.content?.type;
            if (child instanceof Y.XmlElement || child instanceof Y.XmlText) {
              liveRootSpecs.set(key, serializeLiveXmlNodeForPreSync(child, [scCur.id.client, scCur.id.clock], toYjsMarkTuple(scCur.origin), toYjsMarkTuple(scCur.rightOrigin), revokedDeletedRanges));
            }
          }
          scCur = scCur.right;
        }
      }
      return { ...baseSnap, childSpecsByContainer: enrichedSpecs };
    } finally { scratch.destroy(); }
  }

  private processNewlyIntegratedRevokedAnchors(
    doc: Y.Doc, frag: Y.XmlFragment, preSyncSnapshot: PreSyncFragmentSnapshot | null,
    beforeStateVector: ReadonlyMap<number, number> | null, frameDeletedIds: readonly YjsDeletedIdTuple[],
  ): boolean {
    if (this.pendingRevokedAnchorCandidates.size === 0) return false;
    const svAfter = Y.decodeStateVector(Y.encodeStateVector(doc));
    const { newlyIntegratedKeys } = callBlockCore<{ newlyIntegratedKeys: string[] }>(partitionIntegratedCandidatesJson, {
      stateVector: [...svAfter.entries()],
      candidates: [...this.pendingRevokedAnchorCandidates.values()].map((c) => ({ idKey: c.idKey, client: c.client, clock: c.clock })),
    });
    const newlyIntegrated: DecodedRecoveryAnchorCandidate[] = [];
    for (const idKey of newlyIntegratedKeys) {
      const candidate = this.pendingRevokedAnchorCandidates.get(idKey);
      if (candidate) { newlyIntegrated.push(candidate); this.pendingRevokedAnchorCandidates.delete(idKey); }
    }
    const incomingRevokedAnchors = newlyIntegrated.length > 0 && this.revokedYjsRecoveryOpIds.size > 0
      ? resolveIncomingRevokedAnchors(doc, newlyIntegrated, this.revokedYjsRecoveryOpIds) : [];
    if (incomingRevokedAnchors.length === 0) return false;
    doc.transact(() => {
      const map = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
      const excisedTextNodes = new Set<Y.XmlText>();
      for (const anchor of incomingRevokedAnchors) {
        if (anchor.createdRange || (anchor.startBytes && anchor.endBytes)) {
          try {
            const excisedByIdentity = exciseYjsItemsByRelativeIdentity(frag, anchor, preSyncSnapshot, excisedTextNodes);
            if (!excisedByIdentity && !anchor.createdRange && anchor.startBytes && anchor.endBytes) {
              const startRel = Y.decodeRelativePosition(anchor.startBytes), endRel = Y.decodeRelativePosition(anchor.endBytes);
              const absStart = Y.createAbsolutePositionFromRelativePosition(startRel, doc);
              const absEnd = Y.createAbsolutePositionFromRelativePosition(endRel, doc);
              const liveText = absStart && absEnd ? readYjsRangeText(frag, absStart.type, absStart.index, absEnd.type, absEnd.index) : null;
              if (absStart && absEnd && shouldDeleteLegacyFallbackAnchor(
                excisedByIdentity, Boolean(anchor.createdRange),
                absStart.type instanceof Y.XmlText && (preSyncSnapshot?.rangesByNode.get(absStart.type)?.length ?? 0) > 0,
                Boolean(startRel.item && startRel.item.client !== anchor.anchorClient),
                liveText !== null, liveText ?? "", anchor.text,
              )) {
                if (absStart.type instanceof Y.XmlText) excisedTextNodes.add(absStart.type);
                if (absEnd.type instanceof Y.XmlText) excisedTextNodes.add(absEnd.type);
                deleteYjsRange(frag, absStart.type, absStart.index, absEnd.type, absEnd.index);
              }
            }
          } catch { /* Invalid relative anchor — still reinforce tombstone below. */ }
        }
        map.set(anchor.opId, { revoked: true });
      }
      if (preSyncSnapshot) {
        restorePreExistingContentDeletedByRevokedOp(frag, preSyncSnapshot, incomingRevokedAnchors, excisedTextNodes, { beforeStateVector, frameDeletedIds });
      }
    }, ORIGIN_EXTERNAL);
    return true;
  }

  private handleSyncFrame(client: ChannelBlockSessionClient, decoder: decoding.Decoder): Promise<void> | void {
    const doc = this.doc;
    if (!doc) return;
    const syncMessageType = decoding.peekVarUint(decoder);
    const isWriteUpdate = syncMessageType === syncProtocol.messageYjsSyncStep2 || syncMessageType === syncProtocol.messageYjsUpdate;
    if (isWriteUpdate && !client.canEdit) {
      this.ports.send(client.id, encodeCoreBlockNotice({ type: "error", code: "channel_write_forbidden", message: "Read-only viewers cannot edit this block" }));
      return;
    }

    const replyEncoder = encoding.createEncoder();
    encoding.writeVarUint(replyEncoder, CHANNEL_BLOCK_YJS_MSG_SYNC);
    const beforeState = isWriteUpdate ? Y.encodeStateVector(doc) : null;
    const revokedSizeBefore = this.revokedYjsRecoveryOpIds.size;
    const pendingCandidatesSizeBefore = this.pendingRevokedAnchorCandidates.size;
    const pendingOutOfOrderSizeBefore = this.pendingOutOfOrderUpdates.length;
    const rawFrameUpdate = isWriteUpdate ? peekSyncFrameRawUpdate(decoder) : null;
    const frameCandidates = rawFrameUpdate ? decodeRecoveryAnchorCandidates(rawFrameUpdate) : [];
    const frameDeletedIds = rawFrameUpdate ? decodeUpdateDeletedIds(rawFrameUpdate) : [];
    const beforeStateVector = beforeState ? Y.decodeStateVector(beforeState) : null;
    for (const candidate of frameCandidates) this.pendingRevokedAnchorCandidates.set(candidate.idKey, candidate);

    const preFlags = callBlockCore<{ checkOooDefer: boolean }>(planSyncFrameFlagsJson, {
      hasRawUpdate: Boolean(rawFrameUpdate && beforeStateVector), frameCandidatesLen: frameCandidates.length,
      frameDeletedLen: frameDeletedIds.length, oooLen: this.pendingOutOfOrderUpdates.length,
    });
    const shouldDeferOutOfOrder = preFlags.checkOooDefer && hasMissingUpdatePrerequisites(rawFrameUpdate!, beforeStateVector!);
    let unlockedMergedPending: { readonly update: Uint8Array; readonly clientId: string; readonly preSyncOverride: PreSyncFragmentSnapshot | null } | null = null;
    let pendingOutOfOrderMutated = false;

    if (shouldDeferOutOfOrder && rawFrameUpdate && beforeStateVector) {
      const copy = new Uint8Array(rawFrameUpdate);
      const isDuplicate = this.pendingOutOfOrderUpdates.some((q) => q.update.byteLength === copy.byteLength && q.update.every((b, idx) => b === copy[idx]));
      const existingIdx = isDuplicate ? -1 : this.pendingOutOfOrderUpdates.findIndex((q) => q.clientId === client.id);
      const merged = existingIdx !== -1 ? Y.mergeUpdates([this.pendingOutOfOrderUpdates[existingIdx]!.update, copy]) : null;
      const admit = callBlockCore<{ action: "noop" | "compact_in_place" | "push_new" | "resync_cap" }>(planOooQueueAdmissionJson, {
        isDuplicate, existingClientIdx: existingIdx, existingClientBytes: existingIdx !== -1 ? this.pendingOutOfOrderUpdates[existingIdx]!.update.byteLength : 0,
        queueLen: this.pendingOutOfOrderUpdates.length, totalBytes: this.pendingOutOfOrderUpdates.reduce((sum, q) => sum + q.update.byteLength, 0),
        incomingBytes: copy.byteLength, mergedBytes: merged?.byteLength ?? 0,
      });
      if (admit.action === "compact_in_place" && merged) { this.pendingOutOfOrderUpdates[existingIdx] = { update: merged, clientId: client.id }; pendingOutOfOrderMutated = true; }
      else if (admit.action === "push_new") { this.pendingOutOfOrderUpdates.push({ update: copy, clientId: client.id }); pendingOutOfOrderMutated = true; }
      else if (admit.action === "resync_cap") { this.pendingOutOfOrderResyncClients.add(client.id); this.sendYjsSyncStep1(client.id); }

      if (this.pendingOutOfOrderUpdates.length > 0 && this.fragment) {
        const readySubset = extractUnlockablePendingSubset(this.pendingOutOfOrderUpdates, beforeStateVector);
        if (readySubset.length > 0) {
          pendingOutOfOrderMutated = true;
          const combined = readySubset.length === 1 ? readySubset[0]!.update : Y.mergeUpdates(readySubset.map((q) => q.update));
          unlockedMergedPending = {
            update: combined,
            clientId: readySubset.every((q) => q.clientId === client.id) ? client.id : ORIGIN_EXTERNAL,
            preSyncOverride: this.buildMergedPendingPreSyncSnapshot(doc, this.fragment, combined),
          };
        }
      }
      if (!unlockedMergedPending) {
        const deferFlags = callBlockCore<{ persistDeferred: boolean }>(planSyncFrameFlagsJson, {
          pendingCandidatesLen: this.pendingRevokedAnchorCandidates.size, pendingCandidatesBefore: pendingCandidatesSizeBefore,
          oooLen: this.pendingOutOfOrderUpdates.length, oooBefore: pendingOutOfOrderSizeBefore, oooMutated: pendingOutOfOrderMutated,
        });
        return deferFlags.persistDeferred ? this.persistSnapshot() : undefined;
      }
    }

    const { bufferForRevocation: bufferForRevocationFilter } = callBlockCore<{ bufferForRevocation: boolean }>(planSyncFrameFlagsJson, {
      isWriteUpdate, revokedLen: this.revokedYjsRecoveryOpIds.size, pendingCandidatesLen: this.pendingRevokedAnchorCandidates.size,
      oooLen: this.pendingOutOfOrderUpdates.length, hasUnlockedMerged: unlockedMergedPending !== null,
    });
    const preSyncSnapshot = unlockedMergedPending?.preSyncOverride ?? (bufferForRevocationFilter && this.fragment ? capturePreSyncFragmentSnapshot(this.fragment) : null);
    const capturedUpdates: Array<{ readonly update: Uint8Array; readonly origin: unknown }> = [];
    if (bufferForRevocationFilter) this.bufferedBroadcastUpdates = capturedUpdates;
    let excisedAny = false, drainedOutOfOrderAny = unlockedMergedPending !== null;
    try {
      if (unlockedMergedPending) {
        Y.applyUpdate(doc, unlockedMergedPending.update, unlockedMergedPending.clientId);
        if (this.fragment && this.processNewlyIntegratedRevokedAnchors(doc, this.fragment, preSyncSnapshot, beforeStateVector, decodeUpdateDeletedIds(unlockedMergedPending.update))) excisedAny = true;
      } else {
        syncProtocol.readSyncMessage(decoder, replyEncoder, doc, client.id);
        if (encoding.length(replyEncoder) > 1) this.ports.send(client.id, encoding.toUint8Array(replyEncoder));
        if (this.fragment && this.processNewlyIntegratedRevokedAnchors(doc, this.fragment, preSyncSnapshot, beforeStateVector, frameDeletedIds)) excisedAny = true;
      }
      if (this.pendingOutOfOrderUpdates.length > 0 && this.fragment) {
        let progressed = true;
        while (progressed && this.pendingOutOfOrderUpdates.length > 0) {
          progressed = false;
          const currentSV = Y.decodeStateVector(Y.encodeStateVector(doc));
          const readyIdx = this.pendingOutOfOrderUpdates.findIndex((q) => !hasMissingUpdatePrerequisites(q.update, currentSV));
          let nextUpdate: Uint8Array | null = null, nextOrigin: string = ORIGIN_EXTERNAL;
          if (readyIdx !== -1) {
            const [ready] = this.pendingOutOfOrderUpdates.splice(readyIdx, 1);
            if (ready) { nextUpdate = ready.update; nextOrigin = ready.clientId; }
          } else if (this.pendingOutOfOrderUpdates.length >= 2) {
            const readySubset = extractUnlockablePendingSubset(this.pendingOutOfOrderUpdates, currentSV);
            if (readySubset.length > 0) {
              nextUpdate = readySubset.length === 1 ? readySubset[0]!.update : Y.mergeUpdates(readySubset.map((q) => q.update));
              nextOrigin = readySubset.every((q) => q.clientId === client.id) ? client.id : ORIGIN_EXTERNAL;
            }
          }
          if (!nextUpdate) break;
          drainedOutOfOrderAny = true; progressed = true;
          const queuedPreSync = this.buildMergedPendingPreSyncSnapshot(doc, this.fragment, nextUpdate) ?? capturePreSyncFragmentSnapshot(this.fragment);
          Y.applyUpdate(doc, nextUpdate, nextOrigin);
          if (this.processNewlyIntegratedRevokedAnchors(doc, this.fragment, queuedPreSync, currentSV, decodeUpdateDeletedIds(nextUpdate))) excisedAny = true;
        }
      }
      const postFlags = callBlockCore<{ resyncPendingClients: boolean }>(planSyncFrameFlagsJson, {
        resyncClientsCount: this.pendingOutOfOrderResyncClients.size, drainedAny: drainedOutOfOrderAny, oooLen: this.pendingOutOfOrderUpdates.length,
      });
      if (postFlags.resyncPendingClients) {
        const toResync = [...this.pendingOutOfOrderResyncClients];
        this.pendingOutOfOrderResyncClients.clear();
        for (const connId of toResync) this.sendYjsSyncStep1(connId);
      }
    } finally {
      if (bufferForRevocationFilter) this.bufferedBroadcastUpdates = null;
    }

    if (capturedUpdates.length > 0) {
      const { atomicBroadcast } = callBlockCore<{ atomicBroadcast: boolean }>(planSyncFrameFlagsJson, { excisedAny, drainedAny: drainedOutOfOrderAny });
      if (atomicBroadcast) {
        this.broadcastYjsUpdate(capturedUpdates.length === 1 ? capturedUpdates[0]!.update : Y.mergeUpdates(capturedUpdates.map((i) => i.update)), client.id);
        const corrections = capturedUpdates.filter((item) => item.origin !== client.id).map((item) => item.update);
        if (corrections.length > 0) this.sendYjsUpdate(client.id, corrections.length === 1 ? corrections[0]! : Y.mergeUpdates(corrections));
      } else {
        for (const item of capturedUpdates) this.broadcastYjsUpdate(item.update, typeof item.origin === "string" && this.clients.has(item.origin) ? item.origin : undefined);
      }
    }

    if (isWriteUpdate && beforeState) {
      const hasDiff = Y.encodeStateAsUpdate(doc, beforeState).byteLength > 2 && Boolean(this.fragment);
      const currentMd = hasDiff ? readShardFragment(this.fragment!) : "";
      if (hasDiff && this.pendingFlushRecoveryOps && this.pendingFlushRecoveryOps.body !== currentMd) this.pendingFlushRecoveryOps = null;
      const { action } = callBlockCore<{ action: "mark_dirty" | "clear_dirty_and_persist" | "persist_meta_only" | "noop" }>(planPostSyncWriteTransitionJson, {
        isWriteUpdate, hasDiff, matchesCommitted: hasDiff ? this.matchesCommittedBody(currentMd) : true, dirty: this.dirty,
        revokedGrew: this.revokedYjsRecoveryOpIds.size > revokedSizeBefore,
        candidatesChanged: this.pendingRevokedAnchorCandidates.size !== pendingCandidatesSizeBefore,
        oooChanged: this.pendingOutOfOrderUpdates.length !== pendingOutOfOrderSizeBefore,
      });
      if (action === "mark_dirty" || action === "clear_dirty_and_persist") {
        if (!this.dirty || action === "clear_dirty_and_persist") this.pendingAuthors.clear();
        if (action === "mark_dirty" && client.principal.kind !== "agent") {
          const { id, label } = client.principal;
          this.pendingAuthors.set(id, { kind: "user", userId: id, label });
        }
        this.dirty = action === "mark_dirty"; this.editEpoch += 1; this.lastEditor = client.principal; this.lastEditorConnectionId = client.id;
        return this.persistSnapshot();
      }
      if (action === "persist_meta_only") return this.persistSnapshot();
    }
  }

  private handleAwarenessFrame(connectionId: string, update: Uint8Array): void {
    if (!this.awareness) return;
    const before = new Set(this.awareness.getStates().keys());
    awarenessProtocol.applyAwarenessUpdate(this.awareness, update, connectionId);
    const tracked = this.awarenessClientsByConn.get(connectionId);
    if (tracked) {
      for (const id of this.awareness.getStates().keys()) if (!before.has(id) || tracked.has(id)) tracked.add(id);
      const dec = decoding.createDecoder(update);
      for (let i = 0, count = decoding.readVarUint(dec); i < count; i += 1) {
        const clientId = decoding.readVarUint(dec); decoding.readVarUint(dec);
        if (decoding.readVarString(dec) === "null") tracked.delete(clientId); else tracked.add(clientId);
      }
    }
    const relay = encoding.createEncoder();
    encoding.writeVarUint(relay, CHANNEL_BLOCK_YJS_MSG_AWARENESS);
    encoding.writeVarUint8Array(relay, update);
    this.ports.broadcast(encoding.toUint8Array(relay), connectionId);
  }

  async flush(options: ChannelBlockFlushOptions = {}): Promise<ChannelBlockCommitResult | null> {
    if (this.flushing) {
      await this.flushing;
      if (!blockSessionShouldRefillAfterWait(this.dirty, this.unnotifiedCommit, options.invocationSelections !== undefined)) return null;
    }
    const task = this.performFlush(options);
    this.flushing = task;
    try { return await task; } finally { if (this.flushing === task) this.flushing = null; }
  }

  private async performFlush(options: ChannelBlockFlushOptions): Promise<ChannelBlockCommitResult | null> {
    this.lastFlushOutcomeState = "none";
    if (!this.doc || !this.fragment) { this.lastFlushOutcomeState = "deferred"; return null; }
    const editor = options.principal ?? this.lastEditor, epochBefore = this.editEpoch, live = readShardFragment(this.fragment);
    if (hasNewUnresolvedAttachmentRef(this.committedBody, live)) { this.lastFlushOutcomeState = "deferred"; return null; }
    const flushReason: BlockFlushReason = options.reason ?? "pause";
    const policy = callBlockCore<{ commitReason: ChannelBlockYjsFlushReason; allowTombstoneEmpty: boolean; deferEmptyWhileEditing: boolean }>(
      planFlushPolicyJson, { reason: flushReason, hasAttachments: this.hasAttachments, hasTombstonePort: Boolean(this.ports.tombstoneBlock) },
    );
    let body = "";
    if (live.trim().length > 0) {
      const plan = resolveBlockFlushPlan(flushReason, this.committedBody, live);
      if (plan.action !== "commit") { this.lastFlushOutcomeState = "deferred"; return null; }
      body = plan.holdsCommands ? normalizeBlockBody(plan.body) : plan.body;
    }
    const action = blockSessionFlushAction({
      bodyEqCommitted: this.matchesCommittedBody(body), unnotifiedCommit: this.unnotifiedCommit,
      hasSelections: options.invocationSelections !== undefined, hasEditor: Boolean(editor), bodyBlank: body.trim().length === 0,
      epochUnchanged: this.editEpoch === epochBefore, allowTombstoneEmpty: policy.allowTombstoneEmpty, deferEmptyWhileEditing: policy.deferEmptyWhileEditing,
    });
    if (action === "skip_clear_dirty") { this.dirty = body !== live; this.lastFlushOutcomeState = "deferred"; return null; }
    if (action === "skip_keep_dirty") { this.lastFlushOutcomeState = "deferred"; return null; }
    if (action === "tombstone_empty") {
      if (!editor || !this.ports.tombstoneBlock) { this.lastFlushOutcomeState = "deferred"; return null; }
      const expectedEntityVersion = options.expectedEntityVersion ?? (this.entityVersion >= 1 ? this.entityVersion : undefined);
      try {
        if (options.expectedEntityVersion !== undefined && this.entityVersion >= 1 && options.expectedEntityVersion !== this.entityVersion) {
          throw Object.assign(new Error("Block version changed"), { code: "message_version_conflict", status: 409 });
        }
        await this.ports.tombstoneBlock({ principal: editor, reason: "recalled", ...(options.commandId !== undefined ? { commandId: options.commandId } : {}), ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}) });
        await this.applyExternalTombstone("recalled");
        this.lastFlushOutcomeState = "committed";
        return null;
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : "tombstone_failed";
        const message = error instanceof Error ? error.message : "Failed to delete empty block";
        const isPermanentRejection = isPermanentFlushError(error, false);
        this.lastFlushOutcomeState = isPermanentRejection ? "permanent_error" : "transient_error";
        if (this.doc && this.fragment) {
          if (isPermanentRejection) {
            if (readShardFragment(this.fragment).trim().length === 0 && this.committedBody.trim().length > 0) {
              writeShardFragment(this.fragment, this.committedBody, ORIGIN_EXTERNAL);
              this.dirty = false;
              await this.persistSnapshot();
            }
          } else { this.dirty = true; await this.persistSnapshot(); }
        }
        this.ports.broadcast(encodeCoreBlockNotice({ type: "error", code, message }));
        return null;
      }
    }
    if (action === "reject_empty") {
      this.lastFlushOutcomeState = "deferred";
      this.ports.broadcast(encodeCoreBlockNotice({ type: "error", code: "empty_block_body", message: "Block content cannot be empty" }));
      return null;
    }
    if (!editor) { this.lastFlushOutcomeState = "deferred"; return null; }

    const effectiveRecoveryOpIds = this.collectLiveRecoveryOpIds(body, options.recoveryOpIds);
    try {
      const diffPreviousBody = this.unnotifiedCommit && this.lastNotifiedBody !== body ? this.lastNotifiedBody : undefined;
      const identity = liveIdentity(this.fragment!);
      const changes = new LiveDocumentEdits(this.committedIdentity, identity);
      const liveAuthors = this.dirty ? Array.from(this.pendingAuthors.values()) : [];
      const committed = await this.ports.commitBlock({
        ...(liveAuthors.length ? { liveAuthors } : {}),
        ...(body === live && changes.edits.length ? { liveEdits: changes } : {}),
        principal: editor, body, baseBody: this.committedBody, reason: policy.commitReason,
        ...(diffPreviousBody !== undefined ? { diffPreviousBody } : {}),
        ...(options.invocationSelections !== undefined ? { invocationSelections: options.invocationSelections } : {}),
        ...(effectiveRecoveryOpIds.length > 0 ? { recoveryOpIds: effectiveRecoveryOpIds } : {}),
      });
      // Keep edits received while the write was in flight, including another
      // contribution by the same person. Failed writes never reach this point.
      for (const writer of liveAuthors) {
        if (this.pendingAuthors.get(writer.userId) === writer) this.pendingAuthors.delete(writer.userId);
      }
      if (effectiveRecoveryOpIds.length > 0) this.clearSettledRecoveryOpIds(committed.settledRecoveryOpIds ?? effectiveRecoveryOpIds);
      if (!this.doc || !this.fragment) return committed;
      const persistedBody = typeof committed.body === "string" ? normalizeBlockBody(committed.body) : body;
      const persistedEqBody = persistedBody === body;
      let reconciled = persistedBody;
      if (!persistedEqBody) {
        const latestLocal = readShardFragment(this.fragment);
        const reconcileAction = blockSessionPostCommitReconcileAction({
          persistedEqBody, epochUnchanged: this.editEpoch === epochBefore && latestLocal === body,
          latestEqBody: latestLocal === body, latestEqPersisted: latestLocal === persistedBody,
        });
        if (reconcileAction === "noop") reconciled = latestLocal;
        else if (reconcileAction === "word_merge_prefer_live") reconciled = normalizeBlockBody(mergePageConverging(`${body}\n`, `${latestLocal}\n`, `${persistedBody}\n`, "ours").text);
        if (reconciled !== latestLocal) writeShardFragment(this.fragment, reconciled, ORIGIN_EXTERNAL);
      }
      const liveDivergedFromPersisted = this.isDivergedFromPersisted(readShardFragment(this.fragment), persistedBody);
      this.dirty = blockSessionPostCommitDirty(persistedEqBody, !this.isDivergedFromPersisted(reconciled, persistedBody), this.editEpoch === epochBefore && !liveDivergedFromPersisted, liveDivergedFromPersisted) || liveDivergedFromPersisted || body !== live;
      this.committedIdentity = !this.isDivergedFromPersisted(live, persistedBody) ? identity : liveIdentity(this.fragment!);
      this.committedBody = persistedBody; this.lastNotifiedBody = persistedBody;
      this.advanceEntityVersion(committed.entityVersion); this.unnotifiedCommit = false;
      this.ports.broadcast(encodeCoreBlockNotice({
        type: "committed", blockId: this.ports.blockId, entityVersion: committed.entityVersion, body: persistedBody, editedAt: committed.editedAt,
        ...(committed.paragraphCoauthors ? { paragraphCoauthors: committed.paragraphCoauthors } : {}),
        ...(committed.editedBy ? { editedBy: committed.editedBy } : {}),
        ...(committed.wokenInstanceIds?.length ? { wokenInstanceIds: committed.wokenInstanceIds } : {}),
        ...(committed.settledRecoveryOpIds?.length ? { settledRecoveryOpIds: committed.settledRecoveryOpIds } : {}),
      }));
      if (this.clients.size > 0 || this.dirty) await this.persistSnapshot();
      this.lastFlushOutcomeState = "committed";
      return committed;
    } catch (error) {
      const rec = error && typeof error === "object" ? error as { code?: unknown; retryable?: unknown; status?: unknown; details?: Record<string, unknown> } : null;
      const errDetails = rec?.details;
      const settledIds = Array.isArray(errDetails?.settledRecoveryOpIds) ? errDetails.settledRecoveryOpIds.filter((s): s is string => typeof s === "string") : [];
      const errPlan = callBlockCore<{
        outcome: ChannelBlockFlushOutcome; isFailClosedConflict: boolean; advanceEntityVersion: boolean; nextEntityVersion: number;
        clearSettledOpIds: string[]; shouldRollbackDoc: boolean; rollbackTarget: string; errorNotice: ChannelBlockYjsNotice;
        delivery: "unicast" | "broadcast" | "none"; targetConnectionId: string;
      }>(planFlushCommitErrorJson, {
        code: typeof rec?.code === "string" ? rec.code : "", message: error instanceof Error ? error.message : "",
        hasRetryable: typeof rec?.retryable === "boolean", retryable: rec?.retryable === true,
        hasStatus: typeof rec?.status === "number", status: typeof rec?.status === "number" ? rec.status : 0,
        settledIds, effectiveRecoveryOpIds, hasCurrentEntityVersion: typeof errDetails?.currentEntityVersion === "number",
        currentEntityVersion: typeof errDetails?.currentEntityVersion === "number" ? errDetails.currentEntityVersion : 0,
        epochUnchanged: this.editEpoch === epochBefore, body, preConflictBaseBody: this.committedBody,
        serverCurrentBody: typeof errDetails?.currentBody === "string" ? normalizeBlockBody(errDetails.currentBody) : this.committedBody,
        initiatorConnectionId: options.initiatorConnectionId ?? "", lastEditorConnectionId: this.lastEditorConnectionId ?? "",
      });
      this.lastFlushOutcomeState = errPlan.outcome;
      if (errPlan.isFailClosedConflict && this.doc && this.fragment) {
        if (errPlan.advanceEntityVersion) this.advanceEntityVersion(errPlan.nextEntityVersion);
        if (errPlan.clearSettledOpIds.length > 0) this.clearSettledRecoveryOpIds(errPlan.clearSettledOpIds);
        if (errPlan.shouldRollbackDoc) {
          if (readShardFragment(this.fragment) !== errPlan.rollbackTarget) writeShardFragment(this.fragment, errPlan.rollbackTarget, ORIGIN_EXTERNAL);
          this.committedBody = errPlan.rollbackTarget; this.lastNotifiedBody = errPlan.rollbackTarget;
          this.committedIdentity = liveIdentity(this.fragment); this.dirty = false; this.unnotifiedCommit = false;
        }
      }
      if (this.doc) await this.persistSnapshot();
      const errFrame = encodeChannelBlockNotice(errPlan.errorNotice);
      if (errPlan.delivery === "unicast") this.ports.send(errPlan.targetConnectionId, errFrame);
      else if (errPlan.delivery === "broadcast") this.ports.broadcast(errFrame);
      return null;
    }
  }

  async applyExternalEdit(input: ChannelBlockExternalEditInput): Promise<ChannelBlockExternalEditOutcome> {
    while (this.flushing) await this.flushing.catch(() => null);
    const sessionActive = Boolean(this.doc && this.fragment);
    const incomingBody = sessionActive ? normalizeBlockBody(input.body) : "";
    const rawLocalBody = this.fragment ? readShardFragment(this.fragment) : "";
    const localBody = sessionActive ? reconcileUnresolvedAttachmentRefs(this.committedBody, rawLocalBody, incomingBody) : "";
    const plan = blockSessionExternalEditPlan({
      sessionActive, incomingVersion: input.entityVersion, currentVersion: this.entityVersion, dirty: this.dirty,
      localEqCommitted: this.matchesCommittedBody(localBody), localEqIncoming: !this.isDivergedFromPersisted(localBody, incomingBody),
    });
    if (plan === "ignore_inactive") return { applied: false, reason: "session_inactive" };
    if (plan === "ignore_stale") return { applied: false, reason: "stale_version" };
    const nextBody = plan === "crdt_word_merge"
      ? normalizeBlockBody(mergePageConverging(`${this.committedBody}\n`, `${localBody}\n`, `${incomingBody}\n`, "ours").text) : incomingBody;
    if (nextBody !== rawLocalBody) writeShardFragment(this.fragment!, nextBody, ORIGIN_EXTERNAL);
    this.committedIdentity = liveIdentity(this.fragment!); this.committedBody = incomingBody;
    if (!this.unnotifiedCommit) this.lastNotifiedBody = incomingBody;
    this.advanceEntityVersion(input.entityVersion);
    if (input.hasAttachments !== undefined) this.hasAttachments = input.hasAttachments;
    this.dirty = nextBody !== incomingBody;
    await this.persistSnapshot();
    this.emitExternalSyncNotice(input.entityVersion, input.authorLabel);
    return { applied: true, hadConflict: false, body: nextBody };
  }

  async submitExternalEdit<T extends { readonly entityVersion?: unknown; readonly body?: unknown; readonly editedAt?: unknown; readonly editedBy?: unknown; readonly settledRecoveryOpIds?: unknown }>(input: {
    readonly incomingBody: string; readonly baseBody?: string; readonly authorLabel: string; readonly authorId?: string;
    readonly commitExternal: (convergedBody: string, recoveryOpIds?: readonly string[]) => Promise<T>;
  }): Promise<T> {
    return this.runSerializedCommit(async (): Promise<T> => {
      if (!this.doc || !this.fragment) return await input.commitExternal(input.incomingBody);
      const normalizedIncoming = normalizeBlockBody(input.incomingBody);
      const safeLocalForCommit = this.computeSafeLocalBody(normalizedIncoming);
      const mergeBase = typeof input.baseBody === "string" ? normalizeBlockBody(input.baseBody) : this.committedBody;
      const prefer = blockSessionExternalSubmitPrefer(this.dirty, safeLocalForCommit === this.committedBody);
      const convergedBody = safeLocalForCommit === this.committedBody && mergeBase === this.committedBody
        ? normalizedIncoming
        : normalizeBlockBody(mergePageConverging(`${mergeBase}\n`, `${safeLocalForCommit}\n`, `${normalizedIncoming}\n`, prefer).text);
      const foldedRecoveryOpIds = safeLocalForCommit !== this.committedBody ? this.collectLiveRecoveryOpIds(safeLocalForCommit) : [];
      const epochBefore = this.editEpoch;
      const receipt = await input.commitExternal(convergedBody, foldedRecoveryOpIds.length > 0 ? foldedRecoveryOpIds : undefined);
      if (foldedRecoveryOpIds.length > 0) {
        this.clearSettledRecoveryOpIds(Array.isArray(receipt.settledRecoveryOpIds) ? receipt.settledRecoveryOpIds.filter((s): s is string => typeof s === "string") : foldedRecoveryOpIds);
      }
      if (!this.doc || !this.fragment) return receipt;
      const persistedBody = typeof receipt.body === "string" ? normalizeBlockBody(receipt.body) : convergedBody;
      const reconciled = this.reconcileFragmentAfterCommit(persistedBody, safeLocalForCommit, epochBefore, false);
      const nextVersion = typeof receipt.entityVersion === "number" && receipt.entityVersion > this.entityVersion ? receipt.entityVersion : this.entityVersion;
      this.committedBody = persistedBody;
      if (!this.unnotifiedCommit) this.lastNotifiedBody = persistedBody;
      this.advanceEntityVersion(nextVersion);
      this.dirty = this.isDivergedFromPersisted(reconciled, persistedBody);
      await this.persistSnapshot();
      this.emitExternalSyncNotice(nextVersion, input.authorLabel);
      return receipt;
    });
  }

  async applyExternalTombstone(reason: "recalled" | "deleted"): Promise<void> {
    if (!this.doc && this.clients.size === 0) { await this.ports.clearPersisted?.(); return; }
    this.ports.broadcast(encodeCoreBlockNotice({ type: "closed", reason }));
    for (const connectionId of Array.from(this.clients.keys())) this.ports.close(connectionId, 1000, `Block ${reason}`);
    await this.settleSessionLifecycle({ tombstoned: true });
  }

  async disconnect(connectionId: string): Promise<void> {
    const leaving = this.clients.get(connectionId);
    this.clients.delete(connectionId);
    const removedAwarenessIds = Array.from(this.awarenessClientsByConn.get(connectionId) ?? []);
    this.awarenessClientsByConn.delete(connectionId);
    if (this.awareness && removedAwarenessIds.length > 0) {
      awarenessProtocol.removeAwarenessStates(this.awareness, removedAwarenessIds, connectionId);
      if (this.clients.size > 0) {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_AWARENESS);
        encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(this.awareness, removedAwarenessIds));
        this.ports.broadcast(encoding.toUint8Array(encoder), connectionId);
      }
    }
    await this.settleSessionLifecycle({ tombstoned: false, leavingPrincipal: leaving?.principal, leavingConnectionId: connectionId });
  }

  private async settleSessionLifecycle(input: { readonly tombstoned: boolean; readonly leavingPrincipal?: ChannelBlockSessionPrincipal; readonly leavingConnectionId?: string }): Promise<void> {
    const action = blockSessionDisconnectPlan({ remainingClients: this.clients.size, dirty: this.dirty || this.unnotifiedCommit, tombstoned: input.tombstoned, hasActiveAgentStream: this.activeAgentStream !== null });
    if (action === "destroy_and_clear") {
      await this.destroy();
    } else if (action === "flush_persist_and_hibernate") {
      await this.flush({ principal: input.leavingPrincipal ?? this.lastEditor, ...(input.leavingConnectionId ? { initiatorConnectionId: input.leavingConnectionId } : {}), reason: "disconnect" });
      if (!this.doc) return;
      await this.persistSnapshot();
      if (shouldHibernateAfterSettle(this.clients.size, this.activeAgentStream !== null, this.lastFlushOutcomeState, this.dirty, this.unnotifiedCommit, true)) this.hibernate();
    } else if (action === "persist_and_hibernate") {
      await this.persistSnapshot();
      if (shouldHibernateAfterSettle(this.clients.size, this.activeAgentStream !== null, this.lastFlushOutcomeState, this.dirty, this.unnotifiedCommit, false)) this.hibernate();
    }
  }

  hibernate(): void {
    if (this.doc && this.onUpdateHandler) this.doc.off("update", this.onUpdateHandler);
    if (this.doc && this.onRecoveryOpsMapChangeHandler) this.doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP).unobserve(this.onRecoveryOpsMapChangeHandler);
    this.onUpdateHandler = null; this.onRecoveryOpsMapChangeHandler = null;
    this.awareness?.destroy(); this.awareness = null; this.doc?.destroy(); this.doc = null;
    this.fragment = null; this.committedIdentity = undefined; this.clients.clear(); this.awarenessClientsByConn.clear();
    this.resetTransientState({ unpersisted: false, crdtEpoch: "" });
    this.hasAttachments = false; this.activeAgentStream = null; this.lastFlushOutcomeState = "none";
    this.editEpoch = 0; this.lastEditorConnectionId = undefined; this.pendingFlushRecoveryOps = null;
    this.bufferedBroadcastUpdates = null; this.loading = null;
  }

  async destroy(): Promise<void> { this.hibernate(); await this.ports.clearPersisted?.(); }

  private async persistSnapshot(): Promise<void> {
    if (!this.doc || !this.ports.persist) return;
    this.persistPending = true;
    if (this.persisting) { await this.persisting; if (!this.persistPending || !this.doc || !this.ports.persist) return; }
    const run = (async () => {
      while (this.persistPending && this.doc && this.ports.persist) {
        this.persistPending = false;
        try {
          await this.ports.persist({
            update: Y.encodeStateAsUpdate(this.doc), committedBody: this.committedBody, lastNotifiedBody: this.lastNotifiedBody,
            entityVersion: this.entityVersion, dirty: this.dirty, unnotifiedCommit: this.unnotifiedCommit,
            ...(this.hasAttachments ? { hasAttachments: true } : {}), crdtEpoch: this.crdtEpoch,
            ...(this.dirty && this.pendingAuthors.size ? { pendingAuthors: [...this.pendingAuthors.values()] } : {}),
            ...(this.lastEditor ? { lastEditor: this.lastEditor } : {}),
            ...(this.pendingFlushRecoveryOps ? { pendingFlushRecoveryOps: { body: this.pendingFlushRecoveryOps.body, opIds: [...this.pendingFlushRecoveryOps.opIds] } } : {}),
            ...(this.revokedYjsRecoveryOpIds.size > 0 ? { revokedRecoveryOpIds: [...this.revokedYjsRecoveryOpIds] } : {}),
            ...(this.pendingRevokedAnchorCandidates.size > 0
              ? { pendingRevokedAnchorCandidates: Array.from(this.pendingRevokedAnchorCandidates.values()).map(({ startBytes, endBytes, ...rest }) => ({ ...rest, startBytes: startBytes ? Array.from(startBytes) : null, endBytes: endBytes ? Array.from(endBytes) : null })) }
              : {}),
            ...(this.pendingOutOfOrderUpdates.length > 0 ? { pendingOutOfOrderUpdates: this.pendingOutOfOrderUpdates.map((q) => ({ update: Array.from(q.update), clientId: q.clientId })) } : {}),
          });
        } catch (error) { this.persistPending = true; throw new ChannelBlockPersistError(error); }
      }
    })();
    const tracked = run.then(() => undefined, () => undefined);
    this.persisting = tracked;
    try { await run; } finally { if (this.persisting === tracked) this.persisting = null; }
  }
}
