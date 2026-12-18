import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const SAFE_VERSION_RE = /^[0-9A-Za-z._-]+$/u;
export function resolveMermaidVendorInfo() {
  const pkgPath = require.resolve("mermaid/package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const version = typeof pkg.version === "string" ? pkg.version.trim() : "";
  if (!SAFE_VERSION_RE.test(version)) {
    throw new Error(`Invalid mermaid package version: ${JSON.stringify(pkg.version)}`);
  }
  const distDir = path.join(path.dirname(pkgPath), "dist");
  const entryFile = path.join(distDir, "mermaid.esm.min.mjs");
  const chunksDir = path.join(distDir, "chunks", "mermaid.esm.min");
  if (!existsSync(entryFile) || !existsSync(chunksDir)) {
    throw new Error(`Expected prebuilt Mermaid ESM assets at ${entryFile} and ${chunksDir}`);
  }
  return { version, entryFile, chunksDir };
}

export function mermaidStaticEntryRelativePath(version) {
  return `static/mermaid/${version}/mermaid.esm.min.mjs`;
}

export function copyIfChanged(src, dest) {
  const srcStat = statSync(src);
  if (existsSync(dest)) {
    const destStat = statSync(dest);
    if (destStat.size === srcStat.size && Math.abs(destStat.mtimeMs - srcStat.mtimeMs) < 1000) {
      return false;
    }
  }
  copyFileSync(src, dest);
  utimesSync(dest, srcStat.atime, srcStat.mtime);
  return true;
}

/**
 * Copies Mermaid's pre-minified ESM entrypoint and its lazy diagram chunks
 * (`.mjs` only, excluding `.map` source maps) into `<outputRoot>/static/mermaid/<version>/`
 * and removes any stale sibling version directories.
 */
export function copyMermaidVendorAssets(outputRoot, vendorInfo = resolveMermaidVendorInfo()) {
  const mermaidStaticRoot = path.join(outputRoot, "static", "mermaid");
  const targetDir = path.join(mermaidStaticRoot, vendorInfo.version);
  const targetChunksDir = path.join(targetDir, "chunks", "mermaid.esm.min");

  if (existsSync(mermaidStaticRoot)) {
    for (const entry of readdirSync(mermaidStaticRoot, { withFileTypes: true })) {
      if (entry.name !== vendorInfo.version) {
        rmSync(path.join(mermaidStaticRoot, entry.name), { recursive: true, force: true });
      }
    }
  }

  mkdirSync(targetChunksDir, { recursive: true });
  let copiedFiles = 0;
  if (copyIfChanged(vendorInfo.entryFile, path.join(targetDir, "mermaid.esm.min.mjs"))) {
    copiedFiles += 1;
  }

  const expectedChunks = new Set();
  for (const entry of readdirSync(vendorInfo.chunksDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".mjs")) continue;
    expectedChunks.add(entry.name);
    if (copyIfChanged(path.join(vendorInfo.chunksDir, entry.name), path.join(targetChunksDir, entry.name))) {
      copiedFiles += 1;
    }
  }

  for (const existing of readdirSync(targetChunksDir, { withFileTypes: true })) {
    if (!expectedChunks.has(existing.name)) {
      rmSync(path.join(targetChunksDir, existing.name), { recursive: true, force: true });
    }
  }

  return { targetDir, chunkCount: expectedChunks.size, copiedFiles };
}
