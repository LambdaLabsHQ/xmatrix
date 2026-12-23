"use client";

import { memo, useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, X } from "lucide-react";
import {
  sanitizePageTitle,
  type ChannelOpenBundlePageSummary,
  type PageCursorTrailEntry,
  type PageMessageEdit,
} from "@xmatrix/protocol";
import { pageReferenceSummaryQueryKey } from "@/lib/pages/page-document-query";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { shouldRetryXMatrixQuery, xmatrixRetryDelayMs } from "@/lib/query/api-client";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi } from "@/lib/pages/page-client";
import type { ConversationPage } from "@/components/pages/conversation-page-cards";
import { useUnlinkConversationPage } from "@/components/pages/conversation-page-cards";
import { PageCollaborativeCursor } from "@/components/pages/collaborative-cursor";
import { cn } from "@/lib/utils";
import { actionClass } from "@/components/ui/action-tone";
import type { PlacedMemoryCursor } from "./channel-attention-projection";
import { assignFlowLinkedMemoryEntries, type FlowLinkedMemoryCandidate } from "./flow-linked-memory-model";
import { InlineRowPreview } from "./inline-row-preview";
import { MEMORY_SHEET_CLASS, MemoryActivityBadge } from "./memory-activity-badge";
import {
  isLatestRevisionAuthoredInFlow,
  memoryActivityFromLinkSource,
  resolveMemoryWindowActivity,
} from "./memory-activity-model";
import {
  projectMemoryCursorTrail,
  type ProjectedMemoryTrailItem,
} from "./memory-cursor-trail-model";
import { MemoryLiveBlockWindow } from "./memory-live-block-window";
import {
  memoryEmbedTargetKey,
  selectLatestMessageMemoryEmbeds,
  type InlineMemoryEmbedTarget,
} from "./message-memory-embeds-model";
import { pageStatusLine, usePageReferenceScope } from "./page-reference-chip";
import { refetchUnlessHumanPush } from "./workspace-resource-push";

export interface TimelineMemoryMessageLike {
  readonly id: string;
  readonly messageId?: string;
  readonly sentAt: string;
  readonly editedAt?: string | null;
  readonly body: string;
  readonly recalledAt?: string | null;
  readonly senderKind?: string;
  readonly senderInstanceId?: string | null;
}

export interface FlowMessageMemoryBundle {
  readonly legacyEntries: readonly ConversationPage[];
  readonly trailItems: readonly ProjectedMemoryTrailItem[];
}

const EMPTY_LINKED_HEADER: readonly ConversationPage[] = [];
const EMPTY_TRAIL_ENTRIES: readonly PageCursorTrailEntry[] = [];
const EMPTY_LIVE_CURSORS: readonly PlacedMemoryCursor[] = [];

/** Reads the durable Memory cursor trail for a Flow conversation. */
function useConversationMemoryCursorTrail(
  channelId: string | null,
  token: string | null,
) {
  const { user } = useAuth();
  const query = useQuery<{ spaceId: string; entries: PageCursorTrailEntry[] }>({
    queryKey: xmatrixQueryKeys.domain(
      { userId: user?.id ?? "anonymous" },
      "conversation-memory-cursor-trail",
      [channelId ?? ""],
    ),
    enabled: Boolean(channelId && token && user?.id),
    staleTime: 15_000,
    ...flowLayoutRetention,
    refetchInterval: () => refetchUnlessHumanPush(30_000),
    retry: shouldRetryXMatrixQuery,
    retryDelay: xmatrixRetryDelayMs,
    queryFn: ({ signal }) => pageApi.conversationCursorTrail(channelId!, token!, signal),
  });
  return { entries: query.data?.entries ?? EMPTY_TRAIL_ENTRIES, loading: query.isLoading };
}

