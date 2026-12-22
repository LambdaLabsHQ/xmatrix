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
import { isNonNegativeSafeInt, omitUndefined, warnErrorCode } from "./relay-socket-port-shared";

export interface ChannelLiveWatch {
  channelId: string;
  spaceId: string;
  userId: string;
}

export type ChannelLiveOutputFrame =
  | HumanInstanceLiveMessage
  | HumanWorkingPresenceMessage
  | HumanLiveBlockDraftMessage
  | HumanChannelBlockStateMessage;

export type LiveWatchStorage = Pick<DurableObjectStorage, "get" | "put" | "delete">;

export const LIVE_WATCHERS_PER_CHANNEL = 64;
const LIVE_WATCHED_CHANNELS = 256;
const WORKING_PRESENCE_PER_CHANNEL = 128;
const LIVE_BLOCK_DRAFTS_PER_CHANNEL = 64;
export const SAME_CELL_WATCH_AUTH_MS = 5 * 60_000;
const LIVE_WATCHES_STORAGE_KEY = "live-output-watches";
const LIVE_AGENT_ATTENTION_STORAGE_KEY = "live-agent-attention";
const MAX_STORED_AGENT_ATTENTION = 128;
const ID_MAX_CHARS = 200;
const CHANNEL_ID_MAX_CHARS = 180;
const DROP_REPORT_INTERVAL_MS = 60_000;

interface HeldWorkingPresence { record: WorkingPresenceRecord; expiresAt?: number; }
interface HeldLiveBlockDraft { record: LiveBlockDraftRecord; expiresAt: number; }
interface HeldWatcher { expiresAt: number; authAt?: number; localOnly?: boolean; canWrite?: boolean; }

type StoredWatchEntry = [
  channelId: string,
  spaceId: string,
  watchers: Array<[userId: string, expiresAt: number, authAt?: number, localOnly?: 0 | 1, canWrite?: 0 | 1]>,
];

export interface ChannelLiveWatchGrantOptions {
  authAt?: number;
  localOnly?: boolean;
  canWrite?: boolean;
  skipDeliver?: boolean;
}

function persistStorageList(
  storage: LiveWatchStorage | undefined,
  keepAlive: ((task: Promise<unknown>) => void) | undefined,
  key: string,
  entries: readonly unknown[],
  warnLabel: string,
): void {
  if (!storage || typeof storage.put !== "function") return;
  const task = Promise.resolve()
    .then(async () => {
      if (entries.length > 0) await storage.put(key, entries);
      else if (typeof storage.delete === "function") await storage.delete(key);
      else await storage.put(key, []);
    })
    .catch((error: unknown) => warnErrorCode(warnLabel, error));
  try { keepAlive?.(task); } catch { /* Teardown rejects waitUntil. */ }
}

async function readStorageList(storage: LiveWatchStorage | undefined, key: string, warnLabel: string): Promise<unknown[] | undefined> {
  if (!storage || typeof storage.get !== "function") return undefined;
  try {
    const stored = await storage.get(key);
    return Array.isArray(stored) ? stored : undefined;
  } catch (error: unknown) {
    warnErrorCode(warnLabel, error);
    return undefined;
  }
}

function getOrCreateChannelMap<V>(root: Map<string, Map<string, V>>, channelId: string): Map<string, V> | undefined {
  let map = root.get(channelId);
  if (!map && root.size < LIVE_WATCHED_CHANNELS) root.set(channelId, map = new Map());
  return map;
}

/** Who watches each Channel until when, mirrored to cell storage across hibernation. */
export class ChannelLiveWatches {
  private readonly channels = new Map<string, { spaceId: string; watchers: Map<string, HeldWatcher> }>();

  constructor(
    private readonly storage?: LiveWatchStorage,
    private readonly keepAlive?: (task: Promise<unknown>) => void,
  ) {}

