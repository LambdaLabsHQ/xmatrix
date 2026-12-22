import type { MessageSender } from "./authority.js";
import { utf8ByteLength } from "./hex.js";
import { isPlainRecord } from "./plain-record.js";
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

function boundedId(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && utf8ByteLength(value.trim()) <= max;
}

function nonNegativeSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function parseBlockStreamPlacement(value: unknown): BlockStreamPlacement | undefined | null {
  if (value === undefined) return undefined;
  if (!isPlainRecord(value)) return null;
  const afterMessageId = value.afterMessageId === undefined
    ? undefined
    : boundedId(value.afterMessageId, BLOCK_STREAM_ID_MAX_CHARS)
      ? value.afterMessageId.trim()
      : null;
  const underMessageId = value.underMessageId === undefined
    ? undefined
    : boundedId(value.underMessageId, BLOCK_STREAM_ID_MAX_CHARS)
      ? value.underMessageId.trim()
      : null;
  const replyToMessageId = value.replyToMessageId === undefined
    ? undefined
    : boundedId(value.replyToMessageId, BLOCK_STREAM_ID_MAX_CHARS)
      ? value.replyToMessageId.trim()
      : null;
  if (afterMessageId === null || underMessageId === null || replyToMessageId === null) return null;
  if (afterMessageId !== undefined && underMessageId !== undefined) return null;
  if (afterMessageId === undefined && underMessageId === undefined && replyToMessageId === undefined) {
    return undefined;
  }
  return {
    ...(afterMessageId ? { afterMessageId } : {}),
    ...(underMessageId ? { underMessageId } : {}),
    ...(replyToMessageId ? { replyToMessageId } : {}),
  };
}

export function parseHumanChannelBlockStateMessage(
  value: unknown,
): HumanChannelBlockStateMessage | undefined {
  if (!isPlainRecord(value) || value.type !== "channel_block_state") return undefined;
  if (
    !boundedId(value.channelId, BLOCK_STREAM_CHANNEL_ID_MAX_CHARS) ||
    !boundedId(value.blockId, BLOCK_STREAM_ID_MAX_CHARS) ||
    !nonNegativeSafeInt(value.entityVersion) ||
    !nonNegativeSafeInt(value.liveRev)
  ) {
    return undefined;
  }
  if (
    value.status !== "streaming" &&
    value.status !== "persisted" &&
    value.status !== "abandoned"
  ) {
    return undefined;
  }
  const hasBody = typeof value.body === "string";
  const hasAppend = typeof value.append === "string";
  if (hasBody && utf8ByteLength(value.body as string) > BLOCK_STREAM_BODY_MAX_BYTES) return undefined;
  if (hasAppend && (value.append as string).length > BLOCK_STREAM_DELTA_MAX_CHARS) return undefined;
  if (hasAppend && !nonNegativeSafeInt(value.baseLiveRev)) return undefined;
  if (!hasBody && !hasAppend && value.status !== "abandoned") return undefined;
  const placement = parseBlockStreamPlacement(value.placement);
  if (placement === null) return undefined;
  const since = value.since === undefined
    ? undefined
    : typeof value.since === "number" && Number.isFinite(value.since) && value.since >= 0
      ? Math.trunc(value.since)
      : null;
  if (since === null) return undefined;
  const from = value.from === undefined
    ? undefined
    : isPlainRecord(value.from) && typeof value.from.kind === "string"
      ? (value.from as unknown as MessageSender)
      : null;
  if (from === null) return undefined;
  return {
    type: "channel_block_state",
    channelId: value.channelId.trim(),
    blockId: value.blockId.trim(),
    entityVersion: value.entityVersion,
    liveRev: value.liveRev,
    status: value.status,
    ...(hasBody ? { body: value.body as string } : {}),
    ...(hasAppend ? { baseLiveRev: value.baseLiveRev as number, append: value.append as string } : {}),
    ...(from ? { from } : {}),
    ...(placement ? { placement } : {}),
    ...(since !== undefined ? { since } : {}),
  };
}

function parseStreamScope(
  value: unknown,
  expectedType: string,
): { readonly raw: Record<string, unknown>; readonly channelId: string; readonly blockId: string } | undefined {
  if (!isPlainRecord(value) || value.type !== expectedType) return undefined;
  if (
    !boundedId(value.channelId, BLOCK_STREAM_CHANNEL_ID_MAX_CHARS) ||
    !boundedId(value.blockId, BLOCK_STREAM_ID_MAX_CHARS)
  ) {
    return undefined;
  }
  return { raw: value, channelId: value.channelId.trim(), blockId: value.blockId.trim() };
}

