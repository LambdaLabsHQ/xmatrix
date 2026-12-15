#!/usr/bin/env node
// Runs `@xmatrix/web` TypeScript typechecking (`tsc --noEmit`) and ESLint
// alongside the production unidirectional IFC check with optional fail-closed
// incremental caching (`tsconfig.tsbuildinfo` + `.eslintcache`).
//
// When `XMATRIX_WEB_CHECK_CACHE_DIR` is set (hosted fast-tier PR `web-check`
// and `CI Cache Warm`), both tools reuse their incremental state only if the
// cache metadata matches the exact TypeScript/ESLint config, custom ESLint
// rules, workspace directory, and lockfile fingerprint. Any mismatch or
// `XMATRIX_WEB_CHECK_CACHE_MODE=write-only` discards stale state before running.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const DEFAULT_WEB_DIR = path.resolve(path.dirname(SCRIPT_FILE), "..");
const DEFAULT_REPO_ROOT = path.resolve(DEFAULT_WEB_DIR, "../..");
const CACHE_SCHEMA_VERSION = 1;
const META_FILENAME = "meta.json";
const TSBUILDINFO_FILENAME = "tsconfig.tsbuildinfo";
const ESLINTCACHE_FILENAME = ".eslintcache";
const CACHE_FILENAMES = [META_FILENAME, TSBUILDINFO_FILENAME, ESLINTCACHE_FILENAME];
const ESLINT_TARGET = "src/**/*.{ts,tsx}";

/** @testonly */
export function resolveWebCheckCacheDir(env = process.env, home = os.homedir()) {
  const raw = env.XMATRIX_WEB_CHECK_CACHE_DIR?.trim();
  if (!raw) return null;
  if (/^\/\.cache(?:\/|$)/u.test(raw)) {
    throw new Error(
      `Refusing root-relative XMATRIX_WEB_CHECK_CACHE_DIR=${JSON.stringify(raw)} `
      + "(likely caused by an empty GitHub Actions `${{ env.HOME }}` expression; expand $HOME in bash or use ~/.cache/...)",
    );
  }
  if (raw === "~") return home;
  if (raw.startsWith("~/")) return path.join(home, raw.slice(2));
  return raw;
}

/** @testonly */
export function resolveWebCheckCacheMode(env = process.env) {
  const raw = env.XMATRIX_WEB_CHECK_CACHE_MODE?.trim().toLowerCase();
  if (!raw || raw === "read-write") return "read-write";
  if (raw === "write-only" || raw === "off") return raw;
  throw new Error(
    `Unsupported XMATRIX_WEB_CHECK_CACHE_MODE=${JSON.stringify(env.XMATRIX_WEB_CHECK_CACHE_MODE)} (expected read-write, write-only, or off)`,
  );
}

function listCustomRuleFiles(webDir) {
  const rulesDir = path.join(webDir, "eslint-rules");
  if (!existsSync(rulesDir)) return [];
  return readdirSync(rulesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:mjs|cjs|js|json)$/u.test(entry.name) && !entry.name.includes(".test."))
    .map((entry) => path.join(rulesDir, entry.name))
    .sort();
}

/** @testonly */
export function computeWebCheckConfigFingerprint({
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
} = {}) {
  const hash = createHash("sha256");
  hash.update(`schema:${CACHE_SCHEMA_VERSION}\n`);
  const inputs = [
    path.join(repoRoot, "tsconfig.base.json"),
    path.join(repoRoot, "pnpm-lock.yaml"),
    path.join(webDir, "tsconfig.json"),
    path.join(webDir, "eslint.config.mjs"),
    path.join(webDir, "package.json"),
    ...listCustomRuleFiles(webDir),
  ];
  for (const filePath of inputs) {
    const rel = path.relative(repoRoot, filePath).replaceAll("\\", "/");
    hash.update(`file:${rel}\0`);
    if (existsSync(filePath)) {
      hash.update(readFileSync(filePath));
    } else {
      hash.update("<missing>");
    }
    hash.update("\0");
  }
  return hash.digest("hex");
}

