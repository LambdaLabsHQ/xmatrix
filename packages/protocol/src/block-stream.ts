import {
  parseAgentBlockStreamAbortJson,
  parseAgentBlockStreamCloseJson,
  parseAgentBlockStreamDeltaJson,
  parseAgentBlockStreamOpenJson,
  parseHumanChannelBlockStateJson,
} from "#mbt/cbor_crypto";
import type { MessageSender } from "./authority.js";
import {
  encodeMbtSentinelJson,
  isPlainRecord,
  unshieldLoneSurrogatesInValue,
} from "./plain-record.js";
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

function cleanPlacement(raw: {
  readonly afterMessageId?: string | undefined;
  readonly underMessageId?: string | undefined;
  readonly replyToMessageId?: string | undefined;
}): BlockStreamPlacement {
  return {
    ...(raw.afterMessageId !== undefined
      ? { afterMessageId: unshieldLoneSurrogatesInValue(raw.afterMessageId) }
      : {}),
    ...(raw.underMessageId !== undefined
      ? { underMessageId: unshieldLoneSurrogatesInValue(raw.underMessageId) }
      : {}),
    ...(raw.replyToMessageId !== undefined
      ? { replyToMessageId: unshieldLoneSurrogatesInValue(raw.replyToMessageId) }
      : {}),
  };
}

export function parseHumanChannelBlockStateMessage(
  value: unknown,
): HumanChannelBlockStateMessage | undefined {
  const payload = isPlainRecord(value)
    ? {
        type: value.type,
        channelId: value.channelId,
        blockId: value.blockId,
        entityVersion: value.entityVersion,
        liveRev: value.liveRev,
        status: value.status,
        body: value.body,
        baseLiveRev: value.baseLiveRev,
        append: value.append,
        placement: value.placement,
        since: value.since,
        from: value.from === undefined
          ? undefined
          : isPlainRecord(value.from)
            ? { kind: value.from.kind }
            : value.from,
      }
    : value;
  const parsed = parseHumanChannelBlockStateJson(
    encodeMbtSentinelJson(payload),
    BLOCK_STREAM_DELTA_MAX_CHARS,
    BLOCK_STREAM_BODY_MAX_BYTES,
    BLOCK_STREAM_ID_MAX_CHARS,
    BLOCK_STREAM_CHANNEL_ID_MAX_CHARS,
  );
  if (!parsed) return undefined;
  return {
    type: "channel_block_state",
    channelId: unshieldLoneSurrogatesInValue(parsed.channelId),
    blockId: unshieldLoneSurrogatesInValue(parsed.blockId),
    entityVersion: parsed.entityVersion,
    liveRev: parsed.liveRev,
    status: parsed.status as BlockStreamStatus,
    ...(parsed.body !== undefined ? { body: unshieldLoneSurrogatesInValue(parsed.body) } : {}),
    ...(parsed.append !== undefined && parsed.hasBaseLiveRev
      ? { baseLiveRev: parsed.baseLiveRev, append: unshieldLoneSurrogatesInValue(parsed.append) }
      : {}),
    ...(parsed.hasFrom && isPlainRecord(value)
      ? { from: value.from as unknown as MessageSender }
      : {}),
    ...(parsed.placement ? { placement: cleanPlacement(parsed.placement) } : {}),
    ...(parsed.hasSince ? { since: parsed.since } : {}),
  };
}

function streamBaseHeader(parsed: {
  readonly requestId?: string;
  readonly channelId: string;
  readonly blockId: string;
}) {
  return {
    ...(parsed.requestId !== undefined
      ? { requestId: unshieldLoneSurrogatesInValue(parsed.requestId) }
      : {}),
    channelId: unshieldLoneSurrogatesInValue(parsed.channelId),
    blockId: unshieldLoneSurrogatesInValue(parsed.blockId),
  };
}

