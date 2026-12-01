import { isBoundedMultiLineDiff, isPlainRecord } from "@xmatrix/protocol";
import {
  LIVE_OUTPUT_APPEND_MAX_CHARS,
  LIVE_OUTPUT_STATES,
  LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS,
  LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS,
  type LiveOutputFrame,
} from "@xmatrix/protocol/connections/agent-instance";
import { CHANNEL_LIVE_WATCH_MS, type HumanInstanceLiveMessage } from "@xmatrix/protocol/connections/human";

/**
 * Live output: what an Instance writes, as it writes it, shown to the people
 * looking at its Channel now. Its owner's cell holds the Instance's socket and
 * who is watching each Channel. Frames themselves are never stored and never
 * read PostgreSQL; active watches are mirrored to the cell's own storage on
 * grant/invalidation so a cell that hibernates between frames does not drop
 * live output until the next client renewal.
 */

/** One person's watch of one Channel, as the cell that authorized it names it. */
export interface ChannelLiveWatch {
  channelId: string;
  /** The Channel's Space when the read authorized the watch: a catalog change there ends it. */
  spaceId: string;
  userId: string;
}

/** The slice of Durable Object storage watches use to survive hibernation. */
export type LiveWatchStorage = Pick<DurableObjectStorage, "get" | "put" | "delete">;

/** People one Channel's frames are forwarded to; a watch past this is not held. */
export const LIVE_WATCHERS_PER_CHANNEL = 64;
/** Channels one cell holds watches for. */
const LIVE_WATCHED_CHANNELS = 256;
/** How long a same-cell watch may renew without re-reading PostgreSQL (a Space catalog change still ends it at once). */
export const SAME_CELL_WATCH_AUTH_MS = 5 * 60_000;
const LIVE_WATCHES_STORAGE_KEY = "live-output-watches";
const ID_MAX_CHARS = 200;
const CHANNEL_ID_MAX_CHARS = 180;
/** How often a cell says what it dropped. */
const DROP_REPORT_INTERVAL_MS = 60_000;

interface HeldWatcher {
  expiresAt: number;
  /** When the authority last confirmed this person may read the Channel, for same-cell renewals. */
  authAt?: number;
  /** Every known Instance of the Channel lived in this cell when authorized. */
  localOnly?: boolean;
}

type StoredWatchEntry = [
  channelId: string,
  spaceId: string,
  watchers: Array<[userId: string, expiresAt: number, authAt?: number, localOnly?: 1]>,
];

export interface ChannelLiveWatchGrantOptions {
  authAt?: number;
  localOnly?: boolean;
}

/** Who watches each Channel until when. Mirrored to cell storage on changes so hibernation keeps active watches. */
export class ChannelLiveWatches {
  private readonly channels = new Map<string, { spaceId: string; watchers: Map<string, HeldWatcher> }>();

  constructor(
    private readonly storage?: LiveWatchStorage,
    private readonly keepAlive?: (task: Promise<unknown>) => void,
  ) {}

  /** Restores unexpired watches written before this cell hibernated. */
  async hydrate(now = Date.now()): Promise<void> {
    if (!this.storage) return;
    let stored: unknown;
    try {
      stored = await this.storage.get(LIVE_WATCHES_STORAGE_KEY);
    } catch (error: unknown) {
      console.warn("Live output watches could not be restored from storage", {
        errorCode: error instanceof Error ? error.name : "unknown",
      });
      return;
    }
    if (!Array.isArray(stored)) return;
    for (const entry of stored) {
      if (!Array.isArray(entry) || entry.length < 3) continue;
      const [channelId, spaceId, rawWatchers] = entry;
      if (!boundedText(channelId, CHANNEL_ID_MAX_CHARS) || !boundedText(spaceId, ID_MAX_CHARS) || !Array.isArray(rawWatchers)) continue;
      if (!this.channels.has(channelId) && this.channels.size >= LIVE_WATCHED_CHANNELS) break;
      const watchers = new Map<string, HeldWatcher>();
      for (const raw of rawWatchers) {
        if (!Array.isArray(raw) || raw.length < 2) continue;
        const [userId, expiresAt, authAt, localOnly] = raw;
        if (!boundedText(userId, ID_MAX_CHARS) || typeof expiresAt !== "number" || !Number.isFinite(expiresAt) || expiresAt <= now) continue;
        if (watchers.size >= LIVE_WATCHERS_PER_CHANNEL) break;
        watchers.set(userId, {
          expiresAt,
          ...(typeof authAt === "number" && Number.isFinite(authAt) ? { authAt } : {}),
          ...(localOnly === 1 ? { localOnly: true } : {}),
        });
      }
      if (watchers.size > 0) this.channels.set(channelId, { spaceId, watchers });
    }
  }

