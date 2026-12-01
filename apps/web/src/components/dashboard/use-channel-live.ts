"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { isLiveAgentStatus, type ChannelSnapshot, type LiveChannel } from "@xmatrix/protocol";
import type { ChannelLive } from "./channel-live";
import type { InstanceLiveProgress, LiveReplyRef, LiveWorkRef } from "./instance-live-state";
import type { InstanceLiveStore } from "./instance-live-store";
import { useRealtimeChannelValue, type LiveChannelSource } from "./realtime-channels";

/** What the Channel on screen's Instances are writing now (instance-live-store.ts). Absent outside the workspace shell. */
export const InstanceLiveContext = createContext<InstanceLiveStore | null>(null);

const noSubscription = () => () => {};

function liveInstanceIds(channel: LiveChannel | null): string {
  return [...(channel?.presence?.instances.values() ?? [])]
    .filter((instance) => isLiveAgentStatus(instance.status)).map((instance) => instance.id).sort().join("\n");
}

/**
 * Tells the shell's live output what only the page knows: whether it is
 * visible, and which Instances of the open Channel are live. The watch is
 * asked for, renewed and dropped from these (channel-live-watch.ts).
 */
export function useChannelLiveWatch(live: ChannelLive, channel: ChannelSnapshot | null, source: LiveChannelSource): void {
  const channelId = channel?.id ?? null;
  const ids = useRealtimeChannelValue(channel, liveInstanceIds, source);
  useEffect(() => {
    live.instances(channelId, new Set(ids ? ids.split("\n") : []));
  }, [live, channelId, ids]);
  useEffect(() => {
    const sync = () => live.visible(document.visibilityState === "visible");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [live]);
}

/** The replies being written in the open Channel. The same array until one begins or ends. */
export function useLiveReplies(store: InstanceLiveStore): readonly LiveReplyRef[] {
  return useSyncExternalStore(store.subscribe, store.replies, store.replies);
}

/** The Instances at work in the open Channel that are not writing a reply. The same array until that changes. */
export function useLiveWork(store: InstanceLiveStore): readonly LiveWorkRef[] {
  return useSyncExternalStore(store.subscribe, store.work, store.work);
}

/** What an Instance's work row says now: its step and how far the stretch has come. */
export function useInstanceLiveProgress(instanceId: string | undefined): InstanceLiveProgress | undefined {
  const store = useContext(InstanceLiveContext);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(notify) ?? noSubscription(), [store]);
  const snapshot = useCallback(() => (store && instanceId ? store.progress(instanceId) : undefined), [store, instanceId]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/**
 * The Instances whose work the timeline draws now, one id per line: those at
 * work and those writing a reply. The dock leaves these to the timeline.
 */
export function useTimelineLiveInstanceIds(): string {
  const store = useContext(InstanceLiveContext);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(notify) ?? noSubscription(), [store]);
  const snapshot = useCallback(() => (store
    ? [...new Set([...store.work().map((entry) => entry.instanceId), ...store.replies().map((reply) => reply.instanceId)])].sort().join("\n")
    : ""), [store]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

function useInstanceLiveValue(read: (store: InstanceLiveStore) => string | undefined): string | undefined {
  const store = useContext(InstanceLiveContext);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(notify) ?? noSubscription(), [store]);
  const snapshot = useCallback(() => (store ? read(store) : undefined), [store, read]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** "Thinking", "Writing" or a tool's name while the Instance reports it; a string, so only a change redraws. */
export function useInstanceLiveLabel(instanceId: string): string | undefined {
  return useInstanceLiveValue(useCallback((store: InstanceLiveStore) => store.label(instanceId), [instanceId]));
}

/** The words so far of a reply being written, for the one row that draws them. */
export function useLiveReplyText(replyMessageId: string | undefined): string | undefined {
  return useInstanceLiveValue(useCallback(
    (store: InstanceLiveStore) => (replyMessageId ? store.replyText(replyMessageId) : undefined), [replyMessageId]));
}
