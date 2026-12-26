"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type Ref,
} from "react";
import {
  AlertTriangle,
  ArrowDown,
  Check,
  ChevronDown,
  Clock,
  FileText,
  History,
  Loader2,
  MessageSquare,
  Terminal,
  Wrench,
  X,
} from "lucide-react";
import {
  agentModelEntry,
  channelPresenceInstances,
  type AgentRegistrationSummary,
  type ChannelMessage,
  type ChannelSnapshot,
  type FaceOf,
  type SerializedAgentInstance,
} from "@xmatrix/protocol";
import { Face } from "@/components/dashboard/face";
import { SkeletonBar } from "@/components/dashboard/content-skeleton";
import { actionClass } from "@/components/ui/action-tone";
import { noticeClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { sameValue } from "../../lib/same-value";
import {
  buildAgentChannelMessageTraceStream,
  buildAgentConversationTraceTimeline,
  buildAgentTraceHeaderStatus,
  buildAgentTraceStatusFallback,
  type AgentTraceTimelineBlock,
  type AgentTraceTimelineField,
  type AgentTraceTimelineItem,
} from "./agent-trace-stream";
import { visibleAgentTraceReplicasForHistoryReads, type AgentTraceReplica } from "./agent-trace-replica";
import { agentTraceHistoryStatusCopy, type AgentTraceHistoryReadState } from "./agent-trace-on-demand";
import { AgentInstanceActionButtons, type AgentInstanceControlsProps } from "./agent-instance-controls";
import { buildHandoffSuccessorOptions, type HandoffActionResult } from "./handoff-candidates";
import { useOwnerHarnessAccount } from "./use-owner-harness-account";
import { agentWorkCanReborn } from "./agent-work-view";
import { CenteredDialogShell, DialogButton } from "./centered-dialog-shell";
import { useRealtimeChannel } from "./realtime-channels";
import { isChannelResidentPresence } from "./workspace-shell-presence";
import { RichMessageContent } from "./workspace-shell-rich-message";
import { UnifiedDiffView } from "./unified-diff-view";
import { AGENT_BUSY_TRACE_STALE_MS } from "./workspace-shell-constants";
import { tagsFromUsage, traceBlockText, traceFieldValue, traceToolPreviewText } from "./workspace-shell-formatters";
import { formatTime, isOlderThan, memberPresence, relativeTime, shortId, traceUsage } from "./workspace-shell-recovered";
import {
  TagRow,
  agentTraceGroupsForTarget,
  type AgentTraceHistoryPanelState,
  type AgentTraceTarget,
} from "./workspace-composer-dialogs";

const TRACE_RENDER_STEP = 80;
const TRACE_PIN_THRESHOLD_PX = 32;
const TRACE_REVEAL_THRESHOLD_PX = 240;
const FAILED_TOOL_STATUSES = new Set(["failed", "error", "errored", "cancelled", "canceled", "declined", "rejected"]);

const TIMELINE_KIND_ICON: Record<AgentTraceTimelineItem["kind"], ComponentType<{ className?: string }>> = {
  input: MessageSquare,
  output: FileText,
  tool: Wrench,
  error: AlertTriangle,
  status: Check,
  runtime: Terminal,
};
const TIMELINE_KIND_CLASS: Record<AgentTraceTimelineItem["kind"], string> = {
  tool: "text-foreground", error: "text-destructive", output: "",
  input: "text-muted-foreground", status: "text-muted-foreground", runtime: "text-muted-foreground",
};

type AgentTraceRow = {
  kind: "group";
  key: string;
  label: string
} | {
  kind: "item";
  key: string;
  item: AgentTraceTimelineItem
};
type TraceScrollAnchor = { key: string; top: number };
type AgentTraceToolOutputText = { preview: string; full: string; format: "text" | "diff" };

export const AgentInstanceDetailWindow = memo(function AgentInstanceDetailWindow({
  target, traceReplicas, traceHistoryState, history, channel, channelId,
  stoppingAgentInstanceIds, reborningAgentInstanceIds, onStopAgentInstance,
  onRebornAgentInstance, onHandoffAgentInstance, registrations, onLoadOlder, onClose,
}: {
  target: AgentTraceTarget;
  traceReplicas: AgentTraceReplica[];
  traceHistoryState: AgentTraceHistoryPanelState | null;
  history: ChannelMessage[];
  channel?: ChannelSnapshot | null;
  channelId?: string | null;
  stoppingAgentInstanceIds?: ReadonlySet<string>;
  reborningAgentInstanceIds?: ReadonlySet<string>;
  onStopAgentInstance?: (agentId: string, instance: SerializedAgentInstance, label: string) => void;
  onRebornAgentInstance?: (agentId: string, instance: SerializedAgentInstance, label: string) => void;
  onHandoffAgentInstance?: (agentId: string, instance: SerializedAgentInstance, label: string, successorAgent?: string) => Promise<HandoffActionResult> | HandoffActionResult | void;
  registrations?: readonly AgentRegistrationSummary[];
  onLoadOlder: (state: AgentTraceHistoryPanelState | null) => void;
  onClose: () => void;
}) {
  const liveChannel = useRealtimeChannel(channel ?? null);
  const matchedLiveInstance = useMemo(() => {
    if (!liveChannel) return null;
    const targetIds = new Set([target.instanceId, ...(target.exactInstanceIds ?? [])].filter((id): id is string => Boolean(id)));
    if (targetIds.size === 0) return null;
    const match = channelPresenceInstances(liveChannel.presence).find((i) => targetIds.has(i.id));
    if (!match) return null;
    const presence = memberPresence(liveChannel, match.id);
    return presence.kind === "agent" ? { match, presence } : null;
  }, [liveChannel, target]);

  const ownerHarnessAccount = useOwnerHarnessAccount({
    machineId: matchedLiveInstance?.match.machineId ?? matchedLiveInstance?.presence.registration?.machineId,
    harness: matchedLiveInstance?.presence.registration?.harness,
    ownerUserId: matchedLiveInstance?.presence.registration?.ownerUserId,
  });

  const controls = useMemo<AgentInstanceControlsProps | null>(() => {
    if (!matchedLiveInstance || !onStopAgentInstance || !onRebornAgentInstance) return null;
    const { match, presence } = matchedLiveInstance;
    if (!isChannelResidentPresence(match)) return null;
    const instance = match as unknown as SerializedAgentInstance;
    const agentName = match.agentName || target.name;
    const face: FaceOf = target.face ?? {
      kind: "agent",
      name: agentName,
      harness: presence.registration?.harness ?? null,
      id: match.id,
    };
    return {
      instanceLabel: instance.label || target.name, canStop: true,
      canReborn: agentWorkCanReborn({ canStop: true, face, instance }),
      stopping: stoppingAgentInstanceIds?.has(match.id) ?? false,
      reborning: reborningAgentInstanceIds?.has(match.id) ?? false,
      onStop: () => onStopAgentInstance(match.id, instance, agentName),
      onReborn: () => onRebornAgentInstance(match.id, instance, agentName),
      onHandoff: onHandoffAgentInstance
        ? async (successor) => {
          const r = await onHandoffAgentInstance(match.id, instance, agentName, successor);
          if (!r || r.ok) onClose();
          return r ?? { ok: true };
        }
        : undefined,
      handoffOptions: buildHandoffSuccessorOptions(registrations, {
        harness: presence.registration?.harness,
        machineId: match.machineId ?? presence.registration?.machineId,
        ownerUserId: presence.registration?.ownerUserId,
      }),
      compact: true,
    };
  }, [matchedLiveInstance, target, stoppingAgentInstanceIds, reborningAgentInstanceIds, onStopAgentInstance, onRebornAgentInstance, onHandoffAgentInstance, registrations, onClose]);

  const deferredReplicas = useDeferredValue(traceReplicas);
  const traceChannelId = target.channelId || channelId || undefined;
  const reads = traceHistoryState?.reads;

  const trace = useMemo(() => {
    const visibleReplicas = visibleAgentTraceReplicasForHistoryReads(deferredReplicas, reads || []);
    const groups = agentTraceGroupsForTarget(visibleReplicas, target, traceChannelId);
    const events = groups.flatMap((g) => g.events).sort((l, r) => new Date(l.timestamp).getTime() - new Date(r.timestamp).getTime());
    const timelineGroups = groups
      .map((g) => ({
        key: g.key,
        label: g.label,
        items: buildAgentConversationTraceTimeline([], target, g.events),
      }))
      .filter((g) => g.items.length > 0);
    let latestUsage = null;
    for (let i = events.length - 1; i >= 0 && !latestUsage; i -= 1) latestUsage = traceUsage(events[i]!);
    return {
      groups, latestTimestamp: events.at(-1)?.timestamp,
      headerStatus: buildAgentTraceHeaderStatus(events),
      latestUsage: latestUsage || target.usage || null,
      rows: agentTraceRows(timelineGroups),
    };
  }, [deferredReplicas, reads, target, traceChannelId]);

  const traceFallbackStream = useMemo(() => {
    if (trace.rows.length > 0) return "";
    return trace.groups
      .map((g) => {
        const body = g.events.length > 0 && buildAgentChannelMessageTraceStream(history, target, g.events[0]?.timestamp);
        return body ? (trace.groups.length > 1 ? `## ${g.label}\n\n${body}` : body) : "";
      })
      .filter(Boolean).join("\n\n");
  }, [history, target, trace]);

  const fallbackStatus = buildAgentTraceStatusFallback(target);
  const traceStale = target.status === "busy" && isOlderThan(trace.latestTimestamp, AGENT_BUSY_TRACE_STALE_MS);
  const hasOlderTrace = Boolean(reads?.some((r) => r.phase === "available" && typeof r.nextCursor === "string"));
  const olderLoading = Boolean(traceHistoryState?.older?.loading);
  const traceFirstPageLoading = Boolean(reads?.some((r) => r.phase === "loading"));
  const traceReconnecting = Boolean(reads?.some((r) => r.staleSince !== undefined));
  const traceLive = target.status === "busy" && !traceReconnecting && Boolean(reads?.some((r) => r.phase === "available"));
  const traceHistoryNotices = (reads || [])
    .map((state) => ({ state, copy: agentTraceHistoryStatusCopy(state) }))
    .filter((i): i is {
      state: AgentTraceHistoryReadState;
      copy: { title: string; detail: string }
    } => i.copy !== null);
  const showTraceHistoryNotice = Boolean(traceHistoryState?.missingExactInstance || traceHistoryState?.omittedCount || traceHistoryNotices.length);
  const traceHistoryUnavailable = Boolean(
    traceHistoryState?.missingExactInstance || (reads?.length && reads.every((s) => s.phase === "unavailable" || s.phase === "expired" || s.phase === "error")),
  );

  const loadOlder = useCallback(() => onLoadOlder(traceHistoryState), [onLoadOlder, traceHistoryState]);
  const scroll = useAgentTraceScroll({
    rows: trace.rows, canLoadOlder: hasOlderTrace && !olderLoading, onLoadOlder: loadOlder,
    contentKey: `${traceFallbackStream.length}:${fallbackStatus.length}:${trace.latestUsage ? "usage" : ""}`,
  });

  const usageTagRow = trace.latestUsage ? (
    <TagRow
      tags={tagsFromUsage(trace.latestUsage, matchedLiveInstance ? agentModelEntry(matchedLiveInstance.match.models, matchedLiveInstance.match.model) : undefined)}
      className="mt-3"
    />
  ) : null;

  return (
    <AgentInstanceWindowShell
      target={target} account={ownerHarnessAccount} busy={false} labelledBy="agent-instance-detail-title"
      controls={controls} onClose={onClose} scrollRef={scroll.scrollerRef} onScroll={scroll.onScroll}
      overlay={scroll.showJumpToLatest ? (
        <button
          type="button" onClick={scroll.jumpToLatest}
          className={actionClass({
            variant: "secondary",
            size: "sm",
          }, "pointer-events-auto rounded-full shadow-md animate-in fade-in-0 slide-in-from-bottom-2 duration-200 motion-reduce:animate-none")}
        >
          <ArrowDown className="size-3.5" />New activity
        </button>
      ) : null}
    >
      {showTraceHistoryNotice && (
        <div className="mx-3 mt-3 rounded-[8px] bg-foreground/[0.045] px-3 py-2 text-sm">
          <div className="flex items-start gap-2">
            <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">Trace history lives on the Agent host</p>
              {traceHistoryState?.missingExactInstance && (
                <p className="mt-1 text-xs text-muted-foreground">No exact live instance is available for an on-demand history request. Live sync resumes automatically while this detail stays open.</p>
              )}
              {traceHistoryNotices.length > 0 && (
                <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                  {traceHistoryNotices.map(({ state, copy }) => (
                    <li key={state.instanceId}>
                      <span className="font-bold text-foreground">{copy.title}</span>
                      {reads && reads.length > 1 ? ` · ${shortId(state.instanceId)}` : ""}
                      <span> — {copy.detail}</span>
                    </li>
                  ))}
                </ul>
              )}
              {traceHistoryState?.omittedCount ? (
                <p className="mt-1 text-xs font-medium text-destructive">{traceHistoryState.omittedCount} additional instances exceeded the bounded on-demand request limit and were not queried.</p>
              ) : null}
            </div>
          </div>
        </div>
      )}
      {trace.headerStatus && (
        <div className={noticeClass(trace.headerStatus.tone === "error" ? "alert" : "attention", "mx-3 mt-3 flex items-start gap-2")}>
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0">
            <p className="font-bold">{trace.headerStatus.title}</p>
            {trace.headerStatus.detail && <p className="text-xs [overflow-wrap:anywhere]">{trace.headerStatus.detail}</p>}
            {trace.headerStatus.tone === "error" && !/resend|retry/i.test(trace.headerStatus.detail) && <p className="text-xs">Mention the Agent again in a new block to retry.</p>}
          </div>
        </div>
      )}
      {traceStale && trace.latestTimestamp && (
        <div className={noticeClass("attention", "mx-3 mt-3 flex items-start gap-2")}>
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0">
            <p className="font-bold">Trace stale while agent is busy</p>
            <p className="text-xs">Last runtime trace event was {relativeTime(trace.latestTimestamp)}. The instance may be stuck even if presence still shows busy.</p>
          </div>
        </div>
      )}
      {trace.rows.length > 0 ? (
        <div className="p-3">
          {scroll.hiddenRowCount > 0 ? (
            <div className="mb-3 flex justify-center">
              <DialogButton icon={History} onClick={scroll.revealEarlier}>Show earlier steps</DialogButton>
            </div>
          ) : (hasOlderTrace || traceHistoryState?.older?.error) ? (
            <div className="mb-3 flex flex-col items-center gap-1">
              {hasOlderTrace && <DialogButton
                icon={History}
                busy={olderLoading}
                disabled={olderLoading}
                onClick={scroll.loadOlder}
              >Load earlier trace</DialogButton>}
              {traceHistoryState?.older?.error && <p className="text-xs text-muted-foreground">{traceHistoryState.older.error}</p>}
            </div>
          ) : null}
          <AgentTraceTimeline rows={scroll.visibleRows} animateAfter={scroll.animateAfter} />
          {traceReconnecting ? (
            <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground" role="status">
              <AnimatedIcon
                icon={Loader2}
                className="size-3.5 animate-spin"
              />Reconnecting to the Agent host…
            </p>
          ) : traceLive ? (
            <p className="mt-3 flex items-center gap-2 pl-6.5 text-xs text-muted-foreground">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-foreground/30 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2 rounded-full bg-foreground/70" />
              </span>
              Live
            </p>
          ) : null}
          {usageTagRow}
        </div>
      ) : traceFirstPageLoading ? (
        <AgentTraceTimelineSkeleton />
      ) : (traceFallbackStream || fallbackStatus) ? (
        <div className="p-4">
          <div className="app-agent-instance-content app-agent-trace-content bg-muted/40 p-4 text-sm leading-6 text-foreground [overflow-wrap:anywhere]">
            <RichMessageContent body={traceFallbackStream || fallbackStatus} />
          </div>
          {traceFallbackStream ? usageTagRow : null}
        </div>
      ) : (
        <p className="p-5 text-sm text-muted-foreground">
          {traceHistoryUnavailable
            ? "No retained trace history is available from this Agent host. Live events will appear here if the exact instance sends them."
            : "Waiting for agent output."}
        </p>
      )}
    </AgentInstanceWindowShell>
  );
});

function agentTraceRows(groups: Array<{
  key: string;
  label: string;
  items: AgentTraceTimelineItem[]
}>): AgentTraceRow[] {
  const rows: AgentTraceRow[] = [];
  for (const group of groups) {
    if (groups.length > 1) rows.push({ kind: "group", key: `group:${group.key}`, label: group.label });
    const seen = new Map<string, number>();
    for (const item of group.items) {
      const base = `${item.timestamp}:${item.kind}:${item.title}`;
      const occ = seen.get(base) ?? 0;
      seen.set(base, occ + 1);
      rows.push({ kind: "item", key: `${group.key}|${occ === 0 ? base : `${base}:${occ}`}`, item });
    }
  }
  return rows;
}

function useAgentTraceScroll({ rows, canLoadOlder, onLoadOlder, contentKey }: {
  rows: AgentTraceRow[]; canLoadOlder: boolean; onLoadOlder: () => void; contentKey: string;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const pinnedRef = useRef(true);
  const anchorRef = useRef<TraceScrollAnchor | null>(null);
  const programmaticRef = useRef(false);
  const jumpingRef = useRef(false);
  const frameRef = useRef(0);
  const [startKey, setStartKey] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const animateAfterRef = useRef<number | null>(null);
  if (animateAfterRef.current === null && rows.length > 0) {
    const lastItem = [...rows].reverse().find((r): r is Extract<AgentTraceRow, { kind: "item" }> => r.kind === "item");
    animateAfterRef.current = lastItem ? lastItem.item.timestamp : 0;
  }
  const expandOnPrependRef = useRef(false);

  const pinnedStart = Math.max(0, rows.length - TRACE_RENDER_STEP);
  const heldStart = startKey === null ? -1 : rows.findIndex((r) => r.key === startKey);
  const start = heldStart >= 0 ? Math.min(heldStart, pinnedStart) : pinnedStart;
  const visibleRows = useMemo(() => (start === 0 ? rows : rows.slice(start)), [rows, start]);
  const newestKey = rows.at(-1)?.key;

  const setScrollTop = useCallback((scroller: HTMLDivElement, top: number) => {
    const clamped = Math.max(0, Math.min(top, scroller.scrollHeight - scroller.clientHeight));
    if (Math.abs(scroller.scrollTop - clamped) < 1) return;
    programmaticRef.current = true;
    scroller.scrollTop = clamped;
  }, []);

  const recordAnchor = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const top = scroller.getBoundingClientRect().top;
    let found: TraceScrollAnchor | null = null;
    for (const el of scroller.querySelectorAll<HTMLElement>("[data-trace-row]")) {
      const rect = el.getBoundingClientRect();
      if (rect.bottom > top) {
        found = { key: el.dataset.traceRow || "", top: rect.top - top };
        break;
      }
    }
    anchorRef.current = found;
  }, []);

  const stickOrHold = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    if (pinnedRef.current) setScrollTop(scroller, scroller.scrollHeight);
    else if (anchorRef.current) {
      const el = scroller.querySelector<HTMLElement>(`[data-trace-row="${CSS.escape(anchorRef.current.key)}"]`);
      if (el) {
        const delta = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - anchorRef.current.top;
        if (Math.abs(delta) >= 0.5) setScrollTop(scroller, scroller.scrollTop + delta);
      }
    }
    recordAnchor();
  }, [recordAnchor, setScrollTop]);

  useLayoutEffect(stickOrHold, [contentKey, stickOrHold, visibleRows]);
  useLayoutEffect(() => {
    if (!expandOnPrependRef.current || heldStart <= 0) return;
    expandOnPrependRef.current = false;
    setStartKey(rows[Math.max(0, heldStart - TRACE_RENDER_STEP)]!.key);
  }, [heldStart, rows]);

  useEffect(() => {
    const content = scrollerRef.current?.firstElementChild;
    if (!content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => stickOrHold());
    observer.observe(content);
    return () => observer.disconnect();
  }, [stickOrHold]);

  useEffect(() => { if (!pinnedRef.current && newestKey) setShowJumpToLatest(true); }, [newestKey]);
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const revealEarlier = useCallback(() => {
    if (start === 0) return;
    pinnedRef.current = false;
    recordAnchor();
    setStartKey(rows[Math.max(0, start - TRACE_RENDER_STEP)]!.key);
  }, [recordAnchor, rows, start]);

  const loadOlder = useCallback(() => {
    expandOnPrependRef.current = true;
    onLoadOlder();
  }, [onLoadOlder]);

  const onScroll = useCallback(() => {
    if (programmaticRef.current) {
      programmaticRef.current = false;
      return;
    }
    recordAnchor();
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const pinned = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= TRACE_PIN_THRESHOLD_PX;
      if (jumpingRef.current) {
        if (!pinned) return;
        jumpingRef.current = false;
      }
      if (pinned !== pinnedRef.current) {
        pinnedRef.current = pinned;
        setStartKey(pinned ? null : rows[start]?.key ?? null);
      }
      if (pinned) setShowJumpToLatest(false);
      if (scroller.scrollTop <= TRACE_REVEAL_THRESHOLD_PX) {
        if (start > 0) revealEarlier();
        else if (canLoadOlder) loadOlder();
      }
    });
  }, [canLoadOlder, loadOlder, recordAnchor, revealEarlier, rows, start]);

  const jumpToLatest = useCallback(() => {
    const scroller = scrollerRef.current;
    pinnedRef.current = true;
    setShowJumpToLatest(false);
    setStartKey(null);
    if (start !== pinnedStart) return;
    jumpingRef.current = true;
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
  }, [pinnedStart, start]);

  return {
    scrollerRef,
    onScroll,
    visibleRows,
    hiddenRowCount: start,
    revealEarlier,
    showJumpToLatest,
    jumpToLatest,
    animateAfter: animateAfterRef.current ?? Number.POSITIVE_INFINITY,
    loadOlder,
  };
}

