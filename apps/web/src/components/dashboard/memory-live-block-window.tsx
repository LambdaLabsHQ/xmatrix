"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, ChevronDown, FileText, Lock, Pencil, X } from "lucide-react";
import {
  memoryTransclusionEditAuthority,
  memoryTransclusionSliceMode,
  memoryTransclusionUnplaceEffect,
} from "@xmatrix/core-mbt";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { blockPlacementsApi, type PlacedMemoryBlock } from "@/lib/pages/block-placements-client";
import { PageDocumentStatic } from "@/components/pages/page-document-static";
import { actionClass } from "@/components/ui/action-tone";
import { statusInkClass } from "@/components/ui/status-tone";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import {
  buildMemorySliceSavePayload,
  extractMemorySectionSlice,
  formatMemorySectionForSave,
  type MemorySectionSlice,
} from "./memory-slice-model";

export {
  buildMemorySliceSavePayload,
  extractMemorySectionSlice,
  formatMemorySectionForSave,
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
  readonly onOpenPage: (pageId: string, blockId?: string | null) => void;
  /** Closes/collapses an inline window, or detaches a placed block (`unplace`) without deleting Memory truth. */
  readonly onClose?: () => void;
  /** Allows collapsing the embedded Memory slice down to its header bar. */
  readonly collapsible?: boolean;
  /** When true, hides silently instead of rendering an unavailable banner if the Memory slice cannot be resolved. */
  readonly hideWhenUnavailable?: boolean;
  /** Streamlined chrome when grouped inside a PageEditCard. */
  readonly embeddedInEditCard?: boolean;
  readonly className?: string;
}

