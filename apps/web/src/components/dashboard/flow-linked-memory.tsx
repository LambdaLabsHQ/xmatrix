"use client";

import { memo, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, X } from "lucide-react";
import {
  messageReferenceSpans,
  sanitizePageTitle,
  type PageCursorTrailEntry,
  type PageMessageEdit,
} from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi } from "@/lib/pages/page-client";
import type { ConversationPage } from "@/components/pages/conversation-page-cards";
import { useUnlinkConversationPage } from "@/components/pages/conversation-page-cards";
import { PageCollaborativeCursor } from "@/components/pages/collaborative-cursor";
import { cn } from "@/lib/utils";
import { actionClass } from "@/components/ui/action-tone";
import type { PlacedMemoryCursor } from "./channel-attention-projection";
import { assignFlowLinkedMemoryEntries, groupFlowMemoryTrailItems } from "./flow-linked-memory-model";
import { InlineRowPreview } from "./inline-row-preview";
import { MemoryActivityBadge } from "./memory-activity-badge";
import {
  isLatestRevisionAuthoredInFlow,
  memoryActivityFromLinkSource,
  resolveMemoryWindowActivity,
} from "./memory-activity-model";
import {
  projectMemoryCursorTrail,
  type MemoryTrailContextChip,
  type ProjectedMemoryTrailItem,
} from "./memory-cursor-trail-model";
import { MemoryLiveBlockWindow } from "./memory-live-block-window";
import { selectLatestMessageMemoryEmbeds, type InlineMemoryEmbedTarget } from "./message-memory-embeds-model";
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
  readonly contextChips: readonly MemoryTrailContextChip[];
}

const EMPTY_LINKED_HEADER: readonly ConversationPage[] = [];
const EMPTY_TRAIL_ENTRIES: readonly PageCursorTrailEntry[] = [];
const EMPTY_LIVE_CURSORS: readonly PlacedMemoryCursor[] = [];

/** Reads the durable Memory cursor trail for a Flow conversation. */
export function useConversationMemoryCursorTrail(
  channelId: string | null,
  token: string | null,
): readonly PageCursorTrailEntry[] {
  const { user } = useAuth();
  const query = useQuery<{ spaceId: string; entries: PageCursorTrailEntry[] }>({
    queryKey: xmatrixQueryKeys.domain(
      { userId: user?.id ?? "anonymous" },
      "conversation-memory-cursor-trail",
      [channelId ?? ""],
    ),
    enabled: Boolean(channelId && token && user?.id),
    staleTime: 15_000,
    refetchInterval: () => refetchUnlessHumanPush(30_000),
    retry: false,
    queryFn: ({ signal }) => pageApi.conversationCursorTrail(channelId!, token!, signal),
  });
  return query.data?.entries ?? EMPTY_TRAIL_ENTRIES;
}

