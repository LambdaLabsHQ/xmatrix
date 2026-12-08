import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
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

/** Compile once per source file per process; each evaluation gets its own exports and explicit import boundary. */
export async function compileCommonJsSourceModule(path) {
  const sourcefile = typeof path === "string" ? path : path instanceof URL ? fileURLToPath(path) : String(path);
  let compiledPromise = compiledCache.get(sourcefile);
  if (!compiledPromise) {
    compiledPromise = (async () => {
      const source = await readFile(sourcefile, "utf8");
      const { code: outputText } = await loadEsbuild().transform(source, {
        format: "cjs",
        loader: "ts",
        target: "es2022",
        sourcefile,
      });
      const compiledFn = new Function("require", "exports", "module", outputText);
      return { outputText, compiledFn };
    })();
    compiledCache.set(sourcefile, compiledPromise);
  }
  const { outputText, compiledFn } = await compiledPromise;
  return (resolveImport, context) => {
    const cjsModule = { exports: {} };
    if (context) {
      runInNewContext(outputText, {
        ...context,
        exports: cjsModule.exports,
        module: cjsModule,
        require: resolveImport,
      });
    } else {
      compiledFn(resolveImport, cjsModule.exports, cjsModule);
    }
    return cjsModule.exports;
  };
}

/** Evaluate one repository module against the test's explicit import boundary. */
export async function loadCommonJsSourceModule(path, resolveImport) {
  return (await compileCommonJsSourceModule(path))(resolveImport);
}
