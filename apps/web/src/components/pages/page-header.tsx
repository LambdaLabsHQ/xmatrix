"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CornerLeftUp,
  FileText,
  History,
  ImagePlus,
  Lock,
  MessageSquare,
  MoreHorizontal,
  PanelRight,
  Play,
  Share,
  Trash2,
  Undo2,
} from "lucide-react";
import type { PageSummary } from "@/lib/pages/page-client";
import { CHANNEL_HEADER_BAR_CLASS_NAME } from "@/components/dashboard/row-frames";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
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
  readonly mode: "page" | "changes" | "history";
  readonly onSelectMode?: (mode: "page" | "changes") => void;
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
    onSelectMode,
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

  const canRename = Boolean(canEdit && !pending && drawn && onRenameTitle);

  const headerClassName = phone
    ? "flex shrink-0 flex-wrap items-center gap-1.5 px-[var(--mobile-content-inset,1.75rem)] py-1"
    : cn(CHANNEL_HEADER_BAR_CLASS_NAME, "items-center");

  if (mode === "history") {
    return (
      <DocumentHeaderFrame
        className={headerClassName}
        testId="page-controls"
        left={
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {historyBar}
          </div>
        }
      />
    );
  }

  const showInsertMedia = Boolean(canEdit && drawn && onInsertMedia);
  const showChanges = Boolean(drawn && changeCount > 0);
  const modeSwitch = !pending && page && onSelectMode && (page.headRevision > 1 || mode === "changes") ? (
    <div
      role="group"
      aria-label="Page view"
      data-testid="page-view-mode-toggle"
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 bg-foreground/[0.045] p-[2px]",
        phone ? "rounded-full" : "rounded-[10px]",
      )}
    >
      <button
        type="button"
        data-testid="page-view-mode-changes"
        aria-pressed={mode === "changes"}
        onClick={() => onSelectMode("changes")}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 px-2.5 py-0.5 text-[12px] leading-[18px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
          phone ? "rounded-full" : "rounded-[7px]",
          mode === "changes"
            ? "bg-[var(--app-panel-paper,var(--background))] font-[640] text-foreground shadow-[0_1px_2px_oklch(0_0_0/0.06)]"
            : "font-[520] text-muted-foreground hover:text-foreground",
        )}
      >
        <span>Changes</span>
        {visitFresh && mode !== "changes" && (
          <span
            aria-label="New changes since your last visit"
            data-testid="page-changes-new"
            className="size-[6px] flex-none rounded-full bg-[var(--m-ink-attention,var(--accent))]"
          />
        )}
      </button>
      <button
        type="button"
        data-testid="page-view-mode-document"
        aria-pressed={mode === "page"}
        onClick={() => onSelectMode("page")}
        className={cn(
          "inline-flex cursor-pointer items-center px-2.5 py-0.5 text-[12px] leading-[18px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
          phone ? "rounded-full" : "rounded-[7px]",
          mode === "page"
            ? "bg-[var(--app-panel-paper,var(--background))] font-[640] text-foreground shadow-[0_1px_2px_oklch(0_0_0/0.06)]"
            : "font-[520] text-muted-foreground hover:text-foreground",
        )}
      >
        <span>{phone ? "Doc" : "Document"}</span>
      </button>
    </div>
  ) : null;

  return (
    <DocumentHeaderFrame
      className={headerClassName}
      testId="page-controls"
      left={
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
            title={`Parent page: ${breadcrumbs[breadcrumbs.length - 1]!.title}`}
            aria-label={`Parent page: ${breadcrumbs[breadcrumbs.length - 1]!.title}`}
            className="inline-flex min-h-[32px] max-w-[11rem] shrink items-center gap-1 rounded-full bg-foreground/[0.05] px-2.5 py-1 text-xs font-medium text-muted-foreground active:bg-foreground/[0.09]"
          >
            <CornerLeftUp className="size-3 shrink-0 opacity-75" aria-hidden="true" />
            <span className="truncate">{breadcrumbs[breadcrumbs.length - 1]!.title}</span>
          </button>
        )}

        {phone && modeSwitch}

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
      }
      actions={
        <>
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
            {!phone && modeSwitch}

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
        </>
      }
    />
  );
}
