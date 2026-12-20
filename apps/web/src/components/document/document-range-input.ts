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
  // Chromium can mark compositionend untrusted even after a native input.
  // Accept only the text witnessed in that input, never a synthetic payload.
  let preedit = "";
  input.addEventListener("input", event => {
    if (!event.isTrusted) return;
    preedit = (event as InputEvent).isComposing ? input.value : "";
    if ((event as InputEvent).isComposing) return;
    if (input.value) replace(input.value);
    input.value = "";
  });
  input.addEventListener("compositionend", event => {
    if (event.data && event.data === input.value && (event.isTrusted || event.data === preedit)) replace(input.value);
    preedit = "";
    input.value = "";
  });
  input.addEventListener("paste", event => {
    event.preventDefault();
    event.stopPropagation();
    const text = event.clipboardData?.getData("text/plain");
    if (event.isTrusted && text) replace(text);
  });
  return {
    input,
    focus(point: { readonly clientX?: number; readonly clientY?: number }) {
      input.style.left = (point.clientX ?? 0) + "px";
      input.style.top = (point.clientY ?? 0) + "px";
      if (!input.isConnected) doc.body.append(input);
      input.focus({ preventScroll: true });
    },
  };
}
