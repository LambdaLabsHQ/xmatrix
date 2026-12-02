"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { EditorView } from "prosemirror-view";
import { carryPageDocKnown } from "@xmatrix/protocol/page-document";
import { faceOfPageAuthor, pageAuthorLabel, type PageAuthor, type PageBlame } from "@xmatrix/protocol";
import { BlockAuthorGutter } from "@/components/dashboard/block-author-gutter";
import {
  shouldShowBlockGutter,
  type BlockAuthorEntry,
} from "@/components/dashboard/block-author-gutter-model";
import { Face } from "@/components/dashboard/face";
import type { Node as DocNode } from "prosemirror-model";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { cn } from "@/lib/utils";
import { MARGIN_ITEM } from "./page-margin";
import { blameDoc, blameOf, pageAuthorKey, pageWriters, type BlameDoc, type BlameSummary, type BlameWriter } from "./page-blame-model";

/** Where a page reads who wrote it. */
export interface PageBlameSource {
  /** The blame of the page's newest revision; the caller keeps it while that revision is the head. */
  read: () => Promise<PageBlame>;
  /** That revision. */
  head: number | null;
}

/** How long the pointer rests on a paragraph before its writers show beside it. */
const HOVER_MS = 600;

const docs = new WeakMap<PageBlame, BlameDoc>();
const carriedTo = new WeakMap<BlameDoc, WeakMap<DocNode, Int32Array>>();

/** The blame of the newest revision, carried to the page as it is now. */
function carriedBlame(blame: PageBlame, now: DocNode): { base: BlameDoc; carried: Int32Array } {
  let base = docs.get(blame);
  if (!base) docs.set(blame, base = blameDoc(blame));
  let byDoc = carriedTo.get(base);
  if (!byDoc) carriedTo.set(base, byDoc = new WeakMap());
  let carried = byDoc.get(now);
  if (!carried) byDoc.set(now, carried = carryPageDocKnown(base.doc, base.known, now));
  return { base, carried };
}

/** Who wrote `from`..`to` of the page as it is now. */
function summarize(blame: PageBlame, now: DocNode, from: number, to: number): BlameSummary {
  const { base, carried } = carriedBlame(blame, now);
  return blameOf(base, carried, now, from, to);
}

/** The height of a paragraph's byline in the margin. */
const BYLINE_HEIGHT = 20;

/** Whether a card, pill or edge card in the margin stands across `top`..`bottom` of the view. */
function marginTaken(top: number, bottom: number): boolean {
  return [...document.querySelectorAll(MARGIN_ITEM)].some((item) => {
    const box = item.getBoundingClientRect();
    return box.height > 0 && box.top < bottom && box.bottom > top;
  });
}

/** A paragraph's writers, placed beside its first line. */
interface Shown {
  top: number;
  summary: BlameSummary;
}

function names(writers: readonly BlameWriter[]): string {
  const shown = writers.slice(0, 2).map((writer) => pageAuthorLabel(writer.author));
  return writers.length > 2 ? `${shown.join(", ")} +${writers.length - 2}` : shown.join(", ");
}

function exactTime(at: string): string {
  return new Date(at).toLocaleString(undefined, { month: "long", day: "numeric", year: "numeric", hour: "numeric",
    minute: "2-digit" });
}

/** A writer's face: a person's own picture, an Agent's vendor mark (protocol faces.ts). */
function WriterFace({ author }: { author: PageAuthor }) {
  return <Face of={faceOfPageAuthor(author)} size="xs" shape="circle" glass={false} className="shrink-0" />;
}

/** One line of who wrote it: their names, and when the newest of them wrote. */
function Byline({ summary }: { summary: BlameSummary }) {
  const newest = summary.writers[0];
  if (!newest) return <span>Being written now</span>;
  return (
    <>
      <span className="flex shrink-0 -space-x-1.5">
        {summary.writers.slice(0, 2).map((writer) => <WriterFace key={`${writer.author.kind}:${writer.author.id}`} author={writer.author} />)}
      </span>
      <span className="truncate font-medium text-foreground">{names(summary.writers)}</span>
      <span aria-hidden="true">·</span>
      <time dateTime={newest.at} title={exactTime(newest.at)} className="shrink-0">
        {formatRelativeAge(newest.at) ?? exactTime(newest.at)}</time>
      {summary.writing && <><span aria-hidden="true">·</span><span className="shrink-0">being written</span></>}
    </>
  );
}

