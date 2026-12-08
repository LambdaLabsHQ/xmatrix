"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, ChevronDown, FileText, Lock, Pencil, X } from "lucide-react";
import {
  memoryTransclusionEditAuthority,
  memoryTransclusionRenderMode,
  memoryTransclusionUnplaceEffect,
} from "@xmatrix/core-mbt";
import { pageBlocks } from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { blockPlacementsApi, type PlacedMemoryBlock } from "@/lib/pages/block-placements-client";
import { PageDocumentStatic } from "@/components/pages/page-document-static";
import { actionClass } from "@/components/ui/action-tone";
import { statusInkClass } from "@/components/ui/status-tone";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";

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

export interface MemorySectionSlice {
  readonly sectionId: string | null;
  readonly sectionTitle: string | null;
  readonly headingLine: string | null;
  readonly markdown: string;
}

/**
 * Extracts a single Memory section (including its heading line) when `blockId` matches
 * a section in `body`, or falls back to the entire document body.
 */
export function extractMemorySectionSlice(body: string, blockId: string | null): MemorySectionSlice {
  if (blockId) {
    const match = pageBlocks(body).find((block) => block.id === blockId);
    if (match) {
      const slice = body.slice(match.start, match.end).trimEnd();
      const firstLine = slice.split("\n", 1)[0] ?? "";
      const headingLine = /^ {0,3}#{1,6}(?:[ \t]|$)/u.test(firstLine) ? firstLine : null;
      return {
        sectionId: match.id,
        sectionTitle: match.title,
        headingLine,
        markdown: slice,
      };
    }
  }
  return {
    sectionId: null,
    sectionTitle: null,
    headingLine: null,
    markdown: body.trimEnd(),
  };
}

/**
 * Guarantees a section edit retains its heading line so `PUT /pages/:pageId`
 * section replacement succeeds even if the author edits only the prose lines.
 */
export function formatMemorySectionForSave(headingLine: string | null, editedText: string): string {
  const normalized = editedText.replace(/\r\n?/gu, "\n").trimEnd();
  if (!headingLine) return `${normalized}\n`;
  const firstLine = normalized.trimStart().split("\n", 1)[0] ?? "";
  if (/^ {0,3}#{1,6}(?:[ \t]|$)/u.test(firstLine)) {
    return `${normalized}\n`;
  }
  return normalized ? `${headingLine}\n\n${normalized}\n` : `${headingLine}\n`;
}

export interface MemoryLiveBlockWindowProps {
  readonly spaceId: string;
  readonly hostContainerId: string;
  readonly pageId: string;
  readonly pageTitle?: string;
  readonly blockId?: string | null;
  readonly sectionTitle?: string | null;
  readonly token: string;
  /** When backed by a Phase 4 placed block (`data.container_blocks`), pass it here. */
  readonly placedBlock?: PlacedMemoryBlock | null;
  readonly canWriteHost?: boolean;
  readonly onOpenPage: (pageId: string, blockId?: string | null) => void;
  /** Closes/collapses an inline window, or detaches a placed block (`unplace`) without deleting Memory truth. */
  readonly onClose?: () => void;
  /** Allows collapsing the embedded Memory body down to its header bar. */
  readonly collapsible?: boolean;
  /** When true, hides silently instead of rendering an unavailable banner if the Memory page cannot be loaded. */
  readonly hideWhenUnavailable?: boolean;
  readonly className?: string;
}

/**
 * Interactive read/write Live Transclusion window for a Memory page section inside a Flow:
 * - Enforces Z3-proved Depth = 1 truncation and no self-reference (`memoryTransclusionRenderMode`).
 * - Delegates write permission strictly to the Memory page (`memoryTransclusionEditAuthority`).
 * - Safe detach/collapse (`memoryTransclusionUnplaceEffect`) never deletes Memory truth.
 */
