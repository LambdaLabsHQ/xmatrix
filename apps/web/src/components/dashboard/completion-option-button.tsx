"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Row primitives shared by every composer completion panel (mention, launch
 * target, slash command) so the panels cannot drift apart in keyboard role,
 * pointer handling, or selected-row styling.
 */

export function stopTouchPropagation(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

function preventMousePointerDefault(event: { pointerType: string; preventDefault: () => void }) {
  if (event.pointerType === "mouse") event.preventDefault();
}

export function CompletionOptionButton({
  optionRef,
  selected,
  disabled,
  onSelect,
  className,
  children,
}: {
  optionRef: (node: HTMLElement | null) => void;
  selected: boolean;
  /** Visible, but not a choice. Keyboard movement skips it. */
  disabled?: boolean;
  onSelect: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      ref={optionRef}
      type="button"
      role="option"
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onPointerDown={preventMousePointerDefault}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.preventDefault();
        if (disabled) return;
        onSelect();
      }}
      className={cn(
        "app-completion-option flex w-full! m-0! items-center gap-2 rounded-[var(--app-composer-option-r,0)]! border-transparent! px-2 py-1 text-left text-sm shadow-none! backdrop-blur-none! hover:rounded-none! hover:border-transparent! hover:bg-muted! hover:shadow-none! hover:backdrop-blur-none! aria-selected:rounded-none! aria-selected:border-transparent! aria-selected:bg-muted! aria-selected:shadow-none! aria-selected:backdrop-blur-none! disabled:bg-transparent! disabled:text-muted-foreground disabled:hover:bg-transparent!",
        disabled && "cursor-default opacity-45",
        className
      )}
    >
      {children}
    </button>
  );
}