export function parseAgentBlockStreamOpen(
  value: unknown,
): AgentInstanceBlockStreamOpenMessage | undefined {
  const parsed = parseAgentBlockStreamOpenJson(
    encodeMbtSentinelJson(value),
    BLOCK_STREAM_BODY_MAX_BYTES,
    BLOCK_STREAM_ID_MAX_CHARS,
    BLOCK_STREAM_CHANNEL_ID_MAX_CHARS,
  );
  if (!parsed) return undefined;
  return {
    type: "block_stream_open",
    ...streamBaseHeader(parsed),
    mode: parsed.mode as BlockStreamMode,
    ...(parsed.placement ? { placement: cleanPlacement(parsed.placement) } : {}),
    ...(parsed.initialText !== undefined
      ? { initialText: unshieldLoneSurrogatesInValue(parsed.initialText) }
      : {}),
    ...(parsed.baseBody !== undefined
      ? { baseBody: unshieldLoneSurrogatesInValue(parsed.baseBody) }
      : {}),
    ...(parsed.hasExpectedEntityVersion
      ? { expectedEntityVersion: parsed.expectedEntityVersion }
      : {}),
  };
}

export function parseAgentBlockStreamDelta(
  value: unknown,
): AgentInstanceBlockStreamDeltaMessage | undefined {
  const parsed = parseAgentBlockStreamDeltaJson(
    encodeMbtSentinelJson(value),
    BLOCK_STREAM_DELTA_MAX_CHARS,
    BLOCK_STREAM_ID_MAX_CHARS,
    BLOCK_STREAM_CHANNEL_ID_MAX_CHARS,
  );
  if (!parsed) return undefined;
  return {
    type: "block_stream_delta",
    channelId: unshieldLoneSurrogatesInValue(parsed.channelId),
    blockId: unshieldLoneSurrogatesInValue(parsed.blockId),
    seq: parsed.seq,
    append: unshieldLoneSurrogatesInValue(parsed.append),
  };
}

export function parseAgentBlockStreamClose(
  value: unknown,
): AgentInstanceBlockStreamCloseMessage | undefined {
  const payload = isPlainRecord(value)
    ? {
        type: value.type,
        requestId: value.requestId,
        channelId: value.channelId,
        blockId: value.blockId,
        finalBody: value.finalBody,
        finalReplyExecutionId: value.finalReplyExecutionId,
        launch: value.launch,
        wait: value.wait,
        readThroughSequence: value.readThroughSequence,
        metadata: value.metadata === undefined
          ? undefined
          : isPlainRecord(value.metadata)
            ? {}
            : value.metadata,
      }
    : value;
  const parsed = parseAgentBlockStreamCloseJson(
    encodeMbtSentinelJson(payload),
    BLOCK_STREAM_BODY_MAX_BYTES,
    BLOCK_STREAM_ID_MAX_CHARS,
    BLOCK_STREAM_CHANNEL_ID_MAX_CHARS,
  );
  if (!parsed) return undefined;
  const raw = value as Record<string, unknown>;
  return {
    type: "block_stream_close",
    requestId: unshieldLoneSurrogatesInValue(parsed.requestId),
    channelId: unshieldLoneSurrogatesInValue(parsed.channelId),
    blockId: unshieldLoneSurrogatesInValue(parsed.blockId),
    ...(parsed.finalBody !== undefined
      ? { finalBody: unshieldLoneSurrogatesInValue(parsed.finalBody) }
      : {}),
    ...(parsed.finalReplyExecutionId !== undefined
      ? { finalReplyExecutionId: unshieldLoneSurrogatesInValue(parsed.finalReplyExecutionId) }
      : {}),
    ...(parsed.hasLaunch ? { launch: parsed.launch } : {}),
    ...(parsed.hasWait ? { wait: parsed.wait } : {}),
    ...(parsed.hasReadThroughSequence
      ? { readThroughSequence: parsed.readThroughSequence }
      : {}),
    ...(raw.attachments !== undefined ? { attachments: raw.attachments } : {}),
    ...(parsed.hasMetadata ? { metadata: raw.metadata as Record<string, unknown> } : {}),
  };
}

export function parseAgentBlockStreamAbort(
  value: unknown,
): AgentInstanceBlockStreamAbortMessage | undefined {
  const parsed = parseAgentBlockStreamAbortJson(
    encodeMbtSentinelJson(value),
    BLOCK_STREAM_ID_MAX_CHARS,
    BLOCK_STREAM_CHANNEL_ID_MAX_CHARS,
    BLOCK_STREAM_REASON_MAX_CHARS,
  );
  if (!parsed) return undefined;
  return {
    type: "block_stream_abort",
    ...streamBaseHeader(parsed),
    ...(parsed.reason !== undefined ? { reason: unshieldLoneSurrogatesInValue(parsed.reason) } : {}),
  };
}
