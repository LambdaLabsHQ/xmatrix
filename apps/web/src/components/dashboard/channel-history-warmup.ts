// @xmatrix-pure
import {
  decideChannelFrame,
  ifcHistoryRowMergeDecision,
  type ChannelFrameVersion,
} from "@xmatrix/core-mbt";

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

export type ChannelCatalogVersion = {
  readonly historyHeadSequence?: number;
  readonly lastMessageSequence?: number;
  readonly contentAuthority?: { readonly contentRevision?: number };
};

type WarmupChannel = ChannelCatalogVersion & {
  id: string;
  spaceId: string;
  messageCount?: number;
};

export const OPEN_BUNDLE_WARMUP_MAX_CHANNELS = 16;

/** A single bounded shortlist shared by the batch and Memory lanes.
 * Search leads, followed by the scrolled sidebar, then recent Channels. */
export function openingWarmupCandidates<T extends WarmupChannel>(input: {
  spaceId: string | null;
  channels: readonly T[];
  sidebar: readonly T[];
  first: number;
  search: readonly T[];
  limit: number;
}): T[] {
  const priorityLimit = Math.min(OPEN_BUNDLE_WARMUP_MAX_CHANNELS, input.limit);
  const groups = [
    [input.search, 0, priorityLimit],
    [input.sidebar, input.first, priorityLimit],
    [input.channels, 0, input.limit],
  ] as const;
  return groups.reduce<T[]>((selected, [rows, start, limit]) => {
    if (selected.length >= limit) return selected;
    return rows.reduce<T[]>((ordered, row, index) => {
      if (index < start || ordered.length >= limit || row.spaceId !== input.spaceId) return ordered;
      return ordered.some(peer => peer.id === row.id) ? ordered : [...ordered, row];
    }, selected);
  }, []);
}

/** Highest authoritative sequence known for a Channel in the catalog. */
export function channelCatalogHeadSequence(channel: {
  readonly historyHeadSequence?: number;
  readonly lastMessageSequence?: number;
  readonly messageCount?: number;
} | null | undefined): number {
  if (!channel) return 0;
  return Math.max(channel.historyHeadSequence ?? 0, channel.lastMessageSequence ?? 0);
}

/** Authoritative content revision known for a Channel in the catalog, when present. */
export function channelCatalogContentRevision(channel: {
  readonly contentAuthority?: { readonly contentRevision?: number };
} | null | undefined): number | undefined {
  const rev = channel?.contentAuthority?.contentRevision;
  return typeof rev === "number" && Number.isSafeInteger(rev) && rev > 0 ? rev : undefined;
}

/** Required history watermark tuple for `decideChannelFrame` from a catalog snapshot. */
export function channelFrameRequiredVersion(channel: ChannelCatalogVersion | null | undefined): ChannelFrameVersion {
  const head = channelCatalogHeadSequence(channel);
  const rev = channelCatalogContentRevision(channel);
  return {
    headSequence: head > 0 ? head : null,
    contentRevision: rev ?? null,
  };
}

/** Observed history watermark tuple for `decideChannelFrame` from a cached window. */
export function channelFrameHistoryVersion(cached: {
  readonly messages: readonly { sequence?: number }[];
  readonly contentRevision?: number;
  readonly provisional?: boolean;
  readonly provisionalContentRevision?: number;
  readonly historyHeadSequence?: number;
} | undefined): ChannelFrameVersion | null {
  // An explicit empty reply has a version to validate. Only the absence
  // of a reply is unknown (e.g. hover raced the first message).
  if (!cached) return null;
  const contentRevision = typeof cached.contentRevision === "number"
    ? cached.contentRevision
    : (cached.provisional && typeof cached.provisionalContentRevision === "number"
      ? cached.provisionalContentRevision
      : null);
  return {
    headSequence: Math.max(newestSequence(cached.messages), cached.historyHeadSequence ?? 0),
    contentRevision,
  };
}

/**
 * True when a cached history window is already known to lag behind the live
 * channel catalog's head sequence or `contentRevision` (delegated directly to
 * the Z3-verified `@xmatrix/core-mbt` `decideChannelFrame` gate).
 * Fresh windows return `false` so 0-RTT cache opens stay immediate.
 */
