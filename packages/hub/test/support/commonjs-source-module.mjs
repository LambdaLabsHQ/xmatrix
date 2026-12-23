import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

let cachedEsbuild;
function loadEsbuild() {
  if (cachedEsbuild) return cachedEsbuild;
  const requireFromHere = createRequire(import.meta.url);
  const tsxEntry = requireFromHere.resolve("tsx");
  cachedEsbuild = createRequire(tsxEntry)("esbuild");
  return cachedEsbuild;
}

const compiledCache = new Map();
const preloadedFallbackCache = new Map();

async function preloadMbtFallbacks(sourcefile, source) {
  const specs = new Set();
  const re = /from\s+["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\)/g;
  for (const match of source.matchAll(re)) {
    const spec = match[1] ?? match[2];
    if (!spec) continue;
    if (spec.startsWith("#mbt/") || spec === "./mbt-json" || spec === "../mbt-json" || spec.endsWith("/mbt-json")) {
      specs.add(spec);
    }
  }
  const fallbacks = new Map();
  for (const spec of specs) {
    const cacheKey = spec.startsWith("#mbt/") ? spec : path.resolve(path.dirname(sourcefile), spec);
    let modPromise = preloadedFallbackCache.get(cacheKey);
    if (!modPromise) {
      if (spec.startsWith("#mbt/")) {
        modPromise = import(spec);
      } else {
        const tsPath = cacheKey.endsWith(".ts") ? cacheKey : `${cacheKey}.ts`;
        modPromise = (async () => {
          const { shieldLoneSurrogatesInString, unshieldLoneSurrogatesInValue } = await import("@xmatrix/protocol");
          const protocolMod = { shieldLoneSurrogatesInString, unshieldLoneSurrogatesInValue };
          const loadMod = await compileCommonJsSourceModule(tsPath);
          return loadMod((dep) => (dep === "@xmatrix/protocol" ? protocolMod : {}));
        })();
      }
      preloadedFallbackCache.set(cacheKey, modPromise);
    }
    fallbacks.set(spec, await modPromise);
  }
  return fallbacks;
}

/** Compile once per source file per process; each evaluation gets its own exports and explicit import boundary. */
export async function compileCommonJsSourceModule(filePath) {
  const sourcefile = typeof filePath === "string" ? filePath : filePath instanceof URL ? fileURLToPath(filePath) : String(filePath);
  let compiledPromise = compiledCache.get(sourcefile);
  if (!compiledPromise) {
    compiledPromise = (async () => {
      const source = await readFile(sourcefile, "utf8");
      const [transformed, fallbacks] = await Promise.all([
        loadEsbuild().transform(source, {
          format: "cjs",
          loader: "ts",
          target: "es2022",
          sourcefile,
        }),
        preloadMbtFallbacks(sourcefile, source),
      ]);
      const outputText = transformed.code;
      const compiledFn = new Function("require", "exports", "module", outputText);
      return { outputText, compiledFn, fallbacks };
    })();
    compiledCache.set(sourcefile, compiledPromise);
  }
  const { outputText, compiledFn, fallbacks } = await compiledPromise;
  return (resolveImport, context) => {
    const wrappedResolve = (spec) => {
      if (fallbacks.has(spec)) {
        try {
          const resolved = resolveImport(spec);
          if (resolved && typeof resolved === "object" && Object.keys(resolved).length > 0) {
            return resolved;
          }
        } catch {
          // Strict test loaders throw for unmocked internal MoonBit bundles (`#mbt/*`, `./mbt-json`).
        }
        return fallbacks.get(spec);
      }
      return resolveImport(spec);
    };
    const cjsModule = { exports: {} };
    if (context) {
      runInNewContext(outputText, {
        ...context,
        exports: cjsModule.exports,
        module: cjsModule,
        require: wrappedResolve,
      });
    } else {
      compiledFn(wrappedResolve, cjsModule.exports, cjsModule);
    }
    return cjsModule.exports;
  };
}

/** Evaluate one repository module against the test's explicit import boundary. */
export async function loadCommonJsSourceModule(filePath, resolveImport) {
  return (await compileCommonJsSourceModule(filePath))(resolveImport);
}
