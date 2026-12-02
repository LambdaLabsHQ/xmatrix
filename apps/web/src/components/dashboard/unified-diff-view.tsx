"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { statusInkClass } from "@/components/ui/status-tone";

export type DiffStats = Readonly<{ added: number; removed: number }>;

/** Counts added (`+`) and removed (`-`) lines in a unified diff, skipping file headers (`+++`/`---`). */
export function diffLineStats(text: string): DiffStats {
  let added = 0;
  let removed = 0;
  for (const line of text.split("\n")) {
    if (/^\+(?!\+\+)/u.test(line)) added += 1;
    else if (/^-(?!--)/u.test(line)) removed += 1;
  }
  return { added, removed };
}

/** Aggregates diff counts across all work steps carrying a diff. */
export function sumStepDiffStats(steps: readonly { diff?: string }[]): DiffStats & Readonly<{ diffCount: number }> {
  let added = 0;
  let removed = 0;
  let diffCount = 0;
  for (const step of steps) {
    if (!step.diff) continue;
    diffCount += 1;
    const stats = diffLineStats(step.diff);
    added += stats.added;
    removed += stats.removed;
  }
  return { added, removed, diffCount };
}

/** Compact `+N −M` summary rendered in settled/alert ink matching the diff rails. */
export function DiffStatSummary({ added, removed, className }: {
  added: number;
  removed: number;
  className?: string;
}) {
  if (added === 0 && removed === 0) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-medium tabular-nums", className)}>
      {added > 0 && <span className="text-foreground/80">+{added}</span>}
      {removed > 0 && <span className={statusInkClass("alert")}>−{removed}</span>}
    </span>
  );
}

/**
 * Renders unified diff text with the app's inset-rail diff classes
 * (`.app-diff-line-added` / `.app-diff-line-removed`), shared by the host
 * trace window and timeline work-activity folds.
 */
export function UnifiedDiffView({ text, className }: { text: string; className?: string }) {
  const lines = text.split("\n");
  return (
    <div className={cn("max-h-96 overflow-auto py-1 font-mono text-xs leading-5", className)}>
      {lines.map((line, index) => {
        const kind = /^\+(?!\+\+)/u.test(line)
          ? "added"
          : /^-(?!--)/u.test(line)
            ? "removed"
            : line.startsWith("@@") || line.startsWith("--- ") || line.startsWith("+++ ") || line.startsWith("*** ")
              ? "hunk"
              : "context";
        return (
          <div
            key={index}
            className={cn(
              "whitespace-pre-wrap pl-2.5 pr-2 [overflow-wrap:anywhere]",
              kind === "added" && "app-diff-line-added [--app-diff-line-ink:var(--m-ink-settled,var(--muted-foreground))] bg-[var(--m-notice-bg,oklch(0_0_0/0.05))] shadow-[inset_var(--m-notice-rail,3px)_0_0_var(--app-diff-line-ink,transparent)] text-foreground",
              kind === "removed" && "app-diff-line-removed [--app-diff-line-ink:var(--m-ink-alert,var(--destructive))] bg-[var(--m-notice-bg,oklch(0_0_0/0.05))] shadow-[inset_var(--m-notice-rail,3px)_0_0_var(--app-diff-line-ink,transparent)] text-foreground",
              kind === "hunk" && "text-muted-foreground/70",
              kind === "context" && "text-muted-foreground"
            )}
          >
            {line || " "}
          </div>
        );
      })}
    </div>
  );
}

/**
 * One file-editing step inside a work fold or live steps list: shows the tool,
 * path and `+N −M` counts on its summary line and opens to the unified diff.
 */
export function WorkStepDiffRow({ tool, detail, diff, defaultOpen, time }: {
  tool: string;
  detail?: string;
  diff: string;
  defaultOpen: boolean;
  time?: ReactNode;
}) {
  const stats = diffLineStats(diff);
  return (
    <details open={defaultOpen} className="group/diff min-w-0 flex-1" data-work-step-diff="">
      <summary className="flex min-w-0 cursor-pointer list-none items-baseline gap-2 hover:text-foreground [&::-webkit-details-marker]:hidden">
        {time}
        <span className="min-w-0 truncate" title={detail ? `${tool} · ${detail}` : tool}>
          <span className="app-work-fold-tool font-mono text-[11.5px] text-foreground/80">{tool}</span>
          {detail && <> {detail}</>}
        </span>
        <DiffStatSummary added={stats.added} removed={stats.removed} className="ml-auto" />
        <ChevronRight aria-hidden="true" className="size-3 shrink-0 self-center opacity-60 transition-transform group-open/diff:rotate-90" />
      </summary>
      {/* Flat tinted paper matching message code blocks and receipts; avoid .rounded-md.border which triggers glass-card shadows. */}
      <div className="mt-1 overflow-hidden rounded-[8px] bg-foreground/[0.045]" data-work-step-diff-surface="">
        <UnifiedDiffView text={diff} className="max-h-64 text-[11.5px] leading-[1.45]" />
      </div>
    </details>
  );
}
