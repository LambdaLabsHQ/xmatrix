const { hash, randomUUID } = require("node:crypto");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const vm = require("node:vm");

let installed = false;
let esbuildModule = null;
let esbuildLoadAttempted = false;
let tsModule = null;
const cacheDir = path.resolve(__dirname, "../../../node_modules/.cache/xmatrix-ts-require-v1");
let cacheDirReady = false;

Module.enableCompileCache?.();

function loadEsbuild() {
  if (!esbuildLoadAttempted) {
    esbuildLoadAttempted = true;
    try {
      esbuildModule = require("esbuild");
    } catch {
      esbuildModule = null;
    }
  }
  return esbuildModule;
}

function loadTypeScript() {
  if (!tsModule) tsModule = require("typescript");
  return tsModule;
}

function readCachedTranspile(cacheKey) {
  try {
    return fs.readFileSync(path.join(cacheDir, `${cacheKey}.cjs`), "utf8");
  } catch {
    return null;
  }
}

function writeCachedTranspile(cacheKey, outputText) {
  let tmp = null;
  try {
    if (!cacheDirReady) {
      fs.mkdirSync(cacheDir, { recursive: true, mode: 0o700 });
      cacheDirReady = true;
    }
    const target = path.join(cacheDir, `${cacheKey}.cjs`);
    tmp = path.join(cacheDir, `${cacheKey}.${process.pid}.${randomUUID()}.tmp`);
    fs.writeFileSync(tmp, outputText, { encoding: "utf8", flag: "wx", mode: 0o600 });
    fs.renameSync(tmp, target);
    tmp = null;
  } catch {
    if (tmp) {
      try {
        fs.unlinkSync(tmp);
      } catch {
        // Best-effort cleanup of partial temp file.
      }
    }
    // Disk cache is purely opportunistic; never fail a test on cache contention.
  }
}

function transpileTypeScript(source, { fileName, jsx } = {}) {
  const isExplicitTs = Boolean(fileName && /\.[cm]?ts$/u.test(fileName));
  const useJsx = isExplicitTs ? false : Boolean(jsx || fileName?.endsWith(".tsx"));
  const withSourceMap = Boolean(process.env.NODE_V8_COVERAGE);
  const esbuild = loadEsbuild();
  const compilerTag = esbuild ? "esbuild-v1" : "ts-v1";
  const cacheKey = hash(
    "sha1",
    `${compilerTag}:${useJsx ? "1" : "0"}:${withSourceMap ? "1" : "0"}\0${fileName || ""}\0${source}`,
  );
  const cached = readCachedTranspile(cacheKey);
  if (cached !== null) return cached;
  let outputText;
  if (esbuild) {
    outputText = esbuild.transformSync(source, {
      loader: useJsx ? "tsx" : "ts",
      format: "cjs",
      target: "es2022",
      ...(useJsx ? { jsx: "automatic" } : {}),
      ...(withSourceMap ? { sourcemap: "inline" } : {}),
      ...(fileName ? { sourcefile: fileName } : {}),
    }).code;
  } else {
    const ts = loadTypeScript();
    outputText = ts.transpileModule(source, {
      fileName,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        ...(withSourceMap ? { inlineSourceMap: true } : {}),
        ...(useJsx ? { jsx: ts.JsxEmit.ReactJSX } : {}),
      },
    }).outputText;
  }
  writeCachedTranspile(cacheKey, outputText);
  return outputText;
}

function installTypeScriptRequire() {
  if (installed) return;
  installed = true;
  // `@/` names the app's `src/`, as its tsconfig maps it.
  const src = path.resolve(__dirname, "../..");
  const resolveFilename = Module._resolveFilename;
  Module._resolveFilename = function (request, ...rest) {
    return resolveFilename.call(this, request.startsWith("@/") ? path.join(src, request.slice(2)) : request, ...rest);
  };
  Module._extensions[".ts"] = (target, filename) => {
    target._compile(transpileTypeScript(fs.readFileSync(filename, "utf8"), { fileName: filename, jsx: false }), filename);
  };
  Module._extensions[".tsx"] = (target, filename) => {
    target._compile(transpileTypeScript(fs.readFileSync(filename, "utf8"), { fileName: filename, jsx: true }), filename);
  };
}

function evalTypeScriptModule(
  source,
  { fileName, jsx, globals = {}, mocks, fallbackRequire = require, bindings } = {},
) {
  const code = transpileTypeScript(source, { fileName, jsx });
  const initialExports = {};
  const loaded = { exports: initialExports };
  const resolveRequire = (specifier) => {
    if (typeof mocks === "function") {
      const mocked = mocks(specifier);
      if (mocked !== undefined) return mocked;
    } else if (mocks && Object.prototype.hasOwnProperty.call(mocks, specifier)) {
      return mocks[specifier];
    }
    if (specifier === "#mbt" || specifier.startsWith("#mbt/")) {
      return require(specifier);
    }
    if (fallbackRequire === null) throw new Error(`Unexpected import: ${specifier}`);
    return fallbackRequire(specifier);
  };
  const sourceUrl = fileName && path.isAbsolute(fileName) ? pathToFileURL(fileName).href : undefined;
  if (bindings) {
    const body = sourceUrl ? `${code}\n//# sourceURL=${sourceUrl}` : code;
    new Function("module", "exports", "require", ...Object.keys(bindings), body)(
      loaded,
      loaded.exports,
      resolveRequire,
      ...Object.values(bindings),
    );
  } else {
    vm.runInNewContext(
      code,
      {
        module: loaded,
        exports: loaded.exports,
        ...globals,
        require: resolveRequire,
      },
      sourceUrl ? { filename: sourceUrl } : undefined,
    );
  }
  if (loaded.exports !== initialExports && loaded.exports && typeof loaded.exports === "object") {
    for (const [key, value] of Object.entries(initialExports)) {
      if (!Object.prototype.hasOwnProperty.call(loaded.exports, key)) {
        Object.defineProperty(loaded.exports, key, {
          value,
          enumerable: true,
          configurable: true,
          writable: true,
        });
      }
    }
  }
  return loaded.exports;
}

function loadTypeScriptModule(filePath, options = {}) {
  return evalTypeScriptModule(fs.readFileSync(filePath, "utf8"), { fileName: filePath, ...options });
}

module.exports = {
  evalTypeScriptModule,
  installTypeScriptRequire,
  loadTypeScriptModule,
  transpileTypeScript,
};
