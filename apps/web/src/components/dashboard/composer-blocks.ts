/**
 * Pictures in the composer are blocks of the draft (Daniel 2026-11-03: 嵌在正文里，有顺序，可以多个，
 * 一行可以多个). The draft stays text: a picture is a line naming its attachment (inline-attachments.ts),
 * on the line where it was put, so a draft sends, saves and restores as the message it becomes, in order
 * among whatever is written around it. The editor draws each run of picture lines as one row of pictures
 * in place of their lines; the caret steps over a block, and Backspace or Delete beside it removes the
 * picture next to the caret.
 */
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { composerTextOf } from "./composer-editor-text";
import { draftPictures } from "./inline-attachments";

/** A run of picture lines, one row of pictures; each picture with its line's span. */
type PictureRow = {
  kind: "pictures";
  first: number;
  last: number;
  from: number;
  to: number;
  pictures: { ref: string; name: string; from: number; to: number }[];
};

/** The draft's rows of pictures, in order. */
export function blocksOf(doc: DocNode): PictureRow[] {
  const pictures = new Map(draftPictures(composerTextOf(doc)).map((picture) => [picture.line, picture]));
  const rows: PictureRow[] = [];
  let pos = 0;
  doc.forEach((paragraph, _offset, line) => {
    const from = pos;
    pos += paragraph.nodeSize;
    const picture = pictures.get(line);
    if (!picture) return;
    const last = rows.at(-1);
    const entry = { ...picture, from, to: pos };
    if (last && last.last === line - 1) {
      last.last = line;
      last.to = pos;
      last.pictures.push(entry);
    } else {
      rows.push({ kind: "pictures", first: line, last: line, from, to: pos, pictures: [entry] });
    }
  });
  return rows;
}

/** Removes a block's lines, leaving the caret where they were. */
function removeBlock(state: EditorState, block: { from: number; to: number }): Transaction {
  const end = Math.min(block.to, state.doc.content.size);
  const tr = state.tr.delete(block.from, end);
  // The draft keeps a line to write on.
  if (!tr.doc.childCount || tr.doc.content.size === 0) return tr;
  const at = Math.min(block.from, tr.doc.content.size);
  return tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, Math.min(at + 1, tr.doc.content.size)))));
}

/** Where the composer draws a picture of the draft, with everything its attachment offers (composer-editor.tsx). */
export type PictureSlots = { add(element: HTMLElement, ref: string): void; remove(element: HTMLElement): void };

/** A row of the draft's pictures: a place for each, which the composer fills with its attachment's card. */
function pictureRow(row: PictureRow, slots: PictureSlots): HTMLElement {
  const element = document.createElement("div");
  element.className = "composer-picture-row mb-1 first:mt-0 flex flex-wrap gap-x-1.5 gap-y-0.5 select-none";
  element.contentEditable = "false";
  for (const picture of row.pictures) {
    const slot = document.createElement("span");
    slot.className = "composer-picture block pt-2 pr-2";
    slot.dataset.testid = "composer-picture";
    slot.dataset.ref = picture.ref;
    slots.add(slot, picture.ref);
    element.append(slot);
  }
  return element;
}

/**
 * Where the caret is: the browser's own when it has just moved it (Home, a click) and the editor has not read it
 * back yet, so a key right after acts where the reader sees the caret.
 */
function caretPos(view: EditorView): number {
  const selection = view.dom.ownerDocument.getSelection();
  if (selection?.isCollapsed && selection.anchorNode && view.dom.contains(selection.anchorNode)) {
    try {
      return view.posAtDOM(selection.anchorNode, selection.anchorOffset);
    } catch {
      return view.state.selection.from;
    }
  }
  return view.state.selection.from;
}

/** The block whose lines hold `pos`, if any. */
function blockAt(blocks: PictureRow[], pos: number): PictureRow | undefined {
  return blocks.find((block) => pos > block.from && pos < block.to);
}

export function composerBlocks(slots: PictureSlots): Plugin {
  return new Plugin({
    props: {
      decorations(state) {
        const blocks = blocksOf(state.doc);
        if (!blocks.length) return DecorationSet.empty;
        const decorations: Decoration[] = [];
        for (const block of blocks) {
          decorations.push(Decoration.widget(block.from, () => pictureRow(block, slots), {
            side: -1, ignoreSelection: true, stopEvent: () => true,
            key: `pictures\u0000${block.pictures.map((picture) => picture.ref).join("\u0000")}`,
            destroy: (node) => {
              for (const slot of (node as HTMLElement).querySelectorAll<HTMLElement>(".composer-picture")) slots.remove(slot);
            },
          }));
          let pos = block.from;
          for (let line = block.first; line <= block.last; line += 1) {
            const paragraph = state.doc.child(line);
            decorations.push(Decoration.node(pos, pos + paragraph.nodeSize, { class: "composer-picture-line hidden" }));
            pos += paragraph.nodeSize;
          }
        }
        return DecorationSet.create(state.doc, decorations);
      },
      handleKeyDown(view, event) {
        const { state } = view;
        const { selection } = state;
        if (view.composing || isImeKeyDown(event)) return false;
        if (!selection.empty || event.metaKey || event.ctrlKey || event.altKey) return false;
        const blocks = blocksOf(state.doc);
        if (!blocks.length) return false;
        const $pos = state.doc.resolve(caretPos(view));
        const atStart = $pos.parentOffset === 0;
        const atEnd = $pos.parentOffset === $pos.parent.content.size;
        const before = $pos.before();
        const after = $pos.after();
        const above = blocks.find((block) => block.to === before);
        const below = blocks.find((block) => block.from === after);
        // Of a row of pictures, Backspace/Delete removes the one beside the caret.
        if (event.key === "Backspace" && atStart && above) {
          view.dispatch(removeBlock(state, above.pictures.at(-1)!).scrollIntoView());
          return true;
        }
        if (event.key === "Delete" && atEnd && below) {
          const gone = below.pictures[0]!;
          view.dispatch(state.tr.delete(gone.from, Math.min(gone.to, state.doc.content.size)));
          return true;
        }
        // The caret steps over a picture row's lines, as over one block.
        const step = (target: number) => {
          view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(target))).scrollIntoView());
          return true;
        };
        if ((event.key === "ArrowUp" || (event.key === "ArrowLeft" && atStart)) && above) {
          return above.from > 0 ? step(above.from - 1) : step(above.to + 1);
        }
        if ((event.key === "ArrowDown" || (event.key === "ArrowRight" && atEnd)) && below
          && below.to < state.doc.content.size) {
          return step(below.to + 1);
        }
        return false;
      },
    },
    // A caret that still lands among a picture row's lines goes past it, the way it was going.
    appendTransaction(_transactions, oldState, state) {
      const blocks = blocksOf(state.doc);
      const block = blocks.length ? blockAt(blocks, state.selection.head) : undefined;
      if (!block) return null;
      const backwards = oldState.selection.head > state.selection.head && block.from > 0;
      const target = backwards ? block.from - 1 : Math.min(block.to + 1, state.doc.content.size);
      return state.tr.setSelection(TextSelection.near(state.doc.resolve(target), backwards ? -1 : 1));
    },
  });
}
