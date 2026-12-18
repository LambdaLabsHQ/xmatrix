"use client";

import { memo, useState, type ReactNode } from "react";
import { AudioLines, ChevronDown, ChevronRight, FileText, History, Layers, Radio } from "lucide-react";
import type { BlockFoldKind, ResolvedBlockFold } from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { formatMessageDateTime, formatMessageTimestamp } from "./channel-history";

/** Stable fold-group key shared across `expandedAutoFoldIds` and jump expansion. */
export function blockFoldGroupId(messageId: string): string {
  return `block-fold:${messageId}`;
}

/** Shared controlled/uncontrolled expansion state for chromeless 1-line fold shells. */
export function useControlledFoldState(
  controlledExpanded?: boolean,
  onToggle?: () => void,
): readonly [boolean, () => void] {
  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = controlledExpanded ?? localExpanded;
  const toggle = () => {
    if (onToggle) onToggle();
    else setLocalExpanded((open) => !open);
  };
  return [expanded, toggle] as const;
}

function FoldKindIcon({ kind }: { readonly kind?: BlockFoldKind }) {
  const cls = "size-3.5 shrink-0 text-muted-foreground/80";
  switch (kind) {
    case "source":
      return <Radio aria-hidden="true" className={cls} />;
    case "appendix":
      return <FileText aria-hidden="true" className={cls} />;
    case "superseded":
      return <History aria-hidden="true" className={cls} />;
    case "voice":
      return <AudioLines aria-hidden="true" className={cls} />;
    default:
      return <Layers aria-hidden="true" className={cls} />;
  }
}

/**
 * Unified chromeless 1-line disclosure shell for any Flow block carrying
 * `xmatrixFold` metadata (live sources, appendices, process logs, absorbed
 * side-threads, and legacy ` ```superseded ` blocks).
 *
 * - At rest: flat warm-paper 2px left-rule strip with 1-line summary.
 * - Expanded: renders `{children}` without swallowing selection or click events
 *   so standard inline comments and in-place WYSIWYG co-editing keep working.
 * - Expansion state is reader-local (controlled via `expandedAutoFoldIds` when
 *   wired from the timeline, or local `useState` standalone).
 */
export const CollapsibleBlockFold = memo(function CollapsibleBlockFold({
  fold,
  expanded: controlledExpanded,
  onToggle,
  testId = "collapsible-block-fold",
  toggleTestId = "collapsible-block-toggle",
  bodyTestId = "collapsible-block-body",
  children,
}: {
  readonly fold: Pick<ResolvedBlockFold, "summary" | "kind" | "updatedAt">;
  readonly expanded?: boolean;
  readonly onToggle?: () => void;
  readonly testId?: string;
  readonly toggleTestId?: string;
  readonly bodyTestId?: string;
  readonly children: ReactNode;
}) {
  const [expanded, handleToggle] = useControlledFoldState(controlledExpanded, onToggle);
  const isSuperseded = fold.kind === "superseded";

  return (
    <div
      data-testid={testId}
      data-fold-kind={fold.kind ?? "context"}
      data-fold-expanded={expanded ? "true" : "false"}
      className="relative my-0.5 pl-3 before:pointer-events-none before:absolute before:inset-y-0.5 before:left-0 before:w-[2px] before:rounded-full before:bg-foreground/15"
    >
      <button
        type="button"
        data-testid={toggleTestId}
        aria-expanded={expanded}
        onClick={(event) => {
          event.stopPropagation();
          handleToggle();
        }}
        className="-mx-1.5 flex w-[calc(100%+0.75rem)] max-w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-[12.5px] leading-snug text-muted-foreground transition-colors hover:bg-muted/35 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        {expanded ? (
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />
        )}
        <FoldKindIcon kind={fold.kind} />
        <span className="min-w-0 flex-1 truncate">{fold.summary}</span>
        {fold.updatedAt ? (
          <time
            dateTime={fold.updatedAt}
            title={formatMessageDateTime(fold.updatedAt)}
            className="shrink-0 tabular-nums text-[11px] text-muted-foreground/75"
          >
            {formatMessageTimestamp(fold.updatedAt)}
          </time>
        ) : null}
      </button>
      {expanded && (
        <div
          data-testid={bodyTestId}
          className={cn("mt-1.5", isSuperseded && "opacity-80")}
        >
          {children}
        </div>
      )}
    </div>
  );
});