/** Computes updated-only inline `page:<id>#section` embeds, durable editing trail slices, quote anchors, and live editing windows. */
export function useTimelineMemoryEmbeds({
  channelId,
  spaceId,
  token,
  inPageMargin,
  suppressMemoryEmbeds = false,
  timeline,
  hasOlderMessages = false,
  ownerEligibleIds,
  pageEditsByMessage,
  linkedMemoryPages,
  pendingMemoryPages,
  liveMemoryCursors = EMPTY_LIVE_CURSORS,
}: {
  readonly channelId: string | null;
  readonly spaceId?: string | null;
  readonly token?: string | null;
  readonly inPageMargin: boolean;
  readonly suppressMemoryEmbeds?: boolean;
  readonly timeline: readonly TimelineMemoryMessageLike[];
  readonly hasOlderMessages?: boolean;
  readonly ownerEligibleIds?: ReadonlySet<string>;
  readonly pageEditsByMessage: ReadonlyMap<string, readonly PageMessageEdit[]>;
  readonly linkedMemoryPages?: readonly ConversationPage[];
  readonly pendingMemoryPages?: readonly FlowLinkedMemoryCandidate[] | null;
  readonly liveMemoryCursors?: readonly PlacedMemoryCursor[];
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const hideMemoryEmbeds = inPageMargin || suppressMemoryEmbeds;
  const { entries: trailEntries, loading: loadingMemoryTrail } = useConversationMemoryCursorTrail(hideMemoryEmbeds ? null : channelId, token ?? null);

  // Only sections actually updated in this Flow qualify for inline `page:<id>#<section>` expansion;
  // read-only / unedited section citations remain clickable inline chips.
  const updatedSectionKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const entry of trailEntries) {
      if (!entry.pageId || entry.verb !== "editing") continue;
      const blockId = entry.blockId.trim();
      if (blockId) keys.add(memoryEmbedTargetKey(entry.pageId, blockId));
    }
    for (const page of linkedMemoryPages ?? []) {
      const blockId = page.blockId.trim();
      if (!blockId) continue;
      const isUpdatedInFlow =
        page.source === "edit"
        || Boolean(channelId && isLatestRevisionAuthoredInFlow(page.page.revisionInfo, channelId));
      if (isUpdatedInFlow) {
        keys.add(memoryEmbedTargetKey(page.pageId, blockId));
      }
    }
    return keys;
  }, [channelId, linkedMemoryPages, trailEntries]);

  const inlineMemoryEmbedsByMessage = useMemo(() => {
    if (hideMemoryEmbeds || !channelId || updatedSectionKeys.size === 0) {
      return new Map<string, readonly InlineMemoryEmbedTarget[]>();
    }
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
      { allowedTargetKeys: updatedSectionKeys },
    );
  }, [channelId, hideMemoryEmbeds, pageEditsByMessage, timeline, updatedSectionKeys]);

  const flowMessages = useMemo(
    () =>
      timeline.map((item) => {
        const key = item.messageId || item.id;
        const edits = pageEditsByMessage.get(key);
        const embeds = inlineMemoryEmbedsByMessage.get(key);
        return {
          id: key,
          sentAt: item.sentAt,
          ...(item.editedAt ? { editedAt: item.editedAt } : {}),
          body: item.body,
          recalled: Boolean(item.recalledAt),
          isAgent: item.senderKind === "agent",
          senderInstanceId: item.senderInstanceId ?? null,
          editedPageIds: edits?.map((edit) => edit.pageId),
          embeddedKeys: embeds?.map((embed) => embed.key),
          canOwnMemory: ownerEligibleIds ? ownerEligibleIds.has(key) : true,
        };
      }),
    [inlineMemoryEmbedsByMessage, ownerEligibleIds, pageEditsByMessage, timeline],
  );

  // Use the same ownership rules before the document arrives. A pending
  // offscreen discussion must not delay the visible tail, and read-only links
  // never render inline cards so they cannot hold the opening frame.
  const pendingPlacement = useMemo(() => {
    if (!pendingMemoryPages?.length || hideMemoryEmbeds) return null;
    const renderablePending = pendingMemoryPages.filter(
      (entry) => Boolean(entry.quote) || !entry.source || entry.source === "edit" || entry.source === "manual",
    );
    if (!renderablePending.length) return null;
    const legacy = assignFlowLinkedMemoryEntries(renderablePending, flowMessages, { hasOlderMessages });
    const allowedTargetKeys = new Set(renderablePending.filter((entry) => entry.blockId)
      .map((entry) => memoryEmbedTargetKey(entry.pageId, entry.blockId)));
    const inline = selectLatestMessageMemoryEmbeds(flowMessages, { allowedTargetKeys });
    return {
      header: legacy.headerEntries.length > 0,
      rows: new Set([...legacy.byMessageId.keys(), ...inline.keys()]),
    };
  }, [flowMessages, hasOlderMessages, hideMemoryEmbeds, pendingMemoryPages]);

  const pageTitleLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const page of linkedMemoryPages ?? []) {
      map.set(page.pageId, sanitizePageTitle(page.page.title) ?? "Untitled");
    }
    if (spaceId && user?.id) {
      for (const entry of trailEntries) {
        if (map.has(entry.pageId)) continue;
        const summary = queryClient.getQueryData<ChannelOpenBundlePageSummary>(
          pageReferenceSummaryQueryKey(user.id, spaceId, entry.pageId),
        );
        if (summary?.title) {
          map.set(entry.pageId, sanitizePageTitle(summary.title) ?? "Untitled");
        }
      }
    }
    return map;
  }, [linkedMemoryPages, queryClient, spaceId, trailEntries, user?.id]);

  const editedWholePageIds = useMemo(() => {
    const ids = new Set<string>();
    for (const edits of pageEditsByMessage.values()) {
      for (const edit of edits) ids.add(edit.pageId);
    }
    return ids;
  }, [pageEditsByMessage]);

  const editedPageIdsByMessage = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const [messageId, edits] of pageEditsByMessage) {
      const ids = new Set<string>();
      for (const edit of edits) ids.add(edit.pageId);
      if (ids.size > 0) map.set(messageId, ids);
    }
    return map;
  }, [pageEditsByMessage]);

  const embeddedSectionKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const targets of inlineMemoryEmbedsByMessage.values()) {
      for (const target of targets) keys.add(target.key);
    }
    return keys;
  }, [inlineMemoryEmbedsByMessage]);

  const trailProjection = useMemo(() => {
    if (!channelId || hideMemoryEmbeds) {
      return {
        slicesByMessageId: new Map<string, readonly ProjectedMemoryTrailItem[]>(),
        activeLiveItems: [] as readonly ProjectedMemoryTrailItem[],
        trailCoveredPageIds: new Set<string>(),
        updatedTargetKeys: new Set<string>(),
        focusTextsByTargetKey: new Map<string, readonly string[]>(),
        activeCursorsByTargetKey: new Map(),
      };
    }
    return projectMemoryCursorTrail({
      trailEntries,
      liveMemoryCursors,
      messages: flowMessages,
      hasOlderMessages,
      editedWholePageIds,
      editedPageIdsByMessage,
      embeddedSectionKeys,
      pageTitleLookup,
    });
  }, [channelId, editedPageIdsByMessage, editedWholePageIds, embeddedSectionKeys, flowMessages, hasOlderMessages, hideMemoryEmbeds, liveMemoryCursors, pageTitleLookup, trailEntries]);

  const attributedInlineMemoryEmbedsByMessage = useMemo(() => {
    if (inlineMemoryEmbedsByMessage.size === 0) return inlineMemoryEmbedsByMessage;
    const enriched = new Map<string, readonly InlineMemoryEmbedTarget[]>();
    for (const [messageId, targets] of inlineMemoryEmbedsByMessage) {
      enriched.set(
        messageId,
        targets.map((target) => {
          const focusTexts = trailProjection.focusTextsByTargetKey.get(target.key);
          const activeCursors = trailProjection.activeCursorsByTargetKey.get(target.key);
          return {
            ...target,
            activity: "updated" as const,
            ...(focusTexts && focusTexts.length > 0 ? { focusTexts } : {}),
            ...(activeCursors && activeCursors.length > 0 ? { activeCursors } : {}),
          };
        }),
      );
    }
    return enriched;
  }, [
    inlineMemoryEmbedsByMessage,
    trailProjection.activeCursorsByTargetKey,
    trailProjection.focusTextsByTargetKey,
  ]);

  const linkedMemoryAssignment = useMemo(() => {
    if (!channelId || suppressMemoryEmbeds) {
      return {
        headerEntries: EMPTY_LINKED_HEADER,
        byMessageId: new Map<string, FlowMessageMemoryBundle>(),
      };
    }
    // Keep legacy `page_links` strictly for passage-quoted discussion anchors (`quote`) or pages
    // actually updated in this Flow (not already rendered by cursor-trail slices or PageEditCards).
    // Read-only, auto-linked, referenced, and unquoted manual links stay out of the Flow stream.
    const uncoveredLinks = (linkedMemoryPages ?? []).filter((entry) => {
      if (entry.quote) return true;
      if (trailProjection.trailCoveredPageIds.has(entry.pageId)) return false;
      return (
        entry.source === "edit"
        || isLatestRevisionAuthoredInFlow(entry.page.revisionInfo, channelId)
      );
    });
    const legacy = uncoveredLinks.length > 0
      ? assignFlowLinkedMemoryEntries(uncoveredLinks, flowMessages, { hasOlderMessages })
      : { headerEntries: EMPTY_LINKED_HEADER, byMessageId: new Map<string, readonly ConversationPage[]>() };

    const messageIds = new Set<string>([
      ...legacy.byMessageId.keys(),
      ...trailProjection.slicesByMessageId.keys(),
    ]);
    const byMessageId = new Map<string, FlowMessageMemoryBundle>();
    for (const id of messageIds) {
      const legacyEntries = legacy.byMessageId.get(id) ?? [];
      const trailItems = trailProjection.slicesByMessageId.get(id) ?? [];
      if (legacyEntries.length > 0 || trailItems.length > 0) {
        byMessageId.set(id, { legacyEntries, trailItems });
      }
    }
    return {
      headerEntries: legacy.headerEntries,
      byMessageId,
    };
  }, [channelId, flowMessages, hasOlderMessages, linkedMemoryPages, suppressMemoryEmbeds, trailProjection]);

  return {
    hideMemoryEmbeds,
    loadingMemoryTrail,
    pendingPlacement,
    inlineMemoryEmbedsByMessage: attributedInlineMemoryEmbedsByMessage,
    linkedMemoryAssignment,
    activeLiveMemoryItems: trailProjection.activeLiveItems,
  };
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

