"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  markdownToPageJson,
  type ChannelSnapshot,
  type PageSummary,
  type SpaceLiveOverviewRead,
} from "@xmatrix/protocol";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  FileText,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  Radio,
  RefreshCw,
  ScrollText,
  X,
} from "lucide-react";

import { pageJsonToHast } from "@/components/dashboard/page-doc-hast";
import { renderPageHastToReact } from "@/components/dashboard/page-doc-react-renderer";
import { RICH_MESSAGE_CLASS_NAME } from "@/components/dashboard/row-frames";
import { mobileChatTimeLabel } from "@/components/dashboard/time-display";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useAuth } from "@/lib/auth-context";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { formatBriefingAsOf, OVERVIEW_CARD_CLASS, OverviewBriefings, type OverviewBriefingsProps } from "./page-overview-briefing";
import { rankLiveOverviewFlowCandidates } from "./page-overview-model";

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
  "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] border-0 bg-transparent px-2 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-50";

const PAPER_PICK_ROW =
  "flex w-full min-w-0 items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[12.5px] transition-colors hover:bg-foreground/[0.055] disabled:pointer-events-none disabled:opacity-50";

function useLiveOverviewActions(spaceId: string, token: string) {
  const queryClient = useQueryClient();
  const invalidate = () => void queryClient.invalidateQueries({
    predicate: ({ queryKey }) => queryKey.includes(spaceId) && queryKey.includes("page-overview-live"),
  });
  const update = useMutation({
    mutationFn: (patch: { enabled?: boolean; channelId?: string | null; rulesPageId?: string | null }) =>
      pageApi.updateLiveOverview(spaceId, token, patch),
    onSuccess: invalidate,
  });
  const initialize = useMutation({
    mutationFn: (input: { channelId?: string | null; launchAgent?: boolean }) =>
      pageApi.initializeLiveOverview(spaceId, token, input),
    onSuccess: invalidate,
  });
  const rotate = useMutation({
    mutationFn: () => pageApi.rotateLiveOverview(spaceId, token),
    onSuccess: invalidate,
  });
  const busy = update.isPending || initialize.isPending || rotate.isPending;
  const rawError = update.error ?? initialize.error ?? rotate.error;
  const error = rawError ? userErrorMessage(rawError, "That didn't work") : null;
  return { update, initialize, rotate, busy, error };
}

function RotateAgentButton({
  pending,
  disabled,
  label,
  testId,
  onClick,
}: {
  pending: boolean;
  disabled: boolean;
  label: string;
  testId: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={PAPER_TOOL_BUTTON}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      title="Refresh or fail over the resident Live Overview Agent"
    >
      {pending ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <RefreshCw className="size-3.5" aria-hidden="true" />
      )}
      <span>{label}</span>
    </button>
  );
}

/**
 * Header-bar control button & warm-paper popover letting Space owners/admins
 * turn Live Overview on or off, bind an existing open Flow (such as
 * `Live Overview（实验）`), initialize a managed Live Overview Flow, or manage
 * baseline/custom rules without leaving the Overview workspace.
 */
