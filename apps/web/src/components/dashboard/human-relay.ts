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
import { BLOCK_STREAM_V1_CAPABILITY, normalizeHubUrl, DEFAULT_HUB_URL, ChannelPresenceConflict, presenceInstanceId, HUMAN_AUTH_INVALID_FAILURE_CODE, decodeChannelAgentPresence, isLiveAgentStatus, isNonDocumentRuntimeRecord, isValidBlockEvaluationTraceRecord, channelActivityOf, HUMAN_CLIENT_INSTANCE_RECORDS, HUMAN_CLIENT_PRESENCE_DIGEST, HUMAN_CLIENT_PRESENCE_COVERAGE, HUMAN_CLIENT_BROWSER_READ, HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN, parseHumanChannelCatalogChangedMessage, parseHumanWorkspaceResourceChangedMessage, HUMAN_AUTH_REQUIRED_CLOSE_CODE } from "@xmatrix/protocol";
import { admittedHumanSocketUrl, humanSocketCloseDecision } from "@/lib/app-client-compatibility";
import { AUTH_TOKEN_REJECTED_EVENT } from "@/lib/auth-context";
import { renewLiveSessionToken, resolveLiveSessionToken } from "@/lib/auth-events";
import { createHumanSocketTokenGuard, RefusedHumanTokenError } from "./human-relay-token-guard";
import type { LiveChannel, ChannelPresence, InstanceRecord, SerializedAgent, ObservabilityEvent, ChannelSnapshot, HumanServerMessage } from "@xmatrix/protocol";
import { agentPresenceEndsWaits, createChannelPresenceBatch, sameChannelCatalogState, isLlmTraceEvent, mergeObservabilityEvents, TRACE_EVENT_LIMIT, conversationViewOpen, attentionSummaryFromEvent, channelFreshInkReadStateFromEvent, channelReadSequenceFromEvent, updateChannelReadState, channelsWithAgentPresence, channelsAfterAgentInstanceOffline, mergeChannelListSnapshot, sortChannels, replaceSpace, replaceChannel, isThreadChannel, pushBrowserPath, isValidChannelMessage, isOwnChannelMessage, claimOutgoingClientIdForEntry, historyMessageCountEstimate, patchChannelAgentPresenceFromMessage, placeChannel, appRouteInfo, currentBrowserLocation, browserDevicePresence, RELAY_PUSH_PING_INTERVAL_MS, RELAY_PUSH_PONG_TIMEOUT_MS, HUMAN_HEARTBEAT_PING } from "./workspace-shell-modules";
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
import { forwardEmbedBrowserRead, announceEmbedOutboxAck, isExtensionCompanion, isExtensionInlinePopover } from "@/lib/extension-embed";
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
import {
  channelCatalogContentRevision,
  channelCatalogHeadSequence,
} from "./channel-history-warmup";
import { mergeEvaluationTraceRecord } from "./proof-term-model";
import { channelAppPath, routeChannelTarget } from "@/components/dashboard/channel-links";
import { maybePushRecipientScopedNativeMessageNotification } from "./recipient-scoped-native-message-notification";
import { noteAgentAnswered } from "@/lib/star-prompt";
import { textEditAt } from "./flow-preview";
import { channelLastMessagePreviewFromEntry } from "./workspace-shell-formatters";
import { channelAfterMessage } from "./channel-message-summary";
import { channelKey, reconcileRecalled } from "@/components/dashboard/composer-draft-algebra";
import { createHumanSocketOpener, isSharedHumanSocketEnabled } from "@/lib/connectivity/human-socket-transport";
import { ReconnectingSocket } from "@/lib/connectivity/reconnecting-socket";
import type { HumanSocketTransport } from "@/lib/connectivity/human-socket-transport";
import { decodeHistoryEdit, decodeHistoryHead, decodeHistoryRemoval, decodeHistorySnapshot, type HistoryRemoval } from "./channel-history-input";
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
import {
  parseChannelContentRevision,
} from "@/lib/relay-v2/channel-content-revision";
import {
  buildVoiceChannelMessageEvent,
  publishSpaceLiveEvent,
} from "@/components/voice/space-live-events";

/* How long a report of an Instance its Channel does not hold yet waits for
   the Channel the Hub sends right behind it before the Channel is read again. */