/** Computes inline `page:<id>#section` embeds, durable cursor-trail Memory slices, and live cursor-following windows. */
export function useTimelineMemoryEmbeds({
  channelId,
  token,
  inPageMargin,
  timeline,
  pageEditsByMessage,
  linkedMemoryPages,
  liveMemoryCursors = EMPTY_LIVE_CURSORS,
}: {
  readonly channelId: string | null;
  readonly token?: string | null;
  readonly inPageMargin: boolean;
  readonly timeline: readonly TimelineMemoryMessageLike[];
  readonly pageEditsByMessage: ReadonlyMap<string, readonly PageMessageEdit[]>;
  readonly linkedMemoryPages?: readonly ConversationPage[];
  readonly liveMemoryCursors?: readonly PlacedMemoryCursor[];
}) {
  const trailEntries = useConversationMemoryCursorTrail(inPageMargin ? null : channelId, token ?? null);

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
        };
      }),
    [inlineMemoryEmbedsByMessage, pageEditsByMessage, timeline],
  );

  const pageTitleLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const page of linkedMemoryPages ?? []) {
      map.set(page.pageId, sanitizePageTitle(page.page.title) ?? "Untitled");
    }
    return map;
  }, [linkedMemoryPages]);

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

  const confirmedPageIds = useMemo(() => {
    const ids = new Set<string>(editedWholePageIds);
    for (const page of linkedMemoryPages ?? []) {
      if (
        page.source !== "read"
        || Boolean(page.quote)
        || (channelId && isLatestRevisionAuthoredInFlow(page.page.revisionInfo, channelId))
      ) {
        ids.add(page.pageId);
      }
    }
    for (const message of flowMessages) {
      if (message.recalled || !message.body) continue;
      for (const span of messageReferenceSpans(message.body)) {
        if (span.kind === "page") ids.add(span.pageId);
      }
    }
    return ids;
  }, [channelId, editedWholePageIds, flowMessages, linkedMemoryPages]);

  const embeddedSectionKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const targets of inlineMemoryEmbedsByMessage.values()) {
      for (const target of targets) keys.add(target.key);
    }
    return keys;
  }, [inlineMemoryEmbedsByMessage]);

  const embeddedPageIdsByMessage = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const [messageId, targets] of inlineMemoryEmbedsByMessage) {
      const ids = new Set<string>();
      for (const target of targets) ids.add(target.pageId);
      if (ids.size > 0) map.set(messageId, ids);
    }
    return map;
  }, [inlineMemoryEmbedsByMessage]);

  const trailProjection = useMemo(() => {
    if (!channelId || inPageMargin) {
      return {
        slicesByMessageId: new Map<string, readonly ProjectedMemoryTrailItem[]>(),
        contextChipsByMessageId: new Map<string, readonly MemoryTrailContextChip[]>(),
        activeLiveItems: [] as readonly ProjectedMemoryTrailItem[],
        trailCoveredPageIds: new Set<string>(),
        readersByTargetKey: new Map(),
        readersByPageId: new Map(),
        updatedTargetKeys: new Set<string>(),
        focusTextsByTargetKey: new Map<string, readonly string[]>(),
        activeCursorsByTargetKey: new Map(),
      };
    }
    return projectMemoryCursorTrail({
      trailEntries,
      liveMemoryCursors,
      messages: flowMessages,
      confirmedPageIds,
      editedWholePageIds,
      editedPageIdsByMessage,
      embeddedSectionKeys,
      embeddedPageIdsByMessage,
      pageTitleLookup,
    });
  }, [channelId, confirmedPageIds, editedPageIdsByMessage, editedWholePageIds, embeddedPageIdsByMessage, embeddedSectionKeys, flowMessages, inPageMargin, liveMemoryCursors, pageTitleLookup, trailEntries]);

  const attributedInlineMemoryEmbedsByMessage = useMemo(() => {
    if (inlineMemoryEmbedsByMessage.size === 0) return inlineMemoryEmbedsByMessage;
    const enriched = new Map<string, readonly InlineMemoryEmbedTarget[]>();
    for (const [messageId, targets] of inlineMemoryEmbedsByMessage) {
      enriched.set(
        messageId,
        targets.map((target) => {
          const readers = trailProjection.readersByTargetKey.get(target.key)
            ?? trailProjection.readersByPageId.get(target.pageId);
          const isUpdated = trailProjection.updatedTargetKeys.has(target.key);
          const focusTexts = trailProjection.focusTextsByTargetKey.get(target.key);
          const activeCursors = trailProjection.activeCursorsByTargetKey.get(target.key);
          return (readers && readers.length > 0) || isUpdated || (focusTexts && focusTexts.length > 0) || (activeCursors && activeCursors.length > 0)
            ? {
                ...target,
                ...(isUpdated ? { activity: "updated" as const } : {}),
                ...(readers && readers.length > 0 ? { readers } : {}),
                ...(focusTexts && focusTexts.length > 0 ? { focusTexts } : {}),
                ...(activeCursors && activeCursors.length > 0 ? { activeCursors } : {}),
              }
            : target;
        }),
      );
    }
    return enriched;
  }, [
    inlineMemoryEmbedsByMessage,
    trailProjection.activeCursorsByTargetKey,
    trailProjection.focusTextsByTargetKey,
    trailProjection.readersByPageId,
    trailProjection.readersByTargetKey,
    trailProjection.updatedTargetKeys,
  ]);

  const linkedMemoryAssignment = useMemo(() => {
    if (!channelId) {
      return {
        headerEntries: EMPTY_LINKED_HEADER,
        byMessageId: new Map<string, FlowMessageMemoryBundle>(),
      };
    }
    // Keep legacy `page_links` strictly for confirmed-relevant pages (edited, cited, explicitly linked,
    // or anchored discussions) not already rendered by cursor-trail slices. Historical exploratory
    // `source === "read"` links without confirmation stay out of the Flow stream.
    const uncoveredLinks = (linkedMemoryPages ?? []).filter((entry) => {
      if (entry.quote) return true;
      if (trailProjection.trailCoveredPageIds.has(entry.pageId)) return false;
      if (entry.source === "read" && !confirmedPageIds.has(entry.pageId)) return false;
      return true;
    });
    const legacy = uncoveredLinks.length > 0
      ? assignFlowLinkedMemoryEntries(uncoveredLinks, flowMessages)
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
        byMessageId.set(id, { legacyEntries, trailItems, contextChips: [] });
      }
    }
    return {
      headerEntries: legacy.headerEntries,
      byMessageId,
    };
  }, [channelId, confirmedPageIds, flowMessages, linkedMemoryPages, trailProjection]);

  return {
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

/** Renders live cursor-following Memory windows while an Agent is actively reading or editing Memory mid-turn. */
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
      className={cn("mt-2 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-2", className)}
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
        readers={item.readers}
        activeCursors={item.activeCursors}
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
      onClick={(event) => event.stopPropagation()}
      className="group/ref flex w-full min-w-0 items-center justify-between gap-2 rounded-[10px] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_13%,var(--app-panel-paper,oklch(0.976_0.005_85)))] px-3.5 py-2 md:px-4"
    >
      <button
        type="button"
        onClick={() => scope.onOpenPage(item.pageId, null, opening)}
        className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-1.5 text-left focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <MemoryActivityBadge
          activity={item.activity}
          readers={item.activity === "read" ? item.readers : undefined}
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
            cn(
              "-mr-1.5 cursor-pointer text-muted-foreground transition-opacity hover:text-foreground hover:opacity-100",
              item.activity === "read"
                ? "opacity-25 group-hover/ref:opacity-85 focus-visible:opacity-100 pointer-coarse:opacity-65"
                : "opacity-70",
            ),
          )}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
});

