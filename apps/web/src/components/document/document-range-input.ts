/** Give a range spanning multiple editing hosts one native input target.
 * The browser owns preedit text and the candidate window. Only committed
 * text leaves this input. Nothing is sent on cancellation or focus loss. */
export function rangeInput(doc: Document, replace: (text: string) => void) {
  const input = doc.createElement("textarea");
  input.setAttribute("aria-label", "Replace selected text");
  input.tabIndex = -1;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.style.cssText = "position:fixed;width:1px;height:1em;opacity:0;pointer-events:none;padding:0;border:0";
  // Keep native typing, deletion and composition in one visible draft until
  // the burst ends. Removing the host on the first key drops subsequent input
  // during the document read and commit.
  const hidden = input.style.cssText;
  let pending: ReturnType<typeof setTimeout> | undefined;
  let preedit = "";
  const cancel = () => {
    clearTimeout(pending);
    pending = undefined;
  };
  const reset = () => {
    cancel();
    preedit = "";
    input.value = "";
    input.style.cssText = hidden;
  };
  const commit = () => {
    const text = input.value;
    reset();
    if (text && input.isConnected && doc.activeElement === input) replace(text);
  };
  const preview = () => {
    cancel();
    input.style.opacity = input.value ? "1" : "0";
    input.style.width = "min(22em, 48vw)";
    input.style.height = "2em";
    input.style.zIndex = "1000";
    input.style.background = "Canvas";
    input.style.color = "CanvasText";
    input.style.border = "1px solid currentColor";
    input.style.transform = "translateY(-100%)";
    input.scrollTop = input.scrollHeight;
  };
  input.addEventListener("compositionstart", cancel);
  input.addEventListener("input", event => {
    if (!event.isTrusted) return;
    preview();
    preedit = (event as InputEvent).isComposing ? input.value : "";
    if (!(event as InputEvent).isComposing && input.value) pending = setTimeout(commit, 220);
  });
  input.addEventListener("compositionend", event => {
    // Chromium can mark compositionend untrusted even after a native input.
    if (event.data && input.value.endsWith(event.data) && (event.isTrusted || input.value === preedit)) commit();
    else reset();
  });
  input.addEventListener("paste", event => {
    event.preventDefault();
    event.stopPropagation();
    const text = event.clipboardData?.getData("text/plain");
    if (!event.isTrusted || !text) return;
    input.setRangeText(text, input.selectionStart, input.selectionEnd, "end");
    commit();
  });
  input.addEventListener("blur", reset);
  return {
    input,
    dispose() {
      reset();
      input.remove();
    },
    focus(point: { readonly clientX?: number; readonly clientY?: number }) {
      input.style.left = "min(" + (point.clientX ?? 0) + "px, 52vw)";
      input.style.top = "max(2em, " + (point.clientY ?? 0) + "px)";
      if (!input.isConnected) doc.body.append(input);
      input.focus({ preventScroll: true });
    },
  };
}
