import assert from "node:assert/strict";
import test from "node:test";
import {
  assemblePageHeadBodies,
  planPageBlockDiff,
  splitAndVerifyPageBlocks,
} from "../dist/page-block-storage.js";

async function makeStored(markdown) {
  const verified = await splitAndVerifyPageBlocks(markdown);
  assert.equal(verified.ok, true);
  return verified.blocks.map((block, index) => ({
    blockId: `blk-${index + 1}`,
    position: `a${index}`,
    localSequence: index + 1,
    headingSlug: block.headingSlug,
    entityVersion: 1,
    blockKind: block.blockKind,
    contentHash: block.contentHash,
    body: block.body,
  }));
}

test("planPageBlockDiff preserves untouched block IDs and emits zero edits for them", async () => {
  const before = [
    "# Design",
    "Paragraph one stays untouched.",
    "| Key | Value |\n| --- | --- |\n| a | 1 |",
    "Paragraph two will change.",
    "Paragraph three stays untouched.",
  ].join("\n\n") + "\n";

  const after = [
    "# Design",
    "Paragraph one stays untouched.",
    "| Key | Value |\n| --- | --- |\n| a | 1 |",
    "Paragraph two was edited in place.",
    "Paragraph three stays untouched.",
  ].join("\n\n") + "\n";

  const existing = await makeStored(before);
  const incoming = await splitAndVerifyPageBlocks(after);
  assert.equal(incoming.ok, true);

  let nextId = 100;
  const plan = planPageBlockDiff(existing, incoming.blocks, () => `new-${++nextId}`);

  assert.equal(plan.created.length, 0);
  assert.equal(plan.removedBlockIds.length, 0);
  assert.equal(plan.placementUpdates.length, 0);
  assert.equal(plan.edited.length, 1);
  assert.equal(plan.edited[0].blockId, "blk-4");
  assert.equal(plan.edited[0].nextVersion, 2);
  assert.deepEqual(plan.orderedBlocks, [
    { blockId: "blk-1", revision: 1 },
    { blockId: "blk-2", revision: 1 },
    { blockId: "blk-3", revision: 1 },
    { blockId: "blk-4", revision: 2 },
    { blockId: "blk-5", revision: 1 },
  ]);
});

test("planPageBlockDiff allocates fractional positions for inserts without moving neighbors", async () => {
  const before = "# Title\n\nFirst block.\n\nLast block.\n";
  const after = "# Title\n\nFirst block.\n\nInserted middle block.\n\nLast block.\n";

  const existing = await makeStored(before);
  const incoming = await splitAndVerifyPageBlocks(after);
  assert.equal(incoming.ok, true);

  let nextId = 0;
  const plan = planPageBlockDiff(existing, incoming.blocks, () => `ins-${++nextId}`);

  assert.equal(plan.edited.length, 0);
  assert.equal(plan.removedBlockIds.length, 0);
  assert.equal(plan.placementUpdates.length, 0);
  assert.equal(plan.created.length, 1);
  assert.equal(plan.created[0].blockId, "ins-1");
  assert.ok(plan.created[0].position > existing[1].position);
  assert.ok(plan.created[0].position < existing[2].position);
});

test("planPageBlockDiff handles block deletion and heading rename without losing block identity", async () => {
  const before = "# Title\n\n## Alpha\n\nKeep me.\n\nDelete me.\n";
  const after = "# Title\n\n## Alpha Renamed\n\nKeep me.\n";

  const existing = await makeStored(before);
  const incoming = await splitAndVerifyPageBlocks(after);
  assert.equal(incoming.ok, true);

  const plan = planPageBlockDiff(existing, incoming.blocks, () => "unused");

  assert.equal(plan.created.length, 0);
  assert.equal(plan.edited.length, 1);
  assert.equal(plan.edited[0].blockId, "blk-2");
  assert.equal(plan.edited[0].headingSlug, "alpha-renamed");
  assert.equal(plan.edited[0].placementChanged, true);
  assert.deepEqual(plan.removedBlockIds, ["blk-4"]);
});

test("assemblePageHeadBodies batches so maxRows stays within the 10000 client contract (HUB-FM)", async () => {
  const pageIds = Array.from({ length: 51 }, (_, i) => `page-${i + 1}`);
  const calls = [];
  const tx = {
    async query(query) {
      calls.push(query);
      assert.ok(Number.isSafeInteger(query.maxRows) && query.maxRows >= 0 && query.maxRows <= 10_000,
        `maxRows ${query.maxRows} must stay within the client contract`);
      const batch = query.values[1];
      return batch.map((container_id) => ({ container_id, body: `# ${container_id}\n` }));
    },
  };

  const bodies = await assemblePageHeadBodies(tx, "space-1", pageIds);

  assert.equal(calls.length, 3);
  assert.equal(calls[0].values[1].length, 20);
  assert.equal(calls[0].maxRows, 10_000);
  assert.equal(calls[1].values[1].length, 20);
  assert.equal(calls[1].maxRows, 10_000);
  assert.equal(calls[2].values[1].length, 11);
  assert.equal(calls[2].maxRows, 11 * 500);
  assert.equal(bodies.size, 51);
  assert.equal(bodies.get("page-1"), "# page-1\n");
  assert.equal(bodies.get("page-51"), "# page-51\n");

  // A single large unmirrored page up to MAX_PAGE_BLOCKS (2,000) gets full single-page row headroom.
  const singleCalls = [];
  await assemblePageHeadBodies({
    async query(query) {
      singleCalls.push(query);
      return [];
    },
  }, "space-1", ["large-page"]);
  assert.equal(singleCalls.length, 1);
  assert.equal(singleCalls[0].maxRows, 2_000);
});
