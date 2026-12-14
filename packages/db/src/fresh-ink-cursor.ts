import type { QueryResultRow } from "pg";
import type { DatabaseTransaction } from "./contracts.js";
import {
  FRESH_INK_MAX_SEEN_BLOCKS,
  maxFreshInkIso,
  mergeChannelFreshInkReadState,
  normalizeChannelFreshInkReadState,
  normalizeFreshInkIso,
  normalizeFreshInkSeenBlocks,
  parseFreshInkIsoMs,
  sameChannelFreshInkReadState,
  type ChannelFreshInkReadState,
} from "@xmatrix/protocol";
import { MessageAuthorityError } from "./message-authority-error.js";

export interface ValidatedFreshInkAckInput {
  readonly seenAt?: string;
  readonly seenBlocks?: Record<string, string>;
  readonly hasUpdate: boolean;
}

export function validateFreshInkAckInput(input: {
  readonly freshInkSeenAt?: string;
  readonly freshInkSeenBlocks?: Record<string, string>;
}): ValidatedFreshInkAckInput {
  let seenAt: string | undefined;
  if (input.freshInkSeenAt !== undefined) {
    seenAt = normalizeFreshInkIso(input.freshInkSeenAt);
    if (!seenAt) {
      throw new MessageAuthorityError("invalid_command", 400, "freshInkSeenAt is invalid");
    }
  }
  let seenBlocks: Record<string, string> | undefined;
  if (input.freshInkSeenBlocks !== undefined) {
    if (!input.freshInkSeenBlocks || typeof input.freshInkSeenBlocks !== "object" || Array.isArray(input.freshInkSeenBlocks)) {
      throw new MessageAuthorityError("invalid_command", 400, "freshInkSeenBlocks must be an object");
    }
    const rawEntries = Object.entries(input.freshInkSeenBlocks);
    if (rawEntries.length > FRESH_INK_MAX_SEEN_BLOCKS) {
      throw new MessageAuthorityError("invalid_command", 400, "freshInkSeenBlocks exceeds maximum entries");
    }
    for (const [blockId, seenAtValue] of rawEntries) {
      if (!blockId.trim() || blockId.length > 300 || parseFreshInkIsoMs(seenAtValue) === null) {
        throw new MessageAuthorityError("invalid_command", 400, "freshInkSeenBlocks entry is invalid");
      }
    }
    seenBlocks = normalizeFreshInkSeenBlocks(input.freshInkSeenBlocks);
  }
  return {
    ...(seenAt !== undefined ? { seenAt } : {}),
    ...(seenBlocks !== undefined ? { seenBlocks } : {}),
    hasUpdate: seenAt !== undefined || (seenBlocks !== undefined && Object.keys(seenBlocks).length > 0),
  };
}

export function serializeFreshInkCursorRow(row: {
  readonly cursor_updated_at?: Date | string | null;
  readonly fresh_ink_seen_at?: Date | string | null;
  readonly fresh_ink_seen_blocks?: unknown;
} | undefined): ChannelFreshInkReadState | undefined {
  if (!row) return undefined;
  const readAt = normalizeFreshInkIso(row.cursor_updated_at);
  const seenAt = normalizeFreshInkIso(row.fresh_ink_seen_at) ?? readAt;
  if (!readAt && !seenAt) return undefined;
  return normalizeChannelFreshInkReadState({
    seenAt,
    readAt,
    seenBlocks: row.fresh_ink_seen_blocks,
  });
}

