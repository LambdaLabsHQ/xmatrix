import type { EditorState } from "prosemirror-state";
import type { EditorProps, EditorView } from "prosemirror-view";
import { handleEditorClipboard } from "./selection-clipboard";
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

// The Enter binding and the command UI must switch input modes together.
export const TOUCH_CONTROLS_QUERY = "(pointer: coarse)";

function usesTouchControls(view: EditorView): boolean {
  return Boolean(view.dom.ownerDocument.defaultView?.matchMedia?.(TOUCH_CONTROLS_QUERY).matches);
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
  let hardwareKey: KeyboardEvent | undefined;
  // ProseMirror can replay Enter on iOS (keydown without input) or Android
  // (a suggestion and paragraph in one DOM batch). Bind the continuation
  // to the original editor, document and caret, never to elapsed time.
  let enter: { view: EditorView; state: EditorState; event: Event } | undefined;
  const reset = () => {
    enter = undefined;
    hardwareKey = undefined;
    return false;
  };
  // End or an arrow can move the caret before selectionchange reaches
  // ProseMirror. Align through its own observer before structural keymaps
  // inspect the adjacent node or capture the position for a deferred split.
  const syncSelection = (view: EditorView, event: Event) => {
    if (!event.defaultPrevented && view.editable && view.hasFocus() && !handlers.isBusy?.(view)) {
      flushViewDomObserver(view);
    }
  };
  const captureEnter = (view: EditorView, event: Event) => {
    syncSelection(view, event);
    enter = { view, state: view.state, event };
  };
  const consumeEnter = (view: EditorView): boolean => {
    const origin = enter;
    enter = undefined;
    return Boolean(origin && !origin.event.defaultPrevented && origin.view === view
      && !view.isDestroyed && view.hasFocus() && view.editable && !view.composing && !handlers.isBusy?.(view)
      && origin.state.doc === view.state.doc && origin.state.selection.eq(view.state.selection));
  };
  return {
    handleKeyDown(view, event) {
      if (event.key === "Enter" && !event.target && !(event instanceof KeyboardEvent)) {
        return !consumeEnter(view);
      }
      // A paragraph edit (including PM's deferred replay) can use the
      // structural keymaps, never the application's confirmation shortcuts.
      // Touch keyboards also send ordinary Enter/13 for the return key.
      if (event.key === "Enter" && (!event.target || usesTouchControls(view))) return false;
      return handlers.onKeyDown?.(view, event) ?? false;
    },
    handleDOMEvents: {
      copy: handleEditorClipboard,
      cut: handleEditorClipboard,
      blur: reset,
      pointerdown: reset,
      compositionstart: reset,
      keyup(view, event) {
        const down = hardwareKey;
        hardwareKey = undefined;
        // WebKit may omit beforeinput next to a decorated mention. Finish
        // the still-unhandled return before the next character arrives.
        // Either beforeinput or PM's replay can already have consumed it.
        if (event.key !== "Enter" || !down || enter?.event !== down || !usesTouchControls(view)) return false;
        if (!event.isTrusted || !isTargetOwnedByEditorDom(view.dom, event.target)) return false;
        if (!consumeEnter(view) || event.defaultPrevented || event.isComposing || event.keyCode === 229) return false;
        const press = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, shiftKey: down.shiftKey });
        view.someProp("handleKeyDown", (handle) => handle(view, press));
        return false;
      },
      keydown(view, event) {
        reset();
        if (!event.isTrusted || !isTargetOwnedByEditorDom(view.dom, event.target)) return false;
        // Leave candidate acceptance to the IME, including an Enter/229
        // with no compositionstart. Do not cancel the browser's keydown.
        if (event.keyCode === 229 || event.isComposing || view.composing) return event.key === "Enter";
        hardwareKey = event;
        // ProseMirror's DOMObserver treats a move to the start just after
        // focus as a browser reset. A real navigation key ends that heuristic
        // before either selectionchange or a following deletion can flush it.
        if (/^(?:Home|End|Arrow(?:Left|Right|Up|Down)|Page(?:Up|Down))$/u.test(event.key)
          && !event.defaultPrevented && view.editable && view.hasFocus()) {
          const input = (view as EditorView & { input?: { lastFocus?: number } }).input;
          if (input?.lastFocus) input.lastFocus = 0;
        }
        if (event.key === "Backspace" || event.key === "Delete") syncSelection(view, event);
        if (event.key === "Enter" && !event.ctrlKey && !event.metaKey && !event.altKey && !handlers.isBusy?.(view)) {
          captureEnter(view, event);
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
        if (event.isComposing || view.composing) {
          if (key === "Enter" && event.cancelable) event.preventDefault();
          return backward;
        }
        // After compositionend, publishing and shortcuts can still be
        // settling. An explicit non-composing break is already a new edit.
        if (key !== "Enter" && handlers.isBusy?.(view)) return backward;
        if (key === "Enter") captureEnter(view, event);
        if (!event.cancelable) return backward;
        if (key !== "Enter" && previousKey?.key === key) return backward;
        // Chrome on Android can skip keydown bindings for Enter/13. Only
        // pass on the original key for a matching physical paragraph edit.
        const press = event.inputType === "insertParagraph" && previousKey?.key === "Enter"
          && !previousKey.defaultPrevented ? previousKey : new KeyboardEvent("keydown", {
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
