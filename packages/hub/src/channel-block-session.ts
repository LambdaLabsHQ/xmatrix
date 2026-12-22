import { LiveDocumentEdits, liveIdentity } from "./document-live-edits";
import {
  blockSessionDisconnectPlan,
  blockSessionExternalEditPlan,
  blockSessionExternalSubmitPrefer,
  blockSessionFlushAction,
  blockSessionPostCommitDirty,
  blockSessionPostCommitReconcileAction,
  blockSessionShouldRefillAfterWait,
  blockStreamCommitVersion,
  blockStreamDoOpPlan,
  blockStreamNextLiveRev,
} from "@xmatrix/core-mbt";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP,
  hasIncompleteAgentDeclaration,
  landedCommandProjection,
  mergePageConverging,
  parseChannelBlockYjsFlushPayload,
  resolveBlockFlushPlan,
  type BlockFlushReason,
  type BlockStreamMode,
  type BlockStreamPlacement,
  type ChannelBlockYjsFlushReason,
  type ChannelBlockYjsNotice,
  type HumanChannelBlockStateMessage,
  type MessageSender,
} from "@xmatrix/protocol";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import {
  canonicalBlockBody,
  normalizeBlockBody,
  readShardFragment,
  writeShardFragment,
} from "./page-block-shards";
import {
  hasNewUnresolvedAttachmentRef,
  reconcileUnresolvedAttachmentRefs,
} from "./channel-block-attachment-refs";

/**
 * Pure per-block Y.Doc CRDT engine for Channel collaborative editing (Track D1).
 *
 * Key invariants:
 *   - Hydrates a single block's `Y.Doc` strictly on demand when the first
 *     collaborator connects — never holds idle channel blocks in memory;
 *   - Zero PostgreSQL writes & zero Agent wakes during typing (pure Yjs sync +
 *     Awareness fanout);
 *   - Enforces `canEdit` on every incoming Yjs write update and flush frame
 *     (defense-in-depth behind `channel_get_v5` write checks);
 *   - Flushes canonical Markdown through the authoritative `edit-message` path
 *     on explicit flush (1.5s pause / blur / shortcut) or last-editor disconnect;
 *   - Merges external edits (e.g. Agent `PATCH /messages/:id`) back into the
 *     live `Y.Doc` via 3-way merge so human keystrokes and Agent edits never
 *     overwrite each other;
 *   - Destroys `Y.Doc` and `Awareness` completely once the last collaborator
 *     leaves and pending edits have flushed.
 */

const ORIGIN_HYDRATE = "channel-block-hydrate";
const ORIGIN_EXTERNAL = "channel-block-external";

export interface ChannelBlockSessionPrincipal {
  readonly kind?: "user" | "agent";
  readonly id: string;
  readonly agentSpaceId?: string;
  readonly label: string;
  readonly actorSnapshot?: Record<string, unknown>;
}

export interface ChannelBlockSessionClient {
  readonly id: string;
  readonly principal: ChannelBlockSessionPrincipal;
  readonly canEdit: boolean;
}

export interface ChannelBlockLoadedHead {
  readonly crdtState?: Uint8Array;
  readonly body: string;
  readonly entityVersion: number;
  readonly hasAttachments?: boolean;
}

export interface ChannelBlockCommitResult {
  readonly entityVersion: number;
  readonly editedAt: string;
  readonly body?: string;
  readonly editedBy?: Record<string, unknown>;
  readonly wokenInstanceIds?: readonly string[];
  readonly settledRecoveryOpIds?: readonly string[];
}

interface ChannelBlockFlushOptions {
  principal?: ChannelBlockSessionPrincipal;
  initiatorConnectionId?: string;
  reason?: BlockFlushReason;
  invocationSelections?: unknown;
  commandId?: string;
  expectedEntityVersion?: number;
  recoveryOpIds?: readonly string[];
}

export interface ChannelBlockPendingFlushRecoveryOps {
  readonly body: string;
  readonly opIds: readonly string[];
}

export type YjsDeletedIdTuple = readonly [client: number, clock: number, len: number];

export type YjsMarkIdTuple = readonly [client: number, clock: number];

export type YjsFormatChangeTuple = readonly [
  client: number,
  clock: number,
  len: number,
  key: string,
  afterVal: unknown,
  beforeVal?: unknown,
  beforeMarkId?: YjsMarkIdTuple | null,
];

export type YjsElementAttrChangeTuple = readonly [
  client: number,
  clock: number,
  key: string,
  present: boolean,
  afterVal: unknown,
  beforePresent?: boolean,
  beforeVal?: unknown,
  beforeMarkId?: YjsMarkIdTuple | null,
];

export type YjsDeletedTextSliceTuple = readonly [
  client: number,
  clock: number,
  len: number,
  str: string,
  attrs: Readonly<Record<string, unknown>> | null,
];

export type YjsSerializedTextRun = readonly [
  str: string,
  attrs: Readonly<Record<string, unknown>> | null,
  client?: number,
  clock?: number,
  attrMarkIds?: Readonly<Record<string, YjsMarkIdTuple>> | null,
  tombstoneLen?: number | null,
  origin?: YjsMarkIdTuple | null,
  rightOrigin?: YjsMarkIdTuple | null,
  formatOp?: readonly [key: string, value: unknown] | null,
];

export type YjsSerializedAttrEntry = readonly [
  client: number,
  clock: number,
  deleted: boolean,
  value: unknown,
  origin: YjsMarkIdTuple | null,
  rightOrigin: YjsMarkIdTuple | null,
];

export type YjsSerializedXmlNode =
  | {
      readonly t: "del";
      readonly id: YjsMarkIdTuple;
      readonly origin?: YjsMarkIdTuple | null;
      readonly rightOrigin?: YjsMarkIdTuple | null;
    }
  | {
      readonly t: "text";
      readonly id?: YjsMarkIdTuple;
      readonly origin?: YjsMarkIdTuple | null;
      readonly rightOrigin?: YjsMarkIdTuple | null;
      readonly runs: readonly YjsSerializedTextRun[];
    }
  | {
      readonly t: "el";
      readonly id?: YjsMarkIdTuple;
      readonly origin?: YjsMarkIdTuple | null;
      readonly rightOrigin?: YjsMarkIdTuple | null;
      readonly name: string;
      readonly attrs: Readonly<Record<string, unknown>> | null;
      readonly attrMarkIds?: Readonly<Record<string, YjsMarkIdTuple>> | null;
      readonly attrHistory?: Readonly<Record<string, readonly YjsSerializedAttrEntry[]>>;
      readonly children: readonly YjsSerializedXmlNode[];
    };

export type YjsDeletedChildTuple = readonly [
  itemClient: number,
  itemClock: number,
  maxLocalClient: number,
  maxLocalClock: number,
  node: YjsSerializedXmlNode,
];

export interface ChannelBlockRecoveryAnchorMeta<TBytes> {
  readonly startBytes: TBytes | null;
  readonly endBytes: TBytes | null;
  readonly text: string;
  readonly deletedIds?: readonly YjsDeletedIdTuple[];
  readonly createdRange?: YjsDeletedIdTuple;
  readonly formatChanges?: readonly YjsFormatChangeTuple[];
  readonly attrChanges?: readonly YjsElementAttrChangeTuple[];
  readonly deletedTextSlices?: readonly YjsDeletedTextSliceTuple[];
  readonly deletedChildren?: readonly YjsDeletedChildTuple[];
}

export interface ChannelBlockPersistedRevokedAnchorCandidate extends ChannelBlockRecoveryAnchorMeta<readonly number[]> {
  readonly idKey: string;
  readonly client: number;
  readonly clock: number;
  readonly directOpId: string | null;
}

export interface ChannelBlockPersistedOutOfOrderUpdate {
  readonly update: readonly number[];
  readonly clientId: string;
}

export interface ChannelBlockPersistedState {
  readonly update: Uint8Array;
  readonly committedBody: string;
  readonly lastNotifiedBody?: string;
  readonly entityVersion: number;
  readonly dirty: boolean;
  readonly unnotifiedCommit?: boolean;
  readonly hasAttachments?: boolean;
  readonly crdtEpoch?: string;
  readonly lastEditor?: ChannelBlockSessionPrincipal;
  readonly pendingFlushRecoveryOps?: ChannelBlockPendingFlushRecoveryOps;
  readonly revokedRecoveryOpIds?: readonly string[];
  readonly pendingRevokedAnchorCandidates?: readonly ChannelBlockPersistedRevokedAnchorCandidate[];
  readonly pendingOutOfOrderUpdates?: readonly ChannelBlockPersistedOutOfOrderUpdate[];
}

export interface ChannelBlockExternalEditInput {
  readonly entityVersion: number;
  readonly body: string;
  readonly authorLabel: string;
  readonly authorId?: string;
  readonly hasAttachments?: boolean;
}

export interface ChannelBlockExternalEditOutcome {
  readonly applied: boolean;
  readonly reason?: "session_inactive" | "stale_version";
  readonly hadConflict?: boolean;
  readonly body?: string;
}

export interface ChannelBlockAgentStreamOpenInput {
  readonly ownerId: string;
  readonly authorLabel: string;
  readonly mode: BlockStreamMode;
  readonly initialText?: string;
  readonly baseBody?: string;
  readonly expectedEntityVersion?: number;
  readonly placement?: BlockStreamPlacement;
  readonly from?: MessageSender;
  readonly since?: number;
  /** Optional monotonic floor so a reopened DO after hibernation/reconnect strictly dominates prior frames. */
  readonly minLiveRev?: number;
  /** Last sender delta already included in a reconstructed DO snapshot. */
  readonly initialSeq?: number;
}

export interface ChannelBlockAgentStreamStepResult {
  readonly ok: boolean;
  readonly duplicate?: boolean;
  readonly code?: string;
  readonly error?: string;
  readonly stateFrame?: HumanChannelBlockStateMessage;
}

export interface ChannelBlockAgentStreamCommitReceipt {
  readonly entityVersion?: number;
  readonly sequence?: number;
  readonly body?: string;
  readonly notice?: string;
  readonly settledRecoveryOpIds?: readonly string[];
}

export type ChannelBlockAgentStreamCloseResult = ChannelBlockAgentStreamStepResult &
  ChannelBlockAgentStreamCommitReceipt;

/** Longest a streaming block goes without a full-body keyframe. */
export const BLOCK_STREAM_KEYFRAME_MS = 1_000;
/** Most deltas a streaming block sends between full-body keyframes. */
export const BLOCK_STREAM_KEYFRAME_REVS = 24;
/** Inactivity ceiling after which a stranded Agent stream auto-aborts so Human flushes/other Agents are never deadlocked. */
export const AGENT_STREAM_INACTIVITY_TTL_MS = 90_000;
const STREAM_PREFIX_MISMATCH = {
  ok: false,
  code: "block_stream_prefix_mismatch",
  error: "Reopen with the full current draft",
} as const;

/** Distinguishes DO storage persistence errors from malformed client Yjs frames (1003). */
export class ChannelBlockPersistError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "ChannelBlockPersistError";
    this.cause = cause;
  }
}

/** Whether the next streaming frame must carry the whole body instead of an append. */
export function blockStreamKeyframeDue(input: {
  readonly sinceKeyframeMs: number;
  readonly revsSinceKeyframe: number;
}): boolean {
  return input.sinceKeyframeMs >= BLOCK_STREAM_KEYFRAME_MS
    || input.revsSinceKeyframe >= BLOCK_STREAM_KEYFRAME_REVS;
}

interface ActiveAgentBlockStream {
  readonly ownerId: string;
  readonly authorLabel: string;
  readonly mode: BlockStreamMode;
  readonly baseBody: string;
  /** Pinned entityVersion at stream open so a mid-stream Human flush cannot let a later Agent keyframe clobber the newer persisted version. */
  readonly entityVersion: number;
  streamedText: string;
  /** Null after rejecting a replay. Its deltas have no valid base until a full reopen. */
  lastSeq: number | null;
  /** Wall-clock ms and `liveRev` of the last full-body frame, for periodic self-healing keyframes. */
  lastKeyframeAt: number;
  lastKeyframeLiveRev: number;
  /** Wall-clock ms of the last open or delta activity, for stranded-stream TTL expiry. */
  lastActivityAt: number;
  readonly placement?: BlockStreamPlacement;
  readonly from?: MessageSender;
  readonly since: number;
}

export type ChannelBlockFlushOutcome =
  | "none"
  | "committed"
  | "deferred"
  | "permanent_error"
  | "transient_error";

function isPermanentFlushError(error: unknown, isFailClosedConflict: boolean): boolean {
  if (isFailClosedConflict) return true;
  if (error && typeof error === "object") {
    const rec = error as { retryable?: unknown; status?: unknown };
    if (typeof rec.retryable === "boolean") return !rec.retryable;
    if (typeof rec.status === "number") {
      return rec.status >= 400 && rec.status < 500 && rec.status !== 408 && rec.status !== 429;
    }
  }
  return false;
}

export interface ChannelBlockSessionPorts {
  readonly channelId: string;
  readonly blockId: string;
  loadBlock(principal: ChannelBlockSessionPrincipal): Promise<ChannelBlockLoadedHead>;
  commitBlock(input: {
    liveEdits?: LiveDocumentEdits;
    principal: ChannelBlockSessionPrincipal;
    body: string;
    baseBody?: string;
    diffPreviousBody?: string;
    reason?: ChannelBlockYjsFlushReason;
    invocationSelections?: unknown;
    recoveryOpIds?: readonly string[];
  }): Promise<ChannelBlockCommitResult>;
  tombstoneBlock?(input: {
    principal: ChannelBlockSessionPrincipal;
    reason: "recalled" | "deleted";
    commandId?: string;
    expectedEntityVersion?: number;
  }): Promise<void>;
  persist?(state: ChannelBlockPersistedState): Promise<void>;
  clearPersisted?(): Promise<void>;
  send(connectionId: string, data: Uint8Array): void;
  broadcast(data: Uint8Array, exceptConnectionId?: string): void;
  close(connectionId: string, code: number, reason: string): void;
}

function encodeChannelBlockNotice(notice: ChannelBlockYjsNotice): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_NOTICE);
  encoding.writeVarString(encoder, JSON.stringify(notice));
  return encoding.toUint8Array(encoder);
}

function collectYjsXmlTextNodes(
  parent: Y.XmlFragment | Y.XmlElement,
  out: Y.XmlText[],
): void {
  for (let i = 0; i < parent.length; i += 1) {
    const child = parent.get(i);
    if (child instanceof Y.XmlText) {
      out.push(child);
    } else if (child instanceof Y.XmlElement) {
      collectYjsXmlTextNodes(child, out);
    }
  }
}

function plainTextOfYjsXmlText(node: Y.XmlText): string {
  let out = "";
  for (const op of node.toDelta() as ReadonlyArray<{ insert?: unknown }>) {
    if (typeof op.insert === "string") out += op.insert;
  }
  return out;
}

function readYjsRangeText(
  fragment: Y.XmlFragment,
  startType: Y.AbstractType<unknown>,
  startIndex: number,
  endType: Y.AbstractType<unknown>,
  endIndex: number,
): string | null {
  if (startType === endType && startType instanceof Y.XmlText) {
    if (endIndex < startIndex) return null;
    return plainTextOfYjsXmlText(startType).slice(startIndex, endIndex);
  }
  const nodes: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, nodes);
  let collecting = false;
  const parts: string[] = [];
  for (const node of nodes) {
    const raw = plainTextOfYjsXmlText(node);
    if (node === startType) {
      collecting = true;
      parts.push(raw.slice(startIndex));
      continue;
    }
    if (!collecting) continue;
    if (node === endType) {
      parts.push(raw.slice(0, endIndex));
      return parts.join("");
    }
    parts.push(raw);
  }
  return null;
}

function deleteYjsRange(
  fragment: Y.XmlFragment,
  startType: Y.AbstractType<unknown>,
  startIndex: number,
  endType: Y.AbstractType<unknown>,
  endIndex: number,
): void {
  if (startType === endType && startType instanceof Y.XmlText) {
    if (endIndex > startIndex) startType.delete(startIndex, endIndex - startIndex);
    return;
  }
  const nodes: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, nodes);
  let deleting = false;
  for (const node of nodes) {
    const len = plainTextOfYjsXmlText(node).length;
    if (node === startType) {
      deleting = true;
      if (len > startIndex) node.delete(startIndex, len - startIndex);
      continue;
    }
    if (!deleting) continue;
    if (node === endType) {
      if (endIndex > 0) node.delete(0, endIndex);
      return;
    }
    if (len > 0) node.delete(0, len);
  }
}

/**
 * Excises ONLY the exact CRDT character items created by the revoked recovery operation
 * (`client === startRel.item.client` and `clock` within `[startRel.item.clock, endRel.item.clock]`).
 * Any user typing inserted *inside* the revoked recovery span (e.g. `"复原"` + `"!"` -> `"复!原"`)
 * carries a distinct CRDT `(client, clock)` identity and is preserved intact (`"a!bc"`, #146)!
 */
interface YjsTextItemNode {
  readonly id: { readonly client: number; readonly clock: number };
  readonly length: number;
  readonly deleted: boolean;
  readonly countable: boolean;
  readonly origin?: { readonly client: number; readonly clock: number } | null;
  readonly rightOrigin?: { readonly client: number; readonly clock: number } | null;
  readonly content?: {
    readonly str?: unknown;
    readonly key?: unknown;
    readonly value?: unknown;
    readonly type?: unknown;
  };
  readonly right: YjsTextItemNode | null;
}

function firstYjsItem(parent: Y.XmlText | Y.XmlFragment | Y.XmlElement): YjsTextItemNode | null {
  return (parent as unknown as { _start?: YjsTextItemNode | null })._start ?? null;
}

function applyFormatItemToAttrs(
  item: YjsTextItemNode,
  activeAttrs: Record<string, unknown>,
): void {
  if (item.deleted || item.countable) return;
  if (typeof item.content?.key !== "string") return;
  if (item.content.value === null) {
    delete activeAttrs[item.content.key];
  } else {
    activeAttrs[item.content.key] = item.content.value;
  }
}

/**
 * Excises ONLY the exact CRDT character items CREATED by the revoked recovery operation:
 *  - When `createdRange` is present (`[client, startClock, len]`), ONLY characters inside
 *    that exact `(client, clock)` range are deleted (so format-only recoveries like
 *    `abc -> **abc**` that created zero characters delete ZERO characters, #167!).
 *  - Even without `createdRange`, pre-existing characters present in `preSyncSnapshot`
 *    are NEVER deleted (so anchoring pre-existing text cannot wipe it, #167!).
 *  - Any user typing inserted *inside* a revoked span (e.g. `复!原`) carries a distinct
 *    `(client, clock)` identity and is preserved intact (`a!bc`, #146).
 */
function exciseYjsItemsByRelativeIdentity(
  fragment: Y.XmlFragment,
  anchor: IncomingRevokedRecoveryAnchor,
  preSyncSnapshot: PreSyncFragmentSnapshot | null,
  excisedTextNodes: Set<Y.XmlText>,
): boolean {
  let targetClient: number;
  let minClock: number;
  let maxClock: number;
  if (anchor.createdRange) {
    targetClient = anchor.createdRange[0];
    minClock = anchor.createdRange[1];
    maxClock = anchor.createdRange[1] + anchor.createdRange[2] - 1;
  } else if (anchor.startBytes && anchor.endBytes) {
    const startRel = Y.decodeRelativePosition(anchor.startBytes);
    const endRel = Y.decodeRelativePosition(anchor.endBytes);
    const startItem = startRel.item;
    const endItem = endRel.item;
    if (!startItem || !endItem || startItem.client !== endItem.client || endItem.clock < startItem.clock) {
      return false;
    }
    targetClient = startItem.client;
    minClock = startItem.clock;
    maxClock = endItem.clock;
  } else {
    return false;
  }
  const nodes: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, nodes);
  let excisedCount = 0;
  for (const node of nodes) {
    const preRanges = preSyncSnapshot?.rangesByNode.get(node);
    const spans: Array<{ readonly offset: number; readonly length: number }> = [];
    let cur = firstYjsItem(node);
    let offset = 0;
    while (cur) {
      if (!cur.deleted && cur.countable) {
        if (cur.id.client === targetClient) {
          const itemStart = cur.id.clock;
          const itemEnd = itemStart + cur.length - 1;
          const overlapStart = Math.max(itemStart, minClock);
          const overlapEnd = Math.min(itemEnd, maxClock);
          if (overlapStart <= overlapEnd) {
            const sliceLen = overlapEnd - overlapStart + 1;
            const isPreExisting = preRanges
              ? lookupSavedDeletedSlice(preRanges, cur.id.client, overlapStart, sliceLen) !== null
              : false;
            if (!isPreExisting) {
              spans.push({
                offset: offset + (overlapStart - itemStart),
                length: sliceLen,
              });
            }
          }
        }
        offset += cur.length;
      }
      cur = cur.right;
    }
    if (spans.length > 0) {
      excisedTextNodes.add(node);
      for (let i = spans.length - 1; i >= 0; i -= 1) {
        const span = spans[i]!;
        node.delete(span.offset, span.length);
        excisedCount += span.length;
      }
    }
  }
  return excisedCount > 0;
}

interface IncomingRevokedRecoveryAnchor extends ChannelBlockRecoveryAnchorMeta<Uint8Array> {
  readonly opId: string;
  readonly anchorClient: number;
  readonly anchorClock: number;
}

interface DecodedRecoveryAnchorCandidate extends ChannelBlockRecoveryAnchorMeta<Uint8Array> {
  readonly idKey: string;
  readonly client: number;
  readonly clock: number;
  readonly directOpId: string | null;
}

function parseSingleIdTuple(raw: unknown): YjsDeletedIdTuple | undefined {
  if (
    Array.isArray(raw)
    && raw.length === 3
    && typeof raw[0] === "number"
    && typeof raw[1] === "number"
    && typeof raw[2] === "number"
    && raw[2] > 0
  ) {
    return [raw[0], raw[1], raw[2]];
  }
  return undefined;
}

function parseTypedTupleArray<T>(
  raw: unknown,
  parseEntry: (entry: unknown) => T | undefined,
): readonly T[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: T[] = [];
  for (const entry of raw) {
    const parsed = parseEntry(entry);
    if (parsed !== undefined) out.push(parsed);
  }
  return out;
}

function parseDeletedIdTuples(raw: unknown): readonly YjsDeletedIdTuple[] | undefined {
  return parseTypedTupleArray(raw, parseSingleIdTuple);
}

function parseMarkIdTuple(raw: unknown): YjsMarkIdTuple | null {
  return Array.isArray(raw) && raw.length === 2 && typeof raw[0] === "number" && typeof raw[1] === "number"
    ? [raw[0], raw[1]]
    : null;
}

function parseFormatChangeTuples(raw: unknown): readonly YjsFormatChangeTuple[] | undefined {
  return parseTypedTupleArray(raw, (e) => {
    if (!Array.isArray(e) || (e.length !== 5 && e.length !== 7)) return undefined;
    const [client, clock, len, key, val] = e;
    if (typeof client !== "number" || typeof clock !== "number" || typeof len !== "number" || len <= 0 || typeof key !== "string" || key.length === 0) {
      return undefined;
    }
    return e.length === 7
      ? [client, clock, len, key, val, e[5], parseMarkIdTuple(e[6])] as YjsFormatChangeTuple
      : [client, clock, len, key, val] as YjsFormatChangeTuple;
  });
}

function parseElementAttrChangeTuples(raw: unknown): readonly YjsElementAttrChangeTuple[] | undefined {
  return parseTypedTupleArray(raw, (e) => {
    if (!Array.isArray(e) || (e.length !== 5 && e.length !== 8)) return undefined;
    const [client, clock, key, present, val] = e;
    if (typeof client !== "number" || typeof clock !== "number" || typeof key !== "string" || key.length === 0 || typeof present !== "boolean") {
      return undefined;
    }
    if (e.length === 8) {
      if (typeof e[5] !== "boolean") return undefined;
      return [client, clock, key, present, val, e[5], e[6], parseMarkIdTuple(e[7])] as YjsElementAttrChangeTuple;
    }
    return [client, clock, key, present, val] as YjsElementAttrChangeTuple;
  });
}

function parseDeletedTextSliceTuples(raw: unknown): readonly YjsDeletedTextSliceTuple[] | undefined {
  return parseTypedTupleArray(raw, (e) => {
    if (!Array.isArray(e) || e.length !== 5) return undefined;
    const [client, clock, len, str, attrs] = e;
    if (typeof client !== "number" || typeof clock !== "number" || typeof len !== "number" || len <= 0 || typeof str !== "string" || str.length === 0) {
      return undefined;
    }
    const cleanAttrs = attrs && typeof attrs === "object" && !Array.isArray(attrs)
      ? attrs as Readonly<Record<string, unknown>>
      : null;
    return [client, clock, len, str, cleanAttrs] as YjsDeletedTextSliceTuple;
  });
}

