// Loaded with --import into every Hub test process (packages/hub/test/run-suite.mjs).
// Node has no cloudflare:* modules. Worker sources import them, and tests import
// those sources statically, so the redirect must exist before any test module
// evaluates: every cloudflare:* specifier resolves to a stub whose platform
// classes throw if an injected test port ever constructs them.
import { readFileSync, statSync } from "node:fs";
import Module, { createRequire, register, registerHooks } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { loadSync, readProtocolExportEntries, resolveSync } from "./platform-preload-hooks.mjs";

if (typeof registerHooks === "function") {
  registerHooks({ resolve: resolveSync, load: loadSync });
} else {
  register(new URL("./platform-preload-hooks.mjs", import.meta.url));
}

// When Hub sources are pre-transpiled (`XMATRIX_HUB_PRETRANSPILED_SRC`), the
// suite runs without `--import tsx`. Support the handful of tests that use
// `createRequire(new URL("../src/...", import.meta.url))` to load sibling `.ts`
// files (and workspace `@xmatrix/protocol` / `@xmatrix/db` TypeScript sources)
// via CommonJS, while leaving `node_modules` (e.g. miniflare) untouched.
const hasPretranspiledWorkspace = Boolean(
  process.env.XMATRIX_HUB_PRETRANSPILED_SRC?.trim()
  || process.env.XMATRIX_HUB_PRETRANSPILED_DB_SRC?.trim()
  || process.env.XMATRIX_HUB_PRETRANSPILED_PROTOCOL_SRC?.trim()
  || process.env.XMATRIX_HUB_PRETRANSPILED_BILLING_OFFICIAL_SRC?.trim(),
);
if (hasPretranspiledWorkspace && !Module._extensions[".ts"]) {
  const packagesDir = fileURLToPath(new URL("../../..", import.meta.url));
  const workspaceSrcPrefixes = [
    `${path.join(packagesDir, "hub", "src")}${path.sep}`,
    `${path.join(packagesDir, "db", "src")}${path.sep}`,
    `${path.join(packagesDir, "protocol", "src")}${path.sep}`,
    `${path.join(packagesDir, "billing-official", "src")}${path.sep}`,
  ];
  let cachedEsbuild;
  const loadEsbuild = () => {
    if (cachedEsbuild) return cachedEsbuild;
    const requireFromHere = createRequire(import.meta.url);
    cachedEsbuild = createRequire(requireFromHere.resolve("tsx/package.json"))("esbuild");
    return cachedEsbuild;
  };
  const isFile = (filePath) => {
    try {
      return statSync(filePath).isFile();
    } catch {
      return false;
    }
  };
  const workspaceCjsTargets = new Map();
  if (process.env.XMATRIX_HUB_PRETRANSPILED_PROTOCOL_SRC?.trim()) {
    for (const { specifier, relTs } of readProtocolExportEntries(packagesDir)) {
      const sourcePath = path.join(packagesDir, "protocol", "src", relTs);
      if (isFile(sourcePath)) {
        workspaceCjsTargets.set(specifier, sourcePath);
      }
    }
  }
  if (process.env.XMATRIX_HUB_PRETRANSPILED_BILLING_OFFICIAL_SRC?.trim()) {
    const billingOfficialEntry = path.join(packagesDir, "billing-official", "src", "index.ts");
    if (isFile(billingOfficialEntry)) {
      workspaceCjsTargets.set("@xmatrix/billing-official", billingOfficialEntry);
    }
  }
  const originalResolveFilename = Module._resolveFilename;
  Module._resolveFilename = function resolveHubTypeScript(request, parent, isMain, options) {
    const workspaceTarget = workspaceCjsTargets.get(request);
    if (workspaceTarget) return workspaceTarget;
    try {
      return originalResolveFilename.call(this, request, parent, isMain, options);
    } catch (error) {
      const parentFilename = parent?.filename;
      if (
        error?.code === "MODULE_NOT_FOUND"
        && parentFilename
        && workspaceSrcPrefixes.some((prefix) => parentFilename.startsWith(prefix))
        && (request.startsWith(".") || request.endsWith(".ts"))
      ) {
        const candidate = path.resolve(path.dirname(parentFilename), request);
        const tsPeer = candidate.endsWith(".js") ? `${candidate.slice(0, -3)}.ts` : null;
        for (const next of [
          candidate,
          ...(tsPeer ? [tsPeer] : []),
          `${candidate}.ts`,
          `${candidate}${path.sep}index.ts`,
        ]) {
          if (isFile(next)) return next;
        }
      }
      throw error;
    }
  };
  Module._extensions[".ts"] = function loadHubTypeScriptCjs(cjsModule, filename) {
    const source = readFileSync(filename, "utf8");
    const { code } = loadEsbuild().transformSync(source, {
      loader: "ts",
      format: "cjs",
      target: "node22",
      sourcefile: filename,
    });
    cjsModule._compile(code, filename);
  };
}
