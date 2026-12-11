"use client";

import {
  automaticConversationName, channelPresenceInstances, faceOfSender, formatChannelDocumentHash, isLiveAgentStatus, isLiveChannel,
  pageAuthorColor, pageAuthorLabel, pageCommentTransition, pageReferenceToken, pageTitleLine, parseChannelDocumentHash,
  resolveChannelSectionAddress, sanitizePageTitle, WEB_PROXY_ROUTES,
  type AgentInvocationSelection, type ChannelSnapshot, type FaceOf, type LiveChannel,
  type PageConversation, type PageLink, type SpaceMember,
} from "@xmatrix/protocol";
import type { PageDocBlock } from "@xmatrix/protocol/page-document";
import { startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { noticeClass } from "@/components/ui/status-tone";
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
import { DESKTOP_DETAILS_DRAWER_CLASS_NAME, PAGE_COLUMN_CLASS_NAME } from "@/components/dashboard/row-frames";
import {
  projectPageOutlineEntries,
  type DocumentOutlineEntry,
  type OutlineHeadingSample,
} from "@/components/dashboard/document-heading-outline-model";
import { useDocumentOutlineScrollSpy } from "@/components/dashboard/use-document-outline-scrollspy";
import {
  readStoredDesktopChannelDetailsOpen,
  scrollElementIntoContainerTop,
  writeStoredDesktopChannelDetailsOpen,
} from "@/components/dashboard/workspace-shell-helpers";
import { PageDetailsDrawer } from "./page-details-drawer";
import { InvocationInspectorProvider } from "@/components/dashboard/invocation-inspector-context";
import { PageHeader } from "./page-header";
import {
  AGENT_LIVE_AWARENESS_FRESH_MS,
  agentAwarenessFreshTimestamp,
  buildPageCollaborators,
  extractPageSummaryExcerpt,
  resolvePageCursorPresence,
  type PageCollaboratorRow,
} from "./page-details-model";
import { ChannelDetailsSkeleton, PageDocumentSkeleton } from "@/components/dashboard/view-skeletons";
import { CursorInstancePopover, type CursorInstanceDetails } from "@/components/dashboard/cursor-instance-popover";
import type { AgentTraceTarget } from "@/components/dashboard/workspace-shell-message-model";
import { Face } from "@/components/dashboard/face";
import { useMessageReferenceCatalog } from "@/components/dashboard/message-reference-catalog";
import { useRealtimeChannelsSelection } from "@/components/dashboard/realtime-channels";
import { clearBrowserHash, pagesViewPath } from "@/components/dashboard/workspace-shell-navigation";
import type {
  CursorPresence, Discussion, PageCompletion, PageSectionActions, SuggestionControl,
} from "./page-editor";
import type { PageInlineCommentHandlers } from "./page-inline-comments";
import {
  ConversationList, DeletePageDialog, PageChangeMark, PageDialog, ShareDialog,
} from "./page-chrome";
import { ShareReaders } from "./page-share-readers";
import type { PageSessionChanges } from "./page-session-changes";
import { PageSessionChangesList, PageUndoNotice, useSessionChanges } from "./page-session-changes-panel";
import { PageHistoryBar, PageHistoryDocument, PageHistoryRail, PageRewindColumn, PageRewindDock, usePageHistory } from "./page-history";
import { PageRecentChangesBar, PageRecentChangesRail, usePageRecentChangesFeed } from "./page-recent-changes";
import { stepRecentChangeIndex, type RecentChangeStop } from "./page-recent-changes-model";
import { PageReplayStage } from "./page-replay";
import { usePageVisit } from "./page-visit";
import type { SuggestionsReport } from "./page-suggestions";
import { usePageSuggestions } from "./use-page-suggestions";
import { useOnboardingCopy } from "@/lib/onboarding-locale";
import { usePageWriters } from "./page-writers";
import {
  marginConversations, type LiveConversation,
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
import { appAddressOrigin, siteAddressOrigin } from "@/lib/app-address";
import {
  initialPageSession, isPageSessionDrawn, projectPageViewport, stepPageSession, type PageSessionView,
} from "./page-session-state";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { DocumentSurface } from "@/components/document/document-surface";
import { LazyDocumentEditor } from "@/components/document/lazy-document-editor";
import {
  hydrateCachedPageDocument, pageDocumentQuery, pageLinksQuery, preloadPageChunks, usePageAgents, usePageTree,
} from "./page-tree-panel";
import { PageDocumentStatic } from "./page-document-static";
import type { PageFocusTarget } from "./page-focus-target";

export interface QueuedPageSectionTarget {
  readonly pageId: string;
  readonly blockId: string;
  readonly opening?: PageEditOpening;
  readonly seq?: number;
}

const PAGE_REVISION_QUERIES = ["page-links", "page-programs", "page-awareness", "page-recent-changes"];
const REVISION_REFRESH_MS = 1_000;
const CONNECTING_SAID_AFTER_MS = 2_000;
const SUGGESTION_BOTTOM_ROOM_PHONE = 110;
const SUGGESTION_BOTTOM_ROOM_DESKTOP = 44;
const CALLED_SHOWS_MS = 3 * 60_000;
const NO_MEMBERS: readonly SpaceMember[] = [];
const NO_PAGES: PageSummary[] = [];

type PageDialogState =
  | "share"
  | "delete"
  | { kind: "conversations"; blockId: string | null };

const documentTitle = (blocks: PageDocBlock[], markdown: string | undefined): string | null =>
  sanitizePageTitle(
    blocks.length > 0 ? blocks.find((b) => b.depth === 1)?.title : pageTitleLine(markdown ?? "")?.title,
  );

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

function usePresence(session: PageLiveSession | null): {
  readonly peers: Array<{ clientId: number; state: PagePresenceState }>;
  readonly localActivity: PagePresenceState["activity"] | undefined;
} {
  const [states, setStates] = useState<Array<{ clientId: number; state: PagePresenceState }>>([]);
  const [localActivity, setLocalActivity] = useState<PagePresenceState["activity"] | undefined>(undefined);
  useScopedEffect("visit", "page-presence", (scope) => {
    if (!session) {
      setLocalActivity(undefined);
      return;
    }
    const readPeers = () => startTransition(() => setStates([...session.awareness.getStates().entries()]
      .filter(([clientId]) => clientId !== session.doc.clientID)
      .map(([clientId, state]) => ({ clientId, state: state as PagePresenceState }))
      .filter(({ state }) => Boolean(state?.user))));
    const readLocal = () => {
      const next = (session.awareness.getLocalState() as PagePresenceState | null)?.activity;
      setLocalActivity((prev) => (prev === next ? prev : next));
    };
    const changed = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
      const ids = [...added, ...updated, ...removed];
      if (ids.some((id) => id !== session.doc.clientID)) readPeers();
      if (ids.includes(session.doc.clientID)) readLocal();
    };
    readPeers();
    readLocal();
    session.awareness.on("change", changed);
    scope.defer(() => session.awareness.off("change", changed));
  }, [session]);
  return {
    peers: session ? states : [],
    localActivity: session ? localActivity : undefined,
  };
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

function PagesView({
  spaceId, token, selectedPageId, onSelectPage, onOpenSection, onPageDeleted, conversation, onSend, activeConversationId = null,
  renderConversation, onConversationDockChange, onOpenConversation,
  onConversationIntent, onResolveConversation, onDiscuss, canMigrate, layout = "desktop",
  onRegisterSectionTarget, peekSectionTarget, onReturnToMessage,
  creation, members = NO_MEMBERS, commentComposer,
  onOpenAgentTrace, onInterruptAgentInstance, onHandoffAgentInstance,
}: {
  spaceId: string | null;
  commentComposer?: PageCommentComposerContext;
  token: string;
  members?: readonly SpaceMember[];
  selectedPageId: string | null;
  onSelectPage: (pageId: string) => void;
  onOpenSection: (pageId: string, blockId?: string | null, opening?: PageEditOpening) => void;
  onPageDeleted: () => void;
  conversation: (conversationId: string) => ChannelSnapshot | null;
  onSend: (channel: ChannelSnapshot, body: string) => Promise<string | null>;
  activeConversationId?: string | null;
  renderConversation?: (placement: "dock") => ReactNode;
  onConversationDockChange?: (docked: boolean) => void;
  onCloseConversation?: () => void;
  onOpenConversation: (conversationId: string, at?: { messageId: string; sequence?: number }) => void;
  onConversationIntent?: (conversationId: string) => void;
  onResolveConversation: (conversationId: string) => Promise<ChannelSnapshot | null>;
  onDiscuss: (input: {
    spaceId: string; pageId?: string; pageIds?: readonly string[]; blockId?: string; name: string; restricted: boolean;
    anchor?: PageLinkAnchor; firstMessage?: string; quote?: DiscussionQuote; open?: boolean; coWrite?: boolean;
    autoName?: boolean;
    firstSelections?: AgentInvocationSelection[];
    planned?: (conversationId: string) => void;
    sent?: (messageId: string | null) => void;
    existing?: ChannelSnapshot;
  }) => Promise<unknown>;
  canMigrate: boolean;
  layout?: "desktop" | "phone";
  onRegisterSectionTarget?: (deliver: (target: QueuedPageSectionTarget) => void) => () => void;
  /** Non-mutating read of any queued focus target so Frame 1 positions synchronously before paint. */
  peekSectionTarget?: () => QueuedPageSectionTarget | null;
  onReturnToMessage?: (from: NonNullable<PageEditOpening["from"]>) => void;
  onOpenAgentTrace?: (target: AgentTraceTarget) => void;
  onInterruptAgentInstance?: (target: string, instanceId?: string) => void;
  onHandoffAgentInstance?: (instanceId: string, name: string) => void;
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
  const documentSessionPool = useDocumentSessionPool();
  const [pendingClickCaret, setPendingClickCaret] = useState<{
    readonly left: number;
    readonly top: number;
    readonly seq: number;
  } | null>(null);
  const pendingClickCaretSeqRef = useRef(0);
  const inspectorOpenedOverlayRef = useRef(false);
  const capturePreviewClick = useCallback((coords: { readonly left: number; readonly top: number }) => {
    pendingClickCaretSeqRef.current += 1;
    setPendingClickCaret({ left: coords.left, top: coords.top, seq: pendingClickCaretSeqRef.current });
  }, []);
  const clearPendingClickCaret = useCallback((seq: number) => {
    setPendingClickCaret((current) => (current?.seq === seq ? null : current));
  }, []);
  useEffect(() => {
    setPendingClickCaret(null);
  }, [pageId, pending]);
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

  const initialSectionTargetRef = useRef<QueuedPageSectionTarget | null | undefined>(undefined);
  if (initialSectionTargetRef.current === undefined) {
    initialSectionTargetRef.current = peekSectionTarget?.() ?? null;
  }
  const initialSectionTarget = initialSectionTargetRef.current;

  const waitingRefetch = useRef<() => void>(() => undefined);
  const [mode, setMode] = useState<"page" | "history">("page");
  const [sessionChanges, setSessionChanges] = useState<PageSessionChanges | null>(null);
  const [changesOpen, setChangesOpen] = useState(false);
  const [desktopDetailsOpen, setDesktopDetailsOpen] = useState(() =>
    typeof window !== "undefined" ? readStoredDesktopChannelDetailsOpen() : true,
  );
  const toggleDesktopDetails = useCallback(() => {
    setDesktopDetailsOpen((open) => {
      const next = !open;
      writeStoredDesktopChannelDetailsOpen(next);
      return next;
    });
  }, []);
  const [overlayDetailsOpen, setOverlayDetailsOpen] = useState(false);
  const [isDesktopDetailsViewport, setIsDesktopDetailsViewport] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 1280px)").matches
      : false,
  );
  const isDesktopDetailsViewportRef = useRef(isDesktopDetailsViewport);
  isDesktopDetailsViewportRef.current = isDesktopDetailsViewport;
  const [recentNav, setRecentNav] = useState<{
    readonly open: boolean;
    readonly auto: boolean;
    readonly listOpen: boolean;
    readonly activeIndex: number;
    readonly triggerSeq: number;
  }>(() => {
    const startRecent = initialSectionTarget?.opening?.initialMode === "changes" && initialSectionTarget.pageId === pageId;
    return {
      open: startRecent,
      auto: startRecent,
      listOpen: startRecent && !phone && isDesktopDetailsViewport,
      activeIndex: 0,
      triggerSeq: startRecent ? (initialSectionTarget?.seq ?? 1) : 0,
    };
  });
  const pendingRecentNavRef = useRef<{ readonly pageId: string; readonly triggerSeq: number } | null>(null);
  const autoJumpedRecentKeyRef = useRef<string | null>(null);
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
  const conversationIntent = useRef(onConversationIntent);
  conversationIntent.current = onConversationIntent;
  useEffect(() => {
    if (focused && !focused.startsWith("comment:")) conversationIntent.current?.(focused);
  }, [focused]);

  const [anchorTops, setAnchorTops] = useState<ReadonlyMap<string, number>>(new Map());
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
  const activeFocusSeqRef = useRef(0);
  const userScrolledFocusSeqRef = useRef(0);
  const previewAppliedFocusSeqRef = useRef(0);
  const markUserScrolledDuringFocus = useCallback(() => {
    if (activeFocusSeqRef.current > 0) {
      userScrolledFocusSeqRef.current = activeFocusSeqRef.current;
    }
  }, []);
  const measureArticle = useCallback((article: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (articleElement.current) {
      articleElement.current.removeEventListener("scroll", readViewport);
      articleElement.current.removeEventListener("wheel", markUserScrolledDuringFocus);
      articleElement.current.removeEventListener("touchstart", markUserScrolledDuringFocus);
      articleElement.current.removeEventListener("pointerdown", markUserScrolledDuringFocus);
    }
    articleElement.current = article;
    if (!article) return;
    observer.current = new ResizeObserver(() => {
      readViewportNow();
    });
    observer.current.observe(article);
    article.addEventListener("scroll", readViewport, { passive: true });
    article.addEventListener("wheel", markUserScrolledDuringFocus, { passive: true });
    article.addEventListener("touchstart", markUserScrolledDuringFocus, { passive: true });
    article.addEventListener("pointerdown", markUserScrolledDuringFocus, { passive: true });
  }, [markUserScrolledDuringFocus, readViewport, readViewportNow]);

  const blameRevision = useRef(headRevision);
  blameRevision.current = headRevision;
  const readGitHubFile = useCallback((href: string, signal: AbortSignal) => pageApi.githubFile(spaceId!, pageId!, token, href, signal), [spaceId, pageId, token]);
  const mediaUrl = useCallback((file: string) => (spaceId && pageId ? pageApi.mediaUrl(spaceId, pageId, file) : undefined), [spaceId, pageId]);
  const uploadMedia = useCallback(async (
    file: File,
    onProgress: (percent: number) => void,
    precomputedHash?: import("@/lib/relay-v2/message-attachment-upload-client").PreparedBlobHash,
  ) => {
    const writing = pageId ?? await session?.make();
    if (!spaceId || !writing) throw new Error("The page is not ready for media uploads");
    await pageApi.uploadMedia(spaceId, writing, token, file, onProgress, precomputedHash);
  }, [spaceId, pageId, session, token]);

  const toFocusTarget = useCallback((target: QueuedPageSectionTarget | null, fallbackSeq: number): PageFocusTarget | null => {
    if (!target) return null;
    const focusTexts = target.opening?.focusTexts?.filter((text) => text.trim().length > 0) ?? [];
    if (!target.blockId && focusTexts.length === 0) return null;
    return {
      pageId: target.pageId,
      blockId: target.blockId,
      ...(focusTexts.length > 0 ? { focusTexts } : {}),
      align: "center",
      behavior: "instant",
      seq: target.seq ?? fallbackSeq,
    };
  }, []);

  const focusSeqCounterRef = useRef(initialSectionTarget?.seq ?? 1);
  const lastDeliveredBridgeSeqRef = useRef<number | null>(initialSectionTarget?.seq ?? null);

  const [cameFrom, setCameFrom] = useState<{ pageId: string; from: NonNullable<PageEditOpening["from"]> } | null>(() =>
    initialSectionTarget?.opening?.from
      ? { pageId: initialSectionTarget.pageId, from: initialSectionTarget.opening.from }
      : null,
  );
  const [pendingFocus, setPendingFocus] = useState<PageFocusTarget | null>(() => {
    const initial = toFocusTarget(initialSectionTarget, 1);
    if (initial) activeFocusSeqRef.current = initial.seq;
    return initial;
  });
  useLayoutEffect(() => onRegisterSectionTarget?.((target) => {
    if (typeof target.seq === "number" && lastDeliveredBridgeSeqRef.current === target.seq) return;
    if (typeof target.seq === "number") lastDeliveredBridgeSeqRef.current = target.seq;
    if (target.opening?.initialMode === "changes") {
      focusSeqCounterRef.current = Math.max(focusSeqCounterRef.current + 1, target.seq ?? 0);
      const triggerSeq = focusSeqCounterRef.current;
      pendingRecentNavRef.current = { pageId: target.pageId, triggerSeq };
      setMode("page");
      setRecentNav({
        open: true,
        auto: true,
        listOpen: !phone && isDesktopDetailsViewportRef.current,
        activeIndex: 0,
        triggerSeq,
      });
      activeFocusSeqRef.current = 0;
      setPendingFocus(null);
      return;
    }
    pendingRecentNavRef.current = null;
    setMode("page");
    setRecentNav((cur) => (cur.open ? { open: false, auto: false, listOpen: false, activeIndex: 0, triggerSeq: cur.triggerSeq } : cur));
    if (target.opening?.from) setCameFrom({ pageId: target.pageId, from: target.opening.from });
    focusSeqCounterRef.current = Math.max(focusSeqCounterRef.current + 1, target.seq ?? 0);
    const next = toFocusTarget(target, focusSeqCounterRef.current);
    activeFocusSeqRef.current = next?.seq ?? 0;
    setPendingFocus(next);
  }), [onRegisterSectionTarget, phone, toFocusTarget]);
  useEffect(() => {
    if (pendingFocus && pageId && pendingFocus.pageId !== pageId) {
      activeFocusSeqRef.current = 0;
      setPendingFocus(null);
    }
  }, [pageId, pendingFocus]);

  const visit = usePageVisit({
    spaceId, pageId, token, headRevision: headRevision ?? page?.headRevision ?? null, onScreen: drawn,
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
  const lastModePageIdRef = useRef<string | null>(pageId);
  useEffect(() => {
    if (pageId !== null && pageId === madeHere.current) return;
    const switched = lastModePageIdRef.current !== pageId;
    lastModePageIdRef.current = pageId;
    if (pendingRecentNavRef.current && pendingRecentNavRef.current.pageId === pageId) {
      const { triggerSeq } = pendingRecentNavRef.current;
      pendingRecentNavRef.current = null;
      setMode("page");
      setRecentNav({
        open: true,
        auto: true,
        listOpen: !phone && isDesktopDetailsViewportRef.current,
        activeIndex: 0,
        triggerSeq,
      });
    } else if (switched) {
      setMode("page");
      setRecentNav((cur) => (cur.open ? { open: false, auto: false, listOpen: false, activeIndex: 0, triggerSeq: cur.triggerSeq } : cur));
    }
    setDialog(null);
    setFocused(null);
  }, [pageId, phone]);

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
    let disposed = false;
    let lineageResets = 0;
    let currentLive: PageLiveSession | null = null;
    let currentOff: (() => void) | null = null;
    const disposeCurrent = () => {
      currentOff?.();
      currentOff = null;
      const live = currentLive;
      currentLive = null;
      if (!live || madeSession.current === live) return;
      if (documentSessionPool && live.pageId !== null) {
        documentSessionPool.pool.release(spaceId, live.pageId, live);
      } else {
        live.destroy();
      }
    };
    const mountSession = (reuseMade: boolean) => {
      if (disposed) return;
      const made = reuseMade ? madeSession.current : null;
      if (reuseMade) madeSession.current = null;
      const kept = made && made.pageId === pageId ? made : null;
      if (made && !kept) made.destroy();
      const sessionUser = { ...(userId ? { id: userId } : {}), name: userName, color: pageAuthorColor({ kind: "user", id: userId }) };
      const acquiredFromPool = !kept && !pending && pageId !== null && Boolean(documentSessionPool);
      const live = kept ?? (acquiredFromPool
        ? documentSessionPool!.pool.acquire({
            spaceId,
            pageId: pageId!,
            userId,
            token: tokenRef.current,
            user: sessionUser,
          }, (input) => new PageLiveSession(input)).session
        : new PageLiveSession({
            spaceId, pageId, token: tokenRef.current,
            user: sessionUser,
            ...(pending ? {
              make: (doc: Uint8Array) => make.current(doc).catch((cause: unknown) => {
                setNotice(userErrorMessage(cause, "Couldn't create the page"));
                throw cause;
              }),
            } : {}),
          }));
      currentLive = live;
      if (kept) {
        setSession(live);
        setSessionState((current) => (current.editorReady ? current : initialPageSession(true, live)));
      } else {
        setSession(live);
        setSessionState(initialPageSession(pending, live));
      }
      currentOff = live.on((event) => {
        setSessionState((s) => stepPageSession(s, event, live.underway));
        if (event.type === "made") {
          madeHere.current = event.pageId;
          if (event.seeded) madeSession.current = live;
          selectPage.current(event.pageId);
        } else if (event.type === "committed") {
          void queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes("page-tree-agents") });
        } else if (event.type === "suggestion") {
          waitingRefetch.current();
        } else if (event.type === "session-reset" && !disposed && currentLive === live && lineageResets < 3) {
          lineageResets += 1;
          if (documentSessionPool && live.pageId !== null) {
            documentSessionPool.pool.evict(spaceId, live.pageId);
          }
          disposeCurrent();
          mountSession(false);
        }
      });
    };
    mountSession(true);
    return () => {
      disposed = true;
      const handoff = Boolean(currentLive && madeSession.current === currentLive);
      disposeCurrent();
      if (!handoff) {
        setSession(null);
        setSessionState(initialPageSession(false));
        setChangesOpen(false);
      }
    };
  }, [spaceId, pageId, pending, hasToken, userId, userName, queryClient, setNotice, documentSessionPool]);

  useEffect(() => () => {
    const made = madeSession.current;
    madeSession.current = null;
    made?.destroy();
  }, []);

  const [editorBlocks, setEditorBlocks] = useState<{ session: PageLiveSession; blocks: PageDocBlock[] } | null>(null);
  const blocks = useMemo(() => (editorBlocks && editorBlocks.session === session ? editorBlocks.blocks : []), [editorBlocks, session]);
  const { peers: presence, localActivity } = usePresence(session);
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
      .then((result) => (Array.isArray(result?.comments) ? result.comments : []))
      .catch(() => [] as PageComment[]),
  });
  const pageComments = useMemo(() => pageCommentsQuery.data ?? [], [pageCommentsQuery.data]);
  const [promotingCommentIds, setPromotingCommentIds] = useState<ReadonlySet<string>>(() => new Set());
  const [resolvingCommentIds, setResolvingCommentIds] = useState<ReadonlySet<string>>(() => new Set());
  const resolvingCommentIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    setPromotingCommentIds((prev) => (prev.size === 0 ? prev : new Set()));
  }, [pageId]);

  const discussions = useMemo<Discussion[]>(() => (
    linkList.filter((l) => l.anchor && !l.resolvedAt).map((l) => ({
      linkId: l.linkId, conversationId: l.conversationId, from: l.anchor!.from, to: l.anchor!.to,
      name: conversationName(l.conversationId) ?? l.anchor!.quote,
    }))
  ), [conversationName, linkList]);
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

  const [manualFollow, setManualFollow] = useState<{
    blockId: string;
    seq: number;
    align?: "center" | "start";
    behavior?: "instant" | "smooth";
    highlight?: boolean;
  } | null>(null);
  const followBlock = (blockId: string, align?: "center" | "start") => {
    focusSeqCounterRef.current += 1;
    setManualFollow({ blockId, seq: focusSeqCounterRef.current, ...(align ? { align } : {}), behavior: "smooth" });
  };
  const activePreviewFocus = !drawn && pendingFocus && pendingFocus.pageId === pageId ? pendingFocus : null;
  const handlePreviewFocusApplied = useCallback((seq: number) => {
    previewAppliedFocusSeqRef.current = seq;
  }, []);
  const handleEditorFollowApplied = useCallback((seq: number) => {
    setPendingFocus((current) => (current?.seq === seq ? null : current));
  }, []);
  const editorFollow = useMemo(() => {
    if (drawn && pendingFocus && pendingFocus.pageId === pageId && userScrolledFocusSeqRef.current !== pendingFocus.seq) {
      const alreadyLandedInPreview = previewAppliedFocusSeqRef.current === pendingFocus.seq;
      return {
        blockId: pendingFocus.blockId,
        seq: pendingFocus.seq,
        align: pendingFocus.align ?? ("center" as const),
        focusTexts: pendingFocus.focusTexts,
        behavior: "instant" as const,
        highlight: !alreadyLandedInPreview,
      };
    }
    return manualFollow;
  }, [drawn, manualFollow, pageId, pendingFocus]);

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
  const referenceCatalog = useMessageReferenceCatalog();
  const references = useMemo<PageReferenceTargets>(() => {
    const channelResolutionState = referenceCatalog?.channelResolutionState;
    return {
      pageTitle: (id) => tree.data?.find((i) => i.pageId === id)?.title ?? null,
      channelName: (id) => conversationName(id),
      openPage: (id, blockId) => referenceActions.current.onOpenSection(id, blockId),
      openChannel: (id) => referenceActions.current.onOpenConversation(id),
      resolveChannel: referenceCatalog?.requestChannel,
      isChannelResolving: channelResolutionState
        ? (id) => channelResolutionState(id) === "resolving"
        : undefined,
      mentions,
      instanceStatus: (cid, name) => liveOnPage.find((a) => a.conversationId === cid && a.name === name)?.status ?? null,
    };
  }, [conversationName, liveOnPage, mentions, referenceCatalog, tree.data]);

  const onboardingCopy = useOnboardingCopy(spaceId, token, userId ?? undefined);
  const waiting = usePageSuggestions(spaceId, pageId, token, Boolean(page));
  const [suggesting, setSuggesting] = useState<SuggestionsReport>({ count: 0, current: 0, author: null, through: 0 });
  waitingRefetch.current = waiting.refetch;
  const suggestionControl = useRef<SuggestionControl | null>(null);
  const insertMediaRef = useRef<(() => void) | null>(null);
  const renameTitleRef = useRef<((title: string) => void) | null>(null);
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

  const [presenceFreshTick, setPresenceFreshTick] = useState(0);
  const lastAgentRefetchAtRef = useRef(0);
  useScopedEffect("visit", "page-agent-fresh-presence", (scope) => {
    const now = Date.now();
    let nextExpiry = Infinity;
    let needsAgentRefetch = false;
    for (const { state } of presence) {
      if (state.user?.kind !== "agent") continue;
      const freshAt = agentAwarenessFreshTimestamp(state);
      if (freshAt <= 0) continue;
      const expiresAt = freshAt + AGENT_LIVE_AWARENESS_FRESH_MS;
      if (expiresAt > now) {
        if (expiresAt < nextExpiry) nextExpiry = expiresAt;
        if (!liveRunOf(state, liveOnPage)) needsAgentRefetch = true;
      }
    }
    if (needsAgentRefetch && now - lastAgentRefetchAtRef.current >= 5_000) {
      lastAgentRefetchAtRef.current = now;
      void pageAgents.refetch();
    }
    if (Number.isFinite(nextExpiry)) {
      scope.timeout(() => setPresenceFreshTick((n) => n + 1), Math.max(50, nextExpiry - now + 25));
    }
  }, [liveOnPage, pageAgents, presence, presenceFreshTick]);

  const cursorPresence = useCallback<CursorPresence>((raw) => {
    void presenceFreshTick;
    return resolvePageCursorPresence(raw as PagePresenceState, liveOnPage);
  }, [liveOnPage, presenceFreshTick]);
  const presentFace = useCallback((state: PagePresenceState): FaceOf => {
    const u = state.user!;
    if (u.kind === "agent") {
      const run = liveRunOf(state, liveOnPage);
      return { kind: "agent", name: run?.name ?? u.name, harness: run?.harness ?? null, id: run?.instanceId ?? u.id ?? null };
    }
    return u.id ? { kind: "user", id: u.id, name: u.name } : { kind: "external", name: u.name };
  }, [liveOnPage]);
  const present = useMemo(() => presence.filter(({ state }) => cursorPresence(state) !== null), [cursorPresence, presence]);

  useScopedEffect("visit", "page-document-cache-hydrate", (scope) => {
    if (!spaceId || !pageId || !userId) return;
    void scope.run(async () => {
      await hydrateCachedPageDocument(queryClient, userId, spaceId, pageId, page?.headRevision);
    });
  }, [page?.headRevision, pageId, queryClient, spaceId, userId]);
  const document = useQuery({
    ...pageDocumentQuery(userId, spaceId ?? "", pageId ?? "", token, page?.headRevision),
    enabled: Boolean(spaceId && pageId && token),
  });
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
      currentUserActivity: localActivity,
      liveOnPage,
    }),
    [awareness.data?.blocks, liveOnPage, localActivity, members, present, presentFace, user],
  );
  const [inspectedCursor, setInspectedCursor] = useState<{
    readonly channelId?: string;
    readonly point: { readonly x: number; readonly y: number };
    readonly details: CursorInstanceDetails;
  } | null>(null);
  useEffect(() => {
    setInspectedCursor(null);
  }, [pageId]);
  const inspectPageAgentCursor = useCallback((info: { readonly clientId: number; readonly point: { readonly x: number; readonly y: number } }) => {
    const matched = present.find((entry) => entry.clientId === info.clientId);
    const u = matched?.state.user;
    if (!matched || !u || u.kind !== "agent") return;
    const run = liveRunOf(matched.state, liveOnPage);
    const conversationId = run?.conversationId ?? (typeof u.conversationId === "string" && u.conversationId ? u.conversationId : undefined);
    setInspectedCursor({
      ...(conversationId ? { channelId: conversationId } : {}),
      point: info.point,
      details: {
        instanceId: run?.instanceId ?? u.id ?? u.name,
        name: run?.name ?? u.name,
        face: presentFace(matched.state),
        ...(u.color ? { color: u.color } : {}),
        ...(run?.status ? { status: run.status } : {}),
        ...(matched.state.activity ? { statusText: matched.state.activity } : {}),
      },
    });
  }, [liveOnPage, present, presentFace]);
  const inspectPageCollaborator = useCallback((entry: PageCollaboratorRow, point: { x: number; y: number }) => {
    if (entry.kind !== "agent") return;
    setInspectedCursor({
      ...(entry.conversationId ? { channelId: entry.conversationId } : {}),
      point,
      details: {
        instanceId: entry.instanceId ?? entry.key,
        name: entry.name,
        face: entry.face,
        ...(entry.color ? { color: entry.color } : {}),
        status: entry.live ? "busy" : entry.active ? "idle" : "stopped",
        statusText: entry.status,
      },
    });
  }, []);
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
  const outlineScrollSpyEnabled = Boolean(page)
    && mode === "page"
    && !(Boolean(activeConversationId) && !phone)
    && ((!phone && isDesktopDetailsViewport && desktopDetailsOpen) || overlayDetailsOpen);
  const { activeId: activePageOutlineId, notifyJumpToEntry: notifyPageOutlineJump } =
    useDocumentOutlineScrollSpy({
      entries: outlineScrollSpyEnabled ? pageOutlineEntries : [],
      getScrollContainer: getPageOutlineScrollContainer,
      measureHeadings: measurePageOutlineHeadings,
      resyncKey: `${pageId ?? ""}:${drawn ? "live" : "preview"}:${outlineScrollSpyEnabled ? pageOutlineEntries.length : 0}`,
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
    refetchInterval: paneActive ? () => refetchUnlessHumanPush(30_000) : false,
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

  const roomy = !phone && isDesktopDetailsViewport;
  const docked = Boolean(activeConversationId) && !phone;
  useEffect(() => {
    onConversationDockChange?.(Boolean(spaceId && page && docked));
    return () => onConversationDockChange?.(false);
  }, [spaceId, page, docked, onConversationDockChange]);

  const coWriter = activeCalled && activeCalled.pageId === page?.pageId ? activeCalled.harness : liveOnPage[0]?.name;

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
  const recentFeed = usePageRecentChangesFeed({
    enabled: recentNav.open && mode === "page" && Boolean(page),
    spaceId,
    pageId: page?.pageId ?? null,
    token,
    headRevision: headRevision ?? page?.headRevision ?? null,
    sinceRevision: visit.since,
  });
  const focusRecentStop = useCallback((stop: RecentChangeStop, behavior: "instant" | "smooth") => {
    if (!pageId) return;
    const focusTexts = stop.focusTexts.filter((text) => text.trim().length > 0);
    if (!stop.blockId && focusTexts.length === 0) return;
    focusSeqCounterRef.current += 1;
    const next: PageFocusTarget = {
      pageId,
      blockId: stop.blockId,
      ...(focusTexts.length > 0 ? { focusTexts } : {}),
      align: "center",
      behavior,
      seq: focusSeqCounterRef.current,
    };
    activeFocusSeqRef.current = next.seq;
    setPendingFocus(next);
  }, [pageId]);
  useEffect(() => {
    if (!recentNav.open || mode !== "page" || !pageId || recentFeed.stops.length === 0) return;
    const key = `${pageId}:${recentNav.triggerSeq}`;
    if (autoJumpedRecentKeyRef.current === key) return;
    autoJumpedRecentKeyRef.current = key;
    focusRecentStop(recentFeed.stops[0]!, "instant");
  }, [focusRecentStop, mode, pageId, recentFeed.stops, recentNav.open, recentNav.triggerSeq]);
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

  const inlineCommentActionsRef = useRef<{
    onReply: PageInlineCommentHandlers["onReply"];
    onResolve: PageInlineCommentHandlers["onResolve"];
    onForceResolve: NonNullable<PageInlineCommentHandlers["onForceResolve"]>;
    onPromote: PageInlineCommentHandlers["onPromote"];
    onOpenPromoted: PageInlineCommentHandlers["onOpenPromoted"];
  }>({
    onReply: () => undefined,
    onResolve: () => undefined,
    onForceResolve: () => undefined,
    onPromote: () => undefined,
    onOpenPromoted: () => undefined,
  });
  const hasAiResolver = liveOnPage.length > 0;
  const inlineCommentHandlers = useMemo<PageInlineCommentHandlers>(() => ({
    comments: pageComments,
    canResolve: canEdit,
    resolvingCommentIds,
    promotingCommentIds,
    hasAiResolver,
    onReply: (commentId, body) => inlineCommentActionsRef.current.onReply(commentId, body),
    onResolve: (target) => inlineCommentActionsRef.current.onResolve(target),
    onForceResolve: (commentId) => inlineCommentActionsRef.current.onForceResolve(commentId),
    onPromote: (target) => inlineCommentActionsRef.current.onPromote(target),
    onOpenPromoted: (conversationId) => inlineCommentActionsRef.current.onOpenPromoted(conversationId),
  }), [canEdit, hasAiResolver, pageComments, promotingCommentIds, resolvingCommentIds]);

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

  const openHistory = () => {
    visit.looked();
    setMode("history");
  };
  const openHistoryAt = (revision: number) => {
    visit.looked();
    setMode("history");
    history.choose(revision);
  };
  const toggleRecentChangesNav = () => {
    setRecentNav((cur) => {
      if (cur.open) {
        return { open: false, auto: false, listOpen: false, activeIndex: 0, triggerSeq: cur.triggerSeq };
      }
      visit.looked();
      focusSeqCounterRef.current += 1;
      return {
        open: true,
        auto: false,
        listOpen: !phone && isDesktopDetailsViewportRef.current,
        activeIndex: 0,
        triggerSeq: focusSeqCounterRef.current,
      };
    });
  };
  const stepRecentChange = (delta: -1 | 1) => {
    const total = recentFeed.stops.length;
    if (total === 0) return;
    const nextIndex = stepRecentChangeIndex(recentNav.activeIndex, delta, total);
    setRecentNav((cur) => ({ ...cur, activeIndex: nextIndex }));
    const stop = recentFeed.stops[nextIndex];
    if (stop) focusRecentStop(stop, "smooth");
  };
  const selectRecentStopById = (stopId: string) => {
    const index = recentFeed.stops.findIndex((stop) => stop.id === stopId);
    if (index < 0) return;
    setRecentNav((cur) => ({ ...cur, activeIndex: index }));
    focusRecentStop(recentFeed.stops[index]!, "smooth");
  };
  const sectionActions: PageSectionActions = { discuss: (b, a) => startDiscussion(b, a), comment,
    ...(commentComposer ? { commentComposer } : {}) };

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

  const article = articleElement.current;
  const articleRect = article ? article.getBoundingClientRect() : null;
  const columnRect = docColumn.current ? docColumn.current.getBoundingClientRect() : null;
  const baseColumnTop = article && articleRect && columnRect ? columnRect.top - articleRect.top + article.scrollTop : null;
  const scrollToContent = (top: number) => articleElement.current?.scrollTo({ top: Math.max(0, top - articleElement.current.clientHeight / 3), behavior: "smooth" });
  const jumpToCollaborator = (key: string) => {
    const matched = present.find(({ state }) => {
      const u = state.user;
      if (!u) return false;
      const kind = u.kind === "agent" ? "agent" : "user";
      return `${kind}:${(u.id || u.name).trim().toLowerCase()}` === key;
    });
    if (!matched) return;
    const top = anchorTops.get(`client:${matched.clientId}`);
    if (baseColumnTop !== null && top !== undefined && articleElement.current) {
      scrollToContent(baseColumnTop + top);
      return;
    }
    if (matched.state.block) followBlock(matched.state.block);
  };

  const suggestedBy = suggesting.count > 0 && suggesting.author ? suggesting.author : null;
  needsScrollViewportRef.current = Boolean(suggestedBy);
  const { suggestionMark } = projectPageViewport({
    active: mode === "page",
    drawn,
    bottomRoom: phone ? SUGGESTION_BOTTOM_ROOM_PHONE : SUGGESTION_BOTTOM_ROOM_DESKTOP,
    suggestedBy,
    anchorTops,
    viewport,
    columnTop: baseColumnTop,
  });

  inlineCommentActionsRef.current = {
    onReply: replyPageComment,
    onResolve: resolvePageComment,
    onForceResolve: forceResolvePageComment,
    onPromote: promotePageComment,
    onOpenPromoted: openConversation,
  };

  const listSection = dialog && typeof dialog === "object" && dialog.kind === "conversations" ? dialog : null;
  const hasChildren = pages.some((i) => i.parentPageId === pageId);
  const removePage = async () => {
    if (!page) return;
    documentSessionPool?.evictDocument(page.pageId);
    await pageApi.remove(spaceId, page.pageId, token);
    queryClient.setQueryData<PageSummary[]>(xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-tree", [spaceId]),
      (cur) => cur?.filter((i) => i.pageId !== page.pageId));
    setDialog(null);
    onPageDeleted();
    await invalidateTree();
  };

  const historyBar = <PageHistoryBar history={history} canEdit={canEdit} onClose={() => setMode("page")} replayControls={!phone} />;
  const historyRail = <PageHistoryRail history={history} fold={!roomy} conversationName={conversationName} onOpenConversation={openConversation} />;
  const canDockPageDetails = !phone && mode === "page" && !docked && isDesktopDetailsViewport;
  const showRecentBar = mode === "page" && Boolean(page) && recentNav.open && (!recentNav.auto || recentFeed.isLoading || recentFeed.stops.length > 0);
  const showRecentRailDocked = showRecentBar && recentNav.listOpen && canDockPageDetails;
  const showRecentRailOverlay = showRecentBar && recentNav.listOpen && !canDockPageDetails;
  const activeRecentStopId = recentFeed.stops[Math.min(Math.max(recentNav.activeIndex, 0), Math.max(0, recentFeed.stops.length - 1))]?.id ?? null;
  const showPageDetailsOverlay = Boolean(page) && mode === "page" && !docked && !canDockPageDetails && overlayDetailsOpen;
  const showPageDetailsDrawer = Boolean(page) && !showRecentRailDocked && ((canDockPageDetails && desktopDetailsOpen) || showPageDetailsOverlay);
  const pageDetailsExpanded = canDockPageDetails ? (desktopDetailsOpen && !showRecentRailDocked) : overlayDetailsOpen;
  const currentPageTitle = page ? (named || page.title || "Page") : "Page";
  const backTo = cameFrom?.pageId === pageId && onReturnToMessage ? cameFrom.from : null;
  const backToLabel = backTo ? (conversationName(backTo.channelId) ?? "Back to the conversation") : null;

  const previewCanEdit = canEdit || Boolean(document.data?.canEdit);
  const ensurePageDetailsForInspector = () => {
    if (canDockPageDetails) {
      if (!desktopDetailsOpen) {
        setDesktopDetailsOpen(true);
        writeStoredDesktopChannelDetailsOpen(true);
      }
      return;
    }
    if (!overlayDetailsOpen) {
      inspectorOpenedOverlayRef.current = true;
      setOverlayDetailsOpen(true);
    }
  };
  const dismissPageInspectorOverlay = () => {
    if (inspectorOpenedOverlayRef.current) {
      inspectorOpenedOverlayRef.current = false;
      setOverlayDetailsOpen(false);
    }
  };

  return (
    <InvocationInspectorProvider
      scopeKey={pageId}
      onEnsureVisible={ensurePageDetailsForInspector}
      onDismissOverlay={dismissPageInspectorOverlay}
    >
    <DocumentSurface
      className="relative overflow-hidden"
      testId="pages-view"
      header={
        <>
          <PageFind scope={articleElement} />
          <PageHeader
            spaceId={spaceId}
            page={page}
            pages={pages}
            title={currentPageTitle}
            pending={pending}
            phone={phone}
            mode={mode}
            recentChangesOpen={showRecentBar}
            onToggleRecentChanges={toggleRecentChangesNav}
            canEdit={canEdit}
            drawn={drawn}
            offline={offline}
            slowToConnect={slowToConnect}
            connected={connected}
            visitFresh={visit.fresh}
            lastEdit={lastEdit}
            changeCount={changeList.length}
            conversationCount={conversations.length}
            hasUnreadConversations={conversations.some((i) => i.unread > 0)}
            shareOpen={dialog === "share"}
            docked={docked}
            detailsExpanded={pageDetailsExpanded}
            backToLabel={backToLabel}
            historyBar={historyBar}
            onReturnToMessage={backTo ? () => onReturnToMessage!(backTo) : undefined}
            onSelectPage={onSelectPage}
            onRenameTitle={canEdit && !pending ? (nextTitle) => renameTitleRef.current?.(nextTitle) : undefined}
            onInsertMedia={canEdit && drawn ? () => insertMediaRef.current?.() : undefined}
            onToggleChanges={() => setChangesOpen((o) => !o)}
            onOpenConversations={() => setDialog({ kind: "conversations", blockId: null })}
            onOpenHistory={openHistory}
            onReplay={() => { openHistory(); history.setReplay({ step: 0, pos: 0, clock: "" }); }}
            onToggleShare={(anchor) => {
              setShareAnchor(anchor);
              setDialog((o) => (o === "share" ? null : "share"));
            }}
            onRequestDelete={() => setDialog("delete")}
            onToggleDetails={() => {
              if (canDockPageDetails) {
                if (showRecentRailDocked) {
                  setRecentNav((cur) => ({ ...cur, listOpen: false }));
                  if (!desktopDetailsOpen) {
                    setDesktopDetailsOpen(true);
                    writeStoredDesktopChannelDetailsOpen(true);
                  }
                  return;
                }
                toggleDesktopDetails();
              } else {
                setOverlayDetailsOpen((open) => !open);
              }
            }}
          />
        </>
      }
      detailsDrawer={
        <>
          {mode === "history" && page && roomy && (
            <aside
              aria-label="Version history"
              className={cn(DESKTOP_DETAILS_DRAWER_CLASS_NAME, "xl:flex")}
            >
              <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-[var(--app-band,3.25rem)]">
                {history.replay ? <div className="sticky top-0"><PageRewindColumn history={history} /></div> : historyRail}
              </div>
            </aside>
          )}
          {!page && !pending && canDockPageDetails && desktopDetailsOpen && Boolean(selectedPageId) && selectedPageId !== OVERVIEW_PAGE_ID && (tree.isLoading || document.isLoading) && (
            <ChannelDetailsSkeleton />
          )}
          {showPageDetailsDrawer && page && (
            <PageDetailsDrawer
              pageTitle={currentPageTitle}
              headRevision={page.headRevision}
              summaryExcerpt={pageSummaryExcerpt}
              lastEdit={lastEdit}
              conversationCount={conversations.length}
              conversations={conversations}
              canResolve={canEdit}
              resolvingLinkIds={resolvingLinkIds}
              outlineEntries={pageOutlineEntries}
              activeOutlineId={activePageOutlineId}
              onSelectOutlineEntry={handleSelectPageOutlineEntry}
              getOutlineEntryLink={getPageOutlineEntryLink}
              collaborators={pageCollaborators}
              onJumpToCollaborator={jumpToCollaborator}
              onInspectCollaborator={inspectPageCollaborator}
              onOpenConversations={() => setDialog({ kind: "conversations", blockId: null })}
              onOpenConversation={openConversation}
              onResolveConversation={(linkId) => void resolveDiscussion(linkId)}
              onForceResolveConversation={(linkId) => void forceResolveDiscussion(linkId)}
              overlayOpen={showPageDetailsOverlay}
              onCloseOverlay={() => setOverlayDetailsOpen(false)}
            />
          )}
          {(showRecentRailDocked || showRecentRailOverlay) && page && (
            <PageRecentChangesRail
              pageTitle={currentPageTitle}
              feed={recentFeed}
              activeStopId={activeRecentStopId}
              overlayOpen={showRecentRailOverlay}
              onCloseOverlay={() => setRecentNav((cur) => ({ ...cur, listOpen: false }))}
              onShowDetails={showRecentRailDocked ? () => {
                setRecentNav((cur) => ({ ...cur, listOpen: false }));
                if (!desktopDetailsOpen) {
                  setDesktopDetailsOpen(true);
                  writeStoredDesktopChannelDetailsOpen(true);
                }
              } : undefined}
              conversationName={conversationName}
              onSelectStop={selectRecentStopById}
              onInspectRevision={openHistoryAt}
              onOpenConversation={openConversation}
            />
          )}
        </>
      }
      asidePane={docked && renderConversation?.("dock")}
      overlays={
        <>
          {inspectedCursor && (
            <CursorInstancePopover
              channelId={inspectedCursor.channelId}
              point={inspectedCursor.point}
              details={inspectedCursor.details}
              onClose={() => setInspectedCursor(null)}
              {...(inspectedCursor.channelId
                ? { onOpenConversation: () => openConversation(inspectedCursor.channelId!) }
                : {})}
              {...(onOpenAgentTrace && inspectedCursor.channelId
                ? {
                    onOpenTrace: () => onOpenAgentTrace({
                      instanceId: inspectedCursor.details.instanceId,
                      name: inspectedCursor.details.name,
                      channelId: inspectedCursor.channelId!,
                    }),
                  }
                : {})}
              {...(onInterruptAgentInstance
                ? {
                    onInterrupt: () => onInterruptAgentInstance(
                      inspectedCursor.details.name,
                      inspectedCursor.details.instanceId,
                    ),
                  }
                : {})}
              {...(onHandoffAgentInstance
                ? {
                    onHandoff: () => onHandoffAgentInstance(
                      inspectedCursor.details.instanceId,
                      inspectedCursor.details.name,
                    ),
                  }
                : {})}
            />
          )}
          {sessionChanges && mode === "page" && (
            <>
              <PageUndoNotice notice={undoNotice} changes={sessionChanges} onShowChanges={() => setChangesOpen(true)} />
              <PageDialog open={changesOpen} onClose={() => setChangesOpen(false)} id="page-session-changes-title" title="Changes since you opened">
                <PageSessionChangesList list={changeList} changes={sessionChanges} />
              </PageDialog>
            </>
          )}
          {page && (
            <>
              <DeletePageDialog open={dialog === "delete"} title={page.title} hasChildren={hasChildren} onClose={() => setDialog(null)} onDelete={removePage} />
              <ShareDialog open={dialog === "share"} anchor={shareAnchor} onClose={closeShare} canPublish={canMigrate}
                canEdit={canEdit} suggestOnly={page.agentSuggestOnly} rulesPage={page.governance}
                onToggleSuggestOnly={toggleSuggestOnly} onToggleRulesPage={toggleRulesPage}
                readers={spaceId && publicUrl && (
                  <ShareReaders userId={userId ?? "anonymous"} spaceId={spaceId} pageId={page.pageId}
                    pageTitle={page.title} token={token}
                    admin={canMigrate} restricted={restricted} members={members} pageLink={pageLink()}
                    guestLink={`${appAddressOrigin()}${publicUrl}`}
                    publicLink={`${siteAddressOrigin()}${publicUrl}`}
                    publicId={page.publicId} publicSlug={page.publicSlug}
                    published={Boolean(page.publishedAt)}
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
        </>
      }
    >
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {showRecentBar && (
            <PageRecentChangesBar
              feed={recentFeed}
              activeIndex={recentNav.activeIndex}
              listOpen={recentNav.listOpen}
              phone={phone}
              onStep={stepRecentChange}
              onToggleList={() => setRecentNav((cur) => ({ ...cur, listOpen: !cur.listOpen }))}
              onClose={() => setRecentNav((cur) => ({ open: false, auto: false, listOpen: false, activeIndex: 0, triggerSeq: cur.triggerSeq }))}
            />
          )}
          <div className="relative flex min-h-0 min-w-0 flex-1">
          <article ref={measureArticle} className={phone ? "app-mobile-page-article min-h-0 min-w-0 flex-1 overflow-y-auto px-6 pt-3 pb-6"
            : "app-page-article min-h-0 min-w-0 flex-1 overflow-y-auto px-[var(--app-doc-inset,3rem)] pt-5 pb-6"}>
            <div className={PAGE_COLUMN_CLASS_NAME}>
              {notice && <p className={noticeClass("attention", "mb-3 rounded-md px-3 py-2 text-sm")}>{notice}</p>}
              {migration.data?.state === "proposed" && (
                <p className={noticeClass("secondary", "mb-3 flex items-center gap-2 rounded-md px-3 py-2 text-sm")} data-testid="page-migration-notice">
                  <span className="min-w-0 flex-1">A draft moves this Space&apos;s conversations to pages.</span>
                  <Button size="xs" variant="outline" onClick={() => setReviewing(spaceId)}>Review</Button>
                </p>
              )}
              {mode === "history" && page ? (
                <div className={cn("flex gap-6", phone && history.news.length > 0 && "pb-28")}>
                  <div className="relative min-w-0 flex-1">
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
                  {!roomy && history.replay && <PageRewindColumn history={history} compact />}
                  {phone && <PageRewindDock history={history} />}
                </div>
              ) : (
                <div ref={docColumn} className="relative min-w-0">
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
                      <PageDocumentStatic
                        body={document.data.body}
                        testId="page-preview"
                        references={references}
                        mediaUrl={mediaUrl}
                        canEdit={previewCanEdit}
                        onClickProse={capturePreviewClick}
                        focusTarget={activePreviewFocus}
                        onFocusApplied={handlePreviewFocusApplied}
                      />
                    </div>
                  )}
                  {!pending && !drawn && !document.data && !document.isError && (tree.isLoading || document.isLoading || Boolean(page)) && (
                    <PageDocumentSkeleton label="Loading page" />
                  )}
                  <div className={drawn ? undefined : "hidden"}>
                    {session && (
                      <LazyDocumentEditor key={session.doc.guid} session={session} canEdit={canEdit} visible={drawn}
                        pendingCaret={pendingClickCaret} onPendingCaretApplied={clearPendingClickCaret}
                        writeOn={writeOn}
                        {...(coWriter ? { placeholder: onboardingCopy.coWrite.firstLine(coWriter) } : {})}
                        onReady={() => setSessionState((s) => stepPageSession(s, { type: "editor-ready" }))}
                        suggestions={drawn ? waiting.suggestions : null} onSuggestions={setSuggesting}
                        suggestionControl={suggestionControl} actions={sectionActions}
                        onBlocks={(next) => startTransition(() => setEditorBlocks({ session, blocks: next }))}
                        follow={editorFollow} onFollowApplied={handleEditorFollowApplied} onOpenConversation={openConversation} discussions={discussions}
                        programs={programsByName} onProgramsPresent={setHasProgram} onAnswerOpenCard={answerProgramOpenCard} references={references} completion={completion}
                        summons={pageSummons} focusedConversationId={activeConversationId ?? focused} readCard={readCard}
                        onFocusConversation={setFocused} inlineComments={inlineCommentHandlers}
                        onAnchorOffsets={setAnchorTops} cursorPresence={cursorPresence}
                        cursorFace={(state) => {
                          const p = state as PagePresenceState;
                          return p.user ? presentFace(p) : null;
                        }}
                        readGitHubFile={readGitHubFile} mediaUrl={mediaUrl} uploadMedia={uploadMedia}
                        insertMediaRef={insertMediaRef} renameTitleRef={renameTitleRef} onChanges={setSessionChanges}
                        onAgentCursorClick={inspectPageAgentCursor}
                        blame={blame} />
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
                  </div>
                </div>
              )}
            </div>
          </article>
          </div>
        </div>
    </DocumentSurface>
    </InvocationInspectorProvider>
  );
}

type PagesViewProps = Parameters<typeof PagesView>[0];
type PagesOverviewActions = Pick<PageOverviewProps, "channels" | "onMarkDone" | "onOpenSection" | "systemStatus"> & { onLand: () => void };

export function PagesSurface({ overview, ...page }: PagesViewProps & { overview: PagesOverviewActions }) {
  const tree = usePageTree(page.spaceId, page.token);
  const [startedEmpty, setStartedEmpty] = useState<string | null>(null);
  const empty = tree.data?.length === 0 ? page.spaceId : page.selectedPageId ? null : startedEmpty;
  useEffect(() => {
    if (empty !== startedEmpty) setStartedEmpty(empty);
  }, [empty, startedEmpty]);
  const hasPages = tree.data === undefined || tree.data.length > 0;
  const landing = page.layout !== "phone" && page.selectedPageId === null && empty !== page.spaceId && hasPages;
  const land = useRef(overview.onLand);
  useEffect(() => { land.current = overview.onLand; }, [overview.onLand]);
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
      if (event.key !== "Escape") return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, [role='dialog'], [role='menu'], [data-live-block-completion-popover], .app-mention-suggestions")) return;
      const liveEditor = target?.closest("[data-live-block-editor]");
      if (liveEditor) {
        if ((liveEditor.textContent ?? "").trim().length > 0) return;
      } else if (event.defaultPrevented || target?.closest("[contenteditable]")) {
        return;
      }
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