function parseAttrMarkIdMap(raw: unknown): Readonly<Record<string, YjsMarkIdTuple>> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, YjsMarkIdTuple> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const parsed = parseMarkIdTuple(v);
    if (parsed) out[k] = parsed;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function parseAttrHistoryMap(raw: unknown): Readonly<Record<string, readonly YjsSerializedAttrEntry[]>> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, YjsSerializedAttrEntry[]> = {};
  for (const [k, rawChain] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(rawChain)) continue;
    const chain: YjsSerializedAttrEntry[] = [];
    for (const e of rawChain) {
      if (
        Array.isArray(e)
        && e.length === 6
        && typeof e[0] === "number"
        && typeof e[1] === "number"
        && typeof e[2] === "boolean"
      ) {
        chain.push([e[0], e[1], e[2], e[3], parseMarkIdTuple(e[4]), parseMarkIdTuple(e[5])]);
      }
    }
    if (chain.length > 0) out[k] = chain;
  }
  return out;
}

function parseSerializedXmlNode(raw: unknown, depth = 0): YjsSerializedXmlNode | undefined {
  if (depth > 32 || !raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as {
    t?: unknown;
    id?: unknown;
    origin?: unknown;
    rightOrigin?: unknown;
    runs?: unknown;
    name?: unknown;
    attrs?: unknown;
    attrMarkIds?: unknown;
    attrHistory?: unknown;
    children?: unknown;
  };
  const nodeId = parseMarkIdTuple(obj.id) ?? undefined;
  const hasOrigin = "origin" in obj;
  const nodeOrigin = hasOrigin ? parseMarkIdTuple(obj.origin) : undefined;
  const hasRightOrigin = "rightOrigin" in obj;
  const nodeRightOrigin = hasRightOrigin ? parseMarkIdTuple(obj.rightOrigin) : undefined;
  const originFields = {
    ...(hasOrigin ? { origin: nodeOrigin } : {}),
    ...(hasRightOrigin ? { rightOrigin: nodeRightOrigin } : {}),
  };
  if (obj.t === "del") {
    return nodeId ? { t: "del", id: nodeId, ...originFields } : undefined;
  }
  if (obj.t === "text") {
    if (!Array.isArray(obj.runs)) return undefined;
    const runs: YjsSerializedTextRun[] = [];
    for (const r of obj.runs) {
      if (!Array.isArray(r) || (r.length !== 2 && r.length !== 5 && r.length !== 6 && r.length !== 8 && r.length !== 9) || typeof r[0] !== "string") return undefined;
      const attrs = r[1] && typeof r[1] === "object" && !Array.isArray(r[1])
        ? r[1] as Readonly<Record<string, unknown>>
        : null;
      if (r.length >= 5 && typeof r[2] === "number" && typeof r[3] === "number") {
        const markIds = parseAttrMarkIdMap(r[4]);
        const tombLen = r.length >= 6 && typeof r[5] === "number" && r[5] > 0 ? r[5] : null;
        if (r.length === 9 && Array.isArray(r[8]) && r[8].length === 2 && typeof r[8][0] === "string" && r[8][0].length > 0) {
          runs.push([
            r[0],
            attrs,
            r[2],
            r[3],
            markIds,
            tombLen,
            parseMarkIdTuple(r[6]),
            parseMarkIdTuple(r[7]),
            [r[8][0], r[8][1]],
          ]);
        } else if (r.length >= 8) {
          runs.push([r[0], attrs, r[2], r[3], markIds, tombLen, parseMarkIdTuple(r[6]), parseMarkIdTuple(r[7])]);
        } else if (tombLen !== null) {
          runs.push([r[0], attrs, r[2], r[3], markIds, tombLen]);
        } else {
          runs.push([r[0], attrs, r[2], r[3], markIds]);
        }
      } else {
        runs.push([r[0], attrs]);
      }
    }
    return { t: "text", ...(nodeId ? { id: nodeId } : {}), ...originFields, runs };
  }
  if (obj.t === "el") {
    if (typeof obj.name !== "string" || obj.name.length === 0 || !Array.isArray(obj.children)) return undefined;
    const attrs = obj.attrs && typeof obj.attrs === "object" && !Array.isArray(obj.attrs)
      ? obj.attrs as Readonly<Record<string, unknown>>
      : null;
    const attrMarkIds = parseAttrMarkIdMap(obj.attrMarkIds);
    const attrHistory = parseAttrHistoryMap(obj.attrHistory);
    const children: YjsSerializedXmlNode[] = [];
    for (const c of obj.children) {
      const parsed = parseSerializedXmlNode(c, depth + 1);
      if (!parsed) return undefined;
      children.push(parsed);
    }
    return {
      t: "el",
      ...(nodeId ? { id: nodeId } : {}),
      ...originFields,
      name: obj.name,
      attrs,
      ...(attrMarkIds ? { attrMarkIds } : {}),
      ...(attrHistory !== undefined ? { attrHistory } : {}),
      children,
    };
  }
  return undefined;
}

function parseDeletedChildTuples(raw: unknown): readonly YjsDeletedChildTuple[] | undefined {
  return parseTypedTupleArray(raw, (e) => {
    if (!Array.isArray(e) || e.length !== 5) return undefined;
    const [ic, ik, lc, lk, rawNode] = e;
    if (typeof ic !== "number" || typeof ik !== "number" || typeof lc !== "number" || typeof lk !== "number") {
      return undefined;
    }
    const node = parseSerializedXmlNode(rawNode);
    return node ? [ic, ik, lc, lk, node] as YjsDeletedChildTuple : undefined;
  });
}

function materializeDeletedXmlNode(spec: YjsSerializedXmlNode): Y.XmlElement | Y.XmlText {
  if (spec.t === "del") {
    return new Y.XmlText();
  }
  if (spec.t === "text") {
    const text = new Y.XmlText();
    if (spec.runs.length > 0) {
      const ops = spec.runs
        .filter(([str]) => str.length > 0)
        .map(([str, attrs]) => (attrs ? { insert: str, attributes: { ...attrs } } : { insert: str }));
      if (ops.length > 0) text.applyDelta(ops);
    }
    return text;
  }
  const el = new Y.XmlElement(spec.name);
  if (spec.attrs) {
    for (const [k, v] of Object.entries(spec.attrs)) {
      setXmlElementAttrRaw(el, k, v);
    }
  }
  const liveChildren = spec.children.filter((c) => c.t !== "del");
  if (liveChildren.length > 0) {
    el.insert(0, liveChildren.map((child) => materializeDeletedXmlNode(child)));
  }
  return el;
}

function hasMissingUpdatePrerequisites(
  rawUpdate: Uint8Array,
  stateVector: ReadonlyMap<number, number>,
): boolean {
  if (rawUpdate.byteLength <= 2) return false;
  return extractUnlockablePendingSubset([{ update: rawUpdate }], stateVector).length === 0;
}

function extractUnlockablePendingSubset<T extends { readonly update: Uint8Array }>(
  pending: T[],
  stateVector: ReadonlyMap<number, number>,
): T[] {
  if (pending.length === 0) return [];
  const decoded = pending.map((entry) => {
    const structs: Array<{
      readonly client: number;
      readonly clock: number;
      readonly length: number;
      readonly origin: readonly [number, number] | null;
      readonly rightOrigin: readonly [number, number] | null;
      readonly parent: readonly [number, number] | null;
    }> = [];
    try {
      const { structs: rawStructs } = Y.decodeUpdate(entry.update);
      for (const raw of rawStructs) {
        if (raw instanceof Y.Skip) continue;
        const s = raw as {
          readonly id?: { readonly client?: number; readonly clock?: number };
          readonly length?: number;
          readonly origin?: { readonly client?: number; readonly clock?: number } | null;
          readonly rightOrigin?: { readonly client?: number; readonly clock?: number } | null;
          readonly parent?: unknown;
        };
        if (!s.id || typeof s.id.client !== "number" || typeof s.id.clock !== "number") continue;
        const len = typeof s.length === "number" && s.length > 0 ? s.length : 1;
        const origin = s.origin && typeof s.origin.client === "number" && typeof s.origin.clock === "number"
          ? [s.origin.client, s.origin.clock] as const
          : null;
        const rightOrigin = s.rightOrigin && typeof s.rightOrigin.client === "number" && typeof s.rightOrigin.clock === "number"
          ? [s.rightOrigin.client, s.rightOrigin.clock] as const
          : null;
        const pObj = s.parent && typeof s.parent === "object" && s.parent !== null
          ? s.parent as { readonly client?: unknown; readonly clock?: unknown }
          : null;
        const parent = pObj && typeof pObj.client === "number" && typeof pObj.clock === "number"
          ? [pObj.client, pObj.clock] as const
          : null;
        structs.push({ client: s.id.client, clock: s.id.clock, length: len, origin, rightOrigin, parent });
      }
    } catch {
      return null;
    }
    return structs;
  });

  // Fixpoint pruning (#210): iteratively drop ONLY entries that have a missing clock gap or an
  // unsatisfied origin/rightOrigin/parent so an unrelated incomplete window (e.g. Window C) NEVER
  // blocks another window's complete subset (e.g. Window B's merged Frame 1+3 + Frame 2)!
  const active = new Set<number>();
  for (let i = 0; i < pending.length; i += 1) {
    if (decoded[i] !== null) active.add(i);
  }
  let changed = true;
  while (changed && active.size > 0) {
    changed = false;
    const byClient = new Map<number, Array<{ readonly clock: number; readonly length: number; readonly entryIdx: number }>>();
    for (const idx of active) {
      for (const s of decoded[idx]!) {
        let list = byClient.get(s.client);
        if (!list) {
          list = [];
          byClient.set(s.client, list);
        }
        list.push({ clock: s.clock, length: s.length, entryIdx: idx });
      }
    }
    const projected = new Map<number, number>(stateVector);
    const blocked = new Set<number>();
    for (const [client, items] of byClient.entries()) {
      items.sort((a, b) => a.clock - b.clock);
      let cursor = projected.get(client) ?? 0;
      for (const it of items) {
        if (it.clock > cursor) {
          blocked.add(it.entryIdx);
          continue;
        }
        const end = it.clock + it.length;
        if (end > cursor) cursor = end;
      }
      projected.set(client, cursor);
    }
    for (const idx of active) {
      if (blocked.has(idx)) continue;
      for (const s of decoded[idx]!) {
        if (
          (s.origin && (projected.get(s.origin[0]) ?? 0) <= s.origin[1])
          || (s.rightOrigin && (projected.get(s.rightOrigin[0]) ?? 0) <= s.rightOrigin[1])
          || (s.parent && (projected.get(s.parent[0]) ?? 0) <= s.parent[1])
        ) {
          blocked.add(idx);
          break;
        }
      }
    }
    if (blocked.size > 0) {
      for (const idx of blocked) active.delete(idx);
      changed = true;
    }
  }
  if (active.size === 0) return [];
  const extracted: T[] = [];
  const remaining: T[] = [];
  for (let i = 0; i < pending.length; i += 1) {
    if (active.has(i)) extracted.push(pending[i]!);
    else remaining.push(pending[i]!);
  }
  pending.length = 0;
  pending.push(...remaining);
  return extracted;
}

function decodeUpdateDeletedIds(rawUpdate: Uint8Array): readonly YjsDeletedIdTuple[] {
  if (rawUpdate.byteLength <= 2) return [];
  try {
    const { ds } = Y.decodeUpdate(rawUpdate);
    const out: YjsDeletedIdTuple[] = [];
    ds.clients.forEach((items, client) => {
      for (const it of items) {
        if (it.len > 0) out.push([client, it.clock, it.len]);
      }
    });
    return out;
  } catch {
    return [];
  }
}

function peekSyncFrameRawUpdate(decoder: decoding.Decoder): Uint8Array | null {
  try {
    const peek = decoding.createDecoder(decoder.arr.subarray(decoder.pos));
    const msgType = decoding.readVarUint(peek);
    if (msgType !== syncProtocol.messageYjsSyncStep2 && msgType !== syncProtocol.messageYjsUpdate) {
      return null;
    }
    return decoding.readVarUint8Array(peek);
  } catch {
    return null;
  }
}

function decodeRecoveryAnchorCandidates(
  rawUpdate: Uint8Array,
): DecodedRecoveryAnchorCandidate[] {
  if (rawUpdate.byteLength <= 2) return [];
  try {
    const { structs } = Y.decodeUpdate(rawUpdate);
    const out: DecodedRecoveryAnchorCandidate[] = [];
    for (const s of structs) {
      const item = s as {
        id?: { client?: number; clock?: number };
        parent?: unknown;
        parentSub?: unknown;
        content?: { arr?: unknown };
      };
      if (!item.id || typeof item.id.client !== "number" || typeof item.id.clock !== "number") continue;
      if (!Array.isArray(item.content?.arr)) continue;
      const directOpId = item.parent === CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP && typeof item.parentSub === "string"
        ? item.parentSub
        : null;
      for (const rawValue of item.content.arr) {
        if (typeof rawValue !== "object" || rawValue === null) continue;
        const rec = rawValue as {
          startRel?: unknown;
          endRel?: unknown;
          text?: unknown;
          revoked?: unknown;
          deletedIds?: unknown;
          createdRange?: unknown;
          formatChanges?: unknown;
          attrChanges?: unknown;
          deletedTextSlices?: unknown;
          deletedChildren?: unknown;
        };
        if (rec.revoked === true) continue;
        const startBytes = toUint8Array(rec.startRel);
        const endBytes = toUint8Array(rec.endRel);
        const deletedIds = parseDeletedIdTuples(rec.deletedIds);
        const createdRange = parseSingleIdTuple(rec.createdRange);
        const formatChanges = parseFormatChangeTuples(rec.formatChanges);
        const attrChanges = parseElementAttrChangeTuples(rec.attrChanges);
        const deletedTextSlices = parseDeletedTextSliceTuples(rec.deletedTextSlices);
        const deletedChildren = parseDeletedChildTuples(rec.deletedChildren);
        const text = typeof rec.text === "string" ? rec.text : "";
        const hasTextAnchor = text.length > 0 && startBytes !== null && endBytes !== null;
        const hasDeltaIdentity =
          (formatChanges !== undefined && formatChanges.length > 0)
          || (attrChanges !== undefined && attrChanges.length > 0)
          || (deletedIds !== undefined && deletedIds.length > 0);
        if (!hasTextAnchor && !createdRange && !hasDeltaIdentity) continue;
        out.push({
          idKey: `${item.id.client}:${item.id.clock}`,
          client: item.id.client,
          clock: item.id.clock,
          directOpId,
          startBytes: hasTextAnchor ? startBytes : null,
          endBytes: hasTextAnchor ? endBytes : null,
          text,
          ...(deletedIds !== undefined ? { deletedIds } : {}),
          ...(createdRange !== undefined ? { createdRange } : {}),
          ...(formatChanges !== undefined ? { formatChanges } : {}),
          ...(attrChanges !== undefined ? { attrChanges } : {}),
          ...(deletedTextSlices !== undefined ? { deletedTextSlices } : {}),
          ...(deletedChildren !== undefined ? { deletedChildren } : {}),
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

function resolveIncomingRevokedAnchors(
  doc: Y.Doc,
  candidates: readonly DecodedRecoveryAnchorCandidate[],
  revokedOpIds: ReadonlySet<string>,
): IncomingRevokedRecoveryAnchor[] {
  if (candidates.length === 0 || revokedOpIds.size === 0) return [];
  const matches: IncomingRevokedRecoveryAnchor[] = [];
  const unresolvedById = new Map<string, DecodedRecoveryAnchorCandidate>();
  for (const c of candidates) {
    if (c.directOpId !== null) {
      if (revokedOpIds.has(c.directOpId)) {
        matches.push({
          opId: c.directOpId,
          anchorClient: c.client,
          anchorClock: c.clock,
          startBytes: c.startBytes,
          endBytes: c.endBytes,
          text: c.text,
          ...(c.deletedIds !== undefined ? { deletedIds: c.deletedIds } : {}),
          ...(c.createdRange !== undefined ? { createdRange: c.createdRange } : {}),
          ...(c.formatChanges !== undefined ? { formatChanges: c.formatChanges } : {}),
          ...(c.attrChanges !== undefined ? { attrChanges: c.attrChanges } : {}),
          ...(c.deletedTextSlices !== undefined ? { deletedTextSlices: c.deletedTextSlices } : {}),
          ...(c.deletedChildren !== undefined ? { deletedChildren: c.deletedChildren } : {}),
        });
      }
    } else {
      unresolvedById.set(c.idKey, c);
    }
  }
  if (unresolvedById.size > 0) {
    const rawMap = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP) as unknown as {
      _map?: Map<string, { id?: { client: number; clock: number }; left?: unknown }>;
    };
    if (rawMap._map) {
      for (const revokedId of revokedOpIds) {
        let cur = rawMap._map.get(revokedId) as
          | { id?: { client: number; clock: number }; left?: unknown }
          | undefined
          | null;
        while (cur) {
          if (cur.id) {
            const found = unresolvedById.get(`${cur.id.client}:${cur.id.clock}`);
            if (found) {
              matches.push({
                opId: revokedId,
                anchorClient: found.client,
                anchorClock: found.clock,
                startBytes: found.startBytes,
                endBytes: found.endBytes,
                text: found.text,
                ...(found.deletedIds !== undefined ? { deletedIds: found.deletedIds } : {}),
                ...(found.createdRange !== undefined ? { createdRange: found.createdRange } : {}),
                ...(found.formatChanges !== undefined ? { formatChanges: found.formatChanges } : {}),
                ...(found.attrChanges !== undefined ? { attrChanges: found.attrChanges } : {}),
                ...(found.deletedTextSlices !== undefined ? { deletedTextSlices: found.deletedTextSlices } : {}),
                ...(found.deletedChildren !== undefined ? { deletedChildren: found.deletedChildren } : {}),
              });
              unresolvedById.delete(`${cur.id.client}:${cur.id.clock}`);
            }
          }
          cur = (cur.left as typeof cur) ?? null;
        }
      }
    }
  }
  return matches;
}

interface SavedPreSyncTextRange {
  readonly client: number;
  readonly startClock: number;
  readonly endClock: number;
  readonly str: string;
  readonly attrs?: Readonly<Record<string, unknown>>;
  readonly attrMarkIds?: Readonly<Record<string, { readonly client: number; readonly clock: number }>>;
}

interface SavedPreSyncElementAttr {
  readonly value: unknown;
  readonly markId: { readonly client: number; readonly clock: number };
}

interface PreSyncFragmentSnapshot {
  readonly markdown: string;
  readonly nodes: readonly Y.XmlText[];
  readonly rangesByNode: ReadonlyMap<Y.XmlText, readonly SavedPreSyncTextRange[]>;
  /** Recursive pre-sync child clones for every container (`Y.XmlFragment` and descendant `Y.XmlElement`s, #158-2). */
  readonly childrenByContainer: ReadonlyMap<Y.XmlFragment | Y.XmlElement, ReadonlyMap<string, Y.XmlElement | Y.XmlText>>;
  /** Recursive CRDT-identified pre-sync node trees so concurrent edits from both windows merge losslessly (#181). */
  readonly childSpecsByContainer: ReadonlyMap<Y.XmlFragment | Y.XmlElement, ReadonlyMap<string, YjsSerializedXmlNode>>;
  /** Recursive pre-sync attribute maps + CRDT mark IDs for every `Y.XmlElement` (#175). */
  readonly elementAttrsByNode: ReadonlyMap<Y.XmlElement, ReadonlyMap<string, SavedPreSyncElementAttr>>;
}

function forEachLiveContainerChild(
  container: Y.XmlFragment | Y.XmlElement,
  visit: (child: Y.XmlElement | Y.XmlText, id: YjsMarkIdTuple) => void,
): void {
  let cur = firstYjsItem(container);
  while (cur) {
    if (!cur.deleted && cur.countable) {
      const child = cur.content?.type;
      if (child instanceof Y.XmlElement || child instanceof Y.XmlText) {
        visit(child, [cur.id.client, cur.id.clock]);
      }
    }
    cur = cur.right;
  }
}

function toYjsMarkTuple(id?: { readonly client: number; readonly clock: number } | null): YjsMarkIdTuple | null {
  return id ? [id.client, id.clock] : null;
}

function serializeLiveXmlNodeForPreSync(
  node: Y.XmlElement | Y.XmlText,
  nodeId: YjsMarkIdTuple,
  nodeOrigin: YjsMarkIdTuple | null = null,
  nodeRightOrigin: YjsMarkIdTuple | null = null,
  treatDeletedAsLive?: (client: number, clock: number) => boolean,
): YjsSerializedXmlNode {
  const isItemLive = (item: { readonly deleted: boolean; readonly id: { readonly client: number; readonly clock: number } }): boolean =>
    !item.deleted || (treatDeletedAsLive !== undefined && treatDeletedAsLive(item.id.client, item.id.clock));
  if (node instanceof Y.XmlText) {
    const runs: YjsSerializedTextRun[] = [];
    const activeAttrs: Record<string, unknown> = {};
    const activeMarkIds: Record<string, YjsMarkIdTuple> = {};
    let cur = firstYjsItem(node);
    while (cur) {
      const orig = toYjsMarkTuple(cur.origin);
      const rOrig = toYjsMarkTuple(cur.rightOrigin);
      const live = isItemLive(cur);
      if (live && !cur.countable && typeof cur.content?.key === "string") {
        if (cur.content.value === null) {
          delete activeAttrs[cur.content.key];
          delete activeMarkIds[cur.content.key];
        } else {
          activeAttrs[cur.content.key] = cur.content.value;
          activeMarkIds[cur.content.key] = [cur.id.client, cur.id.clock];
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
      } else if (live && cur.countable && typeof cur.content?.str === "string" && cur.length > 0) {
        const hasAttrs = Object.keys(activeAttrs).length > 0;
        runs.push([
          cur.content.str,
          hasAttrs ? { ...activeAttrs } : null,
          cur.id.client,
          cur.id.clock,
          hasAttrs ? { ...activeMarkIds } : null,
          null,
          orig,
          rOrig,
        ]);
      } else if (cur.length > 0) {
        runs.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig]);
      }
      cur = cur.right;
    }
    return { t: "text", id: nodeId, origin: nodeOrigin, rightOrigin: nodeRightOrigin, runs };
  }
  const attrs: Record<string, unknown> = {};
  const attrMarkIds: Record<string, YjsMarkIdTuple> = {};
  const attrHistory: Record<string, YjsSerializedAttrEntry[]> = {};
  const rawMap = readXmlElementMap(node);
  if (rawMap) {
    for (const [key, head] of rawMap.entries()) {
      const chain: YjsSerializedAttrEntry[] = [];
      let foundLive = false;
      let cur: YjsRawAttrItem | null = head;
      while (cur) {
        const live = isItemLive(cur);
        const hasVal = live && Array.isArray(cur.content?.arr) && cur.content.arr.length > 0;
        const val = hasVal ? cur.content!.arr![cur.content!.arr!.length - 1] : null;
        if (hasVal && !foundLive) {
          attrs[key] = val;
          attrMarkIds[key] = [cur.id.client, cur.id.clock];
          foundLive = true;
        }
        chain.push([
          cur.id.client,
          cur.id.clock,
          !live,
          val,
          toYjsMarkTuple(cur.origin),
          toYjsMarkTuple(cur.rightOrigin),
        ]);
        cur = cur.left ?? null;
      }
      if (chain.length > 0) {
        chain.reverse();
        attrHistory[key] = chain;
      }
    }
  }
  const children: YjsSerializedXmlNode[] = [];
  let childCur = firstYjsItem(node);
  while (childCur) {
    const orig = toYjsMarkTuple(childCur.origin);
    const rOrig = toYjsMarkTuple(childCur.rightOrigin);
    if (isItemLive(childCur) && childCur.countable) {
      const child = childCur.content?.type;
      if (child instanceof Y.XmlElement || child instanceof Y.XmlText) {
        children.push(
          serializeLiveXmlNodeForPreSync(child, [childCur.id.client, childCur.id.clock], orig, rOrig, treatDeletedAsLive),
        );
      }
    } else {
      children.push({ t: "del", id: [childCur.id.client, childCur.id.clock], origin: orig, rightOrigin: rOrig });
    }
    childCur = childCur.right;
  }
  const hasAttrs = Object.keys(attrs).length > 0;
  return {
    t: "el",
    id: nodeId,
    origin: nodeOrigin,
    rightOrigin: nodeRightOrigin,
    name: node.nodeName,
    attrs: hasAttrs ? attrs : null,
    attrMarkIds: hasAttrs ? attrMarkIds : null,
    attrHistory,
    children,
  };
}

/**
 * Exact Yjs YATA `Item.integrate` conflict-resolution loop (`yjs/src/structs/Item.js`),
 * verified 7,000/7,000 against native Yjs across random 4-client causal/delete/format merges (#187).
 */
function integrateYataEntry<T>(
  merged: T[],
  item: T,
  itemClient: number,
  itemOriginKey: string | null,
  itemRightOriginKey: string | null,
  getKey: (entry: T) => string | null,
  getClient: (entry: T) => number | null,
  getOriginKey: (entry: T) => string | null,
  getRightOriginKey: (entry: T) => string | null,
): void {
  const prevIdx = itemOriginKey ? merged.findIndex((m) => getKey(m) === itemOriginKey) : -1;
  const foundRight = itemRightOriginKey
    ? merged.findIndex((m, idx) => idx > prevIdx && getKey(m) === itemRightOriginKey)
    : -1;
  const boundRight = foundRight === -1 ? merged.length : foundRight;
  let insertAt = prevIdx + 1;
  const itemsBeforeOrigin = new Set<string>();
  const conflictingItems = new Set<string>();
  for (let scan = prevIdx + 1; scan < boundRight; scan += 1) {
    const o = merged[scan]!;
    const oKey = getKey(o);
    if (oKey) {
      itemsBeforeOrigin.add(oKey);
      conflictingItems.add(oKey);
    }
    const oOrigin = getOriginKey(o);
    const oClient = getClient(o);
    if (oOrigin === itemOriginKey) {
      if (oClient !== null && oClient < itemClient) {
        insertAt = scan + 1;
        conflictingItems.clear();
      } else if (getRightOriginKey(o) === itemRightOriginKey) {
        break;
      }
    } else if (oOrigin !== null && itemsBeforeOrigin.has(oOrigin)) {
      if (!conflictingItems.has(oOrigin)) {
        insertAt = scan + 1;
        conflictingItems.clear();
      }
    } else {
      break;
    }
  }
  merged.splice(insertAt, 0, item);
}

function integratePendingYataEntries<T>(
  merged: T[],
  pendingInput: readonly T[],
  existingKeys: Set<string>,
  getKey: (entry: T) => string | null,
  getClient: (entry: T) => number | null,
  getClock: (entry: T) => number,
  getOriginKey: (entry: T) => string | null,
  getRightOriginKey: (entry: T) => string | null,
): void {
  const pending = [...pendingInput].sort(
    (a, b) => (getClient(a) ?? 0) - (getClient(b) ?? 0) || getClock(a) - getClock(b),
  );
  const pendingKeys = new Set<string>(
    pending.map((p) => getKey(p)).filter((k): k is string => k !== null),
  );
  while (pending.length > 0) {
    let idx = pending.findIndex((p) => {
      const orig = getOriginKey(p);
      const rOrig = getRightOriginKey(p);
      return (!orig || !pendingKeys.has(orig)) && (!rOrig || !pendingKeys.has(rOrig));
    });
    if (idx === -1) idx = 0;
    const [entry] = pending.splice(idx, 1);
    const key = getKey(entry!);
    if (key) pendingKeys.delete(key);
    if (key && existingKeys.has(key)) continue;
    const client = getClient(entry!);
    if (client === null) continue;
    integrateYataEntry(
      merged,
      entry!,
      client,
      getOriginKey(entry!),
      getRightOriginKey(entry!),
      getKey,
      getClient,
      getOriginKey,
      getRightOriginKey,
    );
    if (key) existingKeys.add(key);
  }
}

function mergeSavedWithRecordedXmlNode(
  saved: YjsSerializedXmlNode,
  recorded: YjsSerializedXmlNode | null,
  beforeStateVector: ReadonlyMap<number, number> | null,
  frameDeletedIds: readonly YjsDeletedIdTuple[],
  explicitDeletedRanges: readonly YjsDeletedIdTuple[],
): YjsSerializedXmlNode {
  const deletedByTx1 = (client: number, clock: number): boolean =>
    wasMarkDeletedByNonRevokedFrameTx({ client, clock }, frameDeletedIds, explicitDeletedRanges);
  const markTupleKey = (id: YjsMarkIdTuple | null | undefined): string | null =>
    id ? `${id[0]}:${id[1]}` : null;

  if (saved.t === "text" && (!recorded || recorded.t === "text")) {
    if (recorded && recorded.runs.some((r) => typeof r[2] !== "number" || typeof r[3] !== "number")) {
      return recorded;
    }
    type CharEntry = {
      readonly key: string;
      readonly client: number;
      readonly clock: number;
      readonly ch: string;
      readonly deleted: boolean;
      readonly fmt: readonly [string, unknown] | null;
      readonly attrs: Record<string, unknown>;
      readonly attrMarkIds: Record<string, YjsMarkIdTuple>;
      readonly isNew: boolean;
      readonly hasExplicitOrigins: boolean;
      readonly originKey: string | null;
      readonly rightOriginKey: string | null;
    };
    const expandRuns = (runs: readonly YjsSerializedTextRun[], markTx1Deleted: boolean): CharEntry[] => {
      const chars: CharEntry[] = [];
      for (const run of runs) {
        const [str, attrs, client, clock, attrMarkIds, tombstoneLen, origin, rightOrigin, formatOp] = run;
        if (typeof client !== "number" || typeof clock !== "number") continue;
        const hasExplicitOrigins = run.length >= 8;
        const runOriginKey = markTupleKey(origin);
        const runRightOriginKey = markTupleKey(rightOrigin);
        if (str.length === 0 && formatOp) {
          chars.push({
            key: `${client}:${clock}`,
            client,
            clock,
            ch: "",
            deleted: markTx1Deleted && deletedByTx1(client, clock),
            fmt: formatOp,
            attrs: {},
            attrMarkIds: {},
            isNew: isMarkCreatedInCurrentFrame([client, clock], beforeStateVector),
            hasExplicitOrigins,
            originKey: runOriginKey,
            rightOriginKey: runRightOriginKey,
          });
          continue;
        }
        if (str.length === 0 && typeof tombstoneLen === "number" && tombstoneLen > 0) {
          for (let i = 0; i < tombstoneLen; i += 1) {
            const chClock = clock + i;
            chars.push({
              key: `${client}:${chClock}`,
              client,
              clock: chClock,
              ch: "",
              deleted: true,
              fmt: null,
              attrs: {},
              attrMarkIds: {},
              isNew: isMarkCreatedInCurrentFrame([client, chClock], beforeStateVector),
              hasExplicitOrigins,
              originKey: i === 0 ? runOriginKey : `${client}:${chClock - 1}`,
              rightOriginKey: runRightOriginKey,
            });
          }
          continue;
        }
        for (let i = 0; i < str.length; i += 1) {
          const chClock = clock + i;
          const isDeleted = markTx1Deleted && deletedByTx1(client, chClock);
          const nextAttrs: Record<string, unknown> = attrs ? { ...attrs } : {};
          const nextMarkIds: Record<string, YjsMarkIdTuple> = attrMarkIds ? { ...attrMarkIds } : {};
          if (markTx1Deleted && !recorded && !isDeleted) {
            for (const [k, markId] of Object.entries(nextMarkIds)) {
              if (deletedByTx1(markId[0], markId[1])) {
                delete nextAttrs[k];
                delete nextMarkIds[k];
              }
            }
          }
          chars.push({
            key: `${client}:${chClock}`,
            client,
            clock: chClock,
            ch: str[i]!,
            deleted: isDeleted,
            fmt: null,
            attrs: nextAttrs,
            attrMarkIds: nextMarkIds,
            isNew: isMarkCreatedInCurrentFrame([client, chClock], beforeStateVector),
            hasExplicitOrigins,
            originKey: i === 0 ? runOriginKey : `${client}:${chClock - 1}`,
            rightOriginKey: runRightOriginKey,
          });
        }
      }
      return chars;
    };
    const useFormatStream =
      saved.runs.every((r) => r.length >= 8)
      && (!recorded || recorded.runs.every((r) => r.length >= 8));
    const mergedChars = expandRuns(saved.runs, true);
    if (recorded) {
      const recordedChars = expandRuns(recorded.runs, false);
      if (!useFormatStream) {
        const recordedPreMap = new Map<string, CharEntry>();
        for (const rc of recordedChars) {
          if (!rc.isNew && !rc.deleted) recordedPreMap.set(rc.key, rc);
        }
        for (const mc of mergedChars) {
          if (mc.deleted) continue;
          const rec = recordedPreMap.get(mc.key);
          if (!rec) continue;
          for (const [k, markId] of Object.entries(mc.attrMarkIds)) {
            if (!(k in rec.attrs) && deletedByTx1(markId[0], markId[1])) {
              delete mc.attrs[k];
              delete mc.attrMarkIds[k];
            }
          }
          for (const [k, v] of Object.entries(rec.attrs)) {
            const recMark = rec.attrMarkIds[k];
            if (isMarkCreatedInCurrentFrame(recMark, beforeStateVector)) {
              mc.attrs[k] = v;
              if (recMark) mc.attrMarkIds[k] = recMark;
            }
          }
        }
      }
      const existingKeys = new Set<string>(mergedChars.map((m) => m.key));
      const newWithOrigins: CharEntry[] = [];
      for (let i = 0; i < recordedChars.length; i += 1) {
        const rc = recordedChars[i]!;
        if (!rc.isNew || existingKeys.has(rc.key)) continue;
        if (rc.hasExplicitOrigins) {
          newWithOrigins.push(rc);
        } else {
          let prevKey: string | null = null;
          for (let b = i - 1; b >= 0; b -= 1) {
            prevKey = recordedChars[b]!.key;
            break;
          }
          let nextKey: string | null = null;
          for (let f = i + 1; f < recordedChars.length; f += 1) {
            if (!recordedChars[f]!.isNew) {
              nextKey = recordedChars[f]!.key;
              break;
            }
          }
          newWithOrigins.push({ ...rc, originKey: prevKey, rightOriginKey: nextKey });
        }
      }
      integratePendingYataEntries(
        mergedChars,
        newWithOrigins,
        existingKeys,
        (c) => c.key,
        (c) => c.client,
        (c) => c.clock,
        (c) => c.originKey,
        (c) => c.rightOriginKey,
      );
    }
    const mergedRuns: YjsSerializedTextRun[] = [];
    const activeAttrs: Record<string, unknown> = {};
    for (const mc of mergedChars) {
      if (mc.deleted) continue;
      if (useFormatStream && mc.fmt) {
        if (mc.fmt[1] === null) delete activeAttrs[mc.fmt[0]];
        else activeAttrs[mc.fmt[0]] = mc.fmt[1];
        continue;
      }
      if (mc.ch.length === 0) continue;
      const rawAttrs = useFormatStream ? activeAttrs : mc.attrs;
      const attrKeys = Object.keys(rawAttrs).sort();
      const attrs = attrKeys.length > 0
        ? Object.fromEntries(attrKeys.map((k) => [k, rawAttrs[k]]))
        : null;
      const last = mergedRuns[mergedRuns.length - 1];
      if (last && JSON.stringify(last[1]) === JSON.stringify(attrs)) {
        mergedRuns[mergedRuns.length - 1] = [last[0] + mc.ch, last[1]];
      } else {
        mergedRuns.push([mc.ch, attrs]);
      }
    }
    return { t: "text", ...(saved.id ? { id: saved.id } : {}), runs: mergedRuns };
  }

  if (saved.t === "el" && (!recorded || recorded.t === "el")) {
    if (recorded && recorded.children.some((c) => !c.id)) {
      return recorded;
    }
    let mergedAttrs: Record<string, unknown>;
    if (saved.attrHistory && (!recorded || recorded.attrHistory)) {
      mergedAttrs = {};
      const attrKeys = new Set<string>([
        ...Object.keys(saved.attrHistory),
        ...Object.keys(recorded?.attrHistory ?? {}),
      ]);
      type AttrNode = {
        readonly key: string;
        readonly client: number;
        readonly clock: number;
        readonly deleted: boolean;
        readonly val: unknown;
        readonly originKey: string | null;
        readonly rightOriginKey: string | null;
      };
      const toAttrNode = (e: YjsSerializedAttrEntry, markDel: boolean): AttrNode => ({
        key: `${e[0]}:${e[1]}`,
        client: e[0],
        clock: e[1],
        deleted: e[2] || (markDel && deletedByTx1(e[0], e[1])),
        val: e[3],
        originKey: markTupleKey(e[4]),
        rightOriginKey: markTupleKey(e[5]),
      });
      for (const k of attrKeys) {
        const mergedChain = (saved.attrHistory[k] ?? []).map((e) => toAttrNode(e, true));
        const existingAttrKeys = new Set<string>(mergedChain.map((a) => a.key));
        const recChain = recorded?.attrHistory?.[k];
        if (recChain) {
          const pendingAttrs = recChain
            .filter((e) => isMarkCreatedInCurrentFrame([e[0], e[1]], beforeStateVector) && !existingAttrKeys.has(`${e[0]}:${e[1]}`))
            .map((e) => toAttrNode(e, false));
          integratePendingYataEntries(
            mergedChain,
            pendingAttrs,
            existingAttrKeys,
            (a) => a.key,
            (a) => a.client,
            (a) => a.clock,
            (a) => a.originKey,
            (a) => a.rightOriginKey,
          );
        }
        const winner = mergedChain[mergedChain.length - 1];
        if (winner && !winner.deleted) {
          mergedAttrs[k] = winner.val;
        }
      }
    } else {
      mergedAttrs = saved.attrs ? { ...saved.attrs } : {};
      if (saved.attrMarkIds) {
        for (const [k, markId] of Object.entries(saved.attrMarkIds)) {
          if ((!recorded || !recorded.attrs || !(k in recorded.attrs)) && deletedByTx1(markId[0], markId[1])) {
            delete mergedAttrs[k];
          }
        }
      }
      if (recorded?.attrs) {
        for (const [k, v] of Object.entries(recorded.attrs)) {
          const recMark = recorded.attrMarkIds?.[k];
          if (isMarkCreatedInCurrentFrame(recMark, beforeStateVector)) {
            mergedAttrs[k] = v;
          }
        }
      }
    }
    const recordedById = new Map<string, YjsSerializedXmlNode>();
    if (recorded) {
      for (const rc of recorded.children) {
        if (rc.id && rc.t !== "del") recordedById.set(`${rc.id[0]}:${rc.id[1]}`, rc);
      }
    }
    const mergedChildren: YjsSerializedXmlNode[] = [];
    for (const sc of saved.children) {
      if (sc.t === "del") {
        mergedChildren.push(sc);
        continue;
      }
      if (sc.id && deletedByTx1(sc.id[0], sc.id[1])) {
        mergedChildren.push({
          t: "del",
          id: sc.id,
          ...(sc.origin !== undefined ? { origin: sc.origin } : {}),
          ...(sc.rightOrigin !== undefined ? { rightOrigin: sc.rightOrigin } : {}),
        });
        continue;
      }
      const rc = sc.id ? recordedById.get(`${sc.id[0]}:${sc.id[1]}`) : undefined;
      const mergedChild =
        rc || !recorded
          ? mergeSavedWithRecordedXmlNode(sc, rc ?? null, beforeStateVector, frameDeletedIds, explicitDeletedRanges)
          : sc;
      mergedChildren.push({
        ...mergedChild,
        ...(sc.origin !== undefined ? { origin: sc.origin } : {}),
        ...(sc.rightOrigin !== undefined ? { rightOrigin: sc.rightOrigin } : {}),
      } as YjsSerializedXmlNode);
    }
    if (recorded) {
      const childKey = (n: YjsSerializedXmlNode): string | null => (n.id ? `${n.id[0]}:${n.id[1]}` : null);
      const existingChildKeys = new Set<string>(mergedChildren.map((m) => childKey(m)).filter((k): k is string => k !== null));
      const newChildren: YjsSerializedXmlNode[] = [];
      for (let i = 0; i < recorded.children.length; i += 1) {
        const rc = recorded.children[i]!;
        if (!rc.id || !isMarkCreatedInCurrentFrame(rc.id, beforeStateVector)) continue;
        const rcKey = `${rc.id[0]}:${rc.id[1]}`;
        if (existingChildKeys.has(rcKey)) continue;
        const hasExp = rc.origin !== undefined || rc.rightOrigin !== undefined;
        if (hasExp) {
          newChildren.push(rc);
        } else {
          const prevId = i > 0 ? (recorded.children[i - 1]!.id ?? null) : null;
          let nextId: YjsMarkIdTuple | null = null;
          for (let f = i + 1; f < recorded.children.length; f += 1) {
            const nxt = recorded.children[f]!;
            if (nxt.id && !isMarkCreatedInCurrentFrame(nxt.id, beforeStateVector)) {
              nextId = nxt.id;
              break;
            }
          }
          newChildren.push({ ...rc, origin: prevId, rightOrigin: nextId } as YjsSerializedXmlNode);
        }
      }
      integratePendingYataEntries(
        mergedChildren,
        newChildren,
        existingChildKeys,
        childKey,
        (n) => (n.id ? n.id[0] : null),
        (n) => (n.id ? n.id[1] : 0),
        (n) => markTupleKey(n.origin),
        (n) => markTupleKey(n.rightOrigin),
      );
    }
    return {
      t: "el",
      ...(saved.id ? { id: saved.id } : {}),
      name: saved.name,
      attrs: Object.keys(mergedAttrs).length > 0 ? mergedAttrs : null,
      children: mergedChildren.filter((c) => c.t !== "del"),
    };
  }

  return recorded ?? saved;
}

type YjsRawAttrItem = {
  readonly id: { readonly client: number; readonly clock: number };
  readonly left?: YjsRawAttrItem | null;
  readonly origin?: { readonly client: number; readonly clock: number } | null;
  readonly rightOrigin?: { readonly client: number; readonly clock: number } | null;
  readonly length: number;
  readonly deleted: boolean;
  readonly content?: { readonly arr?: readonly unknown[] };
};

function readXmlElementMap(el: Y.XmlElement): Map<string, YjsRawAttrItem> | undefined {
  return (el as unknown as { _map?: Map<string, YjsRawAttrItem> })._map;
}

function readXmlElementAttrValue(
  el: Y.XmlElement,
  key: string,
): { readonly present: boolean; readonly value: unknown; readonly head: YjsRawAttrItem | null } {
  const head = readXmlElementMap(el)?.get(key) ?? null;
  const present = Boolean(head && !head.deleted && Array.isArray(head.content?.arr) && head.content.arr.length > 0);
  const value = present ? head!.content!.arr![head!.content!.arr!.length - 1] : null;
  return { present, value, head };
}

function setXmlElementAttrRaw(el: Y.XmlElement, key: string, value: unknown): void {
  (el as unknown as { setAttribute(k: string, v: unknown): void }).setAttribute(key, value);
}

function capturePreSyncContainerChildren(
  container: Y.XmlFragment | Y.XmlElement,
  out: Map<Y.XmlFragment | Y.XmlElement, Map<string, Y.XmlElement | Y.XmlText>>,
  specsOut: Map<Y.XmlFragment | Y.XmlElement, Map<string, YjsSerializedXmlNode>>,
  elementAttrsOut: Map<Y.XmlElement, Map<string, SavedPreSyncElementAttr>>,
): void {
  const map = new Map<string, Y.XmlElement | Y.XmlText>();
  const specMap = new Map<string, YjsSerializedXmlNode>();
  forEachLiveContainerChild(container, (child, id) => {
    const childKey = `${id[0]}:${id[1]}`;
    map.set(childKey, child.clone());
    specMap.set(childKey, serializeLiveXmlNodeForPreSync(child, id));
    if (child instanceof Y.XmlElement) {
      const savedAttrs = new Map<string, SavedPreSyncElementAttr>();
      const rawMap = readXmlElementMap(child);
      if (rawMap) {
        for (const [key, head] of rawMap.entries()) {
          if (!head.deleted && Array.isArray(head.content?.arr) && head.content.arr.length > 0) {
            savedAttrs.set(key, {
              value: head.content.arr[head.content.arr.length - 1],
              markId: { client: head.id.client, clock: head.id.clock },
            });
          }
        }
      }
      elementAttrsOut.set(child, savedAttrs);
      capturePreSyncContainerChildren(child, out, specsOut, elementAttrsOut);
    }
  });
  if (map.size > 0) {
    out.set(container, map);
    specsOut.set(container, specMap);
  }
}

function capturePreSyncFragmentSnapshot(fragment: Y.XmlFragment): PreSyncFragmentSnapshot {
  const nodes: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, nodes);
  const rangesByNode = new Map<Y.XmlText, SavedPreSyncTextRange[]>();
  for (const node of nodes) {
    const ranges: SavedPreSyncTextRange[] = [];
    const activeAttrs: Record<string, unknown> = {};
    const activeAttrMarkIds: Record<string, { readonly client: number; readonly clock: number }> = {};
    let cur = firstYjsItem(node);
    while (cur) {
      if (!cur.deleted && !cur.countable && typeof cur.content?.key === "string") {
        const key = cur.content.key;
        if (cur.content.value === null) {
          delete activeAttrs[key];
          delete activeAttrMarkIds[key];
        } else {
          activeAttrs[key] = cur.content.value;
          activeAttrMarkIds[key] = { client: cur.id.client, clock: cur.id.clock };
        }
      }
      if (!cur.deleted && cur.countable && typeof cur.content?.str === "string" && cur.length > 0) {
        const attrKeys = Object.keys(activeAttrs);
        ranges.push({
          client: cur.id.client,
          startClock: cur.id.clock,
          endClock: cur.id.clock + cur.length - 1,
          str: cur.content.str,
          ...(attrKeys.length > 0 ? { attrs: { ...activeAttrs }, attrMarkIds: { ...activeAttrMarkIds } } : {}),
        });
      }
      cur = cur.right;
    }
    rangesByNode.set(node, ranges);
  }
  const childrenByContainer = new Map<Y.XmlFragment | Y.XmlElement, Map<string, Y.XmlElement | Y.XmlText>>();
  const childSpecsByContainer = new Map<Y.XmlFragment | Y.XmlElement, Map<string, YjsSerializedXmlNode>>();
  const elementAttrsByNode = new Map<Y.XmlElement, Map<string, SavedPreSyncElementAttr>>();
  capturePreSyncContainerChildren(fragment, childrenByContainer, childSpecsByContainer, elementAttrsByNode);
  return {
    markdown: readShardFragment(fragment),
    nodes,
    rangesByNode,
    childrenByContainer,
    childSpecsByContainer,
    elementAttrsByNode,
  };
}

function lookupSavedDeletedSlice(
  ranges: readonly SavedPreSyncTextRange[],
  client: number,
  clock: number,
  length: number,
): {
  readonly str: string;
  readonly attrs?: Readonly<Record<string, unknown>>;
  readonly attrMarkIds?: Readonly<Record<string, { readonly client: number; readonly clock: number }>>;
} | null {
  for (const r of ranges) {
    if (r.client !== client) continue;
    if (clock >= r.startClock && clock + length - 1 <= r.endClock) {
      return {
        str: r.str.slice(clock - r.startClock, clock - r.startClock + length),
        ...(r.attrs ? { attrs: r.attrs } : {}),
        ...(r.attrMarkIds ? { attrMarkIds: r.attrMarkIds } : {}),
      };
    }
  }
  return null;
}

function mergeRestoreAttributes(
  savedAttrs: Readonly<Record<string, unknown>> | undefined,
  liveActiveAttrs: Readonly<Record<string, unknown>>,
): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = savedAttrs ? { ...savedAttrs } : {};
  for (const key of Object.keys(liveActiveAttrs)) {
    if (!savedAttrs || !(key in savedAttrs)) {
      out[key] = null;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * True ONLY when a newly created element `el` (with Yjs item `item`) belongs SOLELY to a
 * revoked recovery op and holds ZERO surviving non-revoked content (#158-1, #161):
 *  - Any `Y.XmlText` descendant must have 0 remaining text.
 *  - Any non-text leaf (`horizontal_rule`, `image`, `hard_break`) is removable ONLY if its
 *    own CRDT `(client, clock)` falls inside `createdIdentityRanges` (created by the revoked
 *    recovery transaction itself — NEVER a separate user-inserted `horizontal_rule`!).
 *  - Container elements are removable only when they either matched `createdIdentityRanges`
 *    or contained an `excisedTextNode` AND every descendant passes recursively.
 */
function xmlSubtreeBelongsSolelyToRevokedOp(
  el: Y.XmlElement | Y.XmlText,
  rootItem: YjsTextItemNode,
  excisedTextNodes: ReadonlySet<Y.XmlText>,
  createdIdentityRanges: ReadonlyArray<{ readonly client: number; readonly minClock: number; readonly maxClock: number }>,
): boolean {
  let sawRevokedOrigin = itemMatchesIdentityRanges(rootItem, createdIdentityRanges);
  const check = (node: Y.XmlElement | Y.XmlText, item: YjsTextItemNode | null): boolean => {
    if (node instanceof Y.XmlText) {
      if (excisedTextNodes.has(node)) sawRevokedOrigin = true;
      return plainTextOfYjsXmlText(node).length === 0;
    }
    if (node.length === 0) {
      const leafItem = item ?? (node as unknown as { _item?: YjsTextItemNode | null })._item ?? null;
      if (!leafItem || !itemMatchesIdentityRanges(leafItem, createdIdentityRanges)) {
        return false;
      }
      sawRevokedOrigin = true;
      return true;
    }
    for (let i = 0; i < node.length; i += 1) {
      const child = node.get(i);
      if (!(child instanceof Y.XmlElement || child instanceof Y.XmlText)) return false;
      const childItem = (child as unknown as { _item?: YjsTextItemNode | null })._item ?? null;
      if (!check(child, childItem)) return false;
    }
    return true;
  };
  return check(el, rootItem) && sawRevokedOrigin;
}

function collectLiveContainers(
  container: Y.XmlFragment | Y.XmlElement,
  out: Set<Y.XmlFragment | Y.XmlElement>,
): void {
  out.add(container);
  for (let i = 0; i < container.length; i += 1) {
    const child = container.get(i);
    if (child instanceof Y.XmlElement) {
      collectLiveContainers(child, out);
    }
  }
}

function restoreDroppedChildrenInContainer(
  container: Y.XmlFragment | Y.XmlElement,
  savedChildrenById: ReadonlyMap<string, Y.XmlElement | Y.XmlText>,
  savedChildSpecsById: ReadonlyMap<string, YjsSerializedXmlNode>,
  deletedChildrenById: ReadonlyMap<string, YjsDeletedChildTuple>,
  beforeStateVector: ReadonlyMap<number, number> | null,
  frameDeletedIds: readonly YjsDeletedIdTuple[],
  explicitDeletedRanges: readonly YjsDeletedIdTuple[],
  excisedTextNodes: ReadonlySet<Y.XmlText>,
  createdIdentityRanges: ReadonlyArray<{ readonly client: number; readonly minClock: number; readonly maxClock: number }>,
  hasLegacyAnchor: boolean,
): boolean {
  const containerItems: YjsTextItemNode[] = [];
  const liveIndices: number[] = [];
  const emptyRevokedShells: Array<Y.XmlElement | Y.XmlText> = [];
  let cur = firstYjsItem(container);
  let liveIdx = 0;
  while (cur) {
    containerItems.push(cur);
    liveIndices.push(liveIdx);
    if (!cur.deleted && cur.countable) {
      const child = cur.content?.type;
      if (
        (child instanceof Y.XmlElement || child instanceof Y.XmlText)
        && !savedChildrenById.has(`${cur.id.client}:${cur.id.clock}`)
        && xmlSubtreeBelongsSolelyToRevokedOp(child, cur, excisedTextNodes, createdIdentityRanges)
      ) {
        emptyRevokedShells.push(child);
      }
      liveIdx += 1;
    }
    cur = cur.right;
  }

  const shellSet = new Set<unknown>(emptyRevokedShells);
  const legacyContainerAdjacent = new Uint8Array(containerItems.length);
  if (hasLegacyAnchor && emptyRevokedShells.length > 0) {
    let runStart = 0;
    while (runStart < containerItems.length) {
      const isDeletedOrShell = (item: YjsTextItemNode) =>
        item.deleted || shellSet.has(item.content?.type);
      if (!isDeletedOrShell(containerItems[runStart]!)) {
        runStart += 1;
        continue;
      }
      let runEnd = runStart;
      let touchesShell = false;
      while (runEnd < containerItems.length && isDeletedOrShell(containerItems[runEnd]!)) {
        if (shellSet.has(containerItems[runEnd]!.content?.type)) touchesShell = true;
        runEnd += 1;
      }
      if (touchesShell) {
        for (let k = runStart; k < runEnd; k += 1) legacyContainerAdjacent[k] = 1;
      }
      runStart = runEnd;
    }
  }

  const childInsertions: Array<{ readonly index: number; readonly clone: Y.XmlElement | Y.XmlText }> = [];
  for (let i = 0; i < containerItems.length; i += 1) {
    const item = containerItems[i]!;
    if (!item.deleted) continue;
    const key = `${item.id.client}:${item.id.clock}`;
    const saved = savedChildrenById.get(key);
    const savedSpec = savedChildSpecsById.get(key);
    const recorded = deletedChildrenById.get(key);
    const hasNewerLocal = Boolean(
      recorded
      && (!saved || isMarkCreatedInCurrentFrame([recorded[2], recorded[3]], beforeStateVector)),
    );
    const matchedExplicit = explicitDeletedRanges.length > 0
      && intersectDeletedSliceWithExplicitIds(item.id.client, item.id.clock, 1, explicitDeletedRanges).length > 0;
    const matchedLegacy = legacyContainerAdjacent[i] === 1;
    if (matchedExplicit || matchedLegacy) {
      let clone: Y.XmlElement | Y.XmlText | undefined;
      if (hasNewerLocal && recorded) {
        const mergedSpec = savedSpec
          ? mergeSavedWithRecordedXmlNode(
              savedSpec,
              recorded[4],
              beforeStateVector,
              frameDeletedIds,
              explicitDeletedRanges,
            )
          : recorded[4];
        clone = materializeDeletedXmlNode(mergedSpec);
      } else if (savedSpec && frameDeletedIds.length > 0 && explicitDeletedRanges.length > 0) {
        // #183-1: Even when tx 1 only deleted chars/marks/attrs/children (0 new CRDT items,
        // so `deletedChildren` was omitted), prune tx-1 deletions (`frameDeletedIds \ anchor.deletedIds`)
        // from `savedSpec` before restoring so independent deletions never resurrect!
        clone = materializeDeletedXmlNode(
          mergeSavedWithRecordedXmlNode(
            savedSpec,
            null,
            beforeStateVector,
            frameDeletedIds,
            explicitDeletedRanges,
          ),
        );
      } else {
        clone = saved;
      }
      if (clone) {
        childInsertions.push({ index: liveIndices[i]!, clone });
      }
    }
  }

  let changed = false;
  for (let i = childInsertions.length - 1; i >= 0; i -= 1) {
    const ins = childInsertions[i]!;
    container.insert(ins.index, [ins.clone]);
    changed = true;
  }
  for (const shell of emptyRevokedShells) {
    const arr = container.toArray();
    const idx = arr.indexOf(shell);
    if (idx !== -1) {
      container.delete(idx, 1);
      changed = true;
    }
  }
  return changed;
}

function intersectDeletedSliceWithExplicitIds(
  client: number,
  clock: number,
  length: number,
  explicitDeletedRanges: readonly YjsDeletedIdTuple[],
): Array<{ readonly clock: number; readonly length: number }> {
  const itemEnd = clock + length - 1;
  const overlaps: Array<{ readonly clock: number; readonly length: number }> = [];
  for (const [delClient, delClock, delLen] of explicitDeletedRanges) {
    if (delClient !== client) continue;
    const ovStart = Math.max(clock, delClock);
    const ovEnd = Math.min(itemEnd, delClock + delLen - 1);
    if (ovStart <= ovEnd) {
      overlaps.push({ clock: ovStart, length: ovEnd - ovStart + 1 });
    }
  }
  overlaps.sort((a, b) => a.clock - b.clock);
  return overlaps;
}

function itemMatchesIdentityRanges(
  item: YjsTextItemNode,
  ranges: ReadonlyArray<{ readonly client: number; readonly minClock: number; readonly maxClock: number }>,
): boolean {
  const itemEnd = item.id.clock + item.length - 1;
  for (const r of ranges) {
    if (item.id.client === r.client && item.id.clock <= r.maxClock && itemEnd >= r.minClock) {
      return true;
    }
  }
  return false;
}

function lookupAnchorDeletedTextSlice(
  slices: readonly YjsDeletedTextSliceTuple[],
  client: number,
  clock: number,
  length: number,
): { readonly str: string; readonly attrs?: Readonly<Record<string, unknown>> } | null {
  for (const [sClient, sClock, sLen, sStr, sAttrs] of slices) {
    if (sClient !== client) continue;
    if (clock >= sClock && clock + length - 1 <= sClock + sLen - 1) {
      return {
        str: sStr.slice(clock - sClock, clock - sClock + length),
        ...(sAttrs ? { attrs: sAttrs } : {}),
      };
    }
  }
  return null;
}

function isMarkCreatedInCurrentFrame(
  markId: YjsMarkIdTuple | null | undefined,
  beforeStateVector: ReadonlyMap<number, number> | null,
): boolean {
  if (!markId || !beforeStateVector) return false;
  return markId[1] >= (beforeStateVector.get(markId[0]) ?? 0);
}

function wasMarkDeletedByNonRevokedFrameTx(
  markId: { readonly client: number; readonly clock: number } | undefined,
  frameDeletedIds: readonly YjsDeletedIdTuple[],
  explicitDeletedRanges: readonly YjsDeletedIdTuple[],
): boolean {
  if (!markId || frameDeletedIds.length === 0 || explicitDeletedRanges.length === 0) return false;
  return (
    intersectDeletedSliceWithExplicitIds(markId.client, markId.clock, 1, frameDeletedIds).length > 0
    && intersectDeletedSliceWithExplicitIds(markId.client, markId.clock, 1, explicitDeletedRanges).length === 0
  );
}

/**
 * Restores ONLY pre-existing content (and earlier same-frame non-revoked user edits)
 * overwritten or deleted by a revoked recovery op, preserving independent user edits
 * in the same merged sync frame AND concurrent edits from other windows (#149..#177).
 */
function restorePreExistingContentDeletedByRevokedOp(
  fragment: Y.XmlFragment,
  snapshot: PreSyncFragmentSnapshot,
  excisedAnchors: readonly IncomingRevokedRecoveryAnchor[],
  excisedTextNodes: ReadonlySet<Y.XmlText>,
  frameContext?: {
    readonly beforeStateVector: ReadonlyMap<number, number> | null;
    readonly frameDeletedIds: readonly YjsDeletedIdTuple[];
  },
): boolean {
  const beforeStateVector = frameContext?.beforeStateVector ?? null;
  const frameDeletedIds = frameContext?.frameDeletedIds ?? [];
  const explicitDeletedRanges: YjsDeletedIdTuple[] = [];
  const explicitDeletedTextSlices: YjsDeletedTextSliceTuple[] = [];
  const deletedChildrenById = new Map<string, YjsDeletedChildTuple>();
  const explicitFormatChanges: YjsFormatChangeTuple[] = [];
  const explicitAttrChanges: YjsElementAttrChangeTuple[] = [];
  const legacyIdentityRanges: Array<{ readonly client: number; readonly minClock: number; readonly maxClock: number }> = [];
  const createdIdentityRanges: Array<{ readonly client: number; readonly minClock: number; readonly maxClock: number }> = [];
  const legacyFormatCreatedRanges: Array<{ readonly client: number; readonly minClock: number; readonly maxClock: number }> = [];
  const legacyFormatDeletedRanges: YjsDeletedIdTuple[] = [];
  const legacyAttrCreatedRanges: Array<{ readonly client: number; readonly minClock: number; readonly maxClock: number }> = [];
  const legacyAttrDeletedRanges: YjsDeletedIdTuple[] = [];
  let hasLegacyAnchor = false;
  for (const anchor of excisedAnchors) {
    const hasExplicitFormat = anchor.formatChanges !== undefined && anchor.formatChanges.length > 0;
    const hasExplicitAttr = anchor.attrChanges !== undefined && anchor.attrChanges.length > 0;
    if (hasExplicitFormat) {
      for (const fc of anchor.formatChanges!) explicitFormatChanges.push(fc);
    }
    if (hasExplicitAttr) {
      for (const ac of anchor.attrChanges!) explicitAttrChanges.push(ac);
    }
    if (anchor.deletedTextSlices) {
      for (const sl of anchor.deletedTextSlices) explicitDeletedTextSlices.push(sl);
    }
    if (anchor.deletedChildren) {
      for (const dc of anchor.deletedChildren) deletedChildrenById.set(`${dc[0]}:${dc[1]}`, dc);
    }
    if (anchor.createdRange) {
      const range = {
        client: anchor.createdRange[0],
        minClock: anchor.createdRange[1],
        maxClock: anchor.createdRange[1] + anchor.createdRange[2] - 1,
      };
      createdIdentityRanges.push(range);
      if (!hasExplicitFormat) legacyFormatCreatedRanges.push(range);
      if (!hasExplicitAttr) legacyAttrCreatedRanges.push(range);
    }
    if (anchor.deletedIds !== undefined) {
      for (const tuple of anchor.deletedIds) {
        explicitDeletedRanges.push(tuple);
        if (!hasExplicitFormat) legacyFormatDeletedRanges.push(tuple);
        if (!hasExplicitAttr) legacyAttrDeletedRanges.push(tuple);
      }
    } else {
      hasLegacyAnchor = true;
    }
    if (anchor.startBytes && anchor.endBytes) {
      try {
        const sRel = Y.decodeRelativePosition(anchor.startBytes);
        const eRel = Y.decodeRelativePosition(anchor.endBytes);
        if (sRel.item && eRel.item && sRel.item.client === eRel.item.client && eRel.item.clock >= sRel.item.clock) {
          if (anchor.deletedIds === undefined) {
            legacyIdentityRanges.push({
              client: sRel.item.client,
              minClock: sRel.item.clock,
              maxClock: eRel.item.clock,
            });
          }
          if (!anchor.createdRange) {
            // Legacy fallback without explicit `createdRange`:
            //  - If `startRel.item` was created by `anchorClient`, items in `[startRel.item.clock, anchorClock - 1]`
            //    belong to this recovery op (#161).
            //  - If `startRel.item` belonged to a DIFFERENT client (e.g. format-only recovery on pre-existing
            //    `abc`, #167), any format/attr item created by `anchorClient` before `anchorClock` belongs to it!
            if (anchor.anchorClient === sRel.item.client) {
              const upperClock = anchor.anchorClock > eRel.item.clock ? anchor.anchorClock - 1 : eRel.item.clock;
              const range = {
                client: sRel.item.client,
                minClock: sRel.item.clock,
                maxClock: upperClock,
              };
              createdIdentityRanges.push(range);
              if (!hasExplicitFormat) legacyFormatCreatedRanges.push(range);
              if (!hasExplicitAttr) legacyAttrCreatedRanges.push(range);
            } else if (anchor.anchorClock > 0) {
              const range = {
                client: anchor.anchorClient,
                minClock: 0,
                maxClock: anchor.anchorClock - 1,
              };
              createdIdentityRanges.push(range);
              if (!hasExplicitFormat) legacyFormatCreatedRanges.push(range);
              if (!hasExplicitAttr) legacyAttrCreatedRanges.push(range);
            }
          }
        }
      } catch {
        // Malformed relative anchor — skip identity range.
      }
    }
  }
  if (
    explicitDeletedRanges.length === 0
    && explicitFormatChanges.length === 0
    && explicitAttrChanges.length === 0
    && !hasLegacyAnchor
    && createdIdentityRanges.length === 0
  ) {
    return false;
  }

  let restoredAny = false;
  const liveContainers = new Set<Y.XmlFragment | Y.XmlElement>();
  collectLiveContainers(fragment, liveContainers);
  // Restore dropped structural children inside EVERY surviving container (root fragment,
  // bullet_list, ordered_list, blockquote, etc., #158-2, #179) — including brand-new
  // same-frame paragraphs/items captured in `deletedChildren` — while removing ONLY
  // revoked-op nodes (`createdIdentityRanges`) and preserving user-inserted leaves!
  const emptySavedChildren: ReadonlyMap<string, Y.XmlElement | Y.XmlText> = new Map();
  const emptySavedSpecs: ReadonlyMap<string, YjsSerializedXmlNode> = new Map();
  for (const container of liveContainers) {
    const savedChildren = snapshot.childrenByContainer.get(container) ?? emptySavedChildren;
    const savedSpecs = snapshot.childSpecsByContainer.get(container) ?? emptySavedSpecs;
    if (savedChildren.size === 0 && deletedChildrenById.size === 0) continue;
    if (
      restoreDroppedChildrenInContainer(
        container,
        savedChildren,
        savedSpecs,
        deletedChildrenById,
        beforeStateVector,
        frameDeletedIds,
        explicitDeletedRanges,
        excisedTextNodes,
        createdIdentityRanges,
        hasLegacyAnchor,
      )
    ) {
      restoredAny = true;
    }
  }

  // #175 + #177: Revert `Y.XmlElement` attribute changes owned by revoked recovery ops while:
  //  - Preserving prior same-frame user edits (when `beforeMarkId` was created in this frame or
  //    an earlier non-revoked tx in this frame removed `saved.markId`, e.g. `## abc` -> user `#### abc`
  //    -> revoked `### abc` reverts cleanly to `#### abc`, not pre-frame `## abc`!),
  //  - Preserving concurrent edits from sibling windows (falling back to `preSyncSnapshot`),
  //  - Preserving subsequent user overwrites of the same attribute (`cur !== afterVal`).
  if (
    explicitAttrChanges.length > 0
    || legacyAttrCreatedRanges.length > 0
    || legacyAttrDeletedRanges.length > 0
  ) {
    for (const container of liveContainers) {
      if (!(container instanceof Y.XmlElement)) continue;
      const savedAttrs = snapshot.elementAttrsByNode.get(container);
      const elItem = (container as unknown as {
        _item?: { readonly id: { readonly client: number; readonly clock: number } } | null;
      })._item;
      const revertedKeys = new Set<string>();
      const applyAttrTarget = (key: string, targetPresent: boolean, targetVal: unknown): void => {
        const cur = readXmlElementAttrValue(container, key);
        if (targetPresent) {
          if (!cur.present || JSON.stringify(cur.value) !== JSON.stringify(targetVal)) {
            setXmlElementAttrRaw(container, key, targetVal);
            restoredAny = true;
          }
        } else if (cur.present) {
          container.removeAttribute(key);
          restoredAny = true;
        }
        revertedKeys.add(key);
      };
      if (explicitAttrChanges.length > 0 && elItem) {
        for (const ac of explicitAttrChanges) {
          const [acClient, acClock, key, afterPresent, afterVal, beforePresent, beforeVal, beforeMarkId] = ac;
          if (acClient !== elItem.id.client || acClock !== elItem.id.clock) continue;
          const cur = readXmlElementAttrValue(container, key);
          if (cur.present !== afterPresent || JSON.stringify(cur.value) !== JSON.stringify(afterVal)) continue;
          const saved = savedAttrs?.get(key);
          const useRecordedBefore =
            beforePresent !== undefined
            && (
              !savedAttrs
              || isMarkCreatedInCurrentFrame(beforeMarkId, beforeStateVector)
              || (!beforePresent && saved !== undefined && wasMarkDeletedByNonRevokedFrameTx(saved.markId, frameDeletedIds, explicitDeletedRanges))
            );
          if (useRecordedBefore) {
            applyAttrTarget(key, beforePresent, beforeVal);
          } else if (saved) {
            applyAttrTarget(key, true, saved.value);
          } else {
            applyAttrTarget(key, false, null);
          }
        }
      }
      if (savedAttrs && (legacyAttrCreatedRanges.length > 0 || legacyAttrDeletedRanges.length > 0)) {
        const rawMap = readXmlElementMap(container);
        const candidateKeys = new Set<string>([...savedAttrs.keys(), ...(rawMap ? rawMap.keys() : [])]);
        for (const key of candidateKeys) {
          if (revertedKeys.has(key)) continue;
          const cur = readXmlElementAttrValue(container, key);
          const saved = savedAttrs.get(key);
          if (
            cur.head
            && !cur.head.deleted
            && itemMatchesIdentityRanges(cur.head as unknown as YjsTextItemNode, legacyAttrCreatedRanges)
          ) {
            applyAttrTarget(key, Boolean(saved), saved?.value ?? null);
            continue;
          }
          if (!cur.present && saved && legacyAttrDeletedRanges.length > 0) {
            if (
              intersectDeletedSliceWithExplicitIds(
                saved.markId.client,
                saved.markId.clock,
                1,
                legacyAttrDeletedRanges,
              ).length > 0
            ) {
              applyAttrTarget(key, true, saved.value);
            }
          }
        }
      }
    }
  }

  const liveNodesAfter: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, liveNodesAfter);

  for (const node of liveNodesAfter) {
    const savedRanges = snapshot.rangesByNode.get(node) ?? [];
    const hasNodePreSync = savedRanges.length > 0;
    if (!hasNodePreSync && explicitFormatChanges.length === 0 && explicitDeletedTextSlices.length === 0) continue;
    const items: YjsTextItemNode[] = [];
    const offsets: number[] = [];
    const liveAttrsAtItem: Array<Readonly<Record<string, unknown>>> = [];
    const liveActiveAttrs: Record<string, unknown> = {};
    let cur = firstYjsItem(node);
    let offset = 0;
    while (cur) {
      applyFormatItemToAttrs(cur, liveActiveAttrs);
      items.push(cur);
      offsets.push(offset);
      liveAttrsAtItem.push({ ...liveActiveAttrs });
      if (!cur.deleted && cur.countable) offset += cur.length;
      cur = cur.right;
    }

    // For legacy anchors lacking explicit `deletedIds`, mark deleted-item runs contiguous
    // with excised recovery items (no live item in between).
    const legacyAdjacent = new Uint8Array(items.length);
    if (hasNodePreSync && legacyIdentityRanges.length > 0) {
      let runStart = 0;
      while (runStart < items.length) {
        if (!items[runStart]!.deleted) {
          runStart += 1;
          continue;
        }
        let runEnd = runStart;
        let touchesExcised = false;
        while (runEnd < items.length && items[runEnd]!.deleted) {
          if (itemMatchesIdentityRanges(items[runEnd]!, legacyIdentityRanges)) {
            touchesExcised = true;
          }
          runEnd += 1;
        }
        if (touchesExcised) {
          for (let k = runStart; k < runEnd; k += 1) legacyAdjacent[k] = 1;
        }
        runStart = runEnd;
      }
    }

    const insertions: Array<{ readonly offset: number; readonly str: string; readonly attrs?: Record<string, unknown> }> = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]!;
      if (!item.deleted) continue;
      if (explicitDeletedRanges.length > 0) {
        const overlaps = intersectDeletedSliceWithExplicitIds(
          item.id.client,
          item.id.clock,
          item.length,
          explicitDeletedRanges,
        );
        for (const ov of overlaps) {
          const slice =
            (hasNodePreSync ? lookupSavedDeletedSlice(savedRanges, item.id.client, ov.clock, ov.length) : null)
            ?? (explicitDeletedTextSlices.length > 0
              ? lookupAnchorDeletedTextSlice(explicitDeletedTextSlices, item.id.client, ov.clock, ov.length)
              : null);
          if (slice && slice.str.length > 0) {
            insertions.push({
              offset: offsets[i]!,
              str: slice.str,
              attrs: mergeRestoreAttributes(slice.attrs, liveAttrsAtItem[i]!),
            });
          }
        }
      } else if (legacyAdjacent[i] === 1) {
        const slice = lookupSavedDeletedSlice(savedRanges, item.id.client, item.id.clock, item.length);
        if (slice && slice.str.length > 0) {
          insertions.push({
            offset: offsets[i]!,
            str: slice.str,
            attrs: mergeRestoreAttributes(slice.attrs, liveAttrsAtItem[i]!),
          });
        }
      }
    }
    for (let i = insertions.length - 1; i >= 0; i -= 1) {
      const ins = insertions[i]!;
      node.insert(ins.offset, ins.str, ins.attrs);
      restoredAny = true;
    }

    // #167 + #170 + #173 + #177: Exact per-character format rollback!
    if (
      explicitFormatChanges.length > 0
      || (hasNodePreSync && (legacyFormatCreatedRanges.length > 0 || legacyFormatDeletedRanges.length > 0))
    ) {
      const formatReverts: Array<{ readonly offset: number; readonly length: number; readonly attrs: Record<string, unknown> }> = [];
      const postActiveAttrs: Record<string, unknown> = {};
      const activeFormatFromRevoked = new Map<string, boolean>();
      let postCur = firstYjsItem(node);
      let postOffset = 0;
      while (postCur) {
        if (!postCur.deleted && !postCur.countable && typeof postCur.content?.key === "string") {
          const key = postCur.content.key;
          const isRevokedMark = itemMatchesIdentityRanges(postCur, legacyFormatCreatedRanges);
          if (postCur.content.value === null) {
            delete postActiveAttrs[key];
          } else {
            postActiveAttrs[key] = postCur.content.value;
          }
          activeFormatFromRevoked.set(key, isRevokedMark);
        } else if (postCur.deleted && !postCur.countable) {
          const isRevokedBoundary =
            itemMatchesIdentityRanges(postCur, legacyFormatCreatedRanges)
            || (legacyFormatDeletedRanges.length > 0
              && intersectDeletedSliceWithExplicitIds(
                postCur.id.client,
                postCur.id.clock,
                1,
                legacyFormatDeletedRanges,
              ).length > 0);
          if (isRevokedBoundary) {
            activeFormatFromRevoked.clear();
          }
        } else if (!postCur.deleted && postCur.countable) {
          if (explicitFormatChanges.length > 0) {
            const itemStart = postCur.id.clock;
            const itemEnd = itemStart + postCur.length - 1;
            for (const fc of explicitFormatChanges) {
              const [fcClient, fcClock, fcLen, key, afterVal, recordedBeforeVal, beforeMarkId] = fc;
              if (fcClient !== postCur.id.client) continue;
              const ovStart = Math.max(itemStart, fcClock);
              const ovEnd = Math.min(itemEnd, fcClock + fcLen - 1);
              if (ovStart > ovEnd) continue;
              const subLen = ovEnd - ovStart + 1;
              const preSlice = hasNodePreSync
                ? lookupSavedDeletedSlice(savedRanges, postCur.id.client, ovStart, subLen)
                : null;
              const hasRecordedBefore = fc.length >= 6;
              let targetBeforeVal: unknown;
              if (
                hasRecordedBefore
                && (
                  !preSlice
                  || isMarkCreatedInCurrentFrame(beforeMarkId, beforeStateVector)
                  || (recordedBeforeVal === null && wasMarkDeletedByNonRevokedFrameTx(preSlice.attrMarkIds?.[key], frameDeletedIds, explicitDeletedRanges))
                )
              ) {
                targetBeforeVal = recordedBeforeVal ?? null;
              } else if (preSlice) {
                targetBeforeVal = preSlice.attrs && key in preSlice.attrs ? preSlice.attrs[key] : null;
              } else {
                continue;
              }
              const currentVal = key in postActiveAttrs ? postActiveAttrs[key] : null;
              if (
                JSON.stringify(currentVal) === JSON.stringify(afterVal)
                && JSON.stringify(targetBeforeVal) !== JSON.stringify(currentVal)
              ) {
                formatReverts.push({
                  offset: postOffset + (ovStart - itemStart),
                  length: subLen,
                  attrs: { [key]: targetBeforeVal },
                });
              }
            }
          }
          if (hasNodePreSync && (legacyFormatCreatedRanges.length > 0 || legacyFormatDeletedRanges.length > 0)) {
            const preSlice = lookupSavedDeletedSlice(savedRanges, postCur.id.client, postCur.id.clock, postCur.length);
            if (preSlice) {
              const patchAttrs: Record<string, unknown> = {};
              let needsRevert = false;
              for (const [key, ownedByRevoked] of activeFormatFromRevoked.entries()) {
                if (!ownedByRevoked) continue;
                const beforeVal = preSlice.attrs && key in preSlice.attrs ? preSlice.attrs[key] : null;
                const afterVal = key in postActiveAttrs ? postActiveAttrs[key] : null;
                if (JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
                  patchAttrs[key] = beforeVal;
                  needsRevert = true;
                }
              }
              if (legacyFormatDeletedRanges.length > 0 && preSlice.attrMarkIds) {
                for (const [key, markId] of Object.entries(preSlice.attrMarkIds)) {
                  if (key in patchAttrs) continue;
                  if (
                    intersectDeletedSliceWithExplicitIds(
                      markId.client,
                      markId.clock,
                      1,
                      legacyFormatDeletedRanges,
                    ).length === 0
                  ) {
                    continue;
                  }
                  const beforeVal = preSlice.attrs && key in preSlice.attrs ? preSlice.attrs[key] : null;
                  const afterVal = key in postActiveAttrs ? postActiveAttrs[key] : null;
                  if (JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
                    patchAttrs[key] = beforeVal;
                    needsRevert = true;
                  }
                }
              }
              if (needsRevert) {
                formatReverts.push({ offset: postOffset, length: postCur.length, attrs: patchAttrs });
              }
            }
          }
          postOffset += postCur.length;
        }
        postCur = postCur.right;
      }
      for (const rev of formatReverts) {
        node.format(rev.offset, rev.length, rev.attrs);
        restoredAny = true;
      }
    }
  }
  return restoredAny;
}

function toUint8Array(raw: unknown): Uint8Array | null {
  if (raw instanceof Uint8Array) return raw;
  if (Array.isArray(raw) && raw.every((n) => typeof n === "number")) {
    return Uint8Array.from(raw);
  }
  return null;
}

function hasLiveItemInCreatedRange(
  container: Y.XmlFragment | Y.XmlElement,
  range: YjsDeletedIdTuple,
): boolean {
  const minClock = range[1];
  const maxClock = range[1] + range[2] - 1;
  let cur = firstYjsItem(container);
  while (cur) {
    if (!cur.deleted && cur.countable) {
      const itemEnd = cur.id.clock + cur.length - 1;
      if (cur.id.client === range[0] && cur.id.clock <= maxClock && itemEnd >= minClock) {
        return true;
      }
      const child = cur.content?.type;
      if (child instanceof Y.XmlElement && hasLiveItemInCreatedRange(child, range)) {
        return true;
      }
    }
    cur = cur.right;
  }
  return false;
}

function hasLiveFormatChanges(
  fragment: Y.XmlFragment,
  formatChanges: readonly YjsFormatChangeTuple[],
): boolean {
  if (formatChanges.length === 0) return false;
  const nodes: Y.XmlText[] = [];
  collectYjsXmlTextNodes(fragment, nodes);
  for (const [fcClient, fcClock, fcLen, key, afterVal] of formatChanges) {
    const targetValJson = JSON.stringify(afterVal);
    const fcEnd = fcClock + fcLen - 1;
    let matchedChars = 0;
    for (const node of nodes) {
      const activeAttrs: Record<string, unknown> = {};
      let cur = firstYjsItem(node);
      while (cur) {
        applyFormatItemToAttrs(cur, activeAttrs);
        if (!cur.deleted && cur.countable && cur.id.client === fcClient) {
          const ovStart = Math.max(cur.id.clock, fcClock);
          const ovEnd = Math.min(cur.id.clock + cur.length - 1, fcEnd);
          if (ovStart <= ovEnd) {
            const currentVal = key in activeAttrs ? activeAttrs[key] : null;
            if (JSON.stringify(currentVal) !== targetValJson) return false;
            matchedChars += ovEnd - ovStart + 1;
          }
        }
        cur = cur.right;
      }
    }
    if (matchedChars < fcLen) return false;
  }
  return true;
}

function hasLiveElementAttrChanges(
  fragment: Y.XmlFragment,
  attrChanges: readonly YjsElementAttrChangeTuple[],
): boolean {
  if (attrChanges.length === 0) return false;
  const liveContainers = new Set<Y.XmlFragment | Y.XmlElement>();
  collectLiveContainers(fragment, liveContainers);
  const byId = new Map<string, Y.XmlElement>();
  for (const c of liveContainers) {
    if (!(c instanceof Y.XmlElement)) continue;
    const id = (c as unknown as { _item?: { readonly id: { readonly client: number; readonly clock: number } } | null })._item?.id;
    if (id) byId.set(`${id.client}:${id.clock}`, c);
  }
  for (const [acClient, acClock, key, afterPresent, afterVal] of attrChanges) {
    const el = byId.get(`${acClient}:${acClock}`);
    if (!el) return false;
    const cur = readXmlElementAttrValue(el, key);
    if (cur.present !== afterPresent || JSON.stringify(cur.value) !== JSON.stringify(afterVal)) {
      return false;
    }
  }
  return true;
}

/**
 * Classifies every `recoveryOpId` recorded in `doc`'s `Y.Map("xmatrix_recovery_ops")`
 * into `live` (anchor intact AND exact text equality, or live structural node in
 * `createdRange` for text-less drafts like `---`, #163, or live `formatChanges`/`attrChanges`,
 * #173, #175) vs `invalidated` (deleted, undone, revoked, or partially deleted). A late
 * out-of-band `FLUSH` carrying an `invalidated` opId MUST NEVER resurrect it (#123-2)!
 */
function classifyYjsRecoveryOps(
  doc: Y.Doc,
  fragment: Y.XmlFragment,
): { readonly live: string[]; readonly invalidated: ReadonlySet<string> } {
  const map = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
  const live: string[] = [];
  const invalidated = new Set<string>();
  if (map.size === 0) return { live, invalidated };
  map.forEach((rawValue, opId) => {
    if (!opId || typeof rawValue !== "object" || rawValue === null) return;
    const rec = rawValue as {
      startRel?: unknown;
      endRel?: unknown;
      text?: unknown;
      revoked?: unknown;
      createdRange?: unknown;
      formatChanges?: unknown;
      attrChanges?: unknown;
    };
    if (rec.revoked === true) {
      invalidated.add(opId);
      return;
    }
    const createdRange = parseSingleIdTuple(rec.createdRange);
    const formatChanges = parseFormatChangeTuples(rec.formatChanges);
    const attrChanges = parseElementAttrChangeTuples(rec.attrChanges);
    const startBytes = toUint8Array(rec.startRel);
    const endBytes = toUint8Array(rec.endRel);
    if (typeof rec.text !== "string" || rec.text.length === 0) {
      // Text-less structural, format-removal, or element-attribute recovery op (#163, #173, #175):
      if (
        (createdRange && hasLiveItemInCreatedRange(fragment, createdRange))
        || (formatChanges && formatChanges.length > 0 && hasLiveFormatChanges(fragment, formatChanges))
        || (attrChanges && attrChanges.length > 0 && hasLiveElementAttrChanges(fragment, attrChanges))
      ) {
        live.push(opId);
      } else {
        invalidated.add(opId);
      }
      return;
    }
    if (!startBytes || !endBytes) {
      invalidated.add(opId);
      return;
    }
    try {
      const absStart = Y.createAbsolutePositionFromRelativePosition(
        Y.decodeRelativePosition(startBytes),
        doc,
      );
      const absEnd = Y.createAbsolutePositionFromRelativePosition(
        Y.decodeRelativePosition(endBytes),
        doc,
      );
      if (!absStart || !absEnd) {
        invalidated.add(opId);
        return;
      }
      const liveText = readYjsRangeText(fragment, absStart.type, absStart.index, absEnd.type, absEnd.index);
      const formatStillLive =
        !formatChanges || formatChanges.length === 0 || hasLiveFormatChanges(fragment, formatChanges);
      const attrsStillLive =
        !attrChanges || attrChanges.length === 0 || hasLiveElementAttrChanges(fragment, attrChanges);
      if (liveText === rec.text && formatStillLive && attrsStillLive) {
        live.push(opId);
      } else {
        invalidated.add(opId);
      }
    } catch {
      invalidated.add(opId);
    }
  });
  return { live, invalidated };
}

function clearYjsRecoveryOps(doc: Y.Doc, opIds: readonly string[]): void {
  if (opIds.length === 0) return;
  const map = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
  const existing = opIds.filter((id) => map.has(id));
  if (existing.length === 0) return;
  doc.transact(() => {
    for (const id of existing) {
      map.delete(id);
    }
  }, ORIGIN_EXTERNAL);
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
  // Read pre-upgrade snapshots with an outstanding silent save. Current
  // sessions commit the notification atomically and never create new debt.
  private unnotifiedCommit = false;
  private lastFlushOutcomeState: ChannelBlockFlushOutcome = "none";
  private editEpoch = 0;
  private lastEditor: ChannelBlockSessionPrincipal | undefined;
  private lastEditorConnectionId: string | undefined;
  private pendingFlushRecoveryOps: ChannelBlockPendingFlushRecoveryOps | null = null;
  private readonly revokedYjsRecoveryOpIds = new Set<string>();
  /** Un-integrated recovery-op anchor candidates buffered while their Yjs frame waits in `pendingStructs` (#137). */
  private readonly pendingRevokedAnchorCandidates = new Map<string, DecodedRecoveryAnchorCandidate>();
  /** Out-of-order Yjs updates carrying deletions or recovery anchors deferred until prerequisite clocks arrive so Yjs deleteSets never blank the live doc prematurely (#195). */
  private readonly pendingOutOfOrderUpdates: Array<{ readonly update: Uint8Array; readonly clientId: string }> = [];
  /** Clients whose out-of-order update hit defensive byte/slot caps and must be prompted with `SyncStep1` to resync losslessly (#214). */
  private readonly pendingOutOfOrderResyncClients = new Set<string>();
  private loading: Promise<void> | null = null;
  private flushing: Promise<ChannelBlockCommitResult | null> | null = null;
  private persisting: Promise<void> | null = null;
  private persistPending = false;
  private onUpdateHandler: ((update: Uint8Array, origin: unknown) => void) | null = null;
  private onRecoveryOpsMapChangeHandler: ((event: Y.YMapEvent<unknown>) => void) | null = null;
  /** Synchronous buffer used during `handleSyncFrame` so revoked text is excised BEFORE any sibling window receives a Yjs update (#143). */
  private bufferedBroadcastUpdates: Array<{ readonly update: Uint8Array; readonly origin: unknown }> | null = null;

  constructor(private readonly ports: ChannelBlockSessionPorts) {}

  get loaded(): boolean {
    return this.doc !== null;
  }

  get connectionCount(): number {
    return this.clients.size;
  }

  get hasPendingEdits(): boolean {
    return this.dirty;
  }

  get hasUnnotifiedCommit(): boolean {
    return this.unnotifiedCommit;
  }

  get lastFlushOutcome(): ChannelBlockFlushOutcome {
    return this.lastFlushOutcomeState;
  }

  get hasActiveAgentStream(): boolean {
    return this.activeAgentStream !== null;
  }

  get isUnpersisted(): boolean {
    return this.unpersisted;
  }

  get currentEditEpoch(): number {
    return this.editEpoch;
  }

  get currentEntityVersion(): number {
    return this.entityVersion;
  }

  get currentLiveRev(): number {
    return this.liveRev;
  }

  currentMarkdown(): string {
    return this.fragment ? readShardFragment(this.fragment) : "";
  }

  private canonicalCommittedBody(): string {
    if (this.committedCanonicalSource !== this.committedBody) {
      this.committedCanonicalSource = this.committedBody;
      this.committedCanonicalCache = canonicalBlockBody(this.committedBody);
    }
    return this.committedCanonicalCache;
  }

  private matchesCommittedBody(markdown: string): boolean {
    return markdown === this.committedBody || markdown === this.canonicalCommittedBody();
  }

  private readReconciledLatestLocal(persistedBody: string): {
    readonly rawLatestLocal: string;
    readonly latestLocal: string;
  } {
    const rawLatestLocal = readShardFragment(this.fragment!);
    const reconciledLatest = reconcileUnresolvedAttachmentRefs(
      this.committedBody,
      rawLatestLocal,
      persistedBody,
    );
    return {
      rawLatestLocal,
      latestLocal: this.matchesCommittedBody(reconciledLatest) ? this.committedBody : reconciledLatest,
    };
  }

  private isDivergedFromPersisted(markdown: string, persistedBody: string): boolean {
    return markdown !== persistedBody && markdown !== canonicalBlockBody(persistedBody);
  }

  /**
   * True when an idle-alarm flush has nothing to land: the only uncommitted
   * edits are commands being edited in place (a summon, handoff, connector
   * command, ` ```norn ` / ` ```collaborators ` block), which wait for an
   * explicit `shortcut` (`↵` / `⌘↵`) while prose lands live.
   */
  shouldDeferIdleFlush(options?: { readonly allowTombstoneEmpty?: boolean }): boolean {
    if (!this.dirty || !this.fragment) return false;
    const live = this.currentMarkdown();
    if (hasNewUnresolvedAttachmentRef(this.committedBody, live)) return true;
    if (live.trim().length === 0) {
      return !(options?.allowTombstoneEmpty === true && !this.hasAttachments && Boolean(this.ports.tombstoneBlock));
    }
    const plan = resolveBlockFlushPlan("idle", this.committedBody, live);
    if (plan.action !== "commit") return true;
    const body = plan.holdsCommands ? normalizeBlockBody(plan.body) : plan.body;
    return this.matchesCommittedBody(body);
  }

  /** True when the live Y.Doc currently holds a half-typed or malformed agent declaration. */
  hasIncompleteDeclaration(): boolean {
    if (!this.fragment) return false;
    return hasIncompleteAgentDeclaration(this.currentMarkdown());
  }

  /** Hydrates this block's isolated `Y.Doc` strictly on demand. */
  async ensureLoaded(
    principal?: ChannelBlockSessionPrincipal,
    persisted: ChannelBlockPersistedState | null = null,
    prefetchedHead?: ChannelBlockLoadedHead | null,
  ): Promise<void> {
    if (this.doc) return;
    if (!persisted && !principal && !prefetchedHead) {
      throw new Error("ChannelBlockSession requires a principal when loading without persisted state");
    }
    if (!this.loading) {
      this.loading = (async () => {
        const doc = new Y.Doc();
        const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
        const awareness = new awarenessProtocol.Awareness(doc);
        // Awareness expires stale states on a 3s interval, which keeps Durable Objects
        // from hibernating and holds test event loops open.
        clearInterval(awareness._checkInterval);
        // Server itself never publishes a synthetic awareness state.
        awareness.setLocalState(null);

        if (persisted) {
          Y.applyUpdate(doc, persisted.update, ORIGIN_HYDRATE);
          this.crdtEpoch = persisted.crdtEpoch || crypto.randomUUID();
          this.committedBody = normalizeBlockBody(persisted.committedBody);
          this.lastNotifiedBody = normalizeBlockBody(persisted.lastNotifiedBody ?? persisted.committedBody);
          this.entityVersion = persisted.entityVersion;
          this.liveRev = 0;
          this.unpersisted = false;
          this.hasAttachments = persisted.hasAttachments === true || prefetchedHead?.hasAttachments === true;
          this.dirty = persisted.dirty;
          this.unnotifiedCommit = persisted.unnotifiedCommit === true || this.lastNotifiedBody !== this.committedBody;
          this.lastEditor = persisted.lastEditor;
          const persistedOps = persisted.pendingFlushRecoveryOps;
          this.pendingFlushRecoveryOps = persistedOps
            && typeof persistedOps.body === "string"
            && Array.isArray(persistedOps.opIds)
            && persistedOps.opIds.length > 0
            ? {
                body: persistedOps.body,
                opIds: [...new Set(persistedOps.opIds.filter((s): s is string => typeof s === "string" && s.trim().length > 0))],
              }
            : null;
          this.revokedYjsRecoveryOpIds.clear();
          if (Array.isArray(persisted.revokedRecoveryOpIds)) {
            for (const id of persisted.revokedRecoveryOpIds) {
              if (typeof id === "string" && id.trim().length > 0) {
                this.revokedYjsRecoveryOpIds.add(id.trim());
              }
            }
          }
          this.pendingRevokedAnchorCandidates.clear();
          if (Array.isArray(persisted.pendingRevokedAnchorCandidates)) {
            for (const raw of persisted.pendingRevokedAnchorCandidates) {
              if (
                raw
                && typeof raw.idKey === "string"
                && typeof raw.client === "number"
                && typeof raw.clock === "number"
                && typeof raw.text === "string"
              ) {
                const startBytes = raw.startBytes ? toUint8Array(raw.startBytes) : null;
                const endBytes = raw.endBytes ? toUint8Array(raw.endBytes) : null;
                const deletedIds = parseDeletedIdTuples(raw.deletedIds);
                const createdRange = parseSingleIdTuple(raw.createdRange);
                const formatChanges = parseFormatChangeTuples(raw.formatChanges);
                const attrChanges = parseElementAttrChangeTuples(raw.attrChanges);
                const deletedTextSlices = parseDeletedTextSliceTuples(raw.deletedTextSlices);
                const deletedChildren = parseDeletedChildTuples(raw.deletedChildren);
                const hasDeltaIdentity =
                  (formatChanges !== undefined && formatChanges.length > 0)
                  || (attrChanges !== undefined && attrChanges.length > 0)
                  || (deletedIds !== undefined && deletedIds.length > 0);
                if ((startBytes && endBytes && raw.text.length > 0) || createdRange || hasDeltaIdentity) {
                  this.pendingRevokedAnchorCandidates.set(raw.idKey, {
                    idKey: raw.idKey,
                    client: raw.client,
                    clock: raw.clock,
                    directOpId: typeof raw.directOpId === "string" ? raw.directOpId : null,
                    startBytes,
                    endBytes,
                    text: raw.text,
                    ...(deletedIds !== undefined ? { deletedIds } : {}),
                    ...(createdRange !== undefined ? { createdRange } : {}),
                    ...(formatChanges !== undefined ? { formatChanges } : {}),
                    ...(attrChanges !== undefined ? { attrChanges } : {}),
                    ...(deletedTextSlices !== undefined ? { deletedTextSlices } : {}),
                    ...(deletedChildren !== undefined ? { deletedChildren } : {}),
                  });
                }
              }
            }
          }
          this.pendingOutOfOrderUpdates.length = 0;
          this.pendingOutOfOrderResyncClients.clear();
          if (Array.isArray(persisted.pendingOutOfOrderUpdates)) {
            for (const raw of persisted.pendingOutOfOrderUpdates) {
              if (raw && typeof raw.clientId === "string" && Array.isArray(raw.update) && raw.update.length > 0) {
                const bytes = toUint8Array(raw.update);
                if (bytes && bytes.byteLength > 2) {
                  this.pendingOutOfOrderUpdates.push({ update: bytes, clientId: raw.clientId });
                }
              }
            }
          }
        } else {
          const head = prefetchedHead ?? await this.ports.loadBlock(principal!);
          const normalized = normalizeBlockBody(head.body);
          this.crdtEpoch = crypto.randomUUID();
          if (head.crdtState) Y.applyUpdate(doc, head.crdtState, ORIGIN_HYDRATE);
          writeShardFragment(fragment, normalized, ORIGIN_HYDRATE);
          this.committedBody = normalized;
          this.lastNotifiedBody = normalized;
          this.entityVersion = head.entityVersion;
          this.liveRev = 0;
          this.unpersisted = false;
          this.hasAttachments = head.hasAttachments === true;
          this.dirty = false;
          this.unnotifiedCommit = false;
          this.lastEditor = undefined;
          this.pendingFlushRecoveryOps = null;
          this.revokedYjsRecoveryOpIds.clear();
          this.pendingRevokedAnchorCandidates.clear();
          this.pendingOutOfOrderUpdates.length = 0;
          this.pendingOutOfOrderResyncClients.clear();
        }

        this.attachDocListeners(doc);
        this.doc = doc;
        this.fragment = fragment;
        this.committedIdentity = liveIdentity(fragment);
        this.awareness = awareness;
        // Persist initial CRDT identity immediately (matching page-session.ts) so DO
        // hibernation never re-hydrates a disjoint Y.Doc with a fresh clientID.
        if (!persisted || !persisted.crdtEpoch) {
          await this.persistSnapshot();
        }
      })();
      this.loading.catch(() => {
        this.loading = null;
      });
    }
    await this.loading;
  }

  private resetTransientState(options: { readonly unpersisted: boolean; readonly crdtEpoch: string }): void {
    this.crdtEpoch = options.crdtEpoch;
    this.committedBody = "";
    this.committedCanonicalSource = null;
    this.committedCanonicalCache = "";
    this.lastNotifiedBody = "";
    this.entityVersion = 0;
    this.liveRev = 0;
    this.unpersisted = options.unpersisted;
    this.dirty = false;
    this.unnotifiedCommit = false;
    this.lastEditor = undefined;
    this.revokedYjsRecoveryOpIds.clear();
    this.pendingRevokedAnchorCandidates.clear();
    this.pendingOutOfOrderUpdates.length = 0;
    this.pendingOutOfOrderResyncClients.clear();
  }

  /**
   * Initializes an unpersisted in-memory `Y.Doc` for a brand-new block
   * (`entityVersion = 0`, 0 PostgreSQL reads/writes) so Agent streaming lands
   * directly on the single live DO object and checkpoints to PG only on close.
   */
  ensureLoadedForCreate(): void {
    if (this.doc) return;
    const doc = new Y.Doc();
    const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
    const awareness = new awarenessProtocol.Awareness(doc);
    clearInterval(awareness._checkInterval);
    awareness.setLocalState(null);
    this.resetTransientState({ unpersisted: true, crdtEpoch: crypto.randomUUID() });
    this.attachDocListeners(doc);
    this.doc = doc;
    this.fragment = fragment;
    this.committedIdentity = liveIdentity(fragment);
    this.awareness = awareness;
  }

  private sendYjsSyncStep1(connectionId: string): void {
    if (!this.doc || !this.clients.has(connectionId)) return;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeSyncStep1(encoder, this.doc);
    this.ports.send(connectionId, encoding.toUint8Array(encoder));
  }

  private broadcastYjsUpdate(update: Uint8Array, except?: string): void {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    this.ports.broadcast(encoding.toUint8Array(encoder), except);
  }

  private sendYjsUpdate(connectionId: string, update: Uint8Array): void {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    this.ports.send(connectionId, encoding.toUint8Array(encoder));
  }

  private attachDocListeners(doc: Y.Doc): void {
    const onUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin === ORIGIN_HYDRATE) return;
      if (this.bufferedBroadcastUpdates !== null) {
        this.bufferedBroadcastUpdates.push({ update, origin });
        return;
      }
      const except = typeof origin === "string" && this.clients.has(origin) ? origin : undefined;
      this.broadcastYjsUpdate(update, except);
    };
    const recoveryOpsMap = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
    const onRecoveryOpsMapChange = (event: Y.YMapEvent<unknown>) => {
      if (event.transaction.origin === ORIGIN_EXTERNAL || event.transaction.origin === ORIGIN_HYDRATE) {
        return;
      }
      for (const [opId, change] of event.changes.keys.entries()) {
        if (change.action === "delete") {
          this.revokedYjsRecoveryOpIds.add(opId);
        } else if (change.action === "add" || change.action === "update") {
          const val = recoveryOpsMap.get(opId);
          if (val && typeof val === "object" && (val as { revoked?: unknown }).revoked === true) {
            this.revokedYjsRecoveryOpIds.add(opId);
          }
        }
      }
    };
    doc.on("update", onUpdate);
    recoveryOpsMap.observe(onRecoveryOpsMapChange);
    this.onUpdateHandler = onUpdate;
    this.onRecoveryOpsMapChangeHandler = onRecoveryOpsMapChange;
  }

  private computeAgentStreamBody(mode: BlockStreamMode, baseBody: string, streamedText: string): string {
    if (mode === "append") {
      if (baseBody.trim().length > 0 && streamedText.trim().length > 0) {
        return normalizeBlockBody(`${baseBody}\n\n${streamedText}`);
      }
      if (baseBody.trim().length > 0) return normalizeBlockBody(baseBody);
      return normalizeBlockBody(streamedText);
    }
    return normalizeBlockBody(streamedText);
  }

  private buildStreamingStateFrame(
    stream: Pick<ActiveAgentBlockStream, "entityVersion" | "from" | "placement" | "since">,
    payload: { readonly body: string } | { readonly baseLiveRev: number; readonly append: string },
  ): HumanChannelBlockStateMessage {
    const createMeta = stream.entityVersion === 0
      ? {
          ...(stream.from ? { from: stream.from } : {}),
          ...(stream.placement ? { placement: stream.placement } : {}),
          since: stream.since,
        }
      : {};
    return {
      type: "channel_block_state",
      channelId: this.ports.channelId,
      blockId: this.ports.blockId,
      entityVersion: stream.entityVersion,
      liveRev: this.liveRev,
      status: "streaming",
      ...payload,
      ...createMeta,
    };
  }

  /**
   * Auto-aborts an Agent stream that stopped receiving deltas beyond
   * `AGENT_STREAM_INACTIVITY_TTL_MS` (e.g. if `RelayRuntimeLive` evicted
   * mid-stream), unlocking Human flushes and subsequent Agent writes.
   */
  expireStaleAgentStream(now = Date.now()): boolean {
    const stream = this.activeAgentStream;
    if (!stream || now - stream.lastActivityAt < AGENT_STREAM_INACTIVITY_TTL_MS) {
      return false;
    }
    this.abortAgentStream({ ownerId: stream.ownerId });
    return true;
  }

  private guardAgentStreamOp(
    ownerId: string,
    op: "open" | "delta" | "close" | "abort",
    incomingSeq?: number,
  ): "apply" | "duplicate" | ChannelBlockAgentStreamStepResult {
    if (!this.doc || !this.fragment) {
      return { ok: false, code: "session_inactive", error: "Block session is not loaded" };
    }
    if (op === "open") {
      this.expireStaleAgentStream();
    }
    const plan = blockStreamDoOpPlan({
      hasActiveStream: this.activeAgentStream !== null,
      sameOwner: this.activeAgentStream?.ownerId === ownerId,
      op,
      incomingSeq,
      lastSeq: this.activeAgentStream?.lastSeq ?? 0,
    });
    if (plan === "reject_conflict") {
      return { ok: false, code: "block_stream_conflict", error: "Another writer is currently streaming to this block" };
    }
    if (plan === "reject_not_open") {
      return { ok: false, code: "block_stream_not_open", error: "No active stream is open on this block" };
    }
    if (plan === "ignore_duplicate_seq") return "duplicate";
    return "apply";
  }

  private computeSafeLocalBody(incomingBody: string): string {
    const rawLocalBody = readShardFragment(this.fragment!);
    const reconciledLocal = reconcileUnresolvedAttachmentRefs(
      this.committedBody,
      rawLocalBody,
      incomingBody,
    );
    if (this.matchesCommittedBody(reconciledLocal)) {
      return this.committedBody;
    }
    if (hasNewUnresolvedAttachmentRef(this.committedBody, reconciledLocal)) {
      return this.committedBody;
    }
    const landed = landedCommandProjection(this.committedBody, reconciledLocal);
    if (landed === null) return this.committedBody;
    const projected = landed !== reconciledLocal ? normalizeBlockBody(landed) : reconciledLocal;
    return this.matchesCommittedBody(projected) ? this.committedBody : projected;
  }

  private emitExternalSyncNotice(entityVersion: number, authorLabel: string): void {
    this.ports.broadcast(
      encodeChannelBlockNotice({
        type: "external_sync",
        blockId: this.ports.blockId,
        entityVersion,
        authorLabel: authorLabel || "external",
        hadConflict: false,
      }),
    );
  }

  /**
   * Opens a single-writer Agent ephemeral preview stream isolated from the
   * Human `Y.XmlFragment`. Unclosed AI stream text NEVER enters `this.fragment`
   * (so Human blur/pause flushes can NEVER commit uncommitted AI drafts);
   * viewers receive monotonic `channel_block_state` preview frames, and the AI
   * output only enters authoritative content on explicit `closeAgentStream`.
   */
  openAgentStream(input: ChannelBlockAgentStreamOpenInput): ChannelBlockAgentStreamStepResult {
    const guard = this.guardAgentStreamOp(input.ownerId, "open");
    if (guard !== "apply") return guard === "duplicate" ? { ok: true, duplicate: true } : guard;
    const active = this.activeAgentStream;
    const initialText = input.initialText ?? "";
    // A same-writer open resumes the active draft. Only a close or explicit
    // abort ends that draft and permits an independent replacement.
    if (active && (active.mode !== input.mode || !initialText.startsWith(active.streamedText))) {
      active.lastSeq = null;
      return STREAM_PREFIX_MISMATCH;
    }
    if (
      !active &&
      input.mode !== "create" &&
      typeof input.expectedEntityVersion === "number" &&
      Number.isSafeInteger(input.expectedEntityVersion) &&
      input.expectedEntityVersion >= 1 &&
      this.entityVersion > 0 &&
      (input.expectedEntityVersion > this.entityVersion ||
        (input.expectedEntityVersion < this.entityVersion && typeof input.baseBody !== "string"))
    ) {
      return {
        ok: false,
        code: "block_stream_version_conflict",
        error: `Block version conflict (expected v${input.expectedEntityVersion}, current v${this.entityVersion})`,
      };
    }
    const baseBody = active?.baseBody ?? (input.mode === "create"
      ? ""
      : normalizeBlockBody(typeof input.baseBody === "string" ? input.baseBody : this.committedBody));
    const nextAgentBody = this.computeAgentStreamBody(input.mode, baseBody, initialText);
    const minLiveRev = typeof input.minLiveRev === "number"
      && Number.isSafeInteger(input.minLiveRev)
      && input.minLiveRev >= 0
      ? input.minLiveRev
      : 0;
    this.liveRev = blockStreamNextLiveRev(Math.max(this.liveRev, minLiveRev));
    const since = active?.since ?? input.since ?? Date.now();
    const placement = active?.placement ?? input.placement;
    const from = active?.from ?? input.from;
    const now = Date.now();
    this.activeAgentStream = {
      ownerId: input.ownerId,
      authorLabel: input.authorLabel || "agent",
      mode: input.mode,
      baseBody,
      entityVersion: active?.entityVersion ?? this.entityVersion,
      streamedText: initialText,
      lastSeq: input.initialSeq ?? 0,
      lastKeyframeAt: now,
      lastKeyframeLiveRev: this.liveRev,
      lastActivityAt: now,
      ...(placement ? { placement } : {}),
      ...(from ? { from } : {}),
      since,
    };
    return { ok: true, stateFrame: this.buildStreamingStateFrame(this.activeAgentStream, { body: nextAgentBody }) };
  }

  /**
   * Applies one strictly ordered, idempotent incremental Agent stream chunk
   * onto the isolated ephemeral stream buffer (never mutating Human Y.XmlFragment).
   */
  applyAgentStreamDelta(input: {
    readonly ownerId: string;
    readonly seq: number;
    readonly append: string;
  }): ChannelBlockAgentStreamStepResult {
    const guard = this.guardAgentStreamOp(input.ownerId, "delta", input.seq);
    if (guard === "duplicate") return { ok: true, duplicate: true };
    if (guard !== "apply") return guard;
    const stream = this.activeAgentStream!;
    if (stream.lastSeq === null || input.seq !== stream.lastSeq + 1) {
      return { ok: false, code: "block_stream_gap", error: "Missing stream prefix" };
    }
    const prevLiveRev = this.liveRev;
    const prevAgentBody = this.computeAgentStreamBody(stream.mode, stream.baseBody, stream.streamedText);
    stream.streamedText += input.append;
    stream.lastSeq = input.seq;
    const nextAgentBody = this.computeAgentStreamBody(stream.mode, stream.baseBody, stream.streamedText);
    this.liveRev = blockStreamNextLiveRev(this.liveRev);
    const isPureSuffix = nextAgentBody.startsWith(prevAgentBody) && nextAgentBody.length > prevAgentBody.length;
    // A viewer that missed a frame (socket reconnect, cross-cell hop, backpressure) drops every
    // later delta as a gap. A periodic full-body keyframe lets it heal within about a second
    // instead of showing nothing until the stream closes.
    const now = Date.now();
    stream.lastActivityAt = now;
    const keyframeDue = isPureSuffix && blockStreamKeyframeDue({
      sinceKeyframeMs: now - stream.lastKeyframeAt,
      revsSinceKeyframe: this.liveRev - stream.lastKeyframeLiveRev,
    });
    if (!isPureSuffix || keyframeDue) {
      stream.lastKeyframeAt = now;
      stream.lastKeyframeLiveRev = this.liveRev;
    }
    const payload = isPureSuffix && !keyframeDue
      ? { baseLiveRev: prevLiveRev, append: nextAgentBody.slice(prevAgentBody.length) }
      : { body: nextAgentBody };
    return { ok: true, stateFrame: this.buildStreamingStateFrame(stream, payload) };
  }

  private async runSerializedCommit<T>(work: () => Promise<T>): Promise<T> {
    while (this.flushing) {
      await this.flushing.catch(() => null);
    }
    const task = work();
    const tracked = task.then(() => null, () => null);
    this.flushing = tracked;
    try {
      return await task;
    } finally {
      if (this.flushing === tracked) this.flushing = null;
    }
  }

  /**
   * Closes the active Agent stream, checkpoints the converged block state to
   * PostgreSQL as the single writer, and emits either the dominating persisted
   * coordinate `(nextEntityVersion, 0)` or a monotonic rollback `(V, liveRev+1)`.
   */
  async closeAgentStream(input: {
    readonly ownerId: string;
    readonly finalBody?: string;
    readonly commitStream: (args: {
      readonly isCreate: boolean;
      readonly convergedBody: string;
      readonly baseBody: string;
      readonly placement?: BlockStreamPlacement;
      readonly recoveryOpIds?: readonly string[];
    }) => Promise<ChannelBlockAgentStreamCommitReceipt>;
  }): Promise<ChannelBlockAgentStreamCloseResult> {
    return this.runSerializedCommit(async (): Promise<ChannelBlockAgentStreamCloseResult> => {
      const guard = this.guardAgentStreamOp(input.ownerId, "close");
      if (guard !== "apply") return guard === "duplicate" ? { ok: true, duplicate: true } : guard;
      const stream = this.activeAgentStream!;
      if (stream.lastSeq === null && !input.finalBody?.startsWith(stream.streamedText.trimEnd())) {
        return STREAM_PREFIX_MISMATCH;
      }
      const finalStreamedText = typeof input.finalBody === "string" ? input.finalBody : stream.streamedText;
      const targetAgentBody = this.computeAgentStreamBody(stream.mode, stream.baseBody, finalStreamedText);
      const isCreate = this.unpersisted;
      let convergedBody = targetAgentBody;
      let safeLocalForCommit = this.committedBody;
      let humanMovedPastBase = false;
      if (!isCreate) {
        // Because AI stream previews never enter `this.fragment`, `safeLocalForCommit`
        // contains strictly pure Human edits — including BOTH live dirty edits AND
        // edits the Human already flushed to PG (`this.dirty === false`) while the
        // Agent stream was open. Never gate on `this.dirty`!
        safeLocalForCommit = this.computeSafeLocalBody(targetAgentBody);
        const canonicalStreamBase = safeLocalForCommit === stream.baseBody
          ? stream.baseBody
          : canonicalBlockBody(stream.baseBody);
        humanMovedPastBase =
          safeLocalForCommit !== stream.baseBody
          && safeLocalForCommit !== canonicalStreamBase;
        if (humanMovedPastBase) {
          if (stream.mode === "append") {
            convergedBody = this.computeAgentStreamBody("append", safeLocalForCommit, finalStreamedText);
          } else {
            let merged = mergePageConverging(
              `${stream.baseBody}\n`,
              `${safeLocalForCommit}\n`,
              `${targetAgentBody}\n`,
              "ours",
            );
            if (merged.overlaps > 0 && canonicalStreamBase !== stream.baseBody) {
              merged = mergePageConverging(
                `${canonicalStreamBase}\n`,
                `${canonicalBlockBody(safeLocalForCommit)}\n`,
                `${canonicalBlockBody(targetAgentBody)}\n`,
                "ours",
              );
            }
            if (merged.overlaps > 0) {
              const rollbackFrame = this.rollbackActiveAgentStream();
              return {
                ok: false,
                code: "edit_conflict_unmerged",
                error: "Concurrent edit conflicted with Agent stream",
                ...(rollbackFrame ? { stateFrame: rollbackFrame } : {}),
              };
            }
            convergedBody = normalizeBlockBody(merged.text);
          }
        }
      }
      const foldedRecoveryOpIds = !isCreate && humanMovedPastBase
        ? this.collectLiveRecoveryOpIds(safeLocalForCommit)
        : [];
      const epochBefore = this.editEpoch;
      try {
        const receipt = await input.commitStream({
          isCreate,
          convergedBody,
          baseBody: isCreate ? stream.baseBody : this.committedBody,
          ...(stream.placement ? { placement: stream.placement } : {}),
          ...(foldedRecoveryOpIds.length > 0 ? { recoveryOpIds: foldedRecoveryOpIds } : {}),
        });
        if (foldedRecoveryOpIds.length > 0) {
          this.clearSettledRecoveryOpIds(receipt.settledRecoveryOpIds ?? foldedRecoveryOpIds);
        }
        if (!this.doc || !this.fragment) {
          const committedVer = blockStreamCommitVersion(this.entityVersion, Number(receipt.entityVersion ?? 1));
          const persistedBody = typeof receipt.body === "string" ? normalizeBlockBody(receipt.body) : convergedBody;
          return {
            ok: true,
            entityVersion: committedVer,
            ...(typeof receipt.sequence === "number" ? { sequence: receipt.sequence } : {}),
            body: persistedBody,
            ...(typeof receipt.notice === "string" ? { notice: receipt.notice } : {}),
            stateFrame: {
              type: "channel_block_state",
              channelId: this.ports.channelId,
              blockId: this.ports.blockId,
              entityVersion: committedVer,
              liveRev: 0,
              status: "persisted",
              body: persistedBody,
            },
          };
        }
        const persistedBody = typeof receipt.body === "string"
          ? normalizeBlockBody(receipt.body)
          : convergedBody;
        const { rawLatestLocal, latestLocal } = this.readReconciledLatestLocal(persistedBody);
        const reconcileAction = isCreate
          ? "adopt_persisted"
          : blockSessionPostCommitReconcileAction({
              persistedEqBody: persistedBody === safeLocalForCommit,
              epochUnchanged: this.editEpoch === epochBefore && latestLocal === safeLocalForCommit,
              latestEqBody: latestLocal === safeLocalForCommit,
              latestEqPersisted: latestLocal === persistedBody,
            });
        let reconciled = persistedBody;
        if (reconcileAction === "noop") {
          reconciled = latestLocal;
        } else if (reconcileAction === "word_merge_prefer_live") {
          reconciled = normalizeBlockBody(
            mergePageConverging(
              `${safeLocalForCommit}\n`,
              `${latestLocal}\n`,
              `${persistedBody}\n`,
              "ours",
            ).text,
          );
        }
        if (reconciled !== rawLatestLocal) {
          writeShardFragment(this.fragment, reconciled, ORIGIN_EXTERNAL);
        }
        this.committedIdentity = liveIdentity(this.fragment);
        const nextVersion = blockStreamCommitVersion(
          this.entityVersion,
          typeof receipt.entityVersion === "number" ? receipt.entityVersion : this.entityVersion + 1,
        );
        this.committedBody = persistedBody;
        this.lastNotifiedBody = persistedBody;
        this.entityVersion = nextVersion;
        this.liveRev = 0;
        this.unpersisted = false;
        this.unnotifiedCommit = false;
        this.dirty = this.isDivergedFromPersisted(reconciled, persistedBody);
        this.activeAgentStream = null;
        if (this.clients.size > 0) {
          await this.persistSnapshot();
          this.emitExternalSyncNotice(nextVersion, stream.authorLabel);
        } else if (this.ports.persist && (!isCreate || this.dirty)) {
          await this.persistSnapshot();
        }
        return {
          ok: true,
          entityVersion: nextVersion,
          ...(typeof receipt.sequence === "number" ? { sequence: receipt.sequence } : {}),
          body: persistedBody,
          ...(typeof receipt.notice === "string" ? { notice: receipt.notice } : {}),
          stateFrame: {
            type: "channel_block_state",
            channelId: this.ports.channelId,
            blockId: this.ports.blockId,
            entityVersion: nextVersion,
            liveRev: 0,
            status: "persisted",
            body: persistedBody,
          },
        };
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : "commit_failed";
        const message = error instanceof Error ? error.message : "Failed to commit block stream";
        const rollbackFrame = this.rollbackActiveAgentStream();
        return {
          ok: false,
          code,
          error: message,
          ...(rollbackFrame ? { stateFrame: rollbackFrame } : {}),
        };
      }
    });
  }

  /**
   * Aborts an uncommitted Agent stream (e.g. steer interruption, unclosed marker,
   * or disconnect), rolling back the in-memory `Y.Doc` and emitting a strictly
   * newer `(entityVersion, liveRev + 1)` frame so every viewer converges cleanly.
   */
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
    this.liveRev = blockStreamNextLiveRev(this.liveRev);
    if (this.unpersisted) {
      const frame: HumanChannelBlockStateMessage = {
        type: "channel_block_state",
        channelId: this.ports.channelId,
        blockId: this.ports.blockId,
        entityVersion: 0,
        liveRev: this.liveRev,
        status: "abandoned",
      };
      if (this.clients.size === 0) {
        this.hibernate();
      }
      return frame;
    }
    // Human `Y.XmlFragment` was never written with unclosed AI preview text: keep it
    // untouched and emit a dominating persisted frame carrying `this.committedBody`.
    const finalBody = readShardFragment(this.fragment);
    this.dirty = !this.matchesCommittedBody(finalBody);
    const rollbackLiveRev = this.entityVersion > stream.entityVersion ? 0 : this.liveRev;
    if (rollbackLiveRev === 0) this.liveRev = 0;
    return {
      type: "channel_block_state",
      channelId: this.ports.channelId,
      blockId: this.ports.blockId,
      entityVersion: this.entityVersion,
      liveRev: rollbackLiveRev,
      status: "persisted",
      body: this.committedBody,
    };
  }

  private collectLiveRecoveryOpIds(body: string, explicitRecoveryOpIds?: readonly string[]): string[] {
    if (!this.doc || !this.fragment) return [];
    const { live: liveYjsOpIds, invalidated: invalidatedYjsOpIds } = classifyYjsRecoveryOps(this.doc, this.fragment);
    const blockedOpIds = new Set<string>(invalidatedYjsOpIds);
    for (const revokedId of this.revokedYjsRecoveryOpIds) {
      blockedOpIds.add(revokedId);
    }
    const mergedOpSet = new Set<string>();
    for (const liveId of liveYjsOpIds) {
      if (!blockedOpIds.has(liveId)) {
        mergedOpSet.add(liveId);
      }
    }
    if (explicitRecoveryOpIds !== undefined) {
      const normalizedFlushOps: string[] = [];
      for (const id of explicitRecoveryOpIds) {
        const trimmed = id.trim();
        if (trimmed && !blockedOpIds.has(trimmed)) {
          mergedOpSet.add(trimmed);
          normalizedFlushOps.push(trimmed);
        }
      }
      this.pendingFlushRecoveryOps = normalizedFlushOps.length > 0
        ? { body, opIds: [...new Set(normalizedFlushOps)] }
        : null;
    } else if (this.pendingFlushRecoveryOps && this.pendingFlushRecoveryOps.body === body) {
      for (const id of this.pendingFlushRecoveryOps.opIds) {
        if (!blockedOpIds.has(id)) {
          mergedOpSet.add(id);
        }
      }
    }
    return Array.from(mergedOpSet);
  }

  private clearSettledRecoveryOpIds(settledIds: readonly string[]): void {
    if (settledIds.length === 0) return;
    const settledSet = new Set(settledIds);
    if (this.pendingFlushRecoveryOps) {
      const remaining = this.pendingFlushRecoveryOps.opIds.filter((id) => !settledSet.has(id));
      this.pendingFlushRecoveryOps = remaining.length > 0
        ? { body: this.pendingFlushRecoveryOps.body, opIds: remaining }
        : null;
    }
    if (this.doc) {
      clearYjsRecoveryOps(this.doc, settledIds);
    }
  }

  private advanceEntityVersion(nextVersion: number): void {
    if (nextVersion > this.entityVersion) {
      this.entityVersion = nextVersion;
      if (!this.activeAgentStream) {
        this.liveRev = 0;
      }
    }
  }

  /** Syncs non-body authoritative metadata (such as attachment add/remove) without touching Yjs prose. */
  async applyExternalMetadata(input: {
    readonly entityVersion?: number;
    readonly hasAttachments?: boolean;
  }): Promise<{ applied: boolean }> {
    while (this.flushing) {
      await this.flushing.catch(() => null);
    }
    if (!this.doc || !this.fragment) return { applied: false };
    let changed = false;
    if (typeof input.entityVersion === "number" && input.entityVersion > this.entityVersion) {
      this.advanceEntityVersion(input.entityVersion);
      changed = true;
    }
    if (typeof input.hasAttachments === "boolean" && input.hasAttachments !== this.hasAttachments) {
      this.hasAttachments = input.hasAttachments;
      changed = true;
    }
    if (changed) {
      await this.persistSnapshot();
    }
    return { applied: changed };
  }

  connect(client: ChannelBlockSessionClient, options?: { resumed?: boolean }): void {
    if (!this.doc || !this.awareness) {
      throw new Error("ChannelBlockSession must be loaded before connecting clients");
    }
    this.clients.set(client.id, client);
    this.awarenessClientsByConn.set(client.id, new Set());
    if (options?.resumed) return;

    this.ports.send(
      client.id,
      encodeChannelBlockNotice({
        type: "session",
        channelId: this.ports.channelId,
        blockId: this.ports.blockId,
        canEdit: client.canEdit,
        entityVersion: this.entityVersion,
        crdtEpoch: this.crdtEpoch,
      }),
    );

    // Send SyncStep1 so client reconciles immediately.
    const syncEncoder = encoding.createEncoder();
    encoding.writeVarUint(syncEncoder, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeSyncStep1(syncEncoder, this.doc);
    this.ports.send(client.id, encoding.toUint8Array(syncEncoder));

    // Replay current peer awareness cursors/selections.
    const peerIds = Array.from(this.awareness.getStates().keys());
    if (peerIds.length > 0) {
      const awarenessEncoder = encoding.createEncoder();
      encoding.writeVarUint(awarenessEncoder, CHANNEL_BLOCK_YJS_MSG_AWARENESS);
      encoding.writeVarUint8Array(
        awarenessEncoder,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, peerIds),
      );
      this.ports.send(client.id, encoding.toUint8Array(awarenessEncoder));
    }
  }

  /**
   * Handles one binary frame from a connected client.
   * Returns a Promise ONLY when a `FLUSH` command triggers an async commit.
   */
  receive(connectionId: string, bytes: Uint8Array): Promise<void> | void {
    const client = this.clients.get(connectionId);
    if (!client || !this.doc || !this.awareness) return;
    const decoder = decoding.createDecoder(bytes);
    const kind = decoding.readVarUint(decoder);

    if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
      return this.handleSyncFrame(client, decoder);
    }

    if (kind === CHANNEL_BLOCK_YJS_MSG_AWARENESS) {
      const update = decoding.readVarUint8Array(decoder);
      this.handleAwarenessFrame(connectionId, update);
      return;
    }

    if (kind === CHANNEL_BLOCK_YJS_MSG_FLUSH) {
      if (!client.canEdit) {
        this.ports.send(
          connectionId,
          encodeChannelBlockNotice({
            type: "error",
            code: "channel_write_forbidden",
            message: "Write permission is required to save edits",
          }),
        );
        return;
      }
      const rawText = decoding.readVarString(decoder);
      let parsedJson: unknown;
      try {
        parsedJson = rawText ? JSON.parse(rawText) : {};
      } catch {
        this.ports.send(
          connectionId,
          encodeChannelBlockNotice({
            type: "error",
            code: "invalid_flush_payload",
            message: "Flush payload must be valid JSON",
          }),
        );
        return;
      }
      const payload = parseChannelBlockYjsFlushPayload(parsedJson);
      if (!payload) {
        this.ports.send(
          connectionId,
          encodeChannelBlockNotice({
            type: "error",
            code: "invalid_flush_payload",
            message: "Invalid flush payload",
          }),
        );
        return;
      }
      return this.flush({
        principal: client.principal,
        initiatorConnectionId: connectionId,
        reason: payload.reason,
        ...(payload.invocationSelections !== undefined
          ? { invocationSelections: payload.invocationSelections }
          : {}),
        ...(payload.commandId !== undefined ? { commandId: payload.commandId } : {}),
        ...(payload.expectedEntityVersion !== undefined
          ? { expectedEntityVersion: payload.expectedEntityVersion }
          : {}),
        ...(payload.recoveryOpIds !== undefined
          ? { recoveryOpIds: payload.recoveryOpIds }
          : {}),
      }).then(() => undefined);
    }
  }

  private buildMergedPendingPreSyncSnapshot(
    doc: Y.Doc,
    frag: Y.XmlFragment,
    combined: Uint8Array,
  ): PreSyncFragmentSnapshot | null {
    if (this.revokedYjsRecoveryOpIds.size === 0 || this.pendingRevokedAnchorCandidates.size === 0) {
      return null;
    }
    const revokedDeletedRanges: YjsDeletedIdTuple[] = [];
    for (const c of this.pendingRevokedAnchorCandidates.values()) {
      if ((c.directOpId === null || this.revokedYjsRecoveryOpIds.has(c.directOpId)) && c.deletedIds) {
        revokedDeletedRanges.push(...c.deletedIds);
      }
    }
    if (revokedDeletedRanges.length === 0) return null;
    const isRevokedDeleted = (c: number, k: number): boolean =>
      intersectDeletedSliceWithExplicitIds(c, k, 1, revokedDeletedRanges).length > 0;
    const baseSnap = capturePreSyncFragmentSnapshot(frag);
    const scratch = new Y.Doc({ gc: false });
    try {
      Y.applyUpdate(scratch, Y.encodeStateAsUpdate(doc));
      Y.applyUpdate(scratch, combined);
      const scratchFrag = scratch.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
      const enrichedSpecs = new Map<Y.XmlFragment | Y.XmlElement, Map<string, YjsSerializedXmlNode>>();
      for (const [container, map] of baseSnap.childSpecsByContainer.entries()) {
        enrichedSpecs.set(container, new Map(map));
      }
      const liveRootSpecs = enrichedSpecs.get(frag);
      if (liveRootSpecs) {
        let scCur = firstYjsItem(scratchFrag);
        while (scCur) {
          const key = `${scCur.id.client}:${scCur.id.clock}`;
          if (scCur.deleted && scCur.countable && liveRootSpecs.has(key) && isRevokedDeleted(scCur.id.client, scCur.id.clock)) {
            const child = scCur.content?.type;
            if (child instanceof Y.XmlElement || child instanceof Y.XmlText) {
              liveRootSpecs.set(
                key,
                serializeLiveXmlNodeForPreSync(
                  child,
                  [scCur.id.client, scCur.id.clock],
                  toYjsMarkTuple(scCur.origin),
                  toYjsMarkTuple(scCur.rightOrigin),
                  isRevokedDeleted,
                ),
              );
            }
          }
          scCur = scCur.right;
        }
      }
      return { ...baseSnap, childSpecsByContainer: enrichedSpecs };
    } finally {
      scratch.destroy();
    }
  }

  private processNewlyIntegratedRevokedAnchors(
    doc: Y.Doc,
    frag: Y.XmlFragment,
    preSyncSnapshot: PreSyncFragmentSnapshot | null,
    beforeStateVector: ReadonlyMap<number, number> | null,
    frameDeletedIds: readonly YjsDeletedIdTuple[],
  ): boolean {
    if (this.pendingRevokedAnchorCandidates.size === 0) return false;
    const svAfter = Y.decodeStateVector(Y.encodeStateVector(doc));
    const newlyIntegrated: DecodedRecoveryAnchorCandidate[] = [];
    for (const [idKey, candidate] of this.pendingRevokedAnchorCandidates.entries()) {
      if ((svAfter.get(candidate.client) ?? 0) > candidate.clock) {
        newlyIntegrated.push(candidate);
        this.pendingRevokedAnchorCandidates.delete(idKey);
      }
    }
    const incomingRevokedAnchors =
      newlyIntegrated.length > 0 && this.revokedYjsRecoveryOpIds.size > 0
        ? resolveIncomingRevokedAnchors(doc, newlyIntegrated, this.revokedYjsRecoveryOpIds)
        : [];
    if (incomingRevokedAnchors.length === 0) return false;
    doc.transact(() => {
      const map = doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP);
      const excisedTextNodes = new Set<Y.XmlText>();
      for (const anchor of incomingRevokedAnchors) {
        if (anchor.createdRange || (anchor.startBytes && anchor.endBytes)) {
          try {
            // Prefer exact CRDT character identity excision (#146, #167):
            // - Never deletes pre-existing characters (e.g. format-only `abc -> **abc**`)!
            // - Preserves user typing inserted inside a revoked span (`复!原` -> `!`)!
            const excisedByIdentity = exciseYjsItemsByRelativeIdentity(
              frag,
              anchor,
              preSyncSnapshot,
              excisedTextNodes,
            );
            if (!excisedByIdentity && !anchor.createdRange && anchor.startBytes && anchor.endBytes) {
              const startRel = Y.decodeRelativePosition(anchor.startBytes);
              const endRel = Y.decodeRelativePosition(anchor.endBytes);
              const absStart = Y.createAbsolutePositionFromRelativePosition(startRel, doc);
              const absEnd = Y.createAbsolutePositionFromRelativePosition(endRel, doc);
              const rangeTouchesPreExisting =
                absStart
                && absStart.type instanceof Y.XmlText
                && (preSyncSnapshot?.rangesByNode.get(absStart.type)?.length ?? 0) > 0
                && startRel.item
                && startRel.item.client !== anchor.anchorClient;
              if (
                !rangeTouchesPreExisting
                && absStart
                && absEnd
                && readYjsRangeText(frag, absStart.type, absStart.index, absEnd.type, absEnd.index) === anchor.text
              ) {
                if (absStart.type instanceof Y.XmlText) excisedTextNodes.add(absStart.type);
                if (absEnd.type instanceof Y.XmlText) excisedTextNodes.add(absEnd.type);
                deleteYjsRange(frag, absStart.type, absStart.index, absEnd.type, absEnd.index);
              }
            }
          } catch {
            // Invalid relative anchor — still reinforce tombstone below.
          }
        }
        map.set(anchor.opId, { revoked: true });
      }
      if (preSyncSnapshot) {
        restorePreExistingContentDeletedByRevokedOp(frag, preSyncSnapshot, incomingRevokedAnchors, excisedTextNodes, {
          beforeStateVector,
          frameDeletedIds,
        });
      }
    }, ORIGIN_EXTERNAL);
    return true;
  }

  private handleSyncFrame(client: ChannelBlockSessionClient, decoder: decoding.Decoder): Promise<void> | void {
    const doc = this.doc;
    if (!doc) return;
    const syncMessageType = decoding.peekVarUint(decoder);
    const isWriteUpdate =
      syncMessageType === syncProtocol.messageYjsSyncStep2 ||
      syncMessageType === syncProtocol.messageYjsUpdate;

    if (isWriteUpdate && !client.canEdit) {
      this.ports.send(
        client.id,
        encodeChannelBlockNotice({
          type: "error",
          code: "channel_write_forbidden",
          message: "Read-only viewers cannot edit this block",
        }),
      );
      return;
    }

    const replyEncoder = encoding.createEncoder();
    encoding.writeVarUint(replyEncoder, CHANNEL_BLOCK_YJS_MSG_SYNC);
    const beforeState = isWriteUpdate ? Y.encodeStateVector(doc) : null;
    const revokedSizeBefore = this.revokedYjsRecoveryOpIds.size;
    const pendingCandidatesSizeBefore = this.pendingRevokedAnchorCandidates.size;
    const pendingOutOfOrderSizeBefore = this.pendingOutOfOrderUpdates.length;
    // Decode any recovery-op anchors BEFORE `readSyncMessage` integrates/GCs LWW losers,
    // and buffer un-integrated out-of-order candidates until their prerequisite frames arrive (#137).
    const rawFrameUpdate = isWriteUpdate ? peekSyncFrameRawUpdate(decoder) : null;
    const frameCandidates = rawFrameUpdate ? decodeRecoveryAnchorCandidates(rawFrameUpdate) : [];
    const frameDeletedIds = rawFrameUpdate ? decodeUpdateDeletedIds(rawFrameUpdate) : [];
    const beforeStateVector = beforeState ? Y.decodeStateVector(beforeState) : null;
    for (const candidate of frameCandidates) {
      this.pendingRevokedAnchorCandidates.set(candidate.idKey, candidate);
    }
    // #195: Never feed an out-of-order Yjs update carrying a deleteSet or recovery anchor directly
    // into `doc` while its prerequisite structs are missing! Yjs quarantines missing structs in
    // `pendingStructs` yet applies `deleteSet` immediately, which would blank the live doc and
    // let another window's blur flush invoke `tombstoneBlock`. Defer the whole update cleanly until
    // its prerequisite frames arrive (persisted across DO restarts!).
    const shouldDeferOutOfOrder =
      Boolean(rawFrameUpdate)
      && Boolean(beforeStateVector)
      && (
        frameCandidates.length > 0
        || frameDeletedIds.length > 0
        || this.pendingOutOfOrderUpdates.length > 0
      )
      && hasMissingUpdatePrerequisites(rawFrameUpdate!, beforeStateVector!);
    let unlockedMergedPending: {
      readonly update: Uint8Array;
      readonly clientId: string;
      readonly preSyncOverride: PreSyncFragmentSnapshot | null;
    } | null = null;
    let pendingOutOfOrderMutated = false;
    if (shouldDeferOutOfOrder && rawFrameUpdate && beforeStateVector) {
      const copy = new Uint8Array(rawFrameUpdate);
      const duplicate = this.pendingOutOfOrderUpdates.some(
        (q) => q.update.byteLength === copy.byteLength && q.update.every((b, idx) => b === copy[idx]),
      );
      if (!duplicate) {
        const MAX_PENDING_OOO_SLOTS = 64;
        const MAX_PENDING_OOO_BYTES = 1024 * 1024;
        const totalBytes = this.pendingOutOfOrderUpdates.reduce((sum, q) => sum + q.update.byteLength, 0);
        const existingIdx = this.pendingOutOfOrderUpdates.findIndex((q) => q.clientId === client.id);
        if (existingIdx !== -1) {
          // #214: Compact same-client out-of-order updates in place via `Y.mergeUpdates` so bursts
          // (e.g. 65+ frames behind one delayed prerequisite) occupy ONE slot with zero silent drops!
          const existing = this.pendingOutOfOrderUpdates[existingIdx]!;
          const merged = Y.mergeUpdates([existing.update, copy]);
          if (totalBytes - existing.update.byteLength + merged.byteLength <= MAX_PENDING_OOO_BYTES) {
            this.pendingOutOfOrderUpdates[existingIdx] = { update: merged, clientId: client.id };
            pendingOutOfOrderMutated = true;
          } else {
            this.pendingOutOfOrderResyncClients.add(client.id);
            this.sendYjsSyncStep1(client.id);
          }
        } else if (
          this.pendingOutOfOrderUpdates.length < MAX_PENDING_OOO_SLOTS
          && totalBytes + copy.byteLength <= MAX_PENDING_OOO_BYTES
        ) {
          this.pendingOutOfOrderUpdates.push({ update: copy, clientId: client.id });
          pendingOutOfOrderMutated = true;
        } else {
          // Fail-closed resync (#214): never silently discard an edit if defensive caps are hit.
          this.pendingOutOfOrderResyncClients.add(client.id);
          this.sendYjsSyncStep1(client.id);
        }
      }
      // #199 + #210 + #214: Extract the maximal ready subset of `pendingOutOfOrderUpdates` via
      // fixpoint pruning (length >= 1, since same-client compaction can complete a single slot!)
      // so ready updates unlock immediately even while other windows stay incomplete.
      if (this.pendingOutOfOrderUpdates.length > 0 && this.fragment) {
        const readySubset = extractUnlockablePendingSubset(this.pendingOutOfOrderUpdates, beforeStateVector);
        if (readySubset.length > 0) {
          pendingOutOfOrderMutated = true;
          const combined = readySubset.length === 1
            ? readySubset[0]!.update
            : Y.mergeUpdates(readySubset.map((q) => q.update));
          const preSyncOverride = this.buildMergedPendingPreSyncSnapshot(doc, this.fragment, combined);
          const unlockedOrigin = readySubset.every((q) => q.clientId === client.id) ? client.id : ORIGIN_EXTERNAL;
          unlockedMergedPending = { update: combined, clientId: unlockedOrigin, preSyncOverride };
        }
      }
      if (!unlockedMergedPending) {
        if (
          this.pendingRevokedAnchorCandidates.size !== pendingCandidatesSizeBefore
          || this.pendingOutOfOrderUpdates.length !== pendingOutOfOrderSizeBefore
          || pendingOutOfOrderMutated
        ) {
          return this.persistSnapshot();
        }
        return;
      }
    }

    const bufferForRevocationFilter =
      isWriteUpdate
      && (
        this.revokedYjsRecoveryOpIds.size > 0
        || this.pendingRevokedAnchorCandidates.size > 0
        || this.pendingOutOfOrderUpdates.length > 0
        || unlockedMergedPending !== null
      );
    const preSyncSnapshot =
      unlockedMergedPending?.preSyncOverride
      ?? (bufferForRevocationFilter && this.fragment
        ? capturePreSyncFragmentSnapshot(this.fragment)
        : null);
    const capturedUpdates: Array<{ readonly update: Uint8Array; readonly origin: unknown }> = [];
    if (bufferForRevocationFilter) {
      this.bufferedBroadcastUpdates = capturedUpdates;
    }
    let excisedAny = false;
    let drainedOutOfOrderAny = unlockedMergedPending !== null;
    try {
      if (unlockedMergedPending) {
        const mergedDeletedIds = decodeUpdateDeletedIds(unlockedMergedPending.update);
        Y.applyUpdate(doc, unlockedMergedPending.update, unlockedMergedPending.clientId);
        if (this.fragment && this.processNewlyIntegratedRevokedAnchors(doc, this.fragment, preSyncSnapshot, beforeStateVector, mergedDeletedIds)) {
          excisedAny = true;
        }
      } else {
        syncProtocol.readSyncMessage(decoder, replyEncoder, doc, client.id);
        if (encoding.length(replyEncoder) > 1) {
          this.ports.send(client.id, encoding.toUint8Array(replyEncoder));
        }

        // #134-1 + #137 + #143 + #146 + #149: Inspect ALL candidates that actually became integrated
        // into `doc` during this step, excise revoked recovery-op characters by CRDT identity, AND
        // restore any pre-existing text deleted by a revoked replacement BEFORE broadcasting!
        if (this.fragment && this.processNewlyIntegratedRevokedAnchors(doc, this.fragment, preSyncSnapshot, beforeStateVector, frameDeletedIds)) {
          excisedAny = true;
        }
      }

      // #195 + #210: Drain any previously deferred out-of-order updates whose prerequisites are now
      // satisfied in causal order (individually OR as a gap-free subset), capturing a fresh
      // pre-sync snapshot before applying and revoking each unlocked update atomically!
      if (this.pendingOutOfOrderUpdates.length > 0 && this.fragment) {
        let progressed = true;
        while (progressed && this.pendingOutOfOrderUpdates.length > 0) {
          progressed = false;
          const currentSV = Y.decodeStateVector(Y.encodeStateVector(doc));
          const readyIdx = this.pendingOutOfOrderUpdates.findIndex(
            (q) => !hasMissingUpdatePrerequisites(q.update, currentSV),
          );
          if (readyIdx !== -1) {
            const [ready] = this.pendingOutOfOrderUpdates.splice(readyIdx, 1);
            if (!ready) break;
            drainedOutOfOrderAny = true;
            progressed = true;
            const queuedPreSync = this.buildMergedPendingPreSyncSnapshot(doc, this.fragment, ready.update)
              ?? capturePreSyncFragmentSnapshot(this.fragment);
            const queuedDeletedIds = decodeUpdateDeletedIds(ready.update);
            Y.applyUpdate(doc, ready.update, ready.clientId);
            if (this.processNewlyIntegratedRevokedAnchors(doc, this.fragment, queuedPreSync, currentSV, queuedDeletedIds)) {
              excisedAny = true;
            }
          } else if (this.pendingOutOfOrderUpdates.length >= 2) {
            const readySubset = extractUnlockablePendingSubset(this.pendingOutOfOrderUpdates, currentSV);
            if (readySubset.length === 0) break;
            drainedOutOfOrderAny = true;
            progressed = true;
            const combined = readySubset.length === 1
              ? readySubset[0]!.update
              : Y.mergeUpdates(readySubset.map((q) => q.update));
            const queuedPreSync = this.buildMergedPendingPreSyncSnapshot(doc, this.fragment, combined)
              ?? capturePreSyncFragmentSnapshot(this.fragment);
            const queuedDeletedIds = decodeUpdateDeletedIds(combined);
            const subsetOrigin = readySubset.every((q) => q.clientId === client.id) ? client.id : ORIGIN_EXTERNAL;
            Y.applyUpdate(doc, combined, subsetOrigin);
            if (this.processNewlyIntegratedRevokedAnchors(doc, this.fragment, queuedPreSync, currentSV, queuedDeletedIds)) {
              excisedAny = true;
            }
          }
        }
      }
      if (this.pendingOutOfOrderResyncClients.size > 0 && (drainedOutOfOrderAny || this.pendingOutOfOrderUpdates.length === 0)) {
        const toResync = [...this.pendingOutOfOrderResyncClients];
        this.pendingOutOfOrderResyncClients.clear();
        for (const connId of toResync) {
          this.sendYjsSyncStep1(connId);
        }
      }
    } finally {
      if (bufferForRevocationFilter) {
        this.bufferedBroadcastUpdates = null;
      }
    }

    if (capturedUpdates.length > 0) {
      if (excisedAny || drainedOutOfOrderAny) {
        // Atomic broadcast (#143, #195): sibling windows receive ONE merged update where unlocked
        // out-of-order updates and revoked excisions are ALREADY settled (never observing empty
        // blocks or transient revoked text), while the initiating client receives any compensating
        // updates not originated by itself.
        const mergedForSiblings = capturedUpdates.length === 1
          ? capturedUpdates[0]!.update
          : Y.mergeUpdates(capturedUpdates.map((item) => item.update));
        this.broadcastYjsUpdate(mergedForSiblings, client.id);
        const corrections = capturedUpdates
          .filter((item) => item.origin !== client.id)
          .map((item) => item.update);
        if (corrections.length > 0) {
          const correctionForInitiator = corrections.length === 1
            ? corrections[0]!
            : Y.mergeUpdates(corrections);
          this.sendYjsUpdate(client.id, correctionForInitiator);
        }
      } else {
        for (const item of capturedUpdates) {
          const except = typeof item.origin === "string" && this.clients.has(item.origin) ? item.origin : undefined;
          this.broadcastYjsUpdate(item.update, except);
        }
      }
    }

    if (isWriteUpdate && beforeState) {
      const diff = Y.encodeStateAsUpdate(doc, beforeState);
      if (diff.byteLength > 2 && this.fragment) {
        const currentMd = readShardFragment(this.fragment);
        if (this.pendingFlushRecoveryOps && this.pendingFlushRecoveryOps.body !== currentMd) {
          this.pendingFlushRecoveryOps = null;
        }
        if (!this.matchesCommittedBody(currentMd)) {
          this.dirty = true;
          this.editEpoch += 1;
          this.lastEditor = client.principal;
          this.lastEditorConnectionId = client.id;
          return this.persistSnapshot();
        }
        // User undid back to committedBody, revoked a recovery op, or queued/drained an
        // out-of-order recovery anchor candidate (#131-1, #140, #195): persist the Y.Doc + metadata
        // atomically so a DO restart keeps pending updates and anchor candidates in lockstep!
        if (
          this.dirty
          || this.revokedYjsRecoveryOpIds.size > revokedSizeBefore
          || this.pendingRevokedAnchorCandidates.size !== pendingCandidatesSizeBefore
          || this.pendingOutOfOrderUpdates.length !== pendingOutOfOrderSizeBefore
        ) {
          this.dirty = false;
          this.editEpoch += 1;
          this.lastEditor = client.principal;
          this.lastEditorConnectionId = client.id;
          return this.persistSnapshot();
        }
      } else if (
        this.pendingRevokedAnchorCandidates.size !== pendingCandidatesSizeBefore
        || this.pendingOutOfOrderUpdates.length !== pendingOutOfOrderSizeBefore
      ) {
        return this.persistSnapshot();
      }
    }
  }

  private handleAwarenessFrame(connectionId: string, update: Uint8Array): void {
    if (!this.awareness) return;
    const before = new Set(this.awareness.getStates().keys());
    awarenessProtocol.applyAwarenessUpdate(this.awareness, update, connectionId);
    const after = this.awareness.getStates();
    const tracked = this.awarenessClientsByConn.get(connectionId);
    if (tracked) {
      for (const id of after.keys()) {
        if (!before.has(id) || tracked.has(id)) tracked.add(id);
      }
      // Track updated clientIds parsed directly from awareness frame when existing.
      const dec = decoding.createDecoder(update);
      const count = decoding.readVarUint(dec);
      for (let i = 0; i < count; i += 1) {
        const clientId = decoding.readVarUint(dec);
        decoding.readVarUint(dec); // clock
        const stateJson = decoding.readVarString(dec);
        if (stateJson === "null") tracked.delete(clientId);
        else tracked.add(clientId);
      }
    }
    const relay = encoding.createEncoder();
    encoding.writeVarUint(relay, CHANNEL_BLOCK_YJS_MSG_AWARENESS);
    encoding.writeVarUint8Array(relay, update);
    this.ports.broadcast(encoding.toUint8Array(relay), connectionId);
  }

  /**
   * Flushes current Y.Doc content to authoritative PostgreSQL via `edit-message`.
   * Serialized single-flight; preserves `dirty` if new keystrokes arrive mid-commit.
   * Command-holding is derived solely from `reason` via `resolveBlockFlushPlan`
   * (only `"shortcut"` may land declarative commands — no boolean override exists).
   */
  async flush(options: ChannelBlockFlushOptions = {}): Promise<ChannelBlockCommitResult | null> {
    if (this.flushing) {
      await this.flushing;
      if (!blockSessionShouldRefillAfterWait(
        this.dirty, this.unnotifiedCommit, options.invocationSelections !== undefined,
      )) {
        return null;
      }
    }
    const task = this.performFlush(options);
    this.flushing = task;
    try {
      return await task;
    } finally {
      if (this.flushing === task) this.flushing = null;
    }
  }

  private async performFlush(options: ChannelBlockFlushOptions): Promise<ChannelBlockCommitResult | null> {
    this.lastFlushOutcomeState = "none";
    if (!this.doc || !this.fragment) {
      this.lastFlushOutcomeState = "deferred";
      return null;
    }
    const editor = options.principal ?? this.lastEditor;
    const epochBefore = this.editEpoch;
    const live = readShardFragment(this.fragment);
    if (hasNewUnresolvedAttachmentRef(this.committedBody, live)) {
      this.lastFlushOutcomeState = "deferred";
      return null;
    }
    const flushReason: BlockFlushReason = options.reason ?? "pause";
    const isBlankLive = live.trim().length === 0;
    const allowTombstoneEmpty =
      !this.hasAttachments
      && Boolean(this.ports.tombstoneBlock)
      && (flushReason === "blur" || flushReason === "shortcut" || flushReason === "navigate" || flushReason === "disconnect");
    const deferEmptyWhileEditing = flushReason === "pause" || flushReason === "idle";
    let body: string;
    if (isBlankLive) {
      body = "";
    } else {
      const plan = resolveBlockFlushPlan(flushReason, this.committedBody, live);
      if (plan.action !== "commit") {
        this.lastFlushOutcomeState = "deferred";
        return null;
      }
      body = plan.holdsCommands ? normalizeBlockBody(plan.body) : plan.body;
    }
    const commitReason: ChannelBlockYjsFlushReason | undefined =
      flushReason === "pause" || flushReason === "blur" || flushReason === "shortcut"
        ? flushReason
        : flushReason === "disconnect"
          ? "blur"
          : "pause";

    const action = blockSessionFlushAction({
      bodyEqCommitted: this.matchesCommittedBody(body),
      unnotifiedCommit: this.unnotifiedCommit,
      hasSelections: options.invocationSelections !== undefined,
      hasEditor: Boolean(editor),
      bodyBlank: body.trim().length === 0,
      epochUnchanged: this.editEpoch === epochBefore,
      allowTombstoneEmpty,
      deferEmptyWhileEditing,
    });
    if (action === "skip_clear_dirty") {
      this.dirty = body !== live;
      this.lastFlushOutcomeState = "deferred";
      return null;
    }
    if (action === "skip_keep_dirty") {
      this.lastFlushOutcomeState = "deferred";
      return null;
    }
    if (action === "tombstone_empty") {
      if (!editor || !this.ports.tombstoneBlock) {
        this.lastFlushOutcomeState = "deferred";
        return null;
      }
      const expectedEntityVersion = options.expectedEntityVersion ?? (this.entityVersion >= 1 ? this.entityVersion : undefined);
      try {
        if (
          options.expectedEntityVersion !== undefined
          && this.entityVersion >= 1
          && options.expectedEntityVersion !== this.entityVersion
        ) {
          throw Object.assign(new Error("Message version changed"), {
            code: "message_version_conflict",
            status: 409,
          });
        }
        await this.ports.tombstoneBlock({
          principal: editor,
          reason: "recalled",
          ...(options.commandId !== undefined ? { commandId: options.commandId } : {}),
          ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
        });
        await this.applyExternalTombstone("recalled");
        this.lastFlushOutcomeState = "committed";
        return null;
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : "tombstone_failed";
        const message = error instanceof Error ? error.message : "Failed to delete empty block";
        const isPermanentRejection = isPermanentFlushError(error, false);
        this.lastFlushOutcomeState = isPermanentRejection ? "permanent_error" : "transient_error";
        if (this.doc && this.fragment) {
          const liveNow = readShardFragment(this.fragment);
          if (isPermanentRejection) {
            if (liveNow.trim().length === 0 && this.committedBody.trim().length > 0) {
              writeShardFragment(this.fragment, this.committedBody, ORIGIN_EXTERNAL);
              this.dirty = false;
              await this.persistSnapshot();
            }
          } else {
            this.dirty = true;
            await this.persistSnapshot();
          }
        }
        this.ports.broadcast(
          encodeChannelBlockNotice({
            type: "error",
            code,
            message,
          }),
        );
        return null;
      }
    }
    if (action === "reject_empty") {
      this.lastFlushOutcomeState = "deferred";
      this.ports.broadcast(
        encodeChannelBlockNotice({
          type: "error",
          code: "empty_block_body",
          message: "Block content cannot be empty",
        }),
      );
      return null;
    }
    if (!editor) {
      this.lastFlushOutcomeState = "deferred";
      return null;
    }

    // Combine live atomic Yjs-embedded recovery ops (which survive disconnect before FLUSH
    // and automatically drop on undo OR partial deletion!) with body-bound FLUSH recoveryOpIds,
    // strictly filtering ALL sources (including live Yjs anchors re-injected by a sibling
    // window's stale SYNC frame, #131-2) through `blockedOpIds` (#123-2, #127-1, #131-2).
    const effectiveRecoveryOpIds = this.collectLiveRecoveryOpIds(body, options.recoveryOpIds);

    try {
      const diffPreviousBody = this.unnotifiedCommit && this.lastNotifiedBody !== body
        ? this.lastNotifiedBody
        : undefined;
      const identity = liveIdentity(this.fragment!);
      const changes = new LiveDocumentEdits(this.committedIdentity, identity);
      const committed = await this.ports.commitBlock({
        ...(body === live && changes.edits.length ? { liveEdits: changes } : {}),
        principal: editor,
        body,
        baseBody: this.committedBody,
        ...(diffPreviousBody !== undefined ? { diffPreviousBody } : {}),
        ...(commitReason ? { reason: commitReason } : {}),
        ...(options.invocationSelections !== undefined
          ? { invocationSelections: options.invocationSelections }
          : {}),
        ...(effectiveRecoveryOpIds.length > 0
          ? { recoveryOpIds: effectiveRecoveryOpIds }
          : {}),
      });
      if (effectiveRecoveryOpIds.length > 0) {
        this.clearSettledRecoveryOpIds(committed.settledRecoveryOpIds ?? effectiveRecoveryOpIds);
      }
      if (!this.doc || !this.fragment) return committed;
      const persistedBody = typeof committed.body === "string"
        ? normalizeBlockBody(committed.body)
        : body;
      const persistedEqBody = persistedBody === body;
      let reconciled = persistedBody;
      if (!persistedEqBody) {
        const latestLocal = readShardFragment(this.fragment);
        // Merge whenever the live Y.Doc diverges from the flushed projection (either
        // because keystrokes arrived mid-flush OR because `resolveBlockFlushPlan`
        // held unlanded command edits out of `body`), so `persistedBody` never wipes
        // live text in the browser — and NEVER injects conflict-marker blockquotes.
        const reconcileAction = blockSessionPostCommitReconcileAction({
          persistedEqBody,
          epochUnchanged: this.editEpoch === epochBefore && latestLocal === body,
          latestEqBody: latestLocal === body,
          latestEqPersisted: latestLocal === persistedBody,
        });
        if (reconcileAction === "noop") {
          reconciled = latestLocal;
        } else if (reconcileAction === "word_merge_prefer_live") {
          const merged = mergePageConverging(
            `${body}\n`,
            `${latestLocal}\n`,
            `${persistedBody}\n`,
            "ours",
          );
          reconciled = normalizeBlockBody(merged.text);
        }
        if (reconciled !== latestLocal) {
          writeShardFragment(this.fragment, reconciled, ORIGIN_EXTERNAL);
        }
      }
      // #134-2: Re-evaluate dirtiness against the LIVE Yjs fragment AFTER `persistedBody`
      // advances! If the user undid back to the OLD `committedBody` ("abc") while "a字bc"
      // was in flight, `latestPostCommit` ("abc") now diverges from `persistedBody` ("a字bc")
      // and MUST stay dirty so the undo is committed on disconnect/idle!
      const latestPostCommit = readShardFragment(this.fragment);
      const liveDivergedFromPersisted = this.isDivergedFromPersisted(latestPostCommit, persistedBody);
      this.dirty = blockSessionPostCommitDirty(
        persistedEqBody,
        !this.isDivergedFromPersisted(reconciled, persistedBody),
        this.editEpoch === epochBefore && !liveDivergedFromPersisted,
        liveDivergedFromPersisted,
      ) || liveDivergedFromPersisted || body !== live;
      this.committedIdentity = !this.isDivergedFromPersisted(live, persistedBody)
        ? identity
        : liveIdentity(this.fragment!);
      this.committedBody = persistedBody;
      this.lastNotifiedBody = persistedBody;
      this.advanceEntityVersion(committed.entityVersion);
      this.unnotifiedCommit = false;
      this.ports.broadcast(
        encodeChannelBlockNotice({
          type: "committed",
          blockId: this.ports.blockId,
          entityVersion: committed.entityVersion,
          body: persistedBody,
          editedAt: committed.editedAt,
          ...(committed.editedBy ? { editedBy: committed.editedBy } : {}),
          ...(committed.wokenInstanceIds?.length
            ? { wokenInstanceIds: committed.wokenInstanceIds }
            : {}),
          ...(committed.settledRecoveryOpIds?.length
            ? { settledRecoveryOpIds: committed.settledRecoveryOpIds }
            : {}),
        }),
      );
      if (this.clients.size > 0 || this.dirty) {
        await this.persistSnapshot();
      }
      this.lastFlushOutcomeState = "committed";
      return committed;
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code
        : "commit_failed";
      const message = error instanceof Error ? error.message : "Failed to save block edit";
      const errDetails = error && typeof error === "object" && "details" in error
        ? (error as { details?: Record<string, unknown> }).details
        : undefined;
      const settledIds = Array.isArray(errDetails?.settledRecoveryOpIds)
        ? errDetails.settledRecoveryOpIds.filter((s): s is string => typeof s === "string")
        : [];
      const preConflictBaseBody = this.committedBody;
      const serverCurrentBody = typeof errDetails?.currentBody === "string"
        ? normalizeBlockBody(errDetails.currentBody)
        : this.committedBody;
      const isFailClosedConflict =
        code === "recovery_op_already_settled" || code === "edit_conflict_unmerged";
      this.lastFlushOutcomeState = isPermanentFlushError(error, isFailClosedConflict)
        ? "permanent_error"
        : "transient_error";
      if (isFailClosedConflict && this.doc && this.fragment) {
        // Always advance entityVersion and clear settled recovery ops even when
        // the user typed while the conflicting flush was in flight, preventing
        // infinite 409 loops on subsequent flushes.
        if (typeof errDetails?.currentEntityVersion === "number") {
          this.advanceEntityVersion(errDetails.currentEntityVersion);
        }
        if (code === "recovery_op_already_settled") {
          const settledList = settledIds.length > 0 ? settledIds : effectiveRecoveryOpIds;
          this.clearSettledRecoveryOpIds(settledList);
        }
        if (this.editEpoch === epochBefore) {
          // Roll back the rejected duplicate/conflicting payload so immediate disconnect
          // or idle alarm NEVER retries and bypasses the 409 decision.
          const rollbackTarget = serverCurrentBody;
          if (readShardFragment(this.fragment) !== rollbackTarget) {
            writeShardFragment(this.fragment, rollbackTarget, ORIGIN_EXTERNAL);
          }
          this.committedBody = rollbackTarget;
          this.lastNotifiedBody = rollbackTarget;
          this.committedIdentity = liveIdentity(this.fragment);
          this.dirty = false;
          this.unnotifiedCommit = false;
        }
      }
      // Persist pendingFlushRecoveryOps (and any rollback) across disconnect/hibernation/alarm retries!
      if (this.doc) {
        await this.persistSnapshot();
      }
      const errFrame = encodeChannelBlockNotice({
        type: "error",
        code,
        message,
        ...(settledIds.length > 0 ? { settledRecoveryOpIds: settledIds } : {}),
        ...(isFailClosedConflict
          ? { rejectedIncomingBody: body, baseBody: preConflictBaseBody, currentBody: serverCurrentBody }
          : {}),
      });
      // Unicast commit errors strictly to the connection that initiated/authored this save (#121/#123)
      // so sibling windows open on the same block NEVER absorb another tab's rejected draft!
      const targetConnectionId = options.initiatorConnectionId ?? this.lastEditorConnectionId;
      if (targetConnectionId) {
        this.ports.send(targetConnectionId, errFrame);
      } else if (!isFailClosedConflict) {
        this.ports.broadcast(errFrame);
      }
      return null;
    }
  }

  /**
   * Merges an authoritative external edit (e.g. Agent `PATCH /messages/:id`) into
   * the live or persisted `Y.Doc` via conflict-marker-free CRDT convergence.
   */
  async applyExternalEdit(input: ChannelBlockExternalEditInput): Promise<ChannelBlockExternalEditOutcome> {
    while (this.flushing) {
      await this.flushing.catch(() => null);
    }
    const sessionActive = Boolean(this.doc && this.fragment);
    const incomingBody = sessionActive ? normalizeBlockBody(input.body) : "";
    const rawLocalBody = this.fragment ? readShardFragment(this.fragment) : "";
    const localBody = sessionActive
      ? reconcileUnresolvedAttachmentRefs(this.committedBody, rawLocalBody, incomingBody)
      : "";
    const plan = blockSessionExternalEditPlan({
      sessionActive,
      incomingVersion: input.entityVersion,
      currentVersion: this.entityVersion,
      dirty: this.dirty,
      localEqCommitted: this.matchesCommittedBody(localBody),
      localEqIncoming: !this.isDivergedFromPersisted(localBody, incomingBody),
    });
    if (plan === "ignore_inactive") return { applied: false, reason: "session_inactive" };
    if (plan === "ignore_stale") return { applied: false, reason: "stale_version" };

    let nextBody = incomingBody;
    if (plan === "crdt_word_merge") {
      const merged = mergePageConverging(
        `${this.committedBody}\n`,
        `${localBody}\n`,
        `${incomingBody}\n`,
        "ours",
      );
      nextBody = normalizeBlockBody(merged.text);
    }

    if (nextBody !== rawLocalBody) {
      writeShardFragment(this.fragment!, nextBody, ORIGIN_EXTERNAL);
    }
    this.committedIdentity = liveIdentity(this.fragment!);
    this.committedBody = incomingBody;
    if (!this.unnotifiedCommit) {
      this.lastNotifiedBody = incomingBody;
    }
    this.advanceEntityVersion(input.entityVersion);
    if (input.hasAttachments !== undefined) {
      this.hasAttachments = input.hasAttachments;
    }
    this.dirty = nextBody !== incomingBody;
    await this.persistSnapshot();
    this.ports.broadcast(
      encodeChannelBlockNotice({
        type: "external_sync",
        blockId: this.ports.blockId,
        entityVersion: input.entityVersion,
        authorLabel: input.authorLabel || "external",
        hadConflict: false,
      }),
    );
    return {
      applied: true,
      hadConflict: false,
      body: nextBody,
    };
  }

  /**
   * Single-writer entry point for external edits (`PATCH /messages/:id` from
   * Agents, CLI, or Web attachment/reference commits) while live editors are
   * connected. Serializes behind any in-flight flush, converges cleanly without
   * conflict markers, commits once via `commitExternal`, and propagates the
   * minimal structural diff to every connected Yjs peer.
   */
  async submitExternalEdit<T extends {
    readonly entityVersion?: unknown;
    readonly body?: unknown;
    readonly editedAt?: unknown;
    readonly editedBy?: unknown;
    readonly settledRecoveryOpIds?: unknown;
  }>(input: {
    readonly incomingBody: string;
    readonly baseBody?: string;
    readonly authorLabel: string;
    readonly authorId?: string;
    readonly commitExternal: (convergedBody: string, recoveryOpIds?: readonly string[]) => Promise<T>;
  }): Promise<T> {
    return this.runSerializedCommit(async (): Promise<T> => {
      if (!this.doc || !this.fragment) {
        return await input.commitExternal(input.incomingBody);
      }
      const normalizedIncoming = normalizeBlockBody(input.incomingBody);
      const safeLocalForCommit = this.computeSafeLocalBody(normalizedIncoming);
      const mergeBase = typeof input.baseBody === "string"
        ? normalizeBlockBody(input.baseBody)
        : this.committedBody;
      const prefer = blockSessionExternalSubmitPrefer(
        this.dirty,
        safeLocalForCommit === this.committedBody,
      );
      const convergedBody =
        safeLocalForCommit === this.committedBody && mergeBase === this.committedBody
          ? normalizedIncoming
          : normalizeBlockBody(
              mergePageConverging(
                `${mergeBase}\n`,
                `${safeLocalForCommit}\n`,
                `${normalizedIncoming}\n`,
                prefer,
              ).text,
            );
      const foldedRecoveryOpIds = safeLocalForCommit !== this.committedBody
        ? this.collectLiveRecoveryOpIds(safeLocalForCommit)
        : [];
      const epochBefore = this.editEpoch;
      const receipt = await input.commitExternal(
        convergedBody,
        foldedRecoveryOpIds.length > 0 ? foldedRecoveryOpIds : undefined,
      );
      if (foldedRecoveryOpIds.length > 0) {
        const settled = Array.isArray(receipt.settledRecoveryOpIds)
          ? receipt.settledRecoveryOpIds.filter((s): s is string => typeof s === "string")
          : foldedRecoveryOpIds;
        this.clearSettledRecoveryOpIds(settled);
      }
      if (!this.doc || !this.fragment) return receipt;
      const persistedBody = typeof receipt.body === "string"
        ? normalizeBlockBody(receipt.body)
        : convergedBody;
      const { rawLatestLocal, latestLocal } = this.readReconciledLatestLocal(persistedBody);
      const reconcileAction = blockSessionPostCommitReconcileAction({
        persistedEqBody: persistedBody === safeLocalForCommit,
        epochUnchanged: this.editEpoch === epochBefore && latestLocal === safeLocalForCommit,
        latestEqBody: latestLocal === safeLocalForCommit,
        latestEqPersisted: latestLocal === persistedBody,
      });
      let reconciled = persistedBody;
      if (reconcileAction === "noop") {
        reconciled = latestLocal;
      } else if (reconcileAction === "word_merge_prefer_live") {
        reconciled = normalizeBlockBody(
          mergePageConverging(
            `${safeLocalForCommit}\n`,
            `${latestLocal}\n`,
            `${persistedBody}\n`,
            "ours",
          ).text,
        );
      }
      if (reconciled !== rawLatestLocal) {
        writeShardFragment(this.fragment, reconciled, ORIGIN_EXTERNAL);
      }
      this.committedIdentity = liveIdentity(this.fragment);
      const nextVersion = typeof receipt.entityVersion === "number" && receipt.entityVersion > this.entityVersion
        ? receipt.entityVersion
        : this.entityVersion;
      this.committedBody = persistedBody;
      if (!this.unnotifiedCommit) {
        this.lastNotifiedBody = persistedBody;
      }
      this.advanceEntityVersion(nextVersion);
      this.dirty = this.isDivergedFromPersisted(reconciled, persistedBody);
      await this.persistSnapshot();
      this.emitExternalSyncNotice(nextVersion, input.authorLabel);
      return receipt;
    });
  }

  /** Closes all active editors and reclaims memory + persisted CRDT storage when recalled or deleted. */
  async applyExternalTombstone(reason: "recalled" | "deleted"): Promise<void> {
    if (!this.doc && this.clients.size === 0) {
      await this.ports.clearPersisted?.();
      return;
    }
    this.ports.broadcast(encodeChannelBlockNotice({ type: "closed", reason }));
    for (const connectionId of Array.from(this.clients.keys())) {
      this.ports.close(connectionId, 1000, `Block ${reason}`);
    }
    await this.settleSessionLifecycle({ tombstoned: true });
  }

  /**
   * Disconnects one collaborator, removes their awareness cursor, and — when the
   * last collaborator leaves — flushes any dirty edits, persists the compacted
   * `Y.Doc` snapshot (preserving CRDT ancestry & `crdtEpoch`), and hibernates
   * in-memory objects without clearing durable CRDT storage.
   */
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
        encoding.writeVarUint8Array(
          encoder,
          awarenessProtocol.encodeAwarenessUpdate(this.awareness, removedAwarenessIds),
        );
        this.ports.broadcast(encoding.toUint8Array(encoder), connectionId);
      }
    }

    await this.settleSessionLifecycle({
      tombstoned: false,
      leavingPrincipal: leaving?.principal,
      leavingConnectionId: connectionId,
    });
  }

  private async settleSessionLifecycle(input: {
    readonly tombstoned: boolean;
    readonly leavingPrincipal?: ChannelBlockSessionPrincipal;
    readonly leavingConnectionId?: string;
  }): Promise<void> {
    const action = blockSessionDisconnectPlan({
      remainingClients: this.clients.size,
      dirty: this.dirty || this.unnotifiedCommit,
      tombstoned: input.tombstoned,
      hasActiveAgentStream: this.activeAgentStream !== null,
    });
    if (action === "destroy_and_clear") {
      await this.destroy();
    } else if (action === "flush_persist_and_hibernate") {
      await this.flush({
        principal: input.leavingPrincipal ?? this.lastEditor,
        ...(input.leavingConnectionId ? { initiatorConnectionId: input.leavingConnectionId } : {}),
        reason: "disconnect",
      });
      if (!this.doc) return;
      await this.persistSnapshot();
      // Re-check liveness and transient flush failures AFTER async awaits:
      // never hibernate if a client connected, an Agent stream opened, or dirty/unnotified
      // edits remain due to a transient error (so the host keeps the retry alarm armed).
      const stillNeedsRetry = this.lastFlushOutcomeState === "transient_error"
        && (this.dirty || this.unnotifiedCommit);
      if (this.clients.size === 0 && this.activeAgentStream === null && !stillNeedsRetry) {
        this.hibernate();
      }
    } else if (action === "persist_and_hibernate") {
      await this.persistSnapshot();
      if (this.clients.size === 0 && this.activeAgentStream === null && !this.dirty && !this.unnotifiedCommit) {
        this.hibernate();
      }
    }
  }

  /** Releases in-memory `Y.Doc` + `Awareness` while preserving persisted DO CRDT state for future reconnects. */
  hibernate(): void {
    if (this.doc && this.onUpdateHandler) {
      this.doc.off("update", this.onUpdateHandler);
    }
    if (this.doc && this.onRecoveryOpsMapChangeHandler) {
      this.doc.getMap(CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP).unobserve(this.onRecoveryOpsMapChangeHandler);
    }
    this.onUpdateHandler = null;
    this.onRecoveryOpsMapChangeHandler = null;
    this.awareness?.destroy();
    this.awareness = null;
    this.doc?.destroy();
    this.doc = null;
    this.fragment = null;
    this.committedIdentity = undefined;
    this.clients.clear();
    this.awarenessClientsByConn.clear();
    this.resetTransientState({ unpersisted: false, crdtEpoch: "" });
    this.hasAttachments = false;
    this.activeAgentStream = null;
    this.lastFlushOutcomeState = "none";
    this.editEpoch = 0;
    this.lastEditorConnectionId = undefined;
    this.pendingFlushRecoveryOps = null;
    this.bufferedBroadcastUpdates = null;
    this.loading = null;
  }

  /** Destroys `Y.Doc` + `Awareness` and clears DO storage completely (tombstones / teardown only). */
  async destroy(): Promise<void> {
    this.hibernate();
    await this.ports.clearPersisted?.();
  }

  private async persistSnapshot(): Promise<void> {
    if (!this.doc || !this.ports.persist) return;
    this.persistPending = true;
    if (this.persisting) {
      await this.persisting;
      if (!this.persistPending || !this.doc || !this.ports.persist) return;
    }
    const run = (async () => {
      while (this.persistPending && this.doc && this.ports.persist) {
        this.persistPending = false;
        try {
          await this.ports.persist({
            update: Y.encodeStateAsUpdate(this.doc),
            committedBody: this.committedBody,
            lastNotifiedBody: this.lastNotifiedBody,
            entityVersion: this.entityVersion,
            dirty: this.dirty,
            unnotifiedCommit: this.unnotifiedCommit,
            ...(this.hasAttachments ? { hasAttachments: true } : {}),
            crdtEpoch: this.crdtEpoch,
            ...(this.lastEditor ? { lastEditor: this.lastEditor } : {}),
            ...(this.pendingFlushRecoveryOps
              ? {
                  pendingFlushRecoveryOps: {
                    body: this.pendingFlushRecoveryOps.body,
                    opIds: [...this.pendingFlushRecoveryOps.opIds],
                  },
                }
              : {}),
            ...(this.revokedYjsRecoveryOpIds.size > 0
              ? { revokedRecoveryOpIds: [...this.revokedYjsRecoveryOpIds] }
              : {}),
            ...(this.pendingRevokedAnchorCandidates.size > 0
              ? {
                  pendingRevokedAnchorCandidates: Array.from(this.pendingRevokedAnchorCandidates.values()).map((c) => ({
                    idKey: c.idKey,
                    client: c.client,
                    clock: c.clock,
                    directOpId: c.directOpId,
                    startBytes: c.startBytes ? Array.from(c.startBytes) : null,
                    endBytes: c.endBytes ? Array.from(c.endBytes) : null,
                    text: c.text,
                    ...(c.deletedIds !== undefined ? { deletedIds: c.deletedIds } : {}),
                    ...(c.createdRange !== undefined ? { createdRange: c.createdRange } : {}),
                    ...(c.formatChanges !== undefined ? { formatChanges: c.formatChanges } : {}),
                    ...(c.attrChanges !== undefined ? { attrChanges: c.attrChanges } : {}),
                    ...(c.deletedTextSlices !== undefined ? { deletedTextSlices: c.deletedTextSlices } : {}),
                    ...(c.deletedChildren !== undefined ? { deletedChildren: c.deletedChildren } : {}),
                  })),
                }
              : {}),
            ...(this.pendingOutOfOrderUpdates.length > 0
              ? {
                  pendingOutOfOrderUpdates: this.pendingOutOfOrderUpdates.map((q) => ({
                    update: Array.from(q.update),
                    clientId: q.clientId,
                  })),
                }
              : {}),
          });
        } catch (error) {
          this.persistPending = true;
          throw new ChannelBlockPersistError(error);
        }
      }
    })();
    const tracked = run.then(() => undefined, () => undefined);
    this.persisting = tracked;
    try {
      await run;
    } finally {
      if (this.persisting === tracked) this.persisting = null;
    }
  }
}
