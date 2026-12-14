"use client";

import { memo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { SupersededBlock } from "@xmatrix/protocol";

/**
 * Compact 1-line fold row for blocks marked ` ```superseded ` after an upstream
 * premise edit invalidated their original conclusion.
 */
export const SupersededBlockFold = memo(function SupersededBlockFold({
  parsed,
  children,
}: {
  readonly parsed: SupersededBlock;
  readonly children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const label = parsed.by
    ? `已随 ${parsed.by} 变更过时：${parsed.reason}`
    : `已过时：${parsed.reason}`;

  return (
    <div
      data-testid="superseded-block-fold"
      className="my-0.5"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        data-testid="superseded-block-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
        className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border/65 bg-muted/35 px-2.5 py-1 text-left text-[12px] leading-snug text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
      >
        {expanded ? (
          <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="truncate">{label}</span>
      </button>
      {expanded && (
        <div
          data-testid="superseded-block-original"
          className="mt-1.5 border-l-2 border-border/70 pl-3 opacity-75"
        >
          {children}
        </div>
      )}
    </div>
  );
});