export function parseAgentBlockStreamOpen(
  value: unknown,
): AgentInstanceBlockStreamOpenMessage | undefined {
  const scope = parseStreamScope(value, "block_stream_open");
  if (!scope) return undefined;
  const raw = scope.raw;
  if (raw.mode !== "create" && raw.mode !== "replace" && raw.mode !== "append") {
    return undefined;
  }
  const placement = parseBlockStreamPlacement(raw.placement);
  if (placement === null) return undefined;
  if (raw.requestId !== undefined && !boundedId(raw.requestId, 200)) return undefined;
  if (
    raw.initialText !== undefined &&
    (typeof raw.initialText !== "string" || utf8ByteLength(raw.initialText) > BLOCK_STREAM_BODY_MAX_BYTES)
  ) {
    return undefined;
  }
  if (
    raw.baseBody !== undefined &&
    (typeof raw.baseBody !== "string" || utf8ByteLength(raw.baseBody) > BLOCK_STREAM_BODY_MAX_BYTES)
  ) {
    return undefined;
  }
  if (
    raw.expectedEntityVersion !== undefined &&
    (!nonNegativeSafeInt(raw.expectedEntityVersion) || raw.expectedEntityVersion < 1)
  ) {
    return undefined;
  }
  return {
    type: "block_stream_open",
    ...(typeof raw.requestId === "string" ? { requestId: raw.requestId.trim() } : {}),
    channelId: scope.channelId,
    blockId: scope.blockId,
    mode: raw.mode,
    ...(placement ? { placement } : {}),
    ...(typeof raw.initialText === "string" ? { initialText: raw.initialText } : {}),
    ...(typeof raw.baseBody === "string" ? { baseBody: raw.baseBody } : {}),
    ...(typeof raw.expectedEntityVersion === "number" ? { expectedEntityVersion: raw.expectedEntityVersion } : {}),
  };
}

export function parseAgentBlockStreamDelta(
  value: unknown,
): AgentInstanceBlockStreamDeltaMessage | undefined {
  const scope = parseStreamScope(value, "block_stream_delta");
  if (!scope) return undefined;
  const raw = scope.raw;
  if (
    !nonNegativeSafeInt(raw.seq) ||
    raw.seq < 1 ||
    typeof raw.append !== "string" ||
    raw.append.length === 0 ||
    raw.append.length > BLOCK_STREAM_DELTA_MAX_CHARS
  ) {
    return undefined;
  }
  return {
    type: "block_stream_delta",
    channelId: scope.channelId,
    blockId: scope.blockId,
    seq: raw.seq,
    append: raw.append,
  };
}

export function parseAgentBlockStreamClose(
  value: unknown,
): AgentInstanceBlockStreamCloseMessage | undefined {
  const scope = parseStreamScope(value, "block_stream_close");
  if (!scope) return undefined;
  const raw = scope.raw;
  if (!boundedId(raw.requestId, 200)) return undefined;
  if (
    raw.finalBody !== undefined &&
    (typeof raw.finalBody !== "string" || utf8ByteLength(raw.finalBody) > BLOCK_STREAM_BODY_MAX_BYTES)
  ) {
    return undefined;
  }
  if (raw.finalReplyExecutionId !== undefined && !boundedId(raw.finalReplyExecutionId, 200)) return undefined;
  if (raw.launch !== undefined && typeof raw.launch !== "boolean") return undefined;
  if (raw.wait !== undefined && typeof raw.wait !== "boolean") return undefined;
  if (raw.readThroughSequence !== undefined && !nonNegativeSafeInt(raw.readThroughSequence)) return undefined;
  if (raw.metadata !== undefined && !isPlainRecord(raw.metadata)) return undefined;
  return {
    type: "block_stream_close",
    requestId: raw.requestId.trim(),
    channelId: scope.channelId,
    blockId: scope.blockId,
    ...(typeof raw.finalBody === "string" ? { finalBody: raw.finalBody } : {}),
    ...(typeof raw.finalReplyExecutionId === "string"
      ? { finalReplyExecutionId: raw.finalReplyExecutionId.trim() }
      : {}),
    ...(raw.launch !== undefined ? { launch: raw.launch } : {}),
    ...(raw.wait !== undefined ? { wait: raw.wait } : {}),
    ...(raw.readThroughSequence !== undefined ? { readThroughSequence: raw.readThroughSequence } : {}),
    ...(raw.attachments !== undefined ? { attachments: raw.attachments } : {}),
    ...(isPlainRecord(raw.metadata) ? { metadata: raw.metadata } : {}),
  };
}

export function parseAgentBlockStreamAbort(
  value: unknown,
): AgentInstanceBlockStreamAbortMessage | undefined {
  const scope = parseStreamScope(value, "block_stream_abort");
  if (!scope) return undefined;
  const raw = scope.raw;
  if (raw.requestId !== undefined && !boundedId(raw.requestId, 200)) return undefined;
  if (raw.reason !== undefined && (typeof raw.reason !== "string" || raw.reason.length > BLOCK_STREAM_REASON_MAX_CHARS)) {
    return undefined;
  }
  return {
    type: "block_stream_abort",
    ...(typeof raw.requestId === "string" ? { requestId: raw.requestId.trim() } : {}),
    channelId: scope.channelId,
    blockId: scope.blockId,
    ...(typeof raw.reason === "string" && raw.reason.trim() ? { reason: raw.reason.trim() } : {}),
  };
}