export function LiveOverviewControlButton({
  spaceId,
  token,
  liveOverview,
  channels,
  pages,
  onOpenConversation,
  onOpenSection,
}: {
  spaceId: string;
  token: string;
  liveOverview: SpaceLiveOverviewRead;
  channels: readonly ChannelSnapshot[];
  pages: readonly PageSummary[];
  onOpenConversation: (conversationId: string) => void;
  onOpenSection: (pageId: string, blockId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [baselineOpen, setBaselineOpen] = useState(false);
  const [rulesPickerOpen, setRulesPickerOpen] = useState(false);
  const [flowQuery, setFlowQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const { update, initialize, rotate, busy, error } = useLiveOverviewActions(spaceId, token);

  useEffect(() => {
    if (!open) return;
    return listenForOverlayDismissal((event) => {
      const target = event.target as Node | null;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    }, () => setOpen(false));
  }, [open]);

  const rankedFlows = useMemo(
    () => rankLiveOverviewFlowCandidates(channels, spaceId, liveOverview.channelId),
    [channels, liveOverview.channelId, spaceId],
  );
  const visibleFlows = useMemo(() => {
    const q = flowQuery.trim().toLowerCase();
    const matched = q
      ? rankedFlows.filter((ch) => (ch.name ?? "").toLowerCase().includes(q))
      : rankedFlows;
    return matched.slice(0, 8);
  }, [flowQuery, rankedFlows]);
  const openPages = useMemo(
    () => pages.filter((page) => page.accessMode === "open"),
    [pages],
  );

  return (
    <div className="relative inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        data-testid="live-overview-control-trigger"
        onClick={() => setOpen((current) => !current)}
        className={cn(
          PAPER_TOOL_BUTTON,
          (open || liveOverview.enabled) && "bg-foreground/[0.06] text-foreground",
        )}
      >
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            liveOverview.enabled ? "bg-[oklch(0.6_0.16_150)]" : "bg-muted-foreground/45",
          )}
          aria-hidden="true"
        />
        <span>Live Overview</span>
      </button>

      {open && (
        <div
          ref={panelRef}
          className="absolute top-full right-0 z-[var(--z-popover)] mt-1.5 w-[min(24rem,calc(100vw-2rem))]"
        >
          <PaperPopover
            role="dialog"
            aria-label="Live Overview settings"
            data-testid="live-overview-control-popover"
            className="max-h-[calc(100dvh-7rem)] overflow-y-auto px-3.5 py-3 text-foreground"
          >
            <div className="flex items-center justify-between gap-2 pb-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Radio className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate text-[13px] font-bold">Live Overview</span>
                <span className="rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[10.5px] font-semibold text-muted-foreground">
                  {liveOverview.enabled ? "On" : "Off"}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {liveOverview.enabled ? (
                  <button
                    type="button"
                    disabled={busy}
                    data-testid="live-overview-disable"
                    onClick={() => update.mutate({ enabled: false })}
                    className={PAPER_TOOL_BUTTON}
                  >
                    Turn off
                  </button>
                ) : liveOverview.channelId ? (
                  <button
                    type="button"
                    disabled={busy}
                    data-testid="live-overview-enable-bound"
                    onClick={() => update.mutate({ enabled: true, channelId: liveOverview.channelId })}
                    className={cn(PAPER_TOOL_BUTTON, "bg-foreground/[0.08] font-semibold text-foreground")}
                  >
                    Turn on
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Live Overview settings"
                  className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="mb-2 text-[12px] text-destructive">{error}</p>
            )}

            <div className="space-y-1.5 border-t border-foreground/[0.08] pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  Bound open Flow
                </span>
                {liveOverview.channelId && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenConversation(liveOverview.channelId!);
                    }}
                    className={PAPER_TOOL_BUTTON}
                  >
                    <span>Open</span>
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              {rankedFlows.length > 6 && (
                <input
                  type="search"
                  value={flowQuery}
                  onChange={(event) => setFlowQuery(event.target.value)}
                  placeholder="Filter open Flows…"
                  className="h-7 w-full rounded-[6px] border border-foreground/12 bg-background/70 px-2 text-[12px] placeholder:text-muted-foreground/70 focus:outline-none"
                />
              )}

              <div className="max-h-40 space-y-0.5 overflow-y-auto" data-testid="live-overview-flow-picker">
                {visibleFlows.map((flow) => {
                  const selected = liveOverview.channelId === flow.id && liveOverview.enabled;
                  return (
                    <button
                      key={flow.id}
                      type="button"
                      disabled={busy}
                      data-testid={`live-overview-flow-option-${flow.id}`}
                      onClick={() => update.mutate({ enabled: true, channelId: flow.id })}
                      className={cn(PAPER_PICK_ROW, selected && "bg-foreground/[0.07] font-semibold")}
                    >
                      <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{flow.name || flow.id}</span>
                      {selected && <Check className="size-3.5 shrink-0 text-[oklch(0.55_0.16_150)]" aria-hidden="true" />}
                    </button>
                  );
                })}
                {visibleFlows.length === 0 && (
                  <p className="px-2 py-1 text-[12px] text-muted-foreground">No matching open Flows.</p>
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                data-testid="live-overview-initialize-new"
                onClick={() => initialize.mutate({ channelId: null, launchAgent: true })}
                className={cn(PAPER_PICK_ROW, "mt-1 text-muted-foreground hover:text-foreground")}
              >
                {initialize.isPending ? (
                  <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>Create &amp; initialize new Live Overview Flow</span>
              </button>
            </div>

            {liveOverview.channelId && (
              <div className="mt-2.5 space-y-2 border-t border-foreground/[0.08] pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground">Rules &amp; Agent</span>
                  <div className="flex items-center gap-1">
                    <RotateAgentButton
                      pending={rotate.isPending}
                      disabled={busy}
                      label="Rotate Agent"
                      testId="live-overview-rotate-popover"
                      onClick={() => rotate.mutate()}
                    />
                    <button
                      type="button"
                      onClick={() => setBaselineOpen((shown) => !shown)}
                      className={PAPER_TOOL_BUTTON}
                    >
                      <ScrollText className="size-3" aria-hidden="true" />
                      <span>{baselineOpen ? "Hide baseline" : "Baseline"}</span>
                    </button>
                  </div>
                </div>

                {baselineOpen && (
                  <pre className="max-h-36 overflow-auto rounded-[7px] bg-foreground/[0.045] p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground/85 select-text">
                    {liveOverview.baselinePrompt}
                  </pre>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[12px] text-muted-foreground">
                    Custom rules: <b className="font-semibold text-foreground">{liveOverview.rulesPageTitle ?? "None"}</b>
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    {liveOverview.rulesPageId && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenSection(liveOverview.rulesPageId!, null);
                        }}
                        className={PAPER_TOOL_BUTTON}
                      >
                        Open
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRulesPickerOpen((shown) => !shown)}
                      className={PAPER_TOOL_BUTTON}
                    >
                      {rulesPickerOpen ? "Done" : "Change"}
                    </button>
                  </div>
                </div>

                {rulesPickerOpen && (
                  <div className="max-h-32 space-y-0.5 overflow-y-auto rounded-[7px] bg-foreground/[0.03] p-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        update.mutate({ rulesPageId: null });
                        setRulesPickerOpen(false);
                      }}
                      className={cn(PAPER_PICK_ROW, !liveOverview.rulesPageId && "bg-foreground/[0.07] font-semibold")}
                    >
                      <span className="flex-1 truncate">None (official baseline only)</span>
                      {!liveOverview.rulesPageId && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                    </button>
                    {openPages.map((page) => (
                      <button
                        key={page.pageId}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          update.mutate({ rulesPageId: page.pageId });
                          setRulesPickerOpen(false);
                        }}
                        className={cn(PAPER_PICK_ROW, liveOverview.rulesPageId === page.pageId && "bg-foreground/[0.07] font-semibold")}
                      >
                        <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="flex-1 truncate">{page.title}</span>
                        {liveOverview.rulesPageId === page.pageId && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </PaperPopover>
        </div>
      )}
    </div>
  );
}

/**
 * Primary left-column Live Overview document surface for Spaces that opted in.
 * Renders the bound open Live Overview Flow's live blocks directly in warm-paper
 * prose (supporting inline `channel:` / `page:` chips and selection-driven Discuss)
 * while offering 1-click navigation to the collaborative Flow and Agent rotation.
 */
export function LiveOverviewDocumentPanel({
  spaceId,
  token,
  liveOverview,
  onOpenConversation,
  onOpenInternalLink,
}: {
  spaceId: string;
  token: string;
  liveOverview: SpaceLiveOverviewRead;
  onOpenConversation: (conversationId: string) => void;
  onOpenInternalLink?: (href: string) => boolean;
}) {
  const { rotate, error } = useLiveOverviewActions(spaceId, token);

  const renderedBlocks = useMemo(() => liveOverview.blocks.map((block) => ({
    messageId: block.messageId,
    updatedAt: block.updatedAt,
    content: renderPageHastToReact(
      pageJsonToHast(markdownToPageJson(block.body), new Set<number>(), { count: 0 }),
      { onOpenInternalAppLink: onOpenInternalLink },
    ),
  })), [liveOverview.blocks, onOpenInternalLink]);

  const newestAt = liveOverview.digest?.updatedAt || liveOverview.blocks[0]?.updatedAt || null;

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
            <RotateAgentButton
              pending={rotate.isPending}
              disabled={rotate.isPending}
              label="Rotate"
              testId="live-overview-rotate"
              onClick={() => rotate.mutate()}
            />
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

      {error && (
        <p role="alert" className="mb-3 text-xs text-destructive">{error}</p>
      )}

      {renderedBlocks.length > 0 ? (
        <div className="space-y-5">
          {renderedBlocks.map((block) => (
            <article
              key={block.messageId}
              data-briefing-selectable="true"
              data-briefing-part="live"
              data-testid="live-overview-block"
              className={cn(
                RICH_MESSAGE_CLASS_NAME,
                "min-w-0 text-[14.5px] leading-relaxed",
                "[&_blockquote]:my-0 [&_blockquote]:mb-3 [&_blockquote]:rounded-2xl [&_blockquote]:border-l-0 [&_blockquote]:bg-foreground/[0.045] [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:not-italic [&_blockquote]:text-[15px] [&_blockquote]:font-medium [&_blockquote]:leading-relaxed [&_blockquote]:text-foreground",
                "[&_h1]:mt-0 [&_h1]:mb-2 [&_h1]:text-[16px] [&_h1]:font-extrabold [&_h1]:tracking-tight",
                "[&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:first:mt-0 [&_h2]:text-[15px] [&_h2]:font-extrabold [&_h2]:tracking-tight",
                "[&_h3]:mt-3.5 [&_h3]:mb-1.5 [&_h3]:text-[14px] [&_h3]:font-bold [&_h3]:tracking-tight",
                "[&_ul]:space-y-2 [&_ol]:space-y-2 [&_li]:leading-relaxed",
              )}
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
}: OverviewBriefingsProps) {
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
