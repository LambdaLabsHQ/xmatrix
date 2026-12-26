import { FOREIGN_EDITOR_UI_SELECTOR } from "@/components/document/editor-foreign-ui";
import { mapRawRangeToRendered } from "./working-cursor-state";

export const RESTING_NON_PROSE_SELECTOR = [
  FOREIGN_EDITOR_UI_SELECTOR,
  "[data-working-cursor-strip]",
  "[data-local-human-cursor]",
  "[data-inline-edit-bypass='true']",
  "[data-resting-code-action]",
  "[data-resting-mermaid-canvas]",
  "[data-resting-mermaid-error]",
  ".message-code-language",
  "[aria-hidden='true']",
  "[hidden]",
  "button",
  "input",
  "textarea",
  "select",
  "[role='button']",
  "[role='dialog']",
  "[role='alertdialog']",
  ".ProseMirror-widget",
].join(", ");

export interface RestingProseTextRun {
  readonly node: Text;
  readonly start: number;
  readonly end: number;
}

function isExcludedProseAncestor(root: HTMLElement, el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur && cur !== root) {
    if (cur.matches?.(RESTING_NON_PROSE_SELECTOR)) return true;
    cur = cur.parentElement;
  }
  return false;
}

/** Collect visible prose text runs inside `root`, skipping working cursors and foreign UI chrome. */
export function collectRestingProseRuns(root: HTMLElement): {
  readonly text: string;
  readonly runs: readonly RestingProseTextRun[];
} {
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const runs: RestingProseTextRun[] = [];
  let text = "";
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (!node.length || isExcludedProseAncestor(root, node.parentElement)) continue;
    const start = text.length;
    text += node.data;
    runs.push({ node, start, end: text.length });
  }
  return { text, runs };
}

/** Clip a DOM Range strictly to prose text nodes inside `root`, excluding working cursors and widgets. */
export function clipRangeToProseTextNodes(root: HTMLElement, boundary: Range): Range[] {
  const doc = root.ownerDocument;
  const { runs } = collectRestingProseRuns(root);
  const out: Range[] = [];
  for (const run of runs) {
    const len = run.node.length;
    if (len === 0) continue;
    const endCmp = boundary.comparePoint(run.node, len);
    if (endCmp < 0) continue;
    const startCmp = boundary.comparePoint(run.node, 0);
    if (startCmp > 0) break;
    const lo = boundary.startContainer === run.node ? boundary.startOffset : 0;
    const hi = boundary.endContainer === run.node ? boundary.endOffset : len;
    if (lo >= hi) continue;
    const r = doc.createRange();
    r.setStart(run.node, lo);
    r.setEnd(run.node, hi);
    out.push(r);
  }
  return out;
}

/** Locate a Markdown boundary in resting prose without mounting an editor. */
export function restingMarkdownPoint(prose: HTMLElement, body: string, rawOffset: number, side: "start" | "end") {
  const { text, runs } = collectRestingProseRuns(prose);
  if (runs.length === 0) return undefined;
  const offset = side === "start"
    ? mapRawRangeToRendered(body, text, rawOffset, body.length).start
    : mapRawRangeToRendered(body, text, 0, rawOffset).end;
  for (const run of runs) {
    if (offset < run.end || (side === "end" && run.end === offset) || run.end === text.length) {
      return { node: run.node, offset: Math.max(0, Math.min(run.node.length, offset - run.start)) };
    }
  }
}

/** Build per-text-node prose highlight ranges for a raw Markdown slice in resting DOM. */
export function restingProseHighlightRanges(
  prose: HTMLElement,
  body: string,
  rawStart: number,
  rawEnd: number,
): Range[] {
  if (rawEnd <= rawStart) return [];
  const { text, runs } = collectRestingProseRuns(prose);
  if (runs.length === 0) return [];
  const mapped = mapRawRangeToRendered(body, text, rawStart, rawEnd);
  if (mapped.end <= mapped.start) return [];
  const doc = prose.ownerDocument;
  const out: Range[] = [];
  for (const run of runs) {
    const lo = Math.max(mapped.start, run.start);
    const hi = Math.min(mapped.end, run.end);
    if (lo >= hi) continue;
    const r = doc.createRange();
    r.setStart(run.node, lo - run.start);
    r.setEnd(run.node, hi - run.start);
    out.push(r);
  }
  return out;
}
