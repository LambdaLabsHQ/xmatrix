const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();

const {
  STREAM_FADE_MAX_MS,
  STREAM_FADE_MIN_MS,
  STREAM_REVEAL_WINDOW_CHARS,
  STREAM_REVEAL_WINDOW_QUANTUM,
  computeStreamFadeDurationMs,
  computeStreamFadeFloor,
  partitionStreamingTextLeaf,
  splitStreamRevealSegments,
  updateStreamVelocity,
} = require("./stream-reveal-chunks.ts");

test("updateStreamVelocity tracks real incoming token rate and recovers cleanly after long tool pauses", () => {
  let sample = updateStreamVelocity(null, 10, 1000);
  // Simulate slow ~30 chars/sec (3 chars every 100ms)
  for (let i = 1; i <= 10; i += 1) {
    sample = updateStreamVelocity(sample, 3, 1000 + i * 100);
  }
  const slowVelocity = sample.velocity;
  assert.ok(slowVelocity > 0.024 && slowVelocity < 0.05, `expected ~0.03 chars/ms, got ${slowVelocity}`);

  // Simulate fast ~250 chars/sec (25 chars every 100ms)
  let fast = updateStreamVelocity(null, 20, 1000);
  for (let i = 1; i <= 10; i += 1) {
    fast = updateStreamVelocity(fast, 25, 1000 + i * 100);
  }
  assert.ok(fast.velocity > 0.18 && fast.velocity < 0.30, `expected ~0.25 chars/ms, got ${fast.velocity}`);

  // Fade duration scales inversely with velocity and stays clamped within [min, max].
  const slowFade = computeStreamFadeDurationMs(slowVelocity);
  const fastFade = computeStreamFadeDurationMs(fast.velocity);
  assert.ok(slowFade > fastFade, `expected slowFade (${slowFade}) > fastFade (${fastFade})`);
  assert.ok(fastFade >= STREAM_FADE_MIN_MS && slowFade <= STREAM_FADE_MAX_MS);

  // After a 5s pause, velocity shifts toward the fresh burst instead of freezing near 0.
  const resumed = updateStreamVelocity(sample, 36, 7000);
  assert.ok(resumed.velocity > slowVelocity * 2, `expected resumed velocity (${resumed.velocity}) to jump above stale (${slowVelocity})`);
});

test("splitStreamRevealSegments preserves exact text, handles CJK + Latin + emoji, and keeps stable offset keys", () => {
  const mixed = "我们正在升级 streaming 动画😀效果";
  const segments = splitStreamRevealSegments(mixed, 100);
  assert.equal(segments.map((s) => s.text).join(""), mixed);
  // Each segment start offset matches its exact UTF-16 position in the source.
  for (const seg of segments) {
    const localStart = seg.start - 100;
    assert.equal(mixed.slice(localStart, localStart + seg.text.length), seg.text);
  }
  // Prefix segments keep identical keys when more text appends to the tail.
  const extended = `${mixed}，更丝滑`;
  const extSegments = splitStreamRevealSegments(extended, 100);
  for (let i = 0; i < segments.length - 1; i += 1) {
    assert.deepEqual(extSegments[i], segments[i]);
  }
});

test("partitionStreamingTextLeaf and computeStreamFadeFloor bound animated DOM span count to O(1)", () => {
  const floor = computeStreamFadeFloor(600, 0);
  assert.equal(floor % STREAM_REVEAL_WINDOW_QUANTUM, 0);
  assert.ok(600 - floor >= STREAM_REVEAL_WINDOW_CHARS && 600 - floor < STREAM_REVEAL_WINDOW_CHARS + STREAM_REVEAL_WINDOW_QUANTUM);

  // Origin offset overrides sliding window so mid-stream reloaded text never re-animates.
  assert.equal(computeStreamFadeFloor(600, 580), 580);

  const leaf = "前面已定稿的内容，后面是新到达的文字";
  const part = partitionStreamingTextLeaf(leaf, 100, 108);
  assert.equal(part.settledPrefix, leaf.slice(0, 8));
  assert.equal(part.fadingChunks.map((c) => c.text).join(""), leaf.slice(8));
  assert.equal(part.fadingChunks[0].start, 108);

  // Completely settled leaves emit zero fade spans.
  const allSettled = partitionStreamingTextLeaf("done", 10, 100);
  assert.equal(allSettled.settledPrefix, "done");
  assert.equal(allSettled.fadingChunks.length, 0);
});