  /** Holds the watch until `now + CHANNEL_LIVE_WATCH_MS`; false when the cell holds too many to take it. */
  grant(watch: ChannelLiveWatch, now: number, options?: ChannelLiveWatchGrantOptions): boolean {
    let held = this.channels.get(watch.channelId);
    // A Channel that moved was authorized again in its new Space; watches read in the old one end.
    if (held && held.spaceId !== watch.spaceId) held = undefined;
    if (!held) {
      if (!this.channels.has(watch.channelId) && this.channels.size >= LIVE_WATCHED_CHANNELS) {
        this.forgetExpired(now);
        if (this.channels.size >= LIVE_WATCHED_CHANNELS) return false;
      }
      this.channels.set(watch.channelId, held = { spaceId: watch.spaceId, watchers: new Map() });
    }
    if (!held.watchers.has(watch.userId) && held.watchers.size >= LIVE_WATCHERS_PER_CHANNEL) {
      this.watchers(watch.channelId, now);
      if (held.watchers.size >= LIVE_WATCHERS_PER_CHANNEL) return false;
      // Dropping the last expired watcher forgot the Channel.
      this.channels.set(watch.channelId, held);
    }
    const previous = held.watchers.get(watch.userId);
    const authAt = options?.authAt ?? previous?.authAt;
    const localOnly = options?.localOnly ?? previous?.localOnly;
    held.watchers.set(watch.userId, {
      expiresAt: now + CHANNEL_LIVE_WATCH_MS,
      ...(authAt !== undefined ? { authAt } : {}),
      ...(localOnly !== undefined ? { localOnly } : {}),
    });
    this.persist(now);
    return true;
  }

  /**
   * When this person already holds an active, locally-owned watch whose
   * authority read is within the backstop (and was not ended by a Space catalog
   * change), returns its Space and auth timestamp so renewal skips PostgreSQL.
   */
  canRenewLocally(channelId: string, userId: string, now: number): { spaceId: string; authAt: number } | undefined {
    const held = this.channels.get(channelId);
    const watcher = held?.watchers.get(userId);
    if (!held || !watcher || watcher.expiresAt <= now || watcher.localOnly !== true || watcher.authAt === undefined) return undefined;
    if (now - watcher.authAt >= SAME_CELL_WATCH_AUTH_MS) return undefined;
    return { spaceId: held.spaceId, authAt: watcher.authAt };
  }

  /** The people whose watch of the Channel is current. */
  watchers(channelId: string, now: number): string[] {
    const held = this.channels.get(channelId);
    if (!held) return [];
    for (const [userId, watcher] of held.watchers) {
      if (watcher.expiresAt <= now) held.watchers.delete(userId);
    }
    if (held.watchers.size === 0) this.channels.delete(channelId);
    return [...held.watchers.keys()];
  }

  /** How long the Channel's longest current watch still lasts; zero when none does. */
  remainingMs(channelId: string, now: number): number {
    let latest = 0;
    for (const watcher of this.channels.get(channelId)?.watchers.values() ?? []) latest = Math.max(latest, watcher.expiresAt);
    return Math.max(0, latest - now);
  }

  /** Who may read this Space's Channels may have changed: every watch read there ends now. */
  forgetSpace(spaceId: string, now = Date.now()): void {
    let changed = false;
    for (const [channelId, held] of this.channels) {
      if (held.spaceId === spaceId) {
        this.channels.delete(channelId);
        changed = true;
      }
    }
    if (changed) this.persist(now);
  }

  private forgetExpired(now: number): void {
    for (const channelId of this.channels.keys()) this.watchers(channelId, now);
  }

