"use client";

import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { PageDiffJsonNode, PageRichDiffEntry } from "@xmatrix/protocol";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import { RICH_MESSAGE_CLASS_NAME } from "./row-frames";
import { NonOperationalMentions } from "./mention-read-chip";
import { pageJsonToReadonlyHast } from "./page-doc-hast";
import { renderPageHastToReact } from "./page-doc-react-renderer";
import {
  clipRichDiffPreviewDoc,
  compactRichDiffDoc,
  formatFoldedTextPreview,
  shouldFoldRemovedRichDiff,
} from "./memory-diff-model";

/** Full changes inherit Flow prose. Clipped previews clamp tightly to 1-2 lines. */
const MEMORY_DIFF_LINE_CLASS =
  "app-page-edit-line app-memory-rich-diff relative min-w-0 mb-1.5 last:mb-0 pl-2.5 " +
  "before:content-[''] before:absolute before:left-0 before:top-[0.22em] before:bottom-[0.22em] before:w-[2px] before:rounded-full " +
  "before:bg-[var(--m-ink-attention,var(--accent))] data-[kind=added]:before:bg-[oklch(0.51_0.12_148)] " +
  "data-[kind=removed]:before:bg-[oklch(0.53_0.175_24)] data-[kind=removed]:text-muted-foreground " +
  "data-[memory-clamp]:line-clamp-2 " +
  "data-[clipped]:mt-0 data-[clipped]:mb-0.5 data-[clipped]:text-[13px] data-[clipped]:leading-[1.45] " +
  "data-[clipped]:[&_p]:mt-0 data-[clipped]:[&_p]:inline data-[clipped]:[&_p]:whitespace-normal";

const MEMORY_DIFF_PROSE_CLASS = cn(
  RICH_MESSAGE_CLASS_NAME,
  // Diff-specific table row and replaced-cell cues.
  "[&_tr[data-change=added]]:bg-[oklch(0.62_0.14_148/0.09)] dark:[&_tr[data-change=added]]:bg-[oklch(0.62_0.14_148/0.15)]",
  "[&_tr[data-change=removed]]:bg-[oklch(0.58_0.17_24/0.08)] dark:[&_tr[data-change=removed]]:bg-[oklch(0.58_0.17_24/0.14)] [&_tr[data-change=removed]]:text-[oklch(0.42_0.12_24)] dark:[&_tr[data-change=removed]]:text-[oklch(0.76_0.11_24)] [&_tr[data-change=removed]]:line-through",
  "[&_td[data-change=added]]:bg-[oklch(0.62_0.14_148/0.10)] [&_th[data-change=added]]:bg-[oklch(0.62_0.14_148/0.10)]",
  "[&_td[data-change=removed]]:bg-[oklch(0.58_0.17_24/0.09)] [&_td[data-change=removed]]:line-through [&_th[data-change=removed]]:bg-[oklch(0.58_0.17_24/0.09)] [&_th[data-change=removed]]:line-through",
  "[&_td[data-change=replaced]>del]:block [&_th[data-change=replaced]>del]:block",
);

const REMOVED_TEXTBLOCK_TYPES = new Set(["paragraph", "heading", "table_cell", "table_header"]);

const wholeRemovedDocCache = new WeakMap<PageDiffJsonNode, PageDiffJsonNode>();

/** Marks every inline child of whole-removed textblocks with `deleted` so semantic `<del>` renders cleanly. */
function markWholeRemovedDoc(doc: PageDiffJsonNode): PageDiffJsonNode {
  const cached = wholeRemovedDocCache.get(doc);
  if (cached) return cached;
  const walk = (node: PageDiffJsonNode): PageDiffJsonNode => {
    if (!node.content?.length) return node;
    if (REMOVED_TEXTBLOCK_TYPES.has(node.type)) {
      return {
        ...node,
        content: node.content.map((child) => {
          if (child.marks?.some((mark) => mark.type === "deleted")) return child;
          return { ...child, marks: [{ type: "deleted" as const }, ...(child.marks ?? [])] };
        }),
      };
    }
    return { ...node, content: node.content.map(walk) };
  };
  const marked = walk(doc);
  wholeRemovedDocCache.set(doc, marked);
  return marked;
}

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
      className={cn("app-page-edit-stat inline-flex flex-none items-center gap-1 text-[11px] font-semibold tabular-nums", className)}
      aria-label={`${added} lines added, ${removed} taken out`}
    >
      {added > 0 && (
        <span
          data-kind="added"
          className="inline-flex items-center rounded-[4px] bg-[oklch(0.62_0.14_148/0.14)] px-1 py-[1px] leading-none text-[oklch(0.34_0.12_148)] dark:bg-[oklch(0.62_0.14_148/0.22)] dark:text-[oklch(0.84_0.11_148)]"
        >
          +{added}
        </span>
      )}
      {removed > 0 && (
        <span
          data-kind="removed"
          className="inline-flex items-center rounded-[4px] bg-[oklch(0.58_0.17_24/0.12)] px-1 py-[1px] leading-none text-[oklch(0.45_0.165_24)] dark:bg-[oklch(0.58_0.17_24/0.22)] dark:text-[oklch(0.80_0.13_24)]"
        >
          −{removed}
        </span>
      )}
    </span>
  );
}

