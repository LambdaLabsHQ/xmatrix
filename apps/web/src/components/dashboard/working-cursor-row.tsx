"use client";

import type { ReactNode } from "react";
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

/**
 * Clickable off-viewport edge counter (`↑ 上面 N 块在变` / `↓ 下面 N 块在变`) placed at
 * the top or bottom of the right margin so readers never get auto-scrolled away, yet can
 * jump straight to out-of-view activity with one click.
 */
export function WorkingCursorEdgeCounter({
  direction,
  blockIds,
  onJump,
  className,
}: {
  direction: "above" | "below";
  blockIds: readonly string[];
  onJump: (blockId: string) => void;
  className?: string;
}) {
  if (blockIds.length === 0) return null;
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
