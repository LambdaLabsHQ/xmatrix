#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash, hash, randomUUID } from "node:crypto";
import {
  closeSync,
  constants as fsConstants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { runCliMain } from "./cli-entrypoint.mjs";
import { rootDir } from "./repository-paths.mjs";

const require = createRequire(import.meta.url);
const jscpdRequire = createRequire(require.resolve("jscpd"));
const { FORMATS, getFormatByFile, tokenize } = jscpdRequire("@jscpd/tokenizer");
const { getModeHandler } = jscpdRequire("@jscpd/core");
const fastGlob = createRequire(jscpdRequire.resolve("@jscpd/finder"))("fast-glob");
const marker = ["jscpd", "ignore"].join(":");
const CONVENTIONAL_SOURCE_BASENAME_RE = /^(?:Dockerfile|Containerfile|(?:GNU)?Makefile)(?:[._-].+)?$/iu;
const EXTENSIONLESS_OPEN_FLAGS =
  fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0) | (fsConstants.O_NONBLOCK ?? 0);
const SKIP_OPEN_ERROR_CODES = new Set(["ENOENT", "ENOTDIR", "EISDIR", "ELOOP", "EMLINK", "ENXIO"]);

function readRegularFileFirstLine(file) {
  let fd;
  try {
    fd = openSync(file, EXTENSIONLESS_OPEN_FLAGS);
  } catch (error) {
    if (error && typeof error === "object" && SKIP_OPEN_ERROR_CODES.has(error.code)) {
      return null;
    }
    throw error;
  }
  try {
    if (!fstatSync(fd).isFile()) return null;
    const chunks = [];
    const buffer = Buffer.allocUnsafe(256);
    let position = 0;
    while (position < 4096) {
      const bytesRead = readSync(fd, buffer, 0, buffer.length, position);
      if (bytesRead <= 0) break;
      const newlineIndex = buffer.indexOf(0x0a, 0);
      if (newlineIndex !== -1 && newlineIndex < bytesRead) {
        chunks.push(Buffer.from(buffer.subarray(0, newlineIndex)));
        break;
      }
      chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
      position += bytesRead;
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally {
    closeSync(fd);
  }
}

// Two odd 32-bit polynomial bases for a 64-bit double rolling hash (zero
// per-window MD5 allocations and zero Promises in the Rabin-Karp scan).
const ROLLING_BASE_1 = 0x9e3779b1 | 1;
const ROLLING_BASE_2 = 0x85ebca6b | 1;
const CACHE_MAGIC = 0x584d4a31; // "XMJ1"

function powMod32(base, exponent) {
  let result = 1;
  let factor = base | 0;
  let power = exponent;
  while (power > 0) {
    if (power & 1) result = Math.imul(result, factor);
    factor = Math.imul(factor, factor);
    power >>>= 1;
  }
  return result | 0;
}

function hashToken32(type, value, seed) {
  let h = seed | 0;
  for (let i = 0; i < type.length; i++) {
    h = Math.imul(h ^ type.charCodeAt(i), 0x01000193);
  }
  for (let i = 0; i < value.length; i++) {
    h = Math.imul(h ^ value.charCodeAt(i), 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h | 0;
}

function tokenizeFileWindows(filePath, format, { minTokens, minLines, mode, ignoreCase }) {
  const content = readFileSync(filePath, "utf8");
  if (content.split("\n").length < minLines) return [];
  const rawTokens = tokenize(content, format);
  const byFormat = new Map();
  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i];
    if (!mode(token)) continue;
    let group = byFormat.get(token.format);
    if (!group) {
      group = [];
      byFormat.set(token.format, group);
    }
    group.push(token);
  }
  if (byFormat.size === 0) return [];

  const pow1 = powMod32(ROLLING_BASE_1, minTokens);
  const pow2 = powMod32(ROLLING_BASE_2, minTokens);
  const segments = [];
  for (const [subFormat, tokens] of byFormat.entries()) {
    const windowCount = tokens.length - minTokens;
    if (windowCount <= 0) continue;
    const tok1 = new Int32Array(tokens.length);
    const tok2 = new Int32Array(tokens.length);
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const val = ignoreCase ? token.value.toLocaleLowerCase() : token.value;
      tok1[i] = hashToken32(token.type, val, 0x811c9dc5);
      tok2[i] = hashToken32(token.type, val, 0x27d4eb2d);
    }
    const h1 = new Uint32Array(windowCount);
    const h2 = new Uint32Array(windowCount);
    const startLines = new Uint32Array(windowCount);
    const endLines = new Uint32Array(windowCount);
    let roll1 = 0;
    let roll2 = 0;
    for (let i = 0; i < minTokens; i++) {
      roll1 = (Math.imul(roll1, ROLLING_BASE_1) + tok1[i]) | 0;
      roll2 = (Math.imul(roll2, ROLLING_BASE_2) + tok2[i]) | 0;
    }
    for (let w = 0; w < windowCount; w++) {
      h1[w] = roll1 >>> 0;
      h2[w] = roll2 >>> 0;
      startLines[w] = tokens[w].loc.start.line;
      endLines[w] = tokens[w + minTokens].loc.end.line;
      if (w + 1 < windowCount) {
        const nextIdx = w + minTokens;
        roll1 = (Math.imul(roll1, ROLLING_BASE_1) - Math.imul(tok1[w], pow1) + tok1[nextIdx]) | 0;
        roll2 = (Math.imul(roll2, ROLLING_BASE_2) - Math.imul(tok2[w], pow2) + tok2[nextIdx]) | 0;
      }
    }
    segments.push({ subFormat, h1, h2, startLines, endLines });
  }
  return segments;
}

function tokenizeBucket({ entries, usedFormatOrder, minTokens, minLines, modeName, ignoreCase }) {
  // Loading JSX/TSX and their parent grammars mutates Prism's language table.
  // Finish initialization before scanning so file order cannot change lexing.
  for (const format of usedFormatOrder) {
    tokenize("", format);
  }
  const mode = getModeHandler(modeName);
  const results = [];
  for (const entry of entries) {
    const segments = tokenizeFileWindows(entry.file, entry.format, { minTokens, minLines, mode, ignoreCase });
    results.push({ fileIndex: entry.fileIndex, cacheKey: entry.cacheKey, segments });
  }
  return results;
}

function packByteBalancedBuckets(entries, maxWorkers) {
  const count = Math.min(maxWorkers, entries.length);
  const buckets = Array.from({ length: count }, () => ({ entries: [], bytes: 0 }));
  const sorted = [...entries].sort((a, b) => b.size - a.size || a.fileIndex - b.fileIndex);
  for (const entry of sorted) {
    let lightest = buckets[0];
    for (let i = 1; i < buckets.length; i++) {
      if (buckets[i].bytes < lightest.bytes) lightest = buckets[i];
    }
    lightest.entries.push(entry);
    lightest.bytes += entry.size;
  }
  return buckets.map(bucket => bucket.entries).filter(list => list.length > 0);
}

function runTokenizerWorker(payload) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { checkDuplicatesTokenize: payload } });
    let result = null;
    worker.on("message", message => { result = message; });
    worker.on("error", reject);
    worker.on("exit", code => {
      if (code !== 0) reject(new Error(`check-duplicates worker exited with code ${code}`));
      else resolve(result ?? []);
    });
  });
}

