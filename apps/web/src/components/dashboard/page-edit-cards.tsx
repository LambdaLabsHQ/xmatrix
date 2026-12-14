"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { readBundledPageEdits } from "./channel-open-bundle-cache";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { memoryTransclusionRenderMode } from "@xmatrix/core-mbt";
import { WEB_PROXY_ROUTES, HUB_ROUTES, pageEditGlimpses, type PageEditGlimpse, type PageEditSegment, type PageMessageEdit } from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import { useScopedEffect } from "@/lib/lifecycle/use-scope";
import { withAttemptTimeout } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { pageDocumentQuery, pageLinksQuery, preloadPageChunks } from "@/components/pages/page-tree-panel";
import { MemoryActivityBadge } from "./memory-activity-badge";
import { MemoryLiveBlockWindow, useMemoryTransclusionDepth } from "./memory-live-block-window";
import {
  MEMORY_DIFF_LINE_CLASS,
  MemoryChangeResultBanner,
  MemoryDiffLine,
  MemoryDiffSegments,
  MemoryDiffStats,
} from "./memory-diff-lines";
import { extractEditedMemorySlices, MAX_VISIBLE_EDIT_SLICES } from "./memory-slice-model";
import { sanitizePageChipTitle, usePageReferenceScope } from "./page-reference-chip";
import { heldPageMessageEdits } from "./page-message-edits-hold";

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
const AUTO_LIVE_WINDOW_WAIT_MS = 1_000;

/**
 * What the Agent messages on screen changed on pages, by message. Re-reads automatically when new Agent
 * messages enter the viewport or when an Agent evolves a live block in place (`channel_message_updated`).
 */
export function useMessagePageEdits(channelId: string | null, token: string | null,
  messageIds: readonly string[]) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const bundled = readBundledPageEdits(queryClient, user?.id, channelId, messageIds);
  const query = useQuery<{ edits?: PageMessageEdit[] }>({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-message-edits",
      [channelId ?? "", ...messageIds]),
    enabled: Boolean(channelId && token && messageIds.length),
    retry: false,
    staleTime: 60_000,
    ...(bundled ? { initialData: bundled, initialDataUpdatedAt: Date.now() } : {}),
    placeholderData: (previous) => heldPageMessageEdits(previous, messageIds),
    queryFn: ({ signal }) => {
      const freshBundled = readBundledPageEdits(queryClient, user?.id, channelId, messageIds);
      if (freshBundled) return freshBundled;
      return withAttemptTimeout(15_000, signal, (attempt) => xmatrixHubRead<{ edits?: PageMessageEdit[] }>({ method: "POST",
        hubPath: HUB_ROUTES.channel_page_edits(channelId!), webUrl: WEB_PROXY_ROUTES.channel_page_edits(channelId!),
        body: { messageIds }, token: token!, signal: attempt }));
    },
  });
  const pageEditsByMessage = useMemo(() => {
    if (!query.data?.edits?.length) return NO_EDITS;
    const byMessage = new Map<string, PageMessageEdit[]>();
    for (const edit of query.data.edits) byMessage.set(edit.messageId, [...byMessage.get(edit.messageId) ?? [], edit]);
    return byMessage;
  }, [query.data]);
  return { pageEditsByMessage, loadingPageEdits: query.isLoading };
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

/** The words before a line's first change that a one-line preview keeps, so the change itself stays in view. */
const LEAD = 28;

/** A changed line cut to its change: a long unchanged start keeps only the words just before what changed. */
function clippedSegments(glimpse: PageEditGlimpse): PageEditSegment[] {
  const [first, ...rest] = glimpse.segments;
  if (!first || first.change || first.text.length <= LEAD || !rest.length) return glimpse.segments;
  const tail = first.text.slice(-LEAD);
  const word = tail.search(/\s/u);
  return [{ text: `…${word > 0 ? tail.slice(word) : tail}` }, ...rest];
}

/** Renders a changed line in xMatrix's paper-printed green/red diff palette. */
function Segments({ segments, lineKind }: { segments: readonly PageEditSegment[]; lineKind?: PageEditGlimpse["kind"] }) {
  return <MemoryDiffSegments segments={segments} lineKind={lineKind} />;
}