function RichDiffDocContent({
  doc,
  wholeRemoved = false,
  onExpandElided,
}: {
  readonly doc: PageDiffJsonNode;
  readonly wholeRemoved?: boolean;
  readonly onExpandElided?: () => void;
}) {
  const zh = useReaderLocale() === "zh";
  const hast = useMemo(() => {
    const target = wholeRemoved ? markWholeRemovedDoc(doc) : doc;
    return pageJsonToReadonlyHast(target);
  }, [doc, wholeRemoved]);

  return (
    <NonOperationalMentions>
      {renderPageHastToReact(hast, {
        diffMode: true,
        allowExternalMedia: false,
        wholeRemoved,
        renderDiffElided: (chars) => {
          const expandLabel = zh ? `展开省略的 ${chars} 字原文` : `Expand ${chars} unchanged characters`;
          return (
            <button
              type="button"
              data-testid="memory-diff-elided-toggle"
              title={expandLabel}
              aria-label={expandLabel}
              onClick={(event) => {
                event.stopPropagation();
                onExpandElided?.();
              }}
              className="mx-0.5 inline-flex cursor-pointer items-center rounded-[4px] bg-foreground/[0.07] px-1.5 py-0 align-baseline text-[11.5px] leading-[1.3] text-muted-foreground transition-colors hover:bg-foreground/[0.13] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
            >
              …
            </button>
          );
        },
      })}
    </NonOperationalMentions>
  );
}

/**
 * Compact clipped rich-text diff preview used inside folded `PageEditCard` rows:
 * preserves bold, inline code, links, `<ins>`, `<del>`, and `page:` chips while clamping
 * tightly to 1-2 lines so bullet lists and long paragraphs never expand into multi-line walls.
 */
export function MemoryRichDiffPreviewLine({
  entry,
  clampLines = 1,
  editable = false,
  onClick,
}: {
  readonly entry: PageRichDiffEntry;
  readonly clampLines?: 1 | 2;
  readonly editable?: boolean;
  readonly onClick?: () => void;
}) {
  const clippedDoc = useMemo(() => clipRichDiffPreviewDoc(entry.doc), [entry.doc]);
  const visualKind = entry.replacedDoc ? "added" : entry.kind;
  const clickable = editable && visualKind !== "removed" && Boolean(onClick);
  return (
    <div
      className={cn(
        MEMORY_DIFF_PROSE_CLASS,
        MEMORY_DIFF_LINE_CLASS,
        clickable && "[@media(hover:hover)]:cursor-text",
      )}
      data-kind={visualKind}
      data-clipped=""
      onClick={clickable ? (event) => {
        if (event.target instanceof Element && event.target.closest("a, button")) return;
        event.stopPropagation();
        onClick?.();
      } : undefined}
    >
      <div className={clampLines === 2 ? "line-clamp-2" : "line-clamp-1"}>
        <RichDiffDocContent doc={clippedDoc} wholeRemoved={visualKind === "removed"} />
      </div>
    </div>
  );
}

/**
 * Rich-text diff block renderer for Flow Memory cards:
 * - Preserves full `pageSchema` typography (bold, inline code, links, lists, headings, tables,
 *   blockquotes, code blocks, `page:`/`channel:` chips) via the single shared HAST renderer.
 * - Heavy rewrites (`replacedDoc`) show the clean rich-text updated block with the rich-text
 *   previous version folded behind a toggle (`替换原段（N 字）`).
 * - In-place `changed` blocks elide long unchanged stretches with clickable `…` pills without
 *   splitting code spans, links, or references.
 * - Long standalone `removed` blocks fold into a single scannable disclosure row and unfold
 *   into full rich text.
 */