function AgentTraceTimelineSkeleton() {
  return (
    <div className="app-skeleton-inert space-y-2" role="status" aria-label="Loading trace">
      {[["6.5rem", "68%"], ["8rem", "84%"], ["5.5rem", "52%"], ["7rem", "74%"]].map(([titleW, bodyW], i) => (
        <div key={i} className="flex gap-1.5 text-sm" style={{ opacity: 1 - i * 0.16 }} aria-hidden="true">
          <span className="app-list-skeleton-mark mt-0.5 size-5 shrink-0" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex min-w-0 items-baseline leading-5"><SkeletonBar width={titleW} /></div>
            <div className="text-xs leading-5"><SkeletonBar width={bodyW} /></div>
          </div>
        </div>
      ))}
    </div>
  );
}

function AgentTraceTimeline({ rows, animateAfter }: { rows: AgentTraceRow[]; animateAfter: number }) {
  return (
    <div className="space-y-2">
      {rows.map((row) => row.kind === "group" ? (
        <div
          key={row.key}
          data-trace-row={row.key}
          className="flex items-center gap-2 pt-1 text-xs font-black uppercase tracking-wide text-muted-foreground"
        >
          <span className="h-px flex-1 bg-border" />
          <span className="max-w-[70%] truncate">{row.label}</span>
          <span className="h-px flex-1 bg-border" />
        </div>
      ) : (
        <div
          key={row.key}
          data-trace-row={row.key}
          className={cn(row.item.timestamp > animateAfter && "animate-in fade-in-0 slide-in-from-bottom-1 duration-300 motion-reduce:animate-none")}
        >
          <AgentTraceTimelineCard item={row.item} />
        </div>
      ))}
    </div>
  );
}

