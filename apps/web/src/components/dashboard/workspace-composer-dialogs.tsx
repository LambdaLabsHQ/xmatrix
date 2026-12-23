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
  agentModelEntry, agentModelLabel, hasProviderQuotaReading, HUB_ROUTES, sameAgentRegistration, WEB_PROXY_ROUTES,
  type ChannelOutlineResponse, type ChannelSnapshot, type ChannelSummarySource,
  type CollaboratorReconcileResponse, type ObservabilityEvent, type SerializedAgentInstance,
  type SerializedAppConnectorChannelSubscription, type SerializedAppConnectorConnection,
  type SerializedSpace, type SerializedWorkspace,
} from "@xmatrix/protocol";
import { channelCatalogContentRevision } from "@/lib/relay-v2/channel-content-revision";
import { channelOutlineQueryKey } from "./channel-open-bundle-cache";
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
  channelOnlineAgentAvatarItems, cleanStatusChips, GoalStatusBadge,
  latestEventTimestampMs, memberPresence, relativeTime, shortId, traceEventChannelInstanceLabel,
} from "./workspace-shell-recovered";
import { resolveInstanceUsageWithRegistration } from "./registration-quota-patch";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { agentTraceExactInstanceIds, agentTraceScopeMatchesTarget } from "@/components/dashboard/agent-trace-target";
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
export { agentInstanceDisplayName } from "./workspace-shell-message-model";

export type AgentTraceHistoryPanelState = {
  targetKey: string;
  reads: AgentTraceHistoryReadState[];
  complete: boolean;
  omittedCount: number;
  missingExactInstance: boolean;
  older?: { loading: boolean; error?: string };
};

export type AgentTraceGroup = { key: string; label: string; events: ObservabilityEvent[] };

function summaryStaleness(
  source: ChannelSummarySource | undefined,
  historyHeadSequence: number | undefined,
  currentContentRevision: number | undefined,
) {
  return channelAboutWatermarkStaleness({
    hasSummary: true, hasSource: source !== undefined, currentSequence: historyHeadSequence ?? 0,
    ...(source?.throughSequence !== undefined ? { throughSequence: source.throughSequence } : {}),
    ...(currentContentRevision !== undefined ? { currentContentRevision } : {}),
    ...(source?.throughContentRevision !== undefined ? { throughContentRevision: source.throughContentRevision } : {}),
  });
}

