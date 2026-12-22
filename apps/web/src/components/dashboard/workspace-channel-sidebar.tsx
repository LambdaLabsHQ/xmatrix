"use client";

import * as wvm from "#mbt/workspace_view_models";
import { coldStartListPaintPolicy } from "@xmatrix/core-mbt";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { ErrorSlip } from "@/components/ui/error-notice";
import { isExtensionCompanion } from "@/lib/extension-embed";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { MemorySectionHeader, overviewRowVisible, StartupOverviewRow } from "@/components/pages/page-tree-panel";
import { ProductTailCacheStore } from "@/lib/relay-v2/product-tail-cache-store";
import { readCachedPinRecord } from "./channel-pins-client";
import { readChannelReadCounts, readWorkingSpaceCache } from "./workspace-shell-helpers-extra";
import { useChannelReadCounts, type ChannelReadCounts } from "./channel-read-counts";
import { useRealtimeChannel } from "./realtime-channels";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { MobileInlineActions } from "./mobile-inline-actions";
import { useSystemBackDismiss } from "./use-system-back";
import { escapeAttributeValue } from "./inline-comment-anchor-layout";

import {
  ChannelPresenceAvatars,
  MobileTabDock,
} from "./workspace-shell-chrome";
import { CountPill } from "./count-pill";
import { ListCreate, newShortcutLabel, type CreateAction } from "./list-create";
import { ListSectionHeading, RECENT_SECTION, type ListSectionMark } from "./list-section-heading";
import {
  channelHasActiveWorkingAgent,
  orderUnifiedDesktopFlowChannels,
  partitionFlowSidebarChannels,
} from "./flow-sidebar-model";
import { markAllDoneAction, NEEDS_YOU_SECTION_LABEL, useMarkAllDoneArmed } from "./needs-you-mark-all";

import {
  CHANNEL_CHAT_ROW_CLASS_NAME,
  CHANNEL_ROW_HASH_CLASS_NAME,
  CHANNEL_ROW_NAME_CLASS_NAME,
  CHANNEL_ROW_PREVIEW_CLASS_NAME,
  CHANNEL_ROW_PREVIEW_LINE_CLASS_NAME,
  CHANNEL_ROW_TIME_CLASS_NAME,
  CHANNEL_ROW_TITLE_CLASS_NAME,
  CHANNEL_ROW_TITLE_LINE_CLASS_NAME,
  PAGE_COLUMN_CLASS_NAME,
  UNIFIED_FLOW_ROW_CLASS_NAME,
  UNIFIED_FLOW_ROW_HEIGHT_PX,
} from "./row-frames";
import { DESKTOP_SIDEBAR_DEFAULT_WIDTH_PX } from "./desktop-sidebar-width";
import { channelRowIndentPx, SIDEBAR_CHANNEL_HIGHLIGHT_ROW_CLASS_NAME } from "./workspace-shell-constants";

import {
  ChannelPinState,
  type ChannelPinLookup,
  useIsMobileViewport,
  usePointerFirstSelect,
  useStableCallback,
} from "./workspace-shell-helpers";
import { channelEventViews } from "./workspace-shell-presence";
import { clearSelectionWithin } from "@/lib/clear-selection-within";

const NO_EVENTS: readonly ObservabilityEvent[] = [];
const NO_CHANNELS: readonly ChannelSnapshot[] = [];
const NO_PINNED_CHANNEL_IDS: ReadonlySet<string> = new Set();

/** Keeps the last painted rows for this Space across a refresh that has not
 *  answered yet. Rows remembered for another Space are ignored, so a switch
 *  cannot leave that list on screen. Disk rows fill the gap only until the
 *  first answer. */
function usePaintedChannelRows(
  spaceId: string | null,
  loaded: boolean,
  live: readonly ChannelSnapshot[],
  fallback: readonly ChannelSnapshot[],
) {
  const heldRef = useRef<{ spaceId: string | null; rows: readonly ChannelSnapshot[] } | null>(null);
  const scopedFallback = useMemo(
    () => fallback.filter((channel) => !spaceId || channel.spaceId === spaceId),
    [fallback, spaceId],
  );
  const stored = heldRef.current;
  const decision = channelRowsForPaint({
    loaded,
    live,
    held: stored && stored.spaceId === spaceId ? stored.rows : null,
    fallback: scopedFallback,
  });
  useEffect(() => {
    if (loaded) heldRef.current = { spaceId, rows: live };
  }, [loaded, live, spaceId]);
  return decision;
}
/** Rows mounted beyond the visible part of a conversation list, in pixels, so a quick scroll does not show blank space. */
const CONVERSATION_LIST_WINDOW = {
  increaseViewportBy: 600,
  // Advance the mounted window a few rows at a time during a continuous swipe.
  overscan: 160,
};

import {
  channelHasUnreadMention,
  channelUnreadCount,
  rowUnreadCount,
  rankCatalogChannels,
} from "./workspace-shell-helpers-extra";

import {
  ChannelRowPreview,
  channelWaitsOnReader,
  resolveChannelRowJumpTarget,
  rowPreviewChannel,
} from "./channel-row-preview";
import { useChannelAsTimelineShows } from "./presented-channel-tail";
import { MentionMark } from "./mention-mark";
import { CONVERSATION_QUERY, INTAKE_QUERY, useCatalogPage, type SpaceChannelCatalog } from "./use-channel-catalog-paging";

import {
  dockTabOf,
  MOBILE_CHANNEL_ACTION_LONG_PRESS_MS,
  MOBILE_CHANNEL_ACTION_MOVE_TOLERANCE_PX,
  SPLIT_TOOL_VIEWS,
  viewLabels,
  type AppView,
  type ChannelNavigationOptions,
} from "./workspace-shell-navigation";

import {
  channelFocusedHumanMembers,
  channelOnlineAgentAvatarItems,
  spaceOwnerLabel,
  spaceRoleFor,
} from "./workspace-shell-recovered";

import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type MutableRefObject,
  type ReactNode,
} from "react";

import { createPortal } from "react-dom";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";

import {
  ArrowUpRight,
  Bell,
  Bug,
  Building,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  ExternalLink,
  Inbox,
  Loader2,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCw,
  Settings2,
  Waves,
  } from "lucide-react";


import { PaperPopover } from "@/components/ui/material-surfaces";
import { mobileChatTimeLabel } from "./time-display";

import { channelTitle, spaceAppPath } from "@/components/dashboard/channel-links";
import { openSupportHandoff } from "@/lib/support-handoff";
import { ChannelListSkeleton, useEmptySurfaceSkeleton } from "@/components/dashboard/content-skeleton";
import { MessageTimelineSkeleton } from "./message-timeline-skeleton";
import { subscribeToNetwork } from "./connection-status";
import { channelRowsForPaint } from "./channel-list-paint";
import {
  ChannelDetailsSkeleton,
  ChannelHeaderSkeleton,
  PageDocumentSkeleton,
  PageListSkeleton,
  ToolSurfaceSkeleton,
} from "./view-skeletons";

import { getDesktopBridge } from "@/lib/desktop/bridge";



import { cn } from "@/lib/utils";

import {
  type ObservabilityEvent,
  type ChannelSnapshot,
  type LiveChannel,
  type SerializedSpace,
} from "@xmatrix/protocol";

// Semantic module extracted from workspace-app-shell (AST-safe)

export type { ChannelTreeNode } from "./workspace-shell-search-model";

export type { AgentTraceTarget, ChannelNavItemProps } from "./workspace-shell-message-model";
import type { ChannelAgentAvatarItem, ChannelNavItemProps } from "./workspace-shell-message-model";

const MOBILE_FLOW_RECENT_VISIBLE = 30;
const DESKTOP_INITIAL_ROWS = 24;

function partitionChannelsForFlowList(input: {
  readonly channels: readonly ChannelSnapshot[];
  readonly pinnedChannelIds: ReadonlySet<string>;
  readonly selectedChannelId: string | null;
  readonly readCounts: Record<string, number>;
  readonly readCountsBaselineReady: boolean;
  readonly expanded: boolean;
  readonly maxRecentQuiet?: number;
}) {
  const unreadByChannelId = new Map<string, number>();
  const activeAgentChannelIds = new Set<string>();
  for (const channel of input.channels) {
    const unread = channelUnreadCount(channel, input.readCounts, input.readCountsBaselineReady);
    if (unread > 0) unreadByChannelId.set(channel.id, unread);
    if (channelHasActiveWorkingAgent(channel)) {
      activeAgentChannelIds.add(channel.id);
    }
  }
  return partitionFlowSidebarChannels({
    channels: input.channels,
    pinnedChannelIds: input.pinnedChannelIds,
    selectedChannelId: input.selectedChannelId,
    unreadByChannelId,
    activeAgentChannelIds,
    expanded: input.expanded,
    ...(input.maxRecentQuiet !== undefined ? { maxRecentQuiet: input.maxRecentQuiet } : {}),
  });
}

export type ChannelSidebarProps = {
  /** Embedded previews cannot move the surrounding document to reveal a row. */
  revealSelection?: boolean;
  events: ObservabilityEvent[];
  spaces: SerializedSpace[];
  currentSpaceId: string | null;
  selectedChannelId: string | null;
  loading: boolean;
  error: string | null;
  view: AppView;
  readCounts: ChannelReadCounts;
  mentionClearedAt: Record<string, number>;
  pinState: ChannelPinState;
  readCountsBaselineReady: boolean;
  currentUserId: string;
  renamingSpaceId: string | null;
  spacesError: string | null;
  onDismissError?: () => void;
  onDismissSpacesError?: () => void;
  onRenameSpace: (spaceId: string, name: string) => void;
  /** Opens Team → All, where every workspace is created, deleted, or restored. */
  onManageSpaces: () => void;
  onTogglePinned: (channelId: string) => void;
  /** The reader is done with what waits on them in this conversation. */
  onMarkDone: (channelId: string) => void;
  onCopyChannelLink: (channel: ChannelSnapshot) => Promise<void>;
  onSelectSpace: (spaceId: string) => void;
  onSelect: (channelId: string, messageId?: string, options?: ChannelNavigationOptions) => void;
  catalogPaging: SpaceChannelCatalog;
  /** Durable catalog rows, painted until this Space's live answer arrives. */
  fallbackChannels?: readonly ChannelSnapshot[];
  /** New flow action for the Flow section or standalone list. */
  create?: CreateAction | null;
  /** Compact Space-level Overview entry hoisted above Flow in the unified desktop sidebar. */
  overviewSection?: ReactNode;
  /** Unified desktop Memory tree rendered directly below Flow in the same sidebar. */
  memorySection?: ReactNode;
  /** Flow channel IDs linked to the currently open Memory page (subtle `↗` cue, never a competing row fill). */
  linkedChannelIds?: ReadonlySet<string>;
  /** Called when the visible Flow list changes (including expanding "Earlier Flows" or loading older pages) so those Channels can be batch-warmed in 1 RTT. */
  onDisplayedChannelsChange?: (channels: readonly ChannelSnapshot[], first: number) => void;
};

