import type { DocumentFragmentRange } from "./document-range";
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
    source.dataset.documentSource, source.dataset.documentSection, source.dataset.documentRevision, source.closest("[data-block-id]")?.getAttribute("data-block-id"),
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
  // Map source offsets back through the same host text runs used for selection.
  // Never search the embedded document for a repeated word in the host.
  function flowRanges(body: string, from: number, to: number): Range[] {
    const result: Range[] = [];
    let next = 0;
    for (const run of runs) {
      if (run.placement !== 0) continue;
      const piece = text.slice(run.start, run.end);
      if (!piece) continue;
      const offset = body.indexOf(piece, next);
      if (offset < 0 || (offset !== next && body.indexOf(piece, offset + 1) !== -1)) continue;
      next = offset + piece.length;
      const lo = Math.max(from, offset);
      const hi = Math.min(to, next);
      if (lo < hi) result.push(...ranges(run.start + lo - offset, run.start + hi - offset));
    }
    return result;
  }
  function fragments(blockId: string, body: string, from: number, to: number): DocumentFragmentRange[] | null {
    const result: DocumentFragmentRange[] = [];
    let next = 0;
    for (let i = 0; i < runs.length;) {
      const first = runs[i++]!;
      let last = first;
      while (i < runs.length && runs[i]!.placement === first.placement) last = runs[i++]!;
      const value = text.slice(first.start, last.end);
      const begin = Math.max(first.start, from) - first.start;
      const end = Math.min(last.end, to) - first.start;
      if (!value || end <= begin) continue;
      if (first.placement === 0) {
        const offset = body.indexOf(value, next);
        // Ambiguous occurrences and formatted text require a source map.
        if (offset < 0 || body.indexOf(value, offset + 1) >= 0) return null;
        result.push({ kind: "flow", blockId, body, from: offset + begin, to: offset + end });
        next = offset + value.length;
      } else {
        const meta = sources[first.placement]!.dataset;
        const sourceStart = Number(meta.documentStart);
        const revision = Number(meta.documentRevision);
        if (!meta.documentSource || !meta.documentSpace
          || !Number.isSafeInteger(sourceStart) || !Number.isSafeInteger(revision)
          || value.length !== Number(meta.documentLength)) return null;
        result.push({
          kind: "page", readOnly: meta.coeditableBlock !== "true", pageId: meta.documentSource, spaceId: meta.documentSpace, revision,
          section: meta.documentSection || undefined,
          occurrence: sources.slice(1, first.placement).filter(other =>
            other.dataset.documentSource === meta.documentSource && other.dataset.documentSection === meta.documentSection).length,
          hostBlockId: blockId, hostBody: body, placementId: blockId + "/" + first.placement, sourceStart, body: value, from: begin, to: end,
        });
      }
    }
    return result;
  }
  const edge = (offset: number, forward: boolean) => {
    // Paragraph breaks are structural. Skip their synthetic characters
    // together when moving the keyboard selection between text runs.
    const run = forward ? runs.find(item => item.end >= offset) : runs.slice().reverse().find(item => item.start <= offset);
    if (!run) return null;
    return { placement: run.placement, offset: Math.min(run.end, Math.max(run.start, offset)), snapshot };
  };
  return { text, snapshot, at, point, edge, ranges, flowRanges, fragments };
}
