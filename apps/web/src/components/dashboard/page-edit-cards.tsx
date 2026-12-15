"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { readBundledPageEdits } from "./channel-open-bundle-cache";
import { latestChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { memoryTransclusionRenderMode, type ChannelFrameDependency } from "@xmatrix/core-mbt";
import { WEB_PROXY_ROUTES, HUB_ROUTES, pageRichDiffBlocks, type PageMessageEdit, type PageRichDiffEntry } from "@xmatrix/protocol";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { useAuth } from "@/lib/auth-context";
import { useScopedEffect } from "@/lib/lifecycle/use-scope";
import { withAttemptTimeout } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { pageDocumentQuery, pageLinksQuery, preloadPageChunks } from "@/components/pages/page-tree-panel";
import { MEMORY_SHEET_CLASS, MemoryActivityBadge } from "./memory-activity-badge";
import { MemoryLiveBlockWindow, useMemoryTransclusionDepth } from "./memory-live-block-window";
import {
  MemoryChangeResultBanner,
  MemoryDiffStats,
  MemoryRichDiffBlock,
  MemoryRichDiffPreviewLine,
} from "./memory-diff-lines";
import { extractEditedMemorySlices, MAX_VISIBLE_EDIT_SLICES } from "./memory-slice-model";
import { sanitizePageChipTitle, usePageReferenceScope } from "./page-reference-chip";
import {
  fetchVersionedMessagePageEdits, heldPageMessageEdits, initialPageEditsFromWiderScope,
  PAGE_EDITS_STALE_MS, pageEditsQueryKey, pageEditsScopeKey,
} from "./page-message-edits-hold";

/** Where a page opened from: optional return-to-message anchor, focus snippets, or initial view mode. */
export interface PageEditOpening {
  readonly from?: { readonly channelId: string; readonly messageId: string };
  readonly focusTexts?: readonly string[];
  /** When opened from `Memory -> Recent`, land in the vertical recent-changes feed instead of the top of the full document. */
  readonly initialMode?: "changes" | "page";
}

const NO_EDITS = new Map<string, readonly PageMessageEdit[]>();
/** How many changed lines a folded card previews, each on one line. */
const PREVIEW = 2;
const EMPTY_REVISION = { body: "" };
const AUTO_LIVE_WINDOW_WAIT_MS = 1_000;

/**
 * What the Agent messages on screen changed on pages, by message. Re-reads automatically when new Agent
 * messages enter the viewport or when an Agent evolves a live block in place (`channel_message_updated`).
 */
export function useMessagePageEdits(channelId: string | null, token: string | null,
  messageIds: readonly string[], windowContentRevision?: number | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const expectedRevision = typeof windowContentRevision === "number"
    ? windowContentRevision
    : (channelId ? latestChannelContentRevision(channelId) : undefined);
  const bundled = readBundledPageEdits(queryClient, user?.id, channelId, messageIds, expectedRevision);
  const queryKey = pageEditsQueryKey(user?.id ?? "anonymous", channelId ?? "", expectedRevision, messageIds);
  const widerScope = !bundled && user?.id && channelId && token
    ? initialPageEditsFromWiderScope(queryClient, user.id, channelId, expectedRevision, messageIds)
    : undefined;
  const query = useQuery<{ edits?: PageMessageEdit[]; contentRevision?: number | null }>({
    queryKey,
    enabled: Boolean(channelId && token && messageIds.length),
    retry: false,
    staleTime: PAGE_EDITS_STALE_MS,
    ...(expectedRevision !== undefined ? flowLayoutRetention : {}),
    ...(bundled ? { initialData: bundled, initialDataUpdatedAt: Date.now() } : widerScope),
    placeholderData: (previous) => {
      const held = heldPageMessageEdits(previous, messageIds);
      return held ? { ...held, contentRevision: previous?.contentRevision ?? null } : undefined;
    },
    queryFn: async ({ signal }) => {
      const result = await fetchVersionedMessagePageEdits({
        expectedRevision,
        signal,
        readBundled: () => readBundledPageEdits(queryClient, user?.id, channelId, messageIds, expectedRevision),
        fetchHttp: () => withAttemptTimeout(15_000, signal, (attempt) =>
          xmatrixHubRead<{ edits?: PageMessageEdit[]; contentAuthority?: unknown }>({
            method: "POST",
            hubPath: HUB_ROUTES.channel_page_edits(channelId!),
            webUrl: WEB_PROXY_ROUTES.channel_page_edits(channelId!),
            body: { messageIds },
            token: token!,
            signal: attempt,
          })),
      });
      signal.throwIfAborted();
      if (user?.id && channelId && expectedRevision !== undefined && result.contentRevision === expectedRevision
        && Array.isArray(result.edits)) {
        queryClient.setQueryData(pageEditsScopeKey(user.id, channelId), { revision: expectedRevision, messageIds });
      }
      return result;
    },
  });
  const pageEditsByMessage = useMemo(() => {
    if (!query.data?.edits?.length || (expectedRevision !== undefined
      && query.data.contentRevision !== expectedRevision)) return NO_EDITS;
    const byMessage = new Map<string, PageMessageEdit[]>();
    for (const edit of query.data.edits) byMessage.set(edit.messageId, [...byMessage.get(edit.messageId) ?? [], edit]);
    return byMessage;
  }, [expectedRevision, query.data]);
  const pageEditsDependency: ChannelFrameDependency = useMemo(() => {
    if (!channelId || !token || messageIds.length === 0) {
      return { requiredRevision: null, revision: null, covered: true };
    }
    // A failed read does not prove that the required version has no cards.
    const covered = !query.isPlaceholderData && query.data !== undefined;
    const requiredRevision = expectedRevision ?? null;
    const resolvedRevision = query.data?.contentRevision ?? null;
    return {
      requiredRevision,
      revision: covered ? resolvedRevision : null,
      covered,
    };
  }, [channelId, expectedRevision, messageIds.length, query.data, query.isPlaceholderData, token]);
  return {
    pageEditsByMessage, loadingPageEdits: query.isLoading, pageEditsDependency,
    pageEditsFailed: query.isError && !query.data,
    refetchPageEdits: query.refetch,
  };
}

/** The revisions an edit holds as runs that each follow on from the last: one diff per run. */
function editRuns(edit: PageMessageEdit): Array<{ from: number; to: number }> {
  const runs: Array<{ from: number; to: number }> = [];
  for (const { revision, basedOnRevision } of edit.revisions) {
    const base = basedOnRevision ?? revision - 1;
    const last = runs.at(-1);
    if (last && last.to === base) last.to = revision;
    else runs.push({ from: base, to: revision });
  }
  return runs;
}

/**
 * The pages an Agent's message changed, drawn with it as a tool call's result is: one folded card per page. Folded,
 * it names the page and the sections changed, counts the lines added and taken out, and previews two changes each
 * on one line, cut to where the words changed, leading with what the page says now. Unfolded, it renders every
 * changed rich-text block by section, preserving bold, inline code, links, lists, tables, and code blocks.
 * Open shows the page as it is now, at that change.
 */
export function PageEditCards({ edits, channelId, messageId }: {
  edits: readonly PageMessageEdit[]; channelId: string; messageId: string;
}) {
  const scope = usePageReferenceScope();
  if (!scope) return null;
  return (
    <div className="app-page-edits mt-1.5 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-2">
      {edits.map((edit) => (
        <PageEditCard key={edit.pageId} edit={edit} channelId={channelId} spaceId={scope.spaceId} token={scope.token}
          onOpen={(blockId, focusTexts) => scope.onOpenPage(edit.pageId, blockId, {
            from: { channelId, messageId },
            ...(focusTexts?.length ? { focusTexts } : {}),
          })} />
      ))}
    </div>
  );
}

function PageEditCard({ edit, channelId, spaceId, token, onOpen }: {
  edit: PageMessageEdit;
  channelId: string;
  spaceId: string;
  token: string;
  onOpen: (blockId: string | null, focusTexts?: readonly string[]) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const documentSessionPool = useDocumentSessionPool();
  const depth = useMemoryTransclusionDepth();
  const [open, setOpen] = useState(false);
  // Embed focused live Memory slice(s) inline by default for the exact sections changed
  // so readers immediately see and edit only the affected range right inside the Flow.
  const [liveWindowChoice, setLiveWindowChoice] = useState<boolean | null>(null);
  const liveWindowOpen = liveWindowChoice ?? true;
  const [showAllSlices, setShowAllSlices] = useState(false);
  const runs = useMemo(() => editRuns(edit), [edit]);
  const revisions = useMemo(() => [...new Set(runs.flatMap(({ from, to }) => [from, to]))], [runs]);
  const latestRevision = useMemo(() => (revisions.length ? Math.max(...revisions) : 0), [revisions]);
  const read = useQueries({
    queries: revisions.map((revision) => ({
      // Caches the complete `PageDocument` for edit cards and Frame-0 page opening; kept distinct from
      // `"page-document-revision-body"` which caches markdown `string` bodies only.
      queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-document-revision",
        [spaceId, edit.pageId, revision]),
      enabled: revision > 0, staleTime: Infinity, retry: false,
      ...flowLayoutRetention,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        pageApi.read(spaceId, edit.pageId, token, revision, signal).then((result) => result.page),
    })),
    combine: (results) => ({
      pages: results.map((result) => result.data),
      latestPage: results[revisions.indexOf(latestRevision)]?.data ?? null,
      failed: results.some((result) => result.isError),
      loading: results.some((result) => result.isLoading),
    }),
  });
  const { failed, latestPage } = read;
  const userId = user?.id ?? null;
  const pageDocumentKey = useMemo(
    () => xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-document", [spaceId, edit.pageId]),
    [edit.pageId, spaceId, userId],
  );
  // A historical diff is complete on its own. If the optional current
  // document stalls, reveal the complete card with "Show live". A late
  // response must not expand the card or displace the reader's text.
  useScopedEffect("visit", "historical-edit-live-window", (scope) => {
    if (liveWindowChoice !== null || !latestPage || latestRevision >= latestPage.headRevision) return;
    if (queryClient.getQueryData(pageDocumentKey)) return;
    scope.timeout(() => {
      if (!queryClient.getQueryData(pageDocumentKey)) setLiveWindowChoice(false);
    }, AUTO_LIVE_WINDOW_WAIT_MS);
  }, [latestPage, latestRevision, liveWindowChoice, pageDocumentKey, queryClient]);

  const warmPageForOpen = useCallback((immediate = false) => {
    preloadPageChunks();
    documentSessionPool?.prewarmDocument(edit.pageId, immediate ? { immediate: true } : undefined);
    const cached = queryClient.getQueryData<PageDocument>(pageDocumentKey);
    if (cached?.body) {
      documentSessionPool?.pool.warmParsedDoc(cached.body);
    } else if (latestPage?.body) {
      documentSessionPool?.pool.warmParsedDoc(latestPage.body);
      void queryClient.prefetchQuery(pageDocumentQuery(userId, spaceId, edit.pageId, token));
    }
    void queryClient.prefetchQuery(pageLinksQuery(userId, spaceId, edit.pageId, token));
  }, [documentSessionPool, edit.pageId, latestPage, pageDocumentKey, queryClient, spaceId, token, userId]);
  const openPageWithInstantSeed = useCallback((blockId: string | null, focusTexts?: readonly string[]) => {
    preloadPageChunks();
    documentSessionPool?.prewarmDocument(edit.pageId, { immediate: true });
    const cached = queryClient.getQueryData<PageDocument>(pageDocumentKey);
    if (cached?.body) {
      documentSessionPool?.pool.warmParsedDoc(cached.body);
    } else if (latestPage && latestRevision === latestPage.headRevision) {
      // A historical read carries today's headRevision even when its body
      // belongs to an older edit. Only the head can seed the live document.
      queryClient.setQueryData(pageDocumentKey, latestPage, { updatedAt: 0 });
      documentSessionPool?.pool.warmParsedDoc(latestPage.body);
    }
    onOpen(blockId, focusTexts);
  }, [documentSessionPool, edit.pageId, latestPage, latestRevision, onOpen, pageDocumentKey, queryClient]);
  const entries = useMemo<PageRichDiffEntry[] | null>(() => {
    // Before the first revision a page was empty.
    const page = (revision: number) => revision > 0 ? read.pages[revisions.indexOf(revision)] : EMPTY_REVISION;
    const changes: PageRichDiffEntry[] = [];
    for (const { from, to } of runs) {
      const before = page(from);
      const after = page(to);
      if (before?.body === undefined || after?.body === undefined) return null;
      const diff = documentSessionPool
        ? documentSessionPool.pool.getRevisionDiff(before, after, pageRichDiffBlocks)
        : pageRichDiffBlocks(before.body, after.body);
      for (const entry of diff) changes.push(entry);
    }
    return changes;
  }, [documentSessionPool, read.pages, revisions, runs]);
  const editedSlices = useMemo(
    () => (entries?.length ? extractEditedMemorySlices(entries) : []),
    [entries],
  );
  // Warm the PagesSurface + editor chunks & AST lazily once an edit card is on screen so the
  // very first click on "Open page ↗" lands synchronously in milliseconds.
  useEffect(() => {
    if (!entries?.length) return;
    const warm = () => {
      preloadPageChunks();
      const cached = queryClient.getQueryData<PageDocument>(pageDocumentKey);
      documentSessionPool?.pool.warmParsedDoc(cached?.body ?? latestPage?.body);
    };
    const timer = window.setTimeout(warm, 80);
    return () => window.clearTimeout(timer);
  }, [documentSessionPool, entries?.length, latestPage?.body, pageDocumentKey, queryClient]);
  // A page the reader cannot open, or an edit that changed nothing visible, says nothing. Until
  // its revisions are read the card is not drawn either, so it never shows and then takes itself back.
  if (!failed && read.loading) return <span hidden data-flow-layout-pending />;
  if (failed || !entries?.length) return null;
  const sections = [...new Set(entries.map((entry) => entry.section))];
  const named = sections.filter(Boolean);
  // A rewritten block counts as one added and one taken out, as a code diff counts it.
  const added = entries.filter((entry) => entry.kind !== "removed").length;
  const removed = entries.filter((entry) => entry.kind !== "added").length;
  // The preview leads with what the page says now; lines only taken out come after, in page order.
  const preview = [...entries.filter((entry) => entry.kind !== "removed"),
    ...entries.filter((entry) => entry.kind === "removed")].slice(0, PREVIEW);
  const body = `page-edit-${edit.messageId}-${edit.pageId}`;
  const btnFocus = "cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 focus-visible:rounded-[6px]";
  const canShowLiveWindow = memoryTransclusionRenderMode({
    depth,
    isSameContainer: channelId === edit.pageId,
    canReadHome: true,
  }) === "live_window";
  // Prefer the first slice with current (non-removed) lines, matching the card preview & first live slice.
  const primarySlice = editedSlices.find((slice) => slice.hasNonRemoval) ?? editedSlices[0] ?? null;
  const primaryBlockId = primarySlice?.blockId ?? null;
  const primaryFocusTexts = primarySlice?.focusTexts;
  const visibleSlices = showAllSlices ? editedSlices : editedSlices.slice(0, MAX_VISIBLE_EDIT_SLICES);
  const hiddenSliceCount = Math.max(0, editedSlices.length - visibleSlices.length);
  const revisionResult = edit.result ?? latestPage?.revisionInfo?.result ?? null;
  return (
    <div
      className={`app-paper-card app-page-edit min-w-0 pt-2.5 pb-3 ${MEMORY_SHEET_CLASS}`}
      data-testid="page-edit-card"
      data-open={open || undefined}
    >
      <button type="button" className={`app-page-edit-head flex w-full min-w-0 items-center gap-[7px] p-0 text-left text-[14px] leading-[1.4] ${btnFocus}`} aria-expanded={open} aria-controls={body}
        onClick={() => setOpen((was) => !was)}>
        <MemoryActivityBadge compactUpdate activity="updated" testId="page-edit-memory-badge" />
        <span className="min-w-0 text-[13.5px] leading-relaxed [overflow-wrap:anywhere]">
          <span className="app-page-edit-title font-[650]">{sanitizePageChipTitle(edit.title)}</span>
          {named.length > 0 && <span className="app-page-edit-sections ml-1.5 text-muted-foreground">› {named.join(" · ")}</span>}
        </span>
        <MemoryDiffStats added={added} removed={removed} className="ml-auto" />
        <ChevronDown aria-hidden="true" className={`app-page-edit-chevron size-3.5 flex-none opacity-55 transition-transform duration-160${open ? " rotate-180" : ""}`} />
      </button>
      {revisionResult && !open && (
        <MemoryChangeResultBanner result={revisionResult} className="mt-1.5" />
      )}
      <div id={body} className="app-page-edit-body mt-2">
        {open ? sections.map((section) => (
          <section key={section} className="app-page-edit-section">
            {named.length > 1 && section && <p className="app-page-edit-where mt-1.5 mb-0.5 text-[12px] leading-[1.4] text-muted-foreground">{section}</p>}
            {entries.filter((entry) => entry.section === section).map((entry, index) => (
              <MemoryRichDiffBlock key={index} entry={entry} />
            ))}
          </section>
        )) : preview.map((entry, index) => (
          <MemoryRichDiffPreviewLine key={index} entry={entry} />
        ))}
        <p className="app-page-edit-foot mt-0.5 flex items-center justify-between text-[12.5px]">
          {!open && entries.length > PREVIEW
            ? <button type="button" className={`app-page-edit-more p-0 text-muted-foreground hover:text-foreground ${btnFocus}`} onClick={() => setOpen(true)}>{entries.length - PREVIEW} more</button>
            : <span />}
          <span className="inline-flex items-center gap-3">
            {canShowLiveWindow && editedSlices.length > 0 && (
              <button
                type="button"
                data-testid="page-edit-live-window-toggle"
                aria-expanded={liveWindowOpen}
                className={`p-0 text-muted-foreground hover:text-foreground ${btnFocus}`}
                onClick={() => setLiveWindowChoice(!liveWindowOpen)}
              >
                {liveWindowOpen ? "Hide live" : "Show live"}
              </button>
            )}
            <button
              type="button"
              className={`app-page-edit-open inline-flex items-center gap-[3px] p-0 font-semibold text-foreground hover:underline hover:underline-offset-[0.2em] ${btnFocus}`}
              onPointerEnter={(event) => {
                if (event.pointerType !== "touch") warmPageForOpen(false);
              }}
              onPointerLeave={() => documentSessionPool?.cancelPrewarm(edit.pageId)}
              onFocus={() => warmPageForOpen(false)}
              onPointerDown={(event) => {
                if (event.pointerType !== "touch" && event.button === 0) warmPageForOpen(true);
              }}
              onClick={() => openPageWithInstantSeed(primaryBlockId, primaryFocusTexts)}
            >
              Open page <ArrowUpRight aria-hidden="true" className="size-[13px]" />
            </button>
          </span>
        </p>
        {liveWindowOpen && canShowLiveWindow && visibleSlices.length > 0 && (
          <div data-testid="page-edit-memory-slices" className="mt-1.5 flex flex-col gap-1.5">
            {visibleSlices.map((target) => (
              <MemoryLiveBlockWindow
                key={target.blockId || "__preamble__"}
                spaceId={spaceId}
                hostContainerId={channelId}
                pageId={edit.pageId}
                pageTitle={edit.title}
                blockId={target.blockId}
                sectionTitle={target.sectionTitle}
                focusTexts={target.focusTexts}
                allowPreamble={target.blockId === ""}
                skipEmptyBody={!target.hasNonRemoval}
                hideWhenUnavailable
                embeddedInEditCard
                collapsible
                token={token}
                onOpenPage={(_targetPageId, targetBlockId, targetFocusTexts) =>
                  openPageWithInstantSeed(targetBlockId ?? null, targetFocusTexts ?? target.focusTexts)}
              />
            ))}
            {hiddenSliceCount > 0 && (
              <button
                type="button"
                data-testid="page-edit-more-slices"
                onClick={() => setShowAllSlices(true)}
                className={`self-start px-1 py-0.5 text-[12px] font-medium text-muted-foreground hover:text-foreground ${btnFocus}`}
              >
                +{hiddenSliceCount} more edited {hiddenSliceCount === 1 ? "section" : "sections"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
