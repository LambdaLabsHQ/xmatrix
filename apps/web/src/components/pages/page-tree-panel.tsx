"use client";

import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChannelSnapshot } from "@xmatrix/protocol";
import { ArrowUpRight, Check, Clock, FileText, Layers, LayoutDashboard, List, ListTree, Lock, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { ErrorSlip } from "@/components/ui/error-notice";
import { useAuth } from "@/lib/auth-context";
import { useScopedEffect, useScopedLayoutEffect } from "@/lib/lifecycle/use-scope";
import { pageApi, pageChildren, type PageDocument, type PageSummary, type PageTreeActivity, type PageTreeAgent } from "@/lib/pages/page-client";
import {
  currentPageDocumentQuery,
  olderPageHead,
  pageReferenceSummaryQueryKey,
} from "@/lib/pages/page-document-query";
import { pagePath, pathLabel } from "@/lib/pages/page-path";
import {
  readCachedPageDocument, readCachedPageTree, writeCachedPageDocument, writeCachedPageTree,
} from "@/lib/pages/page-presentation-cache";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { userSpaceLocalState } from "@/lib/user-space-local-state";
import { cn } from "@/lib/utils";
import { CountPill } from "@/components/dashboard/count-pill";
import { InlineRowPreview } from "@/components/dashboard/inline-row-preview";
import { ListSectionHeading } from "@/components/dashboard/list-section-heading";
import {
  canPrefetchInBackground,
  isUnderThermalPressure,
  subscribeNativeThermalState,
} from "@/components/dashboard/mobile-dock-policy";
import { mobileChatTimeLabel } from "@/components/dashboard/time-display";
import { PageListSkeleton } from "@/components/dashboard/view-skeletons";
import { refetchUnlessHumanPush } from "@/components/dashboard/workspace-resource-push";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { preloadDocumentEditor } from "@/components/document/lazy-document-editor";
import { preloadPagesSurface } from "@/components/document/lazy-pages-surface";
import {
  canPrefetchPageTree, DEFAULT_MEMORY_LIST_MODE, describePageRowMeta, duplicatePageTitleSet,
  orderRecentPages, pageActivityAt, readMemoryListMode, writeMemoryListMode,
  type MemoryListMode, type PageRowMetaDescriptor,
} from "./page-list-model";
import { MemoryDreamHeaderButton } from "./page-overview-dream";
import {
  PhoneOverviewEntry,
  overviewLeft,
  usePageOverview,
  useWaitingRequests,
} from "./page-overview-entry";
import {
  isVirtualPageId,
  OVERVIEW_AWAY_LABEL,
  OVERVIEW_PAGE_ID,
  OVERVIEW_TITLE,
} from "./page-overview-model";
import {
  hydrateCachedPageRevisionBody,
  pageRecentDiffBaselinePrefetchOptions,
  pageRevisionBodyQueryKey,
} from "./page-recent-changes";
import { resolveRecentDiffBaselineRevision } from "./page-recent-changes-model";
import { usePageRowDrag } from "./page-tree-drag";
import { PageTreeRow } from "./page-tree-row";
import { useMovePage } from "./use-move-page";

const NOOP_TOGGLE = () => {};
const HOVER_PREFETCH_DWELL_MS = 120;
const PREFETCH_BUDGET = {
  phone: { pages: 8, baseline: 6, preparse: 2, batch: 2, delayMs: 1_500 },
  sidebar: { pages: 40, baseline: 16, preparse: 6, batch: 4, delayMs: 500 },
} as const;

export function usePageTree(
  spaceId: string | null,
  token: string,
  options: { live?: boolean; enabled?: boolean } = {},
) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;
  const queryKey = xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-tree", [spaceId]);
  useScopedEffect("visit", "page-tree-cache-hydrate", (scope) => {
    if (!spaceId || !userId || queryClient.getQueryData(queryKey)) return;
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
      for (const entry of r.pages) {
        const docKey = xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-document", [spaceId, entry.pageId]);
        const cachedDoc = queryClient.getQueryData<PageDocument>(docKey);
        if (cachedDoc && entry.headRevision > cachedDoc.headRevision) {
          void queryClient.invalidateQueries({ queryKey: docKey, exact: true });
        }
      }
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
  userId: string | null, spaceId: string, pageId: string, token: string, knownHeadRevision?: number,
) {
  const current = currentPageDocumentQuery({ userId: userId ?? "anonymous" }, spaceId, pageId, token);
  return {
    ...current,
    staleTime: 60_000,
    queryFn: async (context: Parameters<typeof current.queryFn>[0]) => {
      const treeState = context.client.getQueryState(
        xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-tree", [spaceId]),
      );
      if (treeState && treeState.dataUpdatedAt > 0 && typeof knownHeadRevision === "number" && Number.isSafeInteger(knownHeadRevision) && knownHeadRevision > 0) {
        const cached = await readCachedPageDocument(userId, spaceId, pageId, knownHeadRevision);
        const summary = context.client.getQueryData(pageReferenceSummaryQueryKey(userId, spaceId, pageId));
        if (cached && cached.headRevision >= knownHeadRevision && !olderPageHead(summary, cached)) return cached;
      }
      const page = await current.queryFn(context);
      void writeCachedPageDocument(userId, spaceId, page);
      return page;
    },
  };
}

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
  if (cached && !queryClient.getQueryData(queryKey)) queryClient.setQueryData(queryKey, cached, { updatedAt: 0 });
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

function PageRowMetaContent({ descriptor }: { descriptor: PageRowMetaDescriptor }): ReactNode {
  if (descriptor.kind === "discussion") return <>{descriptor.author}: <InlineRowPreview text={descriptor.preview} /></>;
  if (descriptor.kind === "summary") return <InlineRowPreview text={descriptor.text} />;
  return descriptor.text;
}

function MemoryViewToggle({ mode, onChange, compact = false }: {
  mode: MemoryListMode; onChange: (next: MemoryListMode) => void; compact?: boolean;
}) {
  const nextMode: MemoryListMode = mode === "recent" ? "tree" : "recent";
  const label = nextMode === "tree" ? "View as tree" : "View as recent list";
  const Icon = nextMode === "tree" ? ListTree : List;
  return (
    <button
      type="button"
      data-testid="memory-view-toggle"
      data-next-mode={nextMode}
      aria-label={label}
      title={label}
      onClick={() => onChange(nextMode)}
      className={cn(
        "inline-flex shrink-0 items-center justify-center border-0! bg-transparent! p-0! text-[var(--app-panel-ink-muted,var(--muted-foreground))]! [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none! hover:bg-foreground/[0.06]! hover:text-[var(--app-panel-ink,var(--foreground))]!",
        compact ? "size-[22px] -mr-1 rounded-[5px]" : "size-7 -my-1 -mr-1.5 rounded-[6px]",
      )}
    >
      <Icon className={compact ? "size-3.5" : "size-4"} aria-hidden="true" />
    </button>
  );
}

function PageDiscussionCount({ open, unread, compact = false }: { open: number; unread: number; compact?: boolean }) {
  const label = `${open} open discussion${open === 1 ? "" : "s"}${unread > 0 ? `, ${unread} with unread replies` : ""}`;
  return unread > 0 ? (
    <span className={cn("app-page-row-discussions flex shrink-0 items-center", !compact && "px-0.5")} data-testid="page-tree-discussions" aria-label={label}>
      <CountPill count={open} title={label} />
    </span>
  ) : (
    <span
      className={cn(
        "app-page-row-discussions app-page-row-discussions-read flex shrink-0 items-center tabular-nums text-[var(--app-panel-ink-faint,var(--muted-foreground))]!",
        compact ? "gap-0.5 text-[11.3px]! leading-[16px]! font-[520]!" : "gap-1 px-0.5 text-xs! font-medium!",
      )}
      data-testid="page-tree-discussions" title={label} aria-label={label}
    >
      <MessageSquare className={compact ? "size-3" : "size-3.5"} aria-hidden="true" />{open}
    </span>
  );
}

interface PageRowCallbacks {
  selectedPageId: string | null;
  onSelect: (pageId: string) => void;
  onPrefetch: (pageId: string) => void;
  onPointerDownPage?: (pageId: string) => void;
  onPointerLeavePage?: (pageId: string) => void;
  compact?: boolean;
  linkedPageIds?: ReadonlySet<string>;
}

const PageListItem = memo(function PageListItem({
  page, activity, depth = 0, flat = false, open = false, expandHidden = true, labelRef,
  onToggle = NOOP_TOGGLE, drag, parentTitle = null, breadcrumb, showParentTag = false,
  selectedPageId, onSelect, onPrefetch, onPointerDownPage, onPointerLeavePage,
  compact = false, linkedPageIds, children,
}: PageRowCallbacks & {
  page: PageSummary;
  activity: PageTreeActivities | undefined;
  depth?: number;
  flat?: boolean;
  open?: boolean;
  expandHidden?: boolean;
  labelRef?: Ref<HTMLButtonElement>;
  onToggle?: () => void;
  drag?: ReturnType<typeof usePageRowDrag>;
  parentTitle?: string | null;
  breadcrumb?: string;
  showParentTag?: boolean;
  children?: ReactNode;
}) {
  const discussions = activity?.discussions.get(page.pageId);
  const unread = typeof page.readRevision === "number" ? Math.max(0, page.headRevision - page.readRevision) : 0;
  const hasUnread = unread > 0;
  const isSelected = page.pageId === selectedPageId;
  const isLinkedPeer = Boolean(linkedPageIds?.has(page.pageId)) && !isSelected;
  const metaDescriptor = describePageRowMeta(page, discussions, { parentTitle });
  const freshDot = hasUnread ? (
    <span
      data-testid="memory-updated-dot"
      aria-label="Recently updated"
      title={`${unread} changes since you read this page`}
      className="size-1.5 shrink-0 rounded-full bg-[var(--m-ink-attention,var(--accent))]"
    />
  ) : null;
  const linkedIcon = isLinkedPeer
    ? <ArrowUpRight
      className="size-3 shrink-0 text-[var(--m-ink-attention,oklch(0.44_0.12_64))]"
      aria-label="Linked to open flow"
    />
    : null;
  const restrictedIcon = page.accessMode === "restricted" ? <Lock className="size-3 shrink-0 text-muted-foreground" /> : null;
  const dragProps = drag ? drag.bind(page.pageId, page.canEdit) : undefined;
  const compactOutline = compact && !flat;

  return (
    <li>
      <PageTreeRow
        depth={depth} flat={flat} selected={isSelected} open={open} pageId={page.pageId}
        compact={compact} linkedPeer={isLinkedPeer}
        drop={drag?.hint?.lineId === page.pageId ? drag.hint.edge : null}
        dragging={drag?.draggingId === page.pageId}
        onToggle={onToggle} expandHidden={expandHidden}
      >
        <button
          type="button"
          ref={labelRef}
          aria-current={isSelected ? "page" : undefined}
          title={flat && breadcrumb && breadcrumb !== page.title ? breadcrumb : undefined}
          className={cn(
            "flex min-w-0 flex-1 text-left",
            compactOutline ? "app-unified-memory-btn items-center gap-1.5" : "flex-col",
            drag && page.canEdit && "cursor-grab",
          )}
          {...dragProps}
          onClick={() => onSelect(page.pageId)}
          onPointerEnter={(event) => { if (event.pointerType !== "touch") onPrefetch(page.pageId); }}
          onPointerLeave={() => onPointerLeavePage?.(page.pageId)}
          onPointerDown={(event) => {
            dragProps?.onPointerDown?.(event);
            if (event.pointerType !== "touch" && event.button === 0) onPointerDownPage?.(page.pageId);
          }}
          onFocus={() => onPrefetch(page.pageId)}
        >
          {compactOutline ? (
            <>
              <span className={cn(
                "app-page-row-title min-w-0 flex-1 truncate leading-[19px]",
                depth === 0
                  ? "[font-family:var(--font-heading-family)] text-[13.4px] font-[610] text-[var(--app-panel-ink,var(--foreground))]"
                  : "text-[13px] font-[460] text-[color-mix(in_oklch,var(--app-panel-ink,var(--foreground))_86%,var(--app-panel-list,transparent))]",
                isSelected && "font-[640]! text-[var(--app-panel-ink,var(--foreground))]!",
                isLinkedPeer && "font-[610]! text-[oklch(0.37_0.10_62)]!",
              )}>
                {page.title}
              </span>
              {linkedIcon}
              {restrictedIcon}
              {freshDot}
            </>
          ) : (
            <>
              <span className={cn("app-page-row-title-line flex min-w-0 items-center", compact ? "relative gap-1.5" : "gap-2")}>
                {compact ? (
                  hasUnread && (
                    <span
                      data-testid="memory-updated-dot"
                      aria-hidden="true"
                      title={`${unread} changes since you read this page`}
                      className="pointer-events-none absolute top-1/2 -left-[15.5px] size-[5.5px] -translate-y-1/2 rounded-full bg-[var(--m-ink-attention,oklch(0.53_0.135_65))]"
                    />
                  )
                ) : (
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span className={cn(
                  "app-page-row-title app-list-row-title min-w-0 truncate",
                  compact && "[font-family:var(--font-heading-family)]",
                  compact && hasUnread && "font-[630]!",
                  compact && isSelected && "font-[650]! text-[var(--app-panel-ink,var(--foreground))]!",
                  compact && isLinkedPeer && "font-[610]! text-[oklch(0.37_0.10_62)]!",
                )}>
                  {page.title}
                </span>
                {showParentTag && parentTitle && (
                  <span className={cn(
                    "shrink-0 truncate font-[450]! text-[var(--app-panel-ink-faint,var(--muted-foreground))]!",
                    compact ? "max-w-[36%] text-[11px]!" : "max-w-[32%] text-xs!",
                  )}>
                    · {parentTitle}
                  </span>
                )}
                {compact ? linkedIcon : freshDot}
                {restrictedIcon}
                <span
                  data-testid={compact ? "memory-row-time" : undefined}
                  className={compact
                    ? "ml-auto shrink-0 pl-1.5 [font-family:var(--font-heading-family)] text-[11.3px]! leading-[16px]! font-[540]! whitespace-nowrap tabular-nums text-[var(--app-panel-ink-faint,var(--muted-foreground))]!"
                    : "app-channel-row-time ml-auto shrink-0 pl-2"}
                >
                  {mobileChatTimeLabel(pageActivityAt(page, discussions))}
                </span>
              </span>
              <span className={cn("flex min-w-0 items-center gap-1.5", compact ? "h-[17px]" : "app-page-row-meta-line")}>
                <span className="app-list-row-meta min-w-0 flex-1 truncate">
                  <PageRowMetaContent descriptor={metaDescriptor} />
                </span>
                {discussions && discussions.open > 0 && <PageDiscussionCount
                  open={discussions.open}
                  unread={discussions.unread}
                  compact={compact}
                />}
                {!compact && hasUnread && <CountPill
                  count={unread}
                  title="Changes since you read this page"
                  className="shrink-0"
                />}
              </span>
            </>
          )}
        </button>
        {compactOutline && discussions && discussions.open > 0 && <PageDiscussionCount open={discussions.open} unread={discussions.unread} />}
      </PageTreeRow>
      {children}
    </li>
  );
});

interface TreeLocation {
  path: readonly PageSummary[];
  key: string;
  request?: { pageId: string } | null;
}

function TreeNode({ page, childrenOf, activity, depth, drag, location, ...callbacks }: PageRowCallbacks & {
  location: TreeLocation;
  page: PageSummary;
  childrenOf: Map<string | null, PageSummary[]>;
  activity: PageTreeActivities | undefined;
  depth: number;
  drag?: ReturnType<typeof usePageRowDrag>;
}) {
  const children = childrenOf.get(page.pageId) ?? [];
  const [open, setOpen] = useState(true);
  const selected = callbacks.selectedPageId === page.pageId;
  const ancestor = !selected && location.path[depth]?.pageId === page.pageId;
  const label = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (ancestor) setOpen(true);
    if (!selected) return;
    const row = label.current?.closest<HTMLElement>("[data-page-id]");
    const viewport = row?.closest<HTMLElement>(".app-material-scroll-viewport");
    if (!row || !viewport) return;
    const rect = row.getBoundingClientRect();
    const box = viewport.getBoundingClientRect();
    if (rect.top < box.top || rect.bottom > box.bottom) {
      viewport.scrollTop += rect.top - box.top - (viewport.clientHeight - rect.height) / 2;
    }
  }, [ancestor, selected, location.key, location.request]);
  return (
    <PageListItem
      page={page} activity={activity} depth={depth} labelRef={label} open={open}
      expandHidden={children.length === 0} onToggle={() => setOpen((v) => !v)} drag={drag} {...callbacks}
    >
      {open && children.length > 0 && (
        <ul>
          {children.map((child) => (
            <TreeNode key={child.pageId} page={child} childrenOf={childrenOf} activity={activity} depth={depth + 1}
              drag={drag} location={location} {...callbacks} />
          ))}
        </ul>
      )}
    </PageListItem>
  );
}

function useTreeOverviewSummary(
  spaceId: string | null, token: string, channels: readonly ChannelSnapshot[],
  pages: readonly PageSummary[] | undefined, enabled = true,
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

export function OverviewRowBody({ left, selected, onOpen, className }: {
  left: { changed: number; needs: number; problems: number } | null;
  selected: boolean;
  onOpen: () => void;
  className?: string;
}) {
  const parts = left ? ([
    { key: "changed", count: left.changed, text: `${left.changed} changed`, attention: false },
    { key: "needs", count: left.needs, text: `${left.needs} need you`, attention: true },
    {
      key: "problems",
      count: left.problems,
      text: `${left.problems} ${left.problems === 1 ? "problem" : "problems"}`,
      attention: true,
    },
  ].filter((p) => p.count > 0)) : [];
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      data-testid="page-overview-row"
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpen();
      } }}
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
          <Fragment key={part.key}>
            {idx > 0 && " · "}
            <span className={part.attention ? "font-[620] text-[var(--m-ink-attention,oklch(0.44_0.12_64))]" : undefined}>{part.text}</span>
          </Fragment>
        )) : "All caught up"}
      </span>
    </div>
  );
}

