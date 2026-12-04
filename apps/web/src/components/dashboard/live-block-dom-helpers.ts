/**
 * Pure DOM helpers shared by the message timeline and LiveBlockEditor without
 * importing ProseMirror into the initial channel bundle.
 */

export function isInlineEditBypassTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      "a, button, input, textarea, select, summary, [role='button'], [role='link'], [data-task-checkbox], [data-working-cursor-flag], [data-agent-edit-diff], [contenteditable='true']",
    ),
  );
}

/**
 * True when the browser currently has a non-collapsed text selection inside the
 * document (the user dragged to select text, so clicking must NOT hijack into edit mode).
 */
export function hasNonEmptyDocumentSelection(): boolean {
  if (typeof window === "undefined") return false;
  const selection = window.getSelection?.();
  return Boolean(selection && !selection.isCollapsed && selection.toString().length > 0);
}
