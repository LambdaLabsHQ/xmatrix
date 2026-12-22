"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { transpileTypeScript } = require("./typescript-require.cjs");

const WEB_SRC = path.resolve(__dirname, "../..");

/** Isolated module loader with dependency overrides for React SSR component tests. */
function createIsolatedTsLoader(baseDir, overrides = {}) {
  const modules = new Map();
  function resolveLocal(fromDir, id) {
    const base = id.startsWith("@/")
      ? path.join(WEB_SRC, id.slice(2))
      : path.resolve(fromDir, id);
    const candidates = [
      `${base}.ts`,
      `${base}.tsx`,
      path.join(base, "index.ts"),
      path.join(base, "index.tsx"),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  }
  function load(file) {
    const abs = path.resolve(baseDir, file);
    if (modules.has(abs)) return modules.get(abs);
    const compiled = transpileTypeScript(fs.readFileSync(abs, "utf8"), { fileName: abs, jsx: abs.endsWith(".tsx") });
    const mod = { exports: {} };
    modules.set(abs, mod.exports);
    const wrapped = `${compiled}\n//# sourceURL=${pathToFileURL(abs).href}`;
    new Function("exports", "require", "module", wrapped)(
      mod.exports,
      (id) => {
        if (Object.prototype.hasOwnProperty.call(overrides, id)) return overrides[id];
        if (id.startsWith(".") || id.startsWith("@/")) {
          const target = resolveLocal(path.dirname(abs), id);
          if (target) {
            const relKey = path.relative(baseDir, target);
            if (Object.prototype.hasOwnProperty.call(overrides, relKey)) return overrides[relKey];
            return load(target);
          }
        }
        return require(id);
      },
      mod,
    );
    modules.set(abs, mod.exports);
    return mod.exports;
  }
  return { load };
}

module.exports = { createIsolatedTsLoader };
