import {
  hrClassifyPacketFrame,
  hrEventsAffectShell,
  hrExtractNornRequestRef,
  hrPlanChannelHistoryGate,
  hrPlanChannelUpdatedEffects,
  hrPlanFocusChannelSource,
  hrPlanHistoryCommitWatermark,
  hrPlanMessageUpdated,
  hrPlanRegistrationQuotaRefetch,
  hrPlanSpaceMembershipEffects,
} from "#mbt/component_engines";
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
  BLOCK_STREAM_V1_CAPABILITY, normalizeHubUrl, DEFAULT_HUB_URL, ChannelPresenceConflict, presenceInstanceId,
  HUMAN_AUTH_INVALID_FAILURE_CODE, decodeChannelAgentPresence, isLiveAgentStatus, isNonDocumentRuntimeRecord,
  isValidBlockEvaluationTraceRecord, channelActivityOf, HUMAN_CLIENT_INSTANCE_RECORDS, HUMAN_CLIENT_PRESENCE_DIGEST,
  HUMAN_CLIENT_PRESENCE_COVERAGE, HUMAN_CLIENT_BROWSER_READ, HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN,
  parseHumanChannelCatalogChangedMessage, parseHumanWorkspaceResourceChangedMessage, HUMAN_AUTH_REQUIRED_CLOSE_CODE,
} from "@xmatrix/protocol";
import { admittedHumanSocketUrl, humanSocketCloseDecision } from "@/lib/app-client-compatibility";
import { AUTH_TOKEN_REJECTED_EVENT } from "@/lib/auth-context";
import { renewLiveSessionToken, resolveLiveSessionToken } from "@/lib/auth-events";
import { createHumanSocketTokenGuard, RefusedHumanTokenError } from "./human-relay-token-guard";
import type { LiveChannel, ChannelPresence, InstanceRecord, SerializedAgent, ObservabilityEvent, ChannelSnapshot, HumanServerMessage } from "@xmatrix/protocol";
import {
  agentPresenceEndsWaits, createChannelPresenceBatch, sameChannelCatalogState, isLlmTraceEvent,
  mergeObservabilityEvents, TRACE_EVENT_LIMIT, conversationViewOpen, attentionSummaryFromEvent,
  channelFreshInkReadStateFromEvent, channelReadSequenceFromEvent, updateChannelReadState,
  channelsWithAgentPresence, channelsAfterAgentInstanceOffline, mergeChannelListSnapshot, sortChannels,
  replaceSpace, replaceChannel, isThreadChannel, pushBrowserPath, isValidChannelMessage, isOwnChannelMessage,
  claimOutgoingClientIdForEntry, historyMessageCountEstimate, patchChannelAgentPresenceFromMessage,
  placeChannel, appRouteInfo, currentBrowserLocation, browserDevicePresence, RELAY_PUSH_PING_INTERVAL_MS,
  RELAY_PUSH_PONG_TIMEOUT_MS, HUMAN_HEARTBEAT_PING,
} from "./workspace-shell-modules";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { createChannelPresenceRepair } from "./channel-presence-repair";
import { createChannelSidecarRefresh } from "./channel-sidecar-refresh";
import { createMissingInstanceReconciler } from "./use-channel-reconcile";
import { createRealtimeFrameBatcher, humanFrameBatchKey } from "./realtime-frame-batcher";
import type { ChannelSnapshotFrame } from "./channel-frame-codec";
import { purgeThirdPartyAgentTraceReplicas } from "@/components/dashboard/agent-trace-replica";
import { setHumanPushConnected, invalidateWorkspaceResources, markHumanPushRetrying } from "./workspace-resource-push";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { applyChannelReadStateToCatalog } from "./channel-catalog-read-state";
import { applyMemberReadEvent } from "./mention-read-state";
import { commandResultHistoryMessage, filterHistoryForChannel, historyPageProvesSequenceHead, type HistoryPositionCursor } from "@/components/dashboard/channel-history";
import { forwardEmbedBrowserRead, announceEmbedOutboxAck, isExtensionCompanion, isExtensionInlinePopover } from "@/lib/extension-embed";
import { patchRegistrationCatalogQuota, type AgentRegistrationCatalogSnapshot } from "./registration-quota-patch";
import {
  applyChannelOpenBundleToCaches, channelEvaluationTracesQueryKey, hasMissingWindowLayoutDeps,
  hydrateMissingWindowLayoutDeps, invalidateChannelOpenBundleSidecars, prefetchMissingPageEditSnapshots, purgeStaleChannelPageEdits,
} from "./channel-open-bundle-cache";
import { openingTailEdits } from "./channel-opening-context";
import { channelCatalogContentRevision, channelCatalogHeadSequence } from "./channel-history-warmup";
import { mergeEvaluationTraceRecord } from "./proof-term-model";
import { channelAppPath, routeChannelTarget } from "@/components/dashboard/channel-links";
import { maybePushRecipientScopedNativeMessageNotification } from "./recipient-scoped-native-message-notification";
import { noteAgentAnswered } from "@/lib/star-prompt";
import { textEditAt } from "./flow-preview";
import { channelLastMessagePreviewFromEntry } from "./workspace-shell-formatters";
import { channelAfterMessage } from "./channel-message-summary";
import { channelKey, reconcileRecalled } from "@/components/dashboard/composer-draft-algebra";
import { createHumanSocketOpener, isSharedHumanSocketEnabled, type HumanSocketTransport } from "@/lib/connectivity/human-socket-transport";
import { ReconnectingSocket } from "@/lib/connectivity/reconnecting-socket";
import { decodeHistoryEdit, decodeHistoryHead, decodeHistoryRemoval, decodeHistorySnapshot, type HistoryRemoval } from "./channel-history-input";
import { decodeChannelFrame } from "./channel-frame-codec";
import { HUMAN_CLIENT_INSTANCE_LIVE, HUMAN_CLIENT_LIVE_BLOCK_DRAFT, HUMAN_CLIENT_WORKING_PRESENCE } from "@xmatrix/protocol/connections/human";
import type { ChannelLive } from "./channel-live";
import { PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS, hasMissingPrivateConnectorResults, prefetchChannelPrivateConnectorResults } from "@/lib/private-connector-result";
import { parseChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";
import { buildVoiceChannelMessageEvent, publishSpaceLiveEvent } from "@/components/voice/space-live-events";

const UNPLACED_PRESENCE_GRACE_MS = 250;
const OFFLINE_RECONCILE_GRACE_MS = 600;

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
  hasPendingOpeningBundle?: (channelId: string) => boolean;
  historyBook: HistoryBook;
  isWarmingFlow: (channelId: string) => boolean;
  historyChannelIdRef: React.RefObject<string | null>;
  humanConnectionRef: React.RefObject<ReconnectingSocket<HumanSocketTransport> | null>;
  humanHistoryFallback: HumanFocusHistoryHttpFallback;
  invalidateAgentTraceChannels: (channelIds: readonly string[], currentTargetAction: "reload" | "close") => void;
  lastHumanFocusRequestRef: React.RefObject<{ socket: SocketTransport; channelId: string | null; sentAt: number } | null>;
  lastHumanHistoryResponseRef: React.RefObject<{ channelId: string; receivedAt: number } | null>;
  markNativeMessageNotified: (messageId: string | null | undefined) => void;
  mergeAndRememberChannelHistory: (channelId: string, incoming: ChannelMessage[], nextHasOlderMessages?: boolean, summarize?: boolean, olderPositionCursor?: HistoryPositionCursor, contentRevision?: number | null) => ChannelMessage[];
  nativeNotifiedMessageIdsRef: React.RefObject<Set<string>>;
  noteAuthoritativeHistoryHead?: (channelId: string, headSequence: number | undefined) => void;
  noteConsecutiveSequenceHead?: (channelId: string, sequence: number | undefined) => void;
  observeCatalogHighWater?: (channel: ChannelSnapshot) => void;
  observeChannelReadSequence: (channelId: string, sequence: number) => void;
  syncChannelSummaryFromHistory: (channelId: string, messages: ChannelMessage[]) => void;
  scheduleProductTailCachePersist?: (channelId: string) => void;
  outboundClientIdsByMessageIdRef: React.RefObject<Map<string, string>>;
  outboundPreviewByClientIdRef: React.RefObject<Map<string, { sentAt: string; attachments: ChannelAttachment[] }>>;
  outgoingMessagesRef: React.RefObject<OutgoingMessage[]>;
  queryClient: QueryClient;
  queueChannelTimelineScroll: (channelId: string) => void;
  realtimeAgents: RealtimeCollection<SerializedAgent>;
  realtimeChannels: RealtimeChannels;
  reconcileAgentTraceChannelAccess: (nextChannels: ChannelSnapshot[], options?: { revalidateAll?: boolean }) => void;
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

export function startHumanRelay(ctx: HumanRelayContext): (() => void) | undefined {
  const {
    applyFocusHistory, onFocusHistoryApplied, productTailCacheHydratedStampsRef, agentTraceTargetRef,
    broadcastOutgoingRemove, cancelAgentTraceHistoryBootstrap, channelLive, channelReadStateUserIdRef,
    channelsRef, clearChannelHistory, invalidateStaleChannelHistory, composerDraftAtom, desktopBridgeRef,
    eventsRef, forgetDeletedChannel, getAuthoritativeHistoryHead, hasToken, historyBook, historyChannelIdRef,
    humanConnectionRef, humanHistoryFallback, invalidateAgentTraceChannels, lastHumanFocusRequestRef,
    lastHumanHistoryResponseRef, markNativeMessageNotified, mergeAndRememberChannelHistory,
    nativeNotifiedMessageIdsRef, noteAuthoritativeHistoryHead, noteConsecutiveSequenceHead, observeCatalogHighWater,
    observeChannelReadSequence, outboundClientIdsByMessageIdRef, outboundPreviewByClientIdRef, outgoingMessagesRef,
    queryClient, queueChannelTimelineScroll, realtimeAgents, realtimeChannels, reconcileAgentTraceChannelAccess,
    reconcileInstances, reconcileUnconfirmedOnReconnectRef, recordHistoryTailBase, relayPushConnectedRef,
    relayReconnectAttemptRef, tailContiguity, relaySocketProbeRef, relaySocketRef, requestedLiveChannelIdRef,
    routeSpaceIdRef, scheduleProductTailCachePersist, syncChannelSummaryFromHistory, selectedChannelIdRef,
    setAgentsError, setAgentTraceHistoryBootstrapRevision, setAgentTraceHistoryPanelState, setAgentTraceReplicas,
    setAgentTraceTarget, setBrowserPath, setChannels, setConnectedSocket, setEventsState, setHistoryError,
    setLoadingHistory, setOutgoingMessages, setSelectedChannelId, setSpaces, setView, spacesRef, tokenRef, user,
    viewerReadsOf, viewRef,
  } = ctx;
  if (!hasToken || !user) return;
  const userId = user.id;
  const socketHistoryGeneration = new Map<string, number>();
  let connectedBefore = false;
  const sidecarRefresh = createChannelSidecarRefresh((kind, channelId) => {
    void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain({ userId }, kind, [channelId]) });
  }, ctx.isWarmingFlow);

  const relayUrl = () => admittedHumanSocketUrl(normalizeHubUrl(process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL), userId);
  const tokenGuard = createHumanSocketTokenGuard({
    getCurrentToken: () => tokenRef.current,
    resolveLiveToken: resolveLiveSessionToken,
    renewToken: async (rejectedToken) => {
      const renewed = await renewLiveSessionToken(rejectedToken, { forceRefresh: true });
      if (!renewed && typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_TOKEN_REJECTED_EVENT));
      return renewed;
    },
  });
  const refuseSocket = () => {
    if (!connection.current) return;
    connection.pause(4000);
    void tokenGuard.handleRefusal().then((d) => { if (d === "reconnect") connection.replace(); });
  };

  const refreshEndedWaits = (held: LiveChannel | undefined, presence: ChannelPresence | undefined) => {
    if (!held || !presence || !agentPresenceEndsWaits(held.presence, presence)) return;
    void queryClient.invalidateQueries({ exact: true, queryKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId: held.spaceId }) });
    void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.channels({ userId, spaceId: held.spaceId }), predicate: (q) => q.queryKey[5] === "catalog" && q.queryKey[7] === "unread" });
  };

  const receiveInstanceRecords = (records: readonly InstanceRecord[], channelId?: string) => {
    const before = new Map(records.map((r) => [r.channelId, realtimeChannels.get(r.channelId)]));
    const beforeStatus = new Map(records.map((r) => [r.id, realtimeChannels.instances.get(r.id)?.status]));
    realtimeChannels.instances.receive(records, channelId);
    const touchedSpaces = new Set<string>();
    for (const r of records) {
      const prev = beforeStatus.get(r.id);
      const next = realtimeChannels.instances.get(r.id)?.status;
      const spaceId = realtimeChannels.get(r.channelId)?.spaceId ?? before.get(r.channelId)?.spaceId;
      if (next) publishSpaceLiveEvent({ kind: "agent_instance_state", ...(spaceId ? { spaceId } : {}), channelId: r.channelId, instanceId: r.id, channelInstanceId: r.channelInstanceId, agentName: r.agentName, status: next, at: Date.now() });
      if (prev !== next && isLiveAgentStatus(prev) !== isLiveAgentStatus(next) && spaceId) touchedSpaces.add(spaceId);
    }
    for (const [id, held] of before) refreshEndedWaits(held, realtimeChannels.get(id)?.presence);
    for (const spaceId of touchedSpaces) {
      void queryClient.invalidateQueries({ exact: true, queryKey: xmatrixQueryKeys.domain({ userId }, "page-tree-agents", [spaceId]), refetchType: viewRef.current === "pages" ? "active" : "none" });
    }
  };

  const repairPresenceConflict = createChannelPresenceRepair((channelId) => {
    const ch = realtimeChannels.get(channelId);
    if (ch) announceCatalogChange({ kind: "presence", spaceId: ch.spaceId, channelId: ch.id });
  });
  const repairUnplacedPresence = (error: unknown) => {
    if (!(error instanceof ChannelPresenceConflict) || !error.instanceId) return repairPresenceConflict(error);
    const { channelId, instanceId } = error;
    window.setTimeout(() => { if (!realtimeChannels.get(channelId)?.presence?.instances.has(presenceInstanceId(instanceId))) repairPresenceConflict(error); }, UNPLACED_PRESENCE_GRACE_MS);
  };

  const missingReconciler = createMissingInstanceReconciler({ realtimeChannels, reconcileInstances, getSelectedChannelId: () => selectedChannelIdRef.current });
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
      if (pending && [...pending].some((id) => { const cur = realtimeChannels.instances.get(id); return Boolean(cur && isLiveAgentStatus(cur.status)); })) {
        void reconcileInstances(channelId);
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
        const prev = routedBatch; routedBatch = undefined;
        const cur = realtimeChannels.getSnapshot();
        return (channelBatch = createChannelPresenceBatch(cur, prev?.takeRouting(cur)));
      };
      const flushPresence = () => {
        const inc = presence; presence = [];
        for (const a of inc) {
          try { channels().applyPresence([a]); } catch (e) { if (e instanceof ChannelPresenceConflict) unplaced.push(a); else repairPresenceConflict(e); }
        }
      };
      const placeUnplaced = (last: boolean) => {
        const waiting = unplaced; unplaced = [];
        for (const a of waiting) {
          try { channels().applyPresence([a]); } catch (e) { if (last) repairUnplacedPresence(e); else unplaced.push(a); }
        }
      };
      const flushState = (kind: "live" | "catalog" = "live") => {
        flushPresence();
        if (pendingActivities.length) { const a = pendingActivities; pendingActivities = []; realtimeChannels.instances.receiveActivity(a); missingReconciler.observeActivities(a); }
        if (agents.length) { const a = agents; agents = []; realtimeAgents.receive(a); }
        const completed = channelBatch; channelBatch = null;
        if (completed) {
          const live = kind === "live" ? completed.getLiveUpdates() : undefined;
          if (live) realtimeChannels.receive(live, completed.acceptLiveSnapshot);
          else realtimeChannels.commit(completed.getCommit(), kind);
          routedBatch = completed;
        }
      };
      for (const frame of frames) {
        try {
          if (frame.type === "presence" || frame.type === "enhanced_presence" || frame.type === "presence_digest") {
            const inc = (frame.type === "presence_digest" ? frame.agents : [frame.agent]).filter((a) => typeof a?.id === "string" && a.id.length > 0);
            agents.push(...inc);
            presence.push(...inc.filter((a) => !(a.instances ?? []).some((i) => i.channelId && realtimeChannels.instances.hasChannel(i.channelId))));
          } else if (frame.type === "instance_activity") {
            if (Array.isArray(frame.activities) && frame.activities.length) pendingActivities.push(...frame.activities);
          } else if (frame.type === "channel_updated") {
            flushPresence();
            observeCatalogHighWater?.(frame.channel);
            let plan: { invalidateAgentTrace: boolean; clearHistory: boolean; sidecarAction: "none" | "invalidate_sidecars" | "purge_page_edits"; flushCatalog: boolean; announceStructure: boolean } = {
              invalidateAgentTrace: false, clearHistory: false, sidecarAction: "none", flushCatalog: false, announceStructure: false,
            };
            const { updated } = channels().applyChannel(frame.channel, (previous, upd) => {
              const catPrev = realtimeChannels.getCatalog(frame.channel.id);
              plan = JSON.parse(hrPlanChannelUpdatedEffects(JSON.stringify({
                hasPrevious: Boolean(previous), sameAsPrevious: Boolean(previous && sameChannelCatalogState(previous, upd)),
                hasCatalogPrevious: Boolean(catPrev), sameAsCatalogPrevious: Boolean(catPrev && sameChannelCatalogState(catPrev, upd)),
                prevMode: previous?.mode ?? "", nextMode: upd.mode ?? "", prevSpaceId: previous?.spaceId ?? "", nextSpaceId: upd.spaceId ?? "",
                prevHead: channelCatalogHeadSequence(previous), nextHead: channelCatalogHeadSequence(upd),
                prevRev: channelCatalogContentRevision(previous) ?? 0, nextRev: channelCatalogContentRevision(upd) ?? 0,
                channelId: upd.id, selectedChannelId: selectedChannelIdRef.current ?? "",
                prevName: previous?.name ?? "", nextName: upd.name ?? "", prevMetaKind: String(previous?.metadata?.kind ?? ""), nextMetaKind: String(upd.metadata?.kind ?? ""),
              })));
              if (plan.invalidateAgentTrace) invalidateAgentTraceChannels([frame.channel.id], "reload");
              if (plan.clearHistory) clearChannelHistory(frame.channel.id);
              const nextRev = channelCatalogContentRevision(upd);
              if (plan.sidecarAction === "purge_page_edits") purgeStaleChannelPageEdits(queryClient, userId, upd.id, nextRev);
              else if (plan.sidecarAction === "invalidate_sidecars") invalidateChannelOpenBundleSidecars(queryClient, userId, upd.id, nextRev);
            });
            placeUnplaced(false);
            if (plan.flushCatalog) flushState("catalog");
            if (plan.announceStructure) announceCatalogChange({ kind: "structure", spaceId: updated.spaceId });
          } else if (frame.type === "observable_event") {
            flushState();
            if (!isLlmTraceEvent(frame.event)) events.push(frame.event);
            handleRelayMessage(frame);
          } else { flushState(); handleRelayMessage(frame); }
        } catch (error) { repairPresenceConflict(error); }
      }
      flushPresence(); placeUnplaced(true); flushState();
      if (events.length) {
        const merged = mergeObservabilityEvents(eventsRef.current, events, TRACE_EVENT_LIMIT);
        eventsRef.current = merged;
        if (hrEventsAffectShell(viewRef.current, events.map((e) => e.type))) setEventsState(merged);
      }
    },
  });

  function handleRelayMessage(message: ChannelSnapshotFrame) {
    switch (message.type) {
      case "instance_activity": realtimeChannels.instances.receiveActivity(message.activities); missingReconciler.observeActivities(message.activities); break;
      case "instance_records": receiveInstanceRecords(message.records); break;
      case "error":
        if (message.requestId === "web-subscribe" && !relayPushConnectedRef.current && message.failure?.code === HUMAN_AUTH_INVALID_FAILURE_CODE) { refuseSocket(); break; }
        humanHistoryFallback.recoverFromSocketError(message.requestId, message.message);
        break;
      case "human_connected": {
        setAgentTraceReplicas((cur) => purgeThirdPartyAgentTraceReplicas(cur, userId));
        if (agentTraceTargetRef.current && agentTraceTargetRef.current.ownerUserId !== userId) {
          cancelAgentTraceHistoryBootstrap(); setAgentTraceHistoryPanelState(null); setAgentTraceHistoryBootstrapRevision((c) => c + 1);
        }
        tokenGuard.markAccepted(); relayPushConnectedRef.current = true; setHumanPushConnected(true);
        setConnectedSocket(tailContiguity.connection()); connection.markHealthy();
        if (connectedBefore) {
          const id = { userId };
          void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.spaces(id) });
          void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(id, "workspace-projects") });
          void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(id, "workspace-events") });
          void invalidateWorkspaceResources(queryClient);
          void queryClient.invalidateQueries({ queryKey: ["agent-launches"] });
        }
        void reconcileInstances(); missingReconciler.observeInvocationsChanged(selectedChannelIdRef.current ?? undefined); connectedBefore = true; reconcileUnconfirmedOnReconnectRef.current?.();
        sendHumanChannelFocus({
          channelId: conversationViewOpen(viewRef.current) ? selectedChannelIdRef.current : null,
          socket: connection.current, connected: true, selectedChannelIdRef, historyChannelIdRef,
          lastHumanFocusRequestRef, channelLive, historyBook, getAuthoritativeHistoryHead,
        });
        announceCatalogChange({ kind: "reconnect" });
        break;
      }
      case "space_channel_catalog_changed": {
        announceCatalogChange({ kind: "revision", spaceId: message.spaceId, revision: message.revision });
        const fid = selectedChannelIdRef.current;
        if (fid && realtimeChannels.get(fid)?.spaceId === message.spaceId) channelLive.rewatch();
        break;
      }
      case "workspace_resource_changed": {
        const detail = { spaceId: message.spaceId, resource: message.resource, revision: message.revision, ...(message.channelId ? { channelId: message.channelId } : {}) };
        window.dispatchEvent(new CustomEvent("xmatrix:workspace-resource-changed", { detail }));
        publishSpaceLiveEvent({ kind: "resource_changed", ...detail, at: Date.now() });
        break;
      }
      case "observable_event": {
        const ev = message.event;
        if (ev.type === "channel_attention_updated" && ev.channelId) {
          const attention = attentionSummaryFromEvent(ev);
          const readSequence = channelReadSequenceFromEvent(ev);
          const freshInkReadState = channelFreshInkReadStateFromEvent(ev);
          if (readSequence !== undefined) { channelReadStateUserIdRef.current = userId; observeChannelReadSequence(ev.channelId, readSequence); }
          if (attention || readSequence !== undefined || freshInkReadState) {
            const update = { attention, readSequence, ...(freshInkReadState ? { freshInkReadState } : {}) };
            viewerReadsOf(userId).answered(ev.channelId);
            realtimeChannels.patchOne(ev.channelId, (ch) => updateChannelReadState([ch], ev.channelId!, update)[0] ?? ch);
            if (userId) applyChannelReadStateToCatalog({ client: queryClient, prefix: xmatrixQueryKeys.all({ userId }), readStates: new Map([[ev.channelId, update]]) });
          }
        }
        if (ev.type === "channel_member_read_updated") {
          if (ev.channelId) realtimeChannels.patchOne(ev.channelId, (ch) => applyMemberReadEvent([ch], ev)[0] ?? ch);
          else setChannels((cur) => applyMemberReadEvent(cur, ev));
        }
        if (ev.type === "channel_document_comments_updated" && ev.channelId) publishSpaceLiveEvent({ kind: "channel_document_comments_updated", channelId: ev.channelId, at: Date.now() });
        if (ev.type === "channel_invocations_changed" && ev.channelId) {
          void queryClient.invalidateQueries({ queryKey: ["agent-launches", ev.channelId] });
          missingReconciler.observeInvocationsChanged(ev.channelId);
          const sid = realtimeChannels.get(ev.channelId)?.spaceId;
          publishSpaceLiveEvent({ kind: "channel_invocations_changed", ...(sid ? { spaceId: sid } : {}), channelId: ev.channelId, at: Date.now() });
        }
        if (ev.type === "channel_evaluation_trace_updated" && ev.channelId && userId && isValidBlockEvaluationTraceRecord(ev.metadata?.trace)) {
          const rawTrace = ev.metadata.trace;
          queryClient.setQueryData<readonly BlockEvaluationTraceRecord[]>(channelEvaluationTracesQueryKey(userId, ev.channelId), (prev) => mergeEvaluationTraceRecord(prev, rawTrace));
        }
        if (ev.type === "presence_updated" && ev.channelId) {
          const records = ev.metadata?.instanceRecords;
          if (Array.isArray(records)) { receiveInstanceRecords(records, ev.channelId); break; }
          if (realtimeChannels.instances.hasChannel(ev.channelId)) break;
          const agents = ev.metadata?.presenceCoverage === "agents" ? decodeChannelAgentPresence(ev.channelId, ev.metadata.memberPresence) : undefined;
          if (agents) {
            const held = realtimeChannels.get(ev.channelId);
            setChannels((cur) => channelsWithAgentPresence(cur, ev.channelId!, agents));
            refreshEndedWaits(held, agents);
          } else {
            const sid = realtimeChannels.get(ev.channelId)?.spaceId;
            if (sid) announceCatalogChange({ kind: "presence", spaceId: sid, channelId: ev.channelId });
          }
        }
        if (ev.type === "channel_message_interactions_updated" && ev.channelId) {
          const answered = commandResultHistoryMessage(historyBook.messages(ev.channelId), ev.metadata);
          if (answered) mergeAndRememberChannelHistory(ev.channelId, [answered], undefined, false);
          const { messageId, annotationId } = ev.metadata ?? {};
          const ref = (typeof messageId === "string" && typeof annotationId === "string" && annotationId.endsWith(":norn-request"))
            ? (parseNornRequestCardMetadata(answered?.metadata)?.ref ?? (hrExtractNornRequestRef(messageId, annotationId) || undefined))
            : undefined;
          if (ref) void queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes("norn-request") && q.queryKey.at(-1) === ref });
        }
        if (ev.type === "agent_disconnected") {
          const instanceId = typeof ev.metadata?.instanceId === "string" ? ev.metadata.instanceId : undefined;
          setChannels((cur) => channelsAfterAgentInstanceOffline(cur, { channelId: ev.channelId, agentId: ev.agentId, instanceId }));
          scheduleOfflineReconcile(ev.channelId, instanceId);
        }
        break;
      }
      case "agent_lifecycle":
        if (message.status === "offline") {
          setChannels((cur) => channelsAfterAgentInstanceOffline(cur, message));
          scheduleOfflineReconcile(message.channelId, message.instanceId);
          if (message.channelId && message.instanceId) {
            const sid = realtimeChannels.get(message.channelId)?.spaceId;
            publishSpaceLiveEvent({ kind: "agent_instance_state", ...(sid ? { spaceId: sid } : {}), channelId: message.channelId, instanceId: message.instanceId, ...(message.agentName ? { agentName: message.agentName } : {}), status: "offline", at: Date.now() });
          }
        }
        break;
      case "channel_list":
        channelReadStateUserIdRef.current = userId;
        reconcileAgentTraceChannelAccess(message.channels, { revalidateAll: true });
        setChannels((cur) => {
          const reads = viewerReadsOf(userId);
          const merged = mergeChannelListSnapshot(cur, message.channels);
          const settled = merged.map((ch) => reads.settle(ch));
          return settled.some((ch, i) => ch !== merged[i]) ? sortChannels(settled) : merged;
        });
        break;
      case "space_created": setSpaces((cur) => replaceSpace(cur, message.space)); break;
      case "space_updated":
      case "space_member_upserted":
      case "space_member_removed": {
        const retainsAccess = message.space.ownerId === userId || message.space.members.some((m) => m.userId === userId);
        const plan = JSON.parse(hrPlanSpaceMembershipEffects(JSON.stringify({
          type: message.type, retainsAccess, hasGlobalTraceTarget: Boolean(agentTraceTargetRef.current && !agentTraceTargetRef.current.channelId),
        }))) as { resetLaunchTargets: boolean; traceAction: "reload" | "close"; globalTraceAction: "none" | "bump" | "clear"; spaceAction: "replace" | "remove_revoke" };
        if (plan.resetLaunchTargets) void queryClient.resetQueries({ queryKey: xmatrixQueryKeys.domain({ userId }, "space-launch-targets", [message.space.id]), exact: true });
        invalidateAgentTraceChannels(channelsRef.current.filter((c) => c.spaceId === message.space.id).map((c) => c.id), plan.traceAction);
        if (plan.globalTraceAction !== "none") {
          cancelAgentTraceHistoryBootstrap(); setAgentTraceHistoryPanelState(null);
          if (plan.globalTraceAction === "bump") setAgentTraceHistoryBootstrapRevision((c) => c + 1); else setAgentTraceTarget(null);
        }
        if (plan.spaceAction === "replace") setSpaces((cur) => replaceSpace(cur, message.space));
        else { setSpaces((cur) => cur.filter((s) => s.id !== message.space.id)); ctx.onSpaceRevoked?.(message.space.id); }
        break;
      }
      case "space_deleted":
        invalidateAgentTraceChannels(channelsRef.current.filter((c) => c.spaceId === message.spaceId).map((c) => c.id), "close");
        setSpaces((cur) => cur.filter((s) => s.id !== message.spaceId));
        ctx.onSpaceRevoked?.(message.spaceId);
        break;
      case "agent_list": realtimeAgents.set(message.agents); setAgentsError(null); break;
      case "browser_read_requested":
        forwardEmbedBrowserRead({ requestId: message.requestId, channelId: message.channelId, target: message.target, agentName: message.agentName });
        break;
      case "registration_quota": {
        realtimeChannels.receiveQuota(message.registration, message.usage);
        const catalogPrefix = xmatrixQueryKeys.domain({ userId }, "agent-registration-catalog");
        let patchedAny = false;
        queryClient.setQueriesData<AgentRegistrationCatalogSnapshot>({ queryKey: catalogPrefix }, (cur) => {
          const { next, matched } = patchRegistrationCatalogQuota(cur, message.registration, message.usage);
          if (matched) patchedAny = true;
          return next;
        });
        const refetch = hrPlanRegistrationQuotaRefetch(patchedAny, viewRef.current);
        if (refetch !== "none") void queryClient.invalidateQueries({ queryKey: catalogPrefix, refetchType: refetch === "active" ? "active" : "none" });
        break;
      }
      case "channel_created":
        setChannels((cur) => replaceChannel(cur, message.channel));
        announceCatalogChange({ kind: "structure", spaceId: message.channel.spaceId });
        if (message.channel.spaceId) publishSpaceLiveEvent({ kind: "channel_created", spaceId: message.channel.spaceId, channelId: message.channel.id, channelName: message.channel.name || message.channel.id, at: Date.now() });
        break;
      case "app_connector_result_channels": {
        setChannels((cur) => message.channels.reduce<readonly ChannelSnapshot[]>((acc, ch) => replaceChannel(acc, ch), cur));
        if (!outboundClientIdsByMessageIdRef.current.has(message.sourceMessageId)) break;
        const targetThread = message.channels.find((c) => isThreadChannel(c)) || message.channels[0];
        if (targetThread) {
          const nextPath = channelAppPath(targetThread, spacesRef.current);
          setView("messages"); setSelectedChannelId(targetThread.id); pushBrowserPath(nextPath); setBrowserPath(nextPath);
        }
        break;
      }
      case "channel_deleted": forgetDeletedChannel(message.channelId); break;
      case "channel_topic_updated":
        realtimeChannels.patchOne(message.channelId, (ch) => ({ ...ch, topic: message.topic, updatedAt: message.updatedAt }), placeChannel);
        announceCatalogChange({ kind: "structure", spaceId: realtimeChannels.get(message.channelId)?.spaceId });
        break;
      case "channel_history": {
        const reqFocus = lastHumanFocusRequestRef.current;
        const isRequestedFocusPage = Boolean(reqFocus && reqFocus.channelId === message.channelId && reqFocus.socket.readyState === WebSocket.OPEN);
        const onlineMessages = filterHistoryForChannel(message.channelId, message.messages.filter(isValidChannelMessage));
        const socketContentRevision = parseChannelContentRevision(message.contentAuthority);
        const held = historyBook.get(message.channelId);
        const heldRevision = held?.contentRevision;
        const floor = historyRevisionFloor(held);
        const gate = JSON.parse(hrPlanChannelHistoryGate(JSON.stringify({
          channelId: message.channelId, selectedChannelId: selectedChannelIdRef.current ?? "", isRequestedFocusPage,
          hasFloor: floor !== undefined, floorRev: floor ?? 0, hasSocketRev: socketContentRevision !== undefined, socketRev: socketContentRevision ?? 0,
          unchanged: message.unchanged === true, hasBookEntry: historyBook.has(message.channelId),
          hasHeldRev: heldRevision !== undefined, heldRev: heldRevision ?? 0, rawCount: message.messages.length, onlineCount: onlineMessages.length,
        }))) as { action: "ignore" | "invalidate_stale" | "conditional" | "full"; checkRecovery?: boolean; droppedRows?: boolean };
        if (gate.action === "ignore") break;
        if (historyChannelIdRef.current !== message.channelId) historyChannelIdRef.current = message.channelId;
        if (gate.action === "invalidate_stale") { invalidateStaleChannelHistory?.(message.channelId); break; }
        if (gate.checkRecovery) {
          const recovering = humanHistoryFallback.recoverFromSocketPage({ channelId: message.channelId, hasMore: message.hasMore, receivedMessages: onlineMessages, rawMessageCount: message.messages.length, historyHeadSequence: message.historyHeadSequence });
          if (recovering || gate.droppedRows) break;
        }
        if (message.openBundle) {
          applyChannelOpenBundleToCaches(queryClient, userId, message.openBundle, socketContentRevision);
          const bundleSpaceId = message.openBundle.spaceId;
          if (
            tokenRef.current
            && selectedChannelIdRef.current === message.channelId
            && bundleSpaceId
            && socketContentRevision !== undefined
            && message.openBundle.pageEdits?.spaceId === bundleSpaceId
            && onlineMessages.length > 0
          ) {
            const targetChannel = realtimeChannels.get(message.channelId);
            const targetSpaceMeta = spacesRef.current.find((sp) => sp.id === bundleSpaceId)?.metadata ?? null;
            void prefetchMissingPageEditSnapshots(
              queryClient,
              userId,
              bundleSpaceId,
              tokenRef.current,
              openingTailEdits(
                queryClient,
                userId,
                message.channelId,
                { messages: onlineMessages, contentRevision: socketContentRevision },
                { channel: targetChannel, spaceMetadata: targetSpaceMeta },
              ),
            );
          }
        }
        if (gate.action === "conditional") {
          if (typeof message.historyHeadSequence === "number") noteAuthoritativeHistoryHead?.(message.channelId, message.historyHeadSequence);
          if (onlineMessages.length > 0) {
            mergeAndRememberChannelHistory(message.channelId, onlineMessages);
            channelLive.blockStream.reconcileHistory(message.channelId, onlineMessages);
            if (tokenRef.current && hasMissingPrivateConnectorResults(queryClient, userId, message.channelId, onlineMessages)) {
              void prefetchChannelPrivateConnectorResults(queryClient, { userId, token: tokenRef.current, channelId: message.channelId, messages: onlineMessages, timeoutMs: PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS });
            }
          }
          if (typeof message.historyHeadSequence === "number") historyBook.confirmHead(decodeHistoryHead(message));
          onFocusHistoryApplied(message.channelId); recordHistoryTailBase(message.channelId);
          setHistoryError(null); setLoadingHistory(false);
          lastHumanHistoryResponseRef.current = { channelId: message.channelId, receivedAt: performance.now() };
          break;
        }
        const generation = (socketHistoryGeneration.get(message.channelId) ?? 0) + 1;
        socketHistoryGeneration.set(message.channelId, generation);
        const commitChannelHistory = () => {
          const curFloor = historyRevisionFloor(historyBook.get(message.channelId));
          const onlineMax = onlineMessages.reduce((mx, item) => Math.max(mx, typeof item.sequence === "number" ? item.sequence : 0), 0);
          const provesHead = historyPageProvesSequenceHead({ hasMore: message.hasMore });
          const wm = JSON.parse(hrPlanHistoryCommitWatermark(JSON.stringify({
            hasCurrentFloor: curFloor !== undefined, currentFloor: curFloor ?? 0, hasSocketRev: socketContentRevision !== undefined, socketRev: socketContentRevision ?? 0,
            provesSequenceHead: provesHead, hasHistoryHeadSequence: typeof message.historyHeadSequence === "number", historyHeadSequence: message.historyHeadSequence ?? 0,
            onlineMaxSequence: onlineMax, hadBookEntry: historyBook.has(message.channelId),
          }))) as { abort: boolean; hasConfirmedGap?: boolean; noteWatermark?: "head_sequence" | "online_max" | "none" };
          if (wm.abort) return;
          if (wm.noteWatermark === "head_sequence") noteAuthoritativeHistoryHead?.(message.channelId, message.historyHeadSequence);
          else if (wm.noteWatermark === "online_max") noteAuthoritativeHistoryHead?.(message.channelId, onlineMax);
          applyFocusHistory(message.channelId, {
            snapshot: decodeHistorySnapshot(message.channelId, { ...message, messages: onlineMessages }, {}),
            messages: onlineMessages, hasMore: message.hasMore, historyHeadSequence: message.historyHeadSequence, contentRevision: socketContentRevision,
          }, heldRevision);
          channelLive.blockStream.reconcileHistory(message.channelId, onlineMessages);
          if (!wm.hasConfirmedGap && (provesHead || !historyBook.get(message.channelId)?.hasOlderMessages)) recordHistoryTailBase(message.channelId);
          setHistoryError(null); setLoadingHistory(false);
          lastHumanHistoryResponseRef.current = { channelId: message.channelId, receivedAt: performance.now() };
        };
        const activeToken = tokenRef.current;
        const channelSpaceId = message.openBundle?.spaceId ?? realtimeChannels.get(message.channelId)?.spaceId;
        const waitingOnOpeningBundle = !message.openBundle && Boolean(ctx.hasPendingOpeningBundle?.(message.channelId));
        if (activeToken && !waitingOnOpeningBundle && !historyBook.has(message.channelId) && hasMissingWindowLayoutDeps({ queryClient, userId, spaceId: channelSpaceId, channelId: message.channelId, messages: onlineMessages })) {
          void hydrateMissingWindowLayoutDeps({ queryClient, userId, spaceId: channelSpaceId, channelId: message.channelId, token: activeToken, messages: onlineMessages })
            .finally(() => { if (socketHistoryGeneration.get(message.channelId) === generation) commitChannelHistory(); });
        } else {
          commitChannelHistory();
          if (activeToken && hasMissingPrivateConnectorResults(queryClient, userId, message.channelId, onlineMessages)) {
            void prefetchChannelPrivateConnectorResults(queryClient, { userId, token: activeToken, channelId: message.channelId, messages: onlineMessages, timeoutMs: PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS });
          }
        }
        break;
      }
      case "channel_open_bundle": {
        const bundleRevision = parseChannelContentRevision(message.contentAuthority);
        applyChannelOpenBundleToCaches(queryClient, userId, message, bundleRevision);
        if (message.channelId && historyBook.has(message.channelId)) {
          scheduleProductTailCachePersist?.(message.channelId);
          const heldWin = historyBook.get(message.channelId);
          const rev = bundleRevision ?? heldWin?.contentRevision;
          if (
            tokenRef.current
            && selectedChannelIdRef.current === message.channelId
            && message.spaceId
            && rev !== undefined
            && message.pageEdits?.spaceId === message.spaceId
            && heldWin?.messages.length
          ) {
            const targetChannel = realtimeChannels.get(message.channelId);
            const targetSpaceMeta = spacesRef.current.find((sp) => sp.id === message.spaceId)?.metadata ?? null;
            void prefetchMissingPageEditSnapshots(
              queryClient,
              userId,
              message.spaceId,
              tokenRef.current,
              openingTailEdits(
                queryClient,
                userId,
                message.channelId,
                { messages: heldWin.messages, contentRevision: rev },
                { channel: targetChannel, spaceMetadata: targetSpaceMeta },
              ),
            );
          }
        }
        break;
      }
      case "channel_message_received": {
        const entry = message.message;
        if (!isValidChannelMessage(entry)) break;
        invalidateChannelOpenBundleSidecars(queryClient, userId, entry.channelId);
        if (entry.from.kind === "agent") { sidecarRefresh.request("conversation-memory-cursor-trail", entry.channelId); missingReconciler.observeAgentMessage(entry.channelId, entry.from.instanceId); }
        const own = isOwnChannelMessage(entry, userId);
        if (message.clientMessageId && own) {
          outboundClientIdsByMessageIdRef.current.set(entry.messageId, message.clientMessageId);
          setOutgoingMessages((cur) => cur.filter((o) => o.clientMessageId !== message.clientMessageId));
          broadcastOutgoingRemove(entry.channelId, message.clientMessageId);
          announceEmbedOutboxAck(message.clientMessageId);
        }
        const selected = selectedChannelIdRef.current === entry.channelId && historyChannelIdRef.current === entry.channelId;
        const alreadyCached = historyBook.messages(entry.channelId).some((m) => m.messageId === entry.messageId);
        let claimedOutboundClientId: string | undefined;
        if (own) {
          claimedOutboundClientId = claimOutgoingClientIdForEntry(entry, outgoingMessagesRef.current, outboundClientIdsByMessageIdRef.current, outboundPreviewByClientIdRef.current);
          if (claimedOutboundClientId) {
            setOutgoingMessages((cur) => cur.filter((i) => i.clientMessageId !== claimedOutboundClientId));
            broadcastOutgoingRemove(entry.channelId, claimedOutboundClientId);
            announceEmbedOutboxAck(claimedOutboundClientId);
          }
        }
        const merged = mergeAndRememberChannelHistory(entry.channelId, [entry], undefined, false);
        if (tailContiguity.contiguous(entry.channelId)) noteConsecutiveSequenceHead?.(entry.channelId, entry.sequence);
        if (selected && tokenRef.current && hasMissingPrivateConnectorResults(queryClient, userId, entry.channelId, [entry])) {
          void prefetchChannelPrivateConnectorResults(queryClient, { userId, token: tokenRef.current, channelId: entry.channelId, messages: [entry] });
        }
        channelLive.blockStream.committed(entry);
        const act = channelActivityOf(entry.metadata);
        if (!(act?.kind === "work" && act.inProgress)) channelLive.store.committedWork(entry.messageId);
        const nextAttention = message.notification?.attention;
        if (nextAttention) viewerReadsOf(userId).answered(entry.channelId);
        if (desktopBridgeRef.current && message.notification && !alreadyCached) {
          const targetChannel = realtimeChannels.get(entry.channelId);
          maybePushRecipientScopedNativeMessageNotification({
            entry, alreadyCached, notification: message.notification, userId, notifiedMessageIds: nativeNotifiedMessageIdsRef.current,
            bridge: desktopBridgeRef.current, channels: targetChannel ? [targetChannel] : [], spaces: spacesRef.current, routeSpaceId: routeSpaceIdRef.current, markNotified: markNativeMessageNotified,
          });
        }
        if (!alreadyCached && message.notification && entry.from.kind === "agent") noteAgentAnswered();
        if (selectedChannelIdRef.current === entry.channelId && own && !claimedOutboundClientId) queueChannelTimelineScroll(entry.channelId);
        const instruction = isNonDocumentRuntimeRecord(entry);
        const arrival = { entry, preview: instruction ? undefined : channelLastMessagePreviewFromEntry(entry), known: alreadyCached, historyCount: historyMessageCountEstimate(merged), activity: instruction || act !== undefined };
        const viewerReads = viewerReadsOf(userId);
        if (!viewerReads.has(entry.channelId)) viewerReads.hold(arrival);
        realtimeChannels.patchOne(entry.channelId, (ch) => {
          const base = nextAttention ? (updateChannelReadState([ch], entry.channelId, { attention: nextAttention, readSequence: undefined })[0] ?? ch) : ch;
          const summarized = channelAfterMessage(base, arrival);
          return alreadyCached ? summarized : patchChannelAgentPresenceFromMessage(summarized, entry);
        }, placeChannel, selected ? "catalog" : "live");
        announceCatalogChange({ kind: "message", channelId: entry.channelId, spaceId: realtimeChannels.get(entry.channelId)?.spaceId, at: entry.sentAt });
        if (!alreadyCached) {
          const chMeta = realtimeChannels.get(entry.channelId);
          const liveEv = buildVoiceChannelMessageEvent({ change: "created", spaceId: chMeta?.spaceId, channelName: chMeta?.name, entry, isOwnMessage: own });
          if (liveEv) publishSpaceLiveEvent(liveEv);
        }
        break;
      }
      case "channel_message_updated": {
        if (!isValidChannelMessage(message.message)) break;
        invalidateChannelOpenBundleSidecars(queryClient, userId, message.channelId);
        const plan = JSON.parse(hrPlanMessageUpdated(JSON.stringify({
          isAgent: message.message.from.kind === "agent", hasDeletedAt: Boolean(message.message.deletedAt),
          hasRecalledAt: Boolean(message.message.recalledAt), sameChannel: message.message.channelId === message.channelId,
        }))) as { refreshSidecars: boolean; mode: "ignore" | "recall" | "delete" | "edit" };
        if (plan.refreshSidecars) {
          sidecarRefresh.request("page-message-edits", message.channelId);
          sidecarRefresh.request("conversation-memory-cursor-trail", message.channelId);
        }
        if (plan.mode === "ignore") break;
        const applyUpdate = () => {
          const previous = historyBook.get(message.channelId);
          const current = historyBook.applySocketUpdate(decodeHistoryEdit(message));
          if (current && current !== previous) {
            const stamp = productTailCacheHydratedStampsRef.current.get(message.channelId);
            if (stamp && stamp.appliedContentRevision === previous?.contentRevision && current.contentRevision !== undefined && current.contentRevision !== previous?.contentRevision) {
              productTailCacheHydratedStampsRef.current.set(message.channelId, { appliedContentRevision: current.contentRevision });
            }
            syncChannelSummaryFromHistory(message.channelId, current.messages);
            scheduleProductTailCachePersist?.(message.channelId);
          }
          return current?.messages.find((r) => r.messageId === message.message.messageId);
        };
        if (plan.mode === "recall" || plan.mode === "delete") {
          composerDraftAtom.updateChannel(channelKey(message.channelId), (d) => reconcileRecalled(d, message.message.messageId), { persist: "none" });
          if (plan.mode === "recall") applyUpdate();
          else if (invalidateStaleChannelHistory) invalidateStaleChannelHistory(message.channelId, decodeHistoryRemoval(message));
          else clearChannelHistory(message.channelId);
          channelLive.blockStream.committed(message.message);
          announceCatalogChange({ kind: "content", channelId: message.channelId });
          break;
        }
        const committed = applyUpdate();
        if (committed) channelLive.blockStream.committed(committed);
        const entry = committed ?? message.message;
        if (!committed && textEditAt(entry)) {
          const arrival = { entry, preview: channelLastMessagePreviewFromEntry(entry), known: true, historyCount: 0, activity: false };
          const reads = viewerReadsOf(userId);
          if (!reads.has(entry.channelId)) reads.hold(arrival);
          realtimeChannels.patchOne(entry.channelId, (ch) => channelAfterMessage(ch, arrival), placeChannel, "live");
        }
        const updAct = channelActivityOf(message.message.metadata);
        if (!(updAct?.kind === "work" && updAct.inProgress)) channelLive.store.committedWork(message.message.messageId);
        const chMeta = realtimeChannels.get(message.channelId);
        const liveEv = buildVoiceChannelMessageEvent({ change: "edited", spaceId: chMeta?.spaceId, channelName: chMeta?.name, entry: message.message, isOwnMessage: isOwnChannelMessage(message.message, userId) });
        if (liveEv) publishSpaceLiveEvent(liveEv);
        break;
      }
      default: break;
    }
  }

  const openHumanSocket = createHumanSocketOpener({
    shared: isSharedHumanSocketEnabled(isExtensionCompanion()), userId,
    focusChannelId: () => {
      const route = appRouteInfo(currentBrowserLocation());
      const plan = JSON.parse(hrPlanFocusChannelSource(
        selectedChannelIdRef.current ?? "", requestedLiveChannelIdRef.current ?? "", route.view,
        route.channelKey ?? "", route.legacyChannelId ?? "", route.conversationKey ?? "",
      )) as { kind: "direct" | "route_raw" | "none"; value: string };
      if (plan.kind === "direct") return plan.value;
      if (plan.kind === "route_raw") return routeChannelTarget(plan.value)?.channelId ?? null;
      return null;
    },
    clientRole: isExtensionInlinePopover() ? "inline" : isExtensionCompanion() ? "panel" : "app",
  });
  const connection = new ReconnectingSocket<HumanSocketTransport>({
    open: async () => { await tokenGuard.prepareDialToken(); return openHumanSocket(relayUrl()); },
    onOpenError: (err) => (err instanceof RefusedHumanTokenError ? "stop" : "reconnect"),
    onOpen: (live) => {
      relaySocketRef.current = live; relayPushConnectedRef.current = false;
      live.send(JSON.stringify({
        type: "human_connect", token: tokenGuard.consumeDialToken(), requestId: "web-subscribe",
        device: {
          ...browserDevicePresence(desktopBridgeRef.current),
          capabilities: [
            HUMAN_CLIENT_INSTANCE_RECORDS, HUMAN_CLIENT_PRESENCE_DIGEST, HUMAN_CLIENT_PRESENCE_COVERAGE,
            HUMAN_CLIENT_INSTANCE_LIVE, BLOCK_STREAM_V1_CAPABILITY, HUMAN_CLIENT_WORKING_PRESENCE,
            HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN, HUMAN_CLIENT_LIVE_BLOCK_DRAFT,
            ...(isExtensionCompanion() ? [HUMAN_CLIENT_BROWSER_READ] : []),
          ],
        },
      }));
    },
    onPacket: (_live, frames) => {
      for (const frame of frames) {
        try {
          const decoded = frame.kind === "json" ? frame.value : (JSON.parse(String(frame.data)) as unknown);
          const catalogChanged = parseHumanChannelCatalogChangedMessage(decoded);
          const workspaceChanged = parseHumanWorkspaceResourceChangedMessage(decoded);
          const claimedType = decoded !== null && typeof decoded === "object" && !Array.isArray(decoded) ? String((decoded as { type?: unknown }).type ?? "") : "";
          const route = hrClassifyPacketFrame(claimedType, Boolean(catalogChanged), Boolean(workspaceChanged));
          if (route === "skip") continue;
          if (route === "instance_live") { channelLive.store.receive(decoded); continue; }
          if (route === "channel_block_state") { channelLive.blockStream.receive(decoded); continue; }
          if (route === "working_presence") { channelLive.presence.receive(decoded); continue; }
          if (route === "channel_live_block_draft") { channelLive.drafts.receive(decoded); continue; }
          relayFrames.push(decodeChannelFrame(workspaceChanged ?? catalogChanged ?? (decoded as HumanServerMessage)));
        } catch (error) { repairPresenceConflict(error); }
      }
      relayFrames.flush();
    },
    onDown: () => { channelLive.socketDown(); relaySocketRef.current = null; relayPushConnectedRef.current = false; setHumanPushConnected(false); tailContiguity.drop(); },
    onClose: async (event) => (event.code === HUMAN_AUTH_REQUIRED_CLOSE_CODE ? tokenGuard.handleRefusal() : humanSocketCloseDecision(event.code)),
    onRetry: markHumanPushRetrying,
    heartbeat: { intervalMs: RELAY_PUSH_PING_INTERVAL_MS, timeoutMs: RELAY_PUSH_PONG_TIMEOUT_MS, ping: (live) => live.send(HUMAN_HEARTBEAT_PING) },
    attempts: relayReconnectAttemptRef,
  });
  humanConnectionRef.current = connection;
  relaySocketProbeRef.current = () => connection.probe();
  connection.start();
  return () => {
    for (const timer of offlineReconcileTimers.values()) clearTimeout(timer);
    offlineReconcileTimers.clear(); offlineReconcilePending.clear(); missingReconciler.dispose();
    connection.stop();
    if (humanConnectionRef.current === connection) humanConnectionRef.current = null;
    relayFrames.dispose(); sidecarRefresh.dispose(); channelLive.socketDown();
    relayPushConnectedRef.current = false; tailContiguity.drop(); setHumanPushConnected(false);
    relaySocketProbeRef.current = null;
  };
}