if (!isMainThread && workerData?.checkDuplicatesTokenize) {
  const results = tokenizeBucket(workerData.checkDuplicatesTokenize);
  const transfer = [];
  for (const item of results) {
    for (const seg of item.segments) {
      transfer.push(seg.h1.buffer, seg.h2.buffer, seg.startLines.buffer, seg.endLines.buffer);
    }
  }
  parentPort.postMessage(results, transfer);
}

function resolveCacheFile(cacheDir) {
  const rawDir = cacheDir?.trim();
  if (!rawDir || rawDir === "off" || rawDir === "0") return null;
  const dir = rawDir.startsWith("~/") ? path.join(os.homedir(), rawDir.slice(2)) : path.resolve(rawDir);
  return path.join(dir, "tokens.bin");
}

// A restored archive can come from an older beta. Bind the complete payload
// to the scanner, installed dependency graph, runtime and Prism initialization.
const DIGEST_BYTES = 32;
function cacheDigest(payload, settings) {
  return createHash("sha256")
    .update(readFileSync(new URL(import.meta.url)))
    .update(readFileSync(path.join(rootDir, "pnpm-lock.yaml")))
    .update(JSON.stringify([process.version, os.endianness(), Intl.DateTimeFormat().resolvedOptions().locale, settings]))
    .update(payload)
    .digest();
}