export const ChannelSidebar = memo(function ChannelSidebar({
  revealSelection = true,
  events,
  spaces,
  currentSpaceId,
  selectedChannelId,
  loading,
  error,
  view,
  readCounts: countsStore,
  mentionClearedAt,
  pinState,
  readCountsBaselineReady,
  currentUserId,
  renamingSpaceId,
  spacesError,
  onDismissError,
  onDismissSpacesError,
  onRenameSpace,
  onManageSpaces,
  onTogglePinned,
  onMarkDone,
  onCopyChannelLink,
  onSelectSpace,
  onSelect,
  catalogPaging,
  fallbackChannels = NO_CHANNELS,
  create = null,
  overviewSection = null,
  memorySection = null,
  linkedChannelIds,
  onDisplayedChannelsChange,
}: ChannelSidebarProps) {
  const readCounts = useChannelReadCounts(countsStore);
  const [unifiedMarkAllArmed, setUnifiedMarkAllArmed] = useMarkAllDoneArmed();
  const [channelContextMenu, setChannelContextMenu] = useState<{
    channel: ChannelSnapshot;
    x: number;
    y: number;
    state: "idle" | "copied" | "failed";
  } | null>(null);
  const rootCatalogPage = useCatalogPage(catalogPaging, CONVERSATION_QUERY);
  useEffect(() => {
    void catalogPaging.load(CONVERSATION_QUERY);
  }, [catalogPaging]);
  // An open project's intake: what its participants started, for its
  // maintainers to find (open-project-governance.md §3).
  const currentSpaceMemberRole = useMemo(
    () => spaces.find((space) => space.id === currentSpaceId)?.members
      ?.find((member) => member.userId === currentUserId)?.role,
    [currentSpaceId, currentUserId, spaces],
  );
  const intakeCatalogPage = useCatalogPage(catalogPaging, INTAKE_QUERY);
  const liveChannels = useMemo(
    () => rankCatalogChannels(rootCatalogPage.rows.map((row) => row.channel)
      .filter((channel) => !currentSpaceId || channel.spaceId === currentSpaceId), pinState.pinnedChannelIds),
    [rootCatalogPage.rows, currentSpaceId, pinState.pinnedChannelIds]
  );
  const pinsReady = pinState.ready !== false;
  const paintedChannels = usePaintedChannelRows(
    currentSpaceId, rootCatalogPage.loaded && pinsReady, liveChannels, fallbackChannels,
  );
  const visibleChannels = paintedChannels.rows;
  const listRef = useRef<HTMLDivElement | null>(null);
  const [listScrollRoot, setListScrollRootElement] = useState<HTMLDivElement | null>(null);
  const setListScrollRoot = useCallback((node: HTMLDivElement | null) => {
    listRef.current = node;
    setListScrollRootElement(node);
  }, []);
  const scrollToConversationRef = useRef<((channelId: string) => void) | null>(null);
  const channelPinLookup = useMemo<ChannelPinLookup>(
    () => ({ pinnedChannelIds: new Set(pinState.pinnedChannelIds) }),
    [pinState]
  );

  const unifiedDesktop = Boolean(memorySection);
  const { orderedUnifiedFlows, waitingUnifiedFlows, lastPinnedBoundaryChannelId } = useMemo(() => {
    if (!unifiedDesktop) {
      return {
        orderedUnifiedFlows: visibleChannels,
        waitingUnifiedFlows: [] as ChannelSnapshot[],
        lastPinnedBoundaryChannelId: null as string | null,
      };
    }
    const { orderedChannels, waitingChannels, lastPinnedBoundaryChannelId: boundaryId } = orderUnifiedDesktopFlowChannels({
      channels: visibleChannels,
      pinnedChannelIds: channelPinLookup.pinnedChannelIds,
    });
    return {
      orderedUnifiedFlows: orderedChannels,
      waitingUnifiedFlows: waitingChannels,
      lastPinnedBoundaryChannelId: boundaryId,
    };
  }, [channelPinLookup.pinnedChannelIds, unifiedDesktop, visibleChannels]);
  const sidebarVm = wvm.wvmDeriveSidebarViewState({
    memberRole: currentSpaceMemberRole,
    loading,
    rootCatalogLoading: rootCatalogPage.loading,
    rootCatalogLoaded: rootCatalogPage.loaded,
    pinsReady,
    paintedConfirmed: paintedChannels.confirmed,
    visibleChannelCount: visibleChannels.length,
    rootCatalogError: rootCatalogPage.error ?? undefined,
    error: error ?? undefined,
    spacesError: spacesError ?? undefined,
    unifiedDesktop,
    orderedUnifiedCount: orderedUnifiedFlows.length,
    desktopInitialRows: DESKTOP_INITIAL_ROWS,
  });
  // After the conversations themselves: intake never delays the first list.
  const conversationsLoaded = rootCatalogPage.loaded;
  useEffect(() => {
    if (sidebarVm.isMaintainer && conversationsLoaded) void catalogPaging.load(INTAKE_QUERY);
  }, [catalogPaging, sidebarVm.isMaintainer, conversationsLoaded]);
  const intakeChannels = useMemo(
    () => (sidebarVm.isMaintainer ? intakeCatalogPage.rows.map((row) => row.channel) : []),
    [sidebarVm.isMaintainer, intakeCatalogPage.rows],
  );
  // A skeleton replaces the list only while it has never had rows to paint.
  // A refresh of rows already on screen keeps them.
  const showChannelSkeleton = useEmptySurfaceSkeleton(sidebarVm.showSkeletonActive);
  const displayedChannels = unifiedDesktop ? orderedUnifiedFlows : visibleChannels;

  useEffect(() => {
    if (!onDisplayedChannelsChange) return;
    // Virtuoso mounts overscan above the viewport. Read the actual first
    // visible row once scrolling settles, without re-rendering the sidebar.
    const publish = () => {
      let first: string | undefined;
      if (unifiedDesktop && listScrollRoot && listScrollRoot.scrollTop > 0) {
        const top = listScrollRoot.getBoundingClientRect().top;
        first = Array.from(listScrollRoot.querySelectorAll<HTMLElement>("[data-channel-row-id]"))
          .find(row => row.getBoundingClientRect().bottom > top)?.dataset.channelRowId;
      }
      onDisplayedChannelsChange(displayedChannels, first
        ? Math.max(0, displayedChannels.findIndex(row => row.id === first)) : 0);
    };
    publish();
    if (!unifiedDesktop || !listScrollRoot) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(publish, 100);
    };
    listScrollRoot.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      listScrollRoot.removeEventListener("scroll", onScroll);
    };
  }, [displayedChannels, listScrollRoot, onDisplayedChannelsChange, unifiedDesktop]);

  const unifiedVirtuosoRef = useRef<VirtuosoHandle | null>(null);
  const orderedUnifiedFlowsRef = useRef(orderedUnifiedFlows);
  orderedUnifiedFlowsRef.current = orderedUnifiedFlows;
  useEffect(() => {
    if (!unifiedDesktop) return;
    scrollToConversationRef.current = (channelId) => {
      const index = orderedUnifiedFlowsRef.current.findIndex((channel) => channel.id === channelId);
      if (index >= 0) {
        unifiedVirtuosoRef.current?.scrollIntoView({ index, behavior: "auto" });
      }
    };
    return () => {
      scrollToConversationRef.current = null;
    };
  }, [unifiedDesktop]);

  useLayoutEffect(() => {
    if (!revealSelection || view !== "messages" || !selectedChannelId) return;
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        const container = listRef.current;
        const row = container?.querySelector<HTMLElement>(`[data-channel-row-id="${escapeAttributeValue(selectedChannelId)}"]`);
        if (row) {
          if (container) {
            const listRect = container.getBoundingClientRect();
            const rowRect = row.getBoundingClientRect();
            if (rowRect.top >= listRect.top && rowRect.bottom <= listRect.bottom) {
              return;
            }
          }
          row.scrollIntoView({ block: "nearest", inline: "nearest" });
          return;
        }
        // Conversation rows are virtualized: one off screen is not in the DOM.
        scrollToConversationRef.current?.(selectedChannelId);
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
    };
  }, [revealSelection, selectedChannelId, view]);

  const openChannelContextMenu = useCallback((
    channel: ChannelSnapshot,
    event: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const isPointerEvent = "clientX" in event;
    const pos = wvm.wvmClampChannelContextMenuPoint({
      isPointerEvent,
      clientX: isPointerEvent ? event.clientX : 0,
      clientY: isPointerEvent ? event.clientY : 0,
      rectLeft: rect.left,
      rectTop: rect.top,
      rectHeight: rect.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
    setChannelContextMenu({
      channel,
      x: pos.x,
      y: pos.y,
      state: "idle",
    });
  }, []);

  const copyChannelContextMenuLink = useCallback(async () => {
    const menu = channelContextMenu;
    if (!menu) return;
    try {
      await onCopyChannelLink(menu.channel);
      setChannelContextMenu({ ...menu, state: "copied" });
      window.setTimeout(() => {
        setChannelContextMenu((current) => (
          current?.channel.id === menu.channel.id ? null : current
        ));
      }, 900);
    } catch {
      setChannelContextMenu({ ...menu, state: "failed" });
    }
  }, [channelContextMenu, onCopyChannelLink]);

  /* Rows are memoized: give them handlers that stay the same across renders
     and only their own Channel's events, so a busy Space's stream of events
     re-renders the rows it concerns instead of the whole list. */
  const selectConversationRow = useStableCallback((channel: ChannelSnapshot) => {
    const unreadCount = channelUnreadCount(channel, readCounts, readCountsBaselineReady);
    invokeChannelRowSelect(channel, {
      onSelect,
      hasUnreadMention: channelHasUnreadMention(channel, events, mentionClearedAt, unreadCount),
    });
  });
  const selectIntakeRow = useStableCallback((channel: ChannelSnapshot) => {
    invokeChannelRowSelect(channel, { onSelect, hasUnreadMention: false });
  });
  const [justPinned, setJustPinned] = useState<{ channelId: string; seq: number } | null>(null);
  const justPinnedTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (justPinnedTimerRef.current !== null) window.clearTimeout(justPinnedTimerRef.current);
  }, []);
  const togglePinnedRow = useStableCallback((channel: ChannelSnapshot) => {
    const willPin = !channelPinLookup.pinnedChannelIds.has(channel.id);
    if (justPinnedTimerRef.current !== null) {
      window.clearTimeout(justPinnedTimerRef.current);
      justPinnedTimerRef.current = null;
    }
    if (willPin) {
      setJustPinned((current) => ({ channelId: channel.id, seq: (current?.seq ?? 0) + 1 }));
      justPinnedTimerRef.current = window.setTimeout(() => {
        justPinnedTimerRef.current = null;
        setJustPinned((current) => (current?.channelId === channel.id ? null : current));
      }, 650);
    } else {
      setJustPinned((current) => (current?.channelId === channel.id ? null : current));
    }
    onTogglePinned(channel.id);
  });
  const markDoneRow = useStableCallback((channel: ChannelSnapshot) => onMarkDone(channel.id));
  const channelEventsRef = useRef<ReadonlyMap<string, readonly ObservabilityEvent[]>>(new Map());
  const channelEvents = useMemo(() => {
    const views = channelEventViews(
      events,
      [...intakeChannels, ...visibleChannels].map((channel) => channel.id),
      channelEventsRef.current,
    );
    channelEventsRef.current = views;
    return views;
  }, [events, intakeChannels, visibleChannels]);

  useEffect(() => {
    if (!channelContextMenu) return;

    const close = () => setChannelContextMenu(null);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };

    window.addEventListener("pointerdown", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [channelContextMenu]);

  const unifiedMarkAllDone = unifiedDesktop
    ? markAllDoneAction(
      { label: NEEDS_YOU_SECTION_LABEL, channels: waitingUnifiedFlows },
      onMarkDone,
      unifiedMarkAllArmed,
      setUnifiedMarkAllArmed,
    )
    : undefined;

  const renderChannelRow = (channel: ChannelSnapshot) => {
    const unreadCount = channelUnreadCount(channel, readCounts, readCountsBaselineReady);
    const hasUnreadMention = channelHasUnreadMention(
      channel, channelEvents.get(channel.id) ?? NO_EVENTS, mentionClearedAt, unreadCount,
    );
    const isActive = view === "messages" && channel.id === selectedChannelId;
    return (
      <ChannelNavItem
        key={channel.id}
        channel={channel}
        events={channelEvents.get(channel.id) ?? NO_EVENTS}
        active={isActive}
        unifiedDesktop={unifiedDesktop}
        linkedPeer={unifiedDesktop && !isActive && Boolean(linkedChannelIds?.has(channel.id))}
        unreadCount={unreadCount}
        readCount={readCounts[channel.id]}
        readCountsBaselineReady={readCountsBaselineReady}
        hasUnreadMention={hasUnreadMention}
        isPinnedRoot={channelPinLookup.pinnedChannelIds.has(channel.id)}
        justPinnedSeq={justPinned?.channelId === channel.id ? justPinned.seq : undefined}
        pinnedSectionEnd={unifiedDesktop && channel.id === lastPinnedBoundaryChannelId}
        onSelect={selectConversationRow}
        onTogglePinned={togglePinnedRow}
        onMarkDone={channelWaitsOnReader(channel) ? markDoneRow : undefined}
        onOpenContextMenu={openChannelContextMenu}
      />
    );
  };

  const flowListContent = (
    <>
      {showChannelSkeleton && (
        <ChannelListSkeleton unifiedDesktop={unifiedDesktop} rows={unifiedDesktop ? 4 : undefined} />
      )}
      {sidebarVm.showFlowError && (
        <div className="px-3 py-2" data-testid="sidebar-flow-error">
          <ErrorSlip
            density="compact"
            message={sidebarVm.flowErrorMessage ?? null}
            onRetry={sidebarVm.canRetryFlowError ? () => void catalogPaging.load(CONVERSATION_QUERY, { force: true }) : undefined}
            onDismiss={sidebarVm.canDismissFlowError ? onDismissError : undefined}
          />
        </div>
      )}
      {sidebarVm.showEmptyFlows && (
        <div className="px-[38px] py-2 text-sm text-sidebar-foreground/60">No active flows</div>
      )}
      {intakeChannels.length > 0 && (
        <div data-testid="intake-list">
          <ListSectionHeading label="Intake" count={intakeChannels.length} mark={{ icon: Inbox, tone: "attention" }} />
          {intakeChannels.map((channel) => (
            <ChannelNavItem
              key={channel.id}
              channel={channel}
              events={channelEvents.get(channel.id) ?? NO_EVENTS}
              active={view === "messages" && channel.id === selectedChannelId}
              unifiedDesktop={unifiedDesktop}
              unreadCount={channelUnreadCount(channel, readCounts, readCountsBaselineReady)}
              readCount={readCounts[channel.id]}
              readCountsBaselineReady={readCountsBaselineReady}
              hasUnreadMention={false}
              isPinnedRoot={false}
              onSelect={selectIntakeRow}
              onTogglePinned={togglePinnedRow}
              onMarkDone={channelWaitsOnReader(channel) ? markDoneRow : undefined}
              onOpenContextMenu={openChannelContextMenu}
            />
          ))}
        </div>
      )}
      {/* Unified desktop renders all loaded Flows in one continuous bounded list
          (top 3 newest Needs you → Pinned → remaining Flows by latest activity). */}
      {unifiedDesktop ? (() => {
        const listPaint = coldStartListPaintPolicy({
          liveLoaded: rootCatalogPage.loaded && pinsReady,
          liveCount: orderedUnifiedFlows.length,
          hasHeldRows: paintedChannels.confirmed,
          heldCount: orderedUnifiedFlows.length,
          cachedCount: orderedUnifiedFlows.length,
          loadingOrAuthPending: loading || rootCatalogPage.loading || !pinsReady,
          skeletonDelayElapsed: showChannelSkeleton,
          virtualScrollRootReady: Boolean(listScrollRoot),
          directRowLimit: 15,
        });
        if (listPaint.renderMode === "virtual_list" && listScrollRoot) {
          return (
            <Virtuoso
              ref={unifiedVirtuosoRef}
              customScrollParent={listScrollRoot}
              data={orderedUnifiedFlows}
              computeItemKey={(_index, channel) => channel.id}
              fixedItemHeight={UNIFIED_FLOW_ROW_HEIGHT_PX}
              initialItemCount={sidebarVm.virtuosoInitialItemCount}
              {...CONVERSATION_LIST_WINDOW}
              itemContent={(_index, channel) => renderChannelRow(channel)}
            />
          );
        }
        const directRows = listPaint.renderMode === "direct_first_screen"
          ? orderedUnifiedFlows.slice(0, DESKTOP_INITIAL_ROWS)
          : orderedUnifiedFlows;
        return directRows.map(renderChannelRow);
      })() : (
        <VirtualChannelSections
          scrollRoot={listScrollRoot}
          scrollToChannelRef={scrollToConversationRef}
          channels={displayedChannels}
          pinnedChannelIds={channelPinLookup.pinnedChannelIds}
          onMarkDone={onMarkDone}
          row={renderChannelRow}
        />
      )}
      {rootCatalogPage.nextCursor && (
        <ChannelCatalogPageSentinel
          loading={rootCatalogPage.loading}
          onVisible={() => void catalogPaging.load(CONVERSATION_QUERY, { append: true })}
        />
      )}
    </>
  );

  return (
    <>
      <SidebarSpaceHeader
        spaces={spaces}
        currentSpaceId={currentSpaceId}
        renamingSpaceId={renamingSpaceId}
        currentUserId={currentUserId}
        onSelectSpace={onSelectSpace}
        onRenameSpace={onRenameSpace}
        onManageSpaces={onManageSpaces}
      />
      {spacesError && (
        <div className="shrink-0 px-3 pb-2" data-testid="sidebar-space-error">
          <ErrorSlip
            density="compact"
            message={spacesError}
            onDismiss={onDismissSpacesError}
          />
        </div>
      )}
      {!unifiedDesktop && <ListCreate action={create} />}
      {unifiedDesktop ? (
        <UnifiedSidebarBody count={orderedUnifiedFlows.length} create={create} overviewSection={overviewSection}
          memorySection={memorySection} unifiedMarkAllDone={unifiedMarkAllDone} setListScrollRoot={setListScrollRoot}>
          {flowListContent}
        </UnifiedSidebarBody>
      ) : (
        /* The material sheet rides the scrolling content so rows and texture
            move together. */
        <div
          ref={setListScrollRoot}
          className="app-material-scroll-viewport app-sidebar-pane-body min-h-0 flex-1 overflow-y-auto text-[15px]"
        >
          <div className="app-material-scroll-content min-h-full py-2 md:pt-0">
            {flowListContent}
          </div>
        </div>
      )}
      {channelContextMenu && (() => {
        const menuVm = wvm.wvmBuildChannelContextMenuModel(
          channelTitle(channelContextMenu.channel),
          channelWaitsOnReader(channelContextMenu.channel),
          channelContextMenu.state,
        );
        return createPortal(
          <div
            className="xmatrix-app fixed z-[var(--z-popover)] bg-transparent! p-0!"
            style={{ left: channelContextMenu.x, top: channelContextMenu.y }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <PaperPopover className="w-56 p-1!" role="menu" aria-label={menuVm.ariaLabel}>
              {menuVm.showDone && (
                <button
                  type="button"
                  role="menuitem"
                  className="flex h-8 w-full items-center gap-2 rounded px-2 text-left text-sm font-semibold hover:bg-muted"
                  onClick={() => {
                    onMarkDone(channelContextMenu.channel.id);
                    setChannelContextMenu(null);
                  }}
                >
                  <CheckCheck className="size-4" />
                  <span>Done</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className={cn(
                  "flex h-8 w-full items-center gap-2 rounded px-2 text-left text-sm font-semibold hover:bg-muted",
                  menuVm.copyDestructive && "text-destructive"
                )}
                onClick={() => void copyChannelContextMenuLink()}
              >
                {menuVm.copyIcon === "check" ? <Check className="size-4" /> : <Copy className="size-4" />}
                <span>{menuVm.copyLabel}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex h-8 w-full items-center gap-2 rounded px-2 text-left text-sm font-semibold hover:bg-muted"
                onClick={() => {
                  openSupportHandoff({ channelId: channelContextMenu.channel.id,
                    channelName: menuVm.supportChannelName });
                  setChannelContextMenu(null);
                }}
              >
                <Bug className="size-4" />
                <span>Report to xMatrix…</span>
              </button>
            </PaperPopover>
          </div>,
          document.body
        );
      })()}
    </>
  );
});

/** Use identical column geometry before and after the account is known. */
function UnifiedSidebarBody({
  count, create, overviewSection, memorySection, unifiedMarkAllDone, setListScrollRoot, children,
}: {
  count: number;
  create?: CreateAction | null;
  overviewSection: ReactNode;
  memorySection: ReactNode;
  unifiedMarkAllDone?: ReturnType<typeof markAllDoneAction>;
  setListScrollRoot?: (node: HTMLDivElement | null) => void;
  children: ReactNode;
}) {
  const flowPaneBounded = count > 6;
  const createShortcut = create?.shortcut ? newShortcutLabel() : null;
  return (
    <div
      className="app-unified-sidebar-body flex min-h-0 flex-1 flex-col overflow-hidden text-[15px]"
      data-testid="unified-flow-memory-sidebar"
    >
      {overviewSection}
      <div
        className={cn(
          "app-unified-flow-pane flex min-h-0 shrink-0 flex-col",
          flowPaneBounded && "max-h-[45%] shrink",
        )}
        style={{ "--app-row-min-h": `${UNIFIED_FLOW_ROW_HEIGHT_PX}px` } as CSSProperties}
        data-testid="flow-sidebar-pane"
      >
        <div
          className="flex h-[30px] shrink-0 items-center gap-1.5 rounded-none bg-[oklch(0.48_0.115_65/0.095)] px-[18px] text-[oklch(0.37_0.10_62)]"
          data-testid="flow-section-header"
        >
          <Waves className="size-[14.5px] shrink-0 text-[var(--m-ink-attention,oklch(0.44_0.12_64))]" aria-hidden="true" />
          <span className="[font-family:var(--font-heading-family)] text-[13.2px] font-[780] tracking-[-0.01em]">Flow</span>
          {count > 0 && (
            <span className="ml-0.5 [font-family:var(--font-heading-family)] text-[11.5px] font-[640] tabular-nums opacity-72">{count}</span>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {unifiedMarkAllDone && (
              <button
                type="button"
                onClick={unifiedMarkAllDone.onClick}
                className="border-0! bg-transparent! px-0 [font-family:var(--font-heading-family)] text-[11.3px]! font-[580]! whitespace-nowrap text-[var(--m-ink-attention,oklch(0.44_0.12_64))]! [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none! hover:text-[var(--app-panel-ink,var(--foreground))]!"
              >
                {unifiedMarkAllDone.label}
              </button>
            )}
            {create && (
              <button
                type="button"
                onClick={create.onCreate}
                disabled={create.disabled}
                aria-label={create.label}
                title={wvm.wvmBuildCreateButtonTitle(create.label, createShortcut ?? undefined)}
                className={cn(
                  "app-list-create inline-flex size-7 -mr-1.5 items-center justify-center rounded-md border-0! p-0! shadow-none! backdrop-blur-none! transition-colors before:content-none! after:content-none! hover:bg-foreground/[0.06]! disabled:pointer-events-none disabled:opacity-40",
                  create.active ? "app-list-create-active bg-[var(--app-panel-paper)]!" : "bg-transparent!",
                )}
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <div
          ref={setListScrollRoot}
          className={cn(
            "app-material-scroll-viewport app-sidebar-pane-body min-h-0",
            flowPaneBounded ? "overflow-y-auto" : "overflow-visible",
          )}
        >
          <div className="app-material-scroll-content">
            {children}
          </div>
        </div>
      </div>
      {memorySection}
    </div>
  );
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

export function SidebarSpaceHeader({
  spaces,
  currentSpaceId,
  renamingSpaceId,
  currentUserId,
  onSelectSpace,
  onRenameSpace,
  onManageSpaces,
}: {
  spaces: SerializedSpace[];
  currentSpaceId: string | null;
  renamingSpaceId: string | null;
  currentUserId: string;
  onSelectSpace: (spaceId: string) => void;
  onRenameSpace: (spaceId: string, name: string) => void;
  onManageSpaces: () => void;
}) {
  const currentSpace = spaces.find((space) => space.id === currentSpaceId) || null;
  const [open, setOpen] = useState(false);
  /* Closing keeps the panel's glass until its rows have collapsed back into
     the header, so they never show bare over the list. The collapse ends on
     the grid's own transitionend; without motion there is none to wait for. */
  const [wasOpen, setWasOpen] = useState(open);
  const [closing, setClosing] = useState(false);
  if (wasOpen !== open) {
    setWasOpen(open);
    setClosing(!open && !prefersReducedMotion());
  }
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");
  const menuRef = useRef<HTMLDivElement | null>(null);
  /* Desktop only: a Space can be opened in its own window, so two Spaces can be
     worked in side by side. The gesture is the browser's own — modifier-click or
     middle-click a row — because a nested action button inside the row's own
     button element is not valid markup. */
  const openSpaceInOwnWindow = getDesktopBridge()?.openWindow;
  const switcherVm = wvm.wvmBuildSpaceSwitcherViewModel(
    spaces.map((space) => ({
      id: space.id,
      name: space.name,
      memberCount: space.members.length,
      roleLabel: spaceRoleFor(space, currentUserId),
      ownerLabel: spaceOwnerLabel(space),
      disambiguatorId: spaceDisambiguatorId(space.id),
    })),
    currentSpaceId ?? undefined,
    renamingSpaceId ?? undefined,
    Boolean(openSpaceInOwnWindow),
    typeof navigator !== "undefined" && /Mac/.test(navigator.platform),
  );
  const currentSpacePending = switcherVm.currentSpacePending;
  const renamingCurrentSpace = switcherVm.renamingCurrentSpace;

  useEffect(() => {
    if (!editingName && currentSpace) {
      setDraftName(currentSpace.name);
    }
  }, [currentSpace, editingName]);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (menuRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  function submitRename() {
    const check = wvm.wvmValidateSpaceRename(
      Boolean(currentSpace),
      currentSpace?.name ?? "",
      draftName,
      renamingCurrentSpace,
    );
    if (!check.shouldSubmit) {
      if (check.resetToCurrentName && currentSpace) {
        setEditingName(false);
        setDraftName(currentSpace.name);
      }
      return;
    }
    if (currentSpace) onRenameSpace(currentSpace.id, check.trimmedName);
    setEditingName(false);
  }

  function renderSpaceRow(space: SerializedSpace, rowVm: wvm.WvmSpaceSwitcherRowModel) {
    const openInOwnWindow = () => {
      setOpen(false);
      void openSpaceInOwnWindow?.(`${spaceAppPath(space.id, spaces)}/channels`);
    };

    /* One line per Space: who it is and how many are in it. The rest of what
       a Space is — your role, its owner — is in the tooltip; Manage has it in
       full. On the desktop a modifier-click or a middle-click opens the Space
       in its own window. */
    return (
      <button
        key={space.id}
        type="button"
        role="option"
        aria-selected={rowVm.selected}
        className="app-space-switcher-option group/space-opt flex min-h-[44px] w-full min-w-0 items-center gap-3 rounded-[14px] bg-transparent! px-[10px] py-0 text-left transition-colors duration-120 hover:bg-[var(--app-glass-fill-active)]! hover:[box-shadow:none]! hover:backdrop-blur-none! focus-visible:bg-[var(--app-glass-fill-active)]! focus-visible:[box-shadow:none]! focus-visible:backdrop-blur-none!"
        title={rowVm.tooltipTitle}
        onClick={(event: ReactMouseEvent<HTMLElement>) => {
          if (wvm.wvmPlanSpaceRowClickAction(Boolean(openSpaceInOwnWindow), event.metaKey, event.ctrlKey) === "open_window") {
            event.preventDefault();
            openInOwnWindow();
            return;
          }
          setOpen(false);
          onSelectSpace(space.id);
        }}
        onAuxClick={(event: ReactMouseEvent<HTMLElement>) => {
          if (!openSpaceInOwnWindow || event.button !== 1) return;
          event.preventDefault();
          openInOwnWindow();
        }}
      >
        <SpaceAvatar space={space} />
        <span className="app-space-switcher-option-name min-w-0 flex-1 truncate text-[14.5px] font-semibold group-aria-selected/space-opt:font-[750]">{space.name}</span>
        <span className="app-space-switcher-option-meta shrink-0 text-[12.5px] font-medium text-[var(--app-panel-ink-muted)]">{rowVm.metaLabel}</span>
        <span className="flex w-4 shrink-0 justify-end">{rowVm.selected && <Check className="size-4" />}</span>
      </button>
    );
  }

  /* The panel's actions: flat paper round buttons, each labelled under it. */
  function renderAction(label: string, icon: ReactNode, onClick: () => void, disabled = false) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className="app-space-switcher-action group/space-action flex min-w-0 flex-1 flex-col items-center gap-1 border-transparent! bg-transparent! text-[11.5px] font-semibold text-[var(--app-panel-ink-muted)]! shadow-none! backdrop-blur-none! hover:text-[var(--app-panel-ink)]! focus-visible:text-[var(--app-panel-ink)]! disabled:opacity-50"
      >
        <span className="app-space-switcher-action-disc flex size-10 items-center justify-center rounded-full bg-foreground/[0.06] text-[var(--app-panel-ink)] transition-colors group-hover/space-action:bg-foreground/[0.11] group-focus-visible/space-action:bg-foreground/[0.11]">
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </button>
    );
  }

  return (
    <div
      ref={menuRef}
      className="app-sidebar-space-header relative z-[30] shrink-0 px-3 pt-3! pb-4! md:flex md:min-h-[var(--app-band)] md:items-center md:py-0! md:pl-[10px]! [&_.app-space-avatar]:rounded-[7px]"
    >
      {editingName && currentSpace ? (
        <form
          className="app-space-switcher-edit-form flex w-full min-w-0 items-center gap-2 rounded-md px-2 text-sidebar-foreground"
          onSubmit={(event) => {
            event.preventDefault();
            submitRename();
          }}
        >
          <SpaceAvatar space={currentSpace} />
          <input
            autoFocus
            aria-label="Workspace name"
            value={draftName}
            disabled={renamingCurrentSpace}
            onChange={(event) => setDraftName(event.target.value)}
            onBlur={submitRename}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setEditingName(false);
                setDraftName(currentSpace.name);
              }
            }}
            className="h-8 min-w-0 flex-1 rounded border border-sidebar-border bg-sidebar-accent/60 px-2 text-lg font-black outline-none focus:border-primary"
          />
          <button
            type="submit"
            title="Save space name"
            disabled={renamingCurrentSpace || draftName.trim().length === 0}
            className="flex size-8 shrink-0 items-center justify-center rounded text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50"
          >
            {renamingCurrentSpace ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <Check className="size-4" />}
          </button>
        </form>
      ) : (
        /* At rest the header is the Space's name and a chevron at the row's
           end, printed on the list. Opening grows the header row itself into
           one glass panel — the composer's glass — with the Spaces and the
           panel's actions inside it, floating over the list. The anchor keeps
           the row's height in the flow; the panel floats in a plain frame
           because glass forces its own position to relative. */
        <div className="app-space-switcher-anchor relative h-[58px] md:h-[38px] md:min-w-0 md:flex-auto">
        <div className="app-space-switcher-float absolute inset-x-0 top-0 z-[30]">
        <div className={cn(
          "app-space-switcher-shell relative transition-[background-color] duration-160 ease motion-reduce:animate-none! motion-reduce:transition-none!",
          (open || closing) && "app-space-switcher-shell-open relative! isolate! overflow-hidden! rounded-[16px] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_35%,var(--app-panel-paper,oklch(0.976_0.005_85)))] [box-shadow:none] backdrop-blur-none [&>*]:relative! [&>*]:z-[1]!",
          open && "app-space-switcher-shell-opening animate-[app-space-switcher-shell-morph_360ms_cubic-bezier(0.16,1,0.3,1)]",
        )}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-busy={currentSpacePending || undefined}
            aria-label={switcherVm.triggerAriaLabel}
            className={cn(
              "app-space-switcher-trigger group/trigger relative! z-[2]! flex min-h-[58px]! md:min-h-[38px]! w-full min-w-0 items-center gap-3 md:gap-1.5! rounded-[26px]! md:rounded-[10px]! border-transparent! bg-transparent! px-3! md:px-2! py-2! md:py-1! text-left text-sidebar-foreground! [box-shadow:none]! backdrop-blur-none! transition-colors hover:bg-foreground/[0.045]!",
              !open && "md:w-auto! md:max-w-full!",
            )}
            onClick={() => setOpen((current) => !current)}
          >
            {switcherVm.showDefaultBuildingIcon && (
              <span className="app-space-switcher-icon flex size-[34px]! shrink-0 items-center justify-center rounded-[14px]! bg-transparent! shadow-none!">
                <Building className="size-5 text-sidebar-foreground/70" />
              </span>
            )}
            {currentSpacePending ? (
              <span aria-hidden className="app-space-switcher-name-pending my-[0.15em]! block! h-[20px]! w-[8.5rem]! max-w-[70%]! rounded-[6px]! border-0! bg-[color-mix(in_oklch,var(--sidebar-foreground)_16%,transparent)]! bg-none! shadow-none! filter-none! backdrop-blur-none! animate-[app-space-switcher-name-pending-pulse_1.4s_ease-in-out_infinite] motion-reduce:animate-none" />
            ) : (
              <span className="app-space-switcher-name min-w-0 truncate text-[20px]! leading-[1.05]! font-black text-sidebar-foreground! md:text-[17.5px]! md:font-[780]! md:tracking-[-0.02em]">
                {switcherVm.headerDisplayName}
              </span>
            )}
            <ChevronDown className={cn("app-space-switcher-chevron ml-0.5 size-3.5 shrink-0 text-[var(--app-panel-ink-muted)] transition-[color,transform] duration-200 ease group-hover/trigger:text-[var(--app-panel-ink)] group-focus-visible/trigger:text-[var(--app-panel-ink)]", open && "rotate-180")} />
          </button>
          <div
            className="grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none"
            style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0, pointerEvents: open ? "auto" : "none" }}
            aria-hidden={!open}
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget && event.propertyName === "grid-template-rows" && !open) setClosing(false);
            }}
          >
            <div className="app-space-switcher-body min-h-0 overflow-hidden">
              <div className={cn("app-space-switcher-menu px-[2px] motion-reduce:animate-none! motion-reduce:transition-none!", open && "animate-[app-space-switcher-rows-in_360ms_cubic-bezier(0.16,1,0.3,1)]")} role="listbox">
                {spaces.map((space, idx) => renderSpaceRow(space, switcherVm.rows[idx]!))}
                {spaces.length === 0 && (
                  <div className="app-space-switcher-empty p-[10px] text-[13px] text-[var(--app-panel-ink-muted)]">No workspaces</div>
                )}
              </div>
              <div className="app-space-switcher-actions mx-4 mt-1.5 flex gap-1 border-t border-[color-mix(in_oklch,var(--app-panel-ink)_10%,transparent)] pt-2.5 pb-3">
                {currentSpace && renderAction("Rename", <Pencil className="size-4" />, () => {
                  setOpen(false);
                  setDraftName(currentSpace.name);
                  setEditingName(true);
                }, renamingCurrentSpace)}
                {currentSpace && openSpaceInOwnWindow && renderAction("New window", <ExternalLink className="size-4" />, () => {
                  setOpen(false);
                  void openSpaceInOwnWindow(`${spaceAppPath(currentSpace.id, spaces)}/channels`);
                })}
                {renderAction("Manage", <Settings2 className="size-4" />, () => {
                  setOpen(false);
                  onManageSpaces();
                })}
              </div>
            </div>
          </div>
        </div>
        </div>
        </div>
      )}
    </div>
  );
}