const CompactMemoryReadGroup = memo(function CompactMemoryReadGroup({
  items,
  readers,
  channelId,
  messageId,
  onUnlink,
  unlinkPending,
}: {
  readonly items: readonly ProjectedMemoryTrailItem[];
  readonly readers: readonly { readonly id: string; readonly label: string }[];
  readonly channelId: string;
  readonly messageId?: string;
  readonly onUnlink?: (pageId: string) => void;
  readonly unlinkPending?: boolean;
}) {
  const scope = usePageReferenceScope();
  if (!scope || items.length === 0) return null;
  const opening = messageId ? { from: { channelId, messageId } } : undefined;

  return (
    <div
      data-testid="flow-linked-memory-read-group"
      data-memory-activity="read"
      onClick={(event) => event.stopPropagation()}
      className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-[10px] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_11%,var(--app-panel-paper,oklch(0.976_0.005_85)))] px-3.5 py-2 md:px-4"
    >
      <div className="flex shrink-0 items-center gap-1.5">
        <MemoryActivityBadge
          activity="read"
          readers={readers.length > 0 ? readers : undefined}
          testId="flow-linked-memory-badge"
        />
        <span className="text-[11.5px] font-medium tabular-nums text-muted-foreground/85">
          {items.length} pages
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {items.map((item) => {
          const displayTitle = sanitizePageTitle(item.pageTitle) ?? "Memory";
          return (
            <span
              key={item.key}
              data-testid="flow-linked-memory-ref"
              data-page-id={item.pageId}
              data-memory-activity={item.activity}
              className="group/chip inline-flex max-w-full items-center gap-1 rounded-[7px] bg-[color-mix(in_oklch,var(--foreground)_5%,var(--app-panel-paper,var(--background)))] py-0.5 pr-1.5 pl-2 text-[12.5px] font-medium text-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--foreground)_9%,var(--app-panel-paper,var(--background)))]"
            >
              <button
                type="button"
                onClick={() => scope.onOpenPage(item.pageId, null, opening)}
                className="inline-flex min-w-0 cursor-pointer items-center gap-1 text-left focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
              >
                <span className="truncate">{displayTitle}</span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3 shrink-0 text-muted-foreground/75 transition-colors group-hover/chip:text-foreground"
                />
              </button>
              {onUnlink ? (
                <button
                  type="button"
                  data-testid="flow-linked-memory-unlink"
                  title={`Unlink ${displayTitle} from this flow`}
                  aria-label={`Unlink ${displayTitle}`}
                  disabled={unlinkPending}
                  onClick={() => onUnlink(item.pageId)}
                  className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover/chip:opacity-80 focus-visible:opacity-100 pointer-coarse:opacity-65"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              ) : null}
            </span>
          );
        })}
      </div>
    </div>
  );
});

/**
 * Renders linked/read Memory pages directly inside the Flow document stream:
 * - Cursor-trail section visits (`blockId !== ""`) embed live WYSIWYG `MemoryLiveBlockWindow` slices
 *   with active Agent cursor pills when the Agent is focused there.
 * - Consecutive whole-page trail reads (`>= 2`) collapse into one compact flat-paper digest strip.
 * - Single whole-page trail reads/links (`blockId === ""`) render compact flat-paper reference slips.
 * - Secondary `outline` / `injected` visits render compact context chips without inflating the Flow.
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

  const groupedTrailSlots = groupFlowMemoryTrailItems(trailItems);
  const sectionEntries = legacyEntries.filter((entry) => entry.blockId.trim().length > 0);
  const wholePageEntries = legacyEntries.filter((entry) => entry.blockId.trim().length === 0);
  const opening = messageId ? { from: { channelId, messageId } } : undefined;

  return (
    <div
      data-testid="flow-linked-memory"
      className={cn("mt-2 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-2", className)}
    >
      {groupedTrailSlots.map((slot) => (
        slot.kind === "read-group" ? (
          <CompactMemoryReadGroup
            key={slot.key}
            items={slot.items}
            readers={slot.readers}
            channelId={channelId}
            messageId={messageId}
            onUnlink={(pageId) => unlink.mutate(pageId)}
            unlinkPending={unlink.isPending}
          />
        ) : (
          <TrailMemoryEntryCard
            key={slot.item.key}
            item={slot.item}
            channelId={channelId}
            messageId={messageId}
            canWriteFlow={canWriteFlow}
            onUnlink={(pageId) => unlink.mutate(pageId)}
            unlinkPending={unlink.isPending}
          />
        )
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
