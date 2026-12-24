"use client";

import { Check, FileText, Loader2, MessageSquare, MoreHorizontal, Users } from "lucide-react";
import { DocumentDetailsDrawerFrame } from "@/components/document/document-details-drawer";
import { useActiveInvocationInspector } from "@/components/dashboard/invocation-inspector-context";
import { InvocationInspectorPanel } from "@/components/dashboard/invocation-inspector-panel";
import { actionClass } from "@/components/ui/action-tone";
import { DetailBlock } from "@/components/dashboard/workspace-admin-views";
import { DocumentHeadingOutline } from "@/components/dashboard/document-heading-outline";
import type { DocumentOutlineEntry } from "@/components/dashboard/document-heading-outline-model";
import { Face } from "@/components/dashboard/face";
import { LIVE_DOING } from "@/components/dashboard/live-work-mark";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import type { PageCollaboratorRow } from "./page-details-model";
import type { MarginConversation } from "./page-margin-model";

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
  conversations = [],
  canResolve = false,
  resolvingLinkIds,
  outlineEntries = [],
  activeOutlineId,
  onSelectOutlineEntry,
  getOutlineEntryLink,
  collaborators,
  onJumpToCollaborator,
  onInspectCollaborator,
  onOpenConversations,
  onOpenConversation,
  onResolveConversation,
  onForceResolveConversation,
  overlayOpen = false,
  onCloseOverlay,
}: {
  readonly pageTitle?: string;
  readonly headRevision: number;
  readonly summaryExcerpt: string | null;
  readonly lastEdit: string | null;
  readonly conversationCount: number;
  readonly conversations?: readonly MarginConversation[];
  readonly canResolve?: boolean;
  readonly resolvingLinkIds?: ReadonlySet<string>;
  readonly outlineEntries?: readonly DocumentOutlineEntry[];
  readonly activeOutlineId?: string | null;
  readonly onSelectOutlineEntry?: (entry: DocumentOutlineEntry) => void;
  readonly getOutlineEntryLink?: (entry: DocumentOutlineEntry) => string | null;
  readonly collaborators: readonly PageCollaboratorRow[];
  readonly onJumpToCollaborator?: (key: string) => void;
  readonly onInspectCollaborator?: (entry: PageCollaboratorRow, point: { x: number; y: number }) => void;
  readonly onOpenConversations?: () => void;
  readonly onOpenConversation?: (conversationId: string) => void;
  readonly onResolveConversation?: (linkId: string) => void;
  readonly onForceResolveConversation?: (linkId: string) => void;
  readonly overlayOpen?: boolean;
  readonly onCloseOverlay?: () => void;
}) {
  const locale = useReaderLocale();
  const zh = locale === "zh";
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

  const handleOpenConversation = onOpenConversation
    ? (conversationId: string) => {
        if (overlayOpen) onCloseOverlay?.();
        onOpenConversation(conversationId);
      }
    : undefined;

  const openConversations = conversations
    .filter((entry) => !entry.resolved)
    .sort((a, b) => Number(b.live) - Number(a.live) || Date.parse(b.activityAt) - Date.parse(a.activityAt));

  const detailsBody = (
    <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-x-none overscroll-y-contain touch-pan-y">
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
            <div className="space-y-0.5" data-testid="page-details-collaborators">
              {collaborators.map((entry) => {
                const canJump = Boolean((entry.canJump ?? entry.active) && onJumpToCollaborator);
                const dimmed = !entry.active;
                const titleBase = `${entry.name}${entry.isSelf ? " (you)" : ""}${entry.status ? ` · ${entry.status}` : ""}`;
                const content = (
                  <>
                    <Face
                      of={entry.face}
                      size="xs"
                      status={entry.avatarStatus ?? (entry.active ? "online" : undefined)}
                      className="shrink-0"
                    />
                    <span
                      className={cn(
                        "shrink-0 whitespace-nowrap text-[12px] font-semibold leading-tight",
                        dimmed ? "text-muted-foreground" : "text-foreground",
                      )}
                    >
                      {entry.name}
                    </span>
                    {entry.status && (
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate text-[12px] leading-tight",
                          entry.live ? LIVE_DOING : "text-muted-foreground",
                        )}
                      >
                        {entry.status}
                      </span>
                    )}
                  </>
                );
                const canInspect = Boolean(
                  entry.kind === "agent"
                  && (entry.instanceId || entry.conversationId)
                  && onInspectCollaborator,
                );
                return (
                  <div
                    key={entry.key}
                    className="relative w-full"
                    data-rail-collaborator={entry.kind ?? "user"}
                  >
                    {canJump ? (
                      <div className="group flex h-10 w-full max-w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-lg px-1.5 transition-colors hover:bg-foreground/[0.04]">
                        <button
                          type="button"
                          onClick={() => {
                            if (overlayOpen) onCloseOverlay?.();
                            onJumpToCollaborator?.(entry.key);
                          }}
                          title={zh ? `${titleBase}（点击定位到对应位置）` : `${titleBase} (click to jump to location)`}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          {content}
                        </button>
                        {canInspect && (
                          <button
                            type="button"
                            aria-label={`Inspect ${entry.name}`}
                            title={`Inspect ${entry.name}`}
                            onClick={(event) => {
                              const rect = event.currentTarget.getBoundingClientRect();
                              onInspectCollaborator?.(entry, { x: rect.left, y: rect.bottom });
                            }}
                            className={actionClass(
                              { variant: "quiet", size: "icon-sm" },
                              "opacity-70 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
                            )}
                          >
                            <MoreHorizontal className="size-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div
                        title={titleBase}
                        className="flex h-10 w-full max-w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-lg px-1.5"
                      >
                        {content}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </DetailBlock>
        )}

        {conversations.length > 0 && (
          <DetailBlock
            title="Linked"
            icon={<MessageSquare className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
          >
            <ul className="space-y-1.5 text-sm" data-testid="page-details-linked">
              {openConversations.slice(0, 6).map((item) => {
                const resolving = Boolean(item.linkId && resolvingLinkIds?.has(item.linkId));
                return (
                  <li key={item.conversationId} className="group flex items-start gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenConversation?.(item.conversationId)}
                      className="min-w-0 flex-1 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-foreground/[0.06]"
                    >
                      <span className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                          {item.name ?? "Conversation"}
                        </span>
                        {item.unread > 0 && (
                          <span className="shrink-0 rounded-full bg-primary px-1.5 text-[10px] font-bold leading-4 text-primary-foreground">
                            {item.unread}
                          </span>
                        )}
                      </span>
                      {item.quote && (
                        <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
                          “{item.quote}”
                        </span>
                      )}
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        {formatRelativeAge(item.activityAt) ?? ""}
                      </span>
                    </button>
                    {canResolve && item.linkId && onResolveConversation && (
                      resolving ? (
                        <div className="mt-1 flex shrink-0 items-center gap-1" data-page-resolve-state="resolving">
                          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                            <span>{zh ? "结晶中…" : "Crystallizing…"}</span>
                          </span>
                          {onForceResolveConversation && (
                            <button
                              type="button"
                              title={zh ? "不等待 AI，直接标记为已解决" : "Mark resolved without waiting for AI"}
                              aria-label={zh ? "不等待 AI，直接标记为已解决" : "Mark discussion resolved directly"}
                              onClick={() => onForceResolveConversation(item.linkId!)}
                              className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                            >
                              <Check className="size-3" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          title={zh ? "发起解决：让 AI 总结并结晶到页面" : "Start resolving: let AI summarize and crystallize into the page"}
                          aria-label={zh ? "发起解决" : "Resolve the discussion"}
                          onClick={() => onResolveConversation(item.linkId!)}
                          className="mt-1 hidden size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground group-hover:inline-flex"
                        >
                          <Check className="size-3.5" />
                        </button>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
            {(openConversations.length === 0 || conversations.length > openConversations.slice(0, 6).length) && handleOpenConversations && (
              <button
                type="button"
                onClick={handleOpenConversations}
                className="mt-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                All conversations ({conversations.length})
              </button>
            )}
          </DetailBlock>
        )}
      </div>
    </div>
  );

  const { entry: activeInvocation, close: closeInvocation } = useActiveInvocationInspector();

  return (
    <DocumentDetailsDrawerFrame
      ariaLabel={activeInvocation ? `Invocation details for ${activeInvocation.plainTitle}` : "Page details"}
      overlayAriaLabel={activeInvocation ? `Invocation details for ${activeInvocation.plainTitle}` : "Page details"}
      testId="page-details-drawer"
      overlayTitle={activeInvocation ? activeInvocation.plainTitle : "Page details"}
      overlaySubtitle={activeInvocation ? activeInvocation.subtitle : pageTitle}
      backLabel={activeInvocation ? "Back to details" : "Back to page"}
      overlayOpen={overlayOpen}
      onCloseOverlay={activeInvocation ? () => closeInvocation() : onCloseOverlay}
    >
      {activeInvocation ? (
        <InvocationInspectorPanel
          entry={activeInvocation}
          hideHeader={overlayOpen}
          onBack={() => closeInvocation({ keepOverlay: !overlayOpen })}
        />
      ) : (
        detailsBody
      )}
    </DocumentDetailsDrawerFrame>
  );
}
