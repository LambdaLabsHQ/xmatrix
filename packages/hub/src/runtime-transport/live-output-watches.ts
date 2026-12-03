import {
  HUMAN_WORKING_PRESENCE_TTL_MS,
  isActiveWorkingPresenceVerb,
  isBoundedMultiLineDiff,
  isPlainRecord,
  LIVE_BLOCK_DRAFT_TTL_MS,
  liveBlockDraftKey,
  parseWorkingPresenceInput,
  workingPresenceActorKey,
  workingPresenceFromLiveFrame,
  workingPresenceFromRuntimeWaiting,
  type AgentRuntimeWaiting,
  type LiveBlockDraftInput,
  type LiveBlockDraftRecord,
  type WorkingPresenceInput,
  type WorkingPresenceRecord,
  type WorkingPresenceWaitingOn,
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
  type HumanLiveBlockDraftMessage,
  type HumanWorkingPresenceMessage,
} from "@xmatrix/protocol/connections/human";

/**
 * Live output and working-cursor presence: what Instances and people are doing
 * right now, shown to the people looking at the Channel. Its owner's cell holds
 * the sockets, active watches (mirrored to cell storage so hibernation keeps
 * them alive), and active working-presence records for late-joiner snapshots.
 * Frames themselves are never stored in PostgreSQL.
 */

/** One person's watch of one Channel, as the cell that authorized it names it. */
export interface ChannelLiveWatch {
  channelId: string;
  /** The Channel's Space when the read authorized the watch: a catalog change there ends it. */
  spaceId: string;
  userId: string;
}

/** Transient frames carried over the watched-Channel live delivery path. */
export type ChannelLiveOutputFrame =
  | HumanInstanceLiveMessage
  | HumanWorkingPresenceMessage
  | HumanLiveBlockDraftMessage;

/** The slice of Durable Object storage watches use to survive hibernation. */
export type LiveWatchStorage = Pick<DurableObjectStorage, "get" | "put" | "delete">;

/** People one Channel's frames are forwarded to; a watch past this is not held. */
export const LIVE_WATCHERS_PER_CHANNEL = 64;
/** Channels one cell holds watches for. */
const LIVE_WATCHED_CHANNELS = 256;
/** Maximum active working-presence entries retained per Channel in memory. */
const WORKING_PRESENCE_PER_CHANNEL = 128;
/** Maximum concurrent transient live block drafts retained per Channel in memory. */
const LIVE_BLOCK_DRAFTS_PER_CHANNEL = 64;
/** How long a same-cell watch may renew without re-reading PostgreSQL (a Space catalog change still ends it at once). */
export const SAME_CELL_WATCH_AUTH_MS = 5 * 60_000;
const LIVE_WATCHES_STORAGE_KEY = "live-output-watches";
const ID_MAX_CHARS = 200;
const CHANNEL_ID_MAX_CHARS = 180;
/** How often a cell says what it dropped. */
const DROP_REPORT_INTERVAL_MS = 60_000;

interface HeldWorkingPresence {
  record: WorkingPresenceRecord;
  /** Only set for Human (`actor.kind === "user"`) records; Agent records live until idle/stop/disconnect. */
  expiresAt?: number;
}

interface HeldLiveBlockDraft {
  record: LiveBlockDraftRecord;
  expiresAt: number;
}

interface HeldWatcher {
  expiresAt: number;
  /** When the authority last confirmed this person may read the Channel, for same-cell renewals. */
  authAt?: number;
  /** Every known Instance of the Channel lived in this cell when authorized. */
  localOnly?: boolean;
  /** Whether the authority confirmed Channel write capability when granting this watch. */
  canWrite?: boolean;
}

type StoredWatchEntry = [
  channelId: string,
  spaceId: string,
  watchers: Array<[userId: string, expiresAt: number, authAt?: number, localOnly?: 0 | 1, canWrite?: 0 | 1]>,
];

