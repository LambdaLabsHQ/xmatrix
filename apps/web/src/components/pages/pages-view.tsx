"use client";
import { automaticConversationName, channelPresenceInstances, pageReferenceToken, pageTitleLine,
  type AgentInvocationSelection } from "@xmatrix/protocol";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { PageDocBlock } from "@xmatrix/protocol/page-document";
import {
  faceOfSender, isLiveAgentStatus, pageAuthorColor, pageAuthorLabel,
  type FaceOf, type ChannelSnapshot, type LiveChannel, type PageAuthor, type PageConversation, type PageLink, type SpaceMember,
} from "@xmatrix/protocol";
import {
  Check, ChevronLeft, Clock, Files, FileText, History, LayoutDashboard, Lock, MessageSquare, Play, Plus, Share, Trash2, Undo2, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { noticeClass } from "@/components/ui/status-tone";
import { actionClass } from "@/components/ui/action-tone";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import {
  PageLiveSession, pageApi, pageChildren,
  type PageLinkAnchor, type PagePresenceState, type PageRevisionMoment, type PageSummary, type PageTreeActivity,
  type PageTreeAgent,
} from "@/lib/pages/page-client";
import type { PageBlameSource } from "./page-blame";
import { cn } from "@/lib/utils";
import { PageDocumentSkeleton, PageListSkeleton } from "@/components/dashboard/view-skeletons";
import { CountPill } from "@/components/dashboard/count-pill";
import { Face } from "@/components/dashboard/face";
import { MobileInlineActions } from "@/components/dashboard/mobile-inline-actions";
import { useMessageReferenceCatalog } from "@/components/dashboard/message-reference-catalog";
import { useRealtimeChannelsSelection } from "@/components/dashboard/realtime-channels";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { pagesViewPath } from "@/components/dashboard/workspace-shell-navigation";
import type {
  CursorPresence, Discussion, HeadingActions, PageCompletion, PageSectionActions, SectionNote,
  SuggestionControl,
} from "./page-editor";
import {
  ConversationList, DeletePageDialog, PageChangeMark, PageDialog, PagePens, PageScrollMarks, ShareDialog, type PagePen, type PresentPerson, type PageScrollMark,
} from "./page-chrome";
import { PageMargin, PageOffscreenCard, type MarginWriter, type OffscreenEntry } from "./page-margin";
import type { PageSessionChanges } from "./page-session-changes";
import { PageSessionChangesList, PageUndoNotice, useSessionChanges } from "./page-session-changes-panel";
import { PagePhoneDock } from "./page-phone-dock";
import { PageHistoryBar, PageHistoryDocument, PageHistoryRail, PageRewindColumn, PageRewindDock, usePageHistory } from "./page-history";
import { PageReplayStage } from "./page-replay";
import { usePageVisit } from "./page-visit";
import type { SuggestionsReport } from "./page-suggestions";
import { usePageSuggestions } from "./use-page-suggestions";
import { PageWriteWith } from "./page-write-with";
import { useOnboardingCopy } from "@/lib/onboarding-locale";
import { usePageWriters } from "./page-writers";
import {
  anchorTop, listedAgents, marginConversations, sectionConversationCounts, withOpenConversation, type LiveConversation,
} from "./page-margin-model";
import { formatRelativeAge, mobileChatTimeLabel } from "@/components/dashboard/time-display";
import { ListSectionHeading } from "@/components/dashboard/list-section-heading";
import { InlineRowPreview } from "@/components/dashboard/inline-row-preview";
import { OVERVIEW_AWAY_LABEL, OVERVIEW_PAGE_ID, OVERVIEW_TITLE } from "./page-overview-model";
import { PageOverviewView, PhoneOverviewEntry, overviewLeft, usePageOverview, useWaitingRequests, type PageOverviewProps } from "./page-overview";
import {
  discussionQuote, discussionTitle, quotedMessage, type DiscussionQuote,
} from "@/components/dashboard/selection-discussion";
import { refetchUnlessHumanPush } from "@/components/dashboard/workspace-resource-push";
import { PageMigrationReview, usePageMigration } from "./page-migration-review";
import { commentBody, commentTaker } from "./page-comment";
import type { PageCommentComposerContext } from "./page-comment-box";
import { instanceCall, pageInstances, type PageInstance } from "./page-instances";
import { NEW_PAGE_ID, NEW_PAGE_TITLE, type PageCreation } from "./page-creation";
import { PageTreeRow } from "./page-tree-row";
import { usePageRowDrag } from "./page-tree-drag";
import { pageTreeAfterDrop, type PageDrop } from "./page-tree-move";
import { pageMentions, type PageReferenceTargets } from "./page-reference-chips";
import type { PageSummons } from "./page-mention-summons";
import type { PageEditOpening } from "@/components/dashboard/page-edit-cards";
import { usePageSummons, type PageSummon } from "./page-summon-store";
import { PageFind } from "./page-find";
import { avatarImageSrc } from "@/components/dashboard/identity-avatar";
import { UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";
import { appAddressOrigin } from "@/lib/app-address";

// The native shell also imports this module for its list screens. The editor
// (ProseMirror and the page document) belongs to an open document, not to the cold-start list dependency graph.
const PageEditor = dynamic(() => import("./page-editor").then((module) => module.PageEditor), {
  ssr: false,
  loading: () => null,
});
// Until the editor is drawn, the page shows its prefetched document as the editor will draw it.
const PageDocumentStatic = dynamic(() => import("./page-document-static").then((module) => module.PageDocumentStatic), {
  ssr: false,
  loading: () => null,
});

/** The page's name as its document has it: the first top-level heading, wherever it stands. */
function documentTitle(blocks: PageDocBlock[], markdown: string | undefined): string | null {
  if (blocks.length > 0) return blocks.find((block) => block.depth === 1)?.title.trim() || null;
  return pageTitleLine(markdown ?? "")?.title || null;
}

/**
 * Pages (docs/design/pages-and-conversations.md): the Space's living documents.
 * The tree is how the organization is read; each page is co-edited live by
 * people and Agents, with who is on each section shown beside it.
 */

const PAGE_SERVER_OUTDATED_NOTICE = "Live editing is being updated; the page will open for editing in a moment.";

export function usePageTree(spaceId: string | null, token: string, options: { live?: boolean } = {}) {
  const { user } = useAuth();
  const live = options.live !== false;
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-tree", [spaceId]),
    enabled: Boolean(spaceId && token && user?.id), staleTime: 5_000, ...(live ? { refetchInterval: 30_000 } : {}),
    queryFn: ({ signal }) => pageApi.tree(spaceId!, token, signal).then((result) => result.pages),
  });
}

interface PageTreeActivities {
  /** The Agents reading or editing each page from a live Run. */
  agents: Map<string, PageTreeAgent[]>;
  /** Each page's open discussions, as this reader sees them. */
  discussions: Map<string, PageTreeActivity["discussions"]>;
}

function usePageAgents(spaceId: string | null, token: string, options: { live?: boolean } = {}) {
  const { user } = useAuth();
  const live = options.live !== false;
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-tree-agents", [spaceId]),
    enabled: Boolean(spaceId && token && user?.id), staleTime: 5_000, ...(live ? { refetchInterval: 15_000 } : {}),
    queryFn: ({ signal }) => pageApi.agents(spaceId!, token, signal).then((result): PageTreeActivities => ({
      agents: new Map(result.pages.map((page) => [page.pageId, page.agents])),
      discussions: new Map(result.pages.map((page) => [page.pageId, page.discussions])),
    })),
  });
}

const NO_ACTIVITY: PageTreeActivities = { agents: new Map(), discussions: new Map() };

/**
 * A page's open discussions beside its title, as Google Docs counts unresolved
 * comments. While one has replies this reader has not read, the count wears the
 * app's count chip, as a conversation's unread does; otherwise it stays faint.
 */
function PageDiscussionCount({ open, unread }: { open: number; unread: number }) {
  const label = `${open} open discussion${open === 1 ? "" : "s"}${unread > 0 ? `, ${unread} with unread replies` : ""}`;
  if (unread > 0) {
    return (
      <span className="app-page-row-discussions flex shrink-0 items-center px-0.5" data-testid="page-tree-discussions"
        aria-label={label}>
        <CountPill count={open} title={label} />
      </span>
    );
  }
  return (
    <span className="app-page-row-discussions app-page-row-discussions-read flex shrink-0 items-center gap-1 px-0.5 text-xs tabular-nums text-muted-foreground"
      data-testid="page-tree-discussions" title={label} aria-label={label}>
      <MessageSquare className="size-3.5" aria-hidden="true" />{open}
    </span>
  );
}

function names(agents: readonly PageTreeAgent[]): string {
  const unique = [...new Set(agents.map((agent) => agent.name))];
  return unique.length > 2 ? `${unique.slice(0, 2).join(", ")} +${unique.length - 2}` : unique.join(", ");
}

/**
 * A page row's second line, what is happening on the page: an Agent editing
 * it and where, else the newest reply in its open discussions, else how the
 * page stands (its summary), else who is reading it, else when it last
 * changed. Whoever is on the page is also drawn at the line's end, so a
 * summary is not given up for "reading".
 */
export function pageRowMeta(page: Pick<PageSummary, "updatedAt" | "summary" | "headRevision">, agents: readonly PageTreeAgent[],
  latest: PageTreeActivity["discussions"]["latest"] = null, now = Date.now()): ReactNode {
  const editing = agents.filter((agent) => agent.activity === "editing");
  if (editing.length > 0) {
    const sections = [...new Set(editing.map((agent) => agent.section).filter(Boolean))];
    return `${names(editing)} editing${sections.length === 1 ? ` · ${sections[0]}` : ""}`;
  }
  if (latest) return <>{latest.from.label}: <InlineRowPreview text={latest.bodyPreview} /></>;
  if (page.summary?.text && page.summary.revision === page.headRevision) return <InlineRowPreview text={page.summary.text} />;
  if (agents.length > 0) return `${names(agents)} reading`;
  const age = formatRelativeAge(page.updatedAt, now);
  return age ? `Edited ${age}` : "";
}

