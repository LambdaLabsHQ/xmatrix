import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { markdownToPageDoc, pageDocToMarkdown } from "../dist/page-document.js";

const docsRoot = new URL("../../../docs/", import.meta.url);

function documentationMarkdown() {
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const entry = new URL(name, dir);
    const stats = statSync(entry);
    if (stats.isDirectory()) {
      // Authored release notes under `docs/releases/` are validated directly by
      // `scripts/release-notes.mjs` and excluded from CI build/ledger gates.
      if (dir.href === docsRoot.href && name === "releases") return [];
      return walk(new URL(`${name}/`, dir));
    }
    return name.endsWith(".md") ? [{ url: entry, size: stats.size }] : [];
  });
  return walk(docsRoot).sort((left, right) => left.url.pathname.localeCompare(right.url.pathname));
}

const PER_FILE_OVERHEAD_BYTES = 16_384;

/**
 * Deterministic cost-balanced (LPT) partition of the documentation corpus
 * across `count` shards. Each file's weight combines its byte size with a
 * fixed per-file parse/serialize overhead so huge markdown files (such as
 * `docs/release-updates.md` and `docs/guardrails/review-sources.md`) land on
 * distinct shards without overloading the remaining shards with hundreds of
 * small files, while covering every document in `docs/` exactly once.
 */
export function documentationCorpusShardPages(index, count) {
  if (!Number.isInteger(count) || count <= 0 || !Number.isInteger(index) || index < 0 || index >= count) {
    throw new RangeError(`Invalid corpus shard ${index}/${count}`);
  }
  const pages = documentationMarkdown().sort(
    (left, right) => right.size - left.size || left.url.pathname.localeCompare(right.url.pathname),
  );
  const shardLoads = Array.from({ length: count }, () => 0);
  const buckets = Array.from({ length: count }, () => []);
  for (const page of pages) {
    let target = 0;
    for (let i = 1; i < count; i += 1) {
      if (shardLoads[i] < shardLoads[target]) target = i;
    }
    shardLoads[target] += page.size + PER_FILE_OVERHEAD_BYTES;
    buckets[target].push(page.url);
  }
  return buckets[index];
}

/**
 * One page converts to canonical form and then stays put. Both assertions share
 * the original and canonical documents: reparsing either adds no evidence.
 */
export function assertRoundTrip(input, label) {
  const original = markdownToPageDoc(input);
  const once = pageDocToMarkdown(original);
  const canonical = markdownToPageDoc(once);
  assert.equal(pageDocToMarkdown(canonical), once, label);
  assert.ok(canonical.eq(original), `${label}: canonical form reads as the same document`);
}

/**
 * Every documentation page in one shard of the corpus. The shards are separate
 * test files so the runner's file concurrency parses the corpus in parallel
 * instead of one file holding the lane for the whole corpus. Byte-size LPT
 * balancing covers each page exactly once across shards whatever the corpus size.
 */
export function assertDocumentationCorpusShard(index, count) {
  const docsPrefix = fileURLToPath(docsRoot);
  const pages = documentationCorpusShardPages(index, count);
  for (const file of pages) {
    const label = path.relative(docsPrefix, fileURLToPath(file)).replaceAll("\\", "/");
    assertRoundTrip(readFileSync(file, "utf8"), label);
  }
}
