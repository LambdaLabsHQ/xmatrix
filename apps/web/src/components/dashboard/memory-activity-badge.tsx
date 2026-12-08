import { BookOpen, FilePenLine, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { memoryActivityPresentation, type MemoryWindowActivity } from "./memory-activity-model";

export function MemoryActivityBadge({
  activity,
  testId,
  className,
}: {
  readonly activity: MemoryWindowActivity;
  readonly testId?: string;
  readonly className?: string;
}) {
  const presentation = memoryActivityPresentation(activity);
  const Icon = activity === "updated" ? FilePenLine : activity === "read" ? BookOpen : FileText;
  return (
    <span
      data-testid={testId}
      data-memory-activity={activity}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11px] font-semibold leading-[1.2]",
        presentation.tone === "attention"
          ? "bg-[color-mix(in_oklch,var(--m-ink-attention,var(--accent))_12%,transparent)] text-[var(--m-ink-attention,var(--accent))]"
          : "bg-foreground/[0.06] text-muted-foreground",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3 shrink-0" />
      {presentation.label}
    </span>
  );
}
