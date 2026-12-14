import type mermaid from "mermaid";

export type MermaidApi = typeof mermaid;

/**
 * Default dynamic Mermaid loader used by TypeScript typechecking, Node unit
 * tests, and the Chrome extension esbuild bundle.
 *
 * The Worker substitutes a stub. Vite loads Mermaid's pre-minified ESM
 * directly from `/static/mermaid/<version>/` to keep the vendor graph out
 * of the application bundle.
 */
export async function importMermaidLibrary(): Promise<MermaidApi> {
  const mod = await import("mermaid");
  return mod.default;
}
