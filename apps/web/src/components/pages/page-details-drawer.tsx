"use client";

import { FileText, MessageSquare, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { DESKTOP_DETAILS_DRAWER_CLASS_NAME } from "@/components/dashboard/row-frames";
import { DetailBlock } from "@/components/dashboard/workspace-admin-views";
import { DocumentHeadingOutline } from "@/components/dashboard/document-heading-outline";
import type { DocumentOutlineEntry } from "@/components/dashboard/document-heading-outline-model";
import { Face } from "@/components/dashboard/face";
import type { PageCollaboratorRow } from "./page-details-model";

/**
 * Outer right-hand Summary & Collaborators drawer for Pages, matching
 * ChannelDetails's visual frame so Channels and Pages share one layout.
 */
export function PageDetailsDrawer({
  headRevision,
  summaryExcerpt,
  lastEdit,
  conversationCount,
  outlineEntries = [],
  onSelectOutlineEntry,
  collaborators,
  onOpenConversations,
}: {
  readonly headRevision: number;
  readonly summaryExcerpt: string | null;
  readonly lastEdit: string | null;
  readonly conversationCount: number;
  readonly outlineEntries?: readonly DocumentOutlineEntry[];
  readonly onSelectOutlineEntry?: (entry: DocumentOutlineEntry) => void;
  readonly collaborators: readonly PageCollaboratorRow[];
  readonly onOpenConversations?: () => void;
}) {
  return (
    <aside
      aria-label="Page details"
      data-testid="page-details-drawer"
      className={cn(DESKTOP_DETAILS_DRAWER_CLASS_NAME, "xl:flex")}
    >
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
              {conversationCount > 0 && onOpenConversations && (
                <button
                  type="button"
                  onClick={onOpenConversations}
                  className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <MessageSquare className="size-3" aria-hidden="true" />
                  <span>{conversationCount}</span>
                </button>
              )}
            </div>
          </DetailBlock>

          {onSelectOutlineEntry && outlineEntries.length > 0 && (
            <DocumentHeadingOutline
              entries={outlineEntries}
              onSelect={onSelectOutlineEntry}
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
    </aside>
  );
}
