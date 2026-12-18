import type katex from "katex";

export type KatexApi = typeof katex;

/**
 * Default dynamic KaTeX loader used by TypeScript typechecking, Node unit
 * tests, and the Chrome extension esbuild bundle.
 *
 * The Worker substitutes a stub. Vite loads KaTeX's prebuilt ESM and WOFF2
 * stylesheet directly from `/static/katex/<version>/` so pages without formulas
 * pay zero bundle or CSS cost.
 */
export async function importKatexLibrary(): Promise<KatexApi> {
  const mod = await import("katex");
  return mod.default;
}
