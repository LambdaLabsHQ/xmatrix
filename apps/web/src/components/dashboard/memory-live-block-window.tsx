"use client";

import { pageReferenceSnapshot } from "./page-reference-snapshot";
import { usePageReferenceSummary } from "./use-page-reference-summary";
import { currentPageDocumentQuery } from "@/lib/pages/page-document-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, ChevronDown, FileDiff, FileText, Lock, X } from "lucide-react";
import {
  channelBlockRevealPolicy,
  memoryTransclusionEditAuthority,
  memoryTransclusionSliceMode,
  memoryTransclusionUnplaceEffect,
} from "@xmatrix/core-mbt";
import { pageRichDiffBlocks, type PageRichDiffEntry } from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { blockPlacementsApi, type PlacedMemoryBlock } from "@/lib/pages/block-placements-client";
import { statusInkClass } from "@/components/ui/status-tone";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { DocumentComposeContext } from "./document-block-controls";
import {
  createDocumentBlockFoldStore,
  DocumentBlockFoldProvider,
  type DocumentBlockFoldStore,
} from "@/components/document/block-fold-store";
import type { InlineRowCursorDescriptor } from "./channel-attention-projection";
import { PageCollaborativeCursor } from "@/components/pages/collaborative-cursor";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { pageLinksQuery, preloadPageChunks } from "@/components/pages/page-tree-panel";
import { pageRecentDiffBaselinePrefetchOptions } from "@/components/pages/page-recent-changes";
import {
  LazyLiveBlockEditor,
  preloadLiveBlockEditor,
  useLiveBlockEditorReady,
  type LiveBlockCaretTarget,
  type LiveBlockCommitMeta,
} from "./lazy-live-block-editor";
import {
  armPointerDownEditIntent,
  captureDiffReadCaretAnchor,
  captureReadCaretAnchor,
  resolveClickEditCaretTarget,
  hasNonEmptyDocumentSelection,
  isInlineEditBypassTarget,
} from "./live-block-dom-helpers";
import { captureTableScrollOffsets } from "./live-block-node-views";
import { readTaskEdit, rememberTaskPress, type TaskCheckboxEdit } from "./task-checkbox-edit";
import {
  MemoryDiffStats,
  MemoryRichDiffBlock,
} from "./memory-diff-lines";
import { shouldAwaitRevisionSummary } from "./memory-diff-model";
import { MEMORY_SHEET_CLASS, MemoryActivityBadge } from "./memory-activity-badge";
import {
  isLatestRevisionAuthoredInFlow,
  memoryActivityPresentation,
  resolveMemoryWindowActivity,
  resolveMemoryWindowDefaultDiff,
  type MemoryActivityReader,
  type MemoryWindowActivity,
} from "./memory-activity-model";
import { RichMessageContent } from "./workspace-shell-rich-message";
import {
  advanceMemorySliceAfterSave,
  buildMemorySliceSavePayload,
  compactMemoryPreviewText,
  createMemorySliceSaveQueue,
  extractMemorySectionSlice,
  findMemoryProseBlockRange,
  formatMemorySectionForSave,
  reconcileMemorySliceAgainstServerBody,
  resolveMemoryDiffFocusTexts,
  stripRedundantLeadingHeading,
  type MemorySectionSlice,
  type MemorySliceSaveQueue,
} from "./memory-slice-model";

export {
  advanceMemorySliceAfterSave,
  buildMemorySliceSavePayload,
  extractMemorySectionSlice,
  formatMemorySectionForSave,
  stripRedundantLeadingHeading,
  type MemorySectionSlice,
};

const MemoryTransclusionDepthContext = createContext<number>(0);

export function MemoryTransclusionDepthProvider({
  depth,
  children,
}: {
  depth: number;
  children: ReactNode;
}) {
  return (
    <MemoryTransclusionDepthContext.Provider value={depth}>
      {children}
    </MemoryTransclusionDepthContext.Provider>
  );
}

export function useMemoryTransclusionDepth(): number {
  return useContext(MemoryTransclusionDepthContext);
}

/** Line wrapping depends on the reading column, font and script, not the character count. */
function MemoryPreview({
  children, compact, moreLabel, onExpand, className,
}: {
  readonly children: ReactNode;
  readonly compact: boolean;
  readonly moreLabel?: string;
  readonly onExpand: () => void;
  readonly className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    if (!compact || moreLabel || !ref.current) return;
    const previews = Array.from(ref.current.querySelectorAll<HTMLElement>("[data-memory-clamp]"));
    const measure = () => setClipped(previews.some((el) =>
      el.dataset.memoryClamp === "excerpt" || el.scrollHeight > el.clientHeight + 1,
    ));
    measure();
    const observer = new ResizeObserver(measure);
    for (const preview of previews) observer.observe(preview);
    return () => observer.disconnect();
  }, [children, compact, moreLabel]);

  return (
    <div ref={ref} className={className}>
      {children}
      {compact && (moreLabel || clipped) && (
        <button
          type="button"
          data-testid="memory-live-window-expand"
          data-inline-edit-bypass="true"
          onClick={onExpand}
          className="mt-0.5 cursor-pointer p-0 text-[11.5px] text-muted-foreground hover:text-foreground"
        >
          {moreLabel ?? "Show more"}
        </button>
      )}
    </div>
  );
}

export interface MemoryLiveBlockWindowProps {
  readonly spaceId: string;
  readonly hostContainerId: string;
  readonly pageId: string;
  readonly pageTitle?: string;
  readonly blockId?: string | null;
  readonly sectionTitle?: string | null;
  /** Changed/relevant line snippets used to center the slice inside a long section. */
  readonly focusTexts?: readonly string[];
  /** Permits slicing a depth-0 preamble when `blockId === ""` (never dumps full page). */
  readonly allowPreamble?: boolean;
  /** Skips rendering if the matched section has only a heading with no body content. */
  readonly skipEmptyBody?: boolean;
  readonly token: string;
  /** When backed by a Phase 4 placed block (`data.container_blocks`), pass it here. */
  readonly placedBlock?: PlacedMemoryBlock | null;
  readonly canWriteHost?: boolean;
  readonly onOpenPage: (pageId: string, blockId?: string | null, focusTexts?: readonly string[]) => void;
  /** Closes/collapses an inline window, or detaches a placed block (`unplace`) without deleting Memory truth. */
  readonly onClose?: () => void;
  /** Unlinks a linked Memory page from this Flow (Memory page stays intact). */
  readonly onUnlink?: () => void;
  readonly unlinkPending?: boolean;
  /** Allows collapsing the embedded Memory slice down to its header bar. */
  readonly collapsible?: boolean;
  /** When true, hides silently instead of rendering an unavailable banner if the Memory slice cannot be resolved. */
  readonly hideWhenUnavailable?: boolean;
  /** Streamlined chrome when grouped inside a PageEditCard. */
  readonly embeddedInEditCard?: boolean;
  /** Starts as a high-density 2-line preview inside Flows and expands on demand or click-to-edit. */
  readonly compactByDefault?: boolean;
  /** Enters direct WYSIWYG edit mode as soon as the slice resolves (e.g. clicking a PageEditCard preview). */
  readonly autoEditOnMount?: boolean;
  /** Reader-facing Memory interaction kind (e.g. updated, read, referenced, linked). */
  readonly activity?: MemoryWindowActivity | null;
  /** Deduplicated Agent readers attributed to this Memory slice when `activity === "read"`. */
  readonly readers?: readonly MemoryActivityReader[];
  /** Live Agent cursors currently focused on this Memory page/section from the host Flow. */
  readonly activeCursors?: readonly InlineRowCursorDescriptor[];
  readonly className?: string;
}

interface ActiveEditDocSession {
  body: string;
  headRevision: number;
  slice: MemorySectionSlice;
}

interface FrozenEditSnapshot {
  readonly editKey: string;
  readonly draftId: string;
  readonly initialBody: string;
  readonly slice: MemorySectionSlice;
  readonly pageBody: string | null;
  readonly pageRevision: number | null;
  readonly headingStrippedForDisplay: boolean;
}

