import { existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

// ESM resolve hook for platform-preload.mjs. Async module.register hooks leave
// CommonJS require() and require.cache untouched (miniflare depends on them).
const stub = new URL("./unexpected-platform-construction.mjs", import.meta.url).href;
const hubSrcDir = fileURLToPath(new URL("../../src", import.meta.url));
const hubSrcPrefix = `${hubSrcDir}${path.sep}`;
const pretranspiledSrc = process.env.XMATRIX_HUB_PRETRANSPILED_SRC?.trim() || "";
const pretranspiledPrefix = pretranspiledSrc ? `${pretranspiledSrc}${path.sep}` : "";

let cachedEsbuild;
function loadEsbuild() {
  if (cachedEsbuild) return cachedEsbuild;
  const requireFromHere = createRequire(import.meta.url);
  cachedEsbuild = createRequire(requireFromHere.resolve("tsx/package.json"))("esbuild");
  return cachedEsbuild;
}

function isFile(filePath) {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

const candidateCache = new Map();
function resolveSourceCandidate(candidate) {
  if (candidateCache.has(candidate)) return candidateCache.get(candidate);
  let resolved = null;
  if (isFile(candidate)) resolved = candidate;
  else if (candidate.endsWith(".js")) {
    const tsPeer = `${candidate.slice(0, -3)}.ts`;
    if (isFile(tsPeer)) resolved = tsPeer;
  }
  if (!resolved) {
    for (const suffix of [".ts", ".js", ".mjs", `${path.sep}index.ts`, `${path.sep}index.js`, `${path.sep}index.mjs`]) {
      const withSuffix = `${candidate}${suffix}`;
      if (isFile(withSuffix)) {
        resolved = withSuffix;
        break;
      }
    }
  }
  candidateCache.set(candidate, resolved);
  return resolved;
}

function mapPretranspiledParentPath(parentUrl) {
  if (!parentUrl || !parentUrl.startsWith("file:")) return { parentPath: null, logicalParentPath: null, fromPretranspiled: false };
  const parentPath = fileURLToPath(parentUrl);
  if (pretranspiledPrefix && parentPath.startsWith(pretranspiledPrefix)) {
    const relativeParent = parentPath.slice(pretranspiledPrefix.length);
    return {
      parentPath,
      logicalParentPath: path.join(hubSrcDir, relativeParent),
      fromPretranspiled: true,
    };
  }
  return { parentPath, logicalParentPath: parentPath, fromPretranspiled: false };
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("cloudflare:")) return { shortCircuit: true, url: stub };
  if (specifier.startsWith("file:") && specifier.includes("/xmatrix-hub-prebundle-")) {
    return { shortCircuit: true, url: specifier, format: "module" };
  }
  if (!pretranspiledSrc) return nextResolve(specifier, context);

  const { logicalParentPath, fromPretranspiled } = mapPretranspiledParentPath(context.parentURL);
  const isPathLike = specifier.startsWith(".") || specifier.startsWith("/") || specifier.startsWith("file:");
  if (!isPathLike) {
    if (fromPretranspiled && logicalParentPath) {
      return nextResolve(specifier, { ...context, parentURL: pathToFileURL(logicalParentPath).href });
    }
    return nextResolve(specifier, context);
  }

  const candidate = specifier.startsWith("file:")
    ? fileURLToPath(specifier)
    : specifier.startsWith("/")
      ? specifier
      : logicalParentPath
        ? path.resolve(path.dirname(logicalParentPath), specifier)
        : null;
  if (!candidate) return nextResolve(specifier, context);

  const resolvedSource = resolveSourceCandidate(candidate);
  if (resolvedSource && resolvedSource.endsWith(".ts") && !resolvedSource.endsWith(".d.ts")) {
    if (resolvedSource.startsWith(hubSrcPrefix)) {
      const transpiledPath = path.join(
        pretranspiledSrc,
        resolvedSource.slice(hubSrcPrefix.length).replace(/\.ts$/u, ".js"),
      );
      if (existsSync(transpiledPath)) {
        return { shortCircuit: true, url: pathToFileURL(transpiledPath).href, format: "module" };
      }
    }
    return { shortCircuit: true, url: pathToFileURL(resolvedSource).href, format: "module" };
  }
  if (resolvedSource && fromPretranspiled) {
    return { shortCircuit: true, url: pathToFileURL(resolvedSource).href };
  }
  return nextResolve(specifier, context);
}

// Wrangler imports the repository prompt documents as Text modules (both from
// source under `/crates/core/prompts/` and `/packages/hub/prompts/`, and inside
// prebundled test workers).
// Prebundled test worker `.js`/`.mjs` files and pre-transpiled Hub sources are
// already valid ESM; load them directly without spawning `tsx` in every worker.
export async function load(url, context, nextLoad) {
  if (url.startsWith("file:")) {
    const pathname = fileURLToPath(url);
    if (
      pathname.endsWith(".md") && (
        pathname.includes(`${path.sep}crates${path.sep}core${path.sep}prompts${path.sep}`)
        || pathname.includes(`${path.sep}packages${path.sep}hub${path.sep}prompts${path.sep}`)
        || pathname.includes("/xmatrix-hub-prebundle-")
        || pathname.includes("\\xmatrix-hub-prebundle-")
      )
    ) {
      return {
        shortCircuit: true,
        format: "module",
        source: `export default ${JSON.stringify(await readFile(pathname, "utf8"))};`,
      };
    }
    if ((pathname.endsWith(".mjs") || pathname.endsWith(".js")) && (pathname.includes("/xmatrix-hub-prebundle-") || pathname.includes("\\xmatrix-hub-prebundle-"))) {
      return {
        shortCircuit: true,
        format: "module",
        source: await readFile(pathname, "utf8"),
      };
    }
    if (pretranspiledSrc) {
      if (pathname.endsWith(".json") && context.importAttributes?.type !== "json") {
        return {
          shortCircuit: true,
          format: "module",
          source: `export default ${await readFile(pathname, "utf8")};`,
        };
      }
      if (pathname.endsWith(".ts") && !pathname.endsWith(".d.ts")) {
        const source = await readFile(pathname, "utf8");
        const { code } = loadEsbuild().transformSync(source, {
          loader: "ts",
          format: "esm",
          target: "node22",
          sourcefile: pathname,
        });
        return { shortCircuit: true, format: "module", source: code };
      }
    }
  }
  return nextLoad(url, context);
}
