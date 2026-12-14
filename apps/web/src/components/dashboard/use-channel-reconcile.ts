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
    const groups = new Map<string, string[]>();
    for (const record of realtimeChannels.instances.getSnapshot()) {
      if (onlyChannelId && record.channelId !== onlyChannelId) continue;
      const spaceId = realtimeChannels.get(record.channelId)?.spaceId;
      if (!spaceId) continue;
      const group = groups.get(spaceId);
      if (group) group.push(record.id);
      else groups.set(spaceId, [record.id]);
    }
    for (const [spaceId, ids] of groups) {
      for (let offset = 0; offset < ids.length; offset += 100) {
        if (tokenRef.current !== requestToken) return;
        const knownInstanceIds = ids.slice(offset, offset + 100);
        const asked = new Map(knownInstanceIds.flatMap(id => {
          const record = realtimeChannels.instances.get(id);
          return record ? [[id, record] as const] : [];
        }));
        const channelIds = [...new Set([...asked.values()].map(record => record.channelId))];
        if (!channelIds.length) continue;
        try {
          const result = await fetchChannelCatalogResolve({ token: requestToken, spaceId, channelIds,
            knownInstanceIds, includeParticipants: true, signal: AbortSignal.timeout(20_000) });
          if (tokenRef.current !== requestToken) return;
          for (const channel of result.channels) {
            if (!realtimeChannels.get(channel.id)) continue;
            if (channel.instanceRecords) realtimeChannels.instances.receive(channel.instanceRecords, channel.id);
            if (channel.missingInstanceIds) realtimeChannels.instances.reconcileMissing(channel.missingInstanceIds, asked);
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
