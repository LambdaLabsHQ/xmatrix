import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertDocumentationCorpusShard,
  documentationCorpusShardPages,
} from "./page-document-corpus.mjs";

test("documentation corpus shards form an exact disjoint partition of docs", () => {
  const all = [];
  for (let i = 0; i < 4; i += 1) {
    const shard = documentationCorpusShardPages(i, 4);
    assert.ok(shard.length > 0, `shard ${i} must be non-empty`);
    all.push(...shard.map((url) => url.href));
  }
  const single = documentationCorpusShardPages(0, 1).map((url) => url.href);
  assert.equal(new Set(all).size, all.length, "no doc file may appear in multiple shards");
  assert.deepEqual([...all].sort(), [...single].sort(), "4 shards must cover every doc file exactly once");
  assert.equal(
    all.some((href) => href.includes("/docs/releases/")),
    false,
    "authored release notes under docs/releases/ stay out of the protocol corpus",
  );
});

test("documentation corpus shard 1 of 4 converts once to canonical form and then stays put", () => {
  assertDocumentationCorpusShard(0, 4);
});
