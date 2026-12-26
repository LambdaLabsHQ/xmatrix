import type { RealtimeChannels } from "./instance-store";
import type { RefObject } from "react";
import type { AuthUser } from "@/lib/auth-context";
import { useRef, useCallback, useEffect } from "react";
import type { ViewerReads, ChannelMessageArrival } from "./channel-message-summary";
import { createViewerReads, channelAfterMessage } from "./channel-message-summary";
import { isLiveChannel } from "@xmatrix/protocol";
import { patchChannelAgentPresenceFromMessage } from "./workspace-shell-modules";
import { fetchChannelCatalogResolve } from "./channel-catalog-query";
import { listenForForegroundRefresh } from "./foreground-refresh";

export interface ChannelReconcileContext {
  realtimeChannels: RealtimeChannels;
  selectedChannelId: string | null;
  setChannels: RealtimeChannels["set"];
  tokenRef: RefObject<string | undefined>;
  user: AuthUser | null;
}

export interface InstanceReconcileGroup {
  readonly spaceId: string;
  readonly channelIds: readonly string[];
  readonly knownInstanceIds: readonly string[];
}

/**
 * Plans exact per-Space resolve requests for held Instance records, and always
 * includes an explicitly targeted Channel even when zero local records are held
 * so missed live `instance_records` frames self-heal from authoritative reads.
 */
export function planInstanceReconcileGroups(
  records: ReadonlyArray<Pick<import("@xmatrix/protocol").InstanceRecord, "id" | "channelId">>,
  lookupSpaceId: (channelId: string) => string | undefined,
  onlyChannelId?: string,
): InstanceReconcileGroup[] {
  const bySpace = new Map<string, { channelIds: Set<string>; knownInstanceIds: string[] }>();
  const ensureSpace = (spaceId: string) => {
    let group = bySpace.get(spaceId);
    if (!group) bySpace.set(spaceId, (group = { channelIds: new Set(), knownInstanceIds: [] }));
    return group;
  };
  for (const record of records) {
    if (onlyChannelId && record.channelId !== onlyChannelId) continue;
    const spaceId = lookupSpaceId(record.channelId);
    if (!spaceId) continue;
    const group = ensureSpace(spaceId);
    group.channelIds.add(record.channelId);
    group.knownInstanceIds.push(record.id);
  }
  if (onlyChannelId) {
    const spaceId = lookupSpaceId(onlyChannelId);
    if (spaceId) ensureSpace(spaceId).channelIds.add(onlyChannelId);
  }
  return [...bySpace.entries()].map(([spaceId, group]) => ({
    spaceId,
    channelIds: [...group.channelIds],
    knownInstanceIds: group.knownInstanceIds,
  }));
}

const MISSING_INSTANCE_RECONCILE_DELAY_MS = 250;
const MISSING_INSTANCE_RECONCILE_COOLDOWN_MS = 5_000;

/**
 * Schedules a debounced authoritative `reconcileInstances(channelId)` whenever
 * live traffic proves an Agent Instance is active in the currently selected
 * Channel whose local `InstanceRecord` is missing (e.g. missed `instance_records`
 * push). Background Channels are intentionally skipped so high-frequency traffic
 * across hundreds of unopened Channels cannot multiply `catalog/resolve` calls.
 */
export function createMissingInstanceReconciler(input: {
  realtimeChannels: Pick<RealtimeChannels, "get" | "instances">;
  reconcileInstances: (onlyChannelId?: string) => Promise<void> | void;
  getSelectedChannelId: () => string | null;
  delayMs?: number;
  cooldownMs?: number;
  now?: () => number;
  setTimer?: typeof setTimeout;
  clearTimer?: typeof clearTimeout;
}) {
  const {
    realtimeChannels,
    reconcileInstances,
    getSelectedChannelId,
    delayMs = MISSING_INSTANCE_RECONCILE_DELAY_MS,
    cooldownMs = MISSING_INSTANCE_RECONCILE_COOLDOWN_MS,
    now = Date.now,
  } = input;
  const setTimer = input.setTimer ?? setTimeout;
  const clearTimer = input.clearTimer ?? clearTimeout;
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const lastReconciledAt = new Map<string, number>();

  const schedule = (channelId: string | undefined) => {
    if (!channelId || channelId !== getSelectedChannelId() || timers.has(channelId) || !realtimeChannels.get(channelId)) return;
    const prev = lastReconciledAt.get(channelId);
    if (prev !== undefined && now() - prev < cooldownMs) return;
    timers.set(channelId, setTimer(() => {
      timers.delete(channelId);
      if (channelId === getSelectedChannelId() && realtimeChannels.get(channelId)) {
        lastReconciledAt.set(channelId, now());
        void reconcileInstances(channelId);
      }
    }, delayMs));
  };

  return {
    observeActivities(activities: ReadonlyArray<{ readonly instanceId: string; readonly channelId: string }>) {
      const selected = getSelectedChannelId();
      if (!selected) return;
      for (const activity of activities) {
        if (activity.channelId === selected && !realtimeChannels.instances.get(activity.instanceId)) schedule(activity.channelId);
      }
    },
    observeAgentMessage(channelId: string | undefined, instanceId: string | undefined) {
      if (channelId && channelId === getSelectedChannelId() && instanceId && !realtimeChannels.instances.get(instanceId)) schedule(channelId);
    },
    observeInvocationsChanged(channelId: string | undefined) {
      if (channelId && channelId === getSelectedChannelId() && !(realtimeChannels.get(channelId)?.presence?.instances.size)) {
        schedule(channelId);
      }
    },
    dispose() {
      for (const timer of timers.values()) clearTimer(timer);
      timers.clear();
      lastReconciledAt.clear();
    },
  };
}

