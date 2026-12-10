"use client";

import { Fragment, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChannelSnapshot } from "@xmatrix/protocol";
import { ArrowUpRight, Check, Clock, FileText, Layers, LayoutDashboard, Lock, MessageSquare, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { useAuth } from "@/lib/auth-context";
import { useScopedEffect } from "@/lib/lifecycle/use-scope";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, pageChildren, type PageSummary, type PageTreeActivity, type PageTreeAgent } from "@/lib/pages/page-client";
import { cn } from "@/lib/utils";
import { PageListSkeleton } from "@/components/dashboard/view-skeletons";
import { CountPill } from "@/components/dashboard/count-pill";
import { Face } from "@/components/dashboard/face";
import { MobileInlineActions } from "@/components/dashboard/mobile-inline-actions";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { mobileChatTimeLabel } from "@/components/dashboard/time-display";
import { ListSectionHeading } from "@/components/dashboard/list-section-heading";
import { InlineRowPreview } from "@/components/dashboard/inline-row-preview";
import {
  DEFAULT_MEMORY_LIST_MODE,
  describePageRowMeta,
  duplicatePageTitleSet,
  orderRecentPages,
  pageActivityAt,
  pageBreadcrumbPath,
  pageParentTitleMap,
  readMemoryListMode,
  writeMemoryListMode,
  type MemoryListMode,
  type PageRowMetaDescriptor,
} from "./page-list-model";
import { OVERVIEW_AWAY_LABEL, OVERVIEW_PAGE_ID, OVERVIEW_TITLE } from "./page-overview-model";
import { PhoneOverviewEntry, overviewLeft, usePageOverview, useWaitingRequests } from "./page-overview";
import { NEW_PAGE_ID, type PageCreation } from "./page-creation";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { preloadDocumentEditor } from "@/components/document/lazy-document-editor";
import { preloadPagesSurface } from "@/components/document/lazy-pages-surface";
import { PageTreeRow } from "./page-tree-row";
import { usePageRowDrag } from "./page-tree-drag";
import { pageTreeAfterDrop, type PageDrop } from "./page-tree-move";
import { userErrorMessage } from "@/lib/user-facing-error";
import { refetchUnlessHumanPush } from "@/components/dashboard/workspace-resource-push";
import { isUnderThermalPressure } from "@/components/dashboard/mobile-dock-policy";
import {
  readCachedPageDocument,
  readCachedPageTree,
  writeCachedPageDocument,
  writeCachedPageTree,
} from "@/lib/pages/page-presentation-cache";

export function usePageTree(spaceId: string | null, token: string, options: { live?: boolean; enabled?: boolean } = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;
  const queryKey = xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-tree", [spaceId]);
  // Seed the Page tree from the user-scoped IndexedDB cache on mount/Space switch
  // so reopening Pages paints in < 5ms while the Hub read reconciles in background.
  useScopedEffect("visit", "page-tree-cache-hydrate", (scope) => {
    if (!spaceId || !userId) return;
    if (queryClient.getQueryData(queryKey)) return;
    void scope.run(async (signal) => {
      const cached = await readCachedPageTree(userId, spaceId);
      if (signal.aborted || !cached || queryClient.getQueryData(queryKey)) return;
      queryClient.setQueryData(queryKey, cached, { updatedAt: 0 });
    });
  }, [queryClient, spaceId, userId]);
  return useQuery({
    queryKey,
    enabled: options.enabled !== false && Boolean(spaceId && token && userId),
    staleTime: 30_000,
    ...(options.live !== false ? { refetchInterval: () => refetchUnlessHumanPush(30_000) } : {}),
    queryFn: ({ signal }) => pageApi.tree(spaceId!, token, signal).then((r) => {
      void writeCachedPageTree(userId, spaceId!, r.pages);
      return r.pages;
    }),
  });
}

interface PageTreeActivities {
  agents: Map<string, PageTreeAgent[]>;
  discussions: Map<string, PageTreeActivity["discussions"]>;
}

export function usePageAgents(spaceId: string | null, token: string, options: { live?: boolean; enabled?: boolean } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-tree-agents", [spaceId]),
    enabled: options.enabled !== false && Boolean(spaceId && token && user?.id),
    staleTime: 30_000,
    ...(options.live !== false ? { refetchInterval: () => refetchUnlessHumanPush(15_000) } : {}),
    queryFn: ({ signal }) => pageApi.agents(spaceId!, token, signal).then((r): PageTreeActivities => ({
      agents: new Map(r.pages.map((p) => [p.pageId, p.agents])),
      discussions: new Map(r.pages.map((p) => [p.pageId, p.discussions])),
    })),
  });
}

export function pageDocumentQuery(
  userId: string | null,
  spaceId: string,
  pageId: string,
  token: string,
  knownHeadRevision?: number,
) {
  return {
    queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-document", [spaceId, pageId]),
    staleTime: 60_000,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      // Zero-RTT IDB short-circuit: when the authoritative Page tree already proves
      // `knownHeadRevision` and IndexedDB holds that exact revision (or newer), return
      // immediately in <2ms with 0 Hub HTTP requests.
      if (typeof knownHeadRevision === "number" && Number.isSafeInteger(knownHeadRevision) && knownHeadRevision > 0) {
        const cached = await readCachedPageDocument(userId, spaceId, pageId, knownHeadRevision);
        if (cached && (cached.headRevision ?? 0) >= knownHeadRevision) {
          return cached;
        }
      }
      const response = await pageApi.read(spaceId, pageId, token, undefined, signal);
      void writeCachedPageDocument(userId, spaceId, response.page);
      return response.page;
    },
  };
}