  async hydrate(now = Date.now()): Promise<void> {
    const stored = await readStorageList(this.storage, LIVE_WATCHES_STORAGE_KEY, "Live output watches could not be restored from storage");
    if (!stored) return;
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
        watchers.set(userId, omitUndefined({
          expiresAt,
          authAt: typeof authAt === "number" && Number.isFinite(authAt) ? authAt : undefined,
          localOnly: localOnly === 1 ? true : undefined,
          canWrite: canWrite === 1 ? true : canWrite === 0 ? false : undefined,
        }));
      }
      if (watchers.size > 0) this.channels.set(channelId, { spaceId, watchers });
    }
  }

  grant(watch: ChannelLiveWatch, now: number, options?: ChannelLiveWatchGrantOptions): boolean {
    let held = this.channels.get(watch.channelId);
    if (held && held.spaceId !== watch.spaceId) held = undefined;
    if (!held) {
      if (!this.channels.has(watch.channelId) && this.channels.size >= LIVE_WATCHED_CHANNELS) {
        for (const channelId of this.channels.keys()) this.watchers(channelId, now);
        if (this.channels.size >= LIVE_WATCHED_CHANNELS) return false;
      }
      this.channels.set(watch.channelId, held = { spaceId: watch.spaceId, watchers: new Map() });
    }
    if (!held.watchers.has(watch.userId) && held.watchers.size >= LIVE_WATCHERS_PER_CHANNEL) {
      this.watchers(watch.channelId, now);
      if (held.watchers.size >= LIVE_WATCHERS_PER_CHANNEL) return false;
      this.channels.set(watch.channelId, held);
    }
    const previous = held.watchers.get(watch.userId);
    held.watchers.set(watch.userId, omitUndefined({
      expiresAt: now + CHANNEL_LIVE_WATCH_MS,
      authAt: options?.authAt ?? previous?.authAt,
      localOnly: options?.localOnly ?? previous?.localOnly,
      canWrite: options?.canWrite ?? previous?.canWrite,
    }));
    this.persist(now);
    return true;
  }

  private activeWatcher(channelId: string, userId: string, now: number): HeldWatcher | undefined {
    const watcher = this.channels.get(channelId)?.watchers.get(userId);
    return watcher !== undefined && watcher.expiresAt > now ? watcher : undefined;
  }

  has(channelId: string, userId: string, now: number): boolean {
    return this.activeWatcher(channelId, userId, now) !== undefined;
  }

  canWrite(channelId: string, userId: string, now: number): boolean {
    return this.activeWatcher(channelId, userId, now)?.canWrite === true;
  }

  canRenewLocally(channelId: string, userId: string, now: number): { spaceId: string; authAt: number } | undefined {
    const held = this.channels.get(channelId);
    const watcher = held ? this.activeWatcher(channelId, userId, now) : undefined;
    if (!held || !watcher || watcher.localOnly !== true || watcher.authAt === undefined) return undefined;
    return now - watcher.authAt < SAME_CELL_WATCH_AUTH_MS ? { spaceId: held.spaceId, authAt: watcher.authAt } : undefined;
  }

  watchers(channelId: string, now: number): string[] {
    const held = this.channels.get(channelId);
    if (!held) return [];
    for (const [userId, watcher] of held.watchers) {
      if (watcher.expiresAt <= now) held.watchers.delete(userId);
    }
    if (held.watchers.size === 0) this.channels.delete(channelId);
    return [...held.watchers.keys()];
  }

  remainingMs(channelId: string, now: number): number {
    let latest = 0;
    for (const watcher of this.channels.get(channelId)?.watchers.values() ?? []) latest = Math.max(latest, watcher.expiresAt);
    return Math.max(0, latest - now);
  }

  forgetSpace(spaceId: string, now = Date.now()): void {
    let changed = false;
    for (const [channelId, held] of this.channels) {
      if (held.spaceId === spaceId) { this.channels.delete(channelId); changed = true; }
    }
    if (changed) this.persist(now);
  }

  private persist(now: number): void {
    if (!this.storage) return;
    for (const channelId of this.channels.keys()) this.watchers(channelId, now);
    const entries: StoredWatchEntry[] = [];
    for (const [channelId, held] of this.channels) {
      const watchers: StoredWatchEntry[2] = [];
      for (const [userId, w] of held.watchers) {
        if (w.expiresAt <= now) continue;
        watchers.push(
          w.canWrite !== undefined ? [userId, w.expiresAt, w.authAt, w.localOnly ? 1 : 0, w.canWrite ? 1 : 0]
            : w.localOnly ? [userId, w.expiresAt, w.authAt, 1]
              : w.authAt !== undefined ? [userId, w.expiresAt, w.authAt] : [userId, w.expiresAt],
        );
      }
      if (watchers.length > 0) entries.push([channelId, held.spaceId, watchers]);
    }
    persistStorageList(this.storage, this.keepAlive, LIVE_WATCHES_STORAGE_KEY, entries, "Live output watches could not be persisted");
  }
}

export interface ChannelLiveOutputPorts {
  want(channelId: string, forMs: number): void;
  deliverLocal(userId: string, frames: readonly ChannelLiveOutputFrame[]): void;
  storage?: LiveWatchStorage;
  keepAlive?: (task: Promise<unknown>) => void;
  remote?: {
    holds(userId: string): boolean;
    deliver(userId: string, encodedFrame: string): void;
    deliverImmediate?(userId: string, encodedFrames: readonly string[]): void;
  };
}

export interface AgentChannelAnchor {
  readonly channelId: string;
  readonly blockId: string;
  readonly charOffset?: number;
  readonly charEnd?: number;
}