export function advanceFreshInkCursorState(input: {
  readonly existingRow?: {
    readonly updated_at: Date | string;
    readonly fresh_ink_seen_at: Date | string | null;
    readonly fresh_ink_seen_blocks: unknown;
  };
  readonly existingReadAt?: string;
  readonly advanced: boolean;
  readonly now: string;
  readonly incoming: ValidatedFreshInkAckInput;
}): {
  readonly nextReadAt: string;
  readonly nextSeenAt: string;
  readonly mergedState: ChannelFreshInkReadState;
  readonly freshInkUpdated: boolean;
} {
  const { existingRow, existingReadAt, advanced, now, incoming } = input;
  const existingSeenAt = existingRow
    ? (normalizeFreshInkIso(existingRow.fresh_ink_seen_at) ?? existingReadAt)
    : undefined;
  const existingState = existingRow
    ? normalizeChannelFreshInkReadState({
        seenAt: existingSeenAt,
        readAt: existingReadAt,
        seenBlocks: existingRow.fresh_ink_seen_blocks,
      })
    : undefined;
  const nextReadAt = !existingRow || advanced ? now : (existingReadAt ?? now);
  const nextSeenAt = !existingRow
    ? (maxFreshInkIso(incoming.seenAt, now) ?? now)
    : (maxFreshInkIso(existingSeenAt, incoming.seenAt) ?? nextReadAt);
  const mergedState: ChannelFreshInkReadState = mergeChannelFreshInkReadState(existingState, {
    seenAt: nextSeenAt,
    readAt: nextReadAt,
    ...(incoming.seenBlocks ? { seenBlocks: incoming.seenBlocks } : {}),
  }) ?? { seenAt: nextSeenAt, readAt: nextReadAt };
  return {
    nextReadAt,
    nextSeenAt: mergedState.seenAt ?? nextSeenAt,
    mergedState,
    freshInkUpdated: !existingRow || !sameChannelFreshInkReadState(existingState, mergedState),
  };
}

export async function upsertDeliveryCursorWithFreshInk(
  transaction: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly subjectId: string;
    readonly channelId: string;
    readonly sequence: number;
    readonly now: string;
    readonly freshInkInput: ValidatedFreshInkAckInput;
    readonly formatIso: (value: Date | string) => string | null;
  },
): Promise<{
  readonly ackedSequence: number;
  readonly advanced: boolean;
  readonly version: number;
  readonly nextReadAt: string;
  readonly freshInkUpdated: boolean;
  readonly freshInkReadState: ChannelFreshInkReadState;
}> {
  const { spaceId, subjectId, channelId, sequence, now, freshInkInput, formatIso } = input;
  const cursors = await transaction.query<QueryResultRow & {
    acknowledged_sequence: string | number;
    version: string | number;
    updated_at: Date | string;
    fresh_ink_seen_at: Date | string | null;
    fresh_ink_seen_blocks: unknown;
  }>({
    name: "message_ack_cursor_lock_v2",
    text: `SELECT acknowledged_sequence, version, updated_at, fresh_ink_seen_at, fresh_ink_seen_blocks
      FROM data.delivery_cursors
      WHERE space_id = $1 AND subject_id = $2 AND channel_id = $3 FOR UPDATE`,
    values: [spaceId, subjectId, channelId],
    maxRows: 1,
  });
  const existingRow = cursors[0];
  const currentSequence = Number(existingRow?.acknowledged_sequence ?? 0);
  const ackedSequence = Math.max(currentSequence, sequence);
  const advanced = !existingRow || ackedSequence > currentSequence;
  const { nextReadAt, nextSeenAt, mergedState, freshInkUpdated } = advanceFreshInkCursorState({
    existingRow,
    existingReadAt: existingRow ? (formatIso(existingRow.updated_at) ?? undefined) : undefined,
    advanced,
    now,
    incoming: freshInkInput,
  });
  const version = existingRow ? Number(existingRow.version) + (advanced || freshInkUpdated ? 1 : 0) : 1;
  await transaction.query({
    name: "message_ack_cursor_write_v2",
    text: `INSERT INTO data.delivery_cursors
      (space_id, subject_id, channel_id, acknowledged_sequence, version, updated_at, fresh_ink_seen_at, fresh_ink_seen_blocks)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
      ON CONFLICT (space_id, subject_id, channel_id) DO UPDATE SET
        acknowledged_sequence = GREATEST(data.delivery_cursors.acknowledged_sequence, EXCLUDED.acknowledged_sequence),
        version = GREATEST(data.delivery_cursors.version, EXCLUDED.version),
        updated_at = GREATEST(data.delivery_cursors.updated_at, EXCLUDED.updated_at),
        fresh_ink_seen_at = GREATEST(COALESCE(data.delivery_cursors.fresh_ink_seen_at, data.delivery_cursors.updated_at), EXCLUDED.fresh_ink_seen_at),
        fresh_ink_seen_blocks = EXCLUDED.fresh_ink_seen_blocks`,
    values: [spaceId, subjectId, channelId, ackedSequence, version, nextReadAt, nextSeenAt, JSON.stringify(mergedState.seenBlocks ?? {})],
    maxRows: 0,
  });
  return { ackedSequence, advanced, version, nextReadAt, freshInkUpdated, freshInkReadState: mergedState };
}
