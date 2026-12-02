const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

let installed = false;

function transpileTypeScript(source, { fileName, jsx } = {}) {
  return ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      ...(jsx || fileName?.endsWith(".tsx") ? { jsx: ts.JsxEmit.ReactJSX } : {}),
    },
  }).outputText;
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
  Module._extensions[".ts"] = Module._extensions[".tsx"] = (target, filename) => {
    target._compile(transpileTypeScript(fs.readFileSync(filename, "utf8"), { fileName: filename, jsx: true }), filename);
  };
}

function evalTypeScriptModule(
  source,
  { fileName, jsx, globals = {}, mocks, fallbackRequire = require, bindings } = {},
) {
  const code = transpileTypeScript(source, { fileName, jsx });
  const loaded = { exports: {} };
  const resolveRequire = (specifier) => {
    if (typeof mocks === "function") {
      const mocked = mocks(specifier);
      if (mocked !== undefined) return mocked;
    } else if (mocks && Object.prototype.hasOwnProperty.call(mocks, specifier)) {
      return mocks[specifier];
    }
    if (fallbackRequire === null) throw new Error(`Unexpected import: ${specifier}`);
    return fallbackRequire(specifier);
  };
  if (bindings) {
    new Function("module", "exports", "require", ...Object.keys(bindings), code)(
      loaded,
      loaded.exports,
      resolveRequire,
      ...Object.values(bindings),
    );
  } else {
    vm.runInNewContext(code, {
      module: loaded,
      exports: loaded.exports,
      ...globals,
      require: resolveRequire,
    });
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
