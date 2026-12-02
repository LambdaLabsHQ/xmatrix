"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bell, ChevronRight, X } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { ListSectionHeading } from "./list-section-heading";
import { useSystemBackHandler } from "./use-system-back";

export type ChannelApprovalSummary = { key: string; agent: string; what: string };

/**
 * The Channel's Pending approvals, docked above the composer.
 *
 * - On desktop (`!mobileSheet`), renders inline with an explicit Show/Hide toggle;
 *   collapsing covers the requests visible at that moment so a newly arriving
 *   request reopens the dock.
 * - On phones (`mobileSheet`), defaults to a compact single-line reminder bar so
 *   readable prose stays >= 60% of the viewport; tapping opens a bottom sheet
 *   with the full approval cards.
 */
export function ChannelApprovalsDock({ summaries, status, mobileSheet = false, children }: {
  summaries: ChannelApprovalSummary[];
  status?: ReactNode;
  mobileSheet?: boolean;
  children: ReactNode;
}) {
  const [collapsedKeys, setCollapsedKeys] = useState<ReadonlySet<string> | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const openSheet = mobileSheet && sheetOpen && summaries.length > 0;

  useSystemBackHandler(openSheet, () => {
    setSheetOpen(false);
    return true;
  });

  useEffect(() => {
    if (!openSheet || typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setSheetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openSheet]);

  if (mobileSheet) {
    const firstSummary = summaries[0];
    return (
      <>
        <section
          aria-label="Pending approvals"
          className="app-channel-approvals pointer-events-auto mx-[1.375rem] rounded-2xl px-3.5 py-2.5"
        >
          <button
            type="button"
            data-testid="mobile-approvals-bar"
            aria-expanded={openSheet}
            aria-haspopup="dialog"
            onClick={() => setSheetOpen(true)}
            className="flex w-full min-w-0 items-center gap-2 text-left active:opacity-80"
          >
            <Bell className={cn("size-4 shrink-0", statusInkClass("attention"))} aria-hidden="true" />
            <span className="shrink-0 text-[13px] font-semibold text-foreground">Pending approvals</span>
            {summaries.length > 0 && (
              <span className="shrink-0 rounded-full bg-foreground/[0.08] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                {summaries.length}
              </span>
            )}
            {firstSummary && (
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {firstSummary.agent} · {firstSummary.what}
              </span>
            )}
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </section>
        {openSheet && typeof document !== "undefined" && createPortal(
          <div className="fixed inset-0 z-[70] flex flex-col justify-end bg-black/25 backdrop-blur-[2px]">
            <button
              type="button"
              aria-label="Dismiss pending approvals"
              tabIndex={-1}
              onClick={() => setSheetOpen(false)}
              className="min-h-12 flex-1 cursor-default"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Pending approvals"
              data-testid="mobile-approvals-sheet"
              className="xmatrix-app app-tool-paper flex max-h-[82dvh] flex-col rounded-t-3xl border-t border-border/60 bg-card text-foreground shadow-xl"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 px-5 py-3.5">
                <div className="flex min-w-0 items-center gap-2">
                  <Bell className={cn("size-4 shrink-0", statusInkClass("attention"))} aria-hidden="true" />
                  <h2 className="truncate text-[15px] font-semibold text-foreground">
                    Pending approvals
                  </h2>
                  <span className="shrink-0 rounded-full bg-foreground/[0.08] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                    {summaries.length}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close pending approvals"
                  onClick={() => setSheetOpen(false)}
                  className={actionClass({ variant: "quiet", size: "icon" })}
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[calc(1rem+var(--app-safe-area-bottom,0px))]">
                {status}
                {children}
              </div>
            </div>
          </div>,
          document.body,
        )}
      </>
    );
  }

  const collapsed = collapsedKeys !== null && summaries.length > 0
    && summaries.every((summary) => collapsedKeys.has(summary.key));

  return (
    <section aria-label="Pending approvals" className={cn(
      // The heading is a list's; here its rows start at the sheet's own edge.
      "app-channel-approvals pointer-events-auto mx-[1.375rem] overflow-y-auto overscroll-contain rounded-2xl px-4 py-3 md:mx-0 md:px-3 md:py-2.5",
      "[--app-list-row-end:0px] [--app-list-row-start:0px]",
      collapsed ? "max-h-[30dvh]" : "max-h-[40dvh]",
    )}>
      <ListSectionHeading
        label="Pending approvals"
        count={summaries.length > 0 ? summaries.length : undefined}
        mark={{ icon: Bell, tone: "attention" }}
        action={{
          label: collapsed ? "Show" : "Hide",
          expanded: !collapsed,
          onClick: () => setCollapsedKeys(collapsed ? null : new Set(summaries.map((summary) => summary.key))),
        }}
      />
      {status}
      {collapsed ? (
        <ul className="app-channel-approvals-summary mt-1.5 space-y-0.5 text-xs">
          {summaries.map((summary) => (
            <li key={summary.key} className="flex min-w-0 gap-1.5">
              <span className="shrink-0 font-semibold">{summary.agent}</span>
              <span className="min-w-0 truncate text-muted-foreground">{summary.what}</span>
            </li>
          ))}
        </ul>
      ) : children}
    </section>
  );
}
