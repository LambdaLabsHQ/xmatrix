import type { EditorView } from "prosemirror-view";
import { isElementOwnedByEditorRoot } from "@/components/document/editor-foreign-ui";
import { editableMarkdownOf, markdownCursorOffsetsOf } from "./live-block-editor-helpers";

/**
 * WeakMap registry associating each mounted `LiveBlockEditor`'s `.ProseMirror` DOM
 * root with its live ProseMirror `EditorView`, enabling exact DOM-to-Markdown offset
 * resolution for cross-block selections without fragile text-matching heuristics.
 */
const liveBlockViewsByDom = new WeakMap<HTMLElement, EditorView>();

export function registerLiveBlockEditorView(dom: HTMLElement, view: EditorView): () => void {
  liveBlockViewsByDom.set(dom, view);
  return () => {
    if (liveBlockViewsByDom.get(dom) === view) {
      liveBlockViewsByDom.delete(dom);
    }
  };
}

export function lookupLiveBlockEditorView(node: Node | null): {
  readonly view: EditorView;
  readonly dom: HTMLElement;
} | null {
  if (!node) return null;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  const pm = el?.closest<HTMLElement>(".ProseMirror[data-live-block-editor]");
  if (!pm) return null;
  const view = liveBlockViewsByDom.get(pm);
  if (!view || view.isDestroyed) return null;
  return { view, dom: pm };
}

export function lookupLiveBlockEditorViewInside(container: Element | null): EditorView | null {
  if (!container) return null;
  if (container.matches(".ProseMirror[data-live-block-editor]")) {
    const view = liveBlockViewsByDom.get(container as HTMLElement);
    return view && !view.isDestroyed ? view : null;
  }
  const candidates = container.querySelectorAll<HTMLElement>(".ProseMirror[data-live-block-editor]");
  for (let i = 0; i < candidates.length; i += 1) {
    const pm = candidates[i]!;
    if (!isElementOwnedByEditorRoot(container, pm)) continue;
    const view = liveBlockViewsByDom.get(pm);
    if (view && !view.isDestroyed) return view;
  }
  return null;
}

/**
 * Maps a DOM `(node, offset)` boundary inside a mounted `LiveBlockEditor` to the
 * exact UTF-16 offset in the block's live Markdown body.
 */
export function resolveLiveBlockMarkdownOffsetAtDom(
  view: EditorView,
  node: Node,
  offset: number,
  bias: -1 | 1 = 1,
): { readonly markdown: string; readonly offset: number } | null {
  if (view.isDestroyed) return null;
  try {
    const pmPos = view.posAtDOM(node, offset, bias);
    const clampedPos = Math.max(0, Math.min(pmPos, view.state.doc.content.size));
    const markdown = editableMarkdownOf(view.state.doc);
    const mapped = markdownCursorOffsetsOf(view.state.doc, clampedPos, clampedPos, clampedPos);
    return { markdown, offset: mapped.caretOffset };
  } catch {
    return null;
  }
}
