"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, FileText, MessageSquare, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { DESKTOP_DETAILS_DRAWER_CLASS_NAME } from "@/components/dashboard/row-frames";
import { DetailBlock } from "@/components/dashboard/workspace-admin-views";
import { DocumentHeadingOutline } from "@/components/dashboard/document-heading-outline";
import type { DocumentOutlineEntry } from "@/components/dashboard/document-heading-outline-model";
import { Face } from "@/components/dashboard/face";
import type { PageCollaboratorRow } from "./page-details-model";

/**
 * Outer right-hand Summary, Contents & Collaborators drawer for Pages, matching
 * ChannelDetails across desktop (`xl+` docked rail) and phone / `< xl` viewports
 * (full-screen paper sheet on mobile, right-edge slide-over on tablet).
 */
export function PageDetailsDrawer({
  pageTitle,
  headRevision,
  summaryExcerpt,
  lastEdit,
  conversationCount,
  outlineEntries = [],
  activeOutlineId,
  onSelectOutlineEntry,
  getOutlineEntryLink,
  collaborators,
  onOpenConversations,
  overlayOpen = false,
  onCloseOverlay,
}: {
  readonly pageTitle?: string;
  readonly headRevision: number;
  readonly summaryExcerpt: string | null;
  readonly lastEdit: string | null;
  readonly conversationCount: number;
  readonly outlineEntries?: readonly DocumentOutlineEntry[];
  readonly activeOutlineId?: string | null;
  readonly onSelectOutlineEntry?: (entry: DocumentOutlineEntry) => void;
  readonly getOutlineEntryLink?: (entry: DocumentOutlineEntry) => string | null;
  readonly collaborators: readonly PageCollaboratorRow[];
  readonly onOpenConversations?: () => void;
  readonly overlayOpen?: boolean;
  readonly onCloseOverlay?: () => void;
}) {
  useEffect(() => {
    if (!overlayOpen || !onCloseOverlay) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseOverlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overlayOpen, onCloseOverlay]);

  const handleSelectOutline = onSelectOutlineEntry
    ? (entry: DocumentOutlineEntry) => {
        if (overlayOpen) onCloseOverlay?.();
        onSelectOutlineEntry(entry);
      }
    : undefined;

  const handleOpenConversations = onOpenConversations
    ? () => {
        if (overlayOpen) onCloseOverlay?.();
        onOpenConversations();
      }
    : undefined;

  const detailsBody = (
    <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto">
      <div className="app-material-scroll-content min-h-full space-y-4 p-4">
        <DetailBlock
          title="Summary"
          icon={<FileText className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
        >
          <div className="space-y-2 text-[13.5px] font-normal leading-[1.7] text-foreground [overflow-wrap:anywhere]">
            {summaryExcerpt ? (
              <p>{summaryExcerpt}</p>
            ) : (
              <p className="text-muted-foreground">No body text yet.</p>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11.5px] font-normal leading-4 text-muted-foreground tabular-nums">
            <span>{lastEdit ?? `Revision r${headRevision}`}</span>
            {conversationCount > 0 && handleOpenConversations && (
              <button
                type="button"
                onClick={handleOpenConversations}
                className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <MessageSquare className="size-3" aria-hidden="true" />
                <span>{conversationCount}</span>
              </button>
            )}
          </div>
        </DetailBlock>

        {handleSelectOutline && outlineEntries.length > 0 && (
          <DocumentHeadingOutline
            entries={outlineEntries}
            activeId={activeOutlineId}
            onSelect={handleSelectOutline}
            getEntryLink={getOutlineEntryLink}
          />
        )}

        {collaborators.length > 0 && (
          <DetailBlock
            title="Collaborators"
            icon={<Users className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
          >
            <ul className="space-y-2.5 text-sm">
              {collaborators.map((entry) => (
                <li key={entry.key} className="flex items-center gap-2.5">
                  <Face
                    of={entry.face}
                    size="sm"
                    shape="circle"
                    glass={false}
                    status={entry.active ? "online" : undefined}
                    className="shrink-0"
                  />
                  <div className="min-w-0 flex-1 truncate">
                    <span className="font-medium text-foreground">{entry.name}</span>
                    <span className="ml-1.5 text-xs text-muted-foreground">{entry.status}</span>
                  </div>
                </li>
              ))}
            </ul>
          </DetailBlock>
        )}
      </div>
    </div>
  );

  if (overlayOpen && onCloseOverlay && typeof document !== "undefined") {
    return createPortal(
      <div
        className="xmatrix-app fixed inset-0 z-[var(--z-overlay)] flex justify-end bg-black/15"
        role="dialog"
        aria-modal="true"
        aria-label="Page details"
        data-testid="page-details-drawer"
        onClick={(event) => {
          if (event.target === event.currentTarget) onCloseOverlay();
        }}
      >
        <div
          data-details-drawer="overlay"
          className="app-details app-mobile-channel-details-surface flex min-h-0 w-full flex-col bg-background md:max-w-[22rem] md:border-l md:border-border"
        >
          <header className="app-detail-sheet app-paper-tile app-mobile-channel-details-header flex shrink-0 items-center gap-2 px-4 py-3">
            <button
              type="button"
              title="Back to page"
              aria-label="Back to page"
              onClick={onCloseOverlay}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted/30 hover:text-foreground"
            >
              <ChevronLeft className="size-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-semibold">Page details</h2>
              {pageTitle && (
                <p className="truncate text-sm text-muted-foreground" title={pageTitle}>
                  {pageTitle}
                </p>
              )}
            </div>
          </header>
          {detailsBody}
        </div>
      </div>,
      document.body,
    );
  }

  return (
    <aside
      aria-label="Page details"
      data-testid="page-details-drawer"
      className={cn(DESKTOP_DETAILS_DRAWER_CLASS_NAME, "xl:flex")}
    >
      {detailsBody}
    </aside>
  );
}