export { SpaceAvatar, spaceAvatarStyle, spaceDisambiguatorId } from "./workspace-shell-chrome";
import { SpaceAvatar, spaceDisambiguatorId } from "./workspace-shell-chrome";

function invokeChannelRowSelect(
  channel: ChannelSnapshot,
  params: {
    readonly onSelect: (channelId: string, messageId?: string, options?: ChannelNavigationOptions) => void;
    readonly hasUnreadMention: boolean;
  },
): void {
  const target = resolveChannelRowJumpTarget({ channel, hasUnreadMention: params.hasUnreadMention });
  params.onSelect(
    channel.id,
    target?.messageId,
    target ? { sequence: target.sequence, includeUrlHash: target.includeUrlHash } : undefined,
  );
}

/** The conversation holds a mention, reply or broadcast its reader has not dealt with. */
export { channelWaitsOnReader };

/**
 * A conversation list's sections: the conversations waiting on the reader
 * (an unread mention, reply or broadcast addressed to them), then their pins,
 * then the rest, each in the list's own order (newest activity first) and each
 * conversation once. A section with no conversations is not shown.
 */
export function channelListSections(
  channels: readonly ChannelSnapshot[],
  pinnedChannelIds: ReadonlySet<string>,
) {
  const buckets = wvm.wvmPartitionChannelListSections(
    channels.map((channel) => ({
      id: channel.id,
      waitsOnReader: channelWaitsOnReader(channel),
      pinned: pinnedChannelIds.has(channel.id),
    })),
    NEEDS_YOU_SECTION_LABEL,
    RECENT_SECTION.label,
  );
  return buckets.map((bucket): {
    label: string; count?: number; channels: ChannelSnapshot[]; mark: ListSectionMark;
  } => ({
    label: bucket.label,
    ...(bucket.hasCount ? { count: bucket.count } : {}),
    channels: bucket.channelIndices.map((idx) => channels[idx]!),
    mark: bucket.kind === "needs_you"
      ? { icon: Bell, tone: "attention" }
      : bucket.kind === "pinned"
        ? { icon: Pin, tone: "primary" }
        : RECENT_SECTION.mark,
  }));
}

