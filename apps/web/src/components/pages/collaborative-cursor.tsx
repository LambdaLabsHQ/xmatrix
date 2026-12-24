"use client";

import { memo, useLayoutEffect, useRef, type MouseEvent as ReactMouseEvent } from "react";
import type { FaceOf } from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { useAnimationVisibility } from "@/components/ui/animation-visibility";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { useNow } from "../dashboard/agent-work-intent";
import { Face } from "../dashboard/face";
import { workElapsed } from "../dashboard/live-work-mark";
import { formatInstanceLiveProgress, resolveLivePhaseSince } from "../dashboard/instance-live-state";
import { useInstanceLiveProgress } from "../dashboard/use-channel-live";
import { useWorkingCursorForAgent } from "../dashboard/use-working-cursor";
import { useCursorGlide } from "./cursor-motion";
import {
  buildUnifiedPageCursorElement,
  CURSOR_FLAG_CLASS,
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
  // bursts or waiting on a tool, breathe softly (`1 -> 0.28`, never invisible).
  return typing
    ? ["animate-none!"]
    : ["animate-app-caret-breathe!", "data-[animation-visible=false]:[animation-play-state:paused]!", "motion-reduce:animate-none!"];
}

const CURSOR_FLAG_BASE_CLASS = [
  CURSOR_FLAG_CLASS,
  "inline-flex",
  "h-[24px]",
  "min-w-0",
  "items-center",
  "whitespace-nowrap",
  "select-none",
  "rounded-full",
  "text-[11.5px]",
  "font-semibold",
  "tracking-[0.005em]",
  "leading-none",
  "not-italic",
  "[box-shadow:0_1px_2.5px_oklch(0_0_0/0.14)]",
] as const;

