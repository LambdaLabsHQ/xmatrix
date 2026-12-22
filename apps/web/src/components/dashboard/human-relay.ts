import { parseNornRequestCardMetadata } from "@xmatrix/protocol";
import type { TailContiguity } from "./tail-contiguity";
import { announceCatalogChange } from "./channel-catalog-refresh";
import type { QueryClient } from "@tanstack/react-query";
import type { BlockEvaluationTraceRecord, ChannelAttachment, ChannelMessage, SerializedSpace } from "@xmatrix/protocol";
import type { AuthUser } from "@/lib/auth-context";
import type { SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import type { DesktopBridge } from "@/lib/desktop/bridge";
import type { AgentTraceReplica } from "./agent-trace-replica";
import type { ViewerReads } from "./channel-message-summary";
import { historyRevisionFloor, type HistoryBook } from "./channel-history-book";
import type { ComposerDraftAtom } from "./composer-draft-atom";
import type { RealtimeChannels } from "./instance-store";
import type { RealtimeCollection } from "./realtime-collection";
import type { ApplyFocusHistory, HumanFocusHistoryHttpFallback } from "./use-human-focus-history-http-fallback";
import type { AgentTraceHistoryPanelState } from "./workspace-composer-dialogs";
import type { AgentTraceTarget } from "./workspace-channel-sidebar";
import type { OutgoingMessage } from "./workspace-shell-helpers";
import type { AppView } from "./workspace-shell-navigation";
import {
  BLOCK_STREAM_V1_CAPABILITY,
  normalizeHubUrl,
  DEFAULT_HUB_URL,
  ChannelPresenceConflict,
  presenceInstanceId,
  HUMAN_AUTH_INVALID_FAILURE_CODE,
  decodeChannelAgentPresence,
  isLiveAgentStatus,
  isNonDocumentRuntimeRecord,
  isValidBlockEvaluationTraceRecord,
  channelActivityOf,
  HUMAN_CLIENT_INSTANCE_RECORDS,
  HUMAN_CLIENT_PRESENCE_DIGEST,
  HUMAN_CLIENT_PRESENCE_COVERAGE,
  HUMAN_CLIENT_BROWSER_READ,
  HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN,
  parseHumanChannelCatalogChangedMessage,
  parseHumanWorkspaceResourceChangedMessage,
  HUMAN_AUTH_REQUIRED_CLOSE_CODE,
} from "@xmatrix/protocol";
import { admittedHumanSocketUrl, humanSocketCloseDecision } from "@/lib/app-client-compatibility";
import { AUTH_TOKEN_REJECTED_EVENT } from "@/lib/auth-context";
import { renewLiveSessionToken, resolveLiveSessionToken } from "@/lib/auth-events";
import { createHumanSocketTokenGuard, RefusedHumanTokenError } from "./human-relay-token-guard";
import type {
  LiveChannel, ChannelPresence, InstanceRecord, SerializedAgent,
  ObservabilityEvent, ChannelSnapshot, HumanServerMessage,
} from "@xmatrix/protocol";
import {
  agentPresenceEndsWaits, createChannelPresenceBatch, sameChannelCatalogState, isLlmTraceEvent,
  mergeObservabilityEvents, TRACE_EVENT_LIMIT, conversationViewOpen, attentionSummaryFromEvent,
  channelFreshInkReadStateFromEvent, channelReadSequenceFromEvent, updateChannelReadState,
  channelsWithAgentPresence, channelsAfterAgentInstanceOffline, mergeChannelListSnapshot,
  sortChannels, replaceSpace, replaceChannel, isThreadChannel, pushBrowserPath,
  isValidChannelMessage, isOwnChannelMessage, claimOutgoingClientIdForEntry,
  historyMessageCountEstimate, patchChannelAgentPresenceFromMessage, placeChannel, appRouteInfo,
  currentBrowserLocation, browserDevicePresence, RELAY_PUSH_PING_INTERVAL_MS,
  RELAY_PUSH_PONG_TIMEOUT_MS, HUMAN_HEARTBEAT_PING,
} from "./workspace-shell-modules";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { createChannelPresenceRepair } from "./channel-presence-repair";
import { createChannelSidecarRefresh } from "./channel-sidecar-refresh";
import { createRealtimeFrameBatcher, humanFrameBatchKey } from "./realtime-frame-batcher";
import type { ChannelSnapshotFrame } from "./channel-frame-codec";
import { purgeThirdPartyAgentTraceReplicas } from "@/components/dashboard/agent-trace-replica";
import { setHumanPushConnected, invalidateWorkspaceResources, markHumanPushRetrying } from "./workspace-resource-push";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { applyChannelReadStateToCatalog } from "./channel-catalog-read-state";
import { applyMemberReadEvent } from "./mention-read-state";
import {
  commandResultHistoryMessage,
  filterHistoryForChannel,
  historyPageProvesSequenceHead,
  type HistoryPositionCursor,
} from "@/components/dashboard/channel-history";
import {
  forwardEmbedBrowserRead,
  announceEmbedOutboxAck,
  isExtensionCompanion,
  isExtensionInlinePopover,
} from "@/lib/extension-embed";
import {
  patchRegistrationCatalogQuota,
  type AgentRegistrationCatalogSnapshot,
} from "./registration-quota-patch";
import {
  applyChannelOpenBundleToCaches,
  channelEvaluationTracesQueryKey,
  hasMissingWindowLayoutDeps,
  hydrateMissingWindowLayoutDeps,
  invalidateChannelOpenBundleSidecars,
  purgeStaleChannelPageEdits,
} from "./channel-open-bundle-cache";
import { channelCatalogContentRevision, channelCatalogHeadSequence } from "./channel-history-warmup";
import { mergeEvaluationTraceRecord } from "./proof-term-model";
import { channelAppPath, routeChannelTarget } from "@/components/dashboard/channel-links";
import { maybePushRecipientScopedNativeMessageNotification } from "./recipient-scoped-native-message-notification";
import { noteAgentAnswered } from "@/lib/star-prompt";
import { textEditAt } from "./flow-preview";
import { channelLastMessagePreviewFromEntry } from "./workspace-shell-formatters";
import { channelAfterMessage } from "./channel-message-summary";
import { channelKey, reconcileRecalled } from "@/components/dashboard/composer-draft-algebra";
import {
  createHumanSocketOpener,
  isSharedHumanSocketEnabled,
  type HumanSocketTransport,
} from "@/lib/connectivity/human-socket-transport";
import { ReconnectingSocket } from "@/lib/connectivity/reconnecting-socket";
import {
  decodeHistoryEdit, decodeHistoryHead, decodeHistoryRemoval, decodeHistorySnapshot,
  type HistoryRemoval,
} from "./channel-history-input";
import { decodeChannelFrame } from "./channel-frame-codec";
import {
  HUMAN_CLIENT_INSTANCE_LIVE,
  HUMAN_CLIENT_LIVE_BLOCK_DRAFT,
  HUMAN_CLIENT_WORKING_PRESENCE,
} from "@xmatrix/protocol/connections/human";
import type { ChannelLive } from "./channel-live";
import {
  PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
  hasMissingPrivateConnectorResults,
  prefetchChannelPrivateConnectorResults,
} from "@/lib/private-connector-result";
import { parseChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";
import { buildVoiceChannelMessageEvent, publishSpaceLiveEvent } from "@/components/voice/space-live-events";

const UNPLACED_PRESENCE_GRACE_MS = 250;
const OFFLINE_RECONCILE_GRACE_MS = 600;

/** What the human relay reads and writes in the workspace shell. */
export interface HumanRelayContext {
  onFocusHistoryApplied: (channelId: string) => void;
  productTailCacheHydratedStampsRef: React.RefObject<Map<string, { appliedContentRevision: number }>>;
  agentTraceTargetRef: React.RefObject<AgentTraceTarget | null>;
  applyFocusHistory: ApplyFocusHistory;
  broadcastOutgoingRemove: (channelId: string, clientMessageId: string) => void;
  cancelAgentTraceHistoryBootstrap: () => void;
  channelLive: ChannelLive;
  channelReadStateUserIdRef: React.RefObject<string | null>;
  channelsRef: React.RefObject<LiveChannel[]>;
  clearChannelHistory: (channelId?: string | undefined) => void;
  invalidateStaleChannelHistory?: (channelId: string, removal?: HistoryRemoval) => void;
  composerDraftAtom: ComposerDraftAtom;
  desktopBridgeRef: React.RefObject<DesktopBridge | null>;
  eventsRef: React.RefObject<ObservabilityEvent[]>;
  forgetDeletedChannel: (channelId: string, options?: { broadcast?: boolean }) => void;
  onSpaceRevoked?: (spaceId: string) => void;
  getAuthoritativeHistoryHead?: (channelId: string) => number | undefined;
  hasToken: boolean;
  historyBook: HistoryBook;
  isWarmingFlow: (channelId: string) => boolean;
  historyChannelIdRef: React.RefObject<string | null>;
  humanConnectionRef: React.RefObject<ReconnectingSocket<HumanSocketTransport> | null>;
  humanHistoryFallback: HumanFocusHistoryHttpFallback;
  invalidateAgentTraceChannels: (channelIds: readonly string[], currentTargetAction: "reload" | "close") => void;
  lastHumanFocusRequestRef: React.RefObject<{ socket: SocketTransport; channelId: string | null; sentAt: number; } | null>;
  lastHumanHistoryResponseRef: React.RefObject<{ channelId: string; receivedAt: number; } | null>;
  markNativeMessageNotified: (messageId: string | null | undefined) => void;
  mergeAndRememberChannelHistory: (
    channelId: string,
    incoming: ChannelMessage[],
    nextHasOlderMessages?: boolean | undefined,
    summarize?: boolean,
    olderPositionCursor?: HistoryPositionCursor,
    contentRevision?: number | null,
  ) => ChannelMessage[];
  nativeNotifiedMessageIdsRef: React.RefObject<Set<string>>;
  noteAuthoritativeHistoryHead?: (channelId: string, headSequence: number | undefined) => void;
  noteConsecutiveSequenceHead?: (channelId: string, sequence: number | undefined) => void;
  observeCatalogHighWater?: (channel: ChannelSnapshot) => void;
  observeChannelReadSequence: (channelId: string, sequence: number) => void;
  syncChannelSummaryFromHistory: (channelId: string, messages: ChannelMessage[]) => void;
  scheduleProductTailCachePersist?: (channelId: string) => void;
  outboundClientIdsByMessageIdRef: React.RefObject<Map<string, string>>;
  outboundPreviewByClientIdRef: React.RefObject<Map<string, { sentAt: string; attachments: ChannelAttachment[]; }>>;
  outgoingMessagesRef: React.RefObject<OutgoingMessage[]>;
  queryClient: QueryClient;
  queueChannelTimelineScroll: (channelId: string) => void;
  realtimeAgents: RealtimeCollection<SerializedAgent>;
  realtimeChannels: RealtimeChannels;
  reconcileAgentTraceChannelAccess: (nextChannels: ChannelSnapshot[], options?: { revalidateAll?: boolean | undefined; }) => void;
  reconcileInstances: (onlyChannelId?: string | undefined) => Promise<void>;
  reconcileUnconfirmedOnReconnectRef: React.RefObject<(() => void) | null>;
  recordHistoryTailBase: (channelId: string) => void;
  relayPushConnectedRef: React.RefObject<boolean>;
  relayReconnectAttemptRef: React.RefObject<number>;
  tailContiguity: TailContiguity;
  relaySocketProbeRef: React.RefObject<(() => void) | null>;
  relaySocketRef: React.RefObject<SocketTransport | null>;
  requestedLiveChannelIdRef: React.RefObject<string | null>;
  routeSpaceIdRef: React.RefObject<string | null>;
  selectedChannelIdRef: React.RefObject<string | null>;
  setAgentsError: React.Dispatch<React.SetStateAction<string | null>>;
  setAgentTraceHistoryBootstrapRevision: React.Dispatch<React.SetStateAction<number>>;
  setAgentTraceHistoryPanelState: React.Dispatch<React.SetStateAction<AgentTraceHistoryPanelState | null>>;
  setAgentTraceReplicas: React.Dispatch<React.SetStateAction<AgentTraceReplica[]>>;
  setAgentTraceTarget: React.Dispatch<React.SetStateAction<AgentTraceTarget | null>>;
  setBrowserPath: React.Dispatch<React.SetStateAction<string>>;
  setChannels: RealtimeChannels["set"];
  setConnectedSocket: React.Dispatch<React.SetStateAction<object | null>>;
  setEventsState: React.Dispatch<React.SetStateAction<ObservabilityEvent[]>>;
  setHistoryError: React.Dispatch<React.SetStateAction<string | null>>;
  setLoadingHistory: React.Dispatch<React.SetStateAction<boolean>>;
  setOutgoingMessages: React.Dispatch<React.SetStateAction<OutgoingMessage[]>>;
  setSelectedChannelId: React.Dispatch<React.SetStateAction<string | null>>;
  setSpaces: React.Dispatch<React.SetStateAction<SerializedSpace[]>>;
  setView: React.Dispatch<React.SetStateAction<AppView>>;
  spacesRef: React.RefObject<SerializedSpace[]>;
  tokenRef: React.RefObject<string | undefined>;
  user: AuthUser | null;
  viewerReadsOf: (userId: string) => ViewerReads;
  viewRef: React.RefObject<AppView>;
}

/**
 * The human socket: dials, applies every frame the Hub pushes to the workspace's
 * stores, and answers with the reader's focus. Returns its cleanup.
 */
export function startHumanRelay(ctx: HumanRelayContext): (() => void) | undefined {
  const {
    channelLive, historyBook, queryClient, realtimeAgents, realtimeChannels,
    selectedChannelIdRef, setChannels, setOutgoingMessages, setSpaces,
    tailContiguity, tokenRef, user, viewerReadsOf, viewRef,
  } = ctx;
  if (!ctx.hasToken || !user) return;
  const userId = user.id;

  const socketHistoryGeneration = new Map<string, number>();
  let connectedBefore = false;
  const sidecarRefresh = createChannelSidecarRefresh((kind, channelId) => {
    void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain({ userId }, kind, [channelId]) });
  }, ctx.isWarmingFlow);

  const relayUrl = () => admittedHumanSocketUrl(
    normalizeHubUrl(process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL),
    userId,
  );

  const tokenGuard = createHumanSocketTokenGuard({
    getCurrentToken: () => tokenRef.current,
    resolveLiveToken: resolveLiveSessionToken,
    renewToken: async (rejectedToken) => {
      const renewed = await renewLiveSessionToken(rejectedToken, { forceRefresh: true });
      if (!renewed && typeof window !== "undefined") {
        window.dispatchEvent(new Event(AUTH_TOKEN_REJECTED_EVENT));
      }
      return renewed;
    },
  });

  const publishAgentState = (
    channelId: string,
    instanceId: string,
    status: string,
    extra?: { spaceId?: string; channelInstanceId?: string; agentName?: string },
  ) => {
    const spaceId = extra?.spaceId ?? realtimeChannels.get(channelId)?.spaceId;
    publishSpaceLiveEvent({
      kind: "agent_instance_state",
      ...(spaceId ? { spaceId } : {}),
      channelId,
      instanceId,
      ...(extra?.channelInstanceId ? { channelInstanceId: extra.channelInstanceId } : {}),
      ...(extra?.agentName ? { agentName: extra.agentName } : {}),
      status,
      at: Date.now(),
    });
  };

  const publishVoiceMessage = (change: "created" | "edited", entry: ChannelMessage) => {
    const channelMeta = realtimeChannels.get(entry.channelId);
    const liveEvent = buildVoiceChannelMessageEvent({
      change,
      spaceId: channelMeta?.spaceId,
      channelName: channelMeta?.name,
      entry,
      isOwnMessage: isOwnChannelMessage(entry, userId),
    });
    if (liveEvent) publishSpaceLiveEvent(liveEvent);
  };

  const acknowledgeOutbound = (channelId: string, clientMessageId: string) => {
    setOutgoingMessages((current) => current.filter((item) => item.clientMessageId !== clientMessageId));
    ctx.broadcastOutgoingRemove(channelId, clientMessageId);
    announceEmbedOutboxAck(clientMessageId);
  };

  const prefetchPrivateConnectors = (channelId: string, messages: ChannelMessage[], timeoutMs?: number) => {
    const activeToken = tokenRef.current;
    if (!activeToken || !hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages)) return;
    void prefetchChannelPrivateConnectorResults(queryClient, {
      userId,
      token: activeToken,
      channelId,
      messages,
      ...(timeoutMs !== undefined ? { timeoutMs } : {}),
    });
  };

  const commitWorkIfDone = (entry: ChannelMessage) => {
    const activity = channelActivityOf(entry.metadata);
    if (!(activity?.kind === "work" && activity.inProgress)) {
      channelLive.store.committedWork(entry.messageId);
    }
  };

  const refreshEndedWaits = (held: LiveChannel | undefined, presence: ChannelPresence | undefined) => {
    if (!held || !presence || !agentPresenceEndsWaits(held.presence, presence)) return;
    void queryClient.invalidateQueries({
      exact: true,
      queryKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId: held.spaceId }),
    });
    void queryClient.invalidateQueries({
      queryKey: xmatrixQueryKeys.channels({ userId, spaceId: held.spaceId }),
      predicate: (query) => query.queryKey[5] === "catalog" && query.queryKey[7] === "unread",
    });
  };

  const receiveInstanceRecords = (records: readonly InstanceRecord[], channelId?: string) => {
    const before = new Map(records.map((record) => [record.channelId, realtimeChannels.get(record.channelId)]));
    const beforeStatusById = new Map(records.map((record) => [record.id, realtimeChannels.instances.get(record.id)?.status]));
    realtimeChannels.instances.receive(records, channelId);
    const touchedPageAgentSpaces = new Set<string>();
    for (const record of records) {
      const prevStatus = beforeStatusById.get(record.id);
      const nextStatus = realtimeChannels.instances.get(record.id)?.status;
      const spaceId = realtimeChannels.get(record.channelId)?.spaceId ?? before.get(record.channelId)?.spaceId;
      if (nextStatus) {
        publishAgentState(record.channelId, record.id, nextStatus, {
          spaceId,
          channelInstanceId: record.channelInstanceId,
          agentName: record.agentName,
        });
      }
      if (prevStatus !== nextStatus && isLiveAgentStatus(prevStatus) !== isLiveAgentStatus(nextStatus) && spaceId) {
        touchedPageAgentSpaces.add(spaceId);
      }
    }
    for (const [id, held] of before) refreshEndedWaits(held, realtimeChannels.get(id)?.presence);
    for (const spaceId of touchedPageAgentSpaces) {
      const onPagesView = viewRef.current === "pages";
      void queryClient.invalidateQueries({
        exact: true,
        queryKey: xmatrixQueryKeys.domain({ userId }, "page-tree-agents", [spaceId]),
        refetchType: onPagesView ? "active" : "none",
      });
    }
  };

  const repairPresenceConflict = createChannelPresenceRepair((channelId) => {
    const channel = realtimeChannels.get(channelId);
    if (channel) announceCatalogChange({ kind: "presence", spaceId: channel.spaceId, channelId: channel.id });
  });

  const repairUnplacedPresence = (error: unknown) => {
    if (!(error instanceof ChannelPresenceConflict) || !error.instanceId) {
      repairPresenceConflict(error);
      return;
    }
    const { channelId, instanceId } = error;
    window.setTimeout(() => {
      if (!realtimeChannels.get(channelId)?.presence?.instances.has(presenceInstanceId(instanceId))) {
        repairPresenceConflict(error);
      }
    }, UNPLACED_PRESENCE_GRACE_MS);
  };

  const offlineReconcileTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const offlineReconcilePending = new Map<string, Set<string>>();
  const scheduleOfflineReconcile = (channelId: string | undefined, instanceId: string | undefined) => {
    if (!channelId || !instanceId || !realtimeChannels.instances.hasChannel(channelId)) return;
    const held = realtimeChannels.instances.get(instanceId);
    if (!held || !isLiveAgentStatus(held.status)) return;
    let ids = offlineReconcilePending.get(channelId);
    if (!ids) offlineReconcilePending.set(channelId, (ids = new Set()));
    ids.add(instanceId);
    if (offlineReconcileTimers.has(channelId)) return;
    offlineReconcileTimers.set(channelId, setTimeout(() => {
      offlineReconcileTimers.delete(channelId);
      const pending = offlineReconcilePending.get(channelId);
      offlineReconcilePending.delete(channelId);
      if (pending && [...pending].some((id) => isLiveAgentStatus(realtimeChannels.instances.get(id)?.status))) {
        void ctx.reconcileInstances(channelId);
      }
    }, OFFLINE_RECONCILE_GRACE_MS));
  };

  let routedBatch: ReturnType<typeof createChannelPresenceBatch> | undefined;
  const relayFrames = createRealtimeFrameBatcher<ChannelSnapshotFrame>({
    batchKey: humanFrameBatchKey,
    apply: (frames) => {
      let channelBatch: ReturnType<typeof createChannelPresenceBatch> | null = null;
      let agents: SerializedAgent[] = [];
      let presence: SerializedAgent[] = [];
      let pendingActivities: Array<Parameters<typeof realtimeChannels.instances.receiveActivity>[0][number]> = [];
      const events: ObservabilityEvent[] = [];
      let unplaced: SerializedAgent[] = [];

      const channels = () => {
        if (channelBatch) return channelBatch;
        const previous = routedBatch;
        routedBatch = undefined;
        const current = realtimeChannels.getSnapshot();
        return (channelBatch = createChannelPresenceBatch(current, previous?.takeRouting(current)));
      };
      const applyPresenceList = (list: SerializedAgent[], finalPass: boolean) => {
        for (const agent of list) {
          try {
            channels().applyPresence([agent]);
          } catch (error) {
            if (finalPass) repairUnplacedPresence(error);
            else if (error instanceof ChannelPresenceConflict) unplaced.push(agent);
            else repairPresenceConflict(error);
          }
        }
      };
      const flushPresence = () => {
        if (!presence.length) return;
        const incoming = presence;
        presence = [];
        applyPresenceList(incoming, false);
      };
      const placeUnplaced = (finalPass: boolean) => {
        if (!unplaced.length) return;
        const waiting = unplaced;
        unplaced = [];
        applyPresenceList(waiting, finalPass);
      };
      const flushState = (kind: "live" | "catalog" = "live") => {
        flushPresence();
        if (pendingActivities.length) {
          const incomingActivities = pendingActivities;
          pendingActivities = [];
          realtimeChannels.instances.receiveActivity(incomingActivities);
        }
        if (agents.length) {
          const incomingAgents = agents;
          agents = [];
          realtimeAgents.receive(incomingAgents);
        }
        const completed = channelBatch;
        channelBatch = null;
        if (completed) {
          const liveUpdates = kind === "live" ? completed.getLiveUpdates() : undefined;
          if (liveUpdates) realtimeChannels.receive(liveUpdates, completed.acceptLiveSnapshot);
          else realtimeChannels.commit(completed.getCommit(), kind);
          routedBatch = completed;
        }
      };

      for (const frame of frames) {
        try {
          if (frame.type === "presence" || frame.type === "enhanced_presence" || frame.type === "presence_digest") {
            const incoming = (frame.type === "presence_digest" ? frame.agents : [frame.agent])
              .filter((agent) => typeof agent?.id === "string" && agent.id.length > 0);
            agents.push(...incoming);
            presence.push(...incoming.filter((agent) => !(agent.instances ?? []).some((instance) =>
              instance.channelId && realtimeChannels.instances.hasChannel(instance.channelId))));
          } else if (frame.type === "instance_activity") {
            if (Array.isArray(frame.activities) && frame.activities.length) pendingActivities.push(...frame.activities);
          } else if (frame.type === "channel_updated") {
            flushPresence();
            ctx.observeCatalogHighWater?.(frame.channel);
            let presenceOnly = false;
            const { previous, updated } = channels().applyChannel(frame.channel, (previous, updated) => {
              const catalogPrevious = realtimeChannels.getCatalog(frame.channel.id);
              presenceOnly = Boolean(
                previous
                && sameChannelCatalogState(previous, updated)
                && (!catalogPrevious || sameChannelCatalogState(catalogPrevious, updated)),
              );
              if (!presenceOnly) ctx.invalidateAgentTraceChannels([frame.channel.id], "reload");
              if (previous && (previous.mode !== updated.mode || previous.spaceId !== updated.spaceId)) {
                ctx.clearChannelHistory(frame.channel.id);
              }
              if (
                previous
                && (channelCatalogHeadSequence(updated) > channelCatalogHeadSequence(previous)
                  || (channelCatalogContentRevision(updated) ?? 0) > (channelCatalogContentRevision(previous) ?? 0))
              ) {
                if (updated.id !== selectedChannelIdRef.current) purgeStaleChannelPageEdits(queryClient, userId, updated.id);
                else invalidateChannelOpenBundleSidecars(queryClient, userId, updated.id);
              }
            });
            placeUnplaced(false);
            if (previous && !presenceOnly) flushState("catalog");
            if (
              previous
              && (previous.spaceId !== updated.spaceId || previous.name !== updated.name
                || previous.mode !== updated.mode || previous.metadata?.kind !== updated.metadata?.kind)
            ) {
              announceCatalogChange({ kind: "structure", spaceId: updated.spaceId });
            }
          } else {
            flushState();
            if (frame.type === "observable_event" && !isLlmTraceEvent(frame.event)) events.push(frame.event);
            handleRelayMessage(frame);
          }
        } catch (error) {
          repairPresenceConflict(error);
        }
      }
      flushPresence();
      placeUnplaced(true);
      flushState();
      if (events.length) {
        const merged = mergeObservabilityEvents(ctx.eventsRef.current, events, TRACE_EVENT_LIMIT);
        ctx.eventsRef.current = merged;
        if (
          viewRef.current === "activity"
          || events.some((e) => e.type === "channel_mention" || e.type === "agent_spawn_started" || e.type === "agent_spawn_finished")
        ) {
          ctx.setEventsState(merged);
        }
      }
    },
  });

  function handleObservableEvent(event: Extract<ChannelSnapshotFrame, { type: "observable_event" }>["event"]) {
    const channelId = event.channelId;
    switch (event.type) {
      case "channel_attention_updated": {
        if (!channelId) return;
        const attention = attentionSummaryFromEvent(event);
        const readSequence = channelReadSequenceFromEvent(event);
        const freshInkReadState = channelFreshInkReadStateFromEvent(event);
        if (readSequence !== undefined) {
          ctx.channelReadStateUserIdRef.current = userId;
          ctx.observeChannelReadSequence(channelId, readSequence);
        }
        if (attention || readSequence !== undefined || freshInkReadState) {
          const readStateUpdate = {
            attention,
            readSequence,
            ...(freshInkReadState ? { freshInkReadState } : {}),
          };
          viewerReadsOf(userId).answered(channelId);
          realtimeChannels.patchOne(channelId, (ch) => updateChannelReadState([ch], channelId, readStateUpdate)[0] ?? ch);
          if (userId) {
            applyChannelReadStateToCatalog({
              client: queryClient,
              prefix: xmatrixQueryKeys.all({ userId }),
              readStates: new Map([[channelId, readStateUpdate]]),
            });
          }
        }
        return;
      }
      case "channel_member_read_updated":
        if (channelId) realtimeChannels.patchOne(channelId, (ch) => applyMemberReadEvent([ch], event)[0] ?? ch);
        else setChannels((current) => applyMemberReadEvent(current, event));
        return;
      case "channel_document_comments_updated":
        if (channelId) {
          publishSpaceLiveEvent({ kind: "channel_document_comments_updated", channelId, at: Date.now() });
        }
        return;
      case "channel_invocations_changed":
        if (!channelId) return;
        void queryClient.invalidateQueries({ queryKey: ["agent-launches", channelId] });
        {
          const spaceId = realtimeChannels.get(channelId)?.spaceId;
          publishSpaceLiveEvent({
            kind: "channel_invocations_changed",
            ...(spaceId ? { spaceId } : {}),
            channelId,
            at: Date.now(),
          });
        }
        return;
      case "channel_evaluation_trace_updated":
        if (channelId && userId && isValidBlockEvaluationTraceRecord(event.metadata?.trace)) {
          const rawTrace = event.metadata.trace;
          queryClient.setQueryData<readonly BlockEvaluationTraceRecord[]>(
            channelEvaluationTracesQueryKey(userId, channelId),
            (prev) => mergeEvaluationTraceRecord(prev, rawTrace),
          );
        }
        return;
      case "presence_updated": {
        if (!channelId) return;
        const records = event.metadata?.instanceRecords;
        if (Array.isArray(records)) {
          receiveInstanceRecords(records, channelId);
          return;
        }
        if (realtimeChannels.instances.hasChannel(channelId)) return;
        const agents = event.metadata?.presenceCoverage === "agents"
          ? decodeChannelAgentPresence(channelId, event.metadata.memberPresence)
          : undefined;
        if (agents) {
          const held = realtimeChannels.get(channelId);
          setChannels((current) => channelsWithAgentPresence(current, channelId, agents));
          refreshEndedWaits(held, agents);
        } else {
          const spaceId = realtimeChannels.get(channelId)?.spaceId;
          if (spaceId) announceCatalogChange({ kind: "presence", spaceId, channelId });
        }
        return;
      }
      case "channel_message_interactions_updated": {
        if (!channelId) return;
        const answered = commandResultHistoryMessage(historyBook.messages(channelId), event.metadata);
        if (answered) ctx.mergeAndRememberChannelHistory(channelId, [answered], undefined, false);
        const { messageId, annotationId } = event.metadata ?? {};
        if (typeof messageId === "string" && typeof annotationId === "string" && annotationId.endsWith(":norn-request")) {
          const ref = parseNornRequestCardMetadata(answered?.metadata)?.ref ?? /^norn:(r[a-z0-9]+):\d+$/u.exec(messageId)?.[1];
          if (ref) {
            void queryClient.invalidateQueries({
              predicate: (query) => query.queryKey.includes("norn-request") && query.queryKey.at(-1) === ref,
            });
          }
        }
        return;
      }
      case "agent_disconnected": {
        const instanceId = typeof event.metadata?.instanceId === "string" ? event.metadata.instanceId : undefined;
        setChannels((current) => channelsAfterAgentInstanceOffline(current, {
          channelId,
          agentId: event.agentId,
          instanceId,
        }));
        const message = { event };
        scheduleOfflineReconcile(message.event.channelId, instanceId);
        return;
      }
      default:
        return;
    }
  }

  function handleRelayMessage(message: ChannelSnapshotFrame) {
    switch (message.type) {
      case "instance_activity":
        realtimeChannels.instances.receiveActivity(message.activities);
        break;
      case "instance_records":
        receiveInstanceRecords(message.records);
        break;
      case "error":
        if (
          message.requestId === "web-subscribe"
          && !ctx.relayPushConnectedRef.current
          && message.failure?.code === HUMAN_AUTH_INVALID_FAILURE_CODE
        ) {
          if (connection.current) {
            connection.pause(4000);
            void tokenGuard.handleRefusal().then((decision) => {
              if (decision === "reconnect") connection.replace();
            });
          }
          break;
        }
        ctx.humanHistoryFallback.recoverFromSocketError(message.requestId, message.message);
        break;
      case "human_connected": {
        ctx.setAgentTraceReplicas((current) => purgeThirdPartyAgentTraceReplicas(current, userId));
        if (ctx.agentTraceTargetRef.current && ctx.agentTraceTargetRef.current.ownerUserId !== userId) {
          ctx.cancelAgentTraceHistoryBootstrap();
          ctx.setAgentTraceHistoryPanelState(null);
          ctx.setAgentTraceHistoryBootstrapRevision((current) => current + 1);
        }
        tokenGuard.markAccepted();
        ctx.relayPushConnectedRef.current = true;
        setHumanPushConnected(true);
        ctx.setConnectedSocket(tailContiguity.connection());
        connection.markHealthy();
        if (connectedBefore) {
          const identity = { userId };
          void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.spaces(identity) });
          void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "workspace-projects") });
          void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "workspace-events") });
          void invalidateWorkspaceResources(queryClient);
          void queryClient.invalidateQueries({ queryKey: ["agent-launches"] });
        }
        void ctx.reconcileInstances();
        connectedBefore = true;
        ctx.reconcileUnconfirmedOnReconnectRef.current?.();
        sendHumanChannelFocus({
          channelId: conversationViewOpen(viewRef.current) ? selectedChannelIdRef.current : null,
          socket: connection.current,
          connected: true,
          selectedChannelIdRef,
          historyChannelIdRef: ctx.historyChannelIdRef,
          lastHumanFocusRequestRef: ctx.lastHumanFocusRequestRef,
          channelLive,
          historyBook,
          getAuthoritativeHistoryHead: ctx.getAuthoritativeHistoryHead,
        });
        announceCatalogChange({ kind: "reconnect" });
        break;
      }
      case "space_channel_catalog_changed": {
        announceCatalogChange({ kind: "revision", spaceId: message.spaceId, revision: message.revision });
        const focusedId = selectedChannelIdRef.current;
        if (focusedId && realtimeChannels.get(focusedId)?.spaceId === message.spaceId) channelLive.rewatch();
        break;
      }
      case "workspace_resource_changed": {
        const base = {
          spaceId: message.spaceId,
          resource: message.resource,
          revision: message.revision,
          ...(message.channelId ? { channelId: message.channelId } : {}),
        };
        window.dispatchEvent(new CustomEvent("xmatrix:workspace-resource-changed", { detail: base }));
        publishSpaceLiveEvent({ kind: "resource_changed", ...base, at: Date.now() });
        break;
      }
      case "observable_event":
        handleObservableEvent(message.event);
        break;
      case "agent_lifecycle":
        if (message.status === "offline") {
          setChannels((current) => channelsAfterAgentInstanceOffline(current, message));
          scheduleOfflineReconcile(message.channelId, message.instanceId);
          if (message.channelId && message.instanceId) {
            publishAgentState(message.channelId, message.instanceId, "offline", { agentName: message.agentName });
          }
        }
        break;
      case "channel_list":
        ctx.channelReadStateUserIdRef.current = userId;
        ctx.reconcileAgentTraceChannelAccess(message.channels, { revalidateAll: true });
        setChannels((current) => {
          const reads = viewerReadsOf(userId);
          const merged = mergeChannelListSnapshot(current, message.channels);
          const settled = merged.map((channel) => reads.settle(channel));
          return settled.some((channel, index) => channel !== merged[index]) ? sortChannels(settled) : merged;
        });
        break;
      case "space_created":
        setSpaces((current) => replaceSpace(current, message.space));
        break;
      case "space_updated":
      case "space_member_upserted":
      case "space_member_removed": {
        if (message.type !== "space_updated") {
          void queryClient.resetQueries({
            queryKey: xmatrixQueryKeys.domain({ userId }, "space-launch-targets", [message.space.id]),
            exact: true,
          });
        }
        const affectedChannelIds = ctx.channelsRef.current
          .filter((channel) => channel.spaceId === message.space.id)
          .map((channel) => channel.id);
        const retainsAccess =
          message.space.ownerId === userId
          || message.space.members.some((member) => member.userId === userId);
        ctx.invalidateAgentTraceChannels(affectedChannelIds, retainsAccess ? "reload" : "close");
        if (ctx.agentTraceTargetRef.current && !ctx.agentTraceTargetRef.current.channelId) {
          ctx.cancelAgentTraceHistoryBootstrap();
          ctx.setAgentTraceHistoryPanelState(null);
          if (retainsAccess) ctx.setAgentTraceHistoryBootstrapRevision((current) => current + 1);
          else ctx.setAgentTraceTarget(null);
        }
        if (retainsAccess) setSpaces((current) => replaceSpace(current, message.space));
        else {
          setSpaces((current) => current.filter((space) => space.id !== message.space.id));
          ctx.onSpaceRevoked?.(message.space.id);
        }
        break;
      }
      case "space_deleted": {
        const affectedChannelIds = ctx.channelsRef.current
          .filter((channel) => channel.spaceId === message.spaceId)
          .map((channel) => channel.id);
        ctx.invalidateAgentTraceChannels(affectedChannelIds, "close");
        setSpaces((current) => current.filter((space) => space.id !== message.spaceId));
        ctx.onSpaceRevoked?.(message.spaceId);
        break;
      }
      case "agent_list":
        realtimeAgents.set(message.agents);
        ctx.setAgentsError(null);
        break;
      case "browser_read_requested":
        forwardEmbedBrowserRead({
          requestId: message.requestId,
          channelId: message.channelId,
          target: message.target,
          agentName: message.agentName,
        });
        break;
      case "registration_quota": {
        realtimeChannels.receiveQuota(message.registration, message.usage);
        const catalogPrefix = xmatrixQueryKeys.domain({ userId }, "agent-registration-catalog");
        let patchedAny = false;
        queryClient.setQueriesData<AgentRegistrationCatalogSnapshot>(
          { queryKey: catalogPrefix },
          (current) => {
            const { next, matched } = patchRegistrationCatalogQuota(current, message.registration, message.usage);
            if (matched) patchedAny = true;
            return next;
          },
        );
        if (!patchedAny) {
          const onFleetView = viewRef.current === "status"
            || viewRef.current === "agents"
            || viewRef.current === "machines"
            || viewRef.current === "local";
          void queryClient.invalidateQueries({
            queryKey: catalogPrefix,
            refetchType: onFleetView ? "active" : "none",
          });
        }
        break;
      }
      case "channel_created":
        setChannels((current) => replaceChannel(current, message.channel));
        announceCatalogChange({ kind: "structure", spaceId: message.channel.spaceId });
        if (message.channel.spaceId) {
          publishSpaceLiveEvent({
            kind: "channel_created",
            spaceId: message.channel.spaceId,
            channelId: message.channel.id,
            channelName: message.channel.name || message.channel.id,
            at: Date.now(),
          });
        }
        break;
      case "app_connector_result_channels": {
        setChannels((current) =>
          message.channels.reduce<readonly ChannelSnapshot[]>(
            (nextChannels, resultChannel) => replaceChannel(nextChannels, resultChannel),
            current,
          ),
        );
        if (!ctx.outboundClientIdsByMessageIdRef.current.has(message.sourceMessageId)) break;
        const targetThread = message.channels.find((resultChannel) => isThreadChannel(resultChannel)) || message.channels[0];
        if (targetThread) {
          const nextPath = channelAppPath(targetThread, ctx.spacesRef.current);
          ctx.setView("messages");
          ctx.setSelectedChannelId(targetThread.id);
          pushBrowserPath(nextPath);
          ctx.setBrowserPath(nextPath);
        }
        break;
      }
      case "channel_deleted":
        ctx.forgetDeletedChannel(message.channelId);
        break;
      case "channel_topic_updated":
        realtimeChannels.patchOne(
          message.channelId,
          (channel) => ({ ...channel, topic: message.topic, updatedAt: message.updatedAt }),
          placeChannel,
        );
        announceCatalogChange({
          kind: "structure",
          spaceId: realtimeChannels.get(message.channelId)?.spaceId,
        });
        break;
      case "channel_history": {
        const requestedFocus = ctx.lastHumanFocusRequestRef.current;
        const isRequestedFocusPage = Boolean(
          requestedFocus
          && requestedFocus.channelId === message.channelId
          && requestedFocus.socket.readyState === WebSocket.OPEN,
        );
        if (selectedChannelIdRef.current !== message.channelId && !isRequestedFocusPage) break;
        if (ctx.historyChannelIdRef.current !== message.channelId) ctx.historyChannelIdRef.current = message.channelId;

        const onlineMessages = filterHistoryForChannel(message.channelId, message.messages.filter(isValidChannelMessage));
        const socketContentRevision = parseChannelContentRevision(message.contentAuthority);
        const held = historyBook.get(message.channelId);
        const heldRevision = held?.contentRevision;
        const floor = historyRevisionFloor(held);
        if (floor !== undefined && socketContentRevision !== undefined && socketContentRevision < floor) break;

        const hasConditionalBase = message.unchanged === true && historyBook.has(message.channelId);
        if (message.unchanged === true && (!hasConditionalBase || socketContentRevision === undefined || socketContentRevision !== heldRevision)) {
          ctx.invalidateStaleChannelHistory?.(message.channelId);
          break;
        }
        const droppedRows = onlineMessages.length !== message.messages.length;
        if (!hasConditionalBase || droppedRows) {
          const recovering = ctx.humanHistoryFallback.recoverFromSocketPage({
            channelId: message.channelId,
            hasMore: message.hasMore,
            receivedMessages: onlineMessages,
            rawMessageCount: message.messages.length,
            historyHeadSequence: message.historyHeadSequence,
          });
          if (recovering || droppedRows) break;
        }
        if (message.openBundle) {
          applyChannelOpenBundleToCaches(queryClient, userId, message.openBundle, socketContentRevision);
        }
        const markHistorySettled = () => {
          ctx.setHistoryError(null);
          ctx.setLoadingHistory(false);
          ctx.lastHumanHistoryResponseRef.current = {
            channelId: message.channelId,
            receivedAt: performance.now(),
          };
        };
        if (hasConditionalBase) {
          if (typeof message.historyHeadSequence === "number") {
            ctx.noteAuthoritativeHistoryHead?.(message.channelId, message.historyHeadSequence);
          }
          if (onlineMessages.length > 0) {
            ctx.mergeAndRememberChannelHistory(message.channelId, onlineMessages);
            channelLive.blockStream.reconcileHistory(message.channelId, onlineMessages);
            prefetchPrivateConnectors(message.channelId, onlineMessages, PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS);
          }
          if (typeof message.historyHeadSequence === "number") historyBook.confirmHead(decodeHistoryHead(message));
          ctx.onFocusHistoryApplied(message.channelId);
          ctx.recordHistoryTailBase(message.channelId);
          markHistorySettled();
          break;
        }

        const generation = (socketHistoryGeneration.get(message.channelId) ?? 0) + 1;
        socketHistoryGeneration.set(message.channelId, generation);
        const commitChannelHistory = () => {
          const currentFloor = historyRevisionFloor(historyBook.get(message.channelId));
          if (currentFloor !== undefined && (socketContentRevision === undefined || socketContentRevision < currentFloor)) return;
          const onlineMaxSequence = onlineMessages.reduce(
            (max, item) => Math.max(max, typeof item.sequence === "number" ? item.sequence : 0),
            0,
          );
          const provesSequenceHead = historyPageProvesSequenceHead({ hasMore: message.hasMore });
          const hasConfirmedGap = typeof message.historyHeadSequence === "number" && message.historyHeadSequence > onlineMaxSequence;
          if (provesSequenceHead) {
            ctx.noteAuthoritativeHistoryHead?.(message.channelId, message.historyHeadSequence);
          } else if (!hasConfirmedGap && !historyBook.has(message.channelId) && onlineMaxSequence > 0) {
            ctx.noteAuthoritativeHistoryHead?.(message.channelId, onlineMaxSequence);
          }
          ctx.applyFocusHistory(message.channelId, {
            snapshot: decodeHistorySnapshot(message.channelId, { ...message, messages: onlineMessages }, {}),
            messages: onlineMessages,
            hasMore: message.hasMore,
            historyHeadSequence: message.historyHeadSequence,
            contentRevision: socketContentRevision,
          }, heldRevision);
          channelLive.blockStream.reconcileHistory(message.channelId, onlineMessages);
          if (!hasConfirmedGap && (provesSequenceHead || !historyBook.get(message.channelId)?.hasOlderMessages)) {
            ctx.recordHistoryTailBase(message.channelId);
          }
          markHistorySettled();
        };

        const activeToken = tokenRef.current;
        const channelSpaceId = message.openBundle?.spaceId ?? realtimeChannels.get(message.channelId)?.spaceId;
        if (
          activeToken
          && !historyBook.has(message.channelId)
          && hasMissingWindowLayoutDeps({
            queryClient,
            userId,
            spaceId: channelSpaceId,
            channelId: message.channelId,
            messages: onlineMessages,
          })
        ) {
          const targetChannelId = message.channelId;
          void hydrateMissingWindowLayoutDeps({
            queryClient,
            userId,
            spaceId: channelSpaceId,
            channelId: targetChannelId,
            token: activeToken,
            messages: onlineMessages,
          }).finally(() => {
            if (socketHistoryGeneration.get(targetChannelId) === generation) commitChannelHistory();
          });
        } else {
          commitChannelHistory();
          prefetchPrivateConnectors(message.channelId, onlineMessages, PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS);
        }
        break;
      }
      case "channel_open_bundle": {
        const revision = parseChannelContentRevision(message.contentAuthority);
        applyChannelOpenBundleToCaches(queryClient, userId, message, revision);
        if (message.channelId && historyBook.has(message.channelId)) {
          ctx.scheduleProductTailCachePersist?.(message.channelId);
        }
        break;
      }
      case "channel_message_received": {
        const entry = message.message;
        if (!isValidChannelMessage(entry)) break;
        invalidateChannelOpenBundleSidecars(queryClient, userId, entry.channelId);
        if (entry.from.kind === "agent") sidecarRefresh.request("conversation-memory-cursor-trail", entry.channelId);

        const isOwn = isOwnChannelMessage(entry, userId);
        if (message.clientMessageId && isOwn) {
          ctx.outboundClientIdsByMessageIdRef.current.set(entry.messageId, message.clientMessageId);
          acknowledgeOutbound(entry.channelId, message.clientMessageId);
        }
        const selected = selectedChannelIdRef.current === entry.channelId && ctx.historyChannelIdRef.current === entry.channelId;
        const alreadyCached = historyBook.messages(entry.channelId).some((m) => m.messageId === entry.messageId);
        let claimedOutboundClientId: string | undefined;
        if (isOwn) {
          claimedOutboundClientId = claimOutgoingClientIdForEntry(
            entry,
            ctx.outgoingMessagesRef.current,
            ctx.outboundClientIdsByMessageIdRef.current,
            ctx.outboundPreviewByClientIdRef.current,
          );
          if (claimedOutboundClientId) acknowledgeOutbound(entry.channelId, claimedOutboundClientId);
        }

        const merged = ctx.mergeAndRememberChannelHistory(entry.channelId, [entry], undefined, false);
        if (tailContiguity.contiguous(entry.channelId)) ctx.noteConsecutiveSequenceHead?.(entry.channelId, entry.sequence);
        if (selected && tokenRef.current && hasMissingPrivateConnectorResults(queryClient, userId, entry.channelId, [entry])) {
          void prefetchChannelPrivateConnectorResults(queryClient, {
            userId, token: tokenRef.current, channelId: entry.channelId, messages: [entry],
          });
        }

        channelLive.blockStream.committed(entry);
        commitWorkIfDone(entry);

        const nextAttention = message.notification?.attention;
        if (nextAttention) viewerReadsOf(userId).answered(entry.channelId);
        if (ctx.desktopBridgeRef.current && message.notification && !alreadyCached) {
          const targetChannel = realtimeChannels.get(entry.channelId);
          maybePushRecipientScopedNativeMessageNotification({
            entry,
            alreadyCached,
            notification: message.notification,
            userId,
            notifiedMessageIds: ctx.nativeNotifiedMessageIdsRef.current,
            bridge: ctx.desktopBridgeRef.current,
            channels: targetChannel ? [targetChannel] : [],
            spaces: ctx.spacesRef.current,
            routeSpaceId: ctx.routeSpaceIdRef.current,
            markNotified: ctx.markNativeMessageNotified,
          });
        }
        if (!alreadyCached && message.notification && entry.from.kind === "agent") noteAgentAnswered();
        if (selectedChannelIdRef.current === entry.channelId && isOwn && !claimedOutboundClientId) {
          ctx.queueChannelTimelineScroll(entry.channelId);
        }

        const instruction = isNonDocumentRuntimeRecord(entry);
        const arrival = {
          entry,
          preview: instruction ? undefined : channelLastMessagePreviewFromEntry(entry),
          known: alreadyCached,
          historyCount: historyMessageCountEstimate(merged),
          activity: instruction || channelActivityOf(entry.metadata) !== undefined,
        };
        const viewerReads = viewerReadsOf(userId);
        if (!viewerReads.has(entry.channelId)) viewerReads.hold(arrival);
        realtimeChannels.patchOne(
          entry.channelId,
          (channel) => {
            const base = nextAttention
              ? (updateChannelReadState([channel], entry.channelId, {
                attention: nextAttention,
                readSequence: undefined,
              })[0] ?? channel)
              : channel;
            const summarized = channelAfterMessage(base, arrival);
            return alreadyCached ? summarized : patchChannelAgentPresenceFromMessage(summarized, entry);
          },
          placeChannel,
          selected ? "catalog" : "live",
        );
        announceCatalogChange({
          kind: "message",
          channelId: entry.channelId,
          spaceId: realtimeChannels.get(entry.channelId)?.spaceId,
          at: entry.sentAt,
        });
        if (!alreadyCached) publishVoiceMessage("created", entry);
        break;
      }
      case "channel_message_updated": {
        if (!isValidChannelMessage(message.message)) break;
        invalidateChannelOpenBundleSidecars(queryClient, userId, message.channelId);
        if (message.message.from.kind === "agent" && !message.message.deletedAt && !message.message.recalledAt) {
          sidecarRefresh.request("page-message-edits", message.channelId);
          sidecarRefresh.request("conversation-memory-cursor-trail", message.channelId);
        }
        if (message.message.channelId !== message.channelId) break;
        const applyUpdate = () => {
          const previous = historyBook.get(message.channelId);
          const current = historyBook.applySocketUpdate(decodeHistoryEdit(message));
          if (current && current !== previous) {
            const stamp = ctx.productTailCacheHydratedStampsRef.current.get(message.channelId);
            if (
              stamp
              && stamp.appliedContentRevision === previous?.contentRevision
              && current.contentRevision !== undefined
              && current.contentRevision !== previous?.contentRevision
            ) {
              ctx.productTailCacheHydratedStampsRef.current.set(message.channelId, { appliedContentRevision: current.contentRevision });
            }
            ctx.syncChannelSummaryFromHistory(message.channelId, current.messages);
            ctx.scheduleProductTailCachePersist?.(message.channelId);
          }
          return current?.messages.find((row) => row.messageId === message.message.messageId);
        };
        if (message.message.deletedAt || message.message.recalledAt) {
          ctx.composerDraftAtom.updateChannel(
            channelKey(message.channelId),
            (draft) => reconcileRecalled(draft, message.message.messageId),
            { persist: "none" },
          );
          if (message.message.recalledAt && !message.message.deletedAt) applyUpdate();
          else if (ctx.invalidateStaleChannelHistory) ctx.invalidateStaleChannelHistory(message.channelId, decodeHistoryRemoval(message));
          else ctx.clearChannelHistory(message.channelId);
          channelLive.blockStream.committed(message.message);
          announceCatalogChange({ kind: "content", channelId: message.channelId });
          break;
        }
        const committed = applyUpdate();
        if (committed) channelLive.blockStream.committed(committed);
        const entry = committed ?? message.message;
        if (!committed && textEditAt(entry)) {
          const arrival = {
            entry,
            preview: channelLastMessagePreviewFromEntry(entry),
            known: true,
            historyCount: 0,
            activity: false,
          };
          const reads = viewerReadsOf(userId);
          if (!reads.has(entry.channelId)) reads.hold(arrival);
          realtimeChannels.patchOne(entry.channelId, (channel) => channelAfterMessage(channel, arrival), placeChannel, "live");
        }
        commitWorkIfDone(message.message);
        publishVoiceMessage("edited", message.message);
        break;
      }
      default:
        break;
    }
  }

  const fastLiveReceivers: Record<string, (decoded: unknown) => void> = {
    instance_live: (decoded) => channelLive.store.receive(decoded),
    channel_block_state: (decoded) => channelLive.blockStream.receive(decoded),
    working_presence: (decoded) => channelLive.presence.receive(decoded),
    channel_live_block_draft: (decoded) => channelLive.drafts.receive(decoded),
  };

  const openHumanSocket = createHumanSocketOpener({
    shared: isSharedHumanSocketEnabled(isExtensionCompanion()),
    userId,
    focusChannelId: () => {
      if (selectedChannelIdRef.current) return selectedChannelIdRef.current;
      if (ctx.requestedLiveChannelIdRef.current) return ctx.requestedLiveChannelIdRef.current;
      const route = appRouteInfo(currentBrowserLocation());
      const raw = route.view === "messages" ? route.channelKey || route.legacyChannelId : route.conversationKey;
      return raw ? routeChannelTarget(raw)?.channelId ?? null : null;
    },
    clientRole: isExtensionInlinePopover() ? "inline" : isExtensionCompanion() ? "panel" : "app",
  });

  const connection = new ReconnectingSocket<HumanSocketTransport>({
    open: async () => {
      await tokenGuard.prepareDialToken();
      return openHumanSocket(relayUrl());
    },
    onOpenError: (error) => (error instanceof RefusedHumanTokenError ? "stop" : "reconnect"),
    onOpen: (live) => {
      ctx.relaySocketRef.current = live;
      ctx.relayPushConnectedRef.current = false;
      live.send(JSON.stringify({
        type: "human_connect",
        token: tokenGuard.consumeDialToken(),
        requestId: "web-subscribe",
        device: {
          ...browserDevicePresence(ctx.desktopBridgeRef.current),
          capabilities: [
            HUMAN_CLIENT_INSTANCE_RECORDS,
            HUMAN_CLIENT_PRESENCE_DIGEST,
            HUMAN_CLIENT_PRESENCE_COVERAGE,
            HUMAN_CLIENT_INSTANCE_LIVE,
            BLOCK_STREAM_V1_CAPABILITY,
            HUMAN_CLIENT_WORKING_PRESENCE,
            HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN,
            HUMAN_CLIENT_LIVE_BLOCK_DRAFT,
            ...(isExtensionCompanion() ? [HUMAN_CLIENT_BROWSER_READ] : []),
          ],
        },
      }));
    },
    onPacket: (_live, frames) => {
      for (const frame of frames) {
        try {
          const decoded = frame.kind === "json" ? frame.value : (JSON.parse(String(frame.data)) as unknown);
          const claimedType = decoded !== null && typeof decoded === "object" && !Array.isArray(decoded)
            ? (decoded as { type?: unknown }).type
            : undefined;
          if (typeof claimedType === "string" && fastLiveReceivers[claimedType]) {
            fastLiveReceivers[claimedType]!(decoded);
            continue;
          }
          const catalogChanged = parseHumanChannelCatalogChangedMessage(decoded);
          const workspaceChanged = parseHumanWorkspaceResourceChangedMessage(decoded);
          if (
            (claimedType === "space_channel_catalog_changed" && !catalogChanged)
            || (claimedType === "workspace_resource_changed" && !workspaceChanged)
          ) {
            continue;
          }
          relayFrames.push(decodeChannelFrame(workspaceChanged ?? catalogChanged ?? (decoded as HumanServerMessage)));
        } catch (error) {
          repairPresenceConflict(error);
        }
      }
      relayFrames.flush();
    },
    onDown: () => {
      channelLive.socketDown();
      ctx.relaySocketRef.current = null;
      ctx.relayPushConnectedRef.current = false;
      setHumanPushConnected(false);
      tailContiguity.drop();
    },
    onClose: async (event) =>
      event.code === HUMAN_AUTH_REQUIRED_CLOSE_CODE ? tokenGuard.handleRefusal() : humanSocketCloseDecision(event.code),
    onRetry: markHumanPushRetrying,
    heartbeat: {
      intervalMs: RELAY_PUSH_PING_INTERVAL_MS,
      timeoutMs: RELAY_PUSH_PONG_TIMEOUT_MS,
      ping: (live) => live.send(HUMAN_HEARTBEAT_PING),
    },
    attempts: ctx.relayReconnectAttemptRef,
  });

  ctx.humanConnectionRef.current = connection;
  ctx.relaySocketProbeRef.current = () => connection.probe();
  connection.start();

  return () => {
    for (const timer of offlineReconcileTimers.values()) clearTimeout(timer);
    offlineReconcileTimers.clear();
    offlineReconcilePending.clear();
    connection.stop();
    if (ctx.humanConnectionRef.current === connection) ctx.humanConnectionRef.current = null;
    relayFrames.dispose();
    sidecarRefresh.dispose();
    channelLive.socketDown();
    ctx.relayPushConnectedRef.current = false;
    tailContiguity.drop();
    setHumanPushConnected(false);
    ctx.relaySocketProbeRef.current = null;
  };
}
