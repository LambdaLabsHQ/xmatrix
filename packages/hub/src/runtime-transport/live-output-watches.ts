import * as mbt from "#mbt/agent_ports";
import {
  attentionLiveFrameTargetMode,
  attentionResolvePhaseSince,
  blockStreamMergeAction,
  liveDraftIsExpired,
} from "@xmatrix/core-mbt";
import {
  createAgentAttentionStream,
  HUMAN_WORKING_PRESENCE_TTL_MS,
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
import { shieldJson, unshieldValue } from "../mbt-json";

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

/** @testonly */
export const LIVE_WATCHERS_PER_CHANNEL = 64;
const LIVE_WATCHES_STORAGE_KEY = "live-output-watches";
const LIVE_AGENT_ATTENTION_STORAGE_KEY = "live-agent-attention";
const MAX_STORED_AGENT_ATTENTION = 128;

export interface ChannelLiveWatchGrantOptions {
  authAt?: number;
  localOnly?: boolean;
  canWrite?: boolean;
  skipDeliver?: boolean;
}

const watchEngines = new WeakMap<ChannelLiveWatches, ReturnType<typeof mbt.liveWatchesCreate>>();

export class ChannelLiveWatches {
  private readonly engine = mbt.liveWatchesCreate();

  constructor(
    private readonly storage?: LiveWatchStorage,
    private readonly keepAlive?: (task: Promise<unknown>) => void,
  ) {
    watchEngines.set(this, this.engine);
  }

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
    if (Array.isArray(stored)) mbt.liveWatchesHydrateJson(this.engine, shieldJson(stored, "[]").json, now);
  }

  grant(watch: ChannelLiveWatch, now: number, options?: ChannelLiveWatchGrantOptions): boolean {
    const effect = mbt.liveWatchesGrant(this.engine, {
      channelId: watch.channelId, spaceId: watch.spaceId, userId: watch.userId,
      nowMs: now, watchTtlMs: CHANNEL_LIVE_WATCH_MS,
      hasAuthAt: options?.authAt !== undefined, authAt: options?.authAt ?? 0,
      hasLocalOnly: options?.localOnly !== undefined, localOnly: options?.localOnly ?? false,
      hasCanWrite: options?.canWrite !== undefined, canWrite: options?.canWrite ?? false,
    });
    if (!effect.granted) return false;
    if (effect.shouldPersist) this.persistEntries(effect.shouldDeleteStorage, effect.persistEntriesJson);
    return true;
  }

  has(channelId: string, userId: string, now: number): boolean {
    return mbt.liveWatchesHas(this.engine, channelId, userId, now);
  }

  canWrite(channelId: string, userId: string, now: number): boolean {
    return mbt.liveWatchesCanWrite(this.engine, channelId, userId, now);
  }

  canRenewLocally(channelId: string, userId: string, now: number): { spaceId: string; authAt: number } | undefined {
    const res = mbt.liveWatchesCanRenewLocally(this.engine, channelId, userId, now);
    return res.canRenew ? { spaceId: res.spaceId, authAt: res.authAt } : undefined;
  }

  watchers(channelId: string, now: number): string[] {
    return mbt.liveWatchesWatchers(this.engine, channelId, now);
  }

  remainingMs(channelId: string, now: number): number {
    return mbt.liveWatchesRemainingMs(this.engine, channelId, now);
  }

  forgetSpace(spaceId: string, now = Date.now()): void {
    const effect = mbt.liveWatchesForgetSpace(this.engine, spaceId, now);
    if (effect.changed) this.persistEntries(effect.shouldDeleteStorage, effect.persistEntriesJson);
  }

  private persistEntries(shouldDelete: boolean, entriesJson: string): void {
    if (!this.storage) return;
    const storage = this.storage;
    const entries = shouldDelete ? [] : (unshieldValue(JSON.parse(entriesJson), true) as unknown[]);
    const task = Promise.resolve()
      .then(async () => {
        if (!shouldDelete && entries.length > 0) await storage.put(LIVE_WATCHES_STORAGE_KEY, entries);
        else await storage.delete(LIVE_WATCHES_STORAGE_KEY);
      })
      .catch((error: unknown) => {
        console.warn("Live output watches could not be persisted", {
          errorCode: error instanceof Error ? error.name : "unknown",
        });
      });
    try { this.keepAlive?.(task); } catch { /* Inactive DO context during teardown. */ }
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

export class ChannelLiveOutput {
  private readonly watches: ChannelLiveWatches;
  private readonly watchEngine: ReturnType<typeof mbt.liveWatchesCreate>;
  private readonly engine = mbt.liveOutputCreate();
  private readonly agentStreams = new Map<string, AgentAttentionStreamHandle>();
  private hydrating = false;
  private scopedExtraRecipients: readonly string[] | undefined;
  private scopedEmittedCount = 0;
  private scopedPushAt = 0;

  constructor(private readonly ports: ChannelLiveOutputPorts) {
    this.watches = new ChannelLiveWatches(ports.storage, ports.keepAlive);
    this.watchEngine = watchEngines.get(this.watches)!;
  }

  async hydrate(now = Date.now(), liveInstanceIds?: ReadonlySet<string>): Promise<void> {
    await Promise.all([this.watches.hydrate(now), this.hydrateAgentAttention(liveInstanceIds)]);
  }

  snapshotFrames(channelId: string, now = Date.now()): ChannelLiveOutputFrame[] {
    const snapshot = this.activeWorkingPresence(channelId, now);
    const activeDrafts = this.activeLiveBlockDrafts(channelId, now);
    const blockSnapshots = mbt.liveOutputBlockStateSnapshotsJson(this.engine, channelId)
      .map((raw) => unshieldValue(JSON.parse(raw), true) as HumanChannelBlockStateMessage);
    if (snapshot.length === 0 && activeDrafts.length === 0 && blockSnapshots.length === 0) return [];
    return [
      ...snapshot.map((record): HumanWorkingPresenceMessage => ({ type: "working_presence", channelId, record })),
      ...activeDrafts.map((draft): HumanLiveBlockDraftMessage => ({ type: "channel_live_block_draft", channelId, draft })),
      ...blockSnapshots,
    ];
  }

  forgetBlockState(channelId: string, blockId: string): void {
    mbt.liveOutputForgetBlockState(this.engine, channelId, blockId);
  }

  publishBlockState(frame: HumanChannelBlockStateMessage, now = Date.now(), extraRecipients?: readonly string[]): void {
    const probe = mbt.liveOutputProbeBlockState(this.engine, frame.channelId, frame.blockId);
    const incomingIsDelta = typeof frame.append === "string" && typeof frame.body !== "string";
    const mergeAction = frame.status === "streaming"
      ? blockStreamMergeAction({
          hasLocal: probe.hasLocal, localEntity: probe.localEntity, localLive: probe.localLive,
          incomingEntity: frame.entityVersion, incomingLive: frame.liveRev,
          incomingIsDelta, incomingBaseLive: frame.baseLiveRev ?? 0,
        })
      : "ignore";
    const effect = mbt.liveOutputApplyBlockStateJson(
      this.engine, this.watchEngine, shieldJson(frame).json, mergeAction,
      probe.hadVisibleText, now, extraRecipients ? [...extraRecipients] : [],
    );
    if (effect.recipients.length > 0) this.broadcastToWatchers(effect.recipients, frame, effect.immediate);
  }

  grant(watch: ChannelLiveWatch, now = Date.now(), options?: ChannelLiveWatchGrantOptions): boolean {
    if (!this.watches.grant(watch, now, options)) return false;
    this.ports.want(watch.channelId, CHANNEL_LIVE_WATCH_MS);
    if (!options?.skipDeliver) {
      const frames = this.snapshotFrames(watch.channelId, now);
      if (frames.length > 0) this.deliverToUser(watch.userId, frames);
    }
    return true;
  }

  hasWatch(channelId: string, userId: string, now = Date.now()): boolean { return this.watches.has(channelId, userId, now); }
  canWrite(channelId: string, userId: string, now = Date.now()): boolean { return this.watches.canWrite(channelId, userId, now); }
  canRenewLocally(channelId: string, userId: string, now = Date.now()): { spaceId: string; authAt: number } | undefined {
    return this.watches.canRenewLocally(channelId, userId, now);
  }
  wantedForMs(channelId: string, now = Date.now()): number { return this.watches.remainingMs(channelId, now); }
  forgetSpace(spaceId: string, now = Date.now()): void { this.watches.forgetSpace(spaceId, now); }

  activeWorkingPresence(channelId: string, now = Date.now()): WorkingPresenceRecord[] {
    const active: WorkingPresenceRecord[] = [];
    for (const stream of this.agentStreams.values()) {
      const locus = stream.current();
      if (!locus) continue;
      if (locus.container.kind === "channel" && locus.container.id === channelId) {
        active.push(locusToWorkingPresenceRecord(locus));
      } else if (locus.container.kind === "page" && locus.verb !== "idle" &&
        mbt.liveOutputGetAgentHostChannel(this.engine, locus.actor.id) === channelId) {
        active.push({ ...locusToWorkingPresenceRecord(locus), targetPageId: locus.container.id });
      }
    }
    for (const raw of mbt.liveOutputActiveHumanPresenceJson(this.engine, channelId, now)) {
      active.push(unshieldValue(JSON.parse(raw), true) as WorkingPresenceRecord);
    }
    return active;
  }

  private collectExpiredDraftKeys(channelId: string, now: number): string[] {
    return mbt.liveOutputListDraftsForExpiry(this.engine, channelId)
      .filter((p) => liveDraftIsExpired(now, p.updatedAt, p.expiresAt, LIVE_BLOCK_DRAFT_TTL_MS))
      .map((p) => p.key);
  }

  activeLiveBlockDrafts(channelId: string, now = Date.now()): LiveBlockDraftRecord[] {
    return mbt.liveOutputActiveDraftsJson(this.engine, channelId, this.collectExpiredDraftKeys(channelId, now))
      .map((raw) => unshieldValue(JSON.parse(raw), true) as LiveBlockDraftRecord);
  }

  activeHumanEditingBlockIds(channelId: string, now = Date.now()): string[] {
    return mbt.liveOutputActiveHumanEditingBlockIds(this.engine, channelId, now, this.collectExpiredDraftKeys(channelId, now));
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
    const srcShield = shieldJson(source);
    const frameShield = shieldJson(frame);
    const prevJson = prevLocus ? shieldJson(prevLocus).json : "";
    const pre = mbt.liveOutputPrePlanFrameJson(this.engine, srcShield.json, frameShield.json, prevJson);
    const targetMode = attentionLiveFrameTargetMode({
      hasStructuralTarget: pre.hasStructuralTarget, hasWorkingPresenceBlock: pre.hasWorkingPresenceBlock,
      hasAttentionAnchor: pre.hasAttentionAnchor, wpMatchesWorkBlock: pre.wpMatchesWorkBlock,
      wpMatchesActiveTrigger: pre.wpMatchesActiveTrigger, isWritingFrame: pre.isWritingFrame,
    });
    const sanitized = mbt.liveOutputSanitizeFrameJson(this.engine, srcShield.json, frameShield.json, pre, targetMode, prevLocus?.verb ?? "");
    const effectiveFrame = unshieldValue(JSON.parse(sanitized.effectiveFrameJson), frameShield.shielded) as LiveOutputFrame;
    const derived = workingPresenceFromLiveFrame({ ...effectiveFrame, instanceId: source.instanceId }, now, source.actorName);
    const derivedShield = shieldJson(derived);
    const decision = mbt.liveOutputBuildFrameAttention(
      Boolean(source.preserveWaiting), pre.prevSameChannel, prevLocus?.verb ?? "",
      source.channelId, sanitized, derivedShield.json, now,
    );
    const current = decision.keepWaiting
      ? prevLocus!
      : this.pushAgentAttention(
          source.instanceId,
          unshieldValue(JSON.parse(decision.attentionInputJson), derivedShield.shielded) as AgentAttentionInput,
        ).current;
    const watchers = this.watches.watchers(source.channelId, now);
    if (watchers.length === 0) return;
    const liveJson = mbt.liveOutputBuildInstanceLiveJson(
      sanitized.effectiveFrameJson, source.instanceId, source.actorName ?? "",
      current !== null, current?.verb ?? "", current?.since ?? 0,
    );
    this.broadcastToWatchers(watchers, unshieldValue(JSON.parse(liveJson), frameShield.shielded) as HumanInstanceLiveMessage);
  }

  private agentActorOf(source: { instanceId: string; actorName?: string }): WorkingPresenceRecord["actor"] {
    return { kind: "agent", id: source.instanceId, ...(source.actorName ? { name: source.actorName } : {}) };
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
        const evShield = shieldJson(event);
        const route = mbt.liveOutputRouteAttentionEventJson(
          this.engine, this.watchEngine, instanceId, evShield.json,
          stream!.current() !== null, this.scopedPushAt || Date.now(),
          this.scopedExtraRecipients ? [...this.scopedExtraRecipients] : [],
        );
        if (route.shouldBroadcast) {
          this.broadcastToWatchers(route.recipients, unshieldValue(JSON.parse(route.frameJson), evShield.shielded) as HumanWorkingPresenceMessage);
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
    if (current === null) this.agentStreams.delete(instanceId);
    mbt.liveOutputSyncAgentLocus(
      this.engine, instanceId, current !== null,
      current?.container.kind ?? "", current?.container.id ?? "", current?.blockId ?? "",
      current?.charOffset !== undefined, current?.charOffset ?? 0,
      current?.charEnd !== undefined, current?.charEnd ?? 0,
    );
    if (emitted && !this.hydrating) this.persistAgentAttention();
    return { emitted, current };
  }

  private async hydrateAgentAttention(liveInstanceIds?: ReadonlySet<string>): Promise<void> {
    const storage = this.ports.storage;
    if (!storage || typeof storage.get !== "function") return;
    let stored: unknown;
    try { stored = await storage.get(LIVE_AGENT_ATTENTION_STORAGE_KEY); } catch (error: unknown) {
      console.warn("Live agent attention could not be restored from storage", { errorCode: error instanceof Error ? error.name : "unknown" });
      return;
    }
    if (!Array.isArray(stored)) return;
    let anyShielded = false;
    const entriesJson: string[] = [];
    const parsedJson: string[] = [];
    for (const entry of stored) {
      const e = shieldJson(entry);
      if (e.shielded) anyShielded = true;
      entriesJson.push(e.json);
      const parsed = isPlainRecord(entry) ? parseWorkingPresenceRecord(entry) : undefined;
      const p = parsed ? shieldJson(parsed) : { json: "", shielded: false };
      if (p.shielded) anyShielded = true;
      parsedJson.push(p.json);
    }
    const plan = mbt.liveOutputPlanHydrateAttention(
      entriesJson, parsedJson, liveInstanceIds !== undefined, liveInstanceIds ? [...liveInstanceIds] : [],
    );
    this.hydrating = true;
    try {
      for (const item of plan.items) {
        if (item.hostChannelId) mbt.liveOutputSetAgentHostChannel(this.engine, item.instanceId, item.hostChannelId);
        this.pushAgentAttention(item.instanceId, unshieldValue(JSON.parse(item.attentionInputJson), anyShielded) as AgentAttentionInput);
      }
    } finally { this.hydrating = false; }
    if (plan.pruned) this.persistAgentAttention();
  }

  private persistAgentAttention(): void {
    const storage = this.ports.storage;
    if (!storage || typeof storage.put !== "function") return;
    const entries: AttentionLocus[] = [];
    for (const stream of this.agentStreams.values()) {
      const locus = stream.current();
      if (locus) entries.push(locus);
      if (entries.length >= MAX_STORED_AGENT_ATTENTION) break;
    }
    const task = Promise.resolve()
      .then(async () => {
        if (entries.length > 0) await storage.put(LIVE_AGENT_ATTENTION_STORAGE_KEY, entries);
        else if (typeof storage.delete === "function") await storage.delete(LIVE_AGENT_ATTENTION_STORAGE_KEY);
        else await storage.put(LIVE_AGENT_ATTENTION_STORAGE_KEY, []);
      })
      .catch((error: unknown) => {
        console.warn("Live agent attention could not be persisted", { errorCode: error instanceof Error ? error.name : "unknown" });
      });
    try { this.ports.keepAlive?.(task); } catch { /* Inactive DO context during teardown. */ }
  }

  updateAgentWaiting(
    source: { instanceId: string; channelId: string; actorName?: string },
    waiting: AgentRuntimeWaiting,
    options?: { blockId?: string; waitingOn?: WorkingPresenceWaitingOn; object?: string },
    now = Date.now(),
  ): WorkingPresenceRecord {
    const actor = this.agentActorOf(source);
    const record = workingPresenceFromRuntimeWaiting(actor, waiting, options);
    mbt.liveOutputSetAgentHostChannel(this.engine, source.instanceId, source.channelId);
    const { current } = this.pushAgentAttention(source.instanceId, {
      kind: "focus", actor, container: { kind: "channel", id: source.channelId },
      ...(record.blockId ? { blockId: record.blockId } : {}), verb: "waiting",
      ...(record.object ? { object: record.object } : {}),
      ...(record.waitingOn ? { waitingOn: record.waitingOn } : {}),
      explicitSince: record.since, at: now,
    });
    return current ? locusToWorkingPresenceRecord(current) : record;
  }

  updateAgentAttention(
    source: { instanceId: string; containerKind?: "channel" | "page"; containerId?: string; channelId?: string; hostChannelId?: string; actorName?: string },
    input: { blockId: string; charOffset?: number; charEnd?: number; verb: "reading" | "editing" | "writing"; source: "work_delivery" | "explicit_read" | "explicit_write"; object?: string },
    now = Date.now(),
    extraRecipients?: readonly string[],
  ): WorkingPresenceRecord | undefined {
    const objShield = input.object ? shieldJson(input.object) : { json: "\"\"", shielded: false };
    const focusJson = mbt.liveOutputBuildAgentFocusJson(
      this.engine, source.instanceId, source.actorName ?? "",
      source.containerKind ?? "channel", source.containerId ?? source.channelId ?? "",
      source.hostChannelId ?? "", input.blockId,
      input.charOffset !== undefined, input.charOffset ?? 0,
      input.charEnd !== undefined, input.charEnd ?? 0,
      input.verb, input.object ? (JSON.parse(objShield.json) as string) : "", now,
    );
    if (!focusJson) return undefined;
    const { emitted, current } = this.pushAgentAttention(
      source.instanceId, unshieldValue(JSON.parse(focusJson), objShield.shielded) as AgentAttentionInput, extraRecipients,
    );
    return emitted && current ? locusToWorkingPresenceRecord(current) : undefined;
  }

  agentTrace(instanceId: string): { containerKind: "channel" | "page"; containerId: string; blockId?: string } | undefined {
    const locus = this.agentStreams.get(instanceId)?.current();
    return locus ? { containerKind: locus.container.kind, containerId: locus.container.id, ...(locus.blockId ? { blockId: locus.blockId } : {}) } : undefined;
  }

  agentAttentionVerb(instanceId: string): WorkingPresenceRecord["verb"] | undefined {
    return this.agentStreams.get(instanceId)?.current()?.verb;
  }

  agentChannelAnchor(instanceId: string, channelId?: string): AgentChannelAnchor | undefined {
    const v = mbt.liveOutputGetAgentAnchor(this.engine, instanceId, channelId ?? "");
    return v.found ? { channelId: v.channelId, blockId: v.blockId, ...(v.hasCharOffset ? { charOffset: v.charOffset } : {}), ...(v.hasCharEnd ? { charEnd: v.charEnd } : {}) } : undefined;
  }

  seedAgentResting(source: { instanceId: string; channelId: string; actorName?: string; blockId?: string }, now = Date.now()): void {
    const plan = mbt.liveOutputPlanSeedResting(
      this.engine, source.instanceId, source.channelId, source.actorName ?? "",
      source.blockId ?? "", this.agentStreams.has(source.instanceId), now,
    );
    if (plan.shouldPush) this.pushAgentAttention(source.instanceId, JSON.parse(plan.attentionInputJson) as AgentAttentionInput);
  }

  clearAgent(instanceId: string, channelId: string, now = Date.now(), options?: { preserveRestingTrace?: boolean }): void {
    const prev = this.agentStreams.get(instanceId)?.current();
    const plan = mbt.liveOutputPlanClearAgent(
      this.engine, instanceId, channelId, Boolean(options?.preserveRestingTrace),
      prev != null, prev?.container.kind ?? "", prev?.container.id ?? "", now,
    );
    if (plan.shouldPush) this.pushAgentAttention(instanceId, JSON.parse(plan.attentionInputJson) as AgentAttentionInput);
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
    const actorKey = workingPresenceActorKey({ kind: "user", id: source.userId });
    const prev = mbt.liveOutputProbePrevHumanPresence(this.engine, source.channelId, actorKey);
    const resolvedSince = attentionResolvePhaseSince({
      hasPrev: prev.hasPrev, sameContainer: prev.hasPrev, prevVerb: prev.verb, nextVerb: input.verb,
      sameObject: prev.hasPrev && (prev.hasObject ? prev.object : undefined) === (input.verb === "idle" ? undefined : input.object),
      prevSince: prev.since, ...(input.since !== undefined ? { explicitSince: input.since } : {}), at: now,
    });
    const srcShield = shieldJson(source);
    const inpShield = shieldJson(input);
    const effect = mbt.liveOutputApplyHumanPresenceJson(
      this.engine, this.watchEngine, srcShield.json, inpShield.json, actorKey,
      resolvedSince, HUMAN_WORKING_PRESENCE_TTL_MS, now, extraRecipients ? [...extraRecipients] : [],
    );
    const shielded = srcShield.shielded || inpShield.shielded;
    if (effect.recipients.length > 0) {
      this.broadcastToWatchers(effect.recipients, unshieldValue(JSON.parse(effect.frameJson), shielded) as HumanWorkingPresenceMessage);
    }
    return unshieldValue(JSON.parse(effect.recordJson), shielded) as WorkingPresenceRecord;
  }

  updateHumanLiveBlockDraft(
    source: { userId: string; userName?: string; channelId: string },
    input: LiveBlockDraftInput,
    now = Date.now(),
    extraRecipients?: readonly string[],
  ): LiveBlockDraftRecord {
    const srcShield = shieldJson(source);
    const inpShield = shieldJson(input);
    const effect = mbt.liveOutputApplyHumanDraftJson(
      this.engine, this.watchEngine, srcShield.json, inpShield.json,
      liveBlockDraftKey(source.userId, input.draftId), LIVE_BLOCK_DRAFT_TTL_MS, now,
      this.collectExpiredDraftKeys(source.channelId, now), extraRecipients ? [...extraRecipients] : [],
    );
    const shielded = srcShield.shielded || inpShield.shielded;
    if (effect.recipients.length > 0) {
      this.broadcastToWatchers(effect.recipients, unshieldValue(JSON.parse(effect.frameJson), shielded) as HumanLiveBlockDraftMessage);
    }
    if (effect.presenceAction === "set_editing" && effect.presenceBlockId) {
      this.updateHumanPresence(source, { verb: "editing", blockId: effect.presenceBlockId }, now, extraRecipients);
    } else if (effect.presenceAction === "release_editing" && effect.presenceBlockId) {
      this.maybeReleaseEditingPresence(source, effect.presenceBlockId, now, extraRecipients);
    }
    return unshieldValue(JSON.parse(effect.recordJson), shielded) as LiveBlockDraftRecord;
  }

  clearHumanLiveBlockDrafts(
    userId: string,
    now = Date.now(),
    extraRecipientsForChannel?: (channelId: string) => readonly string[] | undefined,
  ): void {
    for (const entry of mbt.liveOutputClearHumanDrafts(this.engine, userId, now)) {
      const extra = extraRecipientsForChannel?.(entry.channelId);
      const recipients = mbt.liveOutputMergeRecipients(this.watches.watchers(entry.channelId, now), extra ? [...extra] : []);
      for (let i = 0; i < entry.clearedFramesJson.length; i += 1) {
        if (recipients.length > 0) {
          this.broadcastToWatchers(recipients, unshieldValue(JSON.parse(entry.clearedFramesJson[i]!), true) as HumanLiveBlockDraftMessage);
        }
        const userName = entry.releasedUserNames[i];
        this.maybeReleaseEditingPresence(
          { userId, ...(userName ? { userName } : {}), channelId: entry.channelId },
          entry.releasedBlockIds[i] || undefined, now, extra,
        );
      }
    }
  }

  clearHumanLiveBlockDraftForCommit(
    channelId: string,
    userId: string,
    target: { mode: "edit"; blockId: string } | { mode: "insert"; afterBlockId?: string; underBlockId?: string },
    now = Date.now(),
    extraRecipients?: readonly string[],
  ): void {
    const effect = mbt.liveOutputClearHumanDraftForCommit(
      this.engine, this.watchEngine, channelId, userId, target.mode,
      target.mode === "edit" ? target.blockId : "",
      target.mode === "insert" ? (target.afterBlockId ?? "") : "",
      target.mode === "insert" ? (target.underBlockId ?? "") : "",
      now, extraRecipients ? [...extraRecipients] : [],
    );
    for (let i = 0; i < effect.clearedFramesJson.length; i += 1) {
      if (effect.recipients.length > 0) {
        this.broadcastToWatchers(effect.recipients, unshieldValue(JSON.parse(effect.clearedFramesJson[i]!), true) as HumanLiveBlockDraftMessage);
      }
      const userName = effect.releasedUserNames[i];
      this.maybeReleaseEditingPresence(
        { userId, ...(userName ? { userName } : {}), channelId },
        effect.releasedBlockIds[i] || undefined, now, extraRecipients,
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
    const actorKey = workingPresenceActorKey({ kind: "user", id: source.userId });
    if (mbt.liveOutputShouldReleaseEditing(this.engine, source.channelId, source.userId, actorKey, blockId, this.collectExpiredDraftKeys(source.channelId, now))) {
      this.updateHumanPresence(source, { verb: "idle" }, now, extraRecipients);
    }
  }

  private broadcastToWatchers(watchers: readonly string[], message: ChannelLiveOutputFrame, immediate = false): void {
    let encoded: string | undefined;
    for (const userId of watchers) {
      if (this.ports.remote?.holds(userId)) {
        const wire = encoded ??= JSON.stringify(message);
        if (immediate && this.ports.remote.deliverImmediate) this.ports.remote.deliverImmediate(userId, [wire]);
        else this.ports.remote.deliver(userId, wire);
      } else {
        this.ports.deliverLocal(userId, [message]);
      }
    }
  }

  private deliverToUser(userId: string, frames: readonly ChannelLiveOutputFrame[]): void {
    if (this.ports.remote?.holds(userId)) {
      const encoded = frames.map((f) => JSON.stringify(f));
      if (this.ports.remote.deliverImmediate) this.ports.remote.deliverImmediate(userId, encoded);
      else for (const f of encoded) this.ports.remote.deliver(userId, f);
    } else {
      this.ports.deliverLocal(userId, frames);
    }
  }

  private drop(reason: "wrongChannel" | "invalid", now: number): void {
    const effect = mbt.liveOutputRecordDrop(this.engine, reason, now);
    if (effect.shouldReport) console.warn("Live output frames dropped", { wrongChannel: effect.wrongChannel, invalid: effect.invalid });
  }
}

export function parseLiveOutputFrame(value: unknown): LiveOutputFrame | undefined {
  if (!isPlainRecord(value)) return undefined;
  if (typeof value.phaseSince === "number" && !Number.isFinite(value.phaseSince)) return undefined;
  const rawWp = value.workingPresence ?? undefined;
  const parsedWp = rawWp !== undefined ? parseWorkingPresenceInput(rawWp) : undefined;
  const wpShield = parsedWp ? shieldJson(parsedWp) : { json: "", shielded: false };
  const rawShield = shieldJson(value);
  const parsed = mbt.parseLiveOutputFrameJson({
    rawJson: rawShield.json, appendMaxChars: LIVE_OUTPUT_APPEND_MAX_CHARS,
    toolDetailMaxChars: LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS, toolDiffMaxChars: LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS,
    hasWorkingPresence: rawWp !== undefined, workingPresenceValid: rawWp === undefined || Boolean(parsedWp),
    workingPresenceJson: wpShield.json,
  });
  return parsed.valid ? (unshieldValue(JSON.parse(parsed.frameJson), rawShield.shielded || wpShield.shielded) as LiveOutputFrame) : undefined;
}

export function parseChannelLiveWatch(value: unknown): ChannelLiveWatch | undefined {
  if (!isPlainRecord(value)) return undefined;
  const parsed = mbt.parseChannelLiveWatchJson(shieldJson(value).json);
  return parsed.valid ? { channelId: parsed.channelId, spaceId: parsed.spaceId, userId: parsed.userId } : undefined;
}

export function boundedText(value: unknown, limit: number): value is string {
  return typeof value === "string" && mbt.boundedTextCheck(value, limit);
}
