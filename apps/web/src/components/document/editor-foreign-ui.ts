/**
 * Single authoritative ownership boundary for non-prose / foreign interactive UI
 * mounted inside a ProseMirror editor root (`view.dom`) or read-mode prose host.
 *
 * Why this module is the single source of truth:
 * 1. `prosemirror-view` only runs `Decoration.widget` / `NodeView` `stopEvent`
 *    for its built-in `handlers` table. Custom `handleDOMEvents` (`input`,
 *    `pointerdown`, `pointerup`, `mouseup`, `click`) bypass `stopEvent: () => true`.
 * 2. Native capture-phase and direct DOM listeners (`attachTcbDomInputEnvelope`,
 *    `createTcbInputGuardPlugin`, `focusin`/`focusout`, `LocalHumanEditorCursor`)
 *    fire outside ProseMirror's `stopEvent` hook.
 * 3. Embedded Memory windows (`[data-memory-embed="true"]`) mount a full nested
 *    `.ProseMirror[contenteditable="true"]` inside an enclosing Flow block.
 */

export const FOREIGN_EDITOR_UI_ATTR = "data-pm-foreign-ui";

export const FOREIGN_EDITOR_UI_SELECTOR = [
  `[${FOREIGN_EDITOR_UI_ATTR}='true']`,
  "[data-inline-comment-slot]",
  "[data-flow-embed-slot-key]",
  "[data-testid='flow-paragraph-inline-embeds']",
  "[data-memory-embed='true']",
  "[data-reduction-request-card]",
  "[data-testid='page-program-open-cards']",
  "[data-page-open-card]",
  ".page-github-file",
  ".page-program-steps",
  "[data-live-invocation-widget]",
  "[data-working-cursor-caret]",
  "[data-working-cursor-flag]",
  "[data-external-working-cursor]",
  ".page-reference-chip",
  ".page-mention-summon",
  ".page-discussion-bubble",
].join(", ");

type DomLikeNode = Partial<Node> & Partial<HTMLElement>;

function isNestedContainerBoundary(el: DomLikeNode): boolean {
  return Boolean(
    el.getAttribute?.(FOREIGN_EDITOR_UI_ATTR) === "true"
    || el.classList?.contains?.("ProseMirror")
    || el.hasAttribute?.("data-inline-comment-slot")
    || el.hasAttribute?.("data-flow-embed-slot-key")
    || el.getAttribute?.("data-testid") === "flow-paragraph-inline-embeds"
    || el.getAttribute?.("data-memory-embed") === "true"
    || el.hasAttribute?.("data-reduction-request-card")
    || el.getAttribute?.("data-testid") === "page-program-open-cards"
    || el.hasAttribute?.("data-page-open-card")
    || el.classList?.contains?.("page-github-file"),
  );
}

function hasForeignEditorUiMarker(el: DomLikeNode): boolean {
  return Boolean(
    isNestedContainerBoundary(el)
    || el.classList?.contains?.("ProseMirror-widget")
    || el.classList?.contains?.("page-program-steps")
    || el.hasAttribute?.("data-live-invocation-widget")
    || el.hasAttribute?.("data-working-cursor-caret")
    || el.hasAttribute?.("data-working-cursor-flag")
    || el.hasAttribute?.("data-external-working-cursor")
    || el.classList?.contains?.("page-reference-chip")
    || el.classList?.contains?.("page-mention-summon")
    || el.classList?.contains?.("page-discussion-bubble"),
  );
}

/**
 * Marks a DOM container mounted inside a ProseMirror editor as foreign UI so
 * every ownership check treats its entire subtree as outside the host prose.
 */
export function markForeignEditorUiRoot(el: HTMLElement): HTMLElement {
  el.setAttribute(FOREIGN_EDITOR_UI_ATTR, "true");
  el.contentEditable = "false";
  return el;
}

