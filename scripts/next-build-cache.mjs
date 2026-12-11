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
  appendFileSync,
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
import { argumentValue, isCliMain } from "./cli-entrypoint.mjs";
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

// Pull requests only upload the ~346 MiB Actions Next.js cache when a dirty
// compile crosses this wall-time threshold: small leaf PRs compile in ~24–33s
// against `main`'s seed and skip the ~7s upload, whereas multi-push PRs that
// touch shared packages or heavy components (~45–78s) save once so later pushes
// reuse their own warm webpack packs instead of recompiling the whole PR diff.
export const DEFAULT_PR_SAVE_MIN_ELAPSED_MS = 38_000;

function collectCacheFingerprints(baseDir, currentDir, entries) {
  for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectCacheFingerprints(baseDir, fullPath, entries);
      continue;
    }
    if (!entry.isFile() || entry.name === LOCKFILE_MARKER) continue;
    const stat = lstatSync(fullPath);
    const relativePath = path.relative(baseDir, fullPath).split(path.sep).join("/");
    entries.push(`${relativePath}\0${stat.size}\0${Math.trunc(stat.mtimeMs)}`);
  }
}

/**
 * Pure metadata fingerprint of a carried Next.js build cache tree (excluding
 * the lockfile stamp). `renameSync` preserves file sizes and mtimes across a
 * Turbo cache hit where `next build` never runs, while an actual webpack build
 * writes updated/new pack files and changes the fingerprint.
 */
export function nextBuildCacheFingerprint(cacheDir) {
  if (!cacheDir || !existsSync(cacheDir)) return "empty";
  const entries = [];
  collectCacheFingerprints(cacheDir, cacheDir, entries);
  if (entries.length === 0) return "empty";
  entries.sort();
  return createHash("sha256").update(entries.join("\n")).digest("hex");
}

/**
 * Pure save policy for hosted Actions Next.js build caches.
 */
export function shouldSaveNextBuildCache({
  isMain = false,
  cacheHit = false,
  matchedSameLockfile = false,
  cacheExists = false,
  dirty = false,
  elapsedMs = 0,
  minPrElapsedMs = DEFAULT_PR_SAVE_MIN_ELAPSED_MS,
} = {}) {
  if (cacheHit) return { shouldSave: false, reason: "exact-SHA cache hit" };
  if (!cacheExists) return { shouldSave: false, reason: "cache directory missing" };
  if (!matchedSameLockfile) return { shouldSave: true, reason: "missing same-lockfile seed" };
  if (!dirty) return { shouldSave: false, reason: "next-cache unchanged (Turbo cache hit)" };
  if (isMain) return { shouldSave: true, reason: "main branch cache updated" };
  const elapsedSec = Math.round(elapsedMs / 1000);
  const thresholdSec = Math.round(minPrElapsedMs / 1000);
  if (elapsedMs >= minPrElapsedMs) {
    return { shouldSave: true, reason: `divergent PR compile (${elapsedSec}s >= ${thresholdSec}s)` };
  }
  return {
    shouldSave: false,
    reason: `fast PR compile (${elapsedSec}s < ${thresholdSec}s); seed already warm`,
  };
}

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
  if (env.XMATRIX_NEXT_CACHE_DIR) {
    const raw = env.XMATRIX_NEXT_CACHE_DIR.trim();
    if (/^\/\.cache(?:\/|$)/u.test(raw)) {
      throw new Error(
        `Refusing root-relative XMATRIX_NEXT_CACHE_DIR=${JSON.stringify(raw)} ` +
        "(likely caused by an empty GitHub Actions `${{ env.HOME }}` expression; expand $HOME in bash or use ~/.cache/...)",
      );
    }
    if (raw === "~") return home;
    if (raw.startsWith("~/")) return path.join(home, raw.slice(2));
    return raw;
  }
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

