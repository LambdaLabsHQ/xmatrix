#!/usr/bin/env node
// Runs a command with the Web app's Next.js build cache carried across CI
// checkouts. A clean checkout loses apps/web/.next/cache, so every CI build
// was a cold webpack compile. Each runner keeps its own copy in the runner
// home (one job per runner at a time, so nothing writes it concurrently),
// moves it into place before the command and back afterwards, whether the
// command passed or not. Webpack validates every cached module against its
// inputs, so a stale entry costs a recompile, never a wrong build.
//
// Usage: node scripts/next-build-cache.mjs -- <command> [args...]
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { isCliMain } from "./cli-entrypoint.mjs";
import { rootDir } from "./repository-paths.mjs";

// Beyond this the cache is trimmed (then dropped only if still over), so it
// cannot grow without bound. Hosted `web-build` packs compress to ~330 MiB in
// Actions cache; after a burst of Web main merges the uncompressed tree tipped
// past the old 3 GiB cap, nuclear-dropped, and left every later warm/PR stuck
// on a stale seed (CI Budget `web-build` P50 96s→132s). 5 GiB leaves room for
// incremental delta packs while still forcing a trim before Actions' 10 GiB
// repo budget is threatened.
const MAX_CACHE_BYTES = 5 * 1024 ** 3;

const LOCKFILE_MARKER = ".xmatrix-lockfile-sha256";

export function lockfileFingerprint(lockfilePath = path.join(rootDir, "pnpm-lock.yaml")) {
  if (!existsSync(lockfilePath)) return null;
  return createHash("sha256").update(readFileSync(lockfilePath)).digest("hex");
}

/**
 * A restored Actions cache can come from an older lockfile via a bare
 * `next-cache-` / `next-cache-prod-` restore-key. Webpack still recompiles
 * cold against the new inputs (~115s observed vs ~24s same-lockfile warm),
 * so discard the incompatible tree before the build instead of pretending
 * the restore helped.
 */
export function discardIncompatibleNextBuildCache(cacheDir, {
  expectedFingerprint = lockfileFingerprint(),
  markerName = LOCKFILE_MARKER,
} = {}) {
  if (!cacheDir || !existsSync(cacheDir) || !expectedFingerprint) return false;
  const markerPath = path.join(cacheDir, markerName);
  // Pre-marker caches are kept once; the next successful save stamps them.
  // Only a stamped mismatch (cross-lockfile restore) is discarded.
  if (!existsSync(markerPath)) return false;
  const actual = readFileSync(markerPath, "utf8").trim();
  if (actual === expectedFingerprint) return false;
  rmSync(cacheDir, { recursive: true, force: true });
  console.log(
    `[next-cache] dropped incompatible cache (lockfile ${actual.slice(0, 12)}… ≠ ${expectedFingerprint.slice(0, 12)}…)`,
  );
  return true;
}

export function writeNextBuildCacheLockfileMarker(cacheDir, {
  fingerprint = lockfileFingerprint(),
  markerName = LOCKFILE_MARKER,
} = {}) {
  if (!cacheDir || !fingerprint || !existsSync(cacheDir)) return false;
  writeFileSync(path.join(cacheDir, markerName), `${fingerprint}\n`);
  return true;
}

export function nextBuildCacheDir(env = process.env, home = os.homedir()) {
  if (env.XMATRIX_NEXT_CACHE_DIR) return env.XMATRIX_NEXT_CACHE_DIR;
  if (!env.CI || !env.RUNNER_NAME || !/^[A-Za-z0-9._-]+$/u.test(env.RUNNER_NAME)) return null;
  return path.join(home, ".cache", "xmatrix", "next-cache", env.RUNNER_NAME);
}

function directoryBytes(directory) {
  // POSIX -sk works on both the Linux CI runners and BSD/macOS du. GNU -b
  // was rejected on macOS and silently treated an oversized cache as empty.
  const result = spawnSync("du", ["-sk", directory], { encoding: "utf8", timeout: 10_000 });
  const kibibytes = Number(result.stdout?.trim().split(/\s+/u)[0]);
  return result.status === 0 && Number.isFinite(kibibytes) ? kibibytes * 1024 : Infinity;
}

function move(from, to) {
  try {
    mkdirSync(path.dirname(to), { recursive: true });
    rmSync(to, { recursive: true, force: true });
    renameSync(from, to);
    return true;
  } catch (error) {
    console.log(`[next-cache] could not move ${from} -> ${to}: ${error.message}; continuing without it`);
    return false;
  }
}

/**
 * Webpack's PackFileCacheStrategy renames `index.pack` to `index.pack.old`
 * before committing a new pack and never removes the `.old` backup. Removing
 * those dead backups after a completed build keeps the saved cache compact.
 */
export function pruneWebpackOldPacks(appCacheDir) {
  const webpackDir = path.join(appCacheDir, "webpack");
  if (!existsSync(webpackDir)) return 0;
  let removed = 0;
  for (const target of readdirSync(webpackDir, { withFileTypes: true })) {
    if (!target.isDirectory()) continue;
    const targetDir = path.join(webpackDir, target.name);
    for (const entry of readdirSync(targetDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".old")) {
        rmSync(path.join(targetDir, entry.name), { force: true });
        removed += 1;
      }
    }
  }
  return removed;
}

