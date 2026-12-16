"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CornerLeftUp,
  FileDiff,
  FileText,
  FolderInput,
  History,
  ImagePlus,
  ListTree,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Play,
  Share,
  Trash2,
  Undo2,
} from "lucide-react";
import { pagePath, pathLabel } from "@/lib/pages/page-path";
import type { PageSummary } from "@/lib/pages/page-client";
import { CHANNEL_HEADER_BAR_CLASS_NAME } from "@/components/dashboard/row-frames";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { WorkspaceHistoryNav } from "@/components/dashboard/workspace-nav-controls";
import { DocumentHeaderFrame, DocumentInlineTitle } from "@/components/document/document-header";
import { CodexVoiceControl } from "@/components/voice/codex-voice-control";
import { Button } from "@/components/ui/button";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";

/** Resolves the ancestor chain (root first, excluding the current page) with a cycle guard. */
export function buildPageBreadcrumbs(
  pageId: string | null,
  pages: readonly PageSummary[],
): readonly PageSummary[] {
  return pagePath(new Map(pages.map(entry => [entry.pageId, entry])), pageId).slice(0, -1);
}

export interface PageHeaderProps {
  readonly spaceId: string;
  readonly page: PageSummary | null;
  readonly pages: readonly PageSummary[];
  readonly title: string;
  readonly phone: boolean;
  readonly mode: "page" | "history";
  readonly recentChangesOpen?: boolean;
  readonly onToggleRecentChanges?: () => void;
  readonly canEdit: boolean;
  readonly drawn: boolean;
  readonly offline: boolean;
  readonly slowToConnect: boolean;
  readonly connected: boolean;
  readonly visitFresh: boolean;
  readonly lastEdit: string | null;
  readonly changeCount: number;
  readonly conversationCount: number;
  readonly hasUnreadConversations: boolean;
  readonly shareOpen: boolean;
  readonly backToLabel: string | null;
  readonly historyBar: ReactNode;
  readonly onReturnToMessage?: () => void;
  readonly onSelectPage: (pageId: string) => void;
  readonly onRenameTitle?: (nextTitle: string) => void;
  readonly onInsertMedia?: () => void;
  readonly onToggleChanges: () => void;
  readonly onOpenConversations: () => void;
  readonly onOpenHistory: () => void;
  readonly onReplay: () => void;
  readonly onToggleShare: (anchor: HTMLElement) => void;
  readonly onShowInTree?: () => void;
  readonly onRequestMove?: () => void;
  readonly onRequestDelete: () => void;
  readonly onOpenDetails?: () => void;
}

/**
 * Unified sticky top header for Pages (`Memory`), aligned with `ChannelHeader`:
 * clickable ancestor breadcrumbs, always-visible inline-editable Page Title synced
 * with the leading `# H1`, restrained right controls, and overflow `…` menu.
 */
