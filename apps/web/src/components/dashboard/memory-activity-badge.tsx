import { BookOpen, FilePenLine, FileText, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatMemoryReaderSummary,
  memoryActivityPresentation,
  type MemoryActivityReader,
  type MemoryWindowActivity,
} from "./memory-activity-model";

/** Chromeless left-accent sheet for Flow Memory blocks. Avoids boxed cards, outlines, and glass chrome. */
export const MEMORY_SHEET_CLASS =
  "relative bg-transparent text-foreground pl-3 pr-1 before:content-[''] before:absolute before:left-0 before:top-[2px] before:bottom-[2px] before:w-[2px] before:rounded-full before:bg-foreground/15";

export function MemoryActivityBadge({
  activity,
  readers,
  compactUpdate,
  testId,
  className,
}: {
  readonly activity: MemoryWindowActivity;
  readonly readers?: readonly MemoryActivityReader[];
  readonly compactUpdate?: boolean;
  readonly testId?: string;
  readonly className?: string;
}) {
  const presentation = memoryActivityPresentation(activity);
  if (compactUpdate && activity === "updated") {
    return (
      <span data-testid={testId} data-memory-activity={activity} title={presentation.label}
        className={cn("inline-flex size-1.5 shrink-0 rounded-full bg-[oklch(0.51_0.12_148)]", className)}>
        <span className="sr-only">{presentation.label}</span>
      </span>
    );
  }
  const Icon = activity === "updated"
    ? FilePenLine
    : activity === "read"
      ? BookOpen
      : activity === "auto_linked"
        ? Link2
        : FileText;
  const readerSummary = activity === "read" ? formatMemoryReaderSummary(readers) : null;
  return (
    <span
      data-testid={testId}
      data-memory-activity={activity}
      data-memory-readers={readerSummary ? readerSummary.labels.join(",") : undefined}
      title={readerSummary?.title}
      className={cn(
        "inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11px] font-semibold leading-[1.2]",
        readerSummary ? "min-w-0 max-w-full shrink" : "shrink-0",
        presentation.tone === "attention"
          ? "bg-[color-mix(in_oklch,var(--m-ink-attention,var(--accent))_12%,transparent)] text-[var(--m-ink-attention,var(--accent))]"
          : "bg-foreground/[0.06] text-muted-foreground",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3 shrink-0" />
      <span className="shrink-0">{presentation.label}</span>
      {readerSummary && (
        <span
          data-testid="memory-activity-readers"
          className="min-w-0 truncate font-medium opacity-80"
        >
          · {readerSummary.text}
        </span>
      )}
    </span>
  );
}
