"use client";

import { createContext, useCallback, useContext, useRef, useSyncExternalStore } from "react";
import { isLiveChannel, presenceInstanceId, sameValue, type AgentInstancePresence, type HumanPresence, type ObservabilityEvent, type ChannelSnapshot, type LiveChannel,
  type PresenceInstanceId } from "@xmatrix/protocol";
import type { RealtimeCollection } from "./realtime-collection";

/** What a live read needs: each Channel as it stands now, its Instances included. */
export type LiveChannelSource = Pick<RealtimeCollection<LiveChannel>, "get" | "subscribeKey" | "getSnapshot" | "subscribe">;
export const RealtimeChannelsContext = createContext<LiveChannelSource | null>(null);
export type ChannelEventView = { id: string; events: readonly ObservabilityEvent[] };
export const RealtimeEventsContext = createContext<RealtimeCollection<ChannelEventView> | null>(null);

const noSubscription = () => () => {};
const NO_CHANNELS: LiveChannel[] = [];
const wholeChannel = (channel: LiveChannel | null) => channel;

const unplacedViews = new WeakMap<ChannelSnapshot, LiveChannel>();
/** A Channel the live store does not hold. A decoded Channel (a preview, a
 * test) keeps its Instances; of a list copy none is known here. */
function withoutInstances(channel: ChannelSnapshot): LiveChannel {
  if (isLiveChannel(channel)) return channel;
  let view = unplacedViews.get(channel);
  if (!view) {
    view = { ...channel, presence: channel.presence ? { ...channel.presence, instances: new Map() } : undefined };
    unplacedViews.set(channel, view);
  }
  return view;
}

