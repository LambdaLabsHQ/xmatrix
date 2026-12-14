"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { isLiveAgentStatus, type ChannelSnapshot, type LiveChannel } from "@xmatrix/protocol";
import type {
  BlockStreamEntry,
  BlockStreamNewRowRef,
  ChannelBlockStreamStore,
  LocalBlockCommitEntry,
} from "./channel-block-stream-store";
import type { ChannelLive } from "./channel-live";
import type { InstanceLiveProgress } from "./instance-live-state";
import type { InstanceLiveStore } from "./instance-live-store";
import { useRealtimeChannelValue, type LiveChannelSource } from "./realtime-channels";

/** Transient work-step and cursor progress for Instances in the open Channel (`instance-live-store.ts`). */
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
    const onSuspend = () => live.visible(false);
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("xmatrix:native-suspend", onSuspend);
    window.addEventListener("xmatrix:native-resume", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("xmatrix:native-suspend", onSuspend);
      window.removeEventListener("xmatrix:native-resume", sync);
    };
  }, [live]);
}

/** What an Instance's work popover says now: its step and how far the stretch has come. */
export function useInstanceLiveProgress(instanceId: string | undefined): InstanceLiveProgress | undefined {
  const store = useContext(InstanceLiveContext);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(notify) ?? noSubscription(), [store]);
  const snapshot = useCallback(() => (store && instanceId ? store.progress(instanceId) : undefined), [store, instanceId]);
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

/** Channel-scoped local commit checkpoint for one block (survives `<Virtuoso>` unmount/remount). */
export function useBlockLocalCommit(blockId: string | undefined): LocalBlockCommitEntry | undefined {
  const store = useContext(ChannelBlockStreamContext);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(notify) ?? noSubscription(), [store]);
  const snapshot = useCallback(() => (store && blockId ? store.localCommit(blockId) : undefined), [store, blockId]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
