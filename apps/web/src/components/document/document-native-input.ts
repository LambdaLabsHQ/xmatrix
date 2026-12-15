import type { EditorState } from "prosemirror-state";
import type { EditorProps, EditorView } from "prosemirror-view";
import { sealDocumentCommand } from "./document-transaction";
import { isTargetOwnedByEditorDom } from "./editor-foreign-ui";

export function isDirectDeletion(inputType: string): boolean {
  return /^delete(?:Content|Word|SoftLine|HardLine)(?:Backward|Forward)$/u.test(inputType)
    || inputType === "deleteEntireSoftLine" || inputType === "deleteContent";
}

export function isDirectEdit(inputType: string): boolean {
  return isDirectDeletion(inputType) || inputType === "insertText" || inputType === "insertReplacementText"
    || inputType === "insertLineBreak" || inputType === "insertParagraph";
}

/**
 * Synchronously flushes any pending ProseMirror `DOMObserver` mutations (such as
 * post-`compositionend` or voice-dictation text written into `contenteditable`
 * before ProseMirror's microtask or 20ms settle timer runs) into `view.state.doc`.
 */
export function flushViewDomObserver(view: EditorView | null | undefined): void {
  if (!view || view.isDestroyed) return;
  const observer = (view as EditorView & {
    domObserver?: { forceFlush?: () => void; flush?: () => void };
  }).domObserver;
  if (!observer) return;
  observer.forceFlush?.();
  observer.flush?.();
}

const directKeys: Readonly<Record<string, readonly [string, number]>> = {
  deleteContentBackward: ["Backspace", 8],
  deleteContentForward: ["Delete", 46],
  insertParagraph: ["Enter", 13],
  insertLineBreak: ["Enter", 13],
};

function deleteAdjacentAtom(view: EditorView, backward: boolean): boolean {
  const { empty, $from } = view.state.selection;
  const node = backward ? $from.nodeBefore : $from.nodeAfter;
  if (!empty || !node?.isInline || !node.isAtom || node.isText) return false;
  const start = backward ? $from.pos - node.nodeSize : $from.pos;
  view.dispatch(sealDocumentCommand(view.state.tr.delete(start, start + node.nodeSize).scrollIntoView()));
  return true;
}

export interface DocumentKeyHandlers {
  readonly isBusy?: (view: EditorView) => boolean;
  readonly onKeyDown?: (view: EditorView, event: KeyboardEvent) => boolean;
}

/**
 * Process/229 and virtual keyboards can omit the hardware key entirely.
 * Run the same bindings before the browser mutates the document. Never
 * prevent default for a plain text deletion the browser should perform.
 */
export function documentNativeKeyProps(handlers: DocumentKeyHandlers): EditorProps {
  let hardwareKey: string | undefined;
  // ProseMirror can replay Enter on iOS (keydown without input) or Android
  // (a suggestion and paragraph in one DOM batch). Bind the continuation
  // to the original editor, document and caret, never to elapsed time.
  let enter: { view: EditorView; state: EditorState; event: Event } | undefined;
  const reset = () => {
    enter = undefined;
    hardwareKey = undefined;
    return false;
  };
  return {
    handleKeyDown(view, event) {
      if (event.key === "Enter" && !event.target && !(event instanceof KeyboardEvent)) {
        const origin = enter;
        enter = undefined;
        if (view.isDestroyed || !view.hasFocus() || !view.editable || !origin || origin.event.defaultPrevented
          || origin.view !== view || origin.state.doc !== view.state.doc
          || !origin.state.selection.eq(view.state.selection)) return true;
      }
      return handlers.onKeyDown?.(view, event) ?? false;
    },
    handleDOMEvents: {
      blur: reset,
      pointerdown: reset,
      compositionstart: reset,
      keyup() {
        hardwareKey = undefined;
        return false;
      },
      keydown(view, event) {
        reset();
        if (!event.isTrusted || !isTargetOwnedByEditorDom(view.dom, event.target)) return false;
        if (event.keyCode !== 229) hardwareKey = event.key;
        if (hardwareKey === "Enter" && !event.isComposing && !view.composing) {
          enter = { view, state: view.state, event };
        }
        return false;
      },
      beforeinput(view, event) {
        const previousKey = hardwareKey;
        reset();
        const mapping = directKeys[event.inputType];
        if (!mapping) return false;
        // Returning true suppresses only PM's delayed Android Backspace
        // workaround. The native default remains active unless handled.
        const [key, keyCode] = mapping;
        const backward = key === "Backspace";
        if (!event.isTrusted || event.defaultPrevented || !view.editable
          || !isTargetOwnedByEditorDom(view.dom, event.target)) return backward;
        if (event.isComposing || view.composing || handlers.isBusy?.(view)) return backward;
        if (key === "Enter") enter = { view, state: view.state, event };
        if (!event.cancelable) return backward;
        if (key !== "Enter" && previousKey === key) return backward;
        const press = new KeyboardEvent("keydown", {
          key, code: key, keyCode, shiftKey: event.inputType === "insertLineBreak",
        });
        if (view.someProp("handleKeyDown", (handle) => handle(view, press))
          || (key !== "Enter" && deleteAdjacentAtom(view, backward))) {
          reset();
          event.preventDefault();
          return true;
        }
        return backward;
      },
      input(view, event) {
        if (!event.isTrusted || !isTargetOwnedByEditorDom(view.dom, event.target)) return false;
        // A combined prediction can land before the selection moves to
        // the new paragraph. PM will deliver the split separately.
        const { inputType } = event as InputEvent;
        // Only Android schedules the prediction retry. Ordinary input on
        // iOS must never re-arm a consumed 200ms Enter fallback.
        if ((inputType === "insertText" || inputType === "insertReplacementText"
          || inputType === "insertCompositionText")
          && /Android /u.test(view.dom.ownerDocument.defaultView?.navigator.userAgent ?? "")) {
          enter = { view, state: view.state, event };
        }
        return false;
      },
    },
  };
}
