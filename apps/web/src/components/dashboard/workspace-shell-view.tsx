"use client";

import * as wvm from "#mbt/workspace_view_models";
import { presenceDisplayStatus, presenceStatusLabel } from "./workspace-shell-presence";
import dynamic from "@/web/dynamic";
import { AnimationActivityScope } from "@/components/ui/decoration-animation";
import { ErrorSlip } from "@/components/ui/error-notice";
import { SupportHandoffDialog } from "./support-handoff-dialog";
import { openSupportHandoff } from "@/lib/support-handoff";
import { ChannelTransferQueue } from "./channel-transfer-queue";
import {
  spaceRoleFor as transferSpaceRole,
  uploadDocumentAttachment,
  type DocumentAttachmentUploadOptions,
} from "./workspace-shell-recovered";

import { getDesktopBridge } from "@/lib/desktop/bridge";

import {
  memo, startTransition, useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import {
  channelEditTailSlotOpen,
  liveInsertNewConversationCancelAction,
  liveInsertWindowKeydownEligible,
} from "@xmatrix/core-mbt";
import {
  isTimelineNearBottom,
  observeTimelineContentResize,
  scrollTimelineToBottom,
  useStableCallback,
} from "./workspace-shell-helpers";
import { AgentAccessConfirmationHost } from "./agent-access";
import { BrowserReadApprovalDialog } from "./browser-read-approval-dialog";
import { CompanionDraftHeader, CompanionHeader } from "./companion-header";
import { MessageTimelineSkeleton } from "./message-timeline-skeleton";
import { useExtensionCompanion } from "./use-extension-companion";
import { channelAppPath } from "./channel-links";
import { appAddressHref, appAddressOrigin } from "@/lib/app-address";
import { currentWebBuildId } from "@/lib/web-release-meta";
import {
  announceEmbedClearPageThread, announceEmbedComposerFocused, copyHostPassage, announceEmbedComposerReady,
  announceEmbedContentHeight, announceEmbedEditingState, announceEmbedEngaged, announceEmbedMinimize,
  announceEmbedOutboxAck, announceEmbedOutboxRegister, announceEmbedPageThread, announceEmbedQuoteState,
  embedBrowserPage, isExtensionInlinePopover, openEmbedAddress, openEmbedInTab, openEmbedSidePanel,
  subscribeEmbedEarlyInput, subscribeEmbedFocusComposer, subscribeEmbedStageQuote, type EmbedStagedQuote,
} from "@/lib/extension-embed";
import { StagedQuoteSlip } from "./staged-quote-slip";
import type { AgentTraceTarget } from "./workspace-composer-dialogs";
import { InvocationInspectorProvider } from "./invocation-inspector-context";
import { channelRecentActivityMs } from "./workspace-shell-helpers-extra";
import { CrossSpaceReadCard, useChannelPendingCrossSpaceReads } from "./cross-space-read-card";
import { useQueries, useQuery } from "@tanstack/react-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { cn } from "@/lib/utils";

const MOBILE_DOCK_PAGE_CLASS =
  "app-mobile-dock-page flex min-w-0 min-h-0 w-1/4 flex-none flex-col overflow-clip [&[inert]]:pointer-events-none [&[inert]]:invisible [&[inert]]:[content-visibility:hidden] group-data-[dock-sliding=true]/dock-track:[&[inert]]:visible group-data-[dock-sliding=true]/dock-track:[&[inert]]:[content-visibility:visible]";

const FrozenDockPane = memo(
  function FrozenDockPane({ active, children }: { readonly active: boolean; readonly children: ReactNode }) {
    return <AnimationActivityScope active={active}>{children}</AnimationActivityScope>;
  },
  (prev, next) => !prev.active && !next.active && Boolean(prev.children) === Boolean(next.children),
);

import { AttachmentDropZoneProvider, useAttachmentDropSink, type AttachmentDropPoint } from "./composer-attachment-drop-zone";
import { MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";
import { extractTransferFiles } from "./composer-attachment-drop";
import { readNativeClipboardImageFiles, shouldQueryNativeClipboardImages } from "./native-clipboard-images";
import { FaceSpaceContext } from "./face";
import { realtimeCollectionAny } from "./realtime-collection";
import { RealtimeChannelsContext, RealtimeEventsContext, sameComposerChannelMetadata } from "./realtime-channels";
import { ChannelBlockStreamContext, FlowSyncContext, InstanceLiveContext } from "./use-channel-live";
import { WorkingCursorContext } from "./use-working-cursor";
import { LiveWorkControlsContext, type LiveWorkControls } from "./live-work-mark";
import {
  buildBoundEditOptions,
  buildInlineBlockCommitInput,
  buildNewConversationSendSnapshotSync,
  DocumentComposeActionsContext,
  DocumentComposeContext,
  DraftChannelHeaderBar,
  DraftFlowDetailsDrawer,
  resolveBoundTimelineItem,
  useLiveInsertCommitOwner,
  type DocumentComposeActionsContextValue,
  type DocumentComposeContextValue,
  type InlineBlockCommitInput,
} from "./document-block-controls";
import type { ComposerInvocationDraft } from "./composer-invocation-bindings";
import { channelKey, editText, patchDraft } from "./composer-draft-algebra";
import {
  LazyLiveBlockEditor as LiveBlockEditor,
  preloadLiveBlockEditor,
  type LiveBlockCompletionContext,
  type LiveBlockEditorProps,
  type LiveBlockUploadHandle,
} from "./lazy-live-block-editor";
import {
  resolveConversationSurfaceTarget,
  surfaceBoundChannel,
  surfaceTailCommitResetKey,
  surfaceTailDraftKey,
  type DraftChannelSessionState,
} from "./conversation-surface-target";
import { shouldIgnoreChannelTailKeydown } from "./live-block-dom-helpers";
import { OpeningHostPoolProvider } from "./opening-host-pool";
import { FastConversationSwitchBoundary } from "./fast-channel-switch-stage";
import { isChannelResidentInstance, parseAutoLaunchMentions, type SpaceStandbyCollaborator } from "@xmatrix/protocol";
import { automaticConversationName, browserPageMetadata, channelPresenceInstances, channelVisibilityScope, discussionHead, parseNaturalInstanceId, presenceInstanceId, spaceVisibilityScope, type ChannelAttachment, type FaceOf, type SerializedAgentInstance } from "@xmatrix/protocol";
import type { HandoffActionResult } from "./handoff-candidates";
import { PresentedChannelTailContext } from "./presented-channel-tail";
import { channelReferences, MessageReferenceCatalogProvider, type ChannelReference, type MessageReferenceCatalog } from "./message-reference-catalog";
import { createChannelReferenceResolver } from "./channel-reference-resolver";
import { listenForForegroundRefresh } from "./foreground-refresh";
import { MachineLinkProvider, type MachineLinks } from "./machine-link";
import { sameValue } from "../../lib/same-value";
import { ManageSecretsProvider } from "./secret-request-card";
import { DocumentSessionPoolProvider } from "@/components/document/document-session-context";
import { CodexVoiceProvider } from "@/components/voice/codex-voice-provider";
import type { VoiceActiveSurface } from "@/components/voice/space-voice-context";
import { machinesInSpace, spaceChannelIdSet } from "./space-scoped-tool-content";
import { channelHasWorkInHand } from "./workspace-shell-chrome";
import { useBrowserBackEntry, useSystemBackHandler } from "./use-system-back";
import { useMobileListTransition } from "./use-mobile-list-transition";
import { DockTabSlideLayer, MobileListTransitionLayer, SlidingCreateFab, SlidingMobileTabDock } from "./mobile-transition-layers";
import { resolveIosThermalPolicy, resolveMobileDockVisibility } from "./mobile-dock-policy";
import { useDockTabSlide } from "./use-dock-tab-slide";
import { closeViewSelection } from "./url-query-state";
import { ConnectionStatus } from "./connection-status";
import { DiagnosticsConsentPrompt } from "./diagnostics-consent-prompt";
import { LegacyMigrationBanner } from "./legacy-migration-banner";
import { markStartup, reportStartupTiming, STARTUP_REPORT_SETTLE_MS } from "@/lib/startup-timing";
import { reportDesktopDaemonFailure } from "@/lib/desktop-daemon-failure-report";
import { Loader2, Maximize2, X } from "lucide-react";
import {
  decideSpaceJoinRequest,
  spaceJoinRequestsQueryOptions,
} from "@/components/dashboard/space-join-requests";
import { canInviteToSpace } from "@/components/dashboard/workspace-shell-recovered";
import { channelWithOutgoing } from "./channel-outgoing-preview";
import { issueReportUrl } from "@/lib/issue-report";
import { channelSidebarError } from "@/components/dashboard/workspace-sidebar-error";
import { ConnectorActionApproval, useConnectorActionApprovals } from "./connector-action-approval";
import { ChannelApprovalsDock } from "./channel-approvals-dock";
import { humanProfileFromSpaceMember } from "@/components/dashboard/human-profile-summary";

import {
  ChannelBottomDock,
  ChannelDetails,
  ChannelHeader,
  ChannelSidebar,
  GlobalSearchBar,
  DesktopUpdateRailButton,
  DesktopUpdateRestartDialog,
  MobileChannelChatList,
  MobileChannelSummaryPlaque,
  TopWorkspaceBar,
  WorkspaceRail,
  latestChannelConnectorStateMessageId,
  replaceChannel,
  replaceWorkspace,
  registerWorkspace,
  sortProjects,
  usePendingChannelNavigation,
  CONVERSATION_QUERY,
  useChannelCatalogPaging,
  useConversationCatalogStatus,
  StartupShell,
} from "./workspace-shell-modules";
import { describeError, UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";
import { isChannelRevokedOrMissingError } from "./use-channel-catalog-paging";

const noopMessageExposed = () => undefined;
import { usePlatformAdminCapability } from "./use-platform-admin-capability";
import { spaceAgentSetupState } from "./space-agent-setup";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { agentListGroups } from "./agent-list-groups";
import { AGENT_USAGE_REFRESH_MS } from "./agent-quota-usage";
import { useNow } from "./agent-work-intent";
import { signedOutRegistrations, uninstalledRegistrations } from "./registration-health-derive";
import { machineUnresponsive } from "./machine-list-row";
import { machineGlanceReadings, machineLoadReadings, meterTone } from "./machine-load";
import { registrationListed } from "./my-agents-registrations";
import { registrationTupleId } from "./use-registration-command";
import { AGENT_PRESETS, browserPageOf, machineResourceObservation, onboardingStageOf, WEB_PROXY_ROUTES, type ChannelSnapshot } from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { SelectionClipboardFeedback } from "@/components/document/selection-clipboard-feedback";
import { ReaderLocaleContext, useOnboardingLocale } from "@/lib/onboarding-locale";
import { harnessSpaceKey } from "./harness-space-switch";
import { useInstalledHarnesses } from "./use-installed-harnesses";
import { composeFirstTaskMessage, spaceFirstTaskState } from "./space-first-task";
import {
  reviewChosenWorkspace,
  type ChosenWorkspace,
} from "./space-first-task-choose-workspace";
import { SpaceFirstTaskCard } from "./space-first-task-card";
import { resolveZeroSpaceDesktopMachine, ZeroSpaceStartScreen } from "./zero-space-start-screen";
import { OpeningStandbyBar } from "./opening-standby";
import { useRealtimeChannelValue } from "./realtime-channels";
import { DraftStandbyCollaboratorBar } from "./draft-standby-collaborator";
import { summarizeSpaceAgentRegistrations } from "./draft-standby-state";
import { usePrepareSpaceStandby, useSpaceStandbyCollaborator } from "./use-standby-collaborator";
import type { CreateAction } from "./list-create";
import {
  DESKTOP_DETAILS_DRAWER_CLASS_NAME,
  DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_ROW_CLASS_NAME,
} from "./row-frames";
import { SPACE_BILLING_SECTION } from "./space-billing";
import { SpaceAllowanceNotice, useSpaceAllowance } from "./space-allowance-notice";
import { startConversation } from "./start-conversation";
import type { WorkspaceShellModel } from "./use-workspace-shell-actions";
import { ListColumnResizeHandle, ListColumnResizeProvider } from "./list-column-resize";
import { mobileBackState, dockTabOf, isFleetView, DOCK_TAB_VIEWS, MORE_TAB_VIEWS, SPLIT_TOOL_VIEWS, viewForRouteSegment, viewLabels, currentBrowserLocation, pagesViewSelection, type AppView } from "./workspace-shell-navigation";
import { WorkspaceHistoryNav, useWorkspaceNavShortcuts, useWorkspaceNavTitleSync } from "./workspace-nav-controls";
import { MobileFlowOverviewEntry, pageLinksQuery, PageTreePanel, UnifiedOverviewEntry, usePageTree } from "@/components/pages/page-tree-panel";
import { DREAM_PAGE_ID, DREAM_TITLE, isVirtualPageId, OVERVIEW_PAGE_ID, OVERVIEW_TITLE, overviewSystemStatus, type OverviewSystemRegistrationInput } from "@/components/pages/page-overview-model";
import { DreamRulesDialog, findSpaceDreamChannel, isSpaceDreamChannel } from "@/components/pages/page-overview-dream";
import { spacePreferredLanguage } from "./workspace-shell-formatters";
import { pageApi } from "@/lib/pages/page-client";
import { shouldOpenPageInRecentChanges } from "@/components/pages/page-open-source";
import { useFleetStatus } from "./status-view";
import type { PageEditOpening } from "@/components/dashboard/page-edit-cards";
import { searchWorkspacePages } from "./workspace-message-search";
import { channelTitle } from "@/components/dashboard/channel-links";
import type { SearchFilters } from "./workspace-search-model";
import { useConversationPages } from "@/components/pages/conversation-page-cards";
import { ToolPaper } from "./tool-split";
import { ActiveToolSurfaceLoading, ActiveToolViewContext, ChannelDetailsSkeleton, ToolDetailSkeleton } from "./view-skeletons";
import { DocumentSurface } from "@/components/document/document-surface";
import type { TimelineEditBridge } from "@/components/document/document-flow-continuity";
import { LazyPagesSurface } from "@/components/document/lazy-pages-surface";
import type { QueuedPageSectionTarget } from "@/components/pages/pages-view";

import {
  getPreloadedMessageTimeline,
  preloadMessageTimeline,
} from "./preloaded-message-timeline";

// Views the first screen does not draw load when first shown, so their code is
// not downloaded and parsed before the app opens. A view panel shows its own
// layout skeleton while it loads; the trace window opens over the app once loaded.
const loadTimeline = () => preloadMessageTimeline();
const MessageTimeline = dynamic(loadTimeline, {
  loading: () => <MessageTimelineSkeleton messageCount={3} />,
  initialResolved: getPreloadedMessageTimeline,
});
if (typeof window !== "undefined" && wvm.wvmIsWorkspaceAppPath(window.location.pathname)) {
  void MessageTimeline.preload().catch(() => undefined);
}
const WelcomeRecovery = dynamic(() => import("./onboarding-message").then(m => m.WelcomeRecovery));
const FlowPlacedMemoryWindows = dynamic(() => import("./memory-live-block-window").then(m => m.FlowPlacedMemoryWindows));

// Optional destinations must not load the history renderer or the setup
// wizard just to open a regular conversation.
const FlowHistoryView = dynamic(() => import("./flow-history-view").then(m => m.FlowHistoryView), {
  loading: () => <ToolDetailSkeleton label="Loading history" />,
});
const SpaceAgentSetupCard = dynamic(() => import("./space-agent-setup-card").then(m => m.SpaceAgentSetupCard), {
  loading: () => <ToolDetailSkeleton label="Loading setup" />,
});
const ToolSurface = dynamic(() => import("./workspace-tool-surface").then((module) => module.ToolSurface), {
  ssr: false,
  loading: () => <ActiveToolSurfaceLoading />,
});
const AgentConfigPage = dynamic(() => import("./agent-config-page").then((module) => module.AgentConfigPage), {
  ssr: false,
  loading: () => <ToolPaper label="Agent"><ToolDetailSkeleton label="Loading" /></ToolPaper>,
});
const AgentInstanceDetailWindow = dynamic(() => import("./agent-trace-window").then((module) => module.AgentInstanceDetailWindow), {
  ssr: false,
  loading: () => null,
});
const ChannelDeletionDialog = dynamic(() => import("./channel-deletion-dialog").then((module) => module.ChannelDeletionDialog), {
  ssr: false,
  loading: () => null,
});
const FlowShareDialog = dynamic(() => import("./flow-share-dialog").then((module) => module.FlowShareDialog), {
  ssr: false,
  loading: () => null,
});
const WorkspaceSearchDialog = dynamic(() => import("./workspace-search").then((module) => module.WorkspaceSearchDialog), {
  ssr: false,
  loading: () => null,
});

/**
 * The dock tab that owns a view. Pages, Channels and Status own themselves;
 * every other tool view lives behind More. A phone keeps one mounted pane per
 * dock tab, chosen with this, so the panes stay orthogonal to one another
 * instead of sharing a single screen and swapping their contents.
 */

/** The search dialog's pages while the tree has not been read: one array, so the dialog keeps its memo. */
const NO_PAGES: NonNullable<ReturnType<typeof usePageTree>["data"]> = [];
const EMPTY_TIMELINE: import("./workspace-shell-message-model").TimelineItem[] = [];
const EMPTY_OWN_WEB_PAGES: { title: string; href: string }[] = [];

function resolveCoEditableBlockIdAtPoint(point: AttachmentDropPoint | undefined): string | null {
  if (!point || typeof document === "undefined") return null;
  const hit = document.elementFromPoint(point.clientX, point.clientY);
  if (!hit || hit.closest('[role="dialog"], [role="alertdialog"], [data-inline-comment-slot="true"]')) {
    return null;
  }
  const coEditable = hit.closest<HTMLElement>('[data-coeditable-block="true"]');
  if (!coEditable) return null;
  const bodyHost = coEditable.matches(`[${MESSAGE_BODY_ATTRIBUTE}]`)
    ? coEditable
    : coEditable.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`);
  return bodyHost?.getAttribute(MESSAGE_BODY_ATTRIBUTE)?.trim() || null;
}

function ChannelAttachmentDropBridge({
  sinkId,
  active,
  label,
  onDropFiles,
}: {
  sinkId: string;
  active: boolean;
  label?: string | null;
  onDropFiles: (files: File[], point: AttachmentDropPoint) => void;
}) {
  useAttachmentDropSink({
    id: sinkId,
    priority: 10,
    active,
    label,
    onCandidates: (candidates, point) => {
      const files = candidates.filter((candidate) => !candidate.isDirectory).map((candidate) => candidate.file);
      if (files.length > 0) onDropFiles(files, point);
    },
  });
  return null;
}

/** The rail can catch up after the timeline paints without scheduling
 * another render of the entire workspace on every incoming message. */
function DeferredDetails({ channel, timeline, history, fallback = null, children }: {
  channel: WorkspaceShellModel["selectedChannel"];
  timeline: WorkspaceShellModel["timeline"];
  history: WorkspaceShellModel["renderableHistory"];
  fallback?: ReactNode;
  children: (channel: NonNullable<WorkspaceShellModel["selectedChannel"]>,
    timeline: WorkspaceShellModel["timeline"], history: WorkspaceShellModel["renderableHistory"]) => ReactNode;
}) {
  const [deferred, setDeferred] = useState(() => ({ channel, timeline, history }));
  useEffect(() => {
    if (
      deferred.channel === channel
      && deferred.timeline === timeline
      && deferred.history === history
    ) {
      return;
    }
    if (!channel || !deferred.channel) {
      setDeferred({ channel, timeline, history });
      return;
    }
    let timer = 0;
    const raf = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        setDeferred({ channel, timeline, history });
      }, 0);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
    };
  }, [channel, deferred.channel, deferred.history, deferred.timeline, history, timeline]);
  const shown = channel ? (deferred.channel ?? channel) : null;
  const rows = deferred.channel ? deferred.timeline : timeline;
  const messages = deferred.channel ? deferred.history : history;
  return shown ? children(shown, rows, messages) : fallback;
}

export function WorkspaceShellView({ model }: { model: WorkspaceShellModel }) {
  const [deletingChannel, setDeletingChannel] = useState<typeof model.selectedChannel>(null);
  const [desktopUpdateConfirmOpen, setDesktopUpdateConfirmOpen] = useState(false);
  const [pageConversationDocked, setPageConversationDocked] = useState(false);
  const [isDesktopDetailsRailViewport, setIsDesktopDetailsRailViewport] = useState(false);
  const [channelHistoryOpen, setChannelHistoryOpen] = useState(false);
  const openChannelHistory = useCallback(() => setChannelHistoryOpen(true), []);
  const [channelShareAnchor, setChannelShareAnchor] = useState<HTMLElement | null>(null);
  const [dreamRulesAnchor, setDreamRulesAnchor] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setChannelHistoryOpen(false);
    setChannelShareAnchor(null);
    setDreamRulesAnchor(null);
  }, [model.selectedChannel?.id]);
  const {
    children,
    user,
    loading,
    token,
    routeInfo,
    desktopBridge,
    channelsRef,
    timelineScrollRef,
    timelineJumpRef,
    bumpMessageJumpRevision,
    messagesEndRef,
    view,
    openingJumpTarget,
    highlightedMessageId,
    channels,
    setChannels,
    outgoingMessages,
    spaces,
    projects,
    setProjects,
    events,
    agentTraceReplicas,
    agents,
    machineDaemons,
    channelReadCounts,
    channelMentionClearedAt,
    channelPinState,
    channelReadCountsBaselineReady,
    selectedChannelId,
    selectedChannelCreating,
    warmChannels,
    setSelectedChannelId,
    forgetDeletedChannel,
    selectedPageId,
    toggleChannelPinned,
    markChannelResponded,
    loadingWorkspace,
    startupBackgroundReady,
    startupCatalogKey,
    setSettledStartupCatalogKey,
    loadingHistory,
    olderLoading,
    olderLoadFailed,
    hasOlderMessages,
    stoppingAgentInstanceIds,
    reborningAgentInstanceIds,
    renamingChannelId,
    updatingChannelVisibilityId,
    error,
    setError,
    historyError,
    setHistoryError,
    agentsError,
    spacesError,
    setSpacesError,
    spaceCreateError,
    setSpaceCreateError,
    mobileChannelDetailsOpen,
    desktopContext,
    desktopDaemonStatus,
    desktopUpdateStatus,
    agentPresetDiscoveries,
    loadingAgentPresetDiscoveries,
    localActionBusy,
    localActionError,
    agentTraceTarget,
    agentTraceHistoryPanelState,
    agentConfigDialog,
    setAgentConfigDialog,
    agentConfigForm,
    setAgentConfigForm,
    savingAgentConfig,
    composingConversation,
    setComposingConversation,
    workspaceSearchOpen,
    workspaceSearchHere,
    setWorkspaceSearchOpen,
    isMobileViewport,
    mobileListTransitionRef,
    renamingSpaceId,
    desktopSidebarWidth,
    resizingDesktopSidebar,
    startDesktopSidebarResize,
    handleDesktopSidebarResizeKey,
    handleTimelineMessageExposed,
    routeChannelId,
    openWorkspaceSearch,
    selectedChannel,
    selectedChannelProvisional,
    openProvisionalChannel,
    revokeProvisionalChannel,
    historyRenderAuthorized,
    openingFrameVersion,
    historyBook,
    renderableHistory,
    currentSpaceId,
    currentSpace,
    spacesLoaded,
    creatingSpace,
    startBlankSpace,
    humanMemberId,
    canUseSelectedChannel,
    logoutAndClearDeviceData,
    messageSearch,
    searchRerank,
    handleTimelineScrollPositionChange,
    handleTimelineScrollGesture,
    handleTimelineNearTop,
    handleTimelineLoadOlder,
    handleConsumePrefetchedOlder,
    handleTimelineReact,
    handleTimelineEdit,
    handleTimelineRecall,
    handleTimelineDismissProblem,
    handleTimelineUnsentAction,
    handleTimelineJumpToMessage,
    handleTimelineOpenThread,
    handleTimelineRebornSender,
    handleTimelineQuestionnaireAnswer,
    handleTimelineOpenInternalAppLink,
    timeline,
    selectedThreadRootContext,
    openAgentTrace,
    openHumanProfile,
    closeAgentTrace,
    agentTraceHistoryTargetKey,
    loadOlderAgentTrace,
    localMentionContext,
    machines,
    refreshAgentPresetDiscoveries,
    installDesktopUpdate,
    startDesktopDaemon,
    openLocalAgentDiscovery,
    changeAppView,
    openHarnessProfile,
    openAppsForSpace,
    backToMore,
    selectSpace,
    openMobileChannelDetails,
    closeMobileChannelDetails,
    backToChannelList,
    navigateToChannel,
    copyChannelLink,
    startPageConversation,
    sendInConversation,
    openPage,
    closePage,
    openPageConversation,
    closePageConversation,
    renameSpace,
    openNewConversation,
    createNewConversation,
    activateCreatedConversation,
    sendNewConversationMessage,
    updateChannelVisibility,
    stopAgentInstance,
    interruptAgentInstance,
    rebornAgentInstance,
    handoffAgentInstance,
    renameChannel,
    saveAgentConfig,
    sendChannelMessage,
    desktopFrameClass,
    cachedCatalogChannels,
    composerDraftAtom,
  } = model;
  const workingCursorContextValue = useMemo(
    () => ({
      store: model.channelLive.presence,
      drafts: model.channelLive.drafts,
      reportHumanPresence: model.channelLive.reportHumanPresence,
      sendLiveBlockDraft: model.channelLive.sendLiveBlockDraft,
    }),
    [model.channelLive],
  );
  const openAgentTraceStable = useStableCallback((target: AgentTraceTarget) => {
    openAgentTrace(target);
  });
  const closeAgentTraceStable = useStableCallback(() => {
    closeAgentTrace();
  });
  // A downloaded update restarts the app, so it is confirmed first; an
  // "available" one from older shells only starts a download.
  const requestDesktopUpdateInstall = () => {
    if (desktopUpdateStatus?.state === "downloaded") setDesktopUpdateConfirmOpen(true);
    else void installDesktopUpdate();
  };

  // One Space today; the seam is plural so a second Space is another entry
  // here rather than another shell.
  const loadedSpaceIds = useMemo(
    () => (currentSpaceId ? [currentSpaceId] : []),
    [currentSpaceId],
  );
  const channelCatalogPaging = useChannelCatalogPaging({
    token,
    backgroundReady: startupBackgroundReady,
    spaceIds: loadedSpaceIds,
    routeSpaceId: currentSpaceId,
    routeChannelId,
    routeChannelKey: routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey,
    channels,
    setChannels,
    liveChannel: model.realtimeChannels.get,
    promoteCatalog: model.realtimeChannels.promote,
    viewerReads: model.viewerReadsOf,
    setSelectedChannelId,
    onRouteChannelMissing: revokeProvisionalChannel,
    onSpaceCatalogDenied: model.purgeRevokedSpace,
    onSpaceCatalogSettled: model.reconcileSettledSpaceCatalog,
  });
  const currentSpaceCatalog = channelCatalogPaging.forSpace(currentSpaceId);
  const startupRootPage = useConversationCatalogStatus(currentSpaceCatalog);
  useEffect(() => {
    // Explicit list loads remain foreground work while catalog counts, branch
    // speculation and other domains wait. Empty/error results must also release.
    if (currentSpaceId && (startupRootPage.loaded || startupRootPage.error)) {
      setSettledStartupCatalogKey(startupCatalogKey);
    }
  }, [currentSpaceId, startupCatalogKey, startupRootPage.loaded, startupRootPage.error,
    setSettledStartupCatalogKey]);

  // A cached row is a navigation intent only. Race the first catalog page
  // with an authenticated lookup of the requested Channel. Both populate
  // the same live list, so a late result never navigates a second time.
  const navigatePendingChannel = useStableCallback((
    channelId: string,
    messageId?: string,
    options?: { readonly sequence?: number; readonly includeUrlHash?: boolean },
  ) => navigateToChannel(channelId, messageId, options?.sequence, undefined, options));
  const { requestChannelNavigation, pendingChannelNavigationId } =
    usePendingChannelNavigation(channels, channelsRef, navigatePendingChannel);
  const resolveCachedRow = useStableCallback((id: string) => {
    if (!currentSpaceId || currentSpaceCatalog.spaceId !== currentSpaceId) return;
    if (channelsRef.current.some((row) => row.id === id)) return;
    if (!cachedCatalogChannels.some((row) => row.id === id && row.spaceId === currentSpaceId)) return;
    const spaceId = currentSpaceId;
    void currentSpaceCatalog.resolve([id]).then((result) => {
      if (
        !result.channels.some((row) => row.id === id)
        && !channelsRef.current.some((row) => row.id === id)
        && !model.realtimeChannels.get(id)
      ) {
        revokeProvisionalChannel(id, spaceId);
      }
    }).catch((err: unknown) => {
      if (isChannelRevokedOrMissingError(err)) revokeProvisionalChannel(id, spaceId);
    });
  });
  // Retry when the authenticated Space becomes available. Replacing the
  // list or its reader is not a new request to open a missing Channel.
  useEffect(() => {
    if (pendingChannelNavigationId && currentSpaceCatalog.spaceId) resolveCachedRow(pendingChannelNavigationId);
  }, [currentSpaceCatalog.spaceId, pendingChannelNavigationId, resolveCachedRow]);

  const spaceRole = currentSpace && user ? transferSpaceRole(currentSpace, user.id) : undefined;
  const canCreateChannel = Boolean(user && currentSpace);
  const canMovePages = wvm.wvmPlanChannelPermissions({
    spaceRole, channelCreatedBy: undefined, currentUserId: user?.id ?? "", hasCurrentSpace: Boolean(currentSpace),
    hasSelectedChannel: Boolean(selectedChannel), canUseSelectedChannel, isMobileViewport,
    placement: "main", hasToken: Boolean(token), isSpaceDreamChannel: false,
  }).canMovePages;
  const catalogLoadVm = wvm.wvmDeriveCatalogLoadState(
    Boolean(token), Boolean(currentSpaceId), loadingWorkspace, startupRootPage.loaded, Boolean(startupRootPage.error),
  );
  const channelsLoaded = catalogLoadVm.channelsLoaded;
  const catalogPending = catalogLoadVm.catalogPending;
  const registrationCatalog = useAgentRegistrationCatalog(currentSpaceId ?? "", token ?? "",
    Boolean(token && currentSpaceId));
  const spaceAgents = useMemo(
    () => (registrationCatalog.data?.registrations ?? []).filter(registrationListed)
      .map((registration) => ({ id: registrationTupleId(registration.key), name: registration.displayName,
        spaceId: registration.key.spaceId })),
    [registrationCatalog.data],
  );
  const installedFleet = useInstalledHarnesses(currentSpaceId, token, user?.id, channelsLoaded && !selectedChannel);
  const [bringingLocal, setBringingLocal] = useState(false);
  const bringingLocalLock = useRef(false);
  function enableLocalHarness(presetId: string) {
    if (bringingLocalLock.current || !currentSpaceId || !user || !desktopContext?.machineId) return Promise.resolve();
    const preset = AGENT_PRESETS.find((candidate) => candidate.id === presetId);
    if (!preset) return Promise.resolve();
    bringingLocalLock.current = true;
    setBringingLocal(true);
    const key = harnessSpaceKey(currentSpaceId, user.id, desktopContext.machineId, presetId);
    return installedFleet.set(key, preset, true)
      .finally(() => {
        bringingLocalLock.current = false;
        setBringingLocal(false);
      });
  }
  const spaceAgentsUnreachable = registrationCatalog.isError;
  const harnessFlags = wvm.wvmDeriveHarnessSetupFlags(
    Boolean(token), loadingWorkspace, registrationCatalog.isSuccess, installedFleet.enablingAll,
    bringingLocal, Boolean(installedFleet.error), installedFleet.candidates.length,
  );
  const keepHarnessSetup = harnessFlags.keepHarnessSetup;
  const agentsLoaded = harnessFlags.agentsLoaded;
  // A Space's agents are its registrations, so a Space with none cannot do
  // anything yet - that is the screen a new account lands on, and the same one
  // every newly created Space starts from. It replaces the bare "No conversations yet"
  // empty state with what this machine already has.
  const spaceAgentSetup = useMemo(
    () => spaceAgentSetupState({
      channelsLoaded,
      agentsLoaded,
      spaceAgentsUnreachable,
      spaceAgentCount: keepHarnessSetup ? 0 : (registrationCatalog.data?.registrations ?? []).filter((registration) => registration.state === "enabled").length,
      desktopAvailable: Boolean(desktopBridge),
      discoveryAvailable: Boolean(desktopBridge?.discoverAgentPresets),
      loadingDiscoveries: loadingAgentPresetDiscoveries,
      daemonStatus: desktopDaemonStatus,
      discoveries: agentPresetDiscoveries,
    }),
    [
      agentPresetDiscoveries,
      registrationCatalog.data,
      keepHarnessSetup,
      desktopBridge,
      desktopDaemonStatus,
      loadingAgentPresetDiscoveries,
      channelsLoaded,
      agentsLoaded,
      spaceAgentsUnreachable,
    ]
  );
  const spaceChannelCount = useMemo(() => {
    if (!currentSpaceId) return channels.length > 0 ? 1 : 0;
    if (startupRootPage.hasRows) return 1;
    for (const channel of channels) if (channel.spaceId === currentSpaceId) return 1;
    return 0;
  }, [channels, currentSpaceId, startupRootPage.hasRows]);
  // Once an agent is bound the shell would fall back to "No conversations yet",
  // which can only point at New conversation. Sending the first task is what
  // creates the first one.
  const spaceFirstTask = useMemo(
    () => spaceFirstTaskState({
      channelsLoaded,
      agentsLoaded,
      spaceAgents,
      spaceChannelCount,
      spaceId: currentSpaceId,
      folderPickerAvailable: Boolean(desktopBridge?.chooseWorkspaceDirectory),
    }),
    [spaceAgents, spaceChannelCount, currentSpaceId, desktopBridge, channelsLoaded, agentsLoaded]
  );
  /* A new person's personal Space opens with the conversation in which
     xMatrix tells them how to bring their agents in (index-routes-welcome.ts).
     The Hub decides whether this Space gets one; while it answers, the empty
     Space shows nothing rather than a screen about to be replaced. */
  const welcomeSpaceId = token && channelsLoaded && agentsLoaded && spaceChannelCount === 0 ? currentSpaceId : null;
  const welcomeLocale = useOnboardingLocale(currentSpaceId, token, user?.id);
  const welcomeQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "" }, "space-welcome", [currentSpaceId ?? ""]),
    enabled: Boolean(welcomeSpaceId && token),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    queryFn: async () => {
      try {
        const { channelId } = await xmatrixApiRequest<{ channelId: string | null }>({
          url: WEB_PROXY_ROUTES.space_welcome(welcomeSpaceId!), token: token!, method: "POST", body: { locale: welcomeLocale },
        });
        if (!channelId) return null;
        void currentSpaceCatalog.load(CONVERSATION_QUERY, { force: true });
        // A phone lists it; a wider screen opens it. The desktop app keeps its
        // own first screen, which finds this computer's agents and can start
        // the background service, and opens the conversation once one is in.
        if (!isMobileViewport && !desktopBridge?.discoverAgentPresets) requestChannelNavigation(channelId);
        return channelId;
      } catch (error: unknown) {
        console.warn("[xmatrix] welcome conversation unavailable", error);
        return null;
      }
    },
  });
  const onboardingVm = wvm.wvmPlanSpaceOnboardingVisibility({
    hasToken: Boolean(token), hasCurrentSpaceId: Boolean(currentSpaceId), loadingWorkspace,
    startupRootLoaded: startupRootPage.loaded, hasStartupRootError: Boolean(startupRootPage.error),
    registrationSuccess: registrationCatalog.isSuccess, installedEnablingAll: installedFleet.enablingAll,
    bringingLocal, hasInstalledError: Boolean(installedFleet.error), installedCandidateCount: installedFleet.candidates.length,
    installedReady: installedFleet.ready, view, hasSelectedChannel: Boolean(selectedChannel),
    hasRouteChannelId: Boolean(routeChannelId),
    hasRouteKeyOrSelectedId: Boolean(routeInfo.channelKey || routeInfo.legacyChannelId || selectedChannelId),
    spaceAgentSetupKind: spaceAgentSetup.kind, spaceFirstTaskKind: spaceFirstTask.kind, spaceChannelCount,
    welcomeQueryPending: welcomeQuery.isPending, isMobileViewport, spacesLoaded, spaceCount: spaces.length, composingConversation,
  });
  const welcomeChannelId = welcomeQuery.data ?? undefined;
  const desktopWelcomeOpened = useRef<string | null>(null);
  useEffect(() => {
    if (!welcomeChannelId || !desktopBridge?.discoverAgentPresets || spaceAgents.length === 0) return;
    if (selectedChannel || desktopWelcomeOpened.current === welcomeChannelId) return;
    desktopWelcomeOpened.current = welcomeChannelId;
    requestChannelNavigation(welcomeChannelId);
  }, [welcomeChannelId, desktopBridge, spaceAgents.length, selectedChannel, requestChannelNavigation]);
  // The catalog resolves a deep link one commit before selection catches
  // up. Showing onboarding in that gap unmounts the conversation timeline.
  const resolvingConversation = onboardingVm.resolvingConversation;
  const showSpaceAgentSetup = onboardingVm.showSpaceAgentSetup;
  const showSpaceFirstTask = onboardingVm.showSpaceFirstTask;
  const { ready: linkedConversationPages, pending: pendingConversationPages, linkedPageIds: conversationLinkedPageIds } = useConversationPages({
    spaceId: selectedChannel?.spaceId ?? "", conversationId: selectedChannel?.id ?? "",
    channel: selectedChannel, spaceMetadata: currentSpace?.metadata, timeline,
    token: !model.awaitingOpeningMemory && canUseSelectedChannel && selectedChannel && !composingConversation ? (token ?? null) : null,
  });
  const linkedMemoryPageIds = useMemo(
    () => (!isMobileViewport && view === "messages" && conversationLinkedPageIds.length > 0
      ? new Set(conversationLinkedPageIds)
      : undefined),
    [conversationLinkedPageIds, isMobileViewport, view],
  );
  const selectedPageLinksQuery = useQuery({
    ...pageLinksQuery(user?.id ?? null, currentSpaceId ?? "", selectedPageId ?? "", token ?? ""),
    enabled: Boolean(
      !isMobileViewport
      && view === "pages"
      && user?.id
      && currentSpaceId
      && token
      && selectedPageId
      && !isVirtualPageId(selectedPageId),
    ),
  });
  const linkedFlowChannelIds = useMemo(() => {
    const links = selectedPageLinksQuery.data?.links;
    if (!links || links.length === 0) return undefined;
    return new Set(links.map((link) => link.conversationId));
  }, [selectedPageLinksQuery.data]);
  const hasMobileConversationHead = Boolean(selectedChannel?.summary?.trim());
  const [firstTaskBusy, setFirstTaskBusy] = useState(false);
  const [firstTaskError, setFirstTaskError] = useState<string | null>(null);
  const [firstTaskWorkspace, setFirstTaskWorkspace] = useState<ChosenWorkspace | null>(null);

  function chooseFirstTaskWorkspace() {
    if (!token || !desktopBridge?.chooseWorkspaceDirectory) return Promise.resolve();
    setFirstTaskBusy(true);
    setFirstTaskError(null);
    return desktopBridge.chooseWorkspaceDirectory()
      .then(async (chosen) => {
        const outcome = reviewChosenWorkspace(chosen);
        if (outcome.kind === "cancelled") return;
        if (outcome.kind === "rejected") {
          setFirstTaskError(outcome.reason);
          return;
        }
        // Registering is what authorises the daemon to launch there at all.
        const registered = await registerWorkspace(token, outcome.workspace);
        setProjects((current) => sortProjects(replaceWorkspace(current, registered)));
        setFirstTaskWorkspace(outcome.workspace);
      })
      .catch((err: unknown) => {
        setFirstTaskError(userErrorMessage(err, "Couldn't use that folder"));
      })
      .finally(() => {
        setFirstTaskBusy(false);
      });
  }

  function startFirstTask(message: string) {
    if (!token || !user || !currentSpaceId) return Promise.resolve();
    if (spaceFirstTask.kind !== "needs-workspace" || !firstTaskWorkspace) return Promise.resolve();
    const composed = composeFirstTaskMessage({
      workspacePath: firstTaskWorkspace.canonicalCwd,
      message,
    });
    if (!composed.ok) {
      setFirstTaskError(composed.reason);
      return Promise.resolve();
    }
    setFirstTaskBusy(true);
    setFirstTaskError(null);
    return startConversation({
      token,
      spaceId: currentSpaceId,
      memberName: user.name || user.email || "Human",
      body: composed.body,
    })
      .then((channel) => {
        setChannels((current) => replaceChannel(current, channel));
        navigateToChannel(channel.id);
      })
      .catch((err: unknown) => {
        setFirstTaskError(userErrorMessage(err, "Couldn't start the conversation"));
      })
      .finally(() => {
        setFirstTaskBusy(false);
      });
  }
  // Operator surface is offered only to the Hub allowlist; the admin route
  // re-checks the same allowlist on every read.
  const platformAdmin = usePlatformAdminCapability(token);
  const isIOSNativeShell = desktopBridge?.client === "ios" || desktopBridge?.platform === "ios";
  // Every phone keeps its dock roots mounted, so tapping a tab slides between
  // pages that are already painted. The phone app had this and mobile web did
  // not, which made the two clients behave differently on the same screen size;
  // the app is the reference, so the browser follows it.
  const mobileDockPager = isMobileViewport
    || isIOSNativeShell
    || desktopBridge?.client === "android"
    || desktopBridge?.platform === "android";
  // A phone keeps one mounted pane per dock tab, so switching tabs is
  // orthogonal and zero-latency: once startup background work is ready, all
  // four dock tabs mount in parallel in a transition (inactive panes stay
  // frozen under content-visibility:hidden, and PageTreePanel gates document
  // prefetch on paneActive). If the user taps a tab even before startup
  // settles, `slideTo` still slides unconditionally at 0ms and mounts it
  // asynchronously while sliding.
  const [mountedDockTabs, setMountedDockTabs] = useState<AppView[]>(() => [dockTabOf(view)]);
  useEffect(() => {
    const tab = dockTabOf(view);
    setMountedDockTabs((current) => current.includes(tab) ? current : [...current, tab]);
  }, [view]);
  useEffect(() => {
    if (!mobileDockPager || !startupBackgroundReady) return;
    startTransition(() => {
      setMountedDockTabs((current) =>
        DOCK_TAB_VIEWS.every((tab) => current.includes(tab)) ? current : [...DOCK_TAB_VIEWS],
      );
    });
  }, [mobileDockPager, startupBackgroundReady]);
  const dockTabMounted = (tab: AppView) => tab === dockTabOf(view) || mountedDockTabs.includes(tab);
  const mobileDockView: AppView = isMobileViewport && view === "pages" && selectedPageId === OVERVIEW_PAGE_ID
    ? "messages"
    : dockTabOf(view);
  const mobileDockSlot = DOCK_TAB_VIEWS.indexOf(mobileDockView);
  const isMobileDockView = view === "messages" || view === "more";
  // A conversation, a new one, or a pushed Memory/Overview page are pushed
  // screens over the dock track so Back restores the already-mounted dock tabs
  // without remounting all visited tabs or losing scroll positions.
  const mobilePagePushed = Boolean(mobileDockPager && view === "pages" && selectedPageId);
  const mobileDockCoveredBeforePages =
    (view === "messages" && (Boolean(selectedChannel) || composingConversation))
    || mobilePagePushed;
  // Keep topbar transparency and zeroed mobile topbar offset while the search
  // shelf plays its closing glide, restoring them in the exact commit it unmounts.
  const [searchSurfaceMounted, setSearchSurfaceMounted] = useState(false);
  if (workspaceSearchOpen && !searchSurfaceMounted) setSearchSurfaceMounted(true);
  const searchSurfaceActive = workspaceSearchOpen || searchSurfaceMounted;
  const handleSearchExited = useCallback(() => setSearchSurfaceMounted(false), []);
  // A phone's page is a pushed screen like a conversation: its back bar
  // replaces the dock, and its details are one more screen.
  const phonePageOpen = isMobileViewport && view === "pages" && Boolean(selectedPageId);
  // On a phone, a conversation opened from a page is a screen pushed over it; the page stays where it was.
  const phonePageConversation = phonePageOpen && Boolean(selectedChannel);
  // A page opened from the Overview goes back to the Overview: on a phone, where Back is the screen's parent.
  const [pageFromOverview, setPageFromOverview] = useState<string | null>(null);
  useEffect(() => {
    if (pageFromOverview && selectedPageId !== pageFromOverview) setPageFromOverview(null);
  }, [pageFromOverview, selectedPageId]);
  const leavePage = useStableCallback(() => {
    const action = wvm.wvmPlanLeavePageAction(
      selectedPageId ?? undefined,
      pageFromOverview ?? undefined,
      isMobileViewport,
      OVERVIEW_PAGE_ID,
    );
    if (action === "open_overview_replace") {
      openPage(OVERVIEW_PAGE_ID, { replace: true });
    } else if (action === "close_page_to_flow") {
      closePage({ toFlow: true });
    } else {
      closePage();
    }
  });
  // Between a conversation/page and its list only the surfaces move; the bar,
  // its sign and the controls at the bottom stay (use-mobile-list-transition).
  const shellRootRef = useRef<HTMLDivElement | null>(null);
  const listTransitionChannel = view === "messages" && !composingConversation;
  const listTransitionPage = view === "pages" && !phonePageConversation && !pageFromOverview;
  const listTransitionFree = isMobileViewport && mobileDockPager && (listTransitionChannel || listTransitionPage) &&
    !mobileChannelDetailsOpen && !agentConfigDialog && !searchSurfaceActive;
  const listTransition = useMobileListTransition({
    conversationOverList: listTransitionFree && (listTransitionChannel ? Boolean(selectedChannel) : Boolean(selectedPageId)),
    listShowing: listTransitionFree && (listTransitionChannel ? !selectedChannel : !selectedPageId),
    rootRef: shellRootRef,
    driverRef: mobileListTransitionRef,
    onBack: () => {
      if (view === "pages") leavePage();
      else backToChannelList();
    },
  });
  // Switching dock tabs slides the page track while keeping the top wood plank fixed in place.
  const dockTabTapped = useRef(false);
  const dockTabSlide = useDockTabSlide({
    tabTapped: dockTabTapped,
    slot: mobileDockSlot,
    view,
    tabRootShowing: isMobileViewport && mobileDockPager && !mobileDockCoveredBeforePages && !(view === "pages" && selectedPageId) &&
      !agentConfigDialog && !searchSurfaceActive && DOCK_TAB_VIEWS.includes(view),
    rootRef: shellRootRef,
  });
  // Every dock root tap slides immediately on the compositor in lockstep with
  // the bottom dock (use-dock-tab-slide); an unmounted target tab mounts and
  // loads asynchronously in a transition while the slide is already in flight.
  const mountDockTabAsync = useStableCallback((tab: AppView) => {
    startTransition(() => {
      setMountedDockTabs((current) => current.includes(tab) ? current : [...current, tab]);
    });
  });
  const changeDockTab = useStableCallback((next: AppView) => {
    if (workspaceSearchOpen) setWorkspaceSearchOpen(false);
    if (mobileChannelDetailsOpen) closeMobileChannelDetails();
    if (agentConfigDialog) setAgentConfigDialog(null);
    const nextSlot = DOCK_TAB_VIEWS.indexOf(dockTabOf(next));
    const plan = wvm.wvmPlanChangeDockTab({
      nextView: next,
      currentView: view,
      selectedPageId: selectedPageId ?? undefined,
      overviewPageId: OVERVIEW_PAGE_ID,
      composingConversation,
      hasSelectedChannelId: Boolean(selectedChannelId),
      canCreateChannel,
      nextSlot,
      currentSlot: mobileDockSlot,
    });
    if (plan.action === "close_page_to_flow") {
      closePage({ toFlow: true });
      return;
    }
    if (plan.action === "close_composing") {
      setComposingConversation(false);
      return;
    }
    if (plan.action === "back_to_channel_list") {
      backToChannelList();
      return;
    }
    if (plan.action === "change_view_pages") {
      changeAppView("pages");
      return;
    }
    if (plan.action === "close_page") {
      setPageFromOverview(null);
      closePage();
      return;
    }
    if (plan.clearComposing) setComposingConversation(false);
    if (plan.clearPageFromOverview && pageFromOverview) setPageFromOverview(null);
    // Slide unconditionally at 0ms; if the target pane is not mounted yet, mount it asynchronously during the slide.
    if (dockTabSlide.slideTo(nextSlot, () => changeAppViewRef.current(next), {
      create: plan.createAvailable,
      onStart: () => mountDockTabAsync(dockTabOf(next)),
    })) return;
    dockTabTapped.current = plan.slotChanged;
    changeAppView(next);
  });
  // What the shell holds live about a conversation linked to a page (pages-live-document.md §4.4).
  // A message on its way is its last one already, so a page's card for it shows the comment as it is sent.
  const pageConversation = useCallback((conversationId: string) => {
    const channel = channels.find((item) => item.id === conversationId);
    return channel ? channelWithOutgoing(channel, outgoingMessages, user) : null;
  }, [channels, outgoingMessages, user]);
  // A page's conversation the loaded catalog has not got is resolved while the reader rests on it, so opening
  // it beside the page does not wait on that read; once asked, it is not asked again on this page view.
  const pageConversationLookup = useRef({ pageConversation, paging: channelCatalogPaging, spaceId: currentSpaceId });
  pageConversationLookup.current = { pageConversation, paging: channelCatalogPaging, spaceId: currentSpaceId };
  const askedPageConversations = useRef(new Set<string>());
  const readPageConversation = useCallback(async (conversationId: string) => {
    const { pageConversation: known, paging, spaceId } = pageConversationLookup.current;
    if (!spaceId) return null;
    const channel = known(conversationId);
    if (channel) return channel;
    const resolved = await paging.forSpace(spaceId).resolve([conversationId]);
    return resolved.channels.find((item) => item.id === conversationId) ?? null;
  }, []);
  const resolvePageConversation = useCallback((conversationId: string) => {
    const { pageConversation: known, spaceId } = pageConversationLookup.current;
    if (!spaceId || known(conversationId) || askedPageConversations.current.has(conversationId)) return;
    askedPageConversations.current.add(conversationId);
    void readPageConversation(conversationId)
      .catch(() => askedPageConversations.current.delete(conversationId));
  }, [readPageConversation]);
  const pageTree = usePageTree(currentSpaceId, token ?? "", {
    live: view === "pages",
    enabled: view === "pages" || startupBackgroundReady,
  });
  // The Space's conversations, for what waits on the reader in the Overview.
  const spaceChannels = useMemo(() => channels.filter((channel) => channel.spaceId === currentSpaceId), [channels, currentSpaceId]);
  const [dreamOpening, setDreamOpening] = useState(false);
  const [dreamTriggering, setDreamTriggering] = useState(false);
  const [dreamActionError, setDreamActionError] = useState<string | null>(null);
  useEffect(() => {
    setDreamActionError(null);
  }, [currentSpaceId, selectedChannelId]);
  const openSpaceDreamFlow = useStableCallback(async () => {
    if (!currentSpaceId || !token || dreamOpening) return;
    setDreamActionError(null);
    const existing = findSpaceDreamChannel(spaceChannels, currentSpaceId);
    if (existing) {
      navigateToChannel(existing.id);
      return;
    }
    setDreamOpening(true);
    try {
      const read = await pageApi.dream(currentSpaceId, token);
      if (read.channelExists && read.channelId) {
        void readPageConversation(read.channelId);
        requestChannelNavigation(read.channelId);
        return;
      }
      const started = await pageApi.runDream(currentSpaceId, token);
      if (started.channelId) {
        void readPageConversation(started.channelId);
        requestChannelNavigation(started.channelId);
      }
    } catch (error) {
      setDreamActionError(userErrorMessage(error, "That didn't work"));
    } finally {
      setDreamOpening(false);
    }
  });
  const triggerSpaceDreamFlow = useStableCallback(async () => {
    if (!currentSpaceId || !token || dreamTriggering) return;
    setDreamActionError(null);
    setDreamTriggering(true);
    try {
      const next = await pageApi.runDream(currentSpaceId, token);
      if (next.channelId && selectedChannelId !== next.channelId) {
        void readPageConversation(next.channelId);
        requestChannelNavigation(next.channelId);
      }
    } catch (error) {
      setDreamActionError(userErrorMessage(error, "That didn't work"));
    } finally {
      setDreamTriggering(false);
    }
  });
  const voicePages = useMemo(
    () => (pageTree.data ?? []).map((p) => ({
      pageId: p.pageId,
      parentPageId: p.parentPageId,
      title: p.title,
      position: p.position,
      accessMode: p.accessMode,
    })),
    [pageTree.data],
  );
  const voiceChannels = useMemo(
    () => spaceChannels.map((ch) => ({
      id: ch.id,
      name: channelTitle(ch),
      topic: ch.topic ?? null,
      summary: ch.summary ?? null,
      mode: ch.mode,
    })),
    [spaceChannels],
  );
  const voiceActiveSurface = useMemo<VoiceActiveSurface>(() => {
    const pageSummary = selectedPageId ? pageTree.data?.find((p) => p.pageId === selectedPageId) : undefined;
    const planned = wvm.wvmPlanVoiceActiveSurface({
      view,
      selectedPageId: selectedPageId ?? undefined,
      isSelectedPageVirtual: Boolean(selectedPageId && isVirtualPageId(selectedPageId)),
      selectedPageTitle: pageSummary?.title,
      selectedPageAccessMode: pageSummary?.accessMode,
      hasSelectedChannel: Boolean(selectedChannel),
      selectedChannelId: selectedChannel?.id,
      selectedChannelTitle: selectedChannel ? channelTitle(selectedChannel) : undefined,
      selectedChannelMode: selectedChannel?.mode,
      currentSpaceId: currentSpaceId ?? undefined,
      currentSpaceName: currentSpace?.name,
    });
    return {
      kind: planned.kind as VoiceActiveSurface["kind"],
      id: planned.id,
      title: planned.title,
      ...(planned.kind !== "space" ? { isRestricted: planned.isRestricted } : {}),
    } as VoiceActiveSurface;
  }, [currentSpace?.name, currentSpaceId, pageTree.data, selectedChannel, selectedPageId, view]);
  const searchPages = useMemo(() => {
    if (!token || !currentSpaceId) return undefined;
    return (query: string) => searchWorkspacePages({ token, spaceId: currentSpaceId, query });
  }, [currentSpaceId, token]);
  // ⌘F searches where the reader is: inside a conversation, only that conversation.
  const searchHereFilters = useMemo<SearchFilters>(() => workspaceSearchHere && view === "messages" && selectedChannel
    ? { channel: { id: selectedChannel.id, label: channelTitle(selectedChannel) } }
    : {}, [selectedChannel, view, workspaceSearchHere]);
  // A `page:<id>#<section>` chip or edit card hands its target directly to a mounted PagesView,
  // or queues it once for the upcoming mount without leaving replayable state behind.
  const pageSectionBridgeRef = useRef<{
    receiver: { pageId: string | null; deliver: (target: QueuedPageSectionTarget) => void } | null;
    pending: QueuedPageSectionTarget | null;
    seq: number;
  }>({ receiver: null, pending: null, seq: 0 });
  const peekPageSectionTarget = useCallback(() => pageSectionBridgeRef.current.pending, []);
  const registerPageSectionTarget = useCallback((pageId: string | null, deliver: (target: QueuedPageSectionTarget) => void) => {
    const bridge = pageSectionBridgeRef.current;
    bridge.receiver = { pageId, deliver };
    if (bridge.pending) {
      const queued = bridge.pending;
      bridge.pending = null;
      if (queued.pageId === pageId) deliver(queued);
    }
    return () => { if (bridge.receiver?.deliver === deliver) bridge.receiver = null; };
  }, []);
  const openPageAt = useStableCallback((pageId: string, blockId?: string | null, opening?: PageEditOpening) => {
    const bridge = pageSectionBridgeRef.current;
    const hasFocus = wvm.wvmHasPageSectionFocus(
      blockId ?? undefined,
      Boolean(opening?.from),
      opening?.focusTexts?.length ?? 0,
      Boolean(opening?.initialMode),
    );
    if (!hasFocus) {
      bridge.pending = null;
      openPage(pageId);
      return;
    }
    bridge.seq += 1;
    const target: QueuedPageSectionTarget = {
      pageId,
      blockId: blockId ?? "",
      ...(opening ? { opening } : {}),
      seq: bridge.seq,
    };
    const receiver = bridge.receiver?.pageId === pageId ? bridge.receiver : null;
    bridge.pending = receiver ? null : target;
    openPage(pageId);
    receiver?.deliver(target);
  });
  const [treeReveal, setTreeReveal] = useState<{ spaceId: string | null; pageId: string } | null>(null);
  const showInTree = useStableCallback((pageId: string) => {
    setTreeReveal({ spaceId: currentSpaceId, pageId });
    if (isMobileViewport) closePage();
  });
  useEffect(() => {
    if (treeReveal && (view !== "pages" || treeReveal.spaceId !== currentSpaceId
      || (selectedPageId && selectedPageId !== treeReveal.pageId))) setTreeReveal(null);
  }, [currentSpaceId, selectedPageId, treeReveal, view]);
  const openPageFromMemoryList = useStableCallback(
    (pageId: string, options?: { readonly fromRecent?: boolean; readonly headRevision?: number }) => {
      if (isVirtualPageId(pageId)) {
        openPage(pageId);
        return;
      }
      if (shouldOpenPageInRecentChanges(options?.fromRecent ? "recent" : "tree", options?.headRevision)) {
        openPageAt(pageId, null, { initialMode: "changes" });
        return;
      }
      openPage(pageId);
    },
  );
  // `#` completion and `channel:<id>` chips read the channels this reader can see.
  const [channelRefResolutionVersion, bumpChannelRefResolution] = useReducer((version: number) => version + 1, 0);
  const channelRefPagingRef = useRef(channelCatalogPaging);
  channelRefPagingRef.current = channelCatalogPaging;
  const channelRefReadySpaceId = currentSpaceId && channelCatalogPaging.forSpace(currentSpaceId).spaceId === currentSpaceId
    ? currentSpaceId
    : null;
  const channelRefSpaceIdRef = useRef(channelRefReadySpaceId);
  channelRefSpaceIdRef.current = channelRefReadySpaceId;
  const channelRefResolverRef = useRef<ReturnType<typeof createChannelReferenceResolver> | null>(null);
  const getChannelRefResolver = useCallback(() => {
    if (!channelRefResolverRef.current) {
      channelRefResolverRef.current = createChannelReferenceResolver({
        resolveBatch: async (spaceId, channelIds) => {
          const catalog = channelRefPagingRef.current.forSpace(spaceId);
          if (catalog.spaceId !== spaceId) return false;
          await catalog.resolve(channelIds);
          return channelRefPagingRef.current.forSpace(spaceId).spaceId === spaceId;
        },
        onSettled: bumpChannelRefResolution,
      });
    }
    return channelRefResolverRef.current;
  }, []);
  useEffect(() => {
    const resolver = getChannelRefResolver();
    const stopRefresh = listenForForegroundRefresh(() => resolver.resetFailed());
    return () => {
      stopRefresh();
      resolver.dispose();
      if (channelRefResolverRef.current === resolver) channelRefResolverRef.current = null;
    };
  }, [getChannelRefResolver]);
  const requestChannelReference = useCallback((channelId: string) => {
    getChannelRefResolver().request(channelRefSpaceIdRef.current, channelId);
  }, [getChannelRefResolver]);
  const openChannelReference = useStableCallback((channelId: string) => {
    if (channelsByIdRef.current.has(channelId)) {
      navigateToChannel(channelId);
      return;
    }
    const spaceId = channelRefSpaceIdRef.current;
    if (!spaceId) return;
    model.preloadChannelHistory(channelId);
    void channelRefPagingRef.current.forSpace(spaceId).resolve([channelId]).then((resolved) => {
      if (resolved.channels.some((channel) => channel.id === channelId)) {
        navigateToChannel(channelId);
      }
    }).catch(() => undefined);
  });
  // One catalog while what references show of the channels is the same (channelReferences).
  const channelReferencesRef = useRef<readonly ChannelReference[]>([]);
  const referenceChannels = useMemo(
    () => (channelReferencesRef.current = channelReferences(channelReferencesRef.current, channels)),
    [channels],
  );
  const channelsByIdRef = useRef(new Map<string, ChannelSnapshot>());
  channelsByIdRef.current = useMemo(() => new Map(channels.map((channel) => [channel.id, channel])), [channels]);
  const messageReferenceCatalog = useMemo<MessageReferenceCatalog>(() => {
    void channelRefResolutionVersion;
    const activeSpaceId = currentSpaceId;
    const readySpaceId = channelRefReadySpaceId;
    return {
      channels: referenceChannels,
      pages: pageTree.data,
      channelActivityMs: (channelId) => {
        const channel = channelsByIdRef.current.get(channelId);
        return channel ? channelRecentActivityMs(channel) : 0;
      },
      onOpenChannel: openChannelReference,
      requestChannel: readySpaceId ? requestChannelReference : undefined,
      channelResolutionState: activeSpaceId
        ? (channelId) => (readySpaceId ? getChannelRefResolver().stateOf(readySpaceId, channelId) : "resolving")
        : undefined,
    };
  }, [
    channelRefReadySpaceId,
    channelRefResolutionVersion,
    currentSpaceId,
    getChannelRefResolver,
    openChannelReference,
    pageTree.data,
    referenceChannels,
    requestChannelReference,
  ]);
  const changeAppViewRef = useRef(changeAppView);
  changeAppViewRef.current = changeAppView;
  // The Machines the Machines view lists for this Space, scoped the same way, so
  // a Machine tag only links where that view has the Machine's page.
  // One value while the Machines are the same: a message changes `channels`, not them.
  const spaceScopedMachines = useMemo(
    () => machinesInSpace(machines, spaceChannelIdSet(channels, currentSpaceId), { ownerUserId: user?.id }),
    [channels, currentSpaceId, machines, user?.id],
  );
  const overviewActive = view === "pages" && (selectedPageId === null || selectedPageId === OVERVIEW_PAGE_ID);
  const overviewStatusNow = useNow(AGENT_USAGE_REFRESH_MS, overviewActive);
  const overviewFleetStatus = useFleetStatus({
    catalog: registrationCatalog.data,
    machines: spaceScopedMachines,
    channels: spaceChannels,
    events,
    active: overviewActive,
  });
  const overviewSystem = useMemo(() => {
    const daemons = spaceScopedMachines.flatMap((machine) => machine.daemon ? [machine.daemon] : []);
    const conversationName = (channelId: string) => {
      const channel = spaceChannels.find((candidate) => candidate.id === channelId);
      return channel ? channelTitle(channel) : undefined;
    };
    const groups = overviewActive
      ? agentListGroups(registrationCatalog.data, {
        conversationTitle: conversationName,
        now: overviewStatusNow,
        working: overviewFleetStatus.workingInstanceIds,
      })
      : [];
    const listedRegs = groups.flatMap((group) => group.rows.map((row) => row.registration));
    const uninstalled = uninstalledRegistrations(listedRegs, user?.id, daemons);
    const signedOut = new Set(signedOutRegistrations(listedRegs, user?.id, daemons));
    const registrations: OverviewSystemRegistrationInput[] = groups.flatMap((group) =>
      group.rows.map((row) => {
        const missing = uninstalled.get(row.registration);
        const tightestUsage = row.usage.length
          ? row.usage.reduce((worst, reading) => reading.percent > worst.percent ? reading : worst)
          : undefined;
        const derived = wvm.wvmDeriveOverviewRegRow({
          activityState: row.activity.state,
          activityWorking: row.activity.working,
          activityBrief: row.activity.brief,
          activityLine: row.activity.line,
          missingKind: missing,
          isSignedOut: signedOut.has(row.registration),
          hasLiveMachineOnline: row.registration.live?.machine.online !== undefined,
          liveMachineOnline: row.registration.live?.machine.online ?? false,
          hasTightestUsage: Boolean(tightestUsage),
          tightestUsagePercent: tightestUsage?.percent ?? 0,
          tightestUsageTone: tightestUsage ? meterTone(tightestUsage.percent) : "green",
        });
        return {
          id: row.id,
          harness: group.harness,
          machineId: row.registration.key.machineId,
          machineName: row.registration.machineName,
          online: derived.online,
          state: derived.state as OverviewSystemRegistrationInput["state"],
          working: derived.working,
          ...(derived.attentionBrief !== undefined ? { attentionBrief: derived.attentionBrief } : {}),
          detail: derived.detail,
          ...(derived.hasUsage ? { usagePercent: derived.usagePercent, usageHigh: derived.usageHigh } : {}),
        };
      }));
    return overviewSystemStatus({
      machines: spaceScopedMachines,
      workingOn: overviewFleetStatus.workingOn,
      workingAgents: overviewFleetStatus.workingCount,
      busyMachines: overviewFleetStatus.busy,
      stalledMachine: machineUnresponsive,
      loadAlertOf: (machine) => {
        if (machine.status !== "online" || !machine.daemon) return undefined;
        const strained = machineGlanceReadings(
          machineLoadReadings(machineResourceObservation(machine.daemon.metadata?.machineResources, overviewStatusNow)),
        ).filter((reading) => meterTone(reading.percent) !== "green")
          .sort((left, right) => right.percent - left.percent)[0];
        return strained ? `${strained.label} ${strained.percent}%` : undefined;
      },
      registrations,
      onOpenFleet: () => changeAppViewRef.current("status"),
      onOpenMachine: (machineId) => changeAppViewRef.current("machines", machineId),
      onOpenAgent: (selectionId) => changeAppViewRef.current("agents", selectionId),
    });
  }, [
    overviewActive,
    overviewStatusNow,
    registrationCatalog.data,
    spaceChannels,
    spaceScopedMachines,
    user?.id,
    overviewFleetStatus.workingInstanceIds,
    overviewFleetStatus.workingOn,
    overviewFleetStatus.workingCount,
    overviewFleetStatus.busy,
  ]);
  const machineTargetsRef = useRef<MachineLinks["machines"]>([]);
  const machineTargets = useMemo(() => {
    const targets = spaceScopedMachines
      .flatMap((machine) => machine.machineId ? [{ machineId: machine.machineId, ownerUserId: machine.daemon?.userId }] : []);
    if (!sameValue(machineTargetsRef.current, targets)) machineTargetsRef.current = targets;
    return machineTargetsRef.current;
  }, [spaceScopedMachines]);
  const machineLinks = useMemo<MachineLinks>(() => ({
    machines: machineTargets,
    onOpenMachine: (machineId) => changeAppViewRef.current("machines", machineId),
  }), [machineTargets]);
  const manageSecrets = useCallback(() => changeAppViewRef.current("settings", "secrets"), []);
  const openDiagnosticsSettings = useCallback(() => changeAppViewRef.current("settings", "legal"), []);
  const spaceAllowance = useSpaceAllowance(user?.id, currentSpaceId);
  const composerAllowance = useMemo(() => user ? {
    userId: user.id,
    onOpenBilling: () => changeAppViewRef.current("settings", SPACE_BILLING_SECTION),
  } : undefined, [user]);
  // The route owns whether a page is open; its tree entry may arrive later.
  // Keep the back bar and its content spacing while the title is loading.
  const openedPageVm = wvm.wvmResolveOpenedPageBar(
    phonePageOpen,
    selectedPageId ?? undefined,
    pageTree.data?.find((page) => page.pageId === selectedPageId)?.title,
    phonePageConversation,
    pageFromOverview ?? undefined,
    OVERVIEW_PAGE_ID,
    OVERVIEW_TITLE,
    DREAM_PAGE_ID,
    DREAM_TITLE,
  );
  const openedPage = openedPageVm
    ? {
        ...(openedPageVm.id !== undefined ? { id: openedPageVm.id } : {}),
        title: openedPageVm.title,
        ...(openedPageVm.back !== undefined ? { back: openedPageVm.back } : {}),
      }
    : null;
  /* Someone waiting for approval is invisible until an admin opens the Team
     page, so the count rides the rail. Only the current Space is asked, and
     only when this person administers it: the Hub refuses the rest, and
     counting refusals as zero would be indistinguishable from nobody waiting. */
  const administeredSpaceIds = useMemo(
    () => [...new Set(spaces
      .filter((space) =>
        space.id === currentSpaceId &&
        user &&
        canInviteToSpace(space, user.id)
      )
      .map((space) => space.id))]
      .sort(),
    [currentSpaceId, spaces, user],
  );
  const joinRequestQueries = useQueries({
    queries: administeredSpaceIds.map((spaceId) => spaceJoinRequestsQueryOptions({
      token,
      userId: user?.id ?? "",
      spaceId,
      enabled: view === "team",
    })),
  });
  const joinRequestsBySpace = Object.fromEntries(joinRequestQueries.flatMap((query, index) =>
    query.data ? [[administeredSpaceIds[index]!, query.data]] : [],
  ));
  const pendingJoinRequestCount = administeredSpaceIds.reduce((total, spaceId, index) => {
    const loadedRequests = joinRequestQueries[index]?.data;
    const count = view === "team" && loadedRequests
      ? loadedRequests.length
      : spaces.find((space) => space.id === spaceId)?.pendingJoinRequestCount ?? 0;
    return total + count;
  }, 0);
  // Status pulses while any conversation in this Space has an Agent at work.
  const workIndicator = useMemo(() => {
    const eventViews = model.realtimeEventViews;
    const eventSnapshot = eventViews.getSnapshot();
    const indicator = realtimeCollectionAny(model.realtimeChannels,
      channel => (!currentSpaceId || channel.spaceId === currentSpaceId) &&
        channelHasWorkInHand(channel, eventViews.get(channel.id)?.events ?? eventViews.get("")?.events ?? []));
    return { ...indicator, subscribe: (notify: () => void) => {
      const channels = indicator.subscribe(notify);
      const events = eventViews.subscribeChanges(keys => indicator.invalidate(keys.includes("")
        ? model.realtimeChannels.getSnapshot().map(channel => channel.id) : keys));
      if (eventSnapshot !== eventViews.getSnapshot()) indicator.invalidate(model.realtimeChannels.getSnapshot().map(channel => channel.id));
      return () => { channels(); events(); };
    } };
  }, [model.realtimeChannels, model.realtimeEventViews, currentSpaceId]);
  const statusLive = useSyncExternalStore(workIndicator.subscribe, workIndicator.getSnapshot, workIndicator.getSnapshot);

  /* Stable identities. These are handed down through memoised subtrees, so a
     fresh closure on every render would re-render them for changes that have
     nothing to do with join requests. */
  const resolveSpaceJoinRequest = useCallback(
    (spaceId: string, requestId: string, approve: boolean) =>
      decideSpaceJoinRequest({ token, spaceId, requestId, approve }),
    [token],
  );


  /* Reporting a problem in a conversation hands that conversation to xMatrix
     support (docs/cross-space-read-grants.md#support-handoffs), with nothing
     included unless the person ticks it. With no conversation open it is a
     public GitHub issue, whose Environment field says which client and
     version it came from. */
  function openIssueReport() {
    if (selectedChannel) {
      openSupportHandoff({ channelId: selectedChannel.id, channelName: `#${channelTitle(selectedChannel)}` });
      return;
    }
    const client = wvm.wvmBuildIssueReportClientLabel(
      Boolean(desktopBridge),
      desktopBridge?.client,
      desktopContext?.platform,
      desktopBridge?.platform,
      desktopContext?.version,
      currentWebBuildId(),
    );
    const url = issueReportUrl(client);
    if (desktopBridge?.openExternal) void desktopBridge.openExternal(url);
    else window.open(url, "_blank", "noopener");
  }

  const mobilePagesEmptyMigration = Boolean(
    mobileDockPager && view === "pages" && isMobileViewport && !selectedPageId
      && pageTree.data?.length === 0 && canMovePages,
  );
  const mobileDockCovered = mobileDockCoveredBeforePages || mobilePagesEmptyMigration;
  // The extension's side panel: the companion of the page beside it (Daniel 2026-11-23). It shows that page's
  // conversation and nothing else of the workspace; with none, a new conversation about the page.
  const companion = useExtensionCompanion();
  const companionPage = companion?.page ?? null;
  // What New conversation's composer opens holding: a welcome card's draft, else nothing.
  const [newConversationDraft, setNewConversationDraft] = useState("");
  const [newConversationError, setNewConversationError] = useState<string | null>(null);
  const [newConversationMode, setNewConversationMode] = useState<"open" | "closed">("open");
  const [newConversationTitleBody, setNewConversationTitleBody] = useState("");
  const [newConversationCustomName, setNewConversationCustomName] = useState("");
  const activeNavMeta = useMemo(() => {
    const meta = wvm.wvmDeriveActiveNavMeta({
      view,
      composingConversation,
      newConversationCustomName,
      selectedChannelTitle: selectedChannel ? channelTitle(selectedChannel) : undefined,
      selectedPageId: selectedPageId ?? undefined,
      selectedPageTitle: pageTree.data?.find((entry) => entry.pageId === selectedPageId)?.title,
      viewLabel: viewLabels[view],
      messagesViewLabel: viewLabels.messages,
      pagesViewLabel: viewLabels.pages,
      overviewPageId: OVERVIEW_PAGE_ID,
      overviewTitle: OVERVIEW_TITLE,
      dreamPageId: DREAM_PAGE_ID,
      dreamTitle: DREAM_TITLE,
    });
    return { title: meta.title, kind: meta.kind as "flow" | "overview" | "page" | "view" };
  }, [composingConversation, newConversationCustomName, pageTree.data, selectedChannel, selectedPageId, view]);
  const currentNavPath = currentBrowserLocation();
  const navRouteSettled = wvm.wvmIsNavRouteSettled({
    view,
    routeView: routeInfo.view,
    composingConversation,
    routeChannelId: routeChannelId ?? undefined,
    selectedChannelId: selectedChannel?.id,
    selectedPageId: selectedPageId ?? undefined,
    locationPageId: pagesViewSelection(currentNavPath).pageId ?? undefined,
    overviewPageId: OVERVIEW_PAGE_ID,
  });
  useWorkspaceNavShortcuts(!isMobileViewport && !companion);
  useWorkspaceNavTitleSync({
    ...activeNavMeta,
    path: currentNavPath,
    enabled: !isMobileViewport && !companion && navRouteSettled,
  });
  const [newConversationLocked, setNewConversationLocked] = useState(false);
  const newConversationCreateRef = useRef<Promise<ChannelSnapshot> | null>(null);
  const newConversationCreatedChannelRef = useRef<ChannelSnapshot | null>(null);
  const openingSendRef = useRef<{
    clientMessageId: string;
    snapshot: ReturnType<typeof buildNewConversationSendSnapshotSync>["snapshot"];
    body: string;
    attachments: readonly ChannelAttachment[];
  } | null>(null);
  const [draftChannelSession, setDraftChannelSession] = useState<DraftChannelSessionState | null>(null);
  const [openingSelection, setOpeningSelection] = useState<{
    channelId: string;
    spaceId: string;
    userId: string;
    draftKey: string;
    collaborator: SpaceStandbyCollaborator;
  } | null>(null);
  const [pendingDraftFiles, setPendingDraftFiles] = useState<readonly File[]>([]);
  const draftSessionSeedRef = useRef(0);
  const resetDraftChannelSession = useStableCallback((initialBody = "") => {
    setNewConversationMode("open");
    setNewConversationTitleBody(initialBody);
    setNewConversationCustomName("");
    setNewConversationLocked(false);
    setOpeningSelection(null);
    setPendingDraftFiles([]);
    newConversationCreateRef.current = null;
    newConversationCreatedChannelRef.current = null;
    openingSendRef.current = null;
    setDraftChannelSession({
      key: `draft-ch:${(draftSessionSeedRef.current += 1)}`,
      adoptedChannelId: null,
    });
  });
  const startNewConversation = useStableCallback(() => {
    void preloadLiveBlockEditor();
    setNewConversationDraft("");
    setNewConversationError(null);
    resetDraftChannelSession("");
    openNewConversation();
  });
  const ensureDraftConversation = useStableCallback((body: string) => {
    if (!newConversationCreateRef.current) {
      setNewConversationLocked(true);
      newConversationCreateRef.current = createConversationFromComposer(
        body,
        newConversationMode,
        newConversationCustomName.trim() || undefined,
      ).catch((err: unknown) => {
        newConversationCreateRef.current = null;
        setNewConversationLocked(false);
        throw err;
      });
    }
    return newConversationCreateRef.current;
  });
  // It opens with its first message at once; if it could not be made, its composer comes back holding that message.
  const createConversationFromComposer = useStableCallback(async (
    body: string,
    mode: "open" | "closed",
    customName?: string,
  ) => {
    const { collaborator, collaboratorHint } = standby;
    const channel = await createNewConversation(body, mode, (error) => {
      setOpeningSelection(null);
      setNewConversationDraft(body);
      setNewConversationError(userErrorMessage(error, "Couldn't start the conversation"));
      openNewConversation();
    }, customName, collaboratorHint);
    if (collaborator && user && draftChannelSession && !parseAutoLaunchMentions(body).length) {
      setOpeningSelection({ channelId: channel.id, spaceId: channel.spaceId, userId: user.id,
        draftKey: draftChannelSession.key, collaborator });
    }
    if (companion) {
      // Remember this tab once, independently of the editor's first save and any retries.
      const page = embedBrowserPage();
      announceEmbedPageThread({
        path: `/app/${channel.spaceId}/channels/${channel.id}`,
        title: page?.title ?? channel.name ?? "",
        href: page?.href ?? "",
      });
    }
    return channel;
  });
  const promoteCommentToChannel = useStableCallback(async (input: { readonly openingBody: string }) => {
    const mode = selectedChannel?.mode === "closed" ? "closed" : "open";
    const created = await createNewConversation(input.openingBody, mode);
    await sendNewConversationMessage(
      created,
      {
        body: input.openingBody,
        attachments: [],
        uploads: [],
        launch: false,
      },
      { deferChannelSwitch: true },
    );
    return {
      channelId: created.id,
      open: () => activateCreatedConversation(created),
    };
  });
  // A conversation, a new one, an open page and open search replace the dock
  // and + FAB. All Web vs. iOS native dock visibility decisions flow through
  // the single Z3-proved `resolveMobileDockVisibility` boundary so native
  // UIKit UITabBar and Web MobileTabDock are mutually exclusive in every phase.
  const isCompanionMode = Boolean(companion);
  const dockStateVm = wvm.wvmPlanMobileDockState({
    view, dockTabView: dockTabOf(view), dockTabIndex: DOCK_TAB_VIEWS.indexOf(dockTabOf(view)), isMobileViewport,
    bridgeClient: desktopBridge?.client, bridgePlatform: desktopBridge?.platform, loading, hasUser: Boolean(user),
    hasSelectedChannel: Boolean(selectedChannel), hasSelectedChannelId: Boolean(selectedChannelId), composingConversation,
    selectedPageId: selectedPageId ?? undefined, overviewPageId: OVERVIEW_PAGE_ID,
    hasAgentConfigDialog: Boolean(agentConfigDialog), mobileChannelDetailsOpen, searchSurfaceActive, workspaceSearchOpen,
    hasPageFromOverview: Boolean(pageFromOverview), isCompanion: isCompanionMode,
    isDockTabView: DOCK_TAB_VIEWS.includes(view), pageTreeEmpty: pageTree.data?.length === 0, canMovePages,
  });
  const mobileDockPhase = dockStateVm.mobileDockPhase as "hydrated_pushed_screen" | "hydrated_loading" | "hydrated_tab_root";
  const mobileDockDecision = resolveMobileDockVisibility({
    bridge: desktopBridge,
    phase: mobileDockPhase,
    companion: isCompanionMode,
    signedIn: Boolean(user),
  });
  const startupMobileDockDecision = resolveMobileDockVisibility({
    bridge: desktopBridge,
    phase: "hydrated_loading",
    companion: isCompanionMode,
    signedIn: Boolean(user),
  });
  const swipeBackDockDecision = resolveMobileDockVisibility({
    bridge: desktopBridge,
    phase: "swipe_back_transition",
    companion: isCompanionMode,
    signedIn: Boolean(user),
  });
  const mobileTabRootVisible = dockStateVm.mobileTabRootVisible;
  const iosNativeDockVisible = mobileDockDecision.nativeDockVisible;
  const searchInMessageColumn = dockStateVm.searchInMessageColumn;
  const searchSlotRef = useRef(searchInMessageColumn);
  useEffect(() => {
    if (searchSlotRef.current !== searchInMessageColumn) {
      searchSlotRef.current = searchInMessageColumn;
      if (!workspaceSearchOpen) setSearchSurfaceMounted(false);
    }
  }, [searchInMessageColumn, workspaceSearchOpen]);
  const inlinePopover = isExtensionInlinePopover();
  const companionVm = wvm.wvmPlanCompanionState({
    hasCompanion: Boolean(companion),
    isInlinePopover: inlinePopover,
    composingConversation,
    hasSelectedChannel: Boolean(selectedChannel),
    hasRouteChannelKey: Boolean(routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey),
    hasCompanionPagePath: Boolean(companionPage?.path),
  });
  const companionBoundChannelRoute = companionVm.companionBoundChannelRoute;
  const companionIdle = companionVm.companionIdle;
  useEffect(() => {
    if (companionIdle) startNewConversation();
  }, [companionIdle, startNewConversation]);
  // In the inline popover card, pressing Escape when focus is anywhere in the card
  // (empty editor, timeline, header) and no overlay handled it minimizes the card to dock.
  const [stagedQuote, setStagedQuote] = useState<(EmbedStagedQuote & {
    readonly position: "before" | "after";
    readonly hostSelectionActive: boolean;
  }) | null>(null);
  const stagedQuoteRef = useRef(stagedQuote);
  stagedQuoteRef.current = stagedQuote;
  const [inlineEngaged, setInlineEngaged] = useState(false);
  const inlineEngagedRef = useRef(false);
  inlineEngagedRef.current = inlineEngaged;
  const bumpInlineEditingRef = useRef<(() => void) | null>(null);
  const resetInlineEditingRef = useRef<(() => void) | null>(null);
  const tailMaterializeLeadRef = useRef<(() => boolean) | null>(null);
  const tailFocusRef = useRef<(() => void) | null>(null);
  const tailSeedEarlyInputRef = useRef<((text: string, focus?: boolean, appendAtEnd?: boolean) => void) | null>(null);
  const tailActiveBoundBlockIdRef = useRef<string | null>(null);
  const tailDraftOutboxIdRef = useRef<string | null>(null);
  const clearTailDraftOutbox = useCallback(() => {
    const id = tailDraftOutboxIdRef.current;
    if (!id) return;
    tailDraftOutboxIdRef.current = null;
    announceEmbedOutboxAck(id);
  }, []);
  const pendingEarlyInputRef = useRef<{ text: string; focus: boolean; appendAtEnd?: boolean }[]>([]);
  const markInlineEngaged = useCallback(() => {
    if (!inlinePopover) return;
    if (!inlineEngagedRef.current) {
      inlineEngagedRef.current = true;
      setInlineEngaged(true);
    }
    announceEmbedEngaged();
  }, [inlinePopover]);
  const dismissStagedQuote = useCallback(() => {
    const id = stagedQuoteRef.current?.id;
    setStagedQuote(null);
    announceEmbedQuoteState("none", id);
    markInlineEngaged();
  }, [markInlineEngaged]);
  const handleStagedQuoteConsumed = useCallback(() => {
    const id = stagedQuoteRef.current?.id;
    setStagedQuote(null);
    announceEmbedQuoteState("latched", id);
    markInlineEngaged();
  }, [markInlineEngaged]);

  useEffect(() => {
    if (!inlinePopover) return;
    let composing = false;
    let editingActive = false;
    let settleTimer: number | null = null;
    const setEditing = (next: boolean) => {
      if (editingActive === next) return;
      editingActive = next;
      announceEmbedEditingState(next);
    };
    const bumpEditing = (delayMs = 1_800) => {
      setEditing(true);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        if (!composing) setEditing(false);
      }, delayMs);
    };
    bumpInlineEditingRef.current = () => bumpEditing(1_800);
    resetInlineEditingRef.current = () => {
      composing = false;
      editingActive = false;
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
    };
    const onEditorKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (wvm.wvmShouldBumpInlinePopoverEditing(
        event.key,
        event.metaKey,
        event.ctrlKey,
        event.altKey,
        Boolean(target?.closest("[data-live-block-editor]")),
      )) {
        bumpEditing(1_800);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const liveEditor = target?.closest("[data-live-block-editor]");
      if (!wvm.wvmShouldMinimizeInlinePopoverOnEscape(
        event.key,
        event.defaultPrevented,
        event.metaKey,
        event.ctrlKey,
        event.altKey,
        Boolean(target?.closest('[role="dialog"], [role="menu"], [role="listbox"], [data-live-block-completion-popover]')),
        Boolean(liveEditor),
        liveEditor?.textContent ?? "",
      )) return;
      event.preventDefault();
      if (stagedQuoteRef.current) {
        const id = stagedQuoteRef.current.id;
        setStagedQuote(null);
        announceEmbedQuoteState("none", id);
      }
      announceEmbedMinimize();
    };
    const onPointerDown = () => {
      markInlineEngaged();
    };
    const onCompositionStart = () => {
      composing = true;
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
      setEditing(true);
    };
    const onCompositionEnd = () => {
      composing = false;
      bumpEditing(1_800);
    };
    const onInput = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest("[data-live-block-editor]")) return;
      bumpEditing(1_800);
    };
    const onCopy = (event: ClipboardEvent) => {
      const sq = stagedQuoteRef.current;
      if (!sq?.hostSelectionActive || !sq.text) return;
      copyHostPassage(event, sq);
    };
    window.addEventListener("keydown", onEditorKeyDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("compositionstart", onCompositionStart, true);
    document.addEventListener("compositionend", onCompositionEnd, true);
    document.addEventListener("beforeinput", onInput, true);
    document.addEventListener("input", onInput, true);
    document.addEventListener("copy", onCopy);
    return () => {
      bumpInlineEditingRef.current = null;
      resetInlineEditingRef.current = null;
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      if (editingActive) announceEmbedEditingState(false);
      window.removeEventListener("keydown", onEditorKeyDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("compositionstart", onCompositionStart, true);
      document.removeEventListener("compositionend", onCompositionEnd, true);
      document.removeEventListener("beforeinput", onInput, true);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("copy", onCopy);
    };
  }, [inlinePopover, markInlineEngaged]);

  useEffect(() => {
    if (!inlinePopover) return;
    const stopEarly = subscribeEmbedEarlyInput(({ text, focus, appendAtEnd }) => {
      markInlineEngaged();
      if (tailSeedEarlyInputRef.current) {
        tailSeedEarlyInputRef.current(text, Boolean(focus), appendAtEnd);
        if (focus) {
          announceEmbedComposerFocused();
          scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
        }
      } else {
        pendingEarlyInputRef.current.push({ text, focus: Boolean(focus), appendAtEnd });
      }
    });
    const stopFocus = subscribeEmbedFocusComposer(() => {
      tailFocusRef.current?.();
      announceEmbedComposerFocused();
      scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
    });
    return () => {
      stopEarly();
      stopFocus();
    };
  }, [inlinePopover, markInlineEngaged, messagesEndRef, timelineScrollRef]);
  // The web pages this reader wrote from in the Chrome side panel (their messages' browserPage), latest first: the
  // conversation's details link back to them, for this reader only (Daniel 2026-11-24).
  const ownWebPagesRef = useRef<{ title: string; href: string }[]>(EMPTY_OWN_WEB_PAGES);
  const currentUserIdForWebPages = user?.id;
  const ownWebPages = useMemo(() => {
    const next = wvm.wvmCollectOwnWebPages(
      renderableHistory.map((message) => {
        const isCurrentUser = message.from.kind === "user" && Boolean(currentUserIdForWebPages) && message.from.userId === currentUserIdForWebPages;
        const page = isCurrentUser ? browserPageOf(message.metadata) : null;
        return { isCurrentUser, title: page?.title, href: page?.href };
      }),
      5,
    );
    if (next.length === 0) {
      ownWebPagesRef.current = EMPTY_OWN_WEB_PAGES;
      return EMPTY_OWN_WEB_PAGES;
    }
    if (sameValue(ownWebPagesRef.current, next)) return ownWebPagesRef.current;
    ownWebPagesRef.current = next;
    return next;
  }, [renderableHistory, currentUserIdForWebPages]);
  const companionPageRef = useRef(companionPage);
  companionPageRef.current = companionPage;
  const selectedPageIdRef = useRef(selectedPageId);
  selectedPageIdRef.current = selectedPageId;
  const lastBoundThreadPathRef = useRef<string | null>(null);
  // Single invariant: whichever conversation this tab's side panel shows IS this tab's bound thread
  // (including switching via channel links, threads, or Recent), so side panel / inline card / dock stay in sync.
  useEffect(() => {
    if (!companion || isExtensionInlinePopover() || composingConversation) return;
    if (!selectedChannel) {
      lastBoundThreadPathRef.current = null;
      return;
    }
    const path = `/app/${selectedChannel.spaceId}/channels/${selectedChannel.id}`;
    if (lastBoundThreadPathRef.current === path) return;
    lastBoundThreadPathRef.current = path;
    const page = companionPageRef.current;
    announceEmbedPageThread({
      path,
      title: selectedChannel.name || page?.title || "",
      href: page?.href ?? "",
      recordRecent: false,
    });
  }, [companion, composingConversation, selectedChannel]);

  const companionBar = useMemo(() => companion ? {
    recent: companion.recent,
    onOpenRecent: (path: string) => {
      const found = companion.recent.find((item) => item.path === path);
      announceEmbedPageThread({ path, title: found?.title ?? "", href: companionPage?.href ?? found?.href ?? "", recordRecent: false });
      void openEmbedAddress(path);
    },
    onAskPage: () => {
      if (composingConversation) return;
      lastBoundThreadPathRef.current = null;
      announceEmbedClearPageThread();
      startNewConversation();
    },
    onOpenInApp: () => openEmbedInTab(selectedChannel && !composingConversation
      ? new URL(channelAppPath(selectedChannel, spaces), appAddressOrigin()).toString() : appAddressHref()),
  } : undefined, [companion, companionPage, startNewConversation, selectedChannel, composingConversation, spaces]);
  const createActionForView = useCallback((targetView: AppView): CreateAction | null => (
    wvm.wvmShouldOfferCreateForView(targetView, canCreateChannel)
      ? { label: "New flow", onCreate: startNewConversation, active: composingConversation, shortcut: true }
      : null
  ), [canCreateChannel, composingConversation, startNewConversation]);
  // One object while what it offers is the same: the list column that shows it is memoized.
  const listCreate = useMemo<CreateAction | null>(() => createActionForView(view), [createActionForView, view]);
  const listTransitionCreate = useMemo<CreateAction | null>(
    () => createActionForView(mobileDockView),
    [createActionForView, mobileDockView],
  );
  const flowSidebarCreate = useMemo<CreateAction | null>(
    () => (!isMobileViewport && !agentConfigDialog && listCreate
      ? { ...listCreate, active: view === "messages" && listCreate.active }
      : null),
    [agentConfigDialog, isMobileViewport, listCreate, view],
  );
  const mobileCreate = !mobileTabRootVisible || agentConfigDialog ? null : listCreate;
  // The bar a dock tab's own screen shows, for the copies drawn while screens change.
  const tabRootBar = { spaces, currentSpaceId, onOpenSearch: openWorkspaceSearch, onSelectSpace: selectSpace,
    onBack: backToChannelList, onOpenMore: backToMore };
  useEffect(() => {
    if (!canCreateChannel) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (wvm.wvmIsNewFlowShortcut(
        event.defaultPrevented,
        event.isComposing,
        event.metaKey,
        event.ctrlKey,
        event.shiftKey,
        event.altKey,
        event.key,
      )) {
        event.preventDefault();
        startNewConversation();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canCreateChannel, startNewConversation]);

  useEffect(() => {
    if (!isIOSNativeShell || !desktopBridge?.setMobileTabState) return;
    const allowNativeStatusPulse = resolveIosThermalPolicy({
      wsPushLive: true,
      paneActive: iosNativeDockVisible,
      requestedClockMs: 5_000,
    }).allowDecorativeIdleAnimation;
    void desktopBridge
      .setMobileTabState({
        visible: iosNativeDockVisible,
        activeView: wvm.wvmResolveIosNativeActiveView(
          DOCK_TAB_VIEWS[dockTabSlide.pending.get() ?? -1],
          isMobileViewport,
          view,
          selectedPageId ?? undefined,
          OVERVIEW_PAGE_ID,
          isFleetView(view),
        ) as AppView,
        spaceId: currentSpaceId,
        statusLive: statusLive && allowNativeStatusPulse,
        ...(!loading ? { userId: user?.id ?? null } : {}),
      })
      .catch(() => undefined);
  }, [desktopBridge, dockTabSlide.pending, iosNativeDockVisible, isIOSNativeShell, isMobileViewport, selectedPageId, view, currentSpaceId, statusLive,
    loading, user?.id]);

  useEffect(() => {
    if (!isIOSNativeShell || !desktopBridge?.onMobileTabChange) return;
    return desktopBridge.onMobileTabChange(({ view: nextView, spaceId }) => {
      // The app is one page and a tab tap only switches its dock pane. App
      // builds that kept a page per tab also name the Space the user is in.
      if (spaceId && spaceId !== currentSpaceId) selectSpace(spaceId);
      // The native tab bar is the only input here, so resolve through the
      // same rename map the URL parser uses. A hand-written list silently
      // drops any tab added to the Swift side later — that is how the
      // Follow-ups tab shipped inert on iOS, and how an Agents tab that
      // posted the retired `agents` segment did nothing.
      const resolved = viewForRouteSegment(nextView);
      if (!resolved) return;
      // Another Space's screens are not on the track yet: they render first.
      if (spaceId && spaceId !== currentSpaceId) {
        dockTabTapped.current = DOCK_TAB_VIEWS.indexOf(dockTabOf(resolved)) !== mobileDockSlot;
        changeAppView(resolved);
        return;
      }
      changeDockTab(resolved);
    });
  }, [changeAppView, changeDockTab, currentSpaceId, desktopBridge, isIOSNativeShell, mobileDockSlot, selectSpace]);

  // A phone screen's parent, the same one its bar's chevron goes to. A layer
  // over the screen (a sheet, the new-conversation form) consumes Back first.
  useSystemBackHandler(isMobileViewport, () => {
    const action = wvm.wvmPlanMobileBackAction({
      mobileChannelDetailsOpen,
      phonePageConversation,
      phonePageOpen,
      view,
      hasSelectedChannel: Boolean(selectedChannel),
      isSplitToolView: SPLIT_TOOL_VIEWS.includes(view),
      isMoreTabView: MORE_TAB_VIEWS.includes(view),
    });
    if (action === "close_details") closeMobileChannelDetails();
    else if (action === "close_page_conversation") closePageConversation();
    else if (action === "leave_page") leavePage();
    else if (action === "back_to_channel_list") backToChannelList();
    else if (action === "try_close_split_selection") return closeViewSelection();
    else if (action === "back_to_more") backToMore();
    else return false;
    return true;
  }, { screen: true });
  useBrowserBackEntry(isMobileViewport && !desktopBridge);

  // A decision made from the Agents page or the review dialog changes the Space
  // list; that change is the signal to re-read this Channel's pending cards.
  const pendingCrossSpaceReadRequests = useChannelPendingCrossSpaceReads(model.authenticatedUserId ?? "",
    selectedChannel?.id, token, canUseSelectedChannel);
  const pendingCrossSpaceGrantIds = useMemo<ReadonlySet<string> | undefined>(
    () => (canUseSelectedChannel && pendingCrossSpaceReadRequests.length > 0
      ? new Set(pendingCrossSpaceReadRequests.map((request) => request.grantId))
      : undefined),
    [canUseSelectedChannel, pendingCrossSpaceReadRequests],
  );
  const pendingConnectorActions = useConnectorActionApprovals(model.authenticatedUserId ?? "", selectedChannel?.id,
    token, canUseSelectedChannel && Boolean(selectedChannel && spaces.some(space => space.id === selectedChannel.spaceId &&
      ["owner", "admin"].includes(transferSpaceRole(space, model.authenticatedUserId ?? "") || ""))));

  /* The timeline, the bottom dock and the composer are memoized, and this shell
     renders for every message and read: handlers that stay the same let those
     renders pass them by. */
  const openTimelineHumanProfile = useStableCallback((userId: string) => openHumanProfile(userId));
  const stopDockInstance = useStableCallback((...args: Parameters<typeof stopAgentInstance>) =>
    void stopAgentInstance(...args));
  // Stop or inspect Trace from the timeline row that shows an Instance's work:
  // the Instance is read from presence when pressed.
  const stopLiveWorkInstance = useStableCallback((instanceId: string) => {
    const instance = selectedChannel
      ? model.realtimeChannels.get(selectedChannel.id)?.presence?.instances.get(presenceInstanceId(instanceId))
      : undefined;
    if (instance) void stopAgentInstance(instance.id, instance as unknown as SerializedAgentInstance, instance.agentName);
  });
  const openLiveWorkTrace = useStableCallback((instanceId: string) => {
    const instance = selectedChannel
      ? model.realtimeChannels.get(selectedChannel.id)?.presence?.instances.get(presenceInstanceId(instanceId))
      : undefined;
    if (!instance) return;
    openAgentTrace({
      id: instance.id,
      instanceId: instance.id,
      instanceIds: [instance.id],
      exactInstanceIds: [instance.id],
      instanceScoped: true,
      channelId: selectedChannel?.id,
      connectedAt: instance.connectedAt,
      name: instance.label || instance.agentName || instance.id,
      status: presenceDisplayStatus(instance),
      activity: presenceStatusLabel(instance),
      gitBranch: instance.gitBranch,
      runtimeState: instance.runtimeState,
      usage: instance.usage,
    });
  });
  const spaceRegistrations = registrationCatalog.data?.registrations;
  const rebornDockInstance = useStableCallback((...args: Parameters<typeof rebornAgentInstance>) =>
    void rebornAgentInstance(...args));
  const interruptDockInstance = useStableCallback((target: string, instanceId?: string, ordinal?: number) =>
    void interruptAgentInstance(target, instanceId, ordinal));
  const handoffDockInstance = useStableCallback(async (
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string,
    successorAgent?: string,
  ): Promise<HandoffActionResult> => {
    const result = await handoffAgentInstance(
      agentId,
      instance,
      agentLabel,
      successorAgent ? { successorAgent } : undefined,
    );
    if (result.ok) closeAgentTraceStable();
    return result;
  });
  const handoffCursorInstance = useStableCallback(async (
    instanceId: string,
    name: string,
    channelId?: string,
    successorAgent?: string,
  ): Promise<HandoffActionResult> => {
    const parsedNatural = parseNaturalInstanceId(instanceId);
    const targetChannelId = channelId?.trim() || parsedNatural?.channelId || selectedChannel?.id;
    const inst = targetChannelId
      ? model.realtimeChannels.get(targetChannelId)?.presence?.instances.get(presenceInstanceId(instanceId))
      : undefined;
    const effectiveInstance: SerializedAgentInstance | null = inst
      ? (inst as unknown as SerializedAgentInstance)
      : parsedNatural
        ? ({
            id: instanceId,
            channelId: parsedNatural.channelId,
            channelInstanceId: parsedNatural.channelInstanceId,
            status: "offline",
          } as unknown as SerializedAgentInstance)
        : null;
    if (!effectiveInstance) {
      return { ok: false, error: "This instance cannot be handed off from the cursor menu." };
    }
    return handoffAgentInstance(
      inst?.id ?? instanceId,
      effectiveInstance,
      inst?.agentName || name,
      {
        ...(successorAgent ? { successorAgent } : {}),
        ...(targetChannelId ? { channelId: targetChannelId } : {}),
      },
    );
  });
  const liveWorkControls = useMemo<LiveWorkControls>(
    () => ({
      stop: stopLiveWorkInstance,
      stopping: stoppingAgentInstanceIds,
      openTrace: openLiveWorkTrace,
      handoff: handoffCursorInstance,
      registrations: spaceRegistrations,
    }),
    [stopLiveWorkInstance, stoppingAgentInstanceIds, openLiveWorkTrace, handoffCursorInstance, spaceRegistrations]);
  const [tailDraftState, setTailDraftState] = useState<{
    readonly channelId: string;
    readonly initialDirty: boolean;
    readonly initialFiles?: readonly File[];
    readonly seed: number;
  } | null>(null);
  const tailSeedRef = useRef(0);
  const selectedChannelKey = selectedChannel ? channelKey(selectedChannel.id) : null;
  const subscribeSelectedChannelDraft = useCallback(
    (listener: () => void) => composerDraftAtom.subscribeChannel(selectedChannelKey, listener),
    [composerDraftAtom, selectedChannelKey],
  );
  // Subscribe only to the non-empty boolean so typing in the tail LiveBlockEditor
  // never re-renders the entire WorkspaceShellView + MessageTimeline on each keystroke.
  const readSelectedChannelHasDraftText = useCallback(
    () => {
      const draft = composerDraftAtom.read(selectedChannelKey);
      return draft.text.trim().length > 0 || Boolean(draft.replyTarget);
    },
    [composerDraftAtom, selectedChannelKey],
  );
  const hasPersistedChannelDraftText = useSyncExternalStore(
    subscribeSelectedChannelDraft,
    readSelectedChannelHasDraftText,
    readSelectedChannelHasDraftText,
  );
  const selectedChannelIdRef = useRef(selectedChannelId);
  selectedChannelIdRef.current = selectedChannelId;
  const composingConversationRef = useRef(composingConversation);
  composingConversationRef.current = composingConversation;
  const viewRef = useRef(view);
  viewRef.current = view;
  const timelineEditBridgeRef = useRef<TimelineEditBridge | null>(null);
  const [inlineDraftState, setInlineDraftState] = useState<{ readonly editOpen: boolean; readonly insertOpen: boolean }>({
    editOpen: false,
    insertOpen: false,
  });
  const inlineDraftActive = inlineDraftState.editOpen || inlineDraftState.insertOpen;
  // The side panel needs the same mounted timeline as the full app. Once the
  // first save binds the draft, replies can land below the still-focused editor.
  const isMainDraftChannel = view === "messages" && composingConversation;
  const standbyCatalog = useMemo(
    () => summarizeSpaceAgentRegistrations({
      isSuccess: agentsLoaded,
      isError: spaceAgentsUnreachable,
      registrations: registrationCatalog.data?.registrations,
    }),
    [agentsLoaded, spaceAgentsUnreachable, registrationCatalog.data?.registrations],
  );
  const standbyCatalogRefreshKey = standbyCatalog.kind === "loaded"
    ? `${standbyCatalog.registeredCount}:${standbyCatalog.enabledCount}:${standbyCatalog.onlineEnabledCount}:${standbyCatalog.manualOnlyOnlineCount}`
    : standbyCatalog.kind;
  usePrepareSpaceStandby({
    spaceId: currentSpaceId,
    userId: user?.id,
    token,
    enabled: startupBackgroundReady && canCreateChannel && !companion && !isMainDraftChannel
      && standbyCatalog.kind === "loaded" && standbyCatalog.enabledCount > 0,
  });
  const standby = useSpaceStandbyCollaborator({
    spaceId: currentSpaceId,
    token,
    enabled: Boolean(isMainDraftChannel && !companion && currentSpaceId && token && !openingSelection),
    sessionKey: draftChannelSession?.key ?? "draft-new-flow",
    refreshKey: standbyCatalogRefreshKey,
  });
  // The first save may bind in place or explicitly close the draft editor.
  // Neither route changes which selection was sent with this create.
  const sameOpening = openingSelection && token && user?.id === openingSelection.userId
    && currentSpaceId === openingSelection.spaceId && view === "messages"
    && (isMainDraftChannel
      ? openingSelection.draftKey === draftChannelSession?.key
      : openingSelection.channelId === selectedChannel?.id && (canUseSelectedChannel || selectedChannelCreating));
  const openingChannel = sameOpening && !isMainDraftChannel ? selectedChannel : null;
  const hasResident = useRealtimeChannelValue(openingChannel, (live) =>
    channelPresenceInstances(live?.presence).some(isChannelResidentInstance));
  const finishOpening = useCallback(() => {
    setOpeningSelection((current) => current === openingSelection ? null : current);
  }, [openingSelection]);
  useEffect(() => {
    if (openingSelection && (!sameOpening || hasResident)) finishOpening();
  }, [openingSelection, sameOpening, hasResident, finishOpening]);
  const openingStandby = openingChannel && openingSelection && !hasResident
    ? { collaborator: openingSelection.collaborator, locale: welcomeLocale, onFinish: finishOpening }
    : undefined;
  const draftStandbyProps = {
    locale: welcomeLocale,
    collaborator: sameOpening ? openingSelection.collaborator : standby.collaborator,
    candidates: standby.candidates,
    loading: standby.loading,
    switching: standby.switching,
    error: standby.error,
    switchError: standby.switchError,
    loaded: standby.loaded,
    catalog: standbyCatalog,
    onSelectCollaborator: newConversationLocked ? undefined : standby.selectCollaborator,
    onRetry: () => {
      standby.retry();
      if (spaceAgentsUnreachable) void registrationCatalog.refetch();
    },
    onConnectAgent: () => changeAppView("machines"),
  };
  const mainSurfaceTarget = useMemo(
    () => resolveConversationSurfaceTarget({ isMainDraftChannel, draftSession: draftChannelSession, selectedChannel }),
    [isMainDraftChannel, draftChannelSession, selectedChannel],
  );
  const activeSurfaceChannel = surfaceBoundChannel(mainSurfaceTarget);
  useEffect(() => {
    if (isMainDraftChannel) {
      setDraftChannelSession((current) => (
        current && current.adoptedChannelId === null
          ? current
          : { key: `draft-ch:${(draftSessionSeedRef.current += 1)}`, adoptedChannelId: null }
      ));
      return;
    }
    setDraftChannelSession((current) => (
      current && current.adoptedChannelId !== null && current.adoptedChannelId === selectedChannelId
        ? current
        : null
    ));
  }, [isMainDraftChannel, selectedChannelId]);
  const tailCommitResetKey = surfaceTailCommitResetKey(mainSurfaceTarget);
  const {
    suppressedIds: suppressedTailClientIds,
    bindBlock: bindTailInsertBlock,
    release: releaseTailInsertClientId,
    runCommit: runTailInsertCommit,
  } = useLiveInsertCommitOwner(tailCommitResetKey);
  useEffect(() => () => {
    composerDraftAtom.flush();
  }, [selectedChannelId, composerDraftAtom]);
  const timelineLoadVm = wvm.wvmDeriveTimelineLoadingState(
    model.awaitingOpeningMemory,
    resolvingConversation,
    loadingWorkspace,
    Boolean(selectedChannel),
    Boolean(selectedChannelId),
    timeline.length,
    renderableHistory.length,
    Boolean(selectedThreadRootContext?.message),
    channels.length,
    catalogPending,
    Boolean(historyError),
    loadingHistory,
    historyRenderAuthorized,
    isMobileViewport,
    Boolean(companion),
    view,
    Boolean(activeSurfaceChannel),
    showSpaceAgentSetup,
    showSpaceFirstTask,
  );
  const timelineLoading = timelineLoadVm.timelineLoading;
  const desktopTailHasHistory = timelineLoadVm.desktopTailHasHistory;
  const mainDesktopDocumentTailEligible = timelineLoadVm.mainDesktopDocumentTailEligible;
  const unifiedTailDraftOpen = channelEditTailSlotOpen({
    channelEligible: Boolean(activeSurfaceChannel && canUseSelectedChannel && !showSpaceAgentSetup && !showSpaceFirstTask),
    // The commit owner keeps its editor mounted after the unsent draft is consumed.
    hasTailDraftState: suppressedTailClientIds.size > 0 || Boolean(activeSurfaceChannel && tailDraftState?.channelId === activeSurfaceChannel.id),
    hasPersistedDraft: hasPersistedChannelDraftText,
    emptyDesktopTail: Boolean(!isMobileViewport && !desktopTailHasHistory && !timelineLoading),
    inlineEditActive: inlineDraftState.editOpen,
    inlineInsertActive: inlineDraftState.insertOpen,
  });
  const readActiveTailDraftBody = useStableCallback((channelId: string): string => {
    const el = timelineScrollRef.current?.querySelector<HTMLElement & { composerField?: { value: string } }>(
      '[data-testid="document-tail-slot"] [data-live-block-editor="insert"]',
    );
    if (el?.composerField) return el.composerField.value;
    return composerDraftAtom.read(channelKey(channelId)).text;
  });
  const openTailDraft = useStableCallback((options?: {
    channelId?: string;
    initialBody?: string;
    initialDirty?: boolean;
    initialFiles?: readonly File[];
    initialInvocationDraft?: ComposerInvocationDraft;
  }) => {
    const id = options?.channelId ?? selectedChannel?.id;
    if (!id || !canUseSelectedChannel) return;
    const stored = composerDraftAtom.read(channelKey(id));
    const nextBody = options?.initialBody !== undefined ? options.initialBody : stored.text;
    const nextInvocationDraft = options?.initialInvocationDraft ?? stored.invocationDraft;
    if (options?.initialBody !== undefined || options?.initialInvocationDraft !== undefined) {
      composerDraftAtom.updateChannel(
        channelKey(id),
        (current) => patchDraft(editText(current, nextBody), { invocationDraft: nextInvocationDraft }),
        { persist: "immediate" },
      );
    }
    flushSync(() => {
      // An explicit new draft hands any parked first editor back to its
      // timeline row. Drop its session key in the same render so the new
      // editor mounts at the footer, with its own block and focus.
      if (suppressedTailClientIds.size > 0) {
        releaseTailInsertClientId();
        setDraftChannelSession(null);
      }
      timelineEditBridgeRef.current?.closeInlineDrafts();
      setInlineDraftState({ editOpen: false, insertOpen: false });
      setTailDraftState({
        channelId: id,
        initialDirty: Boolean(options?.initialDirty || (nextBody.trim() && !stored.attachments.length)),
        ...(options?.initialFiles?.length ? { initialFiles: options.initialFiles } : {}),
        seed: (tailSeedRef.current += 1),
      });
    });
    scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
  });
  const clearTailDraftText = useStableCallback((id: string) => {
    composerDraftAtom.updateChannel(
      channelKey(id),
      (current) => patchDraft(editText(current, ""), { invocationDraft: undefined, attachments: [] }),
      { persist: "immediate" },
    );
  });
  const [endGeneration, setEndGeneration] = useState(0);
  const dismissTailDraft = useStableCallback((channelId?: string) => {
    const id = channelId ?? selectedChannel?.id;
    if (!id) return;
    clearTailDraftText(id);
    setEndGeneration(value => value + 1);
    setTailDraftState((current) => (current?.channelId === id ? null : current));
  });
  const focusTailLiveEditor = useStableCallback(() => {
    const el = timelineScrollRef.current?.querySelector<HTMLElement & {
      composerField?: {
        value: string;
        setSelectionRange: (start: number, end: number) => void;
        focusEndWithoutCompletion?: () => void;
      };
    }>('[data-testid="document-tail-slot"] [data-live-block-editor]');
    if (!el) return false;
    const field = el.composerField;
    if (field?.focusEndWithoutCompletion) {
      field.focusEndWithoutCompletion();
      return true;
    }
    el.focus();
    if (field) {
      const end = field.value.length;
      field.setSelectionRange(end, end);
    }
    return true;
  });
  const tailUploadHandleRef = useRef<LiveBlockUploadHandle | null>(null);
  const attachFilesToDraftFlow = useStableCallback((files: readonly File[]) => {
    if (files.length === 0) return;
    if (tailUploadHandleRef.current) {
      tailUploadHandleRef.current.uploadFiles(files);
      return;
    }
    setPendingDraftFiles((current) => [...current, ...files]);
  });
  const attachFilesToChannelTail = useStableCallback((channelId: string, files: File[]) => {
    if (files.length === 0) return;
    if (tailUploadHandleRef.current) {
      tailUploadHandleRef.current.uploadFiles(files);
      return;
    }
    openTailDraft({ channelId, initialFiles: files });
  });

  useEffect(() => {
    if (
      !mainDesktopDocumentTailEligible ||
      !activeSurfaceChannel ||
      !canUseSelectedChannel ||
      timelineLoading ||
      !liveInsertWindowKeydownEligible(unifiedTailDraftOpen, inlineDraftActive, false, isMainDraftChannel) ||
      workspaceSearchOpen ||
      Boolean(deletingChannel) ||
      typeof window === "undefined"
    ) {
      return;
    }
    const channelId = activeSurfaceChannel.id;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!liveInsertWindowKeydownEligible(false, false, false, composingConversationRef.current)) return;
      const action = wvm.wvmPlanChannelTailKeydown(
        event.defaultPrevented,
        event.metaKey,
        event.ctrlKey,
        event.altKey,
        event.isComposing,
        event.key,
        shouldIgnoreChannelTailKeydown(event.target),
      );
      if (action === "open_printable") {
        event.preventDefault();
        openTailDraft({ channelId, initialBody: event.key, initialDirty: true });
      } else if (action === "open_ime") {
        openTailDraft({ channelId });
      }
    };
    const onDragOver = (event: DragEvent) => {
      if (!event.dataTransfer?.types?.includes("Files")) return;
      event.preventDefault();
    };
    const onDrop = (event: DragEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("[data-live-block-editor]")) return;
      const files = extractTransferFiles(event.dataTransfer);
      if (files.length === 0) return;
      event.preventDefault();
      attachFilesToChannelTail(channelId, files);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [
    activeSurfaceChannel,
    attachFilesToChannelTail,
    canUseSelectedChannel,
    deletingChannel,
    inlineDraftActive,
    isMainDraftChannel,
    mainDesktopDocumentTailEligible,
    openTailDraft,
    timelineLoading,
    unifiedTailDraftOpen,
    workspaceSearchOpen,
  ]);

  // Channel-level clipboard image/file paste & window drag-and-drop sink when viewing a channel:
  // even when the tail editor is hidden at rest, pressing ⌘V or dropping files opens the tail editor with those files.
  const channelMediaIntakeActive = wvm.wvmPlanChannelMediaIntakeActive(
    view,
    Boolean(selectedChannel),
    canUseSelectedChannel,
    composingConversation,
    timelineLoading,
    isMainDraftChannel,
    Boolean(currentSpace),
    Boolean(token),
    workspaceSearchOpen,
    Boolean(deletingChannel),
  );
  useEffect(() => {
    if (!channelMediaIntakeActive || typeof window === "undefined") return;
    const channelId = selectedChannel?.id ?? null;
    const onPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(
          "input, textarea, select, [contenteditable='true'], [role='textbox'], [role='dialog'], [role='alertdialog']",
        )
      ) {
        return;
      }
      if (document.querySelector("[role='dialog'], [role='alertdialog']")) return;
      const deliver = (files: File[]) => {
        if (files.length === 0) return;
        if (isMainDraftChannel) {
          attachFilesToDraftFlow(files);
        } else if (channelId) {
          attachFilesToChannelTail(channelId, files);
        }
      };
      const files = extractTransferFiles(event.clipboardData);
      if (files.length > 0) {
        event.preventDefault();
        deliver(files);
        return;
      }
      const bridge = getDesktopBridge();
      if (!bridge?.getClipboardImages || !shouldQueryNativeClipboardImages(event.clipboardData)) {
        return;
      }
      event.preventDefault();
      void readNativeClipboardImageFiles(bridge).then(({ files: nativeFiles }) => {
        deliver(nativeFiles);
      });
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [attachFilesToChannelTail, attachFilesToDraftFlow, channelMediaIntakeActive, isMainDraftChannel, selectedChannel]);
  const openComposerApps = useStableCallback((spaceId: string) => openAppsForSpace(spaceId));
  const handleDocumentComposeMention = useStableCallback((mention: string) => {
    const existing = selectedChannel ? readActiveTailDraftBody(selectedChannel.id) : "";
    const inserted = wvm.wvmPlanComposeMentionInsert(existing, mention);
    openTailDraft({ initialBody: inserted.nextBody, initialDirty: inserted.initialDirty });
  });
  const handleDocumentMentionSender = useStableCallback((message: { senderMention?: string; author: string }) => {
    const raw = (message.senderMention || message.author || "").trim();
    if (!raw) return;
    handleDocumentComposeMention(raw);
  });
  const handleDocumentPrefillCommand = useStableCallback((commandPrefix: string) => {
    const existing = selectedChannel ? readActiveTailDraftBody(selectedChannel.id) : "";
    const inserted = wvm.wvmPlanPrefillCommandInsert(existing, commandPrefix);
    openTailDraft({ initialBody: inserted.nextBody, initialDirty: inserted.initialDirty });
  });
  const commitInlineDocumentBlock = useStableCallback((input: InlineBlockCommitInput): Promise<string | null> => {
    const targetChannel =
      (input.channelId
        ? channelsRef.current.find((candidate) => candidate.id === input.channelId)
        : undefined)
      ?? selectedChannel;
    const canUseTarget = targetChannel
      ? (targetChannel.id === selectedChannel?.id ? canUseSelectedChannel : true)
      : false;
    if (!targetChannel || !canUseTarget) return Promise.resolve(null);
    const trimmed = input.body.trim();
    const attachments = input.attachments ? [...input.attachments] : [];
    if (!trimmed && attachments.length === 0) return Promise.resolve(null);
    const sendWithSnapshot = (snapshot: ReturnType<typeof buildNewConversationSendSnapshotSync>["snapshot"]) => (
      sendChannelMessage(undefined, {
        ...snapshot,
        ...(input.afterMessageId ? { afterMessageId: input.afterMessageId } : {}),
        ...(input.underMessageId ? { underMessageId: input.underMessageId } : {}),
        ...(input.replyTarget !== undefined ? { replyTarget: input.replyTarget } : {}),
        ...(input.clientMessageId ? { clientMessageId: input.clientMessageId } : {}),
        ...(input.silentPending ? { silentPending: true } : {}),
      }).then((id) => id ?? null)
    );
    const { snapshot } = buildNewConversationSendSnapshotSync({
      channelId: targetChannel.id,
      body: input.body,
      ...(input.rawText !== undefined ? { rawText: input.rawText } : {}),
      attachments,
      launch: input.launch,
    });
    return sendWithSnapshot(snapshot);
  });
  const uploadInlineDocumentImage = useStableCallback(async (
    file: File,
    options?: DocumentAttachmentUploadOptions,
  ): Promise<ChannelAttachment | null> => {
    if (!token) return null;
    if (mainSurfaceTarget.kind === "draft_new_flow") {
      if (!currentSpace) return null;
      return await uploadDocumentAttachment(spaceVisibilityScope(currentSpace.id), token, file, options);
    }
    if (!activeSurfaceChannel || !canUseSelectedChannel) return null;
    const scope = channelVisibilityScope({
      mode: activeSurfaceChannel.mode,
      channelId: activeSurfaceChannel.id,
      spaceId: activeSurfaceChannel.spaceId,
    });
    return await uploadDocumentAttachment(scope, token, file, { ...options, documentChannelId: activeSurfaceChannel.id });
  });
  const selectedChannelIdForMentions = activeSurfaceChannel?.id ?? null;
  const selectedChannelPresence = selectedChannelIdForMentions
    ? model.realtimeChannels.get(selectedChannelIdForMentions)?.presence
    : undefined;
  const inlineMentionCandidates = useMemo(() => {
    if (!selectedChannelIdForMentions) return [];
    const built = wvm.wvmBuildInlineMentionCandidates(
      channelPresenceInstances(selectedChannelPresence).map((inst) => ({
        id: inst.id,
        agentName: inst.agentName ?? undefined,
        label: inst.label ?? undefined,
        harness: inst.registration?.harness ?? undefined,
        channelInstanceId: inst.channelInstanceId ?? undefined,
      })),
      (currentSpace?.members ?? []).map((member) => ({
        userId: member.userId,
        name: member.name ?? undefined,
        handle: member.handle ?? undefined,
      })),
    );
    return built.map((item) => ({
      kind: item.kind as "agent" | "user",
      id: item.id,
      token: item.token,
      label: item.label,
      ...(item.detail ? { detail: item.detail } : {}),
      face: item.kind === "agent"
        ? ({ kind: "agent", name: item.label, harness: item.harness ?? null, id: item.id } as FaceOf)
        : ({ kind: "user", id: item.id, name: item.label } as FaceOf),
    }));
  }, [selectedChannelIdForMentions, selectedChannelPresence, currentSpace?.members]);
  const composerChannelRef = useRef<typeof selectedChannel>(null);
  const composerSelectedChannel = (() => {
    if (!selectedChannel) {
      composerChannelRef.current = null;
      return null;
    }
    if (sameComposerChannelMetadata(composerChannelRef.current, selectedChannel)) {
      return composerChannelRef.current;
    }
    composerChannelRef.current = selectedChannel;
    return selectedChannel;
  })();
  const liveBlockCompletionContext = useMemo<LiveBlockCompletionContext>(
    () => ({
      channel: isMainDraftChannel ? null : composerSelectedChannel,
      space: currentSpace,
      token: token ?? null,
      workspaces: projects,
      localContext: localMentionContext,
      enabled: isMainDraftChannel ? Boolean(currentSpace) : Boolean(composerSelectedChannel && canUseSelectedChannel),
      instanceTargetScope: isMainDraftChannel ? "none" : "channel",
      onOpenAppsForSpace: openComposerApps,
      onEditHarnessProfile: openHarnessProfile,
    }),
    [isMainDraftChannel, composerSelectedChannel, currentSpace, token, projects, localMentionContext, canUseSelectedChannel, openComposerApps, openHarnessProfile],
  );
  // A missing guide follows setup, wherever setup renders. Only a missing
  // setup needs the document header. Never infer either step from its title.
  const welcomeSpace = selectedChannel?.metadata?.welcome === true && canUseSelectedChannel
    && historyRenderAuthorized && !historyError && !isMainDraftChannel && !companion
    ? selectedChannel.spaceId : null;
  const welcomeStages = useMemo(() => welcomeSpace ? new Set(timeline.map(item =>
    !item.recalledAt && item.provenance === "system_fact" ? onboardingStageOf(item.metadata) : null,
  )) : null, [welcomeSpace, timeline]);
  const missingWelcomeSetup = welcomeStages?.has("bring-agents") === false;
  const missingWelcomeGuide = welcomeStages?.has("agents-in") === false;
  // Both the stored welcome step and its recovery UI need the same answer.
  // A partial catalog cannot establish that the viewer has no Flow yet.
  const startFirstFlow = canCreateChannel && welcomeSpace && welcomeSpace === currentSpaceId && channelsLoaded && startupRootPage.complete
    && !spaceChannels.some(channel => channel.createdBy === user?.id && channel.metadata?.welcome !== true
      && channel.metadata?.createdBy !== "agent" && !isSpaceDreamChannel(channel))
    ? startNewConversation : undefined;
  const documentComposeActionsContext = useMemo<DocumentComposeActionsContextValue>(
    () => ({
      commitInlineBlock: commitInlineDocumentBlock,
      uploadInlineImage: uploadInlineDocumentImage,
      onStartFlow: startFirstFlow,
      recoverWelcomeGuide: missingWelcomeGuide,
    }),
    [commitInlineDocumentBlock, uploadInlineDocumentImage, startFirstFlow, missingWelcomeGuide],
  );
  const documentComposeContext = useMemo<DocumentComposeContextValue>(
    () => ({
      completion: liveBlockCompletionContext,
      commitInlineBlock: commitInlineDocumentBlock,
      uploadInlineImage: uploadInlineDocumentImage,
      mentionCandidates: inlineMentionCandidates,
      onOpenInternalAppLink: handleTimelineOpenInternalAppLink,
    }),
    [liveBlockCompletionContext, commitInlineDocumentBlock, uploadInlineDocumentImage, inlineMentionCandidates, handleTimelineOpenInternalAppLink],
  );
  /* The same holds for the header, the details, the rail and the search
     dialog: each is memoized, and a shell render that changes nothing of
     theirs gives them the same handlers, so it passes them by. */
  const renameSelectedChannel = useStableCallback((name: string) => {
    if (selectedChannel) void renameChannel(selectedChannel.id, name);
  });
  const changeSelectedVisibility = useStableCallback((mode: Parameters<typeof updateChannelVisibility>[1]) => {
    if (selectedChannel) void updateChannelVisibility(selectedChannel, mode);
  });
  const openSelectedChannelDeletion = useStableCallback(() => {
    if (selectedChannel) { closeMobileChannelDetails(); setDeletingChannel(selectedChannel); }
  });
  const channelDeleted = useStableCallback((id: string) => {
    setDeletingChannel(null);
    forgetDeletedChannel(id);
  });
  const canDeleteSelectedChannel = Boolean(selectedChannel && spaces.some(space => space.id === selectedChannel.spaceId &&
    ["owner", "admin"].includes(transferSpaceRole(space, user?.id ?? "") ?? "")));
  const [mobileDetailsOverlayMode, setMobileDetailsOverlayMode] = useState<"details" | "collaborators">("details");
  const inspectorOpenedOverlayRef = useRef(false);
  const openMobileDetailsOverlay = useStableCallback(() => {
    inspectorOpenedOverlayRef.current = false;
    setMobileDetailsOverlayMode("details");
    openMobileChannelDetails();
  });
  const openMobileCollaboratorsOverlay = useStableCallback(() => {
    inspectorOpenedOverlayRef.current = false;
    setMobileDetailsOverlayMode("collaborators");
    openMobileChannelDetails();
  });
  const ensureDetailsVisibleForInspector = useStableCallback(() => {
    const canDockNow = !companion && isDesktopDetailsRailViewport;
    if (canDockNow) return;
    if (!mobileChannelDetailsOpen) {
      inspectorOpenedOverlayRef.current = true;
      setMobileDetailsOverlayMode("details");
      openMobileChannelDetails();
    }
  });
  const dismissInspectorOverlay = useStableCallback(() => {
    if (inspectorOpenedOverlayRef.current) {
      inspectorOpenedOverlayRef.current = false;
      closeMobileChannelDetails();
    }
  });
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(min-width: 1280px)");
    const syncViewport = () => setIsDesktopDetailsRailViewport(query.matches);
    syncViewport();
    query.addEventListener("change", syncViewport);
    return () => query.removeEventListener("change", syncViewport);
  }, []);
  useEffect(() => {
    if (!isDesktopDetailsRailViewport || !mobileChannelDetailsOpen || view !== "messages") return;
    closeMobileChannelDetails();
  }, [closeMobileChannelDetails, isDesktopDetailsRailViewport, mobileChannelDetailsOpen, view]);
  const sendSelectedChannelCommand = useStableCallback(async (body: string): Promise<void> => {
    await sendChannelMessage({ body });
  });
  const runSelectedChannelCommand = useStableCallback((body: string) => {
    void sendSelectedChannelCommand(body);
  });
  const manageSelectedApps = useStableCallback(() => {
    if (selectedChannel) openAppsForSpace(selectedChannel.spaceId);
  });
  const closeDetailsOverlay = useStableCallback(closeMobileChannelDetails);
  const selectSearchChannel = useStableCallback((channelId: string) => navigateToChannel(channelId));
  const selectSearchMessage = useStableCallback((channelId: string, messageId: string) =>
    navigateToChannel(channelId, messageId));
  const selectSearchPage = useStableCallback((pageId: string, blockId?: string | null) => {
    openPageAt(pageId, blockId);
    setWorkspaceSearchOpen(false);
  });
  const selectSearchMember = useStableCallback((userId: string, spaceId?: string) => {
    openHumanProfile(userId, spaceId);
    setWorkspaceSearchOpen(false);
  });
  const changeSearchView = useStableCallback((nextView: Parameters<typeof changeAppView>[0]) => {
    changeAppView(nextView);
    setWorkspaceSearchOpen(false);
  });
  const cancelSearch = useStableCallback(() => setWorkspaceSearchOpen(false));
  const changeRailView = useStableCallback(changeAppView);
  const openOwnProfile = useStableCallback(() => openHumanProfile());
  const logOut = useStableCallback(() => void logoutAndClearDeviceData().catch(() => undefined));
  const reportIssue = useStableCallback(openIssueReport);
  const installUpdateFromRail = useStableCallback(() => requestDesktopUpdateInstall());
  /* The conversation list is memoized: its handlers stay the same object and
     act on what the shell holds when they are called. */
  const renameSidebarSpace = useStableCallback((spaceId: string, name: string) => void renameSpace(spaceId, name));
  const dismissSidebarError = useStableCallback(() => setError(null));
  const dismissSidebarSpacesError = useStableCallback(() => setSpacesError(null));
  const dismissTimelineError = useStableCallback(() => setHistoryError(null));
  const manageSidebarSpaces = useStableCallback(() => changeAppView("team"));
  const toggleSidebarPin = useStableCallback((channelId: string) => toggleChannelPinned(channelId));
  const markSidebarDone = useStableCallback((channelId: string) => void markChannelResponded(channelId));
  const selectSidebarSpace = useStableCallback(selectSpace);
  const copySidebarChannelLink = useStableCallback((channel: Parameters<typeof copyChannelLink>[0]) => copyChannelLink(channel));
  const selectSidebarChannel = useStableCallback((
    channelId: string,
    messageId?: string,
    options?: { readonly sequence?: number; readonly includeUrlHash?: boolean },
  ) => {
    if (
      !channelsRef.current.some((row) => row.id === channelId)
      && cachedCatalogChannels.some((row) => row.id === channelId)
    ) {
      openProvisionalChannel(channelId);
    }
    requestChannelNavigation(channelId, messageId, options);
  });
  const cancelDesktopUpdate = useStableCallback(() => setDesktopUpdateConfirmOpen(false));
  const confirmDesktopUpdate = useStableCallback(() => {
    setDesktopUpdateConfirmOpen(false);
    void installDesktopUpdate();
  });
  // The resize handle's context: one value while the width and the drag are the same.
  const listColumnResize = useMemo(() => ({
    width: desktopSidebarWidth,
    resizing: resizingDesktopSidebar,
    startResize: startDesktopSidebarResize,
    onKeyDown: handleDesktopSidebarResizeKey,
  }), [desktopSidebarWidth, handleDesktopSidebarResizeKey, resizingDesktopSidebar, startDesktopSidebarResize]);
  const ownMember = user ? currentSpace?.members.find((member) => member.userId === user.id) : undefined;
  const railProfile = useMemo(() => user ? humanProfileFromSpaceMember(user, ownMember) : null, [ownMember, user]);
  const railUpdateControl = useMemo(() => desktopBridge ? (
    <DesktopUpdateRailButton status={desktopUpdateStatus} onInstall={installUpdateFromRail} />
  ) : undefined, [desktopBridge, desktopUpdateStatus, installUpdateFromRail]);

  // How long this start took for the person (lib/startup-timing.ts): each
  // stage the first time it is reached, sent once the list has settled.
  const startedWarmRef = useRef(false);
  useEffect(() => {
    if (cachedCatalogChannels.length > 0) startedWarmRef.current = true;
  }, [cachedCatalogChannels.length]);
  useEffect(() => {
    if (user) markStartup("signedIn");
  }, [user]);
  const listReached = channels.length > 0 || cachedCatalogChannels.length > 0;
  useEffect(() => {
    if (listReached) markStartup("list");
  }, [listReached]);
  useEffect(() => {
    if (timeline.length > 0) markStartup("messages");
  }, [timeline.length]);
  // Overlap returning native shells and deep-linked browser routes with sign-in
  // and warm pre-started sessions so the lazy timeline chunk never serializes
  // behind IDB / session admission.
  useEffect(() => {
    if (routeInfo.view === "messages" && (desktopBridge || routeInfo.channelKey || routeInfo.legacyChannelId || selectedChannelId)) {
      void loadTimeline().catch(() => undefined);
    }
  }, [desktopBridge, routeInfo.channelKey, routeInfo.legacyChannelId, routeInfo.view, selectedChannelId]);
  // Warm the lazy ProseMirror/Yjs editor chunks immediately when actively
  // composing a new flow, or 120 ms after post-startup frame settlement once an
  // interactive conversation is open so editor compilation finishes well after
  // `entry -> visible` (~45 ms) and well before the user's first channel switch.
  const hasSelectedChannelId = Boolean(selectedChannelId);
  useEffect(() => {
    const schedule = wvm.wvmPlanEditorPreloadSchedule(
      composingConversation,
      startupBackgroundReady,
      hasSelectedChannelId,
      timelineLoading,
      isMobileViewport,
    );
    if (schedule.mode === "raf_timeout") {
      let timer: number | null = null;
      const raf = window.requestAnimationFrame(() => {
        timer = window.setTimeout(() => {
          timer = null;
          void preloadLiveBlockEditor();
        }, schedule.delayMs);
      });
      return () => {
        window.cancelAnimationFrame(raf);
        if (timer !== null) window.clearTimeout(timer);
      };
    }
    if (schedule.mode === "none") return;
    const warm = () => { void preloadLiveBlockEditor(); };
    const idleApi = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (idleApi.requestIdleCallback) {
      const id = idleApi.requestIdleCallback(warm, { timeout: 1_500 });
      return () => { idleApi.cancelIdleCallback?.(id); };
    }
    const timer = window.setTimeout(warm, schedule.delayMs);
    return () => window.clearTimeout(timer);
  }, [composingConversation, hasSelectedChannelId, isMobileViewport, startupBackgroundReady, timelineLoading]);
  const startupReportDelayMs = wvm.wvmPlanStartupReportDelayMs(
    Boolean(selectedChannelId),
    resolvingConversation,
    timelineLoading,
    Boolean(historyError),
    STARTUP_REPORT_SETTLE_MS,
  );
  useEffect(() => {
    if (!token || !listReached) return;
    const timer = window.setTimeout(
      () => reportStartupTiming(token, startedWarmRef.current ? "warm" : "cold"), startupReportDelayMs);
    return () => window.clearTimeout(timer);
  }, [token, listReached, startupReportDelayMs]);

  const searchChannelId = view === "messages" && selectedChannel && !composingConversation ? selectedChannel.id : null;
  const searchChannelLabel = view === "messages" && selectedChannel && !composingConversation ? channelTitle(selectedChannel) : null;
  const searchCurrentChannel = useMemo(
    () => (searchChannelId && searchChannelLabel ? { id: searchChannelId, label: searchChannelLabel } : null),
    [searchChannelId, searchChannelLabel],
  );

  const handleOpenSelectedTailDraft = useStableCallback((files?: readonly File[]) => {
    if (selectedChannel?.id) openTailDraft({ channelId: selectedChannel.id, initialFiles: files });
  });
  const activeTailDraft = activeSurfaceChannel && tailDraftState?.channelId === activeSurfaceChannel.id ? tailDraftState : null;
  const tailStateVm = wvm.wvmPlanTimelineTailState({
    awaitingOpeningMemory: model.awaitingOpeningMemory, resolvingConversation, loadingWorkspace,
    hasSelectedChannel: Boolean(selectedChannel), hasSelectedChannelId: Boolean(selectedChannelId),
    timelineLength: timeline.length, renderableHistoryLength: renderableHistory.length,
    hasThreadRootMessage: Boolean(selectedThreadRootContext?.message), channelCount: channels.length, catalogPending,
    hasHistoryError: Boolean(historyError), loadingHistory, historyRenderAuthorized, isMobileViewport,
    isCompanion: Boolean(companion), isInlinePopover: inlinePopover, view,
    hasActiveSurfaceChannel: Boolean(activeSurfaceChannel), canUseSelectedChannel, showSpaceAgentSetup, showSpaceFirstTask,
    surfaceKind: mainSurfaceTarget.kind, unifiedTailDraftOpen, inlineInsertOpen: inlineDraftState.insertOpen,
    workspaceSearchOpen, hasActiveTailDraft: Boolean(activeTailDraft),
  });
  const unifiedDocumentTail = tailStateVm.unifiedDocumentTail;
  const showTailSlot = tailStateVm.showTailSlot;
  const tailDraftKey = surfaceTailDraftKey(mainSurfaceTarget, activeTailDraft?.seed ?? -endGeneration);

  // Clear active-session bound tail tracking when the channel changes or another message arrives below,
  // so selecting text on a webpage after a reply or card reopen always starts a fresh tail block.
  const latestTimelineMessageId = timeline.length > 0 ? timeline[timeline.length - 1]?.messageId ?? null : null;
  useEffect(() => {
    if (!tailActiveBoundBlockIdRef.current) return;
    if (latestTimelineMessageId && latestTimelineMessageId !== tailActiveBoundBlockIdRef.current) {
      tailActiveBoundBlockIdRef.current = null;
    }
  }, [latestTimelineMessageId]);
  useEffect(() => {
    const activeBoundId = tailActiveBoundBlockIdRef.current;
    if (
      activeBoundId
      && selectedChannel?.id
      && boundTailChannelByBlockIdRef.current.get(activeBoundId) === selectedChannel.id
    ) {
      return;
    }
    tailActiveBoundBlockIdRef.current = null;
    clearTailDraftOutbox();
  }, [clearTailDraftOutbox, selectedChannel?.id]);

  // Subscribe to transient in-memory staged quotes from the inline card shell.
  const isDraftMainSurfaceRef = useRef(false);
  isDraftMainSurfaceRef.current = mainSurfaceTarget.kind === "draft_new_flow";
  const newConversationTitleBodyRef = useRef("");
  newConversationTitleBodyRef.current = newConversationTitleBody;
  useEffect(() => {
    if (!inlinePopover) return;
    return subscribeEmbedStageQuote({
      onStage: (quote) => {
        const isDraft = isDraftMainSurfaceRef.current;
        const channelId = isDraft ? null : selectedChannelIdRef.current;
        const boundId = tailActiveBoundBlockIdRef.current;
        const hasTypedText = isDraft
          ? newConversationTitleBodyRef.current.trim().length > 0
          : Boolean(
              channelId
              && suppressedTailClientIds.size === 0
              && readActiveTailDraftBody(channelId).trim().length > 0,
            );
        const lastRowId = timeline.length > 0 ? timeline[timeline.length - 1]?.messageId ?? null : null;
        const plan = wvm.wvmPlanStageQuote({
          isDraft,
          hasChannelId: Boolean(channelId),
          canUseSelectedChannel,
          hasTypedText,
          hasBoundBlockId: Boolean(boundId),
          boundMatchesLastRowOrNoLastRow: !lastRowId || lastRowId === boundId,
          previousPosition: stagedQuoteRef.current?.position,
          tailDraftMatchesChannel: Boolean(channelId && tailDraftState?.channelId === channelId),
          hasSuppressedTailClientIds: suppressedTailClientIds.size > 0,
        });
        if (plan.materializeLead) tailMaterializeLeadRef.current?.();
        setStagedQuote({ ...quote, position: plan.position as "before" | "after", hostSelectionActive: true });
        announceEmbedQuoteState("staged", quote.id);
        if (plan.openTailDraft && channelId) {
          openTailDraft({ channelId });
        } else if (plan.scrollToBottom) {
          scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
        }
      },
      onUnstage: (options) => {
        const soft = options?.soft === true;
        const hadBoundBlock = tailActiveBoundBlockIdRef.current !== null || suppressedTailClientIds.size > 0;
        const isDraft = isDraftMainSurfaceRef.current;
        const channelId = selectedChannelIdRef.current;
        const hasTypedText = isDraft
          ? newConversationTitleBodyRef.current.trim().length > 0
          : Boolean(channelId && readActiveTailDraftBody(channelId).trim().length > 0);
        setStagedQuote(null);
        inlineEngagedRef.current = false;
        setInlineEngaged(false);
        resetInlineEditingRef.current?.();
        const plan = wvm.wvmPlanUnstageQuote({
          soft,
          hasBoundBlock: hadBoundBlock,
          isDraft,
          hasChannelId: Boolean(channelId),
          hasTypedText,
        });
        if (plan.clearBoundAndOutbox) {
          if (!soft) tailActiveBoundBlockIdRef.current = null;
          clearTailDraftOutbox();
        }
        if (plan.releaseBoundSession) {
          releaseTailInsertClientId();
          newConversationCreatedChannelRef.current = null;
          newConversationCreateRef.current = null;
          setDraftChannelSession(null);
        }
        if (plan.clearChannelDraftAndDismiss && channelId) {
          clearTailDraftText(channelId);
          dismissTailDraft(channelId);
        }
        if (plan.clearNewConversationDraft) {
          setNewConversationDraft("");
          setNewConversationTitleBody("");
        }
        if (plan.dismissEmptyChannelTail && channelId) {
          dismissTailDraft(channelId);
        }
      },
      onHostSelectionCleared: () => {
        setStagedQuote((current) => (current ? { ...current, hostSelectionActive: false } : null));
      },
    });
  }, [
    canUseSelectedChannel,
    clearTailDraftOutbox,
    clearTailDraftText,
    dismissTailDraft,
    inlinePopover,
    messagesEndRef,
    openTailDraft,
    readActiveTailDraftBody,
    releaseTailInsertClientId,
    selectedChannelIdRef,
    suppressedTailClientIds.size,
    tailDraftState?.channelId,
    timeline,
    timelineScrollRef,
  ]);

  // Hydrate the tail slot when `stage-quote` arrived before `selectedChannel` finished loading.
  useEffect(() => {
    if (!inlinePopover || !stagedQuote || stagedQuote.position !== "before") return;
    if (!selectedChannel?.id || !canUseSelectedChannel) return;
    if (tailDraftState?.channelId !== selectedChannel.id && suppressedTailClientIds.size === 0) {
      openTailDraft({ channelId: selectedChannel.id });
    } else {
      scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
    }
  }, [
    canUseSelectedChannel,
    inlinePopover,
    messagesEndRef,
    openTailDraft,
    selectedChannel?.id,
    stagedQuote,
    suppressedTailClientIds.size,
    tailDraftState?.channelId,
    timelineScrollRef,
  ]);

  // Notify the inline card shell when the tail LiveBlockEditor is ready for focus/early-input handoff,
  // and flush any buffered early keystrokes once mounted.
  const inlineTailEditorMounted = tailStateVm.inlineTailEditorMounted;
  useEffect(() => {
    if (!inlinePopover) return;
    if (!inlineTailEditorMounted) {
      announceEmbedComposerReady(false);
      return;
    }
    let cancelled = false;
    const flushPendingAndAnnounce = () => {
      if (cancelled) return;
      const slot = timelineScrollRef.current?.querySelector('[data-testid="document-tail-slot"]');
      if (!tailSeedEarlyInputRef.current || !slot || slot.closest("[data-pending-inline-host]")) {
        window.requestAnimationFrame(flushPendingAndAnnounce);
        return;
      }
      if (pendingEarlyInputRef.current.length > 0) {
        const queued = pendingEarlyInputRef.current.map((item) => item.text).join("");
        const shouldFocus = pendingEarlyInputRef.current.some((item) => item.focus);
        pendingEarlyInputRef.current = [];
        tailSeedEarlyInputRef.current(queued, shouldFocus);
      }
      announceEmbedComposerReady(true);
    };
    flushPendingAndAnnounce();
    return () => {
      cancelled = true;
      announceEmbedComposerReady(false);
    };
  }, [inlinePopover, inlineTailEditorMounted, tailDraftKey, timelineScrollRef]);

  // Report natural content height to InlineThreadCard (independent of clientHeight) so the card
  // fits short conversations without empty stretch, and keep the staged quote visible while streaming.
  useEffect(() => {
    if (!inlinePopover) return;
    const scrollRoot = timelineScrollRef.current;
    if (!scrollRoot) return;
    let rafId = 0;
    let lastReported = 0;
    // Track the reader's position before content grows. A single reply can
    // add more than a screenful, and iframe/Virtuoso resizes can clamp scrollTop
    // downward without user input; only disengage on an actual upward user scroll.
    let followQuote = true;
    let lastScrollTop = scrollRoot.scrollTop;
    let lastUserScrollGestureAt = 0;
    const markUserScrollGesture = () => {
      lastUserScrollGestureAt = Date.now();
    };
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY < 0) lastUserScrollGestureAt = Date.now();
    };
    const onScroll = () => {
      const currentScrollTop = scrollRoot.scrollTop;
      followQuote = wvm.wvmUpdateInlineQuoteFollow(
        followQuote,
        isTimelineNearBottom(scrollRoot),
        currentScrollTop,
        lastScrollTop,
        Date.now() - lastUserScrollGestureAt,
      );
      lastScrollTop = currentScrollTop;
    };
    const report = () => {
      rafId = 0;
      const root = timelineScrollRef.current;
      const endEl = messagesEndRef.current;
      if (!root || !endEl) return;
      // The sticky opening preview is not in document coordinates. Measure
      // the real footer (including its padding) once the portal moves there.
      if (root.querySelector(".app-message-timeline-opening-tail")) return;
      const naturalHeight = Math.ceil(endEl.getBoundingClientRect().bottom - root.getBoundingClientRect().top + root.scrollTop);
      const heightPlan = wvm.wvmPlanInlineHeightReport(
        naturalHeight,
        lastReported,
        Boolean(stagedQuoteRef.current),
        followQuote,
        root.scrollHeight,
        root.scrollTop,
        root.clientHeight,
      );
      if (heightPlan.shouldReportHeight) {
        lastReported = naturalHeight;
        announceEmbedContentHeight(naturalHeight);
      }
      if (heightPlan.shouldScrollFollow) {
        scrollTimelineToBottom(root, endEl);
        lastScrollTop = root.scrollTop;
      }
    };
    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(report);
    };
    schedule();
    const stopContentResize = observeTimelineContentResize(scrollRoot, schedule);
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    ro?.observe(scrollRoot);
    if (messagesEndRef.current) ro?.observe(messagesEndRef.current);
    const mo = typeof MutationObserver === "function" ? new MutationObserver(schedule) : null;
    mo?.observe(scrollRoot, { childList: true, subtree: true, characterData: true });
    scrollRoot.addEventListener("wheel", onWheel, { passive: true });
    scrollRoot.addEventListener("touchmove", markUserScrollGesture, { passive: true });
    scrollRoot.addEventListener("pointerdown", markUserScrollGesture, { passive: true });
    scrollRoot.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scrollRoot.removeEventListener("wheel", onWheel);
      scrollRoot.removeEventListener("touchmove", markUserScrollGesture);
      scrollRoot.removeEventListener("pointerdown", markUserScrollGesture);
      scrollRoot.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
      stopContentResize();
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [inlinePopover, mainSurfaceTarget.kind, messagesEndRef, selectedChannel?.id, showTailSlot, stagedQuote?.id, timelineScrollRef]);
  const selectedChannelSummary = selectedChannel?.summary;
  const hasSelectedChannel = Boolean(selectedChannel);
  const handleOpenFlowOverview = useStableCallback(() => openPage(OVERVIEW_PAGE_ID));
  const openPlacedMemoryPage = useStableCallback((pageId: string, blockId?: string | null, focusTexts?: readonly string[]) => {
    openPageAt(pageId, blockId, focusTexts?.length ? { focusTexts } : undefined);
  });
  const selectedChannelIdForHeader = selectedChannel?.id ?? null;
  // A disabled Space (or an older catalog without the hint) must never mount
  // a placement query. Match the Channel's Space even during navigation.
  const placementSpaceId = useMemo(
    () => spaces.find((space) => space.id === selectedChannel?.spaceId && space.blockPlacementsEnabled === true)?.id,
    [selectedChannel?.spaceId, spaces],
  );
  const placedMemorySlot = useMemo(
    () => (!companion && !isMainDraftChannel && selectedChannelIdForHeader && placementSpaceId && token ? (
      <FlowPlacedMemoryWindows
        spaceId={placementSpaceId}
        channelId={selectedChannelIdForHeader}
        token={token}
        canWriteFlow={canUseSelectedChannel}
        onOpenPage={openPlacedMemoryPage}
      />
    ) : undefined),
    [canUseSelectedChannel, companion, isMainDraftChannel, openPlacedMemoryPage, selectedChannelIdForHeader, placementSpaceId, token],
  );
  const userIdForWelcome = user?.id;
  const memoizedDocumentHeaderSlot = useMemo(() => {
    if (!welcomeSpace || !token || !userIdForWelcome || !missingWelcomeSetup) return placedMemorySlot;
    return <>
      <WelcomeRecovery key={welcomeSpace} guide={missingWelcomeGuide} spaceId={welcomeSpace}
        token={token} userId={userIdForWelcome} onStartFlow={startFirstFlow} />
      {placedMemorySlot}
    </>;
  }, [welcomeSpace, token, userIdForWelcome, placedMemorySlot, missingWelcomeSetup, missingWelcomeGuide, startFirstFlow]);
  const memoizedMobileHeaderSlot = useMemo(
    () => (!companion && hasSelectedChannel ? (
      <MobileChannelSummaryPlaque
        summary={selectedChannelSummary}
        onOpen={openMobileDetailsOverlay}
      />
    ) : undefined),
    [companion, hasSelectedChannel, openMobileDetailsOverlay, selectedChannelSummary],
  );
  const boundTailChannelByBlockIdRef = useRef<Map<string, string>>(new Map());
  const rememberBoundTailChannel = useCallback((blockId: string, channelId: string) => {
    const map = boundTailChannelByBlockIdRef.current;
    map.set(blockId, channelId);
    if (map.size > 32) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
  }, []);
  const commitDraftChannelFirstBlock = useStableCallback(async (
    body: string,
    meta: import("./lazy-live-block-editor").LiveBlockCommitMeta,
  ): Promise<import("./live-block-editor").LiveBlockOpeningReceipt | string | null> => {
    const trimmed = body.trim();
    const attachments = meta.attachments ? [...meta.attachments] : [];
    if (!trimmed && attachments.length === 0) return null;
    const seamlessBind = meta.reason === "pause" || meta.reason === "keepup" || meta.keepOpen === true;
    const preferredClientId = tailDraftOutboxIdRef.current;
    tailDraftOutboxIdRef.current = null;
    return runTailInsertCommit(
      seamlessBind,
      () => {
        // Keep the draft editor visually mounted across `ensureDraftConversation`
        // so explicit `Cmd+Enter` / blur never wipes a pasted image to an empty
        // editor while `POST /api/channels` is in flight; `setDraftChannelSession(null)`
        // batches with `activateCreatedConversation` + `setOutgoingMessages` below.
      },
      async ({ clientMessageId, silentPending }) => {
        const ch = await ensureDraftConversation(trimmed || attachments[0]?.name || "New conversation");
        newConversationCreatedChannelRef.current = ch;
        const held = openingSendRef.current;
        const replayed = held && held.clientMessageId === clientMessageId ? held : null;
        const snapshot = replayed?.snapshot ?? buildNewConversationSendSnapshotSync({
          channelId: ch.id,
          body,
          ...(meta.rawText !== undefined ? { rawText: meta.rawText } : {}),
          attachments,
          launch: meta.launch,
        }).snapshot;
        if (clientMessageId && !replayed) openingSendRef.current = { clientMessageId, snapshot, body, attachments };
        if (!silentPending) {
          setDraftChannelSession(null);
        }
        let firstSaveFailure: string | undefined;
        let firstSaveError: unknown;
        const committedId = await sendNewConversationMessage(ch, snapshot, {
          clientMessageId,
          ...(silentPending ? { deferChannelSwitch: true, silentPending: true } : {}),
          onFailure: (message, error) => {
            firstSaveFailure = message;
            firstSaveError = error;
          },
        });
        if (committedId) {
          openingSendRef.current = null;
          rememberBoundTailChannel(committedId, ch.id);
        } else {
          const described = firstSaveError !== undefined
            ? describeError(firstSaveError, "Couldn't save the new block")
            : null;
          const failPlan = wvm.wvmPlanDraftFirstSaveFailure(
            false,
            Boolean(silentPending),
            Boolean(described),
            Boolean(described?.requiresSignIn),
            Boolean(described?.retryable),
            firstSaveFailure,
          );
          if (failPlan.action === "rethrow_original") {
            throw firstSaveError;
          }
          if (failPlan.action === "throw_user_facing") {
            throw new UserFacingProblem(failPlan.userMessage, true);
          }
        }
        return committedId && replayed
          ? { blockId: committedId, body: replayed.body, attachments: replayed.attachments }
          : committedId;
      },
      true,
      preferredClientId,
    );
  });
  const handleDeleteTailBoundBlock = useStableCallback((blockId: string) => {
    const targetChannelId = wvm.wvmResolveBoundTailTargetChannel(
      boundTailChannelByBlockIdRef.current.get(blockId),
      newConversationCreatedChannelRef.current?.id,
      selectedChannelIdRef.current ?? undefined,
    );
    releaseTailInsertClientId(blockId);
    newConversationCreatedChannelRef.current = null;
    newConversationCreateRef.current = null;
    setDraftChannelSession(null);
    if (targetChannelId) dismissTailDraft(targetChannelId);
    handleTimelineRecall(
      resolveBoundTimelineItem(timeline, blockId, targetChannelId, `user:${user?.id ?? ""}`),
    );
  });

  const handleEditTailBoundBlock = useStableCallback((
    blockId: string,
    body: string,
    meta: import("./lazy-live-block-editor").LiveBlockCommitMeta,
  ) => {
    const targetChannelId = wvm.wvmResolveBoundTailTargetChannel(
      boundTailChannelByBlockIdRef.current.get(blockId),
      newConversationCreatedChannelRef.current?.id,
      selectedChannelIdRef.current ?? undefined,
    );
    return handleTimelineEdit(
      resolveBoundTimelineItem(timeline, blockId, targetChannelId, `user:${user?.id ?? ""}`),
      body,
      buildBoundEditOptions(meta),
    );
  });
  const renderTailSlot = useCallback((atDocumentEnd: boolean, onStartComment: LiveBlockEditorProps["onStartComment"], session?: LiveBlockEditorProps["crdtSession"]) => {
    if (!showTailSlot || mainSurfaceTarget.kind === "empty") return undefined;
    // Exhaustive binding split: in `draft_new_flow` no previous channel id exists
    // in the callback closure, making cross-channel writes/draft-leaks unrepresentable
    // while keeping the exact same `<LiveBlockEditor key={tailDraftKey}>` DOM node
    // across `draft_new_flow -> adopted_new_flow` promotion.
    const isDraftTarget = mainSurfaceTarget.kind === "draft_new_flow";
    const boundChannel = isDraftTarget ? null : mainSurfaceTarget.channel;
    const boundChannelId = boundChannel?.id ?? null;
    const initialDraft = boundChannelId
      ? composerDraftAtom.read(channelKey(boundChannelId))
      : { text: newConversationDraft, invocationDraft: undefined, attachments: undefined };
    const documentEnd = boundChannelId && session?.channelId === boundChannelId && !inlinePopover
      && !("replyTarget" in initialDraft && initialDraft.replyTarget) && mainSurfaceTarget.kind !== "adopted_new_flow";
    const activeStagedQuote = inlinePopover ? stagedQuote : null;
    const stagedLeadMarkdown = activeStagedQuote?.position === "before"
      ? discussionHead(activeStagedQuote.text, { label: activeStagedQuote.label, href: activeStagedQuote.href })
      : null;
    const stagedAppendMarkdown = activeStagedQuote?.position === "after"
      ? discussionHead(activeStagedQuote.text, { label: activeStagedQuote.label, href: activeStagedQuote.href })
      : null;
    const suppressInlineTailPresence = wvm.wvmShouldSuppressInlineTailPresence(
      inlinePopover,
      inlineEngaged,
      stagedLeadMarkdown !== null,
      tailActiveBoundBlockIdRef.current !== null,
    );
    return (
      <div className={companion ? undefined : DOCUMENT_COLUMN_CLASS_NAME}
        data-testid={documentEnd && atDocumentEnd && !unifiedTailDraftOpen ? "document-tail-trigger" : undefined}
        data-document-section={documentEnd ? "end" : undefined}>
        <div
          data-testid="document-tail-slot"
          data-staged-quote-hidden={activeStagedQuote?.position === "before" ? "true" : undefined}
          className={cn(companion ? "px-5" : MESSAGE_ROW_CLASS_NAME, DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME)}
        >
          <div className={MESSAGE_COLUMN_CLASS_NAME}>
            {isDraftTarget && newConversationError && (
              <ErrorSlip
                density="compact"
                className="mb-3"
                message={newConversationError}
                onDismiss={() => setNewConversationError(null)}
              />
            )}
            <LiveBlockEditor
              key={tailDraftKey}
              draftId={tailDraftKey}
              mode="insert"
              crdtSession={documentEnd && session && boundChannelId ? {
                ...session,
                appendAtTail: true,
                runAppend: (seamlessBind, append) => {
                  const key = channelKey(boundChannelId);
                  const submitted = composerDraftAtom.read(key);
                  const notify = session.captureAppend?.();
                  return runTailInsertCommit(
                    seamlessBind,
                    () => dismissTailDraft(boundChannelId),
                    async ({ clientMessageId }) => {
                      const blockId = await append(clientMessageId);
                      if (blockId) {
                        rememberBoundTailChannel(blockId, boundChannelId);
                        // The old socket can finish draining after another
                        // editor has opened a fresh draft in the same Flow.
                        if (composerDraftAtom.read(key) === submitted) clearTailDraftText(boundChannelId);
                        notify?.(blockId);
                      }
                      return blockId;
                    },
                  );
                },
              } : undefined}
              onStartComment={onStartComment}
              showAttachButton={atDocumentEnd ? "touch" : false}
              startsConversation={isDraftTarget}
              ariaLabel={tailStateVm.tailAriaLabel}
              placeholder={tailStateVm.tailPlaceholder}
              rotatingHint={tailStateVm.tailShowRotatingHint ? {
                active: true,
                commands: false,
                channels: channels.length > 0,
              } : undefined}
              // An empty Flow can finish mounting its editor after the
              // search panel opens. Leave keyboard input with the search.
              autoFocus={tailStateVm.tailAutoFocus}
              onFocusChange={inlinePopover ? (focused) => {
                if (focused) announceEmbedComposerFocused();
              } : undefined}
              suppressChannelPresence={suppressInlineTailPresence}
              stagedLeadMarkdown={stagedLeadMarkdown}
              onStagedLeadConsumed={inlinePopover ? handleStagedQuoteConsumed : undefined}
              stagedAppendMarkdown={stagedAppendMarkdown}
              onStagedAppendConsumed={inlinePopover ? handleStagedQuoteConsumed : undefined}
              onUserInputEngaged={inlinePopover ? markInlineEngaged : undefined}
              materializeLeadRef={inlinePopover ? tailMaterializeLeadRef : undefined}
              focusComposerRef={inlinePopover ? tailFocusRef : undefined}
              seedEarlyInputRef={inlinePopover ? tailSeedEarlyInputRef : undefined}
              onConfirmedDraftChange={inlinePopover && (boundChannel !== null || isDraftTarget)
                ? (fullBody) => {
                    bumpInlineEditingRef.current?.();
                    const outboxAction = wvm.wvmPlanInlineOutboxChange(
                      fullBody,
                      boundChannel !== null,
                      Boolean(currentSpaceId),
                    );
                    if (outboxAction === "clear") {
                      clearTailDraftOutbox();
                      return;
                    }
                    if (outboxAction === "noop") return;
                    const clientMessageId = tailDraftOutboxIdRef.current ?? crypto.randomUUID();
                    tailDraftOutboxIdRef.current = clientMessageId;
                    const browserPage = embedBrowserPage();
                    const metadata = browserPage ? browserPageMetadata(browserPage) : undefined;
                    if (outboxAction === "register_bound" && boundChannel !== null) {
                      announceEmbedOutboxRegister({
                        clientMessageId,
                        ...(user?.id ? { userId: user.id } : {}),
                        channelId: boundChannel.id,
                        spaceId: boundChannel.spaceId,
                        body: fullBody,
                        draftMutable: true,
                        ...(metadata ? { metadata } : {}),
                        ...(boundChannel.name ? { title: boundChannel.name } : {}),
                        ...(browserPage?.href ? { href: browserPage.href } : {}),
                      });
                    } else if (outboxAction === "register_draft" && currentSpaceId) {
                      const title = automaticConversationName(fullBody);
                      announceEmbedOutboxRegister({
                        clientMessageId,
                        ...(user?.id ? { userId: user.id } : {}),
                        spaceId: currentSpaceId,
                        channelCreate: {
                          requestKey: `draft-${clientMessageId}`,
                          spaceId: currentSpaceId,
                          name: title,
                          mode: newConversationMode,
                          memberName: user?.name || user?.email || "Human",
                          metadata: { autoName: true, createdBy: "chrome-extension" },
                        },
                        body: fullBody,
                        draftMutable: true,
                        ...(metadata ? { metadata } : {}),
                        title,
                        ...(browserPage?.href ? { href: browserPage.href } : {}),
                      });
                    }
                  }
                : undefined}
              onEmptyEnter={inlinePopover && (boundChannelId !== null || isDraftTarget) && stagedLeadMarkdown
                ? () => {
                    const sq = stagedQuoteRef.current;
                    if (!sq || sq.position !== "before") return false;
                    const quoteBody = discussionHead(sq.text, { label: sq.label, href: sq.href }).trimEnd();
                    handleStagedQuoteConsumed();
                    if (boundChannelId === null) {
                      void commitDraftChannelFirstBlock(quoteBody, { reason: "shortcut", launch: false });
                      return true;
                    }
                    void runTailInsertCommit(
                      false,
                      () => dismissTailDraft(boundChannelId),
                      ({ clientMessageId, silentPending }) => commitInlineDocumentBlock(
                        buildInlineBlockCommitInput(
                          quoteBody,
                          {},
                          {
                            channelId: boundChannelId,
                            ...(clientMessageId ? { clientMessageId } : {}),
                            ...(silentPending ? { silentPending: true } : {}),
                          },
                        ),
                      ),
                    );
                    return true;
                  }
                : undefined}
              initialBody={initialDraft.text}
              initialDraftAttachments={initialDraft.attachments}
              initialInvocationDraft={initialDraft.invocationDraft}
              initialCaret={isDraftTarget && !initialDraft.text ? { kind: "start" } : { kind: "end" }}
              initialDirty={Boolean(!isDraftTarget && activeTailDraft?.initialDirty)}
              initialFiles={isDraftTarget ? (pendingDraftFiles.length > 0 ? pendingDraftFiles : undefined) : activeTailDraft?.initialFiles}
              shouldCommitOnUnmount={() => (
                boundChannelId !== null
                && !composingConversationRef.current
              )}
              uploadHandleRef={tailUploadHandleRef}
              completion={liveBlockCompletionContext}
              mentionCandidates={inlineMentionCandidates}
              onBodyChange={boundChannelId === null
                ? (nextBody) => {
                    if (inlinePopover) bumpInlineEditingRef.current?.();
                    setNewConversationTitleBody(nextBody);
                  }
                : (nextBody, attachments) => {
                    if (inlinePopover) bumpInlineEditingRef.current?.();
                    if (tailActiveBoundBlockIdRef.current !== null) return;
                    composerDraftAtom.updateChannel(
                      channelKey(boundChannelId),
                      (current) => editText({ ...current, attachments }, nextBody),
                      { persist: "debounced" },
                    );
                  }}
              onInvocationDraftChange={boundChannelId === null
                ? undefined
                : (nextInvocationDraft) => {
                    composerDraftAtom.updateChannel(
                      channelKey(boundChannelId),
                      (current) => patchDraft(
                        nextInvocationDraft ? editText(current, nextInvocationDraft.body) : current,
                        { invocationDraft: nextInvocationDraft },
                      ),
                      { persist: "debounced" },
                    );
                  }}
              onUploadFile={uploadInlineDocumentImage}
              onUploadImage={uploadInlineDocumentImage}
              onCommit={boundChannelId === null
                ? async (body, meta) => await commitDraftChannelFirstBlock(body, meta)
                : async (body, meta) => {
                    const replyTarget = composerDraftAtom.read(channelKey(boundChannelId)).replyTarget ?? undefined;
                    const preferredClientId = tailDraftOutboxIdRef.current;
                    tailDraftOutboxIdRef.current = null;
                    const committedId = await runTailInsertCommit(
                      meta.reason === "pause" || meta.reason === "keepup" || meta.keepOpen === true,
                      () => dismissTailDraft(boundChannelId),
                      ({ clientMessageId, silentPending }) => commitInlineDocumentBlock(
                        buildInlineBlockCommitInput(body, meta, {
                          channelId: boundChannelId,
                          ...(replyTarget ? { replyTarget } : {}),
                          ...(clientMessageId ? { clientMessageId } : {}),
                          ...(silentPending ? { silentPending: true } : {}),
                        }),
                      ),
                      false,
                      preferredClientId,
                    );
                    if (committedId) rememberBoundTailChannel(committedId, boundChannelId);
                    return committedId;
                  }}
              onBindBlock={boundChannelId === null
                ? (blockId) => {
                    tailActiveBoundBlockIdRef.current = blockId;
                    clearTailDraftOutbox();
                    bindTailInsertBlock(blockId);
                    const createdChannel = newConversationCreatedChannelRef.current;
                    if (!createdChannel) return;
                    rememberBoundTailChannel(blockId, createdChannel.id);
                    // Adopt the created channel IN PLACE under the EXACT SAME
                    // `tailDraftKey` and mounted `<LiveBlockEditor>` so the
                    // contenteditable DOM node NEVER unmounts or interrupts IME.
                    setDraftChannelSession((current) => (
                      current ? { key: current.key, adoptedChannelId: createdChannel.id } : null
                    ));
                    activateCreatedConversation(createdChannel);
                  }
                : (blockId) => {
                    tailActiveBoundBlockIdRef.current = blockId;
                    clearTailDraftOutbox();
                    bindTailInsertBlock(blockId);
                    rememberBoundTailChannel(blockId, boundChannelId);
                    clearTailDraftText(boundChannelId);
                    if (inlinePopover && boundChannel) {
                      const page = embedBrowserPage();
                      announceEmbedPageThread({
                        path: `/app/${boundChannel.spaceId}/channels/${boundChannel.id}`,
                        title: boundChannel.name || page?.title || "",
                        href: page?.href ?? "",
                      });
                    }
                  }}
              onEditBoundBlock={handleEditTailBoundBlock}
              onDeleteBoundBlock={handleDeleteTailBoundBlock}
              onReleaseBoundBlock={(blockId) => {
                if (!blockId || tailActiveBoundBlockIdRef.current === blockId) {
                  tailActiveBoundBlockIdRef.current = null;
                }
                releaseTailInsertClientId(blockId || undefined);
                newConversationCreatedChannelRef.current = null;
                newConversationCreateRef.current = null;
                setDraftChannelSession(null);
              }}
              onCancel={boundChannelId === null
                ? () => {
                    tailActiveBoundBlockIdRef.current = null;
                    releaseTailInsertClientId();
                    const createdChannel = newConversationCreatedChannelRef.current;
                    newConversationCreatedChannelRef.current = null;
                    newConversationCreateRef.current = null;
                    setDraftChannelSession(null);
                    if (liveInsertNewConversationCancelAction(Boolean(createdChannel)) === "activate_created" && createdChannel) {
                      activateCreatedConversation(createdChannel);
                      return;
                    }
                    setComposingConversation(false);
                  }
                : () => {
                    tailActiveBoundBlockIdRef.current = null;
                    clearTailDraftOutbox();
                    releaseTailInsertClientId();
                    newConversationCreatedChannelRef.current = null;
                    newConversationCreateRef.current = null;
                    setDraftChannelSession(null);
                    if (inlinePopover && !composerDraftAtom.read(channelKey(boundChannelId)).text.trim()) {
                      if (stagedQuoteRef.current) {
                        const id = stagedQuoteRef.current.id;
                        setStagedQuote(null);
                        announceEmbedQuoteState("none", id);
                      }
                      dismissTailDraft(boundChannelId);
                      announceEmbedMinimize();
                      return;
                    }
                    dismissTailDraft(boundChannelId);
                  }}
              onMergeWithPrevious={boundChannelId === null
                ? () => false
                : (currentBody, boundBlockId) => {
                    const moved = timelineEditBridgeRef.current?.mergeTailWithLastCoEditable(currentBody, boundBlockId) ?? false;
                    if (moved) dismissTailDraft(boundChannelId);
                    return moved;
                  }}
              onNavigateAdjacent={boundChannelId === null
                ? () => false
                : (direction, goalX) => {
                    if (direction !== "up") return false;
                    const moved = timelineEditBridgeRef.current?.focusLastCoEditable({
                      kind: "edge",
                      edge: "bottom",
                      goalX,
                    }) ?? false;
                    if (moved) dismissTailDraft(boundChannelId);
                    return moved;
                  }}
            />
            {activeStagedQuote && activeStagedQuote.position === "after" ? (
              <StagedQuoteSlip
                text={activeStagedQuote.text}
                label={activeStagedQuote.label}
                href={activeStagedQuote.href}
                position="after"
                compact
                onDismiss={dismissStagedQuote}
              />
            ) : null}
          </div>
        </div>
      </div>
    );
  }, [
    activateCreatedConversation,
    activeTailDraft,
    bindTailInsertBlock,
    clearTailDraftOutbox,
    clearTailDraftText,
    commitDraftChannelFirstBlock,
    commitInlineDocumentBlock,
    channels.length,
    companion,
    composerDraftAtom,
    currentSpaceId,
    dismissStagedQuote,
    dismissTailDraft,
    handleDeleteTailBoundBlock,
    handleEditTailBoundBlock,
    handleStagedQuoteConsumed,
    inlineEngaged,
    inlineMentionCandidates,
    inlinePopover,
    liveBlockCompletionContext,
    mainSurfaceTarget,
    markInlineEngaged,
    newConversationDraft,
    newConversationError,
    newConversationMode,
    pendingDraftFiles,
    releaseTailInsertClientId,
    rememberBoundTailChannel,
    runTailInsertCommit,
    setComposingConversation,
    showTailSlot,
    unifiedTailDraftOpen,
    stagedQuote,
    tailDraftKey,
    tailStateVm.tailAriaLabel,
    tailStateVm.tailAutoFocus,
    tailStateVm.tailPlaceholder,
    tailStateVm.tailShowRotatingHint,
    uploadInlineDocumentImage,
    user?.email,
    user?.id,
    user?.name,
  ]);
  const mobileOverviewSection = useMemo(
    () => (isMobileViewport ? (
      <MobileFlowOverviewEntry
        spaceId={currentSpaceId}
        token={token ?? ""}
        channels={spaceChannels}
        enabled={startupBackgroundReady}
        onOpen={handleOpenFlowOverview}
      />
    ) : null),
    [currentSpaceId, handleOpenFlowOverview, isMobileViewport, spaceChannels, startupBackgroundReady, token],
  );
  const handleOpenDesktopOverview = useCallback(() => openPage(OVERVIEW_PAGE_ID), [openPage]);
  const handleOpenDreamFlow = useCallback(() => {
    void openSpaceDreamFlow();
  }, [openSpaceDreamFlow]);
  const desktopOverviewSelected = view === "pages" && (selectedPageId === OVERVIEW_PAGE_ID || selectedPageId === null);
  const desktopOverviewSection = useMemo(
    () => (!isMobileViewport && (view === "messages" || view === "pages") ? (
      <UnifiedOverviewEntry
        spaceId={currentSpaceId}
        token={token ?? ""}
        channels={spaceChannels}
        selected={desktopOverviewSelected}
        onOpen={handleOpenDesktopOverview}
      />
    ) : null),
    [currentSpaceId, desktopOverviewSelected, handleOpenDesktopOverview, isMobileViewport, spaceChannels, token, view],
  );
  const selectedDreamChannelId = view === "messages" && selectedChannel && isSpaceDreamChannel(selectedChannel)
    ? selectedChannel.id
    : null;
  const desktopMemoryStartFlow = canCreateChannel ? startNewConversation : undefined;
  const desktopMemorySection = useMemo(
    () => (!isMobileViewport && (view === "messages" || view === "pages") ? (
      <PageTreePanel
        embedded
        hideOverview
        active={view === "pages"}
        reveal={treeReveal}
        spaceId={currentSpaceId}
        token={token ?? ""}
        selectedPageId={selectedPageId}
        onSelectPage={openPageFromMemoryList}
        channels={spaceChannels}
        selectedChannelId={selectedDreamChannelId}
        onOpenDreamFlow={handleOpenDreamFlow}
        dreamOpening={dreamOpening}
        onStartFlow={desktopMemoryStartFlow}
        linkedPageIds={linkedMemoryPageIds}
      />
    ) : null),
    [
      currentSpaceId,
      desktopMemoryStartFlow,
      dreamOpening,
      handleOpenDreamFlow,
      isMobileViewport,
      linkedMemoryPageIds,
      openPageFromMemoryList,
      selectedDreamChannelId,
      selectedPageId,
      spaceChannels,
      token,
      treeReveal,
      view,
    ],
  );

  if (loading || !user) {
    return (
      <StartupShell
        channels={cachedCatalogChannels}
        view={routeInfo.view}
        desktopFrameClass={desktopFrameClass}
        showMobileTabDock={startupMobileDockDecision.webDockMounted}
      />
    );
  }

  const showMobileAgentSetup = onboardingVm.showMobileAgentSetup;
  const renderSpaceAgentSetup = () => (
        <div className="app-tool-paper app-tool-detail min-h-0 flex-1 overflow-y-auto">
          <SpaceAgentSetupCard
            key={user?.id}
            state={spaceAgentSetup}
            platform={desktopBridge?.platform}
            localMachineId={desktopContext?.machineId}
            sessionHandoff={desktopContext?.sessionHandoff?.userId === user?.id ? desktopContext.sessionHandoff : undefined}
            canRestart={Boolean(desktopBridge?.restartDaemon)}
            scanning={loadingAgentPresetDiscoveries}
            onReconnect={desktopBridge?.saveCliSession && desktopBridge.startDaemon ? model.reconnectDesktopMachine : undefined}
            spaceId={currentSpaceId ?? null}
            token={token ?? undefined}
            userId={user?.id}
            hostLabel={desktopContext?.hostname || desktopContext?.hostName || desktopContext?.hostId || "this machine"}
            busy={bringingLocal ? "enabling" : localActionBusy}
            error={installedFleet.error ?? localActionError}
            fleet={installedFleet}
            onManageMachines={() => changeAppView("machines")}
            onStartDaemon={() => void startDesktopDaemon()}
            onRefresh={() => void refreshAgentPresetDiscoveries()}
            // Re-reads the registrations, not the local runtime discovery:
            // the failure this retries is the registration read.
            onRetryAgents={() => void registrationCatalog.refetch()}
            onBindAgent={(candidate) => void enableLocalHarness(candidate.presetId)}
            daemonStatus={desktopDaemonStatus}
            onReportDaemonFailure={desktopContext && token
              ? (failure) => reportDesktopDaemonFailure(token, failure, desktopContext, { explicit: true })
              : undefined}
          />
        </div>
  );

  const showZeroSpaceStart = onboardingVm.showZeroSpaceStart;
  const zeroSpaceDesktopMachine = showZeroSpaceStart ? resolveZeroSpaceDesktopMachine({
    client: desktopBridge?.client, daemonState: desktopDaemonStatus?.state,
    machineId: desktopContext?.machineId, userId: user?.id, daemons: machineDaemons,
  }) : null;
  const mobileChannelListPane = (
    /* The outer slab clips the fixed edge lighting. The texture lives
       on the full-height content wrapper inside the scroll viewport,
       so browser-native scrolling moves content and material with the
       exact same compositor transform. Both dock panes share the chat-pane
       material class, so each also carries a class that says which one it
       is — otherwise "the channel list" and "Follow-ups" are the same
       selector now that both stay mounted. */
    <div className="app-mobile-chat-pane app-mobile-channel-list-pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:hidden" data-testid="mobile-flow-list">
      {showZeroSpaceStart ? (
        <ZeroSpaceStartScreen creatingSpace={creatingSpace} error={spaceCreateError?.text ?? null} onClearError={() => setSpaceCreateError(null)} onCreateBlankSpace={startBlankSpace} onOpenImport={() => changeAppView("import")} desktopMachine={zeroSpaceDesktopMachine} />
      ) : showMobileAgentSetup ? renderSpaceAgentSetup() : <MobileChannelChatList
            currentSpaceId={currentSpaceId}
            catalogPaging={currentSpaceCatalog}
            fallbackChannels={cachedCatalogChannels}
            pinState={channelPinState}
            selectedChannelId={selectedChannelId}
            readCounts={channelReadCounts}
            mentionClearedAt={channelMentionClearedAt}
            readCountsBaselineReady={channelReadCountsBaselineReady}
            events={events}
            canCreateChannel={canCreateChannel}
            overviewSection={mobileOverviewSection}
            onTogglePinned={toggleSidebarPin}
            onMarkDone={markSidebarDone}
            onCopyChannelLink={copySidebarChannelLink}
            pendingChannelId={pendingChannelNavigationId}
            onSelect={selectSidebarChannel}
          />}
    </div>
  );
  const pendingCrossSpaceReads = canUseSelectedChannel ? pendingCrossSpaceReadRequests : [];
  const channelHasPendingApprovals = pendingCrossSpaceReads.length > 0 || pendingConnectorActions.length > 0;
  const handleInlineApprovalInSidePanel = inlinePopover && selectedChannel
    ? (messageId?: string) => {
      openEmbedSidePanel({ spaceId: selectedChannel.spaceId, channelId: selectedChannel.id, messageId });
    }
    : undefined;
  const handleDockedApprovalInSidePanel = handleInlineApprovalInSidePanel
    ? () => handleInlineApprovalInSidePanel()
    : undefined;

  const workspaceSearchDrawer = (workspaceSearchOpen || searchSurfaceActive) ? (
    <WorkspaceSearchDialog
      open={workspaceSearchOpen}
      keepMounted={searchSurfaceActive}
      onExited={handleSearchExited}
      initialFilters={searchHereFilters}
      currentChannel={searchCurrentChannel}
      spaceId={currentSpaceId}
      // Match the channel-list surface: when live catalog is still empty the
      // durable presentation cache is what the user can already see and type.
      channels={channels}
      spaces={spaces}
      agents={agents}
      realtimeAgents={model.realtimeAgents}
      projects={projects}
      machineDaemons={machineDaemons}
      pages={pageTree.data ?? NO_PAGES}
      searchMessages={messageSearch}
      searchPages={searchPages}
      searchRerank={searchRerank}
      catalogPaging={currentSpaceCatalog}
      onSelectChannel={selectSearchChannel}
      onSelectMessage={selectSearchMessage}
      onSelectPage={selectSearchPage}
      onSelectMember={selectSearchMember}
      onChangeView={changeSearchView}
      onCancel={cancelSearch}
      onWarmChannels={model.warmSearchResults}
    />
  ) : null;

  const automaticDraftTitle = newConversationTitleBody.trim() ? automaticConversationName(newConversationTitleBody) : "";
  const isDreamSelectedChannel = Boolean(selectedChannel && isSpaceDreamChannel(selectedChannel));
  const planSurfaceLayout = (placement: "main" | "beside-page") => wvm.wvmPlanConversationSurfaceLayout({
    placement, isCompanion: Boolean(companion), isInlinePopover: inlinePopover, isDesktopDetailsRailViewport,
    isMainDraftChannel, hasToken: Boolean(token), channelHistoryOpen, hasSelectedChannel: Boolean(selectedChannel),
    resolvingConversation, mobileChannelDetailsOpen, newConversationTitleBody, automaticDraftTitle,
    newConversationCustomName, newConversationMode, welcomeLocale, channelHasPendingApprovals,
    hasSpaceAllowanceNotice: Boolean(spaceAllowance.notice), isMobileViewport, isSpaceDreamChannel: isDreamSelectedChannel,
    hasDreamActionError: Boolean(dreamActionError), view, hasAgentConfigDialog: Boolean(agentConfigDialog),
    showSpaceAgentSetup, showSpaceFirstTask, selectedPageId: selectedPageId ?? undefined,
    overviewPageId: OVERVIEW_PAGE_ID, desktopFrameClass: desktopFrameClass ?? undefined,
  });
  const planSurfacePerms = (placement: "main" | "beside-page") => wvm.wvmPlanChannelPermissions({
    spaceRole, channelCreatedBy: selectedChannel?.createdBy, currentUserId: user.id, hasCurrentSpace: Boolean(currentSpace),
    hasSelectedChannel: Boolean(selectedChannel), canUseSelectedChannel, isMobileViewport, placement,
    hasToken: Boolean(token), isSpaceDreamChannel: isDreamSelectedChannel,
  });
  const mainSurfaceLayout = planSurfaceLayout("main");
  const mainChannelPerms = planSurfacePerms("main");

  // One conversation surface, shown as the Conversations view or docked beside
  // the page it is about (on a phone, pushed over the page).
  const renderConversationSurface = (placement: "main" | "beside-page") => {
    const surfaceLayout = placement === "main" ? mainSurfaceLayout : planSurfaceLayout(placement);
    const surfacePerms = placement === "main" ? mainChannelPerms : planSurfacePerms(placement);
    const canDockDesktopDetails = surfaceLayout.canDockDesktopDetails;
    const isDraftSurface = surfaceLayout.isDraftSurface;
    const openHistory = placement === "main" && token ? openChannelHistory : undefined;
    const showingChannelHistory = surfaceLayout.showingChannelHistory;
    const awaitingChannel = surfaceLayout.awaitingChannel;
    const desktopDetailsRailPlaceholder = awaitingChannel ? <ChannelDetailsSkeleton /> : (
      <aside
        aria-hidden="true"
        data-details-drawer="docked"
        data-testid="desktop-details-rail-placeholder"
        className={cn(DESKTOP_DETAILS_DRAWER_CLASS_NAME, "app-skeleton-inert xl:flex")}
      />
    );
    const shouldReserveDesktopRail = surfaceLayout.shouldReserveDesktopRail;
    const draftHeadingLabel = surfaceLayout.draftHeadingLabel;
    const draftModeLabel = surfaceLayout.draftModeLabel;
    const surface = (
  <DocumentSurface
    className={cn(
      "overflow-hidden",
      placement === "main" ? "flex-1"
        : "app-page-conversation flex-1 md:w-[min(30rem,50%)] md:flex-none md:border-l md:border-border",
      !companion && placement === "main" && (selectedChannel || isDraftSurface || awaitingChannel) && "app-has-details-rail",
      !selectedChannel && !isDraftSurface && "hidden md:flex"
    )}
    testId={placement === "main" ? undefined : "page-conversation"}
    mainAs="section"
    mainClassName={cn("app-message-surface relative overflow-hidden",
      mobileChannelDetailsOpen && "max-md:invisible max-md:[content-visibility:hidden]")}
    mainTestId={isDraftSurface ? "new-conversation" : undefined}
    mainInert={mobileChannelDetailsOpen}
    detailsDrawer={
      <>
        {shouldReserveDesktopRail && desktopDetailsRailPlaceholder}
        {!companion && isDraftSurface && canDockDesktopDetails && (
          <DraftFlowDetailsDrawer
            author={user ? { id: user.id, name: user.name || user.email || "You" } : null}
            {...draftStandbyProps}
          />
        )}
        {!companion && !isDraftSurface && (canDockDesktopDetails || mobileChannelDetailsOpen) && (
          <DeferredDetails
            channel={selectedChannel}
            timeline={timeline}
            history={renderableHistory}
            fallback={canDockDesktopDetails && (selectedChannel || awaitingChannel) ? desktopDetailsRailPlaceholder : null}
          >
            {(deferredDetailsChannel, deferredDetailsTimeline, deferredDetailsRenderableHistory) => (
              <ChannelDetails
                channel={deferredDetailsChannel}
                openingStandby={deferredDetailsChannel.id === openingChannel?.id ? openingStandby : undefined}
                appliedRev={historyBook.get(deferredDetailsChannel?.id)?.contentRevision}
                space={currentSpace}
                workspaces={projects}
                token={token}
                connectorRevision={latestChannelConnectorStateMessageId(deferredDetailsRenderableHistory)}
                currentUserMemberId={humanMemberId}
                currentUserId={user.id}
                timeline={deferredDetailsTimeline}
                timelineScrollRef={timelineScrollRef}
                events={events}
                stoppingAgentInstanceIds={stoppingAgentInstanceIds}
                reborningAgentInstanceIds={reborningAgentInstanceIds}
                onStopAgentInstance={stopDockInstance}
                onInterruptAgentInstance={interruptDockInstance}
                onRebornAgentInstance={rebornDockInstance}
                onHandoffAgentInstance={handoffDockInstance}
                onOpenAgentTrace={openAgentTraceStable}
                onJumpToMessage={handleTimelineJumpToMessage}
                onRunChannelCommand={canUseSelectedChannel ? runSelectedChannelCommand : undefined}
                onPrefillCommand={canUseSelectedChannel ? handleDocumentPrefillCommand : undefined}
                onManageApps={manageSelectedApps}
                onRenameChannel={currentSpace && deferredDetailsChannel && transferSpaceRole(currentSpace, user.id) !== "viewer" ? renameSelectedChannel : undefined}
                renamingChannel={renamingChannelId === deferredDetailsChannel.id}
                onVisibilityChange={currentSpace && deferredDetailsChannel && (deferredDetailsChannel.createdBy === user.id || transferSpaceRole(currentSpace, user.id) === "owner" || transferSpaceRole(currentSpace, user.id) === "admin") ? changeSelectedVisibility : undefined}
                updatingVisibility={updatingChannelVisibilityId === deferredDetailsChannel.id}
                onDeleteChannel={canDeleteSelectedChannel ? openSelectedChannelDeletion : undefined}
                onOpenHistory={deferredDetailsChannel.id === selectedChannel?.id ? openHistory : undefined}
                onOpenSearch={openWorkspaceSearch}
                mobileOverlayOpen={mobileChannelDetailsOpen}
                mobileOverlayMode={mobileDetailsOverlayMode}
                onCloseMobileOverlay={closeDetailsOverlay}
                canEditCollaborators={canUseSelectedChannel}
                collaboratorMachines={machines}
                webPages={ownWebPages}
                channelCreating={deferredDetailsChannel.id === selectedChannel?.id ? selectedChannelCreating : false}
                hasOlderMessages={!isDraftSurface && historyRenderAuthorized && deferredDetailsChannel.id === selectedChannel?.id && hasOlderMessages}
              />
            )}
          </DeferredDetails>
        )}
      </>
    }
  >
    {/* The phone's Channel details sheet covers the whole screen. Underneath, the conversation keeps
        its rows and scroll position but stops painting and animating: its glass, work dock and
        timeline otherwise kept the iOS compositor busy behind an opaque sheet (as the dock pager).
        When no channel is open on mobile, this hidden surface also suspends its animation/timer scope. */}
      <AnimationActivityScope active={!mobileChannelDetailsOpen && (!isMobileViewport || placement !== "main" || Boolean(selectedChannel) || isDraftSurface)}>
      {placement === "main" && searchInMessageColumn && workspaceSearchDrawer}
      {companion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-3 bg-gradient-to-b from-white to-transparent"
        />
      )}
      {!companion && !isDraftSurface && selectedChannel && <ChannelTransferQueue token={token} userId={user.id}
        spaceId={selectedChannel.spaceId} channelId={selectedChannel.id}
        enabled={spaces.some((space) => space.id === selectedChannel.spaceId &&
          ["owner", "admin"].includes(transferSpaceRole(space, user.id) || ""))} />}
      {/* In a page's margin the card is the header: the page draws its title, passage and actions.
          In the Chrome side panel, CompanionHeader draws the single quiet bar above this surface. */}
      {companion && !inlinePopover && isDraftSurface && (
        <CompanionDraftHeader
          mode={newConversationMode}
          modeLabel={draftModeLabel}
          disabled={newConversationLocked}
          onToggleMode={() => setNewConversationMode((mode) => (mode === "closed" ? "open" : "closed"))}
        />
      )}
      {!companion && isDraftSurface && (
        <DraftChannelHeaderBar
          mode={newConversationMode}
          modeLabel={draftModeLabel}
          headingLabel={draftHeadingLabel}
          customTitle={newConversationCustomName}
          draftKey={draftChannelSession?.key ?? "draft-new-flow"}
          hasDraftText={Boolean(newConversationTitleBody.trim())}
          disabled={newConversationLocked}
          spaceId={currentSpaceId}
          showVoice={!isMobileViewport}
          onToggleMode={() => setNewConversationMode((mode) => (mode === "closed" ? "open" : "closed"))}
          onCustomTitleChange={setNewConversationCustomName}
          onOpenAttachPicker={currentSpace && token
            ? () => tailUploadHandleRef.current?.openPicker()
            : undefined}
          onOpenSearch={openWorkspaceSearch}
        />
      )}
      {showingChannelHistory && selectedChannel && token ? (
        <FlowHistoryView
          channelId={selectedChannel.id}
          spaceId={selectedChannel.spaceId}
          token={token}
          revisionKey={timeline.length}
          phone={isMobileViewport}
          onClose={() => setChannelHistoryOpen(false)}
        />
      ) : (
      <>
      {!companion && !isDraftSurface && selectedChannel && (
        <ChannelHeader
          channel={selectedChannel}
          spaces={spaces}
          currentUserId={user.id}
          onOpenHistory={canUseSelectedChannel ? openHistory : undefined}
          shareOpen={placement === "main" && Boolean(channelShareAnchor)}
          onToggleShare={surfacePerms.canToggleShare
            ? (anchor) => setChannelShareAnchor((current) => (current ? null : anchor))
            : undefined}
          onOpenSearch={openWorkspaceSearch}
          onRename={canUseSelectedChannel ? renameSelectedChannel : undefined}
          onVisibilityChange={canUseSelectedChannel ? changeSelectedVisibility : undefined}
          onDelete={canUseSelectedChannel && canDeleteSelectedChannel ? openSelectedChannelDeletion : undefined}
          renaming={renamingChannelId === selectedChannel.id}
          updatingVisibility={updatingChannelVisibilityId === selectedChannel.id}
          showVoice={!isMobileViewport && placement === "main"}
          showNavHistory={!isMobileViewport && placement === "main"}
          onRunSpaceDream={surfacePerms.canRunDesktopDream ? () => void triggerSpaceDreamFlow() : undefined}
          dreamTriggering={dreamTriggering}
          dreamRulesOpen={placement === "main" && Boolean(dreamRulesAnchor)}
          onToggleDreamRules={surfacePerms.canToggleDesktopDreamRules
            ? (anchor) => setDreamRulesAnchor((current) => (current ? null : anchor))
            : undefined}
          actions={placement === "beside-page" ? (
            <>
              <button type="button" title="Open in Conversations" aria-label="Open in Conversations"
                onClick={() => navigateToChannel(selectedChannel.id)}
                className="hidden size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground md:flex">
                <Maximize2 className="size-4" />
              </button>
              <button type="button" title="Close" aria-label="Close the conversation"
                onClick={closePageConversation}
                className="hidden size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground md:flex">
                <X className="size-4" />
              </button>
            </>
          ) : undefined}
        />
      )}
      {!companion && placement === "main" && !canDockDesktopDetails && (isDraftSurface || openingStandby) && (
        <div className={cn(DOCUMENT_COLUMN_CLASS_NAME, "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)] pt-2 pb-1")}>
          {isDraftSurface ? <DraftStandbyCollaboratorBar {...draftStandbyProps} /> : openingStandby && openingChannel && (
            <OpeningStandbyBar opening={openingStandby} channel={openingChannel} timeline={timeline}
              currentUserId={user.id} token={token} enabled={canUseSelectedChannel && !selectedChannelCreating} />
          )}
        </div>
      )}
      {!companion && !isDraftSurface && selectedChannel && dreamActionError && isSpaceDreamChannel(selectedChannel) && (
        <ErrorSlip
          testId="dream-flow-error"
          className="mx-6 mt-2 lg:mx-12"
          message={dreamActionError}
          onDismiss={() => setDreamActionError(null)}
        />
      )}
      {!companion && !isDraftSurface && !selectedChannel && placement === "main" && (
        <div className="app-band-header hidden shrink-0 items-center px-4 md:flex">
          <WorkspaceHistoryNav />
        </div>
      )}
      {!isDraftSurface && showZeroSpaceStart && (
        <ZeroSpaceStartScreen creatingSpace={creatingSpace} error={spaceCreateError?.text ?? null} onClearError={() => setSpaceCreateError(null)} onCreateBlankSpace={startBlankSpace} onOpenImport={() => changeAppView("import")} desktopMachine={zeroSpaceDesktopMachine} />
      )}
      {!isDraftSurface && !showZeroSpaceStart && showSpaceAgentSetup && !showMobileAgentSetup && renderSpaceAgentSetup()}
      {!isDraftSurface && !showZeroSpaceStart && showSpaceFirstTask && (
        <div className="app-tool-paper app-tool-detail min-h-0 flex-1 overflow-y-auto">
          <SpaceFirstTaskCard
            state={spaceFirstTask}
            spaceName={currentSpace?.name}
            workspace={firstTaskWorkspace}
            busy={firstTaskBusy}
            error={firstTaskError}
            onChooseWorkspace={() => void chooseFirstTaskWorkspace()}
            onLaunch={(task) => void startFirstTask(task)}
          />
        </div>
      )}
      {(() => {
      const hasBottomDock = (!isDraftSurface && channelHasPendingApprovals) || Boolean(spaceAllowance.notice);
      return (
      <>
      {(isDraftSurface || (!showZeroSpaceStart && !showSpaceAgentSetup && !showSpaceFirstTask)) && (
      <DocumentComposeActionsContext.Provider value={documentComposeActionsContext}>
      <DocumentComposeContext.Provider value={documentComposeContext}>
      <LiveWorkControlsContext.Provider value={liveWorkControls}>
      <FastConversationSwitchBoundary
        TimelineComponent={MessageTimeline}
        store={model.fastChannelSwitchStore}
        renderPreviewHeaderSlot={
          !companion && placementSpaceId && token
            ? (previewChannelId) => (
                <FlowPlacedMemoryWindows
                  spaceId={placementSpaceId}
                  channelId={previewChannelId}
                  token={token}
                  canWriteFlow
                  onOpenPage={openPlacedMemoryPage}
                />
              )
            : undefined
        }
        timelineProps={{
          channel: isDraftSurface ? null : selectedChannel,
          onRunChannelCommand: !isDraftSurface && canUseSelectedChannel ? sendSelectedChannelCommand : undefined,
          onInterruptAgentInstance: !isDraftSurface && canUseSelectedChannel ? interruptDockInstance : undefined,
          onHandoffCursorInstance: !isDraftSurface && canUseSelectedChannel ? handoffCursorInstance : undefined,
          onComposeMention: !isDraftSurface && canUseSelectedChannel ? handleDocumentComposeMention : undefined,
          space: currentSpace,
          token: canUseSelectedChannel && !model.awaitingOpeningMemory ? (token ?? null) : null,
          localContext: localMentionContext,
          isJoined: isDraftSurface ? Boolean(currentSpace) : canUseSelectedChannel,
          provisional: !isDraftSurface && selectedChannelProvisional,
          // Until the list has answered, "no conversations" would be a guess:
          // the empty pane waits on the skeleton instead. Once local cache or
          // live state already has rows for the selected channel, paint them at once.
          loading: isDraftSurface ? false : timelineLoading,
          openingFrameVersion: isDraftSurface ? undefined : openingFrameVersion,
          openingJumpTarget: isDraftSurface ? undefined : (openingJumpTarget ?? undefined),
          highlightMessageId: isDraftSurface ? undefined : (highlightedMessageId ?? undefined),
          timeline: isDraftSurface || model.awaitingOpeningMemory ? EMPTY_TIMELINE : timeline,
          hasWorkDock: hasBottomDock,
          hasChannels: channels.length > 0 || cachedCatalogChannels.length > 0 || !channelsLoaded,
          hasOlderMessages: !isDraftSurface && canUseSelectedChannel && historyRenderAuthorized && hasOlderMessages,
          olderLoading: !isDraftSurface && olderLoading,
          olderLoadFailed: !isDraftSurface && olderLoadFailed,
          error: isDraftSurface ? null : historyError,
          onDismissError: dismissTimelineError,
          timelineScrollRef,
          timelineJumpRef,
          onJumpCanLand: bumpMessageJumpRevision,
          messagesEndRef,
          onScrollPositionChange: handleTimelineScrollPositionChange,
          onScrollGesture: handleTimelineScrollGesture,
          onNearTop: handleTimelineNearTop,
          onLoadOlder: handleTimelineLoadOlder,
          onConsumePrefetchedOlder: handleConsumePrefetchedOlder,
          onOpenAgentTrace: openAgentTraceStable,
          onOpenHumanProfile: openTimelineHumanProfile,
          currentUserIdentityId: `user:${user.id}`,
          onReact: handleTimelineReact,
          onEdit: handleTimelineEdit,
          onRecall: handleTimelineRecall,
          onDismissProblem: handleTimelineDismissProblem,
          onUnsentAction: handleTimelineUnsentAction,
          onOpenThread: handleTimelineOpenThread,
          onMentionSender: handleDocumentMentionSender,
          onRebornSender: handleTimelineRebornSender,
          reborningSenderKeys: reborningAgentInstanceIds,
          onQuestionnaireAnswer: handleTimelineQuestionnaireAnswer,
          onOpenInternalAppLink: handleTimelineOpenInternalAppLink,
          onOpenPage: openPageAt,
          onJumpToMessage: handleTimelineJumpToMessage,
          onMessageExposed: canUseSelectedChannel ? handleTimelineMessageExposed : noopMessageExposed,
          threadRootMessage: isDraftSurface ? undefined : selectedThreadRootContext?.message,
          threadRootChannel: isDraftSurface ? undefined : selectedThreadRootContext?.channel,
          compactLayout: Boolean(companion),
          mobileHeaderSlot: !isDraftSurface ? memoizedMobileHeaderSlot : undefined,
          documentHeaderSlot: !isDraftSurface ? memoizedDocumentHeaderSlot : undefined,
          pendingMemoryPages: isDraftSurface ? undefined : pendingConversationPages,
          linkedMemoryPages:
            isDraftSurface
              ? undefined
              : placement === "beside-page" && selectedPageId
                ? linkedConversationPages.filter((entry) => entry.pageId !== selectedPageId)
                : linkedConversationPages,
          desktopDocumentFlow: unifiedDocumentTail,
          draftChannelMode: isDraftSurface,
          channelCreating: !isDraftSurface && selectedChannelCreating,
          timelineEditBridgeRef,
          suppressedClientMessageIds: suppressedTailClientIds,
          renderTailSlot,
          onOpenTailDraft: unifiedDocumentTail && !isDraftSurface && canUseSelectedChannel ? handleOpenSelectedTailDraft : undefined,
          onInlineDraftStateChange: unifiedDocumentTail ? setInlineDraftState : undefined,
          onFocusTailComposer: unifiedDocumentTail && (canUseSelectedChannel || isDraftSurface) ? focusTailLiveEditor : undefined,
          onHandleApprovalInSidePanel: handleInlineApprovalInSidePanel,
          onPromoteCommentToChannel: !isDraftSurface && canUseSelectedChannel ? promoteCommentToChannel : undefined,
          onMarkDone: !isDraftSurface && canUseSelectedChannel ? markSidebarDone : undefined,
          pendingCrossSpaceGrantIds: isDraftSurface ? undefined : pendingCrossSpaceGrantIds,
        }}
      />
      </LiveWorkControlsContext.Provider>
      </DocumentComposeContext.Provider>
      </DocumentComposeActionsContext.Provider>
      )}
      <ChannelBottomDock
        approvals={(!isDraftSurface && channelHasPendingApprovals) || spaceAllowance.notice ? (<>
          {composerAllowance && currentSpaceId && <SpaceAllowanceNotice docked spaceId={currentSpaceId}
            token={token ?? null} userId={composerAllowance.userId} onOpenBilling={composerAllowance.onOpenBilling} />}
          {!isDraftSurface && channelHasPendingApprovals && <ChannelApprovalsDock
            mobileSheet={isMobileViewport && !companion}
            summaries={[...pendingCrossSpaceReads.map((request) => ({ key: `read:${request.grantId}`,
                agent: request.agentName || "Agent", what: "read another Space" })),
              ...pendingConnectorActions.map(request => ({ key: request.requestId, agent: request.providerId, what: request.actionId }))]}
          >
            {pendingConnectorActions.map(request => <ConnectorActionApproval key={request.requestId} request={request}
              token={token} userId={model.authenticatedUserId ?? ""}
              onHandleInSidePanel={handleDockedApprovalInSidePanel} />)}
            {pendingCrossSpaceReads.map((request) => (
              <CrossSpaceReadCard key={request.grantId} request={request} token={token}
                userId={model.authenticatedUserId ?? ""}
                onHandleInSidePanel={handleDockedApprovalInSidePanel} />
            ))}
          </ChannelApprovalsDock>}
        </>) : null}
        compactLayout={Boolean(companion)}
        desktopTailFlow={unifiedDocumentTail}
      />
      {inlinePopover && selectedChannel && !historyError && (loadingHistory || !historyRenderAuthorized) && timeline.length === 0 && (
        <div
          aria-label="Loading conversation"
          className="pointer-events-none absolute inset-0 z-10 bg-white"
        >
          <MessageTimelineSkeleton compactLayout messageCount={3} />
        </div>
      )}
      </>
      );
      })()}
      </>
      )}
      {placement === "main" && !companion && !isDraftSurface && selectedChannel && token && Boolean(channelShareAnchor) && (
        <FlowShareDialog
          open={Boolean(channelShareAnchor)}
          anchor={channelShareAnchor}
          onClose={() => setChannelShareAnchor(null)}
          userId={user.id}
          token={token}
          channel={selectedChannel}
          spaces={spaces}
          admin={Boolean(currentSpace && ["owner", "admin"].includes(transferSpaceRole(currentSpace, user.id) || ""))}
          canEdit={Boolean(currentSpace && transferSpaceRole(currentSpace, user.id) !== "viewer")}
          onChannelUpdated={(channelId, patch, matchesBase) => {
            setChannels((current) => current.map((item) => (
              item.id === channelId && (!matchesBase || matchesBase(item))
                ? { ...item, ...patch }
                : item
            )));
          }}
        />
      )}
      {placement === "main" && !companion && !isDraftSurface && selectedChannel && currentSpaceId && token && isSpaceDreamChannel(selectedChannel) && (
        <DreamRulesDialog
          open={Boolean(dreamRulesAnchor)}
          anchor={dreamRulesAnchor}
          onClose={() => setDreamRulesAnchor(null)}
          spaceId={currentSpaceId}
          token={token}
          language={spacePreferredLanguage(currentSpace ?? null) ?? "en"}
          pages={pageTree.data ?? NO_PAGES}
          onOpenPage={openPage}
          onPagesChanged={() => void pageTree.refetch()}
        />
      )}
      </AnimationActivityScope>
  </DocumentSurface>
    );
    if (placement === "main" && !companion) {
      return (
        <InvocationInspectorProvider
          scopeKey={selectedChannelId}
          viewportKey={isDesktopDetailsRailViewport ? "desktop" : "mobile"}
          onEnsureVisible={ensureDetailsVisibleForInspector}
          onDismissOverlay={dismissInspectorOverlay}
        >
          {surface}
        </InvocationInspectorProvider>
      );
    }
    return surface;
  };
  const channelConversationSurface = view === "messages" || inlinePopover ? renderConversationSurface("main") : null;

  // The Pages dock root on a phone: the same list the desktop sidebar shows,
  // in the dock's own pane so switching tabs does not rebuild it. It mounts on
  // first visit, not at startup, so its document prefetch runs only for someone
  // who opens Pages.
  const pagesDockPane = dockTabMounted("pages") ? (
    <PageTreePanel spaceId={currentSpaceId} token={token ?? ""} selectedPageId={treeReveal?.pageId ?? null}
      reveal={treeReveal}
      onSelectPage={openPageFromMemoryList} channels={spaceChannels}
      selectedChannelId={view === "messages" ? selectedChannelId : null}
      onOpenDreamFlow={() => void openSpaceDreamFlow()}
      dreamOpening={dreamOpening}
      onStartFlow={canCreateChannel ? startNewConversation : undefined} layout="phone" />
  ) : null;

  // One Pages document surface, whether read on the desktop, pushed over the
  // phone's Pages list, or shown while the Space is being moved to pages.
  const pagesViewSurface = (
    <LiveWorkControlsContext.Provider value={liveWorkControls}>
    <LazyPagesSurface spaceId={currentSpaceId} token={token ?? ""} selectedPageId={selectedPageId}
      onShowInTree={showInTree}
      onOpenDreamFlow={() => void openSpaceDreamFlow()}
      onStartFlow={canCreateChannel ? startNewConversation : undefined}
      overview={{ channels: spaceChannels, systemStatus: overviewSystem, onMarkDone: (conversationId) => void markChannelResponded(conversationId),
        onLand: () => {
          if (selectedPageIdRef.current === null) openPage(OVERVIEW_PAGE_ID, { replace: true });
        },
        onOpenSection: (pageId, blockId) => { setPageFromOverview(pageId); openPageAt(pageId, blockId); } }}
      members={currentSpace?.members}
      commentComposer={{ space: currentSpace, token: token ?? null, workspaces: projects,
        localContext: localMentionContext, onOpenAppsForSpace: openAppsForSpace,
        onEditHarnessProfile: openHarnessProfile }}
      onSelectPage={openPage} onOpenSection={openPageAt} onPageDeleted={closePage} conversation={pageConversation} onSend={sendInConversation}
      onRegisterSectionTarget={registerPageSectionTarget} peekSectionTarget={peekPageSectionTarget}
      onReturnToMessage={(from) => navigateToChannel(from.channelId, from.messageId)}
      onOpenAgentTrace={openAgentTraceStable}
      onInterruptAgentInstance={interruptDockInstance}
      onHandoffAgentInstance={handoffCursorInstance}
      onOpenInternalLink={handleTimelineOpenInternalAppLink}
      activeConversationId={selectedPageId ? selectedChannelId : null}
      {...(selectedChannel && selectedPageId ? { renderConversation: () =>
        renderConversationSurface("beside-page") } : {})}
      onConversationDockChange={setPageConversationDocked}
      onCloseConversation={closePageConversation}
      onOpenConversation={(conversationId, at) => openPageConversation(conversationId, at ? { at } : {})}
      onConversationIntent={resolvePageConversation} onResolveConversation={readPageConversation}
      onDiscuss={({ firstMessage, quote, open, coWrite, planned, sent, existing, ...input }) => startPageConversation(input,
        { ...(firstMessage ? { firstMessage } : {}), ...(quote ? { quote } : {}),
          ...(open === false ? { open } : {}), ...(coWrite ? { coWrite } : {}), ...(planned ? { planned } : {}),
          ...(sent ? { sent } : {}), ...(existing ? { existing } : {}) })}
      canMigrate={canMovePages}
      layout={isMobileViewport ? "phone" : "desktop"} />
    </LiveWorkControlsContext.Provider>
  );

  // One tool surface per dock tab that needs one: Status has its own, and the
  // More tab holds the current tool view. Building it from a function keeps
  // the prop list in one place while letting each pane mount independently.
  const renderToolSurface = (surfaceView: Exclude<AppView, "messages">) => (
    <ActiveToolViewContext.Provider value={surfaceView}>
      <ToolSurface
        // ToolSurface has no "messages" or "pages" surface. Only the offscreen
        // fallback below uses a non-tool view, so it is never displayed.
        view={surfaceView}
        user={{ id: user.id, email: user.email, name: user.name }}
        model={model}
        platformAdmin={platformAdmin}
        joinRequestsBySpace={joinRequestsBySpace}
        onDecideJoinRequest={resolveSpaceJoinRequest}
        onInstallDesktopUpdate={requestDesktopUpdateInstall}
        onReportIssue={openIssueReport}
      />
    </ActiveToolViewContext.Provider>
  );
  const [mainToolView, statusToolView, moreToolView] = wvm.wvmResolveToolSurfaceViews(
    view,
    dockTabOf(view),
    isFleetView(view),
  );
  const toolSurface = renderToolSurface(mainToolView as Exclude<AppView, "messages">);
  const statusSurface = dockTabMounted("status")
    ? renderToolSurface(statusToolView as Exclude<AppView, "messages">) : null;
  const moreSurface = dockTabMounted("more")
    ? renderToolSurface(moreToolView as Exclude<AppView, "messages">)
    : null;

  return (
    // Files are accepted by the whole window, not by the composer element, so
    // the drop surface has to sit above the app's isolate stacking context.
    <AttachmentDropZoneProvider>
    <ChannelAttachmentDropBridge
      sinkId={isMainDraftChannel ? "channel-live-tail:new-conversation" : selectedChannel ? `channel-live-tail:${selectedChannel.id}` : "channel-live-tail:none"}
      active={channelMediaIntakeActive}
      label={isMainDraftChannel ? "New flow" : selectedChannel ? `#${channelTitle(selectedChannel)}` : null}
      onDropFiles={(files, point) => {
        const targetBlockId = !isMainDraftChannel && selectedChannel ? resolveCoEditableBlockIdAtPoint(point) : null;
        const route = wvm.wvmPlanDropFilesRoute(isMainDraftChannel, Boolean(selectedChannel), Boolean(targetBlockId));
        if (route === "draft_flow") {
          attachFilesToDraftFlow(files);
        } else if (route === "try_block_edit" && selectedChannel && targetBlockId) {
          if (
            timelineEditBridgeRef.current?.openBlockEdit(
              targetBlockId,
              { kind: "coords", left: point.clientX, top: point.clientY },
              undefined,
              undefined,
              files,
            )
          ) {
            return;
          }
          attachFilesToChannelTail(selectedChannel.id, files);
        } else if (route === "channel_tail" && selectedChannel) {
          attachFilesToChannelTail(selectedChannel.id, files);
        }
      }}
    />
    <AgentAccessConfirmationHost />
    <SupportHandoffDialog token={token} />
    {deletingChannel && <ChannelDeletionDialog key={deletingChannel.id} channel={deletingChannel} token={token}
      onCancel={() => setDeletingChannel(null)} onDeleted={channelDeleted} />}
    <FaceSpaceContext.Provider value={currentSpaceId}>
    <ReaderLocaleContext.Provider value={welcomeLocale}>
    <SelectionClipboardFeedback />
    <RealtimeChannelsContext.Provider value={model.realtimeChannels}>
    <InstanceLiveContext.Provider value={model.channelLive.store}>
    <FlowSyncContext.Provider value={historyBook}>
    <ChannelBlockStreamContext.Provider value={model.channelLive.blockStream}>
    <WorkingCursorContext.Provider value={workingCursorContextValue}>
    <RealtimeEventsContext.Provider value={model.realtimeEventViews}>
    <PresentedChannelTailContext.Provider value={model.presentedChannelTail}>
    <MessageReferenceCatalogProvider catalog={messageReferenceCatalog}>
    <MachineLinkProvider links={machineLinks}>
    <ManageSecretsProvider value={manageSecrets}>
    <OpeningHostPoolProvider ownerKey={user.id}>
    <DocumentSessionPoolProvider
      spaceId={currentSpaceId}
      userId={user.id}
      userName={user.name || user.email || ""}
      token={token}
    >
    <CodexVoiceProvider
      spaceId={currentSpaceId ?? ""}
      spaceName={currentSpace?.name ?? "Space"}
      activeSurface={voiceActiveSurface}
      activeChannelId={selectedChannel?.id ?? null}
      pages={voicePages}
      channels={voiceChannels}
      agentRegistrations={registrationCatalog.data?.registrations ?? []}
      activeChannelMessages={renderableHistory}
      onOpenPage={openPage}
      onOpenChannel={selectSearchChannel}
      onChannelCreated={(created) => setChannels((current) => replaceChannel(current, created))}
    >
      {/* One live root subscription per loaded Space. Renders nothing. */}
      {channelCatalogPaging.roots}
      {children}
      <div
        ref={shellRootRef}
        data-companion={companion ? "true" : undefined}
        data-inline-popover={inlinePopover ? "true" : undefined}
        style={companion ? ({
          "--app-panel-paper": "#ffffff",
          "--background": "#ffffff",
          "--card": "#ffffff",
          "--m-island-bg": "#ffffff",
        } as CSSProperties) : undefined}
        className={cn(
          "xmatrix-app xmatrix-app-shell relative isolate m-0 flex w-screen max-w-[100dvw] justify-start bg-background text-foreground",
          desktopFrameClass,
          searchSurfaceActive && "app-search-open",
          view === "pages" && selectedPageId && selectedChannel && (isMobileViewport || pageConversationDocked) && "app-page-conversation-open",
          mobileBackState(view, { channel: Boolean(!composingConversation && selectedChannel), page: Boolean(openedPage),
            composing: composingConversation, conversationOverPage: phonePageConversation }).showBack && "app-mobile-back-open",
          // Exactly the clients that get no web dock draw their own bottom
          // bar, so the same condition decides which one occludes the bottom
          // of every mobile surface. Keeping one condition for both keeps the
          // reserved band from drifting away from the bar that is really there.
          isIOSNativeShell && "xmatrix-app-native-dock",
          // On a phone, Pages is a list and pushed screens like Channels, in
          // the same chrome.
          view === "messages" || (isMobileViewport && view === "pages")
            ? "h-dvh overflow-hidden"
            : "app-tool-layout h-dvh overflow-hidden"
        )}
      >
        {mainSurfaceLayout.showWindowsCaptionBand && (
          <div className="app-windows-caption-band" aria-hidden="true" />
        )}
        <div className="app-ambient pointer-events-none absolute inset-0" />
        {!isMobileViewport && !companion && (
          <WorkspaceRail
            activeView={view}
            profile={railProfile!}
            platformAdmin={platformAdmin}
            onChangeView={changeRailView}
            onOpenProfile={openOwnProfile}
            onLogout={logOut}
            onReportIssue={reportIssue}
            pendingJoinRequestCount={pendingJoinRequestCount}
            statusLive={statusLive}
            updateControl={railUpdateControl}
          />
        )}
        {!companion && !(view === "messages" && (selectedChannel || composingConversation)) && <GlobalSearchBar
          searching={searchSurfaceActive}
          onOpenSearch={openWorkspaceSearch}
          spaceId={currentSpaceId}
          showVoice={!isMobileViewport && !(view === "pages" && Boolean(selectedPageId) && !isVirtualPageId(selectedPageId))}
        />}
        {!companion && (
          <SlidingCreateFab
            slide={dockTabSlide}
            action={mobileCreate}
            actionForSlot={(slot) => {
              const target = DOCK_TAB_VIEWS[slot];
              return target && mobileTabRootVisible && !agentConfigDialog ? createActionForView(target) : null;
            }}
          />
        )}
        {mobileDockDecision.webDockMounted && (
          <SlidingMobileTabDock
            slide={dockTabSlide}
            activeView={view}
            hidden={!mobileTabRootVisible}
            statusLive={statusLive}
            onChangeView={changeDockTab}
          />
        )}

      {/* One workspace panel beside the rail: the conversation list, the
          conversation and its details share its paper and its single shadow.
          On phones it is layout-transparent (display: contents). */}
      <div className="app-workspace-panel"
        style={{ "--app-desktop-sidebar-width": `${desktopSidebarWidth}px` } as CSSProperties}>
      <ListColumnResizeProvider value={listColumnResize}>
        {/* A destination with a list of its own draws it in this column's place. */}
        {!isMobileViewport && !companion && (
          <>
            <aside
              className={cn("app-sidebar hidden w-[var(--app-desktop-sidebar-width)] flex-col bg-sidebar text-sidebar-foreground md:shadow-[inset_4px_0_10px_-6px_oklch(0.24_0.05_58/0.18)]",
                !SPLIT_TOOL_VIEWS.includes(view) && "md:flex")}
            >
              <ChannelSidebar
                events={events}
                spaces={spaces}
                currentSpaceId={currentSpaceId}
                selectedChannelId={selectedChannelId}
                loading={loadingWorkspace}
                error={channelSidebarError(error)}
                catalogPaging={currentSpaceCatalog}
                fallbackChannels={cachedCatalogChannels}
                view={view}
                readCounts={channelReadCounts}
                mentionClearedAt={channelMentionClearedAt}
                pinState={channelPinState}
                readCountsBaselineReady={channelReadCountsBaselineReady}
                currentUserId={user.id}
                renamingSpaceId={renamingSpaceId}
                spacesError={spacesError}
                onDismissError={dismissSidebarError}
                onDismissSpacesError={dismissSidebarSpacesError}
                onRenameSpace={renameSidebarSpace}
                onManageSpaces={manageSidebarSpaces}
                onTogglePinned={toggleSidebarPin}
                onMarkDone={markSidebarDone}
                onSelectSpace={selectSidebarSpace}
                onCopyChannelLink={copySidebarChannelLink}
                onSelect={selectSidebarChannel}
                onDisplayedChannelsChange={warmChannels}
                create={flowSidebarCreate}
                linkedChannelIds={linkedFlowChannelIds}
                overviewSection={desktopOverviewSection}
                memorySection={desktopMemorySection}
              />
            </aside>

            <ListColumnResizeHandle className={cn(!SPLIT_TOOL_VIEWS.includes(view) && "md:flex")} />
          </>
        )}

        <main
          className={cn(
            "app-main relative flex min-w-0 max-w-full flex-1 flex-col overflow-hidden bg-card/80",
            mainSurfaceLayout.showMainToolClass && "app-main-tool"
          )}
        >
          <ConnectionStatus />
          {mainSurfaceLayout.showStandaloneDreamError && (
            <ErrorSlip
              testId="dream-flow-error"
              className="mx-4 mt-2"
              message={dreamActionError}
              onDismiss={() => setDreamActionError(null)}
            />
          )}
          {companion && companionBar ? (
            companionVm.showCompanionHeader ? (
              <CompanionHeader
                channel={composingConversation ? null : selectedChannel}
                composing={composingConversation}
                loadingChannel={companionVm.showCompanionLoading}
                spaces={spaces}
                currentSpaceId={currentSpaceId}
                onSelectSpace={selectSpace}
                companion={companionBar}
                boundTabs={
                  selectedChannel && companion.boundTabsChannelId === selectedChannel.id
                    ? companion.boundTabs
                    : undefined
                }
              />
            ) : null
          ) : (
            <TopWorkspaceBar
              page={openedPage}
              onClosePage={leavePage}
              onClosePageConversation={phonePageConversation ? closePageConversation : undefined}
              composing={composingConversation}
              onCloseComposing={() => setComposingConversation(false)}
              draftTitle={mainSurfaceLayout.topBarDraftTitle}
              draftMode={newConversationMode}
              draftModeDisabled={newConversationLocked}
              onToggleDraftMode={() => setNewConversationMode((mode) => (mode === "closed" ? "open" : "closed"))}
              channel={composingConversation ? null : selectedChannel}
              hasConversationHead={hasMobileConversationHead}
              spaces={spaces}
              currentSpaceId={currentSpaceId}
              currentUserId={user.id}
              view={view}
              onBack={backToChannelList}
              onOpenMore={backToMore}
              onOpenSearch={openWorkspaceSearch}
              onShareChannel={
                selectedChannel
                  ? () => copyChannelLink(selectedChannel)
                  : undefined
              }
              onOpenChannelCollaborators={openMobileCollaboratorsOverlay}
              onOpenChannelDetails={openMobileDetailsOverlay}
              onSelectSpace={selectSpace}
              showVoice={isMobileViewport}
              onRunSpaceDream={mainChannelPerms.canRunMobileDream ? () => void triggerSpaceDreamFlow() : undefined}
              dreamTriggering={dreamTriggering}
              dreamRulesOpen={Boolean(dreamRulesAnchor)}
              onToggleDreamRules={mainChannelPerms.canToggleMobileDreamRules
                ? (anchor) => setDreamRulesAnchor((current) => (current ? null : anchor))
                : undefined}
              searching={workspaceSearchOpen}
              companion={companionBar}
            />
          )}
          {!searchInMessageColumn && workspaceSearchDrawer}
          {!companion && <DockTabSlideLayer store={dockTabSlide} rootRef={shellRootRef} bar={tabRootBar} />}
          {!companion && <MobileListTransitionLayer
            store={listTransition}
            targetView={mobileDockView}
            bar={tabRootBar}
            listCreate={listTransitionCreate}
            webDock={swipeBackDockDecision.webTransitionDockMounted}
            statusLive={statusLive}
            onChangeView={changeDockTab}
          />}

          {companion ? (
            // The companion is one conversation: the page's, or a new one about the page.
            // Pre-warmed inline popover frames stay blank until an explicit `open` selects a channel.
            <>
              {companionBoundChannelRoute && !selectedChannel ? (
                <div
                  aria-label="Loading conversation"
                  className="flex flex-1 items-center justify-center bg-white"
                >
                  <Loader2 className="size-5 animate-spin text-muted-foreground/60" />
                </div>
              ) : channelConversationSurface}
              {!inlinePopover && <BrowserReadApprovalDialog />}
            </>
          ) : agentConfigDialog ? (
            <AgentConfigPage
              state={agentConfigDialog}
              form={agentConfigForm}
              spaces={spaces}
              token={token}
              busy={savingAgentConfig}
              error={agentsError}
              onFormChange={(patch) => setAgentConfigForm((current) => ({ ...current, ...patch }))}
              onCancel={() => {
                if (!savingAgentConfig) setAgentConfigDialog(null);
              }}
              onSubmit={() => void saveAgentConfig()}
              onFindLocalAgents={desktopBridge?.discoverAgentPresets ? () => {
                setAgentConfigDialog(null);
                openLocalAgentDiscovery();
              } : undefined}
            />
          ) : (view === "messages" && (!isMobileViewport || Boolean(selectedChannel) || composingConversation)) || mobileDockPager ? (
            // The conversation stays at a fixed position, so a viewport change
            // keeps it mounted instead of rebuilding it.
            <>
              {/* A phone's main content. Each dock root stays mounted in one track,
                  so switching tabs slides between screens that are already painted.
                  A conversation, a new one, or a pushed Memory/Overview page sits over
                  the track, which stays mounted and scrolled underneath: rebuilding it
                  on Back painted the list empty for a frame while its rows measured. */}
              {mobileDockPager && (
                <div
                  style={searchSurfaceActive ? ({ "--mobile-topbar-space": "0px" } as CSSProperties) : undefined}
                  className={cn(
                    "app-mobile-dock-pager relative flex min-h-0 min-w-0 flex-1 flex-col overflow-clip",
                    mobileDockCovered && "invisible absolute inset-0 [content-visibility:hidden]"
                  )}
                  inert={mobileDockCovered}
                  aria-hidden={mobileDockCovered || undefined}
                >
                  <AnimationActivityScope active={!mobileDockCovered}>
                  <div
                    ref={dockTabSlide.trackRef}
                    className="app-mobile-dock-track group/dock-track flex min-h-0 flex-1 w-[400%] [transform:translateX(calc(var(--app-mobile-dock-slot,0)*-25%))]"
                    style={{ "--app-mobile-dock-slot": mobileDockSlot } as CSSProperties}
                  >
                    {/* One pane per dock tab, in DOCK_TAB_VIEWS order: Flow,
                        Memory, Agents, More. Each is independent; nothing is
                        swapped in place, so a tab's screen never rebuilds. */}
                    <div className={MOBILE_DOCK_PAGE_CLASS} inert={mobileDockSlot !== 0} aria-hidden={mobileDockSlot !== 0 || undefined}>
                      <FrozenDockPane active={!mobileDockCovered && mobileDockSlot === 0}>{mobileChannelListPane}</FrozenDockPane>
                    </div>
                    <div className={MOBILE_DOCK_PAGE_CLASS} inert={mobileDockSlot !== 1} aria-hidden={mobileDockSlot !== 1 || undefined}>
                      <FrozenDockPane active={!mobileDockCovered && mobileDockSlot === 1}>{pagesDockPane}</FrozenDockPane>
                    </div>
                    <div className={MOBILE_DOCK_PAGE_CLASS} inert={mobileDockSlot !== 2} aria-hidden={mobileDockSlot !== 2 || undefined}>
                      <FrozenDockPane active={!mobileDockCovered && mobileDockSlot === 2}>{statusSurface}</FrozenDockPane>
                    </div>
                    <div className={MOBILE_DOCK_PAGE_CLASS} inert={mobileDockSlot !== 3} aria-hidden={mobileDockSlot !== 3 || undefined}>
                      <FrozenDockPane active={!mobileDockCovered && mobileDockSlot === 3}>{moreSurface}</FrozenDockPane>
                    </div>
                  </div>
                  </AnimationActivityScope>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[calc(var(--app-mobile-dock-band,4.5rem)+0.5rem)] bg-gradient-to-t from-[var(--app-panel-paper,var(--background))] via-[color-mix(in_oklab,var(--app-panel-paper,var(--background))_78%,transparent)] to-transparent md:hidden"
                  />
                </div>
              )}
              {mobilePagePushed && (
                // On a phone an open page is a pushed screen over the Pages list.
                // Desktop lets the page view draw the margin/dock conversation itself.
                <div className="app-mobile-pushed-page relative flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
                  <div
                    className={cn(
                      "flex min-h-0 min-w-0 flex-1",
                      phonePageConversation && "pointer-events-none invisible absolute inset-0 [content-visibility:hidden]",
                    )}
                    inert={phonePageConversation}
                    aria-hidden={phonePageConversation || undefined}
                  >
                    <AnimationActivityScope active={!phonePageConversation}>{pagesViewSurface}</AnimationActivityScope>
                  </div>
                  {selectedChannel && selectedPageId && renderConversationSurface("beside-page")}
                </div>
              )}
              {mobilePagesEmptyMigration && (
                // Moving the Space to pages replaces the list while it is still empty.
                <div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row"
                  style={{ paddingTop: searchSurfaceActive ? "0px" : "var(--mobile-topbar-space)" }}>
                  <div className="flex min-h-0 min-w-0 flex-1">{pagesViewSurface}</div>
                </div>
              )}
              {/* The conversation surface stays mounted across New Conversation ->
                  persisted Channel and while no channel is open, so the editor DOM
                  never unmounts when a new conversation materializes. */}
              {view === "messages" && channelConversationSurface}
            </>
          ) : view === "pages" ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
              <div className="flex min-h-0 min-w-0 flex-1">{pagesViewSurface}</div>
              {selectedChannel && selectedPageId && isMobileViewport && renderConversationSurface("beside-page")}
            </div>
          ) : isMobileDockView ? (
            <>
            {/* Desktop renders just the active destination. */}
            {view === "messages" && !selectedChannel && mobileChannelListPane}
            {view === "more" && toolSurface}
            {view === "messages" && channelConversationSurface}
            </>
          ) : (
            toolSurface
          )}
          <LegacyMigrationBanner
            desktopContext={desktopContext}
            desktopUpdateStatus={desktopUpdateStatus}
            checkingDesktopUpdates={model.checkingDesktopUpdates}
            onCheckDesktopUpdates={() => void model.checkDesktopUpdates()}
            onInstallDesktopUpdate={requestDesktopUpdateInstall}
            mobileDockVisible={!companion && (isIOSNativeShell ? iosNativeDockVisible : mobileTabRootVisible)}
            mobileFabVisible={!companion && Boolean(mobileCreate)}
          />
          <DiagnosticsConsentPrompt
            token={token}
            onOpenSettings={openDiagnosticsSettings}
            mobileDockVisible={!companion && (isIOSNativeShell ? iosNativeDockVisible : mobileTabRootVisible)}
            mobileComposerVisible={false}
            mobileFabVisible={!companion && Boolean(mobileCreate)}
          />
        </main>
      </ListColumnResizeProvider>
      </div>
      {agentTraceTarget && (
        <AgentInstanceDetailWindow
          channel={selectedChannel}
          target={agentTraceTarget}
          traceReplicas={agentTraceReplicas}
          traceHistoryState={
            agentTraceHistoryPanelState?.targetKey === agentTraceHistoryTargetKey
              ? agentTraceHistoryPanelState
              : null
          }
          history={renderableHistory}
          channelId={selectedChannelId}
          stoppingAgentInstanceIds={stoppingAgentInstanceIds}
          reborningAgentInstanceIds={reborningAgentInstanceIds}
          onStopAgentInstance={stopDockInstance}
          onRebornAgentInstance={rebornDockInstance}
          onHandoffAgentInstance={handoffDockInstance}
          registrations={spaceRegistrations}
          onLoadOlder={loadOlderAgentTrace}
          onClose={closeAgentTraceStable}
        />
      )}
      <DesktopUpdateRestartDialog
        status={desktopUpdateStatus}
        open={desktopUpdateConfirmOpen}
        onCancel={cancelDesktopUpdate}
        onConfirm={confirmDesktopUpdate}
      />
    </div>
    </CodexVoiceProvider>
    </DocumentSessionPoolProvider>
    </OpeningHostPoolProvider>
    </ManageSecretsProvider>
    </MachineLinkProvider>
    </MessageReferenceCatalogProvider>
    </PresentedChannelTailContext.Provider>
    </RealtimeEventsContext.Provider>
    </WorkingCursorContext.Provider>
    </ChannelBlockStreamContext.Provider>
    </FlowSyncContext.Provider>
    </InstanceLiveContext.Provider>
    </RealtimeChannelsContext.Provider>
    </ReaderLocaleContext.Provider>
    </FaceSpaceContext.Provider>
    </AttachmentDropZoneProvider>
  );
}