export function isCachedHistoryStaleForChannel(
  cached: Parameters<typeof channelFrameHistoryVersion>[0],
  channel: ChannelCatalogVersion | null | undefined,
): boolean {
  const history = channelFrameHistoryVersion(cached);
  if (!history || !channel) return false;
  return decideChannelFrame({
    required: channelFrameRequiredVersion(channel),
    history,
    dependencies: [],
    sameOpening: true,
    viewportReady: true,
    layoutPending: false,
    alreadyRevealed: false,
  }) === "refresh";
}

/** The exact head that made this Channel eligible for this read. */
export type HistoryWarmupTarget = { id: string; head: number; contentRevision?: number };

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
  /** A cached window holds the Channel up to `headSequence` and `contentRevision`, with nothing missed since it was read. */
  hasCurrentHistory: (channelId: string, headSequence: number, contentRevision?: number) => boolean;
  /** When this Channel was last read ahead for this head and revision (a newer head or revision is a new read). */
  lastAttemptAt: (channelId: string, headSequence: number, contentRevision?: number) => number | undefined;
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
      const head = Math.max(channelCatalogHeadSequence(channel), channel.messageCount ?? 0);
      if (head <= 0) return targets;
      const contentRevision = channelCatalogContentRevision(channel);
      const attemptedAt = input.lastAttemptAt(id, head, contentRevision);
      if (attemptedAt !== undefined && input.now - attemptedAt < HISTORY_WARMUP_RETRY_MS) return targets;
      // A matching attempt already settles this head and connection. Only
      // inspect cached messages for a candidate we're still considering.
      return input.hasCurrentHistory(id, head, contentRevision)
        ? targets
        : [...targets, { id, head, ...(contentRevision !== undefined ? { contentRevision } : {}) }];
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

/** One version/tombstone decision for partial, full and prewarmed pages. */
export function historyRowOutranks(live: WarmupMessage, snapshot: WarmupMessage): boolean {
  return ifcHistoryRowMergeDecision({
    heldRecalled: Boolean(snapshot.recalledAt || snapshot.deletedAt),
    incomingRecalled: Boolean(live.recalledAt || live.deletedAt),
    heldVersion: rowEntityVersion(snapshot),
    incomingVersion: rowEntityVersion(live),
    heldEditedAt: parseIsoUtcMs(snapshot.editedAt),
    incomingEditedAt: parseIsoUtcMs(live.editedAt),
  }) === "take_incoming";
}

/** The newest sequence a window holds; 0 for none. */
export function newestSequence(messages: readonly { sequence?: number }[]): number {
  return messages.reduce((max, message) => Math.max(max, message.sequence ?? 0), 0);
}

/**
 * The window a full history read leaves: the latest page merged monotonically with
 * held rows via Z3-proved `ifcHistoryRowMergeDecision` (so a late warmup v4
 * NEVER regresses a held v5 edit or resurrects a recalled/deleted block), plus
 * any held row newer than the page head.
 */
export function warmedHistoryWindow<T extends WarmupMessage>(
  page: readonly T[],
  held: readonly T[],
  historyHeadSequence: number | null = newestSequence(page),
): T[] {
  // A position page can omit the greatest sequence (a deletion or a move).
  // Only appends beyond the snapshot's coverage survive when absent from it.
  const heldById = new Map<string, T>(held.map((message) => [message.messageId, message]));
  const inPage = new Set(page.map((message) => message.messageId));
  const mergedPage = page.map((snapshot) => {
    const live = heldById.get(snapshot.messageId);
    if (!live) return snapshot;
    // Start from the server page so equal versions pick up fresh annotations
    // and legacy rows without version stamps still refresh. Replay only a
    // newer live edit or a tombstone over that base.
    return historyRowOutranks(live, snapshot) ? live : snapshot;
  });
  return [
    ...mergedPage,
    ...held.filter((message) => historyHeadSequence !== null
      && (message.sequence ?? 0) > historyHeadSequence && !inPage.has(message.messageId)),
  ];
}
