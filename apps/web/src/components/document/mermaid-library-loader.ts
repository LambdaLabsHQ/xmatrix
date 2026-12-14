import type mermaid from "mermaid";

export type MermaidApi = typeof mermaid;

/**
 * Default dynamic Mermaid loader used by TypeScript typechecking, Node unit
 * tests, and the Chrome extension esbuild bundle.
 *
 * Next.js builds alias this module in `apps/web/next.config.ts` so server/edge
 * bundles never compile Mermaid and the client bundle loads Mermaid's own
 * pre-minified, code-split ESM build from `/_next/static/mermaid/<version>/`
 * instead of pushing 4,500+ vendor modules through Webpack on every build.
 */
export async function importMermaidLibrary(): Promise<MermaidApi> {
  const mod = await import("mermaid");
  return mod.default;
}
