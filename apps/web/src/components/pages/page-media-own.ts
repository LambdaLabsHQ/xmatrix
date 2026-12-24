import type { Node as DocNode } from "prosemirror-model";
import { PluginKey, Selection, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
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
      const meta = tr.getMeta(pageMediaOwnKey) as PendingMediaMeta | undefined;
      // Keep pending media before text typed immediately after paste (`assoc = -1`),
      // while letting remaining concurrent uploads advance past a just-committed image (`assoc = 1`).
      const assoc = meta?.kind === "remove" ? 1 : -1;
      const next = tr.docChanged
        ? pending.map((item) => ({
            ...item,
            pos: item.atEnd
              ? tr.doc.content.size
              : Math.max(0, Math.min(tr.mapping.map(item.pos, assoc), tr.doc.content.size)),
          }))
        : pending;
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
  selectionPos?: number,
): Transaction {
  const tr = state.tr.setMeta(pageMediaOwnKey, { kind: "add", items } satisfies PendingMediaMeta);
  if (selectionPos !== undefined) {
    const clamped = Math.max(0, Math.min(selectionPos, tr.doc.content.size));
    tr.setSelection(TextSelection.near(tr.doc.resolve(clamped), 1)).scrollIntoView();
  }
  return tr;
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
      // `side: -1` places the uploading preview before the caret at `pos` so the
      // cursor immediately sits at the next editable position after the media.
      { side: -1, ignoreSelection: true, key: `pending-media:${item.id}:${item.progress}` },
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
 * Resolves where a pasted/dropped/picked page media placeholder and its immediate
 * post-paste caret should land before the upload commits into `Y.Doc`.
 */
export function resolvePendingMediaTarget(
  doc: DocNode,
  selection: Selection,
  at: number | null | "end",
): { readonly pos: number; readonly atEnd: boolean; readonly selectionPos: number } {
  if (at === "end") {
    return { pos: doc.content.size, atEnd: true, selectionPos: Selection.atEnd(doc).from };
  }
  const rawFrom = at === null ? selection.from : Math.max(0, Math.min(at, doc.content.size));
  const rawTo = at === null ? selection.to : rawFrom;
  const firstH1 = findFirstTitleHeading(doc);
  if (firstH1 && targetsRange(firstH1, rawFrom, rawTo)) {
    const nextChild = firstH1.index + 1 < doc.childCount ? doc.child(firstH1.index + 1) : null;
    if (nextChild && nextChild.type === pageSchema.nodes.paragraph && nextChild.content.size === 0) {
      const insidePos = firstH1.end + 1;
      return { pos: insidePos, atEnd: false, selectionPos: insidePos };
    }
    const selectionPos = firstH1.end < doc.content.size
      ? TextSelection.near(doc.resolve(firstH1.end), 1).from
      : Selection.atEnd(doc).from;
    return { pos: firstH1.end, atEnd: false, selectionPos };
  }
  return {
    pos: rawFrom,
    atEnd: false,
    selectionPos: TextSelection.near(doc.resolve(rawFrom), 1).from,
  };
}

/** True when the user's caret is still sitting at the placeholder's post-paste position. */
export function isSelectionAtPendingMedia(state: EditorState, placeholder: PendingMediaPlaceholder): boolean {
  if (!state.selection.empty) return false;
  const expectedPos = placeholder.atEnd
    ? Selection.atEnd(state.doc).from
    : TextSelection.near(state.doc.resolve(Math.max(0, Math.min(placeholder.pos, state.doc.content.size))), 1).from;
  return state.selection.from === expectedPos;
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
  options?: { readonly preserveMovedSelection?: boolean },
): { tr: Transaction; range: { from: number; to: number } } {
  const insertedSize = imageNodes.reduce((sum, node) => sum + node.nodeSize, 0);
  const moveSelection = !options?.preserveMovedSelection;
  if (at === "end") {
    const endPos = state.doc.content.size;
    const paragraph = pageSchema.nodes.paragraph.create(null, imageNodes);
    const tr = state.tr.insert(endPos, paragraph);
    if (moveSelection) {
      tr.setSelection(TextSelection.near(tr.doc.resolve(endPos + 1 + insertedSize)));
    }
    return { tr, range: { from: endPos, to: endPos } };
  }
  const insertAt = at === null ? null : Math.max(0, Math.min(at, state.doc.content.size));
  const targetFrom = insertAt ?? state.selection.from;
  const targetTo = insertAt ?? state.selection.to;
  const firstH1 = findFirstTitleHeading(state.doc);
  if (firstH1 && targetsRange(firstH1, targetFrom, targetTo)) {
    const nextChild = firstH1.index + 1 < state.doc.childCount ? state.doc.child(firstH1.index + 1) : null;
    if (nextChild && nextChild.type === pageSchema.nodes.paragraph && nextChild.content.size === 0) {
      const insidePos = firstH1.end + 1;
      const tr = state.tr.insert(insidePos, imageNodes);
      if (moveSelection) tr.setSelection(TextSelection.near(tr.doc.resolve(insidePos + insertedSize)));
      return { tr, range: { from: insidePos, to: insidePos } };
    }
    const insertPos = firstH1.end;
    const paragraph = pageSchema.nodes.paragraph.create(null, imageNodes);
    const tr = state.tr.insert(insertPos, paragraph);
    if (moveSelection) tr.setSelection(TextSelection.near(tr.doc.resolve(insertPos + 1 + insertedSize)));
    return { tr, range: { from: insertPos, to: insertPos } };
  }
  if (insertAt !== null && state.doc.resolve(insertAt).depth === 0) {
    const paragraph = pageSchema.nodes.paragraph.create(null, imageNodes);
    const tr = state.tr.insert(insertAt, paragraph);
    if (moveSelection) tr.setSelection(TextSelection.near(tr.doc.resolve(insertAt + 1 + insertedSize)));
    return { tr, range: { from: insertAt, to: insertAt } };
  }
  const tr = insertAt === null
    ? state.tr.replaceWith(state.selection.from, state.selection.to, imageNodes)
    : state.tr.insert(insertAt, imageNodes);
  if (moveSelection) {
    const afterPos = Math.min((insertAt ?? state.selection.from) + insertedSize, tr.doc.content.size);
    tr.setSelection(TextSelection.near(tr.doc.resolve(afterPos)));
  }
  const range = insertAt === null
    ? { from: state.selection.from, to: state.selection.to }
    : { from: insertAt, to: insertAt };
  return { tr, range };
}
