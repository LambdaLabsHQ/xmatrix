/**
 * Pure DOM helpers shared by the message timeline and LiveBlockEditor without
 * importing ProseMirror into the initial channel bundle.
 */

export function isInlineEditBypassTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      "a, button, input, textarea, select, summary, video, audio, .message-video-attachment, .media-download-progress, [data-inline-edit-bypass], [role='button'], [role='link'], [data-task-checkbox], [data-working-cursor-flag], [data-agent-edit-diff], [contenteditable='true']",
    ),
  );
}

const TAIL_KEYDOWN_BYPASS_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [contenteditable=''], [role='textbox'], [data-live-block-editor], [data-live-block-editor-wrap], [role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox'], [role='combobox']";

/**
 * True when the global channel-level "type anywhere to open tail draft" keydown
 * handler must NOT intercept the keystroke or IME/voice input because focus,
 * the event target, or an already-mounted inline editor owns the input.
 */
export function shouldIgnoreChannelTailKeydown(
  target: EventTarget | null,
  doc: Document | null | undefined = typeof document !== "undefined" ? document : null,
): boolean {
  const targetEl = target instanceof Element ? target : null;
  if (targetEl?.closest(TAIL_KEYDOWN_BYPASS_SELECTOR)) return true;
  const activeEl = doc?.activeElement instanceof Element ? doc.activeElement : null;
  if (activeEl?.closest(TAIL_KEYDOWN_BYPASS_SELECTOR)) return true;
  if (doc?.querySelector("[role='dialog'], [role='alertdialog'], [data-live-block-editor='edit'], [data-live-block-editor='insert']")) {
    return true;
  }
  return false;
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
