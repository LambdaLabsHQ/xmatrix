import {
  HUMAN_WORKING_PRESENCE_TTL_MS,
  isActiveWorkingPresenceVerb,
  isBoundedMultiLineDiff,
  isPlainRecord,
  parseWorkingPresenceInput,
  workingPresenceActorKey,
  workingPresenceFromLiveFrame,
  workingPresenceFromRuntimeWaiting,
  type AgentRuntimeWaiting,
  type WorkingPresenceInput,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import {
  LIVE_OUTPUT_APPEND_MAX_CHARS,
  LIVE_OUTPUT_STATES,
  LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS,
  LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS,
  type LiveOutputFrame,
} from "@xmatrix/protocol/connections/agent-instance";
import {
  CHANNEL_LIVE_WATCH_MS,
  type HumanInstanceLiveMessage,
  type HumanWorkingPresenceMessage,
} from "@xmatrix/protocol/connections/human";

/**
 * Live output and working-cursor presence: what Instances and people are doing
 * right now, shown to the people looking at the Channel. Its owner's cell holds
 * the sockets and, in memory only, who is watching each Channel plus the active
 * working-presence records for late-joiner snapshots. Nothing here is stored in
 * PostgreSQL: a watch is granted by the watcher's cell, which authorized the read,
 * and lasts `CHANNEL_LIVE_WATCH_MS`.
 */

/** One person's watch of one Channel, as the cell that authorized it names it. */
export interface ChannelLiveWatch {
  channelId: string;
  /** The Channel's Space when the read authorized the watch: a catalog change there ends it. */
  spaceId: string;
  userId: string;
}

/** Transient frames carried over the watched-Channel live delivery path. */
export type ChannelLiveOutputFrame = HumanInstanceLiveMessage | HumanWorkingPresenceMessage;

/** People one Channel's frames are forwarded to; a watch past this is not held. */
export const LIVE_WATCHERS_PER_CHANNEL = 64;
/** Channels one cell holds watches for. */
const LIVE_WATCHED_CHANNELS = 256;
/** Maximum active working-presence entries retained per Channel in memory. */
const WORKING_PRESENCE_PER_CHANNEL = 128;
const ID_MAX_CHARS = 200;
const CHANNEL_ID_MAX_CHARS = 180;
/** How often a cell says what it dropped. */
const DROP_REPORT_INTERVAL_MS = 60_000;

interface HeldWorkingPresence {
  record: WorkingPresenceRecord;
  /** Only set for Human (`actor.kind === "user"`) records; Agent records live until idle/stop/disconnect. */
  expiresAt?: number;
}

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

  /** Whether `userId` currently holds an unexpired watch on `channelId`. */
  has(channelId: string, userId: string, now: number): boolean {
    const expiresAt = this.channels.get(channelId)?.watchers.get(userId);
    return expiresAt !== undefined && expiresAt > now;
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
  deliverLocal(userId: string, frames: readonly ChannelLiveOutputFrame[]): void;
  /** People whose sockets live in another cell; absent when this cell reaches no other. */
  remote?: {
    holds(userId: string): boolean;
    /** Takes one frame as its JSON text; it is sent with the person's other frames of the moment. */
    deliver(userId: string, encodedFrame: string): void;
  };
}

/** Preserves stretch start time across continuous active work; resets on entering or leaving `waiting` or `idle`. */
function resolveWorkingSince(
  previous: WorkingPresenceRecord | undefined,
  nextVerb: string,
  explicitSince: number | undefined,
  now: number,
): number {
  if (explicitSince !== undefined) return explicitSince;
  if (!previous || !isActiveWorkingPresenceVerb(previous.verb) || !isActiveWorkingPresenceVerb(nextVerb)) {
    return now;
  }
  if ((previous.verb === "waiting") !== (nextVerb === "waiting")) {
    return now;
  }
  return previous.since;
}

/** One cell's live output: the watches it holds, active working presence, and the frames it forwards. */
export class ChannelLiveOutput {
  private readonly watches = new ChannelLiveWatches();
  private readonly workingPresence = new Map<string, Map<string, HeldWorkingPresence>>();
  private dropped = { wrongChannel: 0, invalid: 0 };
  private dropsReportedAt = 0;

  constructor(private readonly ports: ChannelLiveOutputPorts) {}

  /**
   * A watch another part of the Hub authorized. This cell's Instances of the
   * Channel are told at once, on a renewal too, and any active working-presence
   * records held here for the Channel are replayed immediately so late-joiners
   * see who is already working without waiting for the next delta.
   */
  grant(watch: ChannelLiveWatch, now = Date.now()): boolean {
    if (!this.watches.grant(watch, now)) return false;
    this.ports.want(watch.channelId, CHANNEL_LIVE_WATCH_MS);
    const snapshot = this.activeWorkingPresence(watch.channelId, now);
    if (snapshot.length > 0) {
      const frames: HumanWorkingPresenceMessage[] = snapshot.map((record) => ({
        type: "working_presence",
        channelId: watch.channelId,
        record,
      }));
      this.deliverToUser(watch.userId, frames);
    }
    return true;
  }

  /** Whether `userId` holds a current watch of `channelId`. */
  hasWatch(channelId: string, userId: string, now = Date.now()): boolean {
    return this.watches.has(channelId, userId, now);
  }

  /** What an Instance joining the Channel now is told: how long it is still watched. */
  wantedForMs(channelId: string, now = Date.now()): number {
    return this.watches.remainingMs(channelId, now);
  }

  forgetSpace(spaceId: string): void {
    this.watches.forgetSpace(spaceId);
  }

  /**
   * Current active working-presence records held in this cell for `channelId`.
   * Prunes expired Human records (`HUMAN_WORKING_PRESENCE_TTL_MS`); never expires Agent records.
   */
  activeWorkingPresence(channelId: string, now = Date.now()): WorkingPresenceRecord[] {
    const channelRecords = this.workingPresence.get(channelId);
    if (!channelRecords) return [];
    const active: WorkingPresenceRecord[] = [];
    for (const [key, held] of channelRecords) {
      if (held.expiresAt !== undefined && held.expiresAt <= now) {
        channelRecords.delete(key);
        continue;
      }
      active.push(held.record);
    }
    if (channelRecords.size === 0) this.workingPresence.delete(channelId);
    return active;
  }

  /**
   * One `live_output` frame of an authenticated Instance. `source` comes from
   * its session, never from the frame: a frame names no Instance, and one for
   * another Channel than its Run's is dropped. Updates this cell's active
   * working-presence state for late-joiner snapshots even before forwarding.
   */
  frame(source: { instanceId: string; channelId: string; actorName?: string }, value: unknown, now = Date.now()): void {
    const frame = parseLiveOutputFrame(value);
    if (!frame) return this.drop("invalid", now);
    if (frame.channelId !== source.channelId) return this.drop("wrongChannel", now);
    const derived = workingPresenceFromLiveFrame({ ...frame, instanceId: source.instanceId }, now, source.actorName);
    const key = workingPresenceActorKey(derived.actor);
    const previous = this.workingPresence.get(source.channelId)?.get(key)?.record;
    const record: WorkingPresenceRecord = {
      ...derived,
      since: resolveWorkingSince(previous, derived.verb, frame.workingPresence?.since, now),
    };
    this.storeRecord(source.channelId, record, undefined);

    const watchers = this.watches.watchers(source.channelId, now);
    if (watchers.length === 0) return;
    const message: HumanInstanceLiveMessage = { type: "instance_live", ...frame, instanceId: source.instanceId };
    this.broadcastToWatchers(watchers, message);
  }

  /** Records an Agent's structured `waiting` state (never expires on Human TTL) and notifies watchers. */
  updateAgentWaiting(
    source: { instanceId: string; channelId: string; actorName?: string },
    waiting: AgentRuntimeWaiting,
    blockId?: string,
    now = Date.now(),
  ): void {
    const actor = {
      kind: "agent" as const,
      id: source.instanceId,
      ...(source.actorName ? { name: source.actorName } : {}),
    };
    const record = workingPresenceFromRuntimeWaiting(actor, waiting, { blockId });
    this.storeRecord(source.channelId, record, undefined);
    const watchers = this.watches.watchers(source.channelId, now);
    if (watchers.length === 0) return;
    this.broadcastToWatchers(watchers, { type: "working_presence", channelId: source.channelId, record });
  }

  /** Clears an Agent's active working presence on idle, stop, or disconnect and notifies watchers. */
  clearAgent(instanceId: string, channelId: string, now = Date.now()): void {
    const key = workingPresenceActorKey({ kind: "agent", id: instanceId });
    const channelRecords = this.workingPresence.get(channelId);
    const existing = channelRecords?.get(key);
    if (!existing) return;
    channelRecords!.delete(key);
    if (channelRecords!.size === 0) this.workingPresence.delete(channelId);
    const watchers = this.watches.watchers(channelId, now);
    if (watchers.length === 0) return;
    const record: WorkingPresenceRecord = {
      actor: existing.record.actor,
      verb: "idle",
      since: now,
    };
    this.broadcastToWatchers(watchers, { type: "working_presence", channelId, record });
  }

  /** Clears an Agent across every Channel where this cell held presence for it (e.g. daemon stop). */
  clearAgentByInstanceId(instanceId: string, now = Date.now()): void {
    const key = workingPresenceActorKey({ kind: "agent", id: instanceId });
    for (const [channelId, channelRecords] of this.workingPresence) {
      if (channelRecords.has(key)) this.clearAgent(instanceId, channelId, now);
    }
  }

  /**
   * Records a Human's working cursor update (actor stamped from authenticated session, never trusted
   * from payload). Subject to `HUMAN_WORKING_PRESENCE_TTL_MS` soft expiry; `idle` clears immediately.
   */
  updateHumanPresence(
    source: { userId: string; userName?: string; channelId: string },
    input: WorkingPresenceInput,
    now = Date.now(),
  ): WorkingPresenceRecord {
    const actor = {
      kind: "user" as const,
      id: source.userId,
      ...(source.userName ? { name: source.userName } : {}),
    };
    const key = workingPresenceActorKey(actor);
    const previous = this.workingPresence.get(source.channelId)?.get(key)?.record;
    const active = isActiveWorkingPresenceVerb(input.verb);
    const record: WorkingPresenceRecord = {
      actor,
      verb: input.verb,
      since: resolveWorkingSince(previous, input.verb, input.since, now),
      ...(active && input.blockId ? { blockId: input.blockId } : {}),
      ...(active && input.object ? { object: input.object } : {}),
      ...(active && input.verb === "waiting" && input.waitingOn ? { waitingOn: input.waitingOn } : {}),
    };
    this.storeRecord(source.channelId, record, active ? now + HUMAN_WORKING_PRESENCE_TTL_MS : undefined);
    const watchers = this.watches.watchers(source.channelId, now);
    if (watchers.length > 0) {
      this.broadcastToWatchers(watchers, { type: "working_presence", channelId: source.channelId, record });
    }
    return record;
  }

  private storeRecord(channelId: string, record: WorkingPresenceRecord, expiresAt: number | undefined): void {
    const key = workingPresenceActorKey(record.actor);
    if (!isActiveWorkingPresenceVerb(record.verb)) {
      const existing = this.workingPresence.get(channelId);
      existing?.delete(key);
      if (existing && existing.size === 0) this.workingPresence.delete(channelId);
      return;
    }
    let channelRecords = this.workingPresence.get(channelId);
    if (!channelRecords) {
      if (this.workingPresence.size >= LIVE_WATCHED_CHANNELS) return;
      this.workingPresence.set(channelId, channelRecords = new Map());
    }
    if (!channelRecords.has(key) && channelRecords.size >= WORKING_PRESENCE_PER_CHANNEL) return;
    channelRecords.set(key, { record, ...(expiresAt !== undefined ? { expiresAt } : {}) });
  }

  private broadcastToWatchers(watchers: readonly string[], message: ChannelLiveOutputFrame): void {
    let encoded: string | undefined;
    for (const userId of watchers) {
      if (this.ports.remote?.holds(userId)) this.ports.remote.deliver(userId, encoded ??= JSON.stringify(message));
      else this.ports.deliverLocal(userId, [message]);
    }
  }

  private deliverToUser(userId: string, frames: readonly ChannelLiveOutputFrame[]): void {
    if (this.ports.remote?.holds(userId)) {
      for (const frame of frames) this.ports.remote.deliver(userId, JSON.stringify(frame));
    } else {
      this.ports.deliverLocal(userId, frames);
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
  const [append, toolName, toolDetail, toolDiff, workMessageId, anchorMessageId, replyMessageId, replyToMessageId, replyAbandoned, rawWorkingPresence] = [
    value.append, value.toolName, value.toolDetail, value.toolDiff, value.workMessageId, value.anchorMessageId,
    value.replyMessageId, value.replyToMessageId, value.replyAbandoned, value.workingPresence,
  ].map((field) => field ?? undefined);
  let workingPresence: WorkingPresenceInput | undefined;
  if (rawWorkingPresence !== undefined) {
    workingPresence = parseWorkingPresenceInput(rawWorkingPresence);
    if (!workingPresence) return undefined;
  }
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
    ...(workingPresence !== undefined ? { workingPresence } : {}),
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
