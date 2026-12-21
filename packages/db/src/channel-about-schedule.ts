import type { AuthorityDatabase } from "./contracts.js";
import type { DatabasePlacementContext } from "./context.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";

/** SQL expression for `nextChannelStepDue`: when this Channel's scheduled About refresh is next due. */
export const CHANNEL_ABOUT_DUE_SQL =
  "(SELECT MIN(counter.about_due_at) FROM data.channel_content_counters counter WHERE counter.channel_id=$1 AND counter.about_due_at IS NOT NULL)";

/** SQL branch for `channelsWithWork`: channels that have a pending debounced About refresh. */
export const CHANNEL_ABOUT_CHANNELS_WITH_WORK_SQL =
  "SELECT counter.channel_id FROM data.channel_content_counters counter WHERE counter.about_due_at IS NOT NULL";

export interface ChannelAboutScheduleRow {
  spaceId: string;
  channelId: string;
  contentRevision: number;
  aboutDueAt: number;
  aboutDirtySince: number | undefined;
  scheduleVersion: number;
}

function timestampMs(value: string | Date | null | undefined): number | undefined {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : undefined;
  }
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : undefined;
  }
  return undefined;
}

/**
 * Schedules (or pushes forward via trailing debounce) one Channel's About refresh
 * in `data.channel_content_counters`, capped at `dirtySince + maxWaitMs` so
 * continuously edited channels still refresh periodically.
 */
export async function scheduleChannelAboutUpdate(
  database: AuthorityDatabase,
  input: {
    spaceId: string;
    channelId: string;
    now: string;
    dueAt: string;
    maxWaitMs: number;
    placement?: DatabasePlacementContext;
  },
): Promise<{ dueAt: string; scheduleVersion: number }> {
  const maxWaitMs = Math.max(1_000, Math.trunc(input.maxWaitMs));
  return retryTransactionBeforeCommit(database, {
    requestId: `channel-about:schedule:${input.channelId}`,
    operation: "channel.about.schedule",
    ...(input.placement ? { placement: input.placement } : {}),
  }, async (tx) => {
    const rows = await tx.query<{ about_due_at: string | Date; about_schedule_version: string | number }>({
      name: "channel_about_schedule_upsert_v1",
      text: `INSERT INTO data.channel_content_counters
          (space_id, channel_id, content_revision, updated_at, about_due_at, about_dirty_since, about_schedule_version)
        VALUES ($1, $2, 0, $3::timestamptz, $4::timestamptz, $3::timestamptz, 1)
        ON CONFLICT (space_id, channel_id) DO UPDATE SET
          about_dirty_since = COALESCE(data.channel_content_counters.about_dirty_since, EXCLUDED.about_dirty_since),
          about_due_at = LEAST(
            EXCLUDED.about_due_at,
            COALESCE(data.channel_content_counters.about_dirty_since, EXCLUDED.about_dirty_since)
              + ($5::bigint * interval '1 millisecond')
          ),
          about_schedule_version = COALESCE(data.channel_content_counters.about_schedule_version, 0) + 1
        RETURNING about_due_at, about_schedule_version`,
      values: [input.spaceId, input.channelId, input.now, input.dueAt, maxWaitMs],
      maxRows: 1,
    });
    const row = rows[0];
    const resolvedDueMs = timestampMs(row?.about_due_at);
    return {
      dueAt: resolvedDueMs !== undefined ? new Date(resolvedDueMs).toISOString() : input.dueAt,
      scheduleVersion: Number(row?.about_schedule_version ?? 1),
    };
  });
}

/** Reads the pending About refresh schedule for one Channel, or null when none is scheduled. */
export async function readChannelAboutSchedule(
  database: AuthorityDatabase,
  channelId: string,
): Promise<ChannelAboutScheduleRow | null> {
  return database.transaction({
    requestId: `channel-about:read-schedule:${channelId}`,
    operation: "channel.about.read-schedule",
    statement: "single_read",
  }, async (tx) => {
    const rows = await tx.query<{
      space_id: string;
      channel_id: string;
      content_revision: string | number;
      about_due_at: string | Date;
      about_dirty_since: string | Date | null;
      about_schedule_version: string | number;
    }>({
      name: "channel_about_schedule_read_v1",
      text: `SELECT space_id, channel_id, content_revision, about_due_at, about_dirty_since, about_schedule_version
        FROM data.channel_content_counters
        WHERE channel_id = $1 AND about_due_at IS NOT NULL
        ORDER BY about_due_at ASC
        LIMIT 1`,
      values: [channelId],
      maxRows: 1,
    });
    const row = rows[0];
    const aboutDueAt = timestampMs(row?.about_due_at);
    if (!row || aboutDueAt === undefined) return null;
    return {
      spaceId: String(row.space_id),
      channelId: String(row.channel_id),
      contentRevision: Number(row.content_revision ?? 0),
      aboutDueAt,
      aboutDirtySince: timestampMs(row.about_dirty_since),
      scheduleVersion: Number(row.about_schedule_version ?? 0),
    };
  });
}

/** Atomically clears a Channel's scheduled About refresh if no newer schedule arrived meanwhile. */
export async function clearChannelAboutSchedule(
  database: AuthorityDatabase,
  input: { spaceId: string; channelId: string; scheduleVersion: number },
): Promise<void> {
  await retryTransactionBeforeCommit(database, {
    requestId: `channel-about:clear-schedule:${input.channelId}`,
    operation: "channel.about.clear-schedule",
  }, async (tx) => {
    await tx.query({
      name: "channel_about_schedule_clear_v1",
      text: `UPDATE data.channel_content_counters
        SET about_due_at = NULL, about_dirty_since = NULL
        WHERE space_id = $1 AND channel_id = $2 AND COALESCE(about_schedule_version, 0) = $3`,
      values: [input.spaceId, input.channelId, input.scheduleVersion],
      maxRows: 0,
    });
  });
}

/**
 * Atomically defers a Channel's scheduled About refresh when another About task is in flight
 * or when Layer-2 Memory Organizer cooldown defers the next wake. Setting `resetDirtySince`
 * clears the previous dirty origin so subsequent edits get a fresh debounce window instead of
 * clamping `about_due_at` into the past against an already-handled dirty timestamp.
 */
export async function deferChannelAboutSchedule(
  database: AuthorityDatabase,
  input: {
    spaceId: string;
    channelId: string;
    scheduleVersion: number;
    nextDueAt: string;
    resetDirtySince?: boolean;
  },
): Promise<void> {
  await retryTransactionBeforeCommit(database, {
    requestId: `channel-about:defer-schedule:${input.channelId}`,
    operation: "channel.about.defer-schedule",
  }, async (tx) => {
    await tx.query({
      name: "channel_about_schedule_defer_v2",
      text: `UPDATE data.channel_content_counters
        SET about_due_at = $4::timestamptz,
            about_dirty_since = CASE WHEN $5::boolean THEN NULL ELSE about_dirty_since END
        WHERE space_id = $1 AND channel_id = $2 AND COALESCE(about_schedule_version, 0) = $3`,
      values: [
        input.spaceId,
        input.channelId,
        input.scheduleVersion,
        input.nextDueAt,
        input.resetDirtySince === true,
      ],
      maxRows: 0,
    });
  });
}
