import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { build } from "vite";
import { browserOptions, root as webRoot } from "./scripts/web-bundler.mjs";
import { resolveMermaidVendorInfo, copyMermaidVendorAssets, mermaidStaticEntryRelativePath } from "./mermaid-vendor.mjs";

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

test("the browser loads the vendor module by URL without bundling the dependency graph", async () => {
  const result = await build({
    ...browserOptions, configFile: false, logLevel: "silent",
    build: {
      write: false, minify: false,
      rolldownOptions: { input: "@/components/document/mermaid-library-loader", preserveEntrySignatures: "strict" },
    },
  });
  const chunks = result.output.filter(file => file.type === "chunk");
  assert.equal(chunks.length, 1);
  assert.ok(Object.keys(chunks[0].modules).some(file => file === webRoot + "mermaid-browser-loader.mjs"));
  assert.match(chunks[0].code, /import\(/u);
  assert.ok(chunks[0].code.includes(mermaidStaticEntryRelativePath(resolveMermaidVendorInfo().version)));
  assert.ok(!Object.keys(chunks[0].modules).some(file => file.includes("/node_modules/mermaid/")));
});
