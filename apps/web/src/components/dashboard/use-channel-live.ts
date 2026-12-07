"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { isLiveAgentStatus, type ChannelSnapshot, type LiveChannel } from "@xmatrix/protocol";
import type { BlockStreamEntry, BlockStreamNewRowRef, ChannelBlockStreamStore } from "./channel-block-stream-store";
import type { ChannelLive } from "./channel-live";
import type { InstanceLiveProgress, LiveBlockEditView, LiveReplyRef } from "./instance-live-state";
import type { InstanceLiveStore } from "./instance-live-store";
import { useRealtimeChannelValue, type LiveChannelSource } from "./realtime-channels";

/** What the Channel on screen's Instances are writing now (instance-live-store.ts). Absent outside the workspace shell. */
export const InstanceLiveContext = createContext<InstanceLiveStore | null>(null);

/** Unified single-writer `block_stream_v1` lattice store for the open Channel. Absent outside the workspace shell. */
export const ChannelBlockStreamContext = createContext<ChannelBlockStreamStore | null>(null);

const noSubscription = () => () => {};

function liveInstanceDirectoryKey(channel: LiveChannel | null): string {
  if (!channel?.presence) return "\u0000";
  return [...channel.presence.instances.values()]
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
    const rosterKnown = directoryKey !== "\u0000";
    const ids = new Set<string>();
    const names = new Map<string, string>();
    if (rosterKnown && directoryKey) {
      for (const line of directoryKey.split("\n")) {
        const sep = line.indexOf("\t");
        const id = sep >= 0 ? line.slice(0, sep) : line;
        const name = sep >= 0 ? line.slice(sep + 1) : "";
        if (!id) continue;
        ids.add(id);
        if (name) names.set(id, name);
      }
    }
    live.instances(channelId, ids, names, rosterKnown);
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

/** What an Instance's work popover says now: its step and how far the stretch has come. */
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

/** Unpersisted new blocks (`block_stream_v1`) in the open Channel. Reference-stable across body deltas. */
export function useBlockStreamNewBlocks(store: ChannelBlockStreamStore): readonly BlockStreamNewRowRef[] {
  return useSyncExternalStore(store.subscribe, store.newBlocks, store.newBlocks);
}

/** Monotonic `(entityVersion, liveRev)` block stream state for one row (`block_stream_v1`). */
export function useBlockStreamEntry(blockId: string | undefined): BlockStreamEntry | undefined {
  const store = useContext(ChannelBlockStreamContext);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(notify) ?? noSubscription(), [store]);
  const snapshot = useCallback(() => (store && blockId ? store.entry(blockId) : undefined), [store, blockId]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
