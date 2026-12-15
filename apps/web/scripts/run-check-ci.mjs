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
const CACHE_SCHEMA_VERSION = 2;
const META_FILENAME = "meta.json";
const TSBUILDINFO_FILENAME = "tsconfig.tsbuildinfo";
const ESLINTCACHE_FILENAME = ".eslintcache";
const IFC_PASS_FILENAME = "ifc-pass.json";
const VIRTUAL_DTS_DIRNAME = ".xmatrix-web-check-virtual-dts";
const CACHE_FILENAMES = [META_FILENAME, TSBUILDINFO_FILENAME, ESLINTCACHE_FILENAME, IFC_PASS_FILENAME];
const ESLINT_TARGET = "src/**/*.{ts,tsx}";
const HUB_BOUNDARY_FILES = [
  "packages/hub/src/channel-block-do-host.ts",
  "packages/hub/src/channel-block-session.ts",
  "packages/hub/src/channel-document-adapter.ts",
];
const IFC_DEP_DECL_DIRS = [
  "packages/protocol/dist",
  "packages/core-mbt/dist",
];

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

function hashFileEntries(hash, repoRoot, filePaths) {
  for (const filePath of filePaths) {
    const rel = path.relative(repoRoot, filePath).replaceAll("\\", "/");
    hash.update(`file:${rel}\0`);
    if (existsSync(filePath)) {
      hash.update(readFileSync(filePath));
    } else {
      hash.update("<missing>");
    }
    hash.update("\0");
  }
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
  hashFileEntries(hash, repoRoot, inputs);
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

function walkMatchingFiles(dir, predicate, out) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".next" || entry.name === "generated") {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkMatchingFiles(fullPath, predicate, out);
    } else if (entry.isFile() && predicate(entry.name)) {
      out.push(fullPath);
    }
  }
}

function walkDeclarationFiles(dir, out) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDeclarationFiles(fullPath, out);
    } else if (entry.isFile() && entry.name.endsWith(".d.ts")) {
      out.push(fullPath);
    }
  }
}

/** @testonly */
export function computeIfcInputFingerprint({
  repoRoot = DEFAULT_REPO_ROOT,
  webDir = DEFAULT_WEB_DIR,
} = {}) {
  const hash = createHash("sha256");
  hash.update(`ifc-schema:${CACHE_SCHEMA_VERSION}\n`);
  const inputs = [
    path.join(repoRoot, "tsconfig.base.json"),
    path.join(repoRoot, "pnpm-lock.yaml"),
    path.join(webDir, "tsconfig.json"),
    path.join(repoRoot, "scripts", "check-unidirectional-ifc.mjs"),
    path.join(repoRoot, "scripts", "check-history-book-ports.mjs"),
    ...HUB_BOUNDARY_FILES.map((rel) => path.join(repoRoot, rel)),
  ];
  const declFiles = [];
  for (const relDir of IFC_DEP_DECL_DIRS) {
    walkDeclarationFiles(path.join(repoRoot, relDir), declFiles);
  }
  const webSourceFiles = [];
  walkMatchingFiles(
    path.join(webDir, "src"),
    (name) => /\.(?:ts|tsx)$/u.test(name) && !name.endsWith(".d.ts") && !/\.test\./u.test(name),
    webSourceFiles,
  );
  declFiles.sort();
  webSourceFiles.sort();
  hashFileEntries(hash, repoRoot, [...inputs, ...declFiles, ...webSourceFiles]);
  return hash.digest("hex");
}

/** @testonly */
export function readIfcPassCache(cacheState, inputFingerprint) {
  if (!cacheState?.enabled || !cacheState.reused || !cacheState.ifcPassPath || !existsSync(cacheState.ifcPassPath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(cacheState.ifcPassPath, "utf8"));
    if (
      parsed?.schemaVersion === CACHE_SCHEMA_VERSION
      && parsed?.webDir === cacheState.webDir
      && parsed?.inputFingerprint === inputFingerprint
      && typeof parsed?.summary === "string"
    ) {
      return parsed;
    }
  } catch {
    // fail closed on corrupt cache
  }
  return null;
}