function saveTokenCache(cacheFile, activeItems, settings) {
  if (!cacheFile) return;
  try {
    mkdirSync(path.dirname(cacheFile), { recursive: true });
    let totalBytes = DIGEST_BYTES + 8;
    const encoded = [];
    for (const item of activeItems) {
      const keyBuf = Buffer.from(item.cacheKey, "utf8");
      const segMeta = [];
      let entryBytes = 2 + keyBuf.byteLength + 2;
      for (const seg of item.segments) {
        const fmtBuf = Buffer.from(seg.subFormat, "utf8");
        const headerLen = 2 + fmtBuf.byteLength + 4;
        entryBytes += headerLen + seg.h1.byteLength * 4;
        segMeta.push({ fmtBuf, seg });
      }
      // Align each entry/segment TypedArray to 4-byte offsets via padding in load/save.
      totalBytes += entryBytes + segMeta.length * 4;
      encoded.push({ keyBuf, segMeta });
    }
    const out = Buffer.allocUnsafe(totalBytes);
    let offset = DIGEST_BYTES;
    out.writeUInt32LE(CACHE_MAGIC, offset);
    offset += 4;
    out.writeUInt32LE(encoded.length, offset);
    offset += 4;
    for (const { keyBuf, segMeta } of encoded) {
      out.writeUInt16LE(keyBuf.byteLength, offset);
      offset += 2;
      keyBuf.copy(out, offset);
      offset += keyBuf.byteLength;
      out.writeUInt16LE(segMeta.length, offset);
      offset += 2;
      for (const { fmtBuf, seg } of segMeta) {
        out.writeUInt16LE(fmtBuf.byteLength, offset);
        offset += 2;
        fmtBuf.copy(out, offset);
        offset += fmtBuf.byteLength;
        out.writeUInt32LE(seg.h1.length, offset);
        offset += 4;
        // Align to 4-byte boundary so Uint32Array views are zero-copy on load.
        const pad = (4 - (offset & 3)) & 3;
        for (let p = 0; p < pad; p++) out[offset++] = 0;
        for (const arr of [seg.h1, seg.h2, seg.startLines, seg.endLines]) {
          Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).copy(out, offset);
          offset += arr.byteLength;
        }
      }
    }
    cacheDigest(out.subarray(DIGEST_BYTES, offset), settings).copy(out);
    const tmpFile = `${cacheFile}.${process.pid}.${randomUUID()}.tmp`;
    try {
      writeFileSync(tmpFile, out.subarray(0, offset), { flag: "wx", mode: 0o600 });
      renameSync(tmpFile, cacheFile);
    } catch (error) {
      try {
        unlinkSync(tmpFile);
      } catch {
        // Ignore cleanup failures for best-effort cache writes.
      }
      throw error;
    }
  } catch {
    // Cache writes are best-effort; never fail the duplicate gate on I/O errors.
  }
}

