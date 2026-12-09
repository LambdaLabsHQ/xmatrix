"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { DESKTOP_DETAILS_DRAWER_CLASS_NAME } from "@/components/dashboard/row-frames";

/**
 * Shared outer right-hand Details drawer frame for the unified `DocumentSurface`
 * (docked `xl+` rail on desktop, full-screen paper sheet on mobile, right slide-over
 * on tablet). Keeps Escape-to-close, backdrop dismissal, and scroll viewport chrome
 * identical across Memory documents and Flows.
 */
export function DocumentDetailsDrawerFrame({
  ariaLabel,
  overlayAriaLabel,
  testId,
  overlayTitle,
  overlaySubtitle,
  backLabel = "Back to document",
  overlayOpen = false,
  overlayMode,
  wideOnly = false,
  headerAction,
  overlayPanelClassName,
  overlayBodyClassName,
  onCloseOverlay,
  children,
}: {
  readonly ariaLabel: string;
  readonly overlayAriaLabel?: string;
  readonly testId?: string;
  readonly overlayTitle: string;
  readonly overlaySubtitle?: string;
  readonly backLabel?: string;
  readonly overlayOpen?: boolean;
  readonly overlayMode?: string;
  readonly wideOnly?: boolean;
  readonly headerAction?: ReactNode;
  readonly overlayPanelClassName?: string;
  readonly overlayBodyClassName?: string;
  readonly onCloseOverlay?: () => void;
  readonly children: ReactNode;
}) {
  useEffect(() => {
    if (!overlayOpen || !onCloseOverlay) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseOverlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overlayOpen, onCloseOverlay]);

  if (overlayOpen && onCloseOverlay && typeof document !== "undefined") {
    return createPortal(
      <div
        className="xmatrix-app fixed inset-0 z-[var(--z-overlay)] flex justify-end bg-black/15"
        role="dialog"
        aria-modal="true"
        aria-label={overlayAriaLabel ?? ariaLabel}
        data-testid={testId}
        data-mobile-overlay-mode={overlayMode}
        onClick={(event) => {
          if (event.target === event.currentTarget) onCloseOverlay();
        }}
      >
        <div
          data-details-drawer="overlay"
          className={cn(
            "app-details app-mobile-channel-details-surface flex min-h-0 w-full flex-col bg-background md:max-w-[22rem] md:border-l md:border-border",
            overlayPanelClassName,
          )}
        >
          <header className="app-detail-sheet app-paper-tile app-mobile-channel-details-header flex shrink-0 items-center gap-2 px-4 py-3">
            <button
              type="button"
              title={backLabel}
              aria-label={backLabel}
              onClick={onCloseOverlay}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted/30 hover:text-foreground"
            >
              <ChevronLeft className="size-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-semibold">{overlayTitle}</h2>
              {overlaySubtitle && (
                <p className="truncate text-sm text-muted-foreground" title={overlaySubtitle}>
                  {overlaySubtitle}
                </p>
              )}
            </div>
            {headerAction}
          </header>
          {overlayBodyClassName ? (
            <div className={overlayBodyClassName}>{children}</div>
          ) : (
            children
          )}
        </div>
      </div>,
      document.body,
    );
  }

  return (
    <aside
      aria-label={ariaLabel}
      data-testid={testId}
      data-details-drawer="docked"
      className={cn(DESKTOP_DETAILS_DRAWER_CLASS_NAME, wideOnly ? "2xl:flex" : "xl:flex")}
    >
      {children}
    </aside>
  );
}
