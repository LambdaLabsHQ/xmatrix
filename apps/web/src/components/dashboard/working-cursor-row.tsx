"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { FaceOf, WorkingPresenceRecord } from "@xmatrix/protocol";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Face } from "./face";
import { LiveAgentCursorStatus } from "../pages/collaborative-cursor";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import {
  formatWorkingCursorAction,
  formatWorkingCursorElapsed,
  isWorkingCursorWaitingOnViewer,
  resolveWorkingActorDisplayName,
  type OffscreenActivityItem,
} from "./working-cursor-state";

/**
 * Shared inline summary (`name · verb+object · elapsed`) used by BOTH Channel
 * right-margin Agent rows and Page `PenContent` pills so documents and channels
 * speak one unified presence vocabulary.
 */
function WorkingCursorInlineText({
  name,
  showName = true,
  record,
  now,
  currentUserId,
  secondaryLabel,
  className,
}: {
  name: string;
  showName?: boolean;
  record: WorkingPresenceRecord;
  now: number;
  currentUserId?: string | null;
  secondaryLabel?: string;
  className?: string;
}) {
  const action = formatWorkingCursorAction(record, currentUserId);
  const elapsed = formatWorkingCursorElapsed(record.since, now);
  const waitingOnMe = isWorkingCursorWaitingOnViewer(record, currentUserId);
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-[12px] leading-tight", className)}>
      {showName && <span className="truncate font-medium text-foreground">{name}</span>}
      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          waitingOnMe
            ? cn("font-medium", statusInkClass("attention"))
            : "text-muted-foreground",
        )}
        data-waiting-on-viewer={waitingOnMe ? "true" : undefined}
      >
        {action}
        {secondaryLabel ? ` · ${secondaryLabel}` : ""}
      </span>
      <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground/80">
        {elapsed}
      </span>
    </span>
  );
}

/**
 * Single-line working cursor row for the Channel details drawer:
 * face/dot, name, verb + object (`正在改`, `Bash · pnpm test`, `在等 CI`, `在等你`),
 * and live elapsed time. Clicking jumps straight to `record.blockId`.
 */
export function WorkingCursorRow({
  record,
  label,
  showName = true,
  face,
  leading,
  now,
  currentUserId,
  away,
  onJump,
  onFallbackClick,
  trailing,
  className,
}: {
  record: WorkingPresenceRecord;
  label?: string;
  showName?: boolean;
  face?: FaceOf;
  leading?: ReactNode;
  now: number;
  currentUserId?: string | null;
  away?: "above" | "below" | null;
  onJump?: (blockId: string) => void;
  onFallbackClick?: () => void;
  trailing?: ReactNode;
  className?: string;
}) {
  const displayName = label ?? resolveWorkingActorDisplayName(record);
  const waitingOnMe = isWorkingCursorWaitingOnViewer(record, currentUserId);
  const canJump = Boolean(record.blockId && onJump);
  const clickable = canJump || Boolean(onFallbackClick);
  const DirectionIcon = away === "above" ? ChevronUp : away === "below" ? ChevronDown : null;

  return (
    <div
      data-testid="working-cursor-row"
      data-actor-key={`${record.actor.kind}:${record.actor.id}`}
      data-verb={record.verb}
      data-block-id={record.blockId ?? undefined}
      data-waiting-on-viewer={waitingOnMe ? "true" : undefined}
      className={cn(
        "group flex h-10 w-full max-w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-lg px-2 shadow-none transition-colors",
        waitingOnMe
          ? "bg-[color-mix(in_oklch,oklch(0.76_0.095_75)_16%,var(--background))] hover:bg-[color-mix(in_oklch,oklch(0.76_0.095_75)_22%,var(--background))]"
          : "hover:bg-foreground/[0.04]",
        className,
      )}
    >
      {leading}
      <button
        type="button"
        data-working-cursor-jump
        disabled={!clickable}
        onClick={() => {
          if (record.blockId && onJump) {
            onJump(record.blockId);
            return;
          }
          onFallbackClick?.();
        }}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-primary",
          clickable ? "cursor-pointer" : "cursor-default",
        )}
        title={canJump ? `${displayName} · ${formatWorkingCursorAction(record, currentUserId)}（点击定位到对应块）` : `${displayName} · ${formatWorkingCursorAction(record, currentUserId)}`}
      >
        {!leading && (face ? (
          <Face of={face} size="xs" shape="circle" className="shrink-0 rounded-full" />
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              "size-2 shrink-0 rounded-full",
              waitingOnMe ? "bg-[var(--m-ink-attention,var(--accent))]" : "bg-primary animate-pulse",
            )}
          />
        ))}
        <WorkingCursorInlineText
          name={displayName}
          showName={showName}
          record={record}
          now={now}
          currentUserId={currentUserId}
          className="flex-1"
        />
        {DirectionIcon && (
          <DirectionIcon className="size-3 shrink-0 text-muted-foreground/75" aria-hidden="true" />
        )}
      </button>
      {trailing}
    </div>
  );
}

