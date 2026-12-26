/**
 * Fail-closed content-addressed per-file cache for pure static AST checks.
 *
 * Activated only when `XMATRIX_STATIC_CACHE_DIR` (or an explicit `cacheDir`) is
 * set. Every cache file is bound to a SHA-256 `namespaceDigest` covering the
 * checker script, this helper, TypeScript compiler version, and any extra
 * domain inputs (such as all SQL migrations for `check-db-sql-schema`). Any
 * schema mismatch, digest mismatch, or malformed JSON fails closed to an empty
 * cache. Callers must only record clean/passing entries.
 */
import { createHash, hash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const CACHE_SCHEMA_VERSION = 1;
const SELF_PATH = fileURLToPath(import.meta.url);

export function resolveStaticCacheDir(rawDir = process.env.XMATRIX_STATIC_CACHE_DIR) {
  const trimmed = rawDir?.trim();
  if (!trimmed || trimmed === "off" || trimmed === "0") return null;
  return trimmed.startsWith("~/") ? path.join(os.homedir(), trimmed.slice(2)) : path.resolve(trimmed);
}

export function isStaticCacheReadOnly(env = process.env) {
  return env.XMATRIX_STATIC_CACHE_READ_ONLY === "1";
}

export function sha256Text(text) {
  return hash("sha256", text, "hex");
}

function buildStaticNamespaceDigest({ scriptPath, extraParts = [] }) {
  const h = createHash("sha256");
  h.update(`schema:${CACHE_SCHEMA_VERSION}\0`);
  h.update(fs.readFileSync(SELF_PATH));
  h.update("\0");
  h.update(fs.readFileSync(scriptPath));
  for (const part of extraParts) {
    h.update("\0");
    h.update(typeof part === "string" || Buffer.isBuffer(part) ? part : JSON.stringify(part));
  }
  return h.digest("hex");
}

function loadStaticFileCache({ cacheDir, name, namespaceDigest }) {
  const entries = new Map();
  if (!cacheDir) return entries;
  const cachePath = path.join(cacheDir, "static-file-cache", `${name}.json`);
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.schemaVersion !== CACHE_SCHEMA_VERSION ||
      parsed.namespaceDigest !== namespaceDigest ||
      !parsed.entries ||
      typeof parsed.entries !== "object" ||
      Array.isArray(parsed.entries)
    ) {
      return entries;
    }
    for (const [key, entry] of Object.entries(parsed.entries)) {
      if (entry && typeof entry === "object" && typeof entry.sha256 === "string" && entry.sha256.length === 64) {
        entries.set(key, entry);
      }
    }
  } catch {
    return new Map();
  }
  return entries;
}

export function openStaticFileCache({
  scriptPath,
  name,
  cacheDir = resolveStaticCacheDir(),
  readOnly = isStaticCacheReadOnly(),
  extraParts = [],
}) {
  const namespaceDigest = cacheDir ? buildStaticNamespaceDigest({ scriptPath, extraParts }) : null;
  const cached = cacheDir ? loadStaticFileCache({ cacheDir, name, namespaceDigest }) : new Map();
  const nextEntries = new Map();
  return {
    enabled: Boolean(cacheDir),
    cached,
    nextEntries,
    save() {
      if (cacheDir && !readOnly) {
        saveStaticFileCache({ cacheDir, name, namespaceDigest, entries: nextEntries, readOnly });
      }
    },
  };
}

function saveStaticFileCache({ cacheDir, name, namespaceDigest, entries, readOnly = false }) {
  if (!cacheDir || readOnly) return;
  const dir = path.join(cacheDir, "static-file-cache");
  const cachePath = path.join(dir, `${name}.json`);
  const tmpPath = `${cachePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    fs.mkdirSync(dir, { recursive: true });
    const serialized = JSON.stringify({
      schemaVersion: CACHE_SCHEMA_VERSION,
      namespaceDigest,
      entries: Object.fromEntries(entries),
    });
    fs.writeFileSync(tmpPath, serialized, { flag: "wx", mode: 0o600 });
    fs.renameSync(tmpPath, cachePath);
  } catch {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Best-effort cleanup; never fail a static gate on cache I/O.
    }
  }
}
