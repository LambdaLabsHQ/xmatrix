"use client";

import { createPortal } from "react-dom";
import { Link2 } from "lucide-react";
import { selectionBarVerticalPlacement } from "@xmatrix/core-mbt";
import { PaperPopover } from "@/components/ui/material-surfaces";
import {
  SelectionToolbarPopover,
  type SelectionToolbarAction,
  type SelectionToolbarFormatting,
} from "@/components/ui/selection-toolbar-popover";

export interface DocumentSelectionAnchor {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
  readonly viewportTop: number;
}

export function isCoarsePointerViewport(): boolean {
  return (
    typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && (window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(hover: none)").matches)
  );
}

/**
 * Shared inline link editor popover (`PaperPopover`) used by both Memory
 * (`PageEditor`) and Flow (`LiveBlockEditor`).
 */
export function DocumentLinkPopover({
  value,
  hasExistingLink,
  anchor,
  onChange,
  onApply,
  onRemove,
  onCancel,
}: {
  readonly value: string;
  readonly hasExistingLink: boolean;
  readonly anchor: { readonly left: number; readonly top: number } | null;
  readonly onChange: (next: string) => void;
  readonly onApply: () => void;
  readonly onRemove: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <div
      className={anchor ? "absolute z-30" : "mb-2"}
      style={
        anchor
          ? { left: Math.max(0, anchor.left - 8), top: anchor.top - 6, transform: "translateY(-100%)" }
          : undefined
      }
    >
      <PaperPopover
        as="form"
        className="flex items-center gap-2 p-2"
        onSubmit={(event) => {
          event.preventDefault();
          onApply();
        }}
      >
        <Link2 className="size-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Paste a link"
          aria-label="Link address"
          className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onCancel();
            }
          }}
        />
        <button type="submit" className="text-sm font-semibold">Apply</button>
        {hasExistingLink && (
          <button
            type="button"
            className="text-sm text-muted-foreground"
            onClick={onRemove}
          >
            Remove
          </button>
        )}
      </PaperPopover>
    </div>
  );
}

/**
 * Unified floating selection toolbar (desktop popover + coarse-pointer mobile
 * bottom dock) shared by both Memory (`PageEditor`) and Flow (`LiveBlockEditor`).
 */
export function DocumentSelectionToolbar({
  anchor,
  testId,
  formatting,
  primaryAction,
  secondaryAction,
  mobileQuote,
  enableMobileDock = true,
}: {
  readonly anchor: DocumentSelectionAnchor;
  readonly testId: string;
  readonly formatting: SelectionToolbarFormatting | null;
  readonly primaryAction: SelectionToolbarAction | null;
  readonly secondaryAction?: SelectionToolbarAction | null;
  readonly mobileQuote?: string;
  readonly enableMobileDock?: boolean;
}) {
  if (
    enableMobileDock
    && isCoarsePointerViewport()
    && (primaryAction || secondaryAction)
    && typeof document !== "undefined"
  ) {
    const vv = window.visualViewport;
    const bottomInset = vv ? Math.max(0, Math.round(window.innerHeight - (vv.offsetTop + vv.height))) : 0;
    return createPortal(
      <div
        data-popover-mode="mobile-dock"
        style={{
          position: "fixed",
          left: "50%",
          bottom: `calc(env(safe-area-inset-bottom, 0px) + ${bottomInset + 16}px)`,
          transform: "translateX(-50%)",
        }}
        className="xmatrix-app z-50 bg-transparent! p-0!"
      >
        <SelectionToolbarPopover
          testId={testId}
          primaryAction={primaryAction}
          secondaryAction={secondaryAction}
          mobileQuote={mobileQuote}
        />
      </div>,
      document.body,
    );
  }

  const vertical = selectionBarVerticalPlacement({
    selectionTopViewport: anchor.viewportTop,
    selectionTopLocal: anchor.top,
    selectionBottomLocal: anchor.bottom,
    clearancePx: 56,
    gapPx: 6,
  });
  return (
    <div
      className={vertical.placeBelow ? "absolute z-20" : "absolute z-20 -translate-y-full"}
      style={{ left: Math.max(0, anchor.left - 8), top: vertical.topPx }}
    >
      <SelectionToolbarPopover
        testId={testId}
        formatting={formatting}
        primaryAction={primaryAction}
        secondaryAction={secondaryAction}
      />
    </div>
  );
}
