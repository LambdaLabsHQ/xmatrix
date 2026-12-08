"use client";

import { memo, useMemo, type ReactNode } from "react";
import { ArrowUpRight, X } from "lucide-react";
import type { PageMessageEdit } from "@xmatrix/protocol";
import type { ConversationPage } from "@/components/pages/conversation-page-cards";
import { useUnlinkConversationPage } from "@/components/pages/conversation-page-cards";
import { cn } from "@/lib/utils";
import { actionClass } from "@/components/ui/action-tone";
import { assignFlowLinkedMemoryEntries } from "./flow-linked-memory-model";
import { InlineRowPreview } from "./inline-row-preview";
import { MemoryActivityBadge } from "./memory-activity-badge";
import { memoryActivityFromLinkSource, resolveMemoryWindowActivity } from "./memory-activity-model";
import { MemoryLiveBlockWindow } from "./memory-live-block-window";
import { selectLatestMessageMemoryEmbeds, type InlineMemoryEmbedTarget } from "./message-memory-embeds-model";
import { pageStatusLine, usePageReferenceScope } from "./page-reference-chip";

export interface TimelineMemoryMessageLike {
  readonly id: string;
  readonly messageId?: string;
  readonly sentAt: string;
  readonly body: string;
  readonly recalledAt?: string | null;
  readonly senderKind?: string;
}

const EMPTY_LINKED_HEADER: readonly ConversationPage[] = [];

/** Computes both inline `page:<id>#section` embeds and Flow-body linked Memory assignments. */
export function useTimelineMemoryEmbeds({
  channelId,
  inPageMargin,
  timeline,
  pageEditsByMessage,
  linkedMemoryPages,
}: {
  readonly channelId: string | null;
  readonly inPageMargin: boolean;
  readonly timeline: readonly TimelineMemoryMessageLike[];
  readonly pageEditsByMessage: ReadonlyMap<string, readonly PageMessageEdit[]>;
  readonly linkedMemoryPages?: readonly ConversationPage[];
}) {
  const inlineMemoryEmbedsByMessage = useMemo(() => {
    if (inPageMargin || !channelId) return new Map<string, readonly InlineMemoryEmbedTarget[]>();
    return selectLatestMessageMemoryEmbeds(
      timeline.map((item) => {
        const key = item.messageId || item.id;
        const edits = pageEditsByMessage.get(key);
        return {
          id: key,
          body: item.body,
          recalled: Boolean(item.recalledAt),
          editedPageIds: edits?.map((edit) => edit.pageId),
        };
      }),
    );
  }, [channelId, inPageMargin, pageEditsByMessage, timeline]);

  const linkedMemoryAssignment = useMemo(() => {
    if (!channelId || !linkedMemoryPages?.length) {
      return {
        headerEntries: EMPTY_LINKED_HEADER,
        byMessageId: new Map<string, readonly ConversationPage[]>(),
      };
    }
    return assignFlowLinkedMemoryEntries(
      linkedMemoryPages,
      timeline.map((item) => {
        const key = item.messageId || item.id;
        const edits = pageEditsByMessage.get(key);
        const embeds = inlineMemoryEmbedsByMessage.get(key);
        return {
          id: key,
          sentAt: item.sentAt,
          body: item.body,
          recalled: Boolean(item.recalledAt),
          isAgent: item.senderKind === "agent",
          editedPageIds: edits?.map((edit) => edit.pageId),
          embeddedKeys: embeds?.map((embed) => embed.key),
        };
      }),
    );
  }, [channelId, inlineMemoryEmbedsByMessage, linkedMemoryPages, pageEditsByMessage, timeline]);

  return { inlineMemoryEmbedsByMessage, linkedMemoryAssignment };
}

/** Renders top-of-Flow placed Memory windows and pre-message linked Memory entries inside the scrollable Flow body. */
export const FlowTimelineMemoryHeader = memo(function FlowTimelineMemoryHeader({
  documentHeaderSlot,
  channelId,
  headerEntries,
  canWriteFlow,
}: {
  readonly documentHeaderSlot?: ReactNode;
  readonly channelId: string | null;
  readonly headerEntries: readonly ConversationPage[];
  readonly canWriteFlow: boolean;
}) {
  if (!documentHeaderSlot && (!channelId || headerEntries.length === 0)) return null;
  return (
    <>
      {documentHeaderSlot}
      {channelId && headerEntries.length > 0 && (
        <div className="mb-3 px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]">
          <FlowLinkedMemoryStrip
            entries={headerEntries}
            channelId={channelId}
            canWriteFlow={canWriteFlow}
            className="mt-0"
          />
        </div>
      )}
    </>
  );
});

