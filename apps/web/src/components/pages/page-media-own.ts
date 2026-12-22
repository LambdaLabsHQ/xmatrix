import type { Node as DocNode } from "prosemirror-model";
import { PluginKey, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { pageSchema } from "@xmatrix/protocol/page-document";

/**
 * A file pasted or dropped into a page stays strictly in local L0 editor state
 * (a ProseMirror widget decoration whose position tracks edits via `tr.mapping`)
 * until hashing and upload succeed. Only after the Hub accepts the blob does
 * the page insert the real `xmatrix:page-media/<sha-256>.<ext>` node into L3
 * `Y.Doc`, so failed or abandoned uploads never pollute collaborative history.
 */
export interface PendingMediaPlaceholder {
  readonly id: string;
  readonly pos: number;
  readonly atEnd?: boolean;
  readonly name: string;
  readonly previewUrl: string;
  readonly video: boolean;
  readonly progress: number;
}

type PendingMediaMeta =
  | { readonly kind: "add"; readonly items: readonly PendingMediaPlaceholder[] }
  | { readonly kind: "progress"; readonly id: string; readonly progress: number }
  | { readonly kind: "remove"; readonly id: string };

/** One writer's preview of a file, shared by every paste of that file still showing it. */
export interface LocalMedia {
  url: string;
  progress: number | null;
  listeners: Set<() => void>;
  /** Pastes still drawing this preview. The blob goes when the last one lets go. */
  holders: number;
}

export const pageMediaOwnKey = new PluginKey<PendingMediaPlaceholder[]>("pageMediaOwn");

export function pageMediaOwnSpec() {
  return {
    init(): PendingMediaPlaceholder[] {
      return [];
    },
    apply(tr: Transaction, pending: PendingMediaPlaceholder[]): PendingMediaPlaceholder[] {
      const next = tr.docChanged
        ? pending.map((item) => ({
            ...item,
            pos: item.atEnd
              ? tr.doc.content.size
              : Math.max(0, Math.min(tr.mapping.map(item.pos, 1), tr.doc.content.size)),
          }))
        : pending;
      const meta = tr.getMeta(pageMediaOwnKey) as PendingMediaMeta | undefined;
      if (!meta) return next;
      if (meta.kind === "add") {
        return [...next, ...meta.items];
      }
      if (meta.kind === "progress") {
        return next.map((item) => (item.id === meta.id ? { ...item, progress: meta.progress } : item));
      }
      return next.filter((item) => item.id !== meta.id);
    },
  };
}

export function addPendingMediaPlaceholders(
  state: EditorState,
  items: readonly PendingMediaPlaceholder[],
): Transaction {
  return state.tr.setMeta(pageMediaOwnKey, { kind: "add", items } satisfies PendingMediaMeta);
}

export function updatePendingMediaProgress(
  state: EditorState,
  id: string,
  progress: number,
): Transaction {
  return state.tr.setMeta(pageMediaOwnKey, { kind: "progress", id, progress } satisfies PendingMediaMeta);
}

export function removePendingMediaPlaceholder(state: EditorState, id: string): Transaction {
  return state.tr.setMeta(pageMediaOwnKey, { kind: "remove", id } satisfies PendingMediaMeta);
}

export function attachRemovePendingMediaMeta(tr: Transaction, id: string): Transaction {
  return tr.setMeta(pageMediaOwnKey, { kind: "remove", id } satisfies PendingMediaMeta);
}

export function findPendingMediaPlaceholder(
  state: EditorState,
  id: string,
): PendingMediaPlaceholder | undefined {
  return (pageMediaOwnKey.getState(state) ?? []).find((item) => item.id === id);
}

export function buildPendingMediaDecorations(state: EditorState): DecorationSet {
  const pending = pageMediaOwnKey.getState(state) ?? [];
  if (pending.length === 0) return DecorationSet.empty;
  const widgets = pending.map((item) => {
    const pos = item.atEnd ? state.doc.content.size : Math.max(0, Math.min(item.pos, state.doc.content.size));
    return Decoration.widget(
      pos,
      () => {
        const frame = document.createElement("span");
        frame.className = "page-media";
        frame.contentEditable = "false";
        frame.dataset.testid = "page-media-pending";
        frame.dataset.uploading = String(item.progress);
        const el = item.video ? document.createElement("video") : document.createElement("img");
        el.src = item.previewUrl;
        if (el instanceof HTMLVideoElement) {
          el.muted = true;
          el.playsInline = true;
          el.preload = "metadata";
          if (item.name) el.title = item.name;
        } else {
          el.alt = item.name;
          el.draggable = false;
        }
        frame.append(el);
        return frame;
      },
      { side: 1, ignoreSelection: true, key: `pending-media:${item.id}:${item.progress}` },
    );
  });
  return DecorationSet.create(state.doc, widgets);
}

/** Keeps one preview per file. Another paste of the same file counts as another holder. */
export function retainPageMedia(local: Map<string, LocalMedia>, name: string, open: () => string): LocalMedia {
  let held = local.get(name);
  if (!held) {
    held = { url: open(), progress: 0, listeners: new Set(), holders: 0 };
    local.set(name, held);
  }
  held.holders += 1;
  return held;
}

function findFirstTitleHeading(doc: DocNode): { pos: number; end: number; index: number } | null {
  for (let index = 0, pos = 0; index < doc.childCount; pos += doc.child(index).nodeSize, index += 1) {
    const node = doc.child(index);
    if (node.type === pageSchema.nodes.heading && node.attrs.level === 1) {
      return { pos, end: pos + node.nodeSize, index };
    }
  }
  return null;
}

function targetsRange(span: { pos: number; end: number }, from: number, to: number): boolean {
  return from === to
    ? from >= span.pos && from < span.end
    : from < span.end && to > span.pos;
}

/**
 * Builds the ProseMirror transaction inserting pasted/dropped media nodes.
 * When the target lands inside the document's opening title `<h1>`, redirects
 * the media into a body paragraph directly below the title heading so raw
 * `![image.png](xmatrix:page-media/...)` syntax never becomes the page title.
 */
export function buildPageMediaInsertTransaction(
  state: EditorState,
  imageNodes: readonly DocNode[],
  at: number | null | "end",
): { tr: Transaction; range: { from: number; to: number } } {
  const insertedSize = imageNodes.reduce((sum, node) => sum + node.nodeSize, 0);
  if (at === "end") {
    const endPos = state.doc.content.size;
    const paragraph = pageSchema.nodes.paragraph.create(null, imageNodes);
    return {
      tr: state.tr.insert(endPos, paragraph),
      range: { from: endPos, to: endPos },
    };
  }
  const insertAt = at === null ? null : Math.min(at, state.doc.content.size);
  const targetFrom = insertAt ?? state.selection.from;
  const targetTo = insertAt ?? state.selection.to;
  const firstH1 = findFirstTitleHeading(state.doc);
  if (firstH1 && targetsRange(firstH1, targetFrom, targetTo)) {
    const nextChild = firstH1.index + 1 < state.doc.childCount ? state.doc.child(firstH1.index + 1) : null;
    if (nextChild && nextChild.type === pageSchema.nodes.paragraph && nextChild.content.size === 0) {
      const insidePos = firstH1.end + 1;
      const tr = state.tr.insert(insidePos, imageNodes);
      tr.setSelection(TextSelection.near(tr.doc.resolve(insidePos + insertedSize)));
      return { tr, range: { from: insidePos, to: insidePos } };
    }
    const insertPos = firstH1.end;
    const paragraph = pageSchema.nodes.paragraph.create(null, imageNodes);
    const tr = state.tr.insert(insertPos, paragraph);
    tr.setSelection(TextSelection.near(tr.doc.resolve(insertPos + 1 + insertedSize)));
    return { tr, range: { from: insertPos, to: insertPos } };
  }
  const tr = insertAt === null
    ? state.tr.replaceWith(state.selection.from, state.selection.to, imageNodes)
    : state.tr.insert(insertAt, imageNodes);
  const range = insertAt === null
    ? { from: state.selection.from, to: state.selection.to }
    : { from: insertAt, to: insertAt };
  return { tr, range };
}
