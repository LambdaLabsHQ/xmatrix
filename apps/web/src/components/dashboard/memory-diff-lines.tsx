import type { PageEditGlimpse, PageEditSegment } from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { PageReferenceRichText } from "./page-reference-chip";

/**
 * Paper-printed editorial diff palette (explicit OKLCH so it stays immune to the
 * Tailwind emerald/amber monochrome sweep while reading calmly on warm paper).
 *
 * - Additions: botanical sage wash + deep forest green ink + crisp green left bar.
 * - Deletions: vermilion-rose wash + crimson strikethrough ink + crisp red left bar.
 * - Modified lines: warm brass left bar with inline red-old / green-new marks.
 */
export const MEMORY_DIFF_LINE_CLASS =
  "app-page-edit-line relative mb-1 pl-[11px] text-[13.5px] leading-[1.58] [overflow-wrap:anywhere] " +
  "before:content-[''] before:absolute before:left-0 before:top-[0.26em] before:bottom-[0.26em] before:w-[3px] before:rounded-[2px] " +
  "before:bg-[var(--m-ink-attention,var(--accent))] " +
  "data-[kind=added]:bg-[oklch(0.62_0.14_148/0.10)] data-[kind=added]:py-[2px] data-[kind=added]:pr-2 data-[kind=added]:text-[oklch(0.32_0.115_148)] data-[kind=added]:before:top-0 data-[kind=added]:before:bottom-0 data-[kind=added]:before:rounded-none data-[kind=added]:before:bg-[oklch(0.48_0.14_148)] " +
  "data-[kind=removed]:bg-[oklch(0.58_0.17_24/0.09)] data-[kind=removed]:py-[2px] data-[kind=removed]:pr-2 data-[kind=removed]:text-[oklch(0.44_0.155_24)] data-[kind=removed]:before:top-0 data-[kind=removed]:before:bottom-0 data-[kind=removed]:before:rounded-none data-[kind=removed]:before:bg-[oklch(0.53_0.175_24)] " +
  "data-[clipped]:truncate";

export function MemoryDiffStats({
  added,
  removed,
  className,
}: {
  readonly added: number;
  readonly removed: number;
  readonly className?: string;
}) {
  if (added <= 0 && removed <= 0) return null;
  return (
    <span
      className={cn("app-page-edit-stat inline-flex flex-none items-center gap-1 text-[11.5px] font-bold tabular-nums", className)}
      aria-label={`${added} lines added, ${removed} taken out`}
    >
      {added > 0 && (
        <span
          data-kind="added"
          className="inline-flex items-center rounded-[5px] bg-[oklch(0.62_0.14_148/0.15)] px-1.5 py-0.5 leading-none text-[oklch(0.34_0.12_148)]"
        >
          +{added}
        </span>
      )}
      {removed > 0 && (
        <span
          data-kind="removed"
          className="inline-flex items-center rounded-[5px] bg-[oklch(0.58_0.17_24/0.13)] px-1.5 py-0.5 leading-none text-[oklch(0.45_0.165_24)]"
        >
          −{removed}
        </span>
      )}
    </span>
  );
}

export function MemoryDiffSegments({
  segments,
  lineKind,
}: {
  readonly segments: readonly PageEditSegment[];
  readonly lineKind?: PageEditGlimpse["kind"];
}) {
  const wholeAdded = lineKind === "added";
  const wholeRemoved = lineKind === "removed";
  return segments.map((segment, at) => {
    const content = <PageReferenceRichText text={segment.text} />;
    if (segment.change === "added") {
      return (
        <ins
          key={at}
          className={
            wholeAdded
              ? "no-underline"
              : "rounded-[3px] bg-[oklch(0.62_0.14_148/0.16)] px-[0.24em] py-[0.03em] text-[oklch(0.32_0.115_148)] no-underline [box-decoration-break:clone] [-webkit-box-decoration-break:clone] [del+&]:ml-[0.25em]"
          }
        >
          {content}
        </ins>
      );
    }
    if (segment.change === "removed") {
      return (
        <del
          key={at}
          className={
            wholeRemoved
              ? "line-through decoration-[oklch(0.44_0.155_24/0.7)]"
              : "rounded-[3px] bg-[oklch(0.58_0.17_24/0.13)] px-[0.24em] py-[0.03em] text-[oklch(0.44_0.155_24)] line-through decoration-[oklch(0.44_0.155_24/0.75)] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
          }
        >
          {content}
        </del>
      );
    }
    return <span key={at}>{content}</span>;
  });
}