  private persist(now: number): void {
    if (!this.storage) return;
    this.forgetExpired(now);
    const entries: StoredWatchEntry[] = [];
    for (const [channelId, held] of this.channels) {
      const watchers: StoredWatchEntry[2] = [];
      for (const [userId, watcher] of held.watchers) {
        if (watcher.expiresAt <= now) continue;
        watchers.push(
          watcher.localOnly
            ? [userId, watcher.expiresAt, watcher.authAt, 1]
            : watcher.authAt !== undefined
              ? [userId, watcher.expiresAt, watcher.authAt]
              : [userId, watcher.expiresAt],
        );
      }
      if (watchers.length > 0) entries.push([channelId, held.spaceId, watchers]);
    }
    const task = (entries.length > 0
      ? this.storage.put(LIVE_WATCHES_STORAGE_KEY, entries)
      : this.storage.delete(LIVE_WATCHES_STORAGE_KEY))
      .catch((error: unknown) => {
        console.warn("Live output watches could not be persisted", {
          errorCode: error instanceof Error ? error.name : "unknown",
        });
      });
    this.keepAlive?.(task);
  }
}

/** What a cell does with live output; each is this cell's own sockets unless it says otherwise. */
export interface ChannelLiveOutputPorts {
  /** Tells this cell's Instances of the Channel that report live output that it is watched. */
  want(channelId: string, forMs: number): void;
  /** Hands frames to this cell's sockets of one person that show the frames' Channel. */
  deliverLocal(userId: string, frames: readonly HumanInstanceLiveMessage[]): void;
  /** Optional cell storage so watches survive Durable Object hibernation. */
  storage?: LiveWatchStorage;
  /** Keeps the cell alive until a storage write finishes (Durable Object waitUntil). */
  keepAlive?: (task: Promise<unknown>) => void;
  /** People whose sockets live in another cell; absent when this cell reaches no other. */
  remote?: {
    holds(userId: string): boolean;
    /** Takes one frame as its JSON text; it is sent with the person's other frames of the moment. */
    deliver(userId: string, encodedFrame: string): void;
  };
}

/** One cell's live output: the watches it holds and the frames it forwards to them. */
export class ChannelLiveOutput {
  private readonly watches: ChannelLiveWatches;
  private dropped = { wrongChannel: 0, invalid: 0 };
  private dropsReportedAt = 0;

  constructor(private readonly ports: ChannelLiveOutputPorts) {
    this.watches = new ChannelLiveWatches(ports.storage, ports.keepAlive);
  }

  hydrate(now = Date.now()): Promise<void> {
    return this.watches.hydrate(now);
  }

  /**
   * A watch another part of the Hub authorized. This cell's Instances of the
   * Channel are told at once, on a renewal too: each counts the time from the
   * frame it gets.
   */
  grant(watch: ChannelLiveWatch, now = Date.now(), options?: ChannelLiveWatchGrantOptions): boolean {
    if (!this.watches.grant(watch, now, options)) return false;
    this.ports.want(watch.channelId, CHANNEL_LIVE_WATCH_MS);
    return true;
  }

  canRenewLocally(channelId: string, userId: string, now = Date.now()): { spaceId: string; authAt: number } | undefined {
    return this.watches.canRenewLocally(channelId, userId, now);
  }

  /** What an Instance joining the Channel now is told: how long it is still watched. */
  wantedForMs(channelId: string, now = Date.now()): number {
    return this.watches.remainingMs(channelId, now);
  }

  forgetSpace(spaceId: string, now = Date.now()): void {
    this.watches.forgetSpace(spaceId, now);
  }

  /**
   * One `live_output` frame of an authenticated Instance. `source` comes from
   * its session, never from the frame: a frame names no Instance, and one for
   * another Channel than its Run's is dropped. A frame nobody watches is
   * dropped before anything is built for it.
   */
  frame(source: { instanceId: string; channelId: string }, value: unknown, now = Date.now()): void {
    const frame = parseLiveOutputFrame(value);
    if (!frame) return this.drop("invalid", now);
    if (frame.channelId !== source.channelId) return this.drop("wrongChannel", now);
    const watchers = this.watches.watchers(source.channelId, now);
    if (watchers.length === 0) return;
    const message: HumanInstanceLiveMessage = { type: "instance_live", ...frame, instanceId: source.instanceId };
    let encoded: string | undefined;
    for (const userId of watchers) {
      if (this.ports.remote?.holds(userId)) this.ports.remote.deliver(userId, encoded ??= JSON.stringify(message));
      else this.ports.deliverLocal(userId, [message]);
    }
  }

