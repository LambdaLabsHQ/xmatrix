"use client";

/**
 * ⌘F / Ctrl+F inside a desktop Flow finds in that live document, matching
 * Memory's PageFind: one flat warm-paper slip anchored at the top-right of
 * the 52px band, every match highlighted in-place with CSS Custom Highlights,
 * Enter / Shift+Enter stepping through them, Esc closing. Because a Flow can
 * have older unloaded history, the slip also offers a one-click jump into
 * sidebar deep search scoped to `#this-channel`.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { SearchGlyph } from "@/components/ui/search-glyph";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { cn } from "@/lib/utils";
import { documentFindPlacement } from "./workspace-search-panel";
import { pageFindFirstFrom, pageFindMatches, pageFindStep } from "../pages/page-find-model";

const MATCHES = "page-find";
const CURRENT = "page-find-current";
const WIDTH = 430;
const BLOCK = "p, h1, h2, h3, h4, h5, h6, li, td, th, pre, blockquote, figcaption, [data-message-id]";
const SKIP_SELECTOR = "[aria-hidden='true'], button, [data-flow-find-ignore='true'], .app-composer, [data-testid='document-tail-trigger']";

type Found = { ranges: Range[]; tops: number[] };

function findInFlow(scope: HTMLElement, query: string): Found {
  const nodes: Array<{ node: Text; start: number }> = [];
  let text = "";
  let block: Element | null = null;
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement;
    if (!parent || !node.data || parent.closest(SKIP_SELECTOR)) continue;
    const owner = parent.closest(BLOCK) ?? scope;
    if (owner !== block && text) text += "\n";
    block = owner;
    nodes.push({ node, start: text.length });
    text += node.data;
  }
  if (nodes.length === 0) return { ranges: [], tops: [] };
  const at = (offset: number, end: boolean) => {
    let low = 0;
    let high = nodes.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (nodes[middle]!.start < offset || (!end && nodes[middle]!.start === offset)) low = middle;
      else high = middle - 1;
    }
    const { node, start } = nodes[low]!;
    return { node, offset: Math.min(offset - start, node.data.length) };
  };
  const ranges: Range[] = [];
  const tops: number[] = [];
  for (const [from, to] of pageFindMatches(text, query)) {
    const start = at(from, false);
    const end = at(to, true);
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    ranges.push(range);
    tops.push(range.getBoundingClientRect().top);
  }
  return { ranges, tops };
}

function paint(found: Found, current: number) {
  if (typeof CSS === "undefined" || !("highlights" in CSS) || typeof Highlight === "undefined") return;
  CSS.highlights.set(MATCHES, new Highlight(...found.ranges.filter((_, index) => index !== current)));
  const range = found.ranges[current];
  if (range) CSS.highlights.set(CURRENT, new Highlight(range));
  else CSS.highlights.delete(CURRENT);
}

function unpaint() {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  CSS.highlights.delete(MATCHES);
  CSS.highlights.delete(CURRENT);
}

function reveal(scroller: HTMLElement, range: Range) {
  const box = range.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  if (box.top >= view.top + 48 && box.bottom <= view.bottom - 24) return;
  scroller.scrollTo({ top: scroller.scrollTop + box.top - view.top - view.height / 3 });
}

function resolveFlowScroller(scope: HTMLElement | null): HTMLElement | null {
  if (!scope) return null;
  if (scope.classList.contains("app-message-timeline")) return scope;
  return scope.querySelector<HTMLElement>(".app-message-timeline")
    ?? scope.closest<HTMLElement>(".app-message-surface")?.querySelector<HTMLElement>(".app-message-timeline")
    ?? scope;
}

export function FlowFind({
  scope,
  channelId,
  enabled = true,
  onSearchOlder,
}: {
  scope: RefObject<HTMLElement | null>;
  channelId: string | null;
  enabled?: boolean;
  onSearchOlder?: (query: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(0);
  const [count, setCount] = useState(0);
  const [placement, setPlacement] = useState<{ top: number; right: number; width: number; row: number; column: number } | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const found = useRef<Found>({ ranges: [], tops: [] });
  const currentRef = useRef(0);

  // Close cleanly when switching Flows or disabling.
  useEffect(() => {
    setOpen(false);
    setQuery("");
  }, [channelId, enabled]);

  // Desktop Flow owns ⌘F / Ctrl+F on window capture (same precedence as PageFind).
  useEffect(() => {
    if (!enabled) return undefined;
    const keydown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "f") return;
      const scroller = resolveFlowScroller(scope.current);
      if (!scroller || scroller.getClientRects().length === 0) return;
      event.preventDefault();
      setOpen(true);
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener("keydown", keydown, true);
    return () => window.removeEventListener("keydown", keydown, true);
  }, [enabled, scope]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
  }, []);

  useEffect(() => {
    const scroller = resolveFlowScroller(scope.current);
    if (!open || !scroller) return undefined;
    let frame = 0;
    const run = (fresh: boolean) => {
      frame = 0;
      found.current = findInFlow(scroller, query);
      const total = found.current.ranges.length;
      const next = fresh ? pageFindFirstFrom(found.current.tops, scroller.getBoundingClientRect().top)
        : Math.min(currentRef.current, Math.max(0, total - 1));
      currentRef.current = next;
      setCount(total);
      setCurrent(next);
      paint(found.current, next);
      const range = found.current.ranges[next];
      if (fresh && range) reveal(scroller, range);
    };
    run(true);
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(() => run(false));
    });
    observer.observe(scroller, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      unpaint();
    };
  }, [open, query, scope]);

  const step = useCallback((direction: 1 | -1) => {
    const scroller = resolveFlowScroller(scope.current);
    const total = found.current.ranges.length;
    if (!scroller || total === 0) return;
    const next = pageFindStep(currentRef.current, total, direction);
    currentRef.current = next;
    setCurrent(next);
    paint(found.current, next);
    reveal(scroller, found.current.ranges[next]!);
  }, [scope]);

  const triggerSearchOlder = useCallback(() => {
    if (!onSearchOlder) return;
    const currentQuery = query.trim();
    close();
    onSearchOlder(currentQuery);
  }, [close, onSearchOlder, query]);

  useLayoutEffect(() => {
    if (!open) {
      setPlacement(null);
      return undefined;
    }
    const place = () => {
      setPlacement(documentFindPlacement({ width: window.innerWidth, height: window.innerHeight }, WIDTH));
    };
    place();
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
    };
  }, [open]);

  const placed = placement !== null;
  useEffect(() => {
    if (placed) input.current?.focus();
  }, [placed]);

  if (!open || typeof document === "undefined") return null;
  const status = !query.trim() ? "" : count === 0 ? "No matches" : `${current + 1} of ${count}`;
  return createPortal(
    <div className="xmatrix-app app-search-overlay app-page-find bg-transparent! p-0! [-webkit-app-region:no-drag] pointer-events-none fixed inset-0 z-[var(--z-popover)]">
      <div
        className={cn("app-search-panel-frame fixed! pointer-events-auto flex", !placement && "invisible")}
        style={placement ? {
          top: placement.top,
          right: placement.right,
          width: placement.width,
          "--app-search-panel-row": `${placement.row}px`,
          "--app-search-panel-column": `${placement.column}px`,
        } as React.CSSProperties : undefined}
      >
        <PaperPopover
          role="search"
          aria-label="Find in flow"
          className="app-search-panel [-webkit-app-region:no-drag] rounded-[8px] animate-[app-search-panel-in_160ms_ease-out_both] motion-reduce:animate-none flex w-full flex-col text-foreground"
          style={placement ? { transformOrigin: `calc(100% - ${placement.column}px) ${placement.row / 2}px` } : undefined}
        >
          <div className="app-search-panel-field flex h-[var(--app-search-panel-row)] shrink-0 items-center gap-2 pl-3 pr-1.5">
            <SearchGlyph className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={input}
              type="text"
              value={query}
              placeholder="Find in flow"
              aria-label="Find in flow"
              data-testid="flow-find-input"
              className="app-search-panel-input min-w-0 flex-1 placeholder:text-muted-foreground"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (isImeKeyDown(event.nativeEvent)) return;
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && onSearchOlder) {
                  event.preventDefault();
                  triggerSearchOlder();
                  return;
                }
                if (event.key === "Enter") {
                  event.preventDefault();
                  step(event.shiftKey ? -1 : 1);
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  event.nativeEvent.stopImmediatePropagation();
                  close();
                }
              }}
            />
            {status && (
              <span
                className="app-page-find-count shrink-0 text-xs tabular-nums text-muted-foreground"
                aria-live="polite"
                data-testid="flow-find-count"
              >
                {status}
              </span>
            )}
            {onSearchOlder && (
              <button
                type="button"
                data-testid="flow-find-search-older"
                title="Search full channel history in sidebar"
                onClick={triggerSearchOlder}
                className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-[oklch(0.42_0.012_238/0.08)] hover:text-foreground"
              >
                All history
              </button>
            )}
            <span className="flex shrink-0 items-center">
              <button
                type="button"
                aria-label="Previous match"
                title="Previous (Shift+Enter)"
                disabled={count === 0}
                onClick={() => step(-1)}
                className="app-search-panel-close flex size-7 items-center justify-center rounded-[6px] text-muted-foreground [@media(hover:hover)]:hover:bg-[oklch(0.42_0.012_238/0.07)] [@media(hover:hover)]:hover:text-foreground disabled:opacity-40"
              >
                <ChevronUp className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Next match"
                title="Next (Enter)"
                disabled={count === 0}
                onClick={() => step(1)}
                className="app-search-panel-close flex size-7 items-center justify-center rounded-[6px] text-muted-foreground [@media(hover:hover)]:hover:bg-[oklch(0.42_0.012_238/0.07)] [@media(hover:hover)]:hover:text-foreground disabled:opacity-40"
              >
                <ChevronDown className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Close find"
                title="Close (Esc)"
                onClick={close}
                className="app-search-panel-close flex size-7 items-center justify-center rounded-[6px] text-muted-foreground [@media(hover:hover)]:hover:bg-[oklch(0.42_0.012_238/0.07)] [@media(hover:hover)]:hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </span>
          </div>
        </PaperPopover>
      </div>
    </div>,
    document.body,
  );
}
