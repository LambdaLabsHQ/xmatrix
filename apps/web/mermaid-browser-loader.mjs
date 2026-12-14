/* global __XMATRIX_MERMAID_STATIC_ENTRY__ */
export async function importMermaidLibrary() {
  const url = __XMATRIX_MERMAID_STATIC_ENTRY__;
  const mod = await import(/* @vite-ignore */ url);
  return mod.default;
}
