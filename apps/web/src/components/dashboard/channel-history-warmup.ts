// @xmatrix-pure
import { ifcHistoryRowMergeDecision } from "@xmatrix/core-mbt";

/** How many of a Space's first Channels get their latest page read ahead for 0-RTT switching. */
export const HISTORY_WARMUP_CHANNELS = 64;
/** Channels warmed per single `POST /api/channels/tails` batch round trip. */
export const HISTORY_WARMUP_BATCH_SIZE = 32;
/** Parallel fallback lanes when an older Hub lacks `/api/channels/tails`. */
export const HISTORY_WARMUP_CONCURRENCY = 2;
/** Let the opened Channel and startup reads go first. */
export const HISTORY_WARMUP_DELAY_MS = 80;
/** A Channel whose warm-up was attempted is not read again for this long. */
export const HISTORY_WARMUP_RETRY_MS = 60_000;

type WarmupChannel = {
  id: string;
  spaceId: string;
  historyHeadSequence?: number;
  messageCount?: number;
};

/** The exact head that made this Channel eligible for this read. */
export type HistoryWarmupTarget = { id: string; head: number };

/**
 * The Channels whose latest page is worth reading ahead, in catalog order:
 * among the Space's first `limit` Channels, those that have messages, are not
 * open, and hold no current window. Only the top of the list is considered,
 * so the reads stay bounded however long the reader stays.
 *
 * A window is current while it reaches the list's head and the live socket
 * has delivered every message since it was read. One read before the socket
 * last dropped (a phone back from the background), or one the list shows
 * newer messages than, may lack messages and folds; opening it painted those
 * stale rows until the open's own read replaced them, so it is read again
 * here.
 */
export function channelsToWarmHistory(input: {
  channels: readonly WarmupChannel[];
  spaceId: string;
  selectedChannelId: string | null;
  /** A cached window holds the Channel up to `headSequence`, with nothing missed since it was read. */
  hasCurrentHistory: (channelId: string, headSequence: number) => boolean;
  /** When this Channel was last read ahead for this head (a newer head is a new read). */
  lastAttemptAt: (channelId: string, headSequence: number) => number | undefined;
  now: number;
  /** Bound how many of this Space's entries are considered, including cache hits. */
  limit?: number;
  /** Stop as soon as this request is full, leaving later histories untouched. */
  batchSize?: number;
}): HistoryWarmupTarget[] {
  const limit = input.limit ?? HISTORY_WARMUP_CHANNELS;
  const batchSize = input.batchSize ?? limit;
  return input.channels
    .filter((channel) => channel.spaceId === input.spaceId)
    .slice(0, limit)
    .reduce<HistoryWarmupTarget[]>((targets, channel) => {
      const { id } = channel;
      if (targets.length >= batchSize || id === input.selectedChannelId) return targets;
      const head = channel.historyHeadSequence ?? channel.messageCount ?? 0;
      if (head <= 0) return targets;
      const attemptedAt = input.lastAttemptAt(id, head);
      if (attemptedAt !== undefined && input.now - attemptedAt < HISTORY_WARMUP_RETRY_MS) return targets;
      // A matching attempt already settles this head and connection. Only
      // inspect cached messages for a candidate we're still considering.
      return input.hasCurrentHistory(id, head) ? targets : [...targets, { id, head }];
    }, []);
}

type WarmupMessage = {
  messageId: string;
  sequence?: number;
  entityVersion?: number;
  editedAt?: string | null;
  recalledAt?: string | null;
  deletedAt?: string | null;
};

/** Pure deterministic ISO-8601 timestamp comparator key (milliseconds since Unix epoch, UTC). */
function parseIsoUtcMs(raw: string | null | undefined): number {
  if (!raw) return 0;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/u.exec(raw.trim());
  if (!m) return 0;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6]);
  const ms = m[7] ? Number(m[7].padEnd(3, "0")) : 0;
  // Howard Hinnant's pure civil-from-days formula (zero ambient Date / timezone calls).
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  const days = era * 146097 + doe - 719468;
  const totalMs = (((days * 24 + hour) * 60 + minute) * 60 + second) * 1000 + ms;
  return Number.isFinite(totalMs) && totalMs > 0 ? totalMs : 0;
}

function rowEntityVersion(row: WarmupMessage): number {
  return typeof row.entityVersion === "number" && Number.isSafeInteger(row.entityVersion) && row.entityVersion >= 0
    ? row.entityVersion
    : 0;
}

/** The newest sequence a window holds; 0 for none. */
export function newestSequence(messages: readonly { sequence?: number }[]): number {
  return messages.reduce((max, message) => Math.max(max, message.sequence ?? 0), 0);
}

/**
 * The window a warm-up read leaves: the latest page merged monotonically with
 * held rows via Z3-proved `ifcHistoryRowMergeDecision` (so a late warmup v4
 * NEVER regresses a held v5 edit or resurrects a recalled/deleted block), plus
 * any held row newer than the page head.
 */
export function warmedHistoryWindow<T extends WarmupMessage>(page: readonly T[], held: readonly T[]): T[] {
  const newest = newestSequence(page);
  const heldById = new Map<string, T>(held.map((message) => [message.messageId, message]));
  const inPage = new Set(page.map((message) => message.messageId));
  const mergedPage = page.map((incoming) => {
    const existing = heldById.get(incoming.messageId);
    if (!existing) return incoming;
    const decision = ifcHistoryRowMergeDecision({
      heldRecalled: Boolean(existing.recalledAt || existing.deletedAt),
      incomingRecalled: Boolean(incoming.recalledAt || incoming.deletedAt),
      heldVersion: rowEntityVersion(existing),
      incomingVersion: rowEntityVersion(incoming),
      heldEditedAt: parseIsoUtcMs(existing.editedAt),
      incomingEditedAt: parseIsoUtcMs(incoming.editedAt),
    });
    return decision === "take_incoming" ? incoming : existing;
  });
  return [
    ...mergedPage,
    ...held.filter((message) => (message.sequence ?? 0) > newest && !inPage.has(message.messageId)),
  ];
}