/** Renders live cursor-following Memory windows while an Agent is actively editing or writing Memory mid-turn. */
export const FlowActiveMemoryCursorWindows = memo(function FlowActiveMemoryCursorWindows({
  items,
  channelId,
  canWriteFlow = true,
  className,
}: {
  readonly items: readonly ProjectedMemoryTrailItem[];
  readonly channelId: string;
  readonly canWriteFlow?: boolean;
  readonly className?: string;
}) {
  const scope = usePageReferenceScope();
  if (!scope || items.length === 0) return null;
  return (
    <div
      data-testid="flow-live-memory-cursor-windows"
      className={cn("mt-1.5 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-1.5", className)}
    >
      {items.map((item) => (
        <TrailMemoryEntryCard
          key={item.key}
          item={item}
          channelId={channelId}
          canWriteFlow={canWriteFlow}
        />
      ))}
    </div>
  );
});

const TrailMemoryEntryCard = memo(function TrailMemoryEntryCard({
  item,
  channelId,
  messageId,
  canWriteFlow = true,
  onUnlink,
  unlinkPending,
}: {
  readonly item: ProjectedMemoryTrailItem;
  readonly channelId: string;
  readonly messageId?: string;
  readonly canWriteFlow?: boolean;
  readonly onUnlink?: (pageId: string) => void;
  readonly unlinkPending?: boolean;
}) {
  const scope = usePageReferenceScope();
  if (!scope) return null;
  const opening = messageId ? { from: { channelId, messageId } } : undefined;
  const displayTitle = sanitizePageTitle(item.pageTitle);

  if (item.blockId.trim().length > 0) {
    return (
      <MemoryLiveBlockWindow
        spaceId={scope.spaceId}
        hostContainerId={channelId}
        pageId={item.pageId}
        pageTitle={displayTitle ?? undefined}
        blockId={item.blockId}
        focusTexts={item.focusTexts.length > 0 ? item.focusTexts : undefined}
        token={scope.token}
        canWriteHost={canWriteFlow}
        activity={item.activity}
        activeCursors={item.activeCursors}
        compactByDefault
        collapsible
        hideWhenUnavailable
        onOpenPage={(pageId, blockId, focusTexts) => scope.onOpenPage(
          pageId,
          blockId ?? null,
          focusTexts?.length ? { ...opening, focusTexts } : opening,
        )}
        onUnlink={onUnlink ? () => onUnlink(item.pageId) : undefined}
        unlinkPending={unlinkPending}
      />
    );
  }

  return (
    <div
      data-testid="flow-linked-memory-ref"
      data-page-id={item.pageId}
      data-memory-activity={item.activity}
      data-memory-live-cursor={item.activeCursors.length > 0 ? "true" : undefined}
      data-cursor-bounds="card"
      onClick={(event) => event.stopPropagation()}
      className={cn("group/ref flex w-full min-w-0 items-center justify-between gap-2 py-0.5", MEMORY_SHEET_CLASS)}
    >
      <button
        type="button"
        onClick={() => scope.onOpenPage(item.pageId, null, opening)}
        className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-1.5 text-left focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <MemoryActivityBadge
          activity={item.activity}
          testId="flow-linked-memory-badge"
        />
        <span className="truncate text-[13.5px] font-[650] text-foreground group-hover/ref:underline group-hover/ref:underline-offset-2">
          {displayTitle || "Memory"}
        </span>
        {item.scope === "changes" && (
          <span className="text-[12px] text-muted-foreground">· changes</span>
        )}
        {item.scope === "search" && item.focusTexts[0] && (
          <span className="truncate text-[12px] text-muted-foreground">· “{item.focusTexts[0]}”</span>
        )}
        <ArrowUpRight
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground/75 transition-colors group-hover/ref:text-foreground"
        />
      </button>
      {item.activeCursors.length > 0 && (
        <span className="inline-flex flex-wrap items-center gap-1">
          {item.activeCursors.map((cursor) => (
            <PageCollaborativeCursor
              key={`${cursor.actorKind}:${cursor.actorId}`}
              actorKey={`${cursor.actorKind}:${cursor.actorId}`}
              blockId={`memory:${item.pageId}:`}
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
      {onUnlink && (
        <button
          type="button"
          data-testid="flow-linked-memory-unlink"
          title={`Unlink ${displayTitle || "page"} from this flow`}
          aria-label={`Unlink ${displayTitle || "page"}`}
          disabled={unlinkPending}
          onClick={() => onUnlink(item.pageId)}
          className={actionClass(
            { variant: "quiet", size: "icon-sm" },
            "cursor-pointer text-muted-foreground opacity-70 transition-opacity hover:text-foreground hover:opacity-100",
          )}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
});

/**
 * Renders updated Memory slices and passage-quoted discussion anchors directly inside
 * the Flow document stream:
 * - Cursor-trail editing slices (`blockId !== ""`) embed live WYSIWYG `MemoryLiveBlockWindow` slices
 *   with active Agent cursor pills when the Agent is actively editing there.
 * - Whole-page editing trail items (`blockId === ""`) render compact flat-paper slips.
 * - Legacy `page_links` entries appear only for passage-quoted discussion anchors or updates
 *   authored in this Flow not already rendered by `PageEditCards` or cursor-trail slices.
 */
export const FlowLinkedMemoryStrip = memo(function FlowLinkedMemoryStrip({
  entries,
  bundle,
  channelId,
  messageId,
  canWriteFlow = true,
  className,
}: {
  readonly entries?: readonly ConversationPage[];
  readonly bundle?: FlowMessageMemoryBundle;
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

  const legacyEntries = bundle?.legacyEntries ?? entries ?? [];
  const trailItems = bundle?.trailItems ?? [];

  if (!scope || (legacyEntries.length === 0 && trailItems.length === 0)) {
    return null;
  }

  const sectionEntries = legacyEntries.filter((entry) => entry.blockId.trim().length > 0);
  const wholePageEntries = legacyEntries.filter((entry) => entry.blockId.trim().length === 0);
  const opening = messageId ? { from: { channelId, messageId } } : undefined;

  return (
    <div
      data-testid="flow-linked-memory"
      className={cn("mt-1.5 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-1.5", className)}
    >
      {trailItems.map((item) => (
        <TrailMemoryEntryCard
          key={item.key}
          item={item}
          channelId={channelId}
          messageId={messageId}
          canWriteFlow={canWriteFlow}
          onUnlink={(pageId) => unlink.mutate(pageId)}
          unlinkPending={unlink.isPending}
        />
      ))}
      {sectionEntries.map((entry) => (
        <MemoryLiveBlockWindow
          key={`${entry.pageId}#${entry.blockId}`}
          spaceId={scope.spaceId}
          hostContainerId={channelId}
          pageId={entry.pageId}
          pageTitle={sanitizePageTitle(entry.page.title) ?? "Untitled"}
          blockId={entry.blockId}
          sectionTitle={entry.section?.title ?? null}
          focusTexts={entry.quote ? [entry.quote] : undefined}
          token={scope.token}
          canWriteHost={canWriteFlow}
          activity={memoryActivityFromLinkSource(entry.source)}
          compactByDefault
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
            const displayTitle = sanitizePageTitle(entry.page.title) ?? "Untitled";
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
                className={cn("group/ref flex w-full min-w-0 items-start justify-between gap-2 py-0.5", MEMORY_SHEET_CLASS)}
              >
                <button
                  type="button"
                  onClick={() => scope.onOpenPage(entry.pageId, null, opening)}
                  className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 text-left focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <MemoryActivityBadge activity={entryActivity} testId="flow-linked-memory-badge" />
                    <span className="truncate text-[13.5px] font-[650] text-foreground group-hover/ref:underline group-hover/ref:underline-offset-2">
                      {displayTitle}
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
                  title={`Unlink ${displayTitle} from this flow`}
                  aria-label={`Unlink ${displayTitle}`}
                  disabled={unlink.isPending}
                  onClick={() => unlink.mutate(entry.pageId)}
                  className={actionClass(
                    { variant: "quiet", size: "icon-sm" },
                    "cursor-pointer text-muted-foreground opacity-70 hover:text-foreground hover:opacity-100",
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
