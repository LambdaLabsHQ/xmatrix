import {
  attentionLiveFrameTargetMode,
  attentionResolvePhaseSince,
  blockStreamMergeAction,
  liveDraftIsExpired,
} from "@xmatrix/core-mbt";
import {
  createAgentAttentionStream,
  HUMAN_WORKING_PRESENCE_TTL_MS,
  isActiveWorkingPresenceVerb,
  isBoundedMultiLineDiff,
  isPlainRecord,
  LIVE_BLOCK_DRAFT_TTL_MS,
  liveBlockDraftKey,
  locusToWorkingPresenceRecord,
  parseWorkingPresenceInput,
  parseWorkingPresenceRecord,
  workingPresenceActorKey,
  workingPresenceFromLiveFrame,
  workingPresenceFromRuntimeWaiting,
  type AgentAttentionInput,
  type AgentAttentionStreamHandle,
  type AgentRuntimeWaiting,
  type AttentionLocus,
  type HumanChannelBlockStateMessage,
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
  | HumanLiveBlockDraftMessage
  | HumanChannelBlockStateMessage;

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
const LIVE_AGENT_ATTENTION_STORAGE_KEY = "live-agent-attention";
const MAX_STORED_AGENT_ATTENTION = 128;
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
  /** Skip default delivery when the caller directly writes `snapshotFrames` to a specific socket. */
  skipDeliver?: boolean;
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
    const storage = this.storage;
    const task = Promise.resolve()
      .then(async () => {
        if (entries.length > 0) await storage.put(LIVE_WATCHES_STORAGE_KEY, entries);
        else await storage.delete(LIVE_WATCHES_STORAGE_KEY);
      })
      .catch((error: unknown) => {
        console.warn("Live output watches could not be persisted", {
          errorCode: error instanceof Error ? error.name : "unknown",
        });
      });
    try {
      this.keepAlive?.(task);
    } catch {
      // Inactive Durable Object contexts reject waitUntil during teardown.
    }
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
    /** Sends an urgent snapshot batch (e.g. initial cursor replay on watch grant) without batching delay. */
    deliverImmediate?(userId: string, encodedFrames: readonly string[]): void;
  };
}

/** Resolves per-phase start time via the Z3-proved attention clock law. */
function resolveWorkingSince(
  previous: WorkingPresenceRecord | undefined,
  nextVerb: string,
  nextObject: string | undefined,
  explicitSince: number | undefined,
  now: number,
): number {
  return attentionResolvePhaseSince({
    hasPrev: previous !== undefined,
    sameContainer: previous !== undefined,
    prevVerb: previous?.verb ?? "idle",
    nextVerb,
    sameObject: previous !== undefined && previous.object === nextObject,
    prevSince: previous?.since ?? 0,
    ...(explicitSince !== undefined ? { explicitSince } : {}),
    at: now,
  });
}

/** One cell's live output: watches, per-Instance attention streams, Human presence, and forwarded frames. */
/** Channel block & character offset where an Agent Instance last focused in a Flow. */
export interface AgentChannelAnchor {
  readonly channelId: string;
  readonly blockId: string;
  readonly charOffset?: number;
  readonly charEnd?: number;
}

export class ChannelLiveOutput {
  private readonly watches: ChannelLiveWatches;
  private readonly humanWorkingPresence = new Map<string, Map<string, HeldWorkingPresence>>();
  private readonly liveBlockDrafts = new Map<string, Map<string, HeldLiveBlockDraft>>();
  /** Active streaming `channel_block_state` snapshots per Channel for 0ms focus/refresh replay. */
  private readonly activeBlockStates = new Map<string, Map<string, HumanChannelBlockStateMessage>>();
  /**
   * Independent functional attention stream per live Agent Instance (`scan |> dedup |> pairwise |> diffContainer`).
   * Zero global singleton, zero dual-table sync: cross-container eviction and resting trace flow from one pipe.
   */
  private readonly agentStreams = new Map<string, AgentAttentionStreamHandle>();
  /** Host Flow channel each live Agent Instance belongs to, so live Page cursors project into Flow Memory windows. */
  private readonly agentHostChannels = new Map<string, string>();
  /** Last attended Channel block & char offset per Agent so Page visits return cleanly to the host Channel on rest/resume. */
  private readonly agentLastChannelAnchor = new Map<string, AgentChannelAnchor>();
  private hydrating = false;
  private scopedExtraRecipients: readonly string[] | undefined;
  private scopedEmittedCount = 0;
  private scopedPushAt = 0;
  private dropped = { wrongChannel: 0, invalid: 0 };
  private dropsReportedAt = 0;

