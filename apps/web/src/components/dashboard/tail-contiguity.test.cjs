const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { createTailContiguity } = require("./tail-contiguity.ts");

test("a window read on the live socket is contiguous until that socket drops", () => {
  let live = true;
  const tail = createTailContiguity(() => live);
  tail.record("a");
  assert.equal(tail.contiguous("a"), true);
  tail.drop();
  assert.equal(tail.contiguous("a"), false, "a drop ends every claim");
  tail.record("a");
  assert.equal(tail.contiguous("a"), true, "the next full read claims again");
  live = false;
  assert.equal(tail.contiguous("a"), false, "nothing is contiguous while no socket is live");
});

test("a read taken while no socket is live never claims contiguity", () => {
  let live = false;
  const tail = createTailContiguity(() => live);
  tail.record("a");
  live = true;
  assert.equal(tail.contiguous("a"), false);
});

test("a read during which the socket dropped does not claim, even if a new socket is up when it lands", () => {
  const tail = createTailContiguity(() => true);
  const mark = tail.begin();
  tail.drop();
  mark("a");
  assert.equal(tail.contiguous("a"), false);
  const held = tail.begin();
  held("b");
  assert.equal(tail.contiguous("b"), true);
});

test("forgetting one Channel leaves the others' claims", () => {
  const tail = createTailContiguity(() => true);
  tail.record("a"); tail.record("b");
  tail.forget("a");
  assert.deepEqual([tail.contiguous("a"), tail.contiguous("b")], [false, true]);
  tail.forget();
  assert.equal(tail.contiguous("b"), false);
});
