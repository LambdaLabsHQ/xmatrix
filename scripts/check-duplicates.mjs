#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { runCliMain } from "./cli-entrypoint.mjs";
import { rootDir } from "./repository-paths.mjs";

// The package's ESM build imports an extensionless colors/safe path. Its CJS
// entry also lets us pass Infinity, which the JSON/CLI configuration cannot.
const require = createRequire(import.meta.url);
const { detectClones } = require("jscpd");
const { FORMATS, getFormatByFile, tokenize } = createRequire(require.resolve("jscpd"))("@jscpd/tokenizer");
const marker = ["jscpd", "ignore"].join(":");

// jscpd's MemoryStore rejects every miss with a new Error, so most of the
// scan's CPU went to capturing stack traces nobody reads. This store keeps the
// same get/set contract but rejects misses with one shared reason.
const missing = Object.freeze({ missing: true });
class FrameStore {
  #frames = new Map();
  #namespace = new Map();
  namespace(name) {
    if (!this.#frames.has(name)) this.#frames.set(name, new Map());
    this.#namespace = this.#frames.get(name);
  }
  get(key) {
    return this.#namespace.has(key) ? Promise.resolve(this.#namespace.get(key)) : Promise.reject(missing);
  }
  set(key, value) {
    this.#namespace.set(key, value);
    return Promise.resolve(value);
  }
  close() {
    this.#frames.clear();
  }
}

async function scanFormatBucket({ config, files, formatsExts, ignore, usedFormatOrder, silent }) {
  for (const format of usedFormatOrder) {
    tokenize("", format);
  }
  return await detectClones({
    ...config,
    path: files,
    formatsExts,
    ignore,
    maxLines: Infinity,
    maxSize: Infinity,
    noSymlinks: true,
    silent,
    noTips: true,
    // The same MD5 hex jscpd computes, through Node's one-shot digest rather
    // than a Hash object per token and per window.
    hashFunction: value => hash("md5", value),
  }, new FrameStore());
}

function packFormatBuckets(filesByFormat, maxWorkers) {
  const entries = [...filesByFormat.entries()]
    .map(([format, list]) => ({
      format,
      files: list,
      weight: list.reduce((sum, file) => sum + (statSync(file, { throwIfNoEntry: false })?.size ?? 0), 0),
    }))
    .sort((a, b) => b.weight - a.weight);
  const count = Math.min(maxWorkers, entries.length);
  const buckets = Array.from({ length: count }, () => ({ files: [], weight: 0 }));
  for (const entry of entries) {
    buckets.sort((a, b) => a.weight - b.weight);
    buckets[0].files.push(...entry.files);
    buckets[0].weight += entry.weight;
  }
  return buckets.map(bucket => bucket.files).filter(list => list.length > 0);
}

function runWorkerBucket(payload) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { checkDuplicatesBucket: payload } });
    let result = null;
    worker.on("message", message => { result = message; });
    worker.on("error", reject);
    worker.on("exit", code => {
      if (code !== 0) reject(new Error(`check-duplicates worker exited with code ${code}`));
      else resolve(result ?? []);
    });
  });
}

if (!isMainThread && workerData?.checkDuplicatesBucket) {
  const clones = await scanFormatBucket(workerData.checkDuplicatesBucket);
  parentPort.postMessage(clones.map(clone => ({
    format: clone.format,
    a: `${clone.duplicationA.sourceId}:${clone.duplicationA.start.line}-${clone.duplicationA.end.line}`,
    b: `${clone.duplicationB.sourceId}:${clone.duplicationB.start.line}-${clone.duplicationB.end.line}`,
    lines: clone.duplicationA.end.line - clone.duplicationA.start.line + 1,
  })));
}

export async function checkDuplicates(root = rootDir, { silent = false, configFile = ".jscpd.json" } = {}) {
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
  const files = listing.stdout.split("\0").filter(Boolean).map(file => path.resolve(root, file))
    .filter(file => {
      if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return false;
      // Upstream's Docker/Make grammars have no filename mappings. Their
      // conventional basenames must not disappear through extension filtering.
      if (/^(?:Dockerfile|Containerfile|(?:GNU)?Makefile)(?:[._-].+)?$/iu.test(path.basename(file))) {
        throw new Error(`Conventional source needs explicit language dispatch before it can be scanned: ${file}`);
      }
      if (path.extname(file)) return true;
      const firstLine = readFileSync(file, "utf8").split("\n", 1)[0];
      if (!firstLine.startsWith("#!")) return false;
      if (/\b(?:ba|k|z)?sh\b/u.test(firstLine)) return true;
      throw new Error(`Give extensionless source a language extension so it can be scanned: ${file}`);
    });
  // Git hooks are executable source even though their names have no suffix.
  const formatsExts = Object.fromEntries(config.format.map(format => [format, [...FORMATS[format].exts]]));
  formatsExts.bash = [...(formatsExts.bash ?? []), ""];
  // Loading JSX/TSX and their parent grammars mutates Prism's language table.
  // Finish initialization before scanning so file order cannot change lexing.
  const filesByFormat = new Map();
  for (const file of files) {
    const format = getFormatByFile(file, formatsExts);
    if (!format) continue;
    let group = filesByFormat.get(format);
    if (!group) {
      group = [];
      filesByFormat.set(format, group);
    }
    group.push(file);
  }
  const usedFormatOrder = config.format.filter(format => filesByFormat.has(format));
  const ignore = config.ignore.map(pattern => pattern.startsWith("**/") ? pattern : path.resolve(root, pattern));
  const cpuCount = typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
  const maxWorkers = Math.min(4, cpuCount);

  let cloneCount = 0;
  if (files.length >= 200 && filesByFormat.size >= 2 && maxWorkers > 1) {
    const buckets = packFormatBuckets(filesByFormat, maxWorkers);
    const results = await Promise.all(
      buckets.map(bucketFiles => runWorkerBucket({
        config: { ...config, reporters: [] },
        files: bucketFiles,
        formatsExts,
        ignore,
        usedFormatOrder,
        silent: true,
      })),
    );
    const clones = results.flat();
    cloneCount = clones.length;
    if (!silent) {
      for (const clone of clones) {
        console.log(`Clone (${clone.format}, ${clone.lines} lines): ${clone.a} <-> ${clone.b}`);
      }
      console.log(`Found ${cloneCount} clones across ${files.length} files in ${((Date.now() - startedAt) / 1000).toFixed(2)}s (${buckets.length} workers).`);
    }
  } else {
    const clones = await scanFormatBucket({ config, files, formatsExts, ignore, usedFormatOrder, silent });
    cloneCount = clones.length;
  }
  // A percentage rounded to 0 is still a failure when there is one clone.
  if (cloneCount) throw new Error(`Duplicate-code gate failed: ${cloneCount} clone(s); required: 0.`);
}

if (isMainThread) {
  runCliMain(import.meta.url, async () => {
    await checkDuplicates();
  });
}
