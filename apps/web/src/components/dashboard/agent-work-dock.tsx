"use client";

import {
  memo,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { ArrowRightLeft, Loader2, RefreshCw, Trash2 } from "lucide-react";
import type {
  ChannelSnapshot,
  ObservabilityEvent,
  SerializedAgentInstance,
  SerializedAgentLaunch,
} from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { LiquidGlassPill } from "@/components/ui/material-surfaces";
import { statusInkClass } from "@/components/ui/status-tone";
import { useMountScope, useScopedEffect } from "@/lib/lifecycle/use-scope";
import { cn } from "@/lib/utils";
import { Face } from "./face";
import { AgentRuntimeNotice, agentRuntimeIssuePhrase, agentRuntimeNoticePhrase } from "./agent-runtime-notice";
import { AgentWorkIntent, AgentWorkIntentCard, agentWaitingPhrase, useIntentSince, useNow } from "./agent-work-intent";
import { useDesktopDetailsRailVisible } from "./agent-rail-helpers";
import { agentWorkCanReborn, createAgentWorkSelection, dockHoldsWork, type AgentWorkView } from "./agent-work-view";
import { MESSAGE_SURFACE_METRICS_EVENT, messageSurfaceOf } from "./message-surface-metrics";
import { RealtimeChannelsContext, RealtimeEventsContext, useRealtimeChannelSelection } from "./realtime-channels";
import { useChannelAgentLaunches } from "./timeline-view-model";
import { useInstanceLiveLabel, useTimelineLiveInstanceIds } from "./use-channel-live";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import {
  fixedContainingBlockRect,
  morphPanelPosition,
  observeToolbarLayout,
  useStableCallback,
} from "./workspace-shell-helpers";
import type { AgentTraceTarget, TimelineItem } from "./workspace-shell-message-model";
import { buildAgentWorkItems } from "./workspace-shell-recovered";

const NO_LAUNCHES: readonly SerializedAgentLaunch[] = [];
const NO_WORK_VIEWS: readonly AgentWorkView[] = [];

export const AgentWorkDetailsDock = memo(function AgentWorkDetailsDock({
  approvals,
  channel: catalogChannel,
  token,
  timeline,
  events,
  stoppingAgentInstanceIds,
  reborningAgentInstanceIds,
  onStopAgentInstance,
  onRebornAgentInstance,
  onHandoffAgentInstance,
  onOpenAgentTrace,
  traceAnchor = null,
  inPageMargin = false,
  compactLayout = false,
  statusInRail = false,
  wideOnly = false,
}: {
  approvals?: ReactNode;
  traceAnchor?: Element | null;
  inPageMargin?: boolean;
  compactLayout?: boolean;
  /** True when the desktop right-side Agents rail is mounted for this surface; hides bottom capsules whenever that rail is visible. */
  statusInRail?: boolean;
  wideOnly?: boolean;
  channel: ChannelSnapshot | null;
  token: string | null;
  timeline: TimelineItem[];
  events: ObservabilityEvent[];
  stoppingAgentInstanceIds: ReadonlySet<string>;
  reborningAgentInstanceIds: ReadonlySet<string>;
  onStopAgentInstance: (agentId: string, instance: SerializedAgentInstance, agentLabel: string) => void;
  onRebornAgentInstance: (agentId: string, instance: SerializedAgentInstance, agentLabel: string) => void;
  onHandoffAgentInstance: (agentId: string, instance: SerializedAgentInstance, agentLabel: string) => void;
  onOpenAgentTrace: (target: AgentTraceTarget, anchor?: Element) => void;
}) {
  const railShowsStatus = useDesktopDetailsRailVisible(statusInRail, wideOnly);
  const realtimeChannels = useContext(RealtimeChannelsContext);
  const realtimeEvents = useContext(RealtimeEventsContext);
  const launches = useChannelAgentLaunches(catalogChannel, token, timeline).data?.launches ?? NO_LAUNCHES;
  const channelId = catalogChannel?.id ?? "";
  const presentedViews = useRef<readonly AgentWorkView[]>([]);
  const selectWork = useMemo(
    () => createAgentWorkSelection((ch) => buildAgentWorkItems(ch, events, launches), presentedViews.current),
    [events, launches],
  );
  const allWorkItems = useRealtimeChannelSelection(catalogChannel, selectWork);
  useLayoutEffect(() => { presentedViews.current = allWorkItems; }, [allWorkItems]);
  // What the timeline already shows live is not drawn here again (dockHoldsWork);
  // on desktop viewports where the right-side Agents rail is visible, all agent
  // status and controls live in that rail instead of bottom capsules.
  const timelineLiveKey = useTimelineLiveInstanceIds();
  const workItems = useMemo(() => {
    if (railShowsStatus) return NO_WORK_VIEWS;
    const live = new Set(timelineLiveKey ? timelineLiveKey.split("\n") : []);
    const held = allWorkItems.filter((item) => dockHoldsWork(item, live));
    return held.length === allWorkItems.length ? allWorkItems : held;
  }, [allWorkItems, railShowsStatus, timelineLiveKey]);

  const readLatest = useCallback((key: string) => {
    const ch = realtimeChannels?.get(channelId);
    if (!ch) return undefined;
    const liveEvents = realtimeEvents?.get(channelId)?.events;
    return buildAgentWorkItems(ch, liveEvents ? [...liveEvents] : events, launches).find((i) => i.key === key);
  }, [realtimeChannels, realtimeEvents, channelId, events, launches]);

  const openTrace = useStableCallback((key: string, anchor: Element) => {
    const item = readLatest(key);
    if (item) onOpenAgentTrace(item.target, anchor);
  });
  const stopInstance = useStableCallback((key: string) => {
    const item = readLatest(key);
    if (item && item.canStop !== false) onStopAgentInstance(item.agentId, item.instance, item.agentLabel);
  });
  const rebornInstance = useStableCallback((key: string) => {
    const item = readLatest(key);
    if (item && agentWorkCanReborn(item)) onRebornAgentInstance(item.agentId, item.instance, item.agentLabel);
  });
  const handoffInstance = useStableCallback((key: string) => {
    const item = readLatest(key);
    if (item && agentWorkCanReborn(item)) onHandoffAgentInstance(item.agentId, item.instance, item.agentLabel);
  });

  const intentSince = useIntentSince(workItems);
  const now = useNow(undefined, workItems.some((i) => i.displayStatus === "busy" || Boolean(i.waiting)));
  const dockRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLElement | null>(null);
  const animationRoster = JSON.stringify(workItems.map((i) => i.key));

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || typeof IntersectionObserver === "undefined") return;
    const items = Array.from(scroller.querySelectorAll<HTMLElement>(":scope > .app-agent-work-item"));
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        el.dataset.workVisible = String(entry.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0);
      }
    }, { root: scroller, threshold: [0, Number.EPSILON] });
    for (const item of items) {
      item.dataset.workVisible = "false";
      observer.observe(item);
    }
    return () => {
      observer.disconnect();
      for (const item of items) delete item.dataset.workVisible;
    };
  }, [animationRoster]);

  const hasApprovals = Boolean(approvals);

  useLayoutEffect(() => {
    if (inPageMargin || (workItems.length === 0 && !hasApprovals)) {
      surfaceRef.current?.style.removeProperty("--app-agent-work-dock-clearance");
      return;
    }
    const dock = dockRef.current;
    const scroller = scrollerRef.current ?? dock;
    const surface = messageSurfaceOf(dock);
    if (!dock || !scroller || !surface) return;
    surfaceRef.current = surface;

    let lastClearancePx: string | null = null;
    const publishClearance = () => {
      const top = Math.min(scroller.getBoundingClientRect().top, dock.getBoundingClientRect().top);
      const nextValue = `${Math.max(0, Math.round(surface.getBoundingClientRect().bottom - top))}px`;
      if (nextValue === lastClearancePx) return;
      lastClearancePx = nextValue;
      surface.style.setProperty("--app-agent-work-dock-clearance", nextValue);
    };
    publishClearance();
    const observer = new ResizeObserver(publishClearance);
    observer.observe(scroller);
    observer.observe(dock);
    observer.observe(surface);
    surface.addEventListener(MESSAGE_SURFACE_METRICS_EVENT, publishClearance);
    window.addEventListener("resize", publishClearance);
    return () => {
      observer.disconnect();
      surface.removeEventListener(MESSAGE_SURFACE_METRICS_EVENT, publishClearance);
      window.removeEventListener("resize", publishClearance);
      surface.style.removeProperty("--app-agent-work-dock-clearance");
    };
  }, [workItems.length, hasApprovals, inPageMargin]);

  if (workItems.length === 0 && !approvals) return null;
  const controlsBusy = (id: string) => stoppingAgentInstanceIds.has(id) || reborningAgentInstanceIds.has(id);

  return (
    <div
      ref={dockRef}
      className={cn(
        "app-agent-work-dock pointer-events-none absolute inset-x-0 z-10 py-2 transition-opacity duration-150 ease-out motion-reduce:transition-none",
        compactLayout ? "px-3" : "px-5",
        !inPageMargin && "[[data-composer-panel-open=true]_&]:invisible [[data-composer-panel-open=true]_&]:opacity-0 [[data-composer-panel-open=true]_&]:duration-0 [[data-composer-panel-open=true]_&_*]:!pointer-events-none",
      )}
    >
      {approvals}
      {workItems.length > 0 && (
        <div ref={scrollerRef} className="app-agent-work-scroller pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto">
          {workItems.map((item) => (
            <AgentWorkAvatar
              key={item.key}
              item={item}
              intentSince={intentSince.get(item.key)}
              now={now}
              stopping={stoppingAgentInstanceIds.has(item.instanceId)}
              stopDisabled={controlsBusy(item.instanceId)}
              reborning={reborningAgentInstanceIds.has(item.instanceId)}
              rebornDisabled={controlsBusy(item.instanceId)}
              onStop={stopInstance}
              onReborn={rebornInstance}
              onHandoff={handoffInstance}
              onOpenAgentTrace={openTrace}
              traceAnchor={traceAnchor}
            />
          ))}
        </div>
      )}
    </div>
  );
});