/**
 * What this reader's reads have brought into the Channels, and the exact reads
 * that reconcile held Instances after a transport gap.
 */
export function useChannelReconcile(ctx: ChannelReconcileContext) {
  const {
    realtimeChannels, selectedChannelId, setChannels, tokenRef, user,
  } = ctx;
  const viewerReadsRef = useRef<{ userId: string; reads: ViewerReads } | null>(null);
  const viewerReadsOf = useCallback((userId: string): ViewerReads => {
    if (viewerReadsRef.current?.userId !== userId) {
      viewerReadsRef.current = {
        userId,
        reads: createViewerReads((channel, arrival: ChannelMessageArrival) => {
          const summarized = channelAfterMessage(channel, arrival);
          // A replay says nothing new about its sender either.
          // Only a Channel that carries its Instances has one to mark busy.
          return arrival.known || !isLiveChannel(summarized) ? summarized
            : patchChannelAgentPresenceFromMessage(summarized, arrival.entry);
        }),
      };
    }
    return viewerReadsRef.current.reads;
  }, []);

  const viewerUserId = user?.id;
  const noteReadStateAnswered = useCallback((channelId: string) => {
    if (viewerUserId) viewerReadsOf(viewerUserId).answered(channelId);
  }, [viewerReadsOf, viewerUserId]);

  /* Emptying the entity table ends what the reader's reads had brought: the
     Channels are gone, and so is the claim that their read state is known. */
  const clearChannels = useCallback(() => {
    viewerReadsRef.current = null;
    realtimeChannels.instances.clear();
    setChannels([]);
  }, [setChannels, realtimeChannels]);

  // Exact reads reconcile held facts after a transport gap. Window reads never
  // imply deletion; a miss may remove only the observation actually requested.
  const reconcileInstances = useCallback(async (onlyChannelId?: string) => {
    const requestToken = tokenRef.current;
    if (!requestToken) return;
    const groups = planInstanceReconcileGroups(
      realtimeChannels.instances.getSnapshot(),
      (channelId) => realtimeChannels.get(channelId)?.spaceId,
      onlyChannelId,
    );
    for (const { spaceId, channelIds: targetChannelIds, knownInstanceIds: ids } of groups) {
      const batches = ids.length > 0
        ? Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, (i + 1) * 100))
        : [[] as string[]];
      for (const knownInstanceIds of batches) {
        if (tokenRef.current !== requestToken) return;
        const asked = new Map(knownInstanceIds.flatMap(id => {
          const record = realtimeChannels.instances.get(id);
          return record ? [[id, record] as const] : [];
        }));
        const channelIds = knownInstanceIds.length > 0
          ? [...new Set([...asked.values()].map(record => record.channelId))]
          : [...targetChannelIds];
        if (!channelIds.length) continue;
        try {
          const result = await fetchChannelCatalogResolve({ token: requestToken, spaceId, channelIds,
            ...(knownInstanceIds.length > 0 ? { knownInstanceIds } : {}), includeParticipants: true, signal: AbortSignal.timeout(20_000) });
          if (tokenRef.current !== requestToken) return;
          for (const channel of result.channels) {
            if (!realtimeChannels.get(channel.id)) continue;
            if (channel.instanceRecords) realtimeChannels.instances.receive(channel.instanceRecords, channel.id);
            if (channel.missingInstanceIds && asked.size > 0) realtimeChannels.instances.reconcileMissing(channel.missingInstanceIds, asked);
          }
        } catch {
          // Retain known facts on an unanswered read. Reconnect/focus retries;
          // a network failure is never evidence that an Instance ended.
        }
      }
    }
  }, [tokenRef, realtimeChannels]);

  const lastReconciledAtRef = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    const channelId = selectedChannelId ?? undefined;
    if (channelId) {
      const now = Date.now();
      const last = lastReconciledAtRef.current.get(channelId) ?? 0;
      if (now - last >= 30_000) {
        lastReconciledAtRef.current.set(channelId, now);
        void reconcileInstances(channelId);
      }
    } else {
      void reconcileInstances(undefined);
    }
    return listenForForegroundRefresh(() => {
      if (channelId) lastReconciledAtRef.current.set(channelId, Date.now());
      void reconcileInstances(channelId);
    });
  }, [selectedChannelId, reconcileInstances]);
  return {
    noteReadStateAnswered, clearChannels, reconcileInstances, viewerReadsOf,
  };
}
