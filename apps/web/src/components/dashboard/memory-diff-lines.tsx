"use client";

import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { PageEditGlimpse, PageRevisionResult } from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { PageReferenceRichText } from "./page-reference-chip";
import {
  compactChangedSegments,
  formatFoldedTextPreview,
  glimpsePlainText,
  MEMORY_RESULT_KIND_META,
  shouldFoldRemovedGlimpse,
  type CompactDiffSegment,
} from "./memory-diff-model";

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

/** One-sentence Hub change outcome shown inside a Memory updated card header. */
export function MemoryChangeResultBanner({
  result,
  className,
}: {
  readonly result: PageRevisionResult;
  readonly className?: string;
}) {
  const meta = MEMORY_RESULT_KIND_META[result.kind];
  return (
    <div
      data-testid="memory-change-summary"
      data-result-kind={result.kind}
      className={cn(
        "flex min-w-0 items-baseline gap-1.5 text-[12.5px] leading-[1.45] text-foreground/90",
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex shrink-0 items-center rounded-[4px] px-1.5 py-[1px] text-[10.5px] font-semibold leading-[1.35] tracking-[0.01em]",
          meta.pillClass,
        )}
      >
        {meta.label}
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{result.text}</span>
    </div>
  );
}

export function MemoryDiffSegments({
  segments,
  lineKind,
  onExpandElided,
}: {
  readonly segments: readonly CompactDiffSegment[];
  readonly lineKind?: PageEditGlimpse["kind"];
  readonly onExpandElided?: () => void;
}) {
  const wholeAdded = lineKind === "added";
  const wholeRemoved = lineKind === "removed";
  return segments.map((segment, at) => {
    if (segment.elided) {
      return (
        <button
          key={at}
          type="button"
          data-testid="memory-diff-elided-toggle"
          title={`展开省略的 ${segment.elidedChars ?? 0} 字原文`}
          aria-label={`Expand ${segment.elidedChars ?? 0} unchanged characters`}
          onClick={(event) => {
            event.stopPropagation();
            onExpandElided?.();
          }}
          className="mx-0.5 inline-flex cursor-pointer items-center rounded-[4px] bg-foreground/[0.07] px-1.5 py-0 align-baseline text-[11.5px] leading-[1.3] text-muted-foreground transition-colors hover:bg-foreground/[0.13] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
        >
          …
        </button>
      );
    }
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

/**
 * Readable diff line renderer for Flow Memory cards:
 * - Heavy rewrites (`replacedText`) show the clean updated text with the old paragraph folded behind a toggle.
 * - In-place `changed` lines elide long unchanged stretches with clickable `…` pills.
 * - Long standalone `removed` paragraphs fold into a single scannable disclosure row.
 */
export function MemoryDiffLine({ glimpse }: { readonly glimpse: PageEditGlimpse }) {
  const [expandedContext, setExpandedContext] = useState(false);
  const [showPrevious, setShowPrevious] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);

  const isHeavyRewrite = Boolean(glimpse.replacedText);
  const foldLongRemoved = useMemo(() => shouldFoldRemovedGlimpse(glimpse), [glimpse]);
  const compacted = useMemo(
    () => (glimpse.kind === "changed" && !isHeavyRewrite ? compactChangedSegments(glimpse.segments) : null),
    [glimpse.kind, glimpse.segments, isHeavyRewrite],
  );

  if (isHeavyRewrite && glimpse.replacedText) {
    const oldLength = [...glimpse.replacedText].length;
    return (
      <div className="mb-1.5" data-testid="memory-diff-rewrite">
        <p className={cn(MEMORY_DIFF_LINE_CLASS, "mb-0.5")} data-kind="added">
          <MemoryDiffSegments segments={glimpse.segments} lineKind="added" />
        </p>
        <div className="pl-[11px]">
          <button
            type="button"
            data-testid="memory-diff-replaced-toggle"
            aria-expanded={showPrevious}
            onClick={(event) => {
              event.stopPropagation();
              setShowPrevious((was) => !was);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] py-0.5 text-[11.5px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
          >
            <ChevronRight
              aria-hidden="true"
              className={cn("size-3 shrink-0 transition-transform duration-150", showPrevious && "rotate-90")}
            />
            <span>{showPrevious ? "收起原段" : `替换原段（${oldLength} 字）`}</span>
          </button>
          {showPrevious && (
            <p className={cn(MEMORY_DIFF_LINE_CLASS, "mt-0.5")} data-kind="removed" data-testid="memory-diff-replaced-body">
              <MemoryDiffSegments
                segments={[{ text: glimpse.replacedText, change: "removed" }]}
                lineKind="removed"
              />
            </p>
          )}
        </div>
      </div>
    );
  }

  if (foldLongRemoved) {
    const fullText = glimpsePlainText(glimpse.segments);
    const charCount = [...fullText].length;
    if (!showRemoved) {
      return (
        <div className="mb-1" data-testid="memory-diff-folded-removed">
          <button
            type="button"
            data-testid="memory-diff-removed-toggle"
            aria-expanded={false}
            onClick={(event) => {
              event.stopPropagation();
              setShowRemoved(true);
            }}
            className={cn(
              MEMORY_DIFF_LINE_CLASS,
              "flex w-full cursor-pointer items-center gap-1.5 text-left transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
            )}
            data-kind="removed"
          >
            <ChevronRight aria-hidden="true" className="size-3 shrink-0" />
            <span className="truncate line-through decoration-[oklch(0.44_0.155_24/0.7)]">
              {formatFoldedTextPreview(fullText, 44)}
            </span>
            <span className="ml-auto shrink-0 text-[11px] no-underline opacity-75">
              已删 {charCount} 字
            </span>
          </button>
        </div>
      );
    }
    return (
      <div className="mb-1" data-testid="memory-diff-folded-removed">
        <p className={cn(MEMORY_DIFF_LINE_CLASS, "mb-0.5")} data-kind="removed">
          <MemoryDiffSegments segments={glimpse.segments} lineKind="removed" />
        </p>
        <div className="pl-[11px]">
          <button
            type="button"
            data-testid="memory-diff-removed-toggle"
            aria-expanded={true}
            onClick={(event) => {
              event.stopPropagation();
              setShowRemoved(false);
            }}
            className="inline-flex cursor-pointer items-center gap-1 py-0.5 text-[11.5px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronRight aria-hidden="true" className="size-3 rotate-90" />
            <span>收起已删原段</span>
          </button>
        </div>
      </div>
    );
  }

  const hasElided = Boolean(compacted && compacted.elidedChars > 0);
  const shownSegments: readonly CompactDiffSegment[] = hasElided && !expandedContext
    ? compacted!.segments
    : glimpse.segments;

  return (
    <p className={MEMORY_DIFF_LINE_CLASS} data-kind={glimpse.kind}>
      <MemoryDiffSegments
        segments={shownSegments}
        lineKind={glimpse.kind}
        onExpandElided={hasElided ? () => setExpandedContext(true) : undefined}
      />
      {hasElided && expandedContext && (
        <button
          type="button"
          data-testid="memory-diff-collapse-context"
          onClick={(event) => {
            event.stopPropagation();
            setExpandedContext(false);
          }}
          className="ml-1.5 inline-flex cursor-pointer items-center rounded-[4px] bg-foreground/[0.06] px-1.5 py-0 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/[0.12] hover:text-foreground"
        >
          收起未改
        </button>
      )}
    </p>
  );
}