/**
 * Renders linked/read Memory pages directly inside the Flow document stream:
 * - Section-scoped links (`blockId !== ""`) embed a live WYSIWYG `MemoryLiveBlockWindow`
 *   with an inline unlink action.
 * - Whole-page links/reads (`blockId === ""`) render compact flat-paper reference slips
 *   (never dumping an entire Memory page into the Flow) with a 1-line current status
 *   preview, direct open navigation, and inline unlink.
 */
export const FlowLinkedMemoryStrip = memo(function FlowLinkedMemoryStrip({
  entries,
  channelId,
  messageId,
  canWriteFlow = true,
  className,
}: {
  readonly entries: readonly ConversationPage[];
  readonly channelId: string;
  readonly messageId?: string;
  readonly canWriteFlow?: boolean;
  readonly className?: string;
}) {
  const scope = usePageReferenceScope();
  const unlink = useUnlinkConversationPage({
    spaceId: scope?.spaceId ?? "",
    conversationId: channelId,
    token: scope?.token ?? "",
  });

  if (!scope || entries.length === 0) return null;

  const sectionEntries = entries.filter((entry) => entry.blockId.trim().length > 0);
  const wholePageEntries = entries.filter((entry) => entry.blockId.trim().length === 0);
  const opening = messageId ? { from: { channelId, messageId } } : undefined;

  return (
    <div
      data-testid="flow-linked-memory"
      className={cn("mt-2 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-2", className)}
    >
      {sectionEntries.map((entry) => (
        <MemoryLiveBlockWindow
          key={`${entry.pageId}#${entry.blockId}`}
          spaceId={scope.spaceId}
          hostContainerId={channelId}
          pageId={entry.pageId}
          pageTitle={entry.page.title}
          blockId={entry.blockId}
          sectionTitle={entry.section?.title ?? null}
          focusTexts={entry.quote ? [entry.quote] : undefined}
          token={scope.token}
          canWriteHost={canWriteFlow}
          activity={memoryActivityFromLinkSource(entry.source)}
          collapsible
          hideWhenUnavailable
          onOpenPage={(pageId, blockId, focusTexts) => scope.onOpenPage(
            pageId,
            blockId ?? null,
            focusTexts?.length ? { ...opening, focusTexts } : opening,
          )}
          onUnlink={() => unlink.mutate(entry.pageId)}
          unlinkPending={unlink.isPending}
        />
      ))}
      {wholePageEntries.length > 0 && (
        <div className="flex flex-col gap-1.5" data-testid="flow-linked-memory-refs">
          {wholePageEntries.map((entry) => {
            const detail = entry.quote ? `“${entry.quote}”` : pageStatusLine(entry.page, "");
            const entryActivity = resolveMemoryWindowActivity({
              explicitActivity: memoryActivityFromLinkSource(entry.source),
              hostContainerId: channelId,
              revisionInfo: entry.page.revisionInfo,
            });
            return (
              <div
                key={entry.pageId}
                data-testid="flow-linked-memory-ref"
                data-page-id={entry.pageId}
                data-memory-activity={entryActivity}
                onClick={(event) => event.stopPropagation()}
                className="group/ref flex w-full min-w-0 items-start justify-between gap-2 rounded-[10px] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_13%,var(--app-panel-paper,oklch(0.976_0.005_85)))] px-3.5 py-2 md:px-4"
              >
                <button
                  type="button"
                  onClick={() => scope.onOpenPage(entry.pageId, null, opening)}
                  className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 text-left focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <MemoryActivityBadge activity={entryActivity} testId="flow-linked-memory-badge" />
                    <span className="truncate text-[13.5px] font-[650] text-foreground group-hover/ref:underline group-hover/ref:underline-offset-2">
                      {entry.page.title}
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground/75 transition-colors group-hover/ref:text-foreground"
                    />
                  </span>
                  {detail ? (
                    <span className={cn("truncate text-[12px] leading-[18px] text-muted-foreground", entry.quote && "italic")}>
                      <InlineRowPreview text={detail} />
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  data-testid="flow-linked-memory-unlink"
                  title={`Unlink ${entry.page.title} from this flow`}
                  aria-label={`Unlink ${entry.page.title}`}
                  disabled={unlink.isPending}
                  onClick={() => unlink.mutate(entry.pageId)}
                  className={actionClass(
                    { variant: "quiet", size: "icon-sm" },
                    "-mr-1.5 cursor-pointer text-muted-foreground opacity-70 hover:text-foreground hover:opacity-100",
                  )}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