  constructor(private readonly ports: ChannelLiveOutputPorts) {
    this.watches = new ChannelLiveWatches(ports.storage, ports.keepAlive);
  }

  async hydrate(now = Date.now(), liveInstanceIds?: ReadonlySet<string>): Promise<void> {
    await Promise.all([
      this.watches.hydrate(now),
      this.hydrateAgentAttention(liveInstanceIds),
    ]);
  }

  /**
   * Authoritative snapshot frames (`working_presence` + `channel_live_block_draft`) currently
   * held in this cell for `channelId`, ready for immediate 0ms replay on focus or watch grant.
   */
  snapshotFrames(channelId: string, now = Date.now()): ChannelLiveOutputFrame[] {
    const snapshot = this.activeWorkingPresence(channelId, now);
    const activeDrafts = this.activeLiveBlockDrafts(channelId, now);
    const activeBlocks = this.activeBlockStates.get(channelId);
    const blockSnapshots = activeBlocks ? [...activeBlocks.values()] : [];
    if (snapshot.length === 0 && activeDrafts.length === 0 && blockSnapshots.length === 0) return [];
    return [
      ...snapshot.map((record): HumanWorkingPresenceMessage => ({
        type: "working_presence",
        channelId,
        record,
      })),
      ...activeDrafts.map((draft): HumanLiveBlockDraftMessage => ({
        type: "channel_live_block_draft",
        channelId,
        draft,
      })),
      ...blockSnapshots,
    ];
  }

  /** Stop offering a writer's snapshot to new watchers without changing any reader's document. */
  forgetBlockState(channelId: string, blockId: string): void {
    const blocks = this.activeBlockStates.get(channelId);
    if (blocks?.delete(blockId) && blocks.size === 0) this.activeBlockStates.delete(channelId);
  }

