"use client";

import { memo, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, ChevronRight, Copy, History, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";

import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";

import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { QUICK_REACTION_EMOJIS } from "./workspace-shell-constants";

export type BlockContextMenuPoint = { x: number; y: number };

const ITEM_CLASS_NAME =
  "flex min-h-8 w-full items-center gap-2.5 px-3 text-left text-[13px] text-foreground hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05] focus-visible:outline-none [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";
const MENU_WIDTH = 272;
const EDGE = 8;

/** A block's provenance and actions, opened by a right-click (or the context-menu key) on the block.
    In a channel that is a document nothing about a block appears on hover, and a tap does not open a
    bar of actions under the block (user 2026-12-02: 不要有这个 hover 的东西，因为它会非常影响排版;
    user 2026-12-03: the tapped Write here / Reply / React / Copy / Edit / Recall bar goes too).
    The menu floats at the pointer, so opening it moves no text. */
export const BlockContextMenu = memo(function BlockContextMenu({
  point,
  provenance,
  copied,
  onClose,
  onCopy,
  onWriteAtBlock,
  onRerunCommand,
  onReact,
  onEdit,
  blockFolded,
  onToggleFold,
  onDismiss,
  onRecall,
  proofLabel,
  proofOpen,
  onToggleProof,
}: {
  point: BlockContextMenuPoint;
  provenance: ReactNode;
  copied: boolean;
  onClose: (reason?: "escape") => void;
  onCopy: () => void;
  onWriteAtBlock?: () => void;
  onRerunCommand?: () => void;
  onReact: (emoji: string) => void;
  onEdit?: () => void;
  blockFolded?: boolean;
  onToggleFold?: () => void;
  onDismiss?: () => void;
  onRecall?: () => void;
  proofLabel?: string;
  proofOpen?: boolean;
  onToggleProof?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const [recallArmed, setRecallArmed] = useState(false);

  useLayoutEffect(() => {
    const height = ref.current?.offsetHeight ?? 0;
    const left = Math.max(EDGE, Math.min(point.x, window.innerWidth - MENU_WIDTH - EDGE));
    const below = point.y + height + EDGE <= window.innerHeight;
    setPosition({ left, top: below ? point.y : Math.max(EDGE, point.y - height) });
  }, [point.x, point.y]);

  // A visibility:hidden item cannot take focus. Let the menu receive focus
  // once positioned so the previous editor can settle before a menu action.
  useLayoutEffect(() => {
    if (position) ref.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus({ preventScroll: true });
  }, [position]);

  useLayoutEffect(() => {
    const stop = listenForOverlayDismissal((event) => {
      if (event.target instanceof Element && event.target.closest("[data-machine-load-tip]")) return;
      if (event.target instanceof Node && ref.current?.contains(event.target)) return;
      onClose();
    }, () => onClose("escape"));
    const scrolled = (event: Event) => {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return;
      onClose();
    };
    const closeOnWindow = () => onClose();
    window.addEventListener("scroll", scrolled, { capture: true, passive: true });
    window.addEventListener("resize", closeOnWindow);
    window.addEventListener("blur", closeOnWindow);
    return () => {
      stop();
      window.removeEventListener("scroll", scrolled, { capture: true });
      window.removeEventListener("resize", closeOnWindow);
      window.removeEventListener("blur", closeOnWindow);
    };
  }, [onClose]);

  const run = (action: () => void) => () => { onClose(); action(); };
  const moveFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? [])];
    if (!items.length) return;
    event.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "ArrowDown" ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={ref} className="app-block-context-menu fixed z-[var(--z-popover,60)]" data-testid="block-context-menu"
      style={{ left: position?.left ?? point.x, top: position?.top ?? point.y, width: MENU_WIDTH, visibility: position ? "visible" : "hidden" }}
      onContextMenu={(event) => event.preventDefault()} onKeyDown={moveFocus}>
      <PaperPopover role="menu" aria-label="Block actions" className="overflow-hidden py-1">
        <div data-testid="block-provenance" className="app-block-provenance min-w-0 border-b border-border/70 px-3 pt-1.5 pb-2 text-[11.5px] leading-5 text-muted-foreground [&_.app-message-meta]:!h-auto [&_.app-message-meta]:!flex-wrap [&_.app-message-meta]:!overflow-visible [&_.app-message-meta]:!rounded-none [&_.app-message-meta]:!bg-transparent [&_.app-message-meta]:!px-0 [&_.app-message-meta]:!shadow-none [&_.app-message-meta]:!ring-0 [&_.app-message-meta]:!backdrop-blur-none">
          {provenance}
        </div>
        <div role="group" aria-label="Quick reactions" className="flex items-center justify-between border-b border-border/70 px-2 py-1">
          {QUICK_REACTION_EMOJIS.map((emoji) => (
            <button key={emoji} type="button" aria-label={`React ${emoji}`} onClick={run(() => onReact(emoji))}
              className="flex size-7 items-center justify-center rounded-full text-[15px] hover:bg-foreground/[0.06]">
              {emoji}
            </button>
          ))}
        </div>
        {onWriteAtBlock && (
          <button type="button" role="menuitem" data-action="write-at-block" className={ITEM_CLASS_NAME} onClick={run(onWriteAtBlock)}>
            <Plus /> Write here
          </button>
        )}
        {onRerunCommand && (
          <button type="button" role="menuitem" data-action="rerun-command" className={ITEM_CLASS_NAME} onClick={run(onRerunCommand)}>
            <RotateCcw /> Modify and re-run
          </button>
        )}
        {onToggleProof && proofLabel && (
          <button type="button" role="menuitem" data-action="toggle-proof" className={ITEM_CLASS_NAME} onClick={run(onToggleProof)}>
            <History />
            <span className="truncate">{proofOpen ? "Hide derivation" : `Derivation (${proofLabel})`}</span>
          </button>
        )}
        <button type="button" role="menuitem" className={ITEM_CLASS_NAME} onClick={run(onCopy)}>
          {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
        </button>
        {onEdit && (
          <button type="button" role="menuitem" className={ITEM_CLASS_NAME} onClick={run(onEdit)}>
            <Pencil /> Edit
          </button>
        )}
        {onToggleFold && (
          <button type="button" role="menuitem" data-action="toggle-block-fold" className={ITEM_CLASS_NAME} onClick={run(onToggleFold)}>
            {blockFolded ? <ChevronDown /> : <ChevronRight />} {blockFolded ? "Unfold by default" : "Collapse block"}
          </button>
        )}
        {onDismiss && (
          <button type="button" role="menuitem" data-action="dismiss-problem"
            className={cn(ITEM_CLASS_NAME, "text-destructive [&_svg]:text-destructive")}
            onClick={run(onDismiss)}>
            <X /> Dismiss
          </button>
        )}
        {onRecall && (
          <button type="button" role="menuitem" data-armed={recallArmed || undefined}
            className={cn(ITEM_CLASS_NAME, "text-destructive [&_svg]:text-destructive", recallArmed && "bg-destructive/10")}
            onClick={() => { if (!recallArmed) { setRecallArmed(true); return; } onClose(); onRecall(); }}>
            <Trash2 /> {recallArmed ? "Confirm delete" : "Delete"}
          </button>
        )}
      </PaperPopover>
    </div>,
    document.body,
  );
});
