import { asRecord, bool, decodeRecord, lit, nonNegInt, oneOf, opt, posInt, str } from "./codec.js";
import type { MessageSender } from "./authority.js";
import { WIRE_CONTRACTS } from "./wire-contracts.js";

/**
 * Unified single-object block streaming contract (`block_stream_v1`).
 *
 * Strictly unidirectional data flow:
 *   Writers (Human Yjs / Agent single stream)
 *     -> Single In-Memory DO Object (`ChannelBlockSession`)
 *     -> (1) Live fanout to active Yjs editors + watching Humans (`channel_block_state`)
 *     -> (2) Append-only durable checkpoint to PostgreSQL (`entityVersion` >= 1)
 *
 * Version coordinate `(entityVersion, liveRev)` forms a monotonic join-semilattice:
 *   - Unpersisted new block in DO memory: `(0, 1), (0, 2), ...`
 *   - Persisted checkpoint in PG: `(1, 0)` (strictly dominates all `(0, k)`)
 *   - In-place edit stream on PG version V: `(V, 1), (V, 2), ...` -> checkpoint `(V+1, 0)`
 *   - Rollback/abandon: `(V, k+1)` with `status = "persisted"` (existing) or `"abandoned"` (new)
 */

export const BLOCK_STREAM_V1_CAPABILITY = WIRE_CONTRACTS.blockStream.capability;

export const BLOCK_STREAM_MODES = ["create", "replace", "append"] as const;
export type BlockStreamMode = (typeof BLOCK_STREAM_MODES)[number];

export const BLOCK_STREAM_STATUSES = ["streaming", "persisted", "abandoned"] as const;
export type BlockStreamStatus = (typeof BLOCK_STREAM_STATUSES)[number];

export const BLOCK_STREAM_DELTA_MAX_CHARS = WIRE_CONTRACTS.blockStream.deltaMaxChars;
export const BLOCK_STREAM_BODY_MAX_BYTES = WIRE_CONTRACTS.blockStream.bodyMaxBytes;
const BLOCK_STREAM_ID_MAX_CHARS = WIRE_CONTRACTS.blockStream.idMaxChars;
const BLOCK_STREAM_CHANNEL_ID_MAX_CHARS = WIRE_CONTRACTS.blockStream.channelIdMaxChars;
const BLOCK_STREAM_REASON_MAX_CHARS = WIRE_CONTRACTS.blockStream.reasonMaxChars;

export interface BlockStreamPlacement {
  readonly afterMessageId?: string;
  readonly underMessageId?: string;
  readonly replyToMessageId?: string;
}

/**
 * Hub -> Human WebSocket frame carrying a monotonic block state transition
 * emitted by the single-writer `ChannelBlockSession` DO.
 */
export interface HumanChannelBlockStateMessage {
  readonly type: "channel_block_state";
  readonly channelId: string;
  readonly blockId: string;
  /** `0` for an unpersisted brand-new block in DO memory; `>= 1` for PG-backed blocks. */
  readonly entityVersion: number;
  /** `0` for a persisted checkpoint; `>= 1` for live streaming / rollback frames. */
  readonly liveRev: number;
  readonly status: BlockStreamStatus;
  /** Authoritative full Markdown body (sent on open, snapshot replay, revert, or conflict merge). */
  readonly body?: string;
  /** Lightweight contiguous append relative to `baseLiveRev` within the same `entityVersion`. */
  readonly baseLiveRev?: number;
  readonly append?: string;
  /** Creation presentation metadata for unpersisted new blocks (`entityVersion === 0`). */
  readonly from?: MessageSender;
  readonly placement?: BlockStreamPlacement;
  /** Epoch ms when this block began streaming (for deterministic tail ordering). */
  readonly since?: number;
}

/** Agent -> Hub: open a single-writer stream on `blockId` (existing or brand-new). */
export interface AgentInstanceBlockStreamOpenMessage {
  readonly type: "block_stream_open";
  readonly requestId?: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly mode: BlockStreamMode;
  readonly placement?: BlockStreamPlacement;
  readonly initialText?: string;
  readonly baseBody?: string;
  readonly expectedEntityVersion?: number;
}

/** Agent -> Hub: append an idempotent incremental chunk (`seq` strictly increases). */
export interface AgentInstanceBlockStreamDeltaMessage {
  readonly type: "block_stream_delta";
  readonly channelId: string;
  readonly blockId: string;
  readonly seq: number;
  readonly append: string;
}

/** Agent -> Hub: close the active stream and ask the DO to checkpoint to PostgreSQL. */
export interface AgentInstanceBlockStreamCloseMessage {
  readonly type: "block_stream_close";
  readonly requestId: string;
  readonly channelId: string;
  readonly blockId: string;
  /** Authoritative final body (closes any gap if a delta was coalesced or omitted). */
  readonly finalBody?: string;
  readonly finalReplyExecutionId?: string;
  readonly launch?: boolean;
  readonly wait?: boolean;
  readonly readThroughSequence?: number;
  readonly attachments?: unknown;
  readonly metadata?: Record<string, unknown>;
}

/** Agent -> Hub: abort an uncommitted stream and roll back the DO memory state. */
export interface AgentInstanceBlockStreamAbortMessage {
  readonly type: "block_stream_abort";
  readonly requestId?: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly reason?: string;
}