export const LiveAgentCursorStatus = memo(function LiveAgentCursorStatus({
  instanceId,
  fallback,
  preferFallback = false,
  announceStatus = true,
  streaming = false,
  className,
}: {
  instanceId: string;
  fallback?: string;
  /** Keep structured fallback (e.g. "在等你 · 批准发布") ahead of live tool/phase progress. */
  preferFallback?: boolean;
  /** Emit `role="status"` for standalone in-document cursors; omit inside interactive buttons. */
  announceStatus?: boolean;
  /** True while this row is actively streaming block content (`block_stream_v1`). */
  streaming?: boolean;
  className?: string;
}) {
  const progress = useInstanceLiveProgress(instanceId);
  const workingCursor = useWorkingCursorForAgent(instanceId);
  const since = resolveLivePhaseSince(progress, workingCursor);
  const now = useNow(1000, since !== undefined);
  const elapsed = since !== undefined ? workElapsed(now - since) : "";

  const progressText = formatInstanceLiveProgress(progress);
  const isProseFallback = Boolean(
    fallback && (
      fallback === "正在写" ||
      fallback === "正在改" ||
      fallback === "Writing" ||
      fallback === "Editing" ||
      fallback.startsWith("正在写 · ") ||
      fallback.startsWith("正在改 · ") ||
      fallback.startsWith("Writing · ") ||
      fallback.startsWith("Editing · ")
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
 * Unified floating collaborative cursor matching `attention-en.mp4`:
 * - Active (`live=true`): crisp 2.5px breathing vertical bar (`1 -> 0.35`, rock-solid while typing)
 *   + solid-color pill with crisp white text (`name · live stage/tool elapsed`).
 * - Parked (`parked=true`, `live=false`): calm static 2.5px vertical bar + exact same solid-color
 *   pill with white text showing only `name` (zero pale outline pills, zero inline avatars).
 * - Clicking any cursor flag opens `CursorInstancePopover` (avatar, live steps, model/machine, Trace/Stop).
 */
export const PageCollaborativeCursor = memo(function PageCollaborativeCursor({
  actorKey,
  blockId,
  textOffset,
  streaming = false,
  color,
  actorKind,
  label,
  statusText,
  face,
  liveInstanceId,
  live = true,
  parked = false,
  typing = false,
  statusAriaLabel,
  onFlagClick,
  className,
  portalHost,
}: CollaborativeCursorNodeOptions & { className?: string; portalHost?: HTMLSpanElement }) {
  const rootRef = useRef<HTMLSpanElement | null>(portalHost ?? null);
  if (portalHost) rootRef.current = portalHost;
  const paneActive = useAnimationActivity();
  const caretVisibilityRef = useAnimationVisibility(live && !typing);
  const resolvedActorKey = actorKey ?? (liveInstanceId ? `${actorKind}:${liveInstanceId}` : undefined);
  const rootClassName = cn(
    "group/caret inline-flex w-[2.5px] items-center select-none",
    className,
  );
  const cursorState = live ? "active" : parked ? "idle" : "settling";
  const resolvedRole = statusAriaLabel && !liveInstanceId ? "status" : undefined;
  const resolvedAriaLabel = statusAriaLabel && !liveInstanceId ? statusAriaLabel : undefined;
  useLayoutEffect(() => {
    if (!portalHost) return;
    // The registry installs the editing boundary and marker attributes on
    // the detached widget. Reapplying unchanged attributes or className to a
    // live widget can invalidate style without changing the rendered DOM.
    if (portalHost.className !== rootClassName) portalHost.className = rootClassName;
    if (portalHost.dataset.cursorState !== cursorState) portalHost.dataset.cursorState = cursorState;
    if (portalHost.dataset.workingCursorActorKind !== actorKind) portalHost.dataset.workingCursorActorKind = actorKind;
    if (resolvedActorKey) {
      if (portalHost.dataset.cursorActorKey !== resolvedActorKey) portalHost.dataset.cursorActorKey = resolvedActorKey;
    } else if (portalHost.dataset.cursorActorKey !== undefined) {
      delete portalHost.dataset.cursorActorKey;
    }
    if (typing) {
      if (portalHost.dataset.workingCursorTyping !== "true") portalHost.dataset.workingCursorTyping = "true";
    } else if (portalHost.dataset.workingCursorTyping !== undefined) {
      delete portalHost.dataset.workingCursorTyping;
    }
    if (resolvedRole) {
      if (portalHost.getAttribute("role") !== resolvedRole) portalHost.setAttribute("role", resolvedRole);
    } else if (portalHost.hasAttribute("role")) {
      portalHost.removeAttribute("role");
    }
    if (resolvedAriaLabel) {
      if (portalHost.getAttribute("aria-label") !== resolvedAriaLabel) portalHost.setAttribute("aria-label", resolvedAriaLabel);
    } else if (portalHost.hasAttribute("aria-label")) {
      portalHost.removeAttribute("aria-label");
    }
  }, [actorKind, cursorState, portalHost, resolvedActorKey, resolvedAriaLabel, resolvedRole, rootClassName, typing]);
  useCursorGlide(rootRef, resolvedActorKey, { blockId, textOffset, streaming: streaming || typing });
  const showFlag = Boolean(label) && (live || parked);
  const hasStatus = Boolean((live && liveInstanceId) || ((live || parked) && statusText));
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
      <span
        className={cn(
          "truncate",
          hasStatus
            ? "max-w-[min(10rem,max(0px,calc((var(--cursor-flag-limit,100vw)-48px)*0.45)))] shrink-0"
            : "max-w-[10rem] min-w-0",
        )}
      >
        {label}
      </span>
      {live && liveInstanceId ? (
        <LiveAgentCursorStatus
          instanceId={liveInstanceId}
          fallback={statusText}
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
  const inner = (
    <>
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
              "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
    </>
  );
  if (portalHost) return inner;
  return (
    <span
      ref={rootRef}
      role={resolvedRole}
      aria-label={resolvedAriaLabel}
      data-working-cursor-caret="true"
      data-inline-caret-flag="true"
      data-cursor-actor-key={resolvedActorKey}
      data-cursor-state={cursorState}
      data-working-cursor-actor-kind={actorKind}
      data-working-cursor-typing={typing ? "true" : undefined}
      className={rootClassName}
    >
      {inner}
    </span>
  );
});
