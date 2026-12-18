"use client";

import { useMemo, useState, type RefObject } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import {
  markdownToPageJson,
  type PageBriefingRead,
  type PageSummary,
  type SpaceLiveOverviewRead,
} from "@xmatrix/protocol";
import {
  ArrowUpRight,
  ChevronRight,
  FileText,
  Loader2,
  Lock,
  MessageSquare,
  Radio,
  RefreshCw,
  ScrollText,
  X,
} from "lucide-react";

import { pageJsonToHast } from "@/components/dashboard/page-doc-hast";
import { renderPageHastToReact } from "@/components/dashboard/page-doc-react-renderer";
import { RICH_MESSAGE_CLASS_NAME } from "@/components/dashboard/row-frames";
import { mobileChatTimeLabel } from "@/components/dashboard/time-display";
import { useAuth } from "@/lib/auth-context";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { formatBriefingAsOf, OVERVIEW_CARD_CLASS, OverviewBriefings } from "./page-overview-briefing";
import type { OverviewWindow } from "./page-overview-model";

/** Reads the Space's opt-in Live Overview state, real-time digest, document blocks, and personal restricted overlay. */
export function useSpaceLiveOverview(spaceId: string | null, token: string, enabled = true) {
  const { user } = useAuth();
  return useQuery<SpaceLiveOverviewRead>({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-overview-live", [spaceId]),
    enabled: enabled && Boolean(spaceId && token && user?.id),
    staleTime: 15_000,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => pageApi.liveOverview(spaceId!, token, signal),
  });
}

const PAPER_TOOL_BUTTON =
  "inline-flex h-7 shrink-0 items-center gap-1 rounded-[6px] border-0 bg-transparent px-2 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-50";

/**
 * Primary left-column Live Overview document surface for Spaces that opted in.
 * Renders the bound open Live Overview Flow's live blocks directly in warm-paper
 * prose (supporting inline `channel:` / `page:` chips and selection-driven Discuss)
 * while offering 1-click navigation to the collaborative Flow, Agent rotation, and
 * layered official baseline + Space custom rules inspection.
 */
