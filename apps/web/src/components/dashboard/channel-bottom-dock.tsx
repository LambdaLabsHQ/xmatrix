"use client";

import { memo, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MESSAGE_SURFACE_METRICS_EVENT, messageSurfaceOf } from "./message-surface-metrics";
import { DOCUMENT_COLUMN_CLASS_NAME } from "./row-frames";

/**
 * Anchored container at the bottom of the channel surface for items that require
 * immediate person action: Pending approvals and Space allowance notices.
 *
 * Publishes its measured height onto the enclosing `.app-message-surface` so
 * the timeline clears it when visible and leaves zero extra gutter when absent.
 */
export const ChannelBottomDock = memo(function ChannelBottomDock({
  approvals,
  inPageMargin = false,
  compactLayout = false,
  desktopTailFlow = false,
}: {
  approvals?: ReactNode;
  inPageMargin?: boolean;
  compactLayout?: boolean;
  /** Desktop document flow has no floating bottom composer, so the dock rests at the bottom edge. */
  desktopTailFlow?: boolean;
}) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLElement | null>(null);
  const hasApprovals = Boolean(approvals);

  useLayoutEffect(() => {
    if (inPageMargin || !hasApprovals) {
      surfaceRef.current?.style.removeProperty("--app-channel-bottom-dock-clearance");
      return;
    }
    const dock = dockRef.current;
    const surface = messageSurfaceOf(dock);
    if (!dock || !surface) return;
    surfaceRef.current = surface;

    let lastClearancePx: string | null = null;
    const publishClearance = () => {
      const nextValue = `${Math.max(0, Math.round(surface.getBoundingClientRect().bottom - dock.getBoundingClientRect().top))}px`;
      if (nextValue === lastClearancePx) return;
      lastClearancePx = nextValue;
      surface.style.setProperty("--app-channel-bottom-dock-clearance", nextValue);
    };
    publishClearance();
    const observer = new ResizeObserver(publishClearance);
    observer.observe(dock);
    observer.observe(surface);
    surface.addEventListener(MESSAGE_SURFACE_METRICS_EVENT, publishClearance);
    window.addEventListener("resize", publishClearance);
    return () => {
      observer.disconnect();
      surface.removeEventListener(MESSAGE_SURFACE_METRICS_EVENT, publishClearance);
      window.removeEventListener("resize", publishClearance);
      surface.style.removeProperty("--app-channel-bottom-dock-clearance");
    };
  }, [desktopTailFlow, hasApprovals, inPageMargin]);

  if (!approvals) return null;

  return (
    <div
      ref={dockRef}
      style={desktopTailFlow && !inPageMargin ? ({ "--app-composer-height": "0.5rem" } as CSSProperties) : undefined}
      className={cn(
        "app-channel-bottom-dock pointer-events-none absolute inset-x-0 z-10 py-2 transition-opacity duration-150 ease-out motion-reduce:transition-none",
        !inPageMargin && "[[data-composer-panel-open=true]_&]:invisible [[data-composer-panel-open=true]_&]:opacity-0 [[data-composer-panel-open=true]_&]:duration-0 [[data-composer-panel-open=true]_&_*]:!pointer-events-none",
      )}
    >
      <div
        className={cn(
          compactLayout ? "px-3" : "px-[var(--app-doc-inset,1.25rem)]",
          !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
        )}
      >
        {approvals}
      </div>
    </div>
  );
});
