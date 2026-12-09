"use client";

import type { ReactNode, Ref } from "react";
import { createPortal } from "react-dom";
import { COMPLETION_PORTAL_CLASS, CompletionPopover } from "@/components/dashboard/composer-completion";
import {
  buildCaretPopoverStyle,
  type CaretPopoverPosition,
} from "@/components/dashboard/live-block-completion-position";

/**
 * Unified caret-anchored completion popover portal shared by both Memory
 * (`PageEditor`) and Flow (`LiveBlockEditor`). Renders into `document.body`
 * under `.xmatrix-app` when viewport coordinates are available, falling back
 * to inline positioning inside the editor frame.
 */
export function DocumentCompletionPortal({
  containerRef,
  position,
  fallbackClassName,
  fallbackStyle,
  testId,
  liveBlockMarker = false,
  onMouseDown,
  onClick,
  children,
}: {
  readonly containerRef?: Ref<HTMLDivElement>;
  readonly position: CaretPopoverPosition | null;
  readonly fallbackClassName: string;
  readonly fallbackStyle?: React.CSSProperties;
  readonly testId: string;
  readonly liveBlockMarker?: boolean;
  readonly onMouseDown?: React.MouseEventHandler<HTMLDivElement>;
  readonly onClick?: React.MouseEventHandler<HTMLDivElement>;
  readonly children: ReactNode;
}) {
  const popover = (
    <div
      ref={containerRef}
      className={position ? COMPLETION_PORTAL_CLASS : fallbackClassName}
      style={position ? buildCaretPopoverStyle(position) : fallbackStyle}
      data-testid={testId}
      data-live-block-completion-popover={liveBlockMarker ? "true" : undefined}
      data-completion-placement={position?.placement ?? "below"}
      onMouseDown={onMouseDown}
      onClick={onClick}
    >
      <CompletionPopover>{children}</CompletionPopover>
    </div>
  );

  return position && typeof document !== "undefined"
    ? createPortal(popover, document.body)
    : popover;
}