/** A conversation list as its sections: each one's heading, then its rows. */
function ChannelSectionRows({
  channels,
  pinnedChannelIds = NO_PINNED_CHANNEL_IDS,
  row,
}: {
  channels: readonly ChannelSnapshot[];
  pinnedChannelIds?: ReadonlySet<string>;
  row: (channel: ChannelSnapshot) => ReactNode;
}) {
  return channelListSections(channels, pinnedChannelIds).map((section) => (
    <Fragment key={section.label}>
      <ListSectionHeading label={section.label} count={section.count} mark={section.mark} />
      {section.channels.map(row)}
    </Fragment>
  ));
}

/**
 * The same sections as ChannelSectionRows, virtualized: each section's heading,
 * then its rows, of which only those near the viewport are mounted, scrolled
 * by the list's own material sheet (`scrollRoot`).
 *
 * Each section is its own list of rows only. react-virtuoso remembers a
 * size per position, not per item, so with headings in the same list a
 * conversation entering or leaving "Needs you" left a heading's size at a
 * row's place. Scrolling back up over it, Virtuoso corrected the difference
 * mid-flick, which on iPhone blanks the list above a line cut through a row
 * (user 2026-10-17). Rows are one height, so a section's positions all hold
 * the same size whichever conversations fill them. Keep measurement enabled
 * here because the phone can insert inline actions below a pressed row.
 */
