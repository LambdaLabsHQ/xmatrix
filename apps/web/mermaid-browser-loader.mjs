/* global __webpack_public_path__, __XMATRIX_MERMAID_STATIC_ENTRY__ */
export async function importMermaidLibrary() {
  const publicPath =
    typeof __webpack_public_path__ === "string" && __webpack_public_path__
      ? __webpack_public_path__
      : "/_next/";
  const base = publicPath.endsWith("/") ? publicPath : `${publicPath}/`;
  const url = `${base}${__XMATRIX_MERMAID_STATIC_ENTRY__}`;
  const mod = await import(/* webpackIgnore: true */ url);
  return mod.default;
}
