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
 * looking at its Channel now. Its owner's cell holds the Instance's socket and,
 * in memory only, who is watching each Channel. Nothing here is stored and
 * nothing here reads PostgreSQL: a watch is granted by the watcher's cell,
 * which read the Channel as that person, and lasts `CHANNEL_LIVE_WATCH_MS`. A
 * cell that hibernates forgets its watches, and its frames reach no one until
 * the watcher asks again.
 */

/** One person's watch of one Channel, as the cell that authorized it names it. */
export interface ChannelLiveWatch {
  channelId: string;
  /** The Channel's Space when the read authorized the watch: a catalog change there ends it. */
  spaceId: string;
  userId: string;
}

/** People one Channel's frames are forwarded to; a watch past this is not held. */
export const LIVE_WATCHERS_PER_CHANNEL = 64;
/** Channels one cell holds watches for. */
const LIVE_WATCHED_CHANNELS = 256;
const ID_MAX_CHARS = 200;
const CHANNEL_ID_MAX_CHARS = 180;
/** How often a cell says what it dropped. */
const DROP_REPORT_INTERVAL_MS = 60_000;

/** Who watches each Channel until when. Memory only: losing it ends every watch. */
export class ChannelLiveWatches {
  private readonly channels = new Map<string, { spaceId: string; watchers: Map<string, number> }>();

  /** Holds the watch until `now + CHANNEL_LIVE_WATCH_MS`; false when the cell holds too many to take it. */
  grant(watch: ChannelLiveWatch, now: number): boolean {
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
    held.watchers.set(watch.userId, now + CHANNEL_LIVE_WATCH_MS);
    return true;
  }

  /** The people whose watch of the Channel is current. */
  watchers(channelId: string, now: number): string[] {
    const held = this.channels.get(channelId);
    if (!held) return [];
    for (const [userId, expiresAt] of held.watchers) {
      if (expiresAt <= now) held.watchers.delete(userId);
    }
    if (held.watchers.size === 0) this.channels.delete(channelId);
    return [...held.watchers.keys()];
  }

  /** How long the Channel's longest current watch still lasts; zero when none does. */
  remainingMs(channelId: string, now: number): number {
    let latest = 0;
    for (const expiresAt of this.channels.get(channelId)?.watchers.values() ?? []) latest = Math.max(latest, expiresAt);
    return Math.max(0, latest - now);
  }

  /** Who may read this Space's Channels may have changed: every watch read there ends now. */
  forgetSpace(spaceId: string): void {
    for (const [channelId, held] of this.channels) {
      if (held.spaceId === spaceId) this.channels.delete(channelId);
    }
  }

  private forgetExpired(now: number): void {
    for (const channelId of this.channels.keys()) this.watchers(channelId, now);
  }
}

/** What a cell does with live output; each is this cell's own sockets unless it says otherwise. */
export interface ChannelLiveOutputPorts {
  /** Tells this cell's Instances of the Channel that report live output that it is watched. */
  want(channelId: string, forMs: number): void;
  /** Hands frames to this cell's sockets of one person that show the frames' Channel. */
  deliverLocal(userId: string, frames: readonly HumanInstanceLiveMessage[]): void;
  /** People whose sockets live in another cell; absent when this cell reaches no other. */
  remote?: {
    holds(userId: string): boolean;
    /** Takes one frame as its JSON text; it is sent with the person's other frames of the moment. */
    deliver(userId: string, encodedFrame: string): void;
  };
}

/** One cell's live output: the watches it holds and the frames it forwards to them. */
export class ChannelLiveOutput {
  private readonly watches = new ChannelLiveWatches();
  private dropped = { wrongChannel: 0, invalid: 0 };
  private dropsReportedAt = 0;

  constructor(private readonly ports: ChannelLiveOutputPorts) {}

  /**
   * A watch another part of the Hub authorized. This cell's Instances of the
   * Channel are told at once, on a renewal too: each counts the time from the
   * frame it gets.
   */
  grant(watch: ChannelLiveWatch, now = Date.now()): boolean {
    if (!this.watches.grant(watch, now)) return false;
    this.ports.want(watch.channelId, CHANNEL_LIVE_WATCH_MS);
    return true;
  }

  /** What an Instance joining the Channel now is told: how long it is still watched. */
  wantedForMs(channelId: string, now = Date.now()): number {
    return this.watches.remainingMs(channelId, now);
  }

  forgetSpace(spaceId: string): void {
    this.watches.forgetSpace(spaceId);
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
