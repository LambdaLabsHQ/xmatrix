// Only the extension document handles keystrokes. Keep the same native field
// while the App loads so mounting a component never commits unfinished IME.
(() => {
  const field = document.getElementById("ask-input");
  const focus = () => {
    if (document.hasFocus() && document.activeElement === document.body) field.focus({ preventScroll: true });
  };
  field.addEventListener("compositionstart", () => { field.dataset.composing = "true"; });
  field.addEventListener("compositionend", () => { delete field.dataset.composing; });
  window.addEventListener("focus", focus, { once: true });
  document.addEventListener("keydown", focus, true);
  focus();
})();