const AgentWorkAvatar = memo(function AgentWorkAvatar({
  item, intentSince, now, stopping, stopDisabled, reborning, rebornDisabled,
  onStop, onReborn, onHandoff, onOpenAgentTrace, traceAnchor = null,
}: {
  item: AgentWorkView;
  traceAnchor?: Element | null;
  intentSince?: number;
  now?: number;
  stopping: boolean;
  stopDisabled: boolean;
  reborning: boolean;
  rebornDisabled: boolean;
  onStop: (key: string) => void;
  onReborn: (key: string) => void;
  onHandoff?: (key: string) => void;
  onOpenAgentTrace: (key: string, anchor: Element) => void;
}) {
  const scopeRef = useMountScope("visit", "agent-work-avatar");
  const [itemElement, setItemElement] = useState<HTMLDivElement | null>(null);
  const traceOpen = itemElement !== null && traceAnchor === itemElement;
  const openTraceHere = () => { if (itemElement) onOpenAgentTrace(item.key, itemElement); };

  const cancelLongPressRef = useRef<(() => void) | null>(null);
  const longPressTriggeredRef = useRef(false);
  const touchHandledRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const avatarButtonRef = useRef<HTMLButtonElement | null>(null);
  const actionPopupRef = useRef<HTMLDivElement | null>(null);
  const actionToolbarRef = useRef<HTMLDivElement | null>(null);
  const hoverStackRef = useRef<HTMLDivElement | null>(null);
  const morphContentRef = useRef<HTMLDivElement | null>(null);

  const [hoverPart, setHoverPart] = useState<"instance" | "intent">("instance");
  const [actionToolbarPosition, setActionToolbarPosition] = useState<CSSProperties>({ left: 0, top: 0 });
  const [stackAboveCapsule, setStackAboveCapsule] = useState(false);
  const [armedAction, setArmedAction] = useState<string | null>(null);
  const [overlayEngaged, setOverlayEngaged] = useState(false);
  const wasTraceOpenRef = useRef(false);
  const stopArmedByGestureRef = useRef(false);

  const controlsPinned = armedAction !== null;
  const stopArmed = armedAction === "stop";
  const { displayStatus, waiting, issue, notice, usageLimit, canReborn } = item;
  const canHandoff = canReborn && Boolean(onHandoff);
  // What the Instance reports doing this moment: thinking, writing, or a tool's name. Only while it is watched.
  const liveLabel = useInstanceLiveLabel(item.instanceId);
  const title = [
    item.agentLabel, item.label, item.branchLabel, liveLabel,
    waiting ? agentWaitingPhrase(waiting, now ?? Date.now()) : item.statusLabel,
    usageLimit?.title, item.wakeFailureReason,
    issue ? agentRuntimeIssuePhrase(issue, now ?? Date.now()) : undefined,
    notice ? agentRuntimeNoticePhrase(notice) : undefined,
  ].filter(Boolean).join(" - ");

  const clearLongPressTimer = () => {
    cancelLongPressRef.current?.();
    cancelLongPressRef.current = null;
  };
  const requestStopFromGesture = () => {
    clearLongPressTimer();
    if (stopDisabled || item.canStop === false) return;
    longPressTriggeredRef.current = true;
    suppressNextClickRef.current = true;
    stopArmedByGestureRef.current = true;
    setArmedAction("stop");
  };
  const pressArmed = (action: string, send: () => void) => {
    if (armedAction !== action) { setArmedAction(action); return; }
    setArmedAction(null);
    send();
  };
  const startLongPress = () => {
    clearLongPressTimer();
    if (stopDisabled || item.canStop === false) return;
    longPressTriggeredRef.current = false;
    cancelLongPressRef.current = scopeRef.current?.timeout(requestStopFromGesture, 450) ?? null;
  };
  const handleTouchEnd = (event: ReactTouchEvent<HTMLButtonElement>) => {
    clearLongPressTimer();
    touchHandledRef.current = true;
    if (longPressTriggeredRef.current) {
      event.preventDefault();
      longPressTriggeredRef.current = false;
    }
  };

  const positionActionToolbar = useCallback(() => {
    const avatar = avatarButtonRef.current;
    const popup = actionPopupRef.current;
    const stack = hoverStackRef.current;
    const content = morphContentRef.current;
    if (!avatar || !popup || !stack || !content) return;
    const capsule = avatar.closest(".app-agent-work-island") ?? avatar;
    const traceSlot = content.querySelector<HTMLElement>(":scope > .app-agent-work-trace-slot");
    const boundary = capsule.closest(".app-main")?.getBoundingClientRect().width ?? window.innerWidth;
    const traceWidth = Math.max(240, Math.min(560, boundary - 24));
    if (traceSlot) traceSlot.style.width = `${traceWidth}px`;
    if (capsule !== avatar) {
      setStackAboveCapsule(false);
    } else {
      const row = actionToolbarRef.current?.querySelector<HTMLElement>(".app-agent-work-action-row");
      const controlsWidth = row
        ? Array.from(row.children).reduce((sum, child) => sum + child.getBoundingClientRect().width, 0) + Math.max(0, row.children.length - 1) * 2 + 20
        : stack.getBoundingClientRect().width;
      const sideBySideWidth = Math.max(traceSlot ? traceWidth : 0, capsule.getBoundingClientRect().width + controlsWidth);
      setStackAboveCapsule(morphPanelPosition(capsule, sideBySideWidth).capsuleLeft > 1 || sideBySideWidth > boundary - 24);
    }
    const contentRect = content.getBoundingClientRect();
    const morph = morphPanelPosition(capsule, contentRect.width);
    const containing = fixedContainingBlockRect(popup);
    const nextPosition = {
      left: morph.left - (containing?.left ?? 0),
      top: morph.bottom - (containing?.top ?? 0),
      "--app-agent-work-capsule-x": `${morph.capsuleLeft}px`,
      "--app-agent-work-capsule-w": `${morph.capsuleWidth}px`,
      "--app-agent-work-capsule-h": `${morph.capsuleHeight}px`,
      "--app-agent-work-panel-w": `${Math.max(contentRect.width, morph.capsuleWidth)}px`,
      "--app-agent-work-panel-h": `${contentRect.height}px`,
    } as CSSProperties;
    setActionToolbarPosition((cur) => {
      const a = cur as Record<string, unknown>;
      const b = nextPosition as Record<string, unknown>;
      return Object.keys(b).every((k) => a[k] === b[k]) ? cur : nextPosition;
    });
  }, []);

  const island = Boolean(item.intent || waiting || issue || notice || liveLabel);
  const intentCard = Boolean(island && (item.intent || waiting)) && (
    <div className="app-agent-work-action-menu" data-mode="card" role="note">
      <AgentWorkIntentCard intent={item.intent} since={intentSince} now={now ?? Date.now()} busy={displayStatus === "busy"} waiting={waiting} />
    </div>
  );
  const armedButton = (action: "reborn" | "stop", label: string, busy: boolean, disabled: boolean, Icon: typeof RefreshCw, run: () => void) => {
    const armed = armedAction === action;
    return (
      <button type="button" aria-label={armed ? `Confirm ${action} ${item.instanceLabel}` : `${label} ${item.instanceLabel}`}
        disabled={disabled} className="app-agent-work-action" data-action={action} data-armed={armed || undefined}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); pressArmed(action, run); }}>
        {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" /> : <Icon className="size-3.5" aria-hidden="true" />}
        <span>{armed ? "Confirm" : label}</span>
      </button>
    );
  };
  const instanceCards = item.canStop !== false ? (
    <div ref={actionToolbarRef} className="app-agent-work-action-menu" data-usage={usageLimit ? usageLimit.severity : undefined}
      role="toolbar" aria-label={`Controls for ${item.instanceLabel}`}
      onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}
      onFocus={positionActionToolbar}>
      {usageLimit && (
        <p className={cn("app-agent-work-usage-line", usageLimit.severity === "limit" && "text-destructive")} role="note">{usageLimit.title}</p>
      )}
      <div className="app-agent-work-action-row">
        <span className="app-agent-work-instance-name">{item.label}</span>
        {canReborn && armedButton("reborn", "Reborn", reborning, rebornDisabled, RefreshCw, () => onReborn(item.key))}
        {canHandoff && (
          <button type="button" aria-label={`Hand off ${item.instanceLabel}`} disabled={rebornDisabled}
            className="app-agent-work-action" data-action="handoff"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setArmedAction(null); e.currentTarget.blur(); onHandoff?.(item.key); }}>
            <ArrowRightLeft className="size-3.5" aria-hidden="true" /><span>Handoff</span>
          </button>
        )}
        {armedButton("stop", "Stop", stopping, stopDisabled, Trash2, () => onStop(item.key))}
      </div>
    </div>
  ) : usageLimit && (
    <div className={cn("app-agent-work-action-menu", usageLimit.severity === "limit" && "text-destructive")} data-mode="card" role="note">
      <span className="app-agent-work-hover-line">{usageLimit.title}</span>
    </div>
  );

  const hoverCards = traceOpen ? instanceCards : hoverPart === "intent" && intentCard ? intentCard : instanceCards;
  const stacked = island || stackAboveCapsule;
  const morphShape = traceOpen ? (stacked ? "trace-panel" : "trace-row") : stacked ? "panel" : "row";
  const { left: actionLayerLeft, top: actionLayerTop, ...morphGeometry } = actionToolbarPosition;
  const hasHoverCards = Boolean(hoverCards);
  const overlayActive = controlsPinned || traceOpen || overlayEngaged;

  useScopedEffect("visit", "agent-work-trace-reset", () => {
    if (wasTraceOpenRef.current && !traceOpen) setArmedAction(null);
    wasTraceOpenRef.current = traceOpen;
  }, [traceOpen]);

  useScopedEffect("visit", "agent-work-dismiss", (s) => {
    if (!controlsPinned || !itemElement) return;
    s.defer(listenForOverlayDismissal((event) => {
      if (!(event.target instanceof Node && itemElement.contains(event.target))) setArmedAction(null);
    }, () => setArmedAction(null)));
  }, [controlsPinned, itemElement]);

  useLayoutEffect(() => {
    const avatar = avatarButtonRef.current;
    const stack = hoverStackRef.current;
    const workItem = avatar?.closest(".app-agent-work-item");
    const layoutRoot = avatar?.closest(".app-message-surface");
    if (!avatar || !stack || !workItem || !layoutRoot) return;
    const capsule = avatar.closest(".app-agent-work-island") ?? avatar;
    const capsuleObserver = new ResizeObserver(() => positionActionToolbar());
    capsuleObserver.observe(capsule);
    const stopFollowing = overlayActive
      ? observeToolbarLayout(avatar, stack, layoutRoot, positionActionToolbar, true,
        () => workItem.matches(":hover, :focus-within, [data-trace-open], [data-controls-open]"))
      : null;
    return () => { capsuleObserver.disconnect(); stopFollowing?.(); };
  }, [positionActionToolbar, hasHoverCards, island, traceOpen, overlayActive]);

  useLayoutEffect(() => { positionActionToolbar(); }, [armedAction, stackAboveCapsule, positionActionToolbar]);

  useLayoutEffect(() => {
    if (!stopArmed || !stopArmedByGestureRef.current) return;
    stopArmedByGestureRef.current = false;
    avatarButtonRef.current?.focus();
    actionToolbarRef.current?.querySelector<HTMLButtonElement>('[data-action="stop"]')?.focus();
  }, [stopArmed]);

  const avatarButton = (
    <button ref={avatarButtonRef} type="button" aria-label={`Open ${title}`}
      className="app-agent-work-avatar relative flex shrink-0 items-center justify-center rounded-full outline-none"
      onClick={(e) => {
        if (suppressNextClickRef.current) { suppressNextClickRef.current = false; e.preventDefault(); return; }
        openTraceHere();
      }}
      onContextMenu={(e) => {
        if (item.canStop === false) return;
        e.preventDefault(); e.stopPropagation(); requestStopFromGesture();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTraceHere(); }
        else if (item.canStop !== false && (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))) { e.preventDefault(); requestStopFromGesture(); }
      }}
      onPointerDown={(e) => { if (item.canStop !== false && !(touchHandledRef.current && e.pointerType !== "mouse") && e.pointerType !== "mouse") startLongPress(); }}
      onPointerEnter={positionActionToolbar}
      onPointerUp={(e) => {
        clearLongPressTimer();
        if (touchHandledRef.current && e.pointerType !== "mouse") { touchHandledRef.current = false; return; }
        if (longPressTriggeredRef.current) { e.preventDefault(); longPressTriggeredRef.current = false; }
      }}
      onPointerCancel={clearLongPressTimer} onPointerLeave={clearLongPressTimer}
      onTouchStart={() => { if (item.canStop !== false) { touchHandledRef.current = true; startLongPress(); } }}
      onTouchEnd={handleTouchEnd} onTouchCancel={clearLongPressTimer}
      onFocus={() => { setHoverPart("instance"); positionActionToolbar(); }}>
      <Face of={item.face} status={displayStatus} size="md" showKindBadge={false} glass={false} className="pointer-events-none" />
      {usageLimit && (
        <span className={cn(
          "app-agent-work-limit flex min-w-6 items-center justify-center rounded-full border border-background px-1 py-0.5 text-[9px] font-black uppercase leading-none shadow-sm",
          usageLimit.severity === "limit" ? "bg-destructive text-destructive-foreground" : statusInkClass("attention", "bg-background"),
        )}>{usageLimit.label}</span>
      )}
    </button>
  );

  return (
    <div ref={setItemElement} data-trace-open={traceOpen || undefined} data-controls-open={controlsPinned || undefined}
      className="app-agent-work-item group relative flex shrink-0 items-center"
      data-morph={hoverCards || traceOpen ? (traceOpen ? "trace" : morphShape) : undefined}
      style={morphGeometry}
      onPointerOver={(e) => {
        if (!overlayEngaged) setOverlayEngaged(true);
        const target = e.target as Element;
        if (target.closest(".app-agent-work-actions")) return;
        setHoverPart(target.closest(".app-agent-work-intent") ? "intent" : "instance");
      }}
      onPointerLeave={(e) => {
        if (overlayEngaged) setOverlayEngaged(false);
        if (e.pointerType === "mouse") setArmedAction(null);
      }}
      onFocusCapture={() => { if (!overlayEngaged) setOverlayEngaged(true); }}
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null;
        if (next ? e.currentTarget.contains(next) : document.hasFocus()) return;
        if (overlayEngaged) setOverlayEngaged(false);
        setArmedAction(null);
      }}>
      {island ? (
        <LiquidGlassPill className="app-agent-work-island cursor-pointer" data-waiting={waiting?.kind} data-status={displayStatus}
          onClick={(e) => { if (!avatarButtonRef.current?.contains(e.target as Node)) openTraceHere(); }}>
          {avatarButton}
          <AgentRuntimeNotice issue={issue} notice={notice} now={now ?? Date.now()} onOpenTrace={openTraceHere} />
          {(item.intent || waiting) && <AgentWorkIntent intent={item.intent} since={intentSince} now={now ?? Date.now()} busy={displayStatus === "busy"} waiting={waiting} />}
          {liveLabel && <span className="app-agent-work-intent-caption max-w-40 shrink-0 truncate">{liveLabel}</span>}
        </LiquidGlassPill>
      ) : avatarButton}
      {(hoverCards || traceOpen) && (
        <div ref={actionPopupRef} className="app-agent-work-actions" style={{ left: actionLayerLeft, top: actionLayerTop }}>
          <LiquidGlassPill className="app-agent-work-morph" data-shape={morphShape}>
            <div ref={morphContentRef} className="app-agent-work-morph-content">
              {traceOpen && <div className="app-agent-work-trace-slot" />}
              <div ref={hoverStackRef} className="app-agent-work-hover-stack">{hoverCards}</div>
              <span className="app-agent-work-morph-seat" aria-hidden="true" />
            </div>
          </LiquidGlassPill>
        </div>
      )}
    </div>
  );
});