function VirtualChannelSections({ scrollRoot, scrollToChannelRef, channels, pinnedChannelIds, row, onMarkDone }: {
  scrollRoot: HTMLElement | null;
  /** Receives a function that brings a conversation's row into view. */
  scrollToChannelRef?: MutableRefObject<((channelId: string) => void) | null>;
  channels: readonly ChannelSnapshot[];
  pinnedChannelIds: ReadonlySet<string>;
  row: (channel: ChannelSnapshot) => ReactNode;
  /** Marks one conversation done; given, "Needs you" offers to mark all of its conversations done. */
  onMarkDone?: (channelId: string) => void;
}) {
  const sections = useMemo(() => channelListSections(channels, pinnedChannelIds), [channels, pinnedChannelIds]);
  const [markAllArmed, setMarkAllArmed] = useMarkAllDoneArmed();
  const listRefs = useRef(new Map<string, VirtuosoHandle>());
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  useEffect(() => {
    if (!scrollToChannelRef) return;
    scrollToChannelRef.current = (channelId) => {
      for (const section of sectionsRef.current) {
        const index = section.channels.findIndex((channel) => channel.id === channelId);
        if (index >= 0) {
          const handle = listRefs.current.get(section.label);
          if (handle) {
            handle.scrollIntoView({ index });
          } else {
            scrollRoot?.querySelector<HTMLElement>(`[data-direct-channel-row-id="${escapeAttributeValue(channelId)}"]`)?.scrollIntoView({ block: "nearest" });
          }
          return;
        }
      }
    };
    return () => { scrollToChannelRef.current = null; };
  }, [scrollRoot, scrollToChannelRef]);
  const sectionPaint = coldStartListPaintPolicy({
    liveLoaded: true,
    liveCount: channels.length,
    hasHeldRows: false,
    heldCount: 0,
    cachedCount: 0,
    loadingOrAuthPending: false,
    skeletonDelayElapsed: false,
    virtualScrollRootReady: Boolean(scrollRoot),
    directRowLimit: 40,
  });
  if (sectionPaint.renderMode === "none") return null;
  if (sectionPaint.renderMode === "direct_first_screen") {
    const sliceCounts = wvm.wvmSliceDirectSectionCounts(sections.map((s) => s.channels.length), DESKTOP_INITIAL_ROWS);
    return sections.map((section, idx) => {
      const take = sliceCounts[idx] ?? 0;
      if (take <= 0) return null;
      const slice = section.channels.slice(0, take);
      return (
        <Fragment key={section.label}>
          <ListSectionHeading label={section.label} count={section.count} mark={section.mark}
            action={markAllDoneAction(section, onMarkDone, markAllArmed, setMarkAllArmed)} />
          <div role="list">
            {slice.map((channel) => (
              <div key={channel.id} role="listitem" data-direct-channel-row-id={channel.id}>{row(channel)}</div>
            ))}
          </div>
        </Fragment>
      );
    });
  }
  const useDirectRows = sectionPaint.renderMode === "direct_rows";
  return sections.map((section) => (
    <Fragment key={section.label}>
      <ListSectionHeading label={section.label} count={section.count} mark={section.mark}
        action={markAllDoneAction(section, onMarkDone, markAllArmed, setMarkAllArmed)} />
      {useDirectRows ? (
        <div role="list">
          {section.channels.map((channel) => (
            <div key={channel.id} role="listitem" data-direct-channel-row-id={channel.id}>{row(channel)}</div>
          ))}
        </div>
      ) : (
        <Virtuoso
          ref={(handle) => {
            if (handle) listRefs.current.set(section.label, handle);
            else listRefs.current.delete(section.label);
          }}
          customScrollParent={scrollRoot!}
          data={section.channels}
          computeItemKey={(_index, channel) => channel.id}
          {...CONVERSATION_LIST_WINDOW}
          itemContent={(_index, channel) => row(channel)}
        />
      )}
    </Fragment>
  ));
}

/** When the row last moved: the time the list ranks it by, not only its last message's. */
export function channelActivityAt(channel: ChannelSnapshot): string | undefined {
  const sentAt = channel.lastMessage?.sentAt;
  const updatedMs = channel.updatedAt ? Date.parse(channel.updatedAt) : Number.NaN;
  const sentMs = sentAt ? Date.parse(sentAt) : Number.NaN;
  return wvm.wvmChannelActivityAt({
    updatedAt: channel.updatedAt ?? undefined,
    hasUpdatedAtMs: !Number.isNaN(updatedMs),
    updatedAtMs: Number.isNaN(updatedMs) ? 0 : updatedMs,
    lastMessageSentAt: sentAt ?? undefined,
    hasLastSentAtMs: !Number.isNaN(sentMs),
    lastSentAtMs: Number.isNaN(sentMs) ? 0 : sentMs,
  });
}

/* The startup paint is the same screen the signed-in shell renders, only
   inert: same root, same material planks (.app-rail/.app-sidebar/
   .app-mobile-chat-pane carry the wood textures), same row components. With
   the account's last list on this device it shows those rows; without one,
   the list's own skeleton. It is the first frame the server sends, so the
   app never opens on an empty page, and it says what it is waiting for once
   the wait is long enough to notice (StartupStatus). */
/** Startup knows a Space is coming before it knows which: the header waits. */
const STARTUP_PENDING_SPACE = "startup-pending";

export function StartupShell({
  channels = [],
  view = "messages",
  desktopFrameClass,
  showMobileTabDock,
}: {
  /** The account's last list on this device; empty paints the skeleton. */
  channels?: ChannelSnapshot[];
  /** The destination the browser URL names, so the startup frame matches its layout. */
  view?: AppView;
  /** `xmatrix-desktop-macos` / `xmatrix-desktop-windows` under Electron. */
  desktopFrameClass?: string;
  /** False under the iOS shell, whose tab bar is native. */
  showMobileTabDock: boolean;
}) {
  // Only mount cached rows for the visible surface. The Worker has no rows.
  const isMobile = useIsMobileViewport();
  const [startupMirrorMeta, setStartupMirrorMeta] = useState<{
    overview: boolean;
    spaceId: string | null;
    pinnedChannelIds: ReadonlySet<string>;
    readCounts: Record<string, number>;
  }>({ overview: true, spaceId: null, pinnedChannelIds: NO_PINNED_CHANNEL_IDS, readCounts: {} });
  const fallbackSpaceId = channels[0]?.spaceId ?? null;
  useLayoutEffect(() => {
    const lastUserId = ProductTailCacheStore.lastCatalogUserId();
    if (!lastUserId) return;
    const spaceId = readWorkingSpaceCache(lastUserId) ?? fallbackSpaceId;
    const cachedPins = readCachedPinRecord(lastUserId, spaceId);
    const readCounts = readChannelReadCounts(lastUserId);
    setStartupMirrorMeta({
      spaceId,
      overview: overviewRowVisible.read({ userId: lastUserId, spaceId }) !== false,
      pinnedChannelIds: cachedPins?.pinnedChannelIds.length ? new Set(cachedPins.pinnedChannelIds) : NO_PINNED_CHANNEL_IDS,
      readCounts,
    });
  }, [fallbackSpaceId]);
  const scopedChannels = useMemo(() => {
    if (!startupMirrorMeta.spaceId) return channels;
    return channels.filter((channel) => channel.spaceId === startupMirrorMeta.spaceId);
  }, [channels, startupMirrorMeta.spaceId]);
  const desktopOrderedChannels = useMemo(
    () => isMobile ? NO_CHANNELS : orderUnifiedDesktopFlowChannels({
      channels: scopedChannels,
      pinnedChannelIds: startupMirrorMeta.pinnedChannelIds,
    }).orderedChannels,
    [isMobile, scopedChannels, startupMirrorMeta.pinnedChannelIds],
  );
  const mobileVisibleChannels = useMemo(
    () => !isMobile ? NO_CHANNELS : partitionChannelsForFlowList({
      channels: scopedChannels,
      pinnedChannelIds: startupMirrorMeta.pinnedChannelIds,
      selectedChannelId: null,
      readCounts: startupMirrorMeta.readCounts,
      readCountsBaselineReady: true,
      expanded: false,
      maxRecentQuiet: MOBILE_FLOW_RECENT_VISIBLE,
    }).visibleChannels,
    [isMobile, scopedChannels, startupMirrorMeta.pinnedChannelIds, startupMirrorMeta.readCounts],
  );
  const skeletonDelayElapsed = useEmptySurfaceSkeleton(scopedChannels.length === 0);
  const startupListPaint = coldStartListPaintPolicy({
    liveLoaded: false,
    liveCount: 0,
    hasHeldRows: false,
    heldCount: 0,
    cachedCount: scopedChannels.length,
    loadingOrAuthPending: true,
    skeletonDelayElapsed,
    virtualScrollRootReady: false,
    directRowLimit: 40,
  });
  if (isExtensionCompanion()) {
    return (
      <div
        className="xmatrix-app xmatrix-app-shell relative isolate m-0 flex h-dvh w-screen max-w-[100dvw] flex-col overflow-hidden bg-white text-foreground"
        style={{ "--app-panel-paper": "#ffffff", "--background": "#ffffff", "--card": "#ffffff" } as CSSProperties}
        aria-busy="true"
      >
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <StartupStatus />
        </div>
      </div>
    );
  }
  const inert = () => {};
  const desktopRows = (row: (channel: ChannelSnapshot) => ReactNode) => (
    startupListPaint.source === "cached"
      ? desktopOrderedChannels.slice(0, DESKTOP_INITIAL_ROWS).map(row)
      : startupListPaint.showSkeleton
        ? <ChannelListSkeleton unifiedDesktop rows={4} />
        : null
  );
  const mobileRows = (row: (channel: ChannelSnapshot) => ReactNode) => (
    startupListPaint.source === "cached"
      ? <ChannelSectionRows channels={mobileVisibleChannels} pinnedChannelIds={startupMirrorMeta.pinnedChannelIds} row={row} />
      : startupListPaint.showSkeleton
        ? <ChannelListSkeleton />
        : null
  );
  const startupLayout = wvm.wvmPlanStartupShellLayout({
    view,
    viewLabel: viewLabels[view],
    hidesDesktopSidebar: SPLIT_TOOL_VIEWS.includes(view),
    desktopFrameClass: desktopFrameClass ?? undefined,
  });
  const dockView = dockTabOf(view);

  return (
    <div
      className={cn(
        "xmatrix-app xmatrix-app-shell relative isolate m-0 flex h-dvh w-screen max-w-[100dvw] justify-start overflow-hidden bg-background text-foreground",
        desktopFrameClass,
        startupLayout.isToolLayout && "app-tool-layout",
      )}
      aria-busy="true"
    >
      {startupLayout.showWindowsCaptionBand && (
        <div className="app-windows-caption-band" aria-hidden="true" />
      )}
      <div className="app-ambient pointer-events-none absolute inset-0" />
      {showMobileTabDock && <MobileTabDock activeView={dockView} disabled onChangeView={inert} />}
      {/* Rail and sidebar keep the desktop silhouette so the signed-in
          shell drops in without a layout jump. */}
      <aside
        className="app-rail hidden w-16 shrink-0 flex-col items-center bg-sidebar py-3 md:flex"
        aria-hidden
      />
      {/* The same workspace panel the signed-in shell renders. */}
      <div
        className="app-workspace-panel"
        style={{ "--app-desktop-sidebar-width": `var(--app-launch-sidebar-width, ${DESKTOP_SIDEBAR_DEFAULT_WIDTH_PX}px)` } as CSSProperties}
      >
        <aside
          className={cn(
            "app-sidebar hidden w-[var(--app-desktop-sidebar-width)] flex-col bg-sidebar text-sidebar-foreground",
            !startupLayout.hidesDesktopSidebar && "md:flex",
          )}
        >
          {startupLayout.surfaceMode === "pages" ? (
            <div className="flex min-h-0 flex-1 flex-col" data-testid="page-tree">
              <div className="app-band-header flex items-center px-5 pt-3 pb-2">
                <span className="text-xs font-black uppercase tracking-wide text-muted-foreground">Memory</span>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto pb-4">
                <PageListSkeleton label="Loading memory" rows={6} />
              </div>
            </div>
          ) : (
            <>
              <div inert>
                <SidebarSpaceHeader spaces={[]} currentSpaceId={STARTUP_PENDING_SPACE} renamingSpaceId={null}
                  currentUserId="" onSelectSpace={inert} onRenameSpace={inert} onManageSpaces={inert} />
              </div>
              <div className="flex min-h-0 flex-1 flex-col" inert>
                <UnifiedSidebarBody count={desktopOrderedChannels.length}
                  overviewSection={startupMirrorMeta.overview && <StartupOverviewRow />}
                  memorySection={<MemorySectionHeader />}>
                  {desktopRows((channel) => (
                    <ChannelNavItem
                      key={channel.id}
                      channel={channel}
                      events={NO_EVENTS}
                      active={false}
                      unifiedDesktop
                      isPinnedRoot={startupMirrorMeta.pinnedChannelIds.has(channel.id)}
                      onSelect={inert}
                      onTogglePinned={inert}
                      onOpenContextMenu={inert}
                    />
                  ))}
                </UnifiedSidebarBody>
              </div>
            </>
          )}
        </aside>
        <main className="app-main relative flex min-w-0 max-w-full flex-1 flex-col overflow-hidden bg-card/80">
          <header className="app-topbar flex h-12 shrink-0 items-center gap-2 bg-background px-3 text-foreground sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,36rem)_minmax(0,1fr)]">
            <div className="relative min-w-0 flex-1 md:hidden">
              <div className="app-mobile-title min-w-0">
                <p className="truncate text-sm font-black">{startupLayout.mobileTitle}</p>
              </div>
            </div>
          </header>
          {startupLayout.surfaceMode === "messages" ? (
            <>
              <div className="app-mobile-chat-pane app-mobile-channel-list-pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:hidden">
                <div className="app-material-scroll-viewport flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
                  <div className="app-material-scroll-content min-h-full shrink-0">
                    <div className="app-mobile-chat-list pointer-events-none">
                      {mobileRows((channel) => (
                        <MobileChannelChatRow
                          key={channel.id}
                          displayChannel={channel}
                          events={NO_EVENTS}
                          active={false}
                          badgeCount={0}
                          hasMention={false}
                          onOpen={inert}
                          onOpenActions={inert}
                        />
                      ))}
                    </div>
                    <StartupStatus />
                  </div>
                </div>
              </div>
              {/* The desktop Channel shell, matching WorkspaceShellView's own header,
                  reading column skeleton and docked details drawer so nothing jumps
                  when the signed-in shell lands. */}
              <div className="app-has-details-rail hidden min-h-0 min-w-0 flex-1 overflow-hidden md:flex">
                <section className="app-message-surface relative flex min-w-0 flex-1 flex-col overflow-hidden">
                  <ChannelHeaderSkeleton />
                  <div className="app-message-timeline-frame @container/doc-surface relative flex min-h-0 flex-1 flex-col">
                    <div className="app-message-timeline min-h-0 flex-1 overflow-hidden [scrollbar-gutter:stable]">
                      <MessageTimelineSkeleton reserveDesktopTail />
                    </div>
                  </div>
                  <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center [&_.app-startup-status-slow]:pointer-events-auto">
                    <StartupStatus />
                  </div>
                </section>
                <ChannelDetailsSkeleton />
              </div>
            </>
          ) : view === "pages" ? (
            <>
              <div className="app-mobile-chat-pane app-mobile-page-list-pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:hidden">
                <div className="app-material-scroll-viewport flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-x-none overscroll-y-contain touch-pan-y">
                  <div className="app-material-scroll-content app-mobile-page-list min-h-full w-full max-w-full shrink-0 overflow-x-hidden pb-4 text-base">
                    <PageListSkeleton label="Loading pages" rows={6} includeOverview={false} />
                    <StartupStatus />
                  </div>
                </div>
              </div>
              <div className="hidden min-h-0 min-w-0 flex-1 flex-col md:flex">
                <div className="app-page-band shrink-0 px-[var(--app-doc-inset,3rem)]">
                  <header className={cn(PAGE_COLUMN_CLASS_NAME, "app-band-header flex items-center")} aria-hidden="true" />
                </div>
                <article className="app-page-article min-h-0 min-w-0 flex-1 overflow-y-auto px-[var(--app-doc-inset,3rem)] pt-4 pb-6">
                  <div className={PAGE_COLUMN_CLASS_NAME}>
                    <PageDocumentSkeleton label="Loading page" />
                    <StartupStatus />
                  </div>
                </article>
              </div>
            </>
          ) : (
            <ToolSurfaceSkeleton view={view as Exclude<AppView, "messages" | "pages">} status={<StartupStatus />} />
          )}
        </main>
      </div>
    </div>
  );
}