/** Resting the pointer on a paragraph shows who wrote it and when in the margin. */
export function PageBlameLayer({ view, frame, source, inMargin }: {
  view: RefObject<EditorView | null>;
  /** The element the editor and its overlays are placed in. */
  frame: RefObject<HTMLElement | null>;
  source: PageBlameSource;
  /** The page has a margin beside it, where a paragraph's writers show. */
  inMargin: boolean;
}) {
  const [hovered, setHovered] = useState<Shown | null>(null);
  const blame = useRef<PageBlame | null>(null);
  const reader = useRef(source);
  reader.current = source;

  /** The writers of `from`..`to`, once the page's blame is read; null when it cannot be. */
  const writersOf = useCallback(async (from: number, to: number): Promise<BlameSummary | null> => {
    try {
      blame.current = await reader.current.read();
    } catch {
      return null;
    }
    const current = view.current;
    if (!current || !blame.current) return null;
    return summarize(blame.current, current.state.doc, from, to);
  }, [view]);

  // A paragraph the pointer rests on.
  useEffect(() => {
    const element = frame.current;
    if (!element || !inMargin) return;
    let timer = 0;
    let block: { from: number; to: number } | null = null;
    let moveFrame = 0;
    let pendingEvent: MouseEvent | null = null;
    const clear = () => {
      window.clearTimeout(timer);
      if (moveFrame) {
        window.cancelAnimationFrame(moveFrame);
        moveFrame = 0;
      }
      pendingEvent = null;
      block = null;
      setHovered(null);
    };
    const processMove = () => {
      moveFrame = 0;
      const event = pendingEvent;
      pendingEvent = null;
      if (!event) return;
      const current = view.current;
      if (!current || !current.state.selection.empty || !(event.target instanceof Node) || !current.dom.contains(event.target)) {
        if (block) clear();
        return;
      }
      const at = current.posAtCoords({ left: event.clientX, top: event.clientY });
      const $pos = at ? current.state.doc.resolve(at.pos) : null;
      if (!$pos || !$pos.parent.isTextblock || $pos.parent.type.spec.code || !$pos.parent.textContent.trim()) {
        if (block) clear();
        return;
      }
      const from = $pos.start();
      const to = $pos.end();
      if (block?.from === from && block.to === to) return;
      clear();
      block = { from, to };
      timer = window.setTimeout(() => {
        const box = element.getBoundingClientRect();
        const first = current.coordsAtPos(from, 1);
        // The margin's cards are what the reader came to it for: the byline does not draw over them.
        if (marginTaken(first.top, first.top + BYLINE_HEIGHT)) return;
        void writersOf(from, to).then((summary) => {
          if (block?.from === from && block.to === to && summary) setHovered({ top: first.top - box.top, summary });
        });
      }, HOVER_MS);
    };
    const move = (event: MouseEvent) => {
      pendingEvent = event;
      if (!moveFrame) moveFrame = window.requestAnimationFrame(processMove);
    };
    document.addEventListener("selectionchange", clear);
    element.addEventListener("mousemove", move);
    element.addEventListener("mouseleave", clear);
    return () => {
      window.clearTimeout(timer);
      if (moveFrame) window.cancelAnimationFrame(moveFrame);
      document.removeEventListener("selectionchange", clear);
      element.removeEventListener("mousemove", move);
      element.removeEventListener("mouseleave", clear);
    };
  }, [frame, inMargin, view, writersOf]);

  return hovered && (
    <div className="pointer-events-none absolute z-20 flex w-80 items-center gap-1.5 text-[12.5px] text-muted-foreground"
      style={{ left: "calc(100% + 1.5rem)", top: hovered.top }} data-testid="page-blame-line">
      <Byline summary={hovered.summary} />
    </div>
  );
}

