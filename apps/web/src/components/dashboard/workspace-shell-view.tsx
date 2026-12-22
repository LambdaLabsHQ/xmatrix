"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import {
  channelEditTailSlotOpen,
  liveInsertNewConversationCancelAction,
  liveInsertWindowKeydownEligible,
} from "@xmatrix/core-mbt";
import {
  AGENT_PRESETS,
  WEB_PROXY_ROUTES,
  automaticConversationName,
  browserPageMetadata,
  browserPageOf,
  channelPresenceInstances,
  channelVisibilityScope,
  discussionHead,
  isChannelResidentInstance,
  machineResourceObservation,
  onboardingStageOf,
  parseAutoLaunchMentions,
  parseNaturalInstanceId,
  presenceInstanceId,
  spaceVisibilityScope,
  type ChannelAttachment,
  type ChannelSnapshot,
  type FaceOf,
  type SerializedAgentInstance,
  type SpaceStandbyCollaborator,
} from "@xmatrix/protocol";
import { Loader2, Maximize2, X } from "lucide-react";
import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { channelTitle } from "@/components/dashboard/channel-links";
import { humanProfileFromSpaceMember } from "@/components/dashboard/human-profile-summary";
import type { PageEditOpening } from "@/components/dashboard/page-edit-cards";
import { decideSpaceJoinRequest, spaceJoinRequestsQueryOptions } from "@/components/dashboard/space-join-requests";
import { canInviteToSpace } from "@/components/dashboard/workspace-shell-recovered";
import { channelSidebarError } from "@/components/dashboard/workspace-sidebar-error";
import { DocumentSessionPoolProvider } from "@/components/document/document-session-context";
import type { TimelineEditBridge } from "@/components/document/document-flow-continuity";
import { DocumentSurface } from "@/components/document/document-surface";
import { LazyPagesSurface } from "@/components/document/lazy-pages-surface";
import { SelectionClipboardFeedback } from "@/components/document/selection-clipboard-feedback";
import { useConversationPages } from "@/components/pages/conversation-page-cards";
import {
  DreamRulesDialog,
  findSpaceDreamChannel,
  isSpaceDreamChannel,
} from "@/components/pages/page-overview-dream";
import {
  DREAM_PAGE_ID,
  DREAM_TITLE,
  OVERVIEW_PAGE_ID,
  OVERVIEW_TITLE,
  isVirtualPageId,
  overviewSystemStatus,
  type OverviewSystemRegistrationInput,
} from "@/components/pages/page-overview-model";
import { shouldOpenPageInRecentChanges } from "@/components/pages/page-open-source";
import {
  MobileFlowOverviewEntry,
  PageTreePanel,
  UnifiedOverviewEntry,
  pageLinksQuery,
  usePageTree,
} from "@/components/pages/page-tree-panel";
import type { QueuedPageSectionTarget } from "@/components/pages/pages-view";
import { AnimationActivityScope } from "@/components/ui/decoration-animation";
import { ErrorSlip } from "@/components/ui/error-notice";
import { CodexVoiceProvider } from "@/components/voice/codex-voice-provider";
import type { VoiceActiveSurface } from "@/components/voice/space-voice-context";
import { appAddressHref, appAddressOrigin } from "@/lib/app-address";
import { reportDesktopDaemonFailure } from "@/lib/desktop-daemon-failure-report";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import {
  announceEmbedClearPageThread,
  announceEmbedComposerFocused,
  announceEmbedComposerReady,
  announceEmbedContentHeight,
  announceEmbedEditingState,
  announceEmbedEngaged,
  announceEmbedMinimize,
  announceEmbedOutboxAck,
  announceEmbedOutboxRegister,
  announceEmbedPageThread,
  announceEmbedQuoteState,
  copyHostPassage,
  embedBrowserPage,
  isExtensionInlinePopover,
  openEmbedAddress,
  openEmbedInTab,
  openEmbedSidePanel,
  subscribeEmbedEarlyInput,
  subscribeEmbedFocusComposer,
  subscribeEmbedStageQuote,
  type EmbedStagedQuote,
} from "@/lib/extension-embed";
import { issueReportUrl } from "@/lib/issue-report";
import { ReaderLocaleContext, useOnboardingLocale } from "@/lib/onboarding-locale";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { STARTUP_REPORT_SETTLE_MS, markStartup, reportStartupTiming } from "@/lib/startup-timing";
import { openSupportHandoff } from "@/lib/support-handoff";
import { UserFacingProblem, describeError, userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { currentWebBuildId } from "@/lib/web-release-meta";
import dynamic from "@/web/dynamic";
import { sameValue } from "../../lib/same-value";
import { AgentAccessConfirmationHost } from "./agent-access";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { agentListGroups } from "./agent-list-groups";
import { AGENT_USAGE_REFRESH_MS } from "./agent-quota-usage";
import { useNow } from "./agent-work-intent";
import { BrowserReadApprovalDialog } from "./browser-read-approval-dialog";
import { ChannelApprovalsDock } from "./channel-approvals-dock";
import { channelAppPath } from "./channel-links";
import { channelWithOutgoing } from "./channel-outgoing-preview";
import { createChannelReferenceResolver } from "./channel-reference-resolver";
import { ChannelTransferQueue } from "./channel-transfer-queue";
import { CompanionDraftHeader, CompanionHeader } from "./companion-header";
import { extractTransferFiles } from "./composer-attachment-drop";
import {
  AttachmentDropZoneProvider,
  useAttachmentDropSink,
  type AttachmentDropPoint,
} from "./composer-attachment-drop-zone";
import { channelKey, editText, patchDraft } from "./composer-draft-algebra";
import type { ComposerInvocationDraft } from "./composer-invocation-bindings";
import { ConnectionStatus } from "./connection-status";
import { ConnectorActionApproval, useConnectorActionApprovals } from "./connector-action-approval";
import {
  resolveConversationSurfaceTarget,
  surfaceBoundChannel,
  surfaceTailCommitResetKey,
  surfaceTailDraftKey,
  type DraftChannelSessionState,
} from "./conversation-surface-target";
import { CrossSpaceReadCard, useChannelPendingCrossSpaceReads } from "./cross-space-read-card";
import { DiagnosticsConsentPrompt } from "./diagnostics-consent-prompt";
import {
  DocumentComposeActionsContext,
  DocumentComposeContext,
  DraftChannelHeaderBar,
  DraftFlowDetailsDrawer,
  buildBoundEditOptions,
  buildInlineBlockCommitInput,
  buildNewConversationSendSnapshotSync,
  resolveBoundTimelineItem,
  useLiveInsertCommitOwner,
  type DocumentComposeActionsContextValue,
  type DocumentComposeContextValue,
  type InlineBlockCommitInput,
} from "./document-block-controls";
import { DraftStandbyCollaboratorBar } from "./draft-standby-collaborator";
import { summarizeSpaceAgentRegistrations } from "./draft-standby-state";
import { FaceSpaceContext } from "./face";
import { FastConversationSwitchBoundary } from "./fast-channel-switch-stage";
import { listenForForegroundRefresh } from "./foreground-refresh";
import type { HandoffActionResult } from "./handoff-candidates";
import { harnessSpaceKey } from "./harness-space-switch";
import { InvocationInspectorProvider } from "./invocation-inspector-context";
import {
  LazyLiveBlockEditor as LiveBlockEditor,
  preloadLiveBlockEditor,
  type LiveBlockCommitMeta,
  type LiveBlockCompletionContext,
  type LiveBlockEditorProps,
  type LiveBlockUploadHandle,
} from "./lazy-live-block-editor";
import { LegacyMigrationBanner } from "./legacy-migration-banner";
import { ListColumnResizeHandle, ListColumnResizeProvider } from "./list-column-resize";
import type { CreateAction } from "./list-create";
import { shouldIgnoreChannelTailKeydown } from "./live-block-dom-helpers";
import type { LiveBlockOpeningReceipt } from "./live-block-editor";
import { LiveWorkControlsContext, type LiveWorkControls } from "./live-work-mark";
import { MachineLinkProvider, type MachineLinks } from "./machine-link";
import { machineUnresponsive } from "./machine-list-row";
import { machineGlanceReadings, machineLoadReadings, meterTone } from "./machine-load";
import {
  MessageReferenceCatalogProvider,
  channelReferences,
  type ChannelReference,
  type MessageReferenceCatalog,
} from "./message-reference-catalog";
import { MessageTimelineSkeleton } from "./message-timeline-skeleton";
import { resolveIosThermalPolicy, resolveMobileDockVisibility } from "./mobile-dock-policy";
import {
  DockTabSlideLayer,
  MobileListTransitionLayer,
  SlidingCreateFab,
  SlidingMobileTabDock,
} from "./mobile-transition-layers";
import { registrationListed } from "./my-agents-registrations";
import { readNativeClipboardImageFiles, shouldQueryNativeClipboardImages } from "./native-clipboard-images";
import { OpeningHostPoolProvider } from "./opening-host-pool";
import { OpeningStandbyBar } from "./opening-standby";
import { getPreloadedMessageTimeline, preloadMessageTimeline } from "./preloaded-message-timeline";
import { PresentedChannelTailContext } from "./presented-channel-tail";
import {
  RealtimeChannelsContext,
  RealtimeEventsContext,
  sameComposerChannelMetadata,
  useRealtimeChannelValue,
} from "./realtime-channels";
import { realtimeCollectionAny } from "./realtime-collection";
import { signedOutRegistrations, uninstalledRegistrations } from "./registration-health-derive";
import {
  DESKTOP_DETAILS_DRAWER_CLASS_NAME,
  DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_ROW_CLASS_NAME,
} from "./row-frames";
import { ManageSecretsProvider } from "./secret-request-card";
import { MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";
import { spaceAgentSetupState } from "./space-agent-setup";
import { SpaceAllowanceNotice, useSpaceAllowance } from "./space-allowance-notice";
import { SPACE_BILLING_SECTION } from "./space-billing";
import { composeFirstTaskMessage, spaceFirstTaskState } from "./space-first-task";
import { SpaceFirstTaskCard } from "./space-first-task-card";
import { reviewChosenWorkspace, type ChosenWorkspace } from "./space-first-task-choose-workspace";
import { machinesInSpace, spaceChannelIdSet } from "./space-scoped-tool-content";
import { StagedQuoteSlip } from "./staged-quote-slip";
import { startConversation } from "./start-conversation";
import { useFleetStatus } from "./status-view";
import { SupportHandoffDialog } from "./support-handoff-dialog";
import { ToolPaper } from "./tool-split";
import { closeViewSelection } from "./url-query-state";
import { isChannelRevokedOrMissingError } from "./use-channel-catalog-paging";
import {
  ChannelBlockStreamContext,
  FlowSyncContext,
  InstanceLiveContext,
} from "./use-channel-live";
import { useDockTabSlide } from "./use-dock-tab-slide";
import { useExtensionCompanion } from "./use-extension-companion";
import { useInstalledHarnesses } from "./use-installed-harnesses";
import { useMobileListTransition } from "./use-mobile-list-transition";
import { usePlatformAdminCapability } from "./use-platform-admin-capability";
import { registrationTupleId } from "./use-registration-command";
import { usePrepareSpaceStandby, useSpaceStandbyCollaborator } from "./use-standby-collaborator";
import { useBrowserBackEntry, useSystemBackHandler } from "./use-system-back";
import { WorkingCursorContext } from "./use-working-cursor";
import type { WorkspaceShellModel } from "./use-workspace-shell-actions";
import {
  ActiveToolSurfaceLoading,
  ActiveToolViewContext,
  ChannelDetailsSkeleton,
  ToolDetailSkeleton,
} from "./view-skeletons";
import type { AgentTraceTarget } from "./workspace-composer-dialogs";
import { searchWorkspacePages } from "./workspace-message-search";
import {
  WorkspaceHistoryNav,
  useWorkspaceNavShortcuts,
  useWorkspaceNavTitleSync,
} from "./workspace-nav-controls";
import type { SearchFilters } from "./workspace-search-model";
import { channelHasWorkInHand } from "./workspace-shell-chrome";
import { spacePreferredLanguage } from "./workspace-shell-formatters";
import {
  isTimelineNearBottom,
  observeTimelineContentResize,
  scrollTimelineToBottom,
  useStableCallback,
} from "./workspace-shell-helpers";
import { channelRecentActivityMs } from "./workspace-shell-helpers-extra";
import type { TimelineItem } from "./workspace-shell-message-model";
import {
  CONVERSATION_QUERY,
  ChannelBottomDock,
  ChannelDetails,
  ChannelHeader,
  ChannelSidebar,
  DesktopUpdateRailButton,
  DesktopUpdateRestartDialog,
  GlobalSearchBar,
  MobileChannelChatList,
  MobileChannelSummaryPlaque,
  StartupShell,
  TopWorkspaceBar,
  WorkspaceRail,
  latestChannelConnectorStateMessageId,
  registerWorkspace,
  replaceChannel,
  replaceWorkspace,
  sortProjects,
  useChannelCatalogPaging,
  useConversationCatalogStatus,
  usePendingChannelNavigation,
} from "./workspace-shell-modules";
import {
  DOCK_TAB_VIEWS,
  MORE_TAB_VIEWS,
  SPLIT_TOOL_VIEWS,
  currentBrowserLocation,
  dockTabOf,
  isFleetView,
  mobileBackState,
  pagesViewSelection,
  viewForRouteSegment,
  viewLabels,
  type AppView,
} from "./workspace-shell-navigation";
import { presenceDisplayStatus, presenceStatusLabel } from "./workspace-shell-presence";
import {
  spaceRoleFor as transferSpaceRole,
  uploadDocumentAttachment,
  type DocumentAttachmentUploadOptions,
} from "./workspace-shell-recovered";
import { ZeroSpaceStartScreen } from "./zero-space-start-screen";

const MOBILE_DOCK_PAGE_CLASS =
  "app-mobile-dock-page flex min-w-0 min-h-0 w-1/4 flex-none flex-col overflow-clip [&[inert]]:pointer-events-none [&[inert]]:invisible [&[inert]]:[content-visibility:hidden] group-data-[dock-sliding=true]/dock-track:[&[inert]]:visible group-data-[dock-sliding=true]/dock-track:[&[inert]]:[content-visibility:visible]";

const FrozenDockPane = memo(
  function FrozenDockPane({ active, children }: {
    readonly active: boolean;
    readonly children: ReactNode
  }) {
    return <AnimationActivityScope active={active}>{children}</AnimationActivityScope>;
  },
  (prev, next) => !prev.active && !next.active && Boolean(prev.children) === Boolean(next.children),
);

const noopMessageExposed = () => undefined;
const loadTimeline = () => preloadMessageTimeline();
const MessageTimeline = dynamic(loadTimeline, {
  loading: () => <MessageTimelineSkeleton messageCount={3} />,
  initialResolved: getPreloadedMessageTimeline,
});
if (
  typeof window !== "undefined" &&
  (window.location.pathname === "/app" || window.location.pathname.startsWith("/app/") ||
    window.location.pathname === "/workspace" || window.location.pathname.startsWith("/workspace/"))
) {
  void MessageTimeline.preload().catch(() => undefined);
}
const WelcomeRecovery = dynamic(() => import("./onboarding-message").then((m) => m.WelcomeRecovery));
const FlowPlacedMemoryWindows = dynamic(() => import("./memory-live-block-window").then((m) => m.FlowPlacedMemoryWindows));
const FlowHistoryView = dynamic(() => import("./flow-history-view").then((m) => m.FlowHistoryView), {
  loading: () => <ToolDetailSkeleton label="Loading history" />,
});
const SpaceAgentSetupCard = dynamic(() => import("./space-agent-setup-card").then((m) => m.SpaceAgentSetupCard), {
  loading: () => <ToolDetailSkeleton label="Loading setup" />,
});
const ToolSurface = dynamic(() => import("./workspace-tool-surface").then((m) => m.ToolSurface), {
  ssr: false, loading: () => <ActiveToolSurfaceLoading />,
});
const AgentConfigPage = dynamic(() => import("./agent-config-page").then((m) => m.AgentConfigPage), {
  ssr: false, loading: () => <ToolPaper label="Agent"><ToolDetailSkeleton label="Loading" /></ToolPaper>,
});
const AgentInstanceDetailWindow = dynamic(() => import("./agent-trace-window").then((m) => m.AgentInstanceDetailWindow), {
  ssr: false,
  loading: () => null,
});
const ChannelDeletionDialog = dynamic(() => import("./channel-deletion-dialog").then((m) => m.ChannelDeletionDialog), {
  ssr: false,
  loading: () => null,
});
const FlowShareDialog = dynamic(() => import("./flow-share-dialog").then((m) => m.FlowShareDialog), {
  ssr: false,
  loading: () => null,
});
const WorkspaceSearchDialog = dynamic(() => import("./workspace-search").then((m) => m.WorkspaceSearchDialog), {
  ssr: false,
  loading: () => null,
});

const NO_PAGES: NonNullable<ReturnType<typeof usePageTree>["data"]> = [];
const EMPTY_TIMELINE: TimelineItem[] = [];
const EMPTY_OWN_WEB_PAGES: { title: string; href: string }[] = [];

function resolveCoEditableBlockIdAtPoint(point: AttachmentDropPoint | undefined): string | null {
  if (!point || typeof document === "undefined") return null;
  const hit = document.elementFromPoint(point.clientX, point.clientY);
  if (!hit || hit.closest('[role="dialog"], [role="alertdialog"], [data-inline-comment-slot="true"]')) return null;
  const coEditable = hit.closest<HTMLElement>('[data-coeditable-block="true"]');
  if (!coEditable) return null;
  const bodyHost = coEditable.matches(`[${MESSAGE_BODY_ATTRIBUTE}]`) ? coEditable : coEditable.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`);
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
    id: sinkId, priority: 10, active, label,
    onCandidates: (candidates, point) => {
      const files = candidates.filter((candidate) => !candidate.isDirectory).map((candidate) => candidate.file);
      if (files.length > 0) onDropFiles(files, point);
    },
  });
  return null;
}

function DeferredDetails({ channel, timeline, history, fallback = null, children }: {
  channel: WorkspaceShellModel["selectedChannel"];
  timeline: WorkspaceShellModel["timeline"];
  history: WorkspaceShellModel["renderableHistory"];
  fallback?: ReactNode;
  children: (
    channel: NonNullable<WorkspaceShellModel["selectedChannel"]>,
    timeline: WorkspaceShellModel["timeline"],
    history: WorkspaceShellModel["renderableHistory"],
  ) => ReactNode;
}) {
  const [deferred, setDeferred] = useState(() => ({ channel, timeline, history }));
  useEffect(() => {
    if (deferred.channel === channel && deferred.timeline === timeline && deferred.history === history) return;
    if (!channel || !deferred.channel) {
      setDeferred({ channel, timeline, history });
      return;
    }
    let timer = 0;
    const raf = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => { setDeferred({ channel, timeline, history }); }, 0);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
    };
  }, [channel, deferred.channel, deferred.history, deferred.timeline, history, timeline]);
  const shown = channel ? (deferred.channel ?? channel) : null;
  return shown ? children(shown, deferred.channel ? deferred.timeline : timeline, deferred.channel ? deferred.history : history) : fallback;
}

function WorkspaceShellProviders({
  model,
  currentSpaceId,
  welcomeLocale,
  workingCursorContextValue,
  messageReferenceCatalog,
  machineLinks,
  manageSecrets,
  user,
  token,
  spaceName,
  voiceActiveSurface,
  selectedChannelId,
  voicePages,
  voiceChannels,
  agentRegistrations,
  renderableHistory,
  openPage,
  selectSearchChannel,
  setChannels,
  children,
}: {
  model: WorkspaceShellModel;
  currentSpaceId: string | null;
  welcomeLocale: "en" | "zh";
  workingCursorContextValue: {
    store: WorkspaceShellModel["channelLive"]["presence"];
    drafts: WorkspaceShellModel["channelLive"]["drafts"];
    reportHumanPresence: WorkspaceShellModel["channelLive"]["reportHumanPresence"];
    sendLiveBlockDraft: WorkspaceShellModel["channelLive"]["sendLiveBlockDraft"];
  };
  messageReferenceCatalog: MessageReferenceCatalog;
  machineLinks: MachineLinks;
  manageSecrets: () => void;
  user: NonNullable<WorkspaceShellModel["user"]>;
  token: string | undefined;
  spaceName: string;
  voiceActiveSurface: VoiceActiveSurface;
  selectedChannelId: string | null;
  voicePages: Array<{
    pageId: string;
    parentPageId: string | null;
    title: string;
    position: string;
    accessMode: "open" | "restricted"
  }>;
  voiceChannels: Array<{
    id: string;
    name: string;
    topic: string | null;
    summary: string | null;
    mode: "open" | "closed"
  }>;
  agentRegistrations: NonNullable<ReturnType<typeof useAgentRegistrationCatalog>["data"]>["registrations"];
  renderableHistory: WorkspaceShellModel["renderableHistory"];
  openPage: WorkspaceShellModel["openPage"];
  selectSearchChannel: (channelId: string) => void;
  setChannels: WorkspaceShellModel["setChannels"];
  children: ReactNode;
}) {
  return (
    <FaceSpaceContext.Provider value={currentSpaceId}>
      <ReaderLocaleContext.Provider value={welcomeLocale}>
        <SelectionClipboardFeedback />
        <RealtimeChannelsContext.Provider value={model.realtimeChannels}>
          <InstanceLiveContext.Provider value={model.channelLive.store}>
            <FlowSyncContext.Provider value={model.historyBook}>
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
                                  spaceName={spaceName}
                                  activeSurface={voiceActiveSurface}
                                  activeChannelId={selectedChannelId}
                                  pages={voicePages}
                                  channels={voiceChannels}
                                  agentRegistrations={agentRegistrations}
                                  activeChannelMessages={renderableHistory}
                                  onOpenPage={openPage}
                                  onOpenChannel={selectSearchChannel}
                                  onChannelCreated={(created) => setChannels((current) => replaceChannel(current, created))}
                                >
                                  {children}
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
  );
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

  const isSpaceAdmin = (space: typeof currentSpace) =>
    Boolean(space && user && ["owner", "admin"].includes(transferSpaceRole(space, user.id) || ""));
  const isSelectedChannelSpaceAdmin = Boolean(
    selectedChannel && isSpaceAdmin(spaces.find((space) => space.id === selectedChannel.spaceId) ?? null),
  );
  const canDeleteSelectedChannel = isSelectedChannelSpaceAdmin;

  const workingCursorContextValue = useMemo(() => ({
    store: model.channelLive.presence,
    drafts: model.channelLive.drafts,
    reportHumanPresence: model.channelLive.reportHumanPresence,
    sendLiveBlockDraft: model.channelLive.sendLiveBlockDraft,
  }), [model.channelLive]);
  const openAgentTraceStable = useStableCallback((target: AgentTraceTarget) => { openAgentTrace(target); });
  const closeAgentTraceStable = useStableCallback(() => { closeAgentTrace(); });
  const requestDesktopUpdateInstall = () => {
    if (desktopUpdateStatus?.state === "downloaded") setDesktopUpdateConfirmOpen(true);
    else void installDesktopUpdate();
  };

  const loadedSpaceIds = useMemo(() => (currentSpaceId ? [currentSpaceId] : []), [currentSpaceId]);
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
    if (currentSpaceId && (startupRootPage.loaded || startupRootPage.error)) setSettledStartupCatalogKey(startupCatalogKey);
  }, [currentSpaceId, startupCatalogKey, startupRootPage.loaded, startupRootPage.error, setSettledStartupCatalogKey]);

  const navigatePendingChannel = useStableCallback((
    channelId: string,
    messageId?: string,
    options?: { readonly sequence?: number; readonly includeUrlHash?: boolean },
  ) => navigateToChannel(channelId, messageId, options?.sequence, undefined, options));
  const { requestChannelNavigation, pendingChannelNavigationId } = usePendingChannelNavigation(channels, channelsRef, navigatePendingChannel);
  const resolveCachedRow = useStableCallback((id: string) => {
    if (!currentSpaceId || currentSpaceCatalog.spaceId !== currentSpaceId) return;
    if (channelsRef.current.some((row) => row.id === id) || !cachedCatalogChannels.some((row) => row.id === id && row.spaceId === currentSpaceId)) return;
    const spaceId = currentSpaceId;
    void currentSpaceCatalog.resolve([id]).then((result) => {
      if (!result.channels.some((row) => row.id === id) && !channelsRef.current.some((row) => row.id === id) && !model.realtimeChannels.get(id)) {
        revokeProvisionalChannel(id, spaceId);
      }
    }).catch((err: unknown) => {
      if (isChannelRevokedOrMissingError(err)) revokeProvisionalChannel(id, spaceId);
    });
  });
  useEffect(() => {
    if (pendingChannelNavigationId && currentSpaceCatalog.spaceId) resolveCachedRow(pendingChannelNavigationId);
  }, [currentSpaceCatalog.spaceId, pendingChannelNavigationId, resolveCachedRow]);

  const channelsLoaded = Boolean(token && currentSpaceId) && !loadingWorkspace && startupRootPage.loaded && !startupRootPage.error;
  const catalogPending = !channelsLoaded && !startupRootPage.error;
  const registrationCatalog = useAgentRegistrationCatalog(currentSpaceId ?? "", token ?? "", Boolean(token && currentSpaceId));
  const spaceAgents = useMemo(
    () => (registrationCatalog.data?.registrations ?? []).filter(registrationListed).map((r) => ({
      id: registrationTupleId(r.key),
      name: r.displayName,
      spaceId: r.key.spaceId,
    })),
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
    return installedFleet.set(harnessSpaceKey(currentSpaceId, user.id, desktopContext.machineId, presetId), preset, true)
      .finally(() => {
        bringingLocalLock.current = false;
        setBringingLocal(false);
      });
  }
  const keepHarnessSetup = installedFleet.enablingAll || bringingLocal || Boolean(installedFleet.error && installedFleet.candidates.length > 0);
  const agentsLoaded = Boolean(token) && !loadingWorkspace && registrationCatalog.isSuccess;
  const spaceAgentsUnreachable = registrationCatalog.isError;
  const spaceAgentSetup = useMemo(
    () => spaceAgentSetupState({
      channelsLoaded, agentsLoaded, spaceAgentsUnreachable,
      spaceAgentCount: keepHarnessSetup ? 0 : (registrationCatalog.data?.registrations ?? []).filter((r) => r.state === "enabled").length,
      desktopAvailable: Boolean(desktopBridge),
      discoveryAvailable: Boolean(desktopBridge?.discoverAgentPresets),
      loadingDiscoveries: loadingAgentPresetDiscoveries,
      daemonStatus: desktopDaemonStatus,
      discoveries: agentPresetDiscoveries,
    }),
    [agentPresetDiscoveries, registrationCatalog.data, keepHarnessSetup, desktopBridge, desktopDaemonStatus, loadingAgentPresetDiscoveries, channelsLoaded, agentsLoaded, spaceAgentsUnreachable],
  );
  const spaceChannelCount = useMemo(() => {
    if (!currentSpaceId) return channels.length > 0 ? 1 : 0;
    if (startupRootPage.hasRows) return 1;
    return channels.some((channel) => channel.spaceId === currentSpaceId) ? 1 : 0;
  }, [channels, currentSpaceId, startupRootPage.hasRows]);
  const spaceFirstTask = useMemo(
    () => spaceFirstTaskState({
      channelsLoaded, agentsLoaded, spaceAgents, spaceChannelCount, spaceId: currentSpaceId,
      folderPickerAvailable: Boolean(desktopBridge?.chooseWorkspaceDirectory),
    }),
    [spaceAgents, spaceChannelCount, currentSpaceId, desktopBridge, channelsLoaded, agentsLoaded],
  );

  const welcomeSpaceId = token && channelsLoaded && agentsLoaded && spaceChannelCount === 0 ? currentSpaceId : null;
  const welcomeLocale = useOnboardingLocale(currentSpaceId, token, user?.id);
  const welcomeQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "" }, "space-welcome", [currentSpaceId ?? ""]),
    enabled: Boolean(welcomeSpaceId && token),
    staleTime: Infinity, gcTime: Infinity, retry: false,
    queryFn: async () => {
      try {
        const { channelId } = await xmatrixApiRequest<{ channelId: string | null }>({
          url: WEB_PROXY_ROUTES.space_welcome(welcomeSpaceId!), token: token!, method: "POST", body: { locale: welcomeLocale },
        });
        if (!channelId) return null;
        void currentSpaceCatalog.load(CONVERSATION_QUERY, { force: true });
        if (!isMobileViewport && !desktopBridge?.discoverAgentPresets) requestChannelNavigation(channelId);
        return channelId;
      } catch (err: unknown) {
        console.warn("[xmatrix] welcome conversation unavailable", err);
        return null;
      }
    },
  });
  const welcomePending = Boolean(welcomeSpaceId && welcomeQuery.isPending);
  const welcomeChannelId = welcomeQuery.data ?? undefined;
  const desktopWelcomeOpened = useRef<string | null>(null);
  useEffect(() => {
    if (!welcomeChannelId || !desktopBridge?.discoverAgentPresets || spaceAgents.length === 0 || selectedChannel || desktopWelcomeOpened.current === welcomeChannelId) return;
    desktopWelcomeOpened.current = welcomeChannelId;
    requestChannelNavigation(welcomeChannelId);
  }, [welcomeChannelId, desktopBridge, spaceAgents.length, selectedChannel, requestChannelNavigation]);

  const resolvingConversation = view === "messages" && !selectedChannel && Boolean(
    routeChannelId || (catalogPending && (routeInfo.channelKey || routeInfo.legacyChannelId || selectedChannelId)),
  );
  const emptyLanding = !selectedChannel && !resolvingConversation;
  const showSpaceAgentSetup = (spaceAgentSetup.kind !== "hidden" || keepHarnessSetup) && emptyLanding && !welcomePending;
  const showSpaceFirstTask = !showSpaceAgentSetup && spaceFirstTask.kind !== "hidden" && emptyLanding;
  const { ready: linkedConversationPages, pending: pendingConversationPages } = useConversationPages({
    spaceId: selectedChannel?.spaceId ?? "",
    conversationId: selectedChannel?.id ?? "",
    token: !model.awaitingOpeningMemory && canUseSelectedChannel && selectedChannel && !composingConversation ? (token ?? null) : null,
  });
  const linkedMemoryPageIds = useMemo(
    () => (!isMobileViewport && view === "messages" && linkedConversationPages.length > 0
      ? new Set(linkedConversationPages.map((p) => p.pageId))
      : undefined),
    [isMobileViewport, linkedConversationPages, view],
  );
  const selectedPageLinksQuery = useQuery({
    ...pageLinksQuery(user?.id ?? null, currentSpaceId ?? "", selectedPageId ?? "", token ?? ""),
    enabled: Boolean(!isMobileViewport && view === "pages" && user?.id && currentSpaceId && token && selectedPageId && !isVirtualPageId(selectedPageId)),
  });
  const linkedFlowChannelIds = useMemo(() => {
    const links = selectedPageLinksQuery.data?.links;
    return links?.length ? new Set(links.map((link) => link.conversationId)) : undefined;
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
        const registered = await registerWorkspace(token, outcome.workspace);
        setProjects((current) => sortProjects(replaceWorkspace(current, registered)));
        setFirstTaskWorkspace(outcome.workspace);
      })
      .catch((err: unknown) => { setFirstTaskError(userErrorMessage(err, "Couldn't use that folder")); })
      .finally(() => { setFirstTaskBusy(false); });
  }

  function startFirstTask(message: string) {
    if (!token || !user || !currentSpaceId || spaceFirstTask.kind !== "needs-workspace" || !firstTaskWorkspace) return Promise.resolve();
    const composed = composeFirstTaskMessage({ workspacePath: firstTaskWorkspace.canonicalCwd, message });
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
      .catch((err: unknown) => { setFirstTaskError(userErrorMessage(err, "Couldn't start the conversation")); })
      .finally(() => { setFirstTaskBusy(false); });
  }

  const platformAdmin = usePlatformAdminCapability(token);
  const isIOSNativeShell = desktopBridge?.client === "ios" || desktopBridge?.platform === "ios";
  const mobileDockPager = isMobileViewport || isIOSNativeShell || desktopBridge?.client === "android" || desktopBridge?.platform === "android";
  const [mountedDockTabs, setMountedDockTabs] = useState<AppView[]>(() => [dockTabOf(view)]);
  useEffect(() => {
    const tab = dockTabOf(view);
    setMountedDockTabs((current) => (current.includes(tab) ? current : [...current, tab]));
  }, [view]);
  useEffect(() => {
    if (!mobileDockPager || !startupBackgroundReady) return;
    startTransition(() => {
      setMountedDockTabs((current) => (DOCK_TAB_VIEWS.every((tab) => current.includes(tab)) ? current : [...DOCK_TAB_VIEWS]));
    });
  }, [mobileDockPager, startupBackgroundReady]);
  const dockTabMounted = (tab: AppView) => tab === dockTabOf(view) || mountedDockTabs.includes(tab);
  const mobileDockView: AppView = isMobileViewport && view === "pages" && selectedPageId === OVERVIEW_PAGE_ID ? "messages" : dockTabOf(view);
  const mobileDockSlot = DOCK_TAB_VIEWS.indexOf(mobileDockView);
  const isMobileDockView = view === "messages" || view === "more";
  const mobilePagePushed = Boolean(mobileDockPager && view === "pages" && selectedPageId);
  const mobileDockCoveredBeforePages = (view === "messages" && (Boolean(selectedChannel) || composingConversation)) || mobilePagePushed;

  const [searchSurfaceMounted, setSearchSurfaceMounted] = useState(false);
  if (workspaceSearchOpen && !searchSurfaceMounted) setSearchSurfaceMounted(true);
  const searchSurfaceActive = workspaceSearchOpen || searchSurfaceMounted;
  const handleSearchExited = useCallback(() => setSearchSurfaceMounted(false), []);

  const phonePageOpen = isMobileViewport && view === "pages" && Boolean(selectedPageId);
  const phonePageConversation = phonePageOpen && Boolean(selectedChannel);
  const [pageFromOverview, setPageFromOverview] = useState<string | null>(null);
  useEffect(() => { if (pageFromOverview && selectedPageId !== pageFromOverview) setPageFromOverview(null); }, [pageFromOverview, selectedPageId]);
  const leavePage = useStableCallback(() => {
    if (selectedPageId && selectedPageId === pageFromOverview) openPage(OVERVIEW_PAGE_ID, { replace: true });
    else if (isMobileViewport && selectedPageId === OVERVIEW_PAGE_ID) closePage({ toFlow: true });
    else closePage();
  });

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
    onBack: () => { if (view === "pages") leavePage(); else backToChannelList(); },
  });

  const dockTabTapped = useRef(false);
  const dockTabSlide = useDockTabSlide({
    tabTapped: dockTabTapped,
    slot: mobileDockSlot,
    view,
    tabRootShowing: isMobileViewport && mobileDockPager && !mobileDockCoveredBeforePages && !(view === "pages" && selectedPageId) &&
      !agentConfigDialog && !searchSurfaceActive && DOCK_TAB_VIEWS.includes(view),
    rootRef: shellRootRef,
  });
  const mountDockTabAsync = useStableCallback((tab: AppView) => {
    startTransition(() => { setMountedDockTabs((current) => (current.includes(tab) ? current : [...current, tab])); });
  });
  const changeDockTab = useStableCallback((next: AppView) => {
    if (workspaceSearchOpen) setWorkspaceSearchOpen(false);
    if (mobileChannelDetailsOpen) closeMobileChannelDetails();
    if (agentConfigDialog) setAgentConfigDialog(null);
    if (next === "messages") {
      if (view === "pages" && selectedPageId === OVERVIEW_PAGE_ID) {
        closePage({ toFlow: true });
        return;
      }
      if (view === "messages" && composingConversation) {
        setComposingConversation(false);
        return;
      }
      if (view === "messages" && selectedChannelId) {
        backToChannelList();
        return;
      }
    }
    if (next === "pages" && view === "pages" && selectedPageId) {
      if (selectedPageId === OVERVIEW_PAGE_ID) {
        changeAppView("pages");
        return;
      }
      setPageFromOverview(null);
      closePage();
      return;
    }
    if (composingConversation) setComposingConversation(false);
    if (pageFromOverview) setPageFromOverview(null);
    const nextSlot = DOCK_TAB_VIEWS.indexOf(dockTabOf(next));
    const create = (next === "messages" && canCreateChannel) || next === "pages";
    if (dockTabSlide.slideTo(nextSlot, () => changeAppViewRef.current(next), {
      create,
      onStart: () => mountDockTabAsync(dockTabOf(next)),
    })) return;
    dockTabTapped.current = nextSlot !== mobileDockSlot;
    changeAppView(next);
  });

  const pageConversation = useCallback((conversationId: string) => {
    const channel = channels.find((item) => item.id === conversationId);
    return channel ? channelWithOutgoing(channel, outgoingMessages, user) : null;
  }, [channels, outgoingMessages, user]);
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
    void readPageConversation(conversationId).catch(() => askedPageConversations.current.delete(conversationId));
  }, [readPageConversation]);

  const pageTree = usePageTree(currentSpaceId, token ?? "", {
    live: view === "pages",
    enabled: view === "pages" || startupBackgroundReady,
  });
  const spaceChannels = useMemo(() => channels.filter((channel) => channel.spaceId === currentSpaceId), [channels, currentSpaceId]);

  const [dreamOpening, setDreamOpening] = useState(false);
  const [dreamTriggering, setDreamTriggering] = useState(false);
  const [dreamActionError, setDreamActionError] = useState<string | null>(null);
  useEffect(() => { setDreamActionError(null); }, [currentSpaceId, selectedChannelId]);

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
      const targetId = read.channelExists && read.channelId ? read.channelId : (await pageApi.runDream(currentSpaceId, token)).channelId;
      if (targetId) {
        void readPageConversation(targetId);
        requestChannelNavigation(targetId);
      }
    } catch (err) {
      setDreamActionError(userErrorMessage(err, "That didn't work"));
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
    } catch (err) {
      setDreamActionError(userErrorMessage(err, "That didn't work"));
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
    if (view === "pages" && selectedPageId && !isVirtualPageId(selectedPageId)) {
      const pageSummary = pageTree.data?.find((p) => p.pageId === selectedPageId);
      return {
        kind: "page",
        id: selectedPageId,
        title: pageSummary?.title ?? "Page",
        isRestricted: pageSummary ? pageSummary.accessMode !== "open" : true,
      };
    }
    if (selectedChannel) return {
      kind: "channel",
      id: selectedChannel.id,
      title: channelTitle(selectedChannel),
      isRestricted: selectedChannel.mode === "closed",
    };
    return { kind: "space", id: currentSpaceId ?? "", title: currentSpace?.name ?? "Space" };
  }, [currentSpace?.name, currentSpaceId, pageTree.data, selectedChannel, selectedPageId, view]);

  const searchPages = useMemo(() => (token && currentSpaceId ? (query: string) => searchWorkspacePages({
    token,
    spaceId: currentSpaceId,
    query,
  }) : undefined), [currentSpaceId, token]);
  const searchHereFilters = useMemo<SearchFilters>(
    () => (workspaceSearchHere && view === "messages" && selectedChannel ? { channel: {
      id: selectedChannel.id,
      label: channelTitle(selectedChannel),
    } } : {}),
    [selectedChannel, view, workspaceSearchHere],
  );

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
    if (!blockId && !opening?.from && !opening?.focusTexts?.length && !opening?.initialMode) {
      bridge.pending = null;
      openPage(pageId);
      return;
    }
    const target: QueuedPageSectionTarget = {
      pageId,
      blockId: blockId ?? "",
      ...(opening ? { opening } : {}),
      seq: (bridge.seq += 1),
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
    if (treeReveal && (view !== "pages" || treeReveal.spaceId !== currentSpaceId || (selectedPageId && selectedPageId !== treeReveal.pageId))) {
      setTreeReveal(null);
    }
  }, [currentSpaceId, selectedPageId, treeReveal, view]);
  const openPageFromMemoryList = useStableCallback((pageId: string, options?: {
    readonly fromRecent?: boolean;
    readonly headRevision?: number
  }) => {
    if (!isVirtualPageId(pageId) && shouldOpenPageInRecentChanges(options?.fromRecent ? "recent" : "tree", options?.headRevision)) {
      openPageAt(pageId, null, { initialMode: "changes" });
      return;
    }
    openPage(pageId);
  });

  const navigateToChannelRef = useRef(navigateToChannel);
  navigateToChannelRef.current = navigateToChannel;
  const [channelRefResolutionVersion, bumpChannelRefResolution] = useReducer((version: number) => version + 1, 0);
  const channelRefPagingRef = useRef(channelCatalogPaging);
  channelRefPagingRef.current = channelCatalogPaging;
  const channelRefReadySpaceId = currentSpaceId && channelCatalogPaging.forSpace(currentSpaceId).spaceId === currentSpaceId ? currentSpaceId : null;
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
  const requestChannelReference = useCallback((channelId: string) => { getChannelRefResolver().request(channelRefSpaceIdRef.current, channelId); }, [getChannelRefResolver]);
  const openChannelReference = useCallback((channelId: string) => {
    if (channelsByIdRef.current.has(channelId)) {
      navigateToChannelRef.current(channelId);
      return;
    }
    const spaceId = channelRefSpaceIdRef.current;
    if (!spaceId) return;
    void channelRefPagingRef.current.forSpace(spaceId).resolve([channelId]).then((resolved) => {
      if (resolved.channels.some((channel) => channel.id === channelId)) navigateToChannelRef.current(channelId);
    }).catch(() => undefined);
  }, []);

  const channelReferencesRef = useRef<readonly ChannelReference[]>([]);
  const referenceChannels = useMemo(() => (channelReferencesRef.current = channelReferences(channelReferencesRef.current, channels)), [channels]);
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
      channelResolutionState: activeSpaceId ? (channelId) => (readySpaceId ? getChannelRefResolver().stateOf(readySpaceId, channelId) : "resolving") : undefined,
    };
  }, [channelRefReadySpaceId, channelRefResolutionVersion, currentSpaceId, getChannelRefResolver, openChannelReference, pageTree.data, referenceChannels, requestChannelReference]);

  const changeAppViewRef = useRef(changeAppView);
  changeAppViewRef.current = changeAppView;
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
    const daemons = spaceScopedMachines.flatMap((m) => (m.daemon ? [m.daemon] : []));
    const groups = overviewActive
      ? agentListGroups(registrationCatalog.data, {
          conversationTitle: (channelId) => {
            const channel = spaceChannels.find((candidate) => candidate.id === channelId);
            return channel ? channelTitle(channel) : undefined;
          },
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
        const blocked = row.activity.state === "running"
          ? (missing === "unsupported" ? "Not available on this machine" : missing === "missing" ? "Not installed on this machine" : signedOut.has(row.registration) ? "Not signed in" : null)
          : null;
        const tightestUsage = row.usage.length ? row.usage.reduce((worst, r) => (r.percent > worst.percent ? r : worst)) : undefined;
        const state = blocked ? "attention" : row.activity.state;
        return {
          id: row.id,
          harness: group.harness,
          machineId: row.registration.key.machineId,
          machineName: row.registration.machineName,
          online: row.registration.live?.machine.online ?? row.activity.state !== "offline",
          state,
          working: blocked ? 0 : row.activity.working,
          ...(state === "attention" ? { attentionBrief: blocked ?? row.activity.brief } : {}),
          detail: blocked ?? row.activity.line,
          ...(tightestUsage ? {
            usagePercent: tightestUsage.percent,
            usageHigh: meterTone(tightestUsage.percent) !== "green",
          } : {}),
        };
      }),
    );
    return overviewSystemStatus({
      machines: spaceScopedMachines,
      workingOn: overviewFleetStatus.workingOn,
      workingAgents: overviewFleetStatus.workingCount,
      busyMachines: overviewFleetStatus.busy,
      stalledMachine: machineUnresponsive,
      loadAlertOf: (machine) => {
        if (machine.status !== "online" || !machine.daemon) return undefined;
        const strained = machineGlanceReadings(machineLoadReadings(machineResourceObservation(machine.daemon.metadata?.machineResources, overviewStatusNow)))
          .filter((reading) => meterTone(reading.percent) !== "green")
          .sort((left, right) => right.percent - left.percent)[0];
        return strained ? `${strained.label} ${strained.percent}%` : undefined;
      },
      registrations,
      onOpenFleet: () => changeAppViewRef.current("status"),
      onOpenMachine: (machineId) => changeAppViewRef.current("machines", machineId),
      onOpenAgent: (selectionId) => changeAppViewRef.current("agents", selectionId),
    });
  }, [overviewActive, overviewStatusNow, registrationCatalog.data, spaceChannels, spaceScopedMachines, user?.id, overviewFleetStatus.workingInstanceIds, overviewFleetStatus.workingOn, overviewFleetStatus.workingCount, overviewFleetStatus.busy]);

  const machineTargetsRef = useRef<MachineLinks["machines"]>([]);
  const machineTargets = useMemo(() => {
    const targets = spaceScopedMachines.flatMap((m) => (m.machineId ? [{
      machineId: m.machineId,
      ownerUserId: m.daemon?.userId,
    }] : []));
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
  const composerAllowance = useMemo(() => (user ? {
    userId: user.id,
    onOpenBilling: () => changeAppViewRef.current("settings", SPACE_BILLING_SECTION),
  } : undefined), [user]);

  const openedPage = phonePageOpen
    ? selectedPageId === OVERVIEW_PAGE_ID
      ? { title: OVERVIEW_TITLE, back: phonePageConversation ? `Back to ${OVERVIEW_TITLE}` : "Back to flow" }
      : selectedPageId === DREAM_PAGE_ID
        ? { title: DREAM_TITLE, back: phonePageConversation ? `Back to ${DREAM_TITLE}` : "Back to memory" }
        : {
            id: selectedPageId ?? undefined,
            title: pageTree.data?.find((page) => page.pageId === selectedPageId)?.title ?? "Page",
            ...(selectedPageId === pageFromOverview && !phonePageConversation ? { back: `Back to ${OVERVIEW_TITLE}` } : {}),
          }
    : null;
  const onPushedMobileScreen = (view === "messages" && (Boolean(selectedChannelId) || composingConversation)) || phonePageOpen || workspaceSearchOpen;

  const administeredSpaceIds = useMemo(
    () => [...new Set(spaces.filter((space) => space.id === currentSpaceId && user && canInviteToSpace(space, user.id)).map((space) => space.id))].sort(),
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
  const joinRequestsBySpace = Object.fromEntries(joinRequestQueries.flatMap((query, index) => (query.data ? [[administeredSpaceIds[index]!, query.data]] : [])));
  const pendingJoinRequestCount = administeredSpaceIds.reduce((total, spaceId, index) => {
    const loadedRequests = joinRequestQueries[index]?.data;
    return total + (view === "team" && loadedRequests ? loadedRequests.length : spaces.find((s) => s.id === spaceId)?.pendingJoinRequestCount ?? 0);
  }, 0);

  const workIndicator = useMemo(() => {
    const eventViews = model.realtimeEventViews;
    const eventSnapshot = eventViews.getSnapshot();
    const indicator = realtimeCollectionAny(
      model.realtimeChannels,
      (channel) => (!currentSpaceId || channel.spaceId === currentSpaceId) &&
        channelHasWorkInHand(channel, eventViews.get(channel.id)?.events ?? eventViews.get("")?.events ?? []),
    );
    return {
      ...indicator,
      subscribe: (notify: () => void) => {
        const unsubChannels = indicator.subscribe(notify);
        const unsubEvents = eventViews.subscribeChanges((keys) => indicator.invalidate(
          keys.includes("") ? model.realtimeChannels.getSnapshot().map((c) => c.id) : keys,
        ));
        if (eventSnapshot !== eventViews.getSnapshot()) indicator.invalidate(model.realtimeChannels.getSnapshot().map((c) => c.id));
        return () => {
          unsubChannels();
          unsubEvents();
        };
      },
    };
  }, [model.realtimeChannels, model.realtimeEventViews, currentSpaceId]);
  const statusLive = useSyncExternalStore(workIndicator.subscribe, workIndicator.getSnapshot, workIndicator.getSnapshot);

  const resolveSpaceJoinRequest = useCallback(
    (
      spaceId: string,
      requestId: string,
      approve: boolean,
    ) => decideSpaceJoinRequest({ token, spaceId, requestId, approve }),
    [token],
  );

  function openIssueReport() {
    if (selectedChannel) {
      openSupportHandoff({ channelId: selectedChannel.id, channelName: `#${channelTitle(selectedChannel)}` });
      return;
    }
    const client = desktopBridge
      ? `${desktopBridge.client || "desktop"} ${desktopContext?.platform || desktopBridge.platform || ""} ${desktopContext?.version || ""}`
      : `web ${currentWebBuildId()}`;
    const url = issueReportUrl(client.replace(/\s+/g, " ").trim());
    if (desktopBridge?.openExternal) void desktopBridge.openExternal(url);
    else window.open(url, "_blank", "noopener");
  }

  const canCreateChannel = Boolean(user && currentSpace);
  const canMovePages = isSpaceAdmin(currentSpace);
  const mobilePagesEmptyMigration = Boolean(mobileDockPager && view === "pages" && isMobileViewport && !selectedPageId && pageTree.data?.length === 0 && canMovePages);
  const mobileDockCovered = mobileDockCoveredBeforePages || mobilePagesEmptyMigration;
  const companion = useExtensionCompanion();
  const companionPage = companion?.page ?? null;

  const [newConversationDraft, setNewConversationDraft] = useState("");
  const [newConversationError, setNewConversationError] = useState<string | null>(null);
  const [newConversationMode, setNewConversationMode] = useState<"open" | "closed">("open");
  const [newConversationTitleBody, setNewConversationTitleBody] = useState("");
  const [newConversationCustomName, setNewConversationCustomName] = useState("");
  const toggleNewConversationMode = useCallback(() => {
    setNewConversationMode((mode) => (mode === "closed" ? "open" : "closed"));
  }, []);
  const draftHeadingLabel = newConversationTitleBody.trim()
    ? automaticConversationName(newConversationTitleBody)
    : (welcomeLocale === "zh" ? "新建 Flow" : "New flow");
  const draftModeLabel = newConversationMode === "closed"
    ? "Closed: only people you add can see it"
    : "Open: everyone in the Space can see it";

  const activeNavMeta = useMemo(() => {
    if (view === "messages") {
      if (composingConversation) return {
        title: newConversationCustomName.trim() || "New flow",
        kind: "flow" as const,
      };
      if (selectedChannel) return { title: channelTitle(selectedChannel), kind: "flow" as const };
      return { title: viewLabels.messages, kind: "view" as const };
    }
    if (view === "pages") {
      if (!selectedPageId || selectedPageId === OVERVIEW_PAGE_ID) return {
        title: OVERVIEW_TITLE,
        kind: "overview" as const,
      };
      if (selectedPageId === DREAM_PAGE_ID) return { title: DREAM_TITLE, kind: "page" as const };
      return {
        title: pageTree.data?.find((e) => e.pageId === selectedPageId)?.title || viewLabels.pages,
        kind: "page" as const,
      };
    }
    return { title: viewLabels[view], kind: "view" as const };
  }, [composingConversation, newConversationCustomName, pageTree.data, selectedChannel, selectedPageId, view]);
  const currentNavPath = currentBrowserLocation();
  const navRouteSettled =
    view === routeInfo.view &&
    (view !== "messages" || composingConversation || !routeChannelId || selectedChannel?.id === routeChannelId) &&
    (view !== "pages" || selectedPageId === pagesViewSelection(currentNavPath).pageId || (selectedPageId === OVERVIEW_PAGE_ID && !pagesViewSelection(currentNavPath).pageId));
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
    setDraftChannelSession({ key: `draft-ch:${(draftSessionSeedRef.current += 1)}`, adoptedChannelId: null });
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
      newConversationCreateRef.current = createConversationFromComposer(body, newConversationMode, newConversationCustomName.trim() || undefined)
        .catch((err: unknown) => {
          newConversationCreateRef.current = null;
          setNewConversationLocked(false);
          throw err;
        });
    }
    return newConversationCreateRef.current;
  });
  const createConversationFromComposer = useStableCallback(async (
    body: string,
    mode: "open" | "closed",
    customName?: string,
  ) => {
    const { collaborator, collaboratorHint } = standby;
    const channel = await createNewConversation(body, mode, (err) => {
      setOpeningSelection(null);
      setNewConversationDraft(body);
      setNewConversationError(userErrorMessage(err, "Couldn't start the conversation"));
      openNewConversation();
    }, customName, collaboratorHint);
    if (collaborator && user && draftChannelSession && !parseAutoLaunchMentions(body).length) {
      setOpeningSelection({
        channelId: channel.id,
        spaceId: channel.spaceId,
        userId: user.id,
        draftKey: draftChannelSession.key,
        collaborator,
      });
    }
    if (companion) {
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
    const created = await createNewConversation(input.openingBody, selectedChannel?.mode === "closed" ? "closed" : "open");
    await sendNewConversationMessage(created, {
      body: input.openingBody,
      attachments: [],
      uploads: [],
      launch: false,
    }, { deferChannelSwitch: true });
    return { channelId: created.id, open: () => activateCreatedConversation(created) };
  });

  // All Web vs. iOS native dock visibility decisions flow through the Z3-proved `resolveMobileDockVisibility` boundary.
  const isCompanionMode = Boolean(companion);
  const mobileDockPhase = loading
    ? (onPushedMobileScreen ? "hydrated_pushed_screen" : "hydrated_loading")
    : (onPushedMobileScreen ? "hydrated_pushed_screen" : "hydrated_tab_root");
  const resolveDock = (phase: Parameters<typeof resolveMobileDockVisibility>[0]["phase"]) =>
    resolveMobileDockVisibility({
      bridge: desktopBridge,
      phase,
      companion: isCompanionMode,
      signedIn: Boolean(user),
    });
  const mobileDockDecision = resolveDock(mobileDockPhase);
  const startupMobileDockDecision = resolveDock("hydrated_loading");
  const swipeBackDockDecision = resolveDock("swipe_back_transition");
  const mobileTabRootVisible = !loading && Boolean(user) && !onPushedMobileScreen;
  const iosNativeDockVisible = mobileDockDecision.nativeDockVisible;
  const searchInMessageColumn = !isMobileViewport && !companion && !agentConfigDialog && view === "messages" && Boolean(selectedChannel) && !composingConversation;
  const searchSlotRef = useRef(searchInMessageColumn);
  useEffect(() => {
    if (searchSlotRef.current !== searchInMessageColumn) {
      searchSlotRef.current = searchInMessageColumn;
      if (!workspaceSearchOpen) setSearchSurfaceMounted(false);
    }
  }, [searchInMessageColumn, workspaceSearchOpen]);

  const inlinePopover = isExtensionInlinePopover();
  const companionBoundChannelRoute = Boolean(companion && !composingConversation && (routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey || companionPage?.path));
  const companionIdle = Boolean(companion && !selectedChannel && !composingConversation && !companionBoundChannelRoute);
  useEffect(() => { if (companionIdle) startNewConversation(); }, [companionIdle, startNewConversation]);

  const [stagedQuote, setStagedQuote] = useState<(EmbedStagedQuote & {
    readonly position: "before" | "after";
    readonly hostSelectionActive: boolean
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
  const clearStagedQuote = useCallback((state: "none" | "latched") => {
    const id = stagedQuoteRef.current?.id;
    setStagedQuote(null);
    announceEmbedQuoteState(state, id);
    markInlineEngaged();
  }, [markInlineEngaged]);
  const dismissStagedQuote = useCallback(() => clearStagedQuote("none"), [clearStagedQuote]);
  const handleStagedQuoteConsumed = useCallback(() => clearStagedQuote("latched"), [clearStagedQuote]);

  useEffect(() => {
    if (!inlinePopover) return;
    let composing = false;
    let editingActive = false;
    let settleTimer: number | null = null;
    const clearSettle = () => { if (settleTimer !== null) {
      window.clearTimeout(settleTimer);
      settleTimer = null;
    } };
    const setEditing = (next: boolean) => { if (editingActive !== next) {
      editingActive = next;
      announceEmbedEditingState(next);
    } };
    const bumpEditing = (delayMs = 1_800) => {
      setEditing(true);
      clearSettle();
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        if (!composing) setEditing(false);
      }, delayMs);
    };
    bumpInlineEditingRef.current = () => bumpEditing(1_800);
    resetInlineEditingRef.current = () => {
      composing = false;
      editingActive = false;
      clearSettle();
    };
    const onEditorKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (event.key !== "Escape" && event.key !== "Tab" && !event.metaKey && !event.ctrlKey && !event.altKey && target?.closest("[data-live-block-editor]")) {
        bumpEditing(1_800);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[role="dialog"], [role="menu"], [role="listbox"], [data-live-block-completion-popover]')) return;
      const liveEditor = target?.closest("[data-live-block-editor]");
      if (liveEditor && (liveEditor.textContent ?? "").trim().length > 0) return;
      event.preventDefault();
      if (stagedQuoteRef.current) {
        const id = stagedQuoteRef.current.id;
        setStagedQuote(null);
        announceEmbedQuoteState("none", id);
      }
      announceEmbedMinimize();
    };
    const onCompositionStart = () => {
      composing = true;
      clearSettle();
      setEditing(true);
    };
    const onCompositionEnd = () => {
      composing = false;
      bumpEditing(1_800);
    };
    const onInput = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("[data-live-block-editor]")) bumpEditing(1_800);
    };
    const onCopy = (event: ClipboardEvent) => {
      const sq = stagedQuoteRef.current;
      if (sq?.hostSelectionActive && sq.text) copyHostPassage(event, sq);
    };
    const listeners: Array<[EventTarget, string, EventListener, boolean?]> = [
      [window, "keydown", onEditorKeyDown as EventListener, true],
      [window, "keydown", onKeyDown as EventListener],
      [window, "pointerdown", markInlineEngaged as EventListener, true],
      [document, "compositionstart", onCompositionStart as EventListener, true],
      [document, "compositionend", onCompositionEnd as EventListener, true],
      [document, "beforeinput", onInput, true],
      [document, "input", onInput, true],
      [document, "copy", onCopy as EventListener],
    ];
    for (const [target, event, handler, capture] of listeners) target.addEventListener(event, handler, capture);
    return () => {
      bumpInlineEditingRef.current = null;
      resetInlineEditingRef.current = null;
      clearSettle();
      if (editingActive) announceEmbedEditingState(false);
      for (const [target, event, handler, capture] of listeners) target.removeEventListener(event, handler, capture);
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

  const ownWebPagesRef = useRef<{ title: string; href: string }[]>(EMPTY_OWN_WEB_PAGES);
  const ownWebPages = useMemo(() => {
    const pages = new Map<string, { title: string; href: string }>();
    for (let i = renderableHistory.length - 1; i >= 0; i -= 1) {
      const message = renderableHistory[i]!;
      if (message.from.kind !== "user" || !user?.id || message.from.userId !== user.id) continue;
      const page = browserPageOf(message.metadata);
      if (page && !pages.has(page.href)) pages.set(page.href, page);
      if (pages.size >= 5) break;
    }
    if (pages.size === 0) return (ownWebPagesRef.current = EMPTY_OWN_WEB_PAGES);
    const next = [...pages.values()];
    return sameValue(ownWebPagesRef.current, next) ? ownWebPagesRef.current : (ownWebPagesRef.current = next);
  }, [renderableHistory, user?.id]);

  const companionPageRef = useRef(companionPage);
  companionPageRef.current = companionPage;
  const selectedPageIdRef = useRef(selectedPageId);
  selectedPageIdRef.current = selectedPageId;
  const lastBoundThreadPathRef = useRef<string | null>(null);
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

  const companionBar = useMemo(() => (companion ? {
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
      ? new URL(channelAppPath(selectedChannel, spaces), appAddressOrigin()).toString()
      : appAddressHref()),
  } : undefined), [companion, companionPage, startNewConversation, selectedChannel, composingConversation, spaces]);

  const createActionForView = useCallback((targetView: AppView): CreateAction | null => (
    (targetView === "messages" || targetView === "pages") && canCreateChannel
      ? { label: "New flow", onCreate: startNewConversation, active: composingConversation, shortcut: true }
      : null
  ), [canCreateChannel, composingConversation, startNewConversation]);
  const listCreate = useMemo<CreateAction | null>(() => createActionForView(view), [createActionForView, view]);
  const listTransitionCreate = useMemo<CreateAction | null>(() => createActionForView(mobileDockView), [createActionForView, mobileDockView]);
  const flowSidebarCreate = useMemo<CreateAction | null>(
    () => (!isMobileViewport && !agentConfigDialog && listCreate ? {
      ...listCreate,
      active: view === "messages" && listCreate.active,
    } : null),
    [agentConfigDialog, isMobileViewport, listCreate, view],
  );
  const mobileCreate = !mobileTabRootVisible || agentConfigDialog ? null : listCreate;
  const tabRootBar = {
    spaces,
    currentSpaceId,
    onOpenSearch: openWorkspaceSearch,
    onSelectSpace: selectSpace,
    onBack: backToChannelList,
    onOpenMore: backToMore,
  };

  useEffect(() => {
    if (!canCreateChannel) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && !event.isComposing && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "n") {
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
    void desktopBridge.setMobileTabState({
      visible: iosNativeDockVisible,
      activeView: DOCK_TAB_VIEWS[dockTabSlide.pending.get() ?? -1]
        ?? (isMobileViewport && view === "pages" && selectedPageId === OVERVIEW_PAGE_ID ? "messages" : isFleetView(view) ? "status" : view),
      spaceId: currentSpaceId,
      statusLive: statusLive && allowNativeStatusPulse,
      ...(!loading ? { userId: user?.id ?? null } : {}),
    }).catch(() => undefined);
  }, [desktopBridge, dockTabSlide.pending, iosNativeDockVisible, isIOSNativeShell, isMobileViewport, selectedPageId, view, currentSpaceId, statusLive, loading, user?.id]);

  useEffect(() => {
    if (!isIOSNativeShell || !desktopBridge?.onMobileTabChange) return;
    return desktopBridge.onMobileTabChange(({ view: nextView, spaceId }) => {
      if (spaceId && spaceId !== currentSpaceId) selectSpace(spaceId);
      const resolved = viewForRouteSegment(nextView);
      if (!resolved) return;
      if (spaceId && spaceId !== currentSpaceId) {
        dockTabTapped.current = DOCK_TAB_VIEWS.indexOf(dockTabOf(resolved)) !== mobileDockSlot;
        changeAppView(resolved);
        return;
      }
      changeDockTab(resolved);
    });
  }, [changeAppView, changeDockTab, currentSpaceId, desktopBridge, isIOSNativeShell, mobileDockSlot, selectSpace]);

  useSystemBackHandler(isMobileViewport, () => {
    if (mobileChannelDetailsOpen) closeMobileChannelDetails();
    else if (phonePageConversation) closePageConversation();
    else if (phonePageOpen) leavePage();
    else if (view === "messages" && selectedChannel) backToChannelList();
    else if (SPLIT_TOOL_VIEWS.includes(view) && closeViewSelection()) return true;
    else if (view !== "messages" && view !== "more" && MORE_TAB_VIEWS.includes(view)) backToMore();
    else return false;
    return true;
  }, { screen: true });
  useBrowserBackEntry(isMobileViewport && !desktopBridge);

  const pendingCrossSpaceReadRequests = useChannelPendingCrossSpaceReads(model.authenticatedUserId ?? "", selectedChannel?.id, token, canUseSelectedChannel);
  const pendingCrossSpaceGrantIds = useMemo<ReadonlySet<string> | undefined>(
    () => (canUseSelectedChannel && pendingCrossSpaceReadRequests.length > 0 ? new Set(pendingCrossSpaceReadRequests.map((r) => r.grantId)) : undefined),
    [canUseSelectedChannel, pendingCrossSpaceReadRequests],
  );
  const pendingConnectorActions = useConnectorActionApprovals(model.authenticatedUserId ?? "", selectedChannel?.id, token, canUseSelectedChannel && isSelectedChannelSpaceAdmin);

  const openTimelineHumanProfile = useStableCallback((userId: string) => openHumanProfile(userId));
  const stopDockInstance = useStableCallback((...args: Parameters<typeof stopAgentInstance>) => void stopAgentInstance(...args));
  const stopLiveWorkInstance = useStableCallback((instanceId: string) => {
    const instance = selectedChannel ? model.realtimeChannels.get(selectedChannel.id)?.presence?.instances.get(presenceInstanceId(instanceId)) : undefined;
    if (instance) void stopAgentInstance(instance.id, instance as unknown as SerializedAgentInstance, instance.agentName);
  });
  const openLiveWorkTrace = useStableCallback((instanceId: string) => {
    const instance = selectedChannel ? model.realtimeChannels.get(selectedChannel.id)?.presence?.instances.get(presenceInstanceId(instanceId)) : undefined;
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
  const liveWorkControls = useMemo<LiveWorkControls>(
    () => ({
      stop: stopLiveWorkInstance,
      stopping: stoppingAgentInstanceIds,
      openTrace: openLiveWorkTrace,
      registrations: spaceRegistrations,
    }),
    [stopLiveWorkInstance, stoppingAgentInstanceIds, openLiveWorkTrace, spaceRegistrations],
  );
  const rebornDockInstance = useStableCallback((...args: Parameters<typeof rebornAgentInstance>) => void rebornAgentInstance(...args));
  const interruptDockInstance = useStableCallback((
    target: string,
    instanceId?: string,
    ordinal?: number,
  ) => void interruptAgentInstance(target, instanceId, ordinal));
  const handoffDockInstance = useStableCallback(async (
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string,
    successorAgent?: string,
  ): Promise<HandoffActionResult> => {
    const result = await handoffAgentInstance(agentId, instance, agentLabel, successorAgent ? { successorAgent } : undefined);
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
    const inst = targetChannelId ? model.realtimeChannels.get(targetChannelId)?.presence?.instances.get(presenceInstanceId(instanceId)) : undefined;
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
    if (!effectiveInstance) return {
      ok: false,
      error: "This instance cannot be handed off from the cursor menu.",
    };
    return handoffAgentInstance(inst?.id ?? instanceId, effectiveInstance, inst?.agentName || name, {
      ...(successorAgent ? { successorAgent } : {}),
      ...(targetChannelId ? { channelId: targetChannelId } : {}),
    });
  });

  const [tailDraftState, setTailDraftState] = useState<{
    readonly channelId: string;
    readonly initialDirty: boolean;
    readonly initialFiles?: readonly File[];
    readonly seed: number
  } | null>(null);
  const tailSeedRef = useRef(0);
  const selectedChannelKey = selectedChannel ? channelKey(selectedChannel.id) : null;
  const subscribeSelectedChannelDraft = useCallback((listener: () => void) => composerDraftAtom.subscribeChannel(selectedChannelKey, listener), [composerDraftAtom, selectedChannelKey]);
  const readSelectedChannelHasDraftText = useCallback(() => {
    const draft = composerDraftAtom.read(selectedChannelKey);
    return draft.text.trim().length > 0 || Boolean(draft.replyTarget);
  }, [composerDraftAtom, selectedChannelKey]);
  const hasPersistedChannelDraftText = useSyncExternalStore(subscribeSelectedChannelDraft, readSelectedChannelHasDraftText, readSelectedChannelHasDraftText);

  const selectedChannelIdRef = useRef(selectedChannelId);
  selectedChannelIdRef.current = selectedChannelId;
  const composingConversationRef = useRef(composingConversation);
  composingConversationRef.current = composingConversation;
  const viewRef = useRef(view);
  viewRef.current = view;
  const timelineEditBridgeRef = useRef<TimelineEditBridge | null>(null);
  const [inlineDraftState, setInlineDraftState] = useState<{
    readonly editOpen: boolean;
    readonly insertOpen: boolean
  }>({
    editOpen: false,
    insertOpen: false,
  });
  const inlineDraftActive = inlineDraftState.editOpen || inlineDraftState.insertOpen;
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
    spaceId: currentSpaceId, userId: user?.id, token,
    enabled: startupBackgroundReady && canCreateChannel && !companion && !isMainDraftChannel && standbyCatalog.kind === "loaded" && standbyCatalog.enabledCount > 0,
  });
  const standby = useSpaceStandbyCollaborator({
    spaceId: currentSpaceId, token,
    enabled: Boolean(isMainDraftChannel && !companion && currentSpaceId && token && !openingSelection),
    sessionKey: draftChannelSession?.key ?? "draft-new-flow",
    refreshKey: standbyCatalogRefreshKey,
  });
  const sameOpening = openingSelection && token && user?.id === openingSelection.userId && currentSpaceId === openingSelection.spaceId && view === "messages" &&
    (isMainDraftChannel ? openingSelection.draftKey === draftChannelSession?.key : openingSelection.channelId === selectedChannel?.id && (canUseSelectedChannel || selectedChannelCreating));
  const openingChannel = sameOpening && !isMainDraftChannel ? selectedChannel : null;
  const hasResident = useRealtimeChannelValue(openingChannel, (live) => channelPresenceInstances(live?.presence).some(isChannelResidentInstance));
  const finishOpening = useCallback(() => { setOpeningSelection((current) => (current === openingSelection ? null : current)); }, [openingSelection]);
  useEffect(() => { if (openingSelection && (!sameOpening || hasResident)) finishOpening(); }, [openingSelection, sameOpening, hasResident, finishOpening]);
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
      setDraftChannelSession((current) => (current && current.adoptedChannelId === null ? current : {
        key: `draft-ch:${(draftSessionSeedRef.current += 1)}`,
        adoptedChannelId: null,
      }));
      return;
    }
    setDraftChannelSession((current) => (current && current.adoptedChannelId !== null && current.adoptedChannelId === selectedChannelId ? current : null));
  }, [isMainDraftChannel, selectedChannelId]);

  const tailCommitResetKey = surfaceTailCommitResetKey(mainSurfaceTarget);
  const {
    suppressedIds: suppressedTailClientIds,
    bindBlock: bindTailInsertBlock,
    release: releaseTailInsertClientId,
    runCommit: runTailInsertCommit,
  } = useLiveInsertCommitOwner(tailCommitResetKey);
  useEffect(() => () => { composerDraftAtom.flush(); }, [selectedChannelId, composerDraftAtom]);

  const resetBoundTailState = useStableCallback((blockId?: string) => {
    releaseTailInsertClientId(blockId);
    newConversationCreatedChannelRef.current = null;
    newConversationCreateRef.current = null;
    setDraftChannelSession(null);
  });

  const timelineLoading =
    model.awaitingOpeningMemory || resolvingConversation ||
    (loadingWorkspace && !(selectedChannel && timeline.length > 0)) ||
    (!selectedChannel && channels.length === 0 && catalogPending) ||
    Boolean(selectedChannelId && !selectedChannel && catalogPending) ||
    Boolean(selectedChannel && !historyError && (loadingHistory || !historyRenderAuthorized) && timeline.length === 0);
  const desktopTailHasHistory = renderableHistory.length > 0 || timeline.length > 0 || Boolean(selectedThreadRootContext?.message);
  const mainDesktopDocumentTailEligible = Boolean(!isMobileViewport && !companion && view === "messages" && activeSurfaceChannel && !showSpaceAgentSetup && !showSpaceFirstTask);
  const unifiedTailDraftOpen = channelEditTailSlotOpen({
    channelEligible: Boolean(activeSurfaceChannel && canUseSelectedChannel && !showSpaceAgentSetup && !showSpaceFirstTask),
    hasTailDraftState: suppressedTailClientIds.size > 0 || Boolean(activeSurfaceChannel && tailDraftState?.channelId === activeSurfaceChannel.id),
    hasPersistedDraft: hasPersistedChannelDraftText,
    emptyDesktopTail: Boolean(!isMobileViewport && !desktopTailHasHistory && !timelineLoading),
    inlineEditActive: inlineDraftState.editOpen,
    inlineInsertActive: inlineDraftState.insertOpen,
  });

  const readActiveTailDraftBody = useStableCallback((channelId: string): string => {
    const el = timelineScrollRef.current?.querySelector<HTMLElement & { composerField?: { value: string } }>('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]');
    return el?.composerField ? el.composerField.value : composerDraftAtom.read(channelKey(channelId)).text;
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
      composerDraftAtom.updateChannel(channelKey(id), (current) => patchDraft(editText(current, nextBody), { invocationDraft: nextInvocationDraft }), { persist: "immediate" });
    }
    flushSync(() => {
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
    composerDraftAtom.updateChannel(channelKey(id), (current) => patchDraft(editText(current, ""), {
      invocationDraft: undefined,
      attachments: [],
    }), { persist: "immediate" });
  });
  const [endGeneration, setEndGeneration] = useState(0);
  const dismissTailDraft = useStableCallback((channelId?: string) => {
    const id = channelId ?? selectedChannel?.id;
    if (!id) return;
    clearTailDraftText(id);
    setEndGeneration((v) => v + 1);
    setTailDraftState((current) => (current?.channelId === id ? null : current));
  });
  const focusTailLiveEditor = useStableCallback(() => {
    const el = timelineScrollRef.current?.querySelector<HTMLElement & {
      composerField?: {
        value: string;
        setSelectionRange: (start: number, end: number) => void;
        focusEndWithoutCompletion?: () => void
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
    if (tailUploadHandleRef.current) tailUploadHandleRef.current.uploadFiles(files);
    else setPendingDraftFiles((current) => [...current, ...files]);
  });
  const attachFilesToChannelTail = useStableCallback((channelId: string, files: File[]) => {
    if (files.length === 0) return;
    if (tailUploadHandleRef.current) tailUploadHandleRef.current.uploadFiles(files);
    else openTailDraft({ channelId, initialFiles: files });
  });

  useEffect(() => {
    if (
      !mainDesktopDocumentTailEligible || !activeSurfaceChannel || !canUseSelectedChannel || timelineLoading ||
      !liveInsertWindowKeydownEligible(unifiedTailDraftOpen, inlineDraftActive, false, isMainDraftChannel) ||
      workspaceSearchOpen || Boolean(deletingChannel) || typeof window === "undefined"
    ) return;
    const channelId = activeSurfaceChannel.id;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (!liveInsertWindowKeydownEligible(false, false, false, composingConversationRef.current) || shouldIgnoreChannelTailKeydown(event.target)) return;
      const isImeStart = event.isComposing || event.key === "Process";
      const isPrintable = event.key.length === 1 && event.key !== " ";
      if (!isImeStart && !isPrintable) return;
      if (isPrintable) {
        event.preventDefault();
        openTailDraft({ channelId, initialBody: event.key, initialDirty: true });
      }
      else openTailDraft({ channelId });
    };
    const onDragOver = (event: DragEvent) => { if (event.dataTransfer?.types?.includes("Files")) event.preventDefault(); };
    const onDrop = (event: DragEvent) => {
      if (event.defaultPrevented || (event.target instanceof Element && event.target.closest("[data-live-block-editor]"))) return;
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
  }, [activeSurfaceChannel, attachFilesToChannelTail, canUseSelectedChannel, deletingChannel, inlineDraftActive, isMainDraftChannel, mainDesktopDocumentTailEligible, openTailDraft, timelineLoading, unifiedTailDraftOpen, workspaceSearchOpen]);

  const channelMediaIntakeActive = Boolean(
    view === "messages" && ((selectedChannel && canUseSelectedChannel && !composingConversation && !timelineLoading) || (isMainDraftChannel && currentSpace && token)) &&
    !workspaceSearchOpen && !deletingChannel,
  );
  useEffect(() => {
    if (!channelMediaIntakeActive || typeof window === "undefined") return;
    const channelId = selectedChannel?.id ?? null;
    const onPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='textbox'], [role='dialog'], [role='alertdialog']") || document.querySelector("[role='dialog'], [role='alertdialog']")) return;
      const deliver = (files: File[]) => {
        if (files.length === 0) return;
        if (isMainDraftChannel) attachFilesToDraftFlow(files);
        else if (channelId) attachFilesToChannelTail(channelId, files);
      };
      const files = extractTransferFiles(event.clipboardData);
      if (files.length > 0) {
        event.preventDefault();
        deliver(files);
        return;
      }
      const bridge = getDesktopBridge();
      if (!bridge?.getClipboardImages || !shouldQueryNativeClipboardImages(event.clipboardData)) return;
      event.preventDefault();
      void readNativeClipboardImageFiles(bridge).then(({ files: nativeFiles }) => deliver(nativeFiles));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [attachFilesToChannelTail, attachFilesToDraftFlow, channelMediaIntakeActive, isMainDraftChannel, selectedChannel]);

  const openComposerApps = useStableCallback((spaceId: string) => openAppsForSpace(spaceId));
  const handleDocumentComposeMention = useStableCallback((mention: string) => {
    const tokenText = mention.startsWith("@") ? mention : `@${mention}`;
    const existing = selectedChannel ? readActiveTailDraftBody(selectedChannel.id) : "";
    const trimmed = existing.trim();
    const nextBody = !trimmed ? `${tokenText} ` : /\s$/u.test(existing) ? `${existing}${tokenText} ` : `${existing} ${tokenText} `;
    openTailDraft({ initialBody: nextBody, initialDirty: trimmed.length > 0 });
  });
  const handleDocumentMentionSender = useStableCallback((message: { senderMention?: string; author: string }) => {
    const raw = (message.senderMention || message.author || "").trim();
    if (raw) handleDocumentComposeMention(raw);
  });
  const handleDocumentPrefillCommand = useStableCallback((commandPrefix: string) => {
    const existing = selectedChannel ? readActiveTailDraftBody(selectedChannel.id) : "";
    const nextBody = !existing.trim() ? commandPrefix : existing.endsWith("\n") ? `${existing}${commandPrefix}` : `${existing}\n${commandPrefix}`;
    openTailDraft({ initialBody: nextBody, initialDirty: existing.trim().length > 0 });
  });
  const commitInlineDocumentBlock = useStableCallback((input: InlineBlockCommitInput): Promise<string | null> => {
    const targetChannel = (input.channelId ? channelsRef.current.find((c) => c.id === input.channelId) : undefined) ?? selectedChannel;
    const canUseTarget = targetChannel ? (targetChannel.id === selectedChannel?.id ? canUseSelectedChannel : true) : false;
    const attachments = input.attachments ? [...input.attachments] : [];
    if (!targetChannel || !canUseTarget || (!input.body.trim() && attachments.length === 0)) return Promise.resolve(null);
    const { snapshot } = buildNewConversationSendSnapshotSync({
      channelId: targetChannel.id,
      body: input.body,
      ...(input.rawText !== undefined ? { rawText: input.rawText } : {}),
      attachments,
      launch: input.launch,
    });
    return sendChannelMessage(undefined, {
      ...snapshot,
      ...(input.afterMessageId ? { afterMessageId: input.afterMessageId } : {}),
      ...(input.underMessageId ? { underMessageId: input.underMessageId } : {}),
      ...(input.replyTarget !== undefined ? { replyTarget: input.replyTarget } : {}),
      ...(input.clientMessageId ? { clientMessageId: input.clientMessageId } : {}),
      ...(input.silentPending ? { silentPending: true } : {}),
    }).then((id) => id ?? null);
  });
  const uploadInlineDocumentImage = useStableCallback(async (file: File, options?: DocumentAttachmentUploadOptions): Promise<ChannelAttachment | null> => {
    if (!token) return null;
    if (mainSurfaceTarget.kind === "draft_new_flow") {
      return currentSpace ? uploadDocumentAttachment(spaceVisibilityScope(currentSpace.id), token, file, options) : null;
    }
    if (!activeSurfaceChannel || !canUseSelectedChannel) return null;
    const scope = channelVisibilityScope({
      mode: activeSurfaceChannel.mode,
      channelId: activeSurfaceChannel.id,
      spaceId: activeSurfaceChannel.spaceId,
    });
    return uploadDocumentAttachment(scope, token, file, {
      ...options,
      documentChannelId: activeSurfaceChannel.id,
    });
  });

  const selectedChannelIdForMentions = activeSurfaceChannel?.id ?? null;
  const selectedChannelPresence = selectedChannelIdForMentions ? model.realtimeChannels.get(selectedChannelIdForMentions)?.presence : undefined;
  const inlineMentionCandidates = useMemo(() => {
    if (!selectedChannelIdForMentions) return [];
    const seen = new Set<string>();
    const list: Array<{
      readonly kind: "agent" | "user";
      readonly id: string;
      readonly token: string;
      readonly label: string;
      readonly detail?: string;
      readonly face: FaceOf
    }> = [];
    for (const inst of channelPresenceInstances(selectedChannelPresence)) {
      const base = (inst.agentName || inst.label || inst.registration?.harness || "").trim().replace(/^@+/, "");
      const ordinal = inst.channelInstanceId?.trim();
      const name = base ? (!ordinal || base.endsWith(`:${ordinal}`) ? base : `${base}:${ordinal}`) : "";
      if (!name || seen.has(`agent:${name.toLowerCase()}`)) continue;
      seen.add(`agent:${name.toLowerCase()}`);
      list.push({
        kind: "agent",
        id: inst.id,
        token: name,
        label: name,
        detail: inst.registration?.harness || undefined,
        face: { kind: "agent", name, harness: inst.registration?.harness ?? null, id: inst.id },
      });
    }
    for (const member of currentSpace?.members ?? []) {
      const name = (member.name || member.handle || member.userId).trim();
      if (!name || seen.has(`user:${member.userId}`)) continue;
      seen.add(`user:${member.userId}`);
      list.push({
        kind: "user",
        id: member.userId,
        token: (member.handle || name).replace(/\s+/gu, ""),
        label: name,
        face: { kind: "user", id: member.userId, name },
      });
    }
    return list;
  }, [selectedChannelIdForMentions, selectedChannelPresence, currentSpace?.members]);

  const composerChannelRef = useRef<typeof selectedChannel>(null);
  const composerSelectedChannel = !selectedChannel
    ? (composerChannelRef.current = null)
    : sameComposerChannelMetadata(composerChannelRef.current, selectedChannel)
      ? composerChannelRef.current
      : (composerChannelRef.current = selectedChannel);
  const liveBlockCompletionContext = useMemo<LiveBlockCompletionContext>(() => ({
    channel: isMainDraftChannel ? null : composerSelectedChannel,
    space: currentSpace, token: token ?? null, workspaces: projects, localContext: localMentionContext,
    enabled: isMainDraftChannel ? Boolean(currentSpace) : Boolean(composerSelectedChannel && canUseSelectedChannel),
    instanceTargetScope: isMainDraftChannel ? "none" : "channel",
    onOpenAppsForSpace: openComposerApps, onEditHarnessProfile: openHarnessProfile,
  }), [isMainDraftChannel, composerSelectedChannel, currentSpace, token, projects, localMentionContext, canUseSelectedChannel, openComposerApps, openHarnessProfile]);

  const welcomeSpace = selectedChannel?.metadata?.welcome === true && canUseSelectedChannel && historyRenderAuthorized && !historyError && !isMainDraftChannel && !companion
    ? selectedChannel.spaceId
    : null;
  const welcomeStages = useMemo(() => (welcomeSpace
    ? new Set(timeline.map((item) => (!item.recalledAt && item.provenance === "system_fact" ? onboardingStageOf(item.metadata) : null)))
    : null), [welcomeSpace, timeline]);
  const missingWelcomeSetup = welcomeStages?.has("bring-agents") === false;
  const missingWelcomeGuide = welcomeStages?.has("agents-in") === false;
  const startFirstFlow = canCreateChannel && welcomeSpace && welcomeSpace === currentSpaceId && channelsLoaded && startupRootPage.complete &&
    !spaceChannels.some((ch) => ch.createdBy === user?.id && ch.metadata?.welcome !== true && ch.metadata?.createdBy !== "agent" && !isSpaceDreamChannel(ch))
    ? startNewConversation
    : undefined;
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
    }),
    [liveBlockCompletionContext, commitInlineDocumentBlock, uploadInlineDocumentImage, inlineMentionCandidates],
  );

  const renameSelectedChannel = useStableCallback((name: string) => { if (selectedChannel) void renameChannel(selectedChannel.id, name); });
  const changeSelectedVisibility = useStableCallback((mode: Parameters<typeof updateChannelVisibility>[1]) => { if (selectedChannel) void updateChannelVisibility(selectedChannel, mode); });
  const openSelectedChannelDeletion = useStableCallback(() => { if (selectedChannel) {
    closeMobileChannelDetails();
    setDeletingChannel(selectedChannel);
  } });
  const channelDeleted = useStableCallback((id: string) => {
    setDeletingChannel(null);
    forgetDeletedChannel(id);
  });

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
    if ((!companion && isDesktopDetailsRailViewport) || mobileChannelDetailsOpen) return;
    inspectorOpenedOverlayRef.current = true;
    setMobileDetailsOverlayMode("details");
    openMobileChannelDetails();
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
    if (isDesktopDetailsRailViewport && mobileChannelDetailsOpen && view === "messages") closeMobileChannelDetails();
  }, [closeMobileChannelDetails, isDesktopDetailsRailViewport, mobileChannelDetailsOpen, view]);

  const sendSelectedChannelCommand = useStableCallback(async (body: string): Promise<void> => { await sendChannelMessage({ body }); });
  const runSelectedChannelCommand = useStableCallback((body: string) => { void sendSelectedChannelCommand(body); });
  const manageSelectedApps = useStableCallback(() => { if (selectedChannel) openAppsForSpace(selectedChannel.spaceId); });
  const closeDetailsOverlay = useStableCallback(closeMobileChannelDetails);
  const selectSearchChannel = useStableCallback((channelId: string) => navigateToChannel(channelId));
  const selectSearchMessage = useStableCallback((channelId: string, messageId: string) => navigateToChannel(channelId, messageId));
  const selectSearchPage = useStableCallback((pageId: string, blockId?: string | null) => {
    openPageAt(pageId, blockId);
    setWorkspaceSearchOpen(false);
  });
  const selectSearchMember = useStableCallback((userId: string, spaceId?: string) => {
    openHumanProfile(userId, spaceId);
    setWorkspaceSearchOpen(false);
  });
  const changeSearchView = useStableCallback((nextView: AppView) => {
    changeAppView(nextView);
    setWorkspaceSearchOpen(false);
  });
  const cancelSearch = useStableCallback(() => setWorkspaceSearchOpen(false));
  const changeRailView = useStableCallback(changeAppView);
  const openOwnProfile = useStableCallback(() => openHumanProfile());
  const logOut = useStableCallback(() => void logoutAndClearDeviceData().catch(() => undefined));
  const reportIssue = useStableCallback(openIssueReport);
  const installUpdateFromRail = useStableCallback(() => requestDesktopUpdateInstall());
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
    if (!channelsRef.current.some((row) => row.id === channelId) && cachedCatalogChannels.some((row) => row.id === channelId)) {
      openProvisionalChannel(channelId);
    }
    requestChannelNavigation(channelId, messageId, options);
  });
  const cancelDesktopUpdate = useStableCallback(() => setDesktopUpdateConfirmOpen(false));
  const confirmDesktopUpdate = useStableCallback(() => {
    setDesktopUpdateConfirmOpen(false);
    void installDesktopUpdate();
  });

  const listColumnResize = useMemo(
    () => ({
      width: desktopSidebarWidth,
      resizing: resizingDesktopSidebar,
      startResize: startDesktopSidebarResize,
      onKeyDown: handleDesktopSidebarResizeKey,
    }),
    [desktopSidebarWidth, handleDesktopSidebarResizeKey, resizingDesktopSidebar, startDesktopSidebarResize],
  );
  const ownMember = user ? currentSpace?.members.find((member) => member.userId === user.id) : undefined;
  const railProfile = useMemo(() => (user ? humanProfileFromSpaceMember(user, ownMember) : null), [ownMember, user]);
  const railUpdateControl = useMemo(
    () => (desktopBridge ? <DesktopUpdateRailButton
      status={desktopUpdateStatus}
      onInstall={installUpdateFromRail}
    /> : undefined),
    [desktopBridge, desktopUpdateStatus, installUpdateFromRail],
  );

  const startedWarmRef = useRef(false);
  useEffect(() => { if (cachedCatalogChannels.length > 0) startedWarmRef.current = true; }, [cachedCatalogChannels.length]);
  useEffect(() => { if (user) markStartup("signedIn"); }, [user]);
  const listReached = channels.length > 0 || cachedCatalogChannels.length > 0;
  useEffect(() => { if (listReached) markStartup("list"); }, [listReached]);
  useEffect(() => { if (timeline.length > 0) markStartup("messages"); }, [timeline.length]);
  useEffect(() => {
    if (routeInfo.view === "messages" && (desktopBridge || routeInfo.channelKey || routeInfo.legacyChannelId || selectedChannelId)) {
      void loadTimeline().catch(() => undefined);
    }
  }, [desktopBridge, routeInfo.channelKey, routeInfo.legacyChannelId, routeInfo.view, selectedChannelId]);

  const hasSelectedChannelId = Boolean(selectedChannelId);
  useEffect(() => {
    const delayMs = composingConversation ? 0 : (startupBackgroundReady && hasSelectedChannelId && !timelineLoading) ? 120 : null;
    if (delayMs !== null) {
      let timer: number | null = null;
      const raf = window.requestAnimationFrame(() => {
        timer = window.setTimeout(() => {
          timer = null;
          void preloadLiveBlockEditor();
        }, delayMs);
      });
      return () => {
        window.cancelAnimationFrame(raf);
        if (timer !== null) window.clearTimeout(timer);
      };
    }
    if (!startupBackgroundReady || (hasSelectedChannelId && timelineLoading) || isMobileViewport) return;
    const warm = () => { void preloadLiveBlockEditor(); };
    const idleApi = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void
    };
    if (idleApi.requestIdleCallback) {
      const id = idleApi.requestIdleCallback(warm, { timeout: 1_500 });
      return () => { idleApi.cancelIdleCallback?.(id); };
    }
    const timer = window.setTimeout(warm, 400);
    return () => window.clearTimeout(timer);
  }, [composingConversation, hasSelectedChannelId, isMobileViewport, startupBackgroundReady, timelineLoading]);

  const waitingForBody = Boolean((selectedChannelId || resolvingConversation) && timelineLoading && !historyError);
  useEffect(() => {
    if (!token || !listReached) return;
    const timer = window.setTimeout(() => reportStartupTiming(token, startedWarmRef.current ? "warm" : "cold"), waitingForBody ? 20_000 : STARTUP_REPORT_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [token, listReached, waitingForBody]);

  const searchChannelId = view === "messages" && selectedChannel && !composingConversation ? selectedChannel.id : null;
  const searchChannelLabel = view === "messages" && selectedChannel && !composingConversation ? channelTitle(selectedChannel) : null;
  const searchCurrentChannel = useMemo(() => (searchChannelId && searchChannelLabel ? {
    id: searchChannelId,
    label: searchChannelLabel,
  } : null), [searchChannelId, searchChannelLabel]);

  const handleOpenSelectedTailDraft = useStableCallback((files?: readonly File[]) => {
    if (selectedChannel?.id) openTailDraft({ channelId: selectedChannel.id, initialFiles: files });
  });
  const unifiedDocumentTail = Boolean(mainSurfaceTarget.kind === "draft_new_flow" || (activeSurfaceChannel && !showSpaceAgentSetup && !showSpaceFirstTask));
  const continuousEnd = Boolean(isMobileViewport && activeSurfaceChannel && canUseSelectedChannel && !inlinePopover && (!timelineLoading || desktopTailHasHistory) && !inlineDraftState.insertOpen);
  const showTailSlot = Boolean(unifiedDocumentTail && (continuousEnd || unifiedTailDraftOpen || mainSurfaceTarget.kind === "draft_new_flow" || mainSurfaceTarget.kind === "adopted_new_flow"));
  const activeTailDraft = activeSurfaceChannel && tailDraftState?.channelId === activeSurfaceChannel.id ? tailDraftState : null;
  const tailDraftKey = surfaceTailDraftKey(mainSurfaceTarget, activeTailDraft?.seed ?? -endGeneration);

  const boundTailChannelByBlockIdRef = useRef<Map<string, string>>(new Map());
  const rememberBoundTailChannel = useCallback((blockId: string, channelId: string) => {
    const map = boundTailChannelByBlockIdRef.current;
    map.set(blockId, channelId);
    if (map.size > 32) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
  }, []);
  const resolveBoundTailChannelId = (blockId: string) =>
    boundTailChannelByBlockIdRef.current.get(blockId) ?? newConversationCreatedChannelRef.current?.id ?? selectedChannelIdRef.current ?? undefined;

  const latestTimelineMessageId = timeline.length > 0 ? timeline[timeline.length - 1]?.messageId ?? null : null;
  useEffect(() => {
    if (tailActiveBoundBlockIdRef.current && latestTimelineMessageId && latestTimelineMessageId !== tailActiveBoundBlockIdRef.current) {
      tailActiveBoundBlockIdRef.current = null;
    }
  }, [latestTimelineMessageId]);
  useEffect(() => {
    const activeBoundId = tailActiveBoundBlockIdRef.current;
    if (activeBoundId && selectedChannel?.id && boundTailChannelByBlockIdRef.current.get(activeBoundId) === selectedChannel.id) return;
    tailActiveBoundBlockIdRef.current = null;
    clearTailDraftOutbox();
  }, [clearTailDraftOutbox, selectedChannel?.id]);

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
          : Boolean(channelId && suppressedTailClientIds.size === 0 && readActiveTailDraftBody(channelId).trim().length > 0);
        const lastRowId = timeline.length > 0 ? timeline[timeline.length - 1]?.messageId ?? null : null;
        const hasActiveSameSessionTail = isDraft
          ? Boolean(hasTypedText || boundId)
          : Boolean(channelId && ((boundId && (!lastRowId || lastRowId === boundId)) || hasTypedText));
        if (hasActiveSameSessionTail) {
          if (stagedQuoteRef.current?.position === "before" && hasTypedText) tailMaterializeLeadRef.current?.();
          setStagedQuote({ ...quote, position: "after", hostSelectionActive: true });
          announceEmbedQuoteState("staged", quote.id);
          scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
          return;
        }
        setStagedQuote({ ...quote, position: "before", hostSelectionActive: true });
        announceEmbedQuoteState("staged", quote.id);
        if (channelId && canUseSelectedChannel) {
          if (tailDraftState?.channelId !== channelId || suppressedTailClientIds.size > 0) openTailDraft({ channelId });
          else scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
        }
      },
      onUnstage: (options) => {
        const soft = options?.soft === true;
        const hadBoundBlock = tailActiveBoundBlockIdRef.current !== null || suppressedTailClientIds.size > 0;
        setStagedQuote(null);
        inlineEngagedRef.current = false;
        setInlineEngaged(false);
        resetInlineEditingRef.current?.();
        const channelId = selectedChannelIdRef.current;
        if (soft) {
          if (!hadBoundBlock) {
            clearTailDraftOutbox();
            if (isDraftMainSurfaceRef.current && !newConversationTitleBodyRef.current.trim()) {
              setNewConversationDraft("");
              setNewConversationTitleBody("");
            }
            else if (channelId && !readActiveTailDraftBody(channelId).trim()) dismissTailDraft(channelId);
          }
          return;
        }
        tailActiveBoundBlockIdRef.current = null;
        clearTailDraftOutbox();
        if (hadBoundBlock) {
          resetBoundTailState();
          if (channelId) {
            clearTailDraftText(channelId);
            dismissTailDraft(channelId);
          }
          return;
        }
        if (isDraftMainSurfaceRef.current && !newConversationTitleBodyRef.current.trim()) {
          setNewConversationDraft("");
          setNewConversationTitleBody("");
          return;
        }
        if (channelId && !readActiveTailDraftBody(channelId).trim()) dismissTailDraft(channelId);
      },
      onHostSelectionCleared: () => { setStagedQuote((current) => (current ? {
        ...current,
        hostSelectionActive: false,
      } : null)); },
    });
  }, [canUseSelectedChannel, clearTailDraftOutbox, clearTailDraftText, dismissTailDraft, inlinePopover, messagesEndRef, openTailDraft, readActiveTailDraftBody, resetBoundTailState, selectedChannelIdRef, suppressedTailClientIds.size, tailDraftState?.channelId, timeline, timelineScrollRef]);

  useEffect(() => {
    if (!inlinePopover || !stagedQuote || stagedQuote.position !== "before" || !selectedChannel?.id || !canUseSelectedChannel) return;
    if (tailDraftState?.channelId !== selectedChannel.id && suppressedTailClientIds.size === 0) openTailDraft({ channelId: selectedChannel.id });
    else scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
  }, [canUseSelectedChannel, inlinePopover, messagesEndRef, openTailDraft, selectedChannel?.id, stagedQuote, suppressedTailClientIds.size, tailDraftState?.channelId, timelineScrollRef]);

  const inlineTailEditorMounted = Boolean(inlinePopover && showTailSlot && mainSurfaceTarget.kind !== "empty");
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

  useEffect(() => {
    if (!inlinePopover) return;
    const scrollRoot = timelineScrollRef.current;
    if (!scrollRoot) return;
    let rafId = 0;
    let lastReported = 0;
    let followQuote = true;
    let lastScrollTop = scrollRoot.scrollTop;
    let lastUserScrollGestureAt = 0;
    const markUserScrollGesture = () => { lastUserScrollGestureAt = Date.now(); };
    const onWheel = (event: WheelEvent) => { if (event.deltaY < 0) lastUserScrollGestureAt = Date.now(); };
    const onScroll = () => {
      const currentScrollTop = scrollRoot.scrollTop;
      if (isTimelineNearBottom(scrollRoot)) followQuote = true;
      else if (currentScrollTop < lastScrollTop - 2 && Date.now() - lastUserScrollGestureAt < 600) followQuote = false;
      lastScrollTop = currentScrollTop;
    };
    const report = () => {
      rafId = 0;
      const root = timelineScrollRef.current;
      const endEl = messagesEndRef.current;
      if (!root || !endEl || root.querySelector(".app-message-timeline-opening-tail")) return;
      const naturalHeight = Math.ceil(endEl.getBoundingClientRect().bottom - root.getBoundingClientRect().top + root.scrollTop);
      if (naturalHeight > 0 && Math.abs(naturalHeight - lastReported) >= 2) {
        lastReported = naturalHeight;
        announceEmbedContentHeight(naturalHeight);
      }
      if (stagedQuoteRef.current && followQuote && root.scrollHeight > root.scrollTop + root.clientHeight + 1) {
        scrollTimelineToBottom(root, endEl);
        lastScrollTop = root.scrollTop;
      }
    };
    const schedule = () => { if (!rafId) rafId = window.requestAnimationFrame(report); };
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
      <WelcomeRecovery
        key={welcomeSpace}
        guide={missingWelcomeGuide}
        spaceId={welcomeSpace}
        token={token}
        userId={userIdForWelcome}
        onStartFlow={startFirstFlow}
      />
      {placedMemorySlot}
    </>;
  }, [welcomeSpace, token, userIdForWelcome, placedMemorySlot, missingWelcomeSetup, missingWelcomeGuide, startFirstFlow]);
  const memoizedMobileHeaderSlot = useMemo(
    () => (!companion && hasSelectedChannel ? <MobileChannelSummaryPlaque
      summary={selectedChannelSummary}
      onOpen={openMobileDetailsOverlay}
    /> : undefined),
    [companion, hasSelectedChannel, openMobileDetailsOverlay, selectedChannelSummary],
  );

  const commitDraftChannelFirstBlock = useStableCallback(async (
    body: string,
    meta: LiveBlockCommitMeta,
  ): Promise<LiveBlockOpeningReceipt | string | null> => {
    const trimmed = body.trim();
    const attachments = meta.attachments ? [...meta.attachments] : [];
    if (!trimmed && attachments.length === 0) return null;
    const seamlessBind = meta.reason === "pause" || meta.reason === "keepup" || meta.keepOpen === true;
    const preferredClientId = tailDraftOutboxIdRef.current;
    tailDraftOutboxIdRef.current = null;
    return runTailInsertCommit(seamlessBind, () => {}, async ({ clientMessageId, silentPending }) => {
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
      if (clientMessageId && !replayed) openingSendRef.current = {
        clientMessageId,
        snapshot,
        body,
        attachments,
      };
      if (!silentPending) setDraftChannelSession(null);
      let firstSaveFailure: string | undefined;
      let firstSaveError: unknown;
      const committedId = await sendNewConversationMessage(ch, snapshot, {
        clientMessageId,
        ...(silentPending ? { deferChannelSwitch: true, silentPending: true } : {}),
        onFailure: (message, err) => {
          firstSaveFailure = message;
          firstSaveError = err;
        },
      });
      if (committedId) {
        openingSendRef.current = null;
        rememberBoundTailChannel(committedId, ch.id);
      } else if (silentPending) {
        const described = firstSaveError !== undefined ? describeError(firstSaveError, "Couldn't send the message") : null;
        if (described && (described.requiresSignIn || !described.retryable)) throw firstSaveError;
        throw new UserFacingProblem(
          firstSaveFailure ? `${firstSaveFailure} Press ⌘/Ctrl+Enter to retry the first save.` : "Press ⌘/Ctrl+Enter to retry the first save.",
          true,
        );
      }
      return committedId && replayed ? {
        blockId: committedId,
        body: replayed.body,
        attachments: replayed.attachments,
      } : committedId;
    }, true, preferredClientId);
  });

  const handleDeleteTailBoundBlock = useStableCallback((blockId: string) => {
    const targetChannelId = resolveBoundTailChannelId(blockId);
    resetBoundTailState(blockId);
    if (targetChannelId) dismissTailDraft(targetChannelId);
    handleTimelineRecall(resolveBoundTimelineItem(timeline, blockId, targetChannelId, `user:${user?.id ?? ""}`));
  });
  const handleEditTailBoundBlock = useStableCallback((blockId: string, body: string, meta: LiveBlockCommitMeta) =>
    handleTimelineEdit(resolveBoundTimelineItem(timeline, blockId, resolveBoundTailChannelId(blockId), `user:${user?.id ?? ""}`), body, buildBoundEditOptions(meta)),
  );

  const renderTailSlot = useCallback((
    atDocumentEnd: boolean,
    onStartComment: LiveBlockEditorProps["onStartComment"],
    session?: LiveBlockEditorProps["crdtSession"],
  ) => {
    if (!showTailSlot || mainSurfaceTarget.kind === "empty") return undefined;
    const isDraftTarget = mainSurfaceTarget.kind === "draft_new_flow";
    const boundChannel = isDraftTarget ? null : mainSurfaceTarget.channel;
    const boundChannelId = boundChannel?.id ?? null;
    const initialDraft = boundChannelId
      ? composerDraftAtom.read(channelKey(boundChannelId))
      : { text: newConversationDraft, invocationDraft: undefined, attachments: undefined };
    const documentEnd = boundChannelId && session?.channelId === boundChannelId && !inlinePopover &&
      !("replyTarget" in initialDraft && initialDraft.replyTarget) && mainSurfaceTarget.kind !== "adopted_new_flow";
    const activeStagedQuote = inlinePopover ? stagedQuote : null;
    const formatStagedQuote = (pos: "before" | "after") =>
      activeStagedQuote?.position === pos ? discussionHead(activeStagedQuote.text, {
        label: activeStagedQuote.label,
        href: activeStagedQuote.href,
      }) : null;
    const stagedLeadMarkdown = formatStagedQuote("before");
    const stagedAppendMarkdown = formatStagedQuote("after");
    const suppressInlineTailPresence = Boolean(inlinePopover && (!inlineEngaged || (stagedLeadMarkdown !== null && tailActiveBoundBlockIdRef.current === null)));

    const handleConfirmedDraftChange = inlinePopover && (boundChannel !== null || isDraftTarget) ? (fullBody: string) => {
      bumpInlineEditingRef.current?.();
      if (!fullBody.trim()) {
        clearTailDraftOutbox();
        return;
      }
      const clientMessageId = tailDraftOutboxIdRef.current ?? crypto.randomUUID();
      tailDraftOutboxIdRef.current = clientMessageId;
      const browserPage = embedBrowserPage();
      const metadata = browserPage ? browserPageMetadata(browserPage) : undefined;
      const common = {
        clientMessageId, ...(user?.id ? { userId: user.id } : {}), body: fullBody, draftMutable: true,
        ...(metadata ? { metadata } : {}), ...(browserPage?.href ? { href: browserPage.href } : {}),
      };
      if (boundChannel !== null) {
        announceEmbedOutboxRegister({
          ...common,
          channelId: boundChannel.id,
          spaceId: boundChannel.spaceId,
          ...(boundChannel.name ? { title: boundChannel.name } : {}),
        });
      } else if (currentSpaceId) {
        const title = automaticConversationName(fullBody);
        announceEmbedOutboxRegister({
          ...common, spaceId: currentSpaceId, title,
          channelCreate: {
            requestKey: `draft-${clientMessageId}`,
            spaceId: currentSpaceId,
            name: title,
            mode: newConversationMode,
            memberName: user?.name || user?.email || "Human",
            metadata: { autoName: true, createdBy: "chrome-extension" },
          },
        });
      }
    } : undefined;

    const handleEmptyEnter = inlinePopover && (boundChannelId !== null || isDraftTarget) && stagedLeadMarkdown ? () => {
      const sq = stagedQuoteRef.current;
      if (!sq || sq.position !== "before") return false;
      const quoteBody = discussionHead(sq.text, { label: sq.label, href: sq.href }).trimEnd();
      handleStagedQuoteConsumed();
      if (boundChannelId === null) {
        void commitDraftChannelFirstBlock(quoteBody, { reason: "shortcut", launch: false });
        return true;
      }
      void runTailInsertCommit(false, () => dismissTailDraft(boundChannelId), ({ clientMessageId, silentPending }) =>
        commitInlineDocumentBlock(buildInlineBlockCommitInput(quoteBody, {}, {
          channelId: boundChannelId,
          ...(clientMessageId ? { clientMessageId } : {}),
          ...(silentPending ? { silentPending: true } : {}),
        })),
      );
      return true;
    } : undefined;

    const handleTailCommit = boundChannelId === null
      ? async (body: string, meta: LiveBlockCommitMeta) => commitDraftChannelFirstBlock(body, meta)
      : async (body: string, meta: LiveBlockCommitMeta) => {
          const replyTarget = composerDraftAtom.read(channelKey(boundChannelId)).replyTarget ?? undefined;
          const preferredClientId = tailDraftOutboxIdRef.current;
          tailDraftOutboxIdRef.current = null;
          const committedId = await runTailInsertCommit(
            meta.reason === "pause" || meta.reason === "keepup" || meta.keepOpen === true,
            () => dismissTailDraft(boundChannelId),
            ({ clientMessageId, silentPending }) => commitInlineDocumentBlock(buildInlineBlockCommitInput(body, meta, {
              channelId: boundChannelId,
              ...(replyTarget ? { replyTarget } : {}),
              ...(clientMessageId ? { clientMessageId } : {}),
              ...(silentPending ? { silentPending: true } : {}),
            })),
            false,
            preferredClientId,
          );
          if (committedId) rememberBoundTailChannel(committedId, boundChannelId);
          return committedId;
        };

    const handleTailBind = (blockId: string) => {
      tailActiveBoundBlockIdRef.current = blockId;
      clearTailDraftOutbox();
      bindTailInsertBlock(blockId);
      if (boundChannelId === null) {
        const createdChannel = newConversationCreatedChannelRef.current;
        if (!createdChannel) return;
        rememberBoundTailChannel(blockId, createdChannel.id);
        setDraftChannelSession((current) => (current ? {
          key: current.key,
          adoptedChannelId: createdChannel.id,
        } : null));
        activateCreatedConversation(createdChannel);
        return;
      }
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
    };

    const handleTailCancel = () => {
      tailActiveBoundBlockIdRef.current = null;
      if (boundChannelId !== null) clearTailDraftOutbox();
      const createdChannel = newConversationCreatedChannelRef.current;
      resetBoundTailState();
      if (boundChannelId === null) {
        if (liveInsertNewConversationCancelAction(Boolean(createdChannel)) === "activate_created" && createdChannel) activateCreatedConversation(createdChannel);
        else setComposingConversation(false);
        return;
      }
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
    };

    return (
      <div
        className={companion ? undefined : DOCUMENT_COLUMN_CLASS_NAME}
        data-testid={documentEnd && atDocumentEnd && !unifiedTailDraftOpen ? "document-tail-trigger" : undefined}
        data-document-section={documentEnd ? "end" : undefined}
      >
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
                captureAppend: () => {
                  const key = channelKey(boundChannelId);
                  const submitted = composerDraftAtom.read(key);
                  const notify = session.captureAppend?.();
                  return (blockId) => {
                    rememberBoundTailChannel(blockId, boundChannelId);
                    if (composerDraftAtom.read(key) === submitted) clearTailDraftText(boundChannelId);
                    notify?.(blockId);
                  };
                },
              } : undefined}
              onStartComment={onStartComment}
              showAttachButton={atDocumentEnd ? "touch" : false}
              startsConversation={isDraftTarget}
              ariaLabel={isDraftTarget ? "What should happen" : "Write in document"}
              placeholder={isDraftTarget && !inlinePopover ? undefined : "Write, or @agent…"}
              rotatingHint={isDraftTarget && !inlinePopover ? {
                active: true,
                commands: false,
                channels: channels.length > 0,
              } : undefined}
              autoFocus={inlinePopover || workspaceSearchOpen ? false : isDraftTarget || (!isMobileViewport && !desktopTailHasHistory) ? !isMobileViewport : Boolean(activeTailDraft)}
              onFocusChange={inlinePopover ? (focused) => { if (focused) announceEmbedComposerFocused(); } : undefined}
              suppressChannelPresence={suppressInlineTailPresence}
              stagedLeadMarkdown={stagedLeadMarkdown}
              onStagedLeadConsumed={inlinePopover ? handleStagedQuoteConsumed : undefined}
              stagedAppendMarkdown={stagedAppendMarkdown}
              onStagedAppendConsumed={inlinePopover ? handleStagedQuoteConsumed : undefined}
              onUserInputEngaged={inlinePopover ? markInlineEngaged : undefined}
              materializeLeadRef={inlinePopover ? tailMaterializeLeadRef : undefined}
              focusComposerRef={inlinePopover ? tailFocusRef : undefined}
              seedEarlyInputRef={inlinePopover ? tailSeedEarlyInputRef : undefined}
              onConfirmedDraftChange={handleConfirmedDraftChange}
              onEmptyEnter={handleEmptyEnter}
              initialBody={initialDraft.text}
              initialDraftAttachments={initialDraft.attachments}
              initialInvocationDraft={initialDraft.invocationDraft}
              initialCaret={isDraftTarget && !initialDraft.text ? { kind: "start" } : { kind: "end" }}
              initialDirty={Boolean(!isDraftTarget && activeTailDraft?.initialDirty)}
              initialFiles={isDraftTarget ? (pendingDraftFiles.length > 0 ? pendingDraftFiles : undefined) : activeTailDraft?.initialFiles}
              shouldCommitOnUnmount={() => boundChannelId !== null && !composingConversationRef.current}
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
                    composerDraftAtom.updateChannel(channelKey(boundChannelId), (c) => editText({
                      ...c,
                      attachments,
                    }, nextBody), { persist: "debounced" });
                  }}
              onInvocationDraftChange={boundChannelId === null ? undefined : (nextInvocationDraft) => {
                composerDraftAtom.updateChannel(
                  channelKey(boundChannelId),
                  (c) => patchDraft(nextInvocationDraft ? editText(c, nextInvocationDraft.body) : c, { invocationDraft: nextInvocationDraft }),
                  { persist: "debounced" },
                );
              }}
              onUploadFile={uploadInlineDocumentImage}
              onUploadImage={uploadInlineDocumentImage}
              onCommit={handleTailCommit}
              onBindBlock={handleTailBind}
              onEditBoundBlock={handleEditTailBoundBlock}
              onDeleteBoundBlock={handleDeleteTailBoundBlock}
              onReleaseBoundBlock={(blockId) => {
                if (!blockId || tailActiveBoundBlockIdRef.current === blockId) tailActiveBoundBlockIdRef.current = null;
                resetBoundTailState(blockId || undefined);
              }}
              onCancel={handleTailCancel}
              onMergeWithPrevious={boundChannelId === null ? () => false : (currentBody, boundBlockId) => {
                const moved = timelineEditBridgeRef.current?.mergeTailWithLastCoEditable(currentBody, boundBlockId) ?? false;
                if (moved) dismissTailDraft(boundChannelId);
                return moved;
              }}
              onNavigateAdjacent={boundChannelId === null ? () => false : (direction, goalX) => {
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
            {activeStagedQuote?.position === "after" ? (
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
    activateCreatedConversation, activeTailDraft, bindTailInsertBlock, clearTailDraftOutbox, clearTailDraftText,
    commitDraftChannelFirstBlock, commitInlineDocumentBlock, channels.length, companion, composerDraftAtom,
    currentSpaceId, desktopTailHasHistory, workspaceSearchOpen, dismissStagedQuote, dismissTailDraft,
    handleDeleteTailBoundBlock, handleEditTailBoundBlock, handleStagedQuoteConsumed, inlineEngaged,
    inlineMentionCandidates, inlinePopover, isMobileViewport, liveBlockCompletionContext, mainSurfaceTarget,
    markInlineEngaged, newConversationDraft, newConversationError, newConversationMode, pendingDraftFiles,
    rememberBoundTailChannel, resetBoundTailState, runTailInsertCommit, setComposingConversation, showTailSlot,
    unifiedTailDraftOpen, stagedQuote, tailDraftKey, uploadInlineDocumentImage, user?.email, user?.id, user?.name,
  ]);

  const mobileOverviewSection = useMemo(
    () => (isMobileViewport ? <MobileFlowOverviewEntry
      spaceId={currentSpaceId}
      token={token ?? ""}
      channels={spaceChannels}
      enabled={startupBackgroundReady}
      onOpen={handleOpenFlowOverview}
    /> : null),
    [currentSpaceId, handleOpenFlowOverview, isMobileViewport, spaceChannels, startupBackgroundReady, token],
  );
  const handleOpenDesktopOverview = useCallback(() => openPage(OVERVIEW_PAGE_ID), [openPage]);
  const handleOpenDreamFlow = useCallback(() => { void openSpaceDreamFlow(); }, [openSpaceDreamFlow]);
  const desktopOverviewSelected = view === "pages" && (selectedPageId === OVERVIEW_PAGE_ID || selectedPageId === null);
  const desktopOverviewSection = useMemo(
    () => (!isMobileViewport && (view === "messages" || view === "pages")
      ? <UnifiedOverviewEntry
        spaceId={currentSpaceId}
        token={token ?? ""}
        channels={spaceChannels}
        selected={desktopOverviewSelected}
        onOpen={handleOpenDesktopOverview}
      />
      : null),
    [currentSpaceId, desktopOverviewSelected, handleOpenDesktopOverview, isMobileViewport, spaceChannels, token, view],
  );
  const selectedDreamChannelId = view === "messages" && selectedChannel && isSpaceDreamChannel(selectedChannel) ? selectedChannel.id : null;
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
    [currentSpaceId, desktopMemoryStartFlow, dreamOpening, handleOpenDreamFlow, isMobileViewport, linkedMemoryPageIds, openPageFromMemoryList, selectedDreamChannelId, selectedPageId, spaceChannels, token, treeReveal, view],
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

  const showMobileAgentSetup = isMobileViewport && showSpaceAgentSetup && (
    (installedFleet.ready && installedFleet.candidates.length > 0) ||
    (spaceAgentSetup.kind === "no-local-machine" && spaceChannelCount === 0)
  );
  const renderSpaceAgentSetup = () => (
    <div className="app-tool-paper app-tool-detail min-h-0 flex-1 overflow-y-auto">
      <SpaceAgentSetupCard
        key={user.id}
        state={spaceAgentSetup}
        platform={desktopBridge?.platform}
        localMachineId={desktopContext?.machineId}
        sessionHandoff={desktopContext?.sessionHandoff?.userId === user.id ? desktopContext.sessionHandoff : undefined}
        canRestart={Boolean(desktopBridge?.restartDaemon)}
        scanning={loadingAgentPresetDiscoveries}
        onReconnect={desktopBridge?.saveCliSession && desktopBridge.startDaemon ? model.reconnectDesktopMachine : undefined}
        spaceId={currentSpaceId ?? null}
        token={token ?? undefined}
        userId={user.id}
        hostLabel={desktopContext?.hostname || desktopContext?.hostName || desktopContext?.hostId || "this machine"}
        busy={bringingLocal ? "enabling" : localActionBusy}
        error={installedFleet.error ?? localActionError}
        fleet={installedFleet}
        onManageMachines={() => changeAppView("machines")}
        onStartDaemon={() => void startDesktopDaemon()}
        onRefresh={() => void refreshAgentPresetDiscoveries()}
        onRetryAgents={() => void registrationCatalog.refetch()}
        onBindAgent={(candidate) => void enableLocalHarness(candidate.presetId)}
        daemonStatus={desktopDaemonStatus}
        onReportDaemonFailure={desktopContext && token ? (failure) => reportDesktopDaemonFailure(token, failure, desktopContext, { explicit: true }) : undefined}
      />
    </div>
  );

  const showZeroSpaceStart = spacesLoaded && spaces.length === 0 && !selectedChannel && !composingConversation;
  const zeroSpaceStartElement = (
    <ZeroSpaceStartScreen
      creatingSpace={creatingSpace}
      error={spaceCreateError?.text ?? null}
      onClearError={() => setSpaceCreateError(null)}
      onCreateBlankSpace={startBlankSpace}
      onOpenImport={() => changeAppView("import")}
    />
  );

  const mobileChannelListPane = (
    <div className="app-mobile-chat-pane app-mobile-channel-list-pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:hidden" data-testid="mobile-flow-list">
      {showZeroSpaceStart ? zeroSpaceStartElement : showMobileAgentSetup ? renderSpaceAgentSetup() : (
        <MobileChannelChatList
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
        />
      )}
    </div>
  );

  const pendingCrossSpaceReads = canUseSelectedChannel ? pendingCrossSpaceReadRequests : [];
  const channelHasPendingApprovals = pendingCrossSpaceReads.length > 0 || pendingConnectorActions.length > 0;
  const handleInlineApprovalInSidePanel = inlinePopover && selectedChannel
    ? (messageId?: string) => { openEmbedSidePanel({
      spaceId: selectedChannel.spaceId,
      channelId: selectedChannel.id,
      messageId,
    }); }
    : undefined;
  const handleDockedApprovalInSidePanel = handleInlineApprovalInSidePanel ? () => handleInlineApprovalInSidePanel() : undefined;

  const workspaceSearchDrawer = (workspaceSearchOpen || searchSurfaceActive) ? (
    <WorkspaceSearchDialog
      open={workspaceSearchOpen}
      keepMounted={searchSurfaceActive}
      onExited={handleSearchExited}
      initialFilters={searchHereFilters}
      currentChannel={searchCurrentChannel}
      spaceId={currentSpaceId}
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

  const isSelectedDreamChannel = Boolean(selectedChannel && isSpaceDreamChannel(selectedChannel));
  const toggleDreamRulesAnchor = (anchor: HTMLElement) => setDreamRulesAnchor((current) => (current ? null : anchor));

  const renderConversationSurface = (placement: "main" | "beside-page") => {
    const canDockDesktopDetails = !companion && placement === "main" && isDesktopDetailsRailViewport;
    const isDraftSurface = placement === "main" && isMainDraftChannel;
    const openHistory = placement === "main" && token ? openChannelHistory : undefined;
    const showingChannelHistory = Boolean(!companion && placement === "main" && !isDraftSurface && channelHistoryOpen && selectedChannel && token);
    const awaitingChannel = placement === "main" && !companion && !isDraftSurface && resolvingConversation;
    const desktopDetailsRailPlaceholder = awaitingChannel ? <ChannelDetailsSkeleton /> : (
      <aside
        aria-hidden="true"
        data-details-drawer="docked"
        data-testid="desktop-details-rail-placeholder"
        className={cn(DESKTOP_DETAILS_DRAWER_CLASS_NAME, "app-skeleton-inert xl:flex")}
      />
    );
    const shouldReserveDesktopRail = !companion && placement === "main" && !canDockDesktopDetails && !mobileChannelDetailsOpen && (isDraftSurface || Boolean(selectedChannel) || awaitingChannel);
    const hasBottomDock = (!isDraftSurface && channelHasPendingApprovals) || Boolean(spaceAllowance.notice);
    const desktopDreamControls = canUseSelectedChannel && !isMobileViewport && placement === "main" && isSelectedDreamChannel;

    const surface = (
      <DocumentSurface
        className={cn(
          "overflow-hidden",
          placement === "main" ? "flex-1" : "app-page-conversation flex-1 md:w-[min(30rem,50%)] md:flex-none md:border-l md:border-border",
          !companion && placement === "main" && (selectedChannel || isDraftSurface || awaitingChannel) && "app-has-details-rail",
          !selectedChannel && !isDraftSurface && "hidden md:flex",
        )}
        testId={placement === "main" ? undefined : "page-conversation"}
        mainAs="section"
        mainClassName={cn("app-message-surface relative overflow-hidden", mobileChannelDetailsOpen && "max-md:invisible max-md:[content-visibility:hidden]")}
        mainTestId={isDraftSurface ? "new-conversation" : undefined}
        mainInert={mobileChannelDetailsOpen}
        detailsDrawer={
          <>
            {shouldReserveDesktopRail && desktopDetailsRailPlaceholder}
            {!companion && isDraftSurface && canDockDesktopDetails && (
              <DraftFlowDetailsDrawer
                author={{ id: user.id, name: user.name || user.email || "You" }}
                {...draftStandbyProps}
              />
            )}
            {!companion && !isDraftSurface && (canDockDesktopDetails || mobileChannelDetailsOpen) && (
              <DeferredDetails
                channel={selectedChannel} timeline={timeline} history={renderableHistory}
                fallback={canDockDesktopDetails && (selectedChannel || awaitingChannel) ? desktopDetailsRailPlaceholder : null}
              >
                {(deferredChannel, deferredTimeline, deferredHistory) => {
                  const userRole = currentSpace ? transferSpaceRole(currentSpace, user.id) : null;
                  const canEditVis = Boolean(currentSpace && deferredChannel && (deferredChannel.createdBy === user.id || userRole === "owner" || userRole === "admin"));
                  return (
                    <ChannelDetails
                      channel={deferredChannel}
                      openingStandby={deferredChannel.id === openingChannel?.id ? openingStandby : undefined}
                      appliedRev={historyBook.get(deferredChannel?.id)?.contentRevision}
                      space={currentSpace}
                      workspaces={projects}
                      token={token}
                      connectorRevision={latestChannelConnectorStateMessageId(deferredHistory)}
                      currentUserMemberId={humanMemberId}
                      currentUserId={user.id}
                      timeline={deferredTimeline}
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
                      onRenameChannel={currentSpace && deferredChannel && userRole !== "viewer" ? renameSelectedChannel : undefined}
                      renamingChannel={renamingChannelId === deferredChannel.id}
                      onVisibilityChange={canEditVis ? changeSelectedVisibility : undefined}
                      updatingVisibility={updatingChannelVisibilityId === deferredChannel.id}
                      onDeleteChannel={canDeleteSelectedChannel ? openSelectedChannelDeletion : undefined}
                      onOpenHistory={deferredChannel.id === selectedChannel?.id ? openHistory : undefined}
                      onOpenSearch={openWorkspaceSearch}
                      mobileOverlayOpen={mobileChannelDetailsOpen}
                      mobileOverlayMode={mobileDetailsOverlayMode}
                      onCloseMobileOverlay={closeDetailsOverlay}
                      canEditCollaborators={canUseSelectedChannel}
                      collaboratorMachines={machines}
                      webPages={ownWebPages}
                      channelCreating={deferredChannel.id === selectedChannel?.id ? selectedChannelCreating : false}
                      hasOlderMessages={!isDraftSurface && historyRenderAuthorized && deferredChannel.id === selectedChannel?.id && hasOlderMessages}
                    />
                  );
                }}
              </DeferredDetails>
            )}
          </>
        }
      >
        <AnimationActivityScope active={!mobileChannelDetailsOpen && (!isMobileViewport || placement !== "main" || Boolean(selectedChannel) || isDraftSurface)}>
          {placement === "main" && searchInMessageColumn && workspaceSearchDrawer}
          {companion && <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-3 bg-gradient-to-b from-white to-transparent"
          />}
          {!companion && !isDraftSurface && selectedChannel && (
            <ChannelTransferQueue
              token={token}
              userId={user.id}
              spaceId={selectedChannel.spaceId}
              channelId={selectedChannel.id}
              enabled={isSelectedChannelSpaceAdmin}
            />
          )}
          {companion && !inlinePopover && isDraftSurface && (
            <CompanionDraftHeader
              mode={newConversationMode}
              modeLabel={draftModeLabel}
              disabled={newConversationLocked}
              onToggleMode={toggleNewConversationMode}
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
              onToggleMode={toggleNewConversationMode}
              onCustomTitleChange={setNewConversationCustomName}
              onOpenAttachPicker={currentSpace && token ? () => tailUploadHandleRef.current?.openPicker() : undefined}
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
                  channel={selectedChannel} spaces={spaces} currentUserId={user.id}
                  onOpenHistory={canUseSelectedChannel ? openHistory : undefined}
                  shareOpen={placement === "main" && Boolean(channelShareAnchor)}
                  onToggleShare={canUseSelectedChannel && placement === "main" && token ? (anchor) => setChannelShareAnchor((c) => (c ? null : anchor)) : undefined}
                  onOpenSearch={openWorkspaceSearch}
                  onRename={canUseSelectedChannel ? renameSelectedChannel : undefined}
                  onVisibilityChange={canUseSelectedChannel ? changeSelectedVisibility : undefined}
                  onDelete={canUseSelectedChannel && canDeleteSelectedChannel ? openSelectedChannelDeletion : undefined}
                  renaming={renamingChannelId === selectedChannel.id}
                  updatingVisibility={updatingChannelVisibilityId === selectedChannel.id}
                  showVoice={!isMobileViewport && placement === "main"}
                  showNavHistory={!isMobileViewport && placement === "main"}
                  onRunSpaceDream={desktopDreamControls ? () => void triggerSpaceDreamFlow() : undefined}
                  dreamTriggering={dreamTriggering}
                  dreamRulesOpen={placement === "main" && Boolean(dreamRulesAnchor)}
                  onToggleDreamRules={desktopDreamControls && token ? toggleDreamRulesAnchor : undefined}
                  actions={placement === "beside-page" ? (
                    <>
                      <button
                        type="button"
                        title="Open in Conversations"
                        aria-label="Open in Conversations"
                        onClick={() => navigateToChannel(selectedChannel.id)}
                        className="hidden size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground md:flex"
                      >
                        <Maximize2 className="size-4" />
                      </button>
                      <button
                        type="button"
                        title="Close"
                        aria-label="Close the conversation"
                        onClick={closePageConversation}
                        className="hidden size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground md:flex"
                      >
                        <X className="size-4" />
                      </button>
                    </>
                  ) : undefined}
                />
              )}
              {!companion && placement === "main" && !canDockDesktopDetails && (isDraftSurface || openingStandby) && (
                <div className={cn(DOCUMENT_COLUMN_CLASS_NAME, "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)] pt-2 pb-1")}>
                  {isDraftSurface ? <DraftStandbyCollaboratorBar {...draftStandbyProps} /> : openingStandby && openingChannel && (
                    <OpeningStandbyBar
                      opening={openingStandby}
                      channel={openingChannel}
                      timeline={timeline}
                      currentUserId={user.id}
                      token={token}
                      enabled={canUseSelectedChannel && !selectedChannelCreating}
                    />
                  )}
                </div>
              )}
              {!companion && !isDraftSurface && isSelectedDreamChannel && dreamActionError && (
                <ErrorSlip
                  testId="dream-flow-error"
                  className="mx-6 mt-2 lg:mx-12"
                  message={dreamActionError}
                  onDismiss={() => setDreamActionError(null)}
                />
              )}
              {!companion && !isDraftSurface && !selectedChannel && placement === "main" && (
                <div className="app-band-header hidden shrink-0 items-center px-4 md:flex"><WorkspaceHistoryNav /></div>
              )}
              {!isDraftSurface && showZeroSpaceStart && zeroSpaceStartElement}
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
              {(isDraftSurface || (!showZeroSpaceStart && !showSpaceAgentSetup && !showSpaceFirstTask)) && (
                <DocumentComposeActionsContext.Provider value={documentComposeActionsContext}>
                  <DocumentComposeContext.Provider value={documentComposeContext}>
                    <LiveWorkControlsContext.Provider value={liveWorkControls}>
                      <FastConversationSwitchBoundary
                        TimelineComponent={MessageTimeline}
                        store={model.fastChannelSwitchStore}
                        renderPreviewHeaderSlot={!companion && placementSpaceId && token
                          ? (previewChannelId) => <FlowPlacedMemoryWindows
                            spaceId={placementSpaceId}
                            channelId={previewChannelId}
                            token={token}
                            canWriteFlow
                            onOpenPage={openPlacedMemoryPage}
                          />
                          : undefined}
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
                          linkedMemoryPages: isDraftSurface ? undefined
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
                approvals={hasBottomDock ? (
                  <>
                    {composerAllowance && currentSpaceId && (
                      <SpaceAllowanceNotice
                        docked
                        spaceId={currentSpaceId}
                        token={token ?? null}
                        userId={composerAllowance.userId}
                        onOpenBilling={composerAllowance.onOpenBilling}
                      />
                    )}
                    {!isDraftSurface && channelHasPendingApprovals && (
                      <ChannelApprovalsDock
                        mobileSheet={isMobileViewport && !companion}
                        summaries={[
                          ...pendingCrossSpaceReads.map((r) => ({
                            key: `read:${r.grantId}`,
                            agent: r.agentName || "Agent",
                            what: "read another Space",
                          })),
                          ...pendingConnectorActions.map((r) => ({
                            key: r.requestId,
                            agent: r.providerId,
                            what: r.actionId,
                          })),
                        ]}
                      >
                        {pendingConnectorActions.map((r) => (
                          <ConnectorActionApproval
                            key={r.requestId}
                            request={r}
                            token={token}
                            userId={model.authenticatedUserId ?? ""}
                            onHandleInSidePanel={handleDockedApprovalInSidePanel}
                          />
                        ))}
                        {pendingCrossSpaceReads.map((r) => (
                          <CrossSpaceReadCard
                            key={r.grantId}
                            request={r}
                            token={token}
                            userId={model.authenticatedUserId ?? ""}
                            onHandleInSidePanel={handleDockedApprovalInSidePanel}
                          />
                        ))}
                      </ChannelApprovalsDock>
                    )}
                  </>
                ) : null}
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
              admin={isSpaceAdmin(currentSpace)}
              canEdit={Boolean(currentSpace && transferSpaceRole(currentSpace, user.id) !== "viewer")}
              onChannelUpdated={(channelId, patch, matchesBase) => {
                setChannels((current) => current.map((item) => (item.id === channelId && (!matchesBase || matchesBase(item)) ? {
                  ...item,
                  ...patch,
                } : item)));
              }}
            />
          )}
          {placement === "main" && !companion && !isDraftSurface && isSelectedDreamChannel && currentSpaceId && token && (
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
    return placement === "main" && !companion ? (
      <InvocationInspectorProvider
        scopeKey={selectedChannelId}
        viewportKey={isDesktopDetailsRailViewport ? "desktop" : "mobile"}
        onEnsureVisible={ensureDetailsVisibleForInspector}
        onDismissOverlay={dismissInspectorOverlay}
      >
        {surface}
      </InvocationInspectorProvider>
    ) : surface;
  };
  const channelConversationSurface = view === "messages" || inlinePopover ? renderConversationSurface("main") : null;

  const pagesDockPane = dockTabMounted("pages") ? (
    <PageTreePanel
      spaceId={currentSpaceId}
      token={token ?? ""}
      selectedPageId={treeReveal?.pageId ?? null}
      reveal={treeReveal}
      onSelectPage={openPageFromMemoryList}
      channels={spaceChannels}
      selectedChannelId={view === "messages" ? selectedChannelId : null}
      onOpenDreamFlow={() => void openSpaceDreamFlow()}
      dreamOpening={dreamOpening}
      onStartFlow={canCreateChannel ? startNewConversation : undefined}
      layout="phone"
    />
  ) : null;

  const pagesViewSurface = (
    <LiveWorkControlsContext.Provider value={liveWorkControls}>
      <LazyPagesSurface
        spaceId={currentSpaceId}
        token={token ?? ""}
        selectedPageId={selectedPageId}
        onShowInTree={showInTree}
        onOpenDreamFlow={() => void openSpaceDreamFlow()}
        onStartFlow={canCreateChannel ? startNewConversation : undefined}
        overview={{
          channels: spaceChannels,
          systemStatus: overviewSystem,
          onMarkDone: (id) => void markChannelResponded(id),
          onLand: () => { if (selectedPageIdRef.current === null) openPage(OVERVIEW_PAGE_ID, { replace: true }); },
          onOpenSection: (pageId, blockId) => { setPageFromOverview(pageId); openPageAt(pageId, blockId); },
        }}
        members={currentSpace?.members}
        commentComposer={{
          space: currentSpace,
          token: token ?? null,
          workspaces: projects,
          localContext: localMentionContext,
          onOpenAppsForSpace: openAppsForSpace,
          onEditHarnessProfile: openHarnessProfile,
        }}
        onSelectPage={openPage}
        onOpenSection={openPageAt}
        onPageDeleted={closePage}
        conversation={pageConversation}
        onSend={sendInConversation}
        onRegisterSectionTarget={registerPageSectionTarget}
        peekSectionTarget={peekPageSectionTarget}
        onReturnToMessage={(from) => navigateToChannel(from.channelId, from.messageId)}
        onOpenAgentTrace={openAgentTraceStable}
        onInterruptAgentInstance={interruptDockInstance}
        onHandoffAgentInstance={handoffCursorInstance}
        onOpenInternalLink={handleTimelineOpenInternalAppLink}
        activeConversationId={selectedPageId ? selectedChannelId : null}
        {...(selectedChannel && selectedPageId ? { renderConversation: () => renderConversationSurface("beside-page") } : {})}
        onConversationDockChange={setPageConversationDocked}
        onCloseConversation={closePageConversation}
        onOpenConversation={(conversationId, at) => openPageConversation(conversationId, at ? { at } : {})}
        onConversationIntent={resolvePageConversation}
        onResolveConversation={readPageConversation}
        onDiscuss={({
          firstMessage,
          quote,
          open,
          coWrite,
          planned,
          sent,
          existing,
          ...input
        }) => startPageConversation(input, {
          ...(firstMessage ? { firstMessage } : {}),
          ...(quote ? { quote } : {}),
          ...(open === false ? { open } : {}),
          ...(coWrite ? { coWrite } : {}),
          ...(planned ? { planned } : {}),
          ...(sent ? { sent } : {}),
          ...(existing ? { existing } : {}),
        })}
        canMigrate={canMovePages}
        layout={isMobileViewport ? "phone" : "desktop"}
      />
    </LiveWorkControlsContext.Provider>
  );

  const renderToolSurface = (surfaceView: Exclude<AppView, "messages">) => (
    <ActiveToolViewContext.Provider value={surfaceView}>
      <ToolSurface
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
  const toolSurface = renderToolSurface(view === "messages" || view === "pages" ? "more" : (view as Exclude<AppView, "messages">));
  const statusSurface = dockTabMounted("status") ? renderToolSurface(isFleetView(view) ? (view as Exclude<AppView, "messages">) : "status") : null;
  const moreSurface = dockTabMounted("more") ? renderToolSurface(dockTabOf(view) === "more" && view !== "pages" && view !== "messages" ? view : "more") : null;
  const mobileDockPanes = [mobileChannelListPane, pagesDockPane, statusSurface, moreSurface];
  const effectiveMobileDockVisible = !companion && (isIOSNativeShell ? iosNativeDockVisible : mobileTabRootVisible);

  return (
    <AttachmentDropZoneProvider>
      <ChannelAttachmentDropBridge
        sinkId={isMainDraftChannel ? "channel-live-tail:new-conversation" : selectedChannel ? `channel-live-tail:${selectedChannel.id}` : "channel-live-tail:none"}
        active={channelMediaIntakeActive}
        label={isMainDraftChannel ? "New flow" : selectedChannel ? `#${channelTitle(selectedChannel)}` : null}
        onDropFiles={(files, point) => {
          if (isMainDraftChannel) {
            attachFilesToDraftFlow(files);
            return;
          }
          if (!selectedChannel) return;
          const targetBlockId = resolveCoEditableBlockIdAtPoint(point);
          if (targetBlockId && timelineEditBridgeRef.current?.openBlockEdit(targetBlockId, {
            kind: "coords",
            left: point.clientX,
            top: point.clientY,
          }, undefined, undefined, files)) return;
          attachFilesToChannelTail(selectedChannel.id, files);
        }}
      />
      <AgentAccessConfirmationHost />
      <SupportHandoffDialog token={token} />
      {deletingChannel && <ChannelDeletionDialog
        key={deletingChannel.id}
        channel={deletingChannel}
        token={token}
        onCancel={() => setDeletingChannel(null)}
        onDeleted={channelDeleted}
      />}
      <WorkspaceShellProviders
        model={model}
        currentSpaceId={currentSpaceId}
        welcomeLocale={welcomeLocale}
        workingCursorContextValue={workingCursorContextValue}
        messageReferenceCatalog={messageReferenceCatalog}
        machineLinks={machineLinks}
        manageSecrets={manageSecrets}
        user={user}
        token={token}
        spaceName={currentSpace?.name ?? "Space"}
        voiceActiveSurface={voiceActiveSurface}
        selectedChannelId={selectedChannel?.id ?? null}
        voicePages={voicePages}
        voiceChannels={voiceChannels}
        agentRegistrations={registrationCatalog.data?.registrations ?? []}
        renderableHistory={renderableHistory}
        openPage={openPage}
        selectSearchChannel={selectSearchChannel}
        setChannels={setChannels}
      >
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
            mobileBackState(view, {
              channel: Boolean(!composingConversation && selectedChannel),
              page: Boolean(openedPage),
              composing: composingConversation,
              conversationOverPage: phonePageConversation,
            }).showBack && "app-mobile-back-open",
            isIOSNativeShell && "xmatrix-app-native-dock",
            view === "messages" || (isMobileViewport && view === "pages") ? "h-dvh overflow-hidden" : "app-tool-layout h-dvh overflow-hidden",
          )}
        >
          {desktopFrameClass === "xmatrix-desktop-windows" && <div
            className="app-windows-caption-band"
            aria-hidden="true"
          />}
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
          {!companion && !(view === "messages" && (selectedChannel || composingConversation)) && (
            <GlobalSearchBar
              searching={searchSurfaceActive} onOpenSearch={openWorkspaceSearch} spaceId={currentSpaceId}
              showVoice={!isMobileViewport && !(view === "pages" && Boolean(selectedPageId) && !isVirtualPageId(selectedPageId))}
            />
          )}
          {!companion && (
            <SlidingCreateFab
              slide={dockTabSlide} action={mobileCreate}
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

          <div
            className="app-workspace-panel"
            style={{ "--app-desktop-sidebar-width": `${desktopSidebarWidth}px` } as CSSProperties}
          >
            <ListColumnResizeProvider value={listColumnResize}>
              {!isMobileViewport && !companion && (
                <>
                  <aside className={cn("app-sidebar hidden w-[var(--app-desktop-sidebar-width)] flex-col bg-sidebar text-sidebar-foreground md:shadow-[inset_4px_0_10px_-6px_oklch(0.24_0.05_58/0.18)]", !SPLIT_TOOL_VIEWS.includes(view) && "md:flex")}>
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
                  !companion && (Boolean(agentConfigDialog) || (view !== "messages" && view !== "pages") || (view === "messages" && !composingConversation && (showSpaceAgentSetup || showSpaceFirstTask))) && "app-main-tool",
                )}
              >
                <ConnectionStatus />
                {dreamActionError && (!isSelectedDreamChannel || view !== "messages") && (
                  <ErrorSlip
                    testId="dream-flow-error"
                    className="mx-4 mt-2"
                    message={dreamActionError}
                    onDismiss={() => setDreamActionError(null)}
                  />
                )}
                {companion && companionBar ? (
                  !inlinePopover ? (
                    <CompanionHeader
                      channel={composingConversation ? null : selectedChannel}
                      composing={composingConversation}
                      loadingChannel={Boolean(companionBoundChannelRoute && !selectedChannel)}
                      spaces={spaces}
                      currentSpaceId={currentSpaceId}
                      onSelectSpace={selectSpace}
                      companion={companionBar}
                      boundTabs={selectedChannel && companion.boundTabsChannelId === selectedChannel.id ? companion.boundTabs : undefined}
                    />
                  ) : null
                ) : (
                  <TopWorkspaceBar
                    page={openedPage}
                    onClosePage={leavePage}
                    onClosePageConversation={phonePageConversation ? closePageConversation : undefined}
                    composing={composingConversation}
                    onCloseComposing={() => setComposingConversation(false)}
                    draftTitle={newConversationCustomName.trim() || draftHeadingLabel}
                    draftMode={newConversationMode}
                    draftModeDisabled={newConversationLocked}
                    onToggleDraftMode={toggleNewConversationMode}
                    channel={composingConversation ? null : selectedChannel}
                    hasConversationHead={hasMobileConversationHead}
                    spaces={spaces}
                    currentSpaceId={currentSpaceId}
                    currentUserId={user.id}
                    view={view}
                    onBack={backToChannelList}
                    onOpenMore={backToMore}
                    onOpenSearch={openWorkspaceSearch}
                    onShareChannel={selectedChannel ? () => copyChannelLink(selectedChannel) : undefined}
                    onOpenChannelCollaborators={openMobileCollaboratorsOverlay}
                    onOpenChannelDetails={openMobileDetailsOverlay}
                    onSelectSpace={selectSpace}
                    showVoice={isMobileViewport}
                    onRunSpaceDream={isMobileViewport && isSelectedDreamChannel ? () => void triggerSpaceDreamFlow() : undefined}
                    dreamTriggering={dreamTriggering}
                    dreamRulesOpen={Boolean(dreamRulesAnchor)}
                    onToggleDreamRules={isMobileViewport && token && isSelectedDreamChannel ? toggleDreamRulesAnchor : undefined}
                    searching={workspaceSearchOpen}
                    companion={companionBar}
                  />
                )}
                {!searchInMessageColumn && workspaceSearchDrawer}
                {!companion && <DockTabSlideLayer
                  store={dockTabSlide}
                  rootRef={shellRootRef}
                  bar={tabRootBar}
                />}
                {!companion && (
                  <MobileListTransitionLayer
                    store={listTransition}
                    targetView={mobileDockView}
                    bar={tabRootBar}
                    listCreate={listTransitionCreate}
                    webDock={swipeBackDockDecision.webTransitionDockMounted}
                    statusLive={statusLive}
                    onChangeView={changeDockTab}
                  />
                )}

                {companion ? (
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
                    state={agentConfigDialog} form={agentConfigForm} spaces={spaces} token={token}
                    busy={savingAgentConfig} error={agentsError}
                    onFormChange={(patch) => setAgentConfigForm((current) => ({ ...current, ...patch }))}
                    onCancel={() => { if (!savingAgentConfig) setAgentConfigDialog(null); }}
                    onSubmit={() => void saveAgentConfig()}
                    onFindLocalAgents={desktopBridge?.discoverAgentPresets ? () => {
                      setAgentConfigDialog(null);
                      openLocalAgentDiscovery();
                    } : undefined}
                  />
                ) : (view === "messages" && (!isMobileViewport || Boolean(selectedChannel) || composingConversation)) || mobileDockPager ? (
                  <>
                    {mobileDockPager && (
                      <div
                        style={searchSurfaceActive ? ({ "--mobile-topbar-space": "0px" } as CSSProperties) : undefined}
                        className={cn("app-mobile-dock-pager relative flex min-h-0 min-w-0 flex-1 flex-col overflow-clip", mobileDockCovered && "invisible absolute inset-0 [content-visibility:hidden]")}
                        inert={mobileDockCovered}
                        aria-hidden={mobileDockCovered || undefined}
                      >
                        <AnimationActivityScope active={!mobileDockCovered}>
                          <div
                            ref={dockTabSlide.trackRef}
                            className="app-mobile-dock-track group/dock-track flex min-h-0 flex-1 w-[400%] [transform:translateX(calc(var(--app-mobile-dock-slot,0)*-25%))]"
                            style={{ "--app-mobile-dock-slot": mobileDockSlot } as CSSProperties}
                          >
                            {mobileDockPanes.map((pane, slot) => (
                              <div
                                key={DOCK_TAB_VIEWS[slot]}
                                className={MOBILE_DOCK_PAGE_CLASS}
                                inert={mobileDockSlot !== slot}
                                aria-hidden={mobileDockSlot !== slot || undefined}
                              >
                                <FrozenDockPane active={!mobileDockCovered && mobileDockSlot === slot}>{pane}</FrozenDockPane>
                              </div>
                            ))}
                          </div>
                        </AnimationActivityScope>
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[calc(var(--app-mobile-dock-band,4.5rem)+0.5rem)] bg-gradient-to-t from-[var(--app-panel-paper,var(--background))] via-[color-mix(in_oklab,var(--app-panel-paper,var(--background))_78%,transparent)] to-transparent md:hidden"
                        />
                      </div>
                    )}
                    {mobilePagePushed && (
                      <div className="app-mobile-pushed-page relative flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
                        <div
                          className={cn("flex min-h-0 min-w-0 flex-1", phonePageConversation && "pointer-events-none invisible absolute inset-0 [content-visibility:hidden]")}
                          inert={phonePageConversation}
                          aria-hidden={phonePageConversation || undefined}
                        >
                          <AnimationActivityScope active={!phonePageConversation}>{pagesViewSurface}</AnimationActivityScope>
                        </div>
                        {selectedChannel && selectedPageId && renderConversationSurface("beside-page")}
                      </div>
                    )}
                    {mobilePagesEmptyMigration && (
                      <div
                        className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row"
                        style={{ paddingTop: searchSurfaceActive ? "0px" : "var(--mobile-topbar-space)" }}
                      >
                        <div className="flex min-h-0 min-w-0 flex-1">{pagesViewSurface}</div>
                      </div>
                    )}
                    {view === "messages" && channelConversationSurface}
                  </>
                ) : view === "pages" ? (
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
                    <div className="flex min-h-0 min-w-0 flex-1">{pagesViewSurface}</div>
                    {selectedChannel && selectedPageId && isMobileViewport && renderConversationSurface("beside-page")}
                  </div>
                ) : isMobileDockView ? (
                  <>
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
                  mobileDockVisible={effectiveMobileDockVisible}
                  mobileFabVisible={!companion && Boolean(mobileCreate)}
                />
                <DiagnosticsConsentPrompt
                  token={token}
                  onOpenSettings={openDiagnosticsSettings}
                  mobileDockVisible={effectiveMobileDockVisible}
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
              traceHistoryState={agentTraceHistoryPanelState?.targetKey === agentTraceHistoryTargetKey ? agentTraceHistoryPanelState : null}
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
      </WorkspaceShellProviders>
    </AttachmentDropZoneProvider>
  );
}
