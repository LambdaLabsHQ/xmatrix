"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { EditorView } from "prosemirror-view";
import { carryPageDocKnown } from "@xmatrix/protocol/page-document";
import { faceOfPageAuthor, pageAuthorLabel, type PageBlame } from "@xmatrix/protocol";
import { BlockAuthorGutter } from "@/components/dashboard/block-author-gutter";
import type { BlockAuthorEntry } from "@/components/dashboard/block-author-gutter-model";
import type { Node as DocNode } from "prosemirror-model";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { blameDoc, blameOf, pageAuthorKey, type BlameDoc } from "./page-blame-model";

/** Where a page reads who wrote it. */
export interface PageBlameSource {
  /** The blame of the page's newest revision; the caller keeps it while that revision is the head. */
  read: () => Promise<PageBlame>;
  /** That revision. */
  head: number | null;
}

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

/** How long the head stays put before reading its authors again. */
const HEAD_SETTLE_MS = 2_000;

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

interface PageGutterBlock {
  readonly pos: number;
  readonly authors: readonly BlockAuthorEntry[];
  readonly timestamp: string | null;
  readonly compactTimeLabel: string | null;
  readonly meta: string | null;
}

const GUTTER_AVATAR_PX = 20;

/** Computes vertical top offset inside a top-level block so the 20px avatar centers on line 1. */
function measureFirstLineAvatarOffset(dom: HTMLElement): number {
  const style = window.getComputedStyle(dom);
  const paddingTop = Number.parseFloat(style.paddingTop) || 0;
  const parsedLineHeight = Number.parseFloat(style.lineHeight);
  const fontSize = Number.parseFloat(style.fontSize) || 15;
  const lineHeight = Number.isFinite(parsedLineHeight) ? parsedLineHeight : fontSize * 1.65;
  return Math.max(0, Math.round(paddingTop + (lineHeight - GUTTER_AVATAR_PX) / 2));
}

/**
 * Unified hover-revealed left-margin author & time gutter for Pages (matching Channels):
 * stays pure blank paper at rest and reveals crisp full-color left-aligned author avatar(s)
 * and compact relative time in the left margin when hovering a top-level block.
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
      const newest = summary.writers[0]!;
      entries.push({
        pos: offset,
        authors,
        timestamp: newest.at,
        compactTimeLabel: formatRelativeAge(newest.at),
        meta: summary.writing ? "being written" : null,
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
        const firstLineOffset = measureFirstLineAvatarOffset(dom);
        nextTops.set(item.pos, Math.round(rect.top - frameRect.top + firstLineOffset));
      }
      setLayout((prev) => {
        if (prev.availableLeftPx === availableLeftPx && prev.tops.size === nextTops.size) {
          let unchanged = true;
          for (const [pos, top] of nextTops) {
            if (prev.tops.get(pos) !== top) {
              unchanged = false;
              break;
            }
          }
          if (unchanged) return prev;
        }
        return { availableLeftPx, tops: nextTops };
      });
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };
    const sizes = new ResizeObserver(schedule);
    sizes.observe(view.dom);
    sizes.observe(box);
    const article = box.closest("article");
    if (article) sizes.observe(article);
    measure();
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      sizes.disconnect();
    };
  }, [blocks, frame, view]);

  useEffect(() => {
    const box = frame.current;
    if (!box || blocks.length === 0) return;
    let rafId = 0;
    let pendingPoint: { readonly left: number; readonly top: number; readonly target: EventTarget | null } | null = null;
    const flushHover = () => {
      rafId = 0;
      const point = pendingPoint;
      pendingPoint = null;
      if (!point || view.isDestroyed) return;
      if (point.target instanceof Element && point.target.closest('[data-testid="block-author-gutter"]')) {
        return;
      }
      if (!(point.target instanceof Node) || !view.dom.contains(point.target)) {
        setHoveredPos(null);
        return;
      }
      const at = view.posAtCoords({ left: point.left, top: point.top });
      if (!at) return;
      const $pos = view.state.doc.resolve(at.pos);
      const topLevelPos = $pos.depth >= 1 ? $pos.before(1) : null;
      setHoveredPos((prev) => (prev === topLevelPos ? prev : topLevelPos));
    };
    const onMove = (event: MouseEvent) => {
      pendingPoint = { left: event.clientX, top: event.clientY, target: event.target };
      if (!rafId) rafId = window.requestAnimationFrame(flushHover);
    };
    const onLeave = () => {
      pendingPoint = null;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setHoveredPos(null);
    };
    box.addEventListener("mousemove", onMove, { passive: true });
    box.addEventListener("mouseleave", onLeave);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      box.removeEventListener("mousemove", onMove);
      box.removeEventListener("mouseleave", onLeave);
    };
  }, [blocks.length, frame, view]);

  if (blocks.length === 0 || layout.availableLeftPx < 44) return null;
  const gutterLayout = layout.availableLeftPx >= 116 ? "inline" : "stacked";
  const showTime = layout.availableLeftPx >= 48;
  const stackedSlotPx = Math.min(layout.availableLeftPx, 56);

  return (
    <div data-testid="page-author-gutter-layer" className="pointer-events-none absolute inset-0 z-10">
      {blocks.map((item) => {
        const top = layout.tops.get(item.pos);
        if (top === undefined) return null;
        const revealed = hoveredPos === item.pos;
        return (
          <BlockAuthorGutter
            key={item.pos}
            authors={item.authors}
            revealed={revealed}
            timestamp={item.timestamp}
            compactTimeLabel={item.compactTimeLabel}
            meta={item.meta}
            showTime={showTime}
            layout={gutterLayout}
            style={
              gutterLayout === "stacked"
                ? { top, right: "100%", width: stackedSlotPx }
                : { top, right: "100%", paddingRight: 16 }
            }
            className={gutterLayout === "stacked" ? "inline-flex absolute box-border" : "inline-flex absolute box-content"}
          />
        );
      })}
    </div>
  );
}