/** Hydrates an already-cached Page document from IndexedDB into React Query for 0-RTT preview paint. */
export async function hydrateCachedPageDocument(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string | null,
  spaceId: string,
  pageId: string,
  knownServerRevision?: number,
): Promise<void> {
  if (!userId || !spaceId || !pageId) return;
  const queryKey = xmatrixQueryKeys.domain({ userId }, "page-document", [spaceId, pageId]);
  if (queryClient.getQueryData(queryKey)) return;
  const cached = await readCachedPageDocument(userId, spaceId, pageId, knownServerRevision);
  if (cached && !queryClient.getQueryData(queryKey)) {
    queryClient.setQueryData(queryKey, cached, { updatedAt: 0 });
  }
}

export function pageLinksQuery(userId: string | null, spaceId: string, pageId: string, token: string) {
  return {
    queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-links", [spaceId, pageId]),
    staleTime: 10_000,
    queryFn: ({ signal }: { signal: AbortSignal }) => pageApi.links(spaceId, token, { pageId }, signal),
  };
}

export function preloadPageChunks() {
  void preloadPagesSurface().catch(() => undefined);
  void preloadDocumentEditor().catch(() => undefined);
}

function resultKindToneClass(kind: Extract<PageRowMetaDescriptor, { kind: "result" }>["resultKind"]): string {
  switch (kind) {
    case "problem":
      return "text-[var(--m-ink-attention,oklch(0.44_0.12_64))]";
    case "shipped":
    case "fixed":
      return "text-[oklch(0.40_0.095_152)]";
    case "decided":
      return "text-[oklch(0.43_0.10_64)]";
    case "number":
      return "text-[var(--app-panel-ink,var(--foreground))]";
  }
}

function PageRowMetaContent({ descriptor }: { descriptor: PageRowMetaDescriptor }): ReactNode {
  switch (descriptor.kind) {
    case "editing":
      return <strong className="font-[600]! text-[var(--m-ink-attention,oklch(0.44_0.12_64))]">{descriptor.text}</strong>;
    case "discussion":
      return <>{descriptor.author}: <InlineRowPreview text={descriptor.preview} /></>;
    case "result":
      return (
        <>
          <strong className={cn("font-[620]!", resultKindToneClass(descriptor.resultKind))}>{descriptor.label}</strong>
          {" · "}
          <InlineRowPreview text={descriptor.text} />
        </>
      );
    case "summary":
      return <InlineRowPreview text={descriptor.text} />;
    case "reading":
    case "edited":
    case "parent":
      return descriptor.text;
  }
}

function MemoryViewToggle({
  mode,
  onChange,
  compact = false,
}: {
  mode: MemoryListMode;
  onChange: (next: MemoryListMode) => void;
  compact?: boolean;
}) {
  const buttonBase = compact
    ? "border-0! px-1.5 py-0 [font-family:var(--font-heading-family)] text-[11px]! leading-[18px]! whitespace-nowrap [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none!"
    : "border-0! px-2 py-0.5 text-[12px]! leading-[18px]! whitespace-nowrap [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none!";
  const activeClass = "rounded-[5px] bg-foreground/[0.085]! font-[640]! text-[var(--app-panel-ink,var(--foreground))]!";
  const inactiveClass = "rounded-[5px] bg-transparent! font-[520]! text-[var(--app-panel-ink-muted,var(--muted-foreground))]! hover:bg-foreground/[0.045]! hover:text-[var(--app-panel-ink,var(--foreground))]!";
  return (
    <div
      role="group"
      aria-label="Memory view"
      data-testid="memory-view-toggle"
      className="inline-flex shrink-0 items-center gap-0.5"
    >
      <button
        type="button"
        data-testid="memory-view-recent"
        aria-pressed={mode === "recent"}
        onClick={() => onChange("recent")}
        className={cn(buttonBase, mode === "recent" ? activeClass : inactiveClass)}
      >
        Recent
      </button>
      <button
        type="button"
        data-testid="memory-view-tree"
        aria-pressed={mode === "tree"}
        onClick={() => onChange("tree")}
        className={cn(buttonBase, mode === "tree" ? activeClass : inactiveClass)}
      >
        Tree
      </button>
    </div>
  );
}

const NOOP_TOGGLE = () => {};

