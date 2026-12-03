"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { isLiveAgentStatus, type ChannelSnapshot, type LiveChannel } from "@xmatrix/protocol";
import type { ChannelLive } from "./channel-live";
import type { InstanceLiveProgress, LiveBlockEditView, LiveReplyRef, LiveWorkRef } from "./instance-live-state";
import type { InstanceLiveStore } from "./instance-live-store";
import { useRealtimeChannelValue, type LiveChannelSource } from "./realtime-channels";

/** What the Channel on screen's Instances are writing now (instance-live-store.ts). Absent outside the workspace shell. */
export const InstanceLiveContext = createContext<InstanceLiveStore | null>(null);

const noSubscription = () => () => {};
const NO_LIVE_REPLIES: readonly LiveReplyRef[] = [];

function liveInstanceDirectoryKey(channel: LiveChannel | null): string {
  return [...(channel?.presence?.instances.values() ?? [])]
    .filter((instance) => isLiveAgentStatus(instance.status))
    .map((instance) => {
      const displayName = instance.channelInstanceId
        ? `${instance.agentName}:${instance.channelInstanceId}`
        : (instance.label || instance.agentName || "");
      return `${instance.id}\t${displayName}`;
    })
    .sort()
    .join("\n");
}

/**
 * Tells the shell's live output what only the page knows: whether it is
 * visible, and which Instances of the open Channel are live. The watch is
 * asked for, renewed and dropped from these (channel-live-watch.ts).
 */
export function useChannelLiveWatch(live: ChannelLive, channel: ChannelSnapshot | null, source: LiveChannelSource): void {
  const channelId = channel?.id ?? null;
  const directoryKey = useRealtimeChannelValue(channel, liveInstanceDirectoryKey, source);
  useEffect(() => {
    const ids = new Set<string>();
    const names = new Map<string, string>();
    if (directoryKey) {
      for (const line of directoryKey.split("\n")) {
        const sep = line.indexOf("\t");
        const id = sep >= 0 ? line.slice(0, sep) : line;
        const name = sep >= 0 ? line.slice(sep + 1) : "";
        if (!id) continue;
        ids.add(id);
        if (name) names.set(id, name);
      }
    }
    live.instances(channelId, ids, names);
  }, [live, channelId, directoryKey]);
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

/** Context-backed live replies (active + settling) for the focused Channel, or `[]` outside the shell. */
export function useChannelLiveReplies(): readonly LiveReplyRef[] {
  const store = useContext(InstanceLiveContext);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(notify) ?? noSubscription(), [store]);
  const snapshot = useCallback(() => (store ? store.replies() : NO_LIVE_REPLIES), [store]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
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

function useInstanceLiveValue(read: (store: InstanceLiveStore) => string | undefined): string | undefined {
  const store = useContext(InstanceLiveContext);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(notify) ?? noSubscription(), [store]);
  const snapshot = useCallback(() => (store ? read(store) : undefined), [store, read]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** The words so far of a reply being written, for the one row that draws them. */
export function useLiveReplyText(replyMessageId: string | undefined): string | undefined {
  return useInstanceLiveValue(useCallback(
    (store: InstanceLiveStore) => (replyMessageId ? store.replyText(replyMessageId) : undefined), [replyMessageId]));
}

/** Active in-place live edit stream targeting `blockId` (`edit:<id>` or coalesced progress append). */
export function useLiveBlockEdit(blockId: string | undefined): LiveBlockEditView | undefined {
  const store = useContext(InstanceLiveContext);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(notify) ?? noSubscription(), [store]);
  const snapshot = useCallback(() => (store && blockId ? store.blockEdit(blockId) : undefined), [store, blockId]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