const AgentTraceTimelineCard = memo(function AgentTraceTimelineCard({ item }: { item: AgentTraceTimelineItem }) {
  if (item.kind === "output") {
    return (
      <div className="app-agent-instance-content app-agent-trace-content pl-6.5 text-sm leading-7 text-foreground [overflow-wrap:anywhere]">
        <RichMessageContent body={item.body} />
      </div>
    );
  }
  const Icon = TIMELINE_KIND_ICON[item.kind];
  const fields = item.fields || [];
  const blocks = item.blocks || [];
  const primary = agentTracePrimaryText(item, fields, blocks);
  const detailBlocks = blocks.filter((b) => b.format === "json" || b.label === "Raw preview" || b.label === "Metadata");
  const isReasoning = traceFieldValue(fields, "Category") === "reasoning";

  return (
    <div className={cn("group flex gap-1.5 text-sm", TIMELINE_KIND_CLASS[item.kind])}>
      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md bg-background text-muted-foreground ring-1 ring-border/70">
        <Icon className="size-3" />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 leading-5">
          <span className="font-semibold text-foreground">{primary.title}</span>
          {primary.subject && <code
            title={primary.subject}
            className="min-w-0 max-w-full truncate rounded bg-muted/70 px-1 font-mono text-xs text-foreground"
          >{primary.subject}</code>}
          {primary.meta && <span className={cn("text-xs", primary.failed ? "font-semibold text-destructive" : "text-muted-foreground")}>{primary.meta}</span>}
          <span className="text-xs tabular-nums text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
            {formatTime(new Date(item.timestamp).toISOString())}
          </span>
        </div>
        {isReasoning && item.body ? (
          <AgentTraceDisclosure label="Show reasoning">
            <div className="app-agent-instance-content app-agent-trace-content mt-1 text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">
              <RichMessageContent body={item.body} />
            </div>
          </AgentTraceDisclosure>
        ) : primary.output ? (
          <AgentTraceToolOutput output={primary.output} />
        ) : primary.body ? (
          <div className="app-agent-instance-content app-agent-trace-content text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">
            <RichMessageContent body={primary.body} />
          </div>
        ) : null}
        {detailBlocks.length > 0 && (
          <AgentTraceDisclosure label="Debug details">
            <div className="mt-1.5 space-y-1.5">
              {detailBlocks.map((block) => (
                <section key={`${block.label}:${block.text.slice(0, 32)}`} className="space-y-1">
                  <div className="text-xs font-black uppercase leading-4 text-muted-foreground">{block.label}</div>
                  {block.format === "json" || block.format === "diff" ? (
                    <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded border border-border/70 bg-background/80 p-1.5 font-mono text-xs leading-4 text-foreground">{block.text}</pre>
                  ) : (
                    <div className="app-agent-instance-content app-agent-trace-content rounded border border-border/70 bg-background/80 p-1.5 text-xs leading-5 text-foreground [overflow-wrap:anywhere]">
                      <RichMessageContent body={block.text} />
                    </div>
                  )}
                </section>
              ))}
            </div>
          </AgentTraceDisclosure>
        )}
      </div>
    </div>
  );
}, sameValue);

function AgentTraceDisclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="w-full">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((c) => !c)}
        className="inline-flex items-center gap-0.5 text-xs font-semibold leading-5 text-muted-foreground hover:text-foreground"
      >
        {label}
        <ChevronDown className={cn("size-3 transition-transform duration-200", open && "rotate-180")} />
      </button>
      {open && <div className="animate-in fade-in-0 duration-200 motion-reduce:animate-none">{children}</div>}
    </div>
  );
}

function AgentTraceToolOutput({ output }: { output: AgentTraceToolOutputText }) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = output.preview.endsWith("\n...");
  const text = expanded ? output.full : canExpand ? output.preview.slice(0, -4) : output.preview;
  return (
    <div className="app-agent-instance-content mt-0.5 overflow-hidden rounded-[8px] bg-foreground/[0.045]">
      {output.format === "diff" ? (
        <UnifiedDiffView text={text} />
      ) : (
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap px-2 py-1.5 font-mono text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">{text}</pre>
      )}
      {canExpand && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((c) => !c)}
          className="flex w-full items-center justify-center gap-0.5 border-t border-border/60 py-0.5 text-[11px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {expanded ? "Show less" : "Show all"}
          <ChevronDown className={cn("size-3 transition-transform duration-200", expanded && "rotate-180")} />
        </button>
      )}
    </div>
  );
}