function loadTokenCacheAligned(cacheFile, settings) {
  const entries = new Map();
  if (!cacheFile) return entries;
  try {
    const archive = readFileSync(cacheFile);
    const buf = archive.subarray(DIGEST_BYTES);
    if (!cacheDigest(buf, settings).equals(archive.subarray(0, DIGEST_BYTES))) return entries;
    if (buf.byteLength < 8 || buf.readUInt32LE(0) !== CACHE_MAGIC) return entries;
    let offset = 4;
    const fileCount = buf.readUInt32LE(offset);
    offset += 4;
    for (let f = 0; f < fileCount; f++) {
      const keyLen = buf.readUInt16LE(offset);
      offset += 2;
      const cacheKey = buf.toString("utf8", offset, offset + keyLen);
      offset += keyLen;
      const segCount = buf.readUInt16LE(offset);
      offset += 2;
      const segments = [];
      for (let s = 0; s < segCount; s++) {
        const fmtLen = buf.readUInt16LE(offset);
        offset += 2;
        const subFormat = buf.toString("utf8", offset, offset + fmtLen);
        offset += fmtLen;
        const winCount = buf.readUInt32LE(offset);
        offset += 4;
        const pad = (4 - (offset & 3)) & 3;
        offset += pad;
        const byteLen = winCount * 4;
        const h1 = new Uint32Array(buf.buffer, buf.byteOffset + offset, winCount);
        offset += byteLen;
        const h2 = new Uint32Array(buf.buffer, buf.byteOffset + offset, winCount);
        offset += byteLen;
        const startLines = new Uint32Array(buf.buffer, buf.byteOffset + offset, winCount);
        offset += byteLen;
        const endLines = new Uint32Array(buf.buffer, buf.byteOffset + offset, winCount);
        offset += byteLen;
        segments.push({ subFormat, h1, h2, startLines, endLines });
      }
      entries.set(cacheKey, segments);
    }
    if (offset !== buf.length) return new Map();
  } catch {
    return new Map();
  }
  return entries;
}

function nextPowerOfTwo(value) {
  let cap = 1024;
  while (cap < value) cap <<= 1;
  return cap;
}

function detectClonesForFormat(subFormat, items, filesByIndex, minLines) {
  let totalWindows = 0;
  for (let idx = 0; idx < items.length; idx++) {
    totalWindows += items[idx].seg.h1.length;
  }
  if (totalWindows === 0) return [];
  // Load factor <= 0.5 guarantees O(1) linear probing with zero heap objects.
  const capacity = nextPowerOfTwo(totalWindows * 2);
  const mask = capacity - 1;
  const tableH1 = new Uint32Array(capacity);
  const tableH2 = new Uint32Array(capacity);
  const tableFile = new Uint32Array(capacity);
  const tableStart = new Uint32Array(capacity);
  const tableEnd = new Uint32Array(capacity);

  const clones = [];
  for (let idx = 0; idx < items.length; idx++) {
    const { fileIndex, seg } = items[idx];
    const { h1, h2, startLines, endLines } = seg;
    let active = false;
    let aStart = 0;
    let aEnd = 0;
    let bFile = 0;
    let bStart = 0;
    let bEnd = 0;
    for (let i = 0; i < h1.length; i++) {
      // Reserve 0 as empty-slot sentinel in tableH1.
      const k1 = h1[i] === 0 ? 1 : h1[i];
      const k2 = h2[i];
      let slot = (k1 ^ Math.imul(k2, 0x9e3779b1)) & mask;
      let found = false;
      while (true) {
        const stored1 = tableH1[slot];
        if (stored1 === 0) break;
        if (stored1 === k1 && tableH2[slot] === k2) {
          found = true;
          break;
        }
        slot = (slot + 1) & mask;
      }
      if (found) {
        if (!active) {
          active = true;
          aStart = startLines[i];
          aEnd = endLines[i];
          bFile = tableFile[slot];
          bStart = tableStart[slot];
          bEnd = tableEnd[slot];
        } else {
          aEnd = endLines[i];
          bEnd = tableEnd[slot];
        }
      } else {
        if (active && (aEnd - aStart) >= minLines) {
          clones.push({
            format: subFormat,
            a: `${filesByIndex[fileIndex]}:${aStart}-${aEnd}`,
            b: `${filesByIndex[bFile]}:${bStart}-${bEnd}`,
            lines: aEnd - aStart + 1,
          });
        }
        active = false;
        tableH1[slot] = k1;
        tableH2[slot] = k2;
        tableFile[slot] = fileIndex;
        tableStart[slot] = startLines[i];
        tableEnd[slot] = endLines[i];
      }
    }
    if (active && (aEnd - aStart) >= minLines) {
      clones.push({
        format: subFormat,
        a: `${filesByIndex[fileIndex]}:${aStart}-${aEnd}`,
        b: `${filesByIndex[bFile]}:${bStart}-${bEnd}`,
        lines: aEnd - aStart + 1,
      });
    }
  }
  return clones;
}

