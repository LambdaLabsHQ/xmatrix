/**
 * The page has one selection, and the composer's caret is part of it (the
 * composer is contenteditable). Clearing it from anywhere else moved that
 * caret to the start of the draft, and on WebKit took the focus with it.
 * So a component clears only a selection that touches its own element.
 */
export function clearSelectionWithin(root: Node | null | undefined): void {
  if (!root) return;
  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const { anchorNode, focusNode } = selection;
  if ((anchorNode && root.contains(anchorNode)) || (focusNode && root.contains(focusNode))) {
    selection.removeAllRanges();
  }
}
