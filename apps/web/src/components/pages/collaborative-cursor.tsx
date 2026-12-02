"use client";

import type { MouseEvent as ReactMouseEvent } from "react";
import type { FaceOf } from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { Face } from "../dashboard/face";

export interface CollaborativeCursorNodeOptions {
  readonly color: string;
  readonly actorKind: "agent" | "user";
  readonly label?: string;
  /** Concise live activity status (e.g. "正在写", "正在改", "思考中"); omitted when parked/idle. */
  readonly statusText?: string;
  /** Collaborator avatar rendered inside the inline flag pill. */
  readonly face?: FaceOf;
  /** True while actively working/writing/editing (caret breathes + vivid solid pill); false when parked/idle. */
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
    : ["animate-[app-caret-breathe_1.05s_ease-in-out_infinite]!", "motion-reduce:animate-none!"];
}

const CURSOR_FLAG_BASE_CLASS = [
  "ProseMirror-yjs-cursor-label",
  "inline-flex",
  "items-center",
  "gap-1.5",
  "align-middle",
  "ml-1",
  "max-w-[16rem]",
  "whitespace-nowrap",
  "select-none",
  "rounded-full",
  "py-[1.5px]",
  "text-[11px]",
  "font-semibold",
  "leading-[15px]",
  "not-italic",
  "transition-opacity",
  "duration-200",
] as const;

/**
 * Builds the DOM caret used by Pages' `yCursorPlugin` (`page-editor-setup.ts`).
 * Sharing one builder guarantees Pages and Channels draw the exact same caret:
 * a 2px vertical bar with a 6×6px top square flag in the actor's ink.
 */
export function buildPageCursorElement(
  user: { name?: string; color?: string; kind?: string },
  clientId: number,
  idle: boolean,
): HTMLElement {
  const cursor = document.createElement("span");
  cursor.className = `ProseMirror-yjs-cursor is-active${idle ? " is-idle" : ""}`;
  cursor.dataset.client = String(clientId);
  cursor.style.borderColor = user.color ?? "#888";
  cursor.style.color = user.color ?? "#888";
  const label = document.createElement("div");
  label.style.backgroundColor = user.color ?? "#888";
  label.textContent = user.name ?? "Someone";
  if (user.kind === "agent") cursor.dataset.agent = "";
  cursor.append("\u2060", label, "\u2060");
  return cursor;
}

/**
 * Inline collaborative caret + persistent collaborator flag matching `attention-en.mp4`
 * and Google Docs:
 * - Active (`live=true`): vivid 2px breathing vertical bar (`1 -> 0.35`, never invisible)
 *   plus always-visible colored pill carrying `<Face>` avatar + resolved name + live action.
 * - Parked (`parked=true`, `live=false`): calm static bar plus clickable `<Face>` + name
 *   badge resting at the end of the Agent's latest block until it moves to another block.
 * - Clicking the flag opens the instance details popover (model, machine, effort, Trace/Stop/Handoff).
 */
export function PageCollaborativeCursor({
  color,
  actorKind = "agent",
  label,
  statusText,
  face,
  live = true,
  parked = false,
  typing = false,
  statusAriaLabel,
  onFlagClick,
  className,
}: CollaborativeCursorNodeOptions & { className?: string }) {
  const showFlag = Boolean(label) && (live || parked);
  const flagPaddingClass = face ? "pl-[3px] pr-2" : "px-2";
  const flagContent = (
    <>
      {face && (
        <Face
          of={face}
          size="xs"
          shape="circle"
          glass={false}
          showKindBadge={false}
          className={cn(
            "size-[15px]! shrink-0 rounded-full [&_.identity-avatar-face]:size-[15px]! [&_.identity-avatar-face]:text-[8px]!",
            live
              ? "[&_.identity-avatar-face]:bg-white/95! ring-1 ring-white/55"
              : "ring-1 ring-current/25",
          )}
        />
      )}
      <span className="truncate">{label}</span>
      {live && statusText && (
        <span className="truncate opacity-90">
          · {statusText}
        </span>
      )}
    </>
  );
  const flagStyle = live
    ? { backgroundColor: color, color: "#ffffff" }
    : {
        backgroundColor: `color-mix(in oklab, ${color} 12%, var(--background, #ffffff))`,
        color,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 32%, transparent)`,
      };
  return (
    <span
      role={statusAriaLabel ? "status" : undefined}
      aria-label={statusAriaLabel}
      data-working-cursor-caret="true"
      data-inline-caret-flag="true"
      data-cursor-state={live ? "active" : parked ? "idle" : "settling"}
      data-working-cursor-actor-kind={actorKind}
      data-working-cursor-typing={typing ? "true" : undefined}
      className={cn("group/caret relative ml-[2px] inline-flex min-w-[2px] items-center align-baseline select-none", className)}
    >
      <span
        aria-hidden="true"
        className={cn(
          "ProseMirror-yjs-cursor inline-block h-[1.15em] w-[2px] shrink-0 align-text-bottom",
          showFlag && "before:hidden",
          !live && "opacity-75",
          ...caretMotionClasses(live, typing),
        )}
        data-agent={actorKind === "agent" ? "" : undefined}
        data-live={live ? "" : undefined}
        data-typing={typing ? "" : undefined}
        style={{ borderColor: color, color }}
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
