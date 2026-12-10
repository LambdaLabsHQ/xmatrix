"use client";

import { memo, useRef, type MouseEvent as ReactMouseEvent } from "react";
import type { FaceOf } from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { useAnimationVisibility } from "@/components/ui/animation-visibility";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { useNow } from "../dashboard/agent-work-intent";
import { Face } from "../dashboard/face";
import { workElapsed } from "../dashboard/live-work-mark";
import { formatInstanceLiveProgress } from "../dashboard/instance-live-state";
import { useInstanceLiveProgress } from "../dashboard/use-channel-live";
import { useCursorGlide } from "./cursor-motion";
import {
  buildUnifiedPageCursorElement,
  type PageCursorAwarenessUser,
  type PageCursorRenderOptions,
} from "./page-cursor-dom";

export interface CollaborativeCursorNodeOptions {
  /** Stable per-actor identity (`"${actorKind}:${actorId}"`) for cross-block FLIP glide tracking. */
  readonly actorKey?: string;
  /** Host block id for tracking the caret's text position. */
  readonly blockId?: string;
  /** The caret's source offset. Unspecified means the end of the block. */
  readonly textOffset?: number;
  /** True while this host block is actively streaming characters out. */
  readonly streaming?: boolean;
  readonly color: string;
  readonly actorKind: "agent" | "user";
  readonly label?: string;
  /** Concise live activity status (e.g. "正在写", "正在改", "Thinking"); omitted when parked/idle. */
  readonly statusText?: string;
  /** Collaborator avatar rendered crisply inside the left side of the solid-color cursor pill. */
  readonly face?: FaceOf;
  /** Active Agent instance id so the solid cursor flag can display live stage/tool + elapsed time directly. */
  readonly liveInstanceId?: string;
  /** Optional persisted work start ISO timestamp when live progress has not emitted yet. */
  readonly persistedWorkStartedAt?: string;
  /** True while actively working/writing/editing (caret breathes + status shown); false when parked/idle. */
  readonly live?: boolean;
  /** True when the cursor represents a resting/parked collaborator at their last block. */
  readonly parked?: boolean;
  /** True while characters are actively emerging so the caret stays steady instead of blinking. */
  readonly typing?: boolean;
  readonly statusAriaLabel?: string;
  readonly onFlagClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}

function caretMotionClasses(live: boolean, typing: boolean): readonly string[] {
  if (!live) return [];
  // While actively gliding across characters, hold the caret rock-solid; when paused between
  // bursts or waiting on a tool, breathe softly (`1 -> 0.35`, never invisible).
  return typing
    ? ["animate-none!"]
    : ["animate-[app-caret-breathe_1.05s_ease-in-out_infinite]!", "data-[animation-visible=false]:[animation-play-state:paused]!", "motion-reduce:animate-none!"];
}

const CURSOR_FLAG_BASE_CLASS = [
  "ProseMirror-yjs-cursor-label",
  "inline-flex",
  "h-[24px]",
  "min-w-0",
  "items-center",
  "ml-1.5",
  "max-w-[min(32rem,calc(100vw-3rem))]",
  "whitespace-nowrap",
  "select-none",
  "rounded-full",
  "text-[12px]",
  "font-semibold",
  "leading-none",
  "not-italic",
  "transition-opacity",
  "duration-200",
] as const;

export const LiveAgentCursorStatus = memo(function LiveAgentCursorStatus({
  instanceId,
  fallback,
  persistedStartedAt,
  preferFallback = false,
  announceStatus = true,
  streaming = false,
  className,
}: {
  instanceId: string;
  fallback?: string;
  persistedStartedAt?: string;
  /** Keep structured fallback (e.g. "在等你 · 批准发布") ahead of live tool/phase progress. */
  preferFallback?: boolean;
  /** Emit `role="status"` for standalone in-document cursors; omit inside interactive buttons. */
  announceStatus?: boolean;
  /** True while this row is actively streaming block content (`block_stream_v1`). */
  streaming?: boolean;
  className?: string;
}) {
  const progress = useInstanceLiveProgress(instanceId);
  const persistedMs = persistedStartedAt ? Date.parse(persistedStartedAt) : Number.NaN;
  const since = Number.isFinite(persistedMs) ? persistedMs : progress?.since;
  const now = useNow(1000, since !== undefined);
  const elapsed = since !== undefined ? workElapsed(now - since) : "";

  const progressText = formatInstanceLiveProgress(progress);
  const isProseFallback = Boolean(
    fallback && (
      fallback === "正在写" ||
      fallback === "正在改" ||
      fallback.startsWith("正在写 · ") ||
      fallback.startsWith("正在改 · ")
    ),
  );
  const stage = preferFallback && fallback
    ? fallback
    : progressText && !(progress?.label === "Writing" && isProseFallback)
      ? progressText
      : fallback;
  const ariaStatusLabel = (streaming || progress?.label === "Writing") && isProseFallback ? "Writing" : stage;
  if (!stage && !elapsed) return null;
  return (
    <span
      role={announceStatus && ariaStatusLabel ? "status" : undefined}
      aria-label={announceStatus && ariaStatusLabel ? ariaStatusLabel : undefined}
      data-work-elapsed={elapsed ? "true" : undefined}
      className={cn("inline-flex min-w-0 items-center gap-1 font-medium tabular-nums text-white/95", className)}
    >
      <span aria-hidden="true" className="shrink-0 text-white/55">·</span>{" "}
      {stage ? <span className="min-w-0 truncate">{stage}</span> : null}
      {stage && elapsed ? " " : null}
      {elapsed ? <span className="shrink-0 text-[11px] text-white/75">{elapsed}</span> : null}
    </span>
  );
});