/** One cell's live output: watches, per-Instance attention streams, Human presence, and forwarded frames. */
export class ChannelLiveOutput {
  private readonly watches: ChannelLiveWatches;
  private readonly humanWorkingPresence = new Map<string, Map<string, HeldWorkingPresence>>();
  private readonly liveBlockDrafts = new Map<string, Map<string, HeldLiveBlockDraft>>();
  private readonly activeBlockStates = new Map<string, Map<string, HumanChannelBlockStateMessage>>();
  private readonly agentStreams = new Map<string, AgentAttentionStreamHandle>();
  private readonly agentHostChannels = new Map<string, string>();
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
    await Promise.all([this.watches.hydrate(now), this.hydrateAgentAttention(liveInstanceIds)]);
  }

  snapshotFrames(channelId: string, now = Date.now()): ChannelLiveOutputFrame[] {
    const snapshot = this.activeWorkingPresence(channelId, now);
    const activeDrafts = this.activeLiveBlockDrafts(channelId, now);
    const activeBlocks = this.activeBlockStates.get(channelId);
    const blockSnapshots = activeBlocks ? [...activeBlocks.values()] : [];
    if (snapshot.length === 0 && activeDrafts.length === 0 && blockSnapshots.length === 0) return [];
    return [
      ...snapshot.map((record): HumanWorkingPresenceMessage => ({ type: "working_presence", channelId, record })),
      ...activeDrafts.map((draft): HumanLiveBlockDraftMessage => ({ type: "channel_live_block_draft", channelId, draft })),
      ...blockSnapshots,
    ];
  }

  forgetBlockState(channelId: string, blockId: string): void {
    const blocks = this.activeBlockStates.get(channelId);
    if (blocks?.delete(blockId) && blocks.size === 0) this.activeBlockStates.delete(channelId);
  }

  publishBlockState(frame: HumanChannelBlockStateMessage, now = Date.now(), extraRecipients?: readonly string[]): void {
    const existingBefore = this.activeBlockStates.get(frame.channelId)?.get(frame.blockId);
    const hadVisibleText = Boolean(existingBefore?.body && existingBefore.body.trim().length > 0);
    let hasVisibleText = false;
    if (frame.status !== "streaming") {
      this.forgetBlockState(frame.channelId, frame.blockId);
    } else {
      const target = getOrCreateChannelMap(this.activeBlockStates, frame.channelId);
      if (target) {
        const existing = target.get(frame.blockId);
        const action = blockStreamMergeAction({
          hasLocal: existing !== undefined,
          localEntity: existing?.entityVersion ?? 0,
          localLive: existing?.liveRev ?? 0,
          incomingEntity: frame.entityVersion,
          incomingLive: frame.liveRev,
          incomingIsDelta: typeof frame.append === "string" && typeof frame.body !== "string",
          incomingBaseLive: frame.baseLiveRev ?? 0,
        });
        if (action === "apply_full" && (target.has(frame.blockId) || target.size < LIVE_BLOCK_DRAFTS_PER_CHANNEL)) {
          const snapshotFrame = omitUndefined({
            type: "channel_block_state" as const,
            channelId: frame.channelId,
            blockId: frame.blockId,
            entityVersion: frame.entityVersion,
            liveRev: frame.liveRev,
            status: "streaming" as const,
            body: frame.body ?? "",
            from: frame.from ?? existing?.from,
            placement: frame.placement ?? existing?.placement,
            since: frame.since ?? existing?.since,
          });
          target.set(frame.blockId, snapshotFrame);
          hasVisibleText = snapshotFrame.body.trim().length > 0;
        } else if (action === "apply_delta" && existing) {
          const nextBody = `${existing.body ?? ""}${frame.append ?? ""}`;
          target.set(frame.blockId, { ...existing, entityVersion: frame.entityVersion, liveRev: frame.liveRev, body: nextBody });
          hasVisibleText = nextBody.trim().length > 0;
        }
      } else {
        hasVisibleText = (typeof frame.body === "string" ? frame.body : (frame.append ?? "")).trim().length > 0;
      }
    }
    this.broadcastToChannel(
      frame.channelId, now, frame, extraRecipients,
      frame.status !== "streaming" || (!hadVisibleText && hasVisibleText),
    );
  }

  grant(watch: ChannelLiveWatch, now = Date.now(), options?: ChannelLiveWatchGrantOptions): boolean {
    if (!this.watches.grant(watch, now, options)) return false;
    this.ports.want(watch.channelId, CHANNEL_LIVE_WATCH_MS);
    if (!options?.skipDeliver) {
      const frames = this.snapshotFrames(watch.channelId, now);
      if (frames.length > 0) this.deliverFramesToUser(watch.userId, frames, true);
    }
    return true;
  }

  hasWatch(channelId: string, userId: string, now = Date.now()): boolean { return this.watches.has(channelId, userId, now); }
  canWrite(channelId: string, userId: string, now = Date.now()): boolean { return this.watches.canWrite(channelId, userId, now); }
  canRenewLocally(channelId: string, userId: string, now = Date.now()) { return this.watches.canRenewLocally(channelId, userId, now); }
  wantedForMs(channelId: string, now = Date.now()): number { return this.watches.remainingMs(channelId, now); }
  forgetSpace(spaceId: string, now = Date.now()): void { this.watches.forgetSpace(spaceId, now); }

  activeWorkingPresence(channelId: string, now = Date.now()): WorkingPresenceRecord[] {
    const active: WorkingPresenceRecord[] = [];
    for (const stream of this.agentStreams.values()) {
      const locus = stream.current();
      if (!locus) continue;
      if (locus.container.kind === "channel" && locus.container.id === channelId) {
        active.push(locusToWorkingPresenceRecord(locus));
      } else if (locus.container.kind === "page" && locus.verb !== "idle" && this.agentHostChannels.get(locus.actor.id) === channelId) {
        active.push({ ...locusToWorkingPresenceRecord(locus), targetPageId: locus.container.id });
      }
    }
    active.push(...pruneChannelRecords(this.humanWorkingPresence, channelId, (held) => held.expiresAt !== undefined && held.expiresAt <= now));
    return active;
  }

  activeLiveBlockDrafts(channelId: string, now = Date.now()): LiveBlockDraftRecord[] {
    return pruneChannelRecords(
      this.liveBlockDrafts,
      channelId,
      (held) => liveDraftIsExpired(now, held.record.updatedAt, held.expiresAt, LIVE_BLOCK_DRAFT_TTL_MS),
    );
  }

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

  frame(
    source: { instanceId: string; channelId: string; actorName?: string; activeMessageId?: string; preserveWaiting?: boolean },
    value: unknown,
    now = Date.now(),
  ): void {
    const frame = parseLiveOutputFrame(value);
    if (!frame) return this.drop("invalid", now);
    if (frame.channelId !== source.channelId) return this.drop("wrongChannel", now);
    const prevLocus = this.agentStreams.get(source.instanceId)?.current();
    const lastChannelAnchor = this.agentChannelAnchor(source.instanceId, source.channelId);
    const prevSameChannel = prevLocus?.container.kind === "channel" && prevLocus.container.id === source.channelId;
    const attentionAnchor = prevSameChannel ? prevLocus!.blockId : lastChannelAnchor?.blockId;
    const structuralTarget = frame.editMessageId
      ?? (frame.state === "writing" && frame.replyMessageId ? frame.replyMessageId : undefined)
      ?? frame.anchorMessageId ?? frame.replyMessageId;
    const wpBlockId = frame.workingPresence?.blockId;
    const targetMode = attentionLiveFrameTargetMode({
      hasStructuralTarget: Boolean(structuralTarget),
      hasWorkingPresenceBlock: Boolean(wpBlockId),
      hasAttentionAnchor: Boolean(attentionAnchor),
      wpMatchesWorkBlock: Boolean(wpBlockId && frame.workMessageId && wpBlockId === frame.workMessageId),
      wpMatchesActiveTrigger: Boolean(wpBlockId && source.activeMessageId && wpBlockId === source.activeMessageId),
      isWritingFrame: frame.state === "writing",
    });
    const explicitTarget = targetMode === "use_explicit" ? (structuralTarget ?? wpBlockId) : undefined;
    const sanitizedFrame = targetMode === "keep_attention_anchor" && frame.workingPresence
      ? { ...frame, workingPresence: { ...frame.workingPresence, blockId: attentionAnchor } }
      : frame;
    const inferredAnchor = !(explicitTarget || sanitizedFrame.replyToMessageId) ? (attentionAnchor ?? source.activeMessageId) : undefined;
    const effectiveFrame = inferredAnchor ? { ...sanitizedFrame, anchorMessageId: inferredAnchor } : sanitizedFrame;
    const derived = workingPresenceFromLiveFrame({ ...effectiveFrame, instanceId: source.instanceId }, now, source.actorName);
    const fallbackBlockId = frame.workMessageId ?? frame.replyToMessageId ?? lastChannelAnchor?.blockId ?? source.activeMessageId;
    const restoredAnchor = !prevSameChannel && !explicitTarget && derived.charOffset === undefined ? lastChannelAnchor : undefined;
    const explicitPhaseSince = frame.phaseSince !== undefined &&
      (!prevSameChannel || prevLocus!.verb === "idle" || prevLocus!.verb === "reading")
      ? frame.phaseSince
      : undefined;
    const keepWaiting = Boolean(source.preserveWaiting && derived.verb === "idle" && prevSameChannel && prevLocus?.verb === "waiting");
    this.agentHostChannels.set(source.instanceId, source.channelId);
    const current = keepWaiting
      ? prevLocus!
      : this.pushAgentAttention(source.instanceId, omitUndefined({
          kind: "focus" as const,
          actor: derived.actor,
          container: { kind: "channel" as const, id: source.channelId },
          blockId: explicitTarget,
          fallbackBlockId,
          charOffset: derived.charOffset ?? restoredAnchor?.charOffset,
          charEnd: derived.charEnd ?? restoredAnchor?.charEnd,
          verb: derived.verb,
          object: derived.object || undefined,
          waitingOn: derived.waitingOn,
          explicitSince: explicitPhaseSince,
          at: now,
        })).current;

    const watchers = this.watches.watchers(source.channelId, now);
    if (watchers.length === 0) return;
    const phaseSince = current && isActiveWorkingPresenceVerb(current.verb) ? current.since : undefined;
    this.broadcastToWatchers(watchers, omitUndefined({
      type: "instance_live" as const,
      ...effectiveFrame,
      instanceId: source.instanceId,
      actorName: source.actorName || undefined,
      phaseSince,
    }));
  }

  private agentActorOf(source: { instanceId: string; actorName?: string }): WorkingPresenceRecord["actor"] {
    return omitUndefined({ kind: "agent" as const, id: source.instanceId, name: source.actorName || undefined });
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
        const targetChannelId = event.container.kind === "channel" ? event.container.id : this.agentHostChannels.get(instanceId);
        if (!targetChannelId) return;
        if (event.container.kind === "page" && event.record.verb === "idle" && stream!.current() !== null) return;
        const record = event.container.kind === "page" && event.record.verb !== "idle"
          ? { ...event.record, targetPageId: event.container.id }
          : event.record;
        this.broadcastToChannel(
          targetChannelId, this.scopedPushAt || Date.now(), { type: "working_presence", channelId: targetChannelId, record }, this.scopedExtraRecipients,
        );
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
      this.agentLastChannelAnchor.set(instanceId, omitUndefined({
        channelId: current.container.id,
        blockId: current.blockId,
        charOffset: current.charOffset,
        charEnd: current.charEnd,
      }));
    }
    if (emitted && !this.hydrating) this.persistAgentAttention();
    return { emitted, current };
  }

  private async hydrateAgentAttention(liveInstanceIds?: ReadonlySet<string>): Promise<void> {
    const stored = await readStorageList(this.ports.storage, LIVE_AGENT_ATTENTION_STORAGE_KEY, "Live agent attention could not be restored from storage");
    if (!stored) return;
    let pruned = false;
    let restored = 0;
    this.hydrating = true;
    try {
      for (const entry of stored) {
        if (restored >= MAX_STORED_AGENT_ATTENTION) { pruned = true; break; }
        if (!isPlainRecord(entry) || !isPlainRecord(entry.container)) { pruned = true; continue; }
        const { kind, id: containerId } = entry.container;
        if ((kind !== "channel" && kind !== "page") || !boundedText(containerId, CHANNEL_ID_MAX_CHARS)) { pruned = true; continue; }
        const record = parseWorkingPresenceRecord(entry);
        if (!record || record.actor.kind !== "agent" || (liveInstanceIds && !liveInstanceIds.has(record.actor.id))) {
          pruned = true;
          continue;
        }
        if (record.verb === "idle" && !record.blockId) { pruned = true; continue; }
        const container = { kind, id: containerId } as const;
        if (container.kind === "channel") this.agentHostChannels.set(record.actor.id, container.id);
        this.pushAgentAttention(
          record.actor.id,
          record.verb === "idle"
            ? omitUndefined({
                kind: "rest" as const,
                actor: record.actor,
                container,
                blockId: record.blockId!,
                charOffset: record.charOffset,
                charEnd: record.charEnd,
                at: record.since,
              })
            : omitUndefined({
                kind: "focus" as const,
                actor: record.actor,
                container,
                blockId: record.blockId,
                charOffset: record.charOffset,
                charEnd: record.charEnd,
                verb: record.verb,
                object: record.object,
                waitingOn: record.waitingOn,
                explicitSince: record.since,
                at: record.since,
              }),
        );
        restored += 1;
      }
    } finally {
      this.hydrating = false;
    }
    if (pruned) this.persistAgentAttention();
  }

  private persistAgentAttention(): void {
    const entries: AttentionLocus[] = [];
    for (const stream of this.agentStreams.values()) {
      const locus = stream.current();
      if (!locus) continue;
      entries.push(locus);
      if (entries.length >= MAX_STORED_AGENT_ATTENTION) break;
    }
    persistStorageList(this.ports.storage, this.ports.keepAlive, LIVE_AGENT_ATTENTION_STORAGE_KEY, entries, "Live agent attention could not be persisted");
  }

  updateAgentWaiting(
    source: { instanceId: string; channelId: string; actorName?: string },
    waiting: AgentRuntimeWaiting,
    options?: { blockId?: string; waitingOn?: WorkingPresenceWaitingOn; object?: string },
    now = Date.now(),
  ): WorkingPresenceRecord {
    const actor = this.agentActorOf(source);
    const record = workingPresenceFromRuntimeWaiting(actor, waiting, options);
    this.agentHostChannels.set(source.instanceId, source.channelId);
    const { current } = this.pushAgentAttention(source.instanceId, omitUndefined({
      kind: "focus" as const,
      actor,
      container: { kind: "channel" as const, id: source.channelId },
      blockId: record.blockId,
      verb: "waiting" as const,
      object: record.object,
      waitingOn: record.waitingOn,
      explicitSince: record.since,
      at: now,
    }));
    return current ? locusToWorkingPresenceRecord(current) : record;
  }

  updateAgentAttention(
    source: {
      instanceId: string; containerKind?: "channel" | "page"; containerId?: string;
      channelId?: string; hostChannelId?: string; actorName?: string;
    },
    input: {
      blockId: string; charOffset?: number; charEnd?: number;
      verb: "reading" | "editing" | "writing"; source: "work_delivery" | "explicit_read" | "explicit_write"; object?: string;
    },
    now = Date.now(),
    extraRecipients?: readonly string[],
  ): WorkingPresenceRecord | undefined {
    const containerId = source.containerId ?? source.channelId ?? "";
    if (!containerId) return undefined;
    if (source.hostChannelId) this.agentHostChannels.set(source.instanceId, source.hostChannelId);
    const { emitted, current } = this.pushAgentAttention(source.instanceId, omitUndefined({
      kind: "focus" as const,
      actor: this.agentActorOf(source),
      container: { kind: source.containerKind ?? "channel", id: containerId },
      blockId: input.blockId,
      charOffset: input.charOffset,
      charEnd: input.charEnd,
      verb: input.verb,
      object: input.object || undefined,
      softRead: input.verb === "reading",
      at: now,
    }), extraRecipients);
    return emitted && current ? locusToWorkingPresenceRecord(current) : undefined;
  }

  agentTrace(instanceId: string): { containerKind: "channel" | "page"; containerId: string; blockId?: string } | undefined {
    const locus = this.agentStreams.get(instanceId)?.current();
    return locus ? omitUndefined({ containerKind: locus.container.kind, containerId: locus.container.id, blockId: locus.blockId }) : undefined;
  }

  agentAttentionVerb(instanceId: string): WorkingPresenceRecord["verb"] | undefined {
    return this.agentStreams.get(instanceId)?.current()?.verb;
  }

  agentChannelAnchor(instanceId: string, channelId?: string): AgentChannelAnchor | undefined {
    const anchor = this.agentLastChannelAnchor.get(instanceId);
    return anchor && (!channelId || anchor.channelId === channelId) ? anchor : undefined;
  }

  seedAgentResting(source: { instanceId: string; channelId: string; actorName?: string; blockId?: string }, now = Date.now()): void {
    this.agentHostChannels.set(source.instanceId, source.channelId);
    if (this.agentStreams.has(source.instanceId)) return;
    const anchor = this.agentChannelAnchor(source.instanceId, source.channelId);
    const blockId = anchor?.blockId ?? source.blockId;
    if (!blockId) return;
    this.pushAgentAttention(source.instanceId, omitUndefined({
      kind: "rest" as const,
      actor: this.agentActorOf(source),
      container: { kind: "channel" as const, id: source.channelId },
      blockId,
      charOffset: anchor?.charOffset,
      charEnd: anchor?.charEnd,
      at: now,
    }));
  }

  clearAgent(instanceId: string, channelId: string, now = Date.now(), options?: { preserveRestingTrace?: boolean }): void {
    if (!options?.preserveRestingTrace) {
      this.pushAgentAttention(instanceId, { kind: "leave", container: { kind: "channel", id: channelId }, at: now });
      return;
    }
    const prevLocus = this.agentStreams.get(instanceId)?.current();
    const returningFromHostPage = prevLocus?.container.kind === "page" && this.agentHostChannels.get(instanceId) === channelId;
    const anchor = this.agentChannelAnchor(instanceId, channelId);
    const prevSameChannel = prevLocus?.container.kind === "channel" && prevLocus.container.id === channelId;
    this.pushAgentAttention(instanceId, omitUndefined({
      kind: "rest" as const,
      container: { kind: "channel" as const, id: channelId },
      allowCrossContainerReturn: returningFromHostPage || undefined,
      blockId: !prevSameChannel ? anchor?.blockId : undefined,
      charOffset: !prevSameChannel ? anchor?.charOffset : undefined,
      charEnd: !prevSameChannel ? anchor?.charEnd : undefined,
      at: now,
    }));
  }

  clearAgentByInstanceId(instanceId: string, now = Date.now()): void {
    this.pushAgentAttention(instanceId, { kind: "leave", at: now });
  }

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
    const record: WorkingPresenceRecord = omitUndefined({
      actor,
      verb: input.verb,
      since: attentionResolvePhaseSince({
        hasPrev: previous !== undefined,
        sameContainer: previous !== undefined,
        prevVerb: previous?.verb ?? "idle",
        nextVerb: input.verb,
        sameObject: previous !== undefined && previous.object === (active ? input.object : undefined),
        prevSince: previous?.since ?? 0,
        ...(input.since !== undefined ? { explicitSince: input.since } : {}),
        at: now,
      }),
      blockId: active ? input.blockId : undefined,
      object: active ? input.object : undefined,
      waitingOn: active && input.verb === "waiting" ? input.waitingOn : undefined,
    });
    this.storeHumanRecord(source.channelId, record, active ? now + HUMAN_WORKING_PRESENCE_TTL_MS : undefined);
    this.broadcastToChannel(source.channelId, now, { type: "working_presence", channelId: source.channelId, record }, extraRecipients);
    return record;
  }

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
    const expiresAt = input.active ? now + LIVE_BLOCK_DRAFT_TTL_MS : undefined;
    const record: LiveBlockDraftRecord = omitUndefined({
      ...input,
      actor,
      createdAt: previous?.createdAt ?? previous?.updatedAt ?? now,
      updatedAt: now,
      expiresAt,
    });
    if (!input.active) {
      existingChannelDrafts?.delete(key);
      if (existingChannelDrafts?.size === 0) this.liveBlockDrafts.delete(source.channelId);
    } else {
      let channelDrafts = getOrCreateChannelMap(this.liveBlockDrafts, source.channelId);
      if (channelDrafts) {
        if (!channelDrafts.has(key) && channelDrafts.size >= LIVE_BLOCK_DRAFTS_PER_CHANNEL) {
          this.activeLiveBlockDrafts(source.channelId, now);
          channelDrafts = getOrCreateChannelMap(this.liveBlockDrafts, source.channelId);
        }
        if (channelDrafts && (channelDrafts.has(key) || channelDrafts.size < LIVE_BLOCK_DRAFTS_PER_CHANNEL)) {
          channelDrafts.set(key, { record, expiresAt: expiresAt! });
        }
      }
    }
    this.broadcastToChannel(source.channelId, now, { type: "channel_live_block_draft", channelId: source.channelId, draft: record }, extraRecipients);
    if (input.active && input.mode === "edit" && input.blockId) {
      this.updateHumanPresence(source, { verb: "editing", blockId: input.blockId }, now, extraRecipients);
    } else if (!input.active) {
      this.maybeReleaseEditingPresence(source, input.blockId ?? previous?.blockId, now, extraRecipients);
    }
    return record;
  }

  private expireMatchingHumanDrafts(
    channelId: string,
    userId: string,
    predicate: (draft: LiveBlockDraftRecord) => boolean,
    now: number,
    extraRecipients?: readonly string[],
  ): void {
    const channelDrafts = this.liveBlockDrafts.get(channelId);
    if (!channelDrafts) return;
    const prefix = `user:${userId}:`;
    const cleared: LiveBlockDraftRecord[] = [];
    for (const [key, held] of channelDrafts.entries()) {
      if (!key.startsWith(prefix) || !predicate(held.record)) continue;
      channelDrafts.delete(key);
      cleared.push(held.record);
    }
    if (channelDrafts.size === 0) this.liveBlockDrafts.delete(channelId);
    if (cleared.length === 0) return;
    const recipients = this.mergeRecipients(this.watches.watchers(channelId, now), extraRecipients);
    for (const prior of cleared) {
      if (recipients.length > 0) {
        const { expiresAt: _expired, ...rest } = prior;
        this.broadcastToWatchers(recipients, { type: "channel_live_block_draft", channelId, draft: { ...rest, active: false, updatedAt: now } });
      }
      this.maybeReleaseEditingPresence(
        { userId, ...(prior.actor.name ? { userName: prior.actor.name } : {}), channelId },
        prior.blockId,
        now,
        extraRecipients,
      );
    }
  }

  clearHumanLiveBlockDrafts(
    userId: string,
    now = Date.now(),
    extraRecipientsForChannel?: (channelId: string) => readonly string[] | undefined,
  ): void {
    for (const channelId of this.liveBlockDrafts.keys()) {
      this.expireMatchingHumanDrafts(channelId, userId, () => true, now, extraRecipientsForChannel?.(channelId));
    }
  }

  clearHumanLiveBlockDraftForCommit(
    channelId: string,
    userId: string,
    target: { mode: "edit"; blockId: string } | { mode: "insert"; afterBlockId?: string; underBlockId?: string },
    now = Date.now(),
    extraRecipients?: readonly string[],
  ): void {
    this.expireMatchingHumanDrafts(
      channelId,
      userId,
      (draft) => target.mode === "edit"
        ? draft.mode === "edit" && draft.blockId === target.blockId
        : draft.mode === "insert" &&
          (draft.afterBlockId ?? undefined) === (target.afterBlockId ?? undefined) &&
          (draft.underBlockId ?? undefined) === (target.underBlockId ?? undefined),
      now,
      extraRecipients,
    );
  }

  private maybeReleaseEditingPresence(
    source: { userId: string; userName?: string; channelId: string },
    blockId: string | undefined,
    now: number,
    extraRecipients?: readonly string[],
  ): void {
    if (!blockId) return;
    const current = this.humanWorkingPresence.get(source.channelId)?.get(workingPresenceActorKey({ kind: "user", id: source.userId }))?.record;
    if (!current || current.verb !== "editing" || current.blockId !== blockId) return;
    const stillEditing = this.activeLiveBlockDrafts(source.channelId, now).some(
      (draft) => draft.actor.id === source.userId && draft.mode === "edit" && draft.blockId === blockId,
    );
    if (!stillEditing) this.updateHumanPresence(source, { verb: "idle" }, now, extraRecipients);
  }

  private broadcastToChannel(
    channelId: string,
    now: number,
    message: ChannelLiveOutputFrame,
    extra?: readonly string[],
    immediate = false,
  ): void {
    const recipients = this.mergeRecipients(this.watches.watchers(channelId, now), extra);
    if (recipients.length > 0) this.broadcastToWatchers(recipients, message, immediate);
  }

  private mergeRecipients(watchers: readonly string[], extra?: readonly string[]): string[] {
    return extra && extra.length > 0 ? [...new Set([...watchers, ...extra])] : [...watchers];
  }

  private storeHumanRecord(channelId: string, record: WorkingPresenceRecord, expiresAt: number | undefined): void {
    const key = workingPresenceActorKey(record.actor);
    if (!isActiveWorkingPresenceVerb(record.verb)) {
      const existing = this.humanWorkingPresence.get(channelId);
      existing?.delete(key);
      if (existing?.size === 0) this.humanWorkingPresence.delete(channelId);
      return;
    }
    const channelRecords = getOrCreateChannelMap(this.humanWorkingPresence, channelId);
    if (!channelRecords || (!channelRecords.has(key) && channelRecords.size >= WORKING_PRESENCE_PER_CHANNEL)) return;
    channelRecords.set(key, omitUndefined({ record, expiresAt }));
  }

  private deliverFramesToUser(userId: string, frames: readonly ChannelLiveOutputFrame[], immediate: boolean, encodedSingle?: string): void {
    if (this.ports.remote?.holds(userId)) {
      const encoded = encodedSingle !== undefined ? [encodedSingle] : frames.map((frame) => JSON.stringify(frame));
      if (immediate && this.ports.remote.deliverImmediate) this.ports.remote.deliverImmediate(userId, encoded);
      else for (const wire of encoded) this.ports.remote.deliver(userId, wire);
    } else {
      this.ports.deliverLocal(userId, frames);
    }
  }

  private broadcastToWatchers(watchers: readonly string[], message: ChannelLiveOutputFrame, immediate = false): void {
    let encoded: string | undefined;
    for (const userId of watchers) {
      const wire = this.ports.remote?.holds(userId) ? (encoded ??= JSON.stringify(message)) : undefined;
      this.deliverFramesToUser(userId, [message], immediate, wire);
    }
  }

  private drop(reason: keyof ChannelLiveOutput["dropped"], now: number): void {
    this.dropped[reason] += 1;
    if (now - this.dropsReportedAt < DROP_REPORT_INTERVAL_MS) return;
    this.dropsReportedAt = now;
    console.warn("Live output frames dropped", this.dropped);
    this.dropped = { wrongChannel: 0, invalid: 0 };
  }
}