/** How far below the title the byline stands; the title's bottom margin keeps the room (page-document.css). */
const BYLINE_GAP = 12;
/** How long the head stays put before the byline reads its authors again. */
const HEAD_SETTLE_MS = 2_000;
/** The CSS highlight that marks the words of the author the reader points at. */
const AUTHOR_HIGHLIGHT = "page-author";

/** A DOM range over `from`..`to` of the editor's document. */
function domRange(view: EditorView, from: number, to: number): Range | null {
  try {
    const start = view.domAtPos(from);
    const end = view.domAtPos(to);
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    return range;
  } catch {
    return null;
  }
}

/** Shared blame reader: fetches immediately on first head, then settles briefly during rapid co-writing bursts. */
function useSettledPageBlame(source: PageBlameSource, view: EditorView): PageBlame | null {
  const [blame, setBlame] = useState<PageBlame | null>(null);
  const reader = useRef(source);
  reader.current = source;
  const head = source.head;
  const shownOnce = useRef(false);
  useEffect(() => {
    let live = true;
    const read = () => void reader.current.read().then((next) => {
      if (!live || typeof next?.body !== "string") return;
      shownOnce.current = true;
      setBlame(next);
    }).catch(() => undefined);
    const timer = window.setTimeout(read, shownOnce.current ? HEAD_SETTLE_MS : 0);
    return () => { live = false; window.clearTimeout(timer); };
  }, [head, view]);
  return blame;
}

/**
 * The page's byline (pages-live-document.md §3.2): under its title, each author whose words stand in the page,
 * by face and name, most words first. Pointing at one marks their words in the text; an author writing now breathes.
 */
export function PageByline({ view, doc, frame, source, writing }: {
  view: EditorView;
  /** The immutable document on screen; a saved revision alone cannot identify its current positions. */
  doc: DocNode;
  frame: RefObject<HTMLElement | null>;
  source: PageBlameSource;
  /** Whether an author is changing the page now. */
  writing: (author: PageAuthor) => boolean;
}) {
  const blame = useSettledPageBlame(source, view);
  const [pointedAt, setPointedAt] = useState<PageAuthor | null>(null);
  const [top, setTop] = useState<number | null>(null);
  const writers = useMemo(() => {
    if (!blame) return [];
    const { base, carried } = carriedBlame(blame, doc);
    return pageWriters(base, carried, doc);
  }, [blame, doc]);

  // It stands under the title, wherever the title's lines end: the document's first top-level h1, or the
  // "Untitled" drawn above a document without one.
  useEffect(() => {
    const current = view;
    const box = frame.current;
    if (!box) return;
    let title: Element | null = null;
    const place = () => {
      const first = current.dom.querySelector(":scope > h1");
      if (first !== title) {
        if (title) sizes.unobserve(title);
        title = first;
        if (title) sizes.observe(title);
      }
      setTop(title ? title.getBoundingClientRect().bottom - box.getBoundingClientRect().top + BYLINE_GAP : null);
    };
    const sizes = new ResizeObserver(place);
    const children = new MutationObserver(place);
    sizes.observe(current.dom);
    children.observe(current.dom, { childList: true });
    place();
    return () => { sizes.disconnect(); children.disconnect(); };
  }, [frame, view]);

  // Keep only the pointed-at identity. Its ranges belong to this exact document,
  // including while another editor moves or removes the words under the pointer.
  useEffect(() => {
    if (typeof CSS === "undefined" || !("highlights" in CSS) || typeof Highlight === "undefined") return;
    const writer = pointedAt && writers.find(({ author }) => pageAuthorKey(author) === pageAuthorKey(pointedAt));
    if (!writer) return;
    const ranges = writer.ranges.map((range) => domRange(view, range.from, range.to)).filter((range) => range !== null);
    // Register alongside the browser-only highlight: the development CSS parser cannot parse ::highlight.
    const style = document.createElement("style");
    style.textContent = `::highlight(${AUTHOR_HIGHLIGHT}) { background-color: color-mix(in oklab, var(--primary) 16%, transparent); }`;
    document.head.append(style);
    CSS.highlights.set(AUTHOR_HIGHLIGHT, new Highlight(...ranges));
    return () => { CSS.highlights.delete(AUTHOR_HIGHLIGHT); style.remove(); };
  }, [pointedAt, view, writers]);

  if (top === null || writers.length === 0) return null;
  return (
    <div className="page-byline absolute left-0 flex max-w-full items-center overflow-hidden" style={{ top }}
      data-testid="page-byline" aria-label="Written by">
      {writers.map((writer, index) => (
        <span key={pageAuthorKey(writer.author)} className="flex shrink-0 items-center"
          onMouseEnter={() => setPointedAt(writer.author)} onMouseLeave={() => setPointedAt(null)}>
          {index > 0 && <span aria-hidden="true" className="page-byline-rule mx-[14px] h-[14px] w-px bg-[color-mix(in_oklab,var(--foreground)_18%,transparent)]" />}
          <Face of={faceOfPageAuthor(writer.author)} size="xs" shape="circle" glass={false}
            className={writing(writer.author)
              ? "page-byline-writing rounded-full after:pointer-events-none after:absolute after:-inset-[3px] after:animate-[page-byline-breathe_1.8s_ease-in-out_infinite] after:rounded-[inherit] after:border-[3px] after:border-[color-mix(in_oklab,var(--primary)_24%,transparent)] after:content-[''] motion-reduce:after:animate-none motion-reduce:after:transform-none motion-reduce:after:opacity-100"
              : "rounded-full"} />
          <span className="ml-1.5 text-[13px] font-medium text-foreground">{pageAuthorLabel(writer.author)}</span>
        </span>
      ))}
    </div>
  );
}

