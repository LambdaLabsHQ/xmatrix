"use client";

import { documentOutlineHeadings } from "../document/document-prose-dom";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useChannelForDetails } from "./realtime-channels";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { ChannelDetailsAgents, type ChannelDetailsAgentControlsProps } from "./channel-details-agents";
import { useActiveInvocationInspector } from "./invocation-inspector-context";
import { InvocationInspectorPanel } from "./invocation-inspector-panel";
import { DocumentDetailsDrawerFrame } from "@/components/document/document-details-drawer";
import {
  agentModelEntry,
  agentModelLabel,
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  type ChannelOutlineResponse,
  type ChannelSnapshot,
  type ChannelSummarySource,
  type CollaboratorReconcileResponse,
  type ObservabilityEvent,
  type SerializedAgentInstance,
  type SerializedAppConnectorConnection,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import { channelCatalogContentRevision } from "@/lib/relay-v2/channel-content-revision";
import { DetailBlock } from "./workspace-admin-views";
import { COUNT_CHIP_MATERIAL_CLASS } from "./workspace-shell-constants";
import {
  BALANCE_TAG_KEY,
  formatPercent,
  Tag,
  tagsFromUsage,
  UsageLimitSummary,
} from "./workspace-shell-formatters";
import {
  channelOnlineAgentAvatarItems,
  cleanStatusChips,
  GoalStatusBadge,
  latestEventTimestampMs,
  relativeTime,
  shortId,
  traceEventChannelInstanceLabel,
} from "./workspace-shell-recovered";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { userErrorMessage } from "@/lib/user-facing-error";
import { AgentInstanceTagChips, type AgentInstanceTagSelection } from "./agent-instance-tag-chips";
import { buildCollaboratorAttributeUpdateDeclaration } from "./agent-instance-tag-edits";
import { Face } from "./face";
import { channelAboutWatermarkStaleness } from "@xmatrix/core-mbt";
import { BranchBadge, UsageMeterFill } from "./status-tag";
import { ChannelSubscriptionsBlock } from "./channel-subscriptions-block";
import {
  Clock,
  FileText,
  Globe,
  History,
  MessageSquarePlus,
  MessageSquareText,
  RefreshCw,
  Search,
} from "lucide-react";
import { openWebPageLink } from "@/lib/extension-embed";
import { isImeKeyDown } from "@/lib/ime-keydown";
import type { AgentTraceReplica } from "@/components/dashboard/agent-trace-replica";
import type { AgentTraceHistoryReadState } from "@/components/dashboard/agent-trace-on-demand";
import {
  agentTraceExactInstanceIds,
  agentTraceScopeMatchesTarget,
} from "@/components/dashboard/agent-trace-target";
import { requestChannelAboutReview } from "@/components/dashboard/channel-about-review-request";
import { absoluteChannelDocumentUrl, channelTitle } from "@/components/dashboard/channel-links";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { DocumentHeadingOutline } from "./document-heading-outline";
import {
  mergeChannelOutlineEntries,
  type DocumentOutlineEntry,
  type OutlineHeadingSample,
} from "./document-heading-outline-model";
import { useDocumentOutlineScrollSpy } from "./use-document-outline-scrollspy";
import { messageAnchorId } from "./timeline-view-model";
import { findHeadingElementInMessageRow } from "./use-message-jump";
import { scrollElementIntoContainerTop } from "./workspace-shell-helpers";
import type { AgentTraceTarget, TimelineItem } from "./workspace-shell-message-model";
import { cn } from "@/lib/utils";

export { DialogPanelFooter, DialogPanelHeader } from "./centered-dialog-shell";
export type { ComposerChannelAttachment, AgentTraceTarget, ComposerSendSnapshot } from "./workspace-shell-message-model";
export type { AgentConfigForm } from "./workspace-shell-agent-config-types";
export type { AgentConfigDialogState } from "./agent-config-page";
export { agentInstanceTargetAddress } from "./agent-instance-stop";
export { agentInstanceDisplayStatus, agentTraceEventPhase } from "./workspace-shell-presence";

export type AgentTraceHistoryPanelState = {
  targetKey: string;
  reads: AgentTraceHistoryReadState[];
  complete: boolean;
  omittedCount: number;
  missingExactInstance: boolean;
  /** "Load earlier" progress; its failure never clears loaded history. */
  older?: { loading: boolean; error?: string };
};

export type AgentTraceGroup = {
  key: string;
  label: string;
  events: ObservabilityEvent[];
};

/** Messages or in-place edits landed since a summary was written (backed by MoonBit core). */
function summaryStaleness(
  source: ChannelSummarySource | undefined,
  historyHeadSequence: number | undefined,
  currentContentRevision: number | undefined,
): { newerMessages: number; editedSince: boolean } {
  const { newerMessages, editedSince } = channelAboutWatermarkStaleness({
    hasSummary: true,
    hasSource: source !== undefined,
    currentSequence: historyHeadSequence ?? 0,
    ...(source?.throughSequence !== undefined ? { throughSequence: source.throughSequence } : {}),
    ...(currentContentRevision !== undefined ? { currentContentRevision } : {}),
    ...(source?.throughContentRevision !== undefined
      ? { throughContentRevision: source.throughContentRevision }
      : {}),
  });
  return { newerMessages, editedSince };
}

export const ChannelDetails = memo(function ChannelDetails({
  channel: catalogChannel,
  appliedRev,
  space,
  workspaces,
  token,
  connectorRevision,
  currentUserMemberId,
  currentUserId,
  timeline,
  timelineScrollRef,
  events,
  stoppingAgentInstanceIds,
  reborningAgentInstanceIds,
  onStopAgentInstance,
  onInterruptAgentInstance,
  onRebornAgentInstance,
  onHandoffAgentInstance,
  onOpenAgentTrace,
  onJumpToMessage,
  onRunChannelCommand,
  onPrefillCommand,
  onManageApps,
  onRenameChannel,
  renamingChannel = false,
  onVisibilityChange,
  updatingVisibility = false,
  onDeleteChannel,
  onOpenHistory,
  onOpenSearch,
  wideOnly = false,
  mobileOverlayOpen = false,
  mobileOverlayMode = "details",
  onCloseMobileOverlay,
  canEditCollaborators = false,
  collaboratorMachines,
  webPages = [],
  channelCreating = false,
  hasOlderMessages = true,
}: ChannelDetailsAgentControlsProps & {
  /**
   * The web pages this reader was on when they wrote here (the Chrome side panel's browserPage), latest first:
   * a way back to the page the conversation is about. The reader's own only (Daniel 2026-11-24): someone else's
   * browsing is not shown to them here.
   */
  webPages?: readonly { title: string; href: string }[];
  channel: ChannelSnapshot | null;
  appliedRev?: number;
  space: SerializedSpace | null;
  /** Registered working directories, the only record that knows a repository. */
  workspaces: SerializedWorkspace[];
  token?: string;
  connectorRevision?: string;
  currentUserMemberId: string;
  currentUserId?: string;
  timelineScrollRef?: React.RefObject<HTMLDivElement | null>;
  /**
   * Post a command (`@github:subscribe:…`, `@agent:1 /model …`) as a message in
   * this channel. One decision is one message; a command that needs several
   * statements writes them as lines of that one message.
   */
  onRunChannelCommand?: (body: string) => void;
  onManageApps: () => void;
  onRenameChannel?: (name: string) => void;
  renamingChannel?: boolean;
  onVisibilityChange?: (mode: "open" | "closed") => void;
  updatingVisibility?: boolean;
  onDeleteChannel?: () => void;
  onOpenHistory?: () => void;
  onOpenSearch?: () => void;
  wideOnly?: boolean;
  /** Mobile "More" or Collaborators entry: present this rail as a full-screen paper sheet. */
  mobileOverlayOpen?: boolean;
  mobileOverlayMode?: "details" | "runs" | "collaborators";
  onCloseMobileOverlay?: () => void;
  canEditCollaborators?: boolean;
  collaboratorMachines?: readonly { readonly id?: string; readonly machineId?: string; readonly name?: string; readonly displayName?: string }[];
  channelCreating?: boolean;
  hasOlderMessages?: boolean;
}) {
  // The catalog's copy carries no Instances; the Agents list reads the live store
  // while ignoring message-arrival counters and lastSeenAt heartbeats so DeferredDetails
  // never wakes synchronously on the timeline paint lane.
  const channel = useChannelForDetails(catalogChannel);
  const { entry: activeInvocation, close: closeInvocation } = useActiveInvocationInspector();
  const machineCatalog = useAgentRegistrationCatalog(space?.id ?? "", token ?? "", Boolean(space?.id && token));
  const [aboutSummaryBusy, setAboutSummaryBusy] = useState(false);
  const [aboutSummaryError, setAboutSummaryError] = useState<string | null>(null);
  const [spaceFlowBusy, setSpaceFlowBusy] = useState(false);
  const [spaceFlowError, setSpaceFlowError] = useState<string | null>(null);
  const [spaceFlowOverride, setSpaceFlowOverride] = useState<{ channelId: string; enabled: boolean } | null>(null);
  const queryClient = useQueryClient();
  const [mobileEditingName, setMobileEditingName] = useState(false);
  const [mobileDraftName, setMobileDraftName] = useState("");
  const [mobileConfirmPrivate, setMobileConfirmPrivate] = useState(false);
  const [inspectedAgentId, setInspectedAgentId] = useState<string | null>(null);
  const channelId = channel?.id;
  const channelSpaceId = channel?.spaceId;
  useEffect(() => {
    setAboutSummaryError(null);
    setSpaceFlowError(null);
    setSpaceFlowOverride(null);
    setMobileEditingName(false);
    setMobileConfirmPrivate(false);
    setInspectedAgentId(null);
  }, [channelId]);
  const channelSpaceFlowEnabled = Boolean(channel?.spaceFlowSubscription?.enabled);
  const spaceFlowSubscribed =
    spaceFlowOverride && spaceFlowOverride.channelId === channelId
      ? spaceFlowOverride.enabled
      : channelSpaceFlowEnabled;
  useEffect(() => {
    if (spaceFlowOverride && spaceFlowOverride.channelId === channelId && spaceFlowOverride.enabled === channelSpaceFlowEnabled) {
      setSpaceFlowOverride(null);
    }
  }, [channelId, channelSpaceFlowEnabled, spaceFlowOverride]);
  const handleToggleSpaceFlows = useCallback(async () => {
    if (!token || !channel || spaceFlowBusy) return;
    const nextEnabled = !spaceFlowSubscribed;
    setSpaceFlowBusy(true);
    setSpaceFlowError(null);
    try {
      const response = await xmatrixApiRequest<{ ok?: boolean; enabled?: boolean }>({
        url: WEB_PROXY_ROUTES.channel_space_flows(channel.id),
        token,
        method: "POST",
        body: { enabled: nextEnabled },
      });
      setSpaceFlowOverride({ channelId: channel.id, enabled: response.enabled ?? nextEnabled });
      void queryClient.invalidateQueries({ queryKey: ["channels"] });
    } catch (error) {
      setSpaceFlowError(userErrorMessage(error, "That didn't work"));
    } finally {
      setSpaceFlowBusy(false);
    }
  }, [channel, queryClient, spaceFlowBusy, spaceFlowSubscribed, token]);
  useEffect(() => {
    if (activeInvocation) setInspectedAgentId(null);
  }, [activeInvocation]);
  const prevMobileOverlayOpenRef = useRef(Boolean(mobileOverlayOpen));
  useEffect(() => {
    if (prevMobileOverlayOpenRef.current && !mobileOverlayOpen) {
      setInspectedAgentId(null);
    }
    prevMobileOverlayOpenRef.current = Boolean(mobileOverlayOpen);
  }, [mobileOverlayOpen]);

  const closeOverlayOnPhoneOnly = useCallback(() => {
    if (!onCloseMobileOverlay) return;
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches) return;
    onCloseMobileOverlay();
  }, [onCloseMobileOverlay]);
  const handlePrefillInDetails = useMemo(
    () => mobileOverlayOpen && onCloseMobileOverlay && onPrefillCommand
      ? (commandPrefix: string) => {
          onCloseMobileOverlay();
          onPrefillCommand(commandPrefix);
        }
      : onPrefillCommand,
    [mobileOverlayOpen, onCloseMobileOverlay, onPrefillCommand],
  );
  const handleRunCommandInDetails = useMemo(
    () => mobileOverlayOpen && onCloseMobileOverlay && onRunChannelCommand
      ? (body: string) => {
          closeOverlayOnPhoneOnly();
          onRunChannelCommand(body);
        }
      : onRunChannelCommand,
    [closeOverlayOnPhoneOnly, mobileOverlayOpen, onCloseMobileOverlay, onRunChannelCommand],
  );
  const handleSelectCollaboratorTagOption = useCallback(
    async (instance: SerializedAgentInstance, selection: AgentInstanceTagSelection) => {
      if (!token || !channel) return;
      const declaration = buildCollaboratorAttributeUpdateDeclaration({
        channel,
        instance,
        chipId: selection.chipId,
        value: selection.value,
        machines: collaboratorMachines,
      });
      if (!declaration) {
        throw new Error(`Couldn't locate collaborator slot for ${selection.chipId}`);
      }
      const payload = await xmatrixApiRequest<CollaboratorReconcileResponse>({
        url: WEB_PROXY_ROUTES.channel_collaborators_reconcile(channel.id),
        token,
        method: "POST",
        body: { declaration },
      });
      if (!payload.ok) {
        const firstError =
          payload.applied?.find((entry) => entry.status === "error")?.detail ||
          payload.errors?.[0]?.message ||
          `Couldn't update ${selection.chipId}`;
        throw new Error(firstError);
      }
    },
    [channel, collaboratorMachines, token],
  );
  const renderAgentChips = useCallback(
    ({ instance, usageLimit }: {
      instance: SerializedAgentInstance;
      usageLimit?: UsageLimitSummary;
      mention?: string;
      onAfterPrefill?: () => void;
    }) => (
      <LiveAgentPresentationChips
        instance={instance}
        usageLimit={usageLimit}
        onSelectTagOption={
          canEditCollaborators && token
            ? (selection) => handleSelectCollaboratorTagOption(instance, selection)
            : undefined
        }
      />
    ),
    [canEditCollaborators, handleSelectCollaboratorTagOption, token],
  );
  const connectorsQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(
      { userId: currentUserMemberId || "anonymous" },
      "channel-app-connections",
      [channelSpaceId ?? null, channelId ?? null, connectorRevision ?? null],
    ),
    staleTime: 60_000,
    queryFn: ({ signal }) => xmatrixHubRead<{
      connections?: SerializedAppConnectorConnection[];
    }>({
      hubPath: HUB_ROUTES.space_app_connections(channelSpaceId!, channelId!),
      webUrl: WEB_PROXY_ROUTES.space_app_connections(channelSpaceId!, channelId!),
      token: token ?? "",
      signal,
    }).then((payload) => payload.connections ?? []),
    enabled: Boolean(token && channelId && channelSpaceId && !channelCreating),
  });
  const connectorConnections = connectorsQuery.data ?? [];
  const runsOnlyOverlay = Boolean(
    mobileOverlayOpen && (mobileOverlayMode === "runs" || mobileOverlayMode === "collaborators"),
  );
  const onlineAgentItems = useMemo(
    () => (channel ? channelOnlineAgentAvatarItems(channel) : []),
    [channel],
  );
  const hasInspectedAgent = Boolean(
    inspectedAgentId && onlineAgentItems.some((item) => item.instance.id === inspectedAgentId),
  );
  const hideNonAgentBlocks = runsOnlyOverlay;
  const channelOutlineQuery = useQuery({
    queryKey: ["channel-outline", channelId],
    enabled: Boolean(channelId && !runsOnlyOverlay && !channelCreating && hasOlderMessages),
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) =>
      xmatrixHubRead<ChannelOutlineResponse>({
        hubPath: HUB_ROUTES.channel_outline(channelId!),
        webUrl: WEB_PROXY_ROUTES.channel_outline(channelId!),
        token: token ?? "",
        signal,
      }).then((result) => (Array.isArray(result?.entries) ? result.entries : [])),
  });
  const channelOutlineEntries = useMemo(
    () => mergeChannelOutlineEntries(
      channelOutlineQuery.data,
      timeline ?? [],
      (row) => messageAnchorId(row as TimelineItem),
    ),
    [channelOutlineQuery.data, timeline],
  );
  const timelineRowsByAnchorId = useMemo(() => {
    const map = new Map<string, TimelineItem>();
    for (const row of timeline ?? []) {
      const anchorId = messageAnchorId(row);
      if (anchorId) map.set(anchorId, row);
    }
    return map;
  }, [timeline]);
  const getChannelOutlineScrollContainer = useCallback(
    () =>
      timelineScrollRef?.current
      ?? (typeof document !== "undefined" ? document.querySelector<HTMLElement>(".app-message-timeline") : null),
    [timelineScrollRef],
  );
  const measureChannelOutlineHeadings = useCallback(
    (container: HTMLElement): readonly OutlineHeadingSample[] => {
      const containerTop = container.getBoundingClientRect().top;
      const samples: OutlineHeadingSample[] = [];
      const headingsByHost = new Map<string, NodeListOf<HTMLElement> | null>();
      for (const entry of channelOutlineEntries) {
        if (!entry.anchorId) continue;
        let headings = headingsByHost.get(entry.anchorId);
        if (headings === undefined) {
          const host = document.getElementById(entry.anchorId);
          headings = host && container.contains(host) ? documentOutlineHeadings(host) : null;
          headingsByHost.set(entry.anchorId, headings);
        }
        if (!headings) continue;
        const target = typeof entry.headingIndexInMessage === "number"
          ? headings[entry.headingIndexInMessage] ?? null
          : null;
        if (!target) continue;
        samples.push({ id: entry.id, topOffsetPx: target.getBoundingClientRect().top - containerTop });
      }
      return samples;
    },
    [channelOutlineEntries],
  );
  const getTopVisibleChannelRowOrder = useCallback(
    (container: HTMLElement) => {
      const containerTop = container.getBoundingClientRect().top;
      const mountedRows = container.querySelectorAll<HTMLElement>("[id^='message:']");
      for (const rowEl of mountedRows) {
        if (rowEl.getBoundingClientRect().bottom <= containerTop + 4) continue;
        const row = timelineRowsByAnchorId.get(rowEl.id);
        if (row) return { position: row.position, sequence: row.sequence };
      }
      return null;
    },
    [timelineRowsByAnchorId],
  );
  const { activeId: activeChannelOutlineId, notifyJumpToEntry: notifyChannelOutlineJump } =
    useDocumentOutlineScrollSpy({
      entries: runsOnlyOverlay ? [] : channelOutlineEntries,
      getScrollContainer: getChannelOutlineScrollContainer,
      measureHeadings: measureChannelOutlineHeadings,
      getTopVisibleRowOrder: getTopVisibleChannelRowOrder,
      resyncKey: `${channelId ?? ""}:${timeline?.length ?? 0}:${channelOutlineEntries.length}`,
    });

  const requestAboutSummary = useCallback(async () => {
    if (!token || !channel || aboutSummaryBusy) return;
    setAboutSummaryBusy(true);
    setAboutSummaryError(null);
    try {
      await requestChannelAboutReview({ token, channel });
    } catch (error) {
      setAboutSummaryError(userErrorMessage(error, "Couldn't request the summary"));
    } finally {
      setAboutSummaryBusy(false);
    }
  }, [aboutSummaryBusy, channel, token]);

  useEffect(() => {
    if (!mobileOverlayOpen || !onCloseMobileOverlay) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("[data-rail-agent-popover]")) return;
      onCloseMobileOverlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOverlayOpen, onCloseMobileOverlay]);

  if (!channel) return null;

  const summaryParagraphs = channel.summary?.trim()
    ? channel.summary.trim().split(/\n{2,}/u)
    : [];
  const currentContentRevision = (() => {
    const catalogRev = channelCatalogContentRevision(channel);
    if (catalogRev === undefined) return appliedRev;
    if (appliedRev === undefined) return catalogRev;
    return Math.max(catalogRev, appliedRev);
  })();
  const { newerMessages: summaryBehind, editedSince: summaryEditedSince } = summaryStaleness(
    channel.summarySource,
    channel.historyHeadSequence,
    currentContentRevision,
  );
  const handleJumpInDetails = mobileOverlayOpen && onCloseMobileOverlay && onJumpToMessage
    ? (messageId: string, sequence?: number, actorKey?: string) => {
        onCloseMobileOverlay();
        onJumpToMessage(messageId, sequence, actorKey);
      }
    : onJumpToMessage;
  const handleSelectChannelOutlineEntry = (entry: DocumentOutlineEntry) => {
    notifyChannelOutlineJump(entry.id);
    closeOverlayOnPhoneOnly();
    if (entry.messageId && onJumpToMessage) {
      onJumpToMessage(entry.messageId, entry.sequence, undefined, {
        kind: "heading",
        headingIndexInMessage: entry.headingIndexInMessage ?? 0,
      });
      return;
    }
    if (entry.anchorId) {
      const host = document.getElementById(entry.anchorId);
      const container = host?.closest<HTMLElement>(".app-message-timeline") ?? null;
      if (host && container) {
        const target = findHeadingElementInMessageRow(host, entry.headingIndexInMessage) ?? host;
        scrollElementIntoContainerTop(target, container);
      }
    }
  };
  const handleOpenTraceInDetails = mobileOverlayOpen && onCloseMobileOverlay
    ? (target: AgentTraceTarget) => {
        closeOverlayOnPhoneOnly();
        onOpenAgentTrace(target);
      }
    : onOpenAgentTrace;
  const handleHandoffInDetails = mobileOverlayOpen && onCloseMobileOverlay && onHandoffAgentInstance
    ? async (agentId: string, instance: SerializedAgentInstance, agentLabel: string, successorAgent?: string) => {
        const result = await onHandoffAgentInstance(agentId, instance, agentLabel, successorAgent);
        if (!result || result.ok) {
          closeOverlayOnPhoneOnly();
        }
        return result ?? { ok: true };
      }
    : onHandoffAgentInstance;

  const detailsBody = (
      <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto">
        <div className="app-material-scroll-content min-h-full space-y-4 p-4">
          {!hideNonAgentBlocks && (summaryParagraphs.length > 0 || aboutSummaryBusy || aboutSummaryError) && (
          <DetailBlock
            title="Summary"
            icon={<FileText className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
            action={
              <button
                type="button"
                title="Regenerate Summary"
                aria-label="Regenerate Summary"
                disabled={aboutSummaryBusy}
                onClick={() => void requestAboutSummary()}
                className="-mr-1 flex size-6 items-center justify-center rounded-md text-muted-foreground/75 transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
              >
                <AnimatedIcon icon={RefreshCw} className={aboutSummaryBusy ? "size-3.5 animate-spin" : "size-3.5"} />
              </button>
            }
          >
            {summaryParagraphs.length > 0 ? (
              <div
                className={cn(
                  "space-y-2 text-[13.5px] font-normal leading-[1.7] text-foreground [overflow-wrap:anywhere] transition-opacity",
                  aboutSummaryBusy && "opacity-55",
                )}
              >
                {summaryParagraphs.map((paragraph, index) => (
                  <p key={index} className="whitespace-pre-line">{paragraph}</p>
                ))}
              </div>
            ) : aboutSummaryBusy ? (
              <div className="space-y-2 py-0.5" aria-busy="true" aria-label="Updating summary">
                <span className="app-skeleton-bar block h-3.5 w-full rounded-sm" />
                <span className="app-skeleton-bar block h-3.5 w-[92%] rounded-sm" />
                <span className="app-skeleton-bar block h-3.5 w-3/4 rounded-sm" />
              </div>
            ) : null}
            {summaryParagraphs.length > 0 && (channel.summarySource || aboutSummaryBusy) && (
              <div
                className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11.5px] font-normal leading-4 text-muted-foreground tabular-nums"
                title={channel.summarySource?.generatedAt}
              >
                {aboutSummaryBusy ? (
                  <span className="inline-flex items-center gap-1.5">
                    <AnimatedIcon icon={RefreshCw} className="size-3 shrink-0 animate-spin text-muted-foreground/70" />
                    <span>Updating summary…</span>
                  </span>
                ) : channel.summarySource ? (
                  <>
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span
                        className="inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground/85"
                        title={`Summarized by ${channel.summarySource.author.agentName}`}
                      >
                        <Face
                          of={{
                            kind: "agent",
                            name: channel.summarySource.author.agentName,
                            harness: channel.summarySource.author.agentName,
                          }}
                          size="xs"
                          shape="circle"
                          glass={false}
                          className="shrink-0 [&_.identity-avatar-face]:!size-4 [&_.identity-avatar-face]:!text-[9px]"
                        />
                        <span className="truncate">{channel.summarySource.author.agentName}</span>
                      </span>
                      {channel.summarySource.throughSequence ? (
                        <span
                          className="inline-flex items-center gap-1 text-muted-foreground"
                          title={`Summarized through message #${channel.summarySource.throughSequence}`}
                        >
                          <MessageSquareText className="size-3 shrink-0 text-muted-foreground/70" aria-hidden="true" />
                          <span>#{channel.summarySource.throughSequence}</span>
                        </span>
                      ) : null}
                      {summaryBehind > 0 ? (
                        <span
                          className="inline-flex items-center gap-1 font-medium text-[oklch(0.5_0.11_65)]"
                          title={`${summaryBehind} newer ${summaryBehind === 1 ? "message" : "messages"} since this summary`}
                        >
                          <MessageSquarePlus className="size-3 shrink-0" aria-hidden="true" />
                          <span>{summaryBehind} newer</span>
                        </span>
                      ) : summaryEditedSince ? (
                        <span
                          className="inline-flex items-center gap-1 font-medium text-[oklch(0.5_0.11_65)]"
                          title="Edited since this summary"
                        >
                          <MessageSquarePlus className="size-3 shrink-0" aria-hidden="true" />
                          <span>edited</span>
                        </span>
                      ) : null}
                    </span>
                    <span
                      className="inline-flex shrink-0 items-center gap-1 text-muted-foreground/75"
                      title={channel.summarySource.generatedAt}
                    >
                      <Clock className="size-3 shrink-0 text-muted-foreground/65" aria-hidden="true" />
                      <span>{relativeTime(channel.summarySource.generatedAt)}</span>
                    </span>
                  </>
                ) : null}
              </div>
            )}
            {aboutSummaryError && (
              <p role="alert" className="mt-2.5 text-xs leading-relaxed text-destructive">{aboutSummaryError}</p>
            )}
          </DetailBlock>
          )}

          {!hideNonAgentBlocks && mobileOverlayOpen && onOpenHistory && onCloseMobileOverlay && (
            <button type="button" className="flex min-h-11 items-center gap-2 text-sm font-medium"
              onClick={() => {
                onCloseMobileOverlay();
                onOpenHistory();
              }}>
              <History className="size-4 text-muted-foreground" aria-hidden="true" />
              Version history
            </button>
          )}

          {!hideNonAgentBlocks && channelOutlineEntries.length > 0 && (
            <DocumentHeadingOutline
              entries={channelOutlineEntries}
              activeId={activeChannelOutlineId}
              onSelect={handleSelectChannelOutlineEntry}
              getEntryLink={(entry) =>
                entry.sectionSlug
                  ? absoluteChannelDocumentUrl(
                      channel,
                      space ? [space] : [],
                      {
                        kind: "section",
                        slug: entry.sectionSlug,
                        occurrence: entry.sectionOccurrence ?? 0,
                      },
                    )
                  : null
              }
            />
          )}

          {!hideNonAgentBlocks && webPages.length > 0 && (
          <DetailBlock
            title={webPages.length > 1 ? "Web pages" : "Web page"}
            icon={<Globe className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
          >
            <div className="space-y-1">
              {webPages.map((page) => (
                <a key={page.href} href={page.href} target="_blank" rel="noreferrer" title={page.href}
                  // Switch back to the tab showing the page (side panel or Web app with the extension), not a new tab.
                  onClick={(event) => openWebPageLink(event, page.href)}
                  className="flex min-w-0 items-start gap-2 rounded-md px-1 py-1 hover:bg-foreground/5">
                  <Globe aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {page.title || new URL(page.href).host}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{new URL(page.href).host}</span>
                  </span>
                </a>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Only you see this.</p>
          </DetailBlock>
          )}

          <ChannelDetailsAgents
            channel={channel}
            space={space}
            workspaces={workspaces}
            registrations={machineCatalog.data?.registrations ?? []}
            machines={collaboratorMachines}
            canEditCollaborators={canEditCollaborators}
            token={token}
            currentUserId={currentUserId}
            timeline={timeline}
            events={events}
            stoppingAgentInstanceIds={stoppingAgentInstanceIds}
            reborningAgentInstanceIds={reborningAgentInstanceIds}
            onStopAgentInstance={onStopAgentInstance}
            onInterruptAgentInstance={onInterruptAgentInstance}
            onRebornAgentInstance={onRebornAgentInstance}
            onHandoffAgentInstance={handleHandoffInDetails}
            onRunChannelCommand={handleRunCommandInDetails}
            onPrefillCommand={handlePrefillInDetails}
            onOpenAgentTrace={handleOpenTraceInDetails}
            onJumpToMessage={handleJumpInDetails}
            renderChips={renderAgentChips}
            inspectedInstanceId={hasInspectedAgent ? inspectedAgentId : null}
            onInspectInstance={setInspectedAgentId}
          />

          {!hideNonAgentBlocks && (
            <ChannelSubscriptionsBlock
              connections={connectorConnections}
              channelId={channelId}
              connectorRevision={connectorRevision}
              onRunConnectorCommand={onRunChannelCommand}
              onManageApps={onManageApps}
              spaceFlowSubscribed={spaceFlowSubscribed}
              spaceFlowBusy={spaceFlowBusy}
              spaceFlowError={spaceFlowError}
              onToggleSpaceFlows={token && channel && !channelCreating ? () => void handleToggleSpaceFlows() : undefined}
            />
          )}

          {/* Mobile channel settings: inline rename & visibility (hidden in desktop rail where ChannelHeader owns them). */}
          {!hideNonAgentBlocks && mobileOverlayOpen && (onRenameChannel || onVisibilityChange) && (
            <div className="space-y-3 border-t border-border/50 pt-3 md:hidden" data-testid="mobile-channel-settings">
              {onRenameChannel && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Channel name
                  </span>
                  {mobileEditingName ? (
                    <form
                      className="flex items-center gap-1.5"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const nextName = mobileDraftName.trim();
                        if (nextName && nextName !== channelTitle(channel)) {
                          onRenameChannel(nextName);
                        }
                        setMobileEditingName(false);
                      }}
                    >
                      <input
                        autoFocus
                        aria-label="Channel name"
                        value={mobileDraftName}
                        disabled={renamingChannel}
                        onChange={(event) => setMobileDraftName(event.target.value)}
                        onKeyDown={(event) => {
                          if (isImeKeyDown(event.nativeEvent)) return;
                          if (event.key === "Escape") {
                            event.preventDefault();
                            setMobileEditingName(false);
                          }
                        }}
                        className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm font-medium outline-none focus:border-primary"
                      />
                      <button
                        type="submit"
                        disabled={renamingChannel || !mobileDraftName.trim()}
                        className="inline-flex h-10 shrink-0 items-center rounded-lg bg-foreground px-3 text-xs font-semibold text-background disabled:opacity-50"
                      >
                        Save
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDraftName(channelTitle(channel));
                        setMobileEditingName(true);
                      }}
                      className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg bg-foreground/[0.04] px-3 py-2 text-left text-sm font-medium text-foreground active:bg-foreground/[0.08]"
                    >
                      <span className="truncate">#{channelTitle(channel)}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">Rename</span>
                    </button>
                  )}
                </div>
              )}
              {onVisibilityChange && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-foreground">
                    {channel.mode === "closed" ? "Private channel" : "Open channel"}
                  </span>
                  {channel.mode === "open" && mobileConfirmPrivate ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={updatingVisibility}
                        onClick={() => {
                          setMobileConfirmPrivate(false);
                          onVisibilityChange("closed");
                        }}
                        className="inline-flex min-h-9 items-center rounded-lg bg-foreground px-3 text-xs font-semibold text-background disabled:opacity-50"
                      >
                        Confirm private
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileConfirmPrivate(false)}
                        className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-muted"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={updatingVisibility}
                      onClick={() => {
                        if (channel.mode === "open") {
                          setMobileConfirmPrivate(true);
                          return;
                        }
                        onVisibilityChange("open");
                      }}
                      className="inline-flex min-h-9 items-center rounded-lg bg-foreground/[0.06] px-3 text-xs font-medium text-foreground disabled:opacity-50"
                    >
                      {channel.mode === "closed" ? "Make open" : "Make private"}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          {/* The desktop title carries delete; the phone has no title icons. */}
          {!hideNonAgentBlocks && onDeleteChannel && mobileOverlayOpen && <button type="button" onClick={onDeleteChannel}
            className="text-sm font-medium text-destructive hover:underline">Delete Channel…</button>}
        </div>
      </div>
  );

  // Precompute so the mobile sheet can show the channel name without the
  // desktop rail pattern that layout tests forbid (`#{channelTitle(...)}`).
  const mobileOverlayChannelLabel = `#${channelTitle(channel)}`;
  const overlayHeading = activeInvocation
    ? activeInvocation.plainTitle
    : mobileOverlayMode === "collaborators"
      ? "Collaborators"
      : runsOnlyOverlay
        ? "Runs"
        : "Channel details";
  const overlaySubheading = activeInvocation ? activeInvocation.subtitle : mobileOverlayChannelLabel;
  const openTraceForInvocation = activeInvocation?.instanceId
    ? () => {
        const instanceId = activeInvocation.instanceId!;
        const cleanName = activeInvocation.plainTitle.replace(/^@/u, "").replace(/:\d+$/u, "").split("→")[0]?.trim() || "agent";
        handleOpenTraceInDetails({
          id: instanceId,
          instanceId,
          instanceIds: [instanceId],
          exactInstanceIds: [instanceId],
          instanceScoped: true,
          channelId: channel.id,
          name: cleanName,
          face: activeInvocation.face,
        });
      }
    : undefined;
  const locateForInvocation = handleJumpInDetails
    ? (messageId: string) => {
        if (mobileOverlayOpen) closeInvocation();
        handleJumpInDetails(messageId);
      }
    : undefined;
  const activeOverlayOpen = Boolean(mobileOverlayOpen && onCloseMobileOverlay);
  const handleCloseOverlay = activeInvocation
    ? () => closeInvocation()
    : hasInspectedAgent
      ? () => setInspectedAgentId(null)
      : onCloseMobileOverlay;

  return (
    <DocumentDetailsDrawerFrame
      ariaLabel={activeInvocation ? `Invocation details for ${activeInvocation.plainTitle}` : "Channel details"}
      overlayAriaLabel={activeInvocation ? `Invocation details for ${activeInvocation.plainTitle}` : overlayHeading}
      overlayTitle={overlayHeading}
      overlaySubtitle={overlaySubheading}
      backLabel={activeInvocation ? "Back to details" : "Back to channel"}
      overlayOpen={activeOverlayOpen}
      overlayMode={activeInvocation ? "invocation" : mobileOverlayMode}
      wideOnly={wideOnly}
      overlayPanelClassName="md:shadow-xl"
      overlayBodyClassName="app-mobile-channel-details-sheet flex min-h-0 flex-1 flex-col"
      headerAction={
        !activeInvocation && !runsOnlyOverlay && onOpenSearch && onCloseMobileOverlay ? (
          <button
            type="button"
            title="Search workspace"
            aria-label="Search workspace"
            onClick={() => {
              onCloseMobileOverlay();
              onOpenSearch();
            }}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground active:opacity-70"
          >
            <Search className="size-5" aria-hidden="true" />
          </button>
        ) : undefined
      }
      onCloseOverlay={handleCloseOverlay}
    >
      {activeInvocation ? (
        <InvocationInspectorPanel
          entry={activeInvocation}
          hideHeader={activeOverlayOpen}
          onBack={() => closeInvocation({ keepOverlay: !activeOverlayOpen })}
          onLocateMessage={locateForInvocation}
          onOpenTrace={openTraceForInvocation}
        />
      ) : (
        detailsBody
      )}
    </DocumentDetailsDrawerFrame>
  );
});