function RecentPageRow({
  page,
  activity,
  parentTitle,
  breadcrumb,
  showParentTag,
  selectedPageId,
  onSelect,
  onPrefetch,
  onPointerDownPage,
  onPointerLeavePage,
  onCreateChild,
  compact = false,
  linkedPageIds,
}: {
  page: PageSummary;
  activity: PageTreeActivities | undefined;
  parentTitle: string | null;
  breadcrumb: string;
  showParentTag: boolean;
  selectedPageId: string | null;
  onSelect: (pageId: string) => void;
  onPrefetch: (pageId: string) => void;
  onPointerDownPage?: (pageId: string) => void;
  onPointerLeavePage?: (pageId: string) => void;
  onCreateChild?: (pageId: string) => void;
  compact?: boolean;
  linkedPageIds?: ReadonlySet<string>;
}) {
  const [actionsOpen, setActionsOpen] = useState(false);
  const actions = useRef<HTMLDivElement | null>(null);
  useScopedEffect("visit", "recent-node-actions", (scope) => {
    if (!actionsOpen) return;
    const close = () => setActionsOpen(false);
    scope.defer(listenForOverlayDismissal((e) => {
      if (!(e.target instanceof Node && actions.current?.contains(e.target))) close();
    }, close));
  }, [actionsOpen]);
  const agents = activity?.agents.get(page.pageId) ?? [];
  const discussions = activity?.discussions.get(page.pageId);
  const unread = typeof page.readRevision === "number" ? Math.max(0, page.headRevision - page.readRevision) : 0;
  const hasFreshActivity = unread > 0 || agents.some((a) => a.activity === "editing");
  const isLinkedPeer = Boolean(linkedPageIds?.has(page.pageId)) && page.pageId !== selectedPageId;
  const activityAt = pageActivityAt(page, discussions);
  const metaDescriptor = describePageRowMeta(page, agents, discussions, { parentTitle });
  const freshDot = hasFreshActivity ? (
    <span
      data-testid="memory-updated-dot"
      aria-label="Recently updated"
      title={unread > 0 ? `${unread} changes since you read this page` : "Recently updated"}
      className="size-1.5 shrink-0 rounded-full bg-[var(--m-ink-attention,var(--accent))]"
    />
  ) : null;
  const restrictedIcon = page.accessMode === "restricted" ? <Lock className="size-3 shrink-0 text-muted-foreground" /> : null;
  const unreadPill = unread > 0 ? (
    <CountPill count={unread} title="Changes since you read this page" className="shrink-0" />
  ) : null;
  const uniqueAgents = agents.length > 0 ? [...new Map(agents.map((a) => [a.name, a])).values()].slice(0, compact ? 2 : 3) : [];
  return (
    <li>
      <PageTreeRow
        depth={0}
        flat
        selected={page.pageId === selectedPageId}
        open={false}
        pageId={page.pageId}
        compact={compact}
        linkedPeer={isLinkedPeer}
        onToggle={NOOP_TOGGLE}
        expandHidden
        onLongPress={onCreateChild ? () => setActionsOpen(true) : undefined}
      >
        <button
          type="button"
          title={breadcrumb && breadcrumb !== page.title ? breadcrumb : undefined}
          className="flex min-w-0 flex-1 flex-col text-left"
          onClick={() => onSelect(page.pageId)}
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") onPrefetch(page.pageId);
          }}
          onPointerLeave={() => onPointerLeavePage?.(page.pageId)}
          onPointerDown={(event) => {
            if (event.pointerType !== "touch" && event.button === 0) onPointerDownPage?.(page.pageId);
          }}
          onFocus={() => onPrefetch(page.pageId)}
        >
          {compact ? (
            <>
              <span className="app-page-row-title-line flex min-w-0 items-center gap-1.5">
                <span
                  className={cn(
                    "app-page-row-title app-list-row-title min-w-0 truncate [font-family:var(--font-heading-family)]",
                    hasFreshActivity && "font-[630]!",
                    page.pageId === selectedPageId && "font-[650]! text-[var(--app-panel-ink,var(--foreground))]!",
                    isLinkedPeer && "font-[610]! text-[oklch(0.37_0.10_62)]!",
                  )}
                >
                  {page.title}
                </span>
                {showParentTag && parentTitle && (
                  <span className="max-w-[36%] shrink-0 truncate text-[11px]! font-[450]! text-[var(--app-panel-ink-faint,var(--muted-foreground))]!">
                    · {parentTitle}
                  </span>
                )}
                {isLinkedPeer && (
                  <ArrowUpRight className="size-3 shrink-0 text-[var(--m-ink-attention,oklch(0.44_0.12_64))]" aria-label="Linked to open flow" />
                )}
                {restrictedIcon}
                <span className="ml-auto flex shrink-0 items-center gap-1.5 pl-1.5">
                  {freshDot}
                  <span className="[font-family:var(--font-heading-family)] text-[11.3px]! leading-[16px]! font-[540]! whitespace-nowrap tabular-nums text-[var(--app-panel-ink-faint,var(--muted-foreground))]!">
                    {mobileChatTimeLabel(activityAt)}
                  </span>
                </span>
              </span>
              <span className="flex h-[17px] min-w-0 items-center gap-1.5">
                <span className="app-list-row-meta min-w-0 flex-1 truncate">
                  <PageRowMetaContent descriptor={metaDescriptor} />
                </span>
                {uniqueAgents.length > 0 && (
                  <span className="app-channel-agent-avatars flex shrink-0 items-center -space-x-1.5 px-0.5" data-testid="page-tree-agents">
                    {uniqueAgents.map((agent) => (
                      <Face key={agent.instanceId} of={{ kind: "agent", name: agent.name, harness: agent.harness ?? null, id: agent.instanceId }}
                        status={agent.status} size="xs" showKindBadge={false} glass={false} className="app-channel-agent-avatar rounded-full" />
                    ))}
                  </span>
                )}
              </span>
            </>
          ) : (
            <>
              <span className="app-page-row-title-line flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="app-page-row-title app-list-row-title min-w-0 truncate">{page.title}</span>
                {showParentTag && parentTitle && (
                  <span className="max-w-[32%] shrink-0 truncate text-xs! font-[450]! text-[var(--app-panel-ink-faint,var(--muted-foreground))]!">
                    · {parentTitle}
                  </span>
                )}
                {freshDot}
                {restrictedIcon}
                <span className="app-channel-row-time ml-auto shrink-0 pl-2">{mobileChatTimeLabel(activityAt)}</span>
              </span>
              <span className="app-page-row-meta-line flex min-w-0 items-center gap-1.5">
                <span className="app-list-row-meta min-w-0 flex-1 truncate">
                  <PageRowMetaContent descriptor={metaDescriptor} />
                </span>
                {uniqueAgents.length > 0 && (
                  <span className="app-channel-agent-avatars flex shrink-0 items-center -space-x-1.5 px-0.5" data-testid="page-tree-agents">
                    {uniqueAgents.map((agent) => (
                      <Face key={agent.instanceId} of={{ kind: "agent", name: agent.name, harness: agent.harness ?? null, id: agent.instanceId }}
                        status={agent.status} size="sm" showKindBadge={false} glass={false} className="app-channel-agent-avatar rounded-full" />
                    ))}
                  </span>
                )}
                {unreadPill}
              </span>
            </>
          )}
        </button>
        {discussions && discussions.open > 0 && <PageDiscussionCount open={discussions.open} unread={discussions.unread} />}
        {onCreateChild && (
          <button type="button" aria-label="New sub-page" title="New sub-page" onClick={() => onCreateChild(page.pageId)}
            className="app-page-row-create flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 transition-colors hover:bg-foreground/[0.07] hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:hidden">
            <Plus className={compact ? "size-3.5" : "size-4"} />
          </button>
        )}
      </PageTreeRow>
      {actionsOpen && onCreateChild && (
        <div ref={actions}>
          <MobileInlineActions label={`Page actions for ${page.title}`} className="app-mobile-channel-inline-actions max-md:mx-[var(--mobile-horizontal-padding,0.75rem)] max-md:mt-1 max-md:mb-2"
            actions={[{ key: "new-sub-page", icon: Plus, label: "New sub-page",
              onSelect: () => { setActionsOpen(false); onCreateChild(page.pageId); } }]} />
        </div>
      )}
    </li>
  );
}