interface PageGutterBlock {
  readonly pos: number;
  readonly authors: readonly BlockAuthorEntry[];
  readonly visible: boolean;
  readonly timestamp: string | null;
  readonly compactTimeLabel: string | null;
  readonly meta: string | null;
  readonly isHeading: boolean;
}

/**
 * Unified left-margin author & time gutter for Pages (matching Channels' Option B no-rail layout):
 * renders quiet overlapping 20px author avatars + compact time whenever a top-level block's author
 * set changes, leaving consecutive same-author paragraphs pure blank paper until hovered.
 */
export function PageAuthorGutterLayer({ view, doc, frame, source }: {
  view: EditorView;
  doc: DocNode;
  frame: RefObject<HTMLElement | null>;
  source: PageBlameSource;
}) {
  const blame = useSettledPageBlame(source, view);
  const [layout, setLayout] = useState<{ readonly availableLeftPx: number; readonly tops: ReadonlyMap<number, number> }>({
    availableLeftPx: 0,
    tops: new Map(),
  });
  const [hoveredPos, setHoveredPos] = useState<number | null>(null);

  const blocks = useMemo<PageGutterBlock[]>(() => {
    if (!blame) return [];
    const { base, carried } = carriedBlame(blame, doc);
    const entries: PageGutterBlock[] = [];
    let skippedTitle = false;
    let previousAuthors: readonly BlockAuthorEntry[] | null = null;
    doc.forEach((node, offset) => {
      const isLeadingTitle = !skippedTitle && node.type.name === "heading" && node.attrs.level === 1;
      if (isLeadingTitle) {
        skippedTitle = true;
        return;
      }
      if (!node.textContent.trim()) return;
      const summary = blameOf(base, carried, doc, offset, offset + node.nodeSize);
      if (summary.writers.length === 0) return;
      const authors: BlockAuthorEntry[] = summary.writers.map((writer) => ({
        key: pageAuthorKey(writer.author),
        name: pageAuthorLabel(writer.author),
        face: faceOfPageAuthor(writer.author),
        timestamp: writer.at,
      }));
      const visible = shouldShowBlockGutter(authors, previousAuthors);
      previousAuthors = authors;
      const newest = summary.writers[0]!;
      entries.push({
        pos: offset,
        authors,
        visible,
        timestamp: newest.at,
        compactTimeLabel: formatRelativeAge(newest.at),
        meta: summary.writing ? "being written" : null,
        isHeading: node.type.name === "heading",
      });
    });
    return entries;
  }, [blame, doc]);

  useEffect(() => {
    const box = frame.current;
    if (!box || blocks.length === 0) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const frameRect = box.getBoundingClientRect();
      const article = box.closest("article");
      const containerLeft = article ? article.getBoundingClientRect().left : 0;
      const availableLeftPx = Math.max(0, Math.floor(frameRect.left - containerLeft));
      const nextTops = new Map<number, number>();
      for (const item of blocks) {
        const dom = view.nodeDOM(item.pos);
        if (!(dom instanceof HTMLElement)) continue;
        const rect = dom.getBoundingClientRect();
        if (rect.height <= 0) continue;
        // Align 20px avatar cleanly with the first line of prose or heading.
        const firstLineOffset = item.isHeading ? 5 : 2;
        nextTops.set(item.pos, Math.round(rect.top - frameRect.top + firstLineOffset));
      }
      setLayout({ availableLeftPx, tops: nextTops });
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };
    const sizes = new ResizeObserver(schedule);
    sizes.observe(view.dom);
    sizes.observe(box);
    const article = box.closest("article");
    if (article) sizes.observe(article);
    const mutations = new MutationObserver(schedule);
    mutations.observe(view.dom, { childList: true, subtree: true });
    measure();
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      sizes.disconnect();
      mutations.disconnect();
    };
  }, [blocks, frame, view]);

  useEffect(() => {
    const box = frame.current;
    if (!box || blocks.length === 0) return;
    const onMove = (event: MouseEvent) => {
      if (!(event.target instanceof Node) || !view.dom.contains(event.target)) {
        setHoveredPos((prev) => (prev === null ? null : null));
        return;
      }
      const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
      if (!at) return;
      const $pos = view.state.doc.resolve(at.pos);
      const topLevelPos = $pos.depth >= 1 ? $pos.before(1) : null;
      setHoveredPos((prev) => (prev === topLevelPos ? prev : topLevelPos));
    };
    const onLeave = () => setHoveredPos(null);
    box.addEventListener("mousemove", onMove);
    box.addEventListener("mouseleave", onLeave);
    return () => {
      box.removeEventListener("mousemove", onMove);
      box.removeEventListener("mouseleave", onLeave);
    };
  }, [blocks.length, frame, view]);

  if (blocks.length === 0 || layout.availableLeftPx < 36) return null;
  const gutterLayout = layout.availableLeftPx >= 116 ? "inline" : "stacked";
  const allowTime = layout.availableLeftPx >= 44;
  const gapPx = gutterLayout === "inline" ? 14 : 10;
  const visibleTops = blocks
    .filter((item) => item.visible)
    .map((item) => layout.tops.get(item.pos))
    .filter((top): top is number => top !== undefined);

  return (
    <div data-testid="page-author-gutter-layer" className="pointer-events-none absolute inset-0 z-10">
      {blocks.map((item) => {
        const top = layout.tops.get(item.pos);
        if (top === undefined) return null;
        const revealedByHover = !item.visible && hoveredPos === item.pos;
        const nextVisibleTop = visibleTops.find((candidate) => candidate > top);
        const stackedHasRoom = nextVisibleTop === undefined || nextVisibleTop - top >= 38;
        const showTime = allowTime && (gutterLayout === "inline" || stackedHasRoom);
        return (
          <BlockAuthorGutter
            key={item.pos}
            authors={item.authors}
            visible={item.visible}
            timestamp={item.timestamp}
            compactTimeLabel={item.compactTimeLabel}
            meta={item.meta}
            showTime={showTime}
            layout={gutterLayout}
            style={{ top, right: `calc(100% + ${gapPx}px)` }}
            className={cn(
              "pointer-events-auto inline-flex absolute",
              revealedByHover && "opacity-100!",
            )}
          />
        );
      })}
    </div>
  );
}