  /** Counts only: a frame names a person's work, and a count says a runtime misbehaves. */
  private drop(reason: keyof ChannelLiveOutput["dropped"], now: number): void {
    this.dropped[reason] += 1;
    if (now - this.dropsReportedAt < DROP_REPORT_INTERVAL_MS) return;
    this.dropsReportedAt = now;
    console.warn("Live output frames dropped", this.dropped);
    this.dropped = { wrongChannel: 0, invalid: 0 };
  }
}

const CONTROL_CHAR = /\p{Cc}/u;

/**
 * A frame as the protocol bounds it, holding only the fields the protocol
 * names: whatever else a runtime put in it goes no further.
 */
export function parseLiveOutputFrame(value: unknown): LiveOutputFrame | undefined {
  if (!isPlainRecord(value)) return undefined;
  const { channelId, seq, segmentId, state } = value;
  // A runtime may write an absent field as null.
  const [append, toolName, toolDetail, toolDiff, workMessageId, anchorMessageId, replyMessageId, replyToMessageId, replyAbandoned] = [
    value.append, value.toolName, value.toolDetail, value.toolDiff, value.workMessageId, value.anchorMessageId,
    value.replyMessageId, value.replyToMessageId, value.replyAbandoned,
  ].map((field) => field ?? undefined);
  if (!boundedText(channelId, CHANNEL_ID_MAX_CHARS) || !boundedText(segmentId, ID_MAX_CHARS) ||
      !Number.isSafeInteger(seq) || (seq as number) < 0 ||
      !LIVE_OUTPUT_STATES.some((known) => known === state) ||
      !(append === undefined || (typeof append === "string" && append.length <= LIVE_OUTPUT_APPEND_MAX_CHARS)) ||
      ![toolName, workMessageId, anchorMessageId, replyMessageId, replyToMessageId].every((text) => text === undefined || boundedText(text, ID_MAX_CHARS)) ||
      !(toolDetail === undefined || (state === "tool" && boundedSingleLine(toolDetail, LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS))) ||
      !(toolDiff === undefined || (state === "tool" && isBoundedMultiLineDiff(toolDiff, LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS))) ||
      !(replyAbandoned === undefined || typeof replyAbandoned === "boolean")) return undefined;
  return {
    channelId: channelId as string,
    seq: seq as number,
    segmentId: segmentId as string,
    state: state as LiveOutputFrame["state"],
    ...(append ? { append: append as string } : {}),
    ...(toolName !== undefined ? { toolName: toolName as string } : {}),
    ...(toolDetail !== undefined ? { toolDetail: toolDetail as string } : {}),
    ...(toolDiff !== undefined ? { toolDiff: toolDiff as string } : {}),
    ...(workMessageId !== undefined ? { workMessageId: workMessageId as string } : {}),
    ...(anchorMessageId !== undefined ? { anchorMessageId: anchorMessageId as string } : {}),
    ...(replyMessageId !== undefined ? { replyMessageId: replyMessageId as string } : {}),
    ...(replyToMessageId !== undefined ? { replyToMessageId: replyToMessageId as string } : {}),
    ...(replyAbandoned !== undefined ? { replyAbandoned: replyAbandoned as boolean } : {}),
  };
}

function boundedSingleLine(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length > 0 && value === value.trim() &&
    [...value].length <= limit && !CONTROL_CHAR.test(value);
}

export function parseChannelLiveWatch(value: unknown): ChannelLiveWatch | undefined {
  if (!isPlainRecord(value)) return undefined;
  const { channelId, spaceId, userId } = value;
  if (!boundedText(channelId, CHANNEL_ID_MAX_CHARS) || !boundedText(spaceId, ID_MAX_CHARS) ||
      !boundedText(userId, ID_MAX_CHARS)) return undefined;
  return { channelId: channelId as string, spaceId: spaceId as string, userId: userId as string };
}

/** A non-empty id of at most `limit` characters, exactly as it will be compared. */
export function boundedText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= limit && value === value.trim();
}