function PageDiscussionCount({ open, unread }: { open: number; unread: number }) {
  const label = `${open} open discussion${open === 1 ? "" : "s"}${unread > 0 ? `, ${unread} with unread replies` : ""}`;
  return unread > 0 ? (
    <span className="app-page-row-discussions flex shrink-0 items-center px-0.5" data-testid="page-tree-discussions" aria-label={label}>
      <CountPill count={open} title={label} />
    </span>
  ) : (
    <span className="app-page-row-discussions app-page-row-discussions-read flex shrink-0 items-center gap-1 px-0.5 text-xs tabular-nums text-muted-foreground"
      data-testid="page-tree-discussions" title={label} aria-label={label}>
      <MessageSquare className="size-3.5" aria-hidden="true" />{open}
    </span>
  );
}

function TreeNode({ page, childrenOf, activity, depth, selectedPageId, onSelect, onPrefetch, onPointerDownPage, onPointerLeavePage, onCreateChild, drag, compact = false, linkedPageIds }: {
  page: PageSummary; childrenOf: Map<string | null, PageSummary[]>; activity: PageTreeActivities | undefined; depth: number;
  selectedPageId: string | null; onSelect: (pageId: string) => void; onPrefetch: (pageId: string) => void;
  onPointerDownPage?: (pageId: string) => void;
  onPointerLeavePage?: (pageId: string) => void;
  onCreateChild?: (pageId: string) => void; drag: ReturnType<typeof usePageRowDrag>;
  compact?: boolean; linkedPageIds?: ReadonlySet<string>;
}) {
  const children = childrenOf.get(page.pageId) ?? [];
  const [open, setOpen] = useState(true);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actions = useRef<HTMLDivElement | null>(null);
  useScopedEffect("visit", "tree-node-actions", (scope) => {
    if (!actionsOpen) return;
    const close = () => setActionsOpen(false);
    scope.defer(listenForOverlayDismissal((e) => {
      if (!(e.target instanceof Node && actions.current?.contains(e.target))) close();
    }, close));
  }, [actionsOpen]);
  const agents = activity?.agents.get(page.pageId) ?? [];
  const discussions = activity?.discussions.get(page.pageId);
  const unread = typeof page.readRevision === "number" ? Math.max(0, page.headRevision - page.readRevision) : 0;
  const hasFreshActivity = unread > 0 || agents.some((a) => a.activity === "editing");
  const isLinkedPeer = Boolean(linkedPageIds?.has(page.pageId)) && page.pageId !== selectedPageId;
  const freshDot = hasFreshActivity ? (
    <span
      data-testid="memory-updated-dot"
      aria-label="Recently updated"
      title={unread > 0 ? `${unread} changes since you read this page` : "Recently updated"}
      className="size-1.5 shrink-0 rounded-full bg-[var(--m-ink-attention,var(--accent))]"
    />
  ) : null;
  const restrictedIcon = page.accessMode === "restricted" ? <Lock className="size-3 shrink-0 text-muted-foreground" /> : null;
  const unreadPill = unread > 0 ? (
    <CountPill count={unread} title="Changes since you read this page" className="shrink-0" />
  ) : null;
  const dragProps = drag.bind(page.pageId, page.canEdit && page.pageId !== NEW_PAGE_ID);
  return (
    <li>
      <PageTreeRow depth={depth} selected={page.pageId === selectedPageId} open={open} pageId={page.pageId}
        compact={compact} linkedPeer={isLinkedPeer}
        drop={drag.hint?.lineId === page.pageId ? drag.hint.edge : null}
        dragging={drag.draggingId === page.pageId}
        onToggle={() => setOpen((v) => !v)} expandHidden={children.length === 0}
        onLongPress={onCreateChild ? () => setActionsOpen(true) : undefined}>
        <button
          type="button"
          className={cn(
            "flex min-w-0 flex-1 text-left",
            compact ? "app-unified-memory-btn items-center gap-1.5" : "flex-col",
            page.canEdit && "cursor-grab",
          )}
          {...dragProps}
          onClick={() => onSelect(page.pageId)}
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") onPrefetch(page.pageId);
          }}
          onPointerLeave={() => onPointerLeavePage?.(page.pageId)}
          onPointerDown={(event) => {
            dragProps.onPointerDown?.(event);
            if (event.pointerType !== "touch" && event.button === 0) onPointerDownPage?.(page.pageId);
          }}
          onFocus={() => onPrefetch(page.pageId)}
        >
          {compact ? (
            <>
              <span
                className={cn(
                  "app-page-row-title min-w-0 flex-1 truncate",
                  depth === 0
                    ? "[font-family:var(--font-heading-family)] text-[13.4px] font-[610] text-[var(--app-panel-ink,var(--foreground))]"
                    : "text-[13px] font-[460] text-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_86%,var(--app-panel-list,transparent))]",
                  "leading-[19px]",
                  page.pageId === selectedPageId && "font-[640]! text-[var(--app-panel-ink,var(--foreground))]!",
                  isLinkedPeer && "font-[610]! text-[oklch(0.37_0.10_62)]!",
                )}
              >
                {page.title}
              </span>
              {isLinkedPeer && (
                <ArrowUpRight className="size-3 shrink-0 text-[var(--m-ink-attention,oklch(0.44_0.12_64))]" aria-label="Linked to open flow" />
              )}
              {restrictedIcon}
              {freshDot}
            </>
          ) : (
            <>
              <span className="app-page-row-title-line flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="app-page-row-title app-list-row-title min-w-0 truncate">{page.title}</span>
                {freshDot}
                {restrictedIcon}
                <span className="app-channel-row-time ml-auto shrink-0 pl-2">{mobileChatTimeLabel(pageActivityAt(page, discussions))}</span>
              </span>
              <span className="app-page-row-meta-line flex min-w-0 items-center gap-1.5">
                <span className="app-list-row-meta min-w-0 flex-1 truncate">
                  <PageRowMetaContent descriptor={describePageRowMeta(page, agents, discussions)} />
                </span>
                {agents.length > 0 && (
                  <span className="app-channel-agent-avatars flex shrink-0 items-center -space-x-1.5 px-0.5" data-testid="page-tree-agents">
                    {[...new Map(agents.map((a) => [a.name, a])).values()].slice(0, 3).map((agent) => (
                      <Face key={agent.instanceId} of={{ kind: "agent", name: agent.name, harness: agent.harness ?? null, id: agent.instanceId }}
                        status={agent.status} size="sm" showKindBadge={false} glass={false} className="app-channel-agent-avatar rounded-full" />
                    ))}
                  </span>
                )}
                {unreadPill}
              </span>
            </>
          )}
        </button>
        {discussions && discussions.open > 0 && <PageDiscussionCount open={discussions.open} unread={discussions.unread} />}
        {onCreateChild && (
          <button type="button" aria-label="New sub-page" title="New sub-page" onClick={() => onCreateChild(page.pageId)}
            className="app-page-row-create flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 transition-colors hover:bg-foreground/[0.07] hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:hidden">
            <Plus className={compact ? "size-3.5" : "size-4"} />
          </button>
        )}
      </PageTreeRow>
      {actionsOpen && onCreateChild && (
        <div ref={actions}>
          <MobileInlineActions label={`Page actions for ${page.title}`} className="app-mobile-channel-inline-actions max-md:mx-[var(--mobile-horizontal-padding,0.75rem)] max-md:mt-1 max-md:mb-2"
            actions={[{ key: "new-sub-page", icon: Plus, label: "New sub-page",
              onSelect: () => { setActionsOpen(false); onCreateChild(page.pageId); } }]} />
        </div>
      )}
      {open && children.length > 0 && (
        <ul>
          {children.map((child) => (
            <TreeNode key={child.pageId} page={child} childrenOf={childrenOf} activity={activity} depth={depth + 1}
              selectedPageId={selectedPageId} onSelect={onSelect} onPrefetch={onPrefetch}
              onPointerDownPage={onPointerDownPage} onPointerLeavePage={onPointerLeavePage}
              onCreateChild={onCreateChild} drag={drag}
              compact={compact} linkedPageIds={linkedPageIds} />
          ))}
        </ul>
      )}
    </li>
  );
}

