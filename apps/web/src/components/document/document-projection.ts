import { MESSAGE_BODY_ATTRIBUTE } from "../dashboard/selection-discussion";
import { FOREIGN_EDITOR_UI_SELECTOR } from "./editor-foreign-ui";

/** Text coordinates in the rendered document. They must never index the
 * Markdown of a containing reference, even if both offsets fit. */
export interface ProjectionPoint {
  readonly offset: number;
  readonly placement: number;
  readonly snapshot: string;
}

interface TextRun {
  readonly node: Text;
  readonly start: number;
  readonly end: number;
  readonly placement: number;
}

const ROOT = "[data-document-source]";
const NON_PROSE = [
  "input", "textarea", "select", "button", "[role=button]", "[role=dialog]",
  "[hidden]", "[aria-hidden=true]", "[data-local-human-cursor]", ".ProseMirror-widget",
  "[data-working-cursor-flag]", "[data-external-working-cursor]",
].join(",");

export function isProjectedProse(el: Element) {
  const source = el.closest(ROOT);
  if (!source || el.closest(NON_PROSE)) return false;
  const foreign = el.closest(FOREIGN_EDITOR_UI_SELECTOR);
  return !foreign || !source.contains(foreign);
}

export function projectsDocument(row: HTMLElement) {
  return !!row.querySelector("[data-memory-embed]");
}

export function documentProjection(row: HTMLElement) {
  const host = row.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`) ?? row;
  const doc = host.ownerDocument;
  const sources = [host, ...host.querySelectorAll<HTMLElement>(ROOT)];
  const walker = doc.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  const runs: TextRun[] = [];
  let text = "";
  let paragraph: Element | null = null;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const el = node.parentElement;
    if (!el || !node.length || el.closest(NON_PROSE)) continue;
    const source = el.closest<HTMLElement>(ROOT);
    if (source ? !isProjectedProse(el) : el.closest(FOREIGN_EDITOR_UI_SELECTOR)) continue;
    const placement = source ? sources.indexOf(source) : 0;
    if (placement < 0) continue;
    const parent = el.closest("p,li,pre,h1,h2,h3,h4,h5,h6,td,th,blockquote") ?? source ?? host;
    if (paragraph && (parent !== paragraph || placement !== runs.at(-1)?.placement)) {
      text += "\n\n";
    }
    paragraph = parent;
    const start = text.length;
    // A reference chip and its separating space are UI, not part of the excerpt.
    text += node.nextSibling instanceof Element && node.nextSibling.querySelector("[data-page-id]")
      ? node.data.trimEnd() : node.data;
    runs.push({ node, start, end: text.length, placement });
  }
  const snapshot = JSON.stringify([text, sources.slice(1).map(source => [
    source.dataset.documentSource, source.dataset.documentRevision, source.closest("[data-block-id]")?.getAttribute("data-block-id"),
  ])]);

  const point = (node: Node, offset: number): ProjectionPoint | null => {
    const run = runs.find(entry => entry.node === node);
    return run ? { offset: Math.min(run.end, run.start + offset), placement: run.placement, snapshot } : null;
  };
  const at = (x: number, y: number) => {
    const browser = doc as Document & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    };
    const caret = browser.caretPositionFromPoint?.(x, y);
    if (caret) return point(caret.offsetNode, caret.offset);
    const range = doc.caretRangeFromPoint?.(x, y);
    return range ? point(range.startContainer, range.startOffset) : null;
  };
  const ranges = (from: number, to: number) => runs.flatMap(run => {
    const start = Math.max(from, run.start);
    const end = Math.min(to, run.end);
    if (start >= end) return [];
    const range = doc.createRange();
    range.setStart(run.node, start - run.start);
    range.setEnd(run.node, end - run.start);
    return [range];
  });
  return { text, snapshot, at, point, ranges };
}