/**
 * The pages an Agent's message changed, drawn with it as a tool call's result is: one folded card per page. Folded,
 * it names the page and the sections changed, counts the lines added and taken out, and previews two changes each
 * on one line, cut to where the words changed, leading with what the page says now. Unfolded, it lists every change
 * by section, new words underlined and words taken out struck through, as History marks what a version changed.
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
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        pageApi.read(spaceId, edit.pageId, token, revision, signal).then((result) => result.page),
    })),
    combine: (results) => ({
      bodies: results.map((result) => result.data?.body),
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
  const glimpses = useMemo<PageEditGlimpse[] | null>(() => {
    // Before the first revision a page was empty.
    const body = (revision: number) => revision > 0 ? read.bodies[revisions.indexOf(revision)] : "";
    if (runs.some(({ from, to }) => body(from) === undefined || body(to) === undefined)) return null;
    return runs.flatMap(({ from, to }) => pageEditGlimpses(body(from)!, body(to)!));
  }, [read.bodies, revisions, runs]);
  const editedSlices = useMemo(
    () => (glimpses?.length ? extractEditedMemorySlices(glimpses) : []),
    [glimpses],
  );
  // Warm the PagesSurface + editor chunks & AST lazily once an edit card is on screen so the
  // very first click on "Open page ↗" lands synchronously in milliseconds.
  useEffect(() => {
    if (!glimpses?.length) return;
    const warm = () => {
      preloadPageChunks();
      const cached = queryClient.getQueryData<PageDocument>(pageDocumentKey);
      documentSessionPool?.pool.warmParsedDoc(cached?.body ?? latestPage?.body);
    };
    const timer = window.setTimeout(warm, 80);
    return () => window.clearTimeout(timer);
  }, [documentSessionPool, glimpses?.length, latestPage?.body, pageDocumentKey, queryClient]);
  // A page the reader cannot open, or an edit that changed only how the text is written, says nothing. Until
  // its revisions are read the card is not drawn either, so it never shows and then takes itself back.
  if (!failed && read.loading) return <span hidden data-flow-layout-pending />;
  if (failed || !glimpses?.length) return null;
  const sections = [...new Set(glimpses.map((glimpse) => glimpse.section))];
  const named = sections.filter(Boolean);
  // A rewritten line counts as one line taken out and one added, as a code diff counts it.
  const added = glimpses.filter((glimpse) => glimpse.kind !== "removed").length;
  const removed = glimpses.filter((glimpse) => glimpse.kind !== "added").length;
  // The preview leads with what the page says now; lines only taken out come after, in page order.
  const preview = [...glimpses.filter((glimpse) => glimpse.kind !== "removed"),
    ...glimpses.filter((glimpse) => glimpse.kind === "removed")].slice(0, PREVIEW);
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
      className="app-paper-card app-page-edit rounded-[10px] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_13%,var(--app-panel-paper,oklch(0.976_0.005_85)))] px-3.5 pt-2.5 pb-3 md:px-4"
      data-testid="page-edit-card"
      data-open={open || undefined}
    >
      <button type="button" className={`app-page-edit-head flex w-full min-w-0 items-center gap-[7px] p-0 text-left text-[14px] leading-[1.4] ${btnFocus}`} aria-expanded={open} aria-controls={body}
        onClick={() => setOpen((was) => !was)}>
        <MemoryActivityBadge activity="updated" testId="page-edit-memory-badge" />
        <span className="app-page-edit-title max-w-[60%] flex-none truncate text-[13.5px] font-[650]">{sanitizePageChipTitle(edit.title)}</span>
        {named.length > 0 && <span className="app-page-edit-sections min-w-0 truncate text-[12.5px] text-muted-foreground">› {named.join(" · ")}</span>}
        <MemoryDiffStats added={added} removed={removed} className="ml-auto" />
        <ChevronDown aria-hidden="true" className={`app-page-edit-chevron size-3.5 flex-none opacity-55 transition-transform duration-160${open ? " rotate-180" : ""}`} />
      </button>
      {revisionResult && (
        <MemoryChangeResultBanner result={revisionResult} className="mt-1.5" />
      )}
      <div id={body} className="app-page-edit-body mt-2">
        {open ? sections.map((section) => (
          <section key={section} className="app-page-edit-section">
            {named.length > 1 && section && <p className="app-page-edit-where mt-1.5 mb-0.5 text-[12px] leading-[1.4] text-muted-foreground">{section}</p>}
            {glimpses.filter((glimpse) => glimpse.section === section).map((glimpse, index) => (
              <MemoryDiffLine key={index} glimpse={glimpse} />
            ))}
          </section>
        )) : preview.map((glimpse, index) => (
          <p key={index} className={MEMORY_DIFF_LINE_CLASS} data-kind={glimpse.kind} data-clipped="">
            <Segments segments={clippedSegments(glimpse)} lineKind={glimpse.kind} />
          </p>
        ))}
        <p className="app-page-edit-foot mt-0.5 flex items-center justify-between text-[12.5px]">
          {!open && glimpses.length > PREVIEW
            ? <button type="button" className={`app-page-edit-more p-0 text-muted-foreground hover:text-foreground ${btnFocus}`} onClick={() => setOpen(true)}>{glimpses.length - PREVIEW} more</button>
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
