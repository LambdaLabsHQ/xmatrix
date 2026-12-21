"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { readBundledPageEditsEntry } from "./channel-open-bundle-cache";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { memoryTransclusionRenderMode, type ChannelFrameDependency } from "@xmatrix/core-mbt";
import { pageRichDiffBlocks, type PageMessageEdit, type PageRichDiffEntry } from "@xmatrix/protocol";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { useAuth } from "@/lib/auth-context";
import { useScopedEffect } from "@/lib/lifecycle/use-scope";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { pageDocumentQuery, pageLinksQuery, preloadPageChunks } from "@/components/pages/page-tree-panel";
import { MEMORY_SHEET_CLASS, MemoryActivityBadge } from "./memory-activity-badge";
import { MemoryLiveBlockWindow, useMemoryTransclusionDepth } from "./memory-live-block-window";
import {
  MemoryDiffStats,
  MemoryRichDiffBlock,
  MemoryRichDiffPreviewLine,
} from "./memory-diff-lines";
import { extractEditedMemorySlices, MAX_VISIBLE_EDIT_SLICES } from "./memory-slice-model";
import { sanitizePageChipTitle, usePageReferenceScope } from "./page-reference-chip";
import {
  fetchVersionedMessagePageEdits, heldPageMessageEdits, initialPageEditsFromWiderScope,
  PAGE_EDITS_STALE_MS, pageEditsQueryKey, pageEditsScopeKey, readMessagePageEdits,
  resolveRenderedPageMessageEdits, retryPageEdits, type ConfirmedPageEditsSnapshot,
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
  messageIds: readonly string[], windowContentRevision?: number | null, visitId?: number | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const expectedRevision = windowContentRevision ?? undefined;
  const visitKey = `${user?.id ?? "anonymous"}:${channelId ?? ""}:${visitId ?? ""}`;
  const confirmedEditsRef = useRef<ConfirmedPageEditsSnapshot | undefined>(undefined);
  const bundled = readBundledPageEditsEntry(queryClient, user?.id, channelId, messageIds, expectedRevision);
  const queryKey = pageEditsQueryKey(user?.id ?? "anonymous", channelId ?? "", expectedRevision, messageIds);
  const widerScope = !bundled && user?.id && channelId && token
    ? initialPageEditsFromWiderScope(queryClient, user.id, channelId, expectedRevision, messageIds)
    : undefined;
  const query = useQuery<{ edits?: readonly PageMessageEdit[]; contentRevision?: number | null }>({
    queryKey,
    enabled: Boolean(channelId && token && messageIds.length),
    retry: retryPageEdits,
    staleTime: PAGE_EDITS_STALE_MS,
    ...(expectedRevision !== undefined ? flowLayoutRetention : {}),
    ...(bundled
      ? {
          initialData: { edits: bundled.edits, contentRevision: bundled.contentRevision },
          initialDataUpdatedAt: bundled.receivedAt,
        }
      : widerScope),
    placeholderData: (previous) => {
      const held = heldPageMessageEdits(previous, messageIds);
      return held ? { ...held, contentRevision: previous?.contentRevision ?? null } : undefined;
    },
    queryFn: async ({ signal }) => {
      const result = await fetchVersionedMessagePageEdits({
        expectedRevision,
        signal,
        // Only short-circuit a background revalidation when a genuinely fresh bundle arrived;
        // a >60s versioned bundle already painted Frame 0 via `initialData` and must revalidate via HTTP.
        readBundled: () => {
          const fresh = readBundledPageEditsEntry(queryClient, user?.id, channelId, messageIds, expectedRevision);
          return fresh && Date.now() - fresh.receivedAt < PAGE_EDITS_STALE_MS
            ? { edits: fresh.edits, contentRevision: fresh.contentRevision }
            : undefined;
        },
        fetchHttp: () => readMessagePageEdits(channelId!, messageIds, token!, signal),
      });
      signal.throwIfAborted();
      if (user?.id && channelId && expectedRevision !== undefined && result.contentRevision === expectedRevision
        && Array.isArray(result.edits)) {
        queryClient.setQueryData(pageEditsScopeKey(user.id, channelId), { revision: expectedRevision, messageIds });
      }
      return result;
    },
  });
  const resolved = resolveRenderedPageMessageEdits({
    visitKey,
    expectedRevision,
    messageIds,
    queryData: query.data,
    isPlaceholderData: query.isPlaceholderData,
    heldForVisit: confirmedEditsRef.current,
  });
  confirmedEditsRef.current = resolved.nextHeld;
  const renderedEdits = resolved.edits;
  const pageEditsByMessage = useMemo(() => {
    if (!renderedEdits.length) return NO_EDITS;
    const byMessage = new Map<string, PageMessageEdit[]>();
    for (const edit of renderedEdits) byMessage.set(edit.messageId, [...byMessage.get(edit.messageId) ?? [], edit]);
    return byMessage;
  }, [renderedEdits]);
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
    <div className="app-page-edits mt-1 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-1.5">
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
  // Stay compact by default (1-line header + 1-2 line actual diff preview).
  // Readers can click the preview text or "Live" to open the focused WYSIWYG slice on demand.
  const [liveWindowChoice, setLiveWindowChoice] = useState<boolean | null>(null);
  const [autoEditBlockId, setAutoEditBlockId] = useState<string | null>(null);
  const liveWindowOpen = liveWindowChoice ?? false;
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
      enabled: Boolean(token) && revision > 0, staleTime: Infinity, retry: false,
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
  const cardKey = `${edit.messageId}:${edit.pageId}`;
  const lastEntriesRef = useRef<{ readonly key: string; readonly entries: PageRichDiffEntry[] } | null>(null);
  if (entries?.length) {
    lastEntriesRef.current = { key: cardKey, entries };
  }
  const displayEntries = entries ?? (
    !failed && read.loading && lastEntriesRef.current?.key === cardKey
      ? lastEntriesRef.current.entries
      : null
  );
  const editedSlices = useMemo(
    () => (displayEntries?.length ? extractEditedMemorySlices(displayEntries) : []),
    [displayEntries],
  );
  // Restoring a cached card can warm code and parsed text locally. Opening a
  // live session costs a request per page, so wait for intent in warmPageForOpen.
  useEffect(() => {
    if (!displayEntries?.length) return;
    const warm = () => {
      preloadPageChunks();
      const cached = queryClient.getQueryData<PageDocument>(pageDocumentKey);
      documentSessionPool?.pool.warmParsedDoc(cached?.body ?? latestPage?.body);
    };
    const timer = window.setTimeout(warm, 80);
    return () => window.clearTimeout(timer);
  }, [documentSessionPool, displayEntries?.length, latestPage?.body, pageDocumentKey, queryClient]);
  // A page the reader cannot open, or an edit that changed nothing visible, says nothing. Until
  // its revisions are read the card is not drawn either, so it never shows and then takes itself back.
  if (!failed && read.loading && !displayEntries?.length) return <span hidden data-flow-layout-pending />;
  if (failed || !displayEntries?.length) return null;
  const sections = [...new Set(displayEntries.map((entry) => entry.section))];
  const named = sections.filter(Boolean);
  // A rewritten block counts as one added and one taken out, as a code diff counts it.
  const added = displayEntries.filter((entry) => entry.kind !== "removed").length;
  const removed = displayEntries.filter((entry) => entry.kind !== "added").length;
  // The preview leads with what the page says now; lines only taken out come after, in page order.
  const preview = [...displayEntries.filter((entry) => entry.kind !== "removed"),
    ...displayEntries.filter((entry) => entry.kind === "removed")].slice(0, PREVIEW);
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
  const openLiveSliceForEdit = (blockId: string | null) => {
    if (!canShowLiveWindow || editedSlices.length === 0) return;
    setAutoEditBlockId(blockId ?? primaryBlockId ?? "");
    setLiveWindowChoice(true);
  };
  const previewClamp: 1 | 2 = preview.length === 1 ? 2 : 1;
  return (
    <div
      className={`app-paper-card app-page-edit min-w-0 py-0.5 ${MEMORY_SHEET_CLASS}`}
      data-testid="page-edit-card"
      data-open={open || undefined}
    >
      <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] leading-[1.35]">
        <button
          type="button"
          className={`app-page-edit-head flex min-w-0 flex-1 items-center gap-1.5 p-0 text-left ${btnFocus}`}
          aria-expanded={open}
          aria-controls={body}
          onClick={() => setOpen((was) => !was)}
        >
          <MemoryActivityBadge compactUpdate activity="updated" testId="page-edit-memory-badge" />
          <span className="min-w-0 truncate">
            <span className="app-page-edit-title font-semibold text-foreground">{sanitizePageChipTitle(edit.title)}</span>
            {named.length > 0 && <span className="app-page-edit-sections ml-1 text-muted-foreground">› {named.join(" · ")}</span>}
          </span>
          <MemoryDiffStats added={added} removed={removed} className="ml-0.5" />
          <ChevronDown aria-hidden="true" className={`app-page-edit-chevron size-3 flex-none opacity-55 transition-transform duration-160${open ? " rotate-180" : ""}`} />
        </button>
        <span className="inline-flex shrink-0 items-center gap-2 text-[11.5px]">
          {canShowLiveWindow && editedSlices.length > 0 && (
            <button
              type="button"
              data-testid="page-edit-live-window-toggle"
              aria-expanded={liveWindowOpen}
              className={`p-0 text-muted-foreground hover:text-foreground ${btnFocus}`}
              onClick={() => {
                setAutoEditBlockId(null);
                setLiveWindowChoice(!liveWindowOpen);
              }}
            >
              {liveWindowOpen ? "Hide live" : "Show live"}
            </button>
          )}
          <button
            type="button"
            aria-label="Open page"
            title={`Open ${sanitizePageChipTitle(edit.title)}`}
            className={`app-page-edit-open inline-flex items-center gap-0.5 p-0 text-muted-foreground hover:text-foreground ${btnFocus}`}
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
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </button>
        </span>
      </div>
      <div id={body} className="app-page-edit-body mt-1">
        {open ? sections.map((section) => (
          <section key={section} className="app-page-edit-section">
            {named.length > 1 && section && <p className="app-page-edit-where mt-1 mb-0.5 text-[11.5px] leading-[1.35] text-muted-foreground">{section}</p>}
            {displayEntries.filter((entry) => entry.section === section).map((entry, index) => (
              <MemoryRichDiffBlock key={index} entry={entry} />
            ))}
          </section>
        )) : preview.map((entry, index) => (
          <MemoryRichDiffPreviewLine
            key={index}
            entry={entry}
            clampLines={previewClamp}
            editable={canShowLiveWindow && editedSlices.length > 0}
            onClick={() => openLiveSliceForEdit(entry.blockId ?? null)}
          />
        ))}
        {!open && displayEntries.length > PREVIEW && (
          <button
            type="button"
            className={`app-page-edit-more mt-0.5 p-0 text-[11.5px] text-muted-foreground hover:text-foreground ${btnFocus}`}
            onClick={() => setOpen(true)}
          >
            {displayEntries.length - PREVIEW} more
          </button>
        )}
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
                autoEditOnMount={autoEditBlockId !== null && autoEditBlockId === target.blockId}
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
                className={`self-start px-1 py-0.5 text-[11.5px] font-medium text-muted-foreground hover:text-foreground ${btnFocus}`}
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