function forEachWebpackTargetFile(webpackDir, visit) {
  if (!existsSync(webpackDir)) return;
  for (const target of readdirSync(webpackDir, { withFileTypes: true })) {
    if (!target.isDirectory()) continue;
    const targetDir = path.join(webpackDir, target.name);
    for (const entry of readdirSync(targetDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      visit(path.join(targetDir, entry.name), entry.name);
    }
  }
}

/**
 * Webpack's PackFileCacheStrategy renames `index.pack` to `index.pack.old`
 * before committing a new pack and never removes the `.old` backup. Removing
 * those dead backups after a completed build keeps the saved cache compact.
 */
export function pruneWebpackOldPacks(appCacheDir) {
  let removed = 0;
  forEachWebpackTargetFile(path.join(appCacheDir, "webpack"), (filePath, name) => {
    if (!name.endsWith(".old")) return;
    rmSync(filePath, { force: true });
    removed += 1;
  });
  return removed;
}

function listWebpackPackFiles(webpackDir) {
  const files = [];
  forEachWebpackTargetFile(webpackDir, (filePath, name) => {
    if (!name.endsWith(".pack") || name.endsWith(".pack.old")) return;
    const stat = lstatSync(filePath);
    files.push({
      filePath,
      bytes: stat.size,
      mtimeMs: stat.mtimeMs,
      // Keep the pack catalog until numbered delta packs are gone.
      protect: name === "index.pack",
    });
  });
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
  reportPath = process.env.XMATRIX_NEXT_CACHE_REPORT_PATH || null,
  now = Date.now,
  run = (file, argv) => spawnSync(file, argv, { stdio: "inherit", shell: process.platform === "win32" }),
} = {}) {
  let beforeFingerprint = "empty";
  if (cacheDir && existsSync(cacheDir) && !existsSync(appCacheDir)) {
    discardIncompatibleNextBuildCache(cacheDir);
    if (existsSync(cacheDir)) {
      beforeFingerprint = nextBuildCacheFingerprint(cacheDir);
      if (move(cacheDir, appCacheDir)) console.log(`[next-cache] restored ${cacheDir}`);
    }
  }
  const startedAt = now();
  const result = run(command, args);
  const elapsedMs = Math.max(0, now() - startedAt);
  let prunedOldPacks = 0;
  if (cacheDir && existsSync(appCacheDir)) {
    if ((result.status ?? 1) === 0) {
      prunedOldPacks = pruneWebpackOldPacks(appCacheDir);
      if (prunedOldPacks > 0) console.log(`[next-cache] pruned ${prunedOldPacks} stale webpack .old backup(s)`);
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
  if (reportPath && (result.status ?? 1) === 0) {
    const cacheExists = Boolean(cacheDir && existsSync(cacheDir));
    const afterFingerprint = cacheExists ? nextBuildCacheFingerprint(cacheDir) : "empty";
    const dirty = afterFingerprint !== "empty" && (afterFingerprint !== beforeFingerprint || prunedOldPacks > 0);
    mkdirSync(path.dirname(reportPath), { recursive: true });
    writeFileSync(
      reportPath,
      `${JSON.stringify({ beforeFingerprint, afterFingerprint, dirty, elapsedMs, cacheExists }, null, 2)}\n`,
    );
  }
  if (result.error) throw result.error;
  return result.status ?? 1;
}

function readBuildReport(reportPath) {
  if (!reportPath || !existsSync(reportPath)) return null;
  try {
    return JSON.parse(readFileSync(reportPath, "utf8"));
  } catch {
    return null;
  }
}

function runCheckSaveCli(argv) {
  const cacheDir = argumentValue(argv, "--cache-dir", nextBuildCacheDir() || "");
  const reportPath = argumentValue(argv, "--report", process.env.XMATRIX_NEXT_CACHE_REPORT_PATH || "");
  const isMain = argumentValue(argv, "--is-main", "false") === "true";
  const cacheHit = argumentValue(argv, "--cache-hit", "false") === "true";
  const matchedKey = argumentValue(argv, "--matched-key", "");
  const lockfilePrefix = argumentValue(argv, "--lockfile-prefix", "");
  const minPrSecRaw = Number(argumentValue(argv, "--min-pr-elapsed-sec", String(DEFAULT_PR_SAVE_MIN_ELAPSED_MS / 1000)));
  const minPrElapsedMs = Number.isFinite(minPrSecRaw) && minPrSecRaw >= 0
    ? Math.round(minPrSecRaw * 1000)
    : DEFAULT_PR_SAVE_MIN_ELAPSED_MS;
  const emitGithubOutput = argv.includes("--github-output");

  const matchedSameLockfile = Boolean(lockfilePrefix && matchedKey.startsWith(lockfilePrefix));
  const report = readBuildReport(reportPath);
  const cacheExists = Boolean(cacheDir && existsSync(cacheDir));
  const dirty = report ? Boolean(report.dirty) : (cacheExists && !matchedSameLockfile);
  const elapsedMs = report && Number.isFinite(report.elapsedMs) ? report.elapsedMs : 0;

  const decision = shouldSaveNextBuildCache({
    isMain,
    cacheHit,
    matchedSameLockfile,
    cacheExists,
    dirty,
    elapsedMs,
    minPrElapsedMs,
  });
  const elapsedSec = Math.round(elapsedMs / 1000);
  if (emitGithubOutput && process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `should_save=${decision.shouldSave}\ndirty=${dirty}\nelapsed_sec=${elapsedSec}\n`,
      "utf8",
    );
  }
  console.log(
    `[next-cache] save=${decision.shouldSave} dirty=${dirty} elapsed=${elapsedSec}s reason=${decision.reason}`,
  );
  return 0;
}

if (isCliMain(import.meta.url)) {
  if (process.argv[2] === "check-save") {
    process.exit(runCheckSaveCli(process.argv.slice(3)));
  }
  const separator = process.argv.indexOf("--");
  const [command, ...args] = separator >= 0 ? process.argv.slice(separator + 1) : [];
  if (!command) {
    console.error("Usage: node scripts/next-build-cache.mjs (-- <command> [args...] | check-save [options])");
    process.exit(2);
  }
  process.exit(runWithNextBuildCache(command, args));
}
