"use client";

import {
  memo,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import type { FaceOf, WorkingPresenceRecord } from "@xmatrix/protocol";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Face } from "./face";
import { LiveAgentCursorStatus, PageCollaborativeCursor } from "../pages/collaborative-cursor";
import { statusInkClass } from "@/components/ui/status-tone";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import {
  formatWorkingCursorAction,
  formatWorkingCursorElapsed,
  isWorkingCursorWaitingOnViewer,
  layoutOffscreenCursorOffsets,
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
  const locale = useReaderLocale();
  const action = formatWorkingCursorAction(record, currentUserId, locale);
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
  onJump?: (blockId: string, sequence?: number, actorKey?: string) => void;
  onFallbackClick?: () => void;
  trailing?: ReactNode;
  className?: string;
}) {
  const locale = useReaderLocale();
  const displayName = label ?? resolveWorkingActorDisplayName(record);
  const actionLabel = formatWorkingCursorAction(record, currentUserId, locale);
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
            onJump(record.blockId, undefined, `${record.actor.kind}:${record.actor.id}`);
            return;
          }
          onFallbackClick?.();
        }}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-primary",
          clickable ? "cursor-pointer" : "cursor-default",
        )}
        title={canJump
          ? (locale === "zh" ? `${displayName} · ${actionLabel}（点击定位到对应块）` : `${displayName} · ${actionLabel} (click to jump to block)`)
          : `${displayName} · ${actionLabel}`}
      >
        {!leading && (face ? (
          <Face of={face} size="xs" shape="circle" glass={false} className="shrink-0 rounded-full" />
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
 * Off-viewport collaborative cursor flag styled identically to in-document pure
 * solid-color cursors: solid actor-color fill + concentric circular avatar +
 * crisp white directional chevron, name, and concise live action.
 */
function OffscreenEdgeActorPill({
  item,
  direction,
  isPrimaryStatus,
  compact,
  buttonRef,
  style,
  anchorX,
  onJump,
}: {
  item: OffscreenActivityItem;
  direction: "above" | "below";
  isPrimaryStatus: boolean;
  compact: boolean;
  buttonRef?: (node: HTMLButtonElement | null) => void;
  style?: CSSProperties;
  anchorX?: number;
  onJump: (blockId: string, sequence?: number, actorKey?: string) => void;
}) {
  const locale = useReaderLocale();
  const mousePressHandled = useRef(false);
  const Icon = direction === "above" ? ChevronUp : ChevronDown;
  const solidBg = item.waitingOnViewer ? "#b45309" : item.color;
  const fullLabel = item.action ? `${item.name} · ${item.action}` : item.name;
  const statusClassName = cn(
    "min-w-0 font-medium text-white/95",
    compact
      ? "max-w-[7.5rem]"
      : isPrimaryStatus
        ? "max-w-[10rem] sm:max-w-[16rem]"
        : "hidden max-w-[9.5rem] sm:inline-flex",
  );

  return (
    <button
      ref={buttonRef}
      type="button"
      data-offscreen-actor={item.actorKey}
      data-actor-kind={item.actorKind}
      data-block-id={item.blockId}
      data-active={item.active ? "true" : undefined}
      data-waiting-on-viewer={item.waitingOnViewer ? "true" : undefined}
      data-offscreen-anchor-x={anchorX !== undefined ? String(Math.round(anchorX)) : undefined}
      style={style}
      onPointerDown={(event) => {
        // Live activity can reorder the rail between mouse press and release.
        // Touch keeps click semantics so a scroll gesture never triggers a jump.
        mousePressHandled.current = event.pointerType === "mouse" && event.button === 0
          && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
        if (mousePressHandled.current) onJump(item.blockId, undefined, item.actorKey);
      }}
      onClick={(event) => {
        const handledMousePress = mousePressHandled.current && event.detail !== 0;
        mousePressHandled.current = false;
        if (!handledMousePress) onJump(item.blockId, undefined, item.actorKey);
      }}
      aria-label={`${fullLabel} (${direction === "above" ? "above viewport" : "below viewport"}, click to jump)`}
      title={locale === "zh" ? `${fullLabel}（点击跳转）` : `${fullLabel} (click to jump)`}
      className="group/edge-pill inline-flex max-w-full shrink-0 cursor-pointer items-center py-0.5 text-left focus-visible:outline-none"
    >
      <span
        style={{ backgroundColor: solidBg, color: "#ffffff", "--offscreen-color": solidBg } as CSSProperties}
        className={cn(
          "app-offscreen-edge-pill relative inline-flex h-[24px] max-w-full items-center gap-1.5 overflow-hidden rounded-full pl-[2px] pr-2.5 text-[12px] font-semibold leading-none text-white transition-[filter] hover:brightness-95 motion-reduce:animate-none",
          direction === "above"
            ? "animate-[app-offscreen-pill-enter-above_240ms_cubic-bezier(0.22,1,0.36,1)_both]"
            : "animate-[app-offscreen-pill-enter-below_240ms_cubic-bezier(0.22,1,0.36,1)_both]",
          "group-focus-visible/edge-pill:outline-2 group-focus-visible/edge-pill:outline-offset-1 group-focus-visible/edge-pill:outline-primary",
        )}
      >
        <Face
          of={item.face}
          size="xs"
          shape="circle"
          showKindBadge={false}
          glass={false}
          className="size-5! shrink-0 rounded-full bg-white ring-1 ring-white/85 [&_.identity-avatar-face]:!size-5"
        />
        <Icon className="size-3 shrink-0 text-white" aria-hidden="true" />
        <span className={cn("shrink-0 truncate", compact ? "max-w-[6.5rem]" : "max-w-[8rem]")}>
          {item.name}
        </span>
        {item.liveInstanceId ? (
          <LiveAgentCursorStatus
            instanceId={item.liveInstanceId}
            fallback={item.action || undefined}
            preferFallback={item.preferActionFallback}
            announceStatus={false}
            className={statusClassName}
          />
        ) : item.action ? (
          <span className={cn("truncate", statusClassName)}>
            · {item.action}
          </span>
        ) : null}
      </span>
    </button>
  );
}

const OFFSCREEN_EDGE_GAP_PX = 6;

interface EdgeMeasurements {
  readonly trackWidth: number;
  readonly itemWidths: Readonly<Record<string, number>>;
  readonly overflowWidth: number;
}

const EMPTY_EDGE_MEASUREMENTS: EdgeMeasurements = {
  trackWidth: 0,
  itemWidths: {},
  overflowWidth: 0,
};

function edgeMeasurementsEqual(a: EdgeMeasurements, b: EdgeMeasurements): boolean {
  if (Math.abs(a.trackWidth - b.trackWidth) > 1) return false;
  if (Math.abs(a.overflowWidth - b.overflowWidth) > 1) return false;
  const aKeys = Object.keys(a.itemWidths);
  const bKeys = Object.keys(b.itemWidths);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => {
    const bw = b.itemWidths[key];
    return bw !== undefined && Math.abs((a.itemWidths[key] ?? 0) - bw) <= 1;
  });
}

/**
 * Unified off-viewport solid-color cursor edge rail placed at the top or bottom
 * of the viewport whenever AI Agents or Humans are working/located outside the
 * visible region. Each off-viewport cursor holds the same horizontal position it
 * has while on screen; clicking jumps straight to that collaborator's block.
 */
export const WorkingCursorEdgeCounter = memo(function WorkingCursorEdgeCounter({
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
  onJump: (blockId: string, sequence?: number, actorKey?: string) => void;
  className?: string;
  /** `"track"` spans the viewport edge aligned to each cursor's in-document X; `"compact"` fits narrow margins. */
  layout?: "track" | "compact";
}) {
  const locale = useReaderLocale();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemNodesRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const overflowRef = useRef<HTMLButtonElement | null>(null);
  const [measurements, setMeasurements] = useState<EdgeMeasurements>(EMPTY_EDGE_MEASUREMENTS);

  const hasItems = Boolean(items && items.length > 0);
  const visibleItems = hasItems ? items!.slice(0, MAX_VISIBLE_EDGE_ACTORS) : [];
  const overflowItems = hasItems ? items!.slice(MAX_VISIBLE_EDGE_ACTORS) : [];
  const visibleKeysSignature = visibleItems.map((item) => item.actorKey).join("|");
  const distinctBlockCount = hasItems
    ? new Set(items!.map((item) => item.blockId)).size
    : blockIds.length;

  useLayoutEffect(() => {
    if (!hasItems || layout !== "track") {
      setMeasurements((prev) => (prev === EMPTY_EDGE_MEASUREMENTS ? prev : EMPTY_EDGE_MEASUREMENTS));
      return;
    }
    const track = trackRef.current;
    if (!track) return;
    const measure = () => {
      const itemWidths: Record<string, number> = {};
      for (const [key, node] of itemNodesRef.current) {
        if (node.isConnected) itemWidths[key] = node.offsetWidth;
      }
      const next: EdgeMeasurements = {
        trackWidth: track.clientWidth,
        itemWidths,
        overflowWidth: overflowRef.current?.isConnected ? overflowRef.current.offsetWidth : 0,
      };
      setMeasurements((prev) => (edgeMeasurementsEqual(prev, next) ? prev : next));
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    for (const node of itemNodesRef.current.values()) {
      if (node.isConnected) observer.observe(node);
    }
    if (overflowRef.current?.isConnected) observer.observe(overflowRef.current);
    return () => observer.disconnect();
  }, [hasItems, layout, visibleKeysSignature, overflowItems.length]);

  if (!hasItems && blockIds.length === 0) return null;

  if (!hasItems) {
    const Icon = direction === "above" ? ChevronUp : ChevronDown;
    const text = locale === "zh"
      ? (direction === "above" ? `上面 ${blockIds.length} 块在变` : `下面 ${blockIds.length} 块在变`)
      : `${blockIds.length} ${blockIds.length === 1 ? "block" : "blocks"} changing ${direction === "above" ? "above" : "below"}`;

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

  const compact = layout === "compact";
  const firstStatusIndex = visibleItems.findIndex((item) => Boolean(item.liveInstanceId || item.action));
  const layoutPlan = !compact && measurements.trackWidth > 0
    ? layoutOffscreenCursorOffsets(
      visibleItems.map((item) => ({
        key: item.actorKey,
        anchorX: item.anchorX,
        width: measurements.itemWidths[item.actorKey] ?? 0,
      })),
      measurements.trackWidth,
      {
        gapPx: OFFSCREEN_EDGE_GAP_PX,
        reserveRightPx: overflowItems.length > 0 && measurements.overflowWidth > 0
          ? measurements.overflowWidth + OFFSCREEN_EDGE_GAP_PX
          : 0,
      },
    )
    : { positioned: false, offsets: new Map<string, number>() };

  const isSingleTrackItem = !compact && visibleItems.length === 1 && overflowItems.length === 0;
  const singleOffsetPx = isSingleTrackItem && layoutPlan.positioned
    ? (layoutPlan.offsets.get(visibleItems[0]!.actorKey) ?? 0)
    : 0;
  const useAbsoluteItems = !compact && !isSingleTrackItem && layoutPlan.positioned;
  const maxItemRightPx = useAbsoluteItems
    ? visibleItems.reduce((maxRight, item) => {
      const left = layoutPlan.offsets.get(item.actorKey) ?? 0;
      const width = measurements.itemWidths[item.actorKey] ?? 0;
      return Math.max(maxRight, left + width);
    }, 0)
    : 0;
  const overflowOffsetPx = useAbsoluteItems && overflowItems.length > 0
    ? Math.min(
      maxItemRightPx + OFFSCREEN_EDGE_GAP_PX,
      Math.max(0, measurements.trackWidth - measurements.overflowWidth),
    )
    : 0;

  const setItemRef = (actorKey: string) => (node: HTMLButtonElement | null) => {
    if (node) itemNodesRef.current.set(actorKey, node);
    else itemNodesRef.current.delete(actorKey);
  };

  // Position independently of the button's transform transition for presses.
  // Otherwise the first measurement makes each flag fly in from the left.
  const carriage = (
    <div
      data-testid={`working-cursor-edge-${direction}`}
      data-offscreen-count={distinctBlockCount}
      data-offscreen-actors={items!.length}
      data-offscreen-direction={direction}
      style={isSingleTrackItem ? { transform: `translate3d(${singleOffsetPx}px, 0, 0)` } : undefined}
      className={cn(
        "app-offscreen-edge-carriage relative z-10",
        compact
          ? "inline-flex max-w-full flex-col items-start gap-0.5"
          : useAbsoluteItems
            ? "h-8 w-full"
            : "inline-flex max-w-full items-center gap-1.5",
      )}
    >
      {visibleItems.map((item, idx) => {
        const itemOffsetPx = useAbsoluteItems
          ? (layoutPlan.offsets.get(item.actorKey) ?? 0)
          : isSingleTrackItem
            ? singleOffsetPx
            : undefined;
        return (
          <OffscreenEdgeActorPill
            key={item.actorKey}
            item={item}
            direction={direction}
            isPrimaryStatus={idx === firstStatusIndex}
            compact={compact}
            buttonRef={!compact ? setItemRef(item.actorKey) : undefined}
            anchorX={itemOffsetPx}
            style={useAbsoluteItems
              ? {
                position: "absolute",
                left: 0,
                top: "50%",
                translate: `${itemOffsetPx ?? 0}px -50%`,
              }
              : undefined}
            onJump={onJump}
          />
        );
      })}
      {overflowItems.length > 0 && (
        <button
          ref={!compact ? overflowRef : undefined}
          type="button"
          data-offscreen-overflow={overflowItems.length}
          style={useAbsoluteItems
            ? {
              position: "absolute",
              left: 0,
              top: "50%",
              translate: `${overflowOffsetPx}px -50%`,
            }
            : undefined}
          onClick={() => onJump(overflowItems[0]!.blockId, undefined, overflowItems[0]!.actorKey)}
          title={overflowItems.map((item) => (item.action ? `${item.name} · ${item.action}` : item.name)).join(" / ")}
          aria-label={`${overflowItems.length} more updating ${direction}`}
          className="inline-flex shrink-0 cursor-pointer items-center py-0.5 focus-visible:outline-none"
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
      className={cn("group/edge-track app-offscreen-edge-track pointer-events-none relative flex h-8 min-w-0 flex-1 items-center overflow-hidden [&_button]:pointer-events-auto", className)}
    >
      {carriage}
    </div>
  );
});

export interface BlockAttachedCursorItem {
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly color: string;
  readonly label: string;
  readonly verbText?: string;
  readonly showCaret: boolean;
  readonly face?: FaceOf;
  readonly liveInstanceId?: string;
  readonly charOffset?: number;
  readonly charEnd?: number;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}

/**
 * Deduplicates primary, extra-active, and parked cursors assigned to one block
 * in stable display order so non-prose cards, folded rows, event rows, and
 * editing blocks render every assigned collaborative cursor without dropping any.
 */
export function collectBlockAttachedCursors(
  primary: BlockAttachedCursorItem | undefined,
  extraActive: readonly BlockAttachedCursorItem[] | undefined,
  parked: readonly BlockAttachedCursorItem[] | undefined,
): readonly BlockAttachedCursorItem[] {
  const result: BlockAttachedCursorItem[] = [];
  const seen = new Set<string>();
  const add = (cursor: BlockAttachedCursorItem | undefined) => {
    if (!cursor) return;
    const key = `${cursor.actorKind}:${cursor.actorId}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push(cursor);
  };
  add(primary);
  for (const item of extraActive ?? []) add(item);
  for (const item of parked ?? []) add(item);
  return result;
}

/**
 * Shared layout contract for standalone (non-prose) cursor strips placed below
 * cards, folded rows, comment threads, or at the channel tail: reserves a 24px
 * band with the 18px caret bar centered beside the 24px pill so neither
 * overlaps the host above or the next row below.
 */
export const WORKING_CURSOR_STRIP_CLASS_NAME =
  "relative mt-1.5 h-6 [--cursor-flag-top:50%] [&>[data-working-cursor-caret]]:top-0 [&>[data-working-cursor-caret]]:h-full!";

/**
 * Renders unified pure solid-color `PageCollaborativeCursor` pills attached to a
 * non-prose block (PR/GitHub slips, cards, folded rows, event rows, or blocks
 * currently open in `LiveBlockEditor` with active Agent cursors) so scrolling to
 * any block with an active cursor always reveals the exact same in-document cursor.
 */
export const BlockAttachedCursors = memo(function BlockAttachedCursors({
  blockId,
  cursors,
  onCursorClick,
  className,
}: {
  blockId: string;
  cursors: readonly BlockAttachedCursorItem[];
  onCursorClick?: (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => void;
  className?: string;
}) {
  if (cursors.length === 0) return null;
  return (
    <div
      data-block-attached-cursors={blockId}
      data-working-cursor-strip="true"
      className={cn(WORKING_CURSOR_STRIP_CLASS_NAME, className)}
    >
      {cursors.map((cursor) => {
        const actorKey = `${cursor.actorKind}:${cursor.actorId}`;
        return (
          <PageCollaborativeCursor
            key={actorKey}
            actorKey={actorKey}
            blockId={blockId}
            color={cursor.color}
            actorKind={cursor.actorKind}
            label={cursor.label}
            statusText={cursor.verbText || undefined}
            face={cursor.face}
            liveInstanceId={cursor.showCaret ? cursor.liveInstanceId : undefined}
            live={cursor.showCaret}
            parked={!cursor.showCaret}
            className="ml-0!"
            onFlagClick={onCursorClick ? (event) => onCursorClick(cursor, event) : undefined}
          />
        );
      })}
    </div>
  );
});
