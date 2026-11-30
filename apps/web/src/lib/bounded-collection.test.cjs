const assert = require("node:assert/strict");
const test = require("node:test");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { addBounded, setBounded } = require("./bounded-collection.ts");

test("setBounded caps map size and evicts the least recently updated entry", () => {
  const map = new Map();
  setBounded(map, "a", 1, 3);
  setBounded(map, "b", 2, 3);
  setBounded(map, "c", 3, 3);
  // Touching "a" makes "b" the oldest entry.
  setBounded(map, "a", 10, 3);
  setBounded(map, "d", 4, 3);
  assert.equal(map.size, 3);
  assert.deepEqual([...map.entries()], [["c", 3], ["a", 10], ["d", 4]]);
});

test("addBounded caps set size and evicts the least recently added entry", () => {
  const set = new Set();
  addBounded(set, "a", 3);
  addBounded(set, "b", 3);
  addBounded(set, "c", 3);
  // Re-adding "a" refreshes its recency so "b" is evicted next.
  addBounded(set, "a", 3);
  addBounded(set, "d", 3);
  assert.equal(set.size, 3);
  assert.deepEqual([...set], ["c", "a", "d"]);
});