function agentTracePrimaryText(
  item: AgentTraceTimelineItem, fields: AgentTraceTimelineField[], blocks: AgentTraceTimelineBlock[],
): {
  title: string;
  subject?: string;
  meta?: string;
  failed?: boolean;
  body?: string;
  output?: AgentTraceToolOutputText
} {
  if (item.kind === "tool") {
    const tool = traceFieldValue(fields, "Tool") || item.title;
    const command = traceFieldValue(fields, "Command");
    const path = traceFieldValue(fields, "Path");
    const exitCode = traceFieldValue(fields, "Exit code");
    const callType = traceFieldValue(fields, "Type");
    const patch = traceBlockText(blocks, "Patch");
    const full = traceBlockText(blocks, "Output") || patch || traceBlockText(blocks, "Changes") || traceBlockText(blocks, "Arguments");
    const [title, subject] = command ? ["Ran", command] : path && callType === "fileChange" ? ["Updated", path] : path ? [tool, path] : [tool, ""];
    const shownStatus = traceFieldValue(fields, "Status") || traceFieldValue(fields, "Summary").match(/^tool\s+([^:]+):/i)?.[1] || "";
    const meta = [shownStatus, exitCode ? `exit ${exitCode}` : "", !command && callType && callType !== tool ? callType : "", traceFieldValue(fields, "Method")].filter(Boolean).join(" · ");
    const preview = traceToolPreviewText(full);
    return {
      title, subject, meta,
      failed: FAILED_TOOL_STATUSES.has(shownStatus.toLowerCase()) || Boolean(exitCode && exitCode !== "0"),
      output: preview ? { preview, full, format: full === patch && patch ? "diff" : "text" } : undefined,
    };
  }
  if (item.kind === "input") return { title: "Input", body: item.body };
  if (item.kind === "error" || item.kind === "status") return { title: item.title, body: item.body };
  if (traceFieldValue(fields, "Category") === "reasoning") return {
    title: "Reasoning",
    meta: traceFieldValue(fields, "Status"),
  };
  return {
    title: traceFieldValue(fields, "Summary") || item.title,
    meta: traceFieldValue(fields, "Method"),
    body: traceBlockText(blocks, "Output"),
  };
}

