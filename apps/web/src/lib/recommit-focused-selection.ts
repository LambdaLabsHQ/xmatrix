/**
 * Re-commits a collapsed DOM selection inside an editable root when it receives
 * focus while starting with a `contenteditable="false"` block.
 *
 * When Chromium focuses a `contenteditable` element whose leading child is
 * `contenteditable="false"` (a composer quote slip, a picture row, or a page's
 * "Untitled" widget), Blink creates an internal focus selection anchored before
 * that uneditable node while reporting the first editable paragraph through the
 * Selection API. ProseMirror's `selectionToDOM` treats the reported position as
 * equivalent and skips updating it, so Blink's InputMethodController then maps
 * subsequent IME updates outside the editor and swallows CJK composition.
 * Explicitly collapsing to the reported editable position replaces Blink's
 * focus-initialized selection with a clean DOM position.
 */
export function recommitFocusedSelection(root: HTMLElement): void {
  const first = root.firstElementChild;
  const leadingUneditable = first instanceof HTMLElement
    && (first.contentEditable === "false"
      || (first.firstElementChild instanceof HTMLElement && first.firstElementChild.contentEditable === "false"));
  if (!leadingUneditable) return;
  const selection = root.ownerDocument.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return;
  const { anchorNode, anchorOffset } = selection;
  if (!anchorNode || !root.contains(anchorNode)) return;
  const anchorElement = anchorNode.nodeType === 1 ? (anchorNode as Element) : anchorNode.parentElement;
  if (anchorElement instanceof HTMLElement && !anchorElement.isContentEditable) return;
  selection.collapse(anchorNode, anchorOffset);
}
