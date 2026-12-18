/* global __XMATRIX_KATEX_STATIC_ENTRY__, __XMATRIX_KATEX_STATIC_CSS__ */
function ensureKatexStylesheet() {
  if (typeof document === "undefined" || !document.head) return;
  const href = __XMATRIX_KATEX_STATIC_CSS__;
  if (document.head.querySelector('link[data-xmatrix-katex-css="true"]')) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.xmatrixKatexCss = "true";
  document.head.append(link);
}

export async function importKatexLibrary() {
  ensureKatexStylesheet();
  const url = __XMATRIX_KATEX_STATIC_ENTRY__;
  const mod = await import(/* @vite-ignore */ url);
  return mod.default;
}