const MAX_VISIBLE_EDGE_ACTORS = 4;

/**
 * Off-viewport cursor flag styled identically to in-document pure solid-color cursors:
 * solid actor-color fill + crisp white directional chevron, name, and concise action
 * (zero white card border, zero inline circular avatar).
 */
function OffscreenEdgeActorPill({
  item,
  direction,
  isPrimaryStatus,
  compact,
  onJump,
}: {
  item: OffscreenActivityItem;
  direction: "above" | "below";
  isPrimaryStatus: boolean;
  compact: boolean;
  onJump: (blockId: string, sequence?: number) => void;
}) {
  const Icon = direction === "above" ? ChevronUp : ChevronDown;
  const solidBg = item.waitingOnViewer ? "#b45309" : item.color;
  const fullLabel = item.action ? `${item.name} · ${item.action}` : item.name;
  const statusClassName = cn(
    "min-w-0 truncate font-medium text-white/95",
    compact
      ? "max-w-[7.5rem]"
      : isPrimaryStatus
        ? "max-w-[10rem] sm:max-w-[15rem]"
        : "hidden max-w-[9.5rem] sm:inline",
  );

  return (
    <button
      type="button"
      data-testid={item.testId}
      data-offscreen-actor={item.actorKey}
      data-actor-kind={item.actorKind}
      data-block-id={item.blockId}
      data-active={item.active ? "true" : undefined}
      data-waiting-on-viewer={item.waitingOnViewer ? "true" : undefined}
      onClick={() => onJump(item.blockId, item.sequence)}
      aria-label={item.ariaLabel ?? `${fullLabel} (${direction === "above" ? "above viewport" : "below viewport"}, click to jump)`}
      title={`${fullLabel}（点击跳转）`}
      className="group/edge-pill inline-flex max-w-full shrink-0 cursor-pointer items-center px-[3px] py-0.5 text-left focus-visible:outline-none"
    >
      <span
        style={{ backgroundColor: solidBg, color: "#ffffff", "--offscreen-color": solidBg } as CSSProperties}
        className={cn(
          "app-offscreen-edge-pill relative inline-flex h-[24px] max-w-full items-center gap-1.5 overflow-hidden rounded-full pl-[2px] pr-2.5 text-[12px] font-semibold leading-none text-white transition-[filter] hover:brightness-95 motion-reduce:animate-none",
          direction === "above"
            ? "animate-[app-offscreen-pill-enter-above_360ms_cubic-bezier(0.22,1,0.36,1)_both]"
            : "animate-[app-offscreen-pill-enter-below_360ms_cubic-bezier(0.22,1,0.36,1)_both]",
          item.active && "is-gliding",
          "group-focus-visible/edge-pill:outline-2 group-focus-visible/edge-pill:outline-offset-1 group-focus-visible/edge-pill:outline-primary",
        )}
      >
        <Face
          of={item.face}
          size="xs"
          shape="circle"
          showKindBadge={false}
          glass={false}
          className="size-5! shrink-0 rounded-full bg-white [&_.identity-avatar-face]:!size-5"
        />
        <Icon className="size-3 shrink-0 text-white" aria-hidden="true" />
        <span className={cn("shrink-0 truncate", compact ? "max-w-[6.5rem]" : "max-w-[8rem]")}>
          {item.name}
        </span>
        {item.liveInstanceId ? (
          <LiveAgentCursorStatus
            instanceId={item.liveInstanceId}
            fallback={item.action || undefined}
            persistedStartedAt={item.persistedWorkStartedAt}
            preferFallback={item.preferActionFallback}
            announceStatus={false}
            className={statusClassName}
          />
        ) : item.action ? (
          <span className={statusClassName}>
            · {item.action}
          </span>
        ) : null}
      </span>
    </button>
  );
}

/**
 * Unified off-viewport solid-color cursor edge rail placed at the top or bottom
 * of the viewport whenever AI Agents or Humans are working/located outside the
 * visible region. Uses the exact same pure solid-color cursor visual as in-document
 * cursors; clicking jumps straight to that collaborator's block.
 */
