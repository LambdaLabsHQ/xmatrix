const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  STREAM_DRAIN_MS, advanceStreamReveal, retargetStreamReveal,
} = require("./smooth-stream-text.ts");

function runFor(reveal, ms, frameMs = 16) {
  let current = reveal;
  for (let t = 0; t < ms; t += frameMs) current = advanceStreamReveal(current, frameMs);
  return current;
}

test("a burst comes out over frames instead of all at once", () => {
  const burst = "x".repeat(400);
  const start = retargetStreamReveal({ target: "", shown: 0 }, burst);
  assert.equal(start.shown, 0);
  const oneFrame = advanceStreamReveal(start, 16);
  assert.ok(oneFrame.shown > 0 && oneFrame.shown < burst.length / 4, `shown ${oneFrame.shown}`);
  const drained = runFor(start, STREAM_DRAIN_MS * 4);
  assert.equal(drained.shown, burst.length);
});

test("words appended keep what was already shown", () => {
  const reveal = { target: "hello world", shown: 5 };
  const next = retargetStreamReveal(reveal, "hello world, again");
  assert.equal(next.shown, 5);
  assert.equal(next.target, "hello world, again");
});

test("a text that no longer continues what was shown keeps only how far behind it was", () => {
  const reveal = { target: "abcdefghij", shown: 8 };
  const next = retargetStreamReveal(reveal, "…defghijklmn");
  assert.equal(next.target.length - next.shown, 2);
});

test("a reveal never stops between the halves of a surrogate pair", () => {
  const text = "😀".repeat(50);
  let reveal = { target: text, shown: 0 };
  for (let i = 0; i < 200 && reveal.shown < text.length; i += 1) {
    reveal = advanceStreamReveal(reveal, 3);
    assert.equal(reveal.shown % 2, 0);
  }
});

test("a long pause between frames does not make the words leap", () => {
  const reveal = { target: "y".repeat(10_000), shown: 0 };
  const afterHiddenTab = advanceStreamReveal(reveal, 5_000);
  assert.ok(afterHiddenTab.shown < 2_000, `shown ${afterHiddenTab.shown}`);
});