/**
 * Interactive, strictly scoped WYSIWYG Live Transclusion paper slip for a Memory section inside a Flow:
 * - Enforces Z3-proved Depth = 1 truncation, no self-reference, and NO whole-page fallback
 *   (`memoryTransclusionSliceMode` + `memorySliceFocusWindow`).
 * - Bounded and non-scrolling inside the Flow (no nested `overflow-y-auto` scroll trap), rendered
 *   as a flat paper slip with optional latest-revision proofreader diff.
 * - Click directly anywhere on the prose to edit in place with the exact same WYSIWYG ProseMirror
 *   `LiveBlockEditor` used by Channel blocks (0px jump, Typora shortcuts, auto-save on pause/blur/⌘+Enter),
 *   saving losslessly to Memory truth and synchronously waking the host Flow's Agent.
 */
export function MemoryLiveBlockWindow({
  spaceId,
  hostContainerId,
  pageId,
  pageTitle,
  blockId = null,
  sectionTitle = null,
  focusTexts,
  allowPreamble = false,
  skipEmptyBody = false,
  token,
  placedBlock = null,
  canWriteHost = true,
  onOpenPage,
  onClose,
  onUnlink,
  unlinkPending = false,
  collapsible = false,
  hideWhenUnavailable = false,
  embeddedInEditCard = false,
  compactByDefault = false,
  autoEditOnMount = false,
  activity = null,
  readers,
  activeCursors,
  className,
}: MemoryLiveBlockWindowProps) {
  const depth = useMemoryTransclusionDepth();
  const composeContext = useContext(DocumentComposeContext);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const identity = { userId: user?.id ?? "anonymous" };
  const editorChunkReady = useLiveBlockEditorReady();
  const documentSessionPool = useDocumentSessionPool();
  const pageBodyRef = useRef<string | null>(null);
  const warmFullPage = useCallback((immediate = false) => {
    preloadPageChunks();
    documentSessionPool?.prewarmDocument(pageId, immediate ? { immediate: true } : undefined);
    documentSessionPool?.pool.warmParsedDoc(pageBodyRef.current);
    void queryClient.prefetchQuery(pageLinksQuery(user?.id ?? null, spaceId, pageId, token));
  }, [documentSessionPool, pageId, queryClient, spaceId, token, user?.id]);
  const openFullPrewarmProps = useMemo(() => ({
    onPointerEnter: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType !== "touch") warmFullPage(false);
    },
    onPointerLeave: () => documentSessionPool?.cancelPrewarm(pageId),
    onFocus: () => warmFullPage(false),
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType !== "touch" && event.button === 0) warmFullPage(true);
    },
  }), [documentSessionPool, pageId, warmFullPage]);

  const [editing, setEditing] = useState(false);
  const [sliceConflict, setSliceConflict] = useState(false);
  const sessionConflictRef = useRef(false);
  const editSessionSeqRef = useRef(0);
  const [activeEditSnapshot, setActiveEditSnapshot] = useState<FrozenEditSnapshot | null>(null);
  const activeEditSnapshotRef = useRef<FrozenEditSnapshot | null>(null);
  const pendingOpenEditKeyRef = useRef<string | null>(null);
  const [editCaret, setEditCaret] = useState<LiveBlockCaretTarget | undefined>(undefined);
  const [editSeed, setEditSeed] = useState(0);
  const [diffOverride, setDiffOverride] = useState<boolean | null>(null);
  const [clickedFocusTexts, setClickedFocusTexts] = useState<readonly string[] | null>(null);
  const clickedFocusTextsRef = useRef<readonly string[] | null>(null);
  clickedFocusTextsRef.current = clickedFocusTexts;
  const [justSavedLocally, setJustSavedLocally] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [expanded, setExpanded] = useState(() => !compactByDefault || autoEditOnMount);
  const targetKey = `${pageId}:${blockId ?? ""}`;
  const [optimisticOverlay, setOptimisticOverlay] = useState<{
    readonly key: string;
    readonly body: string;
  } | null>(null);
  const optimisticBody = optimisticOverlay?.key === targetKey ? optimisticOverlay.body : null;
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDiffOverride(null);
    setClickedFocusTexts(null);
    setJustSavedLocally(false);
    setExpanded(!compactByDefault || autoEditOnMount);
    setOptimisticOverlay((current) => (current && current.key !== targetKey ? null : current));
  }, [autoEditOnMount, compactByDefault, pageId, blockId, targetKey]);

  const savedNoticeTimerRef = useRef<number | null>(null);
  const tableScrollOffsetsRef = useRef<readonly number[] | null>(null);
  const blockFoldStoreRef = useRef<DocumentBlockFoldStore | null>(null);
  if (!blockFoldStoreRef.current) {
    blockFoldStoreRef.current = createDocumentBlockFoldStore();
  }
  const blockFoldStore = blockFoldStoreRef.current;
  const sessionDocRef = useRef<ActiveEditDocSession | null>(null);
  const placedVersionRef = useRef<number>(placedBlock?.entityVersion ?? 1);
  const lastCommittedVisibleRef = useRef<string>("");

  useEffect(() => {
    if (placedBlock) {
      placedVersionRef.current = placedBlock.entityVersion;
    }
  }, [placedBlock]);

  useEffect(() => () => {
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
      savedNoticeTimerRef.current = null;
    }
  }, []);

  const summary = usePageReferenceSummary(user?.id, spaceId, pageId);
  const pageQuery = useQuery<PageDocument, Error, PageDocument | undefined>({
    ...currentPageDocumentQuery(identity, spaceId, pageId, token),
    enabled: Boolean(spaceId && pageId && token && !placedBlock),
    // A recently cached body can predate the opening bundle. Keep the shared
    // document intact for its other readers, but do not measure that old text.
    staleTime: (query) => pageReferenceSnapshot(query.state.data, summary).document ? 15_000 : 0,
    select: (doc) => pageReferenceSnapshot(doc, summary).document,
    retry: false,
    refetchInterval: (query) => {
      const doc = query.state.data;
      const expectedActivity: MemoryWindowActivity = embeddedInEditCard
        ? "live"
        : justSavedLocally || activity === "updated" || isLatestRevisionAuthoredInFlow(doc?.revisionInfo, hostContainerId)
          ? "updated"
          : (activity ?? "linked");
      return shouldAwaitRevisionSummary(doc, expectedActivity) ? 6_000 : false;
    },
  });

  const headRevision = pageQuery.data?.headRevision ?? null;
  const previousRevision = !embeddedInEditCard && !placedBlock && headRevision && headRevision > 1
    ? headRevision - 1
    : null;
  const latestRevisionInHostFlow = !embeddedInEditCard && !placedBlock && isLatestRevisionAuthoredInFlow(
    pageQuery.data?.revisionInfo,
    hostContainerId,
  );
  const wantsAutoDiffFetch = activity === "updated" || justSavedLocally || latestRevisionInHostFlow;
  const previousPageQuery = useQuery({
    ...pageRecentDiffBaselinePrefetchOptions(user?.id ?? null, spaceId, pageId, token, previousRevision ?? 0),
    enabled: Boolean(
      previousRevision &&
      spaceId &&
      pageId &&
      token &&
      !collapsed &&
      !editing &&
      (diffOverride === true || (diffOverride === null && wantsAutoDiffFetch)),
    ),
  });

  const isSameContainer = hostContainerId === pageId;
  const canReadHome = placedBlock ? true : !pageQuery.isError;

  const targetSectionId = blockId && blockId.length > 0 ? blockId : null;
  const previousBody = typeof previousPageQuery.data === "string" ? previousPageQuery.data : null;
  const currentBody = typeof pageQuery.data?.body === "string" ? pageQuery.data.body : null;
  const latestDiff = useMemo<{ entries: readonly PageRichDiffEntry[]; scopedToSection: boolean } | null>(() => {
    if (currentBody === null || previousBody === null) return null;
    const all = pageRichDiffBlocks(previousBody, currentBody);
    if (targetSectionId) {
      const inSection = all.filter((entry) => entry.blockId === targetSectionId);
      if (inSection.length > 0) return { entries: inSection, scopedToSection: true };
    }
    return { entries: all, scopedToSection: false };
  }, [currentBody, previousBody, targetSectionId]);

  const diffFocusTexts = useMemo<readonly string[] | undefined>(
    () => (latestDiff && (!targetSectionId || latestDiff.scopedToSection)
      ? resolveMemoryDiffFocusTexts(latestDiff.entries, targetSectionId)
      : undefined),
    [latestDiff, targetSectionId],
  );
  const effectiveFocusTexts = clickedFocusTexts ?? (focusTexts?.length ? focusTexts : diffFocusTexts);

  const resolvedTitle = pageQuery.data?.title || pageTitle || "Memory";
  const slice = useMemo<MemorySectionSlice | null>(() => {
    if (placedBlock) {
      const trimmed = placedBlock.body.trimEnd();
      const firstLine = trimmed.split("\n", 1)[0] ?? "";
      const headingLine = /^ {0,3}#{1,6}(?:[ \t]|$)/u.test(firstLine) ? firstLine : null;
      const derivedSection = headingLine
        ? headingLine.replace(/^ {0,3}#{1,6}\s*/u, "").trim()
        : sectionTitle || placedBlock.headingSlug;
      return {
        sectionId: placedBlock.headingSlug ?? blockId,
        sectionTitle: derivedSection || null,
        headingLine,
        headingIncludedInEdit: Boolean(headingLine),
        markdown: trimmed,
        editableMarkdown: trimmed,
        sectionStart: 0,
        sectionEnd: trimmed.length,
        sliceStart: 0,
        sliceEnd: trimmed.length,
        omittedBefore: 0,
        omittedAfter: 0,
        isPartialPage: true,
        isEmptyBody: false,
      };
    }
    if (!pageQuery.data) return null;
    return extractMemorySectionSlice(pageQuery.data.body, blockId, {
      focusTexts: effectiveFocusTexts,
      allowPreamble,
    });
  }, [allowPreamble, blockId, effectiveFocusTexts, pageQuery.data, placedBlock, sectionTitle]);

  const resolvedSectionTitle = slice?.sectionTitle || sectionTitle;
  const openTargetBlock = slice?.sectionId ?? (blockId || null);
  pageBodyRef.current = pageQuery.data?.body ?? null;
  useEffect(() => {
    if (!pageQuery.data?.body) return;
    const timer = window.setTimeout(() => {
      preloadPageChunks();
      documentSessionPool?.pool.warmParsedDoc(pageQuery.data?.body);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [documentSessionPool, pageQuery.data?.body]);

  const rawMarkdown = optimisticBody ?? slice?.markdown ?? "";
  const displayMarkdown = useMemo(
    () => (slice ? stripRedundantLeadingHeading(rawMarkdown, resolvedTitle, resolvedSectionTitle) : ""),
    [rawMarkdown, resolvedSectionTitle, resolvedTitle, slice],
  );
  const headingStrippedForDisplay = Boolean(slice && displayMarkdown !== rawMarkdown);

  // Once the query refreshes to match our optimistic slice, clear the local optimistic override.
  useEffect(() => {
    if (!editing && optimisticBody !== null && slice && slice.editableMarkdown.trimEnd() === optimisticBody.trimEnd()) {
      setOptimisticOverlay(null);
    }
  }, [editing, optimisticBody, slice]);

  const loadingPage = !placedBlock && pageQuery.isFetching && !pageQuery.data;
  const hasScopedSlice = Boolean(placedBlock || slice);
  const sliceMode = memoryTransclusionSliceMode({
    depth,
    isSameContainer,
    canReadHome,
    hasScopedSlice: loadingPage ? Boolean(blockId !== null && (blockId !== "" || allowPreamble)) : hasScopedSlice,
  });

  const canEditHome = placedBlock ? placedBlock.canEditContent : Boolean(pageQuery.data?.canEdit);
  const agentSuggestOnly = Boolean(pageQuery.data?.agentSuggestOnly);
  const editAuthority = memoryTransclusionEditAuthority({
    canEditHome,
    isAgent: false,
    agentSuggestOnly,
  });
  const unplaceEffect = memoryTransclusionUnplaceEffect({
    isHomeContainer: isSameContainer,
    canWriteHost: placedBlock ? placedBlock.canMoveOrUnplace && canWriteHost : canWriteHost,
  });

  const preloadEditor = useCallback(() => {
    if (editAuthority === "direct_edit") {
      void preloadLiveBlockEditor();
    }
  }, [editAuthority]);

  // Preload LiveBlockEditor eagerly for editable Memory slices so first click enters WYSIWYG with zero delay.
  useEffect(() => {
    if (editAuthority === "direct_edit" && sliceMode === "live_slice") {
      void preloadLiveBlockEditor();
    }
  }, [editAuthority, sliceMode]);

  const showSavedFlash = useCallback(() => {
    setSavedNotice(true);
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
    }
    savedNoticeTimerRef.current = window.setTimeout(() => {
      savedNoticeTimerRef.current = null;
      setSavedNotice(false);
    }, 2500);
  }, []);

  const restoreHeadingIfStripped = useCallback((
    visibleText: string,
    activeSlice: MemorySectionSlice,
    strippedOverride?: boolean,
  ): string => {
    const normalized = visibleText.replace(/\r\n?/gu, "\n").trimEnd();
    const isStripped = strippedOverride ?? activeEditSnapshotRef.current?.headingStrippedForDisplay ?? headingStrippedForDisplay;
    if (!isStripped || !activeSlice.headingLine) return normalized;
    return formatMemorySectionForSave(activeSlice.headingLine, normalized).trimEnd();
  }, [headingStrippedForDisplay]);

  const saveGenerationRef = useRef(0);
  const saveMutationRef = useRef<((draft: string) => Promise<void>) | null>(null);
  const saveQueueRef = useRef<MemorySliceSaveQueue | null>(null);
  if (!saveQueueRef.current) {
    saveQueueRef.current = createMemorySliceSaveQueue(async (draft) => {
      if (saveMutationRef.current) {
        await saveMutationRef.current(draft);
      }
    });
  }

  const saveMutation = useMutation({
    mutationFn: async (input: { readonly draft: string; readonly gen: number }) => {
      const nextVisibleDraft = input.draft;
      const frozenSlice = activeEditSnapshotRef.current?.slice ?? slice;
      if (placedBlock) {
        const fullDraft = frozenSlice ? restoreHeadingIfStripped(nextVisibleDraft, frozenSlice) : nextVisibleDraft;
        const expectedVersion = placedVersionRef.current;
        const result = await blockPlacementsApi.edit(spaceId, hostContainerId, placedBlock.blockId, token, {
          body: fullDraft,
          expectedVersion,
        });
        if (typeof result.entityVersion === "number") {
          placedVersionRef.current = result.entityVersion;
        }
        return { kind: "placed" as const, gen: input.gen, nextVisibleDraft, fullDraft, result };
      }

      if (sessionConflictRef.current) {
        throw new Error("This Memory section changed elsewhere. Reload before editing again.");
      }
      const frozenSnap = activeEditSnapshotRef.current;
      let activeSession = sessionDocRef.current;
      if (!activeSession && pageQuery.data && frozenSlice) {
        if (frozenSnap?.pageBody != null && frozenSnap.pageBody !== pageQuery.data.body) {
          const rebased = reconcileMemorySliceAgainstServerBody(
            pageQuery.data.body,
            frozenSnap.pageBody,
            frozenSlice,
          );
          if (!rebased) {
            sessionConflictRef.current = true;
            setSliceConflict(true);
            throw new Error("This Memory section changed elsewhere. Reload before editing again.");
          }
          activeSession = {
            body: pageQuery.data.body,
            headRevision: pageQuery.data.headRevision,
            slice: rebased,
          };
        } else {
          activeSession = {
            body: pageQuery.data.body,
            headRevision: pageQuery.data.headRevision,
            slice: frozenSlice,
          };
        }
      }
      if (!activeSession) throw new Error("Memory slice is not loaded yet");

      const fullDraft = restoreHeadingIfStripped(nextVisibleDraft, activeSession.slice);
      const { payload, nextPageBody, nextSlice } = advanceMemorySliceAfterSave(
        activeSession.body,
        activeSession.slice,
        fullDraft,
      );
      const result = await pageApi.editSection(spaceId, pageId, token, {
        baseRevision: activeSession.headRevision,
        body: payload.body,
        ...(payload.sectionId ? { sectionId: payload.sectionId } : {}),
        conversationIds: [hostContainerId],
      });

      const nextRevision = result.page?.headRevision ?? result.headRevision ?? result.revision ?? (activeSession.headRevision + 1);
      const updatedBody = result.page?.body ?? nextPageBody;
      if (sessionDocRef.current) {
        const reconciledSlice = reconcileMemorySliceAgainstServerBody(updatedBody, nextPageBody, nextSlice);
        if (reconciledSlice) {
          sessionDocRef.current = {
            body: updatedBody,
            headRevision: nextRevision,
            slice: reconciledSlice,
          };
        } else {
          // Never fall back to stale numeric offsets on a subsequent save after concurrent divergence.
          sessionDocRef.current = null;
          sessionConflictRef.current = true;
          setSliceConflict(true);
        }
      }
      return { kind: "page" as const, gen: input.gen, nextVisibleDraft, fullDraft, result, updatedBody, nextRevision };
    },
    onSuccess: async (outcome) => {
      lastCommittedVisibleRef.current = outcome.nextVisibleDraft;
      if (outcome.kind === "page") {
        const pageKey = xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]);
        queryClient.setQueryData<PageDocument | undefined>(pageKey, (prev) => {
          const incomingRev = outcome.result.page?.headRevision ?? outcome.nextRevision;
          if (prev && incomingRev < prev.headRevision) return prev;
          return outcome.result.page
            ? outcome.result.page
            : prev
              ? { ...prev, body: outcome.updatedBody, headRevision: outcome.nextRevision }
              : prev;
        });
      }
      if (clickedFocusTextsRef.current) {
        const nextFocusLines = outcome.nextVisibleDraft
          .split(/\r?\n/u)
          .map((line) => line.trim())
          .filter((line) => line.length >= 3);
        if (nextFocusLines.length > 0) {
          const middle = nextFocusLines[Math.floor(nextFocusLines.length / 2)]!;
          setClickedFocusTexts([middle]);
        }
      }
      setDiffOverride(false);
      setJustSavedLocally(true);
      showSavedFlash();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]) }),
        queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "page-tree", [spaceId]) }),
        queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "container-blocks", [spaceId, hostContainerId]) }),
      ]);
      // Clear overlay only if no newer save has been queued since this save started.
      if (saveGenerationRef.current === outcome.gen && !saveQueueRef.current?.hasPending) {
        setOptimisticOverlay((current) => (current?.key === targetKey ? null : current));
      }
    },
    onError: (_error, variables) => {
      if (saveGenerationRef.current === variables.gen && !saveQueueRef.current?.hasPending) {
        setOptimisticOverlay((current) => (current?.key === targetKey ? null : current));
      }
    },
  });
  saveMutationRef.current = async (draft: string) => {
    const gen = ++saveGenerationRef.current;
    await saveMutation.mutateAsync({ draft, gen });
  };

  const unplaceMutation = useMutation({
    mutationFn: async () => {
      if (!placedBlock) return;
      await blockPlacementsApi.unplace(spaceId, hostContainerId, placedBlock.blockId, token);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: xmatrixQueryKeys.domain(identity, "container-blocks", [spaceId, hostContainerId]),
      });
      onClose?.();
    },
  });

  const sectionDiffState: "unknown" | "scoped" | "unscoped" = previousBody === null
    ? "unknown"
    : !slice?.sectionId || latestDiff?.scopedToSection
      ? "scoped"
      : "unscoped";

  const effectiveActivity = resolveMemoryWindowActivity({
    embeddedInEditCard,
    placedBlock: Boolean(placedBlock),
    justSavedLocally,
    explicitActivity: activity,
    hostContainerId,
    revisionInfo: pageQuery.data?.revisionInfo ?? null,
    sectionDiffState,
  });

  const diffLoadedEmpty = Boolean(previousBody !== null && (!latestDiff || latestDiff.entries.length === 0));
  const rawDiffOpen = resolveMemoryWindowDefaultDiff({
    embeddedInEditCard,
    placedBlock: Boolean(placedBlock),
    previousRevision,
    editing,
    userOverride: diffOverride,
    activity: effectiveActivity,
    diffLoadFailed: previousPageQuery.isError,
    diffLoadedEmpty,
    sectionDiffState,
  });
  // Z3-proved per-block reveal isolation: when the region bundle already hydrated
  // both `page-document` and `previousPageQuery`, this window paints directly in
  // its final prose/diff state on Frame 0. Once revealed at `headRevision`, a late
  // `previousPageQuery` resolution under the same revision never rewrites prose into
  // diff in place unless the reader clicks Diff or a real new page revision arrives.
  const revealSnapshotRef = useRef<{
    key: string;
    revealed: boolean;
    revealedRevision: number;
    frozenDiffOpen: boolean;
  }>({ key: targetKey, revealed: false, revealedRevision: 0, frozenDiffOpen: false });
  if (revealSnapshotRef.current.key !== targetKey) {
    revealSnapshotRef.current = { key: targetKey, revealed: false, revealedRevision: 0, frozenDiffOpen: false };
  }
  const incomingRevision = headRevision ?? (placedBlock?.entityVersion ?? 0);
  const diffDepsNeeded = Boolean(previousRevision !== null && diffOverride === null && wantsAutoDiffFetch);
  const diffDepsReady = !diffDepsNeeded || previousBody !== null;
  const revealDecision = channelBlockRevealPolicy({
    alreadyRevealed: revealSnapshotRef.current.revealed,
    layoutDepsReady: Boolean((placedBlock || pageQuery.data) && diffDepsReady),
    depFailedOrTimedOut: Boolean(pageQuery.isError || (diffDepsNeeded && previousPageQuery.isError)),
    isCollapsedDetail: collapsed || !diffDepsNeeded,
    revealedBlockVersion: revealSnapshotRef.current.revealedRevision,
    incomingBlockVersion: incomingRevision,
    revealedStreamProgress: 0,
    incomingStreamProgress: 0,
    isManualRetry: diffOverride !== null || editing,
  });
  if (revealDecision.allowLayoutMutation && (placedBlock || pageQuery.data)) {
    revealSnapshotRef.current = {
      key: targetKey,
      revealed: revealDecision.nextRevealed,
      revealedRevision: incomingRevision,
      frozenDiffOpen: rawDiffOpen,
    };
  }
  const diffOpen = diffOverride !== null || editing
    ? rawDiffOpen
    : revealSnapshotRef.current.revealed
      ? revealSnapshotRef.current.frozenDiffOpen
      : (diffDepsReady ? rawDiffOpen : false);

  const diffAddedCount = latestDiff ? latestDiff.entries.filter((entry) => entry.kind !== "removed").length : 0;
  const diffRemovedCount = latestDiff ? latestDiff.entries.filter((entry) => entry.kind !== "added").length : 0;

  const prepareEditSession = useCallback((
    editKey: string,
    sliceOverride?: MemorySectionSlice | null,
  ): FrozenEditSnapshot | null => {
    const targetSlice = sliceOverride ?? slice;
    if (!targetSlice) return null;
    const targetRaw = sliceOverride ? targetSlice.markdown : rawMarkdown;
    const targetSection = targetSlice.sectionTitle || sectionTitle;
    const targetDisplay = sliceOverride
      ? stripRedundantLeadingHeading(targetRaw, resolvedTitle, targetSection)
      : displayMarkdown;
    const targetHeadingStripped = sliceOverride ? targetDisplay !== targetRaw : headingStrippedForDisplay;
    setSavedNotice(false);
    sessionConflictRef.current = false;
    setSliceConflict(false);
    editSessionSeqRef.current += 1;
    saveMutation.reset();
    lastCommittedVisibleRef.current = targetDisplay;
    sessionDocRef.current = !placedBlock && pageQuery.data
      ? { body: pageQuery.data.body, headRevision: pageQuery.data.headRevision, slice: targetSlice }
      : null;
    const frozen: FrozenEditSnapshot = {
      editKey,
      draftId: `memory-slice:${hostContainerId}:${pageId}:${openTargetBlock ?? "__preamble__"}`,
      initialBody: targetDisplay,
      slice: targetSlice,
      pageBody: !placedBlock && pageQuery.data ? pageQuery.data.body : null,
      pageRevision: !placedBlock && pageQuery.data ? pageQuery.data.headRevision : null,
      headingStrippedForDisplay: targetHeadingStripped,
    };
    activeEditSnapshotRef.current = frozen;
    setActiveEditSnapshot(frozen);
    return frozen;
  }, [displayMarkdown, headingStrippedForDisplay, hostContainerId, openTargetBlock, pageId, pageQuery.data, placedBlock, rawMarkdown, resolvedTitle, saveMutation, sectionTitle, slice]);

  const openInlineEdit = useCallback((
    caret?: LiveBlockCaretTarget,
    sliceOverride?: MemorySectionSlice | null,
  ) => {
    const targetSlice = sliceOverride ?? slice;
    if (editAuthority !== "direct_edit" || !targetSlice) return;
    void preloadLiveBlockEditor();
    setCollapsed(false);
    setExpanded(true);
    setDiffOverride(false);
    const nextSeed = editSeed + 1;
    const nextEditKey = `memory-slice:${pageId}:${openTargetBlock ?? "__preamble__"}:${nextSeed}`;
    const frozen = prepareEditSession(nextEditKey, sliceOverride);
    if (!frozen) return;
    pendingOpenEditKeyRef.current = nextEditKey;
    setActiveEditSnapshot(frozen);
    setEditCaret(caret);
    setEditSeed(nextSeed);
    setEditing(true);
  }, [editAuthority, editSeed, openTargetBlock, pageId, prepareEditSession, slice]);

  const memoryEditIntentKey = `memory:${hostContainerId}:${pageId}:${blockId ?? ""}`;
  const memoryDiffEditIntentKey = `memory-diff:${hostContainerId}:${pageId}:${blockId ?? ""}`;
  const canDirectEditDiff = editAuthority === "direct_edit" && Boolean(slice) && sectionDiffState === "scoped";

  const resolveDiffClickTarget = useCallback((target: EventTarget | null) => {
    if (!(target instanceof Element) || !slice) return null;
    const editableBlock = target.closest<HTMLElement>("[data-memory-diff-editable='true']");
    if (!editableBlock) return null;
    const rawIdx = editableBlock.dataset.memoryDiffEntryIndex;
    const entryIndex = rawIdx !== undefined ? Number(rawIdx) : Number.NaN;
    const clickedEntry = Number.isInteger(entryIndex) && latestDiff?.entries[entryIndex]
      ? latestDiff.entries[entryIndex]!
      : null;
    const entryFocusTexts = latestDiff && clickedEntry
      ? (resolveMemoryDiffFocusTexts(latestDiff.entries, targetSectionId, entryIndex) ?? effectiveFocusTexts)
      : effectiveFocusTexts;
    const targetSlice = (!placedBlock && currentBody && entryFocusTexts?.length)
      ? (extractMemorySectionSlice(currentBody, blockId, { focusTexts: entryFocusTexts, allowPreamble }) ?? slice)
      : slice;
    const targetRaw = targetSlice === slice ? rawMarkdown : targetSlice.markdown;
    const targetDisplayMarkdown = stripRedundantLeadingHeading(
      targetRaw,
      resolvedTitle,
      targetSlice.sectionTitle || sectionTitle,
    );
    const blockRange = clickedEntry?.plainText
      ? findMemoryProseBlockRange(targetDisplayMarkdown, clickedEntry.plainText)
      : null;
    return {
      editableBlock,
      entryFocusTexts,
      targetSlice,
      targetDisplayMarkdown,
      blockRange,
    };
  }, [allowPreamble, blockId, currentBody, effectiveFocusTexts, latestDiff, placedBlock, rawMarkdown, resolvedTitle, sectionTitle, slice, targetSectionId]);

  const autoEditTriggeredRef = useRef(false);
  useEffect(() => {
    if (!autoEditOnMount || autoEditTriggeredRef.current) return;
    if (editAuthority !== "direct_edit" || !slice) return;
    autoEditTriggeredRef.current = true;
    openInlineEdit();
  }, [autoEditOnMount, editAuthority, openInlineEdit, slice]);

  const handleDiffPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (!canDirectEditDiff || editing || event.button !== 0) return;
    if (isInlineEditBypassTarget(event.target)) return;
    const resolved = resolveDiffClickTarget(event.target);
    if (!resolved) return;
    const anchor = captureDiffReadCaretAnchor(
      resolved.editableBlock,
      resolved.targetDisplayMarkdown,
      event.clientX,
      event.clientY,
      resolved.blockRange,
    );
    armPointerDownEditIntent({
      targetKey: memoryDiffEditIntentKey,
      anchor,
      clientX: event.clientX,
      clientY: event.clientY,
    }, event.currentTarget.ownerDocument);
  }, [canDirectEditDiff, editing, memoryDiffEditIntentKey, resolveDiffClickTarget]);

  const handleDiffClick = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (!canDirectEditDiff || editing || event.button !== 0) return;
    if (isInlineEditBypassTarget(event.target) || hasNonEmptyDocumentSelection()) {
      return;
    }
    const resolved = resolveDiffClickTarget(event.target);
    if (!resolved) return;
    const resolution = resolveClickEditCaretTarget(
      memoryDiffEditIntentKey,
      resolved.editableBlock,
      resolved.targetDisplayMarkdown,
      event.clientX,
      event.clientY,
      (el, md, x, y) => captureDiffReadCaretAnchor(el, md, x, y, resolved.blockRange),
    );
    if (resolution.action === "abort") return;

    tableScrollOffsetsRef.current = captureTableScrollOffsets(resolved.editableBlock);
    if (resolved.entryFocusTexts?.length) {
      setClickedFocusTexts(resolved.entryFocusTexts);
    }
    openInlineEdit(resolution.caret, resolved.targetSlice);
  }, [canDirectEditDiff, editing, memoryDiffEditIntentKey, openInlineEdit, resolveDiffClickTarget]);

  const isCompact = Boolean(compactByDefault && !expanded && !editing);
  const handleBodyPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (editAuthority !== "direct_edit" || editing || !slice || event.button !== 0) return;
    rememberTaskPress(event.target, displayMarkdown);
    if (isInlineEditBypassTarget(event.target)) return;
    // A compact preview flattens Markdown and omits text. Its coordinates
    // cannot locate a caret in the full document, but the press still owns the tap.
    const anchor = isCompact ? null : captureReadCaretAnchor(event.currentTarget, displayMarkdown, event.clientX, event.clientY);
    armPointerDownEditIntent({
      targetKey: memoryEditIntentKey,
      anchor,
      clientX: event.clientX,
      clientY: event.clientY,
    }, event.currentTarget.ownerDocument);
  }, [displayMarkdown, editAuthority, editing, isCompact, memoryEditIntentKey, slice]);

  const commitTaskEdit = useCallback((edit: TaskCheckboxEdit) => {
    if (editAuthority !== "direct_edit" || !slice || edit.baseBody !== displayMarkdown) return;
    // Serialize through saveQueueRef without clobbering an in-flight sessionDocRef revision.
    setOptimisticOverlay({ key: targetKey, body: restoreHeadingIfStripped(edit.body, slice) });
    void saveQueueRef.current?.enqueue(edit.body).catch(() => undefined);
  }, [displayMarkdown, editAuthority, restoreHeadingIfStripped, slice, targetKey]);

  const handleBodyClick = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (editAuthority !== "direct_edit" || editing || !slice || event.button !== 0) return;

    const taskBox = event.target instanceof Element ? event.target.closest("[data-task-checkbox]") : null;
    if (taskBox) {
      event.preventDefault();
      const edit = readTaskEdit(taskBox, displayMarkdown, displayMarkdown);
      if (edit) commitTaskEdit(edit);
      return;
    }

    if (isInlineEditBypassTarget(event.target) || hasNonEmptyDocumentSelection()) {
      return;
    }

    const resolution = resolveClickEditCaretTarget(
      memoryEditIntentKey,
      event.currentTarget,
      displayMarkdown,
      event.clientX,
      event.clientY,
    );
    if (resolution.action === "abort") return;

    tableScrollOffsetsRef.current = captureTableScrollOffsets(event.currentTarget);
    openInlineEdit(isCompact ? undefined : resolution.caret);
  }, [commitTaskEdit, displayMarkdown, editAuthority, editing, isCompact, memoryEditIntentKey, openInlineEdit, slice]);

  const handleLiveFocusChange = useCallback((focused: boolean) => {
    setEditing(focused);
    if (!focused) {
      if (!saveQueueRef.current?.hasPending && !saveMutation.isPending) {
        pendingOpenEditKeyRef.current = null;
        sessionDocRef.current = null;
        activeEditSnapshotRef.current = null;
        setActiveEditSnapshot(null);
      }
      return;
    }
    editSessionSeqRef.current += 1;
    setDiffOverride(false);
    if (
      pendingOpenEditKeyRef.current
      && activeEditSnapshotRef.current?.editKey === pendingOpenEditKeyRef.current
    ) {
      pendingOpenEditKeyRef.current = null;
      return;
    }
    prepareEditSession(`memory-slice:${pageId}:${openTargetBlock ?? "__preamble__"}`);
  }, [openTargetBlock, pageId, prepareEditSession, saveMutation.isPending]);

  const handleLiveCommit = useCallback(async (body: string, meta: LiveBlockCommitMeta) => {
    // Skip mid-sentence keepup ticks so Memory history only records coherent pause/blur/shortcut edits
    // and every saved edit wakes the host Flow's Agent cleanly.
    if (meta.reason === "keepup") return;

    const commitSessionSeq = editSessionSeqRef.current;
    const normalized = body.replace(/\r\n?/gu, "\n").trimEnd();
    const prevNormalized = lastCommittedVisibleRef.current.replace(/\r\n?/gu, "\n").trimEnd();
    const shouldExit =
      meta.reason !== "pause" &&
      meta.reason !== "navigate" &&
      !meta.keepOpen;

    if (normalized !== prevNormalized) {
      const frozenSlice = activeEditSnapshotRef.current?.slice ?? slice;
      if (frozenSlice) {
        setOptimisticOverlay({ key: targetKey, body: restoreHeadingIfStripped(normalized, frozenSlice) });
      }
      // Serialized through the coalescing FIFO queue so pause + blur saves never race.
      // On failure the rejected promise keeps the editor open and onError clears the overlay.
      await saveQueueRef.current?.enqueue(normalized);
      lastCommittedVisibleRef.current = normalized;
    }

    if (shouldExit && editSessionSeqRef.current === commitSessionSeq) {
      pendingOpenEditKeyRef.current = null;
      sessionDocRef.current = null;
      activeEditSnapshotRef.current = null;
      setActiveEditSnapshot(null);
      setEditing(false);
    }
  }, [restoreHeadingIfStripped, slice, targetKey]);

  const handleLiveCancel = useCallback(() => {
    editSessionSeqRef.current += 1;
    sessionConflictRef.current = false;
    setSliceConflict(false);
    pendingOpenEditKeyRef.current = null;
    sessionDocRef.current = null;
    activeEditSnapshotRef.current = null;
    setActiveEditSnapshot(null);
    setEditing(false);
  }, []);

  if (sliceMode === "unavailable") {
    if (hideWhenUnavailable) return null;
    return (
      <div
        data-testid="memory-live-window-unavailable"
        onClick={(event) => event.stopPropagation()}
        className={cn(
          "rounded-[10px] bg-[color-mix(in_oklch,var(--foreground)_3.5%,var(--app-panel-paper,oklch(0.976_0.005_85)))] px-3.5 py-2.5 text-xs text-muted-foreground",
          className,
        )}
      >
        Memory block unavailable or restricted.
      </div>
    );
  }

  if (!placedBlock && !loadingPage && !slice) {
    if (hideWhenUnavailable) return null;
  }

  if (skipEmptyBody && slice?.isEmptyBody) {
    return null;
  }

  // Z3-proved Depth = 1 truncation, cycle protection, and NO whole-page dump:
  // nested, self-referencing, or unscoped/missing targets stay compact flat paper tags.
  if (sliceMode === "chip_only") {
    if (hideWhenUnavailable && !hasScopedSlice && depth === 0 && !isSameContainer) {
      return null;
    }
    return (
      <button
        type="button"
        data-testid="memory-live-window-chip"
        onClick={(event) => {
          event.stopPropagation();
          onOpenPage(pageId, openTargetBlock, effectiveFocusTexts);
        }}
        className={cn(
          "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-[6px] bg-[color-mix(in_oklch,var(--foreground)_5.5%,transparent)] px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--foreground)_9%,transparent)]",
          className,
        )}
      >
        <FileText aria-hidden="true" className="size-3 shrink-0 text-[var(--m-ink-attention,var(--accent))]" />
        <span className="text-[11px] font-semibold text-[var(--m-ink-attention,var(--accent))]">
          {memoryActivityPresentation(effectiveActivity).chipPrefix}
        </span>
        <span className="truncate">{resolvedTitle}</span>
        {resolvedSectionTitle && <span className="truncate text-muted-foreground">› {resolvedSectionTitle}</span>}
        <ArrowUpRight aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
      </button>
    );
  }

  const compactPreview = isCompact && slice ? compactMemoryPreviewText(displayMarkdown) : null;
  // A compact preview can flatten markup or omit text. Only a lossless
  // window has an exact starting offset in this revision of the Page.
  const exactSource = !placedBlock && slice && currentBody && optimisticBody === null
    && displayMarkdown && slice.editableMarkdown.endsWith(displayMarkdown)
    && (!compactPreview || compactPreview.text === displayMarkdown)
    ? slice.sliceStart + slice.editableMarkdown.length - displayMarkdown.length : undefined;
  const sourceAttributes = {
    "data-document-source": pageId,
    "data-document-section": targetSectionId ?? "",
    "data-document-space": spaceId,
    "data-document-revision": incomingRevision,
    "data-document-start": exactSource,
    "data-document-length": displayMarkdown.length,
  };
  const compactDiffLimit = 2;
  const isFocusedExcerpt = Boolean(slice && (slice.omittedBefore > 0 || slice.omittedAfter > 0));
  const showFooter = Boolean(!isCompact && slice && !diffOpen && slice.omittedAfter > 0);
  const showLiveEditor = editAuthority === "direct_edit" && editorChunkReady && !isCompact;
  const iconButtonClass =
    "inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-40";

  return (
    <section
      aria-label={`Memory window ${resolvedTitle}${resolvedSectionTitle ? ` › ${resolvedSectionTitle}` : ""}`}
      data-testid="memory-live-window"
      data-memory-embed="true"
      data-flow-layout-pending={loadingPage || (diffDepsNeeded && previousPageQuery.isLoading) || undefined}
      data-memory-slice="true"
      data-memory-activity={effectiveActivity}
      data-memory-live-cursor={activeCursors?.length ? "true" : undefined}
      data-page-id={pageId}
      data-block-id={openTargetBlock ?? undefined}
      data-slice-truncated={isFocusedExcerpt ? "true" : undefined}
      onClick={(event) => event.stopPropagation()}
      onPointerEnter={preloadEditor}
      className={cn(
        "app-paper-card app-memory-live-window w-full min-w-0",
        embeddedInEditCard
          ? "mt-1.5 border-t border-[color-mix(in_oklch,var(--foreground)_10%,transparent)] pt-1.5"
          : cn("mt-1.5 py-0.5", MEMORY_SHEET_CLASS),
        className,
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 text-[12.5px] leading-[1.35]">
        <button
          type="button"
          data-testid="memory-live-window-breadcrumb"
          title={`Open full Memory page: ${resolvedTitle}${resolvedSectionTitle ? ` › ${resolvedSectionTitle}` : ""}`}
          {...openFullPrewarmProps}
          onClick={() => onOpenPage(pageId, openTargetBlock, effectiveFocusTexts)}
          className="group/crumb flex min-w-0 flex-[1_1_11rem] cursor-pointer items-center gap-1.5 text-left text-foreground focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <MemoryActivityBadge
            compactUpdate
            activity={effectiveActivity}
            readers={effectiveActivity === "read" ? readers : undefined}
            testId="memory-live-window-badge"
          />
          <span className="min-w-0 truncate text-[12.5px]">
            <span className="font-semibold group-hover/crumb:underline group-hover/crumb:underline-offset-2">{resolvedTitle}</span>
            {resolvedSectionTitle && resolvedSectionTitle !== resolvedTitle && <span className="ml-1 text-muted-foreground">› {resolvedSectionTitle}</span>}
          </span>
          <ArrowUpRight
            aria-hidden="true"
            className="size-3 shrink-0 text-muted-foreground/75 transition-colors group-hover/crumb:text-foreground"
          />
        </button>

        {activeCursors && activeCursors.length > 0 && (
          <span
            data-testid="memory-live-window-cursors"
            className="inline-flex flex-wrap items-center gap-1"
          >
            {activeCursors.map((cursor) => (
              <PageCollaborativeCursor
                key={`${cursor.actorKind}:${cursor.actorId}`}
                actorKey={`${cursor.actorKind}:${cursor.actorId}`}
                blockId={`memory:${pageId}:${openTargetBlock ?? ""}`}
                color={cursor.color}
                actorKind={cursor.actorKind}
                label={cursor.label}
                statusText={cursor.verbText}
                face={cursor.face}
                liveInstanceId={cursor.liveInstanceId}
                live
              />
            ))}
          </span>
        )}

        <div className="flex shrink-0 items-center gap-1">
          {saveMutation.isPending && (
            <span data-testid="memory-live-window-saving" className="px-1 text-[11.5px] text-muted-foreground">
              Saving…
            </span>
          )}
          {!saveMutation.isPending && savedNotice && (
            <span data-testid="memory-live-window-saved" className={statusInkClass("settled", "inline-flex items-center gap-1 text-[11.5px] font-medium")}>
              <Check className="size-3" aria-hidden="true" />
              Saved to Memory
            </span>
          )}
          {(diffOpen || effectiveActivity === "updated") && latestDiff && (diffAddedCount > 0 || diffRemovedCount > 0) && (
            <MemoryDiffStats added={diffAddedCount} removed={diffRemovedCount} className="mr-0.5" />
          )}
          {previousRevision !== null && slice && (
            <button
              type="button"
              data-testid="memory-live-window-diff-toggle"
              aria-pressed={diffOpen}
              aria-hidden={editing || undefined}
              tabIndex={editing ? -1 : undefined}
              title={diffOpen ? "Show live editable section" : "Show latest revision diff"}
              onClick={() => {
                if (editing) return;
                setCollapsed(false);
                setDiffOverride(!diffOpen);
              }}
              className={cn(
                "inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition-colors md:min-h-0 md:py-0.5",
                diffOpen
                  ? "bg-foreground/[0.08] text-foreground"
                  : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
                editing && "invisible pointer-events-none",
              )}
            >
              <FileDiff className="size-3" aria-hidden="true" />
              Diff
            </button>
          )}
          {diffOpen && previousRevision !== null && (
            <span className="hidden px-0.5 text-[11px] tabular-nums text-muted-foreground/75 sm:inline">
              r{previousRevision} → r{headRevision}
            </span>
          )}
          {!diffOpen && pageQuery.data && (
            <span className="hidden px-0.5 text-[11px] tabular-nums text-muted-foreground/75 sm:inline">r{pageQuery.data.headRevision}</span>
          )}
          {editAuthority === "read_only" && slice && (
            <span
              data-testid="memory-live-window-readonly"
              className="inline-flex items-center gap-1 px-1 text-[11.5px] text-muted-foreground"
            >
              <Lock className="size-3" aria-hidden="true" />
              Read-only
            </span>
          )}
          {collapsible && (
            <button
              type="button"
              data-testid="memory-live-window-collapse"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand Memory slice" : "Collapse Memory slice"}
              title={collapsed ? "Expand Memory slice" : "Collapse Memory slice"}
              onClick={() => {
                setCollapsed((was) => {
                  const next = !was;
                  if (next) setEditing(false);
                  return next;
                });
              }}
              className={iconButtonClass}
            >
              <ChevronDown
                aria-hidden="true"
                className={cn("size-3.5 transition-transform duration-150", collapsed ? "-rotate-90" : "")}
              />
            </button>
          )}
          {placedBlock && unplaceEffect === "remove_window_only" && (
            <button
              type="button"
              data-testid="memory-live-window-unplace"
              title="Remove slice from this flow (Memory page stays intact)"
              aria-label="Remove slice from this flow"
              disabled={unplaceMutation.isPending}
              onClick={() => unplaceMutation.mutate()}
              className={iconButtonClass}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
          {!placedBlock && !embeddedInEditCard && onUnlink && (
            <button
              type="button"
              data-testid="memory-live-window-unlink"
              title={`Unlink ${resolvedTitle} from this flow`}
              aria-label={`Unlink ${resolvedTitle}`}
              disabled={unlinkPending}
              onClick={onUnlink}
              className={iconButtonClass}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
          {!placedBlock && !embeddedInEditCard && !onUnlink && onClose && (
            <button
              type="button"
              data-testid="memory-live-window-close"
              title="Close live slice"
              aria-label="Close live slice"
              onClick={onClose}
              className={iconButtonClass}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {!collapsed && (
        <div>
          {loadingPage ? (
            <div className="space-y-1.5 pt-1.5" aria-busy="true" aria-label="Loading live Memory section">
              <span className="app-skeleton-bar block h-3.5 w-3/4 rounded-sm" />
              <span className="app-skeleton-bar block h-3.5 w-1/2 rounded-sm" />
            </div>
          ) : diffOpen && previousRevision !== null ? (
            <div
              className="overflow-x-clip pt-1"
              data-testid="memory-live-window-diff"
              data-coeditable-block={canDirectEditDiff ? "true" : undefined}
              onPointerDown={canDirectEditDiff ? handleDiffPointerDown : undefined}
              onClick={canDirectEditDiff ? handleDiffClick : undefined}
            >
              {previousPageQuery.isLoading ? (
                <div className="space-y-1.5" aria-busy="true" aria-label="Loading latest revision diff">
                  <span className="app-skeleton-bar block h-3.5 w-4/5 rounded-sm" />
                  <span className="app-skeleton-bar block h-3.5 w-3/5 rounded-sm" />
                </div>
              ) : previousPageQuery.isError ? (
                <p className="text-xs text-muted-foreground">
                  Could not load diff for r{previousRevision} → r{headRevision}.
                </p>
              ) : latestDiff && latestDiff.entries.length > 0 ? (
                <MemoryPreview
                  compact={isCompact}
                  moreLabel={latestDiff.entries.length > compactDiffLimit
                    ? `Show all ${latestDiff.entries.length} changes`
                    : undefined}
                  onExpand={() => setExpanded(true)}
                >
                  {!latestDiff.scopedToSection && resolvedSectionTitle && (
                    <p
                      data-inline-edit-bypass="true"
                      className="mb-1 text-[11px] text-muted-foreground tabular-nums"
                    >
                      r{previousRevision} → r{headRevision} · latest page changes
                    </p>
                  )}
                  {(isCompact ? latestDiff.entries.slice(0, compactDiffLimit) : latestDiff.entries).map((entry, index) => (
                    <MemoryRichDiffBlock
                      key={index}
                      entry={entry}
                      entryIndex={index}
                      editable={canDirectEditDiff}
                      compact={isCompact}
                    />
                  ))}
                </MemoryPreview>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No text changes in r{previousRevision} → r{headRevision}.
                </p>
              )}
            </div>
          ) : slice ? (
            <MemoryTransclusionDepthProvider depth={depth + 1}>
              {!isCompact && slice.omittedBefore > 0 && (
                <p
                  data-testid="memory-live-window-omitted-before"
                  className="pt-1 pb-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground/75 select-none"
                >
                  <span aria-hidden="true">⋯</span>
                  <span>
                    {slice.omittedBefore} earlier {slice.omittedBefore === 1 ? "block" : "blocks"} in this section
                  </span>
                </p>
              )}
              {isCompact && compactPreview ? (
                <MemoryPreview
                  compact
                  className="pt-0.5"
                  moreLabel={compactPreview.truncated || isFocusedExcerpt ? "Show more" : undefined}
                  onExpand={() => setExpanded(true)}
                >
                  <div
                    data-testid="memory-live-window-body"
                    {...sourceAttributes}
                    data-memory-compact="true"
                    data-coeditable-block={editAuthority === "direct_edit" ? "true" : undefined}
                    onPointerDown={handleBodyPointerDown}
                    onClick={editAuthority === "direct_edit" ? handleBodyClick : () => setExpanded(true)}
                    className={cn(
                      "text-[13px] leading-[1.45] text-foreground/85",
                      editAuthority === "direct_edit" ? "cursor-text" : "cursor-pointer",
                    )}
                  >
                    <p data-memory-clamp="lines" className="line-clamp-2">{compactPreview.text}</p>
                  </div>
                </MemoryPreview>
              ) : showLiveEditor ? (
                <div
                  data-testid="memory-live-window-body"
                  {...sourceAttributes}
                  data-coeditable-block="true"
                  className={cn(
                    "overflow-x-clip overflow-y-visible pt-1",
                    slice.omittedBefore > 0 && "pt-0.5",
                  )}
                >
                  <div data-testid="memory-live-window-editor">
                    <LazyLiveBlockEditor
                      key={`memory-slice:${pageId}:${openTargetBlock ?? "__preamble__"}`}
                      draftId={`memory-slice:${hostContainerId}:${pageId}:${openTargetBlock ?? "__preamble__"}`}
                      mode="edit"
                      persistent
                      autoFocus={editing}
                      initialBody={activeEditSnapshot?.initialBody ?? displayMarkdown}
                      initialCaret={editCaret}
                      initialTableScrollOffsets={tableScrollOffsetsRef.current ?? undefined}
                      focusRequest={editSeed > 0 ? { seed: editSeed, caret: editCaret } : null}
                      blockFoldStore={blockFoldStore}
                      showAttachButton={false}
                      suppressChannelPresence
                      ariaLabel={`Edit ${resolvedTitle}${resolvedSectionTitle ? ` › ${resolvedSectionTitle}` : ""}`}
                      completion={composeContext?.completion}
                      mentionCandidates={composeContext?.mentionCandidates}
                      onFocusChange={handleLiveFocusChange}
                      onTaskEdit={commitTaskEdit}
                      onCommit={handleLiveCommit}
                      onCancel={handleLiveCancel}
                    />
                  </div>
                </div>
              ) : (
                <div
                  data-testid="memory-live-window-body"
                  {...sourceAttributes}
                  data-coeditable-block={editAuthority === "direct_edit" ? "true" : undefined}
                  onPointerDown={handleBodyPointerDown}
                  onClick={handleBodyClick}
                  className={cn(
                    "overflow-x-clip overflow-y-visible pt-1",
                    slice.omittedBefore > 0 && "pt-0.5",
                    editAuthority === "direct_edit" && "[@media(hover:hover)]:cursor-text",
                  )}
                >
                  <DocumentBlockFoldProvider value={blockFoldStore}>
                    <RichMessageContent body={displayMarkdown} />
                  </DocumentBlockFoldProvider>
                </div>
              )}
              {(saveMutation.isError || sliceConflict) && (
                <p role="alert" className="mt-1 text-xs text-destructive">
                  {sliceConflict
                    ? "This Memory section changed elsewhere. Reload or reopen before editing again."
                    : (userErrorMessage(saveMutation.error, "That didn't work") ?? "Could not save changes to Memory.")}
                </p>
              )}
              {showFooter && (
                <footer
                  data-testid="memory-live-window-footer"
                  className="mt-1 flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-muted-foreground"
                >
                  <span data-testid="memory-live-window-scope-cue" className="select-none">
                    ⋯ {slice.omittedAfter} more {slice.omittedAfter === 1 ? "block" : "blocks"} in this section
                  </span>
                  <button
                    type="button"
                    data-testid="memory-live-window-open-full"
                    {...openFullPrewarmProps}
                    onClick={() => onOpenPage(pageId, openTargetBlock, effectiveFocusTexts)}
                    className="inline-flex min-h-[24px] cursor-pointer items-center gap-1 font-medium text-foreground/85 transition-colors hover:text-foreground hover:underline hover:underline-offset-2 md:min-h-0"
                  >
                    View full page
                    <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
                  </button>
                </footer>
              )}
            </MemoryTransclusionDepthProvider>
          ) : null}
        </div>
      )}
    </section>
  );
}

/**
 * Renders external Memory blocks explicitly placed into a Flow (`data.container_blocks`),
 * each as a live read/write `MemoryLiveBlockWindow`. No-ops quietly when block placements
 * are disabled for the Space.
 */
export function FlowPlacedMemoryWindows({
  spaceId,
  channelId,
  token,
  canWriteFlow,
  onOpenPage,
}: {
  readonly spaceId: string;
  readonly channelId: string;
  readonly token: string;
  readonly canWriteFlow: boolean;
  readonly onOpenPage: (pageId: string, blockId?: string | null, focusTexts?: readonly string[]) => void;
}) {
  const { user } = useAuth();
  const identity = { userId: user?.id ?? "anonymous" };
  const query = useQuery({
    queryKey: xmatrixQueryKeys.domain(identity, "container-blocks", [spaceId, channelId]),
    enabled: Boolean(spaceId && channelId && token),
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) => blockPlacementsApi.list(spaceId, channelId, token, signal),
  });
  const externalMemoryBlocks = useMemo(
    () => (query.data?.blocks ?? []).filter(
      (block) => block.isExternalPlacement && block.homeContainerKind === "page" && block.homeContainerId !== channelId,
    ),
    [channelId, query.data?.blocks],
  );
  if (externalMemoryBlocks.length === 0) return null;
  return (
    <div
      data-testid="flow-placed-memory-windows"
      className="mx-auto flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-2 px-[var(--mobile-content-inset,1rem)] pt-2 pb-1 md:px-4"
    >
      {externalMemoryBlocks.map((block) => (
        <MemoryLiveBlockWindow
          key={block.blockId}
          spaceId={spaceId}
          hostContainerId={channelId}
          pageId={block.homeContainerId}
          blockId={block.headingSlug}
          token={token}
          placedBlock={block}
          activity="linked"
          canWriteHost={canWriteFlow}
          onOpenPage={onOpenPage}
        />
      ))}
    </div>
  );
}
