"use client";

import { memo, useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MESSAGE_SURFACE_METRICS_EVENT, messageSurfaceOf } from "./message-surface-metrics";

/**
 * Anchored container directly above the composer for channel items that require
 * immediate person action: Pending approvals and Space allowance notices.
 *
 * Publishes its measured height onto the enclosing `.app-message-surface` so
 * the timeline clears it when visible and leaves zero extra gutter when absent.
 */
export const ChannelBottomDock = memo(function ChannelBottomDock({
  approvals,
  inPageMargin = false,
  compactLayout = false,
}: {
  approvals?: ReactNode;
  inPageMargin?: boolean;
  compactLayout?: boolean;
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
  }, [hasApprovals, inPageMargin]);

  if (!approvals) return null;

  return (
    <div
      ref={dockRef}
      className={cn(
        "app-channel-bottom-dock pointer-events-none absolute inset-x-0 z-10 py-2 transition-opacity duration-150 ease-out motion-reduce:transition-none",
        compactLayout ? "px-3" : "px-5",
        !inPageMargin && "[[data-composer-panel-open=true]_&]:invisible [[data-composer-panel-open=true]_&]:opacity-0 [[data-composer-panel-open=true]_&]:duration-0 [[data-composer-panel-open=true]_&_*]:!pointer-events-none",
      )}
    >
      {approvals}
    </div>
  );
});
