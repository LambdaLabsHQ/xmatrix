"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  History,
  ImagePlus,
  Lock,
  MessageSquare,
  MoreHorizontal,
  PanelRight,
  Pencil,
  Play,
  Share,
  Trash2,
  Undo2,
} from "lucide-react";
import type { PageSummary } from "@/lib/pages/page-client";
import { CHANNEL_HEADER_BAR_CLASS_NAME } from "@/components/dashboard/row-frames";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { CodexVoiceControl } from "@/components/voice/codex-voice-control";
import { Button } from "@/components/ui/button";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";

/** Resolves the ancestor chain (root first, excluding the current page) with a cycle guard. */
export function buildPageBreadcrumbs(
  pageId: string | null,
  pages: readonly PageSummary[],
): readonly PageSummary[] {
  if (!pageId || pages.length === 0) return [];
  const byId = new Map(pages.map((entry) => [entry.pageId, entry]));
  const current = byId.get(pageId);
  if (!current?.parentPageId) return [];
  const chain: PageSummary[] = [];
  const seen = new Set<string>([pageId]);
  let cursor = current.parentPageId;
  while (cursor && !seen.has(cursor) && chain.length < 12) {
    seen.add(cursor);
    const parent = byId.get(cursor);
    if (!parent) break;
    chain.unshift(parent);
    cursor = parent.parentPageId ?? "";
  }
  return chain;
}

export interface PageHeaderProps {
  readonly spaceId: string;
  readonly page: PageSummary | null;
  readonly pages: readonly PageSummary[];
  readonly title: string;
  readonly pending: boolean;
  readonly phone: boolean;
  readonly mode: "page" | "history";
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
  readonly docked: boolean;
  readonly detailsExpanded: boolean;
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
  readonly onRequestDelete: () => void;
  readonly onToggleDetails: () => void;
}

/**
 * Unified sticky top header for Pages (`Memory`), aligned with `ChannelHeader`:
 * clickable ancestor breadcrumbs, always-visible inline-editable Page Title synced
 * with the leading `# H1`, restrained right controls, overflow `…` menu, and
 * always-available `Page details` drawer toggle.
 */