/**
 * Builds the DOM caret used by Pages' `yCursorPlugin` (`page-editor-setup.ts`).
 * Shares Channel's exact pure solid-color `24px` pill + leftmost `20px`
 * concentric circular avatar (`pl-[2px]`) + `2.5px` vertical bar.
 */
export function buildPageCursorElement(
  user: PageCursorAwarenessUser,
  clientId: number,
  idle: boolean,
  options?: PageCursorRenderOptions,
): HTMLElement {
  return buildUnifiedPageCursorElement(user, clientId, idle, options);
}

/**
 * Unified pure solid-color inline collaborative cursor matching `attention-en.mp4`:
 * - Active (`live=true`): crisp 2.5px breathing vertical bar (`1 -> 0.35`, rock-solid while typing)
 *   + solid-color pill with crisp white text (`name · live stage/tool elapsed`).
 * - Parked (`parked=true`, `live=false`): calm static 2.5px vertical bar + exact same solid-color
 *   pill with white text showing only `name` (zero pale outline pills, zero inline avatars).
 * - Clicking any cursor flag opens `CursorInstancePopover` (avatar, live steps, model/machine, Trace/Stop).
 */
export function PageCollaborativeCursor({
  actorKey,
  blockId,
  textOffset,
  streaming = false,
  color,
  actorKind = "agent",
  label,
  statusText,
  face,
  liveInstanceId,
  persistedWorkStartedAt,
  live = true,
  parked = false,
  typing = false,
  statusAriaLabel,
  onFlagClick,
  className,
}: CollaborativeCursorNodeOptions & { className?: string }) {
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const paneActive = useAnimationActivity();
  const caretVisibilityRef = useAnimationVisibility(live && !typing);
  const resolvedActorKey = actorKey ?? (liveInstanceId ? `${actorKind}:${liveInstanceId}` : undefined);
  useCursorGlide(rootRef, resolvedActorKey, { blockId, textOffset, streaming: streaming || typing });
  const showFlag = Boolean(label) && (live || parked);
  const flagPaddingClass = face ? "gap-1.5 pl-[2px] pr-2.5" : "gap-1 px-2.5";
  const flagContent = (
    <>
      {face && (
        <Face
          of={face}
          size="xs"
          shape="circle"
          showKindBadge={false}
          glass={false}
          className="size-5! shrink-0 rounded-full bg-white ring-1 ring-white/85 [&_.identity-avatar-face]:!size-5"
        />
      )}
      <span className="max-w-[10rem] shrink-0 truncate">{label}</span>
      {live && liveInstanceId ? (
        <LiveAgentCursorStatus
          instanceId={liveInstanceId}
          fallback={statusText}
          persistedStartedAt={persistedWorkStartedAt}
          streaming={streaming}
        />
      ) : (live || parked) && statusText ? (
        <span className="inline-flex min-w-0 items-center gap-1 font-medium text-white/95">
          <span aria-hidden="true" className="shrink-0 text-white/55">·</span>{" "}
          <span className="min-w-0 truncate">{statusText}</span>
        </span>
      ) : null}
    </>
  );
  const flagStyle = { backgroundColor: color, color: "#ffffff" };
  return (
    <span
      ref={rootRef}
      role={statusAriaLabel && !liveInstanceId ? "status" : undefined}
      aria-label={statusAriaLabel && !liveInstanceId ? statusAriaLabel : undefined}
      data-working-cursor-caret="true"
      data-inline-caret-flag="true"
      data-cursor-actor-key={resolvedActorKey}
      data-cursor-state={live ? "active" : parked ? "idle" : "settling"}
      data-working-cursor-actor-kind={actorKind}
      data-working-cursor-typing={typing ? "true" : undefined}
      className={cn(
        "group/caret relative ml-[3px] inline-flex min-w-[2.5px] items-center align-middle -translate-y-[0.06em] select-none",
        className,
      )}
    >
      <span
        ref={caretVisibilityRef}
        aria-hidden="true"
        className={cn(
          "ProseMirror-yjs-cursor mx-0! inline-block w-[2.5px] shrink-0 rounded-full",
          showFlag ? "h-[18px] before:hidden" : "h-[1.25em]",
          !live && "opacity-85",
          ...caretMotionClasses(live && paneActive, typing),
        )}
        data-agent={actorKind === "agent" ? "" : undefined}
        data-live={live ? "" : undefined}
        data-typing={typing ? "" : undefined}
        style={{ borderColor: color, borderLeftWidth: "2.5px", color }}
      >
        {"\u2060"}
      </span>
      {showFlag && (
        onFlagClick ? (
          <button
            type="button"
            data-working-cursor-flag="true"
            data-working-cursor-actor-kind={actorKind}
            aria-label={statusText ? `${label} ${statusText}` : label}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onFlagClick(event);
            }}
            className={cn(
              CURSOR_FLAG_BASE_CLASS,
              flagPaddingClass,
              "cursor-pointer hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            )}
            style={flagStyle}
          >
            {flagContent}
          </button>
        ) : (
          <span
            data-working-cursor-flag="true"
            data-working-cursor-actor-kind={actorKind}
            className={cn(CURSOR_FLAG_BASE_CLASS, flagPaddingClass)}
            style={flagStyle}
          >
            {flagContent}
          </span>
        )
      )}
    </span>
  );
}