/** Hub -> Agent: authoritative acknowledgement / error for `open`, `close`, or `abort`. */
export interface AgentInstanceBlockStreamResultMessage {
  readonly type: "block_stream_result";
  readonly requestId?: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly action: "open" | "close" | "abort";
  readonly ok: boolean;
  readonly entityVersion?: number;
  readonly sequence?: number;
  readonly body?: string;
  readonly notice?: string;
  readonly code?: string;
  readonly error?: string;
}

const idDecoder = (maxBytes: number) => str(undefined, { trim: true, maxBytes });
const channelIdDec = idDecoder(BLOCK_STREAM_CHANNEL_ID_MAX_CHARS);
const blockIdDec = idDecoder(BLOCK_STREAM_ID_MAX_CHARS);
const reqIdDec = idDecoder(200);
const bodyDec = str(undefined, { allowEmpty: true, maxBytes: BLOCK_STREAM_BODY_MAX_BYTES });
const deltaDec = str(BLOCK_STREAM_DELTA_MAX_CHARS, { allowEmpty: true });
const nonEmptyDeltaDec = str(BLOCK_STREAM_DELTA_MAX_CHARS);
const modeDec = oneOf(BLOCK_STREAM_MODES);
const statusDec = oneOf(BLOCK_STREAM_STATUSES);

export function parseBlockStreamPlacement(value: unknown): BlockStreamPlacement | undefined | null {
  if (value === undefined) return undefined;
  const parsed = decodeRecord(value, {
    afterMessageId: opt(blockIdDec),
    underMessageId: opt(blockIdDec),
    replyToMessageId: opt(blockIdDec),
  });
  if (!parsed || (parsed.afterMessageId !== undefined && parsed.underMessageId !== undefined)) return null;
  return Object.keys(parsed).length > 0 ? parsed : undefined;
}

export function parseHumanChannelBlockStateMessage(
  value: unknown,
): HumanChannelBlockStateMessage | undefined {
  const base = decodeRecord(value, {
    type: lit("channel_block_state"),
    channelId: channelIdDec,
    blockId: blockIdDec,
    entityVersion: nonNegInt,
    liveRev: nonNegInt,
    status: statusDec,
    body: opt(bodyDec),
    append: opt(deltaDec),
    baseLiveRev: opt(nonNegInt),
    since: opt((v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.trunc(v) : undefined)),
    from: opt((v) => {
      const rec = asRecord(v);
      return rec && typeof rec.kind === "string" ? (rec as unknown as MessageSender) : undefined;
    }),
  });
  if (!base) return undefined;
  const hasAppend = base.append !== undefined;
  if (hasAppend && base.baseLiveRev === undefined) return undefined;
  if (base.body === undefined && !hasAppend && base.status !== "abandoned") return undefined;
  const placement = parseBlockStreamPlacement((value as Record<string, unknown>).placement);
  if (placement === null) return undefined;
  const { baseLiveRev, append, ...rest } = base;
  return {
    ...rest,
    ...(hasAppend ? { baseLiveRev: baseLiveRev!, append: append! } : {}),
    ...(placement ? { placement } : {}),
  };
}

export function parseAgentBlockStreamOpen(
  value: unknown,
): AgentInstanceBlockStreamOpenMessage | undefined {
  const base = decodeRecord(value, {
    type: lit("block_stream_open"),
    requestId: opt(reqIdDec),
    channelId: channelIdDec,
    blockId: blockIdDec,
    mode: modeDec,
    initialText: opt(bodyDec),
    baseBody: opt(bodyDec),
    expectedEntityVersion: opt(posInt),
  });
  if (!base) return undefined;
  const placement = parseBlockStreamPlacement((value as Record<string, unknown>).placement);
  return placement === null ? undefined : { ...base, ...(placement ? { placement } : {}) };
}

export function parseAgentBlockStreamDelta(
  value: unknown,
): AgentInstanceBlockStreamDeltaMessage | undefined {
  return decodeRecord(value, {
    type: lit("block_stream_delta"),
    channelId: channelIdDec,
    blockId: blockIdDec,
    seq: posInt,
    append: nonEmptyDeltaDec,
  });
}

export function parseAgentBlockStreamClose(
  value: unknown,
): AgentInstanceBlockStreamCloseMessage | undefined {
  const base = decodeRecord(value, {
    type: lit("block_stream_close"),
    requestId: reqIdDec,
    channelId: channelIdDec,
    blockId: blockIdDec,
    finalBody: opt(bodyDec),
    finalReplyExecutionId: opt(reqIdDec),
    launch: opt(bool),
    wait: opt(bool),
    readThroughSequence: opt(nonNegInt),
    metadata: opt(asRecord),
  });
  if (!base) return undefined;
  const attachments = (value as Record<string, unknown>).attachments;
  return attachments !== undefined ? { ...base, attachments } : base;
}

export function parseAgentBlockStreamAbort(
  value: unknown,
): AgentInstanceBlockStreamAbortMessage | undefined {
  const base = decodeRecord(value, {
    type: lit("block_stream_abort"),
    requestId: opt(reqIdDec),
    channelId: channelIdDec,
    blockId: blockIdDec,
    reason: opt(str(BLOCK_STREAM_REASON_MAX_CHARS, { allowEmpty: true })),
  });
  if (!base) return undefined;
  const reason = base.reason?.trim();
  const { reason: _r, ...rest } = base;
  return reason ? { ...rest, reason } : rest;
}
