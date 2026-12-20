import { mapRawRangeToRendered } from "./working-cursor-state";

/** Locate a Markdown boundary in resting prose without mounting an editor. */
export function restingMarkdownPoint(prose: HTMLElement, body: string, rawOffset: number, side: "start" | "end") {
  const text = prose.textContent ?? "";
  const offset = side === "start"
    ? mapRawRangeToRendered(body, text, rawOffset, body.length).start
    : mapRawRangeToRendered(body, text, 0, rawOffset).end;
  const doc = prose.ownerDocument;
  const walker = doc.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
  let base = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const end = base + node.length;
    if (offset < end || (side === "end" && end === offset) || end === text.length) {
      return { node, offset: offset - base };
    }
    base = end;
  }
}