function ChannelSummaryBlock({
  paragraphs, source, behind, editedSince, busy, error, onRegenerate,
}: {
  paragraphs: string[]; source?: ChannelSummarySource; behind: number; editedSince: boolean;
  busy: boolean; error: string | null; onRegenerate: () => void;
}) {
  return (
    <DetailBlock
      title="Summary"
      icon={<FileText className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
      action={
        <button
          type="button"
          title="Regenerate Summary"
          aria-label="Regenerate Summary"
          disabled={busy}
          onClick={onRegenerate}
          className="-mr-1 flex size-6 items-center justify-center rounded-md text-muted-foreground/75 transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
        >
          <AnimatedIcon icon={RefreshCw} className={busy ? "size-3.5 animate-spin" : "size-3.5"} />
        </button>
      }
    >
      {paragraphs.length > 0 ? (
        <div className={cn("space-y-2 text-[13.5px] font-normal leading-[1.7] text-foreground [overflow-wrap:anywhere] transition-opacity", busy && "opacity-55")}>
          {paragraphs.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
        </div>
      ) : busy ? (
        <div className="space-y-2 py-0.5" aria-busy="true" aria-label="Updating summary">
          <span className="app-skeleton-bar block h-3.5 w-full rounded-sm" />
          <span className="app-skeleton-bar block h-3.5 w-[92%] rounded-sm" />
          <span className="app-skeleton-bar block h-3.5 w-3/4 rounded-sm" />
        </div>
      ) : null}
      {paragraphs.length > 0 && (source || busy) && (
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11.5px] font-normal leading-4 text-muted-foreground tabular-nums"
          title={source?.generatedAt}
        >
          {busy ? (
            <span className="inline-flex items-center gap-1.5">
              <AnimatedIcon
                icon={RefreshCw}
                className="size-3 shrink-0 animate-spin text-muted-foreground/70"
              />
              <span>Updating summary…</span>
            </span>
          ) : source ? (
            <>
              <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <span
                  className="inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground/85"
                  title={`Summarized by ${source.author.agentName}`}
                >
                  <Face
                    of={{ kind: "agent", name: source.author.agentName, harness: source.author.agentName }}
                    size="xs"
                    shape="circle"
                    glass={false}
                    className="shrink-0 [&_.identity-avatar-face]:!size-4 [&_.identity-avatar-face]:!text-[9px]"
                  />
                  <span className="truncate">{source.author.agentName}</span>
                </span>
                {source.throughSequence ? (
                  <span
                    className="inline-flex items-center gap-1 text-muted-foreground"
                    title={`Summarized through message #${source.throughSequence}`}
                  >
                    <MessageSquareText
                      className="size-3 shrink-0 text-muted-foreground/70"
                      aria-hidden="true"
                    />
                    <span>#{source.throughSequence}</span>
                  </span>
                ) : null}
                {(behind > 0 || editedSince) && (
                  <span
                    className="inline-flex items-center gap-1 font-medium text-[oklch(0.5_0.11_65)]"
                    title={behind > 0 ? `${behind} newer ${behind === 1 ? "message" : "messages"} since this summary` : "Edited since this summary"}
                  >
                    <MessageSquarePlus className="size-3 shrink-0" aria-hidden="true" />
                    <span>{behind > 0 ? `${behind} newer` : "edited"}</span>
                  </span>
                )}
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1 text-muted-foreground/75"
                title={source.generatedAt}
              >
                <Clock className="size-3 shrink-0 text-muted-foreground/65" aria-hidden="true" />
                <span>{relativeTime(source.generatedAt)}</span>
              </span>
            </>
          ) : null}
        </div>
      )}
      {error && <p role="alert" className="mt-2.5 text-xs leading-relaxed text-destructive">{error}</p>}
    </DetailBlock>
  );
}

function MobileChannelSettings({
  channelName, mode, onRenameChannel, renamingChannel, onVisibilityChange, updatingVisibility,
}: {
  channelName: string;
  mode: ChannelSnapshot["mode"];
  onRenameChannel?: (name: string) => void;
  renamingChannel: boolean;
  onVisibilityChange?: (mode: "open" | "closed") => void;
  updatingVisibility: boolean;
}) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [confirmPrivate, setConfirmPrivate] = useState(false);

  return (
    <div
      className="space-y-3 border-t border-border/50 pt-3 md:hidden"
      data-testid="mobile-channel-settings"
    >
      {onRenameChannel && (
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Channel name</span>
          {editingName ? (
            <form
              className="flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const next = draftName.trim();
                if (next && next !== channelName) onRenameChannel(next);
                setEditingName(false);
              }}
            >
              <input
                autoFocus aria-label="Channel name" value={draftName} disabled={renamingChannel}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => {
                  if (!isImeKeyDown(e.nativeEvent) && e.key === "Escape") {
                    e.preventDefault();
                    setEditingName(false);
                  }
                }}
                className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm font-medium outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={renamingChannel || !draftName.trim()}
                className="inline-flex h-10 shrink-0 items-center rounded-lg bg-foreground px-3 text-xs font-semibold text-background disabled:opacity-50"
              >
                Save
              </button>
            </form>
          ) : (
            <button
              type="button" onClick={() => {
                setDraftName(channelName);
                setEditingName(true);
              }}
              className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg bg-foreground/[0.04] px-3 py-2 text-left text-sm font-medium text-foreground active:bg-foreground/[0.08]"
            >
              <span className="truncate">#{channelName}</span>
              <span className="shrink-0 text-xs text-muted-foreground">Rename</span>
            </button>
          )}
        </div>
      )}
      {onVisibilityChange && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-foreground">{mode === "closed" ? "Private channel" : "Open channel"}</span>
          {mode === "open" && confirmPrivate ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button" disabled={updatingVisibility}
                onClick={() => {
                  setConfirmPrivate(false);
                  onVisibilityChange("closed");
                }}
                className="inline-flex min-h-9 items-center rounded-lg bg-foreground px-3 text-xs font-semibold text-background disabled:opacity-50"
              >
                Confirm private
              </button>
              <button
                type="button"
                onClick={() => setConfirmPrivate(false)}
                className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button" disabled={updatingVisibility}
              onClick={() => { if (mode === "open") setConfirmPrivate(true); else onVisibilityChange("open"); }}
              className="inline-flex min-h-9 items-center rounded-lg bg-foreground/[0.06] px-3 text-xs font-medium text-foreground disabled:opacity-50"
            >
              {mode === "closed" ? "Make open" : "Make private"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export const ChannelDetails = memo(function ChannelDetails({
  channel: catalogChannel,
  openingStandby,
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
  webPages?: readonly { title: string; href: string }[];
  channel: ChannelSnapshot | null;
  appliedRev?: number;
  space: SerializedSpace | null;
  workspaces: SerializedWorkspace[];
  token?: string;
  connectorRevision?: string;
  currentUserMemberId: string;
  currentUserId?: string;
  timelineScrollRef?: React.RefObject<HTMLDivElement | null>;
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
  mobileOverlayOpen?: boolean;
  mobileOverlayMode?: "details" | "runs" | "collaborators";
  onCloseMobileOverlay?: () => void;
  canEditCollaborators?: boolean;
  collaboratorMachines?: readonly { readonly id?: string; readonly machineId?: string; readonly name?: string; readonly displayName?: string }[];
  channelCreating?: boolean;
  hasOlderMessages?: boolean;
}) {
  const channel = useChannelForDetails(catalogChannel);
  const { entry: activeInvocation, close: closeInvocation } = useActiveInvocationInspector();
  const machineCatalog = useAgentRegistrationCatalog(space?.id ?? "", token ?? "", Boolean(space?.id && token));
  const [aboutSummaryBusy, setAboutSummaryBusy] = useState(false);
  const [aboutSummaryError, setAboutSummaryError] = useState<string | null>(null);
  const [inspectedAgentId, setInspectedAgentId] = useState<string | null>(null);
  const channelId = channel?.id;
  const channelSpaceId = channel?.spaceId;

  useEffect(() => {
    setAboutSummaryError(null);
    setInspectedAgentId(null);
  }, [channelId]);
  useEffect(() => { if (activeInvocation) setInspectedAgentId(null); }, [activeInvocation]);
  const prevMobileOverlayOpenRef = useRef(Boolean(mobileOverlayOpen));
  useEffect(() => {
    if (prevMobileOverlayOpenRef.current && !mobileOverlayOpen) setInspectedAgentId(null);
    prevMobileOverlayOpenRef.current = Boolean(mobileOverlayOpen);
  }, [mobileOverlayOpen]);

  const closeOverlayOnPhoneOnly = useCallback(() => {
    if (!onCloseMobileOverlay) return;
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches) return;
    onCloseMobileOverlay();
  }, [onCloseMobileOverlay]);

  const handlePrefillInDetails = useMemo(
    () => mobileOverlayOpen && onCloseMobileOverlay && onPrefillCommand
      ? (prefix: string) => {
        onCloseMobileOverlay();
        onPrefillCommand(prefix);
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

  const handleSelectCollaboratorTagOption = useCallback(async (instance: SerializedAgentInstance, selection: AgentInstanceTagSelection) => {
    if (!token || !channel) return;
    const declaration = buildCollaboratorAttributeUpdateDeclaration({
      channel,
      instance,
      chipId: selection.chipId,
      value: selection.value,
      machines: collaboratorMachines,
    });
    if (!declaration) throw new Error(`Couldn't locate collaborator slot for ${selection.chipId}`);
    const payload = await xmatrixApiRequest<CollaboratorReconcileResponse>({
      url: WEB_PROXY_ROUTES.channel_collaborators_reconcile(channel.id),
      token,
      method: "POST",
      body: { declaration },
    });
    if (!payload.ok) {
      throw new Error(payload.applied?.find((e) => e.status === "error")?.detail || payload.errors?.[0]?.message || `Couldn't update ${selection.chipId}`);
    }
  }, [channel, collaboratorMachines, token]);

  const renderAgentChips = useCallback(({ instance, usageLimit }: {
    instance: SerializedAgentInstance;
    usageLimit?: UsageLimitSummary;
    mention?: string;
    onAfterPrefill?: () => void
  }) => (
    <LiveAgentPresentationChips
      instance={instance} usageLimit={usageLimit}
      onSelectTagOption={canEditCollaborators && token ? (sel) => handleSelectCollaboratorTagOption(instance, sel) : undefined}
    />
  ), [canEditCollaborators, handleSelectCollaboratorTagOption, token]);

  const connectorsQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: currentUserMemberId || "anonymous" }, "channel-app-connections", [channelSpaceId ?? null, channelId ?? null, connectorRevision ?? null]),
    staleTime: 60_000,
    queryFn: ({ signal }) => xmatrixHubRead<{ connections?: SerializedAppConnectorConnection[] }>({
      hubPath: HUB_ROUTES.space_app_connections(channelSpaceId!, channelId!),
      webUrl: WEB_PROXY_ROUTES.space_app_connections(channelSpaceId!, channelId!), token: token ?? "", signal,
    }).then((p) => p.connections ?? []),
    enabled: Boolean(token && channelId && channelSpaceId && !channelCreating),
  });
  const refetchConnectors = connectorsQuery.refetch;
  const handleUnsubscribeSubscription = useCallback(async (connection: SerializedAppConnectorConnection, subscription: SerializedAppConnectorChannelSubscription) => {
    if (!token || !channelId) return;
    try {
      if (subscription.id) {
        await xmatrixApiRequest({
          url: WEB_PROXY_ROUTES.channel_subscription(channelId, subscription.id),
          method: "DELETE",
          token,
        });
      } else {
        await xmatrixApiRequest({
          url: WEB_PROXY_ROUTES.channel_subscriptions(channelId),
          method: "DELETE",
          token,
          body: { providerId: connection.providerId, kind: subscription.kind, source: subscription.source },
        });
      }
      await refetchConnectors();
    } catch (error) {
      const message = userErrorMessage(error, "That didn't work");
      if (message) throw new Error(message);
    }
  }, [channelId, refetchConnectors, token]);

  const runsOnlyOverlay = Boolean(mobileOverlayOpen && (mobileOverlayMode === "runs" || mobileOverlayMode === "collaborators"));
  const onlineAgentItems = useMemo(() => (channel ? channelOnlineAgentAvatarItems(channel) : []), [channel]);
  const hasInspectedAgent = Boolean(inspectedAgentId && onlineAgentItems.some((item) => item.instance.id === inspectedAgentId));
  const { data: machineCatalogData, refreshQuota: refreshMachineCatalogQuota } = machineCatalog;
  const refreshedInspectedQuotaKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hasInspectedAgent || !inspectedAgentId) {
      refreshedInspectedQuotaKeyRef.current = null;
      return;
    }
    if (!channel || !space?.id || !token || !machineCatalogData) return;
    const item = onlineAgentItems.find((entry) => entry.instance.id === inspectedAgentId);
    if (!item) return;
    const presence = memberPresence(channel, item.member);
    if (presence.kind !== "agent" || !presence.registration) return;
    const matched = machineCatalogData.registrations.find((entry) =>
      sameAgentRegistration(entry.key, presence.registration!),
    );
    if (!matched || matched.state !== "enabled" || !matched.live?.machine.online) return;
    const effectiveUsage = resolveInstanceUsageWithRegistration(item.instance.usage, matched.live);
    if (hasProviderQuotaReading(effectiveUsage) || effectiveUsage?.quotaState === "exhausted") return;
    const key = `${space.id}:${inspectedAgentId}`;
    if (refreshedInspectedQuotaKeyRef.current === key) return;
    refreshedInspectedQuotaKeyRef.current = key;
    void refreshMachineCatalogQuota();
  }, [
    channel,
    hasInspectedAgent,
    inspectedAgentId,
    machineCatalogData,
    onlineAgentItems,
    refreshMachineCatalogQuota,
    space?.id,
    token,
  ]);

  const channelOutlineQuery = useQuery({
    queryKey: channelOutlineQueryKey(currentUserMemberId || "anonymous", channelId ?? ""),
    enabled: Boolean(channelId && !runsOnlyOverlay && !channelCreating && hasOlderMessages),
    staleTime: 60_000, retry: false,
    queryFn: ({ signal }) => xmatrixHubRead<ChannelOutlineResponse>({
      hubPath: HUB_ROUTES.channel_outline(channelId!),
      webUrl: WEB_PROXY_ROUTES.channel_outline(channelId!),
      token: token ?? "",
      signal,
    }).then((r) => (Array.isArray(r?.entries) ? r.entries : [])),
  });
  const channelOutlineEntries = useMemo(
    () => mergeChannelOutlineEntries(channelOutlineQuery.data, timeline ?? [], (row) => messageAnchorId(row as TimelineItem)),
    [channelOutlineQuery.data, timeline],
  );
  const timelineRowsByAnchorId = useMemo(() => {
    const map = new Map<string, TimelineItem>();
    for (const row of timeline ?? []) {
      const id = messageAnchorId(row);
      if (id) map.set(id, row);
    }
    return map;
  }, [timeline]);
  const getScrollContainer = useCallback(
    () => timelineScrollRef?.current ?? (typeof document !== "undefined" ? document.querySelector<HTMLElement>(".app-message-timeline") : null),
    [timelineScrollRef],
  );
  const measureHeadings = useCallback((container: HTMLElement): readonly OutlineHeadingSample[] => {
    const containerTop = container.getBoundingClientRect().top;
    const samples: OutlineHeadingSample[] = [];
    const byHost = new Map<string, NodeListOf<HTMLElement> | null>();
    for (const entry of channelOutlineEntries) {
      if (!entry.anchorId) continue;
      let headings = byHost.get(entry.anchorId);
      if (headings === undefined) {
        const host = document.getElementById(entry.anchorId);
        headings = host && container.contains(host) ? documentOutlineHeadings(host) : null;
        byHost.set(entry.anchorId, headings);
      }
      const target = headings && typeof entry.headingIndexInMessage === "number" ? headings[entry.headingIndexInMessage] ?? null : null;
      if (target) samples.push({
        id: entry.id,
        topOffsetPx: target.getBoundingClientRect().top - containerTop,
      });
    }
    return samples;
  }, [channelOutlineEntries]);
  const getTopVisibleRowOrder = useCallback((container: HTMLElement) => {
    const containerTop = container.getBoundingClientRect().top;
    for (const rowEl of container.querySelectorAll<HTMLElement>("[id^='message:']")) {
      if (rowEl.getBoundingClientRect().bottom <= containerTop + 4) continue;
      const row = timelineRowsByAnchorId.get(rowEl.id);
      if (row) return { position: row.position, sequence: row.sequence };
    }
    return null;
  }, [timelineRowsByAnchorId]);
  const { activeId: activeChannelOutlineId, notifyJumpToEntry: notifyChannelOutlineJump } = useDocumentOutlineScrollSpy({
    entries: runsOnlyOverlay ? [] : channelOutlineEntries,
    getScrollContainer,
    measureHeadings,
    getTopVisibleRowOrder,
    resyncKey: `${channelId ?? ""}:${timeline?.length ?? 0}:${channelOutlineEntries.length}`,
  });

  const requestAboutSummary = useCallback(async () => {
    if (!token || !channel || aboutSummaryBusy) return;
    setAboutSummaryBusy(true);
    setAboutSummaryError(null);
    try { await requestChannelAboutReview({ token, channel }); }
    catch (error) { setAboutSummaryError(userErrorMessage(error, "Couldn't request the summary")); }
    finally { setAboutSummaryBusy(false); }
  }, [aboutSummaryBusy, channel, token]);

  useEffect(() => {
    if (!mobileOverlayOpen || !onCloseMobileOverlay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[data-rail-agent-popover]")) onCloseMobileOverlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOverlayOpen, onCloseMobileOverlay]);

  if (!channel) return null;

  const summaryParagraphs = channel.summary?.trim() ? channel.summary.trim().split(/\n{2,}/u) : [];
  const catalogRev = channelCatalogContentRevision(channel);
  const currentContentRevision = catalogRev === undefined ? appliedRev : appliedRev === undefined ? catalogRev : Math.max(catalogRev, appliedRev);
  const { newerMessages: summaryBehind, editedSince: summaryEditedSince } = summaryStaleness(channel.summarySource, channel.historyHeadSequence, currentContentRevision);

  const handleJumpInDetails = mobileOverlayOpen && onCloseMobileOverlay && onJumpToMessage
    ? (
      messageId: string,
      sequence?: number,
      actorKey?: string,
    ) => {
      onCloseMobileOverlay();
      onJumpToMessage(messageId, sequence, actorKey);
    }
    : onJumpToMessage;
  const handleOpenTraceInDetails = mobileOverlayOpen && onCloseMobileOverlay
    ? (target: AgentTraceTarget) => {
      closeOverlayOnPhoneOnly();
      onOpenAgentTrace(target);
    }
    : onOpenAgentTrace;
  const handleHandoffInDetails = mobileOverlayOpen && onCloseMobileOverlay && onHandoffAgentInstance
    ? async (agentId: string, instance: SerializedAgentInstance, agentLabel: string, successorAgent?: string) => {
        const result = await onHandoffAgentInstance(agentId, instance, agentLabel, successorAgent);
        if (!result || result.ok) closeOverlayOnPhoneOnly();
        return result ?? { ok: true };
      }
    : onHandoffAgentInstance;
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
      if (host && container) scrollElementIntoContainerTop(findHeadingElementInMessageRow(host, entry.headingIndexInMessage) ?? host, container);
    }
  };

  const titleText = channelTitle(channel);
  const mobileOverlayChannelLabel = `#${titleText}`;
  const overlayHeading = activeInvocation ? activeInvocation.plainTitle
    : mobileOverlayMode === "collaborators" ? "Collaborators" : runsOnlyOverlay ? "Runs" : "Channel details";
  const activeOverlayOpen = Boolean(mobileOverlayOpen && onCloseMobileOverlay);
  const openTraceForInvocation = activeInvocation?.instanceId ? () => {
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
  } : undefined;

  return (
    <DocumentDetailsDrawerFrame
      ariaLabel={activeInvocation ? `Invocation details for ${activeInvocation.plainTitle}` : "Channel details"}
      overlayAriaLabel={activeInvocation ? `Invocation details for ${activeInvocation.plainTitle}` : overlayHeading}
      overlayTitle={overlayHeading}
      overlaySubtitle={activeInvocation ? activeInvocation.subtitle : mobileOverlayChannelLabel}
      backLabel={activeInvocation ? "Back to details" : "Back to channel"}
      overlayOpen={activeOverlayOpen}
      overlayMode={activeInvocation ? "invocation" : mobileOverlayMode}
      wideOnly={wideOnly}
      overlayPanelClassName="md:shadow-xl"
      overlayBodyClassName="app-mobile-channel-details-sheet flex min-h-0 flex-1 flex-col"
      headerAction={!activeInvocation && !runsOnlyOverlay && onOpenSearch && onCloseMobileOverlay ? (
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
      ) : undefined}
      onCloseOverlay={activeInvocation ? () => closeInvocation() : hasInspectedAgent ? () => setInspectedAgentId(null) : onCloseMobileOverlay}
    >
      {activeInvocation ? (
        <InvocationInspectorPanel
          entry={activeInvocation} hideHeader={activeOverlayOpen}
          onBack={() => closeInvocation({ keepOverlay: !activeOverlayOpen })}
          onLocateMessage={handleJumpInDetails ? (msgId) => {
            if (mobileOverlayOpen) closeInvocation();
            handleJumpInDetails(msgId);
          } : undefined}
          onOpenTrace={openTraceForInvocation}
        />
      ) : (
        <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto">
          <div className="app-material-scroll-content min-h-full space-y-4 p-4">
            {!runsOnlyOverlay && (summaryParagraphs.length > 0 || aboutSummaryBusy || aboutSummaryError) && (
              <ChannelSummaryBlock
                paragraphs={summaryParagraphs} source={channel.summarySource} behind={summaryBehind}
                editedSince={summaryEditedSince} busy={aboutSummaryBusy} error={aboutSummaryError}
                onRegenerate={() => void requestAboutSummary()}
              />
            )}
            {!runsOnlyOverlay && mobileOverlayOpen && onOpenHistory && onCloseMobileOverlay && (
              <button
                type="button"
                className="flex min-h-11 items-center gap-2 text-sm font-medium"
                onClick={() => {
                  onCloseMobileOverlay();
                  onOpenHistory();
                }}
              >
                <History className="size-4 text-muted-foreground" aria-hidden="true" />
                Version history
              </button>
            )}
            {!runsOnlyOverlay && channelOutlineEntries.length > 0 && (
              <DocumentHeadingOutline
                entries={channelOutlineEntries}
                activeId={activeChannelOutlineId}
                onSelect={handleSelectChannelOutlineEntry}
                getEntryLink={(entry) => entry.sectionSlug ? absoluteChannelDocumentUrl(channel, space ? [space] : [], {
                  kind: "section",
                  slug: entry.sectionSlug,
                  occurrence: entry.sectionOccurrence ?? 0,
                }) : null}
              />
            )}
            {!runsOnlyOverlay && webPages.length > 0 && (
              <DetailBlock
                title={webPages.length > 1 ? "Web pages" : "Web page"}
                icon={<Globe className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
              >
                <div className="space-y-1">
                  {webPages.map((page) => (
                    <a
                      key={page.href}
                      href={page.href}
                      target="_blank"
                      rel="noreferrer"
                      title={page.href}
                      onClick={(e) => openWebPageLink(e, page.href)}
                      className="flex min-w-0 items-start gap-2 rounded-md px-1 py-1 hover:bg-foreground/5"
                    >
                      <Globe aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">{page.title || new URL(page.href).host}</span>
                        <span className="block truncate text-xs text-muted-foreground">{new URL(page.href).host}</span>
                      </span>
                    </a>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Only you see this.</p>
              </DetailBlock>
            )}
            <ChannelDetailsAgents
              openingStandby={openingStandby}
              channelCreating={channelCreating}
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
            {!runsOnlyOverlay && (
              <ChannelSubscriptionsBlock
                connections={connectorsQuery.data ?? []}
                channelId={channelId}
                connectorRevision={connectorRevision}
                onRunConnectorCommand={onRunChannelCommand}
                onUnsubscribeSubscription={token && channelId ? handleUnsubscribeSubscription : undefined}
                onManageApps={onManageApps}
              />
            )}
            {!runsOnlyOverlay && mobileOverlayOpen && (onRenameChannel || onVisibilityChange) && (
              <MobileChannelSettings
                key={channelId} channelName={titleText} mode={channel.mode}
                onRenameChannel={onRenameChannel} renamingChannel={renamingChannel}
                onVisibilityChange={onVisibilityChange} updatingVisibility={updatingVisibility}
              />
            )}
            {!runsOnlyOverlay && onDeleteChannel && mobileOverlayOpen && (
              <button
                type="button"
                onClick={onDeleteChannel}
                className="text-sm font-medium text-destructive hover:underline"
              >Delete Channel…</button>
            )}
          </div>
        </div>
      )}
    </DocumentDetailsDrawerFrame>
  );
});

const LiveAgentPresentationChips = memo(function LiveAgentPresentationChips({
  instance, usageLimit, onSelectTagOption,
}: {
  instance: SerializedAgentInstance; usageLimit?: UsageLimitSummary;
  onSelectTagOption?: (selection: AgentInstanceTagSelection) => void | Promise<void>;
}) {
  const limitChipId = usageLimit?.window ? `quota:${usageLimit.window.toLowerCase()}` : undefined;
  const noteTone = usageLimit?.credits ? ("yellow" as const) : usageLimit?.severity === "limit" ? ("red" as const) : undefined;
  const verdict = { ...(usageLimit?.note ? { note: usageLimit.note } : {}), ...(noteTone ? { noteTone } : {}) };
  const withVerdict = (tag: Omit<Tag, "title">): Tag => ({ ...tag, title: usageLimit?.title ?? "", ...verdict });
  const existingModelChip = instance.statusChips?.find((c) => c.id?.toLowerCase() === "model")?.value;
  const activeModel = agentModelEntry(instance.models, instance.model);
  const modelLabel = instance.model ? agentModelLabel(instance.model, instance.models, existingModelChip) : undefined;
  const statusChips = cleanStatusChips(instance.statusChips, modelLabel, instance.effort)
    ?.map((c) => (c.id === limitChipId ? { ...c, ...verdict } : c));
  const branch = instance.gitBranch?.trim();
  const statusChipIds = new Set(statusChips?.map((c) => c.id) || []);
  const usageMeterTags = instance.usage
    ? tagsFromUsage(instance.usage, activeModel)
        .filter((tag) => tag.key === BALANCE_TAG_KEY || (tag.percent !== undefined && !statusChipIds.has(tag.key === "ctx" ? "ctx" : `quota:${tag.label.toLowerCase()}`)))
        .map((tag) => (`quota:${tag.label.toLowerCase()}` === limitChipId ? withVerdict(tag) : tag))
    : [];
  if (usageLimit?.window && limitChipId && !statusChipIds.has(limitChipId) && !usageMeterTags.some((t) => `quota:${t.label.toLowerCase()}` === limitChipId)) {
    usageMeterTags.push(withVerdict({ key: limitChipId, label: usageLimit.window, percent: usageLimit.percent }));
  }
  if (!instance.goal && !branch && !statusChips?.length && usageMeterTags.length === 0) return null;
  return (
    <div
      className="app-live-agent-header-chips mt-1.5 flex flex-wrap items-center gap-2"
      aria-label="Live agent status"
      data-live-agent-header-chips
    >
      {instance.goal && <GoalStatusBadge goal={instance.goal} presentation="live" />}
      {branch && <BranchBadge branch={branch} live />}
      {statusChips?.length ? <AgentInstanceTagChips
        instance={instance}
        chips={statusChips}
        onSelectTagOption={onSelectTagOption}
      /> : null}
      <TagRow tags={usageMeterTags} compact />
    </div>
  );
});

export function TagRow({ tags, className, compact = false }: {
  tags: Tag[];
  className?: string;
  compact?: boolean
}) {
  if (tags.length === 0) return null;
  return (
    <div data-tag-row className={cn("flex flex-wrap items-center gap-1", className)}>
      {tags.map((tag) =>
        tag.percent === undefined ? (
          <span
            key={tag.key} title={tag.title}
            className={cn("inline-flex items-center font-medium tabular-nums text-muted-foreground", COUNT_CHIP_MATERIAL_CLASS, compact ? "h-5 px-1.5 text-[10px] leading-none" : "h-6 px-2 text-[11px] leading-none")}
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
        ),
      )}
    </div>
  );
}

export function MeterTag({ label, percent, resetLabel, note, noteTone, title, compact }: {
  label: string;
  percent?: number;
  resetLabel?: string;
  note?: string;
  noteTone?: "yellow" | "red";
  title: string;
  compact: boolean;
}) {
  const clamped = percent === undefined ? undefined : Math.max(0, Math.min(100, percent));
  const displayPercent = clamped === undefined ? undefined : Math.round(clamped);
  const fillTone = displayPercent === undefined ? undefined : noteTone ?? (displayPercent >= 90 ? "red" : displayPercent >= 70 ? "yellow" : "green");
  const textClass = displayPercent === undefined ? "" : displayPercent >= 70 ? "text-white" : "text-foreground/90";
  const showReset = Boolean(resetLabel) && !compact && !note;
  const [tipAnchor, setTipAnchor] = useState<DOMRect | null>(null);
  const tipRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip || !tipAnchor) return;
    tip.style.left = "0px";
    tip.style.top = "0px";
    tip.style.left = `${Math.max(8, Math.min(tipAnchor.left, window.innerWidth - tip.offsetWidth - 8))}px`;
    const below = tipAnchor.bottom + 4;
    const above = tipAnchor.top - 4 - tip.offsetHeight;
    tip.style.top = `${below + tip.offsetHeight > window.innerHeight - 8 && above >= 8 ? above : below}px`;
  }, [tipAnchor, title]);

  return (
    <span
      data-usage-meter-chip aria-label={title}
      onPointerEnter={(e) => setTipAnchor(e.currentTarget.getBoundingClientRect())}
      onPointerLeave={() => setTipAnchor(null)}
      className={cn("relative inline-flex shrink-0 items-center overflow-hidden font-medium", COUNT_CHIP_MATERIAL_CLASS, compact ? "h-5 w-full px-2 text-[10px] leading-none" : "h-6 gap-1.5 px-2 text-[11px] leading-none")}
    >
      {displayPercent !== undefined && fillTone && <UsageMeterFill
        percent={displayPercent}
        tone={fillTone}
      />}
      <span className={cn("relative z-[1] w-full", compact ? "flex items-center justify-between gap-2" : "inline-flex items-center gap-1.5", textClass)}>
        <span className="shrink-0">{label}</span>
        {showReset && <span className="shrink-0 text-muted-foreground">· {resetLabel}</span>}
        {clamped !== undefined && <span className="shrink-0 tabular-nums">{formatPercent(clamped)}</span>}
        {note && <span className="shrink-0 tabular-nums">· {note}</span>}
      </span>
      {tipAnchor && typeof document !== "undefined" && createPortal(
        <span
          ref={tipRef}
          role="tooltip"
          data-usage-meter-tip
          className="xmatrix-app app-hint-tooltip pointer-events-none fixed top-0 left-0 z-[var(--z-popover)] w-max max-w-[min(28rem,calc(100vw-1rem))] whitespace-normal [overflow-wrap:anywhere] rounded-md px-2 py-1 text-[11px] font-medium leading-4"
        >
          {title}
        </span>,
        document.body,
      )}
    </span>
  );
}

export function agentTraceTargetRequestKey(target: AgentTraceTarget): string {
  return [target.id || "", target.channelId || "", ...agentTraceExactInstanceIds(target).sort()].join(":");
}

export function agentTraceGroupsForTarget(
  traceReplicas: AgentTraceReplica[],
  target: AgentTraceTarget,
  channelId?: string,
): AgentTraceGroup[] {
  return traceReplicas
    .filter((r) => agentTraceScopeMatchesTarget(r.scope, target, channelId))
    .map((replica) => {
      const latest = replica.events.at(-1);
      return {
        key: `${replica.scope.channelId}:${replica.scope.agentId}:${replica.scope.instanceId}`,
        label: `${latest?.agentName || target.name}:${(latest && traceEventChannelInstanceLabel(latest)) || shortId(replica.scope.instanceId)}`,
        events: replica.events,
      };
    })
    .sort((l, r) => latestEventTimestampMs(l.events) - latestEventTimestampMs(r.events) || l.key.localeCompare(r.key));
}
