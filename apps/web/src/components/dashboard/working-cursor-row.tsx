"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { FaceOf, WorkingPresenceRecord } from "@xmatrix/protocol";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Face } from "./face";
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
 * Single-line working cursor row for the right margin:
 * face/dot, name, verb + object (`正在改`, `Bash · pnpm test`, `在等 CI`, `在等你`),
 * and live elapsed time. Clicking jumps straight to `record.blockId`; optional
 * trailing slot carries the click-popover trigger for machine/model/effort/ctx/Stop.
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

const MAX_VISIBLE_EDGE_ACTORS = 3;

function OffscreenEdgeActorPill({
  item,
  direction,
  index,
  compact,
  onJump,
}: {
  item: OffscreenActivityItem;
  direction: "above" | "below";
  index: number;
  compact: boolean;
  onJump: (blockId: string) => void;
}) {
  const Icon = direction === "above" ? ChevronUp : ChevronDown;
  const accentColor = item.waitingOnViewer ? "var(--m-ink-attention, var(--accent))" : item.color;
  const fullLabel = `${item.name} · ${item.action}`;

  return (
    <button
      type="button"
      data-offscreen-actor={item.actorKey}
      data-actor-kind={item.actorKind}
      data-block-id={item.blockId}
      data-active={item.active ? "true" : undefined}
      data-waiting-on-viewer={item.waitingOnViewer ? "true" : undefined}
      onClick={() => onJump(item.blockId)}
      aria-label={`${fullLabel} (${direction === "above" ? "above viewport" : "below viewport"}, click to jump)`}
      title={`${fullLabel}（点击跳转）`}
      className="group/edge-pill inline-flex max-w-full shrink-0 cursor-pointer items-center px-[3px] py-0.5 text-left focus-visible:outline-none"
    >
      <span
        style={{ "--offscreen-color": item.color } as CSSProperties}
        className={cn(
          "app-offscreen-edge-pill relative inline-flex h-7 max-w-full items-center gap-1.5 overflow-hidden rounded-full border bg-card/95 pl-1 pr-2.5 text-[12px] leading-none transition-colors motion-reduce:animate-none",
          direction === "above"
            ? "animate-[app-offscreen-pill-enter-above_360ms_cubic-bezier(0.22,1,0.36,1)_both]"
            : "animate-[app-offscreen-pill-enter-below_360ms_cubic-bezier(0.22,1,0.36,1)_both]",
          item.waitingOnViewer
            ? "border-[color-mix(in_oklch,oklch(0.76_0.095_75)_52%,var(--border))] bg-[color-mix(in_oklch,oklch(0.76_0.095_75)_12%,var(--card))]"
            : "border-[color-mix(in_oklch,var(--offscreen-color)_34%,var(--border))] hover:border-[color-mix(in_oklch,var(--offscreen-color)_60%,var(--border))]",
          "group-focus-visible/edge-pill:outline-2 group-focus-visible/edge-pill:outline-offset-1 group-focus-visible/edge-pill:outline-primary",
        )}
      >
        {item.active && (
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-2.5 h-[2px] rounded-full bg-[linear-gradient(90deg,transparent_0%,var(--offscreen-color)_50%,transparent_100%)] bg-[length:48%_100%] bg-no-repeat opacity-80 animate-[app-offscreen-sheen-glide_2.6s_ease-in-out_infinite] motion-reduce:animate-none group-hover/edge-track:[animation-play-state:paused] group-focus-within/edge-track:[animation-play-state:paused]",
              direction === "above" ? "top-0" : "bottom-0",
            )}
            style={{ animationDelay: `${(index % 3) * -0.8}s` }}
          />
        )}
        <span
          className={cn(
            "app-offscreen-avatar-slot relative inline-flex h-5 shrink-0 items-center justify-center",
            item.active ? "w-7" : "w-5",
          )}
        >
          <span
            className={cn(
              "app-offscreen-avatar-runner relative inline-flex items-center justify-center rounded-full ring-[1.5px] ring-[var(--offscreen-color)]",
              item.active && "is-gliding will-change-transform animate-[app-offscreen-avatar-glide_2.6s_ease-in-out_infinite] motion-reduce:animate-none group-hover/edge-track:[animation-play-state:paused] group-focus-within/edge-track:[animation-play-state:paused]",
            )}
            style={{ animationDelay: `${(index % 3) * -0.8}s` }}
          >
            <Face
              of={item.face}
              size="xs"
              shape="circle"
              showKindBadge={false}
              glass={false}
              className="[&_.identity-avatar-face]:size-[18px] [&_.identity-avatar-face]:text-[9px]"
            />
            {item.active && (
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -bottom-0.5 size-[6px] rounded-full ring-[1.5px] ring-card"
                style={{ backgroundColor: accentColor }}
              />
            )}
          </span>
        </span>
        <Icon className="size-3 shrink-0" style={{ color: accentColor }} aria-hidden="true" />
        <span
          className={cn(
            "min-w-0 items-center gap-1 truncate",
            compact || index === 0 ? "inline-flex" : "hidden sm:inline-flex",
          )}
        >
          <span className={cn("shrink-0 truncate font-semibold text-foreground", compact ? "max-w-[5.5rem]" : "max-w-[7rem]")}>
            {item.name}
          </span>
          <span
            className={cn(
              "min-w-0 truncate font-normal",
              compact
                ? "max-w-[7rem]"
                : index === 0
                  ? "max-w-[10rem] sm:max-w-[13rem]"
                  : "max-w-[8.5rem]",
              item.waitingOnViewer
                ? cn("font-medium", statusInkClass("attention"))
                : "text-muted-foreground",
            )}
          >
            {item.action}
          </span>
        </span>
      </span>
    </button>
  );
}

/**
 * Sliding off-viewport activity edge bar placed at the top or bottom of the viewport
 * when AI Agents or Humans are updating/working outside the visible region.
 * Renders each actor's `<Face>` avatar + live action on a horizontal rail that glides
 * smoothly along the edge as the reader scrolls or activity shifts; clicking jumps straight
 * to that actor's block.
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
  onJump: (blockId: string) => void;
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
          "inline-flex items-center gap-1 rounded-full border border-primary/25 bg-background/90 px-2.5 py-1 text-[11px] font-medium text-primary shadow-sm backdrop-blur-sm transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary",
          className,
        )}
      >
        <Icon className="size-3 shrink-0" aria-hidden="true" />
        <span>{text}</span>
      </button>
    );
  }

  const offsetPx = layout === "track" ? Math.round(travelPx * primaryRailPosition) : 0;
  const anyActive = visibleItems.some((item) => item.active);
  const compact = layout === "compact";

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
          index={idx}
          compact={compact}
          onJump={onJump}
        />
      ))}
      {overflowItems.length > 0 && (
        <button
          type="button"
          data-offscreen-overflow={overflowItems.length}
          onClick={() => onJump(overflowItems[0]!.blockId)}
          title={overflowItems.map((item) => `${item.name} · ${item.action}`).join(" / ")}
          aria-label={`${overflowItems.length} more updating ${direction}`}
          className="inline-flex shrink-0 cursor-pointer items-center px-[3px] py-0.5 focus-visible:outline-none"
        >
          <span className="inline-flex h-7 items-center gap-1 rounded-full border border-border/70 bg-card/95 px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground">
            <span>+{overflowItems.length}</span>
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
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 transition-opacity duration-300",
          anyActive ? "bg-border/45 opacity-100" : "bg-border/25 opacity-70",
        )}
      />
      {carriage}
    </div>
  );
}
