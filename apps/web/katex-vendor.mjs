import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { copyIfChanged } from "./mermaid-vendor.mjs";

const require = createRequire(import.meta.url);
const SAFE_VERSION_RE = /^[0-9A-Za-z._-]+$/u;
const LEGACY_FONT_FALLBACK_RE = /,url\(fonts\/[^)]+\.woff\) format\("woff"\),url\(fonts\/[^)]+\.ttf\) format\("truetype"\)/gu;

export function resolveKatexVendorInfo() {
  const pkgPath = require.resolve("katex/package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const version = typeof pkg.version === "string" ? pkg.version.trim() : "";
  if (!SAFE_VERSION_RE.test(version)) {
    throw new Error(`Invalid katex package version: ${JSON.stringify(pkg.version)}`);
  }
  const distDir = path.join(path.dirname(pkgPath), "dist");
  const entryFile = path.join(distDir, "katex.mjs");
  const cssFile = path.join(distDir, "katex-swap.min.css");
  const fontsDir = path.join(distDir, "fonts");
  if (!existsSync(entryFile) || !existsSync(cssFile) || !existsSync(fontsDir)) {
    throw new Error(`Expected prebuilt KaTeX assets at ${entryFile}, ${cssFile}, and ${fontsDir}`);
  }
  return { version, entryFile, cssFile, fontsDir };
}

export function katexStaticEntryRelativePath(version) {
  return `static/katex/${version}/katex.mjs`;
}

export function katexStaticCssRelativePath(version) {
  return `static/katex/${version}/katex-swap.min.css`;
}

function writeFileIfChanged(targetPath, content) {
  try {
    if (readFileSync(targetPath, "utf8") === content) return false;
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  const tempPath = `${targetPath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tempPath, content, { encoding: "utf8", flag: "wx" });
    renameSync(tempPath, targetPath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    throw error;
  }
  return true;
}

/**
 * Copies KaTeX's ESM runtime, WOFF2-only swap stylesheet, and `.woff2` math
 * fonts into `<outputRoot>/static/katex/<version>/` and prunes stale versions.
 */
export function copyKatexVendorAssets(outputRoot, vendorInfo = resolveKatexVendorInfo()) {
  const katexStaticRoot = path.join(outputRoot, "static", "katex");
  const targetDir = path.join(katexStaticRoot, vendorInfo.version);
  const targetFontsDir = path.join(targetDir, "fonts");

  if (existsSync(katexStaticRoot)) {
    for (const entry of readdirSync(katexStaticRoot, { withFileTypes: true })) {
      if (entry.name !== vendorInfo.version) {
        rmSync(path.join(katexStaticRoot, entry.name), { recursive: true, force: true });
      }
    }
  }

  mkdirSync(targetFontsDir, { recursive: true });
  let copiedFiles = 0;

  if (copyIfChanged(vendorInfo.entryFile, path.join(targetDir, "katex.mjs"))) {
    copiedFiles += 1;
  }

  const cssTarget = path.join(targetDir, "katex-swap.min.css");
  const cssContent = readFileSync(vendorInfo.cssFile, "utf8").replace(LEGACY_FONT_FALLBACK_RE, "");
  if (writeFileIfChanged(cssTarget, cssContent)) {
    copiedFiles += 1;
  }

  const expectedFonts = new Set();
  for (const entry of readdirSync(vendorInfo.fontsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".woff2")) continue;
    expectedFonts.add(entry.name);
    if (copyIfChanged(path.join(vendorInfo.fontsDir, entry.name), path.join(targetFontsDir, entry.name))) {
      copiedFiles += 1;
    }
  }

  for (const existing of readdirSync(targetFontsDir, { withFileTypes: true })) {
    if (!expectedFonts.has(existing.name)) {
      rmSync(path.join(targetFontsDir, existing.name), { recursive: true, force: true });
    }
  }

  return { targetDir, fontCount: expectedFonts.size, copiedFiles };
}
