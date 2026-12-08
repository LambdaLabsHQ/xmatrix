"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Unified outer document surface shell shared across Memory documents and Flows.
 * Composes one consistent paper column, sticky header slot, optional right-hand
 * details rail / overlay, optional docked beside-document pane, and dialogs.
 */
export function DocumentSurface({
  header,
  children,
  detailsDrawer,
  asidePane,
  overlays,
  className,
  mainClassName,
  testId,
}: {
  readonly header?: ReactNode;
  readonly children: ReactNode;
  readonly detailsDrawer?: ReactNode;
  readonly asidePane?: ReactNode;
  readonly overlays?: ReactNode;
  readonly className?: string;
  readonly mainClassName?: string;
  readonly testId?: string;
}) {
  return (
    <div className={cn("flex min-h-0 min-w-0 flex-1", className)} data-testid={testId}>
      <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", mainClassName)}>
        {header}
        {children}
      </div>
      {detailsDrawer}
      {asidePane}
      {overlays}
    </div>
  );
}