/**
 * Returns true iff `target` belongs directly to this editor's own editable DOM
 * surface (`dom`) rather than to a nested non-editable widget decoration, a
 * nested editable root (e.g. an embedded Memory editor), or a nested form
 * control (`<textarea>`, `<input>`, `<select>`).
 */
export function isTargetOwnedByEditorDom(
  dom: HTMLElement,
  target: EventTarget | null | undefined,
  options?: { readonly allowTaskCheckbox?: boolean },
): boolean {
  if (!target || target === dom) return true;
  const targetNode = target as DomLikeNode;
  if (typeof targetNode.nodeType !== "number") return false;
  if (typeof dom.contains === "function" && !dom.contains(target as Node)) return false;

  let cur: DomLikeNode | null = targetNode;
  while (cur && cur !== dom) {
    if (cur.nodeType === 1) {
      const tag = typeof cur.tagName === "string" ? cur.tagName.toUpperCase() : "";
      if (tag === "TEXTAREA" || tag === "SELECT") return false;
      const isDirectTaskCheckbox =
        cur === targetNode
        && options?.allowTaskCheckbox === true
        && tag === "INPUT"
        && (cur as unknown as HTMLInputElement).type === "checkbox";
      if (tag === "INPUT" && !isDirectTaskCheckbox) return false;
      if (!isDirectTaskCheckbox) {
        const ce = typeof cur.getAttribute === "function"
          ? cur.getAttribute("contenteditable")
          : cur.contentEditable;
        if (ce === "false" || ce === "true" || ce === "") return false;
      }
      if (hasForeignEditorUiMarker(cur)) {
        return false;
      }
    }
    cur = (cur.parentNode as DomLikeNode | null) ?? null;
  }
  return cur === dom;
}

/**
 * Returns true iff `node` sits inside a foreign interactive UI surface or
 * nested editor strictly below `root` (e.g. an inline comment `<textarea>`,
 * embedded Memory editor, Norn open card, or GitHub file embed inside `host`).
 */
export function isNodeInsideForeignEditorUi(
  root: Node | null | undefined,
  node: Node | null | undefined,
): boolean {
  if (!root || !node || node === root) return false;
  if (typeof root.contains === "function" && !root.contains(node)) return false;

  let cur: DomLikeNode | null = node as DomLikeNode;
  while (cur && cur !== root) {
    if (cur.nodeType === 1) {
      const tag = typeof cur.tagName === "string" ? cur.tagName.toUpperCase() : "";
      if (tag === "TEXTAREA" || tag === "SELECT" || tag === "INPUT") return true;
      const ce = typeof cur.getAttribute === "function"
        ? cur.getAttribute("contenteditable")
        : cur.contentEditable;
      if (ce === "false" || ce === "true" || ce === "") return true;
      if (hasForeignEditorUiMarker(cur)) return true;
    }
    cur = (cur.parentNode as DomLikeNode | null) ?? null;
  }
  return false;
}

/**
 * Returns true iff `element` is directly owned by `root` without crossing any
 * nested `.ProseMirror` editor or foreign embed container between `element` and
 * `root`. Used for scoped DOM queries (`ProseMirror-yjs-cursor` lookup,
 * `lookupLiveBlockEditorViewInside`) so outer Flow rows never grab cursors or
 * `EditorView`s belonging to an embedded Memory editor.
 */
export function isElementOwnedByEditorRoot(
  root: Element | null | undefined,
  element: Element | null | undefined,
): boolean {
  if (!root || !element) return false;
  if (element === root) return true;
  if (typeof root.contains === "function" && !root.contains(element)) return false;

  let cur: DomLikeNode | null = (element.parentNode as DomLikeNode | null) ?? null;
  while (cur && cur !== root) {
    if (cur.nodeType === 1 && isNestedContainerBoundary(cur)) {
      return false;
    }
    cur = (cur.parentNode as DomLikeNode | null) ?? null;
  }
  return cur === root;
}