function useRealtimeChannelSnapshot<T>(channel: ChannelSnapshot | null, id: string,
  source: LiveChannelSource | undefined, select: (channel: LiveChannel | null) => T, active = true) {
  const context = useContext(RealtimeChannelsContext);
  const store = source ?? context;
  const held = useRef<{ has: boolean; value: T }>({ has: false, value: undefined as T });
  const subscribe = useCallback((notify: () => void) => (
    active ? (store?.subscribeKey(id, notify) ?? noSubscription()) : noSubscription()
  ), [active, store, id]);
  const snapshot = useCallback(() => {
    if (!active && held.current.has) return held.current.value;
    const value = select(store?.get(id) ?? (channel && withoutInstances(channel)));
    held.current = { has: true, value };
    return value;
  }, [active, store, id, channel, select]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** A mounted row subscribes to its Channel, including reports that reach it
 * under an Instance id rather than the catalog's member id. Pass `active = false`
 * for offscreen panes so background tabs do not re-render while hidden. */
export function useRealtimeChannel(channel: ChannelSnapshot | null, id = channel?.id ?? "",
  source?: LiveChannelSource, active = true) {
  return useRealtimeChannelSnapshot(channel, id, source, wholeChannel, active);
}

/** Primitive selections stay stable when unrelated live fields change. */
export function useRealtimeChannelValue<T extends string | number | boolean | null | undefined>(
  channel: ChannelSnapshot | null, select: (channel: LiveChannel | null) => T,
  source?: LiveChannelSource,
) {
  return useRealtimeChannelSnapshot(channel, channel?.id ?? "", source, select);
}

/** Who wrote a message: name, registration and machine only. Nothing here
 * moves with a rest, an absence or a reconnect; the first sighting's time
 * stands in for the required timestamps. */
function senderIdentity(instance: AgentInstancePresence, seenAt: string): AgentInstancePresence {
  const { id, channelId, channelInstanceId, label, agentName, registration, email,
    hostName, hostId, hostname, machineId, cwd, workspaceName, repository } = instance;
  return { id, channelId, channelInstanceId, label, agentName, registration, email,
    hostName, hostId, hostname, machineId, cwd, workspaceName, repository,
    connectedAt: seenAt, lastSeenAt: seenAt, status: "online" };
}

type IdentityView = { channel: ChannelSnapshot; instances: ReadonlyMap<PresenceInstanceId, AgentInstancePresence>;
  view: LiveChannel };
type Identities = (live: LiveChannel | null, prior: IdentityView | null) => Map<PresenceInstanceId, AgentInstancePresence>;

/** The list copy with these identities as its Instances; the prior view while they say the same. */
function identityView(channel: ChannelSnapshot, live: LiveChannel | null, held: IdentityView | null,
  identities: Identities): IdentityView {
  const prior = held?.channel.id === channel.id ? held : null;
  const next = identities(live, prior);
  const instances = prior && sameValue(prior.instances, next) ? prior.instances : next;
  if (prior && prior.channel === channel && prior.instances === instances) return prior;
  return { channel, instances, view: { ...channel, presence: { channelId: channel.id,
    humans: channel.presence?.humans ?? new Map(), instances,
    ...(channel.presence?.humansCovered === false ? { humansCovered: false as const } : {}) } } };
}

/** An Instance as the composer reads it: everything it advertises (commands,
 * parameters, models, effort, capabilities) and its busy/idle/offline status,
 * without the fields that move while it works (activity, intent, files, heartbeat). */
export function composerInstance(instance: AgentInstancePresence): AgentInstancePresence {
  return { ...instance, activity: undefined, intent: undefined, files: undefined, lastSeenAt: instance.connectedAt };
}

/**
 * True when two snapshots of a Channel carry identical composer-facing metadata
 * (identity, visibility, membership, metadata, and durable member presence),
 * ignoring volatile message/read counters (`messageCount`, `historyHeadSequence`,
 * `lastMessageSequence`, `lastMessage`, `updatedAt`, `readSequence`,
 * `memberReadSequences`, `attention`, `freshInkReadState`).
 */
export function sameComposerChannelMetadata(
  a: ChannelSnapshot | null | undefined,
  b: ChannelSnapshot | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id
    && a.spaceId === b.spaceId
    && a.name === b.name
    && a.publicId === b.publicId
    && a.publicSlug === b.publicSlug
    && a.published === b.published
    && a.topic === b.topic
    && a.summary === b.summary
    && a.mode === b.mode
    && a.createdBy === b.createdBy
    && a.createdAt === b.createdAt
    && sameValue(a.createdByAgent, b.createdByAgent)
    && sameValue(a.visibleHumanMemberIds, b.visibleHumanMemberIds)
    && sameValue(a.metadata, b.metadata)
  );
}

/**
 * The Channel as the composer needs it: who is here and whether each Instance
 * is busy, idle or offline, without live activity/intent/heartbeat updates.
 * Streaming agent activity therefore never re-renders the editor while typing.
 */
export function useChannelForComposer(channel: ChannelSnapshot | null,
  source?: LiveChannelSource): LiveChannel | null {
  const held = useRef<{
    channel: ChannelSnapshot;
    humans: ReadonlyMap<string, HumanPresence>;
    instances: ReadonlyMap<PresenceInstanceId, AgentInstancePresence>;
    view: LiveChannel;
  } | null>(null);
  const select = useCallback((live: LiveChannel | null): LiveChannel | null => {
    if (!channel) return null;
    const prior = held.current?.channel.id === channel.id ? held.current : null;
    const rawHumans = live?.presence?.humans ?? channel.presence?.humans ?? new Map<string, HumanPresence>();
    const humans = prior && sameValue(prior.humans, rawHumans) ? prior.humans : rawHumans;
    const rawInstances = new Map([...live?.presence?.instances ?? []]
      .map(([id, instance]) => [id, composerInstance(instance)]));
    const instances = prior && sameValue(prior.instances, rawInstances) ? prior.instances : rawInstances;
    if (
      prior
      && sameComposerChannelMetadata(prior.channel, channel)
      && prior.humans === humans
      && prior.instances === instances
    ) {
      return prior.view;
    }
    const view: LiveChannel = {
      ...channel,
      presence: {
        channelId: channel.id,
        humans,
        instances,
        ...(channel.presence?.humansCovered === false ? { humansCovered: false as const } : {}),
      },
    };
    held.current = { channel, humans, instances, view };
    return view;
  }, [channel]);
  return useRealtimeChannelSnapshot(channel, channel?.id ?? "", source, select);
}

/**
 * The Channel as the right-hand details rail needs it: live presence (including
 * status, activity, intent, files, rest, goal, model, effort) and durable channel
 * metadata/summary state, without waking synchronously on every incoming message's
 * `lastMessage` / `messageCount` / `updatedAt` / `instance.lastSeenAt` bump.
 */
function sameDetailsChannelMetadata(
  a: ChannelSnapshot | null | undefined,
  b: ChannelSnapshot | null | undefined,
): boolean {
  if (!sameComposerChannelMetadata(a, b)) return false;
  if (!a || !b) return a === b;
  if (!sameValue(a.summarySource, b.summarySource)) return false;
  if (!sameValue(a.contentAuthority, b.contentAuthority)) return false;
  const aSummaryBehind = Boolean(
    a.summarySource?.throughSequence && (a.historyHeadSequence ?? 0) > a.summarySource.throughSequence,
  );
  const bSummaryBehind = Boolean(
    b.summarySource?.throughSequence && (b.historyHeadSequence ?? 0) > b.summarySource.throughSequence,
  );
  return aSummaryBehind === bSummaryBehind;
}

export function useChannelForDetails(
  channel: ChannelSnapshot | null,
  source?: LiveChannelSource,
): LiveChannel | null {
  const held = useRef<{
    channel: ChannelSnapshot;
    humans: ReadonlyMap<string, HumanPresence>;
    instances: ReadonlyMap<PresenceInstanceId, AgentInstancePresence>;
    view: LiveChannel;
  } | null>(null);
  const select = useCallback((live: LiveChannel | null): LiveChannel | null => {
    if (!channel) return null;
    const prior = held.current?.channel.id === channel.id ? held.current : null;
    const rawHumans = live?.presence?.humans ?? channel.presence?.humans ?? new Map<string, HumanPresence>();
    const humans = prior && sameValue(prior.humans, rawHumans) ? prior.humans : rawHumans;
    const rawInstances = new Map(
      [...live?.presence?.instances ?? []].map(([id, instance]) => [
        id,
        instance.lastSeenAt === instance.connectedAt ? instance : { ...instance, lastSeenAt: instance.connectedAt },
      ]),
    );
    const instances = prior && sameValue(prior.instances, rawInstances) ? prior.instances : rawInstances;
    if (
      prior
      && sameDetailsChannelMetadata(prior.channel, channel)
      && prior.humans === humans
      && prior.instances === instances
    ) {
      return prior.view;
    }
    const view: LiveChannel = {
      ...channel,
      presence: {
        channelId: channel.id,
        humans,
        instances,
        ...(channel.presence?.humansCovered === false ? { humansCovered: false as const } : {}),
      },
    };
    held.current = { channel, humans, instances, view };
    return view;
  }, [channel]);
  return useRealtimeChannelSnapshot(channel, channel?.id ?? "", source, select);
}

const senderIdentities: Identities = (live, prior) => {
  // Present Instances first: a sender matched by email or label alone resolves
  // to one still here before one that has left.
  const present = live?.presence?.instances ?? new Map<PresenceInstanceId, AgentInstancePresence>();
  const next = new Map([...present].map(([id, instance]) =>
    [id, senderIdentity(instance, prior?.instances.get(id)?.connectedAt ?? instance.connectedAt)]));
  for (const [id, identity] of prior?.instances ?? []) if (!next.has(id)) next.set(id, identity);
  return next;
};

/**
 * Who has written in a Channel, for the rows that name them: every Instance
 * seen while it is open, kept after it leaves (its messages still name it),
 * without status, rest or connection time. It is read when rows are built and
 * never subscribed: a new sender's own message rebuilds the rows, so no
 * report, rest, reconnect or absence re-renders what holds them.
 */
export function createSenderDirectory() {
  let held: IdentityView | null = null;
  return {
    read(channel: ChannelSnapshot | null, live: LiveChannel | undefined): LiveChannel | null {
      if (!channel) return null;
      held = identityView(channel, live ?? null, held, senderIdentities);
      return held.view;
    },
    /** Whether the last read named this Instance in this Channel. */
    knows(channelId: string, instanceId: string): boolean {
      return held?.channel.id === channelId && held.instances.has(presenceInstanceId(instanceId));
    },
  };
}

/**
 * What select reads from each of a set of live Channels. A report reaches the
 * reader only when it changes a selection, so select should keep to what is
 * drawn (an Agent's status, not its activity).
 */
export function useRealtimeChannelsSelection<T>(ids: readonly string[],
  select: (channel: LiveChannel | undefined) => T): (id: string) => T | undefined {
  const store = useContext(RealtimeChannelsContext);
  const key = [...new Set(ids)].sort().join("\n");
  const held = useRef<{ key: string; select: typeof select; values: ReadonlyMap<string, T>;
    read: (id: string) => T | undefined } | null>(null);
  const subscribe = useCallback((notify: () => void) => {
    if (!store || !key) return noSubscription();
    const offs = key.split("\n").map(id => store.subscribeKey(id, notify));
    return () => { for (const off of offs) off(); };
  }, [store, key]);
  const snapshot = useCallback(() => {
    const values = new Map((key ? key.split("\n") : []).map(id => [id, select(store?.get(id))]));
    const prior = held.current;
    if (prior && prior.key === key && prior.select === select && sameValue(prior.values, values)) return prior.read;
    const read = (id: string) => values.get(id);
    held.current = { key, select, values, read };
    return read;
  }, [store, key, select]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Projected view over all live Channels. Only re-renders when `equal` says
 * the projected value changed, and pauses completely when `active = false`. */
export function useLiveChannelsSelection<T>(
  select: (channels: readonly LiveChannel[]) => T,
  equal: (left: T, right: T) => boolean,
  active = true,
): T {
  const store = useContext(RealtimeChannelsContext);
  const held = useRef<{
    has: boolean;
    channels: readonly LiveChannel[] | null;
    select: ((channels: readonly LiveChannel[]) => T) | null;
    value: T;
  }>({
    has: false,
    channels: null,
    select: null,
    value: undefined as T,
  });
  const subscribe = useCallback((notify: () => void) => (
    active && store ? store.subscribe(notify) : noSubscription()
  ), [active, store]);
  const snapshot = useCallback(() => {
    if (!active && held.current.has) return held.current.value;
    const channels = store ? store.getSnapshot() : NO_CHANNELS;
    if (held.current.has && held.current.channels === channels && held.current.select === select) return held.current.value;
    const next = select(channels);
    if (held.current.has && equal(held.current.value, next)) {
      held.current = { has: true, channels, select, value: held.current.value };
      return held.current.value;
    }
    held.current = { has: true, channels, select, value: next };
    return next;
  }, [active, store, select, equal]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