export function WorkingCursorEdgeCounter({
  direction,
  blockIds,
  items,
  onJump,
  className,
  layout = "track",
}: {
  direction: "above" | "below";
  blockIds: readonly string[];
  items?: readonly OffscreenActivityItem[];
  onJump: (blockId: string, sequence?: number) => void;
  className?: string;
  /** `"track"` spans the viewport edge with continuous horizontal sliding; `"compact"` fits narrow margins. */
  layout?: "track" | "compact";
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const carriageRef = useRef<HTMLDivElement | null>(null);
  const [travelPx, setTravelPx] = useState(0);

  const hasItems = Boolean(items && items.length > 0);
  const visibleItems = hasItems ? items!.slice(0, MAX_VISIBLE_EDGE_ACTORS) : [];
  const overflowItems = hasItems ? items!.slice(MAX_VISIBLE_EDGE_ACTORS) : [];
  const primaryRailPosition = visibleItems.length > 0
    ? visibleItems.reduce((sum, item) => sum + item.railPosition, 0) / visibleItems.length
    : 0.5;
  const distinctBlockCount = hasItems
    ? new Set(items!.map((item) => item.blockId)).size
    : blockIds.length;

  useLayoutEffect(() => {
    if (!hasItems || layout !== "track") {
      setTravelPx(0);
      return;
    }
    const track = trackRef.current;
    const carriage = carriageRef.current;
    if (!track || !carriage) return;
    const measure = () => {
      const nextTravel = Math.max(0, track.clientWidth - carriage.offsetWidth);
      setTravelPx((prev) => (Math.abs(prev - nextTravel) <= 1 ? prev : nextTravel));
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    observer.observe(carriage);
    return () => observer.disconnect();
  }, [hasItems, layout, visibleItems.length, overflowItems.length]);

  if (!hasItems && blockIds.length === 0) return null;

  if (!hasItems) {
    const Icon = direction === "above" ? ChevronUp : ChevronDown;
    const text = direction === "above"
      ? `上面 ${blockIds.length} 块在变`
      : `下面 ${blockIds.length} 块在变`;

    return (
      <button
        type="button"
        data-testid={`working-cursor-edge-${direction}`}
        data-offscreen-count={blockIds.length}
        onClick={() => onJump(blockIds[0]!)}
        className={cn(
          "inline-flex h-[24px] items-center gap-1 rounded-full bg-primary px-2.5 text-[12px] font-semibold leading-none text-primary-foreground transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-primary",
          className,
        )}
      >
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{text}</span>
      </button>
    );
  }

  const offsetPx = layout === "track" ? Math.round(travelPx * primaryRailPosition) : 0;
  const compact = layout === "compact";
  const firstStatusIndex = visibleItems.findIndex((item) => Boolean(item.liveInstanceId || item.action));

  const carriage = (
    <div
      ref={carriageRef}
      data-testid={`working-cursor-edge-${direction}`}
      data-offscreen-count={distinctBlockCount}
      data-offscreen-actors={items!.length}
      data-offscreen-direction={direction}
      data-offscreen-rail-pos={primaryRailPosition.toFixed(3)}
      style={layout === "track" ? { transform: `translate3d(${offsetPx}px, 0, 0)` } : undefined}
      className={cn(
        "app-offscreen-edge-carriage relative z-10 inline-flex max-w-full items-center",
        layout === "track" && "transition-transform duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        compact && "flex-col items-start gap-0.5",
      )}
    >
      {visibleItems.map((item, idx) => (
        <OffscreenEdgeActorPill
          key={item.actorKey}
          item={item}
          direction={direction}
          isPrimaryStatus={idx === firstStatusIndex}
          compact={compact}
          onJump={onJump}
        />
      ))}
      {overflowItems.length > 0 && (
        <button
          type="button"
          data-offscreen-overflow={overflowItems.length}
          onClick={() => onJump(overflowItems[0]!.blockId, overflowItems[0]!.sequence)}
          title={overflowItems.map((item) => (item.action ? `${item.name} · ${item.action}` : item.name)).join(" / ")}
          aria-label={`${overflowItems.length} more updating ${direction}`}
          className="inline-flex shrink-0 cursor-pointer items-center px-[3px] py-0.5 focus-visible:outline-none"
        >
          <span className="inline-flex h-[24px] items-center rounded-full bg-foreground/80 px-2 text-[11px] font-semibold leading-none text-background transition-opacity hover:opacity-90">
            +{overflowItems.length}
          </span>
        </button>
      )}
    </div>
  );

  if (compact) {
    return (
      <div className={cn("group/edge-track app-offscreen-edge-track max-w-full", className)} data-offscreen-edge-track={direction}>
        {carriage}
      </div>
    );
  }

  return (
    <div
      ref={trackRef}
      data-offscreen-edge-track={direction}
      className={cn("group/edge-track app-offscreen-edge-track relative flex h-8 min-w-0 flex-1 items-center overflow-hidden", className)}
    >
      {carriage}
    </div>
  );
}