export function MemoryLiveBlockWindow({
  spaceId,
  hostContainerId,
  pageId,
  pageTitle,
  blockId = null,
  sectionTitle = null,
  token,
  placedBlock = null,
  canWriteHost = true,
  onOpenPage,
  onClose,
  collapsible = false,
  hideWhenUnavailable = false,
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
  const renderMode = memoryTransclusionRenderMode({ depth, isSameContainer, canReadHome });

  const resolvedTitle = pageQuery.data?.title || pageTitle || "Memory";
  const slice = useMemo(() => {
    if (placedBlock) {
      const firstLine = placedBlock.body.split("\n", 1)[0] ?? "";
      const headingLine = /^ {0,3}#{1,6}(?:[ \t]|$)/u.test(firstLine) ? firstLine : null;
      const derivedSection = headingLine
        ? headingLine.replace(/^ {0,3}#{1,6}\s*/u, "").trim()
        : sectionTitle || placedBlock.headingSlug;
      return {
        sectionId: placedBlock.headingSlug ?? blockId,
        sectionTitle: derivedSection || null,
        headingLine,
        markdown: placedBlock.body.trimEnd(),
      };
    }
    if (!pageQuery.data) return null;
    return extractMemorySectionSlice(pageQuery.data.body, blockId);
  }, [blockId, pageQuery.data, placedBlock, sectionTitle]);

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
      if (!doc) throw new Error("Memory document is not loaded yet");
      const formatted = formatMemorySectionForSave(slice?.headingLine ?? null, nextDraft);
      return pageApi.editSection(spaceId, pageId, token, {
        baseRevision: doc.headRevision,
        body: formatted,
        ...(slice?.sectionId ? { sectionId: slice.sectionId } : {}),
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
  const openTargetBlock = slice?.sectionId ?? blockId;

  if (renderMode === "unavailable") {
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

  if (hideWhenUnavailable && !placedBlock && !pageQuery.data && !pageQuery.isLoading) {
    return null;
  }

  // Z3-proved Depth = 1 truncation & cycle protection: nested references stay compact chips.
  if (renderMode === "chip_only") {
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
    setDraft(slice?.markdown ?? "");
    setSavedNotice(false);
    saveMutation.reset();
    setEditing(true);
  };

  return (
    <section
      aria-label={`Memory window ${resolvedTitle}${resolvedSectionTitle ? ` › ${resolvedSectionTitle}` : ""}`}
      data-testid="memory-live-window"
      data-memory-embed="true"
      data-page-id={pageId}
      data-block-id={openTargetBlock ?? undefined}
      className={cn(
        "mt-2 overflow-hidden rounded-xl border border-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_26%,var(--border))] bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_4.5%,var(--card))] shadow-[0_1px_2px_rgba(0,0,0,0.03)]",
        className,
      )}
    >
      <header className={cn(
        "flex flex-wrap items-center justify-between gap-2 bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_6.5%,transparent)] px-3 py-1.5 text-xs",
        !collapsed && "border-b border-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_16%,var(--border))]",
      )}>
        <button
          type="button"
          data-testid="memory-live-window-breadcrumb"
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
              aria-label={collapsed ? "Expand Memory block" : "Collapse Memory block"}
              title={collapsed ? "Expand Memory block" : "Collapse Memory block"}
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
              title="Remove window from this flow (Memory page stays intact)"
              aria-label="Remove window from this flow"
              disabled={unplaceMutation.isPending}
              onClick={() => unplaceMutation.mutate()}
              className={actionClass({ variant: "quiet", size: "icon-sm" }, "text-muted-foreground disabled:opacity-40")}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
          {!placedBlock && onClose && (
            <button
              type="button"
              data-testid="memory-live-window-close"
              title="Close live window"
              aria-label="Close live window"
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
          {!slice && pageQuery.isLoading ? (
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
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[11px] text-muted-foreground">
                  Saves directly to Memory truth · ⌘/Ctrl+Enter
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
              <div
                data-testid="memory-live-window-body"
                title={editAuthority === "direct_edit" ? "Double-click to edit Memory in place" : undefined}
                onDoubleClick={editAuthority === "direct_edit" ? startEditing : undefined}
                className={cn(
                  "overflow-y-auto text-[13.5px]",
                  openTargetBlock ? "max-h-[22rem]" : "max-h-[16rem]",
                  editAuthority === "direct_edit" && "cursor-text",
                )}
              >
                <PageDocumentStatic body={slice.markdown} />
              </div>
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
