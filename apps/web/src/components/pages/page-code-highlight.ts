import { pageSchema } from "@xmatrix/protocol/page-document";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import {
  highlightCode,
  highlightRuns,
  loadedHighlighter,
  loadHighlighter,
  type CodeInkRun,
} from "../dashboard/code-highlight";

/**
 * A page's code blocks take the same syntax inks as a code block in a conversation (code-highlight.ts): the
 * editor draws them as decorations over the text, and the static page paints its drawn code once.
 */

/** A fence's info string is its language and then any meta; the language is its first word. */
function fenceLanguage(info: unknown): string {
  return String(info ?? "").trim().split(/\s+/)[0] ?? "";
}

function rangeHasCodeBlock(doc: DocNode, from: number, to: number): boolean {
  let found = false;
  const clampedFrom = Math.max(0, Math.min(from, doc.content.size));
  const clampedTo = Math.max(clampedFrom, Math.min(to, doc.content.size));
  const $from = doc.resolve(clampedFrom);
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type === pageSchema.nodes.code_block) return true;
  }
  doc.nodesBetween(clampedFrom, clampedTo, (node) => {
    if (found || node.type === pageSchema.nodes.code_block) found = true;
    return !found && !node.isTextblock;
  });
  return found;
}

function hasCode(doc: DocNode): boolean {
  return rangeHasCodeBlock(doc, 0, doc.content.size);
}

const key = new PluginKey<DecorationSet>("page-code-highlight");
// Nodes are immutable and shared between versions of the page, so a block that did not change keeps its runs.
const runsOf = new WeakMap<DocNode, CodeInkRun[] | null>();
// Bounded content-keyed LRU avoids re-running highlight.js across remounts, Flow switches, and Yjs hydration.
const MAX_CODE_RUNS_CACHE = 512;
const MAX_CACHED_CODE_CHARS = 32_768;
const runsByContent = new Map<string, CodeInkRun[] | null>();

function drawCode(doc: DocNode): DecorationSet {
  const hljs = loadedHighlighter();
  if (!hljs) return DecorationSet.empty;
  const drawn: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type !== pageSchema.nodes.code_block) return !node.isTextblock;
    let runs = runsOf.get(node);
    if (runs === undefined) {
      const text = node.textContent;
      const lang = fenceLanguage(node.attrs.language);
      const canCacheByContent = text.length <= MAX_CACHED_CODE_CHARS;
      const cacheKey = canCacheByContent ? `${lang}\u0000${text}` : "";
      if (canCacheByContent) {
        const hit = runsByContent.get(cacheKey);
        if (hit !== undefined) {
          runsByContent.delete(cacheKey);
          runsByContent.set(cacheKey, hit);
          runs = hit;
        }
      }
      if (runs === undefined) {
        runs = highlightRuns(hljs, text, lang);
        if (canCacheByContent) {
          if (runsByContent.size >= MAX_CODE_RUNS_CACHE) {
            const oldestKey = runsByContent.keys().next().value;
            if (oldestKey !== undefined) runsByContent.delete(oldestKey);
          }
          runsByContent.set(cacheKey, runs);
        }
      }
      runsOf.set(node, runs);
    }
    for (const run of runs ?? []) drawn.push(Decoration.inline(pos + 1 + run.from, pos + 1 + run.to, { class: run.className }));
    return false;
  });
  return DecorationSet.create(doc, drawn);
}

function transactionTouchesCodeBlock(
  tr: import("prosemirror-state").Transaction,
  oldDoc: DocNode,
  newDoc: DocNode,
): boolean {
  let stepDoc = oldDoc;
  for (let index = 0; index < tr.steps.length; index += 1) {
    const step = tr.steps[index]!;
    const map = tr.mapping.maps[index]!;
    let touched = false;
    let sawRange = false;
    map.forEach((oldStart, oldEnd, newStart, newEnd) => {
      sawRange = true;
      if (touched) return;
      if (rangeHasCodeBlock(stepDoc, oldStart, oldEnd)) {
        touched = true;
        return;
      }
      const nextDoc = index + 1 < tr.docs.length ? tr.docs[index + 1]! : newDoc;
      if (rangeHasCodeBlock(nextDoc, newStart, newEnd)) touched = true;
    });
    if (touched) return true;
    stepDoc = index + 1 < tr.docs.length ? tr.docs[index + 1]! : newDoc;
    // Steps that don't report ranges via map.forEach (e.g. attr/mark steps) fall back to full check.
    if (!sawRange && step) {
      const json = step.toJSON() as { pos?: number };
      if (typeof json.pos === "number" && rangeHasCodeBlock(newDoc, json.pos, json.pos + 1)) return true;
    }
  }
  return false;
}

export function codeHighlight(): Plugin {
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: (_config, state) => drawCode(state.doc),
      apply: (tr, set, previous, state) => {
        if (tr.getMeta(key)) return drawCode(state.doc);
        if (!tr.docChanged) return set;
        if (!loadedHighlighter()) return DecorationSet.empty;
        if (!transactionTouchesCodeBlock(tr, previous.doc, state.doc)) {
          return set.map(tr.mapping, state.doc);
        }
        return drawCode(state.doc);
      },
    },
    props: { decorations: (state) => key.getState(state) },
    // highlight.js loads the first time the page holds a code block, then the blocks take their inks.
    view: (view) => {
      let live = true;
      const load = (prevDoc?: DocNode) => {
        if (loadedHighlighter()) return;
        if (prevDoc && prevDoc === view.state.doc) return;
        if (!hasCode(view.state.doc)) return;
        void loadHighlighter().then(() => {
          if (live) view.dispatch(view.state.tr.setMeta(key, true));
        });
      };
      load();
      return { update: (_view, prevState) => load(prevState.doc), destroy: () => { live = false; } };
    },
  });
}

/** Paints the code blocks a static page drew (page-document-render.ts). */
export function highlightDrawnCode(root: HTMLElement): void {
  const blocks = [...root.querySelectorAll<HTMLElement>("pre > code")];
  if (!blocks.length) return;
  const paint = () => {
    const hljs = loadedHighlighter();
    if (!hljs) return;
    for (const code of blocks) {
      const html = highlightCode(hljs, code.textContent ?? "", fenceLanguage(code.parentElement?.dataset.language));
      if (html !== null) code.innerHTML = html;
    }
  };
  if (loadedHighlighter()) paint();
  else void loadHighlighter().then(paint);
}
