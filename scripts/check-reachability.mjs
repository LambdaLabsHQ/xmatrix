#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { deserialize, serialize } from "node:v8";
import { isCliMain } from "./cli-entrypoint.mjs";
import { rootDir as defaultRootDir } from "./repository-paths.mjs";
import { isStaticCacheReadOnly, resolveStaticCacheDir, sha256Text } from "./static-file-cache.mjs";

const require = createRequire(import.meta.url);
const SELF_PATH = fileURLToPath(import.meta.url);
const KNIP_CACHE_SCHEMA_VERSION = 1;
const KNIP_CONFIG_PATH_RE =
  /(?:^|\/)(?:package\.json|tsconfig(?:\.[^/]+)?\.json|knip\.jsonc?|pnpm-lock\.yaml|pnpm-workspace\.yaml|turbo\.json|\.oxlintrc\.json|\.jscpd\.json|wrangler[^/]*\.toml|[^/]+\.config\.[cm]?[jt]s)$/u;
const KNIP_WORKFLOW_PATH_RE = /^\.github\/(?:workflows\/[^/]+\.ya?ml|actions\/[^/]+\/action\.ya?ml)$/u;

function resolveKnipInfo() {
  try {
    const pkgPath = require.resolve("knip/package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    const candidate = path.resolve(path.dirname(pkgPath), "bin/knip.js");
    if (fs.existsSync(candidate)) {
      return { bin: candidate, version: String(pkg.version || "unknown") };
    }
  } catch {
    // Fall back to pnpm exec when invoked outside an installed workspace root.
  }
  return { bin: null, version: "unknown" };
}

function listRepoFiles(rootDir) {
  try {
    const out = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
      cwd: rootDir,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    return out.split("\0").filter(Boolean).sort();
  } catch {
    return null;
  }
}

function readRegularFileWithStat(filePath, { followSymlinks = true } = {}) {
  const flags =
    fs.constants.O_RDONLY |
    (fs.constants.O_NONBLOCK ?? 0) |
    (followSymlinks ? 0 : (fs.constants.O_NOFOLLOW ?? 0));
  let fd;
  try {
    fd = fs.openSync(filePath, flags);
  } catch (error) {
    const code = error && typeof error === "object" ? error.code : null;
    if ((!followSymlinks && (code === "ELOOP" || code === "EMLINK")) || code === "EISDIR") {
      return null;
    }
    throw error;
  }
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) return null;
    const bytes = fs.readFileSync(fd);
    return { bytes, stat };
  } finally {
    fs.closeSync(fd);
  }
}

function readDirEntriesOrEmpty(dirPath) {
  try {
    return fs.readdirSync(dirPath, { withFileTypes: true });
  } catch (error) {
    const code = error && typeof error === "object" ? error.code : null;
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw error;
  }
}

/** @testonly */
export function computeKnipCacheFingerprint(rootDir, knipVersion) {
  const files = listRepoFiles(rootDir);
  if (!files) return null;

  const fileSetHash = createHash("sha256");
  const configHash = createHash("sha256");
  configHash.update(`schema:${KNIP_CACHE_SCHEMA_VERSION}\0`);
  configHash.update(`${path.resolve(rootDir)}\0${knipVersion}\0${process.version}\0${process.platform}\0${process.arch}\0`);
  configHash.update(fs.readFileSync(SELF_PATH));

  for (const rel of files) {
    if (rel.startsWith("docs/releases/")) continue;
    fileSetHash.update(rel);
    fileSetHash.update("\0");
    if (KNIP_CONFIG_PATH_RE.test(rel) || KNIP_WORKFLOW_PATH_RE.test(rel)) {
      const full = path.join(rootDir, rel);
      try {
        const entry = readRegularFileWithStat(full, { followSymlinks: false });
        if (!entry) continue;
        configHash.update(`\0file:${rel}\0`);
        configHash.update(entry.bytes);
      } catch {
        return null;
      }
    }
  }

  return {
    rootDir: path.resolve(rootDir),
    knipVersion,
    configDigest: configHash.digest("hex"),
    fileSetDigest: fileSetHash.digest("hex"),
  };
}

function makeHashMemo() {
  const memo = new Map();
  return (absPath) => {
    if (memo.has(absPath)) return memo.get(absPath);
    let result = null;
    try {
      const entry = readRegularFileWithStat(absPath, { followSymlinks: true });
      if (entry) {
        result = {
          sha256: sha256Text(entry.bytes),
          size: entry.stat.size,
          mtime: entry.stat.mtime.getTime(),
        };
      }
    } catch {
      result = null;
    }
    memo.set(absPath, result);
    return result;
  };
}