function TreeNode({ page, childrenOf, activity, depth, selectedPageId, onSelect, onPrefetch, onCreateChild, drag }: {
  page: PageSummary; childrenOf: Map<string | null, PageSummary[]>; activity: PageTreeActivities; depth: number;
  selectedPageId: string | null; onSelect: (pageId: string) => void; onPrefetch: (pageId: string) => void;
  /** Makes a page under this one, from the row itself. */
  onCreateChild?: (pageId: string) => void;
  drag: ReturnType<typeof usePageRowDrag>;
}) {
  const children = childrenOf.get(page.pageId) ?? [];
  const [open, setOpen] = useState(true);
  const selected = page.pageId === selectedPageId;
  const agents = activity.agents.get(page.pageId) ?? [];
  const discussions = activity.discussions.get(page.pageId);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actions = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!actionsOpen) return;
    const close = () => setActionsOpen(false);
    return listenForOverlayDismissal((event) => {
      if (!(event.target instanceof Node && actions.current?.contains(event.target))) close();
    }, close);
  }, [actionsOpen]);
  // Revisions the page has gained since this reader last had it on screen.
  const unread = typeof page.readRevision === "number" ? Math.max(0, page.headRevision - page.readRevision) : 0;
  return (
    <li>
      <PageTreeRow depth={depth} selected={selected} open={open} pageId={page.pageId}
        drop={drag.hint?.lineId === page.pageId ? drag.hint.edge : null}
        dragging={drag.draggingId === page.pageId}
        onToggle={() => setOpen((value) => !value)} expandHidden={children.length === 0}
        onLongPress={onCreateChild ? () => setActionsOpen(true) : undefined}>
        <button type="button" className={`flex min-w-0 flex-1 flex-col text-left${page.canEdit ? " cursor-grab" : ""}`}
          {...drag.bind(page.pageId, page.canEdit && page.pageId !== NEW_PAGE_ID)}
          onClick={() => onSelect(page.pageId)} onPointerEnter={() => onPrefetch(page.pageId)}
          onFocus={() => onPrefetch(page.pageId)}>
          <span className="app-page-row-title-line flex min-w-0 items-center gap-2">
            <FileText className="size-4 shrink-0 text-muted-foreground" />
            <span className="app-page-row-title app-list-row-title min-w-0 truncate">{page.title}</span>
            {page.accessMode === "restricted" && <Lock className="size-3 shrink-0 text-muted-foreground" />}
            <span className="app-channel-row-time ml-auto shrink-0 pl-2">{mobileChatTimeLabel(page.updatedAt)}</span>
          </span>
          <span className="app-page-row-meta-line flex min-w-0 items-center gap-1.5">
            <span className="app-list-row-meta min-w-0 flex-1 truncate">{pageRowMeta(page, agents, discussions?.latest)}</span>
            {agents.length > 0 && (
              <span className="app-channel-agent-avatars flex shrink-0 items-center -space-x-1.5 px-0.5" data-testid="page-tree-agents">
                {[...new Map(agents.map((agent) => [agent.name, agent])).values()].slice(0, 3).map((agent) => (
                  <Face key={agent.instanceId} of={{ kind: "agent", name: agent.name, harness: agent.harness ?? null, id: agent.instanceId }}
                    status={agent.status} size="sm" showKindBadge={false} className="app-channel-agent-avatar rounded-full" />
                ))}
              </span>
            )}
            {unread > 0 && <CountPill count={unread} title="Changes since you read this page" className="shrink-0" />}
          </span>
        </button>
        {discussions && discussions.open > 0 && <PageDiscussionCount open={discussions.open} unread={discussions.unread} />}
        {/* Shown while the row is hovered; a touch screen has no hover and long-presses the row instead. */}
        {onCreateChild && (
          <button type="button" aria-label="New sub-page" title="New sub-page"
            onClick={() => onCreateChild(page.pageId)}
            className="app-page-row-create flex size-4 shrink-0 items-center justify-center text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:hidden">
            <Plus className="size-4" />
          </button>
        )}
      </PageTreeRow>
      {actionsOpen && onCreateChild && (
        <div ref={actions}>
          <MobileInlineActions label={`Page actions for ${page.title}`} className="app-mobile-channel-inline-actions"
            actions={[{ key: "new-sub-page", icon: Plus, label: "New sub-page",
              onSelect: () => { setActionsOpen(false); onCreateChild(page.pageId); } }]} />
        </div>
      )}
      {open && children.length > 0 && (
        <ul>
          {children.map((child) => (
            <TreeNode key={child.pageId} page={child} childrenOf={childrenOf} activity={activity} depth={depth + 1}
              selectedPageId={selectedPageId} onSelect={onSelect} onPrefetch={onPrefetch} onCreateChild={onCreateChild}
              drag={drag} />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * The Overview's place in the list (docs/design/pages-overview.md §5): the list's own row, taller than a
 * page's, its name at a heading's size and what is left to handle at its end. It is not a card.
 */
function OverviewRow({ left, selected, onOpen }: { left: { changed: number; needs: number; problems: number } | null;
  selected: boolean; onOpen: () => void }) {
  // What changed leads: it is what the Overview is for. What waits follows. Each count says what it counts: a bare
  // number at the row's end said nothing of what it was a number of.
  const holds = left ? [left.changed > 0 && `${left.changed} changed`, left.needs > 0 && `${left.needs} need you`,
    left.problems > 0 && `${left.problems} ${left.problems === 1 ? "problem" : "problems"}`].filter(Boolean).join(" · ") : "";
  return (
    <li>
      <div role="button" tabIndex={0} onClick={onOpen} data-testid="page-overview-row"
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onOpen();
        }}
        className={cn("app-page-overview-row app-list-row flex min-w-0 cursor-pointer flex-col justify-center",
          selected && "app-page-row-selected")}>
        <span className="app-page-row-title-line flex min-w-0 items-center gap-2">
          <LayoutDashboard className="size-4 shrink-0" />
          <span className="app-list-row-title min-w-0 flex-1 truncate">{OVERVIEW_TITLE}</span>
        </span>
        <span className="app-list-row-meta truncate">{!left ? "\u00a0" : holds || "All caught up"}</span>
      </div>
    </li>
  );
}

/** The page tree, for the sidebar beside the Pages view. */
/**
 * A page's current document, as read over HTTP. It is what the page shows
 * until its live session has synced, so the tree prefetches it: opening a
 * page is then immediate, and the live editor takes over a moment later.
 */
export function pageDocumentQuery(userId: string | null, spaceId: string, pageId: string, token: string) {
  return {
    queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-document", [spaceId, pageId]),
    staleTime: 60_000,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      pageApi.read(spaceId, pageId, token, undefined, signal).then((result) => result.page),
  };
}

/**
 * A page's discussions with the conversations they name (its margin) and its section awareness. Their
 * keys do not carry the page's revision: the live session's commits invalidate them, so a page opens on
 * what was read ahead and keeps it on screen while it is read again.
 */
function pageLinksQuery(userId: string | null, spaceId: string, pageId: string, token: string) {
  return {
    queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-links", [spaceId, pageId]),
    staleTime: 10_000,
    queryFn: ({ signal }: { signal: AbortSignal }) => pageApi.links(spaceId, token, { pageId }, signal),
  };
}

const PAGE_REVISION_QUERIES = ["page-links", "page-programs", "page-awareness"];
// Co-writing commits arrive many a second; what they move beside the page is read again once they settle.
const REVISION_REFRESH_MS = 1_000;

// The editor and the preview are read ahead, so a page's first opening waits on neither.
function preloadPageChunks() {
  void import("./page-editor").catch(() => undefined);
  void import("./page-document-static").catch(() => undefined);
}

const PREFETCHED_PAGES = 40;
const PHONE_PREFETCHED_PAGES = 8;

export function PageTreePanel({ spaceId, token, selectedPageId, onSelectPage, channels, creation,
  layout = "sidebar", create }: {
  spaceId: string | null; token: string; selectedPageId: string | null; onSelectPage: (pageId: string) => void;
  /** The Space's conversations this client holds: what waits on the reader in them counts in the Overview's row. */
  channels: readonly ChannelSnapshot[];
  creation: PageCreation;
  /** The list's +, first under its name: a new page. */
  create?: ReactNode;
  /**
   * On a phone the tree is the Pages tab's list screen, in the same shell as
   * the Channels list; its + is the top bar's.
   */
  layout?: "sidebar" | "phone";
}) {
  const paneActive = useAnimationActivity();
  const tree = usePageTree(spaceId, token, { live: paneActive });
  const activity = usePageAgents(spaceId, token, { live: paneActive }).data ?? NO_ACTIVITY;
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const prefetch = useCallback((pageId: string) => {
    preloadPageChunks();
    if (!spaceId) return;
    void queryClient.prefetchQuery(pageDocumentQuery(userId, spaceId, pageId, token));
    // About to be opened: its margin is read with it.
    void queryClient.prefetchQuery(pageLinksQuery(userId, spaceId, pageId, token));
  }, [queryClient, spaceId, token, userId]);
  // The Space's pages are read ahead, a few at a time, so opening one does not wait on the network.
  const prefetchLimit = layout === "phone" ? PHONE_PREFETCHED_PAGES : PREFETCHED_PAGES;
  useEffect(() => {
    if (!paneActive) return;
    const pages = (tree.data ?? []).slice(0, prefetchLimit);
    let cancelled = false;
    void (async () => {
      for (let i = 0; i < pages.length && !cancelled; i += 4) {
        await Promise.all(pages.slice(i, i + 4).map((page) => spaceId
          ? queryClient.prefetchQuery(pageDocumentQuery(userId, spaceId, page.pageId, token)) : undefined));
      }
    })();
    return () => { cancelled = true; };
  }, [paneActive, prefetchLimit, queryClient, spaceId, token, tree.data, userId]);
  const childrenOf = useMemo(() => pageChildren(tree.data ?? []), [tree.data]);
  const roots = childrenOf.get(null) ?? [];
  const [moveError, setMoveError] = useState<string | null>(null);
  const movePage = useCallback(async (pageId: string, drop: PageDrop) => {
    if (!spaceId) return;
    setMoveError(null);
    const key = xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-tree", [spaceId]);
    const previous = queryClient.getQueryData<PageSummary[]>(key);
    if (previous) queryClient.setQueryData(key, pageTreeAfterDrop(previous, pageId, drop));
    try {
      const { page } = await pageApi.update(spaceId, pageId, token, drop);
      queryClient.setQueryData<PageSummary[]>(key, (current) => current?.map((item) => item.pageId === page.pageId
        ? { ...item, parentPageId: page.parentPageId, position: page.position, updatedAt: page.updatedAt } : item));
    } catch (error) {
      if (previous) queryClient.setQueryData(key, previous);
      setMoveError(userErrorMessage(error, "Couldn't move this page"));
    }
  }, [queryClient, spaceId, token, userId]);
  const drag = usePageRowDrag(tree.data ?? [], (pageId, drop) => void movePage(pageId, drop));
  // What the Overview holds for the reader, read again only when a page or what waits on them changes.
  const overview = usePageOverview(spaceId, token, roots.length > 0 ? tree.data : undefined);
  const waitingRequests = useWaitingRequests(roots.length > 0 ? spaceId : null, token, channels);
  const left = useMemo(() => overview.data && waitingRequests.data && tree.data
    ? overviewLeft(overview.data, waitingRequests.data, channels, tree.data, new Date()) : null,
  [channels, overview.data, tree.data, waitingRequests.data]);
  const toHandle = left ? left.needs + left.problems : 0;
  // The label is for the reader while anything there is: something changed since they looked, or something waits.
  const forReader = toHandle + (left?.changed ?? 0) > 0;

  // The tree's other lines start where its rows' content and its header do.
  const inset = "px-[var(--app-list-row-start)]";
  const contents = (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {tree.isLoading && <PageListSkeleton label="Loading pages" rows={6} />}
        {tree.isError && <p className={`${inset} text-sm text-destructive`}>Pages are unavailable.</p>}
        {tree.data && roots.length === 0 && (
          <div className={`${inset} py-4 text-sm text-muted-foreground`}>
            <p>No pages yet.</p>
            <Button className="mt-2" size="sm" variant="outline" onClick={() => void creation.create(null)}>
              Create the first page
            </Button>
          </div>
        )}
        {roots.length > 0 && (layout === "phone" ? (
          <PhoneOverviewEntry spaceId={spaceId} token={token} pages={tree.data ?? []} overview={overview.data}
            waitingRequests={waitingRequests.data} channels={channels} left={left} live={paneActive}
            onOpen={() => onSelectPage(OVERVIEW_PAGE_ID)} />
        ) : (
          <section data-testid="page-overview-entry">
            <ListSectionHeading label={forReader || !left ? OVERVIEW_AWAY_LABEL : "Up to date"}
              mark={toHandle > 0 ? { icon: Clock, tone: "attention" } : { icon: left && !forReader ? Check : Clock, tone: "plain" }} />
            <ul>
              <OverviewRow left={left} onOpen={() => onSelectPage(OVERVIEW_PAGE_ID)}
                selected={selectedPageId === OVERVIEW_PAGE_ID || selectedPageId === null} />
            </ul>
          </section>
        ))}
        {/* The list always meets the plank with a section's name, never a bare row. */}
        {roots.length > 0 && <ListSectionHeading label="All pages" mark={{ icon: Files, tone: "primary" }} />}
        {moveError && <p className={`${inset} text-sm text-destructive`}>{moveError}</p>}
        <ul>{roots.map((page) => (
          <TreeNode key={page.pageId} page={page} childrenOf={childrenOf} activity={activity} depth={0}
            selectedPageId={selectedPageId} onSelect={onSelectPage} onPrefetch={prefetch}
            onCreateChild={(pageId) => void creation.create(pageId)} drag={drag} />
        ))}</ul>
      </div>
    </>
  );
  if (layout === "phone") {
    return (
      <div className="app-mobile-chat-pane app-mobile-channel-list-pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        data-testid="page-list">
        <div className="app-material-scroll-viewport flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
          <div className="app-material-scroll-content app-mobile-page-list min-h-full shrink-0 pb-1 text-base">
            {contents}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="page-tree">
      <div className="app-band-header flex items-center px-5 pt-3 pb-2">
        <span className="text-xs font-black uppercase tracking-wide text-muted-foreground">Pages</span>
      </div>
      {create}
      {contents}
    </div>
  );
}

/** A page is restricted when it or any ancestor is. */
/** The new page + opened, as the page list would show it, until its first write makes it. */
function unmadePage(parentPageId: string | null): PageSummary {
  return { pageId: NEW_PAGE_ID, parentPageId, title: NEW_PAGE_TITLE, position: "", accessMode: "open", headRevision: 0,
    agentSuggestOnly: false, canEdit: true, updatedAt: "", publishedAt: null, governance: false };
}

function effectivelyRestricted(pageId: string, pages: readonly PageSummary[]): boolean {
  const byId = new Map(pages.map((page) => [page.pageId, page]));
  for (let page = byId.get(pageId), depth = 0; page && depth < 64;
    page = page.parentPageId ? byId.get(page.parentPageId) : undefined, depth++) {
    if (page.accessMode === "restricted") return true;
  }
  return false;
}

/** The live Run on the page whose Agent this awareness is, matched as the page tree matches them. */
function liveRunOf(state: PagePresenceState, agents: readonly PageTreeAgent[]): PageTreeAgent | undefined {
  const user = state.user;
  if (user?.kind !== "agent") return undefined;
  return agents.find((agent) => agent.conversationId === user.conversationId &&
    (agent.name === user.name || agent.name.startsWith(`${user.name}:`)));
}

/** How long a page may take to connect before it says it is connecting. */
const CONNECTING_SAID_AFTER_MS = 2_000;

function usePresence(session: PageLiveSession | null): Array<{ clientId: number; state: PagePresenceState }> {
  const [states, setStates] = useState<Array<{ clientId: number; state: PagePresenceState }>>([]);
  useEffect(() => {
    if (!session) return;
    const read = () => startTransition(() => setStates([...session.awareness.getStates().entries()]
      .filter(([clientId]) => clientId !== session.doc.clientID)
      .map(([clientId, state]) => ({ clientId, state: state as PagePresenceState }))
      .filter(({ state }) => Boolean(state?.user))));
    // This reader's own caret moves on every key; only others' presence is shown.
    const changed = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
      if ([...added, ...updated, ...removed].some((clientId) => clientId !== session.doc.clientID)) read();
    };
    read();
    session.awareness.on("change", changed);
    return () => session.awareness.off("change", changed);
  }, [session]);
  return states;
}


/** The Agents live in a conversation this client holds, from its member presence. */
/** The time now, renewed every second while `active`. */
function useTicking(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const sync = () => {
      if (!document.hidden) setNow(Date.now());
    };
    sync();
    const timer = window.setInterval(sync, 1000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [active]);
  return now;
}

function liveAgents(channel: LiveChannel | undefined): LiveConversation["agents"] {
  if (!channel?.presence) return undefined;
  return channelPresenceInstances(channel.presence).flatMap(instance => {
    if (!isLiveAgentStatus(instance.status)) return [];
    const name = instance.label || instance.agentName;
    // Its face is its vendor's mark, as on its card in the conversation.
    return [{ instanceId: instance.id, name, status: instance.status,
      face: { kind: "agent", name, harness: instance.registration.harness, id: instance.id } }];
  });
}

/** What an Agent co-writing live is doing, as its face at the edge says it (page-co-writer.ts). */
const CO_WRITER_DOING: Partial<Record<string, string>> = { thinking: "thinking", writing: "writing", waiting: "waiting for you" };

/** A duration as a face's tag says it: "19s", "2m". */
function briefDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m`;
}

/** Room at the bottom of a phone's page that its button and capsule cover, so a line there counts as out of view. */
const PEN_BOTTOM_ROOM = 110;
/** On a desktop only a face waiting at the bottom edge covers it. */
const DESKTOP_PEN_BOTTOM_ROOM = 44;

/** How long an Agent called to write shows on the page's button before its Run is on the page. */
const CALLED_SHOWS_MS = 3 * 60_000;

/** The document column at its narrowest beside the margin, plus the margin and the gap between them. */
const MARGIN_ROOM_PX = 640 + 24 + 320;

type PageDialogState =
  | "share"
  | "delete"
  | { kind: "conversations"; blockId: string | null }
  | { kind: "write" }
  | { kind: "agent"; key: string };

const NO_MEMBERS: readonly SpaceMember[] = [];

export function PagesView({ spaceId, token, selectedPageId, onSelectPage, onOpenSection, onPageDeleted, conversation, onSend, activeConversationId = null,
  renderConversation, onConversationDockChange, onCloseConversation, onExpandConversation, onOpenConversation,
  onConversationIntent, onResolveConversation, onDiscuss, canMigrate, layout = "desktop", focusSection = null, onReturnToMessage,
  creation, members = NO_MEMBERS, commentComposer }: {
  spaceId: string | null;
  /** What a comment's box completes from: the Space's Agents, conditions, apps, as a conversation's composer. */
  commentComposer?: PageCommentComposerContext;
  token: string;
  /** The Space's members, whom an `@` in a page names. */
  members?: readonly SpaceMember[];
  /** A made page, or NEW_PAGE_ID for the new page + opened, which its first write makes (page-creation.tsx). */
  selectedPageId: string | null;
  onSelectPage: (pageId: string) => void;
  /** Opens a page a reference in the text names, at its section when it names one. */
  onOpenSection: (pageId: string, blockId?: string | null) => void;
  onPageDeleted: () => void;
  /** What this client knows live about a conversation: the channel it holds, when it holds it. */
  conversation: (conversationId: string) => ChannelSnapshot | null;
  /** Sends a message in a conversation as its composer does; answers its stored id, or null when it was not confirmed. */
  onSend: (channel: ChannelSnapshot, body: string) => Promise<string | null>;
  /** The conversation open beside the page: in the margin at what it is about, or docked when there is no room. */
  activeConversationId?: string | null;
  /** The open conversation itself, the product's one conversation surface, for where the page shows it. */
  renderConversation?: (placement: "margin" | "dock") => ReactNode;
  /** Lets shell chrome follow the actual layout rather than inspect descendant DOM. */
  onConversationDockChange?: (docked: boolean) => void;
  /** Closes the open conversation, or gives it the whole window. */
  onCloseConversation?: () => void;
  onExpandConversation?: (conversationId: string) => void;
  /** Opens a conversation beside the page (pages-live-document.md §4.4). */
  /** Opens a conversation beside the page, at `at` when given. */
  onOpenConversation: (conversationId: string, at?: { messageId: string; sequence?: number }) => void;
  /** The reader rests on one of the page's conversations, which may be opened next. */
  onConversationIntent?: (conversationId: string) => void;
  /** Resolves an exact comment destination even when it is outside the loaded catalog page. */
  onResolveConversation: (conversationId: string) => Promise<ChannelSnapshot | null>;
  onDiscuss: (input: { spaceId: string; pageId: string; blockId: string; name: string; restricted: boolean;
    anchor?: PageLinkAnchor; firstMessage?: string; quote?: DiscussionQuote; open?: boolean; coWrite?: boolean;
    /** The Agents picked in the first message, measured against it. */
    firstSelections?: AgentInvocationSelection[];
    /** Hears the conversation's id as soon as it is known, before the Hub has made or linked it. */
    planned?: (conversationId: string) => void;
    /** Hears the first message's stored id once it is sent, or null when it was not confirmed. */
    sent?: (messageId: string | null) => void;
    existing?: ChannelSnapshot }) => Promise<unknown>;
  /** A Space owner or admin may move the Space's Channels to pages. */
  canMigrate: boolean;
  /** On a phone a page is a pushed screen, like a conversation; the shell's back bar carries its title. */
  layout?: "desktop" | "phone";
  /** A section a reference opened the page at; a new `seq` brings it into view again. */
  focusSection?: { pageId: string; blockId: string; seq: number; opening?: PageEditOpening } | null;
  /** Goes back to the message whose edit card opened the page. */
  onReturnToMessage?: (from: PageEditOpening["from"]) => void;
  creation: PageCreation;
}) {
  const { user } = useAuth();
  const tree = usePageTree(spaceId, token);
  const pages = tree.data ?? [];
  // Held from the moment the owner applies, or opens the report, so the report
  // is read before the new pages replace it.
  const [reviewing, setReviewing] = useState<string | null>(null);
  const migration = usePageMigration(spaceId ?? "", token, canMigrate && Boolean(spaceId));
  const phone = layout === "phone";
  // A new page opens as any page does, but is only this document until its first write makes it: until
  // then it has no id, and nothing that reads a made page asks about it.
  const pending = selectedPageId === NEW_PAGE_ID;
  const parentPageId = creation.parentPageId;
  const newPage = useMemo(() => pending ? unmadePage(parentPageId) : null, [parentPageId, pending]);
  // A desktop opens the first page; a phone starts from the list.
  const pageId = pending ? null : selectedPageId ?? (phone ? null : pageChildren(pages).get(null)?.[0]?.pageId ?? null);
  const page = newPage ?? pages.find((item) => item.pageId === pageId) ?? null;
  const [session, setSession] = useState<PageLiveSession | null>(null);
  // Until the live session has synced, the page shows its prefetched document.
  const [synced, setSynced] = useState(false);
  // The editor is drawn; with the session synced it takes the preview's place.
  const [editorReady, setEditorReady] = useState(false);
  const drawn = synced && editorReady;
  const [connected, setConnected] = useState(false);
  // Edits are sent as they are made, so saving is never said; only edits held while the session is away are.
  const [offline, setOffline] = useState(false);
  const edited = useRef(false);
  // A session still connecting says so only once it has kept the reader waiting.
  const [slowToConnect, setSlowToConnect] = useState(false);
  useEffect(() => {
    if (connected) { setSlowToConnect(false); return; }
    const timer = window.setTimeout(() => setSlowToConnect(true), CONNECTING_SAID_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [connected]);
  const [canEdit, setCanEdit] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Reads the page's waiting suggestions again; the live session calls it when one arrives.
  const waitingRefetch = useRef<() => void>(() => undefined);
  const [mode, setMode] = useState<"page" | "history">("page");
  // Everyone's changes since the page opened, which Ctrl+Z steps back through, and whether their list is open.
  const [sessionChanges, setSessionChanges] = useState<PageSessionChanges | null>(null);
  const [changesOpen, setChangesOpen] = useState(false);
  const { list: changeList, notice: undoNotice } = useSessionChanges(sessionChanges);
  const [dialog, setDialog] = useState<PageDialogState | null>(null);
  // The Share button its panel drops from.
  const [shareAnchor, setShareAnchor] = useState<HTMLElement | null>(null);
  const closeShare = useCallback(() => setDialog((open) => (open === "share" ? null : open)), []);
  // The conversation whose card is being read, so its passage is marked (§4.4).
  const [focused, setFocused] = useState<string | null>(null);
  /** The comment box written in the margin, which the margin's cards make room for. */
  const [commentBox, setCommentBox] = useState<{ top: number; height: number } | null>(null);
  // A conversation being read is about to be opened: what opening it needs is read now.
  const conversationIntent = useRef(onConversationIntent);
  conversationIntent.current = onConversationIntent;
  useEffect(() => {
    if (focused) conversationIntent.current?.(focused);
  }, [focused]);
  const [anchorTops, setAnchorTops] = useState<ReadonlyMap<string, number>>(new Map());
  // Where the preview's sections stand, so the margin's cards stand beside them before the editor is drawn.
  const [previewTops, setPreviewTops] = useState<ReadonlyMap<string, number>>(new Map());
  // The margin needs room beside a full document column; narrower pages show bubbles instead (§4.4).
  const [articleWidth, setArticleWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const articleElement = useRef<HTMLElement | null>(null);
  const docColumn = useRef<HTMLDivElement | null>(null);
  // What part of the page is in view, so people out of it show at its edges (§3.2).
  // Only track scroll frames while something actually reacts to scrollTop
  // (margin cards, remote co-writers, suggestions), so solo reading/scrolling
  // triggers zero React commits.
  const [viewport, setViewport] = useState({ top: 0, height: 0 });
  const needsScrollViewportRef = useRef(false);
  const scrollFrame = useRef(0);
  const readViewportNow = useCallback(() => {
    const article = articleElement.current;
    if (!article) return;
    const top = article.scrollTop;
    const height = article.clientHeight;
    startTransition(() => setViewport((current) =>
      current.top === top && current.height === height ? current : { top, height }));
  }, []);
  const readViewport = useCallback(() => {
    if (!needsScrollViewportRef.current || scrollFrame.current) return;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = 0;
      readViewportNow();
    });
  }, [readViewportNow]);
  const measureArticle = useCallback((article: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    articleElement.current?.removeEventListener("scroll", readViewport);
    articleElement.current = article;
    if (!article) return;
    observer.current = new ResizeObserver(([entry]) => {
      setArticleWidth(entry?.contentRect.width ?? 0);
      readViewportNow();
    });
    observer.current.observe(article);
    article.addEventListener("scroll", readViewport, { passive: true });
  }, [readViewport, readViewportNow]);
  const [headRevision, setHeadRevision] = useState<number | null>(null);
  // The head whose blame is read, for the reads the editor asks for (page-blame.tsx).
  const blameRevision = useRef(headRevision);
  blameRevision.current = headRevision;
  // The GitHub files the page embeds are read through the Hub, as this reader (pages-live-document.md §6.5).
  const readGitHubFile = useCallback((href: string, signal: AbortSignal) =>
    pageApi.githubFile(spaceId!, pageId!, token, href, signal), [spaceId, pageId, token]);
  // Images and videos pasted into the page are the Space's private files, read and uploaded as this reader.
  const mediaUrl = useCallback((file: string) => spaceId && pageId ? pageApi.mediaUrl(spaceId, pageId, file) : undefined,
    [spaceId, pageId]);
  const uploadMedia = useCallback(async (file: File, onProgress: (percent: number) => void) => {
    // A first paste is itself the write that makes the Page. Share that
    // in-flight creation and bind the file only after its permanent id exists.
    const writing = pageId ?? await session?.make();
    if (!spaceId || !writing) throw new Error("The page is not ready for media uploads");
    await pageApi.uploadMedia(spaceId, writing, token, file, onProgress);
  }, [spaceId, pageId, session, token]);
  // Opened from a message's edit card, the page offers the way back to that message.
  const [cameFrom, setCameFrom] = useState<{ pageId: string; from: PageEditOpening["from"] } | null>(null);
  const openingSeq = useRef<number | null>(null);
  useEffect(() => {
    const opening = focusSection?.opening;
    if (!opening || openingSeq.current === focusSection.seq) return;
    openingSeq.current = focusSection.seq;
    setCameFrom({ pageId: focusSection.pageId, from: opening.from });
  }, [focusSection]);
  const paneActive = useAnimationActivity();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;
  const userName = user?.name || user?.email || "";
  // How far this person has read the page, and what is new to them on this visit. Read, the list of pages
  // stops counting its changes.
  const visit = usePageVisit({ spaceId, pageId, token, headRevision, onScreen: drawn,
    onRead: useCallback((read: string, revision: number) => {
      queryClient.setQueryData<PageSummary[]>(xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-tree", [spaceId]),
        (current) => current?.map((item) => item.pageId === read ? { ...item, readRevision: revision } : item));
    }, [queryClient, spaceId, userId]) });
  useEffect(preloadPageChunks, []);
  // What a commit moves beside the page is read again once commits settle; the page's opening revision
  // is what it was read at, so the session reporting it reads nothing again.
  const refreshedAt = useRef<{ pageId: string | null; revision: number | null }>({ pageId: null, revision: null });
  useEffect(() => {
    const last = refreshedAt.current;
    refreshedAt.current = { pageId, revision: headRevision };
    if (!spaceId || !pageId || headRevision === null || last.pageId !== pageId || last.revision === null
      || last.revision === headRevision) return;
    const timer = window.setTimeout(() => void queryClient.invalidateQueries({ predicate: ({ queryKey }) =>
      PAGE_REVISION_QUERIES.some((name) => queryKey.includes(name)) && queryKey.includes(pageId) }), REVISION_REFRESH_MS);
    return () => window.clearTimeout(timer);
  }, [headRevision, pageId, queryClient, spaceId]);

  // With no page named, the first top-level page opens, and the URL names it.
  useEffect(() => {
    if (pageId && pageId !== selectedPageId) onSelectPage(pageId);
  }, [onSelectPage, pageId, selectedPageId]);

  // Another page opens as itself, not in the previous page's history. The page a new page's first
  // write made is that same page going on: what is open on it stays open.
  const madeHere = useRef<string | null>(null);
  useEffect(() => {
    if (pageId !== null && pageId === madeHere.current) return;
    setMode("page");
    setDialog(null);
    setFocused(null);
  }, [pageId]);

  // A token renewal (hourly) must not rebuild the session: that would drop
  // the document and any edit the Hub has not received yet.
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const hasToken = Boolean(token);
  useEffect(() => {
    if (token) session?.setToken(token);
  }, [session, token]);

  const make = useRef(creation.make);
  make.current = creation.make;
  const selectPage = useRef(onSelectPage);
  selectPage.current = onSelectPage;
  // The session of a new page its first write made: the page it became opens with this same session.
  const madeSession = useRef<PageLiveSession | null>(null);
  useEffect(() => {
    if (!spaceId || (!pageId && !pending) || !userId || !hasToken) return;
    const made = madeSession.current;
    madeSession.current = null;
    const kept = made && made.pageId === pageId ? made : null;
    if (made && !kept) made.destroy();
    // One session per page; it must not churn when the auth context re-renders.
    const live = kept ?? new PageLiveSession({ spaceId, pageId, token: tokenRef.current,
      // Others draw this person's own face beside their caret, by their account.
      user: { ...(userId ? { id: userId } : {}), name: userName, color: pageAuthorColor({ kind: "user", id: userId }) },
      // A failed make says why on the page; a later write tries again.
      ...(pending ? { make: (document: Uint8Array) => make.current(document).catch((cause: unknown) => {
        setNotice(userErrorMessage(cause, "Couldn't create the page"));
        throw cause;
      }) } : {}) });
    if (!kept) {
      setSession(live);
      setNotice(null);
      // A new page has nothing to sync: it is this document until it is made.
      if (pending) { setSynced(true); setCanEdit(true); }
    }
    let connectedNow = false;
    const off = live.on((event) => {
      if (event.type === "status") {
        setConnected(event.connected);
        connectedNow = event.connected;
        setOffline(!event.connected && edited.current);
      }
      if (event.type === "local-edit") {
        edited.current = true;
        // Until the page is made and its session first reached, an edit is on its way, not offline.
        setOffline(!connectedNow && !live.underway);
      }
      if (event.type === "made") {
        setNotice(null);
        madeHere.current = event.pageId;
        if (event.seeded) madeSession.current = live;
        selectPage.current(event.pageId);
      }
      if (event.type === "synced") {
        setSynced(true);
        setNotice((current) => current === PAGE_SERVER_OUTDATED_NOTICE ? null : current);
      }
      if (event.type === "session") { setCanEdit(event.canEdit); setHeadRevision(event.headRevision); }
      if (event.type === "access") {
        if (event.canRead === false) setNotice("You no longer have access to this page.");
        if (typeof event.canEdit === "boolean") setCanEdit(event.canEdit);
      }
      if (event.type === "committed") {
        setHeadRevision(event.headRevision);
        // An Agent that just edited is on the page from now; its caret shows once its live Run is known.
        void queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes("page-tree-agents") });
      }
      // A co-writing Agent's suggestion is laid over the page as it arrives.
      if (event.type === "suggestion") waitingRefetch.current();
      if (event.type === "error" && event.code === "page_body_too_large") setNotice("This page is over 256 KiB.");
      if (event.type === "error" && event.code === "credits_exhausted") {
        setNotice("This Space has used this month's Agent credits; an Agent's edit is saved once someone edits the page or credits return.");
      }
      if (event.type === "error" && event.code === "payment_required") {
        setNotice("This Free Space has used its 500 messages and page edits; edits on this page are kept and saved once the Space upgrades to Pro.");
      }
      if (event.type === "error" && event.code === "billing_grace_read_only") {
        setNotice("This Space is read-only while a past-due payment is resolved; edits on this page are kept and saved once it is.");
      }
      if (event.type === "error" && event.code === "page_server_outdated") {
        setNotice(PAGE_SERVER_OUTDATED_NOTICE);
      }
    });
    return () => {
      off();
      if (madeSession.current === live) return;
      live.destroy(); setSession(null); setConnected(false); setSynced(false); setEditorReady(false); setChangesOpen(false);
      setHeadRevision(null);
      setOffline(false); edited.current = false;
    };
  }, [spaceId, pageId, pending, hasToken, userId, userName, queryClient]);
  // Closed before the page it made opened: nothing keeps its session any more.
  useEffect(() => () => {
    const made = madeSession.current;
    madeSession.current = null;
    made?.destroy();
  }, []);

  // The editor reads the page's sections from its document as it changes. They count for its session only:
  // until the next page's editor reads them, the last page's first heading would put its name in the header.
  const [editorBlocks, setEditorBlocks] = useState<{ session: PageLiveSession; blocks: PageDocBlock[] } | null>(null);
  const blocks = useMemo(() => editorBlocks && editorBlocks.session === session ? editorBlocks.blocks : [],
    [editorBlocks, session]);
  const presence = usePresence(session);
  const links = useQuery({
    ...pageLinksQuery(userId, spaceId ?? "", pageId ?? "", token),
    enabled: Boolean(spaceId && pageId), refetchInterval: paneActive ? 30_000 : false,
  });
  // Discussions this reader just started, shown where they are before the Hub has linked them.
  const [startedLinks, setStartedLinks] = useState<PageLink[]>([]);
  const linkList = useMemo(() => {
    const listed = links.data?.links ?? [];
    const started = startedLinks.filter((link) => link.pageId === pageId &&
      !listed.some((item) => item.conversationId === link.conversationId));
    return started.length ? [...listed, ...started] : listed;
  }, [links.data, pageId, startedLinks]);
  const listedConversations = useMemo<PageConversation[] | undefined>(() => {
    const listed = links.data?.conversations;
    if (!listed) return listed;
    const started = startedLinks.filter((link) => !listed.some((item) => item.conversationId === link.conversationId));
    return started.length ? [...listed, ...started.map((link) => ({ conversationId: link.conversationId, name: null,
      activityAt: link.createdAt, headSequence: 0, readSequence: 0, lastMessage: null, agents: [] }))] : listed;
  }, [links.data, startedLinks]);
  // A message or an Agent in one of the page's conversations brings its card up to date.
  const linkedKey = [...new Set(linkList.map((link) => link.conversationId))].sort().join(",");
  const refetchLinks = links.refetch;
  useEffect(() => {
    const linked = new Set(linkedKey.split(",").filter(Boolean));
    let timer: number | undefined;
    const changed = (event: Event) => {
      const channelId = (event as CustomEvent<{ channelId?: string }>).detail?.channelId;
      if (!channelId || !linked.has(channelId)) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refetchLinks(), 800);
    };
    window.addEventListener("xmatrix:channel-catalog-change", changed);
    return () => { window.removeEventListener("xmatrix:channel-catalog-change", changed); window.clearTimeout(timer); };
  }, [linkedKey, refetchLinks]);
  // Back from a conversation beside the page, what the page's conversations say may have moved on.
  const wasBeside = useRef(activeConversationId);
  useEffect(() => {
    if (wasBeside.current && !activeConversationId) void refetchLinks();
    wasBeside.current = activeConversationId;
  }, [activeConversationId, refetchLinks]);
  // Each card's Agents come from the live Channel: a list copy holds none.
  // Only a change to who is live there, or their status, redraws the cards.
  const linkedIds = useMemo(() => linkedKey.split(",").filter(Boolean), [linkedKey]);
  const liveAgentsOf = useRealtimeChannelsSelection(linkedIds, liveAgents);
  const liveConversation = useCallback((conversationId: string): LiveConversation | null => {
    const channel = conversation(conversationId);
    if (!channel) return null;
    const last = channel.lastMessage;
    return {
      name: channel.name ?? null,
      lastMessage: last ? { face: faceOfSender(last.from), label: last.from.label, bodyPreview: last.bodyPreview,
        sentAt: last.sentAt } : null,
      agents: liveAgentsOf(conversationId),
      ...(channel.historyHeadSequence !== undefined ? { headSequence: channel.historyHeadSequence } : {}),
      ...(channel.readSequence !== undefined ? { readSequence: channel.readSequence } : {}),
    };
  }, [conversation, liveAgentsOf]);
  const conversations = useMemo(() => marginConversations({ links: linkList, conversations: listedConversations,
    live: liveConversation, now: Date.now() }), [linkList, listedConversations, liveConversation]);
  const conversationName = useCallback((conversationId: string) =>
    conversations.find((item) => item.conversationId === conversationId)?.name ?? conversation(conversationId)?.name ?? null,
  [conversation, conversations]);
  // `page:<id>` and `channel:<id>` in the text read as the names this reader's lists give them.
  // They are drawn again only when the page list or whom an `@` names changes; the rest is read when a chip is drawn or clicked.
  const referenceActions = useRef({ conversation, onOpenConversation, onOpenSection });
  referenceActions.current = { conversation, onOpenConversation, onOpenSection };
  // Open discussions anchored in the text, highlighted there (pages-live-document.md §4.3).
  const discussions = useMemo<Discussion[]>(() => linkList.filter((link) => link.anchor && !link.resolvedAt)
    .map((link) => ({ linkId: link.linkId, conversationId: link.conversationId, from: link.anchor!.from,
      to: link.anchor!.to, name: conversationName(link.conversationId) ?? link.anchor!.quote })),
  [conversationName, linkList]);
  // The card being read, by the section it is about; a whole section stays unmarked while its conversation is open.
  const readCard = useMemo(() => {
    const card = conversations.find((item) => item.conversationId === focused && item.anchor !== "page");
    return card ? { conversationId: card.conversationId, blockId: card.blockId } : null;
  }, [conversations, focused]);

  // When each section last changed, and by whom where; refreshed as revisions land.
  const awareness = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-awareness", [spaceId, pageId]),
    enabled: Boolean(spaceId && pageId && token), refetchInterval: paneActive ? 30_000 : false,
    queryFn: ({ signal }) => pageApi.awareness(spaceId!, pageId!, token, signal),
  });
  // Who changed the page last and when, said by History's button as Google Docs says it by its clock.
  const lastEdit = useMemo(() => {
    const latest = (awareness.data?.blocks ?? []).map((block) => block.updated)
      .filter((updated) => updated !== null)
      .sort((a, b) => b.revision - a.revision)[0];
    if (!latest) return null;
    const who = latest.authors.map(pageAuthorLabel).join(", ");
    const when = formatRelativeAge(latest.createdAt) ?? new Date(latest.createdAt).toLocaleString();
    return who ? `Last edit by ${who} · ${when}` : `Last edit ${when}`;
  }, [awareness.data]);
  const [follow, setFollow] = useState<{ blockId: string; seq: number } | null>(null);
  const followBlock = (blockId: string) => setFollow((current) => ({ blockId, seq: (current?.seq ?? 0) + 1 }));
  // Once the opened page's document has the referenced section, bring it into view once.
  const focusedSectionSeq = useRef<number | null>(null);
  useEffect(() => {
    if (!focusSection || focusSection.pageId !== pageId || focusedSectionSeq.current === focusSection.seq) return;
    if (!blocks.some((block) => block.id === focusSection.blockId)) return;
    focusedSectionSeq.current = focusSection.seq;
    setFollow((current) => ({ blockId: focusSection.blockId, seq: (current?.seq ?? 0) + 1 }));
  }, [focusSection, pageId, blocks]);

  // The Agents whose live Run read or edited the page stay on it while that Run lives, as in
  // the tree; a live session only shows an Agent at the moment it reads or edits (§3.2).
  const pageAgents = usePageAgents(spaceId, token);
  const liveOnPage = useMemo(() => pageAgents.data?.agents.get(pageId ?? "") ?? [], [pageAgents.data, pageId]);
  // Who this person can call to write the page with them, and the one they last called.
  const writers = usePageWriters(spaceId, token, Boolean(page) && canEdit);
  // An `@` in the text reads as the Agent or member it names, as a message's mention does.
  const mentions = useMemo(() => pageMentions(
    members.map((member) => ({ name: member.name, handle: member.handle, imageUrl: avatarImageSrc(member.avatarUrl) })),
    writers.agents.map((agent) => agent.harness)), [members, writers.agents]);
  const references = useMemo<PageReferenceTargets>(() => ({
    pageTitle: (id) => tree.data?.find((item) => item.pageId === id)?.title ?? null,
    channelName: (id) => referenceActions.current.conversation(id)?.name ?? null,
    openPage: (id, blockId) => referenceActions.current.onOpenSection(id, blockId),
    openChannel: (id) => referenceActions.current.onOpenConversation(id),
    mentions,
    // Everyone reading the page sees whether an Instance an `@` called is free, from its live presence here.
    instanceStatus: (conversationId, name) => liveOnPage.find((agent) =>
      agent.conversationId === conversationId && agent.name === name)?.status ?? null,
  }), [liveOnPage, mentions, tree.data]);
  // An empty page someone is co-writing asks for its first line, naming who writes the next.
  const onboardingCopy = useOnboardingCopy(spaceId, token, userId ?? undefined);
  // What Agents co-writing the page suggest (§4.2), laid over it change by change.
  const waiting = usePageSuggestions(spaceId, pageId, token, Boolean(page));
  const [suggesting, setSuggesting] = useState<SuggestionsReport>({ count: 0, current: 0, author: null, through: 0 });
  waitingRefetch.current = waiting.refetch;
  const suggestionControl = useRef<SuggestionControl | null>(null);
  const reviewed = useRef(0);
  // Once every change of the suggestions on screen is taken or left, they stop waiting on the page.
  useEffect(() => {
    if (!spaceId || !pageId || !canEdit || waiting.through === 0 || suggesting.through !== waiting.through
      || suggesting.count > 0 || reviewed.current >= waiting.through) return;
    reviewed.current = waiting.through;
    void pageApi.reviewSuggestions(spaceId, pageId, token, waiting.through).then(waiting.refetch,
      (cause: Error) => setNotice(cause.message));
  }, [canEdit, pageId, spaceId, suggesting, token, waiting]);
  // The selection is acknowledged before any network request, including making an empty page.
  const startingWriter = useRef(false);
  // An Agent just called, from the moment it is asked until it shows on the page.
  const [called, setCalled] = useState<{ pageId: string; harness: string; conversationId: string; blockId: string | null;
    at: number } | null>(null);
  // It is on the page once its conversation's Run is: from then on it shows as itself. One that never
  // arrives stops showing as called after a while; its conversation says why.
  useEffect(() => {
    if (!called) return;
    if (liveOnPage.some((agent) => agent.conversationId === called.conversationId)) { setCalled(null); return; }
    const timer = window.setTimeout(() => setCalled(null), Math.max(0, called.at + CALLED_SHOWS_MS - Date.now()));
    return () => window.clearTimeout(timer);
  }, [called, liveOnPage]);
  const staying = useMemo(() => liveOnPage.filter((agent) =>
    !presence.some(({ state }) => liveRunOf(state, [agent]))), [liveOnPage, presence]);
  // An Agent's caret rests at its last edit while its Run lives, dimmed while the Run is not working;
  // a person's dims after ten minutes in a hidden tab, as in Google Docs.
  const cursorPresence = useCallback<CursorPresence>((state) => {
    const present = state as PagePresenceState;
    if (present.user?.kind !== "agent") return present.idle ? "idle" : "active";
    const run = liveRunOf(present, liveOnPage);
    return !run ? null : run.status === "busy" ? "active" : "idle";
  }, [liveOnPage]);
  // Whose face someone on the page is: a person by their account, an Agent writing through its caret by the Run
  // it writes from.
  const presentFace = useCallback((state: PagePresenceState): FaceOf => {
    const user = state.user!;
    if (user.kind === "agent") {
      const run = liveRunOf(state, liveOnPage);
      return { kind: "agent", name: run?.name ?? user.name, harness: run?.harness ?? null, id: run?.instanceId ?? null };
    }
    return user.id ? { kind: "user", id: user.id, name: user.name } : { kind: "external", name: user.name };
  }, [liveOnPage]);
  const present = useMemo(() => presence.filter(({ state }) => cursorPresence(state) !== null),
    [cursorPresence, presence]);
  // Ticks each second only while an Agent on the page is thinking and this pane is active.
  const anyoneThinking = present.some(({ state }) => state.user?.kind === "agent" && state.activity === "thinking");
  const clock = useTicking(paneActive && anyoneThinking);
  // An Agent on the page is its face at the right edge, beside its line (§3.2): the conversations
  // they work from, whose Agents a section's heading does not draw again.
  const atEdge = useMemo(() => [...new Set([
    ...present.flatMap(({ state }) => state.user?.kind === "agent" && state.user.conversationId ? [state.user.conversationId] : []),
    ...staying.map((agent) => agent.conversationId),
  ])].sort().join("\n"), [present, staying]);

  const sections = useMemo(() => {
    const notes = new Map<string, SectionNote>();
    const note = (blockId: string) => {
      const existing = notes.get(blockId) ?? {};
      notes.set(blockId, existing);
      return existing;
    };
    // The Agents working in each section's conversations, on the page or not (§3.2).
    const edge = new Set(atEdge.split("\n"));
    for (const item of conversations) {
      if (item.agents.length === 0 || edge.has(item.conversationId)) continue;
      const working = note(item.blockId).working ??= [];
      for (const agent of item.agents) {
        working.push({ name: agent.name, busy: agent.status === "busy", face: agent.face,
          conversation: { id: item.conversationId, name: item.name } });
      }
    }
    for (const [blockId, count] of sectionConversationCounts(conversations)) note(blockId).conversations = count;
    return notes;
  }, [atEdge, conversations]);

  const document = useQuery({
    ...pageDocumentQuery(user?.id ?? null, spaceId ?? "", pageId ?? "", token),
    enabled: Boolean(spaceId && pageId && token),
  });
  // The page's programs: asked only of a page whose text, as the editor holds it, has one.
  const [hasProgram, setHasProgram] = useState(false);
  const programs = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-programs", [spaceId, pageId]),
    enabled: Boolean(spaceId && pageId && hasProgram), refetchInterval: () => refetchUnlessHumanPush(30_000),
    queryFn: ({ signal }) => pageApi.programs(spaceId!, pageId!, token, signal).then((result) => result.programs),
  });
  const programsByName = useMemo(() => new Map((programs.data ?? []).map((item) => [item.name, item])), [programs.data]);

  const togglePublished = async () => {
    if (!spaceId || !page) return;
    // Share says what went wrong beside the switch.
    await pageApi.publish(spaceId, page.pageId, token, !page.publishedAt);
    await queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes("page-tree") });
  };
  const publicUrl = spaceId && page ? `/p/${encodeURIComponent(spaceId)}/${encodeURIComponent(page.pageId)}` : null;

  // The page that states the project's rules only owners and admins edit (open-project-governance.md §4).
  const toggleRulesPage = async () => {
    if (!spaceId || !page) return;
    await pageApi.setGovernance(spaceId, token, { governancePageId: page.governance ? null : page.pageId });
    await queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes("page-tree") });
  };

  // A new page opens on its title, the first line of its document, as in Notion.
  const [writeOn, setWriteOn] = useState(0);
  useEffect(() => {
    if (pending && editorReady) setWriteOn((seq) => seq + 1);
  }, [pending, editorReady]);

  // A page's name is its document's first top-level heading (pages-live-document.md §4.1).
  const named = documentTitle(blocks, document.data?.body);
  // The tree catches up with a rename the heading made.
  const renamedInDocument = Boolean(page && named !== null && named !== page.title.trim());
  useEffect(() => {
    if (renamedInDocument) void queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes("page-tree") });
  }, [headRevision, queryClient, renamedInDocument]);

  const toggleSuggestOnly = async () => {
    if (!spaceId || !page) return;
    await pageApi.update(spaceId, page.pageId, token, { agentSuggestOnly: !page.agentSuggestOnly });
    await queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes("page-tree") });
  };

  // Beside a wide page there is room for a margin: the page's conversations, or History's versions.
  const roomy = !phone && articleWidth >= MARGIN_ROOM_PX;
  const marginOn = roomy && mode === "page";
  const openInMargin = Boolean(activeConversationId) && marginOn;
  const docked = Boolean(activeConversationId) && !phone && !openInMargin;
  useEffect(() => {
    onConversationDockChange?.(Boolean(spaceId && page && docked));
    return () => onConversationDockChange?.(false);
  }, [spaceId, page, docked, onConversationDockChange]);

  const coWriter = called && called.pageId === page?.pageId ? called.harness : liveOnPage[0]?.name;
  // Who writes instead of a co-writer that went quiet: the fastest other one this person can call.
  const switchWriter = (name: string): string | undefined => {
    const quiet = name.split(":")[0];
    return ["claude", "codex", ...writers.agents.map((agent) => agent.harness)]
      .find((harness) => harness !== quiet && writers.agents.some((agent) => agent.harness === harness));
  };
  // The co-writing call an `@` on the page makes (set below, once coWrite exists).
  const coWriteRef = useRef<((harness: string, blockId: string | null, summon?: PageSummon) => Promise<void>) | null>(null);
  const callInstanceRef = useRef<((instance: PageInstance, blockId: string | null, summon: PageSummon) => Promise<void>) | null>(null);
  // The `@`s this reader called Agents with on the page, each showing how its call goes.
  const { summons, add: addSummon, update: updateSummon } = usePageSummons(spaceId);
  const pageSummons = useMemo<PageSummons>(() => ({ list: summons.filter((summon) => summon.pageId === page?.pageId), token,
    conversationName: (id) => referenceActions.current.conversation(id)?.name ?? null,
    instanceStatus: (id, name) => liveOnPage.find((agent) => agent.conversationId === id && agent.name === name)?.status ?? null,
    openConversation: (id) => referenceActions.current.onOpenConversation(id) }),
    [liveOnPage, page?.pageId, summons, token]);
  // Typing `[[`, `#` and `@` on the page completes as it does in the composer; an `@` calls the Agent to the page.
  const referenceCatalog = useMessageReferenceCatalog();
  // The Instances live in this page's conversations, which an `@` calls by name rather than starting another.
  const instances = useMemo(() => pageInstances(liveOnPage, (id) => conversation(id)?.name ?? null), [conversation, liveOnPage]);
  const completion = useMemo<PageCompletion | undefined>(() => spaceId ? {
    spaceId, pages: tree.data ?? [], channels: referenceCatalog?.channels ?? [],
    channelActivityMs: referenceCatalog?.channelActivityMs, agents: writers.agents, instances,
    readPage: (id) => queryClient.fetchQuery(pageDocumentQuery(userId ?? null, spaceId, id, token)),
    summonAgent: (harness, blockId, at) => {
      if (!page) return;
      const summon: PageSummon = { id: crypto.randomUUID(), pageId: page.pageId, harness, at, conversationId: null,
        messageId: null, failure: null };
      addSummon(summon);
      void coWriteRef.current?.(harness, blockId || null, summon);
    },
    summonInstance: (instance, blockId, at) => {
      if (!page) return;
      const summon: PageSummon = { id: crypto.randomUUID(), pageId: page.pageId, harness: instance.name, at,
        conversationId: instance.conversationId, messageId: null, failure: null, instance: true };
      addSummon(summon);
      void callInstanceRef.current?.(instance, blockId || null, summon);
    },
  } : undefined, [addSummon, instances, page, queryClient, referenceCatalog?.channelActivityMs, referenceCatalog?.channels, spaceId, token, tree.data, userId,
    writers.agents]);

  // History, the page's other state (page-history.tsx): what it shows, and Escape as the way back to now.
  const history = usePageHistory({ open: mode === "history" && Boolean(page), spaceId, pageId: page?.pageId ?? null, token,
    headRevision: headRevision ?? page?.headRevision ?? null, since: visit.since,
    // Restored, the page is that version: back to it as it is now.
    onRestored: () => {
      setMode("page");
      void queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes("page-tree") });
    } });
  useEffect(() => {
    if (mode !== "history") return;
    const leave = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) setMode("page"); };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [mode]);
  // The versions a replay plays, oldest first: kept as one array so the replay reads them once.
  const replayTicks = useMemo(() => [...history.news].sort((a, b) => a.revision - b.revision), [history.news]);
  const prevNeedsScrollViewportRef = useRef(false);
  useEffect(() => {
    const needs = needsScrollViewportRef.current;
    if (needs && !prevNeedsScrollViewportRef.current) readViewportNow();
    prevNeedsScrollViewportRef.current = needs;
  });
  if (!spaceId) return <div className="p-6 text-sm text-muted-foreground">Choose a Space to see its pages.</div>;
  if (canMigrate && tree.data && (!page || reviewing === spaceId)) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <PageMigrationReview key={spaceId} spaceId={spaceId} token={token}
          onApplying={() => setReviewing(spaceId)} onDone={() => setReviewing(null)} />
      </div>
    );
  }
  if (tree.data && !page) {
    return (
      <div className="relative flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
        Pages describe how things stand. Create the first one from the Pages sidebar.
      </div>
    );
  }
  // A new page is as restricted as where it goes.
  const restricted = page ? effectivelyRestricted(pending ? page.parentPageId ?? "" : page.pageId, pages) : false;
  const pageLink = () => `${appAddressOrigin()}${
    pagesViewPath(`/app/${encodeURIComponent(spaceId)}/pages`, page?.pageId ?? null, null)}`;
  // The link a pull request names for the block it works on.
  const blockLink = (blockId: string) => `${pageLink()}#${blockId}`;
  // A discussion is where people and Agents meet alike: asking an Agent is mentioning it there.
  const discuss: NonNullable<PageSectionActions["discuss"]> = (blockId, anchor) => startDiscussion(blockId, anchor);
  // Continue the existing Instance's own conversation, or the section's last editing conversation. Only a
  // comment without either starts a discussion whose first message asks xMatrix to choose an Agent.
  const takerOf = (blockId: string) => commentTaker(liveOnPage, blockId, (id) => Boolean(conversation(id)));
  const commentTakerFace: NonNullable<PageSectionActions["commentTaker"]> = (blockId) => {
    const agent = takerOf(blockId);
    return agent && listedAgents([agent])[0];
  };
  const comment: NonNullable<PageSectionActions["comment"]> = async (blockId, anchor, { body: text, selections }) => {
    const origins = [...new Set(awareness.data?.blocks.find((block) => block.blockId === blockId)
      ?.updated?.conversationIds ?? [])];
    const knownOrigins = origins.filter((id) => conversation(id));
    const origin = knownOrigins.length === 1 ? knownOrigins[0] : origins.length === 1 ? origins[0] : undefined;
    const { body, selections: picks, taker, conversationId } = commentBody(text,
      writers.agents.map((agent) => agent.harness),
      takerOf(blockId) ?? commentTaker(liveOnPage, blockId, () => true), liveOnPage, origin, selections);
    const target = taker?.conversationId ?? conversationId;
    try {
      const home = target ? conversation(target) ?? await onResolveConversation(target) : null;
      if (target && !home) throw new UserFacingProblem("This conversation is no longer available.");
      startDiscussion(blockId, anchor, { body, selections: picks ?? [], ...(home ? { existing: home } : {}) });
    } catch (cause) {
      setNotice(userErrorMessage(cause, "Couldn't send the message"));
    }
  };
  const startDiscussion = (blockId: string, anchor?: Parameters<NonNullable<PageSectionActions["discuss"]>>[1],
    said?: { body: string; selections: AgentInvocationSelection[]; existing?: ChannelSnapshot }) => {
    if (!page) return;
    const title = blocks.find((block) => block.id === blockId)?.title;
    // A discussion of a section is named by the section; of a passage, by what was written about it, and by the
    // passage only until something is.
    const place = title ? `${page.title} › ${title}` : page.title;
    let started: string | null = null;
    const planned = (conversationId: string) => {
      started = conversationId;
      const now = new Date().toISOString();
      setStartedLinks((current) => [...current, { linkId: `started:${conversationId}`, conversationId,
        pageId: page.pageId, blockId, source: "manual", createdAt: now, lastSeenAt: now, anchor: anchor ?? null }]);
    };
    const quote = anchor ? discussionQuote(anchor.quote, { label: place, href: blockLink(blockId) }, true) : undefined;
    const first = said && (quote ? quotedMessage(quote, said) : said);
    const firstMessage = first?.body;
    void onDiscuss({ spaceId, pageId: page.pageId, blockId,
      name: !anchor ? place
        : firstMessage !== undefined ? automaticConversationName(firstMessage) : discussionTitle(anchor.quote),
      restricted, planned, ...(anchor ? { anchor } : {}),
      ...(first ? { firstMessage: first.body, open: false,
        ...(first.selections.length ? { firstSelections: first.selections } : {}) } : quote ? { quote } : {}),
      ...(said?.existing ? { existing: said.existing } : {}) })
      .then(() => links.refetch(), (cause: Error) => setNotice(cause.message))
      .finally(() => setStartedLinks((current) => current.filter((link) => link.conversationId !== started)));
  };
  const resolveDiscussion = (linkId: string) => pageApi.resolveLink(spaceId, token, linkId, true)
    .then(() => links.refetch(), (cause: Error) => setNotice(cause.message));
  // Co-writing with an Agent: a conversation of its own, linked to the page or a section, whose first
  // message calls the chosen runtime to infer what the page needs and write it. The page stays open,
  // and the Agent shows at the right edge beside the line it writes.
  // An `@` in the page's text calls the Agent the same way, but its message is only the mention and where it
  // was made: the page tells it nothing of what to write.
  const coWrite = async (harness: string, blockId: string | null, summon?: PageSummon) => {
    const mentioned = Boolean(summon);
    if (!page || startingWriter.current) {
      if (summon) updateSummon(summon.id, { failure: "Another Agent was still being called. Mention it again." });
      return;
    }
    startingWriter.current = true;
    setNotice(null);
    const section = blockId ? blocks.find((block) => block.id === blockId)?.title ?? null : null;
    try {
      writers.choose(harness);
      // Calling an Agent to write a new page is writing on it: it makes the page.
      const writing = pending && session ? await session.make() : page.pageId;
      // A new page's `@` is on the page it made.
      if (summon && writing !== summon.pageId) updateSummon(summon.id, { pageId: writing });
      const where = `page:${writing}${blockId ? ` (section #${blockId})` : ""}`;
      // The page itself tells the Agent what it needs, live, as turns its runtime hands it (§4.2).
      const firstMessage = mentioned ? `@${harness} ${pageReferenceToken(writing, blockId)}`
        : `@${harness} You're co-writing ${where} with me live. The page sends you ` +
          "what changed as I write, and you answer there, in the page; nothing to do here until it does.";
      const conversationId = await onDiscuss({ spaceId, pageId: writing, blockId: blockId ?? "", restricted,
        name: `Co-writing ${section ? `${page.title} › ${section}` : page.title}`, firstMessage, open: false,
        coWrite: true,
        ...(summon ? {
          planned: (id: string) => updateSummon(summon.id, { conversationId: id }),
          sent: (messageId: string | null) => updateSummon(summon.id, messageId ? { messageId }
            : { failure: "The call was not sent. Its conversation can send it again." }),
        } : {}) });
      if (typeof conversationId === "string") {
        setCalled({ pageId: writing, harness, conversationId, blockId, at: Date.now() });
      }
      void links.refetch();
    } catch (cause) {
      const message = userErrorMessage(cause, "Couldn't start the Agent");
      // A call from an `@` says so on the `@`.
      if (summon) updateSummon(summon.id, { failure: message ?? "Couldn't start the Agent" });
      else setNotice(message);
    } finally {
      startingWriter.current = false;
    }
  };
  coWriteRef.current = coWrite;
  // An `@` naming a live Instance calls that very Instance: its conversation co-writes the page, as a new one would,
  // and it is told there, by name, where it was mentioned. No conversation or Instance is started for it.
  const callInstance = async (instance: PageInstance, blockId: string | null, summon: PageSummon) => {
    const home = conversation(instance.conversationId);
    if (!page || !spaceId || !home) {
      updateSummon(summon.id, { failure: "Its conversation is no longer open to you. Mention the Agent again." });
      return;
    }
    try {
      const writing = pending && session ? await session.make() : page.pageId;
      if (writing !== summon.pageId) updateSummon(summon.id, { pageId: writing });
      await pageApi.link(spaceId, token, { conversationId: instance.conversationId, pageId: writing,
        ...(blockId ? { blockId } : {}) });
      await pageApi.startCoWriting(spaceId, writing, token, instance.conversationId);
      const messageId = await onSend(home, instanceCall(instance, pageReferenceToken(writing, blockId)));
      updateSummon(summon.id, messageId ? { messageId }
        : { failure: "The call was not sent. Its conversation can send it again." });
      if (messageId) setCalled({ pageId: writing, harness: instance.name, conversationId: instance.conversationId, blockId,
        at: Date.now() });
      void links.refetch();
    } catch (cause) {
      updateSummon(summon.id, { failure: userErrorMessage(cause, "Couldn't start the Agent") ?? "Couldn't start the Agent" });
    }
  };
  callInstanceRef.current = callInstance;
  const openHistory = () => {
    visit.looked();
    setMode("history");
  };
  // What selecting text offers, for the section the selection is in.
  const sectionActions: PageSectionActions = { discuss, comment, commentTaker: commentTakerFace,
    ...(commentComposer ? { commentComposer } : {}) };
  // What a heading offers, beside it (§3.2).
  const headingActions: HeadingActions = {
    canEdit,
    showConversations: (blockId) => setDialog({ kind: "conversations", blockId }),
    phone,
    ...(writers.favourite ? { write: { label: `Co-write with ${writers.favourite}`,
      run: (blockId: string) => void coWrite(writers.favourite!, blockId) } } : {}),
  };
  const whereDetail = (activity: string, blockId: string, conversationId: string | null | undefined) => {
    const section = blocks.find((block) => block.id === blockId)?.title;
    const where = conversationId ? conversationName(conversationId) : null;
    return [activity, section, where ? `in ${where}` : null].filter(Boolean).join(" · ");
  };
  const sectionAnchor = (blockId: string) => blockId ? `block:${blockId}` : "page";
  // A co-writer that thinks says for how long, and one that went quiet says so (§3.2).
  const coWriterDoing = (state: { activity?: string; since?: unknown; stalled?: unknown }) => {
    if (state.stalled === true) return onboardingCopy.coWrite.quiet;
    if (state.activity === "thinking" && typeof state.since === "number") {
      return onboardingCopy.coWrite.thinkingFor(Math.max(0, Math.round((clock - state.since) / 1000)));
    }
    return CO_WRITER_DOING[state.activity ?? ""]!;
  };
  const people: PresentPerson[] = [
    ...present.map(({ clientId, state }) => ({ key: `client:${clientId}`, name: state.user!.name,
      color: state.user!.color, agent: state.user!.kind === "agent", blockId: state.block ?? "",
      face: presentFace(state),
      idle: cursorPresence(state) === "idle",
      // Placed by their caret where they have one, so the edge hints point at the line.
      anchor: anchorTops.has(`client:${clientId}`) ? `client:${clientId}` : sectionAnchor(state.block ?? ""),
      editing: state.activity === "editing" || state.activity === "writing" || state.activity === "thinking",
      conversationId: state.user!.conversationId ?? null,
      // While it writes, its face says which conversation the words come from.
      ...(state.user!.kind === "agent" && state.activity === "writing" && state.user!.conversationId
        && conversationName(state.user!.conversationId) ? { from: conversationName(state.user!.conversationId)! } : {}),
      ...(state.user!.kind === "agent" && (CO_WRITER_DOING[state.activity ?? ""] || state.stalled === true)
        ? { doing: coWriterDoing(state) } : {}),
      ...(state.user!.kind === "agent" && state.activity === "thinking" ? { thinking: true,
        ...(typeof state.since === "number" ? { brief: briefDuration(clock - state.since) } : {}) } : {}),
      ...(state.user!.kind === "agent" && state.stalled === true ? { stalled: true } : {}),
      undoable: state.user!.kind === "agent" && state.undo === true,
      // An Agent co-writing live says what it is doing, and its note to the people on the page.
      detail: [whereDetail(state.user!.kind === "agent" && (CO_WRITER_DOING[state.activity ?? ""] || state.stalled === true)
        ? coWriterDoing(state)
        : CO_WRITER_DOING[state.activity ?? ""] ?? state.activity ?? "viewing", state.block ?? "",
        state.user!.conversationId), state.say].filter(Boolean).join(" — ") })),
    ...staying.map((agent): PresentPerson => ({ key: `agent:${agent.instanceId}:${agent.conversationId}`, name: agent.name,
      color: pageAuthorColor({ kind: "agent", id: agent.instanceId }), agent: true,
      face: { kind: "agent", name: agent.name, harness: agent.harness ?? null, id: agent.instanceId }, blockId: agent.blockId,
      idle: agent.status !== "busy",
      anchor: sectionAnchor(agent.blockId), editing: agent.status === "busy", conversationId: agent.conversationId,
      detail: whereDetail(agent.status === "busy" ? `${agent.activity}, working` : agent.activity, agent.blockId,
        agent.conversationId) })),
  ];
  // Beside the document on a wide screen, as comments are in Google Docs; the open conversation
  // expands in place there, and docks beside the page only when the margin has no room for it (§4.4).
  const marginCards = withOpenConversation(conversations, openInMargin ? activeConversationId : null,
    activeConversationId ? conversation(activeConversationId)?.name ?? null : null);
  const openConversation = (conversationId: string, at?: PageRevisionMoment) => {
    setDialog(null);
    onOpenConversation(conversationId, at ? { messageId: at.messageId, sequence: at.sequence } : undefined);
  };
  // Who wrote what (page-blame.tsx), read once per head revision when the reader first asks.
  // The document can sync before the session announces its head. Reading then
  // would cache under null and read the same revision again when it arrives.
  const blame: PageBlameSource | undefined = spaceId && pageId && !pending && headRevision !== null ? {
    read: () => queryClient.fetchQuery({
      queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-blame",
        [spaceId, pageId, blameRevision.current]),
      queryFn: ({ signal }) => pageApi.blame(spaceId, pageId, token, signal),
      staleTime: Infinity,
    }),
    head: headRevision,
  } : undefined;
  // Which of the page's authors is changing it now, so their face in the byline breathes (§3.2).
  const writingNow = (author: PageAuthor) => present.some(({ state }) => {
    const user = state.user!;
    if (author.kind === "user") return user.kind !== "agent" && user.id === author.id && state.activity === "editing";
    return user.kind === "agent" && (state.activity === "writing" || state.activity === "thinking")
      && (liveRunOf(state, liveOnPage)?.name ?? user.name) === author.label;
  });
  // Where the document column, and the margin level with it, starts in the article's scrolled content.
  // Memoized per render so multiple margin/pen/scroll-mark readers share one geometry read.
  let cachedArticleRect: DOMRect | null | undefined;
  let cachedColumnRect: DOMRect | null | undefined;
  const readGeometry = () => {
    if (cachedArticleRect !== undefined) return { article: articleElement.current, articleRect: cachedArticleRect, columnRect: cachedColumnRect ?? null };
    const article = articleElement.current;
    const column = docColumn.current;
    cachedArticleRect = article ? article.getBoundingClientRect() : null;
    cachedColumnRect = column ? column.getBoundingClientRect() : null;
    return { article, articleRect: cachedArticleRect, columnRect: cachedColumnRect };
  };
  const columnTop = (): number | null => {
    const { article, articleRect, columnRect } = readGeometry();
    if (!article || !articleRect || !columnRect) return null;
    return columnRect.top - articleRect.top + article.scrollTop;
  };
  // Where an anchor is in the article's scrolled content, or null before the page is laid out.
  const contentTop = (anchor: string): number | null => {
    const base = columnTop();
    const top = anchorTops.get(anchor);
    return base === null || top === undefined ? null : base + top;
  };
  const scrollToContent = (top: number) => {
    const article = articleElement.current;
    article?.scrollTo({ top: Math.max(0, top - article.clientHeight / 3), behavior: "smooth" });
  };
  const jumpTo = (person: PresentPerson) => {
    const top = contentTop(person.anchor);
    if (top === null || !articleElement.current) return followBlock(person.blockId);
    scrollToContent(top);
  };
  // Who is out of view above or below, at the page's edges (§3.2). A line of room keeps
  // someone on the very edge counted as seen.
  const bottomRoom = phone ? PEN_BOTTOM_ROOM : DESKTOP_PEN_BOTTOM_ROOM;
  // Whose suggestion is in front of the reader: its face, and what to do with the change, stand beside
  // the change at the right edge, as if the Agent were writing that line.
  const suggestedBy = suggesting.count > 0 && suggesting.author ? suggesting.author : null;
  const suggestionMark = ((): { top: number; away: "above" | "below" | null } | null => {
    const top = anchorTops.get("suggestion");
    const at = contentTop("suggestion");
    if (!suggestedBy || !drawn || mode !== "page" || top === undefined || at === null) return null;
    return { top: top - 4, away: !viewport.height ? null
      : at < viewport.top ? "above" : at > viewport.top + viewport.height - bottomRoom ? "below" : null };
  })();
  // Each Agent on the page is its face in the margin beside its line (§3.2), on a phone and a desktop alike.
  const pens = ((): PagePen[] => {
    if (mode !== "page" || !drawn) return [];
    return people.filter((person) => person.agent).flatMap((person) => {
      const top = anchorTops.get(person.anchor);
      const at = contentTop(person.anchor);
      if (top === undefined || at === null) return [];
      const away = !viewport.height ? null
        : at < viewport.top ? "above" : at > viewport.top + viewport.height - bottomRoom ? "below" : null;
      return [{ person, top: top + 2, away }];
    });
  })();
  // With a margin beside the page, each Agent at work stands in it, beside the line it writes, its channel under
  // it, and the cards make room (§4.4); an idle one leaves it, and its channel is a card again. Without one, each
  // Agent on the page is its face at the right edge (§3.2).
  const writersInMargin = marginOn && (drawn || openInMargin);
  const marginWriters: MarginWriter[] = writersInMargin ? pens.filter((pen) => !pen.person.idle).map(({ person }) => ({
    key: person.key, person, anchor: person.anchor,
    conversation: marginCards.find((card) => card.conversationId === person.conversationId) ?? null,
    channel: person.conversationId ? conversationName(person.conversationId) : null,
  })) : [];
  const edgePens = writersInMargin ? [] : pens;
  // Room beside the text column for a face to carry its name: from the column's edge to the article's.
  const penRoom = ((): number => {
    if (phone) return 0;
    const { articleRect, columnRect } = readGeometry();
    if (!articleRect || !columnRect) return 0;
    return articleRect.right - columnRect.right;
  })();
  // The page's button: the face of the Agent the reader co-writes with, while no Agent is on the page;
  // an Agent just called shows there, starting, until it is on the page beside its line.
  const caller = ((): { agent: { name: string; face: FaceOf }; starting: boolean } | null => {
    if (!phone || mode !== "page" || !drawn || !canEdit || people.some((person) => person.agent && !person.idle)) return null;
    const harness = called && called.pageId === pageId ? called.harness : writers.agents[0]?.harness;
    return harness ? { agent: { name: harness, face: { kind: "agent", name: harness, harness } },
      starting: Boolean(called && called.pageId === pageId) } : null;
  })();
  const tapped = dialog && typeof dialog === "object" && dialog.kind === "agent"
    ? people.find((person) => person.key === dialog.key) ?? null : null;
  // What may be done to an Agent at work on the page, from its face or its pill: end its co-writing, take back
  // its last change while nobody changed it since, or, once it went quiet, have another Agent write instead.
  const agentControls = (person: PresentPerson) => {
    const conversationId = person.conversationId;
    const instead = person.stalled ? switchWriter(person.name) : undefined;
    return {
      stop: page && conversationId && canEdit ? () => {
        setDialog(null);
        void pageApi.endCoWriting(spaceId ?? "", page.pageId, token, conversationId)
          .catch((cause: unknown) => setNotice(userErrorMessage(cause, "Couldn't stop the Agent")));
      } : null,
      undo: page && conversationId && person.undoable && canEdit ? () => {
        setDialog(null);
        void pageApi.undoCoWriting(spaceId ?? "", page.pageId, token, conversationId)
          .then(({ outcome }) => {
            if (outcome === "changed") setNotice("Someone changed it since, so it stays");
          })
          .catch((cause: unknown) => setNotice(userErrorMessage(cause, "Couldn't undo the Agent's change")));
      } : null,
      switchTo: page && instead ? { label: onboardingCopy.coWrite.switchTo(instead), run: () => {
        setDialog(null);
        if (conversationId && canEdit) void pageApi.endCoWriting(spaceId ?? "", page.pageId, token, conversationId).catch(() => {});
        void coWrite(instead, null);
      } } : null,
    };
  };
  const tappedControls = tapped ? agentControls(tapped) : null;
  // People editing the page, by their caret's line: with the margin's cards, who is told at its edges when out of
  // view (§3.2). Someone only reading is in the presence stack; an Agent is its pen or its pill in the margin.
  const editors = mode === "page" && drawn ? people.flatMap((person) => {
    const top = anchorTops.get(person.anchor);
    return !person.agent && person.editing && !person.idle && top !== undefined ? [{ person, top }] : [];
  }) : [];
  const marginView = ((): { top: number; height: number } | null => {
    const base = columnTop();
    const article = articleElement.current;
    if (!marginOn || !drawn || !viewport.height || base === null || !article) return null;
    // Sticky margin navigation starts inside the article's top padding; its bottom must still fit the scrollport.
    const inset = parseFloat(getComputedStyle(article).paddingTop) || 0;
    return { top: viewport.top - base + inset, height: Math.max(0, viewport.height - inset) };
  })();
  // Where the page ends without the margin: its text's end, or the window's bottom on a page shorter than the window.
  const marginEnd = ((): number | null => {
    const text = (drawn ? anchorTops : previewTops).get("end");
    if (text === undefined) return null;
    const base = columnTop();
    return base !== null && viewport.height ? Math.max(text, viewport.height - base) : text;
  })();
  // Without a margin, the same card stands at the page's right edge, for the people editing out of view.
  const edgeOffscreen = ((): { above: OffscreenEntry[]; below: OffscreenEntry[] } => {
    const above: OffscreenEntry[] = [];
    const below: OffscreenEntry[] = [];
    if (marginOn || mode !== "page" || !drawn || !viewport.height) return { above, below };
    for (const { person } of editors) {
      const top = contentTop(person.anchor);
      if (top === null) continue;
      if (top < viewport.top + 8) above.push({ key: person.key, top, person });
      else if (top > viewport.top + viewport.height - 24) below.push({ key: person.key, top, person });
    }
    return { above, below };
  })();
  // Where others are and where discussions are, along the scrollbar (§3.2).
  needsScrollViewportRef.current = Boolean(suggestedBy || people.length > 0 || (marginOn && marginCards.length > 0));

  const scrollMarks = ((): PageScrollMark[] => {
    if (mode !== "page" || !drawn) return [];
    const liveDiscussions = marginCards.filter((card) => card.live && !card.resolved);
    if (people.length === 0 && liveDiscussions.length === 0) return [];
    const article = articleElement.current;
    const base = columnTop();
    if (!article || base === null) return [];
    const height = article.scrollHeight || 1;
    const at = (anchor: string) => {
      const top = anchorTops.get(anchor);
      return top === undefined ? null : (base + top) / height;
    };
    const marks: PageScrollMark[] = [];
    const push = (mark: Omit<PageScrollMark, "fraction" | "top">, anchor: string) => {
      const fraction = at(anchor);
      if (fraction !== null) marks.push({ ...mark, fraction, top: fraction * height });
    };
    for (const person of people) {
      push({ key: `person:${person.key}`, kind: "person", color: person.color,
        title: `${person.name} · ${person.detail}` }, person.anchor);
    }
    for (const item of liveDiscussions) {
      const top = base + anchorTop(anchorTops, item);
      marks.push({ key: `conversation:${item.conversationId}`, kind: "discussion", top, fraction: top / height,
        unread: item.unread, title: `${item.name ?? "Conversation"}${item.unread ? ` · ${item.unread} unread` : ""}` });
    }
    return marks;
  })();
  const listSection = dialog && typeof dialog === "object" && dialog.kind === "conversations" ? dialog : null;

  const hasChildren = pages.some((item) => item.parentPageId === pageId);
  const removePage = async () => {
    if (!spaceId || !page) return;
    await pageApi.remove(spaceId, page.pageId, token);
    queryClient.setQueryData<PageSummary[]>(xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-tree", [spaceId]), (current) =>
      current?.filter((item) => item.pageId !== page.pageId));
    setDialog(null);
    onPageDeleted();
    await queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes("page-tree") });
  };

  const historyBar = <PageHistoryBar history={history} canEdit={canEdit} onClose={() => setMode("page")} replayControls={!phone} />;
  const historyRail = (
    <PageHistoryRail history={history} fold={!roomy} conversationName={conversationName} onOpenConversation={openConversation} />
  );
  const controls = (
    <>
      {mode === "page" && drawn && changeList.length > 0 && (
        <Button variant="ghost" size="sm" aria-pressed={changesOpen} title="Changes since you opened this page"
          onClick={() => setChangesOpen((open) => !open)}>
          <Undo2 /> Changes
        </Button>
      )}
      {/* What only a made page has: its conversations, history and sharing. A new page gets them on its first write. */}
      {!pending && (
        <>
          <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "conversations", blockId: null })}
            aria-label={`All conversations, ${conversations.length}`} title="All conversations about this page">
            <MessageSquare /> {conversations.length}
            {conversations.some((item) => item.unread > 0) && <span aria-label="Unread conversations" className="size-1.5 rounded-full bg-destructive" />}
          </Button>
          <Button variant="ghost" size="sm" title={lastEdit ?? "Version history"}
            aria-label={`Version history${visit.fresh ? ", changed since your last visit" : ""}`} onClick={openHistory}>
            <History /> History
            {visit.fresh && <span className="page-new-dot" data-testid="page-history-new" />}
          </Button>
          {visit.fresh && (
            <Button variant="secondary" size="sm" data-testid="page-replay" onClick={() => {
              openHistory();
              history.setReplay({ step: 0, pos: 0, clock: "" });
            }}><Play /> Replay while you were away</Button>
          )}
          <Button variant="ghost" size="sm" aria-expanded={dialog === "share"} onClick={(event) => {
            setShareAnchor(event.currentTarget);
            setDialog((open) => (open === "share" ? null : "share"));
          }}>
            <Share /> Share
          </Button>
          {canEdit && (
            <Button variant="ghost" size="sm" title="Delete page" aria-label="Delete page"
              onClick={() => setDialog("delete")}><Trash2 /></Button>
          )}
        </>
      )}
    </>
  );

  // Back to the message whose edit card opened this page, named by its conversation.
  const backTo = cameFrom?.pageId === pageId && onReturnToMessage ? cameFrom.from : null;
  const back = backTo ? (
    <button type="button" className="app-page-back mr-auto" data-testid="page-back-to-message"
      onClick={() => onReturnToMessage!(backTo)}>
      <ChevronLeft aria-hidden="true" />
      <span>{conversationName(backTo.channelId) ?? "Back to the conversation"}</span>
    </button>
  ) : <span className="mr-auto" />;
  // The page's column, with room for the margin beside it when there is one.
  const column = cn("mx-auto max-w-3xl", roomy && "max-w-[calc(48rem+21.5rem)]");
  return (
    <div className={cn("relative flex min-h-0 min-w-0 flex-1 overflow-hidden", marginOn && "pages-margin-on")}
      data-testid="pages-view">
      <PageFind scope={articleElement} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* On a desktop the page's controls hold the band at the top, and the page scrolls below it: nothing
            passes under the band, and whatever waits at the page's top edge waits below it, clear of the
            window's search there. */}
        {!phone && (
          <div className="app-page-band shrink-0 px-6 lg:px-12">
            <header className={cn(column, "app-band-header flex flex-wrap items-center gap-1.5")} data-testid="page-controls">
              {/* History is the page's other state, and its header says so: the way back, in place of the page's controls. */}
              {mode === "history" ? historyBar : (
                <>
                  {back}
                  {/* The page speaks of saving only when something is wrong; who wrote it stands under its title. */}
                  <span className="mr-1 inline-flex items-center gap-1 text-xs text-muted-foreground" data-testid="page-save-state">
                    {offline ? "Offline · your changes sync when you reconnect"
                      : !pending && slowToConnect ? "Connecting…"
                      : connected && !canEdit ? <><Lock className="size-3" aria-hidden="true" />Read-only</> : null}
                  </span>
                  {controls}
                </>
              )}
            </header>
          </div>
        )}
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <PageScrollMarks marks={scrollMarks} onJump={scrollToContent}
            viewport={{ start: viewport.top / (articleElement.current?.scrollHeight || 1),
              size: viewport.height / (articleElement.current?.scrollHeight || 1) }} />
          {(["above", "below"] as const).map((side) => edgeOffscreen[side].length > 0 && (
            <div key={side} className={cn("pointer-events-none absolute right-6 z-20 w-[min(18rem,calc(100%-3rem))] lg:right-12",
              side === "above" ? "top-2" : "bottom-3")}>
              <PageOffscreenCard side={side} entries={edgeOffscreen[side]} onJump={scrollToContent} />
            </div>
          ))}
          <article ref={measureArticle} className={phone ? "app-mobile-page-article min-h-0 min-w-0 flex-1 overflow-y-auto px-6"
            : "app-page-article min-h-0 min-w-0 flex-1 overflow-y-auto px-6 pt-4 pb-6 lg:px-12"}>
            <div className={column}>
              {phone && (
                <div className="-mr-2 flex items-center justify-end gap-1 pb-3" data-testid="page-controls">
                  {mode === "history" ? historyBar : <>{backTo && back}{controls}</>}
                </div>
              )}
              {notice && <p className={noticeClass("attention", "mb-3 rounded-md px-3 py-2 text-sm")}>{notice}</p>}
              {migration.data?.state === "proposed" && (
                // An Agent drafted the move; it waits for an owner or admin, however many pages exist.
                <p className={noticeClass("secondary", "mb-3 flex items-center gap-2 rounded-md px-3 py-2 text-sm")}
                  data-testid="page-migration-notice">
                  <span className="min-w-0 flex-1">A draft moves this Space&apos;s conversations to pages.</span>
                  <Button size="xs" variant="outline" onClick={() => setReviewing(spaceId)}>Review</Button>
                </p>
              )}
              {mode === "history" && page ? (
                // The same column and the same margin as the page, so the text stands where it stood; on a phone
                // it ends above the replay's controls at the bottom.
                <div className={cn("flex gap-6", phone && history.news.length > 0 && "pb-28")}>
                  <div className="relative min-w-0 max-w-3xl flex-1 page-byline-room">
                    {!roomy && !history.replay && historyRail}
                    {history.replay && spaceId && page && history.revisions.find((r) => r.revision === history.since) ? (
                      <PageReplayStage spaceId={spaceId} pageId={page.pageId} token={token}
                        since={history.revisions.find((r) => r.revision === history.since)!}
                        ticks={replayTicks} paused={Boolean(history.replay.paused)} speed={history.speed}
                        references={references} mediaUrl={mediaUrl}
                        onProgress={(position) => history.setReplay((now) => now && { ...now, ...position })}
                        onDone={() => { history.setReplay(null); history.choose("since"); }} />
                    ) : <PageHistoryDocument history={history} references={references} mediaUrl={mediaUrl} />}
                  </div>
                  {roomy && history.replay && (
                    // The timeline stays where it is on screen while the page scrolls under it.
                    <aside className="w-80 shrink-0"><div className="sticky top-4 pt-12"><PageRewindColumn history={history} /></div></aside>
                  )}
                  {/* Without room beside the text, the timeline is a thin rail at the window's edge. */}
                  {!roomy && history.replay && <PageRewindColumn history={history} compact />}
                  {phone && <PageRewindDock history={history} />}
                  {roomy && !history.replay && (
                    // The versions stay beside the text as it scrolls, and a long list scrolls on its own.
                    <aside className="w-80 shrink-0">
                      <div className="sticky top-4 max-h-[calc(100dvh-8rem)] overflow-y-auto">{historyRail}</div>
                    </aside>
                  )}
                </div>
              ) : (
                <div className="flex gap-6">
                  <div ref={docColumn} className={cn("relative min-w-0 max-w-3xl flex-1", !pending && "page-byline-room")}>
                    <PagePens pens={edgePens} room={penRoom} onJump={jumpTo}
                      onOpen={(person) => setDialog({ kind: "agent", key: person.key })} />
                    {suggestionMark && suggestedBy && (
                      <PageChangeMark top={suggestionMark.top} away={suggestionMark.away} testId="page-suggestions"
                        label={`${suggestedBy} suggests this change, ${suggesting.current + 1} of ${suggesting.count}`}>
                        {/* Its face rides its pen in the line; here it says who waits, while the line is out of view. */}
                        {suggestionMark.away && waiting.face && <button type="button" className="page-change-face"
                          aria-label={`${suggestedBy}, show its change`}
                          title={`${suggestedBy} suggests · ${suggesting.current + 1} of ${suggesting.count}`}
                          onClick={() => suggestionControl.current?.step(0)}>
                          <Face of={waiting.face} size="sm" shape="circle" glass={false} className="pointer-events-none rounded-full" />
                        </button>}
                        <button type="button" onClick={() => suggestionControl.current?.take()} aria-label="Take this change"
                          title={phone ? "Accept" : "Accept (Tab)"} className="page-change-button is-primary">
                          <Check className="size-4" />
                        </button>
                        <button type="button" onClick={() => suggestionControl.current?.leave()} aria-label="Leave this change"
                          title={phone ? "Skip" : "Skip (Esc)"} className="page-change-button">
                          <X className="size-4" />
                        </button>
                      </PageChangeMark>
                    )}
                    {!drawn && document.data && (
                      // Where the editor's host holds its height.
                      <div className="min-h-[50vh]"><PageDocumentStatic body={document.data.body} testId="page-preview"
                        references={references} mediaUrl={mediaUrl} onAnchorOffsets={setPreviewTops} /></div>
                    )}
                    {!pending && !drawn && !document.data && !document.isError && (tree.isLoading || document.isLoading || Boolean(page)) && (
                      <PageDocumentSkeleton label="Loading page" />
                    )}
                    <div className={drawn ? undefined : "hidden"}>
                      {session && <PageEditor key={session.doc.guid} session={session} canEdit={canEdit} writeOn={writeOn}
                        {...(coWriter ? { placeholder: onboardingCopy.coWrite.firstLine(coWriter) } : {})}
                        onReady={() => setEditorReady(true)} commentInMargin={marginOn}
                        onCommentBox={setCommentBox}
                        suggestions={drawn ? waiting.suggestions : null} onSuggestions={setSuggesting}
                        suggestionControl={suggestionControl}
                        actions={sectionActions} headingActions={headingActions} sections={sections}
                        onBlocks={(next) => startTransition(() => setEditorBlocks({ session, blocks: next }))}
                        follow={follow} onOpenConversation={openConversation} discussions={discussions}
                        programs={programsByName} onProgramsPresent={setHasProgram} references={references} completion={completion}
                        summons={pageSummons}
                        focusedConversationId={activeConversationId ?? focused} readCard={readCard}
                        onFocusConversation={setFocused}
                        onAnchorOffsets={setAnchorTops} cursorPresence={cursorPresence} readGitHubFile={readGitHubFile}
                        mediaUrl={mediaUrl} uploadMedia={uploadMedia} onChanges={setSessionChanges} blame={blame}
                        writing={writingNow} />}
                    </div>
                  </div>
                  {/* The margin holds its room from the start, so the text does not reflow when the page has synced;
                      its cards and an open conversation show beside the preview's sections, and move to their
                      anchors in the text once the page is drawn. */}
                  {marginOn && (
                    <aside className="w-80 shrink-0">
                      {changesOpen && sessionChanges ? (
                        <div className="sticky top-4">
                          <PageSessionChangesList list={changeList} changes={sessionChanges} onClose={() => setChangesOpen(false)} />
                        </div>
                      ) : (drawn || openInMargin || (document.data && links.data)) && <PageMargin conversations={marginCards}
                        tops={drawn ? anchorTops : previewTops} focusedId={focused} canResolve={canEdit}
                        writers={marginWriters} editors={editors} view={marginView} end={marginEnd}
                        onJump={(top) => { const base = columnTop(); if (base !== null) scrollToContent(base + top); }}
                        onWriter={(writer) => setDialog({ kind: "agent", key: writer.key })}
                        writerActions={(person) => {
                          const controls = agentControls(person);
                          return (
                            <>
                              {controls.switchTo && (
                                <button type="button" onClick={controls.switchTo.run}
                                  className={actionClass({ variant: "primary", size: "sm" })}>{controls.switchTo.label}</button>
                              )}
                              {controls.undo && (
                                <button type="button" onClick={controls.undo}
                                  className={actionClass({ variant: "secondary", size: "sm" })}>Undo</button>
                              )}
                              {controls.stop && (
                                <button type="button" onClick={controls.stop}
                                  className={actionClass({ variant: "secondary", size: "sm" })}>Stop</button>
                              )}
                            </>
                          );
                        }}
                        openId={openInMargin ? activeConversationId : null}
                        draft={drawn ? commentBox : null}
                        {...(renderConversation ? { renderOpen: () => renderConversation("margin") } : {})}
                        {...(onCloseConversation ? { onClose: onCloseConversation } : {})}
                        {...(onExpandConversation ? { onExpand: onExpandConversation } : {})}
                        onOpen={openConversation} onResolve={(linkId) => void resolveDiscussion(linkId)}
                        onFocus={setFocused} />}
                    </aside>
                  )}
                </div>
              )}
            </div>
          </article>
        </div>
      </div>
      {phone && mode === "page" && drawn && (
        <PagePhoneDock caller={caller?.agent ?? null} starting={caller?.starting ?? false}
          onCall={() => setDialog({ kind: "write" })} />
      )}
      {docked && renderConversation?.("dock")}
      {sessionChanges && mode === "page" && (
        <>
          <PageUndoNotice notice={undoNotice} changes={sessionChanges} onShowChanges={() => setChangesOpen(true)} />
          {/* Without the margin beside the page, the list opens over it. */}
          <PageDialog open={changesOpen && !marginOn} onClose={() => setChangesOpen(false)} id="page-session-changes-title"
            title="Changes since you opened">
            <PageSessionChangesList list={changeList} changes={sessionChanges} />
          </PageDialog>
        </>
      )}
      {page && (
        <>
          {((dialog && typeof dialog === "object" && dialog.kind === "write") || tapped) && (
            <PageWriteWith agents={writers.agents} onClose={() => setDialog(null)}
              working={tapped ? { name: tapped.name, face: tapped.face, doing: tapped.detail } : null}
              onStart={(harness) => { setDialog(null); void coWrite(harness, null); }}
              {...(tappedControls?.switchTo ? { switchTo: tappedControls.switchTo } : {})}
              onOpenConversation={tapped?.conversationId
                ? () => { setDialog(null); openConversation(tapped.conversationId!); } : null}
              onStop={tappedControls?.stop ?? null} onUndo={tappedControls?.undo ?? null} />
          )}
          <DeletePageDialog open={dialog === "delete"} title={page.title} hasChildren={hasChildren}
            onClose={() => setDialog(null)} onDelete={removePage} />
          <ShareDialog open={dialog === "share"} anchor={shareAnchor} onClose={closeShare} canPublish={canMigrate}
            canEdit={canEdit} published={Boolean(page.publishedAt)} restricted={restricted} members={members.length}
            pageLink={pageLink()} publicUrl={publicUrl} suggestOnly={page.agentSuggestOnly} rulesPage={page.governance}
            onTogglePublished={togglePublished} onToggleSuggestOnly={toggleSuggestOnly} onToggleRulesPage={toggleRulesPage} />
          <PageDialog open={listSection !== null} onClose={() => setDialog(null)} id="page-conversations-title"
            title="Conversations about this page" wide>
            <ConversationList conversations={conversations} blocks={blocks} onOpen={openConversation}
              focusBlockId={listSection?.blockId ?? null}
              {...(canEdit ? { onResolve: (linkId: string) => void resolveDiscussion(linkId) } : {})} />
          </PageDialog>
        </>
      )}
    </div>
  );
}