export function LiveOverviewDocumentPanel({
  spaceId,
  token,
  liveOverview,
  pages,
  onOpenConversation,
  onOpenSection,
  onOpenInternalLink,
}: {
  spaceId: string;
  token: string;
  liveOverview: SpaceLiveOverviewRead;
  pages: readonly PageSummary[];
  onOpenConversation: (conversationId: string) => void;
  onOpenSection: (pageId: string, blockId: string | null) => void;
  onOpenInternalLink?: (href: string) => boolean;
}) {
  const queryClient = useQueryClient();
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesPageDraft, setRulesPageDraft] = useState<string>(liveOverview.rulesPageId ?? "");

  const invalidate = () => void queryClient.invalidateQueries({
    predicate: ({ queryKey }) => queryKey.includes(spaceId) && queryKey.includes("page-overview-live"),
  });

  const rotate = useMutation({
    mutationFn: () => pageApi.rotateLiveOverview(spaceId, token),
    onSuccess: invalidate,
  });

  const saveRules = useMutation({
    mutationFn: (rulesPageId: string | null) => pageApi.updateLiveOverview(spaceId, token, { rulesPageId }),
    onSuccess: () => {
      invalidate();
      setRulesOpen(false);
    },
  });

  const openPages = useMemo(
    () => pages.filter((page) => page.accessMode === "open"),
    [pages],
  );

  const renderedBlocks = useMemo(() => liveOverview.blocks.map((block) => ({
    messageId: block.messageId,
    updatedAt: block.updatedAt,
    content: renderPageHastToReact(
      pageJsonToHast(markdownToPageJson(block.body), new Set<number>(), { count: 0 }),
      { onOpenInternalAppLink: onOpenInternalLink },
    ),
  })), [liveOverview.blocks, onOpenInternalLink]);

  const newestAt = liveOverview.digest?.updatedAt || liveOverview.blocks[0]?.updatedAt || null;
  const actionError = rotate.error
    ? userErrorMessage(rotate.error, "That didn't work")
    : saveRules.error
      ? userErrorMessage(saveRules.error, "That didn't work")
      : null;

  return (
    <section
      className="min-w-0 pt-2 pb-4"
      data-testid="live-overview-document"
      data-briefing-window-label={liveOverview.channelName || "Live Overview"}
    >
      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2 border-b border-foreground/10 pb-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[15px] font-extrabold tracking-tight">
          <Radio
            className={cn(
              "size-4 shrink-0",
              liveOverview.activeAgentCount > 0 ? "animate-pulse text-[oklch(0.55_0.16_150)]" : "text-muted-foreground",
            )}
            aria-hidden="true"
          />
          <span className="truncate">{liveOverview.channelName || "Live Overview"}</span>
        </span>
        {newestAt && (
          <span className="text-[12.5px] text-muted-foreground tabular-nums" data-testid="live-overview-updated-at">
            {formatBriefingAsOf(newestAt)}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          {liveOverview.canManage && (
            <>
              <button
                type="button"
                className={PAPER_TOOL_BUTTON}
                data-testid="live-overview-rotate"
                disabled={rotate.isPending}
                onClick={() => rotate.mutate()}
                title="Refresh or fail over the resident Live Overview Agent"
              >
                {rotate.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                )}
                <span>Rotate</span>
              </button>
              <button
                type="button"
                className={cn(PAPER_TOOL_BUTTON, rulesOpen && "bg-foreground/[0.08] text-foreground")}
                data-testid="live-overview-rules-toggle"
                aria-expanded={rulesOpen}
                onClick={() => {
                  setRulesPageDraft(liveOverview.rulesPageId ?? "");
                  setRulesOpen((open) => !open);
                }}
              >
                <ScrollText className="size-3.5" aria-hidden="true" />
                <span>Rules</span>
              </button>
            </>
          )}
          {liveOverview.channelId && (
            <button
              type="button"
              className={PAPER_TOOL_BUTTON}
              data-testid="live-overview-open-flow"
              onClick={() => onOpenConversation(liveOverview.channelId!)}
            >
              <span>Open Flow</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <p role="alert" className="mb-3 text-xs text-destructive">{actionError}</p>
      )}

      {rulesOpen && liveOverview.canManage && (
        <div className={cn(OVERVIEW_CARD_CLASS, "mb-4 space-y-3")} data-testid="live-overview-rules-panel">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold">Live Overview rules</span>
            <button
              type="button"
              onClick={() => setRulesOpen(false)}
              className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
              aria-label="Close rules"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-1.5">
            <p className="text-[12px] font-semibold text-muted-foreground">Official baseline (read-only)</p>
            <pre className="max-h-40 overflow-y-auto rounded-lg bg-foreground/[0.04] p-2.5 text-[11.5px] leading-relaxed whitespace-pre-wrap text-foreground/85">
              {liveOverview.baselinePrompt}
            </pre>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="live-overview-rules-select" className="block text-[12px] font-semibold text-muted-foreground">
              Space custom rules Page (open Memory Page)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                id="live-overview-rules-select"
                value={rulesPageDraft}
                onChange={(event) => setRulesPageDraft(event.target.value)}
                className="h-8 min-w-[12rem] flex-1 rounded-md border border-foreground/15 bg-background px-2 text-[13px]"
              >
                <option value="">None (official baseline only)</option>
                {openPages.map((page) => (
                  <option key={page.pageId} value={page.pageId}>{page.title}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={saveRules.isPending}
                onClick={() => saveRules.mutate(rulesPageDraft || null)}
                className="inline-flex h-8 items-center gap-1 rounded-md bg-foreground px-3 text-[12.5px] font-semibold text-background hover:opacity-85 disabled:opacity-50"
              >
                {saveRules.isPending && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                <span>Save</span>
              </button>
              {liveOverview.rulesPageId && (
                <button
                  type="button"
                  onClick={() => onOpenSection(liveOverview.rulesPageId!, null)}
                  className={PAPER_TOOL_BUTTON}
                >
                  <span>Open page</span>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {renderedBlocks.length > 0 ? (
        <div className="space-y-5">
          {renderedBlocks.map((block) => (
            <article
              key={block.messageId}
              data-briefing-selectable="true"
              data-briefing-part="live"
              data-testid="live-overview-block"
              className={cn(RICH_MESSAGE_CLASS_NAME, "min-w-0 text-[14.5px] leading-relaxed")}
            >
              {block.content}
            </article>
          ))}
        </div>
      ) : (
        <div className={cn(OVERVIEW_CARD_CLASS, "text-sm text-muted-foreground")}>
          Live Overview is active. Open the bound Flow to seed or edit the overview document directly.
        </div>
      )}
    </section>
  );
}

/**
 * Collapsible long-horizon briefings (`7d / 30d / 1y`) docked beneath the real-time
 * Live Overview document so historical arcs remain one click away without repeating
 * the 24-hour snapshot.
 */
export function LiveOverviewArchiveBriefings({
  windows,
  opened,
  onToggle,
  reads,
  title,
  onOpenSection,
  scrollerRef,
}: {
  windows: readonly OverviewWindow[];
  opened: ReadonlySet<string>;
  onToggle: (key: OverviewWindow["key"]) => void;
  reads: readonly UseQueryResult<PageBriefingRead>[];
  title: (pageId: string) => string | null;
  onOpenSection: (pageId: string, blockId: string | null) => void;
  scrollerRef: RefObject<HTMLDivElement | null>;
}) {
  const [expanded, setExpanded] = useState(false);
  const archiveIndices = useMemo(
    () => windows.map((win, idx) => ({ win, idx })).filter(({ win }) => win.key !== "day"),
    [windows],
  );
  if (archiveIndices.length === 0) return null;

  return (
    <div className="mt-2 border-t border-foreground/10 pt-3" data-testid="live-overview-archive">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((show) => !show)}
        data-testid="live-overview-archive-toggle"
        className="-mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-[13.5px] font-semibold text-muted-foreground hover:bg-foreground/[0.045] hover:text-foreground"
      >
        <ChevronRight className={cn("size-4 shrink-0 transition-transform", expanded && "rotate-90")} aria-hidden="true" />
        <span>Earlier arcs</span>
        <span className="text-[12.5px] font-normal text-muted-foreground/80">Last 7 days · 30 days · year</span>
      </button>
      {expanded && (
        <div className="mt-2">
          <OverviewBriefings
            windows={archiveIndices.map(({ win }) => win)}
            opened={opened}
            onToggle={onToggle}
            reads={archiveIndices.map(({ idx }) => reads[idx]!)}
            title={title}
            onOpenSection={onOpenSection}
            scrollerRef={scrollerRef}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Per-reader restricted overlay rendered in the Overview right rail whenever the
 * caller has recently active closed Flows or restricted Memory Pages. Strictly
 * server-authorized per reader and never mixed into the open Live Overview Flow.
 */
export function OverviewPersonalRestrictedCard({
  personalRestricted,
  onOpenConversation,
  onOpenSection,
}: {
  personalRestricted: SpaceLiveOverviewRead["personalRestricted"];
  onOpenConversation: (conversationId: string) => void;
  onOpenSection: (pageId: string, blockId: string | null) => void;
}) {
  const count = personalRestricted.flows.length + personalRestricted.pages.length;
  if (count === 0) return null;

  return (
    <section data-testid="overview-personal-restricted">
      <div className="mt-6 mb-2 flex min-w-0 items-baseline justify-between gap-3 first:mt-3">
        <h2 className="inline-flex items-center gap-1.5 text-[15px] font-extrabold tracking-tight">
          <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>Private to you</span>
          <span className="font-medium text-muted-foreground tabular-nums">{count}</span>
        </h2>
        <span className="truncate text-[13px] text-muted-foreground">only visible to you</span>
      </div>
      <div className={OVERVIEW_CARD_CLASS}>
        <ul className="min-w-0 divide-y divide-foreground/10">
          {personalRestricted.flows.map((flow) => (
            <li key={`flow:${flow.channelId}`} className="min-w-0 py-2 first:pt-0.5 last:pb-0.5">
              <button
                type="button"
                onClick={() => onOpenConversation(flow.channelId)}
                className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-start gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-foreground/[0.045]"
              >
                <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-baseline justify-between gap-2">
                    <span className="truncate text-[14px] font-semibold">{flow.name}</span>
                    <time className="shrink-0 text-[12px] text-muted-foreground tabular-nums" dateTime={flow.updatedAt}>
                      {mobileChatTimeLabel(flow.updatedAt)}
                    </time>
                  </span>
                  {flow.summary && (
                    <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{flow.summary}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
          {personalRestricted.pages.map((page) => (
            <li key={`page:${page.pageId}`} className="min-w-0 py-2 first:pt-0.5 last:pb-0.5">
              <button
                type="button"
                onClick={() => onOpenSection(page.pageId, null)}
                className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-start gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-foreground/[0.045]"
              >
                <FileText className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-baseline justify-between gap-2">
                    <span className="truncate text-[14px] font-semibold">{page.title}</span>
                    <time className="shrink-0 text-[12px] text-muted-foreground tabular-nums" dateTime={page.updatedAt}>
                      {mobileChatTimeLabel(page.updatedAt)}
                    </time>
                  </span>
                  {page.summary && (
                    <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{page.summary}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