export function PageHeader(props: PageHeaderProps) {
  const {
    spaceId,
    page,
    pages,
    title,
    phone,
    mode,
    recentChangesOpen = false,
    onToggleRecentChanges,
    canEdit,
    drawn,
    offline,
    slowToConnect,
    connected,
    visitFresh,
    lastEdit,
    changeCount,
    conversationCount,
    hasUnreadConversations,
    shareOpen,
    backToLabel,
    historyBar,
    onReturnToMessage,
    onSelectPage,
    onRenameTitle,
    onInsertMedia,
    onToggleChanges,
    onOpenConversations,
    onOpenHistory,
    onReplay,
    onToggleShare,
    onShowInTree,
    onRequestMove,
    onRequestDelete,
    onOpenDetails,
  } = props;

  const [moreOpen, setMoreOpen] = useState(false);
  const moreAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMoreOpen(false);
  }, [page?.pageId, mode]);

  useEffect(() => {
    if (!moreOpen) return;
    return listenForOverlayDismissal((event) => {
      const target = event.target instanceof Node ? event.target : null;
      if (target && moreAnchorRef.current?.contains(target)) return;
      setMoreOpen(false);
    }, () => setMoreOpen(false));
  }, [moreOpen]);

  const breadcrumbs = useMemo(
    () => buildPageBreadcrumbs(page?.pageId ?? null, pages),
    [page?.pageId, pages],
  );

  const breadcrumbNav = useRef<HTMLElement>(null);
  const breadcrumbLabel = pathLabel(breadcrumbs);
  useLayoutEffect(() => {
    // Show the immediate parent next to the title on narrow reading panes.
    const nav = breadcrumbNav.current;
    if (nav) nav.scrollLeft = nav.scrollWidth;
  }, [breadcrumbLabel, mode, phone]);

  const canRename = Boolean(canEdit && drawn && onRenameTitle);

  const headerClassName = phone
    ? "flex shrink-0 flex-wrap items-center gap-1.5 px-[var(--mobile-content-inset,1.75rem)] py-1"
    : cn(CHANNEL_HEADER_BAR_CLASS_NAME, "@container/page-header items-center");

  if (mode === "history") {
    return (
      <DocumentHeaderFrame
        className={headerClassName}
        testId="page-controls"
        left={
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {!phone && <WorkspaceHistoryNav />}
            {historyBar}
          </div>
        }
      />
    );
  }

  const showInsertMedia = Boolean(canEdit && drawn && onInsertMedia);
  const showChanges = Boolean(drawn && changeCount > 0);
  const showRecentChangesButton = Boolean(page && onToggleRecentChanges && (page.headRevision > 1 || recentChangesOpen));

  return (
    <DocumentHeaderFrame
      className={headerClassName}
      testId="page-controls"
      left={
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {!phone && <WorkspaceHistoryNav />}
        {backToLabel && onReturnToMessage && (
          <button
            type="button"
            className="app-page-back inline-flex h-[28px] max-w-[min(14rem,40%)] shrink-0 items-center gap-[4px] rounded-full bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] pl-[7px] pr-[11px] text-[12.5px] font-semibold hover:bg-[color-mix(in_oklab,var(--foreground)_9%,transparent)] [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_svg]:size-[15px] [&_svg]:flex-none"
            data-testid="page-back-to-message"
            onClick={onReturnToMessage}
          >
            <ChevronLeft aria-hidden="true" />
            <span>{backToLabel}</span>
          </button>
        )}

        {phone && breadcrumbs.length > 0 && (
          <button
            type="button"
            data-testid="page-mobile-parent-chip"
            onClick={() => onSelectPage(breadcrumbs[breadcrumbs.length - 1]!.pageId)}
            title={`Parent page: ${breadcrumbs[breadcrumbs.length - 1]!.title}`}
            aria-label={`Parent page: ${breadcrumbs[breadcrumbs.length - 1]!.title}`}
            className="inline-flex min-h-[32px] max-w-[11rem] shrink items-center gap-1 rounded-full bg-foreground/[0.05] px-2.5 py-1 text-xs font-medium text-muted-foreground active:bg-foreground/[0.09]"
          >
            <CornerLeftUp className="size-3 shrink-0 opacity-75" aria-hidden="true" />
            <span className="truncate">{breadcrumbs[breadcrumbs.length - 1]!.title}</span>
          </button>
        )}

        {!phone && breadcrumbs.length > 0 && (
          <nav
            aria-label="Page hierarchy"
            data-testid="page-breadcrumbs"
            ref={breadcrumbNav}
            title={breadcrumbLabel}
            className="flex min-w-0 max-w-[55%] shrink items-center gap-0.5 overflow-x-auto text-[13px] text-muted-foreground [scrollbar-width:none]"
          >
            {breadcrumbs.map((ancestor) => (
              <span key={ancestor.pageId} className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onSelectPage(ancestor.pageId)}
                  title={ancestor.title}
                  className="max-w-[9rem] truncate rounded px-1 py-0.5 font-medium transition-colors hover:bg-muted/60 hover:text-foreground"
                >
                  {ancestor.title}
                </button>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />
              </span>
            ))}
          </nav>
        )}

        {!phone && (
          <DocumentInlineTitle
            resetKey={`${page?.pageId ?? ""}:${mode}`}
            value={title}
            canRename={canRename}
            onRename={onRenameTitle}
            inputAriaLabel="Page title"
            saveLabel="Save page title"
            renameTitle={`Rename ${title}`}
            renameAriaLabel="Rename page"
            titleTestId="page-header-title"
            leading={
              breadcrumbs.length === 0 ? (
                <FileText className="size-4 shrink-0 text-muted-foreground/75" aria-hidden="true" />
              ) : null
            }
          />
        )}

        <span
          className="ml-1 inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
          data-testid="page-save-state"
        >
          {offline
            ? "Offline · your changes sync when you reconnect"
            : slowToConnect
              ? "Connecting…"
              : connected && !canEdit
                ? (
                  <>
                    <Lock className="size-3" aria-hidden="true" />
                    Read-only
                  </>
                )
                : null}
        </span>
      </div>
      }
      actions={
        <>
        {!phone && page && (
          <CodexVoiceControl
            spaceId={spaceId}
            containerKind="page"
            containerId={page.pageId}
            containerTitle={title}
          />
        )}

        {showRecentChangesButton && (
          <Button
            variant="ghost"
            size="sm"
            data-testid="page-recent-changes-toggle"
            aria-label={`Recent changes${visitFresh ? ", new changes since your last visit" : ""}`}
            aria-pressed={recentChangesOpen}
            title="Show recent changes in this document"
            onClick={onToggleRecentChanges}
            className={cn(recentChangesOpen && "bg-foreground/[0.07] text-foreground")}
          >
            <FileDiff />
            {!phone && <span className="hidden @2xl/page-header:inline">Changes</span>}
            {visitFresh && !recentChangesOpen && (
              <span
                className="page-new-dot size-[6px] flex-none rounded-full bg-[var(--m-ink-attention,var(--accent))]"
                data-testid="page-changes-new"
              />
            )}
          </Button>
        )}
            <Button
              variant="ghost"
              size="sm"
              title={lastEdit ?? "Version history"}
              aria-label={`Version history${visitFresh ? ", changed since your last visit" : ""}`}
              onClick={onOpenHistory}
            >
              <History />
              {!phone && <span className="hidden @2xl/page-header:inline">History</span>}
              {visitFresh && (
                <span
                  className="page-new-dot size-[6px] flex-none rounded-full bg-[var(--m-ink-attention,var(--accent))]"
                  data-testid="page-history-new"
                />
              )}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              aria-label="Share"
              title="Share"
              aria-expanded={shareOpen}
              onClick={(event) => onToggleShare(event.currentTarget)}
            >
              <Share />
              {!phone && <span className="hidden @2xl/page-header:inline">Share</span>}
            </Button>

            <div ref={moreAnchorRef} className="relative">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="More page actions"
                  title="More actions"
                  aria-haspopup="menu"
                  aria-expanded={moreOpen}
                  data-testid="page-more-menu"
                  onClick={() => setMoreOpen((open) => !open)}
                >
                  <MoreHorizontal />
                  {hasUnreadConversations && (
                    <span
                      aria-label="Unread conversations"
                      className="size-1.5 rounded-full bg-destructive"
                    />
                  )}
                </Button>
                {moreOpen && (
                  <PaperPopover
                    role="menu"
                    aria-label="Page actions"
                    data-testid="page-more-menu-panel"
                    className="absolute right-0 top-full z-40 mt-1.5 w-56 py-1 text-sm"
                  >
                    {page && onShowInTree && (
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-foreground transition-colors hover:bg-foreground/[0.06]"
                        onClick={() => { setMoreOpen(false); onShowInTree(); }}
                      >
                        <ListTree className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        Show in tree
                      </button>
                    )}
                    {page?.canEdit && canEdit && onRequestMove && (
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-foreground transition-colors hover:bg-foreground/[0.06]"
                        onClick={() => { setMoreOpen(false); onRequestMove(); }}
                      >
                        <FolderInput className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        Move to…
                      </button>
                    )}
                    {showInsertMedia && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="page-insert-media"
                        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-foreground transition-colors hover:bg-foreground/[0.06]"
                        onClick={() => {
                          setMoreOpen(false);
                          onInsertMedia?.();
                        }}
                      >
                        <ImagePlus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span>Insert photo or video</span>
                      </button>
                    )}
                    {showChanges && (
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-foreground transition-colors hover:bg-foreground/[0.06]"
                        onClick={() => {
                          setMoreOpen(false);
                          onToggleChanges();
                        }}
                      >
                        <Undo2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="flex-1">Changes</span>
                        <span className="text-xs text-muted-foreground tabular-nums">{changeCount}</span>
                      </button>
                    )}
                    {visitFresh && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="page-replay"
                        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-foreground transition-colors hover:bg-foreground/[0.06]"
                        onClick={() => {
                          setMoreOpen(false);
                          onReplay();
                        }}
                      >
                        <Play className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span>Replay while you were away</span>
                      </button>
                    )}
                    {onOpenDetails && (
                      <button
                        type="button"
                        role="menuitem"
                        aria-label="Page details"
                        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-foreground transition-colors hover:bg-foreground/[0.06]"
                        onClick={() => {
                          setMoreOpen(false);
                          onOpenDetails();
                        }}
                      >
                        <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span>Page details</span>
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      aria-label={`All conversations, ${conversationCount}`}
                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-foreground transition-colors hover:bg-foreground/[0.06]"
                      onClick={() => {
                        setMoreOpen(false);
                        onOpenConversations();
                      }}
                    >
                      <MessageSquare className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="flex-1">Conversations</span>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                        {conversationCount}
                        {hasUnreadConversations && <span className="size-1.5 rounded-full bg-destructive" />}
                      </span>
                    </button>
                    {canEdit && (
                      <>
                        <div className="my-1 border-t border-border/60" role="separator" />
                        <button
                          type="button"
                          role="menuitem"
                          aria-label="Delete page"
                          className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-destructive transition-colors hover:bg-destructive/10"
                          onClick={() => {
                            setMoreOpen(false);
                            onRequestDelete();
                          }}
                        >
                          <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                          <span>Delete page</span>
                        </button>
                      </>
                    )}
                  </PaperPopover>
                )}
              </div>
        </>
      }
    />
  );
}
