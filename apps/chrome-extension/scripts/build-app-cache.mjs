#!/usr/bin/env node
// Bounded local/CI cache for the Chrome extension's React Compiler pass
// (apps/chrome-extension/scripts/build-app.mjs). On ephemeral CI runners,
// node_modules is clean on every run so compiling ~500 Web TSX modules with
// Babel + babel-plugin-react-compiler cost ~75s on every pull request and
// release train. Keeping the cache in ~/.cache/xmatrix/chrome-extension-build-app
// under CI lets Actions restore/save it outside node_modules and keeps
// persistent runners warm across clean checkouts.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, lstatSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const DEFAULT_EXTENSION_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE_ENTRY_FILE = /^[0-9a-f]{64}\.tsx$/u;
const PARTIAL_FILE = /\.partial$/u;
const BYTES_PER_MIB = 1024 * 1024;
const CACHE_FORMAT_VERSION = "v1";

/**
 * Resolves the React Compiler cache directory:
 * - explicit `XMATRIX_CHROME_EXTENSION_CACHE_DIR` wins
 * - CI defaults to `~/.cache/xmatrix/chrome-extension-build-app` so clean checkouts
 *   and `pnpm install` do not discard cached transforms
 * - local development keeps `apps/chrome-extension/node_modules/.cache/build-app`
 */
export function resolveBuildAppCacheDir({
  env = process.env,
  home = os.homedir(),
  extensionRoot = DEFAULT_EXTENSION_ROOT,
} = {}) {
  if (env.XMATRIX_CHROME_EXTENSION_CACHE_DIR) return env.XMATRIX_CHROME_EXTENSION_CACHE_DIR;
  if (env.CI) return path.join(home, ".cache", "xmatrix", "chrome-extension-build-app");
  return path.join(extensionRoot, "node_modules", ".cache", "build-app");
}

/**
 * Portable content-addressed cache key for one React Compiler transform.
 * Uses the repository-relative POSIX path plus the compiler fingerprint and
 * exact source so worktrees and hosted runners share hits while any compiler
 * or source change invalidates automatically.
 */
export function reactCompilerCacheKey({ repoRoot, file, source, compilerFingerprint }) {
  const relativePath = path.relative(repoRoot, file).split(path.sep).join("/");
  return createHash("sha256")
    .update(CACHE_FORMAT_VERSION)
    .update("\0")
    .update(compilerFingerprint)
    .update("\0")
    .update(relativePath)
    .update("\0")
    .update(source)
    .digest("hex");
}

/**
 * Content fingerprint of compiled `.tsx` cache entries currently in `directory`.
 * Returns `"empty"` when absent or empty, or the SHA-256 hex digest of the
 * sorted entry filenames so CI uploads PR caches only when new transforms ran.
 */
export function buildAppCacheFingerprint(directory) {
  if (!directory || !existsSync(directory)) return "empty";
  const names = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && CACHE_ENTRY_FILE.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  return names.length === 0 ? "empty" : createHash("sha256").update(names.join("\n")).digest("hex");
}

/**
 * Reports whether `directory` gained new compiled `.tsx` entries relative to
 * `beforeFingerprint`. An empty directory is never dirty.
 */
export function isBuildAppCacheDirty(directory, beforeFingerprint = "") {
  const after = buildAppCacheFingerprint(directory);
  const before = String(beforeFingerprint ?? "").trim();
  if (after === "empty") return { dirty: false, before, after };
  return { dirty: !before || after !== before, before, after };
}

/**
 * Trims the React Compiler cache directory to `maxBytes` by evicting the least
 * recently used `.tsx` entries (`mtimeMs`, refreshed on cache hits) and
 * removing leftover `.partial` temp files.
 */
export function pruneBuildAppCache(directory, { maxBytes }) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
    throw new Error(`Build-app cache maxBytes must be a positive safe integer, got ${maxBytes}`);
  }
  if (!directory || !existsSync(directory)) {
    return {
      directory,
      totalEntries: 0,
      keptEntries: 0,
      removedEntries: 0,
      removedPartialFiles: 0,
      keptBytes: 0,
      freedBytes: 0,
    };
  }

  const entries = [];
  let removedPartialFiles = 0;
  let freedBytes = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const filePath = path.join(directory, entry.name);
    const stat = lstatSync(filePath);
    if (PARTIAL_FILE.test(entry.name)) {
      rmSync(filePath, { force: true });
      removedPartialFiles += 1;
      freedBytes += stat.size;
      continue;
    }
    if (!CACHE_ENTRY_FILE.test(entry.name)) continue;
    entries.push({ name: entry.name, filePath, size: stat.size, mtimeMs: stat.mtimeMs });
  }

  entries.sort((left, right) => right.mtimeMs - left.mtimeMs || left.name.localeCompare(right.name));

  let keptEntries = 0;
  let removedEntries = 0;
  let keptBytes = 0;
  for (const entry of entries) {
    if (keptEntries === 0 || keptBytes + entry.size <= maxBytes) {
      keptEntries += 1;
      keptBytes += entry.size;
      continue;
    }
    rmSync(entry.filePath, { force: true });
    removedEntries += 1;
    freedBytes += entry.size;
  }

  return {
    directory,
    totalEntries: entries.length,
    keptEntries,
    removedEntries,
    removedPartialFiles,
    keptBytes,
    freedBytes,
  };
}

function main(argv = process.argv.slice(2)) {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      "max-mb": { type: "string" },
      dir: { type: "string" },
      before: { type: "string" },
      "github-output": { type: "boolean", default: false },
    },
  });
  const command = positionals[0];
  const directory = values.dir || resolveBuildAppCacheDir();
  const emitOutput = (record) => {
    if (!values["github-output"] || !process.env.GITHUB_OUTPUT) return;
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      Object.entries(record).map(([key, value]) => `${key}=${value}\n`).join(""),
      "utf8",
    );
  };
  if (command === "fingerprint") {
    const fingerprint = buildAppCacheFingerprint(directory);
    emitOutput({ fingerprint });
    console.log(fingerprint);
    return;
  }
  if (command === "check-dirty") {
    const { dirty, before, after } = isBuildAppCacheDirty(directory, values.before ?? "");
    emitOutput({ dirty: String(dirty), fingerprint: after });
    console.log(`[chrome-extension-cache] ${dirty ? "changed" : "unchanged"} (${before.slice(0, 12) || "none"} -> ${after.slice(0, 12)})`);
    return;
  }
  const maxMiB = Number(values["max-mb"]);
  if (command !== "prune" || !Number.isFinite(maxMiB) || maxMiB <= 0) {
    throw new Error(
      "Usage: node apps/chrome-extension/scripts/build-app-cache.mjs <fingerprint|check-dirty --before <fp>|prune --max-mb <MiB>> [--dir <path>] [--github-output]",
    );
  }
  const result = pruneBuildAppCache(directory, { maxBytes: Math.round(maxMiB * BYTES_PER_MIB) });
  console.log(
    `[chrome-extension-cache] pruned ${result.removedEntries} of ${result.totalEntries} entries `
    + `(${result.removedPartialFiles} partial files), freed ${(result.freedBytes / BYTES_PER_MIB).toFixed(1)} MiB, `
    + `kept ${(result.keptBytes / BYTES_PER_MIB).toFixed(1)} MiB (budget ${values["max-mb"]} MiB)`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
