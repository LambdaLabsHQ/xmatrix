"use client";

import { useState } from "react";
import { Check, Link2, List } from "lucide-react";
import { cn } from "@/lib/utils";
import { DetailBlock } from "./workspace-admin-views";
import { copyTextToClipboard } from "./workspace-shell-helpers";
import {
  MIN_OUTLINE_HEADINGS,
  type DocumentOutlineEntry,
} from "./document-heading-outline-model";

/**
 * Shared Table of Contents block rendered inside the outer right-hand Details
 * drawer directly beneath Summary (on both Channels and Pages), keeping the
 * document prose column completely unobstructed while remaining reachable at
 * any scroll depth.
 */
export function DocumentHeadingOutline({
  entries,
  onSelect,
  getEntryLink,
  className,
}: {
  readonly entries: readonly DocumentOutlineEntry[];
  readonly onSelect: (entry: DocumentOutlineEntry) => void;
  readonly getEntryLink?: (entry: DocumentOutlineEntry) => string | null;
  readonly className?: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (entries.length < MIN_OUTLINE_HEADINGS) return null;

  const activeId = selectedId && entries.some((entry) => entry.id === selectedId)
    ? selectedId
    : entries[0]!.id;
  const minLevel = Math.min(...entries.map((entry) => entry.level));

  return (
    <DetailBlock
      title="Contents"
      icon={<List className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
    >
      <nav
        aria-label="Contents"
        data-testid="document-heading-outline"
        className={cn("select-none text-[13px]", className)}
      >
        <ul className="flex max-h-[min(22rem,45vh)] flex-col gap-0.5 overflow-y-auto border-l border-border/50">
          {entries.map((entry) => {
            const indent = Math.max(0, entry.level - minLevel);
            const isActive = entry.id === activeId;
            const entryLink = getEntryLink ? getEntryLink(entry) : null;
            const isCopied = copiedId === entry.id;
            return (
              <li key={entry.id} className="group/toc-item relative flex items-center">
                <button
                  type="button"
                  data-testid="outline-heading-item"
                  onClick={() => {
                    setSelectedId(entry.id);
                    onSelect(entry);
                  }}
                  style={{ paddingLeft: `${indent * 12 + 10}px` }}
                  className={cn(
                    "-ml-px block min-w-0 flex-1 truncate rounded-r border-l-2 py-1 text-left leading-snug transition-colors",
                    entryLink ? "pr-6" : "pr-1.5",
                    isActive
                      ? "border-foreground font-medium text-foreground"
                      : "border-transparent text-muted-foreground hover:bg-foreground/[0.045] hover:text-foreground",
                  )}
                  title={entry.text}
                >
                  {entry.text}
                </button>
                {entryLink && (
                  <button
                    type="button"
                    data-testid="outline-heading-copy-link"
                    aria-label={`Copy link to ${entry.text}`}
                    title={isCopied ? "Section link copied" : "Copy section link"}
                    onClick={(event) => {
                      event.stopPropagation();
                      void copyTextToClipboard(entryLink)
                        .then(() => {
                          setCopiedId(entry.id);
                          window.setTimeout(() => {
                            setCopiedId((current) => (current === entry.id ? null : current));
                          }, 1600);
                        })
                        .catch(() => undefined);
                    }}
                    className={cn(
                      "absolute right-1 inline-flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground/80 transition-opacity hover:bg-foreground/[0.07] hover:text-foreground focus-visible:opacity-100",
                      isCopied ? "opacity-100 text-foreground" : "opacity-0 group-hover/toc-item:opacity-100",
                    )}
                  >
                    {isCopied ? <Check className="size-3" aria-hidden="true" /> : <Link2 className="size-3" aria-hidden="true" />}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </DetailBlock>
  );
}