export interface ChannelLiveWatchGrantOptions {
  authAt?: number;
  localOnly?: boolean;
  canWrite?: boolean;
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
        const [userId, expiresAt, authAt, localOnly, canWrite] = raw;
        if (!boundedText(userId, ID_MAX_CHARS) || typeof expiresAt !== "number" || !Number.isFinite(expiresAt) || expiresAt <= now) continue;
        if (watchers.size >= LIVE_WATCHERS_PER_CHANNEL) break;
        watchers.set(userId, {
          expiresAt,
          ...(typeof authAt === "number" && Number.isFinite(authAt) ? { authAt } : {}),
          ...(localOnly === 1 ? { localOnly: true } : {}),
          ...(canWrite === 1 ? { canWrite: true } : canWrite === 0 ? { canWrite: false } : {}),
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
    const canWrite = options?.canWrite ?? previous?.canWrite;
    held.watchers.set(watch.userId, {
      expiresAt: now + CHANNEL_LIVE_WATCH_MS,
      ...(authAt !== undefined ? { authAt } : {}),
      ...(localOnly !== undefined ? { localOnly } : {}),
      ...(canWrite !== undefined ? { canWrite } : {}),
    });
    this.persist(now);
    return true;
  }

  /** Whether `userId` currently holds an unexpired watch on `channelId`. */
  has(channelId: string, userId: string, now: number): boolean {
    const watcher = this.channels.get(channelId)?.watchers.get(userId);
    return watcher !== undefined && watcher.expiresAt > now;
  }

  /** Whether `userId`'s current unexpired watch recorded Channel write capability (`canWrite === true`). */
  canWrite(channelId: string, userId: string, now: number): boolean {
    const watcher = this.channels.get(channelId)?.watchers.get(userId);
    return watcher !== undefined && watcher.expiresAt > now && watcher.canWrite === true;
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
          watcher.canWrite !== undefined
            ? [userId, watcher.expiresAt, watcher.authAt, watcher.localOnly ? 1 : 0, watcher.canWrite ? 1 : 0]
            : watcher.localOnly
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
  deliverLocal(userId: string, frames: readonly ChannelLiveOutputFrame[]): void;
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
  private readonly watches: ChannelLiveWatches;
  private readonly workingPresence = new Map<string, Map<string, HeldWorkingPresence>>();
  private readonly liveBlockDrafts = new Map<string, Map<string, HeldLiveBlockDraft>>();
  /**
   * Single-stream authoritative trace location per Agent Instance across Channels and Pages:
   * moving an Agent to a new container atomically evicts it from its old Channel so one
   * linear Agent stream never splits across two places at once.
   */
  private readonly agentTraceLocation = new Map<string, {
    containerKind: "channel" | "page";
    containerId: string;
    blockId?: string;
    actor: WorkingPresenceRecord["actor"];
  }>();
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
   * Channel are told at once, on a renewal too, and any active working-presence
   * records held here for the Channel are replayed immediately so late-joiners
   * see who is already working without waiting for the next delta.
   */
  grant(watch: ChannelLiveWatch, now = Date.now(), options?: ChannelLiveWatchGrantOptions): boolean {
    if (!this.watches.grant(watch, now, options)) return false;
    this.ports.want(watch.channelId, CHANNEL_LIVE_WATCH_MS);
    const snapshot = this.activeWorkingPresence(watch.channelId, now);
    const activeDrafts = this.activeLiveBlockDrafts(watch.channelId, now);
    if (snapshot.length > 0 || activeDrafts.length > 0) {
      const frames: ChannelLiveOutputFrame[] = [
        ...snapshot.map((record): HumanWorkingPresenceMessage => ({
          type: "working_presence",
          channelId: watch.channelId,
          record,
        })),
        ...activeDrafts.map((draft): HumanLiveBlockDraftMessage => ({
          type: "channel_live_block_draft",
          channelId: watch.channelId,
          draft,
        })),
      ];
      this.deliverToUser(watch.userId, frames);
    }
    return true;
  }

  /** Whether `userId` holds a current watch of `channelId`. */
  hasWatch(channelId: string, userId: string, now = Date.now()): boolean {
    return this.watches.has(channelId, userId, now);
  }

  /** Whether `userId` holds a current watch of `channelId` with verified Channel write capability. */
  canWrite(channelId: string, userId: string, now = Date.now()): boolean {
    return this.watches.canWrite(channelId, userId, now);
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
   * Current active transient live block drafts held in this cell for `channelId`.
   * Prunes drafts past `LIVE_BLOCK_DRAFT_TTL_MS`.
   */
  activeLiveBlockDrafts(channelId: string, now = Date.now()): LiveBlockDraftRecord[] {
    const channelDrafts = this.liveBlockDrafts.get(channelId);
    if (!channelDrafts) return [];
    const active: LiveBlockDraftRecord[] = [];
    for (const [key, held] of channelDrafts) {
      if (held.expiresAt <= now) {
        channelDrafts.delete(key);
        continue;
      }
      active.push(held.record);
    }
    if (channelDrafts.size === 0) this.liveBlockDrafts.delete(channelId);
    return active;
  }

  /** Committed block ids currently being actively edited by any Human in `channelId` (for Agent avoidance). */
  activeHumanEditingBlockIds(channelId: string, now = Date.now()): string[] {
    const ids = new Set<string>();
    for (const draft of this.activeLiveBlockDrafts(channelId, now)) {
      if (draft.active && draft.mode === "edit" && draft.blockId) ids.add(draft.blockId);
    }
    for (const record of this.activeWorkingPresence(channelId, now)) {
      if (record.actor.kind === "user" && record.verb === "editing" && record.blockId) ids.add(record.blockId);
    }
    return [...ids];
  }

  /**
   * One `live_output` frame of an authenticated Instance. `source` comes from
   * its session, never from the frame: a frame names no Instance, and one for
   * another Channel than its Run's is dropped. Updates this cell's active
   * working-presence state for late-joiner snapshots even before forwarding.
   */
  frame(source: { instanceId: string; channelId: string; actorName?: string; activeMessageId?: string }, value: unknown, now = Date.now()): void {
    const frame = parseLiveOutputFrame(value);
    if (!frame) return this.drop("invalid", now);
    if (frame.channelId !== source.channelId) return this.drop("wrongChannel", now);
    const key = workingPresenceActorKey({ kind: "agent", id: source.instanceId });
    const prevTrace = this.agentTraceLocation.get(key);
    const attentionAnchor = prevTrace &&
        prevTrace.containerKind === "channel" &&
        prevTrace.containerId === source.channelId
      ? prevTrace.blockId
      : undefined;
    const hasExplicitTarget = Boolean(
      frame.anchorMessageId || frame.replyMessageId || frame.editMessageId || frame.replyToMessageId,
    );
    const inferredAnchor = !hasExplicitTarget
      ? (attentionAnchor ?? source.activeMessageId)
      : undefined;
    const effectiveFrame = inferredAnchor ? { ...frame, anchorMessageId: inferredAnchor } : frame;
    const derived = workingPresenceFromLiveFrame({ ...effectiveFrame, instanceId: source.instanceId }, now, source.actorName);
    const previous = this.workingPresence.get(source.channelId)?.get(key)?.record;
    const record: WorkingPresenceRecord = {
      ...derived,
      since: resolveWorkingSince(previous, derived.verb, frame.workingPresence?.since, now),
    };
    const traceBlockId =
      record.blockId && frame.workMessageId && record.blockId === frame.workMessageId && attentionAnchor
        ? attentionAnchor
        : record.blockId;
    this.migrateAgentTrace(key, record.actor, "channel", source.channelId, traceBlockId, now);
    this.storeRecord(source.channelId, record, undefined);

    const watchers = this.watches.watchers(source.channelId, now);
    if (watchers.length === 0) return;
    const message: HumanInstanceLiveMessage = {
      type: "instance_live",
      ...effectiveFrame,
      instanceId: source.instanceId,
      ...(source.actorName ? { actorName: source.actorName } : {}),
    };
    this.broadcastToWatchers(watchers, message);
  }

  private agentActorOf(source: { instanceId: string; actorName?: string }): {
    actor: WorkingPresenceRecord["actor"];
    key: string;
  } {
    const actor: WorkingPresenceRecord["actor"] = {
      kind: "agent",
      id: source.instanceId,
      ...(source.actorName ? { name: source.actorName } : {}),
    };
    return { actor, key: workingPresenceActorKey(actor) };
  }

  /** Records an Agent's structured `waiting` state (never expires on Human TTL) and notifies watchers. */
  updateAgentWaiting(
    source: { instanceId: string; channelId: string; actorName?: string },
    waiting: AgentRuntimeWaiting,
    options?: { blockId?: string; waitingOn?: WorkingPresenceWaitingOn; object?: string },
    now = Date.now(),
  ): WorkingPresenceRecord {
    const { actor, key } = this.agentActorOf(source);
    const record = workingPresenceFromRuntimeWaiting(actor, waiting, options);
    this.migrateAgentTrace(key, actor, "channel", source.channelId, record.blockId, now);
    return this.publishRecord(source.channelId, record, undefined, now);
  }

  /**
   * System-level single-stream Agent trace update ("Trace = Attention") driven directly
   * by Hub read/write permission boundaries. Atomically evicts the Agent from any prior
   * Channel when moving to a new Channel or Page, and never downgrades an active
   * writer/editor/tool/waiting cursor on the same block to `"reading"`.
   */
  updateAgentAttention(
    source: {
      instanceId: string;
      containerKind?: "channel" | "page";
      containerId?: string;
      channelId?: string;
      actorName?: string;
    },
    input: {
      blockId: string;
      verb: "reading" | "editing" | "writing";
      source: "work_delivery" | "explicit_read" | "explicit_write";
      object?: string;
    },
    now = Date.now(),
    extraRecipients?: readonly string[],
  ): WorkingPresenceRecord | undefined {
    const containerKind = source.containerKind ?? "channel";
    const containerId = source.containerId ?? source.channelId ?? "";
    if (!containerId) return undefined;
    const { actor, key } = this.agentActorOf(source);
    const buildAttentionRecord = (since: number): WorkingPresenceRecord => ({
      actor,
      blockId: input.blockId,
      verb: input.verb,
      ...(input.object ? { object: input.object } : {}),
      since,
    });
    if (containerKind === "page") {
      // Single linear attention stream: entering a Page leaves any prior Channel cleanly.
      this.migrateAgentTrace(key, actor, "page", containerId, input.blockId, now);
      return buildAttentionRecord(now);
    }
    const previous = this.workingPresence.get(containerId)?.get(key)?.record;
    const prevBusy = previous !== undefined &&
      (previous.verb === "writing" || previous.verb === "editing" ||
        previous.verb === "tool" || previous.verb === "waiting");
    if (input.verb === "reading" && prevBusy && previous.blockId === input.blockId) {
      return undefined;
    }
    this.migrateAgentTrace(key, actor, "channel", containerId, input.blockId, now);
    const record = buildAttentionRecord(resolveWorkingSince(previous, input.verb, undefined, now));
    return this.publishRecord(
      containerId,
      record,
      undefined,
      now,
      extraRecipients,
    );
  }

  /** Returns the single authoritative trace location currently held for an Agent Instance. */
  agentTrace(instanceId: string): { containerKind: "channel" | "page"; containerId: string; blockId?: string } | undefined {
    const held = this.agentTraceLocation.get(workingPresenceActorKey({ kind: "agent", id: instanceId }));
    if (!held) return undefined;
    return {
      containerKind: held.containerKind,
      containerId: held.containerId,
      ...(held.blockId ? { blockId: held.blockId } : {}),
    };
  }

  /**
   * Transitions an Agent's presence on idle, stop, or disconnect.
   * When `preserveRestingTrace` is true (online Agent went idle after a turn), retains
   * its `lastAttendedBlockId` so the cursor rests quietly on the last block it read/wrote;
   * on disconnect/stop/eviction removes it completely.
   */
  clearAgent(
    instanceId: string,
    channelId: string,
    now = Date.now(),
    options?: { preserveRestingTrace?: boolean },
  ): void {
    const key = workingPresenceActorKey({ kind: "agent", id: instanceId });
    const channelRecords = this.workingPresence.get(channelId);
    const existing = channelRecords?.get(key);
    const trace = this.agentTraceLocation.get(key);
    const lastBlockId = existing?.record.blockId ??
      (trace?.containerKind === "channel" && trace.containerId === channelId ? trace.blockId : undefined);
    const actor = existing?.record.actor ?? trace?.actor;
    if (!actor) return;
    if (options?.preserveRestingTrace && lastBlockId) {
      const restingRecord: WorkingPresenceRecord = {
        actor,
        blockId: lastBlockId,
        verb: "idle",
        since: now,
      };
      this.storeRecord(channelId, restingRecord, undefined);
      const watchers = this.watches.watchers(channelId, now);
      if (watchers.length > 0) {
        this.broadcastToWatchers(watchers, { type: "working_presence", channelId, record: restingRecord });
      }
      return;
    }
    channelRecords?.delete(key);
    if (channelRecords && channelRecords.size === 0) this.workingPresence.delete(channelId);
    if (trace?.containerKind === "channel" && trace.containerId === channelId) {
      this.agentTraceLocation.delete(key);
    }
    const watchers = this.watches.watchers(channelId, now);
    if (watchers.length === 0) return;
    const record: WorkingPresenceRecord = {
      actor,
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
    extraRecipients?: readonly string[],
  ): WorkingPresenceRecord {
    const actor = humanActor(source);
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
    return this.publishRecord(
      source.channelId,
      record,
      active ? now + HUMAN_WORKING_PRESENCE_TTL_MS : undefined,
      now,
      extraRecipients,
    );
  }

  /**
   * Records and fans out a Human's transient real-time block draft (`edit` or `insert`).
   * Hub stamps `actor` from the authenticated session, enforces soft TTL expiry,
   * syncs `working_presence` (`verb: "editing", blockId`) for Agent avoidance,
   * writes nothing to PostgreSQL, and never wakes Agents.
   */
  updateHumanLiveBlockDraft(
    source: { userId: string; userName?: string; channelId: string },
    input: LiveBlockDraftInput,
    now = Date.now(),
    extraRecipients?: readonly string[],
  ): LiveBlockDraftRecord {
    const actor = humanActor(source);
    const key = liveBlockDraftKey(source.userId, input.draftId);
    const existingChannelDrafts = this.liveBlockDrafts.get(source.channelId);
    const previous = existingChannelDrafts?.get(key)?.record;
    const createdAt = previous?.createdAt ?? previous?.updatedAt ?? now;
    const expiresAt = input.active ? now + LIVE_BLOCK_DRAFT_TTL_MS : undefined;
    const record: LiveBlockDraftRecord = {
      ...input,
      actor,
      createdAt,
      updatedAt: now,
      ...(expiresAt !== undefined ? { expiresAt } : {}),
    };
    if (!input.active) {
      existingChannelDrafts?.delete(key);
      if (existingChannelDrafts && existingChannelDrafts.size === 0) {
        this.liveBlockDrafts.delete(source.channelId);
      }
    } else {
      let channelDrafts = existingChannelDrafts;
      if (!channelDrafts) {
        if (this.liveBlockDrafts.size < LIVE_WATCHED_CHANNELS) {
          this.liveBlockDrafts.set(source.channelId, channelDrafts = new Map());
        }
      }
      if (channelDrafts) {
        if (!channelDrafts.has(key) && channelDrafts.size >= LIVE_BLOCK_DRAFTS_PER_CHANNEL) {
          this.activeLiveBlockDrafts(source.channelId, now);
          channelDrafts = this.liveBlockDrafts.get(source.channelId);
          if (!channelDrafts) this.liveBlockDrafts.set(source.channelId, channelDrafts = new Map());
        }
        if (channelDrafts.has(key) || channelDrafts.size < LIVE_BLOCK_DRAFTS_PER_CHANNEL) {
          channelDrafts.set(key, { record, expiresAt: expiresAt! });
        }
      }
    }
    const recipients = this.mergeRecipients(this.watches.watchers(source.channelId, now), extraRecipients);
    if (recipients.length > 0) {
      this.broadcastToWatchers(recipients, {
        type: "channel_live_block_draft",
        channelId: source.channelId,
        draft: record,
      });
    }
    // Mirror active editing block into working_presence so both viewers and Agents know
    // which block a Human is actively typing in; clear back to idle when their edit ends.
    if (input.active && input.mode === "edit" && input.blockId) {
      this.updateHumanPresence(source, { verb: "editing", blockId: input.blockId }, now, extraRecipients);
    } else if (!input.active) {
      const releasedBlockId = input.blockId ?? previous?.blockId;
      this.maybeReleaseEditingPresence(source, releasedBlockId, now, extraRecipients);
    }
    return record;
  }

  /** Clears every active draft held by `userId` (e.g. on socket disconnect) and notifies watchers. */
  clearHumanLiveBlockDrafts(
    userId: string,
    now = Date.now(),
    extraRecipientsForChannel?: (channelId: string) => readonly string[] | undefined,
  ): void {
    const prefix = `user:${userId}:`;
    for (const [channelId, channelDrafts] of this.liveBlockDrafts.entries()) {
      const cleared: LiveBlockDraftRecord[] = [];
      for (const [key, held] of channelDrafts.entries()) {
        if (!key.startsWith(prefix)) continue;
        channelDrafts.delete(key);
        cleared.push(held.record);
      }
      if (channelDrafts.size === 0) this.liveBlockDrafts.delete(channelId);
      if (cleared.length === 0) continue;
      const extra = extraRecipientsForChannel?.(channelId);
      const recipients = this.mergeRecipients(this.watches.watchers(channelId, now), extra);
      for (const prior of cleared) {
        if (recipients.length > 0) {
          const { expiresAt: _expired, ...rest } = prior;
          this.broadcastToWatchers(recipients, {
            type: "channel_live_block_draft",
            channelId,
            draft: { ...rest, active: false, updatedAt: now },
          });
        }
        this.maybeReleaseEditingPresence(
          { userId, ...(prior.actor.name ? { userName: prior.actor.name } : {}), channelId },
          prior.blockId,
          now,
          extra,
        );
      }
    }
  }

  /** Clears a Human's matching held draft once its canonical HTTP commit (`POST`/`PATCH`) lands. */
  clearHumanLiveBlockDraftForCommit(
    channelId: string,
    userId: string,
    target: { mode: "edit"; blockId: string } | { mode: "insert"; afterBlockId?: string; underBlockId?: string },
    now = Date.now(),
    extraRecipients?: readonly string[],
  ): void {
    const channelDrafts = this.liveBlockDrafts.get(channelId);
    if (!channelDrafts) return;
    const prefix = `user:${userId}:`;
    const matched: LiveBlockDraftRecord[] = [];
    for (const [key, held] of channelDrafts.entries()) {
      if (!key.startsWith(prefix)) continue;
      const draft = held.record;
      const matches = target.mode === "edit"
        ? draft.mode === "edit" && draft.blockId === target.blockId
        : draft.mode === "insert" &&
          (draft.afterBlockId ?? undefined) === (target.afterBlockId ?? undefined) &&
          (draft.underBlockId ?? undefined) === (target.underBlockId ?? undefined);
      if (!matches) continue;
      channelDrafts.delete(key);
      matched.push(draft);
    }
    if (channelDrafts.size === 0) this.liveBlockDrafts.delete(channelId);
    if (matched.length === 0) return;
    const recipients = this.mergeRecipients(this.watches.watchers(channelId, now), extraRecipients);
    for (const prior of matched) {
      if (recipients.length > 0) {
        const { expiresAt: _expired, ...rest } = prior;
        this.broadcastToWatchers(recipients, {
          type: "channel_live_block_draft",
          channelId,
          draft: { ...rest, active: false, updatedAt: now },
        });
      }
      this.maybeReleaseEditingPresence(
        { userId, ...(prior.actor.name ? { userName: prior.actor.name } : {}), channelId },
        prior.blockId,
        now,
        extraRecipients,
      );
    }
  }

  private maybeReleaseEditingPresence(
    source: { userId: string; userName?: string; channelId: string },
    blockId: string | undefined,
    now: number,
    extraRecipients?: readonly string[],
  ): void {
    if (!blockId) return;
    const key = workingPresenceActorKey({ kind: "user", id: source.userId });
    const current = this.workingPresence.get(source.channelId)?.get(key)?.record;
    if (!current || current.verb !== "editing" || current.blockId !== blockId) return;
    const stillEditingSameBlock = this.activeLiveBlockDrafts(source.channelId, now).some(
      (draft) => draft.actor.id === source.userId && draft.mode === "edit" && draft.blockId === blockId,
    );
    if (!stillEditingSameBlock) {
      this.updateHumanPresence(source, { verb: "idle" }, now, extraRecipients);
    }
  }

  private migrateAgentTrace(
    key: string,
    actor: WorkingPresenceRecord["actor"],
    nextKind: "channel" | "page",
    nextContainerId: string,
    nextBlockId: string | undefined,
    now: number,
  ): void {
    const previous = this.agentTraceLocation.get(key);
    if (previous && previous.containerKind === "channel" &&
        (nextKind !== "channel" || previous.containerId !== nextContainerId)) {
      this.clearAgent(actor.id, previous.containerId, now, { preserveRestingTrace: false });
    }
    const keptBlockId = nextBlockId ?? (previous?.containerKind === nextKind && previous.containerId === nextContainerId
      ? previous.blockId
      : undefined);
    this.agentTraceLocation.set(key, {
      containerKind: nextKind,
      containerId: nextContainerId,
      ...(keptBlockId ? { blockId: keptBlockId } : {}),
      actor,
    });
  }

  private mergeRecipients(watchers: readonly string[], extra?: readonly string[]): string[] {
    if (!extra || extra.length === 0) return [...watchers];
    return [...new Set([...watchers, ...extra])];
  }

  private publishRecord(
    channelId: string,
    record: WorkingPresenceRecord,
    expiresAt: number | undefined,
    now: number,
    extraRecipients?: readonly string[],
  ): WorkingPresenceRecord {
    this.storeRecord(channelId, record, expiresAt);
    const recipients = this.mergeRecipients(this.watches.watchers(channelId, now), extraRecipients);
    if (recipients.length > 0) {
      this.broadcastToWatchers(recipients, { type: "working_presence", channelId, record });
    }
    return record;
  }

  private storeRecord(channelId: string, record: WorkingPresenceRecord, expiresAt: number | undefined): void {
    const key = workingPresenceActorKey(record.actor);
    const keepRestingAgent = !isActiveWorkingPresenceVerb(record.verb) &&
      record.actor.kind === "agent" && Boolean(record.blockId);
    if (!isActiveWorkingPresenceVerb(record.verb) && !keepRestingAgent) {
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
  const [
    append, toolName, toolDetail, toolDiff, workMessageId, anchorMessageId,
    replyMessageId, replyToMessageId, replyAfterMessageId, replyUnderMessageId,
    editMessageId, editMode, replyAbandoned, rawWorkingPresence,
  ] = [
    value.append, value.toolName, value.toolDetail, value.toolDiff, value.workMessageId, value.anchorMessageId,
    value.replyMessageId, value.replyToMessageId, value.replyAfterMessageId, value.replyUnderMessageId,
    value.editMessageId, value.editMode, value.replyAbandoned, value.workingPresence,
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
      ![
        toolName, workMessageId, anchorMessageId, replyMessageId, replyToMessageId,
        replyAfterMessageId, replyUnderMessageId, editMessageId,
      ].every((text) => text === undefined || boundedText(text, ID_MAX_CHARS)) ||
      (replyAfterMessageId !== undefined && replyUnderMessageId !== undefined) ||
      !(editMode === undefined || (editMessageId !== undefined && (editMode === "replace" || editMode === "append"))) ||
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
    ...(replyAfterMessageId !== undefined ? { replyAfterMessageId: replyAfterMessageId as string } : {}),
    ...(replyUnderMessageId !== undefined ? { replyUnderMessageId: replyUnderMessageId as string } : {}),
    ...(editMessageId !== undefined ? { editMessageId: editMessageId as string } : {}),
    ...(editMode !== undefined ? { editMode: editMode as "replace" | "append" } : {}),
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

function humanActor(source: { userId: string; userName?: string }) {
  return {
    kind: "user" as const,
    id: source.userId,
    ...(source.userName ? { name: source.userName } : {}),
  };
}