export function AgentInstanceWindowShell({
  target, account, busy, labelledBy, children, onClose, scrollRef, onScroll, overlay, controls,
}: {
  target: AgentTraceTarget;
  account?: string;
  busy: boolean;
  labelledBy: string;
  children: ReactNode;
  onClose: () => void;
  scrollRef?: Ref<HTMLDivElement>;
  onScroll?: () => void;
  overlay?: ReactNode;
  controls?: AgentInstanceControlsProps | null;
}) {
  const headerContext = [target.activity || target.status || "offline", target.gitBranch, account].filter(Boolean).join(" | ");
  return (
    <CenteredDialogShell
      open busy={busy} labelledBy={labelledBy}
      overlayClassName="app-agent-instance-overlay items-center! py-4!"
      panelClassName="app-agent-instance-window [--app-agent-instance-window-radius:1.5rem] rounded-t-[var(--app-agent-instance-window-radius)] rounded-b-none sm:rounded-[var(--app-agent-instance-window-radius)] [-webkit-app-region:no-drag] [&_*]:[-webkit-app-region:no-drag] [&_.app-agent-instance-content]:rounded-[calc(var(--app-agent-instance-window-radius)-1rem)] [&_.app-agent-instance-content]:select-text [&_.app-agent-instance-content]:[-webkit-touch-callout:default] [&_.app-agent-instance-content_:is(.rich-message,.rich-message_*,pre,code)]:select-text [&_.app-agent-instance-content_:is(.rich-message,.rich-message_*,pre,code)]:[-webkit-touch-callout:default] [&_.app-agent-trace-content_.rich-message_:is(pre,pre_code)]:max-w-full [&_.app-agent-trace-content_.rich-message_:is(pre,pre_code)]:whitespace-pre-wrap [&_.app-agent-trace-content_.rich-message_:is(pre,pre_code)]:[overflow-wrap:anywhere] [&_.app-agent-trace-content_.rich-message_:is(pre,pre_code)]:break-words flex max-h-[86vh] max-w-3xl flex-col overflow-hidden p-0"
      onCancel={onClose}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Face
            of={target.face ?? { kind: "agent", name: target.name, id: target.instanceId ?? null }}
            status={target.status}
            size="sm"
          />
          <div className="min-w-0">
            <h2 id={labelledBy} className="truncate text-sm font-black">{target.name}</h2>
            <p className="truncate text-xs text-muted-foreground" title={headerContext}>{headerContext}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {controls && <AgentInstanceActionButtons {...controls} compact />}
          <button
            type="button"
            title="Close"
            disabled={busy}
            onClick={onClose}
            className="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={scrollRef} onScroll={onScroll} data-agent-instance-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div>{children}</div>
        </div>
        {overlay && <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">{overlay}</div>}
      </div>
    </CenteredDialogShell>
  );
}
