import { strict as assert } from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import * as vite from "vite";
import {
  copyKatexVendorAssets,
  katexStaticCssRelativePath,
  katexStaticEntryRelativePath,
  resolveKatexVendorInfo,
} from "./katex-vendor.mjs";
import { browserOptions, root as webRoot } from "./scripts/web-bundler.mjs";

test("resolveKatexVendorInfo points to self-contained KaTeX ESM, CSS, and WOFF2 fonts", () => {
  const info = resolveKatexVendorInfo();
  assert.match(info.version, /^\d+\.\d+\.\d+/u);
  assert.ok(fs.existsSync(info.entryFile), "katex.mjs must exist");
  assert.ok(fs.existsSync(info.cssFile), "katex-swap.min.css must exist");
  assert.ok(fs.existsSync(info.fontsDir), "fonts/ directory must exist");

  const entrySource = fs.readFileSync(info.entryFile, "utf8");
  const staticImports = [...entrySource.matchAll(/(?:^|[;{}])\s*import\s*(?:[^"'`]+?\s*from\s*)?["']([^"']+)["']/gu)].map((m) => m[1]);
  assert.deepEqual(staticImports, [], `unexpected imports in katex.mjs: ${staticImports.join(", ")}`);
});

test("copyKatexVendorAssets strips legacy font fallbacks, copies .woff2 fonts, and prunes stale versions", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-katex-copy-"));
  try {
    const srcDir = path.join(root, "vendor");
    const fontsDir = path.join(srcDir, "fonts");
    fs.mkdirSync(fontsDir, { recursive: true });
    const entryFile = path.join(srcDir, "katex.mjs");
    const cssFile = path.join(srcDir, "katex-swap.min.css");
    fs.writeFileSync(entryFile, "export default { renderToString() {} };\n");
    fs.writeFileSync(
      cssFile,
      '@font-face{font-family:KaTeX_Main;src:url(fonts/KaTeX_Main-Regular.woff2) format("woff2"),url(fonts/KaTeX_Main-Regular.woff) format("woff"),url(fonts/KaTeX_Main-Regular.ttf) format("truetype")}',
    );
    fs.writeFileSync(path.join(fontsDir, "KaTeX_Main-Regular.woff2"), "woff2");
    fs.writeFileSync(path.join(fontsDir, "KaTeX_Main-Regular.woff"), "woff");
    fs.writeFileSync(path.join(fontsDir, "KaTeX_Main-Regular.ttf"), "ttf");

    const outDir = path.join(root, "out");
    const staleVersionDir = path.join(outDir, "static", "katex", "0.16.0");
    fs.mkdirSync(staleVersionDir, { recursive: true });
    fs.writeFileSync(path.join(staleVersionDir, "katex.mjs"), "old");

    const vendorInfo = { version: "0.19.1", entryFile, cssFile, fontsDir };
    const first = copyKatexVendorAssets(outDir, vendorInfo);
    assert.equal(first.fontCount, 1);
    assert.equal(first.copiedFiles, 3);
    assert.equal(fs.existsSync(staleVersionDir), false, "stale katex version directory should be pruned");

    const writtenCss = fs.readFileSync(path.join(first.targetDir, "katex-swap.min.css"), "utf8");
    assert.ok(writtenCss.includes(".woff2"), "WOFF2 font reference must remain");
    assert.ok(!writtenCss.includes(".woff)") && !writtenCss.includes(".ttf)"), "legacy font fallbacks must be stripped");
    assert.deepEqual(fs.readdirSync(path.join(first.targetDir, "fonts")), ["KaTeX_Main-Regular.woff2"]);

    const second = copyKatexVendorAssets(outDir, vendorInfo);
    assert.equal(second.copiedFiles, 0, "unchanged files should be skipped on warm rebuilds");

    fs.writeFileSync(cssFile, '@font-face{font-family:KaTeX_Main;src:url(fonts/KaTeX_Main-Bold.woff2) format("woff2")}');
    const third = copyKatexVendorAssets(outDir, vendorInfo);
    assert.equal(third.copiedFiles, 1, "modified stylesheet should be rewritten atomically");
    assert.ok(fs.readFileSync(path.join(first.targetDir, "katex-swap.min.css"), "utf8").includes("Bold.woff2"));
    assert.deepEqual(
      fs.readdirSync(first.targetDir).filter((name) => name.endsWith(".tmp")),
      [],
      "atomic write must not leave temporary files behind",
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the browser loads KaTeX by static URL without bundling node_modules/katex", async () => {
  const info = resolveKatexVendorInfo();
  const buildResult = await vite.build({
    ...browserOptions,
    configFile: false,
    logLevel: "silent",
    build: {
      minify: false,
      write: false,
      rolldownOptions: {
        preserveEntrySignatures: "strict",
        input: "@/components/document/katex-library-loader",
      },
    },
  });
  const [chunk] = buildResult.output.filter((asset) => asset.type === "chunk");
  assert.ok(chunk, "expected single chunk for katex loader");
  const loadedModules = Object.keys(chunk.modules);
  assert.ok(loadedModules.includes(`${webRoot}katex-browser-loader.mjs`));
  assert.ok(!loadedModules.some((file) => file.includes("/node_modules/katex/")));
  assert.ok(chunk.code.includes(katexStaticEntryRelativePath(info.version)));
  assert.ok(chunk.code.includes(katexStaticCssRelativePath(info.version)));
});