function useTreeOverviewSummary(
  spaceId: string | null,
  token: string,
  channels: readonly ChannelSnapshot[],
  pages: readonly PageSummary[] | undefined,
  enabled = true,
) {
  const childrenOf = useMemo(() => pageChildren(pages ?? []), [pages]);
  const roots = childrenOf.get(null) ?? [];
  const overview = usePageOverview(enabled ? spaceId : null, token, enabled && roots.length > 0 ? pages : undefined);
  const waitingRequests = useWaitingRequests(enabled && roots.length > 0 ? spaceId : null, token, channels);
  const left = useMemo(
    () => (overview.data && waitingRequests.data && pages
      ? overviewLeft(overview.data, waitingRequests.data, channels, pages, new Date())
      : null),
    [channels, overview.data, pages, waitingRequests.data],
  );
  return { childrenOf, roots, overview, waitingRequests, left };
}

function OverviewRowBody({
  left,
  selected,
  onOpen,
  className,
}: {
  left: { changed: number; needs: number; problems: number } | null;
  selected: boolean;
  onOpen: () => void;
  className?: string;
}) {
  const parts: ReactNode[] = [];
  if (left) {
    if (left.changed > 0) parts.push(<span key="changed">{left.changed} changed</span>);
    if (left.needs > 0) {
      parts.push(
        <span key="needs" className="font-[620] text-[var(--m-ink-attention,oklch(0.44_0.12_64))]">
          {left.needs} need you
        </span>,
      );
    }
    if (left.problems > 0) {
      parts.push(
        <span key="problems" className="font-[620] text-[var(--m-ink-attention,oklch(0.44_0.12_64))]">
          {left.problems} {left.problems === 1 ? "problem" : "problems"}
        </span>,
      );
    }
  }
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      data-testid="page-overview-row"
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "app-page-overview-row app-list-row flex w-full min-w-0 cursor-pointer flex-col justify-center gap-0.5 text-left [--app-row-title-box-h:30px]",
        selected && "app-page-row-selected",
        className,
      )}
    >
      <span className="app-page-row-title-line flex min-w-0 items-center gap-2">
        <LayoutDashboard className="size-4 shrink-0" aria-hidden="true" />
        <span className="app-list-row-title min-w-0 flex-1 truncate">{OVERVIEW_TITLE}</span>
      </span>
      <span className="app-list-row-meta truncate tabular-nums">
        {!left ? "\u00a0" : parts.length > 0 ? parts.map((part, idx) => (
          <Fragment key={idx}>
            {idx > 0 && " · "}
            {part}
          </Fragment>
        )) : "All caught up"}
      </span>
    </div>
  );
}

