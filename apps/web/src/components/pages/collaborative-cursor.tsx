"use client";

import { cn } from "@/lib/utils";

export interface CollaborativeCursorNodeOptions {
  readonly color: string;
  readonly actorKind: "agent" | "user";
  readonly label?: string;
  /** True briefly (~1.5s) when editing starts so the name flag shows without restarting on each chunk. */
  readonly flashLabel?: boolean;
  readonly live?: boolean;
  /** True while characters are actively emerging so the caret stays steady instead of blinking. */
  readonly typing?: boolean;
  readonly statusAriaLabel?: string;
}

function caretMotionClasses(live: boolean, typing: boolean): readonly string[] {
  if (!live) return [];
  // While actively gliding across characters, hold the pen nib rock-solid; when paused between
  // bursts or waiting on a tool, breathe softly instead of harsh terminal strobe blinking.
  return typing
    ? ["animate-none!"]
    : ["animate-[app-caret-breathe_1.05s_ease-in-out_infinite]!", "motion-reduce:animate-none!"];
}

const CURSOR_FLAG_LABEL_BASE_CLASS = [
  "ProseMirror-yjs-cursor-label",
  "pointer-events-none",
  "absolute",
  "-top-[1.45em]",
  "-left-[2px]",
  "z-20",
  "whitespace-nowrap",
  "select-none",
  "rounded-t-[4px]",
  "rounded-br-[4px]",
  "rounded-bl-none",
  "px-[5px]",
  "text-[11px]",
  "font-semibold",
  "leading-[1.4]",
  "not-italic",
  "text-white",
  "transition-opacity",
  "duration-200",
  "group-hover/caret:!opacity-100",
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
 * Inline collaborative caret matching `attention-en.mp4` and Pages' `.ProseMirror-yjs-cursor`:
 * thin 2px vertical stroke with a 6×6px square flag cap at the top, blinking via
 * `@keyframes page-agent-caret` while actively writing, and a Google-Docs-style name flag
 * that flashes for ~1.5s when writing starts and reappears on hover.
 */
export function PageCollaborativeCursor({
  color,
  actorKind = "agent",
  label,
  flashLabel = false,
  live = true,
  typing = false,
  statusAriaLabel,
  className,
}: CollaborativeCursorNodeOptions & { className?: string }) {
  return (
    <span
      role={statusAriaLabel ? "status" : undefined}
      aria-label={statusAriaLabel}
      data-working-cursor-caret="true"
      data-inline-caret-flag="true"
      data-working-cursor-actor-kind={actorKind}
      data-working-cursor-typing={typing ? "true" : undefined}
      className={cn("group/caret relative mx-[1px] inline-block h-[1.1em] w-[2px] select-none align-text-bottom", className)}
    >
      <span
        aria-hidden="true"
        className={cn("ProseMirror-yjs-cursor inline-block h-full align-top", ...caretMotionClasses(live, typing))}
        data-agent={actorKind === "agent" ? "" : undefined}
        data-live={live ? "" : undefined}
        data-typing={typing ? "" : undefined}
        style={{ borderColor: color, color }}
      >
        {"\u2060"}
      </span>
      {label && (
        <span
          data-working-cursor-actor-kind={actorKind}
          className={cn(CURSOR_FLAG_LABEL_BASE_CLASS, flashLabel ? "opacity-100" : "opacity-0")}
          style={{ backgroundColor: color }}
        >
          {label}
        </span>
      )}
    </span>
  );
}

/** HAST representation of `PageCollaborativeCursor` for insertion after the last rendered character. */
export function pageCollaborativeCursorHastNode({
  color,
  actorKind,
  label,
  flashLabel = false,
  live = true,
  typing = false,
  statusAriaLabel,
}: CollaborativeCursorNodeOptions) {
  const children: Array<{
    type: string;
    tagName?: string;
    value?: string;
    properties?: Record<string, unknown>;
    children?: Array<{ type: string; value: string }>;
  }> = [
    {
      type: "element",
      tagName: "span",
      properties: {
        "aria-hidden": "true",
        className: ["ProseMirror-yjs-cursor", "inline-block", "h-full", "align-top", ...caretMotionClasses(live, typing)],
        ...(actorKind === "agent" ? { "data-agent": "" } : {}),
        ...(live ? { "data-live": "" } : {}),
        ...(typing ? { "data-typing": "" } : {}),
        style: `border-color:${color};color:${color}`,
      },
      children: [{ type: "text", value: "\u2060" }],
    },
  ];
  if (label) {
    children.push({
      type: "element",
      tagName: "span",
      properties: {
        "data-working-cursor-actor-kind": actorKind,
        className: [...CURSOR_FLAG_LABEL_BASE_CLASS, flashLabel ? "opacity-100" : "opacity-0"],
        style: `background-color:${color}`,
      },
      children: [{ type: "text", value: label }],
    });
  }
  return {
    type: "element",
    tagName: "span",
    properties: {
      ...(statusAriaLabel ? { role: "status", "aria-label": statusAriaLabel } : {}),
      "data-working-cursor-caret": "true",
      "data-inline-caret-flag": "true",
      "data-working-cursor-actor-kind": actorKind,
      ...(typing ? { "data-working-cursor-typing": "true" } : {}),
      className: ["group/caret", "relative", "mx-[1px]", "inline-block", "h-[1.1em]", "w-[2px]", "select-none", "align-text-bottom"],
    },
    children,
  };
}