/** @testonly */
export function writeIfcPassCache(cacheState, inputFingerprint, summary) {
  if (!cacheState?.enabled || !cacheState.ifcPassPath) return false;
  mkdirSync(cacheState.cacheDir, { recursive: true });
  writeFileSync(
    cacheState.ifcPassPath,
    `${JSON.stringify({
      schemaVersion: CACHE_SCHEMA_VERSION,
      webDir: cacheState.webDir,
      inputFingerprint,
      summary: summary.trim(),
    }, null, 2)}\n`,
  );
  return true;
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
  const ifcPassPath = path.join(cacheDir, IFC_PASS_FILENAME);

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
        reused = existsSync(tsBuildInfoPath) || existsSync(eslintCachePath) || existsSync(ifcPassPath);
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
    ifcPassPath,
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

function formatTsDiagnostics(ts, diagnostics, cwd) {
  return ts.formatDiagnostics(diagnostics, {
    getCanonicalFileName: (fileName) => fileName,
    getCurrentDirectory: () => cwd,
    getNewLine: () => "\n",
  });
}

/**
 * Runs incremental Web typechecking with in-memory `.d.ts` signature tracking.
 *
 * Plain `tsc --noEmit --incremental` inherits `declaration: true` from
 * `tsconfig.base.json`, leaves every file stuck in `affectedFilesPendingEmit`,
 * and records zero `.d.ts` signatures (`signature === version`), causing any
 * 1-line body edit in a shared component to re-typecheck the whole app.
 *
 * Enabling `emitDeclarationOnly` with a custom `writeFile` that persists only
 * `tsconfig.tsbuildinfo` (discarding `.d.ts` output in memory) lets TypeScript
 * record real declaration signatures and stop invalidation cascades on
 * implementation-only edits while keeping exact `tsc --noEmit` diagnostics
 * parity (config, options, global, syntactic, and semantic diagnostics only).
 *
 * @testonly
 */
export async function runIncrementalTypecheck({
  webDir = DEFAULT_WEB_DIR,
  tsBuildInfoPath,
}) {
  // Lazy-load TypeScript so lightweight `--fingerprint` / `--check-dirty` CLI
  // hooks stay ~40ms instead of paying ~400ms to load the compiler.
  const { default: ts } = await import("typescript");
  const normalizedWebDir = path.resolve(webDir);
  const normalizedBuildInfoPath = path.resolve(tsBuildInfoPath);
  const configPath = path.join(normalizedWebDir, "tsconfig.json");
  const readResult = ts.readConfigFile(configPath, ts.sys.readFile);
  if (readResult.error) {
    return {
      ok: false,
      diagnostics: [readResult.error],
      formatted: formatTsDiagnostics(ts, [readResult.error], normalizedWebDir),
    };
  }
  const parsed = ts.parseJsonConfigFileContent(
    readResult.config,
    ts.sys,
    normalizedWebDir,
    {
      noEmit: false,
      emitDeclarationOnly: true,
      declaration: true,
      declarationMap: false,
      sourceMap: false,
      incremental: true,
      tsBuildInfoFile: normalizedBuildInfoPath,
      outDir: path.join(normalizedWebDir, VIRTUAL_DTS_DIRNAME),
    },
    configPath,
  );
  const host = ts.createIncrementalCompilerHost(parsed.options);
  const origWriteFile = host.writeFile.bind(host);
  host.writeFile = (fileName, data, writeByteOrderMark, onError, sourceFiles) => {
    if (path.resolve(fileName) === normalizedBuildInfoPath) {
      mkdirSync(path.dirname(normalizedBuildInfoPath), { recursive: true });
      origWriteFile(fileName, data, writeByteOrderMark, onError, sourceFiles);
    }
  };
  const oldProgram = ts.readBuilderProgram(parsed.options, host);
  const builder = ts.createEmitAndSemanticDiagnosticsBuilderProgram(
    parsed.fileNames,
    parsed.options,
    host,
    oldProgram,
    parsed.projectReferences,
  );
  const diagnostics = [
    ...parsed.errors,
    ...builder.getConfigFileParsingDiagnostics(),
    ...builder.getOptionsDiagnostics(),
    ...builder.getGlobalDiagnostics(),
    ...builder.getSyntacticDiagnostics(),
    ...builder.getSemanticDiagnostics(),
  ];
  if (diagnostics.length > 0) {
    return {
      ok: false,
      diagnostics,
      formatted: formatTsDiagnostics(ts, diagnostics, normalizedWebDir),
    };
  }
  // Persist `tsconfig.tsbuildinfo` only when typechecking succeeded. Any
  // declaration-emit-only diagnostic (e.g. TS4023) is intentionally non-fatal
  // for `tsc --noEmit` parity; TypeScript falls back to the file's full source
  // version as its signature for such files (fail-closed).
  builder.emit(undefined, host.writeFile);
  return {
    ok: true,
    diagnostics: [],
    formatted: "",
  };
}

/** @testonly */
export function buildCheckToolInvocations({ webDir = DEFAULT_WEB_DIR, cacheState }) {
  const tscBin = path.join(webDir, "node_modules", "typescript", "bin", "tsc");
  const eslintBin = path.join(webDir, "node_modules", "eslint", "bin", "eslint.js");
  const eslintArgs = cacheState?.enabled
    ? ["--cache", "--cache-strategy", "content", "--cache-location", cacheState.eslintCachePath, ESLINT_TARGET]
    : [ESLINT_TARGET];
  return {
    tsc: cacheState?.enabled
      ? {
          command: process.execPath,
          args: [
            SCRIPT_FILE,
            "--typecheck",
            "--web-dir",
            path.resolve(webDir),
            "--tsbuildinfo",
            cacheState.tsBuildInfoPath,
          ],
        }
      : { command: process.execPath, args: [tscBin, "--noEmit"] },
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

  if (argv.includes("--typecheck")) {
    const webDir = parseFlagValue(argv, "--web-dir") ?? DEFAULT_WEB_DIR;
    const tsBuildInfoPath = parseFlagValue(argv, "--tsbuildinfo");
    if (!tsBuildInfoPath) {
      throw new Error("--typecheck requires --tsbuildinfo <path>");
    }
    const result = await runIncrementalTypecheck({ webDir, tsBuildInfoPath });
    if (result.formatted) {
      process.stderr.write(result.formatted);
    }
    process.exit(result.ok ? 0 : 1);
  }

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
  const ifcInputFingerprint = cacheState.enabled
    ? computeIfcInputFingerprint({ repoRoot: DEFAULT_REPO_ROOT, webDir: DEFAULT_WEB_DIR })
    : null;
  const cachedIfcPass = mode === "read-write" && ifcInputFingerprint
    ? readIfcPassCache(cacheState, ifcInputFingerprint)
    : null;

  const results = await Promise.all(Object.entries(invocations).map(([name, command]) => {
    if (name === "ifc" && cachedIfcPass) {
      return Promise.resolve({
        name,
        code: 0,
        signal: null,
        elapsedMs: 0,
        stdout: `${cachedIfcPass.summary} (cached)\n`,
        stderr: "",
        cached: true,
      });
    }
    return execTool(name, command, DEFAULT_WEB_DIR);
  }));

  for (const result of results) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }

  const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const timings = results.map(result => `${result.name}=${result.cached ? "cached" : `${(result.elapsedMs / 1000).toFixed(1)}s`}`).join(" ");
  console.log(
    `[web-check] ${timings} wall=${totalSec}s (cache=${cacheState.enabled ? cacheState.reason : "off"})`,
  );

  const failed = results.some(result => result.code !== 0);
  if (!failed && cacheState.enabled) {
    const ifcResult = results.find(result => result.name === "ifc");
    if (ifcResult && !ifcResult.cached && ifcInputFingerprint) {
      const summaryLine = ifcResult.stdout.trim().split("\n").pop() || "OK: Unidirectional IFC + Purity gate passed.";
      writeIfcPassCache(cacheState, ifcInputFingerprint, summaryLine);
    }
    writeWebCheckCacheMeta(cacheState);
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_FILE) {
  await main();
}