const UNPLACED_PRESENCE_GRACE_MS = 250;
/* How long a modern Channel waits after an explicit disconnect/offline frame
   for its authoritative terminal `instance_records` frame before reconciling. */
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
    applyFocusHistory, onFocusHistoryApplied, productTailCacheHydratedStampsRef,
    agentTraceTargetRef, broadcastOutgoingRemove, cancelAgentTraceHistoryBootstrap,
    channelLive, channelReadStateUserIdRef, channelsRef, clearChannelHistory, invalidateStaleChannelHistory, composerDraftAtom, desktopBridgeRef, eventsRef,
    forgetDeletedChannel, getAuthoritativeHistoryHead, hasToken, historyBook, historyChannelIdRef, humanConnectionRef, humanHistoryFallback,
    invalidateAgentTraceChannels, lastHumanFocusRequestRef, lastHumanHistoryResponseRef, markNativeMessageNotified,
    mergeAndRememberChannelHistory, nativeNotifiedMessageIdsRef, noteAuthoritativeHistoryHead, noteConsecutiveSequenceHead,
    observeCatalogHighWater, observeChannelReadSequence,
    outboundClientIdsByMessageIdRef, outboundPreviewByClientIdRef, outgoingMessagesRef, queryClient,
    queueChannelTimelineScroll, realtimeAgents, realtimeChannels, reconcileAgentTraceChannelAccess,
    reconcileInstances, reconcileUnconfirmedOnReconnectRef, recordHistoryTailBase, relayPushConnectedRef,
    relayReconnectAttemptRef, tailContiguity, relaySocketProbeRef, relaySocketRef,
    requestedLiveChannelIdRef, routeSpaceIdRef, scheduleProductTailCachePersist, syncChannelSummaryFromHistory, selectedChannelIdRef, setAgentsError,
    setAgentTraceHistoryBootstrapRevision, setAgentTraceHistoryPanelState, setAgentTraceReplicas,
    setAgentTraceTarget, setBrowserPath, setChannels, setConnectedSocket, setEventsState, setHistoryError,
    setLoadingHistory, setOutgoingMessages, setSelectedChannelId, setSpaces, setView, spacesRef, tokenRef, user,
    viewerReadsOf, viewRef,
  } = ctx;
    if (!hasToken || !user) return;
    const userId = user.id;

    // Survives a token renewal re-running this effect, so a renewed token the Hub
    // still refuses backs off too; only an accepted connect resets it.
    const reconnectAttempt = relayReconnectAttemptRef;
    const socketHistoryGeneration = new Map<string, number>();
    let connectedBefore = false;
    // Rate-limit foreground refetches. A departed Flow has its own bounded prefetch schedule.
    const sidecarRefresh = createChannelSidecarRefresh((kind, channelId) => {
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain({ userId }, kind, [channelId]) });
    }, ctx.isWarmingFlow);

    function relayUrl() {
      const hubUrl = normalizeHubUrl(
        process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL
      );
      return admittedHumanSocketUrl(hubUrl, userId);
    }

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

    /**
     * The Hub refused this token. Pause idle instead of redialling with the
     * same credential; reconnect only if renewal yields a distinct token (or
     * later when `AuthProvider` delivers a fresh session token).
     */
    function refuseSocket() {
      if (!connection.current) return;
      connection.pause(4000);
      void tokenGuard.handleRefusal().then((decision) => {
        if (decision === "reconnect") connection.replace();
      });
    }

    const refreshEndedWaits = (held: LiveChannel | undefined, presence: ChannelPresence | undefined) => {
      if (!held || !presence || !agentPresenceEndsWaits(held.presence, presence)) return;
      void queryClient.invalidateQueries({ exact: true,
        queryKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId: held.spaceId }) });
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.channels({ userId, spaceId: held.spaceId }),
        predicate: query => query.queryKey[5] === "catalog" && query.queryKey[7] === "unread" });
    };
    const receiveInstanceRecords = (records: readonly InstanceRecord[], channelId?: string) => {
      const before = new Map(records.map(record => [record.channelId, realtimeChannels.get(record.channelId)]));
      const beforeStatusById = new Map(records.map(record => [record.id, realtimeChannels.instances.get(record.id)?.status]));
      realtimeChannels.instances.receive(records, channelId);
      const touchedPageAgentSpaces = new Set<string>();
      for (const record of records) {
        const prevStatus = beforeStatusById.get(record.id);
        const nextStatus = realtimeChannels.instances.get(record.id)?.status;
        if (nextStatus) {
          const eventSpaceId = realtimeChannels.get(record.channelId)?.spaceId ?? before.get(record.channelId)?.spaceId;
          publishSpaceLiveEvent({
            kind: "agent_instance_state",
            ...(eventSpaceId ? { spaceId: eventSpaceId } : {}),
            channelId: record.channelId,
            instanceId: record.id,
            channelInstanceId: record.channelInstanceId,
            agentName: record.agentName,
            status: nextStatus,
            at: Date.now(),
          });
        }
        if (prevStatus !== nextStatus && (isLiveAgentStatus(prevStatus) !== isLiveAgentStatus(nextStatus))) {
          const spaceId = realtimeChannels.get(record.channelId)?.spaceId ?? before.get(record.channelId)?.spaceId;
          if (spaceId) touchedPageAgentSpaces.add(spaceId);
        }
      }
      for (const [id, held] of before) refreshEndedWaits(held, realtimeChannels.get(id)?.presence);
      for (const spaceId of touchedPageAgentSpaces) {
        // Avoid firing background HTTP GET /pages/agents when the user is not
        // on Memory/Pages (inactive pre-mounted mobile dock pane keeps cache).
        const onPagesView = viewRef.current === "pages";
        void queryClient.invalidateQueries({
          exact: true,
          queryKey: xmatrixQueryKeys.domain({ userId }, "page-tree-agents", [spaceId]),
          refetchType: onPagesView ? "active" : "none",
        });
      }
    };

    const repairPresenceConflict = createChannelPresenceRepair(channelId => {
      const channel = realtimeChannels.get(channelId);
      if (!channel) return;
      announceCatalogChange({ kind: "presence", spaceId: channel.spaceId, channelId: channel.id });
    });

    /* A busy page can take the Channel that places a joining Instance in the
       next flush window rather than its card's: it is read again only if that
       Channel has not come by then. */
    const repairUnplacedPresence = (error: unknown) => {
      if (!(error instanceof ChannelPresenceConflict) || !error.instanceId) {
        repairPresenceConflict(error);
        return;
      }
      const { channelId, instanceId } = error;
      window.setTimeout(() => {
        if (!realtimeChannels.get(channelId)?.presence?.instances.has(presenceInstanceId(instanceId))) repairPresenceConflict(error);
      }, UNPLACED_PRESENCE_GRACE_MS);
    };

    const offlineReconcileTimers = new Map<string, ReturnType<typeof setTimeout>>();
    const offlineReconcilePending = new Map<string, Set<string>>();
    const scheduleOfflineReconcile = (channelId: string | undefined, instanceId: string | undefined) => {
      if (!channelId || !instanceId || !realtimeChannels.instances.hasChannel(channelId)) return;
      const held = realtimeChannels.instances.get(instanceId);
      if (!held || !isLiveAgentStatus(held.status)) return;
      let ids = offlineReconcilePending.get(channelId);
      if (!ids) offlineReconcilePending.set(channelId, ids = new Set());
      ids.add(instanceId);
      if (offlineReconcileTimers.has(channelId)) return;
      offlineReconcileTimers.set(channelId, setTimeout(() => {
        offlineReconcileTimers.delete(channelId);
        const pending = offlineReconcilePending.get(channelId);
        offlineReconcilePending.delete(channelId);
        if (!pending) return;
        const stillLive = [...pending].some((id) => {
          const current = realtimeChannels.instances.get(id);
          return Boolean(current && isLiveAgentStatus(current.status));
        });
        if (stillLive) void reconcileInstances(channelId);
      }, OFFLINE_RECONCILE_GRACE_MS));
    };

    // Presence and activity from many working Agents land as one commit per
    // flush window instead of one per frame (realtime-frame-batcher.ts).
    let routedBatch: ReturnType<typeof createChannelPresenceBatch> | undefined;
    const relayFrames = createRealtimeFrameBatcher<ChannelSnapshotFrame>({
      batchKey: humanFrameBatchKey,
      apply: (frames) => {
        let channelBatch: ReturnType<typeof createChannelPresenceBatch> | null = null;
        let agents: SerializedAgent[] = [];
        let presence: SerializedAgent[] = [];
        let pendingActivities: Array<Parameters<typeof realtimeChannels.instances.receiveActivity>[0][number]> = [];
        const events: ObservabilityEvent[] = [];
        const channels = () => {
          if (channelBatch) return channelBatch;
          const previous = routedBatch;
          routedBatch = undefined;
          const current = realtimeChannels.getSnapshot();
          return channelBatch = createChannelPresenceBatch(current, previous?.takeRouting(current));
        };
        /* Reports of an Instance its Channel does not hold yet. An Instance
           that joins is reported by its card just ahead of the Channel that
           now holds it, so a report waits for the rest of its batch; only one
           that still has no place after it makes the Channel be read again. */
        let unplaced: SerializedAgent[] = [];
        const flushPresence = () => {
          const incoming = presence;
          presence = [];
          for (const agent of incoming) {
            try { channels().applyPresence([agent]); }
            catch (error) {
              if (error instanceof ChannelPresenceConflict) unplaced.push(agent);
              else repairPresenceConflict(error);
            }
          }
        };
        const placeUnplaced = (last: boolean) => {
          const waiting = unplaced;
          unplaced = [];
          for (const agent of waiting) {
            try { channels().applyPresence([agent]); }
            catch (error) {
              if (last) repairUnplacedPresence(error);
              else unplaced.push(agent);
            }
          }
        };
        const flushState = (kind: "live" | "catalog" = "live") => {
          flushPresence();
          const incomingActivities = pendingActivities;
          pendingActivities = [];
          if (incomingActivities.length) realtimeChannels.instances.receiveActivity(incomingActivities);
          const incomingAgents = agents;
          agents = [];
          if (incomingAgents.length) realtimeAgents.receive(incomingAgents);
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
                .filter(agent => typeof agent?.id === "string" && agent.id.length > 0);
              agents.push(...incoming);
              // Legacy cards cannot overwrite or repair the modern Instance table.
              presence.push(...incoming.filter(agent => !(agent.instances ?? []).some(instance =>
                instance.channelId && realtimeChannels.instances.hasChannel(instance.channelId))));
            } else if (frame.type === "instance_activity") {
              if (Array.isArray(frame.activities) && frame.activities.length) {
                pendingActivities.push(...frame.activities);
              }
            } else if (frame.type === "channel_updated") {
              flushPresence();
              observeCatalogHighWater?.(frame.channel);
              let presenceOnly = false;
              const { previous, updated } = channels().applyChannel(frame.channel, (previous, updated) => {
                const catalogPrevious = realtimeChannels.getCatalog(frame.channel.id);
                presenceOnly = Boolean(previous && sameChannelCatalogState(previous, updated) &&
                  (!catalogPrevious || sameChannelCatalogState(catalogPrevious, updated)));
                if (!presenceOnly) invalidateAgentTraceChannels([frame.channel.id], "reload");
                if (previous && (previous.mode !== updated.mode || previous.spaceId !== updated.spaceId)) {
                  clearChannelHistory(frame.channel.id);
                }
                const prevHead = channelCatalogHeadSequence(previous);
                const nextHead = channelCatalogHeadSequence(updated);
                const prevRev = channelCatalogContentRevision(previous) ?? 0;
                const nextRev = channelCatalogContentRevision(updated) ?? 0;
                if (previous && (nextHead > prevHead || nextRev > prevRev)) {
                  if (updated.id !== selectedChannelIdRef.current) {
                    purgeStaleChannelPageEdits(queryClient, userId, updated.id);
                  } else {
                    invalidateChannelOpenBundleSidecars(queryClient, userId, updated.id);
                  }
                }
              });
              // Roster/access/catalog transitions publish before their side
              // effects. Ordinary state pairs share one collection publication.
              // An unloaded snapshot hydrates its live key, never the catalog.
              placeUnplaced(false);
              if (previous && !presenceOnly) flushState("catalog");
              if (previous && (previous.spaceId !== updated.spaceId || previous.name !== updated.name ||
                  previous.mode !== updated.mode || previous.metadata?.kind !== updated.metadata?.kind)) {
                announceCatalogChange({ kind: "structure", spaceId: updated.spaceId });
              }
            } else if (frame.type === "observable_event") {
              flushState();
              if (!isLlmTraceEvent(frame.event)) events.push(frame.event);
              handleRelayMessage(frame);
            } else {
              // Every message, lifecycle note, history and access/control frame
              // observes the preceding reports, including channelsRef readers.
              flushState();
              handleRelayMessage(frame);
            }
          } catch (error) {
            repairPresenceConflict(error);
            // One bad frame must not drop the rest of its batch.
          }
        }
        flushPresence();
        placeUnplaced(true);
        flushState();
        if (events.length) {
          const merged = mergeObservabilityEvents(eventsRef.current, events, TRACE_EVENT_LIMIT);
          eventsRef.current = merged;
          // Non-Activity views only read mentions and agent spawn events from root
          // `events`; keep other observability events in `eventsRef` and sync them
          // when Activity opens instead of re-rendering the whole shell on every frame.
          const affectsShell = viewRef.current === "activity" || events.some((event) =>
            event.type === "channel_mention"
            || event.type === "agent_spawn_started"
            || event.type === "agent_spawn_finished");
          if (affectsShell) setEventsState(merged);
        }
      },
    });

    function handleRelayMessage(message: ChannelSnapshotFrame) {
      switch (message.type) {
        case "instance_activity":
          realtimeChannels.instances.receiveActivity(message.activities);
          break;
        case "instance_records":
          receiveInstanceRecords(message.records);
          break;
        case "error":
          if (message.requestId === "web-subscribe" && !relayPushConnectedRef.current &&
              message.failure?.code === HUMAN_AUTH_INVALID_FAILURE_CODE) {
            refuseSocket();
            break;
          }
          humanHistoryFallback.recoverFromSocketError(message.requestId, message.message);
          break;
        case "human_connected":
          {
            setAgentTraceReplicas((current) =>
              purgeThirdPartyAgentTraceReplicas(current, userId)
            );
            const currentTarget = agentTraceTargetRef.current;
            if (currentTarget && currentTarget.ownerUserId !== userId) {
              cancelAgentTraceHistoryBootstrap();
              setAgentTraceHistoryPanelState(null);
              setAgentTraceHistoryBootstrapRevision((current) => current + 1);
            }
          }
          tokenGuard.markAccepted();
          relayPushConnectedRef.current = true;
          setHumanPushConnected(true);
          setConnectedSocket(tailContiguity.connection());
          connection.markHealthy();
          if (connectedBefore) {
            // Frames pushed while the socket was down are gone, and polling
            // stays off while it is up: read what they would have changed.
            const identity = { userId };
            void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.spaces(identity) });
            void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "workspace-projects") });
            void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "workspace-events") });
            void invalidateWorkspaceResources(queryClient);
            void queryClient.invalidateQueries({ queryKey: ["agent-launches"] });
          }
          void reconcileInstances();
          connectedBefore = true;
          reconcileUnconfirmedOnReconnectRef.current?.();
          sendHumanChannelFocus({
            channelId: conversationViewOpen(viewRef.current) ? selectedChannelIdRef.current : null,
            socket: connection.current,
            connected: true,
            selectedChannelIdRef,
            historyChannelIdRef,
            lastHumanFocusRequestRef,
            channelLive,
            historyBook,
            getAuthoritativeHistoryHead,
          });
          announceCatalogChange({ kind: "reconnect" });
          break;
        case "space_channel_catalog_changed": {
          announceCatalogChange({
              kind: "revision",
              spaceId: message.spaceId,
              revision: message.revision,
            });
          // Hub drops this Space's live watches on a catalog change so access is
          // re-checked; re-ask at once instead of waiting for the 45s renewal timer.
          const focusedId = selectedChannelIdRef.current;
          if (focusedId && realtimeChannels.get(focusedId)?.spaceId === message.spaceId) {
            channelLive.rewatch();
          }
          break;
        }
        case "workspace_resource_changed":
          window.dispatchEvent(new CustomEvent("xmatrix:workspace-resource-changed", {
            detail: {
              spaceId: message.spaceId,
              resource: message.resource,
              revision: message.revision,
              ...(message.channelId ? { channelId: message.channelId } : {}),
            },
          }));
          publishSpaceLiveEvent({
            kind: "resource_changed",
            spaceId: message.spaceId,
            resource: message.resource,
            revision: message.revision,
            ...(message.channelId ? { channelId: message.channelId } : {}),
            at: Date.now(),
          });
          break;
        case "observable_event":
          // Trace history is read directly from the exact Agent host only
          // when its detail is opened. Never turn a realtime relay event into
          // an alternate trace source.
          if (message.event.type === "channel_attention_updated" && message.event.channelId) {
            const attention = attentionSummaryFromEvent(message.event);
            const readSequence = channelReadSequenceFromEvent(message.event);
            const freshInkReadState = channelFreshInkReadStateFromEvent(message.event);
            if (readSequence !== undefined) {
              channelReadStateUserIdRef.current = userId;
              observeChannelReadSequence(message.event.channelId, readSequence);
            }
            if (attention || readSequence !== undefined || freshInkReadState) {
              const readStateUpdate = {
                attention,
                readSequence,
                ...(freshInkReadState ? { freshInkReadState } : {}),
              };
              viewerReadsOf(userId).answered(message.event.channelId);
              realtimeChannels.patchOne(
                message.event.channelId!,
                (channel) => updateChannelReadState([channel], message.event.channelId!, readStateUpdate)[0] ?? channel,
              );
              // The sidebar badges the paged catalog, which this event would
              // otherwise never reach: reading on another device has to put
              // this one's badge out too.
              if (userId) {
                applyChannelReadStateToCatalog({
                  client: queryClient,
                  prefix: xmatrixQueryKeys.all({ userId }),
                  readStates: new Map([[message.event.channelId, readStateUpdate]]),
                });
              }
            }
          }
          // Another member's cursor moved: mention read state at the `@`
          // updates in place, without refetching the channel.
          if (message.event.type === "channel_member_read_updated") {
            if (message.event.channelId) {
              realtimeChannels.patchOne(
                message.event.channelId,
                (channel) => applyMemberReadEvent([channel], message.event)[0] ?? channel,
              );
            } else {
              setChannels((current) => applyMemberReadEvent(current, message.event));
            }
          }
          // Only the scope is public. Every reader requests their own authorized view.
          if (message.event.type === "channel_document_comments_updated" && message.event.channelId) {
            publishSpaceLiveEvent({
              kind: "channel_document_comments_updated", channelId: message.event.channelId, at: Date.now(),
            });
          }
          // A launch, stop, continuation, execution or launch choice moved: the
          // chips of the messages shown re-read their records. Nothing polls.
          if (message.event.type === "channel_invocations_changed" && message.event.channelId) {
            void queryClient.invalidateQueries({ queryKey: ["agent-launches", message.event.channelId] });
            const eventSpaceId = realtimeChannels.get(message.event.channelId)?.spaceId;
            publishSpaceLiveEvent({
              kind: "channel_invocations_changed",
              ...(eventSpaceId ? { spaceId: eventSpaceId } : {}),
              channelId: message.event.channelId,
              at: Date.now(),
            });
          }
          if (message.event.type === "channel_evaluation_trace_updated" && message.event.channelId && userId) {
            const rawTrace = message.event.metadata?.trace;
            if (isValidBlockEvaluationTraceRecord(rawTrace)) {
              queryClient.setQueryData<readonly BlockEvaluationTraceRecord[]>(
                channelEvaluationTracesQueryKey(userId, message.event.channelId),
                (prev) => mergeEvaluationTraceRecord(prev, rawTrace),
              );
            }
          }
          // An Instance went to rest, woke, waits for its machine or was
          // stopped: the push carries how the Channel's Agents now stand, and
          // they are merged in place. Only an older Hub's empty push leaves the
          // Channel to be read again.
          if (message.event.type === "presence_updated" && message.event.channelId) {
            const channelId = message.event.channelId;
            const records = message.event.metadata?.instanceRecords;
            if (Array.isArray(records)) {
              receiveInstanceRecords(records, channelId);
              break;
            }
            if (realtimeChannels.instances.hasChannel(channelId)) break;
            const agents = message.event.metadata?.presenceCoverage === "agents"
              ? decodeChannelAgentPresence(channelId, message.event.metadata.memberPresence) : undefined;
            if (agents) {
              const held = realtimeChannels.get(channelId);
              setChannels((current) => channelsWithAgentPresence(current, channelId, agents));
              refreshEndedWaits(held, agents);
            } else {
              const spaceId = realtimeChannels.get(channelId)?.spaceId;
              if (spaceId) announceCatalogChange({ kind: "presence", spaceId, channelId });
            }
          }
          // The Hub recorded what a message's command came to: its chip answers now.
          if (message.event.type === "channel_message_interactions_updated" && message.event.channelId) {
            const channelId = message.event.channelId;
            const answered = commandResultHistoryMessage(
              historyBook.messages(channelId), message.event.metadata);
            if (answered) mergeAndRememberChannelHistory(channelId, [answered], undefined, false);
            // References can be visible even when the request block itself
            // is outside the loaded history window.
            const { messageId, annotationId } = message.event.metadata ?? {};
            if (typeof messageId === "string" && typeof annotationId === "string" && annotationId.endsWith(":norn-request")) {
              const ref = parseNornRequestCardMetadata(answered?.metadata)?.ref ?? /^norn:(r[a-z0-9]+):\d+$/u.exec(messageId)?.[1];
              if (ref) void queryClient.invalidateQueries({ predicate: (query) =>
                query.queryKey.includes("norn-request") && query.queryKey.at(-1) === ref });
            }
          }
          if (message.event.type === "agent_disconnected") {
            const instanceId = typeof message.event.metadata?.instanceId === "string"
              ? message.event.metadata.instanceId
              : undefined;
            // Whether it rests arrives with the push its daemon's exit report makes.
            setChannels((current) => channelsAfterAgentInstanceOffline(current, {
              channelId: message.event.channelId,
              agentId: message.event.agentId,
              instanceId,
            }));
            scheduleOfflineReconcile(message.event.channelId, instanceId);
          }
          break;
        case "agent_lifecycle":
          if (message.status === "offline") {
            setChannels((current) => channelsAfterAgentInstanceOffline(current, message));
            scheduleOfflineReconcile(message.channelId, message.instanceId);
            if (message.channelId && message.instanceId) {
              const eventSpaceId = realtimeChannels.get(message.channelId)?.spaceId;
              publishSpaceLiveEvent({
                kind: "agent_instance_state",
                ...(eventSpaceId ? { spaceId: eventSpaceId } : {}),
                channelId: message.channelId,
                instanceId: message.instanceId,
                ...(message.agentName ? { agentName: message.agentName } : {}),
                status: "offline",
                at: Date.now(),
              });
            }
          }
          break;
        case "channel_list":
          channelReadStateUserIdRef.current = userId;
          reconcileAgentTraceChannelAccess(message.channels, { revalidateAll: true });
          // The reader's own list: each Channel in it comes with their read state.
          setChannels((current) => {
            const reads = viewerReadsOf(userId);
            const merged = mergeChannelListSnapshot(current, message.channels);
            const settled = merged.map((channel) => reads.settle(channel));
            return settled.some((channel, index) => channel !== merged[index]) ? sortChannels(settled) : merged;
          });
          // Intentionally do NOT clear the workspace `error` here: a channel_list
          // push only restores channels, not spaces/projects. Clearing the error
          // would let the refresh guard re-suppress background polling (relay push
          // connected) and leave spaces/projects stuck empty. The guard change in
          // the workspace refresh keeps polling alive while error is sticky, so the
          // full workspace self-heals and clears the error only on a complete load.
          break;
        case "space_created":
          setSpaces((current) => replaceSpace(current, message.space));
          break;
        case "space_updated":
        case "space_member_upserted":
        case "space_member_removed": {
          // A cached candidate list must follow current Space membership too.
          if (message.type !== "space_updated") void queryClient.resetQueries({
            queryKey: xmatrixQueryKeys.domain({ userId }, "space-launch-targets", [message.space.id]), exact: true });
          const affectedChannelIds = channelsRef.current
            .filter((channel) => channel.spaceId === message.space.id)
            .map((channel) => channel.id);
          const retainsAccess =
            message.space.ownerId === userId ||
            message.space.members.some((member) => member.userId === userId);
          invalidateAgentTraceChannels(
            affectedChannelIds,
            retainsAccess ? "reload" : "close"
          );
          if (agentTraceTargetRef.current && !agentTraceTargetRef.current.channelId) {
            cancelAgentTraceHistoryBootstrap();
            setAgentTraceHistoryPanelState(null);
            if (retainsAccess) {
              setAgentTraceHistoryBootstrapRevision((current) => current + 1);
            } else {
              setAgentTraceTarget(null);
            }
          }
          if (retainsAccess) {
            setSpaces((current) => replaceSpace(current, message.space));
          } else {
            setSpaces((current) => current.filter((space) => space.id !== message.space.id));
            ctx.onSpaceRevoked?.(message.space.id);
          }
          break;
        }
        case "space_deleted": {
          const affectedChannelIds = channelsRef.current
            .filter((channel) => channel.spaceId === message.spaceId)
            .map((channel) => channel.id);
          invalidateAgentTraceChannels(affectedChannelIds, "close");
          setSpaces((current) => current.filter((space) => space.id !== message.spaceId));
          ctx.onSpaceRevoked?.(message.spaceId);
          break;
        }
        case "agent_list":
          realtimeAgents.set(message.agents);
          setAgentsError(null);
          break;
        case "browser_read_requested":
          // The extension's side panel reads the page; any other client of the person leaves it.
          forwardEmbedBrowserRead({ requestId: message.requestId, channelId: message.channelId,
            target: message.target, agentName: message.agentName });
          break;
        case "registration_quota":
          realtimeChannels.receiveQuota(message.registration, message.usage);
          // Patch the cached registration catalog in place directly from the WS frame
          // (0 HTTP requests). Only mark stale without refetch if unseen in cache.
          {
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
          }
          break;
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
          // Result-channel events are broadcast to every authorized Human in
          // the source Channel. Only the browser that originated this exact
          // committed message should preserve send-time auto-navigation.
          if (!outboundClientIdsByMessageIdRef.current.has(message.sourceMessageId)) {
            break;
          }
          const targetThread =
            message.channels.find((resultChannel) => isThreadChannel(resultChannel)) ||
            message.channels[0];
          if (targetThread) {
            const nextPath = channelAppPath(targetThread, spacesRef.current);
            setView("messages");
            setSelectedChannelId(targetThread.id);
            pushBrowserPath(nextPath);
            setBrowserPath(nextPath);
          }
          break;
        }
        case "channel_deleted":
          forgetDeletedChannel(message.channelId);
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
          const requestedFocus = lastHumanFocusRequestRef.current;
          const isRequestedFocusPage = Boolean(
            requestedFocus &&
            requestedFocus.channelId === message.channelId &&
            requestedFocus.socket.readyState === WebSocket.OPEN
          );
          // A focus page can land before React commits the route. Keep it if
          // this is the channel we already asked for, even when the layout
          // effect has not yet copied the id into historyChannelIdRef.
          if (
            selectedChannelIdRef.current !== message.channelId &&
            !isRequestedFocusPage
          ) {
            break;
          }
          if (historyChannelIdRef.current !== message.channelId) {
            historyChannelIdRef.current = message.channelId;
          }
          const onlineMessages = filterHistoryForChannel(
            message.channelId,
            message.messages.filter(isValidChannelMessage),
          );
          const socketContentRevision = parseChannelContentRevision(message.contentAuthority);
          const held = historyBook.get(message.channelId);
          const heldRevision = held?.contentRevision;
          const floor = historyRevisionFloor(held);
          if (floor !== undefined && socketContentRevision !== undefined && socketContentRevision < floor) break;
          // The conditional focus request may outlive its base window. A
          // delta cannot certify another window after eviction or invalidation.
          const hasConditionalBase = message.unchanged === true && historyBook.has(message.channelId);
          if (message.unchanged === true && (!hasConditionalBase || socketContentRevision === undefined
            || socketContentRevision !== heldRevision)) {
            invalidateStaleChannelHistory?.(message.channelId);
            break;
          }
          const droppedRows = onlineMessages.length !== message.messages.length;
          if (!hasConditionalBase || droppedRows) {
            const recovering = humanHistoryFallback.recoverFromSocketPage({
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
          if (hasConditionalBase) {
            if (typeof message.historyHeadSequence === "number") {
              noteAuthoritativeHistoryHead?.(message.channelId, message.historyHeadSequence);
            }
            if (onlineMessages.length > 0) {
              mergeAndRememberChannelHistory(message.channelId, onlineMessages);
              channelLive.blockStream.reconcileHistory(message.channelId, onlineMessages);
              const activeToken = tokenRef.current;
              if (activeToken && hasMissingPrivateConnectorResults(queryClient, userId, message.channelId, onlineMessages)) {
                void prefetchChannelPrivateConnectorResults(queryClient, {
                  userId, token: activeToken, channelId: message.channelId, messages: onlineMessages,
                  timeoutMs: PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
                });
              }
            }
            if (typeof message.historyHeadSequence === "number") {
              historyBook.confirmHead(decodeHistoryHead(message));
            }
            onFocusHistoryApplied(message.channelId);
            recordHistoryTailBase(message.channelId);
            setHistoryError(null);
            setLoadingHistory(false);
            lastHumanHistoryResponseRef.current = {
              channelId: message.channelId,
              receivedAt: performance.now(),
            };
            break;
          }
          const generation = (socketHistoryGeneration.get(message.channelId) ?? 0) + 1;
          socketHistoryGeneration.set(message.channelId, generation);
          const commitChannelHistory = () => {
            // Async layout hydration can outlive a removal or another refresh.
            const currentFloor = historyRevisionFloor(historyBook.get(message.channelId));
            if (currentFloor !== undefined && (socketContentRevision === undefined || socketContentRevision < currentFloor)) return;
            const onlineMaxSequence = onlineMessages.reduce(
              (max, item) => Math.max(max, typeof item.sequence === "number" ? item.sequence : 0),
              0,
            );
            const provesSequenceHead = historyPageProvesSequenceHead({ hasMore: message.hasMore });
            const hasConfirmedGap =
              typeof message.historyHeadSequence === "number" &&
              message.historyHeadSequence > onlineMaxSequence;
            if (provesSequenceHead) {
              noteAuthoritativeHistoryHead?.(message.channelId, message.historyHeadSequence);
            } else if (!hasConfirmedGap && !historyBook.has(message.channelId) && onlineMaxSequence > 0) {
              // First visit to an empty window whose tail already reaches the
              // channel's sequence head establishes the pre-disconnect watermark.
              noteAuthoritativeHistoryHead?.(message.channelId, onlineMaxSequence);
            }
            applyFocusHistory(message.channelId, {
              snapshot: decodeHistorySnapshot(message.channelId, { ...message, messages: onlineMessages }, {}),
              messages: onlineMessages,
              hasMore: message.hasMore,
              historyHeadSequence: message.historyHeadSequence,
              contentRevision: socketContentRevision,
            }, heldRevision);
            channelLive.blockStream.reconcileHistory(message.channelId, onlineMessages);
            if (!hasConfirmedGap && (provesSequenceHead || !historyBook.get(message.channelId)?.hasOlderMessages)) {
              recordHistoryTailBase(message.channelId);
            }
            setHistoryError(null);
            setLoadingHistory(false);
            // Count the focus response only after validation and merge. A
            // sparse cache can paint a realtime tail, but it must never turn a
            // complete socket page into an acknowledged no-op.
            lastHumanHistoryResponseRef.current = {
              channelId: message.channelId,
              receivedAt: performance.now(),
            };
          };
          const activeToken = tokenRef.current;
          const channelSpaceId = message.openBundle?.spaceId
            ?? realtimeChannels.get(message.channelId)?.spaceId;
          const needsWindowDeps = Boolean(
            activeToken
            && !historyBook.has(message.channelId)
            && hasMissingWindowLayoutDeps({
              queryClient,
              userId,
              spaceId: channelSpaceId,
              channelId: message.channelId,
              messages: onlineMessages,
            }),
          );
          if (needsWindowDeps && activeToken) {
            const targetChannelId = message.channelId;
            void hydrateMissingWindowLayoutDeps({
              queryClient,
              userId,
              spaceId: channelSpaceId,
              channelId: targetChannelId,
              token: activeToken,
              messages: onlineMessages,
            }).finally(() => {
              if (socketHistoryGeneration.get(targetChannelId) !== generation) return;
              commitChannelHistory();
            });
          } else {
            commitChannelHistory();
            if (activeToken && hasMissingPrivateConnectorResults(queryClient, userId, message.channelId, onlineMessages)) {
              void prefetchChannelPrivateConnectorResults(queryClient, {
                userId, token: activeToken, channelId: message.channelId, messages: onlineMessages,
                timeoutMs: PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
              });
            }
          }
          break;
        }
        case "channel_open_bundle": {
          const revision = parseChannelContentRevision(message.contentAuthority);
          applyChannelOpenBundleToCaches(queryClient, userId, message, revision);
          if (message.channelId && historyBook.has(message.channelId)) {
            scheduleProductTailCachePersist?.(message.channelId);
          }
          break;
        }
        case "channel_message_received": {
          // The frame carries the message verbatim. Nothing is re-listed here:
          // a field this client forgets to copy is exactly how attachments and
          // rich metadata went missing from live delivery before.
          const entry = message.message;
          if (!isValidChannelMessage(entry)) {
            break;
          }
          invalidateChannelOpenBundleSidecars(queryClient, userId, entry.channelId);
          if (entry.from.kind === "agent") {
            sidecarRefresh.request("conversation-memory-cursor-trail", entry.channelId);
          }
          if (message.clientMessageId && isOwnChannelMessage(entry, userId)) {
            // The realtime event normally arrives before the POST response.
            // Reconcile here so the pending row is updated in place instead of
            // briefly rendering a second confirmed row with a different key.
            outboundClientIdsByMessageIdRef.current.set(entry.messageId, message.clientMessageId);
            setOutgoingMessages((current) =>
              current.filter((outgoing) => outgoing.clientMessageId !== message.clientMessageId)
            );
            broadcastOutgoingRemove(entry.channelId, message.clientMessageId);
            announceEmbedOutboxAck(message.clientMessageId);
          }
          const selected = selectedChannelIdRef.current === entry.channelId &&
            historyChannelIdRef.current === entry.channelId;
          const currentMessages = historyBook.messages(entry.channelId);
          const alreadyCached = currentMessages.some(
            (cachedMessage) => cachedMessage.messageId === entry.messageId
          );
          // If this is our own outbound still in the local queue, bind its client id now so the
          // WS echo reuses the pending row key instead of mounting a second message and flashing.
          let claimedOutboundClientId: string | undefined;
          if (isOwnChannelMessage(entry, userId)) {
            claimedOutboundClientId = claimOutgoingClientIdForEntry(
              entry,
              outgoingMessagesRef.current,
              outboundClientIdsByMessageIdRef.current,
              outboundPreviewByClientIdRef.current
            );
            if (claimedOutboundClientId) {
              setOutgoingMessages((current) =>
                current.filter((item) => item.clientMessageId !== claimedOutboundClientId)
              );
              broadcastOutgoingRemove(entry.channelId, claimedOutboundClientId);
              announceEmbedOutboxAck(claimedOutboundClientId);
            }
          }
          const merged = mergeAndRememberChannelHistory(entry.channelId, [entry], undefined, false);
          if (tailContiguity.contiguous(entry.channelId)) {
            noteConsecutiveSequenceHead?.(entry.channelId, entry.sequence);
          }
          if (
            selected
            && tokenRef.current
            && hasMissingPrivateConnectorResults(queryClient, userId, entry.channelId, [entry])
          ) {
            void prefetchChannelPrivateConnectorResults(queryClient, {
              userId, token: tokenRef.current, channelId: entry.channelId, messages: [entry],
            });
          }
          // Hand off committed block state to the monotonic lattice store, and clear
          // transient live work steps once a work activity finishes.
          channelLive.blockStream.committed(entry);
          const entryActivity = channelActivityOf(entry.metadata);
          if (!(entryActivity?.kind === "work" && entryActivity.inProgress)) {
            channelLive.store.committedWork(entry.messageId);
          }
          const nextAttention = message.notification?.attention;
          if (nextAttention) {
            viewerReadsOf(userId).answered(entry.channelId);
          }
          if (desktopBridgeRef.current && message.notification && !alreadyCached) {
            const targetChannel = realtimeChannels.get(entry.channelId);
            maybePushRecipientScopedNativeMessageNotification({
              entry,
              alreadyCached,
              notification: message.notification,
              userId,
              notifiedMessageIds: nativeNotifiedMessageIdsRef.current,
              bridge: desktopBridgeRef.current,
              channels: targetChannel ? [targetChannel] : [],
              spaces: spacesRef.current,
              routeSpaceId: routeSpaceIdRef.current,
              markNotified: markNativeMessageNotified,
            });
          }
          // An Agent's message that notified this person is the product having
          // done something for them, which is what the star ask counts.
          if (!alreadyCached && message.notification && entry.from.kind === "agent") noteAgentAnswered();
          if (selectedChannelIdRef.current === entry.channelId) {
            // Already visible as a pending row at the bottom — do not force a scroll jump.
            if (isOwnChannelMessage(entry, userId) && !claimedOutboundClientId) {
              queueChannelTimelineScroll(entry.channelId);
            }
          }
          /* The message's Channel moves in the list; no other Channel is
             touched or sorted again. The open conversation's readers hear it
             now. For any other, the rows that show it do, and the shell is
             told when the catalog window below reorders the list, instead of
             once per message (use-channel-catalog-paging.ts). */
          // An instruction to one Agent Instance neither previews nor needs reading, nor does the program or end
          // of a question an Agent asked with a command: its card is what a person reads.
          const instruction = isNonDocumentRuntimeRecord(entry);
          const arrival = {
            entry,
            preview: instruction ? undefined : channelLastMessagePreviewFromEntry(entry),
            known: alreadyCached,
            historyCount: historyMessageCountEstimate(merged),
            activity: instruction || channelActivityOf(entry.metadata) !== undefined,
          };
          // No read of this reader's has brought the Channel yet: the one on
          // its way may be older than this message, which is applied to it then.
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
              // A replay says nothing new about its sender either.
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
          if (!alreadyCached) {
            const channelMeta = realtimeChannels.get(entry.channelId);
            const liveEvent = buildVoiceChannelMessageEvent({
              change: "created",
              spaceId: channelMeta?.spaceId,
              channelName: channelMeta?.name,
              entry,
              isOwnMessage: isOwnChannelMessage(entry, userId),
            });
            if (liveEvent) publishSpaceLiveEvent(liveEvent);
          }
          break;
        }
        case "channel_message_updated": {
          if (!isValidChannelMessage(message.message)) {
            break;
          }
          invalidateChannelOpenBundleSidecars(queryClient, userId, message.channelId);
          if (
            message.message.from.kind === "agent"
            && !message.message.deletedAt
            && !message.message.recalledAt
          ) {
            sidecarRefresh.request("page-message-edits", message.channelId);
            sidecarRefresh.request("conversation-memory-cursor-trail", message.channelId);
          }
          if (message.message.channelId !== message.channelId) break;
          const applyUpdate = () => {
            const previous = historyBook.get(message.channelId);
            const current = historyBook.applySocketUpdate(decodeHistoryEdit(message));
            if (current && current !== previous) {
              const stamp = productTailCacheHydratedStampsRef.current.get(message.channelId);
              if (stamp && stamp.appliedContentRevision === previous?.contentRevision
                && current.contentRevision !== undefined && current.contentRevision !== previous?.contentRevision) {
                productTailCacheHydratedStampsRef.current.set(message.channelId, {
                  appliedContentRevision: current.contentRevision,
                });
              }
              syncChannelSummaryFromHistory(message.channelId, current.messages);
              scheduleProductTailCachePersist?.(message.channelId);
            }
            return current?.messages.find(row => row.messageId === message.message.messageId);
          };
          if (message.message.deletedAt || message.message.recalledAt) {
            composerDraftAtom.updateChannel(
              channelKey(message.channelId),
              (draft) => reconcileRecalled(draft, message.message.messageId),
              { persist: "none" },
            );
            // A recall is applied to its own Channel's window, if held; nothing else is re-read or hidden.
            if (message.message.recalledAt && !message.message.deletedAt) {
              applyUpdate();
            } else if (invalidateStaleChannelHistory) {
              invalidateStaleChannelHistory(message.channelId, decodeHistoryRemoval(message));
            } else {
              clearChannelHistory(message.channelId);
            }
            channelLive.blockStream.committed(message.message);
            announceCatalogChange({ kind: "content", channelId: message.channelId });
            break;
          }
          // An edit (a person's, or the Hub's to its own note/work trace) replaces
          // the copy this reader holds; a message not held is read with its window.
          const committed = applyUpdate();
          if (committed) channelLive.blockStream.committed(committed);
          // An old edited block need not be in this reader's retained window.
          // Update only the list projection. History still loads by document position.
          const entry = committed ?? message.message;
          if (!committed && textEditAt(entry)) {
            const arrival = { entry, preview: channelLastMessagePreviewFromEntry(entry), known: true, historyCount: 0, activity: false };
            const reads = viewerReadsOf(userId);
            if (!reads.has(entry.channelId)) reads.hold(arrival);
            realtimeChannels.patchOne(entry.channelId, channel => channelAfterMessage(channel, arrival), placeChannel, "live");
          }
          const updatedActivity = channelActivityOf(message.message.metadata);
          if (!(updatedActivity?.kind === "work" && updatedActivity.inProgress)) {
            channelLive.store.committedWork(message.message.messageId);
          }
          {
            const channelMeta = realtimeChannels.get(message.channelId);
            const liveEvent = buildVoiceChannelMessageEvent({
              change: "edited",
              spaceId: channelMeta?.spaceId,
              channelName: channelMeta?.name,
              entry: message.message,
              isOwnMessage: isOwnChannelMessage(message.message, userId),
            });
            if (liveEvent) publishSpaceLiveEvent(liveEvent);
          }
          break;
        }
        default:
          break;
      }
    }

    const openHumanSocket = createHumanSocketOpener({
      shared: isSharedHumanSocketEnabled(isExtensionCompanion()),
      userId,
      focusChannelId: () => {
        if (selectedChannelIdRef.current) return selectedChannelIdRef.current;
        if (requestedLiveChannelIdRef.current) return requestedLiveChannelIdRef.current;
        const route = appRouteInfo(currentBrowserLocation());
        const raw = route.view === "messages"
          ? route.channelKey || route.legacyChannelId
          : route.conversationKey;
        return raw ? routeChannelTarget(raw)?.channelId ?? null : null;
      },
      clientRole: isExtensionInlinePopover() ? "inline" : isExtensionCompanion() ? "panel" : "app",
    });
    const connection = new ReconnectingSocket<HumanSocketTransport>({
      open: async () => {
        await tokenGuard.prepareDialToken();
        return openHumanSocket(relayUrl());
      },
      onOpenError: (error) => error instanceof RefusedHumanTokenError ? "stop" : "reconnect",
      onOpen: (live) => {
        relaySocketRef.current = live;
        relayPushConnectedRef.current = false;
        live.send(JSON.stringify({
          type: "human_connect",
          token: tokenGuard.consumeDialToken(),
          requestId: "web-subscribe",
          // Presence for conversations not on screen may come as a once-a-second
          // digest, and a Channel snapshot may speak for its Agents alone.
          device: { ...browserDevicePresence(desktopBridgeRef.current),
            capabilities: [HUMAN_CLIENT_INSTANCE_RECORDS, HUMAN_CLIENT_PRESENCE_DIGEST, HUMAN_CLIENT_PRESENCE_COVERAGE,
              HUMAN_CLIENT_INSTANCE_LIVE, BLOCK_STREAM_V1_CAPABILITY, HUMAN_CLIENT_WORKING_PRESENCE, HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN, HUMAN_CLIENT_LIVE_BLOCK_DRAFT,
              // Only the extension's side panel reads pages for the person's Agents (`xmatrix browse`).
              ...(isExtensionCompanion() ? [HUMAN_CLIENT_BROWSER_READ] : [])] },
        }));
      },
      onPacket: (_live, frames) => {
        for (const frame of frames) {
          try {
            const decoded = frame.kind === "json" ? frame.value : JSON.parse(String(frame.data)) as unknown;
            const catalogChanged = parseHumanChannelCatalogChangedMessage(decoded);
            const workspaceChanged = parseHumanWorkspaceResourceChangedMessage(decoded);
            const claimedType = decoded !== null && typeof decoded === "object" && !Array.isArray(decoded)
              ? (decoded as { type?: unknown }).type : undefined;
            if ((claimedType === "space_channel_catalog_changed" && !catalogChanged) ||
                (claimedType === "workspace_resource_changed" && !workspaceChanged)) continue;
            // What an Instance is writing changes no stored state and comes many times a second: it goes
            // straight to its own store, which checks it, and never flushes the batch of reports below.
            if (claimedType === "instance_live") {
              channelLive.store.receive(decoded);
              continue;
            }
            if (claimedType === "channel_block_state") {
              channelLive.blockStream.receive(decoded);
              continue;
            }
            if (claimedType === "working_presence") {
              channelLive.presence.receive(decoded);
              continue;
            }
            if (claimedType === "channel_live_block_draft") {
              channelLive.drafts.receive(decoded);
              continue;
            }
            relayFrames.push(decodeChannelFrame(workspaceChanged ?? catalogChanged ?? decoded as HumanServerMessage));
          } catch (error) {
            repairPresenceConflict(error);
            // A malformed frame cannot discard good neighbors in its packet.
          }
        }
        // Transport already waited its one window. Apply now; message/history
        // and control frames still flush preceding state inside push().
        relayFrames.flush();
      },
      onDown: () => {
        channelLive.socketDown();
        relaySocketRef.current = null;
        relayPushConnectedRef.current = false;
        setHumanPushConnected(false);
        tailContiguity.drop();
      },
      onClose: async (event) => {
        // The renewed token reaches the next dial; never redial with a refused token.
        if (event.code === HUMAN_AUTH_REQUIRED_CLOSE_CODE) {
          return tokenGuard.handleRefusal();
        }
        return humanSocketCloseDecision(event.code);
      },
      onRetry: markHumanPushRetrying,
      heartbeat: {
        intervalMs: RELAY_PUSH_PING_INTERVAL_MS,
        timeoutMs: RELAY_PUSH_PONG_TIMEOUT_MS,
        ping: (live) => live.send(HUMAN_HEARTBEAT_PING),
      },
      attempts: reconnectAttempt,
    });
    humanConnectionRef.current = connection;
    relaySocketProbeRef.current = () => connection.probe();
    connection.start();
    return () => {
      for (const timer of offlineReconcileTimers.values()) clearTimeout(timer);
      offlineReconcileTimers.clear();
      offlineReconcilePending.clear();
      connection.stop();
      if (humanConnectionRef.current === connection) humanConnectionRef.current = null;
      relayFrames.dispose();
      sidecarRefresh.dispose();
      channelLive.socketDown();
      relayPushConnectedRef.current = false;
      tailContiguity.drop();
      setHumanPushConnected(false);
      relaySocketProbeRef.current = null;
    };
}