/**
 * Interactive, strictly scoped read/write Live Transclusion slice for a Memory section inside a Flow:
 * - Enforces Z3-proved Depth = 1 truncation, no self-reference, and NO whole-page fallback
 *   (`memoryTransclusionSliceMode` + `memorySliceFocusWindow`).
 * - Bounded and non-scrolling inside the Flow (no nested `overflow-y-auto` scroll trap), so normal
 *   up/down scrolling stays in the Flow and never slides out into unrelated Memory chapters; viewing
 *   the full Memory page requires an intentional click (`View full page ↗` or header breadcrumb).
 * - Delegates write permission strictly to the Memory page (`memoryTransclusionEditAuthority`) and
 *   saves edits losslessly via `[sliceStart, sliceEnd)` splicing (preserving omitted blocks & `###` subsections).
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
  collapsible = false,
  hideWhenUnavailable = false,
  embeddedInEditCard = false,
  className,
}: MemoryLiveBlockWindowProps) {
  const depth = useMemoryTransclusionDepth();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const identity = { userId: user?.id ?? "anonymous" };
  const [editing, setEditing] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [draft, setDraft] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

  const pageQuery = useQuery<PageDocument>({
    queryKey: xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]),
    enabled: Boolean(spaceId && pageId && token && !placedBlock),
    staleTime: 15_000,
    retry: false,
    queryFn: ({ signal }) => pageApi.read(spaceId, pageId, token, undefined, signal).then((result) => result.page),
  });

  const isSameContainer = hostContainerId === pageId;
  const canReadHome = placedBlock ? true : !pageQuery.isError;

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
      focusTexts,
      allowPreamble,
    });
  }, [allowPreamble, blockId, focusTexts, pageQuery.data, placedBlock, sectionTitle]);

  const loadingPage = !placedBlock && pageQuery.isLoading && !pageQuery.data;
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

  const saveMutation = useMutation({
    mutationFn: async (nextDraft: string) => {
      if (placedBlock) {
        return blockPlacementsApi.edit(spaceId, hostContainerId, placedBlock.blockId, token, {
          body: nextDraft,
          expectedVersion: placedBlock.entityVersion,
        });
      }
      const doc = pageQuery.data;
      if (!doc || !slice) throw new Error("Memory slice is not loaded yet");
      const payload = buildMemorySliceSavePayload(doc.body, slice, nextDraft);
      return pageApi.editSection(spaceId, pageId, token, {
        baseRevision: doc.headRevision,
        body: payload.body,
        ...(payload.sectionId ? { sectionId: payload.sectionId } : {}),
        conversationIds: [hostContainerId],
      });
    },
    onSuccess: async () => {
      setEditing(false);
      setSavedNotice(true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]) }),
        queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "page-tree", [spaceId]) }),
        queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "container-blocks", [spaceId, hostContainerId]) }),
      ]);
      window.setTimeout(() => setSavedNotice(false), 2500);
    },
  });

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

  const resolvedSectionTitle = slice?.sectionTitle || sectionTitle;
  const openTargetBlock = slice?.sectionId ?? (blockId || null);

  if (sliceMode === "unavailable") {
    if (hideWhenUnavailable) return null;
    return (
      <div
        data-testid="memory-live-window-unavailable"
        className={cn("rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-xs text-muted-foreground", className)}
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
  // nested, self-referencing, or unscoped/missing targets stay compact intentional chips.
  if (sliceMode === "chip_only") {
    if (hideWhenUnavailable && !hasScopedSlice && depth === 0 && !isSameContainer) {
      return null;
    }
    return (
      <button
        type="button"
        data-testid="memory-live-window-chip"
        onClick={() => onOpenPage(pageId, openTargetBlock)}
        className={cn(
          "inline-flex max-w-full items-center gap-1.5 rounded-md border border-border/60 bg-background/80 px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/40",
          className,
        )}
      >
        <FileText aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
        <span className="text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">Memory ·</span>
        <span className="truncate">{resolvedTitle}</span>
        {resolvedSectionTitle && <span className="truncate text-muted-foreground">› {resolvedSectionTitle}</span>}
        <ArrowUpRight aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
      </button>
    );
  }

  const startEditing = () => {
    setCollapsed(false);
    setDraft(slice?.editableMarkdown ?? "");
    setSavedNotice(false);
    saveMutation.reset();
    setEditing(true);
  };

  const isFocusedExcerpt = Boolean(slice && (slice.omittedBefore > 0 || slice.omittedAfter > 0));
  const showFooter = Boolean(slice && !editing && (isFocusedExcerpt || slice.isPartialPage));

  return (
    <section
      aria-label={`Memory window ${resolvedTitle}${resolvedSectionTitle ? ` › ${resolvedSectionTitle}` : ""}`}
      data-testid="memory-live-window"
      data-memory-embed="true"
      data-memory-slice="true"
      data-page-id={pageId}
      data-block-id={openTargetBlock ?? undefined}
      data-slice-truncated={isFocusedExcerpt ? "true" : undefined}
      className={cn(
        "overflow-hidden rounded-xl border border-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_24%,var(--border))] bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_4%,var(--card))]",
        embeddedInEditCard ? "mt-1.5" : "mt-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]",
        className,
      )}
    >
      <header className={cn(
        "flex flex-wrap items-center justify-between gap-2 bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_6.5%,transparent)] px-3 py-1.5 text-xs",
        !collapsed && "border-b border-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_15%,var(--border))]",
      )}>
        <button
          type="button"
          data-testid="memory-live-window-breadcrumb"
          title={`Open full Memory page: ${resolvedTitle}${resolvedSectionTitle ? ` › ${resolvedSectionTitle}` : ""}`}
          onClick={() => onOpenPage(pageId, openTargetBlock)}
          className="flex min-w-0 items-center gap-1.5 text-left font-medium text-foreground hover:underline hover:underline-offset-2"
        >
          <span
            data-testid="memory-live-window-badge"
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_14%,transparent)] px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--m-ink-attention,var(--accent))]"
          >
            <FileText aria-hidden="true" className="size-3 shrink-0" />
            Memory
          </span>
          <span className="truncate font-semibold">{resolvedTitle}</span>
          {resolvedSectionTitle && (
            <span className="truncate font-normal text-muted-foreground">› {resolvedSectionTitle}</span>
          )}
          <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {savedNotice && (
            <span data-testid="memory-live-window-saved" className={statusInkClass("settled", "inline-flex items-center gap-1 text-[11px] font-medium")}>
              <Check className="size-3" aria-hidden="true" />
              Saved to Memory
            </span>
          )}
          {pageQuery.data && (
            <span className="text-[11px] tabular-nums text-muted-foreground/75">r{pageQuery.data.headRevision}</span>
          )}
          {editAuthority === "direct_edit" && !editing && slice && (
            <button
              type="button"
              data-testid="memory-live-window-edit"
              onClick={startEditing}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-foreground/85 transition-colors hover:bg-foreground/[0.06] hover:text-foreground md:min-h-0 md:py-0.5"
            >
              <Pencil className="size-3" aria-hidden="true" />
              Edit live
            </button>
          )}
          {editAuthority === "read_only" && slice && (
            <span
              data-testid="memory-live-window-readonly"
              className="inline-flex items-center gap-1 rounded-md bg-muted/50 px-1.5 py-0.5 text-[11px] text-muted-foreground"
            >
              <Lock className="size-2.5" aria-hidden="true" />
              Read-only
            </span>
          )}
          {collapsible && !editing && (
            <button
              type="button"
              data-testid="memory-live-window-collapse"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand Memory slice" : "Collapse Memory slice"}
              title={collapsed ? "Expand Memory slice" : "Collapse Memory slice"}
              onClick={() => setCollapsed((was) => !was)}
              className={actionClass({ variant: "quiet", size: "icon-sm" }, "text-muted-foreground")}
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
              className={actionClass({ variant: "quiet", size: "icon-sm" }, "text-muted-foreground disabled:opacity-40")}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
          {!placedBlock && !embeddedInEditCard && onClose && (
            <button
              type="button"
              data-testid="memory-live-window-close"
              title="Close live slice"
              aria-label="Close live slice"
              onClick={onClose}
              className={actionClass({ variant: "quiet", size: "icon-sm" }, "text-muted-foreground")}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {!collapsed && (
        <div className="px-3.5 py-2.5">
          {loadingPage ? (
            <p className="text-xs text-muted-foreground">Loading live Memory section…</p>
          ) : editing ? (
            <div className="space-y-2" data-testid="memory-live-window-editor">
              <textarea
                aria-label={`Edit ${resolvedTitle}${resolvedSectionTitle ? ` › ${resolvedSectionTitle}` : ""}`}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    saveMutation.mutate(draft);
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    setEditing(false);
                  }
                }}
                rows={Math.max(4, Math.min(14, draft.split("\n").length + 1))}
                className="w-full resize-y rounded-lg border border-border bg-background px-2.5 py-2 font-mono text-[12.5px] leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
              {saveMutation.isError && (
                <p role="alert" className="text-xs text-destructive">
                  {userErrorMessage(saveMutation.error, "That didn't work") ?? "Could not save changes to Memory."}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[11px] text-muted-foreground">
                  {isFocusedExcerpt
                    ? "Editing focused slice only (rest of section stays intact) · ⌘/Ctrl+Enter"
                    : "Saves directly to Memory truth · ⌘/Ctrl+Enter"}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    disabled={saveMutation.isPending}
                    className="rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="memory-live-window-save"
                    disabled={saveMutation.isPending}
                    onClick={() => saveMutation.mutate(draft)}
                    className="rounded-md bg-foreground px-2.5 py-1 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {saveMutation.isPending ? "Saving…" : "Save to Memory"}
                  </button>
                </div>
              </div>
            </div>
          ) : slice ? (
            <MemoryTransclusionDepthProvider depth={depth + 1}>
              {slice.omittedBefore > 0 && (
                <p
                  data-testid="memory-live-window-omitted-before"
                  className="mb-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground/80 select-none"
                >
                  <span aria-hidden="true">⋯</span>
                  <span>
                    {slice.omittedBefore} earlier {slice.omittedBefore === 1 ? "block" : "blocks"} in this section
                  </span>
                </p>
              )}
              <div
                data-testid="memory-live-window-body"
                title={editAuthority === "direct_edit" ? "Double-click to edit this Memory slice in place" : undefined}
                onDoubleClick={editAuthority === "direct_edit" ? startEditing : undefined}
                className={cn(
                  "overflow-x-clip overflow-y-visible text-[13.5px]",
                  editAuthority === "direct_edit" && "cursor-text",
                )}
              >
                <PageDocumentStatic body={slice.markdown} />
              </div>
              {showFooter && (
                <footer
                  data-testid="memory-live-window-footer"
                  className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_12%,var(--border))] pt-1.5 text-[11.5px] text-muted-foreground"
                >
                  <span data-testid="memory-live-window-scope-cue" className="select-none">
                    {slice.omittedAfter > 0
                      ? `⋯ ${slice.omittedAfter} more ${slice.omittedAfter === 1 ? "block" : "blocks"} in this section`
                      : slice.omittedBefore > 0
                        ? "Focused on relevant range"
                        : "Scoped section slice"}
                  </span>
                  <button
                    type="button"
                    data-testid="memory-live-window-open-full"
                    onClick={() => onOpenPage(pageId, openTargetBlock)}
                    className="inline-flex min-h-[28px] items-center gap-1 font-medium text-foreground/85 transition-colors hover:text-foreground hover:underline hover:underline-offset-2 md:min-h-0"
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
  readonly onOpenPage: (pageId: string, blockId?: string | null) => void;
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
          canWriteHost={canWriteFlow}
          onOpenPage={onOpenPage}
        />
      ))}
    </div>
  );
}
