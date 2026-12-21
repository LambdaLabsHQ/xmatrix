import type { TreeEdit } from "@xmatrix/db";
import { pageSchema } from "@xmatrix/protocol/page-document";
import * as Y from "yjs";

interface Run { readonly client: number; readonly clock: number; readonly size: number }
interface TextNode { readonly pos: number; readonly text: string; readonly runs: Run[] }
interface Identity {
  text: Map<Y.XmlText, TextNode>;
  elements: Map<Y.XmlElement, { path: number[]; parent: Y.XmlFragment }>;
}

/** Freeze item IDs at the same instant as the body. A deleted item is no longer
 * visible in the next snapshot, even if its neighbour has identical spelling.
 * Walk runs, never one relative-position lookup per character. */
export function liveIdentity(fragment: Y.XmlFragment): Identity {
  const nodes: Identity = { text: new Map(), elements: new Map() };
  let pos = 0;
  function walk(parent: Y.XmlFragment, path: number[]) {
    for (const [index, child] of parent.toArray().entries()) {
      if (child instanceof Y.XmlText) {
        const runs: Run[] = [];
        for (let item = child._start; item; item = item.right) {
          if (!item.deleted && item.countable) runs.push({ client: item.id.client, clock: item.id.clock, size: item.length });
        }
        const text = child.toDelta().map((op: { insert: string }) => op.insert).join("");
        nodes.text.set(child, { pos, text, runs });
        pos += child.length;
      } else if (child instanceof Y.XmlElement) {
        const address = [...path, index];
        nodes.elements.set(child, { path: address, parent });
        pos++;
        if (!pageSchema.nodes[child.nodeName]?.isLeaf) {
          walk(child, address);
          pos++;
        }
      }
    }
  }
  walk(fragment, []);
  return nodes;
}

/** Yjs retains order for surviving items. Intersect each client's clock
 * intervals, including runs that split when a mark or insertion is added. */
function editsBetween(old: TextNode, current: TextNode): TreeEdit[] {
  const byClient = new Map<number, (Run & { offset: number })[]>();
  let offset = 0;
  for (const run of old.runs) {
    const list = byClient.get(run.client) ?? [];
    list.push({ ...run, offset });
    byClient.set(run.client, list);
    offset += run.size;
  }
  for (const list of byClient.values()) list.sort((a, b) => a.clock - b.clock);
  const edits: TreeEdit[] = [];
  let from = 0;
  let next = 0;
  function gap(to: number, end: number) {
    if (from === to && next === end) return;
    edits.push({ from: old.pos + from, to: old.pos + to,
      expected: old.text.slice(from, to), insert: current.text.slice(next, end) });
  }
  offset = 0;
  for (const run of current.runs) {
    const list = byClient.get(run.client) ?? [];
    let low = 0;
    let high = list.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      const candidate = list[mid]!;
      if (candidate.clock + candidate.size <= run.clock) low = mid + 1;
      else high = mid;
    }
    for (let i = low; i < list.length; i++) {
      const prev = list[i]!;
      if (prev.clock >= run.clock + run.size) break;
      const start = Math.max(prev.clock, run.clock);
      const size = Math.min(prev.clock + prev.size, run.clock + run.size) - start;
      const to = prev.offset + start - prev.clock;
      const end = offset + start - run.clock;
      gap(to, end);
      from = to + size;
      next = end + size;
    }
    offset += run.size;
  }
  gap(old.text.length, current.text.length);
  return edits;
}

/** This capability never crosses the public request boundary. Only the
 * server session that observed both item sets can supply operation evidence. */
export class LiveDocumentEdits {
  readonly edits: TreeEdit[] = [];
  constructor(before: Identity | undefined, after: Identity) {
    if (!before) return;
    // Only report the highest deleted/inserted subtree. Paths refer to the
    // original tree for removals and the committed tree for insertions.
    const missing = (base: Identity, next: Identity) => {
      const paths: number[][] = [];
      for (const [node, { path, parent }] of base.elements) {
        if (!next.elements.has(node) && (path.length === 1 || next.elements.has(parent as Y.XmlElement))) {
          paths.push(path);
        }
      }
      return paths;
    };
    const removed = missing(before, after);
    const added = missing(after, before);
    if (removed.length || added.length) this.edits.push({ removed, added });
    for (const [node, old] of before.text) {
      const current = after.text.get(node);
      if (current) this.edits.push(...editsBetween(old, current));
    }
  }
}