export const overviewRowVisible = userSpaceLocalState("overview-row", (value) => (typeof value === "boolean" ? value : undefined));

export function StartupOverviewRow() {
  return (
    <div className="shrink-0" inert>
      <OverviewRowBody
        left={null}
        selected={false}
        onOpen={() => {}}
        className="app-unified-overview-row [--app-overview-row-start:18px]"
      />
    </div>
  );
}

/** Shared Overview entry for both the unified desktop sidebar and phone Flow list. */
function OverviewEntrySurface({
  mode, spaceId, token, channels, selected = false, enabled = true, onOpen,
}: {
  mode: "desktop" | "mobile";
  spaceId: string | null;
  token: string;
  channels: readonly ChannelSnapshot[];
  selected?: boolean;
  enabled?: boolean;
  onOpen: () => void;
}) {
  const paneActive = useAnimationActivity();
  const tree = usePageTree(spaceId, token, { live: paneActive, enabled });
  const {
    roots,
    overview,
    waitingRequests,
    left,
  } = useTreeOverviewSummary(spaceId, token, channels, tree.data, enabled);
  const { user } = useAuth();
  const userId = user?.id;
  const visible = roots.length > 0;
  useEffect(() => {
    if (mode === "desktop" && tree.data) overviewRowVisible.write({ userId, spaceId }, visible);
  }, [mode, spaceId, userId, tree.data, visible]);

  if (mode === "mobile") {
    if (!enabled || !spaceId || !visible) return null;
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
  if (!tree.data && tree.isPending) {
    return overviewRowVisible.read({ userId, spaceId }) === false ? null : <StartupOverviewRow />;
  }
  if (!visible) return null;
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

export function UnifiedOverviewEntry(props: {
  spaceId: string | null;
  token: string;
  channels: readonly ChannelSnapshot[];
  selected: boolean;
  onOpen: () => void;
}) {
  return <OverviewEntrySurface mode="desktop" {...props} />;
}

export function MobileFlowOverviewEntry(props: {
  spaceId: string | null;
  token: string;
  channels: readonly ChannelSnapshot[];
  enabled?: boolean;
  onOpen: () => void;
}) {
  return <OverviewEntrySurface mode="mobile" {...props} />;
}

export function MemorySectionHeader({ children }: { children?: ReactNode }) {
  return (
    <div
      className="flex h-[30px] shrink-0 items-center gap-1.5 rounded-none bg-[oklch(0.26_0.03_58/0.068)] px-[18px] text-[var(--app-panel-ink,var(--foreground))]"
      data-testid="memory-section-header"
    >
      <Layers className="size-[14.5px] shrink-0 text-[var(--app-panel-ink-muted,var(--muted-foreground))]" aria-hidden="true" />
      <span className="[font-family:var(--font-heading-family)] text-[13.2px] font-[780] tracking-[-0.01em]">Memory</span>
      {children}
    </div>
  );
}

export function PageTreePanel({
  spaceId, reveal, token, selectedPageId, onSelectPage, channels, onStartFlow,
  layout = "sidebar", create, embedded = false, active = true, hideOverview = false,
  linkedPageIds, selectedChannelId, onOpenDreamFlow, dreamOpening = false,
}: {
  spaceId: string | null;
  token: string;
  selectedPageId: string | null;
  reveal?: { pageId: string } | null;
  onSelectPage: (pageId: string, options?: { readonly fromRecent?: boolean; readonly headRevision?: number }) => void;
  channels: readonly ChannelSnapshot[];
  onStartFlow?: () => void;
  create?: ReactNode;
  layout?: "sidebar" | "phone";
  embedded?: boolean;
  active?: boolean;
  hideOverview?: boolean;
  linkedPageIds?: ReadonlySet<string>;
  selectedChannelId?: string | null;
  onOpenDreamFlow?: () => void;
  dreamOpening?: boolean;
}) {
  const paneActive = useAnimationActivity();
  const [viewMode, setViewMode] = useState<MemoryListMode>(DEFAULT_MEMORY_LIST_MODE);
  useScopedLayoutEffect("visit", "memory-list-mode-hydrate", () => { setViewMode(readMemoryListMode()); }, []);
  useLayoutEffect(() => { if (reveal) setViewMode("tree"); }, [reveal]);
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
  const byId = useMemo(() => new Map(tree.data?.map((p) => [p.pageId, p])), [tree.data]);
  const duplicateTitles = useMemo(() => duplicatePageTitleSet(tree.data ?? []), [tree.data]);

  const hoverPrefetchTimerRef = useRef<{ readonly pageId: string; readonly timer: ReturnType<typeof setTimeout> } | null>(null);
  const clearHoverPrefetchTimer = useCallback(() => {
    if (hoverPrefetchTimerRef.current) {
      clearTimeout(hoverPrefetchTimerRef.current.timer);
      hoverPrefetchTimerRef.current = null;
    }
  }, []);
  useEffect(() => clearHoverPrefetchTimer, [clearHoverPrefetchTimer]);

  const prefetchNow = useCallback((pageId: string) => {
    if (!canPrefetchPageTree(spaceId, token) || !spaceId || isVirtualPageId(pageId)) return;
    preloadPageChunks();
    documentSessionPool?.prewarmDocument(pageId);
    const summary = tree.data?.find((p) => p.pageId === pageId);
    const headQuery = pageDocumentQuery(userId, spaceId, pageId, token, summary?.headRevision);
    void hydrateCachedPageDocument(queryClient, userId, spaceId, pageId, summary?.headRevision);
    void queryClient.prefetchQuery(headQuery).then(() => {
      documentSessionPool?.pool.warmParsedDoc(queryClient.getQueryData<{ body?: string }>(headQuery.queryKey)?.body);
    });
    void queryClient.prefetchQuery(pageLinksQuery(userId, spaceId, pageId, token));
    if (viewMode === "recent" && summary && summary.headRevision > 1) {
      const { baselineRevision } = resolveRecentDiffBaselineRevision({
        headRevision: summary.headRevision,
        visitSince: summary.readRevision,
      });
      if (baselineRevision !== null) {
        void hydrateCachedPageRevisionBody(queryClient, userId, spaceId, pageId, baselineRevision);
        const baselineOptions = pageRecentDiffBaselinePrefetchOptions(userId, spaceId, pageId, token, baselineRevision);
        void queryClient.prefetchQuery(baselineOptions).then(() => {
          documentSessionPool?.pool.warmParsedDoc(queryClient.getQueryData<string>(baselineOptions.queryKey));
        });
      }
    }
  }, [documentSessionPool, queryClient, spaceId, token, tree.data, userId, viewMode]);

  useEffect(() => subscribeNativeThermalState((state) => {
    if (state.lowPowerMode || state.thermalState !== "nominal") clearHoverPrefetchTimer();
  }), [clearHoverPrefetchTimer]);

  const prefetch = useCallback((pageId: string) => {
    clearHoverPrefetchTimer();
    if (isUnderThermalPressure()) return;
    hoverPrefetchTimerRef.current = {
      pageId,
      timer: setTimeout(() => {
        hoverPrefetchTimerRef.current = null;
        prefetchNow(pageId);
      }, HOVER_PREFETCH_DWELL_MS),
    };
  }, [clearHoverPrefetchTimer, prefetchNow]);

  const prewarmImmediate = useCallback((pageId: string) => {
    clearHoverPrefetchTimer();
    if (!canPrefetchPageTree(spaceId, token) || !spaceId || isVirtualPageId(pageId)) return;
    documentSessionPool?.prewarmDocument(pageId, { immediate: true });
    prefetchNow(pageId);
  }, [clearHoverPrefetchTimer, documentSessionPool, prefetchNow, spaceId, token]);

  const cancelHoverPrewarm = useCallback((pageId: string) => {
    if (hoverPrefetchTimerRef.current?.pageId === pageId) clearHoverPrefetchTimer();
    documentSessionPool?.cancelPrewarm(pageId);
  }, [clearHoverPrefetchTimer, documentSessionPool]);

  const budget = PREFETCH_BUDGET[layout];
  useScopedEffect("visit", "page-tree-prefetch", (scope) => {
    if (!paneActive || !canPrefetchPageTree(spaceId, token) || !spaceId || !tree.data?.length || !canPrefetchInBackground()) return;
    const pages = (viewMode === "recent" ? recentPages : tree.data).slice(0, budget.pages);
    scope.timeout(() => {
      if (!canPrefetchInBackground()) return;
      void scope.run(async (signal) => {
        for (let i = 0; i < pages.length && !signal.aborted; i += budget.batch) {
          if (!canPrefetchInBackground()) break;
          await Promise.all(pages.slice(i, i + budget.batch).map(async (p, batchOffset) => {
            const index = i + batchOffset;
            const headQuery = pageDocumentQuery(userId, spaceId, p.pageId, token, p.headRevision);
            const tasks: Promise<unknown>[] = [queryClient.prefetchQuery(headQuery)];
            const baselineRevision = viewMode === "recent" && index < budget.baseline
              ? resolveRecentDiffBaselineRevision({
                headRevision: p.headRevision,
                visitSince: p.readRevision,
              }).baselineRevision
              : null;
            if (baselineRevision !== null) {
              tasks.push(queryClient.prefetchQuery(pageRecentDiffBaselinePrefetchOptions(userId, spaceId, p.pageId, token, baselineRevision)));
            }
            await Promise.all(tasks);
            if (!signal.aborted && viewMode === "recent" && index < budget.preparse && canPrefetchInBackground()) {
              documentSessionPool?.pool.warmParsedDoc(queryClient.getQueryData<{ body?: string }>(headQuery.queryKey)?.body);
              if (baselineRevision !== null) {
                documentSessionPool?.pool.warmParsedDoc(queryClient.getQueryData<string>(pageRevisionBodyQueryKey(userId, spaceId, p.pageId, baselineRevision)));
              }
            }
          }));
        }
      });
    }, budget.delayMs);
  }, [budget, documentSessionPool, paneActive, queryClient, recentPages, spaceId, token, tree.data, userId, viewMode]);

  const moveMutation = useMovePage(spaceId, token);
  const moveError = moveMutation.error ? userErrorMessage(moveMutation.error, "Couldn't move this page") : null;
  const drag = usePageRowDrag(tree.data ?? [], (pageId, drop) => {
    if (canPrefetchPageTree(spaceId, token)) moveMutation.mutate({ pageId, drop, optimistic: true });
  });

  const { childrenOf, roots, left } = useTreeOverviewSummary(spaceId, token, channels, tree.data, !hideOverview && layout !== "phone");
  const forReader = (left ? left.needs + left.problems + left.changed : 0) > 0;
  const inset = "px-[var(--app-list-row-start)]";
  const highlightedPageId = active ? selectedPageId : null;
  const path = pagePath(byId, highlightedPageId);
  const location = {
    path,
    key: JSON.stringify(path.map((item) => [item.pageId, item.position])),
    request: reveal,
  };
  const sharedRowProps = {
    selectedPageId: highlightedPageId, onPrefetch: prefetch, onPointerDownPage: prewarmImmediate,
    onPointerLeavePage: cancelHoverPrewarm, compact: embedded, linkedPageIds,
  };
  const headerActions = (compact: boolean) => (
    <div className={cn("flex items-center", compact ? "ml-auto shrink-0 gap-1" : "gap-1.5")}>
      {roots.length > 0 && onOpenDreamFlow && (
        <MemoryDreamHeaderButton
          spaceId={spaceId} channels={channels} selectedChannelId={selectedChannelId}
          opening={dreamOpening} compact={compact} onOpen={onOpenDreamFlow}
        />
      )}
      <MemoryViewToggle mode={viewMode} onChange={handleViewModeChange} compact={compact} />
    </div>
  );

  const listBody = (
    <>
      {tree.isLoading && (
        <PageListSkeleton
          label="Loading memory" rows={embedded ? 3 : 6} embedded={embedded} flat={viewMode === "recent"}
          includeOverview={!embedded && layout !== "phone" && !hideOverview}
        />
      )}
      {tree.isError && (
        <div className={`${inset} py-2`}>
          <ErrorSlip
            density="compact"
            message="Memory is unavailable."
            onRetry={() => void tree.refetch()}
          />
        </div>
      )}
      {tree.data && roots.length === 0 && (
        <div className={`${inset} py-3 text-sm text-muted-foreground`} data-testid="memory-empty-state">
          <p>Memory grows from your flows.</p>
          {onStartFlow && <Button
            className="mt-2"
            size="sm"
            variant="outline"
            onClick={onStartFlow}
          >Start a flow</Button>}
        </div>
      )}
      {roots.length > 0 && !hideOverview && layout !== "phone" && (
        <section data-testid="page-overview-entry">
          {!embedded && (
            <ListSectionHeading
              label={forReader || !left ? OVERVIEW_AWAY_LABEL : "Up to date"}
              mark={(left ? left.needs + left.problems : 0) > 0 ? {
                icon: Clock,
                tone: "attention",
              } : {
                icon: left && !forReader ? Check : Clock,
                tone: "plain",
              }}
            />
          )}
          <ul>
            <li>
              <OverviewRowBody left={left} onOpen={() => onSelectPage(OVERVIEW_PAGE_ID)}
                selected={active && (selectedPageId === OVERVIEW_PAGE_ID || selectedPageId === null)} />
            </li>
          </ul>
        </section>
      )}
      {roots.length > 0 && !embedded && (
        <ListSectionHeading
          label="Memory"
          mark={{ icon: Layers, tone: "primary" }}
          trailing={headerActions(false)}
        />
      )}
      {moveError && (
        <div className={`${inset} py-1.5`}>
          <ErrorSlip density="compact" message={moveError} onDismiss={() => moveMutation.reset()} />
        </div>
      )}
      {viewMode === "recent" ? (
        <ul>
          {recentPages.map((page) => {
            const trail = pagePath(byId, page.pageId);
            return (
              <PageListItem
                key={page.pageId} page={page} activity={activity} flat
                parentTitle={trail.at(-2)?.title ?? null} breadcrumb={pathLabel(trail)}
                showParentTag={duplicateTitles.has(page.title.trim().toLowerCase())}
                onSelect={(id) => onSelectPage(id, { fromRecent: true, headRevision: page.headRevision })}
                {...sharedRowProps}
              />
            );
          })}
        </ul>
      ) : (
        <ul>
          {roots.map((page) => (
            <TreeNode
              key={page.pageId} page={page} childrenOf={childrenOf} activity={activity} depth={0}
              location={location} onSelect={onSelectPage} drag={layout === "phone" ? undefined : drag}
              {...sharedRowProps}
            />
          ))}
        </ul>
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
        <MemorySectionHeader>{headerActions(true)}</MemorySectionHeader>
        <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto">
          <div className="app-material-scroll-content min-h-full pb-5">{listBody}</div>
        </div>
      </section>
    );
  }

  const contents = <div className="min-h-0 flex-1 overflow-y-auto pb-4">{listBody}</div>;

  return layout === "phone" ? (
    <div className="app-mobile-chat-pane app-mobile-page-list-pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-testid="page-list" data-memory-view={viewMode}>
      <div className="app-material-scroll-viewport flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-x-none overscroll-y-contain touch-pan-y">
        <div className="app-mobile-page-list app-material-scroll-content min-h-full w-full max-w-full shrink-0 overflow-x-hidden pb-4 text-base">{listBody}</div>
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