/**
 * Presentation metadata in the Details rail is deliberately read from the
 * connected instance. Message headers retain their send-time snapshots, but
 * this panel follows the current channel-presence update for the instance.
 *
 * Every element here is the element the message header uses, so one metric
 * looks the same wherever it appears.
 */
const LiveAgentPresentationChips = memo(function LiveAgentPresentationChips({
  instance,
  usageLimit,
  onSelectTagOption,
}: {
  instance: SerializedAgentInstance;
  /** Shown on the tag of the window it is about, not as a tag of its own. */
  usageLimit?: UsageLimitSummary;
  onSelectTagOption?: (selection: AgentInstanceTagSelection) => void | Promise<void>;
}) {
  const limitChipId = usageLimit?.window ? `quota:${usageLimit.window.toLowerCase()}` : undefined;
  const noteTone = usageLimit?.credits ? "yellow" as const : usageLimit?.severity === "limit" ? "red" as const : undefined;
  const verdict = { ...(usageLimit?.note ? { note: usageLimit.note } : {}), ...(noteTone ? { noteTone } : {}) };
  const withVerdict = (tag: Omit<Tag, "title">): Tag => ({ ...tag, title: usageLimit?.title ?? "", ...verdict });
  const existingModelChip = instance.statusChips?.find((chip) => chip.id?.toLowerCase() === "model")?.value;
  const activeModel = agentModelEntry(instance.models, instance.model);
  const modelLabel = instance.model ? agentModelLabel(instance.model, instance.models, existingModelChip) : undefined;
  const statusChips = cleanStatusChips(instance.statusChips, modelLabel, instance.effort)
    ?.map((chip) => chip.id === limitChipId ? { ...chip, ...verdict } : chip);
  const branch = instance.gitBranch?.trim();
  const statusChipIds = new Set(statusChips?.map((chip) => chip.id) || []);
  // A runtime normally promotes its quota/context metrics into status chips.
  // Preserve reported quota/context meters here too, so a partial presentation
  // update cannot make the live instance card look as if it has no usage.
  const usageMeterTags = instance.usage
    ? tagsFromUsage(instance.usage, activeModel).filter((tag) => {
        if (tag.key === BALANCE_TAG_KEY) return true;
        if (tag.percent === undefined) return false;
        const statusChipId = tag.key === "ctx" ? "ctx" : `quota:${tag.label.toLowerCase()}`;
        return !statusChipIds.has(statusChipId);
      }).map((tag) => `quota:${tag.label.toLowerCase()}` === limitChipId ? withVerdict(tag) : tag)
    : [];
  // The verdict may come from the account's quota another instance reported;
  // this instance then has no tag for the window, so the verdict draws one.
  if (usageLimit?.window && limitChipId && !statusChipIds.has(limitChipId)
    && !usageMeterTags.some((tag) => `quota:${tag.label.toLowerCase()}` === limitChipId)) {
    usageMeterTags.push(withVerdict({ key: limitChipId, label: usageLimit.window, percent: usageLimit.percent }));
  }

  if (!instance.goal && !branch && !statusChips?.length && usageMeterTags.length === 0) return null;

  return (
    <div
      className="app-live-agent-header-chips mt-1.5 flex flex-wrap items-center gap-2"
      aria-label="Live agent status"
      data-live-agent-header-chips
    >
      {instance.goal ? <GoalStatusBadge goal={instance.goal} presentation="live" /> : null}
      {branch ? <BranchBadge branch={branch} live /> : null}
      {statusChips?.length ? (
        <AgentInstanceTagChips
          instance={instance}
          chips={statusChips}
          onSelectTagOption={onSelectTagOption}
        />
      ) : null}
      <TagRow tags={usageMeterTags} compact />
    </div>
  );
});