export function PageHeader(props: PageHeaderProps) {
  const {
    spaceId,
    page,
    pages,
    title,
    pending,
    phone,
    mode,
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
    docked,
    detailsExpanded,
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
    onRequestDelete,
    onToggleDetails,
  } = props;

  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setEditingTitle(false);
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

  const canRename = Boolean(canEdit && !pending && drawn && onRenameTitle);
  const startRename = () => {
    if (!canRename) return;
    setDraftTitle(title);
    setEditingTitle(true);
  };
  const submitRename = () => {
    const trimmed = draftTitle.trim();
    setEditingTitle(false);
    if (!trimmed || trimmed === title.trim()) {
      setDraftTitle(title);
      return;
    }
    onRenameTitle?.(trimmed);
  };

  const headerClassName = phone
    ? "flex shrink-0 flex-wrap items-center gap-1.5 px-[var(--mobile-content-inset,1.75rem)] py-1"
    : cn(CHANNEL_HEADER_BAR_CLASS_NAME, "items-center");

  if (mode === "history") {
    return (
      <header
        className={headerClassName}
        data-testid="page-controls"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {historyBar}
        </div>
      </header>
    );
  }

  const showInsertMedia = Boolean(canEdit && drawn && onInsertMedia);
  const showChanges = Boolean(drawn && changeCount > 0);

  return (
    <header
      className={headerClassName}
      data-testid="page-controls"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {backToLabel && onReturnToMessage && (
          <button
            type="button"
            className="app-page-back inline-flex h-[28px] max-w-[14rem] shrink-0 items-center gap-[4px] rounded-full bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] pl-[7px] pr-[11px] text-[12.5px] font-semibold hover:bg-[color-mix(in_oklab,var(--foreground)_9%,transparent)] [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_svg]:size-[15px] [&_svg]:flex-none"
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
            title={breadcrumbs[breadcrumbs.length - 1]!.title}
            className="inline-flex min-h-[32px] max-w-[11rem] shrink items-center gap-0.5 rounded-full bg-foreground/[0.05] px-2.5 py-1 text-xs font-medium text-muted-foreground active:bg-foreground/[0.09]"
          >
            <ChevronLeft className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{breadcrumbs[breadcrumbs.length - 1]!.title}</span>
          </button>
        )}

        {!phone && breadcrumbs.length > 0 && (
          <nav
            aria-label="Page hierarchy"
            data-testid="page-breadcrumbs"
            className="flex min-w-0 shrink items-center gap-0.5 text-[13px] text-muted-foreground"
          >
            {breadcrumbs.map((ancestor) => (
              <span key={ancestor.pageId} className="flex min-w-0 items-center gap-0.5">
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

        {editingTitle ? (
          <form
            className="flex min-w-0 max-w-md flex-1 items-center gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              submitRename();
            }}
          >
            <input
              autoFocus
              aria-label="Page title"
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              onBlur={submitRename}
              onKeyDown={(event) => {
                if (isImeKeyDown(event.nativeEvent)) return;
                if (event.key === "Escape") {
                  event.preventDefault();
                  setEditingTitle(false);
                  setDraftTitle(title);
                }
              }}
              className="h-7 min-w-0 flex-1 rounded border border-border bg-background px-2 text-[15px] font-bold leading-none outline-none focus:border-primary"
            />
            <button
              type="submit"
              title="Save page title"
              aria-label="Save page title"
              disabled={draftTitle.trim().length === 0}
              className="flex size-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            >
              <Check className="size-4" />
            </button>
          </form>
        ) : !phone ? (
          <div className="group flex min-w-0 items-center gap-1">
            {breadcrumbs.length === 0 && (
              <FileText className="size-4 shrink-0 text-muted-foreground/75" aria-hidden="true" />
            )}
            <span
              data-testid="page-header-title"
              title={title}
              onClick={canRename ? startRename : undefined}
              className={cn(
                "truncate text-[15px] font-bold leading-none text-foreground",
                canRename && "cursor-text rounded-sm px-1 py-0.5 hover:bg-muted/60",
              )}
            >
              {title}
            </span>
            {canRename && (
              <button
                type="button"
                title={`Rename ${title}`}
                aria-label="Rename page"
                onClick={startRename}
                className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
              >
                <Pencil className="size-3.5" />
              </button>
            )}
          </div>
        ) : null}

        <span
          className="ml-1 inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
          data-testid="page-save-state"
        >
          {offline
            ? "Offline · your changes sync when you reconnect"
            : !pending && slowToConnect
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

      <div className="ml-auto flex shrink-0 items-center justify-end gap-1">
        {pending && showInsertMedia && (
          <Button
            variant="ghost"
            size="sm"
            data-testid="page-insert-media"
            aria-label="Insert photo or video"
            title="Insert photo or video"
            onClick={() => onInsertMedia?.()}
          >
            <ImagePlus />
            {!phone && " Media"}
          </Button>
        )}

        {!phone && !pending && page && (
          <CodexVoiceControl
            spaceId={spaceId}
            containerKind="page"
            containerId={page.pageId}
            containerTitle={title}
          />
        )}

        {!pending && (
          <>
            <Button
              variant="ghost"
              size="sm"
              title={lastEdit ?? "Version history"}
              aria-label={`Version history${visitFresh ? ", changed since your last visit" : ""}`}
              onClick={onOpenHistory}
            >
              <History />
              {!phone && " History"}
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
              aria-expanded={shareOpen}
              onClick={(event) => onToggleShare(event.currentTarget)}
            >
              <Share />
              {!phone && " Share"}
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

            {!docked && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="Page details"
                title="Page details"
                aria-expanded={detailsExpanded}
                onClick={onToggleDetails}
              >
                <PanelRight />
              </Button>
            )}
          </>
        )}
      </div>
    </header>
  );
}