/* What the startup frame is waiting for, said only once the wait is long
   enough to notice, one step at a time (connecting, still trying on a slow
   network, then a reload): one tile of tinted paper on the slab, no shadow, never a
   bare link. CSS alone times it, so it works in the server's first frame
   before any script has run; the slow tile is a plain link to this page, so
   it reloads without one. */
function StartupStatus() {
  // Once scripts run, an offline device says so at once instead of counting
  // down; the app reconnects by itself when the network returns.
  const online = useSyncExternalStore(subscribeToNetwork, () => navigator.onLine, () => true);
  const startupStatusClass =
    "app-startup-status m-0 grid justify-items-center px-6 py-5 [&>*]:[grid-area:1/1] [&>*]:inline-flex [&>*]:h-8 [&>*]:items-center [&>*]:gap-[0.4rem] [&>*]:px-[0.9rem] [&>*]:text-[0.8125rem] [&>*]:leading-none [&>*]:font-semibold [&>*]:whitespace-nowrap [&>*]:text-[color-mix(in_oklch,var(--foreground)_72%,transparent)] [&>*]:no-underline [&>*]:opacity-0";
  if (!online) {
    return (
      <div className={startupStatusClass} role="status">
        <span className="app-paper-tile app-startup-status-offline opacity-100!">
          You’re offline. xMatrix will connect when the network is back.
        </span>
      </div>
    );
  }
  return (
    <div className={startupStatusClass} role="status">
      <span className="app-paper-tile app-startup-status-connecting animate-[app-startup-status-in_300ms_ease-out_2s_both,app-startup-status-out_200ms_ease-in_6s_forwards] motion-reduce:[animation-duration:1ms,1ms]">Connecting to xMatrix…</span>
      <span className="app-paper-tile app-startup-status-trying animate-[app-startup-status-in_300ms_ease-out_6.2s_both,app-startup-status-out_200ms_ease-in_15s_forwards] motion-reduce:[animation-duration:1ms,1ms]">The network is slow. Still trying to connect…</span>
      <a href="" className="app-paper-tile app-startup-status-slow text-foreground! animate-[app-startup-status-in_300ms_ease-out_15.2s_both] hover:bg-[color-mix(in_oklch,var(--foreground)_7%,var(--app-panel-paper,oklch(0.976_0.005_85)))] motion-reduce:[animation-duration:1ms]">
        <RotateCw className="size-3.5" aria-hidden="true" />
        Still not connected · Reload
      </a>
    </div>
  );
}

/** The second line of a conversation row, shared by the phone list and the desktop list. */
function ChannelRowSecondLine({
  channel,
  events,
  humanMembers,
  avatarItems,
  hasMention,
  badgeCount,
  badgeTitle,
  trailing,
}: {
  channel: LiveChannel;
  events: readonly ObservabilityEvent[];
  humanMembers: string[];
  avatarItems: ChannelAgentAvatarItem[];
  hasMention: boolean;
  badgeCount: number;
  badgeTitle: string;
  trailing?: ReactNode;
}) {
  const secondLineVm = wvm.wvmBuildChannelSecondLineModel(
    channel.attention?.unreadAttentionCount ?? 0,
    hasMention,
    badgeCount,
    humanMembers.length,
    avatarItems.length,
  );
  return (
    <span className={CHANNEL_ROW_PREVIEW_LINE_CLASS_NAME}>
      <span className={CHANNEL_ROW_PREVIEW_CLASS_NAME}>
        <ChannelRowPreview channel={rowPreviewChannel(channel)} />
      </span>
      {secondLineVm.showPresenceAvatars && (
        <ChannelPresenceAvatars
          channel={channel}
          events={events}
          humanMembers={humanMembers}
          avatarItems={avatarItems}
          maxVisible={3}
        />
      )}
      {hasMention && <MentionMark />}
      {secondLineVm.showBadge && <CountPill count={secondLineVm.effectiveBadgeCount} title={badgeTitle} className="shrink-0" />}
      {trailing}
    </span>
  );
}

export const MobileChannelChatRow = memo(function MobileChannelChatRow({
  displayChannel: catalogChannel,
  events,
  active,
  pinned = false,
  badgeCount: listedBadgeCount,
  readCount,
  readCountsBaselineReady,
  hasMention,
  onOpen,
  onOpenActions,
}: {
  displayChannel: ChannelSnapshot;
  /** This Channel's events only (`channelEventViews`), so other Channels' events do not re-render the row. */
  events: readonly ObservabilityEvent[];
  active: boolean;
  pinned?: boolean;
  badgeCount: number;
  /** See `ChannelNavItemProps`: the row counts a message that has reached only it so far. */
  readCount?: number;
  readCountsBaselineReady?: boolean;
  hasMention: boolean;
  /* The row passes its own Channel, so one stable handler serves every row. */
  onOpen: (channel: ChannelSnapshot) => void;
  onOpenActions: (channel: ChannelSnapshot) => void;
}) {
  const paneActive = useAnimationActivity();
  const displayChannel = useChannelAsTimelineShows(useRealtimeChannel(catalogChannel, catalogChannel.id, undefined, paneActive)!);
  const badgeCount = wvm.wvmResolveMobileRowBadgeCount(
    displayChannel === catalogChannel,
    readCountsBaselineReady !== undefined,
    listedBadgeCount,
    displayChannel === catalogChannel || readCountsBaselineReady === undefined
      ? listedBadgeCount
      : rowUnreadCount(displayChannel, catalogChannel, listedBadgeCount, readCount, readCountsBaselineReady),
    displayChannel.attention?.unreadAttentionCount || 0,
  );
  const mobileRowVm = wvm.wvmBuildMobileRowModel(channelTitle(displayChannel), hasMention);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressPointerRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const selectionSuppressionCleanupRef = useRef<(() => void) | null>(null);
  const suppressNativeSelectionRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const timeLabel = mobileChatTimeLabel(channelActivityAt(displayChannel));
  const focusedHumanMembers = channelFocusedHumanMembers(displayChannel);
  const agentAvatarItems = channelOnlineAgentAvatarItems(displayChannel);
  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressPointerRef.current = null;
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  // Only a press on this row suppresses a selection, and only the selection it
  // started is cleared: the rows mount and unmount under an open conversation
  // as the list re-sorts, and clearing the page's selection took the
  // composer's caret (clear-selection-within.ts).
  const stopNativeSelectionSuppression = useCallback((row: HTMLElement | null) => {
    if (!suppressNativeSelectionRef.current && !selectionSuppressionCleanupRef.current) return;
    selectionSuppressionCleanupRef.current?.();
    selectionSuppressionCleanupRef.current = null;
    suppressNativeSelectionRef.current = false;
    clearSelectionWithin(row);
  }, []);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const preventNativeSelection = (event: Event) => {
      event.preventDefault();
      clearSelectionWithin(row);
    };
    row.addEventListener("selectstart", preventNativeSelection, true);
    return () => {
      row.removeEventListener("selectstart", preventNativeSelection, true);
      stopNativeSelectionSuppression(row);
    };
  }, [stopNativeSelectionSuppression]);

  /* A tap opens the channel from pointerup, not from click: these rows sit in a
     list that re-sorts on live updates, and a row that moves between press and
     release loses its click (the same "click twice" failure usePointerFirstSelect
     documents for the desktop sidebar, which deliberately excludes touch). The
     listener is on window so a release that lands on whatever row slid under the
     finger still resolves to the row that was pressed. */
  const openFromPointerUp = (event: PointerEvent) => {
    const pointer = longPressPointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    clearLongPress();
    if (wvm.wvmMobilePointerExceededTolerance(
      event.clientX - pointer.x,
      event.clientY - pointer.y,
      MOBILE_CHANNEL_ACTION_MOVE_TOLERANCE_PX,
    )) {
      return;
    }
    if ((event.target as HTMLElement | null)?.closest?.("[data-mobile-channel-action='true']")) return;
    if (suppressNextClickRef.current) return;
    // The click that follows this release must not open the channel twice.
    suppressNextClickRef.current = true;
    onOpen(displayChannel);
  };

  const startLongPress = (event: ReactPointerEvent<HTMLElement>) => {
    if (!wvm.wvmShouldStartLongPress(event.isPrimary, event.pointerType, event.button)) return;
    clearLongPress();
    stopNativeSelectionSuppression(rowRef.current);
    // Suppression is per gesture: a stale flag would eat the next real tap.
    suppressNextClickRef.current = false;
    suppressNativeSelectionRef.current = true;
    clearSelectionWithin(rowRef.current);
    const clearSelectionWhilePressed = () => {
      if (!suppressNativeSelectionRef.current) return;
      clearSelectionWithin(rowRef.current);
    };
    const finishPointerGesture = (pointerEvent: PointerEvent) => {
      if (pointerEvent.type === "pointerup") openFromPointerUp(pointerEvent);
      else clearLongPress();
      stopNativeSelectionSuppression(rowRef.current);
    };
    document.addEventListener("selectionchange", clearSelectionWhilePressed);
    window.addEventListener("pointerup", finishPointerGesture, true);
    window.addEventListener("pointercancel", finishPointerGesture, true);
    selectionSuppressionCleanupRef.current = () => {
      document.removeEventListener("selectionchange", clearSelectionWhilePressed);
      window.removeEventListener("pointerup", finishPointerGesture, true);
      window.removeEventListener("pointercancel", finishPointerGesture, true);
    };
    longPressPointerRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    longPressTimerRef.current = window.setTimeout(() => {
      if (!longPressPointerRef.current) return;
      suppressNextClickRef.current = true;
      clearSelectionWithin(rowRef.current);
      onOpenActions(displayChannel);
      clearLongPress();
    }, MOBILE_CHANNEL_ACTION_LONG_PRESS_MS);
  };

  const openActions = () => {
    clearSelectionWithin(rowRef.current);
    onOpenActions(displayChannel);
  };

  return (
    <div
      ref={rowRef}
      role="button"
      tabIndex={0}
      className={cn(
        "app-mobile-chat-row flex w-full text-left", CHANNEL_CHAT_ROW_CLASS_NAME,
        active && "app-mobile-chat-row-active app-channel-row-active"
      )}
      style={{ paddingLeft: `${channelRowIndentPx(0)}px` }}
      data-mobile-channel-row-id={displayChannel.id}
      data-pinned={pinned ? "true" : undefined}
      data-unread-mention={hasMention ? "true" : undefined}
      aria-label={mobileRowVm.ariaLabel}
      onClick={(event) => {
        if (suppressNextClickRef.current) {
          suppressNextClickRef.current = false;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        onOpen(displayChannel);
      }}
      onKeyDown={(event) => {
        const action = wvm.wvmClassifyMobileRowKeydown(
          event.key,
          event.shiftKey,
          Boolean((event.target as HTMLElement).closest("[data-mobile-channel-action='true']")),
        );
        if (action === "open_actions") {
          event.preventDefault();
          openActions();
        } else if (action === "open") {
          event.preventDefault();
          onOpen(displayChannel);
        }
      }}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest("[data-mobile-channel-action='true']")) return;
        startLongPress(event);
      }}
      onPointerMove={(event) => {
        const pointer = longPressPointerRef.current;
        if (!pointer || pointer.pointerId !== event.pointerId) return;
        if (wvm.wvmMobilePointerExceededTolerance(
          event.clientX - pointer.x,
          event.clientY - pointer.y,
          MOBILE_CHANNEL_ACTION_MOVE_TOLERANCE_PX,
        )) {
          stopNativeSelectionSuppression(rowRef.current);
          clearLongPress();
        }
      }}
      onPointerUp={() => {
        stopNativeSelectionSuppression(rowRef.current);
        clearLongPress();
      }}
      onPointerCancel={() => {
        stopNativeSelectionSuppression(rowRef.current);
        clearLongPress();
      }}
      onDragStart={(event) => event.preventDefault()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        openActions();
      }}
    >
      {/* The desktop's conversation row: the name and when on the first
          line, who said what, who is here and what is unread on the second. */}
      <span className={CHANNEL_ROW_TITLE_LINE_CLASS_NAME}>
        <span className={CHANNEL_ROW_TITLE_CLASS_NAME}>
          {pinned ? (
            <SidebarPinGlyph className="mr-1.5 size-[13px] shrink-0 self-center text-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_74%,transparent)]" />
          ) : (
            <span className={CHANNEL_ROW_HASH_CLASS_NAME} aria-hidden="true">#</span>
          )}
          <span className={cn("app-mobile-chat-title", CHANNEL_ROW_NAME_CLASS_NAME)}>
            {channelTitle(displayChannel)}
          </span>
        </span>
        <span className={CHANNEL_ROW_TIME_CLASS_NAME}>{timeLabel}</span>
      </span>
      <ChannelRowSecondLine
        channel={displayChannel}
        events={events}
        humanMembers={focusedHumanMembers}
        avatarItems={agentAvatarItems}
        hasMention={hasMention}
        badgeCount={badgeCount}
        badgeTitle={mobileRowVm.badgeTitle}
      />
    </div>
  );
});

