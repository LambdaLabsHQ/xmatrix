const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  STREAM_DRAIN_MS,
  advanceStreamReveal,
  atSafeRevealBoundary,
  reconcileSmoothStreamTarget,
  recordFrontierAdvance,
  retargetStreamReveal,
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
  assert.ok(afterHiddenTab.shown < 3_000, `shown ${afterHiddenTab.shown}`);
});

test("atSafeRevealBoundary avoids pausing mid-delimiter or mid-link URL when buffered", () => {
  const bold = "See **bold** text";
  // Landing between the two '*' of '**' steps across the second '*'.
  assert.equal(atSafeRevealBoundary(bold, 5), 6);

  const linked = "Open [PR #2467](https://github.com/LambdaLabsHQ/xmatrix/pull/2467) now";
  const midUrl = linked.indexOf("github.com");
  const afterLink = linked.indexOf(") now") + 1;
  assert.equal(atSafeRevealBoundary(linked, midUrl), afterLink);
});

test("recordFrontierAdvance buckets rapid frames and compacts settled history cleanly", () => {
  let chunks = [];
  chunks = recordFrontierAdvance(chunks, 0, 5, 100);
  chunks = recordFrontierAdvance(chunks, 5, 10, 120);
  assert.equal(chunks.length, 1);
  assert.deepEqual(chunks[0], { start: 0, end: 10, bornAt: 100 });

  chunks = recordFrontierAdvance(chunks, 10, 16, 170);
  assert.equal(chunks.length, 2);
  assert.deepEqual(chunks[1], { start: 10, end: 16, bornAt: 170 });

  // After everything has settled (>= 180ms past last bornAt), the ring resets cleanly.
  chunks = recordFrontierAdvance(chunks, 16, 22, 400);
  assert.equal(chunks.length, 1);
  assert.deepEqual(chunks[0], { start: 16, end: 22, bornAt: 400 });
});

test("reconcileSmoothStreamTarget drains monotonically across streaming -> persisted handoff without jumping or replaying", () => {
  // Static non-streaming text never starts a reveal animation.
  assert.equal(reconcileSmoothStreamTarget(null, "Static message", false, false), null);

  // First streaming frame initializes at full shown length (no artificial initial replay from 0).
  const opened = reconcileSmoothStreamTarget(null, "Hello", true, false);
  assert.deepEqual(opened, { target: "Hello", shown: 5 });

  // Delta appends smoothly behind `shown`.
  const streaming = reconcileSmoothStreamTarget(opened, "Hello world, done.", true, false);
  assert.deepEqual(streaming, { target: "Hello world, done.", shown: 5 });

  // Stream commits (`active = false`) while still draining at char 11 -> keeps draining smoothly to 18.
  const midDrain = { target: "Hello world, done.", shown: 11 };
  const persisting = reconcileSmoothStreamTarget(midDrain, "Hello world, done.", false, false);
  assert.deepEqual(persisting, { target: "Hello world, done.", shown: 11 });

  // Once drained to the end while `!active`, cleanly returns null (zero jump, zero replay).
  const drained = { target: "Hello world, done.", shown: 18 };
  assert.equal(reconcileSmoothStreamTarget(drained, "Hello world, done.", false, false), null);

  // Reduced motion always yields immediately to authoritative text.
  assert.equal(reconcileSmoothStreamTarget(midDrain, "Hello world, done.", true, true), null);
});
