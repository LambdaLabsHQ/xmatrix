import { readFile } from "node:fs/promises";

// ESM resolve hook for platform-preload.mjs. Async module.register hooks leave
// CommonJS require() and require.cache untouched (miniflare depends on them).
const stub = new URL("./unexpected-platform-construction.mjs", import.meta.url).href;

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("cloudflare:")) return { shortCircuit: true, url: stub };
  if (specifier.startsWith("file:") && specifier.includes("/xmatrix-hub-prebundle-")) {
    return { shortCircuit: true, url: specifier, format: "module" };
  }
  return nextResolve(specifier, context);
}

// Wrangler imports the repository prompt documents as Text modules (both from
// source under `/crates/core/prompts/` and inside prebundled test workers).
// Prebundled test worker `.js` files are already self-contained ESM bundles
// emitted by Wrangler/esbuild; bypass `tsx` so Node loads them directly as ESM
// without a multi-second CJS re-transform or TypeScript source fallback.
export async function load(url, context, nextLoad) {
  if (url.startsWith("file:")) {
    const pathname = new URL(url).pathname;
    if (url.endsWith(".md") && (pathname.includes("/crates/core/prompts/") || pathname.includes("/xmatrix-hub-prebundle-"))) {
      return { shortCircuit: true, format: "module",
        source: `export default ${JSON.stringify(await readFile(new URL(url), "utf8"))};` };
    }
    if (url.endsWith(".mjs") && pathname.includes("/xmatrix-hub-prebundle-")) {
      return { shortCircuit: true, format: "module",
        source: await readFile(new URL(url), "utf8") };
    }
  }
  return nextLoad(url, context);
}
