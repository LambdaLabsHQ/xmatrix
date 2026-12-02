"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Check, Copy, MoreHorizontal, Pencil, Plus, Reply, RotateCcw, SmilePlus, Trash2 } from "lucide-react";

import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";

import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { QUICK_REACTION_EMOJIS } from "./workspace-shell-constants";

/** On the bar itself, one click each: the answers a reader gives most. */
const BAR_REACTIONS = ["👍", "✅", "👀"];
const PICKER_REACTIONS = QUICK_REACTION_EMOJIS.filter((emoji) => !BAR_REACTIONS.includes(emoji));

/** How far `-top-8` lifts the bar: its whole height (28px buttons + 2px
    padding each side), so its bottom edge meets the row's top edge. */
const EDGE_OVERHANG = 32;

const BUTTON_CLASS_NAME =
  "flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground";
const MENU_ITEM_CLASS_NAME =
  "flex min-h-9 w-full items-center gap-2.5 px-3 text-left text-sm";

/** A key pressed over a message acts on it, unless it is typing or a chord. */
function isRowShortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return false;
  const target = event.target;
  if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) {
    return false;
  }
  return window.getSelection()?.isCollapsed !== false;
}

/* A message's desktop actions: one card of white paper standing on the row's
   top edge, its bottom flush with the hover tone's top (a bar dipping 8px into
   the tone lined up with nothing, user 2026-11-03), the same place for a row
   with a header and one without. Above the row, not on it, so the first line
   it would cover stays readable; what it
   covers instead is the end of the line before, which is usually short. Paper,
   not glass: glass over text blurs it into a smudge (user 2026-10-24). Edit
   sits directly on the bar for one's own messages so it is immediately
   discoverable; destructive Recall waits behind "⋯" so it is never one stray
   click away. */