/* A long press on a channel row opens its actions as a row of options right
   under it (a tap on the row still opens the channel). Any touch elsewhere,
   Escape, or system Back closes them. */
export function MobileChannelInlineActions({
  channel,
  pinned,
  onClose,
  onTogglePinned,
  onMarkDone,
  onCopyChannelLink,
}: {
  channel: ChannelSnapshot;
  pinned: boolean;
  onClose: () => void;
  onTogglePinned: () => void;
  onMarkDone?: () => void;
  onCopyChannelLink: () => Promise<void>;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  useSystemBackDismiss(true, onClose);

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!(event.target instanceof Node && ref.current?.contains(event.target))) onClose();
    };
    return listenForOverlayDismissal(closeOnOutsidePointer, onClose);
  }, [onClose]);

  const copyLink = async () => {
    try {
      await onCopyChannelLink();
      setCopyState("copied");
      window.setTimeout(onClose, 650);
    } catch {
      setCopyState("failed");
    }
  };

  const inlineActionsVm = wvm.wvmBuildMobileInlineActionsModel(
    channelTitle(channel),
    pinned,
    Boolean(onMarkDone),
    copyState,
  );
  return (
    <div ref={ref}>
      <MobileInlineActions
        label={inlineActionsVm.ariaLabel}
        className="app-mobile-channel-inline-actions max-md:mx-[var(--mobile-horizontal-padding,0.75rem)] max-md:mt-1 max-md:mb-2"
        actions={inlineActionsVm.items.map((item) => ({
          key: item.key,
          icon: item.icon === "check_check"
            ? CheckCheck
            : item.icon === "pin_off"
              ? PinOff
              : item.icon === "pin"
                ? Pin
                : item.icon === "check"
                  ? Check
                  : Copy,
          label: item.label,
          ...(item.destructive ? { destructive: true } : {}),
          onSelect: item.key === "done"
            ? onMarkDone!
            : item.key === "pin"
              ? onTogglePinned
              : () => void copyLink(),
        }))}
      />
    </div>
  );
}

