"use client";

import {
  automaticConversationName, channelPresenceInstances, faceOfSender, formatChannelDocumentHash, isLiveAgentStatus, isLiveChannel,
  pageAuthorColor, pageAuthorLabel, pageCommentTransition, pageReferenceToken, pageTitleLine, parseChannelDocumentHash,
  resolveChannelSectionAddress, WEB_PROXY_ROUTES,
  type AgentInvocationSelection, type ChannelSnapshot, type FaceOf, type LiveChannel, type PageAuthor,
  type PageConversation, type PageLink, type SpaceMember,
} from "@xmatrix/protocol";
import type { PageDocBlock } from "@xmatrix/protocol/page-document";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, History, ImagePlus, Lock, MessageSquare, PanelRight, Play, Share, Trash2, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { noticeClass } from "@/components/ui/status-tone";
import { actionClass } from "@/components/ui/action-tone";
import { useAuth } from "@/lib/auth-context";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { postNornRequest } from "@/components/dashboard/norn-request-card";
import type { AnswerPageProgramCard } from "./page-program-chips";
import { useScopedEffect } from "@/lib/lifecycle/use-scope";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import {
  pageApi, pageChildren,
  type PageComment, type PageLinkAnchor, type PagePresenceState, type PageRevisionMoment, type PageSummary, type PageTreeAgent,
} from "@/lib/pages/page-client";
import { PageLiveSession } from "@/lib/pages/page-live-session";
import type { PageBlameSource } from "./page-blame";
import { cn } from "@/lib/utils";
import { PAGE_COLUMN_CLASS_NAME, PAGE_COLUMN_ROOMY_CLASS_NAME } from "@/components/dashboard/row-frames";
import {
  projectPageOutlineEntries,
  type DocumentOutlineEntry,
  type OutlineHeadingSample,
} from "@/components/dashboard/document-heading-outline-model";
import { useDocumentOutlineScrollSpy } from "@/components/dashboard/use-document-outline-scrollspy";
import { scrollElementIntoContainerTop } from "@/components/dashboard/workspace-shell-helpers";
import { PageDetailsDrawer } from "./page-details-drawer";
import {
  buildPageCollaborators,
  extractPageSummaryExcerpt,
} from "./page-details-model";
import { PageDocumentSkeleton } from "@/components/dashboard/view-skeletons";
import { CodexVoiceControl } from "@/components/voice/codex-voice-control";
import { Face } from "@/components/dashboard/face";
import { useMessageReferenceCatalog } from "@/components/dashboard/message-reference-catalog";
import { useRealtimeChannelsSelection } from "@/components/dashboard/realtime-channels";
import { clearBrowserHash, pagesViewPath } from "@/components/dashboard/workspace-shell-navigation";
import type {
  CursorPresence, Discussion, HeadingActions, PageCompletion, PageSectionActions, SectionNote, SuggestionControl,
} from "./page-editor";
import {
  ConversationList, DeletePageDialog, PageChangeMark, PageDialog, PagePens, PageScrollMarks, ShareDialog,
  type PresentPerson,
} from "./page-chrome";
import { PageMargin, PageOffscreenCard } from "./page-margin";
import { PageCommentCard } from "./page-comment-card";
import { ShareReaders } from "./page-share-readers";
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
  marginConversations, sectionConversationCounts, withOpenConversation, type LiveConversation,
} from "./page-margin-model";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { OVERVIEW_PAGE_ID } from "./page-overview-model";
import { PageOverviewView, type PageOverviewProps } from "./page-overview";
import { discussionQuote, discussionTitle, quotedMessage, type DiscussionQuote } from "@/components/dashboard/selection-discussion";
import { refetchUnlessHumanPush } from "@/components/dashboard/workspace-resource-push";
import { PageMigrationReview, usePageMigration } from "./page-migration-review";
import {
  commentTaker,
  formatPageCommentResolveMessage,
  formatPageDiscussionResolveMessage,
  formatPromotedPageCommentMessage,
  selectPageDiscussionResolver,
} from "./page-comment";
import type { PageCommentComposerContext } from "./page-comment-box";
import { instanceCall, pageInstances, type PageInstance } from "./page-instances";
import { NEW_PAGE_ID, NEW_PAGE_TITLE, type PageCreation } from "./page-creation";
import { pageMentions, type PageReferenceTargets } from "./page-reference-chips";
import type { PageSummons } from "./page-mention-summons";
import type { PageEditOpening } from "@/components/dashboard/page-edit-cards";
import { usePageSummons, type PageSummon } from "./page-summon-store";
import { PageFind } from "./page-find";
import { avatarImageSrc } from "@/components/dashboard/identity-avatar";
import { UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";
import { appAddressOrigin } from "@/lib/app-address";
import {
  initialPageSession, isPageSessionDrawn, projectPageViewport, stepPageSession, type PageSessionView,
} from "./page-session-state";
import {
  hydrateCachedPageDocument, pageDocumentQuery, pageLinksQuery, preloadPageChunks, usePageAgents, usePageTree,
} from "./page-tree-panel";

const PageEditor = dynamic(() => import("./page-editor").then((m) => m.PageEditor), { ssr: false, loading: () => null });
const PageDocumentStatic = dynamic(() => import("./page-document-static").then((m) => m.PageDocumentStatic), { ssr: false, loading: () => null });

const PAGE_REVISION_QUERIES = ["page-links", "page-programs", "page-awareness"];
const REVISION_REFRESH_MS = 1_000;
const CONNECTING_SAID_AFTER_MS = 2_000;
const PEN_BOTTOM_ROOM = 110;
const DESKTOP_PEN_BOTTOM_ROOM = 44;
const CALLED_SHOWS_MS = 3 * 60_000;
const MARGIN_ROOM_PX = 640 + 24 + 320;
const CO_WRITER_DOING: Partial<Record<string, string>> = { thinking: "thinking", writing: "writing", waiting: "waiting for you" };
const NO_MEMBERS: readonly SpaceMember[] = [];
const NO_PAGES: PageSummary[] = [];

type PageDialogState =
  | "share"
  | "delete"
  | { kind: "conversations"; blockId: string | null }
  | { kind: "write" }
  | { kind: "agent"; key: string };

const documentTitle = (blocks: PageDocBlock[], markdown: string | undefined): string | null =>
  blocks.length > 0 ? blocks.find((b) => b.depth === 1)?.title.trim() || null : pageTitleLine(markdown ?? "")?.title || null;

const unmadePage = (parentPageId: string | null): PageSummary => ({
  pageId: NEW_PAGE_ID, parentPageId, title: NEW_PAGE_TITLE, position: "", accessMode: "open",
  headRevision: 0, agentSuggestOnly: false, canEdit: true, updatedAt: "", publishedAt: null, governance: false,
});

function effectivelyRestricted(pageId: string, pages: readonly PageSummary[]): boolean {
  const byId = new Map(pages.map((p) => [p.pageId, p]));
  for (let p = byId.get(pageId), depth = 0; p && depth < 64; p = p.parentPageId ? byId.get(p.parentPageId) : undefined, depth++) {
    if (p.accessMode === "restricted") return true;
  }
  return false;
}

function liveRunOf(state: PagePresenceState, agents: readonly PageTreeAgent[]): PageTreeAgent | undefined {
  const user = state.user;
  if (user?.kind !== "agent") return undefined;
  return agents.find((a) => a.conversationId === user.conversationId && (a.name === user.name || a.name.startsWith(`${user.name}:`)));
}

function usePresence(session: PageLiveSession | null): Array<{ clientId: number; state: PagePresenceState }> {
  const [states, setStates] = useState<Array<{ clientId: number; state: PagePresenceState }>>([]);
  useScopedEffect("visit", "page-presence", (scope) => {
    if (!session) return;
    const read = () => startTransition(() => setStates([...session.awareness.getStates().entries()]
      .filter(([clientId]) => clientId !== session.doc.clientID)
      .map(([clientId, state]) => ({ clientId, state: state as PagePresenceState }))
      .filter(({ state }) => Boolean(state?.user))));
    const changed = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
      if ([...added, ...updated, ...removed].some((id) => id !== session.doc.clientID)) read();
    };
    read();
    session.awareness.on("change", changed);
    scope.defer(() => session.awareness.off("change", changed));
  }, [session]);
  return session ? states : [];
}

function useTicking(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useScopedEffect("visit", "page-ticking", (scope) => {
    if (!active) return;
    const sync = () => { if (!document.hidden) setNow(Date.now()); };
    sync();
    scope.interval(sync, 1000);
    scope.listen(document, "visibilitychange", sync);
  }, [active]);
  return now;
}

function liveAgents(channel: LiveChannel | undefined): LiveConversation["agents"] {
  if (!channel?.presence) return undefined;
  return channelPresenceInstances(channel.presence).flatMap((instance) => {
    if (!isLiveAgentStatus(instance.status)) return [];
    const name = instance.label || instance.agentName;
    return [{ instanceId: instance.id, name, status: instance.status,
      face: { kind: "agent", name, harness: instance.registration.harness, id: instance.id } }];
  });
}

function channelInstanceStatuses(channel: LiveChannel | undefined): Readonly<Record<string, string>> | undefined {
  if (!channel?.presence) return undefined;
  const statuses: Record<string, string> = {};
  for (const instance of channel.presence.instances.values()) {
    statuses[instance.id] = instance.status;
  }
  return statuses;
}