export const MessageHoverToolbar = memo(function MessageHoverToolbar({
  copied,
  onCopy,
  onReply,
  onWriteAtBlock,
  onRerunCommand,
  onReact,
  onEdit,
  onRecall,
  compactLayout = false,
}: {
  copied: boolean;
  onCopy: () => void;
  onReply: () => void;
  onWriteAtBlock?: () => void;
  onRerunCommand?: () => void;
  onReact: (emoji: string) => void;
  onEdit?: () => void;
  onRecall?: () => void;
  compactLayout?: boolean;
}) {
  const [open, setOpen] = useState<"reactions" | "menu" | null>(null);
  const [openUpward, setOpenUpward] = useState(false);
  // Riding the edge would put it past the top of the timeline, which clips it.
  const [inside, setInside] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const actions = useRef({ onCopy, onReply, onEdit });
  actions.current = { onCopy, onReply, onEdit };

  useEffect(() => {
    if (!open) return;
    return listenForOverlayDismissal((event) => {
      if (event.target instanceof Node && frameRef.current?.contains(event.target)) return;
      setOpen(null);
    }, () => setOpen(null));
  }, [open]);

  // R, C and E act on the message under the pointer, as their titles say.
  // Entering also settles where the bar goes, measured then, not on scroll.
  useEffect(() => {
    const row = frameRef.current?.closest<HTMLElement>(".app-message-row");
    if (!row) return;
    const keydown = (event: KeyboardEvent) => {
      if (!isRowShortcut(event)) return;
      const key = event.key.toLowerCase();
      const run = key === "r" ? actions.current.onReply
        : key === "c" ? actions.current.onCopy
        : key === "e" ? actions.current.onEdit
        : undefined;
      if (!run) return;
      event.preventDefault();
      run();
    };
    let measureFrame = 0;
    const enter = () => {
      // Defer the geometry check to a rAF that cancels on pointerleave so rows
      // scrolling past a stationary cursor do zero layout reads or re-renders.
      if (!measureFrame) {
        measureFrame = requestAnimationFrame(() => {
          measureFrame = 0;
          const timeline = row.closest(".app-message-timeline");
          if (timeline) setInside(row.getBoundingClientRect().top - EDGE_OVERHANG < timeline.getBoundingClientRect().top);
        });
      }
      document.addEventListener("keydown", keydown);
    };
    const leave = () => {
      if (measureFrame) {
        cancelAnimationFrame(measureFrame);
        measureFrame = 0;
      }
      document.removeEventListener("keydown", keydown);
    };
    row.addEventListener("pointerenter", enter);
    row.addEventListener("pointerleave", leave);
    if (row.matches(":hover")) enter();
    return () => {
      row.removeEventListener("pointerenter", enter);
      row.removeEventListener("pointerleave", leave);
      leave();
    };
  }, []);

  const react = (emoji: string) => {
    setOpen(null);
    onReact(emoji);
  };
  const toggle = (which: "reactions" | "menu") => {
    if (open === which) {
      setOpen(null);
      return;
    }
    const frame = frameRef.current;
    if (frame) {
      const frameRect = frame.getBoundingClientRect();
      const timelineRect = frame.closest(".app-message-timeline")?.getBoundingClientRect();
      const bottomLimit = timelineRect ? Math.min(timelineRect.bottom, window.innerHeight) : window.innerHeight;
      const topLimit = timelineRect ? Math.max(timelineRect.top, 0) : 0;
      const needed = which === "menu" ? 56 : 44;
      const spaceBelow = bottomLimit - frameRect.bottom;
      const spaceAbove = frameRect.top - topLimit;
      setOpenUpward(spaceBelow < needed && spaceAbove > spaceBelow);
    } else {
      setOpenUpward(false);
    }
    setOpen(which);
  };
  const hasMenu = Boolean(onRecall);
  const popoverVerticalClass = openUpward ? "bottom-full mb-1" : "top-full mt-1";

  return (
    <div
      ref={frameRef}
      className={cn(
        // Hidden means untouchable too: the bar hangs over the row above, whose
        // pointer must not wake this row's bar. Driven by hover capability
        // rather than viewport width so narrow desktop split windows keep hover
        // actions while touch tablets fall through to tap-to-open inline actions.
        "app-message-hover-toolbar pointer-events-none absolute z-10 hidden opacity-0 transition-opacity [@media(hover:hover)]:block",
        compactLayout ? "right-3" : "right-5",
        "[.app-message-row:hover>&]:pointer-events-auto [.app-message-row:hover>&]:opacity-100 has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100",
        inside ? "top-1" : "-top-8",
        open && "pointer-events-auto opacity-100",
      )}
    >
      <PaperPopover role="toolbar" aria-label="Message actions" className="flex items-center rounded-full p-0.5">
        {BAR_REACTIONS.map((emoji) => (
          <button key={emoji} type="button" title={`React ${emoji}`} aria-label={`React ${emoji}`}
            className={cn(BUTTON_CLASS_NAME, "text-[15px]")} onClick={() => react(emoji)}>
            {emoji}
          </button>
        ))}
        <button type="button" title="Add reaction" aria-label="Add reaction" aria-expanded={open === "reactions"}
          aria-pressed={open === "reactions"} className={BUTTON_CLASS_NAME} onClick={() => toggle("reactions")}>
          <SmilePlus className="size-3.5" />
        </button>
        <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-foreground/15" />
        {onWriteAtBlock && (
          <button
            type="button"
            title="Write at block"
            aria-label="Write at block"
            data-action="write-at-block"
            className={BUTTON_CLASS_NAME}
            onClick={onWriteAtBlock}
          >
            <Plus className="size-3.5" />
          </button>
        )}
        {onRerunCommand && (
          <button
            type="button"
            title="Modify and re-run command"
            aria-label="Modify and re-run command"
            data-action="rerun-command"
            className={BUTTON_CLASS_NAME}
            onClick={onRerunCommand}
          >
            <RotateCcw className="size-3.5" />
          </button>
        )}
        <button type="button" title="Reply (R)" aria-label="Reply" className={BUTTON_CLASS_NAME} onClick={onReply}>
          <Reply className="size-3.5" />
        </button>
        <button type="button" title={copied ? "Copied" : "Copy message (C)"} aria-label={copied ? "Copied" : "Copy message"}
          className={BUTTON_CLASS_NAME} onClick={onCopy}>
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </button>
        {onEdit && (
          <button type="button" title="Edit message (E)" aria-label="Edit message" className={BUTTON_CLASS_NAME}
            onClick={() => { setOpen(null); onEdit(); }}>
            <Pencil className="size-3.5" />
          </button>
        )}
        {hasMenu && (
          <button type="button" title="More actions" aria-label="More actions" aria-haspopup="menu"
            aria-expanded={open === "menu"} aria-pressed={open === "menu"} className={BUTTON_CLASS_NAME}
            onClick={() => toggle("menu")}>
            <MoreHorizontal className="size-3.5" />
          </button>
        )}
      </PaperPopover>
      {open === "reactions" && (
        <PaperPopover role="toolbar" aria-label="Quick reactions"
          className={cn("absolute right-0 flex rounded-full p-0.5", popoverVerticalClass)}>
          {PICKER_REACTIONS.map((emoji) => (
            <button key={emoji} type="button" aria-label={`React ${emoji}`}
              className={cn(BUTTON_CLASS_NAME, "text-[15px]")} onClick={() => react(emoji)}>
              {emoji}
            </button>
          ))}
        </PaperPopover>
      )}
      {open === "menu" && (
        <PaperPopover role="menu" aria-label="More message actions"
          className={cn("absolute right-0 w-44", popoverVerticalClass)}>
          {onRecall && (
            <button type="button" role="menuitem" className={cn(MENU_ITEM_CLASS_NAME, "text-destructive")}
              onClick={() => { setOpen(null); onRecall(); }}>
              <Trash2 className="size-3.5 shrink-0" />
              <span className="flex-1">Recall</span>
            </button>
          )}
        </PaperPopover>
      )}
    </div>
  );
});