function listWebpackPackFiles(webpackDir) {
  const files = [];
  if (!existsSync(webpackDir)) return files;
  for (const target of readdirSync(webpackDir, { withFileTypes: true })) {
    if (!target.isDirectory()) continue;
    const targetDir = path.join(webpackDir, target.name);
    for (const entry of readdirSync(targetDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".pack") || entry.name.endsWith(".pack.old")) continue;
      const filePath = path.join(targetDir, entry.name);
      const stat = lstatSync(filePath);
      files.push({
        filePath,
        bytes: stat.size,
        mtimeMs: stat.mtimeMs,
        // Keep the pack catalog until numbered delta packs are gone.
        protect: entry.name === "index.pack",
      });
    }
  }
  return files;
}

/**
 * When incremental webpack packs tip the carried cache over budget, evict the
 * oldest numbered `*.pack` files first (then `index.pack`) so a trimmed seed
 * can still be saved. Only a cache that cannot fit even after eviction is
 * dropped — a full drop leaves every later `main` warm and PR stuck on a
 * stale Actions entry because Save then finds no path.
 */
export function trimNextBuildCacheToBudget(appCacheDir, {
  maxBytes = MAX_CACHE_BYTES,
  measureBytes = directoryBytes,
} = {}) {
  if (!appCacheDir || !existsSync(appCacheDir)) {
    return { bytes: 0, removedFiles: 0, freedBytes: 0, dropped: false };
  }
  let bytes = measureBytes(appCacheDir);
  if (bytes <= maxBytes) {
    return { bytes, removedFiles: 0, freedBytes: 0, dropped: false };
  }

  const packs = listWebpackPackFiles(path.join(appCacheDir, "webpack"))
    .sort((left, right) => {
      if (left.protect !== right.protect) return left.protect ? 1 : -1;
      if (left.mtimeMs !== right.mtimeMs) return left.mtimeMs - right.mtimeMs;
      return left.filePath.localeCompare(right.filePath);
    });

  let removedFiles = 0;
  let freedBytes = 0;
  for (const pack of packs) {
    if (bytes <= maxBytes) break;
    rmSync(pack.filePath, { force: true });
    removedFiles += 1;
    freedBytes += pack.bytes;
    bytes = Math.max(0, bytes - pack.bytes);
  }

  // Re-measure after deletions: `du` can disagree slightly with summed sizes
  // (sparse files / directory metadata), and other non-pack paths may remain.
  bytes = measureBytes(appCacheDir);
  if (bytes <= maxBytes) {
    return { bytes, removedFiles, freedBytes, dropped: false };
  }

  rmSync(appCacheDir, { recursive: true, force: true });
  return { bytes: 0, removedFiles, freedBytes, dropped: true };
}

export function runWithNextBuildCache(command, args, {
  cacheDir = nextBuildCacheDir(),
  appCacheDir = path.join(rootDir, "apps/web/.next/cache"),
  maxBytes = MAX_CACHE_BYTES,
  measureBytes = directoryBytes,
  run = (file, argv) => spawnSync(file, argv, { stdio: "inherit", shell: process.platform === "win32" }),
} = {}) {
  if (cacheDir && existsSync(cacheDir) && !existsSync(appCacheDir)) {
    discardIncompatibleNextBuildCache(cacheDir);
    if (existsSync(cacheDir) && move(cacheDir, appCacheDir)) console.log(`[next-cache] restored ${cacheDir}`);
  }
  const result = run(command, args);
  if (cacheDir && existsSync(appCacheDir)) {
    if ((result.status ?? 1) === 0) {
      const removed = pruneWebpackOldPacks(appCacheDir);
      if (removed > 0) console.log(`[next-cache] pruned ${removed} stale webpack .old backup(s)`);
    }
    const trim = trimNextBuildCacheToBudget(appCacheDir, { maxBytes, measureBytes });
    if (trim.removedFiles > 0) {
      console.log(
        `[next-cache] trimmed ${trim.removedFiles} webpack pack(s) (~${(trim.freedBytes / (1024 ** 2)).toFixed(1)} MiB) to fit ${(maxBytes / (1024 ** 3)).toFixed(1)} GiB budget`,
      );
    }
    if (trim.dropped) {
      console.log("[next-cache] cache exceeded its budget; dropped it");
      if (process.env.GITHUB_ACTIONS === "true") {
        console.log(
          `::warning title=Next.js build cache dropped::Uncompressed cache exceeded ${(maxBytes / (1024 ** 3)).toFixed(1)} GiB budget after pack trim and was dropped; subsequent builds will cold-compile until re-seeded.`,
        );
      }
    } else if (existsSync(appCacheDir) && move(appCacheDir, cacheDir)) {
      writeNextBuildCacheLockfileMarker(cacheDir);
      console.log(`[next-cache] saved ${cacheDir}`);
    }
  }
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (isCliMain(import.meta.url)) {
  const separator = process.argv.indexOf("--");
  const [command, ...args] = separator >= 0 ? process.argv.slice(separator + 1) : [];
  if (!command) {
    console.error("Usage: node scripts/next-build-cache.mjs -- <command> [args...]");
    process.exit(2);
  }
  process.exit(runWithNextBuildCache(command, args));
}