export function MemoryRichDiffBlock({
  entry,
  entryIndex,
  editable = false,
  compact = false,
}: {
  readonly entry: PageRichDiffEntry;
  readonly entryIndex?: number;
  readonly editable?: boolean;
  readonly compact?: boolean;
}) {
  const zh = useReaderLocale() === "zh";
  const [expandedContext, setExpandedContext] = useState(false);
  const [showPrevious, setShowPrevious] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);

  const isHeavyRewrite = Boolean(entry.replacedDoc);
  const foldLongRemoved = useMemo(() => shouldFoldRemovedRichDiff(entry), [entry]);
  const compacted = useMemo(
    () => (entry.kind === "changed" && !isHeavyRewrite ? compactRichDiffDoc(entry.doc) : null),
    [entry.doc, entry.kind, isHeavyRewrite],
  );

  // A scrolling table or code block has its own layout and can't be line-clamped.
  // Use the same inline excerpt as a folded edit card until the reader expands it.
  const clamp = compact && !expandedContext;
  const blockType = entry.doc.content?.[0]?.type;
  const excerpt = clamp && (blockType === "table" || blockType === "code_block")
    ? clipRichDiffPreviewDoc(entry.doc)
    : null;
  const clampMode = clamp ? (excerpt ? "excerpt" : "lines") : undefined;

  if (isHeavyRewrite && entry.replacedDoc) {
    const oldLength = [...(entry.replacedPlainText ?? "")].length;
    return (
      <div className="mb-2" data-testid="memory-diff-rewrite">
        <div
          className={cn(
            MEMORY_DIFF_LINE_CLASS,
            MEMORY_DIFF_PROSE_CLASS,
            "mb-1",
            editable && "[@media(hover:hover)]:cursor-text",
          )}
          data-kind="added"
          data-memory-clamp={clampMode}
          data-memory-diff-editable={editable ? "true" : undefined}
          data-memory-diff-entry-index={editable && entryIndex !== undefined ? String(entryIndex) : undefined}
        >
          <RichDiffDocContent doc={excerpt ?? entry.doc} />
        </div>
        <div className="pl-3" data-inline-edit-bypass="true">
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
            <span>
              {showPrevious
                ? (zh ? "收起原段" : "Hide original")
                : (zh ? `替换原段（${oldLength} 字）` : `Replaced original (${oldLength} chars)`)}
            </span>
          </button>
          {showPrevious && (
            <div
              className={cn(MEMORY_DIFF_LINE_CLASS, MEMORY_DIFF_PROSE_CLASS, "mt-1")}
              data-kind="removed"
              data-testid="memory-diff-replaced-body"
            >
              <RichDiffDocContent doc={entry.replacedDoc} wholeRemoved />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (foldLongRemoved) {
    const charCount = [...entry.plainText].length;
    if (!showRemoved) {
      return (
        <div className="mb-1.5" data-testid="memory-diff-folded-removed" data-inline-edit-bypass="true">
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
              {formatFoldedTextPreview(entry.plainText, 44)}
            </span>
            <span className="ml-auto shrink-0 text-[11px] no-underline opacity-75">
              {zh ? `已删 ${charCount} 字` : `Removed ${charCount} chars`}
            </span>
          </button>
        </div>
      );
    }
    return (
      <div className="mb-1.5" data-testid="memory-diff-folded-removed" data-inline-edit-bypass="true">
        <div
          className={cn(MEMORY_DIFF_LINE_CLASS, MEMORY_DIFF_PROSE_CLASS, "mb-1")}
          data-kind="removed"
        >
          <RichDiffDocContent doc={entry.doc} wholeRemoved />
        </div>
        <div className="pl-3">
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
            <span>{zh ? "收起已删原段" : "Hide removed block"}</span>
          </button>
        </div>
      </div>
    );
  }

  const hasElided = Boolean(compacted && compacted.elidedChars > 0);
  const shownDoc = hasElided && !expandedContext ? compacted!.doc : entry.doc;

  const isLiveBlock = entry.kind !== "removed";
  return (
    <div
      className={cn(
        MEMORY_DIFF_LINE_CLASS,
        MEMORY_DIFF_PROSE_CLASS,
        editable && isLiveBlock && "[@media(hover:hover)]:cursor-text",
      )}
      data-kind={entry.kind}
      data-memory-clamp={clampMode}
      data-memory-diff-editable={editable && isLiveBlock ? "true" : undefined}
      data-memory-diff-entry-index={editable && isLiveBlock && entryIndex !== undefined ? String(entryIndex) : undefined}
      data-inline-edit-bypass={!isLiveBlock ? "true" : undefined}
    >
      <RichDiffDocContent
        doc={excerpt ?? shownDoc}
        wholeRemoved={entry.kind === "removed"}
        onExpandElided={hasElided ? () => setExpandedContext(true) : undefined}
      />
      {hasElided && expandedContext && (
        <div className="mt-1">
          <button
            type="button"
            data-testid="memory-diff-collapse-context"
            onClick={(event) => {
              event.stopPropagation();
              setExpandedContext(false);
            }}
            className="inline-flex cursor-pointer items-center rounded-[4px] bg-foreground/[0.06] px-1.5 py-0 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/[0.12] hover:text-foreground"
          >
            {zh ? "收起未改" : "Collapse unchanged"}
          </button>
        </div>
      )}
    </div>
  );
}
