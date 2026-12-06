"use client";

import { useState } from "react";
import { PanelRightClose } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  MIN_OUTLINE_HEADINGS,
  type DocumentOutlineEntry,
} from "./document-heading-outline-model";

/**
 * Open flat-paper Table of Contents floated into the top-right corner inside
 * the document reading column (shared by Channels and Pages).
 *
 * - Floated right inside the prose column (`float-right`), so the left reading
 *   edge stays straight from top to bottom, only the lines beside the outline
 *   narrow slightly, and prose directly below resumes full width with zero
 *   wasted vertical blank strip.
 * - Pure flat paper (explicitly `boxShadow: "none"`, zero blur, never covers
 *   prose or interferes with the outer Summary & Collaborators drawer).
 * - Expanded by default on desktop when the document has >= 2 headings;
 *   manual collapse shrinks cleanly to borderless hairline level ticks.
 */
export function DocumentHeadingOutline({
  entries,
  onSelect,
  className,
}: {
  readonly entries: readonly DocumentOutlineEntry[];
  readonly onSelect: (entry: DocumentOutlineEntry) => void;
  readonly className?: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  if (entries.length < MIN_OUTLINE_HEADINGS) return null;

  const activeId = selectedId && entries.some((entry) => entry.id === selectedId)
    ? selectedId
    : entries[0]!.id;
  const minLevel = Math.min(...entries.map((entry) => entry.level));

  if (collapsed) {
    return (
      <nav
        aria-label="Contents (collapsed)"
        data-testid="document-heading-outline-collapsed"
        style={{ boxShadow: "none" }}
        className={cn(
          "relative z-10 hidden h-fit w-fit select-none bg-transparent lg:block",
          className,
        )}
      >
        <button
          type="button"
          data-testid="outline-expand-btn"
          title="Expand contents"
          aria-label="Expand contents"
          onClick={() => setCollapsed(false)}
          className="flex flex-col items-end gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-foreground/[0.045]"
        >
          {entries.slice(0, 12).map((entry) => {
            const depth = Math.max(0, entry.level - minLevel);
            const width = depth === 0 ? "w-4" : depth === 1 ? "w-3" : "w-2";
            const isActive = entry.id === activeId;
            return (
              <span
                key={entry.id}
                className={cn(
                  "block h-[1.5px] rounded-full transition-colors",
                  width,
                  isActive ? "bg-foreground" : "bg-foreground/30",
                )}
              />
            );
          })}
        </button>
      </nav>
    );
  }

  return (
    <nav
      aria-label="Contents"
      data-testid="document-heading-outline"
      style={{ boxShadow: "none" }}
      className={cn(
        "relative z-10 hidden h-fit w-[184px] select-none rounded-[10px] bg-[color-mix(in_oklab,var(--foreground)_2.8%,var(--card))] px-3 py-2.5 text-xs ring-1 ring-border/40 lg:block",
        className,
      )}
    >
      <div className="mb-2 flex items-center justify-between text-[11px] font-medium tracking-wide text-muted-foreground/80">
        <span>Contents</span>
        <button
          type="button"
          data-testid="outline-collapse-btn"
          title="Collapse contents"
          aria-label="Collapse contents"
          onClick={() => setCollapsed(true)}
          className="rounded p-0.5 text-muted-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <PanelRightClose className="size-3.5" />
        </button>
      </div>
      <ul className="flex max-h-[min(22rem,50vh)] flex-col gap-0.5 overflow-y-auto border-l border-border/50">
        {entries.map((entry) => {
          const indent = Math.max(0, entry.level - minLevel);
          const isActive = entry.id === activeId;
          return (
            <li key={entry.id}>
              <button
                type="button"
                data-testid="outline-heading-item"
                onClick={() => {
                  setSelectedId(entry.id);
                  onSelect(entry);
                }}
                style={{ paddingLeft: `${indent * 10 + 9}px` }}
                className={cn(
                  "-ml-px block w-full truncate rounded-r border-l-2 py-1 pr-1.5 text-left leading-snug transition-colors",
                  isActive
                    ? "border-foreground font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-foreground/[0.045] hover:text-foreground",
                )}
                title={entry.text}
              >
                {entry.text}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