/** Prominent Space-level Overview entry pinned at the top of the unified desktop sidebar, flush above Flow. */
export function UnifiedOverviewEntry({
  spaceId,
  token,
  channels,
  selected,
  onOpen,
}: {
  spaceId: string | null;
  token: string;
  channels: readonly ChannelSnapshot[];
  selected: boolean;
  onOpen: () => void;
}) {
  const paneActive = useAnimationActivity();
  const tree = usePageTree(spaceId, token, { live: paneActive });
  const { roots, left } = useTreeOverviewSummary(spaceId, token, channels, tree.data);
  if (!tree.isLoading && roots.length === 0) return null;
  return (
    <div data-testid="page-overview-entry" className="shrink-0">
      <OverviewRowBody
        left={left}
        selected={selected}
        onOpen={onOpen}
        className="app-unified-overview-row [--app-overview-row-start:18px]"
      />
    </div>
  );
}

/** Space-level Overview digest rendered at the top of the phone Flow list so Memory stays a pure knowledge tree. */
export function MobileFlowOverviewEntry({
  spaceId,
  token,
  channels,
  enabled = true,
  onOpen,
}: {
  spaceId: string | null;
  token: string;
  channels: readonly ChannelSnapshot[];
  enabled?: boolean;
  onOpen: () => void;
}) {
  const paneActive = useAnimationActivity();
  const tree = usePageTree(spaceId, token, { live: paneActive, enabled });
  const { roots, overview, waitingRequests, left } = useTreeOverviewSummary(spaceId, token, channels, tree.data, enabled);
  if (!enabled || !spaceId || roots.length === 0) return null;
  return (
    <PhoneOverviewEntry
      spaceId={spaceId}
      token={token}
      pages={tree.data ?? []}
      overview={overview.data}
      waitingRequests={waitingRequests.data}
      channels={channels}
      left={left}
      live={paneActive}
      compactInFlow
      onOpen={onOpen}
    />
  );
}

function OverviewRow({ left, selected, onOpen }: { left: { changed: number; needs: number; problems: number } | null; selected: boolean; onOpen: () => void }) {
  return (
    <li>
      <OverviewRowBody left={left} selected={selected} onOpen={onOpen} />
    </li>
  );
}

const PREFETCHED_PAGES = 40;
const PHONE_PREFETCHED_PAGES = 8;
const PAGE_PREFETCH_BATCH = 4;
const PHONE_PAGE_PREFETCH_BATCH = 2;
const PAGE_PREFETCH_DELAY_MS = 500;
const PHONE_PAGE_PREFETCH_DELAY_MS = 1_500;

