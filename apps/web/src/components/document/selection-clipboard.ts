import type { EditorView } from "prosemirror-view";
import { sealDocumentCommand } from "./document-transaction";
import { isTargetOwnedByEditorDom } from "./editor-foreign-ui";

export const CLIPBOARD_FEEDBACK_EVENT = "xmatrix:selection-clipboard";

export interface ClipboardFeedback {
  readonly result: "copied" | "cut" | "failed" | "unsupported" | "incomplete";
  readonly x: number;
  readonly y: number;
}

export function selectionPoint(doc: Document) {
  const selection = doc.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  const rect = range?.getBoundingClientRect();
  return rect && !range?.collapsed ? { clientX: rect.right, clientY: rect.bottom } : undefined;
}

export function reportClipboardResult(
  doc: Document,
  result: ClipboardFeedback["result"],
  point?: { readonly clientX?: number; readonly clientY?: number },
) {
  const win = doc.defaultView;
  if (!win) return;
  const x = point?.clientX ?? win.innerWidth / 2;
  const y = point?.clientY ?? win.innerHeight - 64;
  win.dispatchEvent(new CustomEvent<ClipboardFeedback>(CLIPBOARD_FEEDBACK_EVENT, { detail: { result, x, y } }));
}

/** Keep the pending cut intact unless the browser accepts a transferable selection. */
export function writeSelectionClipboard(event: ClipboardEvent, text: string, html?: string): boolean {
  event.preventDefault();
  event.stopPropagation();
  const data = event.clipboardData;
  if (!data || !event.isTrusted || !event.cancelable || (!text && !html)) return false;
  try {
    data.clearData();
    if (html) data.setData("text/html", html);
    data.setData("text/plain", text);
    return true;
  } catch {
    return false;
  }
}

export function handleEditorClipboard(view: EditorView, event: ClipboardEvent): boolean {
  const cut = event.type === "cut";
  if (event.defaultPrevented || !event.isTrusted || !isTargetOwnedByEditorDom(view.dom, event.target)) return true;
  if (cut && (!view.editable || view.composing)) {
    event.preventDefault();
    return true;
  }
  const { state } = view;
  if (state.selection.empty) return false;
  const doc = view.dom.ownerDocument;
  const point = selectionPoint(doc);
  const { dom, text } = view.serializeForClipboard(state.selection.content());
  if (!writeSelectionClipboard(event, text, dom.innerHTML)) {
    reportClipboardResult(doc, "failed", point);
    return true;
  }
  // ProseMirror cancels the native cut before dispatching its deletion. The
  // input guard rightly rejects edits from cancelled events. Issue only the
  // exact selection we just serialized as an explicit editor command.
  if (cut && view.state === state) {
    view.dispatch(sealDocumentCommand(state.tr.deleteSelection().scrollIntoView().setMeta("uiEvent", "cut")));
  }
  reportClipboardResult(doc, cut && view.state.doc !== state.doc ? "cut" : "copied", point);
  return true;
}
