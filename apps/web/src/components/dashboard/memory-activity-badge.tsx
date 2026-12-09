import { BookOpen, FilePenLine, FileText, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatMemoryReaderSummary,
  memoryActivityPresentation,
  type MemoryActivityReader,
  type MemoryWindowActivity,
} from "./memory-activity-model";

export function MemoryActivityBadge({
  activity,
  readers,
  testId,
  className,
}: {
  readonly activity: MemoryWindowActivity;
  readonly readers?: readonly MemoryActivityReader[];
  readonly testId?: string;
  readonly className?: string;
}) {
  const presentation = memoryActivityPresentation(activity);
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
