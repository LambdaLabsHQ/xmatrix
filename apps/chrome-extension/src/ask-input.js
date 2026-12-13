// Only the extension document handles keystrokes. Keep the same native field
// while the App loads so mounting a component never commits unfinished IME.
(() => {
  const field = document.getElementById("ask-input");
  const focus = (event) => {
    if (!document.hasFocus() || document.activeElement !== document.body) return;
    const askEditor = document.querySelector('[data-ask-mode="ask"] [contenteditable="true"]');
    if (askEditor instanceof HTMLElement) {
      if (event && (event.ctrlKey || event.metaKey || event.altKey || event.key === "Escape" || event.key === "Tab")) return;
      askEditor.focus({ preventScroll: true });
      const sel = window.getSelection();
      if (sel && (!sel.rangeCount || !askEditor.contains(sel.anchorNode))) {
        const range = document.createRange();
        range.selectNodeContents(askEditor);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      return;
    }
    const askMode = document.body.dataset.askMode;
    if (askMode === "ask" || askMode === "dock") return;
    field.focus({ preventScroll: true });
  };
  field.addEventListener("compositionstart", () => { field.dataset.composing = "true"; });
  field.addEventListener("compositionend", () => { delete field.dataset.composing; });
  window.addEventListener("focus", () => focus(), { once: true });
  document.addEventListener("keydown", focus, true);
  focus();
})();