  /**
   * Publishes a monotonic `channel_block_state` frame emitted by the single-writer
   * `ChannelBlockSession` DO: updates the in-memory late-joiner snapshot via the
   * Z3-proved semilattice rule and fans out to watching Humans.
   */
  publishBlockState(
    frame: HumanChannelBlockStateMessage,
    now = Date.now(),
    extraRecipients?: readonly string[],
  ): void {
    const channelBlocks = this.activeBlockStates.get(frame.channelId);
    const existingBefore = channelBlocks?.get(frame.blockId);
    const hadVisibleText = Boolean(existingBefore?.body && existingBefore.body.trim().length > 0);
    let hasVisibleText = false;
    if (frame.status !== "streaming") {
      this.forgetBlockState(frame.channelId, frame.blockId);
    } else {
      let target = channelBlocks;
      if (!target) {
        if (this.activeBlockStates.size < LIVE_WATCHED_CHANNELS) {
          this.activeBlockStates.set(frame.channelId, target = new Map());
        }
      }
      if (target) {
        const existing = target.get(frame.blockId);
        const incomingIsDelta = typeof frame.append === "string" && typeof frame.body !== "string";
        const action = blockStreamMergeAction({
          hasLocal: existing !== undefined,
          localEntity: existing?.entityVersion ?? 0,
          localLive: existing?.liveRev ?? 0,
          incomingEntity: frame.entityVersion,
          incomingLive: frame.liveRev,
          incomingIsDelta,
          incomingBaseLive: frame.baseLiveRev ?? 0,
        });
        if (action === "apply_full") {
          if (target.has(frame.blockId) || target.size < LIVE_BLOCK_DRAFTS_PER_CHANNEL) {
            const snapshotFrame: HumanChannelBlockStateMessage = {
              type: "channel_block_state",
              channelId: frame.channelId,
              blockId: frame.blockId,
              entityVersion: frame.entityVersion,
              liveRev: frame.liveRev,
              status: "streaming",
              body: frame.body ?? "",
              ...(frame.from ? { from: frame.from } : existing?.from ? { from: existing.from } : {}),
              ...(frame.placement ? { placement: frame.placement } : existing?.placement ? { placement: existing.placement } : {}),
              ...(frame.since !== undefined ? { since: frame.since } : existing?.since !== undefined ? { since: existing.since } : {}),
            };
            target.set(frame.blockId, snapshotFrame);
            hasVisibleText = snapshotFrame.body!.trim().length > 0;
          }
        } else if (action === "apply_delta" && existing) {
          const nextBody = `${existing.body ?? ""}${frame.append ?? ""}`;
          target.set(frame.blockId, {
            ...existing,
            entityVersion: frame.entityVersion,
            liveRev: frame.liveRev,
            body: nextBody,
          });
          hasVisibleText = nextBody.trim().length > 0;
        }
      } else {
        const raw = typeof frame.body === "string" ? frame.body : (frame.append ?? "");
        hasVisibleText = raw.trim().length > 0;
      }
    }
    const recipients = this.mergeRecipients(this.watches.watchers(frame.channelId, now), extraRecipients);
    if (recipients.length > 0) {
      // Flush immediately across cells on the first non-empty visible text of a block
      // (avoiding wasting the fast path on an empty open shell) and on terminal transitions
      // (persisted/abandoned), while keeping steady-state deltas coalesced.
      const firstVisibleText = frame.status === "streaming" && !hadVisibleText && hasVisibleText;
      const immediate = frame.status !== "streaming" || firstVisibleText;
      this.broadcastToWatchers(recipients, frame, immediate);
    }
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
    if (!options?.skipDeliver) {
      const frames = this.snapshotFrames(watch.channelId, now);
      if (frames.length > 0) this.deliverToUser(watch.userId, frames);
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
   * Prunes expired Human records (`HUMAN_WORKING_PRESENCE_TTL_MS`); derives Agent records
   * directly from each live Instance's single attention stream.
   */
  activeWorkingPresence(channelId: string, now = Date.now()): WorkingPresenceRecord[] {
    const active: WorkingPresenceRecord[] = [];
    for (const stream of this.agentStreams.values()) {
      const locus = stream.current();
      if (!locus) continue;
      if (locus.container.kind === "channel" && locus.container.id === channelId) {
        active.push(locusToWorkingPresenceRecord(locus));
      } else if (
        locus.container.kind === "page"
        && locus.verb !== "idle"
        && this.agentHostChannels.get(locus.actor.id) === channelId
      ) {
        active.push({ ...locusToWorkingPresenceRecord(locus), targetPageId: locus.container.id });
      }
    }
    const humanRecords = this.humanWorkingPresence.get(channelId);
    if (humanRecords) {
      for (const [key, held] of humanRecords) {
        if (held.expiresAt !== undefined && held.expiresAt <= now) {
          humanRecords.delete(key);
          continue;
        }
        active.push(held.record);
      }
      if (humanRecords.size === 0) this.humanWorkingPresence.delete(channelId);
    }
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
      if (liveDraftIsExpired(now, held.record.updatedAt, held.expiresAt, LIVE_BLOCK_DRAFT_TTL_MS)) {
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
   * One `live_output` frame of an authenticated Instance. Feeds the Instance's
   * single attention stream (emitting deduplicated authoritative `working_presence`
   * frames on locus/verb changes) and forwards content/telemetry as `instance_live`.
   */
  frame(
    source: {
      instanceId: string;
      channelId: string;
      actorName?: string;
      activeMessageId?: string;
      /** Keep an active `verb: "waiting"` cursor when a turn-end `live_output` idle frame races with background waiting. */
      preserveWaiting?: boolean;
    },
    value: unknown,
    now = Date.now(),
  ): void {
    const frame = parseLiveOutputFrame(value);
    if (!frame) return this.drop("invalid", now);
    if (frame.channelId !== source.channelId) return this.drop("wrongChannel", now);
    const prevLocus = this.agentStreams.get(source.instanceId)?.current();
    const lastAnchor = this.agentLastChannelAnchor.get(source.instanceId);
    const lastChannelAnchor = lastAnchor && lastAnchor.channelId === source.channelId ? lastAnchor : undefined;
    const prevSameChannel = prevLocus != null
      && prevLocus.container.kind === "channel"
      && prevLocus.container.id === source.channelId;
    const attentionAnchor = prevSameChannel
      ? prevLocus!.blockId
      : lastChannelAnchor?.blockId;
    const structuralTarget =
      frame.editMessageId
      ?? (frame.state === "writing" && frame.replyMessageId ? frame.replyMessageId : undefined)
      ?? frame.anchorMessageId
      ?? frame.replyMessageId;
    const wpBlockId = frame.workingPresence?.blockId;
    const targetMode = attentionLiveFrameTargetMode({
      hasStructuralTarget: Boolean(structuralTarget),
      hasWorkingPresenceBlock: Boolean(wpBlockId),
      hasAttentionAnchor: Boolean(attentionAnchor),
      wpMatchesWorkBlock: Boolean(wpBlockId && frame.workMessageId && wpBlockId === frame.workMessageId),
      wpMatchesActiveTrigger: Boolean(wpBlockId && source.activeMessageId && wpBlockId === source.activeMessageId),
      isWritingFrame: frame.state === "writing",
    });
    const explicitTarget = targetMode === "use_explicit"
      ? (structuralTarget ?? wpBlockId)
      : undefined;
    const sanitizedFrame = targetMode === "keep_attention_anchor" && frame.workingPresence
      ? {
          ...frame,
          workingPresence: {
            ...frame.workingPresence,
            blockId: attentionAnchor,
          },
        }
      : frame;
    const hasExplicitTarget = Boolean(explicitTarget || sanitizedFrame.replyToMessageId);
    const inferredAnchor = !hasExplicitTarget
      ? (attentionAnchor ?? source.activeMessageId)
      : undefined;
    const effectiveFrame = inferredAnchor ? { ...sanitizedFrame, anchorMessageId: inferredAnchor } : sanitizedFrame;
    const derived = workingPresenceFromLiveFrame({ ...effectiveFrame, instanceId: source.instanceId }, now, source.actorName);
    const fallbackBlockId = frame.workMessageId ?? frame.replyToMessageId ?? lastChannelAnchor?.blockId ?? source.activeMessageId;
    const restoredAnchorOffsets = !prevSameChannel && !explicitTarget && lastChannelAnchor && derived.charOffset === undefined
      ? {
          ...(lastChannelAnchor.charOffset !== undefined ? { charOffset: lastChannelAnchor.charOffset } : {}),
          ...(lastChannelAnchor.charEnd !== undefined ? { charEnd: lastChannelAnchor.charEnd } : {}),
        }
      : undefined;
    // Never trust legacy `workingPresence.since` (older CLIs populated it with whole-turn
    // stretch start). Only accept explicit `frame.phaseSince` when entering active work from
    // idle/reading/unwatched state; once Hub witnesses an active phase, Hub's clock owns transitions.
    const explicitPhaseSince = frame.phaseSince !== undefined
      && (!prevSameChannel || prevLocus!.verb === "idle" || prevLocus!.verb === "reading")
      ? frame.phaseSince
      : undefined;
    const keepWaiting = Boolean(
      source.preserveWaiting
      && derived.verb === "idle"
      && prevSameChannel
      && prevLocus?.verb === "waiting",
    );
    this.agentHostChannels.set(source.instanceId, source.channelId);
    const current = keepWaiting
      ? prevLocus!
      : this.pushAgentAttention(
        source.instanceId,
        {
          kind: "focus",
          actor: derived.actor,
          container: { kind: "channel", id: source.channelId },
          ...(explicitTarget ? { blockId: explicitTarget } : {}),
          ...(fallbackBlockId ? { fallbackBlockId } : {}),
          ...(derived.charOffset !== undefined
            ? { charOffset: derived.charOffset }
            : restoredAnchorOffsets?.charOffset !== undefined
              ? { charOffset: restoredAnchorOffsets.charOffset }
              : {}),
          ...(derived.charEnd !== undefined
            ? { charEnd: derived.charEnd }
            : restoredAnchorOffsets?.charEnd !== undefined
              ? { charEnd: restoredAnchorOffsets.charEnd }
              : {}),
          verb: derived.verb,
          ...(derived.object ? { object: derived.object } : {}),
          ...(derived.waitingOn ? { waitingOn: derived.waitingOn } : {}),
          ...(explicitPhaseSince !== undefined ? { explicitSince: explicitPhaseSince } : {}),
          at: now,
        },
      ).current;

    const watchers = this.watches.watchers(source.channelId, now);
    if (watchers.length === 0) return;
    const authoritativePhaseSince = current && isActiveWorkingPresenceVerb(current.verb) ? current.since : undefined;
    const message: HumanInstanceLiveMessage = {
      type: "instance_live",
      ...effectiveFrame,
      instanceId: source.instanceId,
      ...(source.actorName ? { actorName: source.actorName } : {}),
      ...(authoritativePhaseSince !== undefined ? { phaseSince: authoritativePhaseSince } : {}),
    };
    this.broadcastToWatchers(watchers, message);
  }

  private agentActorOf(source: { instanceId: string; actorName?: string }): WorkingPresenceRecord["actor"] {
    return {
      kind: "agent",
      id: source.instanceId,
      ...(source.actorName ? { name: source.actorName } : {}),
    };
  }

  private pushAgentAttention(
    instanceId: string,
    input: AgentAttentionInput,
    extraRecipients?: readonly string[],
  ): { readonly emitted: boolean; readonly current: ReturnType<AgentAttentionStreamHandle["current"]> } {
    let stream = this.agentStreams.get(instanceId);
    if (!stream) {
      if (input.kind === "leave") return { emitted: false, current: null };
      stream = createAgentAttentionStream((event) => {
        this.scopedEmittedCount += 1;
        if (this.hydrating) return;
        if (event.container.kind === "channel") {
          const recipients = this.mergeRecipients(
            this.watches.watchers(event.container.id, this.scopedPushAt || Date.now()),
            this.scopedExtraRecipients,
          );
          if (recipients.length > 0) {
            this.broadcastToWatchers(recipients, {
              type: "working_presence",
              channelId: event.container.id,
              record: event.record,
            });
          }
          return;
        }
        const hostChannelId = this.agentHostChannels.get(instanceId);
        if (!hostChannelId) return;
        const latest = stream!.current();
        if (event.record.verb === "idle" && latest !== null) return;
        const recipients = this.mergeRecipients(
          this.watches.watchers(hostChannelId, this.scopedPushAt || Date.now()),
          this.scopedExtraRecipients,
        );
        if (recipients.length > 0) {
          this.broadcastToWatchers(recipients, {
            type: "working_presence",
            channelId: hostChannelId,
            record: event.record.verb === "idle"
              ? event.record
              : { ...event.record, targetPageId: event.container.id },
          });
        }
      });
      this.agentStreams.set(instanceId, stream);
    }
    const prevExtra = this.scopedExtraRecipients;
    const prevCount = this.scopedEmittedCount;
    const prevAt = this.scopedPushAt;
    this.scopedExtraRecipients = extraRecipients;
    this.scopedEmittedCount = 0;
    this.scopedPushAt = input.at;
    let emitted = false;
    try {
      stream.push(input);
      emitted = this.scopedEmittedCount > 0;
    } finally {
      this.scopedExtraRecipients = prevExtra;
      this.scopedEmittedCount = prevCount;
      this.scopedPushAt = prevAt;
    }
    const current = stream.current();
    if (current === null) {
      this.agentStreams.delete(instanceId);
      this.agentHostChannels.delete(instanceId);
      this.agentLastChannelAnchor.delete(instanceId);
    } else if (current.container.kind === "channel" && current.blockId) {
      this.agentLastChannelAnchor.set(instanceId, {
        channelId: current.container.id,
        blockId: current.blockId,
        ...(current.charOffset !== undefined ? { charOffset: current.charOffset } : {}),
        ...(current.charEnd !== undefined ? { charEnd: current.charEnd } : {}),
      });
    }
    if (emitted && !this.hydrating) this.persistAgentAttention();
    return { emitted, current };
  }

  private async hydrateAgentAttention(liveInstanceIds?: ReadonlySet<string>): Promise<void> {
    const storage = this.ports.storage;
    if (!storage || typeof storage.get !== "function") return;
    let stored: unknown;
    try {
      stored = await storage.get(LIVE_AGENT_ATTENTION_STORAGE_KEY);
    } catch (error: unknown) {
      console.warn("Live agent attention could not be restored from storage", {
        errorCode: error instanceof Error ? error.name : "unknown",
      });
      return;
    }
    if (!Array.isArray(stored)) return;
    let pruned = false;
    let restored = 0;
    this.hydrating = true;
    try {
      for (const entry of stored) {
        if (restored >= MAX_STORED_AGENT_ATTENTION) {
          pruned = true;
          break;
        }
        if (!isPlainRecord(entry) || !isPlainRecord(entry.container)) {
          pruned = true;
          continue;
        }
        const kind = entry.container.kind;
        const containerId = entry.container.id;
        if ((kind !== "channel" && kind !== "page") || !boundedText(containerId, CHANNEL_ID_MAX_CHARS)) {
          pruned = true;
          continue;
        }
        const record = parseWorkingPresenceRecord(entry);
        if (!record || record.actor.kind !== "agent") {
          pruned = true;
          continue;
        }
        if (liveInstanceIds && !liveInstanceIds.has(record.actor.id)) {
          pruned = true;
          continue;
        }
        const container = { kind, id: containerId } as const;
        if (record.verb === "idle") {
          if (!record.blockId) {
            pruned = true;
            continue;
          }
          if (container.kind === "channel") {
            this.agentHostChannels.set(record.actor.id, container.id);
          }
          this.pushAgentAttention(record.actor.id, {
            kind: "rest",
            actor: record.actor,
            container,
            blockId: record.blockId,
            ...(record.charOffset !== undefined ? { charOffset: record.charOffset } : {}),
            ...(record.charEnd !== undefined ? { charEnd: record.charEnd } : {}),
            at: record.since,
          });
        } else {
          if (container.kind === "channel") {
            this.agentHostChannels.set(record.actor.id, container.id);
          }
          this.pushAgentAttention(record.actor.id, {
            kind: "focus",
            actor: record.actor,
            container,
            ...(record.blockId ? { blockId: record.blockId } : {}),
            ...(record.charOffset !== undefined ? { charOffset: record.charOffset } : {}),
            ...(record.charEnd !== undefined ? { charEnd: record.charEnd } : {}),
            verb: record.verb,
            ...(record.object ? { object: record.object } : {}),
            ...(record.waitingOn ? { waitingOn: record.waitingOn } : {}),
            explicitSince: record.since,
            at: record.since,
          });
        }
        restored += 1;
      }
    } finally {
      this.hydrating = false;
    }
    if (pruned) this.persistAgentAttention();
  }

  private persistAgentAttention(): void {
    const storage = this.ports.storage;
    if (!storage || typeof storage.put !== "function") return;
    const entries: AttentionLocus[] = [];
    for (const stream of this.agentStreams.values()) {
      const locus = stream.current();
      if (!locus) continue;
      entries.push(locus);
      if (entries.length >= MAX_STORED_AGENT_ATTENTION) break;
    }
    const task = Promise.resolve()
      .then(async () => {
        if (entries.length > 0) await storage.put(LIVE_AGENT_ATTENTION_STORAGE_KEY, entries);
        else if (typeof storage.delete === "function") await storage.delete(LIVE_AGENT_ATTENTION_STORAGE_KEY);
        else await storage.put(LIVE_AGENT_ATTENTION_STORAGE_KEY, []);
      })
      .catch((error: unknown) => {
        console.warn("Live agent attention could not be persisted", {
          errorCode: error instanceof Error ? error.name : "unknown",
        });
      });
    try {
      this.ports.keepAlive?.(task);
    } catch {
      // Inactive Durable Object contexts reject waitUntil during teardown.
    }
  }

  /** Records an Agent's structured `waiting` state (never expires on Human TTL) and notifies watchers. */
  updateAgentWaiting(
    source: { instanceId: string; channelId: string; actorName?: string },
    waiting: AgentRuntimeWaiting,
    options?: { blockId?: string; waitingOn?: WorkingPresenceWaitingOn; object?: string },
    now = Date.now(),
  ): WorkingPresenceRecord {
    const actor = this.agentActorOf(source);
    const record = workingPresenceFromRuntimeWaiting(actor, waiting, options);
    this.agentHostChannels.set(source.instanceId, source.channelId);
    const { current } = this.pushAgentAttention(source.instanceId, {
      kind: "focus",
      actor,
      container: { kind: "channel", id: source.channelId },
      ...(record.blockId ? { blockId: record.blockId } : {}),
      verb: "waiting",
      ...(record.object ? { object: record.object } : {}),
      ...(record.waitingOn ? { waitingOn: record.waitingOn } : {}),
      explicitSince: record.since,
      at: now,
    });
    return current ? locusToWorkingPresenceRecord(current) : record;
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
      /** Host Flow channel for this Agent Instance so live Page cursors project into the host Flow. */
      hostChannelId?: string;
      actorName?: string;
    },
    input: {
      blockId: string;
      charOffset?: number;
      charEnd?: number;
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
    if (source.hostChannelId) {
      this.agentHostChannels.set(source.instanceId, source.hostChannelId);
    }
    const actor = this.agentActorOf(source);
    const { emitted, current } = this.pushAgentAttention(
      source.instanceId,
      {
        kind: "focus",
        actor,
        container: { kind: containerKind, id: containerId },
        blockId: input.blockId,
        ...(input.charOffset !== undefined ? { charOffset: input.charOffset } : {}),
        ...(input.charEnd !== undefined ? { charEnd: input.charEnd } : {}),
        verb: input.verb,
        ...(input.object ? { object: input.object } : {}),
        softRead: input.verb === "reading",
        at: now,
      },
      extraRecipients,
    );
    if (!emitted || !current) return undefined;
    return locusToWorkingPresenceRecord(current);
  }

  /** Returns the single authoritative trace location currently held for an Agent Instance. */
  agentTrace(instanceId: string): { containerKind: "channel" | "page"; containerId: string; blockId?: string } | undefined {
    const locus = this.agentStreams.get(instanceId)?.current();
    if (!locus) return undefined;
    return {
      containerKind: locus.container.kind,
      containerId: locus.container.id,
      ...(locus.blockId ? { blockId: locus.blockId } : {}),
    };
  }

  /** Returns the current attention verb for an Agent Instance, if any. */
  agentAttentionVerb(instanceId: string): WorkingPresenceRecord["verb"] | undefined {
    return this.agentStreams.get(instanceId)?.current()?.verb;
  }

  /** Returns the last attended Channel block & char offset for an Agent Instance, optionally scoped to `channelId`. */
  agentChannelAnchor(instanceId: string, channelId?: string): AgentChannelAnchor | undefined {
    const anchor = this.agentLastChannelAnchor.get(instanceId);
    return anchor && (!channelId || anchor.channelId === channelId) ? anchor : undefined;
  }

  /**
   * Seeds an initial resting cursor for a newly connected/online Agent Instance
   * when it does not yet hold an attention locus, ensuring its cursor exists from
   * creation rather than staying invisible until the first active tool/message frame.
   */
  seedAgentResting(
    source: { instanceId: string; channelId: string; actorName?: string; blockId?: string },
    now = Date.now(),
  ): void {
    this.agentHostChannels.set(source.instanceId, source.channelId);
    if (this.agentStreams.has(source.instanceId)) return;
    const lastAnchor = this.agentLastChannelAnchor.get(source.instanceId);
    const matchingAnchor = lastAnchor && lastAnchor.channelId === source.channelId ? lastAnchor : undefined;
    const blockId = matchingAnchor?.blockId ?? source.blockId;
    if (!blockId) return;
    this.pushAgentAttention(source.instanceId, {
      kind: "rest",
      actor: this.agentActorOf(source),
      container: { kind: "channel", id: source.channelId },
      blockId,
      ...(matchingAnchor?.charOffset !== undefined ? { charOffset: matchingAnchor.charOffset } : {}),
      ...(matchingAnchor?.charEnd !== undefined ? { charEnd: matchingAnchor.charEnd } : {}),
      at: now,
    });
  }

  /**
   * Transitions an Agent's presence on idle, stop, or disconnect.
   * When `preserveRestingTrace` is true (online Agent went idle after a turn or
   * interrupt), retains its `lastAttendedBlockId` (returning from a hosted Page
   * back to its last Channel block if needed) so the cursor rests quietly on the
   * last block it read/wrote; on disconnect/stop/eviction removes it completely.
   */
  clearAgent(
    instanceId: string,
    channelId: string,
    now = Date.now(),
    options?: { preserveRestingTrace?: boolean },
  ): void {
    if (!options?.preserveRestingTrace) {
      this.pushAgentAttention(instanceId, { kind: "leave", container: { kind: "channel", id: channelId }, at: now });
      return;
    }
    const prevLocus = this.agentStreams.get(instanceId)?.current();
    const returningFromHostPage = Boolean(
      prevLocus?.container.kind === "page" && this.agentHostChannels.get(instanceId) === channelId,
    );
    const lastAnchor = this.agentLastChannelAnchor.get(instanceId);
    const matchingAnchor = lastAnchor && lastAnchor.channelId === channelId ? lastAnchor : undefined;
    const prevSameChannel = prevLocus?.container.kind === "channel" && prevLocus.container.id === channelId;
    this.pushAgentAttention(instanceId, {
      kind: "rest",
      container: { kind: "channel", id: channelId },
      ...(returningFromHostPage ? { allowCrossContainerReturn: true } : {}),
      ...(!prevSameChannel && matchingAnchor
        ? {
            blockId: matchingAnchor.blockId,
            ...(matchingAnchor.charOffset !== undefined ? { charOffset: matchingAnchor.charOffset } : {}),
            ...(matchingAnchor.charEnd !== undefined ? { charEnd: matchingAnchor.charEnd } : {}),
          }
        : {}),
      at: now,
    });
  }

  /** Clears an Agent across whichever container its stream currently occupies (e.g. daemon stop). */
  clearAgentByInstanceId(instanceId: string, now = Date.now()): void {
    this.pushAgentAttention(instanceId, { kind: "leave", at: now });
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
    const previous = this.humanWorkingPresence.get(source.channelId)?.get(key)?.record;
    const active = isActiveWorkingPresenceVerb(input.verb);
    const record: WorkingPresenceRecord = {
      actor,
      verb: input.verb,
      since: resolveWorkingSince(previous, input.verb, active ? input.object : undefined, input.since, now),
      ...(active && input.blockId ? { blockId: input.blockId } : {}),
      ...(active && input.object ? { object: input.object } : {}),
      ...(active && input.verb === "waiting" && input.waitingOn ? { waitingOn: input.waitingOn } : {}),
    };
    return this.publishHumanRecord(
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
    const current = this.humanWorkingPresence.get(source.channelId)?.get(key)?.record;
    if (!current || current.verb !== "editing" || current.blockId !== blockId) return;
    const stillEditingSameBlock = this.activeLiveBlockDrafts(source.channelId, now).some(
      (draft) => draft.actor.id === source.userId && draft.mode === "edit" && draft.blockId === blockId,
    );
    if (!stillEditingSameBlock) {
      this.updateHumanPresence(source, { verb: "idle" }, now, extraRecipients);
    }
  }

  private mergeRecipients(watchers: readonly string[], extra?: readonly string[]): string[] {
    if (!extra || extra.length === 0) return [...watchers];
    return [...new Set([...watchers, ...extra])];
  }

  private publishHumanRecord(
    channelId: string,
    record: WorkingPresenceRecord,
    expiresAt: number | undefined,
    now: number,
    extraRecipients?: readonly string[],
  ): WorkingPresenceRecord {
    this.storeHumanRecord(channelId, record, expiresAt);
    const recipients = this.mergeRecipients(this.watches.watchers(channelId, now), extraRecipients);
    if (recipients.length > 0) {
      this.broadcastToWatchers(recipients, { type: "working_presence", channelId, record });
    }
    return record;
  }

  private storeHumanRecord(channelId: string, record: WorkingPresenceRecord, expiresAt: number | undefined): void {
    const key = workingPresenceActorKey(record.actor);
    if (!isActiveWorkingPresenceVerb(record.verb)) {
      const existing = this.humanWorkingPresence.get(channelId);
      existing?.delete(key);
      if (existing && existing.size === 0) this.humanWorkingPresence.delete(channelId);
      return;
    }
    let channelRecords = this.humanWorkingPresence.get(channelId);
    if (!channelRecords) {
      if (this.humanWorkingPresence.size >= LIVE_WATCHED_CHANNELS) return;
      this.humanWorkingPresence.set(channelId, channelRecords = new Map());
    }
    if (!channelRecords.has(key) && channelRecords.size >= WORKING_PRESENCE_PER_CHANNEL) return;
    channelRecords.set(key, { record, ...(expiresAt !== undefined ? { expiresAt } : {}) });
  }

  private broadcastToWatchers(
    watchers: readonly string[],
    message: ChannelLiveOutputFrame,
    immediate = false,
  ): void {
    let encoded: string | undefined;
    for (const userId of watchers) {
      if (this.ports.remote?.holds(userId)) {
        const wire = encoded ??= JSON.stringify(message);
        if (immediate && this.ports.remote.deliverImmediate) {
          this.ports.remote.deliverImmediate(userId, [wire]);
        } else {
          this.ports.remote.deliver(userId, wire);
        }
      } else {
        this.ports.deliverLocal(userId, [message]);
      }
    }
  }

  private deliverToUser(userId: string, frames: readonly ChannelLiveOutputFrame[]): void {
    if (this.ports.remote?.holds(userId)) {
      const encoded = frames.map((frame) => JSON.stringify(frame));
      if (this.ports.remote.deliverImmediate) {
        this.ports.remote.deliverImmediate(userId, encoded);
      } else {
        for (const frame of encoded) this.ports.remote.deliver(userId, frame);
      }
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
    append, toolName, toolDetail, toolDiff, workMessageId, anchorMessageId, phaseSince,
    replyMessageId, replyToMessageId, replyAfterMessageId, replyUnderMessageId,
    editMessageId, editMode, replyAbandoned, rawWorkingPresence,
  ] = [
    value.append, value.toolName, value.toolDetail, value.toolDiff, value.workMessageId, value.anchorMessageId, value.phaseSince,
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
      !(phaseSince === undefined || (typeof phaseSince === "number" && Number.isSafeInteger(phaseSince) && phaseSince >= 0)) ||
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
    ...(phaseSince !== undefined ? { phaseSince: phaseSince as number } : {}),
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