/** @testonly */
export function fingerprintWebCheckCache(cacheDir) {
  if (!cacheDir || !existsSync(cacheDir)) return "empty";
  const present = CACHE_FILENAMES.filter((name) => existsSync(path.join(cacheDir, name)));
  if (present.length === 0) return "empty";
  const hash = createHash("sha256");
  for (const name of present) {
    hash.update(`${name}\0`);
    hash.update(readFileSync(path.join(cacheDir, name)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function clearCacheArtifacts(cacheDir) {
  for (const name of CACHE_FILENAMES) {
    rmSync(path.join(cacheDir, name), { force: true });
  }
}

/** @testonly */
export function prepareWebCheckCache({
  cacheDir,
  mode = "read-write",
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
}) {
  if (!cacheDir || mode === "off") {
    return { enabled: false, reused: false, reason: "disabled" };
  }
  mkdirSync(cacheDir, { recursive: true });
  const normalizedWebDir = path.resolve(webDir);
  const configFingerprint = computeWebCheckConfigFingerprint({ repoRoot, webDir: normalizedWebDir });
  const metaPath = path.join(cacheDir, META_FILENAME);
  const tsBuildInfoPath = path.join(cacheDir, TSBUILDINFO_FILENAME);
  const eslintCachePath = path.join(cacheDir, ESLINTCACHE_FILENAME);

  let reused = false;
  let reason = "cold";
  if (mode === "write-only") {
    clearCacheArtifacts(cacheDir);
    reason = "write-only";
  } else if (!existsSync(metaPath)) {
    clearCacheArtifacts(cacheDir);
    reason = "missing-meta";
  } else {
    try {
      const meta = JSON.parse(readFileSync(metaPath, "utf8"));
      if (
        meta?.schemaVersion === CACHE_SCHEMA_VERSION
        && meta?.configFingerprint === configFingerprint
        && meta?.webDir === normalizedWebDir
      ) {
        reused = existsSync(tsBuildInfoPath) || existsSync(eslintCachePath);
        reason = reused ? "warm" : "empty";
      } else {
        clearCacheArtifacts(cacheDir);
        reason = "stale-meta";
      }
    } catch {
      clearCacheArtifacts(cacheDir);
      reason = "corrupt-meta";
    }
  }

  return {
    enabled: true,
    reused,
    reason,
    cacheDir,
    metaPath,
    tsBuildInfoPath,
    eslintCachePath,
    configFingerprint,
    webDir: normalizedWebDir,
  };
}

/** @testonly */
export function writeWebCheckCacheMeta(cacheState) {
  if (!cacheState?.enabled) return false;
  mkdirSync(cacheState.cacheDir, { recursive: true });
  writeFileSync(
    cacheState.metaPath,
    `${JSON.stringify({
      schemaVersion: CACHE_SCHEMA_VERSION,
      configFingerprint: cacheState.configFingerprint,
      webDir: cacheState.webDir,
    }, null, 2)}\n`,
  );
  return true;
}

/** @testonly */
export function buildCheckToolInvocations({ webDir = DEFAULT_WEB_DIR, cacheState }) {
  const tscBin = path.join(webDir, "node_modules", "typescript", "bin", "tsc");
  const eslintBin = path.join(webDir, "node_modules", "eslint", "bin", "eslint.js");
  const tscArgs = cacheState?.enabled
    ? ["--noEmit", "--incremental", "--tsBuildInfoFile", cacheState.tsBuildInfoPath]
    : ["--noEmit"];
  const eslintArgs = cacheState?.enabled
    ? ["--cache", "--cache-strategy", "content", "--cache-location", cacheState.eslintCachePath, ESLINT_TARGET]
    : [ESLINT_TARGET];
  return {
    tsc: { command: process.execPath, args: [tscBin, ...tscArgs] },
    eslint: { command: process.execPath, args: [eslintBin, ...eslintArgs] },
    ifc: { command: process.execPath, args: [path.resolve(webDir, "../../scripts/check-unidirectional-ifc.mjs")] },
  };
}

function execTool(name, { command, args }, cwd) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdoutChunks = [];
    const stderrChunks = [];
    child.stdout.on("data", (chunk) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk) => stderrChunks.push(chunk));
    child.on("error", reject);
    child.on("close", (code, signal) => {
      resolve({
        name,
        code: code ?? (signal ? 1 : 0),
        signal,
        elapsedMs: Date.now() - startedAt,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      });
    });
  });
}

function writeGithubOutputs(pairs) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const lines = Object.entries(pairs).map(([key, value]) => `${key}=${value}`);
  appendFileSync(outputPath, `${lines.join("\n")}\n`);
}

function parseFlagValue(argv, flag) {
  const index = argv.indexOf(flag);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : null;
}

async function main(argv = process.argv.slice(2)) {
  const cacheDir = parseFlagValue(argv, "--dir") ?? resolveWebCheckCacheDir();
  const useGithubOutput = argv.includes("--github-output");

  if (argv.includes("--fingerprint")) {
    const fingerprint = fingerprintWebCheckCache(cacheDir);
    if (useGithubOutput) writeGithubOutputs({ fingerprint });
    else console.log(fingerprint);
    return;
  }

  if (argv.includes("--check-dirty")) {
    const before = parseFlagValue(argv, "--before") ?? "";
    const fingerprint = fingerprintWebCheckCache(cacheDir);
    const dirty = fingerprint !== "empty" && fingerprint !== before;
    if (useGithubOutput) writeGithubOutputs({ fingerprint, dirty: String(dirty) });
    else console.log(JSON.stringify({ before, fingerprint, dirty }));
    return;
  }

  const mode = resolveWebCheckCacheMode();
  const cacheState = prepareWebCheckCache({
    cacheDir,
    mode,
    repoRoot: DEFAULT_REPO_ROOT,
    webDir: DEFAULT_WEB_DIR,
  });
  const invocations = buildCheckToolInvocations({ webDir: DEFAULT_WEB_DIR, cacheState });

  const startedAt = Date.now();
  const results = await Promise.all(Object.entries(invocations).map(([name, command]) =>
    execTool(name, command, DEFAULT_WEB_DIR)));

  for (const result of results) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }

  const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const timings = results.map(result => `${result.name}=${(result.elapsedMs / 1000).toFixed(1)}s`).join(" ");
  console.log(
    `[web-check] ${timings} wall=${totalSec}s (cache=${cacheState.enabled ? cacheState.reason : "off"})`,
  );

  const failed = results.some(result => result.code !== 0);
  if (!failed && cacheState.enabled) {
    writeWebCheckCacheMeta(cacheState);
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_FILE) {
  await main();
}