/** Lays out tags. It does not know or care what they describe. */
export function TagRow({
  tags,
  className,
  compact = false,
}: {
  tags: Tag[];
  className?: string;
  compact?: boolean;
}) {
  if (tags.length === 0) return null;

  return (
    <div data-tag-row className={cn("flex flex-wrap items-center gap-1", className)}>
      {tags.map((tag) =>
        tag.percent === undefined ? (
          <span
            key={tag.key}
            title={tag.title}
            className={cn(
              "inline-flex items-center font-medium tabular-nums text-muted-foreground",
              COUNT_CHIP_MATERIAL_CLASS,
              compact ? "h-5 px-1.5 text-[10px] leading-none" : "h-6 px-2 text-[11px] leading-none"
            )}
          >
            {tag.label}
          </span>
        ) : (
          <MeterTag
            key={tag.key}
            label={tag.label}
            percent={tag.percent}
            resetLabel={tag.resetLabel}
            note={tag.note}
            noteTone={tag.noteTone}
            title={tag.title}
            compact={compact}
          />
        )
      )}
    </div>
  );
}

export function MeterTag({
  label,
  percent,
  resetLabel,
  note,
  noteTone,
  title,
  compact,
}: {
  label: string;
  percent?: number;
  resetLabel?: string;
  /** The limit verdict's word on this window: when it resets, or the credits paying past it. */
  note?: string;
  noteTone?: "yellow" | "red";
  title: string;
  compact: boolean;
}) {
  const clamped =
    percent === undefined ? undefined : Math.max(0, Math.min(100, percent));
  // Color and fill use the rounded value so 89.6% and 90.2% both cross the
  // >=90 threshold together, avoiding red/amber flicker. The text formats the
  // unrounded value: `formatPercent` already rounds at 10% and above (so both
  // still read "90%"), and below 10% it keeps one decimal, which a pre-rounded
  // value would fake (4.65% read as "5.0%", 0.4% as "0.0%").
  const displayPercent = clamped === undefined ? undefined : Math.round(clamped);
  const fillTone =
    displayPercent === undefined
      ? undefined
      : noteTone ?? (displayPercent >= 90
        ? "red"
        : displayPercent >= 70
          ? "yellow"
          : "green");
  const textClass =
    displayPercent === undefined
      ? ""
      : displayPercent >= 70
        ? "text-white"
        : "text-foreground/90";
  // Compact chips (Agents sidebar / status column): label + percent only.
  // Reset time stays in the tooltip so the pill does not feel cramped.
  // The verdict's note names the reset itself, so the plain reset steps aside.
  const showReset = Boolean(resetLabel) && !compact && !note;
  /* The tooltip is drawn here rather than left to the native `title`: that one
     waits out a browser delay, needs a still pointer, and restarts whenever a
     presence update rewrites the chip, so the reset time often never showed.
     It is portalled and fixed because the agent rail clips its overflow. */
  const [tipAnchor, setTipAnchor] = useState<DOMRect | null>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  // The rail sits at the window's right edge; keep the whole tip on screen.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip || !tipAnchor) return;
    const maxLeft = window.innerWidth - tip.offsetWidth - 8;
    tip.style.left = `${Math.max(8, Math.min(tipAnchor.left, maxLeft))}px`;
  }, [tipAnchor]);

  // `inline-flex` in both sizes, like every `Tag`: the final glass override in
  // globals.css skips `.inline-flex`, so a `flex` meter took a different fill
  // from the chips beside it.
  return (
    <span
      data-usage-meter-chip
      aria-label={title}
      onPointerEnter={(event) => setTipAnchor(event.currentTarget.getBoundingClientRect())}
      onPointerLeave={() => setTipAnchor(null)}
      className={cn(
        "relative inline-flex shrink-0 items-center overflow-hidden font-medium",
        COUNT_CHIP_MATERIAL_CLASS,
        compact
          ? "h-5 w-full px-2 text-[10px] leading-none"
          : "h-6 gap-1.5 px-2 text-[11px] leading-none"
      )}
    >
      {displayPercent !== undefined && fillTone ? (
        <UsageMeterFill percent={displayPercent} tone={fillTone} />
      ) : null}
      <span
        className={cn(
          "relative z-[1] w-full",
          compact ? "flex items-center justify-between gap-2" : "inline-flex items-center gap-1.5",
          textClass
        )}
      >
        <span className="shrink-0">{label}</span>
        {showReset ? (
          <span className="shrink-0 text-muted-foreground">· {resetLabel}</span>
        ) : null}
        {clamped !== undefined ? (
          <span className="shrink-0 tabular-nums">{formatPercent(clamped)}</span>
        ) : null}
        {note ? <span className="shrink-0 tabular-nums">· {note}</span> : null}
      </span>
      {tipAnchor && typeof document !== "undefined"
        ? createPortal(
            <span
              ref={tipRef}
              role="tooltip"
              data-usage-meter-tip
              className="xmatrix-app app-hint-tooltip pointer-events-none fixed z-50 max-w-72 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium leading-4"
              style={{ left: tipAnchor.left, top: tipAnchor.bottom + 4 }}
            >
              {title}
            </span>,
            document.body
          )
        : null}
    </span>
  );
}