const briefDuration = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m`;
};

function PagesView({
  spaceId, token, selectedPageId, onSelectPage, onOpenSection, onPageDeleted, conversation, onSend, activeConversationId = null,
  renderConversation, onConversationDockChange, onCloseConversation, onExpandConversation, onOpenConversation,
  onConversationIntent, onResolveConversation, onDiscuss, canMigrate, layout = "desktop", onRegisterSectionTarget, onReturnToMessage,
  creation, members = NO_MEMBERS, commentComposer,
}: {
  spaceId: string | null;
  commentComposer?: PageCommentComposerContext;
  token: string;
  members?: readonly SpaceMember[];
  selectedPageId: string | null;
  onSelectPage: (pageId: string) => void;
  onOpenSection: (pageId: string, blockId?: string | null) => void;
  onPageDeleted: () => void;
  conversation: (conversationId: string) => ChannelSnapshot | null;
  onSend: (channel: ChannelSnapshot, body: string) => Promise<string | null>;
  activeConversationId?: string | null;
  renderConversation?: (placement: "margin" | "dock") => ReactNode;
  onConversationDockChange?: (docked: boolean) => void;
  onCloseConversation?: () => void;
  onExpandConversation?: (conversationId: string) => void;
  onOpenConversation: (conversationId: string, at?: { messageId: string; sequence?: number }) => void;
  onConversationIntent?: (conversationId: string) => void;
  onResolveConversation: (conversationId: string) => Promise<ChannelSnapshot | null>;
  onDiscuss: (input: {
    spaceId: string; pageId: string; blockId: string; name: string; restricted: boolean;
    anchor?: PageLinkAnchor; firstMessage?: string; quote?: DiscussionQuote; open?: boolean; coWrite?: boolean;
    firstSelections?: AgentInvocationSelection[];
    planned?: (conversationId: string) => void;
    sent?: (messageId: string | null) => void;
    existing?: ChannelSnapshot;
  }) => Promise<unknown>;
  canMigrate: boolean;
  layout?: "desktop" | "phone";
  onRegisterSectionTarget?: (deliver: (target: { pageId: string; blockId: string; opening?: PageEditOpening }) => void) => () => void;
  onReturnToMessage?: (from: PageEditOpening["from"]) => void;
  creation: PageCreation;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const paneActive = useAnimationActivity();
  const userId = user?.id ?? null;
  const queryFetch = useXMatrixQueryFetch(userId ?? "anonymous");
  const userName = user?.name || user?.email || "";
  const phone = layout === "phone";

  const tree = usePageTree(spaceId, token);
  const pages = tree.data ?? NO_PAGES;
  const [reviewing, setReviewing] = useState<string | null>(null);
  const migration = usePageMigration(spaceId ?? "", token, canMigrate && Boolean(spaceId));

  const pending = selectedPageId === NEW_PAGE_ID;
  const parentPageId = creation.parentPageId;
  const newPage = useMemo(() => (pending ? unmadePage(parentPageId) : null), [parentPageId, pending]);
  const pageId = pending ? null : selectedPageId ?? (phone ? null : pageChildren(pages).get(null)?.[0]?.pageId ?? null);
  const page = newPage ?? pages.find((item) => item.pageId === pageId) ?? null;

  const [session, setSession] = useState<PageLiveSession | null>(null);
  const [sessionState, setSessionState] = useState<PageSessionView>(() => initialPageSession(pending));
  const { editorReady, connected, offline, canEdit, headRevision, notice } = sessionState;
  const drawn = isPageSessionDrawn(sessionState);
  const setNotice = useCallback((next: string | null) => setSessionState((s) => stepPageSession(s, { type: "notice", notice: next })), []);
  const invalidateTree = useCallback(() => queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes("page-tree") }), [queryClient]);
  const answerProgramOpenCard = useCallback<AnswerPageProgramCard>(async ({ channelId, requestRef, outcome, text }) => {
    const refusal = await postNornRequest(queryFetch, token, WEB_PROXY_ROUTES.channel_norn_request_answer(channelId, requestRef), { outcome, text });
    if (!refusal) {
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => queryKey.includes("page-programs") || queryKey.includes("page-overview-requests"),
      });
    }
    return refusal;
  }, [queryClient, queryFetch, token]);

  const [slowToConnect, setSlowToConnect] = useState(false);
  useScopedEffect("visit", "slow-to-connect", (scope) => {
    if (connected) return;
    scope.timeout(() => setSlowToConnect(true), CONNECTING_SAID_AFTER_MS);
    scope.defer(() => setSlowToConnect(false));
  }, [connected]);

  const waitingRefetch = useRef<() => void>(() => undefined);
  const [mode, setMode] = useState<"page" | "history">("page");
  const [sessionChanges, setSessionChanges] = useState<PageSessionChanges | null>(null);
  const [changesOpen, setChangesOpen] = useState(false);
  const [desktopDetailsOpen, setDesktopDetailsOpen] = useState(true);
  const [overlayDetailsOpen, setOverlayDetailsOpen] = useState(false);
  const [isDesktopDetailsViewport, setIsDesktopDetailsViewport] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 1280px)");
    const update = () => setIsDesktopDetailsViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    setOverlayDetailsOpen(false);
  }, [page?.pageId, mode, isDesktopDetailsViewport]);
  const { list: changeList, notice: undoNotice } = useSessionChanges(sessionChanges);
  const [dialog, setDialog] = useState<PageDialogState | null>(null);
  const [shareAnchor, setShareAnchor] = useState<HTMLElement | null>(null);
  const closeShare = useCallback(() => setDialog((open) => (open === "share" ? null : open)), []);
  const [focused, setFocused] = useState<string | null>(null);
  const [commentBox, setCommentBox] = useState<{ top: number; height: number } | null>(null);
  const conversationIntent = useRef(onConversationIntent);
  conversationIntent.current = onConversationIntent;
  useEffect(() => { if (focused) conversationIntent.current?.(focused); }, [focused]);

  const [anchorTops, setAnchorTops] = useState<ReadonlyMap<string, number>>(new Map());
  const [previewTops, setPreviewTops] = useState<ReadonlyMap<string, number>>(new Map());
  const [articleWidth, setArticleWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const articleElement = useRef<HTMLElement | null>(null);
  const docColumn = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ top: 0, height: 0 });
  const needsScrollViewportRef = useRef(false);
  const scrollFrame = useRef(0);

  const readViewportNow = useCallback(() => {
    const article = articleElement.current;
    if (!article) return;
    const top = article.scrollTop;
    const height = article.clientHeight;
    startTransition(() => setViewport((cur) => (cur.top === top && cur.height === height ? cur : { top, height })));
  }, []);
  const readViewport = useCallback(() => {
    if (!needsScrollViewportRef.current || scrollFrame.current) return;
    scrollFrame.current = requestAnimationFrame(() => { scrollFrame.current = 0; readViewportNow(); });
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

  const blameRevision = useRef(headRevision);
  blameRevision.current = headRevision;
  const readGitHubFile = useCallback((href: string, signal: AbortSignal) => pageApi.githubFile(spaceId!, pageId!, token, href, signal), [spaceId, pageId, token]);
  const mediaUrl = useCallback((file: string) => (spaceId && pageId ? pageApi.mediaUrl(spaceId, pageId, file) : undefined), [spaceId, pageId]);
  const uploadMedia = useCallback(async (file: File, onProgress: (percent: number) => void) => {
    const writing = pageId ?? await session?.make();
    if (!spaceId || !writing) throw new Error("The page is not ready for media uploads");
    await pageApi.uploadMedia(spaceId, writing, token, file, onProgress);
  }, [spaceId, pageId, session, token]);

  const [cameFrom, setCameFrom] = useState<{ pageId: string; from: PageEditOpening["from"] } | null>(null);
  const [pendingSection, setPendingSection] = useState<{ pageId: string; blockId: string } | null>(null);
  useEffect(() => onRegisterSectionTarget?.((target) => {
    if (target.opening) setCameFrom({ pageId: target.pageId, from: target.opening.from });
    setPendingSection(target.blockId ? { pageId: target.pageId, blockId: target.blockId } : null);
  }), [onRegisterSectionTarget]);

  const visit = usePageVisit({
    spaceId, pageId, token, headRevision, onScreen: drawn,
    onRead: useCallback((read: string, revision: number) => {
      queryClient.setQueryData<PageSummary[]>(xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-tree", [spaceId]),
        (cur) => cur?.map((item) => (item.pageId === read ? { ...item, readRevision: revision } : item)));
    }, [queryClient, spaceId, userId]),
  });
  useEffect(preloadPageChunks, []);

  const refreshedAt = useRef<{ pageId: string | null; revision: number | null }>({ pageId: null, revision: null });
  useScopedEffect("visit", "page-revision-refresh", (scope) => {
    const last = refreshedAt.current;
    refreshedAt.current = { pageId, revision: headRevision };
    if (!spaceId || !pageId || headRevision === null || last.pageId !== pageId || last.revision === null || last.revision === headRevision) return;
    scope.timeout(() => void queryClient.invalidateQueries({
      predicate: ({ queryKey }) => PAGE_REVISION_QUERIES.some((n) => queryKey.includes(n)) && queryKey.includes(pageId),
    }), REVISION_REFRESH_MS);
  }, [headRevision, pageId, queryClient, spaceId]);

  useEffect(() => { if (pageId && pageId !== selectedPageId) onSelectPage(pageId); }, [onSelectPage, pageId, selectedPageId]);

  const madeHere = useRef<string | null>(null);
  useEffect(() => {
    if (pageId !== null && pageId === madeHere.current) return;
    setMode("page");
    setDialog(null);
    setFocused(null);
  }, [pageId]);

  const tokenRef = useRef(token);
  tokenRef.current = token;
  const hasToken = Boolean(token);
  useEffect(() => { if (token) session?.setToken(token); }, [session, token]);

  const make = useRef(creation.make);
  make.current = creation.make;
  const selectPage = useRef(onSelectPage);
  selectPage.current = onSelectPage;
  const madeSession = useRef<PageLiveSession | null>(null);

  useEffect(() => {
    if (!spaceId || (!pageId && !pending) || !userId || !hasToken) return;
    const made = madeSession.current;
    madeSession.current = null;
    const kept = made && made.pageId === pageId ? made : null;
    if (made && !kept) made.destroy();
    const live = kept ?? new PageLiveSession({
      spaceId, pageId, token: tokenRef.current,
      user: { ...(userId ? { id: userId } : {}), name: userName, color: pageAuthorColor({ kind: "user", id: userId }) },
      ...(pending ? {
        make: (doc: Uint8Array) => make.current(doc).catch((cause: unknown) => {
          setNotice(userErrorMessage(cause, "Couldn't create the page"));
          throw cause;
        }),
      } : {}),
    });
    if (!kept) {
      setSession(live);
      setSessionState(initialPageSession(pending));
    }
    const off = live.on((event) => {
      setSessionState((s) => stepPageSession(s, event, live.underway));
      if (event.type === "made") {
        madeHere.current = event.pageId;
        if (event.seeded) madeSession.current = live;
        selectPage.current(event.pageId);
      } else if (event.type === "committed") {
        void queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes("page-tree-agents") });
      } else if (event.type === "suggestion") {
        waitingRefetch.current();
      }
    });
    return () => {
      off();
      if (madeSession.current === live) return;
      live.destroy();
      setSession(null);
      setSessionState(initialPageSession(false));
      setChangesOpen(false);
    };
  }, [spaceId, pageId, pending, hasToken, userId, userName, queryClient, setNotice]);

  useEffect(() => () => {
    const made = madeSession.current;
    madeSession.current = null;
    made?.destroy();
  }, []);

  const [editorBlocks, setEditorBlocks] = useState<{ session: PageLiveSession; blocks: PageDocBlock[] } | null>(null);
  const blocks = useMemo(() => (editorBlocks && editorBlocks.session === session ? editorBlocks.blocks : []), [editorBlocks, session]);
  const presence = usePresence(session);
  const links = useQuery({
    ...pageLinksQuery(userId, spaceId ?? "", pageId ?? "", token),
    enabled: Boolean(spaceId && pageId),
    refetchInterval: paneActive ? () => refetchUnlessHumanPush(30_000) : false,
  });

  const [startedLinks, setStartedLinks] = useState<PageLink[]>([]);
  const linkList = useMemo(() => {
    const listed = links.data?.links ?? [];
    const started = startedLinks.filter((l) => l.pageId === pageId && !listed.some((i) => i.conversationId === l.conversationId));
    return started.length ? [...listed, ...started] : listed;
  }, [links.data, pageId, startedLinks]);
  const listedConversations = useMemo<PageConversation[] | undefined>(() => {
    const listed = links.data?.conversations;
    if (!listed) return listed;
    const started = startedLinks.filter((l) => !listed.some((i) => i.conversationId === l.conversationId));
    return started.length ? [...listed, ...started.map((l) => ({
      conversationId: l.conversationId, name: null, activityAt: l.createdAt, headSequence: 0, readSequence: 0, lastMessage: null, agents: [],
    }))] : listed;
  }, [links.data, startedLinks]);

  const linkedKey = [...new Set(linkList.map((l) => l.conversationId))].sort().join(",");
  const refetchLinks = links.refetch;
  useScopedEffect("visit", "page-links-catalog", (scope) => {
    const linked = new Set(linkedKey.split(",").filter(Boolean));
    let cancel: (() => void) | undefined;
    scope.listen(window, "xmatrix:channel-catalog-change", (event: Event) => {
      const channelId = (event as CustomEvent<{ channelId?: string }>).detail?.channelId;
      if (!channelId || !linked.has(channelId)) return;
      cancel?.();
      cancel = scope.timeout(() => void refetchLinks(), 800);
    });
  }, [linkedKey, refetchLinks]);

  const wasBeside = useRef(activeConversationId);
  useEffect(() => {
    if (wasBeside.current && !activeConversationId) void refetchLinks();
    wasBeside.current = activeConversationId;
  }, [activeConversationId, refetchLinks]);

  const linkedIds = useMemo(() => linkedKey.split(",").filter(Boolean), [linkedKey]);
  const liveAgentsOf = useRealtimeChannelsSelection(linkedIds, liveAgents);
  const liveConversation = useCallback((conversationId: string): LiveConversation | null => {
    const channel = conversation(conversationId);
    if (!channel) return null;
    const last = channel.lastMessage;
    return {
      name: channel.name ?? null,
      lastMessage: last ? { face: faceOfSender(last.from), label: last.from.label, bodyPreview: last.bodyPreview, sentAt: last.sentAt } : null,
      agents: liveAgentsOf(conversationId),
      ...(channel.historyHeadSequence !== undefined ? { headSequence: channel.historyHeadSequence } : {}),
      ...(channel.readSequence !== undefined ? { readSequence: channel.readSequence } : {}),
    };
  }, [conversation, liveAgentsOf]);

  const conversations = useMemo(() => marginConversations({ links: linkList, conversations: listedConversations, live: liveConversation, now: Date.now() }),
    [linkList, listedConversations, liveConversation]);
  const conversationName = useCallback((id: string) => conversations.find((i) => i.conversationId === id)?.name ?? conversation(id)?.name ?? null,
    [conversation, conversations]);
  const referenceActions = useRef({ conversation, onOpenConversation, onOpenSection });
  referenceActions.current = { conversation, onOpenConversation, onOpenSection };

  const pageCommentsQueryKey = useMemo(
    () => xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-comments", [spaceId, pageId]),
    [pageId, spaceId, user?.id],
  );
  const pageCommentsQuery = useQuery({
    queryKey: pageCommentsQueryKey,
    enabled: Boolean(spaceId && pageId && !pending && token),
    refetchInterval: paneActive ? () => refetchUnlessHumanPush(30_000) : false,
    queryFn: ({ signal }) => pageApi.comments(spaceId!, pageId!, token, false, signal)
      .then((result) => result.comments)
      .catch(() => [] as PageComment[]),
  });
  const pageComments = useMemo(() => pageCommentsQuery.data ?? [], [pageCommentsQuery.data]);
  const [promotingCommentIds, setPromotingCommentIds] = useState<ReadonlySet<string>>(() => new Set());
  const [resolvingCommentIds, setResolvingCommentIds] = useState<ReadonlySet<string>>(() => new Set());
  const resolvingCommentIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    setPromotingCommentIds((prev) => (prev.size === 0 ? prev : new Set()));
  }, [pageId]);

  const discussions = useMemo<Discussion[]>(() => [
    ...linkList.filter((l) => l.anchor && !l.resolvedAt).map((l) => ({
      linkId: l.linkId, conversationId: l.conversationId, from: l.anchor!.from, to: l.anchor!.to,
      name: conversationName(l.conversationId) ?? l.anchor!.quote,
    })),
    ...pageComments.filter((comment) => comment.anchor && comment.status !== "resolved").map((comment) => ({
      linkId: `comment:${comment.commentId}`,
      conversationId: `comment:${comment.commentId}`,
      from: comment.anchor!.from,
      to: comment.anchor!.to,
      name: comment.body,
    })),
  ], [conversationName, linkList, pageComments]);
  const readCard = useMemo(() => {
    const card = conversations.find((i) => i.conversationId === focused && i.anchor !== "page");
    return card ? { conversationId: card.conversationId, blockId: card.blockId } : null;
  }, [conversations, focused]);

  const awareness = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-awareness", [spaceId, pageId]),
    enabled: Boolean(spaceId && pageId && token),
    refetchInterval: paneActive ? () => refetchUnlessHumanPush(30_000) : false,
    queryFn: ({ signal }) => pageApi.awareness(spaceId!, pageId!, token, signal),
  });
  const lastEdit = useMemo(() => {
    const latest = (awareness.data?.blocks ?? []).map((b) => b.updated).filter((u) => u !== null).sort((a, b) => b.revision - a.revision)[0];
    if (!latest) return null;
    const who = latest.authors.map(pageAuthorLabel).join(", ");
    const when = formatRelativeAge(latest.createdAt) ?? new Date(latest.createdAt).toLocaleString();
    return who ? `Last edit by ${who} · ${when}` : `Last edit ${when}`;
  }, [awareness.data]);

  const [follow, setFollow] = useState<{ blockId: string; seq: number; align?: "center" | "start" } | null>(null);
  const followBlock = (blockId: string, align?: "center" | "start") =>
    setFollow((cur) => ({ blockId, seq: (cur?.seq ?? 0) + 1, ...(align ? { align } : {}) }));
  useEffect(() => {
    if (!pendingSection || pendingSection.pageId !== pageId || !blocks.some((b) => b.id === pendingSection.blockId)) return;
    setPendingSection(null);
    followBlock(pendingSection.blockId);
  }, [pendingSection, pageId, blocks]);

  const pageAgents = usePageAgents(spaceId, token);
  const rawLiveOnPage = useMemo(() => pageAgents.data?.agents.get(pageId ?? "") ?? [], [pageAgents.data, pageId]);
  const pageAgentChannelIds = useMemo(
    () => [...new Set(rawLiveOnPage.map((agent) => agent.conversationId))],
    [rawLiveOnPage],
  );
  const pageAgentStatusesOf = useRealtimeChannelsSelection(pageAgentChannelIds, channelInstanceStatuses);
  const liveOnPage = useMemo(
    () =>
      rawLiveOnPage.flatMap((agent) => {
        const statuses = pageAgentStatusesOf(agent.conversationId);
        if (!statuses) return [agent];
        const liveStatus = statuses[agent.instanceId];
        if (!liveStatus) return [agent];
        if (!isLiveAgentStatus(liveStatus)) return [];
        return liveStatus === agent.status ? [agent] : [{ ...agent, status: liveStatus }];
      }),
    [rawLiveOnPage, pageAgentStatusesOf],
  );
  const writers = usePageWriters(spaceId, token, Boolean(page) && canEdit);
  const mentions = useMemo(() => pageMentions(
    members.map((m) => ({ name: m.name, handle: m.handle, imageUrl: avatarImageSrc(m.avatarUrl) })),
    writers.agents.map((a) => a.harness)), [members, writers.agents]);
  const references = useMemo<PageReferenceTargets>(() => ({
    pageTitle: (id) => tree.data?.find((i) => i.pageId === id)?.title ?? null,
    channelName: (id) => referenceActions.current.conversation(id)?.name ?? null,
    openPage: (id, blockId) => referenceActions.current.onOpenSection(id, blockId),
    openChannel: (id) => referenceActions.current.onOpenConversation(id),
    mentions,
    instanceStatus: (cid, name) => liveOnPage.find((a) => a.conversationId === cid && a.name === name)?.status ?? null,
  }), [liveOnPage, mentions, tree.data]);

  const onboardingCopy = useOnboardingCopy(spaceId, token, userId ?? undefined);
  const waiting = usePageSuggestions(spaceId, pageId, token, Boolean(page));
  const [suggesting, setSuggesting] = useState<SuggestionsReport>({ count: 0, current: 0, author: null, through: 0 });
  waitingRefetch.current = waiting.refetch;
  const suggestionControl = useRef<SuggestionControl | null>(null);
  const insertMediaRef = useRef<(() => void) | null>(null);
  const reviewed = useRef(0);
  useEffect(() => {
    if (!spaceId || !pageId || !canEdit || waiting.through === 0 || suggesting.through !== waiting.through
      || suggesting.count > 0 || reviewed.current >= waiting.through) return;
    reviewed.current = waiting.through;
    void pageApi.reviewSuggestions(spaceId, pageId, token, waiting.through).then(waiting.refetch, (e: Error) => setNotice(e.message));
  }, [canEdit, pageId, setNotice, spaceId, suggesting, token, waiting]);

  const startingWriter = useRef(false);
  const [called, setCalled] = useState<{ pageId: string; harness: string; conversationId: string; blockId: string | null; at: number } | null>(null);
  const activeCalled = called && !liveOnPage.some((a) => a.conversationId === called.conversationId) ? called : null;
  useScopedEffect("visit", "page-called-expiry", (scope) => {
    if (!activeCalled) return;
    scope.timeout(() => setCalled(null), Math.max(0, activeCalled.at + CALLED_SHOWS_MS - Date.now()));
  }, [activeCalled]);

  const staying = useMemo(() => liveOnPage.filter((a) => !presence.some(({ state }) => liveRunOf(state, [a]))), [liveOnPage, presence]);
  const cursorPresence = useCallback<CursorPresence>((raw) => {
    const p = raw as PagePresenceState;
    if (p.user?.kind !== "agent") return p.idle ? "idle" : "active";
    const run = liveRunOf(p, liveOnPage);
    return !run ? null : run.status === "busy" ? "active" : "idle";
  }, [liveOnPage]);
  const presentFace = useCallback((state: PagePresenceState): FaceOf => {
    const u = state.user!;
    if (u.kind === "agent") {
      const run = liveRunOf(state, liveOnPage);
      return { kind: "agent", name: run?.name ?? u.name, harness: run?.harness ?? null, id: run?.instanceId ?? null };
    }
    return u.id ? { kind: "user", id: u.id, name: u.name } : { kind: "external", name: u.name };
  }, [liveOnPage]);
  const present = useMemo(() => presence.filter(({ state }) => cursorPresence(state) !== null), [cursorPresence, presence]);
  const clock = useTicking(paneActive && present.some(({ state }) => state.user?.kind === "agent" && state.activity === "thinking"));

  const atEdge = useMemo(() => [...new Set([
    ...present.flatMap(({ state }) => (state.user?.kind === "agent" && state.user.conversationId ? [state.user.conversationId] : [])),
    ...staying.map((a) => a.conversationId),
  ])].sort().join("\n"), [present, staying]);

  const sections = useMemo(() => {
    const notes = new Map<string, SectionNote>();
    const note = (blockId: string) => {
      const existing = notes.get(blockId) ?? {};
      notes.set(blockId, existing);
      return existing;
    };
    const edge = new Set(atEdge.split("\n"));
    for (const item of conversations) {
      if (item.agents.length === 0 || edge.has(item.conversationId)) continue;
      const working = (note(item.blockId).working ??= []);
      for (const agent of item.agents) {
        working.push({ name: agent.name, busy: agent.status === "busy", face: agent.face, conversation: { id: item.conversationId, name: item.name } });
      }
    }
    for (const [blockId, count] of sectionConversationCounts(conversations)) note(blockId).conversations = count;
    return notes;
  }, [atEdge, conversations]);

  useScopedEffect("visit", "page-document-cache-hydrate", (scope) => {
    if (!spaceId || !pageId || !userId) return;
    void scope.run(async () => {
      await hydrateCachedPageDocument(queryClient, userId, spaceId, pageId, page?.headRevision);
    });
  }, [page?.headRevision, pageId, queryClient, spaceId, userId]);
  const document = useQuery({ ...pageDocumentQuery(userId, spaceId ?? "", pageId ?? "", token), enabled: Boolean(spaceId && pageId && token) });
  const pageOutlineEntries = useMemo(
    () => (mode === "history" ? [] : projectPageOutlineEntries(blocks, document.data?.body)),
    [mode, blocks, document.data?.body],
  );
  const pageSummaryExcerpt = useMemo(
    () => extractPageSummaryExcerpt(document.data?.body),
    [document.data?.body],
  );
  const pageCollaborators = useMemo(
    () => buildPageCollaborators({
      present,
      presentFace,
      awarenessUpdates: (awareness.data?.blocks ?? [])
        .map((block) => block.updated)
        .filter((updated): updated is NonNullable<typeof updated> => updated !== null),
      members,
      currentUser: user ? { id: user.id, name: user.name } : null,
    }),
    [awareness.data?.blocks, members, present, presentFace, user],
  );
  const getPageOutlineScrollContainer = useCallback(() => articleElement.current, []);
  const measurePageOutlineHeadings = useCallback(
    (container: HTMLElement): readonly OutlineHeadingSample[] => {
      const root = docColumn.current;
      if (!root) return [];
      const containerTop = container.getBoundingClientRect().top;
      const selector = drawn
        ? ".ProseMirror h1, .ProseMirror h2, .ProseMirror h3"
        : "[data-testid='page-preview'] h1, [data-testid='page-preview'] h2, [data-testid='page-preview'] h3";
      const headingEls = root.querySelectorAll<HTMLElement>(selector);
      const samples: OutlineHeadingSample[] = [];
      for (const entry of pageOutlineEntries) {
        if (typeof entry.headingIndexInDocument !== "number") continue;
        const target = headingEls[entry.headingIndexInDocument];
        if (!target) continue;
        samples.push({ id: entry.id, topOffsetPx: target.getBoundingClientRect().top - containerTop });
      }
      return samples;
    },
    [drawn, pageOutlineEntries],
  );
  const { activeId: activePageOutlineId, notifyJumpToEntry: notifyPageOutlineJump } =
    useDocumentOutlineScrollSpy({
      entries: pageOutlineEntries,
      getScrollContainer: getPageOutlineScrollContainer,
      measureHeadings: measurePageOutlineHeadings,
      resyncKey: `${pageId ?? ""}:${drawn ? "live" : "preview"}:${pageOutlineEntries.length}`,
    });
  const handleSelectPageOutlineEntry = useCallback((entry: DocumentOutlineEntry) => {
    notifyPageOutlineJump(entry.id);
    const root = docColumn.current;
    if (root && typeof entry.headingIndexInDocument === "number") {
      const selector = drawn
        ? ".ProseMirror h1, .ProseMirror h2, .ProseMirror h3"
        : "[data-testid='page-preview'] h1, [data-testid='page-preview'] h2, [data-testid='page-preview'] h3";
      const target = root.querySelectorAll<HTMLElement>(selector)[entry.headingIndexInDocument];
      if (target) {
        if (articleElement.current) {
          scrollElementIntoContainerTop(target, articleElement.current, { behavior: "smooth" });
        } else {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }
    }
    if (drawn && entry.blockId) {
      followBlock(entry.blockId, "start");
    }
  }, [drawn, notifyPageOutlineJump]);
  const getPageOutlineEntryLink = useCallback((entry: DocumentOutlineEntry): string | null => {
    if (!entry.sectionSlug || typeof window === "undefined") return null;
    const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
    return `${base}${formatChannelDocumentHash({
      kind: "section",
      slug: entry.sectionSlug,
      occurrence: entry.sectionOccurrence ?? 0,
    })}`;
  }, []);
  useEffect(() => {
    if (!pageId || pageOutlineEntries.length === 0 || typeof window === "undefined") return;
    const parsed = parseChannelDocumentHash(window.location.hash);
    if (!parsed || parsed.kind !== "section") return;
    const matched = resolveChannelSectionAddress(pageOutlineEntries, parsed);
    clearBrowserHash();
    if (matched) handleSelectPageOutlineEntry(matched);
  }, [handleSelectPageOutlineEntry, pageId, pageOutlineEntries]);
  const [hasProgram, setHasProgram] = useState(false);
  const programs = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-programs", [spaceId, pageId]),
    enabled: Boolean(spaceId && pageId && hasProgram),
    refetchInterval: () => refetchUnlessHumanPush(30_000),
    queryFn: ({ signal }) => pageApi.programs(spaceId!, pageId!, token, signal).then((r) => r.programs),
  });
  const programsByName = useMemo(() => new Map((programs.data ?? []).map((i) => [i.name, i])), [programs.data]);

  const toggleRulesPage = async () => { if (spaceId && page) { await pageApi.setGovernance(spaceId, token, { governancePageId: page.governance ? null : page.pageId }); await invalidateTree(); } };
  const toggleSuggestOnly = async () => { if (spaceId && page) { await pageApi.update(spaceId, page.pageId, token, { agentSuggestOnly: !page.agentSuggestOnly }); await invalidateTree(); } };
  const publicUrl = spaceId && page ? `/p/${encodeURIComponent(spaceId)}/${encodeURIComponent(page.pageId)}` : null;

  const writeOn = pending && editorReady ? 1 : 0;
  const named = documentTitle(blocks, document.data?.body);
  const renamedInDocument = Boolean(page && named !== null && named !== page.title.trim());
  useEffect(() => { if (renamedInDocument) void invalidateTree(); }, [headRevision, invalidateTree, renamedInDocument]);

  const roomy = !phone && articleWidth >= MARGIN_ROOM_PX;
  const marginOn = roomy && mode === "page";
  const openInMargin = Boolean(activeConversationId) && marginOn;
  const docked = Boolean(activeConversationId) && !phone && !openInMargin;
  useEffect(() => {
    onConversationDockChange?.(Boolean(spaceId && page && docked));
    return () => onConversationDockChange?.(false);
  }, [spaceId, page, docked, onConversationDockChange]);

  const coWriter = activeCalled && activeCalled.pageId === page?.pageId ? activeCalled.harness : liveOnPage[0]?.name;
  const switchWriter = (name: string): string | undefined => {
    const quiet = name.split(":")[0];
    return ["claude", "codex", ...writers.agents.map((a) => a.harness)].find((h) => h !== quiet && writers.agents.some((a) => a.harness === h));
  };

  const coWriteRef = useRef<((
    harness: string,
    blockId: string | null,
    summon?: PageSummon,
    options?: { mentionText?: string; selection?: AgentInvocationSelection },
  ) => Promise<void>) | null>(null);
  const callInstanceRef = useRef<((instance: PageInstance, blockId: string | null, summon: PageSummon) => Promise<void>) | null>(null);
  const { summons, add: addSummon, update: updateSummon } = usePageSummons(spaceId);
  const pageSummons = useMemo<PageSummons>(() => ({
    list: summons.filter((s) => s.pageId === page?.pageId), token,
    conversationName: (id) => referenceActions.current.conversation(id)?.name ?? null,
    instanceStatus: (id, name) => liveOnPage.find((a) => a.conversationId === id && a.name === name)?.status ?? null,
    openConversation: (id) => referenceActions.current.onOpenConversation(id),
  }), [liveOnPage, page?.pageId, summons, token]);

  const referenceCatalog = useMessageReferenceCatalog();
  const instances = useMemo(() => pageInstances(liveOnPage, (id) => conversation(id)?.name ?? null), [conversation, liveOnPage]);
  const completion = useMemo<PageCompletion | undefined>(() => (spaceId ? {
    spaceId, pages: tree.data ?? NO_PAGES, channels: referenceCatalog?.channels ?? [],
    channelActivityMs: referenceCatalog?.channelActivityMs, agents: writers.agents, instances,
    readPage: (id) => queryClient.fetchQuery(pageDocumentQuery(userId, spaceId, id, token)),
    summonAgent: (harness, blockId, at, options) => {
      if (!page) return;
      const summon: PageSummon = { id: crypto.randomUUID(), pageId: page.pageId, harness, at, conversationId: null, messageId: null, failure: null };
      addSummon(summon);
      void coWriteRef.current?.(harness, blockId || null, summon, options);
    },
    summonInstance: (instance, blockId, at) => {
      if (!page) return;
      const summon: PageSummon = { id: crypto.randomUUID(), pageId: page.pageId, harness: instance.name, at,
        conversationId: instance.conversationId, messageId: null, failure: null, instance: true };
      addSummon(summon);
      void callInstanceRef.current?.(instance, blockId || null, summon);
    },
  } : undefined), [addSummon, instances, page, queryClient, referenceCatalog?.channelActivityMs, referenceCatalog?.channels, spaceId, token, tree.data, userId, writers.agents]);

  const history = usePageHistory({
    open: mode === "history" && Boolean(page), spaceId, pageId: page?.pageId ?? null, token,
    headRevision: headRevision ?? page?.headRevision ?? null, since: visit.since,
    onRestored: () => { setMode("page"); void invalidateTree(); },
  });
  useScopedEffect("visit", "page-history-escape", (scope) => {
    if (mode !== "history") return;
    scope.listen(window, "keydown", (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) setMode("page"); });
  }, [mode]);
  const replayTicks = useMemo(() => [...history.news].sort((a, b) => a.revision - b.revision), [history.news]);

  const prevNeedsScrollViewportRef = useRef(false);
  useEffect(() => {
    const needs = needsScrollViewportRef.current;
    if (needs && !prevNeedsScrollViewportRef.current) readViewportNow();
    prevNeedsScrollViewportRef.current = needs;
  });

  const [resolvingLinkIds, setResolvingLinkIds] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    setResolvingLinkIds((prev) => (prev.size === 0 ? prev : new Set()));
  }, [pageId]);
  useEffect(() => {
    setResolvingLinkIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set(prev);
      for (const linkId of prev) {
        const entry = conversations.find((item) => item.linkId === linkId);
        if (!entry || entry.resolved) {
          next.delete(linkId);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [conversations]);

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

  const restricted = page ? effectivelyRestricted(pending ? page.parentPageId ?? "" : page.pageId, pages) : false;
  const pageLink = () => `${appAddressOrigin()}${pagesViewPath(`/app/${encodeURIComponent(spaceId)}/pages`, page?.pageId ?? null, null)}`;
  const blockLink = (blockId: string) => `${pageLink()}#${blockId}`;
  const takerOf = (blockId: string) => commentTaker(liveOnPage, blockId, (id) => Boolean(conversation(id)));

  const startDiscussion = (
    blockId: string,
    anchor?: Parameters<NonNullable<PageSectionActions["discuss"]>>[1],
    said?: { body: string; selections: AgentInvocationSelection[]; existing?: ChannelSnapshot },
  ) => {
    if (!page) return;
    const title = blocks.find((b) => b.id === blockId)?.title;
    const place = title ? `${page.title} › ${title}` : page.title;
    let started: string | null = null;
    const planned = (conversationId: string) => {
      started = conversationId;
      const now = new Date().toISOString();
      setStartedLinks((cur) => [...cur, { linkId: `started:${conversationId}`, conversationId, pageId: page.pageId, blockId,
        source: "manual", createdAt: now, lastSeenAt: now, anchor: anchor ?? null }]);
    };
    const quote = anchor ? discussionQuote(anchor.quote, { label: place, href: blockLink(blockId) }, true) : undefined;
    const first = said && (quote ? quotedMessage(quote, said) : said);
    void onDiscuss({
      spaceId, pageId: page.pageId, blockId,
      name: !anchor ? place : first?.body !== undefined ? automaticConversationName(first.body) : discussionTitle(anchor.quote),
      restricted, planned, ...(anchor ? { anchor } : {}),
      ...(first ? { firstMessage: first.body, open: false, ...(first.selections.length ? { firstSelections: first.selections } : {}) } : quote ? { quote } : {}),
      ...(said?.existing ? { existing: said.existing } : {}),
    })
      .then(() => links.refetch(), (cause: Error) => setNotice(cause.message))
      .finally(() => setStartedLinks((cur) => cur.filter((l) => l.conversationId !== started)));
  };

  const updatePageCommentsCache = (targetPageId: string, updater: (current: PageComment[]) => PageComment[]) => {
    const key = xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-comments", [spaceId, targetPageId]);
    queryClient.setQueryData<PageComment[]>(key, (current) => updater(current ?? []));
  };

  const comment: NonNullable<PageSectionActions["comment"]> = async (blockId, anchor, { body: text }) => {
    if (!page || !spaceId) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    try {
      const targetPageId = pending && session ? await session.make() : page.pageId;
      const { comment: created } = await pageApi.createComment(spaceId, targetPageId, token, {
        blockId,
        anchor: anchor ?? null,
        body: trimmed,
      });
      updatePageCommentsCache(targetPageId, (current) => [
        ...current.filter((item) => item.commentId !== created.commentId),
        created,
      ]);
      void pageCommentsQuery.refetch();
    } catch (cause) {
      setNotice(userErrorMessage(cause, "Couldn't send the message"));
    }
  };

  const replyPageComment = async (commentId: string, body: string) => {
    if (!page || !spaceId) return;
    try {
      const { comment: updated } = await pageApi.replyComment(spaceId, page.pageId, commentId, token, { body });
      updatePageCommentsCache(page.pageId, (current) => current.map((item) => item.commentId === updated.commentId ? updated : item));
    } catch (cause) {
      setNotice(userErrorMessage(cause, "Couldn't send the message"));
      throw cause;
    }
  };

  const promotePageComment = async (target: PageComment) => {
    if (!page || !spaceId || promotingCommentIds.has(target.commentId)) return;
    const decision = pageCommentTransition({
      currentStatus: target.status,
      action: "promote",
      canEdit,
      hasAiTarget: Boolean(takerOf(target.blockId)),
      alreadyPromoted: Boolean(target.promotedConversationId),
    });
    if (!decision.createsChannel) {
      if (target.promotedConversationId) openConversation(target.promotedConversationId);
      return;
    }
    setPromotingCommentIds((prev) => new Set(prev).add(target.commentId));
    try {
      const sectionTitle = target.blockId ? blocks.find((b) => b.id === target.blockId)?.title ?? null : null;
      const firstMessage = formatPromotedPageCommentMessage({
        pageId: page.pageId,
        pageTitle: page.title,
        blockId: target.blockId || null,
        sectionTitle,
        pageHref: target.blockId ? blockLink(target.blockId) : pageLink(),
        quote: target.anchor?.quote ?? null,
        authorLabel: target.authorLabel,
        body: target.body,
        replies: target.replies,
      });
      const conversationId = await onDiscuss({
        spaceId,
        pageId: page.pageId,
        blockId: target.blockId,
        name: automaticConversationName(target.body),
        restricted,
        ...(target.anchor ? { anchor: target.anchor } : {}),
        firstMessage,
        open: true,
      });
      if (typeof conversationId === "string" && conversationId) {
        const { comment: updated } = await pageApi.updateComment(spaceId, page.pageId, target.commentId, token, {
          promotedConversationId: conversationId,
        });
        updatePageCommentsCache(page.pageId, (current) => current.map((item) => item.commentId === updated.commentId ? updated : item));
        void links.refetch();
      }
    } catch (cause) {
      setNotice(userErrorMessage(cause, "That didn't work"));
    } finally {
      setPromotingCommentIds((prev) => {
        if (!prev.has(target.commentId)) return prev;
        const next = new Set(prev);
        next.delete(target.commentId);
        return next;
      });
    }
  };

  const forceResolvePageComment = async (commentId: string) => {
    if (!page || !spaceId) return;
    const existing = pageComments.find((item) => item.commentId === commentId);
    const decision = pageCommentTransition({
      currentStatus: existing?.status ?? "open",
      action: "force_resolve",
      canEdit,
      hasAiTarget: Boolean(existing?.promotedConversationId),
      alreadyPromoted: Boolean(existing?.promotedConversationId),
    });
    if (!decision.allowed) return;
    try {
      await pageApi.updateComment(spaceId, page.pageId, commentId, token, { status: decision.nextStatus });
      updatePageCommentsCache(page.pageId, (current) => current.filter((item) => item.commentId !== commentId));
    } catch (cause) {
      setNotice(userErrorMessage(cause, "That didn't work"));
    }
  };

  const resolvePageComment = async (target: PageComment) => {
    if (!page || !spaceId || resolvingCommentIdsRef.current.has(target.commentId)) return;
    const taker = takerOf(target.blockId);
    const targetConversationId = target.promotedConversationId ?? taker?.conversationId ?? null;
    const decision = pageCommentTransition({
      currentStatus: target.status,
      action: "resolve",
      canEdit,
      hasAiTarget: Boolean(targetConversationId),
      alreadyPromoted: Boolean(target.promotedConversationId),
    });
    if (!decision.allowed) return;
    resolvingCommentIdsRef.current.add(target.commentId);
    setResolvingCommentIds((prev) => new Set(prev).add(target.commentId));
    let transitionedToResolving = false;
    try {
      if (!decision.notifiesAi || !targetConversationId) {
        await forceResolvePageComment(target.commentId);
        return;
      }
      const home = conversation(targetConversationId) ?? await onResolveConversation(targetConversationId);
      if (!home) {
        await forceResolvePageComment(target.commentId);
        return;
      }
      const { comment: resolvingComment } = await pageApi.updateComment(spaceId, page.pageId, target.commentId, token, {
        status: decision.nextStatus,
      });
      transitionedToResolving = true;
      updatePageCommentsCache(page.pageId, (current) =>
        current.map((item) => item.commentId === resolvingComment.commentId ? resolvingComment : item));
      const instances = isLiveChannel(home) ? channelPresenceInstances(home.presence) : [];
      const resolverAgentName = selectPageDiscussionResolver({
        instances,
        listedAgents: taker ? [{ name: taker.name, status: taker.status }] : [],
      });
      const message = formatPageCommentResolveMessage({
        pageId: page.pageId,
        blockId: target.blockId || null,
        quote: target.anchor?.quote ?? null,
        commentId: target.commentId,
        body: target.body,
        replies: target.replies,
        resolverAgentName,
      });
      const sentId = await onSend(home, message);
      if (!sentId) throw new UserFacingProblem("Couldn't send the resolve request to the conversation.");
    } catch (cause) {
      if (transitionedToResolving) {
        await pageApi.updateComment(spaceId, page.pageId, target.commentId, token, { status: "open" })
          .then(({ comment: reopened }) => {
            updatePageCommentsCache(page.pageId, (current) =>
              current.map((item) => item.commentId === reopened.commentId ? reopened : item));
          })
          .catch(() => {});
      }
      setNotice(userErrorMessage(cause, "That didn't work"));
    } finally {
      resolvingCommentIdsRef.current.delete(target.commentId);
      setResolvingCommentIds((prev) => {
        if (!prev.has(target.commentId)) return prev;
        const next = new Set(prev);
        next.delete(target.commentId);
        return next;
      });
    }
  };
  const resolveDiscussion = async (linkId: string) => {
    if (!page || resolvingLinkIds.has(linkId)) return;
    const item = conversations.find((entry) => entry.linkId === linkId);
    if (!item) {
      await pageApi.resolveLink(spaceId, token, linkId, true).then(() => links.refetch(), (e: Error) => setNotice(e.message));
      return;
    }
    setResolvingLinkIds((prev) => new Set(prev).add(linkId));
    try {
      const home = conversation(item.conversationId) ?? await onResolveConversation(item.conversationId);
      if (!home) throw new UserFacingProblem("This conversation is no longer available.");
      const instances = isLiveChannel(home) ? channelPresenceInstances(home.presence) : [];
      const resolverAgentName = selectPageDiscussionResolver({ instances, listedAgents: item.agents });
      const message = formatPageDiscussionResolveMessage({
        pageId: page.pageId,
        blockId: item.blockId || null,
        quote: item.quote,
        linkId,
        resolverAgentName,
      });
      const sentId = await onSend(home, message);
      if (!sentId) throw new UserFacingProblem("Couldn't send the resolve request to the conversation.");
    } catch (cause) {
      setResolvingLinkIds((prev) => {
        if (!prev.has(linkId)) return prev;
        const next = new Set(prev);
        next.delete(linkId);
        return next;
      });
      setNotice(userErrorMessage(cause, "Couldn't send the message"));
    }
  };
  const forceResolveDiscussion = (linkId: string) =>
    pageApi.resolveLink(spaceId, token, linkId, true).then(() => {
      setResolvingLinkIds((prev) => {
        if (!prev.has(linkId)) return prev;
        const next = new Set(prev);
        next.delete(linkId);
        return next;
      });
      return links.refetch();
    }, (e: Error) => setNotice(e.message));

  const coWrite = async (
    harness: string,
    blockId: string | null,
    summon?: PageSummon,
    options?: { mentionText?: string; selection?: AgentInvocationSelection },
  ) => {
    if (!page || startingWriter.current) {
      if (summon) updateSummon(summon.id, { failure: "Another Agent was still being called. Mention it again." });
      return;
    }
    startingWriter.current = true;
    setNotice(null);
    const section = blockId ? blocks.find((b) => b.id === blockId)?.title ?? null : null;
    try {
      if (harness !== "auto") writers.choose(harness);
      const writing = pending && session ? await session.make() : page.pageId;
      if (summon && writing !== summon.pageId) updateSummon(summon.id, { pageId: writing });
      const where = `page:${writing}${blockId ? ` (section #${blockId})` : ""}`;
      const mentionToken = options?.mentionText?.trim() || `@${harness}`;
      const firstMessage = summon ? `${mentionToken} ${pageReferenceToken(writing, blockId)}`
        : `@${harness} You're co-writing ${where} with me live. The page sends you what changed as I write, and you answer there, in the page; nothing to do here until it does.`;
      const firstSelections = summon && options?.selection
        ? [{ ...options.selection, start: 0, end: mentionToken.length, text: mentionToken }]
        : undefined;
      const conversationId = await onDiscuss({
        spaceId, pageId: writing, blockId: blockId ?? "", restricted,
        name: `Co-writing ${section ? `${page.title} › ${section}` : page.title}`, firstMessage, open: false, coWrite: true,
        ...(firstSelections ? { firstSelections } : {}),
        ...(summon ? {
          planned: (id: string) => updateSummon(summon.id, { conversationId: id }),
          sent: (messageId: string | null) => updateSummon(summon.id, messageId ? { messageId } : { failure: "The call was not sent. Its conversation can send it again." }),
        } : {}),
      });
      if (typeof conversationId === "string") setCalled({ pageId: writing, harness, conversationId, blockId, at: Date.now() });
      void links.refetch();
    } catch (cause) {
      const message = userErrorMessage(cause, "Couldn't start the Agent");
      if (summon) updateSummon(summon.id, { failure: message ?? "Couldn't start the Agent" });
      else setNotice(message);
    } finally {
      startingWriter.current = false;
    }
  };
  coWriteRef.current = coWrite;

  const callInstance = async (instance: PageInstance, blockId: string | null, summon: PageSummon) => {
    const home = conversation(instance.conversationId);
    if (!page || !spaceId || !home) {
      updateSummon(summon.id, { failure: "Its conversation is no longer open to you. Mention the Agent again." });
      return;
    }
    try {
      const writing = pending && session ? await session.make() : page.pageId;
      if (writing !== summon.pageId) updateSummon(summon.id, { pageId: writing });
      await pageApi.link(spaceId, token, { conversationId: instance.conversationId, pageId: writing, ...(blockId ? { blockId } : {}) });
      await pageApi.startCoWriting(spaceId, writing, token, instance.conversationId);
      const messageId = await onSend(home, instanceCall(instance, pageReferenceToken(writing, blockId)));
      updateSummon(summon.id, messageId ? { messageId } : { failure: "The call was not sent. Its conversation can send it again." });
      if (messageId) setCalled({ pageId: writing, harness: instance.name, conversationId: instance.conversationId, blockId, at: Date.now() });
      void links.refetch();
    } catch (cause) {
      updateSummon(summon.id, { failure: userErrorMessage(cause, "Couldn't start the Agent") ?? "Couldn't start the Agent" });
    }
  };
  callInstanceRef.current = callInstance;

  const openHistory = () => { visit.looked(); setMode("history"); };
  const sectionActions: PageSectionActions = { discuss: (b, a) => startDiscussion(b, a), comment,
    ...(commentComposer ? { commentComposer } : {}) };
  const headingActions: HeadingActions = {
    canEdit, showConversations: (blockId) => setDialog({ kind: "conversations", blockId }), phone,
    ...(writers.favourite ? { write: { label: `Co-write with ${writers.favourite}`, run: (blockId: string) => void coWrite(writers.favourite!, blockId) } } : {}),
  };

  const whereDetail = (activity: string, blockId: string, cid: string | null | undefined) =>
    [activity, blocks.find((b) => b.id === blockId)?.title, cid && conversationName(cid) ? `in ${conversationName(cid)}` : null].filter(Boolean).join(" · ");
  const sectionAnchor = (blockId: string) => (blockId ? `block:${blockId}` : "page");
  const coWriterDoing = (s: { activity?: string; since?: unknown; stalled?: unknown }) =>
    s.stalled === true ? onboardingCopy.coWrite.quiet
      : s.activity === "thinking" && typeof s.since === "number" ? onboardingCopy.coWrite.thinkingFor(Math.max(0, Math.round((clock - s.since) / 1000)))
      : CO_WRITER_DOING[s.activity ?? ""]!;

  const people: PresentPerson[] = [
    ...present.map(({ clientId, state }) => {
      const u = state.user!;
      const isAgent = u.kind === "agent";
      const hasDoing = isAgent && (CO_WRITER_DOING[state.activity ?? ""] || state.stalled === true);
      return {
        key: `client:${clientId}`, name: u.name, color: u.color, agent: isAgent, blockId: state.block ?? "",
        face: presentFace(state), idle: cursorPresence(state) === "idle",
        anchor: anchorTops.has(`client:${clientId}`) ? `client:${clientId}` : sectionAnchor(state.block ?? ""),
        editing: state.activity === "editing" || state.activity === "writing" || state.activity === "thinking",
        conversationId: u.conversationId ?? null,
        ...(isAgent && state.activity === "writing" && u.conversationId && conversationName(u.conversationId) ? { from: conversationName(u.conversationId)! } : {}),
        ...(hasDoing ? { doing: coWriterDoing(state) } : {}),
        ...(isAgent && state.activity === "thinking" ? { thinking: true, ...(typeof state.since === "number" ? { brief: briefDuration(clock - state.since) } : {}) } : {}),
        ...(isAgent && state.stalled === true ? { stalled: true } : {}),
        undoable: isAgent && state.undo === true,
        detail: [whereDetail(hasDoing ? coWriterDoing(state) : CO_WRITER_DOING[state.activity ?? ""] ?? state.activity ?? "viewing", state.block ?? "", u.conversationId), state.say].filter(Boolean).join(" — "),
      };
    }),
    ...staying.map((a): PresentPerson => ({
      key: `agent:${a.instanceId}:${a.conversationId}`, name: a.name, color: pageAuthorColor({ kind: "agent", id: a.instanceId }),
      agent: true, face: { kind: "agent", name: a.name, harness: a.harness ?? null, id: a.instanceId },
      blockId: a.blockId, idle: a.status !== "busy", anchor: sectionAnchor(a.blockId), editing: a.status === "busy",
      conversationId: a.conversationId,
      detail: whereDetail(a.status === "busy" ? `${a.activity}, working` : a.activity, a.blockId, a.conversationId),
    })),
  ];

  const marginCards = withOpenConversation(conversations, openInMargin ? activeConversationId : null,
    activeConversationId ? conversation(activeConversationId)?.name ?? null : null);
  const openConversation = (conversationId: string, at?: PageRevisionMoment) => {
    if (conversationId.startsWith("comment:")) {
      setFocused(conversationId);
      const commentId = conversationId.slice("comment:".length);
      if (typeof window !== "undefined") {
        const card = window.document.querySelector<HTMLElement>(`[data-comment-id="${CSS.escape(commentId)}"]`);
        card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
      return;
    }
    setDialog(null);
    onOpenConversation(conversationId, at ? { messageId: at.messageId, sequence: at.sequence } : undefined);
  };
  const blame: PageBlameSource | undefined = spaceId && pageId && !pending && headRevision !== null ? {
    read: () => queryClient.fetchQuery({
      queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-blame", [spaceId, pageId, blameRevision.current]),
      queryFn: ({ signal }) => pageApi.blame(spaceId, pageId, token, signal),
      staleTime: Infinity,
    }),
    head: headRevision,
  } : undefined;
  const writingNow = (author: PageAuthor) => present.some(({ state }) => {
    const u = state.user!;
    return author.kind === "user" ? u.kind !== "agent" && u.id === author.id && state.activity === "editing"
      : u.kind === "agent" && (state.activity === "writing" || state.activity === "thinking") && (liveRunOf(state, liveOnPage)?.name ?? u.name) === author.label;
  });

  const article = articleElement.current;
  const articleRect = article ? article.getBoundingClientRect() : null;
  const columnRect = docColumn.current ? docColumn.current.getBoundingClientRect() : null;
  const baseColumnTop = article && articleRect && columnRect ? columnRect.top - articleRect.top + article.scrollTop : null;
  const scrollToContent = (top: number) => articleElement.current?.scrollTo({ top: Math.max(0, top - articleElement.current.clientHeight / 3), behavior: "smooth" });
  const jumpTo = (person: PresentPerson) => {
    const top = anchorTops.get(person.anchor);
    if (baseColumnTop === null || top === undefined || !articleElement.current) return followBlock(person.blockId);
    scrollToContent(baseColumnTop + top);
  };

  const suggestedBy = suggesting.count > 0 && suggesting.author ? suggesting.author : null;
  needsScrollViewportRef.current = Boolean(suggestedBy || people.length > 0 || (marginOn && (marginCards.length > 0 || pageComments.length > 0)));
  const { suggestionMark, edgePens, marginWriters, editors, marginView, marginEnd, edgeOffscreen, scrollMarks } = projectPageViewport({
    active: mode === "page", drawn, marginOn, openInMargin,
    bottomRoom: phone ? PEN_BOTTOM_ROOM : DESKTOP_PEN_BOTTOM_ROOM,
    suggestedBy, people, marginCards, anchorTops, previewTops, viewport,
    columnTop: baseColumnTop,
    paddingTop: article ? parseFloat(getComputedStyle(article).paddingTop) || 0 : 0,
    scrollHeight: article?.scrollHeight || 1,
    conversationName,
  });

  const penRoom = !phone && articleRect && columnRect ? articleRect.right - columnRect.right : 0;
  const caller = phone && mode === "page" && drawn && canEdit && !people.some((p) => p.agent && !p.idle)
    ? (() => {
      const harness = activeCalled && activeCalled.pageId === pageId ? activeCalled.harness : writers.agents[0]?.harness;
      return harness ? { agent: { name: harness, face: { kind: "agent" as const, name: harness, harness } }, starting: Boolean(activeCalled && activeCalled.pageId === pageId) } : null;
    })() : null;

  const tapped = dialog && typeof dialog === "object" && dialog.kind === "agent" ? people.find((p) => p.key === dialog.key) ?? null : null;
  const agentControls = (person: PresentPerson) => {
    const cid = person.conversationId;
    const instead = person.stalled ? switchWriter(person.name) : undefined;
    return {
      stop: page && cid && canEdit ? () => {
        setDialog(null);
        void pageApi.endCoWriting(spaceId, page.pageId, token, cid).catch((e: unknown) => setNotice(userErrorMessage(e, "Couldn't stop the Agent")));
      } : null,
      undo: page && cid && person.undoable && canEdit ? () => {
        setDialog(null);
        void pageApi.undoCoWriting(spaceId, page.pageId, token, cid)
          .then(({ outcome }) => { if (outcome === "changed") setNotice("Someone changed it since, so it stays"); })
          .catch((e: unknown) => setNotice(userErrorMessage(e, "Couldn't undo the Agent's change")));
      } : null,
      switchTo: page && instead ? {
        label: onboardingCopy.coWrite.switchTo(instead),
        run: () => {
          setDialog(null);
          if (cid && canEdit) void pageApi.endCoWriting(spaceId, page.pageId, token, cid).catch(() => {});
          void coWrite(instead, null);
        },
      } : null,
    };
  };
  const tappedControls = tapped ? agentControls(tapped) : null;
  const listSection = dialog && typeof dialog === "object" && dialog.kind === "conversations" ? dialog : null;
  const hasChildren = pages.some((i) => i.parentPageId === pageId);
  const removePage = async () => {
    if (!page) return;
    await pageApi.remove(spaceId, page.pageId, token);
    queryClient.setQueryData<PageSummary[]>(xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-tree", [spaceId]),
      (cur) => cur?.filter((i) => i.pageId !== page.pageId));
    setDialog(null);
    onPageDeleted();
    await invalidateTree();
  };

  const historyBar = <PageHistoryBar history={history} canEdit={canEdit} onClose={() => setMode("page")} replayControls={!phone} />;
  const historyRail = <PageHistoryRail history={history} fold={!roomy} conversationName={conversationName} onOpenConversation={openConversation} />;
  const canDockPageDetails = !phone && mode === "page" && !docked && !marginOn && isDesktopDetailsViewport;
  const showPageDetailsOverlay = Boolean(page) && mode === "page" && !docked && !marginOn && !canDockPageDetails && overlayDetailsOpen;
  const showPageDetailsDrawer = Boolean(page) && ((canDockPageDetails && desktopDetailsOpen) || showPageDetailsOverlay);
  const pageDetailsExpanded = canDockPageDetails ? desktopDetailsOpen : overlayDetailsOpen;
  const currentPageTitle = page ? (pageTitleLine(document.data?.body ?? "")?.title || page.title || "Page") : undefined;

  const controls = (
    <>
      {!phone && !pending && page && (
        <CodexVoiceControl
          spaceId={spaceId}
          containerKind="page"
          containerId={page.pageId}
          containerTitle={pageTitleLine(document.data?.body ?? "")?.title || page.title || "Page"}
        />
      )}
      {mode === "page" && canEdit && drawn && (
        <Button variant="ghost" size="sm" data-testid="page-insert-media" aria-label="Insert photo or video"
          title="Insert photo or video" onClick={() => insertMediaRef.current?.()}>
          <ImagePlus />{!phone && " Media"}
        </Button>
      )}
      {mode === "page" && drawn && changeList.length > 0 && (
        <Button variant="ghost" size="sm" aria-pressed={changesOpen} title="Changes since you opened this page" onClick={() => setChangesOpen((o) => !o)}>
          <Undo2 /> Changes
        </Button>
      )}
      {!pending && (
        <>
          <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "conversations", blockId: null })}
            aria-label={`All conversations, ${conversations.length}`} title="All conversations about this page">
            <MessageSquare /> {conversations.length}
            {conversations.some((i) => i.unread > 0) && <span aria-label="Unread conversations" className="size-1.5 rounded-full bg-destructive" />}
          </Button>
          <Button variant="ghost" size="sm" title={lastEdit ?? "Version history"}
            aria-label={`Version history${visit.fresh ? ", changed since your last visit" : ""}`} onClick={openHistory}>
            <History /> History
            {visit.fresh && <span className="page-new-dot size-[6px] flex-none rounded-full bg-[var(--m-ink-attention,var(--accent))]" data-testid="page-history-new" />}
          </Button>
          {visit.fresh && (
            <Button variant="secondary" size="sm" data-testid="page-replay" onClick={() => { openHistory(); history.setReplay({ step: 0, pos: 0, clock: "" }); }}>
              <Play /> Replay while you were away
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-expanded={dialog === "share"} onClick={(e) => {
            setShareAnchor(e.currentTarget);
            setDialog((o) => (o === "share" ? null : "share"));
          }}>
            <Share /> Share
          </Button>
          {canEdit && (
            <Button variant="ghost" size="sm" title="Delete page" aria-label="Delete page" onClick={() => setDialog("delete")}><Trash2 /></Button>
          )}
          {mode === "page" && !docked && !marginOn && (
            <Button
              variant="ghost"
              size="sm"
              aria-label="Page details"
              title="Page details"
              aria-expanded={pageDetailsExpanded}
              onClick={() => {
                if (canDockPageDetails) setDesktopDetailsOpen((open) => !open);
                else setOverlayDetailsOpen((open) => !open);
              }}
            >
              <PanelRight />
            </Button>
          )}
        </>
      )}
    </>
  );

  const backTo = cameFrom?.pageId === pageId && onReturnToMessage ? cameFrom.from : null;
  const back = backTo ? (
    <button
      type="button"
      className="app-page-back mr-auto inline-flex h-[28px] max-w-[18rem] items-center gap-[4px] rounded-full bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] pl-[7px] pr-[12px] text-[13px] font-semibold hover:bg-[color-mix(in_oklab,var(--foreground)_9%,transparent)] [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_svg]:size-[16px] [&_svg]:flex-none"
      data-testid="page-back-to-message"
      onClick={() => onReturnToMessage!(backTo)}
    >
      <ChevronLeft aria-hidden="true" />
      <span>{conversationName(backTo.channelId) ?? "Back to the conversation"}</span>
    </button>
  ) : <span className="mr-auto" />;
  const column = roomy ? PAGE_COLUMN_ROOMY_CLASS_NAME : PAGE_COLUMN_CLASS_NAME;

  return (
    <div className={cn("relative flex min-h-0 min-w-0 flex-1 overflow-hidden", marginOn && "pages-margin-on")} data-testid="pages-view">
      <PageFind scope={articleElement} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!phone && (
          <div className="app-page-band shrink-0 px-6 lg:px-12">
            <header className={cn(column, "app-band-header flex flex-wrap items-center gap-1.5")} data-testid="page-controls">
              {mode === "history" ? historyBar : (
                <>
                  {back}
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
            viewport={{ start: viewport.top / (article?.scrollHeight || 1), size: viewport.height / (article?.scrollHeight || 1) }} />
          {(["above", "below"] as const).map((side) => edgeOffscreen[side].length > 0 && (
            <div key={side} className={cn("pointer-events-none absolute right-6 z-20 w-[min(18rem,calc(100%-3rem))] lg:right-12", side === "above" ? "top-2" : "bottom-3")}>
              <PageOffscreenCard side={side} entries={edgeOffscreen[side]} onJump={scrollToContent} />
            </div>
          ))}
          <article ref={measureArticle} className={phone ? "app-mobile-page-article min-h-0 min-w-0 flex-1 overflow-y-auto px-6"
            : "app-page-article min-h-0 min-w-0 flex-1 overflow-y-auto px-6 pt-4 pb-6 lg:px-12"}>
            <div className={column}>
              {phone && (
                <div className="-mr-2 flex flex-wrap items-center justify-end gap-1 pb-3" data-testid="page-controls">
                  {mode === "history" ? historyBar : <>{backTo && back}{controls}</>}
                </div>
              )}
              {notice && <p className={noticeClass("attention", "mb-3 rounded-md px-3 py-2 text-sm")}>{notice}</p>}
              {migration.data?.state === "proposed" && (
                <p className={noticeClass("secondary", "mb-3 flex items-center gap-2 rounded-md px-3 py-2 text-sm")} data-testid="page-migration-notice">
                  <span className="min-w-0 flex-1">A draft moves this Space&apos;s conversations to pages.</span>
                  <Button size="xs" variant="outline" onClick={() => setReviewing(spaceId)}>Review</Button>
                </p>
              )}
              {mode === "history" && page ? (
                <div className={cn("flex gap-6", phone && history.news.length > 0 && "pb-28")}>
                  <div className="page-byline-room relative min-w-0 flex-1 [&_.page-document>h1:first-of-type]:mb-[46px]">
                    {!roomy && !history.replay && historyRail}
                    {history.replay && history.revisions.find((r) => r.revision === history.since) ? (
                      <PageReplayStage spaceId={spaceId} pageId={page.pageId} token={token}
                        since={history.revisions.find((r) => r.revision === history.since)!}
                        ticks={replayTicks} paused={Boolean(history.replay.paused)} speed={history.speed}
                        references={references} mediaUrl={mediaUrl}
                        onProgress={(pos) => history.setReplay((now) => now && { ...now, ...pos })}
                        onDone={() => { history.setReplay(null); history.choose("since"); }} />
                    ) : <PageHistoryDocument history={history} references={references} mediaUrl={mediaUrl} />}
                  </div>
                  {roomy && history.replay && <aside className="w-80 shrink-0"><div className="sticky top-4 pt-12"><PageRewindColumn history={history} /></div></aside>}
                  {!roomy && history.replay && <PageRewindColumn history={history} compact />}
                  {phone && <PageRewindDock history={history} />}
                  {roomy && !history.replay && <aside className="w-80 shrink-0"><div className="sticky top-4 max-h-[calc(100dvh-8rem)] overflow-y-auto">{historyRail}</div></aside>}
                </div>
              ) : (
                <div className="flex gap-6">
                  <div ref={docColumn} className="page-byline-room relative min-w-0 flex-1 [&_.page-document>h1:first-of-type]:mb-[46px]">
                    <PagePens pens={edgePens} room={penRoom} onJump={jumpTo} onOpen={(p) => setDialog({ kind: "agent", key: p.key })} />
                    {suggestionMark && suggestedBy && (
                      <PageChangeMark top={suggestionMark.top} away={suggestionMark.away} testId="page-suggestions"
                        label={`${suggestedBy} suggests this change, ${suggesting.current + 1} of ${suggesting.count}`}>
                        {suggestionMark.away && waiting.face && (
                          <button type="button" className="page-change-face grid size-8 place-items-center rounded-full" aria-label={`${suggestedBy}, show its change`}
                            title={`${suggestedBy} suggests · ${suggesting.current + 1} of ${suggesting.count}`}
                            onClick={() => suggestionControl.current?.step(0)}>
                            <Face of={waiting.face} size="sm" shape="circle" glass={false} className="pointer-events-none rounded-full" />
                          </button>
                        )}
                        <button type="button" onClick={() => suggestionControl.current?.take()} aria-label="Take this change"
                          title={phone ? "Accept" : "Accept (Tab)"} className="page-change-button is-primary grid size-8 place-items-center rounded-full [-webkit-tap-highlight-color:transparent] active:bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)]"><Check className="size-4" /></button>
                        <button type="button" onClick={() => suggestionControl.current?.leave()} aria-label="Leave this change"
                          title={phone ? "Skip" : "Skip (Esc)"} className="page-change-button grid size-8 place-items-center rounded-full text-muted-foreground [-webkit-tap-highlight-color:transparent] active:bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)]"><X className="size-4" /></button>
                      </PageChangeMark>
                    )}
                    {!drawn && document.data && (
                      <div className="min-h-[50vh]">
                        <PageDocumentStatic body={document.data.body} testId="page-preview" references={references} mediaUrl={mediaUrl} onAnchorOffsets={setPreviewTops} />
                      </div>
                    )}
                    {!pending && !drawn && !document.data && !document.isError && (tree.isLoading || document.isLoading || Boolean(page)) && (
                      <PageDocumentSkeleton label="Loading page" />
                    )}
                    <div className={drawn ? undefined : "hidden"}>
                      {session && (
                        <PageEditor key={session.doc.guid} session={session} canEdit={canEdit} writeOn={writeOn}
                          {...(coWriter ? { placeholder: onboardingCopy.coWrite.firstLine(coWriter) } : {})}
                          onReady={() => setSessionState((s) => stepPageSession(s, { type: "editor-ready" }))}
                          commentInMargin={marginOn} onCommentBox={setCommentBox}
                          suggestions={drawn ? waiting.suggestions : null} onSuggestions={setSuggesting}
                          suggestionControl={suggestionControl} actions={sectionActions} headingActions={headingActions} sections={sections}
                          onBlocks={(next) => startTransition(() => setEditorBlocks({ session, blocks: next }))}
                          follow={follow} onOpenConversation={openConversation} discussions={discussions}
                          programs={programsByName} onProgramsPresent={setHasProgram} onAnswerOpenCard={answerProgramOpenCard} references={references} completion={completion}
                          summons={pageSummons} focusedConversationId={activeConversationId ?? focused} readCard={readCard}
                          onFocusConversation={setFocused} onAnchorOffsets={setAnchorTops} cursorPresence={cursorPresence}
                          cursorFace={(state) => {
                            const p = state as PagePresenceState;
                            return p.user ? presentFace(p) : null;
                          }}
                          readGitHubFile={readGitHubFile} mediaUrl={mediaUrl} uploadMedia={uploadMedia} insertMediaRef={insertMediaRef} onChanges={setSessionChanges}
                          blame={blame} writing={writingNow} />
                      )}
                      {pending && drawn && (
                        <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" data-testid="new-page-starters">
                          {writers.agents.slice(0, 4).map((agent) => (
                            <button
                              key={agent.harness}
                              type="button"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => void coWrite(agent.harness, null)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
                            >
                              <Face
                                of={{ kind: "agent", name: agent.harness, harness: agent.harness }}
                                size="xs"
                                shape="circle"
                                glass={false}
                                className="size-4! pointer-events-none rounded-full"
                              />
                              <span>Co-write with @{agent.harness}</span>
                            </button>
                          ))}
                          <span className="ml-auto text-[11px] text-muted-foreground/70">
                            Type to create · @ to summon · / to insert media
                          </span>
                        </div>
                      )}
                      {!marginOn && drawn && pageComments.length > 0 && (
                        <section data-testid="page-inline-comments-list" aria-label="Page comments" className="mt-6 space-y-2 border-t border-border/50 pt-4">
                          <h2 className="text-xs font-semibold tracking-wide text-muted-foreground">页面原位评论 ({pageComments.length})</h2>
                          <div className="space-y-2">
                            {pageComments.map((item) => {
                              const itemKey = `comment:${item.commentId}`;
                              return (
                                <PageCommentCard
                                  key={item.commentId}
                                  comment={item}
                                  focused={focused === itemKey}
                                  canResolve={canEdit}
                                  resolving={resolvingCommentIds.has(item.commentId)}
                                  promoting={promotingCommentIds.has(item.commentId)}
                                  hasAiResolver={liveOnPage.length > 0}
                                  onFocus={(isFocused) => setFocused(isFocused ? itemKey : null)}
                                  onReply={replyPageComment}
                                  onResolve={resolvePageComment}
                                  onForceResolve={forceResolvePageComment}
                                  onPromote={promotePageComment}
                                  onOpenPromoted={openConversation}
                                />
                              );
                            })}
                          </div>
                        </section>
                      )}
                    </div>
                  </div>
                  {marginOn && (
                    <aside className="w-80 shrink-0">
                      {changesOpen && sessionChanges ? (
                        <div className="sticky top-4">
                          <PageSessionChangesList list={changeList} changes={sessionChanges} onClose={() => setChangesOpen(false)} />
                        </div>
                      ) : (drawn || openInMargin || pageComments.length > 0 || (document.data && links.data)) && (
                        <PageMargin conversations={marginCards} comments={pageComments} tops={drawn ? anchorTops : previewTops} focusedId={focused} canResolve={canEdit}
                          writers={marginWriters} editors={editors} view={marginView} end={marginEnd}
                          onJump={(top) => { if (baseColumnTop !== null) scrollToContent(baseColumnTop + top); }}
                          onWriter={(w) => setDialog({ kind: "agent", key: w.key })}
                          writerActions={(person) => {
                            const c = agentControls(person);
                            return (
                              <>
                                {c.switchTo && <button type="button" onClick={c.switchTo.run} className={actionClass({ variant: "primary", size: "sm" })}>{c.switchTo.label}</button>}
                                {c.undo && <button type="button" onClick={c.undo} className={actionClass({ variant: "secondary", size: "sm" })}>Undo</button>}
                                {c.stop && <button type="button" onClick={c.stop} className={actionClass({ variant: "secondary", size: "sm" })}>Stop</button>}
                              </>
                            );
                          }}
                          openId={openInMargin ? activeConversationId : null} draft={drawn ? commentBox : null}
                          {...(renderConversation ? { renderOpen: () => renderConversation("margin") } : {})}
                          {...(onCloseConversation ? { onClose: onCloseConversation } : {})}
                          {...(onExpandConversation ? { onExpand: onExpandConversation } : {})}
                          onOpen={openConversation} onResolve={(linkId) => void resolveDiscussion(linkId)}
                          resolvingLinkIds={resolvingLinkIds}
                          resolvingCommentIds={resolvingCommentIds}
                          promotingCommentIds={promotingCommentIds}
                          hasAiResolver={liveOnPage.length > 0}
                          onReplyComment={replyPageComment}
                          onResolveComment={resolvePageComment}
                          onForceResolveComment={forceResolvePageComment}
                          onPromoteComment={promotePageComment}
                          onForceResolve={(linkId) => void forceResolveDiscussion(linkId)}
                          onFocus={setFocused} />
                      )}
                    </aside>
                  )}
                </div>
              )}
            </div>
          </article>
        </div>
      </div>
      {showPageDetailsDrawer && page && (
        <PageDetailsDrawer
          pageTitle={currentPageTitle}
          headRevision={page.headRevision}
          summaryExcerpt={pageSummaryExcerpt}
          lastEdit={lastEdit}
          conversationCount={conversations.length}
          outlineEntries={pageOutlineEntries}
          activeOutlineId={activePageOutlineId}
          onSelectOutlineEntry={handleSelectPageOutlineEntry}
          getOutlineEntryLink={getPageOutlineEntryLink}
          collaborators={pageCollaborators}
          onOpenConversations={() => setDialog({ kind: "conversations", blockId: null })}
          overlayOpen={showPageDetailsOverlay}
          onCloseOverlay={() => setOverlayDetailsOpen(false)}
        />
      )}
      {phone && mode === "page" && drawn && (
        <PagePhoneDock caller={caller?.agent ?? null} starting={caller?.starting ?? false} onCall={() => setDialog({ kind: "write" })} />
      )}
      {docked && renderConversation?.("dock")}
      {sessionChanges && mode === "page" && (
        <>
          <PageUndoNotice notice={undoNotice} changes={sessionChanges} onShowChanges={() => setChangesOpen(true)} />
          <PageDialog open={changesOpen && !marginOn} onClose={() => setChangesOpen(false)} id="page-session-changes-title" title="Changes since you opened">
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
              onOpenConversation={tapped?.conversationId ? () => { setDialog(null); openConversation(tapped.conversationId!); } : null}
              onStop={tappedControls?.stop ?? null} onUndo={tappedControls?.undo ?? null} />
          )}
          <DeletePageDialog open={dialog === "delete"} title={page.title} hasChildren={hasChildren} onClose={() => setDialog(null)} onDelete={removePage} />
          <ShareDialog open={dialog === "share"} anchor={shareAnchor} onClose={closeShare} canPublish={canMigrate}
            canEdit={canEdit} suggestOnly={page.agentSuggestOnly} rulesPage={page.governance}
            onToggleSuggestOnly={toggleSuggestOnly} onToggleRulesPage={toggleRulesPage}
            readers={spaceId && publicUrl && (
              <ShareReaders userId={userId ?? "anonymous"} spaceId={spaceId} pageId={page.pageId} token={token}
                admin={canMigrate} restricted={restricted} members={members} pageLink={pageLink()}
                publicLink={`${appAddressOrigin()}${publicUrl}`} published={Boolean(page.publishedAt)}
                onChanged={invalidateTree} />
            )} />
          <PageDialog open={listSection !== null} onClose={() => setDialog(null)} id="page-conversations-title" title="Conversations about this page" wide>
            <ConversationList conversations={conversations} blocks={blocks} onOpen={openConversation}
              focusBlockId={listSection?.blockId ?? null}
              {...(canEdit ? {
                onResolve: (linkId: string) => void resolveDiscussion(linkId),
                resolvingLinkIds,
                onForceResolve: (linkId: string) => void forceResolveDiscussion(linkId),
              } : {})} />
          </PageDialog>
        </>
      )}
    </div>
  );
}

type PagesViewProps = Parameters<typeof PagesView>[0];
type PagesOverviewActions = Pick<PageOverviewProps, "channels" | "onMarkDone" | "onOpenSection"> & { onLand: () => void };

export function PagesSurface({ overview, ...page }: PagesViewProps & { overview: PagesOverviewActions }) {
  const tree = usePageTree(page.spaceId, page.token);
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
  return <PagesView {...page} selectedPageId={page.selectedPageId === OVERVIEW_PAGE_ID ? null : page.selectedPageId} />;
}

function PagesOverview({ spaceId, pages, overview, page }: {
  spaceId: string; pages: readonly PageSummary[]; overview: PagesOverviewActions; page: PagesViewProps;
}) {
  const emptyAgents = useMemo<ReadonlyMap<string, readonly PageTreeAgent[]>>(() => new Map(), []);
  const agents = usePageAgents(spaceId, page.token).data?.agents ?? emptyAgents;
  const writers = usePageWriters(spaceId, page.token, true);
  const harnesses = useMemo(() => writers.agents.map((a) => a.harness), [writers.agents]);
  const openId = page.activeConversationId ?? null;
  const docked = Boolean(openId) && page.layout !== "phone";
  const { onConversationDockChange, onCloseConversation } = page;
  useEffect(() => {
    onConversationDockChange?.(docked);
    return () => onConversationDockChange?.(false);
  }, [docked, onConversationDockChange]);
  useScopedEffect("visit", "pages-overview-escape", (scope) => {
    if (!docked || !onCloseConversation) return;
    scope.listen(window, "keydown", (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable], [role='dialog'], [role='menu']")) return;
      onCloseConversation();
    });
  }, [docked, onCloseConversation]);
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <PageOverviewView key={spaceId} spaceId={spaceId} token={page.token} layout={page.layout ?? "desktop"} pages={pages}
        agentsOnPages={agents} harnesses={harnesses} restricted={(id) => effectivelyRestricted(id, pages)}
        onSend={page.onSend} conversation={page.conversation} onResolveConversation={page.onResolveConversation}
        onDiscuss={page.onDiscuss} onOpenConversation={page.onOpenConversation} openConversationId={openId} {...overview} />
      {docked && page.renderConversation?.("dock")}
    </div>
  );
}