export function MobileChannelChatList({
  currentSpaceId,
  catalogPaging,
  fallbackChannels = NO_CHANNELS,
  pinState,
  selectedChannelId,
  pendingChannelId = null,
  readCounts: countsStore,
  mentionClearedAt,
  readCountsBaselineReady,
  events,
  canCreateChannel,
  overviewSection = null,
  onTogglePinned,
  onMarkDone,
  onCopyChannelLink,
  onSelect,
}: {
  currentSpaceId: string | null;
  catalogPaging: SpaceChannelCatalog;
  /** Durable catalog rows, painted until this Space's live answer arrives. */
  fallbackChannels?: readonly ChannelSnapshot[];
  pinState: ChannelPinState;
  selectedChannelId: string | null;
  /** Tapped while the list was still the cold-start catalog; opens once the
      authenticated channel lands, and stays highlighted until it does. */
  pendingChannelId?: string | null;
  readCounts: ChannelReadCounts;
  mentionClearedAt: Record<string, number>;
  readCountsBaselineReady: boolean;
  events: ObservabilityEvent[];
  /** False until the signed-in person and their Space have loaded. */
  canCreateChannel: boolean;
  /** Space-level Overview digest rendered at the top of the mobile Flow list. */
  overviewSection?: ReactNode;
  onTogglePinned: (channelId: string) => void;
  /** The reader is done with what waits on them in this conversation. */
  onMarkDone: (channelId: string) => void;
  onCopyChannelLink: (channel: ChannelSnapshot) => Promise<void>;
  onSelect: (channelId: string, messageId?: string, options?: ChannelNavigationOptions) => void;
}) {
  const readCounts = useChannelReadCounts(countsStore);
  const [actionChannelId, setActionChannelId] = useState<string | null>(null);
  const [earlierFlowsOpen, setEarlierFlowsOpen] = useState(false);
  useEffect(() => {
    setEarlierFlowsOpen(false);
  }, [currentSpaceId]);
  const page = useCatalogPage(catalogPaging, CONVERSATION_QUERY);
  useEffect(() => {
    void catalogPaging.load(CONVERSATION_QUERY);
  }, [catalogPaging]);
  const liveConversations = useMemo(
    () => rankCatalogChannels(page.rows.map((row) => row.channel)
      .filter((channel) => !currentSpaceId || channel.spaceId === currentSpaceId), pinState.pinnedChannelIds),
    [currentSpaceId, page.rows, pinState.pinnedChannelIds]
  );
  const pinsReady = pinState.ready !== false;
  const paintedConversations = usePaintedChannelRows(
    currentSpaceId, page.loaded && pinsReady, liveConversations, fallbackChannels,
  );
  const conversations = paintedConversations.rows;
  const showChannelSkeleton = useEmptySurfaceSkeleton(
    wvm.wvmShouldShowMobileChannelSkeleton(paintedConversations.confirmed, conversations.length, page.loading, pinsReady),
  );
  const closeChannelActions = useCallback(() => setActionChannelId(null), []);
  const openConversation = useStableCallback((channel: ChannelSnapshot) => {
    const unreadCount = channelUnreadCount(channel, readCounts, readCountsBaselineReady);
    invokeChannelRowSelect(channel, {
      onSelect,
      hasUnreadMention: channelHasUnreadMention(channel, events, mentionClearedAt, unreadCount),
    });
  });
  const openConversationActions = useCallback((channel: ChannelSnapshot) => setActionChannelId(channel.id), []);
  const channelEventsRef = useRef<ReadonlyMap<string, readonly ObservabilityEvent[]>>(new Map());
  const channelEvents = useMemo(() => {
    const views = channelEventViews(events, conversations.map((channel) => channel.id), channelEventsRef.current);
    channelEventsRef.current = views;
    return views;
  }, [conversations, events]);

  const [listScrollRoot, setListScrollRoot] = useState<HTMLDivElement | null>(null);
  const pinnedChannelIds = useMemo(() => new Set(pinState.pinnedChannelIds), [pinState]);
  const mobileFlowPartition = useMemo(
    () => partitionChannelsForFlowList({
      channels: conversations,
      pinnedChannelIds,
      selectedChannelId: selectedChannelId ?? pendingChannelId ?? null,
      readCounts,
      readCountsBaselineReady,
      expanded: earlierFlowsOpen,
      maxRecentQuiet: MOBILE_FLOW_RECENT_VISIBLE,
    }),
    [
      conversations,
      earlierFlowsOpen,
      pendingChannelId,
      pinnedChannelIds,
      readCounts,
      readCountsBaselineReady,
      selectedChannelId,
    ],
  );
  const displayedConversations = mobileFlowPartition.visibleChannels;
  const mobileListVm = wvm.wvmDeriveMobileChannelListState({
    paintedConfirmed: paintedConversations.confirmed,
    conversationCount: conversations.length,
    pageLoading: page.loading,
    pinsReady,
    hasPageError: Boolean(page.error),
    showChannelSkeleton,
    foldedCount: mobileFlowPartition.foldedCount,
    earlierFlowsOpen,
    mobileRecentVisibleLimit: MOBILE_FLOW_RECENT_VISIBLE,
  });

  return (
    <>
      <div ref={setListScrollRoot} className="app-material-scroll-viewport flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="app-material-scroll-content min-h-full shrink-0">
          <div className="app-mobile-chat-list">
            {showChannelSkeleton && (
              <ChannelListSkeleton />
            )}
            {mobileListVm.showOverview && overviewSection}
            {page.error && (
              <div className="px-[var(--mobile-content-inset,1.25rem)] pt-6 pb-2" data-testid="mobile-flow-error">
                <ErrorSlip
                  message={page.error}
                  onRetry={() => void catalogPaging.load(CONVERSATION_QUERY, { force: true })}
                />
              </div>
            )}
            {mobileListVm.showEmpty && (
              <div className="app-mobile-list-empty app-mobile-channel-empty px-3 py-6 text-center text-[13px] max-md:text-muted-foreground max-md:text-[0.6875rem]! max-md:leading-[1.2]! max-md:py-10! max-md:[&_p]:m-0 max-md:[&_p]:text-foreground max-md:[&_p]:text-[0.9375rem] max-md:[&_p]:font-[850] max-md:[&_p]:leading-[1.25] max-md:[&_span]:mt-0.5 max-md:[&_span]:block max-md:[&_span]:text-[0.8125rem] max-md:[&_span]:leading-[1.35]">
                {/* The + beside the dock starts one; the empty list only says so. */}
                <p>No flows yet</p>
                {canCreateChannel && <span>Tap + to start one.</span>}
              </div>
            )}
            {/* The list meets the plank with its first section's name, never a
                bare row; only the rows near the viewport are mounted. */}
            <VirtualChannelSections
              scrollRoot={listScrollRoot}
              channels={displayedConversations}
              pinnedChannelIds={pinnedChannelIds}
              onMarkDone={onMarkDone}
              row={(channel) => {
                const unreadCount = channelUnreadCount(channel, readCounts, readCountsBaselineReady);
                const hasMention = channelHasUnreadMention(
                  channel, channelEvents.get(channel.id) ?? NO_EVENTS, mentionClearedAt, unreadCount,
                );
                return (
                  <div className="app-mobile-channel-flat-node">
                    <MobileChannelChatRow
                      displayChannel={channel}
                      events={channelEvents.get(channel.id) ?? NO_EVENTS}
                      active={channel.id === selectedChannelId
                        || channel.id === actionChannelId
                        || channel.id === pendingChannelId}
                      pinned={pinnedChannelIds.has(channel.id)}
                      badgeCount={Math.max(unreadCount, channel.attention?.unreadAttentionCount || 0)}
                      readCount={readCounts[channel.id]}
                      readCountsBaselineReady={readCountsBaselineReady}
                      hasMention={hasMention}
                      onOpen={openConversation}
                      onOpenActions={openConversationActions}
                    />
                    {channel.id === actionChannelId && (
                      <MobileChannelInlineActions
                        channel={channel}
                        pinned={pinState.pinnedChannelIds.includes(channel.id)}
                        onClose={closeChannelActions}
                        onTogglePinned={() => {
                          onTogglePinned(channel.id);
                          setActionChannelId(null);
                        }}
                        onMarkDone={channelWaitsOnReader(channel) ? () => {
                          onMarkDone(channel.id);
                          setActionChannelId(null);
                        } : undefined}
                        onCopyChannelLink={() => onCopyChannelLink(channel)}
                      />
                    )}
                  </div>
                );
              }}
            />
            {mobileListVm.showEarlierToggle && (
              <div className="px-[var(--mobile-horizontal-padding,0.75rem)] pt-1 pb-2">
                <button
                  type="button"
                  data-testid="mobile-flow-earlier-toggle"
                  onClick={() => setEarlierFlowsOpen(true)}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors active:bg-foreground/[0.06]"
                >
                  <span>{mobileListVm.earlierToggleLabel}</span>
                  <ChevronDown className="size-4 opacity-70" aria-hidden="true" />
                </button>
              </div>
            )}
            {mobileListVm.showEarlierCollapse && (
              <div className="px-[var(--mobile-horizontal-padding,0.75rem)] pt-1 pb-2">
                <button
                  type="button"
                  data-testid="mobile-flow-earlier-collapse"
                  onClick={() => setEarlierFlowsOpen(false)}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors active:bg-foreground/[0.06]"
                >
                  <span>Hide earlier flows</span>
                </button>
              </div>
            )}
            {page.nextCursor && (
              <ChannelCatalogPageSentinel
                loading={page.loading}
                onVisible={() => void catalogPaging.load(CONVERSATION_QUERY, { append: true })}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function ChannelCatalogPageSentinel({
  loading,
  onVisible,
}: {
  loading: boolean;
  onVisible: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onVisibleRef = useRef(onVisible);
  onVisibleRef.current = onVisible;
  // A page-1 refresh also sets loading. A channel-shaped skeleton here reads
  // as a new conversation flickering in. Wait, then a single quiet line.
  const showSkeleton = useEmptySurfaceSkeleton(loading);
  useEffect(() => {
    const element = ref.current;
    if (!element || loading || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onVisibleRef.current();
    }, { rootMargin: "160px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [loading]);
  return (
    <div ref={ref}>
      {showSkeleton ? (
        <div className="flex h-9 items-center px-5" role="status" aria-label="Loading more channels">
          <span className="app-content-skeleton-line" data-width="medium" aria-hidden="true" />
        </div>
      ) : (
        <div className="flex h-9 items-center justify-center text-xs text-sidebar-foreground/45">More</div>
      )}
    </div>
  );
}

/** Minimalist paper-ink geometric horizontal pushpin (sharp cap, tapered neck, long right-pointing needle). */
function SidebarPinGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M1.4 4.8h1.45v.95l4.15-.5 1.3-1.7h1.3v3.8h4.95l1.05.65-1.05.65H9.6v3.8H8.3l-1.3-1.7-4.15-.5v.95H1.4V4.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

/* ChannelNavItemProps owned by message-model */

export const ChannelNavItem = memo(function ChannelNavItem({
  channel: catalogChannel,
  events,
  active,
  unifiedDesktop = false,
  linkedPeer = false,
  unreadCount: listedUnreadCount = 0,
  readCount,
  readCountsBaselineReady,
  hasUnreadMention = false,
  isPinnedRoot,
  justPinnedSeq,
  pinnedSectionEnd = false,
  onSelect,
  onTogglePinned,
  onMarkDone,
  onOpenContextMenu,
}: ChannelNavItemProps) {
  const paneActive = useAnimationActivity();
  const channel = useChannelAsTimelineShows(useRealtimeChannel(catalogChannel, catalogChannel.id, undefined, paneActive)!);
  const unreadCount = rowUnreadCount(channel, catalogChannel, listedUnreadCount, readCount, readCountsBaselineReady);
  const { onRowPointerDown, onRowClick } = usePointerFirstSelect(() => onSelect(channel));
  const focusedHumanMembers = channelFocusedHumanMembers(channel);
  const agentAvatarItems = channelOnlineAgentAvatarItems(channel);
  const waitsOnReader = channelWaitsOnReader(channel);
  const agentWorking = channelHasActiveWorkingAgent(channel);
  const title = channelTitle(channel);
  const navVm = wvm.wvmBuildChannelNavItemModel({
    channelTitle: title,
    active,
    unifiedDesktop,
    linkedPeer,
    hasUnreadMention,
    isPinnedRoot,
    pinnedSectionEnd,
    waitsOnReader,
    agentWorking,
  });

  return (
    <div
      data-channel-row-id={channel.id}
      data-pinned={isPinnedRoot ? "true" : undefined}
      data-just-pinned={justPinnedSeq !== undefined ? "true" : undefined}
      data-pinned-boundary={navVm.pinnedBoundaryAttr ? "true" : undefined}
      data-unread-mention={hasUnreadMention ? "true" : undefined}
      data-linked-peer={navVm.linkedPeerAttr ? "true" : undefined}
      data-waiting={navVm.waitingAttr ? "true" : undefined}
      className={cn(
        SIDEBAR_CHANNEL_HIGHLIGHT_ROW_CLASS_NAME,
        CHANNEL_CHAT_ROW_CLASS_NAME,
        unifiedDesktop && UNIFIED_FLOW_ROW_CLASS_NAME,
        unifiedDesktop && active && "[--app-row-title-weight:670]",
        !unifiedDesktop && navVm.showPinnedBg && "bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_7%,transparent)]",
        justPinnedSeq !== undefined && !active && "motion-safe:animate-[app-channel-pin-row-settle_560ms_ease-out]",
        active && "app-channel-row-active text-sidebar-accent-foreground",
      )}
      style={unifiedDesktop ? undefined : { paddingLeft: `${channelRowIndentPx(0)}px` }}
      onClick={onRowClick}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest("[data-channel-row-action='true']")) return;
        onRowPointerDown(event);
      }}
      onContextMenu={(event) => onOpenContextMenu(channel, event)}
    >
      {/* A chat row: who said what last reads under the title, the way a
          conversation list does, so the list answers "where is something
          happening" without opening each channel. */}
      <span className={cn(CHANNEL_ROW_TITLE_LINE_CLASS_NAME, unifiedDesktop && "relative")}>
        {navVm.showWaitingDot && (
          <span
            className="pointer-events-none absolute top-1/2 -left-[15.5px] size-[5.5px] -translate-y-1/2 rounded-full bg-[oklch(0.53_0.135_65)] shadow-[0_0_0_2.5px_oklch(0.54_0.13_66/0.14)]"
            aria-hidden="true"
          />
        )}
        {navVm.showPinnedMark && (
          <span
            data-channel-pin-mark="true"
            data-just-pinned={justPinnedSeq !== undefined ? "true" : undefined}
            className="pointer-events-none absolute top-1/2 -left-[23px] inline-flex size-[15px] -translate-y-1/2 items-center justify-center text-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_76%,transparent)]"
            aria-hidden="true"
          >
            <SidebarPinGlyph
              key={justPinnedSeq ?? 0}
              className={cn(
                "size-[15px]",
                justPinnedSeq !== undefined && "motion-safe:animate-[app-channel-pin-in_380ms_cubic-bezier(0.22,1.28,0.36,1)_both]",
              )}
            />
          </span>
        )}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onRowClick();
          }}
          className={cn(CHANNEL_ROW_TITLE_CLASS_NAME, "text-left")}
        >
          {navVm.showHash && <span className={CHANNEL_ROW_HASH_CLASS_NAME} aria-hidden="true">#</span>}
          <span className={cn(CHANNEL_ROW_NAME_CLASS_NAME, navVm.linkedPeerAttr && "font-[610]! text-[oklch(0.37_0.10_62)]!")}>{title}</span>
        </button>
        {navVm.showLinkedArrow && (
          <ArrowUpRight className="size-3 shrink-0 self-center text-[var(--m-ink-attention,oklch(0.44_0.12_64))]" aria-label="Linked to open memory" />
        )}
        {unifiedDesktop ? (
          <span
            className={cn(
              "shrink-0 self-center [font-family:var(--font-heading-family)] text-[11.3px]! leading-[16px]! font-[560]! whitespace-nowrap tabular-nums text-[var(--app-panel-ink-faint,var(--muted-foreground))]!",
              navVm.showNeedsYouText && "font-[660]! text-[var(--m-ink-attention,oklch(0.44_0.12_64))]!",
            )}
          >
            {navVm.showNeedsYouText ? (
              "Needs you"
            ) : (
              <>
                {navVm.showAgentWorkingDot && (
                  <span
                    className="mr-1 inline-block size-[5px] rounded-full bg-[var(--app-panel-ink-muted,var(--muted-foreground))] align-middle opacity-72"
                    aria-hidden="true"
                  />
                )}
                {mobileChatTimeLabel(channelActivityAt(channel))}
              </>
            )}
          </span>
        ) : (
          <span className={CHANNEL_ROW_TIME_CLASS_NAME}>{mobileChatTimeLabel(channelActivityAt(channel))}</span>
        )}
      </span>
      <ChannelRowSecondLine
        channel={channel}
        events={events}
        humanMembers={focusedHumanMembers}
        avatarItems={agentAvatarItems}
        hasMention={hasUnreadMention}
        badgeCount={unreadCount}
        badgeTitle={navVm.badgeTitle}
        trailing={
          <span
            data-channel-row-trailing-actions="true"
            className={cn(
              "flex shrink-0 items-center gap-1 transition-opacity duration-150",
              unifiedDesktop && "[@media(hover:hover)_and_(pointer:fine)]:pointer-events-none [@media(hover:hover)_and_(pointer:fine)]:-ml-1.5 [@media(hover:hover)_and_(pointer:fine)]:w-0 [@media(hover:hover)_and_(pointer:fine)]:overflow-hidden [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/channel-row:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/channel-row:ml-0 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/channel-row:w-auto [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/channel-row:overflow-visible [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/channel-row:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover/channel-row:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-hover/channel-row:ml-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover/channel-row:w-auto [@media(hover:hover)_and_(pointer:fine)]:group-hover/channel-row:overflow-visible [@media(hover:hover)_and_(pointer:fine)]:group-hover/channel-row:opacity-100",
            )}
          >
            {onMarkDone && (
              <button
                type="button"
                data-channel-row-action="true"
                aria-label={navVm.doneAriaLabel}
                title="Done"
                onClick={(event) => {
                  event.stopPropagation();
                  onMarkDone(channel);
                }}
                className={cn(
                  "relative z-0 flex size-5 shrink-0 items-center justify-center rounded text-sidebar-foreground/55 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  !unifiedDesktop && "[@media(hover:hover)_and_(pointer:fine)]:pointer-events-none [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/channel-row:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/channel-row:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover/channel-row:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-hover/channel-row:opacity-100",
                )}
              >
                <CheckCheck className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              data-channel-row-action="true"
              data-pin-state={isPinnedRoot ? "pinned" : "unpinned"}
              aria-label={navVm.pinActionLabel}
              title={navVm.pinActionLabel}
              onClick={(event) => {
                event.stopPropagation();
                onTogglePinned(channel);
              }}
              className={cn(
                "group/pin-toggle relative z-0 inline-flex size-5 shrink-0 items-center justify-center border-0! bg-transparent! p-0 shadow-none! transition-opacity duration-150",
                isPinnedRoot
                  ? "rounded-full text-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_80%,transparent)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_35%,transparent)]"
                  : "rounded text-sidebar-foreground/55",
                !unifiedDesktop && !isPinnedRoot && "[@media(hover:hover)_and_(pointer:fine)]:pointer-events-none [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/channel-row:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/channel-row:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover/channel-row:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-hover/channel-row:opacity-100",
              )}
            >
              {isPinnedRoot ? (
                <span className="relative inline-flex size-5 items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_9%,transparent)] transition-colors group-focus-visible/pin-toggle:bg-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_16%,transparent)] group-hover/pin-toggle:bg-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_16%,transparent)]">
                  {unifiedDesktop ? (
                    <PinOff className="size-3" aria-hidden="true" />
                  ) : (
                    <>
                      <SidebarPinGlyph className="size-3 transition-opacity group-focus-visible/pin-toggle:opacity-0 group-hover/pin-toggle:opacity-0" />
                      <PinOff className="absolute size-3 opacity-0 transition-opacity group-focus-visible/pin-toggle:opacity-100 group-hover/pin-toggle:opacity-100" aria-hidden="true" />
                    </>
                  )}
                </span>
              ) : (
                <span className="inline-flex size-5 items-center justify-center rounded transition-colors group-focus-visible/pin-toggle:bg-sidebar-accent group-focus-visible/pin-toggle:text-sidebar-accent-foreground group-hover/pin-toggle:bg-sidebar-accent group-hover/pin-toggle:text-sidebar-accent-foreground">
                  <Pin className="size-3.5" aria-hidden="true" />
                </span>
              )}
            </button>
          </span>
        }
      />
      {unifiedDesktop && pinnedSectionEnd && (
        <span
          aria-hidden="true"
          data-channel-pin-divider="true"
          className="pointer-events-none absolute right-3 bottom-0 left-[var(--app-channel-row-start,38px)] h-px bg-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_12%,transparent)]"
        />
      )}
    </div>
  );
});
