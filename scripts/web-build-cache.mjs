#!/usr/bin/env node
// Restore the content-addressed React Compiler cache across clean CI checkouts.
// Each runner owns its stash. Browser artifacts are cached separately by Turbo.
import { pruneBuildAppCache, buildAppCacheFingerprint } from "../apps/chrome-extension/scripts/build-app-cache.mjs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { argumentValue, isCliMain } from "./cli-entrypoint.mjs";
import { rootDir } from "./repository-paths.mjs";

const MAX_CACHE_BYTES = 64 * 1024 ** 2;
const LOCKFILE_MARKER = ".xmatrix-lockfile-sha256";
export const DEFAULT_PR_SAVE_MIN_ELAPSED_MS = 38_000;

export const webBuildCacheFingerprint = buildAppCacheFingerprint;

/**
 * Pure save policy for hosted Actions React Compiler caches.
 */
export function shouldSaveWebBuildCache({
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
  if (!dirty) return { shouldSave: false, reason: "web-compiler-cache unchanged (Turbo cache hit)" };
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
 * `web-compiler-cache-` / `web-compiler-cache-prod-` restore-key. The compiler validates
 * cold against the new inputs (~115s observed vs ~24s same-lockfile warm),
 * so discard the incompatible tree before the build instead of pretending
 * the restore helped.
 */
export function discardIncompatibleWebBuildCache(cacheDir, {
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
    `[web-compiler-cache] dropped incompatible cache (lockfile ${actual.slice(0, 12)}… ≠ ${expectedFingerprint.slice(0, 12)}…)`,
  );
  return true;
}

export function writeWebBuildCacheLockfileMarker(cacheDir, {
  fingerprint = lockfileFingerprint(),
  markerName = LOCKFILE_MARKER,
} = {}) {
  if (!cacheDir || !fingerprint || !existsSync(cacheDir)) return false;
  writeFileSync(path.join(cacheDir, markerName), `${fingerprint}\n`);
  return true;
}

export function webBuildCacheDir(env = process.env, home = os.homedir()) {
  if (env.XMATRIX_WEB_COMPILER_CACHE_DIR) {
    const raw = env.XMATRIX_WEB_COMPILER_CACHE_DIR.trim();
    if (/^\/\.cache(?:\/|$)/u.test(raw)) {
      throw new Error(
        `Refusing root-relative XMATRIX_WEB_COMPILER_CACHE_DIR=${JSON.stringify(raw)} ` +
        "(likely caused by an empty GitHub Actions `${{ env.HOME }}` expression; expand $HOME in bash or use ~/.cache/...)",
      );
    }
    if (raw === "~") return home;
    if (raw.startsWith("~/")) return path.join(home, raw.slice(2));
    return raw;
  }
  if (!env.CI || !env.RUNNER_NAME || !/^[A-Za-z0-9._-]+$/u.test(env.RUNNER_NAME)) return null;
  return path.join(home, ".cache", "xmatrix", "web-compiler-cache", env.RUNNER_NAME);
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
    console.log(`[web-compiler-cache] could not move ${from} -> ${to}: ${error.message}; continuing without it`);
    return false;
  }
}

// Prune old transforms and abandoned partial files before carrying the
// compiler cache across jobs. A cache with unrelated oversized data is dropped.
function trimCache(directory, maxBytes, measureBytes) {
  const { removedEntries, removedPartialFiles } = pruneBuildAppCache(directory, { maxBytes });
  if (measureBytes(directory) > maxBytes) {
    rmSync(directory, { recursive: true, force: true });
    return false;
  }
  return removedEntries + removedPartialFiles > 0;
}

export function runWithWebBuildCache(command, args, {
  cacheDir = webBuildCacheDir(),
  appCacheDir = path.join(rootDir, "apps/web/.cache/react"),
  maxBytes = MAX_CACHE_BYTES,
  measureBytes = directoryBytes,
  reportPath = process.env.XMATRIX_WEB_COMPILER_CACHE_REPORT_PATH || null,
  now = Date.now,
  run = (file, argv) => spawnSync(file, argv, { stdio: "inherit", shell: process.platform === "win32" }),
} = {}) {
  let beforeFingerprint = "empty";
  if (cacheDir && existsSync(cacheDir) && !existsSync(appCacheDir)) {
    discardIncompatibleWebBuildCache(cacheDir);
    if (existsSync(cacheDir)) {
      beforeFingerprint = webBuildCacheFingerprint(cacheDir);
      if (move(cacheDir, appCacheDir)) console.log(`[web-compiler-cache] restored ${cacheDir}`);
    }
  }
  const startedAt = now();
  const result = run(command, args);
  const elapsedMs = Math.max(0, now() - startedAt);
  let pruned = false;
  if (cacheDir && existsSync(appCacheDir)) {
    pruned = trimCache(appCacheDir, maxBytes, measureBytes);
    if (existsSync(appCacheDir) && move(appCacheDir, cacheDir)) {
      writeWebBuildCacheLockfileMarker(cacheDir);
      console.log(`[web-compiler-cache] saved ${cacheDir}`);
    }
  }
  if (reportPath && (result.status ?? 1) === 0) {
    const cacheExists = Boolean(cacheDir && existsSync(cacheDir));
    const afterFingerprint = cacheExists ? webBuildCacheFingerprint(cacheDir) : "empty";
    const dirty = afterFingerprint !== "empty" && (afterFingerprint !== beforeFingerprint || pruned);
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
  const cacheDir = argumentValue(argv, "--cache-dir", webBuildCacheDir() || "");
  const reportPath = argumentValue(argv, "--report", process.env.XMATRIX_WEB_COMPILER_CACHE_REPORT_PATH || "");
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

  const decision = shouldSaveWebBuildCache({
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
    `[web-compiler-cache] save=${decision.shouldSave} dirty=${dirty} elapsed=${elapsedSec}s reason=${decision.reason}`,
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
    console.error("Usage: node scripts/web-build-cache.mjs (-- <command> [args...] | check-save [options])");
    process.exit(2);
  }
  process.exit(runWithWebBuildCache(command, args));
}