export function PageTreePanel({
  spaceId,
  token,
  selectedPageId,
  onSelectPage,
  channels,
  creation,
  layout = "sidebar",
  create,
  embedded = false,
  active = true,
  hideOverview = false,
  linkedPageIds,
}: {
  spaceId: string | null;
  token: string;
  selectedPageId: string | null;
  onSelectPage: (pageId: string) => void;
  channels: readonly ChannelSnapshot[];
  creation: PageCreation;
  create?: ReactNode;
  layout?: "sidebar" | "phone";
  /** Rendered inside the unified desktop Flow + Memory sidebar (shares parent scroll). */
  embedded?: boolean;
  /** Whether the Memory view is currently active in the main pane (controls row highlight). */
  active?: boolean;
  /** Suppresses the inline Overview entry when it is hoisted to the top of the unified sidebar. */
  hideOverview?: boolean;
  /** Memory pages linked to the currently open Flow (subtle brass `↗` indicator, no competing row fill). */
  linkedPageIds?: ReadonlySet<string>;
}) {
  const paneActive = useAnimationActivity();
  const [viewMode, setViewMode] = useState<MemoryListMode>(DEFAULT_MEMORY_LIST_MODE);
  useScopedEffect("visit", "memory-list-mode-hydrate", () => {
    setViewMode(readMemoryListMode());
  }, []);
  const handleViewModeChange = useCallback((next: MemoryListMode) => {
    setViewMode(next);
    writeMemoryListMode(next);
  }, []);
  const tree = usePageTree(spaceId, token, { live: paneActive });
  const activity = usePageAgents(spaceId, token, { live: paneActive, enabled: paneActive }).data;
  const queryClient = useQueryClient();
  const userId = useAuth().user?.id ?? null;
  const documentSessionPool = useDocumentSessionPool();
  const recentPages = useMemo(() => orderRecentPages(tree.data ?? [], activity), [activity, tree.data]);
  const parentTitleById = useMemo(() => pageParentTitleMap(tree.data ?? []), [tree.data]);
  const duplicateTitles = useMemo(() => duplicatePageTitleSet(tree.data ?? []), [tree.data]);

  const prefetch = useCallback((pageId: string) => {
    preloadPageChunks();
    if (!spaceId) return;
    if (pageId !== NEW_PAGE_ID && pageId !== OVERVIEW_PAGE_ID) {
      documentSessionPool?.prewarmDocument(pageId);
    }
    const summary = tree.data?.find((page) => page.pageId === pageId);
    void hydrateCachedPageDocument(queryClient, userId, spaceId, pageId, summary?.headRevision);
    void queryClient.prefetchQuery(pageDocumentQuery(userId, spaceId, pageId, token, summary?.headRevision));
    void queryClient.prefetchQuery(pageLinksQuery(userId, spaceId, pageId, token));
  }, [documentSessionPool, queryClient, spaceId, token, tree.data, userId]);

  const prewarmImmediate = useCallback((pageId: string) => {
    if (!spaceId || pageId === NEW_PAGE_ID || pageId === OVERVIEW_PAGE_ID) return;
    documentSessionPool?.prewarmDocument(pageId, { immediate: true });
  }, [documentSessionPool, spaceId]);

  const cancelHoverPrewarm = useCallback((pageId: string) => {
    documentSessionPool?.cancelPrewarm(pageId);
  }, [documentSessionPool]);

  const prefetchLimit = layout === "phone" ? PHONE_PREFETCHED_PAGES : PREFETCHED_PAGES;
  const prefetchBatch = layout === "phone" ? PHONE_PAGE_PREFETCH_BATCH : PAGE_PREFETCH_BATCH;
  const prefetchDelayMs = layout === "phone" ? PHONE_PAGE_PREFETCH_DELAY_MS : PAGE_PREFETCH_DELAY_MS;
  useScopedEffect("visit", "page-tree-prefetch", (scope) => {
    if (!paneActive || !spaceId || !tree.data?.length || isUnderThermalPressure()) return;
    const pages = (viewMode === "recent" ? recentPages : tree.data).slice(0, prefetchLimit);
    // Defer speculative document prefetches so the primary view (overview, briefing,
    // catalog) settles without competing for bandwidth. Passing `p.headRevision` lets
    // `pageDocumentQuery` short-circuit unchanged IDB-cached pages with 0 HTTP requests.
    scope.timeout(() => {
      if (isUnderThermalPressure()) return;
      void scope.run(async (signal) => {
        for (let i = 0; i < pages.length && !signal.aborted; i += prefetchBatch) {
          if (isUnderThermalPressure()) break;
          await Promise.all(pages.slice(i, i + prefetchBatch).map((p) =>
            queryClient.prefetchQuery(pageDocumentQuery(userId, spaceId, p.pageId, token, p.headRevision))));
        }
      });
    }, prefetchDelayMs);
  }, [paneActive, prefetchBatch, prefetchDelayMs, prefetchLimit, queryClient, recentPages, spaceId, token, tree.data, userId, viewMode]);

  const moveMutation = useMutation({
    mutationFn: async ({ pageId, drop }: { pageId: string; drop: PageDrop }) => {
      if (!spaceId) return;
      const key = xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-tree", [spaceId]);
      const previous = queryClient.getQueryData<PageSummary[]>(key);
      if (previous) queryClient.setQueryData(key, pageTreeAfterDrop(previous, pageId, drop));
      try {
        const { page } = await pageApi.update(spaceId, pageId, token, drop);
        queryClient.setQueryData<PageSummary[]>(key, (cur) => cur?.map((item) => item.pageId === page.pageId
          ? { ...item, parentPageId: page.parentPageId, position: page.position, updatedAt: page.updatedAt } : item));
      } catch (error) {
        if (previous) queryClient.setQueryData(key, previous);
        throw error;
      }
    },
  });
  const moveError = moveMutation.error ? userErrorMessage(moveMutation.error, "Couldn't move this page") : null;
  const drag = usePageRowDrag(tree.data ?? [], (pageId, drop) => moveMutation.mutate({ pageId, drop }));

  const { childrenOf, roots, left } = useTreeOverviewSummary(
    spaceId,
    token,
    channels,
    tree.data,
    !hideOverview && layout !== "phone",
  );
  const forReader = (left ? left.needs + left.problems + left.changed : 0) > 0;
  const inset = "px-[var(--app-list-row-start)]";

  const highlightedPageId = active ? selectedPageId : null;
  const listBody = (
    <>
      {tree.isLoading && (
        <PageListSkeleton
          label="Loading memory"
          rows={embedded ? 3 : 6}
          embedded={embedded}
          flat={viewMode === "recent"}
          includeOverview={!embedded && layout !== "phone" && !hideOverview}
        />
      )}
      {tree.isError && <p className={`${inset} text-sm text-destructive`}>Memory is unavailable.</p>}
      {tree.data && roots.length === 0 && (
        <div className={`${inset} py-3 text-sm text-muted-foreground`}>
          <p>No memory yet.</p>
          <Button className="mt-2" size="sm" variant="outline" onClick={() => void creation.create(null)}>Create the first memory</Button>
        </div>
      )}
      {roots.length > 0 && !hideOverview && layout !== "phone" && (
        <section data-testid="page-overview-entry">
          {!embedded && (
            <ListSectionHeading label={forReader || !left ? OVERVIEW_AWAY_LABEL : "Up to date"}
              mark={(left ? left.needs + left.problems : 0) > 0 ? { icon: Clock, tone: "attention" } : { icon: left && !forReader ? Check : Clock, tone: "plain" }} />
          )}
          <ul><OverviewRow left={left} onOpen={() => onSelectPage(OVERVIEW_PAGE_ID)} selected={active && (selectedPageId === OVERVIEW_PAGE_ID || selectedPageId === null)} /></ul>
        </section>
      )}
      {roots.length > 0 && !embedded && (
        <ListSectionHeading
          label="Memory"
          mark={{ icon: Layers, tone: "primary" }}
          trailing={<MemoryViewToggle mode={viewMode} onChange={handleViewModeChange} />}
        />
      )}
      {moveError && <p className={`${inset} text-sm text-destructive`}>{moveError}</p>}
      {viewMode === "recent" ? (
        <ul>{recentPages.map((page) => (
          <RecentPageRow
            key={page.pageId}
            page={page}
            activity={activity}
            parentTitle={parentTitleById.get(page.pageId) ?? null}
            breadcrumb={pageBreadcrumbPath(tree.data ?? [], page.pageId)}
            showParentTag={duplicateTitles.has(page.title.trim().toLowerCase())}
            selectedPageId={highlightedPageId}
            onSelect={onSelectPage}
            onPrefetch={prefetch}
            onPointerDownPage={prewarmImmediate}
            onPointerLeavePage={cancelHoverPrewarm}
            onCreateChild={(pageId) => void creation.create(pageId)}
            compact={embedded}
            linkedPageIds={linkedPageIds}
          />
        ))}</ul>
      ) : (
        <ul>{roots.map((page) => (
          <TreeNode key={page.pageId} page={page} childrenOf={childrenOf} activity={activity} depth={0}
            selectedPageId={highlightedPageId} onSelect={onSelectPage} onPrefetch={prefetch}
            onPointerDownPage={prewarmImmediate} onPointerLeavePage={cancelHoverPrewarm}
            onCreateChild={(pageId) => void creation.create(pageId)} drag={drag}
            compact={embedded} linkedPageIds={linkedPageIds} />
        ))}</ul>
      )}
    </>
  );

  if (embedded) {
    return (
      <section
        className="app-unified-memory-section flex min-h-0 flex-1 flex-col"
        data-testid="page-tree"
        data-memory-view={viewMode}
        aria-label="Memory"
      >
        <div
          className="flex h-[30px] shrink-0 items-center gap-1.5 rounded-none bg-[oklch(0.26_0.03_58/0.068)] px-[18px] text-[var(--app-panel-ink,var(--foreground))]"
          data-testid="memory-section-header"
        >
          <Layers className="size-[14.5px] shrink-0 text-[var(--app-panel-ink-muted,var(--muted-foreground))]" aria-hidden="true" />
          <span className="[font-family:var(--font-heading-family)] text-[13.2px] font-[780] tracking-[-0.01em]">Memory</span>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <MemoryViewToggle mode={viewMode} onChange={handleViewModeChange} compact />
            <button
              type="button"
              aria-label="New memory"
              title="New memory"
              disabled={!spaceId}
              onClick={() => void creation.create(null)}
              className="inline-flex items-center gap-0.5 border-0! bg-transparent! px-0.5 [font-family:var(--font-heading-family)] text-[11.5px]! font-[560]! whitespace-nowrap text-[var(--app-panel-ink-muted,var(--muted-foreground))]! [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none! hover:text-[var(--app-panel-ink,var(--foreground))]! disabled:pointer-events-none disabled:opacity-40"
            >
              <Plus className="size-3" aria-hidden="true" />
              <span>New</span>
            </button>
          </div>
        </div>
        <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto">
          <div className="app-material-scroll-content min-h-full pb-5">
            {listBody}
          </div>
        </div>
      </section>
    );
  }

  const contents = (
    <div className="min-h-0 flex-1 overflow-y-auto pb-4">
      {listBody}
    </div>
  );

  return layout === "phone" ? (
    <div className="app-mobile-chat-pane app-mobile-channel-list-pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-testid="page-list" data-memory-view={viewMode}>
      <div className="app-material-scroll-viewport flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="app-material-scroll-content app-mobile-page-list min-h-full shrink-0 pb-1 text-base">{contents}</div>
      </div>
    </div>
  ) : (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="page-tree">
      <div className="app-band-header flex items-center px-5 pt-3 pb-2">
        <span className="text-xs font-black uppercase tracking-wide text-muted-foreground">Memory</span>
      </div>
      {create}{contents}
    </div>
  );
}