/** @testonly */
export function prepareVerifiedKnipWorkDirs({ cacheDir, fingerprint }) {
  const baseTmp = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-knip-work-"));
  const workDefaultDir = path.join(baseTmp, "default");
  const workProdDir = path.join(baseTmp, "prod");
  fs.mkdirSync(workDefaultDir, { recursive: true });
  fs.mkdirSync(workProdDir, { recursive: true });

  const storedDir = path.join(cacheDir, "knip");
  const metaPath = path.join(storedDir, "meta.json");
  let seeded = false;
  let verifiedCount = 0;
  let evictedCount = 0;

  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    const headerOk =
      meta &&
      typeof meta === "object" &&
      meta.schemaVersion === KNIP_CACHE_SCHEMA_VERSION &&
      meta.rootDir === fingerprint.rootDir &&
      meta.knipVersion === fingerprint.knipVersion &&
      meta.configDigest === fingerprint.configDigest &&
      meta.fileSetDigest === fingerprint.fileSetDigest &&
      meta.files &&
      typeof meta.files === "object" &&
      !Array.isArray(meta.files);

    if (headerOk) {
      const getFileInfo = makeHashMemo();
      const entries = fs.readdirSync(storedDir, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isFile() || ent.name === "meta.json" || ent.name.startsWith("glob-")) continue;
        const map = deserialize(fs.readFileSync(path.join(storedDir, ent.name)));
        if (!(map instanceof Map)) continue;
        for (const [absPath, entry] of map) {
          const expectedHash = meta.files[absPath];
          const current = typeof expectedHash === "string" ? getFileInfo(absPath) : null;
          if (!current || current.sha256 !== expectedHash || !entry || typeof entry !== "object") {
            map.delete(absPath);
            evictedCount += 1;
          } else {
            entry.mtime = current.mtime;
            entry.size = current.size;
            verifiedCount += 1;
          }
        }
        const targetDir = ent.name.includes("--prod-") ? workProdDir : workDefaultDir;
        fs.writeFileSync(path.join(targetDir, ent.name), serialize(map));
      }
      seeded = verifiedCount > 0;
    }
  } catch {
    // Fail closed on missing, corrupt, or incompatible cache.
    seeded = false;
  }

  return {
    baseTmp,
    workDefaultDir,
    workProdDir,
    seeded,
    verifiedCount,
    evictedCount,
    cleanup() {
      fs.rmSync(baseTmp, { recursive: true, force: true });
    },
  };
}

/** @testonly */
export function persistVerifiedKnipCache({ cacheDir, fingerprint, workDefaultDir, workProdDir }) {
  const targetDir = path.join(cacheDir, "knip");
  const stagingDir = path.join(cacheDir, `knip.${process.pid}.${randomUUID()}.tmp`);
  try {
    fs.mkdirSync(stagingDir, { recursive: true });
    const getFileInfo = makeHashMemo();
    const fileHashes = {};
    for (const srcDir of [workDefaultDir, workProdDir]) {
      for (const ent of readDirEntriesOrEmpty(srcDir)) {
        if (!ent.isFile() || ent.name === "meta.json" || ent.name.startsWith("glob-")) continue;
        const srcPath = path.join(srcDir, ent.name);
        const raw = fs.readFileSync(srcPath);
        const map = deserialize(raw);
        if (!(map instanceof Map)) continue;
        for (const absPath of map.keys()) {
          if (Object.hasOwn(fileHashes, absPath)) continue;
          const info = getFileInfo(absPath);
          if (info) fileHashes[absPath] = info.sha256;
        }
        fs.writeFileSync(path.join(stagingDir, ent.name), raw, { mode: 0o600 });
      }
    }
    const meta = {
      schemaVersion: KNIP_CACHE_SCHEMA_VERSION,
      ...fingerprint,
      files: fileHashes,
    };
    fs.writeFileSync(path.join(stagingDir, "meta.json"), JSON.stringify(meta), { mode: 0o600 });
    fs.rmSync(targetDir, { recursive: true, force: true });
    fs.renameSync(stagingDir, targetDir);
  } catch {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

function runKnip(knipBin, args, cwd) {
  return new Promise((resolve, reject) => {
    const command = knipBin ? process.execPath : "pnpm";
    const commandArgs = knipBin ? [knipBin, ...args] : ["exec", "knip", ...args];
    const child = spawn(command, commandArgs, {
      cwd,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks = [];
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.stderr.on("data", (chunk) => chunks.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, output: Buffer.concat(chunks).toString("utf8") }));
  });
}

if (isCliMain(import.meta.url)) {
  const { bin: knipBin, version: knipVersion } = resolveKnipInfo();
  const rootDir = defaultRootDir;
  const cacheDir = resolveStaticCacheDir();
  const readOnly = isStaticCacheReadOnly();
  const fingerprint = cacheDir ? computeKnipCacheFingerprint(rootDir, knipVersion) : null;
  const work = cacheDir && fingerprint ? prepareVerifiedKnipWorkDirs({ cacheDir, fingerprint }) : null;

  try {
    const defaultArgs = work
      ? ["--reporter", "compact", "--cache", "--cache-location", work.workDefaultDir]
      : ["--reporter", "compact"];
    const prodArgs = work
      ? ["--production", "--include", "exports", "--reporter", "compact", "--cache", "--cache-location", work.workProdDir]
      : ["--production", "--include", "exports", "--reporter", "compact"];

    const results = await Promise.all([
      runKnip(knipBin, defaultArgs, rootDir),
      runKnip(knipBin, prodArgs, rootDir),
    ]);

    for (const result of results) {
      if (result.output) process.stdout.write(result.output);
    }
    const ok = results.every((result) => result.code === 0);
    if (ok && work && !readOnly) {
      persistVerifiedKnipCache({
        cacheDir,
        fingerprint,
        workDefaultDir: work.workDefaultDir,
        workProdDir: work.workProdDir,
      });
    }
    process.exit(ok ? 0 : 1);
  } finally {
    work?.cleanup();
  }
}
