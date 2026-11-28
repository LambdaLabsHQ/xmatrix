#!/usr/bin/env node
import {
  existsSync,
  lstatSync,
  readdirSync,
  rmSync,
  utimesSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

import { argumentValue, runCliMain } from "./cli-entrypoint.mjs";

const ARTIFACT_FILE = /^([0-9a-f]{16})(?:\.|-)/iu;
const ARCHIVE_FILE = /^[0-9a-f]{16}\.tar(?:\.[a-z0-9]+)?$/iu;
const BYTES_PER_MIB = 1024 * 1024;

export function resolveTurboCacheDir(env = process.env, home = os.homedir()) {
  return (
    env.XMATRIX_TURBO_CACHE_DIR ||
    (env.CI ? path.join(home, ".cache", "xmatrix", "turbo") : null)
  );
}

// CI checkouts are cleaned between jobs, so keep the content-addressed local
// cache in the runner home. Developers retain Turbo's worktree-shared default.
export const turboCacheDir = resolveTurboCacheDir();

/** Arguments that point a `turbo run` at the shared cache, when there is one. */
export function turboCacheArgs() {
  return turboCacheDir ? [`--cache-dir=${turboCacheDir}`] : [];
}

/**
 * Aligns restored Turbo cache files' atime to their archived mtime so Linux
 * relatime updates atime on actual cache hits during the job, instead of
 * treating extraction time as a hit for every restored entry.
 */
export function prepareTurboCache(directory) {
  if (!directory || !existsSync(directory)) {
    return { directory, normalizedFiles: 0 };
  }
  let normalizedFiles = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !ARTIFACT_FILE.test(entry.name)) continue;
    const filePath = path.join(directory, entry.name);
    const stat = lstatSync(filePath);
    utimesSync(filePath, stat.mtime, stat.mtime);
    normalizedFiles += 1;
  }
  return { directory, normalizedFiles };
}

/**
 * Trims a local Turbo cache directory to a byte budget by evicting the least
 * recently used complete artifact groups (`<hash>.tar.*` plus its sibling
 * `-meta.json` / `-manifest.json` files) atomically, while removing orphan
 * metadata fragments that no longer have an archive payload.
 */
export function pruneTurboCache(directory, { maxBytes }) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
    throw new Error(`Turbo cache maxBytes must be a positive safe integer, got ${maxBytes}`);
  }
  if (!directory || !existsSync(directory)) {
    return {
      directory,
      totalArtifacts: 0,
      keptArtifacts: 0,
      removedArtifacts: 0,
      removedOrphanFiles: 0,
      keptBytes: 0,
      freedBytes: 0,
    };
  }

  const groups = new Map();
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const match = ARTIFACT_FILE.exec(entry.name);
    if (!match) continue;
    const hash = match[1].toLowerCase();
    const filePath = path.join(directory, entry.name);
    const stat = lstatSync(filePath);
    let group = groups.get(hash);
    if (!group) {
      group = { hash, files: [], hasArchive: false, bytes: 0, lastUsedMs: 0, mtimeMs: 0 };
      groups.set(hash, group);
    }
    group.files.push({ name: entry.name, filePath, size: stat.size });
    group.bytes += stat.size;
    if (ARCHIVE_FILE.test(entry.name)) group.hasArchive = true;
    const fileUsedMs = Math.max(stat.mtimeMs, stat.atimeMs);
    if (fileUsedMs > group.lastUsedMs) group.lastUsedMs = fileUsedMs;
    if (stat.mtimeMs > group.mtimeMs) group.mtimeMs = stat.mtimeMs;
  }

  const complete = [];
  let removedOrphanFiles = 0;
  let freedBytes = 0;
  for (const group of groups.values()) {
    if (group.hasArchive) {
      complete.push(group);
      continue;
    }
    for (const file of group.files) {
      rmSync(file.filePath, { force: true });
      removedOrphanFiles += 1;
      freedBytes += file.size;
    }
  }

  complete.sort((left, right) =>
    right.lastUsedMs - left.lastUsedMs
    || right.mtimeMs - left.mtimeMs
    || left.hash.localeCompare(right.hash));

  let keptArtifacts = 0;
  let removedArtifacts = 0;
  let keptBytes = 0;
  for (const group of complete) {
    if (keptArtifacts === 0 || keptBytes + group.bytes <= maxBytes) {
      keptArtifacts += 1;
      keptBytes += group.bytes;
      continue;
    }
    for (const file of group.files) {
      rmSync(file.filePath, { force: true });
    }
    removedArtifacts += 1;
    freedBytes += group.bytes;
  }

  return {
    directory,
    totalArtifacts: complete.length,
    keptArtifacts,
    removedArtifacts,
    removedOrphanFiles,
    keptBytes,
    freedBytes,
  };
}

function defaultCliDir() {
  return resolveTurboCacheDir() || path.join(os.homedir(), ".cache", "xmatrix", "turbo");
}

function parseMaxBytes(raw) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`--max-mb must be a positive number, got ${JSON.stringify(raw)}`);
  }
  return Math.round(value * BYTES_PER_MIB);
}

async function main(argv = process.argv.slice(2)) {
  const [command, ...rest] = argv;
  const directory = argumentValue(rest, "--dir", defaultCliDir());
  if (command === "prepare") {
    const result = prepareTurboCache(directory);
    console.log(
      `[turbo-cache] prepared ${result.normalizedFiles} restored cache files in ${result.directory}`,
    );
    return;
  }
  if (command === "prune") {
    const rawMaxMb = argumentValue(rest, "--max-mb");
    if (!rawMaxMb) throw new Error("Usage: node scripts/turbo-cache.mjs prune --max-mb <MiB> [--dir <path>]");
    const maxBytes = parseMaxBytes(rawMaxMb);
    const result = pruneTurboCache(directory, { maxBytes });
    console.log(
      `[turbo-cache] pruned ${result.removedArtifacts} of ${result.totalArtifacts} artifacts `
      + `(${result.removedOrphanFiles} orphan files), freed ${(result.freedBytes / BYTES_PER_MIB).toFixed(1)} MiB, `
      + `kept ${(result.keptBytes / BYTES_PER_MIB).toFixed(1)} MiB (budget ${rawMaxMb} MiB)`,
    );
    return;
  }
  throw new Error(
    "Usage: node scripts/turbo-cache.mjs <prepare|prune --max-mb <MiB>> [--dir <path>]",
  );
}

runCliMain(import.meta.url, main);
