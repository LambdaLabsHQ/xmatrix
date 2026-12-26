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
 * Lists sorted compiled `.tsx` cache entry filenames currently in `directory`.
 */
function listBuildAppCacheEntries(directory) {
  if (!directory || !existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && CACHE_ENTRY_FILE.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

export function countBuildAppCacheEntries(directory) {
  return listBuildAppCacheEntries(directory).length;
}

/**
 * Content fingerprint of compiled `.tsx` cache entries currently in `directory`.
 * Returns `"empty"` when absent or empty, or the SHA-256 hex digest of the
 * sorted entry filenames so CI uploads PR caches only when new transforms ran.
 */
export function buildAppCacheFingerprint(directory) {
  const names = listBuildAppCacheEntries(directory);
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
 * Evaluates whether CI should save the Chrome extension React Compiler cache.
 * Default-branch warm runs (`isMain`) and prefix mismatches save on any
 * non-empty dirty cache; pull requests that already restored a matching prefix
 * only upload the 32 MiB archive when at least `minPrNewEntries` fresh `.tsx`
 * modules were compiled during the run.
 */
export function evaluateBuildAppCacheSave(
  directory,
  {
    beforeFingerprint = "",
    beforeCount = 0,
    isMain = false,
    matchedPrefix = false,
    minPrNewEntries = 25,
  } = {},
) {
  const names = listBuildAppCacheEntries(directory);
  const afterCount = names.length;
  const after = afterCount === 0 ? "empty" : createHash("sha256").update(names.join("\n")).digest("hex");
  const before = String(beforeFingerprint ?? "").trim();
  const dirty = after !== "empty" && (!before || after !== before);
  const parsedBeforeCount = Number.isFinite(Number(beforeCount)) && Number(beforeCount) >= 0 ? Number(beforeCount) : 0;
  const newEntries = Math.max(0, afterCount - parsedBeforeCount);
  let shouldSave = false;
  let reason = "unchanged";
  if (after === "empty") {
    reason = "empty";
  } else if (!matchedPrefix) {
    shouldSave = true;
    reason = "prefix-miss";
  } else if (isMain) {
    shouldSave = dirty;
    reason = dirty ? "main-dirty" : "main-unchanged";
  } else if (!dirty) {
    reason = "pr-unchanged";
  } else if (newEntries >= minPrNewEntries) {
    shouldSave = true;
    reason = `pr-dirty-${newEntries}-entries`;
  } else {
    shouldSave = false;
    reason = `pr-small-delta-${newEntries}-entries`;
  }
  return { dirty, shouldSave, reason, before, after, beforeCount: parsedBeforeCount, afterCount, newEntries };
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
      "before-count": { type: "string" },
      "min-pr-new-entries": { type: "string" },
      "is-main": { type: "string" },
      "matched-key": { type: "string" },
      "key-prefix": { type: "string" },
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
    const names = listBuildAppCacheEntries(directory);
    const fingerprint = names.length === 0 ? "empty" : createHash("sha256").update(names.join("\n")).digest("hex");
    emitOutput({ fingerprint, entry_count: String(names.length) });
    console.log(fingerprint);
    return;
  }
  if (command === "check-dirty") {
    const isMain = values["is-main"] === "true";
    const keyPrefix = values["key-prefix"] ?? "";
    const matchedKey = values["matched-key"] ?? "";
    const matchedPrefix = keyPrefix ? matchedKey.startsWith(keyPrefix) : false;
    const minPrNewEntries = values["min-pr-new-entries"] !== undefined
      ? Number(values["min-pr-new-entries"])
      : 25;
    const status = evaluateBuildAppCacheSave(directory, {
      beforeFingerprint: values.before ?? "",
      beforeCount: values["before-count"] ?? 0,
      isMain,
      matchedPrefix,
      minPrNewEntries: Number.isFinite(minPrNewEntries) && minPrNewEntries >= 0 ? minPrNewEntries : 25,
    });
    emitOutput({
      dirty: String(status.dirty),
      should_save: String(status.shouldSave),
      fingerprint: status.after,
      entry_count: String(status.afterCount),
      new_entries: String(status.newEntries),
    });
    console.log(
      `[chrome-extension-cache] ${status.dirty ? "changed" : "unchanged"} `
      + `(${status.before.slice(0, 12) || "none"} -> ${status.after.slice(0, 12)}, `
      + `+${status.newEntries} entries, should_save=${status.shouldSave}, reason=${status.reason})`,
    );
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