export {
  agentInstanceDisplayName,
} from "./workspace-shell-message-model";

export function agentTraceTargetRequestKey(target: AgentTraceTarget): string {
  return [
    target.id || "",
    target.channelId || "",
    ...agentTraceExactInstanceIds(target).sort(),
  ].join(":");
}

export function agentTraceGroupsForTarget(
  traceReplicas: AgentTraceReplica[],
  target: AgentTraceTarget,
  channelId?: string
): AgentTraceGroup[] {
  const groups: AgentTraceGroup[] = [];

  for (const replica of traceReplicas) {
    if (!agentTraceScopeMatchesTarget(replica.scope, target, channelId)) continue;

    const latest = replica.events.at(-1);
    const channelInstanceLabel = latest ? traceEventChannelInstanceLabel(latest) : "";
    groups.push({
      key: `${replica.scope.channelId}:${replica.scope.agentId}:${replica.scope.instanceId}`,
      label: `${latest?.agentName || target.name}:${channelInstanceLabel || shortId(replica.scope.instanceId)}`,
      events: replica.events,
    });
  }

  return groups.sort((left, right) => {
    const leftTime = latestEventTimestampMs(left.events);
    const rightTime = latestEventTimestampMs(right.events);
    return leftTime - rightTime || left.key.localeCompare(right.key);
  });
}