type PagesViewProps = Parameters<typeof PagesView>[0];

/** What the Overview takes from the shell beyond what a page does: the reader's conversations and how to act in them. */
export type PagesOverviewActions = Pick<PageOverviewProps, "channels" | "onMarkDone" | "onOpenSection"> & {
  /** Names the Overview in the URL, as a page a desktop lands on is named: a conversation opens beside what is named. */
  onLand: () => void;
};

/**
 * The Pages area's main surface: a page, or the Overview (docs/design/pages-overview.md). The Overview is
 * opened by its row, and is what a desktop lands on when no page is chosen and the Space has pages; a Space
 * without pages lands on the page view, which offers to make the first one.
 */
export function PagesSurface({ overview, ...page }: PagesViewProps & { overview: PagesOverviewActions }) {
  const tree = usePageTree(page.spaceId, page.token);
  // A Space whose tree arrived empty stays on the page view until a page is opened: its first page is made
  // there, and its move to pages is reviewed there through the moment the pages appear.
  const [startedEmpty, setStartedEmpty] = useState<string | null>(null);
  const empty = tree.data?.length === 0 ? page.spaceId : page.selectedPageId ? null : startedEmpty;
  if (empty !== startedEmpty) setStartedEmpty(empty);
  const hasPages = tree.data === undefined || tree.data.length > 0;
  const landing = page.layout !== "phone" && page.selectedPageId === null && empty !== page.spaceId && hasPages;
  const land = useRef(overview.onLand);
  land.current = overview.onLand;
  const landed = landing && tree.data !== undefined;
  useEffect(() => { if (landed) land.current(); }, [landed]);
  if (page.spaceId && hasPages && (page.selectedPageId === OVERVIEW_PAGE_ID || landing)) {
    return <PagesOverview spaceId={page.spaceId} pages={tree.data ?? NO_PAGES} overview={overview} page={page} />;
  }
  // The Overview named for a Space that has no pages is that Space's page view, where its first page is made.
  return <PagesView {...page} selectedPageId={page.selectedPageId === OVERVIEW_PAGE_ID ? null : page.selectedPageId} />;
}