function detectClonesFromSegments(orderedFileResults, filesByIndex, minLines) {
  const itemsByFormat = new Map();
  for (const item of orderedFileResults) {
    for (const seg of item.segments) {
      let list = itemsByFormat.get(seg.subFormat);
      if (!list) {
        list = [];
        itemsByFormat.set(seg.subFormat, list);
      }
      list.push({ fileIndex: item.fileIndex, seg });
    }
  }
  const clones = [];
  for (const [subFormat, items] of itemsByFormat.entries()) {
    const found = detectClonesForFormat(subFormat, items, filesByIndex, minLines);
    for (const clone of found) clones.push(clone);
  }
  return clones;
}

export async function checkDuplicates(root = rootDir, {
  silent = false,
  configFile = ".jscpd.json",
  cacheDir,
  readOnly = false,
} = {}) {
  const startedAt = Date.now();
  const config = JSON.parse(await readFile(path.resolve(root, configFile), "utf8"));
  const found = spawnSync("git", [
    "grep", "--untracked", "--exclude-standard", "-n", "-I", "--fixed-strings",
    marker, "--", ".", ":(exclude)*.md",
  ], { cwd: root, encoding: "utf8" });
  if (found.error) throw found.error;
  if (found.status === 0) {
    throw new Error(`Remove duplicate-code ignore markers and deduplicate their contents:\n${found.stdout}`);
  }
  if (found.status !== 1) throw new Error(found.stderr || "Could not check duplicate-code ignore markers");

  // The programmatic detector does not expand gitignore itself. Give it the
  // tracked files plus new, non-ignored files rather than scanning build caches.
  const listing = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  });
  if (listing.error) throw listing.error;
  if (listing.status !== 0) throw new Error(listing.stderr || "Could not enumerate repository source files");

  const candidateFiles = [];
  for (const relRaw of listing.stdout.split("\0")) {
    if (!relRaw) continue;
    const file = path.resolve(root, relRaw);
    const baseName = path.basename(file);
    // Upstream's Docker/Make grammars have no filename mappings. Their
    // conventional basenames must not disappear through extension filtering.
    if (!path.extname(file)) {
      const firstLine = readRegularFileFirstLine(file);
      if (firstLine === null) continue;
      if (CONVENTIONAL_SOURCE_BASENAME_RE.test(baseName)) {
        throw new Error(`Conventional source needs explicit language dispatch before it can be scanned: ${file}`);
      }
      if (!firstLine.startsWith("#!")) continue;
      if (!/\b(?:ba|k|z)?sh\b/u.test(firstLine)) {
        throw new Error(`Give extensionless source a language extension so it can be scanned: ${file}`);
      }
      candidateFiles.push(file);
      continue;
    }
    const stats = lstatSync(file, { throwIfNoEntry: false });
    if (!stats?.isFile()) continue;
    if (CONVENTIONAL_SOURCE_BASENAME_RE.test(baseName)) {
      throw new Error(`Conventional source needs explicit language dispatch before it can be scanned: ${file}`);
    }
    candidateFiles.push(file);
  }

  const ignore = (config.ignore ?? []).map(pattern => pattern.startsWith("**/") ? pattern : path.resolve(root, pattern));
  const formatsExts = Object.fromEntries(config.format.map(format => [format, [...FORMATS[format].exts]]));
  // Git hooks are executable source even though their names have no suffix.
  formatsExts.bash = [...(formatsExts.bash ?? []), ""];

  // Match @jscpd/finder's exact fast-glob filtering and file order.
  const globMatched = candidateFiles.length > 0
    ? fastGlob.sync(candidateFiles, {
        ignore,
        onlyFiles: true,
        dot: true,
        stats: true,
        followSymbolicLinks: false,
        cwd: root,
      })
    : [];

  const minTokens = config.minTokens ?? 50;
  const minLines = config.minLines ?? 5;
  const modeName = typeof config.mode === "string" ? config.mode : "mild";
  const ignoreCase = Boolean(config.ignoreCase);
  const usedFormats = new Set();
  const entries = [];
  const filesByIndex = [];
  for (const matched of globMatched) {
    const file = matched.path;
    const format = getFormatByFile(file, formatsExts);
    if (!format) continue;
    usedFormats.add(format);
    const fileIndex = filesByIndex.length;
    filesByIndex.push(file);
    entries.push({ fileIndex, file, format, size: matched.stats?.size ?? 0 });
  }

  const usedFormatOrder = config.format.filter(format => usedFormats.has(format));
  const settings = { minTokens, minLines, modeName, ignoreCase, usedFormatOrder };
  const cacheFile = resolveCacheFile(cacheDir);
  const cachedMap = loadTokenCacheAligned(cacheFile, settings);

  const cachedResults = [];
  const uncachedEntries = [];
  for (const entry of entries) {
    const fileBytes = readFileSync(entry.file);
    const cacheKey = `${entry.format}:${hash("sha256", fileBytes)}`;
    entry.cacheKey = cacheKey;
    const hit = cachedMap.get(cacheKey);
    if (hit !== undefined) {
      cachedResults.push({ fileIndex: entry.fileIndex, cacheKey, segments: hit });
    } else {
      uncachedEntries.push(entry);
    }
  }

  const cpuCount = typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
  const maxWorkers = Math.min(8, cpuCount);
  let freshResults = [];
  let workerCount = 0;
  if (uncachedEntries.length >= 64 && maxWorkers > 1) {
    const buckets = packByteBalancedBuckets(uncachedEntries, maxWorkers);
    workerCount = buckets.length;
    const workerOutputs = await Promise.all(
      buckets.map(bucketEntries => runTokenizerWorker({
        entries: bucketEntries,
        usedFormatOrder,
        minTokens,
        minLines,
        modeName,
        ignoreCase,
      })),
    );
    freshResults = workerOutputs.flat();
  } else if (uncachedEntries.length > 0) {
    workerCount = 1;
    freshResults = tokenizeBucket({
      entries: uncachedEntries,
      usedFormatOrder,
      minTokens,
      minLines,
      modeName,
      ignoreCase,
    });
  }

  const allResults = [...cachedResults, ...freshResults];
  if (cacheFile && !readOnly && freshResults.length > 0) {
    saveTokenCache(cacheFile, allResults, settings);
  }

  // Match @jscpd/finder's InFilesDetector (`files.pop()`) reverse scan order so
  // directional minLines validation stays identical to upstream jscpd.
  allResults.sort((a, b) => b.fileIndex - a.fileIndex);
  const clones = detectClonesFromSegments(allResults, filesByIndex, minLines);

  if (!silent) {
    for (const clone of clones) {
      console.log(`Clone (${clone.format}, ${clone.lines} lines): ${clone.a} <-> ${clone.b}`);
    }
    const cacheInfo = cacheFile ? `, cache ${cachedResults.length}/${entries.length}` : "";
    console.log(
      `Found ${clones.length} clones across ${entries.length} files in ${((Date.now() - startedAt) / 1000).toFixed(2)}s `
      + `(${workerCount} workers${cacheInfo}).`,
    );
  }
  // A percentage rounded to 0 is still a failure when there is one clone.
  if (clones.length) throw new Error(`Duplicate-code gate failed: ${clones.length} clone(s); required: 0.`);
}

if (isMainThread) {
  runCliMain(import.meta.url, async () => {
    await checkDuplicates(rootDir, {
      cacheDir: process.env.XMATRIX_JSCPD_CACHE_DIR,
      readOnly: process.env.XMATRIX_JSCPD_CACHE_READ_ONLY === "1",
    });
  });
}
