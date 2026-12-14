import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import MermaidVendorAssetsPlugin, {
  copyMermaidVendorAssets,
  createMermaidLoaderReplacementPlugin,
  mermaidStaticEntryRelativePath,
  resolveMermaidVendorInfo,
} from "./mermaid-vendor-webpack.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const nextWebpack = require("next/dist/compiled/webpack/webpack");
nextWebpack.init();
const { webpack } = nextWebpack;

async function runWebpackBuild(config) {
  const compiler = webpack(config);
  try {
    const stats = await new Promise((resolve, reject) => {
      compiler.run((err, result) => {
        if (err) reject(err);
        else if (result?.hasErrors()) reject(new Error(result.toString({ all: false, errors: true })));
        else resolve(result);
      });
    });
    return [...stats.compilation.modules].map((mod) => mod.identifier?.() ?? "");
  } finally {
    await new Promise((resolve, reject) => compiler.close((err) => (err ? reject(err) : resolve())));
  }
}

test("resolveMermaidVendorInfo points to self-contained pre-minified Mermaid ESM assets", () => {
  const info = resolveMermaidVendorInfo();
  assert.match(info.version, /^\d+\.\d+\.\d+/u);
  assert.ok(existsSync(info.entryFile), "mermaid.esm.min.mjs must exist");
  assert.ok(existsSync(info.chunksDir), "chunks/mermaid.esm.min must exist");

  const entrySource = readFileSync(info.entryFile, "utf8");
  assert.ok(entrySource.includes("./chunks/mermaid.esm.min/"), "entry must load relative ESM chunks");
  // Guard against a future Mermaid upgrade introducing bare npm imports into the prebuilt browser ESM entry.
  const staticImports = [...entrySource.matchAll(/(?:^|[;{}])\s*import\s*(?:[^"'`]+?\s*from\s*)?["']([^"']+)["']/gu)].map((m) => m[1]);
  const dynamicImports = [...entrySource.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/gu)].map((m) => m[1]);
  const bareImports = [...staticImports, ...dynamicImports].filter((spec) => !spec.startsWith("./") && !spec.startsWith("../"));
  assert.deepEqual(bareImports, [], `unexpected bare imports in mermaid.esm.min.mjs: ${bareImports.join(", ")}`);
});

test("copyMermaidVendorAssets copies only .mjs files, prunes stale versions/chunks, and is idempotent", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "xmatrix-mermaid-copy-"));
  try {
    const srcDir = path.join(root, "vendor");
    const chunksDir = path.join(srcDir, "chunks", "mermaid.esm.min");
    mkdirSync(chunksDir, { recursive: true });
    const entryFile = path.join(srcDir, "mermaid.esm.min.mjs");
    writeFileSync(entryFile, "export default { render() {} };\n");
    writeFileSync(path.join(chunksDir, "flowDiagram-ABC123.mjs"), "export const diagram = {};\n");
    writeFileSync(path.join(chunksDir, "flowDiagram-ABC123.mjs.map"), "{\"version\":3}\n");

    const outDir = path.join(root, "out");
    const staleVersionDir = path.join(outDir, "static", "mermaid", "11.0.0");
    mkdirSync(staleVersionDir, { recursive: true });
    writeFileSync(path.join(staleVersionDir, "mermaid.esm.min.mjs"), "old");

    const staleChunkDir = path.join(outDir, "static", "mermaid", "12.4.1", "chunks", "mermaid.esm.min");
    mkdirSync(staleChunkDir, { recursive: true });
    writeFileSync(path.join(staleChunkDir, "orphan-OLD.mjs"), "old");

    const vendorInfo = { version: "12.4.1", entryFile, chunksDir };
    const first = copyMermaidVendorAssets(outDir, vendorInfo);
    assert.equal(first.chunkCount, 1);
    assert.equal(first.copiedFiles, 2);
    assert.equal(existsSync(staleVersionDir), false, "stale mermaid version directory should be pruned");
    assert.equal(existsSync(path.join(staleChunkDir, "orphan-OLD.mjs")), false, "orphan chunk should be pruned");
    assert.deepEqual(readdirSync(staleChunkDir), ["flowDiagram-ABC123.mjs"], ".map files must not be copied");

    const second = copyMermaidVendorAssets(outDir, vendorInfo);
    assert.equal(second.copiedFiles, 0, "unchanged files should be skipped on warm rebuilds");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Next webpack replacement keeps mermaid out of server and client bundles even with JsConfigPathsPlugin", async () => {
  const { JsConfigPathsPlugin } = require("next/dist/build/webpack/plugins/jsconfig-paths-plugin");
  const root = mkdtempSync(path.join(os.tmpdir(), "xmatrix-mermaid-webpack-"));
  const vendorInfo = resolveMermaidVendorInfo();
  const staticEntry = mermaidStaticEntryRelativePath(vendorInfo.version);

  try {
    const entryPath = path.join(root, "entry.mjs");
    writeFileSync(
      entryPath,
      'import { importMermaidLibrary } from "@/components/document/mermaid-library-loader";\nglobalThis.__loadMermaid = importMermaidLibrary;\n',
    );

    const baseConfig = {
      mode: "production",
      context: root,
      entry: entryPath,
      resolve: {
        extensions: [".ts", ".tsx", ".mjs", ".js"],
        alias: { mermaid: false },
        plugins: [new JsConfigPathsPlugin({ "@/*": ["./src/*"] }, __dirname)],
      },
      optimization: { minimize: false },
    };

    const serverOut = path.join(root, "server");
    const serverModules = await runWebpackBuild({
      ...baseConfig,
      target: "node",
      output: { path: serverOut, filename: "server.cjs", library: { type: "commonjs2" } },
      plugins: [createMermaidLoaderReplacementPlugin(webpack, path.join(__dirname, "mermaid-server-stub.mjs"))],
    });
    assert.equal(serverModules.some((id) => id.includes("node_modules/mermaid")), false, "server bundle must not compile mermaid");
    assert.equal(existsSync(path.join(serverOut, staticEntry)), false, "server build must not copy browser assets");

    const clientOut = path.join(root, "client");
    const clientModules = await runWebpackBuild({
      ...baseConfig,
      target: "web",
      output: { path: clientOut, filename: "client.js", publicPath: "/_next/" },
      plugins: [
        createMermaidLoaderReplacementPlugin(webpack, path.join(__dirname, "mermaid-browser-loader.mjs")),
        new webpack.DefinePlugin({
          __XMATRIX_MERMAID_STATIC_ENTRY__: JSON.stringify(staticEntry),
        }),
        new MermaidVendorAssetsPlugin(vendorInfo),
      ],
    });
    assert.equal(clientModules.some((id) => id.includes("node_modules/mermaid")), false, "client bundle must not compile mermaid");
    const clientCode = readFileSync(path.join(clientOut, "client.js"), "utf8");
    assert.ok(clientCode.includes(staticEntry), "client loader must reference versioned static mermaid entry");
    assert.ok(clientCode.includes("import(/* webpackIgnore: true */"), "client loader must preserve native dynamic import");
    assert.ok(existsSync(path.join(clientOut, staticEntry)), "plugin must populate static mermaid entry");
    assert.ok(
      readdirSync(path.join(clientOut, "static", "mermaid", vendorInfo.version, "chunks", "mermaid.esm.min")).length > 50,
      "plugin must populate lazy diagram chunks",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