const NO_PAGES: PageSummary[] = [];
const NO_AGENTS_ON_PAGES: ReadonlyMap<string, readonly PageTreeAgent[]> = new Map();

function PagesOverview({ spaceId, pages, overview, page }: { spaceId: string; pages: readonly PageSummary[];
  overview: PagesOverviewActions; page: PagesViewProps }) {
  const agents = usePageAgents(spaceId, page.token).data?.agents ?? NO_AGENTS_ON_PAGES;
  const writers = usePageWriters(spaceId, page.token, true);
  const harnesses = useMemo(() => writers.agents.map((agent) => agent.harness), [writers.agents]);
  // What waits is one sentence out of a conversation. It opens beside the Overview, at that sentence, as a
  // conversation opens beside a page: the list stays, and closing it (its ✕, Escape, Back) comes back. On a
  // phone the shell shows it over the Overview, as it does over a page.
  const openId = page.activeConversationId ?? null;
  const docked = Boolean(openId) && page.layout !== "phone";
  const { onConversationDockChange, onCloseConversation } = page;
  useEffect(() => {
    onConversationDockChange?.(docked);
    return () => onConversationDockChange?.(false);
  }, [docked, onConversationDockChange]);
  useEffect(() => {
    if (!docked || !onCloseConversation) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Escape in a field, a menu or a dialog is theirs.
      if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable], [role='dialog'], [role='menu']")) return;
      onCloseConversation();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [docked, onCloseConversation]);
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <PageOverviewView key={spaceId} spaceId={spaceId} token={page.token} layout={page.layout ?? "desktop"} pages={pages}
        agentsOnPages={agents} harnesses={harnesses} restricted={(pageId) => effectivelyRestricted(pageId, pages)}
        onSend={page.onSend} conversation={page.conversation} onResolveConversation={page.onResolveConversation}
        onDiscuss={page.onDiscuss} onOpenConversation={page.onOpenConversation} openConversationId={openId} {...overview} />
      {docked && page.renderConversation?.("dock")}
    </div>
  );
}