const CONTROL_CHAR = /\p{Cc}/u;
const OPTIONAL_FRAME_ID_KEYS = [
  "toolName", "workMessageId", "anchorMessageId", "replyMessageId",
  "replyToMessageId", "replyAfterMessageId", "replyUnderMessageId", "editMessageId",
] as const;

function pruneChannelRecords<H extends { record: unknown }>(
  root: Map<string, Map<string, H>>,
  channelId: string,
  isExpired: (held: H) => boolean,
): H["record"][] {
  const bucket = root.get(channelId);
  if (!bucket) return [];
  const active: H["record"][] = [];
  for (const [key, held] of bucket) {
    if (isExpired(held)) bucket.delete(key);
    else active.push(held.record);
  }
  if (bucket.size === 0) root.delete(channelId);
  return active;
}

export function parseLiveOutputFrame(value: unknown): LiveOutputFrame | undefined {
  if (!isPlainRecord(value)) return undefined;
  const { channelId, seq, segmentId, state } = value;
  const append = value.append ?? undefined;
  const toolDetail = value.toolDetail ?? undefined;
  const toolDiff = value.toolDiff ?? undefined;
  const phaseSince = value.phaseSince ?? undefined;
  const editMode = value.editMode ?? undefined;
  const replyAbandoned = value.replyAbandoned ?? undefined;
  const rawWorkingPresence = value.workingPresence ?? undefined;
  const workingPresence = rawWorkingPresence !== undefined ? parseWorkingPresenceInput(rawWorkingPresence) : undefined;
  if (rawWorkingPresence !== undefined && !workingPresence) return undefined;

  const optionalIds: Partial<Record<(typeof OPTIONAL_FRAME_ID_KEYS)[number], string>> = {};
  for (const key of OPTIONAL_FRAME_ID_KEYS) {
    const raw = value[key] ?? undefined;
    if (raw === undefined) continue;
    if (!boundedText(raw, ID_MAX_CHARS)) return undefined;
    optionalIds[key] = raw;
  }

  if (!boundedText(channelId, CHANNEL_ID_MAX_CHARS) || !boundedText(segmentId, ID_MAX_CHARS) ||
      !isNonNegativeSafeInt(seq) || !LIVE_OUTPUT_STATES.some((known) => known === state) ||
      !(append === undefined || (typeof append === "string" && append.length <= LIVE_OUTPUT_APPEND_MAX_CHARS)) ||
      !(phaseSince === undefined || isNonNegativeSafeInt(phaseSince)) ||
      (optionalIds.replyAfterMessageId !== undefined && optionalIds.replyUnderMessageId !== undefined) ||
      !(editMode === undefined || (optionalIds.editMessageId !== undefined && (editMode === "replace" || editMode === "append"))) ||
      !(toolDetail === undefined || (state === "tool" && boundedSingleLine(toolDetail, LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS))) ||
      !(toolDiff === undefined || (state === "tool" && isBoundedMultiLineDiff(toolDiff, LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS))) ||
      !(replyAbandoned === undefined || typeof replyAbandoned === "boolean")) {
    return undefined;
  }
  return omitUndefined({
    channelId,
    seq,
    segmentId,
    state: state as LiveOutputFrame["state"],
    ...optionalIds,
    append: append ? (append as string) : undefined,
    toolDetail: toolDetail as string | undefined,
    toolDiff: toolDiff as string | undefined,
    phaseSince,
    editMode: editMode as "replace" | "append" | undefined,
    replyAbandoned,
    workingPresence,
  });
}

function boundedSingleLine(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length > 0 && value === value.trim() &&
    [...value].length <= limit && !CONTROL_CHAR.test(value);
}

export function parseChannelLiveWatch(value: unknown): ChannelLiveWatch | undefined {
  if (!isPlainRecord(value)) return undefined;
  const { channelId, spaceId, userId } = value;
  if (!boundedText(channelId, CHANNEL_ID_MAX_CHARS) || !boundedText(spaceId, ID_MAX_CHARS) || !boundedText(userId, ID_MAX_CHARS)) {
    return undefined;
  }
  return { channelId, spaceId, userId };
}

export function boundedText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= limit && value === value.trim();
}

function humanActor(source: { userId: string; userName?: string }) {
  return omitUndefined({ kind: "user" as const, id: source.userId, name: source.userName || undefined });
}
